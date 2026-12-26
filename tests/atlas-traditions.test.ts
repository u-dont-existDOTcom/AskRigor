import { AtlasReview } from "../apps/research-mcp/src/findings/atlas-review.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, expect, it } from "vitest";
import { InMemoryAtlasPageSource, InMemoryAtlasPublicationStore, InMemoryAtlasTraditionStore, InMemoryAtlasReviewStore, InMemoryAtlasCanonicalStore,
  type AtlasPageFinding, type AtlasPagePublication, type AtlasPageSource, type AtlasPersonReading } from "@askrigor/evidence-repository";
import { shownFindings } from "../apps/research-mcp/src/atlas/page-data.js";
import { ATLAS_READER_TEXTS, readerEvidenceDigest, readerFindingDigest, type AtlasReaderText } from "../apps/research-mcp/src/atlas/reader-texts.js";
import { AtlasTraditionReview, traditionEditSchema } from "../apps/research-mcp/src/atlas/traditions-review.js";
import { AtlasTraditionCatalogCache, loadTraditionCatalog, readTraditionCandidates, type TraditionCatalog } from "../apps/research-mcp/src/atlas/traditions-data.js";
import { ATLAS_TRADITIONS, traditionsPath } from "../apps/research-mcp/src/atlas/traditions-tree.js";
import { ATLAS_READER_CSS, findingPath } from "../apps/research-mcp/src/atlas/pages.js";
import { createTokenBucketLimiter, type TokenBucketLimiter } from "../apps/research-mcp/src/rate-limit.js";
import { createAtlasPagesHandler } from "../apps/research-mcp/src/atlas/pages-http.js";
import { AtlasChangeSignal } from "../apps/research-mcp/src/atlas/change-signal.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";
import { personBundleOf, personDigestOf, parsePersonReply } from "../apps/research-mcp/src/atlas/person-claims.js";
import { ruleReply } from "./helpers/atlas-person-fixtures.js";
import type { AddressInfo } from "node:net";

// All numbers, names, uses, evidence, and labels below are invented. Nothing from the prospective research.
// W121's four fixtures are stable if a later tradition is added to the production registry.
const W121_SECTIONS = ATLAS_TRADITIONS.filter(section =>
  ["tibetan-medicine","ayurveda-and-siddha","tcm","ccm"].includes(section.key));
const day = "2026-12-19";
const time = day + "T12:00:00.000Z";
const ids = ["Velmoria", "Nerulin", "Zentarine", "Trevon", "Lomorin", "Dervalon", "Felnora", "Pellorin",
  "Selmora", "Hervalin", "Mernova", "Rellon", "Vesarin", "Drellora", "Melvona", "Tervalin"];
const number = (i:number) => "P-" + (976100+i);
const texts = ATLAS_READER_TEXTS as Record<string,AtlasReaderText>;
const groups = ["useful","correction","untested","useful"] as const;
const line = (i:number) => ids[i] + ": invented traditional use for tremor, as a warmed paste; the invented study used a dried powder.";
const label = (i:number, section=W121_SECTIONS[Math.floor(i/4)]!.key) =>
  ({section, tradition:line(i), group:groups[i%4]!});
afterEach(() => { for (let i=0;i<ids.length;i++) delete texts[number(i)]; });

async function fixture(counts=[4,4,4,4]) {
  const pubs: AtlasPagePublication[] = [];
  const canonical: AtlasPageFinding[] = [];
  const store = new InMemoryAtlasTraditionStore();
  const empty = new InMemoryAtlasPageSource({publications:new InMemoryAtlasPublicationStore()});
  const readings: AtlasPersonReading[] = [];
  let mark=false;
  let readsOfLabels=0;
  for (let i=0;i<ids.length;i++) {
    const subject=ids[i]!;
    const doi="10.5555/invented-tradition-"+i;
    pubs.push({publicationNumber:number(i),state:"accepted",atlasNumber:"F-"+(976100+i),published:null,
      publishedAt:time,stateChangedAt:time,kept:false,challenge:null,shownBy:i===0?"quick_answer_test":null,shownTestVerdict:i===0?"pass":null});
    canonical.push({atlasNumber:"F-"+(976100+i),question:"Did "+subject+" change tremor in the invented study?",
      links:[],entryKind:"finding",label:"checked",topic:null,versionNumber:1,
      content:{wording:"The invented "+subject+" study gave no clear estimate of the change in tremor.",appliesTo:"Adults in the invented study.",
        certainty:"low",usualAnswer:null,whyNotUsual:null,whatWouldChangeIt:"A second study.",whoElse:null,whatItChanges:null,
        tags:[],verifiedBases:[],numbers:[],kind:i%4===1?"harm":"effect",subject,subjectType:"supplement",direction:i%4===1?"harm":"no_effect"},
      erased:false,acceptedOn:day,researchCheckedOn:day,askrigorVersion:"0.1.0",sources:[
        {identifiers:[{scheme:"doi",value:doi}],title:"Invented "+subject+" study",year:2026,retraction:null}],contradicts:[],replacedBy:[]});
  }
  const source:AtlasPageSource={read:work=>empty.read(reads=>work({...reads,
    listPublications:async q=>pubs.filter(row=>["accepted","edited","unreviewed"].includes(row.state) &&
      (q.includeKept===true || !row.kept) && (!q.states || q.states.includes(row.state)) &&
      (!q.publicationNumbers || q.publicationNumbers.includes(row.publicationNumber)) &&
      (!q.atlasNumbers || q.atlasNumbers.includes(row.atlasNumber!)) && (!q.before || row.publicationNumber < q.before)).slice(0,q.limit),
    readFindings:async numbers=>canonical.filter(row=>numbers.includes(row.atlasNumber)),
    listTraditions:async()=>{readsOfLabels++;return store.inspect();},
    ...(mark?{personClaims:{since:"2026-12-01T00:00:00.000Z",readReadings:async()=>readings,
      readRemovals:async()=>[],listRemovedNames:async()=>[],listTakenOffMemory:async()=>[],
      listPersonChanges:async()=>[],readRemovalsBySentenceKeys:async()=>[],readRemovalsByNumber:async()=>[]}}:{})
  }))};
  const raw=await source.read(reads=>shownFindings(reads,pubs));
  expect(raw).toHaveLength(16);
  for (const [i,shown] of raw.entries()) {
    const subject=ids[i]!;
    texts[number(i)]={title:subject+" did not clearly change tremor",question:"Does "+subject+" change tremor?",
      howMuch:"The invented study gave no clear estimate of change.",howMuchLine:"No clear estimate of change.",
      howSureWhy:"One invented study.",who:"Adults in the invented study.",studied:"An invented comparison in adults.",
      means:"It does not establish an effect.",wouldChange:"A better study.",numbersFrom:["doi:10.5555/invented-tradition-"+i],
      written:day,checkedBy:"Synthetic fixture.",findingDigest:readerFindingDigest(shown),evidenceDigest:readerEvidenceDigest(shown)};
  }
  const review=new AtlasTraditionReview({store,source});
  const candidate=async(i:number)=> (await source.read(reads=>readTraditionCandidates(reads,[number(i)]))).get(number(i));
  const edit=async(i:number,labels=[label(i)])=>{
    const c=await candidate(i);
    expect(c,number(i)).toBeDefined();
    return review.run({action:"label_traditions",traditionEdit:{revision:(await store.inspect()).revision,
      change:{item:number(i),binding:c!.identity.binding,labels},reviewedPublicText:true}});
  };
  for(let i=0;i<16;i++) if(i%4<counts[Math.floor(i/4)]!) expect(await edit(i),number(i)).toMatchObject({ok:true});
  return {source,pubs,canonical,store,review,candidate,edit,mark:()=>{mark=true;},readings,raw,
    readsOfLabels:()=>readsOfLabels};
}
async function withServer<T>(source:AtlasPageSource,readerPages:boolean,traditions:boolean,
  work:(get:(path:string)=>Promise<{status:number;body:string}>)=>Promise<T>,
  options:{signal?:AtlasChangeSignal;now?:()=>number;rateLimiter?:TokenBucketLimiter}={}):Promise<T>{
  const handler=createAtlasPagesHandler({enabled:true,source,readerPages,traditions,signal:new AtlasChangeSignal(),...options});
  const server=createAskRigorHttpServer({publicServerEnabled:false,atlasPagesHandler:handler});
  await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
  try {
    return await work(async path=>{
      const response=await fetch("http://127.0.0.1:"+(server.address() as AddressInfo).port+path);
      return {status:response.status,body:await response.text()};
    });
  } finally { await new Promise<void>(resolve=>server.close(()=>resolve())); }
}
it("W121: four actual routes, a dual label, recorded quick-answer mark, thin-section and switch boundaries",async()=>{
  const f=await fixture();
  expect(await f.edit(8,[label(8),label(8,"ccm")])).toMatchObject({ok:true});
  const rev=(await f.store.inspect()).revision;
  expect(await f.review.run({action:"label_traditions",traditionEdit:{revision:rev,reviewedPublicText:true,
    disagreements:[{tcmItem:number(8),ccmItem:number(12),line:"Two invented texts prescribe different preparations."}]}})).toMatchObject({ok:true});
  const catalog=await loadTraditionCatalog(f.source);
  expect(catalog.sections.map(s=>s.entries.length)).toEqual([4,4,4,5]);
  expect(catalog.comparisons).toHaveLength(1);
  const signal=new AtlasChangeSignal();
  await withServer(f.source,true,true,async get=>{
    const index=await get(traditionsPath());
    expect(index.status).toBe(200);
    expect(index.body).toContain("What traditional medicine got right, what modern research corrects, and what nobody has tested the way the tradition uses it.");
    expect(index.body).toContain("The medical tradition of Tibet and the Himalayas, called Sowa Rigpa. Each finding names the practice or preparation that was tested.");
    expect(index.body.replace(/&#39;|&#x27;|&apos;/g,"'")).toContain("Ayurveda is the main traditional medicine of India: its old texts, home use and today's products. Siddha is a separate Tamil system from southern India.");
    for(const section of W121_SECTIONS){
      expect(index.body).toContain(traditionsPath(section.key));
      const page=await get(traditionsPath(section.key));
      expect(page.status,section.key).toBe(200);
      for(const heading of ["Most useful findings","Most important corrections from modern science","Untested"])expect(page.body).toContain(heading);
      expect(page.body).toContain("Share what happened");
      expect(page.body.includes("Where TCM and CCM disagree")).toBe(section.compare===true);
    }
    const page=await get(traditionsPath(W121_SECTIONS[0]!.key));
    expect(page.body).toContain(line(0));
    expect(page.body.match(/A quick AI answer misses this/g)).toHaveLength(1);
    const detail=await get(findingPath(number(8)));
    expect(detail.status).toBe(200);
    expect(detail.body).toContain(line(8));
    expect(detail.body).toContain(traditionsPath("tcm"));
    expect(detail.body).toContain(traditionsPath("ccm"));
    f.pubs[0]!.kept=true; f.canonical[1]!.label="withdrawn";
    signal.announce();
    expect((await get(traditionsPath(W121_SECTIONS[0]!.key))).status).toBe(404);
    expect((await get(traditionsPath())).body).not.toContain(traditionsPath(W121_SECTIONS[0]!.key));
    expect((await get(findingPath(number(2)))).body).not.toContain(line(2));
  },{signal});
  for(const [reader,on] of [[true,false],[false,true],[false,false]] as const){
    const before=f.readsOfLabels();
    await withServer(f.source,reader,on,async get=>{
      expect((await get(traditionsPath())).status).toBe(404);
      const detail=await get(findingPath(number(8)));
      expect(detail.status).toBe(200);expect(detail.body).not.toContain(line(8));
      expect(detail.body).not.toContain(traditionsPath());
    });
    expect(f.readsOfLabels()).toBe(before);
  }
});
it("W121: the shared catalogue expires at ten seconds, drops on the own signal, and never relabels a changed detail",async()=>{
  const f=await fixture();
  const signal=new AtlasChangeSignal();
  let clock=Date.parse(time);
  const here=traditionsPath(W121_SECTIONS[0]!.key);
  await withServer(f.source,true,true,async get=>{
    const before=f.readsOfLabels();
    expect((await get("/atlas/topics")).status).toBe(200);
    expect((await get(here)).body).toContain(line(0));
    expect(f.readsOfLabels()).toBe(before+1);
    // A write by another process: the shared section may retain the old public label until expiry,
    // but a direct detail still checks its current binding and never shows the old label.
    f.canonical[0]!.versionNumber++;
    f.canonical[1]!.label="withdrawn";
    clock+=9_999;
    expect((await get(here)).body).toContain(line(0));
    const detail=await get(findingPath(number(0)));
    expect(detail.status).toBe(200);
    expect(detail.body).not.toContain(line(0));
    expect(f.readsOfLabels()).toBe(before+1);
    clock+=1;
    expect((await get(here)).status).toBe(404);
    expect(f.readsOfLabels()).toBe(before+2);
    f.canonical[0]!.versionNumber--;
    f.canonical[1]!.label="checked";
    signal.announce();
    expect((await get(here)).status).toBe(200);
    expect(f.readsOfLabels()).toBe(before+3);
  },{signal,now:()=>clock});
});

it("W121: in-flight catalogue sharing, expiry from read start, invalidation and failure",async()=>{
  let clock=0;
  const cache=new AtlasTraditionCatalogCache(()=>clock);
  const old:TraditionCatalog={sections:[],comparisons:[]};
  const fresh:TraditionCatalog={sections:[],comparisons:[]};
  let finish!:(value:TraditionCatalog)=>void;
  let calls=0;
  const slow=()=>{calls++;return new Promise<TraditionCatalog>(resolve=>{finish=resolve;});};
  const first=cache.get(slow),second=cache.get(slow);
  await Promise.resolve();
  expect(calls).toBe(1);
  cache.clear();
  expect(await cache.get(async()=>fresh)).toBe(fresh);
  finish(old);
  expect(await first).toBe(old);
  expect(await second).toBe(old);
  expect(await cache.get(async()=>old)).toBe(fresh); // a pre-signal reply did not refill
  clock=10_000;
  await expect(cache.get(async()=>{throw new Error("unavailable");})).rejects.toThrow("unavailable");
  expect(await cache.get(async()=>old)).toBe(old);
  cache.clear();

  clock=20_000;
  const expired=cache.get(slow);
  await Promise.resolve();
  clock=30_000;
  expect(await cache.get(async()=>fresh)).toBe(fresh);
  finish(old);
  expect(await expired).toBe(old);
  expect(await cache.get(async()=>old)).toBe(fresh); // a pre-expiry reply did not refill
  cache.clear();
});

it("W121: when every section is thin the index and every section answer not found, without a tab",async()=>{
  const f=await fixture([2,2,2,2]);
  await withServer(f.source,true,true,async get=>{
    expect((await get(traditionsPath())).status).toBe(404);
    for (const section of ATLAS_TRADITIONS) expect((await get(traditionsPath(section.key))).status).toBe(404);
    const detail=await get(findingPath(number(0)));
    expect(detail.status).toBe(200);
    expect(detail.body).not.toContain(traditionsPath());
    expect(detail.body).not.toContain(line(0));
  });
});
it("W121: stale revision, withdrawn, merged/reassigned, edited, retracted and held labels cannot appear",async()=>{
  const f=await fixture();
  const state=await f.store.inspect();
  const a=await f.candidate(0),b=await f.candidate(1);
  const changes=await Promise.all([a!,b!].map(c=>f.review.run({action:"label_traditions",traditionEdit:{
    revision:state.revision,reviewedPublicText:true,change:{item:c.identity.item,binding:c.identity.binding,labels:[label(c===a?0:1)]}}})));
  expect(changes.filter(result=>result.ok)).toHaveLength(1);
  expect(traditionEditSchema.safeParse({revision:0,reviewedPublicText:true,change:{item:number(0),binding:a!.identity.binding,
    labels:[label(0),label(0)]}}).success).toBe(false);
  for(const invalid of ["x".repeat(161),"Hidden\nwords","A contact: invented@example.test","A\u200b word"]){
    expect(traditionEditSchema.safeParse({revision:0,reviewedPublicText:true,change:{item:number(0),binding:a!.identity.binding,
      labels:[{...label(0),tradition:invalid}]}}).success,invalid).toBe(false);
  }
  f.canonical[0]!.label="withdrawn";
  f.pubs[4]!.atlasNumber=f.pubs[5]!.atlasNumber;
  f.canonical[8]!.versionNumber++;
  f.canonical[12]!.sources[0]!.retraction="retracted";
  texts[number(13)]={...texts[number(13)]!,held:"synthetic hold"};
  expect(await f.candidate(0)).toBeUndefined();
  expect(await f.candidate(12)).toBeUndefined();
  expect(await f.candidate(13)).toBeUndefined();
  const catalog=await loadTraditionCatalog(f.source);
  expect(catalog.sections.map(s=>s.entries.map(e=>e.finding.publicationNumber).sort())).toEqual(
    W121_SECTIONS.slice(0,-1).map((_,section)=>Array.from({length:3},(_,offset)=>number(section*4+offset+1))));
  expect(await f.review.run({action:"label_traditions",traditionEdit:{revision:(await f.store.inspect()).revision,
    reviewedPublicText:true,change:{item:number(0),binding:a!.identity.binding,labels:[label(0)]}}})).toMatchObject({ok:false});
});
it("W121: named-person reading and unread finding use the existing gate, not a tradition-specific rule",async()=>{
  const f=await fixture();
  const named="Invented Dr Neral Voss sold the invented powder.";
  f.canonical[0]!.content.wording=named;
  const current=await f.source.read(reads=>shownFindings(reads,[f.pubs[0]!]));
  const raw=current[0]!;
  texts[number(0)]={...texts[number(0)]!,findingDigest:readerFindingDigest(raw),evidenceDigest:readerEvidenceDigest(raw)};
  expect(await f.edit(0)).toMatchObject({ok:true});
  const makeReading=(shown:typeof raw,rule:Parameters<typeof ruleReply>[1]):AtlasPersonReading=>{
    const bundle=personBundleOf(shown,[]);
    const parsed=parsePersonReply(ruleReply(bundle,rule),shown,bundle);
    if(!parsed.ok)throw new Error(parsed.problem);
    return {publicationNumber:shown.publicationNumber,digest:personDigestOf(shown),sentences:parsed.sentences,readAt:time,
      model:"fixture",attemptDigest:null,attempts:0,parked:false};
  };
  f.mark();
  expect(await f.candidate(0)).toBeUndefined();
  f.readings.push(makeReading(raw,text=>text===named?"person|other|-|-|-|n|n|n|-|Neral Voss":undefined));
  expect(await f.candidate(0)).toBeUndefined();
  f.readings.push(makeReading(f.raw[1]!,()=>undefined));
  expect(await f.candidate(1)).toBeDefined();
  expect((await loadTraditionCatalog(f.source)).sections).toHaveLength(0);
  const preview=await f.review.run({action:"list_traditions",traditionPreview:number(0)});
  expect(preview).toMatchObject({ok:true,traditions:{preview:{item:number(0),eligible:false}}});
  expect(JSON.stringify(preview)).not.toContain(named);
});

it("W121: the registered review actions require the primary reviewer and return the preview and binding",async()=>{
  const f=await fixture([0,0,0,0]);
  const review=new AtlasReview({store:new InMemoryAtlasReviewStore(),reader:new InMemoryAtlasCanonicalStore(),
    inbox:{} as never,version:"test",build:"synthetic",protocols:async()=>[],traditions:{store:f.store,source:f.source}} as never);
  let registered!: (input:Record<string,unknown>,extra?:unknown)=>Promise<CallToolResult>;
  registerTools({registerTool(name:string,_config:unknown,execute:typeof registered){
    if(name==="review_research_contribution")registered=execute;
  }} as unknown as McpServer,{atlasReviewEnabled:true,atlasReview:review,allowedReviewerSubjects:new Set(["synthetic-primary"]),
    additionalFindingsReviewerSubjects:new Set(["synthetic-delegated"]),findingsLibrary:false,mcpSurface:"/mcp/claude"});
  const auth=(subject:string)=>({authInfo:{token:"synthetic",clientId:"synthetic",scopes:["cases:review"],
    expiresAt:Math.floor(Date.now()/1000)+600,extra:{subject}}});
  const list={action:"list_traditions",later_inputs:{traditionPreview:number(0)}};
  const preview=await registered(list,auth("synthetic-primary"));
  expect(preview.structuredContent).toMatchObject({ok:true,traditions:{revision:0,preview:{item:number(0),eligible:true}}});
  const result=preview.structuredContent as {traditions:{preview:{binding:string},revision:number}};
  const edit={action:"label_traditions",later_inputs:{traditionEdit:{revision:result.traditions.revision,reviewedPublicText:true,
    change:{item:number(0),binding:result.traditions.preview.binding,labels:[label(0)]}}}};
  for(const request of [list,edit]){
    expect((await registered(request,auth("synthetic-delegated"))).structuredContent).toMatchObject({ok:false,error:{code:"owner_reviewer_required"}});
  }
  const labeled = await registered(edit,auth("synthetic-primary"));
  expect(labeled.structuredContent).toMatchObject({ok:true,outcome:"traditions_labeled"});
  const guide = (preview.structuredContent?.traditions as {guidance:string}).guidance;
  expect(labeled.structuredContent?.ai_guidance).toContain(guide);
  expect(preview.structuredContent?.ai_guidance).toBeUndefined();
  expect((await f.store.inspect()).sets).toHaveLength(1);
});
it.skipIf(process.env.GITHUB_ACTIONS!=="true")("W121: four genuine reader pages fit a 375px viewport; capture hosted pictures",async()=>{
  const f=await fixture();
  const dir=mkdtempSync(join(tmpdir(),"atlas-traditions-phone-"));
  try{
    await withServer(f.source,true,true,async get=>{
      for(const section of W121_SECTIONS){
        const response=await get(traditionsPath(section.key));
        expect(response.status).toBe(200);
        writeFileSync(join(dir,section.key+".html"),response.body.replace(/<link rel="stylesheet" href="[^"]+">/u,()=>"<style>"+ATLAS_READER_CSS+"</style>"));
      }
    });
    for(const section of W121_SECTIONS){
      const picture=join(dir,section.key+".png");
      const wrapper=join(dir,section.key+"-phone.html");
      writeFileSync(wrapper,'<!doctype html><html><body style="margin:0;background:#fff"><iframe width="375" height="850" style="border:0" src="'+section.key+'.html"></iframe><pre id="result"></pre><script>window.addEventListener("load",()=>{const f=document.querySelector("iframe"),d=f.contentDocument,w=f.contentWindow;document.getElementById("result").textContent=JSON.stringify({viewport:w.innerWidth,fits:d.documentElement.scrollWidth<=w.innerWidth&&Array.from(d.querySelectorAll(".finding")).every(e=>e.getBoundingClientRect().right<=w.innerWidth&&e.scrollWidth<=e.clientWidth),cards:d.querySelectorAll(".finding").length});});</script></body></html>');
      const args=["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--disable-extensions",
        "--disable-sync","--no-first-run","--no-default-browser-check","--host-resolver-rules=MAP * ~NOTFOUND","--allow-file-access-from-files",
        "--user-data-dir="+join(dir,"profile-"+section.key),"--window-size=500,850","--virtual-time-budget=3000"];
      const run=spawnSync("google-chrome",[...args,"--dump-dom","--screenshot="+picture,pathToFileURL(wrapper).href],
        {encoding:"utf8",timeout:20000,maxBuffer:2000000});
      expect(run.error).toBeUndefined();expect(run.status,run.stderr.slice(-1000)).toBe(0);
      const result=/<pre id="result">([^<]+)<\/pre>/u.exec(run.stdout);
      expect(result,run.stdout.slice(-1000)).not.toBeNull();
      expect(JSON.parse(result![1]!)).toEqual({viewport:375,fits:true,cards:4});
      const png=readFileSync(picture);
      expect(png.subarray(0,8).toString("hex")).toBe("89504e470d0a1a0a");
      const encoded=png.toString("base64"),chunks=encoded.match(/.{1,8000}/g)!;
      chunks.forEach((chunk,i)=>console.log("W121_PICTURE "+section.key+" "+(i+1)+"/"+chunks.length+" "+chunk));
      console.log("W121_PHONE "+section.key+" viewport=375 cards=4 fits=true");
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
},100000);

it("W142: a rate-refused tradition page never reads the catalogue and shares the Atlas page budget", async () => {
  const f = await fixture();
  const limiter = createTokenBucketLimiter({capacity:1,refillTokensPerMinute:0,maxKeys:10,idleTtlMs:60_000});
  const before = f.readsOfLabels();
  await withServer(f.source,true,true,async get => {
    const ordinary = await get("/atlas");
    expect(ordinary.status).toBe(200);
    const after = f.readsOfLabels();
    expect(after).toBeGreaterThan(before);
    const refused = await get(traditionsPath());
    expect(refused.status).toBe(429);
    expect(refused.body).toContain("Too many pages were opened from your connection");
    expect(f.readsOfLabels()).toBe(after);
  },{rateLimiter:limiter});
  await withServer(f.source,true,true,async get => {
    const first = await get(traditionsPath());
    expect(first.status).toBe(200);
    expect((await get("/atlas")).status).toBe(429);
  },{rateLimiter:createTokenBucketLimiter({capacity:1,refillTokensPerMinute:0,maxKeys:10,idleTtlMs:60_000})});
});
