import { mkdirSync,writeFileSync,cpSync } from "node:fs";
import { join } from "node:path";
import { RESEARCH_USE_NOTICE_VERSION } from "@askrigor/evidence-repository";
import { noticePage } from "../apps/research-mcp/src/account-terms/pages.js";
import { noticeStepPage } from "../apps/research-mcp/src/gemini-sign-in/pages.js";
import { ATLAS_CSS,atlasResearchRequests,renderAtlasAccount,renderAtlasTooManyRequests,atlasStylesheetPath } from "../apps/research-mcp/src/atlas/pages.js";
import { renderPreferences } from "../apps/research-mcp/src/atlas/account-preferences.js";
import { privacySection } from "../apps/research-mcp/src/atlas/research-privacy-pages.js";
import { recordDeletion,recordSection } from "../apps/research-mcp/src/atlas/research-record-pages.js";
import type { ResearchRecordGroup } from "@askrigor/evidence-repository";
import { requestLimitMessage } from "../apps/research-mcp/src/account-request-limit.js";
const output=process.argv[2]!;
mkdirSync(output,{recursive:true});
mkdirSync(join(output,"atlas"),{recursive:true});
writeFileSync(join(output,"atlas","atlas.css"),ATLAS_CSS);
const write=(name:string,html:string)=>writeFileSync(join(output,name+".html"),html);
const noticeVersion=RESEARCH_USE_NOTICE_VERSION;
for(const learningAvailable of [false,true]){
  const suffix=learningAvailable?"with-learning":"without-learning";
  write("auth0-"+suffix,noticePage({token:"synthetic.token.fixture",state:"hKFo2SBzeW50aGMtZmFrZQ",noticeVersion,learningAvailable}));
  write("gemini-"+suffix,noticeStepPage({uid:"synthetic",formToken:"synthetic",noticeVersion,learningAvailable}));
}
const token=(purpose:string)=>"synthetic-"+purpose;
const groups:ResearchRecordGroup[]=[{id:"a".repeat(64),day:"2026-12-26",app:"chatgpt",question:"How do garden plants respond to shade?",stepCount:3,finalized:true,findingsSaved:false}];
for(const enabled of [false,true]){
  const view={
    reader:{signInHref:"/atlas/auth/login",viewer:{displayName:"Synthetic reader"}},
    tokens:{name:"synthetic",signOut:"synthetic",signOutEverywhere:"synthetic",forget:"synthetic"},
    researchRequests:enabled,
    ...(enabled?{
      preferences:renderPreferences({enabled:true,saved:null,minutes:15,confirmClear:false,tokens:{save:"synthetic",clear:"synthetic",time:"synthetic"}}),
      researchPrivacy:privacySection("personalized",token,"off","available","1"),
      conversationLearning:{enabled:false,csrf:"synthetic",revision:"1"},
      learningNotice:true
    }:{}),
    failedSearches:{enabled:false,csrf:"synthetic"},fullCallLog:{enabled:false,csrf:"synthetic"},
    researchRecord:recordSection(true,groups,[],{isDevAccount:true,geminiOffersNotes:false,learningNotice:enabled},token,recordDeletion(groups,"all"),false)
  };
  write("account-"+(enabled?"with-choices":"default"),atlasResearchRequests.run(enabled,()=>renderAtlasAccount(view)));
}

cpSync("site/assets", join(output,"assets"), {recursive:true});
cpSync("site/add/index.html", join(output,"add.html"));
writeFileSync(join(output, atlasStylesheetPath(false).replace(/^\//u,"")), ATLAS_CSS);
write("refusal", renderAtlasTooManyRequests(undefined,requestLimitMessage({reason:"concurrency",retryAfterSeconds:2},"account",true)));
