import { z } from "zod";

import { STUDY_METHOD_AUDIT_DOMAINS } from "./actions/study-method-audit.js";
import { verifyResearchReceipt, type ResearchReceiptClaims } from "./research-receipts.js";

/**
 * W49 (bug reports 103, 119 and 134, 10 Dec 2026): the marks a study's method audit already records, carried to the
 * final check. The audit marks each of its 13 areas adequate, limitation_identified, unclear or not_applicable, and the
 * signed study_audit receipt carried none of it, so answers let a study's label stand in for what its methods show. The
 * receipt now signs which areas the audit marked limitation_identified (`lim`) or unclear (`unc`), and which program the
 * paper does not describe (`pnd`); the final check turns them into a limit for each key source and, for a key source the
 * answer cites, notes asking the answer to say each beside the result that rests on it. No rule text: what an audit
 * should conclude about any area stays the model's; these sentences only name the audit's own areas. Nothing here holds
 * an answer back.
 */

export type AuditArea = typeof STUDY_METHOD_AUDIT_DOMAINS[number];
/** The audit's two programs. (A list, not a union of literals, so the check report's vocabulary stays as it was.) */
export type AuditProgram = typeof PROGRAMS[number];

/**
 * Each area's code in a receipt: short, unique, lowercase. Receipts live 24 hours, so a code is never reused for another
 * area.
 */
export const AUDIT_AREA_CODE: Readonly<Record<AuditArea, string>> = Object.freeze({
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
  replication_contradiction_and_evidence_ancestry: "rep"
});

/** Each area in plain English, as the panel shows it. Fixed words. */
export const AUDIT_AREA_LABEL: Readonly<Record<AuditArea, string>> = Object.freeze({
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
  replication_contradiction_and_evidence_ancestry: "replication and contradicting evidence"
});

/**
 * The audit's own value for a program known only by a generic name: the validator requires a program so named to list
 * its exact components or this literal (study-method-audit.ts). The only literal this module reads.
 */
export const PROGRAM_NOT_DESCRIBED = "program not described";

const PROGRAMS = ["intervention", "comparator"] as const;
/** The area under which a program the paper does not describe is owed. */
export const PROGRAM_AREA: Readonly<Record<AuditProgram, AuditArea>> = Object.freeze({
  intervention: "intervention_program_and_fidelity",
  comparator: "comparator_program_and_competence"
});
const PROGRAM_WORDS: Readonly<Record<AuditProgram, string>> = Object.freeze({
  intervention: "the treatment given",
  comparator: "the comparison given"
});

/** What one study's audit marked, each list in the areas' fixed order. */
export interface AuditLimitMarks {
  readonly limited: readonly AuditArea[];
  readonly unclear: readonly AuditArea[];
  readonly undescribed: readonly AuditProgram[];
}

/** The parts of an audit receipt (the validator's audit_receipt) the marks are read from. */
export interface AuditLimitSource {
  readonly domain_findings?: ReadonlyArray<{ readonly domain?: unknown; readonly status?: unknown }> | undefined;
  readonly intervention_program?: { readonly components?: readonly unknown[] | undefined } | undefined;
  readonly comparator_program?: { readonly components?: readonly unknown[] | undefined } | undefined;
}

/** The marks of the audit receipt the validator returns, or none without one. */
export function auditLimitMarks(audit: AuditLimitSource | undefined): AuditLimitMarks | undefined {
  if (audit === undefined) return undefined;
  const status = new Map<unknown, unknown>((audit.domain_findings ?? []).map(({ domain, status }) => [domain, status]));
  const marked = (mark: string) => STUDY_METHOD_AUDIT_DOMAINS.filter((area) => status.get(area) === mark);
  const program = (which: AuditProgram) =>
    audit[which === "intervention" ? "intervention_program" : "comparator_program"]?.components ?? [];
  return {
    limited: marked("limitation_identified"),
    unclear: marked("unclear"),
    undescribed: PROGRAMS.filter((which) => program(which).includes(PROGRAM_NOT_DESCRIBED))
  };
}

/** Whether an audit marked anything this module carries. */
export function hasAuditLimits(marks: AuditLimitMarks | undefined): marks is AuditLimitMarks {
  return marks !== undefined && (marks.limited.length + marks.unclear.length + marks.undescribed.length) > 0;
}

/**
 * The receipt's claims: `lim` and `unc` as lists of codes, always present (an empty list is "+"), and `pnd` as `int`
 * and/or `cmp`, only when not empty. At most about 70 characters in all.
 */
export function auditLimitClaims(marks: AuditLimitMarks | undefined): ResearchReceiptClaims {
  if (marks === undefined) return {};
  return {
    lim: marks.limited.map((area) => AUDIT_AREA_CODE[area]),
    unc: marks.unclear.map((area) => AUDIT_AREA_CODE[area]),
    ...(marks.undescribed.length === 0 ? {} : {
      pnd: marks.undescribed.map((which) => AUDIT_AREA_CODE[PROGRAM_AREA[which]])
    })
  };
}

/**
 * A verified receipt's marks: none for a receipt without `lim`, which is one from before this build and changes nothing.
 * Unknown codes are ignored.
 */
export function decodeAuditLimits(
  claims: Readonly<Record<string, string | readonly string[] | undefined>>
): AuditLimitMarks | undefined {
  if (claims.lim === undefined) return undefined;
  const codes = (value: string | readonly string[] | undefined): Set<string> =>
    new Set(value === undefined ? [] : typeof value === "string" ? [value] : value);
  const areas = (value: string | readonly string[] | undefined): AuditArea[] => {
    const given = codes(value);
    return STUDY_METHOD_AUDIT_DOMAINS.filter((area) => given.has(AUDIT_AREA_CODE[area]));
  };
  const programs = codes(claims.pnd);
  return {
    limited: areas(claims.lim),
    unclear: areas(claims.unc),
    undescribed: PROGRAMS.filter((which) => programs.has(AUDIT_AREA_CODE[PROGRAM_AREA[which]]))
  };
}

const labelled = (area: AuditArea) => `${AUDIT_AREA_LABEL[area]} (${area})`;
const programs = (which: readonly AuditProgram[]) => which.map((program) => PROGRAM_WORDS[program]).join(" or ");

/**
 * The sentence a study audit's result adds, once, from the receipt it just signed: what it marked, and how the answer
 * says it. Nothing for another kind of receipt, one without marks, or one from before this build. On Gemini, whose
 * catalog has no final check, it stops at the answer's words, as readingResultNote does.
 */
export function auditLimitsResultNote(receipt: string | undefined, secret: string | undefined, finalCheck = true): string {
  const verified = receipt === undefined || secret === undefined ? undefined : verifyResearchReceipt(receipt, { secret });
  if (verified?.ok !== true || verified.kind !== "study_audit") return "";
  const marks = decodeAuditLimits(verified.claims);
  if (!hasAuditLimits(marks)) return "";
  const parts: string[] = [];
  if (marks.limited.length > 0) parts.push(`This audit marked limits in: ${marks.limited.map(labelled).join(", ")}.`);
  if (marks.unclear.length > 0) {
    parts.push(`${parts.length === 0 ? "This audit" : "It"} could not establish from the paper: ` +
      `${marks.unclear.map(labelled).join(", ")}.`);
  }
  if (marks.undescribed.length > 0) parts.push(`The paper does not describe ${programs(marks.undescribed)}.`);
  const say = "Where the answer uses this study's result, say each beside that result, in the answer's language and " +
    "your own words, or say why it does not bear on that result";
  return `${parts.join(" ")} ${say}${!finalCheck ? "." : ", and give finalize_research an entry for each in " +
    "later_inputs.audit_limits as {source, area, quote}: source this study's id as key_sources gives it, area the " +
    "audit's area name, and quote those words as answer_draft has them."}`;
}

export const AUDIT_LIMITS_LIMITS = { entries: 60, sourceCharacters: 300, quoteCharacters: 1_000 } as const;

export const auditLimitEntrySchema = z.object({
  source: z.string().trim().min(1).max(AUDIT_LIMITS_LIMITS.sourceCharacters)
    .describe("The key source's id, as key_sources gives it."),
  area: z.enum(STUDY_METHOD_AUDIT_DOMAINS)
    .describe("The audit's area name, as the audit's result names it."),
  quote: z.string().trim().min(1).max(AUDIT_LIMITS_LIMITS.quoteCharacters)
    .describe("The answer's own words on that area of that study, beside the result that rests on it, in the " +
      "answer's language, copied from answer_draft.")
}).strict();
export type AuditLimitEntry = z.output<typeof auditLimitEntrySchema>;
export const auditLimitsInputSchema = z.array(auditLimitEntrySchema).max(AUDIT_LIMITS_LIMITS.entries);

/**
 * Each study's marks, from its latest-issued audit, by each identifier its receipt signs, normalized as the final check
 * normalizes them (receiptOrder: its signed issue order, whatever order the receipts are passed in). A receipt from
 * before this build decodes to nothing and is left out; a later audit that marked nothing still replaces an earlier one
 * that marked something. On equal orders the one passed later counts, as for the figures check.
 */
export class AuditLimitsByStudy {
  private readonly studies = new Map<string, { marks: AuditLimitMarks; order: number }>();

  constructor(private readonly normalize: (identifier: string) => string) {}

  add(claims: Readonly<Record<string, string | readonly string[]>>, order: number): void {
    const marks = decodeAuditLimits(claims);
    if (marks === undefined) return;
    for (const key of ["id", "doi", "pmid", "pmcid"]) {
      const value = claims[key];
      if (typeof value !== "string" || value.length === 0) continue;
      const id = this.normalize(value);
      const earlier = this.studies.get(id);
      if (earlier === undefined || earlier.order <= order) this.studies.set(id, { marks, order });
    }
  }

  get(id: string): AuditLimitMarks | undefined {
    return this.studies.get(id)?.marks;
  }
}
