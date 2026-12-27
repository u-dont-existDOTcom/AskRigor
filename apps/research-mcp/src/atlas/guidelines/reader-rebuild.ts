// First-view presentation only. All selections and results come from existing rules.
import type { GuidelineEntry } from "./entry.js";
import { guidelineView, participation, memberDecisionFact, withdrawalCountingLine, majorityPopulation, type Line } from "./view.js";
import { derive, stepLinks } from "./derive.js";
export type ReaderView = ReturnType<typeof guidelineView>;
export const readerLine = (text:string, refs:string[]=[]):Line => ({text,refs:[...new Set(refs)]});
export const readerList = (items:string[]) => new Intl.ListFormat("en",{type:"conjunction"}).format([...new Set(items)]);
const groups=(e:GuidelineEntry)=>new Set((e.recordGaps??[]).map(g=>g.group));
// A result describes the observed or possible part actually played by a
// selected member. A stored withdrawal flag is not necessarily proof of
// a withdrawal from the final decision (see memberDecisionFact).
function memberResult(e:GuidelineEntry, members:Member[], level:"direct"|"indirect") {
  const subject="A member with "+(level==="direct"?"a direct":"an indirect")+" link";
  if(members.length===1){
    const p=members[0]!, kind=memberDecisionFact(e,p).kind;
    const discussion=p.leftDiscussion==="no"?"joined the discussion":"may have joined the discussion";
    if(kind==="required")return subject+" was required to withdraw from the decision but "+discussion+".";
    if(kind==="development")return subject+" withdrew from developing the advice but "+(p.leftDiscussion==="no"?"joined the discussion":"may have taken part in discussion or decision")+".";
    if(kind==="withdrawn")return subject+" left the decision but "+discussion+".";
    if(p.draftingExclusion)return subject+" was excluded from drafting but "+(kind==="recorded"?"took part in the decision":p.leftDiscussion==="no"?"joined the discussion":"may have taken part in discussion or decision")+".";
    if(kind==="not-deciding")return subject+" did not decide but "+discussion+".";
  }
  if(members.some(p=>memberDecisionFact(e,p).kind==="recorded"))return subject+" took part in the decision.";
  if(members.some(p=>p.leftDiscussion==="no"))return subject+" took part in the discussion.";
  return subject+" may have taken part in discussion or decision.";
}

export function firstResult(e:GuidelineEntry,v:ReaderView) {
  const setting=stepLinks(e,v.step);
  if(v.step===1) {
    const reasons=[...(setting.leaders.length?["a panel leader has a direct link"]:[]),
      ...(setting.majority?[decisionGroupWords(setting.linkedGroup)+" have direct links"]:[]),
      ...(setting.payers.length?["a funder stands to gain directly from the advice"]:[])];
    const why=readerList(reasons);
    return "Step 1 of 5. "+why.charAt(0).toUpperCase()+why.slice(1)+".";
  }
  if(v.step===2)return "Step 2 of 5. "+memberResult(e,setting.counted.map(m=>m.p),"direct");
  if(v.step===3)return "Step 3 of 5. "+(setting.counted.length?memberResult(e,setting.counted.map(m=>m.p),"indirect"):"A funder could benefit indirectly.")+(setting.counted.length&&setting.payers.length?" A funder could also benefit indirectly.":"");
  if(v.step===4)return "Step 4 of 5. Complete records show that members with direct or indirect links stayed out of both discussion and decision, none led the panel and no funder link counts.";
  if(v.step===5)return "Step 5 of 5. Complete records show no direct or indirect member or funder link.";
  if(v.result==="No step")return "No step: no panel member could be identified.";
  const scope = !e.coverage.roster.complete && (v.result==="Link found, not placed"||v.result==="No related link found")?
    (e.people.length===1?" for the only panel member":", among the "+e.people.length+" panel members")+" AskRigor could identify":"";
  return v.result+scope+". This is not a step.";
}
export function firstCompleteness(e:GuidelineEntry,v:ReaderView,short=false) {
  if(v.recordsComplete)return "Records complete.";
  const gs=groups(e);
  if(short) {
    const reasons=[...(gs.has("maker")?["missing maker records"]:[]),
      ...(gs.has("askrigor")?["records AskRigor could not check"]:[]),
      ...(gs.has("no public register")?["members outside US register coverage"]:[])];
    return "Records incomplete"+(reasons.length?" — "+readerList(reasons):"")+".";

  }
  const owners=[...(gs.has("maker")?[issuerPossessive(e)+" published records"]:[]),...(gs.has("askrigor")?["AskRigor’s checking"]:[])];
  return "Records incomplete."+(owners.length?" Gaps in "+readerList(owners)+".":"")+
    (gs.has("no public register")?" The US payment register does not cover some of the members; see the separate register-coverage gap below.":"");
}

// The same predicates that open a worse step give the reason for it.
export function distinctOpenConditions(conditions:string[]) {
  return conditions.filter(c=>!(
    c==="a funder's potential direct gain is unknown"&&conditions.includes("the funder's potential direct gain is not fully established")||
    c==="leader's links are not fully established"&&conditions.includes("the leader is not identified")||
    c==="the funder's potential direct gain is not fully established"&&conditions.includes("the funder is not identified")
  ));
}
// Translate the existing reason identifiers, not the underlying predicates.
// A missing population can open several steps; show that population once.
type OpenCondition = {kind:"question"; question:string} |
  {kind:"members"; subject:string} |
  {kind:"participation"};
export function openCondition(condition:string):OpenCondition {
  if(condition==="the leader is not identified")return {kind:"question",question:"whether an unidentified leader has a direct link"};
  if(condition==="the funder is not identified")return {kind:"question",question:"whether an unidentified funder stands to gain directly"};
  if(condition.includes("leader")&&condition.includes("links"))return {kind:"question",question:"whether a leader has a direct link"};
  if(condition.includes("funder")&&condition.includes("direct gain"))return {kind:"question",question:"whether a funder stands to gain directly"};
  if(condition==="recorded or not-placed links leave a direct-link majority possible")return {kind:"question",question:"whether recorded or unplaced links establish a direct-link majority among members counted as able to decide"};
  for(const suffix of [" could form a direct-link majority with direct or not-placed links"," could have direct links and have taken part"," could have indirect links and have taken part"]){
    if(condition.endsWith(suffix))return {kind:"members",subject:condition.slice(0,-suffix.length)};
  }
  if(condition==="a participating member has a possible direct link"||condition==="a member who took part or could have taken part has a possible indirect link")return {kind:"participation"};
  if(condition.includes("funder")&&condition.includes("indirect benefit"))return {kind:"question",question:"whether a funder could benefit indirectly"};
  throw new Error("Unmapped possible-step condition: "+condition);
}
const orList=(items:string[])=>new Intl.ListFormat("en",{type:"disjunction"}).format(items);
export function missingMemberRecords(subject:string) {
  if(subject==="members with unread declarations")return "Unread declarations";
  if(subject==="unidentified members or members with unread declarations")return "Records for unidentified members and declarations not yet read";
  return "Missing records for "+subject;
}
function memberPossibilities(steps:readonly number[]) {
  // Steps 1 and 2 both come from direct links; only how many of the counted members have them differs.
  if(steps.includes(1)&&steps.includes(2))return "direct links (step 1 if most members counted as able to decide have them, otherwise step 2)"+
    (steps.includes(3)?" or indirect links (step 3)":"")+" for members who took or may have taken part";
  const paths:string[]=[];
  if(steps.includes(1))paths.push("direct links for most members counted as able to decide (step 1)");
  const links=[...(steps.includes(2)?["direct links (step 2)"]:[]),...(steps.includes(3)?["indirect links (step 3)"]:[])];
  if(links.length)paths.push(orList(links)+" for members who took or may have taken part");
  return orList(paths);
}
// Each group retains its activating step(s). Shared missing records are
// never emitted twice just because they could change more than one step.
export function openStepGroups(v:ReaderView) {
  const questions=new Map<number,Set<string>>();
  const members=new Map<string,Set<number>>();
  const participation=new Set<number>();
  for(const {step,conditions} of v.openStepReasons)for(const condition of distinctOpenConditions(conditions)){
    const gap=openCondition(condition);
    if(gap.kind==="question"){
      if(!questions.has(step))questions.set(step,new Set());
      questions.get(step)!.add(gap.question);
    }else if(gap.kind==="members"){
      if(!members.has(gap.subject))members.set(gap.subject,new Set());
      members.get(gap.subject)!.add(step);
    }else participation.add(step);
  }
  return [
    ...Array.from(questions,([step,qs])=>({steps:[step],text:"Not known: "+readerList([...qs])+(qs.size===1?". If so, step "+step+" could apply.":". "+(qs.size===2?"Either could mean":"Any could mean")+" step "+step+".")})),
    ...Array.from(members,([subject,steps])=>({steps:[...steps],text:missingMemberRecords(subject)+" could reveal "+memberPossibilities([...steps])+"."})),
    ...(participation.size?[{steps:[...participation],text:"A recorded link for a member who took or may have taken part could be "+orList([...participation].map(step=>step===2?"direct (step 2 possible)":"indirect (step 3 possible)"))+"."}]:[]),
  ];
}
export function firstOpenSteps(e:GuidelineEntry,v:ReaderView):Line[] {
  if(v.recordsComplete&&!v.openSteps.length||v.step===1)return [];
  const refs=[...(e.recordGaps??[]).flatMap(g=>g.refs),...e.coverage.roster.refs,...e.coverage.funders.refs];
  if(!v.openStepReasons.length)return [readerLine("The recorded gaps leave no worse step open.",refs)];
  return openStepGroups(v).map(group=>readerLine(group.text,refs));
}

import { DATE_MARK, OVERLAP_MARK, specificLinkKind, conciseLinkKind } from "./reader-copy.js";
export { DATE_MARK, OVERLAP_MARK };
type Counted=ReaderView["stepCounted"][number];
export function linkMarks(row:Pick<Counted,"undated"|"vague">) {
  return [...(row.undated?[DATE_MARK]:[]),...(row.vague?[OVERLAP_MARK]:[])];
}
function assumptionSummary(rows:Counted[]) {
  const counts = [[DATE_MARK,rows.filter(r=>r.undated).length],[OVERLAP_MARK,rows.filter(r=>r.vague).length]] as const;
  const both=rows.filter(r=>r.undated&&r.vague).length;
  return counts.filter(([,n])=>n).map(([mark,n])=> n+" "+(mark===OVERLAP_MARK&&both===n?"of those ":"")+(n===1?(mark===OVERLAP_MARK&&both===n?"links is ":"link is "):"links are ")+mark+(mark===OVERLAP_MARK&&both&&both!==n?" ("+both+" also counted for dates)":"")).join("; ");
}
const capital=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const resultWord=(step:number,result:string)=>step?"step "+step:result==="No step"?"No step: no panel member could be identified":result;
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

import { SCALE, DIRECT_LINK_DEFINITION, INDIRECT_LINK_DEFINITION, ownershipRuleCopy, REPORTING_YEARS, issuerPossessive } from "./reader-copy.js";
export const FIRST_SCALE = [
  ...[
    "A leader has a direct link, a funder stands to gain directly, or a majority counted in the decision have direct links.",
    "A member with a direct link took or could have taken part in discussion or decision.",
    "A funder could benefit indirectly, or a member counted in discussion or decision has an indirect link; neither step 1 nor 2 applies.",
    "Complete records show all members with direct or indirect links stayed out of discussion and decision; none led the panel and no funder link counts.",
    "Complete panel and funder records show no direct or indirect link.",
  ].map((text,i)=>({key:"step-"+(i+1),text:"Step "+(i+1)+": "+text})),
  {key:"No step",text:"No step: no panel member could be identified."},
  {key:"Link found, not placed",text:"Link found, not placed: a link is recorded but the missing facts prevent assigning a step."},
  {key:"No related link found",text:"No related link found: no direct or indirect link was found in the records checked, but incomplete records cannot establish step 5."},
];
export const firstScaleKey=(v:ReaderView)=>v.step?"step-"+v.step:v.result;
export const FIRST_SCALE_DEFINITIONS=[
  DIRECT_LINK_DEFINITION,INDIRECT_LINK_DEFINITION,
  "The scale counts eligible members unless records rule them out; counted does not mean voted. Discussion can also count.",
  "Not placed: missing facts prevent classifying a link. Not counted: the rules exclude the recorded link.",
];

import type { Member, Tie } from "./entry.js";
import { countedInDecision, decisionGroup, decisionGroupWords, isEarlierStance, linkOutcome, participated, possibleLevels, possibleOpenLevels, unresolvedKindLevels, tieLevel } from "./derive.js";
import { anonymousText, basisLabel, memberCount, participationFacts, readerMoves, futureLevels, readerRowCompanies, readerTally, readerTable, readerWords } from "./reader-first.js";
import { datesInWords, votingRuleApplies } from "./view.js";
export type EvidenceRow={p:Member;t:Tie};
type EvidenceGroup={rows:EvidenceRow[];kind:string;source:string;outcome:ReturnType<typeof linkOutcome>};
const unique=<T>(xs:T[])=>[...new Set(xs)];
const allLinks=(e:GuidelineEntry)=>e.people.flatMap(p=>p.ties.filter(t=>!isEarlierStance(t)).map(t=>({p,t})));
const sameRecord=(r:EvidenceRow,record:{person:string;payer:string;purpose:string;refs:string[]})=>
  r.p.name===record.person&&r.t.payer===record.payer&&r.t.purpose===record.purpose&&r.t.refs.some(ref=>record.refs.includes(ref));
export function firstEvidence(e:GuidelineEntry,v:ReaderView) {
  const selected=stepLinks(e,v.step);
  const rows=allLinks(e);
  const setting=selected.counted.flatMap(({p,ties})=>ties.map(t=>({p,t})));
  const unresolved=rows.filter(r=>!v.step&&v.result==="Link found, not placed"&&v.unplaced.some(t=>sameRecord(r,t)));
  const other=rows.filter(r=>![...setting,...unresolved].some(s=>s.t===r.t&&s.p===r.p));
  return {selected,setting,unresolved,other};
}
function groupsFor(e:GuidelineEntry,v:ReaderView,rows:EvidenceRow[]):EvidenceGroup[] {
  // Reuse the very same grouping partition as the full table, filtering to the reason.
  return readerTable(e,v.step).flatMap(g=>{
    const used=g.rows.filter(r=>rows.some(s=>s.p===r.p&&s.t===r.t));
    return used.length?[{rows:used,kind:g.kind,source:basisLabel(e,used[0]!.p,used[0]!.t),outcome:g.outcome}]:[];
  });
}
const peopleIn=(rows:EvidenceRow[])=>memberCount("members represented by these links",rows.map(r=>r.p));
function groupNames(e:GuidelineEntry,rows:EvidenceRow[],limit?:number) {
  const c=readerRowCompanies(e,rows), names=unique([...c.related,...c.unrelated,...c.unknown,...c.nonCompany,...c.nonHealth]);
  const shown=limit?names.slice(0,limit):names;
  return [readerList(shown)+(limit&&names.length>limit?" and "+(names.length-limit)+" more":""),...(c.unnamed?[c.unnamed===1?"organisation unnamed":c.unnamed+" records with unnamed organisations"]:[]),...(c.additional?["additional organisations unnamed"]:[])].filter(Boolean).join("; ")||"no organisation named";
}
export function readerDateLabel(t:Tie) {
  const dates=t.kind==="employer"?t.dates.replace(/dates of payments absent/giu,"dates of funding absent"):t.dates;
  return t.provenance==="register"?dates.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/gu,(all,m,d,y)=>Number(m)<=12&&Number(d)<=31?datesInWords(y+"-"+m.padStart(2,"0")+"-"+d.padStart(2,"0")):all):dates;
}
function dateText(rows:EvidenceRow[]) {
  // Read only date tokens from designated date fields. Keep nonstandard source
  // wording verbatim for small groups. Never treat a report date as a payment date.
  const labels=unique(rows.map(({t})=>readerDateLabel(t)));
  const dateLabels=unique(rows.flatMap(({t})=>(t.payments??[]).flatMap(p=>p.date?[p.date]:[])));
  const iso=unique([...dateLabels,...labels.flatMap(d=>[...d.matchAll(/\b(?:19|20)\d{2}-\d{2}-\d{2}\b/gu)].map(m=>m[0]))]
    .flatMap(d=>{
      if(/^\d{4}-\d{2}-\d{2}$/u.test(d))return [d];
      const match=/^(\d{1,2}) ([A-Za-z]+) (\d{4})$/u.exec(d);
      const month=match?["January","February","March","April","May","June","July","August","September","October","November","December"].indexOf(match[2]!):-1;
      return match&&month>=0?[match[3]+"-"+String(month+1).padStart(2,"0")+"-"+match[1]!.padStart(2,"0")]:[];
    })).sort();
  const formatted=iso.length?[iso.length===1?datesInWords(iso[0]!):datesInWords(iso[0]!)+" to "+datesInWords(iso.at(-1)!)]:[];
  if(rows.every(({t})=>t.provenance==="register")&&iso.length)return formatted.join("; ");
  const printedYears=unique(labels.flatMap(d=>[...d.matchAll(/\b(?:19|20)\d{2}\b/gu)].map(m=>m[0])));
  if(labels.length>1&&printedYears.length===1&&labels.every(d=>/dates? (?:absent|not (?:given|supplied))/iu.test(d)&&/report|disclos/iu.test(d)))return "reported in "+printedYears[0]+"; dates absent";
  if(labels.length<=5)return labels.map(d=>datesInWords(d).replace(/[.]+$/u,"")).join("; ");
  const years=unique(labels.flatMap(d=>[...d.matchAll(/\b(?:19|20)\d{2}\b/gu)].map(m=>m[0]))).sort();
  return [...(years.length?["record-date years "+years[0]+(years.length===1?"":" to "+years.at(-1))]:[]),"exact date labels in the full table"].join("; ");
}
function kindWords(rows:EvidenceRow[]) {
  const t=rows[0]!.t;
  const specific=unique(rows.map(({t})=>specificLinkKind(t)));
  if(specific.length===1&&specific[0])return specific[0];
  if(t.kind==="personal"){
    const known=specific.filter((x):x is string=>!!x);
    return "personal payments or benefits"+(known.length?", including "+readerList(known):"");
  }
  if(t.kind==="employer")return "workplace funding";
  if(t.kind==="study")return "a recorded study role";
  if(t.kind==="ownership")return readerList(rows.map(({t})=>specificLinkKind(t)??"company interest, exact kind not established"));
  return readerList(rows.map(({t})=>conciseLinkKind(t)));
}

function reportingNote(t:Tie):Line[] {
  return t.readerReportingNote?[readerLine(t.readerReportingNote.text,t.readerReportingNote.refs)]:[];
}
function kindUncertainty(t:Tie):Line[] {
  const fact=t.kindUnestablished;
  if(!fact)return [];
  const kinds=unresolvedKindLevels(t);
  const branches=fact.fact==="study leadership"?
    [kinds.includes("indirect")?"Coauthorship alone would be indirect within reporting years.":"",kinds.includes("direct")?"Leading or running it would be direct.":""]:
    [kinds.includes("direct")?"Personal payment from a related-product company would be direct (step 2 possible).":"",kinds.includes("indirect")?"Workplace or research-only funding would be indirect (could set step 3 if steps 1–2 do not apply).":""];
  return [readerLine((fact.fact==="study leadership"?"Coauthorship is recorded; who led or ran the trial is not established.":"Collaboration declared; recipient unknown.")+" "+branches.filter(Boolean).join(" ")+" "+fact.settlingRecord.text,[...fact.readRefs,...fact.settlingRecord.refs])];
}
export function readerLinkNotes(e:GuidelineEntry,v:ReaderView,rows:EvidenceRow[]):Line[] {
  const records=[...v.stepCounted,...v.industryCounted];
  return rows.flatMap(r=>{
    const counted=records.filter(record=>sameRecord(r,record));
    const undated=counted.some(m=>m.undated),vague=counted.some(m=>m.vague);
    const kindNotes=[...kindUncertainty(r.t),...reportingNote(r.t)];
    if(!undated&&!vague)return kindNotes;
    const {t}=r;
    const mark=readerList(linkMarks({undated,vague}));
    const window=undated&&t.declarationTiming?.window==="wider"?" The declaration covers a longer period than the reporting years.":
      undated&&t.declarationTiming?.window==="past decision"?" The period covered by the declaration extends past the decision.":"";
    const overlap=vague?" "+(t.ownership?.personalStake==="yes"?"A personal stake is recorded. ":"A personal stake is unknown. "):"";
    return [...kindNotes,readerLine((rows.length===1?"This link":groupNames(e,[r]))+": "+mark+"."+window+overlap,[...t.refs,...(t.ownership?.publicRecord.refs??[])])];
  });
}
function compactLinkNotes(e:GuidelineEntry,v:ReaderView,rows:EvidenceRow[]) {
  if(rows.some(r=>r.t.kindUnestablished||r.t.readerReportingNote))return readerLinkNotes(e,v,rows);
  const notes=readerLinkNotes(e,v,rows);
  // Marks with distinct sources/window/ownership facts remain distinct. For
  // multi-link groups of the same kind, the exact count accompanies the mark.
  if(notes.length<=1)return notes;
  const records=[...v.stepCounted,...v.industryCounted];
  const selected=rows.filter(r=>records.some(m=>sameRecord(r,m)));
  const exceptional=selected.filter(r=>r.t.declarationTiming?.window==="wider"||r.t.declarationTiming?.window==="past decision"||records.some(m=>sameRecord(r,m)&&m.vague));
  const routine=selected.filter(r=>!exceptional.includes(r));
  return [...(routine.length?[readerLine(routine.length+" links in this group: "+DATE_MARK+".",routine.flatMap(r=>r.t.refs))]:[]),...readerLinkNotes(e,v,exceptional)];
}
function groupDescription(e:GuidelineEntry,g:EvidenceGroup,limit?:number,showOutcome=false):Line {
  const p=peopleIn(g.rows), first=g.rows[0]!, t=first.t;
  const descriptions=unique(g.rows.flatMap(({t})=>t.kindUnestablished ? [] : t.kind==="study"||t.kind==="ownership"&&!t.readerKind||t.kind==="other"||t.kind==="employer" ? [t.readerDescription??t.purpose]:[]));
  const activity = descriptions.length&&g.rows.length<=3&&(!showOutcome||t.kind==="study"||t.kind==="ownership"||t.kind==="other"&&descriptions.every(d=>d.split(/\s+/u).length<=35))?" "+descriptions.map(d=>capital(d).replace(/[.]+$/u,"")+".").join(" "):"";
  const role=!showOutcome&&p.numerator===1&&g.rows.every(r=>r.p===first.p)&&!/^Named /u.test(first.p.role)&&!e.people.every(m=>m.role===first.p.role)?", "+first.p.role:"";
  const phrase=p.numerator+" "+(p.numerator===1?"member":"members")+role+": "+kindWords(g.rows)+" ("+groupNames(e,g.rows,limit)+").";
  const dates=dateText(g.rows);
  const companies=readerRowCompanies(e,g.rows);
  const mixedProducts=g.rows.every(({t})=>t.kind==="personal")&&companies.related.length>0&&(companies.unknown.length>0||companies.unrelated.length>0||companies.unnamed>0||companies.additional)?" Some payers have related products; the relationship or subject is not established for every listed payer.":"";
  const unrelated=showOutcome&&g.outcome.level==="unknown"&&companies.unrelated.length>0&&!companies.related.length&&!companies.unknown.length&&!companies.unnamed&&!companies.additional&&!companies.nonCompany.length&&!companies.nonHealth.length?" Recorded products unrelated to this advice.":"";
  return readerLine(phrase+mixedProducts+unrelated+activity+(dates?" Dates: "+dates+".":"")+" Source: "+g.source+"."+(showOutcome?" "+g.outcome.sentence:""),g.rows.flatMap(({p,t})=>[...p.refs,...t.refs]));
}
function reasonGroups(e:GuidelineEntry,v:ReaderView,rows:EvidenceRow[]):Line[] {
  const groups=groupsFor(e,v,rows);
  if(groups.length<=3)return groups.flatMap(g=>[groupDescription(e,g),...compactLinkNotes(e,v,g.rows)]);
  const kinds=unique(rows.map(r=>r.t.kind));
  return kinds.flatMap(kind=>{
    const same=rows.filter(r=>r.t.kind===kind), sub=groupsFor(e,v,same);
    const p=peopleIn(same);
    return [readerLine(p.numerator+" "+(p.numerator===1?"member":"members")+": "+kindWords(same)+" ("+groupNames(e,same,3)+"). Dates: "+dateText(same)+". Sources: "+readerList(sub.map(g=>g.source))+".",same.flatMap(({t})=>t.refs)),...compactLinkNotes(e,v,same)];
  });
}
export function possibleLinkSteps(e:GuidelineEntry,v:ReaderView,r:EvidenceRow,allMoves=readerMoves(e,v)) {
  const recorded=v.unplaced.find(t=>sameRecord(r,t));
  const level=tieLevel(r.t);
  const levels=unique([...(recorded?.levels??possibleLevels(r.t)),...futureLevels(r.t).filter(l=>l!=="none")]);
  const moves=allMoves.filter(m=>m.rows.some(x=>x.p===r.p&&x.t===r.t));
  const steps=new Set<number>();
  const candidate=(p:Member)=>p.ties.some(t=>tieLevel(t)==="direct"||possibleOpenLevels(t).includes("direct"))||p.declarationRead!=="yes";
  const majorityPossible=decisionGroup(e,candidate,true).maximum>decisionGroup(e,()=>true).total/2;
  if(levels.includes("direct")) {
    if(moves.some(m=>m.step===1)&&(r.p.chair||countedInDecision(r.p)&&majorityPossible))steps.add(1);
    if(participated(r.p)&&moves.some(m=>m.step===2))steps.add(2);
  }
  if(levels.includes("indirect")&&participated(r.p)&&moves.some(m=>m.step===3))steps.add(3);
  if((levels.length||level==="direct"||level==="indirect")&&!r.p.chair&&moves.some(m=>m.step===4))steps.add(4);
  return [...steps].sort();
}
function possibleWords(e:GuidelineEntry,v:ReaderView,rows:EvidenceRow[]) {
  rows=rows.filter(r=>!r.t.kindUnestablished);
  if(!rows.length)return "";
  const moves=readerMoves(e,v);
  const steps=unique(rows.flatMap(r=>possibleLinkSteps(e,v,r,moves))).sort();
  const participatingSteps=steps.filter(s=>s!==4);
  const directFacts=unique(rows.filter(r=>possibleLinkSteps(e,v,r,moves).some(s=>s===1||s===2)).map(r=>{
    const t=r.t;
    return t.kind==="personal"?"a related-company personal payment within reporting years":
      t.kind==="ownership"?"a qualifying company ownership link":
      t.kind==="study"?"a role leading or running a study used as evidence":"a direct link";
  }));
  const indirectFacts=unique(rows.filter(r=>possibleLinkSteps(e,v,r,moves).includes(3)).map(r=>{
    const t=r.t;
    return t.kind==="personal"?"an other-health-product payment within reporting years":
      t.kind==="employer"?"workplace funding within reporting years":
      t.kind==="other"?"a related role within reporting years":"an indirect link";
  }));
  const branches=[
    ...(participatingSteps.some(s=>s===1||s===2)?[capital(readerList(directFacts))+" could contribute to "+readerList(participatingSteps.filter(s=>s===1||s===2).map(s=>s===1?"step 1 with a direct-linked leader or majority":"step 2"))+"."]:[]),
    ...(participatingSteps.includes(3)?[capital(readerList(indirectFacts))+" could contribute to step 3."]:[]),
  ];
  if(steps.includes(4))branches.push("Step 4 needs complete records and withdrawal from discussion and decision.");
  return branches.length?" "+branches.join(" "):" These links cannot change the current step on their own.";
}
export function firstReporting(e:GuidelineEntry,v:ReaderView):Line[] {
  const {setting}=firstEvidence(e,v);
  const selected=peopleIn([...setting,...allLinks(e).filter(r=>v.industryCounted.some(m=>sameRecord(r,m)))]).members;
  const rules:Line[]=[];
  const roster=e.coverage.roster.refs;
  if(v.stepCounted.some(r=>r.undated)||v.industryCounted.some(r=>r.undated))
    rules.push(readerLine("The rule counts an undated declaration within reporting years unless ruled out; dates are not confirmed. Dated links need evidence of overlap.",[...v.stepCounted.flatMap(r=>r.refs),...v.industryCounted.flatMap(r=>r.refs)]));
  if(selected.some(p=>countedInDecision(p)&&!(p.decided==="yes"&&p.leftDecision==="no")&&(v.step===1||p.leftDiscussion!=="no")))
    rules.push(readerLine("A listed member with decision participation unknown counts as able to decide, not as known to have voted.",roster));
  for(const p of selected.filter(p=>p.leftDecision==="yes"&&p.leftDiscussion!=="yes")) {
    const text=withdrawalCountingLine(e,p);
    if(!rules.some(l=>l.text===text))rules.push(readerLine(text,[...roster,...p.refs]));
  }
  return [...rules,readerLine("Reporting years: "+e.period,v.reportingPeriod.refs)];
}
export function firstWho(e:GuidelineEntry,v:ReaderView):Line[] {
  const {selected,setting,unresolved,other}=firstEvidence(e,v);
  const out:Line[]=[];
  const refs=(rows:EvidenceRow[])=>rows.flatMap(({p,t})=>[...p.refs,...t.refs]);
  const add=(text:string,rs:EvidenceRow[]=[])=>out.push(readerLine(text,refs(rs)));
  const all=allLinks(e);
  if(!e.coverage.roster.complete) {
    out.push(readerLine(e.coverage.roster.reason,e.coverage.roster.refs));
    add("AskRigor could identify "+e.people.length+" panel "+(e.people.length===1?"member":"members")+".");
  }
  if(v.step===1) {
    const leaders=setting.filter(r=>r.p.chair);
    const majority=setting.filter(r=>countedInDecision(r.p));
    if(leaders.length){add("A panel leader has a direct link.",leaders);out.push(...reasonGroups(e,v,leaders));}
    if(selected.majority){
      add("A majority has direct links: "+decisionGroupWords(selected.linkedGroup)+"."+(majorityPopulation(e)?" "+majorityPopulation(e):""),majority);
      out.push(...reasonGroups(e,v,majority));
      const distinct=peopleIn(majority).numerator;
      add("These links belong to "+distinct+" different listed members; "+(majority.some(r=>r.p.chair)?"a leader is among them":"no leader is among them")+".",majority);
    }
  } else if(setting.length) {
    const count=peopleIn(setting).numerator, level=v.step===2?"direct":v.step===3?"indirect":"direct or indirect";
    add(count+" of "+e.people.length+" "+(e.coverage.roster.complete?"listed":"identified")+" panel "+(e.people.length===1?"member":"members")+(count===1?" has":" have")+" "+(setting.length===1?(level==="indirect"?"an ":"a "):"")+level+" "+(setting.length===1?"link that sets":"links that set")+" the step.",setting);
    out.push(...reasonGroups(e,v,setting));
    const gs=groupsFor(e,v,setting); if(gs.reduce((n,g)=>n+peopleIn(g.rows).numerator,0)>count)add("Groups overlap; the total counts each member once.",setting);
  } else if(unresolved.length) {
    const p=peopleIn(unresolved).numerator;
    add(p+" of "+e.people.length+" "+(e.coverage.roster.complete?"listed":"identified")+" members "+(p===1?"has a link":"have links")+" AskRigor could not place.",unresolved);
    for(const g of groupsFor(e,v,unresolved)) {
      const l=groupDescription(e,g,undefined,true);
      out.push(readerLine(l.text+possibleWords(e,v,g.rows),l.refs),...g.rows.flatMap(r=>[...kindUncertainty(r.t),...reportingNote(r.t)]));
    }
  } else if(!selected.payers.length) {
    if(e.people.length) {
      const unread=e.people.some(p=>p.declarationRead!=="yes");
      const members=e.people.length===1
        ? "the identified member"+(unread?", whose declaration AskRigor has not read":"")
        : "the "+e.people.length+(unread?(e.coverage.roster.complete?" listed members":" identified members"):" members checked");
      add("AskRigor found no direct or indirect link in the records checked for "+members+"."+(unread&&e.people.length>1?" AskRigor has not read every member’s declaration.":"")+(e.coverage.roster.complete?"":" This does not establish that the panel had no links."));
    }
    else add("AskRigor could not identify the panel members.");
  }
  for(const p of selected.payers)out.push(readerLine(p.name+": "+(v.step===1?"the funder stands to gain directly":"the funder could benefit indirectly")+". "+p.control,p.refs));
  const countedPeople=peopleIn([...setting,...unresolved]).members;
  if(countedPeople.length===1&&!(e.people.every(p=>p.leftDiscussion===countedPeople[0]!.leftDiscussion&&p.leftDecision===countedPeople[0]!.leftDecision&&p.decided===countedPeople[0]!.decided)))out.push(readerLine("What the member did: "+participation(e,countedPeople[0]!),countedPeople[0]!.refs));
  for(const p of countedPeople)if(p.leftDecision==="yes"&&p.recusal&&memberDecisionFact(e,p).kind!=="development")out.push(readerLine(p.recusal,p.refs));
  // Report participation across the whole roster, not just the selected links.
  const participationLines=participationFacts(e,e.people,e.coverage.roster.complete?"listed member":"identified member");
  out.push(...(e.votingRule?.tally?participationLines.slice(0,1):participationLines));
  for(const p of e.people)if(p.draftingExclusion)out.push(readerLine(p.draftingExclusion.text,p.draftingExclusion.refs));
  if(e.votingRule){
    out.push(readerLine(e.votingRule.text,e.votingRule.refs));
    const affected=memberCount("members whose declared financial links may be covered by the voting rule",e.people,p=>votingRuleApplies(e,p));
    if(affected.numerator)out.push(readerLine("Voting restrictions may cover "+affected.numerator+" "+(affected.numerator===1?"member":"members")+" with financial links.",e.votingRule.refs));
  }
  if(e.votingRule?.tally)out.push(readerLine("Votes: "+e.votingRule.tally.for+" for, "+e.votingRule.tally.against+" against. Individual voters unknown.",e.votingRule.tally.refs));
  const without=memberCount("members with no recorded link",e.people,p=>!all.some(r=>r.p===p));
  if(without.numerator&&all.length)out.push(...readerTally(e).lines.slice(2));
  if(other.length) {
    const grouped=groupsFor(e,v,other);
    if(other.some(r=>countedPeople.includes(r.p)))add("Some other links involve the result-setting members.");
    if(grouped.length<=3)for(const [i,g] of grouped.entries()){
      const l=groupDescription(e,g,undefined,true);
      out.push(readerLine((i===0?"Other recorded links: ":"")+l.text+(g.outcome.level==="unknown"?possibleWords(e,v,g.rows):""),l.refs),...g.rows.flatMap(r=>reportingNote(r.t)));
    }else{
      const classes=["direct","indirect","unknown","none"] as const;
      const items=classes.flatMap(k=>{
        const rs=other.filter(r=>tieLevel(r.t)===k);
        if(!rs.length)return [];
        return [rs.length+" "+(rs.length===1?"link":"links")+" ("+peopleIn(rs).numerator+" "+(peopleIn(rs).numerator===1?"member":"members")+") "+(k==="unknown"?"not placed":k==="none"?"not counted":k+" but not setting this step")+(k==="unknown"?". "+possibleWords(e,v,rs).trim().replace(/\.$/u,""):"")];
      });
      add("Other recorded links: "+items.join("; ")+".",other);
    }
    out.push(...other.flatMap(r=>kindUncertainty(r.t)));
    if(grouped.length>3)out.push(...other.flatMap(r=>reportingNote(r.t)));
  } else if(setting.length||unresolved.length)add("AskRigor found no other link in the records checked.");
  const checkOnly=all.filter(r=>v.industryCounted.some(m=>sameRecord(r,m))&&!setting.some(x=>x.p===r.p&&x.t===r.t));
  if(checkOnly.length)out.push(readerLine("Other links counted under the first check’s date rule:",refs(checkOnly)),...compactLinkNotes(e,v,checkOnly));
  const excluded=selected.members.filter(m=>!selected.counted.some(c=>c.p===m.p));
  if(v.step===1&&selected.majority&&excluded.length)add(excluded.length+" further listed "+(excluded.length===1?"member has a direct link":"members have direct links")+" but "+(excluded.length===1?"is":"are")+" not counted in the step 1 decision majority. "+excluded.map(m=>"What the member did: "+participation(e,m.p)).join(" "),excluded.flatMap(m=>m.ties.map(t=>({p:m.p,t}))));
  return [...out,...firstReporting(e,v)];
}

// The full earlier-position evidence stays in the first view; names of listed
// members are replaced with their recorded roles. No inference of a position
// from a society role, or of a vote from a possible member role.
export function firstEarlier(e:GuidelineEntry,v:ReaderView):Line[] {
  const replace=(text:string)=>[...e.people].sort((a,b)=>b.name.length-a.name.length).reduce((s,p)=>s.replaceAll(p.name,p.role),text);
  const lines=v.earlierLines.map(l=>readerLine(replace(l.text).replace(/^0 members with an established earlier position/u,"No member’s earlier position was established"),l.refs));
  if(!e.issuerEarlierDirection){
    const text=e.issuerPrior.status==="yes"?"An earlier recommendation by "+e.issuer+" is recorded, but its direction on this advice is not established.":
      e.issuerPrior.status==="no"?"No earlier recommendation by "+e.issuer+" was found in the records checked.":"Whether "+e.issuer+" had given this advice before is not established.";
    const i=lines.findIndex(l=>l.text.startsWith("Checked:"));
    lines.splice(i<0?lines.length:i,0,readerLine(text,e.issuerPrior.refs));
  }
  return lines;
}

import { readerDocuments, readerStepLines, readerAssumptionNames, readerDecidingFact } from "./reader-first.js";
export function firstDocumentCount(e:GuidelineEntry):Line {
  const docs=readerDocuments(e);
  const counts=[["read in full","in full"],["read in part","in part"],["read as study summaries","as study summaries"],["seen only as a search-engine extract","as search-engine extracts"]] as const;
  const text=counts.flatMap(([key,label])=>{
    const n=docs.filter(d=>d.depth===key).length;
    return n?[n+" "+(n===1?"document":"documents")+" "+(n===1&&key==="read as study summaries"?"as a study summary":n===1&&key==="seen only as a search-engine extract"?"as a search-engine extract":label)]:[];
  });
  return readerLine(text.length?"Documents read: "+readerList(text)+".":"No documents read.",docs.flatMap(d=>d.refs));
}
function describeMoveLinks(e:GuidelineEntry,rows:EvidenceRow[]) {
  const kinds=unique(rows.map(r=>conciseLinkKind(r.t)));
  const c=readerRowCompanies(e,rows), names=unique([...c.related,...c.unrelated,...c.unknown,...c.nonCompany,...c.nonHealth]);
  return readerList(kinds)+(names.length&&kinds.length===1?" ("+readerList(names.slice(0,2))+(names.length>2?" and "+(names.length-2)+" more":"")+")":"");
}
export function firstMoves(e:GuidelineEntry,v:ReaderView):Line[] {
  const moves=readerMoves(e,v);
  const byLinks=new Map<string,{steps:number[];rows:EvidenceRow[];refs:string[]}>();
  const open=moves.map(m=>{
    const base="Step "+m.step+": "+m.rule.replaceAll("qualifying","direct or indirect");
    if(m.rows.length){
      const key=m.rows.map(r=>e.people.indexOf(r.p)+":"+r.p.ties.indexOf(r.t)).sort().join(",");
      const g=byLinks.get(key)??{steps:[],rows:m.rows,refs:[]};
      g.steps.push(m.step);g.refs.push(...m.refs);byLinks.set(key,g);
    }
    const blocked=m.blockedRows.filter(r=>!r.t.kindUnestablished).length?" Clarifying "+describeMoveLinks(e,m.blockedRows)+" alone cannot change step 3: these could count only as indirect links and would prevent step 4 if the members took part.":"";
    return readerLine(base+blocked,m.refs);
  });
  for(const g of byLinks.values())open.push(readerLine("For "+(g.steps.length===1?"step ":"steps ")+readerList(g.steps.map(String))+", unresolved: "+describeMoveLinks(e,g.rows)+".",g.refs));
  const closed=new Map<string,{steps:number[];refs:string[]}>();
  for(const l of readerStepLines(e,v,moves,true))if(l.closedReason) {
    const g=closed.get(l.closedReason)??{steps:[],refs:[]};
    g.steps.push(l.step);g.refs.push(...l.refs);closed.set(l.closedReason,g);
  }
  return [...open,...(moves.some(m=>m.text.includes("Unresolved gaps may also matter"))?[readerLine("Other recorded gaps may also affect these moves.",moves.flatMap(m=>m.refs))]:[]),...[...closed].map(([reason,g])=>readerLine((g.steps.length===1?"Step ":"Steps ")+readerList(g.steps.map(String))+(g.steps.length===1?" is":" are")+" ruled out: "+reason+".",g.refs))];
}
export function firstListFact(e:GuidelineEntry,v:ReaderView) {
  const {selected,setting,unresolved}=firstEvidence(e,v);
  if(v.step===1&&selected.majority)return "Step 1 of 5. "+decisionGroupWords(selected.linkedGroup)+" have direct links"+(selected.counted.some(m=>m.p.chair&&countedInDecision(m.p))?", including a leader":"")+(selected.payers.length?"; a funder gains directly":"")+".";
  if(v.step===1)return firstResult(e,v);
  if(setting.length){
    const n=peopleIn(setting).numerator;
    const kinds=readerList(unique(setting.map(r=>conciseLinkKind(r.t))));
    const members=peopleIn(setting).members;
    const participation=v.step===4?" and stayed out of both discussion and decision":"";
    return "Step "+v.step+" of 5. "+n+" of "+e.people.length+" "+(e.coverage.roster.complete?"listed":"identified")+" members "+(n===1?"has":"have")+" "+(v.step===2?"direct":v.step===3?"indirect":"direct or indirect")+" links ("+kinds+")"+participation+".";

  }
  if(unresolved.length)return firstResult(e,v)+" "+peopleIn(unresolved).numerator+" of "+e.people.length+" members have recorded links that cannot yet set a step.";
  if(v.result==="No related link found"&&e.people.length)return "No related link found. AskRigor found no direct or indirect link in the records checked for "+(e.people.length===1?(e.coverage.roster.complete?"the one listed member":"one identified member"):e.people.length+" "+(e.coverage.roster.complete?"listed":"identified")+" members")+". This is not a step. "+(!e.coverage.roster.complete?"Full panel unidentified. ":"")+(e.people.some(p=>p.declarationRead!=="yes")?"Not all declarations read.":"");
  return firstResult(e,v);
}
export function participationAssumption(e:GuidelineEntry,v:ReaderView) {
  const selected=stepLinks(e,v.step);
  const knownDecision=(p:Member)=>p.decided==="yes"&&p.leftDecision==="no";
  const assumed=selected.counted.filter(({p})=>v.step===1?selected.majority&&countedInDecision(p)&&!knownDecision(p):
    (v.step===2||v.step===3)&&p.leftDiscussion!=="no"&&!knownDecision(p)).map(m=>m.p);
  if(!assumed.length)return undefined;
  const absent={...e,people:e.people.map(p=>assumed.includes(p)?{...p,decided:"no" as const,leftDecision:"yes" as const,leftDiscussion:"yes" as const}:p)};
  const result=derive(absent,e.checked);
  return {count:assumed.length,withoutStep:result.step,withoutResult:result.result,refs:assumed.flatMap(p=>p.refs)};
}
export const COUNTED_NOT_VOTED = "Counted does not mean voted.";
export function firstParticipation(e:GuidelineEntry,v:ReaderView):Line[] {
  const setting=stepLinks(e,v.step), members=setting.counted.map(m=>m.p);
  if(!members.length||v.step===4)return [];
  const out:Line[]=[];
  if(setting.majority){
    const eligible=e.people.filter(countedInDecision);
    const recorded=eligible.filter(p=>memberDecisionFact(e,p).kind==="recorded").length;
    out.push(readerLine((majorityPopulation(e)?majorityPopulation(e)+" ":"")+recorded+" of "+eligible.length+" counted people are recorded as deciding; "+(eligible.length-recorded)+(eligible.length-recorded===1?" has":" have")+" unknown decision participation. "+COUNTED_NOT_VOTED, eligible.flatMap(p=>p.refs)));
  } else if(members.length===1){
    const p=members[0]!;
    const restriction=p.draftingExclusion;
    out.push(readerLine((restriction?restriction.text+" ":participation(e,p)+" ")+COUNTED_NOT_VOTED,[...p.refs,...(restriction?.refs??[])]));
  } else if(e.votingRule&&members.some(p=>votingRuleApplies(e,p))&&members.every(p=>p.leftDiscussion==="no"&&memberDecisionFact(e,p).kind==="unknown")) {
    out.push(readerLine("All "+members.length+" members whose links set the step discussed the advice. Voting restrictions may cover them; individual voters unknown. "+COUNTED_NOT_VOTED,[...members.flatMap(p=>p.refs),...e.votingRule.refs]));
  } else {
    const known=members.filter(p=>p.leftDiscussion==="no"||memberDecisionFact(e,p).kind==="recorded").length;
    const decisions=members.filter(p=>memberDecisionFact(e,p).kind==="recorded").length;
    const restricted=members.filter(p=>["required","development","withdrawn","not-deciding"].includes(memberDecisionFact(e,p).kind));
    out.push(readerLine(known===0?"Participation in discussion or decision is unconfirmed for all "+members.length+" members whose links set the step. "+COUNTED_NOT_VOTED:known+" of "+members.length+" members whose links set the step are recorded as taking part; "+(members.length-known)+(members.length-known===1?" has":" have")+" unconfirmed participation. "+decisions+(decisions===1?" is":" are")+" recorded as deciding. "+COUNTED_NOT_VOTED,[...members.flatMap(p=>p.refs)]));
    for(const p of restricted)out.push(readerLine(memberDecisionFact(e,p).text,p.refs));
  }
  const assumption=participationAssumption(e,v);
  if(assumption)out.push(readerLine("Without counting "+(assumption.count===1?"the member with unconfirmed participation":assumption.count+" members with unconfirmed participation")+", the result would be "+resultWord(assumption.withoutStep,assumption.withoutResult)+".",assumption.refs));
  return out;
}
export function firstListParticipation(e:GuidelineEntry,v:ReaderView) {
  return firstParticipation(e,v).filter(l=>!l.text.startsWith("Without counting ")).map(l=>l.text).join(" ");
}
