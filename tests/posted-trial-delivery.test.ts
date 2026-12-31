import { afterEach, describe, expect, it, vi } from "vitest";
import { researchOperationsFor } from "../apps/research-mcp/src/register-tools.js";
import { fittedPostedTrialResult, type PostedTrialSelection } from "../apps/research-mcp/src/posted-trial-results.js";
import { clientResultBytes, resultForClient } from "../apps/research-mcp/src/tool-result.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import { projectPostedTrialResults } from "../packages/sources/src/clinical-trial-posted-results.js";
import { inventedPostedTrial, inventedTrialNct, inventedContactName, inventedContactEmail, inventedContactPhone } from "./helpers/posted-trial-fixture.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

const raw = (n=3,long=false) => inventedPostedTrial(n,long);
const body = (n=3,long=false) => ({data:{nct_id:inventedTrialNct},posted_results:projectPostedTrialResults(raw(n,long))});
const build=(b:Record<string,unknown>,reading:string):CallToolResult=>({structuredContent:b,content:[{type:"text",text:reading}]});
const projection=(r:CallToolResult)=>r.structuredContent!.posted_results as Record<string,unknown>;
const size=(r:CallToolResult)=>clientResultBytes(r,true);
const fit=(n:number,selection:PostedTrialSelection={},long=false,canContinue=true,measure=size)=>
  fittedPostedTrialResult(body(n,long),selection,canContinue,build,measure);
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.useRealTimers();});

describe("W425 posted trial delivery",()=>{
 it("initial figures are all or none regardless of type; lists all numbered outcomes when they fit",()=>{
  const short=projection(fit(3));expect(short.outcomes).toHaveLength(3);
  expect(short.outcome_figures_not_shown).toBe(0);
  expect(short.participant_flow).toBeTruthy();expect(short.adverse_events).toHaveProperty("description");
  const huge=projection(fit(95));expect(huge.outcomes).toHaveLength(0);
  expect(huge.outcome_figures_not_shown).toBe(95);expect(huge.outcome_list).toHaveLength(95);
  expect(huge).toHaveProperty("counts.outcomes",95);
 });
 it("fits finished candidate for full, text-only, ChatGPT, Gemini and Action cost functions",()=>{
  for(const cost of [(r:CallToolResult)=>clientResultBytes(r,true),(r:CallToolResult)=>clientResultBytes(r,false),
   (r:CallToolResult)=>Buffer.byteLength(JSON.stringify(r),"utf8"),(r:CallToolResult)=>clientResultBytes(r,false)+1800]){
   let prior=0;
   for(const r of [fit(95,{},true,true,cost),fit(95,{outcomes:"all"},true,true,cost),fit(95,{events:"serious"},true,true,cost)]) {
    expect(cost(r)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
    const p=projection(r); expect(p).toHaveProperty("outcome_figures_not_shown");
    const c=p.context_page as {from:number;shown:number;of:number}|undefined;
    if(c){expect(c.shown).toBeGreaterThan(0);prior=c.shown;expect(c.of).toBeGreaterThan(prior);expect(p.incomplete).toBeTruthy();}
   }
  }
 });
 it("one requested outcome is whole, even when not primary; no matching term is not zero",()=>{
  const p=projection(fit(95,{outcomes:[1]},true));expect(p.outcomes).toEqual([projectPostedTrialResults(raw(95,true)).outcomes[0]]);
  expect(p).toHaveProperty("selection.shown",1);expect(p).toHaveProperty("outcome_figures_not_shown",94);
  const no=projection(fit(3,{events:"serious",term_contains:"none-such-term"}));
  expect(no).toHaveProperty("selection.matched",0);expect(no).toHaveProperty("selection.note",expect.stringContaining("does not show"));
  expect(JSON.stringify(projection(fit(95,{},true,false)))).not.toContain("next_later_inputs");
  expect(JSON.stringify(projection(fit(95,{},true,false)))).not.toContain("read_more");
 });
 it("pages an indivisibly large outcome by complete comparison rows, never by arm",()=>{
  const source=raw(3);
  const cls=source.resultsSection.outcomeMeasuresModule.outcomeMeasures[0]!.classes[0]!;
  cls.categories=Array.from({length:144},(_,i)=>({...cls.categories[1]!,title:"Repeated measurement "+i,
    measurements:cls.categories[1]!.measurements.map(c=>({...c,comment:"Context ".repeat(80)}))}));
  const projected=projectPostedTrialResults(source);
  const first=projection(fittedPostedTrialResult({data:{nct_id:inventedTrialNct},posted_results:projected},{},true,build,size));
  expect(first.outcomes).toHaveLength(0);
  let from=1, seen=0;
  for(let i=0;i<144;i++){
   const r=fittedPostedTrialResult({data:{nct_id:inventedTrialNct},posted_results:projected},{outcomes:[1],from},true,build,size);
   expect(size(r)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
   const fragment=projection(r).outcome_fragment as {parts:Array<{category?:{cells:unknown[]}}>};
   const coverage=projection(r).outcome_fragment_coverage as {from:number;shown:number;of:number};
   expect(coverage.from).toBe(from);expect(coverage.shown).toBeGreaterThan(0);
   for(const part of fragment.parts)if(part.category)expect(part.category.cells).toHaveLength(2);
   seen+=coverage.shown;from+=coverage.shown;if(seen===coverage.of)break;
  }
  expect(seen).toBe(145);
 });
 it("actual runtime call has bounded output, preserves frozen off result and rejects top-level selectors",async()=>{
  vi.useFakeTimers({toFake:["Date"]});
  vi.setSystemTime(new Date("2026-01-17T12:00:00Z"));
  const fetch=vi.fn(async (input:URL|RequestInfo)=>new Response(JSON.stringify(String(input).endsWith("/version")?{dataTimestamp:"2025-01-18T12:00:00Z"}:raw(95)),{status:200}));
  vi.stubGlobal("fetch",fetch);
  const op=researchOperationsFor().find(o=>o.name==="fetch_clinical_trial")!;
  vi.stubEnv("ASKRIGOR_POSTED_RESULTS","");
  const off=await op.execute({nct_id:inventedTrialNct});
  expect(off.isError).not.toBe(true);expect(off.structuredContent).not.toHaveProperty("posted_results");
  vi.stubEnv("ASKRIGOR_POSTED_RESULTS","off");
  expect(JSON.stringify(await op.execute({nct_id:inventedTrialNct}))).toBe(JSON.stringify(off));
  vi.stubEnv("ASKRIGOR_POSTED_RESULTS","dev");
  expect(JSON.stringify(await op.execute({nct_id:inventedTrialNct}))).toBe(JSON.stringify(off));
  vi.stubEnv("ASKRIGOR_POSTED_RESULTS","on");
  const on=await op.execute({nct_id:inventedTrialNct});
  expect(on.isError).not.toBe(true);expect(on.structuredContent).toHaveProperty("posted_results");
  expect(op.runtimeOutputSchema.safeParse(on.structuredContent).success).toBe(true);
  for (const chatgpt of [true,false]) {
    const packed=resultForClient(op.name,on,chatgpt);
    const cost=packed.content.reduce((n,c)=>n+(c.type==="text"?Buffer.byteLength(c.text,"utf8"):0),0)+
      (chatgpt?Buffer.byteLength(JSON.stringify(packed.structuredContent??{}),"utf8"):0);
    expect(cost).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
  }
  const selected=await op.execute({nct_id:inventedTrialNct,later_inputs:{outcomes:[1]}});
  expect(projection(selected)).toHaveProperty("selection.shown",1);
  const invalid=await op.execute({nct_id:inventedTrialNct,outcomes:[1]});
  expect(invalid.isError).toBe(true);
  for(const sentinel of [inventedContactName,inventedContactEmail,inventedContactPhone])expect(JSON.stringify(on)+JSON.stringify(selected)).not.toContain(sentinel);
 });
});
