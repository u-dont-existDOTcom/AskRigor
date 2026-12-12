import {
  TABLE_FACT_ASSUMPTIONS,
  TABLE_FACT_METHODS,
  TABLE_FACT_METRICS,
  TABLE_FACT_REASONS,
  TABLE_FACTS_VERSION,
  TABLE_STATUSES,
  type TableFactsDocument,
  type TableFactsTable
} from "@askrigor/sources";
import { z } from "zod";

/**
 * W48 point 5: how a document's table facts reach the reader beside its source text. At acquisition the whole delivery is
 * planned once: page by page, which source segments a page holds and which table entries, facts and refusals go with
 * them. A table's entries become due on the page that completes its source block (a table with no such block: on the
 * last page); what does not fit moves to later source pages. Every byte the field adds is counted inside the same page
 * budget as the source text, so a page with facts holds fewer segments; the text itself, its hashes and what "exhausted"
 * means do not change. No page is added after the last source page, so entries still waiting when the text ends are
 * counted and listed as undelivered (output_budget): whether to add facts-only pages there, or to place such entries
 * earlier, is an open question for the owner (docs/table-facts.md). The plan lives in the document handle's memory only
 * and expires with it.
 */

const sha256Schema = z.string().regex(/^[a-f0-9]{64}$/u);
const typedValueSchema = z.union([
  z.number(),
  z.object({ kind: z.literal("infinite"), sign: z.union([z.literal(1), z.literal(-1)]) }).strict(),
  z.object({ kind: z.literal("undefined") }).strict()
]);
const reasonSchema = z.enum(TABLE_FACT_REASONS);
const statusSchema = z.enum(TABLE_STATUSES);
const statusCountsSchema = z.object(
  Object.fromEntries(TABLE_STATUSES.map((status) => [status, z.number().int().nonnegative()])) as
    Record<(typeof TABLE_STATUSES)[number], z.ZodNumber>
).strict();
const operandSchema = z.union([z.number(), z.string(), z.array(z.number()), z.array(z.string())]);
const assumptionStateSchema = z.enum(["established", "not_established", "contradicted"]);

const tableCellSchema = z.object({
  index: z.number().int().nonnegative(),
  row: z.number().int().nonnegative(),
  column: z.number().int().nonnegative(),
  row_span: z.number().int().positive().optional(),
  column_span: z.number().int().positive().optional(),
  text: z.string(),
  header: z.literal(true).optional(),
  headed_by: z.array(z.number().int().nonnegative()).optional(),
  row_label: z.number().int().nonnegative().optional(),
  footnotes: z.array(z.string()).optional()
}).strict();

const tableWithFactsSchema = z.object({
  table_id: z.string(),
  order: z.number().int().positive(),
  locator: z.string(),
  publisher_id: z.string().optional(),
  label: z.string().optional(),
  caption: z.string().optional(),
  section_path: z.array(z.string()),
  notes: z.array(z.object({ id: z.string().optional(), label: z.string().optional(), text: z.string() }).strict()),
  nested_in: z.string().optional(),
  status: statusSchema,
  reason: reasonSchema.optional(),
  detail: z.string().optional(),
  decimal_mark: z.string().optional(),
  rows: z.number().int().nonnegative(),
  columns: z.number().int().nonnegative(),
  cells: z.array(tableCellSchema),
  cells_omitted: z.literal("output_budget").optional(),
  anchor_block_id: z.string().optional(),
  facts: z.number().int().positive(),
  refusals: z.number().int().nonnegative()
}).strict();

const tableWithoutFactsSchema = tableWithFactsSchema.pick({
  table_id: true, label: true, status: true, reason: true, detail: true, refusals: true
}).extend({ status: statusSchema.exclude(["facts_computed"]) });
const tableEntrySchema = z.union([tableWithoutFactsSchema, tableWithFactsSchema]);

const factSchema = z.object({
  fact_id: z.string(),
  table_id: z.string(),
  metric: z.enum(TABLE_FACT_METRICS),
  method: z.enum(TABLE_FACT_METHODS),
  inputs: z.array(z.object({
    row: z.number().int().nonnegative(),
    column: z.number().int().nonnegative(),
    text: z.string(),
    role: z.string()
  }).strict()),
  operands: z.record(z.string(), operandSchema),
  value: typedValueSchema,
  exact: z.string().optional(),
  interval: z.object({ lower: typedValueSchema, upper: typedValueSchema, level: z.literal(0.95) }).strict().optional(),
  p_value: typedValueSchema.optional(),
  percentage_mismatch_checks: z.array(z.string()).nonempty().optional(),
  details: z.record(z.string(), z.union([operandSchema, z.boolean(), typedValueSchema])).optional(),
  assumptions: z.partialRecord(z.enum(TABLE_FACT_ASSUMPTIONS), assumptionStateSchema)
}).strict();

const refusalSchema = z.object({
  table_id: z.string(),
  reason: reasonSchema,
  metric: z.enum(TABLE_FACT_METRICS).optional(),
  cell_form: z.string().optional(),
  detail: z.string().optional(),
  cells: z.array(z.object({ row: z.number().int().nonnegative(), column: z.number().int().nonnegative() }).strict())
    .optional(),
  more_cells: z.number().int().positive().optional()
}).strict();

const indexEntrySchema = z.object({
  order: z.number().int().positive(),
  label: z.string().optional(),
  status: statusSchema,
  facts: z.number().int().nonnegative(),
  refusals: z.number().int().nonnegative(),
  page: z.number().int().positive().optional(),
  output_budget: z.literal(true).optional()
}).strict();

const undeliveredSchema = z.object({
  table_id: z.string(),
  reason: z.literal("output_budget"),
  table_entry: z.boolean(),
  facts: z.number().int().nonnegative(),
  refusals: z.number().int().nonnegative()
}).strict();

/** The runtime-only table_facts field of one page (version table_facts/1). */
export const tableFactsPageSchema = z.object({
  version: z.literal(TABLE_FACTS_VERSION),
  document: z.object({
    status: z.enum(["complete", "incomplete", "failed", "unavailable"]),
    reason: reasonSchema.optional(),
    failure: z.literal("processing_error").optional(),
    content_sha256: sha256Schema,
    url: z.string(),
    source_class: z.string(),
    format: z.string(),
    tables_found: z.number().int().nonnegative(),
    tables_beyond_limit: z.number().int().nonnegative(),
    statuses: statusCountsSchema,
    facts_total: z.number().int().nonnegative(),
    refusals_total: z.number().int().nonnegative()
  }).strict(),
  delivery: z.object({
    page: z.number().int().positive(),
    pages: z.number().int().positive(),
    tables_delivered: z.number().int().nonnegative(),
    tables_remaining: z.number().int().nonnegative(),
    facts_delivered: z.number().int().nonnegative(),
    facts_remaining: z.number().int().nonnegative(),
    refusals_delivered: z.number().int().nonnegative(),
    refusals_remaining: z.number().int().nonnegative(),
    undeliverable_facts: z.number().int().nonnegative(),
    undeliverable_refusals: z.number().int().nonnegative()
  }).strict(),
  index: z.array(indexEntrySchema).optional(),
  index_more: z.number().int().positive().optional(),
  tables: z.array(tableEntrySchema),
  facts: z.array(factSchema),
  refusals: z.array(refusalSchema),
  undelivered: z.array(undeliveredSchema).optional(),
  undelivered_more: z.object({
    tables: z.number().int().positive(),
    table_entries: z.number().int().nonnegative(),
    facts: z.number().int().nonnegative(),
    refusals: z.number().int().nonnegative()
  }).strict().optional()
}).strict();
export type TableFactsPage = z.output<typeof tableFactsPageSchema>;

/** The runtime-only output shape both open full-text tools add (owner answers 189a and 283a: runtime parser only). */
export const TABLE_FACTS_OUTPUT_SHAPE = { table_facts: tableFactsPageSchema.optional() };

/**
 * The planned pages still to deliver, as the document handle keeps them: each page's field as the JSON text it was
 * checked as (tableFactsPageSchema) when the delivery was planned, so the handle store does not walk every fact again on
 * each continuation.
 */
export const tableFactsHandleStateSchema = z.object({
  pages: z.array(z.object({
    segments: z.number().int().positive(),
    payload: z.string()
  }).strict())
}).strict();
export type TableFactsHandleState = z.output<typeof tableFactsHandleStateSchema>;

/** The index on the first page is at most this many bytes, then "and k more" (index_more). */
export const TABLE_FACTS_INDEX_MAX_BYTES = 2_000;
/** Maximum incremental JSON bytes for the last page's undelivered list and its remainder, together. */
const UNDELIVERED_MAX_BYTES = 2_000;

export interface PlanSegment {
  /** Serialized bytes the segment adds to its page, as the page budget counts them. */
  cost: number;
  block_index: number;
  /** Whether the segment is its block's last. */
  completes_block: boolean;
}

export interface TableFactsPlanInput {
  document: TableFactsDocument;
  /** Block IDs of the source index, in order. */
  block_ids: readonly string[];
  segments: readonly PlanSegment[];
  /** Page budget left for the first page once its other metadata is counted. */
  first_page_budget: number;
  page_budget: number;
}

export interface PlannedPage {
  segments: number;
  payload: TableFactsPage;
}

type TableEntry = z.output<typeof tableEntrySchema>;
type Fact = z.output<typeof factSchema>;
type Refusal = z.output<typeof refusalSchema>;

type Item =
  | { kind: "table"; table: number; bytes: number; value: TableEntry }
  | { kind: "fact"; table: number; bytes: number; value: Fact }
  | { kind: "refusal"; table: number; bytes: number; value: Refusal };

function serializedSize(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), "utf8");
}

function tableEntry(table: TableFactsTable, cellsOmitted: boolean): TableEntry {
  const { facts, refusals, block_text: _blockText, cells, ...rest } = table;
  if (facts.length === 0 && table.status !== "facts_computed") {
    const { table_id, label, status, reason, detail } = table;
    return { table_id, ...(label === undefined ? {} : { label }), status, ...(reason === undefined ? {} : { reason }),
      ...(detail === undefined ? {} : { detail }), refusals: refusals.length };
  }
  return {
    ...rest,
    cells: cellsOmitted ? [] : cells,
    ...(cellsOmitted ? { cells_omitted: "output_budget" as const } : {}),
    facts: facts.length,
    refusals: refusals.length
  };
}

/**
 * Plans every page of a document's delivery. Pages hold at least one source segment each, as today; the plan's segment
 * counts add up to the document's.
 */
export function planTableFactsDelivery(input: TableFactsPlanInput): PlannedPage[] {
  try {
    return planPages(input, input.document);
  } catch (error) {
    // A table whose entries the page schema refuses (a value the arithmetic could not write) fails on its own.
    if (!(error instanceof z.ZodError)) throw error;
    return planPages(input, withInvalidTablesFailed(input.document));
  }
}

function planPages(input: TableFactsPlanInput, document: TableFactsDocument): PlannedPage[] {
  const { segments } = input;
  if (segments.length === 0) throw new Error("A document with no segments has no pages");
  const tables = document.tables;
  const blockPosition = new Map(input.block_ids.map((id, position) => [id, position]));
  const pageCount = segments.length;
  const summary = documentSummary(document);
  const envelope = serializedSize({
    table_facts: emptyPayload(summary, {
      page: pageCount, pages: pageCount,
      tables_delivered: tables.length, tables_remaining: tables.length,
      facts_delivered: document.facts_total, facts_remaining: document.facts_total,
      refusals_delivered: document.refusals_total, refusals_remaining: document.refusals_total,
      undeliverable_facts: document.facts_total, undeliverable_refusals: document.refusals_total
    })
  }) + 1;
  // The first page's index takes at most its reserved room: the entries' limit and "and k more" at their widest.
  const indexReserve = tables.length === 0 ? 0
    : TABLE_FACTS_INDEX_MAX_BYTES + serializedSize({ index: [], index_more: tables.length });

  // The most room an entry can find on a page at or after segment s: a page holds at least one segment, so the best
  // page from s on is one that holds a single segment j >= s, with the page budget less that segment and the envelope.
  const roomFrom = new Array<number>(segments.length + 1).fill(Number.NEGATIVE_INFINITY);
  for (let position = segments.length - 1; position >= 0; position -= 1) {
    const budget = position === 0 ? input.first_page_budget - indexReserve : input.page_budget;
    roomFrom[position] = Math.max(roomFrom[position + 1]!, budget - envelope - segments[position]!.cost);
  }
  // The segment that completes each block: a table's entries are due from there (with no block, from the last one).
  const completingSegment = new Map<number, number>();
  segments.forEach((segment, position) => { if (segment.completes_block) completingSegment.set(segment.block_index, position); });

  // The entries of each table, in order: the table, its facts, its refusals. An entry larger than every page it could
  // go on can never be delivered; a table entry that size is sent without its cells first.
  const undeliverable = new Set<Item>();
  const omittedCells = new Set<number>();
  const dueAtBlock = new Map<number, Item[]>();
  const unanchored: Item[] = [];
  tables.forEach((table, position) => {
    const block = table.anchor_block_id === undefined ? undefined : blockPosition.get(table.anchor_block_id);
    const dueSegment = block === undefined ? undefined : completingSegment.get(block);
    const room = roomFrom[dueSegment ?? segments.length - 1]!;
    let entry = tableEntry(table, false);
    let bytes = serializedSize(entry) + 1;
    if (bytes > room && table.facts.length > 0) {
      entry = tableEntry(table, true);
      bytes = serializedSize(entry) + 1;
      omittedCells.add(position);
    }
    const items: Item[] = [{ kind: "table", table: position, bytes, value: entry }];
    for (const fact of table.facts) items.push({ kind: "fact", table: position, bytes: serializedSize(fact) + 1, value: fact });
    for (const refusal of table.refusals) {
      items.push({ kind: "refusal", table: position, bytes: serializedSize(refusal) + 1, value: refusal });
    }
    for (const item of items) if (item.bytes > room) undeliverable.add(item);
    const deliverable = items.filter((item) => !undeliverable.has(item));
    if (block === undefined || dueSegment === undefined) unanchored.push(...deliverable);
    else dueAtBlock.set(block, [...(dueAtBlock.get(block) ?? []), ...deliverable]);
  });

  const pages: Array<{ segments: number; items: Item[] }> = [];
  const pending: Item[] = [];
  let next = 0;
  let lastReport: LastPageReport = {};
  const reportFor = (items: Iterable<Item>, room: number) =>
    boundedReport(undeliveredList(tables, items, omittedCells), Math.min(UNDELIVERED_MAX_BYTES, room));
  while (next < segments.length) {
    const budget = (pages.length === 0 ? input.first_page_budget - indexReserve : input.page_budget) - envelope;
    const items: Item[] = [];
    let used = 0;
    let count = 0;
    const place = (room: number) => {
      while (pending.length > 0 && used + pending[0]!.bytes <= room) {
        const item = pending.shift()!;
        items.push(item);
        used += item.bytes;
      }
    };
    if (next < segments.length - 1) place(budget - segments[next]!.cost);
    while (next < segments.length) {
      const segment = segments[next]!;
      const last = next === segments.length - 1;
      const due = segment.completes_block ? dueAtBlock.get(segment.block_index) ?? [] : [];
      if (last) {
        const finalItems = [...pending, ...due, ...unanchored];
        const finalBytes = finalItems.reduce((sum, item) => sum + item.bytes, 0);
        const room = budget - used - segment.cost;
        const knownReport = reportFor(undeliverable, UNDELIVERED_MAX_BYTES);
        const allFit = finalBytes + reportBytes(knownReport) <= room;
        if (count > 0 && !allFit) break;
        // The final source segment always fits first. Reserve room for explaining what remains before placing
        // any more entries. A shorter actual list can use less of the reservation.
        const reserve = allFit ? reportBytes(knownReport)
          : reportBytes(reportFor([...undeliverable, ...finalItems], room));
        pending.push(...due, ...unanchored);
        used += segment.cost;
        place(budget - reserve);
        for (const item of pending) undeliverable.add(item);
        lastReport = reportFor(undeliverable, budget - used);
      } else {
        if (count > 0 && used + segment.cost > budget) break;
        used += segment.cost;
        pending.push(...due);
        place(budget);
      }
      count += 1;
      next += 1;
      if (pending.length > 0 && !last) break;
    }
    pages.push({ segments: count, items });
  }
  const pageOfTable = new Map<number, number>();
  pages.forEach((page, position) => {
    for (const item of page.items) if (!pageOfTable.has(item.table)) pageOfTable.set(item.table, position + 1);
  });
  const limitedTables = new Set(omittedCells);
  for (const item of undeliverable) limitedTables.add(item.table);
  const tableBudget = (position: number) => limitedTables.has(position);
  const index = indexEntries(tables, (position) => pageOfTable.get(position), tableBudget);
  const totals = {
    facts: document.tables.reduce((sum, table) => sum + table.facts.length, 0),
    refusals: document.tables.reduce((sum, table) => sum + table.refusals.length, 0)
  };
  const undeliverableFacts = [...undeliverable].filter((item) => item.kind === "fact").length;
  const undeliverableRefusals = [...undeliverable].filter((item) => item.kind === "refusal").length;
  let tablesDelivered = 0;
  let factsDelivered = 0;
  let refusalsDelivered = 0;
  return pages.map((page, position) => {
    const tablesOnPage = page.items.filter((item) => item.kind === "table").map((item) => item.value as TableEntry);
    const factsOnPage = page.items.filter((item) => item.kind === "fact").map((item) => item.value as Fact);
    const refusalsOnPage = page.items.filter((item) => item.kind === "refusal").map((item) => item.value as Refusal);
    tablesDelivered += tablesOnPage.length;
    factsDelivered += factsOnPage.length;
    refusalsDelivered += refusalsOnPage.length;
    const lastOne = position === pages.length - 1;
    const payload: TableFactsPage = {
      ...emptyPayload(summary, {
        page: position + 1,
        pages: pages.length,
        tables_delivered: tablesDelivered,
        tables_remaining: tables.length - tablesDelivered,
        facts_delivered: factsDelivered,
        facts_remaining: totals.facts - factsDelivered,
        refusals_delivered: refusalsDelivered,
        refusals_remaining: totals.refusals - refusalsDelivered,
        undeliverable_facts: undeliverableFacts,
        undeliverable_refusals: undeliverableRefusals
      }),
      ...(position === 0 && tables.length > 0
        ? { index: index.entries, ...(index.more > 0 ? { index_more: index.more } : {}) }
        : {}),
      tables: tablesOnPage,
      facts: factsOnPage,
      refusals: refusalsOnPage,
      ...(lastOne ? lastReport : {})
    };
    return { segments: page.segments, payload: tableFactsPageSchema.parse(payload) };
  });
}

/**
 * The document with every table whose entries this page schema would not accept turned into a failed table (its facts
 * and refusals left out, the counts by status kept adding up), so one table the arithmetic could not write never costs
 * the other tables their facts (6.4).
 */
function withInvalidTablesFailed(document: TableFactsDocument): TableFactsDocument {
  let changed = false;
  const statuses = { ...document.statuses };
  const tables = document.tables.map((table) => {
    const valid = tableEntrySchema.safeParse(tableEntry(table, false)).success &&
      table.facts.every((fact) => factSchema.safeParse(fact).success) &&
      table.refusals.every((refusal) => refusalSchema.safeParse(refusal).success);
    if (valid) return table;
    changed = true;
    statuses[table.status] -= 1;
    statuses.failed += 1;
    const { reason: _reason, decimal_mark: _mark, ...rest } = table;
    return { ...rest, status: "failed" as const, detail: "processing_error", cells: [], facts: [], refusals: [] };
  });
  if (!changed) return document;
  return {
    ...document,
    status: document.status === "complete" ? "incomplete" : document.status,
    statuses,
    facts_total: tables.reduce((sum, table) => sum + table.facts.length, 0),
    refusals_total: tables.reduce((sum, table) => sum + table.refusals.length, 0),
    tables
  };
}

function documentSummary(document: TableFactsDocument): TableFactsPage["document"] {
  return {
    status: document.status,
    ...(document.reason === undefined ? {} : { reason: document.reason }),
    ...(document.failure === undefined ? {} : { failure: document.failure }),
    content_sha256: document.content_sha256,
    url: document.url,
    source_class: document.source_class,
    format: document.format,
    tables_found: document.tables_found,
    tables_beyond_limit: document.tables_beyond_limit,
    statuses: { ...document.statuses },
    facts_total: document.facts_total,
    refusals_total: document.refusals_total
  };
}

function emptyPayload(summary: TableFactsPage["document"], delivery: TableFactsPage["delivery"]): TableFactsPage {
  return { version: TABLE_FACTS_VERSION, document: summary, delivery, tables: [], facts: [], refusals: [] };
}

function indexEntries(
  tables: readonly TableFactsTable[],
  pageOf: (position: number) => number | undefined,
  outputBudget: (position: number) => boolean
): { entries: Array<z.output<typeof indexEntrySchema>>; more: number } {
  const entries: Array<z.output<typeof indexEntrySchema>> = [];
  let bytes = 2;
  for (const [position, table] of tables.entries()) {
    const page = pageOf(position);
    const entry = {
      order: table.order,
      ...(table.label === undefined ? {} : { label: table.label }),
      status: table.status,
      facts: table.facts.length,
      refusals: table.refusals.length,
      ...(page === undefined ? {} : { page }),
      ...(outputBudget(position) ? { output_budget: true as const } : {})
    };
    const size = serializedSize(entry) + (entries.length > 0 ? 1 : 0);
    if (bytes + size > TABLE_FACTS_INDEX_MAX_BYTES) break;
    entries.push(entry);
    bytes += size;
  }
  return { entries, more: tables.length - entries.length };
}

type Undelivered = z.output<typeof undeliveredSchema>;
type LastPageReport = Pick<TableFactsPage, "undelivered" | "undelivered_more">;

function undeliveredList(
  tables: readonly TableFactsTable[],
  items: Iterable<Item>,
  omittedCells: ReadonlySet<number>
): Undelivered[] {
  const counts = tables.map((table): Undelivered => ({
    table_id: table.table_id, reason: "output_budget", table_entry: false, facts: 0, refusals: 0
  }));
  for (const item of items) {
    const entry = counts[item.table]!;
    if (item.kind === "table") entry.table_entry = true;
    else if (item.kind === "fact") entry.facts += 1;
    else entry.refusals += 1;
  }
  return counts.filter((entry, i) => omittedCells.has(i) || entry.table_entry || entry.facts > 0 || entry.refusals > 0);
}

/** Replacing the wrapper braces by a leading comma gives the exact extra bytes in the payload. */
function reportBytes(report: LastPageReport): number {
  return report.undelivered || report.undelivered_more ? serializedSize(report) - 1 : 0;
}

function boundedReport(list: Undelivered[], room: number): LastPageReport {
  if (!list.length) return {};
  if (reportBytes({ undelivered: list }) <= room) return { undelivered: list };
  const more = {
    tables: list.length,
    table_entries: list.reduce((total, row) => total + Number(row.table_entry), 0),
    facts: list.reduce((total, row) => total + row.facts, 0),
    refusals: list.reduce((total, row) => total + row.refusals, 0)
  };
  if (reportBytes({ undelivered_more: more }) > room) return {};
  const entries: Undelivered[] = [];
  for (const row of list) {
    const remainder = {
      tables: more.tables - 1, table_entries: more.table_entries - Number(row.table_entry),
      facts: more.facts - row.facts, refusals: more.refusals - row.refusals
    };
    entries.push(row);
    if (reportBytes({ undelivered: entries, undelivered_more: remainder }) > room) {
      entries.pop();
      break;
    }
    Object.assign(more, remainder);
  }
  return entries.length ? { undelivered: entries, undelivered_more: more } : { undelivered_more: more };
}
