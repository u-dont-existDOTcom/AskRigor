/**
 * Exact arithmetic and interval methods for table facts (W48, build 1). Pure functions with no imports from the app:
 * the sources package cannot import from apps/research-mcp, so the Wilson and Newcombe lines are copied from
 * apps/research-mcp/src/difference-range.ts, and tests/table-facts-statistics.test.ts checks that both copies give
 * the same results.
 *
 * Every interval is two-sided 95% (z = 1.959963984540054). No pseudo-count is ever added. A value that is not a finite
 * number is returned typed ({ kind: "infinite", sign } or { kind: "undefined" }), never as NaN or Infinity.
 *
 * References (also in docs/table-facts.md):
 * - Wilson EB (1927). Probable inference, the law of succession, and statistical inference. JASA 22:209-212.
 * - Clopper CJ, Pearson ES (1934). The use of confidence or fiducial limits illustrated in the case of the binomial.
 *   Biometrika 26:404-413.
 * - Newcombe RG (1998). Interval estimation for the difference between independent proportions: comparison of eleven
 *   methods. Statistics in Medicine 17:873-890 (method 10, the hybrid score interval). PMID 9595617.
 * - Katz D, Baptista J, Azen SP, Pike MC (1978). Obtaining confidence intervals for the risk ratio in cohort studies.
 *   Biometrics 34:469-474.
 * - Koopman PAR (1984). Confidence intervals for the ratio of two binomial proportions. Biometrics 40:513-517 (as R's
 *   PropCIs::riskscoreci).
 * - Woolf B (1955). On estimating the relation between blood group and disease. Annals of Human Genetics 19:251-253.
 * - Cornfield J (1956). A statistical problem arising from retrospective studies. Proc. Third Berkeley Symposium 4:135-148
 *   (the exact conditional interval of R's fisher.test and SciPy's odds_ratio(kind="conditional")).
 * - Cochran WG (1954). Some methods for strengthening the common chi-squared tests. Biometrics 10:417-451; Armitage P
 *   (1955). Tests for linear trends in proportions and frequencies. Biometrics 11:375-386.
 * - Zou GY, Donner A (2008). Construction of confidence limits about effect measures: a general approach. Statistics in
 *   Medicine 27:1693-1702 (MOVER).
 * - Altman DG, Bland JM (2003). Interaction revisited: the difference between two estimates. BMJ 326:219.
 */

import { TableWork } from "./publisher-table-work.js";

/** The 97.5th percentile of the standard normal distribution. */
export const Z_95 = 1.959963984540054;
/** The 95th percentile of the chi-square distribution with one degree of freedom, z squared (3.841459...). */
export const CHI_SQUARE_95 = Z_95 * Z_95;
/**
 * The exact conditional trend test stops after this much work (docs/table-facts.md): one unit per dynamic-programming
 * step and per 64 bits of the integers it adds and multiplies (at most log2 C(N, X) bits), so a large table reaches the
 * limit in bounded time and memory instead of running on.
 */
export const EXACT_TREND_WORK_LIMIT = 2_000_000;
/** The exact conditional odds-ratio interval sums over at most this many values of the first cell. */
export const EXACT_ODDS_RATIO_SUPPORT_LIMIT = 1_000_000;

export type TypedValue = number | { kind: "infinite"; sign: 1 | -1 } | { kind: "undefined" };
export const POSITIVE_INFINITY: TypedValue = Object.freeze({ kind: "infinite", sign: 1 }) as TypedValue;
export const UNDEFINED_VALUE: TypedValue = Object.freeze({ kind: "undefined" }) as TypedValue;

export interface Interval { lower: TypedValue; upper: TypedValue }

/** The Wilson score interval of one group's rate, events of total, at 95% (copied from difference-range.ts). */
export function wilsonInterval(events: number, total: number, work = new TableWork()):
  { rate: number; lower: number; upper: number } {
  work.step();
  const z2 = Z_95 * Z_95;
  const centre = (events + z2 / 2) / (total + z2);
  const half = Z_95 * Math.sqrt(events * (total - events) / total + z2 / 4) / (total + z2);
  return { rate: events / total, lower: Math.max(0, centre - half), upper: Math.min(1, centre + half) };
}

/**
 * The exact Clopper-Pearson interval at the boundaries only, where its beta quantiles have closed forms: with no events
 * the upper limit is the 0.975 quantile of Beta(1, N), 1 - 0.025^(1/N); with every event the lower limit is the 0.025
 * quantile of Beta(N, 1), 0.025^(1/N).
 */
export function clopperPearsonBoundaryInterval(events: number, total: number, work = new TableWork()):
  { lower: number; upper: number } | undefined {
  work.step();
  if (events === 0) return { lower: 0, upper: 1 - Math.pow(0.025, 1 / total) };
  if (events === total) return { lower: Math.pow(0.025, 1 / total), upper: 1 };
  return undefined;
}

/**
 * The risk difference a/n1 - b/n0 with Newcombe's hybrid score interval (method 10), from each group's Wilson interval
 * (the arithmetic of difference-range.ts, without its `clear` field).
 */
export function newcombeDifference(a: number, n1: number, b: number, n0: number, work = new TableWork()):
  { difference: number; lower: number; upper: number } {
  work.step();
  const first = wilsonInterval(a, n1, work);
  const second = wilsonInterval(b, n0, work);
  const difference = first.rate - second.rate;
  const lower = difference - Math.sqrt((first.rate - first.lower) ** 2 + (second.upper - second.rate) ** 2);
  const upper = difference + Math.sqrt((first.upper - first.rate) ** 2 + (second.rate - second.lower) ** 2);
  return { difference, lower, upper };
}

/** Whether every one of the cells is at least 10, the threshold for the Katz and Woolf intervals. */
export function allCellsAtLeastTen(...cells: number[]): boolean;
export function allCellsAtLeastTen(work: TableWork, ...cells: number[]): boolean;
export function allCellsAtLeastTen(first?: number | TableWork, ...cells: number[]): boolean {
  const work = first instanceof TableWork ? first : new TableWork();
  work.step();
  return (typeof first !== "number" || first >= 10) && cells.every(work.visit((cell) => cell >= 10));
}

/** Katz's interval for the risk ratio (every cell at least 10), with its standard error on the log scale. */
export function katzRiskRatio(a: number, n1: number, b: number, n0: number, work = new TableWork()):
  { ratio: number; lower: number; upper: number; logRatio: number; standardError: number } {
  work.step();
  const ratio = (a / n1) / (b / n0);
  const logRatio = Math.log(ratio);
  const standardError = Math.sqrt(1 / a - 1 / n1 + 1 / b - 1 / n0);
  return { ratio, logRatio, standardError,
    lower: Math.exp(logRatio - Z_95 * standardError), upper: Math.exp(logRatio + Z_95 * standardError) };
}

/** Woolf's interval for the odds ratio (every cell at least 10), with its standard error on the log scale. */
export function woolfOddsRatio(a: number, n1: number, b: number, n0: number, work = new TableWork()):
  { ratio: number; lower: number; upper: number; logRatio: number; standardError: number } {
  work.step();
  const ratio = (a * (n0 - b)) / (b * (n1 - a));
  const logRatio = Math.log(ratio);
  const standardError = Math.sqrt(1 / a + 1 / (n1 - a) + 1 / b + 1 / (n0 - b));
  return { ratio, logRatio, standardError,
    lower: Math.exp(logRatio - Z_95 * standardError), upper: Math.exp(logRatio + Z_95 * standardError) };
}

/**
 * Pearson's chi-square over the four cells for the ratio theta, with the risks re-estimated by maximum likelihood under
 * p1 = theta * p0 (Koopman 1984). The restricted estimate of p0 is the smaller root of
 * theta*N*p^2 - (theta*(n1 + b) + a + n0)*p + (a + b) = 0.
 */
function koopmanChiSquare(theta: number, a: number, n1: number, b: number, n0: number, work: TableWork): number {
  work.step();
  const total = n1 + n0;
  const quadratic = theta * total;
  const linear = theta * (n1 + b) + a + n0;
  const constant = a + b;
  const discriminant = Math.max(0, linear * linear - 4 * quadratic * constant);
  const p0 = (2 * constant) / (linear + Math.sqrt(discriminant));
  const p1 = Math.min(theta * p0, 1 - Number.EPSILON / 2);
  const first = (a - n1 * p1) ** 2 / (n1 * p1 * (1 - p1));
  const second = (b - n0 * p0) ** 2 / (n0 * p0 * (1 - p0));
  return first + second;
}

/** Bisection on log theta for the place where a monotone function crosses zero, between two bracketing logs. */
function bisectLog(lowLog: number, highLog: number, positiveAtLow: boolean, value: (theta: number) => number,
  work: TableWork): number {
  let low = lowLog;
  let high = highLog;
  for (let step = 0; step < 400 && high - low > 1e-14 * Math.max(1, Math.abs(low)); step += 1) {
    work.step();
    const middle = (low + high) / 2;
    const positive = value(Math.exp(middle)) > 0;
    if (positive === positiveAtLow) low = middle; else high = middle;
  }
  return Math.exp((low + high) / 2);
}

/**
 * Koopman's score interval for the risk ratio (a/n1)/(b/n0): the ratios whose chi-square is at most 3.841459. With
 * a = 0 the lower limit is 0; with b = 0 the upper limit is infinite. Callers exclude no events in either group and a
 * group in which everyone has the event (boundary_counts).
 */
export function koopmanRiskRatioInterval(a: number, n1: number, b: number, n0: number, work = new TableWork()): Interval {
  work.step();
  const excess = (theta: number) => koopmanChiSquare(theta, a, n1, b, n0, work) - CHI_SQUARE_95;
  // A starting point for the bracket search only; no count is changed. The chi-square is zero at the estimate and
  // falls towards zero as theta goes to 0 (no events in group 1) or to infinity (none in group 0).
  const start = Math.log(((a === 0 ? 1 : a) / n1) / ((b === 0 ? 1 : b) / n0));
  const inside = (from: number, step: number): number => {
    let log = from;
    while (excess(Math.exp(log)) > 0 && Math.abs(log) < 700) {
      work.step();
      log += step;
    }
    return log;
  };
  const outside = (from: number, step: number): number => {
    let log = from;
    while (excess(Math.exp(log)) <= 0 && Math.abs(log) < 700) {
      work.step();
      log += step;
    }
    return log;
  };
  let lower: TypedValue = 0;
  if (a > 0) {
    const high = b === 0 ? inside(start, 1) : Math.log((a / n1) / (b / n0));
    lower = bisectLog(outside(high - 1, -1), high, true, excess, work);
  }
  let upper: TypedValue = POSITIVE_INFINITY;
  if (b > 0) {
    const low = a === 0 ? inside(start, -1) : Math.log((a / n1) / (b / n0));
    upper = bisectLog(low, outside(low + 1, 1), false, excess, work);
  }
  return { lower, upper };
}

/**
 * The exact conditional (Fisher) 95% interval for the odds ratio of the 2x2 table [[a, n1-a], [b, n0-b]]: with the
 * margins fixed, a follows Fisher's noncentral hypergeometric distribution; the lower limit is where P(A >= a) = 0.025
 * (0 when a is the smallest possible value) and the upper where P(A <= a) = 0.025 (infinite when a is the largest).
 * The weights C(n1, k) C(n0, X - k) are kept as logarithms relative to the first one, built by their ratios from one k to
 * the next, so no factorial table of the group sizes is needed. Past EXACT_ODDS_RATIO_SUPPORT_LIMIT values of k it
 * stops with computation_limit.
 */
export function exactConditionalOddsRatioInterval(a: number, n1: number, b: number, n0: number, work = new TableWork()):
  Interval | { limit: "computation_limit" } {
  work.step();
  const events = a + b;
  const low = Math.max(0, events - n0);
  const high = Math.min(n1, events);
  if (high - low + 1 > EXACT_ODDS_RATIO_SUPPORT_LIMIT) return { limit: "computation_limit" };
  const base: number[] = [0];
  for (let k = low; k < high; k += 1) {
    work.step();
    base.push(base[base.length - 1]! + Math.log(n1 - k) - Math.log(k + 1) + Math.log(events - k) - Math.log(n0 - events + k + 1));
  }
  // P(A >= a) (upperTail) or P(A <= a) at the odds ratio exp(logPsi).
  const tail = (logPsi: number, upperTail: boolean): number => {
    let maximum = -Infinity;
    for (let i = 0; i < base.length; i += 1) {
      work.step();
      maximum = Math.max(maximum, base[i]! + (low + i) * logPsi);
    }
    let total = 0;
    let selected = 0;
    for (let i = 0; i < base.length; i += 1) {
      work.step();
      const k = low + i;
      const scaled = Math.exp(base[i]! + k * logPsi - maximum);
      total += scaled;
      if (upperTail ? k >= a : k <= a) selected += scaled;
    }
    return selected / total;
  };
  const solve = (upperTail: boolean): number => {
    // P(A >= a) rises with the odds ratio; P(A <= a) falls.
    const excess = (theta: number) => tail(Math.log(theta), upperTail) - 0.025;
    let lowLog = -1;
    while ((excess(Math.exp(lowLog)) > 0) === upperTail && lowLog > -700) {
      work.step();
      lowLog -= 1;
    }
    let highLog = 1;
    while ((excess(Math.exp(highLog)) > 0) !== upperTail && highLog < 700) {
      work.step();
      highLog += 1;
    }
    return bisectLog(lowLog, highLog, !upperTail, excess, work);
  };
  return {
    lower: a === low ? 0 : solve(true),
    upper: a === high ? POSITIVE_INFINITY : solve(false),
  };
}

/** The upper tail Q(x) = P(Z > x) of the standard normal distribution, accurate in the far tail. */
export function normalUpperTail(x: number, work = new TableWork()): number {
  work.step();
  if (x < 0) return 1 - normalUpperTail(-x, work);
  const density = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  if (x < 3) {
    // Marsaglia (2004): Phi(x) = 1/2 + phi(x) * (x + x^3/3 + x^5/(3*5) + ...).
    let term = x;
    let sum = x;
    for (let n = 1; n < 500 && Math.abs(term) > 1e-17 * Math.abs(sum); n += 1) {
      work.step();
      term *= x * x / (2 * n + 1);
      sum += term;
    }
    return 0.5 - density * sum;
  }
  // Laplace's continued fraction for Mills' ratio: Q(x) = phi(x) / (x + 1/(x + 2/(x + 3/(x + ...)))).
  let fraction = x;
  for (let n = 4_000; n >= 1; n -= 1) {
    work.step();
    fraction = x + n / fraction;
  }
  return density / fraction;
}

/** Two-sided p from a z statistic, 2 * Q(|z|). */
export function twoSidedP(z: number, work = new TableWork()): number {
  work.step();
  return Math.min(1, 2 * normalUpperTail(Math.abs(z), work));
}

/**
 * The Cochran-Armitage trend statistic for counts x_i out of n_i at scores s_i:
 * Z = sum x_i (s_i - mean s) / sqrt(pbar (1 - pbar) sum n_i (s_i - mean s)^2), with the n-weighted mean score.
 */
export function cochranArmitage(counts: readonly number[], sizes: readonly number[], scores: readonly number[],
  work = new TableWork()):
  { z: number; p: number } | { undefined: "boundary_counts" | "undefined_ratio" } {
  work.step();
  const total = sizes.reduce(work.visit((sum, value) => sum + value), 0);
  const events = counts.reduce(work.visit((sum, value) => sum + value), 0);
  if (events === 0 || events === total) return { undefined: "boundary_counts" };
  const meanScore = sizes.reduce(work.visit((sum, n, index) => sum + n * scores[index]!), 0) / total;
  const spread = sizes.reduce(work.visit((sum, n, index) => sum + n * (scores[index]! - meanScore) ** 2), 0);
  if (!(spread > 0)) return { undefined: "undefined_ratio" };
  const rate = events / total;
  const numerator = counts.reduce(work.visit((sum, x, index) => sum + x * (scores[index]! - meanScore)), 0);
  const z = numerator / Math.sqrt(rate * (1 - rate) * spread);
  return { z, p: twoSidedP(z, work) };
}

/** Whether every expected count n_i * pbar and n_i * (1 - pbar) is at least 5, compared exactly (big integers). */
export function trendExpectedCountsAtLeastFive(counts: readonly number[], sizes: readonly number[],
  work = new TableWork()): boolean {
  work.step();
  const total = BigInt(sizes.reduce(work.visit((sum, value) => sum + value), 0));
  const events = BigInt(counts.reduce(work.visit((sum, value) => sum + value), 0));
  return sizes.every(work.visit((size) => {
    const n = BigInt(size);
    return n * events >= 5n * total && n * (total - events) >= 5n * total;
  }));
}

/** A ratio of two non-negative big integers as the nearest double. */
export function bigRatio(numerator: bigint, denominator: bigint, work = new TableWork()): number {
  work.step();
  if (denominator === 0n) return Number.NaN;
  const shift = Math.max(0, Math.max(numerator.toString(2).length, denominator.toString(2).length) - 1_000);
  const scale = BigInt(shift);
  return Number(numerator >> scale) / Number(denominator >> scale);
}

/**
 * The exact conditional trend test: with the group sizes and the total number of events X fixed, each allocation y has
 * probability prod C(n_i, y_i) / C(N, X); p is the probability of allocations whose |sum y_i s_i - mean s * X| is at
 * least the observed value, ties included. Integer scores are compared exactly: N * sum y_i s_i - X * sum n_i s_i.
 * Stops with computation_limit after EXACT_TREND_WORK_LIMIT steps; never falls back to the approximate test.
 */
export function exactConditionalTrend(counts: readonly number[], sizes: readonly number[],
  integerScores: readonly bigint[], workLimit = EXACT_TREND_WORK_LIMIT, work = new TableWork()):
  { p: number; probability: { numerator: string; denominator: string } } | { limit: "computation_limit" } |
  { undefined: "boundary_counts" | "undefined_ratio" } {
  work.step();
  const total = sizes.reduce(work.visit((sum, value) => sum + value), 0);
  const events = counts.reduce(work.visit((sum, value) => sum + value), 0);
  if (events === 0 || events === total) return { undefined: "boundary_counts" };
  if (integerScores.every(work.visit((score) => score === integerScores[0]))) return { undefined: "undefined_ratio" };
  const bigTotal = BigInt(total);
  const bigEvents = BigInt(events);
  const weightedScores = sizes.reduce<bigint>(work.visit((sum, n, index) => sum + BigInt(n) * integerScores[index]!), 0n);
  const statistic = (sum: bigint) => {
    const value = bigTotal * sum - bigEvents * weightedScores;
    return value < 0n ? -value : value;
  };
  const observed = statistic(counts.reduce<bigint>(work.visit((sum, x, index) => sum + BigInt(x) * integerScores[index]!), 0n));
  let remainingCapacity = total;
  let states = new Map<string, { count: number; sum: bigint; weight: bigint }>([["0|0", { count: 0, sum: 0n, weight: 1n }]]);
  // Every weight is at most C(N, X) <= (e N / K)^K with K = min(X, N - X): a step on integers of that many bits costs
  // one unit per 64 of them.
  const smaller = Math.min(events, total - events);
  const log2Choose = Math.min(total, smaller * Math.log2(Math.E * total / smaller));
  const stepCost = 1 + Math.ceil(log2Choose / 64);
  let trendWork = 0;
  for (const [index, n] of sizes.entries()) {
    work.step();
    remainingCapacity -= n;
    // For event-heavy groups some intermediate C(n,k) exceed C(N,X). Cover the largest coefficient actually built.
    const peak = Math.min(Math.floor(n / 2), events);
    const groupBits = peak === 0 ? 0 : Math.min(n, peak * Math.log2(Math.E * n / peak));
    const groupCost = Math.max(stepCost, 1 + Math.ceil(groupBits / 64));
    // No group takes more than X events: its binomials are needed up to min(n, X) only.
    const choose: bigint[] = [1n];
    for (let k = 1; k <= Math.min(n, events); k += 1) {
      trendWork += stepCost;
      if (trendWork > workLimit) return { limit: "computation_limit" };
      work.step(groupCost);
      choose.push(choose[k - 1]! * BigInt(n - k + 1) / BigInt(k));
    }
    const next = new Map<string, { count: number; sum: bigint; weight: bigint }>();
    for (const state of states.values()) {
      work.step();
      for (let y = 0; y <= n && state.count + y <= events; y += 1) {
        trendWork += stepCost;
        if (trendWork > workLimit) return { limit: "computation_limit" };
        work.step(groupCost);
        const count = state.count + y;
        if (events - count > remainingCapacity) continue;
        const sum = state.sum + BigInt(y) * integerScores[index]!;
        const key = `${count}|${sum}`;
        const existing = next.get(key);
        const weight = state.weight * choose[y]!;
        if (existing === undefined) next.set(key, { count, sum, weight });
        else existing.weight += weight;
      }
    }
    states = next;
  }
  let selected = 0n;
  for (const state of states.values()) {
    work.step(stepCost);
    if (state.count === events && statistic(state.sum) >= observed) selected += state.weight;
  }
  let denominator = 1n;
  // C(N,X) = C(N,N-X). Building the shorter product keeps its intermediate values within the same bit bound.
  for (let k = 1; k <= smaller; k += 1) {
    work.step(stepCost);
    denominator = denominator * BigInt(total - smaller + k) / BigInt(k);
  }
  work.step(3 * stepCost); // The binary scaling and the two decimal strings below.
  return { p: bigRatio(selected, denominator, work),
    probability: { numerator: selected.toString(), denominator: denominator.toString() } };
}

/**
 * Up, down and equal steps between neighbouring fractions x_i/n_i in score order, compared by integer
 * cross-multiplication; equal steps are dropped before switches between up and down are counted.
 */
export function directionChanges(counts: readonly number[], sizes: readonly number[], work = new TableWork()):
  { up: number; down: number; equal: number; changes: number } {
  work.step();
  let up = 0;
  let down = 0;
  let equal = 0;
  const steps: Array<1 | -1> = [];
  for (let index = 1; index < counts.length; index += 1) {
    work.step();
    const later = BigInt(counts[index]!) * BigInt(sizes[index - 1]!);
    const earlier = BigInt(counts[index - 1]!) * BigInt(sizes[index]!);
    if (later > earlier) { up += 1; steps.push(1); } else if (later < earlier) { down += 1; steps.push(-1); } else equal += 1;
  }
  let changes = 0;
  for (let index = 1; index < steps.length; index += 1) {
    work.step();
    if (steps[index] !== steps[index - 1]) changes += 1;
  }
  return { up, down, equal, changes };
}

/** The MOVER interval (Zou and Donner 2008) for the difference of two estimates with their own intervals. */
export function moverDifference(
  first: { estimate: number; lower: number; upper: number },
  second: { estimate: number; lower: number; upper: number },
  work = new TableWork(),
): { difference: number; lower: number; upper: number } {
  work.step();
  const difference = first.estimate - second.estimate;
  return {
    difference,
    lower: difference - Math.sqrt((first.estimate - first.lower) ** 2 + (second.upper - second.estimate) ** 2),
    upper: difference + Math.sqrt((first.upper - first.estimate) ** 2 + (second.estimate - second.lower) ** 2),
  };
}

/** The difference of two log estimates with its standard error, 95% interval and two-sided p (Altman and Bland 2003). */
export function logScaleDifference(
  first: { logRatio: number; standardError: number },
  second: { logRatio: number; standardError: number },
  work = new TableWork(),
): { difference: number; standardError: number; lower: number; upper: number; p: number;
  ratio: number; ratioLower: number; ratioUpper: number } {
  work.step();
  const difference = first.logRatio - second.logRatio;
  const standardError = Math.sqrt(first.standardError ** 2 + second.standardError ** 2);
  const lower = difference - Z_95 * standardError;
  const upper = difference + Z_95 * standardError;
  return { difference, standardError, lower, upper, p: twoSidedP(difference / standardError, work),
    ratio: Math.exp(difference), ratioLower: Math.exp(lower), ratioUpper: Math.exp(upper) };
}
