import { afterEach, describe, expect, it, vi } from "vitest";

import * as readers from "../packages/sources/src/publisher-table-facts.js";
import { TableWork } from "../packages/sources/src/publisher-table-work.js";
import { readHtml, readJats } from "./helpers/table-facts-acquire.js";
import { htmlPage, jatsArticle, SOURCE, tableWrap } from "./helpers/table-facts-fixtures.js";

afterEach(() => vi.restoreAllMocks());

describe("source-block anchoring", () => {
  it.each(["JATS", "HTML"])("uses the %s paper's original allowance and resolves its anchors once", async (format) => {
    const jats = vi.spyOn(readers, "buildJatsTableFacts");
    const html = vi.spyOn(readers, "buildHtmlTableFacts");
    if (format === "JATS") {
      await readJats(jatsArticle({ tables: [tableWrap({ label: "Sample", bodies: [[["13/29"]]] })] }), true);
    } else {
      await readHtml(htmlPage({ tables: ["<table><caption>Sample</caption><tr><td>13/29</td></tr></table>"] }), true);
    }
    const work = format === "JATS" ? jats.mock.calls[0]?.[2] : html.mock.calls[0]?.[3];
    expect(work).toBeInstanceOf(TableWork);
    const result = format === "JATS" ? jats.mock.results[0] : html.mock.results[0];
    const blocks = format === "JATS" ? jats.mock.calls[0]?.[3] : html.mock.calls[0]?.[4];
    expect(result?.type).toBe("return");
    const table = result!.value.tables[0]!;
    expect(table.anchor_block_id).toEqual(expect.any(String));
    expect(blocks?.some((block) => block.block_id === table.anchor_block_id)).toBe(true);
    expect(table).not.toHaveProperty("block_text");
    expect(format === "JATS" ? jats : html).toHaveBeenCalledTimes(1);
  });

  it("retains established anchors and facts when the remaining caption search exhausts the paper", () => {
    const tables = ["First", "Next"].map((label) => tableWrap({ label, bodies: [[["13/29"]]] }));
    const document = readers.buildJatsTableFacts(jatsArticle({ tables }), SOURCE);
    const blocks = [
      { block_id: "first", kind: "table", text: document.tables[0]!.block_text! },
      { block_id: "paragraph", kind: "paragraph", text: "材料".repeat(128) + document.tables[1]!.block_text! }
    ];
    expect(readers.buildJatsTableFacts(jatsArticle({tables}),SOURCE,new TableWork(),blocks).tables.map((table) => table.anchor_block_id))
      .toEqual(["first", "paragraph"]);
    const limited = readers.buildJatsTableFacts(jatsArticle({tables}),SOURCE,new TableWork(),[
      blocks[0]!,{...blocks[1]!,text:"材料".repeat(1_300_000)}]);
    expect(limited.status).toBe("incomplete");
    expect(limited.tables[0]).toMatchObject({ status: "no_fact_allowed", anchor_block_id: "first" });
    expect(limited.tables[1]).toMatchObject({ status: "limit_reached", reason: "computation_limit", detail: "document_work" });
    expect(limited.tables[1]).not.toHaveProperty("anchor_block_id");
    expect(limited.tables[1]).not.toHaveProperty("block_text");
    expect(limited.statuses).toMatchObject({ no_fact_allowed: 1, limit_reached: 1 });
    expect(limited.facts_total).toBe(document.facts_total);
    expect(limited.refusals_total).toBe(document.refusals_total + 1);
  });
});
