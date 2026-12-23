SET search_path TO __SCHEMA__, public;

-- Short-lived diagnostics for a later submission. No refused value, input digest or dossier version.
CREATE TABLE IF NOT EXISTS dossier_privacy_marks (
  thread_key char(64) NOT NULL CHECK (thread_key ~ '^[a-f0-9]{64}$'),
  run_key char(64) NOT NULL CHECK (run_key ~ '^[a-f0-9]{64}$'),
  rule text NOT NULL CHECK (rule IN (
    'secret_like_data', 'direct_identifier', 'personal_narrative', 'raw_conversation', 'unsafe_url',
    'quoted_material', 'control_or_markup', 'prompt_injection_like_text', 'youtube_reference', 'youtube_comment_material', 'held_card_finding',
    'contact_details',
    'unscreened_script', 'mixed_script', 'date_of_birth', 'location_detail', 'personal_name', 'first_person',
    'personal_relation', 'privacy_reading_names_a_person', 'privacy_reading_birth_date',
    'privacy_reading_where_someone_lives', 'privacy_reading_contact_details', 'privacy_reading_personal_health_story',
    'privacy_reading_relative_or_household', 'privacy_reading_copied_conversation', 'privacy_reading_other_personal_detail'
  )),
  path text NOT NULL CHECK (length(path) <= 200 AND path ~ '^[a-z_]+(\[[0-9]+\]|\.[a-z_]+)*$'),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (thread_key, run_key, rule, path)
);
CREATE INDEX IF NOT EXISTS dossier_privacy_marks_expiry ON dossier_privacy_marks (expires_at);
REVOKE ALL ON TABLE dossier_privacy_marks FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON TABLE dossier_privacy_marks FROM askrigor_reader;
  END IF;
END $$;

-- Private append and refusal history have exactly the same notice and consent boundary.
-- Only the two definer functions call this. Keep the account lock to the end of each transaction.
CREATE OR REPLACE FUNCTION dossier_save_allowed(p_account text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO pg_catalog, pg_temp AS $body$
BEGIN
  PERFORM 1 FROM __SCHEMA__.research_use_accounts
    WHERE account_key = p_account AND status = 'ACTIVE' AND mode = 'FREE_CONTRIBUTOR'
      AND notice_version = 'free-contributor-v6-2026-11-15' AND findings_save IS TRUE FOR NO KEY UPDATE;
  RETURN FOUND;
END $body$;
REVOKE ALL ON FUNCTION dossier_save_allowed(text) FROM PUBLIC;

-- Reapply 0037's append with the account check factored out. Preserve the existing signature and grants.
-- This replaces the 0037 definition on every start. Put any future change to
-- append_research_dossier_version in a new migration numbered after 0071.
CREATE OR REPLACE FUNCTION append_research_dossier_version(
  target_account_key text,
  target_dossier_key text,
  target_thread_key text,
  target_request_key text,
  target_input_sha256 text,
  target_payload jsonb,
  target_payload_sha256 text,
  target_card_number integer,
  target_identifiers jsonb,
  expected_previous_version_id uuid,
  target_version_id uuid,
  change_time timestamptz
)
RETURNS TABLE (
  outcome text,
  dossier_number text,
  version_number integer,
  version_id uuid,
  payload_sha256 text,
  written_alongside boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
#variable_conflict use_column
DECLARE
  dossier_row research_dossiers%ROWTYPE;
  existing research_dossier_versions%ROWTYPE;
  latest research_dossier_versions%ROWTYPE;
  has_latest boolean;
  next_dossier bigint;
  next_number integer;
  alongside boolean;
BEGIN
  IF target_account_key IS NULL OR target_account_key !~ '^[a-f0-9]{64}$'
     OR target_dossier_key IS NULL OR target_dossier_key !~ '^[a-f0-9]{64}$'
     OR target_thread_key IS NULL OR target_thread_key !~ '^[a-f0-9]{64}$'
     OR target_request_key IS NULL OR target_request_key !~ '^[a-f0-9]{64}$'
     OR target_input_sha256 IS NULL OR target_input_sha256 !~ '^[a-f0-9]{64}$'
     OR target_payload_sha256 IS NULL OR target_payload_sha256 !~ '^[a-f0-9]{64}$'
     OR target_payload IS NULL OR jsonb_typeof(target_payload) <> 'object'
     OR target_identifiers IS NULL OR jsonb_typeof(target_identifiers) <> 'array'
     OR jsonb_array_length(target_identifiers) > 400
     OR (target_card_number IS NOT NULL AND target_card_number <= 0)
     OR target_version_id IS NULL OR change_time IS NULL THEN
    RAISE EXCEPTION 'RESEARCH_DOSSIER_INPUT_INVALID';
  END IF;

  IF NOT __SCHEMA__.dossier_save_allowed(target_account_key) THEN
    RETURN QUERY SELECT 'account_refused'::text, NULL::text, NULL::integer, NULL::uuid, NULL::text, NULL::boolean;
    RETURN;
  END IF;

  SELECT * INTO dossier_row FROM research_dossiers stored WHERE stored.dossier_key = target_dossier_key FOR UPDATE;
  IF NOT FOUND THEN
    -- Four digits at least, and every digit past them (Codex's review, finding 8: lpad cuts a longer number).
    next_dossier := nextval('research_dossier_number_seq');
    INSERT INTO research_dossiers (dossier_number, dossier_key, account_key, thread_key, created_at)
    VALUES ('ARD-' || lpad(next_dossier::text, greatest(4, length(next_dossier::text)), '0'), target_dossier_key,
      target_account_key, target_thread_key, change_time)
    ON CONFLICT (dossier_key) DO NOTHING;
    SELECT * INTO dossier_row FROM research_dossiers stored WHERE stored.dossier_key = target_dossier_key FOR UPDATE;
  END IF;
  IF dossier_row.account_key IS DISTINCT FROM target_account_key
     OR dossier_row.thread_key IS DISTINCT FROM target_thread_key THEN
    RAISE EXCEPTION 'RESEARCH_DOSSIER_IDENTITY_MISMATCH';
  END IF;

  SELECT stored.* INTO existing
    FROM research_dossier_requests request
    JOIN research_dossier_versions stored ON stored.version_id = request.version_id
   WHERE request.request_key = target_request_key;
  IF FOUND THEN
    IF existing.dossier_number <> dossier_row.dossier_number
       OR (existing.input_sha256 IS NOT NULL AND existing.input_sha256 <> target_input_sha256) THEN
      RAISE EXCEPTION 'RESEARCH_DOSSIER_REQUEST_KEY_MISMATCH';
    END IF;
    RETURN QUERY SELECT 'replayed'::text, existing.dossier_number, existing.version_number, existing.version_id,
      existing.payload_sha256::text, existing.written_alongside;
    RETURN;
  END IF;

  SELECT * INTO latest FROM research_dossier_versions stored
   WHERE stored.dossier_number = dossier_row.dossier_number
   ORDER BY stored.version_number DESC
   LIMIT 1;
  has_latest := FOUND;
  IF has_latest AND latest.input_sha256 = target_input_sha256
     AND NOT EXISTS (
       SELECT 1 FROM research_dossier_events event
        WHERE event.version_id = latest.version_id AND event.event IN ('withdrawn', 'rejected', 'erased')
     ) THEN
    INSERT INTO research_dossier_requests (request_key, version_id, input_sha256, recorded_at)
    VALUES (target_request_key, latest.version_id, target_input_sha256, change_time);
    RETURN QUERY SELECT 'same_as_latest'::text, latest.dossier_number, latest.version_number, latest.version_id,
      latest.payload_sha256::text, latest.written_alongside;
    RETURN;
  END IF;
  next_number := CASE WHEN has_latest THEN latest.version_number + 1 ELSE 1 END;
  alongside := has_latest AND expected_previous_version_id IS DISTINCT FROM latest.version_id;

  INSERT INTO research_dossier_versions (version_id, dossier_number, version_number, previous_version_id,
    input_sha256, payload_json, payload_sha256, card_number, written_alongside, created_at)
  VALUES (target_version_id, dossier_row.dossier_number, next_number,
    CASE WHEN has_latest THEN latest.version_id END, target_input_sha256, target_payload,
    target_payload_sha256, target_card_number, alongside, change_time);
  INSERT INTO research_dossier_requests (request_key, version_id, input_sha256, recorded_at)
  VALUES (target_request_key, target_version_id, target_input_sha256, change_time);
  INSERT INTO research_dossier_identifiers (version_id, scheme, value)
  SELECT target_version_id, item ->> 'scheme', item ->> 'value'
    FROM jsonb_array_elements(target_identifiers) AS item
  ON CONFLICT DO NOTHING;
  INSERT INTO research_dossier_events (version_id, event, reason, happened_at)
  VALUES (target_version_id, 'submitted', NULL, change_time);

  RETURN QUERY SELECT 'inserted'::text, dossier_row.dossier_number, next_number, target_version_id,
    target_payload_sha256, alongside;
END
$function$;

REVOKE ALL ON FUNCTION append_research_dossier_version(
  text, text, text, text, text, jsonb, text, integer, jsonb, uuid, uuid, timestamptz
) FROM PUBLIC;

CREATE OR REPLACE FUNCTION dossier_privacy_history(
  p_account text, p_thread text, p_run text, p_marks jsonb
) RETURNS TABLE(rule text, path text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
BEGIN
  IF NOT __SCHEMA__.dossier_save_allowed(p_account) THEN
    RAISE EXCEPTION 'RESEARCH_DOSSIER_ACCOUNT_REFUSED';
  END IF;
  DELETE FROM __SCHEMA__.dossier_privacy_marks WHERE expires_at <= now();
  INSERT INTO __SCHEMA__.dossier_privacy_marks (thread_key, run_key, rule, path, expires_at)
    SELECT DISTINCT p_thread, p_run, m.rule, m.path, now() + interval '24 hours'
    FROM jsonb_to_recordset(p_marks) AS m(rule text, path text)
    ON CONFLICT ON CONSTRAINT dossier_privacy_marks_pkey DO UPDATE SET expires_at = excluded.expires_at;
  RETURN QUERY SELECT m.rule, m.path FROM __SCHEMA__.dossier_privacy_marks m
    WHERE m.thread_key = p_thread AND m.run_key = p_run AND m.expires_at > now() ORDER BY m.rule, m.path;
END $body$;
REVOKE ALL ON FUNCTION dossier_privacy_history(text, text, text, jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION erase_dossier_privacy_history(p_thread text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
  DELETE FROM __SCHEMA__.dossier_privacy_marks WHERE thread_key = p_thread;
$body$;
REVOKE ALL ON FUNCTION erase_dossier_privacy_history(text) FROM PUBLIC;
