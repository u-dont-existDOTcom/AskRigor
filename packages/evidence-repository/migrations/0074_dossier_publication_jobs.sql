SET search_path TO __SCHEMA__, public;

-- #477. The version and its work item commit together. Do not backfill older private saves or keep a
-- second copy of the dossier, a chat, a provider response, an account identifier or exception text.
CREATE TABLE IF NOT EXISTS dossier_publication_jobs (
  version_id uuid PRIMARY KEY REFERENCES research_dossier_versions(version_id),
  stage text NOT NULL,
  stage_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  due_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  lease uuid,
  lease_until timestamptz,
  CHECK ((lease IS NULL) = (lease_until IS NULL))
);
-- Refresh the allowed stages when replaying this migration over an existing queue.
ALTER TABLE dossier_publication_jobs DROP CONSTRAINT IF EXISTS dossier_publication_jobs_stage_check;
ALTER TABLE dossier_publication_jobs ADD CONSTRAINT dossier_publication_jobs_stage_check
  CHECK (stage IN ('queued', 'retry', 'held', 'repair', 'readback', 'page_missing',
    'card_pending', 'card_reviewed', 'card_withdrawn', 'verified'));

-- A finding can be committed before the worker acknowledges the pair. Keep its
-- actual P numbers in the same transaction, independent of the job stage.
ALTER TABLE dossier_publication_jobs
  ADD COLUMN IF NOT EXISTS paired_publications text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pair_token uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS retired boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS dossier_publication_due_idx ON dossier_publication_jobs(due_at, version_id)
  WHERE due_at IS NOT NULL;
REVOKE ALL ON TABLE dossier_publication_jobs FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON TABLE dossier_publication_jobs FROM askrigor_reader;
  END IF;
END
$$;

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
               THEN statement_timestamp() + interval '5 minutes' END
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

DROP TRIGGER IF EXISTS dossier_publication_append ON research_dossier_versions;
CREATE TRIGGER dossier_publication_append AFTER INSERT ON research_dossier_versions
  FOR EACH ROW EXECUTE FUNCTION schedule_dossier_publication();
-- Name order matters here as well. On withdrawal, handle public copies
-- before jobs, after explicit withdrawal of the copies or
-- research_dossier_public_follow_private on a private event.
DROP TRIGGER IF EXISTS withdraw_dossier_publication_jobs_after_grant ON research_dossier_publication_grants;
CREATE TRIGGER withdraw_dossier_publication_jobs_after_grant AFTER UPDATE OF epoch OR DELETE ON research_dossier_publication_grants
  FOR EACH ROW EXECUTE FUNCTION schedule_dossier_publication();
DROP TRIGGER IF EXISTS withdraw_dossier_publication_jobs_after_event ON research_dossier_events;
CREATE TRIGGER withdraw_dossier_publication_jobs_after_event AFTER INSERT ON research_dossier_events
  FOR EACH ROW WHEN (NEW.event IN ('withdrawn','erased','rejected')) EXECUTE FUNCTION schedule_dossier_publication();
DROP TRIGGER IF EXISTS dossier_publication_recheck ON research_dossier_public_versions;
CREATE TRIGGER dossier_publication_recheck AFTER INSERT OR UPDATE OF state, accepted_at, privacy_reading_outcome,
  version_id ON research_dossier_public_versions FOR EACH ROW EXECUTE FUNCTION schedule_dossier_publication();

-- No request can select a dossier by number. Only eligible, already-consented work is returned. Neither
-- a transaction nor a connection is held over a remote check. A process that crashes loses its lease.
CREATE OR REPLACE FUNCTION claim_dossier_publication_job(ticket uuid)
RETURNS TABLE (version_id uuid, version_number integer, dossier_number text, dossier_key text,
  payload_sha256 text, account_key text, notice_version text, publication_epoch uuid, route text,
  card_number integer, card_sha256 text, public_number text, public_version integer, public_state text,
  hold_reasons text[], accepted boolean, topic_key text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  target uuid;
  authorized text;
BEGIN
  IF ticket IS NULL THEN RETURN; END IF;
  SELECT j.version_id INTO target FROM dossier_publication_jobs j
    WHERE NOT j.retired AND j.due_at <= statement_timestamp() AND (j.lease_until IS NULL OR j.lease_until <= statement_timestamp())
    ORDER BY j.due_at, j.version_id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT research_dossier_publication_route(d.account_key::text, v.version_id) INTO authorized
    FROM research_dossier_versions v JOIN research_dossiers d ON d.dossier_number = v.dossier_number
    WHERE v.version_id = target AND v.erased_at IS NULL AND d.erased_at IS NULL;
  IF authorized IS NULL THEN
    DELETE FROM dossier_publication_jobs j WHERE j.version_id = target;
    RETURN;
  END IF;
  UPDATE dossier_publication_jobs j SET lease = ticket, lease_until = statement_timestamp() + interval '5 minutes'
    WHERE j.version_id = target;
  RETURN QUERY SELECT v.version_id, v.version_number, v.dossier_number, d.dossier_key::text,
    v.payload_sha256::text, d.account_key::text, a.notice_version::text, g.epoch, authorized,
    v.card_number, v.payload_json #>> '{stamp,card_sha256}', p.public_number, p.version_number,
    p.state, coalesce(p.hold_reasons, '{}'::text[]), p.accepted_at IS NOT NULL, p.topic_key
    FROM research_dossier_versions v
    JOIN research_dossiers d ON d.dossier_number = v.dossier_number
    JOIN research_use_accounts a ON a.account_key = d.account_key
    JOIN research_dossier_publication_grants g ON g.account_key = d.account_key
    LEFT JOIN LATERAL (
      SELECT pv.* FROM research_dossier_public_versions pv WHERE pv.version_id = v.version_id
      ORDER BY pv.version_number DESC LIMIT 1
    ) p ON true
    WHERE v.version_id = target;
END
$function$;
REVOKE ALL ON FUNCTION claim_dossier_publication_job(uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION finish_dossier_publication_job(target uuid, ticket uuid, result text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  IF result IS NULL OR result NOT IN ('confirm','retry','held','repair','readback','page_missing','card_pending','card_reviewed','card_withdrawn','verified')
    THEN RETURN false; END IF;
  PERFORM 1 FROM dossier_publication_jobs j JOIN research_dossier_versions v ON v.version_id = j.version_id
    JOIN research_dossiers d ON d.dossier_number = v.dossier_number
    WHERE j.version_id = target AND NOT j.retired AND j.lease = ticket AND j.lease_until > statement_timestamp()
      AND research_dossier_publication_route(d.account_key::text, target) IS NOT NULL
    FOR UPDATE OF j;
  IF NOT FOUND THEN RETURN false; END IF;
  IF result IN ('verified','card_pending','card_reviewed','card_withdrawn') AND NOT EXISTS (
    SELECT 1 FROM research_dossier_public_versions p JOIN research_dossier_versions v USING (version_id)
      WHERE p.version_id = target AND p.state = 'shown' AND p.erased_at IS NULL
        AND (result NOT IN ('card_reviewed','card_withdrawn') OR v.card_number IS NOT NULL)) THEN RETURN false; END IF;
  IF result = 'confirm' THEN RETURN true; END IF;
  UPDATE dossier_publication_jobs j SET lease = NULL, lease_until = NULL, stage = result,
    stage_at = CASE WHEN j.stage = result THEN j.stage_at ELSE statement_timestamp() END,
    attempts = CASE WHEN result IN ('verified','card_reviewed','card_withdrawn') THEN 0 ELSE least(j.attempts + 1, 12) END,
    due_at = CASE WHEN result IN ('held','repair','card_reviewed','card_withdrawn') THEN NULL
      WHEN result = 'verified' THEN statement_timestamp() + interval '1 day'
      WHEN result = 'readback' THEN statement_timestamp()
      ELSE statement_timestamp() + interval '1 minute' * least(360, (1 << least(j.attempts, 9))) END
    WHERE j.version_id = target;
  RETURN true;
END
$function$;
REVOKE ALL ON FUNCTION finish_dossier_publication_job(uuid, uuid, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION dossier_publication_job_status()
RETURNS TABLE (stage text, count bigint, oldest_seconds bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT j.stage, count(*), greatest(0, floor(extract(epoch FROM statement_timestamp() - min(j.stage_at))))::bigint
    FROM dossier_publication_jobs j WHERE NOT j.retired GROUP BY j.stage ORDER BY j.stage;
$function$;
REVOKE ALL ON FUNCTION dossier_publication_job_status() FROM PUBLIC;
