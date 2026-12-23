/** Test-only durable transaction contract. No server routes, production migrations or real payment API. */
import { createHmac, timingSafeEqual } from "node:crypto";
import pg from "pg";
import { readFileSync } from "node:fs";
import type { ProcessorSnapshot, VerifiedNotice } from "./stripe-credit-reconciliation.js";
import type { SandboxCreditCheckout, CreditCheckoutView, CreditOffer, CreditPurchase } from "../../apps/research-mcp/src/atlas/credit-checkout.js";
import type { InboxLease, InboxFailure } from "./stripe-credit-inbox.js";
import type { SupplierLease, SupplierReceipt, SupplierFailure } from "./supplier-credit-outbox.js";
import type { ApifyRunCost, ApifyMonthlyCost } from "./apify-cost-observation.js";
type Client=pg.PoolClient;
const roles=["buyer","owner","writerBuyer","payment","worker","stripePayment","stripeIngress","stripeReconcile","stripeReview","stripeCheckout","supplierQueue","supplierWorker","supplierReview","apifyBind","apifyRead"] as const;
type Role=typeof roles[number];
export type Notice={event:string;payment:string};
export type Canonical={payment:string;order:string;account:string;currency:string;amountMinor:number;revision:number;paid:boolean;refundedUnits:number};
type Amounts=Record<string,number>;
// Numeric guards use exact integer credit units, not prices or exchange rates.
function nat(x:unknown):x is number{return typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;}
function positive(x:unknown):x is number{return nat(x)&&x>0;}
function id(x:unknown):x is string{return typeof x==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);}
function amounts(x:unknown):x is Amounts{return !!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length>0&&Object.entries(x).every(([k,v])=>id(k)&&nat(v));}
function n(x:unknown):number{const v=Number(x);if(!nat(v))throw Error("amount outside exact range");return v;}
const schema=`
CREATE SCHEMA credit_fixture;
SET search_path TO credit_fixture,pg_catalog;
-- Each writer updates this singleton, even when the value stays the same. A row lock alone
-- lets an older repeatable-read snapshot miss a committed change to a different order.
CREATE TABLE mutex(id integer PRIMARY KEY CHECK(id=1)); INSERT INTO mutex VALUES(1);
CREATE TABLE orders(seq bigserial UNIQUE,id text PRIMARY KEY,account text NOT NULL,amount bigint NOT NULL CHECK(amount>0),currency text NOT NULL,units bigint NOT NULL CHECK(units>0));
CREATE TABLE payments(id text PRIMARY KEY,order_id text UNIQUE REFERENCES orders(id),revision bigint NOT NULL,paid boolean NOT NULL,refunded bigint NOT NULL CHECK(refunded>=0));
CREATE TABLE notifications(id text PRIMARY KEY,payment text NOT NULL);
CREATE TABLE lots(id text PRIMARY KEY REFERENCES orders(id),spent bigint NOT NULL DEFAULT 0 CHECK(spent>=0),held bigint NOT NULL DEFAULT 0 CHECK(held>=0),revoked bigint NOT NULL DEFAULT 0 CHECK(revoked>=0),review_hold boolean NOT NULL DEFAULT false);
CREATE TABLE providers(id text PRIMARY KEY,cap bigint NOT NULL CHECK(cap>=0),held bigint NOT NULL DEFAULT 0 CHECK(held>=0),spent bigint NOT NULL DEFAULT 0 CHECK(spent>=0));
CREATE TABLE quotes(id text PRIMARY KEY,units bigint NOT NULL CHECK(units>0),holds jsonb NOT NULL);
CREATE TABLE ops(id text PRIMARY KEY,account text NOT NULL,quote text NOT NULL REFERENCES quotes(id),price bigint NOT NULL,holds jsonb NOT NULL,
  dispatched boolean NOT NULL DEFAULT false,abandoned boolean NOT NULL DEFAULT false,closed boolean NOT NULL DEFAULT false,actual jsonb,usable boolean);
CREATE TABLE allocations(op text REFERENCES ops(id),lot text REFERENCES lots(id),units bigint NOT NULL CHECK(units>0),PRIMARY KEY(op,lot));
CREATE TABLE journal(id bigserial PRIMARY KEY,account text NOT NULL,kind text NOT NULL,reference text NOT NULL,details jsonb NOT NULL);
CREATE FUNCTION append_only() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'append-only journal'; END $$;
CREATE TRIGGER immutable_journal BEFORE UPDATE OR DELETE OR TRUNCATE ON journal FOR EACH STATEMENT EXECUTE FUNCTION append_only();
CREATE TABLE role_bindings(subject name PRIMARY KEY,account text NOT NULL);
INSERT INTO role_bindings VALUES('credit_fixture_buyer','role-buyer');
CREATE FUNCTION my_balance() RETURNS TABLE(available bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture AS $sql$
  SELECT COALESCE(sum(GREATEST(o.units-l.spent-l.held-l.revoked,0)),0)::bigint
  FROM credit_fixture.role_bindings b JOIN credit_fixture.orders o ON o.account=b.account
  JOIN credit_fixture.lots l ON l.id=o.id WHERE b.subject=session_user AND NOT l.review_hold
$sql$;
CREATE FUNCTION provider_summary() RETURNS TABLE(id text,cap bigint,held bigint,spent bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,credit_fixture AS $sql$
  SELECT p.id,p.cap,p.held,p.spent FROM credit_fixture.providers p
$sql$;
REVOKE ALL ON FUNCTION my_balance(),provider_summary() FROM PUBLIC;
REVOKE ALL ON SCHEMA credit_fixture FROM PUBLIC;
`;

export class DurableCreditFixture {
  private pool:pg.Pool;
  private port:number;
  private rolePasswords:Record<Role,string>;
  constructor(url:string){
    const u=new URL(url);
    if(u.protocol!=="postgresql:"||u.hostname!=="127.0.0.1"||u.pathname!=="/askrigor_credit_fixture"||u.username!=="credit_fixture"||!u.port||u.search||u.hash||!/^[a-f0-9]{64}$/.test(u.password))
      throw Error("Only isolated loopback synthetic fixture database allowed");
    this.port=Number(u.port);
    // Derived ONLY from random isolated fixture seed; allows actual restricted logins after restart. Not production credentials.
    this.rolePasswords=Object.fromEntries(roles.map(r=>[r,createHmac("sha256",u.password).update("fixture-role:"+r).digest("hex")])) as Record<Role,string>;
    this.pool=new pg.Pool({host:"127.0.0.1",port:this.port,database:"askrigor_credit_fixture",user:"credit_fixture",password:u.password,ssl:false,max:12,connectionTimeoutMillis:3000,statement_timeout:10000});
  }
  async close(){await this.pool.end();}
  async install(){
    await this.pool.query(schema);
    // Real separate fixture logins (not superuser SET ROLE): generated test-only passwords stay in memory.
    for(const kind of roles){
      const role="credit_fixture_"+kind.toLowerCase();
      await this.pool.query("CREATE ROLE "+role+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '"+this.rolePasswords[kind]+"'");
      await this.pool.query("GRANT USAGE ON SCHEMA credit_fixture TO "+role);
    }
    await this.pool.query("SET search_path TO credit_fixture,pg_catalog;\n"+readFileSync(new URL("./durable-credit-writer.sql",import.meta.url),"utf8"));
    await this.pool.query("SET search_path TO credit_fixture,pg_catalog;\n"+readFileSync(new URL("./stripe-credit-reconciliation.sql",import.meta.url),"utf8"));
    await this.pool.query("SET search_path TO credit_fixture,pg_catalog;\n"+readFileSync(new URL("./stripe-credit-inbox.sql",import.meta.url),"utf8"));
    await this.pool.query("SET search_path TO credit_fixture,pg_catalog;\n"+readFileSync(new URL("./atlas-credit-checkout.sql",import.meta.url),"utf8"));
    await this.pool.query("SET search_path TO credit_fixture,pg_catalog;\n"+readFileSync(new URL("./supplier-credit-outbox.sql",import.meta.url),"utf8"));
    await this.pool.query("SET search_path TO credit_fixture,pg_catalog;\n"+readFileSync(new URL("./apify-cost-reconciliation.sql",import.meta.url),"utf8"));
  }
  async withFixtureRole<T>(role:Role,fn:(c:pg.Client)=>Promise<T>){
    if(!roles.includes(role))throw Error("invalid fixture role");
    const c=new pg.Client({host:"127.0.0.1",port:this.port,database:"askrigor_credit_fixture",user:"credit_fixture_"+role.toLowerCase(),
      password:this.rolePasswords[role],ssl:false,connectionTimeoutMillis:3000,statement_timeout:10000});
    await c.connect();
    try{return await fn(c);}finally{await c.end();}
  }
  private async tx<T>(fn:(c:Client)=>Promise<T>):Promise<T>{
    const c=await this.pool.connect();
    try{await c.query("BEGIN");await c.query("SET LOCAL search_path TO credit_fixture,pg_catalog");await c.query("UPDATE mutex SET id=1 WHERE id=1");
      const result=await fn(c);await c.query("COMMIT");return result;
    }catch(e){await c.query("ROLLBACK").catch(()=>undefined);throw e;}finally{c.release();}
  }
  async order(order:string,account:string,amount:number,currency:string,units:number){
    if(!id(order)||!id(account)||!positive(amount)||currency!=="USD"||!positive(units)) throw Error("invalid fixture order");
    await this.tx(async c=>{await c.query("INSERT INTO orders(id,account,amount,currency,units) VALUES($1,$2,$3,$4,$5)",[order,account,amount,currency,units]);});
  }
  async provider(pool:string,cap:number){
    if(!id(pool)||!positive(cap))throw Error("invalid fixture pool");
    await this.tx(async c=>{await c.query("INSERT INTO providers(id,cap) VALUES($1,$2)",[pool,cap]);});
  }
  async quote(quote:string,units:number,holds:Amounts){
    if(!id(quote)||!positive(units)||!amounts(holds)||!Object.values(holds).every(positive))throw Error("invalid fixture quote");
    await this.tx(async c=>{await c.query("INSERT INTO quotes VALUES($1,$2,$3)",[quote,units,JSON.stringify(holds)]);});
  }
  // This is a synthetic HMAC envelope, NOT a Stripe webhook implementation. Revision is a mock canonical monotonic snapshot, NOT a Stripe event ordering claim.
  async notice(envelope:{body:string;signature:string;timestamp:number},secret:string,now:number,lookup:(p:string)=>Promise<Canonical>){
    const {body,signature,timestamp}=envelope;
    if(!nat(timestamp)||!nat(now)||Math.abs(now-timestamp)>300||typeof body!=="string"||body.length>4096||!/^[a-f0-9]{64}$/.test(signature))throw Error("envelope rejected");
    const expected=createHmac("sha256",secret).update(timestamp+"."+body).digest();
    if(!timingSafeEqual(expected,Buffer.from(signature,"hex")))throw Error("signature rejected");
    const notice:Notice=JSON.parse(body);
    if(!id(notice.event)||!id(notice.payment))throw Error("invalid notification");
    const p=await lookup(notice.payment);
    if(!p||p.payment!==notice.payment||!id(p.order)||!id(p.account)||!positive(p.amountMinor)||!positive(p.revision)||typeof p.paid!=="boolean"||!nat(p.refundedUnits)||(!p.paid&&p.refundedUnits!==0))throw Error("canonical data rejected");
    await this.withFixtureRole("payment",async c=>{
      await c.query("SELECT credit_fixture.apply_synthetic_payment($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [notice.event,p.payment,p.order,p.account,p.currency,p.amountMinor,p.revision,p.paid,p.refundedUnits]);
    });
  }
  async registerProcessorAttempt(order:string,intent:string,inboxOnly=false){
    await this.tx(async c=>{
      // A pending synthetic receipt already binds the order. Only a payment from an
      // existing processor attempt on this same order permits another attempt.
      if((await c.query(`SELECT 1 FROM payments p WHERE p.order_id=$1 AND NOT EXISTS
        (SELECT 1 FROM processor_attempts a WHERE a.order_id=p.order_id AND a.intent=p.id)`,[order])).rowCount)
        throw Error("synthetic payment already bound");
      if((await c.query("SELECT 1 FROM processor_attempts WHERE order_id=$1 AND inbox_only<>$2",[order,inboxOnly])).rowCount)throw Error("mixed processor attempt mode");
      await c.query("INSERT INTO processor_attempts(intent,order_id,inbox_only) VALUES($1,$2,$3)",[intent,order,inboxOnly]);
    });
  }
  async applyProcessorSnapshot(p:ProcessorSnapshot){
    return this.withFixtureRole("stripePayment",async c=>(await c.query("SELECT credit_fixture.reconcile_processor_snapshot($1,$2,$3,$4,$5,$6,$7,$8,$9) AS result",
      [p.event,p.intent,p.currency,p.amount,p.received,p.paid,p.refundedMinor,p.charge,p.review])).rows[0].result);
  }
  async enqueueInbox(v:VerifiedNotice,now:number){
    return this.withFixtureRole("stripeIngress",async c=>(await c.query("SELECT credit_fixture.enqueue_inbox($1,$2,$3,$4,$5,$6,$7) AS result",[v.event,v.intent,v.kind,v.objectId,v.hintMinor,v.hintStatus,now])).rows[0].result as string);
  }
  async claimInbox(now:number):Promise<InboxLease|null>{
    return this.withFixtureRole("stripeReconcile",async c=>{const row=(await c.query("SELECT * FROM credit_fixture.claim_inbox($1)",[now])).rows[0];return row?{event:row.event,intent:row.intent,kind:row.kind,objectId:row.object_id,hintMinor:row.hint_minor===null?null:n(row.hint_minor),hintStatus:row.hint_status,generation:row.generation}:null;});
  }
  async failInbox(lease:InboxLease,reason:InboxFailure,now:number){
    return this.withFixtureRole("stripeReconcile",async c=>(await c.query("SELECT credit_fixture.fail_inbox($1,$2,$3,$4) AS result",[lease.event,lease.generation,reason,now])).rows[0].result as string);
  }
  async finishInbox(lease:InboxLease,p:ProcessorSnapshot,now:number){
    if(p.event!==lease.event||p.intent!==lease.intent)throw Error("snapshot/lease mismatch");
    return this.withFixtureRole("stripeReconcile",async c=>(await c.query("SELECT credit_fixture.finish_inbox($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS result",[lease.event,lease.generation,now,p.intent,p.currency,p.amount,p.received,p.paid,p.refundedMinor,p.charge,p.review])).rows[0].result as string);
  }
  async inboxAttention(now:number){return this.withFixtureRole("owner",async c=>(await c.query("SELECT * FROM credit_fixture.inbox_attention($1)",[now])).rows);}
  async inboxReviewItems(){return this.withFixtureRole("stripeReview",async c=>(await c.query("SELECT * FROM credit_fixture.inbox_review_items()")).rows);}
  async requeueInbox(event:string,now:number){return this.withFixtureRole("stripeReview",async c=>(await c.query("SELECT credit_fixture.requeue_inbox($1,$2) AS result",[event,now])).rows[0].result as string);}
  // Test-only inspection of the actual stored rows, not a filtered projection.
  async inboxStoredRows(event:string){return this.tx(async c=>({
    inbox:(await c.query("SELECT * FROM processor_inbox WHERE event=$1",[event])).rows,
    audit:(await c.query("SELECT * FROM processor_inbox_audit WHERE event=$1",[event])).rows
  }));}
  async inboxAudit(event:string){return this.tx(async c=>(await c.query("SELECT generation,transition,reason,actor FROM processor_inbox_audit WHERE event=$1 ORDER BY at_tick,generation",[event])).rows);}
  checkoutRuntime():SandboxCreditCheckout{
    return {mode:"sandbox",start:async(account,request,offer)=>this.withFixtureRole("stripeCheckout",async c=>(await c.query("SELECT credit_fixture.start_checkout($1,$2,$3,$4,$5,$6) AS result",[account,request,offer.id,offer.amountMinor,offer.currency,offer.units])).rows[0].result),
      view:async(account):Promise<CreditCheckoutView>=>this.withFixtureRole("stripeCheckout",async c=>{
        await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
        try{
          const offers=(await c.query("SELECT * FROM credit_fixture.checkout_catalog()")).rows.map(r=>({id:r.id,amountMinor:n(r.amount),currency:r.currency,units:n(r.units)} as CreditOffer));
          const orders=(await c.query("SELECT * FROM credit_fixture.checkout_history($1)",[account])).rows.map(r=>({reference:r.reference,amountMinor:n(r.amount),currency:r.currency,units:n(r.units),status:r.status} as CreditPurchase));
          const available=n((await c.query("SELECT credit_fixture.checkout_balance($1) AS balance",[account])).rows[0].balance);
          await c.query("COMMIT");return {available,offers,orders};
        }catch(error){await c.query("ROLLBACK");throw error;}
      })};
  }
  async checkoutIntentForTest(account:string,request:string):Promise<string>{
    return this.tx(async c=>(await c.query("SELECT intent FROM checkout_purchases WHERE account=$1 AND request=$2",[account,request])).rows[0].intent);
  }
  async queueSupplier(account:string,op:string,quote:string,price:number,now:number){
    if(!id(account)||!id(op)||!id(quote)||!positive(price))throw Error("invalid supplier queue binding");
    return this.withFixtureRole("supplierQueue",async c=>(await c.query("SELECT credit_fixture.queue_supplier($1,$2,$3,$4,$5) AS result",[account,op,quote,price,now])).rows[0].result as string);
  }
  async claimSupplier(now:number,op?:string):Promise<SupplierLease|null>{
    return this.withFixtureRole("supplierWorker",async c=>{
      const r=(await c.query("SELECT * FROM credit_fixture.claim_supplier($1,$2)",[now,op??null])).rows[0];
      return r?{op:r.op,key:r.dispatch_key,generation:r.generation,send:r.send}:null;
    });
  }
  async finishSupplier(lease:SupplierLease,receipt:SupplierReceipt,now:number){
    return this.withFixtureRole("supplierWorker",async c=>(await c.query("SELECT credit_fixture.finish_supplier($1,$2,$3,$4,$5,$6,$7) AS result",[lease.op,lease.generation,receipt.key,receipt.receipt,receipt.usable,JSON.stringify(receipt.actual),now])).rows[0].result as string);
  }
  async failSupplier(lease:SupplierLease,reason:SupplierFailure,now:number){
    return this.withFixtureRole("supplierWorker",async c=>(await c.query("SELECT credit_fixture.fail_supplier($1,$2,$3,$4) AS result",[lease.op,lease.generation,reason,now])).rows[0].result as string);
  }
  async supplierAttention(now:number){return this.withFixtureRole("owner",async c=>(await c.query("SELECT * FROM credit_fixture.supplier_attention($1)",[now])).rows);}
  async requeueSupplier(op:string,now:number){return this.withFixtureRole("supplierReview",async c=>(await c.query("SELECT credit_fixture.requeue_supplier($1,$2) AS result",[op,now])).rows[0].result as string);}
  async apifyQueue(account:string,op:string,quote:string,price:number,tick:number,provider:string,actor:string,starter:string,start:number,end:number,registeredAt:number){
    return this.withFixtureRole("supplierQueue",async c=>(await c.query("SELECT credit_fixture.apify_queue($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS result",[account,op,quote,price,tick,provider,actor,starter,start,end,registeredAt])).rows[0].result as string);
  }
  async apifyAttach(op:string,key:string,run:string,at:number){
    return this.withFixtureRole("apifyBind",async c=>(await c.query("SELECT credit_fixture.apify_attach($1,$2,$3,$4) AS result",[op,key,run,at])).rows[0].result as string);
  }
  async apifyObserveRun(op:string,r:ApifyRunCost,readAt:number){
    return this.withFixtureRole("apifyRead",async c=>(await c.query("SELECT credit_fixture.apify_observe_run($1,$2,$3,$4,$5,$6,$7,$8,$9) AS result",[op,r.run,r.actor,r.starter,readAt,r.status,r.startedAt,r.finishedAt,r.cost])).rows[0].result as string);
  }
  async apifyObserveMissing(op:string,run:string,readAt:number){
    return this.withFixtureRole("apifyRead",async c=>(await c.query("SELECT credit_fixture.apify_observe_run($1,$2,NULL,NULL,$3,NULL,NULL,NULL,NULL) AS result",[op,run,readAt])).rows[0].result as string);
  }
  async apifyObserveMonth(provider:string,m:ApifyMonthlyCost,readAt:number){
    return this.withFixtureRole("apifyRead",async c=>(await c.query("SELECT credit_fixture.apify_observe_month($1,$2,$3,$4,$5) AS result",[provider,m.start,m.end,readAt,m.cost])).rows[0].result as string);
  }
  async apifyBoundReads(provider:string,start:number,end:number):Promise<{op:string;run:string}[]>{
    return this.withFixtureRole("apifyRead",async c=>(await c.query("SELECT * FROM credit_fixture.apify_bound_reads($1,$2,$3)",[provider,start,end])).rows);
  }
  async apifyLatest(provider:string,start:number,end:number){
    return this.withFixtureRole("owner",async c=>(await c.query("SELECT * FROM credit_fixture.apify_latest_runs($1,$2,$3)",[provider,start,end])).rows);
  }
  async apifyVariance(provider:string,start:number,end:number){
    return this.withFixtureRole("owner",async c=>(await c.query("SELECT * FROM credit_fixture.apify_cycle_variance($1,$2,$3)",[provider,start,end])).rows);
  }
  private async reserveTx(c:Client,account:string,op:string,quote:string,price:number){
    if(!positive(price)||!id(account)||!id(op)||!id(quote))throw Error("quote mismatch");
    return (await c.query("SELECT credit_fixture.reserve_internal($1,$2,$3,$4) AS result",[account,op,quote,price])).rows[0].result;
  }
  async reserve(account:string,op:string,quote:string,price:number){return this.tx(c=>this.reserveTx(c,account,op,quote,price));}
  async dispatch(account:string,id:string){return this.tx(async c=>(await c.query("SELECT credit_fixture.worker_claim($1,$2) AS ok",[account,id])).rows[0].ok);}
  async abandon(account:string,id:string){await this.tx(c=>c.query("SELECT credit_fixture.abandon_internal($1,$2)",[account,id]));}
  async finish(account:string,id:string,usable:boolean,actual:Amounts){
    if(typeof usable!=="boolean"||!amounts(actual))throw Error("invalid settlement");
    await this.tx(c=>c.query("SELECT credit_fixture.worker_finish($1,$2,$3,$4)",[account,id,usable,JSON.stringify(actual)]));
  }
  async balance(account:string){return this.tx(async c=>n((await c.query("SELECT COALESCE(sum(GREATEST(o.units-l.spent-l.held-l.revoked,0)),0) AS total FROM lots l JOIN orders o ON o.id=l.id WHERE o.account=$1 AND NOT l.review_hold",[account])).rows[0].total));}
  async debt(account:string){return this.tx(async c=>n((await c.query("SELECT COALESCE(sum(GREATEST(l.spent+l.revoked-o.units,0)),0) AS total FROM lots l JOIN orders o ON o.id=l.id WHERE o.account=$1",[account])).rows[0].total));}
  async poolView(id:string){return this.tx(async c=>{const p=(await c.query("SELECT held,spent FROM providers WHERE id=$1",[id])).rows[0];return{held:n(p.held),spent:n(p.spent)};});}
  async journalCount(account:string,kind:string){return this.tx(async c=>n((await c.query("SELECT count(*) AS total FROM journal WHERE account=$1 AND kind=$2",[account,kind])).rows[0].total));}
  async tryJournalEdit(){await this.tx(async c=>{await c.query("DELETE FROM journal WHERE false");});}
  async abortBeforeCommit(account:string,op:string,quote:string){
    // Release a destroyed connection with an open, uncommitted transaction; PostgreSQL must roll it back.
    const c=await this.pool.connect();
    try{await c.query("BEGIN");await c.query("SET LOCAL search_path TO credit_fixture,pg_catalog");await c.query("UPDATE mutex SET id=1 WHERE id=1");await this.reserveTx(c,account,op,quote,30);}
    finally{c.release(true);}
  }
}
