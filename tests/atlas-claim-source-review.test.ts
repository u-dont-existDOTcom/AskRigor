import { describe, expect, it, vi } from "vitest";
import { createResearchContributionReviewHandler } from "../apps/research-mcp/src/research-contribution-review-tool.js";
import { AtlasReview } from "../apps/research-mcp/src/findings/atlas-review.js";
import { InMemoryAtlasCanonicalStore, InMemoryAtlasReviewStore } from "@askrigor/evidence-repository";
import { personFinding } from "./helpers/atlas-person-fixtures.js";
import { personSentenceKey } from "../apps/research-mcp/src/atlas/person-claims.js";

const sentence = "Invented Velmor Example sells its product.";
const publicationNumber = "P-972001";
const source = { name:"the paper",link:"https://example.test/declaration",place:"Declaration",words:sentence,part:sentence };
const input = {publicationNumber,sentence,sources:[source]};
const auth = (subject:string) => ({authInfo:{token:"synthetic",clientId:"synthetic",scopes:["cases:review"],
  expiresAt:Math.floor(Date.now()/1000)+600,extra:{subject}}}) as never;
function harness(reason: string|null = null, found = true) {
  const store = {recordClaimSource:vi.fn(async ()=>"recorded"), removeClaimSource:vi.fn(async()=>true),
    listClaimSources:vi.fn(async()=>[])};
  const finding = personFinding({publicationNumber,claim:sentence,personClaims:{
    state:"read",readingDigest:"a".repeat(64),claimSourceReview:found?[{key:personSentenceKey(sentence),text:sentence,
      reason,label:"person",kind:"other",foldedNames:["velmor example"],evidenceKey:"b".repeat(64)}]:[],
  } as never});
  const load = vi.fn(async()=>({finding,siblings:[],participation:null}));
  const review = new AtlasReview({
    store:new InMemoryAtlasReviewStore(),reader:new InMemoryAtlasCanonicalStore(),inbox:{} as never,
    version:"test",build:"synthetic",protocols:async()=>[],claimSources:{store,load},
  } as never);
  const handler=createResearchContributionReviewHandler({
    allowedReviewerSubjects:new Set(["synthetic-primary"]),additionalFindingsReviewerSubjects:new Set(["synthetic-delegated"]),
    resourceMetadataUrl:new URL("https://example.test/oauth"),atlas:{enabled:true,review,providers:()=>({} as never)},
  });
  return {store,load,call:async(action:string,claimSource?:unknown,subject="synthetic-primary")=>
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
