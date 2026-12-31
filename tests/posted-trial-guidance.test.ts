import { createHash } from "node:crypto";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { okEnvelope } from "@askrigor/contracts";
import type { AuditableDocumentIndex, OpenFullTextAcquisitionData } from "@askrigor/sources";
import { afterEach, describe, expect, it, vi } from "vitest";
import { postedTrialPagePointer, postedTrialActionPage, withPostedTrialPointer, POSTED_TRIAL_SEARCH_POINTER } from "../apps/research-mcp/src/posted-trial-guidance.js";
import { clientResultBytes, resultForClient } from "../apps/research-mcp/src/tool-result.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";

const acquire = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async (importOriginal) => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(), acquireOpenFullText: acquire
}));
const { researchOperationsFor } = await import("../apps/research-mcp/src/register-tools.js");
const { createOpenFullTextActionRoutes } = await import("../apps/research-mcp/src/actions/open-full-text-route.js");
const DOI = "10.1234/invented-w432";
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const makePage = (text: string): CallToolResult => ({
  content: [{type:"text",text:"Existing whole reply, including existing correction guidance."}],
  structuredContent:{status:"full_text_available",blocks:[{text,section_path:["Invented heading"]}],
    coverage_receipt:{exhausted:false},full_text_guidance:"Existing correction guidance.",
    source:{title:"NCT99999999 metadata only"}}
});
const textOf=(r:CallToolResult)=>r.content.map(c=>c.type==="text"?c.text:"").join("\n");
function fixture(text:string) {
  const index: AuditableDocumentIndex = {
    source:{provider:"unpaywall_open_location",primary_identifier:DOI,doi:DOI,canonical_url:"https://example.org/invented.pdf",
      title:"Invented W432",version:"acceptedVersion",format:"pdf_text",content_sha256:hash(text),
      document_completeness:"full_text_with_body",identity_verification:"doi_exact"},
    section_paths:[["Page 1"]], blocks:[{block_id:`pdf_000001_${hash(text).slice(0,12)}`,kind:"page_text",
      section_path:["Page 1"],page_number:1,text,text_sha256:hash(text)}]
  };
  return okEnvelope({provider:"open_full_text",recordType:"open_full_text_acquisition",primaryIdentifier:DOI,
    sourceIdentity:{canonical_url:index.source.canonical_url},pagination:{exhausted:true},returned:1,accessStatus:"complete",
    limitations:[],data:{requested_doi:DOI,outcome:"full_text_indexed",discovery_attempts:[{route:"unpaywall",result:"indexed",identifier:DOI}],
      document_index:index} satisfies OpenFullTextAcquisitionData});
}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.useRealTimers();acquire.mockReset();});
describe("W432 optional trial pointers",()=>{
  it("only recognizes full standalone numbers in delivered source blocks and counts extra distinct IDs",()=>{
    const p=makePage("NCT12345678 nct12345678 NCT22222222 NCT33333333 xNCT44444444 NCT555555555 NCT66666666x");
    const hint=postedTrialPagePointer(p.structuredContent!);
    expect(hint).toContain("NCT12345678, NCT22222222 and 1 other");
    for(const n of ["33333333","44444444","55555555","66666666","99999999"])expect(hint).not.toContain(n);
    expect(postedTrialPagePointer(makePage("No mention in visible text").structuredContent!)).toBeUndefined();
    const split={status:"full_text_available",blocks:[{text:"NCT1234"},{text:"5678"}]};
    expect(postedTrialPagePointer(split)).toBeUndefined();
  });
  it("off returns identical whole result/wire; limits block only a new crossing, except strict Gemini",()=>{
    const p=makePage("NCT12345678");
    for(const chat of [true,false]){
      expect(JSON.stringify(resultForClient("acquire_open_full_text",withPostedTrialPointer("acquire_open_full_text",p,false),chat)))
        .toBe(JSON.stringify(resultForClient("acquire_open_full_text",p,chat)));
    }
    const on=withPostedTrialPointer("acquire_open_full_text",p,true);
    expect(on.structuredContent?.blocks).toEqual(p.structuredContent?.blocks);
    expect(on.structuredContent?.coverage_receipt).toEqual(p.structuredContent?.coverage_receipt);
    expect(on.content.slice(0,-1)).toEqual(p.content);
    expect(textOf(on)).toContain("NCT12345678");
    const big=makePage("NCT12345678 "+"x".repeat(MCP_RESULT_MAX_BYTES));
    expect(withPostedTrialPointer("acquire_open_full_text",big,true)).not.toBe(big);
    expect(withPostedTrialPointer("acquire_open_full_text",big,true,{strictBytes:true})).toBe(big);
    expect(withPostedTrialPointer("acquire_open_full_text",big,true,{extraBytes:()=>MCP_RESULT_MAX_BYTES+1})).toBe(big);
    // Independently cross the byte boundary from below.
    const n=MCP_RESULT_MAX_BYTES-clientResultBytes(makePage("NCT12345678 "),false)-10;
    const near=makePage("NCT12345678 "+"x".repeat(n));
    expect(clientResultBytes(near,false)).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
    expect(withPostedTrialPointer("acquire_open_full_text",near,true)).toBe(near);
    // The old reply exceeds bytes but not the inline-character boundary; a new
    // crossing of that other threshold must still suppress the optional line.
    const empty=makePage("NCT12345678 ");
    const beforeChars=textOf(resultForClient("acquire_open_full_text",empty,false)).length-1;
    const nearChars=makePage("NCT12345678 "+"x".repeat(50_000-beforeChars-10));
    expect(clientResultBytes(nearChars,false)).toBeGreaterThan(MCP_RESULT_MAX_BYTES);
    expect(withPostedTrialPointer("acquire_open_full_text",nearChars,true)).toBe(nearChars);
    const beyondChars=makePage("NCT12345678 "+"x".repeat(51_000));
    expect(withPostedTrialPointer("acquire_open_full_text",beyondChars,true)).not.toBe(beyondChars);
    expect(withPostedTrialPointer("continue_open_full_text",p,true,{extraBytes:()=>MCP_RESULT_MAX_BYTES+1})).toBe(p);
    expect(postedTrialActionPage(big.structuredContent!,false)).toBe(big.structuredContent);
    const alreadyBigAction=makePage("NCT12345678 "+"x".repeat(60_000)).structuredContent!;
    expect(postedTrialActionPage(alreadyBigAction,true)).toHaveProperty("trial_results_guidance");
    const actionN=60_000-Buffer.byteLength(JSON.stringify(empty.structuredContent),"utf8")-10;
    const nearAction=makePage("NCT12345678 "+"x".repeat(actionN)).structuredContent!;
    expect(postedTrialActionPage(nearAction,true)).toBe(nearAction);
    const searchNear:CallToolResult={content:[{type:"text",text:"search"}],structuredContent:{data:[{has_results:true,text:""}]}};
    (searchNear.structuredContent!.data as {text:string}[])[0]!.text="x".repeat(60_000-Buffer.byteLength(JSON.stringify(searchNear.structuredContent),"utf8")-10);
    expect(withPostedTrialPointer("search_clinical_trials",searchNear,true,{action:true})).toBe(searchNear);
    (searchNear.structuredContent!.data as {text:string}[])[0]!.text+="x".repeat(100);
    expect(withPostedTrialPointer("search_clinical_trials",searchNear,true,{action:true})).not.toBe(searchNear);
    expect(withPostedTrialPointer("acquire_open_full_text",{...p,isError:true},true).content).toEqual(p.content);
  });
  it("real search delivers once only for returned true, including action; unset and dev without account unchanged",async()=>{
    vi.useFakeTimers({toFake:["Date"]});vi.setSystemTime(new Date("2026-01-17T12:00:00Z"));
    let has=true;
    vi.stubGlobal("fetch",vi.fn(async(input:URL|RequestInfo)=>new Response(JSON.stringify(
      String(input).endsWith("/version")?{dataTimestamp:"2025-01-18T12:00:00Z"}:{studies:[{protocolSection:{identificationModule:{nctId:"NCT12345678"}},hasResults:has}]}),{status:200})));
    const op=researchOperationsFor().find(x=>x.name==="search_clinical_trials")!;
    vi.stubEnv("ASKRIGOR_POSTED_RESULTS",undefined);
    const off=await op.execute({query:"invented"});
    expect(off.structuredContent?.data).toEqual([{nct_id:"NCT12345678",has_results:true}]);
    expect(textOf(off)).not.toContain(POSTED_TRIAL_SEARCH_POINTER);
    vi.stubEnv("ASKRIGOR_POSTED_RESULTS","dev");
    expect(await op.execute({query:"invented"})).toEqual(off);
    vi.stubEnv("ASKRIGOR_POSTED_RESULTS","on");
    const on=await op.execute({query:"invented"});
    expect(on.structuredContent).toEqual(off.structuredContent);
    expect(on.content.slice(0,-1)).toEqual(off.content);
    expect(textOf(on).split(POSTED_TRIAL_SEARCH_POINTER).length).toBe(2);
    expect(resultForClient(op.name,on,false).structuredContent?.ai_guidance).toContain(POSTED_TRIAL_SEARCH_POINTER);
    const action=await op.execute({query:"invented"},{surface:"action"});
    expect(action.structuredContent?.ai_guidance).toContain(POSTED_TRIAL_SEARCH_POINTER);
    has=false;expect(textOf(await op.execute({query:"invented"}))).not.toContain(POSTED_TRIAL_SEARCH_POINTER);
  });
  it("actual acquire and continue use only their delivered pages, no duplicated internal action pointer",async()=>{
    vi.stubGlobal("fetch",vi.fn(async()=>{throw new Error("no provider in fixture");}));
    vi.stubEnv("ASKRIGOR_POSTED_RESULTS","on");
    acquire.mockResolvedValue(fixture("NCT12345678 "+"x".repeat(88_000)+" NCT22222222"));
    const ops=researchOperationsFor();
    const a=ops.find(x=>x.name==="acquire_open_full_text")!, c=ops.find(x=>x.name==="continue_open_full_text")!;
    let page=await a.execute({doi:DOI}), reads=0, later=false;
    expect(page.isError).not.toBe(true);
    while(true){
      reads++;expect(reads).toBeLessThan(20);
      const body=page.structuredContent!;
      expect(body).not.toHaveProperty("trial_results_guidance");
      const shown=JSON.stringify(body.blocks);
      const note=String(body.full_text_guidance??"");
      if(note.includes("This page names")) {
        expect(note.split("This page names").length).toBe(2);
        for(const id of ["NCT12345678","NCT22222222"])if(note.includes(id))expect(shown).toContain(id);
        if(reads>1 && note.includes("NCT22222222"))later=true;
      }
      const coverage=body.coverage_receipt as {exhausted:boolean;document_handle:string};
      if(coverage.exhausted)break;
      page=await c.execute({document_handle:coverage.document_handle});
      expect(page.isError).not.toBe(true);
    }
    expect(reads).toBeGreaterThan(1);expect(later).toBe(true);
    vi.stubEnv("ASKRIGOR_POSTED_RESULTS",undefined);
    acquire.mockResolvedValue(fixture("NCT12345678 Invented short copy"));
    const off=await a.execute({doi:DOI});
    expect(textOf(off)).not.toContain("This page names");
    vi.stubEnv("ASKRIGOR_POSTED_RESULTS","on");
    const on=await a.execute({doi:DOI});
    expect(on.structuredContent?.blocks).toEqual(off.structuredContent?.blocks);
    expect(textOf(on)).toContain("This page names NCT12345678");
    const routes=createOpenFullTextActionRoutes({acquire:async()=>fixture("NCT12345678 invented short copy")});
    const route=routes.find(x=>x.operationId==="acquire_open_full_text")!;
    const direct=await route.handle({body:{doi:DOI}} as Parameters<typeof route.handle>[0]);
    expect(direct.status).toBe(200);expect(direct.body).toHaveProperty("trial_results_guidance",expect.stringContaining("NCT12345678"));
  });
});
