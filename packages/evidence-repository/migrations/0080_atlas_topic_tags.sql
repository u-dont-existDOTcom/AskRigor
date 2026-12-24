SET search_path TO __SCHEMA__, public;

-- Reviewer choices live beside, not inside, the declaration or the strict publication/card JSON.
CREATE TABLE IF NOT EXISTS atlas_topic_tag_overrides (
  publication_number text PRIMARY KEY REFERENCES atlas_publications(publication_number) ON DELETE CASCADE,
  topic_tags jsonb NOT NULL CHECK (jsonb_typeof(topic_tags) = 'array' AND jsonb_array_length(topic_tags) <= 5),
  corrected_at timestamptz NOT NULL
);
REVOKE ALL ON TABLE atlas_topic_tag_overrides FROM PUBLIC;

-- A P or F refers to one finding. If an F has multiple publications, apply the same correction to
-- its current publications, rather than leaving a contradictory override on one of them.
CREATE OR REPLACE FUNCTION correct_atlas_topic_tags(item text, tags jsonb, at_time timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE target record; changed boolean := false;
BEGIN
 IF item !~ '^[PF]-[1-9][0-9]{3,}$' OR tags IS NULL OR jsonb_typeof(tags) <> 'array'
   OR jsonb_array_length(tags) > 5 THEN RETURN false; END IF;
 FOR target IN SELECT p.publication_number FROM atlas_publications p
   WHERE (p.publication_number=item OR p.atlas_number=item)
     AND p.state IN ('unreviewed','accepted','edited') AND p.kept_for_research_at IS NULL
     AND p.texts_erased_at IS NULL
   ORDER BY p.publication_number FOR UPDATE
 LOOP
   INSERT INTO atlas_topic_tag_overrides VALUES(target.publication_number,tags,at_time)
     ON CONFLICT(publication_number) DO UPDATE SET topic_tags=excluded.topic_tags, corrected_at=excluded.corrected_at;
   changed := true;
 END LOOP;
 RETURN changed;
END
$$;
REVOKE ALL ON FUNCTION correct_atlas_topic_tags(text,jsonb,timestamptz) FROM PUBLIC;

-- A fresh projection: no raw declarations, private card ids, review reasons or person readings.
-- Conservative withholding of tags for a recorded person/uncertain reading or removal; the page layer
-- additionally applies the exact current Release B sentence view (including stale/unread and cross-card removals).
CREATE OR REPLACE VIEW atlas_topic_tags_visible AS
 SELECT p.publication_number AS item_number, coalesce(o.topic_tags,c.topic_tags) AS topic_tags
 FROM atlas_publications p
 LEFT JOIN atlas_classifications c ON c.card_sha256=p.card_sha256 AND c.finding_number=p.finding_number
 LEFT JOIN atlas_topic_tag_overrides o ON o.publication_number=p.publication_number
 WHERE p.state IN ('unreviewed','accepted','edited') AND p.kept_for_research_at IS NULL
   AND p.texts_erased_at IS NULL AND p.published_json IS NOT NULL
   AND coalesce(o.topic_tags,c.topic_tags) IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM atlas_person_readings r, LATERAL jsonb_array_elements(r.sentences) s
      WHERE r.subject_kind='publication' AND r.subject_id=p.publication_number
        AND s->>'label' IN ('person','unsure','organization'))
   AND NOT EXISTS (SELECT 1 FROM atlas_person_removals r
      WHERE r.subject_kind='publication' AND r.subject_id=p.publication_number);
REVOKE ALL ON TABLE atlas_topic_tags_visible FROM PUBLIC;

CREATE OR REPLACE FUNCTION erase_atlas_tag_override()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
BEGIN
 DELETE FROM atlas_topic_tag_overrides WHERE publication_number=OLD.publication_number;
 RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION erase_atlas_tag_override() FROM PUBLIC;
DROP TRIGGER IF EXISTS erase_atlas_tag_override ON atlas_publications;
CREATE TRIGGER erase_atlas_tag_override AFTER UPDATE OF card_sha256,texts_erased_at ON atlas_publications
 FOR EACH ROW WHEN ((OLD.card_sha256 IS NOT NULL AND NEW.card_sha256 IS NULL)
                  OR (OLD.texts_erased_at IS NULL AND NEW.texts_erased_at IS NOT NULL))
 EXECUTE FUNCTION erase_atlas_tag_override();

DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_reader') THEN
   REVOKE ALL ON TABLE atlas_topic_tag_overrides FROM askrigor_reader;
   GRANT SELECT ON atlas_topic_tags_visible TO askrigor_reader;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_research_review') THEN
   GRANT EXECUTE ON FUNCTION correct_atlas_topic_tags(text,jsonb,timestamptz) TO askrigor_research_review;
 END IF;
END
$$;
