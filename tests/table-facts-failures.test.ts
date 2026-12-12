import { afterEach, describe, expect, it, vi } from "vitest";

import { planTableFactsDelivery } from "../apps/research-mcp/src/actions/table-facts-delivery.js";
import { acquireCandidateFullText } from "../packages/sources/src/candidate-full-text.js";
import { buildHtmlTableFacts, buildJatsTableFacts } from "../packages/sources/src/publisher-table-facts.js";
import { readHtml, readJats } from "./helpers/table-facts-acquire.js";
import { htmlPage, jatsArticle, SOURCE, tableWrap } from "./helpers/table-facts-fixtures.js";

vi.mock("../apps/research-mcp/src/actions/table-facts-delivery.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../apps/research-mcp/src/actions/table-facts-delivery.js")>();
  return { ...actual, planTableFactsDelivery: vi.fn(actual.planTableFactsDelivery) };
});
vi.mock("../packages/sources/src/publisher-table-facts.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../packages/sources/src/publisher-table-facts.js")>();
  return { ...actual, buildJatsTableFacts: vi.fn(actual.buildJatsTableFacts),
    buildHtmlTableFacts: vi.fn(actual.buildHtmlTableFacts) };
});
vi.mock("../packages/sources/src/candidate-full-text.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../packages/sources/src/candidate-full-text.js")>();
  return { ...actual, acquireCandidateFullText: vi.fn(actual.acquireCandidateFullText) };
});

afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe("the printed percentage's rounding band", () => {
  it.each([
    [1, 8, "13", "edge"],
    [13, 100, "12.9", "outside"],
    [1, 3, "33.4", "outside"],
  ] as const)("%i of %i printed as %s percent is %s", (events, size, percent, expected) => {
    const table = tableWrap({ head: [["", `N = ${size}`]], bodies: [[["結果", `${events} (${percent}%)`]]] });
    const document = buildJatsTableFacts(jatsArticle({ tables: [table] }), SOURCE);
    const check = document.tables[0]!.facts.find((fact) => fact.metric === "percentage_check");
    expect(check?.details?.position).toBe(expected);
  });
});

// A last paragraph that has to start its own page, with or without the small failure field.
const lastParagraph = `<p>${"文".repeat(9_350)}</p>`;
const xml = jatsArticle({ tables: [tableWrap({ bodies: [[["3/8"]]] })] }).replace("</body>", lastParagraph + "</body>");
const html = htmlPage({ tables: ["<table><tr><td>3/8</td></tr></table>"] })
  .replace(/<\/p>\s*<p>/gu, " ").replace("</article>", lastParagraph + "</article>");

describe("a table failure preserves every source page", () => {
  it.each(["JATS reader", "HTML reader", "page planner"] as const)("%s throws", async (stage) => {
    const read = stage === "HTML reader" ? (on: boolean) => readHtml(html, on) : (on: boolean) => readJats(xml, on);
    const off = await read(false);
    const fail = () => { throw new Error("invented table failure"); };
    if (stage === "HTML reader") vi.mocked(buildHtmlTableFacts).mockImplementationOnce(fail);
    else if (stage === "JATS reader") vi.mocked(buildJatsTableFacts).mockImplementationOnce(fail);
    else vi.mocked(planTableFactsDelivery).mockImplementationOnce(fail);
    const pages = await read(true);
    expect(off.length).toBeGreaterThan(1);
    expect(pages.map((page) => page.blocks)).toEqual(off.map((page) => page.blocks));
    for (const [index, page] of pages.entries()) {
      expect(page.table_facts?.document).toMatchObject({ status: "failed", failure: "processing_error", facts_total: 0 });
      expect(page.coverage_receipt.source_content_sha256).toBe(off[index]!.coverage_receipt.source_content_sha256);
      expect(page.coverage_receipt.exhausted).toBe(off[index]!.coverage_receipt.exhausted);
    }
  });

  it("keeps an admitted candidate's HTML markup only when table facts are enabled", async () => {
    for (const enabled of [false, true]) {
      await readHtml(html, enabled);
      const calls = vi.mocked(acquireCandidateFullText).mock.results;
      expect(calls).toHaveLength(enabled ? 2 : 1);
      const admitted = await calls.at(-1)!.value;
      expect(admitted.index).toBeDefined();
      if (enabled) expect(admitted.markup?.html).toBe(html);
      else expect(admitted).not.toHaveProperty("markup");
    }
  });
});
