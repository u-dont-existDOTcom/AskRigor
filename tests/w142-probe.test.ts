import {writeFileSync,readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {atlasRouteOf} from "../apps/research-mcp/src/atlas/pages-http.js";
import {createHash} from "node:crypto";
import {expect,it,vi} from "vitest";
import type {McpServer} from "@modelcontextprotocol/sdk/server/mcp.js";
import type {CallToolResult} from "@modelcontextprotocol/sdk/types.js";
import {InMemoryAtlasPageSource,InMemoryAtlasPublicationStore,InMemoryResearchContributorAccessStore,ResearchContributorAccessService,RESEARCH_USE_NOTICE_VERSION} from "@askrigor/evidence-repository";
import {registerTools} from "../apps/research-mcp/src/register-tools.js";
const agreement={noticeVersion:RESEARCH_USE_NOTICE_VERSION,eligibleDeidentifiedResearchContributionRequired:true,prohibitedPrivateAndRawContentExcluded:true,proposalReviewAndNoAuthorityAcknowledged:true,paidPrivateAlternativeAcknowledged:true} as const;
const bytes=(x:string)=>Buffer.byteLength(x,"utf8");
const hash=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const current=new Date("2026-12-26T09:30:00Z");
const build={hrp:"fixture-hrp",universal:"fixture-universal",build:"fixture-build"};
const onBase=process.env.W142_BASE_ONLY==="1";
const log:Record<string,unknown>={};
it.skipIf(!process.env.W142_PROBE_OUTPUT)("W142 first inspect, development separation and provider-free exact byte samples",async()=>{
  vi.useFakeTimers({toFake:["Date"]}); vi.setSystemTime(current);
  const provider = vi.fn(async()=>{throw Error("No provider in W142 probe");});
  vi.stubGlobal("fetch",provider);
  try {
    const store=new InMemoryResearchContributorAccessStore();
    const service=new ResearchContributorAccessService({store,identitySecret:new Uint8Array(32).fill(41),now:()=>current.toISOString()});
    const subjects={free:"auth0|w142-free",paid:"auth0|w142-paid",dev:"auth0|w142-dev"};
    const dev=service.accountKeyForSubject(subjects.dev);
    await service.acceptFreeContributor(subjects.free,agreement);
    await service.acceptFreeContributor(subjects.dev,agreement);
    store.grantPrivateEntitlement({entitlementId:"88888888-8888-4888-a888-888888888888",accountKey:service.accountKeyForSubject(subjects.paid),status:"ACTIVE",source:"OWNER_GRANTED",externalReferenceSha256:null,grantedAt:"2026-12-25T00:00:00Z",expiresAt:null,revokedAt:null});
    await service.activatePaidPrivate(subjects.paid);

    if(!onBase){
      await service.setResearchPrivacy(dev,"balanced");
      await service.setConversationLearning(dev,true);
    }
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS",dev);
    const snapshots:Record<string,unknown>={};
    for(const enabled of [false]){
      vi.stubEnv("ASKRIGOR_ACCOUNT_PREFERENCES",enabled?"dev":"off");
      const writes=vi.fn(async()=>({ok:true}));
      const records=vi.fn(async()=>true);
      const handlers=new Map<string,(input:unknown,extra:unknown)=>Promise<CallToolResult>>();
      registerTools({registerTool:(name:string,_config:unknown,handler:any)=>handlers.set(name,handler)} as unknown as McpServer,{
        researchContributorAccessService:service,researchAccessRequired:true,mcpSurface:"/mcp",findingsLibrary:false,
        runningVersions:build,atlasLookupSource:new InMemoryAtlasPageSource({publications:new InMemoryAtlasPublicationStore()}),
        secondReader:{enabled:false,readAnswer:async()=>({status:"skipped",reason:"fixture"})},
        meaningJudge:{enabled:false,judge:async()=>{throw Error("no provider");}},
        atlasResearchRequests:{enabled,store:{read:vi.fn(async()=>[]),write:writes},participantKeyFor:(subject:string)=>service.accountKeyForSubject(subject),publicOrigin:"https://example.test"},
        ...(enabled?{followUpSignals:{record:records},plainReferenceCatalog:true}:{})
      } as any);
      const call=(subject:string,name:string,input:unknown)=>handlers.get(name)!(input,{_meta:{"openai/locale":"en"},authInfo:{token:"fixture",clientId:"synthetic",scopes:["research:use"],expiresAt:Math.floor(current.getTime()/1000)+3600,extra:{subject}}});
      const sizes={} as Record<string,unknown>;
      for(const [label,subject] of Object.entries(subjects)){
        const reply=await call(subject,"manage_research_access",{action:"inspect"});
        expect(reply.structuredContent?.ok).toBe(true);
        const text=reply.content.reduce((n,b)=>n+(b.type==="text"?bytes(b.text):0),0);
        const sc=reply.structuredContent!;
        const next=typeof sc.next_step==="string"?bytes(sc.next_step):0;
        const settings=typeof sc.settings_guidance==="string"?bytes(sc.settings_guidance):0;
        const guidance=next+settings;
        sizes[label]={text,structured:bytes(JSON.stringify(sc)),total:text+bytes(JSON.stringify(sc)),guidanceFields:guidance,nextStep:next,settingsGuidance:settings};
        if(!enabled) snapshots["inspect:"+label]=reply;
        if(label==="dev"&&enabled) expect(sc.follow_up_sharing).toBe("rule_details");
      }
      log[enabled?"on":"off"]=sizes;
      if(!enabled){
        for(const protocol of ["hrp","universal"]){
          for(const [name,input] of [
            ["get_protocol_manifest",{protocol}],["verify_protocol_integrity",{protocol}],
            ...["index","core","rules","select","not-a-real-section"].map(section=>["load_protocol",{protocol,section}]),
            ["load_protocol",{protocol,page:1}],["load_protocol",{protocol,page:0}]
          ] as [string,unknown][]){
            snapshots[name+":"+JSON.stringify(input)]=await call(subjects.free,name,input);
          }
        }
        // No signed receipt secret here: compare the deterministic passing/invalid and unavailable paths,
        // not the deliberately random turn-token bytes. The full CI replay separately covers signed results.
        for(const args of [{answer_draft:"A synthetic garden answer.",research_target:"Synthetic garden",receipts:[],key_sources:[]},{answer_draft:null,research_target:"Synthetic garden",receipts:[],key_sources:[]}])
          snapshots["finalize:"+JSON.stringify(args)]=await call(subjects.free,"finalize_research",args);
        for(const [name,input] of [
          ["get_research_frontier",{topic_key:"synthetic-garden",include_history:false}],
          ["search_research_frontiers",{query:"Synthetic garden",research_target:"Synthetic garden",limit:10}],
          ["search_research_frontiers",{topic_key:"synthetic-garden",limit:10}]
        ] as [string,unknown][]) snapshots[name+":"+JSON.stringify(input)]=await call(subjects.free,name,input);
        const fresh="auth0|w142-fresh";
        for(const [label,subject,input] of [
          ["unenrolled",fresh,{action:"inspect"}],
          ["denied-paid",fresh,{action:"activate_paid_private"}],
          ["accept",fresh,{action:"accept_free_contributor",agreement}],
          ["plain-note",fresh,{action:"set_plain_answer_note",plainAnswerNote:false}],
          ["detailed-lessons",fresh,{action:"set_detailed_lesson_reports",detailedLessonReports:true}],
          ["checkback",fresh,{action:"set_research_steering",later_inputs:{researchSteering:{checkBackMinutes:10}}}],
          ["call-record",fresh,{action:"list_calls"}],
          ["missing-owner-pointer",fresh,{action:"owner_pointer",later_inputs:{ownerPointer:"invented"}}],
          ["findings-off",subjects.dev,{action:"set_findings_save",findingsSave:false}],
          ["revoke",fresh,{action:"revoke"}],
          ["after-revoke",fresh,{action:"inspect"}]
        ] as [string,string,unknown][]) {
          snapshots["manage:"+label]=await call(subject,"manage_research_access",input);
        }
      }
      expect(writes).not.toHaveBeenCalled();
      expect(records).not.toHaveBeenCalled();
    }
    // The static site and pages server ship separately. The two versions are run with the same
    // public-link extraction; compare exact route matches with all new features off.
    const files=execFileSync("git",["ls-files","site"],{encoding:"utf8"}).trim().split("\n").filter(f=>f.endsWith(".html"));
    const paths=[...new Set(files.flatMap(f=>[...readFileSync(f,"utf8").matchAll(/(?:href|src)="(\/atlas[^"#? ]*)"/gu)].map(x=>x[1]!)))].sort();
    log.routes=Object.fromEntries(paths.map(path=>[path,atlasRouteOf(path,true)]));
    for(const path of paths) expect(atlasRouteOf(path,true),path).toBeDefined();
    log.snapshots=Object.fromEntries(Object.entries(snapshots).map(([k,v])=>[k,{bytes:bytes(JSON.stringify(v)),sha256:hash(v)}]));
    writeFileSync(process.env.W142_PROBE_OUTPUT!,JSON.stringify({...log,results:snapshots},null,2));
    console.log("W142_PROBE "+JSON.stringify(log));
    expect(provider).not.toHaveBeenCalled();
  }finally{vi.useRealTimers();vi.unstubAllEnvs();vi.unstubAllGlobals();}
});
