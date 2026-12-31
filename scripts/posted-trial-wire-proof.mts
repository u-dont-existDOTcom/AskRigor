import { isDeepStrictEqual } from "node:util";

export type Row = Record<string, unknown>;
export const obj = (v: unknown): Row => v !== null && typeof v === "object" && !Array.isArray(v) ? v as Row : {};
export const arr = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
export const rows = (v: unknown): Row[] => arr(v).map(obj);
const omit = (r: Row, ...keys: string[]): Row => Object.fromEntries(Object.entries(r).filter(([key]) => !keys.includes(key)));
const serialized = (v: unknown) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const MISSING = "not posted";

interface Layout {
  columns: string[];
  original: string[];
  groupId: boolean;
  ids: Map<unknown, unknown>;
  missing: string[];
}

/** Decode against the independent full source projection, never call the production compactor.
 * Differences report structural paths only; no real names, values or contact information. */
export class WireProof {
  readonly differences: string[] = [];
  compared = 0;

  check(path: string, actual: unknown, expected: unknown): void {
    this.compared++;
    if (!isDeepStrictEqual(serialized(actual), serialized(expected))) this.differences.push(path);
  }

  /** A title-only table is safe only if titles identify every group and no anomalous
   * row or analysis references a group that cannot be reconstructed by that title. */
  private canOmitId(groups: Row[], tables: { cells: unknown[]; idIndex: number }[], analyses: Row[] = []): boolean {
    const map = new Map(groups.map(g => [g.title, g.id]));
    if (map.size !== groups.length || groups.some(g => g.title === MISSING || g.id === MISSING)) return false;
    if (new Set(groups.map(g => g.id)).size !== groups.length) return false;
    for (const { cells, idIndex } of tables) {
      for (const value of cells) {
        const cell = arr(value);
        if (!map.has(cell[0]) || map.get(cell[0]) !== cell[idIndex]) return false;
      }
    }
    return analyses.every(g => map.has(g.title) && map.get(g.title) === g.id);
  }

  private layout(path: string, actual: Row, expected: Row, field: string, missingField: string,
    optional: string[], sourceCells: unknown[], groupId: boolean, groups: Row[]): Layout {
    const original = arr(expected[field]).map(String);
    const missing = optional.filter(c => sourceCells.every(row => arr(row)[original.indexOf(c)] === MISSING));
    const columns = arr(actual[field]).map(String);
    const expectedColumns = original.filter(c => !missing.includes(c) && (c !== "group_id" || groupId));
    this.check(path + "." + field, columns, expectedColumns);
    this.check(path + "." + missingField, arr(actual[missingField]), missing);
    const ids = new Map(groups.map(g => [g.title, g.id]));
    return { columns, original, groupId, ids, missing };
  }

  private groups(path: string, actual: unknown, expected: unknown, keepId: boolean): void {
    const given = rows(actual), wanted = rows(expected);
    this.check(path + ".length", given.length, wanted.length);
    for (let i = 0; i < wanted.length; i++) {
      this.check(path + "." + i, given[i], keepId ? wanted[i] : omit(wanted[i]!, "id"));
    }
  }

  private cells(path: string, actual: unknown, expected: unknown, layout: Layout): void {
    const given = arr(actual), wanted = arr(expected);
    this.check(path + ".length", given.length, wanted.length);
    for (let i = 0; i < wanted.length; i++) {
      const cell = arr(given[i]);
      this.check(path + "." + i + ".width", cell.length, layout.columns.length);
      const expanded = layout.original.map(column => {
        const index = layout.columns.indexOf(column);
        if (index >= 0) return cell[index];
        if (column === "group_id" && !layout.groupId) return layout.ids.get(cell[layout.columns.indexOf("group_title")]);
        if (layout.missing.includes(column)) return MISSING;
        return undefined; // never infer an undeclared omission
      });
      this.check(path + "." + i, expanded, wanted[i]);
    }
  }

  private denoms(path: string, actual: unknown, expected: unknown, layout: Layout): void {
    const given = rows(actual), wanted = rows(expected);
    this.check(path + ".length", given.length, wanted.length);
    wanted.forEach((denom, i) => {
      const got = given[i] ?? {};
      this.check(path + "." + i + ".fields", omit(got, "cells"), omit(denom, "cells"));
      this.cells(path + "." + i + ".cells", got.cells, denom.cells, layout);
    });
  }

  private category(path: string, actual: Row, expected: Row, layout: Layout): void {
    const expectedFields = expected.title === MISSING ? omit(expected, "cells", "title") : omit(expected, "cells");
    this.check(path + ".fields", omit(actual, "cells"), expectedFields);
    this.cells(path + ".cells", actual.cells, expected.cells, layout);
  }

  private analysis(path: string, actual: Row, expected: Row, keepId: boolean): void {
    this.check(path + ".fields", omit(actual, "groups"), omit(expected, "groups"));
    this.groups(path + ".groups", actual.groups, expected.groups, keepId);
  }

  private outcomeLayouts(path: string, actual: Row, expected: Row) {
    const groups = rows(expected.groups), classes = rows(expected.classes);
    const measurements = classes.flatMap(c => rows(c.categories).flatMap(cat => arr(cat.cells)));
    const denominatorCells = [...rows(expected.denominators), ...classes.flatMap(c => rows(c.denominators))].flatMap(d => arr(d.cells));
    const analyses = rows(expected.analyses).flatMap(a => rows(a.groups));
    const measurementIdIndex = arr(expected.measurement_columns).indexOf("group_id");
    const denominatorIdIndex = arr(expected.denominator_columns).indexOf("group_id");
    const groupId = !this.canOmitId(groups, [{ cells: measurements, idIndex: measurementIdIndex },
      { cells: denominatorCells, idIndex: denominatorIdIndex }], analyses);
    const measurement = this.layout(path, actual, expected, "measurement_columns", "measurement_columns_not_posted",
      ["value", "spread", "lower_limit", "upper_limit", "comment"], measurements, groupId, groups);
    const denominator = this.layout(path, actual, expected, "denominator_columns", "denominator_columns_not_posted",
      ["value"], denominatorCells, groupId, groups);
    return { groupId, measurement, denominator };
  }

  private outcomeHeader(path: string, actual: Row, expected: Row, fragment = false) {
    const layout = this.outcomeLayouts(path, actual, expected);
    const keys = ["classes", "analyses", "groups", "denominator_columns", "measurement_columns", "measurement_columns_not_posted",
      "denominator_columns_not_posted", "denominators"];
    if (fragment) keys.push("parts");
    this.check(path + ".fields", omit(actual, ...keys), omit(expected, ...keys));
    this.groups(path + ".groups", actual.groups, expected.groups, layout.groupId);
    this.denoms(path + ".denominators", actual.denominators, expected.denominators, layout.denominator);
    return layout;
  }

  outcome(path: string, actual: unknown, expected: unknown): void {
    const a = obj(actual), e = obj(expected);
    const { groupId, measurement, denominator } = this.outcomeHeader(path, a, e);
    const classes = rows(a.classes), sourceClasses = rows(e.classes);
    this.check(path + ".classes.length", classes.length, sourceClasses.length);
    sourceClasses.forEach((source, ci) => {
      const got = classes[ci] ?? {}, base = path + ".classes." + ci;
      this.check(base + ".fields", omit(got, "denominators", "categories"), omit(source, "denominators", "categories"));
      this.denoms(base + ".denominators", got.denominators, source.denominators, denominator);
      const categories = rows(got.categories), wanted = rows(source.categories);
      this.check(base + ".categories.length", categories.length, wanted.length);
      wanted.forEach((cat, index) => this.category(base + ".categories." + index, categories[index] ?? {}, cat, measurement));
    });
    const analyses = rows(a.analyses), sourceAnalyses = rows(e.analyses);
    this.check(path + ".analyses.length", analyses.length, sourceAnalyses.length);
    sourceAnalyses.forEach((analysis, i) => this.analysis(path + ".analyses." + i, analyses[i] ?? {}, analysis, groupId));
  }

  fragment(path: string, actual: Row, expected: Row, expectedPieces: Row[], from: number): void {
    const { groupId, measurement, denominator } = this.outcomeHeader(path, actual, expected, true);
    const pieces = rows(actual.parts), wanted = expectedPieces.slice(from - 1, from - 1 + pieces.length);
    this.check(path + ".parts.length", pieces.length, wanted.length);
    wanted.forEach((piece, i) => {
      const got = pieces[i] ?? {}, pp = path + ".parts." + (from + i);
      this.check(pp + ".fields", omit(got, "denominators", "category", "analysis"), omit(piece, "denominators", "category", "analysis"));
      if ("denominators" in piece) this.denoms(pp + ".denominators", got.denominators, piece.denominators, denominator);
      if ("category" in piece) this.category(pp + ".category", obj(got.category), obj(piece.category), measurement);
      if ("analysis" in piece) this.analysis(pp + ".analysis", obj(got.analysis), obj(piece.analysis), groupId);
    });
  }

  eventTable(path: string, actual: unknown, expected: unknown, kind?: "serious" | "other", from = 1): void {
    if (expected === null) { this.check(path, actual, expected); return; }
    const a = obj(actual), e = obj(expected), groups = rows(e.groups);
    const events = [...rows(e.serious_events), ...rows(e.other_events)];
    const sourceCells = events.flatMap(event => arr(event.cells));
    const groupId = !this.canOmitId(groups, [{ cells: sourceCells, idIndex: arr(e.event_cell_columns).indexOf("group_id") }]);
    const layout = this.layout(path, a, e, "event_cell_columns", "event_cell_columns_not_posted", ["affected", "at_risk", "events"], sourceCells, groupId, groups);
    const keys = ["groups", "serious_events", "other_events", "event_cell_columns", "event_cell_columns_not_posted"];
    this.check(path + ".fields", omit(a, ...keys), omit(e, ...keys));
    this.groups(path + ".groups", a.groups, e.groups, groupId);
    for (const k of ["serious", "other"] as const) {
      const name = k + "_events", actualEvents = rows(a[name]), sourceEvents = rows(e[name]);
      if (!actualEvents.length) continue; // coverage checked by caller
      const expectedEvents = sourceEvents.slice(kind === k ? from - 1 : 0,
        (kind === k ? from - 1 : 0) + actualEvents.length);
      if (kind === undefined) this.check(path + "." + name + ".initial.length", actualEvents.length, sourceEvents.length);
      this.check(path + "." + name + ".length", actualEvents.length, expectedEvents.length);
      expectedEvents.forEach((event, i) => {
        const given = actualEvents[i] ?? {}, base = path + "." + name + "." + i;
        this.check(base + ".fields", omit(given, "cells"), omit(event, "cells"));
        this.cells(base + ".cells", given.cells, event.cells, layout);
      });
    }
  }

  flow(path: string, actual: unknown, expected: unknown): void {
    if (expected === null) { this.check(path, actual, expected); return; }
    const a = obj(actual), e = obj(expected), groups = rows(e.groups);
    const sourceCells = rows(e.periods).flatMap(period =>
      [...rows(period.milestones), ...rows(period.withdrawals)].flatMap(row => arr(row.cells)));
    const groupId = !this.canOmitId(groups, [{ cells: sourceCells, idIndex: arr(e.cell_columns).indexOf("group_id") }]);
    const layout = this.layout(path, a, e, "cell_columns", "cell_columns_not_posted", ["participants", "units", "comment"], sourceCells, groupId, groups);
    const keys = ["groups", "periods", "cell_columns", "cell_columns_not_posted", "zero_groups_note"];
    this.check(path + ".fields", omit(a, ...keys), omit(e, ...keys));
    this.groups(path + ".groups", a.groups, e.groups, groupId);
    const periods = rows(a.periods), sourcePeriods = rows(e.periods);
    this.check(path + ".periods.length", periods.length, sourcePeriods.length);
    sourcePeriods.forEach((period, i) => {
      const got = periods[i] ?? {}, base = path + ".periods." + i;
      this.check(base + ".fields", omit(got, "milestones", "withdrawals", "zero_groups_in_every_row"), omit(period, "milestones", "withdrawals"));
      // Establish the allowed omissions from the uncompressed projection, not
      // the wire compactor. A zero must be present on every source row and the
      // whole cell identical, including units and comments.
      const entries = [...rows(period.milestones), ...rows(period.withdrawals)];
      const wantedZero = groups.flatMap(group => {
        if (!entries.length) return [];
        const matches = entries.map(row => arr(row.cells).map(arr).filter(cell =>
          cell[layout.original.indexOf("group_title")] === group.title &&
          cell[layout.original.indexOf("group_id")] === group.id));
        const cell = matches[0]?.[0];
        if (!cell || !matches.every(m => m.length === 1 && isDeepStrictEqual(m[0], cell))) return [];
        const participants = cell[layout.original.indexOf("participants")], units = cell[layout.original.indexOf("units")];
        return ((participants === "0" || participants === 0) && (units === "0" || units === 0 || units === MISSING) &&
          cell[layout.original.indexOf("comment")] === MISSING) ? [cell] : [];
      });
      this.cells(base + ".zero_groups", got.zero_groups_in_every_row, wantedZero, layout);
      if (wantedZero.length) this.check(base + ".zero_groups_note", typeof a.zero_groups_note === "string", true);
      for (const key of ["milestones", "withdrawals"]) {
        const given = rows(got[key]), wanted = rows(period[key]);
        this.check(base + "." + key + ".length", given.length, wanted.length);
        wanted.forEach((row, j) => {
          const cellRow = given[j] ?? {}, pp = base + "." + key + "." + j;
          this.check(pp + ".fields", omit(cellRow, "cells"), omit(row, "cells"));
          this.cells(pp + ".cells", cellRow.cells, arr(row.cells).filter(cell => !wantedZero.some(z => isDeepStrictEqual(z, cell))), layout);
        });
      }
    });
  }
}
