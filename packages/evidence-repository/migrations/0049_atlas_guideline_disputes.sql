-- Guideline subjects use only the private correction queue and owner notices.
-- The HTTP handler binds the slug and the sentence to a checked-in recommendation.
-- Migrations replay on startup. Broaden each identity constraint once.
DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'atlas_person_disputes'::regclass
    AND conname = 'atlas_person_disputes_subject_identity') THEN
    ALTER TABLE atlas_person_disputes
      DROP CONSTRAINT IF EXISTS atlas_person_disputes_subject_kind_check,
      DROP CONSTRAINT IF EXISTS atlas_person_disputes_check,
      ADD CONSTRAINT atlas_person_disputes_subject_identity CHECK (
        (subject_kind = 'publication' AND subject_id ~ '^P-[1-9][0-9]{3,}$') OR
        (subject_kind = 'news' AND subject_id ~ '^N-[1-9][0-9]*$') OR
        (subject_kind = 'glance' AND subject_id ~ '^G-[1-9][0-9]{3,}$') OR
        (subject_kind = 'guideline' AND length(subject_id) <= 100 AND subject_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
      );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'atlas_person_owner_notices'::regclass
    AND conname = 'atlas_person_owner_notices_subject_identity') THEN
    ALTER TABLE atlas_person_owner_notices
      DROP CONSTRAINT IF EXISTS atlas_person_owner_notices_subject_kind_check,
      DROP CONSTRAINT IF EXISTS atlas_person_owner_notices_check,
      ADD CONSTRAINT atlas_person_owner_notices_subject_identity CHECK (
        (subject_kind = 'publication' AND subject_id ~ '^P-[1-9][0-9]{3,}$') OR
        (subject_kind = 'news' AND subject_id ~ '^N-[1-9][0-9]*$') OR
        (subject_kind = 'glance' AND subject_id ~ '^G-[1-9][0-9]{3,}$') OR
        (subject_kind = 'guideline' AND length(subject_id) <= 100 AND subject_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
      );
  END IF;
END
$constraints$;

CREATE OR REPLACE FUNCTION atlas_person_subject_known(p_kind text, p_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT CASE
    WHEN p_kind = 'publication' THEN p_id ~ '^P-[1-9][0-9]{3,}$'
      AND EXISTS (SELECT 1 FROM atlas_publications publication WHERE publication.publication_number = p_id)
    WHEN p_kind = 'glance' THEN p_id ~ '^G-[1-9][0-9]{3,}$'
      AND EXISTS (SELECT 1 FROM atlas_glance_rows glance WHERE glance.row_number = substr(p_id, 3)::bigint)
    WHEN p_kind = 'news' THEN p_id ~ '^N-[1-9][0-9]*$'
    WHEN p_kind = 'guideline' THEN length(p_id) <= 100 AND p_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    ELSE false
  END
$function$;
REVOKE ALL ON FUNCTION atlas_person_subject_known(text, text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION open_atlas_guideline_reviews()
RETURNS TABLE(slug text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT DISTINCT subject_id FROM atlas_person_disputes
    WHERE subject_kind = 'guideline' AND resolved_at IS NULL
$function$;
REVOKE ALL ON FUNCTION open_atlas_guideline_reviews() FROM PUBLIC;

-- Only the operator's public explanation and the change of state go into page history.
CREATE TABLE IF NOT EXISTS atlas_guideline_review_history (
  change_number bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dispute_number bigint NOT NULL REFERENCES atlas_person_disputes(dispute_number),
  slug text NOT NULL, status text NOT NULL CHECK (status IN ('closed','reopened')),
  reason text NOT NULL, changed_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON atlas_guideline_review_history FROM PUBLIC;
DO $history_acl$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON atlas_guideline_review_history FROM askrigor_reader;
  END IF;
END
$history_acl$;

CREATE OR REPLACE FUNCTION change_atlas_guideline_dispute(p_slug text, p_number bigint, p_close boolean, p_reason text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  IF p_close IS NULL OR p_reason IS NULL OR length(trim(p_reason)) NOT BETWEEN 1 AND 500 THEN RETURN false; END IF;
  UPDATE atlas_person_disputes SET resolved_at = CASE WHEN p_close THEN now() END,
    resolution = CASE WHEN p_close THEN trim(p_reason) END
    WHERE subject_kind = 'guideline' AND subject_id = p_slug AND dispute_number = p_number
      AND (resolved_at IS NULL) = p_close;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO atlas_guideline_review_history(dispute_number, slug, status, reason)
    VALUES(p_number, p_slug, CASE WHEN p_close THEN 'closed' ELSE 'reopened' END, trim(p_reason));
  RETURN true;
END
$function$;
REVOKE ALL ON FUNCTION change_atlas_guideline_dispute(text,bigint,boolean,text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION resolve_atlas_guideline_dispute(p_slug text, p_number bigint, p_resolution text)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT change_atlas_guideline_dispute(p_slug, p_number, true, p_resolution)
$function$;
REVOKE ALL ON FUNCTION resolve_atlas_guideline_dispute(text,bigint,text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION atlas_guideline_review_history_for(p_slug text)
RETURNS TABLE(status text, reason text, changed_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT h.status, h.reason, h.changed_at FROM atlas_guideline_review_history h
  WHERE h.slug = p_slug ORDER BY h.change_number
$function$;
REVOKE ALL ON FUNCTION atlas_guideline_review_history_for(text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION list_atlas_guideline_disputes(p_after bigint)
RETURNS TABLE(dispute_number bigint, slug text, status text, received_at timestamptz, sentence text,
  what_is_wrong text, source_link text, email text, legal boolean)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT d.dispute_number, d.subject_id, CASE WHEN d.resolved_at IS NULL THEN 'open' ELSE 'closed' END,
    d.received_at, d.sentence, d.what_is_wrong, d.source_link, d.email, d.legal
  FROM atlas_person_disputes d WHERE d.subject_kind = 'guideline' AND d.dispute_number > p_after
  ORDER BY d.dispute_number LIMIT 200
$function$;
REVOKE ALL ON FUNCTION list_atlas_guideline_disputes(bigint) FROM PUBLIC;

CREATE OR REPLACE FUNCTION purge_atlas_person_disputes(p_before timestamptz)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  purged integer;
BEGIN
  IF p_before IS NULL THEN
    RAISE EXCEPTION 'ATLAS_PERSON_PURGE_INVALID';
  END IF;
  -- Keep an unanswered guideline report readable. Contact details still expire on the original schedule.
  UPDATE atlas_person_disputes AS d SET what_is_wrong = CASE
      WHEN d.subject_kind = 'guideline' AND d.resolved_at IS NULL THEN d.what_is_wrong END,
    source_link = NULL, email = NULL,
    text_deleted_at = CASE WHEN d.subject_kind <> 'guideline' OR d.resolved_at IS NOT NULL THEN p_before + interval '90 days' END
   WHERE d.received_at < p_before AND d.text_deleted_at IS NULL AND
     (d.subject_kind <> 'guideline' OR d.resolved_at IS NOT NULL OR d.source_link IS NOT NULL OR d.email IS NOT NULL);
  GET DIAGNOSTICS purged = ROW_COUNT;
  DELETE FROM atlas_person_removed_texts AS kept USING atlas_person_removals AS removal
   WHERE kept.removal_number = removal.removal_number AND removal.changed_at < p_before - interval '1005 days';
  UPDATE atlas_person_removals AS removal SET folded_names = '{}', context_keys = '{}'
   WHERE removal.changed_at < p_before - interval '1005 days'
     AND (cardinality(removal.folded_names) > 0 OR cardinality(removal.context_keys) > 0);
  RETURN purged;
END
$function$;
REVOKE ALL ON FUNCTION purge_atlas_person_disputes(timestamptz) FROM PUBLIC;
