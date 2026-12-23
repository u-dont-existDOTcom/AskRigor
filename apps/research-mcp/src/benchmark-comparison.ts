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
  negatives: count.positive().optional(),
  periods_matched: z.boolean().nullable(),
  rows: z.array(z.object({
    product: z.string().trim().min(1).max(200),
    tested: z.string().trim().min(1).max(200).optional(),
    hits: count,
    percent: z.string().max(10).regex(/^(?:100(?:\.0{1,6})?|(?:0|[1-9]\d?)(?:\.\d{1,6})?)$/u).optional(),
    recount: count.nullable(),
    rescored: count.nullable(),
    false_positives: count.nullable().optional(),
    rescored_false_positives: count.nullable().optional(),
  }).strict()).min(2).max(6),
}).strict()).min(1).max(6);

// Keep trailing zeros. Compare exactly to half the last printed unit, allowing either tie convention.
function rateMatches(hits: number, total: number, percent: string): boolean {
  const [whole, fraction = ""] = percent.split(".");
  const scale = 10n ** BigInt(fraction.length);
  const error = BigInt(hits) * 100n * scale - BigInt(whole + fraction) * BigInt(total);
  return 2n * (error < 0n ? -error : error) <= BigInt(total);
}

// normalizeProductName groups product families for product_corpora. Its punctuation
// removal would silently count C reviews for C++. Here exact declared labels matter
// for review coverage only. Tested configurations never need a separate buyer page.
const label = (s: string) => s.normalize("NFC").trim().toLowerCase();

type Input = Pick<FinalizeResearchInput, "benchmark_comparison" | "commercial_review_applicability" |
  "not_relevant_basis" | "community_evidence" | "answer_draft">;
type Search = NonNullable<FinalizeResearchInput["community_searches"]>[number];

type Comparison = NonNullable<Input["benchmark_comparison"]>[number];

// Arithmetic is independent of buyer evidence. A family can have many tested versions or periods.
function reviewNotes(input: Input, mappedReviews: readonly Search[]): CheckRule[] {
  const commercial = input.commercial_review_applicability;
  if (commercial?.status !== "required" || input.not_relevant_basis === "emergency_before_triage") return [];
  const labels = (commercial.products ?? []).map(label);
  const notes: CheckRule[] = [];
  for (const [i, set] of (input.benchmark_comparison ?? []).entries()) {
    if (set.rows.some((row) => !labels.includes(label(row.product)))) {
      notes.push(rule`Benchmark ${i + 1} has a product label missing from commercial_review_applicability.products. Check which reviews apply. Record the tested version, settings or period in tested.`);
    }
  }
  if (!labels.length) return notes;
  const reviewed = new Set(mappedReviews.flatMap((site) => (site.review_corpora ?? [])
    .filter((row) => row.item_identity !== undefined && row.item_identity.exact_product > 0 &&
      row.item_identity.exact_product + row.item_identity.variant_unresolved +
        row.item_identity.other_variant_excluded === row.reviews_read)
    .map((row) => label(row.product))));
  // Without a table, only an asymmetric exact match warrants this coverage reminder.
  const missing = labels.flatMap((name, i) => reviewed.has(name) ? [] : [i + 1]);
  if (missing.length && (input.benchmark_comparison || missing.length < labels.length)) {
    notes.push(rule`No matching exact-product reviews were declared on a mapped site for product positions ${missing.join(", ")}. Check labels and coverage or explain any access or scope limit. One product's reviews cannot represent another.`);
  }
  return notes;
}

// Half up for a suggested correction. rateMatches above also accepts ties rounded down.
function rateText(hits: number, total: number, places: number): string {
  const den = BigInt(total);
  const n = (BigInt(hits) * 100n * 10n ** BigInt(places) + den / 2n) / den;
  const digits = String(n).padStart(places + 1, "0");
  return places ? digits.slice(0, -places) + "." + digits.slice(-places) : digits;
}

function rowNotes(set: Comparison, index: number, printed: ReadonlySet<string> | undefined): CheckRule[] {
  const notes: CheckRule[] = [];
  const { rows, total } = set;
  for (const [j, row] of rows.entries()) {
    const where = rule`Benchmark ${index}, row ${j + 1}`;
    const { hits, recount, rescored, percent } = row;
    if ([hits, recount, rescored].some((n) => n !== null && n > total)) {
      notes.push(rule`${where} has a count above the shared denominator. Check the sample.`);
    }
    if (recount !== null && recount !== hits) {
      notes.push(rule`${where} disagrees with the recount (${hits} reported, ${recount} recounted). Reconcile the records before ranking.`);
    }
    if (percent === undefined || hits > total) continue;
    if (!rateMatches(hits, total, percent)) {
      const corrected = rateText(hits, total, percent.split(".")[1]?.length ?? 0);
      notes.push(rule`${where} has a percentage inconsistent with its counts. If these counts and total are right, ${hits} of ${total} gives ${corrected}% at that precision; otherwise correct the table. Check the draft and source.`);
    } else if (printed && !printed.has(percent)) {
      notes.push(rule`${where} has a percentage missing at that precision. If these counts and total are right, ${hits} of ${total} gives ${percent}%; otherwise correct the table. The draft shows no ${percent} at that precision. Correct any wrong rate. Omit percent only if the draft gives no rate for this product.`);
    }
  }
  return notes;
}

// Marginal catches bound the number of differing items, not the uncertainty itself.
// Use integer arithmetic even when the two valid counts sum beyond Number.MAX_SAFE_INTEGER.
function maxDisagreements(a: number, b: number, total: number): bigint {
  const catches = BigInt(a) + BigInt(b);
  const misses = 2n * BigInt(total) - catches;
  return catches < misses ? catches : misses;
}

// Differences are first row minus second. Recount discrepancies affect only the
// disputed rows. Marginal counts cannot supply exact paired uncertainty.
function orderNotes(set: Comparison, index: number): CheckRule[] {
  const changes: string[] = [];
  const bounds: string[] = [];
  const { rows, total } = set;
  for (const [j, a] of rows.entries()) {
    const first = a.recount ?? a.hits;
    if (first > total || a.rescored === null || a.rescored > total) continue;
    for (let k = j + 1; k < rows.length; k++) {
      const b = rows[k]!;
      const second = b.recount ?? b.hits;
      if (second > total || b.rescored === null || b.rescored > total) continue;
      if (label(a.product) === label(b.product)) continue;
      const before = first - second;
      const after = a.rescored - b.rescored;
      if (Math.sign(before) === Math.sign(after)) continue;
      const basis = first !== a.hits || second !== b.hits ? " using the recount" : "";
      changes.push(`rows ${j + 1} minus ${k + 1}${basis}, ${before} to ${after}`);
      bounds.push(`rows ${j + 1} and ${k + 1}, ${maxDisagreements(first, second, total)}, ${maxDisagreements(a.rescored, b.rescored, total)}`);
    }
  }
  if (!changes.length) return [];
  return [rule`Benchmark ${index} raw order or tie changes under rescoring (${changes.join("; ")} catches on ${total} items). Maximum possible differing items on the ${total}-item set (original, alternative): ${bounds.join("; ")}. The observed order depends on the scoring rule. A tie does not establish a strict lead. Give paired uncertainty for each difference using item disagreements when available. Without item-level results, bound paired sampling uncertainty by the maximum possible disagreements the counts allow; shared-source dependence may widen it. A lead that clears a tie at the bound stands against paired sampling uncertainty; failure at the bound alone does not make it unresolved, so judge and state how plausible that much disagreement is. Unreported uncertainty is a limit to state, not by itself a reason to withhold a lead. If uncertainty spans a tie, or, when missing, a plausible error could close the gap, leave the order unresolved. Report all rules tried and justify the alternative regardless of who benefits. Equal cutoffs can differ in calibration. Give false positives under each rule if tested. Catch rate alone cannot establish accuracy.`];
}

function controlNotes(set: Comparison, index: number): CheckRule[] {
  const { negatives, rows } = set;
  const counts = rows.flatMap((row) => [row.false_positives, row.rescored_false_positives]);
  if (!set.negative_controls) {
    return [negatives !== undefined || counts.some((n) => n != null)
      ? rule`Benchmark ${index} reports negative data despite declaring no negative controls. Reconcile the declaration.`
      : rule`Benchmark ${index} has no negative controls. Its hit rate cannot establish false positives or overall accuracy.`];
  }
  if (negatives !== undefined && counts.some((n) => n != null && n > negatives)) {
    return [rule`Benchmark ${index} has false positives above the negative sample size. Check both scoring rules.`];
  }
  if (negatives === undefined || counts.some((n) => n == null)) {
    return [rule`Benchmark ${index} tested negatives. Give false positives and denominators under each rule or explain the gap. A catch-rate lead cannot establish an accuracy lead.`];
  }
  const comparisons = rows.map((row, j) => `row ${j + 1}, ${row.false_positives} to ${row.rescored_false_positives}`);
  return [rule`Benchmark ${index} false positives on ${negatives} negatives, original to alternative (${comparisons.join("; ")}). Weigh the cost of each error alongside catch rates.`];
}

export function benchmarkNotes(input: Input, mappedReviews: readonly Search[]): CheckRule[] {
  const notes = reviewNotes(input, mappedReviews);
  if (!input.benchmark_comparison) return notes;
  // Check presence only. Assigning a printed figure to a particular row still needs a reader.
  const printed = input.answer_draft === undefined ? undefined : new Set(
    withAsciiDigits(input.answer_draft.normalize("NFKC")).replace(/[,·٫]/gu, ".").match(/\d+(?:\.\d+)?/gu));
  for (const [i, set] of input.benchmark_comparison.entries()) {
    const { rows } = set;
    const identities = rows.map((row) => JSON.stringify([label(row.product), label(row.tested ?? "")]));
    if (new Set(identities).size !== rows.length) {
      notes.push(rule`Benchmark ${i + 1} repeats a product and tested identity. Specify the distinct versions, settings or periods in tested.`);
    }
    notes.push(...rowNotes(set, i + 1, printed), ...orderNotes(set, i + 1), ...controlNotes(set, i + 1));
    if (rows.some((row) => row.recount === null)) {
      notes.push(rule`Benchmark ${i + 1} lacks a complete recount. Identify which totals rely on the publisher.`);
    }
    if (rows.some((row) => row.rescored === null)) {
      notes.push(rule`Benchmark ${i + 1} lacks a complete alternative scoring comparison. Explain what could be tested on identical inputs.`);
    }
    if (set.periods_matched === false) {
      notes.push(rule`Benchmark ${i + 1} compares periods without a confirmed match. Check versions, cohorts, settings and repeated inputs before attributing the change.`);
    }
  }
  return notes;
}
