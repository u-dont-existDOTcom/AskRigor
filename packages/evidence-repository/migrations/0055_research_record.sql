SET search_path TO __SCHEMA__, public;

ALTER TABLE research_use_accounts
  ADD COLUMN IF NOT EXISTS keep_research_record boolean,
  ADD COLUMN IF NOT EXISTS research_record_dev_account boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS research_record_changed_at timestamptz,
  ADD COLUMN IF NOT EXISTS research_record_notice_reset_at timestamptz;

-- Migrator-only checkpoint; the applied-migrations ledger is written after the last page.
CREATE TABLE IF NOT EXISTS research_record_import_progress (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  migration_sha256 char(64) NOT NULL CHECK (migration_sha256 ~ '^[0-9a-f]{64}$'),
  dev_list_sha256 char(64) NOT NULL CHECK (dev_list_sha256 ~ '^[0-9a-f]{64}$'),
  upper_id bigint NOT NULL,
  last_received_at timestamptz NOT NULL DEFAULT '-infinity',
  last_id bigint NOT NULL DEFAULT 0
);
REVOKE ALL ON TABLE research_record_import_progress FROM PUBLIC;

-- Ordinary WAL-logged tables, included in logical backups. PostgreSQL's extended
-- storage compresses large text values and moves them to TOAST as needed.
CREATE TABLE IF NOT EXISTS research_record_results (
  account_key char(64) NOT NULL REFERENCES research_use_accounts ON DELETE CASCADE,
  result_hash bytea NOT NULL CHECK (octet_length(result_hash) = 32),
  result_text text COMPRESSION pglz NOT NULL,
  PRIMARY KEY (account_key, result_hash)
);
CREATE TABLE IF NOT EXISTS research_record_steps (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_key char(64) NOT NULL REFERENCES research_use_accounts ON DELETE CASCADE,
  call_id text NOT NULL CHECK (length(call_id) BETWEEN 1 AND 128),
  received_at timestamptz NOT NULL,
  route text NOT NULL CHECK (route IN ('/mcp', '/mcp/claude', '/mcp/gemini')),
  app text NOT NULL CHECK (app IN ('chatgpt','claude','gemini','other','unknown')),
  tool text NOT NULL CHECK (tool ~ '^[a-z][a-z0-9_]{0,63}$'),
  outcome text NOT NULL CHECK (outcome IN ('answered','refused','failed','interrupted')),
  disconnected boolean NOT NULL DEFAULT false CHECK (outcome <> 'interrupted' OR disconnected),
  arguments_text text COMPRESSION pglz NOT NULL,
  result_hash bytea NOT NULL,
  cut boolean NOT NULL DEFAULT false,
  conversation_digest text CHECK (conversation_digest ~ '^[a-f0-9]{64}$'),
  registration text CHECK (registration ~ '^[a-f0-9]{64}$'),
  target_digest text CHECK (target_digest ~ '^[a-f0-9]{12}$'),
  target_ambiguous boolean NOT NULL DEFAULT false,
  target_registration_id bigint REFERENCES research_record_steps(id) ON DELETE SET NULL,
  run_start boolean NOT NULL DEFAULT false,
  receipts text[] NOT NULL,
  verified_receipts text[] NOT NULL,
  question text,
  finalized boolean NOT NULL,
  findings_saved boolean NOT NULL,
  UNIQUE (account_key, call_id),
  FOREIGN KEY (account_key, result_hash) REFERENCES research_record_results
);
CREATE INDEX IF NOT EXISTS research_record_steps_account_time ON research_record_steps(account_key,received_at,id);
CREATE INDEX IF NOT EXISTS research_record_steps_result ON research_record_steps(account_key,result_hash);
CREATE INDEX IF NOT EXISTS research_record_registration_target ON research_record_steps(account_key,target_digest)
  WHERE target_digest IS NOT NULL AND registration IS NOT NULL AND registration = ANY(receipts);
CREATE INDEX IF NOT EXISTS research_record_registration_hint ON research_record_steps(account_key,conversation_digest)
  WHERE conversation_digest IS NOT NULL AND registration IS NOT NULL AND registration = ANY(receipts);
CREATE INDEX IF NOT EXISTS research_record_target_registration ON research_record_steps(target_registration_id)
  WHERE target_registration_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS research_record_failures (
  account_key char(64) NOT NULL REFERENCES research_use_accounts ON DELETE CASCADE,
  day date NOT NULL,
  result_missing boolean NOT NULL DEFAULT false,
  call_id text NOT NULL CHECK (length(call_id) BETWEEN 1 AND 128),
  PRIMARY KEY (account_key, call_id)
);

-- The diagnostic log and durable record share only the exact, server-issued call ID. Older W33 rows
-- are stamped during import with their integer ID encoded in the reserved, zero-high-bits UUID range.
-- An UNLOGGED identity sequence can reset after a crash: never delete by the old integer alone.
ALTER TABLE research_full_call_log ADD COLUMN IF NOT EXISTS call_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS research_full_call_log_call_id ON research_full_call_log(account_key,call_id)
  WHERE call_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS research_full_call_log_erasures (
  account_key char(64) NOT NULL REFERENCES research_use_accounts ON DELETE CASCADE,
  call_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (account_key,call_id)
);
CREATE INDEX IF NOT EXISTS research_full_call_log_erasures_expiry ON research_full_call_log_erasures(expires_at);

CREATE OR REPLACE FUNCTION append_research_full_call_log(
  p_key text, p_default boolean, p_time timestamptz, p_ms integer, p_route text, p_app text,
  p_tool text, p_outcome text, p_code text, p_sign_in jsonb, p_payload text, p_cap integer, p_call_id uuid
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
DECLARE
  eligible boolean;
  daily_limit integer := LEAST(p_cap, 5000);
  day_start timestamptz := date_trunc('day', p_time AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
BEGIN
  IF p_key IS NULL OR p_key !~ '^[0-9a-f]{64}$' OR p_cap IS NULL OR p_cap < 1 THEN RETURN false; END IF;
  SELECT status = 'ACTIVE' AND coalesce(keep_full_call_log, p_default) AND
    (full_call_log_changed_at IS NULL OR p_time >= full_call_log_changed_at)
  INTO eligible FROM __SCHEMA__.research_use_accounts WHERE account_key = p_key::char(64) FOR UPDATE;
  IF p_call_id IS NOT NULL AND (left(p_call_id::text,18) = '00000000-0000-0000' OR EXISTS (
      SELECT FROM __SCHEMA__.research_full_call_log_erasures WHERE account_key = p_key::char(64) AND call_id = p_call_id)) THEN
    RETURN false;
  END IF;
  IF eligible IS DISTINCT FROM true OR p_time <= clock_timestamp() - interval '720 hours' OR
    (SELECT count(*) FROM __SCHEMA__.research_full_call_log
      WHERE account_key = p_key::char(64) AND received_at >= day_start
        AND received_at < day_start + interval '24 hours') >= daily_limit THEN
    RETURN false;
  END IF;
  INSERT INTO __SCHEMA__.research_full_call_log
    (account_key, call_id, received_at, duration_ms, route, app, tool, outcome, error_code, sign_in, payload, daily_cap)
    VALUES (p_key, p_call_id, p_time, p_ms, p_route, p_app, p_tool, p_outcome, p_code, p_sign_in, p_payload, daily_limit)
    ON CONFLICT (account_key,call_id) WHERE call_id IS NOT NULL DO NOTHING;
  RETURN FOUND;
END
$body$;

-- Preserve the W33 writer's existing signature, consent check and cap for calls without a shared UUID.
CREATE OR REPLACE FUNCTION append_research_full_call_log(
  p_key text, p_default boolean, p_time timestamptz, p_ms integer, p_route text, p_app text,
  p_tool text, p_outcome text, p_code text, p_sign_in jsonb, p_payload text, p_cap integer
) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
  SELECT __SCHEMA__.append_research_full_call_log(p_key,p_default,p_time,p_ms,p_route,p_app,p_tool,p_outcome,
    p_code,p_sign_in,p_payload,p_cap,NULL::uuid)
$body$;

CREATE OR REPLACE FUNCTION expire_research_full_call_log() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
DECLARE removed integer;
BEGIN
  DELETE FROM __SCHEMA__.research_full_call_log WHERE received_at <= clock_timestamp() - interval '719 hours';
  GET DIAGNOSTICS removed = ROW_COUNT;
  DELETE FROM __SCHEMA__.research_full_call_log_erasures WHERE expires_at <= clock_timestamp();
  RETURN removed;
END
$body$;

-- Fires only for steps actually erased: a step shared by two researches is never removed by deleting one.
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
    DELETE FROM __SCHEMA__.research_full_call_log WHERE account_key = OLD.account_key AND call_id = event_id;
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
DROP TRIGGER IF EXISTS research_record_erase_diagnostic ON research_record_steps;
CREATE TRIGGER research_record_erase_diagnostic AFTER DELETE ON research_record_steps
FOR EACH ROW EXECUTE FUNCTION erase_research_step_diagnostic();

CREATE OR REPLACE FUNCTION purge_research_record_on_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
DECLARE delete_confirmation text := current_setting('askrigor.confirm_research_record_deletion', true);
  was_on boolean;
  is_on boolean;
  changed timestamptz := clock_timestamp();
BEGIN
  IF OLD.status = 'ACTIVE' AND NEW.status <> 'ACTIVE' THEN
    -- The MCP revoke path supplies the current server allowlist decision inside this transaction.
    -- Other status updates use the membership saved by migration or a trusted record writer.
    NEW.research_record_dev_account := coalesce(
      nullif(current_setting('askrigor.record_developer_on_revoke', true), '')::boolean,
      NEW.research_record_dev_account);
    IF NOT NEW.research_record_dev_account THEN
      IF delete_confirmation = 'off' AND (
          OLD.keep_research_record IS TRUE OR
          EXISTS (SELECT FROM __SCHEMA__.research_record_steps WHERE account_key = NEW.account_key) OR
          EXISTS (SELECT FROM __SCHEMA__.research_record_failures WHERE account_key = NEW.account_key)) THEN
        RAISE EXCEPTION 'RESEARCH_RECORD_DELETE_CONFIRMATION_REQUIRED';
      END IF;
      IF NEW.keep_research_record IS TRUE THEN NEW.keep_research_record := NULL; END IF;
      -- Direct status changes and older callers revoke access without authority to erase this record.
      IF delete_confirmation = 'on' THEN
        DELETE FROM __SCHEMA__.research_record_steps WHERE account_key = NEW.account_key;
        DELETE FROM __SCHEMA__.research_record_results WHERE account_key = NEW.account_key;
        DELETE FROM __SCHEMA__.research_record_failures WHERE account_key = NEW.account_key;
      END IF;
    END IF;
  END IF;
  -- The preference writer supplies the current allowlist, even on a developer's first Atlas visit.
  was_on := OLD.status = 'ACTIVE' AND coalesce(OLD.keep_research_record, NEW.research_record_dev_account);
  is_on := NEW.status = 'ACTIVE' AND coalesce(NEW.keep_research_record, NEW.research_record_dev_account);
  IF was_on <> is_on THEN NEW.research_record_changed_at := changed; END IF;
  IF (was_on AND NOT is_on) OR (OLD.status = 'ACTIVE' AND NEW.status <> 'ACTIVE') THEN
    NEW.research_record_notice_reset_at := changed;
  END IF;
  RETURN NEW;
END
$body$;
DROP TRIGGER IF EXISTS research_record_changed ON research_use_accounts;
CREATE TRIGGER research_record_changed BEFORE UPDATE OF keep_research_record, status ON research_use_accounts
FOR EACH ROW EXECUTE FUNCTION purge_research_record_on_change();

CREATE OR REPLACE FUNCTION set_research_record_preference(p_key text,p_enabled boolean,p_default boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
BEGIN
  IF p_enabled IS NULL THEN RETURN false; END IF;
  UPDATE __SCHEMA__.research_use_accounts SET keep_research_record = p_enabled,
    research_record_dev_account = coalesce(p_default, research_record_dev_account)
    WHERE p_key ~ '^[a-f0-9]{64}$' AND account_key = p_key::char(64) AND status = 'ACTIVE';
  RETURN FOUND;
END
$body$;

-- Every append and failure count serializes with consent, revoke, and deletion.
CREATE OR REPLACE FUNCTION research_record_writable(p_key text, p_default boolean, p_time timestamptz)
RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path TO pg_catalog, pg_temp AS $body$
DECLARE eligible boolean;
  remembered_dev boolean;
BEGIN
  SELECT status = 'ACTIVE' AND coalesce(keep_research_record, p_default) AND
      (research_record_changed_at IS NULL OR p_time >= research_record_changed_at), research_record_dev_account
    INTO eligible, remembered_dev FROM __SCHEMA__.research_use_accounts
    WHERE p_key ~ '^[a-f0-9]{64}$' AND account_key = p_key::char(64) FOR UPDATE;
  IF NOT FOUND OR p_default IS NULL THEN RETURN false; END IF;
  IF remembered_dev IS DISTINCT FROM p_default THEN
    UPDATE __SCHEMA__.research_use_accounts SET research_record_dev_account = p_default WHERE account_key = p_key::char(64);
  END IF;
  RETURN eligible;
END
$body$;

CREATE OR REPLACE FUNCTION append_research_record(p_key text,p_default boolean,p_call_id text,p_time timestamptz,
  p_route text,p_app text,p_tool text,p_outcome text,p_args text,p_result text,p_grouping jsonb,p_cut boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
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
  IF reply_state = 'disconnected' THEN p_result := 'null'; END IF;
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

CREATE OR REPLACE FUNCTION note_research_record_failure(p_key text,p_default boolean,p_time timestamptz,
  p_call_id text,p_declined boolean DEFAULT false,p_result_only boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
DECLARE keep_notice boolean;
BEGIN
  IF p_declined THEN
    -- A call spanning an opt-in can leave its day and event ID, never its pre-consent content.
    -- Even a late retry must respect a pause, revocation or erasure since that call began.
    SELECT status = 'ACTIVE' AND coalesce(keep_research_record,p_default) AND
        (research_record_notice_reset_at IS NULL OR p_time >= research_record_notice_reset_at)
      INTO keep_notice FROM __SCHEMA__.research_use_accounts
      WHERE p_key ~ '^[a-f0-9]{64}$' AND account_key = p_key::char(64) FOR UPDATE;
  ELSE
    -- A failed lookup or timeout provides no proof the record was on.
    keep_notice := __SCHEMA__.research_record_writable(p_key,p_default,p_time);
  END IF;
  IF keep_notice IS TRUE AND NOT EXISTS (
      SELECT FROM __SCHEMA__.research_record_steps WHERE account_key = p_key::char(64) AND call_id = p_call_id
        AND (NOT p_result_only OR outcome <> 'interrupted')) THEN
    INSERT INTO __SCHEMA__.research_record_failures AS f(account_key,day,call_id,result_missing)
      VALUES(p_key,(p_time AT TIME ZONE 'UTC')::date,p_call_id,p_result_only) ON CONFLICT (account_key,call_id) DO UPDATE
      SET result_missing = f.result_missing OR excluded.result_missing;
  END IF;
END
$body$;

-- Compute membership from metadata only, so late writes can supply a missing
-- receipt without mutating content. A receipt with multiple issuers is ambiguous.
-- The same paper read may legitimately be verified by two different researches.
CREATE OR REPLACE FUNCTION research_record_memberships(p_key text)
RETURNS TABLE(step_id bigint, group_id text) LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp AS $body$
  WITH steps AS MATERIALIZED (
    SELECT id, received_at, app, conversation_digest, registration, target_registration_id, receipts, verified_receipts, finalized, findings_saved,
      registration IS NOT NULL AND registration = ANY(receipts) AS starts,
      encode(sha256(convert_to('call:' || call_id,'UTF8')),'hex') AS own_group
    FROM __SCHEMA__.research_record_steps
    WHERE p_key ~ '^[a-f0-9]{64}$' AND account_key = p_key::char(64)
  ), issuers AS (
    SELECT receipt, min(id) AS issuer FROM steps CROSS JOIN LATERAL unnest(receipts) AS r(receipt)
    GROUP BY receipt HAVING count(*) = 1
  ), sequence AS (
    SELECT s.*, count(*) FILTER (WHERE starts) OVER (
      PARTITION BY conversation_digest ORDER BY received_at,id ROWS UNBOUNDED PRECEDING
    ) AS run FROM steps s
  ), conversation AS (
    SELECT s.*, max(own_group) FILTER (WHERE starts) OVER (PARTITION BY conversation_digest,run) AS registration_group
    FROM sequence s
  ), draft AS (
    SELECT s.*, CASE
      WHEN s.app = 'gemini' AND s.registration IS NOT NULL THEN
        encode(sha256(convert_to('gemini-run:' || s.registration,'UTF8')),'hex')
      WHEN s.starts THEN s.own_group
      WHEN explicit.starts THEN explicit.own_group
      WHEN bound.starts THEN bound.own_group
      WHEN s.conversation_digest IS NOT NULL THEN coalesce(s.registration_group,
        encode(sha256(convert_to('conversation:' || s.conversation_digest,'UTF8')),'hex'))
    END AS provisional
    FROM conversation s LEFT JOIN issuers i ON i.receipt = s.registration
    LEFT JOIN steps explicit ON explicit.id = i.issuer
    LEFT JOIN steps bound ON bound.id = s.target_registration_id
  ), checked AS (
    SELECT s.id AS checker, i.issuer
    FROM steps s CROSS JOIN LATERAL unnest(s.verified_receipts) AS v(receipt)
    JOIN issuers i ON i.receipt = v.receipt
  ), finals AS (
    SELECT d.id, coalesce(
      CASE WHEN count(DISTINCT reg.id) = 1 THEN min(reg.own_group) END,
      d.provisional, d.own_group
    ) AS group_id
    FROM draft d LEFT JOIN checked c ON c.checker = d.id
    LEFT JOIN steps reg ON reg.id = c.issuer AND reg.starts
    WHERE d.finalized GROUP BY d.id,d.provisional,d.own_group
  ), memberships AS (
    -- Verifying a step elsewhere adds a membership. Keep the research in which it was done.
    SELECT id AS step_id, provisional AS group_id FROM draft WHERE provisional IS NOT NULL
    UNION
    SELECT id, group_id FROM finals
    UNION
    SELECT c.issuer, f.group_id FROM finals f JOIN checked c ON c.checker = f.id
    UNION
    SELECT c.checker, f.group_id FROM checked c JOIN finals f ON c.issuer = f.id
      JOIN steps s ON s.id = c.checker AND s.findings_saved
  )
  SELECT step_id, group_id FROM memberships
  UNION ALL
  SELECT d.id, 'ungrouped' FROM draft d
    WHERE NOT EXISTS (SELECT FROM memberships m WHERE m.step_id = d.id)
$body$;

CREATE OR REPLACE FUNCTION list_research_record(p_key text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
  WITH summaries AS (
    SELECT m.group_id AS id, (min(s.received_at) AT TIME ZONE 'UTC')::date AS day,
      (array_agg(s.question ORDER BY s.received_at,s.id) FILTER (WHERE s.question IS NOT NULL))[1] AS question,
      (array_agg(s.app ORDER BY s.received_at,s.id))[1] AS app, count(*) AS "stepCount",
      bool_or(s.finalized) AS finalized, bool_or(s.findings_saved) AS "findingsSaved", max(s.received_at) AS latest
    FROM __SCHEMA__.research_record_memberships(p_key) m JOIN __SCHEMA__.research_record_steps s ON s.id = m.step_id
    GROUP BY m.group_id
  ), notices AS (
    SELECT day, 'failed' AS kind, count(*) AS count FROM __SCHEMA__.research_record_failures
      WHERE p_key ~ '^[a-f0-9]{64}$' AND account_key = p_key::char(64) GROUP BY day
    UNION ALL
    SELECT (received_at AT TIME ZONE 'UTC')::date,'cut',count(*) FROM __SCHEMA__.research_record_steps
      WHERE p_key ~ '^[a-f0-9]{64}$' AND account_key = p_key::char(64) AND cut GROUP BY 1
  )
  SELECT jsonb_build_object(
    'groups',coalesce((SELECT jsonb_agg(to_jsonb(s) - 'latest' ORDER BY latest DESC,id) FROM summaries s),'[]'),
    'notices',coalesce((SELECT jsonb_agg(to_jsonb(n) ORDER BY day DESC,kind) FROM notices n),'[]'))
$body$;

CREATE OR REPLACE FUNCTION read_research_record_steps(p_key text,p_group text,p_from timestamptz,p_to timestamptz,
  p_after timestamptz,p_after_id bigint,p_limit integer,p_offset integer,
  p_ids bigint[] DEFAULT NULL,p_ids_only boolean DEFAULT false)
RETURNS TABLE(id text,"receivedAt" text,route text,app text,tool text,outcome text,arguments_text text,result_text text,cut boolean,"registrationDivider" boolean,disconnected boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
  SELECT s.id::text,to_char(s.received_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    s.route,s.app,s.tool,s.outcome,
    CASE WHEN NOT p_ids_only THEN s.arguments_text END, CASE WHEN NOT p_ids_only THEN r.result_text END,s.cut,
    (s.run_start OR (s.registration IS NOT NULL AND s.registration = ANY(s.receipts))),s.disconnected
  FROM __SCHEMA__.research_record_steps s JOIN __SCHEMA__.research_record_results r USING (account_key,result_hash)
  WHERE p_key ~ '^[a-f0-9]{64}$' AND s.account_key = p_key::char(64)
    AND (p_group = 'all' OR (p_group = 'ungrouped-timeline' AND
      (s.run_start OR (s.registration IS NOT NULL AND s.registration = ANY(s.receipts)))) OR s.id IN (
      SELECT m.step_id FROM __SCHEMA__.research_record_memberships(p_key) m
      WHERE m.group_id = CASE WHEN p_group = 'ungrouped-timeline' THEN 'ungrouped' ELSE p_group END))
    AND (p_ids IS NULL OR s.id = ANY(p_ids))
    AND (p_from IS NULL OR s.received_at >= p_from) AND (p_to IS NULL OR s.received_at < p_to)
    AND (p_after IS NULL OR (s.received_at,s.id) > (p_after,p_after_id))
  ORDER BY s.received_at,s.id LIMIT p_limit OFFSET p_offset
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
  ELSIF p_group = 'ungrouped' OR p_group ~ '^[a-f0-9]{64}$' THEN
    WITH belonging AS MATERIALIZED (SELECT * FROM __SCHEMA__.research_record_memberships(p_key))
    DELETE FROM __SCHEMA__.research_record_steps s WHERE s.account_key = p_key::char(64) AND s.id IN (
      SELECT step_id FROM belonging GROUP BY step_id HAVING bool_and(group_id = p_group)
    );
  ELSE RETURN false;
  END IF;
  DELETE FROM __SCHEMA__.research_record_results r WHERE account_key = p_key::char(64)
    AND NOT EXISTS (SELECT FROM __SCHEMA__.research_record_steps s
      WHERE s.account_key = r.account_key AND s.result_hash = r.result_hash);
  RETURN true;
END
$body$;

-- The account page gives the person a short reference. The terminal reader may
-- resolve it only among records, and must reject the rare two-match prefix.
CREATE OR REPLACE FUNCTION resolve_research_record_account(p_reference text)
RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
  SELECT a.account_key::text FROM __SCHEMA__.research_use_accounts a
  WHERE p_reference ~ '^[a-f0-9]{12}$'
    AND a.account_key BETWEEN rpad(p_reference,64,'0')::char(64) AND rpad(p_reference,64,'f')::char(64)
    AND left(a.account_key,12) = p_reference
    AND (EXISTS (SELECT FROM __SCHEMA__.research_record_steps s WHERE s.account_key = a.account_key)
      OR EXISTS (SELECT FROM __SCHEMA__.research_record_failures f WHERE f.account_key = a.account_key))
  ORDER BY a.account_key LIMIT 2
$body$;

-- Counts for one signed-in account's terminal report. No result, argument or digest leaves this function.
CREATE OR REPLACE FUNCTION research_record_hint_counts(p_key text,p_from timestamptz,p_to timestamptz)
RETURNS TABLE(app text,total bigint,with_hint bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
  SELECT apps.app, coalesce(counts.total,0), coalesce(counts.with_hint,0)
  FROM (VALUES (1,'chatgpt'),(2,'claude'),(3,'gemini'),(4,'other'),(5,'unknown')) AS apps(position,app)
  LEFT JOIN (
    SELECT s.app,count(*) AS total,count(s.conversation_digest) AS with_hint
    FROM __SCHEMA__.research_record_steps s
    WHERE p_key ~ '^[a-f0-9]{64}$' AND s.account_key = p_key::char(64)
      AND s.received_at >= p_from AND s.received_at < p_to
    GROUP BY s.app
  ) counts USING (app)
  ORDER BY apps.position
$body$;

REVOKE ALL ON TABLE research_full_call_log_erasures FROM PUBLIC;
REVOKE ALL ON FUNCTION append_research_full_call_log(text,boolean,timestamptz,integer,text,text,text,text,text,jsonb,text,integer,uuid),erase_research_step_diagnostic() FROM PUBLIC;
REVOKE ALL ON FUNCTION research_record_hint_counts(text,timestamptz,timestamptz) FROM PUBLIC;
REVOKE ALL ON TABLE research_record_steps,research_record_results,research_record_failures FROM PUBLIC;
REVOKE ALL ON FUNCTION purge_research_record_on_change(),research_record_writable(text,boolean,timestamptz),
  research_record_memberships(text),append_research_record(text,boolean,text,timestamptz,text,text,text,text,text,text,jsonb,boolean),
  set_research_record_preference(text,boolean,boolean),
  note_research_record_failure(text,boolean,timestamptz,text,boolean,boolean),list_research_record(text),
  read_research_record_steps(text,text,timestamptz,timestamptz,timestamptz,bigint,integer,integer,bigint[],boolean),
  delete_research_record(text,text,jsonb),resolve_research_record_account(text) FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON TABLE research_full_call_log_erasures FROM askrigor_reader;
    REVOKE ALL ON TABLE research_record_steps,research_record_results,research_record_failures,research_record_import_progress FROM askrigor_reader;
    REVOKE ALL ON SEQUENCE research_record_steps_id_seq FROM askrigor_reader;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    GRANT EXECUTE ON FUNCTION append_research_full_call_log(text,boolean,timestamptz,integer,text,text,text,text,text,jsonb,text,integer,uuid) TO askrigor_research_access;
    GRANT SELECT (keep_research_record) ON research_use_accounts TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION __SCHEMA__.append_research_record(text,boolean,text,timestamptz,text,text,text,text,text,text,jsonb,boolean),
      __SCHEMA__.set_research_record_preference(text,boolean,boolean),
      __SCHEMA__.note_research_record_failure(text,boolean,timestamptz,text,boolean,boolean),
      __SCHEMA__.list_research_record(text),
      __SCHEMA__.read_research_record_steps(text,text,timestamptz,timestamptz,timestamptz,bigint,integer,integer,bigint[],boolean),
      __SCHEMA__.delete_research_record(text,text,jsonb) TO askrigor_research_access;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'askrigor_error_log_reader') THEN
    GRANT USAGE ON SCHEMA __SCHEMA__ TO askrigor_error_log_reader;
    GRANT EXECUTE ON FUNCTION resolve_research_record_account(text), list_research_record(text),
      research_record_hint_counts(text,timestamptz,timestamptz),
      read_research_record_steps(text,text,timestamptz,timestamptz,timestamptz,bigint,integer,integer,bigint[],boolean)
      TO askrigor_error_log_reader;
  END IF;
END
$grants$;
