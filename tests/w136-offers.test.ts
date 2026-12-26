import { expect,it } from "vitest";
import { checkResearchRequest,researchRequestCandidateSchema,researchRequestDigest,verifyResearchRequestSubmission } from "../apps/research-mcp/src/atlas/research-request-contract.js";
import { discoveryQueryDigest,issueResearchReceipt,plainAnswerAccountBinding,verifyResearchReceipt,researchTargetDigest } from "../apps/research-mcp/src/research-receipts.js";
import { answerPreferencesText } from "../apps/research-mcp/src/account-preferences.js";
import { DEFAULT_ANSWER_PREFERENCES } from "@askrigor/evidence-repository";
import { findingsSaveOffer } from "../apps/research-mcp/src/findings/card.js";
import { finalizeResearch,plainAnswerClaimDigest } from "../apps/research-mcp/src/research-finalization-gate.js";
const now=new Date("2026-12-02T12:00:00Z"),secret="test-secret-research-request-fixtures-only",account="a".repeat(64);
const searches=[{database:"pubmed" as const,query:"visual signal detection masked stimulus",screened:0},{database:"openalex" as const,query:"perceptual awareness covert stimulus",screened:0},{database:"ctgov" as const,query:"masked stimulus awareness",screened:0}];
const quote="I did not locate a study testing the specified comparison in these searches.";
const candidate=researchRequestCandidateSchema.parse({question:"Does attention change awareness of a masked stimulus?",category:"neuroscience",importance:"Separate reporting from perception.",gap:"The exact comparison was not located in the searches.",design:"Compare attention conditions with matched stimuli and blinded assessment.",limitations:"The searches can miss studies.",closest:[],humanTrial:true,absenceQuote:quote,searches,allRelevantScreened:true,citationChainsChecked:true,noDirectMatch:true,noMaterialAccessGap:true,publicOnly:true});
const receipts=searches.map((s,i)=>({kind:"literature_search",claims:{src:s.database,q:discoveryQueryDigest([s.query]),x:"1",ret:"0",n:"0",t:String(now.getTime()-9000+i)},issuedAt:now.toISOString()}));
const evidence={receipts,gapQuotes:[quote],draft:quote,registered:true,rejected:0,nameFormsSearched:1,nameFormQueries:[searches[1]!.query],audited:()=>false,now};
function gateFixture(){
  const target="Masked stimulus awareness and attention",binding=plainAnswerAccountBinding(secret,account),claim="The exact comparison may not have been studied.";
  const sign=(kind:Parameters<typeof issueResearchReceipt>[0],claims:Parameters<typeof issueResearchReceipt>[1])=>issueResearchReceipt(kind,claims,{secret,now:()=>now});
  const plain=sign("plain_answer",{acct:binding,target:researchTargetDigest(target),claims:[plainAnswerClaimDigest(claim)],t:now.getTime()-10000});
  const input={research_depth:"deep",community_evidence:"not_relevant",not_relevant_basis:"no_real_world_outcome",not_relevant_reason:"This is a research method question.",question_about:"other",treatment_choice:"not_compared",research_target:target,key_sources:[],receipts:[plain,...receipts.map(r=>sign("literature_search",r.claims))],answer_draft:"Masked stimulus awareness is an unanswered methods question. "+quote,absence_claims:[{quote,state:"support_not_located"}],key_name:"Masked stimulus awareness",name_forms:[{form:"perceptual awareness",query:searches[1]!.query}],search_coverage:["citation_chains","grey_literature"],plain_answer_comparison:[{claim,outcome:"not_checked"}],later_inputs:{}};
  const options={secret,now:()=>now,plainAnswer:{note:false,account:binding},researchRequest:candidate};
  return {input,options};
}

it.skipIf(!process.env.W136_PROBE_OUTPUT)("W136 inspect simultaneous closing-offer candidates, including pre-triage",()=>{
  const {input,options}=gateFixture();
  const baseline=finalizeResearch(input,options);
  expect(baseline.status).toMatch(/^ready/);
  expect(baseline.research_request_offer).toBeDefined();
  const correction={retracted:"The earlier assertion was wrong.",change:"The assertion is corrected.",by_user:true,
    report:"The assertion is corrected.",preventing_rule:"no_rule",missing_rule:"Check source identity."};
  const both=finalizeResearch({...input,answer_draft:input.answer_draft+" "+correction.change,corrections:[correction]},options);
  const emergency=finalizeResearch({...input,not_relevant_basis:"emergency_before_triage",not_relevant_reason:"Synthetic pre-triage warning only.",
    answer_draft:"Urgent warning. "+input.answer_draft},options);
  const describeResult=(r:ReturnType<typeof finalizeResearch>)=>({status:r.status,proposal:!!r.research_request_offer,
    correction:r.caveats?.some(c=>c.includes("bug report about this correction")),next_steps:r.next_steps,
    proposalProblems:r.research_request_problems,offerInstructions:r.research_request_offer?.instructions});
  console.log("W136_OFFERS "+JSON.stringify({baseline:describeResult(baseline),both:describeResult(both),emergency:describeResult(emergency)}));
});
