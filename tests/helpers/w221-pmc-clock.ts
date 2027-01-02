import { createHash } from "node:crypto";
import { errorEnvelope, okEnvelope } from "@askrigor/contracts";
import { FullTextBudget, indexJatsStudyDocument, toAuditableDocumentIndex, type AcquireOpenFullTextRuntime,
  type EuropePmcFullTextArticle } from "../../packages/sources/src/index.js";
import type { UnpaywallFullTextData } from "../../packages/sources/src/unpaywall-full-text.js";

export const W221_DOI = "10.1234/synthetic.w221";
export const W221_PMCID = "PMC1234567";
export const W221_TITLE = "Invented full text clock experiment";
export const W221_CONFIG = { email: "research@example.test" };
export const W221_CASES = ["europe_body", "ncbi_body", "both_timeout", "europe_500_front", "europe_timeout_front",
  "ncbi_429", "no_pmcid_up_503", "pmc_timeout_up_body", "all_misses", "abstract_europe", "abstract_ncbi", "lookup_timeout",
  "front_up_503", "abstract_body"] as const;
export type W221Case = typeof W221_CASES[number];
export const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
export const stuck = <T>() => new Promise<T>(() => {});
export function w221Input(scenario: W221Case, doi = W221_DOI, pmcid = W221_PMCID, title = W221_TITLE) {
  const hasPmc = !["no_pmcid_up_503", "all_misses", "lookup_timeout"].includes(scenario);
  return { doi, ...(hasPmc ? { pmcid } : {}), public_copy_search: { queries: [doi, `"${title}" ${pmcid}`] } };
}
export function w221Article(route: "europe_pmc" | "ncbi_pmc", doi: string, pmcid: string, title: string,
  front = false, labelled = false): EuropePmcFullTextArticle {
  // Distinct paragraphs across all three sections, deliberately enough for multiple MCP pages.
  const body = ["Methods", "Results", "Discussion"].map(section => `<sec><title>${section}</title>${Array.from({ length: 32 }, (_, n) =>
    `<p>${section} paragraph ${n}. ${"The hypothetical experiment was conducted in a fictional setting with invented observations. ".repeat(18)}</p>`).join("")}</sec>`).join("");
  const article = `<article article-type="${labelled ? "abstract" : "research-article"}"><front><article-meta><article-id pub-id-type="pmcid">${pmcid}</article-id><article-id pub-id-type="doi">${doi}</article-id><title-group><article-title>${title}</article-title></title-group><abstract><p>Invented abstract for a clock test.</p></abstract></article-meta></front>${front ? "" : `<body>${body}</body>`}</article>`;
  const xml = route === "ncbi_pmc" ? `<pmc-articleset>${article}</pmc-articleset>` : article;
  return { doi, pmcid, title, xml, format: "jats_xml", document_completeness: front ? "front_matter_only" : "full_text_with_body",
    content_bytes: Buffer.byteLength(xml), content_sha256: createHash("sha256").update(xml).digest("hex"),
    ...(route === "ncbi_pmc" ? { provider: "ncbi_pmc" as const, version: "author_manuscript" as const } : {}),
    ...(labelled ? { abstract_item: true as const } : {}) };
}
export function w221Runtime(scenario: W221Case, doi = W221_DOI, pmcid = W221_PMCID, title = W221_TITLE,
  budget = new FullTextBudget()): AcquireOpenFullTextRuntime {
  const hasPmc = "pmcid" in w221Input(scenario, doi, pmcid, title);
  const probe = async (route: "europe_pmc" | "ncbi_pmc") => {
    const europe = route === "europe_pmc";
    const recordType = europe ? "europe_pmc_full_text" : "ncbi_pmc_full_text";
    if (["both_timeout", "pmc_timeout_up_body"].includes(scenario) || (scenario === "ncbi_429" && europe)) return stuck<never>();
    if (scenario === "europe_timeout_front" && europe) {
      await delay(5_500); throw new DOMException("Synthetic timeout", "TimeoutError");
    }
    if (scenario === "ncbi_429") await delay(10_000); else await delay(scenario === "abstract_europe" && europe ? 2_000 : 1_000);
    if (scenario === "ncbi_429" || (europe && ["ncbi_body", "europe_500_front", "abstract_ncbi", "front_up_503"].includes(scenario))) {
      return errorEnvelope({ provider: route, recordType, accessStatus: "error", code: "synthetic_failure",
        message: "Invented failure", retryable: true, httpStatus: scenario === "ncbi_429" ? 429 : 500, data: {} as Record<string, never> });
    }
    const labelled = scenario === "abstract_europe" || scenario === "abstract_ncbi" || scenario === "abstract_body";
    const front = (labelled && scenario !== "abstract_body") || ["europe_500_front", "europe_timeout_front", "front_up_503"].includes(scenario);
    return okEnvelope({ provider: route, recordType, accessStatus: front ? "partial" : "complete", returned: 1,
      pagination: { exhausted: true }, data: w221Article(route, doi, pmcid, title, front, labelled) });
  };
  return { budget,
    searchEuropePmc: async () => {
      if (scenario === "lookup_timeout") return stuck<never>();
      await delay(1_000);
      return okEnvelope({ provider: "europe_pmc", recordType: "europe_pmc_search_result", accessStatus: "complete",
        returned: 1, pagination: { exhausted: true }, data: [{ id: "40000001", source: "MED", doi, title, ...(hasPmc ? { pmcid } : {}) }] });
    },
    fetchEuropePmcFullText: () => probe("europe_pmc"), fetchNcbiPmcFullText: () => probe("ncbi_pmc"),
    acquireUnpaywallFullText: async () => {
      await delay(2_000);
      const base: UnpaywallFullTextData = { requested_doi: doi, outcome: "possibly_useful_lead", discovery_status: "closed",
        attempted_locations: [], identity: { doi, title } };
      if (scenario === "no_pmcid_up_503" || scenario === "front_up_503") return errorEnvelope({ provider: "unpaywall",
        recordType: "unpaywall_full_text_acquisition", accessStatus: "error", code: "synthetic_up_failure", message: "Invented failure",
        httpStatus: 503, retryable: true, data: { ...base, discovery_failure: { http_status: 503 } } });
      if (scenario === "pmc_timeout_up_body") {
        const index = toAuditableDocumentIndex(indexJatsStudyDocument(w221Article("europe_pmc", doi, pmcid, title)));
        return okEnvelope<UnpaywallFullTextData>({ provider: "unpaywall", recordType: "unpaywall_full_text_acquisition", accessStatus: "complete",
          returned: 1, pagination: { exhausted: true }, data: { ...base, outcome: "full_text_indexed", document_index: { ...index,
            source: { ...index.source, provider: "unpaywall_open_location", canonical_url: "https://example.test/public-copy.pdf", format: "pdf_text", identity_verification: "doi_exact" } } } });
      }
      return okEnvelope<UnpaywallFullTextData>({ provider: "unpaywall", recordType: "unpaywall_full_text_acquisition", accessStatus: "not_found",
        returned: 0, pagination: { exhausted: true }, data: base });
    }
  };
}
