import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { errorEnvelope, okEnvelope } from "@askrigor/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  acquireOpenFullText, fetchNcbiPmcFullText, type AcquireOpenFullTextRuntime,
  type EuropePmcFullTextArticle
} from "../packages/sources/src/index.js";
import { failedPrimaryRoutes, hasFailedFullTextAcquisition } from "../packages/sources/src/full-text-admission.js";
import { createOpenFullTextExecutor } from "../apps/research-mcp/src/actions/open-full-text-route.js";

const PAPERS = [
  ["PMC5226887", "10.1056/NEJMoa1610384"],
  ["PMC9136933", "10.1016/j.ntt.2022.107089"],
  ["PMC11832326", "10.1097/DBP.0000000000001323"]
] as const;
const fixture = (id: string) => readFile(new URL(`fixtures/ncbi-pmc/${id}.xml`, import.meta.url), "utf8");
const asEuropeXml = (xml: string) => xml.replace(/<pmc-articleset([^>]*)><article/u, "<article$1").replace("</pmc-articleset>", "");
const metadata: NonNullable<AcquireOpenFullTextRuntime["searchEuropePmc"]> = async () =>
  okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result", pagination: { exhausted: true },
    returned: 0, accessStatus: "complete", data: [] });
const failedEurope: NonNullable<AcquireOpenFullTextRuntime["fetchEuropePmcFullText"]> = async () =>
  errorEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_full_text", accessStatus: "error",
    code: "synthetic_failure", message: "Synthetic failure", httpStatus: 503, retryable: true, data: {} });

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("PMC EFetch fallback", () => {
  it.each(PAPERS)("indexes the full wrapped manuscript structure %s (%s)", async (pmcid, doi) => {
    const xml = await fixture(pmcid);
    const fetch = vi.fn(async (input: URL) => {
      expect(input.origin).toBe("https://eutils.ncbi.nlm.nih.gov");
      expect(input.pathname).toBe("/entrez/eutils/efetch.fcgi");
      expect(input.searchParams.get("db")).toBe("pmc");
      expect(input.searchParams.get("id")).toBe(pmcid.slice(3));
      expect(input.searchParams.get("retmode")).toBe("xml");
      return new Response(xml);
    });
    vi.stubGlobal("fetch", fetch);
    const acquire = () => acquireOpenFullText({ pmcid, doi }, undefined,
      { searchEuropePmc: metadata, fetchEuropePmcFullText: failedEurope, tableFacts: true });
    const result = await acquire();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result.data).toMatchObject({ outcome: "full_text_indexed", discovery_attempts: [
      { route: "europe_pmc", result: "error", http_status: 503 },
      { route: "ncbi_pmc", result: "indexed", identifier: pmcid }
    ], document_index: { source: {
      provider: "ncbi_pmc", canonical_url: `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`,
      pmcid, doi, version: "author_manuscript", content_sha256: createHash("sha256").update(xml).digest("hex")
    } } });
    const page = await createOpenFullTextExecutor({ acquire: async () => result }).acquire({ pmcid, doi });
    expect(page).toMatchObject({ status: "full_text_available", source: { provider: "ncbi_pmc", version: "author_manuscript" } });
  });

  it("front matter resolves the PMC failure without a retry requirement", async () => {
    const pmcid = "PMC3727573";
    const xml = await fixture(pmcid);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(xml)));
    const result = await acquireOpenFullText({ pmcid }, undefined,
      { searchEuropePmc: metadata, fetchEuropePmcFullText: failedEurope });
    expect(result.access_status).toBe("partial");
    expect(result.error?.retryable).toBe(false);
    expect(result.data.access_boundary).toContain(`https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/`);
    expect(result.data.access_boundary).toContain("only front matter");
    expect(result.data.discovery_attempts).toEqual([
      expect.objectContaining({ route: "europe_pmc", result: "error" }),
      expect.objectContaining({ route: "ncbi_pmc", result: expect.stringMatching(/^(abstract_only|partial_text)$/u) })
    ]);
    expect(hasFailedFullTextAcquisition(result.data)).toBe(false);
    expect(failedPrimaryRoutes(result.data)).toEqual([]);
  });

  it("rejects the wrong PMCID and a DOI that is missing or differs", async () => {
    const [pmcid, doi] = PAPERS[0];
    const xml = await fixture(pmcid);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(xml)));
    const wrongPmc = await fetchNcbiPmcFullText("PMC9999999");
    expect(wrongPmc.error?.code).toBe("ncbi_pmc_full_text_identity_mismatch");
    const runtime = { searchEuropePmc: metadata, fetchEuropePmcFullText: failedEurope };
    const wrongDoi = await acquireOpenFullText({ pmcid, doi: "10.1000/other" }, undefined, runtime);
    expect(wrongDoi.data.discovery_attempts).toContainEqual({ route: "ncbi_pmc", result: "identity_mismatch", identifier: pmcid });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(xml.replace(doi, ""))));
    const missingDoi = await acquireOpenFullText({ pmcid, doi }, undefined, runtime);
    expect(missingDoi.data.discovery_attempts).toContainEqual({ route: "ncbi_pmc", result: "identity_mismatch", identifier: pmcid });
  });

  it.each(["europe_pmc", "ncbi_pmc"] as const)("after five seconds, %s can win and the other request is aborted", async (winner) => {
    const [pmcid, doi] = PAPERS[0];
    const xml = await fixture(pmcid);
    const europeXml = asEuropeXml(xml);
    const article: EuropePmcFullTextArticle = { pmcid, doi, format: "jats_xml", xml: europeXml,
      document_completeness: "full_text_with_body", content_sha256: createHash("sha256").update(europeXml).digest("hex"),
      content_bytes: Buffer.byteLength(europeXml) };
    vi.useFakeTimers();
    let europeSignal: AbortSignal | undefined;
    let ncbiSignal: AbortSignal | undefined;
    const ncbi = vi.fn(async (_id: string, options?: Parameters<typeof fetchNcbiPmcFullText>[1]) => {
      ncbiSignal = options?.signal;
      if (winner === "europe_pmc") return new Promise<never>(() => {});
      return okEnvelope({ provider: "ncbi_pmc", recordType: "ncbi_pmc_full_text", accessStatus: "complete",
        returned: 1, pagination: { exhausted: true },
        data: { ...article, provider: "ncbi_pmc" as const, xml, content_sha256: createHash("sha256").update(xml).digest("hex"),
          content_bytes: Buffer.byteLength(xml) } });
    });
    const resultPromise = acquireOpenFullText({ pmcid, doi }, undefined, {
      searchEuropePmc: metadata,
      fetchEuropePmcFullText: async (_id, options) => {
        europeSignal = options?.signal;
        if (winner === "ncbi_pmc") return new Promise<never>(() => {});
        await new Promise((resolve) => setTimeout(resolve, 5100));
        return okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_full_text", accessStatus: "complete",
          returned: 1, pagination: { exhausted: true }, data: article });
      },
      fetchNcbiPmcFullText: ncbi
    });
    await vi.advanceTimersByTimeAsync(4999);
    expect(ncbi).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(101);
    const result = await resultPromise;
    expect(ncbi).toHaveBeenCalledTimes(1);
    expect(result.data.document_index?.source.provider).toBe(winner);
    expect(result.data.discovery_attempts).toContainEqual({ route: winner === "europe_pmc" ? "ncbi_pmc" : "europe_pmc",
      result: "cancelled", identifier: pmcid });
    expect((winner === "europe_pmc" ? ncbiSignal : europeSignal)?.aborted).toBe(true);
  });

  it("keeps fast Europe PMC alone, preserving the existing bytes", async () => {
    const [pmcid, doi] = PAPERS[0];
    const xml = asEuropeXml(await fixture(pmcid));
    const ncbi = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(xml)));
    const result = await acquireOpenFullText({ pmcid, doi }, undefined,
      { searchEuropePmc: metadata, fetchNcbiPmcFullText: ncbi });
    expect(result.data.document_index?.source.provider).toBe("europe_pmc");
    expect(result.data.document_index?.source.content_sha256).toBe(createHash("sha256").update(xml).digest("hex"));
    expect(ncbi).not.toHaveBeenCalled();
  });
});
