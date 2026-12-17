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
      ["调查", "33/33", "—"],
      ["湿地", "37", "150"]
    ]
  ]
});
const read = (...tables: string[]) => buildJatsTableFacts(jatsArticle({ tables }), SOURCE);
const document = read(field);
const table_id = document.tables[0]!.table_id;
const groups = [
  { events: { cell: 4, value: 37 }, total: { cell: 5, value: "137.00" } },
  { events: { cell: 7, value: "19" }, total: { cell: 8, value: 149 } }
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
    [{ cell: 300, value: 0 }, groups[0].total, "cell"],
    [{ cell: 11, value: 0 }, groups[0].total, "number"],
    [groups[0].total, groups[0].events, "exceed"],
    [groups[0].events, { cell: 10, value: 0 }, "zero"],
    [{ cell: 13, value: 33 }, groups[0].total, "number"]
  ])("refuses the bad operand %s/%s and still computes the next request", (events, total, reason) => {
    const [bad, good] = calculate([{ kind: "one_group_proportion", table_id, groups: [{ events, total }] }, pair]);
    expect(bad.note.toLowerCase()).toContain(reason);
    expect(bad).not.toHaveProperty("value");
    expect(good.value).toBeCloseTo(0.142556);
  });
  it("quotes the miscounted cell and computes the next figure", () => {
    const [bad, good] = calculate([
      { ...pair, groups: [{ ...groups[0], events: { cell: 7, value: 37 } }, groups[1]] }, pair
    ]);
    expect(bad).toEqual({ kind: pair.kind, table_id,
      note: 'Cell 7 has row label "草地", column label "发芽" and text "١٩". AskRigor found 19 there.' });
    expect(good.value).toBeCloseTo(0.142556214177, 11);
  });
  it("distinguishes a decimal string that would round to the same floating-point number", () => {
    const [bad] = calculate([{ ...pair, groups: [
      groups[0], { ...groups[1], events: { cell: 7, value: "19.000000000000000001" } }
    ] }]);
    expect(bad.note).toContain("AskRigor found 19 there.");
  });
  it("reads a value written with long runs of zeros as the same number, and a longer number as another", () => {
    const zeros = "0".repeat(900);
    const [figure] = calculate([{ ...pair, groups: [
      groups[0], { ...groups[1], events: { cell: 7, value: `${zeros}19.${zeros}` } }
    ] }]);
    expect(figure.value).toBeCloseTo(0.142556214177, 11);
    const [bad] = calculate([{ ...pair, groups: [
      groups[0], { ...groups[1], events: { cell: 7, value: `19${zeros}` } }
    ] }]);
    expect(bad.note).toContain("AskRigor found 19 there.");
  });
  it("accepts a wrong cell holding the same number and quotes its actual labels", () => {
    const [figure] = calculate([{ ...pair, groups: [
      { ...groups[0], events: { cell: 16, value: 37 } }, groups[1]
    ] }]);
    expect(figure.value).toBeCloseTo(0.142556214177, 11);
    expect(figure.cells[0]).toMatchObject({ cell: 16, row_label: "湿地", column_label: "发芽", text: "37" });
  });
  it("addresses a number within a compound cell only when explicitly selected", () => {
    const [figure] = calculate([
      {
        kind: "one_group_proportion",
        table_id,
        groups: [{ events: { cell: 13, token: 0, value: 33 }, total: { cell: 13, token: 1, value: "33.0" } }]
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
    expect(calculate([{ kind, table_id, parts: groups.map(g => g.events), total: groups[0].total }])[0])
      .toMatchObject({ value: 56 });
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
          { ...groups[0], score: { cell: 10, value: "-0.0" } },
          { ...groups[1], score: groups[0].events },
          { ...groups[0], score: groups[0].total }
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
    for (const events of [4, { cell: 4, token: 0 }, { cell: 4, value: "37 plants" }]) {
      expect(schema.safeParse([{ ...pair, groups: [{ ...groups[0], events }, groups[1]] }]).success).toBe(false);
    }
    expect(schema.safeParse(Array(5).fill(pair)).success).toBe(false);
    expect(schema.safeParse([{ ...pair, table_id: "x".repeat(65) }]).success).toBe(false);
    expect(schema.safeParse([{ ...pair, groups: Array(5).fill(groups[0]) }]).success).toBe(false);
    expect(schema.description).toMatch(/4.*12.*64/s);
    expect(schema.description).toContain(sources.TABLE_FIGURE_GUIDANCE);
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
  const sum = { kind: "partition_sum", table_id, parts: Array(11).fill(groups[0].events), total: groups[0].total };
  expect(schema.safeParse(Array(4).fill(sum)).success).toBe(true);
  expect(schema.safeParse([{ ...sum, parts: Array(12).fill(groups[0].events) }]).success).toBe(false);
});

it("returns a long row label in full when it fits the page", () => {
  const label = "松".repeat(1600);
  const doc = read(tableWrap({ head: [["种", "新芽", "总数"]], bodies: [[[label, "17", "37"]]] }));
  const r = sources.requestTableFigures(doc, [
    { kind: "one_group_proportion", table_id: doc.tables[0]!.table_id,
      groups: [{ events: { cell: 4, value: 17 }, total: { cell: 5, value: 37 } }] }
  ]);
  expect(r.results[0].cells[0].row_label).toBe(label);
});

it("keeps a good figure when a mismatch quotation would fill the page", () => {
  const label = "松".repeat(1600);
  const doc = read(tableWrap({ head: [["种", "新芽", "总数"]], bodies: [[[label, "17", "37"], ["杉", "11", "40"]]] }));
  const common = { kind: "one_group_proportion", table_id: doc.tables[0]!.table_id } as const;
  const requests = [
    { ...common, groups: [{ events: { cell: 4, value: 11 }, total: { cell: 5, value: 37 } }] },
    { ...common, groups: [{ events: { cell: 7, value: 11 }, total: { cell: 8, value: 40 } }] }
  ];
  expect(sources.requestTableFigures(doc, requests).results[0].note).toContain(label);
  const out = sources.requestTableFigures(doc, requests, 1500);
  expect(out.results[0].note).toContain('…", column label "新芽" and text "17". AskRigor found 17 there.');
  expect(out.results[1].value).toBe(0.275);
  expect(Buffer.byteLength(JSON.stringify({ table_figures: out })) + 1).toBeLessThanOrEqual(1500);
});

it("preserves the sparse and boundary intervals for the old 0/17 versus 7/19 fixture", () => {
  const doc = read(tableWrap({ head: [["", "A", "B"]], bodies: [[["Cases", "0/17", "7/19"]]] }));
  const groups = [
    { events: { cell: 4, token: 0, value: 0 }, total: { cell: 4, token: 1, value: 17 } },
    { events: { cell: 5, token: 0, value: 7 }, total: { cell: 5, token: 1, value: 19 } }
  ];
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
      groups: [0, 1, 4].map((events, i) => ({
        score: { cell: 3 + i * 3, value: i }, events: { cell: 4 + i * 3, value: events },
        total: { cell: 5 + i * 3, value: 5 }
      }))
    }
  ]);
  expect(r.results[0]).toMatchObject({
    method: "exact_conditional_cochran_armitage",
    p_value: expect.closeTo(0.017316017316, 9)
  });
});

it("compares signed decimal scores exactly when a JSON number uses exponent notation", () => {
  const doc = read(tableWrap({ head: [["Score", "Count", "Total"]], bodies: [[
    ["−0.0000001", "1", "10"], ["0.0", "4", "10"], ["0.0000001", "2", "10"]
  ]] }));
  const groups = [
    { score: { cell: 3, value: -1e-7 }, events: { cell: 4, value: 1 }, total: { cell: 5, value: 10 } },
    { score: { cell: 6, value: "-0.00" }, events: { cell: 7, value: 4 }, total: { cell: 8, value: 10 } },
    { score: { cell: 9, value: "10e-8" }, events: { cell: 10, value: 2 }, total: { cell: 11, value: 10 } }
  ];
  const req = { kind: "direction_changes", table_id: doc.tables[0]!.table_id, groups } as const;
  const [good, bad] = sources.requestTableFigures(doc, [req, {
    ...req, groups: [{ ...groups[0], score: { cell: 3, value: "0.0000001" } }, ...groups.slice(1)]
  }]).results;
  expect(good.value).toBe(1);
  expect(bad.note).toContain('text "−0.0000001". AskRigor found -0.0000001 there.');
});

it("identifies the printed table in the figure itself", () => {
  expect(calculate([pair])[0]).toMatchObject({ table_id, table_label: "表一" });
});
it("uses the AI's selected integer in parentheses when the paper has no percent sign", () => {
  const doc = read(tableWrap({ head: [["种", "发芽 (总数)"]], bodies: [[["松", "17 (37)"]]] }));
  const request = { kind: "one_group_proportion", table_id: doc.tables[0]!.table_id } as const;
  const events = { cell: 3, token: 0, value: 17 };
  const total = { cell: 3, token: 1, value: 37 };
  const r = sources.requestTableFigures(doc, [
    { ...request, groups: [{ events, total }] },
    { ...request, groups: [{ events, total: { ...total, token: 0 } }] }
  ]);
  expect(r.results[0]).toMatchObject({ value: expect.closeTo(17 / 37, 9) });
  expect(r.results[1].note).toContain('text "17 (37)". AskRigor found 17 there.');
});
it("treats a missing cell id beyond the largest grid as a note for just that request", () => {
  const [bad, good] = calculate([{ ...pair, groups: [{ ...groups[0], events: { cell: 900000, value: 37 } }, groups[1]] }, pair]);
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
