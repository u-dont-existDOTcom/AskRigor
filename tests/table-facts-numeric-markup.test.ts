import { describe, expect, it, vi } from "vitest";

import { buildHtmlTableFacts, buildJatsTableFacts } from "../packages/sources/src/publisher-table-facts.js";
import { TableWork } from "../packages/sources/src/publisher-table-work.js";
import { koopmanRiskRatioInterval } from "../packages/sources/src/publisher-table-statistics.js";
import { htmlFromTableWrap, htmlPage, jatsArticle, SOURCE, tableWrap, turned, type TableSpec } from "./helpers/table-facts-fixtures.js";

describe.each(["jats", "html"] as const)("%s numeric markup", (format) => {
  describe.each(["columns", "rows"] as const)("groups as %s", (axis) => {
    const read = (spec: TableSpec) => {
      const wrap = tableWrap(axis === "rows" ? turned(spec) : spec);
      return (format === "jats" ? buildJatsTableFacts(jatsArticle({ tables: [wrap] }), SOURCE)
        : buildHtmlTableFacts(htmlPage({ tables: [htmlFromTableWrap(wrap)] }), { ...SOURCE, format: "html_text" },
          { embedded: false, identifies: () => true })).tables[0]!;
    };
    it.each(["<sup>2</sup>", format === "jats" ? '<xref ref-type="bibr" rid="b2">2</xref>' : '<a href="#b2">2</a>'])(
      "does not use a header with an unresolved digit", (inner) => {
        const table = read({head:[["",{text:"A N=137",inner}]], bodies:[[["結果","37 (29.0%)"]]]});
        expect(table.facts).toEqual([]);
        expect(table.cells.find(c=>c.text.startsWith("A N="))?.unreadable_number).toBe(true);
      });
    it("retains the quotation around Arabic digits and does the rounding check", () => {
      const value = "‏٣٧ (٢٩٫٠٪)‏";
      const table = read({head:[["","المجموعة (N = ١٣٧)"]],bodies:[[["النتيجة",value]]]});
      expect(table.facts).toMatchObject([{events:37,total:137,printed:"29.0"}]);
      expect(table.cells[table.facts[0]!.cell]!.text).toBe(value);
    });
    it.each(["​","‏","⁠",format === "jats" ? "<break/>" : "<br/>"])(
      "keeps adjacent digits on opposite sides of a boundary separate", mark => {
        expect(read({head:[["","N = 137"]],bodies:[[["結果",{text:"3"+mark+"7 (29.0%)",raw:true}]]]}).facts).toEqual([]);
      });
  });
});

it("uses a representable probability below one in the Koopman score denominator", () => {
  const minimum = vi.spyOn(Math, "min");
  try {
    koopmanRiskRatioInterval(7, 19, 0, 17, new TableWork());
    // Observe the arithmetic bound used in each evaluation of the score, including bracket search and bisection.
    const bounds = minimum.mock.calls.map(([, upper]) => upper);
    expect(bounds.length).toBeGreaterThan(0);
    for (const bound of bounds) {
      expect(bound).toBeGreaterThan(0.99);
      expect(bound).toBeLessThan(1);
    }
  } finally {
    minimum.mockRestore();
  }
});
