import { describe, expect, it } from "vitest";
import { buildJatsTableFacts } from "@askrigor/sources";
import { jatsArticle, SOURCE, tableWrap } from "./helpers/table-facts-fixtures.js";

const read = (tables: string[], extra: {back?:string; floats?:string} = {}) =>
  buildJatsTableFacts(jatsArticle({tables,...extra}), SOURCE);

describe("JATS only", () => {


  it("finds tables in the body, back matter, appendices and floats-group, with one status each", () => {
    const appendix = `<back><app-group><app><title>Appendix</title>${tableWrap({ label: "Table A1", head: [["", "Group A", "Group B"]], bodies: [[["Outcome", "37/137", "19/149"]]] })}</app></app-group></back>`;
    const floats = `<floats-group>${tableWrap({ label: "Table 3", head: [["", "Group A", "Group B"]], bodies: [[["Outcome", "37/137", "19/149"]]] })}</floats-group>`;
    const image = tableWrap({ label: "Table 4", caption: "Image only.", bodies: [], replaceTable: "<graphic xlink:href=\"t4.jpg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\"/>" });
    const oasis = tableWrap({ label: "Table 5", bodies: [], replaceTable:
      "<oasis:table xmlns:oasis=\"http://www.niso.org/standards/z39-96/ns/oasis-exchange/table\"><oasis:tgroup cols=\"1\"><oasis:tbody><oasis:row><oasis:entry>1</oasis:entry></oasis:row></oasis:tbody></oasis:tgroup></oasis:table>" });
    const nested = tableWrap({ label: "Table 6", bodies: [[["Outer", { text: "", raw: true, inner: "<table><tbody><tr><td>Inner</td><td>3/9</td></tr></tbody></table>" }]]] });
    const document = read([tableWrap({label:"Table 1",bodies:[[["37/137"]]]}), image, oasis, nested], { back: appendix, floats });
    const statuses = Object.values(document.statuses).reduce((sum, count) => sum + count, 0);
    expect(statuses).toBe(document.tables_found);
    expect(document.tables_found).toBe(document.tables.length);
    const byLabel = (label: string) => document.tables.find((table) => table.label === label)!;
    expect(byLabel("Table 1").status).toBe("no_fact_allowed");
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

  const two = (label: string) => tableWrap({ label, head: [["", "Group A (N = 137)", "Group B (N = 149)"]],
    bodies: [[["Outcome", "37 (27.0%)", "19 (12.8%)"]]] });

  it("finds each table of a table-wrap-group once, with its own label", () => {
    const group = `<table-wrap-group id="g1"><label>Table 2</label>${two("Table 2a")}${two("Table 2b")}</table-wrap-group>`;
    const document = read([group]);
    expect(document.tables.map((table) => table.label)).toEqual(["Table 2a", "Table 2b"]);
    expect(document.tables.map((table) => table.status)).toEqual(["no_fact_allowed", "no_fact_allowed"]);
  });

  it("reads the table of an alternatives element once, beside its image", () => {
    const alternatives = "<table-wrap id=\"t3\"><label>Table 3</label><alternatives>" +
      "<graphic xlink:href=\"t3.jpg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\"/><table><thead><tr><th></th>" +
      "<th>Group A (N = 137)</th><th>Group B (N = 149)</th></tr></thead><tbody><tr><td>Outcome</td><td>37 (27.0%)</td>" +
      "<td>19 (12.8%)</td></tr></tbody></table></alternatives></table-wrap>";
    const document = read([alternatives]);
    expect(document.tables_found).toBe(1);
    expect(document.tables[0]).toMatchObject({ label: "Table 3", publisher_id: "t3", status: "no_fact_allowed" });
  });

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
