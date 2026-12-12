/**
 * W48 point 7, fixtures A to H: invented tables read through the table-facts parser. Every expected value below was
 * computed outside this implementation (the task's own values); none is computed with the code under test. Values are
 * compared to 1e-6, p-values under 0.001 to a relative 1e-6.
 */
import { beforeEach, describe, expect, it } from "vitest";

import {
  buildHtmlTableFacts,
  buildJatsTableFacts,
  TABLE_FACT_ASSUMPTIONS,
  TABLE_FACT_REASONS,
  type TableFact,
  type TableFactsDocument
} from "@askrigor/sources";
import {
  type Cell, htmlFromTableWrap, htmlPage, jatsArticle, seeded, SOURCE, type TableSpec, tableWrap, turned
} from "./helpers/table-facts-fixtures.js";

type Typed = TableFact["value"];

/** Every fixture is read twice: as JATS, and as the same tables in an ordinary HTML page (htmlFromTableWrap). */
const FORMATS = ["jats", "html"] as const;
let format: (typeof FORMATS)[number] = "jats";
/** Fixtures B, C, F, G and H are also read turned, groups as rows (turned() in the fixtures helper). */
const ORIENTATIONS = ["columns", "rows"] as const;
let orientation: (typeof ORIENTATIONS)[number] = "columns";
const wrap = (spec: TableSpec): string => tableWrap(orientation === "rows" ? turned(spec) : spec);

function read(tables: string[], extra: { back?: string; floats?: string } = {}): TableFactsDocument {
  if (format === "jats") return buildJatsTableFacts(jatsArticle({ tables, ...extra }), SOURCE);
  return buildHtmlTableFacts(htmlPage({ tables: tables.map(htmlFromTableWrap) }), { ...SOURCE, format: "html_text" },
    { embedded: false, identifies: () => true });
}
function facts(document: TableFactsDocument, metric: string, method?: string): TableFact[] {
  return document.tables.flatMap((table) => table.facts)
    .filter((fact) => fact.metric === metric && (method === undefined || fact.method === method));
}
function only(document: TableFactsDocument, metric: string, method?: string): TableFact {
  const found = facts(document, metric, method);
  expect(found, `${metric} ${method ?? ""}`).toHaveLength(1);
  return found[0]!;
}
function near(actual: Typed | undefined, expected: number, tolerance = 1e-6): void {
  if (expected === Infinity || expected === -Infinity) {
    expect(actual).toEqual({ kind: "infinite", sign: expected > 0 ? 1 : -1 });
    return;
  }
  expect(typeof actual, `expected a number near ${expected}`).toBe("number");
  expect(Math.abs((actual as number) - expected), `${String(actual)} against ${expected}`).toBeLessThanOrEqual(tolerance);
}
function nearRelative(actual: Typed | undefined, expected: number): void {
  expect(typeof actual).toBe("number");
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(1e-6 * Math.abs(expected));
}
function expectInterval(fact: TableFact, value: number, lower: number, upper: number): void {
  near(fact.value, value);
  near(fact.interval?.lower, lower);
  near(fact.interval?.upper, upper);
  expect(fact.interval?.level).toBe(0.95);
}
function reasons(document: TableFactsDocument): string[] {
  return [...new Set(document.tables.flatMap((table) => table.refusals.map((refusal) => refusal.reason)))].sort();
}
function byEvents(list: TableFact[], events: number): TableFact {
  const found = list.filter((fact) => fact.operands.events === events);
  expect(found).toHaveLength(1);
  return found[0]!;
}
const percent = (x: number, n: number, digits = 1) => (100 * x / n).toFixed(digits);

/** Fixture A in its three forms, groups as columns; rows: the same tables turned, with row headers. */
function fixtureA(form: 1 | 2 | 3, options: { sizes?: [number, number]; spanning?: number; cells?: [string, string];
  labels?: [string, string]; outcome?: string; rows?: boolean } = {}): string {
  const [nA, nB] = options.sizes ?? [137, 149];
  const [labelA, labelB] = options.labels ?? ["Group A", "Group B"];
  const outcome = options.outcome ?? "Outcome event";
  const rows = options.rows ?? orientation === "rows";
  const written = (spec: TableSpec) => tableWrap(rows ? turned(spec) : spec);
  if (form === 1) {
    const cells = options.cells ?? ["37/137", "19/149"];
    return written({ label: "Table 1", head: [["", labelA, labelB]], bodies: [[[outcome, cells[0], cells[1]]]] });
  }
  const headers = [`${labelA} (N = ${nA})`, `${labelB} (N = ${nB})`];
  const cells = options.cells ?? (form === 2 ? ["37 (27.0%)", "19 (12.8%)"] : ["37 (27.0)", "19 (12.8)"]);
  const head: Cell[][] = [];
  if (form === 3) head.push(["", { text: `All (N = ${options.spanning ?? 286})`, colspan: 2 }]);
  head.push(["", headers[0]!, headers[1]!]);
  if (form === 3) head.push(["", "n (%)", "n (%)"]);
  return written({ label: "Table 1", head, bodies: [[[outcome, cells[0], cells[1]]]] });
}

function expectFixtureAEffects(document: TableFactsDocument, reversed = false): void {
  const rd = only(document, "risk_difference", "newcombe_1998_method_10");
  const rr = only(document, "risk_ratio", "katz_1978");
  const or = only(document, "odds_ratio", "woolf_1955");
  if (!reversed) {
    expectInterval(rd, 0.142556, 0.050309, 0.233905);
    expectInterval(rr, 2.117941, 1.281800, 3.499511);
    expectInterval(or, 2.531579, 1.373432, 4.666334);
  } else {
    expectInterval(rd, -0.142556, -0.233905, -0.050309);
    expectInterval(rr, 1 / 2.117941, 1 / 3.499511, 1 / 1.281800);
    expectInterval(or, 1 / 2.531579, 1 / 4.666334, 1 / 1.373432);
  }
  const wilson = facts(document, "one_group_proportion", "wilson_1927");
  expectInterval(byEvents(wilson, 37), 0.270073, 0.202750, 0.349939);
  expectInterval(byEvents(wilson, 19), 0.127517, 0.083177, 0.190581);
}

function expectPercentages(document: TableFactsDocument, expected: Array<[number, number, number, string]>): void {
  const checks = facts(document, "percentage_check");
  expect(checks).toHaveLength(expected.length);
  for (const [events, calculated, difference, position] of expected) {
    const check = byEvents(checks, events);
    near(check.details?.calculated as number, calculated);
    near(check.details?.difference_points as number, difference);
    expect(check.details?.position).toBe(position);
  }
}

describe.each(FORMATS)("read as %s", (current) => {
  beforeEach(() => { format = current; orientation = "columns"; });

  describe("fixture A, a clean two-group table", () => {
    it.each([1, 2, 3] as const)("form %i gives the expected effects, columns and rows", (form) => {
      for (const rows of [false, true]) {
        const document = read([fixtureA(form, { rows })]);
        expect(document.tables[0]!.status).toBe("facts_computed");
        expectFixtureAEffects(document);
        if (form !== 1) expectPercentages(document, [[37, 27.007299, 0.007299, "inside"], [19, 12.751678, -0.048322, "inside"]]);
      }
    });

    it("checks the percentages against their rounding intervals and the spanning size", () => {
      const document = read([fixtureA(3)]);
      const check = byEvents(facts(document, "percentage_check"), 37);
      expect(check.details?.rounding_interval).toEqual([26.95, 27.05]);
      expect(byEvents(facts(document, "percentage_check"), 19).details?.rounding_interval).toEqual([12.75, 12.85]);
      const sum = only(document, "group_size_sum");
      expect(sum.value).toBe(286);
      expect(sum.details).toMatchObject({ sum: 286, spanning_size: 286, difference: 0 });
    });

    it("reverses: RD changes sign, RR and OR and their limits become reciprocals", () => {
      const document = read([fixtureA(2, { sizes: [149, 137], labels: ["Group B", "Group A"], cells: ["19 (12.8%)", "37 (27.0%)"] })]);
      expectFixtureAEffects(document, true);
    });

    it("gives the same facts with labels from a field outside health", () => {
      const health = read([fixtureA(2)]);
      const other = read([fixtureA(2, { labels: ["Plot A", "Plot B"], outcome: "Seedlings surviving" })]);
      const values = (document: TableFactsDocument) => document.tables[0]!.facts.map((fact) =>
        [fact.metric, fact.method, fact.value, fact.interval, fact.p_value, fact.operands]);
      expect(values(other)).toEqual(values(health));
    });

    it("lists every assumption as not established and returns no verdict word", () => {
      const document = read([fixtureA(3)]);
      for (const fact of document.tables[0]!.facts) {
        expect(Object.values(fact.assumptions).every((state) => state === "not_established")).toBe(true);
        expect(Object.keys(fact.assumptions).every((name) => (TABLE_FACT_ASSUMPTIONS as readonly string[]).includes(name))).toBe(true);
      }
      const rd = only(document, "risk_difference");
      expect(Object.keys(rd.assumptions).sort()).toEqual(["binary_outcome", "independent_groups", "one_count_per_person", "same_follow_up"]);
      const words = JSON.stringify(document.tables[0]!.facts).toLowerCase();
      for (const verdict of ["significant", "consistent", "\"clear\"", "no difference", "confirmed"]) expect(words).not.toContain(verdict);
    });
  });

  describe.each(ORIENTATIONS)("fixtures B and C, groups as %s", (turnedNow) => {
    beforeEach(() => { orientation = turnedNow; });

    describe("fixture B, planted discrepancies", () => {
      it("B1: a header N = 138 is used as printed, with the percentage mismatch beside it", () => {
        const document = read([fixtureA(2, { sizes: [138, 149] })]);
        const check = byEvents(facts(document, "percentage_check"), 37);
        near(check.details?.calculated as number, 26.811594);
        near(check.details?.difference_points as number, -0.188406);
        expect(check.details?.position).toBe("outside");
        expect(only(document, "risk_difference").operands).toMatchObject({ a: 37, n1: 138, b: 19, n0: 149 });
      });

      it("B2: a percentage printed as 29.0 is 1.992701 points away, outside", () => {
        const document = read([fixtureA(2, { cells: ["37 (29.0%)", "19 (12.8%)"] })]);
        const check = byEvents(facts(document, "percentage_check"), 37);
        near(check.details?.difference_points as number, -1.992701);
        expect(check.details?.position).toBe("outside");
      });

      it("B3: a spanning header N = 284 sums to 286, difference +2", () => {
        const sum = only(read([fixtureA(3, { spanning: 284 })]), "group_size_sum");
        expect(sum.details).toMatchObject({ sum: 286, spanning_size: 284, difference: 2 });
      });

      it("B4: reversed totals inside one table show both percentages outside", () => {
        const document = read([fixtureA(2, { sizes: [149, 137] })]);
        expectPercentages(document, [[37, 24.832215, -2.167785, "outside"], [19, 13.868613, 1.068613, "outside"]]);
      });

      it("refuses a sized subheading under sized group headers instead of letting the nearer size win", () => {
        // Turned, the subheading row is a header column spanning the group rows, between their headers and the data.
        const table = orientation === "columns"
          ? tableWrap({ head: [["", "Group A (N = 137)", "Group B (N = 149)"]], bodies: [[
            [{ text: "Women (n = 80)", th: true, colspan: 3 }], ["Outcome", "20 (25.0%)", "10 (12.5%)"]]] })
          : tableWrap({ head: [["", "", "Outcome"]], bodies: [[
            [{ text: "Group A (N = 137)", th: true }, { text: "Women (n = 80)", th: true, rowspan: 2 }, "20 (25.0%)"],
            [{ text: "Group B (N = 149)", th: true }, "10 (12.5%)"]]] });
        const document = read([table]);
        const refusal = document.tables[0]!.refusals.find((candidate) => candidate.reason === "conflicting_denominators");
        expect(refusal).toMatchObject({ detail: "several_size_headers" });
        expect(refusal!.cells).toHaveLength(2);
        expect(document.tables[0]!.facts).toEqual([]);
        expect(JSON.stringify(document.tables[0]!.facts)).not.toContain("80");
      });

      it("lets a nearer size win only over a spanning total whose children each carry a size (form 3)", () => {
        const document = read([fixtureA(3)]);
        expectFixtureAEffects(document);
        expect(only(document, "group_size_sum").details).toMatchObject({ sum: 286, spanning_size: 286, difference: 0 });
        expect(reasons(document)).not.toContain("conflicting_denominators");
      });

      it("B5: a count larger than its group is invalid_count, with no effects", () => {
        const document = read([fixtureA(2, { cells: ["37 (27.0%)", "150 (100.7%)"] })]);
        expect(reasons(document)).toContain("invalid_count");
        expect(facts(document, "risk_difference")).toHaveLength(0);
        expect(facts(document, "risk_ratio")).toHaveLength(0);
      });
    });

    describe("fixture C, structure and notation", () => {
      it("counts a cell spanning three rows (turned: three columns) once", () => {
        const table = wrap({ head: [["", "Group A (N = 137)", "Group B (N = 149)"]], bodies: [[
          [{ text: "Outcome", rowspan: 3 }, { text: "37 (27.0%)", rowspan: 3 }, { text: "19 (12.8%)", rowspan: 3 }], [], []
        ]] });
        const document = read([table]);
        expect(document.tables[0]!.status).toBe("facts_computed");
        expect(facts(document, "percentage_check")).toHaveLength(2);
        const spanning = document.tables[0]!.cells.find((cell) => cell.text === "37 (27.0%)")!;
        expect(orientation === "rows" ? spanning.column_span : spanning.row_span).toBe(3);
        expectFixtureAEffects(document);
      });

      it("reads cells with linked footnote marks and refuses a superscript that is not a footnote", () => {
        const notes = "<table-wrap-foot><fn id=\"tf1\"><label>a</label><p>Synthetic note.</p></fn></table-wrap-foot>";
        const linked = wrap({ head: [["", "Group A (N = 137)", "Group B (N = 149)"]], notes, bodies: [[[
          "Outcome", { text: "37 (27.0%)", inner: "<xref ref-type=\"table-fn\" rid=\"tf1\"><sup>a</sup></xref>" }, "19 (12.8%)"
        ]]] });
        const document = read([linked]);
        expectFixtureAEffects(document);
        expect(document.tables[0]!.cells.find((cell) => cell.text.startsWith("37"))?.footnotes).toEqual(["tf1"]);
        expect(document.tables[0]!.notes).toEqual(format === "jats" ? [{ id: "tf1", label: "a", text: "Synthetic note." }]
          : [{ id: "tf1", text: "a Synthetic note." }]);
        const unlinked = wrap({ head: [["", "Group A (N = 137)", "Group B (N = 149)"]], bodies: [[[
          "Outcome", { text: "37 (27.0%)", inner: "<sup>2</sup>" }, "19 (12.8%)"
        ]]] });
        const refused = read([unlinked]);
        expect(refused.tables[0]!.refusals.some((refusal) => refusal.reason === "ambiguous_numeric_token" &&
          refusal.cell_form === "unlinked_superscript")).toBe(true);
        expect(facts(refused, "risk_difference")).toHaveLength(0);
      });

      it("refuses malformed spans and overlapping cells instead of repairing them", () => {
        const overlapping = wrap({ bodies: [[["a", { text: "b", rowspan: 2 }], [{ text: "c", colspan: 2 }]]] });
        const document = read([overlapping]);
        expect(document.tables[0]).toMatchObject({ status: "refused", reason: "unsupported_table_structure" });
      });

      const sized = (sizeA: string, sizeB: string, cellA: string, cellB: string) => wrap({
        head: [["", `Arm (N = ${sizeA})`, `Other (N = ${sizeB})`]], bodies: [[["Event", cellA, cellB]]]
      });
      it.each([
        ["1,234 beside 50.0", sized("1,234", "1,000", "617 (50.0%)", "100 (10.0%)")],
        ["1.234 beside 50,0", sized("1.234", "1.000", "617 (50,0%)", "100 (10,0%)")],
        ["a narrow no-break space", sized("1 234", "1 000", "617 (50.0%)", "100 (10.0%)")]
      ])("reads 1234 written as %s", (_name, table) => {
        const document = read([table]);
        const check = byEvents(facts(document, "percentage_check"), 617);
        expect(check.operands.group_size).toBe(1234);
        near(check.details?.difference_points as number, 0);
      });

      it("refuses 1,234 in a table with no deciding token, never 1234 or 1.234 by default", () => {
        const document = read([sized("1,234", "1,000", "617", "100")]);
        expect(reasons(document)).toContain("ambiguous_numeric_token");
        expect(JSON.stringify(document.tables[0]!.facts)).not.toMatch(/1234|1\.234/u);
      });

      const scripts: Array<[string, (text: string) => string, string, string]> = [
        ["Arabic-Indic", (text) => text.replace(/[0-9]/gu, (d) => String.fromCodePoint(0x660 + Number(d))), "٫", "٪"],
        ["Persian", (text) => text.replace(/[0-9]/gu, (d) => String.fromCodePoint(0x6f0 + Number(d))), "٫", "%"],
        ["Devanagari", (text) => text.replace(/[0-9]/gu, (d) => String.fromCodePoint(0x966 + Number(d))), ".", "％"]
      ];
      it.each(scripts)("reads %s digits with their own marks and keeps the raw text", (_name, digits, decimal, percentSign) => {
        const cells: [string, string] = [digits(`37 (27${decimal}0${percentSign})`), digits(`19 (12${decimal}8${percentSign})`)];
        const table = wrap({ head: [["", `Group A (N = ${digits("137")})`, `Group B (N = ${digits("149")})`]],
          bodies: [[["Outcome", cells[0], cells[1]]]] });
        const document = read([table]);
        expectFixtureAEffects(document);
        expectPercentages(document, [[37, 27.007299, 0.007299, "inside"], [19, 12.751678, -0.048322, "inside"]]);
        expect(document.tables[0]!.cells.map((cell) => cell.text)).toContain(cells[0]);
      });

      it("reads Persian group separators", () => {
        const persian = (text: string) => text.replace(/[0-9]/gu, (d) => String.fromCodePoint(0x6f0 + Number(d)));
        const table = wrap({ head: [["", `Arm (N = ${persian("1٬234")})`, `Other (N = ${persian("1٬000")})`]],
          bodies: [[["Event", persian("617 (50٫0%)"), persian("100 (10٫0%)")]]] });
        expect(byEvents(facts(read([table]), "percentage_check"), 617).operands.group_size).toBe(1234);
      });
    });
  });

  describe("fixture D, ordered groups", () => {
    const ordered = (headers: string[], counts: number[], size = 71) => tableWrap({
      head: [["", ...headers.map((header) => `${header} (N = ${size})`)]],
      bodies: [[["Events", ...counts.map((count) => `${count} (${percent(count, size)}%)`)]]]
    });
    const trend = (document: TableFactsDocument) => only(document, "ordered_score_statistic");
    const steps = (document: TableFactsDocument) => only(document, "direction_changes");

    it("11, 22, 33 at 0, 10, 20 mg", () => {
      const document = read([ordered(["0 mg", "10 mg", "20 mg"], [11, 22, 33])]);
      expect(trend(document).method).toBe("cochran_armitage_1954_1955");
      near(trend(document).value, 3.992340);
      nearRelative(trend(document).p_value, 0.000065424585);
      expect(steps(document).value).toBe(0);
      expect(steps(document).details).toMatchObject({ up: 2, down: 0, equal: 0 });
    });

    it("22, 22, 22 and 29, 11, 29", () => {
      const flat = read([ordered(["0 mg", "10 mg", "20 mg"], [22, 22, 22])]);
      near(trend(flat).value, 0);
      near(trend(flat).p_value, 1);
      expect(steps(flat).value).toBe(0);
      expect(steps(flat).details).toMatchObject({ equal: 2 });
      const dip = read([ordered(["0 mg", "10 mg", "20 mg"], [29, 11, 29])]);
      near(trend(dip).value, 0);
      near(trend(dip).p_value, 1);
      expect(steps(dip).value).toBe(1);
      expect(steps(dip).details).toMatchObject({ up: 1, down: 1 });
    });

    it("uses the numbers as scores, not ranks: 0, 10, 40 mg", () => {
      const document = read([ordered(["0 mg", "10 mg", "40 mg"], [11, 22, 33])]);
      near(trend(document).value, 3.835716);
      nearRelative(trend(document).p_value, 0.000125199);
    });

    it("ranks age bands 18–29, 30–49, 50+", () => {
      const document = read([ordered(["18–29", "30–49", "50+"], [11, 22, 33])]);
      near(trend(document).value, 3.992340);
      expect(steps(document).details?.score_kind).toBe("ranks");
    });

    it("four groups 0, 5, 10, 15 mg/kg with 11, 22, 22, 16", () => {
      const document = read([ordered(["0 mg/kg", "5 mg/kg", "10 mg/kg", "15 mg/kg"], [11, 22, 22, 16])]);
      near(trend(document).value, 0.919277);
      near(trend(document).p_value, 0.357951);
      expect(steps(document).value).toBe(1);
      expect(steps(document).details).toMatchObject({ up: 1, equal: 1, down: 1 });
    });

    it("uses the exact test when an expected count is under 5", () => {
      const document = read([ordered(["0 mg", "1 mg", "2 mg"], [0, 1, 4], 5)]);
      expect(trend(document).method).toBe("exact_conditional_cochran_armitage");
      near(trend(document).p_value, 0.017316017316, 1e-9);
    });

    it("gives no trend for Group A, B, C, and a trend with its assumption for Group 1, 2, 3", () => {
      const letters = read([ordered(["Group A", "Group B", "Group C"], [11, 22, 33])]);
      expect(facts(letters, "ordered_score_statistic")).toHaveLength(0);
      expect(facts(letters, "direction_changes")).toHaveLength(0);
      expect(reasons(letters)).toContain("ordered_axis_unestablished");
      const numbers = read([ordered(["Group 1", "Group 2", "Group 3"], [11, 22, 33])]);
      near(trend(numbers).value, 3.992340);
      expect(trend(numbers).assumptions.ordered_levels_of_one_exposure).toBe("not_established");
    });
  });

  describe("fixture E, zeros", () => {
    const two = (a: number, n1: number, b: number, n0: number, labels = ["Group 1", "Group 0"]) => tableWrap({
      head: [["", `${labels[0]} (N = ${n1})`, `${labels[1]} (N = ${n0})`]],
      bodies: [[["Events", `${a} (${n1 === 0 ? "0.0" : percent(a, n1)}%)`, `${b} (${n0 === 0 ? "0.0" : percent(b, n0)}%)`]]]
    });

    it("0 of 17 against 7 of 19", () => {
      const document = read([two(0, 17, 7, 19)]);
      const wilson = facts(document, "one_group_proportion", "wilson_1927");
      expectInterval(byEvents(wilson, 0), 0, 0, 0.184318);
      expectInterval(only(document, "one_group_proportion", "clopper_pearson_1934"), 0, 0, 0.195064);
      expectInterval(byEvents(wilson, 7), 0.368421, 0.191495, 0.589605);
      expectInterval(only(document, "risk_difference"), -0.368421, -0.589605, -0.112929);
      expectInterval(only(document, "risk_ratio", "koopman_1984"), 0, 0, 0.528357);
      expectInterval(only(document, "odds_ratio", "exact_conditional_cornfield_1956"), 0, 0, 0.618991);
    });

    it("reversed: infinite ratios with finite lower limits", () => {
      const document = read([two(7, 19, 0, 17, ["Group 0", "Group 1"])]);
      expectInterval(only(document, "risk_difference"), 0.368421, 0.112929, 0.589605);
      const rr = only(document, "risk_ratio", "koopman_1984");
      near(rr.value, Infinity);
      near(rr.interval?.lower, 1.892658);
      near(rr.interval?.upper, Infinity);
      const or = only(document, "odds_ratio", "exact_conditional_cornfield_1956");
      near(or.value, Infinity);
      near(or.interval?.lower, 1.615534);
      near(or.interval?.upper, Infinity);
    });

    it("no events or all events in both: RD only, ratios boundary_counts", () => {
      const none = read([two(0, 17, 0, 19)]);
      expectInterval(only(none, "risk_difference"), 0, -0.168179, 0.184318);
      expect(facts(none, "risk_ratio")).toHaveLength(0);
      expect(facts(none, "odds_ratio")).toHaveLength(0);
      expect(reasons(none)).toContain("boundary_counts");
      const all = read([two(17, 17, 19, 19)]);
      expectInterval(only(all, "risk_difference"), 0, -0.184318, 0.168179);
      expect(facts(all, "risk_ratio")).toHaveLength(0);
      expect(reasons(all)).toContain("boundary_counts");
    });

    it("a group size of 0 and a count above its group are invalid_count", () => {
      expect(reasons(read([two(0, 0, 7, 19)]))).toContain("invalid_count");
      expect(reasons(read([two(18, 17, 7, 19)]))).toContain("invalid_count");
    });
  });

  describe.each(ORIENTATIONS)("fixtures F, G and H, groups as %s", (turnedNow) => {
    beforeEach(() => { orientation = turnedNow; });

    describe("fixture F, subgroups", () => {
      const subgroups = (first: [number, number, number, number], second: [number, number, number, number],
        childB = "Group B") => {
        const header = (label: string, n: number) => `${label} (N = ${n})`;
        return wrap({
          head: [
            ["", { text: "Subgroup one", colspan: 2 }, { text: "Subgroup two", colspan: 2 }],
            ["", header("Group A", first[1]), header("Group B", first[3]), header("Group A", second[1]), header(childB, second[3])]
          ],
          bodies: [[["Events", `${first[0]} (${percent(first[0], first[1])}%)`, `${first[2]} (${percent(first[2], first[3])}%)`,
            `${second[0]} (${percent(second[0], second[1])}%)`, `${second[2]} (${percent(second[2], second[3])}%)`]]]
        });
      };

      it("fixture A against 28 of 131 and 23 of 139", () => {
        const document = read([subgroups([37, 137, 19, 149], [28, 131, 23, 139])]);
        const rd = facts(document, "risk_difference");
        expect(rd).toHaveLength(2);
        expectInterval(rd.find((fact) => fact.operands.a === 28)!, 0.048273, -0.045366, 0.142210);
        expectInterval(facts(document, "risk_ratio").find((fact) => fact.operands.a === 28)!, 1.291736, 0.785637, 2.123857);
        expectInterval(facts(document, "odds_ratio").find((fact) => fact.operands.a === 28)!, 1.371043, 0.743419, 2.528532);
        expectInterval(only(document, "difference_of_risk_differences"), 0.094283, -0.037374, 0.225099);
        const rr = only(document, "ratio_of_risk_ratios");
        expectInterval(rr, 1.639608, 0.808761, 3.323993);
        near(rr.details?.log_difference as number, 0.494457);
        expect(rr.details?.log_interval).toEqual([expect.closeTo(-0.212252, 6), expect.closeTo(1.201167, 6)]);
        near(rr.p_value, 0.170278);
        const or = only(document, "ratio_of_odds_ratios");
        expectInterval(or, 1.846463, 0.777289, 4.386301);
        near(or.details?.log_difference as number, 0.613272);
        expect(or.details?.log_interval).toEqual([expect.closeTo(-0.251943, 6), expect.closeTo(1.478486, 6)]);
        near(or.p_value, 0.164760);
        expect(rr.assumptions.disjoint_subgroups).toBe("not_established");
      });

      it("small counts: MOVER for the difference, sparse_cells for the ratio scales", () => {
        const document = read([subgroups([0, 17, 7, 19], [4, 23, 2, 29])]);
        const second = (metric: string) => facts(document, metric).find((fact) => fact.operands.a === 4)!;
        expectInterval(second("risk_difference"), 0.104948, -0.078211, 0.308605);
        expectInterval(second("risk_ratio"), 2.521739, 0.585657, 11.099083);
        expectInterval(second("odds_ratio"), 2.842105, 0.357212, 33.747204);
        expectInterval(only(document, "difference_of_risk_differences"), -0.473369, -0.774032, -0.159008);
        expect(facts(document, "ratio_of_risk_ratios")).toHaveLength(0);
        expect(reasons(document)).toContain("sparse_cells");
      });

      it("computes no interaction when the child headers differ", () => {
        const document = read([subgroups([37, 137, 19, 149], [28, 131, 23, 139], "Group C")]);
        expect(facts(document, "difference_of_risk_differences")).toHaveLength(0);
      });

      it("reads two row groups as subgroups: a sized header row per tbody, or group rows per tbody when turned", () => {
        const sized = (label: string, n: number) => ({ text: `${label} (N = ${n})`, th: true });
        const cell = (x: number, n: number) => `${x} (${percent(x, n)}%)`;
        // Groups as columns: each tbody repeats its group header row with its own sizes, which heads that tbody only.
        // Groups as rows: each tbody holds the subgroup's group rows. (A turned tbody would be a colgroup.)
        const table = orientation === "columns"
          ? tableWrap({ bodies: [
            [[{ text: "", th: true }, sized("Group A", 137), sized("Group B", 149)], ["Events", cell(37, 137), cell(19, 149)]],
            [[{ text: "", th: true }, sized("Group A", 131), sized("Group B", 139)], ["Events", cell(28, 131), cell(23, 139)]]] })
          : tableWrap({ head: [["", "Events"]], bodies: [
            [[sized("Group A", 137), cell(37, 137)], [sized("Group B", 149), cell(19, 149)]],
            [[sized("Group A", 131), cell(28, 131)], [sized("Group B", 139), cell(23, 139)]]] });
        const document = read([table]);
        expect(facts(document, "risk_difference")).toHaveLength(2);
        expectInterval(facts(document, "risk_difference").find((fact) => fact.operands.a === 28)!, 0.048273, -0.045366, 0.142210);
        expectInterval(only(document, "difference_of_risk_differences"), 0.094283, -0.037374, 0.225099);
        expectInterval(only(document, "ratio_of_risk_ratios"), 1.639608, 0.808761, 3.323993);
        expectInterval(only(document, "ratio_of_odds_ratios"), 1.846463, 0.777289, 4.386301);
      });

      it("a subgroup equal to the whole table: the pair's facts, and no interaction", () => {
        const whole = wrap({ head: [["", { text: "All participants", colspan: 2 }], ["", "Group A (N = 137)", "Group B (N = 149)"]],
          bodies: [[["Events", "37 (27.0%)", "19 (12.8%)"]]] });
        const document = read([whole]);
        expectFixtureAEffects(document);
        for (const metric of ["difference_of_risk_differences", "ratio_of_risk_ratios", "ratio_of_odds_ratios"]) {
          expect(facts(document, metric)).toHaveLength(0);
        }
        expect(document.tables[0]!.refusals.some((refusal) => refusal.detail === "more_than_two_subgroups")).toBe(false);
      });

      it("compares within each subgroup only, never across them", () => {
        const document = read([subgroups([37, 137, 19, 149], [28, 131, 23, 139])]);
        const pairs = facts(document, "risk_difference").map((fact) => [fact.operands.a, fact.operands.b]);
        expect(pairs.sort()).toEqual([[28, 23], [37, 19]]);
        expect(facts(document, "ordered_score_statistic")).toHaveLength(0);
      });
    });

    describe("fixture G, refusals", () => {
      const simple = (head: Cell[], cells: Cell[]) => wrap({ head: [head], bodies: [[cells]] });
      it.each([
        ["no group size", simple(["", "Group A", "Group B"], ["Outcome", "37", "19"]), "statistical_role_unestablished"],
        ["a rounded percentage without a count", simple(["", "Group A (N = 137)", "Group B (N = 149)"], ["Outcome", "27.0%", "12.8%"]), "statistical_role_unestablished"],
        ["dashes and blanks beside a count without size", simple(["", "Group A", "Group B"], ["Outcome", "–", "37 (27.0%)"]), "denominator_unavailable"],
        ["dashes", simple(["", "Group A (N = 137)", "Group B (N = 149)"], ["Outcome", "–", "19 (12.8%)"]), "statistical_role_unestablished"],
        ["blanks", simple(["", "Group A (N = 137)", "Group B (N = 149)"], ["Outcome", "", "19 (12.8%)"]), "statistical_role_unestablished"],
        ["censored values", simple(["", "Group A (N = 137)", "Group B (N = 149)"], ["Outcome", "<5", "19 (12.8%)"]), "statistical_role_unestablished"],
        ["ranges", simple(["", "Group A (N = 137)", "Group B (N = 149)"], ["Outcome", "12–19", "19 (12.8%)"]), "statistical_role_unestablished"],
        ["fractional counts", simple(["", "Group A (N = 137)", "Group B (N = 149)"], ["Outcome", "37.4 (27.3%)", "19 (12.8%)"]), "statistical_role_unestablished"],
        ["incompatible units", simple(["", "Group A (N = 137)", "Group B (N = 149)"], ["Outcome", "37 (270‰)", "19 (12.8%)"]), "units_incompatible"],
        ["a number with no symbol", simple(["", "Group A (N = 137)", "Group B (N = 149)"], ["Outcome", "137", "149"]), "statistical_role_unestablished"]
      ])("%s", (_name, table, reason) => {
        const document = read([table]);
        expect(reasons(document)).toContain(reason);
        for (const refusal of document.tables[0]!.refusals) {
          expect(TABLE_FACT_REASONS).toContain(refusal.reason);
          expect(JSON.stringify(refusal)).not.toMatch(/"value"|significant|consistent/u);
        }
        expect(facts(document, "risk_difference")).toHaveLength(0);
      });

      it.each([["dash", "–"], ["blank", ""], ["text", "NR"], ["negative_number", "-37 (-27.0%)"],
        ["negative_number", "−37/137"], ["fractional_count", "37.4 (27.3%)"]])("returns a %s cell itself with its reason, and no number", (form, text) => {
        const document = read([simple(["", "Group A (N = 137)", "Group B (N = 149)"], ["Outcome", text, "19 (12.8%)"])]);
        const table = document.tables[0]!;
        const position = table.cells.find((cell) => cell.text === text && !cell.header && cell.row_label !== undefined)!;
        const refusal = table.refusals.find((candidate) => candidate.cell_form === form)!;
        expect(refusal).toMatchObject({ reason: "statistical_role_unestablished" });
        expect(refusal.cells).toEqual([{ row: position.row, column: position.column }]);
        expect(facts(document, "risk_difference")).toHaveLength(0);
        expect(table.facts.every((fact) => fact.inputs.every((input) => input.text !== text || input.role === "group_size"))).toBe(true);
      });

      it("two different sizes for one group are conflicting_denominators", () => {
        const table = wrap({ head: [["", "Group A (N = 137)", "Group B (N = 149)"]],
          bodies: [[["Outcome", "37/138", "19/149"]]] });
        expect(reasons(read([table]))).toContain("conflicting_denominators");
      });

      it("shows every assumption as not established", () => {
        const all = read([wrap({ head: [["", "0 mg (N = 71)", "10 mg (N = 71)", "20 mg (N = 71)"]],
          bodies: [[["Events", "11 (15.5%)", "22 (31.0%)", "33 (46.5%)"]]] })]);
        const states = all.tables[0]!.facts.flatMap((fact) => Object.values(fact.assumptions));
        expect(new Set(states)).toEqual(new Set(["not_established"]));
      });
    });

    describe("fixture H, any language and field", () => {
      const languages: Array<[string, string, string, string]> = [
        ["English", "Group A", "Group B", "Outcome"],
        ["Spanish", "Grupo A", "Grupo B", "Resultado"],
        ["Arabic", "المجموعة أ", "المجموعة ب", "النتيجة"],
        ["Japanese", "群A", "群B", "転帰"],
        ["Russian", "Группа А", "Группа Б", "Исход"],
        ["Field outside health", "Plot A", "Plot B", "Seedlings surviving"]
      ];
      const signature = (document: TableFactsDocument) => document.tables.map((table) => ({
        status: table.status,
        facts: table.facts.map((fact) => [fact.metric, fact.method, fact.value, fact.interval, fact.p_value, fact.operands, fact.details]),
        refusals: table.refusals.map((refusal) => [refusal.reason, refusal.metric, refusal.cell_form])
      }));

      it("gives identical facts and statuses in every language and script, with no word added", () => {
        const baseline = signature(read([fixtureA(3)]));
        for (const [, labelA, labelB, outcome] of languages) {
          const document = read([fixtureA(3, { labels: [labelA, labelB], outcome })]);
          expect(signature(document)).toEqual(baseline);
          const words = new Set(document.tables[0]!.facts.flatMap((fact) => fact.inputs.map((input) => input.text)));
          for (const word of words) expect(document.tables[0]!.cells.map((cell) => cell.text)).toContain(word);
        }
      });

      it("gives the same facts with rows and columns permuted", () => {
        const columns = read([fixtureA(2)]);
        const rows = read([fixtureA(2, { rows: true })]);
        const values = (document: TableFactsDocument) => document.tables[0]!.facts
          .map((fact) => [fact.metric, fact.method, fact.value, fact.interval]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
        expect(values(rows)).toEqual(values(columns));
      });

      it("gives the same facts with groups as rows for ordered groups and zeros (fixtures D and E)", () => {
        const values = (document: TableFactsDocument) => document.tables[0]!.facts
          .map((fact) => JSON.stringify([fact.metric, fact.method, fact.value, fact.interval, fact.p_value])).sort();
        const pairs: Array<[Array<[string, number, number]>, string]> = [
          [[["0 mg", 11, 71], ["10 mg", 22, 71], ["20 mg", 33, 71]], "D"],
          [[["Group 1", 0, 17], ["Group 0", 7, 19]], "E"],
        ];
        for (const [groups, name] of pairs) {
          const cell = ([, count, size]: [string, number, number]) => `${count} (${size === 0 ? "0.0" : percent(count, size)}%)`;
          const header = ([label, , size]: [string, number, number]) => `${label} (N = ${size})`;
          const columns = read([tableWrap({ head: [["", ...groups.map(header)]], bodies: [[["Events", ...groups.map(cell)]]] })]);
          const rows = read([tableWrap({ head: [["", "Events"]],
            bodies: [groups.map((group) => [{ text: header(group), th: true }, cell(group)] as Cell[])] })]);
          expect(values(columns).length, name).toBeGreaterThan(0);
          expect(values(rows), name).toEqual(values(columns));
        }
      });

      it("gives two tables with the same caption and publisher ID different IDs", () => {
        const table = wrap({ id: "T1", label: "Table 1", caption: "Same caption.", head: [["", "Group A", "Group B"]], bodies: [[["Outcome", "37/137", "19/149"]]] });
        const document = read([table, table]);
        expect(document.tables).toHaveLength(2);
        expect(document.tables[0]!.table_id).not.toBe(document.tables[1]!.table_id);
        expect(document.tables[0]!.facts.map((fact) => fact.value)).toEqual(document.tables[1]!.facts.map((fact) => fact.value));
      });

      it("holds the invariants on seeded two-group and partition tables", () => {
        const random = seeded(48);
        for (let round = 0; round < 40; round += 1) {
          const n1 = 20 + Math.floor(random() * 300);
          const n0 = 20 + Math.floor(random() * 300);
          const a = 1 + Math.floor(random() * (n1 - 2));
          const b = 1 + Math.floor(random() * (n0 - 2));
          const forward = read([wrap({ head: [["", "Group A", "Group B"]], bodies: [[["Outcome", `${a}/${n1}`, `${b}/${n0}`]]] })]);
          const backward = read([wrap({ head: [["", "Group B", "Group A"]], bodies: [[["Outcome", `${b}/${n0}`, `${a}/${n1}`]]] })]);
          const rd = only(forward, "risk_difference");
          const rdBack = only(backward, "risk_difference");
          near(rd.value, -(rdBack.value as number), 1e-9);
          near(rd.interval!.lower, -(rdBack.interval!.upper as number), 1e-9);
          near(rd.value, a / n1 - b / n0, 1e-9);
          const rr = facts(forward, "risk_ratio")[0]!;
          const rrBack = facts(backward, "risk_ratio")[0]!;
          near(rr.value, 1 / (rrBack.value as number), 1e-9 * Math.max(1, rr.value as number));
          near(rr.interval!.lower, 1 / (rrBack.interval!.upper as number), 1e-6 * Math.max(1, rr.interval!.lower as number));
          const parts = [1 + Math.floor(random() * 20), 1 + Math.floor(random() * 20), 1 + Math.floor(random() * 20)];
          const size = parts.reduce((sum, part) => sum + part, 0) + (round % 3 === 0 ? 1 : 0);
          const partition = read([wrap({ head: [["", `All (N = ${size})`]], bodies: [
            [[{ text: "Category", rowspan: 3 }, `${parts[0]} (${percent(parts[0]!, size)}%)`], [`${parts[1]} (${percent(parts[1]!, size)}%)`],
              [`${parts[2]} (${percent(parts[2]!, size)}%)`]]
          ] })]);
          const sum = only(partition, "partition_sum");
          expect(sum.details).toMatchObject({ sum: size - (round % 3 === 0 ? 1 : 0), group_size: size,
            difference: round % 3 === 0 ? -1 : 0 });
        }
      });
    });
  });

});

describe("JATS only", () => {
  beforeEach(() => { format = "jats"; orientation = "columns"; });

  it("finds tables in the body, back matter, appendices and floats-group, with one status each", () => {
    const appendix = `<back><app-group><app><title>Appendix</title>${tableWrap({ label: "Table A1", head: [["", "Group A", "Group B"]], bodies: [[["Outcome", "37/137", "19/149"]]] })}</app></app-group></back>`;
    const floats = `<floats-group>${tableWrap({ label: "Table 3", head: [["", "Group A", "Group B"]], bodies: [[["Outcome", "37/137", "19/149"]]] })}</floats-group>`;
    const image = tableWrap({ label: "Table 4", caption: "Image only.", bodies: [], replaceTable: "<graphic xlink:href=\"t4.jpg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\"/>" });
    const oasis = tableWrap({ label: "Table 5", bodies: [], replaceTable:
      "<oasis:table xmlns:oasis=\"http://www.niso.org/standards/z39-96/ns/oasis-exchange/table\"><oasis:tgroup cols=\"1\"><oasis:tbody><oasis:row><oasis:entry>1</oasis:entry></oasis:row></oasis:tbody></oasis:tgroup></oasis:table>" });
    const nested = tableWrap({ label: "Table 6", bodies: [[["Outer", { text: "", raw: true, inner: "<table><tbody><tr><td>Inner</td><td>3/9</td></tr></tbody></table>" }]]] });
    const document = read([fixtureA(1), image, oasis, nested], { back: appendix, floats });
    const statuses = Object.values(document.statuses).reduce((sum, count) => sum + count, 0);
    expect(statuses).toBe(document.tables_found);
    expect(document.tables_found).toBe(document.tables.length);
    const byLabel = (label: string) => document.tables.find((table) => table.label === label)!;
    expect(byLabel("Table 1").status).toBe("facts_computed");
    expect(byLabel("Table 4")).toMatchObject({ status: "unavailable", reason: "markup_unavailable" });
    expect(byLabel("Table 5")).toMatchObject({ status: "refused", reason: "unsupported_table_structure" });
    expect(byLabel("Table A1").section_path).toContain("Back matter");
    expect(byLabel("Table 3").section_path).toEqual(["Tables and figures"]);
    const inner = document.tables.find((table) => table.nested_in !== undefined);
    expect(inner?.nested_in).toBe(byLabel("Table 6").table_id);
    expect(inner?.label).toBeUndefined();
    expect(new Set(document.tables.map((table) => table.table_id)).size).toBe(document.tables.length);
  });
});

describe("JATS table-wrap-group and alternatives", () => {
  beforeEach(() => { format = "jats"; orientation = "columns"; });
  const two = (label: string) => tableWrap({ label, head: [["", "Group A (N = 137)", "Group B (N = 149)"]],
    bodies: [[["Outcome", "37 (27.0%)", "19 (12.8%)"]]] });

  it("finds each table of a table-wrap-group once, with its own label", () => {
    const group = `<table-wrap-group id="g1"><label>Table 2</label>${two("Table 2a")}${two("Table 2b")}</table-wrap-group>`;
    const document = read([group]);
    expect(document.tables.map((table) => table.label)).toEqual(["Table 2a", "Table 2b"]);
    expect(document.tables.map((table) => table.status)).toEqual(["facts_computed", "facts_computed"]);
    for (const table of document.tables) expectFixtureAEffects({ ...document, tables: [table] });
  });

  it("reads the table of an alternatives element once, beside its image", () => {
    const alternatives = "<table-wrap id=\"t3\"><label>Table 3</label><alternatives>" +
      "<graphic xlink:href=\"t3.jpg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\"/><table><thead><tr><th></th>" +
      "<th>Group A (N = 137)</th><th>Group B (N = 149)</th></tr></thead><tbody><tr><td>Outcome</td><td>37 (27.0%)</td>" +
      "<td>19 (12.8%)</td></tr></tbody></table></alternatives></table-wrap>";
    const document = read([alternatives]);
    expect(document.tables_found).toBe(1);
    expect(document.tables[0]).toMatchObject({ label: "Table 3", publisher_id: "t3", status: "facts_computed" });
    expectFixtureAEffects(document);
  });
});

describe("limits hold on hostile input", () => {
  beforeEach(() => { format = "jats"; orientation = "columns"; });
  const timed = <T>(run: () => T): { value: T; ms: number } => {
    const started = performance.now();
    const value = run();
    return { value, ms: performance.now() - started };
  };

  it("refuses counts and group sizes above the magnitude limit", () => {
    const document = read([tableWrap({ head: [["", "Group A (N = 2000000000)", "Group B (N = 149)"]],
      bodies: [[["Outcome", "37 (0.0%)", "19 (12.8%)"]]] })]);
    expect(document.tables[0]!.refusals.some((refusal) => refusal.reason === "computation_limit" &&
      refusal.detail === "magnitude_limit")).toBe(true);
    expect(document.status).toBe("incomplete");
    expect(facts(document, "risk_difference")).toHaveLength(0);
  });

  it("stops the exact odds-ratio interval at its support limit, quickly", () => {
    const { value: document, ms } = timed(() => read([tableWrap({ head: [["", "Group A", "Group B"]],
      bodies: [[["Outcome", "5/900000000", "899999990/900000000"]]] })]));
    expect(facts(document, "odds_ratio")).toHaveLength(0);
    expect(document.tables[0]!.refusals.some((refusal) => refusal.reason === "computation_limit" &&
      refusal.metric === "odds_ratio")).toBe(true);
    expect(document.status).toBe("incomplete");
    expect(facts(document, "risk_difference")).toHaveLength(1);
    expect(ms).toBeLessThan(5_000);
  });

  it("stops the exact trend test at its work limit, quickly, with no approximate test instead", () => {
    const { value: document, ms } = timed(() => read([tableWrap({
      head: [["", "0 mg (N = 3)", "1 mg (N = 2000)", "2 mg (N = 2000)", "3 mg (N = 2000)"]],
      bodies: [[["Events", "0 (0.0%)", "1000 (50.0%)", "1000 (50.0%)", "1000 (50.0%)"]]] })]));
    expect(facts(document, "ordered_score_statistic")).toHaveLength(0);
    expect(document.tables[0]!.refusals.some((refusal) => refusal.reason === "computation_limit" &&
      refusal.metric === "ordered_score_statistic")).toBe(true);
    expect(document.status).toBe("incomplete");
    expect(ms).toBeLessThan(5_000);
  });

  it("refuses ordered-group scores past the score limits on that metric only, and the page still parses", () => {
    const huge = "1" + "0".repeat(400);
    const document = read([tableWrap({ head: [["", "Dose 0 (N = 71)", `Dose ${huge} (N = 71)`, `Dose 2${huge} (N = 71)`]],
      bodies: [[["Events", "11 (15.5%)", "22 (31.0%)", "33 (46.5%)"]]] })]);
    const table = document.tables[0]!;
    expect(facts(document, "ordered_score_statistic")).toHaveLength(0);
    expect(facts(document, "direction_changes")).toHaveLength(0);
    expect(table.refusals.some((refusal) => refusal.reason === "computation_limit" && refusal.detail === "magnitude_limit" &&
      refusal.metric === "ordered_score_statistic")).toBe(true);
    expect(facts(document, "risk_difference")).toHaveLength(3);
    expect(JSON.stringify(document)).not.toContain("null");
  });

  it("names the document's fact limit as such, and a failed table makes the document incomplete", () => {
    // Four groups and a hundred rows give each table more facts than its limit; ten tables reach the document's.
    const big = (label: string) => tableWrap({ label,
      head: [["", ...[0, 1, 2, 3].map((group) => `Arm ${String.fromCharCode(65 + group)} (N = 500)`)]],
      bodies: [Array.from({ length: 100 }, (_, row) => [`Row ${row}`,
        ...[0, 1, 2, 3].map((group) => `${50 + row + group} (${percent(50 + row + group, 500)}%)`)])] });
    const document = read(Array.from({ length: 11 }, (_, index) => big(`Table ${index + 1}`)));
    expect(document.status).toBe("incomplete");
    expect(document.facts_total).toBe(20_000);
    expect(document.tables.slice(0, 10).map((table) => table.detail)).toEqual(Array(10).fill("facts_per_table"));
    expect(document.tables[10]).toMatchObject({ status: "limit_reached", reason: "computation_limit", detail: "facts_per_document" });
    expect(document.tables[10]!.refusals.some((refusal) => refusal.detail === "facts_per_document")).toBe(true);
  }, 60_000);

  it("counts tables past the document limit and refuses spans past the span limit", () => {
    const tiny = tableWrap({ head: [["", "A"]], bodies: [[["x", "1"]]] });
    const span = tableWrap({ label: "Table S", bodies: [[[{ text: "x", colspan: 1001 }]]] });
    const document = read([span, ...Array.from({ length: 305 }, () => tiny)]);
    expect(document.tables_found).toBe(306);
    expect(document.tables_beyond_limit).toBe(6);
    expect(document.status).toBe("incomplete");
    expect(Object.values(document.statuses).reduce((sum, count) => sum + count, 0)).toBe(306);
    expect(document.tables[0]).toMatchObject({ status: "refused", reason: "unsupported_table_structure", detail: "invalid_span" });
  });
});
