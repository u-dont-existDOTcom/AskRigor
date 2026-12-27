/** Arithmetic only. The caller verifies source positions, roles, population and method. */
export type StudyArithmeticKind =
  "rate" | "pooled_rate" | "interval" | "mean_difference" | "repeated_count" | "repeated_fraction" | "coverage";

type Bounds = [number, number];
interface Rate {
  calculated_percent: number;
  at_total: "fits" | "tie" | "mismatch";
  possible_total: Bounds | null;
  precision_note?: "within_one_last_digit";
}

export interface StudyArithmeticResult {
  outcome: "compatible" | "review" | "rounding_boundary" | "skip";
  detail: string;
  rates?: Rate[];
}

const skip = (detail: string): StudyArithmeticResult => ({ outcome: "skip", detail });
const review = (detail: string): StudyArithmeticResult => ({ outcome: "review", detail });
const compatible: StudyArithmeticResult = { outcome: "compatible", detail: "agrees_at_shown_precision" };
const absolute = (n: bigint) => (n < 0n ? -n : n);
const count = /^\d+$/u;
const decimal = /^[+-]?(?:\d+|\d*\.\d+)$/u;

function scaled(s: string) {
  return { integer: BigInt(s.replace(".", "")), digits: s.split(".")[1]?.length ?? 0 };
}

// For count c, scaled printed percentage p and decimal multiplier s, a whole
// denominator d is possible iff (2p-1)d <= 200sc <= (2p+1)d and c <= d <= cap.
// Keep both half-unit ties. Only the displayed quotient uses floating point.
function rate(c: bigint, cap: bigint, p: bigint, s: bigint): Rate {
  const twice = 200n * c * s;
  const gap = absolute(twice - 2n * p * cap);
  const lower = (twice + 2n * p) / (2n * p + 1n);
  const upper = p === 0n ? cap : twice / (2n * p - 1n);
  const lo = lower > c ? lower : c || 1n;
  const hi = upper < cap ? upper : cap;
  return {
    calculated_percent: (100 * Number(c)) / Number(cap),
    at_total: gap > cap ? "mismatch" : gap === cap ? "tie" : "fits",
    // Greater than the half-unit rounding tolerance but no greater than one
    // full unit of the last displayed digit. This may be truncation, not proof.
    ...(gap > cap && gap <= 2n * cap ? { precision_note: "within_one_last_digit" as const } : {}),
    possible_total: lo <= hi ? [Number(lo), Number(hi)] : null
  };
}

// The two disjoint groups must have denominators that add to the combined
// denominator. Every integer between the endpoint sums is attainable.
function jointBounds(all: Bounds, first: Bounds, second: Bounds): Bounds[] | null {
  const [lo, hi] = all,
    [a, b] = first,
    [c, d] = second;
  const combined: Bounds = [Math.max(lo, a + c), Math.min(hi, b + d)];
  if (combined[0] > combined[1]) return null;
  return [combined, [Math.max(a, lo - d), Math.min(b, hi - c)], [Math.max(c, lo - b), Math.min(d, hi - a)]];
}

function percentages(values: readonly string[], fixedDenominators = false): StudyArithmeticResult {
  const totals: bigint[] = [],
    counts: bigint[] = [],
    rates: Rate[] = [];
  for (let j = 0; j < values.length; j += 3) {
    const [n, printed, total] = values.slice(j, j + 3);
    if (!count.test(n) || !count.test(total) || !decimal.test(printed)) return skip("invalid_rate");
    const cap = BigInt(total),
      c = BigInt(n);
    if (!cap || cap > BigInt(Number.MAX_SAFE_INTEGER)) return skip("invalid_count_or_total");
    if (c > cap) return review("count_above_total");
    const { integer, digits } = scaled(printed);
    const scale = 10n ** BigInt(digits);
    if (integer < 0n || integer > 100n * scale) return review("percent_out_of_range");
    totals.push(cap);
    counts.push(c);
    rates.push(rate(c, cap, integer, scale));
  }
  if (rates.length === 3) {
    if (totals[0] !== totals[1] + totals[2]) return skip("incompatible_group_sizes");
    const sumMatches = counts[0] === counts[1] + counts[2];
    if (fixedDenominators) {
      // The explicit fractions fix all three denominators. A smaller response
      // base would be a different printed fraction, not another interpretation.
      const mismatch = rates.some((r) => r.at_total === "mismatch");
      rates.forEach((r, i) => {
        const d = Number(totals[i]);
        r.possible_total = sumMatches && !mismatch ? [d, d] : null;
      });
      if (!sumMatches || mismatch)
        return { ...review(sumMatches ? "rate_mismatch" : "pooled_count_mismatch"), rates };
    } else {
      const [all, a, b] = rates.map((r) => r.possible_total);
      const joint = sumMatches && all && a && b ? jointBounds(all, a, b) : null;
      rates.forEach((r, i) => {
        r.possible_total = joint?.[i] ?? null;
      });
      if (!joint) return { ...review(sumMatches ? "no_joint_base" : "pooled_count_mismatch"), rates };
    }
  }
  if (rates[0].possible_total === null) return { ...review("no_compatible_base"), rates };
  if (rates.some((r) => r.at_total === "mismatch")) return { ...review("possible_smaller_base"), rates };
  if (rates.some((r) => r.at_total === "tie")) return { outcome: "rounding_boundary", detail: "half_unit", rates };
  return { ...compatible, rates };
}

function compareCounts(first: bigint, second: bigint): StudyArithmeticResult {
  return first === second ? { ...compatible } : review("different_counts");
}

export function studyArithmetic(kind: StudyArithmeticKind, literals: readonly string[]): StudyArithmeticResult {
  const size = literals.length;
  if (size < 2 || size > 101 || literals.some((s) => !s.length || s.length > 32)) return skip("invalid_operands");
  if (kind === "rate" || kind === "pooled_rate") {
    if (kind === "pooled_rate" && size === 6) {
      const triples: string[] = [];
      for (let i = 0; i < size; i += 2) {
        if (!/^\d+\/\d+$/u.test(literals[i])) return skip("invalid_fractions");
        const [n, d] = literals[i].split("/");
        triples.push(n, literals[i + 1], d);
      }
      return percentages(triples, true);
    }
    return size === (kind === "rate" ? 3 : 9) ? percentages(literals) : skip("wrong_number_of_roles");
  }
  if (kind === "repeated_fraction") {
    if (size !== 2 || !literals.every((s) => /^\d+\/\d+$/u.test(s))) return skip("invalid_fractions");
    const [[a, n], [b, m]] = literals.map((s) => s.split("/").map(BigInt));
    if (!n || n !== m) return skip("unmatched_or_invalid_denominator");
    return a > n || b > m ? review("count_above_total") : compareCounts(a, b);
  }
  if (kind === "coverage" || kind === "repeated_count") {
    if (kind === "coverage" ? size < 3 : size !== 2) return skip("wrong_number_of_roles");
    if (!literals.every((s) => count.test(s))) return skip("whole_counts_only");
    const [total, ...parts] = literals.map(BigInt);
    if (kind === "repeated_count") return compareCounts(total, parts[0]);
    const sum = parts.reduce((a, b) => a + b, 0n);
    return total === sum ? { ...compatible } : review(total > sum ? "unaccounted_count" : "excess_count");
  }
  if (kind !== "interval" && kind !== "mean_difference") return skip("unknown_comparison");
  if (size !== 3 || !literals.every((s) => decimal.test(s))) return skip("invalid_operands");
  const numbers = literals.map(scaled);
  // Express each value in half-units of the finest printed precision.
  const precision = Math.max(...numbers.map((v) => v.digits));
  const widths = numbers.map((v) => 10n ** BigInt(precision - v.digits));
  const [a, b, c] = numbers.map((v, i) => 2n * v.integer * widths[i]);
  const [ha, hb, hc] = widths;
  if (kind === "mean_difference") {
    return absolute(a - b - c) > ha + hb + hc ? review("contrast_mismatch") : { ...compatible };
  }
  if (b > c) return review("reversed_limits");
  if (b <= a && a <= c) return { ...compatible };
  return review(a + ha < b - hb || a - ha > c + hc ? "outside_after_rounding" : "outside_at_shown_precision");
}
