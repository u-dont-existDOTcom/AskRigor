-- Test-only authoritative snapshot reconciliation; zero real processor API calls.
CREATE TABLE processor_attempts(
  intent text PRIMARY KEY CHECK(intent ~ '^pi_[a-zA-Z0-9_]+$'),order_id text NOT NULL REFERENCES orders(id),
  inbox_only boolean NOT NULL DEFAULT false,charge text UNIQUE,refunded_minor bigint NOT NULL DEFAULT 0 CHECK(refunded_minor>=0),review_reason text
);
CREATE TABLE processor_events(event text PRIMARY KEY,intent text NOT NULL REFERENCES processor_attempts(intent));
GRANT SELECT,INSERT ON processor_events TO credit_fixture_writer_definer;
GRANT SELECT,UPDATE ON processor_attempts TO credit_fixture_writer_definer;

CREATE FUNCTION reconcile_processor_snapshot_internal(p_event text,p_intent text,p_currency text,p_amount bigint,p_received bigint,p_paid boolean,p_refund bigint,p_charge text,p_review boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE a processor_attempts%ROWTYPE; o orders%ROWTYPE; prior payments%ROWTYPE; prior_event text; affected record; rev bigint; units bigint;
BEGIN
  IF p_event IS NULL OR p_event !~ '^evt_[a-zA-Z0-9_]{1,96}$' OR p_intent IS NULL OR p_intent !~ '^pi_[a-zA-Z0-9_]{1,97}$'
    OR p_currency IS NULL OR p_amount IS NULL OR p_amount<1 OR p_amount>9007199254740991 OR p_received IS NULL OR p_received<0 OR p_received>p_amount OR p_paid IS NULL
    OR p_refund IS NULL OR p_refund<0 OR p_refund>p_amount OR p_review IS NULL
    OR (p_paid AND (p_received<>p_amount OR p_charge IS NULL OR p_charge !~ '^ch_[a-zA-Z0-9_]{1,97}$'))
    OR (NOT p_paid AND (p_charge IS NOT NULL OR p_refund<>0 OR p_review)) THEN RAISE EXCEPTION 'invalid processor snapshot'; END IF;
  UPDATE mutex SET id=1 WHERE id=1;
  SELECT * INTO a FROM processor_attempts WHERE intent=p_intent;
  IF NOT FOUND THEN RAISE EXCEPTION 'unregistered processor attempt'; END IF;
  SELECT * INTO o FROM orders WHERE id=a.order_id;
  IF o.currency<>p_currency OR o.amount<>p_amount THEN RAISE EXCEPTION 'order mismatch'; END IF;
  SELECT intent INTO prior_event FROM processor_events WHERE event=p_event;
  IF FOUND AND prior_event<>p_intent THEN RAISE EXCEPTION 'event collision'; END IF;
  INSERT INTO processor_events VALUES(p_event,p_intent) ON CONFLICT DO NOTHING;
  SELECT * INTO prior FROM payments WHERE order_id=o.id;
  IF a.review_reason IS NOT NULL THEN RETURN 'manual_review'; END IF;
  IF NOT p_paid THEN RETURN CASE WHEN prior.id=p_intent THEN 'stale' ELSE 'pending' END; END IF;
  IF a.charge IS NOT NULL AND a.charge<>p_charge THEN RAISE EXCEPTION 'charge binding collision'; END IF;
  IF EXISTS(SELECT 1 FROM processor_attempts WHERE charge=p_charge AND intent<>p_intent) THEN RAISE EXCEPTION 'charge binding collision'; END IF;
  IF (prior.id IS NOT NULL AND prior.id<>p_intent) OR (prior.id IS NULL AND EXISTS(SELECT 1 FROM processor_attempts WHERE order_id=o.id AND intent<>p_intent AND charge IS NOT NULL)) THEN
    UPDATE processor_attempts SET charge=p_charge,review_reason='second_successful_attempt' WHERE intent=p_intent;
    RETURN 'manual_review';
  END IF;
  IF p_review THEN
    UPDATE processor_attempts SET charge=p_charge,review_reason='dispute' WHERE intent=p_intent;
    IF prior.id=p_intent THEN
      FOR affected IN SELECT op.account,op.id FROM allocations al JOIN ops op ON al.op=op.id WHERE al.lot=o.id AND NOT op.closed AND NOT op.abandoned LOOP
        PERFORM abandon_internal(affected.account,affected.id);
      END LOOP;
      UPDATE lots SET review_hold=true WHERE id=o.id;
      INSERT INTO journal(account,kind,reference,details) VALUES(o.account,'review_hold',o.id,jsonb_build_object('reason','dispute'));
    END IF;
    RETURN 'manual_review';
  END IF;
  -- Completed refunds only: older snapshots cannot decrease the recorded money or resurrect credits.
  IF p_refund<a.refunded_minor THEN RETURN 'stale'; END IF;
  IF prior.id=p_intent AND p_refund=a.refunded_minor THEN RETURN 'unchanged'; END IF;
  -- Floor cumulative proportion (not individual refunds), exact numeric arithmetic; full refund maps to every unit.
  units:=div(o.units::numeric*p_refund::numeric,o.amount::numeric)::bigint;
  rev:=COALESCE(prior.revision,0)+1; -- internal transaction sequence, NOT provider event order
  PERFORM apply_verified_payment(p_event,p_intent,o.id,o.account,p_currency,p_amount,rev,true,units);
  UPDATE processor_attempts SET charge=p_charge,refunded_minor=p_refund WHERE intent=p_intent;
  RETURN CASE WHEN prior.id IS NULL THEN 'granted' ELSE 'refund' END;
END $fn$;

GRANT CREATE ON SCHEMA credit_fixture TO credit_fixture_writer_definer;
ALTER FUNCTION reconcile_processor_snapshot_internal(text,text,text,bigint,bigint,boolean,bigint,text,boolean) OWNER TO credit_fixture_writer_definer;
REVOKE CREATE ON SCHEMA credit_fixture FROM credit_fixture_writer_definer;
REVOKE ALL ON FUNCTION reconcile_processor_snapshot_internal(text,text,text,bigint,bigint,boolean,bigint,text,boolean) FROM PUBLIC;
-- Reconciliation helper is private; only adapter-specific entry points can call it.

-- Keep the old mock envelope regression route, but prevent it bypassing the new
-- processor-managed order boundary. The underlying ledger helper stays private.
CREATE FUNCTION apply_synthetic_payment(p_event text,p_payment text,p_order text,p_account text,p_currency text,p_amount bigint,p_revision bigint,p_paid boolean,p_refunded bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
BEGIN
  UPDATE mutex SET id=1 WHERE id=1;
  IF EXISTS(SELECT 1 FROM processor_attempts WHERE order_id=p_order) THEN RAISE EXCEPTION 'processor-managed order'; END IF;
  -- The two adapters share notification and payment keys, including pending receipts.
  -- Reserve the processor namespaces even before an intent or event is registered.
  IF starts_with(p_event,'evt_') OR starts_with(p_payment,'pi_') THEN RAISE EXCEPTION 'reserved processor identifier'; END IF;
  PERFORM apply_verified_payment(p_event,p_payment,p_order,p_account,p_currency,p_amount,p_revision,p_paid,p_refunded);
END $fn$;
GRANT CREATE ON SCHEMA credit_fixture TO credit_fixture_writer_definer;
ALTER FUNCTION apply_synthetic_payment(text,text,text,text,text,bigint,bigint,boolean,bigint) OWNER TO credit_fixture_writer_definer;
REVOKE CREATE ON SCHEMA credit_fixture FROM credit_fixture_writer_definer;
REVOKE ALL ON FUNCTION apply_synthetic_payment(text,text,text,text,text,bigint,bigint,boolean,bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION apply_synthetic_payment(text,text,text,text,text,bigint,bigint,boolean,bigint) TO credit_fixture_payment;
