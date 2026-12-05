import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { checkResearchRequest,researchRequestCandidateSchema,researchRequestDigest,verifyResearchRequestSubmission } from "../apps/research-mcp/src/atlas/research-request-contract.js";
import { discoveryQueryDigest,issueResearchReceipt,plainAnswerAccountBinding,verifyResearchReceipt,researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { finalizeResearch,plainAnswerClaimDigest } from "../apps/research-mcp/src/research-finalization-gate.js";
import { renderResearchRequestDetail,renderResearchRequestDirectory } from "../apps/research-mcp/src/atlas/research-requests-page.js";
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
  const row={id:"RR-1001",proposal:checked.proposal,createdAt:now.toISOString(),votes:2,voted:false,owned:true,progress:{inProgress:1,completed:1,paused:0},ownProgress:null,updates:[{id:"5",stage:"in_progress" as const,body:"A registered project is collecting data.",reference:"NCT01234567",updatedAt:now.toISOString(),owned:false,flags:0}],comments:[{id:"1",body:"Try a <b>better</b> comparison.",createdAt:now.toISOString(),owned:true,flags:1}]};
  const detail=renderResearchRequestDetail(row,0,undefined,"synthetic-token",true);
  expect(detail).toContain("Search coverage checked");
  expect(detail).toContain("2 priority votes");
  expect(detail).toContain("1 underway · 1 completed");
  expect(detail).toContain("Being researched — reported");
  expect(detail).toContain("https://clinicaltrials.gov/study/NCT01234567");
  expect(detail).toContain("Not independently checked");
  expect(detail).toContain("Report your research on this question");
  expect(detail).toContain("Flag research update");
  expect(detail).toContain("Moderator: remove research update");
  expect(renderResearchRequestDetail(row,0)).not.toContain("Save public research update");
  const directory=renderResearchRequestDirectory([row],"neuroscience",false,0);
  const researchCommunityLede="AskRigor doesn't fund or carry out this research: these are ideas for the research community to take up, with no guarantee that anyone will.</p>";
  expect(directory).toContain(researchCommunityLede);
  expect(detail).toContain(researchCommunityLede);
  expect(directory).toContain("1 underway · 1 completed");
  expect(detail).toContain("&lt;b&gt;better&lt;/b&gt;");
  expect(detail).not.toContain("mailto:");
  expect(detail).toContain("Delete my comment");
  expect(renderResearchRequestDirectory([row],"neuroscience",false,0)).toContain("Most priority votes");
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
  const input={research_depth:"deep",community_evidence:"not_relevant",not_relevant_basis:"no_real_world_outcome",not_relevant_reason:"This is a research method question.",question_about:"other",treatment_choice:"not_compared",research_target:target,key_sources:[],receipts:[plain,...receipts.map(r=>sign("literature_search",r.claims))],answer_draft:"Masked stimulus awareness is an unanswered methods question. "+quote,absence_claims:[{quote,state:"support_not_located"}],key_name:"Masked stimulus awareness",name_forms:[{form:"perceptual awareness",query:searches[1]!.query}],search_coverage:["citation_chains","grey_literature"],plain_answer_comparison:[{claim,outcome:"not_checked"}],later_inputs:{researchRequest:candidate}};
  const options={secret,now:()=>now,plainAnswer:{note:false,account:binding},researchRequests:true};
  const result=finalizeResearch(input,options);
  expect(result.status).toMatch(/^ready/);
  expect(result.research_request_offer).toBeDefined();
  const receipt=verifyResearchReceipt(result.finalization_receipt!,{secret,now:()=>now});
  expect(receipt.ok&&receipt.claims.rqd).toBe(researchRequestDigest(result.research_request_offer!.proposal));
  expect(finalizeResearch({...input,later_inputs:{}},options).research_request_offer).toBeUndefined();
  expect(finalizeResearch(input,{...options,researchRequests:false}).research_request_offer).toBeUndefined();
 });
});

import { afterEach, vi } from "vitest";
import type { AtlasResearchRequestStore, AtlasResearchRequestModeration, AtlasResearchRequestView } from "@askrigor/evidence-repository";
import { fixture, closeAtlasServers, tokenFor, OWNER } from "./helpers/atlas-participation-fixture.js";
afterEach(closeAtlasServers);
describe("research progress HTTP boundary",()=>{
 it("requires sign-in, correct origin, CSRF and public consent, normalizes a reference, and restricts moderator actions",async()=>{
  const row:AtlasResearchRequestView={id:"RR-1001",proposal:{legacy:true,question:"Synthetic research question",category:"methods",importance:"Test importance",gap:"Test gap",design:"Test design",limitations:"Test limits"},createdAt:now.toISOString(),votes:0,voted:false,owned:false,progress:{inProgress:0,completed:0,paused:0},ownProgress:null,updates:[],comments:[]};
  const store:AtlasResearchRequestStore={read:vi.fn(async()=>[row]),write:vi.fn(async()=>({ok:true}))};
  const moderation:AtlasResearchRequestModeration={moderate:vi.fn(async()=>true),moderateProgress:vi.fn(async()=>true)};
  const f=await fixture({requestPages:{researchRequests:true,requestsPlugin:true,requestStore:store,requestModeration:moderation}});
  const path="/atlas/research-requests/RR-1001",action=path+"/action";
  const guest=await f.get(path);
  expect(guest.response.status).toBe(200);
  expect(guest.body).not.toContain("Save public research update");
  expect((await f.post(action,{action:"progress",stage:"in_progress",body:"Working on it",confirm:"yes"})).status).toBe(403);
  const cookie=await f.signIn();
  const page=await f.get(path,cookie);
  expect(page.response.status).toBe(200);
  expect(page.body).toContain("Save public research update");
  const csrf=tokenFor(page.body,action),fields={action:"progress",stage:"in_progress",body:"Collecting data.",reference:"https://doi.org/10.1234/fixture-study",confirm:"yes",csrf};
  expect((await f.post(action,{...fields,confirm:"no"},{cookie})).status).toBe(422);
  expect((await f.post(action,{...fields,reference:"https://example.test/unsafe"},{cookie})).status).toBe(422);
  expect((await f.post(action,{...fields,csrf:"bad"},{cookie})).status).toBe(403);
  expect((await f.post(action,fields,{cookie,origin:"https://other.example"})).status).toBe(403);
  expect(store.write).not.toHaveBeenCalled();
  expect((await f.post(action,fields,{cookie})).status).toBe(303);
  expect(store.write).toHaveBeenCalledWith(expect.stringMatching(/^[0-9a-f]{64}$/),"progress","RR-1001",{stage:"in_progress",body:"Collecting data.",reference:"10.1234/fixture-study"});
  expect((await f.post(action,{action:"moderate_progress",progress:"42",csrf},{cookie})).status).toBe(403);
  expect(moderation.moderateProgress).not.toHaveBeenCalled();
  const ownerCookie=await f.signIn(OWNER);
  const ownerPage=await f.get(path,ownerCookie);
  const ownerCsrf=tokenFor(ownerPage.body,action);
  expect((await f.post(action,{action:"moderate_progress",progress:"42",csrf:ownerCsrf},{cookie:ownerCookie})).status).toBe(303);
  expect(moderation.moderateProgress).toHaveBeenCalledWith("RR-1001","42");
 });
});

it("renders the seeded RR-0001 design and safety paragraph", () => {
  const migration = readFileSync(
    new URL("../packages/evidence-repository/migrations/0049_atlas_research_requests.sql", import.meta.url),
    "utf8",
  );
  const seed = migration.match(/\$rr\$([\s\S]*?)\$rr\$/u)?.[1];
  expect(seed).toBeDefined();
  const row: AtlasResearchRequestView = {
    id: "RR-0001",
    proposal: JSON.parse(seed!),
    createdAt: now.toISOString(),
    votes: 0,
    voted: false,
    owned: false,
    progress: { inProgress: 0, completed: 0, paused: 0 },
    ownProgress: null,
    updates: [],
    comments: [],
  };
  const detail = renderResearchRequestDetail(row, 0);
  expect(detail).toContain("Being odorless does not establish that a substance is airborne or safe to inhale.");
  expect(detail).toContain("<p>This is a research design sketch, not an exposure protocol or an invitation to self-experiment. No particular compound, effect or safety claim is assumed to have been established. A qualified team would need to assess feasibility, safety, ethics and statistical power before testing.</p>");
  expect(detail).not.toContain("An independent team must assess");
  expect(detail).not.toContain("mailto:");
});

it("allows only the owner to moderate proposals, comments and updates in read-only mode", async () => {
  const row: AtlasResearchRequestView = {
    id: "RR-1001",
    proposal: { legacy: true, question: "Synthetic research question", category: "methods", importance: "Test importance", gap: "Test gap", design: "Test design", limitations: "Test limits" },
    createdAt: now.toISOString(),
    votes: 1,
    voted: true,
    owned: false,
    progress: { inProgress: 1, completed: 0, paused: 0 },
    ownProgress: null,
    updates: [{ id: "6", stage: "in_progress", body: "Collecting data.", reference: null, updatedAt: now.toISOString(), owned: false, flags: 0 }],
    comments: [{ id: "7", body: "Consider an extra comparison.", createdAt: now.toISOString(), owned: false, flags: 0 }],
  };
  const store: AtlasResearchRequestStore = { read: vi.fn(async () => [row]), write: vi.fn(async () => ({ ok: true })) };
  const moderation: AtlasResearchRequestModeration = {
    moderate: vi.fn(async () => true),
    moderateProgress: vi.fn(async () => true),
  };
  const f = await fixture({
    requestPages: {
      researchRequests: true,
      requestsPlugin: true,
      requestsReadOnly: true,
      requestStore: store,
      requestModeration: moderation,
    },
  });
  const path = "/atlas/research-requests/RR-1001";
  const action = path + "/action";
  const ownerCookie = await f.signIn(OWNER);
  const ownerPage = await f.get(path, ownerCookie);
  expect(ownerPage.response.status).toBe(200);
  for (const target of ["proposal", "comment", "research update"]) {
    expect(ownerPage.body).toContain("Moderator: remove " + target);
  }
  expect(ownerPage.body).not.toContain("Post public comment");
  expect(ownerPage.body).not.toContain("Save public research update");

  const readerCookie = await f.signIn();
  const readerPage = await f.get(path, readerCookie);
  expect(readerPage.body).not.toContain("Moderator: remove");
  const csrf = tokenFor(ownerPage.body, action);
  const readerCsrf = tokenFor(readerPage.body, action);
  expect((await f.post(action, { action: "moderate", comment: "7", csrf: readerCsrf }, { cookie: readerCookie })).status).toBe(403);
  expect((await f.post(action, { action: "moderate_progress", progress: "6", csrf: readerCsrf }, { cookie: readerCookie })).status).toBe(403);
  expect(moderation.moderate).not.toHaveBeenCalled();
  expect(moderation.moderateProgress).not.toHaveBeenCalled();

  expect((await f.post(action, { action: "moderate", comment: "7", csrf }, { cookie: ownerCookie })).status).toBe(303);
  expect(moderation.moderate).toHaveBeenCalledWith(row.id, "7");
  expect((await f.post(action, { action: "moderate_progress", progress: "6", csrf }, { cookie: ownerCookie })).status).toBe(303);
  expect(moderation.moderateProgress).toHaveBeenCalledWith(row.id, "6");
  expect((await f.post(action, { action: "moderate", csrf }, { cookie: ownerCookie })).status).toBe(303);
  expect(moderation.moderate).toHaveBeenCalledWith(row.id, null);
  expect(store.write).not.toHaveBeenCalled();
});

it("allows the reporter to remove their status during a publication pause",async()=>{
 const own={id:"6",stage:"completed" as const,body:"The study finished.",reference:null,updatedAt:now.toISOString(),owned:true,flags:0};
 const row:AtlasResearchRequestView={id:"RR-1001",proposal:{legacy:true,question:"Synthetic research question",category:"methods",importance:"Test importance",gap:"Test gap",design:"Test design",limitations:"Test limits"},createdAt:now.toISOString(),votes:0,voted:false,owned:false,progress:{inProgress:0,completed:1,paused:0},ownProgress:own,updates:[own],comments:[]};
 const store:AtlasResearchRequestStore={read:vi.fn(async()=>[row]),write:vi.fn(async()=>({ok:true}))};
 const f=await fixture({requestPages:{researchRequests:true,requestsPlugin:true,requestsReadOnly:true,requestStore:store}});
 const path="/atlas/research-requests/RR-1001",action=path+"/action",cookie=await f.signIn();
 const page=await f.get(path,cookie);
 expect(page.response.status).toBe(200);
 expect(page.body).not.toContain("Save public research update");
 expect(page.body).toContain("Remove my research update");
 const csrf=tokenFor(page.body,action);
 expect((await f.post(action,{action:"progress",stage:"paused",body:"Paused.",confirm:"yes",csrf},{cookie})).status).toBe(503);
 expect(store.write).not.toHaveBeenCalled();
 expect((await f.post(action,{action:"delete_progress",csrf},{cookie})).status).toBe(303);
 expect(store.write).toHaveBeenCalledWith(expect.any(String),"delete_progress","RR-1001");
});


import { submitResearchRequest } from "../apps/research-mcp/src/atlas/research-request-door.js";
it("consumes an authenticated publication receipt once even if its presentation changes", async()=>{
 const checked=checkResearchRequest(candidate,evidence);
 if(!checked.ok) throw Error(checked.problems.join(";"));
 const receipt=issueResearchReceipt("finalization",{status:"ready_with_limits",rqa:plainAnswerAccountBinding(secret,account),rqd:researchRequestDigest(checked.proposal)},{secret,now:()=>now});
 const seen=new Set<string>();
 const store:AtlasResearchRequestStore={read:vi.fn(async()=>[]),write:vi.fn(async(_actor,operation,_target,value)=>{
  if(operation!=="submit"||typeof value?.receipt!=="string"||seen.has(value.receipt))return {ok:false};
  seen.add(value.receipt);return {ok:true,id:"RR-1001"};
 })};
 const door={enabled:true,secret,store,participantKeyFor:()=>account,publicOrigin:"https://example.test"};
 const input={proposal:checked.proposal,finalizationReceipt:receipt,confirmed:true as const};
 expect(await submitResearchRequest(door,"fixture",account,input,now)).toEqual({ok:true,id:"RR-1001"});
 // The store models the spent digest remaining after withdrawal.
 expect(await submitResearchRequest(door,"fixture",account,{...input,finalizationReceipt:" "+receipt+" "},now)).toEqual({ok:false});
 expect(await submitResearchRequest(door,"fixture",account,{...input,finalizationReceipt:receipt+"=="},now)).toEqual({ok:false});
 expect(seen.size).toBe(1);
});

it("forgets research request data even while the directory is switched off",async()=>{
 const store:AtlasResearchRequestStore={read:vi.fn(async()=>[]),write:vi.fn(async()=>({ok:true}))};
 const f=await fixture({requestPages:{researchRequests:false,requestsPlugin:false,requestStore:store}});
 const cookie=await f.signIn();
 const account=await f.get("/atlas/account",cookie);
 expect(account.response.status).toBe(200);
 const path="/atlas/account/delete";
 const csrf=tokenFor(account.body,path);
 expect((await f.post(path,{csrf,confirm:"yes"},{cookie})).status).toBe(303);
 expect(store.write).toHaveBeenCalledWith(expect.any(String),"forget",null);
 expect((await f.get("/atlas/research-requests",cookie)).response.status).toBe(404);
});
