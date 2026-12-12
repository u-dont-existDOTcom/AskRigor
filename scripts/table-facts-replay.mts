/**
 * W48 point 8: table facts on real open-access papers, and the time they add. Not part of `npm run verify` or CI.
 *
 *   npx tsx scripts/table-facts-replay.mts --select
 *     Applies the committed rule in scripts/table-facts-replay-papers.json through Europe PMC's free search and writes
 *     the list of PMC numbers into that file. Run it once, and commit the list, before any replay.
 *   npx tsx scripts/table-facts-replay.mts
 *     Replays the committed list: each paper is fetched once through the existing Europe PMC route (free, no key, at
 *     most one request a second) and read twice from the same bytes, through the real acquire and continue chain, with
 *     the facts off and on.
 *   npx tsx scripts/table-facts-replay.mts --synthetic [--pairs 30]
 *     The same measurement on invented papers only, with no network (points 8.3 and 8.5). Its times are times on
 *     invented papers on this machine, never production times.
 *
 * It prints only PMC numbers, counts, reason codes, bytes, pages and times: nothing from a paper's text.
 */
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { okEnvelope } from "@askrigor/contracts";

import { createOpenFullTextHandleStore } from "../apps/research-mcp/src/actions/open-full-text-handle-store.js";
import { createOpenFullTextExecutor } from "../apps/research-mcp/src/actions/open-full-text-route.js";
import { fetchEuropePmcFullText } from "../packages/sources/src/europe-pmc-full-text.js";
import { searchEuropePmc } from "../packages/sources/src/europe-pmc.js";
import { acquireOpenFullText } from "../packages/sources/src/open-full-text.js";
import { buildJatsTableFacts, TABLE_FACT_REASONS, TABLE_STATUSES } from "../packages/sources/src/publisher-table-facts.js";
import { TableWork } from "../packages/sources/src/publisher-table-work.js";
import { discoverJatsTables, jatsArticleTree } from "../packages/sources/src/publisher-table-index.js";
import { decideDecimalMark, isWholeDecimal, numberTokens, readToken } from "../packages/sources/src/publisher-table-numbers.js";
import { type Cell, jatsArticle, tableWrap } from "../tests/helpers/table-facts-fixtures.js";

export const PAPER_LIST = new URL("./table-facts-replay-papers.json", import.meta.url);

type FullTextEnvelope = Awaited<ReturnType<typeof fetchEuropePmcFullText>>;

/** Refusals that are only given once a cell's role was established by a symbol of point 3.2. */
const AFTER_A_ROLE = new Set(["denominator_unavailable", "conflicting_denominators", "invalid_count",
  "ambiguous_cell_association", "comparison_unestablished", "ordered_axis_unestablished", "group_limit",
  "boundary_counts", "sparse_cells", "partition_unestablished"]);

export interface PaperMeasure {
  id: string;
  tables_found: number;
  statuses: Record<string, number>;
  tables_with_a_role: number;
  tables_with_a_fact: number;
  tables_with_whole_number_counts: number;
  count_tables_with_a_fact: number;
  facts: number;
  refusals_by_reason: Record<string, number>;
  header_symbols: Record<string, number>;
  bytes_off: number;
  bytes_on: number;
  pages_off: number;
  pages_on: number;
  handle_state_bytes: number;
  added_ms: number[];
  outbound_calls_added: number;
}

const HEADER_SYMBOLS: Array<[string, (text: string) => boolean]> = [
  ["N = k or n = k", (text) => /(?<![\p{L}\p{N}])[Nn]\s*[=＝]\s*\p{Nd}/u.test(text)],
  ["n (%)", (text) => /(?<![\p{L}\p{N}])n\s*[(（]\s*[%٪％]\s*[)）]/u.test(text)],
  ["percent sign", (text) => /[%٪％]/u.test(text)],
  ["exactly n or N", (text) => text.trim() === "n" || text.trim() === "N"],
];

/** Reads one paper through the real executor, facts off and on, from the same fetched bytes. */
export async function measurePaper(id: string, envelope: FullTextEnvelope, pairs = 1): Promise<PaperMeasure> {
  const article = envelope.data as { pmcid: string; doi?: string; title?: string };
  const runtime = {
    searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
      pagination: { exhausted: true }, returned: 1, accessStatus: "complete",
      data: [{ source: "PMC", id: article.pmcid, pmcid: article.pmcid,
        ...(article.title === undefined ? {} : { title: article.title }) }] }) as Awaited<ReturnType<typeof searchEuropePmc>>,
    fetchEuropePmcFullText: async () => envelope,
  };
  const executor = createOpenFullTextExecutor({
    store: createOpenFullTextHandleStore({ maxEntries: 8 }),
    acquire: (input, _config, injected) => acquireOpenFullText(input, undefined, { ...runtime, ...injected }),
    tableFactsSwitchOn: () => true,
  });
  const read = async (on: boolean) => {
    const outputs: unknown[] = [];
    let calls = 0;
    const fetchBefore = globalThis.fetch;
    globalThis.fetch = async () => {
      calls += 1;
      throw new Error("A reading of the fetched bytes requested network access");
    };
    const started = performance.now();
    try {
      const first = await executor.acquire({ pmcid: article.pmcid }, on ? { tableFacts: true } : undefined) as
        { coverage_receipt?: { document_handle: string; exhausted: boolean } };
      outputs.push(first);
      let last = first;
      while (last.coverage_receipt !== undefined && !last.coverage_receipt.exhausted) {
        last = await executor.continue({ document_handle: first.coverage_receipt!.document_handle }) as typeof first;
        outputs.push(last);
      }
      if (calls !== 0 || !last.coverage_receipt?.exhausted || on !== ("table_facts" in first)) {
        throw new Error(`${id}: incomplete replay reading (table facts ${on ? "on" : "off"}, extra requests ${calls})`);
      }
    } finally {
      globalThis.fetch = fetchBefore;
    }
    return { ms: performance.now() - started, outputs, calls };
  };
  const added: number[] = [];
  let off = await read(false);
  let on = await read(true);
  for (let pair = 0; pair < pairs; pair += 1) {
    // Alternate the order so neither reading always runs warm.
    if (pair % 2 === 0) { off = await read(false); on = await read(true); } else { on = await read(true); off = await read(false); }
    added.push(on.ms - off.ms);
  }
  const pagesOn = on.outputs as Array<{ table_facts?: { facts: unknown[]; tables: Array<{ table_id: string }> } }>;
  const handleState = pagesOn.slice(1).reduce((sum, page) =>
    sum + Buffer.byteLength(JSON.stringify(page.table_facts ?? null), "utf8"), 0);
  const xml = (envelope.data as { xml: string }).xml;
  const facts = buildJatsTableFacts(xml, { content_sha256: "0".repeat(64), url: "replay", source_class: "repository",
    format: "jats_xml" });
  const refusalsByReason: Record<string, number> = {};
  const headerSymbols: Record<string, number> = Object.fromEntries(HEADER_SYMBOLS.map(([name]) => [name, 0]));
  let withRole = 0;
  let withFact = 0;
  let withCounts = 0;
  let countTablesWithFact = 0;
  const inventoryWork = new TableWork();
  for (const table of facts.tables) {
    for (const refusal of table.refusals) refusalsByReason[refusal.reason] = (refusalsByReason[refusal.reason] ?? 0) + 1;
    if (table.facts.length > 0) withFact += 1;
    if (table.facts.length > 0 || table.refusals.some((refusal) => AFTER_A_ROLE.has(refusal.reason))) withRole += 1;
    for (const cell of table.cells) {
      if (cell.header !== true) continue;
      for (const [name, test] of HEADER_SYMBOLS) if (test(cell.text)) headerSymbols[name]! += 1;
    }
    const decision = decideDecimalMark(table.cells.map((cell) => cell.text), inventoryWork);
    if (table.cells.some((cell) => cell.header !== true && numberTokens(cell.text, inventoryWork).some((token) => {
      const reading = readToken(token, decision, inventoryWork);
      return "value" in reading && isWholeDecimal(reading.value);
    }))) {
      withCounts += 1;
      if (table.facts.length > 0) countTablesWithFact += 1;
    }
  }
  const bytes = (outputs: unknown[]) => outputs.reduce<number>((sum, output) =>
    sum + Buffer.byteLength(JSON.stringify(output), "utf8"), 0);
  return {
    id,
    tables_found: facts.tables_found,
    statuses: Object.fromEntries(TABLE_STATUSES.map((status) => [status, facts.statuses[status]])),
    tables_with_a_role: withRole,
    tables_with_a_fact: withFact,
    tables_with_whole_number_counts: withCounts,
    count_tables_with_a_fact: countTablesWithFact,
    facts: facts.facts_total,
    refusals_by_reason: Object.fromEntries(TABLE_FACT_REASONS.filter((reason) => refusalsByReason[reason] !== undefined)
      .map((reason) => [reason, refusalsByReason[reason]!])),
    header_symbols: headerSymbols,
    bytes_off: bytes(off.outputs),
    bytes_on: bytes(on.outputs),
    pages_off: off.outputs.length,
    pages_on: on.outputs.length,
    handle_state_bytes: handleState,
    added_ms: added,
    outbound_calls_added: on.calls - off.calls,
  };
}

function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return Number.NaN;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))]!;
}

export function summarize(measures: PaperMeasure[]) {
  const all = measures.flatMap((measure) => measure.added_ms);
  const sum = (pick: (measure: PaperMeasure) => number) => measures.reduce((total, measure) => total + pick(measure), 0);
  const reasons: Record<string, number> = {};
  const symbols: Record<string, number> = {};
  for (const measure of measures) {
    for (const [reason, count] of Object.entries(measure.refusals_by_reason)) reasons[reason] = (reasons[reason] ?? 0) + count;
    for (const [symbol, count] of Object.entries(measure.header_symbols)) symbols[symbol] = (symbols[symbol] ?? 0) + count;
  }
  const withCounts = sum((measure) => measure.tables_with_whole_number_counts);
  const withFact = sum((measure) => measure.count_tables_with_a_fact);
  return {
    papers: measures.length,
    tables_found: sum((measure) => measure.tables_found),
    tables_with_a_role: sum((measure) => measure.tables_with_a_role),
    tables_with_a_fact: sum((measure) => measure.tables_with_a_fact),
    tables_with_whole_number_counts: withCounts,
    count_tables_with_a_fact: withFact,
    refusals_by_reason: Object.fromEntries(Object.entries(reasons).sort((a, b) => b[1] - a[1])),
    header_symbols: symbols,
    bytes_added: sum((measure) => measure.bytes_on - measure.bytes_off),
    pages_added: sum((measure) => measure.pages_on - measure.pages_off),
    added_ms: { median: round(quantile(all, 0.5)), p95: round(quantile(all, 0.95)), max: round(Math.max(...all)) },
    outbound_calls_added: sum((measure) => measure.outbound_calls_added),
    model_calls_added: 0,
    // Point 8.4: fewer than one table in four that holds whole-number counts with any fact asks for an answer.
    needs_answer: withCounts > 0 && withFact * 4 < withCounts,
  };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Invented papers for point 8.5: every number made up. */
export function syntheticPapers(): Array<{ id: string; xml: string }> {
  const ordinary = (label: string) => tableWrap({ label, caption: `Synthetic outcomes ${label}.`,
    head: [["", { text: "All (N = 286)", colspan: 2 }], ["", "Group A (N = 137)", "Group B (N = 149)"], ["", "n (%)", "n (%)"]],
    bodies: [[["Outcome one", "37 (27.0)", "19 (12.8)"], ["Outcome two", "27 (19.7)", "22 (14.8)"],
      ["Outcome three", "11 (8.0)", "9 (6.0)"]]] });
  const merged = tableWrap({ label: "Table M", head: [
    ["", { text: "Subgroup one", colspan: 2 }, { text: "Subgroup two", colspan: 2 }],
    ["", "Group A (N = 137)", "Group B (N = 149)", "Group A (N = 131)", "Group B (N = 139)"]],
  bodies: [[[{ text: "Events", rowspan: 2 }, "37 (27.0%)", "19 (12.8%)", "26 (19.8%)", "21 (15.1%)"],
    ["37 (27.0%)", "19 (12.8%)", "26 (19.8%)", "21 (15.1%)"]]] });
  const large: Cell[][] = Array.from({ length: 420 }, (_, row) =>
    [`Row ${row + 1}`, `${(row % 50) + 1}/137`, `${(row % 40) + 1}/149`, `${(row % 30) + 1}/141`]);
  const largeTable = tableWrap({ label: "Table L", head: [["", "Group A", "Group B", "Group C"]], bodies: [large] });
  const exactTrend = tableWrap({ label: "Table E", head: [["", "0 mg (N = 5)", "1 mg (N = 5)", "2 mg (N = 5)"]],
    bodies: [[["Events", "0 (0.0%)", "1 (20.0%)", "4 (80.0%)"]]] });
  const limitTrend = tableWrap({ label: "Table W", head: [["", "0 mg (N = 6)", "5 mg (N = 2417)", "10 mg (N = 2431)",
    "20 mg (N = 2459)"]], bodies: [[["Events", "0 (0.0%)", "1208 (50.0%)", "1215 (50.0%)", "1229 (50.0%)"]]] });
  const wide = tableWrap({ label: "Table X", bodies: [[Array.from({ length: 501 }, (_, column) => `${column}`)]] });
  return [
    { id: "no tables", xml: jatsArticle({ tables: [], bodyRepeat: 2 }) },
    { id: "several ordinary tables", xml: jatsArticle({ tables: ["Table 1", "Table 2", "Table 3", "Table 4"].map(ordinary), bodyRepeat: 2 }) },
    { id: "merged headers", xml: jatsArticle({ tables: [merged], bodyRepeat: 2 }) },
    { id: "many tables", xml: jatsArticle({ tables: Array.from({ length: 60 }, (_, index) => ordinary(`Table ${index + 1}`)), bodyRepeat: 2 }) },
    { id: "one large table", xml: jatsArticle({ tables: [largeTable], bodyRepeat: 2 }) },
    { id: "small-count exact trend", xml: jatsArticle({ tables: [exactTrend], bodyRepeat: 2 }) },
    { id: "limit case", xml: jatsArticle({ tables: [limitTrend, wide, ...Array.from({ length: 320 }, () =>
      tableWrap({ head: [["", "A"]], bodies: [[["x", "1"]]] }))], bodyRepeat: 2 }) },
  ];
}

/** The fetched envelope of an invented paper, through the real Europe PMC parser, with no network. */
export async function syntheticEnvelope(xml: string): Promise<FullTextEnvelope> {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(xml)) as typeof fetch;
  try {
    return await fetchEuropePmcFullText("PMC1234567");
  } finally {
    globalThis.fetch = original;
  }
}

interface PaperList {
  rule: { written: string; searches: string[]; per_search: number; languages: string[]; per_language: number; filters: string };
  selection_status?: string;
  papers: Array<{ pmcid: string; selected_by: string }>;
  shortfalls?: string[];
}

let lastRequest = 0;
async function paced<T>(call: () => Promise<T>): Promise<T> {
  const wait = lastRequest + 1_000 - Date.now();
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
  lastRequest = Date.now();
  return call();
}

async function readReplayPaper(pmcid: string): Promise<FullTextEnvelope> {
  // The offline replay can wait longer for the first byte than an interactive tool call.
  const options = { timeoutMs: 90_000 };
  let envelope = await fetchEuropePmcFullText(pmcid, options);
  for (let retry = 1; retry <= 2 && envelope.error?.retryable; retry += 1) {
    console.log(JSON.stringify({ id: pmcid, retry, reason: envelope.error.code }));
    envelope = await fetchEuropePmcFullText(pmcid, options);
  }
  return envelope;
}

/** Applies the committed rule: for each search, then each language, the first papers in Europe PMC's default order. */
export async function select(listFile = PAPER_LIST): Promise<void> {
  const list = JSON.parse(await readFile(listFile, "utf8")) as PaperList;
  if (list.papers.length > 0) throw new Error("The list is already selected; a new list needs a new rule.");
  const papers: PaperList["papers"] = [];
  const shortfalls: string[] = [];
  const take = async (query: string, count: number, label: string) => {
    let found = 0;
    let cursor: string | undefined;
    for (let page = 0; page < 10 && found < count; page += 1) {
      const result = await searchEuropePmc({ query: `(${query}) AND ${list.rule.filters}`, pageSize: 25,
        ...(cursor === undefined ? {} : { cursor }) });
      if (result.access_status !== "complete") throw new Error(`${label}: ${result.error?.code ?? result.access_status}`);
      for (const record of result.data) {
        if (found >= count) break;
        const pmcid = record.pmcid?.toUpperCase();
        if (pmcid === undefined || papers.some((paper) => paper.pmcid === pmcid)) continue;
        const envelope = await readReplayPaper(pmcid);
        if (envelope.access_status === "partial" || envelope.access_status === "not_found") continue;
        if (envelope.access_status !== "complete" || typeof envelope.data.xml !== "string" ||
          typeof envelope.data.content_sha256 !== "string") {
          throw new Error(`${pmcid}: ${envelope.error?.code ?? envelope.access_status}`);
        }
        const work = new TableWork();
        const article = jatsArticleTree(envelope.data.xml, work);
        if (discoverJatsTables(article, envelope.data.content_sha256, work).tables.length === 0) continue;
        papers.push({ pmcid, selected_by: label });
        console.log(JSON.stringify({ id: pmcid, selected: papers.length }));
        found += 1;
      }
      cursor = (result.pagination as { next_cursor?: string }).next_cursor;
      if (cursor === undefined) break;
    }
    if (found < count && cursor !== undefined) throw new Error(`${label}: selection page limit reached`);
    if (found < count) shortfalls.push(`${label}: ${found} of ${count}`);
    console.log(JSON.stringify({ selected_by: label, selected: found }));
  };
  for (const search of list.rule.searches) await take(`"${search}"`, list.rule.per_search, search);
  for (const language of list.rule.languages) await take(`LANG:${language}`, list.rule.per_language, `LANG:${language}`);
  await writeFile(listFile, `${JSON.stringify({ ...list, selection_status: `selected by --select at ${new Date().toISOString()}`,
    papers, ...(shortfalls.length === 0 ? {} : { shortfalls }) }, null, 2)}\n`);
  console.log(JSON.stringify({ selected: papers.length, shortfalls }));
}

async function replay(): Promise<void> {
  const list = JSON.parse(await readFile(PAPER_LIST, "utf8")) as PaperList;
  if (list.papers.length === 0) throw new Error("No paper is selected yet: run --select first, and commit the list.");
  const measures: PaperMeasure[] = [];
  for (const paper of list.papers) {
    const envelope = await readReplayPaper(paper.pmcid);
    if (envelope.access_status !== "complete") {
      console.log(JSON.stringify({ id: paper.pmcid, skipped: envelope.access_status }));
      continue;
    }
    const measure = await measurePaper(paper.pmcid, envelope, 5);
    measures.push(measure);
    console.log(JSON.stringify(measure));
  }
  console.log(JSON.stringify({ summary: summarize(measures) }));
}

async function synthetic(pairs: number): Promise<void> {
  const measures: PaperMeasure[] = [];
  for (const paper of syntheticPapers()) {
    const envelope = await syntheticEnvelope(paper.xml);
    await measurePaper(paper.id, envelope, 3); // warm-up
    const before = process.memoryUsage().heapUsed;
    const measure = await measurePaper(paper.id, envelope, pairs);
    measures.push(measure);
    const { added_ms: added, ...counts } = measure;
    console.log(JSON.stringify({ ...counts, added_ms: { median: round(quantile(added, 0.5)),
      p95: round(quantile(added, 0.95)), max: round(Math.max(...added)) },
    heap_delta_bytes: process.memoryUsage().heapUsed - before }));
  }
  console.log(JSON.stringify({ summary: summarize(measures), note: "invented papers on this machine; not production times" }));
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const pairsAt = process.argv.indexOf("--pairs");
  const pairs = pairsAt > 0 ? Number(process.argv[pairsAt + 1]) : 30;
  if (process.argv.includes("--synthetic")) await synthetic(Number.isInteger(pairs) && pairs > 0 ? pairs : 30);
  else {
    // Pace each actual provider request, including retries inside the free route.
    const fetch = globalThis.fetch;
    globalThis.fetch = (...args) => paced(() => fetch(...args));
    try {
      if (process.argv.includes("--select")) await select();
      else await replay();
    } finally {
      globalThis.fetch = fetch;
    }
  }
}
