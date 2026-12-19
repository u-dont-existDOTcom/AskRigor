-- Read-side sandbox only. Revisionable provider USD, never change the customer wallet or synthetic pool units.
CREATE TABLE apify_run_bindings(
 op text PRIMARY KEY REFERENCES supplier_outbox(op), dispatch_key text UNIQUE NOT NULL,
 provider_account text NOT NULL, actor text NOT NULL, starter text NOT NULL,
 cycle_start bigint NOT NULL, cycle_end bigint NOT NULL, registered_at bigint NOT NULL,
 run_id text UNIQUE, bound_at bigint,
 CHECK(cycle_start<=registered_at AND registered_at<cycle_end),
 CHECK((run_id IS NULL)=(bound_at IS NULL)), CHECK(bound_at>=registered_at)
);
CREATE TABLE apify_run_observations(
 op text NOT NULL REFERENCES apify_run_bindings(op), read_at bigint NOT NULL,
 status text, started_at bigint, finished_at bigint, cost_usd numeric,
 PRIMARY KEY(op,read_at)
);
CREATE TABLE apify_month_observations(
 provider_account text NOT NULL, cycle_start bigint NOT NULL, cycle_end bigint NOT NULL, read_at bigint NOT NULL,
 cost_usd numeric, PRIMARY KEY(provider_account,cycle_start,cycle_end,read_at)
);
CREATE TRIGGER immutable_apify_run_observation BEFORE UPDATE OR DELETE OR TRUNCATE ON apify_run_observations FOR EACH STATEMENT EXECUTE FUNCTION append_only();
CREATE TRIGGER immutable_apify_month_observation BEFORE UPDATE OR DELETE OR TRUNCATE ON apify_month_observations FOR EACH STATEMENT EXECUTE FUNCTION append_only();
GRANT SELECT,INSERT,UPDATE ON apify_run_bindings TO credit_fixture_writer_definer;
GRANT SELECT,INSERT ON apify_run_observations,apify_month_observations TO credit_fixture_writer_definer;
GRANT SELECT ON apify_run_bindings,apify_run_observations,apify_month_observations TO credit_fixture_reader_definer;
GRANT CREATE ON SCHEMA credit_fixture TO credit_fixture_writer_definer,credit_fixture_reader_definer;
CREATE FUNCTION apify_valid_id(p text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT p IS NOT NULL AND p ~ '^[a-zA-Z0-9_-]{1,100}$' $$;
CREATE FUNCTION apify_valid_tick(p bigint) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT p IS NOT NULL AND p>=0 AND p<=8640000000000000 $$;
CREATE FUNCTION apify_valid_cost(p numeric) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT p IS NULL OR (p>=0 AND p<1000000000000 AND scale(p)<=40) $$;
-- Register expectation in the same transaction as reservation + outbox. No crash window before send.
CREATE FUNCTION apify_queue(p_account text,p_op text,p_quote text,p_price bigint,p_tick bigint,p_provider text,p_actor text,p_starter text,p_start bigint,p_end bigint,p_at bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE old apify_run_bindings%ROWTYPE; result text; key text;
BEGIN
  IF NOT apify_valid_id(p_provider) OR NOT apify_valid_id(p_actor) OR NOT apify_valid_id(p_starter) OR NOT apify_valid_tick(p_start) OR NOT apify_valid_tick(p_end) OR NOT apify_valid_tick(p_at) OR p_start>p_at OR p_at>=p_end THEN RAISE EXCEPTION 'invalid Apify registration'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  result:=queue_supplier(p_account,p_op,p_quote,p_price,p_tick);
  SELECT s.dispatch_key INTO STRICT key FROM supplier_outbox s WHERE s.op=p_op;
  SELECT * INTO old FROM apify_run_bindings WHERE op=p_op;
  IF result='duplicate' THEN
    IF NOT FOUND OR (old.dispatch_key,old.provider_account,old.actor,old.starter,old.cycle_start,old.cycle_end) IS DISTINCT FROM (key,p_provider,p_actor,p_starter,p_start,p_end) THEN RAISE EXCEPTION 'conflicting Apify binding/mode'; END IF;
    RETURN 'duplicate';
  END IF;
  INSERT INTO apify_run_bindings(op,dispatch_key,provider_account,actor,starter,cycle_start,cycle_end,registered_at)
    VALUES(p_op,key,p_provider,p_actor,p_starter,p_start,p_end,p_at);
  RETURN 'queued';
END $fn$;
-- Trusted dispatch/correlation role, never infer an ambiguous run from a list or latest-run endpoint.
CREATE FUNCTION apify_attach(p_op text,p_key text,p_run text,p_at bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE b apify_run_bindings%ROWTYPE;
BEGIN
  IF NOT apify_valid_id(p_run) OR NOT apify_valid_tick(p_at) THEN RAISE EXCEPTION 'invalid run binding'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO b FROM apify_run_bindings WHERE op=p_op;
  IF NOT FOUND OR b.dispatch_key IS DISTINCT FROM p_key OR p_at<b.registered_at OR NOT EXISTS(SELECT 1 FROM ops o WHERE o.id=p_op AND o.dispatched) THEN RAISE EXCEPTION 'wrong run binding'; END IF;
  IF b.run_id IS NOT NULL THEN
    IF b.run_id<>p_run THEN RAISE EXCEPTION 'run cannot be reassigned'; END IF;
    RETURN 'duplicate';
  END IF;
  UPDATE apify_run_bindings SET run_id=p_run,bound_at=p_at WHERE op=p_op;
  RETURN 'attached';
END $fn$;
CREATE FUNCTION apify_observe_run(p_op text,p_run text,p_actor text,p_starter text,p_read bigint,p_status text,p_started bigint,p_finished bigint,p_cost numeric) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE b apify_run_bindings%ROWTYPE; old apify_run_observations%ROWTYPE;
BEGIN
  IF NOT apify_valid_tick(p_read) OR NOT apify_valid_cost(p_cost) THEN RAISE EXCEPTION 'invalid run cost'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO b FROM apify_run_bindings WHERE op=p_op;
  IF NOT FOUND OR b.run_id IS NULL OR b.run_id IS DISTINCT FROM p_run OR p_read<b.bound_at THEN RAISE EXCEPTION 'unbound or wrong run'; END IF;
  IF p_status IS NULL THEN
    IF p_actor IS NOT NULL OR p_starter IS NOT NULL OR p_started IS NOT NULL OR p_finished IS NOT NULL OR p_cost IS NOT NULL THEN RAISE EXCEPTION 'invalid missing response'; END IF;
  ELSE
    IF b.actor IS DISTINCT FROM p_actor OR b.starter IS DISTINCT FROM p_starter OR
      p_status NOT IN ('READY','RUNNING','SUCCEEDED','FAILED','TIMING-OUT','TIMED-OUT','ABORTING','ABORTED') OR
      NOT apify_valid_tick(p_started) OR p_started<b.registered_at OR p_started>p_read OR
      (p_finished IS NOT NULL AND (NOT apify_valid_tick(p_finished) OR p_finished<p_started OR p_finished>p_read)) OR
      (p_status IN ('SUCCEEDED','FAILED','TIMED-OUT','ABORTED') AND p_finished IS NULL)
      THEN RAISE EXCEPTION 'invalid run identity or time'; END IF;
  END IF;
  SELECT * INTO old FROM apify_run_observations WHERE op=p_op AND read_at=p_read;
  IF FOUND THEN
    IF (p_status,p_started,p_finished,p_cost) IS DISTINCT FROM (old.status,old.started_at,old.finished_at,old.cost_usd) THEN RAISE EXCEPTION 'conflicting run observation'; END IF;
    RETURN 'duplicate';
  END IF;
  SELECT * INTO old FROM apify_run_observations WHERE op=p_op ORDER BY read_at DESC LIMIT 1;
  INSERT INTO apify_run_observations VALUES(p_op,p_read,p_status,p_started,p_finished,p_cost);
  RETURN CASE WHEN p_read<old.read_at THEN 'historical' ELSE 'observed' END;
END $fn$;
CREATE FUNCTION apify_observe_month(p_provider text,p_start bigint,p_end bigint,p_read bigint,p_cost numeric) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE old apify_month_observations%ROWTYPE;
BEGIN
  IF NOT apify_valid_id(p_provider) OR NOT apify_valid_tick(p_start) OR NOT apify_valid_tick(p_end) OR NOT apify_valid_tick(p_read) OR p_end<=p_start OR p_read<p_start OR NOT apify_valid_cost(p_cost) THEN RAISE EXCEPTION 'invalid month observation'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO old FROM apify_month_observations WHERE provider_account=p_provider AND cycle_start=p_start AND cycle_end=p_end AND read_at=p_read;
  IF FOUND THEN
    IF p_cost IS DISTINCT FROM old.cost_usd THEN RAISE EXCEPTION 'conflicting month observation'; END IF;
    RETURN 'duplicate';
  END IF;
  SELECT * INTO old FROM apify_month_observations WHERE provider_account=p_provider AND cycle_start=p_start AND cycle_end=p_end ORDER BY read_at DESC LIMIT 1;
  INSERT INTO apify_month_observations VALUES(p_provider,p_start,p_end,p_read,p_cost);
  RETURN CASE WHEN p_read<old.read_at THEN 'historical' ELSE 'observed' END;
END $fn$;
-- Opaque operation reference, no provider ID, customer identity, request text or raw response.
CREATE FUNCTION apify_latest_runs(p_provider text,p_start bigint,p_end bigint)
RETURNS TABLE(op text,bound boolean,dispatched boolean,read_at bigint,status text,cost_usd numeric,last_known_usd numeric,last_known_at bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
 SELECT b.op,b.run_id IS NOT NULL,o.dispatched,r.read_at,r.status,r.cost_usd,k.cost_usd,k.read_at
 FROM apify_run_bindings b JOIN ops o ON o.id=b.op
 LEFT JOIN LATERAL(SELECT x.* FROM apify_run_observations x WHERE x.op=b.op ORDER BY x.read_at DESC LIMIT 1) r ON true
 LEFT JOIN LATERAL(SELECT x.cost_usd,x.read_at FROM apify_run_observations x WHERE x.op=b.op AND x.cost_usd IS NOT NULL ORDER BY x.read_at DESC LIMIT 1) k ON true
 WHERE b.provider_account=p_provider AND b.cycle_start=p_start AND b.cycle_end=p_end ORDER BY b.op
$fn$;
-- A time-aligned diagnostic, not an invoice or a new debit. Use the latest run observation at or before the account read.
-- Exclude spanning runs because neither completion date nor first read establishes which billing cycle bore those costs.
CREATE FUNCTION apify_cycle_variance(p_provider text,p_start bigint,p_end bigint)
RETURNS TABLE(read_at bigint,account_usage_usd numeric,known_run_usd numeric,variance_usd numeric,known_count bigint,unresolved_count bigint,outside_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
 WITH m AS (
   SELECT x.read_at,x.cost_usd FROM apify_month_observations x
   WHERE x.provider_account=p_provider AND x.cycle_start=p_start AND x.cycle_end=p_end ORDER BY x.read_at DESC LIMIT 1
 ), runs AS (
   SELECT r.cost_usd,CASE WHEN r.started_at<p_start OR r.finished_at>=p_end THEN 'outside'
     WHEN r.status IN ('SUCCEEDED','FAILED','TIMED-OUT','ABORTED') AND r.cost_usd IS NOT NULL THEN 'known' ELSE 'unresolved' END AS state
   FROM m JOIN apify_run_bindings b ON b.provider_account=p_provider AND b.cycle_start=p_start AND b.cycle_end=p_end AND b.registered_at<=m.read_at
   LEFT JOIN LATERAL(SELECT x.* FROM apify_run_observations x WHERE x.op=b.op AND x.read_at<=m.read_at ORDER BY x.read_at DESC LIMIT 1) r ON true
 ), totals AS (
   SELECT sum(cost_usd) FILTER(WHERE state='known') AS subtotal,count(*) FILTER(WHERE state='known') AS known,
          count(*) FILTER(WHERE state='unresolved') AS unresolved,count(*) FILTER(WHERE state='outside') AS outside FROM runs
 )
 SELECT m.read_at,m.cost_usd,t.subtotal,m.cost_usd-t.subtotal,t.known,t.unresolved,t.outside FROM m CROSS JOIN totals t
$fn$;
-- Only the trusted read worker obtains known provider IDs for the configured alias/cycle.
-- 51 is an overflow sentinel for the 50-run bounded fixture; no arbitrary or unbound lookup.
CREATE FUNCTION apify_bound_reads(p_provider text,p_start bigint,p_end bigint)
RETURNS TABLE(op text,run text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
 SELECT b.op,b.run_id FROM apify_run_bindings b
 WHERE b.provider_account=p_provider AND b.cycle_start=p_start AND b.cycle_end=p_end AND b.run_id IS NOT NULL
 ORDER BY b.op LIMIT 51
$fn$;
ALTER FUNCTION apify_bound_reads(text,bigint,bigint) OWNER TO credit_fixture_reader_definer;
REVOKE ALL ON FUNCTION apify_bound_reads(text,bigint,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION apify_bound_reads(text,bigint,bigint) TO credit_fixture_apifyread;
ALTER FUNCTION apify_valid_id(text) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION apify_valid_tick(bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION apify_valid_cost(numeric) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION apify_queue(text,text,text,bigint,bigint,text,text,text,bigint,bigint,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION apify_attach(text,text,text,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION apify_observe_run(text,text,text,text,bigint,text,bigint,bigint,numeric) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION apify_observe_month(text,bigint,bigint,bigint,numeric) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION apify_latest_runs(text,bigint,bigint) OWNER TO credit_fixture_reader_definer;
ALTER FUNCTION apify_cycle_variance(text,bigint,bigint) OWNER TO credit_fixture_reader_definer;
REVOKE CREATE ON SCHEMA credit_fixture FROM credit_fixture_writer_definer,credit_fixture_reader_definer;
REVOKE ALL ON FUNCTION apify_valid_id(text),apify_valid_tick(bigint),apify_valid_cost(numeric),apify_queue(text,text,text,bigint,bigint,text,text,text,bigint,bigint,bigint),apify_attach(text,text,text,bigint),apify_observe_run(text,text,text,text,bigint,text,bigint,bigint,numeric),apify_observe_month(text,bigint,bigint,bigint,numeric),apify_latest_runs(text,bigint,bigint),apify_cycle_variance(text,bigint,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION apify_queue(text,text,text,bigint,bigint,text,text,text,bigint,bigint,bigint) TO credit_fixture_supplierqueue;
GRANT EXECUTE ON FUNCTION apify_attach(text,text,text,bigint) TO credit_fixture_apifybind;
GRANT EXECUTE ON FUNCTION apify_observe_run(text,text,text,text,bigint,text,bigint,bigint,numeric),apify_observe_month(text,bigint,bigint,bigint,numeric) TO credit_fixture_apifyread;
GRANT EXECUTE ON FUNCTION apify_latest_runs(text,bigint,bigint),apify_cycle_variance(text,bigint,bigint) TO credit_fixture_owner;
