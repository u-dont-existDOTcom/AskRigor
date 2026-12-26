// W130 measurement only. Run on a disposable, loopback-only hosted runner.
// No real identities, sources or provider credentials. Never print tokens, request bodies, or profile paths.
import { createHash } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fork } from "node:child_process";
import { Session } from "node:inspector";
import { performance } from "node:perf_hooks";
import { cpus } from "node:os";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import pg from "pg";
import { PostgresEvidenceRepository, PostgresResearchContributorAccessStore, ResearchContributorAccessService, RESEARCH_USE_NOTICE_VERSION } from "../packages/evidence-repository/src/index.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { createJwtOAuthResourceServer } from "../apps/research-mcp/src/oauth-resource-server.js";
import { createTokenBucketLimiter } from "../apps/research-mcp/src/rate-limit.js";
import { issueGeminiRun, GEMINI_RUN_ROUTE } from "../apps/research-mcp/src/gemini-run-receipts.js";
import { startGeminiFixture, Browser, linkToCode, tokenRequest, clientAssertion, PERSON } from "../tests/helpers/gemini-sign-in-fixture.js";
import { countGeminiLinks, disconnectGeminiLinks } from "../apps/research-mcp/src/gemini-sign-in/resource.js";

const secret = "synthetic-w130-finalization-signing-secret-only";
const subject = PERSON;
const secondSubject = "w130-other-synthetic-person";
const issuer = new URL("https://issuer.example/");
const mainResource = new URL("https://mcp.example/mcp");
const claudeResource = new URL("https://mcp.example/mcp/claude");
const surfaces = ["chatgpt","claude","gemini"];
const kinds = ["connect","list","small","inspect-or-index","final","refused"];
const attributionOnly=process.env.W130_ATTRIBUTION_ONLY==="yes";
const agreement = { noticeVersion: RESEARCH_USE_NOTICE_VERSION, eligibleDeidentifiedResearchContributionRequired:true,
  prohibitedPrivateAndRawContentExcluded:true, proposalReviewAndNoAuthorityAcknowledged:true, paidPrivateAlternativeAcknowledged:true };
const connectionString = process.env.DATABASE_URL;
if (!connectionString || new URL(connectionString).hostname !== "127.0.0.1") throw Error("Require disposable loopback PostgreSQL");
if (process.env.W130_ISOLATED !== "yes") throw Error("Require isolated hosted job");
const config = { connectionString, schema: "living_evidence" };
const post = (s,method,params={}) => ({jsonrpc:"2.0",id:1,method,params});
const call = (s,name,args) => post(s,"tools/call",{ name, arguments:args });
const basicFinal = { receipts:[], community_evidence:"not_relevant", not_relevant_basis:"no_real_world_outcome",
  not_relevant_reason:"A synthetic arithmetic calculation has no real-world outcome.", question_about:"other",
  treatment_choice:"not_compared", research_target:"What is two plus two?", key_sources:[],
  answer_draft:"Two plus two is four.", safety_question:false, research_depth:"deep",
  later_inputs:{ ai_readings:"caller", findings_save:"off" } };
function requestBody(surface,kind,geminiRun) {
  switch(kind) {
    case "connect": return post(surface,"initialize",{protocolVersion:"2025-03-26",capabilities:{},clientInfo:{name:"synthetic-"+surface,version:"1"}});
    case "list": return post(surface,"tools/list");
    case "small": return call(surface,"get_protocol_manifest",{protocol:"hrp"});
    case "inspect-or-index": return surface==="gemini" ? call(surface,"load_protocol",{protocol:"hrp",section:"index"}) : call(surface,"manage_research_access",{action:"inspect"});
    case "final": return call(surface,"finalize_research",surface==="gemini" ?
      {answer_draft:"Two plus two is four.",run:geminiRun,receipts:[],key_sources:[],sections:[]} : basicFinal);
    case "refused": return null; // invalid JSON, accepted sign-in; same HTTP refusal on all surfaces
    default: throw Error("Unknown case");
  }
}
const percentile = (xs,p) => {const a=[...xs].sort((a,b)=>a-b); return +(a[Math.ceil(p*a.length)-1]??0).toFixed(2)};
const fixed = n => +n.toFixed(2);
const buckets = ["read","sign-in","database","build","schema conversion","output check","write","tool work/other"];
function profileShares(p) {
  const frames=new Map(p.nodes.map(n=>[n.id,n.callFrame])), parent=new Map();
  for(const n of p.nodes) for(const child of n.children??[]) parent.set(child,n.id);
  const totals=Object.fromEntries(buckets.map(k=>[k,0]));
  let idle=0, count=0;
  // Count samples rather than weighting by scheduling delay: Inspector's first
  // delta contains profiler startup and can be much larger than the request itself.
  for(let i=1;i<(p.samples??[]).length;i++){
    const id=p.samples[i], us=250, stack=[];
    for(let n=id;n!==undefined;n=parent.get(n)) {const f=frames.get(n);if(f) stack.push(f.functionName+" "+f.url);}
    const all=stack.join("\n");
    if(stack[0]?.startsWith("(idle)")) {idle+=us;continue;}
    const category =
      /(?:node_modules\/pg(?:\/|[-_])|postgres(?:[-_].*?)?\.[jt]s)/i.test(all) ? "database" :
      /(?:readBoundedJsonBody|parseBody)/.test(all) ? "read" :
      /(?:attachOptionalOAuthIdentity|verifyAccessToken|verifyGeminiAccessToken|attachGeminiSurfaceIdentity|node_modules\/jose)/.test(all) ? "sign-in" :
      /(?:toJSONSchema|toJsonSchema|jsonSchema|JSONSchema|strictConnectorInputSchema|relaxedConnectorInputSchema|permissiveConnectorInputSchema|openToolOutputSchema|installGeminiCompatibleToolCatalog|toolListVersionOf)/.test(all) ? "schema conversion" :
      /(?:validateToolOutput|validateOutput|finalizeResearchOutputSchema)/.test(all) ? "output check" :
      /(?:createAskRigorServer|collectResearchOperations|registerTools|registerTool)/.test(all) ? "build" :
      /(?:writeJsonRpcError|resultForClient|writeHead|ServerResponse.end|_write|StreamableHTTPServerTransport.send|WebStandardStreamableHTTPServerTransport.send)/.test(all) ? "write" :
      "tool work/other";
    totals[category]+=us;count++;
  }
  const total=Object.values(totals).reduce((a,b)=>a+b,0);
  return { activeSamples:count, sampledActiveMs:fixed(total/1000), idleMs:fixed(idle/1000),
    pct:Object.fromEntries(buckets.map(k=>[k,total?fixed(100*totals[k]/total):null])) };
}

async function serve() {
  process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET=secret;
  process.env.ASKRIGOR_GEMINI_FINAL_CHECK="on"; // synthetic process only: exercise published slim final-check surface
  const store = new PostgresResearchContributorAccessStore(config);
  const access = new ResearchContributorAccessService({store,identitySecret:new TextEncoder().encode("synthetic-w130-account-key-secret-0123456789")});
  await access.acceptFreeContributor(subject,agreement);
  const {publicKey,privateKey}=await generateKeyPair("RS256");
  const jwks=createLocalJWKSet({keys:[{...await exportJWK(publicKey),kid:"w130"}]});
  const resource=url=>createJwtOAuthResourceServer({resourceUrl:url,issuerUrl:issuer,jwks,allowedClientIds:["fixture"],reviewerSubjects:[]});
  const token=(url,person=subject)=>new SignJWT({iss:issuer.href,aud:url.href,client_id:"fixture",scope:"research:use",sub:person})
    .setExpirationTime("30m").setProtectedHeader({alg:"RS256",kid:"w130"}).sign(privateKey);
  const fixture=await startGeminiFixture({rows:store.geminiSignInRows()});
  const linked=await linkToCode(fixture,new Browser(fixture.baseUrl));
  const response=await tokenRequest(fixture,{grant_type:"authorization_code",code:linked.code,
    redirect_uri:"https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-0f1e2d3c4b5a69788796a5b4",
    code_verifier:linked.verifier,client_assertion_type:"urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
    client_assertion:await clientAssertion(fixture)});
  if(response.status!==200) throw Error("Synthetic Gemini link failed");
  const opaque=(await response.json()).access_token;
  if(typeof opaque!=="string") throw Error("No synthetic opaque token");
  const limiter=()=>createTokenBucketLimiter({capacity:100000,refillTokensPerMinute:0,maxKeys:100,idleTtlMs:600000});
  const server=createAskRigorHttpServer({publicServerEnabled:true,actionsEnabled:false,researchActionsEnabled:false,
    oauthResourceServer:resource(mainResource),claudeOAuthResourceServer:resource(claudeResource),
    researchContributorAccessService:access, atlasReviewEnabled:false, sharedAnswers:null,
    rateLimiter:limiter(),accountRateLimiter:limiter(),
    geminiSignIn:{server:fixture.server,routes:fixture.routes,links:{count:s=>countGeminiLinks(fixture.server,s),
      disconnect:s=>disconnectGeminiLinks(fixture.server,s)},noteResourceCheck:()=>{},stop:()=>{}}});
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve)});
  const validationCounts={validateToolInput:0,validateToolOutput:0};
  for(const method of Object.keys(validationCounts)){
    const original=McpServer.prototype[method];
    if(typeof original!=="function")throw Error("SDK validation counter unavailable: "+method);
    McpServer.prototype[method]=function(...args){validationCounts[method]++;return original.apply(this,args)};
  }
  const inspector=new Session();inspector.connect();
  const inspect=(method,params={})=>new Promise((resolve,reject)=>inspector.post(method,params,(err,result)=>err?reject(err):resolve(result)));
  await inspect("Profiler.enable");await inspect("Profiler.setSamplingInterval",{interval:250});
  let cpu, dbMs=0, dbCalls=0, callbackQueries=0, started=false;
  const orig=pg.Client.prototype.query;
  pg.Client.prototype.query=function(...args){
    const active=started,t0=performance.now();
    let counted=false;
    const done=()=>{if(active&&!counted){counted=true;dbMs+=performance.now()-t0;dbCalls++}};
    if(typeof args.at(-1)==="function"){
      if(active)callbackQueries++;
      const callback=args.at(-1);
      args[args.length-1]=function(...values){done();return callback.apply(this,values)};
    }
    const r=orig.apply(this,args);
    if(r && typeof r.then==="function")return r.finally(done);
    return r;
  };
  process.on("message",async msg=>{
    try{
      if(msg==="begin"){dbMs=0;dbCalls=0;callbackQueries=0;await inspect("Profiler.start");cpu=process.cpuUsage();started=true;process.send({ready:true});}
      if(msg==="end"){started=false;const usage=process.cpuUsage(cpu);const {profile}=await inspect("Profiler.stop");process.send({cpuMs:fixed((usage.user+usage.system)/1000),dbMs:fixed(dbMs),dbCalls,callbackQueries,...profileShares(profile)});}
      if(msg==="validation"){process.send({validationCounts});}
      if(msg==="memory"){global.gc?.();const {rss,heapUsed}=process.memoryUsage();process.send({rss,heapUsed});}
      if(msg==="dev-first"){process.env.ASKRIGOR_DEV_ACCOUNT_KEYS=access.accountKeyForSubject(subject);process.send({ready:true});}
      if(msg==="dev-second"){await access.acceptFreeContributor(secondSubject,agreement);process.env.ASKRIGOR_DEV_ACCOUNT_KEYS=access.accountKeyForSubject(secondSubject);process.send({ready:true});}
      if(msg==="quit"){inspector.disconnect();await new Promise(r=>server.close(r));await fixture.close();await store.close();process.exit(0)}
    }catch(e){process.send({failure:String(e?.name??"Error")});process.exit(1)}
  });
  process.send({port:server.address().port,tokens:{chatgpt:await token(mainResource),claude:await token(claudeResource),gemini:opaque, second:await token(mainResource,secondSubject)},
    geminiRun:issueGeminiRun({secret,account:subject,route:GEMINI_RUN_ROUTE},Date.now())});
}

async function client(){
  const pool=new pg.Pool(config);
  await pool.query("CREATE ROLE askrigor_reader NOLOGIN");
  await pool.query("CREATE ROLE askrigor_error_log_reader NOLOGIN");
  await pool.end();
  const repository=new PostgresEvidenceRepository(config);await repository.migrate();await repository.close();
  console.log("W130_HOST",JSON.stringify({node:process.version,cpu:cpus()[0].model,cores:cpus().length,store:"local PostgreSQL; Gemini opaque token fixture"}));
  const spawnServer=async()=>{
    const child=fork(fileURLToPath(import.meta.url),["serve"],{execArgv:process.execArgv,stdio:["ignore","inherit","inherit","ipc"]});
    const receive=()=>Promise.race([once(child,"message").then(([m])=>m),once(child,"exit").then(([code])=>{throw Error("Server child exited "+code)})]);
    const ready=await receive();
    const seen=new Set();
    async function command(cmd){const response=receive();child.send(cmd);const result=await response;if(result.failure)throw Error(result.failure);return result;}
    async function send(surface,kind){
      const data=requestBody(surface,kind,ready.geminiRun);
      const path=surface==="chatgpt"?"/mcp":"/mcp/"+surface;
      const t0=performance.now();
      const response=await fetch("http://127.0.0.1:"+ready.port+path,{method:"POST",headers:{
        "accept":"application/json, text/event-stream","content-type":"application/json","authorization":"Bearer "+ready.tokens[surface],
        "user-agent":surface==="chatgpt"?"openai-mcp/w130-fixture":"synthetic-"+surface},body:data===null?"{":JSON.stringify(data)});
      const raw=await response.text();const elapsed=performance.now()-t0;
      if(kind==="refused"){if(response.status!==400)throw Error(surface+" refusal HTTP "+response.status);return elapsed;}
      if(response.status!==200)throw Error(surface+"/"+kind+" HTTP "+response.status);
      const rpc=JSON.parse(raw.startsWith("{")?raw:raw.split("\n").find(l=>l.startsWith("data: ")).slice(6));
      if(!rpc.result||rpc.error)throw Error(surface+"/"+kind+" RPC error "+(rpc.error?.code??"missing result"));
      if(kind==="connect"&&!rpc.result.protocolVersion)throw Error("missing initialize");
      if(kind==="list"&&!rpc.result.tools?.length)throw Error("empty catalog");
      if(kind==="small"&&rpc.result.structuredContent?.ok!==true)throw Error("manifest failed");
      if(kind==="inspect-or-index"&&(!rpc.result.structuredContent||rpc.result.isError===true))throw Error("missing or failed opening output");
      if(kind==="final"&&(!rpc.result.structuredContent?.status||["receipts_unavailable","check_unavailable","invalid_run","invalid_input"].includes(rpc.result.structuredContent.status)))throw Error("final check not exercised");
      if(!seen.has(surface+"/"+kind)){
        seen.add(surface+"/"+kind);
        const structured=rpc.result.structuredContent??{};
        console.log("W130_SHAPE",JSON.stringify({surface,kind,isError:rpc.result.isError===true,status:structured.status??structured.access?.status??null,ok:structured.ok??null}));
      }
      return elapsed;
    }
    async function exact(person,data){
      const response = await fetch("http://127.0.0.1:"+ready.port+"/mcp",{method:"POST",headers:{
        "accept":"application/json, text/event-stream","content-type":"application/json","authorization":"Bearer "+ready.tokens[person],
        "user-agent":"openai-mcp/w130-fixture"},body:JSON.stringify(data)});
      const raw = await response.text();
      if(response.status!==200)throw Error("parity HTTP "+response.status);
      const wire = raw.startsWith("{")?raw:raw.split("\n").find(l=>l.startsWith("data: ")).slice(6);
      return {wire,rpc:JSON.parse(wire)};
    }
    return {child,command,send,exact,quit:async()=>{const exited=once(child,"exit");child.send("quit");const [code]=await exited;if(code!==0)throw Error("server close failed")}};
  };
  // Interleaved distinct accounts: ordinary unenrolled and active developer, then change the dev switch
  // and enroll the second account. Verify each deterministic wire reply and compare its ordered digest across arms.
  {
    const c=await spawnServer();
    try{
      const hashes=[];
      for(const [phase,dev] of [["dev-first","chatgpt"],["dev-second","second"]]){
        await c.command(phase);
        for(let round=0;round<24;round++){
          const results=await Promise.all(["chatgpt","second"].flatMap(person=>[
            [person,post("chatgpt","tools/list"),"list"],
            [person,call("chatgpt","get_protocol_manifest",{protocol:"hrp"}),"manifest"],
            [person,call("chatgpt","get_protocol_manifest",{protocol:42}),"invalid"],
            [person,call("chatgpt","manage_research_access",{action:"set_findings_save",findingsSave:false}),"switch"],
          ].map(async ([person,data,kind])=>{
            const {wire,rpc}=await c.exact(person,data);
            if(kind==="switch" && (rpc.result?.structuredContent?.ok===true)!==(person===dev))throw Error("account switch not isolated");
            if(kind==="invalid" && rpc.result?.isError!==true && !rpc.error)throw Error("invalid input accepted");
            if(kind==="list" && !rpc.result?.tools?.length)throw Error("missing tool list");
            return createHash("sha256").update(wire).digest("hex");
          })));
          hashes.push(...results);
        }
      }
      console.log("W130_PARITY",JSON.stringify({n:hashes.length,sha256:createHash("sha256").update(hashes.join("")).digest("hex"),...(await c.command("validation"))}));
    }finally{await c.quit()}
  }
  for(const surface of surfaces)for(const kind of kinds){
    const c=await spawnServer(), latencies=[],profiles={};
    try {
      for(const [name,number] of [["first",1],["2-99",98],["hundredth",1],[attributionOnly?"101-120":"101-300",attributionOnly?20:200]]){
        await c.command("begin");
        for(let n=0;n<number;n++)latencies.push(await c.send(surface,kind));
        profiles[name]=await c.command("end");
      }
      console.log("W130_ROW",JSON.stringify({surface,kind,n:latencies.length,firstMs:fixed(latencies[0]),hundredthMs:fixed(latencies[99]),
        medianMs:percentile(latencies,.5),p95Ms:percentile(latencies,.95),profiles}));
    }finally{await c.quit()}
  }
  for(const concurrency of attributionOnly?[]:[1,8,16]){
    const c=await spawnServer(), n=360, latencies=[];
    try {
      let next=0;const t0=performance.now();
      await Promise.all(Array.from({length:concurrency},async()=>{for(;;){const i=next++;if(i>=n)return;
        latencies.push(await c.send(surfaces[i%3],kinds[Math.floor(i/3)%6]))}}));
      const seconds=(performance.now()-t0)/1000;
      console.log("W130_MIX",JSON.stringify({concurrency,n,perMinute:fixed(n*60/seconds),medianMs:percentile(latencies,.5),p95Ms:percentile(latencies,.95)}));
    }finally{await c.quit()}
  }
  if(!attributionOnly){
    const c=await spawnServer();
    try {
      const before=await c.command("memory");
      for(let i=0;i<1000;i++)await c.send(surfaces[i%3],kinds[Math.floor(i/3)%6]);
      const after=await c.command("memory");
      console.log("W130_MEMORY",JSON.stringify({n:1000,before,after}));
    }finally{await c.quit()}
  }
}
if(process.argv[2]==="serve") await serve();else await client();
