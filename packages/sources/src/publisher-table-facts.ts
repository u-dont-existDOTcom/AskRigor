import { TableWork, TableWorkLimit } from "./publisher-table-work.js";
import {
  scanHtmlTables, scanJatsTables, jatsArticleTree,
  type FoundTable, type HtmlTableBinding, type TableCell, type TableDiscovery, type TableNote, type TableSourceClass,
} from "./publisher-table-index.js";
import {
  decideDecimalMark, decimalText, isWholeDecimal, numberTokens, PERCENT_SIGNS, readToken,
  type DecimalMarkDecision, type NumberToken,
} from "./publisher-table-numbers.js";
import { TABLE_LIMITS } from "./publisher-table-work.js";

/** Only disagreement outside the rounding band of a printed percentage produces an automatic fact. */
export const TABLE_FACTS_VERSION = "table_facts/2";
export const TABLE_FACT_REASONS = ["article_table_binding_unestablished", "unsupported_table_structure",
  "markup_unavailable", "computation_limit"] as const;
export type TableFactReason = (typeof TABLE_FACT_REASONS)[number];
export const TABLE_STATUSES = ["facts_computed", "no_fact_allowed", "refused", "unavailable", "limit_reached", "failed"] as const;
export type TableStatus = (typeof TABLE_STATUSES)[number];

export const TABLE_FACT_LIMITS = Object.freeze({ factsPerTable: 2_000, factsPerDocument: 20_000, magnitude: 1_000_000_000 });

export interface TableFact {
  metric: "percentage_check";
  cell: number;
  total_cell: number;
  printed: string;
  events: number;
  total: number;
  calculated_percent: number;
}

export interface TableRefusal { table_id: string; reason: TableFactReason; detail?: string }
export interface TableFactsCell {
  index: number;
  row: number;
  column: number;
  row_span?: number;
  column_span?: number;
  text: string;
  header?: true;
  column_headers?: number[];
  row_headers?: number[];
  number_text?: string;
  unreadable_number?: true;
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
  decimal_mark?: DecimalMarkDecision;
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
 * such block, or with its text in more than one block, has no source-block anchor.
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
    return {
      index: cell.index, row: cell.row, column: cell.column,
      ...(cell.row_span > 1 ? { row_span: cell.row_span } : {}),
      ...(cell.column_span > 1 ? { column_span: cell.column_span } : {}),
      text: cell.text,
      ...(cell.header ? { header: true as const } : {}),
      ...(cell.column_headers.length ? { column_headers: cell.column_headers } : {}),
      ...(cell.row_headers.length ? { row_headers: cell.row_headers } : {}),
      ...(cell.number_text !== cell.text ? { number_text: cell.number_text } : {}),
      ...(unsafeNumber(cell) ? { unreadable_number: true as const } : {}),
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
  try {
    base.cells = outputCells(table.cells, work);
    base.decimal_mark = decideDecimalMark(table.cells.map(work.visit(cell => cell.number_text)), work);
    percentageWarnings(table, base, base.decimal_mark, factBudget, work);
    base.status = base.facts.length ? "facts_computed" : "no_fact_allowed";
  } catch (error) {
    if (!(error instanceof TableWorkLimit)) return { ...base, status: "failed", detail: "processing_error", facts: [], cells: [] };
    base.status = "limit_reached";
    base.reason = "computation_limit";
    base.detail = error.detail;
    base.refusals.push({ table_id: table.table_id, reason: base.reason, detail: error.detail });
  }
  return base;
}

// A prefix at the index's clipping boundary cannot establish the entire numeric expression.
function unsafeNumber(cell: TableCell): boolean {
  return cell.unlinked_mark_with_digit || cell.holds_nested_table ||
    Math.max(cell.text.length, cell.number_text.length) >= TABLE_LIMITS.cellTextCharacters;
}

/** A text with each token replaced by "#", spaces removed, and parentheses and percent signs in one form. */
export function tableNumberShape(text: string, tokens: readonly NumberToken[], work: TableWork): string {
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

/** Parse symbolic N=k on associated headers. An ambiguous size disqualifies the header. */
function headerSize(cell: TableCell, decision: DecimalMarkDecision, work: TableWork): number | undefined | null {
  const matches = [...cell.number_text.matchAll(/(?<![\p{L}\p{N}])[Nn]\s*[=＝]\s*/gu)];
  if (!matches.length) return undefined;
  if (unsafeNumber(cell)) return null;
  const tokens = numberTokens(cell.number_text, work);
  const sizes = new Set<number>();
  for (const match of work.items(matches)) {
    const token = tokens.find(work.visit((t) => t.startUnit === match.index + match[0].length));
    if (!token || /^[\p{L}\p{N}/±–−-]/u.test(cell.number_text.slice(token.endUnit))) return null;
    const reading = readToken(token, decision, work);
    if (!("value" in reading) || !isWholeDecimal(reading.value) || reading.value.digits > TABLE_FACT_LIMITS.magnitude)
      return null;
    sizes.add(Number(reading.value.digits));
  }
  return sizes.size === 1 ? [...sizes][0] : null;
}

function percentageWarnings(
  table: FoundTable,
  output: TableFactsTable,
  decision: DecimalMarkDecision,
  budget: number,
  work: TableWork
): void {
  const headers = new Map<number, number | null>();
  for (const cell of work.items(table.cells)) {
    if (!cell.header) continue;
    const size = headerSize(cell, decision, work);
    if (size !== undefined) headers.set(cell.index, size);
  }
  // Cache spanning sample headers whose narrower sized children cover the whole span.
  // This is the only place where a more specific printed total can supersede another one.
  const spanning = { row: new Map<number, boolean>(), column: new Map<number, boolean>() };
  function isSampleHeader(id: number, axis: "row" | "column"): boolean {
    const parent = table.cells[id]!;
    const spanKey = axis === "row" ? "row_span" : "column_span";
    const across = axis === "row" ? "column" : "row";
    const acrossSpan = axis === "row" ? "column_span" : "row_span";
    if (parent[spanKey] < 2) return false;
    const known = spanning[axis].get(id);
    if (known !== undefined) return known;
    const covered = new Uint8Array(parent[spanKey]);
    for (const [childId, size] of work.items(headers)) {
      const child = table.cells[childId]!;
      const start = child[axis] - parent[axis];
      const end = start + child[spanKey];
      if (
        !size ||
        child[across] < parent[across] + parent[acrossSpan] ||
        start < 0 ||
        end > covered.length ||
        child[spanKey] >= covered.length
      )
        continue;
      work.step(child[spanKey]);
      covered.fill(1, start, end);
    }
    const complete = covered.every(Boolean);
    spanning[axis].set(id, complete);
    return complete;
  }
  for (const cell of work.items(table.cells)) {
    if (unsafeNumber(cell) || !/[（(]/u.test(cell.number_text)) continue;
    const tokens = numberTokens(cell.number_text, work);
    const shape = tableNumberShape(cell.number_text, tokens, work);
    if (shape !== "#/#(#%)" && cell.association !== "established") continue;
    const associated = [...cell.column_headers, ...cell.row_headers];
    if (
      shape !== "#(#%)" &&
      shape !== "#/#(#%)" &&
      !(shape === "#(#)" && associated.some(work.visit((i) => /[%٪％]/u.test(table.cells[i]!.number_text))))
    )
      continue;
    const readings = tokens.map(work.visit((token) => readToken(token, decision, work)));
    const values = readings.flatMap((r) => ("value" in r ? [r.value] : []));
    if (values.length !== tokens.length) continue;
    const count = values[0]!;
    const printed = values.at(-1)!;
    if (!isWholeDecimal(count) || count.digits > TABLE_FACT_LIMITS.magnitude) continue;
    let totalCell = cell.index;
    let total: number;
    if (values.length === 3) {
      const denominator = values[1]!;
      if (!isWholeDecimal(denominator) || denominator.digits > TABLE_FACT_LIMITS.magnitude) continue;
      total = Number(denominator.digits);
    } else {
      const mostSpecific = (ids: number[], axis: "column" | "row") => {
        const sized = ids.filter(work.visit((i) => headers.has(i)));
        return sized.length > 1 ? sized.filter(work.visit((i) => !isSampleHeader(i, axis))) : sized;
      };
      const sized = [...mostSpecific(cell.column_headers, "column"), ...mostSpecific(cell.row_headers, "row")];
      const sizes = new Set(sized.map(work.visit((i) => headers.get(i))));
      if (sizes.size !== 1 || !sized.length) continue;
      totalCell = sized[0]!;
      total = headers.get(totalCell) ?? 0;
    }
    if (!total || count.digits > total) continue;
    const p = printed.negative ? -printed.digits : printed.digits;
    const difference = 200n * count.digits * 10n ** BigInt(printed.scale) - 2n * p * BigInt(total);
    if (difference >= -BigInt(total) && difference <= BigInt(total)) continue;
    if (output.facts.length >= budget) throw new TableWorkLimit("facts_per_document");
    if (output.facts.length >= TABLE_FACT_LIMITS.factsPerTable) throw new TableWorkLimit("facts_per_table");
    output.facts.push({
      metric: "percentage_check",
      cell: cell.index,
      total_cell: totalCell,
      events: Number(count.digits),
      total,
      printed: decimalText(printed),
      calculated_percent: Number(((100 * Number(count.digits)) / total).toPrecision(12))
    });
  }
}
