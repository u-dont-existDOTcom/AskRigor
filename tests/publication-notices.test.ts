import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { checkCrossrefPublicationIntegrity, checkCrossrefPublicationIntegrityBatch } from "@askrigor/sources";
import { AtlasSourceCheckCache } from "../apps/research-mcp/src/findings/source-checks.js";
import { PublicationNotices, attachPublicationNotices, normalizedNoticeTitle, type PublicationNoticeProvider } from "../apps/research-mcp/src/publication-notices.js";
import { clientResultBytes, resultForClient } from "../apps/research-mcp/src/tool-result.js";

const config = {mailto:"notice-fixture@example.test"};
type Work = { DOI: string; title: string[]; "updated-by"?: unknown[]; "update-to"?: unknown[] };
const fixtures = JSON.parse(readFileSync(new URL("fixtures/crossref/w179-notices.json", import.meta.url), "utf8")) as Record<string, Work>;
const ids = Object.fromEntries(Object.entries(fixtures).map(([key, value])=>[key,value.DOI]));
const byDoi = new Map(Object.values(fixtures).map(work=>[work.DOI,work]));
const batchResponse = (items: unknown[]) => new Response(JSON.stringify({status:"ok","message-type":"work-list",message:{items}}));
function fixtureProvider(cache = new AtlasSourceCheckCache()) {
  const requests: string[][] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: URL) => {
    const url = new URL(input);
    expect(url.hostname).toBe("api.crossref.org");
    const filter = url.searchParams.get("filter");
    if (filter) {
      const dois = filter.split(",").map(part=>part.slice(4));
      expect(dois.length).toBeLessThanOrEqual(20);
      requests.push(dois);
      return batchResponse(dois.map(doi=>byDoi.get(doi)).filter(Boolean));
    }
    const doi = decodeURIComponent(url.pathname.slice("/works/".length));
    requests.push([doi]);
    const work = byDoi.get(doi);
    if (!work) return new Response("", {status:404});
    return new Response(JSON.stringify({status:"ok","message-type":"work",message:work}));
  }));
  const provider: PublicationNoticeProvider = {
    one: (doi,ms) => checkCrossrefPublicationIntegrity(doi,config,{timeoutMs:ms,maxRetries:0}),
    batch: (dois,ms) => checkCrossrefPublicationIntegrityBatch(dois,config,ms)
  };
  return {notices:new PublicationNotices(provider,cache),requests,provider};
}
afterEach(()=>vi.unstubAllGlobals());

describe("W179 publication notices, recorded public Crossref metadata only",()=>{
  it("reads H07/H08/H11/S10/S03/H09, never confirms a wrong reciprocal link or a generic title",async()=>{
    const {notices,requests}=fixtureProvider();
    for(const id of ["H07","H08","H11","S10","S03","H09"]) await notices.opening(ids[id]);
    const rows = notices.rows(["H07","H08","H11","S10","S03","H09"].map(id=>ids[id]));
    expect(rows.filter(r=>r.paper===ids.S03)).toEqual([]);
    expect(rows.filter(r=>r.paper===ids.H11)).toHaveLength(1);
    expect(rows.find(r=>r.paper===ids.H11)?.kinds).toContain("retraction");
    expect(rows.find(r=>r.paper===ids.H08)?.kinds).toContain("retraction");
    expect(rows.find(r=>r.paper===ids.S10)).toMatchObject({confirmed:true,kinds:["correction"]});
    const wrong = rows.find(r=>r.paper===ids.H09);
    expect(wrong).toMatchObject({confirmed:false,notice:ids["H09-doi-2"]});
    expect(wrong?.title).toContain("SYMPOSIUM");
    expect(rows.find(r=>r.notice===ids["H07-doi-6"])).toMatchObject({confirmed:false,title:"Department of Error"});
    expect(rows.some(r=>r.paper===ids.H07 && r.kinds.includes("expression of concern"))).toBe(true);
    expect(notices.rows([ids["H08-doi-3"]])).toEqual([]);
    expect(requests.length).toBeLessThanOrEqual(12);
    expect(normalizedNoticeTitle("A <i>Title</i>: &amp; words!")).toBe("a title words");
    console.log("W179 recorded notice rows",rows.length,"unconfirmed",rows.filter(r=>!r.confirmed).length,
      "generic title",rows.filter(r=>r.title==="Department of Error").length);
  });
  it("final batch fills papers first and also unresolved linked notices; absent rows and no DOI stay silent",async()=>{
    const {notices,requests,provider}=fixtureProvider();
    const cache = new AtlasSourceCheckCache();
    const initial = await provider.one(ids.H09!,1000);
    cache.setPublication(ids.H09!,initial,Date.now());
    const final = new PublicationNotices(provider,cache);
    requests.length=0;
    const rows=await final.final([ids.H09,ids.S10,"not a DOI",ids.S10]);
    expect(requests).toEqual([[ids.S10,ids["H09-doi-2"]]]);
    expect(rows.find(r=>r.paper===ids.S10)?.confirmed).toBe(false);
    expect(rows.find(r=>r.paper===ids.H09)?.confirmed).toBe(false);
    requests.length=0;
    await final.final(Array.from({length:21},(_,i)=>"10.1234/absent"+i));
    expect(requests).toHaveLength(1); expect(requests[0]).toHaveLength(20);
    requests.length=0;
    await notices.opening(undefined);
    expect(requests).toEqual([]);
  });
  it("batch rejects mismatched, duplicate, malformed and absent records individually",async()=>{
    const valid=fixtures.S10!;
    vi.stubGlobal("fetch",vi.fn(async()=>batchResponse([valid,valid,fixtures.H11,{DOI:ids.S03,"updated-by":"bad"}])));
    const result=await checkCrossrefPublicationIntegrityBatch([ids.S10!,ids.S03!,ids.H09!],config,1000);
    expect(result.size).toBe(0);
  });
  it("hanging and refusing lookups are silent; late results fenced and a later attempt works",async()=>{
    const {provider}=fixtureProvider();
    const cache=new AtlasSourceCheckCache();
    let release: ((v: Awaited<ReturnType<PublicationNoticeProvider["one"]>>)=>void) | undefined;
    const one=vi.fn(()=>new Promise<Awaited<ReturnType<PublicationNoticeProvider["one"]>>>(resolve=>{release=resolve;}));
    const service=new PublicationNotices({one,batch:async()=>{throw Error("refused");}},cache,30);
    const opening=service.opening(ids.H11);
    expect(service.rows([ids.H11])).toEqual([]);
    await opening;
    release?.(await provider.one(ids.H11!,1000));
    expect(service.rows([ids.H11])).toEqual([]);
    const started=performance.now();
    expect(await service.final([ids.H11])).toEqual([]);
    expect(performance.now()-started).toBeLessThan(200);
    const recovery=new PublicationNotices(provider,cache);
    await recovery.opening(ids.H11);
    expect(recovery.rows([ids.H11])).toHaveLength(1);
  });
  it("two papers finish out of order; first page, later page, full page and final only use their own rows",async()=>{
    const {provider}=fixtureProvider();
    const cache=new AtlasSourceCheckCache();
    const records=await Promise.all([provider.one(ids.H11!,1000),provider.one(ids.S10!,1000)]);
    const releases: Record<string, ()=>void>={};
    const service=new PublicationNotices({...provider,one:doi=>new Promise(resolve=>{
      releases[doi]=()=>resolve(records[doi===ids.H11?0:1]!);
    })},cache);
    const a=service.opening(ids.H11),b=service.opening(ids.S10);
    await Promise.resolve();
    const page: CallToolResult={content:[{type:"text",text:"ordinary"}],structuredContent:{blocks:[{text:"paper text"}]}};
    expect(attachPublicationNotices(page,service.rows([ids.H11])).result).toEqual(page);
    releases[ids.S10!]!(); await b;
    expect(service.rows([ids.H11])).toEqual([]);
    const s=attachPublicationNotices(page,service.rows([ids.S10]));
    expect(s.result.structuredContent?.full_text_guidance).toContain(ids.S10);
    releases[ids.H11!]!(); await a;
    const full={...page,structuredContent:{blocks:[{text:"x".repeat(39_980)}]}};
    expect(attachPublicationNotices(full,service.rows([ids.H11])).result).toBe(full);
    const next=attachPublicationNotices(page,service.rows([ids.H11]));
    expect(next.result.structuredContent?.full_text_guidance).toContain(ids.H11);
    expect(next.result.structuredContent?.full_text_guidance).not.toContain(ids.S10);
    expect(attachPublicationNotices(page,service.rows([ids.H11]).filter(r=>!next.shown.includes(r.key))).result).toBe(page);
    const final=attachPublicationNotices(page,await service.final([ids.H11]),{final:true});
    expect(final.result.structuredContent?.publication_notice_guidance).toContain("Adding that sentence or fixing a bibliographic typo alone does not require another check.");
    expect(final.result.structuredContent?.blocks).toEqual(page.structuredContent?.blocks);
    expect(final.result.structuredContent?.publication_notice_guidance).not.toContain(ids.S10);
    console.log("W179 served retraction/concern fixture after full first page: 1/1, unsaid 0");
  });
  it("keeps actual text and structured delivery within each limit, even with many notices and Unicode",async()=>{
    const {notices}=fixtureProvider();
    await notices.opening(ids.H07);
    const rows=notices.rows([ids.H07]);
    const ordinary: CallToolResult={content:[{type:"text",text:"plain"}],structuredContent:{blocks:[{text:"漢字".repeat(5500)}]}};
    const mcp=attachPublicationNotices(ordinary,rows,{final:true}).result;
    for(const chatGpt of [true,false]){
      const before=clientResultBytes(ordinary,chatGpt),after=clientResultBytes(mcp,chatGpt);
      expect(after-before).toBeLessThanOrEqual(4096);
      expect(after).toBeLessThanOrEqual(40000);
      const packed=resultForClient("finalize_research",mcp,chatGpt);
      expect(packed.structuredContent?.publication_notice_guidance).toBeDefined();
      console.log("W179 MCP bytes",chatGpt?"ChatGPT":"Claude/Gemini/other",before,after,after-before);
    }
    const action={...ordinary,structuredContent:{blocks:[{text:"x".repeat(57_800)}]}};
    const result=attachPublicationNotices(action,rows,{final:true,action:true}).result;
    const before=Buffer.byteLength(JSON.stringify(action.structuredContent)),after=Buffer.byteLength(JSON.stringify(result.structuredContent));
    expect(after-before).toBeLessThanOrEqual(2048);expect(after).toBeLessThanOrEqual(60000);
    expect(result.structuredContent?.blocks).toEqual(action.structuredContent.blocks);
    console.log("W179 Action bytes",before,after,after-before);
  });

  it("every serious recorded row omitted on a full first page can fit on a second page; a one-page late notice goes to the final check",async()=>{
    const {notices}=fixtureProvider();
    const page:CallToolResult={content:[{type:"text",text:"ordinary"}],structuredContent:{blocks:[{text:"text"}]}};
    const full={...page,structuredContent:{blocks:[{text:"x".repeat(39980)}]}};
    let serious=0,unsaid=0;
    for(const id of ["H07","H08","H11","S10","S03","H09"]){
      await notices.opening(ids[id]);
      const rows=notices.rows([ids[id]]);
      const first=attachPublicationNotices(full,rows);
      expect(first.result).toBe(full);
      const second=attachPublicationNotices(page,rows.filter(row=>!first.shown.includes(row.key)));
      for(const row of rows.filter(row=>row.kinds.some(k=>["retraction","expression of concern","withdrawal"].includes(k)))){
        serious++;if(!second.shown.includes(row.key))unsaid++;
      }
    }
    expect(unsaid).toBe(0);
    console.log("W179 recorded serious rows unsaid after second page",unsaid,"of",serious);
    const fresh=new AtlasSourceCheckCache();
    const {provider}=fixtureProvider();
    const late=new PublicationNotices(provider,fresh);
    expect(attachPublicationNotices(page,late.rows([ids.H11])).result).toBe(page);
    await late.opening(ids.H11);
    const final=attachPublicationNotices(page,await late.final([ids.H11]),{final:true});
    expect(final.result.structuredContent?.publication_notice_guidance).toContain(ids.H11);
  });
});
