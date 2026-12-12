import { describe, expect, it } from "vitest";
import { buildJatsTableFacts } from "../packages/sources/src/publisher-table-facts.js";
import * as sources from "../packages/sources/src/index.js";
import { laterInputShape } from "../apps/research-mcp/src/later-inputs.js";
import {
  acquireOpenFullTextActionInputSchema,
  continueOpenFullTextActionInputSchema
} from "../apps/research-mcp/src/actions/open-full-text-route.js";
import { jatsArticle, SOURCE, tableWrap } from "./helpers/table-facts-fixtures.js";

const field = tableWrap({
  label: "表一",
  head: [["生境", "发芽", "种子"]],
  bodies: [
    [
      ["林地", "٣٧", "١٣٧"],
      ["草地", "١٩", "١٤٩"],
      ["空地", "0", "另见"],
      ["调查", "33/33", "—"]
    ]
  ]
});
const read = (...tables: string[]) => buildJatsTableFacts(jatsArticle({ tables }), SOURCE);
const document = read(field);
const table_id = document.tables[0]!.table_id;
const groups = [
  { events: 4, total: 5 },
  { events: 7, total: 8 }
];
const pair = { kind: "risk_difference", table_id, groups } as const;
const calculate = (requests: unknown[]) =>
  sources.requestTableFigures(document, sources.tableFigureRequestsSchema.parse(requests)!).results;

describe("answer 516a", () => {
  it.each(["33/33", "37/137", "37 (27.0%)", "1 (1%)"])("adds no figure or warning for %s", (value) => {
    const table = tableWrap({
      label: "Baseline",
      head: [["", "A (N = 137)", "B (N = 149)"]],
      bodies: [[["Age", value, "19 (12.8%)"]]]
    });
    expect(read(table).tables[0]!.facts).toEqual([]);
  });
  it("warns only outside the printed rounding band, including a count and denominator printed together", () => {
    const table = tableWrap({
      head: [["", "N = 8", "Other"]],
      bodies: [
        [
          ["A", "1 (13%)", "3/10 (35%)"],
          ["B", "2 (20%)", "33/33"]
        ]
      ]
    });
    expect(read(table).tables[0]!.facts.map((f) => f.metric)).toEqual(["percentage_check", "percentage_check"]);
  });
  it.each([
    ["one_group_proportion", 0.270073, 0.20275, 0.349939],
    ["risk_difference", 0.142556, 0.050309, 0.233905],
    ["risk_ratio", 2.117941, 1.2818, 3.499511],
    ["odds_ratio", 2.531579, 1.373432, 4.666334]
  ] as const)("reproduces fixture A for %s", (kind, value, low, high) => {
    const [figure] = calculate([
      { table_id, kind, groups: kind === "one_group_proportion" ? groups.slice(0, 1) : groups }
    ]);
    expect(figure.value).toBeCloseTo(value, 5);
    expect(figure.interval.lower).toBeCloseTo(low, 5);
    expect(figure.interval.upper).toBeCloseTo(high, 5);
    expect(figure.cells[0]).toMatchObject({
      cell: 4,
      role: "group_1_events",
      text: "٣٧",
      row_label: "林地",
      column_label: "发芽"
    });
    expect(figure.table_id).toBe(table_id);
  });
  it.each([
    [300, 5, "cell"],
    [11, 5, "number"],
    [5, 4, "exceed"],
    [4, 10, "zero"],
    [13, 5, "number"]
  ])("refuses the bad operand %s/%s and still computes the next request", (events, total, reason) => {
    const [bad, good] = calculate([{ kind: "one_group_proportion", table_id, groups: [{ events, total }] }, pair]);
    expect(bad.note.toLowerCase()).toContain(reason);
    expect(bad).not.toHaveProperty("value");
    expect(good.value).toBeCloseTo(0.142556);
  });
  it("addresses a number within a compound cell only when explicitly selected", () => {
    const [figure] = calculate([
      {
        kind: "one_group_proportion",
        table_id,
        groups: [{ events: { cell: 13, token: 0 }, total: { cell: 13, token: 1 } }]
      }
    ]);
    expect(figure.value).toBe(1);
    expect(figure.cells.map((c) => c.text)).toEqual(["33/33", "33/33"]);
  });
  it("refuses an id from another document", () => {
    const other = buildJatsTableFacts(jatsArticle({ tables: [field] }), {
      ...SOURCE,
      content_sha256: "f".repeat(64)
    });
    expect(sources.requestTableFigures(other, [pair]).results[0]).toMatchObject({
      note: expect.stringMatching(/table/i)
    });
  });
  it.each(["group_size_sum", "partition_sum"])("adds only declared parts for %s", (kind) => {
    expect(calculate([{ kind, table_id, parts: [4, 7], total: 5 }])[0]).toMatchObject({ value: 56 });
  });
  it.each([
    "ordered_score_statistic",
    "direction_changes",
    "difference_of_risk_differences",
    "ratio_of_risk_ratios",
    "ratio_of_odds_ratios"
  ])("computes explicitly ordered groups for %s", (kind) => {
    const ordered = kind === "ordered_score_statistic" || kind === "direction_changes";
    const input = ordered
      ? [
          { ...groups[0], score: 10 },
          { ...groups[1], score: 4 },
          { ...groups[0], score: 5 }
        ]
      : [...groups, ...groups];
    const [figure] = calculate([{ kind, table_id, groups: input }]);
    expect(figure.value).toBeCloseTo(
      kind.startsWith("ratio_of_") || kind === "direction_changes"
        ? 1
        : kind === "ordered_score_statistic"
          ? 0.890365804434
          : 0,
      5
    );
  });
  it.each([
    ["acquire_open_full_text", acquireOpenFullTextActionInputSchema],
    ["continue_open_full_text", continueOpenFullTextActionInputSchema]
  ] as const)("%s offers bounded declarations only in the later shape", (tool, published) => {
    expect(published.shape).not.toHaveProperty("table_figures");
    const schema = laterInputShape(tool).table_figures;
    expect(schema.safeParse([pair]).success).toBe(true);
    expect(schema.safeParse(Array(5).fill(pair)).success).toBe(false);
    expect(schema.safeParse([{ ...pair, table_id: "x".repeat(65) }]).success).toBe(false);
    expect(schema.safeParse([{ ...pair, groups: Array(5).fill(groups[0]) }]).success).toBe(false);
    expect(schema.description).toMatch(/4.*12.*64/s);
  });
});

it("keeps the printed-percent warning under a spanning sample size with sized children", () => {
  const table = tableWrap({
    head: [
      ["", { text: "N = 286", colspan: 2 }],
      ["", "A (N = 137)", "B (N = 149)"],
      ["", "n (%)", "n (%)"]
    ],
    bodies: [[["林地", "37 (29.0)", "19 (12.8)"]]]
  });
  expect(read(table).tables[0]!.facts).toMatchObject([{ events: 37, total: 137, printed: "29.0" }]);
});
it("keeps an unresolved denominator silent even when a nearer different header prints a size", () => {
  expect(
    read(
      tableWrap({
        head: [
          ["", "N=140"],
          ["", "N=137"]
        ],
        bodies: [[["A", "37 (29%)"]]]
      })
    ).facts_total
  ).toBe(0);
});
it("does not claim arithmetic when all requests were refused", () => {
  expect(sources.requestTableFigures(undefined, [pair])).not.toHaveProperty("basis");
});
it("accepts exactly 4 requests and up to 12 cell references per request", () => {
  const schema = laterInputShape("continue_open_full_text").table_figures;
  const sum = { kind: "partition_sum", table_id, parts: Array(11).fill(1), total: 2 };
  expect(schema.safeParse(Array(4).fill(sum)).success).toBe(true);
  expect(schema.safeParse([{ ...sum, parts: Array(12).fill(1) }]).success).toBe(false);
});

it("returns a long row label in full when it fits the page", () => {
  const label = "松".repeat(1600);
  const doc = read(tableWrap({ head: [["种", "新芽", "总数"]], bodies: [[[label, "17", "37"]]] }));
  const r = sources.requestTableFigures(doc, [
    { kind: "one_group_proportion", table_id: doc.tables[0]!.table_id, groups: [{ events: 4, total: 5 }] }
  ]);
  expect(r.results[0].cells[0].row_label).toBe(label);
});

it("preserves the sparse and boundary intervals for the old 0/17 versus 7/19 fixture", () => {
  const doc = read(tableWrap({ head: [["", "A", "B"]], bodies: [[["Cases", "0/17", "7/19"]]] }));
  const groups = [4, 5].map((cell) => ({ events: { cell, token: 0 }, total: { cell, token: 1 } }));
  const part = { table_id: doc.tables[0]!.table_id, groups };
  const results = sources.requestTableFigures(doc, [
    { ...part, kind: "risk_ratio" },
    { ...part, kind: "odds_ratio" },
    { ...part, kind: "one_group_proportion", groups: groups.slice(0, 1) }
  ]).results;
  expect(results[0]).toMatchObject({
    value: 0,
    method: "koopman_1984",
    interval: { lower: 0, upper: expect.closeTo(0.528357, 5) }
  });
  expect(results[1]).toMatchObject({
    value: 0,
    method: "exact_conditional_cornfield_1956",
    interval: { upper: expect.closeTo(0.618991, 5) }
  });
  expect(results[2]).toMatchObject({ value: 0, boundary_interval: { upper: expect.closeTo(0.195064, 5) } });
});

it("uses the exact conditional p for sparse ordered cells", () => {
  const doc = read(
    tableWrap({
      head: [["Score", "Count", "Total"]],
      bodies: [
        [
          ["0", "0", "5"],
          ["1", "1", "5"],
          ["2", "4", "5"]
        ]
      ]
    })
  );
  const r = sources.requestTableFigures(doc, [
    {
      kind: "ordered_score_statistic",
      table_id: doc.tables[0]!.table_id,
      groups: [3, 6, 9].map((score) => ({ score, events: score + 1, total: score + 2 }))
    }
  ]);
  expect(r.results[0]).toMatchObject({
    method: "exact_conditional_cochran_armitage",
    p_value: expect.closeTo(0.017316017316, 9)
  });
});

it("identifies the printed table in the figure itself", () => {
  expect(calculate([pair])[0]).toMatchObject({ table_id, table_label: "表一" });
});
it("uses the AI's selected integer in parentheses when the paper has no percent sign", () => {
  const doc = read(tableWrap({ head: [["种", "发芽 (总数)"]], bodies: [[["松", "17 (37)"]]] }));
  const r = sources.requestTableFigures(doc, [
    {
      kind: "one_group_proportion",
      table_id: doc.tables[0]!.table_id,
      groups: [{ events: { cell: 3, token: 0 }, total: { cell: 3, token: 1 } }]
    }
  ]);
  expect(r.results[0]).toMatchObject({ value: expect.closeTo(17 / 37, 9) });
});
it("treats a missing cell id beyond the largest grid as a note for just that request", () => {
  const [bad, good] = calculate([{ ...pair, groups: [{ events: 900000, total: 5 }, groups[1]] }, pair]);
  expect(bad.note).toContain("missing");
  expect(good.value).toBeCloseTo(0.142556);
});

it("checks the printed count and percentage in the first column when that cell also labels the row", () => {
  const table = tableWrap({
    head: [["出芽 (N = 100)", "地点"]],
    bodies: [
      [
        ["5/100 (9%)", "西"],
        ["6 (24%)", "東"],
        ["33/33", "北"]
      ]
    ]
  });
  expect(read(table).tables[0]!.facts).toMatchObject([
    { events: 5, total: 100, printed: "9" },
    { events: 6, total: 100, printed: "24" }
  ]);
});
