import { describe, expect, it } from "vitest";
import { studyArithmetic as check } from "../packages/sources/src/study-check-math.js";

describe("arithmetic on declared study quantities", () => {
  it("retains printed precision and both rounding conventions at an exact tie", () => {
    for (const percent of ["12", "13"]) {
      expect(check("rate", ["1", percent, "8"])).toMatchObject({
        outcome: "rounding_boundary",
        rates: [{ calculated_percent: 12.5, at_total: "tie", possible_total: [8, 8] }]
      });
    }
    expect(check("rate", ["1", "12.0", "8"]).outcome).toBe("review");
    expect(check("rate", ["1", "12.5", "8"]).outcome).toBe("compatible");
    expect(check("rate", ["1", "12.50000000000000000001", "8"]).outcome).toBe("review");
  });

  it("checks the exact range against a small exhaustive search, including zero and full counts", () => {
    for (let cap = 1; cap <= 14; cap++) {
      for (let count = 0; count <= cap; count++) {
        for (let percent = 0; percent <= 100; percent++) {
          const permitted = [];
          for (let n = Math.max(count, 1); n <= cap; n++) {
            if (Math.abs(200 * count - 2 * percent * n) <= n) permitted.push(n);
          }
          const expected = permitted.length ? [permitted[0], permitted.at(-1)] : null;
          const result = check("rate", [String(count), String(percent), String(cap)]);
          expect(result.rates?.[0].possible_total).toEqual(expected);
        }
      }
    }
  });

  it("does not erase a disagreement or silently substitute a smaller total", () => {
    const trial = ["8", "27", "40", "5", "50", "20", "3", "15", "20"];
    const result = check("pooled_rate", trial);
    expect(result).toMatchObject({ outcome: "review", detail: "possible_smaller_base" });
    expect(result.rates?.map((r) => r.possible_total)).toEqual([
      [30, 30],
      [10, 10],
      [20, 20]
    ]);
    expect(result.rates?.map((r) => r.at_total)).toEqual(["mismatch", "mismatch", "fits"]);
    trial[1] = "20";
    const conflict = check("pooled_rate", trial);
    expect(conflict).toMatchObject({ outcome: "review", detail: "no_joint_base" });
    expect(conflict.rates?.map((r) => r.possible_total)).toEqual([null, null, null]);
  });

  it("narrows a zero-count arm using the total and the other arm", () => {
    const result = check("pooled_rate", ["1", "10", "20", "0", "0", "10", "1", "50", "10"]);
    expect(result.rates?.map((r) => r.possible_total)).toEqual([
      [10, 10],
      [8, 8],
      [2, 2]
    ]);
  });

  it("checks the count identity even if every displayed percentage fits individually", () => {
    const trial = ["401", "20", "2000", "200", "20", "1000", "200", "20", "1000"];
    const result = check("pooled_rate", trial);
    expect(result.rates?.map((r) => r.at_total)).toEqual(["fits", "fits", "fits"]);
    expect(result).toMatchObject({ outcome: "review", detail: "pooled_count_mismatch" });
    trial[0] = "400";
    expect(check("pooled_rate", trial).outcome).toBe("compatible");
    trial[2] = "1999";
    expect(check("pooled_rate", trial).outcome).toBe("skip");
  });

  it("rejects unusable inputs without treating them as compatible", () => {
    for (const literals of [
      [],
      ["1", "2"],
      ["1.0", "2", "3"],
      ["1", "90", "0"],
      ["1", "1e2", "1"],
      ["1", "20", "99999999999999999"],
      ["2", "2".repeat(33), "3"]
    ])
      expect(check("rate", literals).outcome).toBe("skip");
    expect(check("rate", ["4", "100", "3"]).detail).toBe("count_above_total");
    expect(check("rate", ["1", "100.01", "1"]).detail).toBe("percent_out_of_range");
    expect(check("coverage", ["3", "3"]).outcome).toBe("skip");
  });

  it("compares complete fractions only with common positive denominators", () => {
    expect(check("repeated_fraction", ["2/5", "2/5"]).outcome).toBe("compatible");
    expect(check("repeated_fraction", ["2/5", "3/5"]).detail).toBe("different_counts");
    for (const pair of [
      ["1/2", "2/4"],
      ["1/0", "1/0"],
      ["1/2", "2"],
      ["1/2/3", "1/2"]
    ])
      expect(check("repeated_fraction", pair).outcome).toBe("skip");
    expect(check("repeated_fraction", ["6/5", "6/5"]).detail).toBe("count_above_total");
  });

  it("checks exact counts and both directions of incomplete partitions", () => {
    expect(check("repeated_count", ["8888888888888888881", "8888888888888888882"]).outcome).toBe("review");
    expect(check("repeated_count", ["1.5", "1.5"]).outcome).toBe("skip");
    expect(check("coverage", ["5", "2", "3"]).outcome).toBe("compatible");
    expect(check("coverage", ["5", "2", "2"]).detail).toBe("unaccounted_count");
    expect(check("coverage", ["5", "3", "3"]).detail).toBe("excess_count");
  });

  it("aligns signed decimal precision for intervals and raw differences", () => {
    expect(check("interval", ["-0.20", "-0.2", "0"]).outcome).toBe("compatible");
    expect(check("interval", ["3", "4", "2"]).detail).toBe("reversed_limits");
    expect(check("interval", ["-0.21", "-0.2", "0"]).detail).toBe("outside_at_shown_precision");
    expect(check("interval", ["-0.29", "-0.2", "0"]).detail).toBe("outside_after_rounding");
    expect(check("mean_difference", ["3.0", "4.0", "-1.09"]).outcome).toBe("compatible");
    expect(check("mean_difference", ["3.0", "4.0", "-1.11"]).detail).toBe("contrast_mismatch");
  });
});
