import { z } from "zod";

import { STUDY_METHOD_AUDIT_DOMAINS } from "./actions/study-method-audit.js";
import { joinRules, rule, type CheckRule } from "./check-rules.js";
import { verifyResearchReceipt, type ResearchReceiptClaims } from "./research-receipts.js";

/**
 * W49 (bug reports 103, 119 and 134, 10 Dec 2026): the marks a study's method audit already records, carried to the
 * final check. The audit marks each of its 13 areas adequate, limitation_identified, unclear or not_applicable, and the
 * signed study_audit receipt carried none of it, so answers let a study's label stand in for what its methods show. The
 * receipt now signs which areas the audit marked limitation_identified (`lim`) or unclear (`unc`), and which program the
 * paper does not describe (`pnd`); the final check turns them into a limit for each key source and, for a key source the
 * answer cites, notes for areas without a shown quote or an explanation. No rule text: what an audit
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
/** Which of an audit's marks put an area on the answer's list. */
export type AuditMark = keyof AuditLimitMarks;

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

/**
 * The areas an answer citing the study owes words on, each once, by its first mark: those marked limitation_identified,
 * then unclear, then the area of a program the paper does not describe.
 */
export function owedAuditAreas(marks: AuditLimitMarks): Array<{ area: AuditArea; mark: AuditMark }> {
  const owed: Array<{ area: AuditArea; mark: AuditMark }> = [];
  const add = (area: AuditArea, mark: AuditMark) => {
    if (!owed.some((entry) => entry.area === area)) owed.push({ area, mark });
  };
  for (const area of marks.limited) add(area, "limited");
  for (const area of marks.unclear) add(area, "unclear");
  for (const which of marks.undescribed) add(PROGRAM_AREA[which], "undescribed");
  return owed;
}

const labelled = (area: AuditArea) => `${AUDIT_AREA_LABEL[area]} (${area})`;
const programs = (which: readonly AuditProgram[]) => which.map((program) => PROGRAM_WORDS[program]).join(" or ");

const AUDIT_LIMITS_IN_ANSWER = "Beside the result, explain in your own words the marked areas that most affect it. " +
  "Give more detail when the study is central to the answer.";
export const AUDIT_LIMITS_GUIDANCE = AUDIT_LIMITS_IN_ANSWER + " For every other marked area, give AskRigor a few " +
  "words in the answer's language explaining why it does not affect that result.";

/**
 * The sentence a study audit's result gives, once in its text and once as structuredContent.audit_limits_guidance (for
 * an app that hands its model only that), from the receipt it just signed: what it marked, and how the answer says it.
 * Nothing for another kind of receipt, one without marks, or one from before this build. On Gemini, whose
 * catalog has no final check, it stops at the answer's words, as readingResultNote does. What to do past
 * AUDIT_LIMITS_LIMITS.entries marked areas is said only by the final check's note, when it happens (the review of #672,
 * 12 Dec 2026: every marked audit's result carried it, though it applies only past 60 marked areas across the cited
 * studies, so at least five of them).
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
  if (!finalCheck) return parts.join(" ") + " Where the answer uses this study's result, say each beside that result, " +
    "in the answer's language and your own words, or say why it does not bear on that result.";
  return parts.join(" ") + " " + AUDIT_LIMITS_GUIDANCE + " Give finalize_research one later_inputs.audit_limits entry " +
    "per marked area. Use the study's id from key_sources and the audit's area name. Give either {source, area, quote} " +
    "with words copied from answer_draft or {source, area, reason} with your explanation.";
}

/** Labels in a limit, separated so a label's own commas stay readable. Fixed words, kept literal in the rule. */
const labelList = (areas: readonly AuditArea[]): CheckRule =>
  joinRules(...areas.flatMap((area, index) => index === 0 ? [AUDIT_AREA_LABEL[area]] : ["; ", AUDIT_AREA_LABEL[area]]));

/**
 * The limit for a key source whose audit marked anything, naming the study as other key-source limits do. Empty parts
 * are left out; the first part given names the audit.
 */
export function auditLimitsLimit(name: CheckRule, marks: AuditLimitMarks): CheckRule {
  const audit = rule`AskRigor's method audit of ${name} in this research`;
  const parts: CheckRule[] = [];
  if (marks.limited.length > 0) parts.push(joinRules(audit, " recorded limits in: ", labelList(marks.limited), "."));
  if (marks.unclear.length > 0) {
    parts.push(joinRules(parts.length === 0 ? joinRules(audit, " could not") : "It could not",
      " establish from the paper: ", labelList(marks.unclear), "."));
  }
  if (marks.undescribed.length > 0) {
    parts.push(joinRules(parts.length === 0 ? joinRules(audit, " recorded that the paper") : "The paper",
      " does not describe ", programs(marks.undescribed), "."));
  }
  return joinRules(...parts.flatMap((part, index) => index === 0 ? [part] : [" ", part]));
}

/** The note listing a cited key source's owed areas without a shown quote or a reason, grouped by mark. */
export function auditLimitsOwedNote(
  name: CheckRule, id: string, missing: ReadonlyArray<{ area: AuditArea; mark: AuditMark }>, overCapacity = false
): CheckRule {
  const of = (mark: AuditMark) => missing.filter((entry) => entry.mark === mark).map(({ area }) => area);
  const listed = (areas: readonly AuditArea[]) => areas.map(labelled).join(", ");
  const groups: string[] = [];
  if (of("limited").length > 0) groups.push(`limits in: ${listed(of("limited"))}`);
  if (of("unclear").length > 0) groups.push(`what it could not establish from the paper: ${listed(of("unclear"))}`);
  const undescribed = of("undescribed");
  if (undescribed.length > 0) {
    groups.push(`that the paper does not describe ${undescribed.map((area) =>
      `${PROGRAM_WORDS[area === PROGRAM_AREA.intervention ? "intervention" : "comparator"]} (${area})`).join(" or ")}`);
  }
  const recorded = groups.map((group, index) => index > 0 && index === groups.length - 1 ? `and ${group}` : group)
    .join("; ");
  return joinRules(rule`The answer cites ${name}, whose method audit here recorded `, recorded, ". ", AUDIT_LIMITS_GUIDANCE,
    rule` In later_inputs.audit_limits, use source ${id} and the area name shown above. `,
    overCapacity
      ? `Give up to ${AUDIT_LIMITS_LIMITS.entries} entries across the cited studies. Use a quote copied from answer_draft or your reason. ` +
        "Areas without an entry stay in the note. The panel can show only the reasons you send."
      : "Give each marked area either a quote copied from answer_draft or your reason.");
}

export const AUDIT_LIMITS_LIMITS = { entries: 60, sourceCharacters: 300, quoteCharacters: 1_000, reasonCharacters: 160 } as const;

const auditAreaFields = {
  source: z.string().trim().min(1).max(AUDIT_LIMITS_LIMITS.sourceCharacters)
    .describe("The key source's id, as key_sources gives it."),
  area: z.enum(STUDY_METHOD_AUDIT_DOMAINS)
    .describe("The audit's area name, as the audit's result names it.")
};
// Check the choice before validating either value. The final check salvages usable fields, so a bad quote
// beside a usable reason (or vice versa) must still count as giving both.
export const auditLimitEntrySchema = z.strictObject({
  ...auditAreaFields, quote: z.unknown().optional(), reason: z.unknown().optional()
}).refine((entry) => Object.hasOwn(entry, "quote") !== Object.hasOwn(entry, "reason") &&
  (entry.quote !== undefined || entry.reason !== undefined), {
  error: "give either a quote or a reason"
}).pipe(z.strictObject({
  ...auditAreaFields,
  quote: z.string().trim().min(1).max(AUDIT_LIMITS_LIMITS.quoteCharacters)
    .describe("Copy the answer's words about this area from answer_draft.").optional(),
  reason: z.string().trim().min(1).refine((reason) => [...reason].length <= AUDIT_LIMITS_LIMITS.reasonCharacters,
    { error: `use at most ${AUDIT_LIMITS_LIMITS.reasonCharacters} characters for the reason` })
    .describe("In the answer's language, say in a few words why this area does not affect the result.").optional()
}));
export type AuditLimitEntry = z.output<typeof auditLimitEntrySchema>;
export const auditLimitsInputSchema = z.array(auditLimitEntrySchema).max(AUDIT_LIMITS_LIMITS.entries);

/**
 * Each study's marks, indexed by the paper its receipt identifiers resolve to. The final check resolves aliases
 * before indexing and supplies receiptOrder, the signed issue order independent of argument order. A receipt from
 * before this build decodes to nothing and is left out; a later audit that marked nothing still replaces an earlier one
 * that marked something. On equal orders the one passed later counts, as for the figures check.
 */
export class AuditLimitsByStudy {
  private readonly studies = new Map<string, { marks: AuditLimitMarks; order: number }>();

  constructor(private readonly paperKey: (identifier: string) => string) {}

  add(claims: Readonly<Record<string, string | readonly string[]>>, order: number): void {
    const marks = decodeAuditLimits(claims);
    if (marks === undefined) return;
    for (const key of ["id", "doi", "pmid", "pmcid"]) {
      const value = claims[key];
      if (typeof value !== "string" || value.length === 0) continue;
      const id = this.paperKey(value);
      const earlier = this.studies.get(id);
      if (earlier === undefined || earlier.order <= order) this.studies.set(id, { marks, order });
    }
  }

  get(id: string): AuditLimitMarks | undefined {
    return this.studies.get(this.paperKey(id))?.marks;
  }
}

/** Reasons kept in the result for the panel. Each source and area uses its display name. */
export const auditLimitReasonsSchema = z.array(z.strictObject({
  source: z.string(),
  areas: z.array(z.strictObject({ area: z.string(), reason: z.string() }))
}));

export interface AuditLimitsKeySource {
  /** The id as key_sources gives it. */
  readonly id: string;
  /** Its normalized id. */
  readonly key: string;
  /** How a limit names it. */
  readonly name: CheckRule;
  /** The latest marks from audits of this paper across receipt-linked identifiers. */
  readonly marks: AuditLimitMarks | undefined;
  /** Whether the draft cites it. */
  readonly cited: boolean;
}

/**
 * What the final check finds, all notes and limits: a limit for each key source whose audit marked anything; for a
 * cited one, a note listing areas with neither a shown quote nor a reason, and one for each owed area's
 * entry whose quote the draft doesn't show; and a declaration note for an entry naming no key source. An entry for an
 * area not owed is accepted with no note. Quotes are matched exactly, as the check's other declared quotes are, with no
 * tie to the paragraph citing the study (the final check dropped that for reading words on 5 Nov 2026); which words say
 * which area stays the model's declaration.
 */
export function reviewAuditLimits(
  keySources: readonly AuditLimitsKeySource[],
  entries: readonly AuditLimitEntry[],
  shown: (quote: string) => boolean,
  normalize: (identifier: string) => string
) {
  const reasons: z.output<typeof auditLimitReasonsSchema> = [];
  const limits: CheckRule[] = [];
  const notes: Array<{ kind: "answer_draft" | "declaration"; note: CheckRule }> = [];
  const keys = new Set(keySources.map(({ key }) => key));
  const given = new Map<string, AuditLimitEntry[]>();
  for (const entry of entries) {
    const key = normalize(entry.source);
    if (!keys.has(key)) {
      notes.push({ kind: "declaration", note: rule`audit_limits names ${entry.source}, which key_sources does not list: give each key source's id as key_sources gives it, or leave the entry out.` });
    } else {
      given.set(key, [...given.get(key) ?? [], entry]);
    }
  }
  const owedByKey = new Map<string, ReturnType<typeof owedAuditAreas>>();
  for (const source of keySources) {
    if (source.cited && hasAuditLimits(source.marks) && !owedByKey.has(source.key)) {
      owedByKey.set(source.key, owedAuditAreas(source.marks));
    }
  }
  const overCapacity = [...owedByKey.values()].reduce((sum, areas) => sum + areas.length, 0) > AUDIT_LIMITS_LIMITS.entries;
  const done = new Set<string>();
  for (const source of keySources) {
    if (done.has(source.key) || !hasAuditLimits(source.marks)) continue;
    done.add(source.key);
    limits.push(auditLimitsLimit(source.name, source.marks));
    const citedAreas = owedByKey.get(source.key);
    const setAside: Array<{ area: string; reason: string }> = [];
    const missing: Array<{ area: AuditArea; mark: AuditMark }> = [];
    for (const owed of citedAreas ?? owedAuditAreas(source.marks)) {
      let hasQuote = false;
      const explanations = new Set<string>();
      for (const entry of given.get(source.key) ?? []) {
        if (entry.area !== owed.area) continue;
        if (entry.reason !== undefined) explanations.add(entry.reason);
        else if (entry.quote !== undefined && shown(entry.quote)) hasQuote = true;
        else if (citedAreas !== undefined) {
          notes.push({ kind: "declaration", note: rule`audit_limits' entry for ${source.id} on ${entry.area} quotes words the answer doesn't show, so it is set aside: copy them exactly from answer_draft, or leave the entry out.` });
        }
      }
      if (hasQuote) continue;
      for (const reason of explanations) setAside.push({ area: AUDIT_AREA_LABEL[owed.area], reason });
      if (citedAreas !== undefined && explanations.size === 0) missing.push(owed);
    }
    if (setAside.length > 0) reasons.push({ source: source.name.text, areas: setAside });
    if (missing.length > 0) notes.push({ kind: "answer_draft", note: auditLimitsOwedNote(source.name, source.id, missing, overCapacity) });
  }
  return { limits, notes, reasons };
}
