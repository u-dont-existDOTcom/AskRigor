import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { FakeApifyReader,apifyMonitorRows } from "./fixtures/apify-read-monitor.js";
import { createHmac,randomUUID } from "node:crypto";
import Stripe from "stripe";
import { researchAccountKeyForSubject } from "@askrigor/evidence-repository";
import { fixture as atlasFixture, closeAtlasServers, SUBJECT, OTHER_SUBJECT, tokenFor, rawRequest, bytes } from "./helpers/atlas-participation-fixture.js";
import { CREDIT_CHECKOUT_PATH } from "../apps/research-mcp/src/atlas/credit-checkout.js";
import { parseApifyRunCost,parseApifyMonthlyCost } from "./fixtures/apify-cost-observation.js";
import { processSupplierOnce, type SupplierAdapter, type SupplierReceipt } from "./fixtures/supplier-credit-outbox.js";
import { acceptStripeNotice, processStripeInboxOnce } from "./fixtures/stripe-credit-inbox.js";
import { reconcileStripeFixture, type Snapshot, type SignedEvent } from "./fixtures/stripe-credit-reconciliation.js";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { DurableCreditFixture, type Canonical, type Notice } from "./fixtures/durable-credit-postgres.js";

const url = process.env.ASKRIGOR_SYNTHETIC_CREDIT_PG_URL;
const phase = process.env.ASKRIGOR_SYNTHETIC_CREDIT_PHASE ?? "initial";
if (phase !== "initial" && phase !== "restart") throw Error("Unknown synthetic credit fixture phase");
const key = "public-test-fixture-only-signing-secret";
const now = 1_800_000_000;
let db: DurableCreditFixture;
const signed = (notice: Notice, t = now) => {
  const body = JSON.stringify(notice);
  return { body, signature: createHmac("sha256", key).update(t + "." + body).digest("hex"), timestamp:t };
};
const paid = (id: string, account = id, patch: Partial<Canonical> = {}): Canonical => ({
  payment: "pay-"+id, order:id, account, currency:"USD", amountMinor:500, revision:1, paid:true, refundedUnits:0,...patch
});
async function fund(id:string, units=100) {
  await db.order(id,id,500,"USD",units);
  return db.notice(signed({event:"event-"+id,payment:"pay-"+id}), key, now, async()=>paid(id));
}
async function setup(id:string, units=100, providerCap=100) {
  await fund(id,units);
  await db.provider(id+"-a",providerCap); await db.provider(id+"-b",providerCap);
  await db.quote(id+"-quote",30,{[id+"-a"]:10,[id+"-b"]:25});
}
const apStart=Date.parse("2026-12-01T00:00:00.000Z"),apEnd=Date.parse("2027-01-01T00:00:00.000Z"),apDone=Date.parse("2026-12-02T00:00:00.000Z");
const apAt=apDone+1000;
const apRun=(run:string,cost:string,patch:Partial<{actor:string;starter:string;startedAt:number;finishedAt:number|null;status:string}>={})=>{
  const data={id:run,actId:patch.actor??"fixture-actor",userId:patch.starter??"fixture-starter",status:patch.status??"SUCCEEDED",
    startedAt:new Date(patch.startedAt??apStart+1000).toISOString(),
    finishedAt:patch.finishedAt===null?null:new Date(patch.finishedAt??apDone).toISOString(),usageTotalUsd:"COST"};
  return parseApifyRunCost(JSON.stringify({data}).replace('"COST"',cost));
};
const apMonth=(cost:string)=>parseApifyMonthlyCost(JSON.stringify({data:{usageCycle:{startAt:new Date(apStart).toISOString(),endAt:new Date(apEnd).toISOString()},totalUsageCreditsUsdAfterVolumeDiscount:"COST"}}).replace('"COST"',cost));
async function apRegister(account:string,op:string,provider:string,run:string|null){
  await setup(account);expect(await db.apifyQueue(account,op,account+"-quote",30,now,provider,"fixture-actor","fixture-starter",apStart,apEnd,apStart+500)).toBe("queued");
  const lease=(await db.claimSupplier(now,op))!;
  expect(lease.send).toBe(true);
  if(run!==null)expect(await db.apifyAttach(op,lease.key,run,apStart+1000)).toBe("attached");
  return lease;
}
const stripeSecret="whsec_public_fixture_only_not_live";
const stripeNow=1_800_000_000;
function stripeEvent(event:string,intent:string,kind="payment_intent.succeeded",patch:Record<string,unknown>={},timestamp=stripeNow):SignedEvent{
  const object=kind.startsWith("payment_intent.")?{id:intent,object:"payment_intent",status:"succeeded"}:
    kind.startsWith("charge.dispute.")?{id:"du_fixture",object:"dispute",payment_intent:intent}:
    kind.startsWith("refund.")?{id:"re_fixture",object:"refund",payment_intent:intent}:{id:"ch_fixture",object:"charge",payment_intent:intent};
  const raw=Buffer.from(JSON.stringify({id:event,object:"event",type:kind,livemode:false,created:1,data:{object},...patch}));
  return {raw,header:Stripe.webhooks.generateTestHeaderString({payload:raw.toString(),secret:stripeSecret,timestamp})};
}
function stripeSnapshot(intent:string,patch:Partial<Snapshot>={}):Snapshot{
  return {intent:{id:intent,livemode:false,amount:100,amount_received:100,currency:"usd",status:"succeeded",latest_charge:"ch_"+intent},
    charge:{id:"ch_"+intent,payment_intent:intent,livemode:false,amount:100,amount_captured:100,amount_refunded:0,currency:"usd",paid:true,captured:true,disputed:false},
    refunds:[],refundsComplete:true,disputes:[],disputesComplete:true,...patch};
}
function refunded(intent:string,amount:number,patch:Partial<Snapshot>={}):Snapshot{
  const s=stripeSnapshot(intent);
  return {...s,charge:{...s.charge!,amount_refunded:amount},refunds:[{id:"re_"+intent,payment_intent:intent,charge:s.charge!.id,currency:"usd",amount,status:"succeeded"}],...patch};
}
describe("official Stripe SDK offline notification boundary",()=>{
  it("rejects tampering, old/future signatures, live/connected accounts and unsupported events before any lookup/write",async()=>{
    const evt=stripeEvent("evt_signed","pi_signed");
    let reads=0,writes=0;
    const reconcile=(e:SignedEvent)=>reconcileStripeFixture(e,stripeSecret,stripeNow,async()=>{reads++;return stripeSnapshot("pi_signed");},async()=>{writes++;return "accepted";});
    for(const bad of [{...evt,raw:Buffer.concat([evt.raw,Buffer.from(" ")])},{...evt,header:"t=1800000000,v1="+ "0".repeat(64)},
      stripeEvent("evt_old","pi_signed","payment_intent.succeeded",{},stripeNow-301),
      stripeEvent("evt_future","pi_signed","payment_intent.succeeded",{},stripeNow+301),
      stripeEvent("evt_live","pi_signed","payment_intent.succeeded",{livemode:true}),
      stripeEvent("evt_connect","pi_signed","payment_intent.succeeded",{account:"acct_other"}),
      stripeEvent("evt_unknown","pi_signed","invoice.paid")]){
      await expect(reconcile(bad)).rejects.toThrow();
    }
    expect([reads,writes]).toEqual([0,0]);
    expect(await reconcile({...evt,header:evt.header+",v1="+ "0".repeat(64)})).toBe("accepted");
    expect([reads,writes]).toEqual([1,1]);
  });
  it("refuses an otherwise valid synthetic notification signed with an empty secret",async()=>{
    const {raw}=stripeEvent("evt_empty_secret","pi_empty_secret");
    const mac=createHmac("sha256","").update(stripeNow+"."+raw.toString()).digest("hex");
    let reads=0,writes=0;
    await expect(reconcileStripeFixture({raw,header:"t="+stripeNow+",v1="+mac},"",stripeNow,
      async()=>{reads++;return stripeSnapshot("pi_empty_secret");},async()=>{writes++;return "accepted";})).rejects.toThrow();
    expect([reads,writes]).toEqual([0,0]);
  });
  it("does not trust the signed payload as the current payment or accept incomplete canonical receipts",async()=>{
    const evt=stripeEvent("evt_current","pi_current");
    let values:unknown[]=[];
    const rec=(s:Snapshot)=>reconcileStripeFixture(evt,stripeSecret,stripeNow,async()=>s,async x=>{values.push(x);return "recorded";});
    const base=stripeSnapshot("pi_current");
    for(const bad of [stripeSnapshot("pi_wrong"),{...base,intent:{...base.intent,livemode:true}},
      {...base,intent:{...base.intent,amount_received:99}}, {...base,charge:{...base.charge!,payment_intent:"pi_wrong"}},
      {...base,refundsComplete:false},{...base,disputesComplete:false},
      refunded("pi_current",10,{refunds:[{id:"re_wrong",payment_intent:"pi_wrong",charge:base.charge!.id,currency:"usd",amount:10,status:"succeeded"}]})]){
      await expect(rec(bad)).rejects.toThrow();
    }
    expect(values).toHaveLength(0);
    const pending={...base,intent:{...base.intent,status:"processing",amount_received:0,latest_charge:null},charge:null};
    await rec(pending);expect(values[0]).toMatchObject({paid:false,received:0});
    await rec(refunded("pi_current",33));expect(values[1]).toMatchObject({paid:true,refundedMinor:33});
  });
});
describe("synthetic fixture connection isolation",()=>{
  it("rejects host/database/user query overrides and non-loopback URLs before connecting",()=>{
    const base="postgresql://credit_fixture:"+"a".repeat(64)+"@127.0.0.1:12345/askrigor_credit_fixture";
    for(const wrong of [base+"?host=example.invalid",base+"?dbname=other",base+"?user=other",base+"#other",base.replace("127.0.0.1","example.invalid"),base.replace("askrigor_credit_fixture","other")]){
      expect(()=>new DurableCreditFixture(wrong)).toThrow();
    }
  });
});
describe.skipIf(!url || phase !== "initial")("isolated durable credit journal — real PostgreSQL and fake notifications", () => {
  beforeAll(async()=>{db = new DurableCreditFixture(url!); await db.install();});
  afterAll(async()=>{await db?.close();});
  it("verifies fake HMAC, clock and canonical binding; duplicates grant exactly once", async()=>{
    await db.order("signed","signed",500,"USD",100);
    const n = signed({event:"signed-1",payment:"pay-signed"});
    let looked=0; const lookup=async()=>{looked++;return paid("signed");};
    await expect(db.notice({...n,signature:"00".repeat(32)},key,now,lookup)).rejects.toThrow();
    await expect(db.notice({...n,body:n.body+" "},key,now,lookup)).rejects.toThrow();
    await expect(db.notice(signed({event:"old",payment:"pay-signed"},now-301),key,now,lookup)).rejects.toThrow();
    expect(looked).toBe(0);
    await expect(db.notice(n,key,now,async()=>paid("signed","wrong"))).rejects.toThrow();
    await expect(db.notice(n,key,now,async()=>paid("signed","signed",{amountMinor:499}))).rejects.toThrow();
    await expect(db.notice(n,key,now,async()=>paid("signed","signed",{currency:"EUR"}))).rejects.toThrow();
    await Promise.all(Array.from({length:8},()=>db.notice(n,key,now,lookup)));
    expect(await db.balance("signed")).toBe(100);
    expect(await db.journalCount("signed","grant")).toBe(1);
    await expect(db.notice(signed({event:"signed-1",payment:"different"}),key,now,
      async()=>paid("signed","signed",{payment:"different"}))).rejects.toThrow();
    expect(await db.balance("signed")).toBe(100);
  });
  it("refuses a stale transaction that missed a disputed capture on a sibling attempt",async()=>{
    const order="snapshot-order";
    await db.order(order,order,100,"USD",7);
    await db.registerProcessorAttempt(order,"pi_snapshot_first");
    await db.registerProcessorAttempt(order,"pi_snapshot_second");
    const second="SELECT credit_fixture.reconcile_processor_snapshot("+
      "'evt_snapshot_second','pi_snapshot_second','USD',100,100,true,0,'ch_snapshot_second',false) AS result";
    await db.withFixtureRole("stripePayment",async c=>{
      await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
      try {
        await c.query("SELECT 1");
        expect(await db.applyProcessorSnapshot({
          event:"evt_snapshot_first",intent:"pi_snapshot_first",currency:"USD",amount:100,received:100,
          paid:true,refundedMinor:0,charge:"ch_snapshot_first",review:true
        })).toBe("manual_review");
        await expect(c.query(second)).rejects.toMatchObject({code:"40001"});
      } finally {
        await c.query("ROLLBACK");
      }
      expect((await c.query(second)).rows[0].result).toBe("manual_review");
    });
    expect(await db.balance(order)).toBe(0);
    expect(await db.journalCount(order,"grant")).toBe(0);
  });
  it("synthetic receipts cannot claim another order's processor payment or event IDs",async()=>{
    const intent="pi_namespace",event="evt_namespace";
    await db.order("ns-synthetic","ns-synthetic",500,"USD",13);
    await db.order("ns-stripe","ns-stripe",100,"USD",17);
    await db.registerProcessorAttempt("ns-stripe",intent,true);
    await db.withFixtureRole("payment",async c=>{
      const pending=(e:string,p:string)=>c.query(
        "SELECT credit_fixture.apply_synthetic_payment($1,$2,'ns-synthetic','ns-synthetic','USD',500,1,false,0)",[e,p]);
      await expect(pending("ns-event",intent)).rejects.toThrow(/reserved processor identifier/i);
      await expect(pending(event,"ns-payment")).rejects.toThrow(/reserved processor identifier/i);
    });
    expect(await acceptStripeNotice(stripeEvent(event,intent),stripeSecret,stripeNow,db)).toBe("queued");
    expect(await processStripeInboxOnce(db,async()=>stripeSnapshot(intent),()=>stripeNow)).toBe("granted");
    expect(await db.balance("ns-stripe")).toBe(17);
    expect(await db.balance("ns-synthetic")).toBe(0);
    await db.registerProcessorAttempt("ns-stripe","pi_namespace_second",true);
  });
  it("pending and paid synthetic orders cannot switch to either processor adapter",async()=>{
    const order="ns-bound",payment="pay-"+order;
    await db.order(order,order,500,"USD",23);
    await db.notice(signed({event:"ns-pending",payment}),key,now,async()=>paid(order,order,{paid:false}));
    await expect(db.registerProcessorAttempt(order,"pi_bound_pending")).rejects.toThrow(/synthetic payment already bound/i);
    await db.notice(signed({event:"ns-paid",payment}),key,now,async()=>paid(order,order,{revision:2}));
    await expect(db.registerProcessorAttempt(order,"pi_bound_paid",true)).rejects.toThrow(/synthetic payment already bound/i);
    expect(await db.balance(order)).toBe(23);
    expect(await db.journalCount(order,"grant")).toBe(1);
  });
  it("restricted buyer and owner DB roles see only their authorized projections, not raw ledger or mutations",async()=>{
    await fund("role-buyer",100); await fund("role-other",73);
    await db.provider("role-pool",100);
    await db.withFixtureRole("buyer",async c=>{
      expect((await c.query("SELECT * FROM credit_fixture.my_balance()")).rows).toEqual([{available:"100"}]);
      for(const sql of ["SELECT * FROM credit_fixture.orders","SELECT * FROM credit_fixture.journal","SELECT * FROM credit_fixture.role_bindings",
        "SELECT * FROM credit_fixture.provider_summary()","UPDATE credit_fixture.lots SET spent=0","SET SESSION AUTHORIZATION credit_fixture_owner","SET ROLE credit_fixture_owner"]){
        await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
      }
      await c.query("SET credit_fixture.account = 'role-other'");
      expect((await c.query("SELECT * FROM credit_fixture.my_balance()")).rows).toEqual([{available:"100"}]);
    });
    await db.withFixtureRole("owner",async c=>{
      expect((await c.query("SELECT * FROM credit_fixture.provider_summary() WHERE id='role-pool'")).rows).toEqual([{id:"role-pool",cap:"100",held:"0",spent:"0"}]);
      for(const sql of ["SELECT * FROM credit_fixture.my_balance()","SELECT * FROM credit_fixture.orders",
        "SELECT * FROM credit_fixture.payments","SELECT * FROM credit_fixture.journal","UPDATE credit_fixture.providers SET cap=9999"]){
        await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
      }
    });
    expect(await db.balance("role-buyer")).toBe(100);
    expect(await db.balance("role-other")).toBe(73);
  });
  it("buyer, payment and execution logins can only perform their own transaction commands",async()=>{
    await setup("writer-buyer",100); await setup("writer-other",73);
    await db.reserve("writer-other","other-owned","writer-other-quote",30);
    await db.withFixtureRole("writerBuyer",async c=>{
      await expect(c.query("SELECT credit_fixture.buyer_reserve('role-write','writer-buyer-quote',29)")).rejects.toThrow(/quote/i);
      expect((await c.query("SELECT credit_fixture.buyer_reserve('role-write','writer-buyer-quote',30) AS result")).rows).toEqual([{result:"reserved"}]);
      expect((await c.query("SELECT credit_fixture.buyer_reserve('role-write','writer-buyer-quote',30) AS result")).rows).toEqual([{result:"duplicate"}]);
      await c.query("SET credit_fixture.account='writer-other'");
      await c.query("CREATE TEMP TABLE role_bindings(subject name,account text)");
      await c.query("INSERT INTO pg_temp.role_bindings VALUES(session_user,'writer-other')");
      await c.query("SET search_path=pg_temp,public");
      await expect(c.query("SELECT credit_fixture.buyer_cancel('other-owned')")).rejects.toThrow(/invalid operation/i);
      await expect(c.query("SELECT credit_fixture.buyer_reserve('other-owned','writer-other-quote',30)")).rejects.toThrow(/collision/i);
      expect((await c.query("SELECT * FROM credit_fixture.my_balance()")).rows).toEqual([{available:"70"}]);
      for(const sql of ["SELECT credit_fixture.reserve_internal('writer-other','forged-write','writer-other-quote',30)",
        "SELECT credit_fixture.apply_verified_payment('fake-event','fake-pay','writer-buyer','writer-buyer','USD',500,1,true,0)",
        "SELECT credit_fixture.worker_claim('writer-buyer','role-write')","UPDATE credit_fixture.lots SET spent=0",
        "SET ROLE credit_fixture_writer_definer","CREATE TABLE credit_fixture.injected(x int)"]){
        await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
      }
    });
    await db.withFixtureRole("payment",async c=>{
      await expect(c.query("SELECT credit_fixture.apply_synthetic_payment('fake-event','fake-pay','writer-buyer','writer-other','USD',500,1,true,0)")).rejects.toThrow(/order mismatch/i);
      await expect(c.query("SELECT credit_fixture.apply_synthetic_payment('fake-event','fake-pay','writer-buyer','writer-buyer','USD',500,1,true,0)")).rejects.toThrow(/binding collision/i);
      for(const sql of ["SELECT * FROM credit_fixture.orders","UPDATE credit_fixture.payments SET paid=true",
        "SELECT credit_fixture.worker_claim('writer-buyer','role-write')",
        "SELECT credit_fixture.reserve_internal('writer-buyer','forged-write','writer-buyer-quote',30)"]){
        await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
      }
    });
    await db.withFixtureRole("worker",async c=>{
      expect((await c.query("SELECT credit_fixture.worker_claim('writer-buyer','role-write') AS ok")).rows).toEqual([{ok:true}]);
      expect((await c.query("SELECT credit_fixture.worker_claim('writer-buyer','role-write') AS ok")).rows).toEqual([{ok:false}]);
      await expect(c.query("SELECT credit_fixture.worker_claim('writer-other','role-write')")).rejects.toThrow(/invalid operation/i);
      for(const sql of ["SELECT * FROM credit_fixture.payments","UPDATE credit_fixture.providers SET spent=0",
        "SELECT credit_fixture.apply_verified_payment('fake-event','fake-pay','writer-buyer','writer-buyer','USD',500,1,true,0)"]){
        await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
      }
      for(const actual of [{"writer-buyer-a":5,"writer-buyer-b":-1},{"writer-buyer-a":5,"writer-buyer-b":1.5},{"writer-buyer-a":5,"writer-buyer-b":"15"},{"writer-buyer-a":5,"wrong":15}]){
        await expect(c.query("SELECT credit_fixture.worker_finish('writer-buyer','role-write',true,$1)",[JSON.stringify(actual)])).rejects.toThrow();
      }
      await c.query("SELECT credit_fixture.worker_finish('writer-buyer','role-write',true,$1)",[JSON.stringify({"writer-buyer-a":5,"writer-buyer-b":15})]);
    });
    expect(await db.balance("writer-buyer")).toBe(70);
    expect(await db.balance("writer-other")).toBe(43);
    expect(await db.poolView("writer-other-a")).toEqual({held:10,spent:0});
    expect(await db.poolView("writer-buyer-b")).toEqual({held:0,spent:15});
    await db.withFixtureRole("writerBuyer",async c=>{
      await c.query("SELECT credit_fixture.buyer_reserve('role-cancel','writer-buyer-quote',30)");
      await c.query("SELECT credit_fixture.buyer_cancel('role-cancel')");
      await c.query("SELECT credit_fixture.buyer_cancel('role-cancel')");
    });
    expect(await db.balance("writer-buyer")).toBe(70);
  });
  it("official signed notifications reconcile registered attempts, exact cumulative money refunds and replacements",async()=>{
    await db.order("stripe-order","stripe-user",100,"USD",7);
    await db.registerProcessorAttempt("stripe-order","pi_first");
    await db.registerProcessorAttempt("stripe-order","pi_replacement");
    const call=(e:SignedEvent,s:Snapshot)=>reconcileStripeFixture(e,stripeSecret,stripeNow,async()=>s,x=>db.applyProcessorSnapshot(x));
    const first=stripeSnapshot("pi_first");
    await call(stripeEvent("evt_first_pending","pi_first"),{...first,intent:{...first.intent,status:"processing",amount_received:0,latest_charge:null},charge:null});
    expect(await db.balance("stripe-user")).toBe(0);
    const success=stripeEvent("evt_replacement","pi_replacement");
    await Promise.all(Array.from({length:6},()=>call(success,stripeSnapshot("pi_replacement"))));
    expect(await db.balance("stripe-user")).toBe(7);expect(await db.journalCount("stripe-user","grant")).toBe(1);
    expect(await call(stripeEvent("evt_first_also_paid","pi_first"),first)).toBe("manual_review");
    expect(await db.balance("stripe-user")).toBe(7);
    await expect(call(stripeEvent("evt_replacement","pi_first"),first)).rejects.toThrow(/event collision/);
    const noRefund=stripeSnapshot("pi_replacement");
    await call(stripeEvent("evt_pending_refund","pi_replacement","refund.updated"),{...noRefund,refunds:[{id:"re_pending",payment_intent:"pi_replacement",charge:noRefund.charge!.id,currency:"usd",amount:33,status:"pending"}]});
    expect(await db.balance("stripe-user")).toBe(7);
    await call(stripeEvent("evt_refund1","pi_replacement","charge.refunded"),refunded("pi_replacement",1));
    expect(await db.balance("stripe-user")).toBe(7);
    await call(stripeEvent("evt_refund33","pi_replacement","charge.refunded"),refunded("pi_replacement",33));
    expect(await db.balance("stripe-user")).toBe(5);
    const next=refunded("pi_replacement",67);
    await call(stripeEvent("evt_refund67","pi_replacement","refund.updated"),{...next,refunds:[{...next.refunds[0],amount:33},{...next.refunds[0],id:"re_second",amount:34}]});
    expect(await db.balance("stripe-user")).toBe(3);
    // Old snapshot cannot resurrect revoked units; repeated notice may fetch newer canonical state.
    expect(await call(success,stripeSnapshot("pi_replacement"))).toBe("stale");
    expect(await db.balance("stripe-user")).toBe(3);
    await call(success,refunded("pi_replacement",100));
    expect(await db.balance("stripe-user")).toBe(0);expect(await db.journalCount("stripe-user","grant")).toBe(1);
    await expect(call(stripeEvent("evt_unknown","pi_unregistered"),stripeSnapshot("pi_unregistered"))).rejects.toThrow(/attempt/);
  });
  it("disputed canonical purchase suspends only that lot and abandons pending work without granting again",async()=>{
    await db.order("stripe-dispute","stripe-disputer",100,"USD",70);await db.registerProcessorAttempt("stripe-dispute","pi_dispute");
    await db.order("stripe-independent","stripe-disputer",100,"USD",25);await db.registerProcessorAttempt("stripe-independent","pi_independent");
    const call=(e:SignedEvent,s:Snapshot)=>reconcileStripeFixture(e,stripeSecret,stripeNow,async()=>s,x=>db.applyProcessorSnapshot(x));
    await call(stripeEvent("evt_d_paid","pi_dispute"),stripeSnapshot("pi_dispute"));
    await call(stripeEvent("evt_i_paid","pi_independent"),stripeSnapshot("pi_independent"));
    await db.provider("stripe-dispute-pool",50);await db.quote("stripe-dispute-quote",30,{"stripe-dispute-pool":10});
    await db.reserve("stripe-disputer","stripe-disputed-op","stripe-dispute-quote",30);
    await db.dispatch("stripe-disputer","stripe-disputed-op");
    const s=stripeSnapshot("pi_dispute");
    expect(await call(stripeEvent("evt_d_dispute","pi_dispute","charge.dispute.created"),{...s,charge:{...s.charge!,disputed:true},disputes:[{id:"du_dispute",payment_intent:"pi_dispute",charge:s.charge!.id,currency:"usd",amount:100,status:"needs_response"}]})).toBe("manual_review");
    expect(await db.balance("stripe-disputer")).toBe(25);
    expect(await db.dispatch("stripe-disputer","stripe-disputed-op")).toBe(false);
    expect(await db.poolView("stripe-dispute-pool")).toEqual({held:10,spent:0});
    await db.finish("stripe-disputer","stripe-disputed-op",true,{"stripe-dispute-pool":4});
    expect(await db.balance("stripe-disputer")).toBe(25);
    expect(await call(stripeEvent("evt_d_late","pi_dispute"),s)).toBe("manual_review");
    expect(await db.balance("stripe-disputer")).toBe(25);
    await expect(db.reserve("stripe-disputer","stripe-disputed-op2","stripe-dispute-quote",30)).rejects.toThrow(/insufficient customer/);
    await db.withFixtureRole("buyer",async c=>{
      await expect(c.query("SELECT * FROM credit_fixture.processor_attempts")).rejects.toThrow(/permission denied/i);
      await expect(c.query("SELECT credit_fixture.reconcile_processor_snapshot('evt_forged','pi_dispute','USD',100,100,true,0,'ch_pi_dispute',false)")).rejects.toThrow(/permission denied/i);
    });
  });
  it("a captured but disputed first attempt blocks automatic grant from a second captured attempt; new adapter cannot bypass reconciliation",async()=>{
    await db.order("stripe-review-first","stripe-review-first",100,"USD",7);
    await db.registerProcessorAttempt("stripe-review-first","pi_review_first");
    await db.registerProcessorAttempt("stripe-review-first","pi_review_second");
    const call=(e:SignedEvent,s:Snapshot)=>reconcileStripeFixture(e,stripeSecret,stripeNow,async()=>s,x=>db.applyProcessorSnapshot(x));
    const s=stripeSnapshot("pi_review_first");
    expect(await call(stripeEvent("evt_review_first","pi_review_first","charge.dispute.created"),{...s,charge:{...s.charge!,disputed:true},disputes:[{id:"du_first",payment_intent:"pi_review_first",charge:s.charge!.id,currency:"usd",amount:100,status:"lost"}]})).toBe("manual_review");
    expect(await call(stripeEvent("evt_review_second","pi_review_second"),stripeSnapshot("pi_review_second"))).toBe("manual_review");
    expect(await db.balance("stripe-review-first")).toBe(0);
    await db.withFixtureRole("stripePayment",async c=>{
      for(const sql of ["SELECT * FROM credit_fixture.processor_attempts","UPDATE credit_fixture.lots SET review_hold=false",
        "SELECT credit_fixture.apply_verified_payment('fake','forged','stripe-review-first','stripe-review-first','USD',100,1,true,0)",
        "SELECT credit_fixture.worker_claim('stripe-review-first','stripe-forged')"]){
        await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
      }
    });
    await db.withFixtureRole("payment",async c=>{
      await expect(c.query("SELECT credit_fixture.reconcile_processor_snapshot('evt_forged','pi_review_first','USD',100,100,true,0,'ch_pi_review_first',false)")).rejects.toThrow(/permission denied/i);
      await expect(c.query("SELECT credit_fixture.apply_verified_payment('forged-event','forged-pay','stripe-review-first','stripe-review-first','USD',100,1,true,0)")).rejects.toThrow(/permission denied/i);
      await expect(c.query("SELECT credit_fixture.apply_synthetic_payment('forged-event','forged-pay','stripe-review-first','stripe-review-first','USD',100,1,true,0)")).rejects.toThrow(/processor-managed order/i);

    });
  });
  it("durably accepts only verified registered events, retries temporary lookup and ledger failures, and grants once",async()=>{
    await db.order("inbox-order","inbox-user",100,"USD",7);
    await db.registerProcessorAttempt("inbox-order","pi_inbox",true);
    await expect(db.registerProcessorAttempt("inbox-order","pi_inbox_direct")).rejects.toThrow(/mode/i);
    const e=stripeEvent("evt_inbox","pi_inbox");
    const accept=(x:SignedEvent)=>acceptStripeNotice(x,stripeSecret,stripeNow,db);
    await expect(accept({...e,raw:Buffer.concat([e.raw,Buffer.from(" ")])})).rejects.toThrow();
    await expect(accept(stripeEvent("evt_missing","pi_unregistered"))).rejects.toThrow(/attempt/i);
    const admitted=await Promise.all(Array.from({length:5},()=>accept(e)));
    expect(admitted.filter(x=>x==="queued")).toHaveLength(1);
    expect(admitted.filter(x=>x==="duplicate")).toHaveLength(4);
    await expect(accept(stripeEvent("evt_inbox","pi_inbox","payment_intent.processing"))).rejects.toThrow(/collision/i);
    await expect(reconcileStripeFixture(e,stripeSecret,stripeNow,async()=>stripeSnapshot("pi_inbox"),x=>db.applyProcessorSnapshot(x))).rejects.toThrow(/inbox/i);
    expect(await db.balance("inbox-user")).toBe(0);
    let tick=stripeNow,lookups=0;
    const run=(f:()=>Promise<Snapshot>)=>processStripeInboxOnce(db,async()=>{lookups++;return f();},()=>tick);
    expect(await run(async()=>{throw Error("sensitive provider detail");})).toBe("retry");
    const stored=await db.inboxStoredRows("evt_inbox");
    expect(stored.inbox).toHaveLength(1);
    expect(stored.inbox[0]).toMatchObject({state:"retry",reason:"lookup_unavailable"});
    expect(stored.audit).toEqual(expect.arrayContaining([expect.objectContaining({transition:"retry",reason:"lookup_unavailable"})]));
    expect(JSON.stringify(stored)).not.toContain("sensitive provider detail");
    expect(await run(async()=>stripeSnapshot("pi_inbox"))).toBe("empty");
    expect(lookups).toBe(1);
    tick+=5;
    const base=stripeSnapshot("pi_inbox");
    expect(await run(async()=>({...base,intent:{...base.intent,amount:99,amount_received:99},charge:{...base.charge!,amount:99,amount_captured:99}}))).toBe("retry");
    expect(await db.balance("inbox-user")).toBe(0);
    tick+=10;
    expect(await run(async()=>base)).toBe("granted");
    expect(await db.balance("inbox-user")).toBe(7);
    expect(await accept(e)).toBe("duplicate");
    expect(await run(async()=>base)).toBe("empty");
    expect(await db.journalCount("inbox-user","grant")).toBe(1);
  });
  it("exhausted incoherent receipt becomes an attention item; only reviewer can requeue technical failure",async()=>{
    await db.order("inbox-review","inbox-review",100,"USD",9);
    await db.registerProcessorAttempt("inbox-review","pi_inbox_review",true);
    const e=stripeEvent("evt_inbox_review","pi_inbox_review");
    await acceptStripeNotice(e,stripeSecret,stripeNow,db);
    let tick=stripeNow;
    const bad=async()=>({...stripeSnapshot("pi_inbox_review"),refundsComplete:false});
    expect(await processStripeInboxOnce(db,bad,()=>tick)).toBe("retry");
    tick+=5;expect(await processStripeInboxOnce(db,bad,()=>tick)).toBe("retry");
    tick+=10;expect(await processStripeInboxOnce(db,bad,()=>tick)).toBe("manual_review");
    expect(await db.balance("inbox-review")).toBe(0);
    expect(await db.inboxAttention(tick)).toEqual(expect.arrayContaining([expect.objectContaining({reason:"invalid_receipt",count:"1"})]));
    expect(await db.inboxReviewItems()).toEqual(expect.arrayContaining([expect.objectContaining({event:"evt_inbox_review",intent:"pi_inbox_review",reason:"invalid_receipt"})]));
    await db.withFixtureRole("buyer",async c=>{
      for(const sql of ["SELECT * FROM credit_fixture.processor_inbox","SELECT * FROM credit_fixture.inbox_attention(1800000015)","SELECT credit_fixture.requeue_inbox('evt_inbox_review',1800000015)"]){
        await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
      }
    });
    await db.withFixtureRole("owner",async c=>{
      await expect(c.query("SELECT * FROM credit_fixture.inbox_review_items()")).rejects.toThrow(/permission denied/i);
      await expect(c.query("SELECT credit_fixture.requeue_inbox('evt_inbox_review',1800000015)")).rejects.toThrow(/permission denied/i);
    });
    expect(await db.requeueInbox("evt_inbox_review",tick)).toBe("queued");
    expect(await db.requeueInbox("evt_inbox_review",tick)).toBe("not_reviewable");
    expect(await db.inboxAudit("evt_inbox_review")).toEqual(expect.arrayContaining([expect.objectContaining({transition:"requeued",reason:"invalid_receipt",actor:"credit_fixture_stripereview"})]));
    expect(await processStripeInboxOnce(db,async()=>stripeSnapshot("pi_inbox_review"),()=>tick)).toBe("granted");
    expect(await db.balance("inbox-review")).toBe(9);
    const base=stripeSnapshot("pi_inbox_review");
    const pendingRefund={id:"re_review_pending",payment_intent:base.intent.id,charge:base.charge!.id,currency:"usd",amount:10,status:"pending"};
    const pendingEvent=stripeEvent("evt_review_pending","pi_inbox_review","refund.updated",{
      data:{object:{object:"refund",id:pendingRefund.id,payment_intent:base.intent.id,status:"pending"}}
    },tick);
    await acceptStripeNotice(pendingEvent,stripeSecret,tick,db);
    const ambiguous=async()=>({...base,charge:{...base.charge!,amount_refunded:10},refunds:[pendingRefund]});
    expect(await processStripeInboxOnce(db,ambiguous,()=>tick)).toBe("retry");
    tick+=5;expect(await processStripeInboxOnce(db,ambiguous,()=>tick)).toBe("retry");
    tick+=10;expect(await processStripeInboxOnce(db,ambiguous,()=>tick)).toBe("manual_review");
    expect(await db.inboxReviewItems()).toContainEqual(expect.objectContaining({event:"evt_review_pending",reason:"invalid_receipt"}));
    expect(await db.balance("inbox-review")).toBe(9);
  });
  it("success receipt that is still pending retries, and an expired lease cannot finish or fail newer work",async()=>{
    await db.order("inbox-lease","inbox-lease",100,"USD",11);
    await db.registerProcessorAttempt("inbox-lease","pi_inbox_lease",true);
    await acceptStripeNotice(stripeEvent("evt_inbox_lease","pi_inbox_lease"),stripeSecret,stripeNow,db);
    let tick=stripeNow;
    const base=stripeSnapshot("pi_inbox_lease");
    expect(await processStripeInboxOnce(db,async()=>({...base,intent:{...base.intent,status:"processing",amount_received:0,latest_charge:null},charge:null}),()=>tick)).toBe("retry");
    tick+=5;
    const claims=await Promise.all(Array.from({length:6},()=>db.claimInbox(tick)));
    const lease=claims.find(Boolean)!;
    expect(claims.filter(Boolean)).toHaveLength(1);
    tick+=30;
    const next=(await db.claimInbox(tick))!;
    expect(next.event).toBe(lease.event);
    expect(next.generation).toBeGreaterThan(lease.generation);
    const snap={event:"evt_inbox_lease",intent:"pi_inbox_lease",currency:"USD",amount:100,received:100,paid:true,refundedMinor:0,charge:"ch_pi_inbox_lease",review:false};
    expect(await db.finishInbox(lease,snap,tick)).toBe("lease_lost");
    expect(await db.failInbox(lease,"lookup_unavailable",tick)).toBe("lease_lost");
    expect(await db.finishInbox(next,snap,tick)).toBe("granted");
    expect(await db.finishInbox(next,snap,tick)).toBe("lease_lost");
    expect(await db.balance("inbox-lease")).toBe(11);
  });
  it("a dispute receipt must be coherent and review hold cannot be requeued to release by technical reviewer",async()=>{
    await db.order("inbox-dispute","inbox-dispute",100,"USD",13);
    await db.registerProcessorAttempt("inbox-dispute","pi_inbox_dispute",true);
    await acceptStripeNotice(stripeEvent("evt_inbox_dispute_paid","pi_inbox_dispute"),stripeSecret,stripeNow,db);
    expect(await processStripeInboxOnce(db,async()=>stripeSnapshot("pi_inbox_dispute"),()=>stripeNow)).toBe("granted");
    await acceptStripeNotice(stripeEvent("evt_inbox_dispute","pi_inbox_dispute","charge.dispute.created"),stripeSecret,stripeNow,db);
    expect(await processStripeInboxOnce(db,async()=>stripeSnapshot("pi_inbox_dispute"),()=>stripeNow)).toBe("retry");
    const base=stripeSnapshot("pi_inbox_dispute");
    const s={...base,charge:{...base.charge!,disputed:true},disputes:[{id:"du_fixture",payment_intent:"pi_inbox_dispute",charge:base.charge!.id,currency:"usd",amount:100,status:"needs_response"}]};
    expect(await processStripeInboxOnce(db,async()=>s,()=>stripeNow+5)).toBe("manual_review");
    expect(await db.balance("inbox-dispute")).toBe(0);
    expect(await db.requeueInbox("evt_inbox_dispute",stripeNow+5)).toBe("not_reviewable");
  });
  it("authenticated refund hints require the current canonical receipt to catch up, without trusting hints as funds",async()=>{
    await db.order("inbox-refund","inbox-refund",100,"USD",20);await db.registerProcessorAttempt("inbox-refund","pi_inbox_refund",true);
    const intent="pi_inbox_refund",base=stripeSnapshot(intent);
    await acceptStripeNotice(stripeEvent("evt_inbox_refund_paid",intent),stripeSecret,stripeNow,db);
    expect(await processStripeInboxOnce(db,async()=>base,()=>stripeNow)).toBe("granted");
    const signal=(event:string,amount:number)=>stripeEvent(event,intent,"charge.refunded",{data:{object:{object:"charge",id:base.charge!.id,payment_intent:intent,amount_refunded:amount}}});
    await acceptStripeNotice(signal("evt_inbox_refund_first",25),stripeSecret,stripeNow,db);
    expect(await processStripeInboxOnce(db,async()=>refunded(intent,25),()=>stripeNow)).toBe("refund");
    expect(await db.balance("inbox-refund")).toBe(15);
    await acceptStripeNotice(signal("evt_inbox_refund_second",50),stripeSecret,stripeNow,db);
    expect(await processStripeInboxOnce(db,async()=>refunded(intent,25),()=>stripeNow)).toBe("retry");
    expect(await db.balance("inbox-refund")).toBe(15);
    expect(await processStripeInboxOnce(db,async()=>refunded(intent,50),()=>stripeNow+5)).toBe("refund");
    expect(await db.balance("inbox-refund")).toBe(10);
    const s=refunded(intent,50);
    const newRefund={id:"re_inbox_later",payment_intent:intent,charge:base.charge!.id,currency:"usd",amount:25,status:"pending"};
    const event=stripeEvent("evt_inbox_refund_terminal",intent,"refund.updated",{data:{object:{object:"refund",id:newRefund.id,payment_intent:intent,status:"succeeded"}}});
    await acceptStripeNotice(event,stripeSecret,stripeNow+5,db);
    expect(await processStripeInboxOnce(db,async()=>({...s,refunds:[...s.refunds,newRefund]}),()=>stripeNow+5)).toBe("retry");
    expect(await processStripeInboxOnce(db,async()=>({...s,charge:{...s.charge!,amount_refunded:75},refunds:[...s.refunds,{...newRefund,status:"succeeded"}]}),()=>stripeNow+10)).toBe("refund");
    expect(await db.balance("inbox-refund")).toBe(5);
  });
  it("an overdue inbox is visible even if no worker runs, and crashed leases reach review after bounded claims",async()=>{
    await db.order("inbox-overdue","inbox-overdue",100,"USD",5);await db.registerProcessorAttempt("inbox-overdue","pi_inbox_overdue",true);
    await acceptStripeNotice(stripeEvent("evt_inbox_overdue","pi_inbox_overdue"),stripeSecret,stripeNow,db);
    expect(await db.inboxAttention(stripeNow+31)).toEqual(expect.arrayContaining([expect.objectContaining({reason:"queued_overdue",count:"1"})]));
    const first=(await db.claimInbox(stripeNow+31))!;
    expect(await db.inboxAttention(stripeNow+61)).toEqual(expect.arrayContaining([expect.objectContaining({reason:"lease_overdue",count:"1"})]));
    expect((await db.claimInbox(stripeNow+61))?.event).toBe(first.event);
    expect((await db.claimInbox(stripeNow+91))?.event).toBe(first.event);
    expect(await db.claimInbox(stripeNow+121)).toBeNull();
    expect(await db.inboxAttention(stripeNow+121)).toEqual(expect.arrayContaining([expect.objectContaining({reason:"lease_expired",count:"1"})]));
    expect(await db.requeueInbox(first.event,stripeNow+121)).toBe("queued");
    const last=(await db.claimInbox(stripeNow+121))!;
    expect(last.generation).toBeGreaterThan(first.generation);
    expect(await db.failInbox(first,"lookup_unavailable",stripeNow+121)).toBe("lease_lost");
    expect(await db.finishInbox(last,{event:last.event,intent:last.intent,currency:"USD",amount:100,received:100,paid:true,refundedMinor:0,charge:"ch_pi_inbox_overdue",review:false},stripeNow+121)).toBe("granted");
  });
  it("lookup deadline aborts an unresponsive adapter; committed grant survives lost acknowledgement",async()=>{
    await db.order("inbox-deadline","inbox-deadline",100,"USD",19);await db.registerProcessorAttempt("inbox-deadline","pi_inbox_deadline",true);
    await acceptStripeNotice(stripeEvent("evt_inbox_deadline","pi_inbox_deadline"),stripeSecret,stripeNow,db);
    let signal:AbortSignal|undefined;
    expect(await processStripeInboxOnce(db,async(_intent,s)=>{signal=s;return new Promise<Snapshot>(()=>{});},()=>stripeNow,10)).toBe("retry");
    expect(signal?.aborted).toBe(true);
    const port={enqueueInbox:db.enqueueInbox.bind(db),claimInbox:db.claimInbox.bind(db),failInbox:db.failInbox.bind(db),finishInbox:async(...args:Parameters<typeof db.finishInbox>)=>{await db.finishInbox(...args);throw Error("simulated lost commit acknowledgement");}};
    expect(await processStripeInboxOnce(port,async()=>stripeSnapshot("pi_inbox_deadline"),()=>stripeNow+5)).toBe("lease_lost");
    expect(await db.balance("inbox-deadline")).toBe(19);
    expect(await db.journalCount("inbox-deadline","grant")).toBe(1);
    expect(await db.claimInbox(stripeNow+60)).toBeNull();
  });
  it("ingress, reconciliation and technical review roles cannot cross transaction boundaries",async()=>{
    const enqueue="SELECT credit_fixture.enqueue_inbox('evt_forged','pi_inbox','payment_intent.succeeded','pi_inbox',NULL,NULL,1800000000)";
    const claim="SELECT * FROM credit_fixture.claim_inbox(1800000000)";
    const finish="SELECT credit_fixture.finish_inbox('evt_inbox',1,1800000000,'pi_inbox','USD',100,100,true,0,'ch_pi_inbox',false)";
    const requeue="SELECT credit_fixture.requeue_inbox('evt_inbox',1800000000)";
    const review="SELECT * FROM credit_fixture.inbox_review_items()";
    const shared="SELECT credit_fixture.reconcile_processor_snapshot_internal('evt_forged','pi_inbox','USD',100,100,true,0,'ch_pi_inbox',false)";
    for(const [role,denied] of [["stripeIngress",[claim,finish,requeue,review]],["stripeReconcile",[enqueue,requeue,review]],["stripeReview",[enqueue,claim,finish]]] as const){
      await db.withFixtureRole(role,async c=>{
        for(const sql of [...denied,shared,"SELECT * FROM credit_fixture.processor_inbox","UPDATE credit_fixture.processor_inbox SET state='applied'","DELETE FROM credit_fixture.processor_inbox_audit","SET ROLE credit_fixture_writer_definer"]){
          await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
        }
      });
    }
    await expect(acceptStripeNotice(stripeEvent("evt_missing_hint","pi_inbox_refund","charge.refunded"),stripeSecret,stripeNow,db)).rejects.toThrow(/hint/i);
    expect(await db.balance("inbox-user")).toBe(7);
  });
  it("real Atlas sign-in drives a server-priced sandbox purchase into the same account's durable wallet",async()=>{
    let tick=Date.now(),reads:string[]=[],loseReply=true;
    const checkout=db.checkoutRuntime();
    const f=await atlasFixture({now:()=>tick,creditCheckout:{...checkout,view:async account=>{reads.push(account);return checkout.view(account);},start:async(...args)=>{const result=await checkout.start(...args);if(result==="created"&&loseReply){loseReply=false;throw Error("simulated lost commit reply");}return result;}}});
    try{
      const unsigned=await f.get(CREDIT_CHECKOUT_PATH);
      expect(unsigned.response.status).toBe(200);expect(unsigned.body).not.toContain("Start test checkout");expect(reads).toEqual([]);
      const cookie=await f.signIn(SUBJECT),otherCookie=await f.signIn(OTHER_SUBJECT);
      const account=researchAccountKeyForSubject(f.settings.identitySecret,SUBJECT);
      const other=researchAccountKeyForSubject(f.settings.identitySecret,OTHER_SUBJECT);
      expect((await f.get("/atlas/account",cookie)).body).toContain(CREDIT_CHECKOUT_PATH);
      const page=await f.get(CREDIT_CHECKOUT_PATH,cookie);
      expect(page.response.status).toBe(200);expect(page.response.headers.get("cache-control")).toBe("private, no-store");
      expect(page.body).toContain("Available credits: <strong>0</strong>");expect(page.body).toContain("Test checkout only");
      expect(page.body).not.toContain(account);
      expect(reads).toEqual([account]);
      const field=(name:string)=>new RegExp('name="'+name+'" value="([^"]+)"').exec(page.body)![1]!;
      const fields={offer:field("offer"),request:field("request"),expires:field("expires"),price:field("price"),currency:field("currency"),units:field("units"),csrf:field("csrf")};
      expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie:otherCookie})).status).toBe(403);
      expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie,origin:"https://evil.example"})).status).toBe(403);
      expect((await f.post(CREDIT_CHECKOUT_PATH,{...fields,account:other},{cookie})).status).toBe(400);
      expect((await f.post(CREDIT_CHECKOUT_PATH,{...fields,amount:"1"},{cookie})).status).toBe(400);
      expect((await f.post(CREDIT_CHECKOUT_PATH,{...fields,offer:"fixture_large_v1"},{cookie})).status).toBe(403);
      expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie:cookie+"forged"})).status).toBe(403);
      const dupBody=new URLSearchParams(fields).toString()+"&offer=fixture_large_v1";
      expect((await rawRequest(f.base,CREDIT_CHECKOUT_PATH,{method:"POST",headers:{cookie,origin:f.base,"content-type":"application/x-www-form-urlencoded","content-length":String(Buffer.byteLength(dupBody))},body:dupBody})).status).toBe(400);
      expect((await checkout.view(account)).orders).toHaveLength(0);
      const responses=await Promise.all(Array.from({length:5},()=>f.post(CREDIT_CHECKOUT_PATH,fields,{cookie})));
      expect(responses.map(x=>x.status).sort()).toEqual([303,303,303,303,503]);
      expect(responses.filter(x=>x.status===303).every(x=>x.headers.get("location")===CREDIT_CHECKOUT_PATH)).toBe(true);
      expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie})).status).toBe(303);
      const orders=(await checkout.view(account)).orders;
      expect(orders).toHaveLength(1);expect(orders[0]).toMatchObject({status:"pending",units:40,amountMinor:100,currency:"USD"});
      expect((await checkout.view(other)).orders).toEqual([]);
      expect(await checkout.start(account,fields.request,{id:fields.offer,amountMinor:99,units:40,currency:"USD"})).toBe("conflict");
      expect(await checkout.start(account,randomUUID(),{id:fields.offer,amountMinor:99,units:40,currency:"USD"})).toBe("invalid_offer");
      expect((await f.get(CREDIT_CHECKOUT_PATH,otherCookie)).body).not.toContain(orders[0].reference);
      expect(await db.balance(account)).toBe(0);
      const intent=await db.checkoutIntentForTest(account,fields.request);
      await acceptStripeNotice(stripeEvent("evt_atlas_checkout",intent),stripeSecret,stripeNow,db);
      expect(await processStripeInboxOnce(db,async()=>stripeSnapshot(intent),()=>stripeNow)).toBe("granted");
      expect(await db.balance(account)).toBe(40);expect(await db.balance(other)).toBe(0);
      expect((await f.get(CREDIT_CHECKOUT_PATH,cookie)).body).toContain("Available credits: <strong>40</strong>");
      expect((await checkout.view(account)).orders[0].status).toBe("credited");
      await db.provider("atlas-credit-pool",100);await db.quote("atlas-credit-service",30,{"atlas-credit-pool":10});
      expect(await db.queueSupplier(account,"atlas-credit-use","atlas-credit-service",30,now)).toBe("queued");
      let sentKey:string|undefined;
      const supplier:SupplierAdapter={send:async key=>{sentKey=key;},lookup:async key=>key===sentKey?{key,receipt:"receipt-atlas",usable:true,actual:{"atlas-credit-pool":4}}:null};
      expect(await processSupplierOnce(db,supplier,()=>now,"atlas-credit-use")).toBe("settled");
      expect(await db.poolView("atlas-credit-pool")).toEqual({held:0,spent:4});
      expect((await f.get(CREDIT_CHECKOUT_PATH,cookie)).body).toContain("Available credits: <strong>10</strong>");
      expect(await db.journalCount(account,"grant")).toBe(1);
      const refundEvent=stripeEvent("evt_atlas_checkout_rounding",intent,"charge.refunded",{data:{object:{object:"charge",id:"ch_"+intent,payment_intent:intent,amount_refunded:1}}});
      await acceptStripeNotice(refundEvent,stripeSecret,stripeNow,db);
      expect(await processStripeInboxOnce(db,async()=>refunded(intent,1),()=>stripeNow)).toBe("refund");
      expect((await checkout.view(account)).orders[0].status).toBe("partially_refunded");
      expect((await checkout.view(account)).available).toBe(10); // one cent rounds to zero units
      expect((await f.get(CREDIT_CHECKOUT_PATH,cookie)).body).toContain("Partially refunded");
      await db.withFixtureRole("stripeCheckout",async c=>{
        for(const sql of ["SELECT * FROM credit_fixture.orders","SELECT * FROM credit_fixture.checkout_purchases","SELECT * FROM credit_fixture.processor_attempts","SELECT * FROM credit_fixture.claim_inbox(1800000000)","UPDATE credit_fixture.lots SET spent=0","SELECT credit_fixture.apply_verified_payment('forged','forged','forged','forged','USD',100,1,true,0)","SET ROLE credit_fixture_writer_definer"]){
          await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
        }
      });
      for(const role of ["buyer","owner","stripeIngress","stripeReconcile"] as const)await db.withFixtureRole(role,async c=>{
        await expect(c.query("SELECT * FROM credit_fixture.checkout_history($1)",[account])).rejects.toThrow(/permission denied/i);
        await expect(c.query("SELECT credit_fixture.start_checkout($1,$2,'fixture_small_v1',100,'USD',40)",[account,fields.request])).rejects.toThrow(/permission denied/i);
      });
      // A freshly loaded offer cannot be altered or accepted after its signed expiry.
      tick+=11*60*1000;
      expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie})).status).toBe(403);
      const accountPage=await f.get("/atlas/account",cookie);
      const logout=await f.post("/atlas/auth/logout-everywhere",{csrf:tokenFor(accountPage.body,"/atlas/auth/logout-everywhere"),return:"/atlas/account"},{cookie});
      expect(logout.status).toBe(303);
      expect((await f.post(CREDIT_CHECKOUT_PATH,fields,{cookie})).status).toBe(403);
    } finally{await closeAtlasServers();}
  });
  it("leave a claimed inbox item unresolved for actual restart recovery",async()=>{
    await db.order("inbox-restart","inbox-restart",100,"USD",17);await db.registerProcessorAttempt("inbox-restart","pi_inbox_restart",true);
    await acceptStripeNotice(stripeEvent("evt_inbox_restart","pi_inbox_restart"),stripeSecret,stripeNow,db);
    const claim=await db.claimInbox(stripeNow);
    expect(claim?.event).toBe("evt_inbox_restart");
    expect(await db.balance("inbox-restart")).toBe(0);
  });
  it("pending and out-of-order notifications don't grant or resurrect refunded units",async()=>{
    await db.order("orderly","orderly",500,"USD",100);
    await db.notice(signed({event:"orderly-1",payment:"pay-orderly"}),key,now,async()=>paid("orderly","orderly",{paid:false}));
    expect(await db.balance("orderly")).toBe(0);
    await db.notice(signed({event:"orderly-3",payment:"pay-orderly"}),key,now,async()=>paid("orderly","orderly",{revision:3,refundedUnits:100}));
    await db.notice(signed({event:"orderly-2",payment:"pay-orderly"}),key,now,async()=>paid("orderly","orderly",{revision:2}));
    expect(await db.balance("orderly")).toBe(0);
  });
  it("parallel buyer requests reserve all pools atomically; retry dispatch only once",async()=>{
    await setup("race",60,50);
    const rs=await Promise.allSettled(Array.from({length:9},(_,i)=>db.reserve("race","race-op-"+i,"race-quote",30)));
    expect(rs.filter(x=>x.status==="fulfilled")).toHaveLength(2);
    expect(await db.balance("race")).toBe(0);
    expect(await db.poolView("race-a")).toEqual({held:20,spent:0});
    expect(await db.poolView("race-b")).toEqual({held:50,spent:0});
    const first=rs.findIndex(x=>x.status==="fulfilled"), id="race-op-"+first;
    expect(await db.reserve("race",id,"race-quote",30)).toBe("duplicate");
    expect((await Promise.all(Array.from({length:6},()=>db.dispatch("race",id)))).filter(Boolean)).toHaveLength(1);
    await expect(db.reserve("race",id,"race-quote",29)).rejects.toThrow();
    await expect(db.dispatch("signed",id)).rejects.toThrow();
    await db.finish("race",id,true,{"race-a":8,"race-b":20});
    await db.finish("race",id,true,{"race-b":20,"race-a":8});
    expect(await db.journalCount("race","settle")).toBe(1);
    expect(await db.poolView("race-b")).toEqual({held:25,spent:20});
  });
  it("provider cap shared across accounts — second pool denial rolls back everything",async()=>{
    await setup("global",100,25); await fund("other");
    const rs=await Promise.allSettled([db.reserve("global","op-g","global-quote",30),db.reserve("other","op-o","global-quote",30)]);
    expect(rs.filter(x=>x.status==="fulfilled")).toHaveLength(1);
    expect(await db.balance("global")+await db.balance("other")).toBe(170);
    expect(await db.poolView("global-a")).toEqual({held:10,spent:0});
    expect(await db.poolView("global-b")).toEqual({held:25,spent:0});
  });
  it("cancellation fences late success; provider costs retained, no customer debit",async()=>{
    await setup("cancel");
    await db.reserve("cancel","op-c","cancel-quote",30); await db.dispatch("cancel","op-c");
    await db.abandon("cancel","op-c"); await db.abandon("cancel","op-c");
    expect(await db.balance("cancel")).toBe(100);
    expect(await db.poolView("cancel-b")).toEqual({held:25,spent:0});
    await db.finish("cancel","op-c",true,{"cancel-a":15,"cancel-b":40});
    expect(await db.balance("cancel")).toBe(100);
    expect(await db.poolView("cancel-b")).toEqual({held:0,spent:40});
    expect(await db.dispatch("cancel","op-c")).toBe(false);
    await db.reserve("cancel","op-undispatched","cancel-quote",30);
    await db.abandon("cancel","op-undispatched");
    expect(await db.poolView("cancel-b")).toEqual({held:0,spent:40});
  });
  it("unknown actuals and conflicting completions roll back; unusable completion records provider spend without billing",async()=>{
    await setup("unusable",100,50);
    await db.reserve("unusable","op-u","unusable-quote",30); await db.dispatch("unusable","op-u");
    await expect(db.finish("unusable","op-u",false,{"unusable-a":3})).rejects.toThrow();
    expect(await db.balance("unusable")).toBe(70);
    expect(await db.poolView("unusable-b")).toEqual({held:25,spent:0});
    await db.finish("unusable","op-u",false,{"unusable-a":3,"unusable-b":61});
    expect(await db.balance("unusable")).toBe(100);
    expect(await db.poolView("unusable-b")).toEqual({held:0,spent:61});
    await expect(db.finish("unusable","op-u",true,{"unusable-a":3,"unusable-b":61})).rejects.toThrow();
    await expect(db.reserve("unusable","op-u2","unusable-quote",30)).rejects.toThrow();
    expect(await db.poolView("unusable-a")).toEqual({held:0,spent:3});
  });
  it("simultaneous abandon and usable settlement have only the two serial outcomes",async()=>{
    await setup("late");
    await db.reserve("late","op-l","late-quote",30); await db.dispatch("late","op-l");
    await Promise.all([db.abandon("late","op-l"),db.finish("late","op-l",true,{"late-a":3,"late-b":4})]);
    // Settlement first: debit 30 and no abandon entry; abandonment first: no debit.
    const abandoned=await db.journalCount("late","abandon");
    expect([0,1]).toContain(abandoned);
    expect(await db.balance("late")).toBe(abandoned===1?100:70);
    expect(await db.poolView("late-b")).toEqual({held:0,spent:4});
    expect(await db.journalCount("late","settle")).toBe(1);
  });
  it("partial refund/chargeback withdraw only their purchase lot; debt recorded after consumption",async()=>{
    await setup("refund"); await db.order("other-refund","refund",500,"USD",100);
    await db.notice(signed({event:"other-refund-paid",payment:"pay-other-refund"}),key,now,async()=>paid("other-refund","refund"));
    await db.reserve("refund","op-r","refund-quote",30); await db.dispatch("refund","op-r");
    await db.finish("refund","op-r",true,{"refund-a":7,"refund-b":20});
    await db.reserve("refund","op-r2","refund-quote",30); await db.dispatch("refund","op-r2");
    await db.notice(signed({event:"refund-partial",payment:"pay-refund"}),key,now,async()=>paid("refund","refund",{revision:2,refundedUnits:80}));
    expect(await db.balance("refund")).toBe(100);
    expect(await db.debt("refund")).toBe(10);
    await db.finish("refund","op-r2",true,{"refund-a":7,"refund-b":20});
    expect(await db.balance("refund")).toBe(100);
    await db.notice(signed({event:"refund-reversed",payment:"pay-refund"}),key,now,async()=>paid("refund","refund",{revision:3,refundedUnits:100}));
    expect(await db.balance("refund")).toBe(100);
    expect(await db.debt("refund")).toBe(30);
    expect(await db.reserve("refund","op-r-other-lot","refund-quote",30)).toBe("reserved");
    expect(await db.balance("refund")).toBe(70);
    expect(await db.debt("refund")).toBe(30);
    await db.abandon("refund","op-r-other-lot");
    expect(await db.balance("refund")).toBe(100);
  });
  it("supplier outbox reserves atomically, prevents legacy bypass and reconciles a lost send response once",async()=>{
    await setup("supp-reply",60,25);
    const requests=await Promise.all(Array.from({length:5},()=>db.queueSupplier("supp-reply","supp-r","supp-reply-quote",30,now)));
    expect(requests.sort()).toEqual(["duplicate","duplicate","duplicate","duplicate","queued"]);
    await expect(db.queueSupplier("supp-reply","supp-r2","supp-reply-quote",30,now)).rejects.toThrow();
    await expect(db.queueSupplier("signed","supp-r","supp-reply-quote",30,now)).rejects.toThrow();
    expect(await db.balance("supp-reply")).toBe(30);
    await expect(db.dispatch("supp-reply","supp-r")).rejects.toThrow(/outbox/);
    await expect(db.finish("supp-reply","supp-r",true,{"supp-reply-a":1,"supp-reply-b":1})).rejects.toThrow(/outbox/);
    let sends=0,receipt:SupplierReceipt|undefined;
    const adapter:SupplierAdapter={send:async key=>{sends++;receipt={key,receipt:"receipt-r",usable:true,actual:{"supp-reply-a":7,"supp-reply-b":19}};throw Error("lost reply");},
      lookup:async()=>receipt??null};
    const results=await Promise.all(Array.from({length:5},()=>processSupplierOnce(db,adapter,()=>now,"supp-r")));
    expect(results.filter(r=>r==="settled")).toHaveLength(1);expect(sends).toBe(1);
    expect(await db.balance("supp-reply")).toBe(30);
    expect(await db.poolView("supp-reply-b")).toEqual({held:0,spent:19});
    expect(await db.journalCount("supp-reply","settle")).toBe(1);
    expect(await processSupplierOnce(db,adapter,()=>now+60,"supp-r")).toBe("empty");
  });
  it("supplier receipt must bind the dispatch key and complete pool costs; stale lease cannot settle",async()=>{
    await setup("supp-fence");await db.queueSupplier("supp-fence","supp-f","supp-fence-quote",30,now);
    const old=(await db.claimSupplier(now,"supp-f"))!;
    expect(old.send).toBe(true);
    const current=(await db.claimSupplier(now+30,"supp-f"))!;
    expect(current.send).toBe(false);expect(current.key).toBe(old.key);
    const good={key:old.key,receipt:"receipt-f",usable:true,actual:{"supp-fence-a":7,"supp-fence-b":18}};
    expect(await db.finishSupplier(old,good,now+30)).toBe("stale");
    await expect(db.finishSupplier(current,{...good,key:"bad"},now+30)).rejects.toThrow();
    await expect(db.finishSupplier(current,{...good,actual:{"supp-fence-a":7}},now+30)).rejects.toThrow();
    expect(await db.poolView("supp-fence-b")).toEqual({held:25,spent:0});
    expect(await db.finishSupplier(current,good,now+30)).toBe("settled");
    expect(await db.finishSupplier(current,good,now+30)).toBe("stale");
    expect(await db.balance("supp-fence")).toBe(70);
  });
  it("supplier unresolved outcome becomes owner attention, releases only customer hold and permits lookup-only recovery",async()=>{
    await setup("supp-unknown");await db.queueSupplier("supp-unknown","supp-u","supp-unknown-quote",30,now);
    let sends=0,lookups=0;
    const adapter:SupplierAdapter={send:async()=>{sends++;throw Error("request outcome uncertain");},lookup:async()=>{lookups++;return null;}};
    expect(await processSupplierOnce(db,adapter,()=>now,"supp-u")).toBe("retry");
    expect(await processSupplierOnce(db,adapter,()=>now+5,"supp-u")).toBe("retry");
    expect(await processSupplierOnce(db,adapter,()=>now+10,"supp-u")).toBe("review");
    expect([sends,lookups]).toEqual([1,3]);
    expect(await db.balance("supp-unknown")).toBe(100);
    expect(await db.poolView("supp-unknown-b")).toEqual({held:25,spent:0});
    expect(await db.supplierAttention(now+10)).toContainEqual({reason:"unknown_receipt",count:"1"});
    expect(await db.requeueSupplier("supp-u",now+11)).toBe("queued");
    let recoverySends=0;
    const late:SupplierAdapter={send:async()=>{recoverySends++;throw Error("must not resend");},lookup:async key=>({key,receipt:"receipt-u",usable:true,actual:{"supp-unknown-a":4,"supp-unknown-b":9}})};
    expect(await processSupplierOnce(db,late,()=>now+11,"supp-u")).toBe("settled");expect(recoverySends).toBe(0);
    expect(await db.balance("supp-unknown")).toBe(100);
    expect(await db.poolView("supp-unknown-b")).toEqual({held:0,spent:9});
    expect(await db.requeueSupplier("supp-u",now+12)).toBe("not_reviewable");
  });
  it("supplier cancellation before claim never sends; after claim retains late supplier cost without user debit",async()=>{
    await setup("supp-cancel");await db.queueSupplier("supp-cancel","supp-c1","supp-cancel-quote",30,now);
    await db.abandon("supp-cancel","supp-c1");
    expect(await db.claimSupplier(now,"supp-c1")).toBeNull();
    expect(await db.balance("supp-cancel")).toBe(100);
    await db.queueSupplier("supp-cancel","supp-c2","supp-cancel-quote",30,now);
    const job=(await db.claimSupplier(now,"supp-c2"))!;
    await db.abandon("supp-cancel","supp-c2");
    expect(await db.finishSupplier(job,{key:job.key,receipt:"receipt-c",usable:true,actual:{"supp-cancel-a":2,"supp-cancel-b":5}},now)).toBe("settled");
    expect(await db.balance("supp-cancel")).toBe(100);
    expect(await db.poolView("supp-cancel-b")).toEqual({held:0,spent:5});
  });
  it("supplier receipt collision rolls back both wallet debit and provider actual",async()=>{
    await setup("supp-collision");await db.queueSupplier("supp-collision","supp-d1","supp-collision-quote",30,now);
    const a=(await db.claimSupplier(now,"supp-d1"))!;
    const actual={"supp-collision-a":3,"supp-collision-b":6};
    expect(await db.finishSupplier(a,{key:a.key,receipt:"receipt-unique",usable:true,actual},now)).toBe("settled");
    await db.queueSupplier("supp-collision","supp-d2","supp-collision-quote",30,now);
    const b=(await db.claimSupplier(now,"supp-d2"))!;
    await expect(db.finishSupplier(b,{key:b.key,receipt:"receipt-unique",usable:true,actual},now)).rejects.toThrow(/unique/i);
    expect(await db.poolView("supp-collision-b")).toEqual({held:25,spent:6});
    expect(await db.balance("supp-collision")).toBe(40);
    expect(await db.journalCount("supp-collision","settle")).toBe(1);
    expect(await db.finishSupplier(b,{key:b.key,receipt:"receipt-new",usable:false,actual},now)).toBe("settled");
    expect(await db.balance("supp-collision")).toBe(70);
    expect(await db.poolView("supp-collision-b")).toEqual({held:0,spent:12});
  });
  it("supplier crashed leases become visible before a worker runs; bounded recovery only ever looks up",async()=>{
    await setup("supp-expiry");await db.queueSupplier("supp-expiry","supp-e","supp-expiry-quote",30,now);
    const first=(await db.claimSupplier(now,"supp-e"))!;
    expect(await db.supplierAttention(now+30)).toContainEqual({reason:"overdue",count:"1"});
    const second=(await db.claimSupplier(now+30,"supp-e"))!,third=(await db.claimSupplier(now+60,"supp-e"))!;
    expect([first.send,second.send,third.send]).toEqual([true,false,false]);
    expect(await db.claimSupplier(now+90,"supp-e")).toBeNull();
    expect(await db.supplierAttention(now+90)).toContainEqual({reason:"lease_expired",count:"1"});
    expect(await db.balance("supp-expiry")).toBe(100);
    expect(await db.poolView("supp-expiry-b")).toEqual({held:25,spent:0});
    expect(await db.requeueSupplier("supp-e",now+91)).toBe("queued");
    const recovered=(await db.claimSupplier(now+91,"supp-e"))!;
    expect(recovered.send).toBe(false);expect(recovered.key).toBe(first.key);
    expect(await db.finishSupplier(recovered,{key:recovered.key,receipt:"receipt-e",usable:false,actual:{"supp-expiry-a":0,"supp-expiry-b":0}},now+91)).toBe("settled");
    expect(await db.poolView("supp-expiry-b")).toEqual({held:0,spent:0});
  });
  it("supplier timeout aborts the local adapter, does not authorize another send and keeps the hold",async()=>{
    await setup("supp-time");await db.queueSupplier("supp-time","supp-t","supp-time-quote",30,now);
    let sends=0,aborted=0;
    const adapter:SupplierAdapter={send:async(_key,signal)=>{sends++;signal.addEventListener("abort",()=>aborted++);return new Promise(()=>{});},lookup:async(_key,signal)=>{signal.addEventListener("abort",()=>aborted++);return new Promise(()=>{});}};
    expect(await processSupplierOnce(db,adapter,()=>now,"supp-t",10)).toBe("retry");
    expect([sends,aborted]).toEqual([1,2]);
    expect(await db.poolView("supp-time-b")).toEqual({held:25,spent:0});
    let recoverySends=0;
    const done:SupplierAdapter={send:async()=>{recoverySends++;throw Error("must not send");},lookup:async key=>({key,receipt:"receipt-t",usable:false,actual:{"supp-time-a":1,"supp-time-b":2}})};
    expect(await processSupplierOnce(db,done,()=>now+5,"supp-t")).toBe("settled");expect(recoverySends).toBe(0);
    expect(await db.balance("supp-time")).toBe(100);
  });
  it("supplier restricted service roles cannot bypass wallet or review boundaries",async()=>{
    for(const role of ["buyer","owner","worker","stripeCheckout","supplierQueue","supplierReview"] as const)
      await db.withFixtureRole(role,async c=>{await expect(c.query("SELECT * FROM credit_fixture.claim_supplier($1,NULL)",[now])).rejects.toThrow(/permission denied/i);});
    for(const role of ["supplierQueue","supplierWorker","supplierReview"] as const)
      await db.withFixtureRole(role,async c=>{
        for(const sql of ["SELECT * FROM credit_fixture.supplier_outbox","UPDATE credit_fixture.providers SET spent=0","SELECT credit_fixture.worker_finish_internal('a','b',true,'{}')","SET ROLE credit_fixture_writer_definer"])
          await expect(c.query(sql)).rejects.toThrow(/permission denied/i);
      });
    await db.withFixtureRole("supplierWorker",async c=>{await expect(c.query("SELECT credit_fixture.requeue_supplier('supp-u',$1)",[now])).rejects.toThrow(/permission denied/i);});
  });
  it("supplier claim persists before a simulated crash for actual restart recovery",async()=>{
    await setup("supp-restart");await db.queueSupplier("supp-restart","supp-restart-op","supp-restart-quote",30,now);
    const job=(await db.claimSupplier(now,"supp-restart-op"))!;
    expect(job.send).toBe(true);expect(await db.balance("supp-restart")).toBe(70);
  });
  it("Apify loopback read adapter reconciles only the configured account's bound runs and preserves wallet",async()=>{
    const provider="ap-http-account",op="ap-http-op",r="ap-http-run";
    await apRegister("ap-http",op,provider,r);
    await apRegister("ap-http-other","ap-http-other-op","ap-http-other-account","ap-http-other-run");
    await apRegister("ap-http-pending","ap-http-pending-op",provider,null);
    const cycle={startAt:new Date(apStart).toISOString(),endAt:new Date(apEnd).toISOString()};
    const requests:string[]=[];
    const json=(data:unknown)=>JSON.stringify({data});
    const bodies:Record<string,string>={
      "/v2/users/me":json({id:"ap-http-billing"}),
      "/v2/users/me/limits":json({monthlyUsageCycle:cycle,limits:{maxMonthlyUsageUsd:10},current:{monthlyUsageUsd:9}}),
      ["/v2/actor-runs/"+r]:json({id:r,actId:"fixture-actor",userId:"fixture-starter",status:"SUCCEEDED",
        startedAt:new Date(apStart+1000).toISOString(),finishedAt:new Date(apDone).toISOString(),usageTotalUsd:0.02}),
      "/v2/users/me/usage/monthly":json({usageCycle:cycle,totalUsageCreditsUsdAfterVolumeDiscount:8})
    };
    const server=createServer((req,res)=>{
      requests.push(req.method+" "+req.url);const body=bodies[req.url??""];
      if(!body||req.method!=="GET"||req.headers.authorization!=="Bearer synthetic-apify-token"){res.writeHead(403).end();return;}
      res.writeHead(200,{"content-type":"application/json"}).end(body);
    });
    try{
      await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
      let tick=apAt;
      const reader=new FakeApifyReader("http://127.0.0.1:"+(server.address() as AddressInfo).port,"ap-http-billing",provider,db,()=>++tick);
      expect(await db.apifyBoundReads(provider,apStart,apEnd)).toEqual([{op,run:r}]);
      expect(await db.apifyBoundReads(provider,apStart+1,apEnd)).toEqual([]);
      const snap=await reader.refresh();
      expect(requests).toEqual(["GET /v2/users/me","GET /v2/users/me/limits","GET /v2/actor-runs/"+r,"GET /v2/users/me/usage/monthly"]);
      expect(apifyMonitorRows(snap,tick)[1].forYou).toContain("$7.98");
      expect(apifyMonitorRows(snap,tick)[1].forYou).toContain("1 unresolved");
      expect((await db.apifyVariance(provider,apStart,apEnd))[0]).toMatchObject({known_run_usd:"0.02",unresolved_count:"1"});
      expect(await db.apifyVariance("ap-http-other-account",apStart,apEnd)).toEqual([]);
      expect(await db.balance("ap-http")).toBe(70);
      expect(await db.journalCount("ap-http","settle")).toBe(0);
      for(const role of ["buyer","owner","apifyBind"] as const)await db.withFixtureRole(role,async c=>
        await expect(c.query("SELECT * FROM credit_fixture.apify_bound_reads($1,$2,$3)",[provider,apStart,apEnd])).rejects.toThrow(/permission denied/i));
    }finally{server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));}
    // Leave unresolved synthetic supplier holds as-is; the isolated database is destroyed after restart checks.
  });
  it("Apify binding and wallet/provider reservation commit atomically before any send authorization",async()=>{
    await setup("ap-queue",60,25);
    const create=()=>db.apifyQueue("ap-queue","ap-queue-op","ap-queue-quote",30,now,"ap-queue-account","fixture-actor","fixture-starter",apStart,apEnd,apStart+500);
    expect((await Promise.all(Array.from({length:5},create))).sort()).toEqual(["duplicate","duplicate","duplicate","duplicate","queued"]);
    expect(await db.balance("ap-queue")).toBe(30);
    expect(await db.apifyLatest("ap-queue-account",apStart,apEnd)).toMatchObject([{op:"ap-queue-op",bound:false,dispatched:false,cost_usd:null}]);
    await expect(db.apifyQueue("ap-queue","ap-queue-op","ap-queue-quote",30,now,"ap-queue-account","wrong-actor","fixture-starter",apStart,apEnd,apStart+500)).rejects.toThrow(/conflicting/);
    await expect(db.apifyQueue("ap-queue","ap-queue-over","ap-queue-quote",30,now,"ap-queue-account","fixture-actor","fixture-starter",apStart,apEnd,apStart+500)).rejects.toThrow();
    expect(await db.apifyLatest("ap-queue-account",apStart,apEnd)).toHaveLength(1);
    const l=(await db.claimSupplier(now,"ap-queue-op"))!;
    expect(l.send).toBe(true);
    expect(await db.apifyLatest("ap-queue-account",apStart,apEnd)).toMatchObject([{op:l.op,bound:false,dispatched:true,cost_usd:null}]);
    expect((await db.claimSupplier(now+30,l.op))?.send).toBe(false);
    await db.abandon("ap-queue",l.op);
  });
  it("Apify cannot retrofit a generic job or treat a verified zero cost as unknown",async()=>{
    await setup("ap-legacy");
    await db.queueSupplier("ap-legacy","ap-legacy-op","ap-legacy-quote",30,now);
    await expect(db.apifyQueue("ap-legacy","ap-legacy-op","ap-legacy-quote",30,now,"ap-legacy-account","fixture-actor","fixture-starter",apStart,apEnd,apStart+500)).rejects.toThrow(/conflicting/);
    expect(await db.apifyLatest("ap-legacy-account",apStart,apEnd)).toEqual([]);
    await db.abandon("ap-legacy","ap-legacy-op");
    const l=await apRegister("ap-zero","ap-zero-op","ap-zero-account","ap-zero-run");
    expect(await db.apifyObserveRun(l.op,apRun("ap-zero-run","0"),apAt)).toBe("observed");
    expect(await db.apifyObserveMonth("ap-zero-account",apMonth("0"),apAt+1)).toBe("observed");
    expect((await db.apifyVariance("ap-zero-account",apStart,apEnd))[0]).toMatchObject({account_usage_usd:"0",known_run_usd:"0",variance_usd:"0",known_count:"1",unresolved_count:"0"});
    await db.abandon("ap-zero",l.op);
  });
  it("Apify run cost can increase or decrease after customer settlement without another customer debit",async()=>{
    const l=await apRegister("ap-cost","ap-cost-op","ap-account","ap-run");
    // Existing generic sandbox settlement is in synthetic units; never use that as an immutable USD receipt.
    expect(await db.finishSupplier(l,{key:l.key,receipt:"receipt-ap",usable:true,actual:{"ap-cost-a":3,"ap-cost-b":4}},now)).toBe("settled");
    expect(await db.balance("ap-cost")).toBe(70);
    expect(await db.apifyObserveRun(l.op,apRun("ap-run","0.016203"),apAt)).toBe("observed");
    expect(await db.apifyObserveRun(l.op,apRun("ap-run","0.026203000000000000001"),apAt+100)).toBe("observed");
    expect(await db.apifyObserveRun(l.op,apRun("ap-run","0.026203000000000000001"),apAt+100)).toBe("duplicate");
    expect(await db.apifyObserveRun(l.op,apRun("ap-run","0.016203"),apAt)).toBe("duplicate");
    await expect(db.apifyObserveRun(l.op,apRun("ap-run","0.99"),apAt)).rejects.toThrow(/conflicting/);
    await expect(db.apifyObserveRun(l.op,apRun("ap-run","0.1"),apAt+100)).rejects.toThrow(/conflicting/);
    expect(await db.apifyObserveRun(l.op,apRun("ap-run","0.019203"),apAt+200)).toBe("observed");
    expect(await db.apifyObserveRun(l.op,apRun("ap-run","0.021203000000000000001"),apAt+150)).toBe("historical");
    expect((await db.apifyLatest("ap-account",apStart,apEnd))[0]).toMatchObject({op:l.op,bound:true,cost_usd:"0.019203",last_known_usd:"0.019203"});
    expect(await db.balance("ap-cost")).toBe(70);
    expect(await db.journalCount("ap-cost","settle")).toBe(1);
    expect(await db.poolView("ap-cost-b")).toEqual({held:0,spent:4});
  });
  it("Apify ambiguous or misbound run never supplies costs or allows another send",async()=>{
    const l=await apRegister("ap-amb","ap-amb-op","ap-account",null);
    expect((await db.claimSupplier(now+30,l.op))?.send).toBe(false);
    await expect(db.apifyObserveRun(l.op,apRun("unconfirmed","1"),apAt)).rejects.toThrow(/unbound/);
    await expect(db.apifyAttach(l.op,"wrong-key","ap-other-run",apStart+1000)).rejects.toThrow();
    await expect(db.apifyAttach(l.op,l.key,"ap-run",apStart+1000)).rejects.toThrow(/unique/i);
    expect(await db.apifyAttach(l.op,l.key,"ap-other-run",apStart+1000)).toBe("attached");
    await expect(db.apifyAttach(l.op,l.key,"ap-swap",apStart+1000)).rejects.toThrow(/reassigned/);
    for(const r of [apRun("ap-run","2"),apRun("ap-other-run","2",{actor:"wrong"}),apRun("ap-other-run","2",{starter:"wrong"}),apRun("ap-other-run","2",{startedAt:apStart+100})])await expect(db.apifyObserveRun(l.op,r,apAt)).rejects.toThrow();
    expect(await db.apifyObserveRun(l.op,apRun("ap-other-run","0.05"),apAt)).toBe("observed");
    expect(await db.apifyObserveMissing(l.op,"ap-other-run",apAt+100)).toBe("observed");
    expect((await db.apifyLatest("ap-account",apStart,apEnd)).find(x=>x.op===l.op)).toMatchObject({cost_usd:null,last_known_usd:"0.05"});
    expect(await db.balance("ap-amb")).toBe(70); // unresolved existing synthetic hold untouched
  });
  it("Apify monthly variance is time-aligned and partial, excludes cross-cycle runs and never assumes missing is zero",async()=>{
    const cross=await apRegister("ap-cross","ap-cross-op","ap-account","ap-cross-run");
    const pending=await apRegister("ap-pending","ap-pending-op","ap-account",null);
    expect(await db.apifyObserveRun(cross.op,apRun("ap-cross-run","0.21",{finishedAt:apEnd+100}),apEnd+200)).toBe("observed");
    expect(await db.apifyObserveMonth("ap-account",apMonth("0.101203"),apAt+150)).toBe("observed");
    const [before]=await db.apifyVariance("ap-account",apStart,apEnd);
    // First run's revision at +200 must not leak into older account observation; missing latest read not zero.
    expect(before).toMatchObject({account_usage_usd:"0.101203",known_run_usd:"0.021203000000000000001",variance_usd:"0.079999999999999999999",known_count:"1",unresolved_count:"3",outside_count:"0"});
    expect(await db.apifyObserveMonth("ap-account",apMonth("0.015"),apAt+300)).toBe("observed");
    expect((await db.apifyVariance("ap-account",apStart,apEnd))[0]).toMatchObject({known_run_usd:"0.019203",variance_usd:"-0.004203",known_count:"1",unresolved_count:"3",outside_count:"0"});
    await expect(db.apifyObserveMonth("ap-account",apMonth("0.9"),apAt+150)).rejects.toThrow(/conflicting/);
    expect(await db.apifyObserveMonth("ap-account",apMonth("0.9"),apAt+175)).toBe("historical");
    expect(await db.apifyObserveMonth("ap-account",apMonth("0.10"),apEnd+300)).toBe("observed");
    expect((await db.apifyVariance("ap-account",apStart,apEnd))[0]).toMatchObject({known_run_usd:"0.019203",variance_usd:"0.080797",unresolved_count:"2",outside_count:"1"});
    expect(await db.apifyObserveMonth("ap-account",apMonth("null"),apEnd+400)).toBe("observed");
    expect((await db.apifyVariance("ap-account",apStart,apEnd))[0]).toMatchObject({account_usage_usd:null,variance_usd:null});
    expect(await db.apifyVariance("unknown-account",apStart,apEnd)).toEqual([]);
    expect((await db.apifyLatest("ap-account",apStart,apEnd)).find(x=>x.op===pending.op)).toMatchObject({bound:false,cost_usd:null,last_known_usd:null});
  });
  it("Apify read/bind roles cannot mutate wallet or access raw projection; owner cannot ingest",async()=>{
    for(const role of ["apifyBind","apifyRead"] as const)await db.withFixtureRole(role,async c=>{
      for(const q of ["SELECT * FROM credit_fixture.apify_run_bindings","UPDATE credit_fixture.providers SET spent=0","SELECT credit_fixture.worker_finish_internal('a','b',true,'{}')","SELECT * FROM credit_fixture.apify_latest_runs('ap-account',0,1)","SELECT credit_fixture.apify_queue('a','b','c',1,1,'p','a','s',0,2,1)"])
        await expect(c.query(q)).rejects.toThrow(/permission denied/i);
    });
    await db.withFixtureRole("owner",async c=>{
      await expect(c.query("SELECT credit_fixture.apify_attach('a','b','c',1)")).rejects.toThrow(/permission denied/i);
      await expect(c.query("SELECT credit_fixture.apify_observe_month('ap-account',0,1,1,1)")).rejects.toThrow(/permission denied/i);
    });
    await db.withFixtureRole("apifyRead",async c=>await expect(c.query("SELECT credit_fixture.apify_attach('a','b','c',1)")).rejects.toThrow(/permission denied/i));
    await db.withFixtureRole("apifyBind",async c=>await expect(c.query("SELECT credit_fixture.apify_observe_month('ap-account',0,1,1,1)")).rejects.toThrow(/permission denied/i));
  });
  it("rolls back when connection dies before commit and rejects journal edits",async()=>{
    await setup("crash");
    await db.abortBeforeCommit("crash","op-crash","crash-quote");
    expect(await db.balance("crash")).toBe(100);
    expect(await db.poolView("crash-b")).toEqual({held:0,spent:0});
    await db.reserve("crash","op-crash","crash-quote",30);
    await expect(db.tryJournalEdit()).rejects.toThrow(/append.only/i);
    await db.dispatch("crash","op-crash"); // left deliberately unresolved for server restart check
  });
});
describe.skipIf(!url || phase !== "restart")("same PostgreSQL database after actual restart",()=>{
  beforeAll(()=>{db=new DurableCreditFixture(url!);});
  afterAll(async()=>{await db?.close();});
  it("Apify revisions and unresolved binding survive restart, late cost does not debit buyer again",async()=>{
    expect((await db.apifyLatest("ap-account",apStart,apEnd)).find(x=>x.op==="ap-cost-op")).toMatchObject({cost_usd:"0.019203"});
    expect((await db.apifyLatest("ap-account",apStart,apEnd)).find(x=>x.op==="ap-pending-op")).toMatchObject({bound:false,cost_usd:null});
    expect(await db.apifyObserveRun("ap-cost-op",apRun("ap-run","0.02301"),apAt+500)).toBe("observed");
    expect(await db.apifyObserveMonth("ap-account",apMonth("0.08001"),apEnd+600)).toBe("observed");
    expect((await db.apifyVariance("ap-account",apStart,apEnd))[0]).toMatchObject({known_run_usd:"0.02301",variance_usd:"0.05700",unresolved_count:"2",outside_count:"1"});
    expect(await db.balance("ap-cost")).toBe(70);expect(await db.journalCount("ap-cost","settle")).toBe(1);
  });
  it("supplier restart recovers the prior dispatch key without sending again",async()=>{
    expect(await db.claimSupplier(now+29,"supp-restart-op")).toBeNull();
    let recoverySends=0;
    const adapter:SupplierAdapter={send:async()=>{recoverySends++;throw Error("must not resend");},lookup:async key=>({key,receipt:"receipt-restart",usable:false,actual:{"supp-restart-a":2,"supp-restart-b":8}})};
    expect(await processSupplierOnce(db,adapter,()=>now+30,"supp-restart-op")).toBe("settled");expect(recoverySends).toBe(0);
    expect(await db.balance("supp-restart")).toBe(100);
    expect(await db.poolView("supp-restart-b")).toEqual({held:0,spent:8});
    expect(await db.journalCount("supp-restart","dispatch")).toBe(1);
    expect(await db.journalCount("supp-restart","settle")).toBe(1);
  });
  it("authenticated checkout history and wallet survive actual database restart",async()=>{
    const account=researchAccountKeyForSubject(bytes(11),SUBJECT),other=researchAccountKeyForSubject(bytes(11),OTHER_SUBJECT);
    const checkout=db.checkoutRuntime(),view=await checkout.view(account);
    expect(view.available).toBe(10);expect(view.orders).toHaveLength(1);
    expect(view.orders[0].status).toBe("partially_refunded");
    expect((await checkout.view(other)).orders).toEqual([]);
    expect(await db.journalCount(account,"grant")).toBe(1);
  });
  it("a claimed verified notification survives restart and a new restricted worker reclaims and grants exactly once",async()=>{
    expect(await db.balance("inbox-restart")).toBe(0);
    expect(await db.claimInbox(stripeNow+29)).toBeNull();
    expect(await processStripeInboxOnce(db,async()=>stripeSnapshot("pi_inbox_restart"),()=>stripeNow+30)).toBe("granted");
    expect(await db.balance("inbox-restart")).toBe(17);
    expect(await db.journalCount("inbox-restart","grant")).toBe(1);
    expect(await acceptStripeNotice(stripeEvent("evt_inbox_restart","pi_inbox_restart"),stripeSecret,stripeNow+30,db)).toBe("duplicate");
    expect(await db.claimInbox(stripeNow+35)).toBeNull();
  });
  it("payment grants, cumulative refund and dispute lot restriction persist after actual server restart",async()=>{
    expect(await db.balance("stripe-user")).toBe(0);
    expect(await db.journalCount("stripe-user","grant")).toBe(1);
    expect(await db.balance("stripe-disputer")).toBe(25);
    expect(await db.journalCount("stripe-disputer","review_hold")).toBe(1);
    expect(await db.balance("stripe-review-first")).toBe(0);
  });
  it("committed hold and dispatch survive restart, uncertain retry cannot dispatch twice",async()=>{
    expect(await db.balance("crash")).toBe(70);
    expect(await db.poolView("crash-b")).toEqual({held:25,spent:0});
    expect(await db.dispatch("crash","op-crash")).toBe(false);
    await db.abandon("crash","op-crash");
    await db.finish("crash","op-crash",false,{"crash-a":3,"crash-b":4});
    expect(await db.balance("crash")).toBe(100);
    expect(await db.poolView("crash-b")).toEqual({held:0,spent:4});
    expect(await db.journalCount("crash","dispatch")).toBe(1);
  });
});
