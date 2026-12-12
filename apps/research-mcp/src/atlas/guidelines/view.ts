import { CHECKS, type GuidelineEntry, type Member, type Tie } from "./entry.js";
import { countedInDecision, derive, DISCLAIMER, MARK, participated, RECUSAL_NOTE, tieLevel, TIE_NOTE } from "./derive.js";

export const pathOf = (entry: GuidelineEntry) => "/atlas/guidelines/" + entry.slug;
export type Line = { text: string; refs: string[] };
export type Section = { title: string; lines: Line[] };
const line = (text: string, refs: string[] = []): Line => ({ text, refs });
const words = { yes: "Yes", no: "No", unknown: "Can't tell" };
const tieKinds = { personal: "personal payment or transfer of value", employer: "payment or support to the employer",
  study: "role running or paying for research", practice: "practice income", position: "earlier public position",
  other: "other interest" };
export const moneyQuestion = "Did anyone on the panel receive a personal payment or transfer of value from a health industry company during the disclosure period?";
const end = (s: string) => /[.!?]$/u.test(s) ? s : s + ".";
function tieLine(p: Member, t: Tie): Line {
  const payerStatus = t.industryPayer ? `Health industry payer: ${words[t.industryPayer]}. ` : "";
  return line(`${p.name} — ${tieKinds[t.kind]}. ${end(t.purpose)} Payer or study: ${end(t.payer)} Dates: ${end(t.dates)} ` +
    `${payerStatus}In the recommendation’s field: ${words[t.inField]}. In the disclosure period: ${words[t.inPeriod]}. ${t.afterDecision ? "This interest started after the recommendation decision. " : ""}${end(p.recusal)} Checked against: ${end(t.checkedAgainst)} ${TIE_NOTE}`, [...new Set([...t.refs, ...p.refs])]);
}
export function memberLines(p: Member): Line[] {
  return [line(`${p.name} — ${p.role}. Counted as helping decide: ${countedInDecision(p) ? "Yes" : "No"}. Stepped aside ` +
    `from discussion: ${words[p.leftDiscussion]}. Stepped aside from the decision: ${words[p.leftDecision]}. Declaration read in full: ${p.declarationRead}. ${p.recusal}`,
    p.refs), ...p.ties.map(t => tieLine(p, t))];
}
export function guidelineView(e: GuidelineEntry, day: string, reopened: boolean | "unavailable" = false) {
  const result = derive(e, day);
  const reasons = [...result.unmet, ...result.otherReasons];
  if (reopened) reasons.push(reopened === "unavailable" ? "Current correction status unavailable" : "Reopened for review after a correction");
  const mark = result.mark && !reopened;
  const position = result.step ? `${result.label} · step ${result.step} of 5` : result.label;
  const explanation: Line[] = [];
  const payer = result.step === 1 ? e.payers.find(p => p.direct === "yes") : e.payers.find(p => p.indirect === "yes");
  const ties = e.people.flatMap(person => person.ties.map(tie => ({ person, tie, level: tieLevel(tie) })));
  const example = result.step === 1 ? ties.find(t => t.person.chair && t.level === "direct")
    ?? ties.find(t => participated(t.person) && t.level === "direct")
    : result.step === 2 ? ties.find(t => participated(t.person) && t.level === "direct")
    : result.step === 3 ? ties.find(t => participated(t.person) && t.level === "indirect")
    : ties.find(t => t.level === "direct") ?? ties.find(t => t.level === "indirect");
  if (!result.step) explanation.push(line("The available records do not establish a numbered position on the scale."));
  if (result.step === 5) explanation.push(line("The records checked showed no ties that count for this recommendation in its disclosure period."));
  if (result.step === 5) {
    const outside = ties.find(({ tie }) => (tie.kind === "personal" || tie.kind === "employer") && tie.inPeriod === "no");
    if (outside) explanation.push(line(`${outside.person.name} has a transfer from ${outside.tie.payer} outside that period (${outside.tie.dates}). ${TIE_NOTE}`, outside.tie.refs));
  }
  if (result.step === 4 && result.industry === "Yes") explanation.push(line(RECUSAL_NOTE));
  if (payer && (result.step === 1 || result.step === 3))
    explanation.push(line(`${payer.name} paid for this guideline and has ${payer.direct === "yes" ? "a direct" : "an indirect"} interest. ${payer.control} ${TIE_NOTE}`, payer.refs));
  else if (example) explanation.push(tieLine(example.person, example.tie));
  if ([1, 2, 3].includes(result.step) && Object.entries(e.coverage).some(([key, c]) => key !== "threeYears" && !c.complete))
    explanation.push(line("The step reflects a documented tie. Other interests could not be fully checked."));
  const timing = e.timing === "single-entry fix" ? `One timed part of this entry’s fix-round review took ${e.minutes} minutes. Shared work and subsequent checks were untimed.`
    : `Initial review time reported: ${e.minutes} minutes. These original timings include shared work and cannot establish the cost of a separate review.`;
  const sections: Section[] = [
    { title: "The ten process checks", lines: Object.entries(CHECKS).map(([k, label]) => {
      const c = e.checks[k as keyof typeof CHECKS];
      return line(`${label} — ${c.status}. ${c.reason}`, c.refs);
    }) },
    { title: "Panel members and recusals", lines: e.people.flatMap(memberLines) },
    { title: "Guideline funding and control", lines: e.payers.map(p => line(`${p.name}. ${p.control} ` +
      `Direct interest: ${words[p.direct]}. Indirect interest: ${words[p.indirect]}.`, p.refs)) },
    { title: "Evidence coverage", lines: [line(`Disclosure period: ${e.period}`), ...Object.entries(e.coverage)
      .map(([k, c]) => line(`${coverageNames[k as keyof typeof coverageNames]} — ${c.complete ? "Complete" : "Incomplete"}. ${c.reason}`, c.refs))] },
    { title: "Wider interests", lines: [line(`${e.issuer} previously recommended the same thing: ${words[e.issuerPrior.status]}. ${e.issuerPrior.reason}`, e.issuerPrior.refs), ...e.widerNotes] },
    { title: "Evidence reviews and studies", lines: e.studies },
    { title: "What was not checked", lines: e.gaps.map(gap => line(gap)) },
    { title: "History", lines: [...e.history.map(h => line(`${h.date} — ${h.text}`)), line(timing)] },
  ];
  return { ...result, mark, position, explanation, summary: mark ? MARK :
    `No mark. In the public record AskRigor read, ${result.unmet.length} of 12 points were not met or could not be confirmed. This is not a finding that the advice is wrong.`,
    reasons, timing, disclaimer: DISCLAIMER,
    moneyBasis: e.coverage.money.complete ? "The money answer comes from the panel's own declarations. " + e.coverage.money.reason : e.coverage.money.reason,
    dates: `Checked by AskRigor on ${e.checked}. Next check by ${e.recheckBy}.`,
    details: `${e.issuer} · ${e.edition} · Published ${e.publicationDate} · ${e.country} · ${end(e.language)} Last evidence search: ${end(e.lastSearch)}`,
    applicability: `Population: ${end(e.population)} Panel strength: ${end(e.strength)} Panel certainty: ${end(e.certainty)}`,
    wording: e.wording ?? "Original recommendation wording not reached.", sections };
}
const coverageNames = { roster: "Roster, including chairs and patient partners", money: "Personal industry money",
  study: "Roles in the studies weighed", wider: "Wider interests", funders: "Guideline payers",
  threeYears: "Fixed three-year comparison" };
