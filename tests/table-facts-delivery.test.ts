/**
 * W48 points 5.3 and 5.4: how table facts are placed on pages through the real open full-text executor (mocked Europe
 * PMC and candidate fetches). The entries of a table are due on the page that completes its source block and move to
 * later source pages when they do not fit; no page is added after the last source page, so what is still waiting when
 * the text ends is counted and listed as undelivered (output_budget). Every article and table is invented.
 */
import { okEnvelope } from "@askrigor/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createOpenFullTextHandleStore } from "../apps/research-mcp/src/actions/open-full-text-handle-store.js";
import { createOpenFullTextExecutor } from "../apps/research-mcp/src/actions/open-full-text-route.js";
import { planTableFactsDelivery, tableFactsPageSchema } from "../apps/research-mcp/src/actions/table-facts-delivery.js";
import { fetchEuropePmcFullText } from "../packages/sources/src/europe-pmc-full-text.js";
import { acquireOpenFullText } from "../packages/sources/src/open-full-text.js";
import { buildJatsTableFacts } from "../packages/sources/src/publisher-table-facts.js";
import {
  countedPageBytes, htmlPage, jatsArticle, PAGE_BUDGET, SOURCE, tableWrap
} from "./helpers/table-facts-fixtures.js";

const DOI = "10.1234/table.facts";
const TITLE = "Synthetic table facts study";

interface Delivery {
  page: number; pages: number; tables_delivered: number; tables_remaining: number; facts_delivered: number;
  facts_remaining: number; refusals_delivered: number; refusals_remaining: number; undeliverable_facts: number;
  undeliverable_refusals: number;
}
interface Page {
  blocks: Array<{ block_id: string; segment_number: number; text: string }>;
  coverage_receipt: { document_handle: string; exhausted: boolean; source_content_sha256: string };
  table_facts?: {
    document: { facts_total: number; refusals_total: number; tables_found: number };
    delivery: Delivery;
    index?: Array<{ order: number; page?: number; output_budget?: true }>;
    tables: Array<{ table_id: string; order: number; cells_omitted?: string }>;
    facts: Array<{ fact_id: string; table_id: string }>;
    refusals: Array<{ table_id: string }>;
    undelivered?: Array<{ table_id: string; reason: string; table_entry: boolean; facts: number; refusals: number }>;
  };
}

afterEach(() => { vi.unstubAllGlobals(); });

async function readJats(xml: string, tableFacts: boolean): Promise<Page[]> {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(xml)));
  const envelope = await fetchEuropePmcFullText("PMC1234567");
  vi.unstubAllGlobals();
  const executor = createOpenFullTextExecutor({ store: createOpenFullTextHandleStore({ maxEntries: 8 }),
    tableFactsSwitchOn: () => true,
    acquire: (input, _config, injected) => acquireOpenFullText(input, undefined, { ...injected,
      fetchEuropePmcFullText: async () => envelope,
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
        pagination: { exhausted: true }, returned: 1, accessStatus: "complete",
        data: [{ source: "PMC", id: "PMC1234567", pmcid: "PMC1234567" }] }) as never }) });
  return readAll(executor, { pmcid: "PMC1234567" }, tableFacts);
}

async function readHtml(html: string, tableFacts: boolean): Promise<Page[]> {
  const executor = createOpenFullTextExecutor({ store: createOpenFullTextHandleStore({ maxEntries: 8 }),
    tableFactsSwitchOn: () => true,
    acquire: (input, config, injected) => acquireOpenFullText(input, config, { ...injected,
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
        pagination: { exhausted: true }, returned: 1, accessStatus: "complete", data: [{ source: "MED", id: "9990003",
          pmid: "9990003", doi: DOI, title: TITLE, authors: ["Fixtureauthor A"], year: "2026" }] }) as never,
      unpaywallRuntime: { resolve: async () => okEnvelope({ provider: "unpaywall",
        recordType: "open_access_location_resolution", accessStatus: "metadata_only", returned: 1,
        pagination: { exhausted: true }, data: { doi: DOI, title: TITLE, is_oa: false, oa_status: "closed",
          full_text_lead_status: "no_open_location_found", oa_locations: [] } }) } as never,
      candidateRuntime: { fetchDocument: async (url: string) => ({ finalUrl: url, contentType: "text/html",
        bytes: new TextEncoder().encode(html) }) } }) });
  return readAll(executor, { doi: DOI, candidate_urls: [{ url: "https://journal.example.org/articles/synthetic" }] },
    tableFacts);
}

async function readAll(executor: ReturnType<typeof createOpenFullTextExecutor>, input: Record<string, unknown>,
  tableFacts: boolean): Promise<Page[]> {
  const first = await executor.acquire(input as never, tableFacts ? { tableFacts: true } : undefined) as unknown as Page;
  const pages = [first];
  while (!pages[pages.length - 1]!.coverage_receipt.exhausted) {
    pages.push(await executor.continue({ document_handle: first.coverage_receipt.document_handle }) as unknown as Page);
  }
  return pages;
}

/** What every delivery must hold, whatever fits: the counts add up and every page stays inside its budget. */
function expectAccounted(pages: Page[], off: Page[]): Delivery {
  const sourceText = (list: Page[]) => list.flatMap((page) => page.blocks.map((block) =>
    [block.block_id, block.segment_number, block.text]));
  expect(sourceText(pages)).toEqual(sourceText(off));
  expect(pages[pages.length - 1]!.coverage_receipt.source_content_sha256).toBe(off[0]!.coverage_receipt.source_content_sha256);
  pages.forEach((page, index) => {
    expect(countedPageBytes(page as unknown as Record<string, unknown>, index === 0)).toBeLessThanOrEqual(PAGE_BUDGET);
    expect(tableFactsPageSchema.safeParse(page.table_facts).success).toBe(true);
  });
  // Today's pages, counted the same way, stay inside the same budget: the check counts what the route counts.
  off.forEach((page, index) => {
    expect(countedPageBytes(page as unknown as Record<string, unknown>, index === 0)).toBeLessThanOrEqual(PAGE_BUDGET);
  });
  const facts = pages.flatMap((page) => page.table_facts!.facts.map((fact) => fact.fact_id));
  expect(new Set(facts).size).toBe(facts.length);
  const summary = pages[0]!.table_facts!.document;
  const last = pages[pages.length - 1]!.table_facts!;
  expect(last.delivery.facts_delivered).toBe(facts.length);
  expect(last.delivery.facts_delivered + last.delivery.undeliverable_facts).toBe(summary.facts_total);
  expect(last.delivery.facts_remaining).toBe(last.delivery.undeliverable_facts);
  const refusals = pages.flatMap((page) => page.table_facts!.refusals).length;
  expect(refusals + last.delivery.undeliverable_refusals).toBe(summary.refusals_total);
  // The undelivered list names each table with entries left, with the same counts; the index flags the same tables.
  const listed = last.undelivered ?? [];
  expect(listed.reduce((sum, entry) => sum + entry.facts, 0)).toBe(last.delivery.undeliverable_facts);
  expect(listed.reduce((sum, entry) => sum + entry.refusals, 0)).toBe(last.delivery.undeliverable_refusals);
  expect(listed.filter((entry) => entry.table_entry).length).toBe(last.delivery.tables_remaining);
  for (const entry of listed) expect(entry.reason).toBe("output_budget");
  const flagged = (pages[0]!.table_facts!.index ?? []).filter((entry) => entry.output_budget === true).length;
  const indexed = pages[0]!.table_facts!.index?.length ?? 0;
  if (indexed === summary.tables_found) expect(flagged).toBe(listed.length);
  return last.delivery;
}

const threeGroups = (index: number, caption = true) => tableWrap({ label: `Table ${index}`,
  ...(caption ? { caption: `Synthetic outcomes ${index}.` } : {}),
  head: [["", "Group A (N = 137)", "Group B (N = 149)", "Group C (N = 141)"]],
  bodies: [Array.from({ length: 10 }, (_, row) => [`Outcome ${row}`, `${10 + row} (${(100 * (10 + row) / 137).toFixed(1)}%)`,
    `${8 + row} (${(100 * (8 + row) / 149).toFixed(1)}%)`, `${12 + row} (${(100 * (12 + row) / 141).toFixed(1)}%)`])] });
const SIX = Array.from({ length: 6 }, (_, index) => threeGroups(index + 1));
const discussion = (paragraphs: number) => `<sec><title>Discussion</title>${Array.from({ length: paragraphs },
  (_, index) => `<p>Synthetic discussion paragraph ${index} with some invented words about the invented tables.</p>`).join("")}</sec>`;

describe("table facts on pages, through the real executor", () => {
  it("delivers every fact when the tables are followed by enough text", async () => {
    const xml = jatsArticle({ tables: SIX, bodyRepeat: 4 }).replace("</body>", `${discussion(40)}</body>`);
    const pages = await readJats(xml, true);
    const delivery = expectAccounted(pages, await readJats(xml, false));
    expect(delivery).toMatchObject({ undeliverable_facts: 0, undeliverable_refusals: 0, facts_remaining: 0, tables_remaining: 0 });
    expect(pages[pages.length - 1]!.table_facts!.undelivered).toBeUndefined();
  });

  it.each([
    ["at the end of the text", jatsArticle({ tables: SIX, bodyRepeat: 4 })],
    ["in a JATS floats-group", jatsArticle({ tables: [], floats: `<floats-group>${SIX.join("")}</floats-group>`, bodyRepeat: 4 })]
  ])("counts and names what cannot be delivered when the tables are %s", async (_name, xml) => {
    const pages = await readJats(xml, true);
    const delivery = expectAccounted(pages, await readJats(xml, false));
    // 6 tables of 10 rows and 3 groups: each row gives 3 percentage checks, 3 Wilson intervals and 3 pairs of 3 effects.
    expect(pages[0]!.table_facts!.document.facts_total).toBe(6 * 10 * (3 + 3 + 3 * 3));
    // No page is added after the last source page (an open question for the owner): what is still due there stays
    // undelivered, counted, and never shown as delivered.
    expect(delivery.undeliverable_facts).toBeGreaterThan(0);
    expect(delivery.facts_delivered).toBeGreaterThan(0);
    expect(pages[pages.length - 1]!.coverage_receipt.exhausted).toBe(true);
  });

  it("counts what cannot be delivered for HTML tables with no caption, which have no source block", async () => {
    const uncaptioned = Array.from({ length: 12 }, (_, index) => `<table><thead><tr><th></th>` +
      `<th>Group A (N = ${130 + index})</th><th>Group B (N = 149)</th><th>Group C (N = 141)</th></tr></thead><tbody>` +
      Array.from({ length: 6 }, (_, row) => `<tr><td>Outcome ${row}</td><td>${10 + row}/${130 + index}</td>` +
        `<td>${12 + row}/149</td><td>${9 + row}/141</td></tr>`).join("") + "</tbody></table>");
    const html = htmlPage({ tables: uncaptioned, bodyRepeat: 6 });
    const pages = await readHtml(html, true);
    const delivery = expectAccounted(pages, await readHtml(html, false));
    expect(pages[0]!.table_facts!.document.tables_found).toBe(12);
    expect(delivery.undeliverable_facts).toBeGreaterThan(0);
    // Every table's entries are due after the last source page, so only the last page carries any.
    for (const page of pages.slice(0, -1)) expect(page.table_facts!.facts).toEqual([]);
  });

  it("gives each page the room its own segments leave, not the room the document's longest segment leaves", async () => {
    // One paragraph of 25,200 CJK characters: its 10,000-character segments take about 30 KB of a 34 KB page. The tables
    // come after it, followed by short paragraphs, so the pages that carry them have far more room.
    const xml = jatsArticle({ tables: SIX.slice(0, 3), bodyRepeat: 2 })
      .replace("<sec><title>Methods</title>", `<sec><title>Methods</title><p>${"表".repeat(25_200)}</p>`)
      .replace("</body>", `${discussion(60)}</body>`);
    const pages = await readJats(xml, true);
    const delivery = expectAccounted(pages, await readJats(xml, false));
    expect(Math.max(...pages.map((page) => Buffer.byteLength(JSON.stringify(page.blocks), "utf8")))).toBeGreaterThan(25_000);
    expect(delivery).toMatchObject({ undeliverable_facts: 0, undeliverable_refusals: 0, tables_remaining: 0 });
    expect(pages.flatMap((page) => page.table_facts!.tables).some((table) => table.cells_omitted !== undefined)).toBe(false);
  });
});

describe("one table the page schema refuses", () => {
  it("fails that table alone and delivers the others", () => {
    const document = buildJatsTableFacts(jatsArticle({ tables: SIX.slice(0, 2) }), SOURCE);
    const broken = { ...document, tables: document.tables.map((table, index) => index === 0
      ? { ...table, facts: table.facts.map((fact, position) => position === 0 ? { ...fact, value: Number.NaN } : fact) }
      : table) };
    const pages = planTableFactsDelivery({ document: broken, block_ids: ["b1"],
      segments: [{ cost: 1_000, block_index: 0, completes_block: true }], first_page_budget: PAGE_BUDGET,
      page_budget: PAGE_BUDGET });
    const payload = pages[0]!.payload;
    expect(payload.document).toMatchObject({ status: "incomplete", statuses: { failed: 1, facts_computed: 1 } });
    expect(payload.document.facts_total).toBe(document.tables[1]!.facts.length);
    const failed = payload.tables.find((table) => table.table_id === document.tables[0]!.table_id);
    expect(failed).toMatchObject({ status: "failed", detail: "processing_error", facts: 0, refusals: 0 });
    expect(payload.facts.every((fact) => fact.table_id === document.tables[1]!.table_id)).toBe(true);
    expect(payload.facts.length + payload.delivery.undeliverable_facts).toBe(document.tables[1]!.facts.length);
  });
});
