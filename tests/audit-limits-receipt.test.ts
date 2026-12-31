import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";

import { okEnvelope } from "@askrigor/contracts";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, sha256, type AnalysisReuseCandidate } from "@askrigor/evidence-repository";
import { getProtocolManifest } from "@askrigor/protocol";
import type { AuditableDocumentIndex, OpenFullTextAcquisitionData } from "@askrigor/sources";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { inventedAudit, inventedIndex } from "./helpers/audit-limits-fixtures.js";

// W49 point 3: a study audit's receipt signs the areas its audit marked, by the real signing code, through the
// connector: the fresh audit and the repository's reuse of one both come through openFullTextResearchReceipt. Review
// audits and full readings are unchanged. Invented studies only.

const acquire = vi.hoisted(() => vi.fn());
// The repository reuse route reads a read-only repository; this fake one holds the invented reusable audit.
const repository = vi.hoisted(() => {
  process.env.ASKRIGOR_LIVING_EVIDENCE_REUSE_ENABLED = "true";
  process.env.ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL = "postgres://invented@127.0.0.1:9/none";
  return { candidates: [] as unknown[] };
});
vi.mock("@askrigor/sources", async (importOriginal) => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(), acquireOpenFullText: acquire,
}));
vi.mock("@askrigor/evidence-repository", async (importOriginal) => {
  const original = await importOriginal<typeof import("@askrigor/evidence-repository")>();
  class InventedRepository {
    async findAnalysisReuseCandidates() { return repository.candidates; }
  }
  return { ...original, PostgresEvidenceRepository: InventedRepository };
});

const { STUDY_METHOD_AUDIT_DOMAINS, REVIEW_METHOD_AUDIT_DOMAINS, createValidatedStudyAuditContribution,
  validateStudyMethodAudit } = await import("../apps/research-mcp/src/index.js");
const { registerTools } = await import("../apps/research-mcp/src/register-tools.js");
const { issueResearchReceipt, verifyResearchReceipt } = await import("../apps/research-mcp/src/research-receipts.js");
const { PROGRAM_NOT_DESCRIBED, auditLimitsResultNote } = await import("../apps/research-mcp/src/audit-limits.js");
const { receiptReadingNote } = await import("../apps/research-mcp/src/source-reading.js");
const { STUDY_MAP_AT_AUDIT, STUDY_MAP_AT_AUDIT_GEMINI } = await import("../apps/research-mcp/src/study-map.js");

const SECRET = "audit-limits-receipt-test-secret-0123456789";

afterEach(() => { acquire.mockReset(); repository.candidates = []; });
beforeEach(() => { vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET); });
afterEach(() => { vi.unstubAllEnvs(); });
afterAll(() => {
  delete process.env.ASKRIGOR_LIVING_EVIDENCE_REUSE_ENABLED;
  delete process.env.ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL;
});

function tools(surface: "/mcp/claude" | "/mcp/gemini" = "/mcp/claude",
  service?: ResearchContributorAccessService, subject?: string, chatGpt = false) {
  const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<CallToolResult>>();
  registerTools({
    registerTool: (name: string, config: { outputSchema?: { parse: (value: unknown) => unknown } }, execute: (input: unknown, extra?: unknown) => Promise<CallToolResult>) => {
      handlers.set(name, async (input, extra) => {
        const result = await execute(input, extra);
        // Match the server's strict runtime check.
        // Runtime-only result field: the published output schemas accept later fields, so the tool list need not change.
        if (result.structuredContent?.costly_choice_guidance !== undefined) {
          expect(config.outputSchema?.parse(result.structuredContent)).toHaveProperty("costly_choice_guidance", result.structuredContent.costly_choice_guidance);
        }
        if (result.structuredContent?.full_text_guidance !== undefined) {
          expect(config.outputSchema?.parse(result.structuredContent)).toHaveProperty("full_text_guidance", result.structuredContent.full_text_guidance);
        }
        return result;
      });
    },
  } as unknown as McpServer, { findingsLibrary: false, mcpSurface: surface,
    ...(service === undefined ? {} : { researchContributorAccessService: service }) });
  return (name: string, input: Record<string, unknown>) => handlers.get(name)!(input, {
    ...(chatGpt ? { requestInfo: { headers: { "user-agent": "openai-mcp/invented" } } } : {}),
    ...(subject === undefined ? {} : { authInfo: { token: "invented", clientId: "invented", scopes: ["research:use"],
      expiresAt: Math.floor(Date.now() / 1000) + 60, extra: { subject } } })
  });
}

function acquisition(index: AuditableDocumentIndex) {
  return okEnvelope({ provider: "open_full_text", recordType: "open_full_text_acquisition",
    primaryIdentifier: index.source.doi ?? index.source.primary_identifier,
    sourceIdentity: { canonical_url: index.source.canonical_url }, pagination: { exhausted: true }, returned: 1,
    accessStatus: "complete", limitations: ["Method audit required."], data: {
      requested_doi: index.source.doi, outcome: "full_text_indexed",
      discovery_attempts: [{ route: "europe_pmc", result: "indexed", identifier: index.source.doi }],
      document_index: index,
    } satisfies OpenFullTextAcquisitionData });
}

/** A small seeded generator (mulberry32): fixed content for a test, with no phrase repeated. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Whether any run of this many characters occurs twice in the text. */
function repeatedRun(text: string, length: number): boolean {
  const seen = new Set<string>();
  for (let at = 0; at + length <= text.length; at += 1) {
    const run = text.slice(at, at + length);
    if (seen.has(run)) return true;
    seen.add(run);
  }
  return false;
}

const handleOf = (result: CallToolResult) =>
  (result.structuredContent as { coverage_receipt: { document_handle: string } }).coverage_receipt.document_handle;
const receiptOf = (result: CallToolResult) => {
  const token = (result.structuredContent as { research_receipt?: string }).research_receipt;
  expect(token).toBeTypeOf("string");
  const verified = verifyResearchReceipt(token!, { secret: SECRET });
  if (!verified.ok) throw new Error("receipt did not verify");
  return { token: token!, verified };
};

it("invites an optional decision map only on the development switch and supported client", async () => {
  const index = inventedIndex({ text: "An invented study with a choice of analysis." });
  acquire.mockResolvedValue(acquisition(index));
  const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("invented-decision-map-identity-secret") });
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("auth0|dev"));
  for (const [mode, subject, surface, invited] of [
    ["off", "auth0|dev", "/mcp/claude", false],
    ["dev", "auth0|dev", "/mcp/claude", true],
    ["dev", "auth0|person", "/mcp/claude", false],
    ["on", "auth0|dev", "/mcp/claude", false],
    ["dev", "auth0|dev", "/mcp/gemini", false],
  ] as const) {
    vi.stubEnv("ASKRIGOR_DECISION_MAP", mode);
    const call = tools(surface, service, subject);
    const acquired = await call("acquire_open_full_text", { doi: index.source.doi });
    const validated = await call("validate_study_method_audit", { document_handle: handleOf(acquired),
      audit: inventedAudit(index, {}), later_inputs: { findings_save: "off" } });
    expect(validated.isError).not.toBe(true);
    expect(JSON.stringify(validated).includes("decision_map_hint")).toBe(invited);
    expect(JSON.stringify(validated).includes("later_inputs.audit:")).toBe(invited);
  }
});

describe("a study audit's receipt signs what the audit marked (W49 point 3)", () => {
  it("signs lim, unc and pnd on a fresh audit, and nothing new on the full reading", async () => {
    const index = inventedIndex();
    acquire.mockResolvedValue(acquisition(index));
    const call = tools();
    const acquired = await call("acquire_open_full_text", { doi: index.source.doi });
    const reading = receiptOf(acquired).verified;
    expect(reading.kind).toBe("full_text_read");
    for (const claim of ["lim", "unc", "pnd"]) expect(reading.claims).not.toHaveProperty(claim);

    const validated = await call("validate_study_method_audit", { document_handle: handleOf(acquired),
      audit: inventedAudit(index, {
        marked: { allocation_blinding_and_deviations: "unclear",
          comparator_program_and_competence: "limitation_identified" },
        interventionName: "treatment", intervention: [PROGRAM_NOT_DESCRIBED],
      }) });
    expect(validated.isError).not.toBe(true);
    const { verified } = receiptOf(validated);
    // The claims as they were, with the new ones added.
    expect(verified).toMatchObject({ kind: "study_audit" });
    expect(verified.claims).toEqual({
      id: index.source.primary_identifier, doi: index.source.doi, pmcid: index.source.pmcid,
      handle: handleOf(acquired), status: "complete_with_unresolved_fields", fig: "none_reported",
      url: index.source.canonical_url, t: expect.any(String),
      lim: ["cmp"], unc: ["alb"], pnd: ["int"],
    });
  });

  it("signs empty lim and unc, and no pnd, for an audit that marked nothing", async () => {
    const index = inventedIndex({ text: "An invented study whose areas were all adequate." });
    acquire.mockResolvedValue(acquisition(index));
    const call = tools();
    const acquired = await call("acquire_open_full_text", { doi: index.source.doi });
    const validated = await call("validate_study_method_audit", { document_handle: handleOf(acquired),
      audit: inventedAudit(index, { marked: { harms_capture_and_follow_up: "not_applicable" } }) });
    const { token, verified } = receiptOf(validated);
    expect(verified.claims.lim).toEqual([]);
    expect(verified.claims.unc).toEqual([]);
    expect(verified.claims).not.toHaveProperty("pnd");
    // An empty list is "+" in the token.
    expect(token).toContain(",lim=+,");
    expect(token).toContain(",unc=+,");
  });

  it("signs them on the repository's reuse of an audit too", async () => {
    const index = inventedIndex({ pmcid: "PMC7000149", doi: "10.5555/invented.reuse.2026",
      text: "An invented study whose audit the repository holds." });
    const submission = inventedAudit(index, { marked: {
      results_uncertainty_and_analysis_flexibility: "limitation_identified",
      registration_protocol_and_analysis_plan: "unclear",
    } });
    const protocols = await Promise.all([getProtocolManifest("universal"), getProtocolManifest("hrp")]);
    const contribution = createValidatedStudyAuditContribution({
      index, auditReceipt: validateStudyMethodAudit(index, submission), protocolManifests: protocols,
      startedAt: "2026-12-01T10:00:00.000Z", completedAt: "2026-12-01T10:01:00.000Z",
      freshness: { checkedAt: "2026-12-01T10:00:00.000Z", nextDueAt: "2099-12-31T10:00:00.000Z",
        receiptSha256: sha256("invented current-source checks") },
    });
    const candidate: AnalysisReuseCandidate = {
      analysisId: contribution.analysis.analysisId, analysisVersionId: contribution.analysis.versionId,
      analysisKind: contribution.analysis.analysisKind, captureStatus: contribution.analysis.captureStatus,
      relationship: contribution.analysis.relationship, authoredAt: contribution.analysis.authoredAt,
      analysisUsable: true, sourceFamilyId: contribution.source!.familyId,
      sourceVersionId: contribution.source!.versionId, sourceContentSha256: contribution.source!.sourceContentSha256,
      sourceAccessStatus: contribution.source!.accessStatus,
      sourceIdentifiers: contribution.source!.identifiers.map(({ scheme, value }) => ({ scheme, value })),
      protocolManifestSha256s: protocols.map(({ sha256: digest }) => digest), freshnessState: "current",
      freshnessCheckedAt: "2026-12-01T10:00:00.000Z", completedImpactJobs: 1, pendingImpactJobs: 0,
      payload: contribution,
    };
    repository.candidates = [candidate];
    acquire.mockResolvedValue(acquisition(index));
    const call = tools();
    const acquired = await call("acquire_open_full_text", { doi: index.source.doi });
    expect(acquired.structuredContent).toMatchObject({
      repository_study_audit: { status: "reusable", repository_analysis_version_id: candidate.analysisVersionId },
    });
    const reused = await call("validate_study_method_audit", { document_handle: handleOf(acquired),
      repository_analysis_version_id: candidate.analysisVersionId });
    expect(reused.isError).not.toBe(true);
    expect(reused.structuredContent).toMatchObject({ status: "source_linked_study_audit_validated",
      repository_reuse_receipt: { repository_analysis_version_id: candidate.analysisVersionId } });
    const { verified } = receiptOf(reused);
    expect(verified).toMatchObject({ kind: "study_audit",
      claims: { id: index.source.primary_identifier, lim: ["res"], unc: ["reg"] } });
    expect(verified.claims).not.toHaveProperty("pnd");
  });

  it.each([false,true])("leaves the review receipt unchanged and repeats the caution only for web text (%s)", async web => {
    const index = inventedIndex({ pmcid: "PMC7000249", doi: "10.5555/invented.review.2026",
      text: "An invented review read to the end." });
    if (web) index.source = {...index.source,format:"html_text",provider:"direct_candidate",canonical_url:"https://publisher.example.test/review"};
    acquire.mockResolvedValue(acquisition(index));
    const call = tools();
    const acquired = await call("acquire_open_full_text", { doi: index.source.doi });
    const blockId = index.blocks[0]!.block_id;
    const review = await call("validate_review_method_audit", { document_handle: handleOf(acquired), audit: {
      source_primary_identifier: index.source.primary_identifier, source_content_sha256: index.source.content_sha256,
      review_type: "systematic_review", search_end_date: "2026-01-01", included_source_families: ["invented studies"],
      program_fingerprints: [{ label: "invented", components: ["invented"], dose_or_intensity: "invented",
        frequency: "invented", duration: "invented", supervision: "invented", co_interventions: [],
        population_or_stage: "invented", outcome_and_horizon: "invented" }],
      domain_findings: REVIEW_METHOD_AUDIT_DOMAINS.map((domain) => ({ domain, status: "limitation_identified",
        plain_language_finding: "An invented limitation.", evidence_block_ids: [blockId], unresolved_fields: [] })),
      claim_capabilities: [
        { claim: "An invented narrow claim", capability: "can_support", reason: "Invented block", evidence_block_ids: [blockId] },
        { claim: "An invented broad claim", capability: "cannot_support", reason: "Invented limit", evidence_block_ids: [] }],
    } });
    expect(review.isError).not.toBe(true);
    const { verified, token } = receiptOf(review);
    expect(verified.kind).toBe("review_audit");
    const guidance = receiptReadingNote(token, SECRET);
    expect(guidance).not.toBe("");
    if (web) {
      const note = "This text comes from a web page.";
      expect(review.structuredContent?.full_text_guidance).toEqual(expect.stringContaining(note));
      expect((review.content as Array<{text:string}>)[0]!.text).toContain(note);
      for (const claim of ["htab","hfig","hlim","hpdf"]) expect(verified.claims).not.toHaveProperty(claim);
    } else expect(review).toHaveProperty("structuredContent.full_text_guidance", `${guidance} ${STUDY_MAP_AT_AUDIT}`);
    expect((review.content as Array<{ text: string }>)[0]!.text).toContain(guidance);
    for (const claim of ["lim", "unc", "pnd"]) expect(verified.claims).not.toHaveProperty(claim);
  });

  it.each([
    { doiLength: 100, script: "English" }, { doiLength: 300, script: "Japanese" },
  ])("fits a $doiLength-character DOI and $script figure text within the signed receipt", async ({ doiLength }) => {
    // The same DOI as id and doi, a PMID and a PMCID, a copy the AI found on its own search (so its host and no
    // address), every area marked with both programs undescribed, 20 printed values and 3 impossible ones of 40
    // characters each. The DOI, the values and the Japanese figure texts come from a seeded generator, so nothing in
    // them repeats a phrase, which would compress far better than real text (the review of #672, 12 Dec 2026). Only the
    // 300-character DOI with Japanese text is too long for the readable receipt, so only it is compressed.
    const next = seeded(doiLength);
    const draw = (alphabet: string, length: number) =>
      Array.from({ length }, () => alphabet[Math.floor(next() * alphabet.length)]!).join("");
    const DOI_END = "abcdefghijklmnopqrstuvwxyz0123456789";
    const prefix = "10.5555/";
    const doi = prefix + DOI_END.charAt(Math.floor(next() * DOI_END.length)) +
      draw(`${DOI_END}.-`, doiLength - prefix.length - 2) + DOI_END.charAt(Math.floor(next() * DOI_END.length));
    expect(doi).toHaveLength(doiLength);
    const values = [...new Set(Array.from({ length: 40 }, () =>
      `${100 + Math.floor(next() * 900)}.${draw("0123456789", 1)}${draw("123456789", 1)}`))].slice(0, 20);
    expect(values).toHaveLength(20);
    // Hiragana and CJK ideographs, drawn one by one.
    const japanese = () => Array.from({ length: 35 }, () => String.fromCharCode(next() < 0.5
      ? 0x3041 + Math.floor(next() * 0x53) : 0x4e00 + Math.floor(next() * 0x5000))).join("");
    const impossible = doiLength === 300 ? ["141", "172", "125"].map((n) => n + japanese() + " g") :
      ["142.5 mmol/L in the invented treated arm", "171.25 percent of one group at its visit",
      "1250.75 g/kg among control pupils by May"];
    for (const value of impossible) expect(value).toHaveLength(40);
    expect(repeatedRun(doi.slice(prefix.length), 10)).toBe(false);
    expect(repeatedRun(impossible.join(""), 10)).toBe(false);
    const text = `Invented results: ${values.join(", ")}; ${impossible.join("; ")}.`;
    const textHash = createHash("sha256").update(text, "utf8").digest("hex");
    const index: AuditableDocumentIndex = {
      source: { provider: "client_supplied", primary_identifier: doi, doi, pmid: "39000049", pmcid: "PMC11000049",
        canonical_url: "https://eprints.repository-of-invented-papers.example/files/copy.pdf",
        title: "An invented study", format: "plain_text", content_sha256: textHash,
        document_completeness: "full_text_with_body", identity_verification: "doi_exact" },
      section_paths: [["Results"]],
      blocks: [{ block_id: `direct_000001_${textHash.slice(0, 12)}`, kind: "paragraph", section_path: ["Results"],
        text, text_sha256: textHash }],
    } as AuditableDocumentIndex;
    acquire.mockResolvedValue(acquisition(index));
    const call = tools();
    const acquired = await call("acquire_open_full_text", { doi });
    const blockId = index.blocks[0]!.block_id;
    const audit = {
      ...inventedAudit(index, {
        marked: Object.fromEntries(STUDY_METHOD_AUDIT_DOMAINS.map((area, n) =>
          [area, n % 2 === 0 ? "limitation_identified" : "unclear"])),
        interventionName: "treatment", intervention: [PROGRAM_NOT_DESCRIBED],
        comparatorName: "usual care", comparator: [PROGRAM_NOT_DESCRIBED],
      }),
      reported_figures: [
        ...values.map((value, n) => ({ label: `invented figure ${n + 1}`, evidence_block_id: blockId, reported: value,
          recomputation: "The tables do not allow it.", plausibility: "consistent" as const })),
        ...impossible.map((value, n) => ({ label: `invented impossible figure ${n + 1}`, evidence_block_id: blockId,
          reported: value, recomputation: "The tables do not allow it.", plausibility: "impossible_as_printed" as const,
          plausibility_reason: "No such value is possible." })),
      ],
      reported_figures_none_reason: undefined,
    };
    const validated = await call("validate_study_method_audit", { document_handle: handleOf(acquired), audit });
    expect(validated.isError).not.toBe(true);
    const { token, verified } = receiptOf(validated);
    expect(verified.claims).toMatchObject({
      id: doi, doi, pmid: "39000049", pmcid: "PMC11000049", retrieval_provider: "client_search_index",
      host: "eprints.repository-of-invented-papers.example", fig: "consistent",
      lim: ["src", "pop", "cmp", "den", "res", "fund", "rep"], unc: ["reg", "int", "alb", "out", "harm", "data"],
      pnd: ["int", "cmp"],
    });
    expect(verified.claims.figv).toEqual(values.map((value) => String(Number(value))));
    expect(verified.claims.imp).toEqual(impossible);
    expect(verified.claims).not.toHaveProperty("url");
    const { lim: _lim, unc: _unc, pnd: _pnd, ...beforeMarks } = verified.claims;
    expect(issueResearchReceipt("study_audit", beforeMarks, { secret: SECRET }).length).toBeLessThanOrEqual(2_048);
    expect(token.length).toBeLessThanOrEqual(2_048);
    // The claim list, compressed ("!" and base64url text) only when the readable receipt would pass 2,048 characters.
    const payload = token.split("~")[2]!;
    const compressed = payload.startsWith("!");
    const readable = compressed ? inflateRawSync(Buffer.from(payload.slice(1), "base64url")).toString("utf8") : payload;
    expect(compressed).toBe(doiLength === 300);
    expect(token.length - payload.length + readable.length > 2_048).toBe(compressed);
  });

  it("gives the same claims to an audit on Gemini's surface", async () => {
    const index = inventedIndex({ pmcid: "PMC7000349", doi: "10.5555/invented.gemini.2026",
      text: "An invented study read on Gemini's surface." });
    acquire.mockResolvedValue(acquisition(index));
    const call = tools("/mcp/gemini");
    const acquired = await call("acquire_open_full_text", { doi: index.source.doi });
    const validated = await call("validate_study_method_audit", { document_handle: handleOf(acquired),
      audit: inventedAudit(index, { marked: { comparator_program_and_competence: "limitation_identified" } }) });
    expect(receiptOf(validated).verified.claims).toMatchObject({ lim: ["cmp"], unc: [] });
  });
});

describe("the audit result says what the audit marked, once (W49 point 4)", () => {
  const textOf = (result: CallToolResult) => (result.content as Array<{ text?: string }>)[0]!.text!;
  const marked = { allocation_blinding_and_deviations: "unclear" as const,
    comparator_program_and_competence: "limitation_identified" as const };

  it.each([["/mcp/claude", true], ["/mcp/gemini", false]] as const)("on %s, gives the reporting rule in the audit text and structured result", async (surface, finalCheck) => {
    const index = inventedIndex({ pmcid: "PMC7000449", doi: "10.5555/invented.result.2026",
      text: "An invented study whose result text is checked." });
    acquire.mockResolvedValue(acquisition(index));
    const call = tools(surface);
    const acquired = await call("acquire_open_full_text", { doi: index.source.doi });
    const validated = await call("validate_study_method_audit", { document_handle: handleOf(acquired),
      audit: inventedAudit(index, { marked }) });
    const { token } = receiptOf(validated);
    const reading = receiptReadingNote(token, SECRET, finalCheck);
    const limits = auditLimitsResultNote(token, SECRET, finalCheck);
    expect(limits).not.toBe("");
    expect(validated.structuredContent?.audit_limits_guidance).toBe(limits);
    expect(validated.structuredContent?.full_text_guidance).toBe(`${reading} ${finalCheck ? STUDY_MAP_AT_AUDIT : STUDY_MAP_AT_AUDIT_GEMINI}`);
    expect(textOf(validated)).toBe(`validate study method audit completed. ${reading} ` +
      `${finalCheck ? STUDY_MAP_AT_AUDIT : STUDY_MAP_AT_AUDIT_GEMINI} ${limits}`);
    expect(textOf(validated).split(limits)).toHaveLength(2);
    if (finalCheck) {
      expect(limits).toContain("the marked areas that most affect it");
      expect(limits).toContain("{source, area, reason}");
    } else {
      // Gemini's final check takes no reasons, so its sentence is the one from before owner answer 507a.
      expect(limits.endsWith(" Where the answer uses this study's result, say each beside that result, in the " +
        "answer's language and your own words, or say why it does not bear on that result.")).toBe(true);
      expect(limits).not.toContain("later_inputs");
      expect(limits).not.toContain("final check");
    }
  });

  it("adds nothing for an audit that marked nothing", async () => {
    const index = inventedIndex({ pmcid: "PMC7000549", doi: "10.5555/invented.adequate.2026",
      text: "An invented study whose areas were adequate." });
    acquire.mockResolvedValue(acquisition(index));
    const call = tools();
    const acquired = await call("acquire_open_full_text", { doi: index.source.doi });
    const validated = await call("validate_study_method_audit", { document_handle: handleOf(acquired),
      audit: inventedAudit(index) });
    const { token } = receiptOf(validated);
    expect(validated.structuredContent).not.toHaveProperty("audit_limits_guidance");
    expect(textOf(validated)).toBe(`validate study method audit completed. ${receiptReadingNote(token, SECRET)} ` +
      STUDY_MAP_AT_AUDIT);
  });
});


/** W436: these are the tested (W434; neither met its pass line) suffixes, independent of the implementation. */
const expectedCostlyNotes = {
  n1: "Once, for the studies together: if people who tried both keep paying, risking or giving up more for what the studies found no better, or drop what they found better, say so in one sentence beside that finding. It may point to something the studies didn't measure, or dependence, hope, habit or sellers' claims: a clue, never proof. A choice made before trying shows only belief. Say more only if the question is whether the things differ or help.",
  n2: "If you read people's reports: list what those who tried both say they keep paying or risking for, or why they dropped one. Set that list beside what this study measured. Anything on their list this study didn't measure, name in the answer as untested, not as shown; search for a study of it when it could matter. If they give no reason, one sentence that they still choose it is enough. A choice made before trying shows only belief.",
};

function inventedCostlyReview(index: AuditableDocumentIndex) {
  const blockId = index.blocks[0]!.block_id;
  return {
    source_primary_identifier: index.source.primary_identifier, source_content_sha256: index.source.content_sha256,
    review_type: "systematic_review", search_end_date: "2026-01-01", included_source_families: ["invented studies"],
    program_fingerprints: [{ label: "invented", components: ["invented"], dose_or_intensity: "invented",
      frequency: "invented", duration: "invented", supervision: "invented", co_interventions: [],
      population_or_stage: "invented", outcome_and_horizon: "invented" }],
    domain_findings: REVIEW_METHOD_AUDIT_DOMAINS.map((domain) => ({ domain, status: "limitation_identified",
      plain_language_finding: "An invented limitation.", evidence_block_ids: [blockId], unresolved_fields: [] })),
    claim_capabilities: [
      { claim: "An invented narrow claim", capability: "can_support", reason: "Invented block", evidence_block_ids: [blockId] },
      { claim: "An invented broad claim", capability: "cannot_support", reason: "Invented limit", evidence_block_ids: [] }],
  };
}

// The signed millisecond sequence increases even when Date is frozen. Verify each
// original token, then re-sign only that sequence at a fixed value for the byte comparison.
function costlyAuditBytes(result: CallToolResult): string {
  const { verified, token } = receiptOf(result);
  expect(verified.claims.t).toMatch(/^\d+$/u);
  const stable = issueResearchReceipt(verified.kind, { ...verified.claims, t: "1798718400000" }, {
    secret: SECRET, now: () => new Date(verified.issued_at),
  });
  return JSON.stringify(result).replaceAll(token, stable);
}

describe("W436 costly-choice note on passed audits", () => {
  beforeEach(() => { vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("W436 offline fixture"); })); });
  afterEach(() => { vi.unstubAllGlobals(); });
  it.each(["study", "review"] as const)("uses exact words and preserves off bytes for %s", async kind => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T12:00:00Z"));
    try {
      const index = inventedIndex();
      acquire.mockResolvedValue(acquisition(index));
      const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
        identitySecret: new TextEncoder().encode("invented-costly-choice-identity-secret") });
      vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("auth0|dev"));
      vi.stubEnv("ASKRIGOR_COSTLY_CHOICE_NOTE", "off");
      const acquired = await tools()("acquire_open_full_text", { doi: index.source.doi });
      const audit = kind === "study" ? inventedAudit(index, {}) : inventedCostlyReview(index);
      const name = kind === "study" ? "validate_study_method_audit" : "validate_review_method_audit";
      const input = { document_handle: handleOf(acquired), audit, later_inputs: { findings_save: "off" } };
      const call = tools("/mcp/claude", undefined, undefined, true);
      const baseline = await call(name, input);
      expect(baseline.isError).not.toBe(true);
      expect(baseline.structuredContent?.status).toBe(`source_linked_${kind}_audit_validated`);
      expect(baseline.structuredContent).not.toHaveProperty("costly_choice_guidance");
      for (const note of Object.values(expectedCostlyNotes)) expect(JSON.stringify(baseline)).not.toContain(note);
      for (const [mode, subject, surface, variant] of [
        [undefined, undefined, "/mcp/claude", undefined],
        ["unknown", undefined, "/mcp/claude", undefined],
        ["n1", undefined, "/mcp/claude", "n1"],
        ["n2", "auth0|person", "/mcp/claude", "n2"],
        ["dev-n1", "auth0|dev", "/mcp/claude", "n1"],
        ["dev-n2", "auth0|dev", "/mcp/claude", "n2"],
        ["dev-n1", "auth0|person", "/mcp/claude", undefined],
        ["dev-n2", undefined, "/mcp/claude", undefined],
        ["n1", "auth0|dev", "/mcp/gemini", undefined],
        ["dev-n2", "auth0|dev", "/mcp/gemini", undefined],
      ] as const) {
        vi.stubEnv("ASKRIGOR_COSTLY_CHOICE_NOTE", mode);
        const invoke = tools(surface, service, subject, true);
        const result = await invoke(name, input);
        expect(result.isError).not.toBe(true);
        if (variant === undefined) {
          expect(result.structuredContent).not.toHaveProperty("costly_choice_guidance");
          if (surface !== "/mcp/gemini") expect(costlyAuditBytes(result)).toBe(costlyAuditBytes(baseline));
        } else {
          const note = expectedCostlyNotes[variant];
          expect(result.structuredContent?.costly_choice_guidance).toBe(note);
          const textBlocks = result.content.filter(block => block.type === "text");
          expect(textBlocks.filter(block => block.text === note)).toHaveLength(1);
          const { costly_choice_guidance: _note, ...fields } = result.structuredContent!;
          expect(costlyAuditBytes({ ...result, content: result.content.filter(block => block.type !== "text" || block.text !== note),
            structuredContent: fields })).toBe(costlyAuditBytes(baseline));
        }
      }
      // Text-only client gets the same direction in the text and its named JSON field,
      // not an additional delivery-only guidance field.
      vi.stubEnv("ASKRIGOR_COSTLY_CHOICE_NOTE", "n2");
      const textResult = await tools()(name, input);
      expect(textResult.structuredContent?.costly_choice_guidance).toBe(expectedCostlyNotes.n2);
      expect(JSON.stringify(textResult.structuredContent?.ai_guidance ?? [])).not.toContain(expectedCostlyNotes.n2);
      const blocks = textResult.content.filter(block => block.type === "text");
      expect(blocks.filter(block => block.text === expectedCostlyNotes.n2)).toHaveLength(1);
      expect(JSON.parse(blocks.at(-1)!.text).costly_choice_guidance).toBe(expectedCostlyNotes.n2);
      // Repeated passed audits are deliberately eligible; no once-per-research guard.
      vi.stubEnv("ASKRIGOR_COSTLY_CHOICE_NOTE", "n1");
      expect((await call(name, input)).structuredContent?.costly_choice_guidance).toBe(expectedCostlyNotes.n1);
      expect((await call(name, input)).structuredContent?.costly_choice_guidance).toBe(expectedCostlyNotes.n1);
    } finally { vi.useRealTimers(); }
  });

  it("does not send either note on read-only, incomplete or refused calls", async () => {
    const index = inventedIndex({ text: "An invented long paragraph. ".repeat(3000) });
    acquire.mockResolvedValue(acquisition(index));
    const call = tools();
    for (const mode of ["n1", "n2"] as const) {
      vi.stubEnv("ASKRIGOR_COSTLY_CHOICE_NOTE", mode);
      const noNote = (result: CallToolResult) => {
        expect(result.structuredContent?.costly_choice_guidance).toBeUndefined();
        expect(JSON.stringify(result)).not.toContain(expectedCostlyNotes[mode]);
      };
      let page = await call("acquire_open_full_text", { doi: index.source.doi });
      expect(page.structuredContent?.coverage_receipt).toMatchObject({ exhausted: false });
      noNote(page);
      const document_handle = handleOf(page);
      const premature = await call("validate_study_method_audit", { document_handle, audit: inventedAudit(index, {}) });
      expect(premature.structuredContent?.status).not.toBe("source_linked_study_audit_validated");
      noNote(premature);
      const prematureReview = await call("validate_review_method_audit", { document_handle, audit: inventedCostlyReview(index) });
      expect(prematureReview.structuredContent?.status).not.toBe("source_linked_review_audit_validated");
      noNote(prematureReview);
      do {
        page = await call("continue_open_full_text", { document_handle });
        expect(page.isError).not.toBe(true);
        noNote(page);
      } while ((page.structuredContent?.coverage_receipt as { exhausted: boolean }).exhausted === false);
      const refused = await call("validate_study_method_audit", { document_handle,
        audit: { ...inventedAudit(index, {}), source_content_sha256: "0".repeat(64) } });
      expect(refused.structuredContent?.status).not.toBe("source_linked_study_audit_validated");
      noNote(refused);
      const refusedReview = await call("validate_review_method_audit", { document_handle,
        audit: { ...inventedCostlyReview(index), source_content_sha256: "0".repeat(64) } });
      expect(refusedReview.structuredContent?.status).not.toBe("source_linked_review_audit_validated");
      noNote(refusedReview);
    }
  });
});
