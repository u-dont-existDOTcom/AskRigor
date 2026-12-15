SET search_path TO __SCHEMA__, public;

-- Store caller-reviewed topics apart from legacy placements. On rollback, the
-- previous runtime sees the same underlying topic and will not send the new topic to its paid reader.
ALTER TABLE atlas_publications
  ADD COLUMN IF NOT EXISTS caller_topic_key text,
  ADD COLUMN IF NOT EXISTS caller_topic_label text,
  ADD COLUMN IF NOT EXISTS caller_topic_review_sha256 text;
ALTER TABLE atlas_publications DROP CONSTRAINT IF EXISTS atlas_publications_caller_topic_review_check;
ALTER TABLE atlas_publications ADD CONSTRAINT atlas_publications_caller_topic_review_check CHECK (
  (caller_topic_key IS NULL AND caller_topic_label IS NULL AND caller_topic_review_sha256 IS NULL)
  OR (caller_topic_key IS NOT NULL AND caller_topic_label IS NOT NULL AND caller_topic_review_sha256 IS NOT NULL
    AND caller_topic_key ~ '^[a-z0-9][a-z0-9._-]{0,199}$'
    AND char_length(btrim(caller_topic_label)) BETWEEN 1 AND 200
    AND caller_topic_review_sha256 = encode(sha256(convert_to(
      'askrigor.atlas.topic.v1' || chr(10) || publication_number || chr(10)
      || caller_topic_key || chr(10) || caller_topic_label, 'UTF8')), 'hex')
  )
);

CREATE OR REPLACE FUNCTION set_atlas_caller_reviewed_topic(
  target_publication text, target_key text, target_label text, caller_review_sha256 text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  -- Share the publication row's lock with review, unpublishing and erasure.
  PERFORM 1 FROM atlas_publications
   WHERE publication_number = target_publication
     AND ((state = 'unreviewed' AND published_json IS NOT NULL) OR state IN ('accepted', 'edited'))
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  UPDATE atlas_publications
     SET caller_topic_key = target_key, caller_topic_label = target_label,
         caller_topic_review_sha256 = caller_review_sha256
   WHERE publication_number = target_publication
     AND (caller_topic_key, caller_topic_label, caller_topic_review_sha256)
         IS DISTINCT FROM (target_key, target_label, caller_review_sha256);
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION set_atlas_caller_reviewed_topic(text, text, text, text) FROM PUBLIC;

DO $grant$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    GRANT SELECT (caller_topic_key, caller_topic_label, caller_topic_review_sha256) ON atlas_publications TO askrigor_reader;
  END IF;
END;
$grant$;
