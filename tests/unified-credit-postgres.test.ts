import { createHmac } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { DurableCreditFixture, type Canonical, type Notice } from "./fixtures/durable-credit-postgres.js";

const url = process.env.ASKRIGOR_SYNTHETIC_CREDIT_PG_URL;
const phase = process.env.ASKRIGOR_SYNTHETIC_CREDIT_PHASE ?? "initial";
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
  it("restricted buyer and owner DB roles see only their authorized projections, not raw ledger or mutations",async()=>{
    await fund("role-buyer"); await fund("role-other",73);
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
  it("simultaneous abandon and settlement serialize; late unusable result never charges",async()=>{
    await setup("late");
    await db.reserve("late","op-l","late-quote",30); await db.dispatch("late","op-l");
    await Promise.all([db.abandon("late","op-l"),db.finish("late","op-l",false,{"late-a":3,"late-b":4})]);
    expect(await db.balance("late")).toBe(100);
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
