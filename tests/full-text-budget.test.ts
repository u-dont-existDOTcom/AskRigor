import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { okEnvelope } from "@askrigor/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { acquireOpenFullText, FullTextBudget, fullTextSignal, canSignFullTextLead, type AcquireOpenFullTextRuntime } from "../packages/sources/src/index.js";
import { createOpenFullTextExecutor } from "../apps/research-mcp/src/actions/open-full-text-route.js";
import { syntheticArticleText } from "./helpers/synthetic-full-text.js";

const DOI = "10.1234/synthetic.budget";
const TITLE = "Synthetic full text budget study";
const CONFIG = { email: "research@example.test" };
const SEARCH = { queries: [DOI, TITLE] };
const metadata = async () => okEnvelope({
  provider: "europe_pmc", recordType: "europe_pmc_search_result", accessStatus: "complete",
  pagination: { exhausted: true }, returned: 1, data: [{ source: "MED", id: "999001", doi: DOI, title: TITLE }]
});
const closed = async () => okEnvelope({
  provider: "unpaywall", recordType: "open_access_location_resolution", accessStatus: "metadata_only",
  pagination: { exhausted: true }, returned: 1,
  data: { doi: DOI, title: TITLE, is_oa: false, oa_status: "closed", full_text_lead_status: "no_open_location_found" as const, oa_locations: [] }
});
const runtime = (budget = new FullTextBudget()): AcquireOpenFullTextRuntime => ({
  budget, searchEuropePmc: metadata, unpaywallRuntime: { resolve: closed }
});
const stuck = <T>() => new Promise<T>(() => {});
const useClock = () => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("bounded full-text acquisition (synthetic, no provider calls)", () => {
  it("stops a hanging lookup, records only attempted routes, and gives the known PMC page instead of fetching it", async () => {
    useClock();
    let signal: AbortSignal | undefined;
    const xml = vi.fn<typeof import("../packages/sources/src/europe-pmc-full-text.js").fetchEuropePmcFullText>(() => stuck());
    const ncbi = vi.fn<typeof import("../packages/sources/src/europe-pmc-full-text.js").fetchNcbiPmcFullText>(() => stuck());
    const resolve = vi.fn(closed);
    const budget = new FullTextBudget();
    const result = acquireOpenFullText({ doi: DOI, pmcid: "PMC1234567", public_copy_search: SEARCH }, CONFIG, {
      ...runtime(budget), searchEuropePmc: () => { signal = fullTextSignal(); return stuck<Awaited<ReturnType<typeof metadata>>>(); },
      fetchEuropePmcFullText: xml, fetchNcbiPmcFullText: ncbi, unpaywallRuntime: { resolve }
    });
    await vi.advanceTimersByTimeAsync(40_001);
    const { data } = await result;
    expect(signal?.aborted).toBe(true);
    expect(xml).toHaveBeenCalledTimes(1);
    expect(ncbi).toHaveBeenCalledTimes(1);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(data.discovery_attempts).toEqual(expect.arrayContaining([
      expect.objectContaining({ route: "europe_pmc", result: "error", failure_kind: "timeout" }),
      expect.objectContaining({ route: "ncbi_pmc", result: "error", failure_kind: "timeout" })
    ]));
    expect(data.acquisition_state).toBe("PROVIDER_UNAVAILABLE");
    expect(data.access_boundary).toContain("PMC 17 s");
    expect(data.access_boundary).toContain("https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/");
    expect(data.access_boundary).not.toMatch(/library|again in a minute/iu);
    expect(canSignFullTextLead(data)).toBe(false);
  });

  it("returns supplied preprint text without waiting for a guessed PDF or another slow candidate, preserving its version", async () => {
    const budget = new FullTextBudget();
    const guessed = vi.fn(async () => { throw new Error("must not retrieve guessed PDF"); });
    let candidateSignal: AbortSignal | undefined;
    const resolve = vi.fn(async () => okEnvelope({
      provider: "unpaywall", recordType: "open_access_location_resolution", accessStatus: "metadata_only",
      pagination: { exhausted: true }, returned: 1,
      data: { doi: DOI, title: TITLE, is_oa: true, oa_status: "green", full_text_lead_status: "open_location_available" as const,
        oa_locations: [{ pdf_url: "https://repository.example.test/guess.pdf", transport: "https" as const,
          host_type: "repository", version: "publishedVersion" }] }
    }));
    const rt: AcquireOpenFullTextRuntime = { ...runtime(budget), unpaywallRuntime: { resolve, fetchDocument: guessed },
      candidateRuntime: { fetchDocument: () => { candidateSignal = fullTextSignal(); return stuck(); } } };
    const executor = createOpenFullTextExecutor({ unpaywallConfig: CONFIG });
    const result = await executor.acquire({ doi: DOI,
      candidate_urls: [{ url: "https://example.test/slow" }],
      candidate_texts: [{ url: "https://www.biorxiv.org/content/fixture", retrieved_via: "client_search_index",
        text: syntheticArticleText(TITLE + "\nDOI " + DOI + "\nPreprint") }] }, rt);
    expect(result.status).toBe("full_text_available");
    expect(result).toMatchObject({ source: { version: "preprint", provider: "client_supplied" } });
    expect(result.access_boundary).toContain("Do not treat this as the published article");
    expect(JSON.stringify(result)).not.toContain("Route times:");
    expect(guessed).not.toHaveBeenCalled();
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(candidateSignal?.aborted).toBe(true);
  });

  it.each([40_001, 43_000, 43_999, 44_000])("keeps finished XML only before the first-page limit (%i ms)", async (finishedAt) => {
    const xml = (await readFile(new URL("fixtures/europe-pmc/full-text.xml", import.meta.url), "utf8"))
      .replaceAll("10.1234/recorded.example", DOI);
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const budget = new FullTextBudget();
    const executor = createOpenFullTextExecutor({ unpaywallConfig: CONFIG });
    const result = await executor.acquire({ doi: DOI, pmcid: "PMC1234567" }, {
      ...runtime(budget),
      fetchEuropePmcFullText: async () => {
        // Synchronous work can finish after its timer was due but before the timer fires.
        now = finishedAt;
        return okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_full_text", accessStatus: "complete",
          returned: 1, pagination: { exhausted: true }, data: { pmcid: "PMC1234567", doi: DOI, xml, format: "jats_xml",
            content_bytes: Buffer.byteLength(xml), content_sha256: createHash("sha256").update(xml).digest("hex"),
            document_completeness: "full_text_with_body" } });
      }
    });
    if (finishedAt < 44_000) {
      expect(result.status).toBe("full_text_available");
      expect(result).toHaveProperty("coverage_receipt.document_handle", expect.stringMatching(/^aft1_/u));
      expect(JSON.stringify(result)).not.toContain("Route times:");
    } else {
      expect(result.status).toBe("possibly_useful_lead");
      expect(result).not.toHaveProperty("coverage_receipt");
      expect(result.access_boundary).toContain("Route times:");
      expect(result.access_boundary).toContain("https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/");
    }
  });

  it("does not relax the route deadline for late metadata or unfinished work", async () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const budget = new FullTextBudget();
    await expect(budget.run("metadata", 25_000, async () => { now = 25_001; return "metadata"; }))
      .rejects.toMatchObject({ name: "TimeoutError" });
    expect(budget.timedOut).toBe(true);
  });

  it("reserves the final fifteen seconds for eligible library retrieval and refuses to start reading a late PDF", async () => {
    useClock();
    const bytes = new TextEncoder().encode("%PDF-1.4 synthetic fixture");
    const budget = new FullTextBudget();
    const fetchPdf = vi.fn(async () => {
      expect(budget.elapsed).toBeGreaterThanOrEqual(25_000);
      await new Promise<void>(resolve => setTimeout(resolve, 13_000));
      return { bytes, size: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") };
    });
    const extractPdf = vi.fn(async () => { throw new Error("must not start PDF extraction"); });
    const run = acquireOpenFullText({ doi: DOI, public_copy_search: SEARCH }, CONFIG, {
      ...runtime(budget), searchEuropePmc: () => stuck(), unpaywallRuntime: { resolve: () => stuck() },
      ownerLibrary: { access: "owner", fetchPdf }, candidateRuntime: { extractPdf }
    });
    await vi.advanceTimersByTimeAsync(40_000);
    const { data } = await run;
    expect(fetchPdf).toHaveBeenCalledTimes(1);
    expect(extractPdf).not.toHaveBeenCalled();
    expect(data.access_boundary).toContain("A file was found but was not read in time");
    expect(data.access_boundary).toContain("Owner library: 13 s");
    expect(data.document_index).toBeUndefined();
    expect(canSignFullTextLead(data)).toBe(false);
  });

  it("returns a lead when an asynchronous PDF extractor stalls; the actual parser has no separate worker", async () => {
    useClock();
    const bytes = new TextEncoder().encode("%PDF-1.4 synthetic fixture");
    let extractionSignal: AbortSignal | undefined;
    const rt = runtime();
    const run = acquireOpenFullText({ doi: DOI, public_copy_search: SEARCH }, CONFIG, {
      ...rt, ownerLibrary: { access: "owner", fetchPdf: async () => ({
        bytes, size: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex")
      }) }, candidateRuntime: { extractPdf: () => { extractionSignal = fullTextSignal(); return stuck(); } }
    });
    await vi.advanceTimersByTimeAsync(44_000);
    const { data } = await run;
    expect(extractionSignal?.aborted).toBe(true);
    expect(data.document_index).toBeUndefined();
    expect(data.access_boundary).toContain("A file was found but was not read in time");
  });

  it("cancels on client disconnect, issues no document handle, and gives a fresh retry an independent budget", async () => {
    const controller = new AbortController();
    const budget = new FullTextBudget(controller.signal);
    let signal: AbortSignal | undefined;
    const executor = createOpenFullTextExecutor({ unpaywallConfig: CONFIG });
    const pending = executor.acquire({ doi: DOI }, {
      ...runtime(budget), searchEuropePmc: () => { signal = fullTextSignal(); return stuck(); }
    });
    controller.abort();
    const result = await pending;
    expect(signal?.aborted).toBe(true);
    expect(result.status).toBe("possibly_useful_lead");
    expect(result).not.toHaveProperty("coverage_receipt");
    const later = await executor.acquire({ doi: DOI, candidate_texts: [{ url: "https://example.test/copy",
      text: syntheticArticleText(TITLE + "\nDOI " + DOI), retrieved_via: "client_search_index" }] }, runtime());
    expect(later.status).toBe("full_text_available");
  });

  it("offers no retry when routes answered clearly, and names no inaccessible library", async () => {
    const result = await acquireOpenFullText({ doi: DOI, public_copy_search: SEARCH }, CONFIG, runtime());
    expect(result.data.access_boundary).not.toMatch(/library|try the same acquisition again/iu);
    expect(canSignFullTextLead(result.data)).toBe(true);
  });
});
