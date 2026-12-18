-- Disposable PostgreSQL contract only; no production migration, user or processor.
CREATE ROLE credit_fixture_reader_definer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
CREATE ROLE credit_fixture_writer_definer NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
GRANT USAGE, CREATE ON SCHEMA credit_fixture TO credit_fixture_reader_definer, credit_fixture_writer_definer;
GRANT SELECT ON role_bindings,orders,lots,providers TO credit_fixture_reader_definer;
ALTER FUNCTION my_balance() OWNER TO credit_fixture_reader_definer;
ALTER FUNCTION provider_summary() OWNER TO credit_fixture_reader_definer;
GRANT SELECT ON role_bindings,orders,quotes,mutex,providers,lots,payments,notifications,ops,allocations TO credit_fixture_writer_definer;
GRANT UPDATE ON mutex,providers,lots,payments,ops TO credit_fixture_writer_definer;
GRANT INSERT ON lots,payments,notifications,ops,allocations,journal TO credit_fixture_writer_definer;
GRANT USAGE ON SEQUENCE journal_id_seq TO credit_fixture_writer_definer;
INSERT INTO role_bindings VALUES('credit_fixture_writerbuyer','writer-buyer');

CREATE FUNCTION reserve_internal(p_account text,p_op text,p_quote text,p_price bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE q quotes%ROWTYPE; old ops%ROWTYPE; l record; h record; pool providers%ROWTYPE;
  needed bigint:=p_price; take bigint; allocation jsonb:='[]';
BEGIN
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO q FROM quotes WHERE id=p_quote;
  IF NOT FOUND OR p_price IS NULL OR p_price<1 OR p_price>9007199254740991 OR q.units<>p_price OR p_op IS NULL OR p_op !~ '^[a-zA-Z0-9_-]{1,100}$' OR p_account IS NULL THEN RAISE EXCEPTION 'quote mismatch'; END IF;
  SELECT * INTO old FROM ops WHERE id=p_op;
  IF FOUND THEN
    IF old.account<>p_account OR old.quote<>p_quote OR old.price<>p_price THEN RAISE EXCEPTION 'operation binding collision'; END IF;
    RETURN 'duplicate';
  END IF;
  FOR h IN SELECT key,value FROM jsonb_each_text(q.holds) LOOP
    SELECT * INTO pool FROM providers WHERE id=h.key;
    IF NOT FOUND OR pool.held::numeric+pool.spent+h.value::bigint>pool.cap THEN RAISE EXCEPTION 'insufficient provider capacity'; END IF;
  END LOOP;
  INSERT INTO ops(id,account,quote,price,holds) VALUES(p_op,p_account,p_quote,p_price,q.holds);
  FOR l IN SELECT lots.*,orders.units FROM lots JOIN orders ON orders.id=lots.id WHERE account=p_account ORDER BY orders.seq LOOP
    take:=LEAST(needed,GREATEST(0,l.units-l.spent-l.revoked-l.held));
    IF take>0 THEN
      INSERT INTO allocations VALUES(p_op,l.id,take);
      UPDATE lots SET held=held+take WHERE id=l.id;
      allocation:=allocation||jsonb_build_array(jsonb_build_object('id',l.id,'units',take));
      needed:=needed-take;
    END IF;
    EXIT WHEN needed=0;
  END LOOP;
  IF needed<>0 THEN RAISE EXCEPTION 'insufficient customer credits'; END IF;
  FOR h IN SELECT key,value FROM jsonb_each_text(q.holds) LOOP
    UPDATE providers SET held=held+h.value::bigint WHERE id=h.key;
  END LOOP;
  INSERT INTO journal(account,kind,reference,details) VALUES(p_account,'reserve',p_op,jsonb_build_object('price',p_price,'holds',q.holds,'allocations',allocation));
  RETURN 'reserved';
END $fn$;

CREATE FUNCTION abandon_internal(p_account text,p_op text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE o ops%ROWTYPE; h record;
BEGIN
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO o FROM ops WHERE id=p_op AND account=p_account;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid operation'; END IF;
  IF o.closed OR o.abandoned THEN RETURN; END IF;
  UPDATE lots l SET held=l.held-a.units FROM allocations a WHERE a.op=p_op AND a.lot=l.id;
  IF NOT o.dispatched THEN
    FOR h IN SELECT key,value FROM jsonb_each_text(o.holds) LOOP
      UPDATE providers SET held=held-h.value::bigint WHERE id=h.key;
    END LOOP;
  END IF;
  UPDATE ops SET abandoned=true,closed=NOT dispatched WHERE id=p_op;
  INSERT INTO journal(account,kind,reference,details) VALUES(p_account,'abandon',p_op,jsonb_build_object('providerUncertain',o.dispatched));
END $fn$;

CREATE FUNCTION buyer_reserve(p_op text,p_quote text,p_price bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE a text;
BEGIN
  SELECT account INTO STRICT a FROM role_bindings WHERE subject=session_user;
  RETURN reserve_internal(a,p_op,p_quote,p_price);
END $fn$;

CREATE FUNCTION buyer_cancel(p_op text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE a text;
BEGIN
  SELECT account INTO STRICT a FROM role_bindings WHERE subject=session_user;
  PERFORM abandon_internal(a,p_op);
END $fn$;

CREATE FUNCTION worker_claim(p_account text,p_op text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE o ops%ROWTYPE;
BEGIN
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO o FROM ops WHERE id=p_op AND account=p_account;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid operation'; END IF;
  IF o.dispatched OR o.abandoned OR o.closed THEN RETURN false; END IF;
  UPDATE ops SET dispatched=true WHERE id=p_op;
  INSERT INTO journal(account,kind,reference,details) VALUES(p_account,'dispatch',p_op,'{}');
  RETURN true;
END $fn$;

CREATE FUNCTION worker_finish(p_account text,p_op text,p_usable boolean,p_actual jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE o ops%ROWTYPE; h record; pool providers%ROWTYPE; val numeric;
BEGIN
  IF p_usable IS NULL OR p_actual IS NULL OR jsonb_typeof(p_actual)<>'object' OR p_actual='{}'::jsonb THEN RAISE EXCEPTION 'invalid settlement'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO o FROM ops WHERE id=p_op AND account=p_account;
  IF NOT FOUND THEN RAISE EXCEPTION 'invalid operation'; END IF;
  IF o.closed THEN
    IF o.actual=p_actual AND o.usable=p_usable THEN RETURN; END IF;
    RAISE EXCEPTION 'conflicting or undispatched completion';
  END IF;
  IF NOT o.dispatched OR NOT (o.holds ?& ARRAY(SELECT jsonb_object_keys(p_actual))) OR NOT (p_actual ?& ARRAY(SELECT jsonb_object_keys(o.holds))) THEN RAISE EXCEPTION 'incomplete actuals'; END IF;
  FOR h IN SELECT key,value FROM jsonb_each(p_actual) LOOP
    IF jsonb_typeof(h.value)<>'number' THEN RAISE EXCEPTION 'invalid settlement'; END IF;
    val:=h.value::numeric;
    IF val<0 OR val>9007199254740991 OR trunc(val)<>val THEN RAISE EXCEPTION 'invalid settlement'; END IF;
    SELECT * INTO pool FROM providers WHERE id=h.key;
    IF NOT FOUND OR pool.spent::numeric+val>9007199254740991 THEN RAISE EXCEPTION 'provider cost overflow'; END IF;
    UPDATE providers SET held=held-(o.holds->>h.key)::bigint,spent=spent+val::bigint WHERE id=h.key;
  END LOOP;
  IF NOT o.abandoned THEN
    UPDATE lots l SET held=l.held-a.units,spent=l.spent+CASE WHEN p_usable THEN a.units ELSE 0 END FROM allocations a WHERE a.op=p_op AND a.lot=l.id;
  END IF;
  UPDATE ops SET closed=true,actual=p_actual,usable=p_usable WHERE id=p_op;
  INSERT INTO journal(account,kind,reference,details) VALUES(p_account,'settle',p_op,jsonb_build_object('actual',p_actual,'charged',CASE WHEN p_usable AND NOT o.abandoned THEN o.price ELSE 0 END));
END $fn$;

CREATE FUNCTION apply_verified_payment(p_event text,p_payment text,p_order text,p_account text,p_currency text,p_amount bigint,p_revision bigint,p_paid boolean,p_refunded bigint) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE ord orders%ROWTYPE; prior payments%ROWTYPE; prior_event text; affected record; has_prior boolean;
BEGIN
  IF p_event IS NULL OR p_event !~ '^[a-zA-Z0-9_-]{1,100}$' OR p_payment IS NULL OR p_payment !~ '^[a-zA-Z0-9_-]{1,100}$' OR p_order IS NULL OR p_account IS NULL OR p_currency IS NULL OR p_amount IS NULL OR p_amount<1 OR p_amount>9007199254740991 OR p_revision IS NULL OR p_revision<1 OR p_revision>9007199254740991 OR p_paid IS NULL OR p_refunded IS NULL OR p_refunded<0 OR (NOT p_paid AND p_refunded<>0) THEN RAISE EXCEPTION 'canonical data rejected'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO ord FROM orders WHERE id=p_order;
  IF NOT FOUND OR ord.account<>p_account OR ord.currency<>p_currency OR ord.amount<>p_amount OR p_refunded>ord.units THEN RAISE EXCEPTION 'order mismatch'; END IF;
  SELECT payment INTO prior_event FROM notifications WHERE id=p_event;
  IF FOUND AND prior_event<>p_payment THEN RAISE EXCEPTION 'event collision'; END IF;
  IF EXISTS(SELECT 1 FROM payments WHERE (id=p_payment AND order_id<>p_order) OR (order_id=p_order AND id<>p_payment)) THEN RAISE EXCEPTION 'payment binding collision'; END IF;
  SELECT * INTO prior FROM payments WHERE id=p_payment;
  has_prior:=FOUND;
  IF has_prior AND prior.revision=p_revision AND (prior.paid<>p_paid OR prior.refunded<>p_refunded) THEN RAISE EXCEPTION 'same revision conflict'; END IF;
  INSERT INTO notifications VALUES(p_event,p_payment) ON CONFLICT DO NOTHING;
  IF has_prior AND p_revision<=prior.revision THEN RETURN; END IF;
  IF has_prior AND ((prior.paid AND NOT p_paid) OR p_refunded<prior.refunded) THEN RAISE EXCEPTION 'nonmonotonic canonical state'; END IF;
  INSERT INTO payments VALUES(p_payment,p_order,p_revision,p_paid,p_refunded)
    ON CONFLICT(id) DO UPDATE SET revision=EXCLUDED.revision,paid=EXCLUDED.paid,refunded=EXCLUDED.refunded;
  IF p_paid AND (NOT has_prior OR NOT prior.paid) THEN
    IF (SELECT COALESCE(sum(o.units),0) FROM lots l JOIN orders o ON o.id=l.id WHERE o.account=p_account)+ord.units>9007199254740991 THEN RAISE EXCEPTION 'aggregate overflow'; END IF;
    INSERT INTO lots(id) VALUES(p_order);
    INSERT INTO journal(account,kind,reference,details) VALUES(p_account,'grant',p_order,jsonb_build_object('units',ord.units));
  END IF;
  IF p_paid AND p_refunded>COALESCE(prior.refunded,0) THEN
    FOR affected IN SELECT o.account,o.id FROM allocations a JOIN ops o ON a.op=o.id WHERE a.lot=p_order AND NOT o.closed AND NOT o.abandoned LOOP
      PERFORM abandon_internal(affected.account,affected.id);
    END LOOP;
    UPDATE lots SET revoked=p_refunded WHERE id=p_order;
    INSERT INTO journal(account,kind,reference,details) VALUES(p_account,'reversal',p_order,jsonb_build_object('cumulativeRevoked',p_refunded));
  END IF;
END $fn$;

ALTER FUNCTION reserve_internal(text,text,text,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION abandon_internal(text,text) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION buyer_reserve(text,text,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION buyer_cancel(text) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION worker_claim(text,text) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION worker_finish(text,text,boolean,jsonb) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION apply_verified_payment(text,text,text,text,text,bigint,bigint,boolean,bigint) OWNER TO credit_fixture_writer_definer;
REVOKE CREATE ON SCHEMA credit_fixture FROM credit_fixture_reader_definer,credit_fixture_writer_definer;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA credit_fixture FROM PUBLIC;
GRANT EXECUTE ON FUNCTION my_balance() TO credit_fixture_buyer,credit_fixture_writerbuyer;
GRANT EXECUTE ON FUNCTION provider_summary() TO credit_fixture_owner;
GRANT EXECUTE ON FUNCTION buyer_reserve(text,text,bigint),buyer_cancel(text) TO credit_fixture_buyer,credit_fixture_writerbuyer;
GRANT EXECUTE ON FUNCTION worker_claim(text,text),worker_finish(text,text,boolean,jsonb) TO credit_fixture_worker;
GRANT EXECUTE ON FUNCTION apply_verified_payment(text,text,text,text,text,bigint,bigint,boolean,bigint) TO credit_fixture_payment;
