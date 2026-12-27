import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import { checkRetractionStatus, fetchPubmedRecord, lookupPubmedNoticeRecords,
  pubmedNoticeMetadata, PubmedNoticeIndex, pubmedNoticeIndex, type PubmedNoticeRecord } from "@askrigor/sources";
import { createRequestPacer } from "../packages/sources/src/ncbi-pacing.js";
import { attachPublicationNotices, mergeNoticeRows, publicationNoticeKeys, PublicationNotices,
  pubmedRowsFor, pubmedStatusProjection } from "../apps/research-mcp/src/publication-notices.js";

const config = {tool:"askrigor-tests",email:"tests@example.test"};
const crossref = {mailto:"tests@example.test"};
const paper = "10.1001/jamainternmed.2024.5726", notice = "10.1001/jamainternmed.2025.2160";
const xml = readFileSync(new URL("fixtures/pubmed/w192-replacement.xml",import.meta.url),"utf8");
const articles = xml.match(/<PubmedArticle>[\s\S]*?<\/PubmedArticle>/gu)!;
const doc = (items: string[]) => "<PubmedArticleSet>" + items.join("") + "</PubmedArticleSet>";
const madeUpSearch = (ids: string[]) => ({esearchresult:{count:String(ids.length),retmax:String(ids.length),retstart:"0",idlist:ids}});
const preprint = "10.2139/ssrn.3535905", otherUnlisted = "10.31234/osf.io/zzzzz";
const recordedSearches = JSON.parse(readFileSync(new URL("fixtures/pubmed/w192-esearch-warnings.json",import.meta.url),"utf8"));
// Keep every field of the three recorded reviewer replies verbatim. The provided
// esearchresult fragments omit the JSON envelope and paging fields; supply only
// those required fields for this complete first-page request (retmax = count).
const recordedReply = (name: "mixed" | "unlisted" | "twoUnlisted") => {
  const reply = recordedSearches[name];
  return {esearchresult:{retmax:reply.count,retstart:"0",...reply}};
};
function fixture(ids = ["39466236"],body = doc([articles[0]!]),searchReply: unknown = madeUpSearch(ids)) {
  const requests: URL[] = [];
  vi.stubGlobal("fetch",vi.fn(async (input: URL | RequestInfo) => {
    const url = new URL(String(input)); requests.push(url);
    if (url.hostname==="api.crossref.org") {
      return new Response(JSON.stringify({status:"ok","message-type":"work",message:{DOI:paper,title:["Trial"]}}));
    }
    if (url.pathname.endsWith("/esearch.fcgi")) return new Response(JSON.stringify(searchReply));
    if (url.pathname.endsWith("/efetch.fcgi")) return new Response(body);
    throw new Error("No recorded response for "+url.pathname);
  }));
  return requests;
}
const base: CallToolResult = {content:[{type:"text",text:"unchanged source text"}],
  structuredContent:{status:"ready",limitations:["old"]}};
const generic = (links: PubmedNoticeRecord["links"], publicationTypes: string[]= ["Journal Article"]): PubmedNoticeRecord =>
  ({pmid:"42",doi:"10.1234/example",publicationTypes,links});
afterEach(()=>{vi.unstubAllGlobals(); vi.unstubAllEnvs(); pubmedNoticeIndex.clear();});

describe("W192 recorded and synthetic notice metadata, no live requests",()=>{
  it("reads a fetched record once and reuses it for exact DOI and PMID, including final and subsequent pages",async()=>{
    const requests=fixture();
    const result=await fetchPubmedRecord("39466236",config);
    expect(result.error).toBeUndefined();
    const marked=pubmedNoticeMetadata(result.data)!;
    expect(marked.links).toEqual([{refType:"RetractedandRepublishedFrom",pmid:"40314950",doi:notice,
      reference:"JAMA Intern Med. doi: "+notice+"."}]);
    const lookup=vi.fn((keys:readonly string[],ms:number)=>lookupPubmedNoticeRecords(keys,config,ms));
    const service=new PublicationNotices(undefined,undefined,2000,{record:key=>pubmedNoticeIndex.read(key),lookup});
    expect(publicationNoticeKeys(paper,"39466236")).toEqual(["pmid:39466236",paper]);
    expect(await service.final([paper,"pmid:39466236"])).toHaveLength(1);
    const rows=service.rows([paper]);
    expect(rows[0]).toMatchObject({notice,noticePmid:"40314950",sources:["PubMed"],kinds:["withdrawal and replacement"]});
    for (const opt of [{record:true},{},{final:true}]) {
      const output=attachPublicationNotices(base,rows,opt).result;
      expect(output.content[0]).toEqual(base.content[0]);
      expect(JSON.stringify(output.structuredContent)).toContain("free copies can still be the old text");
      expect(JSON.stringify(output.content)).toContain("free copies can still be the old text");
      expect(JSON.stringify(output.structuredContent)).toContain(notice);
    }
    expect(lookup).not.toHaveBeenCalled();
    expect(requests).toHaveLength(1);
  });
  it("attack 1: the actual reciprocal notice and ordinary reverse links do not mark the notice itself withdrawn",async()=>{
    fixture(["40314950"],doc([articles[1]!]));
    const result=await fetchPubmedRecord("40314950",config);
    const rows=pubmedRowsFor(pubmedNoticeMetadata(result.data)!);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.kinds).toEqual(["retraction and republication relationship"]);
    expect(rows[0]?.versionNote).toContain("may be the notice rather than the earlier paper");
    expect(rows[0]?.versionNote).not.toContain("This is the earlier withdrawn version");
    expect(pubmedRowsFor(generic(["RetractionOf","ErratumFor","ExpressionOfConcernFor","PartialRetractionOf"]
      .map(refType=>({refType,pmid:"43"}))))).toEqual([]);
    expect(pubmedRowsFor(generic([{refType:"RetractedandRepublishedIn",pmid:"43"}],["Retraction Notice"]))).toEqual([]);
  });
  it("attack 2: UpdateIn/UpdateOf and ordinary republication do not turn a preprint into a notice",()=>{
    expect(pubmedRowsFor(generic(["UpdateIn","UpdateOf","RepublishedIn","RepublishedFrom","CommentIn","CommentOn"]
      .map(refType=>({refType,pmid:"43"}))))).toEqual([]);
  });
  it("attack 3: two notices without IDs remain separate; exact identities merge, PMID-to-DOI alias remains",()=>{
    const rows=pubmedRowsFor(generic([{refType:"ErratumIn",reference:"First citation"},
      {refType:"ErratumIn",reference:"Second citation"},{refType:"RetractionIn",pmid:"43"}]));
    expect(rows).toHaveLength(3); expect(new Set(rows.map(row=>row.key)).size).toBe(3);
    const linked=generic([{refType:"RetractionIn",pmid:"43"}]);
    const [before]=pubmedRowsFor(linked);
    const [after]=pubmedRowsFor(linked,key=>key==="pmid:43"?{pmid:"43",doi:"10.1234/notice",publicationTypes:[],links:[]}:undefined);
    const cross={...after!,sources:["Crossref"],aliases:[]};
    const merged=mergeNoticeRows([cross,before!,after!]);
    expect(merged).toHaveLength(1);
    expect(new Set(merged[0]?.sources)).toEqual(new Set(["Crossref","PubMed"]));
    expect(merged[0]?.notice).toBe("10.1234/notice");
  });
  it("counts only explicit inward marks, scopes a partial retraction and recognizes a self-mark without links",()=>{
    const rows=pubmedRowsFor(generic(["RetractionIn","ExpressionOfConcernIn","ErratumIn","PartialRetractionIn",
      "CorrectedandRepublishedFrom","CorrectedandRepublishedIn"].map((refType,i)=>({refType,pmid:String(50+i)}))));
    expect(rows.map(r=>r.kinds[0])).toEqual(["retraction","expression of concern","correction","partial retraction","correction","correction"]);
    expect(rows[4]?.versionNote).toContain("corrected republished");
    const self=pubmedRowsFor({pmid:"42",publicationTypes:["Retracted Publication"],links:[]});
    expect(self).toHaveLength(1); expect(self[0]).toMatchObject({notice:"pmid:42",kinds:["retraction"]});
  });
  it("prioritizes withdrawals, partial withdrawals and concerns; at most three corrections and an exact remainder",()=>{
    const rows=pubmedRowsFor(generic([...Array.from({length:5},(_,i)=>({refType:"ErratumIn",pmid:String(50+i)})),
      {refType:"ExpressionOfConcernIn",pmid:"60"},{refType:"RetractionIn",pmid:"61"},
      ...Array.from({length:4},(_,i)=>({refType:"PartialRetractionIn",pmid:String(70+i)}))]));
    const result=attachPublicationNotices(base,rows).result;
    const guidance=String(result.structuredContent?.full_text_guidance);
    expect(guidance.indexOf("expression of concern")).toBeLessThan(guidance.indexOf(" — correction;"));
    expect(guidance.indexOf(" — retraction;")).toBeLessThan(guidance.indexOf(" — correction;"));
    expect(guidance.match(/ — partial retraction;/gu)).toHaveLength(4);
    expect(guidance.lastIndexOf(" — partial retraction;")).toBeLessThan(guidance.indexOf(" — correction;"));
    expect(guidance.match(/ — correction;/gu)).toHaveLength(3);
    expect(guidance).toContain("Additional correction notices not shown: 2.");
    expect(result.content[0]).toEqual(base.content[0]);
  });
  it("made-up search reply: DOI-only lookup costs ESearch and EFetch, never ESummary; direct exact PMID takes one, cache zero",async()=>{
    const requests=fixture();
    const index=new PubmedNoticeIndex();
    const out=await lookupPubmedNoticeRecords([paper],config,2000,index,()=>true);
    expect(out.get(paper)?.state).toBe("checked");
    expect(requests.map(url=>url.pathname.split("/").at(-1))).toEqual(["esearch.fcgi","efetch.fcgi"]);
    expect(requests[0]?.searchParams.get("term")).toBe('"'+paper+'"[doi]');
    expect((await lookupPubmedNoticeRecords(["pmid:39466236"],config,2000,index,()=>true)).get("pmid:39466236")?.state).toBe("checked");
    expect(requests).toHaveLength(2);
    expect((await lookupPubmedNoticeRecords(["pmid:39466236"],config,2000,new PubmedNoticeIndex(),()=>true)).get("pmid:39466236")?.state).toBe("checked");
    expect(requests).toHaveLength(3);
  });
  it("recorded mixed query: an unlisted DOI does not hide the withdrawn trial",async()=>{
    const requests=fixture(["39466236"],doc([articles[0]!]),recordedReply("mixed"));
    const index=new PubmedNoticeIndex();
    const service=new PublicationNotices(undefined,undefined,2000,{record:key=>index.read(key),
      lookup:(keys,ms)=>lookupPubmedNoticeRecords(keys,config,ms,index,()=>true)});
    const outcomes=await service.checkPubmed([paper,preprint]);
    expect(outcomes.get(preprint)).toEqual({state:"not_listed"});
    expect(outcomes.get(paper)?.state).toBe("checked");
    const rows=service.rows([paper,preprint]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({paper,notice,kinds:["withdrawal and replacement"]});
    const result=attachPublicationNotices(base,rows,{final:true}).result;
    expect(result.structuredContent?.publication_notice_guidance).toContain("withdrawal and replacement");
    expect(JSON.stringify(result.content)).toContain("withdrawal and replacement");
    expect(requests.map(url=>url.pathname.split("/").at(-1))).toEqual(["esearch.fcgi","efetch.fcgi"]);
    expect(requests[0]?.searchParams.get("term")).toBe(`"${paper}"[doi] OR "${preprint}"[doi]`);
  });
  it("recorded unlisted DOI alone is not listed, with no fetch",async()=>{
    const requests=fixture([],doc([]),recordedReply("unlisted"));
    const result=await lookupPubmedNoticeRecords([preprint],config,2000,new PubmedNoticeIndex(),()=>true);
    expect(result.get(preprint)).toEqual({state:"not_listed"});
    expect(requests.map(url=>url.pathname.split("/").at(-1))).toEqual(["esearch.fcgi"]);
  });
  it("recorded two unlisted DOIs: both not listed, with no fetch",async()=>{
    const requests=fixture([],doc([]),recordedReply("twoUnlisted"));
    const result=await lookupPubmedNoticeRecords([preprint,otherUnlisted],config,2000,new PubmedNoticeIndex(),()=>true);
    expect(result.get(preprint)).toEqual({state:"not_listed"});
    expect(result.get(otherUnlisted)).toEqual({state:"not_listed"});
    expect(requests.map(url=>url.pathname.split("/").at(-1))).toEqual(["esearch.fcgi"]);
    expect(requests[0]?.searchParams.get("term")).toBe(`"${preprint}"[doi] OR "${otherUnlisted}"[doi]`);
  });
  it("made-up search replies: one listed DOI and a pair of listed DOIs with exact records",async()=>{
    fixture(["39466236"],doc([articles[0]!]));
    expect((await lookupPubmedNoticeRecords([paper],config,2000,new PubmedNoticeIndex(),()=>true)).get(paper)?.state).toBe("checked");
    fixture(["39466236","40314950"],doc(articles));
    const result=await lookupPubmedNoticeRecords([paper,notice],config,2000,new PubmedNoticeIndex(),()=>true);
    expect(result.get(paper)).toMatchObject({state:"checked",record:{pmid:"39466236",doi:paper}});
    expect(result.get(notice)).toMatchObject({state:"checked",record:{pmid:"40314950",doi:notice}});
  });
  it.each([
    {warninglist:{quotedphrasesnotfound:['"10.1234/unrequested"[doi]']}},
    {warninglist:{quotedphrasesnotfound:[`"${preprint}"[doi]`],phrasesignored:["unrecognized"]}},
    {errorlist:{fieldsnotfound:["doi"]}},
    {errorlist:{phrasesnotfound:["unrecognized"]}}
  ])("made-up search reply: an unexpected diagnostic cannot prove a negative: %j",async diagnostics=>{
    const requests=fixture(["39466236"],doc([articles[0]!]),{esearchresult:{...madeUpSearch(["39466236"]).esearchresult,...diagnostics}});
    const result=await lookupPubmedNoticeRecords([paper,preprint],config,2000,new PubmedNoticeIndex(),()=>true);
    expect(result.get(paper)).toEqual({state:"not_checked"});
    expect(result.get(preprint)).toEqual({state:"not_checked"});
    expect(requests.map(url=>url.pathname.split("/").at(-1))).toEqual(["esearch.fcgi"]);
  });
  it.each([
    {ids:[],messages:["Unexpected message."]},
    {ids:[],messages:["No items found.","Another message."]},
    {ids:[],messages:["No items found.","No items found."]},
    {ids:[],messages:"No items found."},
    {ids:["39466236"],messages:["No items found."]}
  ])("made-up search reply: non-exact or nonzero output message fails closed: %j",async ({ids,messages})=>{
    const requests=fixture(ids,doc([articles[0]!]),{esearchresult:{...madeUpSearch(ids).esearchresult,
      warninglist:{quotedphrasesnotfound:[`"${preprint}"[doi]`],outputmessages:messages}}});
    const result=await lookupPubmedNoticeRecords([paper,preprint],config,2000,new PubmedNoticeIndex(),()=>true);
    expect(result.get(paper)).toEqual({state:"not_checked"});
    expect(result.get(preprint)).toEqual({state:"not_checked"});
    expect(requests.map(url=>url.pathname.split("/").at(-1))).toEqual(["esearch.fcgi"]);
  });
  it("made-up search replies: separates absent, wrong DOI, ambiguous, incomplete, and malformed records from a checked negative",async()=>{
    fixture([],doc([]));
    expect((await lookupPubmedNoticeRecords([paper],config,2000,new PubmedNoticeIndex(),()=>true)).get(paper)).toEqual({state:"not_listed"});
    fixture(["40314950"],doc([articles[1]!]));
    expect((await lookupPubmedNoticeRecords([paper],config,2000,new PubmedNoticeIndex(),()=>true)).get(paper)).toEqual({state:"not_checked"});
    fixture(["39466236","40314950"],doc([articles[0]!]));
    expect((await lookupPubmedNoticeRecords([paper],config,2000,new PubmedNoticeIndex(),()=>true)).get(paper)).toEqual({state:"not_checked"});
    fixture(["39466236","40314950"],doc([articles[0]!,articles[1]!.replace(notice,paper)]));
    expect((await lookupPubmedNoticeRecords([paper],config,2000,new PubmedNoticeIndex(),()=>true)).get(paper)).toEqual({state:"not_checked"});
    fixture(["39466236"],"<bad");
    expect((await lookupPubmedNoticeRecords([paper],config,2000,new PubmedNoticeIndex(),()=>true)).get(paper)).toEqual({state:"not_checked"});
  });
  it("a busy pacer skips optional work without advancing any foreground booking",async()=>{
    const requests=fixture();
    let now=0; const waits:number[]=[];
    const pacer=createRequestPacer({intervalMs:350,now:()=>now,sleep:async ms=>{waits.push(ms);}});
    await pacer.acquire(); await pacer.acquire();
    const result=await lookupPubmedNoticeRecords([paper],config,2000,new PubmedNoticeIndex(),()=>pacer.tryAcquire());
    expect(result.get(paper)).toEqual({state:"not_checked"});
    expect(requests).toHaveLength(0);
    await pacer.acquire(); expect(waits).toEqual([350,700]);
    now=1050; expect(pacer.tryAcquire()).toBe(true); expect(pacer.tryAcquire()).toBe(false);
    const skipped=attachPublicationNotices(base,[],{notChecked:1}).result;
    expect(skipped.structuredContent?.full_text_guidance).toContain("not checked");
  });
  it("made-up search reply: EFetch polls a slot taken after search, then starts when free 300 ms later",async()=>{
    const requests=fixture();
    let failedAt: number | undefined;
    const takeSlot=vi.fn(()=>{
      if (requests.length===0) return true; // immediate ESearch
      failedAt ??= performance.now();
      return performance.now()-failedAt>=300;
    });
    const result=await lookupPubmedNoticeRecords([paper],config,2000,new PubmedNoticeIndex(),takeSlot);
    expect(takeSlot.mock.calls.length).toBeGreaterThan(2);
    expect(performance.now()-failedAt!).toBeGreaterThanOrEqual(300);
    expect(result.get(paper)?.state).toBe("checked");
    expect(requests.map(url=>url.pathname.split("/").at(-1))).toEqual(["esearch.fcgi","efetch.fcgi"]);
  });
  it("made-up search reply: EFetch stops polling when its remaining deadline runs out, with no request",async()=>{
    const requests=fixture();
    const result=await lookupPubmedNoticeRecords([paper],config,100,new PubmedNoticeIndex(),()=>requests.length===0);
    expect(result.get(paper)).toEqual({state:"not_checked"});
    expect(requests.map(url=>url.pathname.split("/").at(-1))).toEqual(["esearch.fcgi"]);
  });
  it("made-up Crossref reply: keeps Crossref status except a PubMed mark against its negative; each registry outcome is explicit",async()=>{
    const requests=fixture();
    const original=await checkRetractionStatus(paper,crossref);
    expect(original.data.status).toBe("no_retraction_record_found");
    const record=await fetchPubmedRecord("39466236",config);
    const marked:PubmedNoticeRecord=pubmedNoticeMetadata(record.data)!;
    const answer=pubmedStatusProjection(original,{state:"checked",record:marked});
    expect(answer.envelope.data.status).toBe("unknown");
    expect(answer.message).toContain("PubMed has a mark");
    expect(answer.envelope.limitations.at(-1)).toContain("free copies can still be the old text");
    expect(answer.envelope.data.sources_checked).toEqual(["crossref"]);
    for(const outcome of [{state:"not_checked"},{state:"not_listed"},{state:"checked",record:generic([])}] as const) {
      const output=pubmedStatusProjection(original,outcome);
      expect(output.envelope.data).toEqual(original.data);
      expect(output.envelope.limitations.at(-1)).toContain("PubMed");
    }
    expect(requests).toHaveLength(2);
  });
  it.each(["/mcp","/mcp/claude","/mcp/gemini"] as const)("made-up Crossref reply: the actual record and status tools carry the mark on %s",async surface=>{
    const requests=fixture();
    vi.stubEnv("NCBI_TOOL",config.tool); vi.stubEnv("NCBI_EMAIL",config.email);
    vi.stubEnv("CROSSREF_MAILTO",crossref.mailto);
    const handlers=new Map<string,(input:Record<string,unknown>,extra?:unknown)=>Promise<CallToolResult>>();
    registerTools({registerTool:(name:string,_config:unknown,execute:(input:Record<string,unknown>,extra?:unknown)=>Promise<CallToolResult>)=>{
      handlers.set(name,execute);
    }} as unknown as McpServer,{mcpSurface:surface});
    const extra=surface==="/mcp"?{_meta:{"openai/locale":"en-US"}}:{};
    const record=await handlers.get("fetch_pubmed_record")!({pmid:"39466236"},extra);
    expect(record.isError).not.toBe(true);
    expect(JSON.stringify(record.structuredContent)).toContain("free copies can still be the old text");
    expect(JSON.stringify(record.content)).toContain("free copies can still be the old text");
    const status=await handlers.get("check_retraction_status")!({identifier:paper},extra);
    expect(status.isError).not.toBe(true);
    expect(JSON.stringify(status.structuredContent)).toContain('"status":"unknown"');
    expect(JSON.stringify(status.structuredContent)).toContain("PubMed has a mark");
    expect(JSON.stringify(status.content)).toContain("PubMed has a mark");
    expect(requests).toHaveLength(2);
  });
  it("made-up Crossref and late fetch replies: does not change a positive Crossref status, and represents a late PubMed record as not checked",async()=>{
    fixture();
    const original=await checkRetractionStatus(paper,crossref);
    const positive={...original,data:{...original.data,status:"retracted" as const}};
    const marked=generic([{refType:"RetractionIn",pmid:"43"}]);
    expect(pubmedStatusProjection(positive,{state:"checked",record:marked}).envelope.data).toEqual(positive.data);
    const index=new PubmedNoticeIndex();
    const slow=vi.fn(async()=>{await new Promise(resolve=>setTimeout(resolve,30));return new Response(doc([articles[0]!]))});
    vi.stubGlobal("fetch",slow);
    const result=await lookupPubmedNoticeRecords(["pmid:39466236"],config,5,index,()=>true);
    expect(result.get("pmid:39466236")).toEqual({state:"not_checked"});
    expect(index.read("pmid:39466236")).toBeUndefined();
    expect(slow.mock.calls.length).toBeLessThanOrEqual(1);
  });
  it("does not let a DOI alias stand in for a different exact PMID, and counts papers beyond the optional cap",async()=>{
    const index=new PubmedNoticeIndex();
    index.remember(generic([{refType:"RetractionIn",pmid:"43"}]));
    const lookup=vi.fn(async (keys:readonly string[])=>new Map(keys.map(key=>[key,{state:"not_checked"} as const])));
    const service=new PublicationNotices(undefined,undefined,2000,{record:key=>index.read(key),lookup});
    const keys=publicationNoticeKeys("10.1234/example","44");
    expect(service.hasPubmedRecord(keys)).toBe(false);
    expect(service.rows(keys,[keys[0]])).toEqual([]);
    expect(service.rows(keys)).toHaveLength(1);
    const list=Array.from({length:21},(_,i)=>"10.1234/synthetic-"+i);
    const result=await service.checkPubmed(list);
    expect(result.size).toBe(21);
    expect(lookup.mock.calls[0]?.[0]).toHaveLength(20);
    expect(result.get(list[20]!)).toEqual({state:"not_checked"});
  });
  it("expires cache and refuses ambiguous DOI aliases rather than equating versions",()=>{
    let now=0; const index=new PubmedNoticeIndex(()=>now,100,2);
    index.remember(generic([]));
    expect(index.read("pmid:42")).toBeDefined();
    index.remember({...generic([]),pmid:"43"});
    expect(index.read("10.1234/example")).toBeUndefined();
    now=101; expect(index.read("pmid:42")).toBeUndefined();
  });
});
