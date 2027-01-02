import { joinedInventory } from "./helpers/w142-result-inventory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { FUNDING_DECLARATION_GUIDANCE, FUNDING_INPUT_GUIDANCE } from "../apps/research-mcp/src/study-funding.js";
import { InMemoryResearchContributorAccessStore, RESEARCH_USE_NOTICE_VERSION, ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { VISUAL_INPUT } from "../apps/research-mcp/src/actions/visual-audit.js";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { STUDY_METHOD_AUDIT_DOMAINS, type StudyMethodAuditSubmission } from "../apps/research-mcp/src/actions/study-method-audit.js";
import { acquireStudyVisual } from "../packages/sources/src/study-visuals.js";
const images = vi.hoisted(() => vi.fn());
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { okEnvelope } from "@askrigor/contracts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { AuditableDocumentIndex, OpenFullTextAcquisitionData } from "@askrigor/sources";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyResearchReceipt } from "../apps/research-mcp/src/research-receipts.js";
import { BRACKET_FORM, readingResultNote, SOURCE_RESULT_WHEN } from "../apps/research-mcp/src/source-reading.js";
import { acquireOpenFullText } from "../packages/sources/src/open-full-text.js";
import { acquireCandidateFullText } from "../packages/sources/src/candidate-full-text.js";
import { syntheticArticleText } from "./helpers/synthetic-full-text.js";
import { finalizeResearch, communitySkipCaveat } from "../apps/research-mcp/src/research-finalization-gate.js";
import { checkedDraftPanelPayload } from "../apps/research-mcp/src/checked-draft-panel-answer.js";
import { withSourceReading } from "./helpers/source-reading.js";

const acquire = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async (importOriginal) => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(), acquireOpenFullText: acquire, acquireStudyVisual: images
}));
const { invokeOpenFullTextMcp } = await import("../apps/research-mcp/src/register-tools.js");
const { createAskRigorServer } = await import("../apps/research-mcp/src/server.js");
const SECRET = "full-text-reading-test-secret-0123456789ab";
const DOI = "10.1234/reading";
const EUROPE_PMC_FIXTURE = new URL("fixtures/europe-pmc/full-text.xml", import.meta.url);
const PUBLISHER_NOTES_BOUNDARY = "Some publisher notes were left out of the index. They may contain disclosures.";
const LONG_FUNDING_TEXT = "Fictional grant details. ".repeat(500);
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
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
  acquire.mockReset(); server = createAskRigorServer();
  client = new Client({ name: "reading-receipt-test", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair(); await server.connect(b); await client.connect(a);
});
afterEach(async () => { await client?.close(); await server?.close(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
async function call(name: string, input: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: input });
  expect(result.isError).not.toBe(true);
  return result.structuredContent as { research_receipt?: string; coverage_receipt: {
    exhausted: boolean; document_handle: string; source_content_sha256: string;
  } };
}
async function readEuropePmcArticle(xml: string) {
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => url.hostname === "eutils.ncbi.nlm.nih.gov"
    ? new Response(null, { status: 404 }) : new Response(xml)));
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
function checkReceipt(page: Awaited<ReturnType<typeof call>>, index: AuditableDocumentIndex) {
  expect(page.coverage_receipt.exhausted).toBe(true);
  const verified = verifyResearchReceipt(page.research_receipt!, { secret: SECRET });
  expect(verified).toMatchObject({ ok: true, kind: "full_text_read", claims: {
    id: DOI, doi: DOI, pmid: "9876543", pmcid: "PMC9876543", content: index.source.content_sha256.slice(0, 16),
    url: index.source.canonical_url
  } });
  if (!verified.ok) throw new Error("Receipt not verified");
  expect(Object.keys(verified.claims).sort()).toEqual(["content", "doi", "handle", "id", "pmcid", "pmid", "t", "url"]);
  expect(JSON.stringify(verified)).not.toContain(index.blocks[0]!.text);
  expect(verifyResearchReceipt(page.research_receipt!, { secret: `${SECRET}other` })).toEqual({ ok: false, reason: "signature_invalid" });
}
describe("Europe PMC coverage through the MCP endpoint", () => {
  it.each([
    ["an untyped author footnote", "</article-meta>", "<author-notes><fn><p>Omitted note text.</p></fn></author-notes>"],
    ["a publisher-defined author footnote", "</article-meta>", "<author-notes><fn fn-type=\"other\"><p>Omitted note text.</p></fn></author-notes>"],
    ["a publisher note group", "</front>", "<notes><p>Omitted note text.</p></notes>"],
    ["a publisher footnote group", "</front>", "<fn-group><fn><p>Omitted note text.</p></fn></fn-group>"]
  ])("reports %s when it is omitted and still returns the readable body", async (_name, closingTag, note) => {
    const original = await readFile(EUROPE_PMC_FIXTURE, "utf8");
    const baseline = await readEuropePmcArticle(original);
    const result = await readEuropePmcArticle(original.replace(closingTag, note + closingTag));

    expect(result.structuredContent).toMatchObject({
      status: "full_text_available",
      blocks: baseline.structuredContent?.blocks,
      coverage_receipt: { exhausted: true },
      access_boundary: PUBLISHER_NOTES_BOUNDARY
    });
    expect(result.content).toContainEqual(expect.objectContaining({
      type: "text", text: expect.stringContaining(PUBLISHER_NOTES_BOUNDARY)
    }));
    expect(JSON.stringify(result)).not.toContain("Omitted note text.");
  });

  it("keeps correspondence out without reporting it as an omitted publisher note", async () => {
    const xml = (await readFile(EUROPE_PMC_FIXTURE, "utf8")).replace("</article-meta>", `
      <author-notes>
        <corresp>Contact address in author notes.</corresp>
        <fn fn-type="corresp"><p>Contact details in a footnote.</p></fn>
      </author-notes>
    </article-meta>`).replace("</front>", `
      <fn-group><title>Correspondence</title><fn fn-type="corresp"><p>Contact details in a group.</p></fn></fn-group>
    </front>`);
    const result = await readEuropePmcArticle(xml);

    expect(result.structuredContent).toMatchObject({ status: "full_text_available" });
    expect(result.structuredContent).not.toHaveProperty("access_boundary");
    expect(JSON.stringify(result)).not.toContain("Contact ");
  });

  it.each([
    ["author notes", "</article-meta>", "author-notes"],
    ["a front-matter footnote group", "</front>", "fn-group"]
  ])("skips classified contribution and address footnotes in %s without a warning", async (_name, closingTag, group) => {
    const xml = (await readFile(EUROPE_PMC_FIXTURE, "utf8")).replace(closingTag, `
      <${group}>
        <fn fn-type="equal"><p>These authors contributed equally.</p></fn>
        <fn fn-type="present-address"><p>New address for the first author.</p></fn>
      </${group}>
    ${closingTag}`);
    const result = await readEuropePmcArticle(xml);

    expect(result.structuredContent).toMatchObject({ status: "full_text_available" });
    expect(result.structuredContent).not.toHaveProperty("access_boundary");
    expect(JSON.stringify(result)).not.toMatch(/contributed equally|New address/u);
  });

  it.each([
    ["front-matter funding", "</article-meta>",
      `<funding-group><funding-statement>${LONG_FUNDING_TEXT}</funding-statement></funding-group>`],
    ["a financial-disclosure footnote", "</article>",
      `<back><fn-group><fn fn-type="financial-disclosure"><p>${LONG_FUNDING_TEXT}</p></fn></fn-group></back>`],
    ["declared funding notes", "</article>",
      `<back><notes notes-type="funding-information"><p>${LONG_FUNDING_TEXT}</p></notes></back>`],
    ["acknowledgments", "</article>", `<back><ack><p>${LONG_FUNDING_TEXT}</p></ack></back>`]
  ])("keeps an abstract with %s labelled abstract only", async (_name, closingTag, funding) => {
    const xml = (await readFile(EUROPE_PMC_FIXTURE, "utf8"))
      .replace(/<body>[\s\S]*?<\/body>/u, "")
      .replace(closingTag, funding + closingTag);
    const result = await readEuropePmcArticle(xml);

    expect(result.structuredContent).toMatchObject({
      status: "possibly_useful_lead",
      discovery_attempts: [{ route: "europe_pmc", result: "abstract_only", identifier: "PMC1234567" },
        { route: "ncbi_pmc", result: "not_found", identifier: "PMC1234567", http_status: 404, retryable: false }],
      unseen_content_used_as_evidence: false
    });
    expect(result.structuredContent).not.toHaveProperty("blocks");
  });

  it.each([true, false])("keeps readable supplemental results as partial text (abstract present: %s)", async (hasAbstract) => {
    const fixture = await readFile(EUROPE_PMC_FIXTURE, "utf8");
    const front = hasAbstract ? fixture : fixture.replace(/<abstract>[\s\S]*?<\/abstract>/u, "");
    const xml = front
      .replace(/<body>[\s\S]*?<\/body>/u, "")
      .replace("</article>", `
        <back>
          <ack><p>${LONG_FUNDING_TEXT}</p></ack>
          <app-group><app><sec><title>Results</title><p>Fictional supplemental results.</p></sec></app></app-group>
        </back>
      </article>`);
    const result = await readEuropePmcArticle(xml);

    expect(result.structuredContent).toMatchObject({
      status: "possibly_useful_lead",
      discovery_attempts: [{ route: "europe_pmc", result: "partial_text", identifier: "PMC1234567" },
        { route: "ncbi_pmc", result: "not_found", identifier: "PMC1234567", http_status: 404, retryable: false }],
      unseen_content_used_as_evidence: false
    });
  });
});

describe("W74 full-text refusals and the next call", () => {
  it("names the invalid identifier and recovers with a real acquisition", async () => {
    const first = await invokeOpenFullTextMcp("acquire_open_full_text", { doi: "not-a-doi" });
    console.log("W74 action_input_invalid bytes", Buffer.byteLength(JSON.stringify(first)));
    const text = (first.content as Array<{ text: string }>)[0]!.text;
    expect(first.isError).toBe(true);
    expect(text).toContain("action_input_invalid");
    expect(text).toContain("doi, pmcid or pmid");
    expect(text).toContain("acquire_open_full_text");
    const next = await readEuropePmcArticle(await readFile(EUROPE_PMC_FIXTURE, "utf8"));
    expect(next.isError).not.toBe(true);
  });
  it("names an invalid document_handle and reacquires instead of retrying it", async () => {
    const first = await client.callTool({ name: "continue_open_full_text", arguments: { document_handle: "aft1_" + "x".repeat(32) } });
    console.log("W74 invalid handle bytes", Buffer.byteLength(JSON.stringify(first)));
    const text = (first.content as Array<{ text: string }>)[0]!.text;
    expect(first.isError).toBe(true);
    expect(text).toContain("open_full_text_handle_invalid_or_expired");
    expect(text).toContain("document_handle");
    expect(text).toContain("acquire_open_full_text");
    const next = await readEuropePmcArticle(await readFile(EUROPE_PMC_FIXTURE, "utf8"));
    expect(next.isError).not.toBe(true);
  });
});

describe("full_text_read receipts through the MCP endpoint", () => {
  it.each([{ pmcid: "PMC9876543" }, { pmid: "9876543" }])("signs the existing paper identifiers without a DOI (%j)", async (input) => {
    const index = documentIndex("Synthetic methods, results and conclusions for identifier receipt checks.");
    delete index.source.doi;
    index.source.primary_identifier = input.pmcid ?? input.pmid!;
    const result = acquisition(index);
    delete result.data.requested_doi;
    Object.assign(result.data, "pmcid" in input ? { requested_pmcid: input.pmcid } : { requested_pmid: input.pmid });
    acquire.mockResolvedValueOnce(result);
    const page = await call("acquire_open_full_text", input);
    const verified = verifyResearchReceipt(page.research_receipt!, { secret: SECRET });
    expect(verified).toMatchObject({ ok: true, kind: "full_text_read", claims: {
      id: index.source.primary_identifier, pmid: "9876543", pmcid: "PMC9876543",
      content: index.source.content_sha256.slice(0, 16)
    } });
    if (!verified.ok) throw new Error("Receipt not verified");
    expect(verified.claims).not.toHaveProperty("doi");
  });

  it("returns a missing-identifier refusal as ordinary content without a receipt", async () => {
    const actual = await vi.importActual<typeof import("@askrigor/sources")>("@askrigor/sources");
    acquire.mockImplementationOnce((input) => actual.acquireOpenFullText(input, undefined));
    const result = await call("acquire_open_full_text", {});
    expect(result).toMatchObject({ status: "possibly_useful_lead",
      access_boundary: "Give at least one paper identifier: doi, pmcid or pmid." });
    expect(result.research_receipt).toBeUndefined();
    expect(result).not.toHaveProperty("full_text_guidance");
  });

  // 5 Nov 2026: the result that finishes the reading names its words for the answer and source_reading, before the
  // first final check; a page before the end names nothing.
  it("names the reading's words once the full text is read to its end", async () => {
    // W55 point 4 (owner answer 493): the bracket's words, then the bracket's form.
    const sentence = "With this study's full text read to its end, say \"full text read, not audited\" beside it in the " +
      "answer, in the answer's language. First check: later_inputs.source_reading {source, reading, quote}: " +
      `key_sources id, full_text_read, exact answer_draft words; required for cited key studies. ${BRACKET_FORM} ` +
      "Give later_inputs.key_sources rows with id, status (validated/lead_only), read_depth, answer_marker and " +
      "funding (interested_party/lesser_tie/no_stake_found/funder_stake_unclear/paper_doesnt_say/not_checked; not_checked if unchecked). Top-level key_sources has no funding. See first menu for read_depth." +
      FUNDING_INPUT_GUIDANCE.slice(FUNDING_DECLARATION_GUIDANCE.length);
    acquire.mockResolvedValueOnce(acquisition(documentIndex("Synthetic methods, results and conclusions, read at once.")));
    const whole = await client.callTool({ name: "acquire_open_full_text", arguments: { doi: DOI } });
    expect((whole.content as Array<{ text: string }>)[0]!.text).toContain(sentence);
    expect(whole).toHaveProperty("structuredContent.full_text_guidance", sentence);
    const index = documentIndex("Synthetic method-rich source paragraph. ".repeat(4_000));
    acquire.mockResolvedValueOnce(acquisition(index));
    const first = await call("acquire_open_full_text", { doi: DOI });
    expect(first.coverage_receipt.exhausted).toBe(false);
    expect(first).toHaveProperty("full_text_guidance", readingResultNote(SOURCE_RESULT_WHEN.partial, "partial_text"));
    const handle = first.coverage_receipt.document_handle;
    let last = "";
    for (let page = 0; page < 100; page += 1) {
      const response = await client.callTool({ name: "continue_open_full_text", arguments: { document_handle: handle } });
      last = (response.content as Array<{ text: string }>)[0]!.text;
      if ((response.structuredContent as { coverage_receipt: { exhausted: boolean } }).coverage_receipt.exhausted) {
        expect(response).toHaveProperty("structuredContent.full_text_guidance", sentence);
        break;
      }
      expect(response).toHaveProperty("structuredContent.full_text_guidance", readingResultNote(SOURCE_RESULT_WHEN.partial, "partial_text"));
      expect(last).not.toContain(sentence);
    }
    expect(last).toContain(sentence);
  });

  it("issues a text-free receipt when acquisition exhausts the first page", async () => {
    const index = documentIndex("Synthetic methods, results and conclusions for reading receipt checks.");
    acquire.mockResolvedValueOnce(acquisition(index));
    checkReceipt(await call("acquire_open_full_text", { doi: DOI }), index);
  });
  it("issues nothing before the last contiguous page, then signs the exact document hash", async () => {
    const index = documentIndex("Synthetic method-rich source paragraph. ".repeat(4_000));
    acquire.mockResolvedValueOnce(acquisition(index));
    let page = await call("acquire_open_full_text", { doi: DOI });
    expect(page.coverage_receipt.exhausted).toBe(false);
    const handle = page.coverage_receipt.document_handle;
    let pages = 1;
    while (!page.coverage_receipt.exhausted) {
      expect(page.research_receipt).toBeUndefined();
      page = await call("continue_open_full_text", { document_handle: handle });
      expect(page.coverage_receipt.document_handle).toBe(handle);
      expect(page.coverage_receipt.source_content_sha256).toBe(index.source.content_sha256);
      pages += 1;
    }
    expect(pages).toBeGreaterThan(2); checkReceipt(page, index);
  });
});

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

// W369: the same advisory for any admitted web text, not a measurement of missing rows.
const WEB_TEXT_NOTE = "This text comes from a web page. Table rows or figures shown only as links, images or pop-ups may be missing. Before using a table’s numbers, check its relevant rows and headings in the text or other table evidence you actually read. Finish the text pages first. If needed rows remain unread, try a new public PDF URL of the same paper with acquire_open_full_text (candidate_urls); if still unread, say which data you could not read.";
const WEB_TEXT_PREFIX = "This text comes from a web page.";
function checkWebTextNote(result: CallToolResult, expected: boolean) {
  expect(result.isError).not.toBe(true);
  const guide = String(result.structuredContent?.full_text_guidance ?? "");
  const summary = result.content[0];
  expect(summary?.type).toBe("text");
  const text = summary?.type === "text" ? summary.text : "";
  for (const half of [guide, text]) {
    expect(half.split(WEB_TEXT_PREFIX)).toHaveLength(expected ? 2 : 1);
    if (expected) expect(half).toContain(WEB_TEXT_NOTE);
  }
  expect(String(result.structuredContent?.access_boundary ?? "")).not.toContain(WEB_TEXT_PREFIX);
}

it.each([
  [true, false], [true, true], [false, false], [false, true]
])("gives identical web guidance when table cells are present=%s (ChatGPT=%s)", async (complete, chatGpt) => {
  const title = "Synthetic web reading receipt study";
  const url = "https://publisher.example.test/web-reading";
  const table = complete ? '<table><caption>Table A</caption><tr><td>Invented row</td><td>12.3456</td></tr></table>'
    : '<div class="table-wrap"><p>Table A</p><a href="/table">Open the table</a></div>';
  const article = syntheticArticleText(title + "\nDOI " + DOI);
  const longDiscussion = Array.from({length: 600}, (_, n) =>
    '<p>Invented discussion paragraph ' + n + ': the two simulated groups were described for the article fixture.</p>').join("");
  const html = '<article><p>' + article.replaceAll("\n", "</p><p>") + '</p>' + longDiscussion + table + '</article>';
  const bytes = new TextEncoder().encode(html);
  const admitted = await acquireCandidateFullText({url}, {doi:DOI,title}, {fetchDocument:async () =>
    ({finalUrl:url, bytes, contentType:"text/html", contentLength:bytes.length, redirects:[]})});
  expect(admitted.candidate.state).toBe("FULL_TEXT_READABLE");
  const index = admitted.index!;
  expect(index.source.format).toBe("html_text");
  expect(index.blocks.some(block => block.text.includes("12.3456"))).toBe(complete);
  const envelope = acquisition(index);
  acquire.mockResolvedValueOnce({...envelope,data:{...envelope.data,discovery_attempts:[{route:"candidate",result:"indexed",identifier:"candidate_1"}]}});
  const invoke = (name: string, input: Record<string, unknown>) => client.callTool({name, arguments:input,
    ...(chatGpt ? {_meta:{"openai/locale":"en-US"}} : {})});
  const coverage = (result: CallToolResult) => result.structuredContent?.coverage_receipt as {
    document_handle:string; exhausted:boolean
  };
  let page = await invoke("acquire_open_full_text", {doi:DOI,candidate_urls:[{url}]});
  checkWebTextNote(page,true);
  expect(coverage(page).exhausted).toBe(false);
  const handle = coverage(page).document_handle;
  let pages = 1;
  while (!coverage(page).exhausted && pages < 100) {
    expect(page.structuredContent?.research_receipt).toBeUndefined();
    page = await invoke("continue_open_full_text", {document_handle:handle});
    checkWebTextNote(page,true);
    pages++;
  }
  expect(coverage(page).exhausted).toBe(true);
  expect(pages).toBeGreaterThan(2);
  const read = verifyResearchReceipt(page.structuredContent?.research_receipt as string,{secret:SECRET});
  expect(read).toMatchObject({ok:true,kind:"full_text_read"});
  const audited = await invoke("validate_study_method_audit", {document_handle:handle,audit:studyAudit(index)});
  checkWebTextNote(audited,true);
  const signed = audited.structuredContent?.research_receipt as string;
  const verified = verifyResearchReceipt(signed,{secret:SECRET});
  expect(verified).toMatchObject({ok:true,kind:"study_audit"});
  for (const receipt of [read,verified]) {
    if (!receipt.ok) throw new Error("Receipt not verified");
    for (const key of ["htab","hfig","hlim","hpdf"]) expect(receipt.claims).not.toHaveProperty(key);
  }
  expect(acquire).toHaveBeenCalledTimes(1);

  // Exercise finalization and its actual checked-panel projection with the actual HTML audit receipt.
  if (complete && !chatGpt) {
    const reason = "Synthetic fixture isolates extraction guidance.";
    const options = {secret:SECRET,checkedDraftPanelAnswer:true};
    const result = finalizeResearch(withSourceReading({
      receipts:[signed],research_target:"Invented study's design",research_depth:"deep",
      treatment_choice:"not_compared",community_evidence:"not_relevant",not_relevant_basis:"no_real_world_outcome",
      not_relevant_reason:reason,question_about:"other",
      commercial_review_applicability:{status:"not_applicable",reason},intervention_identity:{status:"not_applicable",reason},
      full_text_search:{status:"not_needed",reason},lab_preparation:{status:"not_applicable",reason},
      key_sources:[{id:DOI,status:"validated",funding:"no_stake_found",read_depth:"full_text_audited",answer_marker:"Invented study"}],
      absence_claims:[],scale_results:[],binary_results:[],user_observations:[],proposed_tests:[],safety_claims:[],
      safety_question:false,key_terms:[],mechanism_claims:[],recommendations:[],
      answer_draft:"The [Invented study](https://doi.org/" + DOI + ") compared two programmes.\n\n" + communitySkipCaveat(reason)
    }, {check:options}), options);
    const panel = checkedDraftPanelPayload(result,SECRET);
    expect(panel?.state).toBe("checked");
    expect(JSON.stringify({limits:result.limits,notes:result.notes,answer:result.checked_answer,panel})).not.toMatch(
      /This text comes from a web page|Table bodies unavailable|did not include the data from/u);
  }
});

it("does not give the web caution for PDF or PMC XML", async () => {
  const index = documentIndex("Synthetic method-rich paragraph. ".repeat(4_000));
  acquire.mockResolvedValueOnce(acquisition(index));
  let page = await client.callTool({name:"acquire_open_full_text",arguments:{doi:DOI}});
  const coverage = (result: CallToolResult) => result.structuredContent?.coverage_receipt as {
    document_handle:string; exhausted:boolean
  };
  checkWebTextNote(page,false);
  const handle = coverage(page).document_handle;
  for(let n=0; !coverage(page).exhausted && n<100; n++) {
    page = await client.callTool({name:"continue_open_full_text",arguments:{document_handle:handle}});
    checkWebTextNote(page,false);
  }
  expect(coverage(page).exhausted).toBe(true);
  checkWebTextNote(await client.callTool({name:"validate_study_method_audit",arguments:{document_handle:handle,audit:studyAudit(index)}}),false);
  const pmc = await readEuropePmcArticle(await readFile(EUROPE_PMC_FIXTURE,"utf8"));
  expect(pmc.structuredContent?.source).toMatchObject({format:"jats_xml"});
  checkWebTextNote(pmc,false);
});

it("does not turn on visual audits for an unidentified caller even with the dev setting", async () => {
  vi.stubEnv("ASKRIGOR_MATERIAL_VISUAL_EVIDENCE","dev");
  const index = documentIndex("Methods and results. Figure 1. Group means.");
  acquire.mockResolvedValueOnce(acquisition(index));
  const acquired = await call("acquire_open_full_text",{doi:DOI});
  expect(acquired).not.toHaveProperty("full_text_guidance",expect.stringContaining(VISUAL_INPUT));
  const done = await call("validate_study_method_audit",{document_handle:acquired.coverage_receipt.document_handle,audit:studyAudit(index)});
  expect(verifyResearchReceipt(done.research_receipt!,{secret:SECRET})).toMatchObject({ok:true,kind:"study_audit"});
});

async function connectVisual() {
  await client.close(); await server.close();
  const subject = "auth0|visual-fixture";
  const service = new ResearchContributorAccessService({store:new InMemoryResearchContributorAccessStore(),identitySecret:Buffer.alloc(32,9)});
  await service.acceptFreeContributor(subject,{noticeVersion:RESEARCH_USE_NOTICE_VERSION,eligibleDeidentifiedResearchContributionRequired:true,prohibitedPrivateAndRawContentExcluded:true,proposalReviewAndNoAuthorityAcknowledged:true,paidPrivateAlternativeAcknowledged:true});
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS",service.accountKeyForSubject(subject));
  vi.stubEnv("ASKRIGOR_MATERIAL_VISUAL_EVIDENCE","dev");
  server=createAskRigorServer("standard",{researchContributorAccessService:service});
  client=new Client({name:"visual-fixture",version:"1"});
  const [a,b]=InMemoryTransport.createLinkedPair();
  const send=a.send.bind(a);
  a.send=(message,options)=>send(message,{...options,authInfo:{token:"synthetic-token",clientId:"synthetic-client",scopes:["research:use"],expiresAt:Math.floor(Date.now()/1000)+600,extra:{subject}}});
  await server.connect(b); await client.connect(a);
}

it("delivers graph pixels over MCP and signs visual depth only after the reader returns findings", async () => {
  await connectVisual();
  const index = documentIndex("Methods and results. Figure 1. Group means.");
  const html = '<figure><figcaption>Figure 1. Means</figcaption><img src="/trial.png"></figure>';
  index.source.format = "html_text";
  index.source.content_sha256 = hash(html);
  const chart = createCanvas(400,300);
  const ctx = chart.getContext("2d");
  ctx.fillStyle = "blue";
  ctx.fillRect(70,100,80,160);
  ctx.fillStyle = "red";
  ctx.fillRect(245,180,80,80);
  images.mockImplementationOnce((source,id) => acquireStudyVisual(source,id,[],async finalUrl => {
    const bytes = finalUrl.endsWith(".png") ? chart.toBuffer("image/png") : Buffer.from(html);
    return {bytes,finalUrl,contentLength:bytes.length,redirects:[]};
  }));
  acquire.mockResolvedValueOnce(acquisition(index));
  const acquiredResult = await joinedInventory("W150 B1 picture inventory", () =>
    client.callTool({name:"acquire_open_full_text",arguments:{doi:DOI}}) as Promise<CallToolResult>,
    raw => [raw.structuredContent?.full_text_guidance as string]);
  const acquired = acquiredResult.structuredContent as {coverage_receipt:{document_handle:string},full_text_guidance:string};
  expect(acquired).toHaveProperty("full_text_guidance",expect.stringContaining(VISUAL_INPUT));
  const {coverage_receipt:{document_handle}} = acquired;
  const audit = studyAudit(index);
  const unknown = await client.callTool({name:"validate_study_method_audit",
    arguments:{document_handle,audit,later_inputs:{synthetic_future_input:1}}});
  expect(unknown.isError).toBe(true);
  expect(unknown.structuredContent?.problems).toContain(
    'later_inputs.synthetic_future_input: Unknown later input "synthetic_future_input" for validate_study_method_audit. Its later inputs: visual_audit, audit, findings_save.');
  const panel = {id:"whole",claim:"The bars have equal heights."};
  const figure = {id:"1",extracted_numbers:false,panels:[panel]};
  const submit = (f:unknown)=>client.callTool({name:"validate_study_method_audit",
    arguments:{document_handle,audit,later_inputs:{visual_audit:{figures:[f]}}}});
  const first = await joinedInventory("W150 B1 picture handoff", () => submit(figure) as Promise<CallToolResult>);
  expect(first.isError).not.toBe(true);
  expect(first.structuredContent).toMatchObject({status:"visual_inspection_required",coverage_receipt:{audit_validated:false,synthesis_use:"visual_inspection_required"}});
  expect(first.structuredContent?.audit_receipt).toBeUndefined();
  expect(first.structuredContent?.research_receipt).toBeUndefined();
  // An app that drops the image still receives the direction and no audit receipt.
  const textOnly = first.content.filter(b=>b.type==="text");
  expect(JSON.stringify(textOnly)).toContain("not inspected");
  expect(JSON.stringify(first.structuredContent?.ai_guidance)).toContain("not inspected");
  console.log("W92 ON pending",JSON.stringify(textOnly));
  const blocks = first.content as Array<{type:string;text?:string;data?:string}>;
  const receipt = blocks.find(b=>b.type==="text")!.text!.split("receipt=")[1]!.split(/\s/u)[0]!;
  const image = await loadImage(Buffer.from(blocks.find(b=>b.type==="image")!.data!,"base64"));
  ctx.clearRect(0,0,400,300);
  ctx.drawImage(image,0,0);
  const left = ctx.getImageData(110,130,1,1).data;
  const right = ctx.getImageData(285,130,1,1).data;
  expect(left[0]).toBeLessThan(30);
  expect(right[0]).toBeGreaterThan(230);
  expect((await submit({...figure,receipt})).isError).toBe(true);
  const observation = {axes_units:"Axes are unlabeled",scale:"No ticks shown",legend:"Blue left, red right",
    denominator:"Group sizes missing",uncertainty:"No intervals",missing:"Missingness unknown",
    display:{kind:"aggregate_only"},finding:"Left bar taller than right",comparison:"discrepant",
    synthesis:"Do not claim equality."};
  const done = await joinedInventory("W150 B1 completed picture directions", () =>
    submit({...figure,receipt,panels:[{...panel,observation}]}) as Promise<CallToolResult>,
    raw => [raw.structuredContent?.full_text_guidance as string]);
  expect(done.isError).not.toBe(true);
  console.log("W92 ON complete",JSON.stringify(done.content.filter(b=>b.type==="text")));
  expect(verifyResearchReceipt(String(done.structuredContent?.research_receipt),{secret:SECRET}))
    .toMatchObject({ok:true,kind:"study_audit",claims:{vis:"discrepant,aggregates only",doi:DOI}});
});

// W179: the SDK must accept the runtime-only advisory on an ordinary reading page; text bytes never move.
// Delay the record until the first page has returned, then finish the recorded notice lookup out of band.
it("delivers a late publication notice once on the same document's next page", async () => {
  const { resetAtlasSourceCheckCacheForTests, processCache } = await import("../apps/research-mcp/src/findings/source-checks.js");
  resetAtlasSourceCheckCacheForTests();
  const index = documentIndex("Synthetic method-rich source paragraph. ".repeat(4_000));
  const allPages = async (first: Awaited<ReturnType<typeof client.callTool>>) => {
    const pages=[first];
    let page=first;
    while (!(page.structuredContent?.coverage_receipt as {exhausted:boolean}).exhausted) {
      page = await client.callTool({name:"continue_open_full_text",arguments:{
        document_handle:(page.structuredContent?.coverage_receipt as {document_handle:string}).document_handle}});
      expect(page.isError).not.toBe(true);
      pages.push(page);
    }
    return pages;
  };
  acquire.mockResolvedValueOnce(acquisition(index));
  const baseline=await allPages(await client.callTool({name:"acquire_open_full_text",arguments:{doi:DOI}}));
  const noticeDoi="10.1234/notice-late";
  const paper={DOI,title:[index.source.title],"updated-by":[{DOI:noticeDoi,type:"retraction",updated:{"date-parts":[[2026,12,1]]}}]};
  const notice={DOI:noticeDoi,title:["Retraction: "+index.source.title],"update-to":[{DOI,type:"retraction",updated:{"date-parts":[[2026,12,1]]}}]};
  let release: (()=>void)|undefined;
  const calls:string[]=[];
  vi.stubEnv("CROSSREF_MAILTO","notice-fixture@example.test");
  vi.stubGlobal("fetch",vi.fn(async(input:URL)=>{
    const url=new URL(input);expect(url.hostname).toBe("api.crossref.org");
    if(url.searchParams.has("filter")){
      calls.push("notice");
      return new Response(JSON.stringify({status:"ok","message-type":"work-list",message:{items:[notice]}}));
    }
    calls.push("paper");
    return new Promise<Response>(resolve=>{release=()=>resolve(new Response(JSON.stringify({status:"ok","message-type":"work",message:paper})));});
  }));
  acquire.mockResolvedValueOnce(acquisition(index));
  const first=await client.callTool({name:"acquire_open_full_text",arguments:{doi:DOI}});
  expect(first.isError).not.toBe(true);
  expect(JSON.stringify(first)).not.toContain(noticeDoi);
  await vi.waitFor(()=>expect(release).toBeDefined());
  release!();
  await vi.waitFor(()=>expect(processCache.getPublication(noticeDoi,Date.now())).toBeDefined());
  const pages=await allPages(first);
  expect(pages.map(p=>p.structuredContent?.blocks)).toEqual(baseline.map(p=>p.structuredContent?.blocks));
  const shown=pages.filter(p=>String(p.structuredContent?.full_text_guidance).includes(noticeDoi));
  expect(shown).toHaveLength(1);
  expect(JSON.stringify(shown[0]?.content)).toContain(noticeDoi);
  expect(shown[0]?.structuredContent?.full_text_guidance).toContain("Publication notice on record");
  expect(calls).toEqual(["paper","notice"]);
  expect(pages.at(-1)?.structuredContent).toHaveProperty("research_receipt");
  const textBytes=(p:Awaited<ReturnType<typeof client.callTool>>)=>
    (p.content as Array<{type:string,text?:string}>).reduce((n,b)=>n+(b.type==="text"?Buffer.byteLength(b.text??"","utf8"):0),0);
  const structuredBytes=(p:Awaited<ReturnType<typeof client.callTool>>)=>Buffer.byteLength(JSON.stringify(p.structuredContent));
  console.log("W179 actual SDK multiple page retraction unsaid: 0 of 1",
    "largest actual text bytes before/after",Math.max(...baseline.map(textBytes)),Math.max(...pages.map(textBytes)),
    "structured",Math.max(...baseline.map(structuredBytes)),Math.max(...pages.map(structuredBytes)));
  resetAtlasSourceCheckCacheForTests();
});

it("W192 carries a PubMed mark to the SDK reading page once without a second record call or changing source blocks",async()=>{
  const {pubmedNoticeIndex}=await import("@askrigor/sources");
  const index=documentIndex("Synthetic public reading paragraph. ".repeat(60));
  vi.stubEnv("CROSSREF_MAILTO","");
  vi.stubEnv("NCBI_EMAIL","");
  pubmedNoticeIndex.clear();
  acquire.mockResolvedValueOnce(acquisition(index));
  const baseline=await client.callTool({name:"acquire_open_full_text",arguments:{doi:DOI}});
  expect(baseline.isError).not.toBe(true);
  const notice="10.1234/reading-notice";
  vi.stubEnv("NCBI_EMAIL","notice-fixture@example.test");
  const fetch=vi.fn(async()=>{throw new Error("The record is already in memory");});
  vi.stubGlobal("fetch",fetch);
  pubmedNoticeIndex.remember({pmid:"9876543",doi:DOI,publicationTypes:["Journal Article"],
    links:[{refType:"RetractedandRepublishedFrom",doi:notice}]});
  try {
    acquire.mockResolvedValueOnce(acquisition(index));
    const page=await client.callTool({name:"acquire_open_full_text",arguments:{doi:DOI}});
    expect(page.isError).not.toBe(true);
    expect(page.structuredContent?.blocks).toEqual(baseline.structuredContent?.blocks);
    expect(page.structuredContent?.full_text_guidance).toContain(notice);
    expect(JSON.stringify(page.content)).toContain("free copies can still be the old text");
    expect(fetch).not.toHaveBeenCalled();
  } finally {pubmedNoticeIndex.clear();}
});
