import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { requestStudyChecks, studyCheckInput, studyCheckOutput } from "../packages/sources/src/study-checks.js";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const verified = { same_basis_verified: true, method_verified: true };
type Pointer = string | { printed: string; start?: number; occurrence?: number; sentence_stop_verified?: "before" | "after" };

function compare(text: string, kind: string, pointers: Pointer[], more: Record<string, unknown> = {}) {
  const block = { block_id: "direct_000001_" + sha(text).slice(0, 12), text, text_sha256: sha(text) };
  const source = { content_sha256: sha("fixture") };
  const refs = pointers.map(p => ({ block_id: block.block_id, ...(typeof p === "string" ? { printed: p } : p) }));
  const input = studyCheckInput.parse({ source_content_sha256: source.content_sha256, checks: [{ kind, ...verified, ...more, refs }] });
  return studyCheckOutput.parse(requestStudyChecks({ source, blocks: [block] }, undefined, input)).results[0]!;
}

describe("follow-up F1: actionable literal refusals", () => {
  it("keeps ordinary rates, distinguishes location, form, and neighbour (main skipped all three)", () => {
    const text = "Response 45 (37.5%) of 120.";
    expect(compare(text, "rate", ["45", "37.5", "120"])).toMatchObject({ outcome: "compatible" });
    expect(compare(text, "rate", [{ printed: "45", start: 0 }, "37.5", "120"])).toMatchObject({ outcome: "skip", detail: "literal_not_at_position" });
    expect(compare("Response 4e1 (40%) of 100.", "rate", ["4e1", "40", "100"])).toMatchObject({ outcome: "skip", detail: "unsupported_numeric_form" });
    expect(compare("Response 45/120 (37.5%).", "rate", ["45", "37.5", "120"])).toMatchObject({ outcome: "skip", detail: "ambiguous_numeric_neighbour" });
    expect(compare("Mean 1.234, other 2.5; difference 3.5.", "mean_difference", ["1.234", "2.5", "3.5"])).toMatchObject({ outcome: "skip", detail: "ambiguous_numeric_form" });
  });
});

describe("follow-up F2: a dash between the declared interval limits", () => {
  it.each(["–", "-", " – ", " - "])("admits only the exact pair joined by %s (main skipped it)", dash => {
    expect(compare("HR 0.75 (95% CI 0.60" + dash + "0.94)", "interval", ["0.75", "0.60", "0.94"])).toMatchObject({ outcome: "compatible" });
    expect(compare("HR 0.98 (95% CI 1.02" + dash + "1.30)", "interval", ["0.98", "1.02", "1.30"])).toMatchObject({ outcome: "review", detail: "outside_after_rounding" });
  });
  it("never consumes a detached leading sign as a separator between limits", () => {
    for (const sign of ["-", "–", "−"]) {
      const text = "difference -0.5 (95% CI -1.50 " + sign + "0.94)";
      expect(compare(text, "interval", ["-0.5", "-1.50", "0.94"])).toMatchObject({
        outcome: "skip", detail: "ambiguous_numeric_neighbour"
      });
      expect(compare(text, "interval", ["-0.5", "-1.50", sign + "0.94"])).toMatchObject({
        outcome: "skip", detail: "ambiguous_numeric_neighbour"
      });
    }
    for (const sep of [" to ", " - ", " – ", "-", "–", "- ", "– "]) {
      expect(compare("difference -0.5 (95% CI -1.50" + sep + "-0.94)", "interval", ["-0.5", "-1.50", "-0.94"])).toMatchObject({
        outcome: "review", detail: "outside_after_rounding"
      });
    }
    for (const sep of [" -", " –"])
      expect(compare("HR 0.75 (0.60" + sep + "0.94)", "interval", ["0.75", "0.60", "0.94"]).outcome).toBe("skip");
  });
  it("retains ordinary intervals, signed limits and compound-expression refusals", () => {
    for (const s of ["0.60 to 0.94", "0.60, 0.94", "0.60; 0.94"])
      expect(compare("HR 0.75 (" + s + ")", "interval", ["0.75", "0.60", "0.94"]).outcome).toBe("compatible");
    expect(compare("difference −1.2 (−2.0–−0.4)", "interval", ["−1.2", "−2.0", "−0.4"]).outcome).toBe("compatible");
    for (const s of ["0.60–0.94–1.2", "0.1–0.60–0.94", "0.60/0.94", "0.60±0.94"])
      expect(compare("HR 0.75 (" + s + ")", "interval", ["0.75", "0.60", "0.94"]).outcome).toBe("skip");
    expect(compare("0.60–0.94 and difference 0.34", "mean_difference", ["0.94", "0.60", "0.34"]).outcome).toBe("skip");
  });
});

describe("follow-up F3: mean ± spread", () => {
  it.each(["±", " ± "])("checks means followed by %s without reading the spread as a mean", join => {
    const sentence = "Mean 12.4" + join + "3.1 vs 10.1" + join + "2.8, difference 2.3.";
    expect(compare(sentence, "mean_difference", ["12.4", "10.1", "2.3"])).toMatchObject({ outcome: "compatible" });
    expect(compare(sentence, "mean_difference", ["3.1", "2.8", "2.3"]).outcome).toBe("skip");
  });
  it("retains ordinary means and refuses a missing, ambiguous or compound spread or difference", () => {
    expect(compare("Mean (SD) 12.4 (3.1) vs 10.1 (2.8); difference 2.3.", "mean_difference", ["12.4", "10.1", "2.3"]).outcome).toBe("compatible");
    for (const spread of ["", "1.234", "3.1e2", "3.1±1", "3.1/2", "−3.1"])
      expect(compare("Mean 12.4±" + spread + " vs 10.1, difference 2.3.", "mean_difference", ["12.4", "10.1", "2.3"]).outcome).toBe("skip");
    expect(compare("Mean 12.4 vs 10.1, difference 2.3±3.1.", "mean_difference", ["12.4", "10.1", "2.3"]).outcome).toBe("skip");
    expect(compare("HR 0.75±0.08 (0.60, 0.94)", "interval", ["0.75", "0.60", "0.94"]).outcome).toBe("skip");
  });
});

describe("follow-up F4: the number form must have a single declared reading", () => {
  it("reads 37,5 only with the confirmed comma convention, and preserves ordinary decimal points", () => {
    const text = "Sur 120 patients, 45 (37,5 %) ont répondu.";
    expect(compare(text, "rate", ["45", "37,5", "120"])).toMatchObject({ outcome: "skip", detail: "ambiguous_numeric_form" });
    expect(compare(text, "rate", ["45", "37,5", "120"], { decimal_comma_verified: true })).toMatchObject({
      outcome: "compatible", rates: [{ calculated_percent: 37.5, at_total: "fits", possible_total: [120, 120] }]
    });
    expect(compare("Of 1200, 450 (37.5%) responded.", "rate", ["450", "37.5", "1200"]).outcome).toBe("compatible");
  });
  it("refuses both decimal conventions on a single check, even when the arithmetic would agree", () => {
    const mixed = "Mean 1.234 vs 0,5, difference 0,734";
    const both = { decimal_point_verified: true, decimal_comma_verified: true };
    expect(compare(mixed, "mean_difference", ["1.234", "0,5", "0,734"], both)).toMatchObject({ outcome: "skip", detail: "conflicting_decimal_conventions" });
    expect(compare(mixed, "mean_difference", ["1.234", "0,5", "0,734"], { decimal_comma_verified: true })).toMatchObject({ outcome: "skip", detail: "ambiguous_numeric_form" });
    const ordinary = "Mean 12.4 vs 10.1, difference 2.3.";
    expect(compare(ordinary, "mean_difference", ["12.4", "10.1", "2.3"], both).detail).toBe("conflicting_decimal_conventions");
    expect(compare(ordinary, "mean_difference", ["12.4", "10.1", "2.3"], { decimal_point_verified: true, decimal_comma_verified: false }).outcome).toBe("compatible");
    expect(compare("Sur 120 patients, 45 (37,5 %) ont répondu.", "rate", ["45", "37,5", "120"], { decimal_point_verified: false, decimal_comma_verified: true }).outcome).toBe("compatible");
  });
  it("never guesses a decimal/thousands ambiguity or splits space groups and touching letters", () => {
    for (const source of ["1,234", "1,200", "1 200", "1\u00a0200", "1\u2009200", "1\u202f200"]) {
      expect(compare("Group " + source + "; other group 1500.", "repeated_count", [source, "1500"], { decimal_comma_verified: true })).toMatchObject({
        outcome: "skip", detail: "ambiguous_numeric_form"
      });
    }
    expect(compare("Mean 1,234 vs 2.0, difference 3.0.", "mean_difference", ["1,234", "2.0", "3.0"], { decimal_comma_verified: true })).toMatchObject({
      outcome: "skip", detail: "ambiguous_numeric_form"
    });
    expect(compare("Of 1 200 patients, 450 (37.5%) responded.", "rate", ["450", "37.5", "200"])).toMatchObject({ outcome: "skip", detail: "ambiguous_numeric_neighbour" });
    expect(compare("120例中45例（37.5%）有效。", "rate", ["45", "37.5", "120"])).toMatchObject({ outcome: "skip", detail: "ambiguous_numeric_neighbour" });
  });
});

describe("follow-up F5: sentence stops and declared coverage lists", () => {
  it("requires an exact declared sentence stop and leaves the decimal token whole", () => {
    const actual = "Response was seen in 45 (37.5%) of 120. 12 withdrew.";
    expect(compare(actual, "rate", ["45", "37.5", "120"])).toMatchObject({ outcome: "skip", detail: "unconfirmed_sentence_stop" });
    expect(compare(actual, "rate", ["45", "37.5", { printed: "120", sentence_stop_verified: "after" }]).outcome).toBe("compatible");
    expect(compare(actual, "rate", ["45", "37.5", { printed: "120", sentence_stop_verified: "before" }]).detail).toBe("unconfirmed_sentence_stop");
    expect(compare("A group of 120. 12 withdrew. Other report: 12 people.", "repeated_count", [
      { printed: "12", start: 16, sentence_stop_verified: "before" }, { printed: "12", start: 43 }
    ]).outcome).toBe("compatible");
    for (const text of ["Response 45 (37.5%) of 120.12.", "Response 45 (37.5%) of 120. 123 patients.", "Response 45 (37.5%) of 120. 12.3 people."])
      expect(compare(text, "rate", ["45", "37.5", "120"]).outcome).toBe("skip");
  });
  it("never infers a sentence boundary in the reviewed split decimals (even with a numeric convention)", () => {
    const split = "The mean was 3. 5 patients left, of 50 (10%).";
    for (const pointer of [{ printed: "5", occurrence: 1 }, { printed: "5", start: 16 }]) {
      expect(compare(split, "rate", [pointer, "10", "50"])).toMatchObject({ outcome: "skip", detail: "unconfirmed_sentence_stop" });
      expect(compare(split, "rate", [pointer, "10", "50"], { decimal_point_verified: true }).detail).toBe("unconfirmed_sentence_stop");
    }
    const both = "A mean of 3. 5 patients per site; 3 of 5 (60%) sites.";
    const first3 = { printed: "3", occurrence: 1 } as const;
    const first5 = { printed: "5", occurrence: 1 } as const;
    expect(compare(both, "rate", [first3, "60", first5]).detail).toBe("unconfirmed_sentence_stop");
    expect(compare(both, "rate", [{ ...first3, sentence_stop_verified: "after" }, "60", first5]).detail).toBe("unconfirmed_sentence_stop");
    // The declaration is not a general bypass for operator/decimal neighbours.
    expect(compare("Response 45 (37.5%) of 120.12 patients.", "rate", ["45", "37.5", { printed: "120", sentence_stop_verified: "after" }]).outcome).toBe("skip");
    expect(compare("Response 45 (37.5%) of 120. 123 patients.", "rate", ["45", "37.5", { printed: "120", sentence_stop_verified: "after" }]).outcome).toBe("skip");
    const zero = "A mean of 0. 12 patients per site; 12 of 20 (60%) sites.";
    expect(compare(zero, "rate", [{ printed: "12", occurrence: 1 }, "60", "20"]).detail).toBe("unconfirmed_sentence_stop");
    expect(compare("Response 45 (37.5%) of 120 patients. 12 withdrew.", "rate", ["45", "37.5", "120"]).outcome).toBe("compatible");
  });
  it("only uses colon spacing for the declared coverage introduction, not a ratio", () => {
    const confirmed = { partition_verified: true };
    expect(compare("Randomised 200: 100 to drug, 99 to placebo.", "coverage", ["200", "100", "99"], confirmed)).toMatchObject({ outcome: "review", detail: "unaccounted_count" });
    expect(compare("Randomised 200; 100 to drug, 99 to placebo.", "coverage", ["200", "100", "99"], confirmed)).toMatchObject({ outcome: "review", detail: "unaccounted_count" });
    for (const text of ["200:100 to drug, 99 to placebo.", "200: 100, 99 to placebo.", "200: 100/99 to drug."])
      expect(compare(text, "coverage", ["200", "100", "99"], confirmed).outcome).toBe("skip");
    expect(compare("200: 100 to drug.", "repeated_count", ["200", "100"]).outcome).toBe("skip");
    expect(compare("200: 100 to drug, 99 to placebo.", "coverage", ["200", "100", "99"]).outcome).toBe("skip");
  });
});

describe("follow-up F6: complete pooled fraction pairs", () => {
  const confirmed = { partition_verified: true };
  function pooled(overall: string, drug: string, placebo: string) {
    const groups = [overall, drug, placebo];
    const text = groups.map((g, i) => ["Overall ", "drug ", "placebo "][i] + g).join("; ") + ".";
    let offset = 0;
    const refs = groups.flatMap((g, i) => {
      const [fraction, percent] = g.split(" (");
      const start = text.indexOf(g, offset);
      offset = start + g.length;
      return [{ printed: fraction, start }, { printed: percent.split("%")[0], start: start + fraction.length + 2 }];
    });
    return compare(text, "pooled_rate", refs, confirmed);
  }
  it("checks all three fixed complete fractions (main refused six references)", () => {
    expect(pooled("60/200 (30%)", "40/100 (40%)", "20/100 (20%)")).toMatchObject({
      outcome: "compatible", rates: [{ possible_total: [200, 200] }, { possible_total: [100, 100] }, { possible_total: [100, 100] }]
    });
    expect(pooled("61/200 (30.5%)", "40/100 (40%)", "20/100 (20%)")).toMatchObject({ outcome: "review", detail: "pooled_count_mismatch" });
    expect(pooled("60/201 (30%)", "40/100 (40%)", "20/100 (20%)")).toMatchObject({ outcome: "skip", detail: "incompatible_group_sizes" });
    expect(pooled("60/200 (40%)", "40/100 (50%)", "20/100 (28.6%)")).toMatchObject({
      outcome: "review", detail: "rate_mismatch", rates: [{ possible_total: null }, { possible_total: null }, { possible_total: null }]
    });
  });
  it("preserves separate ordinary triples, and refuses incomplete or unconfirmed fractions", () => {
    const text = "Overall 60 (30%) of 200; drug 40 (40%) of 100; placebo 20 (20%) of 100.";
    const refs = [...text.matchAll(/\d+/g)].map(m => ({ printed: m[0], start: m.index! }));
    expect(compare(text, "pooled_rate", refs, confirmed).outcome).toBe("compatible");
    expect(pooled("60/200 (30%)", "40/100 (40%)", "20 (20%)").outcome).toBe("skip");
    expect(compare("Overall 60/200 (30%); drug 40/100 (40%); placebo 20/100 (20%).", "pooled_rate",
      ["60/200", "30", "40/100", { printed: "40", start: 31 }, "20/100", { printed: "20", start: 54 }]).detail).toBe("partition_not_established");
  });
});

describe("follow-up F7: last printed digit of a mismatching percentage", () => {
  it.each([["2/3", "66.6"], ["7/150", "4.6"], ["2/3", "66.66"], ["1/8", "12.4"], ["1/8", "12.6"]])(
    "retains review and distinguishes a small gap for %s at %s", (fraction, percent) => {
      expect(compare("Events " + fraction + " (" + percent + "%).", "fraction_rate", [fraction, percent])).toMatchObject({
        outcome: "review", detail: "rate_mismatch", rates: [{ at_total: "mismatch", possible_total: null, precision_note: "within_one_last_digit" }]
      });
    }
  );
  it("does not add a note for ordinary rates, half-unit ties or large mismatches", () => {
    for (const [fraction, percent, outcome] of [["2/3", "66.7", "compatible"], ["1/8", "13", "rounding_boundary"], ["2/3", "63", "review"]]) {
      const r = compare("Events " + fraction + " (" + percent + "%).", "fraction_rate", [fraction, percent]);
      expect(r.outcome).toBe(outcome);
      expect(r.rates?.[0]).not.toHaveProperty("precision_note");
    }
  });
});

describe("follow-up F8: exact 1-based occurrence or original UTF-16 offset", () => {
  const text = "🧪 12 patients; 12 assessed.";
  it("finds repeated printed numbers and retains exact evidence offsets, including astral text", () => {
    const result = compare(text, "repeated_count", [{ printed: "12", occurrence: 1 }, { printed: "12", occurrence: 2 }]);
    expect(result).toMatchObject({ outcome: "compatible", evidence: [{ start: 3, occurrence: 1 }, { start: 16, occurrence: 2 }] });
    expect(compare(text, "repeated_count", [{ printed: "12", start: 3 }, { printed: "12", start: 16 }])).toMatchObject({
      outcome: "compatible", evidence: [{ start: 3 }, { start: 16 }]
    });
    expect(compare(text, "repeated_count", [{ printed: "12", start: 3, occurrence: 1 }, { printed: "12", occurrence: 2 }]).outcome).toBe("compatible");
  });
  it("names the reviewed partial occurrence, without selecting a later standalone number", () => {
    const source = "Of 112 patients, 12 (10.7%) responded.";
    expect(compare(source, "rate", [{ printed: "12", occurrence: 1 }, "10.7", "112"])).toMatchObject({
      outcome: "skip", detail: "ambiguous_numeric_occurrence_boundary"
    });
    expect(compare(source, "rate", [{ printed: "12", occurrence: 2 }, "10.7", "112"])).toMatchObject({
      outcome: "compatible", evidence: [{ start: source.lastIndexOf("12"), occurrence: 2 }, { printed: "10.7" }, { printed: "112" }]
    });
    expect(compare(source, "rate", [{ printed: "12", start: source.indexOf("12") }, "10.7", "112"]).detail).toBe("ambiguous_numeric_neighbour");
    expect(compare(source, "rate", [{ printed: "12", start: source.lastIndexOf("12") }, "10.7", "112"]).outcome).toBe("compatible");
    expect(compare(source, "rate", ["12", "10.7", "112"]).detail).toBe("supply_start_or_occurrence_for_repeated_literal");
  });
  it("refuses ambiguous, miscopied, overlapping and partial occurrences", () => {
    const second = { printed: "12", occurrence: 2 };
    expect(compare(text, "repeated_count", ["12", second]).detail).toBe("supply_start_or_occurrence_for_repeated_literal");
    expect(compare(text, "repeated_count", [{ printed: "12", start: 16, occurrence: 1 }, second]).detail).toBe("conflicting_numeric_location");
    expect(compare(text, "repeated_count", [{ printed: "12", occurrence: 3 }, second]).detail).toBe("literal_not_at_position");
    expect(compare(text, "repeated_count", [second, second]).detail).toBe("overlapping_locations");
    const longer = "1123 baseline; 12 patients; 12 assessed.";
    expect(compare(longer, "repeated_count", [{ printed: "12", occurrence: 1 }, { printed: "12", occurrence: 2 }]).detail).toBe("ambiguous_numeric_occurrence_boundary");
    expect(compare(longer, "repeated_count", [{ printed: "12", occurrence: 2 }, { printed: "12", occurrence: 3 }]).outcome).toBe("compatible");
    expect(compare("111 initial; 11 patients; 11 assessed.", "repeated_count", [{ printed: "11", occurrence: 2 }, { printed: "11", occurrence: 4 }]).outcome).toBe("skip");
    expect(compare("111 initial; 11 patients; 11 assessed.", "repeated_count", [{ printed: "11", occurrence: 3 }, { printed: "11", occurrence: 4 }]).outcome).toBe("compatible");
  });
});
