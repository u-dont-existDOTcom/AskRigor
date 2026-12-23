import { CHECKS, type GuidelineEntry, type Member, type Tie } from "./entry.js";

export const MARK = "Process and disclosure checks met for this recommendation";
export const INTRO = "The panel is the group of experts who wrote this advice. Money ties are payments or other financial links to companies. AskRigor asks 12 questions: 2 about the panel's ties and 10 about how it worked.";
export const DISCLAIMER = "This is not advice to follow this guideline. AskRigor read what the guideline's makers published (how they worked, who was on the panel, and the money ties the panel members reported). Public records can leave out payments and private discussions. They cannot tell you whether this advice fits you. Decide what to follow yourself, with a doctor you choose.";
export const MARK_NOTE = "All 12 checks are met. This does not mean the advice is right or safe for you.";
export function moneyQuestion() { return "Was anyone on the panel paid personally by" + (METHOD_EXTENSIONS.ownershipFirstCheck ? ", or a part-owner of," : "") + " a drug, device or other health company, in the years the guideline's makers asked members to report?"; }
export const STUDY_QUESTION = "Did anyone on the panel also run, or pay for, a study this advice rests on?";
export const MISSING_WORDING = "AskRigor could not read the guideline's own text.";
export const STATUS = { Documented: "Shown in the record", Unclear: "Not stated", "Falls short": "Shown, and it falls short", "Does not apply": "Does not apply" } as const;
export const TIE_NOTE = "A money tie is a reason to read more carefully. It is not proof that the advice is wrong.";
export const RECUSAL_NOTE = "These people did not take part in deciding this advice. AskRigor's mark requires more: nobody on the panel with company money at all.";
const concern = (level: number, reason: string) => `Concern level ${level} of 5 (1 is the most concern, 5 the least): ${reason}`;
export const STEPS = ["Concern level: Can't tell (1 is the most concern, 5 the least)",
  concern(1, "someone leading the panel had money ties"),
  concern(2, "people who voted were paid directly by health companies"),
  concern(3, "a funder or someone involved in the decision or discussion had an indirect link"),
  concern(4, "people with money ties were kept out of the decision"),
  concern(5, "no money ties found")] as const;
export type Scenario = "record" | "threeYears" | "employer" | "wider";
type Fact = Tie["inField"];

// The six coordinator extensions are deliberately isolated for the release decision.
export const METHOD_EXTENSIONS: Record<"declaredUndatedBeyondRelatedPersonal" | "showUnplacedResult" | "ownershipFirstCheck" | "countSameBodyEarlierEdition" | "keepRelatedResearchRole" | "vagueRequiresKnownHealthCompany", boolean> = {
  declaredUndatedBeyondRelatedPersonal: true,
  showUnplacedResult: true,
  ownershipFirstCheck: true,
  countSameBodyEarlierEdition: true,
  keepRelatedResearchRole: true,
  vagueRequiresKnownHealthCompany: true,
};
export const MONEY_QUESTION = moneyQuestion();
// The three-year alternative changes payment/ownership timing, not the reporting years used for other roles.
const usesReportingYears = (t: Tie, scenario: Scenario) => scenario !== "threeYears" || !["personal", "employer", "ownership"].includes(t.kind);
export function dateAssumptionApplies(t: Tie, scenario: Scenario = "record"): boolean {
  return usesReportingYears(t, scenario) && t.kind !== "study" && !isEarlierStance(t) && t.provenance === "guideline declaration" &&
    t.inPeriod === "unknown" && t.declarationTiming?.undated === true && t.declarationTiming.window !== "outside" &&
    !t.declarationTiming.cleared && !t.afterDecision &&
    (t.kind === "ownership" || METHOD_EXTENSIONS.declaredUndatedBeyondRelatedPersonal || (t.kind === "personal" && t.inField === "yes"));
}
function vagueAssumptionApplies(t: Tie): boolean {
  return t.kind === "ownership" && !!t.ownership && t.ownership.relationship === "too vague" &&
    t.ownership.personalStake !== "no" &&
    (!METHOD_EXTENSIONS.vagueRequiresKnownHealthCompany || t.ownership.healthCompany === "yes");
}
export function effectivePeriod(t: Tie, scenario: Scenario = "record"): Fact {
  if (!usesReportingYears(t, scenario)) return t.inThreeYears;
  if (t.declarationTiming?.cleared || t.declarationTiming?.window === "outside") return "no";
  return dateAssumptionApplies(t, scenario) ? "yes" : t.inPeriod;
}
const withoutDate = (t: Tie): Tie => ({ ...t, declarationTiming: undefined, inPeriod: "unknown" });
const withoutVagueness = (t: Tie): Tie => ({ ...t, ownership: { ...t.ownership!, relationship: "unknown" } });

// The assumption contributes to a qualifying link or to the affirmative first check,
// not just to a date field. A non-qualifying or still-unplaced link earns no mark.
export function countedByDate(t: Tie, scenario: Scenario = "record"): boolean {
  if (!dateAssumptionApplies(t, scenario)) return false;
  const base = tieLevel(t, scenario), prior = withoutDate(t);
  return ((base === "direct" || base === "indirect") && tieLevel(prior, scenario) !== base) ||
    (money(t, scenario) === "yes" && money(prior, scenario) !== "yes");
}
export function countedByVagueness(t: Tie, scenario: Scenario = "record"): boolean {
  return vagueAssumptionApplies(t) && tieLevel(t, scenario) === "direct" && tieLevel(withoutVagueness(t), scenario) !== "direct";
}
// The date can qualify a link for the scale, the first check, or both.
function dateForScale(t: Tie, scenario: Scenario) {
  const level = tieLevel(t, scenario);
  return dateAssumptionApplies(t, scenario) && (level === "direct" || level === "indirect") &&
    tieLevel(withoutDate(t), scenario) !== level;
}
function dateForFirstCheck(t: Tie, scenario: Scenario) {
  return dateAssumptionApplies(t, scenario) && money(t, scenario) === "yes" && money(withoutDate(t), scenario) !== "yes";
}

function both(left: Fact, right: Fact): Fact {
  if (left === "no" || right === "no") return "no";
  return left === "yes" && right === "yes" ? "yes" : "unknown";
}

export function money(t: Tie, scenario: Scenario = "record"): Fact {
  if (t.afterDecision && scenario !== "threeYears") return "no";
  if (t.kind === "ownership" && METHOD_EXTENSIONS.ownershipFirstCheck) {
    return both(both(t.ownership!.healthCompany, t.ownership!.personalStake), effectivePeriod(t, scenario));
  }
  if (t.kind !== "personal" && !(scenario === "employer" && t.kind === "employer")) return "no";
  return both(t.industryPayer ?? "yes", effectivePeriod(t, scenario));
}
function study(t: Tie): Fact { return t.kind === "study" && !t.afterDecision ? t.inField : "no"; }

export function isEarlierStance(t: Tie) {
  return t.kind === "earlier stance" && (METHOD_EXTENSIONS.countSameBodyEarlierEdition || t.earlierStance?.kind !== "earlier edition");
}

// The classifier owns both the level and the reason. Reader copy never reinterprets
// a missing field independently of the branch that actually classified the link.
const LINK_REASONS = {
  afterDecision: ["none", "Not counted: the link postdates the decision."],
  earlier: ["none", "This earlier position is shown separately and does not set a step."],
  researchExcluded: ["none", "The alternative rule excludes this related research role."],
  outsideYears: ["none", "Not counted: this link falls outside the reporting years."],
  notHealth: ["none", "Not counted: the payer is not a health company."],
  dateOutside: ["unknown", "Not placed: outside-record timing is unknown."],
  dateDeclared: ["unknown", "Not placed: timing within reporting years is unknown."],
  dateForm: ["unknown", "Not placed: the form date is missing, so this record cannot be matched to reporting years."],
  dateDecision: ["unknown", "Not placed: the day of the decision is not published, so AskRigor cannot tell whether this record came before or after it."],
  dateReporting: ["unknown", "Not placed: the reporting years are missing, preventing comparison with this record."],
  dateLink: ["unknown", "Not placed: the reported date leaves the link date within reporting years unknown."],
  healthUnknown: ["unknown", "Not placed: the payer’s health-company status is unknown."],
  noStake: ["indirect", "Indirect: the health-company role carries no personal stake."],
  otherHealthField: ["indirect", "Indirect: the company works in another health field."],
  ownershipRelated: ["direct", "Direct: the member has a founding or ownership role in a related company."],
  ownershipVague: ["direct", "Direct: the health-company role is too vaguely described to rule out overlap with the advice; a personal stake is not established."],
  ownershipUnknown: ["unknown", "Not placed: whether the company’s business relates to the advice is not established."],
  studyEvidence: ["direct", "Direct: the member had a recorded research role in a study used as evidence."],
  studyUnknown: ["unknown", "Not placed: whether the study was used as evidence is not established."],
  studyOther: ["none", "Not counted: the study was not used as evidence."],
  personalRelated: ["direct", "Direct: the member received a related-product company fee."],
  personalOther: ["indirect", "Indirect: the health-company payment concerns another subject."],
  workplace: ["indirect", "Indirect: the workplace received funding."],
  productUnknown: ["unknown", "This health-company payment is direct or indirect; product relevance is unknown."],
  personalUnknown: ["unknown", "Not placed: whether a personal payment occurred is not established."],
  otherSubject: ["none", "Not counted: the work concerns another subject."],
  roleRelated: ["indirect", "Indirect: this related role falls within reporting years."],
  roleUnknown: ["unknown", "Not placed: the role’s relevance is unknown."],
} as const;
type LinkReason = keyof typeof LINK_REASONS;
function linkReason(t: Tie, scenario: Scenario = "record"): LinkReason {
  const period = effectivePeriod(t, scenario);
  const dateMissing = (): LinkReason => t.missingDate==="form date"?"dateForm":t.missingDate==="decision date"?"dateDecision":t.missingDate==="reporting years"?"dateReporting":t.missingDate==="link date"?"dateLink":t.provenance !== "guideline declaration" ? "dateOutside" : "dateDeclared";
  if (t.afterDecision && (scenario !== "threeYears" || (t.kind !== "personal" && t.kind !== "employer"))) return "afterDecision";
  if (isEarlierStance(t)) return "earlier";
  if (t.relatedResearchRole && !METHOD_EXTENSIONS.keepRelatedResearchRole) return "researchExcluded";
  if (t.kind === "ownership") {
    const own = t.ownership!;
    if (period === "no") return "outsideYears";
    if (own.healthCompany === "no") return "notHealth";
    if (period === "unknown") return dateMissing();
    if (own.healthCompany === "unknown" && !vagueAssumptionApplies(t)) return "healthUnknown";
    if (own.personalStake === "no") return "noStake";
    if (own.relationship === "different") return "otherHealthField";
    if (own.relationship === "same") return "ownershipRelated";
    if (vagueAssumptionApplies(t)) return "ownershipVague";
    return "ownershipUnknown";
  }
  if (t.kind === "study") return t.inField === "yes" ? "studyEvidence" : t.inField === "unknown" ? "studyUnknown" : "studyOther";
  if (t.kind === "employer" || t.kind === "personal") {
    if (period === "no") return "outsideYears";
    if (period === "unknown") return dateMissing();
    if (money(t, scenario) === "yes" && t.inField === "yes") return "personalRelated";
    if (t.industryPayer === "unknown") return "healthUnknown";
    if (money(t, scenario) === "yes" && t.inField === "unknown") return "productUnknown";
    return t.industryPayer === "no" ? "notHealth" : t.kind === "employer" ? "workplace" : "personalOther";
  }
  if (t.inField === "no") return "otherSubject";
  if (period === "no") return "outsideYears";
  if (t.inField === "yes" && period === "yes") return "roleRelated";
  if (t.financialInterest === "unknown") return "personalUnknown";
  return period === "unknown" ? dateMissing() : "roleUnknown";
}
export function tieLevel(t: Tie, scenario: Scenario = "record") {
  return LINK_REASONS[linkReason(t, scenario)][0];
}

// Codes include the actual use, the deciding branch and the reporting-year rule.
// Every equal code has identical reader copy, even across different entries.
export function linkOutcome(e: GuidelineEntry, p: Member, t: Tie, step: number, setting=stepLinks(e,step)) {
  const reason = linkReason(t);
  const [level, fixedCopy] = LINK_REASONS[reason];
  const selected = setting.counted.some(m=>m.p===p&&m.ties.includes(t));
  const assumedDate = countedByDate(t);
  const base=reason==="roleRelated"&&assumedDate?"Indirect: this role relates to the advice.":fixedCopy;
  const timing = assumedDate ? "declared-undated" : t.provenance === "guideline declaration" ? "declared" : "outside-record";
  const use = selected ? "used" : level === "unknown" ? "not-placed" : level === "none" ? "not-counted"
    : !step ? "no-step" : step===1 && level==="direct" && !p.chair && !countedInDecision(p) ? "outside-decision" : !participated(p) && !p.chair ? (recused(p) ? "withdrew-both" : "participation-unestablished") : "other-link";
  const suffix = selected ? "; it sets the step" : use === "no-step" ? "; no numbered step is established" :
    use === "outside-decision" ? "; the member neither led nor counted for the decision" : use === "withdrew-both" ? "; the member stayed out of both discussion and decision" : use === "participation-unestablished" ? "; the member’s participation is unestablished" :
    use === "other-link" ? "; it does not set this step" : "";
  const dateSentence = assumedDate ? "; AskRigor counts this undated link within reporting years" : "";
  return {code:[reason,use,timing,money(t)].join(":"),level,selected,reason,timing,assumedDate,assumedOverlap:countedByVagueness(t),
    money:money(t),sentence:base.slice(0,-1)+dateSentence+suffix+"."};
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

// A published unnamed vote count constrains the decision group but does not
// identify its members. Use possible membership bounds, not the listed count
// as a numerator over a smaller published number of votes.
export function decisionGroup(e: GuidelineEntry, matches: (p: Member) => boolean, includeMissing = false) {
  const listed = e.people.filter(countedInDecision);
  const matching = listed.filter(matches).length;
  const recordedMissing = (e.recordGaps ?? []).reduce((n, g) => Math.max(n, g.unidentifiedMembers ?? 0), 0);
  const missing = Math.max(recordedMissing, (e.votingCount ?? 0) - listed.length);
  const total = e.votingCount ?? listed.length + missing;
  const minimum = e.votingCount === undefined ? matching : Math.min(matching, Math.max(0, total - (listed.length - matching + missing)));
  const maximum = Math.min(total, matching + (includeMissing ? missing : 0));
  return { listed: listed.length, matching, missing, total, minimum, maximum };
}
export function decisionGroupWords(group: ReturnType<typeof decisionGroup>) {
  return (group.minimum === group.maximum ? String(group.minimum) : `between ${group.minimum} and ${group.maximum}`) +
    " of " + group.total + " members counted in the decision";
}

// One selection of member links for the assigned step, also used by the reader.
export function stepLinks(e: GuidelineEntry, step: number, scenario: Scenario = "record") {
  const members = step > 0 && step < 5 ? e.people.map(p => ({ p, ties: p.ties.filter(t => {
    const level = tieLevel(t, scenario);
    return step === 4 ? level === "direct" || level === "indirect" : level === (step === 3 ? "indirect" : "direct");
  }) })).filter(m => m.ties.length) : [];
  const leaders = members.filter(m => m.p.chair);
  const linkedGroup = decisionGroup(e, p => members.some(m => m.p === p));
  const majority = step === 1 && e.coverage.roster.complete && linkedGroup.minimum > linkedGroup.total / 2;
  const counted = step === 1 ? members.filter(m => m.p.chair || (majority && countedInDecision(m.p)))
    : step === 4 ? members.filter(m => !m.p.chair && recused(m.p)) : members.filter(m => participated(m.p));
  const payers = e.payers.filter(p => step === 1 ? p.direct === "yes" : step === 3 && p.indirect === "yes");
  return { members, leaders, linkedGroup, majority, counted, payers };
}

function recordsComplete(e: GuidelineEntry, scenario: Scenario) {
  const c = e.coverage;
  return c.roster.complete && e.people.some(countedInDecision) &&
    (scenario === "threeYears" ? c.threeYears.complete : c.money.complete) &&
    c.study.complete && c.wider.complete && c.funders.complete &&
    !e.payers.some(p => p.direct === "unknown" || p.indirect === "unknown") &&
    !e.people.some(p => p.ties.some(t => tieLevel(t, scenario) === "unknown"));
}
function interests(e: GuidelineEntry, scenario: Scenario) {
  const members = e.people.map(person => ({ person, levels: person.ties.map(t => tieLevel(t, scenario)) }));
  const direct = members.filter(m => m.levels.includes("direct"));
  const at = (step: number, reason?: string) => ({ step, label: reason ? concern(step, reason) : STEPS[step]! });
  if (direct.some(m => m.person.chair && m.person.ties.some(t => t.kind === "personal" && tieLevel(t, scenario) === "direct"))) return at(1);
  if (e.payers.some(p => p.direct === "yes")) return at(1, "a funder gains directly if the advice is followed");
  if (direct.some(m => m.person.chair)) return at(1, "a panel leader had a direct link to the research");
  const c = e.coverage;
  const group = decisionGroup(e, p => direct.some(m => m.person === p));
  const knownDeciders = c.roster.complete;
  if (knownDeciders && group.minimum > group.total / 2) return at(1, "more than half of those counted in the decision had a direct link to a company or study");
  if (direct.some(m => participated(m.person))) {
    const voterWasPaid = direct.some(({ person }) => person.decided === "yes" && person.leftDecision === "no" &&
      person.ties.some(t => t.kind === "personal" && tieLevel(t, scenario) === "direct"));
    return voterWasPaid ? at(2) : at(2, "someone involved in the decision had a direct link to a company or study");
  }
  if (members.some(m => participated(m.person) && m.levels.includes("indirect")) ||
      e.payers.some(p => p.indirect === "yes")) {
    return at(3);
  }
  if (!recordsComplete(e, scenario)) return at(0);
  const tied = members.filter(m => m.levels.some(l => l !== "none"));
  if (!tied.length) return at(5);
  if (!tied.every(m => !m.person.chair && recused(m.person))) return at(0);
  const moneyTie = tied.some(({ person, levels }) => person.ties.some((t, i) =>
    (t.kind === "personal" || t.kind === "employer") && levels[i] !== "none"));
  return moneyTie ? at(4) : at(4, "people with links to the subject stepped aside from the decision");
}

// Evaluate only unresolved facts, holding recorded negative facts fixed.
export function possibleLevels(t: Tie, scenario: Scenario = "record"): ("direct" | "indirect")[] {
  if (tieLevel(t, scenario) !== "unknown") return [];
  const levels = new Set<"direct" | "indirect">();
  const variants = (x: Fact) => x === "unknown" ? ["yes", "no"] as const : [x];
  for (const field of variants(t.inField))
    for (const payer of variants(t.industryPayer ?? "yes"))
      for (const timing of variants(effectivePeriod(t, scenario))) {
        const candidate = { ...t, inField: field, industryPayer: payer,
          inPeriod: timing, inThreeYears: timing };
        const options: Tie[] = t.kind === "ownership" ? variants(t.ownership!.healthCompany).flatMap(healthCompany =>
          variants(t.ownership!.personalStake).flatMap(personalStake =>
            (t.ownership!.relationship === "unknown" ? ["same", "different"] as const : [t.ownership!.relationship]).map(relationship =>
              ({ ...candidate, ownership: { ...t.ownership!, healthCompany, personalStake, relationship } })))) : [candidate];
        for (const option of options) {
          const level = tieLevel(option, scenario);
          if (level === "direct" || level === "indirect") levels.add(level);
        }
      }
  return [...levels];
}
// Hypothetical kinds for open steps only. The original classifier and its
// unplaced result continue to use the mildest kind actually established.
export function unresolvedKindLevels(t:Tie, scenario:Scenario="record"): ("direct"|"indirect")[] {
  if (!t.kindUnestablished) return [];
  const kinds = t.kindUnestablished.fact === "study leadership" ? ["study","other"] as const : ["personal","employer"] as const;
  return [...new Set(kinds.flatMap(kind=>{
    const candidate: Tie = {...t,kind};
    const level=tieLevel(candidate,scenario);
    return level==="direct"||level==="indirect"?[level]:possibleLevels(candidate,scenario);
  }))];
}
export function possibleOpenLevels(t:Tie, scenario:Scenario="record"): ("direct"|"indirect")[] {
  return [...new Set([...possibleLevels(t,scenario),...unresolvedKindLevels(t,scenario)])];
}
function resultDetails(e: GuidelineEntry, scenario: Scenario, step: number) {
  const complete = recordsComplete(e, scenario);
  const unplaced = e.people.flatMap(person => person.ties.flatMap(tie => {
    const levels = possibleLevels(tie, scenario);
    const known = tieLevel(tie, scenario);
    // A recorded qualifying link can remain without a scale step, for example
    // if the holder sat out but coverage is incomplete. Do not erase it.
    if (!step && (known === "direct" || known === "indirect")) {
      const reason = person.chair ? "A leader has this recorded link; the evidence does not establish a scale step."
        : recused(person) ? "The member is recorded as sitting out discussion and decision, but the records do not establish a scale step."
        : person.decided === "no" && person.leftDecision !== "yes" ? "The member is recorded as not deciding, but withdrawal from the discussion and decision is not established."
        : "The member has a recorded link, but the decision participation or completeness needed for a scale step is not established.";
      return [{ person: person.name, payer: tie.payer, purpose: tie.purpose, refs: tie.refs, levels: [known], reason }];
    }
    return levels.length ? [{ person: person.name, payer: tie.payer, purpose: tie.purpose, refs: tie.refs, levels, reason: "" }] : [];
  }));
  const result = step ? "step" : !e.people.length ? "No step" :
    unplaced.length && METHOD_EXTENSIONS.showUnplacedResult ? "Link found, not placed" :
    unplaced.some(t => t.reason) ? "No step" : "No related link found";
  const gaps = e.recordGaps ?? [];
  const candidateDirect = (person: Member) => person.ties.some(t => tieLevel(t, scenario) === "direct" || possibleOpenLevels(t, scenario).includes("direct"));
  const group = decisionGroup(e, p => candidateDirect(p) || p.declarationRead !== "yes", true);
  const missingMembers = group.missing;
  const unidentified = missingMembers > 0 || !e.coverage.roster.complete;
  const unreadDecision = e.people.some(p=>countedInDecision(p)&&p.declarationRead!=="yes");
  const unreadParticipation = e.people.some(p=>participated(p)&&p.declarationRead!=="yes");
  const unknownMembers = (unread:boolean) => [
    ...(unidentified?["unidentified members"]:[]),
    ...(unread?["members with unread declarations"]:[]),
  ].join(" or ");
  const unknownDecision = unknownMembers(unreadDecision);
  const unknownParticipation = unknownMembers(unreadParticipation);
  const linkedGroup = decisionGroup(e,candidateDirect);
  const majorityPossible = group.maximum > group.total/2;

  // Keep the original predicates and expose their activating conditions to the
  // reader. The reason list, not a separate page-layer inference, sets openSteps.
  const openStepReasons: {step:number; conditions:string[]}[] = [];
  const worse = (n: number) => !step || n < step;
  const record = (n:number, conditions:[boolean,string][]) => {
    const active=conditions.filter(([applies])=>applies).map(([,reason])=>reason);
    if(worse(n)&&active.length)openStepReasons.push({step:n,conditions:active});
  };
  const unresolvedKind = e.people.some(p=>p.ties.some(t=>unresolvedKindLevels(t,scenario).length));
  if ((!complete || unresolvedKind) && step !== 1) {
    record(1,[
      [gaps.some(g=>!!g.leader),"leader's links are not fully established"],
      [gaps.some(g=>!!g.funder),"the funder's potential direct gain is not fully established"],
      [!e.people.some(p=>p.chair),"the leader is not identified"],
      [!e.payers.length,"the funder is not identified"],
      [e.payers.some(p=>p.direct==="unknown"),"a funder's potential direct gain is unknown"],
      [e.people.some(p=>p.chair&&(p.declarationRead!=="yes"||p.ties.some(t=>possibleOpenLevels(t,scenario).includes("direct")))),"the leader’s declarations or possible direct links are incomplete"],
      [linkedGroup.maximum>linkedGroup.total/2,"recorded or not-placed links leave a direct-link majority possible"],
      [majorityPossible&&!!unknownDecision,unknownDecision+" could form a direct-link majority with direct or not-placed links"],
    ]);
    record(2,[
      [!!unknownParticipation,unknownParticipation+" could have direct links and have taken part"],
      [e.people.some(p=>participated(p)&&p.ties.some(t=>possibleOpenLevels(t,scenario).includes("direct"))),"a participating member has a possible direct link"],
    ]);
    record(3,[
      [!!unknownParticipation,unknownParticipation+" could have indirect links and have taken part"],
      [gaps.some(g=>!!g.funderIndirect)||e.payers.some(p=>p.indirect==="unknown"),"the funder's possible indirect benefit is unresolved"],
      [e.people.some(p=>participated(p)&&p.ties.some(t=>possibleOpenLevels(t,scenario).includes("indirect"))),"a member who took part or could have taken part has a possible indirect link"],
    ]);
  }
  const open=openStepReasons.map(r=>r.step);
  const counted = e.people.flatMap(person => person.ties.flatMap(tie => {
    const undated = countedByDate(tie, scenario), vague = countedByVagueness(tie, scenario);
    return undated || vague ? [{ person: person.name, payer: tie.payer, purpose: tie.purpose, refs: tie.refs, undated, vague }] : [];
  }));
  return { result, recordsComplete: complete, openSteps: open, openStepReasons, unplaced, counted };
}
export function derive(e: GuidelineEntry, asOf: string, scenario: Scenario = "record") {
  const c = e.coverage;
  const ties = e.people.flatMap(p => p.ties);
  const industry = panelAnswer(ties.map(t => money(t, scenario)), c.roster.complete &&
    (scenario === "threeYears" ? c.threeYears.complete : c.money.complete) && (scenario !== "employer" || c.wider.complete));
  const ranStudy = panelAnswer(ties.map(study), c.roster.complete && c.study.complete);
  const unmet: string[] = [];
  if (industry !== "No") unmet.push(moneyQuestion() + " — " + industry);
  if (ranStudy !== "No") unmet.push(STUDY_QUESTION + " — " + ranStudy);
  for (const [key, label] of Object.entries(CHECKS)) {
    const check = e.checks[key as keyof typeof CHECKS];
    if (check.status !== "Documented" && !(check.status === "Does not apply" && check.reason.trim()))
      unmet.push((key === "currency" ? "Is there a plan to keep this advice up to date?" : label) + " — " + STATUS[check.status]);
  }
  const otherReasons: string[] = [];
  if (e.wording === null) otherReasons.push(MISSING_WORDING);
  if (scenario === "wider" && (!c.wider.complete || e.people.some(p =>
    participated(p) && p.ties.some(t => !t.afterDecision && ["practice", "position"].includes(t.kind) && t.inField !== "no"))))
    otherReasons.push("Other personal interests of the people who decided (for example income from doing the treatment)");
  const { step, label } = interests(e, scenario);
  if (step === 0) otherReasons.push(!c.money.complete && !ties.some(t => t.kind === "personal" || t.kind === "employer")
    ? "AskRigor could not place this guideline on the scale, because what was published does not show the panel's money ties."
    : "AskRigor could not place this guideline on the scale, because what was published does not show enough about everyone involved.");
  if (step === 1) otherReasons.push(label === STEPS[1] ? "What was published shows that someone leading the panel had money ties." : "The published records put this advice at the highest level of concern on the scale below.");
  const details = resultDetails(e, scenario, step);
  const stepTies = new Set(stepLinks(e, step, scenario).counted.flatMap(m => m.ties));
  const assumptionRows = (forStep: boolean) => e.people.flatMap(person => person.ties.flatMap(tie => {
    if (forStep && !stepTies.has(tie)) return [];
    const undated = forStep ? dateForScale(tie, scenario) : dateForFirstCheck(tie, scenario);
    const vague = forStep && countedByVagueness(tie, scenario);
    return undated || vague ? [{ person: person.name, payer: tie.payer, purpose: tie.purpose, refs: tie.refs, undated, vague }] : [];
  }));
  const stepCounted = assumptionRows(true), industryCounted = assumptionRows(false);
  const withoutStepLinks = { ...e, people: e.people.map(person => ({ ...person, ties: person.ties.map(t => {
    if (!stepTies.has(t)) return t;
    const noDate = dateForScale(t, scenario) ? withoutDate(t) : t;
    return countedByVagueness(t, scenario) ? withoutVagueness(noDate) : noDate;
  }) })) };
  const withoutStep = interests(withoutStepLinks, scenario).step;
  const withoutDetails = resultDetails(withoutStepLinks, scenario, withoutStep);
  const withoutResult = withoutDetails.result;
  const remaining = stepLinks(withoutStepLinks, withoutStep, scenario);
  const withoutStepBasis = step === withoutStep ? [] : [...remaining.counted.flatMap(({p, ties}) => ties.map(t => ({person: p.name, payer: t.payer, purpose: t.purpose, refs: t.refs}))),
    ...remaining.payers.map(p => ({person: "", payer: p.name, purpose: withoutStep === 1 ? "funder gains directly" : "funder could benefit indirectly", refs: p.refs}))];
  const withoutUnplaced = withoutDetails.unplaced;
  const withoutIndustry = panelAnswer(ties.map(t => money(dateForFirstCheck(t, scenario) ? withoutDate(t) : t, scenario)),
    c.roster.complete && (scenario === "threeYears" ? c.threeYears.complete : c.money.complete) && (scenario !== "employer" || c.wider.complete));
  return { industry, ranStudy, step, label, ...details, stepCounted, industryCounted, withoutStep, withoutResult, withoutStepBasis, withoutUnplaced, withoutIndustry, mark: !unmet.length && !otherReasons.length,
    unmet, otherReasons, overdue: e.recheckBy < asOf };
}
