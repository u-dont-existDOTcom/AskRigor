import { describe,expect,it,vi } from "vitest";
import { checkResearchRequest,researchRequestCandidateSchema,researchRequestDigest,verifyResearchRequestSubmission } from "../apps/research-mcp/src/atlas/research-request-contract.js";
import { discoveryQueryDigest,issueResearchReceipt,plainAnswerAccountBinding,verifyResearchReceipt,researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { finalizeResearch,plainAnswerClaimDigest } from "../apps/research-mcp/src/research-finalization-gate.js";
const now=new Date("2026-12-02T12:00:00Z"),secret="test-secret-research-request-fixtures-only",account="a".repeat(64);
const searches=[{database:"pubmed" as const,query:"visual signal detection masked stimulus",screened:0},{database:"openalex" as const,query:"perceptual awareness covert stimulus",screened:0},{database:"ctgov" as const,query:"masked stimulus awareness",screened:0}];
const quote="I did not locate a study testing the specified comparison in these searches.";
const candidate=researchRequestCandidateSchema.parse({question:"Does attention change awareness of a masked stimulus?",category:"neuroscience",importance:"Separate reporting from perception.",gap:"The exact comparison was not located in the searches.",design:"Compare attention conditions with matched stimuli and blinded assessment.",limitations:"The searches can miss studies.",closest:[],humanTrial:true,absenceQuote:quote,searches,allRelevantScreened:true,citationChainsChecked:true,noDirectMatch:true,noMaterialAccessGap:true,publicOnly:true});
const receipts=searches.map((s,i)=>({kind:"literature_search",claims:{src:s.database,q:discoveryQueryDigest([s.query]),x:"1",ret:"0",n:"0",t:String(now.getTime()-9000+i)},issuedAt:now.toISOString()}));
const evidence={receipts,gapQuotes:[quote],draft:quote,registered:true,rejected:0,nameFormsSearched:1,nameFormQueries:[searches[1]!.query],audited:()=>false,now};
describe("research request publication",()=>{
 it("binds the exact approved public proposal to the checked research and account",()=>{
  const checked=checkResearchRequest(candidate,evidence);
  if(!checked.ok) throw Error(checked.problems.join(";"));
  const finalizationReceipt=issueResearchReceipt("finalization",{status:"ready_with_limits",rqa:plainAnswerAccountBinding(secret,account),rqd:researchRequestDigest(checked.proposal)},{secret,now:()=>now});
  const input={proposal:checked.proposal,finalizationReceipt,confirmed:true as const};
  expect(verifyResearchRequestSubmission(input,secret,account,now)).toBe(true);
  expect(verifyResearchRequestSubmission(input,secret,"b".repeat(64),now)).toBe(false);
  expect(verifyResearchRequestSubmission({...input,proposal:{...input.proposal,design:"Different design"}},secret,account,now)).toBe(false);
  expect(verifyResearchRequestSubmission(input,secret,account,new Date(now.getTime()+25*3600000))).toBe(false);
  expect(verifyResearchRequestSubmission({...input,confirmed:false as never},secret,account,now)).toBe(false);

 });
 it("refuses missing, partial, mismatched, unregistered and privacy-unsafe research",()=>{
  expect(checkResearchRequest(candidate,{...evidence,receipts:receipts.slice(0,1)}).ok).toBe(false);
  expect(checkResearchRequest(candidate,{...evidence,receipts:receipts.map(r=>({...r,claims:{...r.claims,x:"0"}}))}).ok).toBe(false);
  expect(checkResearchRequest(candidate,{...evidence,gapQuotes:[]}).ok).toBe(false);
  expect(checkResearchRequest(candidate,{...evidence,registered:false}).ok).toBe(false);
  expect(checkResearchRequest({...candidate,importance:"Contact me at fake@example.test"},evidence).ok).toBe(false);
  expect(checkResearchRequest({...candidate,closest:[{id:"PMID:123456",difference:"Not audited"}]},evidence).ok).toBe(false);
  expect(checkResearchRequest(candidate,{...evidence,nameFormQueries:["wrong"]}).ok).toBe(false);
 });
 it("issues the offer through the actual finalization gate",()=>{
  const target="Masked stimulus awareness and attention",binding=plainAnswerAccountBinding(secret,account),claim="The exact comparison may not have been studied.";
  const sign=(kind:Parameters<typeof issueResearchReceipt>[0],claims:Parameters<typeof issueResearchReceipt>[1])=>issueResearchReceipt(kind,claims,{secret,now:()=>now});
  const plain=sign("plain_answer",{acct:binding,target:researchTargetDigest(target),claims:[plainAnswerClaimDigest(claim)],t:now.getTime()-10000});
  const input={research_depth:"deep",community_evidence:"not_relevant",not_relevant_basis:"no_real_world_outcome",not_relevant_reason:"This is a research method question.",question_about:"other",treatment_choice:"not_compared",research_target:target,key_sources:[],receipts:[plain,...receipts.map(r=>sign("literature_search",r.claims))],answer_draft:"Masked stimulus awareness is an unanswered methods question. "+quote,absence_claims:[{quote,state:"support_not_located"}],key_name:"Masked stimulus awareness",name_forms:[{form:"perceptual awareness",query:searches[1]!.query}],search_coverage:["citation_chains","grey_literature"],plain_answer_comparison:[{claim,outcome:"not_checked"}],later_inputs:{}};
  const options={secret,now:()=>now,plainAnswer:{note:false,account:binding},researchRequest:candidate};
  const result=finalizeResearch(input,options);
  expect(result.status).toMatch(/^ready/);
  expect(result.research_request_offer).toBeDefined();
  const receipt=verifyResearchReceipt(result.finalization_receipt!,{secret,now:()=>now});
  expect(receipt.ok&&receipt.claims.rqd).toBe(researchRequestDigest(result.research_request_offer!.proposal));
  expect(finalizeResearch({...input,later_inputs:{}},{...options,researchRequest:undefined}).research_request_offer).toBeUndefined();
  expect(finalizeResearch(input,{...options,researchRequest:undefined}).research_request_offer).toBeUndefined();
 });
});


import { reserveResearchRequestOffer, submitResearchRequest, type AtlasResearchRequestDoor } from "../apps/research-mcp/src/atlas/research-request-door.js";
import { splitResearchRequest } from "../apps/research-mcp/src/atlas/research-request-contract.js";
it("only extracts the later declaration on the enabled path, reserves a single offer, and never sends it automatically", async () => {
  const raw={answer_draft:quote,later_inputs:{researchRequest:candidate,other:"original"}};
  expect(splitResearchRequest(raw)).toEqual({ordinary:{answer_draft:quote,later_inputs:{other:"original"}},candidate});
  expect(splitResearchRequest({...raw,researchRequest:candidate}).ordinary).toEqual({...raw,researchRequest:candidate});
  const checked=checkResearchRequest(candidate,evidence);
  if(!checked.ok) throw Error("fixture must qualify");
  const write=vi.fn().mockResolvedValueOnce({ok:true}).mockResolvedValueOnce({ok:false});
  const door:AtlasResearchRequestDoor={enabled:true,secret,publicOrigin:"https://example.test",participantKeyFor:()=>account,store:{read:vi.fn(),write}};
  expect(await reserveResearchRequestOffer({...door,enabled:false},"subject",checked.proposal)).toBe(false);
  expect(write).not.toHaveBeenCalled();
  expect(await reserveResearchRequestOffer(door,"subject",checked.proposal)).toBe(true);
  expect(await reserveResearchRequestOffer(door,"subject",checked.proposal)).toBe(false);
  expect(write.mock.calls.every(call=>call[1]==="offer")).toBe(true);
  const finalizationReceipt=issueResearchReceipt("finalization",{status:"ready",rqa:plainAnswerAccountBinding(secret,account),rqd:researchRequestDigest(checked.proposal)},{secret,now:()=>now});
  const input={proposal:checked.proposal,finalizationReceipt,confirmed:true as const};
  write.mockClear();
  expect(await submitResearchRequest(door,"subject",account,{...input,confirmed:false as never},now)).toEqual({ok:false});
  expect(await submitResearchRequest(door,"subject",account,{...input,proposal:{...input.proposal,design:"Altered"}},now)).toEqual({ok:false});
  expect(await submitResearchRequest({...door,enabled:false},"subject",account,input,now)).toEqual({ok:false});
  expect(write).not.toHaveBeenCalled();
  write.mockResolvedValueOnce({ok:true,id:"RR-1001"});
  expect(await submitResearchRequest(door,"subject",account,input,now)).toMatchObject({ok:true,id:"RR-1001"});
});
