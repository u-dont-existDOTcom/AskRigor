SET search_path TO __SCHEMA__, public;

ALTER TABLE research_use_accounts
  ADD COLUMN IF NOT EXISTS keep_full_call_log boolean,
  ADD COLUMN IF NOT EXISTS full_call_log_changed_at timestamptz;

CREATE UNLOGGED TABLE IF NOT EXISTS research_full_call_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_key char(64) NOT NULL,
  received_at timestamptz NOT NULL,
  duration_ms integer NOT NULL CHECK (duration_ms BETWEEN 0 AND 86400000),
  route text NOT NULL CHECK (route IN ('/mcp', '/mcp/claude', '/mcp/gemini')),
  app text NOT NULL CHECK (app IN ('chatgpt', 'claude', 'gemini', 'other', 'unknown')),
  tool text NOT NULL CHECK (tool ~ '^[a-z][a-z0-9_]{0,63}$'),
  outcome text NOT NULL CHECK (outcome IN ('answered', 'refused', 'failed')),
  error_code text CHECK (error_code ~ '^([a-z_][a-z0-9_]{0,63}|-[0-9]{1,10})$'),
  sign_in jsonb CHECK (sign_in IS NULL OR __SCHEMA__.valid_research_sign_in_facts(sign_in)),
  daily_cap smallint NOT NULL CHECK (daily_cap BETWEEN 1 AND 5000),
  payload text NOT NULL CHECK (octet_length(payload) <= 262144)
);
CREATE INDEX IF NOT EXISTS research_full_call_log_account_time ON research_full_call_log (account_key, received_at);
CREATE INDEX IF NOT EXISTS research_full_call_log_time ON research_full_call_log (received_at);

-- Preference changes and concurrent appends take the same account lock. An older
-- queued write cannot reappear after the account turns logging off and on.
CREATE OR REPLACE FUNCTION purge_research_full_call_log_on_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
BEGIN
  IF NEW.keep_full_call_log IS DISTINCT FROM OLD.keep_full_call_log OR NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.full_call_log_changed_at := clock_timestamp();
    IF OLD.status = 'ACTIVE' AND NEW.status <> 'ACTIVE' AND NEW.keep_full_call_log IS TRUE THEN
      NEW.keep_full_call_log := NULL;
    END IF;
    IF NEW.keep_full_call_log IS FALSE OR NEW.status <> 'ACTIVE' THEN
      DELETE FROM __SCHEMA__.research_full_call_log WHERE account_key = NEW.account_key;
    END IF;
  END IF;
  RETURN NEW;
END
$body$;

DROP TRIGGER IF EXISTS research_full_call_log_preference_changed ON research_use_accounts;
CREATE TRIGGER research_full_call_log_preference_changed
BEFORE UPDATE OF keep_full_call_log, status ON research_use_accounts
FOR EACH ROW EXECUTE FUNCTION purge_research_full_call_log_on_change();

-- The writer can append within the active account's consent and cap. The
-- definer, which can read this table, returns only whether the row was inserted.
CREATE OR REPLACE FUNCTION append_research_full_call_log(
  p_key text, p_default boolean, p_time timestamptz, p_ms integer, p_route text, p_app text,
  p_tool text, p_outcome text, p_code text, p_sign_in jsonb, p_payload text, p_cap integer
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
  IF eligible IS DISTINCT FROM true OR p_time <= clock_timestamp() - interval '720 hours' OR
    (SELECT count(*) FROM __SCHEMA__.research_full_call_log
      WHERE account_key = p_key::char(64) AND received_at >= day_start
        AND received_at < day_start + interval '24 hours') >= daily_limit THEN
    RETURN false;
  END IF;
  INSERT INTO __SCHEMA__.research_full_call_log
    (account_key, received_at, duration_ms, route, app, tool, outcome, error_code, sign_in, payload, daily_cap)
    VALUES (p_key, p_time, p_ms, p_route, p_app, p_tool, p_outcome, p_code, p_sign_in, p_payload, daily_limit);
  RETURN true;
END
$body$;

CREATE OR REPLACE FUNCTION expire_research_full_call_log() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO pg_catalog, pg_temp AS $body$
DECLARE removed integer;
BEGIN
  DELETE FROM __SCHEMA__.research_full_call_log WHERE received_at <= clock_timestamp() - interval '719 hours';
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END
$body$;

REVOKE ALL ON TABLE research_full_call_log FROM PUBLIC;
REVOKE ALL ON FUNCTION purge_research_full_call_log_on_change() FROM PUBLIC;
REVOKE ALL ON FUNCTION append_research_full_call_log(text, boolean, timestamptz, integer, text, text, text, text, text, jsonb, text, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION expire_research_full_call_log() FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_reader') THEN
    REVOKE ALL ON TABLE research_full_call_log FROM askrigor_reader;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_research_access') THEN
    REVOKE ALL ON TABLE research_full_call_log FROM askrigor_research_access;
    GRANT SELECT (keep_full_call_log), UPDATE (keep_full_call_log) ON research_use_accounts TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION append_research_full_call_log(text, boolean, timestamptz, integer, text, text, text, text, text, jsonb, text, integer) TO askrigor_research_access;
    GRANT EXECUTE ON FUNCTION expire_research_full_call_log() TO askrigor_research_access;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'askrigor_error_log_reader') THEN
    GRANT USAGE ON SCHEMA __SCHEMA__ TO askrigor_error_log_reader;
    GRANT SELECT ON TABLE research_full_call_log TO askrigor_error_log_reader;
  END IF;
END
$grants$;
