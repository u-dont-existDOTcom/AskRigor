SET search_path TO __SCHEMA__, public;

-- Attribution is private and disappears with the decision. Never backfill a guessed role.
ALTER TABLE atlas_card_decisions ADD COLUMN IF NOT EXISTS reviewer_role text
  CHECK (reviewer_role IN ('primary', 'findings_only'));

-- The signed content digest is shared by duplicates. The existing inspection
-- digest also covers the card number, save metadata and every later occurrence.
ALTER TABLE atlas_card_decisions ADD COLUMN IF NOT EXISTS publication_sha256 text
  CHECK (publication_sha256 ~ '^[a-f0-9]{64}$');

-- 0017 runs again on every migrate. Use distinct signatures for the new result shape.
-- Preserve its locking and retry rules. Only an insert or a new attempt after failure
-- records a role. Replaying an existing decision leaves even a legacy null alone.
-- The owner's decisions on the given cards, with each decision's intent state.
CREATE OR REPLACE FUNCTION inspect_atlas_cards_with_role(target_card_numbers integer[])
RETURNS TABLE (
  card_number integer,
  item_kind text,
  item_number smallint,
  decision text,
  public_number text,
  card_sha256 text,
  owner_reason text,
  intent_id uuid,
  decided_at timestamptz,
  intent_kind text,
  intent_status text,
  intent_created_at timestamptz,
  intent_completed_at timestamptz,
  intent_failure_code text,
  intent_failed_at timestamptz,
  intent_retry_of_intent_id uuid,
  reviewer_role text,
  publication_sha256 text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
  SELECT decision.card_number,
         decision.item_kind,
         decision.item_number,
         decision.decision,
         decision.public_number,
         decision.card_sha256::text,
         decision.owner_reason,
         decision.intent_id,
         decision.decided_at,
         intent.intent_kind,
         intent.status,
         intent.created_at,
         intent.completed_at,
         intent.failure_code,
         intent.failed_at,
         intent.retry_of_intent_id,
         decision.reviewer_role,
         decision.publication_sha256
    FROM atlas_card_decisions decision
    LEFT JOIN atlas_finding_intents intent ON intent.intent_id = decision.intent_id
   WHERE decision.card_number = ANY(target_card_numbers)
   ORDER BY decision.card_number, decision.item_kind, decision.item_number
$function$;

REVOKE ALL ON FUNCTION inspect_atlas_cards_with_role(integer[]) FROM PUBLIC;

-- Records the owner's decision on one card item, with its PENDING intent in the same transaction: an accept takes the
-- next public number; a re-check names the finding it re-checks. The same decision again returns the stored one; a
-- decision whose intent ended FAILED may be made again, as a retry under the same number; anything else conflicts.
CREATE OR REPLACE FUNCTION decide_atlas_card_item_with_role(
  target_card_number integer,
  target_item_kind text,
  target_item_number integer,
  card_decision text,
  expected_card_sha256 text,
  supplied_owner_reason text,
  decision_time timestamptz,
  requested_intent_id uuid,
  intent_payload jsonb,
  intent_payload_sha256 text,
  rechecked_public_number text,
  supplied_reviewer_role text,
  supplied_publication_sha256 text
)
RETURNS TABLE (
  card_number integer,
  item_kind text,
  item_number smallint,
  decision text,
  public_number text,
  card_sha256 text,
  owner_reason text,
  intent_id uuid,
  decided_at timestamptz,
  intent_kind text,
  intent_status text,
  intent_created_at timestamptz,
  intent_completed_at timestamptz,
  intent_failure_code text,
  intent_failed_at timestamptz,
  intent_retry_of_intent_id uuid,
  reviewer_role text,
  publication_sha256 text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
#variable_conflict use_column
DECLARE
  current_decision atlas_card_decisions%ROWTYPE;
  current_intent atlas_finding_intents%ROWTYPE;
  desired_intent_kind text;
  assigned_number text;
BEGIN
  desired_intent_kind := CASE card_decision
    WHEN 'accepted' THEN 'accept'
    WHEN 'accepted_as_lead' THEN 'accept'
    WHEN 'rechecked' THEN 'recheck'
    ELSE NULL
  END;
  IF target_card_number IS NULL OR target_card_number < 1
     OR target_item_kind IS NULL OR target_item_kind NOT IN ('finding', 'open_lead')
     OR target_item_number IS NULL
     OR (target_item_kind = 'finding' AND target_item_number NOT BETWEEN 1 AND 5)
     OR (target_item_kind = 'open_lead' AND target_item_number NOT BETWEEN 1 AND 6)
     OR card_decision IS NULL OR card_decision NOT IN ('accepted', 'accepted_as_lead', 'rechecked', 'rejected')
     OR (target_item_kind = 'open_lead' AND card_decision = 'accepted')
     OR expected_card_sha256 IS NULL OR expected_card_sha256 !~ '^[a-f0-9]{64}$'
     OR (supplied_owner_reason IS NOT NULL AND (supplied_owner_reason <> btrim(supplied_owner_reason)
         OR length(supplied_owner_reason) NOT BETWEEN 1 AND 2000))
     OR (supplied_publication_sha256 IS NOT NULL AND supplied_publication_sha256 !~ '^[a-f0-9]{64}$')
     OR supplied_reviewer_role IS NULL OR supplied_reviewer_role NOT IN ('primary', 'findings_only')
     OR decision_time IS NULL
     OR (card_decision = 'rejected' AND (supplied_owner_reason IS NULL OR requested_intent_id IS NOT NULL
         OR intent_payload IS NOT NULL OR intent_payload_sha256 IS NOT NULL OR rechecked_public_number IS NOT NULL))
     OR (desired_intent_kind IS NOT NULL AND (requested_intent_id IS NULL OR intent_payload IS NULL
         OR jsonb_typeof(intent_payload) <> 'object' OR intent_payload_sha256 IS NULL
         OR intent_payload_sha256 !~ '^[a-f0-9]{64}$'
         OR intent_payload ->> 'kind' IS DISTINCT FROM desired_intent_kind))
     OR (desired_intent_kind = 'accept' AND (rechecked_public_number IS NOT NULL OR intent_payload ? 'publicNumber'
         OR intent_payload ->> 'entryKind' IS DISTINCT FROM
            CASE card_decision WHEN 'accepted' THEN 'finding' ELSE 'lead' END
         OR intent_payload ->> 'leadOrigin' IS DISTINCT FROM
            CASE WHEN card_decision = 'accepted' THEN NULL
                 WHEN target_item_kind = 'open_lead' THEN 'open_lead'
                 ELSE 'unverified_finding' END))
     OR (desired_intent_kind = 'recheck' AND (rechecked_public_number IS NULL
         OR rechecked_public_number !~ '^F-[1-9][0-9]{3,}$'
         OR intent_payload ->> 'publicNumber' IS DISTINCT FROM rechecked_public_number))
  THEN
    RAISE EXCEPTION 'ATLAS_REVIEW_INPUT_INVALID';
  END IF;

  SELECT * INTO current_decision
    FROM atlas_card_decisions existing
   WHERE existing.card_number = target_card_number
     AND existing.item_kind = target_item_kind
     AND existing.item_number = target_item_number
   FOR UPDATE;

  IF NOT FOUND THEN
    IF desired_intent_kind = 'recheck' AND NOT EXISTS (
      SELECT 1 FROM atlas_finding_intents accepted
       WHERE accepted.public_number = rechecked_public_number
         AND accepted.intent_kind = 'accept' AND accepted.status <> 'FAILED'
    ) THEN
      RAISE EXCEPTION 'ATLAS_FINDING_NOT_FOUND';
    END IF;
    IF desired_intent_kind IS NOT NULL THEN
      assigned_number := CASE desired_intent_kind
        WHEN 'accept' THEN 'F-' || nextval('atlas_public_number_seq')::text
        ELSE rechecked_public_number
      END;
      INSERT INTO atlas_finding_intents
        (intent_id, intent_kind, public_number, payload_json, payload_sha256, owner_reason, status, created_at)
      VALUES
        (requested_intent_id, desired_intent_kind, assigned_number, intent_payload, intent_payload_sha256, NULL,
         'PENDING', decision_time);
    END IF;
    INSERT INTO atlas_card_decisions
      (card_number, item_kind, item_number, decision, public_number, card_sha256, owner_reason, intent_id, decided_at, reviewer_role, publication_sha256)
    VALUES
      (target_card_number, target_item_kind, target_item_number::smallint, card_decision, assigned_number,
       expected_card_sha256, supplied_owner_reason,
       CASE WHEN desired_intent_kind IS NULL THEN NULL ELSE requested_intent_id END, decision_time,
       supplied_reviewer_role, supplied_publication_sha256);
  ELSIF current_decision.decision <> card_decision THEN
    RAISE EXCEPTION 'ATLAS_DECISION_CONFLICT';
  ELSIF card_decision = 'rejected' THEN
    IF current_decision.card_sha256::text <> expected_card_sha256
       OR current_decision.owner_reason IS DISTINCT FROM supplied_owner_reason THEN
      RAISE EXCEPTION 'ATLAS_DECISION_CONFLICT';
    END IF;
  ELSE
    SELECT * INTO current_intent
      FROM atlas_finding_intents stored
     WHERE stored.intent_id = current_decision.intent_id;
    IF desired_intent_kind = 'recheck' AND current_decision.public_number <> rechecked_public_number THEN
      RAISE EXCEPTION 'ATLAS_DECISION_CONFLICT';
    END IF;
    IF current_intent.status = 'FAILED' THEN
      -- A retry: a new intent under the same number, which the decision now names.
      INSERT INTO atlas_finding_intents
        (intent_id, intent_kind, public_number, payload_json, payload_sha256, owner_reason, status, created_at,
         retry_of_intent_id)
      VALUES
        (requested_intent_id, desired_intent_kind, current_decision.public_number, intent_payload,
         intent_payload_sha256, NULL, 'PENDING', decision_time, current_intent.intent_id);
      UPDATE atlas_card_decisions stored
         SET card_sha256 = expected_card_sha256,
             owner_reason = supplied_owner_reason,
             intent_id = requested_intent_id,
             reviewer_role = supplied_reviewer_role,
             publication_sha256 = supplied_publication_sha256,
             decided_at = decision_time
       WHERE stored.card_number = target_card_number
         AND stored.item_kind = target_item_kind
         AND stored.item_number = target_item_number;
    ELSIF current_decision.card_sha256::text <> expected_card_sha256
       OR current_intent.payload_sha256::text <> intent_payload_sha256
       OR current_decision.owner_reason IS DISTINCT FROM supplied_owner_reason THEN
      RAISE EXCEPTION 'ATLAS_DECISION_CONFLICT';
    END IF;
  END IF;

  RETURN QUERY
  SELECT inspected.*
    FROM inspect_atlas_cards_with_role(ARRAY[target_card_number]) inspected
   WHERE inspected.item_kind = target_item_kind
     AND inspected.item_number = target_item_number;
END
$function$;

REVOKE ALL ON FUNCTION decide_atlas_card_item_with_role(
  integer, text, integer, text, text, text, timestamptz, uuid, jsonb, text, text, text, text
) FROM PUBLIC;

-- Look up just the publication keys, using the existing unique index even after
-- adoption moves the row to another card. No page contents or card numbers.
CREATE OR REPLACE FUNCTION atlas_published_positions(digests text[])
RETURNS TABLE (card_sha256 text, finding_number smallint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
BEGIN
  IF cardinality(digests) > 100 THEN
    RAISE EXCEPTION 'ATLAS_PUBLICATION_INPUT_INVALID';
  END IF;
  RETURN QUERY SELECT p.card_sha256, p.finding_number
    FROM atlas_publications p WHERE p.card_sha256 = ANY(digests);
END;
$function$;

REVOKE ALL ON FUNCTION atlas_published_positions(text[]) FROM PUBLIC;

-- Keep 0049's signature, grants, withdrawal rules and stable publication numbers.
CREATE OR REPLACE FUNCTION publish_atlas_findings(
  target_card_number integer,
  target_card_sha256 text,
  publication_drafts jsonb,
  publish_time timestamptz,
  revive_withdrawn boolean
)
RETURNS TABLE (
  publication_number text,
  card_number integer,
  card_sha256 text,
  finding_number smallint,
  published_json jsonb,
  state text,
  atlas_number text,
  held_because jsonb,
  withdrawn_because text,
  owner_reason text,
  published_at timestamptz,
  state_changed_at timestamptz,
  card_forgotten_at timestamptz,
  texts_erased_at timestamptz,
  outcome text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = __SCHEMA__, pg_catalog, pg_temp
AS $function$
#variable_conflict use_column
DECLARE
  -- On a review the target is the snapshot inspected. Match publications on the
  -- shared digest carried outside published_json. Other calls use one digest.
  publication_digest text := coalesce(publication_drafts -> 0 ->> 'publicationDigest', target_card_sha256);
  draft jsonb;
  draft_number integer;
  draft_state text;
  draft_atlas text;
  draft_held jsonb;
  draft_shown_by jsonb;
  existing atlas_publications%ROWTYPE;
  outcomes jsonb := '{}'::jsonb;
BEGIN
  IF target_card_number IS NULL OR target_card_number < 1
     OR target_card_sha256 IS NULL OR target_card_sha256 !~ '^[a-f0-9]{64}$'
     OR publication_digest !~ '^[a-f0-9]{64}$'
     OR publication_drafts IS NULL OR jsonb_typeof(publication_drafts) <> 'array'
     OR jsonb_array_length(publication_drafts) NOT BETWEEN 1 AND 5
     OR publish_time IS NULL OR revive_withdrawn IS NULL
  THEN
    RAISE EXCEPTION 'ATLAS_PUBLICATION_INPUT_INVALID';
  END IF;
  FOR draft IN SELECT entry.draft_value FROM jsonb_array_elements(publication_drafts) AS entry(draft_value) LOOP
    IF jsonb_typeof(draft) <> 'object'
       OR coalesce(draft ->> 'findingNumber', '') !~ '^[1-5]$'
       OR jsonb_typeof(draft -> 'published') IS DISTINCT FROM 'object'
       OR coalesce(draft ->> 'state', '') NOT IN ('unreviewed', 'held', 'accepted', 'edited')
    THEN
      RAISE EXCEPTION 'ATLAS_PUBLICATION_INPUT_INVALID';
    END IF;
    draft_number := (draft ->> 'findingNumber')::integer;
    draft_state := draft ->> 'state';
    draft_atlas := draft ->> 'atlasNumber';
    draft_held := NULLIF(draft -> 'heldBecause', 'null'::jsonb);
    draft_shown_by := NULLIF(draft -> 'shownBy', 'null'::jsonb);
    IF coalesce(draft ->> 'publicationDigest', target_card_sha256) IS DISTINCT FROM publication_digest
       OR (draft ? 'publicationDigest' AND (draft -> 'reviewedDuplicate') IS DISTINCT FROM 'true'::jsonb)
       OR (revive_withdrawn AND draft ? 'reviewedDuplicate')
       OR outcomes ? draft_number::text
       OR (draft_state IN ('accepted', 'edited')) <> (draft_atlas IS NOT NULL)
       OR (draft_atlas IS NOT NULL AND draft_atlas !~ '^F-[1-9][0-9]{3,}$')
       OR (draft_state = 'held') <> (draft_held IS NOT NULL)
       OR (draft ? 'reviewedDuplicate' AND NOT (
             draft -> 'reviewedDuplicate' = 'true'::jsonb
             AND draft_state IN ('accepted', 'edited')
             AND draft_shown_by IS NOT DISTINCT FROM '"owner_action"'::jsonb))
       OR (draft_shown_by IS NOT NULL AND NOT (
             (draft_shown_by = '"automatic_showing"'::jsonb AND draft_state = 'unreviewed')
             OR (draft_shown_by = '"owner_action"'::jsonb AND draft_state IN ('unreviewed', 'accepted', 'edited'))))
    THEN
      RAISE EXCEPTION 'ATLAS_PUBLICATION_INPUT_INVALID';
    END IF;

    SELECT * INTO existing
      FROM atlas_publications stored
     WHERE stored.card_sha256 = publication_digest
       AND stored.finding_number = draft_number
     FOR UPDATE;
    IF NOT FOUND THEN
      INSERT INTO atlas_publications
        (publication_number, card_number, card_sha256, finding_number, published_json, state, atlas_number,
         held_because, published_at, state_changed_at, shown_by, owner_decision, owner_decided_at)
      VALUES
        ('P-' || nextval('atlas_publication_number_seq')::text, target_card_number, publication_digest,
         draft_number::smallint, draft -> 'published', draft_state, draft_atlas, draft_held, publish_time, publish_time,
         draft_shown_by #>> '{}',
         CASE WHEN draft_shown_by = '"owner_action"'::jsonb THEN 'published' END,
         CASE WHEN draft_shown_by = '"owner_action"'::jsonb THEN publish_time END)
      ON CONFLICT (card_sha256, finding_number) WHERE card_sha256 IS NOT NULL DO NOTHING;
      IF FOUND THEN
        outcomes := outcomes || jsonb_build_object(draft_number::text, 'published');
        CONTINUE;
      END IF;
      -- A concurrent writer won the unique key. Lock its committed row and apply
      -- the same adoption and revival rules as for a row visible at entry.
      SELECT * INTO STRICT existing FROM atlas_publications stored
       WHERE stored.card_sha256 = publication_digest AND stored.finding_number = draft_number
       FOR UPDATE;
    END IF;
    IF draft -> 'reviewedDuplicate' = 'true'::jsonb
          AND existing.card_number <> target_card_number
          AND existing.state IN ('unreviewed', 'held')
          AND existing.texts_erased_at IS NULL AND existing.card_forgotten_at IS NULL
          AND EXISTS (
            SELECT 1 FROM atlas_card_decisions decision
             WHERE decision.card_number = target_card_number
               -- 0049 callers pass only the content digest, including during cutover and rollback.
               -- Later occurrences change the inspection, never the signed content.
               AND CASE WHEN decision.publication_sha256 IS NOT NULL
                        THEN decision.publication_sha256 = publication_digest
                        ELSE NOT (draft ? 'publicationDigest') OR decision.card_sha256 = target_card_sha256 END
               AND decision.item_kind = 'finding' AND decision.item_number = draft_number
               AND decision.public_number = draft_atlas
               AND decision.decision IN ('accepted', 'accepted_as_lead', 'rechecked')
          ) THEN
      -- Exact digest and finding position are the same; only the reviewed card owns this decision.
      -- Keep P number, publication time, participation and explicit keeps; never revive a rejected,
      -- withdrawn, forgotten or erased item, nor overwrite a previously reviewed publication.
      UPDATE atlas_publications stored
         SET card_number = target_card_number,
             state = draft_state,
             atlas_number = draft_atlas,
             held_because = NULL,
             published_json = draft -> 'published',
             shown_by = 'owner_action',
             shown_test_verdict = NULL,
             owner_decision = 'published',
             owner_decided_at = publish_time,
             state_changed_at = greatest(publish_time, stored.state_changed_at)
       WHERE stored.publication_number = existing.publication_number;
      outcomes := outcomes || jsonb_build_object(draft_number::text, 'reviewed_duplicate');
    ELSIF revive_withdrawn AND existing.state = 'withdrawn'
          AND existing.withdrawn_because IN ('card_set_aside', 'owner_unpublished', 'card_replaced')
          AND existing.texts_erased_at IS NULL AND existing.card_forgotten_at IS NULL THEN
      UPDATE atlas_publications stored
         SET published_json = draft -> 'published',
             state = draft_state,
             atlas_number = draft_atlas,
             held_because = draft_held,
             withdrawn_because = NULL,
             owner_reason = NULL,
             card_number = target_card_number,
             shown_by = CASE WHEN draft_state = 'held' THEN NULL ELSE coalesce(draft_shown_by #>> '{}', stored.shown_by) END,
             shown_test_verdict = CASE WHEN draft_state = 'held' OR draft_shown_by IS NOT NULL THEN NULL
                                       ELSE stored.shown_test_verdict END,
             owner_decision = CASE WHEN draft_shown_by = '"owner_action"'::jsonb THEN 'published'
                                   ELSE stored.owner_decision END,
             owner_decided_at = CASE WHEN draft_shown_by = '"owner_action"'::jsonb THEN publish_time
                                     ELSE stored.owner_decided_at END,
             state_changed_at = greatest(publish_time, stored.state_changed_at)
       WHERE stored.publication_number = existing.publication_number;
      outcomes := outcomes || jsonb_build_object(draft_number::text, 'revived');
    ELSE
      outcomes := outcomes || jsonb_build_object(draft_number::text, 'existing');
    END IF;
  END LOOP;

  RETURN QUERY
  SELECT stored.publication_number, stored.card_number, stored.card_sha256, stored.finding_number,
         stored.published_json, stored.state, stored.atlas_number, stored.held_because, stored.withdrawn_because,
         stored.owner_reason, stored.published_at, stored.state_changed_at, stored.card_forgotten_at,
         stored.texts_erased_at, outcomes ->> stored.finding_number::text
    FROM atlas_publications stored
   WHERE stored.card_sha256 = publication_digest
     AND outcomes ? stored.finding_number::text
   ORDER BY stored.finding_number;
END
$function$;

REVOKE ALL ON FUNCTION publish_atlas_findings(integer, text, jsonb, timestamptz, boolean) FROM PUBLIC;
