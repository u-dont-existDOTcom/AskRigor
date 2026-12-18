import { z } from "zod";
import { rule, type CheckRule } from "./check-rules.js";
import { withAsciiDigits } from "./unicode-numbers.js";
import type { FinalizeResearchInput } from "./research-finalization-gate.js";

// One entry per common test set and binary endpoint. The caller decides comparability.
// null means that a count could not be checked. Never treat it as a measured zero.
const count = z.number().int().nonnegative();
export const benchmarkComparisonSchema = z.array(z.object({
  total: count.positive(),
  negative_controls: z.boolean(),
  periods_matched: z.boolean().nullable(),
  rows: z.array(z.object({
    product: z.string().trim().min(1).max(200),
    hits: count,
    percent: z.string().max(10).regex(/^(?:100(?:\.0{1,6})?|(?:0|[1-9]\d?)(?:\.\d{1,6})?)$/u).optional(),
    recount: count.nullable(),
    rescored: count.nullable(),
  }).strict()).min(2).max(6),
}).strict()).min(1).max(6);

// Keep trailing zeros. Compare exactly to half the last printed unit, allowing either tie convention.
function rateMatches(hits: number, total: number, percent: string): boolean {
  const [whole, fraction = ""] = percent.split(".");
  const scale = 10n ** BigInt(fraction.length);
  const error = BigInt(hits) * 100n * scale - BigInt(whole + fraction) * BigInt(total);
  return 2n * (error < 0n ? -error : error) <= BigInt(total);
}

// Unlike broad ingredient names, a benchmark names exact products. Preserve punctuation
// (e.g. C and C++), including in non-English labels. Never infer identity from substrings.
const label = (s: string) => s.normalize("NFC").trim().toLowerCase();

type Input = Pick<FinalizeResearchInput, "benchmark_comparison" | "commercial_review_applicability" |
  "not_relevant_basis" | "community_evidence" | "answer_draft">;
type Search = NonNullable<FinalizeResearchInput["community_searches"]>[number];

export function benchmarkNotes(input: Input, mappedReviews: readonly Search[]): CheckRule[] {
  const sets = input.benchmark_comparison;
  const commercial = input.commercial_review_applicability;
  const products = commercial?.status === "required" ? commercial.products ?? [] : [];
  const notes: CheckRule[] = [];
  const reviewed = new Set(mappedReviews.flatMap((site) => (site.review_corpora ?? [])
    .filter((row) => row.item_identity !== undefined && row.item_identity.exact_product > 0 &&
      row.item_identity.exact_product + row.item_identity.variant_unresolved +
        row.item_identity.other_variant_excluded === row.reviews_read)
    .map((row) => label(row.product))));
  const labels = products.map(label);
  // Without the optional table, only flag an asymmetric exact match. A general product
  // class can legitimately be represented by several more specific formulations.
  const partial = labels.some((name) => reviewed.has(name)) && labels.some((name) => !reviewed.has(name));
  if (input.not_relevant_basis !== "emergency_before_triage" && (sets || partial)) {
    if (labels.length < 2 || input.community_evidence !== "researched") {
      notes.push(rule`For a practical commercial benchmark, declare both products in commercial_review_applicability and look for each one's independent buyer reviews within the requested scope.`);
    } else {
      const missing = labels.flatMap((name, i) => reviewed.has(name) ? [] : [i + 1]);
      if (missing.length) {
        notes.push(rule`No matching exact-product reviews were declared on a mapped site for product positions ${missing.join(", ")}. Check labels and coverage or explain any access or scope limit. One product's reviews cannot represent another.`);
      }
    }
  }
  if (!sets) return notes;
  // Match printed precision across scripts. Only presence is checked here. Which number
  // belongs to which product, and whether it is a rate, remain the caller's judgment.
  const printed = input.answer_draft === undefined ? undefined : new Set(
    withAsciiDigits(input.answer_draft.normalize("NFKC")).replace(/[,·٫]/gu, ".").match(/\d+(?:\.\d+)?/gu));
  for (const [i, set] of sets.entries()) {
    const { rows, total } = set;
    const names = rows.map((row) => label(row.product));
    const matched = new Set(names).size === names.length && names.every((name) => labels.includes(name));
    if (!matched) {
      notes.push(rule`Benchmark ${i + 1} needs distinct product labels matching commercial_review_applicability.products.`);
    }
    let consistent = matched;
    for (const [j, row] of rows.entries()) {
      if ([row.hits, row.recount, row.rescored].some((n) => n !== null && n > total)) {
        notes.push(rule`Benchmark ${i + 1}, row ${j + 1} has a count above the shared denominator. Check the sample.`);
        consistent = false;
      }
      if (row.recount !== null && row.recount !== row.hits) {
        notes.push(rule`Benchmark ${i + 1}, row ${j + 1} disagrees with the recount. Reconcile the original records before ranking.`);
        consistent = false;
      }
      if (row.percent !== undefined && !rateMatches(row.hits, total, row.percent)) {
        notes.push(rule`Benchmark ${i + 1}, row ${j + 1} has a percentage inconsistent with its counts at the precision shown.`);
        consistent = false;
      } else if (row.percent !== undefined && printed && !printed.has(row.percent)) {
        notes.push(rule`Benchmark ${i + 1}, row ${j + 1} declares a percentage missing at that precision in the draft. Copy the printed rate or omit percent if none is shown.`);
        consistent = false;
      }
    }
    if (rows.some((row) => row.recount === null)) {
      notes.push(rule`Benchmark ${i + 1} lacks a complete recount. Identify which totals rely on the publisher.`);
    }
    if (rows.some((row) => row.rescored === null)) {
      notes.push(rule`Benchmark ${i + 1} lacks a complete alternative scoring comparison. Explain what could be tested on identical inputs.`);
    }
    if (consistent && rows.some(({ hits, rescored }, j) => rescored !== null && rows.slice(j + 1).some((b) =>
      b.rescored !== null && Math.sign(hits - b.hits) !== Math.sign(rescored - b.rescored)))) {
      notes.push(rule`Benchmark ${i + 1} changes order or tie under the alternative scoring rule on the same inputs. Show both results and explain the scoring dependence.`);
    }
    if (!set.negative_controls) {
      notes.push(rule`Benchmark ${i + 1} has no negative controls. Its hit rate cannot establish false positives or overall accuracy.`);
    }
    if (set.periods_matched === false) {
      notes.push(rule`Benchmark ${i + 1} compares periods without a confirmed match. Check versions, cohorts, settings and repeated inputs before attributing the change.`);
    }
  }
  return notes;
}
