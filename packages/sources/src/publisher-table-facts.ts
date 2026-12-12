import { TableWork, TableWorkLimit } from "./publisher-table-work.js";
import {
  scanHtmlTables, scanJatsTables, jatsArticleTree,
  type FoundTable, type HtmlTableBinding, type TableCell, type TableDiscovery, type TableNote, type TableSourceClass,
} from "./publisher-table-index.js";
import {
  decideDecimalMark, decimalText, decimalToNumber, isWholeDecimal, numberTokens, PERCENT_SIGNS, readToken,
  type DecimalMarkDecision, type ExactDecimal, type NumberToken,
} from "./publisher-table-numbers.js";
import {
  allCellsAtLeastTen, clopperPearsonBoundaryInterval, cochranArmitage, directionChanges, exactConditionalOddsRatioInterval,
  exactConditionalTrend, katzRiskRatio, koopmanRiskRatioInterval, logScaleDifference, moverDifference, newcombeDifference,
  POSITIVE_INFINITY, trendExpectedCountsAtLeastFive, UNDEFINED_VALUE, wilsonInterval, woolfOddsRatio, type TypedValue,
} from "./publisher-table-statistics.js";

/**
 * Facts computed from a paper's own tables (W48 table facts, points 3 and 4). A fact is a number with its inputs, never a
 * verdict word. Roles come only from a closed list of symbols, the same in every language: a cell x/n; a cell x (p%), or
 * x (p) under a header holding a percent sign; a header holding N = k or n = k; two sibling columns headed exactly n and
 * N. Groups, order and subgroups come only from structure. Every fact lists the assumptions it needs; in this build
 * markup establishes none of them, so each is "not_established". Captions and cells stay quotations of the paper.
 */

export const TABLE_FACTS_VERSION = "table_facts/1";

export const TABLE_FACT_REASONS = [
  "ambiguous_numeric_token", "ambiguous_cell_association", "article_table_binding_unestablished",
  "statistical_role_unestablished", "denominator_unavailable", "conflicting_denominators", "units_incompatible",
  "partition_unestablished", "ordered_axis_unestablished", "comparison_unestablished", "group_limit",
  "dependent_observations", "invalid_count", "boundary_counts", "sparse_cells", "undefined_ratio",
  "unsupported_table_structure", "markup_unavailable", "computation_limit", "output_budget",
] as const;
export type TableFactReason = (typeof TABLE_FACT_REASONS)[number];

export const TABLE_STATUSES = ["facts_computed", "no_fact_allowed", "refused", "unavailable", "limit_reached", "failed"] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

export const TABLE_FACT_ASSUMPTIONS = [
  "independent_groups", "one_count_per_person", "binary_outcome", "same_follow_up", "disjoint_subgroups",
  "ordered_levels_of_one_exposure", "separate_categories_of_one_variable",
] as const;
export type TableFactAssumption = (typeof TABLE_FACT_ASSUMPTIONS)[number];
export type AssumptionState = "established" | "not_established" | "contradicted";

export const TABLE_FACT_METRICS = [
  "percentage_check", "group_size_sum", "partition_sum", "one_group_proportion", "risk_difference", "risk_ratio",
  "odds_ratio", "ordered_score_statistic", "direction_changes", "difference_of_risk_differences", "ratio_of_risk_ratios",
  "ratio_of_odds_ratios",
] as const;
export type TableFactMetric = (typeof TABLE_FACT_METRICS)[number];

export const TABLE_FACT_METHODS = [
  "exact_fraction", "wilson_1927", "clopper_pearson_1934", "newcombe_1998_method_10", "katz_1978", "koopman_1984",
  "woolf_1955", "exact_conditional_cornfield_1956", "cochran_armitage_1954_1955", "exact_conditional_cochran_armitage",
  "integer_cross_multiplication", "mover_zou_donner_2008", "altman_bland_2003",
] as const;
export type TableFactMethod = (typeof TABLE_FACT_METHODS)[number];

/**
 * Limits on the facts of one table and one document (docs/table-facts.md). A count or group size above `magnitude` is
 * refused with computation_limit, so every product of two of them stays an exact integer in the arithmetic below.
 */
export const TABLE_FACT_LIMITS = Object.freeze({ factsPerTable: 2_000, factsPerDocument: 20_000, refusalCells: 40,
  magnitude: 1_000_000_000 });
const MAGNITUDE = BigInt(TABLE_FACT_LIMITS.magnitude);
/** An exact trend p is written as a fraction only while its denominator has at most this many digits. */
const EXACT_FRACTION_DIGITS = 64;
/**
 * Limits on a number read from an ordered group's header as its score: at most 15 significant digits, at most 15
 * decimals, and an absolute value of at most the magnitude limit. Past one, the table's ordered-group facts are refused
 * with computation_limit (magnitude_limit); its other facts stay.
 */
export const SCORE_LIMITS = Object.freeze({ significantDigits: 15, decimals: 15, magnitude: TABLE_FACT_LIMITS.magnitude });

function scoreWithinLimits(score: ExactDecimal): boolean {
  return score.digits.toString().length <= SCORE_LIMITS.significantDigits && score.scale <= SCORE_LIMITS.decimals &&
    score.digits <= BigInt(SCORE_LIMITS.magnitude) * 10n ** BigInt(score.scale);
}

export interface TableFactInput { row: number; column: number; text: string; role: string }
export interface TableFact {
  fact_id: string;
  table_id: string;
  metric: TableFactMetric;
  method: TableFactMethod;
  inputs: TableFactInput[];
  operands: Record<string, number | string | number[] | string[]>;
  value: TypedValue;
  exact?: string;
  interval?: { lower: TypedValue; upper: TypedValue; level: 0.95 };
  p_value?: TypedValue;
  percentage_mismatch_checks?: string[];
  details?: Record<string, number | string | boolean | number[] | string[] | TypedValue>;
  assumptions: Partial<Record<TableFactAssumption, AssumptionState>>;
}
type EffectInputs = Pick<TableFact, "inputs" | "percentage_mismatch_checks">;

export interface TableRefusal {
  table_id: string;
  reason: TableFactReason;
  metric?: TableFactMetric;
  cell_form?: string;
  detail?: string;
  cells?: Array<{ row: number; column: number }>;
  more_cells?: number;
}
export interface TableFactsCell {
  index: number;
  row: number;
  column: number;
  row_span?: number;
  column_span?: number;
  text: string;
  header?: true;
  headed_by?: number[];
  row_label?: number;
  footnotes?: string[];
}
export interface TableFactsTable {
  table_id: string;
  order: number;
  locator: string;
  publisher_id?: string;
  label?: string;
  caption?: string;
  section_path: string[];
  notes: TableNote[];
  nested_in?: string;
  status: TableStatus;
  reason?: TableFactReason;
  detail?: string;
  decimal_mark?: string;
  rows: number;
  columns: number;
  cells: TableFactsCell[];
  /** The source block that holds this table's text, when the text index has one. */
  anchor_block_id?: string;
  block_text?: string;
  facts: TableFact[];
  refusals: TableRefusal[];
}
export interface TableFactsDocument {
  version: typeof TABLE_FACTS_VERSION;
  status: "complete" | "incomplete" | "failed" | "unavailable";
  reason?: TableFactReason;
  failure?: "processing_error";
  content_sha256: string;
  url: string;
  source_class: TableSourceClass;
  format: string;
  tables_found: number;
  tables_beyond_limit: number;
  statuses: Record<TableStatus, number>;
  facts_total: number;
  refusals_total: number;
  tables: TableFactsTable[];
}

export interface TableFactsSource {
  content_sha256: string;
  url: string;
  source_class: TableSourceClass;
  format: string;
}

/** The facts of a JATS article's tables. Throws on unparseable markup; the caller turns that into a failed document. */
export function buildJatsTableFacts(xml: string, source: TableFactsSource, work = new TableWork(),
  blocks?: AnchorBlocks): TableFactsDocument {
  return factsOf(() => scanJatsTables(jatsArticleTree(xml, work), source.content_sha256, work), source, work, blocks);
}

/**
 * The facts of an admitted HTML page's tables, each bound to the admitted article by markup or refused
 * (article_table_binding_unestablished). Throws on a failure; the caller turns that into a failed document.
 */
export function buildHtmlTableFacts(html: string, source: TableFactsSource, binding: HtmlTableBinding,
  work = new TableWork(), blocks?: AnchorBlocks): TableFactsDocument {
  return factsOf(() => scanHtmlTables(html, source.content_sha256, binding, work), source, work, blocks);
}

function factsOf(discover: () => TableDiscovery<Iterable<FoundTable>>, source: TableFactsSource, work: TableWork,
  blocks?: AnchorBlocks): TableFactsDocument {
  const anchor = blocks === undefined ? undefined : tableAnchorLookup(blocks, work);
  let factsInDocument = 0;
  const tables: TableFactsTable[] = [];
  try {
    const discovery = discover();
    for (const table of discovery.tables) {
      const entry = computeTable(table, TABLE_FACT_LIMITS.factsPerDocument - factsInDocument, work);
      tables.push(anchor === undefined ? entry : anchor.attach(entry));
      factsInDocument += entry.facts.length;
    }
    const document = assembleDocument(source, tables, discovery.tables_beyond_limit);
    return anchor?.exhausted ? { ...document, status: "incomplete", reason: "computation_limit" } : document;
  } catch (error) {
    // A preflight/discovery stop cannot establish how many tables the markup holds.
    if (!(error instanceof TableWorkLimit)) throw error;
    return { ...assembleDocument(source, tables, 0), status: "incomplete", reason: "computation_limit" };
  }
}

/** A document with no table facts: a failure, or a copy with no markup to read. */
export function unavailableTableFacts(source: TableFactsSource, kind: "failed" | "unavailable"): TableFactsDocument {
  return {
    version: TABLE_FACTS_VERSION, status: kind,
    ...(kind === "failed" ? { failure: "processing_error" as const } : { reason: "markup_unavailable" as const }),
    content_sha256: source.content_sha256, url: source.url, source_class: source.source_class, format: source.format,
    tables_found: 0, tables_beyond_limit: 0, statuses: emptyStatuses(), facts_total: 0, refusals_total: 0, tables: [],
  };
}

type AnchorBlocks = ReadonlyArray<{ block_id: string; kind: string; text: string }>;

/**
 * Each table's source block, at or after the previous table's: the table block whose text is the table's (JATS: the
 * flattened table-wrap); otherwise the one block that holds the table's text exactly (HTML: its caption). A table with no
 * such block, or with its text in more than one block, has no anchor: its facts follow the last source page.
 */
function tableAnchorLookup(blocks: AnchorBlocks, work: TableWork) {
  let from = 0;
  let exhausted = false;
  const locate = (text: string): number | undefined => {
    // Prefer the first matching table block, even if a paragraph also quotes the same text.
    for (let i = from; i < blocks.length; i += 1) {
      work.step();
      const block = blocks[i]!;
      if (block.kind !== "table" || block.text.length !== text.length) continue;
      work.step(text.length);
      if (block.text === text) return i;
    }
    // KMP finds exact substrings across scripts with at most linear scanning per block. Debit each character and
    // each fallback, even when the block and caption have long repeated prefixes.
    work.step(text.length);
    const prefix = new Int32Array(text.length);
    const advance = (matched: number, character: number) => {
      while (matched && text.charCodeAt(matched) !== character) {
        work.step();
        matched = prefix[matched - 1]!;
      }
      return text.charCodeAt(matched) === character ? matched + 1 : 0;
    };
    for (let i = 1; i < text.length; i += 1) {
      work.step();
      prefix[i] = advance(prefix[i - 1]!, text.charCodeAt(i));
    }
    let holding: number | undefined;
    for (let i = from; i < blocks.length; i += 1) {
      work.step();
      const block = blocks[i]!;
      if (block.text.length < text.length) continue;
      let matched = 0;
      for (let j = 0; j < block.text.length; j += 1) {
        work.step();
        matched = advance(matched, block.text.charCodeAt(j));
        if (matched !== text.length) continue;
        if (holding !== undefined) return undefined;
        holding = i;
        break;
      }
    }
    return holding;
  };
  const attach = (table: TableFactsTable): TableFactsTable => {
    const { block_text: text, ...rest } = table;
    if (!text) return rest;
    if (!exhausted) {
      try {
        const found = locate(text);
        if (found === undefined) return rest;
        from = found;
        return { ...rest, anchor_block_id: blocks[found]!.block_id };
      } catch (error) {
        if (!(error instanceof TableWorkLimit)) throw error;
        exhausted = true;
      }
    }
    if (rest.status === "limit_reached" || rest.status === "failed") return rest;
    return { ...rest, status: "limit_reached", reason: "computation_limit", detail: "document_work",
      refusals: [...rest.refusals, { table_id: rest.table_id, reason: "computation_limit", detail: "document_work" }] };
  };
  return { attach, get exhausted() { return exhausted; } };
}

/** Bind tables built without an accompanying source index, using the same lookup as acquisition. */
export function attachTableAnchors(document: TableFactsDocument, blocks: AnchorBlocks, work: TableWork): TableFactsDocument {
  const anchor = tableAnchorLookup(blocks, work);
  const tables = document.tables.map(anchor.attach);
  return anchor.exhausted
    ? { ...assembleDocument(document, tables, document.tables_beyond_limit), status: "incomplete", reason: "computation_limit" }
    : { ...document, tables };
}

function emptyStatuses(): Record<TableStatus, number> {
  return Object.fromEntries(TABLE_STATUSES.map((status) => [status, 0])) as Record<TableStatus, number>;
}

function assembleDocument(source: TableFactsSource, tables: TableFactsTable[], beyond: number): TableFactsDocument {
  const statuses = emptyStatuses();
  for (const table of tables) statuses[table.status] += 1;
  // Tables past the per-document table limit are not listed one by one; they count as limit_reached so the counts by
  // status still add up to the number found.
  statuses.limit_reached += beyond;
  const partialTable = tables.some((table) => table.detail === "article_binding_limit" ||
    table.refusals.some((refusal) => refusal.reason === "computation_limit"));
  return {
    version: TABLE_FACTS_VERSION,
    // A table limit, a document limit or a table that failed is said as such, never shown as full coverage (2.3).
    status: statuses.limit_reached > 0 || statuses.failed > 0 || partialTable ? "incomplete" : "complete",
    content_sha256: source.content_sha256, url: source.url, source_class: source.source_class, format: source.format,
    tables_found: tables.length + beyond, tables_beyond_limit: beyond, statuses,
    facts_total: tables.reduce((sum, table) => sum + table.facts.length, 0),
    refusals_total: tables.reduce((sum, table) => sum + table.refusals.length, 0),
    tables,
  };
}

function outputCells(cells: readonly TableCell[], work: TableWork): TableFactsCell[] {
  return cells.map(work.visit((cell) => {
    work.step(cell.column_headers.length + cell.row_headers.length);
    const headedBy = [...cell.column_headers, ...cell.row_headers];
    return {
      index: cell.index, row: cell.row, column: cell.column,
      ...(cell.row_span > 1 ? { row_span: cell.row_span } : {}),
      ...(cell.column_span > 1 ? { column_span: cell.column_span } : {}),
      text: cell.text,
      ...(cell.header ? { header: true as const } : {}),
      ...(headedBy.length > 0 ? { headed_by: headedBy } : {}),
      ...(cell.row_label === undefined ? {} : { row_label: cell.row_label }),
      ...(cell.footnotes.length > 0 ? { footnotes: cell.footnotes } : {}),
    };
  }));
}

function computeTable(table: FoundTable, factBudget: number, work: TableWork): TableFactsTable {
  const base: TableFactsTable = {
    table_id: table.table_id, order: table.order, locator: table.locator,
    ...(table.publisher_id === undefined ? {} : { publisher_id: table.publisher_id }),
    ...(table.label === undefined ? {} : { label: table.label }),
    ...(table.caption === undefined ? {} : { caption: table.caption }),
    section_path: table.section_path, notes: table.notes,
    ...(table.nested_in === undefined ? {} : { nested_in: table.nested_in }),
    status: "no_fact_allowed", rows: table.rows, columns: table.columns, cells: [],
    ...(table.block_text === undefined ? {} : { block_text: table.block_text }),
    facts: [], refusals: [],
  };
  if (table.status.kind !== "parsed") {
    const status: TableStatus = table.status.kind === "refused" ? "refused"
      : table.status.kind === "unavailable" ? "unavailable" : "limit_reached";
    return { ...base, status, reason: table.status.reason, detail: table.status.detail,
      refusals: [{ table_id: table.table_id, reason: table.status.reason, detail: table.status.detail }] };
  }
  let computed: TableComputation | undefined;
  let detail: string | undefined;
  try {
    base.cells = outputCells(table.cells, work);
    const limit = Math.min(TABLE_FACT_LIMITS.factsPerTable, Math.max(0, factBudget));
    const factLimit = limit < TABLE_FACT_LIMITS.factsPerTable ? "facts_per_document" : "facts_per_table";
    if (limit === 0) throw new FactLimitReached(factLimit);
    computed = new TableComputation(table, limit, factLimit, work);
    computed.run();
  } catch (error) {
    if (error instanceof FactLimitReached || error instanceof TableWorkLimit) detail = error.detail;
    else return { ...base, status: "failed", detail: "processing_error" };
  }
  const facts = computed?.facts ?? [];
  const refusals = computed?.refusalList() ?? [];
  if (detail !== undefined) refusals.push({ table_id: table.table_id, reason: "computation_limit", detail });
  return {
    ...base, facts, refusals,
    status: detail !== undefined ? "limit_reached" : facts.length > 0 ? "facts_computed" : "no_fact_allowed",
    ...(detail !== undefined ? { reason: "computation_limit" as const, detail } : {}),
    ...(computed ? { decimal_mark: computed.decimalMarkText() } : {}),
  };
}

type CellForm =
  | "blank" | "dash" | "text" | "fraction" | "count_percent" | "count_paren" | "plain_number" | "percentage_only"
  | "per_mille" | "fractional_count" | "negative_number" | "inequality" | "range" | "plus_minus" | "censored" | "other_numeric"
  | "ambiguous_token" | "unlinked_superscript";

interface CellReading {
  form: CellForm;
  values: ExactDecimal[];
  tokens: NumberToken[];
}

interface CountCell {
  cell: TableCell;
  events: number;
  size: number;
  /** Where the size came from, and the cells to cite for it. */
  sizeInputs: TableFactInput[];
  printed?: ExactDecimal;
  percentageMismatchCheck?: string;
  group: string;
  groupHeader: TableCell | undefined;
  line: string;
  /** Position of the group along the line: column (groups as columns) or row (groups as rows). */
  position: number;
}

const DASHES = new Set(["-", "‐", "‑", "‒", "–", "—", "―", "−"]);
const ASSUMED = (...names: TableFactAssumption[]) =>
  Object.fromEntries(names.map((name) => [name, "not_established" as const])) as Partial<Record<TableFactAssumption, AssumptionState>>;
const GROUP_ASSUMPTIONS = ["independent_groups", "one_count_per_person", "binary_outcome", "same_follow_up"] as const;

function normalizeText(text: string): string {
  return text.normalize("NFC").replace(/\s+/gu, " ").trim();
}

/** A text with each token replaced by "#", spaces removed, and parentheses and percent signs in one form. */
function shapeOf(text: string, tokens: readonly NumberToken[], work: TableWork): string {
  work.step(text.length);
  let shape = "";
  let at = 0;
  for (const token of work.items(tokens)) {
    shape += text.slice(at, token.startUnit) + "#";
    at = token.endUnit;
  }
  shape += text.slice(at);
  return Array.from(shape.replace(/\s+/gu, "")).map((character) =>
    character === "（" ? "(" : character === "）" ? ")" : PERCENT_SIGNS.has(character) ? "%" : character).join("");
}

/** Whether the span from startA (spanA long) holds the span from startB (spanB long). */
function contains(startA: number, spanA: number, startB: number, spanB: number): boolean {
  return startA <= startB && startB + spanB <= startA + spanA;
}

function round(value: number): number {
  return Number.isFinite(value) ? Number(value.toPrecision(12)) : value;
}

function typed(value: number): TypedValue {
  if (Number.isNaN(value)) return UNDEFINED_VALUE;
  if (value === Infinity) return POSITIVE_INFINITY;
  if (value === -Infinity) return { kind: "infinite", sign: -1 };
  return round(value);
}

function appendToGroup<K, V>(groups: Map<K, V[]>, key: K, value: V): void {
  const group = groups.get(key);
  if (group === undefined) groups.set(key, [value]);
  else group.push(value);
}

class FactLimitReached extends Error {
  constructor(readonly detail: string) { super(detail); }
}

class TableComputation {
  readonly facts: TableFact[] = [];
  private readonly refusals = new Map<string, TableRefusal>();
  private readonly decision: DecimalMarkDecision;
  private readonly readings = new Map<number, CellReading>();
  private readonly sizes = new Map<number, { size?: number; conflicting?: boolean; overLimit?: boolean }>();
  private readonly spanningParents = { column: new Map<number, boolean>(), row: new Map<number, boolean>() };
  private readonly counts: CountCell[] = [];

  constructor(private readonly table: FoundTable, private readonly factLimit: number,
    private readonly limitDetail: "facts_per_table" | "facts_per_document", private readonly work: TableWork) {
    this.decision = decideDecimalMark(table.cells.map(this.work.visit((cell) => cell.number_text)), this.work);
  }

  decimalMarkText(): string {
    return this.decision.kind === "decided" ? this.decision.mark : this.decision.kind;
  }

  refusalList(): TableRefusal[] {
    return [...this.refusals.values()];
  }

  run(): void {
    for (const cell of this.work.items(this.table.cells)) this.readings.set(cell.index, this.read(cell));
    for (const cell of this.work.items(this.table.cells)) if (cell.header) this.sizes.set(cell.index, this.headerSize(cell));
    this.collectCounts();
    this.sizeSums();
    for (const count of this.work.items(this.counts)) this.oneGroupFacts(count);
    this.comparisons();
    this.partitionSums();
  }

  private refuse(reason: TableFactReason, cell?: TableCell, extra: { metric?: TableFactMetric; cell_form?: string;
    detail?: string } = {}): void {
    const key = `${reason}|${extra.metric ?? ""}|${extra.cell_form ?? ""}|${extra.detail ?? ""}`;
    let refusal = this.refusals.get(key);
    if (refusal === undefined) {
      refusal = { table_id: this.table.table_id, reason, ...extra };
      this.refusals.set(key, refusal);
    }
    if (cell === undefined) return;
    const cells = refusal.cells ?? [];
    if (cells.some(this.work.visit(({ row, column }) => row === cell.row && column === cell.column))) return;
    if (cells.length < TABLE_FACT_LIMITS.refusalCells) {
      cells.push({ row: cell.row, column: cell.column });
      refusal.cells = cells;
    } else {
      refusal.more_cells = (refusal.more_cells ?? 0) + 1;
    }
  }

  private add(fact: Omit<TableFact, "fact_id" | "table_id">): string {
    const id = `${this.table.table_id}.f${this.facts.length + 1}`;
    this.facts.push({ fact_id: id, table_id: this.table.table_id, ...fact });
    if (this.facts.length === this.factLimit) throw new FactLimitReached(this.limitDetail);
    return id;
  }

  private input(cell: TableCell, role: string): TableFactInput {
    return { row: cell.row, column: cell.column, text: cell.text, role };
  }

  /** What a cell's text is, by the symbols of point 3 alone. */
  private read(cell: TableCell): CellReading {
    const text = cell.number_text;
    const tokens = numberTokens(text, this.work);
    if (cell.unlinked_mark_with_digit) return { form: "unlinked_superscript", values: [], tokens };
    const values: ExactDecimal[] = [];
    for (const token of this.work.items(tokens)) {
      const reading = readToken(token, this.decision, this.work);
      if ("refused" in reading) return { form: "ambiguous_token", values: [], tokens };
      values.push(reading.value);
    }
    const shape = shapeOf(text, tokens, this.work);
    const whole = (index: number) => isWholeDecimal(values[index]!);
    if (tokens.length === 0) {
      if (text === "") return { form: "blank", values, tokens };
      return { form: Array.from(shape).every(this.work.visit((character) => DASHES.has(character))) ? "dash" : "text", values, tokens };
    }
    let form: CellForm;
    if ((shape === "#/#" && values.some(this.work.visit((value) => value.negative))) ||
      ((shape === "#(#%)" || shape === "#(#)" || shape === "#") && values[0]!.negative)) form = "negative_number";
    else if (shape === "#/#") form = whole(0) && whole(1) ? "fraction" : "fractional_count";
    else if (shape === "#(#%)") form = whole(0) ? "count_percent" : "fractional_count";
    else if (shape === "#(#)") form = whole(0) ? "count_paren" : "other_numeric";
    else if (shape === "#(#‰)" || shape === "#(#‱)") form = "per_mille";
    else if (shape === "#") form = "plain_number";
    else if (shape === "#%") form = "percentage_only";
    else if (shape.includes("±")) form = "plus_minus";
    else if (/^(?:[<>≤≥]|<=|>=)#/u.test(shape)) form = "inequality";
    else if (shape.length === 3 && shape[0] === "#" && shape[2] === "#" && DASHES.has(shape[1]!)) form = "range";
    else if (shape === "#+") form = "censored";
    else form = "other_numeric";
    return { form, values, tokens };
  }

  /** The size k a header cell gives by N = k or n = k, or that it gives two different sizes. */
  private headerSize(cell: TableCell): { size?: number; conflicting?: boolean; overLimit?: boolean } {
    const found = this.sizeTokens(cell);
    if (cell.unlinked_mark_with_digit && found.length > 0) {
      this.refuse("ambiguous_numeric_token", cell, { cell_form: "header_size" });
      return {};
    }
    // A size written with a token whose decimal mark this table does not decide is refused, never read either way.
    if (this.sizeTokens(cell, true).length > found.length) {
      this.refuse("ambiguous_numeric_token", cell, { cell_form: "header_size" });
    }
    const values = new Set(found.map(this.work.visit(({ value }) => value)));
    if (values.size > 1) return { conflicting: true };
    if (found.some(this.work.visit(({ overLimit }) => overLimit === true))) {
      this.refuse("computation_limit", cell, { detail: "magnitude_limit" });
      return { overLimit: true };
    }
    return values.size === 1 ? { size: [...values][0]! } : {};
  }

  private sizeTokens(cell: TableCell, includeRefused = false):
    Array<{ value: number; start: number; end: number; overLimit?: boolean }> {
    const text = cell.number_text;
    const tokens = numberTokens(text, this.work);
    const found: Array<{ value: number; start: number; end: number; overLimit?: boolean }> = [];
    const pattern = /(?<![\p{L}\p{N}])[Nn]\s*[=＝]\s*/gu;
    for (const match of this.work.items(text.matchAll(pattern))) {
      const end = match.index + match[0].length;
      const token = tokens.find(this.work.visit((candidate) => candidate.startUnit === end && !candidate.negative));
      if (token === undefined) continue;
      const reading = readToken(token, this.decision, this.work);
      if ("refused" in reading) {
        if (includeRefused) found.push({ value: Number.NaN, start: match.index, end: token.endUnit });
        continue;
      }
      if (!isWholeDecimal(reading.value)) continue;
      let start = match.index;
      let stop = token.endUnit;
      const before = text.slice(0, start).replace(/\s+$/u, "");
      const after = text.slice(stop).replace(/^\s+/u, "");
      if (/[([（]$/u.test(before) && /^[)\]）]/u.test(after)) {
        start = before.length - 1;
        stop = text.length - after.length + 1;
      }
      found.push({ value: Number(reading.value.digits), start, end: stop,
        ...(reading.value.digits > MAGNITUDE ? { overLimit: true } : {}) });
    }
    return found;
  }

  /** A header's text with its N = k part removed, in NFC with spaces collapsed. */
  private headerTextWithoutSize(cell: TableCell): string {
    const text = cell.number_text;
    let result = "";
    let at = 0;
    for (const part of this.work.items(this.sizeTokens(cell))) {
      result += text.slice(at, part.start);
      at = part.end;
    }
    return (result + text.slice(at)).replace(/[^\S\n]+/gu, " ").trim();
  }

  private cell(index: number): TableCell {
    return this.table.cells[index]!;
  }

  /**
   * The header among these that gives a cell its size: the nearest one (the lowest above, or the rightmost to the left).
   * Every header that gives a size gives it to every cell it heads (3.2), so a farther header with a size is a second
   * size for the cell, except a spanning header whose own children each carry a size: its size is their total, checked
   * by group_size_sum (4.1), not the cell's denominator. Any other farther size header makes the cell `several`.
   */
  private nearestSized(indices: readonly number[], axis: "column" | "row"):
    { header?: TableCell; ambiguous?: boolean; several?: TableCell[] } {
    const associated = indices.map(this.work.visit((index) => this.cell(index)));
    const sized = associated.filter(this.work.visit((cell) => {
      const size = this.sizes.get(cell.index);
      return size?.size !== undefined || size?.conflicting === true || size?.overLimit === true;
    }));
    if (sized.length === 0) return {};
    const reach = (cell: TableCell) => axis === "column" ? cell.row + cell.row_span : cell.column + cell.column_span;
    const best = Math.max(...sized.map(this.work.visit(reach)));
    const nearest = sized.filter(this.work.visit((cell) => reach(cell) === best));
    if (nearest.length !== 1) return { ambiguous: true };
    const header = nearest[0]!;
    const others = sized.filter(this.work.visit((cell) => cell !== header && !this.spanningSizedParent(cell, axis)));
    return others.length === 0 ? { header } : { header, several: [header, ...others] };
  }

  /** A header spanning two or more columns (or rows) whose every column (or row) is headed by a child with a size. */
  private spanningSizedParent(parent: TableCell, axis: "column" | "row"): boolean {
    const [start, span] = axis === "column" ? [parent.column, parent.column_span] : [parent.row, parent.row_span];
    if (span < 2) return false;
    // All sizes are known before collecting counts. Coverage depends only on this header and axis.
    const cache = this.spanningParents[axis];
    const known = cache.get(parent.index);
    if (known !== undefined) return known;
    const children = this.table.cells.filter(this.work.visit((cell) => cell !== parent && cell.header &&
      this.sizes.get(cell.index)?.size !== undefined && (axis === "column"
      ? cell.row >= parent.row + parent.row_span && contains(parent.column, parent.column_span, cell.column, cell.column_span)
      : cell.column >= parent.column + parent.column_span && contains(parent.row, parent.row_span, cell.row, cell.row_span))));
    for (let position = start; position < start + span; position += 1) {
      this.work.step();
      const covered = children.some(this.work.visit((child) => axis === "column"
        ? child.column <= position && position < child.column + child.column_span
        : child.row <= position && position < child.row + child.row_span));
      if (!covered) {
        cache.set(parent.index, false);
        return false;
      }
    }
    cache.set(parent.index, true);
    return true;
  }

  private percentHeader(cell: TableCell): boolean {
    return [...cell.column_headers, ...cell.row_headers].some(this.work.visit((index) =>
      Array.from(this.cell(index).number_text).some(this.work.visit((character) => PERCENT_SIGNS.has(character)))));
  }

  /** The two sibling columns headed exactly n and N, by their leaf headers. */
  private countTotalPairs(): Array<{ count: number; total: number; parent: TableCell | undefined }> {
    const leafByColumn = new Map<number, TableCell>();
    for (const cell of this.work.items(this.table.cells)) {
      if (!cell.header || cell.column_span !== 1) continue;
      const existing = leafByColumn.get(cell.column);
      if (existing === undefined || cell.row > existing.row) leafByColumn.set(cell.column, cell);
    }
    const parentOf = (leaf: TableCell) => this.table.cells.filter(this.work.visit((cell) => cell.header && cell !== leaf &&
      cell.row + cell.row_span <= leaf.row && cell.column <= leaf.column &&
      leaf.column < cell.column + cell.column_span)).sort(this.work.visit((a, b) => b.row - a.row))[0];
    const pairs: Array<{ count: number; total: number; parent: TableCell | undefined }> = [];
    for (const [column, leaf] of this.work.items(leafByColumn)) {
      const next = leafByColumn.get(column + 1);
      if (next === undefined || next.row !== leaf.row) continue;
      const left = normalizeText(leaf.number_text);
      const right = normalizeText(next.number_text);
      if (!(left === "n" && right === "N") && !(left === "N" && right === "n")) continue;
      const parent = parentOf(leaf);
      if (parent !== parentOf(next)) continue;
      if (left === "n" && right === "N") pairs.push({ count: column, total: column + 1, parent });
      else if (left === "N" && right === "n") pairs.push({ count: column + 1, total: column, parent });
    }
    return pairs;
  }

  private collectCounts(): void {
    interface Candidate { cell: TableCell; events: number; ownSize?: number; ownInputs: TableFactInput[];
      printed?: ExactDecimal; pairParent?: TableCell }
    const candidates: Candidate[] = [];
    const pairs = this.countTotalPairs();
    const pairColumns = new Set(pairs.flatMap(this.work.visit(({ count, total }) => [count, total])));
    // Cells that label other cells' rows are labels, not values, whatever they hold.
    const rowLabels = new Set(this.table.cells.flatMap(this.work.visit((cell) => cell.row_label === undefined ? [] : [cell.row_label])));
    for (const cell of this.work.items(this.table.cells)) {
      if (cell.header || rowLabels.has(cell.index)) continue;
      const reading = this.readings.get(cell.index)!;
      if (pairColumns.has(cell.column) && cell.column_span === 1) continue;
      if (cell.association !== "established" && ["fraction", "count_percent", "count_paren"].includes(reading.form)) {
        this.refuse("ambiguous_cell_association", cell);
        continue;
      }
      switch (reading.form) {
        case "fraction": {
          const [events, size] = reading.values.map(this.work.visit((value) => Number(value.digits))) as [number, number];
          candidates.push({ cell, events, ownSize: size, ownInputs: [this.input(cell, "events_of_total")] });
          break;
        }
        case "count_percent":
          candidates.push({ cell, events: Number(reading.values[0]!.digits), ownInputs: [], printed: reading.values[1]! });
          break;
        case "count_paren":
          if (this.percentHeader(cell)) {
            candidates.push({ cell, events: Number(reading.values[0]!.digits), ownInputs: [], printed: reading.values[1]! });
          } else {
            this.refuse("statistical_role_unestablished", cell, { cell_form: "count_paren_without_percent_header" });
          }
          break;
        case "blank": case "dash": case "text":
          // Not a count (3.1): returned with its form. A cell that only holds a nested table is that table's.
          if (!cell.holds_nested_table) this.refuse("statistical_role_unestablished", cell, { cell_form: reading.form });
          break;
        case "ambiguous_token": case "unlinked_superscript":
          this.refuse("ambiguous_numeric_token", cell, { cell_form: reading.form });
          break;
        case "per_mille":
          this.refuse("units_incompatible", cell, { cell_form: reading.form });
          break;
        default:
          this.refuse("statistical_role_unestablished", cell, { cell_form: reading.form });
      }
    }
    for (const pair of this.work.items(pairs)) {
      for (const cell of this.work.items(this.table.cells)) {
        if (cell.header || cell.column !== pair.count || cell.column_span !== 1) continue;
        const total = this.table.cells.find(this.work.visit((other) => !other.header && other.column === pair.total &&
          other.column_span === 1 && other.row === cell.row && other.row_span === cell.row_span));
        const countReading = this.readings.get(cell.index)!;
        const totalReading = total === undefined ? undefined : this.readings.get(total.index)!;
        const plainWhole = (reading: CellReading | undefined) => reading?.form === "plain_number" &&
          isWholeDecimal(reading.values[0]!);
        if (plainWhole(countReading) && plainWhole(totalReading)) {
          candidates.push({ cell, events: Number(countReading.values[0]!.digits),
            ownSize: Number(totalReading!.values[0]!.digits),
            ownInputs: [this.input(cell, "events"), this.input(total!, "total")], pairParent: pair.parent });
        } else if (countReading.form !== "blank" && countReading.form !== "dash") {
          this.refuse("statistical_role_unestablished", cell, { cell_form: `count_total_columns_${countReading.form}` });
        }
      }
    }

    // Which axis holds the groups: the one whose headers give sizes; with sizes in no header, the one along which
    // count cells with their own totals can be paired, when only one can.
    const sizedOn = { column: false, row: false };
    for (const candidate of this.work.items(candidates)) {
      if (this.nearestSized(candidate.cell.column_headers, "column").header !== undefined) sizedOn.column = true;
      if (this.nearestSized(candidate.cell.row_headers, "row").header !== undefined) sizedOn.row = true;
    }
    let axis: "column" | "row" | "ambiguous" | "none";
    if (sizedOn.column || sizedOn.row) axis = sizedOn.column && sizedOn.row ? "ambiguous" : sizedOn.column ? "column" : "row";
    else if (pairs.length > 0) axis = "column";
    else {
      const byRow = new Map<string, Set<number>>();
      const byColumn = new Map<string, Set<number>>();
      for (const { cell } of this.work.items(candidates)) {
        const rowKey = `${cell.row}:${cell.row_span}`;
        const columnKey = `${cell.column}:${cell.column_span}`;
        byRow.set(rowKey, (byRow.get(rowKey) ?? new Set()).add(cell.column));
        byColumn.set(columnKey, (byColumn.get(columnKey) ?? new Set()).add(cell.row));
      }
      const rowsPair = [...byRow.values()].some(this.work.visit((set) => set.size >= 2));
      const columnsPair = [...byColumn.values()].some(this.work.visit((set) => set.size >= 2));
      axis = rowsPair && columnsPair ? "ambiguous" : rowsPair ? "column" : columnsPair ? "row" : "none";
    }
    this.axis = axis;
    if (axis === "ambiguous") this.refuse("comparison_unestablished", undefined, { detail: "group_axis_unestablished" });

    for (const candidate of this.work.items(candidates)) {
      const { cell } = candidate;
      const columnSized = this.nearestSized(cell.column_headers, "column");
      const rowSized = this.nearestSized(cell.row_headers, "row");
      if (columnSized.ambiguous === true || rowSized.ambiguous === true) {
        this.refuse("ambiguous_cell_association", cell, { detail: "two_nearest_size_headers" });
        continue;
      }
      const several = [...columnSized.several ?? [], ...rowSized.several ?? []];
      if (several.length > 0) {
        // Two headers along one axis each give this cell a size, and neither is the other's spanning total.
        const sizes = several.map(this.work.visit((header) => this.sizes.get(header.index)!));
        if (sizes.some(this.work.visit((size) => size.overLimit === true))) {
          this.refuse("computation_limit", cell, { detail: "magnitude_limit" });
        } else if (sizes.some(this.work.visit((size) => size.conflicting === true)) || new Set(sizes.map(this.work.visit((size) => size.size))).size > 1) {
          this.refuse("conflicting_denominators", cell, { detail: "several_size_headers" });
        } else {
          this.refuse("ambiguous_cell_association", cell, { detail: "several_size_headers" });
        }
        continue;
      }
      const headers = [columnSized.header, rowSized.header].filter(this.work.visit((header): header is TableCell => header !== undefined));
      const headerSizes = headers.map(this.work.visit((header) => this.sizes.get(header.index)!));
      if (candidate.events > TABLE_FACT_LIMITS.magnitude || (candidate.ownSize ?? 0) > TABLE_FACT_LIMITS.magnitude ||
          headerSizes.some(this.work.visit((size) => size.overLimit === true))) {
        this.refuse("computation_limit", cell, { detail: "magnitude_limit" });
        continue;
      }
      if (headerSizes.some(this.work.visit((size) => size.conflicting === true))) {
        this.refuse("conflicting_denominators", cell, { detail: "header_gives_two_sizes" });
        continue;
      }
      const values = new Set<number>(headerSizes.map(this.work.visit((size) => size.size!)));
      if (candidate.ownSize !== undefined) values.add(candidate.ownSize);
      if (values.size > 1) {
        this.refuse("conflicting_denominators", cell);
        continue;
      }
      if (values.size === 0) {
        this.refuse("denominator_unavailable", cell, { cell_form: this.readings.get(cell.index)!.form });
        continue;
      }
      const size = [...values][0]!;
      if (size === 0 || candidate.events > size) {
        this.refuse("invalid_count", cell);
        continue;
      }
      const sizeInputs = [...candidate.ownInputs, ...headers.map(this.work.visit((header) => this.input(header, "group_size")))];
      if (candidate.ownInputs.length === 0) sizeInputs.unshift(this.input(cell, "events_and_printed_percentage"));
      // The group: the header that gives the size; for counts with their own totals, their pair's parent or leaf header.
      const groupHeader = axis === "row" ? rowSized.header ?? this.lastHeader(cell.row_headers)
        : columnSized.header ?? candidate.pairParent ?? this.lastHeader(cell.column_headers);
      const group = groupHeader === undefined ? `${axis}:${axis === "row" ? cell.row : cell.column}` : `h${groupHeader.index}`;
      this.counts.push({
        cell, events: candidate.events, size, sizeInputs, ...(candidate.printed === undefined ? {} : { printed: candidate.printed }),
        group, groupHeader,
        line: axis === "row" ? `${cell.column}:${cell.column_span}` : `${cell.row}:${cell.row_span}`,
        position: axis === "row" ? cell.row : cell.column,
      });
    }
  }

  private axis: "column" | "row" | "ambiguous" | "none" = "none";

  private lastHeader(indices: readonly number[]): TableCell | undefined {
    const cells = indices.map(this.work.visit((index) => this.cell(index)));
    if (cells.length === 0) return undefined;
    return cells.sort(this.work.visit((a, b) => (b.row + b.row_span) - (a.row + a.row_span) || (b.column - a.column)))[0];
  }

  /** A header whose size spans other headers with sizes: the sum of theirs, its own, and the difference. */
  private sizeSums(): void {
    const sized = this.table.cells.filter(this.work.visit((cell) => cell.header && this.sizes.get(cell.index)?.size !== undefined));
    for (const parent of this.work.items(sized)) {
      const columnAxis = this.table.cells.some(this.work.visit((cell) => cell.column_headers.some(this.work.visit((index) => index === parent.index))));
      const within = (cell: TableCell) => columnAxis
        ? cell.row >= parent.row + parent.row_span && parent.column <= cell.column &&
          cell.column + cell.column_span <= parent.column + parent.column_span
        : cell.column >= parent.column + parent.column_span && parent.row <= cell.row &&
          cell.row + cell.row_span <= parent.row + parent.row_span;
      const inside = sized.filter(this.work.visit((cell) => cell !== parent && within(cell)));
      // Only the nearest: a sized header with another sized header between it and the parent is that one's child.
      const children = inside.filter(this.work.visit((child) => !inside.some(this.work.visit((middle) => middle !== child &&
        (columnAxis ? middle.row + middle.row_span <= child.row && middle.column <= child.column &&
          child.column + child.column_span <= middle.column + middle.column_span
          : middle.column + middle.column_span <= child.column && middle.row <= child.row &&
          child.row + child.row_span <= middle.row + middle.row_span)))));
      if (children.length < 2) continue;
      const own = this.sizes.get(parent.index)!.size!;
      const sizes = children.map(this.work.visit((child) => this.sizes.get(child.index)!.size!));
      const sum = sizes.reduce(this.work.visit((total, value) => total + value), 0);
      this.add({
        metric: "group_size_sum", method: "exact_fraction",
        inputs: [this.input(parent, "spanning_group_size"), ...children.map(this.work.visit((child) => this.input(child, "group_size")))],
        operands: { sizes, spanning_size: own }, value: sum,
        details: { sum, spanning_size: own, difference: sum - own },
        assumptions: ASSUMED("independent_groups"),
      });
    }
  }

  private oneGroupFacts(count: CountCell): void {
    const { events: x, size: n } = count;
    const inputs = count.sizeInputs;
    if (count.printed !== undefined) {
      const printed = count.printed;
      const scale = 10n ** BigInt(printed.scale);
      const signedP = printed.negative ? -printed.digits : printed.digits;
      // calculated = 100x/n; printed = P/10^d; edges (2P -+ 1)/(2*10^d); compare 200*x*10^d with (2P -+ 1)*n.
      const left = 200n * BigInt(x) * scale;
      const lowEdge = (2n * signedP - 1n) * BigInt(n);
      const highEdge = (2n * signedP + 1n) * BigInt(n);
      const position = left === lowEdge || left === highEdge ? "edge" : left > lowEdge && left < highEdge ? "inside" : "outside";
      const calculated = (100 * x) / n;
      const printedValue = decimalToNumber(printed);
      const half = 0.5 / 10 ** printed.scale;
      const checkId = this.add({
        metric: "percentage_check", method: "exact_fraction", inputs,
        operands: { events: x, group_size: n, printed: decimalText(printed) },
        value: round(calculated), exact: `${100 * x}/${n}`,
        details: { calculated: round(calculated), printed: printedValue,
          difference_points: round(calculated - printedValue), decimals: printed.scale,
          rounding_interval: [round(printedValue - half), round(printedValue + half)], position },
        assumptions: ASSUMED("one_count_per_person", "binary_outcome"),
      });
      if (position === "outside") count.percentageMismatchCheck = checkId;
    }
    const wilson = wilsonInterval(x, n, this.work);
    this.add({
      metric: "one_group_proportion", method: "wilson_1927", inputs,
      operands: { events: x, group_size: n }, value: round(x / n), exact: `${x}/${n}`,
      interval: { lower: round(wilson.lower), upper: round(wilson.upper), level: 0.95 },
      assumptions: ASSUMED("one_count_per_person", "binary_outcome"),
    });
    const exact = clopperPearsonBoundaryInterval(x, n, this.work);
    if (exact !== undefined) {
      this.add({
        metric: "one_group_proportion", method: "clopper_pearson_1934", inputs,
        operands: { events: x, group_size: n }, value: round(x / n), exact: `${x}/${n}`,
        interval: { lower: round(exact.lower), upper: round(exact.upper), level: 0.95 },
        assumptions: ASSUMED("one_count_per_person", "binary_outcome"),
      });
    }
  }

  private comparisons(): void {
    if (this.axis === "ambiguous" || this.axis === "none") return;
    const lines = new Map<string, CountCell[]>();
    for (const count of this.work.items(this.counts)) appendToGroup(lines, count.line, count);
    const subgroups = this.subgroupsByHeaders();
    const lineInteractions: Array<{ first: CountCell[]; second: CountCell[]; positions: number }> = [];
    for (const counts of this.work.items(lines.values())) {
      const byGroup = new Map<string, CountCell[]>();
      for (const count of this.work.items(counts)) appendToGroup(byGroup, count.group, count);
      if ([...byGroup.values()].some(this.work.visit((list) => list.length > 1))) {
        for (const count of this.work.items(counts)) this.refuse("comparison_unestablished", count.cell, { detail: "group_has_two_counts_in_line" });
        continue;
      }
      const ordered = [...counts].sort(this.work.visit((a, b) => a.position - b.position));
      if (ordered.length < 2) continue;
      let handled = false;
      for (const [first, second] of this.work.items(subgroups)) {
        const inFirst = first.map(this.work.visit((header) => ordered.find(this.work.visit((count) => count.groupHeader === header))));
        const inSecond = second.map(this.work.visit((header) => ordered.find(this.work.visit((count) => count.groupHeader === header))));
        if (inFirst.some(this.work.visit((count) => count !== undefined)) || inSecond.some(this.work.visit((count) => count !== undefined))) handled = true;
        const firstPresent = inFirst.filter(this.work.visit((count): count is CountCell => count !== undefined));
        const secondPresent = inSecond.filter(this.work.visit((count): count is CountCell => count !== undefined));
        this.compareGroups(firstPresent);
        this.compareGroups(secondPresent);
        if (inFirst.every(this.work.visit((count) => count !== undefined)) && inSecond.every(this.work.visit((count) => count !== undefined))) {
          lineInteractions.push({ first: inFirst as CountCell[], second: inSecond as CountCell[], positions: first.length });
        }
      }
      if (!handled) this.compareGroups(ordered);
    }
    for (const interaction of this.work.items(lineInteractions)) this.interactions(interaction.first, interaction.second);
    for (const [first, second] of this.work.items(this.subgroupsByBodies(lines))) this.interactions(first, second);
  }

  /** Pairs (at most four groups), and for three or more groups in an established order, the trend and its steps. */
  private compareGroups(groups: CountCell[]): void {
    if (groups.length < 2) return;
    if (groups.length <= 4) {
      for (let i = 0; i < groups.length; i += 1) {
        this.work.step();
        for (let j = i + 1; j < groups.length; j += 1) {
          this.work.step();
          this.pairFacts(groups[i]!, groups[j]!);
        }
      }
    } else {
      for (const group of this.work.items(groups)) this.refuse("group_limit", group.cell, { metric: "risk_difference" });
    }
    if (groups.length >= 3) this.trendFacts(groups);
  }

  private appendEffectInputs(evidence: EffectInputs, count: CountCell, prefix: string): void {
    if (count.percentageMismatchCheck !== undefined) {
      (evidence.percentage_mismatch_checks ??= []).push(count.percentageMismatchCheck);
    }
    for (const input of this.work.items(count.sizeInputs)) {
      evidence.inputs.push({ ...input, role: `${prefix}_${input.role}` });
    }
  }

  private pairFacts(first: CountCell, second: CountCell): void {
    const a = first.events;
    const n1 = first.size;
    const b = second.events;
    const n0 = second.size;
    const evidence: EffectInputs = { inputs: [] };
    this.appendEffectInputs(evidence, first, "group_1");
    this.appendEffectInputs(evidence, second, "group_0");
    const operands = { a, n1, b, n0 };
    const assumptions = ASSUMED(...GROUP_ASSUMPTIONS);
    const rd = newcombeDifference(a, n1, b, n0, this.work);
    this.add({ metric: "risk_difference", method: "newcombe_1998_method_10", ...evidence, operands,
      value: round(rd.difference), exact: `${a}/${n1} - ${b}/${n0}`,
      interval: { lower: round(rd.lower), upper: round(rd.upper), level: 0.95 }, assumptions });
    const boundary = (a === 0 && b === 0) || a === n1 || b === n0;
    if (boundary) {
      this.refuse("boundary_counts", first.cell, { metric: "risk_ratio" });
      this.refuse("boundary_counts", second.cell, { metric: "risk_ratio" });
      this.refuse("boundary_counts", first.cell, { metric: "odds_ratio" });
      this.refuse("boundary_counts", second.cell, { metric: "odds_ratio" });
      return;
    }
    const large = allCellsAtLeastTen(this.work, a, n1 - a, b, n0 - b);
    const riskRatio = b === 0 ? POSITIVE_INFINITY : round((a / n1) / (b / n0));
    if (large) {
      const katz = katzRiskRatio(a, n1, b, n0, this.work);
      this.add({ metric: "risk_ratio", method: "katz_1978", ...evidence, operands, value: riskRatio,
        exact: `(${a}/${n1}) / (${b}/${n0})`,
        interval: { lower: round(katz.lower), upper: round(katz.upper), level: 0.95 },
        details: { log_value: round(katz.logRatio), log_standard_error: round(katz.standardError) }, assumptions });
    } else {
      const koopman = koopmanRiskRatioInterval(a, n1, b, n0, this.work);
      this.add({ metric: "risk_ratio", method: "koopman_1984", ...evidence, operands, value: riskRatio,
        exact: `(${a}/${n1}) / (${b}/${n0})`,
        interval: { lower: typedRound(koopman.lower), upper: typedRound(koopman.upper), level: 0.95 }, assumptions });
    }
    const oddsRatio = b === 0 ? POSITIVE_INFINITY : round((a * (n0 - b)) / (b * (n1 - a)));
    // Products of two counts can pass 2^53: the exact fraction is written from big integers.
    const oddsExact = `${BigInt(a) * BigInt(n0 - b)}/${BigInt(b) * BigInt(n1 - a)}`;
    if (large) {
      const woolf = woolfOddsRatio(a, n1, b, n0, this.work);
      this.add({ metric: "odds_ratio", method: "woolf_1955", ...evidence, operands, value: oddsRatio,
        exact: oddsExact,
        interval: { lower: round(woolf.lower), upper: round(woolf.upper), level: 0.95 },
        details: { log_value: round(woolf.logRatio), log_standard_error: round(woolf.standardError) }, assumptions });
    } else {
      const exact = exactConditionalOddsRatioInterval(a, n1, b, n0, this.work);
      if ("limit" in exact) {
        this.refuse("computation_limit", first.cell, { metric: "odds_ratio" });
        this.refuse("computation_limit", second.cell, { metric: "odds_ratio" });
      } else {
        this.add({ metric: "odds_ratio", method: "exact_conditional_cornfield_1956", ...evidence, operands, value: oddsRatio,
          exact: oddsExact,
          interval: { lower: typedRound(exact.lower), upper: typedRound(exact.upper), level: 0.95 }, assumptions });
      }
    }
  }

  /**
   * Scores for groups whose headers establish an order, or undefined; "limit" when a header's number is past the score
   * limits (SCORE_LIMITS), so the arithmetic never meets a score it cannot hold exactly.
   */
  private orderScores(groups: CountCell[]): { scores: ExactDecimal[]; kind: "numbers" | "ranks" } | "limit" | undefined {
    if (groups.some(this.work.visit((group) => group.groupHeader === undefined))) return undefined;
    const texts = groups.map(this.work.visit((group) => this.headerTextWithoutSize(group.groupHeader!)));
    const parsed = texts.map(this.work.visit((text) => ({ text, tokens: numberTokens(text, this.work) })));
    const readAll = (tokens: NumberToken[]) => tokens.map(this.work.visit((token) => readToken(token, this.decision, this.work)));
    // Identical texts except for one number each: the numbers are the scores.
    if (parsed.every(this.work.visit(({ tokens }) => tokens.length === 1))) {
      const rests = parsed.map(this.work.visit(({ text, tokens }) => text.slice(0, tokens[0]!.startUnit) + "\u0000" + text.slice(tokens[0]!.endUnit)));
      const values = parsed.map(this.work.visit(({ tokens }) => readAll(tokens)[0]!));
      if (rests.every(this.work.visit((rest) => rest === rests[0])) && values.every(this.work.visit((value) => "value" in value))) {
        const scores = values.map(this.work.visit((value) => (value as { value: ExactDecimal }).value));
        const distinct = new Set(scores.map(this.work.visit(decimalText)));
        if (distinct.size === scores.length) return scores.every(this.work.visit(scoreWithinLimits)) ? { scores, kind: "numbers" } : "limit";
      }
      // One bound each (<a, <=a, >a, >=a, a+), checked below with the ranges.
    }
    interface Band { low: number; high: number; lowOpen: boolean; highOpen: boolean; rest: string }
    const bands: Band[] = [];
    const read: ExactDecimal[] = [];
    for (const { text, tokens } of this.work.items(parsed)) {
      const values = readAll(tokens);
      if (values.some(this.work.visit((value) => "refused" in value))) return undefined;
      read.push(...values.map(this.work.visit((value) => (value as { value: ExactDecimal }).value)));
      const numbers = values.map(this.work.visit((value) => decimalToNumber((value as { value: ExactDecimal }).value)));
      const shape = shapeOf(text, tokens, this.work);
      const rest = (from: number, to: number) => normalizeText(text.slice(0, from) + "\u0000" + text.slice(to));
      if (tokens.length === 2) {
        const between = text.slice(tokens[0]!.endUnit, tokens[1]!.startUnit).trim();
        if (between.length !== 1 || !DASHES.has(between)) return undefined;
        if (!(numbers[0]! <= numbers[1]!)) return undefined;
        bands.push({ low: numbers[0]!, high: numbers[1]!, lowOpen: false, highOpen: false,
          rest: rest(tokens[0]!.startUnit, tokens[1]!.endUnit) });
        continue;
      }
      if (tokens.length !== 1) return undefined;
      const token = tokens[0]!;
      const before = text.slice(0, token.startUnit).trimEnd();
      const after = text.slice(token.endUnit).trimStart();
      const value = numbers[0]!;
      const prefix = (sign: string) => before.endsWith(sign);
      if (prefix("<=") || prefix("≤")) bands.push({ low: -Infinity, high: value, lowOpen: true, highOpen: false,
        rest: rest(before.length - (prefix("<=") ? 2 : 1), token.endUnit) });
      else if (prefix(">=") || prefix("≥")) bands.push({ low: value, high: Infinity, lowOpen: false, highOpen: true,
        rest: rest(before.length - (prefix(">=") ? 2 : 1), token.endUnit) });
      else if (prefix("<")) bands.push({ low: -Infinity, high: value, lowOpen: true, highOpen: true,
        rest: rest(before.length - 1, token.endUnit) });
      else if (prefix(">")) bands.push({ low: value, high: Infinity, lowOpen: true, highOpen: true,
        rest: rest(before.length - 1, token.endUnit) });
      else if (after.startsWith("+")) bands.push({ low: value, high: Infinity, lowOpen: false, highOpen: true,
        rest: rest(token.startUnit, text.length - after.length + 1) });
      else return undefined;
      void shape;
    }
    if (bands.some(this.work.visit((band) => band.rest !== bands[0]!.rest))) return undefined;
    const before = (x: Band, y: Band) => x.high < y.low || (x.high === y.low && (x.highOpen || y.lowOpen));
    const rising = bands.every(this.work.visit((band, index) => index === 0 || before(bands[index - 1]!, band)));
    const falling = bands.every(this.work.visit((band, index) => index === 0 || before(band, bands[index - 1]!)));
    if (!rising && !falling) return undefined;
    // The bounds are compared as numbers: past the score limits that comparison is not exact, so no order is given.
    if (!read.every(this.work.visit(scoreWithinLimits))) return "limit";
    const ranks = bands.map(this.work.visit((_, index) => BigInt(rising ? index + 1 : bands.length - index)));
    return { scores: ranks.map(this.work.visit((rank) => ({ negative: false, digits: rank, scale: 0 }))), kind: "ranks" };
  }

  private trendFacts(groups: CountCell[]): void {
    const order = this.orderScores(groups);
    if (order === "limit") {
      for (const group of this.work.items(groups)) {
        this.refuse("computation_limit", group.cell, { metric: "ordered_score_statistic", detail: "magnitude_limit" });
      }
      return;
    }
    if (order === undefined) {
      for (const group of this.work.items(groups)) this.refuse("ordered_axis_unestablished", group.cell, { metric: "ordered_score_statistic" });
      return;
    }
    const indexed = groups.map(this.work.visit((group, index) => ({ group, score: order.scores[index]! })))
      .sort(this.work.visit((x, y) => decimalToNumber(x.score) - decimalToNumber(y.score)));
    const counts = indexed.map(this.work.visit(({ group }) => group.events));
    const sizes = indexed.map(this.work.visit(({ group }) => group.size));
    const scores = indexed.map(this.work.visit(({ score }) => score));
    const scale = Math.max(...scores.map(this.work.visit((score) => score.scale)));
    const integerScores = scores.map(this.work.visit((score) => (score.negative ? -1n : 1n) * score.digits * 10n ** BigInt(scale - score.scale)));
    const scoreNumbers = scores.map(this.work.visit(decimalToNumber));
    const evidence: EffectInputs = {
      inputs: indexed.map(this.work.visit(({ group }) => this.input(group.groupHeader!, "level_header")))
    };
    for (const [index, { group }] of this.work.items(indexed.entries())) {
      this.appendEffectInputs(evidence, group, `level_${index + 1}`);
    }
    const operands = { counts, sizes, scores: scoreNumbers };
    const assumptions = ASSUMED(...GROUP_ASSUMPTIONS, "ordered_levels_of_one_exposure");
    const details = { score_kind: order.kind };
    if (trendExpectedCountsAtLeastFive(counts, sizes, this.work)) {
      const result = cochranArmitage(counts, sizes, scoreNumbers, this.work);
      if ("undefined" in result) {
        this.add({ metric: "ordered_score_statistic", method: "cochran_armitage_1954_1955", ...evidence, operands,
          value: UNDEFINED_VALUE, p_value: UNDEFINED_VALUE, details: { ...details, undefined_reason: result.undefined },
          assumptions });
      } else {
        this.add({ metric: "ordered_score_statistic", method: "cochran_armitage_1954_1955", ...evidence, operands,
          value: round(result.z), p_value: typedPositive(result.p), details: { ...details, statistic: "z" }, assumptions });
      }
    } else {
      const result = exactConditionalTrend(counts, sizes, integerScores, undefined, this.work);
      if ("limit" in result) {
        for (const group of this.work.items(groups)) this.refuse("computation_limit", group.cell, { metric: "ordered_score_statistic" });
      } else if ("undefined" in result) {
        this.add({ metric: "ordered_score_statistic", method: "exact_conditional_cochran_armitage", ...evidence, operands,
          value: UNDEFINED_VALUE, p_value: UNDEFINED_VALUE, details: { ...details, undefined_reason: result.undefined },
          assumptions });
      } else {
        // The exact fraction is given while it stays short; beyond EXACT_FRACTION_DIGITS digits, only its value.
        const shortFraction = result.probability.denominator.length <= EXACT_FRACTION_DIGITS;
        this.add({ metric: "ordered_score_statistic", method: "exact_conditional_cochran_armitage", ...evidence, operands,
          value: typedPositive(result.p), p_value: typedPositive(result.p),
          ...(shortFraction ? { exact: `${result.probability.numerator}/${result.probability.denominator}` } : {}),
          details: { ...details, statistic: "exact_p" }, assumptions });
      }
    }
    const steps = directionChanges(counts, sizes, this.work);
    this.add({ metric: "direction_changes", method: "integer_cross_multiplication", ...evidence,
      operands: { ...operands, fractions: indexed.map(this.work.visit(({ group }) => `${group.events}/${group.size}`)) },
      value: steps.changes, details: { up: steps.up, down: steps.down, equal: steps.equal, score_kind: order.kind },
      assumptions: ASSUMED("ordered_levels_of_one_exposure") });
  }

  /**
   * Two subgroups, each a list of group headers, from structure alone: two spanning headers whose child group headers are
   * identical once their N = k parts are removed (groups as columns: headers spanning columns above them; groups as rows:
   * headers spanning rows to their left); and, with groups as rows, two row groups (separate tbody) whose group headers,
   * in order, are identical in the same way (the row groups' identical row labels, 3.3).
   */
  private subgroupsByHeaders(): Array<[TableCell[], TableCell[]]> {
    if (this.axis !== "column" && this.axis !== "row") return [];
    const rows = this.axis === "row";
    const headers = this.counts.map(this.work.visit((count) => count.groupHeader));
    const groupHeaders = [...new Set(headers.filter(this.work.visit((header): header is TableCell => header !== undefined && this.sizes.get(header.index)?.size !== undefined)))];
    const along = (cell: TableCell) => rows ? cell.row : cell.column;
    const candidates: TableCell[][] = [];
    for (const parent of this.work.items(this.table.cells)) {
      if (!parent.header || (rows ? parent.row_span : parent.column_span) < 2) continue;
      candidates.push(groupHeaders.filter(this.work.visit((child) => rows
        ? child.column >= parent.column + parent.column_span && contains(parent.row, parent.row_span, child.row, child.row_span)
        : child.row >= parent.row + parent.row_span &&
          contains(parent.column, parent.column_span, child.column, child.column_span)))
        .sort(this.work.visit((a, b) => along(a) - along(b))));
    }
    if (rows && this.table.body_count >= 2) {
      const bodies = new Map<number, TableCell[]>();
      for (const header of this.work.items(groupHeaders)) {
        if (header.body === undefined) continue;
        appendToGroup(bodies, header.body, header);
      }
      for (const headers of this.work.items(bodies.values())) candidates.push(headers.sort(this.work.visit((a, b) => along(a) - along(b))));
    }
    const byChildren = new Map<string, TableCell[][]>();
    const seen = new Set<string>();
    for (const children of this.work.items(candidates)) {
      if (children.length < 2) continue;
      // The same headers found twice (a spanning header over a whole row group) are one subgroup.
      const identity = children.map(this.work.visit((child) => child.index)).join(",");
      if (seen.has(identity)) continue;
      seen.add(identity);
      const key = JSON.stringify(children.map(this.work.visit((child) => this.headerTextWithoutSize(child))));
      appendToGroup(byChildren, key, children);
    }
    const pairs: Array<[TableCell[], TableCell[]]> = [];
    for (const list of this.work.items(byChildren.values())) {
      if (list.length === 2) pairs.push([list[0]!, list[1]!]);
      else if (list.length > 2) this.refuse("comparison_unestablished", undefined, { detail: "more_than_two_subgroups" });
    }
    return pairs;
  }

  /**
   * Groups as columns: two row groups (separate tbody) whose rows with counts have identical row labels, in the same
   * order, and the same groups in each.
   */
  private subgroupsByBodies(lines: Map<string, CountCell[]>): Array<[CountCell[], CountCell[]]> {
    if (this.axis !== "column" || this.table.body_count < 2) return [];
    const bodies = new Map<number, Array<{ label: string; counts: CountCell[] }>>();
    for (const counts of this.work.items(lines.values())) {
      const cell = counts[0]!.cell;
      if (cell.body === undefined || cell.row_label === undefined) continue;
      const label = normalizeText(this.cell(cell.row_label).number_text);
      appendToGroup(bodies, cell.body, { label, counts });
    }
    const byLabels = new Map<string, Array<Array<{ label: string; counts: CountCell[] }>>>();
    for (const rows of this.work.items(bodies.values())) {
      rows.sort(this.work.visit((a, b) => a.counts[0]!.cell.row - b.counts[0]!.cell.row));
      const key = JSON.stringify(rows.map(this.work.visit((row) => row.label)));
      appendToGroup(byLabels, key, rows);
    }
    const pairs: Array<[CountCell[], CountCell[]]> = [];
    for (const list of this.work.items(byLabels.values())) {
      if (list.length > 2) { this.refuse("comparison_unestablished", undefined, { detail: "more_than_two_subgroups" }); continue; }
      if (list.length !== 2) continue;
      const [first, second] = [list[0]!, list[1]!];
      first.forEach(this.work.visit((row, index) => {
        const other = second[index]!;
        const left = [...row.counts].sort(this.work.visit((a, b) => a.position - b.position));
        const right = [...other.counts].sort(this.work.visit((a, b) => a.position - b.position));
        // The same groups: one header, or headers identical once their N = k parts are removed (a header row repeated
        // above each row group, each with its own sizes).
        const groupName = (count: CountCell) => count.groupHeader === undefined ? count.group
          : this.headerTextWithoutSize(count.groupHeader);
        const groupsLeft = left.map(this.work.visit(groupName));
        const groupsRight = right.map(this.work.visit(groupName));
        if (left.length >= 2 && JSON.stringify(groupsLeft) === JSON.stringify(groupsRight)) pairs.push([left, right]);
      }));
    }
    return pairs;
  }

  /** Between two subgroups with the same groups: each pair's difference of risk differences, and ratios of ratios. */
  private interactions(first: CountCell[], second: CountCell[]): void {
    for (let i = 0; i < first.length; i += 1) {
      this.work.step();
      for (let j = i + 1; j < first.length; j += 1) {
        this.work.step();
        const [a1, b1, a2, b2] = [first[i]!, first[j]!, second[i]!, second[j]!];
        const evidence: EffectInputs = { inputs: [] };
        for (const [count, prefix] of this.work.items([[a1, "subgroup_A_group_1"], [b1, "subgroup_A_group_0"],
          [a2, "subgroup_B_group_1"], [b2, "subgroup_B_group_0"]] as const)) {
          this.appendEffectInputs(evidence, count, prefix);
        }
        const operands = { a_A: a1.events, n1_A: a1.size, b_A: b1.events, n0_A: b1.size,
          a_B: a2.events, n1_B: a2.size, b_B: b2.events, n0_B: b2.size };
        const assumptions = ASSUMED(...GROUP_ASSUMPTIONS, "disjoint_subgroups");
        const rdA = newcombeDifference(a1.events, a1.size, b1.events, b1.size, this.work);
        const rdB = newcombeDifference(a2.events, a2.size, b2.events, b2.size, this.work);
        const mover = moverDifference({ estimate: rdA.difference, lower: rdA.lower, upper: rdA.upper },
          { estimate: rdB.difference, lower: rdB.lower, upper: rdB.upper }, this.work);
        this.add({ metric: "difference_of_risk_differences", method: "mover_zou_donner_2008", ...evidence, operands,
          value: round(mover.difference), interval: { lower: round(mover.lower), upper: round(mover.upper), level: 0.95 },
          details: { risk_difference_A: round(rdA.difference), risk_difference_B: round(rdB.difference) }, assumptions });
        const cells = [a1.events, a1.size - a1.events, b1.events, b1.size - b1.events,
          a2.events, a2.size - a2.events, b2.events, b2.size - b2.events];
        if (!allCellsAtLeastTen(this.work, ...cells)) {
          for (const count of this.work.items([a1, b1, a2, b2])) {
            this.refuse("sparse_cells", count.cell, { metric: "ratio_of_risk_ratios" });
            this.refuse("sparse_cells", count.cell, { metric: "ratio_of_odds_ratios" });
          }
          continue;
        }
        for (const [metric, estimate] of this.work.items([["ratio_of_risk_ratios", katzRiskRatio], ["ratio_of_odds_ratios", woolfOddsRatio]] as const)) {
          const first = estimate(a1.events, a1.size, b1.events, b1.size, this.work);
          const secondEstimate = estimate(a2.events, a2.size, b2.events, b2.size, this.work);
          const result = logScaleDifference(first, secondEstimate, this.work);
          this.add({ metric, method: "altman_bland_2003", ...evidence, operands, value: round(result.ratio),
            interval: { lower: round(result.ratioLower), upper: round(result.ratioUpper), level: 0.95 },
            p_value: typedPositive(result.p),
            details: { log_difference: round(result.difference), log_standard_error: round(result.standardError),
              log_interval: [round(result.lower), round(result.upper)],
              estimate_A: round(first.ratio), estimate_B: round(secondEstimate.ratio) }, assumptions });
        }
      }
    }
  }

  /**
   * Categories that markup groups, their counts summed per group. Groups as columns: rows in their own tbody, or under
   * one spanning row label. Groups as rows, the same table turned: columns under one spanning column header (column
   * groups, colgroup, are not read in this build).
   */
  private partitionSums(): void {
    if (this.axis !== "column" && this.axis !== "row") return;
    const turned = this.axis === "row";
    const first = (cell: TableCell) => turned ? cell.column : cell.row;
    const last = (cell: TableCell) => turned ? cell.column + cell.column_span - 1 : cell.row + cell.row_span - 1;
    const rowGroups: Array<{ rows: [number, number]; via: string; label?: TableCell }> = [];
    if (!turned && this.table.body_count >= 2) {
      const bodies = new Map<number, [number, number]>();
      for (const cell of this.work.items(this.table.cells)) {
        if (cell.body === undefined) continue;
        const range = bodies.get(cell.body) ?? [cell.row, cell.row + cell.row_span - 1];
        bodies.set(cell.body, [Math.min(range[0], cell.row), Math.max(range[1], cell.row + cell.row_span - 1)]);
      }
      for (const range of this.work.items(bodies.values())) rowGroups.push({ rows: range, via: "tbody" });
    }
    for (const cell of this.work.items(this.table.cells)) {
      if (!turned && cell.column === 0 && cell.row_span >= 2 && cell.section !== "thead") {
        rowGroups.push({ rows: [cell.row, cell.row + cell.row_span - 1], via: "spanning_row_label", label: cell });
      }
      if (turned && cell.header && cell.column_span >= 2 &&
          this.counts.some(this.work.visit((count) => count.cell.column_headers.some(this.work.visit((index) => index === cell.index))))) {
        rowGroups.push({ rows: [cell.column, cell.column + cell.column_span - 1], via: "spanning_column_header", label: cell });
      }
    }
    for (const group of this.work.items(rowGroups)) {
      const inside = this.counts.filter(this.work.visit((count) => first(count.cell) >= group.rows[0] && last(count.cell) <= group.rows[1]));
      const crossing = this.counts.some(this.work.visit((count) => first(count.cell) <= group.rows[1] && last(count.cell) >= group.rows[0] &&
        (first(count.cell) < group.rows[0] || last(count.cell) > group.rows[1])));
      const byGroup = new Map<string, CountCell[]>();
      for (const count of this.work.items(inside)) appendToGroup(byGroup, count.group, count);
      for (const counts of this.work.items(byGroup.values())) {
        if (counts.length < 2) continue;
        if (crossing) { for (const count of this.work.items(counts)) this.refuse("partition_unestablished", count.cell, { metric: "partition_sum" }); continue; }
        const sizes = new Set(counts.map(this.work.visit((count) => count.size)));
        if (sizes.size > 1) {
          for (const count of this.work.items(counts)) this.refuse("conflicting_denominators", count.cell, { metric: "partition_sum" });
          continue;
        }
        const size = counts[0]!.size;
        const sum = counts.reduce<number>(this.work.visit((total, count) => total + count.events), 0);
        this.add({ metric: "partition_sum", method: "exact_fraction",
          inputs: [...(group.label === undefined ? [] : [this.input(group.label, group.via)]),
            ...counts.flatMap(this.work.visit((count) => count.sizeInputs))],
          operands: { counts: counts.map(this.work.visit((count) => count.events)), group_size: size }, value: sum,
          details: { sum, group_size: size, difference: sum - size, grouped_by: group.via },
          assumptions: ASSUMED("separate_categories_of_one_variable", "one_count_per_person") });
      }
    }
  }
}

function typedRound(value: TypedValue): TypedValue {
  return typeof value === "number" ? round(value) : value;
}

function typedPositive(value: number): TypedValue {
  return Number.isFinite(value) ? Number(value.toPrecision(12)) : typed(value);
}
