import { CHECKS, type GuidelineEntry, type Member, type Tie } from "./entry.js";

export const MARK = "Process and disclosure checks met for this recommendation";
export const DISCLAIMER = "This is not advice to follow this guideline. AskRigor read this guideline's public record (its methods, its panel list and its panel's declared interests) and checked it against the ten checks below. The mark means each check was met in that record. It cannot show payments nobody declared, what was said in private meetings, or whether this advice fits you. Decide what to follow yourself, with a doctor you choose.";
export const TIE_NOTE = "A tie is a reason to read more carefully, not proof the advice is wrong.";
export const RECUSAL_NOTE = "These people stepped aside from this recommendation, but the bar for the mark keeps anyone with industry money off the panel.";
export const STEPS = ["Can't tell", "Ties at the top", "Direct ties among those who decided",
  "Indirect ties among those who decided", "Ties kept out", "No ties found"] as const;
export type Scenario = "record" | "threeYears" | "employer" | "wider";
type Fact = Tie["inField"];

function both(left: Fact, right: Fact): Fact {
  if (left === "no" || right === "no") return "no";
  return left === "yes" && right === "yes" ? "yes" : "unknown";
}

function money(t: Tie, scenario: Scenario): Fact {
  if (t.afterDecision && scenario !== "threeYears") return "no";
  if (t.kind !== "personal" && !(scenario === "employer" && t.kind === "employer")) return "no";
  return both(t.industryPayer ?? "yes", scenario === "threeYears" ? t.inThreeYears : t.inPeriod);
}
function study(t: Tie): Fact { return t.kind === "study" && !t.afterDecision ? t.inField : "no"; }

export function tieLevel(t: Tie, scenario: Scenario = "record") {
  if (t.afterDecision && (scenario !== "threeYears" || (t.kind !== "personal" && t.kind !== "employer"))) return "none";
  if (t.kind === "study") return t.inField === "yes" ? "direct" : t.inField === "unknown" ? "unknown" : "none";
  if (t.kind === "employer" || t.kind === "personal") {
    const period = scenario === "threeYears" ? t.inThreeYears : t.inPeriod;
    if (period === "no") return "none";
    if (period === "unknown") return "unknown";
    if (money(t, scenario) === "yes" && t.inField === "yes") return "direct";
    if (t.industryPayer === "unknown" || (money(t, scenario) === "yes" && t.inField === "unknown")) return "unknown";
    return t.industryPayer === "no" ? "none" : "indirect";
  }
  return t.inField === "yes" ? "indirect" : t.inField === "no" ? "none" : "unknown";
}

function panelAnswer(facts: Fact[], complete: boolean) {
  if (facts.includes("yes")) return "Yes";
  return complete && !facts.includes("unknown") ? "No" : "Can't tell";
}
const recused = (p: Member) => p.leftDiscussion === "yes" && p.leftDecision === "yes";

// For listed panelists a missing individual ballot is not a recorded withdrawal.
export const countedInDecision = (p: Member) => p.decided !== "no" && p.leftDecision !== "yes";

// A documented withdrawal from the vote alone does not remove a stake from the discussion.
export const participated = (p: Member) => countedInDecision(p) || (p.leftDecision === "yes" && !recused(p));

function interests(e: GuidelineEntry, scenario: Scenario): number {
  const members = e.people.map(person => ({ person, levels: person.ties.map(t => tieLevel(t, scenario)) }));
  const direct = members.filter(m => m.levels.includes("direct"));
  if (e.payers.some(p => p.direct === "yes") || direct.some(m => m.person.chair)) return 1;
  const c = e.coverage;
  const decided = members.filter(m => countedInDecision(m.person));
  const knownDeciders = c.roster.complete;
  if (knownDeciders && direct.filter(m => countedInDecision(m.person)).length > decided.length / 2) return 1;
  if (direct.some(m => participated(m.person))) return 2;
  if (members.some(m => participated(m.person) && m.levels.includes("indirect")) ||
      e.payers.some(p => p.indirect === "yes")) return 3;
  const moneyCovered = scenario === "threeYears" ? c.threeYears.complete : c.money.complete;
  if (!knownDeciders || !decided.length || !moneyCovered || !c.study.complete || !c.wider.complete ||
      !c.funders.complete ||
      e.payers.some(p => p.direct === "unknown" || p.indirect === "unknown") ||
      members.some(m => m.levels.includes("unknown"))) return 0;
  const tied = members.filter(m => m.levels.some(l => l !== "none"));
  if (!tied.length) return 5;
  return tied.every(m => !m.person.chair && recused(m.person)) ? 4 : 0;
}

export function derive(e: GuidelineEntry, asOf: string, scenario: Scenario = "record") {
  const c = e.coverage;
  const ties = e.people.flatMap(p => p.ties);
  const industry = panelAnswer(ties.map(t => money(t, scenario)), c.roster.complete &&
    (scenario === "threeYears" ? c.threeYears.complete : c.money.complete) && (scenario !== "employer" || c.wider.complete));
  const ranStudy = panelAnswer(ties.map(study), c.roster.complete && c.study.complete);
  const unmet: string[] = [];
  if (industry !== "No") unmet.push("Personal industry money in the disclosure period — " + industry);
  if (ranStudy !== "No") unmet.push("Ran or paid for a study weighed here — " + ranStudy);
  for (const [key, label] of Object.entries(CHECKS)) {
    const check = e.checks[key as keyof typeof CHECKS];
    if (check.status !== "Documented" && !(check.status === "Does not apply" && check.reason.trim()))
      unmet.push(label + " — " + check.status);
  }
  const otherReasons: string[] = [];
  if (e.wording === null) otherReasons.push("Original recommendation wording unavailable");
  if (scenario === "wider" && (e.issuerPrior.status !== "no" || !c.wider.complete || e.people.some(p =>
    participated(p) && p.ties.some(t => !t.afterDecision && ["practice", "position"].includes(t.kind) && t.inField !== "no"))))
    otherReasons.push("Wider stakes among decision makers");
  const step = interests(e, scenario);
  if (step === 0) otherReasons.push("The interests step could not be confirmed.");
  if (step === 1) otherReasons.push("The record shows ties at the top.");
  return { industry, ranStudy, step, label: STEPS[step]!, mark: !unmet.length && !otherReasons.length,
    unmet, otherReasons, overdue: e.recheckBy < asOf };
}
