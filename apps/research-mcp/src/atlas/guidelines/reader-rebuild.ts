// First-view presentation only. All selections and results come from existing rules.
import type { GuidelineEntry } from "./entry.js";
import { guidelineView, type Line } from "./view.js";
import { stepLinks } from "./derive.js";
export type ReaderView = ReturnType<typeof guidelineView>;
export const readerLine = (text:string, refs:string[]=[]):Line => ({text,refs:[...new Set(refs)]});
export const readerList = (items:string[]) => new Intl.ListFormat("en",{type:"conjunction"}).format([...new Set(items)]);
const groups=(e:GuidelineEntry)=>new Set((e.recordGaps??[]).map(g=>g.group));
export function firstResult(e:GuidelineEntry,v:ReaderView) {
  const setting=stepLinks(e,v.step);
  if(v.step===1) {
    const reasons=[...(setting.leaders.length?["a panel leader has a direct link"]:[]),
      ...(setting.majority?["more than half the members counted in the decision have direct links"]:[]),
      ...(setting.payers.length?["a funder stands to gain directly from the advice"]:[])];
    const why=readerList(reasons);
    return "Step 1 of 5. "+why.charAt(0).toUpperCase()+why.slice(1)+".";
  }
  if(v.step===2)return "Step 2 of 5. A member with a direct link is counted in the discussion or the decision.";
  if(v.step===3)return "Step 3 of 5. "+(setting.counted.length?"A member counted in the discussion or the decision has an indirect link":"A funder could benefit indirectly")+(setting.counted.length&&setting.payers.length?"; a funder could also benefit indirectly":"")+", and no direct link sets a worse step.";
  if(v.step===4)return "Step 4 of 5. Complete records show that members with direct or indirect links stayed out of both discussion and decision, none led the panel and no funder link counts.";
  if(v.step===5)return "Step 5 of 5. Complete records show no direct or indirect member or funder link.";
  const scope = !e.coverage.roster.complete && (v.result==="Link found, not placed"||v.result==="No related link found")?
    ", among the "+e.people.length+" panel "+(e.people.length===1?"member":"members")+" AskRigor could identify":"";
  return v.result+scope+". This is not a step.";
}
export function firstCompleteness(e:GuidelineEntry,v:ReaderView,short=false) {
  if(v.recordsComplete)return "Records complete.";
  const gs=groups(e);
  if(short) {
    const owners=[...(gs.has("maker")?["the maker’s"]:[]),...(gs.has("askrigor")?["AskRigor’s"]:[])];
    return "Records incomplete"+(owners.length?" (gaps: "+readerList(owners)+")":"")+".";
  }
  const owners=[...(gs.has("maker")?[e.issuer+"’s published records"]:[]),...(gs.has("askrigor")?["AskRigor’s checking"]:[])];
  return "Records incomplete."+(owners.length?" Gaps in "+readerList(owners)+".":"")+
    (gs.has("no public register")?" The US payment register does not cover some of the members; see the separate register-coverage gap below.":"");
}

// The same predicates that open a worse step give the reason for it.
export function firstOpenSteps(e:GuidelineEntry,v:ReaderView):Line[] {
  if(v.recordsComplete||v.step===1)return [];
  const refs=[...(e.recordGaps??[]).flatMap(g=>g.refs),...e.coverage.roster.refs,...e.coverage.funders.refs];
  if(!v.openStepReasons.length)return [readerLine("The recorded gaps leave no worse step open.",refs)];
  return v.openStepReasons.map(({step,conditions})=>readerLine("The gaps leave a worse result open: this could be step "+step+", because "+readerList(conditions)+".",refs));
}

export const DATE_MARK="counted because the dates were not published";
export const OVERLAP_MARK="counted because the declaration does not rule out an overlap";
type Counted=ReaderView["stepCounted"][number];
export function linkMarks(row:Pick<Counted,"undated"|"vague">) {
  return [...(row.undated?[DATE_MARK]:[]),...(row.vague?[OVERLAP_MARK]:[])];
}
function assumptionSummary(rows:Counted[]) {
  const counts = [[DATE_MARK,rows.filter(r=>r.undated).length],[OVERLAP_MARK,rows.filter(r=>r.vague).length]] as const;
  return counts.filter(([,n])=>n).map(([mark,n])=> n+" "+(n===1?"link is ":"links are ")+mark).join("; ");
}
const capital=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const resultWord=(step:number,result:string)=>step?"step "+step:result;
export function firstStepAssumptions(v:ReaderView):Line[] {
  if(!v.stepCounted.length)return [];
  const same=v.step===v.withoutStep&&v.result===v.withoutResult;
  return [readerLine(capital(assumptionSummary(v.stepCounted))+". Without "+(v.stepCounted.length===1?"it":"those links")+
    " the result would be "+(same?"the same: ":"")+resultWord(v.withoutStep,v.withoutResult)+".",
    [...v.stepCounted.flatMap(t=>t.refs),...v.withoutStepBasis.flatMap(t=>t.refs),...v.withoutUnplaced.flatMap(t=>t.refs)])];
}
export function firstCheckAssumptions(v:ReaderView):Line[] {
  if(!v.industryCounted.length)return [];
  const result=v.withoutIndustry==="Yes"?"Not true":v.withoutIndustry==="No"?"True":"Can't tell from the records checked";
  return [readerLine(capital(assumptionSummary(v.industryCounted))+". Without "+(v.industryCounted.length===1?"it":"those links")+
    " the first check would be "+(v.industry===v.withoutIndustry?"the same: ":"")+result+".",v.industryCounted.flatMap(t=>t.refs))];
}

import { SCALE, DIRECT_LINK_DEFINITION, INDIRECT_LINK_DEFINITION, ownershipRuleCopy } from "./reader-copy.js";
export const FIRST_SCALE = [
  ...SCALE.map((text,i)=>({key:"step-"+(i+1),text:"Step "+(i+1)+": "+text})),
  {key:"No step",text:"No step: the panel or the facts needed to assign a step are not established."},
  {key:"Link found, not placed",text:"Link found, not placed: a link is recorded but the missing facts prevent assigning a step."},
  {key:"No related link found",text:"No related link found: no direct or indirect link was found in the records checked, but incomplete records cannot establish step 5."},
];
export const firstScaleKey=(v:ReaderView)=>v.step?"step-"+v.step:v.result;
export const FIRST_SCALE_DEFINITIONS=[
  DIRECT_LINK_DEFINITION,INDIRECT_LINK_DEFINITION,
  "Counted in the decision means the member could decide unless a record establishes otherwise. The scale does not need to know the member’s individual vote; it can also count a member who stayed out of the decision but may have joined the discussion.",
  "Not placed means AskRigor found a link, but cannot use it to assign a step until the missing facts are known.",
];
