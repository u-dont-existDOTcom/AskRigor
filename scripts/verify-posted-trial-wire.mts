import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { projectPostedTrialResults } from "../packages/sources/src/clinical-trial-posted-results.js";
import { fittedPostedTrialResult, type PostedTrialSelection } from "../apps/research-mcp/src/posted-trial-results.js";
import { clientResultBytes } from "../apps/research-mcp/src/tool-result.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

// The independent raw-cell verifier validates the full source projection. This second offline check
// verifies that complete rows on packed pages equal that projection and that every page fits.
// No real record, source value other than the specified target assertions, or contact is printed.
type Row = Record<string, unknown>;
const obj=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const arr=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const cost=(r:CallToolResult)=>clientResultBytes(r,true);
let failed=0;
for(const file of process.argv.slice(2)){
 const raw=JSON.parse(readFileSync(file,"utf8"));
 const source=projectPostedTrialResults(raw);
 const nct=String(raw.protocolSection.identificationModule.nctId);
 const base={provider:"clinicaltrials_gov",record_type:"clinical_trial",primary_identifier:nct,data:{nct_id:nct},source_identity:{},pagination:{returned:1,exhausted:true},posted_results:source};
 let maxBytes=0,rowsChecked=0,notFit=0,contextPages=0;
 const page=(selection:PostedTrialSelection)=>{
  const r=fittedPostedTrialResult(base,selection,true,(b,reading)=>({structuredContent:{...b,research_receipt:"rr1~clinical_trial_record~nct="+nct+"~placeholder"},content:[{type:"text",text:reading}]}),cost);
  maxBytes=Math.max(maxBytes,cost(r));
  if(cost(r)>MCP_RESULT_MAX_BYTES)failed++;
  return obj(r.structuredContent?.posted_results);
 };
 const first=page({});const initial=arr(first.outcomes);
 if(initial.length!==0&&initial.length!==source.outcomes.length)failed++;
 if(initial.length&&!same(initial,source.outcomes))failed++;
 for(let c=obj(first.context_page);typeof c.from==="number"&&typeof c.shown==="number"&&typeof c.of==="number";){
  contextPages++;
  if(c.shown===0){failed++;break;}
  if(c.from+c.shown>c.of)break;
  c=obj(page({from:c.from+c.shown}).context_page);
 }
 for(const outcome of source.outcomes){
  const result=page({outcomes:[outcome.number]}),shown=arr(result.outcomes);
  if(!shown.length){
   const expected:Row[]=[];
   outcome.classes.forEach((cls,i)=>{
    if(!cls.categories.length)expected.push({class_number:i+1,class_title:cls.title,denominators:cls.denominators,categories:[]});
    cls.categories.forEach((category,j)=>expected.push({class_number:i+1,class_title:cls.title,denominators:cls.denominators,category_number:j+1,category}));
   });
   outcome.analyses.forEach((analysis,j)=>expected.push({analysis_number:j+1,analysis}));
   let from=1;
   while(from<=expected.length){
    const r=from===1?result:page({outcomes:[outcome.number],from});
    const fragment=obj(r.outcome_fragment),parts=arr(fragment.parts);
    if(!parts.length){notFit++;break;}
    if(!same(parts,expected.slice(from-1,from-1+parts.length)))failed++;
    rowsChecked+=parts.length;from+=parts.length;
   }
   continue;
  }
  if(shown.length!==1||!same(shown[0],outcome))failed++;
  else rowsChecked++;
 }
 for(const kind of ["serious","other"] as const){
  const expected=kind==="serious"?source.adverse_events?.serious_events??[]:source.adverse_events?.other_events??[];
  let from=1;
  while(from<=expected.length){
   const result=page({events:kind,from});
   const shown=arr(obj(result.adverse_events)[kind+"_events"]);
   if(!shown.length){notFit++;break;}
   if(!same(shown,expected.slice(from-1,from-1+shown.length)))failed++;
   rowsChecked+=shown.length;from+=shown.length;
  }
 }
 // Required one-request targets: exact outcome, class title, posted cells and class denominator.
 const target=nct==="NCT01165177"?{number:15,title:"Grade 3 Fatigue, Overall",values:["241","46"],denoms:["4372","4376"]}:nct==="NCT00562484"?{number:10,title:"Grade 3 malaise",values:["67","24"],denoms:["10015","5005"]}:undefined;
 let reached: boolean|undefined;
 if(target){
  const got=arr(page({outcomes:[target.number]}).outcomes);
  const c=arr(obj(got[0]).classes).map(obj).find(c=>c.title===target.title);
  const cells=arr(obj(arr(c?.categories)[0]).cells).map(v=>Array.isArray(v)?String(v[1]):"");
  const denomSource=arr(c?.denominators).length?c?.denominators:obj(got[0]).denominators;
  const denom=arr(obj(arr(denomSource)[0]).cells).map(v=>Array.isArray(v)?String(v[1]):"");
  reached=target.values.every(v=>cells.includes(v))&&target.denoms.every(v=>denom.includes(v));
  if(!reached)failed++;
 }
 console.log(JSON.stringify({record:basename(file),rowsChecked,notFit,maxBytes,contextPages,...(reached===undefined?{}:{requiredTargetReached:reached})}));
}
console.log(JSON.stringify({differences:failed}));
if(failed)process.exitCode=1;
