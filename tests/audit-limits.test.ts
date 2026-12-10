import { describe, expect, it } from "vitest";

import { STUDY_METHOD_AUDIT_DOMAINS, validateStudyMethodAudit } from "../apps/research-mcp/src/index.js";
import {
  AUDIT_AREA_CODE, AUDIT_AREA_LABEL, PROGRAM_NOT_DESCRIBED, auditLimitClaims, auditLimitMarks, decodeAuditLimits,
  hasAuditLimits, type AuditArea
} from "../apps/research-mcp/src/audit-limits.js";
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
