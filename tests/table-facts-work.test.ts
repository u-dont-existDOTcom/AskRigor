import * as parse5 from "parse5";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as readers from "../packages/sources/src/publisher-table-facts.js";
import { htmlDocumentTree } from "../packages/sources/src/publisher-table-index.js";
import * as statistics from "../packages/sources/src/publisher-table-statistics.js";
import { TABLE_LIMITS, TABLE_WORK_STEPS, TableWork, TableWorkLimit } from "../packages/sources/src/publisher-table-work.js";
import { readHtml, readJats, type Page } from "./helpers/table-facts-acquire.js";
import { htmlPage, jatsArticle, SOURCE, tableWrap, turned, type TableSpec } from "./helpers/table-facts-fixtures.js";

vi.mock("parse5", async (importOriginal) => {
  const actual = await importOriginal<typeof import("parse5")>();
  return { ...actual, parse: vi.fn(actual.parse) };
});

afterEach(() => vi.restoreAllMocks());

describe("the paper's table work allowance", () => {
  it("reaches the 2,000-fact limit for 1,000 rows below one sized spanning header", () => {
    const table = tableWrap({ label: "Table 1",
      head: [["", { text: "All (N = 286)", colspan: 2 }], ["", "Group A (N = 137)", "Group B (N = 149)"]],
      bodies: [Array.from({ length: 1_000 }, (_, row) => {
        const a = 20 + row % 50;
        const b = 15 + row % 40;
        return [`Outcome ${row}`, `${a} (${(100 * a / 137).toFixed(1)}%)`, `${b} (${(100 * b / 149).toFixed(1)}%)`];
      })] });
    const document = readers.buildJatsTableFacts(jatsArticle({ tables: [table] }), SOURCE);
    expect(document.tables[0]).toMatchObject({ status: "limit_reached", detail: "facts_per_table" });
    expect(document.facts_total).toBe(2_000);
  });

  it("accepts the last paper step and refuses the next one", () => {
    expect(TABLE_WORK_STEPS).toBe(2_500_000);
    const work = new TableWork();
    work.step(TABLE_WORK_STEPS);
    expect(() => work.step()).toThrow("document_work");
  });

  it("checks the HTML size and nesting boundaries before constructing the tree", () => {
    const parse = vi.mocked(parse5.parse);
    parse.mockClear();
    expect(TABLE_LIMITS).toMatchObject({ htmlCharacters: 1_048_576, htmlDepth: 128 });
    const doc = (layers: number) => "<html><head></head><body>" + "<section>".repeat(layers) +
      '<p title="</section>">Quoted markup</p><!-- </section> -->' + "</section>".repeat(layers) + "</body></html>";
    const atDepth = doc(125);
    htmlDocumentTree(atDepth.padEnd(TABLE_LIMITS.htmlCharacters), new TableWork());
    expect(parse).toHaveBeenCalledTimes(1);
    expect(() => htmlDocumentTree(doc(126), new TableWork())).toThrow("html_depth");
    expect(() => htmlDocumentTree(atDepth.padEnd(TABLE_LIMITS.htmlCharacters + 1), new TableWork())).toThrow("html_size");
    expect(parse).toHaveBeenCalledTimes(1);
  });

  it("never starts an exact odds ratio after the last fact slot is filled", () => {
    const exact = vi.spyOn(statistics, "exactConditionalOddsRatioInterval");
    const table = tableWrap({ head: [["", "A (N = 23)", "B (N = 31)"]],
      bodies: [Array.from({ length: 500 }, () => ["Event", "3 (13%)", "5 (16%)"])] });
    const document = readers.buildJatsTableFacts(jatsArticle({ tables: [table] }), SOURCE);
    expect(document.tables[0]).toMatchObject({ status: "limit_reached", detail: "facts_per_table" });
    expect(document.facts_total).toBe(2_000);
    expect(exact).not.toHaveBeenCalled();
  });

  it("returns the paper incomplete if HTML is too deeply nested for the table parser", async () => {
    const nested = "<section>".repeat(129) + "Appendix" + "</section>".repeat(129);
    const pages = await readHtml(htmlPage({ tables: [], after: nested }), true);
    expect(pages[0]!.table_facts!.document).toMatchObject({ status: "incomplete", reason: "computation_limit" });
    expect(pages.at(-1)!.coverage_receipt.exhausted).toBe(true);
  });

  it("returns the paper incomplete if HTML exceeds the table parser's size allowance", async () => {
    const html = htmlPage({ tables: [], after: "<!--" + " ".repeat(1_048_576) + "-->" });
    const pages = await readHtml(html, true);
    expect(pages[0]!.table_facts!.document).toMatchObject({ status: "incomplete", reason: "computation_limit" });
  });
});

const buildJats = readers.buildJatsTableFacts;
const summary = (pages: Page[]) => pages[0]!.table_facts!.document;

async function readTimedJats(xml: string, steps?: number) {
  if (steps !== undefined) {
    vi.spyOn(readers, "buildJatsTableFacts").mockImplementationOnce((markup, source, work, blocks) => {
      expect(work).toBeInstanceOf(TableWork);
      work!.step(TABLE_WORK_STEPS - steps);
      return buildJats(markup, source, work, blocks);
    });
  }
  let elapsed = Infinity;
  const pages = await readJats(xml, true, (_page, ms) => { elapsed = ms; });
  expect(pages.at(-1)?.coverage_receipt.exhausted).toBe(true);
  // The clock only checks for a local timing regression. The work counter determines the result.
  expect(elapsed).toBeLessThan(5_000);
  return pages;
}

describe("table-step limits through acquire and continue", () => {
  it.each([200, 1_000, 1_999])("reads an ordinary ten-column table with %i body rows", async (height) => {
    const row = Array.from({ length: 10 }, (_, i) => String(61 + i));
    const head = [row.map((_, i) => `Column ${String.fromCharCode(65 + i)}`)];
    const table = tableWrap({ head, bodies: [Array.from({ length: height }, () => row)] });
    const pages = await readTimedJats(jatsArticle({ tables: [table] }));
    expect(summary(pages)).toMatchObject({ tables_found: 1, status: "complete", statuses: { no_fact_allowed: 1 } });
  });

  const spans = (height: number): TableSpec => ({
    bodies: [Array.from({ length: height }, () => Array.from({ length: 4 }, () => ({ text: "18", colspan: 4 })))],
  });
  const headers = (height: number): TableSpec => ({
    bodies: [Array.from({ length: height }, () => Array.from({ length: 3 }, () => ({ text: "例", th: true })))],
  });
  const sparse = (height: number): TableSpec => ({
    head: [["", "A (N = 37)", "B (N = 37)"]],
    bodies: [Array.from({ length: height }, (_, i) => [`Row ${i}`, "3/37", "33/37"])],
  });
  const rowGroups: TableSpec = turned({ head: [["", ...Array.from({ length: 16 }, (_, i) => `Group ${i} (N = 37)`)]],
    bodies: [[["イベント", ...Array.from({ length: 16 }, (_, i) => `${i + 1}/37`)]]] });

  it.each([
    ["four spanning cells, six rows", spans(6), 2_800],
    ["four spanning cells, twelve rows", spans(12), 4_000],
    ["four spanning cells, twenty-four rows", spans(24), 6_000],
    ["all header cells, twelve rows", headers(12), 3_500],
    ["all header cells, sixteen rows", headers(16), 4_000],
    ["one exact odds ratio", sparse(1), 4_000, true],
    ["exact odds ratios in three rows", sparse(3), 6_000, true],
    ["exact odds ratios in six rows", sparse(6), 9_000, true],
    ["exact odds ratios in twelve rows", sparse(12), 12_000, true],
    ["groups as rows", rowGroups, 4_000],
  ] as const)("reports the shared limit for %s", async (_shape, spec, steps, duringExact = false) => {
    const exact = vi.spyOn(statistics, "exactConditionalOddsRatioInterval");
    const table = tableWrap(spec);
    const pages = await readTimedJats(jatsArticle({ tables: [table] }), steps);
    if (duringExact) expect(exact.mock.results.at(-1)).toMatchObject({ type: "throw", value: expect.any(TableWorkLimit) });
    expect(summary(pages)).toMatchObject({ tables_found: 1, status: "incomplete", statuses: { limit_reached: 1 } });
    expect(pages.flatMap((page) => page.table_facts!.tables)).toContainEqual(expect.objectContaining({
      status: "limit_reached", reason: "computation_limit", detail: "document_work",
    }));
  });

  it.each([129, 145])("rejects a bounded HTML depth probe at %i nested elements", async (depth) => {
    const markup = "<div>".repeat(depth) + "Appendix" + "</div>".repeat(depth);
    let elapsed = Infinity;
    const pages = await readHtml(htmlPage({ tables: [], after: markup }), true, (_page, ms) => { elapsed = ms; });
    expect(elapsed).toBeLessThan(5_000);
    expect(pages.at(-1)?.coverage_receipt.exhausted).toBe(true);
    expect(summary(pages)).toMatchObject({ status: "incomplete", reason: "computation_limit" });
  });

  it("keeps the first table's facts when the next table exhausts the same allowance", async () => {
    const table = tableWrap(sparse(1));
    class MeasuredWork extends TableWork {
      used = 0;
      override step(units = 1) {
        super.step(units);
        this.used += units;
      }
    }
    const work = new MeasuredWork();
    const xml = jatsArticle({ tables: [table] });
    const single = buildJats(xml, SOURCE, work);
    expect(single.tables[0]!.status).toBe("facts_computed");
    // Enough for one complete table plus discovery of the second, short of two exact calculations.
    const steps = Math.ceil(work.used * 1.25);
    const together = await readTimedJats(jatsArticle({ tables: [table, table] }), steps);
    expect(summary(together)).toMatchObject({ status: "incomplete", statuses: { facts_computed: 1, limit_reached: 1 } });
    const tables = together.flatMap((page) => page.table_facts!.tables);
    expect(tables[0]).toMatchObject({ order: 1, status: "facts_computed", facts: single.facts_total,
      anchor_block_id: expect.any(String) });
    const keptTable = tables[0]!;
    expect(together.flatMap((page) => page.blocks).find((block) => "anchor_block_id" in keptTable &&
      block.block_id === keptTable.anchor_block_id)?.text)
      .toBe(single.tables[0]!.block_text);
    const kept = together.flatMap((page) => page.table_facts!.facts).filter((fact) => fact.table_id === tables[0]!.table_id);
    expect(kept.map((fact) => fact.metric)).toEqual(single.tables[0]!.facts.map((fact) => fact.metric));
    expect(tables[1]).toMatchObject({ table_id: expect.stringMatching(/^tbl_002_/u), status: "limit_reached",
      reason: "computation_limit", detail: "document_work" });
  });
});
