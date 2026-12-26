SET search_path TO __SCHEMA__, public;

-- Review metadata only. The canonical F-number owns a single set; the selected P-number and
-- exact public summary binding never inherit to a different publication or version.
CREATE TABLE IF NOT EXISTS atlas_tradition_revision (
  id integer PRIMARY KEY CHECK (id = 1),
  revision integer NOT NULL CHECK (revision >= 0),
  disagreements jsonb NOT NULL CHECK (jsonb_typeof(disagreements) = 'array')
);
INSERT INTO atlas_tradition_revision VALUES (1, 0, '[]'::jsonb) ON CONFLICT (id) DO NOTHING;
CREATE TABLE IF NOT EXISTS atlas_tradition_sets (
  atlas_number text PRIMARY KEY REFERENCES atlas_findings(public_number),
  publication_number text NOT NULL UNIQUE REFERENCES atlas_publications(publication_number),
  label_set jsonb NOT NULL CHECK (jsonb_typeof(label_set) = 'object'
    AND label_set ->> 'atlasNumber' = atlas_number AND label_set ->> 'item' = publication_number)
);
COMMENT ON TABLE atlas_tradition_sets IS
  'Reviewer-approved tradition use/form/match line only; no account, personal claim, original card, or copy of research/reader text. Public projection applies the ordinary Atlas gates.';

CREATE OR REPLACE FUNCTION inspect_atlas_traditions() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $function$
  SELECT jsonb_build_object('revision', singleton.revision,
    'sets', coalesce((SELECT jsonb_agg(label_set ORDER BY atlas_number) FROM atlas_tradition_sets), '[]'::jsonb),
    'disagreements', singleton.disagreements)
  FROM atlas_tradition_revision singleton WHERE singleton.id = 1
$function$;
REVOKE ALL ON FUNCTION inspect_atlas_traditions() FROM PUBLIC;

CREATE OR REPLACE FUNCTION set_atlas_traditions(expected_revision integer, change jsonb, new_disagreements jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $function$
DECLARE current_revision integer; entry jsonb; expected_f text; expected_p text; live_f uuid;
BEGIN
  -- The lock is global only for these small editorial sets. A stale reviewer never overwrites
  -- another reviewer's choices. All validations and writes below roll back together.
  SELECT revision INTO current_revision FROM atlas_tradition_revision WHERE id = 1 FOR UPDATE;
  IF current_revision IS DISTINCT FROM expected_revision THEN RETURN false; END IF;
  IF change IS NULL AND new_disagreements IS NULL THEN RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID'; END IF;
  IF change IS NOT NULL THEN
    expected_f := change ->> 'atlasNumber'; expected_p := change ->> 'item';
    IF jsonb_typeof(change) IS DISTINCT FROM 'object'
      OR change - ARRAY['item','atlasNumber','version','publicationChangedAt','binding','labels'] <> '{}'::jsonb
      OR coalesce(expected_f,'') !~ '^F-[1-9][0-9]{3,}$' OR coalesce(expected_p,'') !~ '^P-[1-9][0-9]{3,}$'
      OR coalesce(change ->> 'binding','') !~ '^[a-f0-9]{64}$'
      OR jsonb_typeof(change -> 'version') IS DISTINCT FROM 'number'
      OR coalesce(change ->> 'version','') !~ '^[1-9][0-9]{0,8}$'
      OR jsonb_typeof(change -> 'publicationChangedAt') IS DISTINCT FROM 'string'
      OR jsonb_typeof(change -> 'labels') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID';
    END IF;
    IF jsonb_array_length(change -> 'labels') > 200 OR
      (SELECT count(DISTINCT value ->> 'section') FROM jsonb_array_elements(change -> 'labels')) <>
      jsonb_array_length(change -> 'labels') THEN RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID'; END IF;
    FOR entry IN SELECT value FROM jsonb_array_elements(change -> 'labels') LOOP
      IF jsonb_typeof(entry) IS DISTINCT FROM 'object' OR entry - ARRAY['section','tradition','group'] <> '{}'::jsonb
        OR coalesce(entry ->> 'section','') !~ '^[a-z][a-z0-9-]{0,59}$'
        OR jsonb_typeof(entry -> 'tradition') IS DISTINCT FROM 'string'
        OR length(entry ->> 'tradition') NOT BETWEEN 1 AND 160
        OR btrim(entry ->> 'tradition') <> entry ->> 'tradition' OR (entry ->> 'tradition') ~ '[[:cntrl:]]'
        OR coalesce(entry ->> 'group','') NOT IN ('useful','correction','untested') THEN
        RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID';
      END IF;
    END LOOP;
    IF jsonb_array_length(change -> 'labels') = 0 THEN
      -- Clearing a stale or hidden set is always possible, using its exact stored identity.
      DELETE FROM atlas_tradition_sets WHERE atlas_number = expected_f AND publication_number = expected_p
        AND label_set ->> 'binding' = change ->> 'binding'
        AND label_set -> 'version' = change -> 'version'
        AND label_set ->> 'publicationChangedAt' = change ->> 'publicationChangedAt';
      IF NOT FOUND THEN RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID'; END IF;
    ELSE
      -- The public TS reader has already checked the full public/person/reader-summary projection.
      -- Lock and recheck the exact identity/version against existing lifecycle records so a
      -- concurrent withdrawal, reassignment, or edit cannot install a label for another version.
      PERFORM 1 FROM atlas_publications p WHERE p.publication_number = expected_p AND p.atlas_number = expected_f
        AND p.state IN ('accepted','edited') AND p.kept_for_research_at IS NULL AND p.texts_erased_at IS NULL
        AND p.state_changed_at = (change ->> 'publicationChangedAt')::timestamptz FOR UPDATE NOWAIT;
      IF NOT FOUND THEN RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID'; END IF;
      SELECT f.finding_id INTO live_f FROM atlas_findings f WHERE f.public_number = expected_f FOR UPDATE NOWAIT;
      IF live_f IS NULL OR NOT EXISTS (
        SELECT 1 FROM atlas_finding_current f WHERE f.finding_id = live_f
          AND f.latest_version_number = (change ->> 'version')::integer
          AND f.label NOT IN ('withdrawn','superseded')
          AND NOT EXISTS (SELECT 1 FROM atlas_redactions r WHERE r.claim_version_id = f.latest_claim_version_id)
      ) THEN RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID'; END IF;
      INSERT INTO atlas_tradition_sets VALUES (expected_f, expected_p, change)
        ON CONFLICT (atlas_number) DO UPDATE SET publication_number=excluded.publication_number, label_set=excluded.label_set;
    END IF;
  END IF;
  IF new_disagreements IS NOT NULL THEN
    IF jsonb_typeof(new_disagreements) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID'; END IF;
    IF jsonb_array_length(new_disagreements) > 200 OR
      (SELECT count(DISTINCT (value ->> 'tcmItem',value ->> 'ccmItem')) FROM jsonb_array_elements(new_disagreements)) <>
      jsonb_array_length(new_disagreements) THEN RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID'; END IF;
    FOR entry IN SELECT value FROM jsonb_array_elements(new_disagreements) LOOP
      IF jsonb_typeof(entry) IS DISTINCT FROM 'object'
        OR entry - ARRAY['tcmItem','ccmItem','tcmBinding','ccmBinding','line'] <> '{}'::jsonb
        OR coalesce(entry ->> 'tcmItem','') !~ '^P-[1-9][0-9]{3,}$'
        OR coalesce(entry ->> 'ccmItem','') !~ '^P-[1-9][0-9]{3,}$'
        OR coalesce(entry ->> 'tcmBinding','') !~ '^[a-f0-9]{64}$'
        OR coalesce(entry ->> 'ccmBinding','') !~ '^[a-f0-9]{64}$'
        OR jsonb_typeof(entry -> 'line') IS DISTINCT FROM 'string' OR length(entry ->> 'line') NOT BETWEEN 1 AND 199
        OR btrim(entry ->> 'line') <> entry ->> 'line' OR (entry ->> 'line') ~ '[[:cntrl:]]'
        OR NOT EXISTS (SELECT 1 FROM atlas_tradition_sets s WHERE s.publication_number = entry ->> 'tcmItem'
          AND s.label_set ->> 'binding' = entry ->> 'tcmBinding'
          AND (s.label_set -> 'labels') @> '[{"section":"tcm"}]'::jsonb)
        OR NOT EXISTS (SELECT 1 FROM atlas_tradition_sets s WHERE s.publication_number = entry ->> 'ccmItem'
          AND s.label_set ->> 'binding' = entry ->> 'ccmBinding'
          AND (s.label_set -> 'labels') @> '[{"section":"ccm"}]'::jsonb)
      THEN RAISE EXCEPTION 'ATLAS_TRADITION_INPUT_INVALID'; END IF;
    END LOOP;
  END IF;
  UPDATE atlas_tradition_revision SET revision = revision + 1,
    disagreements = coalesce(new_disagreements, disagreements) WHERE id = 1;
  RETURN true;
EXCEPTION WHEN lock_not_available THEN
  -- An erasure can already hold the finding/publication lock before taking the
  -- editorial revision lock. Refuse this edit rather than deadlock or restore erased text.
  RETURN false;
END $function$;
REVOKE ALL ON FUNCTION set_atlas_traditions(integer,jsonb,jsonb) FROM PUBLIC;

-- Erasure is not a mere retraction/withdrawal or a stale reader binding.
-- The canonical redaction and publication-text erasure are both transaction-local
-- entry points. Remove even stale comparisons naming any affected publication.
CREATE OR REPLACE FUNCTION erase_atlas_traditions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $function$
DECLARE target_f text; target_p text; affected text[]; old_lines jsonb; kept_lines jsonb; removed integer;
BEGIN
  IF TG_TABLE_NAME = 'atlas_redactions' THEN
    SELECT public_number INTO target_f FROM atlas_findings WHERE finding_id=NEW.finding_id;
  ELSE
    target_f := NEW.atlas_number; target_p := NEW.publication_number;
  END IF;
  SELECT disagreements INTO old_lines FROM atlas_tradition_revision WHERE id=1 FOR UPDATE;
  SELECT coalesce(array_agg(item),ARRAY[]::text[]) INTO affected FROM (
    SELECT publication_number AS item FROM atlas_publications WHERE atlas_number=target_f
    UNION SELECT publication_number FROM atlas_tradition_sets WHERE atlas_number=target_f
    UNION SELECT target_p WHERE target_p IS NOT NULL
  ) publications;
  DELETE FROM atlas_tradition_sets WHERE atlas_number=target_f OR publication_number=ANY(affected);
  GET DIAGNOSTICS removed = ROW_COUNT;
  SELECT coalesce(jsonb_agg(line ORDER BY position),'[]'::jsonb) INTO kept_lines
    FROM jsonb_array_elements(old_lines) WITH ORDINALITY AS entries(line,position)
    WHERE NOT (coalesce(line->>'tcmItem'=ANY(affected),false) OR coalesce(line->>'ccmItem'=ANY(affected),false));
  IF removed>0 OR old_lines IS DISTINCT FROM kept_lines THEN
    UPDATE atlas_tradition_revision SET revision=revision+1,disagreements=kept_lines WHERE id=1;
  END IF;
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION erase_atlas_traditions() FROM PUBLIC;
DROP TRIGGER IF EXISTS erase_atlas_traditions_on_redaction ON atlas_redactions;
CREATE TRIGGER erase_atlas_traditions_on_redaction AFTER INSERT ON atlas_redactions
FOR EACH ROW EXECUTE FUNCTION erase_atlas_traditions();
DROP TRIGGER IF EXISTS erase_atlas_traditions_on_publication ON atlas_publications;
CREATE TRIGGER erase_atlas_traditions_on_publication AFTER UPDATE OF texts_erased_at ON atlas_publications
FOR EACH ROW WHEN (OLD.texts_erased_at IS NULL AND NEW.texts_erased_at IS NOT NULL)
EXECUTE FUNCTION erase_atlas_traditions();
