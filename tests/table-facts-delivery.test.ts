import { expect, it } from "vitest";
import { tableHandleIndex, tableIndexPage } from "../apps/research-mcp/src/actions/table-facts-delivery.js";
import { buildJatsTableFacts } from "../packages/sources/src/publisher-table-facts.js";
import { jatsArticle, tableWrap, SOURCE } from "./helpers/table-facts-fixtures.js";
import { readJats } from "./helpers/table-facts-acquire.js";

it("packs each quoted cell and warning once, with addressable ids, even across a split row", () => {
  const rows = Array.from({ length: 30 }, (_, i) => [String(i), "木".repeat(85), "1 (80%)"]);
  const document = buildJatsTableFacts(
    jatsArticle({ tables: [tableWrap({ head: [["", "A", "N = 5"]], bodies: [rows] })] }),
    SOURCE
  );
  expect(tableHandleIndex(document, "f".repeat(64))).toBeUndefined();
  const state = tableHandleIndex(document, SOURCE.content_sha256)!;
  let count = 0;
  let splitRow = false;
  const warnings: number[] = [];
  while (state.table < state.tables.length) {
    const page = tableIndexPage(state, 850, count === 0)!;
    expect(Buffer.byteLength(JSON.stringify({ table_facts: page })) + 1).toBeLessThanOrEqual(850);
    const [entry] = page.tables;
    expect(entry!.first_cell).toBe(count);
    const cells = entry!.rows.flat();
    const originals = document.tables[0]!.cells.slice(count, count + cells.length);
    expect(entry!.row_first_cells).toEqual(originals.filter((c, i) => c.row !== originals[i - 1]?.row).map(c => c.index));
    if (count % 3 !== 0) splitRow = true;
    expect(cells.length).toBeGreaterThan(0);
    expect(cells).toEqual(originals.map((c) => c.text));
    count += cells.length;
    warnings.push(...(entry!.warnings ?? []).map((w) => w.cell));
  }
  expect(count).toBe(93);
  expect(splitRow).toBe(true);
  expect(warnings).toEqual(rows.map((_, i) => 5 + i * 3));
});

it("numbers only the cells printed beside a row span or column span", () => {
  const doc = buildJatsTableFacts(jatsArticle({ tables: [tableWrap({
    head: [["Site", { text: "Counts", colspan: 2 }]],
    bodies: [[[{ text: "East", rowspan: 2 }, "17", "37"], ["19", "40"], ["West", "20", "50"]]]
  })] }), SOURCE);
  const state = tableHandleIndex(doc, SOURCE.content_sha256)!;
  expect(tableIndexPage(state, 2_000, true)!.tables[0]).toMatchObject({
    first_cell: 0, row_first_cells: [0, 2, 5, 7],
    rows: [["Site", "Counts"], ["East", "17", "37"], ["19", "40"], ["West", "20", "50"]],
    spans: [[1, 1, 2], [2, 2, 1]]
  });
});

it("adds no fields to a read with no tables", async () => {
  const pages = await readJats(jatsArticle({ tables: [] }), true);
  for (const page of pages) {
    expect(page).not.toHaveProperty("table_facts");
    expect(page).not.toHaveProperty("table_figures");
  }
});

it("makes progress when a long quoted caption and a cell would together exceed an entire page", () => {
  const doc = buildJatsTableFacts(jatsArticle({ tables: [tableWrap({ label: "X", bodies: [[["Y"]]] })] }), SOURCE);
  doc.tables[0]!.label = "\u0001".repeat(4000);
  doc.tables[0]!.cells[0]!.text = "\u0002".repeat(2000);
  const state = tableHandleIndex(doc, SOURCE.content_sha256)!;
  const page = tableIndexPage(state, 33000, true)!;
  expect(page.more_table_cells).toBeUndefined();
  expect(page.tables[0]!.rows[0]![0]).toHaveLength(2000);
});

it("ends the cell index when the next cell cannot fit beside the shortest source segment", () => {
  const doc = buildJatsTableFacts(jatsArticle({ tables: [tableWrap({ bodies: [[["X".repeat(500)]]] })] }), SOURCE);
  const state = tableHandleIndex(doc, SOURCE.content_sha256)!;
  const earlier = tableIndexPage(state, 200, false)!;
  expect(earlier.more_table_cells).toBe(true);
  const last = tableIndexPage(state, 200, false, true)!;
  expect(last.more_table_cells).toBeUndefined();
  expect(last.index_limit).toBe("The remaining cell index exceeds the space available beside a source segment.");
  expect(state.table).toBe(state.tables.length);
});

it("fits a study comparison beside a wide source segment or refuses without consuming its handle", async () => {
  const { createOpenFullTextExecutor } = await import("../apps/research-mcp/src/actions/open-full-text-route.js");
  const { createOpenFullTextHandleStore } =
    await import("../apps/research-mcp/src/actions/open-full-text-handle-store.js");
  const { createHash } = await import("node:crypto");
  const { countedPageBytes, PAGE_BUDGET } = await import("./helpers/table-facts-fixtures.js");
  const store = createOpenFullTextHandleStore();
  const reader = createOpenFullTextExecutor({ store, studyChecksEnabled: true });
  const text = "3 and 3 " + "字".repeat(9992);
  const hash = createHash("sha256").update(text).digest("hex");
  const block_id = "direct_000001_" + hash.slice(0, 12);
  const cursor = { block_index: 1, character_offset: 0, segments_retrieved: 1, exhausted: true };
  for (const width of [350, 399]) {
    const section_path = Array(3).fill("文".repeat(width));
    const document_handle = store.issue(
      {
        source: {
          provider: "direct_candidate",
          primary_identifier: "example",
          canonical_url: "https://example.org/",
          format: "plain_text",
          content_sha256: hash,
          document_completeness: "full_text_with_body",
          identity_verification: "doi_exact"
        },
        blocks: [{ block_id, text, text_sha256: hash, section_path, kind: "paragraph" }],
        section_paths: [section_path]
      },
      cursor,
      undefined,
      undefined,
      true
    );
    const requested = reader.continue({
      document_handle,
      study_checks: {
        source_content_sha256: hash,
        checks: [
          {
            kind: "repeated_count",
            same_basis_verified: true,
            method_verified: true,
            refs: [0, 6].map((start) => ({ block_id, start, printed: "3" }))
          }
        ]
      }
    });
    if (width === 350) {
      const page = await requested;
      expect(page.study_checks!.results[0].outcome).toBe("compatible");
      expect(countedPageBytes(page, false)).toBeLessThanOrEqual(PAGE_BUDGET);
    } else {
      await expect(requested).rejects.toThrow(/space/u);
    }
    expect(store.read(document_handle).cursor).toEqual(cursor);
  }
});
