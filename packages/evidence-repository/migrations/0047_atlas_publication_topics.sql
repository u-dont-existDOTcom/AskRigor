SET search_path TO __SCHEMA__, public;

-- An editorial topic belongs to the P-number's presentation, independently of its evidence and review status.
ALTER TABLE atlas_publications
  ADD COLUMN IF NOT EXISTS display_topic_key text,
  ADD COLUMN IF NOT EXISTS display_topic_label text;

ALTER TABLE atlas_publications
  DROP CONSTRAINT IF EXISTS atlas_publications_display_topic_check;
ALTER TABLE atlas_publications
  ADD CONSTRAINT atlas_publications_display_topic_check CHECK (
    (display_topic_key IS NULL AND display_topic_label IS NULL)
    OR (display_topic_key IS NOT NULL AND display_topic_label IS NOT NULL
        AND display_topic_key ~ '^[a-z0-9][a-z0-9._-]{0,199}$'
        AND char_length(btrim(display_topic_label)) BETWEEN 1 AND 200)
  );

CREATE OR REPLACE FUNCTION set_atlas_publication_topic(
  target_publication text, target_key text, target_label text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  -- Use the publication row's lock, shared with review, unpublishing and erasure.
  PERFORM 1 FROM atlas_publications
   WHERE publication_number = target_publication
     AND ((state = 'unreviewed' AND published_json IS NOT NULL) OR state IN ('accepted', 'edited'))
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  UPDATE atlas_publications
     SET display_topic_key = target_key, display_topic_label = target_label
   WHERE publication_number = target_publication
     AND (display_topic_key, display_topic_label) IS DISTINCT FROM (target_key, target_label);
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION set_atlas_publication_topic(text, text, text) FROM PUBLIC;

-- The reader has column-level access to publications.
DO $grant$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    GRANT SELECT (display_topic_key, display_topic_label) ON atlas_publications TO askrigor_reader;
  END IF;
END;
$grant$;
