import { strict as assert } from "node:assert";
import type { Pool } from "pg";
import { PostgresDossierPublicationJobs } from "../packages/evidence-repository/src/dossier-publication-jobs.js";

// Called in the synthetic PostgreSQL acceptance after the first opted-in version commits, before its public
// write. The additional synthetic accounts, jobs and corrections below run in a rolled-back transaction.
export async function checkDossierJobs(admin: Pool, access: Pool, schema: string, versionId: string): Promise<void> {
  await checkPairedPublicationLifetime(admin, schema);
  const jobs = new PostgresDossierPublicationJobs(access, schema);
  const table = `${schema}.dossier_publication_jobs`;
  const controls = await admin.query(
    `SELECT stage, attempts, lease, has_table_privilege('askrigor_reader', $2, 'SELECT') AS reader
       FROM ${table} WHERE version_id = $1`, [versionId, table]);
  assert.deepEqual(controls.rows, [{ stage: "queued", attempts: 0, lease: null, reader: false }]);
  await assert.rejects(access.query(`SELECT 1 FROM ${table}`), { code: "42501" });
  await admin.query(`UPDATE ${table} SET due_at = '-infinity' WHERE version_id = $1`, [versionId]);
  const first = await jobs.claim();
  assert.equal(first?.versionId, versionId);
  assert.equal(first?.route, "contributor");
  assert(first && await jobs.confirm(first));
  assert.equal(await jobs.finish(first, "verified"), false, "a private version alone cannot complete publication");
  const competing = await jobs.claim();
  assert.notEqual(competing?.versionId, versionId, "a live lease cannot be taken by a second worker");
  await admin.query(`UPDATE ${table} SET lease_until = '-infinity' WHERE version_id = $1`, [versionId]);
  const restart = new PostgresDossierPublicationJobs(access, schema);
  const reclaimed = await restart.claim();
  assert(reclaimed);
  assert.equal(reclaimed.versionId, versionId);
  assert.equal(reclaimed.payloadSha256, first.payloadSha256);
  assert.notEqual(reclaimed.lease, first.lease);
  assert.equal(await jobs.finish(first, "held"), false, "a late reply from a lost worker cannot win");
  assert.equal(await restart.finish(reclaimed, "retry"), true);
  const deferred = await admin.query(
    `SELECT due_at > statement_timestamp() AS deferred, attempts, lease FROM ${table} WHERE version_id = $1`,
    [versionId]);
  assert.deepEqual(deferred.rows, [{ deferred: true, attempts: 1, lease: null }]);
  const summaries = await restart.summary();
  assert(summaries.some((row) => row.stage === "retry" && row.count > 0));
  assert(summaries.every((row) => Object.keys(row).sort().join() === "count,oldestSeconds,stage"));
}

// Test the SQL write itself, including a crash between committing the pair and acknowledging the job.
// No real accounts, external reads or provider calls. Isolate the fixture from the shared acceptance counts.
async function checkPairedPublicationLifetime(admin: Pool, schema: string): Promise<void> {
  assert.match(schema, /^[a-z][a-z0-9_]*$/u);
  const client = await admin.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SET LOCAL search_path TO ${schema}, pg_catalog, pg_temp`);
    await client.query("SET LOCAL plpgsql.check_asserts = on");
    await client.query("SET LOCAL TIME ZONE 'UTC'");
    await client.query(`
DO $pair$
DECLARE
  account text;
  id_key text;
  card integer;
  digest text;
  consent record;
  job record;
  ticket uuid;
  started text;
  body jsonb;
  next_body jsonb;
  next_digest text;
  compared text[];
  expected_holds text[];
  version uuid;
  prior uuid;
  page text;
  original_p text;
  result record;
  drafts jsonb := '[
    {"findingNumber":1,"state":"unreviewed","shownBy":"automatic_showing","published":{"claim":"paired"}},
    {"findingNumber":2,"state":"unreviewed","shownBy":"automatic_showing","published":{"claim":"moderated"}},
    {"findingNumber":3,"state":"unreviewed","shownBy":"automatic_showing","published":{"claim":"independent"}}
  ]';
BEGIN
  FOR i IN 0..15 LOOP
    account := encode(sha256(convert_to(gen_random_uuid()::text, 'UTF8')), 'hex');
    id_key := repeat('c', 63) || to_hex(i);
    card := 84220 + i;
    digest := repeat('d', 63) || to_hex(i);
    INSERT INTO research_use_accounts(account_key,status,mode,notice_version,agreement_json,activated_at,
      created_at,updated_at,findings_save) VALUES (account,'ACTIVE','FREE_CONTRIBUTOR',
      'free-contributor-v6-2026-11-15','{"accepted":true}',now(),now(),now(),true);
    SELECT * INTO STRICT consent FROM set_research_dossier_publication_consent(account,true,
      'free-contributor-v7-2026-12-20',NULL);
    IF i IN (0,11) THEN
      -- Explicit owner paths: a page that survives withdrawal and a submission during an outage.
      INSERT INTO research_dossier_owner_accounts(account_key) VALUES (account);
      SELECT * INTO STRICT consent FROM research_dossier_publication_consent(account);
    END IF;
    PERFORM pg_sleep(0.002);
    started := to_char(clock_timestamp(), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
    body := jsonb_build_object(
      'scope', 'public', 'schema', 'askrigor.research-dossier.v1',
      'topic', jsonb_build_object('key','paired-'||i,'name','Synthetic paired '||i),
      'question','Synthetic comparison '||i,
      'value',jsonb_build_object('saves_work','substantial','judged_by','researching_ai','confidence','high',
        'quick_answer','Familiar effect','reason','Comparable results across forms','adds','["f1"]'::jsonb),
      'forms', jsonb_build_array('pair-form-'||i),
      'studies','[{"id":"s1","read":"full_text_read","decision":"used","participants":120}]'::jsonb,
      'results','[{"id":"r1","study":"s1","outcome":"Mock outcome"}]'::jsonb,
      'findings','[{"id":"f1","claim":"No difference","kind":"no_difference","rests_on":["r1"]}]'::jsonb,
      'names_living_people',false,
      'stamp',jsonb_build_object('publication_epoch',consent.epoch,'research_started_at',started,'finalized_at',started,
        'saved_at',started,'privacy_reading','pass','card_number',card,'card_sha256',digest,'receipts_checked',3,
        'card_safety_findings','[]'::jsonb,
        'checks','["privacy_screen","receipts"]'::jsonb,'not_checked','["value_judgement"]'::jsonb));
    IF i BETWEEN 6 AND 11 THEN
      compared := '{}'::text[];
      expected_holds := ARRAY['safety_review_pending'];
      IF i=10 THEN
        body := jsonb_set(body, '{value,confidence}', '"moderate"'::jsonb);
        expected_holds := ARRAY['not_high_confidence','safety_review_pending'];
      ELSIF i=11 THEN
        -- Compare against the shown dossier from case 6. The first comparison is unavailable.
        body := jsonb_set(body, '{topic}', '{"key":"paired-6","name":"Synthetic paired 6"}'::jsonb);
        expected_holds := ARRAY['safety_review_pending','conflict_check_pending'];
      END IF;
      IF i=8 THEN body := jsonb_set(body, '{stamp,card_safety_findings}', '[1]'::jsonb); END IF;
      IF i=9 THEN body := body #- '{stamp,card_safety_findings}'; END IF;
      body := jsonb_set(body, '{stamp}', ((body->'stamp') - 'card_number' - 'card_sha256') ||
        jsonb_build_object('card_pending',true,'pending_card',jsonb_build_object(
          'cardSha256',digest,'recordSha256',repeat('e',64),'receiptSha256',repeat('f',64),'thread',id_key)));
      version := gen_random_uuid();
      SELECT * INTO STRICT result FROM append_research_dossier_version(account,id_key,id_key,
        repeat('a',63)||to_hex(i),repeat('b',63)||to_hex(i),body,encode(sha256(convert_to(body::text,'UTF8')),'hex'),
        NULL,'[]'::jsonb,NULL,version,clock_timestamp());
      ASSERT result.outcome='inserted', 'pending fixture append failed';
      IF i=11 THEN
        compared := ARRAY(SELECT c.public_number||'/'||c.version_number
          FROM research_dossier_conflict_matches(research_dossier_public_projection(body)) c);
        ASSERT cardinality(compared)=1, 'pending comparison fixture missing';
        SELECT * INTO STRICT result FROM publish_own_research_dossier(account,version,
          research_dossier_public_projection(body),compared,'not_read','{}'::text[],clock_timestamp(),
          encode(sha256(convert_to(body::text,'UTF8')),'hex'));
      ELSE
        SELECT * INTO STRICT result FROM publish_research_dossier_version(account,version,
          research_dossier_public_projection(body),'{}'::text[],'read','{}'::text[],clock_timestamp());
      END IF;
      ASSERT result.state='held' AND result.hold_reasons=expected_holds, 'pending card holds changed';
      ASSERT EXISTS (SELECT 1 FROM dossier_publication_jobs WHERE version_id=version AND due_at IS NOT NULL),
        'exact pending card not scheduled';
      UPDATE dossier_publication_jobs SET due_at='-infinity' WHERE version_id=version;
      ticket := gen_random_uuid();
      SELECT * INTO STRICT job FROM claim_dossier_publication_job(ticket);
      ASSERT job.version_id=version, 'wrong pending job';
      next_body := jsonb_set(body, '{stamp}', ((body->'stamp') - 'card_pending' - 'pending_card') ||
        jsonb_build_object('card_number',card,'card_sha256',digest,'card_record_sha256',repeat('e',64)));
      next_digest := encode(sha256(convert_to(next_body::text,'UTF8')),'hex');
      ASSERT NOT bind_pending_dossier_card(version,ticket,repeat('f',64),card,next_body,next_digest),
        'wrong thread admitted';
      ASSERT NOT bind_pending_dossier_card(version,gen_random_uuid(),id_key,card,next_body,next_digest),
        'wrong lease admitted';
      ASSERT NOT bind_pending_dossier_card(version,ticket,id_key,card,next_body || '{"question":"changed"}'::jsonb,next_digest),
        'altered payload admitted';
      IF i=7 THEN
        PERFORM 1 FROM set_research_dossier_publication_consent(account,false,'free-contributor-v7-2026-12-20',consent.epoch);
        ASSERT NOT bind_pending_dossier_card(version,ticket,id_key,card,next_body,next_digest), 'withdrawn grant admitted';
      ELSE
        ASSERT bind_pending_dossier_card(version,ticket,id_key,card,next_body,next_digest), 'exact pending card not bound';
        ASSERT NOT bind_pending_dossier_card(version,ticket,id_key,card,next_body,next_digest), 'stale pending lease admitted';
        ASSERT EXISTS (SELECT 1 FROM research_dossier_versions v JOIN dossier_publication_jobs j USING(version_id)
          WHERE v.previous_version_id=version AND v.card_number=card AND v.payload_json=next_body AND j.stage='queued'),
          'immutable successor was not queued';
        ASSERT EXISTS (SELECT 1 FROM research_dossier_versions v WHERE v.version_id=version AND v.payload_json=body),
          'prior pending version was changed';
        ASSERT NOT EXISTS (SELECT 1 FROM research_dossier_public_pages WHERE public_number=result.public_number),
          'binding alone showed pending copy';
        prior := version;
        SELECT v.version_id INTO STRICT version FROM research_dossier_versions v WHERE v.previous_version_id=prior;
        SELECT * INTO STRICT result FROM publish_research_dossier_version(account,version,
          research_dossier_public_projection(next_body),compared,'read',
          CASE WHEN i=11 THEN ARRAY['f1:'||compared[1]||':f1'] ELSE '{}'::text[] END,clock_timestamp());
        IF i IN (10,11) THEN
          ASSERT result.state='held' AND result.hold_reasons=ARRAY[
            CASE WHEN i=10 THEN 'not_high_confidence' ELSE 'important_conflict' END],
            'binding bypassed confidence or the new conflict check';
          ASSERT NOT EXISTS (SELECT 1 FROM research_dossier_public_pages WHERE public_number=result.public_number),
            'recovered held dossier exposed';
          ASSERT NOT EXISTS (SELECT 1 FROM atlas_publications WHERE card_number=card), 'held pair released';
        ELSIF i=6 THEN
          ASSERT result.state='shown' AND result.outcome='published', 'ordinary checks did not show recovered safe dossier';
          UPDATE dossier_publication_jobs SET due_at='-infinity' WHERE version_id=version;
          ticket := gen_random_uuid();
          SELECT * INTO STRICT job FROM claim_dossier_publication_job(ticket);
          ASSERT job.version_id=version AND job.card_number=card AND job.card_sha256=digest, 'successor lost its pair';
          PERFORM 1 FROM publish_verified_dossier_findings(version,ticket,job.public_version,card,digest,drafts,clock_timestamp());
          ASSERT EXISTS (SELECT 1 FROM atlas_publications WHERE card_number=card AND state='unreviewed'),
            'recovered paired findings not released after page verification';
          ASSERT finish_dossier_publication_job(version,ticket,'verified'), 'recovered pair not verified';
        ELSE
          ASSERT result.state='held' AND result.hold_reasons=ARRAY['safety_review_pending']::text[],
            'recovery cleared unchecked safety findings';
          ASSERT NOT EXISTS (SELECT 1 FROM research_dossier_public_pages WHERE public_number=result.public_number),
            'unsafe recovered dossier was shown';
          ASSERT NOT EXISTS (SELECT 1 FROM atlas_publications WHERE card_number=card),
            'unsafe recovered card was shown';
        END IF;
      END IF;
      CONTINUE;
    END IF;
    IF i IN (4,5) THEN
      -- A safety claim and missing signed safety positions must both fail closed.
      body := CASE WHEN i=4 THEN jsonb_set(body,'{stamp,card_safety_findings}','[1]'::jsonb)
        ELSE body #- '{stamp,card_safety_findings}' END;
      version := gen_random_uuid();
      SELECT * INTO STRICT result FROM append_research_dossier_version(account,id_key,id_key,
        repeat('a',63)||i,repeat('b',63)||i,body,encode(sha256(convert_to(body::text,'UTF8')),'hex'),
        card,'[]'::jsonb,NULL,version,clock_timestamp());
      ASSERT result.outcome='inserted', 'safety fixture append failed';
      SELECT * INTO STRICT result FROM publish_research_dossier_version(account,version,
        research_dossier_public_projection(body),'{}'::text[],'read','{}'::text[],clock_timestamp());
      ASSERT result.state='held' AND result.hold_reasons @> ARRAY['safety_review_pending']::text[],
        'a held safety finding leaked via its dossier';
      ASSERT NOT EXISTS (SELECT 1 FROM research_dossier_public_pages WHERE public_number=result.public_number),
        'safety dossier visible before review';
      CONTINUE;
    END IF;
    PERFORM 1 FROM publish_atlas_findings(card,digest,jsonb_build_array(drafts->2),clock_timestamp(),false);
    version := NULL;
    FOR revision IN 1..2 LOOP
      prior := version;
      version := gen_random_uuid();
      body := body || jsonb_build_object('question','Synthetic comparison '||i||' revision '||revision);
      SELECT * INTO STRICT result FROM append_research_dossier_version(account,id_key,id_key,
        repeat('a',62)||to_hex(i)||revision,repeat('b',62)||to_hex(i)||revision,body,encode(sha256(convert_to(body::text,'UTF8')),'hex'),
        card,'[]'::jsonb,prior,version,clock_timestamp());
      ASSERT result.outcome='inserted', 'append failed';
      IF revision = 2 THEN
        ASSERT NOT finish_dossier_publication_job(prior,ticket,'confirm'), 'old ticket survived correction';
        ASSERT (SELECT count(*)=CASE WHEN i=13 THEN 1 ELSE 2 END FROM atlas_publications
          WHERE card_number=card AND state='withdrawn'),
          'replacement withdrew unrelated findings or left a paired row visible';
        -- A subsequent independent update invalidates even the same card_replaced reason.
        IF i < 13 THEN
          UPDATE atlas_publications SET state_changed_at=clock_timestamp() WHERE card_number=card AND finding_number=2;
        END IF;
      END IF;
      IF i=0 AND revision=2 THEN
        SELECT * INTO STRICT result FROM publish_own_research_dossier(account,version,
          research_dossier_public_projection(body),ARRAY[page||'/1'],'read','{}'::text[],clock_timestamp(),
          encode(sha256(convert_to(body::text,'UTF8')),'hex'));
      ELSE
        SELECT * INTO STRICT result FROM publish_research_dossier_version(account,version,
          research_dossier_public_projection(body), CASE WHEN revision=1 THEN '{}'::text[] ELSE ARRAY[page||'/1'] END,
          'read','{}'::text[],clock_timestamp());
      END IF;
      ASSERT result.state='shown' AND result.outcome='published', 'dossier was not shown';
      page := result.public_number;
      IF i=15 OR (i=12 AND revision=2) THEN
        IF i=15 THEN
          -- Start with a verified page and visible pair. No correction in this case.
          UPDATE dossier_publication_jobs SET due_at='-infinity' WHERE version_id=version;
          ticket := gen_random_uuid();
          SELECT * INTO STRICT job FROM claim_dossier_publication_job(ticket);
          ASSERT job.version_id=version AND job.public_version=revision, 'wrong initial page';
          PERFORM 1 FROM publish_verified_dossier_findings(version,ticket,revision,card,digest,drafts,clock_timestamp());
          ASSERT finish_dossier_publication_job(version,ticket,'verified'), 'initial pair not verified';
        ELSE
          -- Intervene after the corrected page is shown but before the worker can read it.
          ASSERT EXISTS (SELECT 1 FROM atlas_publications WHERE card_number=card AND finding_number=1
            AND state='withdrawn' AND dossier_withdrawal_marker IS NOT NULL), 'missing pre-readback marker';
        END IF;
        SELECT * INTO STRICT result FROM decide_research_dossier_publication(page,revision,'hold',NULL,
          '{}','read','{}',NULL,'{}',clock_timestamp());
        ASSERT result.state='held' AND NOT EXISTS (SELECT 1 FROM atlas_publications
          WHERE card_number=card AND dossier_withdrawal_marker IS NOT NULL), 'MODERATION_LEFT_RECOVERY_MARKER';
        SELECT * INTO STRICT result FROM decide_research_dossier_publication(page,revision,'show',NULL,
          '{}','read','{}',NULL,'{}',clock_timestamp());
        ASSERT result.state='shown', 'review did not restore the dossier';
      END IF;
      UPDATE dossier_publication_jobs SET due_at='-infinity' WHERE version_id=version;
      ticket := gen_random_uuid();
      SELECT * INTO STRICT job FROM claim_dossier_publication_job(ticket);
      ASSERT job.version_id=version AND job.public_version=revision, 'incorrect claim';
      ASSERT NOT lock_verified_dossier_card(version,ticket,revision+1,card,digest), 'wrong revision admitted';
      -- A reviewed card skips the normal Atlas publisher entirely.
      IF NOT (i IN (13,14) AND revision=2) THEN
        PERFORM 1 FROM publish_verified_dossier_findings(version,ticket,revision,card,digest,drafts,clock_timestamp());
      END IF;
      ASSERT (SELECT cardinality(paired_publications)=2 FROM dossier_publication_jobs WHERE version_id=version),
        'independent publication adopted';
      -- Reject the second finding either before correction or while the pair is withdrawn.
      -- In the latter case decide_atlas_publications leaves the withdrawn row untouched.
      IF (i=13 AND revision=1) OR (i=14 AND revision=2) THEN
        INSERT INTO atlas_card_decisions(card_number,item_kind,item_number,decision,card_sha256,owner_reason,decided_at)
          VALUES (card,'finding',2,'rejected',digest,'Synthetic rejection',clock_timestamp());
        PERFORM 1 FROM decide_atlas_publications(card,2,'rejected',NULL,clock_timestamp());
      END IF;
      IF i IN (13,14) AND revision=1 THEN
        SELECT publication_number INTO STRICT original_p FROM atlas_publications WHERE card_number=card AND finding_number=1;
      ELSIF i IN (13,14) THEN
        ASSERT NOT finish_dossier_publication_job(version,gen_random_uuid(),'card_reviewed'), 'stale finish accepted';
        ASSERT EXISTS (SELECT 1 FROM atlas_publications p JOIN dossier_publication_jobs j
          ON p.dossier_withdrawal_marker=j.pair_token WHERE j.version_id=version AND p.publication_number=original_p
          AND p.state='withdrawn'), 'pair restored before verified finish';
        ASSERT finish_dossier_publication_job(version,ticket,'card_reviewed'), 'reviewed correction not acknowledged';
        ASSERT EXISTS (SELECT 1 FROM atlas_publications WHERE publication_number=original_p AND state='unreviewed'
          AND published_json=drafts->0->'published' AND dossier_withdrawal_marker IS NULL AND withdrawn_because IS NULL),
          'REVIEWED_CORRECTION_LOST_UNDECIDED_FINDING';
        ASSERT (SELECT state=CASE WHEN i=13 THEN 'rejected' ELSE 'withdrawn' END FROM atlas_publications
          WHERE card_number=card AND finding_number=2), 'reviewed correction overrode a rejection';
        ASSERT (SELECT state='unreviewed' FROM atlas_publications WHERE card_number=card AND finding_number=3),
          'reviewed correction changed independent finding';
      ELSIF i=15 OR (i=12 AND revision=2) THEN
        ASSERT finish_dossier_publication_job(version,ticket,'card_withdrawn'), 'withdrawal not acknowledged';
        ASSERT EXISTS (SELECT 1 FROM dossier_publication_jobs WHERE version_id=version AND stage='card_withdrawn'
          AND due_at IS NULL AND lease IS NULL AND lease_until IS NULL), 'withdrawn pair still runnable';
        ASSERT EXISTS (SELECT 1 FROM own_dossier_publication_status(account) s
          WHERE s.public_number=page AND s.stage='card_withdrawn' AND s.paired), 'shown dossier link lost';
        ASSERT (SELECT count(*)=2 FROM atlas_publications WHERE card_number=card AND state='withdrawn'),
          'SHOW_REVIVED_MODERATED_PAIR';
        ASSERT (SELECT state='unreviewed' FROM atlas_publications WHERE card_number=card AND finding_number=3),
          'dossier hold withdrew independent finding';
        EXIT;
      ELSE
        ASSERT (SELECT state='unreviewed' FROM atlas_publications WHERE card_number=card AND finding_number=1),
          'verified correction did not restore its finding';
      END IF;
    END LOOP;
    IF i IN (12,13,14,15) THEN CONTINUE; END IF;
    ASSERT (SELECT state='withdrawn' FROM atlas_publications WHERE card_number=card AND finding_number=2),
      'independent moderation was overridden';
    IF i=0 THEN
      ASSERT finish_dossier_publication_job(version,ticket,'card_reviewed'), 'reviewed pair not acknowledged';
      ASSERT EXISTS (SELECT 1 FROM dossier_publication_jobs WHERE version_id=version AND stage='card_reviewed'
        AND due_at IS NULL AND lease IS NULL), 'reviewed pair still runnable';
      ASSERT EXISTS (SELECT 1 FROM own_dossier_publication_status(account) s
        WHERE s.public_number=page AND s.stage='card_reviewed' AND s.paired), 'reviewed page link lost';
    END IF;
    -- A crash after the pair commits can leave the job still leased.
    IF i=2 THEN
      UPDATE research_use_accounts SET mode='PAID_PRIVATE',notice_version=NULL,agreement_json='{}' WHERE account_key=account;
    ELSE
      UPDATE research_use_accounts SET findings_save=false WHERE account_key=account;
    END IF;
    ASSERT NOT finish_dossier_publication_job(version,ticket,'verified'), 'retired job accepted a lease';
    ASSERT EXISTS (SELECT 1 FROM dossier_publication_jobs WHERE version_id=version AND retired AND due_at IS NULL
      AND lease IS NULL), 'retired pair missing or still runnable';
    ASSERT (SELECT state='unreviewed' FROM atlas_publications WHERE card_number=card AND finding_number=1),
      'a plan or saving change withdrew posted findings';
    IF i IN (0,1) THEN
      -- A repeated pause must not look like a withdrawal, even with the route already off.
      UPDATE research_use_accounts SET findings_save=false WHERE account_key=account;
      SELECT * INTO STRICT consent FROM research_dossier_publication_consent(account);
      ASSERT consent.withdrawal_only AND consent.route='off' AND consent.automatic_history, 'missing paused consent';
      ASSERT EXISTS (SELECT 1 FROM dossier_publication_jobs WHERE version_id=version AND retired),
        'repeated pause discarded a retired pair';
      SELECT * INTO STRICT result FROM set_research_dossier_publication_consent(account,false,
        'free-contributor-v7-2026-12-20',consent.epoch);
      ASSERT result.epoch <> consent.epoch AND result.route='off', 'withdrawal while saving off refused';
      ASSERT NOT EXISTS (SELECT 1 FROM dossier_publication_jobs WHERE version_id=version),
        'PAUSED_WITHDRAWAL_KEPT_RETIRED_JOB';
    ELSIF i=2 THEN
      UPDATE research_use_accounts SET status='REVOKED',mode=NULL,activated_at=NULL,revoked_at=clock_timestamp()
        WHERE account_key=account;
    ELSE
      UPDATE research_dossier_public_versions SET state='held',hold_reasons=ARRAY['owner_hold']
        WHERE version_id=version AND state='shown';
    END IF;
    ASSERT (SELECT state='withdrawn' FROM atlas_publications WHERE card_number=card AND finding_number=1),
      'withdrawal, revocation or hold after retirement left the pair public';
    ASSERT (SELECT state='unreviewed' FROM atlas_publications WHERE card_number=card AND finding_number=3),
      'independent finding was withdrawn';
    IF i=0 THEN
      ASSERT EXISTS (SELECT 1 FROM research_dossier_public_versions WHERE version_id=version AND state='shown'
        AND accepted_at IS NOT NULL AND NOT automatic_origin), 'withdrawal removed explicit approval';
    ELSE
      ASSERT NOT EXISTS (SELECT 1 FROM research_dossier_public_pages WHERE public_number=page), 'page still public';
    END IF;
  END LOOP;
END
$pair$;
    `);
  } finally {
    try {
      await client.query("ROLLBACK");
    } finally {
      client.release();
    }
  }
}
