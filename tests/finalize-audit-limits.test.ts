import { describe, expect, it } from "vitest";

import { validateStudyMethodAudit } from "../apps/research-mcp/src/index.js";
import {
  PROGRAM_NOT_DESCRIBED, auditLimitClaims, auditLimitMarks, auditLimitsLimit, auditLimitsOwedNote, owedAuditAreas,
  type AuditArea, type AuditLimitMarks
} from "../apps/research-mcp/src/audit-limits.js";
import { rule } from "../apps/research-mcp/src/check-rules.js";
import {
  finalizeResearch as finalizeResearchUnwrapped, meaningJudgeSourceOf, type FinalizeResearchInput, type FinalizeResearchOptions,
  type FinalizeResearchOutput
} from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";

import { inventedAudit, inventedIndex, type AreaStatus } from "./helpers/audit-limits-fixtures.js";
import { communitySkipCaveat } from "./helpers/community-skip.js";
import { assertNextStepsContract } from "./helpers/finalize-next-steps-contract.js";
import { withSourceReading } from "./helpers/source-reading.js";

// W49 (bug reports 103, 119 and 134): the marks a key study's method audit records reach the final check as a limit for
// each key source, and notes for the areas with neither a shown quote nor a reason. Nothing here holds the answer back. Invented studies, compounds and programs only: no real paper,
// treatment, condition or product. Each audit runs through the real validator, its marks through the real reader, and
// its receipt is signed by the real signer, with the claims the real study-audit route signs.

const SECRET = "finalize-audit-limits-secret-0123456789abcdef";
const OPTIONS: FinalizeResearchOptions = { secret: SECRET };
const REASON = "Synthetic fixture isolates the audit's limits.";
const SKIP = communitySkipCaveat(REASON);
// Receipts carry the real route's issue order, `t`, a millisecond sequence; each test spaces its audits by it.
const T0 = Date.now() * 1_000;

interface Study {
  doi: string;
  pmcid: string;
  marker: string;
  keyId?: string;
  marked?: Partial<Record<AuditArea, AreaStatus>>;
  intervention?: string[];
  interventionName?: string;
  comparator?: string[];
  comparatorName?: string;
}

/** The study's audit, validated by the real validator, and the marks the real reader takes from it. */
function audited(study: Study): { status: string; marks: AuditLimitMarks } {
  const index = inventedIndex({ pmcid: study.pmcid, doi: study.doi });
  const receipt = validateStudyMethodAudit(index, inventedAudit(index, {
    ...(study.marked === undefined ? {} : { marked: study.marked }),
    ...(study.intervention === undefined ? {} : { intervention: study.intervention }),
    ...(study.interventionName === undefined ? {} : { interventionName: study.interventionName }),
    ...(study.comparator === undefined ? {} : { comparator: study.comparator }),
    ...(study.comparatorName === undefined ? {} : { comparatorName: study.comparatorName }),
  }));
  return { status: receipt.audit_status, marks: auditLimitMarks(receipt)! };
}

/**
 * The study_audit receipt the real route signs for it: its identifiers, status, figures check and order, and with this
 * build the marks (`withBuild: false` signs it as a receipt from before this build, without them).
 */
function auditReceipt(study: Study, { order = 1, withBuild = true, kind = "study_audit" as "study_audit" | "review_audit", htmlGaps = {} as Record<string, number> } = {}) {
  const { status, marks } = audited(study);
  return issueResearchReceipt(kind, {
    id: study.pmcid, doi: study.doi, pmcid: study.pmcid, status, fig: "none_reported", t: String(T0 + order),
    ...(withBuild ? auditLimitClaims(marks) : {}), ...htmlGaps,
  }, { secret: SECRET });
}

const link = (study: Study) => `[${study.marker}](https://doi.org/${study.doi})`;
const keySource = (study: Study) =>
  ({ id: study.keyId ?? study.doi, status: "validated" as const, read_depth: "full_text_audited" as const, answer_marker: study.marker });
const name = (study: Study) => rule`"${study.marker}" (${study.doi})`;

/** A final check of the draft with these key sources and receipts, through the shared fixtures' reading words. */
function check(
  { receipts, keySources, draft, auditLimits, findingsCard }: {
    receipts: string[]; keySources: Study[]; draft: string; auditLimits?: unknown; findingsCard?: unknown;
  },
  options: FinalizeResearchOptions = OPTIONS
): FinalizeResearchOutput {
  const input = {
    receipts, research_target: "An invented study's result and what its methods show", research_depth: "deep",
    treatment_choice: "not_compared", community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome",
    question_about: "other", not_relevant_reason: REASON,
    commercial_review_applicability: { status: "not_applicable", reason: REASON },
    intervention_identity: { status: "not_applicable", reason: REASON },
    lab_preparation: { status: "not_applicable", reason: REASON },
    full_text_search: { status: "not_needed", reason: REASON },
    key_sources: keySources.map(keySource),
    absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [],
    safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    answer_draft: `${draft}\n\n${SKIP}`,
    ...(findingsCard === undefined ? {} : { findings_card: findingsCard }),
    ...(auditLimits === undefined ? {} : { later_inputs: { audit_limits: auditLimits } }),
  } as FinalizeResearchInput;
  return assertNextStepsContract(finalizeResearchUnwrapped(withSourceReading(input, { check: options }), options));
}

/** The limits and notes this build adds to a check, against the same check of receipts from before it. */
function added(result: FinalizeResearchOutput, before: FinalizeResearchOutput) {
  return {
    limits: (result.limits ?? []).filter((limit) => !(before.limits ?? []).includes(limit)),
    notes: (result.notes ?? []).filter((note) => !(before.notes ?? []).includes(note)),
  };
}

/** What must not change with this build: steps, their kinds, the round, the card's status, and status apart from limits. */
function expectSameCheck(result: FinalizeResearchOutput, before: FinalizeResearchOutput) {
  expect(result.next_steps).toEqual(before.next_steps);
  expect(result.next_step_kinds).toEqual(before.next_step_kinds);
  expect(result.round).toEqual(before.round);
  expect(result.findings_card?.status).toEqual(before.findings_card?.status);
  expect((before.limits ?? []).every((limit) => (result.limits ?? []).includes(limit))).toBe(true);
  expect((before.notes ?? []).every((note) => (result.notes ?? []).includes(note))).toBe(true);
  if (result.status !== before.status) expect([before.status, result.status]).toEqual(["ready", "ready_with_limits"]);
}

/**
 * A check's result without what differs between any two calls: its turn, its issue time and what is signed with them.
 * A receipt keeps its kind and claims, without its issue time and signature.
 */
function stable(output: FinalizeResearchOutput): Record<string, unknown> {
  const { carry_forward: _carry, round_token: _token, carried, ...rest } = output as FinalizeResearchOutput &
    Record<string, unknown> & { carried?: Record<string, unknown> };
  const { issued_at: _issued, turn: _turn, ...kept } = carried ?? {};
  const unsigned = (value: unknown): unknown => typeof value === "string" && value.startsWith("rr1~")
    ? value.split("~").slice(0, 3).join("~")
    : Array.isArray(value) ? value.map(unsigned)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, unsigned(inner)])) : value;
  return unsigned({ ...rest, carried: kept }) as Record<string, unknown>;
}

const OWED_NOTE_START = (study: Study) => `The answer cites "${study.marker}" (${study.doi}), whose method audit here recorded `;

const GUIDANCE = "Beside the result, explain in your own words the marked areas that most affect it. Give more " +
  "detail when the study is central to the answer. For every other marked area, give AskRigor a few words in the " +
  "answer's language explaining why it does not affect that result.";
const entryGuidance = (id: string) => ` In later_inputs.audit_limits, use source ${id} and the area name shown above. ` +
  "Give each marked area either a quote copied from answer_draft or your reason.";

it("reports missing web components of an audited key source without a new next step", () => {
  const study: Study = {doi:"10.5555/invented.components", pmcid:"PMC7000118",marker:"Invented study"};
  const draft = `The ${link(study)} compares two programs.`;
  const before = check({receipts:[auditReceipt(study)],keySources:[study],draft});
  const result = check({receipts:[auditReceipt(study,{htmlGaps:{htab:1,hfig:2,hpdf:1}})],keySources:[study],draft});
  expect(added(result,before).limits).toHaveLength(1);
  expect(added(result,before).limits.join(" ")).toContain("did not include the data from one table");
  expect(added(result,before).limits.join(" ")).not.toMatch(/figures|State which|exhausted text/u);
  expect(added(result,before).notes.join(" ")).toContain("2 figures were not inspected");
  expect(added(result,before).notes.join(" ")).toContain("alternate PDF was selected");
  expect(added(result,before).notes.join(" ")).toContain("State which material results remain unseen");
  const figuresOnly = check({receipts:[auditReceipt(study,{htmlGaps:{hfig:2,hlim:1}})],keySources:[study],draft});
  expect(added(figuresOnly,before).limits).toEqual([]);
  expect(added(figuresOnly,before).notes.join(" ")).toContain("component inventory could not be established");
  expectSameCheck(figuresOnly,before);
  expectSameCheck(result,before);
  const later = check({receipts:[auditReceipt(study,{htmlGaps:{htab:1},order:1}),auditReceipt(study,{order:2})],
    keySources:[study],draft});
  expect(added(later,before).limits).toEqual([]);
  const laterReading = issueResearchReceipt("full_text_read", {
    id: study.pmcid, doi: study.doi, pmcid: study.pmcid, content:"abcdef0123456789", t:String(T0 + 3), htab:1
  }, {secret:SECRET});
  const newer = check({receipts:[auditReceipt(study),laterReading],keySources:[study],draft});
  expect(added(newer,before).limits.join(" ")).toContain("data from one table");

});

describe("bug report 119, invented: a room scent nobody was asked about, and a comparison group given another drink", () => {
  const SCENT: Study = {
    doi: "10.5555/invented.scent.2026", pmcid: "PMC7000119", marker: "Scent study",
    marked: { allocation_blinding_and_deviations: "unclear", comparator_program_and_competence: "limitation_identified" },
  };
  const DRAFT = `In the ${link(SCENT)}, a strong room scent during an unrelated task changed people's mood without ` +
    "them noticing.";
  const NOTICED = "nobody checked whether people noticed the scent";
  const DRINK = "the other group got a different drink, not the same one without the scent";
  const REPAIRED = `In the ${link(SCENT)}, a strong room scent during an unrelated task changed people's mood; but ` +
    `${NOTICED}, and ${DRINK}.`;
  const ENTRIES = [
    { source: SCENT.doi, area: "allocation_blinding_and_deviations", quote: NOTICED },
    { source: SCENT.doi, area: "comparator_program_and_competence", quote: DRINK },
  ];
  const LIMIT = `AskRigor's method audit of "Scent study" (${SCENT.doi}) in this research recorded limits in: what the ` +
    "comparison group got. It could not establish from the paper: allocation, blinding and departures from the plan.";
  const NOTE = `${OWED_NOTE_START(SCENT)}limits in: what the comparison group got (comparator_program_and_competence); ` +
    "and what it could not establish from the paper: allocation, blinding and departures from the plan " +
    "(allocation_blinding_and_deviations). " + GUIDANCE + entryGuidance(SCENT.doi);

  it("gives one limit naming both areas and one note naming the study and both, with no new next step (1 limit, 1 note)", () => {
    const before = check({ receipts: [auditReceipt(SCENT, { withBuild: false })], keySources: [SCENT], draft: DRAFT });
    const result = check({ receipts: [auditReceipt(SCENT)], keySources: [SCENT], draft: DRAFT });
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    expect(added(result, before)).toEqual({ limits: [LIMIT], notes: [NOTE] });
    expect(result.caveats).toEqual(before.caveats);
    expectSameCheck(result, before);
  });

  it("repaired, with the answer's words beside the result and two entries: no note, and the limit stays (1 limit, 0 notes)", () => {
    const before = check({ receipts: [auditReceipt(SCENT, { withBuild: false })], keySources: [SCENT], draft: REPAIRED });
    const result = check({ receipts: [auditReceipt(SCENT)], keySources: [SCENT], draft: REPAIRED, auditLimits: ENTRIES });
    expect(result.status).toBe("ready_with_limits");
    expect(added(result, before)).toEqual({ limits: [LIMIT], notes: [] });
    expectSameCheck(result, before);
  });

  it("credits a shown quote and a Japanese reason, and names only the third, uncovered area", () => {
    const study: Study = { ...SCENT, marked: { ...SCENT.marked, data_code_and_reproducibility: "unclear" } };
    const reason = "比較群の結果はこの記述に使っていない。";
    const before = check({ receipts: [auditReceipt(study, { withBuild: false })], keySources: [study], draft: REPAIRED });
    const result = check({ receipts: [auditReceipt(study)], keySources: [study], draft: REPAIRED, auditLimits: [
      ENTRIES[0], { source: study.doi, area: "comparator_program_and_competence", reason },
      { source: study.doi, area: "harms_capture_and_follow_up", reason: "Unused declaration." },
    ] });
    const { notes } = added(result, before);
    expect(notes).toEqual([auditLimitsOwedNote(name(study), study.doi,
      [{ area: "data_code_and_reproducibility", mark: "unclear" }]).text]);
    expect(result).toHaveProperty("audit_limit_reasons", [{ source: name(study).text,
      areas: [{ area: "what the comparison group got", reason }] }]);
    expectSameCheck(result, before);
    expect(meaningJudgeSourceOf(result)).toBeDefined();
    for (const output of [result.limits, result.carried, result.findings_card, meaningJudgeSourceOf(result),
      result.finalization_receipt]) expect(JSON.stringify(output)).not.toContain(reason);
  });

  it.each([
    ["both", { quote: NOTICED, reason: "Same outcome." }, "give either a quote or a reason"],
    ["neither", {}, "give either a quote or a reason"],
    ["both, with an empty quote", { quote: "", reason: "Same outcome." }, "give either a quote or a reason"],
    ["both, with a non-text reason", { quote: NOTICED, reason: 9 }, "give either a quote or a reason"],
    ["empty", { reason: "  " }, "reason: dropped: needs at least 1 character"],
    ["over the limit", { reason: "字".repeat(161) }, "160"],
    ["non-text", { reason: 9 }, "reason: dropped: expected text"],
  ] as const)("gives a declaration note for %s and still counts the neighbouring quote", (_case, fields, message) => {
    const result = check({ receipts: [auditReceipt(SCENT)], keySources: [SCENT], draft: REPAIRED, auditLimits: [
      { source: SCENT.doi, area: "allocation_blinding_and_deviations", ...fields }, ENTRIES[1],
    ] });
    expect(result.notes).toContainEqual(expect.stringContaining(`audit_limits[0]`));
    expect(result.notes).toContainEqual(expect.stringContaining(message));
    expect(result.notes?.filter((note) => note.startsWith(OWED_NOTE_START(SCENT)))).toEqual([
      auditLimitsOwedNote(name(SCENT), SCENT.doi, [{ area: "allocation_blinding_and_deviations", mark: "unclear" }]).text,
    ]);
    expect(result).not.toHaveProperty("audit_limit_reasons");
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    expect(result.round?.number).toBe(1);
  });

  it("keeps the first 60 usable entries and notes the marked area left past the cap", () => {
    const reason = "This result describes the comparison group alone.";
    const entry = { source: SCENT.doi, area: "comparator_program_and_competence", reason };
    const result = check({ receipts: [auditReceipt(SCENT)], keySources: [SCENT], draft: REPAIRED, auditLimits: [
      ...Array.from({ length: 60 }, () => entry), ENTRIES[0],
    ] });
    expect(result.notes).toContainEqual(expect.stringContaining("kept at most 60 items"));
    expect(result.notes?.filter((note) => note.startsWith(OWED_NOTE_START(SCENT)))).toEqual([
      auditLimitsOwedNote(name(SCENT), SCENT.doi, [{ area: "allocation_blinding_and_deviations", mark: "unclear" }]).text,
    ]);
    expect(result).toHaveProperty("audit_limit_reasons", [{ source: name(SCENT).text,
      areas: [{ area: "what the comparison group got", reason }] }]);
    expect(result.next_steps).toEqual([]);
    expect(result.round?.number).toBe(1);
  });

  it("records the note in the findings ledger, where it is on", () => {
    const options: FinalizeResearchOptions = { ...OPTIONS, findingsLedger: { account: "acct-w49" } };
    const result = check({ receipts: [auditReceipt(SCENT)], keySources: [SCENT], draft: DRAFT }, options);
    expect(result.notes ?? []).toContain(NOTE);
    expect(result.check_findings?.findings.map(({ text }) => text)).toContain(NOTE);
  });
});

describe("bug report 103, invented: three null trials of one fixed dose of an invented compound", () => {
  const trial = (n: number, status: AreaStatus): Study => ({
    doi: `10.5555/invented.fixed-dose.${n}`, pmcid: `PMC710300${n}`, marker: `Trial ${n}`,
    marked: { intervention_program_and_fidelity: status },
    interventionName: "a fixed daily dose of the invented compound XQ-49",
  });
  const DRAFT = (trials: Study[]) =>
    `Three trials (${trials.map(link).join(", ")}) found no effect: the invented compound XQ-49 does not work.`;

  it("gives a limit and a note for each cited trial whose audit marked the dose given (3 limits, 3 notes)", () => {
    const trials = [1, 2, 3].map((n) => trial(n, "limitation_identified"));
    const before = check({ receipts: trials.map((one) => auditReceipt(one, { withBuild: false })), keySources: trials,
      draft: DRAFT(trials) });
    const result = check({ receipts: trials.map((one) => auditReceipt(one)), keySources: trials, draft: DRAFT(trials) });
    const marks: AuditLimitMarks = { limited: ["intervention_program_and_fidelity"], unclear: [], undescribed: [] };
    expect(added(result, before)).toEqual({
      limits: trials.map((one) => auditLimitsLimit(name(one), marks).text),
      notes: trials.map((one) => auditLimitsOwedNote(name(one), one.doi, owedAuditAreas(marks)).text),
    });
    expect(result.limits[1]).toBe(`AskRigor's method audit of "Trial 1" (${trials[0]!.doi}) in this research ` +
      "recorded limits in: what treatment was given and how faithfully.");
    expectSameCheck(result, before);
  });

  it("negative control: trials of individually adjusted doses, the area adequate, get no limit and no note (0, 0)", () => {
    const trials = [1, 2, 3].map((n) => trial(n, "adequate"));
    const before = check({ receipts: trials.map((one) => auditReceipt(one, { withBuild: false })), keySources: trials,
      draft: DRAFT(trials) });
    const result = check({ receipts: trials.map((one) => auditReceipt(one)), keySources: trials, draft: DRAFT(trials) });
    expect(added(result, before)).toEqual({ limits: [], notes: [] });
    expect(stable(result)).toEqual(stable(before));
  });
});

describe("bug report 134, invented: a program known only by its generic name, and a dummy cream that differs", () => {
  const GENERIC: Study = {
    doi: "10.5555/invented.generic-program.2026", pmcid: "PMC7001341", marker: "Program study",
    // The validator requires a program known only by a generic name to list its components or this literal.
    interventionName: "exercise", intervention: [PROGRAM_NOT_DESCRIBED],
  };
  const CREAM: Study = {
    doi: "10.5555/invented.cream.2026", pmcid: "PMC7001342", marker: "Cream trial",
    marked: { comparator_program_and_competence: "limitation_identified", allocation_blinding_and_deviations: "unclear" },
    interventionName: "an invented active cream", comparatorName: "a weaker dummy cream matching its smell",
  };

  it("gives the program the paper does not describe a limit and a note under the intervention area (1 limit, 1 note)", () => {
    const draft = `In the ${link(GENERIC)}, the program helped.`;
    const before = check({ receipts: [auditReceipt(GENERIC, { withBuild: false })], keySources: [GENERIC], draft });
    const result = check({ receipts: [auditReceipt(GENERIC)], keySources: [GENERIC], draft });
    expect(added(result, before)).toEqual({
      limits: [`AskRigor's method audit of "Program study" (${GENERIC.doi}) in this research recorded that the paper ` +
        "does not describe the treatment given."],
      notes: [`${OWED_NOTE_START(GENERIC)}that the paper does not describe the treatment given ` +
        "(intervention_program_and_fidelity). " + GUIDANCE + entryGuidance(GENERIC.doi)],
    });
    expectSameCheck(result, before);
  });

  it("gives a \"placebo-controlled\" trial against a differing dummy cream a limit and a note for both areas (1, 1)", () => {
    const draft = `The ${link(CREAM)} was placebo-controlled and found the active cream worked.`;
    const before = check({ receipts: [auditReceipt(CREAM, { withBuild: false })], keySources: [CREAM], draft });
    const result = check({ receipts: [auditReceipt(CREAM)], keySources: [CREAM], draft });
    const marks: AuditLimitMarks = { limited: ["comparator_program_and_competence"],
      unclear: ["allocation_blinding_and_deviations"], undescribed: [] };
    expect(added(result, before)).toEqual({
      limits: [auditLimitsLimit(name(CREAM), marks).text],
      notes: [auditLimitsOwedNote(name(CREAM), CREAM.doi, owedAuditAreas(marks)).text],
    });
    expect(added(result, before).notes[0]).toContain("(comparator_program_and_competence)");
    expect(added(result, before).notes[0]).toContain("(allocation_blinding_and_deviations)");
    expectSameCheck(result, before);
  });
});

describe("outside health, in Japanese: an invented school study that assigned whole classes and analysed pupils", () => {
  const SCHOOL: Study = {
    doi: "10.5555/invented.school.2026", pmcid: "PMC7004900", marker: "学級研究",
    marked: { results_uncertainty_and_analysis_flexibility: "limitation_identified" },
    interventionName: "an invented reading lesson", comparatorName: "the usual lesson",
  };
  const QUOTE = "学級ごとに割り付けたのに児童を一人ずつ独立に分析しているため、この差は見かけより不確かです";
  const DRAFT = `${link(SCHOOL)}では、新しい読書の授業で成績が上がりました。ただし、${QUOTE}。`;
  const ENTRY = { source: SCHOOL.doi, area: "results_uncertainty_and_analysis_flexibility", quote: QUOTE };
  const marks: AuditLimitMarks = { limited: ["results_uncertainty_and_analysis_flexibility"], unclear: [], undescribed: [] };

  it("matches the Japanese quote exactly: the limit and no note (1 limit, 0 notes)", () => {
    const before = check({ receipts: [auditReceipt(SCHOOL, { withBuild: false })], keySources: [SCHOOL], draft: DRAFT });
    const result = check({ receipts: [auditReceipt(SCHOOL)], keySources: [SCHOOL], draft: DRAFT, auditLimits: [ENTRY] });
    expect(added(result, before)).toEqual({ limits: [auditLimitsLimit(name(SCHOOL), marks).text], notes: [] });
    expectSameCheck(result, before);
  });

  it("with one character of the quote changed: the copy-exactly note, and the area still owed (1 limit, 2 notes)", () => {
    const changed = QUOTE.replace("不確か", "不正確");
    const before = check({ receipts: [auditReceipt(SCHOOL, { withBuild: false })], keySources: [SCHOOL], draft: DRAFT });
    const result = check({ receipts: [auditReceipt(SCHOOL)], keySources: [SCHOOL], draft: DRAFT,
      auditLimits: [{ ...ENTRY, quote: changed }] });
    expect(added(result, before)).toEqual({
      limits: [auditLimitsLimit(name(SCHOOL), marks).text],
      notes: [
        `audit_limits' entry for ${SCHOOL.doi} on results_uncertainty_and_analysis_flexibility quotes words the ` +
          "answer doesn't show, so it is set aside: copy them exactly from answer_draft, or leave the entry out.",
        auditLimitsOwedNote(name(SCHOOL), SCHOOL.doi, owedAuditAreas(marks)).text,
      ],
    });
    expectSameCheck(result, before);
  });
});

describe("where nothing must change (W49)", () => {
  const STUDY: Study = {
    doi: "10.5555/invented.steady.2026", pmcid: "PMC7004901", marker: "Steady study",
    marked: { harms_capture_and_follow_up: "unclear" },
  };
  const OTHER: Study = {
    doi: "10.5555/invented.uncited.2026", pmcid: "PMC7004902", marker: "Uncited study",
    marked: { denominators_crossover_attrition_and_missing_data: "limitation_identified" },
  };
  const DRAFT = `The ${link(STUDY)} found a small change.`;
  const HARMS = "how harms were followed up the paper does not say";
  const marks: AuditLimitMarks = { limited: [], unclear: ["harms_capture_and_follow_up"], undescribed: [] };
  const before = () => check({ receipts: [auditReceipt(STUDY, { withBuild: false })], keySources: [STUDY], draft: DRAFT });

  it("an audit with every area adequate or not applicable: nothing (0, 0)", () => {
    const plain: Study = { ...STUDY, marked: { harms_capture_and_follow_up: "not_applicable" } };
    const result = check({ receipts: [auditReceipt(plain)], keySources: [plain], draft: DRAFT });
    expect(stable(result)).toEqual(stable(check({ receipts: [auditReceipt(plain, { withBuild: false })], keySources: [plain],
      draft: DRAFT })));
  });

  it("a receipt from before this build, without lim: nothing, even with entries given (0, 0)", () => {
    const result = check({ receipts: [auditReceipt(STUDY, { withBuild: false })], keySources: [STUDY], draft: DRAFT,
      auditLimits: [{ source: STUDY.doi, area: "harms_capture_and_follow_up", reason: "This result describes who took part." }] });
    expect(result).not.toHaveProperty("audit_limit_reasons");
    expect(added(result, before())).toEqual({ limits: [], notes: [] });
    expect(result.limits).toEqual(before().limits);
  });

  it("a review audit's receipt, even one signing marks: nothing (0, 0)", () => {
    const review = check({ receipts: [auditReceipt(STUDY, { kind: "review_audit" })], keySources: [STUDY], draft: DRAFT });
    const reviewBefore = check({ receipts: [auditReceipt(STUDY, { kind: "review_audit", withBuild: false })],
      keySources: [STUDY], draft: DRAFT });
    expect(stable(review)).toEqual(stable(reviewBefore));
  });

  it("a key source the draft does not cite: the limit only, no note (2 limits, 1 note: the cited one's)", () => {
    // Every key study the draft has needs its link, so this check is not_ready for the uncited one's link, with this
    // build and without it alike: the build adds no step.
    const result = check({ receipts: [auditReceipt(STUDY), auditReceipt(OTHER)], keySources: [STUDY, OTHER], draft: DRAFT });
    const without = check({ receipts: [auditReceipt(STUDY, { withBuild: false }), auditReceipt(OTHER, { withBuild: false })],
      keySources: [STUDY, OTHER], draft: DRAFT });
    const otherMarks: AuditLimitMarks = { limited: ["denominators_crossover_attrition_and_missing_data"], unclear: [], undescribed: [] };
    expect(added(result, without)).toEqual({
      limits: [auditLimitsLimit(name(STUDY), marks).text, auditLimitsLimit(name(OTHER), otherMarks).text],
      notes: [auditLimitsOwedNote(name(STUDY), STUDY.doi, owedAuditAreas(marks)).text],
    });
    expect(result.status).toBe("not_ready");
    expectSameCheck(result, without);
  });

  it("an entry for an area that is not owed: no note for it (1 limit, 0 notes)", () => {
    const draft = `The ${link(STUDY)} found a small change; ${HARMS}, and its groups were counted as assigned.`;
    const result = check({ receipts: [auditReceipt(STUDY)], keySources: [STUDY], draft, auditLimits: [
      { source: STUDY.doi, area: "harms_capture_and_follow_up", quote: HARMS },
      { source: STUDY.doi, area: "denominators_crossover_attrition_and_missing_data", quote: "its groups were counted as assigned" },
      { source: STUDY.doi, area: "data_code_and_reproducibility", quote: "words the answer never shows" },
    ] });
    const without = check({ receipts: [auditReceipt(STUDY, { withBuild: false })], keySources: [STUDY], draft });
    expect(added(result, without)).toEqual({ limits: [auditLimitsLimit(name(STUDY), marks).text], notes: [] });
  });

  it("an entry naming a source key_sources does not list: the declaration note, as source_reading's (1 limit, 2 notes)", () => {
    const result = check({ receipts: [auditReceipt(STUDY)], keySources: [STUDY], draft: DRAFT, auditLimits: [
      { source: "10.5555/not-a-key-source", area: "harms_capture_and_follow_up", quote: "a small change" },
    ] });
    expect(added(result, before())).toEqual({
      limits: [auditLimitsLimit(name(STUDY), marks).text],
      notes: [
        "audit_limits names 10.5555/not-a-key-source, which key_sources does not list: give each key source's id as " +
          "key_sources gives it, or leave the entry out.",
        auditLimitsOwedNote(name(STUDY), STUDY.doi, owedAuditAreas(marks)).text,
      ],
    });
  });

  it("a malformed audit_limits entry, an unknown area say, is dropped alone with notes, and the check still runs (1, 2)", () => {
    const draft = `The ${link(STUDY)} found a small change; ${HARMS}.`;
    const result = check({ receipts: [auditReceipt(STUDY)], keySources: [STUDY], draft, auditLimits: [
      { source: STUDY.doi, area: "blinding", quote: "a small change" },
      { source: STUDY.doi, area: "harms_capture_and_follow_up", quote: HARMS },
    ] });
    const without = check({ receipts: [auditReceipt(STUDY, { withBuild: false })], keySources: [STUDY], draft });
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    // The good entry still counts: the area it gives is owed no note.
    expect(added(result, without)).toEqual({
      limits: [auditLimitsLimit(name(STUDY), marks).text],
      notes: [
        "audit_limits[0].area: dropped: not a supported value; use source_identity_and_version, " +
          "registration_protocol_and_analysis_plan, population_selection_and_transport, " +
          "intervention_program_and_fidelity, comparator_program_and_competence, allocation_blinding_and_deviations, " +
          "denominators_crossover_attrition_and_missing_data, outcomes_measurement_and_selective_reporting, " +
          "results_uncertainty_and_analysis_flexibility, harms_capture_and_follow_up, " +
          "funding_conflicts_and_analytic_control, data_code_and_reproducibility, " +
          "replication_contradiction_and_evidence_ancestry.",
        "audit_limits[0]: dropped as a whole, since its required area could not be used: send it again with that " +
          "field usable, or leave it out.",
      ],
    });
    expectSameCheck(result, without);
  });

  it("an audit_limits that is no list at all is dropped alone with a note, and the check still runs (1, 2)", () => {
    const result = check({ receipts: [auditReceipt(STUDY)], keySources: [STUDY], draft: DRAFT, auditLimits: "harms" });
    expect(result.status).toBe("ready_with_limits");
    expect(result.next_steps).toEqual([]);
    const { limits, notes } = added(result, before());
    expect(limits).toEqual([auditLimitsLimit(name(STUDY), marks).text]);
    expect(notes).toHaveLength(2);
    expect(notes[0]).toMatch(/^(later_inputs\.)?audit_limits: dropped/u);
    expect(notes[1]).toBe(auditLimitsOwedNote(name(STUDY), STUDY.doi, owedAuditAreas(marks)).text);
    expectSameCheck(result, before());
  });

  it("two audits of one study passed in reverse issue order: the later-issued audit's marks are used (1, 1)", () => {
    const earlier: Study = { ...STUDY, marked: { comparator_program_and_competence: "limitation_identified" } };
    const result = check({ receipts: [auditReceipt(STUDY, { order: 2 }), auditReceipt(earlier, { order: 1 })],
      keySources: [STUDY], draft: DRAFT });
    expect(added(result, before())).toEqual({
      limits: [auditLimitsLimit(name(STUDY), marks).text],
      notes: [auditLimitsOwedNote(name(STUDY), STUDY.doi, owedAuditAreas(marks)).text],
    });
    // And in issue order, the same.
    expect(check({ receipts: [auditReceipt(earlier, { order: 1 }), auditReceipt(STUDY, { order: 2 })],
      keySources: [STUDY], draft: DRAFT }).limits).toEqual(result.limits);
  });

  it("with this build and without it, the same draft and card: same steps, kinds, round and card status (1, 1)", () => {
    const card = {
      question: "Does an invented room scent change mood during an unrelated task?",
      usual_answer: "Scents change mood, so a pleasant one will lift it.",
      findings: [{
        claim: "In one invented study, a room scent was followed by a small change in mood.",
        certainty: "low",
        applies_to: "Adults doing an unrelated task in a scented room",
        answer_quote: DRAFT,
        sources: [STUDY.doi],
        why_not_usual: "A quick answer takes the study's label for what its methods show.",
        tags: ["full_text_read"],
        what_would_change_it: "A study that asks people whether they noticed the scent.",
        kind: "effect",
        subject: "An invented room scent",
        subject_type: "practice",
        direction: "benefit",
        numbers: [],
      }],
      public_value: {
        scope: "public",
        who_else: "People weighing what a scent study can show",
        what_it_changes: "It says what the study's methods leave open beside its result.",
      },
      topic: { key: "invented-room-scent", label: "An invented room scent" },
      open_leads: [],
    };
    // With the findings library open for offers, so the card is checked (nothing is saved).
    const offer: FinalizeResearchOptions = { ...OPTIONS, findings: "offer" };
    const result = check({ receipts: [auditReceipt(STUDY)], keySources: [STUDY], draft: DRAFT, findingsCard: card }, offer);
    const without = check({ receipts: [auditReceipt(STUDY, { withBuild: false })], keySources: [STUDY], draft: DRAFT,
      findingsCard: card }, offer);
    expect(result.findings_card?.status).toBe("checked");
    expectSameCheck(result, without);
    expect(added(result, without)).toEqual({
      limits: [auditLimitsLimit(name(STUDY), marks).text],
      notes: [auditLimitsOwedNote(name(STUDY), STUDY.doi, owedAuditAreas(marks)).text],
    });
    // Only limits and notes differ.
    // Besides them, only what is made of them: the finalization receipt's count of limits (and so its signature), and
    // the carried state's record of the notes this turn has given.
    const receiptCounts = (output: FinalizeResearchOutput) => {
      const [prefix, kind, claims] = String(stable(output).finalization_receipt).split("~");
      const limitsClaim = claims!.split(",").find((claim) => claim.startsWith("limits="));
      return { rest: [prefix, kind, claims!.split(",").filter((claim) => claim !== limitsClaim)], limits: limitsClaim };
    };
    expect(receiptCounts(result).rest).toEqual(receiptCounts(without).rest);
    expect([receiptCounts(without).limits, receiptCounts(result).limits]).toEqual(["limits=1", "limits=2"]);
    const rest = (output: FinalizeResearchOutput) => {
      const { limits: _limits, notes: _notes, finalization_receipt: _receipt, carried, ...others } = stable(output);
      const { turn_notes: _turnNotes, ...kept } = carried as Record<string, unknown>;
      return { ...others, carried: kept };
    };
    expect(rest(result)).toEqual(rest(without));
  });
});

describe("receipt-linked audit identifiers", () => {
  const study = { doi: "10.5555/invented.alias", pmcid: "PMC7000049", marker: "Alias study" };
  const pmid = "39000049";
  const record = issueResearchReceipt("pubmed_record", { pmid, pmcid: study.pmcid, doi: study.doi }, { secret: SECRET });
  const older = issueResearchReceipt("study_audit", { id: pmid, lim: ["cmp"], unc: [], fig: "consistent",
    imp: ["earlier figure"], t: T0 + 1 }, { secret: SECRET });
  const newer = issueResearchReceipt("study_audit", { id: study.doi, lim: [], unc: ["alb"], fig: "consistent",
    imp: ["latest figure"], t: T0 + 2 }, { secret: SECRET });

  it.each([pmid, study.doi, study.pmcid])("uses the latest marks and figures for key source %s", (keyId) => {
    for (const receipts of [[newer, older, record], [record, older, newer]]) {
      const limits = check({ receipts, keySources: [{ ...study, keyId }], draft: link(study) }).limits.join("\n");
      expect.soft(limits).toContain("allocation, blinding");
      expect.soft(limits).not.toContain("what the comparison group got");
      expect.soft(limits).toContain("latest figure");
      expect.soft(limits).not.toContain("earlier figure");
    }
  });

  it("credits marks from a PMCID-only audit for the PMID on its signed PubMed record", () => {
    const audit = issueResearchReceipt("study_audit", { pmcid: study.pmcid, lim: ["cmp"], unc: [] }, { secret: SECRET });
    const limits = check({ receipts: [record, audit], keySources: [{ ...study, keyId: pmid }], draft: link(study) }).limits;
    expect(limits.join(" ")).toContain("what the comparison group got");
  });
});

describe("visible audit-limit quotes", () => {
  const study: Study = { doi: "10.5555/invented.quote", pmcid: "PMC7000049", marker: "Quote study",
    marked: { comparator_program_and_competence: "limitation_identified" } };
  // The review of #672 (12 Dec 2026): a sentence copied exactly with its link, a quote ending where a citation link is
  // glued to its last word, and a sentence in a script without spaces that starts with its linked study name.
  const linked = `In the ${link(study)}, the other group got a different drink`;
  const glued = `The other group got a different drink[1](https://doi.org/${study.doi})`;
  const japanese = `[プローブ研究](https://doi.org/${study.doi})では、対照群は別の飲み物を飲みました`;
  it.each([
    ["buried", "[methods](https://example.org/buried)", false],
    // Words only in a link's address, here the key study's own DOI link, are not shown.
    ["doi.org/10.5555/invented.quote", linked, false],
    ["3 participants withdrew", "13 participants withdrew", false],
    ["harm", "harmless", false],
    ["3 participants withdrew", "[3 participants withdrew](https://example.org/methods)", true],
    [linked, linked, true],
    ["The other group got a different drink", glued, true],
    [japanese, japanese, true],
  ] as const)("matches %s in %s only when visible and whole", (quote, prose, shown) => {
    const result = check({ receipts: [auditReceipt(study)], keySources: [study], draft: `${link(study)}. ${prose}.`,
      auditLimits: [{ source: study.doi, area: "comparator_program_and_competence", quote }] });
    expect(result.notes?.some((note) => note.includes("copy them exactly")) ?? false).toBe(!shown);
    expect(result.notes?.some((note) => note.startsWith(OWED_NOTE_START(study))) ?? false).toBe(!shown);
  });
});
