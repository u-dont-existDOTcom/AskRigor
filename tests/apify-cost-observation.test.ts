import { describe,it,expect } from "vitest";
import { parseApifyRunCost,parseApifyMonthlyCost } from "./fixtures/apify-cost-observation.js";
const start="2026-12-01T00:00:00.000Z", end="2027-01-01T00:00:00.000Z", done="2026-12-02T00:00:00.000Z";
const run=(cost:string)=>`{"data":{"id":"run-a","actId":"actor-a","userId":"starter-a","status":"SUCCEEDED","startedAt":"${start}","finishedAt":"${done}","usageTotalUsd":${cost},"input":"do not store"}}`;
const monthly=(cost:string)=>`{"data":{"usageCycle":{"startAt":"${start}","endAt":"${end}"},"totalUsageCreditsUsdAfterVolumeDiscount":${cost},"totalUsageCreditsUsdBeforeVolumeDiscount":99,"private":"do not retain"}}`;
describe("documented Apify cost shapes, synthetic JSON only",()=>{
  it("preserves provider decimal lexeme including exponent, without leaking payload",()=>{
    expect(parseApifyRunCost(run("0.047438579197059100001"))).toEqual({run:"run-a",actor:"actor-a",starter:"starter-a",status:"SUCCEEDED",startedAt:Date.parse(start),finishedAt:Date.parse(done),cost:"0.047438579197059100001"});
    expect(parseApifyRunCost(run("1.23e-7")).cost).toBe("0.000000123");
    expect(parseApifyMonthlyCost(monthly("0.786143673840067"))).toEqual({start:Date.parse(start),end:Date.parse(end),cost:"0.786143673840067"});
  });
  it("null/missing is unknown, zero is known, and malformed cost cannot become zero",()=>{
    expect(parseApifyRunCost(run("null")).cost).toBeNull();
    expect(parseApifyRunCost(run("0").replace(',"usageTotalUsd":0',"")).cost).toBeNull();
    expect(parseApifyRunCost(run("0")).cost).toBe("0");
    for(const x of ['"0"','-0.1',"1e100","0.00000000000000000000000000000000000000001",'{}'])expect(()=>parseApifyRunCost(run(x))).toThrow();
    expect(parseApifyMonthlyCost(monthly("null")).cost).toBeNull();
    expect(()=>parseApifyMonthlyCost(monthly('"5"'))).toThrow();
  });
  it("requires run identity and coherent time/status, never assumes terminal means successful",()=>{
    expect(parseApifyRunCost(run("0").replace("SUCCEEDED","FAILED")).status).toBe("FAILED");
    for(const raw of [run("0").replace('"run-a"','""'),run("0").replace("SUCCEEDED","NOT_A_STATUS"),run("0").replace(done,start.slice(0,4)+"-11-30T00:00:00.000Z")])expect(()=>parseApifyRunCost(raw)).toThrow();
    expect(()=>parseApifyMonthlyCost(monthly("0").replace(end,start))).toThrow();
  });
});
