import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { checkCrossrefPublicationIntegrity, checkCrossrefPublicationIntegrityBatch } from "@askrigor/sources";
import { AtlasSourceCheckCache } from "../apps/research-mcp/src/findings/source-checks.js";
import { PublicationNotices, attachPublicationNotices, normalizedNoticeTitle, noticeTitlesMatch, type PublicationNoticeProvider } from "../apps/research-mcp/src/publication-notices.js";
import { clientResultBytes, resultForClient } from "../apps/research-mcp/src/tool-result.js";

const config = {mailto:"notice-fixture@example.test"};
type Work = { DOI: string; title: string[]; "updated-by"?: unknown[]; "update-to"?: unknown[] };
const fixtures = JSON.parse(readFileSync(new URL("fixtures/crossref/w179-notices.json", import.meta.url), "utf8")) as Record<string, Work>;
const ids = Object.fromEntries(Object.entries(fixtures).map(([key, value])=>[key,value.DOI]));
const byDoi = new Map(Object.values(fixtures).map(work=>[work.DOI,work]));
const batchResponse = (items: unknown[]) => new Response(JSON.stringify({status:"ok","message-type":"work-list",message:{items}}));
function fixtureProvider(cache = new AtlasSourceCheckCache(), records: ReadonlyMap<string, Work | null> = byDoi) {
  const requests: string[][] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: URL) => {
    const url = new URL(input);
    expect(url.hostname).toBe("api.crossref.org");
    const filter = url.searchParams.get("filter");
    if (filter) {
      const dois = filter.split(",").map(part=>part.slice(4));
      expect(dois.length).toBeLessThanOrEqual(20);
      requests.push(dois);
      return batchResponse(dois.map(doi=>records.get(doi)).filter(Boolean));
    }
    const doi = decodeURIComponent(url.pathname.slice("/works/".length));
    requests.push([doi]);
    const work = records.get(doi);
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
    expect(normalizedNoticeTitle("A <i>Title</i>: &amp; words!")).toBe("atitlewords");
    expect(normalizedNoticeTitle("Garc&iacute;a &alpha;")).toBe(normalizedNoticeTitle("García α"));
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
      const wireBefore=Buffer.byteLength(JSON.stringify(resultForClient("finalize_research",ordinary,chatGpt)));
      const wireAfter=Buffer.byteLength(JSON.stringify(packed));
      console.log("W179 MCP bytes",chatGpt?"ChatGPT":"Claude/Gemini/other",before,after,after-before,"wire delta",wireAfter-wireBefore);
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

  it("keeps one record across opening/final and Atlas memory, expires it, and separates withdrawal/replacement from outbound relations",async()=>{
    const doi="10.1234/w179withdrawn",notice="10.1234/w179withdrawal",replacement="10.1234/w179replacement";
    const outbound="10.1234/w179other";
    const paper={DOI:doi,title:["A <i>paper</i>: particulars."],"updated-by":[
      {DOI:notice,type:"withdrawal",updated:{"date-parts":[[2026,1,1]]}},
      {DOI:replacement,type:"replacement",updated:{"date-parts":[[2026,1,2]]}}
    ],"update-to":[{DOI:outbound,type:"retraction"}]};
    const updates=[
      {DOI:notice,title:["WITHDRAWAL — A paper particulars"],"update-to":[{DOI:doi,type:"withdrawal"}]},
      {DOI:replacement,title:["Replacement of A paper particulars"],"update-to":[{DOI:doi,type:"replacement"}]}
    ];
    const requests:string[][]=[];
    vi.stubGlobal("fetch",vi.fn(async(input:URL)=>{
      const url=new URL(input);
      if(url.searchParams.has("filter")){
        const ids=url.searchParams.get("filter")!.split(",").map(part=>part.slice(4));requests.push(ids);
        return batchResponse(updates.filter(r=>ids.includes(r.DOI)));
      }
      requests.push([decodeURIComponent(url.pathname.slice("/works/".length))]);
      return new Response(JSON.stringify({status:"ok","message-type":"work",message:paper}));
    }));
    const cache=new AtlasSourceCheckCache();
    const service=new PublicationNotices({
      one:(id,ms)=>checkCrossrefPublicationIntegrity(id,config,{timeoutMs:ms,maxRetries:0}),
      batch:(ids,ms)=>checkCrossrefPublicationIntegrityBatch(ids,config,ms)
    },cache);
    await service.opening(doi);
    const rows=service.rows([doi]);
    expect(rows.map(r=>r.kinds[0]).sort()).toEqual(["replacement","withdrawal"]);
    expect(rows.every(r=>r.confirmed)).toBe(true);
    expect(rows.some(r=>r.notice===outbound)).toBe(false);
    expect(requests).toEqual([[doi],[notice,replacement]]);
    await service.opening(doi);
    await service.final([doi]);
    expect(requests).toHaveLength(2);
    const record=cache.getPublication(doi,Date.now())!;
    const small=new AtlasSourceCheckCache(600000,1);
    small.setPublication(doi,record,100);
    expect(small.getPublication(doi,600099)).toBeDefined();
    expect(small.getPublication(doi,600100)).toBeUndefined();
    small.setPublication(doi,record,100);
    small.setPublication(notice,cache.getPublication(notice,Date.now())!,101);
    expect(small.getPublication(doi,102)).toBeUndefined();
  });
  it("bounds a final batch that never settles, discards its late answer, and leaves the ordinary result identical",async()=>{
    const {provider}=fixtureProvider();
    const cache=new AtlasSourceCheckCache();
    let release: ((v:Awaited<ReturnType<PublicationNoticeProvider["batch"]>>)=>void)|undefined;
    const service=new PublicationNotices({...provider,batch:()=>new Promise(resolve=>{release=resolve;})},cache,30);
    const started=performance.now();
    const rows=await service.final([ids.H11]);
    expect(performance.now()-started).toBeLessThan(200);
    expect(rows).toEqual([]);
    const ordinary:CallToolResult={content:[{type:"text",text:"ordinary"}],structuredContent:{status:"ready"}};
    expect(attachPublicationNotices(ordinary,rows,{final:true}).result).toBe(ordinary);
    release?.(await provider.batch([ids.H11!],1000));
    await Promise.resolve();
    expect(service.rows([ids.H11])).toEqual([]);
  });

  it("reports self-DOI markers in either direction without another request or implying that a reason is recorded",async()=>{
    for (const direction of ["update-to","updated-by"] as const) {
      const doi = "10.1234/self", other = "10.1234/other";
      const work: Work = {DOI:doi,title:["A paper"],[direction]:[
        {DOI:doi,type:"retraction",updated:{"date-parts":[[2025,1,2]]}},
        {DOI:doi,type:"correction"}
      ], ...(direction==="updated-by"?{"update-to":[{DOI:other,type:"retraction"}]}:{})};
      const {notices,requests}=fixtureProvider(new AtlasSourceCheckCache(),new Map([[doi,work]]));
      await notices.opening(doi);
      const rows=notices.rows([doi]);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({paper:doi,notice:doi,confirmed:true,dates:["2025-01-02"]});
      expect(rows[0]?.kinds).toEqual(expect.arrayContaining(["correction","retraction"]));
      const page: CallToolResult={content:[{type:"text",text:"ordinary"}],structuredContent:{status:"ready"}};
      for(const final of [false,true]){
        const {result,shown}=attachPublicationNotices(page,rows,{final});
        const guidance=result.structuredContent?.[final?"publication_notice_guidance":"full_text_guidance"];
        expect(guidance).toContain("Crossref marks this paper itself:");
        expect(guidance).toContain(doi);
        expect(guidance).toContain("Check its own page for the reason; it may not be given there.");
        expect(guidance).toContain("use its own page as the notice");
        expect(guidance).not.toContain("not confirmed");
        expect(shown).toEqual([rows[0]!.key]);
        expect(result.structuredContent?.status).toBe("ready");
      }
      expect(await notices.final([doi])).toEqual(rows);
      expect(requests).toEqual([[doi]]);
    }
  });

  it("compares compact letter/digit titles and drops at most three initial words with five remaining",()=>{
    expect(normalizedNoticeTitle("MoS<sub>2</sub>\n &amp; salts")).toBe("mos2salts");
    expect(noticeTitlesMatch("Effect of MoS<sub>2</sub> on a sample", "Correction: Effect of MoS \n 2 on a sample")).toBe(true);
    const title="One two three four five";
    for(const prefix of ["","Altered: ","RETRACTED ARTICLE: ","One two three: "]){
      expect(noticeTitlesMatch(prefix+title,"Retraction note: "+title)).toBe(true);
    }
    expect(noticeTitlesMatch("One two three four: "+title,"Retraction note: "+title)).toBe(false);
    expect(noticeTitlesMatch("Altered: one two three four","Correction: one two three four")).toBe(false);
    expect(noticeTitlesMatch("Altered: "+title+" six","Correction: "+title)).toBe(false);
    expect(noticeTitlesMatch(title,"Correction")).toBe(false);
    expect(noticeTitlesMatch(undefined,"Correction")).toBe(false);
  });

  it("excludes comma DOIs before batch capacity, without changing the exact single-record path",async()=>{
    const comma="10.1234/with,comma";
    const safe=Array.from({length:20},(_,i)=>"10.1234/safe"+i);
    const works=new Map<string,Work>([comma,...safe].map(DOI=>[DOI,{DOI,title:["A paper"]}]));
    const {notices,requests,provider}=fixtureProvider(new AtlasSourceCheckCache(),works);
    const batch=await provider.batch([comma,...safe.slice(0,19)],1000);
    expect([...batch.keys()]).toEqual(safe.slice(0,19));
    expect(requests).toEqual([safe.slice(0,19)]);
    requests.length=0;
    await notices.final([comma,...safe]);
    expect(requests).toEqual([safe]);
    requests.length=0;
    await notices.opening(comma);
    expect(requests).toEqual([[comma]]);
    // A linked DOI with a comma likewise stays visible as not confirmed but never spoils a batch.
    const paper="10.1234/original", linked=safe[0]!;
    works.set(paper,{DOI:paper,title:["Original paper"],"updated-by":[
      {DOI:comma,type:"retraction"},{DOI:linked,type:"correction"}
    ]});
    const next=fixtureProvider(new AtlasSourceCheckCache(),works);
    await next.notices.opening(paper);
    expect(next.requests).toEqual([[paper],[linked]]);
    expect(next.notices.rows([paper]).find(r=>r.notice===comma)?.confirmed).toBe(false);
  });

  it("quotes the stranger's linked title on one line without interior double quotes",async()=>{
    const doi="10.1234/title", linked="10.1234/other-title";
    const works=new Map<string,Work>([
      [doi,{DOI:doi,title:["A different paper"],"updated-by":[{DOI:linked,type:"correction"}]}],
      [linked,{DOI:linked,title:['Unexpected &quot;text&quot;\n“second”\r\u2028line'],"update-to":[{DOI:doi,type:"correction"}]}]
    ]);
    const {notices}=fixtureProvider(new AtlasSourceCheckCache(),works);
    await notices.opening(doi);
    const rows=notices.rows([doi]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({confirmed:false,title:"Unexpected 'text' 'second' line"});
    const page:CallToolResult={content:[{type:"text",text:"ordinary"}],structuredContent:{status:"ready"}};
    const guidance=attachPublicationNotices(page,rows).result.structuredContent?.full_text_guidance;
    expect(guidance).toContain('linked record title: "Unexpected \'text\' \'second\' line"');
    expect(guidance).toContain("Check that the linked record is the notice for this paper first.");
  });

  it("replays all 101 frozen Crossref pairs, using exactly the reviewed DOI pair even for self markers",async()=>{
    const fixture=JSON.parse(readFileSync(new URL("fixtures/crossref/w179-sample.json",import.meta.url),"utf8")) as {
      records:Record<string,Work|null>; cases:{type:string;paper:string;notice:string}[];
    };
    expect(fixture.cases).toHaveLength(101);
    expect(Object.keys(fixture.records)).toHaveLength(180);
    const records=new Map(Object.entries(fixture.records));
    // Independent title review: eight generic titles, two nonmatching titles; one paper absent.
    // The indices refer to the frozen case order from the coordinator's original fixture.
    const uncertain=new Set([30,31,42,43,53,57,61,74,82,85]);
    type Tally={pairs:number;confirmed:number;"not confirmed":number;silent:number};
    const table:Record<string,Tally>={};
    const mismatches:string[]=[];
    for(const [i,c] of fixture.cases.entries()){
      const self=c.paper===c.notice;
      const group=(c.type==="retraction"||c.type==="withdrawal"?"retraction/withdrawal":c.type)+(self?" — self":" — separate");
      const tally=table[group]??={pairs:0,confirmed:0,"not confirmed":0,silent:0};
      const {notices}=fixtureProvider(new AtlasSourceCheckCache(),records);
      await notices.opening(c.paper);
      const rows=notices.rows([c.paper]).filter(r=>r.notice===c.notice);
      const actual=rows.length===0?"silent":rows.some(r=>r.confirmed)?"confirmed":"not confirmed";
      const expected=i===93?"silent":uncertain.has(i)?"not confirmed":"confirmed";
      tally.pairs++;tally[actual]++;
      if(actual!==expected||rows.length>(expected==="silent"?0:1)) mismatches.push(`${i}: ${c.paper} → ${c.notice}; expected ${expected}; got ${actual}`);
      if(records.get(c.paper)&&actual==="silent") mismatches.push(`existing paper silent: ${c.paper}`);
      if(self&&rows.length&&rows[0]?.notice!==rows[0]?.paper) mismatches.push(`self marker wrong DOI: ${c.paper}`);
    }
    console.log("W179 REPAIR SAMPLE "+JSON.stringify(table));
    expect(mismatches).toEqual([]);
    expect(table).toEqual({
      "retraction/withdrawal — self":{pairs:19,confirmed:19,"not confirmed":0,silent:0},
      "retraction/withdrawal — separate":{pairs:32,confirmed:29,"not confirmed":2,silent:1},
      "expression_of_concern — separate":{pairs:25,confirmed:21,"not confirmed":4,silent:0},
      "correction — separate":{pairs:24,confirmed:20,"not confirmed":4,silent:0},
      "correction — self":{pairs:1,confirmed:1,"not confirmed":0,silent:0}
    });
  });

});
