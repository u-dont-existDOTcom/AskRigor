SET search_path TO __SCHEMA__, public;

-- Account-scoped counts only: the access role must never read the full log,
-- pairing credentials, or the dossier copies themselves. No deletion policy changes.
CREATE OR REPLACE FUNCTION research_withdrawal_counts(p_key text)
RETURNS TABLE(full_log bigint, reader_pairing bigint, waiting_copies bigint, learning bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
  SELECT
    (SELECT count(*) FROM __SCHEMA__.research_full_call_log WHERE account_key = p_key::char(64)),
    (CASE WHEN EXISTS (SELECT FROM __SCHEMA__.dossier_reader_account
      WHERE account_key = p_key AND reader_hash IS NOT NULL)
      OR EXISTS (SELECT FROM __SCHEMA__.dossier_reader_pair
      WHERE confirmed_by = p_key AND expires_at > CURRENT_TIMESTAMP) THEN 1 ELSE 0 END)::bigint,
    (SELECT count(*) FROM __SCHEMA__.dossier_reader_job WHERE account_key = p_key AND ended_at IS NULL),
    (CASE WHEN EXISTS (SELECT FROM __SCHEMA__.research_use_accounts
      WHERE account_key = p_key::char(64) AND conversation_learning IS TRUE) THEN 1 ELSE 0 END)::bigint
  WHERE p_key ~ '^[0-9a-f]{64}$';
$body$;
REVOKE ALL ON FUNCTION research_withdrawal_counts(text) FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT EXECUTE ON FUNCTION research_withdrawal_counts(text) TO askrigor_research_access;
  END IF;
END
$grants$;
