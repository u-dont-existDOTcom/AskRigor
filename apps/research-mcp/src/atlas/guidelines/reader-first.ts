import type { GuidelineEntry, Member, Tie } from "./entry.js";
import { derive, isEarlierStance, tieLevel, stepLinks, possibleLevels, dateAssumptionApplies, effectivePeriod, countedByDate, countedByVagueness, money, decisionGroup, participated } from "./derive.js";
import { guidelineView, type Line } from "./view.js";
import { SCALE, SCALE_INTRO, LINK_NOTE, OUTCOME, timingRuleCopy, ownershipRuleCopy, REPORTING_YEARS, STATEMENTS, methodNote, gapOwner, gapText, gapSummary, checkGaps } from "./reader-copy.js";

// Reader-facing facts are assembled from entry fields; the long record remains available in full.
const line = (text: string, refs: string[] = []): Line => ({ text, refs: [...new Set(refs)] });
const sentence = (text: string) => /[.!?]$/u.test(text) ? text : text + ".";
const count = (n: number, singular: string, plural = singular + "s") => n + " " + (n === 1 ? singular : plural);
const list = (values: string[]) => new Intl.ListFormat("en", {type: "conjunction"}).format([...new Set(values)]);
export const readerTitle = (e: GuidelineEntry) => e.title;

type ReaderView = ReturnType<typeof guidelineView>;
type LinkRow = { p: Member; t: Tie };
const links = (e: GuidelineEntry): LinkRow[] => e.people.flatMap(p => p.ties.filter(t => !isEarlierStance(t)).map(t => ({p,t})));
const members = (rows: LinkRow[]) => [...new Set(rows.map(r => r.p))];
const linkKind = (t: Tie) => t.readerKind ?? (t.kind === "personal" ? "personal payments or fees"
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
export function participationFacts(ps: Member[], group: string): Line[] {
  if (!ps.length) return [];
  const discussed=ps.filter(p=>p.leftDiscussion==="no").length;
  const withdrawn=ps.filter(p=>p.leftDiscussion==="yes").length;
  const decided=ps.filter(p=>p.decided==="yes"&&p.leftDecision==="no").length;
  const excluded=ps.filter(p=>p.leftDecision==="yes").length;
  const scope=count(ps.length,group,group.replace("member","members"));
  const refs=ps.flatMap(p=>p.refs);
  return [
    ...(discussed?[line("Discussion among the "+scope+": "+discussed+" recorded as participating.",refs)]:[]),
    ...(withdrawn?[line("Discussion among the "+scope+": "+withdrawn+" recorded as staying out.",refs)]:[]),
    ...(discussed+withdrawn<ps.length?[line("Discussion among the "+scope+": the record does not identify participation for "+(ps.length-discussed-withdrawn)+".",refs)]:[]),
    ...(decided?[line("Decision among the "+scope+": "+decided+" individually recorded as deciding.",refs)]:[]),
    ...(excluded?[line("Decision among the "+scope+": "+excluded+" recorded as staying out.",refs)]:[]),
    ...(decided+excluded<ps.length?[line("Decision among the "+scope+": the record does not identify which of "+(ps.length-decided-excluded)+" members voted.",refs)]:[]),
  ];
}
export { gapOwner };
export function readerSummary(e: GuidelineEntry,v:ReaderView):Line[] {
  const setting=stepLinks(e,v.step);
  const rows=setting.counted.flatMap(({p,ties})=>ties.map(t=>({p,t})));
  const pending=links(e).filter(({t})=>v.step?tieLevel(t)==="unknown":tieLevel(t)!=="none");
  const shown=rows.length?rows:pending;
  const ps=members(shown);
  const tally=readerTally(e);
  const scope=readerMemberScope(e,ps);
  const parts=[...(scope.declared?[scope.declared+" of the "+tally.declared.length+" members with links in reported interests"]:[]),
    ...(scope.outside?[scope.outside+" of the "+tally.outside.length+" members with links found only outside those records"]:[])];
  const first=ps.length?line((rows.length?"The result uses ":"AskRigor found, but did not use, ")+list(shown.map(({t})=>linkKind(t)))+" involving "+list(parts)+".",shown.flatMap(({t})=>t.refs)):
    setting.payers.length?line("A funder has a recorded potential financial gain.",setting.payers.flatMap(p=>p.refs)):
    line(e.people.length?"The available records establish no qualifying member link.":"AskRigor could not identify any panel member.",e.coverage.roster.refs);
  const discussed=ps.filter(p=>p.leftDiscussion==="no").length;
  const withdrawn=ps.filter(p=>p.leftDiscussion==="yes").length;
  const participation=ps.length?(discussed?line("Of these "+count(ps.length,"member")+", "+discussed+(discussed===1?" was":" were")+" recorded as participating in the discussion of the advice.",ps.flatMap(p=>p.refs)):
    line(withdrawn===ps.length?"The records show "+(ps.length===1?"this member":"these "+ps.length+" members")+" stayed out of discussion.":"The records do not establish participation in discussion for "+(ps.length===1?"this member":"these "+ps.length+" members")+".",ps.flatMap(p=>p.refs))):undefined;
  const gaps=e.recordGaps??[];
  const owners=list(gaps.map(g=>gapOwner(e,g.group)));
  const completeness=line(v.recordsComplete?"The records meet AskRigor’s requirements for completeness.":"The records are incomplete"+(owners?" because of gaps in "+owners:"")+".",gaps.flatMap(g=>g.refs));
  return [first,...(participation?[participation]:[]),completeness];
}
export function readerListRow(e: GuidelineEntry,v:ReaderView) {
  return {title:readerTitle(e),maker:e.issuer,advice:v.advice,summary:readerSummary(e,v),result:v.step?"Step "+v.step+": "+SCALE[v.step-1]!.split(" — ")[0]:v.recordResult};
}
export function readerRecommendation(e: GuidelineEntry, v: ReaderView): Line[] {
  const c = e.readerContext;
  return [
    line(e.issuer + (c ? " is " + sentence(c.maker.text) : "."), c?.maker.refs ?? e.recommendationRefs),
    line(v.advice, c?.advice.refs ?? e.recommendationRefs),
    line(e.issuer+"’s recommendation strength: "+e.strength.replace(/[.]$/u,"")+(c? " — "+sentence(c.strengthMeaning.text):"."), c?.strengthMeaning.refs ?? e.recommendationRefs),
    line(e.issuer+"’s certainty: "+sentence(e.certainty), e.recommendationRefs),
  ];
}

type ReadGroup = { label: string; refs: string[] };
export function readerReadGroups(e: GuidelineEntry): ReadGroup[] {
  const seen = new Set<string>();
  const groups: ReadGroup[] = [
    { label: "The recommendation and its evidence", refs: [...e.recommendationRefs,...e.coverage.study.refs] },
    { label: "The panel list and records of members’ reported interests", refs: [...e.coverage.roster.refs,...e.people.flatMap(p=>p.refs),...e.people.flatMap(p=>p.ties.filter(t=>t.provenance==="guideline declaration").flatMap(t=>t.refs))] },
    { label: "Payment records and other records about members", refs: [...e.coverage.money.refs,...e.people.flatMap(p=>p.ties.filter(t=>t.provenance!=="guideline declaration").flatMap(t=>t.refs))] },
    { label: "Statements about funding, voting and how the recommendation was made", refs: [...e.coverage.funders.refs,...Object.values(e.checks).flatMap(c=>c.refs)] },
    { label: e.issuer+"’s identity and recommendation wording", refs: Object.values(e.readerContext ?? {}).flatMap(c=>c.refs) },
    { label: "Other cited material", refs: Object.keys(e.sources) },
  ];
  return groups.map(g=>({ ...g, refs: [...new Set(g.refs)].filter(id=>{
    if (seen.has(id) || !e.sources[id] || e.sources[id]!.access === "not reached") return false;
    seen.add(id); return true;
  }) })).filter(g=>g.refs.length);
}
function readDepth(s: GuidelineEntry["sources"][string]) {
  return s.access==="indexed extract"?"seen only as a search-engine extract":
    s.depth==="full text"?"read in full":s.depth==="abstract"?"read the study summary":"read in part";
}
export function readerDocumentRows(e: GuidelineEntry):Line[] {
  const docs=new Map<string,{label:string;refs:string[]}>();
  for(const g of readerReadGroups(e)) for(const id of g.refs){
    const s=e.sources[id]!, url=new URL(s.url);
    url.hash="";
    const register=url.hostname.includes("openpaymentsdata.cms.gov");
    if(register) url.search="";
    const key=url.href+"|"+readDepth(s);
    if(!docs.has(key)){
      const name=register?"CMS Open Payments (US government register of payments from health companies)":anonymousText(e,s.page)
        .replace(/\b(?:[A-Z]\.\s*)?[A-Z][\p{L}’-]+(?:,?\s*)$/u,match=>e.people.some(p=>p.name.split(" ").some(n=>match.includes(n)&&n.length>2))?"member record":match);
      docs.set(key,{label:g.label+": "+name+" — "+readDepth(s)+".",refs:[]});
    }
    docs.get(key)!.refs.push(id);
  }
  return [...docs.values()].map(d=>line(d.label,d.refs));
}
export function readerAccessCounts(e:GuidelineEntry):Line[] {
  return readerReadGroups(e).map(g=>{
    const counts=new Map<string,number>();
    for(const id of g.refs){
      const s=e.sources[id]!, label=s.access+", "+s.depth;
      counts.set(label,(counts.get(label)??0)+1);
    }
    return line(g.label+": "+list([...counts].map(([label,n])=>n+" × "+label))+".",g.refs);
  });
}
export function readerChecked(e: GuidelineEntry): Line[] {
  const groups=readerDocumentRows(e);
  const register=e.people.filter(p=>p.registerSearch);
  const registerLine=register.length?line("CMS Open Payments: searched for "+register.filter(p=>p.registerSearch?.status==="searched").length+" of "+e.people.length+" listed members; the register does not cover "+register.filter(p=>p.registerSearch?.status==="not covered").length+" in their recorded roles; "+register.filter(p=>p.registerSearch?.status==="not searched").length+" were not searched.",register.flatMap(p=>p.registerSearch!.refs)):undefined;
  return [readerDeclarationRead(e), ...groups,...(registerLine?[registerLine]:[]),
    line("AskRigor did not judge whether the advice is right or whether you should follow it.")];
}

export function readerDeclarationRead(e: GuidelineEntry): Line {
  const forms=e.people.filter(p=>p.declarationRead==="yes").length;
  const summary=e.people.some(p=>p.declarationStatement||p.ties.some(t=>t.provenance==="guideline declaration"&&p.declarationRead!=="yes"));
  return line((summary?e.issuer+" published a summary of interests that AskRigor read. ":"")+
    forms+" of "+e.people.length+" listed individual interest forms were read in full.",[...e.coverage.money.refs,...e.people.flatMap(p=>p.refs)]);
}
export type ReaderFact = Line & { rows: LinkRow[]; fields?: Line[]; quotations?: (Line & {record: string})[] };
const basisLabel = (p: Member,t: Tie) => t.provenance === "guideline declaration" ? p.declarationRead === "yes" ? "Individual interest form" : "Published summary of interests" : t.provenance === "register" && t.kind!=="study" ? "Public register" : "Other public record";
const escapeRegex=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/gu,"\\$&");
export function anonymousText(e: GuidelineEntry,text:string,replacement="the member") {
  return e.people.reduce((s,p)=>{
    const last=p.name.split(" ").at(-1)!;
    return s.replace(new RegExp(escapeRegex(p.name),"giu"),replacement)
      .replace(new RegExp("\\b(?:Dr\\.?|[A-Z]\\.)\\s+"+escapeRegex(last)+"\\b","giu"),replacement);
  },text);
}

export function readerTally(e: GuidelineEntry) {
  const declared = e.people.filter(p=>p.ties.some(t=>!isEarlierStance(t)&&t.provenance==="guideline declaration"));
  const outside = e.people.filter(p=>!declared.includes(p)&&p.ties.some(t=>!isEarlierStance(t)));
  const none = e.people.filter(p=>!declared.includes(p)&&!outside.includes(p));
  return {declared,outside,none,lines:[
    line(count(declared.length,"member")+" with a reported link in "+(declared.length===0?"the available interest records":declared.every(p=>p.declarationRead==="yes")?"individual forms":e.issuer+"’s published summary of interests")+".",declared.flatMap(p=>p.refs)),
    line(count(outside.length,"more member")+" with a link found only in another public record.",outside.flatMap(p=>p.refs)),
    line(count(none.length,"member")+" with no link recorded in the material AskRigor read.",none.flatMap(p=>p.refs)),
    ...(none.length&&(!e.coverage.money.complete||!e.coverage.study.complete)?[line("This is not a finding that those "+count(none.length,"member")+" were fully checked.",[...e.coverage.money.refs,...e.coverage.study.refs])]:[]),
  ]};
}
export function readerMemberScope(e: GuidelineEntry, ps: Member[]) {
  const tally=readerTally(e);
  return {
    declared: tally.declared.filter(p=>ps.includes(p)).length,
    outside: tally.outside.filter(p=>ps.includes(p)).length,
    total:ps.length,
    text:ps.length+" members: "+tally.declared.filter(p=>ps.includes(p)).length+" of the "+tally.declared.length+" with reported links, "+tally.outside.filter(p=>ps.includes(p)).length+" of the "+tally.outside.length+" with outside-record-only links",
  };
}
export function memberBlockNumber(e: GuidelineEntry,p: Member) {
  return e.people.filter(p=>p.ties.some(t=>!isEarlierStance(t))).indexOf(p)+1;
}
export function readerUse(e: GuidelineEntry,p:Member,t:Tie,step:number) {
  const selected=stepLinks(e,step).counted.some(m=>m.p===p&&m.ties.includes(t));
  const level=tieLevel(t);
  if(selected) return "Used for the result"+(countedByDate(t)?" on the assumption that the undated reported link falls inside the reporting years":"")+".";
  if(level==="unknown") return "Unresolved (not used for the result): "+(effectivePeriod(t)==="unknown"?"the records do not show whether the link falls in the years members had to report":t.industryPayer==="unknown"?"the payer's health-company status is not established":"the records do not establish whether this relationship meets the rules for being used")+".";
  if(level==="none") return "Not used: "+(t.afterDecision?"the record is after the decision":effectivePeriod(t)==="no"?"the link is outside the reporting years":t.inField==="no"&&t.industryPayer==="no"?"the payer is not a health company and the work concerns a different subject":t.industryPayer==="no"?"the payer is not a health company and no qualifying related role is established":t.inField==="no"?"the recorded work is outside the subject of this advice":"the link does not meet the relationship rule")+".";
  if(!participated(p)&&step!==4&&!p.chair) return "Not used for the present result: participation is not established or the member stayed out.";
  return "Not used for the present result: a different qualifying link determines the result.";
}
export function readerFacts(e: GuidelineEntry): ReaderFact[] {
  const fact = (text: string, refs: string[] = [], rows: LinkRow[] = []): ReaderFact => ({...line(text,refs),rows});
  const facts: ReaderFact[]=[];
  const step=derive(e,e.checked).step;
  for (const {p,t} of links(e)) {
    const fields=[
      line("Record: "+basisLabel(p,t)+".",t.refs),
      line("Recorded relationship: "+sentence(anonymousText(e,t.companyProductChecks?.length?t.purpose:t.readerDescription??t.purpose)),t.refs),
      ...(t.kind==="personal"&&t.inField==="yes"&&(t.industryPayer??"yes")==="yes"?[line(t.payer.includes(",")||t.payer.includes(" and ")?"At least one listed payer is a company that sells a product this advice is about.":"The payment comes from a company that sells a product this advice is about.",t.refs)]:[]),
      ...(t.inField==="unknown"?[line(countedByVagueness(t)?"The records are too vague to rule out overlap with this advice.":"The relationship of this link to the advice is not established.",t.refs)]:[]),
      ...(t.companyProductChecks??[]).map(c=>line("Product check: "+sentence(c.company+": "+c.text),c.refs)),
      line("Timing: "+sentence(t.kind==="employer"?t.dates.replace("dates of payments absent","dates of funding absent"):t.dates),t.refs),
      line(readerUse(e,p,t,step),t.refs),
      ...(t.payments??[]).map(payment=>line("Listed amount: "+(payment.amount===null?"not stated":(payment.currency??"currency unknown")+" "+payment.amount)+".",t.refs)),
    ];
    const quote=t.declarationQuote;
    const quoted=quote?anonymousText(e,quote.text,"[member name omitted]"):"";
    const quotations=quote?[{...line(quoted,quote.refs),record:basisLabel(p,t)+(quoted!==quote.text?" (member name omitted)":"")}]:[];

    facts.push({...fact(anonymousText(e,t.payer),t.refs,[{p,t}]),fields,quotations});
  }
  for(const row of participationFacts(e.people,"listed member")) facts.push(fact(row.text,row.refs));
  if(e.votingCount!==undefined) facts.push(fact(count(e.votingCount,"vote")+" reported.",e.votingRule?.refs??e.coverage.roster.refs));
  if(e.votingRule?.tally) facts.push(fact(e.votingRule.tally.for+" votes for the advice and "+e.votingRule.tally.against+" against.",e.votingRule.tally.refs));
  if (e.votingRule) {
    facts.push(fact(e.votingRule.text,e.votingRule.refs));
    facts.push(fact("The unnamed members without voting rights cannot be matched to the members with links.",e.votingRule.refs));
    facts.push(fact("AskRigor counts a member’s qualifying link because the member discussed the advice, whether or not the record identifies the vote.",e.votingRule.refs));
  }
  for (const p of e.payers) facts.push(fact("Guideline funder: "+p.name+". "+sentence(p.control),p.refs));
  return facts;
}

type GapGroup = NonNullable<GuidelineEntry["recordGaps"]>[number]["group"];
export const gapHeading = (e: GuidelineEntry, group: GapGroup) =>
  group === "maker" ? "What " + e.issuer + "’s published records leave unresolved" :
  group === "askrigor" ? "What AskRigor did not obtain or check" : "What the public payment register does not cover";
export function readerGaps(e: GuidelineEntry) {
  return (["maker","askrigor","no public register"] as const).flatMap(group=>{
    const gaps = (e.recordGaps??[]).filter(g=>g.group===group);
    return gaps.length ? [{group, heading:gapHeading(e,group), lines:gaps.map(g=>line(g.text.replace(/The maker\b/gu,e.issuer).replace(/the maker\b/gu,e.issuer),g.refs))}] : [];
  });
}

// Use the actual scale classifier’s return type rather than declaring a second vocabulary.
type FutureLevel = Exclude<ReturnType<typeof tieLevel>, "unknown">;
const options = (x: Tie["inField"]) => x === "unknown" ? ["yes","no"] as const : [x];
// These are hypothetical completions of recorded missing facts, not new actual link judgments.
export function futureLevels(t: Tie): FutureLevel[] {
  const now = tieLevel(t);
  if (now === "none" || isEarlierStance(t)) return ["none"];
  if (now !== "unknown" && !countedByDate(t) && !countedByVagueness(t)) return [now as FutureLevel];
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
  return [...found];
}
const fixedLink = (r: LinkRow) => !futureLevels(r.t).includes("none") && futureLevels(r.t).length > 0;
const fixedDirect = (r: LinkRow) => futureLevels(r.t).length === 1 && futureLevels(r.t)[0] === "direct";
const canSitOut = (p: Member) => p.leftDiscussion !== "no" && p.leftDecision !== "no";
const mayTakePart = (p: Member) => participated(p) || (p.leftDiscussion === "unknown" && p.leftDecision === "unknown");
const canSet = (r: LinkRow, level: FutureLevel) => futureLevels(r.t).includes(level);
const uncertainRow = (r: LinkRow) => !isEarlierStance(r.t) && (r.t.inPeriod==="unknown" || r.t.inField==="unknown" || r.t.industryPayer==="unknown" || tieLevel(r.t)==="unknown" || countedByDate(r.t) || countedByVagueness(r.t));
export type ReaderMove = Line & { step: number; rows: LinkRow[] };
export function readerMoves(e: GuidelineEntry,v:ReaderView): ReaderMove[] {
  if (v.recordsComplete && (!v.withoutStep || v.withoutStep===v.step)) return [];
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
  nums.delete(v.step);
  return [...nums].sort((a,b)=>a-b).map(step=>{
    const isBetter = better(step);
    const rows = step===1 ? all.filter(r=>uncertainRow(r) && canSet(r,"direct") && (r.p.chair||mayTakePart(r.p))) :
      step===2 ? all.filter(r=>uncertainRow(r) && canSet(r,"direct") && mayTakePart(r.p) || isBetter && canSet(r,"direct") && r.p.chair) :
      step===3 ? all.filter(r=>uncertainRow(r) && (canSet(r,"indirect")||isBetter&&canSet(r,"direct")) && mayTakePart(r.p) || isBetter && fixedDirect(r) && canSitOut(r.p)) :
      all.filter(r=>canSet(r,"direct")||canSet(r,"indirect"));
    let what = step===1 ? "A record establishing a direct link for a panel leader, a funder that stands to gain, or more than half of the members who decided." :
      step===2 ? (isBetter ? "Records ruling out a direct link at the top or a direct-link majority, while establishing at least one participating member with a direct link." : "Records establishing a direct link for a member who joined the discussion or decision.") :
      step===3 ? (isBetter ? "Records showing that no direct link remained among those who took part, and establishing at least one indirect link for a participating member or funder." : "Records establishing an indirect link for a participating member or an indirect benefit for a funder.") :
      step===4 ? "Complete records, no qualifying funder link, and proof that every member with a qualifying link stayed out of both the discussion and the decision; none may be a leader." :
      "Complete records establishing that no member or funder had a qualifying link.";
    // The same link rows and gap owners are used in the facts and in all affected move bullets.
    const evidence = rows.length ? " Already-recorded links to clarify: numbered member records "+list(members(rows).map(p=>String(memberBlockNumber(e,p))))+"." : "";
    const blocked = step===4 ? rows.filter(r=>tieLevel(r.t)==="unknown" && v.step===3 && !canSet(r,"direct") && canSet(r,"indirect")) : [];
    const block = blocked.length ? " Resolving the "+count(blocked.length,"undetermined link")+" ("+list(blocked.map(r=>r.t.payer))+") alone cannot change the present step 3. "+(blocked.length===1?"It could":"Those links could")+" prevent step 4 if "+(blocked.length===1?"it qualifies and the member":"they qualify and their members")+" did not stay out of both discussion and decision." : "";
    const relevant = gaps.filter(g=>!g.checks?.length || g.checks.some(k=>k==="first"||k==="second") || g.leader&&step===1 || g.funder&&step===1 || g.funderIndirect&&step===3);
    const owners = rows.length&&relevant.length ? " Other gaps listed above may also matter; these numbered records are not all the evidence needed." : "";
    return {step,rows,...line("What would move it to step "+step+": "+what+evidence+block+owners,[...rows.flatMap(({p,t})=>[...p.refs,...t.refs]),...relevant.flatMap(g=>g.refs)])};
  });
}
export function readerStepLines(e: GuidelineEntry,v:ReaderView,moves=readerMoves(e,v)): Line[] {
  const all=links(e);
  const fixed=all.filter(fixedLink);
  const fixedPersonal=all.filter(fixedDirect);
  const fixedLeader=fixedPersonal.find(r=>r.p.chair);
  const fixedMajority=decisionGroup(e,p=>fixedPersonal.some(r=>r.p===p&&!canSitOut(p))).minimum>decisionGroup(e,()=>true).total/2;
  const funder=e.payers.find(p=>p.direct==="yes"||p.indirect==="yes");
  const currentRefs=v.headline.refs;
  return [1,2,3,4,5].map(step=>{
    if(step===v.step) return line("Step "+step+": present result.",currentRefs);
    const move=moves.find(m=>m.step===step); if(move) return move;
    const reason=step===4&&e.people.length&&e.people.every(p=>p.leftDiscussion==="no") ? "the record says all "+e.people.length+" listed members took part in discussion" :
      v.step===1&&fixedLeader ? "a panel leader has a qualifying link that remains even without the assumptions" :
      v.step===1&&fixedMajority ? "the records establish a qualifying majority even without the assumptions" :
      funder?.direct==="yes" ? "the records establish a funder's potential gain from a product" :
      step===4&&funder ? "a qualifying funder link remains" :
      step===5&&fixed.length ? "at least one qualifying member link remains even without the assumptions" :
      step>=3&&fixedPersonal.some(r=>!canSitOut(r.p)) ? "at least one member's qualifying personal, company or study link remains and the member is recorded as participating" :
      v.recordsComplete ? "the complete records establish the present result" :
      "none of the recorded missing facts would meet this step's conditions";
    return line("Step "+step+" is not open: "+reason+".",[...currentRefs,...fixed.flatMap(r=>r.t.refs),...(funder?.refs??[]),...e.coverage.roster.refs]);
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
  const blocks=list(setting.counted.map(m=>String(memberBlockNumber(e,m.p))));
  const unconfirmedParticipants=setting.counted.filter(m=>participated(m.p)&&m.p.leftDiscussion!=="no"&&!(m.p.decided==="yes"&&m.p.leftDecision==="no"));
  const participationAssumed=unconfirmedParticipants.length>0;
  const timingAssumed=setting.counted.some(m=>m.ties.some(t=>countedByDate(t)));
  const overlapAssumed=setting.counted.some(m=>m.ties.some(t=>countedByVagueness(t)));
  const rule=v.step===1?(setting.payers.length?"A funder has a qualifying potential gain.":setting.leaders.length?"The step is set by a panel leader's direct link.":"The step is set by a majority of the decision group with direct links."):
    v.step===2?"The step counts "+count(setting.counted.length,"member")+" with direct links"+(timingAssumed||overlapAssumed?" under the assumptions below":"")+".":v.step===3?(setting.counted.length?"The step counts "+list(setting.counted.flatMap(m=>m.ties.map(t=>linkKind(t))))+" as indirect links"+(participationAssumed||timingAssumed?" under the assumptions below":"")+".":"The step is set by a funder's indirect link.") :
    v.step===4?"All qualifying links belong to members who stayed out of both discussion and decision.":v.step===5?"The complete records establish no qualifying link.":"There is not enough information about the links or panel to assign a step.";
  const why=line(rule,v.headline.refs);
  const basis=blocks?line("Numbered member records used for this step: "+blocks+".",setting.counted.flatMap(m=>m.ties.flatMap(t=>t.refs))):undefined;
  const selecting=setting.counted.flatMap(m=>m.ties);
  const rules=[
    ...(participationAssumed?[line("Actual participation is not established for "+count(unconfirmedParticipants.length,"member used for the result","members used for the result")+".",unconfirmedParticipants.flatMap(m=>m.p.refs)),line("AskRigor counts a listed member who could have decided as taking part.",e.coverage.roster.refs),line("Withdrawing from the vote does not establish that the member also stayed out of the discussion.",e.coverage.roster.refs)]:[]),
    ...(timingAssumed?[line("AskRigor assumes links reported for this guideline without dates fall in the years members were asked to report, unless other evidence rules this out.",selecting.filter(t=>countedByDate(t)).flatMap(t=>t.refs))]:[]),
    ...(overlapAssumed?[line("Under AskRigor’s rule, a reported company founding or set-up role counts as a direct link when the available records are too vague to rule out a connection to the advice; neither the product nor a financial stake is established by that assumption.",selecting.filter(t=>countedByVagueness(t)).flatMap(t=>t.refs))]:[]),
  ];
  const assumptions=v.listAssumptionLines.filter(l=>!l.text.startsWith("Without those links"));
  if(v.step!==v.withoutStep||v.result!==v.withoutResult){
    const rows=v.withoutStep?v.withoutStepBasis:v.withoutUnplaced;
    const names=rows.map(r=>e.people.find(p=>p.name===r.person)).filter((p):p is Member=>!!p);
    const remaining=list(names.map(p=>String(memberBlockNumber(e,p))));
    assumptions.push(line("Without those links counted under the stated assumptions, "+(v.withoutStep?"the result would be step "+v.withoutStep:"no step would be assigned")+"; "+(remaining?"the remaining records are in member blocks "+remaining:rows.length?"the remaining result rests on "+list(rows.map(r=>r.payer)):"no remaining qualifying link establishes a less uncertain result")+".",[...v.stepCounted.flatMap(t=>t.refs),...rows.flatMap(r=>r.refs)]));
  }
  return {status,statusLines,why,basis,rules,moves,assumptions,steps:readerStepLines(e,v,moves)};
}
export const readerScaleIntro = "Step 1 is the most concern and step 5 the least. The step is about members’ and funders’ links, not whether the recommendation is correct.";
export const readerDefinitions = [
  "A direct link is a personal payment from a health company whose product relates to the advice, a qualifying company founding or ownership link, or a role running or funding a study used as evidence for the advice.",
  "An indirect link can be a payment from a health company about something else, company funding paid to a member’s workplace, ownership in a different health field, a related society or research role not used as direct evidence, an earlier role or text whose position on this exact advice is not established, or a recorded interest in providing the treatment. An indirect link matters because a person's other work and funding can shape how they approach the question; it weighs less than a direct link.",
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
  const suffix=gaps.length?" "+gaps.map(g=>gapSummary(e,g)).join("; ")+".":"";
  const fullBase=suffix&&c.text.endsWith(suffix)?c.text.slice(0,-suffix.length):c.text;
  const draftingNote="This result concerns its role in drafting, not a finding of commercial influence.";
  const hasDraftingNote=key==="funding"&&fullBase.endsWith(draftingNote);
  const base=hasDraftingNote?fullBase.slice(0,-draftingNote.length).trimEnd():fullBase;
  const rows=i===0&&c.outcome===OUTCOME.unknown?links(e).filter(({t})=>(t.kind==="personal"||t.kind==="ownership")&&tieLevel(t)==="unknown"):[];
  return [...(hasDraftingNote?[line(draftingNote,c.refs)]:[]), ...(rows.length?[line(rows.every(r=>effectivePeriod(r.t)==="unknown")?"The records list "+list(rows.map(r=>r.t.payer))+", but do not establish whether those links fall within the reporting years.":"The records list "+list(rows.map(r=>r.t.payer))+", but leave facts needed to classify those links missing.",rows.flatMap(r=>r.t.refs))]:[]),
    ...(rows.some(({t})=>t.kind==="personal"&&t.inField==="no")?[line("For the first check, a payment from a health company can count even if it concerned a different product.",rows.filter(({t})=>t.kind==="personal"&&t.inField==="no").flatMap(r=>r.t.refs))]:[]),
    line(base,c.refs),...gaps.map(g=>line(g.text.replace(/The maker\b/gu,e.issuer).replace(/the maker\b/gu,e.issuer),g.refs))];
}
export function readerChecks(v: ReaderView) {
  return [OUTCOME.unmet,OUTCOME.unknown,OUTCOME.met].map(outcome=>({
    outcome,
    label: outcome===OUTCOME.unknown?"Can't tell":outcome,
    checks:v.checks.filter(c=>c.outcome===outcome),
  }));
}
export const READER_CHECKS_INTRO = (e:GuidelineEntry) => "The step describes links to members and funders. The 12 checks do not determine that step: two are about members’ links, and ten are about what "+e.issuer+" did and reported.";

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
      kind==="study" ? "a role running or funding a study used as evidence for this advice" :
      kind==="ownership" ? level==="direct" ? "a company founding, set-up or ownership link involving a product about the advice, including the declared overlap rule explained above" : "a company role without a personal stake or in a different health field" :
      kind==="practice" ? "a recorded interest in providing the treatment" :
      "a related office, research role or other recorded relationship within the reporting years";
    return {key,rows,...line(count(members(rows).length,"member")+" with "+level+" links of this kind: "+reason+" ("+list(rows.map(r=>r.t.payer))+").",rows.flatMap(r=>r.t.refs))};
  });
}
