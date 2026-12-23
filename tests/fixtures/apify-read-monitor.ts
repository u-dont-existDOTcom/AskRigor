// Sandbox only. No provider credentials, origin override, production job or automatic purchase.
import type { AtlasFeatureRow } from "../../apps/research-mcp/src/atlas/account-features.js";
import { parseApifyIdentity,parseApifyLimits,parseApifyMonthlyCost,parseApifyRunCost,
  type ApifyLimits,type ApifyMonthlyCost,type ApifyRunCost } from "./apify-cost-observation.js";
type Bound={op:string;run:string};
type Variance={read_at:string;account_usage_usd:string|null;known_run_usd:string|null;variance_usd:string|null;
  known_count:string;unresolved_count:string;outside_count:string};
export interface ApifyReadStore {
  apifyBoundReads(alias:string,start:number,end:number):Promise<Bound[]>;
  apifyObserveRun(op:string,run:ApifyRunCost,at:number):Promise<string>;
  apifyObserveMissing(op:string,run:string,at:number):Promise<string>;
  apifyObserveMonth(alias:string,month:ApifyMonthlyCost,at:number):Promise<string>;
  apifyVariance(alias:string,start:number,end:number):Promise<Variance[]>;
}
type Reading<T>={at:number;value:T};
type MonitorSnapshot={limits:Reading<ApifyLimits>|null;month:Reading<ApifyMonthlyCost>|null;variance:Variance|null};
const empty=():MonitorSnapshot=>({limits:null,month:null,variance:null});
const safeId=(s:unknown):s is string=>typeof s==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(s);
const inCycle=(v:{start:number;end:number},at:number)=>v.start<=at&&at<v.end;
const sameCycle=(a:{start:number;end:number},b:{start:number;end:number})=>a.start===b.start&&a.end===b.end;

export class FakeApifyReader {
  readonly #origin:string;
  constructor(origin:string,private readonly identity:string,private readonly alias:string,
    private readonly store:ApifyReadStore,private readonly clock:()=>number){
    const url=new URL(origin);
    if(url.protocol!=="http:"||url.hostname!=="127.0.0.1"||!url.port||url.origin!==origin||
      !safeId(identity)||!safeId(alias))throw Error("only synthetic loopback account allowed");
    this.#origin=url.origin;
  }
  // Private call sites use fixed GET paths only; never follow redirects, log bodies,
  // persist private identity fields or release a real provider credential.
  async #get<T>(path:string,parse:(raw:string)=>T,at=this.clock()):Promise<Reading<T>|null>{
    if(!Number.isSafeInteger(at)||at<0)return null;
    try{
      const res=await fetch(this.#origin+path,{method:"GET",headers:{authorization:"Bearer synthetic-apify-token",accept:"application/json"},
        redirect:"error",signal:AbortSignal.timeout(2000)});
      if(!res.ok||!/^application\/json(?:;|$)/i.test(res.headers.get("content-type")??"")||!res.body){
        await res.body?.cancel();return null;
      }
      const read=res.body.getReader();let size=0,raw="";
      const decoder=new TextDecoder("utf-8",{fatal:true});
      try{
        for(;;){
          const {done,value}=await read.read();if(done)break;
          size+=value.byteLength;if(size>65536)throw Error("oversized fixture response");
          raw+=decoder.decode(value,{stream:true});
        }
        raw+=decoder.decode();return {at,value:parse(raw)};
      }finally{await read.cancel().catch(()=>undefined);read.releaseLock();}
    }catch{return null;}
  }
  async refresh():Promise<MonitorSnapshot>{
    const account=await this.#get("/v2/users/me",parseApifyIdentity);
    if(!account||account.value!==this.identity)return empty();
    const snapshot=empty();
    const limits=await this.#get("/v2/users/me/limits",parseApifyLimits);
    if(limits&&inCycle(limits.value,limits.at))snapshot.limits=limits;
    let runReadsComplete=false;
    if(snapshot.limits){
      const {start,end}=snapshot.limits.value;
      try{
        const bindings=await this.store.apifyBoundReads(this.alias,start,end);
        // Do not allow arbitrary run IDs supplied by a caller or an unbounded poll.
        if(bindings.length<=50){
          runReadsComplete=true;
          for(const {op,run} of bindings){
            if(!safeId(op)||!safeId(run)){runReadsComplete=false;continue;}
            const at=this.clock(),r=await this.#get("/v2/actor-runs/"+run,parseApifyRunCost,at);
            // DB validates actor, starter, timestamps, and immutable binding.
            if(r?.value.run===run){
              try{await this.store.apifyObserveRun(op,r.value,r.at);continue;}catch{/* record failed observation below */}
            }
            try{await this.store.apifyObserveMissing(op,run,at);}catch{runReadsComplete=false;}
          }
        }
      }catch{runReadsComplete=false;}
    }
    // Even a failed read is ordered by its start, so a late failure cannot mask a newer poll.
    const monthlyAt=this.clock();
    const monthly=await this.#get("/v2/users/me/usage/monthly",parseApifyMonthlyCost,monthlyAt);
    // Only trust an actual returned current cycle. A failed monthly read with known
    // limits cycle is persisted as unknown, never treated as zero or history-as-current.
    const current=monthly&&inCycle(monthly.value,monthly.at)?monthly:null;
    const m=current??(snapshot.limits?{at:monthlyAt,value:{start:snapshot.limits.value.start,end:snapshot.limits.value.end,cost:null}}:null);
    if(!m||!Number.isSafeInteger(m.at)||!inCycle(m.value,m.at))return snapshot;
    try{
      const result=await this.store.apifyObserveMonth(this.alias,m.value,m.at);
      if(result==="historical")return snapshot;
      // An exact duplicate of an old observation is not the current observation.
      // Check the latest projection even if no run reconciliation was possible;
      // a concurrent newer monthly record must not be represented by older usage.
      const [v]=await this.store.apifyVariance(this.alias,m.value.start,m.value.end);
      if(v?.read_at!==String(m.at)||(v.account_usage_usd===null)!==(m.value.cost===null)||
        (v.account_usage_usd!==null&&m.value.cost!==null&&decimalBig(v.account_usage_usd)!==decimalBig(m.value.cost)))return snapshot;
      snapshot.month=m;
      if(current&&runReadsComplete&&snapshot.limits&&sameCycle(snapshot.limits.value,m.value))snapshot.variance=v;
    }catch{/* unavailable, without raw provider or DB error text */}
    return snapshot;
  }
}
const SCALE=10n**40n;
function decimalBig(s:string):bigint{
  if(!/^-?\d{1,18}(?:\.\d{1,40})?$/.test(s))throw Error("invalid fixture aggregate");
  const negative=s.startsWith("-"),[whole,frac=""]=s.replace(/^-/,"").split(".");
  const n=BigInt(whole!)*SCALE+BigInt(frac.padEnd(40,"0"));return negative?-n:n;
}
function decimalText(n:bigint):string{
  const sign=n<0n?"-":"",abs=n<0n?-n:n,frac=(abs%SCALE).toString().padStart(40,"0").replace(/0+$/,"");
  return sign+(abs/SCALE).toString()+(frac?"."+frac:"");
}
const money=(s:string)=>"$"+decimalText(decimalBig(s));
const when=(at:number)=>new Date(at).toISOString();
const fresh=<T extends {start:number;end:number}>(r:Reading<T>|null,now:number):r is Reading<T>=>
  r!==null&&now>=r.at&&now-r.at<=900000&&inCycle(r.value,now);
const row=(id:string,name:string,forYou:string,limit:string):AtlasFeatureRow=>({id:"credit-apify-"+id,name,on:null,forYou,limit,
  whoPays:"AskRigor’s owner, not individual research users."});
// Same row contract as #731; no new page, auth, route, user balance or outside-provider purchase.
export function apifyMonitorRows(s:MonitorSnapshot,now:number):AtlasFeatureRow[]{
  let capText="Unknown: current Apify usage cap or usage could not be verified.";
  if(fresh(s.limits,now)){
    const {cap,used,end}=s.limits.value;
    if(cap!==null&&used!==null){
      const c=decimalBig(cap),u=decimalBig(used),left=c>u?c-u:0n;
      capText=(left===0n?"Exhausted":left*5n<=c?"Low":"Available")+": $"+decimalText(left)+" remaining under the configured cap; "+
        money(used)+" used of "+money(cap)+". Observed "+when(s.limits.at)+". Cycle ends "+when(end)+".";
    }
  }
  let costs="Unknown: current reported monthly usage could not be verified.";
  if(fresh(s.month,now)&&s.month.value.cost!==null){
    costs="Reported monthly usage: "+money(s.month.value.cost)+". Observed "+when(s.month.at)+".";
    const v=s.variance;
    // The limits read precedes every run lookup and bounds the age of the entire poll.
    if(v&&v.read_at===String(s.month.at)&&fresh(s.limits,now)&&sameCycle(s.limits.value,s.month.value)){
      costs+=" Known same-cycle run subtotal: "+(v.known_run_usd===null?"unknown":money(v.known_run_usd))+
        "; partial difference: "+(v.variance_usd===null?"unknown":money(v.variance_usd))+". "+
        v.known_count+" known, "+v.unresolved_count+" unresolved, "+v.outside_count+" outside the cycle.";
    }else costs+=" Run reconciliation unknown or incomplete.";
  }
  return [
    row("limit","Credits: Apify",capText,"Provider-reported usage cap, not a prepaid balance. Check Apify billing before replenishing. Prototype freshness limit: 15 minutes; no automatic purchase."),
    row("reconciliation","Credits: Apify cost reconciliation",costs,"Reported usage after volume discounts and partial run attribution are not an invoice, not a prepaid balance, and not AskRigor user credits. Unresolved runs, cross-cycle costs, untracked costs and revisions can affect the difference.")
  ];
}
