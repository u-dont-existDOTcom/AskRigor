/**
 * W48: the table-facts arithmetic against AskRigor's own earlier copies of the same arithmetic, its limits and its typed
 * values. Expected effect values are in table-facts.test.ts (computed outside this code).
 */
import { describe, expect, it } from "vitest";

import { differenceRange } from "../apps/research-mcp/src/difference-range.js";
import { withAsciiDigits as appDigits } from "../apps/research-mcp/src/unicode-numbers.js";
import { decideDecimalMark, numberTokens, readToken, withAsciiDigits } from "../packages/sources/src/publisher-table-numbers.js";
import {
  EXACT_TREND_WORK_LIMIT,
  exactConditionalOddsRatioInterval,
  exactConditionalTrend,
  newcombeDifference
} from "../packages/sources/src/publisher-table-statistics.js";
import { TableWork, TableWorkLimit } from "../packages/sources/src/publisher-table-work.js";
import { seeded } from "./helpers/table-facts-fixtures.js";

describe("the table-facts arithmetic", () => {
  it("gives Newcombe's range exactly as difference-range.ts does (owner answer 225a)", () => {
    const random = seeded(225);
    for (let round = 0; round < 500; round += 1) {
      const n1 = 1 + Math.floor(random() * 400);
      const n0 = 1 + Math.floor(random() * 400);
      const a = Math.floor(random() * (n1 + 1));
      const b = Math.floor(random() * (n0 + 1));
      const ours = newcombeDifference(a, n1, b, n0, new TableWork());
      const theirs = differenceRange({ option_events: a, option_total: n1, comparator_events: b, comparator_total: n0 });
      expect([ours.difference, ours.lower, ours.upper]).toEqual([theirs.difference, theirs.lower, theirs.upper]);
    }
  });

  it("reads digits of every script as unicode-numbers.ts does", () => {
    const starts = [0x30, 0x660, 0x6f0, 0x7c0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xe50, 0xed0,
      0xf20, 0x1040, 0x17e0, 0x1810, 0xff10];
    for (const start of starts) {
      const text = Array.from({ length: 10 }, (_, digit) => String.fromCodePoint(start + digit)).join("");
      expect(withAsciiDigits(text)).toBe(appDigits(text));
    }
  });

  it("charges repeated odds-ratio tails to the paper's work allowance", () => {
    const calculate = (work: TableWork) => exactConditionalOddsRatioInterval(3, 17, 7, 23, work);
    expect(calculate(new TableWork())).toMatchObject({ lower: expect.any(Number), upper: expect.any(Number) });
    // Enough for all eleven support points and the first tail evaluation, but not the repeated root search.
    expect(() => calculate(new TableWork(42))).toThrow(TableWorkLimit);
  });

  it("charges the exact trend allocations to the paper even below the statistic's own limit", () => {
    const calculate = (work: TableWork) => exactConditionalTrend([2, 3, 1], [7, 9, 6], [1n, 2n, 3n], undefined, work);
    expect(calculate(new TableWork())).toHaveProperty("probability");
    expect(() => calculate(new TableWork(47))).toThrow(TableWorkLimit);
  });

  it("stops the exact trend test at its work limit, with no approximate fallback", () => {
    const sizes = [400, 400, 400, 400, 400];
    const result = exactConditionalTrend([10, 20, 30, 40, 50], sizes, [0n, 1n, 2n, 3n, 4n], 1_000, new TableWork());
    expect(result).toEqual({ limit: "computation_limit" });
    expect(EXACT_TREND_WORK_LIMIT).toBeGreaterThan(1_000);
  });

  it("never reads an undecided token by default", () => {
    const work = new TableWork();
    const decision = decideDecimalMark(["1,234", "617"], work);
    const token = numberTokens("1,234", work)[0]!;
    expect("refused" in readToken(token, decision, work)).toBe(true);
  });
});
