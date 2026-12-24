SET search_path TO __SCHEMA__, public;

-- Reviewer choices live beside, not inside, the declaration or the strict publication/card JSON.
CREATE TABLE IF NOT EXISTS atlas_topic_tag_overrides (
  item_number text PRIMARY KEY CHECK (item_number ~ '^[PF]-[1-9][0-9]{3,}$'),
  topic_tags jsonb NOT NULL CHECK (jsonb_typeof(topic_tags) = 'array' AND jsonb_array_length(topic_tags) <= 5),
  corrected_at timestamptz NOT NULL
);
REVOKE ALL ON TABLE atlas_topic_tag_overrides FROM PUBLIC;

-- A P or F refers to one finding. Once accepted, store its canonical F choice so a different
-- publication of that exact finding inherits it too. A pre-acceptance P correction remains eligible.
-- The latest reviewer correction wins; a later AI declaration never does.
CREATE OR REPLACE FUNCTION correct_atlas_topic_tags(item text, tags jsonb, at_time timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE target record; chosen text;
BEGIN
 IF item !~ '^[PF]-[1-9][0-9]{3,}$' OR tags IS NULL OR jsonb_typeof(tags) <> 'array'
   OR jsonb_array_length(tags) > 5 THEN RETURN false; END IF;
 FOR target IN SELECT p.publication_number,p.atlas_number FROM atlas_publications p
   WHERE (p.publication_number=item OR p.atlas_number=item)
     AND p.state IN ('unreviewed','accepted','edited') AND p.kept_for_research_at IS NULL
     AND p.texts_erased_at IS NULL AND p.card_sha256 IS NOT NULL
   ORDER BY p.publication_number FOR UPDATE
 LOOP
   chosen := coalesce(target.atlas_number,target.publication_number);
 END LOOP;
 IF chosen IS NULL THEN RETURN false; END IF;
 INSERT INTO atlas_topic_tag_overrides VALUES(chosen,tags,at_time)
   ON CONFLICT(item_number) DO UPDATE SET topic_tags=excluded.topic_tags, corrected_at=excluded.corrected_at;
 RETURN true;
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
 LEFT JOIN LATERAL (SELECT topic_tags FROM atlas_topic_tag_overrides r
   WHERE r.item_number IN (p.publication_number,p.atlas_number)
   ORDER BY r.corrected_at DESC,(r.item_number=p.publication_number) DESC LIMIT 1) o ON true
 WHERE p.state IN ('unreviewed','accepted','edited') AND p.kept_for_research_at IS NULL
   AND p.texts_erased_at IS NULL AND p.card_sha256 IS NOT NULL AND p.published_json IS NOT NULL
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
 DELETE FROM atlas_topic_tag_overrides WHERE item_number=OLD.publication_number;
 IF OLD.atlas_number IS NOT NULL AND NOT EXISTS (SELECT 1 FROM atlas_publications p
   WHERE p.atlas_number=OLD.atlas_number AND p.card_sha256 IS NOT NULL AND p.texts_erased_at IS NULL) THEN
   DELETE FROM atlas_topic_tag_overrides WHERE item_number=OLD.atlas_number;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION erase_atlas_tag_override() FROM PUBLIC;
DROP TRIGGER IF EXISTS erase_atlas_tag_override ON atlas_publications;
CREATE TRIGGER erase_atlas_tag_override AFTER UPDATE OF card_sha256,texts_erased_at ON atlas_publications
 FOR EACH ROW WHEN ((OLD.card_sha256 IS NOT NULL AND NEW.card_sha256 IS NULL)
                  OR (OLD.texts_erased_at IS NULL AND NEW.texts_erased_at IS NOT NULL))
 EXECUTE FUNCTION erase_atlas_tag_override();
DROP TRIGGER IF EXISTS delete_atlas_tag_override ON atlas_publications;
CREATE TRIGGER delete_atlas_tag_override AFTER DELETE ON atlas_publications
 FOR EACH ROW EXECUTE FUNCTION erase_atlas_tag_override();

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
