SET search_path TO __SCHEMA__, public;

-- Called by the normal findings writer in the same transaction as publish_atlas_findings.
-- A lease alone does not grant publication rights, nor does a successful earlier HTTP read.
CREATE OR REPLACE FUNCTION lock_verified_dossier_card(
  target uuid, ticket uuid, displayed integer, card integer, digest text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  who text;
  dossier text;
BEGIN
  SELECT d.account_key, d.dossier_number INTO who, dossier
    FROM research_dossier_versions v JOIN research_dossiers d USING (dossier_number)
    WHERE v.version_id = target AND v.card_number = card AND v.payload_json #>> '{stamp,card_sha256}' = digest
      AND v.erased_at IS NULL AND d.erased_at IS NULL;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM research_use_accounts WHERE account_key = who FOR NO KEY UPDATE;
  PERFORM 1 FROM research_dossiers WHERE dossier_number = dossier FOR UPDATE;
  IF research_dossier_publication_route(who, target) IS NULL THEN RETURN false; END IF;
  PERFORM 1 FROM research_dossier_public_versions p
    WHERE p.version_id = target AND p.version_number = displayed AND p.state = 'shown'
      AND p.erased_at IS NULL AND p.public_payload IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM dossier_publication_jobs j
    WHERE j.version_id = target AND j.lease = ticket AND j.lease_until > clock_timestamp() FOR UPDATE;
  RETURN FOUND;
END
$function$;
REVOKE ALL ON FUNCTION lock_verified_dossier_card(uuid,uuid,integer,integer,text) FROM PUBLIC;

-- The outbox deletes the authorization when a newer private version replaces it, the grant changes
-- or the private record goes away. Removing a displayed version must also remove its automatic
-- unreviewed findings. Separately reviewed findings retain their own existing decision.
CREATE OR REPLACE FUNCTION withdraw_paired_dossier_findings()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  target_card integer;
BEGIN
  IF TG_TABLE_NAME = 'research_dossier_public_versions' AND
    NOT EXISTS (SELECT 1 FROM dossier_publication_jobs j WHERE j.version_id = OLD.version_id) THEN RETURN NULL; END IF;
  SELECT v.card_number INTO target_card FROM research_dossier_versions v WHERE v.version_id = OLD.version_id;
  IF target_card IS NOT NULL THEN
    PERFORM 1 FROM withdraw_atlas_publications(ARRAY[target_card], NULL, 'card_replaced', NULL, clock_timestamp());
  END IF;
  RETURN NULL;
END
$function$;
REVOKE ALL ON FUNCTION withdraw_paired_dossier_findings() FROM PUBLIC;
DROP TRIGGER IF EXISTS withdraw_paired_dossier_findings_on_revoke ON dossier_publication_jobs;
CREATE TRIGGER withdraw_paired_dossier_findings_on_revoke AFTER DELETE ON dossier_publication_jobs
  FOR EACH ROW EXECUTE FUNCTION withdraw_paired_dossier_findings();
DROP TRIGGER IF EXISTS withdraw_paired_dossier_findings_on_hold ON research_dossier_public_versions;
CREATE TRIGGER withdraw_paired_dossier_findings_on_hold AFTER UPDATE OF state ON research_dossier_public_versions
  FOR EACH ROW WHEN (OLD.state = 'shown' AND NEW.state <> 'shown') EXECUTE FUNCTION withdraw_paired_dossier_findings();
DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_review') THEN
    GRANT EXECUTE ON FUNCTION lock_verified_dossier_card(uuid,uuid,integer,integer,text) TO askrigor_research_review;
  END IF;
END
$roles$;
