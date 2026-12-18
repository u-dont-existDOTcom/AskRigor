-- Offline fixture catalog; prices and units are invented examples, not merchant terms.
CREATE TABLE checkout_offers(id text PRIMARY KEY,amount bigint NOT NULL CHECK(amount>0),currency text NOT NULL,units bigint NOT NULL CHECK(units>0));
INSERT INTO checkout_offers VALUES('fixture_small_v1',100,'USD',40),('fixture_large_v1',200,'USD',100);
CREATE TABLE checkout_purchases(
  account text NOT NULL,request text NOT NULL,offer text NOT NULL REFERENCES checkout_offers(id),order_id text UNIQUE NOT NULL REFERENCES orders(id),
  intent text UNIQUE NOT NULL REFERENCES processor_attempts(intent),PRIMARY KEY(account,request)
);
GRANT SELECT ON checkout_offers,checkout_purchases TO credit_fixture_writer_definer,credit_fixture_reader_definer;
GRANT INSERT ON checkout_purchases,orders,processor_attempts TO credit_fixture_writer_definer;
GRANT USAGE ON SEQUENCE orders_seq_seq TO credit_fixture_writer_definer;
GRANT SELECT ON processor_attempts,payments TO credit_fixture_reader_definer;

CREATE FUNCTION start_checkout(p_account text,p_request text,p_offer text,p_price bigint,p_currency text,p_units bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
DECLARE q checkout_offers%ROWTYPE; old checkout_purchases%ROWTYPE; o orders%ROWTYPE; ref text; pi text;
BEGIN
  IF p_account IS NULL OR p_account !~ '^[a-f0-9]{64}$' OR p_request IS NULL OR p_request !~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$' OR p_offer IS NULL OR p_price IS NULL OR p_price<1 OR p_currency IS NULL OR p_units IS NULL OR p_units<1 THEN RAISE EXCEPTION 'invalid checkout binding'; END IF;
  PERFORM id FROM mutex WHERE id=1 FOR UPDATE;
  SELECT * INTO old FROM checkout_purchases WHERE account=p_account AND request=p_request;
  IF FOUND THEN
    SELECT * INTO o FROM orders WHERE id=old.order_id;
    IF old.offer<>p_offer OR o.amount<>p_price OR o.currency<>p_currency OR o.units<>p_units THEN RETURN 'conflict'; END IF;
    RETURN 'duplicate';
  END IF;
  SELECT * INTO q FROM checkout_offers WHERE id=p_offer;
  IF NOT FOUND OR q.amount<>p_price OR q.currency<>p_currency OR q.units<>p_units THEN RETURN 'invalid_offer'; END IF;
  -- A synthetic deterministic lifecycle, NOT the creation of a real external processor intent.
  ref:='co_'||replace(gen_random_uuid()::text,'-','');
  pi:='pi_checkout_'||substring(ref from 4);
  INSERT INTO orders(id,account,amount,currency,units) VALUES(ref,p_account,q.amount,q.currency,q.units);
  INSERT INTO processor_attempts(intent,order_id,inbox_only) VALUES(pi,ref,true);
  INSERT INTO checkout_purchases VALUES(p_account,p_request,p_offer,ref,pi);
  RETURN 'created';
END $fn$;

CREATE FUNCTION checkout_catalog() RETURNS TABLE(id text,amount bigint,currency text,units bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
  SELECT id,amount,currency,units FROM checkout_offers ORDER BY amount,id
$fn$;
CREATE FUNCTION checkout_balance(p_account text) RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
  SELECT COALESCE(sum(GREATEST(o.units-l.spent-l.held-l.revoked,0)),0)::bigint
  FROM orders o JOIN lots l ON o.id=l.id WHERE o.account=p_account AND NOT l.review_hold
$fn$;
CREATE FUNCTION checkout_history(p_account text) RETURNS TABLE(reference text,amount bigint,currency text,units bigint,status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture,pg_temp AS $fn$
  SELECT o.id,o.amount,o.currency,o.units,
    CASE WHEN pa.review_reason IS NOT NULL OR l.review_hold OR EXISTS(SELECT 1 FROM processor_inbox i WHERE i.intent=pa.intent AND i.state='manual_review')
      THEN 'review' WHEN l.id IS NULL THEN 'pending' WHEN pa.refunded_minor>=o.amount THEN 'refunded' WHEN pa.refunded_minor>0 THEN 'partially_refunded' ELSE 'credited' END
    FROM checkout_purchases cp JOIN orders o ON o.id=cp.order_id AND o.account=cp.account JOIN processor_attempts pa ON pa.intent=cp.intent
    LEFT JOIN lots l ON l.id=o.id WHERE cp.account=p_account ORDER BY o.seq DESC
$fn$;
GRANT CREATE ON SCHEMA credit_fixture TO credit_fixture_writer_definer,credit_fixture_reader_definer;
ALTER FUNCTION start_checkout(text,text,text,bigint,text,bigint) OWNER TO credit_fixture_writer_definer;
ALTER FUNCTION checkout_catalog() OWNER TO credit_fixture_reader_definer;
ALTER FUNCTION checkout_balance(text) OWNER TO credit_fixture_reader_definer;
ALTER FUNCTION checkout_history(text) OWNER TO credit_fixture_reader_definer;
REVOKE CREATE ON SCHEMA credit_fixture FROM credit_fixture_writer_definer,credit_fixture_reader_definer;
REVOKE ALL ON FUNCTION start_checkout(text,text,text,bigint,text,bigint),checkout_catalog(),checkout_balance(text),checkout_history(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION start_checkout(text,text,text,bigint,text,bigint),checkout_catalog(),checkout_balance(text),checkout_history(text) TO credit_fixture_stripecheckout;
