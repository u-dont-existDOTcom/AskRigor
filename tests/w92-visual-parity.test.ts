import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { okEnvelope } from "@askrigor/contracts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { AuditableDocumentIndex, OpenFullTextAcquisitionData } from "@askrigor/sources";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { acquireOpenFullText } from "../packages/sources/src/open-full-text.js";

const acquire = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async (importOriginal) => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(), acquireOpenFullText: acquire
}));
import { writeFileSync } from "node:fs";
import { STUDY_METHOD_AUDIT_DOMAINS, type StudyMethodAuditSubmission } from "../apps/research-mcp/src/actions/study-method-audit.js";
vi.mock("../apps/research-mcp/src/actions/open-full-text-handle-store.js", async (original) => {
  const actual = await original<typeof import("../apps/research-mcp/src/actions/open-full-text-handle-store.js")>();
  let sequence = 0;
  return { ...actual, createOpenFullTextHandleStore: (options = {}) => actual.createOpenFullTextHandleStore({
    ...options, now: () => 1798243200000, random: size => Buffer.alloc(size, ++sequence)
  }) };
});
const { createAskRigorServer } = await import("../apps/research-mcp/src/server.js");
const SECRET = "full-text-reading-test-secret-0123456789ab";
const DOI = "10.1234/reading";
const EUROPE_PMC_FIXTURE = new URL("fixtures/europe-pmc/full-text.xml", import.meta.url);
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
function documentIndex(text: string): AuditableDocumentIndex {
  return {
    source: { provider: "unpaywall_open_location", primary_identifier: DOI, doi: DOI,
      pmid: "9876543", pmcid: "PMC9876543", canonical_url: "https://repository.example.org/reading.pdf",
      title: "Synthetic reading receipt study", version: "acceptedVersion", format: "pdf_text",
      content_sha256: hash(`pdf:${text}`), document_completeness: "full_text_with_body", identity_verification: "doi_exact" },
    section_paths: [["Page 1"]], blocks: [{ block_id: `pdf_000001_${hash(text).slice(0, 12)}`,
      kind: "page_text", section_path: ["Page 1"], page_number: 1, text, text_sha256: hash(text) }]
  };
}
function acquisition(index: AuditableDocumentIndex) {
  return okEnvelope({ provider: "open_full_text", recordType: "open_full_text_acquisition", primaryIdentifier: DOI,
    sourceIdentity: { canonical_url: index.source.canonical_url }, pagination: { exhausted: true }, returned: 1,
    accessStatus: "complete", limitations: ["Method audit required."], data: {
      requested_doi: DOI, outcome: "full_text_indexed", discovery_attempts: [{ route: "unpaywall", result: "indexed", identifier: DOI }],
      document_index: index
    } satisfies OpenFullTextAcquisitionData });
}
let client: Client;
let server: ReturnType<typeof createAskRigorServer>;
beforeEach(async () => {
  vi.useFakeTimers({toFake:["Date"]}); vi.setSystemTime(new Date(1798243200000));
  vi.stubEnv("ASKRIGOR_MATERIAL_VISUAL_EVIDENCE", "");
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  acquire.mockReset(); server = createAskRigorServer();
  client = new Client({ name: "reading-receipt-test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair(); await server.connect(b); await client.connect(a);
});
afterEach(async () => { await client?.close(); await server?.close(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); });
async function readEuropePmcArticle(xml: string) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(xml)));
  acquire.mockImplementationOnce((input) => acquireOpenFullText(input, undefined, {
    searchEuropePmc: async () => okEnvelope({
      provider: "europe_pmc", recordType: "europe_pmc_search_result",
      pagination: { exhausted: true }, returned: 0, accessStatus: "complete", data: []
    })
  }));
  const response = await client.callTool({ name: "acquire_open_full_text", arguments: { pmcid: "PMC1234567" } });
  expect(response.isError).not.toBe(true);
  return response;
}
function studyAudit(index: AuditableDocumentIndex): StudyMethodAuditSubmission {
  const blockId = index.blocks[0]!.block_id;
  return {
    source_primary_identifier: DOI,
    source_content_sha256: index.source.content_sha256,
    design_label: "parallel group comparison",
    design_capability_statement: "The design label does not establish reliability; implementation and analysis remain separately audited.",
    population_and_stage: "The exact enrolled population and baseline stage described in the full text.",
    intervention_program: {
      name: "specified intervention program",
      components: ["component described in the source"],
      dose_or_intensity: "described in the source",
      frequency: "described in the source",
      duration: "described in the source",
      supervision: "described in the source",
      adherence: "measured as described in the source",
      co_interventions: [],
      care_stage: "nonsurgical",
    },
    comparator_program: {
      name: "specified comparator program",
      components: ["comparator described in the source"],
      dose_or_intensity: "described in the source",
      frequency: "described in the source",
      duration: "described in the source",
      supervision: "described in the source",
      adherence: "measured as described in the source",
      co_interventions: [],
      care_stage: "nonsurgical",
    },
    outcome_and_horizon: "The exact outcome and horizon described in the source.",
    domain_findings: STUDY_METHOD_AUDIT_DOMAINS.map((domain) => ({
      domain,
      status: "limitation_identified" as const,
      plain_language_finding: `The ${domain.replaceAll("_", " ")} domain was inspected and retains a bounded limitation.`,
      evidence_block_ids: [blockId],
      unresolved_fields: [],
    })),
    claim_capabilities: [
      {
        claim: "The exact compared programs can be described for the recorded outcome horizon.",
        capability: "can_support",
        reason: "The source-linked method block defines that bounded contrast.",
        evidence_block_ids: [blockId],
      },
      {
        claim: "The study proves every treatment in the umbrella category works.",
        capability: "cannot_support",
        reason: "Only the exact source programs and population were audited.",
        evidence_block_ids: [],
      },
    ],
  };
}

// This test is copied unchanged to the pinned line by hosted verification.
it("W92 captures complete off-switch tool returns, without normalizing returned fields", async () => {
  const xml = await readFile(EUROPE_PMC_FIXTURE,"utf8");
  const jats = await readEuropePmcArticle(xml);
  const index = documentIndex("Synthetic methods, results and conclusions. Figure 1. Group means.");
  acquire.mockResolvedValueOnce(acquisition(index));
  const first = await client.callTool({name:"acquire_open_full_text",arguments:{doi:DOI}});
  expect(first.isError).not.toBe(true);
  const coverage = first.structuredContent?.coverage_receipt as {document_handle:string};
  const audited = await client.callTool({name:"validate_study_method_audit",arguments:{
    document_handle:coverage.document_handle,audit:studyAudit(index)
  }});
  expect(audited.isError).not.toBe(true);
  expect(audited.structuredContent?.status).toBe("source_linked_study_audit_validated");
  const refused = await client.callTool({name:"validate_study_method_audit",arguments:{
    document_handle:coverage.document_handle,audit:{...studyAudit(index),source_content_sha256:"0".repeat(64)}
  }});
  const result = JSON.stringify([jats,first,audited,refused],null,2)+"\n";
  if (process.env.W92_PARITY_OUTPUT) writeFileSync(process.env.W92_PARITY_OUTPUT,result);
  console.log("W92 OFF audit",JSON.stringify(audited.content));
});
