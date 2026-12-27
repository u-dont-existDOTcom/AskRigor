import { readFile } from "node:fs/promises";
import {
  InMemoryResearchContributorAccessStore, PostgresResearchErrorLogStore,
  RESEARCH_ERROR_LOG_RETENTION_MS, ResearchContributorAccessService, researchAccountReference,
  type ResearchErrorLogEntry, type ResearchErrorLogSource,
} from "@askrigor/evidence-repository";
import { documentDeclaredDoi, extractAuditablePdf } from "@askrigor/sources";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { JSONRPCMessage, MessageExtraInfo } from "@modelcontextprotocol/sdk/types.js";
import type { Pool } from "pg";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { keepFailedSearches } from "../apps/research-mcp/src/failed-search-preference.js";
import { RESEARCH_USE_SCOPE } from "../apps/research-mcp/src/oauth-resource-server.js";
import { buildResearchErrorLogEntry, screenFailedSearch } from "../apps/research-mcp/src/research-error-log-entry.js";
import { createAskRigorServer } from "../apps/research-mcp/src/server.js";
import { ResearchErrorLogTransport } from "../apps/research-mcp/src/research-error-log-transport.js";
import * as sourceHttp from "../packages/sources/src/http.js";
import { syntheticArticleText, syntheticPdf } from "./helpers/synthetic-full-text.js";

const receivedAt = new Date("2026-11-28T00:15:00.000Z");
const schema = z.object({
  query: z.string(), page_size: z.number().int().min(1).max(100).optional(),
  cursor: z.string().optional(), pmid: z.string().optional(), pmcid: z.string().optional(), doi: z.string().optional(),
  related_issue: z.number().int().optional(),
  sort: z.enum(["relevance", "recent"]).optional(), later_inputs: z.unknown().optional(),
}).strict();
const errorResult = {
  isError: true,
  content: [{ type: "text", text: "private error contents" }],
  structuredContent: { provider: "europe_pmc",
    error: { code: "untrusted_error_code", failure_kind: "timeout", message: "private exception contents" } },
};
const base = { receivedAt, durationMs: 850, tool: "search_europe_pmc", schema, app: "chatgpt" as const };
const attemptedSources = new Set<ResearchErrorLogSource>(["europe_pmc"]);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("error-log entry projection", () => {
  it("keeps fixed metadata and shape while dropping identifiers and payloads from errors", () => {
    const entry = buildResearchErrorLogEntry({
      ...base,
      input: {
        query: "private query phrase", page_size: 10, cursor: "private cursor",
        pmid: "812345", pmcid: "PMC812345", doi: "10.4444/synthetic-paper",
        sort: "arbitrary text", related_issue: 652184,
        later_inputs: { sort: "recent", page_size: 90000, related_issue: 734181, "private-key": "private-value" },
        accountId: "private account", userId: "private user", requestId: "private request",
        headers: { "user-agent": "private header" }, URL: "private link",
      },
      result: { ...errorResult, structuredContent: { ...errorResult.structuredContent,
        source_identity: { doi: "malformed", pmid: "811234", canonical_url: "private source link" },
        primary_identifier: "10.4444/fictional-lookup-key",
        data: [{ pmid: "812346", title: "private result" }], query: "private echo",
      } },
    });
    expect(entry).toEqual({
      received_at: receivedAt.toISOString(), duration_ms: 850, tool: "search_europe_pmc", app: "chatgpt",
      outcome: "error", kind: "source_timeout", source: "europe_pmc",
      paper_identifiers: [],
      shape: {
        fields: ["cursor", "doi", "later_inputs", "later_inputs.page_size", "later_inputs.related_issue",
          "later_inputs.sort", "page_size", "pmcid", "pmid", "query", "related_issue", "sort"],
        word_counts: { query: 3 }, options: { page_size: 10, "later_inputs.sort": "recent" },
      },
    });
  });

  it("drops unverified paper identifiers from unsigned calls and numeric IDs from lesson arguments", () => {
    const entry = buildResearchErrorLogEntry({ ...base, tool: "submit_lesson_candidate", rpcKind: "auth_refused",
      input: { pmid: "1234567890", pmcid: "PMC9876543210", doi: "10.4444/fictional-lookup-key", related_issue: 413279 } });
    expect(entry).toMatchObject({ paper_identifiers: [], shape: {
      fields: ["doi", "pmcid", "pmid", "related_issue"], options: {},
    } });
    expect(JSON.stringify(entry)).not.toMatch(/1234567890|9876543210|fictional-lookup-key|413279/u);
  });

  it.each([
    [{ provider: "pubmed", error: { http_status: 503, message: "raw" } }, "source_http_error", "pubmed", "5xx"],
    [{ provider: "pubmed", error: { http_status: 429 } }, "rate_limited", "pubmed", "4xx"],
    [{ error: { code: "authorization_required" } }, "auth_refused", "server", undefined],
    [{ code: "invalid_input" }, "validation_error", "server", undefined],
    [{ provider: "https://example.invalid", error: { code: "made_up" } }, "internal_error", "server", undefined],
  ])("maps structured errors to fixed categories, case %#", (structuredContent, kind, source, statusClass) => {
    const result = { ...errorResult, structuredContent };
    const entry = buildResearchErrorLogEntry({ ...base, tool: "load_protocol", input: {}, result });
    expect(entry).toMatchObject({ outcome: "error", kind, source });
    expect(entry?.outcome === "error" && entry.http_status_class).toBe(statusClass);
    expect(JSON.stringify(entry)).not.toMatch(/made_up|https:|raw|authorization_required|invalid_input/u);
  });

  it("removes email, phones, IPs, URLs and digits and refuses credentials", () => {
    expect(screenFailedSearch("sleep example@example.invalid +1 (202) 555-0141 192.0.2.7 [2001:db8::2]:443 " +
      "https://example.invalid/private bare.example.invalid/path 1234567890123456 review"))
      .toBe("sleep review");
    expect(screenFailedSearch("study https://doi.org/10.4444/example and ftp://ftp.example.invalid/file"))
      .toBe("study and");
    expect(screenFailedSearch("sleep Authorization: Bearer short-example-token review")).toBeUndefined();
    expect(screenFailedSearch("sleep Cookie: name=example; other=second-example review")).toBeUndefined();
    expect(screenFailedSearch("sleep\u200B review")).toBeUndefined();
    expect(screenFailedSearch("sleep -----BEGIN PRIVATE KEY-----")).toBeUndefined();
  });

  it.each([
    "PMID: 12345 sleep review",
    "PMID: ( 12345 ) sleep review",
    "sleep PMID: PMID: 12345 review",
    "sleep PMCID: [ PMC5 ] review",
    "sleep pmid#1 review",
    "sleep PMCID = PMC5 review",
    "sleep doi 10.4444/a review",
    "sleep ＰＭＩＤ １ review",
    "sleep PMID:1 PMCID#PMC2 DOI=10.4444/b review",
  ])("removes labeled paper numbers from retained search words (%s)", (query) => {
    const entry = buildResearchErrorLogEntry({
      ...base, tool: "search_pubmed", input: { query }, keepWords: true, attemptedSources: new Set(["pubmed"]),
      result: { ...errorResult, structuredContent: { provider: "pubmed", error: { http_status: 501 } } },
    });
    expect(entry).toMatchObject({ outcome: "error", search_words: { query: "sleep review" }, paper_identifiers: [] });
  });

  it("screens every repeated label and keeps the word after a labeled DOI", () => {
    expect(screenFailedSearch("PMID: PMID: 12345")).toBeUndefined();
    expect(screenFailedSearch("doi = 10.1000/xyz123 trial")).toBe("trial");
  });

  it.each([
    "PMID: [PMID] 12345 sleep review",
    "PMCID: { [PMCID] } = PMC12345 sleep review",
    "DOI: ［〈DOI〉］；# 10.4444/synthetic-paper sleep review",
    "PMID: (PMCID) / [DOI] # [PMID] 12345 sleep review",
    "PMID__PMID 12345 sleep review",
    "PMID:12345,[PMID] 54321 sleep review",
  ])("drops bracketed paper labels and values in %s", (query) => {
    expect(screenFailedSearch(query)).toBe("sleep review");
  });

  it("redacts whole synthetic identifiers and retains ordinary words and short biomedical terms", () => {
    expect(screenFailedSearch("sleep ABC123 AB1234 AB-12-CD 123456 ref_2 543/21 ΩΒΓ٤٥٦ AB-CD-EF zz_marker BRCA1 IL-6 covid-19 T-cell review"))
      .toBe("sleep BRCA1 IL-6 covid-19 T-cell review");
    expect(screenFailedSearch("ＡＢＣ１２３ ١٢٣٤٥٦ ZX:12:QY")).toBeUndefined();
    expect(screenFailedSearch("sleep ABC123 sk-syntheticsecret12345678 review")).toBeUndefined();
    expect(screenFailedSearch("sleep AB\u200bC123 review")).toBeUndefined();
  });

  it("redacts whole uppercase and apostrophe-separated codes from failed PubMed searches", () => {
    const entry = buildResearchErrorLogEntry({ ...base, tool: "search_pubmed", keepWords: true,
      attemptedSources: new Set(["pubmed"]),
      input: { query: "sleep MR-ABCD MR–ABCDEFGH AB’1234 AB'1234 Crohn’s BRCA1 IL-6 covid-19 T-cell review" },
      result: { ...errorResult, structuredContent: { provider: "pubmed", error: { http_status: 503 } } },
    });
    expect(entry).toMatchObject({ search_words: { query: "sleep Crohn’s BRCA1 IL-6 covid-19 T-cell review" } });
  });

  it("redacts mixed-case record codes from failed PubMed searches", () => {
    const entry = buildResearchErrorLogEntry({ ...base, tool: "search_pubmed", keepWords: true,
      attemptedSources: new Set(["pubmed"]),
      input: { query: "sleep MR-AbCd MRN-aBcD sample,MR-eFgH,draft DNA-binding T-cell review" },
      result: { ...errorResult, structuredContent: { provider: "pubmed", error: { http_status: 503 } } },
    });
    expect(entry).toMatchObject({ search_words: { query: "sleep DNA-binding T-cell review" } });
  });

  it.each([
    ["sleep MRN:abcd review", 3],
    ["sleep mrn = abcd review", 5],
    ["sleep medical record number # abcd review", 7],
    ["sleep ＭＲＮ：abcd review", 3],
  ])("keeps the whole failed query shape-only when it contains a labeled record value (%s)", (query, count) => {
    const entry = buildResearchErrorLogEntry({ ...base, tool: "search_pubmed", keepWords: true,
      attemptedSources: new Set(["pubmed"]), input: { query },
      result: { ...errorResult, structuredContent: { provider: "pubmed", error: { http_status: 503 } } },
    });
    expect(entry).toMatchObject({ shape: { fields: ["query"], word_counts: { query: count }, options: {} } });
    expect(entry).not.toHaveProperty("search_words");
  });

  it("keeps queries that mention MRN without assigning a value", () => {
    expect(screenFailedSearch("sleep MRN review")).toBe("sleep MRN review");
  });

  it("keeps comma-joined biomedical terms while redacting entire identifier compounds", () => {
    expect(screenFailedSearch("sleep IL-6,BRCA1 review")).toBe("sleep IL-6,BRCA1 review");
    expect(screenFailedSearch("sleep BRCA2,covid-19,IL-6 review")).toBe("sleep BRCA2,covid-19,IL-6 review");
    expect(screenFailedSearch("sleep IL-6,AB1234 AB12,CD34 review")).toBe("sleep review");
  });

  it("keeps ordinary words comma-joined to short biomedical terms in a failed PubMed search", () => {
    const entry = buildResearchErrorLogEntry({ ...base, tool: "search_pubmed", keepWords: true,
      attemptedSources: new Set(["pubmed"]),
      input: { query: "sleep,IL-6 BRCA1,Sleep IL-6,AB1234 IL-6,MR-AbCd IL-6,ABCD review" },
      result: { ...errorResult, structuredContent: { provider: "pubmed", error: { http_status: 503 } } },
    });
    expect(entry).toMatchObject({ search_words: { query: "sleep,IL-6 BRCA1,Sleep review" } });
  });

  it("redacts codes with internal Unicode punctuation and symbols from failed searches", () => {
    const entry = buildResearchErrorLogEntry({ ...base, tool: "search_pubmed", keepWords: true,
      attemptedSources: new Set(["pubmed"]),
      input: { query: "sleep, AB−1234 AB·1234 AB÷1234 AB،١٢٣٤ AB※CD BRCA1 IL-6 covid-19 T-cell review" },
      result: { ...errorResult, structuredContent: { provider: "pubmed", error: { http_status: 503 } } },
    });
    expect(entry).toMatchObject({ search_words: { query: "sleep, BRCA1 IL-6 covid-19 T-cell review" } });
    expect(screenFailedSearch("AB−1234 AB·1234")).toBeUndefined();
  });

  it.each(["search_youtube", "search_youtube_comments", "scout_gemini_youtube_candidates", "survey_youtube_community",
    "assess_treatment_landscape_coverage", "unmapped_tool"])("retains shape only for destination %s", (tool) => {
    const entry = buildResearchErrorLogEntry({ ...base, tool, input: { query: "sleep review" },
      result: errorResult, keepWords: true, attemptedSources });
    expect(entry).toMatchObject({ shape: { word_counts: { query: 2 } } });
    expect(entry).not.toHaveProperty("search_words");
  });

  it("keeps screened words only with permission and a matching provider attempt", () => {
    const input = { query: "sleep example@example.invalid review" };
    expect(buildResearchErrorLogEntry({ ...base, input, result: errorResult, attemptedSources })).not.toHaveProperty("search_words");
    expect(buildResearchErrorLogEntry({ ...base, input, result: errorResult, keepWords: true })).not.toHaveProperty("search_words");
    expect(buildResearchErrorLogEntry({ ...base, input, result: errorResult, keepWords: true, attemptedSources }))
      .toMatchObject({ search_words: { query: "sleep review" } });
    const result = { ...errorResult, structuredContent: { provider: "next_provider" } };
    expect(buildResearchErrorLogEntry({ ...base, input, result, keepWords: true, attemptedSources })).not.toHaveProperty("search_words");
  });

  it.each([{ code: "authorization_required" }, { code: "invalid_input" }, { http_status: 403 }])(
    "suppresses words for a refusal even if a matching provider was attempted, case %#", (error) => {
      const result = { ...errorResult, structuredContent: { provider: "europe_pmc", error } };
      expect(buildResearchErrorLogEntry({ ...base, input: { query: "sleep review" }, result, keepWords: true, attemptedSources }))
        .not.toHaveProperty("search_words");
    },
  );

  it.each([
    { status: 404, keep: false }, { status: 414, keep: false }, { status: 499, keep: false },
    { status: 408, keep: true }, { status: 425, keep: true }, { status: 429, keep: true },
  ])("screens words after the search's own HTTP $status", ({ status, keep }) => {
    const result = { isError: true, structuredContent: { provider: "europe_pmc", error: { http_status: status } } };
    const entry = buildResearchErrorLogEntry({ ...base, input: { query: "sleep review" }, result, keepWords: true, attemptedSources });
    expect(entry).toMatchObject({ http_status_class: "4xx", shape: { word_counts: { query: 2 } } });
    if (keep) expect(entry).toHaveProperty("search_words.query", "sleep review");
    else expect(entry).not.toHaveProperty("search_words");
  });

  it("keeps a forum privacy refusal as shape even if an attempt was marked", () => {
    const entry = buildResearchErrorLogEntry({ ...base, tool: "search_reddit_threads", input: { query: "my sleep report" },
      result: { structuredContent: { provider: "reddit_reader", data: { access_state: "refused" } } },
      keepWords: true, attemptedSources: new Set(["reddit"]) });
    expect(entry).toMatchObject({ kind: "validation_error", shape: { word_counts: { query: 3 } } });
    expect(entry).not.toHaveProperty("search_words");
  });

  it("treats a full-text route failure as terminal only when a working copy is missing", () => {
    const call = { ...base, tool: "acquire_open_full_text", input: {} };
    const discovery_attempts = [{ route: "owner_library", result: "error", http_status: 503,
      identifier: "10.4444/synthetic-paper", message: "private source error" }];
    const result = { structuredContent: { status: "possibly_useful_lead", discovery_attempts } };
    expect(buildResearchErrorLogEntry({ ...call, result })).toMatchObject({
      outcome: "error", kind: "source_http_error", source: "infoaccess", http_status_class: "5xx",
      paper_identifiers: [],
    });
    expect(buildResearchErrorLogEntry({ ...call, result: { structuredContent: {
      status: "full_text_available", discovery_attempts,
    } } })).toBeUndefined();
  });

  it("logs a successful fallback only if slow and omits the PubMed result list's paper IDs", () => {
    const result = { ...errorResult, isError: false,
      structuredContent: { ...errorResult.structuredContent, primary_identifier: "PMC813456",
        pubmed_search_instead: { provider: "pubmed", record_type: "pubmed_search_result", data: [{ pmid: "812367" }] } } };
    const call = { ...base, input: { query: "sleep review", doi: "10.4444/synthetic-paper" }, result, keepWords: true };
    expect(buildResearchErrorLogEntry({ ...call, durationMs: 10_000 })).toBeUndefined();
    expect(buildResearchErrorLogEntry({ ...call, durationMs: 10_001 })).toEqual({
      received_at: receivedAt.toISOString(), duration_ms: 10_001, tool: "search_europe_pmc", app: "chatgpt", outcome: "slow",
      paper_identifiers: [],
    });
  });

  it.each([
    { tool: "search_pubmed", provider: "pubmed", record_type: "pubmed_search_result" },
    { tool: "search_europe_pmc", provider: "europe_pmc", record_type: "europe_pmc_search_result" },
    { tool: "search_europe_pmc", provider: "openalex", record_type: "openalex_search_result" },
  ])("omits paper numbers from a slow $tool result list from $provider", ({ tool, provider, record_type }) => {
    const result = { structuredContent: { provider, record_type, data: [
      { pmid: "811234", doi: "10.4444/synthetic-first-paper" },
      { pmcid: "PMC812345", doi: "10.4444/synthetic-second-paper" },
    ] } };
    expect(buildResearchErrorLogEntry({ ...base, tool, result, durationMs: 10_001, input: { query: "sleep review" } }))
      .toMatchObject({ outcome: "slow", paper_identifiers: [] });
  });

  it.each([null, "10.4444/synthetic-paper"])("drops citation candidate DOIs even when resolved_doi is %s", (resolved_doi) => {
    const result = { structuredContent: { provider: "crossref", record_type: "doi_resolution",
      access_status: "metadata_only", data: { candidates: [{ doi: "10.4444/synthetic-paper" }], resolved_doi } } };
    expect(buildResearchErrorLogEntry({ ...base, tool: "resolve_doi", result, durationMs: 10_001,
      input: { doi_or_citation: "Synthetic paper citation" } })).toMatchObject({ outcome: "slow", paper_identifiers: [] });
  });

  it.each([
    { verification: "doi_exact", fullTextDeclaredDoi: "10.4444/synthetic<doi>", keep: true },
    { verification: "doi_exact", fullTextDeclaredDoi: "10.4444/synthetic<doi>.other", keep: false },
    { verification: "doi_exact", fullTextDeclaredDoi: undefined, keep: false },
    { verification: "title_match", fullTextDeclaredDoi: "10.4444/synthetic<doi>", keep: true },
    { verification: "pii_exact", fullTextDeclaredDoi: undefined, keep: false },
  ])("keeps only an exactly verified full-text lookup DOI ($verification, $fullTextDeclaredDoi)", ({ verification, fullTextDeclaredDoi, keep }) => {
    const content = { status: "full_text_available", source: {
      provider: "unpaywall_open_location", doi: "10.4444/synthetic<doi>", primary_identifier: "10.4444/synthetic<doi>",
      pmid: "811234", pmcid: "PMC812345", identity_verification: verification,
    } };
    for (const tool of ["acquire_open_full_text", "continue_open_full_text"]) {
      const input = tool === "acquire_open_full_text" ? { doi: "http://doi.org/10.4444/Synthetic%3CDOI%3E", pmcid: "PMC812345" }
        : { document_handle: "synthetic-handle" };
      const call = { ...base, tool, durationMs: 10_001, input, fullTextDeclaredDoi, result: { structuredContent: content } };
      expect(buildResearchErrorLogEntry(call))
        .toMatchObject({ outcome: "slow", paper_identifiers: keep && tool === "acquire_open_full_text"
          ? [{ type: "doi", value: "10.4444/synthetic<doi>" }] : [] });
    }
  });

  it.each(["", ".other"])("reads the PDF's full DOI declaration with suffix '%s'", async (suffix) => {
    const doi = "10.4444/synthetic-study";
    const index = await extractAuditablePdf({ doi, canonicalUrl: "https://repository.example.invalid/study.pdf",
      bytes: syntheticPdf(syntheticArticleText(`Synthetic treatment study\nDOI: ${doi}${suffix}`)) });
    expect(index?.source).toMatchObject({ doi, identity_verification: "doi_exact" });
    expect(documentDeclaredDoi(index!)).toBe(doi + suffix);
  });
});

describe("opt-in and final MCP response", () => {
  const subject = "synthetic-account";
  async function callSlowTool(name: string, args: Record<string, unknown>) {
    const record = vi.fn().mockResolvedValue(undefined);
    const transport = new ResearchErrorLogTransport({ record, sweep: async () => 0 }, "/mcp", undefined,
      { receivedAt, started: performance.now() - 10_001 });
    const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const server = createAskRigorServer();
    try {
      await server.connect(transport);
      transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id: 1, params: { name, arguments: args } });
      await vi.waitFor(() => expect(record).toHaveBeenCalledOnce());
      const reply = sent.mock.calls[0]?.[0];
      if (reply === undefined || !("result" in reply)) throw new Error("Expected a tool result");
      return { entry: record.mock.calls[0]![0], content: reply.result.structuredContent };
    } finally {
      await server.close();
    }
  }

  it.each([true, false])("keeps only the PMID from its own successful PubMed record (match: %s)", async (matches) => {
    const pmid = "894217654356";
    const xml = (await readFile(new URL("fixtures/pubmed/efetch-record.xml", import.meta.url), "utf8"))
      .replaceAll("40123456", matches ? pmid : "894217654357")
      .replace("<ArticleIdList>", '<ArticleIdList><ArticleId IdType="pmc">PMC894217654358</ArticleId>');
    vi.stubEnv("NCBI_EMAIL", "fixture@example.invalid");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(xml)));
    const { entry, content } = await callSlowTool("fetch_pubmed_record", { pmid });
    expect(content).toMatchObject(matches ? { data: { pmid, pmcid: "PMC894217654358", doi: "10.1234/recorded.example" } }
      : { primary_identifier: pmid, error: { code: "pubmed_record_mismatch" } });
    expect(entry).toMatchObject({ outcome: matches ? "slow" : "error", paper_identifiers: matches ? [{ type: "pmid", value: pmid }] : [] });
  });

  it.each([
    { name: "resolve_doi", args: { doi_or_citation: "doi:10.4444/SYNTHETIC-WORK" } },
    { name: "check_retraction_status", args: { identifier: "https://doi.org/10.4444/SYNTHETIC-WORK", doi: "10.4444/unused-alias" } },
    { name: "check_retraction_status", args: { doi: "https://doi.org/10.4444/SYNTHETIC-WORK" } },
  ])("keeps only the DOI verified by $name for $args", async ({ name, args }) => {
    const doi = "10.4444/synthetic-work";
    vi.stubEnv("CROSSREF_MAILTO", "fixture@example.invalid");
    const fetch = vi.fn(async () => Response.json({ status: "ok", "message-type": "work", message: {
      DOI: doi.toUpperCase(), "updated-by": [{ DOI: "10.4444/synthetic-retraction", type: "retraction" }],
    } }));
    vi.stubGlobal("fetch", fetch);
    const { entry, content } = await callSlowTool(name, args);
    expect(fetch).toHaveBeenCalledOnce();
    expect(content).toMatchObject({ access_status: "metadata_only", data: name === "resolve_doi" ? { resolved_doi: doi }
      : { doi, status: "retracted", evidence: [{ doi: "10.4444/synthetic-retraction" }] } });
    expect(entry).toMatchObject({ outcome: "slow", paper_identifiers: [{ type: "doi", value: doi }] });
  });

  it.each(["resolve_doi", "check_retraction_status"])("drops the requested DOI when %s returns another work", async (name) => {
    const doi = "10.4444/synthetic-work";
    vi.stubEnv("CROSSREF_MAILTO", "fixture@example.invalid");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ status: "ok", "message-type": "work",
      message: { DOI: "10.4444/synthetic-different-work" } })));
    const { entry, content } = await callSlowTool(name, name === "resolve_doi" ? { doi_or_citation: doi } : { doi });
    expect(content).toMatchObject({ primary_identifier: doi, access_status: "error" });
    expect(entry).toMatchObject({ outcome: "error", paper_identifiers: [] });
  });

  it("omits the sole unrelated Crossref citation candidate", async () => {
    vi.stubEnv("CROSSREF_MAILTO", "fixture@example.invalid");
    const doi = "10.4444/synthetic-unrelated-paper";
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ status: "ok", "message-type": "work-list",
      message: { "total-results": 1, items: [{ DOI: doi, title: ["An unrelated synthetic title"] }] } })));
    const { entry, content } = await callSlowTool("resolve_doi", { doi_or_citation: "Synthetic sleep duration review" });
    expect(content).toMatchObject({ data: { resolved_doi: null, candidates: [{ doi }] } });
    expect(entry).toMatchObject({ outcome: "slow", paper_identifiers: [] });
  });
  async function account() {
    const store = new InMemoryResearchContributorAccessStore();
    const service = new ResearchContributorAccessService({ store, identitySecret: Buffer.alloc(32, 19) });
    const accountKey = service.accountKeyForSubject(subject);
    const at = receivedAt.toISOString();
    await store.saveAccount({ accountKey, status: "REVOKED", mode: null, agreement: null, noticeVersion: null,
      createdAt: at, updatedAt: at, activatedAt: null, revokedAt: at });
    return { service, accountKey };
  }

  it("defaults ordinary accounts off and listed developer accounts on, with explicit overrides", async () => {
    const { service, accountKey } = await account();
    const dev = { ASKRIGOR_DEV_ACCOUNT_KEYS: researchAccountReference(accountKey) };
    await expect(keepFailedSearches(service, accountKey, {})).resolves.toBe(false);
    await expect(keepFailedSearches(service, accountKey, dev)).resolves.toBe(true);
    await expect(keepFailedSearches(service, accountKey, { ASKRIGOR_KEEP_FAILED_SEARCHES_DEFAULT: "enabled" })).resolves.toBe(true);
    await expect(keepFailedSearches(service, "no-account", dev)).resolves.toBeUndefined();
    await expect(service.setKeepFailedSearches(accountKey, false)).resolves.toBe(true);
    await expect(keepFailedSearches(service, accountKey, dev)).resolves.toBe(false);
    await expect(service.setKeepFailedSearches(accountKey, true)).resolves.toBe(true);
    await expect(keepFailedSearches(service, accountKey, {})).resolves.toBe(true);
  });

  it("recognizes input refusals from the actual AskRigor runtime schema", async () => {
    const record = vi.fn<(entry: ResearchErrorLogEntry) => Promise<void>>().mockResolvedValue();
    const transport = new ResearchErrorLogTransport({ record, sweep: async () => 0 }, "/mcp");
    vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const server = createAskRigorServer();
    try {
      await server.connect(transport);
      transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id: 1, params: {
        name: "search_pubmed", arguments: { query: "sleep review", page_size: "wrong" },
        _meta: { "openai/locale": "en" },
      } });
      await vi.waitFor(() => expect(record).toHaveBeenCalledOnce());
      expect(record).toHaveBeenCalledWith(expect.objectContaining({ kind: "validation_error", source: "server", app: "chatgpt" }));
    } finally {
      await server.close();
    }
  });

  it.each([true, false])("logs the real SDK output-schema rejection without its private content (structured=%s)", async (structured) => {
    const record = vi.fn<(entry: ResearchErrorLogEntry) => Promise<void>>().mockResolvedValue();
    const transport = new ResearchErrorLogTransport({ record, sweep: async () => 0 }, "/mcp/gemini");
    const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const server = new McpServer({ name: "fixture", version: "1.0.0" });
    server.registerTool("validate_study_method_audit", { outputSchema: z.strictObject({ valid: z.boolean() }) },
      async () => ({ content: [{ type: "text" as const, text: "synthetic-private-response" }],
        ...(structured ? { structuredContent: { valid: true, "synthetic-private-field": "synthetic-private-value" } } : {}) }));
    try {
      await server.connect(transport);
      transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id: 1, params: {
        name: "validate_study_method_audit", arguments: {},
      } });
      await vi.waitFor(() => expect(record).toHaveBeenCalledOnce());
      expect(record).toHaveBeenCalledWith(expect.objectContaining({ kind: "internal_error", source: "server", app: "gemini",
        shape: expect.objectContaining({ failure_reason: "output_schema_invalid" }), paper_identifiers: [] }));
      expect(JSON.stringify(record.mock.calls)).not.toContain("synthetic-private");
      expect(sent.mock.calls).toHaveLength(1);
    } finally {
      await server.close();
    }
  });

  it("keeps shape only for SDK validation, raw throws without a provider attempt, and unsigned calls", async () => {
    const { service, accountKey } = await account();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
    vi.stubEnv("ASKRIGOR_KEEP_FAILED_SEARCHES_DEFAULT", "");
    const entries: ResearchErrorLogEntry[] = [];
    const recordWithFailedSearchPreference = vi.fn<NonNullable<
      ConstructorParameters<typeof ResearchErrorLogTransport>[0]["recordWithFailedSearchPreference"]>>().mockResolvedValue();
    const store = { record: async (entry: ResearchErrorLogEntry) => { entries.push(entry); }, sweep: async () => 0,
      recordWithFailedSearchPreference };
    const transport = new ResearchErrorLogTransport(store, "/mcp/claude", service);
    const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const server = new McpServer({ name: "fixture", version: "1.0.0" });
    server.registerTool("search_pubmed", { inputSchema: { query: z.string().min(1), page_size: z.number().optional() } },
      async () => { throw new Error("private original exception"); });
    const privateExtra: MessageExtraInfo = {
      authInfo: { token: "private token", clientId: "private app id", scopes: [RESEARCH_USE_SCOPE],
        expiresAt: Date.now() / 1_000 + 300, extra: { subject } },
    };
    const receive = (id: number, args: Record<string, unknown>, extra?: MessageExtraInfo) => {
      const message: JSONRPCMessage = { jsonrpc: "2.0", method: "tools/call", id,
        params: { name: "search_pubmed", arguments: args } };
      transport.onmessage?.(message, extra);
    };
    try {
      await server.connect(transport);
      receive(1, { query: "sleep review", page_size: "invalid private value" }, privateExtra);
      await vi.waitFor(() => expect(entries).toHaveLength(1));
      expect(entries[0]).toMatchObject({ outcome: "error", kind: "validation_error", app: "claude",
        shape: { fields: ["page_size", "query"], word_counts: { query: 2 }, options: {} } });
      expect(entries[0]).not.toHaveProperty("search_words");
      await service.setKeepFailedSearches(accountKey, true);
      receive(2, { query: "sleep review" }, privateExtra);
      await vi.waitFor(() => expect(entries).toHaveLength(2));
      expect(entries[1]).toMatchObject({ outcome: "error", kind: "internal_error" });
      receive(3, { query: "sleep research" }, undefined);
      await vi.waitFor(() => expect(entries).toHaveLength(3));
      expect(entries.every((entry) => !Object.hasOwn(entry, "search_words"))).toBe(true);
      expect(recordWithFailedSearchPreference).not.toHaveBeenCalled();
      expect(sent).toHaveBeenCalledTimes(3);
      expect(JSON.stringify(entries)).not.toMatch(/private|synthetic-account/u);
    } finally {
      await server.close();
    }
  });

  it.each([414, 501])("records an upstream PubMed %s and a pre-dispatch error", async (status) => {
    const { service, accountKey } = await account();
    const record = vi.fn().mockResolvedValue(undefined);
    const recordWithFailedSearchPreference = vi.fn().mockResolvedValue(undefined);
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
    vi.stubEnv("ASKRIGOR_KEEP_FAILED_SEARCHES_DEFAULT", "");
    vi.stubEnv("NCBI_EMAIL", "fixture@example.invalid");
    await service.setKeepFailedSearches(accountKey, true);
    const fetch = vi.fn(async () => new Response(null, { status }));
    vi.stubGlobal("fetch", fetch);
    const transport = new ResearchErrorLogTransport({ record, recordWithFailedSearchPreference, sweep: async () => 0 },
      "/mcp/claude", service);
    vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const server = createAskRigorServer();
    const extra: MessageExtraInfo = { authInfo: { token: "synthetic", clientId: "synthetic", scopes: [RESEARCH_USE_SCOPE],
      expiresAt: Date.now() / 1_000 + 300, extra: { subject } } };
    const receive = (id: number, args: Record<string, unknown>) => transport.onmessage?.({ jsonrpc: "2.0",
      method: "tools/call", id, params: { name: "search_pubmed", arguments: args } }, extra);
    try {
      await server.connect(transport);
      receive(1, { query: "sleep ABC123 review", cursor: "synthetic-invalid-cursor" });
      await vi.waitFor(() => expect(record).toHaveBeenCalledOnce());
      expect(record.mock.calls[0]![0]).not.toHaveProperty("search_words");
      expect(fetch).not.toHaveBeenCalled();
      receive(2, { query: "sleep ABC123 review" });
      if (status === 414) {
        await vi.waitFor(() => expect(record).toHaveBeenCalledTimes(2));
        expect(record.mock.calls[1]![0]).toMatchObject({ kind: "source_http_error", source: "pubmed", http_status_class: "4xx",
          shape: { word_counts: { query: 3 } } });
        expect(record.mock.calls[1]![0]).not.toHaveProperty("search_words");
        expect(recordWithFailedSearchPreference).not.toHaveBeenCalled();
      } else {
        await vi.waitFor(() => expect(recordWithFailedSearchPreference).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
          kind: "source_http_error", source: "pubmed", search_words: { query: "sleep review" },
        }), accountKey, false));
      }
      expect(fetch).toHaveBeenCalledOnce();
    } finally {
      await server.close();
    }
  });

  it("keeps only the citation shape when Crossref rejects it, without changing the tool result", async () => {
    const { service, accountKey } = await account();
    await service.setKeepFailedSearches(accountKey, true);
    const record = vi.fn().mockResolvedValue(undefined);
    const recordWithFailedSearchPreference = vi.fn().mockResolvedValue(undefined);
    vi.stubEnv("CROSSREF_MAILTO", "fixture@example.invalid");
    const fetch = vi.fn(async () => new Response(null, { status: 400 }));
    vi.stubGlobal("fetch", fetch);
    const transport = new ResearchErrorLogTransport({ record, recordWithFailedSearchPreference, sweep: async () => 0 },
      "/mcp/claude", service);
    const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const server = createAskRigorServer();
    try {
      await server.connect(transport);
      transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id: 1, params: {
        name: "resolve_doi", arguments: { doi_or_citation: "Synthetic title for a sleep review" },
      } }, { authInfo: { token: "synthetic", clientId: "synthetic", scopes: [RESEARCH_USE_SCOPE],
        expiresAt: Date.now() / 1_000 + 300, extra: { subject } } });
      await vi.waitFor(() => expect(record).toHaveBeenCalledOnce());
      expect(fetch).toHaveBeenCalledOnce();
      expect(recordWithFailedSearchPreference).not.toHaveBeenCalled();
      expect(record.mock.calls[0]![0]).toMatchObject({ outcome: "error", source: "crossref",
        kind: "source_http_error", http_status_class: "4xx",
        shape: { fields: ["doi_or_citation"], word_counts: { doi_or_citation: 6 }, options: {} },
      });
      expect(record.mock.calls[0]![0]).not.toHaveProperty("search_words");
      expect(sent.mock.calls[0]?.[0]).toMatchObject({ result: { isError: true, structuredContent: {
        access_status: "error", data: { resolved_doi: null, candidates: [] },
        error: { code: "crossref_request_failed", message: "Crossref request failed", retryable: false },
      } } });
      expect(sent.mock.calls[0]?.[0]).not.toHaveProperty("result.structuredContent.error.http_status");
    } finally {
      await server.close();
    }
  });

  it.each([
    { fallback: 403, keepWords: false }, { fallback: 414, keepWords: false },
    { fallback: "unknown", keepWords: false }, { fallback: 408, keepWords: true },
    { fallback: 425, keepWords: true }, { fallback: 429, keepWords: true }, { fallback: 501, keepWords: true },
  ] as const)(
    "accounts for PubMed fallback outcome $fallback when logging a Europe PMC outage", async ({ fallback, keepWords }) => {
      const { service, accountKey } = await account();
      await service.setKeepFailedSearches(accountKey, true);
      const record = vi.fn().mockResolvedValue(undefined);
      const recordWithFailedSearchPreference = vi.fn().mockResolvedValue(undefined);
      vi.stubEnv("NCBI_EMAIL", "fixture@example.invalid");
      const fetch = vi.fn(async (input: URL) => {
        if (input.hostname === "www.ebi.ac.uk") return new Response(null, { status: 501 });
        if (input.hostname !== "eutils.ncbi.nlm.nih.gov") throw new Error("Unexpected fixture host");
        return fallback === "unknown" ? new Promise<Response>(() => {}) : new Response(null, { status: fallback });
      });
      vi.stubGlobal("fetch", fetch);
      vi.useFakeTimers();
      const transport = new ResearchErrorLogTransport({ record, recordWithFailedSearchPreference, sweep: async () => 0 },
        "/mcp/claude", service);
      const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
      const server = createAskRigorServer();
      try {
        await server.connect(transport);
        transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id: 1, params: {
          name: "search_europe_pmc", arguments: { query: "sleep review" },
        } }, { authInfo: { token: "synthetic", clientId: "synthetic", scopes: [RESEARCH_USE_SCOPE],
          expiresAt: Date.now() / 1_000 + 300, extra: { subject } } });
        await vi.runAllTimersAsync();
        const [primary, ...fallbackRequests] = fetch.mock.calls.map(([url]) => url.hostname);
        expect(primary).toBe("www.ebi.ac.uk");
        expect(fallbackRequests).not.toHaveLength(0);
        expect(new Set(fallbackRequests)).toEqual(new Set(["eutils.ncbi.nlm.nih.gov"]));
        const expected = { outcome: "error", source: "europe_pmc", kind: "source_http_error", http_status_class: "5xx",
          shape: { fields: ["query"], word_counts: { query: 2 }, options: {} } };
        if (keepWords) {
          expect(record).not.toHaveBeenCalled();
          expect(recordWithFailedSearchPreference).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ ...expected, search_words: { query: "sleep review" } }), accountKey, expect.any(Boolean),
          );
        } else {
          expect(recordWithFailedSearchPreference).not.toHaveBeenCalled();
          expect(record).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(expected));
          expect(record.mock.calls[0]![0]).not.toHaveProperty("search_words");
        }
        expect(sent.mock.calls[0]?.[0]).toMatchObject({ result: { isError: true, structuredContent: {
          provider: "europe_pmc", error: { http_status: 501 },
        } } });
        expect(sent.mock.calls[0]?.[0]).not.toHaveProperty("result.structuredContent.pubmed_search_instead");
      } finally {
        vi.useRealTimers();
        await server.close();
      }
    },
  );

  it.each([true, false])("drops Unpaywall metadata on a full-text failure (metadata match: %s)", async (matches) => {
    const doi = "10.4444/synthetic-paper";
    const pdfUrl = "https://publisher.example.invalid/synthetic-paper.pdf";
    vi.stubEnv("ASKRIGOR_UNPAYWALL_EMAIL", "fixture@example.invalid");
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.hostname === "www.ebi.ac.uk") return Response.json({ hitCount: 0, request: {
        queryString: `DOI:"${doi}"`, cursorMark: "*", pageSize: 10,
      }, resultList: { result: [] } });
      if (url.hostname !== "api.unpaywall.org") throw new Error("Unexpected fixture request");
      return Response.json({ doi: matches ? doi.toUpperCase() : "10.4444/synthetic-mismatch", is_oa: true,
        oa_status: "gold", best_oa_location: { url_for_pdf: pdfUrl } });
    }));
    const download = vi.spyOn(sourceHttp, "fetchDiscoveredDocument").mockRejectedValue(new sourceHttp.UpstreamHttpError(503));
    const record = vi.fn().mockResolvedValue(undefined);
    const transport = new ResearchErrorLogTransport({ record, sweep: async () => 0 }, "/mcp");
    const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const server = createAskRigorServer();
    try {
      await server.connect(transport);
      transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id: 1, params: {
        name: "acquire_open_full_text", arguments: { doi },
      } });
      await vi.waitFor(() => expect(record).toHaveBeenCalledOnce());
      expect(sent.mock.calls[0]?.[0]).toMatchObject({ result: { structuredContent: { status: "possibly_useful_lead" } } });
      if (matches) expect(download).toHaveBeenCalledWith(pdfUrl, undefined);
      else expect(download).not.toHaveBeenCalled();
      expect(record.mock.calls[0]![0]).toMatchObject({ outcome: "error", source: "unpaywall",
        ...(matches ? { kind: "source_http_error", http_status_class: "5xx" } : {}),
        paper_identifiers: [],
      });
    } finally {
      await server.close();
    }
  });

  it.each(["pmcid", "pmid", "doi", "declared-doi", "pmcid-missing-doi"])("keeps only the lookup key declared by the XML (%s)", async (given) => {
    const pmcid = "PMC894217654361";
    const pmid = "894217654362";
    const metadataPmid = "894217654363";
    const doi = "10.4444/synthetic-europe-pmc-lookup";
    const xml = (await readFile(new URL("fixtures/europe-pmc/full-text.xml", import.meta.url), "utf8"))
      .replace("PMC1234567", pmcid).replace("40123456", pmid)
      .replace('<article-id pub-id-type="doi">10.1234/recorded.example</article-id>',
        (given === "declared-doi" || given === "pmcid") ? `<article-id pub-id-type="doi">${doi.toUpperCase()}</article-id>` : "");
    vi.stubGlobal("fetch", vi.fn(async (input: URL) => {
      if (input.hostname === "eutils.ncbi.nlm.nih.gov" && input.searchParams.get("db") === "pmc") return new Response(null, { status: 404 });
      if (input.hostname !== "www.ebi.ac.uk") throw new Error("Unexpected fixture host");
      if (input.pathname.endsWith("/search")) return Response.json({ hitCount: 1, request: {
        queryString: input.searchParams.get("query"), cursorMark: "*", pageSize: 10,
      }, resultList: { result: [{ source: "MED", id: metadataPmid, pmid: metadataPmid,
        pmcid: pmcid.toLowerCase(), doi: doi.toUpperCase(), ...(given === "pmid" ? { id: pmid, pmid } : {}),
      }] } });
      if (input.pathname.endsWith(`/${pmcid}/fullTextXML`)) return new Response(xml);
      throw new Error("Unexpected fixture path");
    }));
    const args = given === "pmcid" || given === "pmcid-missing-doi" ? { doi, pmcid: pmcid.toLowerCase() } : given === "pmid" ? { pmid } : { doi };
    const { entry, content } = await callSlowTool("acquire_open_full_text", args);
    if (given === "doi" || given === "pmcid-missing-doi") {
      expect(content).toMatchObject({ status: "possibly_useful_lead", discovery_attempts: expect.arrayContaining([
        { route: "europe_pmc", result: "identity_mismatch", identifier: pmcid }
      ]) });
      expect(entry.paper_identifiers).toEqual([]);
      return;
    }
    expect(content).toMatchObject({ status: "full_text_available",
      source: { provider: "europe_pmc", pmcid, pmid, identity_verification: "pmcid_exact" } });
    expect(entry).toMatchObject({ outcome: "slow", paper_identifiers: given === "pmcid" ? [{ type: "pmcid", value: pmcid }]
      : given === "declared-doi" ? [{ type: "doi", value: doi }] : [] });
  });

  it.each([
    { declaration: "DOI: 10.4444/synthetic-study", identity: "doi_exact", keep: true },
    { declaration: "DOI: https://doi.org/10.4444/SYNTHETIC-STUDY", identity: "title_match", keep: true },
    { declaration: "DOI: 10.4444/synthetic-study.other", identity: "doi_exact", keep: false },
    { declaration: "DOI: 10.4444/synthetic-other-paper", identity: "title_match", keep: false },
    { declaration: "Related paper 10.4444/synthetic-study", identity: "doi_exact", keep: false },
    { declaration: "DOI: 10.4444/synthetic-study.other\nDOI: 10.4444/synthetic-study", identity: "doi_exact", keep: false },
  ])("logs only the lookup DOI a supplied copy declares exactly ($declaration)", async ({ declaration, identity, keep }) => {
    const doi = "10.4444/synthetic-study";
    const pmid = "894217654359";
    const pmcid = "PMC894217654360";
    const title = "A synthetic study of two candidate copies";
    vi.stubEnv("ASKRIGOR_UNPAYWALL_EMAIL", "");
    vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
      if (url.hostname === "eutils.ncbi.nlm.nih.gov" && url.searchParams.get("db") === "pmc") return new Response(null, { status: 404 });
      if (url.hostname !== "www.ebi.ac.uk") throw new Error("Unexpected fixture host");
      if (url.pathname.endsWith("/search")) return Response.json({ hitCount: 1, request: {
        queryString: url.searchParams.get("query"), cursorMark: "*", pageSize: 10,
      }, resultList: { result: [{ source: "MED", id: pmid, pmid, pmcid, doi, title, pubYear: "2026" }] } });
      if (url.pathname.endsWith(`/${pmcid}/fullTextXML`)) return new Response(null, { status: 404 });
      throw new Error("Unexpected fixture path");
    }));
    const { entry, content } = await callSlowTool("acquire_open_full_text", { pmcid, later_inputs: { doi: doi.toUpperCase() },
      candidate_texts: [{ url: "https://repository.example.invalid/study", retrieved_via: "client_search_index",
        text: syntheticArticleText(`${title}\n2026\n${declaration}`) }] });
    expect(content).toMatchObject({ status: "full_text_available",
      source: { provider: "client_supplied", doi, pmid, pmcid, identity_verification: identity } });
    expect(content).not.toHaveProperty("fullTextDeclaredDoi");
    expect(entry).toMatchObject({ outcome: "slow", paper_identifiers: keep ? [{ type: "doi", value: doi }] : [] });
  });

  it.each(["exact", "mismatch", "ambiguous"])("drops Europe PMC metadata on a full-text failure (%s)", async (match) => {
    const pmcid = "PMC894217654321";
    const pmid = "894217654322";
    const doi = "10.4444/synthetic-europe-pmc-paper";
    const exact = { source: "MED", id: pmid, pmid, pmcid, doi: doi.toUpperCase() };
    const mismatch = { ...exact, pmcid: "PMC894217654323" };
    const records = match === "exact" ? [exact, mismatch] : match === "ambiguous" ? [exact, exact] : [mismatch];
    const fullText = vi.fn(() => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      if (url.hostname === "eutils.ncbi.nlm.nih.gov" && url.searchParams.get("db") === "pmc") return new Response(null, { status: 404 });
      if (url.hostname !== "www.ebi.ac.uk") throw new Error("Unexpected fixture host");
      if (url.pathname.endsWith("/search")) return Response.json({ hitCount: records.length, request: {
        queryString: url.searchParams.get("query"), cursorMark: "*", pageSize: 10,
      }, resultList: { result: records } });
      if (url.pathname.endsWith(`/${pmcid}/fullTextXML`)) return fullText();
      throw new Error("Unexpected fixture path");
    }));
    vi.useFakeTimers();
    const record = vi.fn().mockResolvedValue(undefined);
    const transport = new ResearchErrorLogTransport({ record, sweep: async () => 0 }, "/mcp");
    const sent = vi.spyOn(StreamableHTTPServerTransport.prototype, "send").mockResolvedValue();
    const server = createAskRigorServer();
    try {
      await server.connect(transport);
      transport.onmessage?.({ jsonrpc: "2.0", method: "tools/call", id: 1, params: {
        name: "acquire_open_full_text", arguments: { pmcid },
      } });
      await vi.runAllTimersAsync();
      expect(record).toHaveBeenCalledOnce();
      expect(fullText).toHaveBeenCalled();
      expect(sent.mock.calls[0]?.[0]).toMatchObject({ result: { structuredContent: { status: "possibly_useful_lead" } } });
      expect(record.mock.calls[0]![0]).toMatchObject({ outcome: "error", source: "europe_pmc",
        kind: "source_http_error", http_status_class: "5xx",
        paper_identifiers: [],
      });
    } finally {
      vi.useRealTimers();
      await server.close();
    }
  });
});

describe("error-log storage", () => {
  it.each([
    { stored: false, defaultOn: true, retain: false },
    { stored: true, defaultOn: false, retain: true },
    { stored: null, defaultOn: true, retain: true },
    { stored: undefined, defaultOn: true, retain: false },
  ])("locks the account through the insert using $stored and default $defaultOn", async ({ stored, defaultOn, retain }) => {
    const words = { query: "sleep review" };
    const entry = buildResearchErrorLogEntry({ ...base, input: words, result: errorResult, keepWords: true, attemptedSources })!;
    expect(entry).toHaveProperty("search_words", words);
    if (entry.outcome !== "error") throw new Error("expected error entry");
    const query = vi.fn(async (sql: string, _values?: unknown[]) =>
      sql.startsWith("SELECT") ? { rows: stored === undefined ? [] : [{ keep_failed_searches: stored }] } : { rows: [] });
    const release = vi.fn();
    const outsideQuery = vi.fn();
    const store = new PostgresResearchErrorLogStore({
      connect: async () => ({ query, release }), query: outsideQuery,
    } as unknown as Pool);
    await store.recordWithFailedSearchPreference(entry, "synthetic-account-key", defaultOn);
    expect(query.mock.calls.map(([sql]) => sql.split(/\s/u, 1)[0])).toEqual(["BEGIN", "SELECT", "INSERT", "COMMIT"]);
    expect(query).toHaveBeenNthCalledWith(2,
      "SELECT keep_failed_searches FROM living_evidence.research_use_accounts WHERE account_key = $1 FOR UPDATE",
      ["synthetic-account-key"]);
    const insertBindings = query.mock.calls[2]![1]!;
    expect(insertBindings[10]).toEqual(retain ? words : null);
    expect(insertBindings).not.toContain("synthetic-account-key");
    expect(outsideQuery).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });

  it.each([true, false])("falls back to a shape-only insert after a preference read timeout only if rollback succeeds (%s)", async (rollbackSucceeds) => {
    const entry = buildResearchErrorLogEntry({ ...base, input: { query: "sleep review" }, result: errorResult,
      keepWords: true, attemptedSources })!;
    if (entry.outcome !== "error") throw new Error("expected error entry");
    expect(entry).toHaveProperty("search_words");
    const steps: string[] = [];
    const query = vi.fn(async (sql: string) => {
      steps.push(sql.split(/\s/u, 1)[0]!);
      if (sql.startsWith("SELECT")) throw Object.assign(new Error("fixture preference lock timeout"), { code: "55P03" });
      if (sql === "ROLLBACK" && !rollbackSucceeds) throw new Error("fixture rollback failure");
      return { rows: [] };
    });
    const release = vi.fn(() => { steps.push("RELEASE"); });
    const outsideQuery = vi.fn(async (_sql: string, _bindings: unknown[]) => { steps.push("INSERT"); });
    const store = new PostgresResearchErrorLogStore({
      connect: async () => ({ query, release }), query: outsideQuery,
    } as unknown as Pool);
    const write = store.recordWithFailedSearchPreference(entry, "synthetic-account-key", true);
    if (rollbackSucceeds) {
      await write;
      expect(steps).toEqual(["BEGIN", "SELECT", "ROLLBACK", "RELEASE", "INSERT"]);
      expect(outsideQuery).toHaveBeenCalledOnce();
      const [sql, bindings] = outsideQuery.mock.calls[0]!;
      expect(sql).toMatch(/^INSERT INTO living_evidence\.research_error_log/u);
      expect(bindings.slice(9, 13)).toEqual([entry.shape, null, null, null]);
      expect(bindings).not.toContain("synthetic-account-key");
    } else {
      await expect(write).rejects.toThrow("fixture rollback failure");
      expect(steps).toEqual(["BEGIN", "SELECT", "ROLLBACK", "RELEASE"]);
      expect(outsideQuery).not.toHaveBeenCalled();
      expect(release).toHaveBeenCalledWith(true);
    }
  });

  it.each(["INSERT", "COMMIT"] as const)("rolls back a failed %s without attempting a second insert", async (failingStatement) => {
    const entry = buildResearchErrorLogEntry({ ...base, input: { query: "sleep review" }, result: errorResult,
      keepWords: true, attemptedSources })!;
    if (entry.outcome !== "error") throw new Error("expected error entry");
    const query = vi.fn(async (sql: string) => {
      if (sql.startsWith(failingStatement)) throw new Error("fixture write failure");
      return { rows: [{ keep_failed_searches: true }] };
    });
    const release = vi.fn();
    const outsideQuery = vi.fn();
    const store = new PostgresResearchErrorLogStore({
      connect: async () => ({ query, release }), query: outsideQuery,
    } as unknown as Pool);
    await expect(store.recordWithFailedSearchPreference(entry, "synthetic-account-key", false))
      .rejects.toThrow("fixture write failure");
    expect(query.mock.calls.map(([sql]) => sql.split(/\s/u, 1)[0]))
      .toEqual(["BEGIN", "SELECT", "INSERT", ...(failingStatement === "COMMIT" ? ["COMMIT"] : []), "ROLLBACK"]);
    expect(outsideQuery).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });
  it("sweeps rows at the exact 30-day boundary using only their timestamp", async () => {
    const now = new Date("2026-11-28T12:00:00.000Z");
    const boundary = now.getTime() - RESEARCH_ERROR_LOG_RETENTION_MS;
    const live = new Set([boundary - 1, boundary, boundary + 1, now.getTime()]);
    const query = vi.fn(async (sql: string, [cutoff]: [Date]) => {
      expect(sql).toBe("DELETE FROM living_evidence.research_error_log WHERE received_at <= $1");
      expect(cutoff.toISOString()).toBe("2026-10-29T12:00:00.000Z");
      let rowCount = 0;
      for (const stamp of live) {
        if (stamp <= cutoff.getTime() && live.delete(stamp)) rowCount++;
      }
      return { rowCount };
    });
    const store = new PostgresResearchErrorLogStore({ query } as unknown as Pool);
    await expect(store.sweep(now)).resolves.toBe(2);
    expect([...live]).toEqual([boundary + 1, now.getTime()]);
  });

  it("uses an unlogged table and keeps operator access separate from the runtime", async () => {
    const migration = await readFile(new URL("../packages/evidence-repository/migrations/0045_research_error_log.sql", import.meta.url), "utf8");
    expect(migration).toContain("CREATE UNLOGGED TABLE IF NOT EXISTS research_error_log");
    expect(migration).toContain("GRANT SELECT (received_at) ON TABLE research_error_log TO askrigor_research_access");
    expect(migration).toContain("GRANT SELECT ON TABLE research_error_log TO askrigor_error_log_reader");
    expect(migration).not.toMatch(/GRANT SELECT ON TABLE research_error_log TO askrigor_research_access/u);
  });
});
