import { createHash } from "node:crypto";
import { z } from "zod";
import type { AuditableDocumentBlock, AuditableDocumentIndex } from "./auditable-document-index.js";
import type { TableFactsTable } from "./publisher-table-facts.js";
import { studyArithmetic, type StudyArithmeticResult } from "./study-check-math.js";
import { verifyStudyLiteral } from "./study-check-literal.js";

// Runtime-only on a handle. Neither a copy of source text nor executable input
// from a paper is accepted. The reader declares what each location means.
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const pointer = {
  printed: z.string().min(1).max(32),
  start: z.number().int().nonnegative().optional(),
  occurrence: z.number().int().positive().optional(),
  sentence_stop_verified: z.enum(["before", "after"]).optional()
};
const reference = z.union([
  z.object({ block_id: z.string().min(1).max(64), ...pointer }).strict(),
  z.object({ table_id: z.string().min(1).max(64), cell: z.number().int().nonnegative(), ...pointer }).strict()
]);
const kind = z.enum([
  "rate",
  "pooled_rate",
  "fraction_rate",
  "partition_rate",
  "repeated_count",
  "repeated_fraction",
  "interval",
  "mean_difference",
  "coverage"
]);
const comparison = z
  .object({
    kind,
    refs: z.array(reference).min(2).max(12),
    same_basis_verified: z.boolean(),
    method_verified: z.boolean(),
    partition_verified: z.boolean().optional(),
    decimal_point_verified: z.boolean().optional(),
    decimal_comma_verified: z.boolean().optional()
  })
  .strict();

export const studyCheckInput = z
  .object({
    source_content_sha256: hash,
    checks: z.array(comparison).min(1).max(4)
  })
  .strict();

export const STUDY_CHECK_GUIDANCE =
  "Save your first reading. For a material claim, check the same group, outcome and time across sections. " +
  "After all text pages, you can call continue_open_full_text with the same handle and later_inputs.study_checks " +
  "set to {source_content_sha256,checks:[{kind," +
  "same_basis_verified:true,method_verified:true,refs}]}. Confirm roles, columns, units and notes first. " +
  "Use 1–4 checks with 2–12 refs each. Each ref needs printed (exact string without %), block_id or both table_id " +
  "and cell, plus occurrence (1-based exact substring, including overlaps) or start (UTF-16 from 0 in the whole block or cell) " +
  "if repeated. Both must identify the same location if supplied. A dot and space between counts can be a split decimal; only after checking the actual sentence stop set that count ref's sentence_stop_verified to before or after. " +
  "Kinds in input order include fraction_rate (n/d, percent), rate (count, percent, group size), " +
  "pooled_rate (three count/percent/size triples or three complete fraction/percent pairs, overall then two arms), partition_rate (count, percent, counts for all other " +
  "categories), repeated_count or repeated_fraction (two values), " +
  "interval (estimate, lower, upper, including dashed limits), mean_difference (first, second, raw difference; select means, not ± spreads), coverage (total, parts). " +
  "Use only unweighted rates and customary two-sided intervals. Confirm disjoint, exhaustive groups with partition_verified:true for pooled_rate, partition_rate and coverage. " +
  "Confirm at most one decimal convention (decimal_point_verified or decimal_comma_verified:true, never both). Ambiguous comma-thousands forms (1,234), grouped spaces and numbers touching letters (45例) skip. Check any relevant Metascience Observatory lead " +
  "separately against the original source. A within_one_last_digit note may indicate truncation but still needs review. Explain consequential differences without inferring misconduct.";

const rate = z
  .object({
    calculated_percent: z.number(),
    at_total: z.enum(["fits", "tie", "mismatch"]),
    possible_total: z.tuple([z.number(), z.number()]).nullable(),
    precision_note: z.literal("within_one_last_digit").optional()
  })
  .strict();
const result = z
  .object({
    kind,
    outcome: z.enum(["compatible", "review", "rounding_boundary", "skip"]),
    detail: z.string(),
    evidence: z.array(reference).optional(),
    rates: z.array(rate).optional()
  })
  .strict();
export const studyCheckOutput = z
  .object({
    source_content_sha256: hash,
    basis: z.string(),
    results: z.array(result)
  })
  .strict();
type Check = z.output<typeof comparison>;
type Ref = z.output<typeof reference>;
type Result = z.output<typeof result>;
type Index = {
  source: Pick<AuditableDocumentIndex["source"], "content_sha256">;
  blocks: Pick<AuditableDocumentBlock, "block_id" | "text" | "text_sha256">[];
};
type Tables = { tables: Pick<TableFactsTable, "table_id" | "cells" | "decimal_mark" | "anchor_block_id">[] };

function sameLocation(first: Ref, second: Ref): boolean {
  return "block_id" in first
    ? "block_id" in second && first.block_id === second.block_id
    : "cell" in second && first.table_id === second.table_id && first.cell === second.cell;
}

type Located = { ref: Ref; source: string; start: number };

function exactPair(left: Located, right: Located, gap: RegExp): boolean {
  const end = left.start + left.ref.printed.length;
  return sameLocation(left.ref, right.ref) && left.start >= 0 && right.start >= end &&
    left.source.startsWith(left.ref.printed, left.start) && right.source.startsWith(right.ref.printed, right.start) &&
    gap.test(left.source.slice(end, right.start));
}

function role(check: Check, i: number): Parameters<typeof verifyStudyLiteral>[3] {
  switch (check.kind) {
    case "pooled_rate":
      if (check.refs.length === 6) return i % 2 === 0 ? "fraction" : "percent";
      // fall through: three separate count, percent, group-size triples
    case "rate":
      return i % 3 === 1 ? "percent" : "count";
    case "fraction_rate":
      return i === 0 ? "fraction" : "percent";
    case "partition_rate":
      return i === 1 ? "percent" : "count";
    case "repeated_fraction":
      return check.refs.length === 3 && i < 2 ? "count" : "fraction";
    case "interval":
    case "mean_difference":
      return "number";
    default:
      return "count";
  }
}

function calculate(check: Check, values: string[]): StudyArithmeticResult {
  if (check.kind === "fraction_rate" || check.kind === "partition_rate") {
    const fraction = check.kind === "fraction_rate";
    if (fraction ? values.length !== 2 : values.length < 3) return { outcome: "skip", detail: "wrong_number_of_roles" };
    const [n, d] = fraction
      ? values[0].split("/")
      : [
          values[0],
          values
            .slice(2)
            .reduce((sum, part) => sum + BigInt(part), BigInt(values[0]))
            .toString()
        ];
    const r = studyArithmetic("rate", [n, values[1], d]);
    // A printed fraction or an exhaustive partition fixes the denominator.
    const row = r.rates?.[0];
    if (row) {
      const mismatch = row.at_total === "mismatch";
      row.possible_total = mismatch ? null : [Number(d), Number(d)];
      if (mismatch) r.detail = "rate_mismatch";
    }
    return r;
  }
  if (check.kind === "repeated_fraction" && values.length === 3)
    return studyArithmetic("repeated_fraction", [values[0] + "/" + values[1], values[2]]);
  return studyArithmetic(check.kind, values);
}

export function requestStudyChecks(index: Index, tables: Tables | undefined, input: z.output<typeof studyCheckInput>) {
  const digest = index.source.content_sha256;
  const needed = new Set(input.checks.flatMap((c) => c.refs.flatMap((r) => ("block_id" in r ? [r.block_id] : []))));
  const blocks = new Map<string, string | undefined>();
  if (needed.size && digest === input.source_content_sha256) {
    for (const b of index.blocks) {
      if (!needed.has(b.block_id)) continue;
      blocks.set(
        b.block_id,
        !blocks.has(b.block_id) && createHash("sha256").update(b.text).digest("hex") === b.text_sha256
          ? b.text
          : undefined
      );
    }
  }

  function material(ref: Ref) {
    if ("block_id" in ref) return blocks.get(ref.block_id);
    const candidates = tables?.tables.filter((t) => t.table_id === ref.table_id);
    if (candidates?.length !== 1) return undefined;
    const mark = candidates[0].decimal_mark;
    const printedMark = ref.printed.includes(".") ? "." : ref.printed.includes(",") ? "," : undefined;
    if (printedMark !== undefined && (mark?.kind === "conflicting" || (mark?.kind === "decided" && mark.mark !== printedMark)))
      return { detail: "ambiguous_numeric_form" };
    const cell = candidates[0].cells[ref.cell];
    if (
      !cell ||
      cell.index !== ref.cell ||
      cell.unreadable_number ||
      cell.footnotes?.length ||
      (cell.number_text !== undefined && cell.number_text !== cell.text)
    )
      return undefined;
    return cell.text;
  }

  function compare(c: Check): Result {
    const skip = (detail: string): Result => ({ kind: c.kind, outcome: "skip", detail });
    if (digest !== input.source_content_sha256) return skip("source_changed");
    if (!c.same_basis_verified || !c.method_verified) return skip("unconfirmed_basis_or_method");
    if (c.decimal_point_verified && c.decimal_comma_verified) return skip("conflicting_decimal_conventions");
    if ((c.kind === "pooled_rate" || c.kind === "partition_rate" || c.kind === "coverage") && !c.partition_verified)
      return skip("partition_not_established");
    // The table index and its flattened text can represent the very same observation.
    const ids = new Set(c.refs.flatMap((r) => ("block_id" in r ? [r.block_id] : [])));
    if (
      ids.size &&
      tables?.tables.some(
        (t) =>
          t.anchor_block_id &&
          ids.has(t.anchor_block_id) &&
          c.refs.some((r) => "table_id" in r && r.table_id === t.table_id)
      )
    )
      return skip("overlapping_locations");
    const evidence: Ref[] = [];
    const values: string[] = [];
    const locations = c.refs.map((ref): Located | { detail: string } => {
      const source = material(ref);
      if (source === undefined) return { detail: "missing_or_ambiguous_source" };
      if (typeof source !== "string") return source;
      if (ref.occurrence !== undefined) {
        // Count every exact substring, not approximate matches or only the
        // ones that look like whole numeric tokens. Verify the selected token
        // and both boundaries afterward, as for a supplied offset.
        let found = source.indexOf(ref.printed);
        for (let n = 1; found >= 0 && n < ref.occurrence; n++)
          found = source.indexOf(ref.printed, found + 1);
        if (found < 0) return { detail: "literal_not_at_position" };
        if (ref.start !== undefined && found !== ref.start) return { detail: "conflicting_numeric_location" };
        return { ref, source, start: found };
      }
      const start = ref.start ?? source.indexOf(ref.printed);
      if (ref.start === undefined && start >= 0 && source.indexOf(ref.printed, start + 1) !== -1)
        return { detail: "supply_start_or_occurrence_for_repeated_literal" };
      return { ref, source, start };
    });
    // Only the two explicitly selected limits may share a dash. The estimate,
    // both outer boundaries and all other comparisons still use the normal checks.
    // A separated dash touching the following number can be its leading sign;
    // do not consume it as the separator. A compact range, or a dash with
    // whitespace after it, already has a separate delimiter.
    const dashed = c.kind === "interval" && locations.length === 3 &&
      !("detail" in locations[1]) && !("detail" in locations[2]) &&
      exactPair(locations[1], locations[2], /^(?:[-–]\s*|\s+[-–]\s+)$/u);
    // A declared coverage total followed by a colon, whitespace and its first
    // selected part with following prose is a list introduction, not a generic ratio rule.
    const colon = c.kind === "coverage" && locations.length >= 3 &&
      !("detail" in locations[0]) && !("detail" in locations[1]) &&
      exactPair(locations[0], locations[1], /^:\s+$/u) &&
      /^\s+\p{L}/u.test(locations[1].source.slice(locations[1].start + locations[1].ref.printed.length));
    for (const [i, location] of locations.entries()) {
      if ("detail" in location) return skip(location.detail);
      const { ref, source, start } = location;
      const value = verifyStudyLiteral(source, start, ref.printed, role(c, i), c.decimal_point_verified,
        { left: (dashed && i === 2) || (colon && i === 1), right: (dashed && i === 1) || (colon && i === 0), meanSpread: c.kind === "mean_difference" && i < 2,
          decimalCommaVerified: c.decimal_comma_verified, sentenceStopVerified: ref.sentence_stop_verified });
      if ("detail" in value) {
        // Exact substring occurrence numbers include partial numeric tokens.
        // Preserve the address and refuse its boundary; never silently advance
        // to the next occurrence that would happen to parse.
        return skip(ref.occurrence !== undefined && value.detail === "ambiguous_numeric_neighbour"
          ? "ambiguous_numeric_occurrence_boundary" : value.detail);
      }
      const overlaps = evidence.some((other) => {
        return sameLocation(ref, other) && start < other.start! + other.printed.length && other.start! < start + ref.printed.length;
      });
      if (overlaps) return skip("overlapping_locations");
      evidence.push({ ...ref, start });
      values.push(value.value);
    }
    const checked = calculate(c, values);
    return checked.outcome === "skip" ? skip(checked.detail) : { kind: c.kind, ...checked, evidence };
  }

  return {
    source_content_sha256: digest,
    basis:
      "Arithmetic on the locations you selected. A possible smaller total is a hypothesis. A skip leaves the comparison open.",
    results: input.checks.map(compare)
  };
}
