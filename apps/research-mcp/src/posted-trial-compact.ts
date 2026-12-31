/** Lossless delivery compaction. The source projection remains the cell-by-cell audit input. */
type Row = Record<string, unknown>;
const MISSING = "not posted";
const object = (v: unknown): Row =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? v as Row : {};
const rows = (v: unknown): Row[] => Array.isArray(v) ? v.map(object) : [];
const list = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
const omit = (r: Row, ...keys: string[]): Row =>
  Object.fromEntries(Object.entries(r).filter(([key]) => !keys.includes(key)));
const cells = (r: Row): unknown[][] => list(r.cells).map(list);

function unambiguousGroups(groups: Row[], tables: Row[], analysisGroups: Row[] = []): boolean {
  const byTitle = new Map(groups.map(g => [g.title, g.id]));
  // Keep IDs on malformed/ambiguous cells too: the provider's orphan ID is evidence,
  // not a unique group-title mapping that the reader could recover.
  return groups.every(g => typeof g.title === "string" && g.title !== MISSING &&
      typeof g.id === "string" && g.id !== MISSING) &&
    byTitle.size === groups.length && new Set(groups.map(g => g.id)).size === groups.length &&
    tables.every(r => cells(r).every(c => byTitle.has(c[0]) && byTitle.get(c[0]) === c.at(-1))) &&
    analysisGroups.every(g => byTitle.has(g.title) && byTitle.get(g.title) === g.id);
}

function compactColumns(columns: unknown[], tables: Row[], optional: string[], keepIds: boolean) {
  const absent = optional.filter(name => {
    const index = columns.indexOf(name);
    return index >= 0 && tables.every(t => cells(t).every(c => c[index] === MISSING));
  });
  const indexes = columns.flatMap((name, i) =>
    absent.includes(String(name)) || (name === "group_id" && !keepIds) ? [] : [i]);
  return {
    columns: indexes.map(i => columns[i]),
    absent,
    row: (r: Row): Row => ({ ...r, cells: cells(r).map(c => indexes.map(i => c[i])) })
  };
}

function compactOutcome(outcome: Row): Row {
  const groups = rows(outcome.groups), classes = rows(outcome.classes);
  const denominators = rows(outcome.denominators);
  const allDenominators = [...denominators, ...classes.flatMap(c => rows(c.denominators))];
  const categories = classes.flatMap(c => rows(c.categories));
  const analyses = rows(outcome.analyses);
  const keepIds = !unambiguousGroups(groups, [...allDenominators, ...categories],
    analyses.flatMap(a => rows(a.groups)));
  const den = compactColumns(list(outcome.denominator_columns), allDenominators, ["value"], keepIds);
  const measure = compactColumns(list(outcome.measurement_columns), categories,
    ["value", "spread", "lower_limit", "upper_limit", "comment"], keepIds);
  return {
    ...outcome,
    groups: groups.map(g => keepIds ? g : omit(g, "id")),
    denominator_columns: den.columns,
    ...(den.absent.length ? { denominator_columns_not_posted: den.absent } : {}),
    measurement_columns: measure.columns,
    ...(measure.absent.length ? { measurement_columns_not_posted: measure.absent } : {}),
    denominators: denominators.map(den.row),
    classes: classes.map(c => ({
      ...c,
      denominators: rows(c.denominators).map(den.row),
      categories: rows(c.categories).map(category =>
        measure.row(category.title === MISSING ? omit(category, "title") : category))
    })),
    analyses: analyses.map(a => ({ ...a, groups: rows(a.groups).map(g => keepIds ? g : omit(g, "id")) }))
  };
}

const ZERO_GROUP_NOTE = "Within each period, zero_groups_in_every_row uses the same cell_columns. Each listed complete cell was explicitly posted, identically, in every milestone and withdrawal; it stands for that cell in every row of this period only. Missing cells are never zeros.";
const zero = (value: unknown): boolean => value === 0 || value === "0";
const sameCell = (a: unknown[], b: unknown[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

function compactFlow(flow: Row): Row {
  const groups = rows(flow.groups), periods = rows(flow.periods);
  const all = periods.flatMap(period => [...rows(period.milestones), ...rows(period.withdrawals)]);
  const keepIds = !unambiguousGroups(groups, all);
  const table = compactColumns(list(flow.cell_columns), all, ["participants", "units", "comment"], keepIds);
  const columns = table.columns;
  const title = columns.indexOf("group_title"), id = columns.indexOf("group_id");
  const participants = columns.indexOf("participants"), units = columns.indexOf("units"), comment = columns.indexOf("comment");
  const compactPeriods = periods.map(period => {
    const milestones = rows(period.milestones).map(table.row);
    const withdrawals = rows(period.withdrawals).map(table.row);
    const allRows = [...milestones, ...withdrawals].map(cells);
    const zeroCells: unknown[][] = [];
    if (participants >= 0 && allRows.length) {
      for (const group of groups) {
        const matches = allRows.map(row => row.filter(cell =>
          cell[title] === group.title && (id < 0 || cell[id] === group.id)));
        const first = matches[0]?.[0];
        // A missing value, duplicate, annotation, nonzero unit, or varying cell
        // must remain in the ordinary rows; there is no inferred zero.
        if (first && matches.every(row => row.length === 1 && sameCell(row[0]!, first)) &&
            zero(first[participants]) && (units < 0 || first[units] === MISSING || zero(first[units])) &&
            (comment < 0 || first[comment] === MISSING)) zeroCells.push(first);
      }
    }
    const withoutZeros = (row: Row): Row => ({
      ...row, cells: cells(row).filter(cell => !zeroCells.some(z => sameCell(cell, z)))
    });
    return {
      ...period,
      ...(zeroCells.length ? { zero_groups_in_every_row: zeroCells } : {}),
      milestones: milestones.map(withoutZeros),
      withdrawals: withdrawals.map(withoutZeros)
    };
  });
  return {
    ...flow,
    groups: groups.map(g => keepIds ? g : omit(g, "id")),
    cell_columns: table.columns,
    ...(table.absent.length ? { cell_columns_not_posted: table.absent } : {}),
    ...(compactPeriods.some(p => "zero_groups_in_every_row" in p) ? { zero_groups_note: ZERO_GROUP_NOTE } : {}),
    periods: compactPeriods
  };
}

function compactEvents(events: Row): Row {
  const groups = rows(events.groups), serious = rows(events.serious_events), other = rows(events.other_events);
  const all = [...serious, ...other];
  const keepIds = !unambiguousGroups(groups, all);
  const table = compactColumns(list(events.event_cell_columns), all, ["affected", "at_risk", "events"], keepIds);
  return {
    ...events,
    groups: groups.map(g => keepIds ? g : omit(g, "id")),
    event_cell_columns: table.columns,
    ...(table.absent.length ? { event_cell_columns_not_posted: table.absent } : {}),
    serious_events: serious.map(table.row),
    other_events: other.map(table.row)
  };
}

export function compactPostedTrialResults(posted: Row): Row {
  return {
    ...posted,
    outcomes: rows(posted.outcomes).map(compactOutcome),
    participant_flow: posted.participant_flow == null ? posted.participant_flow : compactFlow(object(posted.participant_flow)),
    adverse_events: posted.adverse_events == null ? posted.adverse_events : compactEvents(object(posted.adverse_events))
  };
}
