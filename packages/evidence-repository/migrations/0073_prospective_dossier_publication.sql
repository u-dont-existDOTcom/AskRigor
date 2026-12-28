SET search_path TO __SCHEMA__, public;

-- Never disclose a safety finding via its dossier while the card waits for the
-- quick-answer test. Keep the copy in list_dossiers for that same review.
ALTER TABLE research_dossier_public_versions
  DROP CONSTRAINT IF EXISTS research_dossier_public_versions_hold_reasons_check;
ALTER TABLE research_dossier_public_versions
  ADD CONSTRAINT research_dossier_public_versions_hold_reasons_check CHECK (hold_reasons <@ ARRAY[
    'not_high_confidence','names_living_people','living_people_undeclared','important_conflict',
    'owner_hold','privacy_reading_pending','conflict_check_pending','safety_review_pending']::text[]);

-- The original v6 account agreement still authorizes private append (0037) and the
-- designated owner's exact-version action (0068). A separate affirmative supplement
-- covers only research begun during this grant. No patch to an earlier notice enrolls
-- its accounts, and a repeated migration cannot re-enable a withdrawn choice.
CREATE TABLE IF NOT EXISTS research_dossier_publication_grants (
  account_key char(64) PRIMARY KEY REFERENCES research_use_accounts(account_key) ON DELETE CASCADE,
  notice_version text NOT NULL CHECK (notice_version = 'free-contributor-v7-2026-12-20'),
  route text NOT NULL CHECK (route IN ('owner', 'contributor', 'off')),
  -- An operator designation or a pause alone never records a person's opt-in.
  opted_in boolean NOT NULL DEFAULT false,
  -- A system pause and an explicit withdrawal both use route off, even on repeated updates.
  paused boolean NOT NULL DEFAULT false CHECK (NOT paused OR route = 'off'),
  epoch uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  since timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON TABLE research_dossier_publication_grants FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON TABLE research_dossier_publication_grants FROM askrigor_reader;
  END IF;
END
$$;

-- A separate operator designation, never a client flag, confers the owner's
-- standing instruction. Neither initial installation nor reinstatement overrides
-- a previous choice to keep future research private.
INSERT INTO research_dossier_publication_grants(account_key, notice_version, route)
SELECT a.account_key, 'free-contributor-v7-2026-12-20', 'owner'
  FROM research_dossier_owner_accounts o JOIN research_use_accounts a USING(account_key)
 WHERE a.status = 'ACTIVE' AND a.mode = 'FREE_CONTRIBUTOR' AND a.findings_save IS TRUE
   AND a.notice_version = 'free-contributor-v6-2026-11-15'
ON CONFLICT (account_key) DO NOTHING;

-- Keep the creation route even when an explicit decision later accepts an automatic copy.
-- A supervisor's revision shares the original private version ID.
ALTER TABLE research_dossier_public_versions ADD COLUMN IF NOT EXISTS automatic_origin boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION research_dossier_publication_consent(target_account_key text)
RETURNS TABLE (route text, epoch uuid, since timestamptz, withdrawal_only boolean, automatic_history boolean)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT CASE WHEN g.route = 'owner' AND o.account_key IS NOT NULL THEN 'owner'
              WHEN g.route = 'contributor' THEN 'contributor' ELSE 'off' END, g.epoch, g.since,
         a.mode IS DISTINCT FROM 'FREE_CONTRIBUTOR' OR a.findings_save IS NOT TRUE
           OR a.notice_version IS DISTINCT FROM 'free-contributor-v6-2026-11-15',
         g.opted_in IS TRUE OR EXISTS (
           SELECT 1 FROM research_dossiers d JOIN research_dossier_versions v USING (dossier_number)
             JOIN research_dossier_public_versions p ON p.version_id = v.version_id
            WHERE d.account_key = a.account_key AND p.automatic_origin AND p.erased_at IS NULL
         )
    FROM research_use_accounts a
    LEFT JOIN research_dossier_publication_grants g ON g.account_key = a.account_key
    LEFT JOIN research_dossier_owner_accounts o ON o.account_key = a.account_key
   WHERE target_account_key ~ '^[a-f0-9]{64}$' AND a.account_key = target_account_key
     AND a.status = 'ACTIVE' AND (g.route = 'off' OR
       (a.mode = 'FREE_CONTRIBUTOR' AND a.findings_save IS TRUE
        AND a.notice_version = 'free-contributor-v6-2026-11-15'));
$function$;
REVOKE ALL ON FUNCTION research_dossier_publication_consent(text) FROM PUBLIC;

-- Explicit withdrawal erases the unapproved public copies, including held ones.
-- Accepted versions remain available without the contributor or connector link.
-- A later opt-in cannot restore an old version. Account revocation already has
-- 0040's own handler. Every update advances the public cache generation.
CREATE OR REPLACE FUNCTION withdraw_automatic_dossier_copies(target_account_key text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  target_number text;
  automatic_versions uuid[];
  change_time timestamptz := clock_timestamp();
BEGIN
  FOR target_number IN
    SELECT publication.public_number FROM research_dossier_publications publication
      JOIN research_dossiers dossier ON dossier.dossier_number = publication.dossier_number
     WHERE dossier.account_key = target_account_key
     ORDER BY publication.public_number
     FOR UPDATE OF publication
  LOOP
    -- Snapshot the private IDs before detaching anything. A single public number
    -- can contain versions made by different routes, including reviewed revisions.
    SELECT array_agg(p.version_id) INTO automatic_versions FROM research_dossier_public_versions p
     WHERE p.public_number = target_number AND p.automatic_origin AND p.version_id IS NOT NULL;
    IF automatic_versions IS NULL THEN CONTINUE; END IF;
    INSERT INTO research_dossier_public_events (public_number, version_number, event, reason, happened_at)
    SELECT copy.public_number, copy.version_number, 'erased', 'dossier_permission_withdrawn', change_time
      FROM research_dossier_public_versions copy
     WHERE copy.public_number = target_number AND copy.version_id = ANY(automatic_versions)
       AND copy.accepted_at IS NULL AND copy.erased_at IS NULL;
    UPDATE research_dossier_public_versions copy
       SET state = 'erased', public_payload = NULL, public_sha256 = NULL, topic_key = NULL, related_topic_keys = '{}',
           topic_names = '{}', hold_reasons = '{}', conflicts_with = '{}', conflict_findings = '{}',
           conflict_override_by = NULL, conflict_override_at = NULL, origin = '{}'::jsonb,
           living_person_decided_by = NULL, living_person_decided_at = NULL, living_person_reason = NULL,
           living_person_statement = NULL, living_person_stated_by = NULL, living_person_stated_at = NULL,
           privacy_reading_outcome = NULL, privacy_reading_sha256 = NULL, privacy_reading_reason = NULL,
           privacy_reading_path = NULL, privacy_reading_at = NULL, privacy_unavailable_reason = NULL,
           privacy_unavailable_at = NULL,
           revision_reason = NULL, erased_at = change_time,
           decided_at = change_time, version_id = NULL, detached_at = change_time
     WHERE copy.public_number = target_number AND copy.version_id = ANY(automatic_versions)
       AND copy.accepted_at IS NULL AND copy.erased_at IS NULL;
    INSERT INTO research_dossier_public_events (public_number, version_number, event, reason, happened_at)
    SELECT copy.public_number, copy.version_number, 'detached', 'dossier_permission_withdrawn', change_time
      FROM research_dossier_public_versions copy
     WHERE copy.public_number = target_number AND copy.version_id = ANY(automatic_versions)
       AND copy.version_id IS NOT NULL AND copy.erased_at IS NULL;
    UPDATE research_dossier_public_versions copy
       SET version_id = NULL, detached_at = change_time, origin = '{}'::jsonb
     WHERE copy.public_number = target_number AND copy.version_id = ANY(automatic_versions)
       AND copy.version_id IS NOT NULL AND copy.erased_at IS NULL;
    UPDATE research_dossier_publications SET dossier_number = NULL, detached_at = change_time
     WHERE public_number = target_number AND NOT EXISTS (
       SELECT 1 FROM research_dossier_public_versions p
        WHERE p.public_number = target_number AND p.version_id IS NOT NULL AND p.erased_at IS NULL
     );
  END LOOP;
  RETURN;
END
$function$;
REVOKE ALL ON FUNCTION withdraw_automatic_dossier_copies(text) FROM PUBLIC;

-- Serialize changes with append and submission. Validate the form's previously
-- observed epoch even on re-enrollment so a stale form cannot restore a revoked yes.
CREATE OR REPLACE FUNCTION set_research_dossier_publication_consent(
  target_account_key text, enabled boolean, supplement text, expected_epoch uuid
)
RETURNS TABLE (route text, epoch uuid, since timestamptz, withdrawal_only boolean, automatic_history boolean)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  prior record;
  desired text;
BEGIN
  IF enabled IS NULL OR supplement IS DISTINCT FROM 'free-contributor-v7-2026-12-20' THEN RETURN; END IF;
  PERFORM 1 FROM research_use_accounts WHERE account_key = target_account_key FOR NO KEY UPDATE;
  SELECT * INTO prior FROM research_dossier_publication_consent(target_account_key);
  IF NOT FOUND OR prior.epoch IS DISTINCT FROM expected_epoch
     OR (enabled AND prior.withdrawal_only) THEN RETURN; END IF;
  desired := CASE WHEN NOT enabled THEN 'off'
    WHEN EXISTS (SELECT 1 FROM research_dossier_owner_accounts WHERE account_key = target_account_key)
      THEN 'owner' ELSE 'contributor' END;
  -- A plan change or turning saving off stops future work but leaves existing
  -- publications alone. Honor a subsequent explicit withdrawal even if the
  -- stored route was already off when the person returned to their settings.
  IF prior.route IS DISTINCT FROM desired OR prior.epoch IS NULL OR
     (desired = 'off' AND prior.automatic_history) THEN
    -- The account is locked. Remove copies before retiring their paired jobs.
    -- Only an explicit choice does this, never the automatic pause on a plan change.
    IF NOT enabled THEN PERFORM withdraw_automatic_dossier_copies(target_account_key); END IF;
    INSERT INTO research_dossier_publication_grants(account_key, notice_version, route, opted_in)
      VALUES (target_account_key, supplement, desired, enabled)
    ON CONFLICT (account_key) DO UPDATE SET route = EXCLUDED.route, opted_in = EXCLUDED.opted_in, paused = false,
      epoch = EXCLUDED.epoch, since = EXCLUDED.since;
  END IF;
  RETURN QUERY SELECT * FROM research_dossier_publication_consent(target_account_key);
END
$function$;
REVOKE ALL ON FUNCTION set_research_dossier_publication_consent(text, boolean, text, uuid) FROM PUBLIC;

-- Membership and permission have independent lifetimes. Turning saving back on
-- cannot restart a pending job from a previous interval.
CREATE OR REPLACE FUNCTION sync_dossier_publication_grant()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM research_use_accounts WHERE account_key = NEW.account_key
      AND status = 'ACTIVE' AND mode = 'FREE_CONTRIBUTOR' AND findings_save IS TRUE
      AND notice_version = 'free-contributor-v6-2026-11-15' FOR NO KEY UPDATE;
    IF FOUND THEN
      INSERT INTO research_dossier_publication_grants(account_key, notice_version, route)
        VALUES (NEW.account_key, 'free-contributor-v7-2026-12-20', 'owner')
      ON CONFLICT (account_key) DO UPDATE SET route = 'owner', epoch = EXCLUDED.epoch, since = EXCLUDED.since
        WHERE research_dossier_publication_grants.route = 'contributor';
    END IF;
  ELSE
    PERFORM 1 FROM research_use_accounts WHERE account_key = OLD.account_key FOR NO KEY UPDATE;
    IF TG_OP = 'DELETE' THEN
      IF EXISTS (SELECT 1 FROM research_dossier_publication_grants
        WHERE account_key = OLD.account_key AND route = 'owner') THEN
        PERFORM withdraw_automatic_dossier_copies(OLD.account_key::text);
      END IF;
      UPDATE research_dossier_publication_grants
         SET route = 'off', opted_in = false, epoch = gen_random_uuid(), since = clock_timestamp()
       WHERE account_key = OLD.account_key AND route = 'owner';
    ELSE
      -- Rotate even the first, empty form token across an access interruption.
      INSERT INTO research_dossier_publication_grants(account_key, notice_version, route, paused)
        VALUES (OLD.account_key, 'free-contributor-v7-2026-12-20', 'off', true)
      ON CONFLICT (account_key) DO UPDATE SET route = 'off', paused = true,
        epoch = EXCLUDED.epoch, since = EXCLUDED.since;
    END IF;
  END IF;
  RETURN NULL;
END
$function$;
REVOKE ALL ON FUNCTION sync_dossier_publication_grant() FROM PUBLIC;

DROP TRIGGER IF EXISTS research_dossier_designation_changed ON research_dossier_owner_accounts;
CREATE TRIGGER research_dossier_designation_changed
  AFTER INSERT OR DELETE ON research_dossier_owner_accounts
  FOR EACH ROW EXECUTE FUNCTION sync_dossier_publication_grant();

-- PostgreSQL runs triggers of the same kind in name order. On full
-- revocation 0040 and 0037 must finish with public copies before we retire
-- grants and their jobs, the same copy-then-job order as a reviewer hold.
DROP TRIGGER IF EXISTS research_dossiers_withdraw_permission ON research_use_accounts;
CREATE TRIGGER research_dossiers_withdraw_permission
  AFTER UPDATE OF status, mode, notice_version, findings_save ON research_use_accounts
  FOR EACH ROW WHEN (NEW.status IS DISTINCT FROM 'ACTIVE' OR NEW.mode IS DISTINCT FROM 'FREE_CONTRIBUTOR'
    OR NEW.findings_save IS NOT TRUE OR NEW.notice_version IS DISTINCT FROM 'free-contributor-v6-2026-11-15')
  EXECUTE FUNCTION sync_dossier_publication_grant();

-- The private server stamp is absent on archived versions, even when the account
-- subsequently opts in. A grant is specific to one period, one account and the
-- exact version written during it. Keep the epoch out of the public projection.
CREATE OR REPLACE FUNCTION research_dossier_publication_route(target_account_key text, target_version_id uuid)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
DECLARE
  permit record;
  payload jsonb;
  started text;
  finalized text;
BEGIN
  SELECT * INTO permit FROM research_dossier_publication_consent(target_account_key);
  IF NOT FOUND OR permit.route = 'off' OR permit.epoch IS NULL THEN RETURN NULL; END IF;
  SELECT v.payload_json INTO payload FROM research_dossier_versions v
    JOIN research_dossiers d ON d.dossier_number = v.dossier_number
   WHERE d.account_key = target_account_key AND v.version_id = target_version_id
     AND d.erased_at IS NULL AND v.erased_at IS NULL
     AND NOT EXISTS (SELECT 1 FROM research_dossier_versions newer
       WHERE newer.dossier_number = d.dossier_number AND newer.version_number > v.version_number)
     AND NOT EXISTS (SELECT 1 FROM research_dossier_events e
       WHERE e.version_id = v.version_id AND e.event IN ('withdrawn', 'rejected', 'erased'));
  IF NOT FOUND OR payload ->> 'scope' IS DISTINCT FROM 'public'
     OR payload #>> '{stamp,publication_epoch}' IS DISTINCT FROM permit.epoch::text THEN
    RETURN NULL;
  END IF;
  started := payload #>> '{stamp,research_started_at}';
  finalized := payload #>> '{stamp,finalized_at}';
  IF started IS NULL OR finalized IS NULL
     OR started !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$'
     OR finalized !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$' THEN
    RETURN NULL;
  END IF;
  -- Finalization receipts use whole seconds. Registration keeps milliseconds.
  -- Compare registration to the consent boundary at full precision.
  IF started::timestamptz < permit.since OR started::timestamptz > clock_timestamp()
     OR finalized::timestamptz < date_trunc('second', started::timestamptz)
     OR finalized::timestamptz > clock_timestamp() THEN RETURN NULL; END IF;
  IF payload #>> '{value,judged_by}' IS DISTINCT FROM 'researching_ai'
     OR (payload #>> '{value,saves_work}' IS DISTINCT FROM 'substantial'
       AND (permit.route <> 'owner' OR payload #>> '{value,saves_work}' IS DISTINCT FROM 'some'))
     OR coalesce(payload #>> '{value,confidence}', '') NOT IN ('high','moderate','low')
     OR jsonb_typeof(payload #> '{value,quick_answer}') IS DISTINCT FROM 'string'
     OR jsonb_typeof(payload #> '{value,reason}') IS DISTINCT FROM 'string'
     OR btrim(payload #>> '{value,quick_answer}') = '' OR btrim(payload #>> '{value,reason}') = ''
     OR jsonb_typeof(payload #> '{value,adds}') IS DISTINCT FROM 'array'
     OR jsonb_typeof(payload -> 'findings') IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
  IF jsonb_array_length(payload #> '{value,adds}') = 0 OR EXISTS (
    SELECT 1 FROM jsonb_array_elements_text(payload #> '{value,adds}') AS addition(id)
     WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(payload -> 'findings') AS finding
       WHERE finding ->> 'id' = addition.id AND jsonb_typeof(finding -> 'rests_on') = 'array'
         AND finding -> 'rests_on' <> '[]'::jsonb)
  ) THEN RETURN NULL; END IF;
  RETURN permit.route;
EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format OR invalid_parameter_value THEN
  RETURN NULL;
END
$function$;
REVOKE ALL ON FUNCTION research_dossier_publication_route(text, uuid) FROM PUBLIC;

-- Keep both 0068 entries on one server-verified projection and one set of
-- conflict, privacy and review gates. Automatic publication requires the grant
-- for this run. Only a separate matching owner decision can earn acceptance.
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
     OR account_row.notice_version IS DISTINCT FROM 'free-contributor-v6-2026-11-15' THEN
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

  SELECT stored.version_id, stored.dossier_number, stored.version_number, stored.erased_at, stored.card_number, stored.payload_json,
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

  IF version_row.erased_at IS NOT NULL
     OR EXISTS (SELECT 1 FROM research_dossier_versions newer
       WHERE newer.dossier_number = version_row.dossier_number AND newer.version_number > version_row.version_number)
     OR EXISTS (SELECT 1 FROM research_dossier_events event
       WHERE event.version_id = target_version_id AND event.event IN ('withdrawn', 'rejected', 'erased')) THEN
    RETURN QUERY SELECT 'version_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;

  IF owner_digest IS NULL AND research_dossier_publication_route(target_account_key, target_version_id) IS NULL THEN
    RETURN QUERY SELECT 'account_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
    RETURN;
  END IF;
  -- Retry a matching automatic submission without changing its review label.
  -- The owner can accept an exact shown copy, or supply the confidence
  -- decision on a held one. Never override another reason or a later review.
  SELECT * INTO existing FROM research_dossier_public_versions copy
   WHERE copy.version_id = target_version_id AND copy.revision_of IS NULL;
  IF FOUND THEN
    IF existing.public_payload IS DISTINCT FROM target_payload THEN
      RETURN QUERY SELECT 'payload_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
      RETURN;
    END IF;
    IF owner_digest IS NULL AND existing.state = 'held' AND target_conflict_check = 'read'
       AND existing.hold_reasons <@ ARRAY['privacy_reading_pending', 'conflict_check_pending']::text[] THEN
      -- The original gate locks the topics, rechecks eligibility and the exact
      -- candidate set, and keeps substantive conflicts for the reviewer.
      SELECT * INTO gate FROM admit_research_dossier_after_privacy(existing.public_number, existing.version_number,
        target_compared, target_conflict_check, target_conflict_findings, change_time);
      IF gate.outcome = 'comparison_stale' THEN
        RETURN QUERY SELECT 'comparison_stale'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
        RETURN;
      END IF;
    ELSIF owner_digest IS NOT NULL AND existing.state = 'held' AND target_conflict_check = 'read'
       AND existing.hold_reasons = ARRAY['not_high_confidence']::text[] THEN
      -- Follow the review lock order, then check again in case a reviewer
      -- changed this copy while we waited. Use the original submission gate
      -- so even a previous shown version of this dossier must be compared.
      number_text := existing.public_number;
      PERFORM research_dossier_lock_copy_topics(number_text, existing.version_number);
      PERFORM 1 FROM research_dossier_publications p WHERE p.public_number = number_text FOR UPDATE;
      SELECT * INTO existing FROM research_dossier_public_versions copy
       WHERE copy.version_id = target_version_id AND copy.revision_of IS NULL FOR UPDATE;
      IF NOT FOUND OR existing.state <> 'held' OR existing.accepted_at IS NOT NULL
         OR existing.hold_reasons <> ARRAY['not_high_confidence']::text[]
         OR NOT existing.privacy_read OR existing.names_living_person IS DISTINCT FROM false
         OR existing.public_payload IS DISTINCT FROM target_payload
         OR research_dossier_public_projection(version_row.payload_json) IS DISTINCT FROM target_payload
         OR NOT research_dossier_public_sizes_complete(target_payload)
         OR NOT research_dossier_public_passes_page_guard(target_payload)
         OR EXISTS (SELECT 1 FROM research_dossier_public_versions newer
           WHERE newer.public_number = number_text AND newer.version_number > existing.version_number) THEN
        RETURN QUERY SELECT 'version_refused'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
        RETURN;
      END IF;
      SELECT * INTO gate FROM research_dossier_show_refusal(target_payload, NULL, NULL, true, target_compared,
        target_conflict_check, target_conflict_findings, NULL, '{}');
      IF gate.refusal = 'comparison_stale' THEN
        RETURN QUERY SELECT 'comparison_stale'::text, NULL::text, NULL::text, NULL::text[], NULL::text[];
        RETURN;
      ELSIF gate.refusal IN ('conflict_found', 'conflicts_over_limit') THEN
        -- The owner supplied the confidence decision. The remaining hold requires a separate review.
        UPDATE research_dossier_public_versions copy
           SET hold_reasons = ARRAY['important_conflict']::text[], decided_at = change_time,
               conflicts_with = research_dossier_conflict_partners(gate.kept), conflict_findings = gate.kept
         WHERE copy.public_number = number_text AND copy.version_number = existing.version_number;
        INSERT INTO research_dossier_public_events (public_number, version_number, event, reason, happened_at)
        VALUES (number_text, existing.version_number, 'held', 'important_conflict', change_time);
      ELSIF gate.refusal IS NULL THEN
        INSERT INTO research_dossier_public_events (public_number, version_number, event, happened_at)
        SELECT number_text, copy.version_number, 'superseded', change_time
          FROM research_dossier_public_versions copy WHERE copy.public_number = number_text AND copy.state = 'shown';
        UPDATE research_dossier_public_versions copy SET state = 'superseded', decided_at = change_time
         WHERE copy.public_number = number_text AND copy.state = 'shown';
        UPDATE research_dossier_public_versions copy
           SET state = 'shown', hold_reasons = '{}', accepted_at = change_time, decided_at = change_time,
               conflicts_with = research_dossier_conflict_partners(gate.kept), conflict_findings = gate.kept
         WHERE copy.public_number = number_text AND copy.version_number = existing.version_number;
        INSERT INTO research_dossier_public_events (public_number, version_number, event, happened_at)
        VALUES (number_text, existing.version_number, 'shown', change_time),
               (number_text, existing.version_number, 'accepted', change_time);
      END IF;
    ELSIF owner_digest IS NOT NULL AND existing.state = 'shown' AND existing.accepted_at IS NULL THEN
      UPDATE research_dossier_public_versions copy SET accepted_at = change_time, decided_at = change_time
       WHERE copy.public_number = existing.public_number AND copy.version_number = existing.version_number
         AND copy.state = 'shown' AND copy.accepted_at IS NULL;
      IF FOUND THEN
        INSERT INTO research_dossier_public_events (public_number, version_number, event, happened_at)
        VALUES (existing.public_number, existing.version_number, 'accepted', change_time);
      END IF;
    END IF;
    SELECT * INTO existing FROM research_dossier_public_versions copy
      WHERE copy.version_id = target_version_id AND copy.revision_of IS NULL;
    RETURN QUERY SELECT 'replayed'::text, existing.public_number, existing.state, existing.hold_reasons,
      existing.conflicts_with;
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
      CASE WHEN version_row.payload_json #>> '{stamp,publication_epoch}' IS NOT NULL
        AND (version_row.payload_json #>> '{stamp,card_pending}' = 'true'
          OR (version_row.card_number IS NOT NULL AND
            version_row.payload_json #> '{stamp,card_safety_findings}' IS DISTINCT FROM '[]'::jsonb))
        THEN 'safety_review_pending' END,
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
    origin, privacy_read, names_living_person, decided_at, created_at, accepted_at, automatic_origin)
  VALUES (target_version_id, number_text, next_version, next_state, topic, related, names, projection,
    encode(sha256(convert_to(projection::text, 'UTF8')), 'hex'), reasons, research_dossier_conflict_partners(gate.kept),
    gate.kept,
    CASE WHEN jsonb_typeof(stamp -> 'origin') = 'object' THEN stamp -> 'origin' ELSE '{}'::jsonb END,
    projection -> 'checked' -> 'privacy_reading' = 'true'::jsonb,
    CASE WHEN jsonb_typeof(version_row.payload_json -> 'names_living_people') = 'boolean'
      THEN (version_row.payload_json ->> 'names_living_people')::boolean END, change_time, change_time,
    CASE WHEN owner_digest IS NOT NULL AND next_state = 'shown' THEN change_time END, owner_digest IS NULL);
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

-- A later privacy pass cannot revive a withdrawn grant or a prior version.
CREATE OR REPLACE FUNCTION research_dossier_admissible(copy_row research_dossier_public_versions)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT copy_row.state = 'held' AND copy_row.erased_at IS NULL AND copy_row.version_id IS NOT NULL
    AND copy_row.hold_reasons <@ ARRAY['privacy_reading_pending','conflict_check_pending']::text[]
    AND (copy_row.privacy_read OR (copy_row.privacy_reading_outcome IS NOT DISTINCT FROM 'passed'
      AND copy_row.privacy_reading_sha256 IS NOT DISTINCT FROM copy_row.public_sha256))
    AND copy_row.names_living_person IS FALSE
    AND copy_row.public_payload -> 'value' ->> 'confidence' IS NOT DISTINCT FROM 'high'
    AND research_dossier_public_sizes_complete(copy_row.public_payload)
    AND research_dossier_public_passes_page_guard(copy_row.public_payload)
    AND copy_row.version_number = (SELECT max(other.version_number) FROM research_dossier_public_versions other
      WHERE other.public_number = copy_row.public_number)
    AND NOT EXISTS (SELECT 1 FROM research_dossier_events event
      WHERE event.version_id = copy_row.version_id AND event.event IN ('withdrawn', 'rejected', 'erased'))
    AND EXISTS (SELECT 1 FROM research_dossier_versions stored
      JOIN research_dossiers dossier ON dossier.dossier_number = stored.dossier_number
      JOIN research_use_accounts account ON account.account_key = dossier.account_key
     WHERE stored.version_id = copy_row.version_id AND stored.erased_at IS NULL AND dossier.erased_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM research_dossier_versions newer
         WHERE newer.dossier_number = stored.dossier_number AND newer.version_number > stored.version_number)
       AND account.status = 'ACTIVE' AND account.mode IS NOT DISTINCT FROM 'FREE_CONTRIBUTOR'
       AND account.findings_save IS TRUE
       AND research_dossier_publication_route(account.account_key, copy_row.version_id) IS NOT NULL);
$function$;

REVOKE ALL ON FUNCTION research_dossier_admissible(research_dossier_public_versions) FROM PUBLIC;

-- A reviewer may authorize display without authorizing indexing or reuse.
-- Keep 0040's view shape stable on migration replay. No identity, origin or
-- review explanation leaves the database through the added boolean.
CREATE OR REPLACE VIEW research_dossier_public_pages_with_search WITH (security_barrier = true) AS
SELECT shown.*, NOT (copy.names_living_person IS FALSE
    OR (copy.names_living_person IS NULL AND copy.living_person_statement IS NOT DISTINCT FROM 'names_no_living_person'))
    AS exclude_from_search
  FROM research_dossier_public_pages shown JOIN research_dossier_public_versions copy
    USING(public_number, version_number);
REVOKE ALL ON TABLE research_dossier_public_pages_with_search FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    GRANT SELECT ON TABLE research_dossier_public_pages_with_search TO askrigor_reader;
  END IF;
END
$$;
