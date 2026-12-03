import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { okEnvelope } from "@askrigor/contracts";
import { describe, expect, it, vi } from "vitest";

import {
  acquireOpenFullText,
  indexJatsStudyDocument,
  type AuditableDocumentIndex,
  type EuropePmcFullTextArticle,
  type UnpaywallFullTextData
} from "../packages/sources/src/index.js";
import { createOpenFullTextExecutor } from "../apps/research-mcp/src/actions/open-full-text-route.js";

import { syntheticArticleText } from "./helpers/synthetic-full-text.js";

const DOI = "10.1234/recorded.example";

describe("automatic open-full-text routing", () => {
  it("uses an exact Europe PMC full text before Unpaywall", async () => {
    const article = await fixtureArticle();
    const acquireUnpaywallFullText = vi.fn();
    const result = await acquireOpenFullText(
      { doi: DOI },
      { email: "research@example.org" },
      {
        searchEuropePmc: async () => okEnvelope({
          provider: "europe_pmc",
          recordType: "europe_pmc_search_result",
          query: { query: `DOI:"${DOI}"` },
          pagination: { exhausted: true },
          returned: 1,
          accessStatus: "complete",
          data: [{
            source: "MED",
            id: "40123456",
            pmid: "40123456",
            pmcid: "PMC1234567",
            doi: DOI,
            has_full_text: true,
            is_open_access: true
          }]
        }),
        fetchEuropePmcFullText: async () => okEnvelope({
          provider: "europe_pmc",
          recordType: "europe_pmc_full_text",
          primaryIdentifier: "PMC1234567",
          sourceIdentity: { canonical_url: "https://europepmc.org/articles/PMC1234567" },
          pagination: { exhausted: true },
          returned: 1,
          accessStatus: "complete",
          limitations: ["Retrieval only."],
          data: article
        }),
        acquireUnpaywallFullText
      }
    );

    expect(acquireUnpaywallFullText).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      access_status: "complete",
      data: {
        outcome: "full_text_indexed",
        discovery_attempts: [{
          route: "europe_pmc",
          result: "indexed",
          identifier: "PMC1234567"
        }],
        document_index: {
          source: {
            provider: "europe_pmc",
            primary_identifier: "PMC1234567",
            identity_verification: "pmcid_exact"
          }
        }
      }
    });
    expect(result.data.access_boundary).toBeUndefined();
  });

  it.each([
    { omitted: "an oversized appendix table",
      markup: `<table-wrap><table><tbody><tr><td>${"Large table cell. ".repeat(12_000)}</td></tr></tbody></table></table-wrap>` },
    { omitted: "an oversized appendix heading",
      markup: `<sec><title>${"Supplementary participant outcomes. ".repeat(20)}</title>
        <p>This paragraph belongs only to the section with the oversized heading.</p></sec>` },
    { omitted: "appendix sections nested beyond the indexing limit",
      markup: "<sec><title>Further analysis</title>".repeat(20) +
        "<p>This paragraph belongs only to the deepest section.</p>" + "</sec>".repeat(20) },
  ])("keeps readable Europe PMC content and reports omitted publisher notes and $omitted", async ({ markup }) => {
    const article = await fixtureArticle();
    const establishedBlocks = indexJatsStudyDocument(article).blocks;
    const xml = article.xml.replace("</article-meta>", `
      <author-notes><fn><p>A fictional publisher note.</p></fn></author-notes>
    </article-meta>`).replace("</article>", `
      <back><app-group><app><sec><title>Appendix</title>
        ${markup}
        <p>A short appendix note remains readable.</p>
      </sec></app></app-group></back>
    </article>`);
    const result = await acquireOpenFullText({ pmcid: article.pmcid }, undefined, {
      searchEuropePmc: async () => okEnvelope({
        provider: "europe_pmc", recordType: "europe_pmc_search_result",
        pagination: { exhausted: true }, returned: 0, accessStatus: "complete", data: []
      }),
      fetchEuropePmcFullText: async () => okEnvelope({
        provider: "europe_pmc", recordType: "europe_pmc_full_text",
        pagination: { exhausted: true }, returned: 1, accessStatus: "complete",
        data: { ...article, xml, content_bytes: Buffer.byteLength(xml),
          content_sha256: createHash("sha256").update(xml, "utf8").digest("hex") }
      })
    });

    expect(result).toMatchObject({
      access_status: "complete",
      data: {
        outcome: "full_text_indexed",
        discovery_attempts: [{ route: "europe_pmc", result: "indexed", identifier: article.pmcid }]
      }
    });
    const blocks = result.data.document_index?.blocks;
    expect(blocks?.slice(0, establishedBlocks.length)).toEqual(establishedBlocks);
    expect(blocks?.slice(establishedBlocks.length)).toEqual([expect.objectContaining({
      section_path: ["Back matter", "Appendix"], text: "A short appendix note remains readable."
    })]);

    const reader = createOpenFullTextExecutor({ acquire: async () => result });
    const page = await reader.acquire({ pmcid: article.pmcid });
    expect(page).toMatchObject({
      status: "full_text_available",
      coverage_receipt: { exhausted: true },
      access_boundary: expect.stringMatching(/outside the article body .* exceeded the indexing limit/u)
    });
    expect(page.access_boundary).toContain("Some publisher notes were left out of the index.");
    expect(result.limitations).toContain(page.access_boundary);
  });

  it("retains a verified short JATS body and names image-only figures and unavailable table bodies separately", async () => {
    using unexpectedFetch = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("Unexpected network request in the short JATS fixture");
    });
    const article = await fixtureArticle();
    const xml = article.xml.replace(/<body>[\s\S]*?<\/body>/u, `<body><sec><title>Results</title>
      <p>The synthetic record describes an invented comparison.</p>
      <fig id="fig-short"><caption><p>The figure caption is available.</p></caption><graphic href="figure.png"/></fig>
      <table-wrap id="tab-extract"><table><tbody><tr><td>The extracted table data remain visible.</td></tr></tbody></table></table-wrap>
      <table-wrap id="tab-image"><caption><p>The table caption is available.</p></caption><graphic href="table.png"/></table-wrap>
      </sec></body>`);
    const result = await acquireOpenFullText({ pmcid: article.pmcid }, undefined, {
      searchEuropePmc: async () => okEnvelope({
        provider: "europe_pmc", recordType: "europe_pmc_search_result",
        pagination: { exhausted: true }, returned: 0, accessStatus: "complete", data: []
      }),
      fetchEuropePmcFullText: async () => okEnvelope({
        provider: "europe_pmc", recordType: "europe_pmc_full_text",
        pagination: { exhausted: true }, returned: 1, accessStatus: "complete",
        data: { ...article, xml, content_bytes: Buffer.byteLength(xml),
          content_sha256: createHash("sha256").update(xml).digest("hex") },
      }),
    });

    expect(result).toMatchObject({ access_status: "complete", data: { outcome: "full_text_indexed" } });
    const reader = createOpenFullTextExecutor({ acquire: async () => result });
    const page = await reader.acquire({ pmcid: article.pmcid });
    expect(page).toMatchObject({ coverage_receipt: { exhausted: true } });
    expect(page.access_boundary).toContain("Figure images outside the extracted text: fig-short.");
    expect(page.access_boundary).toContain("Table bodies unavailable in the extracted text: tab-image.");
    expect(page.access_boundary).not.toContain("tab-extract");
    expect(unexpectedFetch).not.toHaveBeenCalled();
  });

  it("falls through to an Unpaywall-discovered PDF when Europe PMC has no match", async () => {
    const index = pdfIndex();
    const result = await acquireOpenFullText(
      { doi: DOI },
      { email: "research@example.org" },
      {
        searchEuropePmc: async () => okEnvelope({
          provider: "europe_pmc",
          recordType: "europe_pmc_search_result",
          query: { query: `DOI:"${DOI}"` },
          pagination: { exhausted: true },
          returned: 0,
          accessStatus: "complete",
          data: []
        }),
        acquireUnpaywallFullText: async () => unpaywallAcquisition(index)
      }
    );

    expect(result).toMatchObject({
      access_status: "complete",
      data: {
        outcome: "full_text_indexed",
        discovery_attempts: [
          { route: "europe_pmc", result: "not_found" },
          { route: "unpaywall", result: "indexed", identifier: DOI }
        ],
        document_index: {
          source: { provider: "unpaywall_open_location", version: "acceptedVersion" }
        }
      }
    });
  });

  it("preserves a study as a lead when no auditable copy can be acquired", async () => {
    const result = await acquireOpenFullText(
      { doi: DOI },
      undefined,
      {
        searchEuropePmc: async () => okEnvelope({
          provider: "europe_pmc",
          recordType: "europe_pmc_search_result",
          query: { query: `DOI:"${DOI}"` },
          pagination: { exhausted: true },
          returned: 0,
          accessStatus: "complete",
          data: []
        })
      }
    );

    expect(result).toMatchObject({
      access_status: "error",
      data: {
        outcome: "possibly_useful_lead",
        acquisition_state: "PRIMARY_OA_ROUTES_EXHAUSTED",
        discovery_attempts: [{ route: "europe_pmc", result: "not_found" }, { route: "unpaywall", result: "error", identifier: DOI }]
      }
    });
    expect(result.limitations.join(" ")).toContain("unseen contents");
  });
});

async function fixtureArticle(): Promise<EuropePmcFullTextArticle> {
  const xml = await readFile(
    new URL("fixtures/europe-pmc/full-text.xml", import.meta.url),
    "utf8"
  );
  return {
    pmcid: "PMC1234567",
    pmid: "40123456",
    doi: DOI,
    title: "Recorded full-text study",
    format: "jats_xml",
    document_completeness: "full_text_with_body",
    content_sha256: createHash("sha256").update(xml, "utf8").digest("hex"),
    content_bytes: Buffer.byteLength(xml, "utf8"),
    xml
  };
}

function pdfIndex(): AuditableDocumentIndex {
  const text = syntheticArticleText(`Recorded full-text study DOI ${DOI}`);
  const textHash = createHash("sha256").update(text, "utf8").digest("hex");
  return {
    source: {
      provider: "unpaywall_open_location",
      primary_identifier: DOI,
      canonical_url: "https://repository.example.org/open.pdf",
      doi: DOI,
      title: "Recorded full-text study",
      version: "acceptedVersion",
      format: "pdf_text",
      content_sha256: createHash("sha256").update("pdf", "utf8").digest("hex"),
      document_completeness: "full_text_with_body",
      identity_verification: "doi_exact"
    },
    section_paths: [["Page 1"]],
    blocks: [{
      block_id: `pdf_000001_${textHash.slice(0, 12)}`,
      kind: "page_text",
      section_path: ["Page 1"],
      page_number: 1,
      text,
      text_sha256: textHash
    }]
  };
}

function unpaywallAcquisition(index: AuditableDocumentIndex) {
  return okEnvelope({
    provider: "unpaywall",
    recordType: "open_full_text_acquisition",
    primaryIdentifier: DOI,
    sourceIdentity: { canonical_url: index.source.canonical_url },
    pagination: { exhausted: true },
    returned: 1,
    accessStatus: "complete",
    limitations: ["Method audit required."],
    data: {
      requested_doi: DOI,
      outcome: "full_text_indexed",
      discovery_status: "metadata_only",
      attempted_locations: [{
        url: index.source.canonical_url,
        version: "acceptedVersion",
        result: "indexed"
      }],
      document_index: index
    } satisfies UnpaywallFullTextData
  });
}
