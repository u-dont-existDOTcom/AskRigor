import { describe, expect, it } from "vitest";

import { STUDY_METHOD_AUDIT_DOMAINS, validateStudyMethodAudit } from "../apps/research-mcp/src/index.js";
import {
  AUDIT_AREA_CODE, AUDIT_AREA_LABEL, AuditLimitsByStudy, PROGRAM_NOT_DESCRIBED, auditLimitClaims, auditLimitMarks,
  auditLimitsInputSchema, auditLimitsLimit, auditLimitsOwedNote, auditLimitsResultNote, decodeAuditLimits,
  hasAuditLimits, owedAuditAreas, reviewAuditLimits, type AuditArea, type AuditLimitMarks
} from "../apps/research-mcp/src/audit-limits.js";
import { rule } from "../apps/research-mcp/src/check-rules.js";
import { laterInputNames } from "../apps/research-mcp/src/later-inputs.js";
import { normalizeIdentifier } from "../apps/research-mcp/src/research-finalization-gate.js";
import { issueResearchReceipt, verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { inventedAudit, inventedIndex } from "./helpers/audit-limits-fixtures.js";

// W49 (bug reports 103, 119 and 134): the marks a study's method audit records, carried to the final check. Invented
// studies only: synthetic identifiers and text that match no real paper, treatment or condition.

const SECRET = "audit-limits-test-secret-0123456789abcdef";
const PMCID = "PMC7000049";
const DOI = "10.5555/invented.scent.2026";

describe("the audit's areas: codes and labels (W49)", () => {
  it("gives each of the 13 areas one fixed code, never reused", () => {
    expect(AUDIT_AREA_CODE).toEqual({
      source_identity_and_version: "src",
      registration_protocol_and_analysis_plan: "reg",
      population_selection_and_transport: "pop",
      intervention_program_and_fidelity: "int",
      comparator_program_and_competence: "cmp",
      allocation_blinding_and_deviations: "alb",
      denominators_crossover_attrition_and_missing_data: "den",
      outcomes_measurement_and_selective_reporting: "out",
      results_uncertainty_and_analysis_flexibility: "res",
      harms_capture_and_follow_up: "harm",
      funding_conflicts_and_analytic_control: "fund",
      data_code_and_reproducibility: "data",
      replication_contradiction_and_evidence_ancestry: "rep",
    });
    expect(Object.keys(AUDIT_AREA_CODE)).toEqual([...STUDY_METHOD_AUDIT_DOMAINS]);
    const codes = Object.values(AUDIT_AREA_CODE);
    expect(new Set(codes).size).toBe(STUDY_METHOD_AUDIT_DOMAINS.length);
    for (const code of codes) expect(code).toMatch(/^[a-z]{2,5}$/u);
    expect(Object.isFrozen(AUDIT_AREA_CODE)).toBe(true);
  });

  it("gives each area one fixed plain-English label", () => {
    expect(AUDIT_AREA_LABEL).toEqual({
      source_identity_and_version: "which version of the paper this is",
      registration_protocol_and_analysis_plan: "registration and analysis plan",
      population_selection_and_transport: "who was studied and how far that carries to others",
      intervention_program_and_fidelity: "what treatment was given and how faithfully",
      comparator_program_and_competence: "what the comparison group got",
      allocation_blinding_and_deviations: "allocation, blinding and departures from the plan",
      denominators_crossover_attrition_and_missing_data: "who was counted, crossover, dropouts and missing data",
      outcomes_measurement_and_selective_reporting: "how outcomes were measured and chosen for reporting",
      results_uncertainty_and_analysis_flexibility: "the analysis and its uncertainty",
      harms_capture_and_follow_up: "how harms were captured and followed up",
      funding_conflicts_and_analytic_control: "funding, conflicts and control of the analysis",
      data_code_and_reproducibility: "data, code and reproducibility",
      replication_contradiction_and_evidence_ancestry: "replication and contradicting evidence",
    });
    expect(Object.keys(AUDIT_AREA_LABEL)).toEqual([...STUDY_METHOD_AUDIT_DOMAINS]);
    expect(new Set(Object.values(AUDIT_AREA_LABEL)).size).toBe(STUDY_METHOD_AUDIT_DOMAINS.length);
    expect(Object.isFrozen(AUDIT_AREA_LABEL)).toBe(true);
  });
});

describe("an audit's marks (W49)", () => {
  it("reads limited, unclear and undescribed from an invented audit, in the areas' fixed order", () => {
    const index = inventedIndex();
    const receipt = validateStudyMethodAudit(index, inventedAudit(index, {
      // Given out of order on purpose: the marks keep the areas' fixed order.
      marked: {
        results_uncertainty_and_analysis_flexibility: "limitation_identified",
        allocation_blinding_and_deviations: "unclear",
        comparator_program_and_competence: "limitation_identified",
        harms_capture_and_follow_up: "not_applicable",
        registration_protocol_and_analysis_plan: "unclear",
      },
      // The validator requires the literal for a program known only by a generic name.
      interventionName: "treatment", intervention: [PROGRAM_NOT_DESCRIBED],
    }));
    expect(auditLimitMarks(receipt)).toEqual({
      limited: ["comparator_program_and_competence", "results_uncertainty_and_analysis_flexibility"],
      unclear: ["registration_protocol_and_analysis_plan", "allocation_blinding_and_deviations"],
      undescribed: ["intervention"],
    });
  });

  it("reads the literal only as the audit's own exact value, in either program", () => {
    const index = inventedIndex();
    const both = validateStudyMethodAudit(index, inventedAudit(index, {
      interventionName: "treatment", intervention: [PROGRAM_NOT_DESCRIBED],
      comparatorName: "usual care", comparator: [PROGRAM_NOT_DESCRIBED],
    }));
    expect(auditLimitMarks(both)).toEqual({ limited: [], unclear: [], undescribed: ["intervention", "comparator"] });
    // Words about a program that say something like it are the model's, not the literal: no mark.
    const worded = validateStudyMethodAudit(index, inventedAudit(index, {
      intervention: ["the program was not described in detail"], comparator: ["Program not described."],
    }));
    expect(auditLimitMarks(worded)).toEqual({ limited: [], unclear: [], undescribed: [] });
    expect(hasAuditLimits(auditLimitMarks(worded))).toBe(false);
    // And the validator still refuses a generic name without exact components or the literal.
    expect(() => validateStudyMethodAudit(index, inventedAudit(index, { interventionName: "treatment" }))).toThrow();
  });

  it("reads nothing without an audit receipt", () => {
    expect(auditLimitMarks(undefined)).toBeUndefined();
    expect(auditLimitClaims(undefined)).toEqual({});
  });
});

describe("the receipt's claims (W49)", () => {
  const roundTrip = (claims: ReturnType<typeof auditLimitClaims>) => {
    const verified = verifyResearchReceipt(issueResearchReceipt("study_audit", { id: PMCID, doi: DOI, ...claims },
      { secret: SECRET }), { secret: SECRET });
    if (!verified.ok) throw new Error("receipt did not verify");
    return verified;
  };

  it("encodes lim and unc always, pnd only when not empty, and decodes them back", () => {
    const marks = {
      limited: ["comparator_program_and_competence", "results_uncertainty_and_analysis_flexibility"] as AuditArea[],
      unclear: ["allocation_blinding_and_deviations"] as AuditArea[],
      undescribed: ["intervention", "comparator"] as Array<"intervention" | "comparator">,
    };
    expect(auditLimitClaims(marks)).toEqual({ lim: ["cmp", "res"], unc: ["alb"], pnd: ["int", "cmp"] });
    const verified = roundTrip(auditLimitClaims(marks));
    expect(verified.claims).toMatchObject({ lim: ["cmp", "res"], unc: ["alb"], pnd: ["int", "cmp"] });
    expect(decodeAuditLimits(verified.claims)).toEqual(marks);

    const nothing = { limited: [], unclear: [], undescribed: [] };
    expect(auditLimitClaims(nothing)).toEqual({ lim: [], unc: [] });
    const empty = roundTrip(auditLimitClaims(nothing));
    // An empty list is "+" in the receipt, and stays a list.
    expect(empty.claims.lim).toEqual([]);
    expect(empty.claims.unc).toEqual([]);
    expect(empty.claims.pnd).toBeUndefined();
    expect(decodeAuditLimits(empty.claims)).toEqual(nothing);

    const every = { limited: [...STUDY_METHOD_AUDIT_DOMAINS], unclear: [], undescribed: [] };
    expect(decodeAuditLimits(roundTrip(auditLimitClaims(every)).claims)).toEqual(every);
  });

  it("decodes a receipt from before this build, without lim, to nothing", () => {
    const old = roundTrip({ status: "complete_no_unresolved_fields", fig: "none_reported" });
    expect(decodeAuditLimits(old.claims)).toBeUndefined();
    // Even with an unc or pnd claim beside it, a receipt without lim is not one this build signed.
    expect(decodeAuditLimits({ unc: ["alb"], pnd: ["int"] })).toBeUndefined();
  });

  it("ignores codes it doesn't know, and keeps the areas' fixed order", () => {
    expect(decodeAuditLimits({ lim: ["zzz", "res", "cmp", "INT"], unc: ["qq"], pnd: ["xyz", "cmp"] })).toEqual({
      limited: ["comparator_program_and_competence", "results_uncertainty_and_analysis_flexibility"],
      unclear: [],
      undescribed: ["comparator"],
    });
    // A single value written without the list's "+" still reads as one code.
    expect(decodeAuditLimits({ lim: "res" })).toEqual({
      limited: ["results_uncertainty_and_analysis_flexibility"], unclear: [], undescribed: [],
    });
  });
});

describe("the audit result's sentence (W49 point 4)", () => {
  const sign = (claims: Parameters<typeof issueResearchReceipt>[1], kind: "study_audit" | "review_audit" = "study_audit") =>
    issueResearchReceipt(kind, { id: PMCID, doi: DOI, status: "complete_with_unresolved_fields", ...claims },
      { secret: SECRET });
  const SAY = "Beside the result, explain in your own words the marked areas that most affect it. Give more detail " +
    "when the study is central to the answer.";
  // Gemini's final check takes no reasons and has no panel for them, so its sentence is unchanged by owner answer 507a.
  const GEMINI = "Where the answer uses this study's result, say each beside that result, in the answer's language and " +
    "your own words, or say why it does not bear on that result.";
  const ASK = SAY + " For every other marked area, give AskRigor a few words in the answer's language explaining " +
    "why it does not affect that result.";
  const FINAL = " Give finalize_research one later_inputs.audit_limits entry per marked area. Use the study's id " +
    "from key_sources and the audit's area name. Give either {source, area, quote} with words copied from " +
    "answer_draft or {source, area, reason} with your explanation.";

  it("names each part the audit marked, by label and area name, and asks for the answer's words", () => {
    // What to do past 60 marked areas is the final check's note alone, when it happens (the review of #672).
    expect(auditLimitsResultNote(sign({ lim: ["cmp"], unc: [] }), SECRET)).not.toContain("60");
    expect(auditLimitsResultNote(sign({ lim: ["cmp", "res"], unc: ["alb"], pnd: ["int", "cmp"] }), SECRET)).toBe(
      "This audit marked limits in: what the comparison group got (comparator_program_and_competence), the analysis " +
      "and its uncertainty (results_uncertainty_and_analysis_flexibility). It could not establish from the paper: " +
      "allocation, blinding and departures from the plan (allocation_blinding_and_deviations). The paper does not " +
      `describe the treatment given or the comparison given. ${ASK}${FINAL}`);
    expect(auditLimitsResultNote(sign({ lim: ["int"], unc: [] }), SECRET)).toBe("This audit marked limits in: what " +
      `treatment was given and how faithfully (intervention_program_and_fidelity). ${ASK}${FINAL}`);
    // With no limit marked, the first part names the audit itself.
    expect(auditLimitsResultNote(sign({ lim: [], unc: ["den", "out"] }), SECRET)).toBe("This audit could not establish " +
      "from the paper: who was counted, crossover, dropouts and missing data " +
      "(denominators_crossover_attrition_and_missing_data), how outcomes were measured and chosen for reporting " +
      `(outcomes_measurement_and_selective_reporting). ${ASK}${FINAL}`);
    expect(auditLimitsResultNote(sign({ lim: [], unc: [], pnd: ["cmp"] }), SECRET))
      .toBe(`The paper does not describe the comparison given. ${ASK}${FINAL}`);
  });

  it("says nothing when the audit marked nothing, for an older receipt, or for another kind", () => {
    expect(auditLimitsResultNote(sign({ lim: [], unc: [] }), SECRET)).toBe("");
    expect(auditLimitsResultNote(sign({}), SECRET)).toBe("");
    expect(auditLimitsResultNote(sign({ lim: ["cmp"], unc: [] }, "review_audit"), SECRET)).toBe("");
    expect(auditLimitsResultNote(issueResearchReceipt("full_text_read", { doi: DOI, lim: ["cmp"] }, { secret: SECRET }),
      SECRET)).toBe("");
    expect(auditLimitsResultNote(undefined, SECRET)).toBe("");
    expect(auditLimitsResultNote(sign({ lim: ["cmp"], unc: [] }), undefined)).toBe("");
    expect(auditLimitsResultNote(sign({ lim: ["cmp"], unc: [] }), `${SECRET}-other`)).toBe("");
  });

  it("stops at the answer's words on Gemini, whose catalog has no final check", () => {
    const gemini = auditLimitsResultNote(sign({ lim: ["cmp"], unc: ["alb"] }), SECRET, false);
    expect(gemini).toBe("This audit marked limits in: what the comparison group got " +
      "(comparator_program_and_competence). It could not establish from the paper: allocation, blinding and departures " +
      `from the plan (allocation_blinding_and_deviations). ${GEMINI}`);
    expect(gemini).not.toContain("finalize_research");
    expect(gemini).not.toContain("later_inputs");
    expect(gemini).not.toContain("final check");
  });
});

describe("later_inputs.audit_limits and each study's latest audit (W49 point 5a and 5b)", () => {
  const ENTRY = { source: DOI, area: "allocation_blinding_and_deviations", quote: "Its groups may have told the scents apart." };

  it("is a later input of finalize_research: keeps the original quote form and the 60-entry bound", () => {
    expect(laterInputNames("finalize_research")).toContain("audit_limits");
    expect(auditLimitsInputSchema.parse([{ ...ENTRY, source: ` ${DOI} ` }])).toEqual([ENTRY]);
    for (const area of STUDY_METHOD_AUDIT_DOMAINS) expect(auditLimitsInputSchema.safeParse([{ ...ENTRY, area }]).success).toBe(true);
    for (const bad of [
      { ...ENTRY, area: "blinding" }, { ...ENTRY, source: "" }, { ...ENTRY, quote: " " }, { ...ENTRY, extra: 1 },
      { ...ENTRY, source: "s".repeat(301) }, { ...ENTRY, quote: "q".repeat(1_001) }, { source: DOI, area: ENTRY.area },
    ]) expect(auditLimitsInputSchema.safeParse([bad]).success, JSON.stringify(bad).slice(0, 80)).toBe(false);
    expect(auditLimitsInputSchema.safeParse(Array.from({ length: 60 }, () => ENTRY)).success).toBe(true);
    expect(auditLimitsInputSchema.safeParse(Array.from({ length: 61 }, () => ENTRY)).success).toBe(false);
  });

  it("accepts a trimmed reason up to 160 Unicode code points, with exactly one of quote and reason", () => {
    const entry = { source: DOI, area: ENTRY.area };
    const reason = "𠮷".repeat(160);
    expect(auditLimitsInputSchema.parse([{ ...entry, reason: ` ${reason} ` }])).toEqual([{ ...entry, reason }]);
    for (const fields of [{}, { reason: undefined }, { quote: undefined }, { quote: ENTRY.quote, reason: "理由" }, { reason: "" }, { reason: "　 " },
      { reason: 42 }, { reason: reason + "字" }]) {
      expect(auditLimitsInputSchema.safeParse([{ ...entry, ...fields }]).success).toBe(false);
    }
  });

  it("keeps each study's marks from its latest-issued audit, by each identifier, in whatever order they come", () => {
    const earlier = { id: PMCID, doi: DOI, pmcid: PMCID, lim: ["cmp"], unc: ["alb"] };
    const later = { id: PMCID, doi: DOI, pmcid: PMCID, lim: [], unc: ["res"] };
    for (const passed of [[[earlier, 1], [later, 2]], [[later, 2], [earlier, 1]]] as const) {
      const studies = new AuditLimitsByStudy(normalizeIdentifier);
      for (const [claims, order] of passed) studies.add(claims, order);
      const marks = { limited: [], unclear: ["results_uncertainty_and_analysis_flexibility"], undescribed: [] };
      expect(studies.get(normalizeIdentifier(PMCID))).toEqual(marks);
      expect(studies.get(normalizeIdentifier(DOI.toUpperCase()))).toEqual(marks);
    }
  });

  it("leaves out a receipt from before this build, which changes nothing", () => {
    const studies = new AuditLimitsByStudy(normalizeIdentifier);
    studies.add({ id: PMCID, doi: DOI, lim: ["int"], unc: [] }, 1);
    studies.add({ id: PMCID, doi: DOI }, 2);
    expect(studies.get(normalizeIdentifier(DOI))?.limited).toEqual(["intervention_program_and_fidelity"]);
    expect(studies.get(normalizeIdentifier("10.5555/another"))).toBeUndefined();
  });
});

describe("the final check's limit and notes, from the marks (W49 point 5c to 5g)", () => {
  const guidance = "Beside the result, explain in your own words the marked areas that most affect it. Give more detail when the study is " +
    "central to the answer. For every other marked area, give AskRigor a few words in the answer's language explaining why " +
    "it does not affect that result.";
  const NAME = rule`"Scent study" (${PMCID})`;
  const marks = (limited: AuditArea[], unclear: AuditArea[], undescribed: ("intervention" | "comparator")[] = []):
    AuditLimitMarks => ({ limited, unclear, undescribed });
  const SCENT = marks(["comparator_program_and_competence"], ["allocation_blinding_and_deviations"]);

  it("owes each area once, by its first mark, a program the paper does not describe under its own area", () => {
    expect(owedAuditAreas(marks(["intervention_program_and_fidelity"], ["allocation_blinding_and_deviations"],
      ["intervention", "comparator"]))).toEqual([
      { area: "intervention_program_and_fidelity", mark: "limited" },
      { area: "allocation_blinding_and_deviations", mark: "unclear" },
      { area: "comparator_program_and_competence", mark: "undescribed" },
    ]);
    expect(owedAuditAreas(marks([], []))).toEqual([]);
  });

  it("builds the limit from fixed words, naming the study as other limits do, and leaves out empty parts", () => {
    const limit = auditLimitsLimit(NAME, marks(["comparator_program_and_competence", "harms_capture_and_follow_up"],
      ["allocation_blinding_and_deviations"], ["intervention"]));
    expect(limit.text).toBe(`AskRigor's method audit of "Scent study" (${PMCID}) in this research recorded limits in: ` +
      "what the comparison group got; how harms were captured and followed up. It could not establish from the paper: " +
      "allocation, blinding and departures from the plan. The paper does not describe the treatment given.");
    // Only the study's name is an inserted value; every other word is the rule's own.
    expect(limit.values).toEqual([NAME]);
    // The reader sees the limit in the panel: it states what the audit marked, with no guidance for the AI.
    expect(limit.text).not.toContain("Beside the result");
    expect(limit.text).not.toContain("give AskRigor");
    expect(auditLimitsLimit(NAME, marks([], ["registration_protocol_and_analysis_plan"])).text).toBe(
      `AskRigor's method audit of "Scent study" (${PMCID}) in this research could not establish from the paper: ` +
      "registration and analysis plan.");
    expect(auditLimitsLimit(NAME, marks([], [], ["intervention", "comparator"])).text).toBe(
      `AskRigor's method audit of "Scent study" (${PMCID}) in this research recorded that the paper does not describe ` +
      "the treatment given or the comparison given.");
  });

  it("lists uncovered areas by mark and gives both ways to account for them", () => {
    const note = auditLimitsOwedNote(NAME, PMCID, owedAuditAreas(SCENT));
    expect(note.text).toBe(`The answer cites "Scent study" (${PMCID}), whose method audit here recorded limits in: ` +
      "what the comparison group got (comparator_program_and_competence); and what it could not establish from the " +
      "paper: allocation, blinding and departures from the plan (allocation_blinding_and_deviations). " + guidance +
      " In later_inputs.audit_limits, use source PMC7000049 and the area name shown above. Give each marked area " +
      "either a quote copied from answer_draft or your reason.");
    expect(note.values).toEqual([NAME, PMCID]);
    expect(auditLimitsOwedNote(NAME, PMCID, owedAuditAreas(marks([], [], ["intervention"]))).text).toBe(
      `The answer cites "Scent study" (${PMCID}), whose method audit here recorded that the paper does not describe ` +
      "the treatment given (intervention_program_and_fidelity). " + guidance +
      " In later_inputs.audit_limits, use source PMC7000049 and the area name shown above. Give each marked area " +
      "either a quote copied from answer_draft or your reason.");
  });

  const source = (cited: boolean, given = SCENT) =>
    ({ id: PMCID, key: normalizeIdentifier(PMCID), name: NAME, marks: given, cited });
  const shown = (draft: string) => (quote: string) => draft.includes(quote);
  const NOTICED = "nobody checked whether people noticed the scent";
  const DRINK = "the other group got a different drink";

  it("gives a cited study the limit and one note, and only the limit once each owed area has shown words", () => {
    const missing = reviewAuditLimits([source(true)], [], shown(""), normalizeIdentifier);
    expect(missing.limits.map(({ text }) => text)).toEqual([auditLimitsLimit(NAME, SCENT).text]);
    expect(missing.notes.map(({ kind, note }) => [kind, note.text]))
      .toEqual([["answer_draft", auditLimitsOwedNote(NAME, PMCID, owedAuditAreas(SCENT)).text]]);
    const entries = [
      { source: PMCID, area: "allocation_blinding_and_deviations" as const, quote: NOTICED },
      { source: PMCID.toLowerCase(), area: "comparator_program_and_competence" as const, quote: DRINK },
    ];
    const repaired = reviewAuditLimits([source(true)], entries, shown(`${NOTICED}, and ${DRINK}.`), normalizeIdentifier);
    expect(repaired.limits).toHaveLength(1);
    expect(repaired.notes).toEqual([]);
  });

  it("explains which declarations fit when five cited studies have 65 marked areas", () => {
    const marked = marks([...STUDY_METHOD_AUDIT_DOMAINS], []);
    const sources = Array.from({ length: 5 }, (_, i) => {
      const id = `10.5555/invented.capacity.${i}`;
      return { id, key: id, name: rule`${id}`, cited: true, marks: marked };
    });
    const entries = sources.flatMap(({ id }) => marked.limited.map((area) => ({ source: id, area, quote: "Shown." })));
    expect(auditLimitsInputSchema.safeParse(entries).success).toBe(false);
    for (const given of [[], entries.slice(0, 60)]) {
      const review = reviewAuditLimits(sources, given, shown("Shown."), normalizeIdentifier);
      expect(review.limits).toHaveLength(5);
      expect(review.notes.length).toBeGreaterThan(0);
      const guidance = review.notes.map(({ note }) => note.text).join(" ");
      expect(guidance).toContain("up to 60 entries across the cited studies");
      expect(guidance).toContain("Areas without an entry stay in the note");
      expect(guidance).not.toContain("an entry for each:");
    }
  });

  it("gives an uncited study the limit only, and a study whose audit marked nothing neither", () => {
    expect(reviewAuditLimits([source(false)], [], shown(""), normalizeIdentifier).notes).toEqual([]);
    expect(reviewAuditLimits([source(false)], [], shown(""), normalizeIdentifier).limits).toHaveLength(1);
    for (const given of [marks([], []), undefined]) {
      expect(reviewAuditLimits([{ ...source(true), marks: given }], [], shown(""), normalizeIdentifier))
        .toEqual({ limits: [], notes: [], reasons: [] });
    }
  });

  it("asks to copy an owed area's words exactly, accepts an entry for an area not owed, and names an unknown source", () => {
    const entries = [
      { source: PMCID, area: "allocation_blinding_and_deviations" as const, quote: "nobody checked the scent" },
      { source: PMCID, area: "comparator_program_and_competence" as const, quote: DRINK },
      { source: PMCID, area: "harms_capture_and_follow_up" as const, quote: "words the answer never shows" },
      { source: "10.5555/not-a-key-source", area: "harms_capture_and_follow_up" as const, quote: DRINK },
    ];
    const review = reviewAuditLimits([source(true)], entries, shown(`${NOTICED}, and ${DRINK}.`), normalizeIdentifier);
    expect(review.notes.map(({ kind, note }) => [kind, note.text])).toEqual([
      ["declaration", "audit_limits names 10.5555/not-a-key-source, which key_sources does not list: give each key " +
        "source's id as key_sources gives it, or leave the entry out."],
      ["declaration", `audit_limits' entry for ${PMCID} on allocation_blinding_and_deviations quotes words the answer ` +
        "doesn't show, so it is set aside: copy them exactly from answer_draft, or leave the entry out."],
      ["answer_draft", auditLimitsOwedNote(NAME, PMCID,
        [{ area: "allocation_blinding_and_deviations", mark: "unclear" }]).text],
    ]);
  });

  it("gives a study listed twice in key_sources one limit and one note", () => {
    const review = reviewAuditLimits([source(true), source(true)], [], shown(""), normalizeIdentifier);
    expect(review.limits).toHaveLength(1);
    expect(review.notes).toHaveLength(1);
  });
});
