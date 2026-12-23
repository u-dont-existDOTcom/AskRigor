import type { GuidelineEntry, Member, Tie } from "./entry.js";
import { derive, isEarlierStance, tieLevel, stepLinks, possibleLevels, dateAssumptionApplies, effectivePeriod, countedByDate, countedByVagueness, money, decisionGroup, participated } from "./derive.js";
import { guidelineView, type Line } from "./view.js";
import { SCALE, SCALE_INTRO, LINK_NOTE, OUTCOME, timingRuleCopy, ownershipRuleCopy, REPORTING_YEARS, methodNote, gapOwner, gapText, gapSummary, checkGaps } from "./reader-copy.js";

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
  : t.kind === "ownership" ? "company founding, ownership or rights"
  : t.kind === "practice" ? "income from providing the treatment"
  : t.kind === "other" && t.relatedResearchRole ? "roles in related research"
  : t.kind === "position" ? "earlier roles or texts with the direction on this advice not established"
  : "other work or relationships");
const linkSubject = (t: Tie) => t.kind === "study" ? "" : t.inField === "yes" ? " about this advice" :
  t.inField === "no" ? " about a different subject" : " whose relation to this advice was not established";
const titlesFor = (rows: LinkRow[]) => list(rows.map(({t}) => linkKind(t) + linkSubject(t)));
function participationSummary(ps: Member[]) {
  if (!ps.length) return "the record identifies no member in this group";
  const discussed = ps.filter(p => p.leftDiscussion === "no").length;
  const decided = ps.filter(p => p.decided === "yes" && p.leftDecision === "no").length;
  const out = ps.filter(p => p.leftDiscussion === "yes" && p.leftDecision === "yes").length;
  const result = [
    discussed ? count(discussed, "member") + " took part in discussion" : "",
    decided ? count(decided, "member") + " took part in the decision" : "",
    out ? count(out, "member") + " stayed out of both" : "",
    ps.some(p => p.leftDiscussion === "unknown" || p.leftDecision === "unknown") ? "individual participation was not fully established" : "",
  ].filter(Boolean);
  return result.length ? result.join("; ") : "the records do not establish individual participation";
}
export { gapOwner };
export function readerSummary(e: GuidelineEntry, v: ReaderView): [Line, Line] {
  const setting = stepLinks(e, v.step);
  const rows = setting.counted.flatMap(({p,ties}) => ties.map(t => ({p,t})));
  const ps = members(rows);
  const unresolved = links(e).filter(({t}) => possibleLevels(t).length);
  const scope = count(e.people.length, e.coverage.roster.complete ? "listed panel member" : "identified member");
  const first = ps.length ? `${v.step===3&&!links(e).some(({t})=>t.kind==="personal"&&t.inField==="yes")?"The available records establish no personal health-company payment relating to this advice; ":""}${ps.length} of ${scope} had records of ${titlesFor(rows)}; ${participationSummary(ps)}${setting.payers.length ? "; " + count(setting.payers.length,"funder") + " had a recorded potential benefit" : ""}.` :
    setting.payers.length ? count(setting.payers.length,"funder") + " had a recorded potential benefit if the advice is followed." :
    unresolved.length ? `${members(unresolved).length} of ${scope} had records of ${titlesFor(unresolved)}; dates, the company’s connection to this advice or the payer remain uncertain.` :
    e.people.length ? `Among ${scope}, the available records did not establish a related company payment, company role or study role.` : "AskRigor could not identify any panel member.";
  const gaps = e.recordGaps ?? [];
  const owners = list(gaps.map(g => gapOwner(e,g.group)));
  const second = v.recordsComplete ? "The records meet AskRigor’s requirements for completeness." :
    "The records are incomplete" + (owners ? "; gaps concern " + owners : "") + ".";
  return [line(first, [...rows.flatMap(({p,t}) => [...p.refs,...t.refs]),...setting.payers.flatMap(p=>p.refs),...(!ps.length ? unresolved.flatMap(({t})=>t.refs) : [])]), line(second,gaps.flatMap(g=>g.refs))];
}

export function readerRecommendation(e: GuidelineEntry, v: ReaderView): Line[] {
  const c = e.readerContext;
  return [
    line(e.issuer + (c ? " is " + sentence(c.maker.text) : "."), c?.maker.refs ?? e.recommendationRefs),
    line(v.advice, c?.advice.refs ?? e.recommendationRefs),
    line("The maker’s strength term: " + sentence(e.strength) + (c ? " " + sentence(c.strengthMeaning.text) : ""), c?.strengthMeaning.refs ?? e.recommendationRefs),
    line("The maker’s certainty: " + sentence(e.certainty), e.recommendationRefs),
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
    { label: "The maker’s identity and recommendation wording", refs: Object.values(e.readerContext ?? {}).flatMap(c=>c.refs) },
    { label: "Other cited material", refs: Object.keys(e.sources) },
  ];
  return groups.map(g=>({ ...g, refs: [...new Set(g.refs)].filter(id=>{
    if (seen.has(id) || !e.sources[id] || e.sources[id]!.access === "not reached") return false;
    seen.add(id); return true;
  }) })).filter(g=>g.refs.length);
}
export function readerChecked(e: GuidelineEntry): Line[] {
  const groups = readerReadGroups(e).map(g=>{
    const descriptions = new Map<string,number>();
    for (const id of g.refs) {
      const s = e.sources[id]!;
      const label = s.access === "official index" ? "official index record" :
        s.access === "indexed extract" ? "indexed extract" :
        s.access === "labelled copy" ? (s.depth === "full text" ? "full text in a labelled copy" : s.depth === "abstract" ? "abstract in a labelled copy" : "extract from a labelled copy") :
        s.depth === "full text" ? "full text opened" : s.depth === "abstract" ? "abstract opened" : "extract from an opened source";
      descriptions.set(label,(descriptions.get(label)??0)+1);
    }
    const details = [...descriptions].map(([label,n])=>n + " × " + label);
    return line(g.label + ": " + list(details) + ".", g.refs);
  });
  const register=e.people.filter(p=>p.registerSearch);
  const registerLine=register.length?line("CMS Open Payments: searched for "+register.filter(p=>p.registerSearch?.status==="searched").length+" of "+e.people.length+" listed members; the register does not cover "+register.filter(p=>p.registerSearch?.status==="not covered").length+" in their recorded roles; "+register.filter(p=>p.registerSearch?.status==="not searched").length+" were not searched.",register.flatMap(p=>p.registerSearch!.refs)):undefined;
  const forms = e.people.filter(p=>p.declarationRead==="yes").length;
  return [line(`${forms} of ${count(e.people.length,"listed individual declaration")} ${e.people.length===1?"was":"were"} read in full.`,e.people.filter(p=>p.declarationRead==="yes").flatMap(p=>p.refs)), ...groups,...(registerLine?[registerLine]:[]),
    line("AskRigor did not judge whether the advice is right or whether you should follow it.")];
}

export type ReaderFact = Line & { rows: LinkRow[] };
const basisLabel = (t: Tie) => t.provenance === "guideline declaration" ? "in the maker’s declaration records" : t.provenance === "register" ? "in a public payment register" : "in other public records";
const timeLabel = (t: Tie) => t.afterDecision ? "after the decision" : t.kind === "study" ? "study timing as recorded" : t.inPeriod === "yes" ? "within the reporting years" : t.inPeriod === "no" ? "outside the reporting years" : "the reporting-year overlap is not established by dates";
function rowsForFacts(e: GuidelineEntry) {
  const rows = links(e);
  const groups = new Map<string, LinkRow[]>();
  for (const r of rows) {
    const t = r.t;
    const key = [linkKind(t),linkSubject(t),basisLabel(t),timeLabel(t), t.industryPayer ?? "",t.ownership?.personalStake ?? ""].join("|");
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(r);
  }
  return [...groups.values()];
}
const anonymousText = (e: GuidelineEntry, text: string) => e.people.reduce((s,p)=>s.replaceAll(p.name,"the member"),text);
export function readerFacts(e: GuidelineEntry): ReaderFact[] {
  const fact = (text: string, refs: string[] = [], rows: LinkRow[] = []): ReaderFact => ({...line(text,refs),rows});
  const facts: ReaderFact[] = [fact(e.coverage.roster.complete ? "The panel had " + count(e.people.length,"listed member") + "." :
    "AskRigor could identify " + count(e.people.length,"member") + "; the list is incomplete.",e.coverage.roster.refs)];
  const declarations = new Map<string,Member[]>();
  for (const p of e.people) if (p.declarationStatement) {
    const text = p.declarationStatement.text;
    if (!declarations.has(text)) declarations.set(text,[]);
    declarations.get(text)!.push(p);
  }
  for (const [text,ps] of declarations) facts.push(fact(count(ps.length,"member") + " — " + text + " in the maker’s statement.",ps.flatMap(p=>p.declarationStatement!.refs)));
  for (const group of rowsForFacts(e)) {
    const t = group[0]!.t, ps = members(group);
    const payers = list(group.map(({t})=>t.payer));
    const payerCheck = t.industryPayer === "unknown" ? " The payer’s status as a health company is not established." : "";
    const ownershipCheck = t.kind === "ownership" && t.ownership?.personalStake === "unknown" ? " The record does not establish a personal ownership stake." : "";
    const details = [...new Set(group.flatMap(({t})=>{
      const quote = t.declarationQuote?.text;
      // Show source words only when they add the actual ambiguous declaration, without exposing a member name.
      const quoted = quote && (t.kind === "ownership" || t.inField === "unknown" || t.industryPayer === "unknown") &&
        !e.people.some(p=>quote.includes(p.name)) && !/\b(?:direct|indirect|step|counted|placed)\b/iu.test(quote);
      const description = t.readerDescription ? anonymousText(e,t.readerDescription) : "";
      const amounts = group.length <= 4 ? (t.payments ?? []).filter(p=>p.amount!==null).map(p=>(p.currency ?? "currency unknown")+" "+p.amount) : [];
      return [description, quoted ? "The declaration says “"+quote+"”"+(/[.!?]$/u.test(quote)?"":".") : "",amounts.length ? "Listed amount"+(amounts.length===1?"":"s")+": "+list(amounts)+"." : ""].filter(Boolean);
    }))].map(sentence).join(" ");
    facts.push(fact(count(ps.length,"member")+" with "+linkKind(t)+linkSubject(t)+" "+basisLabel(t)+": "+payers+"; "+timeLabel(t)+"."+payerCheck+ownershipCheck+(details ? " "+details : ""), group.flatMap(({t})=>[...t.refs,...(t.declarationQuote?.refs??[])]),group));
  }
  if (!links(e).some(({t})=>t.kind==="personal" && t.inField==="yes" && (t.industryPayer??"yes")==="yes")) facts.push(fact("In the records reached, no member had an established personal payment from a health company related to this advice.",e.coverage.money.refs));
  if (!links(e).some(({t})=>t.kind==="study" && t.inField==="yes")) facts.push(fact("In the records reached, no member was established as having run or funded a study the advice uses as evidence.",e.coverage.study.refs));
  const discussed = e.people.filter(p=>p.leftDiscussion==="no").length;
  const decisions = e.people.filter(p=>p.decided==="yes" && p.leftDecision==="no").length;
  const satOut = e.people.filter(p=>p.leftDiscussion==="yes" && p.leftDecision==="yes").length;
  const uncertain = e.people.filter(p=>p.leftDiscussion==="unknown" || p.leftDecision==="unknown").length;
  const participation = [discussed ? count(discussed,"member")+" took part in discussion" : "",decisions ? count(decisions,"member")+" individually recorded as taking part in the decision" : "",satOut ? count(satOut,"member")+" stayed out of both" : "",uncertain ? "individual participation not fully established for "+count(uncertain,"member") : ""].filter(Boolean);
  if (e.votingCount !== undefined) participation.push(count(e.votingCount,"vote")+" reported without establishing each individual voter");
  if (e.votingRule?.tally) participation.push(e.votingRule.tally.for+" for the advice and "+e.votingRule.tally.against+" against");
  if (participation.length) facts.push(fact(participation.join("; ")+".",[...e.people.flatMap(p=>p.refs),...(e.votingRule?.tally?.refs??[])]));
  if (e.votingRule) facts.push(fact(e.votingRule.text,e.votingRule.refs));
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
    return gaps.length ? [{group, heading:gapHeading(e,group), lines:gaps.map(g=>line(gapText(e,g),g.refs))}] : [];
  });
}

type FutureLevel = "direct" | "indirect" | "none";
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
    const evidence = rows.length ? " Records to resolve: "+count(members(rows).length,"member")+" with "+titlesFor(rows)+" ("+list(rows.map(({t})=>t.payer))+")." : "";
    const blocked = step===4 ? rows.filter(r=>uncertainRow(r) && v.step===3 && !canSet(r,"direct") && canSet(r,"indirect")) : [];
    const block = blocked.length ? " The "+count(blocked.length,"unresolved link")+" ("+list(blocked.map(r=>r.t.payer))+") cannot change the present step 3 by resolving "+(blocked.length===1?"it":"them")+" alone, but would block step 4 if "+(blocked.length===1?"it qualifies and its member":"they qualify and their members")+" did not stay out of both the discussion and the decision." : "";
    const relevant = gaps.filter(g=>!g.checks?.length || g.checks.some(k=>k==="first"||k==="second") || g.leader&&step===1 || g.funder&&step===1 || g.funderIndirect&&step===3);
    const owners = relevant.length ? " Records missing: "+list(relevant.map(g=>gapSummary(e,g)))+"." : "";
    return {step,rows,...line("What would move it to step "+step+": "+what+evidence+block+owners,[...rows.flatMap(({p,t})=>[...p.refs,...t.refs]),...relevant.flatMap(g=>g.refs)])};
  });
}
export const openStepSentence = (moves: ReaderMove[]) => moves.length ? "Fuller records could move it to "+list(moves.map(m=>"step "+m.step))+"." : "Fuller records could clarify the evidence, but the recorded facts leave no other step open.";
export function readerMeaning(e: GuidelineEntry,v:ReaderView) {
  const moves = readerMoves(e,v);
  const headline = v.step ? `From the records AskRigor could read, this recommendation is at step ${v.step}: ${SCALE[v.step-1]!.split(" — ")[0]}. ` :
    "From the records AskRigor could read: "+v.recordResult+". ";
  const status = headline + (v.recordsComplete ? "The records are complete." : "The records are incomplete, so this result is not final. "+openStepSentence(moves));
  const why = line((v.step ? "Why step "+v.step+": " : "Why no assigned step: ")+readerSummary(e,v)[0].text+" "+(v.step ? anonymousText(e,v.headline.text) : v.recordResult+"."),v.headline.refs);
  const assumptions = v.stepCounted.length ? [line("The result uses the following assumptions: "+v.listAssumptionLines.map(l=>l.text).join(" ")+(!v.listAssumptionLines.some(l=>l.text.startsWith("Without")) ? " Without those assumptions the result remains "+(v.withoutStep?"step "+v.withoutStep:v.withoutResult)+"." : ""),v.listAssumptionLines.flatMap(l=>l.refs))] : [];
  return {status,why,moves,assumptions};
}
export const readerScaleIntro = "Step 1 is the most concern and step 5 the least. The step is about members’ and funders’ links, not whether the recommendation is correct.";
export const readerDefinitions = [
  "A direct link is a personal payment from a health company whose product relates to the advice, a qualifying company founding or ownership link, or a role running or funding a study used as evidence for the advice.",
  "An indirect link can be a payment from a health company about something else, company funding paid to a member’s workplace, ownership in a different health field, a related society or research role not used as direct evidence, an earlier role or text whose position on this exact advice is not established, or a recorded interest in providing the treatment. An indirect link matters because a person's other work and funding can shape how they approach the question; it weighs less than a direct link.",
  "AskRigor counts a listed member as taking part unless the records say otherwise. Leaving a decision alone does not establish withdrawal from the discussion.",
  ownershipRuleCopy(), REPORTING_YEARS+" "+timingRuleCopy(),
];

export function readerChecks(v: ReaderView) {
  return [OUTCOME.unmet,OUTCOME.unknown,OUTCOME.met].map(outcome=>({
    outcome,
    label: outcome===OUTCOME.unknown?"Can't tell":outcome,
    checks:v.checks.filter(c=>c.outcome===outcome),
  }));
}
export const READER_CHECKS_INTRO = "The step describes links to members and funders. The 12 checks are separate: two are about members’ links, and ten are about what the maker did and reported.";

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
    const reason=kind==="personal" ? level==="direct" ? "personal health-company payments about the advice" : "personal health-company payments about a different subject" :
      kind==="employer" ? "company support to a member’s workplace, rather than a personal payment" :
      kind==="study" ? "a role running or funding a study used as evidence for this advice" :
      kind==="ownership" ? level==="direct" ? "a company founding, set-up or ownership link involving a product about the advice, including the declared overlap rule explained above" : "a company role without a personal stake or in a different health field" :
      kind==="practice" ? "a recorded interest in providing the treatment" :
      "a related office, research role or other recorded relationship within the reporting years";
    return {key,rows,...line(count(members(rows).length,"member")+" with "+level+" links of this kind: "+reason+" ("+list(rows.map(r=>r.t.payer))+").",rows.flatMap(r=>r.t.refs))};
  });
}
