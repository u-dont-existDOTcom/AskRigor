/** Test-only durable transaction contract. No server routes, production migrations or real payment API. */
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import pg from "pg";
type Client=pg.PoolClient;
export type Notice={event:string;payment:string};
export type Canonical={payment:string;order:string;account:string;currency:string;amountMinor:number;revision:number;paid:boolean;refundedUnits:number};
type Amounts=Record<string,number>;
// Numeric guards use exact integer credit units, not prices or exchange rates.
function nat(x:unknown):x is number{return typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;}
function positive(x:unknown):x is number{return nat(x)&&x>0;}
function id(x:unknown):x is string{return typeof x==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);}
function amounts(x:unknown):x is Amounts{return !!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length>0&&Object.entries(x).every(([k,v])=>id(k)&&nat(v));}
function identical(a:Amounts,b:Amounts){return Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>Object.hasOwn(b,k)&&b[k]===v);}
function n(x:unknown):number{const v=Number(x);if(!nat(v))throw Error("amount outside exact range");return v;}
const schema=`
CREATE SCHEMA credit_fixture;
SET search_path TO credit_fixture,pg_catalog;
CREATE TABLE mutex(id integer PRIMARY KEY CHECK(id=1)); INSERT INTO mutex VALUES(1);
CREATE TABLE orders(seq bigserial UNIQUE,id text PRIMARY KEY,account text NOT NULL,amount bigint NOT NULL CHECK(amount>0),currency text NOT NULL,units bigint NOT NULL CHECK(units>0));
CREATE TABLE payments(id text PRIMARY KEY,order_id text UNIQUE REFERENCES orders(id),revision bigint NOT NULL,paid boolean NOT NULL,refunded bigint NOT NULL CHECK(refunded>=0));
CREATE TABLE notifications(id text PRIMARY KEY,payment text NOT NULL);
CREATE TABLE lots(id text PRIMARY KEY REFERENCES orders(id),spent bigint NOT NULL DEFAULT 0 CHECK(spent>=0),held bigint NOT NULL DEFAULT 0 CHECK(held>=0),revoked bigint NOT NULL DEFAULT 0 CHECK(revoked>=0));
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
  JOIN credit_fixture.lots l ON l.id=o.id WHERE b.subject=session_user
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
  private rolePasswords={buyer:randomBytes(32).toString("hex"),owner:randomBytes(32).toString("hex")};
  constructor(url:string){
    const u=new URL(url);
    if(u.protocol!=="postgresql:"||u.hostname!=="127.0.0.1"||u.pathname!=="/askrigor_credit_fixture"||u.username!=="credit_fixture"||!u.port||u.search||u.hash||!/^[a-f0-9]{64}$/.test(u.password))
      throw Error("Only isolated loopback synthetic fixture database allowed");
    this.port=Number(u.port);
    this.pool=new pg.Pool({host:"127.0.0.1",port:this.port,database:"askrigor_credit_fixture",user:"credit_fixture",password:u.password,ssl:false,max:12,connectionTimeoutMillis:3000,statement_timeout:10000});
  }
  async close(){await this.pool.end();}
  async install(){
    await this.pool.query(schema);
    // Real separate fixture logins (not superuser SET ROLE): generated test-only passwords stay in memory.
    for(const kind of ["buyer","owner"] as const){
      const role="credit_fixture_"+kind;
      await this.pool.query("CREATE ROLE "+role+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT PASSWORD '"+this.rolePasswords[kind]+"'");
      await this.pool.query("GRANT USAGE ON SCHEMA credit_fixture TO "+role);
    }
    await this.pool.query("GRANT EXECUTE ON FUNCTION credit_fixture.my_balance() TO credit_fixture_buyer");
    await this.pool.query("GRANT EXECUTE ON FUNCTION credit_fixture.provider_summary() TO credit_fixture_owner");
  }
  async withFixtureRole<T>(role:"buyer"|"owner",fn:(c:pg.Client)=>Promise<T>){
    if(role!=="buyer"&&role!=="owner")throw Error("invalid fixture role");
    const c=new pg.Client({host:"127.0.0.1",port:this.port,database:"askrigor_credit_fixture",user:"credit_fixture_"+role,
      password:this.rolePasswords[role],ssl:false,connectionTimeoutMillis:3000,statement_timeout:10000});
    await c.connect();
    try{return await fn(c);}finally{await c.end();}
  }
  private async tx<T>(fn:(c:Client)=>Promise<T>):Promise<T>{
    const c=await this.pool.connect();
    try{await c.query("BEGIN");await c.query("SET LOCAL search_path TO credit_fixture,pg_catalog");await c.query("SELECT id FROM mutex WHERE id=1 FOR UPDATE");
      const result=await fn(c);await c.query("COMMIT");return result;
    }catch(e){await c.query("ROLLBACK").catch(()=>undefined);throw e;}finally{c.release();}
  }
  private async record(c:Client,account:string,kind:string,ref:string,detail:unknown={}){
    await c.query("INSERT INTO journal(account,kind,reference,details) VALUES($1,$2,$3,$4)",[account,kind,ref,JSON.stringify(detail)]);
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
    await this.tx(async c=>{
      const order=(await c.query("SELECT * FROM orders WHERE id=$1",[p.order])).rows[0];
      if(!order||order.account!==p.account||order.currency!==p.currency||n(order.amount)!==p.amountMinor||p.refundedUnits>n(order.units))throw Error("order mismatch");
      const existingEvent=(await c.query("SELECT payment FROM notifications WHERE id=$1",[notice.event])).rows[0];
      if(existingEvent&&existingEvent.payment!==p.payment)throw Error("event collision");
      const old=(await c.query("SELECT * FROM payments WHERE id=$1 OR order_id=$2",[p.payment,p.order])).rows;
      if(old.length>1||(old[0]&&(old[0].id!==p.payment||old[0].order_id!==p.order)))throw Error("payment binding collision");
      const prior=old[0];
      if(prior&&p.revision===n(prior.revision)&&(prior.paid!==p.paid||n(prior.refunded)!==p.refundedUnits))throw Error("same revision conflict");
      if(!existingEvent)await c.query("INSERT INTO notifications VALUES($1,$2)",[notice.event,p.payment]);
      if(prior&&p.revision<=n(prior.revision))return;
      if(prior&&(prior.paid&&!p.paid||p.refundedUnits<n(prior.refunded)))throw Error("nonmonotonic canonical state");
      if(!prior)await c.query("INSERT INTO payments VALUES($1,$2,$3,$4,$5)",[p.payment,p.order,p.revision,p.paid,p.refundedUnits]);
      else await c.query("UPDATE payments SET revision=$2,paid=$3,refunded=$4 WHERE id=$1",[p.payment,p.revision,p.paid,p.refundedUnits]);
      if(p.paid&&!prior?.paid){
        const total=(await c.query("SELECT COALESCE(sum(o.units),0) AS total FROM lots l JOIN orders o ON o.id=l.id WHERE o.account=$1",[p.account])).rows[0].total;
        if(BigInt(total)+BigInt(order.units)>BigInt(Number.MAX_SAFE_INTEGER))throw Error("aggregate overflow");
        await c.query("INSERT INTO lots(id) VALUES($1)",[p.order]);await this.record(c,p.account,"grant",p.order,{units:n(order.units)});
      }
      if(p.paid&&p.refundedUnits>(prior?n(prior.refunded):0)){
        const affected=(await c.query("SELECT o.* FROM allocations a JOIN ops o ON a.op=o.id WHERE a.lot=$1 AND NOT o.closed AND NOT o.abandoned",[p.order])).rows;
        for(const op of affected)await this.abandonTx(c,op);
        await c.query("UPDATE lots SET revoked=$2 WHERE id=$1",[p.order,p.refundedUnits]);
        await this.record(c,p.account,"reversal",p.order,{cumulativeRevoked:p.refundedUnits});
      }
    });
  }
  private async reserveTx(c:Client,account:string,op:string,quote:string,price:number){
    const q=(await c.query("SELECT * FROM quotes WHERE id=$1",[quote])).rows[0];
    if(!q||!positive(price)||n(q.units)!==price||!id(op))throw Error("quote mismatch");
    const old=(await c.query("SELECT * FROM ops WHERE id=$1",[op])).rows[0];
    if(old){if(old.account!==account||old.quote!==quote||n(old.price)!==price)throw Error("operation binding collision");return "duplicate";}
    const lots=(await c.query("SELECT l.*,o.units FROM lots l JOIN orders o ON o.id=l.id WHERE o.account=$1 ORDER BY o.seq",[account])).rows;
    const allocations:Array<{id:string;units:number}>=[];let needed=price;
    for(const lot of lots){const take=Math.min(needed,Math.max(0,n(lot.units)-n(lot.spent)-n(lot.revoked)-n(lot.held)));
      if(take>0){allocations.push({id:lot.id,units:take});needed-=take;}if(!needed)break;}
    if(needed)throw Error("insufficient customer credits");
    const holds:Amounts=q.holds;
    for(const [key,amount] of Object.entries(holds)){
      const pool=(await c.query("SELECT * FROM providers WHERE id=$1",[key])).rows[0];
      if(!pool||BigInt(pool.held)+BigInt(pool.spent)+BigInt(amount)>BigInt(pool.cap))throw Error("insufficient provider capacity");
    }
    await c.query("INSERT INTO ops(id,account,quote,price,holds) VALUES($1,$2,$3,$4,$5)",[op,account,quote,price,JSON.stringify(holds)]);
    for(const a of allocations){await c.query("INSERT INTO allocations VALUES($1,$2,$3)",[op,a.id,a.units]);await c.query("UPDATE lots SET held=held+$2 WHERE id=$1",[a.id,a.units]);}
    for(const [key,amount] of Object.entries(holds))await c.query("UPDATE providers SET held=held+$2 WHERE id=$1",[key,amount]);
    await this.record(c,account,"reserve",op,{price,holds,allocations});return "reserved";
  }
  async reserve(account:string,op:string,quote:string,price:number){return this.tx(c=>this.reserveTx(c,account,op,quote,price));}
  private async owned(c:Client,account:string,id:string){const op=(await c.query("SELECT * FROM ops WHERE id=$1",[id])).rows[0];if(!op||op.account!==account)throw Error("invalid operation");return op;}
  async dispatch(account:string,id:string){return this.tx(async c=>{
    const op=await this.owned(c,account,id);if(op.dispatched||op.abandoned||op.closed)return false;
    await c.query("UPDATE ops SET dispatched=true WHERE id=$1",[id]);await this.record(c,account,"dispatch",id);return true;
  });}
  private async releaseUser(c:Client,op:Record<string,any>,charge:boolean){
    const rows=(await c.query("SELECT * FROM allocations WHERE op=$1",[op.id])).rows;
    for(const a of rows)await c.query("UPDATE lots SET held=held-$2,spent=spent+$3 WHERE id=$1",[a.lot,n(a.units),charge?n(a.units):0]);
  }
  private async abandonTx(c:Client,op:Record<string,any>){
    if(op.closed||op.abandoned)return;
    await this.releaseUser(c,op,false);
    if(!op.dispatched)for(const [key,amount] of Object.entries(op.holds as Amounts))await c.query("UPDATE providers SET held=held-$2 WHERE id=$1",[key,amount]);
    await c.query("UPDATE ops SET abandoned=true,closed=NOT dispatched WHERE id=$1",[op.id]);
    await this.record(c,op.account,"abandon",op.id,{providerUncertain:op.dispatched});
  }
  async abandon(account:string,id:string){await this.tx(async c=>{await this.abandonTx(c,await this.owned(c,account,id));});}
  async finish(account:string,id:string,usable:boolean,actual:Amounts){
    if(typeof usable!=="boolean"||!amounts(actual))throw Error("invalid settlement");
    await this.tx(async c=>{
      const op=await this.owned(c,account,id);
      if(op.closed){if(op.actual&&op.usable===usable&&identical(op.actual,actual))return;throw Error("conflicting or undispatched completion");}
      if(!op.dispatched||!identical(Object.fromEntries(Object.keys(op.holds).map(k=>[k,0])),Object.fromEntries(Object.keys(actual).map(k=>[k,0]))))throw Error("incomplete actuals");
      if(!op.abandoned)await this.releaseUser(c,op,usable);
      for(const [key,value] of Object.entries(actual)){
        const pool=(await c.query("SELECT spent FROM providers WHERE id=$1",[key])).rows[0];
        if(!pool||BigInt(pool.spent)+BigInt(value)>BigInt(Number.MAX_SAFE_INTEGER))throw Error("provider cost overflow");
        await c.query("UPDATE providers SET held=held-$2,spent=spent+$3 WHERE id=$1",[key,op.holds[key],value]);
      }
      await c.query("UPDATE ops SET closed=true,actual=$2,usable=$3 WHERE id=$1",[id,JSON.stringify(actual),usable]);
      await this.record(c,account,"settle",id,{actual,charged:usable&&!op.abandoned?n(op.price):0});
    });
  }
  async balance(account:string){return this.tx(async c=>n((await c.query("SELECT COALESCE(sum(GREATEST(o.units-l.spent-l.held-l.revoked,0)),0) AS total FROM lots l JOIN orders o ON o.id=l.id WHERE o.account=$1",[account])).rows[0].total));}
  async debt(account:string){return this.tx(async c=>n((await c.query("SELECT COALESCE(sum(GREATEST(l.spent+l.revoked-o.units,0)),0) AS total FROM lots l JOIN orders o ON o.id=l.id WHERE o.account=$1",[account])).rows[0].total));}
  async poolView(id:string){return this.tx(async c=>{const p=(await c.query("SELECT held,spent FROM providers WHERE id=$1",[id])).rows[0];return{held:n(p.held),spent:n(p.spent)};});}
  async journalCount(account:string,kind:string){return this.tx(async c=>n((await c.query("SELECT count(*) AS total FROM journal WHERE account=$1 AND kind=$2",[account,kind])).rows[0].total));}
  async tryJournalEdit(){await this.tx(async c=>{await c.query("DELETE FROM journal WHERE false");});}
  async abortBeforeCommit(account:string,op:string,quote:string){
    // Release a destroyed connection with an open, uncommitted transaction; PostgreSQL must roll it back.
    const c=await this.pool.connect();
    try{await c.query("BEGIN");await c.query("SET LOCAL search_path TO credit_fixture,pg_catalog");await c.query("SELECT id FROM mutex WHERE id=1 FOR UPDATE");await this.reserveTx(c,account,op,quote,30);}
    finally{c.release(true);}
  }
}
