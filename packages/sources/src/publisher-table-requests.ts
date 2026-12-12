import { z } from "zod";
import { tableNumberShape, TABLE_FACT_LIMITS, type TableFactsTable } from "./publisher-table-facts.js";
import {
  decimalToNumber,
  decimalText,
  isWholeDecimal,
  numberTokens,
  readToken,
  type ExactDecimal
} from "./publisher-table-numbers.js";
import * as stats from "./publisher-table-statistics.js";
import { TABLE_LIMITS, TableWork, TableWorkLimit } from "./publisher-table-work.js";

const cellId = z.number().int().nonnegative();
const decimalLiteral = /^([+-]?)(?=\d|\.\d)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/u;
const operand = z.object({
  cell: cellId,
  value: z.union([z.number(), z.string().max(TABLE_LIMITS.cellTextCharacters).regex(decimalLiteral)]),
  token: z.number().int().min(0).max(99).optional()
}).strict();
const tableId = z.string().min(1).max(64);
const group = z.object({ events: operand, total: operand, score: operand.optional() }).strict();
const groupKind = z.enum([
  "one_group_proportion",
  "risk_difference",
  "risk_ratio",
  "odds_ratio",
  "ordered_score_statistic",
  "direction_changes",
  "difference_of_risk_differences",
  "ratio_of_risk_ratios",
  "ratio_of_odds_ratios"
]);
const request = z.union([
  z.object({ kind: groupKind, table_id: tableId, groups: z.array(group).min(1).max(4) }).strict(),
  z
    .object({
      kind: z.enum(["group_size_sum", "partition_sum"]),
      table_id: tableId,
      parts: z.array(operand).min(2).max(11),
      total: operand
    })
    .strict()
]);
export const TABLE_FIGURE_GUIDANCE =
  "In later_inputs.table_figures, add the cell's place (from 0) to its row's first ID in row_first_cells. " +
  "Give {cell, value} with the number you read. " +
  "Before you use a figure, check each quoted cell's row label, column label and text in the result against what you meant.";

export const tableFigureRequestsSchema = z
  .array(request)
  .min(1)
  .max(4)
  .optional()
  .describe(
    "Ask for 1–4 figures, up to 12 cells each and 64 characters per table_id. " +
      "Use a number or decimal string (up to 2,000 characters) for value. Add token to pick a number in a cell (from 0). " +
      "Give events and total in group order, plus score for ordered figures. For sums, give parts and total. " +
      TABLE_FIGURE_GUIDANCE
  );
type IndexedTable = Pick<TableFactsTable, "table_id" | "label" | "decimal_mark" | "cells">;
type Request = z.output<typeof request>;
type Operand = z.output<typeof operand>;

export const TABLE_FIGURE_BASIS = "AskRigor did the arithmetic on cells the AI chose.";
const cellEvidence = z
  .object({
    cell: cellId,
    row: z.number(),
    column: z.number(),
    row_label: z.string(),
    column_label: z.string(),
    text: z.string(),
    role: z.string(),
    token: z.number().optional(),
    number: z.number()
  })
  .strict();
const value = z.union([
  z.number(),
  z.object({ kind: z.literal("infinite"), sign: z.union([z.literal(-1), z.literal(1)]) })
]);
const intervalSchema = z.object({ lower: value, upper: value, level: z.literal(0.95) });
const computedSchema = z.object({
  method: z.string(),
  value,
  interval: intervalSchema.optional(),
  boundary_interval: intervalSchema.optional(),
  p_value: z.number().optional(),
  difference_from_total: z.number().optional()
});
const resultSchema = z.union([
  computedSchema
    .extend({ kind: z.string(), table_id: tableId, table_label: z.string().optional(), cells: z.array(cellEvidence) })
    .strict(),
  z.object({ kind: z.string(), table_id: tableId, note: z.string() }).strict()
]);
export const tableFiguresOutputSchema = z
  .object({ basis: z.literal(TABLE_FIGURE_BASIS).optional(), results: z.array(resultSchema) })
  .strict();

class Refused extends Error {
  constructor(note: string, readonly shortNote?: () => string) {
    super(note);
  }
}
function refuse(note: string): never {
  throw new Refused(note);
}
type Value = z.infer<typeof value>;
function scalar(n: stats.TypedValue): Value {
  if (typeof n === "number" && Number.isFinite(n)) return Number(n.toPrecision(12));
  if (typeof n === "object" && n.kind === "infinite") return n;
  return refuse("The declared values give an undefined figure.");
}
function interval(i: { lower: stats.TypedValue; upper: stats.TypedValue }) {
  return { lower: scalar(i.lower), upper: scalar(i.upper), level: 0.95 as const };
}

// Use the signed significant digits and their power of ten. Even a very large exponent needs no zero padding.
function decimalKey(text: string): string {
  const [, sign, whole, fraction = "", exponent = "0"] = decimalLiteral.exec(text)!;
  // Zeros are trimmed by counting, not by pattern: a pattern for trailing zeros retries from every zero in a long run.
  const all = whole + fraction;
  let start = 0;
  while (start < all.length && all[start] === "0") start += 1;
  const digits = all.slice(start);
  if (!digits) return "0";
  let end = digits.length;
  while (digits[end - 1] === "0") end -= 1;
  const significant = digits.slice(0, end);
  const power = BigInt(exponent) + BigInt(digits.length - significant.length - fraction.length);
  return `${sign === "-" ? "-" : ""}${significant}e${power}`;
}

function readOperand(
  table: IndexedTable,
  ref: Operand,
  role: string,
  score: boolean,
  evidence: z.infer<typeof cellEvidence>[],
  work: TableWork
): ExactDecimal {
  const { cell: id, token: selected } = ref;
  const cell = table.cells[id];
  if (!cell || cell.index !== id) return refuse(`Cell ${id} for ${role} is missing from this table.`);
  const text = cell.number_text ?? cell.text;
  const tokens = numberTokens(text, work);
  const token = tokens[selected ?? 0];
  const bad = () => refuse(`Cell ${id} for ${role} does not give the required number.`);
  if (!token || cell.unreadable_number || !table.decimal_mark) return bad();
  if (selected === undefined && (tokens.length !== 1 || text.trim() !== token.raw)) return bad();
  if (selected !== undefined && text.trim() !== token.raw) {
    // The role and component come from the caller. A limit, range, unit or footnote is never silently stripped.
    const shape = tableNumberShape(text, tokens, work);
    const compound = ["#/#", "#(#%)", "#(#)", "#/#(#%)"].includes(shape);
    const size =
      /(?:^|[^\p{L}\p{N}])[Nn]\s*[=＝]\s*$/u.test(text.slice(0, token.startUnit)) &&
      /^(?:\s|[)）\],;]|$)/u.test(text.slice(token.endUnit));
    if (!compound && !size) return bad();
    // A printed percent cannot be used as an event count or a denominator.
    if (!score && compound && shape.includes("%") && selected === tokens.length - 1) return bad();
  }
  const read = readToken(token, table.decimal_mark, work);
  if (!("value" in read)) return bad();
  const exact = read.value;
  const labels = (ids: number[]) =>
    ids
      .map((i) => table.cells[i]?.text ?? "")
      .filter(Boolean)
      .join(" / ");
  const rows = new Set(cell.row_headers);
  if (cell.row_label !== undefined) rows.add(cell.row_label);
  const rowLabel = labels([...rows]);
  const columnLabel = labels(cell.column_headers ?? []);
  const found = decimalText(exact);
  if (decimalKey(String(ref.value)) !== decimalKey(found)) {
    const note = (quote: (s: string) => string) =>
      `Cell ${id} has row label ${quote(rowLabel)}, column label ${quote(columnLabel)} and text ${quote(cell.text)}. AskRigor found ${found} there.`;
    const preview = (s: string) => JSON.stringify(s.replace(/^(.{64}).+$/su, "$1…"));
    throw new Refused(note(JSON.stringify), () => note(preview));
  }
  if (
    (!score && !isWholeDecimal(exact)) ||
    exact.scale > 15 ||
    exact.digits.toString().length > 15 ||
    Math.abs(decimalToNumber(exact)) > TABLE_FACT_LIMITS.magnitude
  )
    return bad();
  evidence.push({
    cell: id,
    row: cell.row,
    column: cell.column,
    row_label: rowLabel,
    column_label: columnLabel,
    text: cell.text,
    role,
    ...(selected === undefined ? {} : { token: selected }),
    number: decimalToNumber(exact)
  });
  return exact;
}

type Group = { events: number; total: number; score?: ExactDecimal };
function orderedFigure(kind: "direction_changes" | "ordered_score_statistic", groups: Group[], work: TableWork) {
  const scores = groups.map((g) => g.score!);
  const scale = Math.max(...scores.map((s) => s.scale));
  const integers = scores.map((s) => (s.negative ? -1n : 1n) * s.digits * 10n ** BigInt(scale - s.scale));
  if (integers.some((s, i) => i > 0 && s <= integers[i - 1]!))
    return refuse("Give the groups in strictly increasing score order.");
  const counts = groups.map((g) => g.events);
  const sizes = groups.map((g) => g.total);
  if (kind === "direction_changes")
    return { value: stats.directionChanges(counts, sizes, work).changes, method: "integer_cross_multiplication" };
  if (stats.trendExpectedCountsAtLeastFive(counts, sizes, work)) {
    const test = stats.cochranArmitage(counts, sizes, scores.map(decimalToNumber), work);
    if ("z" in test) return { method: "cochran_armitage_1954_1955", value: scalar(test.z), p_value: test.p };
  } else {
    const test = stats.exactConditionalTrend(counts, sizes, integers, undefined, work);
    if ("p" in test) return { method: "exact_conditional_cochran_armitage", value: test.p, p_value: test.p };
    if ("limit" in test) throw new TableWorkLimit();
  }
  return refuse("The declared values give an undefined trend.");
}

function computeGroups(
  kind: z.infer<typeof groupKind>,
  groups: Group[],
  work: TableWork
): z.infer<typeof computedSchema> {
  const [first, second, third, fourth] = groups;
  const { events: a, total: n } = first!;
  if (kind === "one_group_proportion") {
    const wilson = stats.wilsonInterval(a, n, work);
    const boundary = stats.clopperPearsonBoundaryInterval(a, n, work);
    return {
      value: scalar(wilson.rate),
      method: "wilson_1927",
      interval: interval(wilson),
      ...(boundary ? { boundary_interval: interval(boundary) } : {})
    };
  }
  if (kind === "direction_changes" || kind === "ordered_score_statistic") return orderedFigure(kind, groups, work);
  const { events: b, total: m } = second!;
  if (kind === "risk_difference" || kind === "difference_of_risk_differences") {
    const rd = stats.newcombeDifference(a, n, b, m, work);
    if (kind === "risk_difference")
      return { value: scalar(rd.difference), interval: interval(rd), method: "newcombe_1998_method_10" };
    const other = stats.newcombeDifference(third!.events, third!.total, fourth!.events, fourth!.total, work);
    const result = stats.moverDifference(
      { ...rd, estimate: rd.difference },
      { ...other, estimate: other.difference },
      work
    );
    return { value: scalar(result.difference), interval: interval(result), method: "mover_zou_donner_2008" };
  }
  const risk = kind === "risk_ratio" || kind === "ratio_of_risk_ratios";
  const estimate = risk ? stats.katzRiskRatio : stats.woolfOddsRatio;
  const dense = groups.every((g) => stats.allCellsAtLeastTen(work, g.events, g.total - g.events));
  if (groups.length === 4) {
    if (!dense) return refuse("The ratio comparison requires at least ten in each event and non-event cell.");
    const firstRatio = estimate(a, n, b, m, work);
    const secondRatio = estimate(third!.events, third!.total, fourth!.events, fourth!.total, work);
    const result = stats.logScaleDifference(firstRatio, secondRatio, work);
    return {
      value: scalar(result.ratio),
      method: "altman_bland_2003",
      interval: interval({ lower: result.ratioLower, upper: result.ratioUpper }),
      p_value: result.p
    };
  }
  if ((!a && !b) || a === n || b === m) return refuse("The ratio interval is unavailable for these boundary counts.");
  if (dense) {
    const result = estimate(a, n, b, m, work);
    return { value: scalar(result.ratio), method: risk ? "katz_1978" : "woolf_1955", interval: interval(result) };
  }
  const bounds = risk
    ? stats.koopmanRiskRatioInterval(a, n, b, m, work)
    : stats.exactConditionalOddsRatioInterval(a, n, b, m, work);
  if ("limit" in bounds) throw new TableWorkLimit();
  return {
    value: b === 0 ? { kind: "infinite", sign: 1 } : scalar(risk ? a / n / (b / m) : (a * (m - b)) / (b * (n - a))),
    method: risk ? "koopman_1984" : "exact_conditional_cornfield_1956",
    interval: interval(bounds)
  };
}

function compute(table: IndexedTable, req: Request) {
  const cells: z.infer<typeof cellEvidence>[] = [];
  const work = new TableWork();
  const get = (ref: Operand, role: string, score = false) => readOperand(table, ref, role, score, cells, work);
  const count = (ref: Operand, role: string) => Number(get(ref, role).digits);
  let result: z.infer<typeof computedSchema>;
  if ("parts" in req) {
    const sum = req.parts.reduce<number>((n, p, i) => n + count(p, `part_${i + 1}`), 0);
    const total = count(req.total, "total");
    if (!total) return refuse("The declared total is zero.");
    result = { value: sum, method: "exact_sum", difference_from_total: sum - total };
  } else {
    const ordered = req.kind === "ordered_score_statistic" || req.kind === "direction_changes";
    const pairs =
      req.kind === "difference_of_risk_differences" ||
      req.kind === "ratio_of_risk_ratios" ||
      req.kind === "ratio_of_odds_ratios";
    const required = pairs ? 4 : req.kind === "one_group_proportion" ? 1 : 2;
    if (ordered ? req.groups.length < 3 : req.groups.length !== required)
      return refuse("The number of declared groups does not fit this figure.");
    const groups = req.groups.map((g, i) => {
      const prefix = `group_${i + 1}_`;
      const events = count(g.events, prefix + "events");
      const total = count(g.total, prefix + "total");
      if (!total) return refuse(`Group ${i + 1} has a zero total.`);
      if (events > total) return refuse(`Group ${i + 1} events exceed its total.`);
      if (ordered !== (g.score !== undefined))
        return refuse("Declare a score for each group only for an ordered figure.");
      return { events, total, ...(g.score === undefined ? {} : { score: get(g.score, prefix + "score", true) }) };
    });
    result = computeGroups(req.kind, groups, work);
  }
  return {
    ...result,
    kind: req.kind,
    table_id: req.table_id,
    ...(table.label ? { table_label: table.label } : {}),
    cells
  };
}

export function requestTableFigures(
  document: { tables: readonly IndexedTable[] } | undefined,
  requests: readonly Request[],
  byteBudget = 34_000
) {
  const shortNotes = new Map<number, () => string>();
  const results = requests.map((req, index) => {
    try {
      const table = document?.tables.find((t) => t.table_id === req.table_id);
      if (!table || !table.cells.length || !table.decimal_mark)
        return refuse("This table has no indexed cells in this document.");
      return compute(table, req);
    } catch (error) {
      if (!(error instanceof Refused) && !(error instanceof TableWorkLimit)) throw error;
      if (error instanceof Refused && error.shortNote) shortNotes.set(index, error.shortNote);
      return {
        kind: req.kind,
        table_id: req.table_id,
        note: error instanceof Refused ? error.message : "The calculation exceeded its work limit."
      };
    }
  });
  // Preserve the smaller requests when all quotations together exceed the available source-page space.
  const bytes = (x: unknown) => Buffer.byteLength(JSON.stringify(x));
  let length = bytes({ table_figures: { basis: TABLE_FIGURE_BASIS, results } }) + 1;
  if (length > byteBudget) {
    const sizes = results.map((r, i) => ({ i, bytes: bytes(r) })).sort((a, b) => b.bytes - a.bytes);
    // Shorten mismatch quotations before dropping another request's figure.
    for (const entry of sizes) {
      const result = results[entry.i]!;
      const preview = shortNotes.get(entry.i);
      if (!preview) continue;
      const shortened = { ...result, note: preview() };
      const saving = entry.bytes - bytes(shortened);
      if (saving <= 0) continue;
      results[entry.i] = shortened;
      length -= saving;
      if (length <= byteBudget) break;
    }
    for (const entry of sizes) {
      if (length <= byteBudget) break;
      const result = results[entry.i]!;
      if (!("value" in result)) continue;
      const note = {
        kind: result.kind,
        table_id: result.table_id,
        note: "The quoted cells exceed the space available on this page."
      };
      results[entry.i] = note;
      length -= entry.bytes - bytes(note);
    }
  }
  return {
    ...(results.some((r) => "value" in r) ? { basis: TABLE_FIGURE_BASIS as typeof TABLE_FIGURE_BASIS } : {}),
    results
  };
}
