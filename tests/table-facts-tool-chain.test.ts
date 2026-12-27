import { withoutGuidanceField } from "../apps/research-mcp/src/tool-result.js";
/**
 * W48 point 7, fixture I: table facts through the real tool chain (mocked Europe PMC responses), and point 6's switch.
 * Every article and table is invented.
 */
import { readFile } from "node:fs/promises";
import { okEnvelope } from "@askrigor/contracts";
import {
  InMemoryResearchContributorAccessStore,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchContributorAccessService
} from "@askrigor/evidence-repository";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { acquireOpenFullText as actualAcquire } from "../packages/sources/src/open-full-text.js";
import { buildHtmlTableFacts, buildJatsTableFacts } from "../packages/sources/src/publisher-table-facts.js";
import {
  FROZEN_TOOL_LIST_SURFACES, frozenSurfaceServer, frozenToolListPath, servedToolList
} from "../scripts/freeze-tool-lists.mts";
import { tableFactsModeFromEnv } from "../apps/research-mcp/src/config.js";
import { STUDY_METHOD_AUDIT_DOMAINS } from "../apps/research-mcp/src/index.js";
import { communitySkipCaveat } from "../apps/research-mcp/src/research-finalization-gate.js";
import { researchTrialWindows } from "../apps/research-mcp/src/research-trial.js";
import { withSourceReading } from "./helpers/source-reading.js";
import { syntheticArticleText } from "./helpers/synthetic-full-text.js";
import {
  type Cell, countedPageBytes, htmlFromTableWrap, htmlPage, jatsArticle, PAGE_BUDGET, tableWrap
} from "./helpers/table-facts-fixtures.js";

const acquire = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async (importOriginal) => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(), acquireOpenFullText: acquire
}));
vi.mock("../packages/sources/src/publisher-table-facts.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../packages/sources/src/publisher-table-facts.js")>();
  return { ...actual, buildJatsTableFacts: vi.fn(actual.buildJatsTableFacts),
    buildHtmlTableFacts: vi.fn(actual.buildHtmlTableFacts) };
});
const { createAskRigorServer } = await import("../apps/research-mcp/src/server.js");

const DEV = "auth0|table-facts-dev";
const OTHER = "auth0|table-facts-other";
const AGREEMENT = {
  noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true,
  prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true,
  paidPrivateAlternativeAcknowledged: true
} as const;
const parser = vi.mocked(buildJatsTableFacts);
const htmlParser = vi.mocked(buildHtmlTableFacts);

interface Page {
  blocks: Array<{ block_id: string; segment_number: number; text: string; source_block_text_sha256: string }>;
  coverage_receipt: { document_handle: string; exhausted: boolean; source_content_sha256: string;
    source_block_count: number; source_segment_count: number };
  table_facts?: import("../apps/research-mcp/src/actions/table-facts-delivery.js").TableFactsPage;
}

let service: ResearchContributorAccessService;
let servers: Array<{ close(): Promise<void> }> = [];

beforeEach(async () => {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "table-facts-test-secret-0123456789abcdef");
  vi.stubEnv("ASKRIGOR_TABLE_FACTS", "dev");
  service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: Buffer.alloc(32, 9) });
  await service.acceptFreeContributor(DEV, AGREEMENT);
  await service.acceptFreeContributor(OTHER, AGREEMENT);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject(DEV));
  acquire.mockReset();
  parser.mockClear();
  htmlParser.mockClear();
});
afterEach(async () => {
  for (const server of servers) await server.close();
  servers = [];
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function connect(subject: string | undefined) {
  const server = createAskRigorServer("standard", { researchContributorAccessService: service });
  const client = new Client({ name: "table-facts-test", version: "1" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  if (subject !== undefined) {
    const send = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => send(message, { ...options, authInfo: {
      token: "synthetic-token", clientId: "synthetic-client", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 600, extra: { subject }
    } });
  }
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  servers.push(client, server);
  return client;
}

function serve(xml: string, failing = false) {
  vi.stubGlobal("fetch", vi.fn(async () => failing ? new Response("unavailable", { status: 503 }) : new Response(xml)));
  acquire.mockImplementation((input, config, runtime) => actualAcquire(input, config, {
    searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
      pagination: { exhausted: true }, returned: 0, accessStatus: "complete", data: [] }),
    ...runtime
  }));
}

const HTML_URL = "https://journal.example.org/articles/synthetic-table-facts";
/** An admitted HTML copy (or supplied text) instead of Europe PMC's JATS: no PMCID, so the candidate route reads it. */
function serveCandidate(html: string) {
  const unexpectedFetch = vi.fn(async () => { throw new Error("No real fetch is allowed in this fixture"); });
  vi.stubGlobal("fetch", unexpectedFetch);
  const resolveUnpaywall = vi.fn(async (doi: string) => okEnvelope({
    provider: "unpaywall", recordType: "unpaywall_open_access", primaryIdentifier: doi,
    pagination: { exhausted: true }, returned: 1, accessStatus: "metadata_only",
    data: { doi, is_oa: false, oa_status: "closed",
      full_text_lead_status: "no_open_location_found" as const, oa_locations: [] }
  }));
  acquire.mockImplementation((input, config, runtime) => actualAcquire(input, config, {
    searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
      pagination: { exhausted: true }, returned: 1, accessStatus: "complete", data: [{ source: "MED", id: "9990003",
        pmid: "9990003", doi: "10.1234/table.facts", title: "Synthetic table facts study", authors: ["Fixtureauthor A"],
        year: "2026" }] }),
    candidateRuntime: { fetchDocument: async (url: string) => ({ finalUrl: url, contentType: "text/html",
      bytes: new TextEncoder().encode(html) }) },
    ...runtime,
    unpaywallRuntime: { ...runtime?.unpaywallRuntime, resolve: resolveUnpaywall }
  }));
  return { unexpectedFetch, resolveUnpaywall };
}

async function readAll(client: Client, chatgpt = true): Promise<{ pages: Page[]; results: CallToolResult[] }> {
  const meta = chatgpt ? { _meta: { "openai/test": true } } : {};
  const first = await client.callTool({ name: "acquire_open_full_text", arguments: { pmcid: "PMC1234567" }, ...meta }) as CallToolResult;
  expect(first.isError).not.toBe(true);
  const results = [first];
  const pages = [first.structuredContent as unknown as Page];
  while (!pages[pages.length - 1]!.coverage_receipt.exhausted) {
    const next = await client.callTool({ name: "continue_open_full_text",
      arguments: { document_handle: pages[0]!.coverage_receipt.document_handle }, ...meta }) as CallToolResult;
    expect(next.isError).not.toBe(true);
    results.push(next);
    pages.push(next.structuredContent as unknown as Page);
  }
  return { pages, results };
}

const twoGroups = (label: string): string => tableWrap({ label, caption: `Synthetic outcomes ${label}.`,
  head: [["", { text: "All (N = 286)", colspan: 2 }], ["", "Group A (N = 137)", "Group B (N = 149)"], ["", "n (%)", "n (%)"]],
  bodies: [[["Outcome one", "37 (27.0)", "19 (12.8)"], ["Outcome two", "28 (20.4)", "23 (15.4)"]]] });
const trendTable = tableWrap({ label: "Table T", head: [["", "0 mg (N = 71)", "10 mg (N = 71)", "20 mg (N = 71)"]],
  bodies: [[["Events", "11 (15.5%)", "22 (31.0%)", "33 (46.5%)"]]] });
const article = jatsArticle({ tables: [twoGroups("Table 1"), trendTable] });
/** The JSON copy of a result's structured content that a text-only client reads. */
const jsonCopy = (result: CallToolResult): unknown => JSON.parse(result.content
  .filter((block) => block.type === "text").map((block) => block.text).find((text) => text.startsWith("{"))!);
const sourceText = (pages: Page[]) => pages.flatMap((page) => page.blocks.map((block) =>
  [block.block_id, block.segment_number, block.text, block.source_block_text_sha256]));

describe("fixture I, the real tool chain", () => {
  it("shows the same cell index to a dev account in structured and text results", async () => {
    serve(article);
    const { pages, results } = await readAll(await connect(DEV), false);
    expect(pages[0]!.table_facts!.tables.map(t => t.anchor_block_id)).toEqual([expect.stringMatching(/^jats_/u),expect.stringMatching(/^jats_/u)]);
    expect(pages.flatMap(p => p.table_facts?.tables.flatMap(t => t.warnings ?? []) ?? [])).toEqual([]);
    expect(acquire.mock.calls[0]![2]).toEqual({ tableFacts: true, budget: expect.anything() });
    expect(parser).toHaveBeenCalledTimes(1);
    for (const result of results) expect(jsonCopy(result)).toEqual(withoutGuidanceField(result.structuredContent!));
  });

  it("with the switch off, gives today's bytes and never calls the parser", async () => {
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "off");
    serve(article);
    const off = await readAll(await connect(DEV));
    expect(parser).not.toHaveBeenCalled();
    expect(acquire.mock.calls[0]![2]).toEqual({ budget: expect.anything() });
    expect(off.results[0]!.structuredContent?.access_boundary).toContain("Route times:");
    expect(JSON.stringify(off.results)).not.toContain("table_facts");
    // The same call with no account at all: identical except the handle, receipt and W208 measured route times.
    serve(article);
    const anonymous = await readAll(await connect(undefined));
    const scrub = (results: CallToolResult[]) => JSON.stringify(results)
      // The handle and the signed receipt (its time and signature) differ between any two calls.
      .replace(/aft1_[A-Za-z0-9_-]{32}/gu, "HANDLE").replace(/rr1~[^"\\\s]+/gu, "RECEIPT")
      .replace(/\d+ ms/gu, "ELAPSED ms");
    expect(scrub(off.results)).toBe(scrub(anonymous.results));
  });

  it("leaves the method audit's and the final check's results unchanged", async () => {
    // The same reading, audit and final check with the switch off and on: only the handle, the signed receipts and the
    // page's own table_facts field may differ.
    const run = async (mode: string) => {
      vi.stubEnv("ASKRIGOR_TABLE_FACTS", mode);
      serve(article);
      const client = await connect(DEV);
      const { pages, results } = await readAll(client);
      const first = results[0]!.structuredContent as unknown as Page & { source: { primary_identifier: string } };
      expect(first.table_facts !== undefined).toBe(mode === "dev");
      const evidence = [pages[0]!.blocks[0]!.block_id];
      const program = (name: string) => ({ name, components: ["component described in the source"],
        dose_or_intensity: "described in the source", frequency: "described in the source",
        duration: "described in the source", supervision: "described in the source",
        adherence: "measured as described in the source", co_interventions: [], care_stage: "nonsurgical" });
      const validated = await client.callTool({ name: "validate_study_method_audit", arguments: {
        document_handle: first.coverage_receipt.document_handle,
        audit: {
          source_primary_identifier: first.source.primary_identifier,
          source_content_sha256: first.coverage_receipt.source_content_sha256,
          design_label: "parallel group comparison",
          design_capability_statement: "The design label does not establish reliability; implementation and analysis remain separately audited.",
          population_and_stage: "The exact enrolled population and baseline stage described in the full text.",
          intervention_program: program("specified intervention program"),
          comparator_program: program("specified comparator program"),
          outcome_and_horizon: "The exact outcome and horizon described in the source.",
          domain_findings: STUDY_METHOD_AUDIT_DOMAINS.map((domain) => ({ domain, status: "limitation_identified",
            plain_language_finding: `The ${domain.replaceAll("_", " ")} domain was inspected and retains a bounded limitation.`,
            evidence_block_ids: evidence, unresolved_fields: [] })),
          claim_capabilities: [{ claim: "The exact compared groups can be described for the recorded outcome.",
            capability: "can_support", reason: "The indexed source states them.", evidence_block_ids: evidence },
          { claim: "The study shows the groups differ for everyone.", capability: "cannot_support",
            reason: "One study's population and horizon bound it.", evidence_block_ids: [] }],
          reported_figures: [],
          reported_figures_none_reason: "The synthetic source's figures are not used by this answer."
        }
      } }) as CallToolResult;
      expect(validated.isError, JSON.stringify(validated.content).slice(0, 3000)).not.toBe(true);
      expect(validated.structuredContent).toMatchObject({ status: "source_linked_study_audit_validated" });
      const receipts = [...results, validated].map((result) =>
        (result.structuredContent as { research_receipt?: string }).research_receipt)
        .filter((receipt): receipt is string => receipt !== undefined);
      const reason = "How a synthetic outcome table reads, with no real-world outcome.";
      const finalized = await client.callTool({ name: "finalize_research", arguments: withSourceReading({
        lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
        full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates the table facts switch." },
        receipts, community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
        commercial_review_applicability: { status: "not_applicable", reason: "A synthetic table involves no product or service people buy." },
        not_relevant_reason: reason, treatment_choice: "not_compared",
        research_target: "How a synthetic outcome table reads", research_depth: "deep",
        intervention_identity: { status: "not_applicable", reason: "This key study does not concern a coded or multi-ingredient product." },
        key_sources: [{ read_depth: "full_text_audited", answer_marker: "Study", id: "10.1234/table.facts", status: "validated" }],
        answer_draft: "The study reports two outcomes in two groups. [Study](https://doi.org/10.1234/table.facts)\n\n" +
          communitySkipCaveat(reason),
        absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [],
        safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: []
      }) } as Record<string, unknown>) as CallToolResult;
      return { validated, finalized };
    };
    // Beside the handle and the signed receipts, the final check's round and carry-forward tokens and its turn are
    // drawn afresh at each check (check-rounds.ts), and their comparison digests are keyed to that turn.
    const scrub = (result: CallToolResult) => JSON.stringify(result)
      .replace(/aft1_[A-Za-z0-9_-]{32}/gu, "HANDLE").replace(/(?:rr1|cr2|cs2)~[^"\\\s]+/gu, "TOKEN")
      .replace(/"turn\\?":\\?"[a-f0-9]{16}/gu, "TURN")
      .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/gu, "TIME");
    const off = await run("off");
    expect(parser).not.toHaveBeenCalled();
    const on = await run("dev");
    expect(parser).toHaveBeenCalledTimes(1);
    expect(scrub(on.validated)).toBe(scrub(off.validated));
    expect(scrub(on.finalized)).toBe(scrub(off.finalized));
    expect((off.finalized.structuredContent as { status: string }).status).toMatch(/^ready/u);
  });

  it.each([
    ["a non-dev account", OTHER, "dev"],
    ["a signed-out caller", undefined, "dev"],
    ["an invalid value", DEV, "everyone"],
    ["on, which acts as off", DEV, "on"]
  ])("gives nothing to %s", async (_name, subject, mode) => {
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", mode);
    serve(article);
    const { results } = await readAll(await connect(subject));
    expect(JSON.stringify(results)).not.toContain("table_facts");
    expect(parser).not.toHaveBeenCalled();
  });

  it("in trial, gives facts only while the dev account's window has them on", async () => {
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "trial");
    expect(tableFactsModeFromEnv()).toBe("trial");
    const key = service.accountKeyForSubject(DEV);
    serve(article);
    expect(JSON.stringify((await readAll(await connect(DEV))).results)).not.toContain("table_facts");
    researchTrialWindows.set(key, { claimAccounting: false, hrpCore: false, indirectEvidence: false, tableFacts: true, minutes: 5 });
    try {
      serve(article);
      expect((await readAll(await connect(DEV))).pages[0]!.table_facts).toBeDefined();
    } finally {
      researchTrialWindows.set(key, { claimAccounting: false, hrpCore: false, indirectEvidence: false, minutes: 0 });
    }
  });

  it("delivers every table and fact once over several pages, inside the page budget, with the source text unchanged", async () => {
    const tables = Array.from({ length: 24 }, (_, index) => twoGroups(`Table ${index + 1}`));
    const long = jatsArticle({ tables, bodyRepeat: 12, title: "Synthetic \"long\" study ✓" });
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "off");
    serve(long);
    const off = await readAll(await connect(DEV));
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "dev");
    serve(long);
    const on = await readAll(await connect(DEV), false);
    expect(on.pages.length).toBeGreaterThan(1);
    expect(sourceText(on.pages)).toEqual(sourceText(off.pages));
    const last = on.pages[on.pages.length - 1]!;
    expect(last.coverage_receipt).toMatchObject({ exhausted: true,
      source_content_sha256: off.pages[0]!.coverage_receipt.source_content_sha256,
      source_block_count: off.pages[0]!.coverage_receipt.source_block_count,
      source_segment_count: off.pages[0]!.coverage_receipt.source_segment_count });
    const tableIds = on.pages.flatMap(page => page.table_facts?.tables.map(t => t.table_id) ?? []);
    expect(new Set(tableIds).size).toBe(24);
    expect(last.table_facts?.more_table_cells).toBeUndefined();
    // Each page inside the 34,000-byte budget as the route counts it, with the facts' every byte counted, and the text
    // copy a client without structured content reads the same data.
    on.results.forEach((result, index) => {
      expect(countedPageBytes(withoutGuidanceField(result.structuredContent!), index === 0)).toBeLessThanOrEqual(PAGE_BUDGET);
      expect(jsonCopy(result)).toEqual(withoutGuidanceField(result.structuredContent!));
    });

  });

  it("keeps non-Latin and heavily escaped text inside the page budget in the real client payloads", async () => {
    const escaped = (index: number) => tableWrap({ label: `表 ${index} "\\ <>`, caption: "引号 \"\\\" 和换行\n".repeat(40),
      head: [["", "群 A (N = 137)", "群 B (N = 149)"]],
      bodies: [[["結果 \"\\\"", "37 (27.0%)", "19 (12.8%)"]]] });
    const long = jatsArticle({ tables: Array.from({ length: 40 }, (_, index) => escaped(index + 1)), bodyRepeat: 6 });
    serve(long);
    const { results, pages } = await readAll(await connect(DEV), false);
    results.forEach((result, index) => {
      expect(countedPageBytes(withoutGuidanceField(result.structuredContent!), index === 0)).toBeLessThanOrEqual(PAGE_BUDGET);
      expect(jsonCopy(result)).toEqual(withoutGuidanceField(result.structuredContent!));
    });
    expect(new Set(pages.flatMap(p => p.table_facts?.tables.map(t => t.table_id) ?? [])).size).toBe(40);
  });

  it("stops the facts when the switch goes off between acquisition and continuation", async () => {
    const long = jatsArticle({ tables: Array.from({ length: 12 }, (_, index) => twoGroups(`Table ${index + 1}`)), bodyRepeat: 12 });
    serve(long);
    const client = await connect(DEV);
    const first = (await client.callTool({ name: "acquire_open_full_text", arguments: { pmcid: "PMC1234567" } })).structuredContent as unknown as Page;
    expect(first.table_facts).toBeDefined();
    expect(first.coverage_receipt.exhausted).toBe(false);
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "off");
    const next = await client.callTool({ name: "continue_open_full_text",
      arguments: { document_handle: first.coverage_receipt.document_handle } });
    expect(next.isError).not.toBe(true);
    expect(next.structuredContent).not.toHaveProperty("table_facts");
  });

  it("gives no facts to a failed acquisition, an identity mismatch or an abstract-only lead", async () => {
    serve(article, true);
    const failed = await (await connect(DEV)).callTool({ name: "acquire_open_full_text", arguments: { pmcid: "PMC1234567" } });
    expect(JSON.stringify(failed)).not.toContain("table_facts");
    serve(article.replace("PMC1234567", "PMC7654321"));
    const mismatch = await (await connect(DEV)).callTool({ name: "acquire_open_full_text", arguments: { pmcid: "PMC1234567" } });
    expect((mismatch.structuredContent as { status: string }).status).toBe("possibly_useful_lead");
    expect(JSON.stringify(mismatch)).not.toContain("table_facts");
    serve(article.replace(/<body>[\s\S]*<\/body>/u, ""));
    const abstractOnly = await (await connect(DEV)).callTool({ name: "acquire_open_full_text", arguments: { pmcid: "PMC1234567" } });
    expect(JSON.stringify(abstractOnly)).not.toContain("table_facts");
  });

  it("leaves the paper readable when a table is malformed, and says so", async () => {
    const malformed = tableWrap({ label: "Table M", bodies: [[["a", { text: "b", rowspan: 2 }], [{ text: "c", colspan: 2 }]]] });
    serve(jatsArticle({ tables: [malformed, twoGroups("Table 2")] }));
    const { pages } = await readAll(await connect(DEV));
    const facts = pages[0]!.table_facts!;
    expect(facts.tables[0]?.limit).toBeTruthy();
    expect(facts.tables[1]?.rows.length).toBeGreaterThan(0);
    expect(pages[0]!.blocks.length).toBeGreaterThan(0);
  });

  it("gives an explicit incomplete count at a limit", async () => {
    const wide: Cell[][] = [Array.from({ length: 501 }, (_, index) => `${index}`)];
    serve(jatsArticle({ tables: [tableWrap({ label: "Table W", bodies: [wide] }), twoGroups("Table 2")] }));
    const { pages } = await readAll(await connect(DEV));
    const facts = pages[0]!.table_facts!;
    expect(facts.index_limit).toBe("The table index is incomplete.");
    expect(facts.tables[0]?.limit).toBe("columns_per_table");
  });

  it("gives an admitted HTML copy's facts through the tools, and supplied text markup_unavailable", async () => {
    const tables = [htmlFromTableWrap(twoGroups("Table 1")), htmlFromTableWrap(trendTable)];
    const { unexpectedFetch, resolveUnpaywall } = serveCandidate(htmlPage({ tables }));
    const client = await connect(DEV);
    const html = await client.callTool({ name: "acquire_open_full_text",
      arguments: { doi: "10.1234/table.facts", candidate_urls: [{ url: HTML_URL }] } }) as CallToolResult;
    expect(html.isError).not.toBe(true);
    const page = html.structuredContent as unknown as Page & { source: { format: string } };
    expect(page.source.format).toBe("html_text");
    expect(page.table_facts!.tables).toHaveLength(2);
    expect(parser).not.toHaveBeenCalled();
    expect(htmlParser).toHaveBeenCalledTimes(1);
    const supplied = await client.callTool({ name: "acquire_open_full_text", arguments: { doi: "10.1234/table.facts",
      candidate_texts: [{ url: HTML_URL, retrieved_via: "client_search_index",
        text: syntheticArticleText("Synthetic table facts study\nDOI 10.1234/table.facts") }] } }) as CallToolResult;
    expect(supplied.isError).not.toBe(true);
    expect(supplied.structuredContent).not.toHaveProperty("table_facts");
    expect(resolveUnpaywall).toHaveBeenCalledTimes(2);
    expect(unexpectedFetch).not.toHaveBeenCalled();
  });

  it("with the switch off, never calls the HTML parser and gives an HTML copy today's result", async () => {
    const page = htmlPage({ tables: [htmlFromTableWrap(twoGroups("Table 1")), htmlFromTableWrap(trendTable)] });
    const read = async (subject: string | undefined) => {
      const { unexpectedFetch, resolveUnpaywall } = serveCandidate(page);
      const result = await (await connect(subject)).callTool({ name: "acquire_open_full_text",
        arguments: { doi: "10.1234/table.facts", candidate_urls: [{ url: HTML_URL }] } }) as CallToolResult;
      expect(resolveUnpaywall).toHaveBeenCalledTimes(1);
      expect(unexpectedFetch).not.toHaveBeenCalled();
      return result;
    };
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "off");
    const off = await read(DEV);
    expect(off.isError).not.toBe(true);
    expect((off.structuredContent as { source: { format: string } }).source.format).toBe("html_text");
    expect(JSON.stringify(off)).not.toContain("table_facts");
    const anonymous = await read(undefined);
    expect(htmlParser).not.toHaveBeenCalled();
    expect(parser).not.toHaveBeenCalled();
    // The candidate route also records when it fetched the copy.
    const scrub = (result: CallToolResult) => JSON.stringify(result)
      .replace(/aft1_[A-Za-z0-9_-]{32}/gu, "HANDLE").replace(/rr1~[^"\\\s]+/gu, "RECEIPT")
      .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/gu, "TIME")
      .replace(/\d+ ms/gu, "ELAPSED ms");
    expect(scrub(off)).toBe(scrub(anonymous));
  });

  // One server per surface is built and listed for each mode; under a loaded gate that takes longer than the default.
  it.each(["off", "trial", "dev", "on"])("serves the same tool catalog on every surface with the switch %s", async (mode) => {
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", mode);
    for (const surface of FROZEN_TOOL_LIST_SURFACES) {
      const fixture = await readFile(frozenToolListPath(surface), "utf8");
      expect(JSON.stringify(await servedToolList(frozenSurfaceServer(surface)), null, 2) + "\n", `${surface} ${mode}`).toBe(fixture);
    }
  }, 60_000);
});

it("reads cell ids from the result, then asks both tools for a figure on the same paper", async () => {
  serve(
    jatsArticle({
      tables: [
        tableWrap({
          label: "Table 1",
          head: [["生境", "发芽", "种子"]],
          bodies: [
            [
              ["林地", "٣٧", "١٣٧"],
              ["草地", "١٩", "١٤٩"]
            ]
          ]
        })
      ]
    })
  );
  const client = await connect(DEV);
  const { pages } = await readAll(client);
  const index = pages.flatMap((p) => p.table_facts?.tables ?? [])[0]!;
  expect(index).toMatchObject({
    first_cell: 0,
    row_first_cells: [0, 3, 6],
    rows: [
      ["生境", "发芽", "种子"],
      ["林地", "٣٧", "١٣٧"],
      ["草地", "١٩", "١٤٩"]
    ]
  });
  const [, woods, meadow] = index.row_first_cells;
  const checkLabels = "Before you use a figure, check each quoted cell's row label, column label and text in the result against what you meant.";
  expect(pages[0]!.table_facts!.guidance).toContain(checkLabels);
  const later_inputs = {
    table_figures: [
      {
        kind: "risk_difference",
        table_id: index.table_id,
        groups: [
          { events: { cell: woods! + 1, value: 37 }, total: { cell: woods! + 2, value: 137 } },
          { events: { cell: meadow! + 1, value: "19.0" }, total: { cell: meadow! + 2, value: 149 } }
        ]
      },
      {
        kind: "one_group_proportion",
        table_id: index.table_id,
        groups: [{ events: { cell: meadow! + 1, value: 37 }, total: { cell: meadow! + 2, value: 149 } }]
      }
    ]
  };
  for (const [name, args] of [
    ["continue_open_full_text", { document_handle: pages[0]!.coverage_receipt.document_handle }],
    ["acquire_open_full_text", { pmcid: "PMC1234567" }]
  ] as const) {
    const result = (await client.callTool({ name, arguments: { ...args, later_inputs } })) as CallToolResult;
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent?.table_figures).toMatchObject({
      basis: "AskRigor did the arithmetic on cells the AI chose.",
      results: [
        { value: expect.closeTo(0.142556, 5), table_id: index.table_id, cells: expect.any(Array) },
        { note: 'Cell 7 has row label "草地", column label "发芽" and text "١٩". AskRigor found 19 there.' }
      ]
    });
  }
});

it("returns a note for a requested figure when the paper could not be admitted", async () => {
  serve(article.replace("PMC1234567", "PMC7654321"));
  const result = await (
    await connect(DEV)
  ).callTool({
    name: "acquire_open_full_text",
    arguments: {
      pmcid: "PMC1234567",
      later_inputs: {
        table_figures: [{ kind: "one_group_proportion", table_id: "other",
          groups: [{ events: { cell: 1, value: 17 }, total: { cell: 2, value: 37 } }] }]
      }
    }
  });
  expect(result.isError).not.toBe(true);
  expect(result.structuredContent).toMatchObject({
    status: "possibly_useful_lead",
    table_figures: { results: [{ note: expect.any(String) }] }
  });
});

it("directs a top-level table figure request into later_inputs", async () => {
  serve(article);
  const result = (await (
    await connect(DEV)
  ).callTool({
    name: "acquire_open_full_text",
    arguments: {
      pmcid: "PMC1234567",
      table_figures: [{ kind: "one_group_proportion", table_id: "test",
        groups: [{ events: { cell: 1, value: 17 }, total: { cell: 2, value: 37 } }] }]
    }
  })) as CallToolResult;
  expect(result.isError).toBe(true);
  expect(result.content[0]).toMatchObject({ type: "text", text: expect.stringContaining("only in later_inputs") });
});

describe("reviewed numbers on the full-text continuation", () => {
  const call = (client: Client, page: Page, checks: unknown[], digest = page.coverage_receipt.source_content_sha256) =>
    client.callTool({
      name: "continue_open_full_text",
      arguments: {
        document_handle: page.coverage_receipt.document_handle,
        later_inputs: { study_checks: { source_content_sha256: digest, checks } }
      }
    }) as Promise<CallToolResult>;
  const verified = { same_basis_verified: true, method_verified: true };
  const empty = {
    kind: "repeated_count",
    ...verified,
    refs: [
      { block_id: "a", printed: "1" },
      { block_id: "b", printed: "2" }
    ]
  };

  it("rechecks an exhausted paper without a provider call or advancing its receipt", async () => {
    serve(article.replace("<body>", "<body><p>At follow-up 41 cases were observed. The proportion was 5/8 (72%).</p>"));
    const client = await connect(DEV);
    const { pages, results } = await readAll(client, false);
    expect(results[0]!.structuredContent?.full_text_guidance).toContain("later_inputs.study_checks");
    const page = pages.at(-1)!;
    const source = pages.flatMap((p) => p.blocks).find((b) => b.text.includes("41 cases"))!;
    const text = (printed: string) => ({ block_id: source.block_id, printed });
    const table = pages[0]!.table_facts!.tables[0]!;
    const cell = (row: number, printed: string) => ({
      table_id: table.table_id,
      cell: table.row_first_cells[row]! + 1,
      printed
    });
    const checks = [
      { kind: "repeated_count", ...verified, refs: [text("41"), cell(3, "37")] },
      { kind: "rate", ...verified, refs: [cell(3, "37"), cell(3, "27.0"), cell(1, "137")] },
      { kind: "fraction_rate", ...verified, refs: [text("5/8"), text("72")] },
      { kind: "repeated_count", ...verified, refs: [text("41"), cell(3, "38")] }
    ];
    const result = await call(client, page, checks);
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({
      coverage_receipt: page.coverage_receipt,
      study_checks: {
        source_content_sha256: page.coverage_receipt.source_content_sha256,
        results: [
          { outcome: "review", detail: "different_counts" },
          { outcome: "compatible" },
          { outcome: "review", detail: "rate_mismatch" },
          { outcome: "skip" }
        ]
      }
    });
    expect(jsonCopy(result)).toEqual(withoutGuidanceField(result.structuredContent!));
    const stale = await call(client, page, [checks[0]], "0".repeat(64));
    expect(stale.structuredContent?.study_checks).toMatchObject({
      results: [{ outcome: "skip", detail: "source_changed" }]
    });
    expect(acquire).toHaveBeenCalledTimes(1);
    expect((await call(await connect(OTHER), page, [empty])).isError).toBe(true);
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "off");
    expect((await call(client, page, [empty])).isError).toBe(true);
  });

  it("names a valid handle acquired before dev and allows ordinary continuation without advancing it", async () => {
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "off");
    serve(jatsArticle({ tables: [], bodyRepeat: 16 }));
    const client = await connect(DEV);
    const first = (await client.callTool({ name: "acquire_open_full_text", arguments: { pmcid: "PMC1234567" } }))
      .structuredContent as unknown as Page;
    expect(first.coverage_receipt.exhausted).toBe(false);
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "dev");
    const refused = await call(client, first, [empty]);
    expect(refused.isError).toBe(true);
    expect(refused.content[0]).toMatchObject({
      type: "text", text: expect.stringContaining("This handle was acquired without study checks")
    });
    expect(refused.content[0]).toMatchObject({
      text: expect.stringContaining("without study_checks")
    });
    const next = (await client.callTool({ name: "continue_open_full_text",
      arguments: { document_handle: first.coverage_receipt.document_handle }
    })).structuredContent as unknown as Page;
    const count = (p: Page) =>
      (p.coverage_receipt as { source_segments_retrieved_cumulative?: number }).source_segments_retrieved_cumulative!;
    expect(count(next)).toBe(count(first) + next.blocks.length);
    expect(acquire).toHaveBeenCalledTimes(1);

    const missing = await call(client, { ...first, coverage_receipt: {
      ...first.coverage_receipt, document_handle: "aft1_" + "A".repeat(32)
    } }, [empty]);
    expect(missing.isError).toBe(true);
    expect(missing.content[0]).toMatchObject({
      text: "open_full_text_handle_invalid_or_expired: document_handle is unknown, expired or in use. " +
        "Discard that handle and call acquire_open_full_text again with the paper's real identifier; then read the new handle.",
    });
    vi.stubEnv("ASKRIGOR_TABLE_FACTS", "off");
    const disabled = await call(client, first, [empty]);
    expect(disabled.content[0]).toMatchObject({
      text: "Study checks are unavailable for this account. Continue reading without study_checks."
    });
  });

  it("requires a dev acquisition and keeps a premature request from consuming a page", async () => {
    serve(article);
    const other = await readAll(await connect(OTHER));
    expect(JSON.stringify(other.results)).not.toContain("later_inputs.study_checks");
    const dev = await connect(DEV);
    const old = await call(dev, other.pages.at(-1)!, [empty]);
    expect(old.isError).toBe(true);
    expect(old.content[0]).toMatchObject({ text: expect.stringContaining("This handle was acquired without study checks") });
    serve(jatsArticle({ tables: [], bodyRepeat: 16 }));
    const first = (await dev.callTool({ name: "acquire_open_full_text", arguments: { pmcid: "PMC1234567" } }))
      .structuredContent as unknown as Page;
    expect(first.coverage_receipt.exhausted).toBe(false);
    expect((await call(dev, first, [empty])).isError).toBe(true);
    const next = (
      await dev.callTool({
        name: "continue_open_full_text",
        arguments: { document_handle: first.coverage_receipt.document_handle }
      })
    ).structuredContent as unknown as Page;
    const count = (p: Page) =>
      (p.coverage_receipt as { source_segments_retrieved_cumulative?: number }).source_segments_retrieved_cumulative!;
    expect(count(next)).toBe(count(first) + next.blocks.length);
  });
});
