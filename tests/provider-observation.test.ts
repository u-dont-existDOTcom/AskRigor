import { describe, expect, it } from "vitest";
import { providerObservation, type Provider } from "./fixtures/provider-observation.js";

const time = "2026-12-18T12:00:00Z";
const apify = {data:{monthlyUsageCycle:{startAt:"2026-12-01T00:00:00Z",endAt:"2027-01-01T00:00:00Z"},
  limits:{maxMonthlyUsageUsd:100},current:{monthlyUsageUsd:76.5},secret:"synthetic-secret"}};
const venice = {data:{accessPermitted:true,balances:{USD:50,DIEM:8,BUNDLED_CREDITS:20},nextEpochBegins:"2026-12-19T00:00:00Z"}};
const openalex = {api_key:"synthetic-secret",rate_limit:{daily_budget_usd:1,daily_used_usd:1,daily_remaining_usd:0,
  prepaid_balance_usd:3,resets_at:"2026-12-18T14:37:00Z"}};
const observe = (p:Provider, value:unknown, readAt=time, now=time) => providerObservation(p,value,readAt,now);

describe("documented provider receipt shapes — fake read-only samples", () => {
  it("Apify reports remaining usage-limit headroom, never prepaid credit", () => {
    const a=observe("apify",apify);
    expect(a).toMatchObject({state:"current",buckets:[{kind:"usage-cap",unit:"USD",limit:100,used:76.5,remaining:23.5}]});
    expect(JSON.stringify(a)).not.toContain("synthetic-secret");
    expect(observe("apify",{...apify,data:{...apify.data,current:{monthlyUsageUsd:120}}})).toMatchObject({
      state:"current",buckets:[{used:120,remaining:0}]});
  });
  it("Venice USD, DIEM and bundled credits are three separate pools; permission is independent", () => {
    expect(observe("venice",venice)).toMatchObject({state:"current",accessPermitted:true,buckets:[
      {kind:"balance",unit:"USD",remaining:50},{kind:"balance",unit:"DIEM",remaining:8},
      {kind:"balance",unit:"BUNDLED_CREDITS",remaining:20}]});
    expect(observe("venice",{data:{...venice.data,accessPermitted:false}})).toMatchObject({state:"current",accessPermitted:false});
    expect(observe("venice",{data:{accessPermitted:true,balances:{USD:0}}})).toMatchObject({state:"current",buckets:[
      {unit:"USD",remaining:0},{unit:"DIEM",remaining:null},{unit:"BUNDLED_CREDITS",remaining:null}]});
  });
  it("OpenAlex daily and prepaid pools are separate and its actual reset date is used", () => {
    const o=observe("openalex",openalex);
    expect(o).toMatchObject({state:"current",buckets:[
      {kind:"daily-allowance",unit:"USD",limit:1,used:1,remaining:0,resetAt:"2026-12-18T14:37:00.000Z"},
      {kind:"prepaid",unit:"USD",remaining:3}]});
    expect(JSON.stringify(o)).not.toContain("synthetic-secret");
  });
  it("invalid, missing, stale and expired-period results stay unknown, not zero", () => {
    for (const p of ["apify","venice","openalex"] as const) {
      for (const x of [null,{}, {reason:"usage_lookup_failed"}]) expect(observe(p,x)).toEqual({state:"unknown"});
    }
    expect(observe("apify",apify,time,"2026-12-18T12:16:00Z")).toEqual({state:"unknown"});
    expect(observe("apify",apify,"2026-12-18T13:00:00Z")).toEqual({state:"unknown"});
    expect(observe("apify",apify,"2027-01-02T12:00:00Z","2027-01-02T12:00:00Z")).toEqual({state:"unknown"});
    expect(observe("openalex",openalex,"2026-12-18T14:38:00Z","2026-12-18T14:38:00Z")).toEqual({state:"unknown"});
    expect(observe("venice",{data:{accessPermitted:true,balances:{USD:"99"}}})).toEqual({state:"unknown"});
    expect(observe("openalex",{rate_limit:{...openalex.rate_limit,daily_remaining_usd:-5}})).toEqual({state:"unknown"});
  });
});
