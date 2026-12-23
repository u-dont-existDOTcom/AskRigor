SET search_path TO __SCHEMA__, public;

-- The authenticated account sees its last ten current attempts or earlier verified links.
-- A retired job never authorizes a write or exposes an unverified public number.
-- An active job needs fresh verification on every change. A stopped job can keep a previously verified
-- link while a version of the same private record is shown, without claiming a fresh check. A private number,
-- unpublished public number, title or piece of somebody else's work never leaves this function.
CREATE OR REPLACE FUNCTION own_dossier_publication_status(target_account_key text)
RETURNS TABLE (started timestamptz, stage text, paired boolean, public_number text, displayed integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT v.created_at, CASE
    WHEN j.retired AND j.stage = 'card_pending' THEN 'retired_pending'
    WHEN j.retired THEN 'retired_link'
    WHEN j.stage = 'repair' AND v.payload_json #>> '{stamp,card_pending}' = 'true'
      THEN 'card_repair' ELSE j.stage END,
    v.card_number IS NOT NULL OR coalesce(v.payload_json #>> '{stamp,card_pending}' = 'true', false),
    p.public_number, p.version_number
    FROM research_dossiers d JOIN research_dossier_versions v USING (dossier_number)
    JOIN dossier_publication_jobs j ON j.version_id = v.version_id
    LEFT JOIN research_dossier_public_versions p
      ON p.version_id = v.version_id AND p.state = 'shown' AND p.erased_at IS NULL
      AND p.public_payload IS NOT NULL AND j.stage IN ('verified','card_pending','card_reviewed','card_withdrawn')
   WHERE target_account_key ~ '^[a-f0-9]{64}$' AND d.account_key = target_account_key
     AND d.erased_at IS NULL AND v.erased_at IS NULL
     AND EXISTS (SELECT 1 FROM research_use_accounts a WHERE a.account_key = d.account_key AND a.status = 'ACTIVE')
     AND ((NOT j.retired AND research_dossier_publication_route(target_account_key, v.version_id) IS NOT NULL)
       OR (j.retired AND p.public_number IS NOT NULL))
   ORDER BY v.created_at DESC, v.version_id LIMIT 10;
$function$;
REVOKE ALL ON FUNCTION own_dossier_publication_status(text) FROM PUBLIC;
DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT EXECUTE ON FUNCTION own_dossier_publication_status(text) TO askrigor_research_access;
  END IF;
END
$roles$;
