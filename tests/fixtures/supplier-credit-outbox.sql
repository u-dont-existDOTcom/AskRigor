-- Isolated synthetic supplier operation outbox. No production provider or credentials.
CREATE TABLE supplier_outbox(
  op text PRIMARY KEY REFERENCES ops(id),dispatch_key text UNIQUE NOT NULL,receipt text UNIQUE,
  state text NOT NULL CHECK(state IN ('queued','leased','retry','settled','review','cancelled')),
  generation integer NOT NULL DEFAULT 0 CHECK(generation>=0),tries integer NOT NULL DEFAULT 0 CHECK(tries BETWEEN 0 AND 3),
  lease_until bigint,ready_at bigint NOT NULL,updated_at bigint NOT NULL,reason text,
  CHECK((state='leased')=(lease_until IS NOT NULL)),CHECK((state='settled')=(receipt IS NOT NULL))
);
GRANT SELECT,INSERT,UPDATE ON supplier_outbox TO credit_fixture_writer_definer;
GRANT SELECT ON supplier_outbox,ops TO credit_fixture_reader_definer;
GRANT CREATE ON SCHEMA credit_fixture TO credit_fixture_writer_definer,credit_fixture_reader_definer;
-- Preserve existing transaction primitives, but restrict their direct entry points for managed work.
ALTER FUNCTION worker_claim(text,text) RENAME TO worker_claim_internal;
ALTER FUNCTION worker_finish(text,text,boolean,jsonb) RENAME TO worker_finish_internal;
REVOKE EXECUTE ON FUNCTION worker_claim_internal(text,text),worker_finish_internal(text,text,boolean,jsonb) FROM credit_fixture_worker;
CREATE FUNCTION worker_claim(p_account text,p_op text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
BEGIN
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  IF EXISTS(SELECT 1 FROM supplier_outbox WHERE op=p_op) THEN RAISE EXCEPTION 'managed supplier outbox'; END IF;
  RETURN worker_claim_internal(p_account,p_op);
END $fn$;
CREATE FUNCTION worker_finish(p_account text,p_op text,p_usable boolean,p_actual jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
BEGIN
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  IF EXISTS(SELECT 1 FROM supplier_outbox WHERE op=p_op) THEN RAISE EXCEPTION 'managed supplier outbox'; END IF;
  PERFORM worker_finish_internal(p_account,p_op,p_usable,p_actual);
END $fn$;
CREATE FUNCTION supplier_tick(p_now bigint) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
BEGIN
  IF p_now IS NULL OR p_now<0 OR p_now>9007199254740900 THEN RAISE EXCEPTION 'invalid fixture tick'; END IF;
END $fn$;
CREATE FUNCTION queue_supplier(p_account text,p_op text,p_quote text,p_price bigint,p_now bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE result text;
BEGIN
  PERFORM supplier_tick(p_now);
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  result:=reserve_internal(p_account,p_op,p_quote,p_price);
  IF result='duplicate' THEN
    IF NOT EXISTS(SELECT 1 FROM supplier_outbox WHERE op=p_op) THEN RAISE EXCEPTION 'legacy operation cannot change mode'; END IF;
    RETURN 'duplicate';
  END IF;
  INSERT INTO supplier_outbox(op,dispatch_key,state,ready_at,updated_at)
    VALUES(p_op,'sr_'||replace(gen_random_uuid()::text,'-',''),'queued',p_now,p_now);
  RETURN 'queued';
END $fn$;
-- Only one committed authorization to send, even if the process dies before the actual send.
-- Any subsequent claim may only look up the exact dispatch key, never send again.
CREATE FUNCTION claim_supplier(p_now bigint,p_op text DEFAULT NULL)
RETURNS TABLE(op text,dispatch_key text,generation integer,send boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE j supplier_outbox%ROWTYPE; o ops%ROWTYPE; may_send boolean;
BEGIN
  PERFORM supplier_tick(p_now);
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  LOOP
    SELECT s.* INTO j FROM supplier_outbox s
      WHERE (p_op IS NULL OR s.op=p_op) AND p_now>=s.updated_at
        AND ((s.state IN ('queued','retry') AND s.ready_at<=p_now) OR (s.state='leased' AND s.lease_until<=p_now))
      ORDER BY s.ready_at,s.op LIMIT 1;
    IF NOT FOUND THEN RETURN; END IF;
    SELECT * INTO STRICT o FROM ops WHERE id=j.op;
    IF o.closed AND NOT o.dispatched THEN
      UPDATE supplier_outbox s SET state='cancelled',lease_until=NULL,updated_at=p_now WHERE s.op=j.op;
      CONTINUE;
    END IF;
    IF j.tries>=3 THEN
      PERFORM abandon_internal(o.account,o.id);
      UPDATE supplier_outbox s SET state='review',reason='lease_expired',lease_until=NULL,updated_at=p_now WHERE s.op=j.op;
      CONTINUE;
    END IF;
    may_send:=NOT o.dispatched;
    IF may_send AND NOT worker_claim_internal(o.account,o.id) THEN RAISE EXCEPTION 'supplier dispatch rejected'; END IF;
    UPDATE supplier_outbox s SET state='leased',generation=s.generation+1,tries=s.tries+1,
      lease_until=p_now+30,updated_at=p_now,reason=NULL WHERE s.op=j.op;
    RETURN QUERY SELECT j.op,j.dispatch_key,j.generation+1,may_send;
    RETURN;
  END LOOP;
END $fn$;
CREATE FUNCTION fail_supplier(p_op text,p_generation integer,p_reason text,p_now bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE j supplier_outbox%ROWTYPE; o ops%ROWTYPE; next_state text;
BEGIN
  PERFORM supplier_tick(p_now);
  IF p_reason IS NULL OR p_reason NOT IN ('unknown_receipt','lookup_unavailable','invalid_receipt','apply_rejected') THEN RAISE EXCEPTION 'invalid reason'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO j FROM supplier_outbox WHERE op=p_op;
  IF NOT FOUND OR j.state<>'leased' OR p_generation IS DISTINCT FROM j.generation OR p_now<j.updated_at OR p_now>=j.lease_until THEN RETURN 'stale'; END IF;
  next_state:=CASE WHEN j.tries>=3 THEN 'review' ELSE 'retry' END;
  IF next_state='review' THEN
    SELECT * INTO STRICT o FROM ops WHERE id=p_op;
    PERFORM abandon_internal(o.account,o.id);
  END IF;
  UPDATE supplier_outbox SET state=next_state,reason=p_reason,lease_until=NULL,ready_at=p_now+5,updated_at=p_now WHERE op=p_op;
  RETURN next_state;
END $fn$;
CREATE FUNCTION finish_supplier(p_op text,p_generation integer,p_key text,p_receipt text,p_usable boolean,p_actual jsonb,p_now bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE j supplier_outbox%ROWTYPE; o ops%ROWTYPE;
BEGIN
  PERFORM supplier_tick(p_now);
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO j FROM supplier_outbox WHERE op=p_op;
  IF NOT FOUND OR j.state<>'leased' OR p_generation IS DISTINCT FROM j.generation OR p_now<j.updated_at OR p_now>=j.lease_until THEN RETURN 'stale'; END IF;
  IF p_key IS DISTINCT FROM j.dispatch_key OR p_receipt IS NULL OR p_receipt !~ '^[a-zA-Z0-9_-]{1,100}$' THEN RAISE EXCEPTION 'supplier receipt binding'; END IF;
  SELECT * INTO STRICT o FROM ops WHERE id=p_op;
  -- The existing ledger validates the complete vector, integer actuals and overflow, and applies cancellation.
  -- Receipt uniqueness + settlement + outbox completion commit together; a collision rolls back all changes.
  PERFORM worker_finish_internal(o.account,o.id,p_usable,p_actual);
  UPDATE supplier_outbox SET state='settled',receipt=p_receipt,reason=NULL,lease_until=NULL,updated_at=p_now WHERE op=p_op;
  RETURN 'settled';
END $fn$;
CREATE FUNCTION supplier_attention(p_now bigint) RETURNS TABLE(reason text,count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
 SELECT why,count(*) FROM (
   SELECT s.reason AS why FROM supplier_outbox s WHERE s.state='review'
   UNION ALL
   SELECT 'overdue' FROM supplier_outbox s JOIN ops o ON o.id=s.op
     WHERE NOT o.closed AND ((s.state='leased' AND s.lease_until<=p_now) OR (s.state IN ('queued','retry') AND s.ready_at+30<=p_now))
 ) a GROUP BY why ORDER BY why
$fn$;
CREATE FUNCTION supplier_review_items() RETURNS TABLE(op text,dispatch_key text,reason text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
 SELECT s.op,s.dispatch_key,s.reason FROM supplier_outbox s WHERE s.state='review' ORDER BY s.op
$fn$;
CREATE FUNCTION requeue_supplier(p_op text,p_now bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE j supplier_outbox%ROWTYPE; o ops%ROWTYPE;
BEGIN
  PERFORM supplier_tick(p_now);
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO j FROM supplier_outbox WHERE op=p_op;
  IF NOT FOUND OR j.state<>'review' OR p_now<j.updated_at THEN RETURN 'not_reviewable'; END IF;
  SELECT * INTO STRICT o FROM ops WHERE id=p_op;
  IF NOT o.dispatched OR NOT o.abandoned OR o.closed THEN RAISE EXCEPTION 'invalid review binding'; END IF;
  UPDATE supplier_outbox SET state='retry',tries=0,reason=NULL,ready_at=p_now,updated_at=p_now WHERE op=p_op;
  INSERT INTO journal(account,kind,reference,details) VALUES(o.account,'supplier_requeue',p_op,jsonb_build_object('generation',j.generation,'actor',session_user));
  RETURN 'queued';
END $fn$;
ALTER FUNCTION worker_claim(text,text) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION worker_finish(text,text,boolean,jsonb) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION supplier_tick(bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION queue_supplier(text,text,text,bigint,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION claim_supplier(bigint,text) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION fail_supplier(text,integer,text,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION finish_supplier(text,integer,text,text,boolean,jsonb,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION supplier_attention(bigint) OWNER TO credit_fixture_reader_definer;
ALTER FUNCTION supplier_review_items() OWNER TO credit_fixture_reader_definer;
ALTER FUNCTION requeue_supplier(text,bigint) OWNER TO credit_fixture_writer_definer;
REVOKE CREATE ON SCHEMA credit_fixture FROM credit_fixture_writer_definer,credit_fixture_reader_definer;
REVOKE ALL ON FUNCTION worker_claim(text,text),worker_finish(text,text,boolean,jsonb),supplier_tick(bigint),queue_supplier(text,text,text,bigint,bigint),claim_supplier(bigint,text),fail_supplier(text,integer,text,bigint),finish_supplier(text,integer,text,text,boolean,jsonb,bigint),supplier_attention(bigint),supplier_review_items(),requeue_supplier(text,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION worker_claim(text,text),worker_finish(text,text,boolean,jsonb) TO credit_fixture_worker;
GRANT EXECUTE ON FUNCTION queue_supplier(text,text,text,bigint,bigint) TO credit_fixture_supplierqueue;
GRANT EXECUTE ON FUNCTION claim_supplier(bigint,text),fail_supplier(text,integer,text,bigint),finish_supplier(text,integer,text,text,boolean,jsonb,bigint) TO credit_fixture_supplierworker;
GRANT EXECUTE ON FUNCTION supplier_attention(bigint) TO credit_fixture_owner;
GRANT EXECUTE ON FUNCTION supplier_review_items(),requeue_supplier(text,bigint) TO credit_fixture_supplierreview;
