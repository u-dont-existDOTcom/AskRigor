// W150: the previous join's direct provider-free replay against the exact #855 head.
// The normal hosted workflow already fetches that head. No checkout or service is required.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { expect, it, vi } from "vitest";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryAtlasPageSource, InMemoryAtlasPublicationStore, InMemoryResearchContributorAccessStore,
  ResearchContributorAccessService, RESEARCH_USE_NOTICE_VERSION } from "@askrigor/evidence-repository";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";

const BASE = "31b9ccfb64c6a3f13167b400be4c2025a22d1cab";
const agreement = {noticeVersion:RESEARCH_USE_NOTICE_VERSION,eligibleDeidentifiedResearchContributionRequired:true,
  prohibitedPrivateAndRawContentExcluded:true,proposalReviewAndNoAuthorityAcknowledged:true,paidPrivateAlternativeAcknowledged:true} as const;
const current = new Date("2026-12-26T09:30:00Z");
const bytes = (x:unknown) => Buffer.byteLength(JSON.stringify(x));
type Handler = (input:unknown,extra:unknown)=>Promise<CallToolResult>;

it.runIf(process.env.ASKRIGOR_EXPLORER_BASE === BASE)("W150 exact #855 provider-free direct results with new switches off",async()=>{
  const dir = mkdtempSync(resolve(".w150-off-"));
  vi.useFakeTimers({toFake:["Date"]}); vi.setSystemTime(current);
  const provider=vi.fn(async()=>{throw Error("No external request in W150 replay");});
  vi.stubGlobal("fetch",provider);
  vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES","off");
  vi.stubEnv("ASKRIGOR_MATERIAL_VISUAL_EVIDENCE","off");
  vi.stubEnv("ASKRIGOR_ATLAS_READER_PAGES","off");
  vi.stubEnv("ASKRIGOR_RESEARCH_PLANNER","off");
  vi.stubEnv("ASKRIGOR_OWN_AI_PLANNER","off");
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET","");
  const run=async(register:typeof registerTools)=>{
    const store=new InMemoryResearchContributorAccessStore();
    const service=new ResearchContributorAccessService({store,identitySecret:new Uint8Array(32).fill(41),now:()=>current.toISOString()});
    const subjects={free:"auth0|w150-free",paid:"auth0|w150-paid",dev:"auth0|w150-dev"};
    const dev=service.accountKeyForSubject(subjects.dev);
    await service.acceptFreeContributor(subjects.free,agreement);
    await service.acceptFreeContributor(subjects.dev,agreement);
    store.grantPrivateEntitlement({entitlementId:"88888888-8888-4888-a888-888888888888",accountKey:service.accountKeyForSubject(subjects.paid),
      status:"ACTIVE",source:"OWNER_GRANTED",externalReferenceSha256:null,grantedAt:"2026-12-25T00:00:00Z",expiresAt:null,revokedAt:null});
    await service.activatePaidPrivate(subjects.paid);
    await service.setResearchPrivacy(dev,"balanced");
    await service.setConversationLearning(dev,true);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS",dev);
    const writes=vi.fn(async()=>({ok:true}));
    const handlers=new Map<string,Handler>();
    register({registerTool:(name:string,_config:unknown,handler:Handler)=>handlers.set(name,handler)} as unknown as McpServer,{
      researchContributorAccessService:service,researchAccessRequired:true,mcpSurface:"/mcp",findingsLibrary:false,
      runningVersions:{hrp:"fixture-hrp",universal:"fixture-universal",build:"fixture-build"},
      atlasLookupSource:new InMemoryAtlasPageSource({publications:new InMemoryAtlasPublicationStore()}),
      secondReader:{enabled:false,readAnswer:async()=>({status:"skipped",reason:"fixture"})},
      meaningJudge:{enabled:false,judge:async()=>{throw Error("no provider");}},
      atlasResearchRequests:{enabled:false,store:{read:vi.fn(async()=>[]),write:writes},
        participantKeyFor:(subject:string)=>service.accountKeyForSubject(subject),publicOrigin:"https://example.test"}
    } as Parameters<typeof registerTools>[1]);
    const call=(subject:string,name:string,input:unknown)=>handlers.get(name)!(input,{_meta:{"openai/locale":"en"},
      authInfo:{token:"fixture",clientId:"synthetic",scopes:["research:use"],expiresAt:Math.floor(current.getTime()/1000)+3600,extra:{subject}}});
    const out:Record<string,CallToolResult>={};
    for(const [label,subject] of Object.entries(subjects)){
      const reply=await call(subject,"manage_research_access",{action:"inspect"});
      expect(reply.structuredContent?.ok).toBe(true);
      out["inspect:"+label]=reply;
    }
    for(const protocol of ["hrp","universal"]){
      for(const [name,input] of [
        ["get_protocol_manifest",{protocol}],["verify_protocol_integrity",{protocol}],
        ...["index","core","rules","select","not-a-real-section"].map(section=>["load_protocol",{protocol,section}]),
        ["load_protocol",{protocol,page:1}],["load_protocol",{protocol,page:0}]
      ] as [string,unknown][]) out[name+":"+JSON.stringify(input)]=await call(subjects.free,name,input);
    }
    for(const args of [{answer_draft:"A synthetic garden answer.",research_target:"Synthetic garden",receipts:[],key_sources:[]},
      {answer_draft:null,research_target:"Synthetic garden",receipts:[],key_sources:[]}])
      out["finalize:"+JSON.stringify(args)]=await call(subjects.free,"finalize_research",args);
    for(const [name,input] of [
      ["get_research_frontier",{topic_key:"synthetic-garden",include_history:false}],
      ["search_research_frontiers",{query:"Synthetic garden",research_target:"Synthetic garden",limit:10}],
      ["search_research_frontiers",{topic_key:"synthetic-garden",limit:10}]
    ] as [string,unknown][]) out[name+":"+JSON.stringify(input)]=await call(subjects.free,name,input);
    const fresh="auth0|w150-fresh";
    for(const [label,subject,input] of [
      ["unenrolled",fresh,{action:"inspect"}],["denied-paid",fresh,{action:"activate_paid_private"}],
      ["accept",fresh,{action:"accept_free_contributor",agreement}],["plain-note",fresh,{action:"set_plain_answer_note",plainAnswerNote:false}],
      ["detailed-lessons",fresh,{action:"set_detailed_lesson_reports",detailedLessonReports:true}],
      ["checkback",fresh,{action:"set_research_steering",later_inputs:{researchSteering:{checkBackMinutes:10}}}],
      ["call-record",fresh,{action:"list_calls"}],["missing-owner-pointer",fresh,{action:"owner_pointer",later_inputs:{ownerPointer:"invented"}}],
      ["findings-off",subjects.dev,{action:"set_findings_save",findingsSave:false}],["revoke",fresh,{action:"revoke"}],
      ["after-revoke",fresh,{action:"inspect"}]
    ] as [string,string,unknown][]) out["manage:"+label]=await call(subject,"manage_research_access",input);
    expect(writes).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
    return {out,tools:[...handlers.keys()]};
  };
  try{
    const archive=join(dir,"base.tar");
    execFileSync("git",["archive","--output",archive,BASE,"apps/research-mcp","packages","protocols","tsconfig.base.json"]);
    execFileSync("tar",["-xf",archive,"-C",dir]);
    const {registerTools:baseRegister}:typeof import("../apps/research-mcp/src/register-tools.js") =
      await import(/* @vite-ignore */ join(dir,"apps/research-mcp/src/register-tools.ts"));
    const old=await run(baseRegister),now=await run(registerTools);
    expect(now.tools).toEqual(old.tools);
    expect(Object.keys(now.out)).toEqual(Object.keys(old.out));
    const differences=Object.keys(old.out).filter(key=>!isDeepStrictEqual(old.out[key],now.out[key]));
    console.log("W150_OFF_REPLAY "+JSON.stringify({samples:Object.keys(old.out).length,toolNames:now.tools.length,
      equal:Object.keys(old.out).length-differences.length,differences}));
    for(const key of differences){
      console.log("W150_OFF_RESULT_DIFFERENCE "+JSON.stringify({key,oldBytes:bytes(old.out[key]),newBytes:bytes(now.out[key]),
        old:old.out[key],new:now.out[key]}));
    }
    // The frozen catalogs and source protocol are unchanged. The ordinary account,
    // protocol and empty-frontier paths are also expected to stay exactly equal.
    expect(differences.filter(key=>!key.startsWith("finalize:"))).toEqual([]);
  }finally{
    vi.useRealTimers();vi.unstubAllEnvs();vi.unstubAllGlobals();
    rmSync(dir,{recursive:true,force:true});
  }
},60_000);
