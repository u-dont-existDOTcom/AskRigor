import { createHash } from "node:crypto";
import { errorEnvelope, okEnvelope } from "@askrigor/contracts";
import { describe, expect, it, vi } from "vitest";

import { createOpenFullTextExecutor } from "../apps/research-mcp/src/actions/open-full-text-route.js";
import { acquireOpenFullText, acquireUnpaywallFullText, extractAuditablePdf, type AcquisitionState, type FrozenArticleIdentity, type AcquireOpenFullTextRuntime } from "../packages/sources/src/index.js";
import { admitFullText, classifySource, publicCopySearchSchema, sourceClassification, verifyArticleIdentity } from "../packages/sources/src/full-text-admission.js";
import { DiscoveredDocumentError, fetchCandidateDocument, UpstreamHttpError } from "../packages/sources/src/http.js";
import { extractHtmlText } from "../packages/sources/src/candidate-full-text.js";
import { planAcceptanceIdentities } from "./helpers/full-text-acceptance-identities.js";
import { syntheticArticleText, syntheticBody, syntheticPdf } from "./helpers/synthetic-full-text.js";

const IDENTITY = { doi: "10.1234/synthetic.target", pmid: "99901", title: "Exact synthetic target article", first_author: "Fixtureauthor A", year: "2001", journal: "Synthetic Journal" };
const CONFIG = { email: "research@example.test" };
const URL = "https://www.academia.edu/synthetic-copy";
const FRONT = `${IDENTITY.title}\n${IDENTITY.first_author} ${IDENTITY.year}\nDOI ${IDENTITY.doi}`;
function html(front = FRONT): string {
  return `<html><body><h1>${front.split("\n")[0]}</h1><p>${front.split("\n").slice(1).join(" ")}</p><h2>Abstract</h2><p>Synthetic summary.</p><h2>Methods</h2><p>${syntheticBody("methods")}</p><h2>Results</h2><p>${syntheticBody("results")}</p><h2>Discussion</h2><p>${syntheticBody("discussion")}</p></body></html>`;
}
function unavailable(status: "rate_limited" | "error" | "not_found" = "error") {
  return errorEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution", accessStatus: status,
    primaryIdentifier: IDENTITY.doi, pagination: { exhausted: true }, returned: 0, code: "synthetic_provider_failure", message: "Synthetic response", retryable: status !== "not_found", data: {} });
}
function closedRuntime(content = html(), identity: FrozenArticleIdentity = IDENTITY): AcquireOpenFullTextRuntime {
  const rt = runtime(content, { identity });
  rt.unpaywallRuntime = { resolve: async () => okEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution",
    accessStatus: "metadata_only", returned: 1, pagination: { exhausted: true },
    data: { doi: identity.doi, title: identity.title, is_oa: false, oa_status: "closed", full_text_lead_status: "no_open_location_found", oa_locations: [] } }) };
  return rt;
}
const SEARCH = { queries: [`DOI ${IDENTITY.doi.toUpperCase()} synthetic-query-doi-marker`, `"${IDENTITY.title}" synthetic-query-title-marker`] };
function runtime(content: string | Uint8Array, options: { identity?: FrozenArticleIdentity; type?: string; failure?: number; urls?: Record<string, string> } = {}): AcquireOpenFullTextRuntime {
  const identity = options.identity ?? IDENTITY;
  return {
    searchEuropePmc: async () => okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result", accessStatus: "complete", pagination: { exhausted: true }, returned: 1,
      data: [{ source: "MED", id: identity.pmid ?? "99901", doi: identity.doi, pmid: identity.pmid, title: identity.title,
        authors: [identity.first_author!], year: identity.year, journal: identity.journal, pii: identity.pii }] }),
    unpaywallRuntime: { resolve: async () => unavailable() },
    candidateRuntime: { documentFetchRuntime: {
      resolveAddresses: async () => ["93.184.216.34"],
      requestDocument: async (url) => ({ status: options.failure ?? 200,
        headers: new Headers({ "content-type": options.type ?? "text/html" }),
        bytes: typeof content === "string" ? new TextEncoder().encode(options.urls?.[url.toString()] ?? content) : content })
    }, now: () => new Date("2026-10-07T00:00:00Z") }
  };
}
async function acquire(content: string | Uint8Array, options: Parameters<typeof runtime>[1] = {}) {
  const rt = runtime(content, options);
  const identity = options.identity ?? IDENTITY;
  const executor = createOpenFullTextExecutor({ acquire: (input) => acquireOpenFullText(input, CONFIG, rt), unpaywallConfig: CONFIG });
  return executor.acquire({ doi: identity.doi, candidate_urls: [{ url: URL }] });
}

describe("Phase 1 full-text route recovery", () => {
  it("records exact expanded search without candidates, returning no query text", async () => {
    const result = await acquireOpenFullText({ doi: IDENTITY.doi, public_copy_search: SEARCH }, CONFIG, closedRuntime());
    expect(result.data).toMatchObject({ acquisition_state: "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH", public_copy_search: { status: "declared", query_count: 2 } });
    expect(result.data.access_boundary).toContain("AskRigor did not run these queries: public_copy_search only records searches you report, so this result shows neither that a web search ran nor that no public copy exists.");
    expect(result.data.access_boundary).toContain("search the web now for the exact title and identifiers");
    expect(result.data.access_boundary).toContain(JSON.stringify(IDENTITY.title));
    expect(result.data.access_boundary).toContain("Pass any untried public copy to acquire_open_full_text as candidate_urls");
    expect(result.data.access_boundary).toContain("candidate_texts");
    expect(result.data.access_boundary).toContain('with retrieved_via "client_search_index". Give only searches actually run as public_copy_search.');
    expect(result.data.access_boundary).toContain("If you already searched and found no untried copy, say in your answer which searches you ran and what they found.");
    expect(result.data.document_index).toBeUndefined();
    for (const query of SEARCH.queries) expect(JSON.stringify(result)).not.toContain(query);
    expect(JSON.stringify(result)).not.toContain('"queries":');
    expect(result.data.discovery_attempts.every(({ result }) => result !== "error")).toBe(true);
    const unpaywall = await acquireUnpaywallFullText(IDENTITY.doi, CONFIG, closedRuntime().unpaywallRuntime);
    expect(unpaywall.data.acquisition_state).toBe("PRIMARY_OA_ROUTES_EXHAUSTED");
  });
  it("guides a declared search with no known title to look up the identifier first", async () => {
    const rt = closedRuntime(html(), { doi: IDENTITY.doi });
    const result = await acquireOpenFullText({ doi: IDENTITY.doi,
      public_copy_search: { queries: [`${IDENTITY.doi} synthetic DOI lookup`, "synthetic public-copy lookup"] } }, CONFIG, rt);
    expect(result.data).toMatchObject({ acquisition_state: "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH", public_copy_search: { status: "declared" } });
    expect(result.data.access_boundary).toContain("title unknown (metadata unavailable)");
    expect(result.data.access_boundary).toContain("If the title is unknown, look it up by the available identifier first.");
  });
  it.each([false, true])("gives no-copy guidance for a 404 candidate only with a declared search (%s)", async (declared) => {
    const rt = runtime("", { failure: 404 });
    const result = await acquireOpenFullText({ doi: IDENTITY.doi, candidate_urls: [{ url: URL }],
      ...(declared ? { public_copy_search: SEARCH } : {}) }, CONFIG, rt);
    expect(result.data).toMatchObject({ acquisition_state: "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH", candidates: [{ state: "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH" }] });
    expect(result.data.access_boundary!.includes("AskRigor did not run these queries")).toBe(declared);
  });
  it.each([403, 503])("retains declared-search disclosure when a found copy answers HTTP %i", async (status) => {
    const result = await acquireOpenFullText({ doi: IDENTITY.doi, candidate_urls: [{ url: URL }], public_copy_search: SEARCH },
      CONFIG, runtime("", { failure: status }));
    expect(result.data).toMatchObject({ public_copy_search: { status: "declared" },
      acquisition_state: status === 403 ? "CANDIDATE_FOUND_FETCH_BLOCKED" : "PROVIDER_UNAVAILABLE" });
    expect(result.data.access_boundary).toContain("AskRigor did not run these queries: public_copy_search only records searches you report, so this result shows neither that a web search ran nor that no public copy exists.");
    expect(result.data.access_boundary).toContain("If you have not run that search yourself");
  });
  it.each(["doi", "title"] as const)("reports a declaration missing the exact %s without echoing queries", async (missing) => {
    const queries = SEARCH.queries.map((query, n) => n === (missing === "doi" ? 0 : 1) ? "synthetic query lacking identifier" : query);
    const result = await acquireOpenFullText({ doi: IDENTITY.doi, public_copy_search: { queries } }, CONFIG, closedRuntime());
    expect(result.data).toMatchObject({ acquisition_state: "PRIMARY_OA_ROUTES_EXHAUSTED", public_copy_search: { status: "missing_exact_identifiers", missing: [missing], query_count: 2 } });
    expect(result.data.access_boundary).toContain(`lack the exact ${missing}`);
    expect(result.data.access_boundary).not.toContain("AskRigor did not run these queries");
    expect(result.data.access_boundary).toContain("public_copy_search records the searches you actually ran, including a search that found nothing");
    for (const query of queries) expect(JSON.stringify(result)).not.toContain(query);
  });
  it("tells an undeclared lead to record searches actually run, not just query strings", async () => {
    const result = await acquireOpenFullText({ doi: IDENTITY.doi }, CONFIG, closedRuntime());
    expect(result.data).toMatchObject({ acquisition_state: "PRIMARY_OA_ROUTES_EXHAUSTED", public_copy_search: { status: "not_declared" } });
    expect(result.data.access_boundary).toContain("public_copy_search records the searches you actually ran, including a search that found nothing");
  });
  it("validates trimmed, bounded queries in a strict public-copy search object", () => {
    expect(publicCopySearchSchema.parse({ queries: ["  abc  ", "def"] }).queries).toEqual(["abc", "def"]);
    for (const value of [{ queries: ["abc"] }, { queries: Array(13).fill("abc") }, { queries: ["  a ", "abc"] },
      { queries: ["s".repeat(401), "abc"] }, { queries: ["abc", "def"], extra: true }]) {
      expect(publicCopySearchSchema.safeParse(value).success).toBe(false);
    }
  });
  it("admits a public full-text page with an embedded password input", async () => {
    const output = await acquire(html().replace("</body>", '<form><input type="password"></form></body>'));
    expect(output).toMatchObject({ status: "full_text_available", acquisition_state: "FULL_TEXT_READABLE" });
    expect(output).toHaveProperty("coverage_receipt.document_handle");
  });
  it.each(["<meta name='citation_title' content=\"Parkinson's synthetic target article\">", "<meta content=\"Parkinson's synthetic target article\" name='citation_title'>"])("preserves apostrophes in quote-consistent citation metadata %s", async (meta) => {
    const identity = { ...IDENTITY, title: "Parkinson's synthetic target article" };
    const output = await acquire(meta + html(`${identity.title}\nDOI ${identity.doi}`), { identity });
    expect(output.status).toBe("full_text_available");
  });
  it("matches the Crossref title variant when MEDLINE appends a collective author for PMID 10734247", async () => {
    const identity = planAcceptanceIdentities.find(({ pmid }) => pmid === "10734247")!;
    const rt = closedRuntime(html(`${identity.title}\n${identity.first_author}`), { ...identity, title: `${identity.title} Dopaminergic Therapy Study Group.` });
    rt.unpaywallRuntime = closedRuntime(html(), identity).unpaywallRuntime;
    const result = await acquireOpenFullText({ doi: identity.doi, candidate_urls: [{ url: URL }],
      public_copy_search: { queries: [`${identity.doi} synthetic query`, `"${identity.title}" synthetic query`] } }, CONFIG, rt);
    expect(result.data).toMatchObject({ public_copy_search: { status: "declared" }, candidates: [{ identity_verification: "title_match", state: "FULL_TEXT_READABLE" }] });
  });
  it("matches a PDF title hyphenated across a line break", async () => {
    const identity = planAcceptanceIdentities.find(({ pmid }) => pmid === "10734247")!;
    const title = identity.title.replace(/dopaminergic/iu, "Dopa-\nminergic");
    expect(title).not.toBe(identity.title);
    const output = await acquire(syntheticPdf(syntheticArticleText(`${title}\n${identity.first_author}`)), { type: "application/pdf", identity });
    expect(output).toMatchObject({ status: "full_text_available", candidates: [{ identity_verification: "title_match" }] });
  });
  it.each(["Results & Discussion", "R E S U L T S & D I S C U S S I O N"])(
    "admits a PDF with the exact combined heading %s", async (heading) => {
      const text = `${FRONT}\nAbstract\nSynthetic summary.\n1. Materials  and  Methods\n` +
        `${syntheticBody("methods")}\n2. ${heading}\n${syntheticBody("results").repeat(2)}`;
      const output = await acquire(syntheticPdf(text), { type: "application/pdf" });
      expect(output).toMatchObject({ status: "full_text_available", acquisition_state: "FULL_TEXT_READABLE",
        candidates: [{ identity_verification: "doi_exact", sections_observed: ["methods", "results", "discussion"] }] });

      const teaser = `${FRONT}\nAbstract\nThe ${heading} can be found in the full article.`;
      const partial = await acquire(syntheticPdf(teaser), { type: "application/pdf" });
      expect(partial.acquisition_state).not.toBe("FULL_TEXT_READABLE");
      expect(partial).not.toHaveProperty("coverage_receipt");
    });
  it("lesson 86: explains a combined-heading report that was not admitted without loosening admission", async () => {
    const text = `${FRONT}\nAbstract\nSynthetic abstract.\nMethods and Findings\n${syntheticBody("methods")}\n${syntheticBody("results")}\nDiscussion\n${syntheticBody("discussion")}`;
    const output = await acquire(syntheticPdf(text), { type: "application/pdf" });
    expect(output).toMatchObject({ status: "possibly_useful_lead", acquisition_state: "PARTIAL_TEXT_READABLE",
      candidates: [{ state: "PARTIAL_TEXT_READABLE", identity_verification: "doi_exact" }] });
    expect(output.access_boundary).toContain("At least one route returned partial text");
    expect(output.access_boundary).toContain("does not establish that the paper itself is incomplete or scientifically invalid");
    expect(output.access_boundary).toContain("sections_observed");
    expect(output.access_boundary).toContain("candidate_texts");
    expect(output.access_boundary).not.toContain("another tool");
    expect(output.access_boundary).toContain("A different public copy can be passed as candidate_urls or candidate_texts.");
    expect(output).not.toHaveProperty("coverage_receipt");
    expect(output).not.toHaveProperty("blocks");
  });
  it("lesson 86: does not repeat discovery inputs after a partial primary route without a declaration", async () => {
    const bytes = syntheticPdf(`${FRONT}\nMethods\nSynthetic partial methods.`);
    const rt = closedRuntime();
    const location = { pdf_url: "https://repository.example.test/partial.pdf", transport: "https" as const, host_type: "repository", version: "publishedVersion" };
    rt.unpaywallRuntime = {
      resolve: async () => okEnvelope({ provider: "unpaywall", recordType: "open_access_location_resolution",
        accessStatus: "metadata_only", pagination: { exhausted: true }, returned: 1,
        data: { doi: IDENTITY.doi, title: IDENTITY.title, is_oa: true, oa_status: "green",
          full_text_lead_status: "open_location_available", best_location: location, oa_locations: [location] } }),
      fetchDocument: async (url) => ({ finalUrl: url, contentType: "application/pdf", bytes, contentLength: bytes.byteLength, redirects: [] })
    };
    const result = await acquireOpenFullText({ doi: IDENTITY.doi }, CONFIG, rt);
    expect(result.data).toMatchObject({ acquisition_state: "PRIMARY_OA_ROUTES_EXHAUSTED",
      discovery_attempts: expect.arrayContaining([expect.objectContaining({ route: "unpaywall", result: "partial_text" })]) });
    expect(result.data.access_boundary).toContain("At least one route returned partial text");
    expect(result.data.access_boundary).toContain("candidate_urls records public copies found; candidate_texts accepts AI-supplied search-index copies");
    expect(result.data.access_boundary).not.toContain("A different public copy can be passed");
    expect(result.data.access_boundary).not.toContain("another tool");
  });
  it("lesson 86: keeps the spaced heading positive and abstract-only control distinct", async () => {
    const text = syntheticArticleText(FRONT).replace("\nMethods\n", "\nM E T H O D S\n");
    const full = await acquire(syntheticPdf(text), { type: "application/pdf" });
    expect(full).toMatchObject({ status: "full_text_available", acquisition_state: "FULL_TEXT_READABLE" });
    expect(full.access_boundary ?? "").not.toContain("At least one route returned partial text");
    const abstractOnly = await acquire(syntheticPdf(`${FRONT}\nAbstract\n${syntheticBody("abstract")}`), { type: "application/pdf" });
    expect(abstractOnly).toMatchObject({ status: "possibly_useful_lead", acquisition_state: "ABSTRACT_ONLY" });
    expect(abstractOnly.access_boundary).not.toContain("At least one route returned partial text");
    expect(abstractOnly).not.toHaveProperty("coverage_receipt");
  });
  it.each(["footer", "second page"])("verifies a PDF DOI in the %s after the abstract", async (area) => {
    const prefix = area === "second page" ? Array(65).fill("Synthetic cover page line").join("\n") + "\n" : "";
    const text = `${prefix}Synthetic front matter\nAbstract\nSynthetic abstract.\nDOI ${IDENTITY.doi}\nMethods\n${syntheticBody("methods")}\nResults\n${syntheticBody("results")}\nDiscussion\n${syntheticBody("discussion")}`;
    const output = await acquire(syntheticPdf(text), { type: "application/pdf" });
    expect(output).toMatchObject({ status: "full_text_available", candidates: [{ identity_verification: "doi_exact" }] });
  });
  it("reports the checks on a print PDF without a DOI and admits a corrected copy by the same rule", async () => {
    const first = await acquire(syntheticPdf(syntheticArticleText(IDENTITY.title)), { type: "application/pdf" });
    console.log("W74 print PDF refusal bytes", Buffer.byteLength(JSON.stringify(first)));
    expect(first.acquisition_state).toBe("IDENTITY_MISMATCH");
    expect(first.candidates?.[0]?.limitations?.join(" ")).toContain("Identity checks in PDF pages 1–2 before references: matched: title; differed: none; not found: doi, first_author, year.");
    expect(first.candidates?.[0]?.limitations?.join(" ")).toContain("acquire_open_full_text");
    expect(first.access_boundary).toContain("Candidate 1: Identity checks in PDF pages");
    expect(first).not.toHaveProperty("coverage_receipt");
    const corrected = await acquire(syntheticPdf(syntheticArticleText(FRONT)), { type: "application/pdf" });
    expect(corrected.acquisition_state).toBe("FULL_TEXT_READABLE");
  });

  it("names a differing own title and DOI without echoing unrelated page content", async () => {
    const title = "Other article " + "T".repeat(240);
    const first = await acquire(`<meta name="citation_title" content="${title}"><meta name="citation_doi" content="10.1234/different">` + html("Other article\nSECRET-UNRELATED-PAGE-TEXT"));
    console.log("W74 HTML refusal bytes", Buffer.byteLength(JSON.stringify(first)));
    const detail = first.candidates?.[0]?.limitations?.join(" ") ?? "";
    expect(detail).toContain("differed: doi, title");
    expect(detail).toContain("page text (own title):");
    expect(detail).not.toContain(title);
    expect(detail).not.toContain("SECRET-UNRELATED-PAGE-TEXT");
    expect(first.acquisition_state).toBe("IDENTITY_MISMATCH");
  });

  it("excludes references from the PDF identity area", () => {
    expect(verifyArticleIdentity(IDENTITY, `Synthetic review\nReferences\n${FRONT}`, undefined, { pdf: true })).toBeUndefined();
  });
  it("excludes a DOI appearing only on a later PDF page from identity verification", async () => {
    const covers = Array(130).fill("Synthetic cover page line").join("\n");
    const output = await acquire(syntheticPdf(`${covers}\n${syntheticArticleText(FRONT)}`), { type: "application/pdf" });
    expect(output).toMatchObject({ acquisition_state: "IDENTITY_MISMATCH", candidates: [{ identity_verification: "not_verified" }] });
    expect(output).not.toHaveProperty("coverage_receipt");
  });
  it.each([IDENTITY.doi, "10.1234/another.paper"])("checks HTML citation_doi %s as the page identity", async (doi) => {
    const output = await acquire(`<meta content="${doi}" name="citation_doi">` + html(`${IDENTITY.title}\nSynthetic author information`));
    expect(output.acquisition_state).toBe(doi === IDENTITY.doi ? "FULL_TEXT_READABLE" : "IDENTITY_MISMATCH");
    if (doi === IDENTITY.doi) expect(output).toHaveProperty("source.identity_verification", "doi_exact");
  });
  it.each(["text/plain", "application/pdf"])("verifies compact PII identity in %s", async (type) => {
    const identity = { ...IDENTITY, pii: "S0887899499001526" };
    const text = syntheticArticleText("Synthetic front matter\nPII: S0887-8994(99)00152-6");
    const output = await acquire(type === "application/pdf" ? syntheticPdf(text) : text, { type, identity });
    expect(output).toMatchObject({ status: "full_text_available", source: { identity_verification: "pii_exact" }, candidates: [{ identity_verification: "pii_exact" }] });
  });
  it("rejects structured abstract labels followed by unrelated related-paper text", async () => {
    const content = `<h1>${IDENTITY.title}</h1><p>DOI ${IDENTITY.doi}</p><h2>Abstract</h2><strong>Methods</strong><p>Synthetic abstract method.</p><strong>Results</strong><p>Synthetic abstract result.</p><strong>Discussion</strong><p>Synthetic abstract conclusion.</p><h2>Related papers</h2><p>${"Synthetic unrelated related-paper information. ".repeat(180)}</p>`;
    const output = await acquire(content);
    expect(output.acquisition_state).not.toBe("FULL_TEXT_READABLE");
    expect(output).not.toHaveProperty("coverage_receipt");
  });
  it.each(["unknown-synthetic-charset", "utf-8"])("decodes %s text with replacement rather than rejecting its body", async (charset) => {
    const bytes = Buffer.concat([Buffer.from(html()), Buffer.from([0xff])]);
    expect(await acquire(bytes, { type: `text/html; charset=${charset}` })).toMatchObject({ status: "full_text_available" });
  });
  it("fetches candidates concurrently, preserves result order and breaks equal ranks by input order", async () => {
    const rt = closedRuntime();
    const fetcher = rt.candidateRuntime!.documentFetchRuntime!.requestDocument!;
    let releaseFirst!: () => void;
    const started: string[] = [];
    rt.candidateRuntime!.documentFetchRuntime!.requestDocument = async (...args) => {
      started.push(args[0].toString());
      if (started.length === 1) await new Promise<void>((resolve) => { releaseFirst = resolve; });
      else releaseFirst();
      return fetcher(...args);
    };
    const urls = ["https://zenodo.org/first", "https://zenodo.org/second"];
    const result = await acquireOpenFullText({ doi: IDENTITY.doi, candidate_urls: urls.map((url) => ({ url })) }, CONFIG, rt);
    expect(started).toEqual(urls);
    expect(result.data.candidates?.map(({ url }) => url)).toEqual(urls);
    expect(result.data.document_index?.source.canonical_url).toBe(urls[0]);
  });
  it.each(["rate_limited", "error"] as const)("keeps Unpaywall %s as a failed route, never inaccessible", async (status) => {
    const unpaywall = await acquireUnpaywallFullText(IDENTITY.doi, CONFIG, { resolve: async () => unavailable(status) });
    expect(unpaywall.access_status).toBe("error");
    expect(unpaywall.data.acquisition_state).toBe("PROVIDER_UNAVAILABLE");
    const rt = runtime(html());
    rt.unpaywallRuntime = { resolve: async () => unavailable(status) };
    const result = await acquireOpenFullText({ doi: IDENTITY.doi }, CONFIG, rt);
    expect(result.data.discovery_attempts).toEqual([{ route: "europe_pmc", result: "not_found" }, { route: "unpaywall", result: "error", identifier: IDENTITY.doi }]);
    expect(result.data.acquisition_state).toBe("PRIMARY_OA_ROUTES_EXHAUSTED");
    expect(result.data.access_boundary).toContain(`title "${IDENTITY.title}", DOI ${IDENTITY.doi}, PMID ${IDENTITY.pmid}`);
    expect(result.data.access_boundary).toContain("candidate_urls");
    expect(result.data.access_boundary).not.toContain("inaccessible");
  });
  it("recovers Europe PMC not_found plus Unpaywall failure with an Academia HTML copy and a handle", async () => {
    const output = await acquire(html());
    expect(output).toMatchObject({ status: "full_text_available", acquisition_state: "FULL_TEXT_READABLE",
      discovery_attempts: [{ route: "europe_pmc", result: "not_found" }, { route: "unpaywall", result: "error" }, { route: "candidate", result: "indexed" }],
      candidates: [{ url: URL, source_class: "researcher_upload", retrieval_provider: "direct", state: "FULL_TEXT_READABLE", identity_verification: "doi_exact", sections_observed: ["methods", "results", "discussion"], completeness: "full_text", retrieved_at: "2026-10-07T00:00:00.000Z" }],
      coverage_receipt: { document_handle: expect.stringMatching(/^aft1_/u) } });
  });
  it.each(planAcceptanceIdentities)("recovers the plan's DOI identity for PMID $pmid ($first_author)", async (identity) => {
    const front = `${identity.title}\n${identity.first_author} ${identity.year} ${identity.journal}\nDOI ${identity.doi}`;
    const output = await acquire(html(front), { identity });
    expect(output).toMatchObject({ requested_doi: identity.doi, status: "full_text_available", acquisition_state: "FULL_TEXT_READABLE",
      candidates: [{ identity_verification: "doi_exact", source_class: "researcher_upload", sections_observed: ["methods", "results", "discussion"] }] });
    expect(output).toHaveProperty("coverage_receipt.document_handle");
  });
  it.each(planAcceptanceIdentities.flatMap((identity) =>
    (["author", "year"] as const).map((basis) => ({ ...identity, basis }))
  ))("recovers PMID $pmid by exact title plus $basis without a DOI in the text", async (identity) => {
    const content = html(`${identity.title}\n${identity.basis === "author" ? identity.first_author : identity.year}`);
    expect(content).not.toContain(identity.doi);
    const output = await acquire(content, { identity });
    expect(output).toMatchObject({ requested_doi: identity.doi, status: "full_text_available", acquisition_state: "FULL_TEXT_READABLE",
      candidates: [{ identity_verification: "title_match", source_class: "researcher_upload", sections_observed: ["methods", "results", "discussion"] }] });
    expect(output).toHaveProperty("coverage_receipt.document_handle");
  });

  it.each([
    ["abstract-only researcher upload", `<h1>${IDENTITY.title}</h1><p>DOI ${IDENTITY.doi}</p><h2>Abstract</h2><p>${syntheticBody("abstract").repeat(4)}</p>`, "ABSTRACT_ONLY"],
    ["similar title for a different paper", html(`Exact synthetic target article revisited\nOtherauthor 2002\nDOI 10.1234/other.paper`), "IDENTITY_MISMATCH"],
    ["review quoting the target paper", html(`A review of synthetic measurements\nReviewauthor 2010\nDOI 10.1234/a.review`).replace("</body>", `<h2>References</h2><p>${FRONT}</p></body>`), "IDENTITY_MISMATCH"],
    ["login page", '<h1>Login required</h1><form><input type="password"></form>', "PAYWALL_OR_LOGIN_REQUIRED"],
    ["paywall page", '<h1>Subscription required</h1>', "PAYWALL_OR_LOGIN_REQUIRED"],
    ["challenge page", '<h1>Just a moment...</h1><div id="cf-challenge">Checking your browser</div>', "CANDIDATE_FOUND_FETCH_BLOCKED"],
    ["JavaScript-only page", '<div id="app"></div><script src="/app.js"></script>', "CANDIDATE_FOUND_FETCH_BLOCKED"],
    ["missing discussion", html().replace(/<h2>Discussion<\/h2>[\s\S]*?<\/body>/u, "</body>"), "PARTIAL_TEXT_READABLE"],
    ["short three-section text", `<h1>${IDENTITY.title}</h1><p>DOI ${IDENTITY.doi}</p><h2>Methods</h2><p>${"Synthetic method. ".repeat(10)}</p><h2>Results</h2><p>${"Synthetic result. ".repeat(10)}</p><h2>Discussion</h2><p>${"Synthetic discussion. ".repeat(10)}</p>`, "PARTIAL_TEXT_READABLE"]
  ] as const)("rejects admission for %s", async (_label, content, state) => {
    const output = await acquire(content);
    expect(output).toMatchObject({ status: "possibly_useful_lead", acquisition_state: state, candidates: [{ state }] });
    expect(output).not.toHaveProperty("coverage_receipt");
    expect(output).not.toHaveProperty("blocks");
  });
  it("rejects a PDF containing only front matter", async () => {
    const output = await acquire(syntheticPdf(FRONT), { type: "application/pdf" });
    expect(output).toMatchObject({ status: "possibly_useful_lead", acquisition_state: "ABSTRACT_ONLY", candidates: [{ state: "ABSTRACT_ONLY", identity_verification: "doi_exact" }] });
    expect(output).not.toHaveProperty("coverage_receipt");
  });
  it("admits a candidate PDF using the same identity and completeness rule", async () => {
    expect(await acquire(syntheticPdf(syntheticArticleText(FRONT)), { type: "application/pdf" }))
      .toMatchObject({ status: "full_text_available", source: { provider: "direct_candidate", format: "pdf_text" } });
  });
  it.each(["text/plain", "application/xhtml+xml"])("admits bounded %s documents", async (type) => {
    const output = await acquire(type === "text/plain" ? syntheticArticleText(FRONT) : html(), { type });
    expect(output.status).toBe("full_text_available");
  });
  it("preserves entity-encoded French headings and exact article identity", async () => {
    const content = html().replace("Methods", "M&eacute;thodes").replace("Results", "R&eacute;sultats").replace("Discussion", "Conclusions");
    expect(await acquire(content)).toMatchObject({ status: "full_text_available", candidates: [{ sections_observed: ["methods", "results", "discussion"] }] });
  });
  it("decodes a declared public-text charset without executing HTML", async () => {
    const content = html().replace("Methods", "Méthodes").replace("Results", "Résultats").replace("Discussion", "Conclusions");
    expect(await acquire(new Uint8Array(Buffer.from(content, "latin1")), { type: "text/html; charset=iso-8859-1" })).toMatchObject({ status: "full_text_available" });
  });

  it.each([401, 402, 403, 429, 503, 404, 410])("classifies candidate HTTP %i without calling the paper inaccessible", async (status) => {
    const output = await acquire("", { failure: status });
    const state: AcquisitionState = status === 401 || status === 402 ? "PAYWALL_OR_LOGIN_REQUIRED" : status === 404 || status === 410 ? "NO_COPY_FOUND_AFTER_EXPANDED_SEARCH" : status === 429 || status >= 500 ? "PROVIDER_UNAVAILABLE" : "CANDIDATE_FOUND_FETCH_BLOCKED";
    expect(output).toMatchObject({ status: "possibly_useful_lead", candidates: [{ state }], acquisition_state: state });
    expect(output).not.toHaveProperty("coverage_receipt");
  });
  it("preserves network failure as unavailable and continues subsequent candidates", async () => {
    const rt = runtime(html());
    const goodFetch = rt.candidateRuntime!.documentFetchRuntime!.requestDocument!;
    rt.candidateRuntime!.documentFetchRuntime!.requestDocument = vi.fn().mockRejectedValueOnce(new Error("synthetic network error")).mockImplementation(goodFetch);
    const result = await acquireOpenFullText({ doi: IDENTITY.doi, candidate_urls: [{ url: URL }, { url: "https://zenodo.org/open" }] }, CONFIG, rt);
    expect(result.data).toMatchObject({ acquisition_state: "FULL_TEXT_READABLE", candidates: [{ state: "PROVIDER_UNAVAILABLE" }, { state: "FULL_TEXT_READABLE" }], document_index: { source: { canonical_url: "https://zenodo.org/open" } } });
  });
  it.each(["author", "year"])("accepts the exact normalized title plus %s without a DOI", async (basis) => {
    const content = html(`${IDENTITY.title}\n${basis === "author" ? IDENTITY.first_author : IDENTITY.year}`);
    const output = await acquire(content);
    expect(output).toMatchObject({ status: "full_text_available", candidates: [{ identity_verification: "title_match" }] });
  });
  it("rejects the exact title without an author or year", async () => {
    expect(await acquire(html(IDENTITY.title))).toMatchObject({ acquisition_state: "IDENTITY_MISMATCH" });
  });
  it("prefers full repository text over full researcher upload, but full upload over a repository abstract", async () => {
    const rt = runtime(html(), { urls: { "https://zenodo.org/abstract": `<h1>${IDENTITY.title}</h1><p>DOI ${IDENTITY.doi}</p><h2>Abstract</h2><p>Synthetic summary.</p>` } });
    for (const repositoryUrl of ["https://zenodo.org/full", "https://zenodo.org/abstract"]) {
      const result = await acquireOpenFullText({ doi: IDENTITY.doi, candidate_urls: [{ url: URL }, { url: repositoryUrl }] }, CONFIG, rt);
      expect(result.data.document_index?.source.canonical_url).toBe(repositoryUrl.endsWith("full") ? repositoryUrl : URL);
    }
  });
  it("bounds the number of candidate blocks before issuing a handle", async () => {
    const text = `${FRONT}\nMethods\n${"Synthetic line.\n".repeat(100_001)}`;
    expect(await acquire(text, { type: "text/plain" })).toMatchObject({ status: "possibly_useful_lead", acquisition_state: "CANDIDATE_FOUND_FETCH_BLOCKED" });
  });

  it("budgets first-page candidate provenance and long URLs within client limits", async () => {
    const rt = runtime(html().replaceAll(syntheticBody("methods"), syntheticBody("methods").repeat(8)));
    const executor = createOpenFullTextExecutor({ acquire: (input) => acquireOpenFullText(input, CONFIG, rt), unpaywallConfig: CONFIG });
    const output = await executor.acquire({ doi: IDENTITY.doi, candidate_urls: Array.from({ length: 5 }, (_, n) => ({ url: `https://www.academia.edu/${"s".repeat(3_500)}?copy=${n}` })) });
    expect(output.status).toBe("full_text_available");
    expect(JSON.stringify(output).length).toBeLessThanOrEqual(40_000);
    expect(output.discovery_attempts.filter(({ route }) => route === "candidate").map(({ identifier }) => identifier)).toEqual(["candidate_1", "candidate_2", "candidate_3", "candidate_4", "candidate_5"]);
  });

  it("classifies exact hosts before declared class and refuses suffix lookalikes", () => {
    expect(classifySource(URL, "publisher")).toBe("researcher_upload");
    expect(classifySource("https://researchgate.net/doc", undefined)).toBe("researcher_upload");
    expect(classifySource("https://ncbi.nlm.nih.gov/doc", "other")).toBe("repository");
    expect(classifySource("https://www.sciencedirect.com/doc", "other")).toBe("publisher");
    expect(classifySource("https://resolved.example.org/doc", "other", "resolved.example.org")).toBe("publisher");
    expect(classifySource("https://academia.edu.evil.example/doc", undefined)).toBe("other");
    expect(classifySource("https://person.example.org/doc", "author_copy")).toBe("author_copy");
    expect(sourceClassification(URL, "publisher")).toEqual({ source_class: "researcher_upload", source_class_basis: "known_host" });
    expect(sourceClassification("https://resolved.example.org/doc", "other", "resolved.example.org")).toEqual({ source_class: "publisher", source_class_basis: "metadata_publisher_host" });
    for (const declared of ["publisher", "researcher_upload", "other"] as const) {
      expect(sourceClassification("https://unknown.example/doc", declared)).toEqual({ source_class: "other", source_class_basis: "unrecognized_host" });
    }
    for (const declared of ["author_copy", "repository"] as const) {
      expect(sourceClassification("https://unknown.example/doc", declared)).toEqual({ source_class: declared, source_class_basis: "declared" });
    }
  });
  it("requires 6,000 body characters without inflating them with an abstract", () => {
    const blocks = ["Methods", "Results", "Discussion"].map((heading) => ({ kind: "paragraph" as const, section_path: [heading], text: "S".repeat(2_000) }));
    expect(admitFullText(blocks).state).toBe("FULL_TEXT_READABLE");
    blocks[0]!.text = "S".repeat(1_999);
    expect(admitFullText([...blocks, { kind: "abstract", section_path: ["Abstract"], text: "S".repeat(12_000) }]).state).toBe("PARTIAL_TEXT_READABLE");
    expect(admitFullText([{ kind: "paragraph", section_path: [], text: "Synthetic unlabeled body. ".repeat(300) }]).state).toBe("PARTIAL_TEXT_READABLE");
  });
  it("keeps title length, surname and year support exact", () => {
    expect(verifyArticleIdentity({ doi: IDENTITY.doi, title: "Short title", year: "2001" }, "Short title 2001")).toBeUndefined();
    for (const support of ["NotFixtureauthor", "20010"]) {
      expect(verifyArticleIdentity(IDENTITY, `${IDENTITY.title}\n${support}`)).toBeUndefined();
    }
    expect(verifyArticleIdentity({ doi: IDENTITY.doi, pii: "123456789" }, "PII 123456789")).toBeUndefined();
  });
  it.each(["results and discussion", "résultats et discussion", "resultados y discusión", "resultados e discussão", "ergebnisse und diskussion", "risultati e discussione"])("credits both kinds in %s without counting the body twice", (heading) => {
    const blocks = [{ kind: "paragraph", section_path: ["Methods"], text: "S".repeat(2_000) },
      { kind: "paragraph", section_path: [heading], text: "S".repeat(3_999) }];
    expect(admitFullText(blocks)).toMatchObject({ state: "PARTIAL_TEXT_READABLE", body_characters: 5_999, sections_observed: ["methods", "results", "discussion"] });
    blocks[1]!.text += "S";
    expect(admitFullText(blocks)).toMatchObject({ state: "FULL_TEXT_READABLE", body_characters: 6_000 });
  });
  it.each(["case report", "case presentation", "case description", "case history", "présentation du cas", "observation", "cas clinique", "caso clínico", "presentación del caso", "relato de caso", "fallbericht", "kasuistik", "caso clinico", "presentazione del caso"])("credits methods and results for %s", (heading) => {
    expect(admitFullText([{ kind: "paragraph", section_path: [heading], text: "S".repeat(4_000) },
      { kind: "paragraph", section_path: ["Discussion and conclusion"], text: "S".repeat(2_000) }]))
      .toMatchObject({ state: "FULL_TEXT_READABLE", body_characters: 6_000 });
  });
  it.each(["methods and materials", "experimental", "experimental section"])("credits methods for %s with the per-section minimum", (heading) => {
    const blocks = [heading, "Results", "Discussion"].map((label, n) => ({ kind: "paragraph", section_path: [label], text: "S".repeat(n === 0 ? 999 : 3_000) }));
    expect(admitFullText(blocks).state).toBe("PARTIAL_TEXT_READABLE");
    blocks[0]!.text += "S";
    expect(admitFullText(blocks).state).toBe("FULL_TEXT_READABLE");
  });
  it.each(["DNS", "connection", "TLS", "timeout"])("preserves %s failure as provider unavailable using the transport code", async (kind) => {
    const rt = closedRuntime();
    rt.candidateRuntime!.documentFetchRuntime!.resolveAddresses = async () => { throw new Error(`Synthetic ${kind}`); };
    const result = await acquireOpenFullText({ doi: IDENTITY.doi, candidate_urls: [{ url: URL }], public_copy_search: SEARCH }, CONFIG, rt);
    expect(result.data).toMatchObject({ acquisition_state: "PROVIDER_UNAVAILABLE", candidates: [{ state: "PROVIDER_UNAVAILABLE" }] });
  });
  it.each(["destination", "redirect_limit", "byte_limit", "unsupported_content", "undecodable_body"] as const)("preserves typed %s refusal as blocked rather than unavailable", async (code) => {
    const rt = closedRuntime();
    rt.candidateRuntime!.fetchDocument = async () => { throw new DiscoveredDocumentError(code, "Identical synthetic error message"); };
    const result = await acquireOpenFullText({ doi: IDENTITY.doi, candidate_urls: [{ url: URL }], public_copy_search: SEARCH }, CONFIG, rt);
    expect(result.data).toMatchObject({ acquisition_state: "CANDIDATE_FOUND_FETCH_BLOCKED", candidates: [{ state: "CANDIDATE_FOUND_FETCH_BLOCKED" }] });
    expect(result.data.discovery_attempts.at(-1)?.result).toBe("fetch_blocked");
  });

  it.each([
    ["Méthodes", "Résultats", "Conclusions"], ["Materiales y métodos", "Resultados", "Discusión"],
    ["Materiais e métodos", "Resultados", "Discussão"], ["Material und Methoden", "Ergebnisse", "Schlussfolgerungen"],
    ["Materiali e metodi", "Risultati", "Conclusioni"], ["Experimental procedures", "Results", "Conclusions"]
  ])("recognizes exact structural headings %s / %s / %s", (methods, results, discussion) => {
    const blocks = [methods, results, discussion].map((heading) => ({ kind: "paragraph" as const, section_path: [heading], text: syntheticBody("content") }));
    expect(admitFullText(blocks).state).toBe("FULL_TEXT_READABLE");
    expect(admitFullText([{ kind: "paragraph", section_path: [], text: `This prose mentions ${methods}, ${results}, and ${discussion}.` }]).state).toBe("ABSTRACT_ONLY");
  });
});

// The recheck of #417: one HTML extraction feeds full-text admission, the paywall labels and the quote lookup, and a
// layout made for the lookup (inline elements inline, option and table cells on lines of their own) changed the other
// two. The stored text keeps the line layout they were built on, as at 06b96b14: each page below is one the review
// tried, with the state that layout gives it, which the browser-like layout of 57e8f750 changed.
describe("the stored text's line layout, as full-text admission and the paywall labels read it", () => {
  const front = `<h1>${IDENTITY.title}</h1><p>${IDENTITY.first_author} ${IDENTITY.year} DOI ${IDENTITY.doi}</p>`;
  const teaser = "Synthetic teaser sentence about the fixture participants and their generated measurements. ".repeat(4);
  // A paywalled landing page: a menu that jumps to its sections, a teaser and the paywall's label.
  const paywall = `<html><body>${front}<label>Jump to</label><select><option>Methods</option><option>Results</option>` +
    `<option>Discussion</option></select><p>${teaser}</p>` +
    "<p><strong>Subscription required</strong> to read the full article.</p></body></html>";
  // A full text whose sections start with a run-in bold heading.
  const runIn = `<html><body>${front}<h2>Abstract</h2><p>Synthetic summary.</p>` + ["Methods", "Results", "Discussion"]
    .map((section) => `<p><b>${section}</b> ${syntheticBody(section.toLowerCase()).replaceAll("\n", " ")}</p>`).join("") +
    "</body></html>";
  // A page whose table names its sections in cells, each row's text beside them.
  const table = `<html><body>${front}<table>` + ["Methods", "Results", "Discussion"].map((section) =>
    `<tr><td>${section}</td><td>${syntheticBody(section.toLowerCase()).replaceAll("\n", " ")}</td></tr>`).join("") +
    "</table></body></html>";

  it("keeps a paywalled landing page with a section menu abstract-only and paywalled, so it is no public basis", async () => {
    const output = await acquire(paywall);
    expect(output.candidates).toEqual([expect.objectContaining({ state: "PAYWALL_OR_LOGIN_REQUIRED",
      completeness: "abstract_only", identity_verification: "doi_exact", sections_observed: [] })]);
    expect(output).not.toHaveProperty("coverage_receipt");
    // A public-only account's library copy needs a public page of the paper's text: this one is none.
    const fetchPdf = vi.fn();
    const rt = runtime(paywall);
    rt.ownerLibrary = { access: "public_only", fetchPdf };
    await acquireOpenFullText({ doi: IDENTITY.doi, candidate_urls: [{ url: URL }] }, CONFIG, rt);
    expect(fetchPdf).not.toHaveBeenCalled();
  });

  // As HTML's tokenizer reads it, "</" and anything but a letter starts a bogus comment up to ">": a sloppy end tag
  // ("</ p>") goes, so the label stays a line of its own.
  it("reads a sloppy end tag as HTML's tokenizer does, so a paywall's label keeps its line", async () => {
    const sloppy = paywall.replace("<p><strong>Subscription required</strong> to read the full article.</p>",
      "<p>Subscription required</ p>");
    expect(sloppy).not.toBe(paywall);
    expect((await acquire(sloppy)).candidates).toEqual([expect.objectContaining({ state: "PAYWALL_OR_LOGIN_REQUIRED",
      completeness: "abstract_only" })]);
    expect(extractHtmlText("<p>One line</ br>two</p><p>an end</ >tag, a bare </>one</p>").text)
      .toBe("One line two\nan end tag, a bare one");
    expect(extractHtmlText("<p>Pain fell (p<0.05) while a < b held, and function rose (q>0.1).</p>").text)
      .toBe("Pain fell (p<0.05) while a < b held, and function rose (q>0.1).");
  });

  it("admits a full text whose sections start with run-in bold headings", async () => {
    expect((await acquire(runIn)).candidates).toEqual([expect.objectContaining({ state: "FULL_TEXT_READABLE",
      sections_observed: ["methods", "results", "discussion"] })]);
  });

  it("reads a table's section names in its cells as part of each row's text, never as headings", async () => {
    expect((await acquire(table)).candidates).toEqual([expect.objectContaining({ state: "PARTIAL_TEXT_READABLE",
      sections_observed: [] })]);
  });

  it("lays the text out on the lines admission reads, a superscript's digits in Unicode's, a bare < as text", () => {
    expect(extractHtmlText("<p>Pain scores did <b>not</b>\ndecrease after 12 weeks.</p><p><strong>Results</strong> " +
      "Pain fell<sup>4,5&ndash;7</sup> in <i>E</i><sub>2</sub> users (p<0.05) and function rose (q>0.1).</p>").text)
      .toBe("Pain scores did\nnot\ndecrease after 12 weeks.\nResults\nPain fell⁴,⁵⁻⁷ in E 2 users (p<0.05) and function rose (q>0.1).");
    expect(extractHtmlText("<h1>Fall risk (p<0.05) in <i>older</i> adults</h1>").title).toBe("Fall risk (p<0.05) in older adults");
  });
});

describe("candidate transport reuses SSRF boundaries", () => {
  it.each(["https://127.0.0.1/doc", "https://169.254.169.254/doc", "https://[::1]/doc", "https://[fec0::1]/doc", "https://[2001:0db8::1]/doc", "https://user:secret@public.example/doc", "http://public.example/doc"])("rejects %s before a request", async (url) => {
    const requestDocument = vi.fn();
    await expect(fetchCandidateDocument(url, { resolveAddresses: async () => ["93.184.216.34"], requestDocument })).rejects.toThrow();
    expect(requestDocument).not.toHaveBeenCalled();
  });
  it("rechecks redirect DNS and rejects a rebound destination", async () => {
    const requestDocument = vi.fn(async () => ({ status: 302, headers: new Headers({ location: "https://rebound.example/doc" }), bytes: new Uint8Array() }));
    await expect(fetchCandidateDocument("https://public.example/doc", { resolveAddresses: async (host) => host === "public.example" ? ["93.184.216.34"] : ["10.0.0.1"], requestDocument })).rejects.toThrow("outside the public internet");
    expect(requestDocument).toHaveBeenCalledOnce();
  });
  it("enforces the byte cap on candidate HTML", async () => {
    await expect(fetchCandidateDocument(URL, { resolveAddresses: async () => ["93.184.216.34"], maximumBytes: 10,
      fetch: vi.fn(async () => new Response("synthetic oversized body", { headers: { "content-type": "text/html" } })) as typeof fetch })).rejects.toThrow("byte limit");
  });
});

describe("dated SSRN working-paper identity", () => {
  const paper = { doi: "10.2139/ssrn.9401701", title: "Brief trial notes", first_author: "Sample", year: "2020" };
  const recordUrl = "https://ssrn.com/abstract=9401701";
  const footer = "Electronic copy available at: " + recordUrl;
  const front = paper.title + "\nAlex Sample, Robin Fixture\nJuly 31, 2020\n" + footer;
  const metadata = {
    DOI: paper.doi,
    title: [paper.title],
    author: [{ family: "Sample" }, { family: "Fixture" }],
    posted: { "date-parts": [[2020, 7, 31]] },
    resource: { primary: { URL: recordUrl } }
  };
  async function acquirePaper(text: string, requested = paper, work = metadata) {
    const fetchRecord = vi.fn(async (_request: URL) => Response.json({ status: "ok", "message-type": "work", message: work }));
    vi.stubGlobal("fetch", fetchRecord);
    try {
      const output = await acquire(syntheticPdf(text), { identity: requested, type: "application/pdf" });
      if (requested.doi === paper.doi) {
        expect(fetchRecord).toHaveBeenCalledOnce();
        expect(String(fetchRecord.mock.calls[0]?.[0] ?? "")).toBe("https://api.crossref.org/works/" + encodeURIComponent(paper.doi));
      } else {
        expect(fetchRecord).not.toHaveBeenCalled();
      }
      return output;
    } finally {
      vi.unstubAllGlobals();
    }
  }
  it("indexes the short-titled dated working paper under its own DOI", async () => {
    const output = await acquirePaper(syntheticArticleText(front));
    expect(output).toMatchObject({ status: "full_text_available",
      source: { doi: paper.doi, title: paper.title, version: "SSRN working paper (2020-07-31)", identity_verification: "title_match" } });
    expect(output).toHaveProperty("coverage_receipt.document_handle");
  });
  it.each([
    ["different repository record", front.replace("9401701", "9401702"), "exact SSRN record"],
    ["different manuscript date", front.replace("July 31, 2020", "July 21, 2020"), "date on the PDF"],
    ["same date accompanied by another revision date", front.replace(footer, "August 2, 2020\n" + footer), "date on the PDF"],
    ["different author", front.replace("Robin Fixture", "Robin Other"), "byline"],
    ["publisher DOI on the PDF", front + "\nDOI 10.1234/synthetic.journal", "different DOI"],
    ["title in references only", "An unrelated paper", "own front pages"]
  ])("does not index a copy with %s", async (name, header, reason) => {
    const body = name.startsWith("title in references") ? header + "\nAbstract\nUnrelated abstract.\nReferences\n" + front
      : syntheticArticleText(header);
    const output = await acquirePaper(body);
    expect(output).toMatchObject({ acquisition_state: "IDENTITY_MISMATCH",
      candidates: [{ limitations: expect.arrayContaining([expect.stringContaining(reason)]) }] });
    expect(output).not.toHaveProperty("coverage_receipt");
  });
  it("keeps an SSRN working paper distinct from a requested journal DOI", async () => {
    const output = await acquirePaper(syntheticArticleText(front), { ...paper, doi: "10.1234/synthetic.journal" });
    expect(output).toMatchObject({ acquisition_state: "IDENTITY_MISMATCH" });
    expect(output).not.toHaveProperty("coverage_receipt");
  });
  it("does not certify a candidate with an unrelated DOI registry response", async () => {
    const output = await acquirePaper(syntheticArticleText(front), paper, { ...metadata, DOI: "10.2139/ssrn.9401702" });
    expect(output).toMatchObject({ acquisition_state: "IDENTITY_MISMATCH",
      candidates: [{ limitations: expect.arrayContaining([expect.stringContaining("did not confirm the exact SSRN working-paper record")]) }] });
  });
  it("still refuses full-text audit of an abstract-only copy", async () => {
    const output = await acquirePaper(front + "\nAbstract\nSynthetic abstract only.");
    expect(output).toMatchObject({ acquisition_state: "ABSTRACT_ONLY" });
    expect(output).not.toHaveProperty("coverage_receipt");
  });
});

/** W144 diagnostic only: reproduce the baseline, without changing the admission gate.
 * All titles, authors, numbers and text below are invented; all routes are mocked. */
describe("W144 baseline: paper identity and structural refusals", () => {
  const noEuropePmc: NonNullable<AcquireOpenFullTextRuntime["searchEuropePmc"]> = async () => okEnvelope({
    provider: "europe_pmc", recordType: "europe_pmc_search_result", accessStatus: "complete",
    pagination: { exhausted: true }, returned: 0, data: []
  });
  const suppliedText = (text: string) => ({ url: URL, text, retrieved_via: "client_search_index" as const });
  const ssrn = { doi: "10.2139/ssrn.9417801", title: "Trial note fixture" };
  const repositoryUrl = "https://ssrn.com/abstract=9417801";
  const header = ssrn.title + "\nAvery Sample\nRobin Fixture\nJuly 31, 2020\nElectronic copy available at: " + repositoryUrl;
  const work = { DOI: ssrn.doi, title: [ssrn.title], author: [{ family: "Sample", given: "Avery" }, { family: "Fixture", given: "Robin" }],
    posted: { "date-parts": [[2020, 7, 31]] }, resource: { primary: { URL: repositoryUrl } } };

  const footer = "Electronic copy available at: " + repositoryUrl;
  const suppliedArticle = (front = header, marker = footer) =>
    syntheticArticleText(front).replace("\nResults\n", "\n" + marker + "\nResults\n")
      .replace("\nDiscussion\n", "\n" + marker + "\nDiscussion\n") + "\nReferences\nSynthetic reference.";
  it("SSRN: conventional PDF, ordinal PDF and supplied text without page marks pass; mixed candidates share one registry request", async () => {
    const fetchRegistry = vi.fn(async (_request: URL) => Response.json({ status: "ok", "message-type": "work", message: work }));
    vi.stubGlobal("fetch", fetchRegistry);
    try {
      const text = syntheticArticleText(header);
      const rt = runtime(syntheticPdf(text), { identity: ssrn, type: "application/pdf" });
      rt.searchEuropePmc = noEuropePmc;
      const direct = await acquireOpenFullText({ doi: ssrn.doi, candidate_urls: [{ url: URL }] }, CONFIG, rt);
      expect(direct.data.document_index?.source).toMatchObject({ doi: ssrn.doi,
        version: "SSRN working paper (2020-07-31)", identity_verification: "title_match", provider: "direct_candidate" });
      expect(fetchRegistry).toHaveBeenCalledOnce();
      expect(String(fetchRegistry.mock.calls[0]?.[0])).toBe("https://api.crossref.org/works/" + encodeURIComponent(ssrn.doi));
      fetchRegistry.mockClear();
      const ordinalText = suppliedArticle(header.replace("July 31, 2020", "July 31st, 2020"));
      const supplied = await acquireOpenFullText({ doi: ssrn.doi, candidate_texts: [suppliedText(ordinalText)] }, CONFIG, rt);
      expect(supplied.data.candidates).toMatchObject([{ state: "FULL_TEXT_READABLE", identity_verification: "title_match",
        retrieval_provider: "client_search_index" }]);
      expect(supplied.data.document_index?.source).toMatchObject({ doi: ssrn.doi, version: "SSRN working paper (2020-07-31)",
        provider: "client_supplied", format: "plain_text",
        content_sha256: createHash("sha256").update(ordinalText, "utf8").digest("hex") });
      expect(supplied.data.document_index!.blocks.every((block) => block.page_number === undefined)).toBe(true);
      expect(fetchRegistry).toHaveBeenCalledOnce();
      fetchRegistry.mockClear();
      const finalFooter = ordinalText.replace("\nReferences\n", "\n" + footer + "\nReferences\n");
      const nearReferences = await acquireOpenFullText({ doi: ssrn.doi, candidate_texts: [suppliedText(finalFooter)] }, CONFIG, rt);
      expect(nearReferences.data.document_index?.source).toMatchObject({ version: "SSRN working paper (2020-07-31)", provider: "client_supplied" });
      expect(fetchRegistry).toHaveBeenCalledOnce();
      fetchRegistry.mockClear();
      const ordinal = runtime(syntheticPdf(text.replace("July 31, 2020", "July 31st, 2020")), { identity: ssrn, type: "application/pdf" });
      ordinal.searchEuropePmc = noEuropePmc;
      const mixed = await acquireOpenFullText({ doi: ssrn.doi, candidate_urls: [{ url: URL }],
        candidate_texts: [suppliedText(ordinalText)] }, CONFIG, ordinal);
      expect(mixed.data.candidates?.map((candidate) => candidate.state)).toEqual(["FULL_TEXT_READABLE", "FULL_TEXT_READABLE"]);
      expect(fetchRegistry).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  it("SSRN fused page counters require the exact consecutive run from page one, with no rewriting", async () => {
    const full = suppliedArticle().replace("\nReferences\n", "\n" + footer + "\nReferences\n");
    const numbered = (counters: string[]) => {
      let i = 0;
      return full.replaceAll(footer, () => footer + counters[i++]!);
    };
    const text = numbered(["1", "2", "3", "4"]);
    const fetchRegistry = vi.fn(async () => Response.json({ status: "ok", "message-type": "work", message: work }));
    vi.stubGlobal("fetch", fetchRegistry);
    try {
      const rt = runtime(syntheticPdf(text), { identity: ssrn, type: "application/pdf" });
      rt.searchEuropePmc = noEuropePmc;
      const mixed = await acquireOpenFullText({ doi: ssrn.doi, candidate_urls: [{ url: URL }],
        candidate_texts: [suppliedText(text)] }, CONFIG, rt);
      expect(mixed.data.candidates?.map((candidate) => candidate.state)).toEqual(["FULL_TEXT_READABLE", "FULL_TEXT_READABLE"]);
      expect(fetchRegistry).toHaveBeenCalledOnce();
      fetchRegistry.mockClear();
      const onlyText = await acquireOpenFullText({ doi: ssrn.doi, candidate_texts: [suppliedText(text)] }, CONFIG, rt);
      expect(onlyText.data.document_index?.source).toMatchObject({ version: "SSRN working paper (2020-07-31)",
        provider: "client_supplied", content_sha256: createHash("sha256").update(text, "utf8").digest("hex") });
      expect(onlyText.data.document_index?.blocks.some((block) => block.text.includes(footer + "4"))).toBe(true);
      expect(fetchRegistry).toHaveBeenCalledOnce();
      for (const bad of [
        numbered(["1", "3", "4", "5"]),
        numbered(["1", "2", "2", "3"]),
        numbered(["2", "3", "4", "5"]),
        numbered(["1", "2", "3", "4 trailing"]),
        numbered(["1", "2", "3", "4?extra=1"]),
        numbered(["1", "2", "3", "4?extra=94178014"]),
        numbered(["1", "2", "3", "4?extra=/abstract=94178014"]),
        numbered(["1", "2", "3", "4x"]),
        numbered(["1", "2", "3", "4"]).replace(footer + "4", footer.replace("9417801", "9417802") + "4"),
        numbered(["1", "2", "3", "4"]).replaceAll(footer + "3", "").replaceAll(footer + "4", "")
      ]) {
        fetchRegistry.mockClear();
        const rejected = await acquireOpenFullText({ doi: ssrn.doi, candidate_texts: [suppliedText(bad)] }, CONFIG, rt);
        expect(rejected.data.document_index).toBeUndefined();
        expect(rejected.data.candidates?.[0]?.limitations).toEqual(expect.arrayContaining([expect.stringContaining("exact SSRN record")]));
        expect(fetchRegistry).toHaveBeenCalledOnce();
      }
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([
    ["cover only", syntheticArticleText(header) + "\nReferences\nSynthetic reference.", "repeated exact SSRN"],
    ["reference only", syntheticArticleText(header.replace(footer, "")) + "\nReferences\n" + footer + "\n" + footer, "exact SSRN record"],
    ["swapped body number", suppliedArticle(header, footer.replace("9417801", "9417802")), "exact SSRN record"],
    ["fused page counter", suppliedArticle(header.replace("9417801", "94178011"), footer.replace("9417801", "94178011")), "exact SSRN record"],
    ["wrong title", suppliedArticle(header.replace(ssrn.title, ssrn.title + " different")), "front title"],
    ["wrong byline", suppliedArticle(header.replace("Robin Fixture", "Robin Other")), "byline"],
    ["same family but different given name", suppliedArticle(header.replace("Avery Sample", "Riley Sample")), "byline"],
    ["different own DOI", suppliedArticle(header + "\nDOI 10.1234/synthetic.journal"), "different DOI"],
    ["wrong date", suppliedArticle(header.replace("July 31, 2020", "July 21st, 2020")), "the registry says 2020-07-31"],
    ["wrong ordinal", suppliedArticle(header.replace("July 31, 2020", "July 31th, 2020")), "later revision"],
    ["truncated", suppliedArticle().split("\nReferences\n")[0]!, "repeated exact SSRN"]
  ])("SSRN supplied text refuses %s", async (_name, text, reason) => {
    const fetchRegistry = vi.fn(async () => Response.json({ status: "ok", "message-type": "work", message: work }));
    vi.stubGlobal("fetch", fetchRegistry);
    try {
      const rt = runtime("", { identity: ssrn });
      rt.searchEuropePmc = noEuropePmc;
      const result = await acquireOpenFullText({ doi: ssrn.doi, candidate_texts: [suppliedText(text)] }, CONFIG, rt);
      expect(result.data.candidates).toMatchObject([{ state: "IDENTITY_MISMATCH",
        limitations: expect.arrayContaining([expect.stringContaining(reason)]) }]);
      expect(result.data.document_index).toBeUndefined();
      expect(fetchRegistry).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  it("NBER: identity can pass on both routes while the exact section-label body gate refuses a long numbered paper", async () => {
    const identity = { doi: "10.3386/w9417801", title: "An invented economics paper about public transport", first_author: "Sample", year: "2006" };
    const front = identity.title + "\nAvery Sample\nRobin Fixture\nAugust 2006";
    const article = front + "\nAbstract\nSynthetic summary.\n1. Introduction\n" + syntheticBody("intro") +
      "\n2. Observations\n" + syntheticBody("observations") +
      "\n3. Estimates and comparisons\n" + syntheticBody("estimates") +
      "\n4. Conclusion\n" + syntheticBody("conclusion") + "\nReferences\nSynthetic reference.";
    const rt = runtime(syntheticPdf(article), { identity, type: "application/pdf" });
    const fetchRegistry = vi.fn(async () => { throw new Error("unexpected registry request"); });
    vi.stubGlobal("fetch", fetchRegistry);
    try {
      const output = await acquireOpenFullText({ doi: identity.doi, candidate_urls: [{ url: URL }],
        candidate_texts: [suppliedText(article)] }, CONFIG, rt);
      expect(output.data.candidates).toMatchObject([
        { state: "PARTIAL_TEXT_READABLE", identity_verification: "title_match", sections_observed: ["discussion"], retrieval_provider: "direct" },
        { state: "PARTIAL_TEXT_READABLE", identity_verification: "title_match", sections_observed: ["discussion"], retrieval_provider: "client_search_index" },
      ]);
      expect(output.data.document_index).toBeUndefined();
      expect(output.data.access_boundary).toContain("exact own NBER paper number is missing");
      expect(output.data.candidates?.every((candidate) => candidate.limitations?.some((note) => note.includes("numbered public copy")))).toBe(true);
      expect(fetchRegistry).not.toHaveBeenCalled();
      console.log("W144_BASELINE NBER: direct + text=PARTIAL_TEXT_READABLE, title_match, sections=discussion, registry=0");
    } finally { vi.unstubAllGlobals(); }
  });

  it("NBER numbered copy uses the existing body guard on direct PDF and supplied text; no invented page marks or journal claim", async () => {
    const number = "9417803";
    const identity = { doi: "10.3386/w" + number, title: "An invented economics paper about public transport", first_author: "Sample", year: "2006" };
    const nberUrl = "https://www.nber.org/papers/w" + number;
    const line = "NBER Working Paper No. " + number;
    const header = identity.title + "\nAvery Sample\nRobin Fixture\n" + line + "\nAugust 2006";
    const body = header + "\nAbstract\nSynthetic summary.\nKeywords: transport\n1. Introduction\n" + syntheticBody("intro") +
      "\n" + line + "\n2. Observations\n" + syntheticBody("observations") +
      "\n" + line + "\n3. Estimates and comparisons\n" + syntheticBody("estimates") +
      "\n4. Conclusion\n" + syntheticBody("conclusion") + "\nReferences\nSynthetic reference.";
    const work = { DOI: identity.doi, title: [identity.title], author: [{ family: "Sample", given: "Avery" }],
      issued: { "date-parts": [[2006, 8]] }, resource: { primary: { URL: nberUrl } } };
    const fetchRegistry = vi.fn(async () => Response.json({ status: "ok", "message-type": "work", message: work }));
    vi.stubGlobal("fetch", fetchRegistry);
    try {
      const rt = runtime(syntheticPdf(body), { identity, type: "application/pdf" });
      const result = await acquireOpenFullText({ doi: identity.doi, candidate_urls: [{ url: URL }],
        candidate_texts: [suppliedText(body)] }, CONFIG, rt);
      expect(result.data.candidates?.map((candidate) => candidate.state)).toEqual(["FULL_TEXT_READABLE", "FULL_TEXT_READABLE"]);
      expect(result.data.document_index).toMatchObject({ source: { version: "NBER working paper (2006-08)" }, pdf_body_review: true });
      expect(fetchRegistry).toHaveBeenCalledOnce();
      fetchRegistry.mockClear();
      const executor = createOpenFullTextExecutor({ acquire: (input) => acquireOpenFullText(input, CONFIG, rt), unpaywallConfig: CONFIG });
      const output = await executor.acquire({ doi: identity.doi, candidate_texts: [suppliedText(body)] });
      expect(output).toMatchObject({ status: "full_text_available", source: { provider: "client_supplied", format: "plain_text",
        version: "NBER working paper (2006-08)" }, access_boundary: expect.stringContaining("client-supplied text") });
      expect(output).toHaveProperty("coverage_receipt.document_handle");
      expect(fetchRegistry).toHaveBeenCalledOnce();
      fetchRegistry.mockClear();
      const finalFooter = body.replace("\nReferences\n", "\n" + line + "\nReferences\n");
      const nearReferences = await acquireOpenFullText({ doi: identity.doi, candidate_texts: [suppliedText(finalFooter)] }, CONFIG, rt);
      expect(nearReferences.data.document_index).toMatchObject({
        source: { version: "NBER working paper (2006-08)", provider: "client_supplied" }, pdf_body_review: true
      });
      expect(fetchRegistry).toHaveBeenCalledOnce();
      for (const [changed, reason] of [
        [body.replaceAll(line, "NBER Working Paper No. 9417804"), "NBER number"],
        [body.replaceAll("\n" + line, "").replace("August 2006", line + "\nAugust 2006"), "not independently tied to the body"],
        [body.replace("August 2006", "September 2006"), "registered date"],
        [body.replace("Keywords: transport\n", ""), "intact Article body"],
        [body.split("\nReferences\n")[0]!, "intact Article body"]
      ] as const) {
        fetchRegistry.mockClear();
        const refused = await acquireOpenFullText({ doi: identity.doi, candidate_texts: [suppliedText(changed)] }, CONFIG, rt);
        expect(refused.data.document_index).toBeUndefined();
        expect(refused.data.candidates?.[0]?.limitations).toEqual(expect.arrayContaining([expect.stringContaining(reason)]));
      }
    } finally { vi.unstubAllGlobals(); }
  });

  it("new SSRN route preserves a title and byline in another script; no transliteration or fuzzy match", async () => {
    const title = "試験資料";
    const registry = { ...work, title: [title], author: [{ family: "山田" }, { family: "李" }] };
    const fetchRegistry = vi.fn(async () => Response.json({ status: "ok", "message-type": "work", message: registry }));
    vi.stubGlobal("fetch", fetchRegistry);
    try {
      const rt = runtime("", { identity: { ...ssrn, title } });
      rt.searchEuropePmc = noEuropePmc;
      const front = title + "\n山田\n李\nJuly 31st, 2020\n" + footer;
      const accepted = await acquireOpenFullText({ doi: ssrn.doi, candidate_texts: [suppliedText(suppliedArticle(front))] }, CONFIG, rt);
      expect(accepted.data.document_index?.source.title).toBe(title);
      const rejected = await acquireOpenFullText({ doi: ssrn.doi, candidate_texts: [suppliedText(suppliedArticle(front.replace("李", "利")))] }, CONFIG, rt);
      expect(rejected.data.document_index).toBeUndefined();
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([
    ["manuscript without a series line", "", undefined],
    ["NBER cover with number and address", "\nWorking Paper 9417806\nhttps://www.nber.org/papers/w9417806", "Working paper NBER 9417806; not the journal article"],
    ["NBER cover with its own DOI", "\nWorking Paper 9417806\nhttps://www.nber.org/papers/w9417806\nDOI 10.3386/w9417806", "Working paper NBER 9417806; not the journal article"],
    ["SSRN line under authors", "\n" + footer, "Working paper SSRN 9417801; not the journal article"],
    ["published DOI printed with SSRN line", "\nDOI 10.1234/synthetic.journal\n" + footer, undefined]
  ])("journal with the same long title cannot silently accept an own working-paper record: %s", async (_name, extra, expectedVersion) => {
    // No independently matching year: the baseline title/first-author check
    // must be met unless the requested DOI itself is printed.
    const identity = { doi: "10.1234/synthetic.journal", title: "A long invented title with the same authors", first_author: "Sample" };
    const front = identity.title + "\nAvery Sample" + extra;
    const fetchRegistry = vi.fn(async () => { throw new Error("unexpected registry request"); });
    vi.stubGlobal("fetch", fetchRegistry);
    try {
      const text = syntheticArticleText(front);
      const rt = runtime(syntheticPdf(text), { identity, type: "application/pdf" });
      for (const input of [{ candidate_urls: [{ url: URL }] }, { candidate_texts: [suppliedText(text)] }]) {
        const accepted = await acquireOpenFullText({ doi: identity.doi, ...input }, CONFIG, rt);
        expect(accepted.data.candidates?.map((candidate) => candidate.state)).toEqual(["FULL_TEXT_READABLE"]);
        expect(accepted.data.document_index?.source.version).toBe(expectedVersion);
        const executor = createOpenFullTextExecutor({ acquire: (value) => acquireOpenFullText(value, CONFIG, rt), unpaywallConfig: CONFIG });
        const output = await executor.acquire({ doi: identity.doi, ...input });
        if (expectedVersion !== undefined) {
          expect(output).toMatchObject({ source: { version: expectedVersion }, access_boundary: expect.stringContaining("Numbers can differ from the published article.") });
        }
      }
      // The printed exact journal DOI has always sufficed even without byline
      // evidence. A genuine negative therefore changes that DOI too.
      const wrong = syntheticArticleText(front.replace("Avery Sample", "Avery Different")
        .replace("DOI " + identity.doi, "DOI 10.1234/synthetic.other"));
      const badRt = runtime(syntheticPdf(wrong), { identity, type: "application/pdf" });
      const refused = await acquireOpenFullText({ doi: identity.doi, candidate_urls: [{ url: URL }],
        candidate_texts: [suppliedText(wrong)] }, CONFIG, badRt);
      expect(refused.data.document_index).toBeUndefined();
      expect(refused.data.candidates?.map((candidate) => candidate.state)).toEqual(["IDENTITY_MISMATCH", "IDENTITY_MISMATCH"]);
      expect(fetchRegistry).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([["2004", "16", "56", "64"], ["2003", "15", "12", "22"]] as const)(
    "old print %s: exact family evidence costs zero requests; otherwise recover by independent print fields", async (printYear, volume, first, last) => {
      const identity = { doi: "10.1234/synthetic.print." + volume, title: "An invented article about orchard measurement", first_author: "Sample", year: "2010" };
      const front = "Synthetic Journal (" + printYear + "), " + volume + ", " + first + " - " + last + "\n" +
        identity.title + "\nA Sample and R Fixture";
      const text = syntheticArticleText(front);
      const count = Number(last) - Number(first) + 1;
      const lines = text.split("\n");
      const pages = Array.from({ length: count }, (_, i) => lines.slice(Math.floor(i * lines.length / count),
        Math.floor((i + 1) * lines.length / count)).join("\n") + "\n" + (Number(first) + i));
      const registry = { DOI: identity.doi, type: "journal-article", title: [identity.title],
        author: [{ family: "Sample", given: "Avery" }], "container-title": ["Synthetic Journal"],
        volume, page: first + "-" + last, "published-print": { "date-parts": [[Number(printYear)]] },
        "published-online": { "date-parts": [[2010]] } };
      const fetchRegistry = vi.fn(async (_request: URL) => Response.json({ status: "ok", "message-type": "work", message: registry }));
      vi.stubGlobal("fetch", fetchRegistry);
      try {
        const known = runtime(syntheticPdf(text, pages), { identity, type: "application/pdf" });
        const accepted = await acquireOpenFullText({ doi: identity.doi, candidate_urls: [{ url: URL }] }, CONFIG, known);
        expect(accepted.data.candidates).toMatchObject([{ state: "FULL_TEXT_READABLE", identity_verification: "title_match" }]);
        expect(fetchRegistry).not.toHaveBeenCalled();
        const noFamily = runtime(syntheticPdf(text, pages), { identity, type: "application/pdf" });
        noFamily.searchEuropePmc = noEuropePmc;
        noFamily.unpaywallRuntime = { resolve: async () => okEnvelope({
          provider: "unpaywall", recordType: "open_access_location_resolution", accessStatus: "metadata_only",
          pagination: { exhausted: true }, returned: 1,
          data: { doi: identity.doi, title: identity.title, year: identity.year, is_oa: false, oa_status: "closed",
            full_text_lead_status: "no_open_location_found", oa_locations: [] }
        }) };
        const result = await acquireOpenFullText({ doi: identity.doi, candidate_urls: [{ url: URL }],
          candidate_texts: [suppliedText(pages.join("\n\f\n"))] }, CONFIG, noFamily);
        expect(result.data.candidates).toMatchObject([
          { state: "FULL_TEXT_READABLE", identity_verification: "title_match", retrieval_provider: "direct" },
          { state: "FULL_TEXT_READABLE", identity_verification: "title_match", retrieval_provider: "client_search_index" },
        ]);
        expect(result.data.document_index?.source.version).toBe("Original print (" + printYear + "); registered online publication (2010)");
        expect(fetchRegistry).toHaveBeenCalledOnce();
        expect(String(fetchRegistry.mock.calls[0]?.[0])).toBe("https://api.crossref.org/works/" + encodeURIComponent(identity.doi));

        for (const [changed, expected] of [
          [{ "container-title": ["Another Journal"] }, "journal does not match"],
          [{ volume: "42" }, "complete page range"],
          [{ page: first + "-" + (Number(last) + 1) }, "complete page range"],
          [{ title: [identity.title + " different"] }, "whole title"],
          [{ author: [{ family: "Other" }] }, "first printed author"],
          [{ "published-print": { "date-parts": [[2010]] } }, "printed year"],
          [{ DOI: "10.1234/synthetic.other" }, "exact requested DOI"],
        ] as const) {
          fetchRegistry.mockClear();
          fetchRegistry.mockImplementationOnce(async () => Response.json({ status: "ok", "message-type": "work", message: { ...registry, ...changed } }));
          const refused = await acquireOpenFullText({ doi: identity.doi, candidate_urls: [{ url: URL }],
            candidate_texts: [suppliedText(pages.join("\n\f\n"))] }, CONFIG, noFamily);
          expect(refused.data.document_index).toBeUndefined();
          expect(refused.data.candidates).toMatchObject([
            { state: "IDENTITY_MISMATCH", limitations: expect.arrayContaining([expect.stringContaining(expected)]) },
            { state: "IDENTITY_MISMATCH", limitations: expect.arrayContaining([expect.stringContaining(expected)]) }
          ]);
          expect(fetchRegistry).toHaveBeenCalledOnce();
        }
        fetchRegistry.mockClear();
        const truncated = await acquireOpenFullText({ doi: identity.doi,
          candidate_texts: [suppliedText(pages.slice(0, -1).join("\n\f\n"))] }, CONFIG, noFamily);
        expect(truncated.data.document_index).toBeUndefined();
        expect(truncated.data.candidates?.[0]?.limitations).toEqual(expect.arrayContaining([expect.stringContaining("complete printed range")]));
        expect(fetchRegistry).toHaveBeenCalledOnce();
      } finally { vi.unstubAllGlobals(); }
    });
});

describe("explicit resolver DOI in PDF front matter", () => {
  const identity = { doi: "10.1234/synthetic.target", title: "A synthetic review of resilient agricultural methods" };
  const opts = { pdf: true };
  it("accepts an own-title resolver DOI and a publisher line wrap at the registrant slash", () => {
    for (const url of ["https://doi.org/10.1234/synthetic.target", "https://doi.org/10.1234/\nsynthetic.target"]) {
      expect(verifyArticleIdentity(identity, identity.title + "\n" + url, undefined, opts)).toBe("doi_exact");
    }
  });
  it("does not admit a cited, lookalike, unrelated, or ambiguous resolver DOI", () => {
    for (const text of [
      identity.title + "\nhttps://doi.org/10.1234/synthetic.target-other",
      identity.title + "\nhttps://example.org/10.1234/synthetic.target",
      "Different title\nhttps://doi.org/10.1234/synthetic.target",
      identity.title + "\nReferences\nhttps://doi.org/10.1234/synthetic.target",
      identity.title + "\nIntroduction\nhttps://doi.org/10.1234/synthetic.target",
      identity.title + "\nhttps://doi.org/10.1234/\n\nsynthetic.target",
      identity.title + "\nhttps://doi.org/10.1234/synthetic.target\nhttps://doi.org/10.1234/other.paper"
    ]) {
      expect(verifyArticleIdentity(identity, text, undefined, opts)).toBeUndefined();
    }
  });
  it("admits the complete verified PDF body without inventing methods or results", async () => {
    const index = await extractAuditablePdf({
      doi: identity.doi, title: identity.title, identity,
      canonicalUrl: "https://publisher.example.test/synthetic.pdf",
      allowVerifiedPdfBody: true,
      bytes: syntheticPdf(identity.title + "\nhttps://doi.org/10.1234/\nsynthetic.target\n" +
        "Abstract\nSynthetic review abstract.\nKeywords: synthetic\nIntroduction\n" +
        syntheticBody("review body") + "\nReferences\nSynthetic bibliography.")
    });
    expect(index?.source.identity_verification).toBe("doi_exact");
    expect(index?.pdf_body_review).toBe(true);
    expect(index?.blocks.some(block => block.section_path.includes("References"))).toBe(true);
  });
});
