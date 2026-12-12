import { describe, expect, it, vi } from "vitest";

import { planTableFactsDelivery, TABLE_FACTS_INDEX_MAX_BYTES } from "../apps/research-mcp/src/actions/table-facts-delivery.js";
import {
  buildHtmlTableFacts, buildJatsTableFacts, SCORE_LIMITS, TABLE_FACT_LIMITS,
} from "../packages/sources/src/publisher-table-facts.js";
import { EXACT_ODDS_RATIO_SUPPORT_LIMIT, EXACT_TREND_WORK_LIMIT } from "../packages/sources/src/publisher-table-statistics.js";
import { htmlFromTableWrap, htmlPage, jatsArticle, PAGE_BUDGET, SOURCE, tableWrap, type TableSpec } from "./helpers/table-facts-fixtures.js";

// Exercise the grid boundaries independently of the paper's work allowance, using small tables.
vi.mock("../packages/sources/src/publisher-table-work.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../packages/sources/src/publisher-table-work.js")>();
  return { ...actual, TABLE_LIMITS: { ...actual.TABLE_LIMITS, cellsPerTable: 8, cellsPerDocument: 11,
    rowsPerTable: 7, columnsPerTable: 5 } };
});

const jats = (...tables: TableSpec[]) => buildJatsTableFacts(jatsArticle({ tables: tables.map(tableWrap) }), SOURCE);
const grid = (rows: number, columns: number): TableSpec => ({
  bodies: [Array.from({ length: rows }, () => Array.from({ length: columns }, () => "x"))],
});

describe("published table-facts limits", () => {
  it("uses the published production settings", async () => {
    const actual = await vi.importActual<typeof import("../packages/sources/src/publisher-table-work.js")>(
      "../packages/sources/src/publisher-table-work.js");
    expect(actual.TABLE_LIMITS).toMatchObject({ htmlArticlesPerPage: 32, tablesPerDocument: 300, cellsPerTable: 20_000,
      cellsPerDocument: 200_000, rowsPerTable: 5_000, columnsPerTable: 500, span: 1_000, cellTextCharacters: 2_000,
      captionCharacters: 4_000, notesPerTable: 100 });
    expect(TABLE_FACT_LIMITS).toMatchObject({ factsPerTable: 2_000, factsPerDocument: 20_000, magnitude: 1_000_000_000 });
    expect(SCORE_LIMITS).toEqual({ significantDigits: 15, decimals: 15, magnitude: 1_000_000_000 });
    expect(EXACT_TREND_WORK_LIMIT).toBe(2_000_000);
    expect(EXACT_ODDS_RATIO_SUPPORT_LIMIT).toBe(1_000_000);
    expect(TABLE_FACTS_INDEX_MAX_BYTES).toBe(2_000);
  });

  it.each([
    ["cells_per_table", grid(2, 4), grid(3, 3)],
    ["rows_per_table", grid(7, 1), grid(8, 1)],
    ["columns_per_table", grid(1, 5), grid(1, 6)],
  ] as const)("accepts the boundary and identifies %s one step beyond it", (detail, at, past) => {
    expect(jats(at).status).toBe("complete");
    const document = jats(past);
    expect(document.status).toBe("incomplete");
    expect(document.tables[0]).toMatchObject({ status: "limit_reached", reason: "computation_limit", detail });
  });

  it("adds cells across the paper for the document cell limit", () => {
    expect(jats(grid(3, 2), grid(1, 5)).status).toBe("complete");
    const past = jats(grid(3, 2), grid(3, 2));
    expect(past.status).toBe("incomplete");
    expect(past.tables[0]?.status).toBe("no_fact_allowed");
    expect(past.tables[1]).toMatchObject({ status: "limit_reached", reason: "computation_limit", detail: "cells_per_document" });
  });

  it.each(["jats", "html"])("cuts %s cell and caption text by UTF-16 length and keeps the first 100 notes", (format) => {
    const refs = Array.from({ length: 101 }, (_, index) => `<xref ref-type="table-fn" rid="f${index}">†</xref>`);
    const notes = Array.from({ length: 101 }, (_, index) => `<fn id="f${index}"><p>Note ${index}.</p></fn>`).join("");
    const wrap = tableWrap({ caption: "表𐐀".repeat(1_400), bodies: [[[{ text: "𐐀".repeat(1_001), inner: refs.join("") }]]],
      notes: `<table-wrap-foot>${notes}</table-wrap-foot>` });
    const document = format === "jats" ? buildJatsTableFacts(jatsArticle({ tables: [wrap] }), SOURCE)
      : buildHtmlTableFacts(htmlPage({ tables: [htmlFromTableWrap(wrap)] }), { ...SOURCE, format: "html_text" },
        { embedded: false, identifies: () => true });
    const table = document.tables[0]!;
    expect(table.cells[0]!.text).toBe("𐐀".repeat(1_000));
    expect(table.caption).toBe("表𐐀".repeat(1_333) + "表");
    expect(table.notes.map((note) => note.id)).toEqual(Array.from({ length: 100 }, (_, index) => `f${index}`));
  });

  it.each(["significant digits", "decimal places", "magnitude"] as const)("enforces the ordered score's %s boundary", (limit) => {
    const at = { "significant digits": "1.23456789012345", "decimal places": "0.000000000000001", magnitude: "1000000000" };
    const past = { "significant digits": "1.234567890123456", "decimal places": "0.0000000000000001", magnitude: "1000000001" };
    const ordered = (score: string) => jats({ head: [["", "-2 mg (N = 71)", "0 mg (N = 71)", `${score} mg (N = 71)`]],
      bodies: [[["Events", "11/71", "22/71", "33/71"]]] });
    expect(ordered(at[limit]).tables[0]!.facts.some((fact) => fact.metric === "ordered_score_statistic")).toBe(true);
    const result = ordered(past[limit]);
    expect(result.status).toBe("incomplete");
    expect(result.tables[0]!.refusals).toContainEqual(expect.objectContaining({ reason: "computation_limit",
      detail: "magnitude_limit", metric: "ordered_score_statistic" }));
  });

  it("delivers the exact score fraction through 64 denominator digits and its decimal beyond that", () => {
    // 41 events in 576 and 608 people: C(576, 41) has 64 digits, C(608, 41) has 65.
    const estimate = (total: number) => jats({
      head: [["", "0 mg (N = 2)", "1 mg (N = 3)", `2 mg (N = ${total - 5})`]],
      bodies: [[["Events", "1/2", "1/3", `39/${total - 5}`]]],
    }).tables[0]!.facts.find((fact) => fact.method === "exact_conditional_cochran_armitage");
    expect(estimate(576)?.exact?.split("/")[1]).toBe("1046174001226196302862563136744306813493342074820317196529556160");
    const omitted = estimate(608);
    expect(omitted?.p_value).toEqual(expect.any(Number));
    expect(omitted?.exact).toBeUndefined();
  });

  it("counts multibyte index entries in bytes and reports the number left out", () => {
    const label = "表".repeat(210);
    const document = jats(...Array.from({ length: 8 }, () => ({ ...grid(1, 1), label })));
    const [page] = planTableFactsDelivery({ document, block_ids: ["b"], segments: [{ cost: 350, block_index: 0,
      completes_block: true }], first_page_budget: PAGE_BUDGET, page_budget: PAGE_BUDGET });
    const entries = page!.payload.index!;
    expect(entries.length).toBeGreaterThan(0);
    expect(Buffer.byteLength(JSON.stringify(entries))).toBeLessThanOrEqual(2_000);
    expect(Buffer.byteLength(JSON.stringify([...entries, entries[0]]))).toBeGreaterThan(2_000);
    expect(page!.payload.index_more).toBe(8 - entries.length);
  });
});
