SET search_path TO __SCHEMA__, public;

-- Logged so a restart does not lose the only copy. None of these tables is in the
-- research record export. No reader credentials, pairing secrets or tickets in clear.
CREATE TABLE IF NOT EXISTS dossier_reader_pair (
  code_hash text PRIMARY KEY, proof_hash text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL, confirmed_by text UNIQUE
);
CREATE TABLE IF NOT EXISTS dossier_reader_account (
  account_key text PRIMARY KEY, reader_hash text UNIQUE, paired_at timestamptz,
  last_seen timestamptz, attempts integer NOT NULL DEFAULT 0, since_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dossier_reader_job (
  id uuid PRIMARY KEY, account_key text NOT NULL, thread_key text NOT NULL, request_key text NOT NULL,
  created_at timestamptz NOT NULL, expires_at timestamptz NOT NULL, correct_until timestamptz NOT NULL,
  candidate jsonb, digest text, ticket_hash text UNIQUE, claimed_until timestamptz,
  result jsonb, ended_at timestamptz,
  CHECK ((candidate IS NULL) = (ended_at IS NOT NULL) AND (result IS NULL) = (ended_at IS NULL)),
  UNIQUE (account_key, request_key)
);
ALTER TABLE dossier_reader_job ADD COLUMN IF NOT EXISTS claimed_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS dossier_reader_waiting ON dossier_reader_job(account_key,thread_key)
 WHERE ended_at IS NULL;
REVOKE ALL ON dossier_reader_account, dossier_reader_job, dossier_reader_pair FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON dossier_reader_account, dossier_reader_job, dossier_reader_pair FROM askrigor_reader;
  END IF;
END $$;

-- Only a completed ticket's receipt remains, for a reply lost in transit.
CREATE OR REPLACE FUNCTION finish_dossier_reading(p_id uuid, outcome jsonb) RETURNS void
LANGUAGE sql SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
  UPDATE dossier_reader_job SET candidate = NULL, digest = NULL, claimed_until = NULL,
    ended_at = clock_timestamp(), result = outcome WHERE id = p_id AND ended_at IS NULL;
$$;
REVOKE ALL ON FUNCTION finish_dossier_reading(uuid,jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION stop_dossier_reader() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
BEGIN
  IF NEW.status <> 'ACTIVE' OR NEW.mode IS DISTINCT FROM 'FREE_CONTRIBUTOR'
     OR NEW.notice_version IS DISTINCT FROM 'free-contributor-v6-2026-11-15' OR NEW.findings_save IS NOT TRUE THEN
    DELETE FROM dossier_reader_pair WHERE confirmed_by = NEW.account_key;
    PERFORM finish_dossier_reading(id, jsonb_build_object('status', CASE WHEN NEW.status <> 'ACTIVE'
      THEN 'revoked' ELSE 'saving_off' END)) FROM dossier_reader_job
      WHERE account_key = NEW.account_key AND ended_at IS NULL;
    IF NEW.status <> 'ACTIVE' THEN
      UPDATE dossier_reader_account SET reader_hash = NULL, last_seen = NULL, paired_at = NULL WHERE account_key = NEW.account_key;
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION stop_dossier_reader() FROM PUBLIC;
DROP TRIGGER IF EXISTS stop_dossier_reader ON research_use_accounts;
CREATE TRIGGER stop_dossier_reader AFTER UPDATE OF status, mode, notice_version, findings_save
 ON research_use_accounts FOR EACH ROW EXECUTE FUNCTION stop_dossier_reader();

CREATE OR REPLACE FUNCTION erase_dossier_privacy_history(p_thread text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
  DELETE FROM dossier_reader_job WHERE thread_key = p_thread;
  DELETE FROM dossier_privacy_marks WHERE thread_key = p_thread;
$$;

-- A reviewer can ask whether to skip this copy, never who wrote it.
CREATE OR REPLACE FUNCTION reader_holds_copy(p_public text) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM research_dossier_publications p
    JOIN research_dossiers d USING(dossier_number) JOIN dossier_reader_account a USING(account_key)
    WHERE p.public_number = p_public AND a.reader_hash IS NOT NULL);
$$;
REVOKE ALL ON FUNCTION reader_holds_copy(text) FROM PUBLIC;

-- The same allowlist as 0040. Only a passed own reading adds a public attribution.
CREATE OR REPLACE FUNCTION research_dossier_public_projection(stored jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  WITH parts AS (
    SELECT stored -> 'topic' ->> 'key' AS topic_key,
           coalesce(stored -> 'stamp', '{}'::jsonb) AS stamp,
           CASE WHEN jsonb_typeof(stored -> 'value' -> 'adds') = 'array' THEN stored -> 'value' -> 'adds'
             ELSE '[]'::jsonb END AS adds
  )
  SELECT jsonb_build_object(
    'schema', 'askrigor.public-dossier.v1',
    'question', stored -> 'question',
    'topic', jsonb_build_object(
      'key', stored -> 'topic' -> 'key',
      'name', stored -> 'topic' -> 'name',
      'other_names', coalesce(stored -> 'topic' -> 'other_names', '[]'::jsonb),
      'related', (SELECT coalesce(jsonb_agg(to_jsonb(related.key) ORDER BY related.first), '[]'::jsonb)
        FROM (SELECT element.key, min(element.place) AS first
                FROM jsonb_array_elements_text(coalesce(stored -> 'topic' -> 'related', '[]'::jsonb))
                     WITH ORDINALITY AS element(key, place)
               WHERE element.key IS DISTINCT FROM parts.topic_key AND element.key ~ '^[a-z0-9][a-z0-9._-]{0,199}$'
               GROUP BY element.key
               ORDER BY min(element.place)
               LIMIT 10) AS related)),
    'forms', coalesce(stored -> 'forms', '[]'::jsonb),
    'searches', (SELECT coalesce(jsonb_agg(research_dossier_pick(item.value, ARRAY['id', 'database', 'query',
        'date_range', 'records_found']) ORDER BY item.place), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce(stored -> 'searches', '[]'::jsonb)) WITH ORDINALITY AS item(value, place)),
    'studies', (SELECT coalesce(jsonb_agg(research_dossier_pick(item.value, ARRAY['id', 'identifiers', 'kind', 'form',
        'dose', 'route', 'population', 'comparator', 'design', 'participants', 'read', 'decision', 'decision_reason'])
        ORDER BY item.place), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce(stored -> 'studies', '[]'::jsonb)) WITH ORDINALITY AS item(value, place)),
    'results', (SELECT coalesce(jsonb_agg(research_dossier_pick(item.value, ARRAY['id', 'study', 'outcome', 'comparator',
        'follow_up', 'direction', 'certainty', 'figure', 'provenance', 'calculation', 'group_sizes'])
        ORDER BY item.place), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce(stored -> 'results', '[]'::jsonb)) WITH ORDINALITY AS item(value, place)),
    'findings', (SELECT coalesce(jsonb_agg(research_dossier_pick(item.value, ARRAY['id', 'claim', 'certainty', 'kind',
        'applies_to', 'form', 'population_key', 'rests_on', 'what_would_change_it', 'importance'])
        || jsonb_build_object('hard_to_find', coalesce(parts.adds ? (item.value ->> 'id'), false))
        ORDER BY item.place), '[]'::jsonb)
      FROM jsonb_array_elements(coalesce(stored -> 'findings', '[]'::jsonb)) WITH ORDINALITY AS item(value, place)),
    'coverage', (SELECT coalesce(jsonb_object_agg(area.key, research_dossier_pick(area.value,
        ARRAY['status', 'search', 'reason'])), '{}'::jsonb)
      FROM jsonb_each(coalesce(stored -> 'coverage', '{}'::jsonb)) AS area),
    'open_trails', coalesce(stored -> 'open_trails', '[]'::jsonb),
    'value', research_dossier_pick(stored -> 'value', ARRAY['quick_answer', 'reason', 'confidence'])
      || '{"judged_by": "researching_ai"}'::jsonb,
    'checked', jsonb_build_object(
      'on', left(coalesce(parts.stamp ->> 'saved_at', ''), 10),
      'askrigor_version', coalesce(parts.stamp ->> 'askrigor_version', ''),
      'receipts_checked', coalesce((parts.stamp ->> 'receipts_checked')::numeric, 0),
      'checks', coalesce(parts.stamp -> 'checks', '[]'::jsonb),
      'not_checked', coalesce(parts.stamp -> 'not_checked', '[]'::jsonb),
      'privacy_reading', coalesce(parts.stamp ->> 'privacy_reading' = 'pass', false))
      || CASE WHEN parts.stamp ->> 'privacy_reading' = 'pass' AND parts.stamp ->> 'privacy_reader' = 'own_reader'
           THEN '{"privacy_reader":"own_reader"}'::jsonb ELSE '{}'::jsonb END
      || CASE WHEN jsonb_typeof(parts.stamp -> 'hrp') = 'string' THEN jsonb_build_object('hrp', parts.stamp -> 'hrp')
           ELSE '{}'::jsonb END
  ) || CASE WHEN stored ? 'community' THEN jsonb_build_object('community', research_dossier_pick(stored -> 'community',
         ARRAY['communities', 'threads_read', 'people', 'report_quality'])) ELSE '{}'::jsonb END
    FROM parts;
$function$;

-- A later unpair cannot turn this version into a paid reading or allow automatic publication.
CREATE OR REPLACE FUNCTION private_reading_reason(acct text, vid uuid) RETURNS text
LANGUAGE sql SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM research_dossier_versions v JOIN research_dossiers d USING(dossier_number)
    WHERE v.version_id = vid AND d.account_key = acct AND v.payload_json #>> '{stamp,privacy_reader}' = 'own_reader')
    THEN 'own_reader'
    WHEN EXISTS (SELECT FROM dossier_reader_account WHERE account_key = acct AND reader_hash IS NOT NULL)
    THEN 'reader_enrolled' END;
$$;
REVOKE ALL ON FUNCTION private_reading_reason(text,uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION publish_research_dossier_version(
  target_account_key text,
  target_version_id uuid,
  target_payload jsonb,
  target_compared text[],
  target_conflict_check text,
  target_conflict_findings text[],
  change_time timestamptz
)
RETURNS TABLE (outcome text, public_number text, state text, hold_reasons text[], conflicts_with text[])
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE blocked text;
BEGIN
  blocked := private_reading_reason($1,$2);
  IF blocked IS NOT NULL THEN
    RETURN QUERY SELECT blocked, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;
  RETURN QUERY SELECT * FROM submit_research_dossier_publication($1, $2, $3, $4, $5, $6, $7, NULL);
END
$function$;

CREATE OR REPLACE FUNCTION publish_own_research_dossier(
  target_account_key text,
  target_version_id uuid,
  target_payload jsonb,
  target_compared text[],
  target_conflict_check text,
  target_conflict_findings text[],
  change_time timestamptz,
  inspected_sha256 text
)
RETURNS TABLE (outcome text, public_number text, state text, hold_reasons text[], conflicts_with text[])
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE blocked text;
BEGIN
  blocked := private_reading_reason($1,$2);
  IF inspected_sha256 IS NULL THEN
    RAISE EXCEPTION 'RESEARCH_DOSSIER_PUBLISH_INPUT_INVALID';
  END IF;
  IF blocked = 'reader_enrolled' THEN
    RETURN QUERY SELECT blocked, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;
  IF blocked = 'own_reader' THEN
    -- 0068 rechecks the designated owner, current version, digest, pass and public projection.
    -- Ignore any purported comparison. Under topic locks 0040 admits an empty set and holds
    -- a nonempty or changed set as conflict_check_pending. No override, even after unpairing.
    RETURN QUERY SELECT * FROM submit_research_dossier_publication($1, $2, $3, $4, 'not_read', '{}', $7, $8);
    RETURN;
  END IF;
  RETURN QUERY SELECT * FROM submit_research_dossier_publication($1, $2, $3, $4, $5, $6, $7, $8);
END
$function$;

-- The app supplies the operation, never an untrusted request body. prepare is
-- internal to the verdict handler. Only claim can return fields over HTTP.
CREATE OR REPLACE FUNCTION dossier_reader(op text, q jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE
  lifetime CONSTANT interval := interval '7 days';
  acct text := q->>'account';
  t timestamptz := clock_timestamp();
  a dossier_reader_account%ROWTYPE;
  j dossier_reader_job%ROWTYPE;
  c jsonb;
  reply jsonb;
  v record;
  newest uuid;
  denied CONSTANT jsonb := '{"status":"unavailable"}';
BEGIN
  IF op = 'sweep' THEN
    DELETE FROM dossier_reader_pair WHERE expires_at <= t;
    DELETE FROM dossier_reader_account stale WHERE stale.reader_hash IS NULL AND stale.since_at <= t - interval '10 minutes'
      AND NOT EXISTS (SELECT FROM dossier_reader_pair WHERE confirmed_by = stale.account_key);
    DELETE FROM dossier_reader_job WHERE ended_at <= t - lifetime;
    PERFORM finish_dossier_reading(id, jsonb_build_object('status',
      CASE WHEN expires_at <= t THEN 'expired' ELSE 'switched_off' END))
      FROM dossier_reader_job WHERE ended_at IS NULL AND (expires_at <= t OR q->>'enabled' = 'false'
        OR NOT coalesce((q->'dev') ? left(account_key,12), false));
    RETURN '{"status":"ok"}';
  END IF;
  IF op = 'begin_pair' THEN
    IF (SELECT count(*) FROM dossier_reader_pair WHERE expires_at > t) >= 100 THEN RETURN denied; END IF;
    INSERT INTO dossier_reader_pair(code_hash, proof_hash, expires_at)
      VALUES(q->>'code',q->>'proof',t + interval '10 minutes');
    RETURN '{"status":"pairing"}';
  END IF;
  IF op = 'exchange' THEN
    SELECT confirmed_by INTO acct FROM dossier_reader_pair WHERE proof_hash = q->>'proof' AND expires_at > t;
    IF acct IS NULL THEN RETURN '{"status":"pending"}'; END IF;
  ELSIF op IN ('peek','claim','prepare','settle') THEN
    SELECT account_key INTO acct FROM dossier_reader_account WHERE reader_hash = q->>'reader';
    IF acct IS NULL THEN RETURN '{"status":"not_paired"}'; END IF;
  END IF;
  IF op IN ('exchange','peek','claim','prepare','settle') AND
     NOT coalesce((q->'dev') ? left(acct,12),false) THEN RETURN denied; END IF;
  IF op = 'policy' THEN
    RETURN jsonb_build_object('status',coalesce(private_reading_reason(acct,(q->>'version')::uuid),'ordinary'));
  END IF;
  IF op = 'page' OR op = 'revoke' THEN
    PERFORM 1 FROM research_use_accounts WHERE account_key = acct FOR NO KEY UPDATE;
    IF NOT FOUND THEN RETURN denied; END IF;
  ELSIF NOT dossier_save_allowed(acct) THEN RETURN denied;
  END IF;
  t := clock_timestamp();
  IF op = 'confirm' THEN
    INSERT INTO dossier_reader_account(account_key) VALUES(acct) ON CONFLICT DO NOTHING;
    UPDATE dossier_reader_account SET
      attempts = CASE WHEN since_at <= t - interval '10 minutes' THEN 1 ELSE attempts+1 END,
      since_at = CASE WHEN since_at <= t - interval '10 minutes' THEN t ELSE since_at END
      WHERE account_key = acct AND reader_hash IS NULL AND (attempts < 5 OR since_at <= t - interval '10 minutes');
    IF NOT FOUND THEN RETURN denied; END IF;
    DELETE FROM dossier_reader_pair WHERE confirmed_by = acct AND expires_at <= t;
    UPDATE dossier_reader_pair SET confirmed_by = acct WHERE code_hash = q->>'code'
      AND expires_at > t AND confirmed_by IS NULL AND NOT EXISTS
      (SELECT 1 FROM dossier_reader_pair WHERE confirmed_by = acct);
    IF FOUND THEN RETURN '{"status":"confirmed"}'; END IF;
    RETURN denied;
  END IF;
  SELECT * INTO a FROM dossier_reader_account WHERE account_key = acct FOR UPDATE;
  IF op = 'exchange' THEN
    DELETE FROM dossier_reader_pair WHERE proof_hash = q->>'proof' AND confirmed_by = acct AND expires_at > t;
    IF NOT FOUND OR a.reader_hash IS NOT NULL THEN RETURN denied; END IF;
    UPDATE dossier_reader_account SET reader_hash = q->>'reader', paired_at = t, last_seen = NULL WHERE account_key = acct;
    IF FOUND THEN RETURN '{"status":"paired"}'; END IF;
    RETURN denied;
  END IF;
  IF op = 'revoke' THEN
    DELETE FROM dossier_reader_pair WHERE confirmed_by = acct;
    UPDATE dossier_reader_account SET reader_hash = NULL, last_seen = NULL, paired_at = NULL WHERE account_key = acct;
    PERFORM finish_dossier_reading(id,'{"status":"revoked"}') FROM dossier_reader_job
      WHERE account_key = acct AND ended_at IS NULL;
    RETURN '{"status":"revoked"}';
  END IF;
  PERFORM finish_dossier_reading(id,'{"status":"expired"}') FROM dossier_reader_job
    WHERE account_key = acct AND ended_at IS NULL AND expires_at <= t;
  IF op = 'page' THEN
    RETURN jsonb_build_object('status','page','paired',a.reader_hash IS NOT NULL,'pairedAt',a.paired_at,
      'lastSeen',a.last_seen,'confirming',EXISTS(SELECT FROM dossier_reader_pair WHERE confirmed_by = acct AND expires_at > t),
      -- A pending copy can outlive the short-lived reading result. No text or public link.
      'pendingComparisons',coalesce((SELECT jsonb_agg(jsonb_build_object('number',d.dossier_number,
        'version',saved.version_number) ORDER BY d.dossier_number, saved.version_number)
        FROM research_dossiers d JOIN research_dossier_versions saved USING(dossier_number)
        JOIN research_dossier_public_versions held ON held.version_id = saved.version_id
        WHERE d.account_key = acct AND d.erased_at IS NULL AND saved.erased_at IS NULL
          AND held.state = 'held' AND 'conflict_check_pending' = ANY(held.hold_reasons)
          AND held.public_payload #>> '{checked,privacy_reader}' = 'own_reader'),'[]'),
      'jobs',coalesce((SELECT jsonb_agg(display ORDER BY created_at DESC) FROM (
        SELECT created_at, jsonb_build_object('written',created_at,'expires',expires_at,'correctUntil',correct_until,
          'triedAt', CASE WHEN ended_at IS NULL AND claimed_until <= t THEN claimed_at END) ||
          coalesce(result,'{"status":"waiting"}') AS display FROM dossier_reader_job WHERE account_key = acct
          ORDER BY ended_at DESC NULLS FIRST LIMIT 40) recent),'[]'));
  END IF;
  IF a.reader_hash IS NULL THEN RETURN denied; END IF;
  IF op = 'queue' THEN
    c := q->'candidate';
    -- Under the account lock, replace only a wait that ended without a verdict or replacement.
    DELETE FROM dossier_reader_job WHERE account_key = acct AND request_key = c->>'requestKey'
      AND ended_at IS NOT NULL AND result->>'status' IN ('revoked','switched_off','saving_off','expired');
    SELECT * INTO j FROM dossier_reader_job WHERE account_key = acct AND request_key = c->>'requestKey';
    IF FOUND THEN RETURN coalesce(j.result,jsonb_build_object('status','waiting','expires',j.expires_at)); END IF;
    SELECT version_id INTO newest FROM latest_research_dossier_version(acct,c->>'dossierKey');
    IF newest IS DISTINCT FROM (c->>'expectedPreviousVersionId')::uuid THEN RETURN denied; END IF;
    SELECT * INTO j FROM dossier_reader_job WHERE account_key = acct AND thread_key = c->>'threadKey'
      AND ended_at IS NULL FOR UPDATE;
    IF FOUND THEN
      IF (j.candidate#>>'{payload,stamp,finalized_at}')::timestamptz >
         (c#>>'{payload,stamp,finalized_at}')::timestamptz THEN RETURN '{"status":"superseded"}'; END IF;
      PERFORM finish_dossier_reading(j.id,'{"status":"superseded"}');
    END IF;
    IF (SELECT count(*) FROM dossier_reader_job WHERE account_key = acct AND ended_at IS NULL) >= 10 THEN
      RETURN '{"status":"full"}';
    END IF;
    INSERT INTO dossier_reader_job(id,account_key,thread_key,request_key,created_at,expires_at,correct_until,candidate,digest)
      VALUES((c->>'versionId')::uuid,acct,c->>'threadKey',c->>'requestKey',t,t + lifetime,
        (c->>'correctUntil')::timestamptz,c,q->>'digest') RETURNING * INTO j;
    RETURN jsonb_build_object('status','waiting','expires',j.expires_at);
  END IF;
  IF a.reader_hash IS DISTINCT FROM q->>'reader' THEN RETURN denied; END IF;
  UPDATE dossier_reader_account SET last_seen = t WHERE account_key = acct;
  IF op = 'peek' AND q->>'ticket' IS NOT NULL THEN
    SELECT * INTO j FROM dossier_reader_job WHERE ticket_hash = q->>'ticket' AND account_key = acct;
    IF NOT FOUND THEN RETURN '{"status":"stale"}'; END IF;
    IF j.result IS NOT NULL THEN RETURN j.result; END IF;
    RETURN jsonb_build_object('status', CASE WHEN j.claimed_until > t THEN 'claimed' ELSE 'stale' END);
  END IF;
  IF op IN ('peek','claim') THEN
    SELECT * INTO j FROM dossier_reader_job WHERE account_key = acct AND ended_at IS NULL
      AND (claimed_until IS NULL OR claimed_until <= t) AND expires_at > t ORDER BY claimed_until NULLS FIRST, created_at LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RETURN '{"status":"empty"}'; END IF;
    IF op = 'peek' THEN RETURN '{"status":"waiting"}'; END IF;
    UPDATE dossier_reader_job SET ticket_hash = q->>'ticket', claimed_at = t, claimed_until = least(expires_at,t + interval '5 minutes')
      WHERE id = j.id;
    RETURN jsonb_build_object('status','claimed','fields',j.candidate->'fields','digest',j.digest);
  END IF;
  IF op NOT IN ('prepare','settle') THEN RETURN denied; END IF;
  SELECT * INTO j FROM dossier_reader_job WHERE ticket_hash = q->>'ticket' AND account_key = acct FOR UPDATE;
  IF NOT FOUND THEN RETURN denied; END IF;
  IF j.result IS NOT NULL THEN RETURN j.result; END IF;
  IF j.claimed_until <= clock_timestamp() OR j.expires_at <= clock_timestamp()
     OR j.digest IS DISTINCT FROM q->>'digest' THEN RETURN denied; END IF;
  c := j.candidate;
  IF op = 'prepare' THEN RETURN jsonb_build_object('status','prepared','candidate',c,'at',t); END IF;
  SELECT version_id INTO newest FROM latest_research_dossier_version(acct,c->>'dossierKey');
  IF newest IS DISTINCT FROM (c->>'expectedPreviousVersionId')::uuid THEN
    reply := '{"status":"superseded"}';
  ELSIF q->>'decision' = 'refuse' AND EXISTS (SELECT FROM jsonb_array_elements(c->'fields') f
      WHERE f->>'path' = q->>'path') THEN
    PERFORM dossier_privacy_history(acct,j.thread_key,c->>'runKey',jsonb_build_array(jsonb_build_object(
      'rule','privacy_reading_' || (q->>'reason'),'path',q->>'path')));
    reply := jsonb_build_object('status','refused','reason',q->>'reason','path',q->>'path','correctUntil',j.correct_until);
  ELSIF q->>'decision' = 'pass' AND q->>'path' = '' AND q->>'reason' = 'none'
    AND q->'payload' = jsonb_set(c->'payload','{stamp,saved_at}',q->'savedAt') THEN
    SELECT * INTO v FROM append_research_dossier_version(acct,c->>'dossierKey',j.thread_key,j.request_key,
      c->>'inputSha256',q->'payload',q->>'payloadSha256',(c->>'cardNumber')::integer,c->'identifiers',
      newest,j.id,(q->>'savedAt')::timestamptz);
    IF v.outcome = 'account_refused' THEN RETURN denied; END IF;
    IF v.outcome = 'inserted' AND NOT EXISTS (SELECT FROM research_dossier_versions s WHERE s.version_id = j.id
       AND s.payload_json = q->'payload' AND s.payload_sha256 = q->>'payloadSha256') THEN
      RAISE EXCEPTION 'DOSSIER_READER_READBACK_FAILED';
    END IF;
    reply := jsonb_build_object('status', CASE WHEN v.outcome = 'inserted' THEN 'stored' ELSE 'duplicate' END,
      'number',v.dossier_number,'version',v.version_number);
  ELSE RETURN denied;
  END IF;
  PERFORM finish_dossier_reading(j.id,reply);
  RETURN reply;
END $$;
REVOKE ALL ON FUNCTION dossier_reader(text,jsonb) FROM PUBLIC;

-- As in 0040, but exclude paired writers before LIMIT. A held copy must not starve other accounts.
CREATE OR REPLACE FUNCTION list_research_dossier_privacy_pending(target_limit integer)
RETURNS TABLE (public_number text, version_number integer, public_payload jsonb, public_sha256 text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
#variable_conflict use_column
BEGIN
  IF target_limit IS NULL OR target_limit < 1 OR target_limit > 50 THEN
    RAISE EXCEPTION 'RESEARCH_DOSSIER_REVIEW_INPUT_INVALID';
  END IF;
  RETURN QUERY
  SELECT copy.public_number, copy.version_number, copy.public_payload, copy.public_sha256::text
    FROM research_dossier_public_versions copy
   WHERE copy.state = 'held' AND copy.erased_at IS NULL AND NOT copy.privacy_read
     AND copy.privacy_reading_outcome IS NULL AND copy.privacy_unavailable_reason IS DISTINCT FROM 'too_long'
     AND NOT reader_holds_copy(copy.public_number)
   ORDER BY copy.privacy_unavailable_at NULLS FIRST, copy.decided_at, copy.public_number, copy.version_number
   LIMIT target_limit;
END
$function$;

CREATE OR REPLACE FUNCTION list_research_dossier_admission_pending(target_limit integer)
RETURNS TABLE (public_number text, version_number integer, public_payload jsonb, public_sha256 text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
#variable_conflict use_column
BEGIN
  IF target_limit IS NULL OR target_limit < 1 OR target_limit > 50 THEN
    RAISE EXCEPTION 'RESEARCH_DOSSIER_REVIEW_INPUT_INVALID';
  END IF;
  RETURN QUERY
  SELECT copy.public_number, copy.version_number, copy.public_payload, copy.public_sha256::text
    FROM research_dossier_public_versions copy
   WHERE copy.state = 'held' AND copy.hold_reasons = ARRAY['privacy_reading_pending']::text[]
     AND copy.privacy_reading_outcome = 'passed' AND research_dossier_admissible(copy)
     AND NOT reader_holds_copy(copy.public_number)
   ORDER BY copy.privacy_reading_at, copy.public_number, copy.version_number
   LIMIT target_limit;
END
$function$;
