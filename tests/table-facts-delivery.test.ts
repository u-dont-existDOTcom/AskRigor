/**
 * W48 points 5.3 and 5.4: how table facts are placed on pages through the real open full-text executor (mocked Europe
 * PMC and candidate fetches). The entries of a table are due on the page that completes its source block and move to
 * later source pages when they do not fit; no page is added after the last source page, so what is still waiting when
 * the text ends is counted and listed as undelivered (output_budget). Every article and table is invented.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { planTableFactsDelivery, tableFactsPageSchema } from "../apps/research-mcp/src/actions/table-facts-delivery.js";
import { buildJatsTableFacts } from "../packages/sources/src/publisher-table-facts.js";
import { readJats, readHtml, type Delivery, type Page } from "./helpers/table-facts-acquire.js";
import {
  countedPageBytes, htmlPage, jatsArticle, PAGE_BUDGET, SOURCE, tableWrap
} from "./helpers/table-facts-fixtures.js";

afterEach(() => { vi.unstubAllGlobals(); });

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
  // Listed tables and the remainder add up to the same counts; the index flags the same tables.
  const listed = last.undelivered ?? [];
  const more = last.undelivered_more;
  expect(listed.reduce((sum, entry) => sum + entry.facts, more?.facts ?? 0)).toBe(last.delivery.undeliverable_facts);
  expect(listed.reduce((sum, entry) => sum + entry.refusals, more?.refusals ?? 0)).toBe(last.delivery.undeliverable_refusals);
  expect(listed.filter((entry) => entry.table_entry).length + (more?.table_entries ?? 0)).toBe(last.delivery.tables_remaining);
  for (const entry of listed) expect(entry.reason).toBe("output_budget");
  const flagged = (pages[0]!.table_facts!.index ?? []).filter((entry) => entry.output_budget === true).length;
  const indexed = pages[0]!.table_facts!.index?.length ?? 0;
  if (indexed === summary.tables_found) expect(flagged).toBe(listed.length + (more?.tables ?? 0));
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
  it("links each pair, trend and interaction only to percentage checks that disagree in its own inputs", async () => {
    const levels = ["1 (N = 200)", "2 (N = 200)", "3 (N = 200)"];
    const table = tableWrap({
      head: [["", { text: "甲", colspan: 3 }, { text: "乙", colspan: 3 }], ["", ...levels, ...levels]],
      bodies: [[["発生", "40 (9%)", "31 (15%)", "60 (30%)", "50 (25%)", "70 (11%)", "80 (40%)"]]]
    });
    const xml = jatsArticle({ tables: [table] }).replace("</body>", `${discussion(40)}</body>`);
    const pages = await readJats(xml, true);
    const facts = pages.flatMap((page) => page.table_facts!.facts);
    const mismatches = facts.filter((fact) => fact.metric === "percentage_check" && fact.details?.position === "outside");
    expect(mismatches.map((fact) => fact.operands.events)).toEqual([40, 70]);
    expect(facts.find((fact) => fact.metric === "percentage_check" && fact.operands.events === 31)?.details?.position)
      .toBe("edge");
    const effects = facts.filter((fact) => fact.metric !== "percentage_check" && fact.metric !== "one_group_proportion");
    expect(new Set(effects.map((fact) => fact.metric))).toEqual(new Set(["risk_difference", "risk_ratio", "odds_ratio",
      "ordered_score_statistic", "direction_changes", "difference_of_risk_differences", "ratio_of_risk_ratios",
      "ratio_of_odds_ratios"]));
    for (const effect of effects) {
      const ids = mismatches.filter((check) => effect.inputs.some((input) =>
        input.row === check.inputs[0]!.row && input.column === check.inputs[0]!.column)).map((check) => check.fact_id);
      expect(effect.percentage_mismatch_checks).toEqual(ids.length ? ids : undefined);
    }
  });

  it("plans compact entries and separate refusals for tables without facts, retaining cells for tables with facts", async () => {
    const tables = [
      tableWrap({ label: "空", caption: "Inventory", bodies: [Array.from({ length: 500 }, () => ["甲", "乙"])] }),
      tableWrap({ label: "図", replaceTable: '<graphic href="figure.png"/>', bodies: [] }),
      tableWrap({ label: "数", bodies: [[["13/29"]]] })
    ];
    const xml = jatsArticle({ tables }).replace("</body>", `${discussion(6)}</body>`);
    const pages = await readJats(xml, true);
    const delivery = expectAccounted(pages, await readJats(xml, false));
    expect(delivery).toMatchObject({ tables_remaining: 0, refusals_remaining: 0 });
    const entries = pages.flatMap((page) => page.table_facts!.tables);
    expect(entries.map((entry) => entry.label)).toEqual(["空", "図", "数"]);
    const refusals = pages.flatMap((page) => page.table_facts!.refusals);
    for (const entry of entries.slice(0, 2)) {
      const reasons = refusals.filter((refusal) => refusal.table_id === entry.table_id);
      expect(reasons.length).toBeGreaterThan(0);
      expect(entry).toEqual({
        table_id: expect.any(String), label: entry.label, status: entry.label === "空" ? "no_fact_allowed" : "unavailable",
        ...(entry.label === "図" ? { reason: reasons[0]!.reason, detail: reasons[0]!.detail } : {}),
        refusals: reasons.length
      });
    }
    expect(entries[2]).toMatchObject({ label: "数", cells: [expect.objectContaining({ text: "13/29" })] });
    expect(pages[0]!.table_facts!.index?.some((entry) => entry.output_budget)).toBe(false);
  });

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
    expect(pages.flatMap((page) => page.table_facts!.tables).some((table) => "cells_omitted" in table)).toBe(false);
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
    expect(failed).toEqual({ table_id: document.tables[0]!.table_id, label: "Table 1", status: "failed",
      detail: "processing_error", refusals: 0 });
    expect(payload.facts.every((fact) => fact.table_id === document.tables[1]!.table_id)).toBe(true);
    expect(payload.facts.length + payload.delivery.undeliverable_facts).toBe(document.tables[1]!.facts.length);
  });
});

describe("last-page byte budget", () => {
  it("keeps only delivery totals when the source leaves no room for an undelivered report", () => {
    const document = buildJatsTableFacts(jatsArticle({ tables: SIX.slice(0, 1) }), SOURCE);
    const plan = (lastCost: number) => planTableFactsDelivery({
      document, block_ids: ["first", "last"],
      segments: [{ cost: 6_000, block_index: 0, completes_block: true },
        { cost: lastCost, block_index: 1, completes_block: true }],
      first_page_budget: PAGE_BUDGET, page_budget: PAGE_BUDGET
    });
    // Measure the fixed envelope on a page with all entries still pending, including the widest delivery counters.
    const sample = plan(33_200).at(-1)!.payload;
    const delivery = { ...sample.delivery, tables_delivered: 1, tables_remaining: 1,
      facts_delivered: document.facts_total, facts_remaining: document.facts_total,
      refusals_delivered: document.refusals_total, refusals_remaining: document.refusals_total,
      undeliverable_facts: document.facts_total, undeliverable_refusals: document.refusals_total };
    const envelope = { version: sample.version, document: sample.document, delivery, tables: [], facts: [], refusals: [] };
    const lastCost = PAGE_BUDGET - Buffer.byteLength(JSON.stringify({ table_facts: envelope })) - 1;
    const last = plan(lastCost).at(-1)!.payload;
    expect(last.undelivered).toBeUndefined();
    expect(last.undelivered_more).toBeUndefined();
    expect(last.delivery).toMatchObject({ tables_remaining: 1, undeliverable_facts: document.facts_total,
      undeliverable_refusals: document.refusals_total });
    expect(lastCost + Buffer.byteLength(JSON.stringify({ table_facts: last })) + 1).toBeLessThanOrEqual(PAGE_BUDGET);
  });

  it.each([
    [300, "", 0],
    [300, "a", 9_509],
    [30, "表", 9_990],
    [45, "表", 9_500],
    [60, "表", 9_990],
    [100, "表", 9_500],
    [300, "表", 9_990],
  ] as const)("bounds every page and accounts for %i uncaptioned tables before %s × %i characters",
    async (count, character, length) => {
      const tables = Array.from({ length: count }, (_, i) =>
        `<table><thead><tr><th></th><th>A</th><th>B</th></tr></thead><tbody><tr><td>Result ${i}</td>` +
        "<td>17/113</td><td>23/127</td></tr></tbody></table>");
      const tail = length ? `<section><h2>Notes</h2><p>${character.repeat(length)}</p></section>` : "";
      const html = htmlPage({ tables, bodyRepeat: 2 }).replace("</article>", tail + "</article>");
      const pages = await readHtml(html, true);
      const delivery = expectAccounted(pages, await readHtml(html, false));
      const last = pages.at(-1)!.table_facts!;
      const { undelivered, undelivered_more } = last;
      expect(last.document.tables_found).toBe(count);
      expect(delivery.undeliverable_facts).toBeGreaterThan(0);
      expect(undelivered_more!.tables).toBeGreaterThan(0);
      // Count the comma that introduces these final payload fields and all their keys and contents.
      expect(Buffer.byteLength(JSON.stringify({ undelivered, undelivered_more })) - 1).toBeLessThanOrEqual(2_000);
      const completed = last.tables.filter((table) => "facts" in table && !table.cells_omitted &&
        last.facts.filter((fact) => fact.table_id === table.table_id).length === table.facts &&
        last.refusals.filter((refusal) => refusal.table_id === table.table_id).length === table.refusals);
      expect((undelivered?.length ?? 0) + undelivered_more!.tables + completed.length).toBe(count);
    });
});
