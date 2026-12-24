import { TABLE_FIGURE_GUIDANCE, studyCheckOutput, tableFiguresOutputSchema, type TableFactsDocument, type TableFactsTable } from "@askrigor/sources";
import { z } from "zod";

export { TABLE_FIGURE_GUIDANCE };
const warningSchema = z.object({
  cell: z.number(),
  total_cell: z.number(),
  printed: z.string(),
  events: z.number(),
  total: z.number(),
  calculated_percent: z.number(),
  warning: z.literal("The printed percentage disagrees with the count and stated total.")
});
const tableEntrySchema = z.object({
  table_id: z.string(),
  label: z.string().optional(),
  anchor_block_id: z.string().optional(),
  first_cell: z.number(),
  row_first_cells: z.array(z.number()),
  rows: z.array(z.array(z.string())),
  spans: z.array(z.tuple([z.number(), z.number(), z.number()])).optional(),
  warnings: z.array(warningSchema).optional(),
  limit: z.string().optional()
});
export const tableFactsPageSchema = z
  .object({
    guidance: z.literal(TABLE_FIGURE_GUIDANCE).optional(),
    tables: z.array(tableEntrySchema),
    more_table_cells: z.literal(true).optional(),
    index_limit: z.string().optional()
  })
  .strict();
export type TableFactsPage = z.output<typeof tableFactsPageSchema>;
export const TABLE_FACTS_OUTPUT_SHAPE = {
  table_facts: tableFactsPageSchema.optional(),
  study_checks: studyCheckOutput.optional(),
  table_figures: tableFiguresOutputSchema.optional()
};

type Table = Pick<
  TableFactsTable,
  "table_id" | "label" | "anchor_block_id" | "cells" | "facts" | "decimal_mark" | "detail"
>;
export interface TableFactsHandleState {
  tables: Table[];
  index_limit?: string | undefined;
  table: number;
  cell: number;
  warning: number;
}
export const tableFactsHandleStateSchema: z.ZodType<TableFactsHandleState> = z
  .object({
    // Private, generated from the admitted bytes. The store clones and byte-counts it, and expires it with the source.
    tables: z.array(z.custom<Table>()),
    index_limit: z.string().optional(),
    table: z.number().int().nonnegative(),
    cell: z.number().int().nonnegative(),
    warning: z.number().int().nonnegative()
  })
  .strict();

export function tableHandleIndex(
  doc: TableFactsDocument | undefined,
  hash: string
): TableFactsHandleState | undefined {
  if (!doc || doc.content_sha256 !== hash || (!doc.tables.length && ["complete", "unavailable"].includes(doc.status)))
    return undefined;
  const tables = doc.tables.map(
    ({ table_id, label, caption, anchor_block_id, cells, facts, decimal_mark, detail }) => ({
      table_id,
      label: (label ?? caption)?.slice(0, 160),
      anchor_block_id,
      cells,
      facts,
      decimal_mark,
      detail
    })
  );
  const limit = doc.tables_beyond_limit
    ? `${doc.tables_beyond_limit} tables exceed the index limit.`
    : doc.status === "failed"
      ? "Table indexing failed."
      : doc.status === "incomplete"
        ? "The table index is incomplete."
        : undefined;
  return { tables, table: 0, cell: 0, warning: 0, ...(limit ? { index_limit: limit } : {}) };
}

const bytes = (x: unknown) => Buffer.byteLength(JSON.stringify(x));
/** Pack original cells in row order. The implicit cell ID avoids repeating a locator for every number. */
export function tableIndexPage(
  state: TableFactsHandleState | undefined,
  room: number,
  first: boolean,
  finalAttempt = false
): TableFactsPage | undefined {
  if (!state) return undefined;
  const page: TableFactsPage = {
    tables: [],
    ...(first && state.tables.length ? { guidance: TABLE_FIGURE_GUIDANCE } : {}),
    ...(first && state.index_limit ? { index_limit: state.index_limit } : {})
  };
  if (state.table >= state.tables.length) return page.index_limit ? page : undefined;
  // Include the field name, comma and eventual continuation marker. Account incrementally for rows, spans and warnings.
  let used = bytes({ table_facts: { ...page, more_table_cells: true } }) + 1;
  while (state.table < state.tables.length) {
    const table = state.tables[state.table]!;
    const entry: z.output<typeof tableEntrySchema> = {
      table_id: table.table_id,
      first_cell: state.cell,
      row_first_cells: [],
      rows: [],
      ...(state.cell === 0 && table.label ? { label: table.label } : {}),
      ...(state.cell === 0 && table.anchor_block_id ? { anchor_block_id: table.anchor_block_id } : {}),
      ...(table.detail ? { limit: table.detail } : {})
    };
    const startCost = bytes(entry) + 1;
    if (used + startCost > room) break;
    used += startCost;
    let row = -1;
    while (state.cell < table.cells.length) {
      const cell = table.cells[state.cell]!;
      const fact = table.facts[state.warning];
      const warning =
        fact?.cell === cell.index
          ? {
              cell: fact.cell,
              total_cell: fact.total_cell,
              printed: fact.printed,
              events: fact.events,
              total: fact.total,
              calculated_percent: fact.calculated_percent,
              warning: "The printed percentage disagrees with the count and stated total." as const
            }
          : undefined;
      const span: [number, number, number] | undefined =
        cell.row_span || cell.column_span ? [cell.index, cell.row_span ?? 1, cell.column_span ?? 1] : undefined;
      const cost =
        bytes(cell.text) +
        1 +
        (cell.row === row ? 0 : 2 + bytes(cell.index) + (entry.rows.length ? 1 : 0)) +
        (span ? bytes(span) + (entry.spans ? 1 : 11) : 0) +
        (warning ? bytes(warning) + (entry.warnings ? 1 : 15) : 0);
      if (used + cost > room) break;
      used += cost;
      if (row !== cell.row) {
        row = cell.row;
        entry.row_first_cells.push(cell.index);
        entry.rows.push([]);
      }
      entry.rows.at(-1)!.push(cell.text);
      if (span) (entry.spans ??= []).push(span);
      if (warning) {
        (entry.warnings ??= []).push(warning);
        state.warning++;
      }
      state.cell++;
    }
    if (entry.rows.length || !table.cells.length) page.tables.push(entry);
    if (state.cell < table.cells.length) break;
    state.table++;
    state.cell = 0;
    state.warning = 0;
  }
  if (state.table < state.tables.length) {
    if (!page.tables.length && finalAttempt) {
      state.table = state.tables.length;
      page.index_limit = "The remaining cell index exceeds the space available beside a source segment.";
    } else {
      page.more_table_cells = true;
    }
  }
  return page;
}
