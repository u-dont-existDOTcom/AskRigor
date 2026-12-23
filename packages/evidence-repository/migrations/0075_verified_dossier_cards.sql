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
    WHERE j.version_id = target AND NOT j.retired AND j.lease = ticket AND j.lease_until > clock_timestamp() FOR UPDATE;
  RETURN FOUND;
END
$function$;
REVOKE ALL ON FUNCTION lock_verified_dossier_card(uuid,uuid,integer,integer,text) FROM PUBLIC;

-- This is a random, private marker, never a grant or a version identifier.
-- Clear it on every subsequent Atlas update, including a separate moderation
-- decision. A plain card_replaced reason must never suffice to revive a row.
ALTER TABLE atlas_publications ADD COLUMN IF NOT EXISTS dossier_withdrawal_marker uuid;
CREATE OR REPLACE FUNCTION reset_dossier_withdrawal_marker()
RETURNS trigger LANGUAGE plpgsql SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  NEW.dossier_withdrawal_marker := NULL;
  RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION reset_dossier_withdrawal_marker() FROM PUBLIC;
DROP TRIGGER IF EXISTS reset_dossier_withdrawal_marker ON atlas_publications;
CREATE TRIGGER reset_dossier_withdrawal_marker BEFORE UPDATE ON atlas_publications
  FOR EACH ROW WHEN (OLD.dossier_withdrawal_marker IS NOT NULL)
  EXECUTE FUNCTION reset_dossier_withdrawal_marker();

-- The same transaction checks the lease, emits the original Atlas projection
-- through 0060, and binds only newly written P numbers. An independently
-- published row may satisfy a duplicate check but never belongs to this job.
CREATE OR REPLACE FUNCTION publish_verified_dossier_findings(
  target uuid, ticket uuid, displayed integer, card integer, digest text, drafts jsonb, publish_time timestamptz
)
RETURNS TABLE (
  publication_number text, card_number integer, card_sha256 text, finding_number smallint,
  published_json jsonb, state text, atlas_number text, held_because jsonb, withdrawn_because text,
  owner_reason text, published_at timestamptz, state_changed_at timestamptz, card_forgotten_at timestamptz,
  texts_erased_at timestamptz, outcome text
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  draft jsonb;
  written record;
  resume boolean;
  job dossier_publication_jobs%ROWTYPE;
BEGIN
  IF NOT lock_verified_dossier_card(target, ticket, displayed, card, digest) THEN
    RAISE EXCEPTION 'DOSSIER_CARD_VERSION_CHANGED';
  END IF;
  SELECT * INTO STRICT job FROM dossier_publication_jobs j WHERE j.version_id = target;
  IF jsonb_typeof(drafts) IS DISTINCT FROM 'array' OR jsonb_array_length(drafts) NOT BETWEEN 1 AND 5
     OR jsonb_array_length(drafts) <> (SELECT count(DISTINCT item ->> 'findingNumber') FROM jsonb_array_elements(drafts) item)
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(drafts) item
       WHERE coalesce(item ->> 'state', '') NOT IN ('unreviewed', 'held')
          OR coalesce(item ->> 'shownBy', 'automatic_showing') <> 'automatic_showing'
          OR item ? 'publicationDigest' OR item ? 'reviewedDuplicate') THEN
    RAISE EXCEPTION 'DOSSIER_CARD_POLICY';
  END IF;
  -- Lock findings in a stable order. Check each separately: a card can also
  -- contain a previously rejected finding or one with an independent decision.
  FOR draft IN SELECT item FROM jsonb_array_elements(drafts) item ORDER BY item ->> 'findingNumber' LOOP
    SELECT p.publication_number = ANY(job.paired_publications)
       AND p.dossier_withdrawal_marker = job.pair_token AND p.card_number = card
       AND p.state = 'withdrawn' AND p.withdrawn_because = 'card_replaced'
       AND p.shown_by = 'automatic_showing' AND p.owner_decision IS NULL AND p.owner_reason IS NULL
       AND p.card_forgotten_at IS NULL AND p.texts_erased_at IS NULL AND p.published_json = draft -> 'published'
       AND draft ->> 'state' = 'unreviewed' AND draft ->> 'shownBy' = 'automatic_showing'
      INTO resume FROM atlas_publications p
      WHERE p.card_sha256 = digest AND p.finding_number::text = draft ->> 'findingNumber' FOR UPDATE;
    SELECT * INTO STRICT written FROM publish_atlas_findings(card, digest, jsonb_build_array(draft),
      publish_time, coalesce(resume, false));
    IF written.outcome IN ('published','revived') THEN
      UPDATE dossier_publication_jobs j SET paired_publications = array_append(j.paired_publications, written.publication_number)
       WHERE j.version_id = target AND NOT written.publication_number = ANY(j.paired_publications);
    END IF;
    RETURN QUERY SELECT written.publication_number, written.card_number, written.card_sha256, written.finding_number,
      written.published_json, written.state, written.atlas_number, written.held_because, written.withdrawn_because,
      written.owner_reason, written.published_at, written.state_changed_at, written.card_forgotten_at,
      written.texts_erased_at, written.outcome;
  END LOOP;
END
$function$;
REVOKE ALL ON FUNCTION publish_verified_dossier_findings(uuid,uuid,integer,integer,text,jsonb,timestamptz) FROM PUBLIC;

-- A supersession can temporarily hide the exact findings of the original
-- version. Only the verified successor can recover them. Deletion, removal of
-- permission and moderation holds have no such recovery marker.
CREATE OR REPLACE FUNCTION withdraw_paired_dossier_findings()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  numbers text[];
  pair uuid;
  marker uuid;
BEGIN
  IF TG_TABLE_NAME = 'dossier_publication_jobs' THEN
    numbers := OLD.paired_publications;
    pair := OLD.pair_token;
    IF TG_OP = 'UPDATE' AND NOT OLD.retired THEN marker := OLD.pair_token; END IF;
  ELSE
    SELECT j.paired_publications, j.pair_token, CASE WHEN NEW.state = 'superseded' AND NOT j.retired THEN j.pair_token END
      INTO numbers, pair, marker FROM dossier_publication_jobs j WHERE j.version_id = OLD.version_id FOR UPDATE;
  END IF;
  IF coalesce(cardinality(numbers), 0) = 0 THEN RETURN NULL; END IF;
  -- During correction the findings can already be withdrawn before readback.
  -- Cancel only this pair's recovery, preserving the original withdrawal and any independent decisions.
  IF marker IS NULL THEN
    UPDATE atlas_publications p SET dossier_withdrawal_marker = NULL
     WHERE p.publication_number = ANY(numbers) AND p.state = 'withdrawn'
       AND p.dossier_withdrawal_marker = pair;
  END IF;
  UPDATE atlas_publications p
     SET state = 'withdrawn', withdrawn_because = 'card_replaced', owner_reason = NULL,
         state_changed_at = greatest(clock_timestamp(), p.state_changed_at),
         dossier_withdrawal_marker = marker
   WHERE p.publication_number = ANY(numbers) AND p.state IN ('unreviewed','held')
     AND p.owner_decision IS NULL AND p.shown_by IS DISTINCT FROM 'owner_action'
     AND p.card_forgotten_at IS NULL AND p.texts_erased_at IS NULL;
  RETURN NULL;
END
$function$;
REVOKE ALL ON FUNCTION withdraw_paired_dossier_findings() FROM PUBLIC;
DROP TRIGGER IF EXISTS withdraw_paired_dossier_findings_on_revoke ON dossier_publication_jobs;
CREATE TRIGGER withdraw_paired_dossier_findings_on_revoke AFTER DELETE OR UPDATE OF version_id ON dossier_publication_jobs
  FOR EACH ROW EXECUTE FUNCTION withdraw_paired_dossier_findings();
DROP TRIGGER IF EXISTS withdraw_paired_dossier_findings_on_hold ON research_dossier_public_versions;
CREATE TRIGGER withdraw_paired_dossier_findings_on_hold AFTER UPDATE OF state ON research_dossier_public_versions
  FOR EACH ROW WHEN (OLD.state = 'shown' AND NEW.state <> 'shown') EXECUTE FUNCTION withdraw_paired_dossier_findings();

-- A partially decided card skips the publisher. At the leased finish after
-- readback, restore just this pair's previously shown rows in place. Closure
-- alone grants nothing. Check decisions separately because a decision made
-- during correction need not have changed an already withdrawn publication.
CREATE OR REPLACE FUNCTION restore_undecided_dossier_findings()
RETURNS trigger LANGUAGE plpgsql SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  UPDATE atlas_publications p
     SET state = 'unreviewed', withdrawn_because = NULL, dossier_withdrawal_marker = NULL,
         state_changed_at = greatest(clock_timestamp(), p.state_changed_at)
    FROM research_dossier_versions v
   WHERE v.version_id = NEW.version_id AND v.erased_at IS NULL
     AND p.card_number = v.card_number AND p.card_sha256 = v.payload_json #>> '{stamp,card_sha256}'
     AND jsonb_typeof(v.payload_json #> '{stamp,card_safety_findings}') = 'array'
     AND NOT (v.payload_json #> '{stamp,card_safety_findings}' @> jsonb_build_array(p.finding_number))
     AND p.publication_number = ANY(NEW.paired_publications) AND p.dossier_withdrawal_marker = NEW.pair_token
     AND p.state = 'withdrawn' AND p.withdrawn_because = 'card_replaced' AND p.shown_by = 'automatic_showing'
     AND p.held_because IS NULL AND p.owner_decision IS NULL AND p.owner_reason IS NULL
     AND p.card_forgotten_at IS NULL AND p.texts_erased_at IS NULL
     AND EXISTS (SELECT 1 FROM atlas_card_decisions d WHERE d.card_number = p.card_number)
     AND NOT EXISTS (SELECT 1 FROM atlas_card_decisions d WHERE d.card_number = p.card_number
       AND d.item_kind = 'finding' AND d.item_number = p.finding_number);
  RETURN NULL;
END
$function$;
REVOKE ALL ON FUNCTION restore_undecided_dossier_findings() FROM PUBLIC;
DROP TRIGGER IF EXISTS restore_undecided_dossier_findings ON dossier_publication_jobs;
CREATE TRIGGER restore_undecided_dossier_findings AFTER UPDATE OF stage ON dossier_publication_jobs
  FOR EACH ROW WHEN (NEW.stage = 'card_reviewed' AND NOT NEW.retired AND OLD.lease IS NOT NULL
    AND NEW.lease IS NULL AND cardinality(NEW.paired_publications) > 0)
  EXECUTE FUNCTION restore_undecided_dossier_findings();

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_review') THEN
    GRANT EXECUTE ON FUNCTION publish_verified_dossier_findings(uuid,uuid,integer,integer,text,jsonb,timestamptz)
      TO askrigor_research_review;
    GRANT EXECUTE ON FUNCTION lock_verified_dossier_card(uuid,uuid,integer,integer,text) TO askrigor_research_review;
  END IF;
END
$roles$;
