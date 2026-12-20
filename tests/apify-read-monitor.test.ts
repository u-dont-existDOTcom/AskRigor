import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { FakeApifyReader, apifyMonitorRows, type ApifyReadStore } from "./fixtures/apify-read-monitor.js";

const start=Date.parse("2026-12-01T00:00:00Z"),end=Date.parse("2027-01-01T00:00:00Z"),at=start+10000;
const cycle={startAt:new Date(start).toISOString(),endAt:new Date(end).toISOString()};
const limits=JSON.stringify({data:{monthlyUsageCycle:cycle,limits:{maxMonthlyUsageUsd:10},current:{monthlyUsageUsd:9}}});
const month=JSON.stringify({data:{usageCycle:cycle,totalUsageCreditsUsdAfterVolumeDiscount:8}});
const run=JSON.stringify({data:{id:"run1",actId:"actor1",userId:"starter-not-billing-account",status:"SUCCEEDED",
  startedAt:new Date(start+1000).toISOString(),finishedAt:new Date(start+2000).toISOString(),usageTotalUsd:0.02}});
const identity='{"data":{"id":"billing1","proxy":{"password":"do-not-display"}}}';
const servers:ReturnType<typeof createServer>[]=[];
afterEach(async()=>{await Promise.all(servers.splice(0).map(s=>new Promise<void>(resolve=>{s.closeAllConnections();s.close(()=>resolve());})));});
async function fake(overrides:Record<string,string|number|{redirect:string}>={},onRequest?:(path:string)=>void){
  const requests:string[]=[];
  const paths:Record<string,string|number|{redirect:string}>={"/v2/users/me":identity,"/v2/users/me/limits":limits,
    "/v2/users/me/usage/monthly":month,"/v2/actor-runs/run1":run,...overrides};
  const server=createServer((req,res)=>{
    requests.push(req.method+" "+req.url);
    onRequest?.(req.url??"");
    if(req.headers.authorization!=="Bearer synthetic-apify-token"||req.method!=="GET"){res.writeHead(403).end();return;}
    const response=paths[req.url??""]??404;
    if(typeof response==="number"){res.writeHead(response).end();return;}
    if(typeof response==="object"){res.writeHead(302,{location:response.redirect}).end();return;}
    res.writeHead(200,{"content-type":"application/json"}).end(response);
  });
  servers.push(server);await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
  return {origin:"http://127.0.0.1:"+(server.address() as AddressInfo).port,requests};
}
const store=()=>{
  const calls:unknown[][]=[];
  const db:ApifyReadStore={
    apifyBoundReads:async(...args)=>{calls.push(["bound",...args]);return [{op:"op1",run:"run1"}];},
    apifyObserveRun:async(...args)=>{calls.push(["run",...args]);return "observed";},
    apifyObserveMissing:async(...args)=>{calls.push(["missing",...args]);return "observed";},
    apifyObserveMonth:async(...args)=>{calls.push(["month",...args]);return "observed";},
    apifyVariance:async(...args)=>{calls.push(["variance",...args]);return [{read_at:String(at),account_usage_usd:"8",
      known_run_usd:"0.02",variance_usd:"7.98",known_count:"1",unresolved_count:"2",outside_count:"1"}];}
  };return {calls,db};
};
describe("offline Apify monitor",()=>{
  it("reads only configured account and bound run; separates cap, usage, attribution and partial difference",async()=>{
    const s=await fake(),{db,calls}=store();
    const x=await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh();
    expect(s.requests).toEqual(["GET /v2/users/me","GET /v2/users/me/limits","GET /v2/actor-runs/run1","GET /v2/users/me/usage/monthly"]);
    expect(calls).toContainEqual(["bound","alias1",start,end]);
    expect(calls).toContainEqual(["run","op1",expect.objectContaining({starter:"starter-not-billing-account",cost:"0.02"}),at]);
    const rows=apifyMonitorRows(x,at);
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({id:"credit-apify-limit",forYou:expect.stringContaining("$1 remaining")}),
      expect.objectContaining({id:"credit-apify-reconciliation",forYou:expect.stringContaining("$7.98")})
    ]));
    const words=JSON.stringify(rows);
    for(const value of ["billing1","alias1","starter-not-billing-account","run1","do-not-display","synthetic-apify-token"])expect(words).not.toContain(value);
    expect(words).toContain("2 unresolved");expect(words).toContain("1 outside");
    expect(words).toContain("not a prepaid balance");
  });
  it.each([401,403,404,429,500,'{"data":{"id":"other"}}','{"data":{"id":"other","id":"billing1"}}'])("identity failure %s stops all other reads",async bad=>{
    const s=await fake({"/v2/users/me":bad}),{db,calls}=store();
    const rows=apifyMonitorRows(await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh(),at);
    expect(s.requests).toEqual(["GET /v2/users/me"]);expect(calls).toEqual([]);
    expect(rows.every(r=>r.forYou.includes("Unknown"))).toBe(true);
  });
  it("rejects missing or non-string account configuration before any request",async()=>{
    const s=await fake({"/v2/users/me":401}),{db,calls}=store();
    for(const value of [undefined,null,42,["billing1"]]){
      const bad=value as unknown as string;
      expect(()=>new FakeApifyReader(s.origin,bad,"alias1",db,()=>at)).toThrow();
      expect(()=>new FakeApifyReader(s.origin,"billing1",bad,db,()=>at)).toThrow();
    }
    expect(s.requests).toEqual([]);expect(calls).toEqual([]);
  });
  it.each([403,404,429,500,'{"data":{"id":"run1","id":"run1"}}',run.replace('"id":"run1"','"id":"other"')])("failed run read %s marks unknown",async bad=>{
    const s=await fake({"/v2/actor-runs/run1":bad}),{db,calls}=store();
    await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh();
    expect(calls).toContainEqual(["missing","op1","run1",at]);expect(calls.some(c=>c[0]==="run")).toBe(false);
  });
  it("rejects oversized response and escaped duplicate keys",async()=>{
    for(const body of ['{"data":{"id":"billing1","i\\u0064":"billing1"}}',identity.replace("do-not-display","x".repeat(65536))]){
      const s=await fake({"/v2/users/me":body}),{db,calls}=store();
      await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh();
      expect(s.requests).toEqual(["GET /v2/users/me"]);expect(calls).toEqual([]);
    }
  });
  it("cycle mismatch never presents previous-cycle run subtotal as current",async()=>{
    const s=await fake({"/v2/users/me/usage/monthly":month.replace(cycle.startAt,new Date(start-1000).toISOString())}),{db,calls}=store();
    const snapshot=await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh();
    expect(snapshot.variance).toBeNull();
    const rows=apifyMonitorRows(snapshot,at);
    expect(rows[1].forYou).toContain("$8");expect(rows[1].forYou).toContain("reconciliation unknown");
    expect(calls).toContainEqual(["variance","alias1",start-1000,end]);
  });
  it("preserves a reported zero rather than hiding the remaining cap",async()=>{
    const current=limits.replace('"monthlyUsageUsd":9','"monthlyUsageUsd":0');
    const s=await fake({"/v2/users/me/limits":current}),{db}=store();
    const snapshot=await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh();
    expect(apifyMonitorRows(snapshot,at)[0].forYou).toContain("$10 remaining");
    expect(apifyMonitorRows(snapshot,at)[0].forYou).toContain("$0 used");
  });
  it("bounded poll overflow makes reconciliation incomplete and never requests arbitrary runs",async()=>{
    const s=await fake(),{db}=store();
    db.apifyBoundReads=async()=>Array.from({length:51},(_,i)=>({op:"op"+i,run:"run"+i}));
    const rows=apifyMonitorRows(await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh(),at);
    expect(s.requests.some(x=>x.includes("actor-runs"))).toBe(false);
    expect(rows[1].forYou).toContain("reconciliation unknown");
  });
  it("does not present an old duplicate observation as current after a newer monthly read",async()=>{
    const s=await fake(),{db}=store();
    db.apifyObserveMonth=async()=>"duplicate";
    const original=db.apifyVariance;db.apifyVariance=async(...args)=>(await original(...args)).map(v=>({...v,read_at:String(at+1)}));
    const rows=apifyMonitorRows(await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh(),at);
    expect(rows[1].forYou).toContain("Unknown");expect(rows[1].forYou).not.toContain("$8");
  });
  it("missing-observation write failure suppresses the partial variance",async()=>{
    const s=await fake({"/v2/actor-runs/run1":403}),{db}=store();
    db.apifyObserveMissing=async()=>{throw Error("synthetic write failure");};
    const rows=apifyMonitorRows(await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh(),at);
    expect(rows[1].forYou).toContain("$8");expect(rows[1].forYou).toContain("reconciliation unknown");
  });
  it("monthly historical write suppresses stale usage",async()=>{
    const s=await fake(),{db}=store();db.apifyObserveMonth=async()=>"historical";
    const rows=apifyMonitorRows(await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh(),at);
    expect(rows[1].forYou).toContain("Unknown");
  });
  it("monthly failure records unknown, does not display historical variance as current",async()=>{
    const s=await fake({"/v2/users/me/usage/monthly":429}),{db,calls}=store();
    const x=await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh();
    expect(calls).toContainEqual(["month","alias1",{start,end,cost:null},at]);
    expect(apifyMonitorRows(x,at)[1].forYou).toContain("Unknown");
  });
  it("timestamps failed reads at request start so a slow failure cannot replace newer usage",async()=>{
    let tick=at,runStart=0,monthStart=0,newerRead=0;
    const s=await fake({"/v2/actor-runs/run1":403,"/v2/users/me/usage/monthly":429},path=>{
      if(path==="/v2/actor-runs/run1")runStart=tick;
      if(path==="/v2/users/me/usage/monthly"){
        monthStart=tick;
        newerRead=++tick; // A second poll records usage while this response is pending.
      }
    });
    const {db,calls}=store();
    db.apifyObserveMonth=async(_alias,m,readAt)=>{
      calls.push(["month",readAt,m.cost]);
      return readAt<newerRead?"historical":"observed";
    };
    await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>++tick).refresh();
    expect(calls).toContainEqual(["missing","op1","run1",runStart]);
    expect(calls).toContainEqual(["month",monthStart,null]);
    expect(calls.some(c=>c[0]==="variance")).toBe(false);
  });
  it("keeps a fresh monthly observation visible after the earlier run poll expires",async()=>{
    const s=await fake(),{db}=store();
    let tick=at-100;
    db.apifyObserveRun=async()=>{tick=at;return "observed";};
    const x=await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>tick).refresh();
    expect(apifyMonitorRows(x,at-100+900000)[1].forYou).toContain("$7.98");
    const rows=apifyMonitorRows(x,at-100+900001);
    expect(rows[0].forYou).toContain("Unknown");
    expect(rows[1].forYou).toContain("$8");
    expect(rows[1].forYou).toContain("reconciliation unknown");
    expect(rows[1].forYou).not.toContain("$7.98");
  });
  it("limits failure leaves headroom unknown, still shows independently observed account usage",async()=>{
    const s=await fake({"/v2/users/me/limits":403}),{db,calls}=store();
    const rows=apifyMonitorRows(await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh(),at);
    expect(rows[0].forYou).toContain("Unknown");expect(rows[1].forYou).toContain("$8");
    expect(calls.some(c=>c[0]==="bound")).toBe(false);
  });
  it("does not follow redirects or accept a nonloopback origin",async()=>{
    const target=await fake(),s=await fake({"/v2/users/me":{redirect:target.origin+"/v2/users/me"}}),{db}=store();
    expect(()=>new FakeApifyReader("https://api.apify.com","billing1","alias1",db,()=>at)).toThrow();
    expect(()=>new FakeApifyReader(s.origin+"/prefix","billing1","alias1",db,()=>at)).toThrow();
    await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh();
    expect(target.requests).toEqual([]);
  });
  it("expired or future snapshots show unknown; exact tiny remaining cap not zero",async()=>{
    const s=await fake({"/v2/users/me/limits":limits.replace('"maxMonthlyUsageUsd":10','"maxMonthlyUsageUsd":9.000000000000000000001')}),{db}=store();
    const x=await new FakeApifyReader(s.origin,"billing1","alias1",db,()=>at).refresh();
    expect(apifyMonitorRows(x,at)[0].forYou).toContain("$0.000000000000000000001 remaining");
    for(const time of [at-1,at+900001,end])expect(apifyMonitorRows(x,time).every(r=>r.forYou.includes("Unknown"))).toBe(true);
  });
});
