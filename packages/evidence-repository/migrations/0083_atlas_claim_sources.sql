-- W60 / owner 578b. A reviewer's record changes the words, never the person's verdict.
CREATE TABLE IF NOT EXISTS atlas_claim_sources (
  record_number bigserial PRIMARY KEY,
  publication_number text NOT NULL REFERENCES atlas_publications(publication_number) ON DELETE CASCADE,
  sentence_key text NOT NULL CHECK (sentence_key ~ '^[a-f0-9]{64}$'),
  label text NOT NULL CHECK (label IN ('person','organization','unsure')),
  claim_kind text NOT NULL CHECK (claim_kind IN ('conflict_of_interest','other')),
  folded_names text[] NOT NULL,
  evidence_key text NOT NULL CHECK (evidence_key ~ '^[a-f0-9]{64}$'),
  sources jsonb NOT NULL CHECK (jsonb_typeof(sources) = 'array' AND jsonb_array_length(sources) BETWEEN 1 AND 4),
  recorded_at timestamptz NOT NULL,
  ended_at timestamptz,
  end_reason text CHECK (end_reason IN ('replaced','removed','disputed','removal')),
  CHECK (ended_at IS NOT NULL OR label = 'organization' OR cardinality(folded_names) > 0),
  CHECK ((ended_at IS NULL) = (end_reason IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS atlas_claim_sources_active
  ON atlas_claim_sources(publication_number,sentence_key) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS atlas_claim_sources_sentence
  ON atlas_claim_sources(sentence_key) WHERE ended_at IS NULL;
CREATE TABLE IF NOT EXISTS atlas_claim_source_details (
  record_number bigint PRIMARY KEY REFERENCES atlas_claim_sources(record_number) ON DELETE CASCADE,
  details jsonb NOT NULL CHECK (jsonb_typeof(details) = 'array' AND jsonb_array_length(details) BETWEEN 1 AND 4)
);
REVOKE ALL ON atlas_claim_sources, atlas_claim_source_details FROM PUBLIC;
REVOKE ALL ON SEQUENCE atlas_claim_sources_record_number_seq FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON atlas_claim_source_details FROM askrigor_reader;
  END IF;
END
$grants$;

CREATE OR REPLACE FUNCTION record_atlas_claim_source(p_publication text, p_key text, p_digest text,
  p_label text, p_kind text, p_names text[], p_evidence text, p_sources jsonb, p_details jsonb, p_at timestamptz)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  erased timestamptz;
  entry jsonb;
  old_record atlas_claim_sources%ROWTYPE;
  new_number bigint;
BEGIN
  IF p_publication IS NULL OR p_publication !~ '^P-[1-9][0-9]{3,}$'
    OR p_key IS NULL OR p_key !~ '^[a-f0-9]{64}$' OR p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$'
    OR p_label IS NULL OR p_label NOT IN ('person','organization','unsure')
    OR p_kind IS NULL OR p_kind NOT IN ('conflict_of_interest','other')
    OR p_names IS NULL OR (p_label <> 'organization' AND cardinality(p_names) = 0)
    OR p_evidence IS NULL OR p_evidence !~ '^[a-f0-9]{64}$' OR p_at IS NULL
    OR p_sources IS NULL OR jsonb_typeof(p_sources) <> 'array'
    OR p_details IS NULL OR jsonb_typeof(p_details) <> 'array'
    OR jsonb_array_length(p_sources) NOT BETWEEN 1 AND 4
    OR jsonb_array_length(p_sources) <> jsonb_array_length(p_details)
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_sources) AS s
      WHERE jsonb_typeof(s) <> 'object' OR NOT coalesce(s->>'name' IN ('the paper''s declaration','the paper',
        'the trial register','the company''s own page','the journal''s notice'),false)
        OR NOT coalesce(s->>'link' ~ '^https://',false) OR (s - 'name' - 'link') <> '{}'::jsonb)
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_details) AS d
      WHERE jsonb_typeof(d) <> 'object' OR NOT coalesce(length(d->>'place') BETWEEN 1 AND 2000,false)
        OR NOT coalesce(length(d->>'words') BETWEEN 1 AND 4000,false)
        OR NOT coalesce(length(d->>'part') BETWEEN 1 AND 4000,false)
        OR (d - 'place' - 'words' - 'part') <> '{}'::jsonb)
  THEN RAISE EXCEPTION 'ATLAS_CLAIM_SOURCE_INVALID'; END IF;
  PERFORM atlas_person_lock_subject('publication',p_publication);
  -- A concurrent erasure either follows this record (and deletes it) or wins this row lock.
  SELECT p.texts_erased_at INTO erased FROM atlas_publications p WHERE p.publication_number=p_publication FOR UPDATE;
  IF NOT FOUND THEN RETURN 'unknown_publication'; END IF;
  IF erased IS NOT NULL THEN RETURN 'erased'; END IF;
  -- A removal elsewhere serializes on the same sentence, regardless of which subject it takes off.
  PERFORM pg_advisory_xact_lock(hashtextextended('atlas_claim_source:' || p_key,0));
  SELECT s INTO entry FROM atlas_person_readings r CROSS JOIN LATERAL jsonb_array_elements(r.sentences) s
    WHERE r.subject_kind='publication' AND r.subject_id=p_publication AND r.digest=p_digest AND s->>'key'=p_key;
  IF NOT FOUND OR entry->>'label' IS DISTINCT FROM p_label OR entry->>'kind' IS DISTINCT FROM p_kind
    OR entry->>'evidence' IS DISTINCT FROM p_evidence OR entry->'foldedNames' IS DISTINCT FROM to_jsonb(p_names)
    OR entry->>'support' = 'says_otherwise' OR entry->>'privateIndividual' IS DISTINCT FROM 'false'
  THEN RETURN 'stale_reading'; END IF;
  IF EXISTS (SELECT 1 FROM atlas_person_removals r WHERE r.sentence_key=p_key
    AND (r.state='taken_off' OR (r.subject_kind='publication' AND r.subject_id=p_publication AND r.state='disputed')))
    OR EXISTS (SELECT 1 FROM atlas_person_disputes d WHERE d.subject_kind='publication' AND d.subject_id=p_publication
      AND d.sentence_key=p_key AND d.resolved_at IS NULL)
  THEN RETURN 'removed_or_disputed'; END IF;
  SELECT * INTO old_record FROM atlas_claim_sources r WHERE r.publication_number=p_publication
    AND r.sentence_key=p_key AND r.ended_at IS NULL;
  IF FOUND THEN
    IF old_record.label=p_label AND old_record.claim_kind=p_kind AND old_record.folded_names=p_names
      AND old_record.evidence_key=p_evidence AND old_record.sources=p_sources
      AND EXISTS (SELECT 1 FROM atlas_claim_source_details d WHERE d.record_number=old_record.record_number AND d.details=p_details)
    THEN RETURN 'unchanged'; END IF;
    UPDATE atlas_claim_sources SET ended_at=p_at,end_reason='replaced' WHERE record_number=old_record.record_number;
  END IF;
  INSERT INTO atlas_claim_sources(publication_number,sentence_key,label,claim_kind,folded_names,evidence_key,sources,recorded_at)
    VALUES(p_publication,p_key,p_label,p_kind,p_names,p_evidence,p_sources,p_at) RETURNING record_number INTO new_number;
  INSERT INTO atlas_claim_source_details VALUES(new_number,p_details);
  RETURN 'recorded';
END
$function$;
REVOKE ALL ON FUNCTION record_atlas_claim_source(text,text,text,text,text,text[],text,jsonb,jsonb,timestamptz) FROM PUBLIC;

CREATE OR REPLACE FUNCTION remove_atlas_claim_source(p_publication text,p_key text,p_at timestamptz)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  PERFORM atlas_person_lock_subject('publication',p_publication);
  UPDATE atlas_claim_sources SET ended_at=p_at,end_reason='removed'
    WHERE publication_number=p_publication AND sentence_key=p_key AND ended_at IS NULL;
  RETURN FOUND;
END
$function$;
REVOKE ALL ON FUNCTION remove_atlas_claim_source(text,text,timestamptz) FROM PUBLIC;

CREATE OR REPLACE FUNCTION list_atlas_claim_sources()
RETURNS TABLE(record_number bigint,publication_number text,sentence_key text,label text,claim_kind text,
  folded_names text[],evidence_key text,sources jsonb,recorded_at timestamptz,ended_at timestamptz,end_reason text,details jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT r.record_number,r.publication_number,r.sentence_key,r.label,r.claim_kind,r.folded_names,r.evidence_key,
    r.sources,r.recorded_at,r.ended_at,r.end_reason,d.details
  FROM atlas_claim_sources r LEFT JOIN atlas_claim_source_details d USING(record_number) ORDER BY r.record_number
$function$;
REVOKE ALL ON FUNCTION list_atlas_claim_sources() FROM PUBLIC;

CREATE OR REPLACE FUNCTION end_atlas_claim_sources_on_removal()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  k text := CASE WHEN TG_OP='DELETE' THEN OLD.sentence_key ELSE NEW.sentence_key END;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('atlas_claim_source:' || k,0));
  UPDATE atlas_claim_sources SET ended_at=clock_timestamp(),end_reason='removal'
    WHERE sentence_key=k AND ended_at IS NULL;
  RETURN COALESCE(NEW,OLD);
END
$function$;
REVOKE ALL ON FUNCTION end_atlas_claim_sources_on_removal() FROM PUBLIC;
DROP TRIGGER IF EXISTS end_atlas_claim_sources_on_removal ON atlas_person_removals;
CREATE TRIGGER end_atlas_claim_sources_on_removal AFTER INSERT OR UPDATE OR DELETE ON atlas_person_removals
FOR EACH ROW EXECUTE FUNCTION end_atlas_claim_sources_on_removal();

CREATE OR REPLACE FUNCTION end_atlas_claim_sources_on_dispute()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  IF NEW.subject_kind='publication' THEN
    -- Submission holds the subject lock. Keep a company record only if the stored reading still calls it a company.
    UPDATE atlas_claim_sources AS r SET ended_at=clock_timestamp(),end_reason='disputed'
      WHERE r.publication_number=NEW.subject_id AND r.sentence_key=NEW.sentence_key AND r.ended_at IS NULL
        AND NOT (r.label='organization' AND EXISTS (
          SELECT 1 FROM atlas_person_readings reading CROSS JOIN LATERAL jsonb_array_elements(reading.sentences) s
          WHERE reading.subject_kind='publication' AND reading.subject_id=NEW.subject_id
            AND s->>'key'=NEW.sentence_key AND s->>'label'='organization'
        ));
  END IF;
  RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION end_atlas_claim_sources_on_dispute() FROM PUBLIC;
DROP TRIGGER IF EXISTS end_atlas_claim_sources_on_dispute ON atlas_person_disputes;
CREATE TRIGGER end_atlas_claim_sources_on_dispute AFTER INSERT ON atlas_person_disputes
FOR EACH ROW EXECUTE FUNCTION end_atlas_claim_sources_on_dispute();

CREATE OR REPLACE FUNCTION erase_atlas_claim_sources()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  DELETE FROM atlas_claim_sources WHERE publication_number=NEW.publication_number;
  RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION erase_atlas_claim_sources() FROM PUBLIC;
DROP TRIGGER IF EXISTS erase_atlas_claim_sources ON atlas_publications;
CREATE TRIGGER erase_atlas_claim_sources AFTER UPDATE OF texts_erased_at ON atlas_publications
FOR EACH ROW WHEN (OLD.texts_erased_at IS NULL AND NEW.texts_erased_at IS NOT NULL)
EXECUTE FUNCTION erase_atlas_claim_sources();

-- The same 90-day retention cutoff as dispute messages.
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
  UPDATE atlas_person_disputes AS d SET what_is_wrong = NULL, source_link = NULL, email = NULL,
    text_deleted_at = p_before + interval '90 days'
   WHERE d.received_at < p_before AND d.text_deleted_at IS NULL;
  GET DIAGNOSTICS purged = ROW_COUNT;
  DELETE FROM atlas_person_removed_texts AS kept USING atlas_person_removals AS removal
   WHERE kept.removal_number = removal.removal_number AND removal.changed_at < p_before - interval '1005 days';
  UPDATE atlas_person_removals AS removal SET folded_names = '{}', context_keys = '{}'
   WHERE removal.changed_at < p_before - interval '1005 days'
     AND (cardinality(removal.folded_names) > 0 OR cardinality(removal.context_keys) > 0);
  DELETE FROM atlas_claim_source_details d USING atlas_claim_sources r
    WHERE d.record_number=r.record_number AND r.ended_at < p_before;
  UPDATE atlas_claim_sources SET folded_names = '{}'
    WHERE ended_at < p_before AND cardinality(folded_names) > 0;
  RETURN purged;
END
$function$;
REVOKE ALL ON FUNCTION purge_atlas_person_disputes(timestamptz) FROM PUBLIC;
