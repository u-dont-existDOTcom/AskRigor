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

CREATE OR REPLACE FUNCTION dossier_privacy_history(
  p_account text, p_thread text, p_run text, p_marks jsonb
) RETURNS TABLE(rule text, path text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
BEGIN
  PERFORM 1 FROM __SCHEMA__.research_use_accounts
    WHERE account_key = p_account AND status = 'ACTIVE' AND mode = 'FREE_CONTRIBUTOR'
      AND notice_version = 'free-contributor-v6-2026-11-15' AND findings_save IS TRUE FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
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
