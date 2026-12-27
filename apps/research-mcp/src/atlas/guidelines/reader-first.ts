import type { GuidelineEntry, Member, Tie } from "./entry.js";
import { derive, isEarlierStance, tieLevel, stepLinks, possibleLevels, unresolvedKindLevels, dateAssumptionApplies, effectivePeriod, countedByDate, countedByVagueness, money, decisionGroup, countedInDecision, participated, linkOutcome } from "./derive.js";
import { guidelineView, votingRuleApplies, datesInWords, memberDecisionFact, withdrawalCountingLine, rosterScope, separateMethodologyChair, majorityPopulation, type Line } from "./view.js";
import { CHECK_RESULT_NOTE, SCALE, SCALE_INTRO, DIRECT_LINK_DEFINITION, INDIRECT_LINK_DEFINITION, LINK_NOTE, OUTCOME, timingRuleCopy, ownershipRuleCopy, REPORTING_YEARS, STATEMENTS, methodNote, issuerPossessive, gapOwner, checkGapOwnerSentence, checkGaps, firstCheckUnrelatedSentence, NICE_INTERESTS_REGISTER, specificLinkKind, conciseLinkKind } from "./reader-copy.js";

// Reader-facing facts are assembled from entry fields; the long record remains available in full.
const line = (text: string, refs: string[] = []): Line => ({ text, refs: [...new Set(refs)] });
const sentence = (text: string) => /[.!?]$/u.test(text) ? text : text + ".";
const count = (n: number, singular: string, plural = singular + "s") => n + " " + (n === 1 ? singular : plural);
const list = (values: string[]) => new Intl.ListFormat("en", {type: "conjunction"}).format([...new Set(values)]);
// Scope first-use expansions to a reader surface; no source quotation or
// record field is changed. Maker-specific strength meanings live in readerContext.
export function readerWords(e:GuidelineEntry) {
  const seen=new Set<string>(), terms=e.readerTerms??{};
  const tokens=Object.keys(terms).sort((a,b)=>b.length-a.length);
  const pattern=tokens.length?new RegExp("(?<![\\p{L}\\p{N}])(?:"+tokens.map(escapeRegex).join("|")+")(?![\\p{L}\\p{N}])","gu"):undefined;
  return (text:string)=>{
    const expanded=!pattern?text:text.replace(pattern,(token:string,offset:number,original:string)=>{
      if(seen.has(token))return token;
      const meaning=terms[token]!;
      const before=original.slice(0,offset).toLowerCase(), after=original.slice(offset+token.length).toLowerCase();
      for(const alias of tokens)if(terms[alias]===meaning)seen.add(alias);
      if(before.includes(meaning.toLowerCase())||after.startsWith((" ("+meaning+")").toLowerCase()))return token;
      return token+" ("+meaning+")";
    });
    for(const token of tokens)if(text.toLowerCase().includes(terms[token]!.toLowerCase()))seen.add(token);
    return expanded;
  };
}
export const readerTitle = (e: GuidelineEntry) => readerWords(e)(e.title);

type ReaderView = ReturnType<typeof guidelineView>;
type LinkRow = { p: Member; t: Tie };
const links = (e: GuidelineEntry): LinkRow[] => e.people.flatMap(p => p.ties.filter(t => !isEarlierStance(t)).map(t => ({p,t})));
// Every visible member count carries its denominator's population explicitly.
// A link row never counts a member twice, and the numerator is always a subset.
export function memberCount(name:string, population:readonly Member[], matches:(p:Member)=>boolean=()=>true) {
  const group=[...new Set(population)], members=group.filter(matches);
  return {name,group,members,numerator:members.length,denominator:group.length};
}
const members = (rows: LinkRow[]) => memberCount("members represented by these rows",rows.map(r=>r.p)).members;
export function readerMemberCounts(e:GuidelineEntry,step:number,setting=stepLinks(e,step)) {
  const outcomes=e.people.flatMap(p=>p.ties.filter(t=>!isEarlierStance(t)).map(t=>({p,outcome:linkOutcome(e,p,t,step,setting)})));
  const sets={
    listed: {name:e.people.some(p=>separateMethodologyChair(e,p))?"people ("+rosterScope(e)+")":e.coverage.roster.complete?"listed panel members":"members identified by name",people:e.people},
    decision:{name:e.people.some(p=>separateMethodologyChair(e,p))?"people counted for the decision":"listed members counted for the decision",people:e.people.filter(countedInDecision)},
    discussion:{name:"members recorded as taking part in discussion",people:e.people.filter(p=>p.leftDiscussion==="no")},
  };
  const counts=(level:"direct"|"indirect"|"qualifying"|"recorded")=>
    Object.fromEntries(Object.entries(sets).map(([key,set])=>[key,memberCount(set.name,set.people,p=>outcomes.some(r=>r.p===p&&(level==="recorded"?r.outcome.level!=="none":level==="qualifying"?["direct","indirect"].includes(r.outcome.level):r.outcome.level===level)))])) as Record<keyof typeof sets,ReturnType<typeof memberCount>>;
  return {direct:counts("direct"),indirect:counts("indirect"),qualifying:counts("qualifying"),recorded:counts("recorded")};
}
const countScope=(c:ReturnType<typeof memberCount>)=>c.numerator+" of "+c.denominator+" "+(c.denominator===1?c.name.replace("members","member"):c.name);
const linkKind = (t: Tie) => specificLinkKind(t) ?? (t.kind === "personal" ? "personal payments or benefits"
  : t.kind === "employer" ? "workplace funding or support"
  : t.kind === "study" ? t.inField === "yes" ? "roles in studies used as evidence" : t.inField === "no" ? "roles in studies not used as evidence" : "study roles whose use as evidence was not established"
  : t.kind === "ownership" ? t.ownership?.personalStake==="unknown" ? "company roles with a personal stake not established" : t.ownership?.personalStake==="no" ? "company roles without a personal stake" : "company founding, ownership or rights"
  : t.kind === "practice" ? "income from providing the treatment"
  : t.kind === "other" && t.relatedResearchRole ? "roles in related research"
  : t.kind === "position" ? "earlier roles or texts with the direction on this advice not established"
  : "other work or relationships");
const linkSubject = (t: Tie) => t.kind === "study" ? "" : t.inField === "yes" ? " about this advice" :
  t.inField === "no" ? " about a different subject" : " whose relation to this advice was not established";
const titlesFor = (rows: LinkRow[]) => list(rows.map(({t}) => linkKind(t) + linkSubject(t)));
export function participationFacts(e: GuidelineEntry, ps: Member[], group: string): Line[] {
  if (!ps.length) return [];
  const discussed=memberCount(group,ps,p=>p.leftDiscussion==="no").numerator;
  const withdrawn=memberCount(group,ps,p=>p.leftDiscussion==="yes").numerator;
  const decided=memberCount(group,ps,p=>p.decided==="yes"&&p.leftDecision==="no").numerator;
  const excluded=memberCount(group,ps,p=>memberDecisionFact(e,p).kind==="withdrawn").numerator;
  const required=memberCount(group,ps,p=>memberDecisionFact(e,p).kind==="required").numerator;
  const development=memberCount(group,ps,p=>memberDecisionFact(e,p).kind==="development").numerator;
  const total=memberCount(group,ps).denominator;
  const scope=ps.some(p=>separateMethodologyChair(e,p))?rosterScope(e,ps):count(total,group==="identified member"?"identified member":"listed member");
  const refs=ps.flatMap(p=>p.refs);
  return [
    line("Discussion ("+scope+"): "+[discussed?discussed+" participated":"",withdrawn?withdrawn+" stayed out":"",discussed+withdrawn<total?(total-discussed-withdrawn)+" with participation unknown":""].filter(Boolean).join("; ")+".",refs),
    line("Decision ("+scope+"): "+[decided?decided+" individually recorded as deciding":"",excluded?excluded+" stayed out":"",required?required+" required to withdraw; actual withdrawal not recorded":"",development?development+" withdrew from developing the recommendation; final decision withdrawal not separately established":"",decided+excluded+required+development<total?(total-decided-excluded-required-development)+" with decision participation unknown":""].filter(Boolean).join("; ")+".",refs),
  ];
}
export { gapOwner };
export function readerAssumptionNames(e:GuidelineEntry,v:ReaderView) {
  const setting=stepLinks(e,v.step);
  const selected=setting.counted.flatMap(m=>m.ties);
  const knownDecision=(p:Member)=>p.decided==="yes"&&p.leftDecision==="no";
  const possible=setting.counted.some(({p})=>v.step===1?setting.majority&&countedInDecision(p)&&!knownDecision(p):
    (v.step===2||v.step===3)&&participated(p)&&p.leftDiscussion!=="no"&&!knownDecision(p));
  return [...(selected.some(t=>countedByDate(t))?["undated declarations"]:[]),
    ...(selected.some(t=>countedByVagueness(t))?["uncertain company relevance"]:[]),
    ...(possible?["possible participation"]:[])];
}
export function readerDecidingFact(e:GuidelineEntry,v:ReaderView):Line {
  const fact=readerDecidingFactBase(e,v), assumptions=readerAssumptionNames(e,v);
  const setting=stepLinks(e,v.step), counts=readerMemberCounts(e,v.step,setting);
  const shown=setting.payers.length&&v.step===1?[]:setting.counted.length?
    counts[v.step===1||v.step===2?"direct":v.step===3?"indirect":"qualifying"].listed.members:
    v.result==="Link found, not placed"?counts.recorded.listed.members:[];
  const other=memberCount("members with other recorded links",e.people,p=>!shown.includes(p)&&p.ties.some(t=>!isEarlierStance(t)));
  const assumptionText:Record<string,string>={"undated declarations":"undated declarations count","uncertain company relevance":"possibly related company","possible participation":"members could participate"};
  const withAssumptions=assumptions.length?fact.text+" Assumed: "+list(assumptions.map(a=>assumptionText[a]!))+".":fact.text;
  return line(withAssumptions+(other.numerator?" "+count(other.numerator,"other member")+(other.numerator===1?" has":" have")+" recorded links.":""),[...fact.refs,...other.members.flatMap(p=>p.ties.filter(t=>!isEarlierStance(t)).flatMap(t=>t.refs))]);
}
function readerDecidingFactBase(e: GuidelineEntry,v:ReaderView): Line {
  const setting=stepLinks(e,v.step), counts=readerMemberCounts(e,v.step,setting);
  const selected=setting.counted.flatMap(({p,ties})=>ties.map(t=>({p,t})));
  const all=links(e), ps=members(selected);
  const panel=e.coverage.roster.complete ? count(counts.direct.listed.denominator,"listed panel member") :
    count(counts.direct.listed.denominator,"member")+" identified by name";
  if(v.step===1&&setting.payers.length) return line("A funder stands to gain directly from the advice.",setting.payers.flatMap(p=>p.refs));
  if(v.step===1&&setting.majority){
    const c=counts.direct;
    // Anonymous ballots can constrain the decision size without identifying
    // individual voters. Name the eligible listed set rather than invent votes.
    const decision=setting.linkedGroup.total===c.decision.denominator?countScope(c.decision):
      (setting.linkedGroup.minimum===setting.linkedGroup.maximum?String(setting.linkedGroup.minimum):"Between "+setting.linkedGroup.minimum+" and "+setting.linkedGroup.maximum)+" of "+setting.linkedGroup.total+" members counted for the decision";
    return line(countScope(c.listed)+" have direct links"+(setting.leaders.length?", including a leader":"")+"; "+decision+" have direct links."+(majorityPopulation(e)?" "+majorityPopulation(e):""),all.filter(r=>c.listed.members.includes(r.p)).flatMap(r=>r.t.refs));
  }
  if(v.step===1&&setting.leaders.length) return line(countScope(counts.direct.listed)+" have direct links, including "+count(memberCount("listed leaders",e.people,p=>p.chair&&counts.direct.listed.members.includes(p)).numerator,"panel leader")+".",selected.flatMap(r=>r.t.refs));
  if(ps.length){
    const level=v.step===2?"direct":v.step===3?"indirect":"qualifying";
    const c=counts[level].listed;
    const rows=all.filter(r=>c.members.includes(r.p)&&(level==="qualifying"?["direct","indirect"].includes(tieLevel(r.t)):tieLevel(r.t)===level));
    const kinds=list(rows.map(({t})=>specificLinkKind(t)??(t.kind==="personal"&&t.inField==="no"?"payments about other products":conciseLinkKind(t))));
    const knownDiscussion=memberCount("listed members with these links",c.members,p=>p.leftDiscussion==="no").numerator;
    const assumed=rows.some(({t})=>countedByDate(t)||countedByVagueness(t));
    const selectedCount=memberCount("listed members with these links",c.members,p=>ps.includes(p)).numerator;
    const clause=selectedCount!==c.numerator?"; "+selectedCount+" count for this step":v.step===4?"; all stayed out of discussion and decision":knownDiscussion===c.numerator?"; all joined discussion":"";
    return line(countScope(c)+(c.numerator===1?" has ":" have ")+(assumed&&v.step===v.withoutStep&&v.result===v.withoutResult?"links counted as "+level:level+" links")+" ("+kinds+")"+clause+".",rows.flatMap(r=>[...r.p.refs,...r.t.refs]));
  }
  if(setting.payers.length) return line("A funder has a recorded indirect link.",setting.payers.flatMap(p=>p.refs));
  if(v.result==="Link found, not placed") return line(countScope(counts.recorded.listed)+(counts.recorded.listed.numerator===1?" has a recorded link":" have recorded links")+" that cannot yet set a step.",all.filter(r=>tieLevel(r.t)!=="none").flatMap(r=>r.t.refs));
  if(!e.people.length) return line("AskRigor could not identify the panel.",e.coverage.roster.refs);
  return line((v.step===5?"No qualifying link was found among ":"No qualifying link is established among ")+panel+".",e.coverage.roster.refs);
}
export function readerResultSentence(v:ReaderView) {
  return v.step ? "AskRigor’s result: step "+v.step+" of 5 (1 most concern, 5 least)." :
    "AskRigor’s result: "+v.recordResult+"; no step is assigned.";
}
export function readerSummary(e: GuidelineEntry,v:ReaderView):Line[] {
  const gaps=e.recordGaps??[];
  const owners=list(gaps.map(g=>gapOwner(e,g.group)));
  return [readerDecidingFact(e,v),line(readerResultSentence(v),v.headline.refs),
    line(v.recordsComplete?"The records meet AskRigor’s requirements for completeness.":(readerMoves(e,v).length?"The result is not final because of gaps in ":"The step cannot change on current facts; records remain incomplete: ")+(owners||"the available records")+".",gaps.flatMap(g=>g.refs))];
}
// The list reports the same forms sentence and counts stored gap records by owner.
export function readerListGaps(e:GuidelineEntry) {
  const counts = (group:string)=>(e.recordGaps??[]).filter(g=>g.group===group).length;
  const maker=counts("maker"), checking=counts("askrigor"), register=counts("no public register");
  const lines=[...(maker?[count(maker,"gap")+" in the maker’s published records"]:[]),
    ...(checking?[count(checking,"gap")+" in records AskRigor could not check"]:[]),
    ...(register?[count(register,"gap")+" because the public payment register does not cover some members"]:[])];
  return lines.length?list(lines)+".":"No recorded gaps.";

}
export const READER_LIST_INTRO=[
  "AskRigor checks public records of payments, research and other roles, and how advice was made. Different makers may reach different recommendations.",
];
export const READER_LIST_SCALE=[
  "Step 1 (most concern): a leader has a direct link, a majority counted for the decision have direct links, or a funder stands to gain.",
  "Step 2: a member with a direct link counts for the decision or discussion; an individual vote need not be established.",
  "Step 3: an indirect link involving a participating or potentially participating member or funder.",
  "Step 4: complete records, no qualifying funder link; all members with qualifying links stayed out of discussion and decision, and none led the panel.",
  "Step 5 (least concern): complete records show no qualifying link.",
  "No step: no panel member could be identified.",
  "Link found, not placed: a link is recorded but the missing facts prevent assigning a step.",
  "No related link found: the records checked show no qualifying link; incomplete records cannot establish step 5.",
];
export const READER_LIST_LINK_TERM="A qualifying link is direct or indirect under the rules below.";
export const READER_LIST_ASSUMPTIONS=[
  "The rule counts undated declarations within reporting years unless ruled out; dates are not confirmed. Dated records need evidence of overlap.",
  "AskRigor counts listed members as able to decide unless records say otherwise. Counted does not mean voted. A member excluded from the decision can still count through discussion unless records establish withdrawal from discussion.",
  "AskRigor counts a health-company role as direct if it is too vague to rule out overlap with the advice and the record does not exclude a personal stake.",
];
// Both ASH entries state the decision date in their reporting-period record.
export function readerEdition(e:GuidelineEntry) {
  const cutoff=e.slug==="ash-aml-treatment-duration-2026"&&e.period.includes("November 2024 decision")?"November 2024":
    e.slug==="ash-covid-critical-anticoagulation-2025"&&e.period.includes("7 April 2021")?"7 April 2021":"";
  return cutoff?datesInWords(e.publicationDate)+" issue; decision "+cutoff:e.publicationDate.slice(0,4);
}
export function readerListRow(e: GuidelineEntry,v:ReaderView) {
  return {title:readerTitle(e),maker:e.issuer,year:readerEdition(e),advice:v.advice,
    summary:[readerDecidingFact(e,v)],result:v.step?"Step "+v.step:v.recordResult,
    forms:readerFormsRead(e).text,gaps:readerListGaps(e),checked:datesInWords(e.checked)};
}
export function readerRecommendation(e: GuidelineEntry, v: ReaderView): Line[] {
  const c = e.readerContext;
  return [
    line(e.issuer + (c ? " describes itself as " + sentence(c.maker.text) : "."), c?.maker.refs ?? e.recommendationRefs),
    line(v.advice, c?.advice.refs ?? e.recommendationRefs),
    line(issuerPossessive(e)+" recommendation strength: "+e.strength.replace(/[.]$/u,"")+(c? " — "+sentence(c.strengthMeaning.text):"."), c?.strengthMeaning.refs ?? e.recommendationRefs),
    line(issuerPossessive(e)+" certainty: "+sentence(e.certainty), e.recommendationRefs),
  ];
}

// Only limits supported by quotations held in the entry; a missing source
// must not turn an editorial summary into an unsupported clinical claim.
export function readerScopeLimit(e: GuidelineEntry): Line[] {
  const limits: Record<string,{text:string;quotes:Record<string,string>}> = {
    "bmj-2025-radicular-epidural-injection": {
      text:"This covers spinal-nerve pain lasting at least three months, not associated with cancer, infection or inflammatory spinal-joint disease.",
      quotes:{population:"not associated with cancer, infection, or inflammatory spondylarthritis"}},
    "nice-pneumonia-early-discharge-2025": {
      text:"The rationale supports considering hospital at home for non-severe pneumonia but says evidence for virtual wards in intermediate-risk pneumonia was insufficient.",
      quotes:{"process-round24-review-conclusion":"The committee therefore concluded that clinicians should consider managing patients with non-severe CAP in hospital at home services where they are available.","process-round24-review-disagree":"there was insufficient evidence to support the use of virtual wards for patients with intermediate risk pneumonia"}},
    "nice-falls-risk-prediction-2025": {
      text:"The rationale describes the evidence on prediction tools as very low quality.",
      quotes:{"process-quality":"The evidence related to tools was very low quality"}},
    "who-meningitis-gram-stain-2025": {
      text:"The evidence framework says this test cannot be used alone.",
      quotes:{harm:"none of these tests can be used alone"}},
    "uspstf-intimate-partner-violence-screening-2025": {
      text:"The effective interventions used multiple components and sessions; that finding does not establish a benefit from screening alone.",
      quotes:{"process-burden":"Effective multicomponent interventions were delivered over multiple sessions"}},
  };
  const limit=limits[e.slug];
  return limit && Object.entries(limit.quotes).every(([id,q])=>e.sources[id]?.quote?.includes(q)) ?
    [line(limit.text,Object.keys(limit.quotes))] : [];
}

// The exact held recommendation texts point in opposite directions on
// computer assistance. Both populations include screening and follow-up;
// only BMJ also lists bowel symptoms. No claim about shared evidence.
export function colonoscopyCrossReference(e:GuidelineEntry): Line[] {
  const bmj=e.slug==="bmj-2025-colonoscopy-polyp-detection";
  if(!bmj&&e.slug!=="esge-2025-colonoscopy-polyp-detection")return [];
  const contrast=bmj?"The European Society of Gastrointestinal Endoscopy instead leans toward computer help.":"BMJ instead leans against routine computer help.";
  return [line(contrast+" Both cover screening and follow-up; BMJ also covers people with bowel symptoms.",e.readerContext?.advice.refs??e.recommendationRefs)];
}

type ReadGroup = { label: string; refs: string[] };
export function readerReadGroups(e: GuidelineEntry): ReadGroup[] {
  const seen = new Set<string>();
  const groups: ReadGroup[] = [
    { label: "The recommendation and its evidence", refs: [...e.recommendationRefs,...e.coverage.study.refs] },
    { label: "The panel list and records of members’ reported interests", refs: [...e.coverage.roster.refs,...e.people.flatMap(p=>p.refs),...e.people.flatMap(p=>p.ties.filter(t=>t.provenance==="guideline declaration").flatMap(t=>t.refs))] },
    { label: "Payment records and other records about members", refs: [...e.coverage.money.refs,...e.people.flatMap(p=>p.ties.filter(t=>t.provenance!=="guideline declaration").flatMap(t=>t.refs))] },
    { label: "Statements about funding, voting and how the recommendation was made", refs: [...e.coverage.funders.refs,...Object.values(e.checks).flatMap(c=>c.refs)] },
    { label: issuerPossessive(e)+" identity and recommendation wording", refs: Object.values(e.readerContext ?? {}).flatMap(c=>c.refs) },
    { label: "Other cited material", refs: Object.keys(e.sources) },
  ];
  return groups.map(g=>({ ...g, refs: [...new Set(g.refs)].filter(id=>{
    if (seen.has(id) || !e.sources[id] || e.sources[id]!.access === "not reached") return false;
    seen.add(id); return true;
  }) })).filter(g=>g.refs.length);
}
function readDepth(s: GuidelineEntry["sources"][string]) {
  return s.access==="indexed extract"?"seen only as a search-engine extract":
    s.depth==="full text"?"read in full":s.depth==="abstract"?"read as study summaries":"read in part";
}
type ReadDocument = {key:string;kind:string;name:string;depth:string;refs:string[]};
export function readerDocuments(e:GuidelineEntry):ReadDocument[] {
  const docs=new Map<string,ReadDocument>();
  const rank=(depth:string)=>["seen only as a search-engine extract","read in part","read as study summaries","read in full"].indexOf(depth);
  for(const g of readerReadGroups(e)) for(const id of g.refs){
    const s=e.sources[id]!, url=new URL(s.url);
    url.hash="";
    const register=url.hostname.includes("openpaymentsdata.cms.gov");
    if(register) url.search="";
    const key=url.href;
    const name=register?"CMS Open Payments (US government register of payments from health companies)":anonymousText(e,s.page);
    const depth=readDepth(s);
    const existing=docs.get(key);
    if(existing){
      existing.refs.push(id);
      if(rank(depth)>rank(existing.depth)) existing.depth=depth;
    }else docs.set(key,{key,kind:g.label,name,depth,refs:[id]});
  }
  return [...docs.values()];
}
const documentPurpose = (label:string) => label.startsWith("The recommendation") ? "to identify advice and evidence" :
  label.startsWith("The panel") ? "to identify members’ reported interests" :
  label.startsWith("Payment") ? "to check outside links" :
  label.startsWith("Statements") ? "to check process and funding" :
  label.includes("identity and recommendation") ? "to explain maker and wording" : "to check other cited facts";
export function readerDocumentRows(e: GuidelineEntry):Line[] {
  return readerDocuments(e).map(d=>line(d.name+" — "+d.depth+"; "+documentPurpose(d.kind)+".",d.refs));
}
export function readerAccessCounts(e:GuidelineEntry):Line[] {
  const docs=readerDocuments(e);
  return readerReadGroups(e).flatMap(g=>{
    const group=docs.filter(d=>d.kind===g.label);
    if(!group.length) return [];
    const counts=new Map<string,number>();
    for(const d of group) counts.set(d.depth,(counts.get(d.depth)??0)+1);
    const label=g.label.startsWith("The recommendation")?"Advice and evidence":g.label.startsWith("The panel")?"Panel and interests":g.label.startsWith("Payment")?"Outside member records":g.label.startsWith("Statements")?"Process and funding":g.label.includes("identity and recommendation")?"Maker and wording":"Other material";
    return [line(label+": "+list([...counts].map(([depth,n])=>count(n,"document")+" "+(n===1&&depth==="read as study summaries"?"read as a study summary":depth)))+".",group.flatMap(d=>d.refs))];
  });
}
export function readerChecked(e: GuidelineEntry): Line[] {
  return readerAccessCounts(e);
}
export function readerRegisterCoverage(e:GuidelineEntry):Line[] {
  const register=e.people.filter(p=>p.registerSearch);
  const status=(s:NonNullable<Member["registerSearch"]>["status"])=>memberCount("listed members",e.people,p=>p.registerSearch?.status===s);
  const searched=status("searched");
  return register.length?[line("US payment register: searched for "+searched.numerator+" of "+(e.people.some(p=>separateMethodologyChair(e,p))?searched.denominator+" people ("+rosterScope(e)+")":searched.denominator+" listed members")+"; "+status("not covered").numerator+" not covered in their recorded roles; "+status("not searched").numerator+" not searched.",register.flatMap(p=>p.registerSearch!.refs))]:[];
}

export function readerFormsRead(e:GuidelineEntry):Line {
  const forms=memberCount("listed members",e.people,p=>p.declarationRead==="yes");
  const unpublished=memberCount("listed members",e.people,p=>p.declarationRead==="none published").numerator;
  const unread=memberCount("listed members",e.people,p=>p.declarationRead==="no").numerator;
  const declaration=e.declarationRecordKind==="published list";
  const parts=[
    ...(declaration?[ "AskRigor read the saved published declarations for "+forms.numerator+" of "+forms.denominator+" members", ...(unpublished?[count(unpublished,"member")+" with no declaration in the list"]:[]) ]:[]),
    ...(!declaration&&forms.numerator?[forms.numerator===forms.denominator?"AskRigor fully read all "+forms.numerator+" member forms"+(e.people.some(p=>separateMethodologyChair(e,p))?" ("+rosterScope(e)+")":""):"AskRigor read "+forms.numerator+" of "+forms.denominator+" members’ forms in full"]:[]),
    ...(!declaration&&unpublished?[count(unpublished,"member")+" with no individual form published in the records reached"]:[]),
    ...(unread?[e.unreadForms==="not obtained"?"AskRigor obtained no individual forms for "+count(unread,e.coverage.roster.complete?"member":"identified member"):e.unreadForms==="obtained but not read in full"?"AskRigor obtained but did not read individual forms in full for "+count(unread,e.coverage.roster.complete?"member":"identified member"):"For "+count(unread,e.coverage.roster.complete?"member":"identified member")+", full reading is not established; whether individual forms were obtained is unrecorded"]:[]),
  ];
  return line((parts.length?parts.join("; "):"No members identified whose individual forms could be checked")+".",[...e.coverage.money.refs,...e.people.flatMap(p=>p.refs)]);
}
export function readerDeclarationRead(e: GuidelineEntry): Line {
  const forms=readerFormsRead(e);
  const summary=e.people.some(p=>p.declarationStatement||p.ties.some(t=>t.provenance==="guideline declaration"&&p.declarationRead!=="yes"));
  return line((summary&&e.declarationRecordKind!=="published list"?(e.slug.startsWith("nice-")?"AskRigor read the "+NICE_INTERESTS_REGISTER+". ":e.issuer+" published a summary of interests that AskRigor read. "):"")+forms.text,forms.refs);
}
export type ReaderFact = Line & { rows: LinkRow[]; fields?: Line[]; quotations?: (Line & {record: string})[] };
export const basisLabel = (e:GuidelineEntry,p: Member,t: Tie) => {
  const source=e.sources[t.refs[0]!],host=source?new URL(source.url).hostname:"";
  if(t.provenance==="guideline declaration"){
    if(host==="www.nice.org.uk"&&source?.memberRecord==="maker")return NICE_INTERESTS_REGISTER;
    return p.declarationRead==="yes"&&e.declarationRecordKind!=="published list"?"Individual interest form":"Published summary of interests";
  }
  if(t.provenance==="register"){
    if(host==="openpaymentsdata.cms.gov"||host==="download.cms.gov")return "Open Payments";
    if(host==="search.disclosureuk.org.uk")return "Disclosure UK";
    if(host==="www.disclosureaustralia.com.au")return "Medicines Australia";
    return "Public register";
  }
  return "Other public record";
};
export type ReaderTableRow = {letter:string;key:string;rows:LinkRow[];members:number;kind:string;source:string;timing:string;companyText:string;relatedCompanies:string[];otherNames:string[];outcome:ReturnType<typeof linkOutcome>;refs:string[]};
const rowLetter=(index:number):string=>index<26?String.fromCharCode(65+index):rowLetter(Math.floor(index/26)-1)+rowLetter(index%26);
// A recorded product/relationship is not proof that the entire company has
// no related products. Display the relationship actually checked, not a broader claim.
export const readerPayerKey=(name:string)=>name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()
  .replace(/(?:\s+(?:incorporated|inc|corp(?:oration)?|llc|l l c|ltd|limited|plc|lp|llp|gmbh|ag|sa|s a|co|company))+$/u,"").replace(/ /gu,"");
export const readerPayerName=(e:GuidelineEntry,name:string)=>
  e.readerPayerNames?.find(g=>g.name===name||g.aliases.includes(name))?.name??name;
export function readerRowCompanies(e:GuidelineEntry,rows:LinkRow[]) {
  // Local presentation categories, never final-check report codes.
  const rank={unknown:0,unrelated:1,related:2,nonHealth:3,nonCompany:4} as const;
  type Status=keyof typeof rank;
  const names=new Map<string,{name:string;status:Status}>();
  let unnamed=0,additional=false;
  for(const {t} of rows){
    const record=t.readerPayers;
    if(!record)continue;
    const raw=record.names;
    if(record.moreUnnamed){if(raw.length)additional=true;else unnamed++;}
    for(const n of raw){
      const name=readerPayerName(e,n),key=readerPayerKey(name);
      const check=t.companyProductChecks?.find(c=>c.company===n)?.status;
      const related=t.relatedProductCompanies?.includes(n)||check==="yes"||
        t.ownership?.relationship==="same"&&t.ownership.healthCompany==="yes"||
        !t.relatedProductCompanies&&!t.companyProductChecks&&t.kind==="personal"&&t.inField==="yes"&&(t.industryPayer??"yes")==="yes";
      const status:Status=e.readerNonCompanyPayers?.includes(n)||e.readerNonCompanyPayers?.includes(name)?"nonCompany":
        t.industryPayer==="no"?"nonHealth":related?"related":check==="no"||t.ownership?.relationship==="different"||t.inField==="no"&&t.industryPayer!=="unknown"?"unrelated":"unknown";
      const prev=names.get(key);if(!prev||rank[status]>rank[prev.status])names.set(key,{name,status});
    }
  }
  const of=(status:Status)=>[...names.values()].filter(n=>n.status===status).map(n=>n.name);
  return {related:of("related"),unrelated:of("unrelated"),unknown:of("unknown"),nonCompany:of("nonCompany"),nonHealth:of("nonHealth"),unnamed,additional};
}
export function readerTable(e:GuidelineEntry,step:number):ReaderTableRow[] {
  // The step setting is constant for this table, not recomputed per link.
  const setting=stepLinks(e,step);
  const groups=new Map<string, {rows:LinkRow[];outcome:ReturnType<typeof linkOutcome>;source:string}>();
  for(const r of links(e)){
    const {p,t}=r, outcome=linkOutcome(e,p,t,step,setting), source=basisLabel(e,p,t);
    const key=JSON.stringify([outcome.code,t.kind,source]);
    const group=groups.get(key);
    if(group) group.rows.push(r); else groups.set(key,{rows:[r],outcome,source});
  }
  return [...groups].map(([key,g],i)=>{
    const distinct=(values:string[])=>[...new Set(values)];
    const companies=readerRowCompanies(e,g.rows);
    const undated=g.rows.filter(({t})=>t.declarationTiming?.undated===true).length;
    const timing=g.outcome.assumedDate?"":undated===g.rows.length?"undated":undated?"some undated":"";
    const relatedCompanies=companies.related, otherNames=[...companies.unrelated,...companies.unknown,...companies.nonCompany,...companies.nonHealth];
    const remaining=relatedCompanies.length-5;
    const paymentKind=g.rows.every(({t})=>t.kind==="personal"||t.kind==="employer");
    const entity=paymentKind?"payer":"organization";
    const companyText=[relatedCompanies.slice(0,5).join("; "),...(remaining>0?[count(remaining,"more related company","more related companies")]:[]),
      ...(companies.unrelated.length?[count(companies.unrelated.length,"company","companies")+", unrelated "+(g.rows.every(({t})=>t.kind==="personal")?"products":"links")]:[]),
      ...(companies.unknown.length?[count(companies.unknown.length,entity)+", product unknown"]:[]),
      ...(companies.nonCompany.length?[count(companies.nonCompany.length,"non-company "+entity)]:[]),
      ...(companies.nonHealth.length?[count(companies.nonHealth.length,entity)+", not a health company"]:[]),
      ...(companies.unnamed?[count(companies.unnamed,"record")+(paymentKind?", payer unnamed":", organization unnamed")]:[]),
      ...(companies.additional?["additional payers unnamed"]:[])].filter(Boolean).join("; ")||"No company named";
    const kinds=distinct(g.rows.map(({t})=>t.readerKind==="society guideline roles"?"society guideline offices: "+t.payer:specificLinkKind(t)??({personal:"personal payments or benefits",employer:"workplace funding",study:"study roles",ownership:"company interests",practice:"treatment income",position:"earlier role, view on advice unknown",other:t.relatedResearchRole?"related research roles":"other relationships","earlier stance":"earlier positions"}[t.kind])));
    const refs=distinct(g.rows.flatMap(({t})=>[...t.refs,...(t.companyProductChecks??[]).flatMap(c=>c.refs)]));
    return {letter:rowLetter(i),key,rows:g.rows,members:members(g.rows).length,kind:list(kinds),source:({ "Individual interest form":"Form","Published summary of interests":"Published summary","Public register":"Register","Other public record":"Other record" } as Record<string,string>)[g.source]??g.source,timing,companyText,relatedCompanies,otherNames,outcome:g.outcome,refs};
  });
}
export function tableLetters(table:ReaderTableRow[],rows:LinkRow[]) {
  return table.filter(g=>g.rows.some(r=>rows.some(other=>other.p===r.p&&other.t===r.t))).map(g=>g.letter);
}
const rowWords=(letters:string[])=>letters.length?(letters.length===1?"row ":"rows ")+list(letters):"";
const escapeRegex=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/gu,"\\$&");
export function anonymousText(e: GuidelineEntry,text:string,replacement="the member") {
  return e.people.reduce((s,p)=>{
    const last=p.name.split(" ").at(-1)!;
    return s.replace(new RegExp(escapeRegex(p.name),"giu"),replacement)
      .replace(new RegExp("\\b(?:Dr\\.?|[A-Z]\\.)\\s+"+escapeRegex(last)+"\\b","giu"),replacement);
  },text);
}

export function readerTally(e: GuidelineEntry) {
  const declaredCount=memberCount("listed members",e.people,p=>p.ties.some(t=>!isEarlierStance(t)&&t.provenance==="guideline declaration"));
  const declared=declaredCount.members;
  const outsideCount=memberCount("listed members",e.people,p=>!declared.includes(p)&&p.ties.some(t=>!isEarlierStance(t)));
  const outside=outsideCount.members;
  const noneCount=memberCount("listed members",e.people,p=>!declared.includes(p)&&!outside.includes(p)), none=noneCount.members;
  const registerCount=memberCount("members without a link in the records read",none,p=>!!p.registerSearch), register=registerCount.members;
  const registerStatus=(status:NonNullable<Member["registerSearch"]>["status"])=>memberCount("members without a link in the records read",none,p=>p.registerSearch?.status===status).numerator;
  return {declared,outside,none,lines:[
    line(count(declaredCount.numerator,"member")+" with reported links in "+(declaredCount.numerator===0?"interest records":e.declarationRecordKind==="published list"?"the published declaration list":declared.every(p=>p.declarationRead==="yes")?"individual forms":e.slug.startsWith("nice-")?"the "+NICE_INTERESTS_REGISTER:"the published summary")+".",declared.flatMap(p=>p.refs)),
    line(count(outsideCount.numerator,"member")+" with links only in outside records.",outside.flatMap(p=>p.refs)),
    line("AskRigor found no link in the records checked for "+count(noneCount.numerator,"member")+".",none.flatMap(p=>p.refs)),
    ...(e.people.some(p=>p.registerSearch)&&noneCount.numerator?[line("Of these "+noneCount.numerator+" members, the US register was searched for "+registerStatus("searched")+"; "+registerStatus("not covered")+" not covered; "+registerStatus("not searched")+" not searched"+(registerCount.numerator!==registerCount.denominator?"; "+(registerCount.denominator-registerCount.numerator)+" with status unrecorded":"")+".",register.flatMap(p=>p.registerSearch!.refs))]:[]),
    ...(noneCount.numerator&&(!e.coverage.money.complete||!e.coverage.study.complete)?[line("Finding no link does not establish that none exists or that every record was checked.",[...e.coverage.money.refs,...e.coverage.study.refs])]:[]),
  ]};
}
export function readerMemberScope(e: GuidelineEntry, ps: Member[]) {
  const tally=readerTally(e);
  const declared=memberCount("members with reported links",tally.declared,p=>ps.includes(p));
  const outside=memberCount("members with outside-record-only links",tally.outside,p=>ps.includes(p));
  const total=memberCount("members represented by these rows",ps).denominator;
  return {
    declared:declared.numerator,outside:outside.numerator,total,
    text:total+" members: "+declared.numerator+" of the "+declared.denominator+" with reported links, "+outside.numerator+" of the "+outside.denominator+" with outside-record-only links",
  };
}
export function memberBlockNumber(e: GuidelineEntry,p: Member) {
  return e.people.filter(p=>p.ties.some(t=>!isEarlierStance(t))).indexOf(p)+1;
}
export function readerUse(e: GuidelineEntry,p:Member,t:Tie,step:number,setting=stepLinks(e,step)) {
  return linkOutcome(e,p,t,step,setting).sentence;
}
export function readerFacts(e: GuidelineEntry): ReaderFact[] {
  const fact = (text: string, refs: string[] = [], rows: LinkRow[] = []): ReaderFact => ({...line(text,refs),rows});
  const facts: ReaderFact[]=[];
  const step=derive(e,e.checked).step, setting=stepLinks(e,step);
  for (const {p,t} of links(e)) {
    const fields=[
      line("Record: "+basisLabel(e,p,t)+".",t.refs),
      line("Recorded relationship: "+sentence(anonymousText(e,t.companyProductChecks?.length?t.purpose:t.readerDescription??t.purpose)),t.refs),
      ...(t.kind==="personal"&&t.inField==="yes"&&(t.industryPayer??"yes")==="yes"?[line((t.readerPayers?.names.length??0)>1||t.readerPayers?.moreUnnamed===true?"At least one listed payer is a company that sells a product this advice is about.":"The payment comes from a company that sells a product this advice is about.",t.refs)]:[]),
      ...(t.companyProductChecks??[]).map(c=>line("Product check: "+sentence(c.company+": "+c.text),c.refs)),
      line("Timing: "+sentence(t.kind==="employer"?t.dates.replace("dates of payments absent","dates of funding absent"):t.dates),t.refs),
      line(readerUse(e,p,t,step,setting),t.refs),
      ...(t.payments??[]).map(payment=>line("Listed amount: "+(payment.amount===null?"not stated":(payment.currency??"currency unknown")+" "+payment.amount)+".",t.refs)),
    ];
    const quote=t.declarationQuote;
    const quoted=quote?anonymousText(e,quote.text,"[member name omitted]"):"";
    const quotations=quote?[{...line(quoted,quote.refs),record:basisLabel(e,p,t)+(quoted!==quote.text?" (member name omitted)":"")}]:[];

    facts.push({...fact(anonymousText(e,t.payer),t.refs,[{p,t}]),fields,quotations});
  }
  for(const row of readerPanelFacts(e,step)) facts.push(fact(row.text,row.refs));
  return facts;
}

export function readerPanelFacts(e:GuidelineEntry,step:number):Line[] {
  const facts=participationFacts(e,e.people,e.coverage.roster.complete?"listed member":"identified member");
  if(!e.coverage.roster.complete)facts.unshift(line(e.coverage.roster.reason,e.coverage.roster.refs));
  if(e.votingRule?.tally) facts.splice(1,1,line("Decision ("+memberCount("listed members",e.people).denominator+" listed members): "+(e.votingRule.tally.for+e.votingRule.tally.against)+" votes recorded — "+e.votingRule.tally.for+" votes for the advice and "+e.votingRule.tally.against+" against; individual voters not named.",e.votingRule.tally.refs));
  else if(e.votingCount!==undefined) facts.push(line(count(e.votingCount,"vote")+" reported.",e.votingRule?.refs??e.coverage.roster.refs));
  for(const p of e.people)if(p.draftingExclusion)facts.push(line(p.draftingExclusion.text,p.draftingExclusion.refs));
  if(e.votingRule){
    facts.push(line(e.votingRule.text,e.votingRule.refs));
    const affected=links(e).filter(({p})=>votingRuleApplies(e,p));
    const letters=rowWords(tableLetters(readerTable(e,step),affected));
    if(letters) facts.push(line("This rule may apply to members in "+letters+"; the record does not identify which members lacked voting rights.",e.votingRule.refs));
  }

  return facts;
}

type GapGroup = NonNullable<GuidelineEntry["recordGaps"]>[number]["group"];
export const gapHeading = (e: GuidelineEntry, group: GapGroup) =>
  group === "maker" ? "What " + issuerPossessive(e)+" published records leave unresolved" :
  group === "askrigor" ? "What AskRigor did not obtain or check" : "What the public payment register does not cover";
export function readerGaps(e: GuidelineEntry) {
  return (["maker","askrigor","no public register"] as const).flatMap(group=>{
    const gaps = (e.recordGaps??[]).filter(g=>g.group===group);
    return gaps.length ? [{group, heading:gapHeading(e,group), lines:gaps.map(g=>line(g.text.replace(/The maker\b/gu,e.issuer).replace(/the maker\b/gu,e.issuer),g.refs))}] : [];
  });
}

export function readerShortGaps(e:GuidelineEntry) {
  return readerGaps(e).map(g=>({...g,heading:g.group==="maker"?issuerPossessive(e)+" published records do not say:":g.group==="askrigor"?"AskRigor did not obtain or check:":"The US payment register does not cover:",lines:(e.recordGaps??[]).filter(r=>r.group===g.group).map(r=>line(r.short??r.text,r.refs))}));
}
// Use the actual scale classifier’s return type rather than declaring a second vocabulary.
type FutureLevel = Exclude<ReturnType<typeof tieLevel>, "unknown">;
const options = (x: Tie["inField"]) => x === "unknown" ? ["yes","no"] as const : [x];
// These are hypothetical completions of recorded missing facts, not new actual link judgments.
export function futureLevels(t: Tie): FutureLevel[] {
  const now = tieLevel(t);
  if (isEarlierStance(t)) return ["none"];
  if (now === "none") return ["none",...unresolvedKindLevels(t)];
  if (now !== "unknown" && !countedByDate(t) && !countedByVagueness(t)) return [...new Set([now as FutureLevel,...unresolvedKindLevels(t)])];
  const period = dateAssumptionApplies(t) ? "unknown" : effectivePeriod(t);
  const found = new Set<FutureLevel>();
  for (const inField of options(t.inField)) for (const industryPayer of options(t.industryPayer ?? "yes")) for (const inPeriod of options(period)) {
    const next: Tie = {...t,inField,industryPayer,inPeriod,declarationTiming:undefined};
    const own = t.ownership;
    const variants: Tie[] = own ? options(own.healthCompany).flatMap(healthCompany=>options(own.personalStake).flatMap(personalStake=>
      (own.relationship === "unknown" || own.relationship === "too vague" ? ["same","different"] as const : [own.relationship]).map(relationship=>({...next,ownership:{...own,healthCompany,personalStake,relationship}})))) : [next];
    for (const variant of variants) {
      const level = tieLevel(variant);
      if (level !== "unknown") found.add(level as FutureLevel);
    }
  }
  if (now !== "unknown") found.add(now as FutureLevel);
  return [...new Set([...found,...unresolvedKindLevels(t)])];
}
const fixedLink = (r: LinkRow) => !futureLevels(r.t).includes("none") && futureLevels(r.t).length > 0;
const fixedDirect = (r: LinkRow) => futureLevels(r.t).length === 1 && futureLevels(r.t)[0] === "direct";
const canSitOut = (p: Member) => p.leftDiscussion !== "no" && p.leftDecision !== "no";
const mayTakePart = (p: Member) => participated(p) || (p.leftDiscussion === "unknown" && p.leftDecision === "unknown");
const canSet = (r: LinkRow, level: FutureLevel) => futureLevels(r.t).includes(level);
const uncertainRow = (r: LinkRow) => !isEarlierStance(r.t) && (!!r.t.kindUnestablished || r.t.inPeriod==="unknown" || r.t.inField==="unknown" || r.t.industryPayer==="unknown" || tieLevel(r.t)==="unknown" || countedByDate(r.t) || countedByVagueness(r.t));
export type ReaderMove = Line & { step: number; rows: LinkRow[]; rule: string; blockedRows: LinkRow[] };
export function readerMoves(e: GuidelineEntry,v:ReaderView): ReaderMove[] {
  if (v.recordsComplete && !v.openSteps.length && (!v.withoutStep || v.withoutStep===v.step)) return [];
  const all = links(e);
  const known = all.filter(fixedLink);
  const direct = all.filter(fixedDirect);
  const unavoidableTop = direct.some(r=>r.p.chair) || e.payers.some(p=>p.direct==="yes") ||
    decisionGroup(e,p=>direct.some(r=>r.p===p && !canSitOut(p))).minimum > decisionGroup(e,()=>true).total/2;
  const unavoidableDirect = unavoidableTop || direct.some(r=>!canSitOut(r.p));
  const funderLink = e.payers.some(p=>p.direct==="yes"||p.indirect==="yes");
  const possibleIndirect = all.some(r=>canSet(r,"indirect") && mayTakePart(r.p)) ||
    e.payers.some(p=>p.indirect!=="no") || (e.recordGaps??[]).some(g=>g.funderIndirect) ||
    e.people.some(p=>p.declarationRead!=="yes" && mayTakePart(p));
  const possibleDirect = all.some(r=>canSet(r,"direct") && mayTakePart(r.p)) || e.people.some(p=>p.declarationRead!=="yes" && mayTakePart(p));
  const nums = new Set(v.openSteps);
  const better = (n:number) => !v.step || n>v.step;
  if (better(2) && !unavoidableTop && possibleDirect) nums.add(2);
  if (better(3) && !unavoidableDirect && possibleIndirect) nums.add(3);
  if (better(4) && !funderLink && known.every(r=>!r.p.chair && canSitOut(r.p)) &&
      (all.some(r=>!r.p.chair && canSitOut(r.p) && (canSet(r,"direct") || canSet(r,"indirect"))) ||
       e.people.some(p=>!p.chair && canSitOut(p) && p.declarationRead!=="yes") || !e.coverage.roster.complete)) nums.add(4);
  if (better(5) && !funderLink && !known.length) nums.add(5);
  if (v.withoutStep && v.withoutStep!==v.step) nums.add(v.withoutStep);
  const gaps = e.recordGaps??[];
  const table=readerTable(e,v.step);
  nums.delete(v.step);
  return [...nums].sort((a,b)=>a-b).map(step=>{
    const isBetter = better(step);
    const rows = step===1 ? all.filter(r=>uncertainRow(r) && canSet(r,"direct") && (r.p.chair||mayTakePart(r.p))) :
      step===2 ? all.filter(r=>uncertainRow(r) && canSet(r,"direct") && mayTakePart(r.p) || isBetter && canSet(r,"direct") && r.p.chair) :
      step===3 ? all.filter(r=>uncertainRow(r) && (canSet(r,"indirect")||isBetter&&canSet(r,"direct")) && mayTakePart(r.p) || isBetter && fixedDirect(r) && canSitOut(r.p)) :
      all.filter(r=>canSet(r,"direct")||canSet(r,"indirect"));
    let what = step===1 ? "A direct link for a leader, a funder that stands to gain directly, or a direct-link decision majority." :
      step===2 ? "A direct link for a member counted in discussion or decision, with no established step 1 condition." :
      step===3 ? "An indirect link for a member counted in discussion or decision or a funder, with neither step 1 nor 2 established." :
      step===4 ? "Complete records showing every member with a qualifying link stayed out of discussion and decision; none led and no qualifying funder link counts." :
      "Complete records showing no qualifying member or funder link.";
    // The same link rows and gap owners are used in the facts and in all affected move bullets.
    const evidence = rows.length ? " See "+rowWords(tableLetters(table,rows))+"." : "";
    const blocked = step===4 ? rows.filter(r=>!r.t.kindUnestablished && tieLevel(r.t)==="unknown" && v.step===3 && !canSet(r,"direct") && canSet(r,"indirect")) : [];
    const block = blocked.length ? " Clarifying "+rowWords(tableLetters(table,blocked))+" alone cannot change step 3: these links could count as indirect, not direct. They could prevent step 4 if the members took part." : "";
    const relevant = gaps.filter(g=>!g.checks?.length || g.checks.some(k=>k==="first"||k==="second") || g.leader&&step===1 || g.funder&&step===1 || g.funderIndirect&&step===3);
    const owners = rows.length&&relevant.length ? " Unresolved gaps may also matter." : "";
    return {step,rows,rule:what,blockedRows:blocked,...line("What would move it to step "+step+": "+what+evidence+block+owners,[...rows.flatMap(({p,t})=>[...p.refs,...t.refs]),...relevant.flatMap(g=>g.refs)])};
  });
}
export function readerStepLines(e: GuidelineEntry,v:ReaderView,moves=readerMoves(e,v),plain=false): (Line & {step:number;closedReason?:string})[] {
  const all=links(e);
  const fixed=all.filter(fixedLink);
  const fixedPersonal=all.filter(fixedDirect);
  const fixedLeader=fixedPersonal.find(r=>r.p.chair);
  const fixedMajority=decisionGroup(e,p=>fixedPersonal.some(r=>r.p===p&&!canSitOut(p))).minimum>decisionGroup(e,()=>true).total/2;
  const funder=e.payers.find(p=>p.direct==="yes"||p.indirect==="yes");
  const currentRefs=v.headline.refs;
  const table=readerTable(e,v.step);
  return [1,2,3,4,5].map(step=>{
    if(step===v.step) return {step,...line("Step "+step+": present result.",currentRefs)};
    const move=moves.find(m=>m.step===step); if(move) return move;
    const leaderRows=tableLetters(table,fixedPersonal.filter(r=>r.p.chair)), majorityRows=tableLetters(table,fixedPersonal.filter(r=>countedInDecision(r.p)&&!canSitOut(r.p)));
    const sameRows=leaderRows.join(",")===majorityRows.join(",");
    const stepOneReasons=v.step===1?[
      ...(fixedLeader&&fixedMajority&&sameRows?["a leader’s direct link and a direct-link majority remain"+(plain?"":" ("+rowWords(leaderRows)+")")]:[]),
      ...(fixedLeader&&!(fixedMajority&&sameRows)?["a leader’s direct link remains"+(plain?"":" ("+rowWords(leaderRows)+")")]:[]),
      ...(fixedMajority&&!(fixedLeader&&sameRows)?["a direct-link majority remains"+(plain?"":" ("+rowWords(majorityRows)+")")]:[]),
      ...(funder?.direct==="yes"?["a funder’s potential gain remains"]:[]),
    ]:[];
    const reason=stepOneReasons.length?list(stepOneReasons):
      step===4&&e.people.length&&e.people.every(p=>p.leftDiscussion==="no") ? "the record says all "+memberCount("listed members",e.people).denominator+" listed members took part in discussion" :
      funder?.direct==="yes" ? "the records establish a funder's potential gain from a product" :
      step===4&&funder ? "a qualifying funder link remains" :
      step===5&&fixed.length ? "a qualifying member link remains"+(plain?"":" ("+rowWords(tableLetters(table,fixed))+")") :
      step>=3&&fixedPersonal.some(r=>!canSitOut(r.p)) ? "a participating member’s direct link remains"+(plain?"":" ("+rowWords(tableLetters(table,fixedPersonal.filter(r=>!canSitOut(r.p))))+")") :
      v.recordsComplete ? "the complete records establish the present result" :
      "none of the recorded missing facts would meet this step's conditions";
    return {step,closedReason:reason,...line("Step "+step+" is ruled out: "+reason+".",[...currentRefs,...fixed.flatMap(r=>r.t.refs),...(funder?.refs??[]),...e.coverage.roster.refs])};
  });
}
export const openStepSentence = (moves: ReaderMove[]) => moves.length ? "Fuller records could move it to "+(moves.length===1?"step "+moves[0]!.step:moves.slice(0,-1).map(m=>"step "+m.step).join(", ")+" or step "+moves.at(-1)!.step)+"." : "Fuller records could clarify the evidence, but the recorded facts leave no other step open.";
export function readerMeaning(e: GuidelineEntry,v:ReaderView) {
  const moves=readerMoves(e,v);
  const headline=v.step?`From the records AskRigor could read, this recommendation is at step ${v.step}: ${SCALE[v.step-1]!.split(" — ")[0]}.`:
    "From the records AskRigor could read: "+v.recordResult+".";
  const statusLines=[headline,v.recordsComplete?"The records are complete.":"The records are incomplete, so this result is not final.",...(!v.recordsComplete||moves.length?[openStepSentence(moves)]:[])];
  const status=statusLines.join(" ");
  const setting=stepLinks(e,v.step);
  const table=readerTable(e,v.step);
  const selectedRows=setting.counted.flatMap(({p,ties})=>ties.map(t=>({p,t})));
  const blocks=rowWords(tableLetters(table,selectedRows));
  const unconfirmedParticipants=setting.counted.filter(m=>participated(m.p)&&m.p.leftDiscussion!=="no"&&!(m.p.decided==="yes"&&m.p.leftDecision==="no"));
  const participationAssumed=unconfirmedParticipants.length>0;
  const timingAssumed=setting.counted.some(m=>m.ties.some(t=>countedByDate(t)));
  const overlapAssumed=setting.counted.some(m=>m.ties.some(t=>countedByVagueness(t)));
  const rule=v.step===1?(setting.payers.length?"A funder has a qualifying potential gain.":setting.leaders.length?(setting.majority?"A leader’s direct link or a direct-link majority sets step 1; both are present.":"A leader’s direct link sets step 1."):"A direct-link majority sets step 1."):
    v.step===2?(setting.counted.every(m=>m.p.leftDiscussion==="no")?"A direct link for a member who joined the discussion sets step 2.":"Step 2 counts a direct link for a member who took part or could have taken part."):
    v.step===3?"Step 3 counts an indirect link for a funder or a member who took part or could have taken part, unless step 1 or 2 applies.":
    v.step===4?"All qualifying links belong to members who stayed out of discussion and decision.":
    v.step===5?"Complete records establish no qualifying member or funder link.":
    v.result==="Link found, not placed"?"The recorded links cannot set a step because required facts are missing.":
    "The available records cannot establish a step; step 5 would require complete records.";
  const why=line(rule,v.headline.refs);
  const selectedMultiplicity=table.filter(g=>g.outcome.selected).reduce((n,g)=>n+g.members,0);
  const selectedUnique=memberCount("members represented by the step rows",selectedRows.map(r=>r.p)).numerator;
  const stableAssumed=v.step===v.withoutStep&&v.result===v.withoutResult&&(timingAssumed||overlapAssumed);
  const fixedRows=tableLetters(table,links(e).filter(({p,t})=>v.withoutStepBasis.some(r=>r.person===p.name&&r.payer===t.payer&&r.purpose===t.purpose&&r.refs.some(ref=>t.refs.includes(ref)))));
  const basis=blocks?line("Links setting the step: "+blocks+(selectedMultiplicity>selectedUnique?"; "+selectedUnique+" distinct members across these rows":"")+(stableAssumed&&fixedRows.length?"; "+rowWords(fixedRows)+" suffice without link assumptions":"")+".",setting.counted.flatMap(m=>m.ties.flatMap(t=>t.refs))):undefined;
  const selecting=setting.counted.flatMap(m=>m.ties);
  const rules=[
    ...(v.step===1&&setting.majority&&setting.linkedGroup.total!==memberCount("listed members",e.people,p=>p.decided==="yes"&&p.leftDecision==="no").numerator?[line("The decision count includes eligible members whose votes are unknown.",e.coverage.roster.refs)]:[]),
    ...(participationAssumed&&!e.votingRule&&unconfirmedParticipants.some(({p})=>p.leftDecision!=="yes")?[line("Where individual decision participation is unknown, AskRigor assumes each listed member could decide unless the record says otherwise.",e.coverage.roster.refs)]:[]),
    ...unconfirmedParticipants.filter(({p})=>p.leftDecision==="yes").map(({p})=>line(withdrawalCountingLine(e,p),[...e.coverage.roster.refs,...p.refs])),
    ...(e.votingRule&&selectedRows.length?[line("The scale counts discussion even where a member’s vote is not identified; the published voting rule is shown below.",e.votingRule.refs)]:[]),
    ...(timingAssumed?[line("AskRigor treats undated declarations as within the reporting years unless contrary evidence rules them out"+(e.people.some(p=>p.ties.some(t=>t.missingDate==="reporting years"))?", even where those years are unknown":"")+" ("+rowWords(tableLetters(table,selectedRows.filter(({t})=>countedByDate(t))))+").",selecting.filter(t=>countedByDate(t)).flatMap(t=>t.refs))]:[]),
    ...(timingAssumed&&table.some(g=>g.outcome.reason.startsWith("date")&&!g.outcome.assumedDate)?[line("Dated records need evidence of overlap with reporting years.",table.filter(g=>g.outcome.reason.startsWith("date")&&!g.outcome.assumedDate).flatMap(g=>g.refs))]:[]),
    ...(overlapAssumed?[line("Under AskRigor’s rule, a reported health-company set-up role counts as direct if its relevance to the advice cannot be ruled out; this does not establish ownership or a relevant product ("+rowWords(tableLetters(table,selectedRows.filter(({t})=>countedByVagueness(t))))+").",selecting.filter(t=>countedByVagueness(t)).flatMap(t=>t.refs))]:[]),
  ];
  const assumptions=v.listAssumptionLines.filter(l=>!l.text.startsWith("Without those links"));
  if(v.step!==v.withoutStep||v.result!==v.withoutResult){
    const assumed=selectedRows.filter(({p,t})=>v.stepCounted.some(r=>r.person===p.name&&r.payer===t.payer&&r.purpose===t.purpose&&r.refs.some(ref=>t.refs.includes(ref))));
    const rows=v.withoutStep?v.withoutStepBasis:v.withoutUnplaced;
    const remaining=links(e).filter(({p,t})=>!assumed.some(a=>a.p===p&&a.t===t)&&rows.some(r=>r.person===p.name&&r.payer===t.payer&&r.purpose===t.purpose&&r.refs.some(ref=>t.refs.includes(ref))));
    const removedWords=rowWords(tableLetters(table,assumed)), remainingWords=rowWords(tableLetters(table,remaining));
    const result=v.withoutStep?"step "+v.withoutStep:v.withoutResult;
    const reason=v.withoutStep===5?"the complete remaining records establish no qualifying link":
      v.withoutStep?remainingWords?"the result would rest on "+remainingWords:"a remaining funder link would set the step":
      v.withoutResult==="Link found, not placed"?"no step would be assigned. Those links would still be recorded but could not set a step"+(remainingWords?". Other unresolved links: "+remainingWords:"")+". Step 5 requires complete records showing no qualifying link":
      "the remaining records would not establish a step or show that all qualifying links are absent"+(remainingWords?"; see "+remainingWords:"");
    assumptions.push(line( "Without those links counted under the assumptions ("+removedWords+"), the result would be "+result+": "+reason+".",[...v.stepCounted.flatMap(t=>t.refs),...rows.flatMap(r=>r.refs)]));
  }
  return {status,statusLines,why,basis,rules,moves,assumptions,steps:readerStepLines(e,v,moves)};
}
export const readerScaleIntro = "Step 1 is the most concern and step 5 the least. The step is about members’ and funders’ links, not whether the recommendation is correct.";
export const readerLinkDefinitions = [DIRECT_LINK_DEFINITION, INDIRECT_LINK_DEFINITION];
export const readerDefinitions = [
  ...readerLinkDefinitions,
  ownershipRuleCopy(), REPORTING_YEARS+" "+timingRuleCopy(),
];

export function readerParticipationRule(e: GuidelineEntry,v: ReaderView) {
  return e.votingRule ? [] : [
        line("Leaving a decision alone does not establish withdrawal from the discussion.",e.coverage.roster.refs),
    ...(v.decisionAssumption?[line(v.decisionAssumption,e.coverage.roster.refs)]:[]),
  ];
}
export function readerCheckReason(e: GuidelineEntry,v:ReaderView,i:number): Line[] {
  const c=v.checks[i]!;
  const key=["first","second",...Object.keys(STATEMENTS)][i]!;
  const gaps=c.outcome===OUTCOME.unknown?checkGaps(e,key):[];
  const suffix=gaps.length?" "+checkGapOwnerSentence(gaps):"";
  if(i===0){
    const table=readerTable(e,v.step);
    const yes=table.filter(g=>g.outcome.money==="yes");
    const unknown=table.filter(g=>g.outcome.money==="unknown");
    if(yes.length){
      const fixed=yes.filter(g=>!g.outcome.assumedDate);
      const available=fixed.length?fixed:yes;
      const chosen=available.find(g=>g.rows[0]!.t.kind==="personal"&&g.outcome.selected)??available.find(g=>g.rows[0]!.t.kind==="personal")??available[0]!;
      return [line((chosen.rows[0]!.t.kind==="personal"?"A personal payment from a health company":"A qualifying personal ownership stake")+(fixed.length?" is established by ":" counts under the undated-declaration rule: ")+rowWords([chosen.letter])+"."+firstCheckUnrelatedSentence(chosen.rows[0]!.t),chosen.refs)];
    }
    if(unknown.length) return [line("Even payments about other products can count for this check. The records cannot establish that payments or qualifying stakes were absent: "+rowWords(unknown.map(g=>g.letter))+(unknown.length===1?" remains":" remain")+" unresolved."+suffix,[...unknown.flatMap(g=>g.refs),...gaps.flatMap(g=>g.refs)])];
  }
  return [line(c.text,c.refs)];
}
export function readerChecks(v: ReaderView) {
  return [OUTCOME.unmet,OUTCOME.unknown,OUTCOME.met].map(outcome=>({
    outcome,
    label: outcome===OUTCOME.unknown?"Can't tell":outcome,
    checks:v.checks.filter(c=>c.outcome===outcome),
  }));
}
export const READER_CHECKS_INTRO = () => "The 12 checks do not determine the step. Two assess member links, ten how the advice was made and reported. " + CHECK_RESULT_NOTE;

// Each classified kind has a concrete reason, not a pointer to a separate method page.
export function readerLinkReasons(e: GuidelineEntry) {
  const groups=new Map<string,LinkRow[]>();
  for(const r of links(e)) {
    const level=tieLevel(r.t);
    if(level!=="direct"&&level!=="indirect") continue;
    const key=r.t.kind+":"+level;
    const group=groups.get(key)??[]; group.push(r); groups.set(key,group);
  }
  return [...groups].map(([key,rows])=>{
    const [kind,level]=key.split(":");
    const reason=kind==="personal" ? level==="direct" ? "personal payments from a company that sells a product this advice is about" : "personal payments from a health company with a link to a different subject" :
      kind==="employer" ? "company support to a member’s workplace, rather than a personal payment" :
      kind==="study" ? "a recorded role in research used as evidence for this advice" :
      kind==="ownership" ? level==="direct" ? "a company founding, set-up or ownership link involving a product about the advice, including the declared overlap rule explained above" : "a company role without a personal stake or in a different health field" :
      kind==="practice" ? "a recorded interest in providing the treatment" :
      "a related office, research role or other recorded relationship within the reporting years";
    return {key,rows,...line(count(members(rows).length,"member")+" with "+level+" links of this kind: "+reason+" ("+list(rows.map(r=>r.t.payer))+").",rows.flatMap(r=>r.t.refs))};
  });
}
