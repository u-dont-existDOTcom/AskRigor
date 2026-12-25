SET search_path TO __SCHEMA__, public;

-- W57: independent whole-list verdict bound to the same digest/save as the ordinary sentence reading.
-- The combined-attempt digest is written before the call, so a failure or crash leaves three body-only attempts.
ALTER TABLE atlas_person_readings ADD COLUMN IF NOT EXISTS topic_tag_reading jsonb
  CHECK (topic_tag_reading IS NULL OR (jsonb_typeof(topic_tag_reading) = 'object'
    AND topic_tag_reading->>'label' IN ('none','person','organization','unsure')
    AND jsonb_typeof(topic_tag_reading->'tags') = 'array'));
ALTER TABLE atlas_person_readings ADD COLUMN IF NOT EXISTS combined_attempt_digest text
  CHECK (combined_attempt_digest IS NULL OR combined_attempt_digest ~ '^[a-f0-9]{64}$');

CREATE OR REPLACE FUNCTION save_atlas_person_reading(p_subject_kind text, p_subject_id text, p_digest text,
  p_sentences jsonb, p_model text, p_at timestamptz)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  IF p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' OR p_sentences IS NULL OR jsonb_typeof(p_sentences) <> 'array'
    OR p_model IS NULL OR p_at IS NULL THEN
    RAISE EXCEPTION 'ATLAS_PERSON_READING_INVALID';
  END IF;
  IF NOT coalesce(atlas_person_subject_known(p_subject_kind, p_subject_id), false) THEN
    RAISE EXCEPTION 'ATLAS_PERSON_READING_UNKNOWN_SUBJECT';
  END IF;
  PERFORM atlas_person_lock_subject(p_subject_kind, p_subject_id);
  INSERT INTO atlas_person_readings AS stored (subject_kind, subject_id, digest, sentences, read_at, model,
    attempt_digest, attempts, parked, updated_at)
  VALUES (p_subject_kind, p_subject_id, p_digest, p_sentences, p_at, p_model, NULL, 0, false, p_at)
  ON CONFLICT (subject_kind, subject_id) DO UPDATE SET digest = EXCLUDED.digest, sentences = EXCLUDED.sentences,
    read_at = EXCLUDED.read_at, model = EXCLUDED.model,
    topic_tag_reading = CASE WHEN stored.digest = EXCLUDED.digest THEN stored.topic_tag_reading END,
    combined_attempt_digest = CASE WHEN stored.attempt_digest IS DISTINCT FROM EXCLUDED.digest
      AND stored.claimed_until > EXCLUDED.updated_at THEN stored.combined_attempt_digest END,
    -- A save leaves another digest's running claim whole, its owner, attempts and parking too (Codex's fourth and fifth
    -- reviews of B): that call's own save or failure ends it.
    attempt_digest = CASE WHEN stored.attempt_digest IS DISTINCT FROM EXCLUDED.digest AND stored.claimed_until > EXCLUDED.updated_at
      THEN stored.attempt_digest END,
    attempts = CASE WHEN stored.attempt_digest IS DISTINCT FROM EXCLUDED.digest AND stored.claimed_until > EXCLUDED.updated_at
      THEN stored.attempts ELSE 0 END,
    parked = CASE WHEN stored.attempt_digest IS DISTINCT FROM EXCLUDED.digest AND stored.claimed_until > EXCLUDED.updated_at
      THEN stored.parked ELSE false END,
    claimed_until = CASE WHEN stored.attempt_digest IS DISTINCT FROM EXCLUDED.digest AND stored.claimed_until > EXCLUDED.updated_at
      THEN stored.claimed_until END,
    updated_at = EXCLUDED.updated_at;
END
$function$;
REVOKE ALL ON FUNCTION save_atlas_person_reading(text, text, text, jsonb, text, timestamptz) FROM PUBLIC;


CREATE OR REPLACE FUNCTION save_atlas_person_reading_with_tags(p_kind text,p_id text,p_digest text,
  p_sentences jsonb,p_model text,p_at timestamptz,p_tags jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
BEGIN
  -- A forgotten publication must not regain the exact list from a call already in flight.
  IF p_tags IS NOT NULL THEN
    PERFORM 1 FROM atlas_publications WHERE publication_number=p_id AND p_kind='publication'
       AND texts_erased_at IS NULL AND card_sha256 IS NOT NULL FOR SHARE;
    IF NOT FOUND THEN p_tags := NULL; END IF;
  END IF;
  PERFORM save_atlas_person_reading(p_kind,p_id,p_digest,p_sentences,p_model,p_at);
  -- No list is not a new verdict. A stale candidate may not overwrite a finished verdict for the same
  -- list or replace a cleared list at this digest. JSONB compares the grouped values, not object key order.
  IF p_tags IS NOT NULL THEN
    UPDATE atlas_person_readings SET topic_tag_reading=p_tags WHERE subject_kind=p_kind AND subject_id=p_id
      AND (topic_tag_reading IS NULL OR (topic_tag_reading->>'label' <> 'none'
        AND topic_tag_reading->'tags' IS DISTINCT FROM p_tags->'tags'));
  END IF;
END
$$;
REVOKE ALL ON FUNCTION save_atlas_person_reading_with_tags(text,text,text,jsonb,text,timestamptz,jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION claim_atlas_person_reading_with_tags(p_kind text,p_id text,p_digest text,
  p_again boolean,p_at timestamptz,p_limit integer,p_lease integer,p_combined boolean)
RETURNS TABLE(claimed boolean,attempts integer,parked boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE prior record; result record;
BEGIN
  PERFORM atlas_person_lock_subject(p_kind,p_id);
  SELECT r.attempt_digest,r.attempts,r.parked,r.combined_attempt_digest INTO prior
    FROM atlas_person_readings r WHERE subject_kind=p_kind AND subject_id=p_id;
  -- Stale candidates cannot send a second combined call or attach one after body-only attempts.
  IF p_combined AND prior.attempt_digest=p_digest AND prior.attempts>0 THEN
    RETURN QUERY SELECT false,prior.attempts,prior.parked; RETURN;
  END IF;
  SELECT * INTO result FROM claim_atlas_person_reading(p_kind,p_id,p_digest,p_again,p_at,
    p_limit + CASE WHEN p_combined OR (prior.attempt_digest=p_digest AND prior.combined_attempt_digest=p_digest) THEN 1 ELSE 0 END,p_lease);
  IF result.claimed AND (p_combined OR prior.attempt_digest IS DISTINCT FROM p_digest) THEN
    UPDATE atlas_person_readings SET combined_attempt_digest=CASE WHEN p_combined THEN p_digest END WHERE subject_kind=p_kind AND subject_id=p_id;
  END IF;
  RETURN QUERY SELECT result.claimed,result.attempts,result.parked;
END
$$;
REVOKE ALL ON FUNCTION claim_atlas_person_reading_with_tags(text,text,text,boolean,timestamptz,integer,integer,boolean) FROM PUBLIC;

CREATE OR REPLACE FUNCTION fail_atlas_person_reading_with_tags(p_kind text,p_id text,p_digest text,
  p_reason text,p_at timestamptz,p_limit integer)
RETURNS TABLE(attempts integer,parked boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
DECLARE extra integer;
BEGIN
  PERFORM atlas_person_lock_subject(p_kind,p_id);
  SELECT CASE WHEN attempt_digest=p_digest AND combined_attempt_digest=p_digest THEN 1 ELSE 0 END INTO extra
    FROM atlas_person_readings WHERE subject_kind=p_kind AND subject_id=p_id;
  RETURN QUERY SELECT * FROM fail_atlas_person_reading(p_kind,p_id,p_digest,p_reason,p_at,p_limit+coalesce(extra,0));
END
$$;
REVOKE ALL ON FUNCTION fail_atlas_person_reading_with_tags(text,text,text,text,timestamptz,integer) FROM PUBLIC;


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

-- The reader role's worker input includes the raw effective lists, including kept findings, but no private
-- card ids, review reasons or person readings. The visible projection conservatively withholds tags for a
-- recorded person/uncertain reading or current removal; the page layer additionally applies the exact
-- current Release B sentence view (including stale/unread and cross-card removals).
CREATE OR REPLACE VIEW atlas_topic_tags_for_reading AS
 SELECT p.publication_number AS item_number, coalesce(o.topic_tags,c.topic_tags) AS topic_tags,o.corrected_at
 FROM atlas_publications p
 LEFT JOIN atlas_classifications c ON c.card_sha256=p.card_sha256 AND c.finding_number=p.finding_number
 LEFT JOIN LATERAL (SELECT topic_tags,corrected_at FROM atlas_topic_tag_overrides r
   WHERE r.item_number IN (p.publication_number,p.atlas_number)
   ORDER BY r.corrected_at DESC,(r.item_number=p.publication_number) DESC LIMIT 1) o ON true
 WHERE p.state IN ('unreviewed','accepted','edited')
   AND p.texts_erased_at IS NULL AND p.card_sha256 IS NOT NULL AND p.published_json IS NOT NULL
   AND coalesce(o.topic_tags,c.topic_tags) IS NOT NULL;
REVOKE ALL ON TABLE atlas_topic_tags_for_reading FROM PUBLIC;
CREATE OR REPLACE VIEW atlas_topic_tags_visible AS
 SELECT input.item_number,input.topic_tags,input.corrected_at
 FROM atlas_topic_tags_for_reading input JOIN atlas_publications p ON p.publication_number=input.item_number
 WHERE p.kept_for_research_at IS NULL
   AND NOT EXISTS (SELECT 1 FROM atlas_person_readings r, LATERAL jsonb_array_elements(r.sentences) s
      WHERE r.subject_kind='publication' AND r.subject_id=p.publication_number
        AND s->>'label' IN ('person','unsure','organization'))
   AND NOT EXISTS (SELECT 1 FROM atlas_person_removals r
      WHERE r.subject_kind='publication' AND r.subject_id=p.publication_number
        AND r.state IN ('taken_off','disputed'));
REVOKE ALL ON TABLE atlas_topic_tags_visible FROM PUBLIC;

-- The owner's existing inspect action may read a held or unread list; no public action uses this function.
CREATE OR REPLACE FUNCTION inspect_atlas_tag_readings(p_card integer,p_digest text,p_position integer,p_number text)
RETURNS TABLE(finding_number integer,publication_number text,declared jsonb,reading jsonb,reviewer_override jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
 SELECT coalesce(c.finding_number,p.finding_number)::integer,p.publication_number,c.topic_tags,
   r.topic_tag_reading,o.topic_tags
 FROM atlas_classifications c FULL JOIN atlas_publications p
   ON c.card_sha256=p.card_sha256 AND c.finding_number=p.finding_number
 LEFT JOIN atlas_person_readings r ON r.subject_kind='publication' AND r.subject_id=p.publication_number
 LEFT JOIN LATERAL (SELECT topic_tags FROM atlas_topic_tag_overrides o
   WHERE o.item_number IN (p.publication_number,p.atlas_number)
   ORDER BY o.corrected_at DESC,(o.item_number=p.publication_number) DESC LIMIT 1) o ON true
 WHERE (p.publication_number IS NULL OR (p.texts_erased_at IS NULL AND p.card_sha256 IS NOT NULL))
   AND (c.topic_tags IS NOT NULL OR r.topic_tag_reading IS NOT NULL OR o.topic_tags IS NOT NULL)
   AND ((p_number IS NOT NULL AND p.atlas_number=p_number) OR
     (p_number IS NULL AND coalesce(c.card_number,p.card_number)=p_card
      AND coalesce(c.card_sha256,p.card_sha256)=p_digest
      AND (p_position IS NULL OR coalesce(c.finding_number,p.finding_number)=p_position)))
 ORDER BY coalesce(c.finding_number,p.finding_number),p.publication_number
$$;
REVOKE ALL ON FUNCTION inspect_atlas_tag_readings(integer,text,integer,text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION erase_atlas_tag_override()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = __SCHEMA__, pg_catalog, pg_temp AS $$
BEGIN
 UPDATE atlas_person_readings SET topic_tag_reading=NULL WHERE subject_kind='publication' AND subject_id=OLD.publication_number;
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
   GRANT SELECT ON atlas_topic_tags_for_reading TO askrigor_reader;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='askrigor_research_review') THEN
   GRANT EXECUTE ON FUNCTION correct_atlas_topic_tags(text,jsonb,timestamptz),
     inspect_atlas_tag_readings(integer,text,integer,text) TO askrigor_research_review;
   GRANT EXECUTE ON FUNCTION save_atlas_person_reading_with_tags(text,text,text,jsonb,text,timestamptz,jsonb),
     claim_atlas_person_reading_with_tags(text,text,text,boolean,timestamptz,integer,integer,boolean),
     fail_atlas_person_reading_with_tags(text,text,text,text,timestamptz,integer) TO askrigor_research_review;
 END IF;
END
$$;
