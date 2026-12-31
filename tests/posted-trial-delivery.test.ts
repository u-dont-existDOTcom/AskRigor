import { afterEach, describe, expect, it, vi } from "vitest";
import { researchOperationsFor } from "../apps/research-mcp/src/register-tools.js";
import { compactPostedTrialResults } from "../apps/research-mcp/src/posted-trial-compact.js";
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
  expect(short).not.toHaveProperty("outcome_list");
  expect(short).toHaveProperty("outcome_list_coverage.supplied_by","outcomes");
  expect(short).toHaveProperty("outcome_list_coverage.shown",3);
  expect(short.participant_flow).toBeTruthy();expect(short.adverse_events).toHaveProperty("description");
  const huge=projection(fit(95));expect(huge.outcomes).toHaveLength(0);
  expect(huge.outcome_figures_not_shown).toBe(95);expect(huge.outcome_list).toHaveLength(95);
  expect(huge).toHaveProperty("counts.outcomes",95);
 });
 it("chooses the first fitting complete outcome/serious/other set in the specified order",()=>{
  const priority=["OSX","OS","O","SX","S","X",""];
  const actualSet=(r:CallToolResult)=>{
    const p=projection(r), e=p.adverse_events as Record<string,unknown>;
    return ((p.outcomes as unknown[])?.length?"O":"")+
      ((e?.serious_events as unknown[])?.length?"S":"")+
      ((e?.other_events as unknown[])?.length?"X":"");
  };
  for(const [index,expected] of priority.entries()){
    // Controlled fit criterion: only the selected priority and lower sets fit.
    const r=fit(3,{},false,true,candidate=>priority.indexOf(actualSet(candidate))>=index?1000:MCP_RESULT_MAX_BYTES+1);
    const p=projection(r);
    expect(actualSet(r)).toBe(expected);
    expect(p.outcome_figures_not_shown).toBe(expected.includes("O")?0:3);
    expect(p.serious_event_rows_not_shown).toBe(expected.includes("S")?0:2);
    expect(p.other_event_rows_not_shown).toBe(expected.includes("X")?0:1);
    if(expected.includes("S"))expect(p).not.toHaveProperty("read_more.serious_events");
  }
 });
 it("estimates further replies for all while leaving the actual selector copyable",()=>{
  const first=projection(fit(95));
  expect(first).toHaveProperty("read_more.outcomes",{later_inputs:{outcomes:"all"}});
  const estimate=(first.read_more as {estimated_replies_for_all:{outcomes:number}}).estimated_replies_for_all.outcomes;
  let from=1,pages=0;
  while(from<=95){
    const p=projection(fit(95,{outcomes:"all",from}));
    const shown=(p.outcomes as unknown[]).length;
    expect(shown).toBeGreaterThan(0);
    pages++;from+=shown;
  }
  expect(estimate).toBe(pages);
  expect(first).toHaveProperty("metadata.results_first_posted","2023-09-18");
  expect(first).not.toHaveProperty("metadata.first_posted");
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
  const p=projection(fit(95,{outcomes:[1]},true));expect(p.outcomes).toEqual((compactPostedTrialResults(projectPostedTrialResults(raw(95,true))).outcomes as unknown[]).slice(0,1));
  expect(p).toHaveProperty("selection.shown",1);expect(p).toHaveProperty("outcome_figures_not_shown",94);
  const no=projection(fit(3,{events:"serious",term_contains:"none-such-term"}));
  expect(no).toHaveProperty("selection.matched",0);expect(no).toHaveProperty("selection.note",expect.stringContaining("does not show"));
  expect(JSON.stringify(projection(fit(95,{},true,false)))).not.toContain("next_later_inputs");
  expect(JSON.stringify(projection(fit(95,{},true,false)))).not.toContain("read_more");
 });
 it("omits only wholly unposted ancillary columns and redundant IDs; ambiguous and orphan IDs survive",()=>{
  const source=raw(3);
  const first=source.resultsSection.outcomeMeasuresModule.outcomeMeasures[0]!;
  for(const category of first.classes[0]!.categories) {
    category.measurements=category.measurements.map(({groupId,value})=>({groupId,value}));
  }
  // A missing title, not an invented category name.
  Object.assign(first.classes[0]!.categories[0]!,{title:undefined});
  const second=source.resultsSection.outcomeMeasuresModule.outcomeMeasures[1]!;
  second.groups[1]!.title=second.groups[0]!.title;
  const third=source.resultsSection.outcomeMeasuresModule.outcomeMeasures[2]!;
  third.classes[0]!.categories[0]!.measurements[0]!.groupId="unmatched-provider-id";
  const p=projection(fittedPostedTrialResult({data:{nct_id:inventedTrialNct},posted_results:projectPostedTrialResults(source)},{},true,build,size));
  const [a,b,c]=p.outcomes as Array<Record<string,unknown>>;
  expect(a).toMatchObject({
    measurement_columns:["group_title","value"],
    measurement_columns_not_posted:["spread","lower_limit","upper_limit","comment"],
    denominator_columns:["group_title","value"],
    classes:[{categories:[{cells:[["Intervention — première période","not posted"],["Control","38.61"]]},
      {cells:[["Intervention — première période","67.41"],["Control","42.19"]]}]}]
  });
  expect(a).not.toHaveProperty("groups.0.id");
  expect(a).not.toHaveProperty("analyses.0.groups.0.id");
  expect(a).not.toHaveProperty("classes.0.categories.0.title");
  expect(b).toHaveProperty("measurement_columns",["group_title","value","spread","lower_limit","upper_limit","comment","group_id"]);
  expect(b).toHaveProperty("groups.1.id","OG001");
  expect(JSON.stringify(c)).toContain("unmatched-provider-id");
  expect(c).toHaveProperty("measurement_columns",["group_title","value","spread","lower_limit","upper_limit","comment","group_id"]);
  expect(p).toHaveProperty("participant_flow.cell_columns",["group_title","participants"]);
  expect(p).toHaveProperty("participant_flow.cell_columns_not_posted",["units","comment"]);
  expect(p).toHaveProperty("adverse_events.event_cell_columns",["group_title","affected","at_risk","events"]);
 });
 it("compresses only an identical explicitly posted zero cell in every row of its own period",()=>{
  const source=raw(3), periods=source.resultsSection.participantFlowModule.periods;
  const first=periods[0]!;
  for(const row of [...first.milestones.map(m=>m.achievements),...first.dropWithdraws.map(w=>w.reasons)]) {
    row.find(c=>c.groupId==="FG001")!.numSubjects="0";
  }
  // Second period: the first group is missing, not zero; the second has a
  // real annotation on one of its zero rows, so neither is compressed.
  const second=periods[1]!;
  second.milestones[0]!.achievements[0]!.numSubjects="0";
  second.dropWithdraws[0]!.reasons[0]!.numSubjects="0";
  Object.assign(second.dropWithdraws[0]!.reasons[0]!,{comment:"Not a missing comment"});
  const p=projection(fittedPostedTrialResult({data:{nct_id:inventedTrialNct},posted_results:projectPostedTrialResults(source)},{},true,build,size));
  expect(p).toHaveProperty("participant_flow.zero_groups_note",expect.stringContaining("Missing cells are never zeros"));
  expect(p).toHaveProperty("participant_flow.periods.0.zero_groups_in_every_row",[["Assigned first","0","not posted"]]);
  expect(p).toHaveProperty("participant_flow.periods.0.milestones.0.cells",[["Assigned second","917","not posted"]]);
  expect(p).not.toHaveProperty("participant_flow.periods.1.zero_groups_in_every_row");
  expect(p).toHaveProperty("participant_flow.periods.1.milestones.0.cells.0",["Assigned first","not posted","not posted"]);
  expect(p).toHaveProperty("participant_flow.periods.1.withdrawals.0.cells.1",["Assigned second","0","Not a missing comment"]);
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
 it("executes every offered literal continuation through the published input shape unchanged",async()=>{
  const trial=raw(40,true), first=trial.resultsSection.outcomeMeasuresModule.outcomeMeasures[0]!;
  const cls=first.classes[0]!;
  cls.categories=Array.from({length:48},(_,i)=>({...cls.categories[1]!,title:"Invented row "+i,
    measurements:cls.categories[1]!.measurements.map(c=>({...c,comment:"Invented context ".repeat(45)}))}));
  const adverse=trial.resultsSection.adverseEventsModule;
  adverse.seriousEvents=Array.from({length:65},(_,i)=>({...adverse.seriousEvents[0]!,term:"Invented serious "+i+" "+ "S".repeat(850)}));
  adverse.otherEvents=Array.from({length:65},(_,i)=>({...adverse.otherEvents[0]!,term:"Invented other "+i+" "+ "O".repeat(850)}));
  vi.stubGlobal("fetch",vi.fn(async(input:URL|RequestInfo)=>new Response(JSON.stringify(
    String(input).endsWith("/version")?{dataTimestamp:"2025-01-18T12:00:00Z"}:trial),{status:200})));
  vi.stubEnv("ASKRIGOR_POSTED_RESULTS","on");
  const op=researchOperationsFor().find(o=>o.name==="fetch_clinical_trial")!;
  const firstReply=projection(await op.execute({nct_id:inventedTrialNct}));
  const more=firstReply.read_more as Record<string,unknown>;
  expect(more.note).toContain("later_inputs");
  const allHints:Array<{kind:string;value:unknown}>=[];
  const seen=new Set<string>(), kinds=new Set<string>();
  const collect=(p:Record<string,unknown>)=>{
    for(const name of ["outcomes","serious_events","other_events"]){
      const hint=(p.read_more as Record<string,unknown>|undefined)?.[name];
      if(hint!==undefined)allHints.push({kind:"read_more."+name,value:hint});
    }
    for(const name of ["selection","outcome_fragment_coverage","outcome_list_coverage","context_page"]){
      const c=p[name] as Record<string,unknown>|undefined;
      if(!c)continue;
      for(const key of ["next_later_inputs","read_oversized_outcome","resume_selection"]){
        if(c[key]!==undefined)allHints.push({kind:name+"."+key,value:c[key]});
      }
    }
  };
  collect(firstReply);
  for(const name of ["outcomes","serious_events","other_events"])expect(more).toHaveProperty(name);
  while(allHints.length){
    const {kind,value}=allHints.shift()!;
    expect(value).toEqual({later_inputs:expect.any(Object)});
    const literal=value as {later_inputs:PostedTrialSelection};
    const input={nct_id:inventedTrialNct,...literal};
    expect(op.publishedInputSchema.safeParse(input).success).toBe(true);
    kinds.add(kind);
    const key=JSON.stringify(value);
    if(seen.has(key))continue;
    seen.add(key);expect(seen.size).toBeLessThan(150);
    const result=await op.execute(input);
    expect(result.isError).not.toBe(true);
    const p=projection(result), request=literal.later_inputs;
    if(request.events){
      expect(p).toHaveProperty("selection.from",request.from??1);
      expect(p).toHaveProperty("selection.shown",expect.any(Number));
      const returned=(p.adverse_events as Record<string,unknown>)[request.events+"_events"] as Array<{term:string}>;
      expect(returned.length).toBeGreaterThan(0);
      expect(returned[0]!.term).toContain("Invented "+request.events+" "+((request.from??1)-1)+" ");
    }else if(Array.isArray(request.outcomes)){
      expect(p).toHaveProperty("outcome_fragment_coverage.number",request.outcomes[0]);
      expect(p).toHaveProperty("outcome_fragment_coverage.from",request.from??1);
      expect((p.outcome_fragment as {parts:unknown[]}).parts.length).toBeGreaterThan(0);
    }else if(request.outcomes==="all"){
      expect(p).toHaveProperty("selection.from",request.from??1);
      const shown=(p.outcomes as Array<{number:number}>).length;
      if(shown)expect((p.outcomes as Array<{number:number}>)[0]!.number).toBe(request.from??1);
      else expect(p).toHaveProperty("selection.read_oversized_outcome.later_inputs.outcomes",[(request.from??1)]);
    }else {
      const coverage=(p.context_page??p.outcome_list_coverage) as {from:number;shown:number};
      expect(coverage.from).toBe(request.from);expect(coverage.shown).toBeGreaterThan(0);
    }
    collect(p);
  }
  for(const kind of ["read_more.outcomes","read_more.serious_events","read_more.other_events",
    "selection.next_later_inputs","selection.read_oversized_outcome","selection.resume_selection","outcome_fragment_coverage.next_later_inputs"])
    expect(kinds.has(kind),kind).toBe(true);
  expect(kinds.has("outcome_list_coverage.next_later_inputs")||kinds.has("context_page.next_later_inputs")).toBe(true);
 },20000);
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
