SET search_path TO __SCHEMA__, public;

-- Preserve 0055's membership rules but resolve every association by its key in
-- a window over a union of source/lookup rows. Joins between MATERIALIZED CTEs
-- can repeatedly scan the whole account when their row estimates are stale.
-- These windows sort the actual rows (including receipts) and never perform
-- an all-pairs scan or require a planner setting or a single giant hash array.
CREATE OR REPLACE FUNCTION research_record_memberships(p_key text)
RETURNS TABLE(step_id bigint, group_id text) LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp AS $body$
  WITH steps AS MATERIALIZED (
    SELECT id, received_at, app, conversation_digest, registration, target_registration_id, receipts, verified_receipts, finalized, findings_saved,
      registration IS NOT NULL AND registration = ANY(receipts) AS starts,
      encode(sha256(convert_to('call:' || call_id,'UTF8')),'hex') AS own_group
    FROM __SCHEMA__.research_record_steps
    WHERE p_key ~ '^[a-f0-9]{64}$' AND account_key = p_key::char(64)
  ), receipt_events AS (
    -- kind 0 emits a receipt; kind 1 asks who issued the registration;
    -- kind 2 asks who issued a verified receipt. NULL never matches in 0055.
    SELECT r.receipt, 0 AS kind, s.id AS step_id, s.id AS issuer,
      CASE WHEN s.starts THEN s.own_group END AS start_group, false AS findings_saved
    FROM steps s CROSS JOIN LATERAL unnest(s.receipts) r(receipt) WHERE r.receipt IS NOT NULL
    UNION ALL
    SELECT registration, 1, id, NULL::bigint, NULL::text, false FROM steps WHERE registration IS NOT NULL
    UNION ALL
    SELECT v.receipt, 2, s.id, NULL::bigint, NULL::text, s.findings_saved
    FROM steps s CROSS JOIN LATERAL unnest(s.verified_receipts) v(receipt)
    WHERE v.receipt IS NOT NULL AND (s.finalized OR s.findings_saved)
  ), receipt_matches AS MATERIALIZED (
    SELECT kind, step_id, findings_saved,
      CASE WHEN count(issuer) OVER w = 1 THEN min(issuer) OVER w END AS issuer,
      CASE WHEN count(issuer) OVER w = 1 THEN min(start_group) OVER w END AS start_group
    FROM receipt_events WINDOW w AS (PARTITION BY receipt)
  ), bound_events AS (
    SELECT id AS ref, id AS step_id, false AS lookup,
      CASE WHEN starts THEN own_group END AS start_group FROM steps
    UNION ALL
    SELECT target_registration_id, id, true, NULL::text FROM steps WHERE target_registration_id IS NOT NULL
  ), bound_matches AS (
    SELECT step_id, lookup, max(start_group) OVER (PARTITION BY ref) AS start_group FROM bound_events
  ), sequence AS (
    SELECT s.*, count(*) FILTER (WHERE starts) OVER (
      PARTITION BY conversation_digest ORDER BY received_at,id ROWS UNBOUNDED PRECEDING
    ) AS run FROM steps s
  ), conversation AS (
    SELECT s.*, max(own_group) FILTER (WHERE starts) OVER (PARTITION BY conversation_digest,run) AS registration_group
    FROM sequence s
  ), draft_inputs AS (
    SELECT id, true AS step, app, registration, starts, own_group, conversation_digest, registration_group, finalized,
      NULL::text AS explicit_group, NULL::text AS bound_group FROM conversation
    UNION ALL
    SELECT step_id, false, NULL, NULL, NULL, NULL, NULL, NULL, NULL, start_group, NULL
    FROM receipt_matches WHERE kind=1
    UNION ALL
    SELECT step_id, false, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, start_group
    FROM bound_matches WHERE lookup
  ), draft_matches AS (
    SELECT *, max(explicit_group) OVER w AS explicit_start, max(bound_group) OVER w AS bound_start
    FROM draft_inputs WINDOW w AS (PARTITION BY id)
  ), draft AS MATERIALIZED (
    SELECT id, own_group, finalized, CASE
      WHEN app = 'gemini' AND registration IS NOT NULL THEN
        encode(sha256(convert_to('gemini-run:' || registration,'UTF8')),'hex')
      WHEN starts THEN own_group
      WHEN explicit_start IS NOT NULL THEN explicit_start
      WHEN bound_start IS NOT NULL THEN bound_start
      WHEN conversation_digest IS NOT NULL THEN coalesce(registration_group,
        encode(sha256(convert_to('conversation:' || conversation_digest,'UTF8')),'hex'))
    END AS provisional
    FROM draft_matches WHERE step
  ), checked AS MATERIALIZED (
    SELECT step_id AS checker, issuer, start_group, findings_saved
    FROM receipt_matches WHERE kind=2 AND issuer IS NOT NULL
  ), final_registrations AS (
    SELECT checker, min(start_group) AS start_group FROM checked
    WHERE start_group IS NOT NULL GROUP BY checker HAVING count(DISTINCT issuer)=1
  ), final_inputs AS (
    SELECT id, true AS step, provisional, own_group, NULL::text AS start_group FROM draft WHERE finalized
    UNION ALL
    SELECT checker, false, NULL, NULL, start_group FROM final_registrations
  ), final_matches AS (
    SELECT *, max(start_group) OVER (PARTITION BY id) AS registration_group FROM final_inputs
  ), finals AS (
    SELECT id, coalesce(registration_group, provisional, own_group) AS group_id FROM final_matches WHERE step
  ), final_events AS (
    SELECT id AS related, id AS step_id, group_id FROM finals
    UNION ALL
    -- A final verifies steps elsewhere; give those issuers its group as well.
    SELECT checker, issuer, NULL::text FROM checked
    UNION ALL
    -- A saved finding verifying a final also belongs to that final's group.
    SELECT issuer, checker, NULL::text FROM checked WHERE findings_saved
  ), final_edges AS (
    SELECT step_id, max(group_id) OVER (PARTITION BY related) AS group_id FROM final_events
  ), memberships AS (
    SELECT id AS step_id, provisional AS group_id FROM draft WHERE provisional IS NOT NULL
    UNION
    SELECT step_id, group_id FROM final_edges WHERE group_id IS NOT NULL
  ), with_unassigned AS (
    SELECT step_id, group_id FROM memberships
    UNION ALL
    SELECT id, NULL::text FROM steps
  ), ranked AS (
    SELECT step_id, group_id, count(group_id) OVER (PARTITION BY step_id) AS assigned
    FROM with_unassigned
  )
  SELECT step_id, coalesce(group_id,'ungrouped') FROM ranked
    WHERE group_id IS NOT NULL OR assigned=0
$body$;

-- Read selection is metadata-only. Resolve the group filter over a keyed
-- event stream as above: the planner need not choose a hash/anti-join on
-- stale row estimates, and no correlated membership scan is required.
-- The result FK guarantees one result per stored step; it need not be
-- checked while choosing IDs. Materialize the chosen page before parameterized
-- primary-key text lookups. CASE does not evaluate either text subplan for IDs.
CREATE OR REPLACE FUNCTION read_research_record_steps(p_key text,p_group text,p_from timestamptz,p_to timestamptz,
  p_after timestamptz,p_after_id bigint,p_limit integer,p_offset integer,
  p_ids bigint[] DEFAULT NULL,p_ids_only boolean DEFAULT false)
RETURNS TABLE(id text,"receivedAt" text,route text,app text,tool text,outcome text,arguments_text text,result_text text,cut boolean,"registrationDivider" boolean,disconnected boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
  WITH candidate_rows AS (
    SELECT s.id,s.received_at,s.route,s.app,s.tool,s.outcome,s.cut,s.disconnected,s.result_hash,
      (s.run_start OR (s.registration IS NOT NULL AND s.registration = ANY(s.receipts))) AS divider
    FROM __SCHEMA__.research_record_steps s
    WHERE p_ids IS NULL AND p_key ~ '^[a-f0-9]{64}$' AND s.account_key = p_key::char(64)
    UNION ALL
    -- The export re-reads five chosen IDs at a time. In a generic plan,
    -- an OR with the nullable ID array can otherwise scan the entire account
    -- for every batch. Deduplicate (as ANY does), then use the globally unique
    -- step ID for each metadata lookup; the account test is still mandatory.
    SELECT selected.*
    FROM (SELECT DISTINCT requested.id FROM unnest(p_ids) requested(id)) ids
    CROSS JOIN LATERAL (
      SELECT s.id,s.received_at,s.route,s.app,s.tool,s.outcome,s.cut,s.disconnected,s.result_hash,
        (s.run_start OR (s.registration IS NOT NULL AND s.registration = ANY(s.receipts))) AS divider
      FROM __SCHEMA__.research_record_steps s
      WHERE s.id = ids.id AND s.account_key::text = p_key
      LIMIT 1
    ) selected
    WHERE p_ids IS NOT NULL AND p_key ~ '^[a-f0-9]{64}$'
  ), candidates AS (
    SELECT * FROM candidate_rows s
    WHERE (p_from IS NULL OR s.received_at >= p_from) AND (p_to IS NULL OR s.received_at < p_to)
      AND (p_after IS NULL OR (s.received_at,s.id) > (p_after,p_after_id))
  ), selection_events AS (
    SELECT c.*, true AS step,
      (p_group = 'all' OR (p_group = 'ungrouped-timeline' AND c.divider)) AS included
    FROM candidates c
    UNION ALL
    SELECT m.step_id,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,false,true
    FROM __SCHEMA__.research_record_memberships(p_key) m
    WHERE p_group <> 'all' AND m.group_id = CASE WHEN p_group = 'ungrouped-timeline' THEN 'ungrouped' ELSE p_group END
  ), selection AS (
    SELECT e.*, bool_or(included) OVER (PARTITION BY id) AS keep FROM selection_events e
  ), chosen AS MATERIALIZED (
    SELECT id,received_at,route,app,tool,outcome,cut,disconnected,result_hash,divider
    FROM selection WHERE step AND keep
    ORDER BY received_at,id LIMIT p_limit OFFSET p_offset
  )
  SELECT c.id::text,to_char(c.received_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    c.route,c.app,c.tool,c.outcome,
    CASE WHEN NOT p_ids_only THEN (SELECT a.arguments_text FROM __SCHEMA__.research_record_steps a WHERE a.id = c.id) END,
    CASE WHEN NOT p_ids_only THEN (SELECT r.result_text FROM __SCHEMA__.research_record_results r
      WHERE r.account_key = p_key::char(64) AND r.result_hash = c.result_hash) END,
    c.cut,c.divider,c.disconnected
  FROM chosen c ORDER BY c.received_at,c.id
$body$;

-- The original per-step UUID erasure can pick the account/time index when
-- statistics still describe a tiny log, repeatedly scanning every account row.
-- Keep the unique index (used by writers) and add a narrow exact-pair lookup
-- which cannot compete with the bpchar account-only lookup on this predicate.
CREATE INDEX IF NOT EXISTS research_full_call_log_exact_erasure
  ON research_full_call_log ((account_key::text), call_id) WHERE call_id IS NOT NULL;

CREATE OR REPLACE FUNCTION erase_research_step_diagnostic() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
DECLARE event_id uuid;
  legacy_id text;
BEGIN
  IF OLD.call_id LIKE 'log:%' THEN
    legacy_id := substr(OLD.call_id,5);
    IF legacy_id ~ '^[1-9][0-9]{0,18}$' AND pg_input_is_valid(legacy_id,'bigint') THEN
      DELETE FROM __SCHEMA__.research_full_call_log
        WHERE account_key = OLD.account_key AND id = legacy_id::bigint AND call_id = lpad(to_hex(legacy_id::bigint),32,'0')::uuid;
    END IF;
  ELSIF OLD.call_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    event_id := OLD.call_id::uuid;
    -- Cast both bpchar keys to text (the same equality, ignoring trailing padding).
    -- This uses the exact expression index rather than the account/time index
    -- which stale statistics can otherwise choose for every deleted step.
    DELETE FROM __SCHEMA__.research_full_call_log
      WHERE account_key::text = OLD.account_key::text AND call_id = event_id;
    -- A full-log save can still be waiting for consent or the account lock. Its original time limits
    -- eligibility even if a reader pauses and re-enables logging after erasing this research. A NULL choice
    -- could be enabled by an in-flight writer's developer list, even if the list has changed since.
    IF OLD.received_at > clock_timestamp() - interval '720 hours'
        AND EXISTS (SELECT FROM __SCHEMA__.research_use_accounts a WHERE a.account_key = OLD.account_key
          AND a.status = 'ACTIVE' AND a.keep_full_call_log IS DISTINCT FROM false
          AND (a.full_call_log_changed_at IS NULL OR OLD.received_at >= a.full_call_log_changed_at)) THEN
      INSERT INTO __SCHEMA__.research_full_call_log_erasures(account_key,call_id,expires_at)
        VALUES (OLD.account_key,event_id,OLD.received_at + interval '720 hours') ON CONFLICT DO NOTHING;
    END IF;
  END IF;
  RETURN NULL;
END
$body$;
CREATE OR REPLACE FUNCTION delete_research_record(p_key text,p_group text,p_expected jsonb DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
DECLARE current_groups jsonb;
  expected_groups jsonb;
BEGIN
  IF p_key IS NULL OR p_key !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
  PERFORM FROM __SCHEMA__.research_use_accounts WHERE account_key = p_key::char(64) FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_expected IS NOT NULL THEN
    IF jsonb_typeof(p_expected) <> 'array' THEN RETURN false; END IF;
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', g->'id', 'stepCount', g->'stepCount') ORDER BY g->>'id'), '[]')
      INTO current_groups FROM jsonb_array_elements(__SCHEMA__.list_research_record(p_key)->'groups') AS g
      WHERE p_group = 'all' OR g->>'id' = p_group;
    SELECT coalesce(jsonb_agg(g ORDER BY g->>'id'), '[]') INTO expected_groups FROM jsonb_array_elements(p_expected) AS g;
    IF current_groups <> expected_groups OR (p_group <> 'all' AND current_groups = '[]') THEN RETURN false; END IF;
  END IF;
  IF p_group = 'all' THEN
    -- Retain the setting; a call already in flight cannot repopulate the cleared history.
    UPDATE __SCHEMA__.research_use_accounts SET research_record_changed_at = clock_timestamp(),
      research_record_notice_reset_at = clock_timestamp() WHERE account_key = p_key::char(64);
    DELETE FROM __SCHEMA__.research_record_steps WHERE account_key = p_key::char(64);
    DELETE FROM __SCHEMA__.research_record_failures WHERE account_key = p_key::char(64);
    -- There are no remaining steps for this account, so no per-result lookup is needed.
    DELETE FROM __SCHEMA__.research_record_results WHERE account_key = p_key::char(64);
  ELSIF p_group = 'ungrouped' OR p_group ~ '^[a-f0-9]{64}$' THEN
    WITH belonging AS MATERIALIZED (SELECT * FROM __SCHEMA__.research_record_memberships(p_key))
    DELETE FROM __SCHEMA__.research_record_steps s WHERE s.account_key = p_key::char(64) AND s.id IN (
      SELECT step_id FROM belonging GROUP BY step_id HAVING bool_and(group_id = p_group)
    );
    -- Compute the complete orphan set once, including any older orphan, not
    -- just the hashes returned by DELETE. A surviving step in any group keeps
    -- its result. The account key is already locked above.
    DELETE FROM __SCHEMA__.research_record_results r
      WHERE account_key = p_key::char(64)
        AND result_hash = ANY(ARRAY(
          SELECT result_hash FROM __SCHEMA__.research_record_results WHERE account_key = p_key::char(64)
          EXCEPT
          SELECT result_hash FROM __SCHEMA__.research_record_steps WHERE account_key = p_key::char(64)
        ));
  ELSE RETURN false;
  END IF;
  RETURN true;
END
$body$;
