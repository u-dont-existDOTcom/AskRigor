SET search_path TO __SCHEMA__, public;

-- Recover a late *committed* checked card without waiting for a research client.
-- All prior version bytes stay intact; the server's separate exact card rebind creates one immutable successor.
-- The only new grant is a narrow function for the existing access role; no raw card is stored in PostgreSQL.
CREATE OR REPLACE FUNCTION schedule_dossier_publication()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  IF TG_TABLE_NAME = 'research_dossier_versions' THEN
    IF NEW.payload_json #>> '{stamp,publication_epoch}' IS NOT NULL AND EXISTS (
      SELECT 1 FROM research_dossiers d WHERE d.dossier_number = NEW.dossier_number
        AND research_dossier_publication_route(d.account_key::text, NEW.version_id) IS NOT NULL
    ) THEN
      -- Only a correction of the same signed card in the same grant inherits
      -- the pair. 0075 withdraws those rows until the new page is verified.
      UPDATE dossier_publication_jobs j
         SET version_id = NEW.version_id, stage = 'queued', stage_at = statement_timestamp(),
             due_at = statement_timestamp() + interval '1 minute', lease = NULL, lease_until = NULL, attempts = 0
        FROM research_dossier_versions prior
       WHERE j.version_id = NEW.previous_version_id AND NOT j.retired AND prior.version_id = j.version_id
         AND prior.dossier_number = NEW.dossier_number AND prior.card_number = NEW.card_number
         AND prior.payload_json #>> '{stamp,card_sha256}' = NEW.payload_json #>> '{stamp,card_sha256}'
         AND prior.payload_json #>> '{stamp,publication_epoch}' = NEW.payload_json #>> '{stamp,publication_epoch}';
      IF FOUND THEN RETURN NULL; END IF;
      -- Leave the foreground writer time to finish. Its public write wakes the readback immediately.
      INSERT INTO dossier_publication_jobs(version_id, stage, due_at)
        VALUES (NEW.version_id, 'queued', statement_timestamp() + interval '1 minute')
        ON CONFLICT DO NOTHING;
    END IF;
    DELETE FROM dossier_publication_jobs WHERE version_id = NEW.previous_version_id;
  ELSIF TG_TABLE_NAME = 'research_dossier_publication_grants' THEN
    -- Disabling future saves or switching plans is not an instruction to
    -- unpublish earlier work. Retain verified links and existing pairs, without runnable
    -- work. An explicit withdrawal or full revocation also removes old pairs.
    IF TG_OP <> 'DELETE' AND EXISTS (
      SELECT 1 FROM research_use_accounts a WHERE a.account_key = OLD.account_key AND a.status <> 'REVOKED'
        AND (NEW.route <> 'off' OR NEW.paused)
    ) THEN
      UPDATE dossier_publication_jobs j SET retired = true, due_at = NULL, lease = NULL, lease_until = NULL
        FROM research_dossier_versions v, research_dossiers d
        WHERE j.version_id = v.version_id AND v.dossier_number = d.dossier_number AND d.account_key = OLD.account_key
          AND (cardinality(j.paired_publications) > 0 OR j.stage IN ('verified','card_pending','card_reviewed','card_withdrawn'));
      DELETE FROM dossier_publication_jobs j USING research_dossier_versions v, research_dossiers d
        WHERE j.version_id = v.version_id AND v.dossier_number = d.dossier_number AND d.account_key = OLD.account_key
          AND NOT j.retired;
    ELSE
      DELETE FROM dossier_publication_jobs j USING research_dossier_versions v, research_dossiers d
        WHERE j.version_id = v.version_id AND v.dossier_number = d.dossier_number AND d.account_key = OLD.account_key;
    END IF;
  ELSIF TG_TABLE_NAME = 'research_dossier_events' THEN
    DELETE FROM dossier_publication_jobs WHERE version_id = NEW.version_id;
  ELSE
    -- A correction or admission after a privacy check requires fresh anonymous verification. A late
    -- worker holding a lease for the previous page or label cannot acknowledge the new one.
    IF NEW.version_id IS NULL THEN
      IF TG_OP = 'UPDATE' THEN DELETE FROM dossier_publication_jobs WHERE version_id = OLD.version_id; END IF;
    ELSIF EXISTS (SELECT 1 FROM dossier_publication_jobs WHERE version_id = NEW.version_id AND retired) THEN
      -- Preserve the fact that this stable public number passed readback. 0076 joins only a
      -- currently shown copy and distinguishes later review changes. Never restart the job.
      RETURN NULL;
    ELSIF NEW.state IN ('shown', 'held') THEN
      UPDATE dossier_publication_jobs
         SET stage = CASE WHEN NEW.state = 'shown' THEN 'readback' ELSE 'held' END,
             stage_at = statement_timestamp(), lease = NULL, lease_until = NULL, attempts = 0,
             due_at = CASE WHEN NEW.state = 'shown' THEN statement_timestamp()
               WHEN NEW.hold_reasons <@ ARRAY['conflict_check_pending', 'privacy_reading_pending']::text[]
                 AND NEW.privacy_reading_outcome IS DISTINCT FROM 'refused'
               THEN statement_timestamp() + interval '5 minutes'
               -- Binding only queues a successor. Confidence comes from the unchanged payload
               -- and the successor must repeat the conflict check. Never bypass a review decision.
               WHEN NEW.state = 'held' AND NEW.accepted_at IS NULL AND NEW.revision_of IS NULL
                 AND NEW.privacy_reading_outcome IS DISTINCT FROM 'refused'
                 AND NEW.hold_reasons @> ARRAY['safety_review_pending']::text[]
                 AND NEW.hold_reasons <@ ARRAY['safety_review_pending','not_high_confidence','conflict_check_pending']::text[]
                 AND EXISTS (SELECT 1 FROM research_dossier_versions v WHERE v.version_id = NEW.version_id
                   AND v.payload_json #>> '{stamp,card_pending}' = 'true'
                   AND jsonb_typeof(v.payload_json #> '{stamp,pending_card}') = 'object')
               THEN statement_timestamp() + interval '1 minute' END
       WHERE version_id = NEW.version_id AND NOT retired;
    ELSE
      -- A reviewed revision can supersede and replace the same private version within one transaction.
      UPDATE dossier_publication_jobs SET stage = 'held', stage_at = statement_timestamp(), due_at = NULL,
        lease = NULL, lease_until = NULL WHERE version_id = NEW.version_id AND NOT retired;
    END IF;
  END IF;
  RETURN NULL;
END
$function$;
REVOKE ALL ON FUNCTION schedule_dossier_publication() FROM PUBLIC;


CREATE OR REPLACE FUNCTION bind_pending_dossier_card(
  target uuid, ticket uuid, target_thread text, target_card integer, target_payload jsonb, target_sha256 text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  stored research_dossier_versions%ROWTYPE;
  dossier research_dossiers%ROWTYPE;
  copy research_dossier_public_versions%ROWTYPE;
  binding jsonb;
  expected jsonb;
  ids jsonb;
  repair_input text;
  repair_request text;
  appended record;
BEGIN
  IF target IS NULL OR ticket IS NULL OR target_thread IS NULL OR target_thread !~ '^[a-f0-9]{64}$'
    OR target_card IS NULL OR target_card <= 0 OR target_sha256 IS NULL OR target_sha256 !~ '^[a-f0-9]{64}$'
    OR target_payload IS NULL THEN RETURN false; END IF;
  SELECT d.* INTO dossier FROM research_dossiers d JOIN research_dossier_versions v USING(dossier_number)
    WHERE v.version_id = target;
  IF NOT FOUND THEN RETURN false; END IF;
  -- Same lock order as publish_verified_dossier_findings. Recheck everything under the locks.
  PERFORM 1 FROM research_use_accounts a WHERE a.account_key = dossier.account_key FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT d.* INTO dossier FROM research_dossiers d JOIN research_dossier_versions v USING(dossier_number)
    WHERE v.version_id = target FOR UPDATE OF d;
  IF NOT FOUND OR dossier.thread_key IS DISTINCT FROM target_thread OR dossier.erased_at IS NOT NULL
    OR research_dossier_publication_route(dossier.account_key::text, target) IS NULL THEN RETURN false; END IF;
  SELECT * INTO stored FROM research_dossier_versions v WHERE v.version_id = target;
  IF NOT FOUND OR stored.card_number IS NOT NULL OR stored.erased_at IS NOT NULL
    OR stored.payload_json #>> '{stamp,privacy_reading}' IS DISTINCT FROM 'pass'
    OR stored.payload_json #>> '{stamp,card_pending}' IS DISTINCT FROM 'true' THEN RETURN false; END IF;
  binding := stored.payload_json #> '{stamp,pending_card}';
  IF jsonb_typeof(binding) IS DISTINCT FROM 'object' OR binding ->> 'thread' IS DISTINCT FROM target_thread
    OR coalesce(binding ->> 'cardSha256','') !~ '^[a-f0-9]{64}$'
    OR coalesce(binding ->> 'recordSha256','') !~ '^[a-f0-9]{64}$'
    OR coalesce(binding ->> 'receiptSha256','') !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
  -- The worker cannot change a single checked content field, privacy stamp, receipt or safety declaration.
  expected := jsonb_set(stored.payload_json, '{stamp}',
    ((stored.payload_json -> 'stamp') - 'card_pending' - 'pending_card') || jsonb_build_object(
      'card_number',target_card,'card_sha256',binding->>'cardSha256','card_record_sha256',binding->>'recordSha256'));
  IF target_payload IS DISTINCT FROM expected THEN RETURN false; END IF;
  SELECT p.* INTO copy FROM research_dossier_public_versions p WHERE p.version_id = target
    ORDER BY p.version_number DESC LIMIT 1 FOR UPDATE;
  IF FOUND AND (copy.state <> 'held' OR copy.accepted_at IS NOT NULL OR copy.erased_at IS NOT NULL
    OR copy.revision_of IS NOT NULL OR copy.privacy_reading_outcome IS NOT DISTINCT FROM 'refused'
    OR NOT (copy.hold_reasons @> ARRAY['safety_review_pending']::text[]
      AND copy.hold_reasons <@ ARRAY['safety_review_pending','not_high_confidence','conflict_check_pending']::text[])
    ) THEN RETURN false; END IF;
  PERFORM 1 FROM dossier_publication_jobs j WHERE j.version_id = target AND NOT j.retired
    AND j.lease = ticket AND j.lease_until > clock_timestamp() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  -- Reconciliation has its own deterministic identity, not a replay of the original client request.
  repair_input := encode(sha256(convert_to('pending-card:' || stored.input_sha256 || ':' || target_card || ':' ||
    (binding->>'recordSha256'),'UTF8')),'hex');
  repair_request := encode(sha256(convert_to('pending-card-request:' || target || ':' || repair_input,'UTF8')),'hex');
  SELECT coalesce(jsonb_agg(jsonb_build_object('scheme',i.scheme,'value',i.value)),'[]'::jsonb) INTO ids
    FROM research_dossier_identifiers i WHERE i.version_id = target;
  SELECT * INTO appended FROM append_research_dossier_version(
    dossier.account_key::text,dossier.dossier_key::text,dossier.thread_key::text,repair_request,repair_input,
    target_payload,target_sha256,target_card,ids,target,gen_random_uuid(),clock_timestamp());
  RETURN appended.outcome = 'inserted' AND NOT appended.written_alongside;
END
$function$;
REVOKE ALL ON FUNCTION bind_pending_dossier_card(uuid,uuid,text,integer,jsonb,text) FROM PUBLIC;
DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT EXECUTE ON FUNCTION bind_pending_dossier_card(uuid,uuid,text,integer,jsonb,text) TO askrigor_research_access;
  END IF;
END
$roles$;
