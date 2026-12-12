/**
 * W48 points 2.1, 2.2 and 5.3 for HTML: the tables of an admitted HTML page, bound to the admitted article by markup,
 * through the parser and through the real candidate route (mocked fetches). Every page, table and number is invented.
 */
import { okEnvelope } from "@askrigor/contracts";
import { describe, expect, it, vi } from "vitest";

import { htmlFragmentIdentifiesArticle } from "../packages/sources/src/candidate-full-text.js";
import type { FrozenArticleIdentity } from "../packages/sources/src/full-text-admission.js";
import { acquireOpenFullText, type AcquireOpenFullTextRuntime } from "../packages/sources/src/open-full-text.js";
import { buildHtmlTableFacts, type TableFactsDocument } from "../packages/sources/src/publisher-table-facts.js";
import { TABLE_LIMITS } from "../packages/sources/src/publisher-table-index.js";
import { syntheticPdf, syntheticArticleText } from "./helpers/synthetic-full-text.js";
import { htmlFromTableWrap, htmlPage, SOURCE, tableWrap } from "./helpers/table-facts-fixtures.js";

const DOI = "10.1234/table.facts";
const TITLE = "Synthetic table facts study";
const IDENTITY: FrozenArticleIdentity = { doi: DOI, title: TITLE, title_variants: [TITLE] };
const HTML_SOURCE = { ...SOURCE, format: "html_text" } as const;
const twoGroups = (label: string) => htmlFromTableWrap(tableWrap({ label, caption: `Synthetic outcomes ${label}.`,
  head: [["", "Group A (N = 137)", "Group B (N = 149)"]], bodies: [[["Outcome", "37 (27.0%)", "19 (12.8%)"]]] }));
const read = (html: string, embedded = false): TableFactsDocument => buildHtmlTableFacts(html, HTML_SOURCE,
  { embedded, identifies: (fragment) => htmlFragmentIdentifiesArticle(IDENTITY, fragment) });
const statusSum = (document: TableFactsDocument) => Object.values(document.statuses).reduce((sum, count) => sum + count, 0);
const byCaption = (document: TableFactsDocument, caption: string) =>
  document.tables.find((table) => table.caption?.includes(caption))!;

describe("HTML tables bound to the admitted article", () => {
  it("checks the article limit before reading identity, and counts every table when binding stops", () => {
    const limit = TABLE_LIMITS.htmlArticlesPerPage;
    const identifies = vi.fn(() => true);
    const page = (depth: number) => "<article>".repeat(depth) + twoGroups("Inner") + "</article>".repeat(depth)
      + twoGroups("Outside");
    buildHtmlTableFacts(page(limit), HTML_SOURCE, { embedded: false, identifies });
    expect(identifies).toHaveBeenCalledTimes(1);
    identifies.mockClear();
    const start = performance.now();
    const document = buildHtmlTableFacts(page(limit + 1), HTML_SOURCE, { embedded: false, identifies });
    expect(performance.now() - start).toBeLessThan(2_000);
    expect(identifies).not.toHaveBeenCalled();
    expect(document).toMatchObject({ status: "incomplete", tables_found: 2, statuses: { refused: 2 }, facts_total: 0 });
    for (const table of document.tables) expect(table).toMatchObject({
      reason: "article_table_binding_unestablished", detail: "article_binding_limit", facts: [],
    });
  });

  it("reads the article's tables and refuses those in regions the text extractor leaves out", () => {
    const document = read(htmlPage({ tables: [twoGroups("Table 1")],
      before: `<nav>${twoGroups("Table N")}</nav>`,
      after: `<footer>${twoGroups("Table F")}</footer><div hidden>${twoGroups("Table H")}</div>` +
        `<div style="display: none">${twoGroups("Table S")}</div><aside aria-hidden="true">${twoGroups("Table R")}</aside>` }));
    expect(document.tables_found).toBe(6);
    expect(statusSum(document)).toBe(6);
    expect(byCaption(document, "Table 1").status).toBe("facts_computed");
    for (const caption of ["Table N", "Table F", "Table H", "Table S", "Table R"]) {
      expect(byCaption(document, caption)).toMatchObject({ status: "refused", reason: "article_table_binding_unestablished",
        detail: "outside_admitted_text", facts: [] });
    }
  });

  it("in a page with several articles, keeps only the tables inside the one whose markup is the admitted article's", () => {
    const other = `<article><h1>Synthetic unrelated note</h1><p>Another invented item.</p>${twoGroups("Table X")}</article>`;
    const document = read(htmlPage({ tables: [twoGroups("Table 1")], after: other }));
    expect(byCaption(document, "Table 1").status).toBe("facts_computed");
    expect(byCaption(document, "Table X")).toMatchObject({ status: "refused", reason: "article_table_binding_unestablished",
      detail: "outside_admitted_article" });
    // With two articles and neither identified, or both, no table is bound.
    const twins = read(`<!DOCTYPE html><html><body><article><p>One</p>${twoGroups("Table 1")}</article>` +
      `<article><p>Two</p>${twoGroups("Table 2")}</article></body></html>`);
    expect(twins.tables.map((table) => table.detail)).toEqual(["article_element_not_identified", "article_element_not_identified"]);
    const both = read(`<!DOCTYPE html><html><body><article><h1>${TITLE}</h1><p>DOI ${DOI}</p>${twoGroups("Table 1")}</article>` +
      `<article><h1>${TITLE}</h1><p>DOI ${DOI}</p>${twoGroups("Table 2")}</article></body></html>`);
    expect(both.tables.map((table) => table.detail)).toEqual(["several_articles_in_page", "several_articles_in_page"]);
  });

  it("with one article element, refuses visible tables outside it: an aside, a div, a section", () => {
    const document = read(htmlPage({ tables: [twoGroups("Table 1")],
      before: `<div class="banner">${twoGroups("Table D")}</div>`,
      after: `<aside><h2>Related</h2>${twoGroups("Table X")}</aside><section>${twoGroups("Table Y")}</section>` }));
    expect(document.tables_found).toBe(4);
    expect(statusSum(document)).toBe(4);
    expect(byCaption(document, "Table 1").status).toBe("facts_computed");
    for (const caption of ["Table D", "Table X", "Table Y"]) {
      expect(byCaption(document, caption)).toMatchObject({ status: "refused", reason: "article_table_binding_unestablished",
        detail: "outside_admitted_article", facts: [] });
    }
    expect(document.facts_total).toBe(byCaption(document, "Table 1").facts.length);
  });

  it("binds only the enclosing paper's tables and excludes nested article text from its identity", () => {
    const related = `<aside><article>${twoGroups("Related")}</article></aside>`;
    const document = read(htmlPage({ tables: [twoGroups("Before"), related, twoGroups("After")] }));
    expect(document.tables.map((table) => table.status)).toEqual(["facts_computed", "refused", "facts_computed"]);
    expect(byCaption(document, "Related")).toMatchObject({ detail: "outside_admitted_article", facts: [] });

    const identityOnlyInChild = read(`<article>${twoGroups("Outer")}<article><h1>${TITLE}</h1>` +
      `<p>DOI ${DOI}</p>${twoGroups("Related")}</article></article>`);
    expect(identityOnlyInChild.tables.map((table) => table.detail)).toEqual([
      "article_element_not_identified", "article_element_not_identified",
    ]);
  });

  it("binds no table when markup shows no admitted article: no article element, or one that does not identify it", () => {
    const bare = `<!DOCTYPE html><html><head><meta name="citation_title" content="${TITLE}">` +
      `<meta name="citation_doi" content="${DOI}"></head><body><h1>${TITLE}</h1><p>DOI ${DOI}</p>` +
      `<div>${twoGroups("Table 1")}</div><aside>${twoGroups("Table X")}</aside></body></html>`;
    const none = read(bare);
    expect(none.tables_found).toBe(2);
    for (const table of none.tables) {
      expect(table).toMatchObject({ status: "refused", reason: "article_table_binding_unestablished",
        detail: "no_article_element", facts: [] });
    }
    expect(none.facts_total).toBe(0);
    // The page names the paper outside its one article element, so the element alone does not identify it.
    const outside = read(bare.replace(`<div>${twoGroups("Table 1")}</div>`, `<article><p>Body only.</p>${twoGroups("Table 1")}</article>`));
    expect(outside.tables.map((table) => table.detail)).toEqual(["article_element_not_identified", "article_element_not_identified"]);
  });

  it("binds no table when the admitted text was one embedded block of the page", () => {
    const document = read(htmlPage({ tables: [twoGroups("Table 1")] }), true);
    expect(document.tables[0]).toMatchObject({ status: "refused", reason: "article_table_binding_unestablished",
      detail: "admitted_text_is_an_embedded_block" });
  });

  it("keeps a nested table as a table of its own, a table caption, in-page footnote links and unlinked superscripts", () => {
    const nested = "<table><caption>Table 2 Outer.</caption><tbody><tr><td>Outer</td><td>" +
      "<table><tbody><tr><td>Inner</td><td>3/9</td></tr></tbody></table></td></tr></tbody></table>";
    const footnoted = "<table><caption>Table 3 Notes.</caption><thead><tr><th></th><th>Group A (N = 137)</th>" +
      "<th>Group B (N = 149)</th></tr></thead><tbody><tr><td>Outcome</td><td>37 (27.0%)<sup><a href=\"#n1\">a</a></sup></td>" +
      "<td>19 (12.8%)</td></tr></tbody></table><p id=\"n1\">a Synthetic note.</p>";
    const unlinked = "<table><caption>Table 4 Marks.</caption><thead><tr><th></th><th>Group A (N = 137)</th>" +
      "<th>Group B (N = 149)</th></tr></thead><tbody><tr><td>Outcome</td><td>37 (27.0%)<sup>2</sup></td>" +
      "<td>19 (12.8%)</td></tr></tbody></table>";
    const document = read(htmlPage({ tables: [nested, footnoted, unlinked] }));
    const outer = byCaption(document, "Table 2");
    const inner = document.tables.find((table) => table.nested_in === outer.table_id)!;
    expect(inner.cells.map((cell) => cell.text)).toEqual(["Inner", "3/9"]);
    expect(outer.cells.map((cell) => cell.text)).toEqual(["Outer", ""]);
    const notes = byCaption(document, "Table 3");
    expect(notes.status).toBe("facts_computed");
    expect(notes.cells.find((cell) => cell.text.startsWith("37"))?.footnotes).toEqual(["n1"]);
    expect(notes.notes).toEqual([{ id: "n1", text: "a Synthetic note." }]);
    expect(byCaption(document, "Table 4").refusals.some((refusal) => refusal.cell_form === "unlinked_superscript")).toBe(true);
    expect(new Set(document.tables.map((table) => table.table_id)).size).toBe(document.tables.length);
  });
});

describe("HTML tables through the real candidate route", () => {
  const URL = "https://journal.example.org/articles/synthetic-table-facts";
  function runtime(page: { bytes: Uint8Array; contentType: string }, tableFacts: boolean): AcquireOpenFullTextRuntime {
    return {
      searchEuropePmc: vi.fn(async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
        accessStatus: "complete", returned: 1, pagination: { exhausted: true }, data: [{ source: "MED", id: "9990002",
          pmid: "9990002", doi: DOI, title: TITLE, authors: ["Fixtureauthor A"], year: "2026" }] })),
      unpaywallRuntime: { resolve: vi.fn(async () => okEnvelope({ provider: "unpaywall",
        recordType: "open_access_location_resolution", accessStatus: "metadata_only", returned: 1,
        pagination: { exhausted: true }, data: { doi: DOI, title: TITLE, is_oa: false, oa_status: "closed",
          full_text_lead_status: "no_open_location_found", oa_locations: [] } })) },
      candidateRuntime: { fetchDocument: vi.fn(async (url: string) => ({ finalUrl: url, ...page })),
        now: () => new Date("2026-12-10T00:00:00Z") },
      ...(tableFacts ? { tableFacts: true } : {})
    } as AcquireOpenFullTextRuntime;
  }
  const html = htmlPage({ tables: [twoGroups("Table 1"), twoGroups("Table 2")], after: `<footer>${twoGroups("Table F")}</footer>` });
  const page = { bytes: new TextEncoder().encode(html), contentType: "text/html; charset=utf-8" };

  it("gives an admitted HTML copy its tables' facts with the copy's source class, each tied to its caption's block", async () => {
    const result = await acquireOpenFullText({ doi: DOI, candidate_urls: [{ url: URL }] }, undefined, runtime(page, true));
    expect(result.data?.outcome).toBe("full_text_indexed");
    const facts = result.data!.table_facts!;
    const index = result.data!.document_index!;
    expect(facts).toMatchObject({ version: "table_facts/1", status: "complete", format: "html_text", url: URL,
      content_sha256: index.source.content_sha256, source_class: result.data!.candidates![0]!.source_class, tables_found: 3 });
    expect(facts.statuses).toMatchObject({ facts_computed: 2, refused: 1 });
    for (const label of ["Table 1", "Table 2"]) {
      const table = byCaption(facts, label);
      const block = index.blocks.find((candidate) => candidate.block_id === table.anchor_block_id);
      expect(block?.text).toContain(`${label} Synthetic outcomes ${label}.`);
    }
    // The source text is the copy's, as today.
    const off = await acquireOpenFullText({ doi: DOI, candidate_urls: [{ url: URL }] }, undefined, runtime(page, false));
    expect(off.data!.document_index).toEqual(index);
    expect(off.data).not.toHaveProperty("table_facts");
    expect(JSON.stringify(off)).not.toContain("<table");
  });

  it("gives a PDF copy markup_unavailable and no table", async () => {
    const pdf = { bytes: syntheticPdf(syntheticArticleText(`${TITLE}\nDOI ${DOI}`)), contentType: "application/pdf" };
    const result = await acquireOpenFullText({ doi: DOI, candidate_urls: [{ url: URL }] }, undefined, runtime(pdf, true));
    expect(result.data?.outcome).toBe("full_text_indexed");
    expect(result.data!.document_index!.source.format).not.toBe("html_text");
    expect(result.data!.table_facts).toMatchObject({ status: "unavailable", reason: "markup_unavailable", tables: [] });
  });
});
