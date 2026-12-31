import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { MCP_RESULT_MAX_BYTES } from "./config.js";
type Row = Record<string, unknown>;
const obj=(v:unknown):Row=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Row:{};
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.map(obj):[];
const omit=(r:Row,...keys:string[]):Row=>Object.fromEntries(Object.entries(r).filter(([k])=>!keys.includes(k)));
export type PostedTrialSelection={outcomes?:"all"|number[];events?:"serious"|"other";organ_system?:string;term_contains?:string;from?:number};
const CAUTION="Counts reported by the sponsor, not proven effects; AskRigor audited none of this. Groups can be periods or parts of a trial, one person can be in several, and follow-up can differ between groups. A missing row or cell is not zero. The paper and record are one trial; where they differ, say so.";
// Reserve room for outer call-record and app delivery directions.
const LIMIT=MCP_RESULT_MAX_BYTES-2000;
const directory=(o:Row,description:boolean):Row=>({number:o.number,type:o.type,title:o.title,time_frame:o.time_frame,unit:o.unit,measure_kind:o.measure_kind,row_count:o.row_count,...(description?{description:o.description}:{})});
const equal=(r:Row,o:Row,k:string)=>r.measure===o.title&&r.time_frame===o.time_frame&&r.description===o.description&&String(o.type).toLowerCase()+"_outcomes"===k;

/** Fit the rendered response; all or none outcome figures initially, complete selected rows on continuation. */
export function fittedPostedTrialResult(content:Row,selection:PostedTrialSelection,canContinue:boolean,buildResult:(body:Row,reading:string)=>CallToolResult,bytes:(result:CallToolResult)=>number):CallToolResult{
 const p=obj(content.posted_results),ae=obj(p.adverse_events), all=rows(p.outcomes), serious=rows(ae.serious_events), other=rows(ae.other_events);
 const base=omit(content,"posted_results"),reg=obj(base.registration),data=obj(base.data),keys=["primary_outcomes","secondary_outcomes","other_outcomes"];
 const regCount=keys.reduce((n,k)=>n+rows(reg[k]).length,0);
 const next=(request:PostedTrialSelection):Row=>canContinue?{next_later_inputs:request}:{};
 const counts={outcomes:all.length,serious_events:serious.length,other_events:other.length};
 const note=p.status==="none"?"No results section is posted in the record returned; this does not mean no harms.":p.status==="unavailable"?"Results flag set but no event table or outcome downloaded; their figures were not read.":"";
 const context=omit(p,"outcomes","adverse_events"),eventContext=omit(ae,"serious_events","other_events");
 const small={...omit(base,"registration","data","source_identity"),data:{nct_id:data.nct_id},source_identity:{}};
 const build=(b:Row,v:Row,r:Row,o:number,s:number,a:number,extra="")=>buildResult({...b,posted_results:{...v,counts,outcome_figures_not_shown:all.length-o,serious_event_rows_not_shown:serious.length-s,other_event_rows_not_shown:other.length-a,...r,caution:CAUTION,...(note?{status_note:note}:{})}},(p.status==="posted"?`part of the trial record read, ${o}/${all.length} posted outcomes with figures, ${s}/${serious.length} serious-event rows and ${a}/${other.length} other-event rows read, not audited${extra}`:"part of the trial record read, not its posted results, not audited")+(note?". "+note:""));
 const fit=(r:CallToolResult)=>bytes(r)<=LIMIT;
 function prefix(max:number,page:(n:number)=>CallToolResult):CallToolResult{
  let lo=0,hi=Math.max(0,max),best=page(0);
  while(lo<=hi){const n=Math.floor((lo+hi)/2),candidate=page(n);if(fit(candidate)){best=candidate;lo=n+1;}else hi=n-1;}
  return best;
 }
 const start=Math.max(1,selection.from??1)-1;
 const readMore=canContinue?{read_more:{outcomes:{outcomes:"all"},serious_events:{events:"serious"},other_events:{events:"other"},note:"Repeat fetch_clinical_trial for the same NCT with one of these later_inputs. Select outcomes by number, or events with exact organ_system and case-sensitive literal term_contains; follow from as shown. Each call re-fetches the current record; compare dates, outcome numbers and titles."}}:{};
 if(selection.outcomes!==undefined||selection.events!==undefined){
  const isOutcome=selection.outcomes!==undefined;
  const selected=isOutcome?all.filter(o=>selection.outcomes==="all"||(Array.isArray(selection.outcomes)&&selection.outcomes.includes(Number(o.number)))):(selection.events==="serious"?serious:other).filter(e=>(selection.organ_system===undefined||e.organ_system===selection.organ_system)&&(selection.term_contains===undefined||(typeof e.term==="string"&&e.term.includes(selection.term_contains))));
  const page=(n:number)=>{
   const shown=selected.slice(start,start+n),more=start+shown.length<selected.length,noFit=shown.length===0&&start<selected.length;
   return build(small,{...omit(context,"participant_flow"),...(isOutcome?{outcomes:shown}:{adverse_events:{...eventContext,[selection.events+"_events"]:shown}})},{selection:{...selection,from:start+1,matched:selected.length,shown:shown.length,...(more&&!noFit?next({...selection,from:start+shown.length+1}):{}),...(noFit?{limit:"A complete selected outcome or event row with its context cannot fit. No such row delivered; read the registry directly."}:{}),...(selected.length===0?{note:isOutcome?"No selected outcome number exists in the current record.":"No matching term in the sponsor's English coding words; this does not show the event did not happen."}:{}),...(start>=selected.length&&selected.length>0?{note:"This start is beyond the current matching list."}:{})},registration_not_shown:regCount,participant_flow_not_repeated:true,record_note:"Re-fetched current record; compare dates, outcome numbers and group labels before combining pages."},isOutcome?shown.length:0,selection.events==="serious"?shown.length:0,selection.events==="other"?shown.length:0,", selected page");
  };
  const r=prefix(selected.length-start,page);
  return fit(r)?r:build(small,{status:p.status},{incomplete:"Selected page context alone cannot fit; no selected figures delivered. Read the registry directly."},0,0,0);
 }
 // The cuts are applied in the specified order, with all outcome figures removed together.
 const first=(stage:number,offset:number,entries=all.length-offset)=>{
  const r={...reg},d={...data};
  let dedup=0,sites=0,refs=0;
  if(stage>=1&&p.status==="posted")for(const k of keys){
   if(!Array.isArray(r[k]))continue;
   const before=rows(r[k]),kept=before.filter(a=>!all.some(o=>equal(a,o,k)));
   dedup+=before.length-kept.length;r[k]=kept;
  }
  if(stage>=2&&r.sites!==undefined){sites=rows(obj(r.sites).listed).length;r.sites={...obj(r.sites),listed:[]};}
  if(stage>=3&&Array.isArray(d.references)){refs=Math.max(0,d.references.length-5);d.references=d.references.slice(0,5);}
  const shownOther=stage<4?other:[],figures=stage<5?all:[];
  const listed=all.slice(offset,offset+Math.max(0,entries)).map(o=>directory(o,stage<6));
  return build({...base,data:d,...(base.registration===undefined?{}:{registration:r})},{
   ...context,adverse_events:p.adverse_events==null?p.adverse_events:{...eventContext,other_events:shownOther},outcome_list:listed,outcomes:figures
  },{identical_registered_outcomes_not_repeated:dedup,listed_sites_not_shown:sites,references_not_shown:refs,
   outcome_list_coverage:{from:offset+1,shown:listed.length,not_shown:all.length-listed.length,descriptions_not_shown:stage>=6?all.length:all.length-listed.length,
   ...(offset+listed.length<all.length&&listed.length>0?next({from:offset+listed.length+1}):{})},...readMore},figures.length,0,shownOther.length);
 };
 if(start===0)for(let stage=0;stage<=6;stage++){const r=first(stage,0);if(fit(r))return r;}
 // Test fixed context BEFORE using offset, so all bare-from continuations consistently refer to
 // either the outcome directory or the oversized context sequence in the same record.
 const fixed=first(7,0,0);
 if(fit(fixed) && all.every((_,i)=>fit(first(7,i,1)))){
  const r=prefix(all.length-start,n=>first(7,start,n));
  if(Number(obj(obj(r.structuredContent?.posted_results).outcome_list_coverage).shown)>0||start>=all.length)return r;
 }
 // Mandatory context alone is oversized. Each piece is tagged by its path; no number of people
 // from a group on one page is a complete comparison. Retain differing registration too.
 const parts:Row[]=[];
 const add=(path:string,value:unknown):void=>{
  if(value===undefined)return;
  // Preserve whole labelled sections, tables, and rows whenever individually representable.
  // Only an intrinsically oversized section is decomposed by named field or array entry.
  if(Buffer.byteLength(JSON.stringify(value),"utf8") <= 14_000) { parts.push({path,value}); return; }
  if(Array.isArray(value)){value.forEach((v,i)=>add(`${path}[${i}]`,v));}
  else if(value!==null&&typeof value==="object"){for(const[k,v]of Object.entries(value as Row))add(`${path}.${k}`,v);}
  else if(typeof value==="string"){
   const chars=[...value];for(let i=0;i<chars.length;i+=1000)parts.push({path,text_from:i+1,text_length:chars.length,value:chars.slice(i,i+1000).join("")});
  }else parts.push({path,value});
 };
 // Apply the same reduction order to data already represented by the outcomes.
 const reduced={...reg};
 for(const k of keys)if(Array.isArray(reduced[k]))reduced[k]=rows(reduced[k]).filter(a=>!all.some(o=>equal(a,o,k)));
 const reducedData={...data};if(Array.isArray(reducedData.references))reducedData.references=reducedData.references.slice(0,5);
 if(reduced.sites!==undefined)reduced.sites={...obj(reduced.sites),listed:[]};
 add("posted_results.metadata",context.metadata);add("posted_results.design",context.design);
 add("posted_results.adverse_events",eventContext);add("posted_results.participant_flow",context.participant_flow);
 add("posted_results.limitations_and_caveats",context.limitations_and_caveats);
 add("posted_results.outcome_list",all.map(o=>directory(o,false)));
 add("record",reducedData);add("registration",reduced);
 const contextPage=(n:number)=>build(small,{status:p.status,context_parts:parts.slice(start,start+n)},{
  incomplete:"Mandatory trial context alone exceeds the reply limit. This is a page of context, not a complete comparison; read all applicable context before interpreting figures.",
  registration_not_shown:regCount,identical_registered_outcomes_not_repeated:regCount-keys.reduce((n,k)=>n+rows(reduced[k]).length,0),
  listed_sites_not_shown:rows(obj(reg.sites).listed).length,references_not_shown:Math.max(0,rows(data.references).length-5),
  outcome_list_descriptions_not_shown:all.length,context_page:{from:start+1,shown:n,of:parts.length,...(start+n<parts.length&&n>0?next({from:start+n+1}):{})},...readMore},0,0,0,", mandatory context incomplete");
 const r=prefix(parts.length-start,contextPage);
 return fit(r)?r:build(small,{status:p.status},{incomplete:"Mandatory context cannot fit; no comparison delivered. Read the registry directly."},0,0,0);
}
