SET search_path TO __SCHEMA__, public;

-- Additive, separate from the strict stored card and public finding schemas.
CREATE TABLE IF NOT EXISTS atlas_classifications (
  card_number integer NOT NULL CHECK (card_number > 0),
  card_sha256 text NOT NULL CHECK (card_sha256 ~ '^[a-f0-9]{64}$'),
  finding_number smallint NOT NULL CHECK (finding_number BETWEEN 1 AND 5),
  places jsonb CHECK (places IS NULL OR jsonb_typeof(places) = 'object'),
  place_keys text[] CHECK (place_keys IS NULL OR cardinality(place_keys) <= 3),
  topic_tags jsonb CHECK (topic_tags IS NULL OR jsonb_typeof(topic_tags) = 'array'),
  problems jsonb NOT NULL CHECK (jsonb_typeof(problems) = 'array'),
  declared_at timestamptz NOT NULL,
  PRIMARY KEY (card_sha256, finding_number)
);
CREATE INDEX IF NOT EXISTS atlas_classifications_card_idx ON atlas_classifications(card_number);
CREATE INDEX IF NOT EXISTS atlas_classifications_date_idx ON atlas_classifications(declared_at DESC, card_sha256, finding_number);
CREATE TABLE IF NOT EXISTS atlas_placement_overrides (
  item_number text PRIMARY KEY CHECK (item_number ~ '^[PF]-[1-9][0-9]{3,}$')
);
REVOKE ALL ON TABLE atlas_classifications, atlas_placement_overrides FROM PUBLIC;

CREATE OR REPLACE FUNCTION save_atlas_classification(card integer, digest text, finding_pos smallint,
  declared_places jsonb, keys text[], tags jsonb, dropped jsonb, at_time timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE erased_at timestamptz;
BEGIN
  -- Lock an existing publication before touching its sidecar, in the same order as the erasure trigger.
  -- A repeated save may attach to a publication but must never restore its erased declaration.
  SELECT p.texts_erased_at INTO erased_at FROM atlas_publications p
    WHERE p.card_sha256 = digest AND p.finding_number = finding_pos
    FOR UPDATE;
  IF erased_at IS NOT NULL THEN RETURN; END IF;
  INSERT INTO atlas_classifications AS old
    (card_number, card_sha256, finding_number, places, place_keys, topic_tags, problems, declared_at)
  VALUES (card, digest, finding_pos, declared_places, keys, tags, dropped, at_time)
  ON CONFLICT (card_sha256, finding_number) DO UPDATE SET
    places = coalesce(EXCLUDED.places, old.places),
    place_keys = coalesce(EXCLUDED.place_keys, old.place_keys),
    topic_tags = coalesce(EXCLUDED.topic_tags, old.topic_tags),
    -- When a later declaration does not replace the valid places, their cut markers must remain with those texts.
    problems = EXCLUDED.problems || CASE WHEN EXCLUDED.places IS NULL THEN
      coalesce((SELECT jsonb_agg(marker) FROM jsonb_array_elements_text(old.problems) AS cut(marker)
        WHERE marker ~ '^places[.](problem|kind|further)[.](reason|suggested_name): cut to (150|40) characters$'
          AND NOT (EXCLUDED.problems ? marker)), '[]'::jsonb)
      ELSE '[]'::jsonb END,
    declared_at = greatest(old.declared_at, EXCLUDED.declared_at)
  WHERE old.declared_at <= EXCLUDED.declared_at;
END
$$;
REVOKE ALL ON FUNCTION save_atlas_classification(integer,text,smallint,jsonb,text[],jsonb,jsonb,timestamptz) FROM PUBLIC;

-- Join on the same idempotent publication identity as publish_atlas_findings. There is no second copy of the
-- publication number to reconcile and no way for an older image to encounter new JSON fields.
CREATE OR REPLACE VIEW atlas_declared_places_visible AS
 SELECT p.publication_number AS item_number, c.place_keys
 FROM atlas_publications p JOIN atlas_classifications c
   ON c.card_sha256 = p.card_sha256 AND c.finding_number = p.finding_number
 WHERE p.state IN ('unreviewed','accepted','edited') AND p.kept_for_research_at IS NULL
   AND p.published_json IS NOT NULL AND c.place_keys IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM atlas_placements r WHERE r.item_number IN (p.publication_number,p.atlas_number))
   AND NOT EXISTS (SELECT 1 FROM atlas_placement_overrides r WHERE r.item_number IN (p.publication_number,p.atlas_number));
REVOKE ALL ON TABLE atlas_declared_places_visible FROM PUBLIC;

-- The old setters still work. The new wrapper records explicit clears even if there was no old home.
CREATE OR REPLACE FUNCTION set_atlas_placements_with_override(new_placements jsonb, place_time timestamptz)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE changed integer;
BEGIN
  SELECT set_atlas_placements_with_also_in(new_placements,place_time) INTO changed;
  INSERT INTO atlas_placement_overrides(item_number)
    SELECT value ->> 'item' FROM jsonb_array_elements(new_placements)
    WHERE value ->> 'item' ~ '^[PF]-[1-9][0-9]{3,}$'
    ON CONFLICT DO NOTHING;
  -- Giving a finding a home supersedes older explicit clears of its publications.
  -- A later explicit clear of a P number can still remove that publication from the tree.
  DELETE FROM atlas_placement_overrides o
    USING atlas_publications p, jsonb_array_elements(new_placements) AS entry(value)
    WHERE o.item_number = p.publication_number
      AND p.atlas_number = entry.value ->> 'item'
      AND entry.value ->> 'item' ~ '^F-[1-9][0-9]{3,}$'
      AND entry.value ->> 'subcategory' IS NOT NULL;
  RETURN changed;
END
$$;
REVOKE ALL ON FUNCTION set_atlas_placements_with_override(jsonb,timestamptz) FROM PUBLIC;

CREATE OR REPLACE VIEW atlas_cleared_placements AS
 SELECT o.item_number FROM atlas_placement_overrides o
 WHERE NOT EXISTS (SELECT 1 FROM atlas_placements p WHERE p.item_number=o.item_number);
REVOKE ALL ON TABLE atlas_cleared_placements FROM PUBLIC;

CREATE OR REPLACE FUNCTION inspect_atlas_classifications(since_time timestamptz, before_time timestamptz,
  before_digest text, before_position smallint, row_limit integer)
RETURNS TABLE(publication_number text, finding_number smallint, places jsonb, topic_tags jsonb,
  problems jsonb, declared_at timestamptz, cursor_digest text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
 SELECT p.publication_number,c.finding_number,c.places,c.topic_tags,c.problems,c.declared_at,c.card_sha256
 FROM atlas_classifications c LEFT JOIN atlas_publications p
   ON p.card_sha256=c.card_sha256 AND p.finding_number=c.finding_number
 WHERE c.declared_at >= since_time
   AND (before_time IS NULL OR (c.declared_at,c.card_sha256,c.finding_number) < (before_time,before_digest,before_position))
 ORDER BY c.declared_at DESC,c.card_sha256 DESC,c.finding_number DESC
 LIMIT greatest(0,least(row_limit,101));
$$;
REVOKE ALL ON FUNCTION inspect_atlas_classifications(timestamptz,timestamptz,text,smallint,integer) FROM PUBLIC;

-- Erase declarations when a publication is forgotten or its texts are erased, even when an old image performs
-- the withdrawal. Declarations of cards with no publication are deleted by forget_atlas_cards below.
CREATE OR REPLACE FUNCTION erase_atlas_classification_for_publication()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
BEGIN
  DELETE FROM atlas_classifications WHERE card_sha256=OLD.card_sha256 AND finding_number=OLD.finding_number;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION erase_atlas_classification_for_publication() FROM PUBLIC;
DROP TRIGGER IF EXISTS erase_atlas_classification_for_publication ON atlas_publications;
CREATE TRIGGER erase_atlas_classification_for_publication
 AFTER UPDATE OF card_sha256,texts_erased_at ON atlas_publications
 FOR EACH ROW WHEN ((OLD.card_sha256 IS NOT NULL AND NEW.card_sha256 IS NULL)
                  OR (OLD.texts_erased_at IS NULL AND NEW.texts_erased_at IS NOT NULL))
 EXECUTE FUNCTION erase_atlas_classification_for_publication();

DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_reader') THEN
   REVOKE ALL ON TABLE atlas_classifications,atlas_placement_overrides FROM askrigor_reader;
   GRANT SELECT ON atlas_declared_places_visible,atlas_cleared_placements TO askrigor_reader;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_research_review') THEN
   GRANT EXECUTE ON FUNCTION save_atlas_classification(integer,text,smallint,jsonb,text[],jsonb,jsonb,timestamptz),
     set_atlas_placements_with_override(jsonb,timestamptz),
     inspect_atlas_classifications(timestamptz,timestamptz,text,smallint,integer) TO askrigor_research_review;
 END IF;
END
$$;

CREATE OR REPLACE FUNCTION forget_atlas_cards(target_card_numbers integer[], forget_time timestamptz)
RETURNS TABLE (
  card_number integer,
  item_kind text,
  item_number smallint,
  decision text,
  public_number text,
  public_number_named_elsewhere boolean,
  forgotten_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog
AS $function$
#variable_conflict use_column
BEGIN
  IF target_card_numbers IS NULL
     OR cardinality(target_card_numbers) NOT BETWEEN 1 AND 100
     OR EXISTS (SELECT 1 FROM unnest(target_card_numbers) requested(card) WHERE requested.card IS NULL
                OR requested.card < 1)
     OR forget_time IS NULL
  THEN
    RAISE EXCEPTION 'ATLAS_REVIEW_INPUT_INVALID';
  END IF;
  DELETE FROM atlas_classifications WHERE card_number = ANY(target_card_numbers);
  RETURN QUERY
  WITH removed AS (
    DELETE FROM atlas_card_decisions forgotten
     WHERE forgotten.card_number = ANY(target_card_numbers)
    RETURNING forgotten.card_number, forgotten.item_kind, forgotten.item_number, forgotten.decision,
              forgotten.public_number
  )
  SELECT removed.card_number, removed.item_kind, removed.item_number, removed.decision, removed.public_number,
         CASE WHEN removed.public_number IS NULL THEN false ELSE EXISTS (
           SELECT 1 FROM atlas_card_decisions other
            WHERE other.public_number = removed.public_number
              AND NOT (other.card_number = ANY(target_card_numbers))
         ) END,
         forget_time
    FROM removed
   ORDER BY removed.card_number, removed.item_kind, removed.item_number;
END
$function$;

REVOKE ALL ON FUNCTION forget_atlas_cards(integer[], timestamptz) FROM PUBLIC;

CREATE OR REPLACE FUNCTION inspect_atlas_effective_places()
RETURNS TABLE(item_number text,place_keys text[],cleared boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
 SELECT v.item_number,v.place_keys,false FROM atlas_declared_places_visible v
 UNION ALL SELECT v.item_number,NULL::text[],true FROM atlas_cleared_placements v
$$;
REVOKE ALL ON FUNCTION inspect_atlas_effective_places() FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_research_review') THEN
   GRANT EXECUTE ON FUNCTION inspect_atlas_effective_places() TO askrigor_research_review;
 END IF;
END $$;
