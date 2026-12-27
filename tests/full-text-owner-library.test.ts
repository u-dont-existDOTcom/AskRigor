import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { okEnvelope } from "@askrigor/contracts";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createInfoAccessClient, InfoAccessError, infoAccessClientFromEnv } from "../apps/research-mcp/src/infoaccess-client.js";
import { verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import type { AcquireOpenFullTextInput, AcquireOpenFullTextRuntime } from "../packages/sources/src/open-full-text.js";
import { syntheticArticleText, syntheticBody, syntheticPdf } from "./helpers/synthetic-full-text.js";

const acquire = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async (importOriginal) => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(), acquireOpenFullText: acquire
}));
const actual = await vi.importActual<typeof import("@askrigor/sources")>("@askrigor/sources");
const { createAskRigorServer } = await import("../apps/research-mcp/src/server.js");
const { createOpenFullTextExecutor } = await import("../apps/research-mcp/src/actions/open-full-text-route.js");

const DOI = "10.1234/synthetic.library";
const TITLE = "Synthetic library study of fixture participants";
const URL = "https://www.researchgate.net/synthetic-public-copy";
const LIBRARY_URL = "https://infoaccess.example/pdf/private-library-link";
const TOKEN = "synthetic-dedicated-library-token";
const PROVIDER_MESSAGE = `Synthetic private provider detail ${LIBRARY_URL} ${TOKEN}`;
const CONFIG = { email: "test@example.test" };
const ABSTRACT = "Synthetic abstract of fixture participants and generated measurements. ".repeat(10);
const SEARCH = { queries: [`DOI ${DOI}`, `"${TITLE}"`] };
const FREE_AGREEMENT = { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
  eligibleDeidentifiedResearchContributionRequired: true, prohibitedPrivateAndRawContentExcluded: true,
  proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true } as const;
const FRONT = `${TITLE}\nDOI ${DOI}`;
const PARTIAL = `${FRONT}\nAbstract\n${ABSTRACT}\nMethods\n${syntheticBody("methods")}`;
const UNCONVENTIONAL_BODY = `Introduction\n${syntheticBody("assay procedures")}\n${syntheticBody("assay findings")}`;
const PDF_REFERENCES = "References\nSynthetic reference to earlier measurements.";
const UNCONVENTIONAL_ARTICLE = `${FRONT}\nAbstract\n${ABSTRACT}\nKeywords: assay\n${UNCONVENTIONAL_BODY}\n${PDF_REFERENCES}`;

let runtime: AcquireOpenFullTextRuntime;
let pdf: Uint8Array;
let advertisedHash: string | undefined;
let advertisedSize: number | undefined;
let outage: boolean;
let retrievalErrorCode: string | undefined;
let metadataFormat: "structured" | "resource" | "text" | "split";
let calls: Array<{ name: string; arguments: unknown }>;
let downloads: number;
let abstract: string | undefined;
let candidateText: string;
let candidateFailure: boolean;
let service: ResearchContributorAccessService;
let store: InMemoryResearchContributorAccessStore;
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

function fakeLibrary() {
  return createInfoAccessClient({ url: "https://infoaccess.example/mcp", token: TOKEN,
    fetch: vi.fn(async (_url, init) => {
      expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${TOKEN}`);
      if (init?.method === "GET" || init?.method === "DELETE") return new Response(null, { status: 405 });
      const request = JSON.parse(String(init?.body));
      if (request.method.startsWith("notifications/")) return new Response(null, { status: 202 });
      if (outage) throw new Error(`Synthetic outage containing ${TOKEN} ${LIBRARY_URL}`);
      let result;
      if (request.method === "initialize") {
        result = { protocolVersion: request.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "fake-infoaccess", version: "1.0" } };
      } else {
        expect(request.method).toBe("tools/call");
        calls.push(request.params);
        expect(request.params).toEqual({ name: "get_article_pdf", arguments: { doi: DOI } });
        const metadata = { url: LIBRARY_URL, size: advertisedSize ?? pdf.byteLength, sha256: advertisedHash ?? hash(pdf) };
        result = metadataFormat === "resource"
          ? { content: [{ type: "resource_link", uri: LIBRARY_URL, name: "article.pdf", mimeType: "application/pdf", size: metadata.size, _meta: { sha256: metadata.sha256 } }] }
          : metadataFormat === "split" ? { content: [{ type: "resource_link", uri: LIBRARY_URL, name: "article.pdf", size: metadata.size }, { type: "text", text: JSON.stringify({ sha256: metadata.sha256 }) }] }
          : metadataFormat === "text" ? { content: [{ type: "text", text: JSON.stringify({ download_url: LIBRARY_URL, size: metadata.size, sha256: metadata.sha256 }) }] }
            : { content: [], structuredContent: metadata };
        if (retrievalErrorCode !== undefined) result = { isError: true, structuredContent: { code: retrievalErrorCode },
          content: [{ type: "text", text: `Article request failed (${retrievalErrorCode}): ${PROVIDER_MESSAGE}` }] };
      }
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }), { headers: { "content-type": "application/json" } });
    }) as typeof fetch,
    documentFetchRuntime: { resolveAddresses: async () => ["93.184.216.34"],
      requestDocument: async (url, _addresses, options) => {
        expect(url.toString()).toBe(LIBRARY_URL);
        expect(options.maximumBytes).toBe(64 * 1024 * 1024);
        expect(options.timeoutMs).toBe(120_000);
        expect(options.signal).toBeDefined();
        downloads += 1;
        return { status: 200, headers: new Headers({ "content-type": "application/pdf" }), bytes: pdf };
      } }
  });
}

async function run(surface: "function" | "mcp", input: Partial<AcquireOpenFullTextInput> = {}, subject = "owner", authOverrides: Partial<AuthInfo> = {}, configured = true) {
  const library = fakeLibrary();
  if (surface === "function") {
    const access = subject === "owner" ? "owner" : subject === "paid" || subject === "free" ? "public_only" : undefined;
    const rt = { ...runtime, ...(access === undefined ? {} : { ownerLibrary: { access, fetchPdf: library.fetchPdf } }) } as AcquireOpenFullTextRuntime;
    return createOpenFullTextExecutor({ acquire: (input) => actual.acquireOpenFullText(input, CONFIG, rt) }).acquire({ doi: DOI, ...input });
  }
  acquire.mockImplementation((input, _config, injected) => actual.acquireOpenFullText(input, CONFIG, { ...runtime, ...injected }));
  const server = createAskRigorServer("standard", { infoAccess: configured ? library : undefined, allowedReviewerSubjects: new Set(["owner"]), researchContributorAccessService: service });
  const client = new Client({ name: "library-test", version: "1.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const send = clientTransport.send.bind(clientTransport);
  clientTransport.send = (message, options) => send(message, { ...options, authInfo: {
    token: "synthetic-user-token", clientId: "synthetic-user-client", scopes: ["research:use"],
    expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject }, ...authOverrides
  } });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    const output = await client.callTool({ name: "acquire_open_full_text", arguments: { doi: DOI, ...input } });
    expect(output.isError).not.toBe(true);
    expect(JSON.stringify(output)).not.toContain(LIBRARY_URL);
    expect(JSON.stringify(output)).not.toContain(TOKEN);
    if (retrievalErrorCode !== undefined) {
      expect(JSON.stringify(output)).not.toContain(PROVIDER_MESSAGE);
      // A library miss may carry a lead receipt; a library failure never does, only a retry receipt.
      if (retrievalErrorCode !== "not_found") expect(JSON.stringify(output)).not.toContain("full_text_lead");
      expect(JSON.stringify(output)).not.toContain("coverage_receipt");
    }
    return output.structuredContent as any;
  } finally { await client.close(); await server.close(); }
}


/** A failed owner-library route earns a retry receipt, never a lead (23 Oct: r332's library errors had no receipt). */
function expectLibraryRetryReceipt(surface: "function" | "mcp", result: { research_receipt?: string }): void {
  // Receipts are signed at the MCP surface; the executor alone signs none.
  if (surface === "function") return expect(result.research_receipt).toBeUndefined();
  expect(verifyResearchReceipt(result.research_receipt!, { secret: "library-receipt-secret-0123456789abcdef" })).toMatchObject({
    ok: true, kind: "full_text_route_failure", claims: { routes: ["owner_library"], http: ["error"] } });
}

beforeEach(async () => {
  vi.stubEnv("ASKRIGOR_INFOACCESS_URL", "");
  vi.stubEnv("ASKRIGOR_INFOACCESS_TOKEN", "");
  vi.stubEnv("ASKRIGOR_YOUTUBE_CONTINUATION_SECRET", "library-receipt-secret-0123456789abcdef");
  acquire.mockReset();
  pdf = syntheticPdf(syntheticArticleText(FRONT));
  advertisedHash = undefined; advertisedSize = undefined; outage = false;
  retrievalErrorCode = undefined;
  metadataFormat = "structured"; calls = []; downloads = 0;
  abstract = ABSTRACT; candidateText = PARTIAL; candidateFailure = false;
  runtime = {
    searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result", accessStatus: "complete", returned: 1,
      pagination: { exhausted: true }, data: [{ source: "MED", id: "99901", doi: DOI, title: TITLE, abstractText: abstract }] }),
    unpaywallRuntime: { resolve: async () => okEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution", accessStatus: "metadata_only", returned: 1,
      pagination: { exhausted: true }, data: { doi: DOI, title: TITLE, is_oa: false, oa_status: "closed", full_text_lead_status: "no_open_location_found", oa_locations: [] } }) },
    candidateRuntime: { fetchDocument: vi.fn(async () => {
      if (candidateFailure) throw new Error("Synthetic blocked candidate");
      const bytes = new TextEncoder().encode(candidateText);
      return { finalUrl: URL, bytes, contentLength: bytes.byteLength, redirects: [], contentType: "text/plain" };
    }) }
  };
  store = new InMemoryResearchContributorAccessStore();
  service = new ResearchContributorAccessService({ store, identitySecret: new TextEncoder().encode("synthetic-owner-library-identity-secret-0123456789") });
  await service.acceptFreeContributor("free", FREE_AGREEMENT);
  store.grantPrivateEntitlement({ entitlementId: "88888888-8888-4888-a888-888888888888", accountKey: service.accountKeyForSubject("paid"),
    status: "ACTIVE", source: "OWNER_GRANTED", externalReferenceSha256: null, grantedAt: "2026-09-01T00:00:00.000Z", expiresAt: null, revokedAt: null });
  await service.activatePaidPrivate("paid");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

for (const surface of ["function", "mcp"] as const) describe(`owner library through ${surface}`, () => {
  it.each([500, 429, 404])("preserves Europe PMC HTTP %s through the acquisition surface", async (status) => {
    const pmcid = "PMC2840382";
    const doi = "10.1097/gme.0b013e3180ca7cfa";
    const fetch = vi.fn(async (_url: string | URL | Request) => new Response(JSON.stringify({ status, error: "Synthetic upstream failure" }), { status }));
    vi.stubGlobal("fetch", fetch);
    const result = await run(surface, { doi, pmcid }, "anonymous", {}, false);
    expect(result.status).toBe("possibly_useful_lead");
    expect(result.discovery_attempts[0]).toEqual({ route: "europe_pmc", result: status === 404 ? "not_found" : "error",
      identifier: pmcid, http_status: status, retryable: status !== 404 });
    const sentence = `Europe PMC's full-text service failed for ${pmcid} (HTTP ${status}); the article's PubMed Central page (https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/) may be readable by the AI's own browsing, and a copy read there can be passed back as candidate_texts with retrieved_via "client_search_index", which AskRigor checks for identity and completeness as usual.`;
    if (surface === "mcp") {
      expect(result.access_boundary).toContain(status === 404 ? "Europe PMC found no open copy" : `Europe PMC returned HTTP ${status}`);
      expect(result.access_boundary).toContain(`Read https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/ if accessible and pass public text as candidate_texts (retrieved_via client_search_index). AskRigor checks its identity and completeness; its server does not fetch that page.`);
    } else if (status === 404) expect(result.access_boundary).not.toContain("PubMed Central");
    else expect(result.access_boundary).toContain(sentence);
    expect(fetch).toHaveBeenCalled();
    for (const [url] of fetch.mock.calls) {
      if (new globalThis.URL(String(url)).hostname === "eutils.ncbi.nlm.nih.gov") {
        expect(new globalThis.URL(String(url)).searchParams.get("db")).toBe("pmc");
        expect(new globalThis.URL(String(url)).searchParams.get("id")).toBe(pmcid.slice(3));
      } else expect(String(url)).toBe(`https://www.ebi.ac.uk/europepmc/webservices/rest/${pmcid}/fullTextXML`);
    }
    expect(downloads).toBe(0);
    expect(calls).toEqual([]);
  }, 15_000);
  it.each(["structured", "resource", "text", "split"] as const)("admits the owner's library PDF from %s metadata", async (format) => {
    metadataFormat = format;
    const result = await run(surface);
    expect(result).toMatchObject({ status: "full_text_available", source: { provider: "owner_library", retrieval_provider: "owner_library",
      canonical_url: `https://doi.org/${DOI}`, identity_verification: "doi_exact" } });
    expect(result.source.public_basis).toBeUndefined();
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "indexed" });
    expect(calls).toEqual([{ name: "get_article_pdf", arguments: { doi: DOI } }]);
  });
  // Owner answer 157a (2026-10-22): a free contributor reads the library under the paid accounts' public-basis rule.
  it.each([["paid", "fetched candidate"], ["paid", "supplied text"], ["free", "fetched candidate"], ["free", "supplied text"]] as const)(
    "admits a %s account using a partial %s and cites its public URL", async (subject, kind) => {
      const input = kind === "fetched candidate" ? { candidate_urls: [{ url: URL }] } : {
        candidate_texts: [{ url: URL, text: PARTIAL, retrieved_via: "client_search_index" as const }] };
      const result = await run(surface, input, subject);
      expect(result).toMatchObject({ status: "full_text_available", source: { retrieval_provider: "owner_library", canonical_url: URL,
        public_basis: { route: "candidate", url: URL } }, candidates: [{ state: "PARTIAL_TEXT_READABLE", identity_verification: "doi_exact" }] });
      expect(calls).toEqual([{ name: "get_article_pdf", arguments: { doi: DOI } }]);
      expect(downloads).toBe(1);
    });
  it.each(["paid", "free"])("admits a %s account using an existing Unpaywall cc license", async (subject) => {
    runtime.unpaywallRuntime!.resolve = async () => okEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution", accessStatus: "metadata_only",
      returned: 1, pagination: { exhausted: true }, data: { doi: DOI, title: TITLE, is_oa: true, oa_status: "gold", full_text_lead_status: "open_location_available",
        best_location: { license: "cc-by", landing_page_url: URL, transport: "https" }, oa_locations: [] } });
    expect(await run(surface, {}, subject)).toMatchObject({ status: "full_text_available", source: { canonical_url: URL, public_basis: { route: "unpaywall", url: URL } } });
  });
  it.each([["europe_pmc", "owner"], ["unpaywall", "owner"], ["candidate", "owner"], ["europe_pmc", "paid"], ["unpaywall", "paid"],
    ["candidate", "paid"], ["europe_pmc", "free"], ["unpaywall", "free"], ["candidate", "free"]] as const)(
    "returns an admitted %s public copy for %s without reading the library", async (route, subject) => {
    if (route === "candidate") candidateText = syntheticArticleText(FRONT);
    if (route === "unpaywall") {
      runtime.unpaywallRuntime!.resolve = async () => okEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution", accessStatus: "metadata_only",
        returned: 1, pagination: { exhausted: true }, data: { doi: DOI, title: TITLE, is_oa: true, oa_status: "green", full_text_lead_status: "open_location_available",
          best_location: { pdf_url: URL, transport: "https" }, oa_locations: [] } });
      runtime.unpaywallRuntime!.fetchDocument = async () => ({ bytes: pdf, finalUrl: URL, contentLength: pdf.byteLength, redirects: [] });
    }
    if (route === "europe_pmc") {
      const search = runtime.searchEuropePmc!;
      runtime.searchEuropePmc = async (input) => {
        const result = await search(input);
        return { ...result, data: result.data.map((record) => ({ ...record, pmcid: "PMC1234567" })) };
      };
      const xml = (await readFile(new globalThis.URL("fixtures/europe-pmc/full-text.xml", import.meta.url), "utf8"))
        .replaceAll("10.1234/recorded.example", DOI);
      runtime.fetchEuropePmcFullText = async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_full_text", accessStatus: "complete",
        returned: 1, pagination: { exhausted: true }, data: { pmcid: "PMC1234567", doi: DOI, xml, format: "jats_xml",
          content_bytes: Buffer.byteLength(xml), content_sha256: hash(new TextEncoder().encode(xml)), document_completeness: "full_text_with_body" } });
    }
    const result = await run(surface, route === "candidate" ? { candidate_urls: [{ url: URL }] } : {}, subject);
    expect(result.status).toBe("full_text_available");
    expect(result.source.provider).not.toBe("owner_library");
    expect(result.source.public_basis).toBeUndefined();
    expect(result.discovery_attempts.some((attempt: any) => attempt.route === "owner_library")).toBe(false);
    expect(calls).toEqual([]);
  });
  it("does not count an abstract-only public page as a basis", async () => {
    // A host page with the abstract and page furniture only: no body sections.
    const page = `${FRONT}\nAbstract\n${ABSTRACT}\n${Array(60).fill("Cite this page, share it, or follow the authors.").join("\n")}`;
    const result = await run(surface, { candidate_texts: [{ url: URL, text: page, retrieved_via: "client_search_index" }],
      public_copy_search: SEARCH }, "paid");
    expect(result.candidates).toMatchObject([{ state: "ABSTRACT_ONLY" }]);
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "not_public" });
    expect(calls).toEqual([]);
  });
  it("rechecks the public basis on each call", async () => {
    expect((await run(surface, { candidate_urls: [{ url: URL }] }, "paid")).status).toBe("full_text_available");
    const count = calls.length;
    candidateFailure = true;
    const result = await run(surface, { candidate_urls: [{ url: URL }], public_copy_search: SEARCH }, "paid");
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "not_public" });
    expect(calls).toHaveLength(count);
  });
  it("gives a verified PDF with unconventional headings a page-linked audit", async () => {
    pdf = syntheticPdf(UNCONVENTIONAL_ARTICLE);
    const result = await run(surface, { public_copy_search: SEARCH });
    expect(result).toMatchObject({
      status: "full_text_available",
      source: { canonical_url: `https://doi.org/${DOI}`, identity_verification: "doi_exact" },
      coverage_receipt: { exhausted: true, method_audit_required: true }
    });
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "indexed" });
    expect(result.access_boundary).toContain("authors’ own methods, findings, and interpretation");
    expect(result.blocks?.map(({ section_path }: { section_path: string[] }) => section_path.at(-1)))
      .toEqual(["Front matter", "Article body", "Article body", "References"]);
    expect(JSON.stringify(result)).not.toContain(LIBRARY_URL);
  });
  it.each([
    ["a structured abstract", `${FRONT}\nAbstract\n${UNCONVENTIONAL_BODY}\n${PDF_REFERENCES}`],
    ["a labeled preview", `Article preview\n${UNCONVENTIONAL_ARTICLE}`],
    ["a truncated body", `${FRONT}\nAbstract\n${ABSTRACT}\nKeywords: assay\n${UNCONVENTIONAL_BODY}`]
  ])("keeps %s out of the verified PDF fallback", async (_label, text) => {
    pdf = syntheticPdf(text);
    const result = await run(surface, { public_copy_search: SEARCH });
    expect(result.status).toBe("possibly_useful_lead");
    expect(result.blocks).toBeUndefined();
    expect(result.coverage_receipt).toBeUndefined();
  });
  it.each(["abstract_only", "partial_text", "third_page_identity"])("rejects a library PDF with %s", async (kind) => {
    const text = kind === "abstract_only" ? `${FRONT}\nAbstract\n${ABSTRACT}` : kind === "partial_text" ? PARTIAL :
      `${Array(130).fill("Synthetic cover page line").join("\n")}\n${syntheticArticleText(FRONT)}`;
    pdf = syntheticPdf(text);
    const result = await run(surface, { public_copy_search: SEARCH });
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: kind === "third_page_identity" ? "identity_mismatch" : kind });
    expect(result.blocks).toBeUndefined();
    if (kind === "partial_text") {
      expect(result.access_boundary).toContain("The owner library supplied a PDF whose article identity was verified");
      expect(result.access_boundary).toContain("Its extracted text falls short of the full-text audit requirements");
      expect(result.access_boundary).not.toContain(LIBRARY_URL);
    }
  });
  it.each(["paid", "free"])("returns not_public for a %s account only after an exact public-copy search with no basis", async (subject) => {
    const result = await run(surface, { public_copy_search: SEARCH }, subject);
    expect(result).toMatchObject({ status: "possibly_useful_lead", public_copy_search: { status: "declared" } });
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "not_public" });
    expect(calls).toEqual([]);
  });
  it.each(["paid", "free"])("returns the existing search-first step for a %s account without an exact search", async (subject) => {
    const result = await run(surface, {}, subject);
    expect(result.status).toBe("possibly_useful_lead");
    expect(result.access_boundary).toContain("Exact public-copy discovery remains");
    expect(result.discovery_attempts.some((attempt: any) => attempt.result === "not_public")).toBe(false);
    expect(calls).toEqual([]);
  });
  it("gives an unregistered account no library runtime or attempt, even with a public basis", async () => {
    const result = await run(surface, { candidate_urls: [{ url: URL }], public_copy_search: SEARCH }, "unregistered");
    expect(result.status).toBe("possibly_useful_lead");
    expect(result.discovery_attempts.some((attempt: any) => attempt.route === "owner_library")).toBe(false);
    expect(calls).toEqual([]);
  });
  it("refuses a SHA-256 mismatch as an error, with no text or private link", async () => {
    advertisedHash = "0".repeat(64);
    const result = await run(surface, { public_copy_search: SEARCH });
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "error" });
    expect(result.source).toBeUndefined(); expect(result.blocks).toBeUndefined(); expectLibraryRetryReceipt(surface, result);
  });
  it("refuses a wrong paper despite a valid checksum", async () => {
    pdf = syntheticPdf(syntheticArticleText("Different fixture paper DOI 10.1234/another.paper"));
    const result = await run(surface, { public_copy_search: SEARCH });
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "identity_mismatch" });
    expect(result.blocks).toBeUndefined();
  });
  it("preserves an InfoAccess outage as an error attempt", async () => {
    outage = true;
    const result = await run(surface, { public_copy_search: SEARCH });
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "error" });
    expect(result.discovery_attempts.some((attempt: any) => attempt.route === "owner_library" && attempt.result === "inaccessible")).toBe(false);
    expectLibraryRetryReceipt(surface, result);
  });
  // rate_limited: the free route's limits are shared with the owner's own InfoAccess use (owner answer 157a).
  it.each(["retrieval_failed", "too_large", "rate_limited"])("records InfoAccess %s as an error attempt with a retry receipt, not a lead", async (code) => {
    retrievalErrorCode = "retrieval_failed";
    const before = await run(surface, { public_copy_search: SEARCH });
    retrievalErrorCode = code;
    const result = await run(surface, { public_copy_search: SEARCH });
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "error" });
    expect(result.discovery_attempts.some((item: any) => item.result === "inaccessible")).toBe(false);
    expect(result.source).toBeUndefined(); expect(result.blocks).toBeUndefined(); expectLibraryRetryReceipt(surface, result);
    expect(result.coverage_receipt).toBeUndefined(); expect(result.document_handle).toBeUndefined();
    expect(actual.canSignFullTextLead(result)).toBe(false);
    expect(JSON.stringify(result)).not.toContain(LIBRARY_URL);
    expect(JSON.stringify(result)).not.toContain(TOKEN);
    expect(JSON.stringify(result)).not.toContain(PROVIDER_MESSAGE);
    expect(JSON.stringify(result)).not.toContain(syntheticBody("methods"));
    // The receipts carry their own issue times; everything else is the same.
    const { research_receipt: _receipt, ...rest } = result;
    const { research_receipt: _beforeReceipt, ...restBefore } = before;
    if (surface === "mcp") {
      expect(rest.access_boundary).toContain("Route times:");
      expect(rest.discovery_attempts).toMatchObject(restBefore.discovery_attempts.map((a: any) => ({ route: a.route, result: a.result })));
      expect(rest.full_text_guidance.includes("Try acquire_open_full_text again at least a minute after this attempt")).toBe(code === "rate_limited");
    } else expect(rest).toEqual(restBefore);
    expect(downloads).toBe(0);
  });
  it("records an InfoAccess not_found as a completed library miss, not a route failure", async () => {
    retrievalErrorCode = "not_found";
    const result = await run(surface, { public_copy_search: SEARCH });
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "not_found" });
    expect(result.discovery_attempts.some((item: any) => item.result === "inaccessible" || item.result === "error")).toBe(false);
    expect(result.source).toBeUndefined(); expect(result.blocks).toBeUndefined();
    expect(result.coverage_receipt).toBeUndefined(); expect(result.document_handle).toBeUndefined();
    // Like a miss on any other route: the attempts completed, so the lead can be signed; that proves no inaccessibility.
    expect(actual.canSignFullTextLead(result)).toBe(true);
    if (surface === "mcp") expect(result.research_receipt).toEqual(expect.any(String));
    expect(JSON.stringify(result)).not.toContain(LIBRARY_URL);
    expect(JSON.stringify(result)).not.toContain(TOKEN);
    expect(JSON.stringify(result)).not.toContain(PROVIDER_MESSAGE);
    expect(JSON.stringify(result)).not.toContain(syntheticBody("methods"));
    expect(downloads).toBe(0);
  });
  it.each(["missing", "short", "mismatched"])("rejects supplied text as library public basis when its abstract is %s", async (kind) => {
    abstract = kind === "missing" ? undefined : kind === "short" ? "Too short" : "Another synthetic abstract unrelated to this study. ".repeat(10);
    const result = await run(surface, { candidate_texts: [{ url: URL, text: PARTIAL, retrieved_via: "client_search_index" }], public_copy_search: SEARCH }, "paid");
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "not_public" });
    expect(calls).toEqual([]);
  });
  it("rejects an unreadable bare URL as public basis", async () => {
    candidateFailure = true;
    const result = await run(surface, { candidate_urls: [{ url: URL }], public_copy_search: SEARCH }, "paid");
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "not_public" });
    expect(calls).toEqual([]);
  });
  it.each(["size mismatch", "too large"])("rejects %s before PDF admission", async (kind) => {
    advertisedSize = kind === "too large" ? 64 * 1024 * 1024 + 1 : pdf.byteLength + 1;
    const result = await run(surface);
    expect(result.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "error" });
    expect(downloads).toBe(kind === "too large" ? 0 : 1);
  });
});

describe("owner library sign-in and configuration", () => {
  it.each(["invalid_response", "busy", "unavailable", "timeout"] as const)("preserves the acquisition boundary and receipt eligibility for library %s", async (code) => {
    const result = await actual.acquireOpenFullText({ doi: DOI, public_copy_search: SEARCH }, CONFIG,
      { ...runtime, ownerLibrary: { access: "owner", fetchPdf: async () => { throw { code, message: PROVIDER_MESSAGE }; } } });
    const attempt = { route: "owner_library", result: code === "invalid_response" ? "not_found" : "error", identifier: DOI,
      ...(code === "timeout" ? { failure_kind: "timeout" } : {}) };
    expect(result.data.discovery_attempts.at(-1)).toEqual(attempt);
    expect(result.data.public_copy_search).toEqual({ status: "declared", query_count: 2 });
    const couldNotSupply = " The owner library could not supply this paper; retrying that library alone is unlikely to help.";
    const stayedBusy = " The owner library stayed busy with other requests, so the same call may work in a minute.";
    const outOfTime = " The owner library did not answer within this call's time, so the same call may work in a minute.";
    const boundary = "No supplied or primary-route or owner-library copy was admitted. The public-copy search is declared." +
      (code === "invalid_response" ? couldNotSupply : code === "busy" ? stayedBusy : code === "timeout" ? outOfTime : "") +
      " AskRigor did not run these queries: public_copy_search only records searches you report, so this result shows neither that a web search ran nor that no public copy exists. If you have not run that search yourself," +
      ` search the web now for the exact title and identifiers (title ${JSON.stringify(TITLE)}, DOI ${DOI}, PMID unknown, PII unknown).` +
      " Pass any untried public copy to acquire_open_full_text as candidate_urls, or a public copy read through your own search as candidate_texts" +
      ' with retrieved_via "client_search_index". Give only searches actually run as public_copy_search.' +
      " If you already searched and found no untried copy, say in your answer which searches you ran and what they found.";
    expect(result.data.access_boundary).toBe(boundary);
    expect(actual.canSignFullTextLead(result.data)).toBe(code === "invalid_response");
    expect(actual.failedPrimaryRoutes(result.data)).toEqual(code === "invalid_response" ? [] : [attempt]);
    expect(result).toMatchObject(code === "invalid_response"
      ? { access_status: "partial", error: { code: "open_full_text_not_auditable", retryable: false } }
      : { access_status: "error", error: { code: "open_full_text_route_failed", retryable: true } });
    expect(result.data.document_index).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain(LIBRARY_URL);
    expect(JSON.stringify(result)).not.toContain(TOKEN);
    expect(JSON.stringify(result)).not.toContain(PROVIDER_MESSAGE);
    expect(JSON.stringify(result)).not.toContain(syntheticBody("methods"));
    expect(downloads).toBe(0);
  });
  // #394's run: 15 calls ran past the app's time limit while InfoAccess answered busy, and the AI lost each whole
  // result. The library route now ends 40 seconds after the call starts, its busy wait and retrieval included.
  it("gives the library route a deadline 40 seconds from the call's start, and records it running out", async () => {
    const deadlines: Array<number | undefined> = [];
    const library = { fetchPdf: vi.fn(async (_doi: string, deadline?: number) => {
      deadlines.push(deadline);
      throw new InfoAccessError("timeout");
    }) };
    acquire.mockImplementation((input, _config, injected) => actual.acquireOpenFullText(input, CONFIG, { ...runtime, ...injected }));
    const server = createAskRigorServer("standard", { infoAccess: library, allowedReviewerSubjects: new Set(["owner"]),
      researchContributorAccessService: service });
    const client = new Client({ name: "library-deadline-test", version: "1.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const send = clientTransport.send.bind(clientTransport);
    clientTransport.send = (message, options) => send(message, { ...options, authInfo: {
      token: "synthetic-user-token", clientId: "synthetic-user-client", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject: "owner" }
    } });
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const before = Date.now();
      const output = await client.callTool({ name: "acquire_open_full_text", arguments: { doi: DOI, public_copy_search: SEARCH } });
      const after = Date.now();
      expect(deadlines).toHaveLength(1);
      expect(deadlines[0]).toBeGreaterThanOrEqual(before + 39_950);
      expect(deadlines[0]).toBeLessThanOrEqual(after + 40_000);
      const data = output.structuredContent as { discovery_attempts: unknown[]; access_boundary: string };
      expect(data.discovery_attempts.at(-1)).toEqual({ route: "owner_library", result: "error", identifier: DOI, failure_kind: "timeout" });
      expect(data.access_boundary).toContain("The owner library did not answer within this call's time");
    } finally { await client.close(); await server.close(); }
  });
  it("treats a structural not_found as a completed library miss and any other failure as a retryable route failure", async () => {
    const acquireWithCode = (code: string) => actual.acquireOpenFullText({ doi: DOI, public_copy_search: SEARCH }, CONFIG,
      { ...runtime, ownerLibrary: { access: "owner", fetchPdf: async () => { throw { code, message: PROVIDER_MESSAGE }; } } });
    const failed = await acquireWithCode("unavailable");
    const missed = await acquireWithCode("not_found");
    expect(failed.data.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "error" });
    expect(failed).toMatchObject({ access_status: "error", error: { code: "open_full_text_route_failed", retryable: true } });
    expect(actual.hasFailedFullTextAcquisition(failed.data)).toBe(true);
    expect(actual.canSignFullTextLead(failed.data)).toBe(false);
    expect(missed.data.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "not_found" });
    expect(missed).toMatchObject({ access_status: "partial", error: { code: "open_full_text_not_auditable", retryable: false } });
    expect(actual.hasFailedFullTextAcquisition(missed.data)).toBe(false);
    expect(actual.canSignFullTextLead(missed.data)).toBe(true);
    for (const result of [failed, missed]) {
      expect(result.data.document_index).toBeUndefined();
      expect(JSON.stringify(result)).not.toContain(PROVIDER_MESSAGE);
    }
  });
  it.each([{}, { ASKRIGOR_INFOACCESS_URL: "https://infoaccess.example/mcp" }, { ASKRIGOR_INFOACCESS_TOKEN: TOKEN }])("is off without both config values: %j", (env) => {
    expect(infoAccessClientFromEnv(env)).toBeUndefined();
  });
  it.each([{ expiresAt: 0 }, { scopes: [] }, { extra: {} }])("ignores unverified owner access: %j", async (auth) => {
    const result = await run("mcp", {}, "owner", auth);
    expect(result.discovery_attempts.some((attempt: any) => attempt.route === "owner_library")).toBe(false);
    expect(calls).toEqual([]);
  });
  it("gives the signed-in owner no library attempt when configuration is off", async () => {
    const result = await run("mcp", {}, "owner", {}, false);
    expect(result.discovery_attempts.some((attempt: any) => attempt.route === "owner_library")).toBe(false);
    expect(calls).toEqual([]);
  });
  it("checks bytes from an injected source runtime independently of the app client", async () => {
    const result = await actual.acquireOpenFullText({ doi: DOI }, CONFIG, { ...runtime, ownerLibrary: {
      access: "owner", fetchPdf: async () => ({ bytes: pdf, size: pdf.byteLength, sha256: "0".repeat(64) })
    } });
    expect(result.data.discovery_attempts.at(-1)).toMatchObject({ route: "owner_library", result: "error" });
    expect(result.data.document_index).toBeUndefined();
  });
  // Owner answer 157a (2026-10-22): the server decides access from the verified sign-in: owner for the owner, and
  // public_only for every active research account, free contributor or paid private.
  it.each([["owner", "owner"], ["paid", "public_only"], ["free", "public_only"], ["unregistered", undefined]] as const)(
    "injects library access for the %s account: %s", async (subject, access) => {
      await run("mcp", { candidate_urls: [{ url: URL }] }, subject);
      expect(acquire).toHaveBeenCalledTimes(1);
      expect(acquire.mock.calls[0][2]?.ownerLibrary?.access).toBe(access);
    });
  it.each(["free", "paid"])("gives a revoked %s account no library access or attempt", async (subject) => {
    await service.revoke(subject);
    const result = await run("mcp", { candidate_urls: [{ url: URL }], public_copy_search: SEARCH }, subject);
    expect(acquire.mock.calls[0][2]?.ownerLibrary).toBeUndefined();
    expect(result.discovery_attempts.some((attempt: any) => attempt.route === "owner_library")).toBe(false);
    expect(calls).toEqual([]);
  });
  it("keeps owner access for the owner subject when it also has an active free account", async () => {
    await service.acceptFreeContributor("owner", FREE_AGREEMENT);
    const result = await run("mcp", {}, "owner");
    expect(acquire.mock.calls[0][2]?.ownerLibrary?.access).toBe("owner");
    expect(result).toMatchObject({ status: "full_text_available", source: { retrieval_provider: "owner_library",
      canonical_url: `https://doi.org/${DOI}` } });
    expect(result.source.public_basis).toBeUndefined();
  });
  it("rechecks an expired paid entitlement before injecting library access", async () => {
    store.grantPrivateEntitlement({ entitlementId: "88888888-8888-4888-a888-888888888888", accountKey: service.accountKeyForSubject("paid"),
      status: "ACTIVE", source: "OWNER_GRANTED", externalReferenceSha256: null, grantedAt: "2026-09-01T00:00:00.000Z", expiresAt: "2026-09-02T00:00:00.000Z", revokedAt: null });
    const result = await run("mcp", { candidate_urls: [{ url: URL }] }, "paid");
    expect(result.discovery_attempts.some((attempt: any) => attempt.route === "owner_library")).toBe(false);
  });
});
