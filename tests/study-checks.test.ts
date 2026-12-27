import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { requestStudyChecks, studyCheckInput, studyCheckOutput } from "../packages/sources/src/study-checks.js";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const block = (part: string, text: string) => ({
  block_id: "direct_" + part + "_" + sha(text).slice(0, 12),
  text,
  text_sha256: sha(text)
});
const first = block("000001", "Observed 5/8 (72%). Difference 1.125.");
const next = block("000002", "Other section 4/8. Difference 3. Estimate 9. Limits 2 to 7.");
const index = { source: { content_sha256: sha("article") }, blocks: [first, next] };
const table = {
  table_id: "one",
  cells: ["Cases", "A (n=9)", "Yes", "5 (63)"].map((text, i) => ({
    index: i,
    text,
    row: Math.floor(i / 2),
    column: i % 2
  }))
};
const tables = { tables: [table] };
const text = (printed: string, target = first) => ({ block_id: target.block_id, printed });
const cell = (printed: string, i = 3) => ({ table_id: "one", cell: i, printed });
const reading = { same_basis_verified: true, method_verified: true };
const rate = { kind: "rate", ...reading, refs: [cell("5"), cell("63"), cell("9", 1)] };
function run(checks: unknown[], data = index, docs: typeof tables | undefined = tables) {
  const input = studyCheckInput.parse({ source_content_sha256: index.source.content_sha256, checks });
  return studyCheckOutput.parse(requestStudyChecks(data, docs, input)).results;
}

describe("study comparisons require exact evidence in the admitted source", () => {
  it("links a printed fraction, an interval, two passages and a table without rewriting them", () => {
    const results = run([
      { kind: "fraction_rate", ...reading, refs: [text("5/8"), text("72")] },
      { kind: "interval", ...reading, refs: ["9", "2", "7"].map((n) => text(n, next)) },
      { kind: "repeated_fraction", ...reading, refs: [text("5/8"), text("4/8", next)] },
      rate
    ]);
    expect(results).toMatchObject([
      { outcome: "review", detail: "rate_mismatch", rates: [{ calculated_percent: 62.5, possible_total: null }] },
      { outcome: "review", detail: "outside_after_rounding" },
      { outcome: "review", detail: "different_counts" },
      { outcome: "review", detail: "possible_smaller_base", rates: [{ possible_total: [8, 8] }] }
    ]);
    expect(results[0].evidence?.[0]).toMatchObject({ ...text("5/8"), start: 9 });
    expect(results[3].evidence?.[2]).toMatchObject({ ...cell("9", 1), start: 5 });
  });
  it("refuses stale versions, unreadable cells, missing declarations and ambiguous positions", () => {
    const repeat = { kind: "repeated_count", ...reading, refs: [text("9", next), cell("9", 1)] };
    expect(run([repeat])[0].outcome).toBe("compatible");
    expect(run([repeat], { ...index, source: { content_sha256: sha("new") } })[0]).toMatchObject({
      outcome: "skip",
      detail: "source_changed"
    });
    expect(run([repeat], { ...index, blocks: [{ ...next, text: "9" }] })[0].outcome).toBe("skip");
    expect(run([repeat], { ...index, blocks: [next, next] })[0].outcome).toBe("skip");
    expect(run([rate], index, { tables: [table, table] })[0].outcome).toBe("skip");
    expect(run([rate], index, { tables: [] })[0].outcome).toBe("skip");
    expect(
      run([rate], index, {
        tables: [{ ...table, cells: table.cells.map((c) => ({ ...c, unreadable_number: true })) }]
      })[0].outcome
    ).toBe("skip");
    for (const invalid of [
      { ...rate, same_basis_verified: false },
      { ...rate, method_verified: false },
      { ...rate, refs: [cell("5"), cell("62"), cell("9", 1)] },
      { ...rate, refs: [cell("5"), cell("63"), cell("5")] },
      { ...rate, refs: [cell("5"), cell("63"), { ...cell("9", 1), start: 4 }] },
      { ...rate, kind: "coverage" },
      { ...repeat, refs: [text("5"), cell("5")] }
    ]) {
      const result = run([invalid])[0];
      expect(result.outcome).toBe("skip");
      expect(result.evidence).toBeUndefined();
    }
  });
  it("allows a verified decimal point and never takes one piece of a fraction", () => {
    const mean = { kind: "mean_difference", ...reading, refs: [text("1.125"), text("3", next), text("2", next)] };
    expect(run([mean, { ...mean, decimal_point_verified: true }]).map((r) => r.outcome)).toEqual(["skip", "review"]);
    expect(run([{ ...rate, refs: [{ ...text("5"), start: 9 }, text("72"), cell("9", 1)] }])[0].outcome).toBe("skip");
  });
});

it("never treats a cell and its containing table block as two accounts of the same number", () => {
  const docs = { tables: [{ ...table, anchor_block_id: next.block_id }] };
  const pair = [text("9", next), cell("9", 1)];
  for (const refs of [pair, [...pair].reverse()]) {
    expect(run([{ kind: "repeated_count", ...reading, refs }], index, docs)[0].outcome).toBe("skip");
  }
});

it("respects a table's conflicting or contrary decimal conventions", () => {
  const sample = { ...table, cells: table.cells.map((c) => (c.index === 3 ? { ...c, text: "1.125" } : c)) };
  const mean = {
    kind: "mean_difference",
    ...reading,
    decimal_point_verified: true,
    refs: [cell("1.125"), text("3", next), text("2", next)]
  };
  const test = (decimal_mark: { kind: "decided"; mark: string } | { kind: "conflicting"; marks: string[] }) => {
    const docs = { tables: [{ ...sample, decimal_mark }] };
    return run([mean], index, docs)[0].outcome;
  };
  expect(test({ kind: "decided", mark: "," })).toBe("skip");
  expect(test({ kind: "conflicting", marks: [",", "."] })).toBe("skip");
  expect(test({ kind: "decided", mark: "." })).toBe("review");
});

it("checks a percentage against disjoint response categories only when explicitly confirmed", () => {
  const base = block("000003", "Success 4 (80%). Other responses 0 and 1. Published 60%.");
  const example = { ...index, blocks: [base] };
  const refs = ["4", "80", "0", "1"].map((printed) => ({
    ...text(printed, base),
    start: printed === "0" ? base.text.indexOf("0 and") : base.text.indexOf(printed)
  }));
  const check = { ...reading, kind: "partition_rate", refs };
  const complete = { ...check, partition_verified: true };
  const different = { ...complete, refs: refs.map((r, i) => (i === 1 ? text("60", base) : r)) };
  expect(run([check, complete, different], example)).toMatchObject([
    { outcome: "skip", detail: "partition_not_established" },
    { outcome: "compatible", rates: [{ possible_total: [5, 5], calculated_percent: 80 }] },
    { outcome: "review", detail: "rate_mismatch", rates: [{ possible_total: null, calculated_percent: 80 }] }
  ]);
});

it("requires a confirmed comma convention and respects a table's conflicting or contrary mark", () => {
  const sample = { ...table, cells: table.cells.map(c => c.index === 3 ? { ...c, text: "1,2" } : c) };
  const mean = {
    kind: "mean_difference", ...reading, decimal_comma_verified: true,
    refs: [cell("1,2"), text("3", next), text("2", next)]
  };
  expect(run([mean], index, { tables: [{ ...sample, decimal_mark: { kind: "decided", mark: "," } }] })[0].outcome).toBe("review");
  const marks: Array<{ kind: "decided"; mark: string } | { kind: "conflicting"; marks: string[] }> = [
    { kind: "decided", mark: "." }, { kind: "conflicting", marks: [".", ","] }
  ];
  for (const decimal_mark of marks) {
    expect(run([mean], index, { tables: [{ ...sample, decimal_mark }] })[0]).toMatchObject({
      outcome: "skip", detail: "ambiguous_numeric_form"
    });
  }
});
