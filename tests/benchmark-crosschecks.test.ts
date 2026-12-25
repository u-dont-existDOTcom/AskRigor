import { expect, it } from "vitest";
import { benchmarkComparisonSchema, benchmarkNotes } from "../apps/research-mcp/src/benchmark-comparison.js";

const row = (product: string, hits: number, rescored: number) => ({ product, hits, recount: hits, rescored });
type Row = ReturnType<typeof row> & { percent?: string };

function notes(total: number, first: Row, second: Row) {
  return benchmarkNotes({
    commercial_review_applicability: { status: "not_applicable", reason: "Public test classifiers." },
    community_evidence: "not_relevant",
    benchmark_comparison: [{ total, rows: [first, second], negative_controls: false, periods_matched: null }],
  }, []);
}

it("checks 10,000 printed percentages against integer division at zero to six decimal places", () => {
  // The oracle divides into whole units and a remainder. Even at six places, all integers stay below 10^13.
  // Odd hits over 2^(places + 3) put the final percentage exactly halfway between two printed units.
  let checked = 0;
  const ties = new Set<number>();
  for (let i = 0; i < 2_500; i++) {
    const places = i % 7;
    const scale = 10 ** places;
    const total = i % 5 === 0 ? 2 ** (places + 3) : 1 + (i * 7919) % 99_991;
    const hits = i % 5 === 0 ? 1 + 2 * (i % (total / 2))
      : i % 5 === 1 ? (i % 2 === 0 ? 0 : total) : (i * 3571) % (total + 1);
    const units = hits * 100 * scale;
    const remainder = units % total;
    const floor = (units - remainder) / total;
    if (remainder === total / 2) ties.add(places);
    const start = Math.max(0, Math.min(floor - 1, 100 * scale - 3));
    for (let candidate = start; candidate < start + 4; candidate++) {
      const valid = (candidate === floor && remainder <= total / 2) ||
        (candidate === floor + 1 && remainder >= total / 2);
      const percent = (candidate / scale).toFixed(places);
      const result = notes(total, { ...row("A", hits, hits), percent }, row("B", 0, 0));
      const rejected = result.some(({ text }) => text.includes("percentage inconsistent"));
      if (rejected === valid) throw new Error(`${hits}/${total} printed as ${percent}% should be ${valid ? "valid" : "invalid"}`);
      checked++;
    }
  }
  expect(checked).toBe(10_000);
  expect(ties.size).toBe(7);
  for (const percent of ["-0.000001", "100.000001"]) {
    expect(benchmarkComparisonSchema.safeParse([{ total: 1, negative_controls: false, periods_matched: null,
      rows: [{ ...row("A", 1, 1), percent }, row("B", 0, 0)] }]).success).toBe(false);
  }
});

it("checks all 10,000 pairs of raw orders for counts zero through nine, including ties", () => {
  // Only the observed ordering is checked. The counts alone do not establish a leader.
  const order = (a: number, b: number) => a === b ? "tie" : a > b ? "A" : "B";
  // Enumerate all feasible intersections; the largest disagreement is the largest
  // number of items caught by exactly one product, independent of the formula in the note.
  const maximum = (a: number, b: number) => {
    const possible = [];
    for (let both = 0; both <= Math.min(a, b); both++) {
      if (a + b - both <= 9) possible.push((a - both) + (b - both));
    }
    return Math.max(...possible);
  };
  let checked = 0;
  let changes = 0;
  for (let a = 0; a <= 9; a++) for (let b = 0; b <= 9; b++) {
    for (let c = 0; c <= 9; c++) for (let d = 0; d <= 9; d++) {
      const changed = order(a, b) !== order(c, d);
      const finding = notes(9, row("A", a, c), row("B", b, d)).find(({ text }) => /raw order/i.test(text));
      const reported = finding !== undefined;
      if (reported !== changed) throw new Error(`Raw counts ${a}, ${b} then ${c}, ${d} should give changed=${changed}`);
      checked++;
      if (reported) {
        expect(finding.text).toContain(`Maximum possible differing items on the 9-item set (original, alternative): rows 1 and 2, ${maximum(a, b)}, ${maximum(c, d)}.`);
        changes++;
      }
    }
  }
  expect(checked).toBe(10_000);
  expect(changes).toBe(10_000 - (45 ** 2 + 45 ** 2 + 10 ** 2));
});
