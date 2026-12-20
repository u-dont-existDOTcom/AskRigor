SET search_path TO __SCHEMA__, public;

-- An operator designates a reviewer account separately from OAuth and the developer setting.
-- Empty on installation. No application role may add to this list. A designation alone never
-- publishes anything and no existing contributor notice gains a new meaning.
CREATE TABLE IF NOT EXISTS research_dossier_owner_accounts (
  account_key char(64) PRIMARY KEY REFERENCES research_use_accounts(account_key) ON DELETE CASCADE
);
REVOKE ALL ON TABLE research_dossier_owner_accounts FROM PUBLIC;
-- init-reader's default SELECT on future tables is a role grant, independent of PUBLIC.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON TABLE research_dossier_owner_accounts FROM askrigor_reader;
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION inspect_own_research_dossier(target_account_key text, number_text text, wanted integer)
RETURNS TABLE (version_id uuid, payload_json jsonb, payload_sha256 text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT v.version_id, v.payload_json, v.payload_sha256::text
    FROM research_dossier_versions v
    JOIN research_dossiers d USING (dossier_number)
    JOIN research_use_accounts a ON a.account_key = d.account_key
    JOIN research_dossier_owner_accounts o ON o.account_key = a.account_key
   WHERE target_account_key ~ '^[a-f0-9]{64}$' AND d.account_key = target_account_key
     AND a.status = 'ACTIVE' AND a.mode = 'FREE_CONTRIBUTOR' AND a.findings_save IS TRUE
     AND a.notice_version = 'free-contributor-v6-2026-11-15'
     AND v.dossier_number = number_text AND v.version_number = wanted
     AND d.erased_at IS NULL AND v.erased_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM research_dossier_versions newer
       WHERE newer.dossier_number = v.dossier_number AND newer.version_number > wanted)
     AND NOT EXISTS (SELECT 1 FROM research_dossier_events e
       WHERE e.version_id = v.version_id AND e.event IN ('withdrawn', 'rejected', 'erased'));
$function$;
REVOKE ALL ON FUNCTION inspect_own_research_dossier(text, text, integer) FROM PUBLIC;

-- Keep the notice and explicit-owner entries separate. Both use 0040's projection, row locks,
-- conflict admission, generation, supersession and erasure lifecycle. Neither may call this
-- common implementation directly. A NULL digest denotes the unchanged notice path.
CREATE OR REPLACE FUNCTION submit_research_dossier_publication(
  target_account_key text,
  target_version_id uuid,
  target_payload jsonb,
  target_compared text[],
  target_conflict_check text,
  target_conflict_findings text[],
  change_time timestamptz,
  owner_digest text
)
RETURNS TABLE (outcome text, public_number text, state text, hold_reasons text[], conflicts_with text[])
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
#variable_conflict use_column
DECLARE
  account_row record;
  version_row record;
  existing research_dossier_public_versions%ROWTYPE;
  number_text text;
  next_public bigint;
  next_version integer;
  projection jsonb;
  stamp jsonb;
  reasons text[];
  next_state text;
  topic text;
  related text[];
  names text[];
  gate record;
  conflict_hold text;
BEGIN
  IF target_account_key IS NULL OR target_account_key !~ '^[a-f0-9]{64}$'
     OR target_version_id IS NULL OR change_time IS NULL
     OR target_payload IS NULL OR jsonb_typeof(target_payload) <> 'object'
     OR research_dossier_show_check_invalid(target_compared, target_conflict_check, target_conflict_findings, NULL,
       '{}') THEN
    RAISE EXCEPTION 'RESEARCH_DOSSIER_PUBLISH_INPUT_INVALID';
  END IF;

  SELECT account.status, account.mode, account.notice_version, account.findings_save
    INTO account_row
    FROM research_use_accounts account
   WHERE account.account_key = target_account_key
   FOR NO KEY UPDATE;
  IF NOT FOUND OR account_row.status <> 'ACTIVE' OR account_row.mode IS DISTINCT FROM 'FREE_CONTRIBUTOR'
     OR account_row.findings_save IS NOT TRUE
     OR (owner_digest IS NULL AND NOT EXISTS (SELECT 1 FROM research_dossier_public_notices notice
       WHERE notice.notice_version = account_row.notice_version)) THEN
    RETURN QUERY SELECT 'account_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;

  IF owner_digest IS NOT NULL THEN
    PERFORM 1 FROM research_dossier_owner_accounts
      WHERE account_key = target_account_key FOR KEY SHARE;
    IF NOT FOUND OR account_row.notice_version IS DISTINCT FROM 'free-contributor-v6-2026-11-15'
       OR owner_digest !~ '^[a-f0-9]{64}$' THEN
      RETURN QUERY SELECT 'account_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
      RETURN;
    END IF;
  END IF;

  SELECT stored.version_id, stored.dossier_number, stored.version_number, stored.erased_at, stored.payload_json,
         stored.payload_sha256
    INTO version_row
    FROM research_dossier_versions stored
    JOIN research_dossiers dossier ON dossier.dossier_number = stored.dossier_number
   WHERE stored.version_id = target_version_id AND dossier.account_key = target_account_key
     AND dossier.erased_at IS NULL;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'version_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;
  -- Writers of one dossier queue, as the private append's do.
  PERFORM 1 FROM research_dossiers dossier WHERE dossier.dossier_number = version_row.dossier_number FOR UPDATE;

  IF owner_digest IS NOT NULL AND (version_row.payload_sha256::text IS DISTINCT FROM owner_digest
      OR NOT EXISTS (SELECT 1 FROM inspect_own_research_dossier(target_account_key, version_row.dossier_number,
        version_row.version_number) own WHERE own.version_id = target_version_id)
      OR version_row.payload_json #>> '{stamp,privacy_reading}' IS DISTINCT FROM 'pass'
      OR version_row.payload_json -> 'names_living_people' IS DISTINCT FROM 'false'::jsonb
      OR coalesce(version_row.payload_json #>> '{value,confidence}', '') NOT IN ('high', 'moderate', 'low')) THEN
    RETURN QUERY SELECT 'version_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;

  SELECT * INTO existing FROM research_dossier_public_versions copy
   WHERE copy.version_id = target_version_id AND copy.revision_of IS NULL;
  IF FOUND THEN
    RETURN QUERY SELECT 'replayed'::text, existing.public_number, existing.state, existing.hold_reasons,
      existing.conflicts_with;
    RETURN;
  END IF;

  IF version_row.erased_at IS NOT NULL
     OR EXISTS (SELECT 1 FROM research_dossier_versions newer
       WHERE newer.dossier_number = version_row.dossier_number AND newer.version_number > version_row.version_number)
     OR EXISTS (SELECT 1 FROM research_dossier_events event
       WHERE event.version_id = target_version_id AND event.event IN ('withdrawn', 'rejected', 'erased')) THEN
    RETURN QUERY SELECT 'version_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;

  -- The copy, its topic and what holds it, from the private record alone.
  projection := research_dossier_public_projection(version_row.payload_json);
  stamp := coalesce(version_row.payload_json -> 'stamp', '{}'::jsonb);
  topic := projection -> 'topic' ->> 'key';
  IF target_payload IS DISTINCT FROM projection OR topic IS NULL OR topic !~ '^[a-z0-9][a-z0-9._-]{0,199}$'
     OR NOT research_dossier_public_sizes_complete(projection)
     -- The pages' last check, repeated here, so no copy is stored as shown that a page would leave out.
     OR NOT research_dossier_public_passes_page_guard(projection) THEN
    RETURN QUERY SELECT 'payload_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;
  related := ARRAY(SELECT jsonb_array_elements_text(projection -> 'topic' -> 'related'));
  names := research_dossier_topic_names(projection);

  -- One lock per topic key and name, in a fixed order; then the admission gate, with every shown copy a candidate.
  PERFORM research_dossier_lock_topics(names || related);
  SELECT * INTO gate FROM research_dossier_show_refusal(projection, NULL, NULL, true, target_compared,
    target_conflict_check, target_conflict_findings, NULL, '{}');
  IF gate.refusal = 'comparison_stale' AND target_conflict_check = 'read' THEN
    RETURN QUERY SELECT 'comparison_stale'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;
  -- Never overridden here: an important conflict holds it for one, a check not read (or read against another set)
  -- for the conflict check.
  conflict_hold := CASE WHEN gate.refusal IS NULL THEN NULL WHEN target_conflict_check = 'read' THEN 'important_conflict'
    ELSE 'conflict_check_pending' END;

  reasons := ARRAY(SELECT reason FROM unnest(ARRAY[
      CASE WHEN NOT (projection -> 'checked' -> 'privacy_reading' = 'true'::jsonb) THEN 'privacy_reading_pending' END,
      -- The explicit decision supplies the supervisor review, never a privacy or conflict override.
      CASE WHEN owner_digest IS NULL AND projection -> 'value' ->> 'confidence' IS DISTINCT FROM 'high' THEN 'not_high_confidence' END,
      CASE WHEN version_row.payload_json -> 'names_living_people' = 'true'::jsonb THEN 'names_living_people'
        WHEN jsonb_typeof(version_row.payload_json -> 'names_living_people') IS DISTINCT FROM 'boolean'
          THEN 'living_people_undeclared' END,
      conflict_hold]) AS reason WHERE reason IS NOT NULL);
  next_state := CASE WHEN cardinality(reasons) = 0 THEN 'shown' ELSE 'held' END;

  SELECT publication.public_number INTO number_text
    FROM research_dossier_publications publication WHERE publication.dossier_number = version_row.dossier_number;
  IF NOT FOUND THEN
    next_public := nextval('research_dossier_public_number_seq');
    number_text := 'D-' || next_public::text;
    INSERT INTO research_dossier_publications (public_number, dossier_number, created_at)
    VALUES (number_text, version_row.dossier_number, change_time);
  END IF;

  -- The copy's own version number, after every copy and revision of the dossier so far.
  SELECT coalesce(max(copy.version_number), 0) + 1 INTO next_version
    FROM research_dossier_public_versions copy WHERE copy.public_number = number_text;

  -- Older copies this one replaces, each with its event.
  INSERT INTO research_dossier_public_events (public_number, version_number, event, reason, happened_at)
  SELECT copy.public_number, copy.version_number, 'superseded', NULL, change_time
    FROM research_dossier_public_versions copy
   WHERE copy.public_number = number_text
     AND (copy.state = 'held' OR (next_state = 'shown' AND copy.state = 'shown'));
  UPDATE research_dossier_public_versions copy
     SET state = 'superseded', hold_reasons = '{}', decided_at = change_time
   WHERE copy.public_number = number_text
     AND (copy.state = 'held' OR (next_state = 'shown' AND copy.state = 'shown'));

  INSERT INTO research_dossier_public_versions (version_id, public_number, version_number, state, topic_key,
    related_topic_keys, topic_names, public_payload, public_sha256, hold_reasons, conflicts_with, conflict_findings,
    origin, privacy_read, names_living_person, decided_at, created_at, accepted_at)
  VALUES (target_version_id, number_text, next_version, next_state, topic, related, names, projection,
    encode(sha256(convert_to(projection::text, 'UTF8')), 'hex'), reasons, research_dossier_conflict_partners(gate.kept),
    gate.kept,
    CASE WHEN jsonb_typeof(stamp -> 'origin') = 'object' THEN stamp -> 'origin' ELSE '{}'::jsonb END,
    projection -> 'checked' -> 'privacy_reading' = 'true'::jsonb,
    CASE WHEN jsonb_typeof(version_row.payload_json -> 'names_living_people') = 'boolean'
      THEN (version_row.payload_json ->> 'names_living_people')::boolean END, change_time, change_time,
    CASE WHEN owner_digest IS NOT NULL AND next_state = 'shown' THEN change_time END);
  INSERT INTO research_dossier_public_events (public_number, version_number, event, reason, happened_at)
  VALUES (number_text, next_version, next_state,
    CASE WHEN next_state = 'held' THEN array_to_string(reasons, ' ') END, change_time);

  IF owner_digest IS NOT NULL AND next_state = 'shown' THEN
    INSERT INTO research_dossier_public_events (public_number, version_number, event, happened_at)
    VALUES (number_text, next_version, 'accepted', change_time);
  END IF;
  RETURN QUERY SELECT 'published'::text, number_text, next_state, reasons,
    research_dossier_conflict_partners(gate.kept);
END
$function$;

REVOKE ALL ON FUNCTION submit_research_dossier_publication(
  text, uuid, jsonb, text[], text, text[], timestamptz, text
) FROM PUBLIC;

CREATE OR REPLACE FUNCTION publish_research_dossier_version(
  target_account_key text,
  target_version_id uuid,
  target_payload jsonb,
  target_compared text[],
  target_conflict_check text,
  target_conflict_findings text[],
  change_time timestamptz
)
RETURNS TABLE (outcome text, public_number text, state text, hold_reasons text[], conflicts_with text[])
LANGUAGE sql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT * FROM submit_research_dossier_publication($1, $2, $3, $4, $5, $6, $7, NULL);
$function$;
REVOKE ALL ON FUNCTION publish_research_dossier_version(
  text, uuid, jsonb, text[], text, text[], timestamptz
) FROM PUBLIC;

CREATE OR REPLACE FUNCTION publish_own_research_dossier(
  target_account_key text,
  target_version_id uuid,
  target_payload jsonb,
  target_compared text[],
  target_conflict_check text,
  target_conflict_findings text[],
  change_time timestamptz,
  inspected_sha256 text
)
RETURNS TABLE (outcome text, public_number text, state text, hold_reasons text[], conflicts_with text[])
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  IF inspected_sha256 IS NULL THEN
    RAISE EXCEPTION 'RESEARCH_DOSSIER_PUBLISH_INPUT_INVALID';
  END IF;
  RETURN QUERY SELECT * FROM submit_research_dossier_publication($1, $2, $3, $4, $5, $6, $7, $8);
END
$function$;
REVOKE ALL ON FUNCTION publish_own_research_dossier(
  text, uuid, jsonb, text[], text, text[], timestamptz, text
) FROM PUBLIC;
