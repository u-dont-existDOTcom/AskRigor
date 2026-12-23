import type { GuidelineEntry, Member, Tie } from "./entry.js";
import { derive, isEarlierStance, tieLevel, stepLinks, possibleLevels, dateAssumptionApplies, effectivePeriod, countedByDate, countedByVagueness, money, decisionGroup, participated } from "./derive.js";
import { guidelineView, type Line } from "./view.js";
import { SCALE, SCALE_INTRO, LINK_NOTE, OUTCOME, timingRuleCopy, ownershipRuleCopy, REPORTING_YEARS, methodNote } from "./reader-copy.js";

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
const linkKind = (t: Tie) => t.kind === "personal" ? "personal payments or fees"
  : t.kind === "employer" ? "workplace funding or support"
  : t.kind === "study" ? "roles in studies used as evidence"
  : t.kind === "ownership" ? "company founding, ownership or rights"
  : t.kind === "practice" ? "income from providing the treatment"
  : t.kind === "other" && t.relatedResearchRole ? "roles in related research"
  : t.kind === "position" ? "earlier roles or texts with the direction on this advice not established"
  : "other work or relationships";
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
export const gapOwner = (e: GuidelineEntry, group: NonNullable<GuidelineEntry["recordGaps"]>[number]["group"]) =>
  group === "maker" ? e.issuer + "’s published records" : group === "askrigor" ? "AskRigor’s checking" : "public payment-register coverage";
export function readerSummary(e: GuidelineEntry, v: ReaderView): [Line, Line] {
  const setting = stepLinks(e, v.step);
  const rows = setting.counted.flatMap(({p,ties}) => ties.map(t => ({p,t})));
  const ps = members(rows);
  const unresolved = links(e).filter(({t}) => possibleLevels(t).length);
  const scope = count(e.people.length, e.coverage.roster.complete ? "listed panel member" : "identified member");
  const first = ps.length ? `${ps.length} of ${scope} had records of ${titlesFor(rows)}; ${participationSummary(ps)}${setting.payers.length ? "; " + count(setting.payers.length,"funder") + " had a recorded potential benefit" : ""}.` :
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
  const forms = e.people.filter(p=>p.declarationRead==="yes").length;
  return [line(`${forms} of ${count(e.people.length,"listed individual declaration")} were read in full.`,e.people.filter(p=>p.declarationRead==="yes").flatMap(p=>p.refs)), ...groups,
    line("AskRigor did not judge whether the advice is right or whether you should follow it.")];
}
