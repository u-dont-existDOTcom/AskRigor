SET search_path TO __SCHEMA__, public;

-- Keep the append contract and 0057 lock wait. A pending step may retain the exact empty marker.
CREATE OR REPLACE FUNCTION append_research_record(p_key text,p_default boolean,p_call_id text,p_time timestamptz,
  p_route text,p_app text,p_tool text,p_outcome text,p_args text,p_result text,p_grouping jsonb,p_cut boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp SET lock_timeout TO '200ms' AS $body$
DECLARE digest bytea;
  issued text[];
  verified text[];
  target text := p_grouping->>'targetDigest';
  plain text := p_grouping->>'registration';
  hint text := p_grouping->>'conversationDigest';
  bound_id bigint;
  ambiguous boolean := false;
  reply_state text := p_grouping->>'replyState';
  previous record;
BEGIN
  IF __SCHEMA__.research_record_writable(p_key,p_default,p_time) IS DISTINCT FROM true THEN
    PERFORM __SCHEMA__.note_research_record_failure(p_key,p_default,p_time,p_call_id,true);
    RETURN false;
  END IF;
  SELECT id,outcome,disconnected,result_hash INTO previous FROM __SCHEMA__.research_record_steps
    WHERE account_key = p_key::char(64) AND call_id = p_call_id;
  IF previous.id IS NOT NULL THEN
    IF reply_state = 'disconnected' OR previous.outcome <> 'interrupted' THEN
      -- A late close must never erase a finished tool's result, including one already saving when the socket closed.
      IF reply_state IS NOT NULL AND NOT previous.disconnected THEN
        UPDATE __SCHEMA__.research_record_steps SET disconnected = true WHERE id = previous.id;
      END IF;
      RETURN true;
    END IF;
  ELSIF reply_state = 'completed_after_disconnect' THEN
    -- A group or step may have been erased while the handler was finishing.
    RETURN false;
  END IF;
  SELECT ARRAY(SELECT DISTINCT value FROM jsonb_array_elements_text(coalesce(p_grouping->'receipts','[]'))
    UNION SELECT p_grouping->>'receipt' WHERE p_grouping->>'receipt' IS NOT NULL) INTO issued;
  SELECT ARRAY(SELECT DISTINCT value FROM jsonb_array_elements_text(coalesce(p_grouping->'verifiedReceipts','[]'))) INTO verified;
  IF EXISTS (SELECT FROM unnest(issued || verified) AS r(digest) WHERE r.digest IS NULL OR r.digest !~ '^[a-f0-9]{64}$')
    THEN RAISE EXCEPTION 'INVALID_RESEARCH_RECORD_RECEIPT_DIGEST'; END IF;
  -- The account is still locked. No guess from question prose or the most recent account call.
  IF target IS NOT NULL AND plain = ANY(issued) THEN
    SELECT EXISTS (SELECT FROM __SCHEMA__.research_record_steps WHERE account_key = p_key::char(64)
      AND target_digest = target AND registration IS NOT NULL AND registration = ANY(receipts)) INTO ambiguous;
    IF ambiguous THEN
      -- Deleting one of two registrations later does not make this target proof of the surviving run.
      UPDATE __SCHEMA__.research_record_steps SET target_ambiguous = true WHERE account_key = p_key::char(64)
        AND target_digest = target AND registration IS NOT NULL AND registration = ANY(receipts) AND NOT target_ambiguous;
    END IF;
  ELSIF target IS NOT NULL AND plain IS NULL THEN
    SELECT id INTO bound_id FROM __SCHEMA__.research_record_steps WHERE account_key = p_key::char(64)
      AND target_digest = target AND registration IS NOT NULL AND registration = ANY(receipts) AND NOT target_ambiguous
      AND received_at <= p_time AND app = p_app AND (hint IS NULL OR conversation_digest = hint OR
        (conversation_digest IS NULL AND NOT EXISTS (
          SELECT FROM __SCHEMA__.research_record_steps h WHERE h.account_key = p_key::char(64) AND h.conversation_digest = hint
            AND h.received_at <= p_time AND h.registration IS NOT NULL AND h.registration = ANY(h.receipts))));
  END IF;
  -- Pending calls have no reply. Preserve only the content-free omission marker supplied by the writer.
  IF reply_state = 'disconnected' AND p_result <> '{"omitted":"youtube_result"}' THEN p_result := 'null'; END IF;
  digest := sha256(convert_to(p_result,'UTF8'));
  INSERT INTO __SCHEMA__.research_record_results(account_key,result_hash,result_text)
    VALUES (p_key,digest,p_result) ON CONFLICT (account_key,result_hash) DO NOTHING;
  INSERT INTO __SCHEMA__.research_record_steps(account_key,call_id,received_at,route,app,tool,outcome,disconnected,
    arguments_text,result_hash,cut,conversation_digest,registration,target_digest,target_ambiguous,target_registration_id,run_start,
    receipts,verified_receipts,question,finalized,findings_saved)
    VALUES (p_key,p_call_id,p_time,p_route,p_app,p_tool,
      CASE WHEN reply_state = 'disconnected' THEN 'interrupted' ELSE p_outcome END,
      reply_state IS NOT NULL OR coalesce(previous.disconnected,false),p_args,digest,p_cut,hint,plain,
      target,ambiguous,bound_id,coalesce((p_grouping->>'runStart')::boolean,false),
      issued,verified,left(p_grouping->>'question',160),
      coalesce((p_grouping->>'finalized')::boolean,false),coalesce((p_grouping->>'findingsSaved')::boolean,false))
    ON CONFLICT (account_key,call_id) DO UPDATE SET
      outcome = excluded.outcome, result_hash = excluded.result_hash, disconnected = excluded.disconnected,
      registration = excluded.registration, target_digest = excluded.target_digest, target_ambiguous = excluded.target_ambiguous,
      target_registration_id = excluded.target_registration_id, run_start = excluded.run_start, receipts = excluded.receipts,
      verified_receipts = excluded.verified_receipts, question = excluded.question, finalized = excluded.finalized,
      findings_saved = excluded.findings_saved;
  IF previous.result_hash IS DISTINCT FROM digest AND previous.result_hash IS NOT NULL THEN
    DELETE FROM __SCHEMA__.research_record_results r WHERE r.account_key = p_key::char(64) AND r.result_hash = previous.result_hash
      AND NOT EXISTS (SELECT FROM __SCHEMA__.research_record_steps s WHERE s.account_key = r.account_key AND s.result_hash = r.result_hash);
  END IF;
  DELETE FROM __SCHEMA__.research_record_failures WHERE account_key = p_key::char(64) AND call_id = p_call_id
    AND (reply_state IS DISTINCT FROM 'disconnected' OR NOT result_missing);
  RETURN true;
END
$body$;
