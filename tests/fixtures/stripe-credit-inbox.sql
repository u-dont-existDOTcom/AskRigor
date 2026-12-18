-- Test-only durable minimal receipt inbox. Synthetic integer clock, short bounded leases.
CREATE TABLE processor_inbox(
  event text PRIMARY KEY,intent text NOT NULL REFERENCES processor_attempts(intent),kind text NOT NULL,object_id text NOT NULL,hint_minor bigint,hint_status text,
  state text NOT NULL CHECK(state IN ('queued','leased','retry','applied','manual_review')),
  generation integer NOT NULL DEFAULT 0,tries integer NOT NULL DEFAULT 0 CHECK(tries BETWEEN 0 AND 3),
  due_at bigint NOT NULL,lease_until bigint,reason text,result text,received_at bigint NOT NULL,updated_at bigint NOT NULL
);
CREATE TABLE processor_inbox_audit(
  event text NOT NULL REFERENCES processor_inbox(event),generation integer NOT NULL,transition text NOT NULL,reason text,at_tick bigint NOT NULL,actor name NOT NULL DEFAULT session_user
);
CREATE TRIGGER immutable_inbox_audit BEFORE UPDATE OR DELETE OR TRUNCATE ON processor_inbox_audit FOR EACH STATEMENT EXECUTE FUNCTION append_only();
GRANT SELECT,INSERT,UPDATE ON processor_inbox TO credit_fixture_writer_definer;
GRANT INSERT ON processor_inbox_audit TO credit_fixture_writer_definer;
GRANT SELECT ON processor_inbox TO credit_fixture_reader_definer;

CREATE FUNCTION inbox_tick(p_now bigint) RETURNS void LANGUAGE plpgsql SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
BEGIN IF p_now IS NULL OR p_now<1 OR p_now>9007199254740000 THEN RAISE EXCEPTION 'invalid fixture clock'; END IF; END $fn$;

CREATE FUNCTION enqueue_inbox(p_event text,p_intent text,p_kind text,p_object text,p_hint_minor bigint,p_hint_status text,p_now bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE old processor_inbox%ROWTYPE;
BEGIN
  PERFORM inbox_tick(p_now);
  IF p_event IS NULL OR p_event !~ '^evt_[a-zA-Z0-9_]{1,96}$' OR p_intent IS NULL OR p_intent !~ '^pi_[a-zA-Z0-9_]{1,97}$' OR p_object IS NULL OR p_kind IS NULL OR NOT (
    (p_kind IN ('payment_intent.succeeded','payment_intent.processing','payment_intent.payment_failed','payment_intent.canceled') AND p_object=p_intent) OR
    (p_kind='charge.refunded' AND p_object ~ '^ch_[a-zA-Z0-9_]{1,97}$') OR
    (p_kind IN ('refund.created','refund.updated','refund.failed') AND p_object ~ '^re_[a-zA-Z0-9_]{1,97}$') OR
    (p_kind IN ('charge.dispute.created','charge.dispute.updated','charge.dispute.closed','charge.dispute.funds_withdrawn','charge.dispute.funds_reinstated') AND p_object ~ '^du_[a-zA-Z0-9_]{1,97}$')
  ) THEN RAISE EXCEPTION 'invalid verified notice'; END IF;
  IF (p_kind='charge.refunded' AND (p_hint_minor IS NULL OR p_hint_minor<1 OR p_hint_minor>9007199254740991))
     OR (p_kind<>'charge.refunded' AND p_hint_minor IS NOT NULL)
     OR (p_kind LIKE 'refund.%' AND (p_hint_status IS NULL OR p_hint_status NOT IN ('pending','requires_action','succeeded','failed','canceled')))
     OR (p_kind NOT LIKE 'refund.%' AND p_hint_status IS NOT NULL) THEN RAISE EXCEPTION 'invalid refund receipt hint'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  IF NOT EXISTS(SELECT 1 FROM processor_attempts WHERE intent=p_intent AND inbox_only) THEN RAISE EXCEPTION 'unregistered inbox attempt'; END IF;
  SELECT * INTO old FROM processor_inbox WHERE event=p_event;
  IF FOUND THEN
    IF old.intent<>p_intent OR old.kind<>p_kind OR old.object_id<>p_object OR old.hint_minor IS DISTINCT FROM p_hint_minor OR old.hint_status IS DISTINCT FROM p_hint_status THEN RAISE EXCEPTION 'event collision'; END IF;
    RETURN 'duplicate';
  END IF;
  IF EXISTS(SELECT 1 FROM processor_events WHERE event=p_event) THEN RAISE EXCEPTION 'event collision'; END IF;
  INSERT INTO processor_inbox(event,intent,kind,object_id,hint_minor,hint_status,state,due_at,received_at,updated_at) VALUES(p_event,p_intent,p_kind,p_object,p_hint_minor,p_hint_status,'queued',p_now,p_now,p_now);
  INSERT INTO processor_inbox_audit(event,generation,transition,reason,at_tick) VALUES(p_event,0,'queued',NULL,p_now);
  RETURN 'queued';
END $fn$;

CREATE FUNCTION claim_inbox(p_now bigint) RETURNS TABLE(event text,intent text,kind text,object_id text,hint_minor bigint,hint_status text,generation integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE job processor_inbox%ROWTYPE;
BEGIN
  PERFORM inbox_tick(p_now);
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  -- Exhausted crashed leases enter the same durable attention queue as explicit errors.
  FOR job IN SELECT * FROM processor_inbox i WHERE i.state='leased' AND i.lease_until<=p_now AND i.tries>=3 LOOP
    UPDATE processor_inbox i SET state='manual_review',reason='lease_expired',lease_until=NULL,updated_at=p_now WHERE i.event=job.event;
    INSERT INTO processor_inbox_audit(event,generation,transition,reason,at_tick) VALUES(job.event,job.generation,'manual_review','lease_expired',p_now);
  END LOOP;
  SELECT * INTO job FROM processor_inbox i
    WHERE (i.state IN ('queued','retry') AND i.due_at<=p_now OR i.state='leased' AND i.lease_until<=p_now) AND i.tries<3
    ORDER BY i.due_at,i.event LIMIT 1;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE processor_inbox i SET state='leased',tries=i.tries+1,generation=i.generation+1,
    lease_until=p_now+30,updated_at=p_now,reason=NULL WHERE i.event=job.event RETURNING i.* INTO job;
  INSERT INTO processor_inbox_audit(event,generation,transition,reason,at_tick) VALUES(job.event,job.generation,'leased',NULL,p_now);
  RETURN QUERY SELECT job.event,job.intent,job.kind,job.object_id,job.hint_minor,job.hint_status,job.generation;
END $fn$;

CREATE FUNCTION fail_inbox(p_event text,p_generation integer,p_reason text,p_now bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE job processor_inbox%ROWTYPE; next_state text;
BEGIN
  PERFORM inbox_tick(p_now);
  IF p_reason IS NULL OR p_reason NOT IN ('lookup_unavailable','invalid_receipt','awaiting_canonical','apply_rejected') THEN RAISE EXCEPTION 'invalid failure classification'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO job FROM processor_inbox WHERE event=p_event;
  IF NOT FOUND OR job.state<>'leased' OR job.generation IS DISTINCT FROM p_generation OR p_now<job.updated_at OR p_now>=job.lease_until THEN RETURN 'lease_lost'; END IF;
  next_state:=CASE WHEN job.tries>=3 THEN 'manual_review' ELSE 'retry' END;
  UPDATE processor_inbox SET state=next_state,reason=p_reason,lease_until=NULL,due_at=p_now+CASE WHEN job.tries=1 THEN 5 ELSE 10 END,updated_at=p_now WHERE event=p_event;
  INSERT INTO processor_inbox_audit(event,generation,transition,reason,at_tick) VALUES(p_event,p_generation,next_state,p_reason,p_now);
  RETURN next_state;
END $fn$;

CREATE FUNCTION finish_inbox(p_event text,p_generation integer,p_now bigint,p_intent text,p_currency text,p_amount bigint,p_received bigint,p_paid boolean,p_refund bigint,p_charge text,p_review boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE job processor_inbox%ROWTYPE; disposition text; next_state text; why text;
BEGIN
  PERFORM inbox_tick(p_now);
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO job FROM processor_inbox WHERE event=p_event;
  IF NOT FOUND OR job.state<>'leased' OR job.generation IS DISTINCT FROM p_generation OR p_now<job.updated_at OR p_now>=job.lease_until THEN RETURN 'lease_lost'; END IF;
  IF job.intent IS DISTINCT FROM p_intent THEN RAISE EXCEPTION 'attempt binding mismatch'; END IF;
  IF (job.kind='payment_intent.succeeded' OR job.kind LIKE 'charge.%' OR job.kind LIKE 'refund.%') AND p_paid IS NOT TRUE THEN
    RETURN fail_inbox(p_event,p_generation,'awaiting_canonical',p_now);
  END IF;
  IF job.kind='charge.refunded' AND job.object_id IS DISTINCT FROM p_charge THEN RAISE EXCEPTION 'charge binding mismatch'; END IF;
  IF job.kind='charge.refunded' AND (p_refund IS NULL OR p_refund<job.hint_minor) THEN RETURN fail_inbox(p_event,p_generation,'awaiting_canonical',p_now); END IF;
  -- Same transaction: any ledger error rolls back and leaves the lease retryable.
  disposition:=reconcile_processor_snapshot_internal(p_event,p_intent,p_currency,p_amount,p_received,p_paid,p_refund,p_charge,p_review);
  next_state:=CASE WHEN disposition='manual_review' THEN 'manual_review' ELSE 'applied' END;
  why:=CASE WHEN disposition='manual_review' THEN 'payment_review' ELSE NULL END;
  UPDATE processor_inbox SET state=next_state,result=disposition,reason=why,lease_until=NULL,updated_at=p_now WHERE event=p_event;
  INSERT INTO processor_inbox_audit(event,generation,transition,reason,at_tick) VALUES(p_event,p_generation,next_state,why,p_now);
  RETURN disposition;
END $fn$;

CREATE FUNCTION inbox_attention(p_now bigint) RETURNS TABLE(reason text,count bigint,oldest_received bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
BEGIN
  IF p_now IS NULL OR p_now<1 OR p_now>9007199254740000 THEN RAISE EXCEPTION 'invalid fixture clock'; END IF;
  RETURN QUERY SELECT alert.why,count(*),min(alert.received) FROM (
    SELECT i.reason AS why,i.received_at AS received FROM processor_inbox i WHERE i.state='manual_review'
    UNION ALL
    SELECT CASE i.state WHEN 'queued' THEN 'queued_overdue' WHEN 'retry' THEN 'retry_overdue' ELSE 'lease_overdue' END,i.received_at
      FROM processor_inbox i WHERE (i.state IN ('queued','retry') AND i.due_at+30<=p_now) OR (i.state='leased' AND i.lease_until<=p_now)
  ) alert GROUP BY alert.why ORDER BY alert.why;
END $fn$;
CREATE FUNCTION inbox_review_items() RETURNS TABLE(event text,intent text,reason text,tries integer,received_at bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
  SELECT i.event,i.intent,i.reason,i.tries,i.received_at FROM processor_inbox i WHERE i.state='manual_review' ORDER BY i.received_at,i.event
$fn$;
CREATE FUNCTION requeue_inbox(p_event text,p_now bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE job processor_inbox%ROWTYPE;
BEGIN
  PERFORM inbox_tick(p_now);
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO job FROM processor_inbox WHERE event=p_event;
  IF NOT FOUND OR job.state<>'manual_review' OR job.reason NOT IN ('lookup_unavailable','invalid_receipt','awaiting_canonical','apply_rejected','lease_expired') OR p_now<job.updated_at THEN RETURN 'not_reviewable'; END IF;
  UPDATE processor_inbox SET state='queued',tries=0,due_at=p_now,reason=NULL,result=NULL,updated_at=p_now WHERE event=p_event;
  INSERT INTO processor_inbox_audit(event,generation,transition,reason,at_tick) VALUES(p_event,job.generation,'requeued',job.reason,p_now);
  RETURN 'queued';
END $fn$;

-- Earlier direct adapter path stays for legacy fixture regression, never for inbox-managed attempts.
CREATE FUNCTION reconcile_processor_snapshot(p_event text,p_intent text,p_currency text,p_amount bigint,p_received bigint,p_paid boolean,p_refund bigint,p_charge text,p_review boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
BEGIN
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  IF EXISTS(SELECT 1 FROM processor_attempts WHERE order_id=(SELECT order_id FROM processor_attempts WHERE intent=p_intent) AND inbox_only) OR EXISTS(SELECT 1 FROM processor_inbox WHERE event=p_event) THEN RAISE EXCEPTION 'inbox-managed attempt'; END IF;
  RETURN reconcile_processor_snapshot_internal(p_event,p_intent,p_currency,p_amount,p_received,p_paid,p_refund,p_charge,p_review);
END $fn$;

GRANT CREATE ON SCHEMA credit_fixture TO credit_fixture_writer_definer,credit_fixture_reader_definer;
ALTER FUNCTION inbox_tick(bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION enqueue_inbox(text,text,text,text,bigint,text,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION claim_inbox(bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION fail_inbox(text,integer,text,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION finish_inbox(text,integer,bigint,text,text,bigint,bigint,boolean,bigint,text,boolean) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION reconcile_processor_snapshot(text,text,text,bigint,bigint,boolean,bigint,text,boolean) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION inbox_attention(bigint) OWNER TO credit_fixture_reader_definer;
ALTER FUNCTION inbox_review_items() OWNER TO credit_fixture_reader_definer;
ALTER FUNCTION requeue_inbox(text,bigint) OWNER TO credit_fixture_writer_definer;
REVOKE CREATE ON SCHEMA credit_fixture FROM credit_fixture_writer_definer,credit_fixture_reader_definer;
REVOKE ALL ON FUNCTION inbox_tick(bigint),enqueue_inbox(text,text,text,text,bigint,text,bigint),claim_inbox(bigint),fail_inbox(text,integer,text,bigint),finish_inbox(text,integer,bigint,text,text,bigint,bigint,boolean,bigint,text,boolean),reconcile_processor_snapshot(text,text,text,bigint,bigint,boolean,bigint,text,boolean),inbox_attention(bigint),inbox_review_items(),requeue_inbox(text,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION enqueue_inbox(text,text,text,text,bigint,text,bigint) TO credit_fixture_stripeingress;
GRANT EXECUTE ON FUNCTION claim_inbox(bigint),fail_inbox(text,integer,text,bigint),finish_inbox(text,integer,bigint,text,text,bigint,bigint,boolean,bigint,text,boolean) TO credit_fixture_stripereconcile;
GRANT EXECUTE ON FUNCTION reconcile_processor_snapshot(text,text,text,bigint,bigint,boolean,bigint,text,boolean) TO credit_fixture_stripepayment;
GRANT EXECUTE ON FUNCTION inbox_attention(bigint) TO credit_fixture_owner;
GRANT EXECUTE ON FUNCTION inbox_review_items(),requeue_inbox(text,bigint) TO credit_fixture_stripereview;
