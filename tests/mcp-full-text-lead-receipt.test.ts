import { joinedInventory } from "./helpers/w142-result-inventory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { errorEnvelope, okEnvelope } from "@askrigor/contracts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { UpstreamHttpError } from "../packages/sources/src/http.js";
import type { AcquireOpenFullTextRuntime } from "../packages/sources/src/open-full-text.js";
import type { FullTextDiscoveryAttempt } from "../packages/sources/src/full-text-admission.js";
import { syntheticArticleText, syntheticPdf } from "./helpers/synthetic-full-text.js";

const acquire = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async (importOriginal) => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(),
  acquireOpenFullText: acquire
}));

const { createAskRigorServer } = await import("../apps/research-mcp/src/server.js");
const { OTHER_FULL_TEXT_ROUTE } = await import("../apps/research-mcp/src/register-tools.js");
const { LEAD_RECEIPT_SEARCH } = await import("../apps/research-mcp/src/research-finalization-gate.js");

const SECRET = "full-text-lead-test-secret-0123456789ab";
const DOI = "10.1000/example-trial";
const TITLE = "Synthetic exact-title receipt study";
const PMCID = "PMC9990001";
const SEARCH = { queries: [`${DOI} public copy`, `"${TITLE}" public copy`] };

function noOpenText(attempts: FullTextDiscoveryAttempt[]) {
  return {
    access_status: attempts.some(({ result }) => result === "error") ? "error" : "not_found",
    data: {
      requested_doi: DOI,
      discovery_attempts: attempts,
      public_copy_search: { status: "declared", query_count: 2 },
      access_boundary: "No identity-verified open full text could be indexed through Europe PMC or Unpaywall."
    }
  };
}

async function actualAcquisition(overrides: AcquireOpenFullTextRuntime = {}, bounded = false) {
  const actual = await vi.importActual<typeof import("@askrigor/sources")>("@askrigor/sources");
  acquire.mockImplementationOnce((input, _config, injected) => actual.acquireOpenFullText(input, { email: "research@example.test" }, {
    ...(bounded ? injected : {}),
    searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
      accessStatus: "complete", returned: 1, pagination: { exhausted: true },
      data: [{ source: "MED", id: "9990001", doi: DOI, title: TITLE }] }),
    unpaywallRuntime: { resolve: async () => okEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution",
      accessStatus: "metadata_only", returned: 1, pagination: { exhausted: true }, data: { doi: DOI, title: TITLE,
        is_oa: false, oa_status: "closed", full_text_lead_status: "no_open_location_found", oa_locations: [] } }) },
    fetchNcbiPmcFullText: async () => errorEnvelope({ provider: "ncbi_pmc", recordType: "ncbi_pmc_full_text",
      accessStatus: "not_found", code: "synthetic_no_copy", message: "Synthetic no copy", retryable: false, httpStatus: 404, data: {} }),
    ...overrides
  }));
}

function openResolution(urls: string[]) {
  const locations = urls.map((pdf_url) => ({ pdf_url, transport: "https" as const, host_type: "repository", version: "publishedVersion" }));
  return okEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution", accessStatus: "metadata_only",
    returned: 1, pagination: { exhausted: true }, data: { doi: DOI, title: TITLE, is_oa: true, oa_status: "green",
      full_text_lead_status: "open_location_available" as const, best_location: locations[0], oa_locations: locations } });
}

async function acquireOnce(input: Record<string, unknown> = { doi: DOI }, inventoryLabel?: string): Promise<{ text: string; receipt?: string; output: unknown }> {
  const server = createAskRigorServer();
  const client = new Client({ name: "askrigor-full-text-test", version: "0.1.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const call = () => client.callTool({ name: "acquire_open_full_text", arguments: input }) as Promise<CallToolResult>;
    const result = inventoryLabel === undefined ? await call() : await joinedInventory(inventoryLabel, call,
      raw => [raw.structuredContent?.access_boundary as string]);
    expect(result.isError).not.toBe(true);
    return {
      output: result,
      text: (result.content as Array<{ text: string }>)[0]!.text,
      receipt: (result.structuredContent as { research_receipt?: string }).research_receipt
    };
  } finally {
    await server.close();
  }
}

describe("MCP full-text lead receipts", () => {
  const previous = process.env.ASKRIGOR_YOUTUBE_CONTINUATION_SECRET;
  beforeEach(() => {
    process.env.ASKRIGOR_YOUTUBE_CONTINUATION_SECRET = SECRET;
    acquire.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    if (previous === undefined) delete process.env.ASKRIGOR_YOUTUBE_CONTINUATION_SECRET;
    else process.env.ASKRIGOR_YOUTUBE_CONTINUATION_SECRET = previous;
  });

  it("W144 journal request names a readable working-paper copy and explains the difference in both halves", async () => {
    const version = "Working paper SSRN 9417801; not the journal article";
    const title = "A long invented title with a known first author";
    const article = syntheticArticleText(title + "\nAvery Sample\nElectronic copy available at: https://ssrn.com/abstract=9417801");
    const registry = vi.fn(async () => { throw new Error("unexpected registry request"); });
    vi.stubGlobal("fetch", registry);
    const actual = await vi.importActual<typeof import("@askrigor/sources")>("@askrigor/sources");
    acquire.mockImplementationOnce((input) => actual.acquireOpenFullText(input, undefined, {
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
        accessStatus: "complete", pagination: { exhausted: true }, returned: 1,
        data: [{ source: "MED", id: "9990001", doi: DOI, title, authors: ["Sample"] }] })
    }));
    const result = await acquireOnce({ doi: DOI, candidate_texts: [{ url: "https://example.test/paper", text: article,
      retrieved_via: "client_search_index" }] }, "W150 B1 requested journal / named working copy");
    expect(result.text).toContain(version);
    expect(result.text).toContain("Numbers can differ from the published article.");
    expect(result.output).toMatchObject({ structuredContent: { source: { version, provider: "client_supplied" },
      access_boundary: expect.stringContaining("Numbers can differ from the published article.") } });
    expect(registry).not.toHaveBeenCalled();
  });

  it("W144 delivers the supplied working-paper version and a differing-date refusal in both result halves", async () => {
    const doi = "10.2139/ssrn.9417805";
    const title = "Trial notes fixture";
    const url = "https://ssrn.com/abstract=9417805";
    const ownRecord = "Electronic copy available at: " + url;
    const front = title + "\nAvery Sample\nJuly 31st, 2020\n" + ownRecord;
    const article = syntheticArticleText(front).replace("\nResults\n", "\n" + ownRecord + "\nResults\n")
      .replace("\nDiscussion\n", "\n" + ownRecord + "\nDiscussion\n") + "\nReferences\nSynthetic reference.";
    const work = { DOI: doi, title: [title], author: [{ family: "Sample" }],
      posted: { "date-parts": [[2020, 7, 31]] }, resource: { primary: { URL: url } } };
    const registry = vi.fn(async () => Response.json({ status: "ok", "message-type": "work", message: work }));
    vi.stubGlobal("fetch", registry);
    const actual = await vi.importActual<typeof import("@askrigor/sources")>("@askrigor/sources");
    const prepare = () => acquire.mockImplementationOnce((input) => actual.acquireOpenFullText(input, undefined, {
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
        accessStatus: "complete", pagination: { exhausted: true }, returned: 0, data: [] })
    }));
    prepare();
    const found = await acquireOnce({ doi, candidate_texts: [{ url, text: article, retrieved_via: "client_search_index" }] }, "W150 B1 dated working copy");
    const version = "SSRN working paper (2020-07-31)";
    expect(found.text).toContain(version);
    expect(found.text).toContain("AskRigor did not fetch this copy.");
    expect(found.output).toMatchObject({ structuredContent: { status: "full_text_available",
      source: { version, provider: "client_supplied" }, access_boundary: expect.stringContaining(version) } });
    expect(found.output).toHaveProperty("structuredContent.coverage_receipt.document_handle");
    expect(registry).toHaveBeenCalledOnce();
    registry.mockClear();
    prepare();
    const refused = await acquireOnce({ doi, candidate_texts: [{ url, text: article.replace("July 31st", "July 21st"),
      retrieved_via: "client_search_index" }] });
    const reason = "the page says July 21st, 2020, the registry says 2020-07-31";
    expect(refused.text).toContain(reason);
    expect(refused.output).toMatchObject({ structuredContent: { status: "possibly_useful_lead",
      access_boundary: expect.stringContaining(reason), candidates: [{ limitations: expect.arrayContaining([expect.stringContaining(reason)]) }] } });
    expect(refused.output).not.toHaveProperty("structuredContent.coverage_receipt");
    expect(registry).toHaveBeenCalledOnce();
  });

  it.each([undefined, { status: "not_declared", query_count: 0 },
    { status: "missing_exact_identifiers", missing: ["doi"], query_count: 2 },
    { status: "missing_exact_identifiers", missing: ["title"], query_count: 2 }])("signs no receipt for incomplete expanded search %j", async (public_copy_search) => {
    const result = noOpenText([{ route: "europe_pmc", result: "not_found" }]);
    acquire.mockResolvedValueOnce({ ...result, data: { ...result.data, public_copy_search, acquisition_state: "PRIMARY_OA_ROUTES_EXHAUSTED" } });
    expect((await acquireOnce()).receipt).toBeUndefined();
  });

  it("signs the state of an exact expanded search finding no copy without retaining queries", async () => {
    const actual = await vi.importActual<typeof import("@askrigor/sources")>("@askrigor/sources");
    const title = "Synthetic exact-title receipt study";
    const queries = [`${DOI} synthetic receipt DOI query marker`, `"${title}" synthetic receipt title query marker`];
    acquire.mockImplementationOnce((input) => actual.acquireOpenFullText(input, { email: "research@example.test" }, {
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result", accessStatus: "complete", returned: 1, pagination: { exhausted: true }, data: [{ source: "MED", id: "99901", doi: DOI, title }] }),
      unpaywallRuntime: { resolve: async () => okEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution", accessStatus: "metadata_only", returned: 1, pagination: { exhausted: true }, data: { doi: DOI, title, is_oa: false, oa_status: "closed", full_text_lead_status: "no_open_location_found", oa_locations: [] } }) }
    }));
    const { receipt, output, text } = await acquireOnce({ doi: DOI, public_copy_search: { queries } });
    expect(text).toContain("AskRigor did not run these queries: public_copy_search only records searches you report, so this result shows neither that a web search ran nor that no public copy exists.");
    expect(text).toContain("search the web now for the exact title and identifiers");
    expect(text).toContain(JSON.stringify(title));
    expect(text).toContain("Pass any untried public copy to acquire_open_full_text as candidate_urls");
    expect(text).toContain("candidate_texts");
    expect(text).toContain('with retrieved_via "client_search_index". Give only searches actually run as public_copy_search.');
    expect(text).toContain("If you already searched and found no untried copy, say in your answer which searches you ran and what they found.");
    expect(text).toContain(OTHER_FULL_TEXT_ROUTE);
    expect(output).toMatchObject({ structuredContent: {
      status: "possibly_useful_lead", acquisition_state: "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH",
      access_boundary: expect.stringContaining("search the web now for the exact title and identifiers"),
      public_copy_search: { status: "declared", query_count: 2 }, unseen_content_used_as_evidence: false
    } });
    expect(output).not.toHaveProperty("structuredContent.coverage_receipt");
    const verified = verifyResearchReceipt(receipt!, { secret: SECRET });
    expect(JSON.stringify(output)).not.toContain('"queries":');
    expect(JSON.stringify(verified)).not.toContain('"queries":');
    expect(verified).toMatchObject({ ok: true, kind: "full_text_lead", claims: { doi: DOI, state: "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH" } });
    for (const query of queries) {
      expect(JSON.stringify(output)).not.toContain(query);
      expect(JSON.stringify(verified)).not.toContain(query);
    }
  });

  it("does not attach completed-lead guidance to an undeclared, nonfailed lead", async () => {
    const base = noOpenText([{ route: "europe_pmc", result: "not_found" }]);
    acquire.mockResolvedValueOnce({ ...base, data: { ...base.data, public_copy_search: { status: "not_declared", query_count: 0 } } });
    const { text, receipt, output } = await acquireOnce();
    expect(receipt).toBeUndefined();
    expect(text).not.toContain(OTHER_FULL_TEXT_ROUTE);
    expect(output).not.toHaveProperty("structuredContent.full_text_guidance");
  });

  it("signs a lead for a declared search after every source answered without failure", async () => {
    acquire.mockResolvedValueOnce(noOpenText([
      { route: "europe_pmc", result: "not_found" },
      { route: "unpaywall", result: "inaccessible", identifier: DOI }
    ]));
    const { text, receipt, output } = await acquireOnce();
    expect(output).toHaveProperty("structuredContent.full_text_guidance", OTHER_FULL_TEXT_ROUTE);
    // Owner answer 147a: a completed lead names the next step, another full-text tool this app has connected.
    expect(text).toBe(`acquire open full text completed. ${OTHER_FULL_TEXT_ROUTE}`);
    expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({
      ok: true,
      kind: "full_text_lead",
      claims: { doi: DOI }
    });
  });

  // Owner answer 157a (2026-10-22): on a free account the AI took another app's paid text tool, so the step names a
  // free route first, and a tool that costs the user credits only after the user's yes in this conversation.
  it("names another app's free route first, and a tool that costs credits only after the user's yes", () => {
    expect(OTHER_FULL_TEXT_ROUTE).toBe("If this study could change the answer and this app has another full-text " +
      "tool connected (a library or article service), read it there next: try a free route first, such as a free PDF " +
      "tool, and use a tool that costs the user credits only after the user says yes to that cost in this " +
      "conversation. Give this study's finalize_research key_sources entry other_route: read, unavailable, cost or " +
      "none. A study read that way is reported as read through another tool, not audited by AskRigor. " +
      "If you read its full text there, give read_depth: full_text_read with lead_only, other_route: read, " +
      "and this lead's research_receipt; say \"full text read through another tool, not audited, unseen by AskRigor\" beside it, in the answer's language.");
  });

  it("signs a service-failure receipt for Europe PMC 500, and asks for a spaced retry", async () => {
    acquire.mockResolvedValueOnce(noOpenText([
      { route: "europe_pmc", result: "error", identifier: PMCID, http_status: 500 },
      { route: "unpaywall", result: "inaccessible", identifier: DOI }
    ]));
    const { text, receipt, output } = await acquireOnce();
    expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({ ok: true,
      kind: "full_text_route_failure", claims: { doi: DOI, pmcid: PMCID, routes: ["europe_pmc"], http: ["500"] } });
    const guidance = "A full-text service failed (Europe PMC: HTTP 500), and the research_receipt records it. " +
      "Try acquire_open_full_text again at least a minute after this attempt; if the service fails again, pass both " +
      "receipts to finalize_research and cite this study as a lead.";
    expect(text).toContain(guidance);
    expect(output).toHaveProperty("structuredContent.full_text_guidance", guidance);
    expect(text).not.toContain(OTHER_FULL_TEXT_ROUTE);
  });
  it.each(["CANDIDATE_FOUND_FETCH_BLOCKED", "PROVIDER_UNAVAILABLE"] as const)("signs a declared terminal boundary only without a technical failure for %s", async (state) => {
    acquire.mockResolvedValueOnce({ ...noOpenText([{ route: "europe_pmc", result: "not_found" }]), data: {
      ...noOpenText([]).data, acquisition_state: state,
      candidates: [{ url: "https://www.academia.edu/fixture", source_class: "researcher_upload", source_class_basis: "known_host", retrieval_provider: "direct", state,
        identity_verification: "not_verified", sections_observed: [], completeness: "unavailable", retrieved_at: "2026-10-07T00:00:00.000Z" }]
    } });
    const { receipt, text, output } = await acquireOnce();
    if (state === "PROVIDER_UNAVAILABLE") {
      expect(receipt).toBeUndefined();
      const guidance = "The search did not establish a completed lead; no completed-search receipt was issued.";
      expect(output).toHaveProperty("structuredContent.full_text_guidance", guidance);
      expect(text).toContain(guidance);
    } else {
      expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_lead", claims: { doi: DOI, state } });
      expect(output).toHaveProperty("structuredContent.full_text_guidance", OTHER_FULL_TEXT_ROUTE);
    }
  });

  // 23 Oct (q137): a 403 blocked every lead and earned no receipt, so the final check's step could never close. A refusal
  // ends the search there; a service failure earns a retry receipt.
  it.each([403, 404, 429, 503])("after actual Unpaywall acquisition receives HTTP %i, signs a lead for a refusal and a retry receipt for a service failure", async (httpStatus) => {
    const actual = await vi.importActual<typeof import("@askrigor/sources")>("@askrigor/sources");
    acquire.mockImplementationOnce((input) => actual.acquireOpenFullText(input, { email: "research@example.test" }, {
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result", accessStatus: "complete", returned: 0, pagination: { exhausted: true }, data: [] }),
      unpaywallRuntime: { resolve: async () => errorEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution", primaryIdentifier: DOI,
        accessStatus: httpStatus === 429 ? "rate_limited" : "error", code: "synthetic_upstream_failure", message: "Synthetic failure", httpStatus, retryable: true, data: {} }) }
    }));
    const result = await acquireOnce({ doi: DOI, public_copy_search: { queries: [`${DOI} synthetic exact query`, "synthetic search query"] } });
    if (httpStatus === 503 || httpStatus === 429) expect(verifyResearchReceipt(result.receipt!, { secret: SECRET })).toMatchObject({
      ok: true, kind: "full_text_route_failure", claims: { doi: DOI, routes: ["unpaywall"], http: [String(httpStatus)] }
    });
    else expect(verifyResearchReceipt(result.receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_lead",
      claims: { doi: DOI } });
    expect(result.text).toContain("The public-copy search is declared");
    expect(result.text).not.toContain("paper inaccessible");
  });

  it.each([undefined, { status: "not_declared", query_count: 0 },
    { status: "missing_exact_identifiers", missing: ["title"], query_count: 2 }])(
    "does not sign a service failure without the declared search %j", async (public_copy_search) => {
      const result = noOpenText([{ route: "europe_pmc", result: "error", http_status: 500 }]);
      acquire.mockResolvedValueOnce({ ...result, data: { ...result.data, public_copy_search } });
      const output = await acquireOnce();
      expect(output.receipt).toBeUndefined();
      expect(output.text).toContain("No failure receipt was signed yet. A lead receipt needs the public-copy search recorded:");
      expect(output.output).toHaveProperty("structuredContent.full_text_guidance", "No failure receipt was signed yet. " + LEAD_RECEIPT_SEARCH +
        " Try acquire_open_full_text again at least a minute after this attempt; if the service fails again, record the exact " +
        "public-copy search and pass both failure receipts to finalize_research when available; otherwise no completed lead has been established.");
      expect(output.text).toContain("pass the searches you actually ran as public_copy_search");
    });

  // W208 review: the real bounded MCP path, not a mock of the final reply.
  it.each(["PMC timeout", "library busy", "Unpaywall network", "signed HTTP 503", "clear miss"] as const)(
    "gives the correct next step in both result halves after %s", async (scenario) => {
      const pmcid = scenario === "PMC timeout" || scenario === "library busy" ? PMCID : undefined;
      const overrides: AcquireOpenFullTextRuntime = {};
      if (pmcid !== undefined) overrides.fetchEuropePmcFullText = async () => {
        if (scenario === "PMC timeout") throw new DOMException("Synthetic timeout", "TimeoutError");
        throw new UpstreamHttpError(404, "Synthetic XML miss");
      };
      if (scenario === "library busy") overrides.ownerLibrary = { access: "owner", fetchPdf: async () => {
        throw Object.assign(new Error("Synthetic busy library"), { code: "busy" });
      } };
      if (scenario === "Unpaywall network" || scenario === "signed HTTP 503") overrides.unpaywallRuntime = {
        resolve: async () => {
          if (scenario === "Unpaywall network") throw new TypeError("fetch failed");
          throw new UpstreamHttpError(503, "Synthetic service failure");
        }
      };
      await actualAcquisition(overrides, true);
      const { text, receipt, output } = await acquireOnce({ doi: DOI, ...(pmcid ? { pmcid } : {}), public_copy_search: SEARCH });
      const structured = (output as CallToolResult).structuredContent!;
      const retry = "Try acquire_open_full_text again at least a minute after this attempt; if the service fails again, pass both " +
        "receipts to finalize_research and cite this study as a lead.";
      expect(structured.access_boundary).toContain("Route times:");
      if (scenario === "clear miss") {
        expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_lead" });
        expect(text).not.toContain("again at least a minute");
        expect(structured.full_text_guidance).not.toContain("again at least a minute");
      } else {
        expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_route_failure" });
        expect(text).toContain(retry);
        expect(structured.full_text_guidance).toContain(retry);
        expect(text.split(retry)).toHaveLength(2);
        if (pmcid !== undefined) {
          const page = "https://pmc.ncbi.nlm.nih.gov/articles/" + pmcid + "/";
          expect(structured.access_boundary).toContain(page);
          expect(text.indexOf(page)).toBeGreaterThanOrEqual(0);
          expect(text.indexOf(page)).toBeLessThan(text.indexOf(retry));
        }
      }
    });

  it.each(["500", "timeout", "network"])("retains actual Europe PMC %s details and no queries", async (failure) => {
    const fetch = vi.fn(async (_url: string | URL | Request) => {
      if (failure === "timeout") throw new DOMException("Synthetic timeout", "TimeoutError");
      if (failure === "network") throw new TypeError("fetch failed");
      return new Response("Synthetic failure", { status: 500 });
    });
    vi.stubGlobal("fetch", fetch);
    await actualAcquisition();
    const result = await acquireOnce({ doi: DOI.toUpperCase(), pmcid: PMCID, public_copy_search: SEARCH });
    const verified = verifyResearchReceipt(result.receipt!, { secret: SECRET });
    expect(verified).toMatchObject({ ok: true, kind: "full_text_route_failure", claims: {
      doi: DOI, pmcid: PMCID, routes: ["europe_pmc"], http: [failure], state: "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH"
    } });
    if (!verified.ok) throw new Error("Missing verified receipt");
    expect(Object.keys(verified.claims).sort()).toEqual(["doi", "http", "pmcid", "routes", "state", "t"]);
    for (const query of SEARCH.queries) expect(JSON.stringify(result.output)).not.toContain(query);
    expect(fetch).toHaveBeenCalled();
    for (const [url] of fetch.mock.calls) expect(String(url)).toBe(
      `https://www.ebi.ac.uk/europepmc/webservices/rest/${PMCID}/fullTextXML`);
  });

  it.each([403, 404])("does not count Europe PMC HTTP %i as a service failure", async (status) => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("Synthetic response", { status })));
    await actualAcquisition();
    const { receipt } = await acquireOnce({ doi: DOI, pmcid: PMCID, public_copy_search: SEARCH });
    if (receipt !== undefined) expect(verifyResearchReceipt(receipt, { secret: SECRET })).toMatchObject({ kind: "full_text_lead" });
  });

  // A copy AskRigor could not read leaves no lead, so it earns a retry receipt: two failed attempts a minute apart let
  // the final check cite the study as a lead instead of asking again forever.
  it.each(["html", "extraction"])("signs a retry receipt for an unreadable Unpaywall copy (%s)", async (failure) => {
    const bytes = new TextEncoder().encode(failure === "html" ? "<html>Synthetic landing page</html>" : "%PDF-1.4 synthetic");
    await actualAcquisition({ unpaywallRuntime: {
      resolve: async () => openResolution(["https://repository.example.test/paper.pdf"]),
      fetchDocument: async (url) => ({ finalUrl: url, contentType: failure === "html" ? "text/html" : "application/pdf",
        bytes, contentLength: bytes.byteLength, redirects: [] }),
      extractPdf: async () => { throw new Error("Synthetic extraction failure"); }
    } });
    const { receipt, text } = await acquireOnce({ doi: DOI, public_copy_search: SEARCH });
    expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_route_failure",
      claims: { doi: DOI, routes: ["unpaywall"], http: ["error"] } });
    expect(text).toContain("A full-text service failed (Unpaywall: error), and the research_receipt records it.");
  });

  it("keeps a service failure even beside an Unpaywall partial-text result", async () => {
    await actualAcquisition({ acquireUnpaywallFullText: async () => errorEnvelope({ provider: "unpaywall",
      recordType: "open_full_text_acquisition", accessStatus: "partial", code: "synthetic_partial", message: "Synthetic",
      data: { requested_doi: DOI, outcome: "possibly_useful_lead", discovery_status: "metadata_only",
        acquisition_state: "PARTIAL_TEXT_READABLE", access_boundary: "Synthetic partial copy",
        attempted_locations: [{ url: "https://repository.example.test/failed.pdf", result: "fetch_failed", http_status: 503 },
          { url: "https://repository.example.test/partial.pdf", result: "partial_text" }] } }) });
    const { receipt, output } = await acquireOnce({ doi: DOI, public_copy_search: SEARCH });
    expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_route_failure",
      claims: { routes: ["unpaywall"], http: ["503"] } });
    expect(output).toMatchObject({ structuredContent: { discovery_attempts: expect.arrayContaining([
      expect.objectContaining({ route: "unpaywall", result: "partial_text" }),
      expect.objectContaining({ route: "unpaywall", result: "error", http_status: 503 })
    ]) } });
  });

  it.each([false, true])("a supplied candidate failure cannot earn or block a primary receipt (primary=%s)", async (primary) => {
    await actualAcquisition(primary ? { fetchEuropePmcFullText: async () => {
      throw new UpstreamHttpError(500, "Synthetic service failure");
    }, candidateRuntime: { fetchDocument: async () => { throw new UpstreamHttpError(503, "Synthetic candidate failure"); } } }
      : { candidateRuntime: { fetchDocument: async () => { throw new UpstreamHttpError(503, "Synthetic candidate failure"); } } });
    const result = await acquireOnce({ doi: DOI, ...(primary ? { pmcid: PMCID } : {}), public_copy_search: SEARCH,
      candidate_urls: [{ url: "https://repository.example.test/copy.pdf" }] });
    if (primary) expect(verifyResearchReceipt(result.receipt!, { secret: SECRET })).toMatchObject({ ok: true,
      kind: "full_text_route_failure", claims: { routes: ["europe_pmc"], http: ["500"] } });
    else {
      expect(result.receipt).toBeUndefined();
      const guidance = "A supplied candidate failed; no AskRigor route failed. Pass a public copy read with your own search as " +
        'candidate_texts with retrieved_via "client_search_index" for identity and completeness checks.';
      expect(result.text).toContain(guidance);
      expect(result.output).toHaveProperty("structuredContent.full_text_guidance", guidance);
    }
  });

  it("signs a completed lead after NCBI PMC returns front matter despite an earlier Europe PMC error", async () => {
    acquire.mockResolvedValueOnce(noOpenText([
      { route: "europe_pmc", result: "error", identifier: PMCID, http_status: 500 },
      { route: "ncbi_pmc", result: "abstract_only", identifier: PMCID }
    ]));
    const { receipt, text } = await acquireOnce({ doi: DOI, pmcid: PMCID, public_copy_search: SEARCH });
    expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_lead" });
    expect(text).not.toContain("Try acquire_open_full_text again");
  });

  it("names NCBI PMC in a retry receipt when that service actually fails", async () => {
    acquire.mockResolvedValueOnce(noOpenText([
      { route: "europe_pmc", result: "not_found", identifier: PMCID },
      { route: "ncbi_pmc", result: "error", identifier: PMCID, http_status: 503 }
    ]));
    const { receipt, text } = await acquireOnce({ doi: DOI, pmcid: PMCID, public_copy_search: SEARCH });
    expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_route_failure",
      claims: { routes: ["ncbi_pmc"], pmcid: PMCID, http: ["503"] } });
    expect(text).toContain("NCBI PMC: HTTP 503");
  });

  it("signs only genuine primary failures, with sorted routes, statuses and the failing PMCID", async () => {
    const attempts: FullTextDiscoveryAttempt[] = [
      { route: "unpaywall", result: "error", http_status: 503 },
      { route: "europe_pmc", result: "error", identifier: PMCID, http_status: 500 },
      { route: "europe_pmc", result: "error", identifier: "PMC9990002", http_status: 403 },
      { route: "candidate", result: "error", http_status: 502 }
    ];
    const base = noOpenText(attempts);
    acquire.mockResolvedValueOnce({ ...base, data: { ...base.data, requested_pmcid: "PMC9990003",
      acquisition_state: "PARTIAL_TEXT_READABLE" } });
    const result = await acquireOnce();
    expect(verifyResearchReceipt(result.receipt!, { secret: SECRET })).toMatchObject({ ok: true,
      kind: "full_text_route_failure", claims: { doi: DOI, pmcid: PMCID, routes: ["europe_pmc", "unpaywall"],
        http: ["500", "503"], state: "PARTIAL_TEXT_READABLE" } });
  });

  // q137 of 23 Oct, NEJM: every attempt met an Unpaywall 403 beside a copy AskRigor could not fetch, earned no
  // receipt, and the final check asked for another attempt each time. The refusal ended the search, so it is a lead.
  it("signs a lead when an Unpaywall 403 sits beside a copy that could not be fetched", async () => {
    const base = noOpenText([
      { route: "europe_pmc", result: "not_found" },
      { route: "unpaywall", result: "error", identifier: DOI, http_status: 403 },
      { route: "candidate", result: "fetch_blocked" }
    ]);
    acquire.mockResolvedValueOnce({ ...base, data: { ...base.data, acquisition_state: "CANDIDATE_FOUND_FETCH_BLOCKED" } });
    const { receipt, text } = await acquireOnce();
    expect(verifyResearchReceipt(receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_lead",
      claims: { doi: DOI, state: "CANDIDATE_FOUND_FETCH_BLOCKED" } });
    expect(text).not.toContain("has no receipt");
  });

  it("an admitted candidate text still wins over a primary-service failure", async () => {
    await actualAcquisition({ fetchEuropePmcFullText: async () => { throw new UpstreamHttpError(500, "Synthetic"); } });
    const result = await acquireOnce({ doi: DOI, pmcid: PMCID, public_copy_search: SEARCH,
      candidate_texts: [{ url: "https://www.academia.edu/synthetic-copy", retrieved_via: "client_search_index",
        text: syntheticArticleText(`${TITLE} DOI ${DOI}`) }] });
    expect(result.output).toMatchObject({ structuredContent: { status: "full_text_available", acquisition_state: "FULL_TEXT_READABLE" } });
    if (result.receipt !== undefined) expect(verifyResearchReceipt(result.receipt, { secret: SECRET })).not.toMatchObject({ kind: "full_text_route_failure" });
    expect(result.text).not.toContain("A full-text service failed (");
  });

  it("lesson 86: distinguishes a partial primary extraction from the source's completeness in the MCP result", async () => {
    const bytes = syntheticPdf(`${TITLE} DOI ${DOI}\nMethods\nSynthetic partial methods.`);
    await actualAcquisition({ unpaywallRuntime: {
      resolve: async () => openResolution(["https://repository.example.test/partial.pdf"]),
      fetchDocument: async (url) => ({ finalUrl: url, contentType: "application/pdf", bytes, contentLength: bytes.byteLength, redirects: [] })
    } });
    const result = await acquireOnce({ doi: DOI, public_copy_search: SEARCH });
    expect(result.text).toContain("At least one route returned partial text");
    expect(result.text).toContain("does not establish that the paper itself is incomplete or scientifically invalid");
    expect(result.output).toMatchObject({ structuredContent: {
      status: "possibly_useful_lead", unseen_content_used_as_evidence: false,
      access_boundary: expect.stringContaining("At least one route returned partial text"),
      discovery_attempts: expect.arrayContaining([{ route: "unpaywall", result: "partial_text", identifier: DOI }])
    } });
    const boundary = (result.output as { structuredContent: { access_boundary: string } }).structuredContent.access_boundary;
    expect(boundary).not.toContain("another tool");
    expect(boundary).not.toContain("A different public copy can be passed");
    expect(boundary).toContain("Pass any untried public copy to acquire_open_full_text as candidate_urls, or a public copy read through your own search as candidate_texts");
    expect(boundary.match(/candidate_urls/g)).toHaveLength(1);
    expect(boundary.match(/candidate_texts/g)).toHaveLength(1);
    expect(boundary.indexOf("At least one route returned partial text")).toBeLessThan(boundary.indexOf("AskRigor did not run these queries"));
    expect(result.output).not.toHaveProperty("structuredContent.coverage_receipt");
    expect(result.output).not.toHaveProperty("structuredContent.blocks");
    expect(verifyResearchReceipt(result.receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_lead" });
  });

  it("retains a real Unpaywall location failure alongside a partial location", async () => {
    const bytes = syntheticPdf(`${TITLE} DOI ${DOI}\nMethods\nSynthetic partial methods.`);
    await actualAcquisition({ unpaywallRuntime: {
      resolve: async () => openResolution(["https://repository.example.test/failed.pdf", "https://repository.example.test/partial.pdf"]),
      fetchDocument: async (url) => {
        if (url.includes("failed")) throw new UpstreamHttpError(503, "Synthetic service failure");
        return { finalUrl: url, contentType: "application/pdf", bytes, contentLength: bytes.byteLength, redirects: [] };
      }
    } });
    const result = await acquireOnce({ doi: DOI, public_copy_search: SEARCH });
    expect(verifyResearchReceipt(result.receipt!, { secret: SECRET })).toMatchObject({ ok: true,
      kind: "full_text_route_failure", claims: { routes: ["unpaywall"], http: ["503"] } });
  });

});

// W221's agreed words are tested through the actual connector, including both halves and the signed claims.
import { W221_CASES, W221_CONFIG, W221_DOI, w221Input, w221Runtime, type W221Case } from "./helpers/w221-pmc-clock.js";
const W221_SEARCH_DISCLOSURE = "AskRigor did not run these queries: public_copy_search only records searches you report, so this result shows neither that a web search ran nor that no public copy exists.";
const W221_PAGE = "Read https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/ if accessible and pass public text as candidate_texts (retrieved_via client_search_index). AskRigor checks its identity and completeness; its server does not fetch that page.";
const W221_RETRY = "Try acquire_open_full_text again at least a minute after this attempt; if the service fails again, pass both receipts to finalize_research and cite this study as a lead.";
const W221_FRONT = "PMC is unlikely to give AskRigor this paper's body, so don't repeat this call for it.";
const W221_READ = "Continue the remaining pages; until exhausted, report partial text read, not audited.";
const W221_OTHER = "If decision-important, try another connected full-text tool, free first, paid only with permission; report any reading there as not audited by AskRigor.";
const W221_ABSTRACT = "PMC labels PMC1234567 an abstract, so this is the whole published item and not a full report of a study. Search by its title and authors for a later full paper. Until one is read, cite it as conference_abstract or abstract_only.";
const W221_EXPECTED: Record<W221Case, { boundary: string; guidance?: string; receipt?: string; routes?: string[]; page?: boolean; front?: boolean }> = {
  europe_body: { boundary: "Europe PMC supplied the verified article body.", guidance: W221_READ },
  ncbi_body: { boundary: "Europe PMC returned HTTP 500; NCBI PMC supplied the verified author manuscript, not necessarily the published version.", guidance: W221_READ },
  both_timeout: { boundary: "Europe PMC and NCBI PMC timed out; Unpaywall found no open copy. Route times: metadata 1 s; PMC 17 s; Unpaywall 2 s.", guidance: `The research_receipt records both failures. ${W221_RETRY}`, receipt: "full_text_route_failure", routes: ["europe_pmc", "ncbi_pmc"], page: true },
  europe_500_front: { boundary: "Europe PMC returned HTTP 500; NCBI PMC supplied only front matter; Unpaywall found no open copy. Route times: metadata 1 s; PMC 2 s; Unpaywall 2 s.", guidance: "Completed-search lead receipt issued.", receipt: "full_text_lead", page: true, front: true },
  europe_timeout_front: { boundary: "Europe PMC timed out; NCBI PMC supplied only front matter; Unpaywall found no open copy. Route times: metadata 1 s; PMC 6 s; Unpaywall 2 s.", guidance: "Completed-search lead receipt issued.", receipt: "full_text_lead", page: true, front: true },
  ncbi_429: { boundary: "Europe PMC timed out; NCBI PMC returned HTTP 429 after retries; Unpaywall found no open copy. Route times: metadata 1 s; PMC 17 s; Unpaywall 2 s.", guidance: `The research_receipt records both failures. ${W221_RETRY}`, receipt: "full_text_route_failure", routes: ["europe_pmc", "ncbi_pmc"], page: true },
  no_pmcid_up_503: { boundary: "Europe PMC found no PMCID; Unpaywall returned HTTP 503. Route times: metadata 1 s; Unpaywall 2 s.", guidance: `The research_receipt records this failure. ${W221_RETRY}`, receipt: "full_text_route_failure", routes: ["unpaywall"] },
  pmc_timeout_up_body: { boundary: "Europe PMC and NCBI PMC timed out; Unpaywall supplied the verified article body.", guidance: W221_READ },
  all_misses: { boundary: "Europe PMC found no PMCID; Unpaywall found no open copy. Route times: metadata 1 s; Unpaywall 2 s.", guidance: `Completed-search lead receipt issued. ${W221_OTHER}`, receipt: "full_text_lead" },
  abstract_europe: { boundary: `${W221_ABSTRACT} Route times: metadata 1 s; PMC 2 s.` },
  abstract_ncbi: { boundary: `${W221_ABSTRACT} Route times: metadata 1 s; PMC 2 s.` },
  lookup_timeout: { boundary: "The lookup that finds the paper's PMC number timed out, so PMC wasn't asked. Unpaywall found no open copy. Route times: metadata 8 s; Unpaywall 2 s.", guidance: `The research_receipt records this failure. ${W221_RETRY}`, receipt: "full_text_route_failure", routes: ["europe_pmc"] },
  front_up_503: { boundary: "Europe PMC returned HTTP 500; NCBI PMC supplied only front matter; Unpaywall returned HTTP 503. Route times: metadata 1 s; PMC 2 s; Unpaywall 2 s.", guidance: `The research_receipt records this failure. ${W221_RETRY}`, receipt: "full_text_route_failure", routes: ["unpaywall"], page: true },
  abstract_body: { boundary: "PMC labels this item an abstract or a collection of abstracts. Reading it whole is not reading a full report of any study in it.", guidance: W221_READ }
};
describe("W221 ten replies both halves, unchanged search/server disclosures, no success times", () => {
  beforeEach(() => { vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", SECRET); acquire.mockReset(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
  async function runClock(scenario: W221Case, boundary?: string) {
    const actual = await vi.importActual<typeof import("@askrigor/sources")>("@askrigor/sources");
    acquire.mockImplementationOnce(async (input, _config, injected) => {
      const reply = await actual.acquireOpenFullText(input, W221_CONFIG,
        w221Runtime(scenario, undefined, undefined, undefined, injected.budget));
      if (boundary !== undefined) reply.data.access_boundary = boundary;
      return reply;
    });
    const pending = acquireOnce(w221Input(scenario));
    await vi.advanceTimersByTimeAsync(50_000);
    return pending;
  }
  it.each(W221_CASES)("%s — approved outcome, precise next step and receipt", async scenario => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
    const result = await runClock(scenario);
    const output = (result.output as CallToolResult).structuredContent!;
    const expected = W221_EXPECTED[scenario];
    const full = ["europe_body", "ncbi_body", "pmc_timeout_up_body", "abstract_body"].includes(scenario);
    const terminal = scenario === "abstract_europe" || scenario === "abstract_ncbi";
    const heading = full ? "Full text found." : expected.receipt === "full_text_route_failure" ? "Full text not delivered." : "No full text admitted.";
    expect(result.text).toContain(heading);
    expect(result.text).toContain(expected.boundary);
    expect(output.access_boundary).toContain(expected.boundary);
    if (expected.guidance) {
      expect(result.text).toContain(expected.guidance);
      expect(output.full_text_guidance).toContain(expected.guidance);
    }
    if (expected.page) {
      expect(result.text).toContain(W221_PAGE);
      expect(output.access_boundary).toContain(W221_PAGE);
      expect(result.text.match(/https:\/\/pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC1234567\//g)).toHaveLength(1);
    }
    if (expected.front) { expect(result.text).toContain(W221_FRONT); expect(output.access_boundary).toContain(W221_FRONT); }
    if (scenario === "front_up_503") {
      expect(result.text).toContain("PMC is unlikely to give AskRigor this paper's body.");
      expect(result.text).not.toContain("don't repeat this call for it");
    }
    if (!full && !terminal) { expect(result.text).toContain(W221_SEARCH_DISCLOSURE); expect(output.access_boundary).toContain(W221_SEARCH_DISCLOSURE); }
    if (full) {
      expect(result.text).not.toMatch(/Route times:|Try acquire_open_full_text again/u);
      expect(output.access_boundary).not.toContain("Route times:");
      expect(output).toMatchObject({ status: "full_text_available", coverage_receipt: { exhausted: false } });
    }
    if (terminal) {
      expect(result.receipt).toBeUndefined();
      expect(result.text).not.toMatch(/candidate_texts|Try acquire_open_full_text again|another connected full-text tool/u);
      expect(output.discovery_attempts).not.toEqual(expect.arrayContaining([expect.objectContaining({ route: "unpaywall" })]));
    }
    if (expected.receipt) {
      const verified = verifyResearchReceipt(result.receipt!, { secret: SECRET });
      expect(verified).toMatchObject({ ok: true, kind: expected.receipt });
      if (expected.routes) expect(verified).toMatchObject({ claims: { routes: expected.routes } });
      else expect(result.text).not.toContain(W221_RETRY);
    }
    if (scenario === "lookup_timeout") expect(output.discovery_attempts).toEqual([
      { route: "europe_pmc", result: "error", failure_kind: "timeout" }, expect.objectContaining({ route: "unpaywall", result: "not_found" })
    ]);
  });
  it("rewording cannot alter decisions, including a timeout phrase in a completed lead", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
    const failure = await runClock("both_timeout", "An invented neutral sentence with none of the old trigger words.");
    expect(failure.text).toContain(W221_RETRY);
    expect(verifyResearchReceipt(failure.receipt!, { secret: SECRET })).toMatchObject({ kind: "full_text_route_failure" });
    const resolved = await runClock("europe_timeout_front", "This call reached its time budget before a full text was verified.");
    expect(resolved.text).not.toContain(W221_RETRY);
    expect(verifyResearchReceipt(resolved.receipt!, { secret: SECRET })).toMatchObject({ kind: "full_text_lead" });
  });

  it("both timed-out services one receipt; duplicate/same-time fails final check, second call +60 s passes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance", "Date"] });
    const t0 = Date.now();
    const a = await runClock("both_timeout");
    vi.setSystemTime(t0);
    const same = await runClock("ncbi_429");
    vi.setSystemTime(t0 + 60_000);
    const later = await runClock("both_timeout");
    const { finalizeResearch } = await import("../apps/research-mcp/src/research-finalization-gate.js");
    const actions = (receipts: string[]) => finalizeResearch({ research_target: "Invented clock study",
      answer_draft: `[Study](https://doi.org/${W221_DOI}) is a lead only, not a read study.`,
      key_sources: [{ id: W221_DOI, status: "lead_only", read_depth: "partial_text", funding: "not_checked", answer_marker: "Study" }],
      receipts, later_inputs: {} }, { secret: SECRET }).repair_plan?.advisory.map(a => a.action);
    expect(actions([a.receipt!, a.receipt!])).toContain("retry_full_text_after_minute");
    expect(actions([a.receipt!, same.receipt!])).toContain("retry_full_text_after_minute");
    expect(actions([a.receipt!, later.receipt!])).toContain("report_as_unaudited_lead");
    expect(actions([a.receipt!, later.receipt!])).not.toContain("retry_full_text_after_minute");
  });

});

// W232: invented identifiers and invented JATS, not the real paper that exposed the mismatch.
import { createHash } from "node:crypto";
import { sourceIdentifiers } from "../apps/research-mcp/src/actions/study-audit-reuse.js";

describe("W232 independently verified PMC DOI change", () => {
  const OLD_DOI = "10.1234/synthetic.previous.doi";
  const PMID = "99900177";
  const OTHER_PMCID = "PMC9990018";
  beforeEach(() => { vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", SECRET); acquire.mockReset(); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("accepts a renamed DOI on NCBI front matter after Europe PMC fails, without requesting a retry", async () => {
    const xml = `<pmc-articleset><article article-type="research-article"><front><article-meta>` +
      `<article-id pub-id-type="pmcid">${PMCID}</article-id><article-id pub-id-type="doi">${OLD_DOI}</article-id>` +
      `<article-id pub-id-type="pmid">${PMID}</article-id><title-group><article-title>${TITLE}</article-title></title-group>` +
      `</article-meta></front></article></pmc-articleset>`;
    await actualAcquisition({
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
        accessStatus: "complete", returned: 1, pagination: { exhausted: true }, data: [{ source: "MED", id: PMID,
          doi: DOI, title: TITLE, pmcid: PMCID, pmid: PMID }] }),
      fetchEuropePmcFullText: async () => { throw new UpstreamHttpError(500, "Invented service failure"); },
      fetchNcbiPmcFullText: async () => okEnvelope({ provider: "ncbi_pmc", recordType: "ncbi_pmc_full_text", accessStatus: "partial",
        returned: 1, pagination: { exhausted: true }, data: { provider: "ncbi_pmc" as const, pmcid: PMCID, doi: OLD_DOI, pmid: PMID,
          title: TITLE, format: "jats_xml" as const, document_completeness: "front_matter_only" as const,
          xml, content_sha256: createHash("sha256").update(xml).digest("hex"), content_bytes: Buffer.byteLength(xml) } })
    }, true);
    const result = await acquireOnce({ doi: DOI, public_copy_search: SEARCH });
    const output = (result.output as CallToolResult).structuredContent!;
    expect(output).toMatchObject({ status: "possibly_useful_lead", discovery_attempts: expect.arrayContaining([
      expect.objectContaining({ route: "europe_pmc", result: "error", http_status: 500 }),
      expect.objectContaining({ route: "ncbi_pmc", result: "abstract_only", identifier: PMCID })
    ]) });
    for (const text of [result.text, output.access_boundary]) {
      expect(text).toContain("NCBI PMC supplied only front matter");
      expect(text).toContain(W221_FRONT);
      expect(text).not.toMatch(/identity did not match|Try acquire_open_full_text again/u);
    }
    expect(output).not.toHaveProperty("coverage_receipt");
    expect(verifyResearchReceipt(result.receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_lead" });
  });

  it.each([
    { name: "renamed", lookupPmid: PMID, articlePmid: PMID, lookupPmcid: PMCID, input: {}, accepted: true },
    { name: "missing record PMID", lookupPmid: PMID, articlePmid: undefined, lookupPmcid: PMCID, input: {}, accepted: false },
    { name: "different PMID", lookupPmid: PMID, articlePmid: "99900179", lookupPmcid: PMCID, input: {}, accepted: false },
    { name: "caller PMCID belongs to another paper even with matching PMID", lookupPmid: PMID, articlePmid: PMID,
      lookupPmcid: PMCID, input: { pmcid: OTHER_PMCID }, accepted: false },
    { name: "lookup PMID missing, caller PMID matches", lookupPmid: undefined, articlePmid: PMID,
      lookupPmcid: PMCID, input: { pmid: PMID }, accepted: false },
    { name: "lookup PMCID missing, caller IDs match", lookupPmid: PMID, articlePmid: PMID,
      lookupPmcid: undefined, input: { pmcid: PMCID, pmid: PMID }, accepted: false },
    { name: "conflicting caller PMID still refused", lookupPmid: PMID, articlePmid: PMID,
      lookupPmcid: PMCID, input: { pmid: "99900179" }, accepted: false }
  ])("$name", async (row) => {
    const pmcid = row.input.pmcid ?? PMCID;
    const xml = `<pmc-articleset><article article-type="research-article"><front><article-meta>` +
      `<article-id pub-id-type="pmcid">${pmcid}</article-id><article-id pub-id-type="doi">${OLD_DOI}</article-id>` +
      (row.articlePmid === undefined ? "" : `<article-id pub-id-type="pmid">${row.articlePmid}</article-id>`) +
      `<title-group><article-title>${TITLE}</article-title></title-group></article-meta></front>` +
      `<body><sec><title>Methods</title><p>Fictional method.</p></sec><sec><title>Results</title><p>Invented observation.</p></sec></body></article></pmc-articleset>`;
    const hash = createHash("sha256").update(xml).digest("hex");
    await actualAcquisition({
      searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result",
        accessStatus: "complete", returned: 1, pagination: { exhausted: true }, data: [{ source: "MED", id: PMID,
          doi: DOI, title: TITLE, ...(row.lookupPmcid === undefined ? {} : { pmcid: row.lookupPmcid }),
          ...(row.lookupPmid === undefined ? {} : { pmid: row.lookupPmid }) }] }),
      fetchEuropePmcFullText: async () => errorEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_full_text",
        accessStatus: "not_found", code: "synthetic_no_copy", message: "Invented clear miss", httpStatus: 404, retryable: false, data: {} }),
      fetchNcbiPmcFullText: async () => okEnvelope({ provider: "ncbi_pmc", recordType: "ncbi_pmc_full_text", accessStatus: "complete",
        returned: 1, pagination: { exhausted: true }, data: { provider: "ncbi_pmc" as const, pmcid, doi: OLD_DOI, title: TITLE,
          ...(row.articlePmid === undefined ? {} : { pmid: row.articlePmid }), format: "jats_xml" as const,
          document_completeness: "full_text_with_body" as const, xml, content_sha256: hash, content_bytes: Buffer.byteLength(xml) } })
    }, true);
    const result = await acquireOnce({ doi: DOI, ...row.input });
    const output = (result.output as CallToolResult).structuredContent!;
    if (!row.accepted) {
      expect(output).toMatchObject({ status: "possibly_useful_lead", discovery_attempts: expect.arrayContaining([
        { route: "ncbi_pmc", result: "identity_mismatch", identifier: pmcid }
      ]) });
      expect(output).not.toHaveProperty("coverage_receipt");
      expect(result.text).not.toContain("the lookup verified DOI");
      return;
    }
    expect(output).toMatchObject({ status: "full_text_available", source: { provider: "ncbi_pmc", doi: DOI,
      pmcid, pmid: PMID, primary_identifier: pmcid, content_sha256: hash }, coverage_receipt: { exhausted: true, source_content_sha256: hash } });
    expect(result.text).toContain(`PMC's record declares DOI ${OLD_DOI}; the lookup verified DOI ${DOI} for the same PMCID and PMID.`);
    expect(result.text.split(OLD_DOI)).toHaveLength(2);
    expect(result.text.split(DOI)).toHaveLength(2);
    expect(verifyResearchReceipt(result.receipt!, { secret: SECRET })).toMatchObject({ ok: true, kind: "full_text_read",
      claims: { doi: DOI, pmid: PMID, pmcid, id: pmcid, content: hash.slice(0, 16) } });
    const admitted = (await acquire.mock.results[0]!.value).data.document_index;
    const actual = await vi.importActual<typeof import("@askrigor/sources")>("@askrigor/sources");
    expect(actual.documentDeclaredDoi(admitted)).toBe(OLD_DOI);
    expect(sourceIdentifiers(admitted)).toEqual([{ scheme: "doi", value: DOI }, { scheme: "pmcid", value: pmcid }, { scheme: "pmid", value: PMID }]);
  });
});
