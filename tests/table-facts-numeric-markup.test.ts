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
    it.each(["superscript", "unresolved reference"])("refuses a group size with a digit in an unlinked %s", (mark) => {
      const inner = mark === "superscript" ? "<sup>2</sup>" : format === "jats"
        ? '<xref ref-type="bibr" rid="b2">2</xref>' : '<a href="#b2">2</a>';
      const table = read({ head: [["", { text: "Group A, N = 137", inner }, "Group B (N = 149)"]],
        bodies: [[["Outcome", "37 (27.0%)", "19 (12.8%)"]]] });
      const location = axis === "rows" ? { row: 1, column: 0 } : { row: 0, column: 1 };
      expect(table.refusals).toEqual(expect.arrayContaining([
        expect.objectContaining({ reason: "ambiguous_numeric_token", cells: [location] }),
        expect.objectContaining({ reason: "denominator_unavailable", cells: [{ row: 1, column: 1 }] }),
      ]));
      expect(table.facts.filter((fact) => fact.metric === "one_group_proportion").map((fact) => fact.exact))
        .toEqual(["19/149"]);
      expect(table.facts.some((fact) => fact.metric === "risk_difference")).toBe(false);
    });

    it("refuses a bracketed size followed by an unlinked footnote digit", () => {
      const table = read({ head: [["", { text: "群 (N = 137)", inner: "<sup>2</sup>" }, "群 (N = 149)"]],
        bodies: [[["結果", "37 (27.0%)", "19 (12.8%)"]]] });
      expect(table.refusals).toContainEqual(expect.objectContaining({ reason: "ambiguous_numeric_token", cell_form: "header_size" }));
      expect(table.facts.filter((fact) => fact.metric === "one_group_proportion").map((fact) => fact.exact)).toEqual(["19/149"]);
      expect(table.facts.some((fact) => fact.metric === "risk_difference")).toBe(false);
    });

    it.each(["break", "paragraph", "list", "division"])("preserves a %s as a numeric boundary", (kind) => {
      const lines = (...parts: string[]) => {
        if (kind === "break") return parts.join(format === "jats" ? "<break/>" : "<br/>");
        const tag = kind === "paragraph" ? "p" : kind === "division" ? "div" : format === "jats" ? "list-item" : "li";
        return parts.map((part) => `<${tag}>${part}</${tag}>`).join("");
      };
      const header = read({ head: [["", { text: lines("Placebo", "n = 50", "100 mg"), raw: true }, "B"]],
        bodies: [[["Outcome", "12 (24%)", "9/48"]]] });
      expect(header.facts.filter((fact) => fact.metric === "one_group_proportion").map((fact) => fact.exact))
        .toContain("12/50");
      expect(header.cells.some((cell) => cell.text === "Placebo n = 50 100 mg")).toBe(true);
      const table = read({ head: [["", "A", "B"]], bodies: [[[
        "Outcome", { text: lines("12/50", "100"), raw: true }, "9/48",
      ]]] });
      expect(table.refusals).toContainEqual(expect.objectContaining({ reason: "statistical_role_unestablished",
        cells: [{ row: 1, column: 1 }], cell_form: "other_numeric" }));
      expect(table.facts.filter((fact) => fact.metric === "one_group_proportion").map((fact) => fact.exact))
        .toEqual(["9/48"]);
    });

    it.each([["zero-width space", "\u200b"], ["right-to-left mark", "\u200f"], ["word joiner", "\u2060"]])(
      "never joins two numbers across an invisible %s", (_name, mark) => {
        // Invented numbers. What stands between two digits stays a boundary, as a line break does.
        const table = read({ head: [["", "A", "B"]], bodies: [[["Outcome", `12/50${mark}100`, "9/48"]]] });
        expect(table.facts.filter((fact) => fact.metric === "one_group_proportion").map((fact) => fact.exact))
          .toEqual(["9/48"]);
        expect(table.facts.some((fact) => fact.metric === "risk_difference")).toBe(false);
        expect(table.refusals).toContainEqual(expect.objectContaining({ reason: "statistical_role_unestablished",
          cells: [{ row: 1, column: 1 }] }));
        const split = read({ head: [["", "Group A (N = 137)", "Group B (N = 149)"]],
          bodies: [[["Outcome", `3${mark}7 (27.0%)`, "19 (12.8%)"]]] });
        expect(split.facts.filter((fact) => fact.metric === "one_group_proportion").map((fact) => fact.exact))
          .toEqual(["19/149"]);
      });

    it("ignores an invisible format character beside a number", () => {
      const table = read({ head: [["", "Group A (N = 137)", "Group B (N = 149)"]],
        bodies: [[["Outcome", "37\u200b (\u200e27\u200f.0%)", "19 (12.8%)"]]] });
      expect(table.facts.filter((fact) => fact.metric === "one_group_proportion").map((fact) => fact.exact))
        .toEqual(["37/137", "19/149"]);
    });

    it("reads right-to-left marks around numbers and preserves the quoted cell", () => {
      const value = "\u200f٣٧ (٢٧٫٠٪)\u200f";
      const table = read({ head: [["", "المجموعة أ (N = ١٣٧)", "المجموعة ب (N = ١٤٩)"]],
        bodies: [[["النتيجة", value, "١٩ (١٢٫٨٪)"]]] });
      expect(table.facts.find((fact) => fact.metric === "one_group_proportion" && fact.exact === "37/137")
        ?.inputs.some((input) => input.text === value)).toBe(true);
      expect(table.facts.find((fact) => fact.metric === "risk_difference")?.value).toBeCloseTo(0.142556, 6);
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
