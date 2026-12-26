import { describe, expect, it, vi } from "vitest";
import { createResearchContributionReviewHandler, researchContributionReviewRuntimeOutputSchema } from "../apps/research-mcp/src/research-contribution-review-tool.js";
import { AtlasReview } from "../apps/research-mcp/src/findings/atlas-review.js";
import { InMemoryAtlasCanonicalStore, InMemoryAtlasReviewStore, type AtlasClaimSourceHistory } from "@askrigor/evidence-repository";
import { personFinding } from "./helpers/atlas-person-fixtures.js";
import { personSentenceKey } from "../apps/research-mcp/src/atlas/person-claims.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { clientViewBytes } from "./helpers/text-payload.js";
import { z } from "zod";
import { withoutGuidanceField } from "../apps/research-mcp/src/tool-result.js";
import { CLAIM_SOURCE_GUIDANCE } from "../apps/research-mcp/src/atlas/claim-source-review.js";
import { checkDelivery } from "./helpers/w140-delivery.js";

const sentence = "Invented Velmor Example sells its product.";
const publicationNumber = "P-972001";
const source = { name:"the paper",link:"https://example.test/declaration",place:"Declaration",words:sentence,part:sentence };
const input = {publicationNumber,sentence,sources:[source]};
const auth = (subject:string) => ({authInfo:{token:"synthetic",clientId:"synthetic",scopes:["cases:review"],
  expiresAt:Math.floor(Date.now()/1000)+600,extra:{subject}}}) as never;
function harness(reason: string|null = null, found = true, records: AtlasClaimSourceHistory[] = []) {
  const store = {recordClaimSource:vi.fn(async ()=>"recorded"), removeClaimSource:vi.fn(async(p:string,key:string,at:string)=>{
      const record=records.find(r=>r.publicationNumber===p&&r.sentenceKey===key&&r.endedAt===null);
      if(record){record.endedAt=at;record.endReason="removed";}
      return record!==undefined||records.length===0;
    }),
    listClaimSources:vi.fn(async()=>records)};
  const finding = personFinding({publicationNumber,claim:sentence,personClaims:{
    state:"read",readingDigest:"a".repeat(64),claimSourceReview:found?[{key:personSentenceKey(sentence),text:sentence,
      reason,label:"person",kind:"other",foldedNames:["velmor example"],evidenceKey:"b".repeat(64)}]:[],
  } as never});
  const load = vi.fn(async(p?:string)=>{
    if(p==="P-972099")return undefined;
    if(records.length===0||p===undefined)return {finding,siblings:[],participation:null};
    const record=records.find(r=>r.publicationNumber===p);
    if(!record)return undefined;
    const synthetic=personFinding({publicationNumber:p,claim:sentence,personClaims:{
      state:"read",readingDigest:"a".repeat(64),claimSourceReview:[{key:record.sentenceKey,text:sentence,
        reason:null,label:record.label,kind:record.claimKind,foldedNames:record.foldedNames,evidenceKey:record.evidenceKey}],
    } as never});
    return {finding:synthetic,siblings:[],participation:null};
  });
  const review = new AtlasReview({
    store:new InMemoryAtlasReviewStore(),reader:new InMemoryAtlasCanonicalStore(),inbox:{} as never,
    version:"test",build:"synthetic",protocols:async()=>[],claimSources:{store,load},
  } as never);
  const handler=createResearchContributionReviewHandler({
    allowedReviewerSubjects:new Set(["synthetic-primary"]),additionalFindingsReviewerSubjects:new Set(["synthetic-delegated"]),
    resourceMetadataUrl:new URL("https://example.test/oauth"),atlas:{enabled:true,review,providers:()=>({} as never)},
  });
  let registered!: (input: Record<string, unknown>, extra?: unknown) => Promise<CallToolResult>;
  registerTools({registerTool(name: string, _config: unknown, execute: typeof registered) {
    if (name === "review_research_contribution") registered = execute;
  }} as unknown as McpServer, {atlasReviewEnabled:true,atlasReview:review,allowedReviewerSubjects:new Set(["synthetic-primary"]),
    additionalFindingsReviewerSubjects:new Set(["synthetic-delegated"]),findingsLibrary:false,mcpSurface:"/mcp/claude"});
  return {store,load,registered,call:async(action:string,claimSource?:unknown,subject="synthetic-primary")=>
    handler({action,...(claimSource===undefined?{}:{claimSource})},auth(subject))};
}
describe("W60 main reviewer runtime actions",()=>{
  it("records, removes and lists only under the primary login",async()=>{
    const h=harness();
    expect((await h.call("record_claim_source",input)).structuredContent).toMatchObject({ok:true});
    expect(h.store.recordClaimSource).toHaveBeenCalledWith(expect.objectContaining({publicationNumber,sentenceKey:personSentenceKey(sentence),
      readingDigest:"a".repeat(64),sources:[{name:source.name,link:source.link}],details:[{place:source.place,words:source.words,part:source.part}]}));
    expect((await h.call("remove_claim_source",{publicationNumber,sentenceKey:personSentenceKey(sentence)})).structuredContent).toMatchObject({ok:true});
    expect((await h.call("list_claim_sources")).structuredContent).toMatchObject({ok:true,claimSources:[]});
    for (const [action,value] of [["record_claim_source",input],["remove_claim_source",{publicationNumber,sentenceKey:personSentenceKey(sentence)}],["list_claim_sources",undefined]] as const) {
      expect((await h.call(action,value,"synthetic-delegated")).structuredContent).toMatchObject({ok:false,error:{code:"owner_reviewer_required"}});
    }
    expect(h.store.recordClaimSource).toHaveBeenCalledTimes(1);
  });
  it.each([
    ["N number",{...input,publicationNumber:"N-12"},"P-number"],
    ["G number",{...input,publicationNumber:"G-972001"},"P-number"],
    ["http",{...input,sources:[{...source,link:"http://example.test"}]},"link"],
    ["YouTube",{...input,sources:[{...source,link:"https://www.youtube.com/watch?v=synthetic"}]},"link"],
    ["guard",{...input,sources:[{...source,link:"https://example.test/ARF-123456"}]},"link"],
    ["exact part",{...input,sources:[{...source,part:"not its words"}]},"part"],
    ["exact sentence",{...input,sentence:sentence.toLowerCase()},"sentence"],
  ])("refuses %s before a write",async(_,value,reason)=>{
    const h=harness(),reply=await h.call("record_claim_source",value);
    expect(reply.structuredContent).toMatchObject({ok:false});
    expect(JSON.stringify(reply.content)).toContain(reason);
    expect(h.store.recordClaimSource).not.toHaveBeenCalled();
  });
  it.each(["reading is not current","own and final verdict must be unverified","source says otherwise","kind not allowed",
    "private individual","no name in reading","removed or disputed","sentence also stands outside the seven main fields"])(
    "refuses %s from the page read",async reason=>{
      const h=harness(reason),reply=await h.call("record_claim_source",input);
      expect(reply.structuredContent).toMatchObject({ok:false});
      expect(JSON.stringify(reply.content)).toContain(reason);
      expect(h.store.recordClaimSource).not.toHaveBeenCalled();
    });
});

describe("bounded claim-source review through the registered tool", () => {
  // All text, identifiers and records are fabricated. Large detail fields include JSON escapes and multi-byte scalars.
  const privateMarker = "invented confirming words ";
  const chunk = privateMarker + 'café 日本語 🌍 "\\ ';
  const long = (max: number) => chunk.repeat(Math.floor(max/chunk.length));
  const date = "2026-12-26T00:00:00.000Z";
  function history(): AtlasClaimSourceHistory[] {
    return Array.from({length:60}, (_,i)=>({
      recordNumber:i+1,publicationNumber:i===59?"P-972099":`P-${972001+i}`,
      sentenceKey:personSentenceKey(long(3800)+"."),label:"person",claimKind:"other",foldedNames:["invented folded name"],
      evidenceKey:"b".repeat(64),sources:Array.from({length:4},(_,j)=>({name:"the paper",
        link:"https://example.test/invented-source/"+j})),recordedAt:date,
      endedAt:i<5?date:null,endReason:i<5?"removed":null,
      details:Array.from({length:4},()=>({place:long(2000),words:long(4000),part:long(3800)}))
    }));
  }
  type Output = z.infer<typeof researchContributionReviewRuntimeOutputSchema>;
  function read(response: CallToolResult, chatGpt:boolean) {
    expect(response.isError).not.toBe(true);
    checkDelivery(response);
    const result = researchContributionReviewRuntimeOutputSchema.parse(withoutGuidanceField(response.structuredContent!));
    if (!chatGpt && response.content.some(block => block.type === "text" && block.text.includes(CLAIM_SOURCE_GUIDANCE))) {
      expect((response.structuredContent?.ai_guidance as string[] ?? []).join(" ")).toContain(CLAIM_SOURCE_GUIDANCE);
    }
    if (chatGpt) expect(Buffer.byteLength(JSON.stringify(response))).toBeLessThanOrEqual(38_976);
    else {
      const views=clientViewBytes(response,"review_research_contribution");
      expect(views.textOnly).toBeLessThanOrEqual(38_976);
      expect(views.structured).toBeLessThanOrEqual(38_976);
      expect(views.whole).toBeLessThanOrEqual(150_000);
    }
    return result;
  }
  function extra(chatGpt:boolean, subject="synthetic-primary") {
    return {...auth(subject) as object,...(chatGpt?{_meta:{"openai/locale":"en"}}:{})};
  }
  it.each([true,false])("lists all 60 short rows and withdraws the last one (ChatGPT=%s)",async chatGpt=>{
    const records=history();
    // Five ended records sort last, with an active but inapplicable record also on the last page.
    const h=harness(null,true,records), identity=extra(chatGpt);
    let request:Record<string,unknown>={action:"list_claim_sources"};
    const seen:NonNullable<Output["claimSources"]> = [];
    let pages=0,view="";
    for (;;) {
      const response=await h.registered(request,identity), result=read(response,chatGpt);
      expect(JSON.stringify(response)).not.toContain(privateMarker);
      expect(JSON.stringify(response)).not.toContain("invented folded name");
      expect(result).not.toHaveProperty("claimSourceDetails");
      const page=result.claimSourcePage!;
      expect(page.total).toBe(60);expect(page.start).toBe(seen.length);
      if(view)expect(page.viewSha256).toBe(view);view=page.viewSha256;
      expect(page.mode).toBe("rows"); expect(page).not.toHaveProperty("publicationNumber"); expect(page.guidance).toContain("Ended rows are history."); expect(page.endExclusive).toBe(page.start+result.claimSources!.length);
      for(const row of result.claimSources!) {
        expect(Object.keys(row).sort()).toEqual(["applies","endedAt","publicationNumber","reason","recordNumber","recordedAt","sentenceKey","sourceNames"].sort());
      }
      seen.push(...result.claimSources!);
      expect(++pages).toBeLessThan(61);
      if(!page.nextCall)break;
      request=page.nextCall;
    }
    expect(pages).toBeGreaterThan(1); expect(seen).toHaveLength(60);
    expect(new Set(seen.map(r=>r.recordNumber)).size).toBe(60);
    expect(seen.map(r=>r.applies?0:r.endedAt===null?1:2)).toEqual(seen.map(r=>r.applies?0:r.endedAt===null?1:2).sort());
    expect(seen[0]!.applies).toBe(true);
    expect(seen.at(-1)!.endedAt).toBe(date);
    const last=seen.slice(-10).find(r=>r.recordNumber===60)!;
    expect(last.endedAt).toBeNull();
    expect((await h.registered({action:"remove_claim_source",later_inputs:{claimSource:{publicationNumber:last.publicationNumber,sentenceKey:last.sentenceKey}}},identity)).structuredContent).toMatchObject({ok:true});
    expect(h.store.removeClaimSource).toHaveBeenCalledWith(last.publicationNumber,last.sentenceKey,expect.any(String));
    expect(records[59]!.endedAt).not.toBeNull();
  });
  it.each([true,false])("filters to one publication and returns every private byte without truncation (ChatGPT=%s)",async chatGpt=>{
    const records=history();
    const h=harness(null,true,records), identity=extra(chatGpt);
    // Large detail even for a single P-number, includes escaped characters.
    const p="P-972099";
    let request:Record<string,unknown>={action:"list_claim_sources",later_inputs:{claimSource:{publicationNumber:p}}};
    let joined="",offset=0,pages=0,view="";
    for (;;) {
      const result=read(await h.registered(request,identity),chatGpt);
      const page=result.claimSourcePage!;
      expect(page.mode).toBe("details");expect(page.publicationNumber).toBe(p);expect(page.total).toBe(1);
      expect(result).not.toHaveProperty("claimSources");
      expect(page.start).toBe(offset);
      if(view)expect(page.viewSha256).toBe(view);view=page.viewSha256;
      expect(page.json).not.toContain("\ufffd");
      joined+=page.json; offset+=Buffer.byteLength(page.json!);
      expect(page.endExclusive).toBe(offset);expect(++pages).toBeLessThan(50);
      if(!page.nextCall){expect(offset).toBe(page.totalUnits);break;}
      request=page.nextCall;
      expect(page.nextCall.later_inputs.claimSource.publicationNumber).toBe(p);
    }
    expect(pages).toBeGreaterThan(1);
    expect(JSON.parse(joined)).toEqual([{...records[59],applies:false,reason:"sentence is not on the page"}]);
  });
  it("rejects a changed view, wrong scope, and unauthorized continuation without writing",async()=>{
    const records=history(), h=harness(null,true,records), identity=extra(true);
    const first=read(await h.registered({action:"list_claim_sources"},identity),true);
    const next=first.claimSourcePage!.nextCall!;
    expect((await h.registered(next,extra(true,"synthetic-delegated"))).structuredContent).toMatchObject({ok:false,error:{code:"owner_reviewer_required"}});
    expect((await h.registered({...next,later_inputs:{claimSource:{...next.later_inputs.claimSource,publicationNumber}}},identity)).structuredContent).toMatchObject({ok:false});
    records[0]!.endedAt=null; records[0]!.endReason=null;
    expect((await h.registered(next,identity)).structuredContent).toMatchObject({ok:false,error:{code:"payload_mismatch"}});
    const restarted=read(await h.registered({action:"list_claim_sources"},identity),true);
    expect(restarted.claimSourcePage!.viewSha256).not.toBe(first.claimSourcePage!.viewSha256);
    expect(h.store.recordClaimSource).not.toHaveBeenCalled();
    expect(h.store.removeClaimSource).not.toHaveBeenCalled();
  });
  it("rejects a private-detail continuation when the detail is purged",async()=>{
    const records=history(),h=harness(null,true,records),identity=extra(false);
    const first=read(await h.registered({action:"list_claim_sources",later_inputs:{claimSource:{publicationNumber:"P-972099"}}},identity),false);
    const next=first.claimSourcePage!.nextCall!;
    expect(next).toBeDefined();
    records[59]!.details=null;
    expect((await h.registered(next,identity)).structuredContent).toMatchObject({ok:false,error:{code:"payload_mismatch"}});
  });
  it("returns small detail directly, also for an empty publication, and rejects list fields on writes",async()=>{
    const one=history()[0]!;
    one.details=[{place:"invented location",words:sentence,part:sentence}];
    one.sources=[{name:"the paper",link:"https://example.test/source"}];
    const h=harness(null,true,[one]), identity=extra(true);
    const response=read(await h.registered({action:"list_claim_sources",later_inputs:{claimSource:{publicationNumber}}},identity),true);
    expect(response.claimSourceDetails).toEqual([{...one,applies:false,reason:"removed"}]);
    expect(response.claimSourcePage).toMatchObject({total:1,mode:"details",publicationNumber});
    const absent=read(await h.registered({action:"list_claim_sources",later_inputs:{claimSource:{publicationNumber:"P-999999"}}},identity),true);
    expect(absent.claimSourceDetails).toEqual([]);
    expect(absent.claimSourcePage).toMatchObject({total:0,publicationNumber:"P-999999"});
    expect((await h.registered({action:"list_claim_sources",later_inputs:{claimSource:input}},identity)).structuredContent).toMatchObject({ok:false});
    expect((await h.registered({action:"record_claim_source",later_inputs:{claimSource:{...input,page:{mode:"rows",viewSha256:"0".repeat(64),offset:1,check:"0".repeat(8)}}}},identity)).structuredContent).toMatchObject({ok:false});
    expect(h.store.recordClaimSource).not.toHaveBeenCalled();
  });
});
