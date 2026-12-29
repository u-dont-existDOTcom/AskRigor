-- Reader pages: report problem/kind and glance problem, independent of the legacy placement.
-- No existing row is classified. The old decision, proposal and reader signatures keep working.
CREATE TABLE IF NOT EXISTS atlas_report_reader_places (
  report_number bigint PRIMARY KEY REFERENCES atlas_reports(report_number) ON DELETE CASCADE,
  problem_key text CHECK (problem_key IN (
      'bladder-and-kidneys', 'blood-sugar', 'brain-and-memory', 'cancer', 'colds-flu-and-infections',
      'dizziness-balance-and-ears', 'eyes', 'gut-health', 'heart-and-blood-pressure', 'home-and-environment',
      'hospital-care', 'joints-muscles-and-pain', 'long-term-illnesses', 'lungs-breathing-and-allergies', 'mens-health',
      'mental-health-and-stress', 'neck-and-back-pain', 'skin-hair-and-nails', 'sleep', 'strength-and-fitness',
      'diet-and-weight', 'womens-health')),
  kind_key text CHECK (kind_key IN (
      'vaccines', 'supplements', 'medicines', 'herbs-and-plants', 'food-and-diet',
      'practices-and-therapies', 'tests-and-screening', 'toxins-and-detox')),
  CHECK (problem_key IS NOT NULL OR kind_key IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS atlas_glance_reader_places (
  row_number bigint PRIMARY KEY REFERENCES atlas_glance_rows(row_number) ON DELETE CASCADE,
  problem_key text NOT NULL CHECK (problem_key IN (
      'bladder-and-kidneys', 'blood-sugar', 'brain-and-memory', 'cancer', 'colds-flu-and-infections',
      'dizziness-balance-and-ears', 'eyes', 'gut-health', 'heart-and-blood-pressure', 'home-and-environment',
      'hospital-care', 'joints-muscles-and-pain', 'long-term-illnesses', 'lungs-breathing-and-allergies', 'mens-health',
      'mental-health-and-stress', 'neck-and-back-pain', 'skin-hair-and-nails', 'sleep', 'strength-and-fitness',
      'diet-and-weight', 'womens-health'))
);
REVOKE ALL ON TABLE atlas_report_reader_places, atlas_glance_reader_places FROM PUBLIC;

-- Only the effective keys for public rows, not the review's private queue.
CREATE OR REPLACE VIEW atlas_report_reader_places_visible AS
  SELECT 'R-' || published.report_number::text AS item_number,
         array_remove(ARRAY[places.problem_key,places.kind_key],NULL::text) AS place_keys
    FROM atlas_report_reader_places places JOIN atlas_reports published USING (report_number)
   WHERE published.state='published';
CREATE OR REPLACE VIEW atlas_glance_reader_places_visible AS
  SELECT places.row_number, places.problem_key
    FROM atlas_glance_reader_places places JOIN atlas_glance_rows shown USING (row_number)
   WHERE shown.state='shown';
REVOKE ALL ON TABLE atlas_report_reader_places_visible, atlas_glance_reader_places_visible FROM PUBLIC;

-- A legacy placement write (also through an older image) wins over a verdict's reader choice.
-- The new verdict writes the legacy placement first, and its sidecar afterwards in the same transaction.
CREATE OR REPLACE FUNCTION clear_atlas_report_reader_places_on_move()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE item text;
BEGIN
  item := CASE WHEN TG_OP='DELETE' THEN OLD.item_number ELSE NEW.item_number END;
  IF item ~ '^R-[1-9][0-9]{3,}$' THEN
    DELETE FROM atlas_report_reader_places WHERE report_number=substr(item,3)::bigint;
  END IF;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION clear_atlas_report_reader_places_on_move() FROM PUBLIC;
DROP TRIGGER IF EXISTS clear_atlas_report_reader_places_on_move ON atlas_placements;
CREATE TRIGGER clear_atlas_report_reader_places_on_move
  AFTER INSERT OR UPDATE OR DELETE ON atlas_placements FOR EACH ROW
  EXECUTE FUNCTION clear_atlas_report_reader_places_on_move();

CREATE OR REPLACE FUNCTION clear_atlas_glance_reader_place_on_withdrawal()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
BEGIN
  DELETE FROM atlas_glance_reader_places WHERE row_number=NEW.row_number;
  RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION clear_atlas_glance_reader_place_on_withdrawal() FROM PUBLIC;
DROP TRIGGER IF EXISTS clear_atlas_glance_reader_place_on_withdrawal ON atlas_glance_rows;
CREATE TRIGGER clear_atlas_glance_reader_place_on_withdrawal
  AFTER UPDATE OF state ON atlas_glance_rows FOR EACH ROW WHEN (NEW.state='withdrawn')
  EXECUTE FUNCTION clear_atlas_glance_reader_place_on_withdrawal();

-- Reuse the old decision and its locking, checks, report text and moderation behavior.
CREATE OR REPLACE FUNCTION decide_atlas_report_with_reader_places(
  target_public_id text, verdict text, warning_text text, reason text, research_block jsonb,
  category text, subcategory text, decide_time timestamptz, problem_place text, kind_place text
)
RETURNS TABLE(report_state text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE decided_state text;
BEGIN
  IF verdict IS NULL OR verdict NOT IN ('publish','publish_with_warning')
     OR category IS DISTINCT FROM 'health' OR subcategory IS NULL OR subcategory NOT IN (
      'bladder-and-kidneys', 'blood-sugar', 'brain-and-memory', 'colds-flu-and-infections', 'dizziness-balance-and-ears',
      'eyes', 'gut-health', 'heart-and-blood-pressure', 'home-and-environment', 'hospital-care',
      'joints-muscles-and-pain', 'long-term-illnesses', 'mens-health', 'mental-health-and-stress', 'neck-and-back-pain',
      'skin-hair-and-nails', 'sleep', 'strength-and-fitness', 'diet-and-weight', 'womens-health',
      'supplements', 'toxins-and-detox')
     OR (problem_place IS NULL AND kind_place IS NULL) THEN
    RAISE EXCEPTION 'ATLAS_REPORT_INPUT_INVALID';
  END IF;
  SELECT decided.report_state INTO decided_state FROM decide_atlas_report(target_public_id,verdict,warning_text,
    reason,research_block,category,subcategory,decide_time) decided;
  IF decided_state IS NULL THEN RETURN; END IF;
  INSERT INTO atlas_report_reader_places(report_number,problem_key,kind_key)
    VALUES(substr(target_public_id,3)::bigint,problem_place,kind_place);
  RETURN QUERY SELECT decided_state;
EXCEPTION WHEN check_violation THEN
  RAISE EXCEPTION 'ATLAS_REPORT_INPUT_INVALID';
END
$$;
REVOKE ALL ON FUNCTION decide_atlas_report_with_reader_places(text,text,text,text,jsonb,text,text,timestamptz,text,text) FROM PUBLIC;

-- The exact old JSON passes through the original proposer; the new key never enters that JSON.
CREATE OR REPLACE FUNCTION propose_atlas_glance_row_with_reader_place(
  new_row jsonb, propose_time timestamptz, problem_place text
)
RETURNS TABLE(row_public_id text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE new_id text;
BEGIN
  IF new_row ->> 'category' IS DISTINCT FROM 'health' OR new_row ->> 'subcategory' IS NULL
     OR new_row ->> 'subcategory' NOT IN (
      'bladder-and-kidneys', 'blood-sugar', 'brain-and-memory', 'colds-flu-and-infections', 'dizziness-balance-and-ears',
      'eyes', 'gut-health', 'heart-and-blood-pressure', 'home-and-environment', 'hospital-care',
      'joints-muscles-and-pain', 'long-term-illnesses', 'mens-health', 'mental-health-and-stress', 'neck-and-back-pain',
      'skin-hair-and-nails', 'sleep', 'strength-and-fitness', 'diet-and-weight', 'womens-health',
      'supplements', 'toxins-and-detox') OR problem_place IS NULL THEN
    RAISE EXCEPTION 'ATLAS_GLANCE_INPUT_INVALID';
  END IF;
  SELECT proposed.row_public_id INTO new_id FROM propose_atlas_glance_row(new_row,propose_time) proposed;
  INSERT INTO atlas_glance_reader_places(row_number,problem_key)
    VALUES(substr(new_id,3)::bigint,problem_place);
  RETURN QUERY SELECT new_id;
EXCEPTION WHEN check_violation THEN
  RAISE EXCEPTION 'ATLAS_GLANCE_INPUT_INVALID';
END
$$;
REVOKE ALL ON FUNCTION propose_atlas_glance_row_with_reader_place(jsonb,timestamptz,text) FROM PUBLIC;

-- The reviewer can see the proposed reader problem before approving the row, even while it is not public.
CREATE OR REPLACE FUNCTION inspect_atlas_glance_rows_reader_places(state_filter text, after_number bigint, row_limit integer)
RETURNS TABLE (
  row_number bigint, category_key text, subcategory_key text, row_class text, what text, result text,
  comparison text, follow_up text, limits text, sources jsonb, names_a_person boolean, state text,
  proposed_at timestamptz, shown_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
  SELECT base.row_number,base.category_key,coalesce(places.problem_key,base.subcategory_key),base.row_class,
         base.what,base.result,base.comparison,base.follow_up,base.limits,base.sources,base.names_a_person,
         base.state,base.proposed_at,base.shown_at
    FROM inspect_atlas_glance_rows(state_filter,after_number,row_limit) base
    LEFT JOIN atlas_glance_reader_places places ON places.row_number=base.row_number ORDER BY base.row_number
$$;
REVOKE ALL ON FUNCTION inspect_atlas_glance_rows_reader_places(text,bigint,integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_reader') THEN
    REVOKE ALL ON TABLE atlas_report_reader_places, atlas_glance_reader_places FROM askrigor_reader;
    GRANT SELECT ON atlas_report_reader_places_visible, atlas_glance_reader_places_visible TO askrigor_reader;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_research_access') THEN
    REVOKE ALL ON TABLE atlas_report_reader_places, atlas_glance_reader_places FROM askrigor_research_access;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_research_review') THEN
    REVOKE ALL ON TABLE atlas_report_reader_places, atlas_glance_reader_places FROM askrigor_research_review;
    GRANT EXECUTE ON FUNCTION decide_atlas_report_with_reader_places(text,text,text,text,jsonb,text,text,timestamptz,text,text),
      propose_atlas_glance_row_with_reader_place(jsonb,timestamptz,text),
      inspect_atlas_glance_rows_reader_places(text,bigint,integer) TO askrigor_research_review;
  END IF;
END
$$;
