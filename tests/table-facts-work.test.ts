import { execFileSync } from "node:child_process";
import * as parse5 from "parse5";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as readers from "../packages/sources/src/publisher-table-facts.js";
import { htmlDocumentTree } from "../packages/sources/src/publisher-table-index.js";
import * as statistics from "../packages/sources/src/publisher-table-statistics.js";
import { TABLE_LIMITS, TABLE_WORK_STEPS, TableWork, TableWorkLimit } from "../packages/sources/src/publisher-table-work.js";
import { readHtml } from "./helpers/table-facts-acquire.js";
import { htmlPage, jatsArticle, SOURCE, tableWrap } from "./helpers/table-facts-fixtures.js";

vi.mock("parse5", async (importOriginal) => {
  const actual = await importOriginal<typeof import("parse5")>();
  return { ...actual, parse: vi.fn(actual.parse) };
});

afterEach(() => vi.restoreAllMocks());

describe("the paper's table work allowance", () => {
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

  it.each([
    '<svg><path d="M0"/></svg>'.repeat(70),
    '<svg><path d="M0"/></svg>'.repeat(130),
    '<p>Paragraph'.repeat(200)
  ])("does not count closed SVG icons or implied paragraph ends as deep nesting", markup => {
    const tree = htmlDocumentTree('<!doctype html><html><body>' + markup + '<table><tr><td>27</td></tr></table></body></html>', new TableWork());
    const html = tree.children.find(node => typeof node !== "string" && node.name === "html");
    if (!html || typeof html === "string") throw new Error("Missing HTML tree");
    const body = html.children.find(node => typeof node !== "string" && node.name === "body");
    if (!body || typeof body === "string") throw new Error("Missing body");
    expect(body.children.some(node => typeof node !== "string" && node.name === "table")).toBe(true);
  });

  it("parses unpaired low surrogates in publisher text and attributes within a bounded time", () => {
    // The tokenizer and the tree parser both receive the page. A child timeout also bounds a synchronous parser hang.
    const script = String.raw`
      import assert from "node:assert/strict";
      import { htmlDocumentTree } from "./packages/sources/src/publisher-table-index.ts";
      import { TableWork } from "./packages/sources/src/publisher-table-work.ts";
      const low = "\uDC00\uDC00";
      const tree = htmlDocumentTree('<html><body><p data-note="before' + low + 'after">before' + low +
        'after</p></body></html>', new TableWork());
      const paragraph = tree.children.find(node => node.name === "html").children
        .find(node => node.name === "body").children.find(node => node.name === "p");
      assert.equal(paragraph.attributes["data-note"], "before" + low + "after");
      assert.equal(paragraph.children.join(""), "before" + low + "after");
      console.log("parsed");
    `;
    expect(execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script],
      { encoding: "utf8", timeout: 30_000 }).trim()).toBe("parsed");
  }, 40_000);

  it("returns the paper incomplete if HTML is too deeply nested for the table parser", async () => {
    const nested = "<section>".repeat(129) + "Appendix" + "</section>".repeat(129);
    const pages = await readHtml(htmlPage({ tables: [], after: nested }), true);
    expect(pages[0]!.table_facts!.index_limit).toBe("The table index is incomplete.");
    expect(pages.at(-1)!.coverage_receipt.exhausted).toBe(true);
  });

  it("returns the paper incomplete if HTML exceeds the table parser's size allowance", async () => {
    const html = htmlPage({ tables: [], after: "<!--" + " ".repeat(1_048_576) + "-->" });
    const pages = await readHtml(html, true);
    expect(pages[0]!.table_facts!.index_limit).toBe("The table index is incomplete.");
  });
});

describe("bounded work on the paper index", () => {
  it("indexes a large ordinary table without running comparison statistics", () => {
    const exact = vi.spyOn(statistics,"exactConditionalOddsRatioInterval");
    const table = tableWrap({head:[["","A","B"]],bodies:[
      Array.from({length:1999},(_,i)=>[String(i),"3/37","33/37"])]});
    const doc = readers.buildJatsTableFacts(jatsArticle({tables:[table]}),SOURCE);
    expect(doc.tables[0]!.cells).toHaveLength(6000);
    expect(doc.facts_total).toBe(0);
    expect(exact).not.toHaveBeenCalled();
  });
});
