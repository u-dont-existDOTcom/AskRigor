SET search_path TO __SCHEMA__, public;

-- Owner answer 453. The 0025 row is the home. Keep its shape and functions so the previous image and the report
-- functions in 0026 can still read and write it. The two available slots belong to that home and follow its lifetime.
CREATE TABLE IF NOT EXISTS atlas_also_in (
  item_number text NOT NULL REFERENCES atlas_placements(item_number) ON DELETE CASCADE,
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 2),
  category_key text NOT NULL CHECK (category_key ~ '^[a-z][a-z0-9-]{0,59}$'),
  subcategory_key text NOT NULL CHECK (subcategory_key ~ '^[a-z][a-z0-9-]{0,59}$'),
  PRIMARY KEY (item_number, slot),
  UNIQUE (item_number, category_key, subcategory_key)
);
REVOKE ALL ON TABLE atlas_also_in FROM PUBLIC;

-- A home set by the previous image or by report review may have been an extra place. Keep it only as the home.
CREATE OR REPLACE FUNCTION atlas_home_claims_its_place()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  DELETE FROM atlas_also_in extra
   WHERE extra.item_number = NEW.item_number AND extra.category_key = NEW.category_key
     AND extra.subcategory_key = NEW.subcategory_key;
  RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION atlas_home_claims_its_place() FROM PUBLIC;

DROP TRIGGER IF EXISTS atlas_home_claims_its_place ON atlas_placements;
CREATE TRIGGER atlas_home_claims_its_place AFTER UPDATE OF category_key, subcategory_key ON atlas_placements
  FOR EACH ROW WHEN (OLD.category_key IS DISTINCT FROM NEW.category_key
                    OR OLD.subcategory_key IS DISTINCT FROM NEW.subcategory_key)
  EXECUTE FUNCTION atlas_home_claims_its_place();

CREATE OR REPLACE VIEW atlas_placements_with_also_in AS
  SELECT home.item_number, home.category_key, home.subcategory_key, home.placed_at,
         COALESCE((SELECT jsonb_agg(jsonb_build_object('categoryKey', extra.category_key,
                    'subcategoryKey', extra.subcategory_key) ORDER BY extra.slot)
                   FROM atlas_also_in extra WHERE extra.item_number = home.item_number), '[]'::jsonb) AS also_in
    FROM atlas_placements home;
REVOKE ALL ON TABLE atlas_placements_with_also_in FROM PUBLIC;

CREATE OR REPLACE FUNCTION set_atlas_placements_with_also_in(new_placements jsonb, place_time timestamptz)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  entry jsonb;
  extra jsonb;
  changed integer;
BEGIN
  IF jsonb_typeof(new_placements) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'ATLAS_PLACEMENT_INPUT_INVALID';
  END IF;
  IF jsonb_array_length(new_placements) NOT BETWEEN 1 AND 200 OR place_time IS NULL THEN
    RAISE EXCEPTION 'ATLAS_PLACEMENT_INPUT_INVALID';
  END IF;
  FOR entry IN SELECT value FROM jsonb_array_elements(new_placements) LOOP
    IF jsonb_typeof(entry) IS DISTINCT FROM 'object' OR NOT COALESCE(
      (jsonb_typeof(entry -> 'category') = 'null' AND jsonb_typeof(entry -> 'subcategory') = 'null') OR
      (jsonb_typeof(entry -> 'category') = 'string' AND jsonb_typeof(entry -> 'subcategory') = 'string'), false)
    THEN
      RAISE EXCEPTION 'ATLAS_PLACEMENT_INPUT_INVALID';
    END IF;
    IF NOT (entry ? 'also_in') THEN CONTINUE; END IF;
    IF jsonb_typeof(entry -> 'also_in') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'ATLAS_PLACEMENT_INPUT_INVALID';
    END IF;
    IF jsonb_array_length(entry -> 'also_in') > 2 OR
       (entry ->> 'category' IS NULL AND jsonb_array_length(entry -> 'also_in') > 0)
    THEN
      RAISE EXCEPTION 'ATLAS_PLACEMENT_INPUT_INVALID';
    END IF;
    FOR extra IN SELECT value FROM jsonb_array_elements(entry -> 'also_in') LOOP
      IF jsonb_typeof(extra -> 'category') IS DISTINCT FROM 'string'
         OR jsonb_typeof(extra -> 'subcategory') IS DISTINCT FROM 'string'
         OR (extra ->> 'category') !~ '^[a-z][a-z0-9-]{0,59}$'
         OR (extra ->> 'subcategory') !~ '^[a-z][a-z0-9-]{0,59}$'
         OR (extra ->> 'category' = entry ->> 'category' AND extra ->> 'subcategory' = entry ->> 'subcategory')
      THEN
        RAISE EXCEPTION 'ATLAS_PLACEMENT_INPUT_INVALID';
      END IF;
    END LOOP;
    IF (SELECT count(DISTINCT (value ->> 'category', value ->> 'subcategory'))
          FROM jsonb_array_elements(entry -> 'also_in')) <> jsonb_array_length(entry -> 'also_in')
    THEN
      RAISE EXCEPTION 'ATLAS_PLACEMENT_INPUT_INVALID';
    END IF;
  END LOOP;

  -- The old function validates the batch and takes the home row locks. Order concurrent new batches by item.
  SELECT set_atlas_placements(
    (SELECT jsonb_agg(value - 'also_in' ORDER BY value ->> 'item') FROM jsonb_array_elements(new_placements)),
    place_time) INTO changed;
  FOR entry IN SELECT value FROM jsonb_array_elements(new_placements) LOOP
    IF NOT (entry ? 'also_in') OR entry ->> 'category' IS NULL THEN CONTINUE; END IF;
    DELETE FROM atlas_also_in WHERE item_number = entry ->> 'item';
    INSERT INTO atlas_also_in (item_number, slot, category_key, subcategory_key)
      SELECT entry ->> 'item', ordinality::smallint, value ->> 'category', value ->> 'subcategory'
        FROM jsonb_array_elements(entry -> 'also_in') WITH ORDINALITY;
  END LOOP;
  RETURN changed;
END
$function$;
REVOKE ALL ON FUNCTION set_atlas_placements_with_also_in(jsonb, timestamptz) FROM PUBLIC;

CREATE OR REPLACE FUNCTION inspect_atlas_placements_with_also_in()
RETURNS TABLE (placement_item text, placement_category text, placement_subcategory text, placement_placed_at timestamptz,
               placement_also_in jsonb)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT item_number, category_key, subcategory_key, placed_at, also_in
    FROM atlas_placements_with_also_in ORDER BY item_number
$function$;
REVOKE ALL ON FUNCTION inspect_atlas_placements_with_also_in() FROM PUBLIC;
