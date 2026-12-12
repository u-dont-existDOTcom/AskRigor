import { describe, expect, it, vi } from "vitest";

import {
  buildHtmlTableFacts, buildJatsTableFacts, TABLE_FACT_LIMITS,
} from "../packages/sources/src/publisher-table-facts.js";
import { EXACT_ODDS_RATIO_SUPPORT_LIMIT, EXACT_TREND_WORK_LIMIT } from "../packages/sources/src/publisher-table-statistics.js";
import { htmlFromTableWrap, htmlPage, jatsArticle, SOURCE, tableWrap, type TableSpec } from "./helpers/table-facts-fixtures.js";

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
    expect(EXACT_TREND_WORK_LIMIT).toBe(2_000_000);
    expect(EXACT_ODDS_RATIO_SUPPORT_LIMIT).toBe(1_000_000);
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

});
