import { DECISION_MAP_MAX_BYTES } from "@askrigor/contracts";
import { resultForClient } from "../apps/research-mcp/src/tool-result.js";
import { analysisDecisionMap, reviewDecisionMap, mapAtByteLimit } from "./helpers/audit-limits-fixtures.js";
import { clientViewBytes, CLAUDE_CODE_INLINE_CHARACTERS, CLAUDE_APP_RESULT_CHARACTERS } from "./helpers/text-payload.js";
import { MCP_RESULT_MAX_BYTES } from "../apps/research-mcp/src/config.js";
import type { z } from "zod";
import { FUNDING_INPUT_GUIDANCE } from "../apps/research-mcp/src/study-funding.js";
import { integrityAssessment } from "./helpers/publication-integrity.js";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";

// The same package specifier as the code under test, so its error class matches.
import {
  InMemoryResearchContributorAccessStore,
  InMemoryResearchContributionReviewStore,
  ResearchContributionReviewService,
  RESEARCH_USE_NOTICE_VERSION,
  ResearchAccessError,
  ResearchContributorAccessService,
  prepareResearchContributionProposal,
  sha256,
  stableJson,
  type CanonicalIdentityReader,
  type CanonicalIdentityState,
  type ResearchContributionProposalRecord,
} from "@askrigor/evidence-repository";
import {
  indexJatsStudyDocument,
  toAuditableDocumentIndex,
  type AuditableDocumentIndex,
  type EuropePmcFullTextArticle,
} from "../packages/sources/src/index.js";

const acquire = vi.hoisted(() => vi.fn());
const integrity = vi.hoisted(() => vi.fn());
vi.mock("@askrigor/sources", async (importOriginal) => ({
  ...await importOriginal<typeof import("@askrigor/sources")>(),
  acquireOpenFullText: acquire,
  checkRetractionStatus: integrity,
}));

const {
  AnalysisStaging,
  buildStagedAnalysis,
  saveStagedAnalyses,
} = await import("../apps/research-mcp/src/analysis-staging.js");
const { createValidatedReviewAuditContribution } = await import(
  "../apps/research-mcp/src/actions/review-audit-contribution.js"
);
const {
  REVIEW_METHOD_AUDIT_DOMAINS,
  STUDY_METHOD_AUDIT_DOMAINS,
  validateReviewMethodAudit,
  validateStudyMethodAudit,
} = await import("../apps/research-mcp/src/index.js");
const { createResearchContributionReviewHandler } = await import("../apps/research-mcp/src/research-contribution-review-tool.js");
const { registerTools } = await import("../apps/research-mcp/src/register-tools.js");
const { communitySkipCaveat, finalizeResearchRuntimeInputSchema } = await import("../apps/research-mcp/src/research-finalization-gate.js");
const { verifyResearchReceipt } = await import("../apps/research-mcp/src/research-receipts.js");
const { withSourceReading } = await import("./helpers/source-reading.js");
const { STUDY_MAP_AT_AUDIT, STUDY_MAP_AT_AUDIT_GEMINI } = await import("../apps/research-mcp/src/study-map.js");
const { BRACKET_FORM } = await import("../apps/research-mcp/src/source-reading.js");

const DOI = "10.1002/art.41142";
const NOW = new Date("2026-10-03T12:00:00.000Z");
const PROTOCOLS = [
  { name: "Universal", version: "20.5.33", revisionDate: "2026-09-30", sha256: "a".repeat(64) },
  { name: "HRP", version: "20.6.8", revisionDate: "2026-09-30", sha256: "b".repeat(64) },
];
const NO_RECORD = {
  provider: "crossref",
  access_status: "metadata_only",
  data: { doi: DOI, status: "no_retraction_record_found", evidence: [], sources_checked: ["crossref"] },
};
const SECRET = "analysis-staging-test-secret-0123456789abcdef";
const CONTRIBUTION_PRIVACY_BOUNDARY = {
  rawChatPersisted: false,
  promptPersisted: false,
  accountIdentityInPayload: false,
  privateHealthNarrativePersisted: false,
  uploadContentPersisted: false,
  rawSourceContentPersisted: false,
  rawProviderResponsePersisted: false,
  communityDataPersisted: false,
};
const IDENTITY_SECRET = new TextEncoder().encode("synthetic-research-identity-secret-with-at-least-thirty-two-bytes");

afterEach(() => {
  vi.unstubAllEnvs();
  acquire.mockReset();
  integrity.mockReset();
  delete process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET;
});

function studyIndex(text = "Complete methods and results text."): AuditableDocumentIndex {
  const textHash = createHash("sha256").update(text, "utf8").digest("hex");
  return {
    source: {
      provider: "unpaywall_open_location",
      primary_identifier: DOI,
      canonical_url: "https://repository.example.org/open-study.pdf",
      doi: DOI,
      title: "Open study",
      version: "acceptedVersion",
      format: "pdf_text",
      content_sha256: createHash("sha256").update(`pdf:${text}`, "utf8").digest("hex"),
      document_completeness: "full_text_with_body",
      identity_verification: "doi_exact",
    },
    section_paths: [["Page 1"]],
    blocks: [{
      block_id: `pdf_000001_${textHash.slice(0, 12)}`,
      kind: "page_text",
      section_path: ["Page 1"],
      page_number: 1,
      text,
      text_sha256: textHash,
    }],
  };
}

function studyAudit(index: AuditableDocumentIndex) {
  const blockId = index.blocks[0]!.block_id;
  const program = (name: string) => ({
    name,
    components: ["component described in the source"],
    dose_or_intensity: "described in the source",
    frequency: "described in the source",
    duration: "described in the source",
    supervision: "described in the source",
    adherence: "measured as described in the source",
    co_interventions: [],
    care_stage: "nonsurgical" as const,
  });
  return {
    source_primary_identifier: index.source.primary_identifier,
    source_content_sha256: index.source.content_sha256,
    design_label: "parallel group comparison",
    design_capability_statement: "The design label does not establish reliability; implementation and analysis remain separately audited.",
    population_and_stage: "The exact enrolled population and baseline stage described in the full text.",
    intervention_program: program("specified intervention program"),
    comparator_program: program("specified comparator program"),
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
        capability: "can_support" as const,
        reason: "The indexed source states them.",
        evidence_block_ids: [blockId],
      },
      {
        claim: "The trial shows the program works for everyone.",
        capability: "cannot_support" as const,
        reason: "One trial's population and horizon bound it.",
        evidence_block_ids: [],
      },
    ],
    // Owner questions 87 and 89: an audit declares its headline figures; this synthetic source has none.
    reported_figures: [],
    reported_figures_none_reason: "The synthetic source reports no numeric result.",
  };
}

async function reviewIndexAndAudit() {
  const xml = await readFile(new URL("fixtures/europe-pmc/full-text.xml", import.meta.url), "utf8");
  const article: EuropePmcFullTextArticle = {
    pmcid: "PMC1234567",
    pmid: "40123456",
    doi: "10.1234/recorded.example",
    title: "Recorded full-text review",
    format: "jats_xml",
    document_completeness: "full_text_with_body",
    content_sha256: createHash("sha256").update(xml, "utf8").digest("hex"),
    content_bytes: Buffer.byteLength(xml, "utf8"),
    xml,
  };
  const index = toAuditableDocumentIndex(indexJatsStudyDocument(article));
  const methods = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
  const results = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
  const audit = {
    source_primary_identifier: index.source.primary_identifier,
    source_content_sha256: index.source.content_sha256,
    review_type: "systematic_review" as const,
    search_end_date: "2026-01-31",
    included_source_families: ["randomized trials"],
    program_fingerprints: [{
      label: "supervised progressive resistance program",
      components: ["progressive lower-body resistance exercises"],
      dose_or_intensity: "as reported by each included source",
      frequency: "as reported by each included source",
      duration: "as reported by each included source",
      supervision: "mixed supervision",
      co_interventions: [],
      population_or_stage: "adults meeting each included source's criteria",
      outcome_and_horizon: "function at the reported follow-up horizons",
    }],
    domain_findings: REVIEW_METHOD_AUDIT_DOMAINS.map((domain, position) => ({
      domain,
      status: "limitation_identified" as const,
      plain_language_finding: `The ${domain.replaceAll("_", " ")} domain was inspected and retains a stated limitation.`,
      evidence_block_ids: [position % 2 === 0 ? methods : results],
      unresolved_fields: [],
    })),
    claim_capabilities: [
      {
        claim: "The review can describe the exact programs and outcomes it actually included.",
        capability: "can_support" as const,
        reason: "The indexed methods and results identify those bounded inputs.",
        evidence_block_ids: [methods, results],
      },
      {
        claim: "The review proves that every treatment bearing the same umbrella label works.",
        capability: "cannot_support" as const,
        reason: "Program, population, outcome, and horizon heterogeneity limit that inference.",
        evidence_block_ids: [],
      },
    ],
  };
  return { index, audit, receipt: validateReviewMethodAudit(index, audit) };
}

describe("held analyses", () => {
  it("turns a validated review audit into a contribution the shared intake accepts, without the review's text", async () => {
    const { index, receipt } = await reviewIndexAndAudit();
    const contribution = createValidatedReviewAuditContribution({
      index,
      auditReceipt: receipt,
      protocolManifests: PROTOCOLS,
      startedAt: NOW.toISOString(),
      completedAt: NOW.toISOString(),
      freshness: { checkedAt: NOW.toISOString(), nextDueAt: "2026-11-02T12:00:00.000Z", receiptSha256: sha256("checked") },
    });
    expect(contribution.source).toMatchObject({ sourceKind: "review", rawContentPersisted: false });
    expect(contribution.analysis).toMatchObject({ analysisKind: "review_method_audit", captureStatus: "complete_performed_analysis" });
    expect(new Set(contribution.analysis.domains.map(({ rubric }) => rubric))).toEqual(new Set(["review_method_v1"]));
    const sections = contribution.analysis.sections.map(({ content }) => content).join("");
    for (const block of index.blocks) expect(sections).not.toContain(block.text);
    expect(() => prepareResearchContributionProposal("SOURCE_ANALYSIS", contribution)).not.toThrow();
  });

  it("holds a study analysis only after a clean integrity check, and says why it holds none", async () => {
    const index = studyIndex();
    const auditReceipt = validateStudyMethodAudit(index, studyAudit(index));
    const base = { kind: "study" as const, index, auditReceipt, crossref: { mailto: "" }, now: () => NOW, protocolManifests: async () => PROTOCOLS };

    const held = await buildStagedAnalysis({ ...base, checkIntegrity: async () => NO_RECORD as never });
    expect(held.ready).toBe(true);
    if (!held.ready) throw new Error("not held");
    expect(held.contribution.knowledge.freshnessChecks[0]).toMatchObject({
      checkedAt: NOW.toISOString(),
      nextDueAt: "2026-11-02T12:00:00.000Z",
      receiptSha256: sha256(stableJson(NO_RECORD.data)),
    });
    expect(() => prepareResearchContributionProposal("SOURCE_ANALYSIS", held.contribution)).not.toThrow();

    for (const [status, reason] of [
      ["retracted", "integrity_not_current"],
      ["expression_of_concern", "integrity_not_current"],
      ["corrected_or_updated", "integrity_not_current"],
      ["unknown", "integrity_not_current"],
    ] as const) {
      expect(await buildStagedAnalysis({
        ...base,
        checkIntegrity: async () => ({ ...NO_RECORD, data: { ...NO_RECORD.data, status } }) as never,
      })).toEqual({ ready: false, reason });
    }
    expect(await buildStagedAnalysis({
      ...base,
      checkIntegrity: async () => ({ ...NO_RECORD, error: { code: "crossref_request_failed" } }) as never,
    })).toEqual({ ready: false, reason: "integrity_check_unavailable" });
    expect(await buildStagedAnalysis({
      ...base,
      checkIntegrity: async () => { throw new Error("network"); },
    })).toEqual({ ready: false, reason: "contribution_invalid" });
    const { doi: _doi, ...withoutDoi } = index.source;
    expect(await buildStagedAnalysis({
      ...base,
      index: { ...index, source: withoutDoi },
      checkIntegrity: async () => NO_RECORD as never,
    })).toEqual({ ready: false, reason: "no_doi" });
  });

  it("holds analyses per account for 24 hours, replaces a rechecked audit, and drops the oldest past capacity", async () => {
    let clock = 0;
    const staging = new AnalysisStaging(() => clock, 24 * 60 * 60 * 1000, 3);
    const outcome = (reason: "no_doi") => Promise.resolve({ ready: false as const, reason });
    staging.stage("account-a", "study:1", outcome("no_doi"));
    staging.stage("account-a", "study:1", outcome("no_doi"));
    staging.stage("account-b", "study:2", outcome("no_doi"));
    expect(staging.take("account-a")).toHaveLength(1);
    expect(staging.take("account-a")).toHaveLength(0);
    clock = 24 * 60 * 60 * 1000 + 1;
    expect(staging.take("account-b")).toHaveLength(0);
    for (const key of ["1", "2", "3", "4"]) staging.stage("account-c", key, outcome("no_doi"));
    expect(staging.take("account-c")).toHaveLength(3);
  });

  it("counts what was saved, what was already there, what is still sending, and why the rest was not", async () => {
    const index = studyIndex();
    const auditReceipt = validateStudyMethodAudit(index, studyAudit(index));
    const ready = await buildStagedAnalysis({
      kind: "study", index, auditReceipt, crossref: { mailto: "" }, now: () => NOW,
      protocolManifests: async () => PROTOCOLS, checkIntegrity: async () => NO_RECORD as never,
    });
    const replies = [
      async () => "inserted" as const,
      async () => "idempotent_replay" as const,
      async () => { throw new ResearchAccessError("CONTRIBUTION_PRIVACY_REJECTED", "rejected"); },
      async () => { throw new Error("database down"); },
      () => new Promise<never>(() => undefined),
    ];
    let call = 0;
    const saved = await saveStagedAnalyses(
      [...replies.map(() => Promise.resolve(ready)), Promise.resolve({ ready: false as const, reason: "no_doi" as const })],
      () => replies[call++]!(),
      50,
    );
    expect(saved).toEqual({
      saved: 1,
      already_saved: 1,
      unconfirmed: 1,
      not_saved: [
        { reason: "rejected_by_privacy_check", count: 1 },
        { reason: "review_inbox_unavailable", count: 1 },
        { reason: "no_doi", count: 1 },
      ],
    });
  });
});

describe("a second audit of a study joins the study's record (owner answer 138b)", () => {
  const base = (now: Date, audit = studyAudit(studyIndex())) => {
    const index = studyIndex();
    return {
      kind: "study" as const, index, auditReceipt: validateStudyMethodAudit(index, audit), crossref: { mailto: "" },
      now: () => now, protocolManifests: async () => PROTOCOLS, checkIntegrity: async () => NO_RECORD as never,
    };
  };
  const secondAudit = () => {
    const audit = studyAudit(studyIndex());
    audit.domain_findings[0]!.plain_language_finding = "A second reader inspected this domain and recorded its own bounded limitation.";
    return audit;
  };
  const ready = async (staged: Promise<Awaited<ReturnType<typeof buildStagedAnalysis>>>) => {
    const analysis = await staged;
    if (!analysis.ready) throw new Error(`not held: ${analysis.reason}`);
    return analysis;
  };
  const state = (overrides: Partial<CanonicalIdentityState> = {}): CanonicalIdentityState => ({
    idempotency: null, manifests: [], run: null, topics: [], questions: [], frontiers: [], lanes: [],
    contributionIds: [], passIds: [], candidates: [], candidateVersions: [], trails: [], trailVersions: [],
    identifierCandidates: [], sourceFamilies: [], sourceVersions: [], freshnessPolicies: [], analyses: [],
    analysisVersionIds: [], claims: [], topicLink: null, receiptVersions: [], ...overrides,
  });
  const FAMILY = "20000000-0000-4000-8000-000000000001";
  const VERSION = "20000000-0000-4000-8000-000000000002";
  const POLICY = "20000000-0000-4000-8000-000000000003";
  const canonicalFamily = (identifiers = [{ scheme: "doi", value: DOI }]) => state({
    sourceFamilies: [{ familyId: FAMILY, sourceKind: "study", identityHash: "c".repeat(64), displayTitle: "Canonical title", identifiers }],
    sourceVersions: [{
      versionId: VERSION, familyId: FAMILY, sourceContentSha256: studyIndex().source.content_sha256, accessStatus: "complete",
      retrievedAt: "2026-10-01T08:00:00.123456Z", retrievedAtMatches: false, sourceLocator: "https://canonical.example.org/study",
    }],
    freshnessPolicies: [{
      policyId: POLICY, sourceFamilyId: FAMILY, sourceClass: "study", cadenceDays: 30, maximumAgeDays: 30,
      ownerRole: "refresh_worker", requiredChecks: ["exact source-content hash"], failureBehavior: "block_current_projection",
    }],
  });

  it("files two audits of one DOI as two analyses of one source version, neither claiming the other's initial version", async () => {
    const first = (await ready(buildStagedAnalysis(base(NOW)))).contribution;
    const second = (await ready(buildStagedAnalysis(base(new Date("2026-10-04T09:30:00.000Z"), secondAudit())))).contribution;
    expect(second.analysis.analysisId).not.toBe(first.analysis.analysisId);
    expect(second.analysis.versionId).not.toBe(first.analysis.versionId);
    expect([first.analysis.relationship, second.analysis.relationship]).toEqual(["initial", "initial"]);
    // The same family and source version, with no staging clock in it, so neither conflicts with the other.
    expect(second.source).toEqual(first.source);
    expect(first.source!.retrievedAt).toBeNull();
    expect(second.knowledge!.freshnessPolicy).toEqual(first.knowledge!.freshnessPolicy);
  });

  it("files under the canonical family the identifiers name, reusing its title, its version of the same bytes and its policy", async () => {
    const reader: CanonicalIdentityReader = { readCanonicalIdentity: async () => canonicalFamily() };
    const { contribution } = await ready(buildStagedAnalysis({ ...base(NOW), canonical: reader }));
    expect(contribution.source).toMatchObject({
      familyId: FAMILY,
      versionId: VERSION,
      identityHash: "c".repeat(64),
      displayTitle: "Canonical title",
      retrievedAt: "2026-10-01T08:00:00.123456Z",
      sourceLocator: "https://canonical.example.org/study",
      identifiers: [{ scheme: "doi", value: DOI }],
    });
    expect(contribution.knowledge!.freshnessPolicy).toMatchObject({ policyId: POLICY, requiredChecks: ["exact source-content hash"] });
    expect(contribution.knowledge!.freshnessChecks[0]!.policyId).toBe(POLICY);
    expect(contribution.analysis.relationship).toBe("initial");
    expect(() => prepareResearchContributionProposal("SOURCE_ANALYSIS", contribution)).not.toThrow();
  });

  it("leaves identity unresolved when an identifier conflicts, the kind differs or two families are named", async () => {
    const unresolved = async (canonical: CanonicalIdentityState) =>
      (await ready(buildStagedAnalysis({ ...base(NOW), canonical: { readCanonicalIdentity: async () => canonical } })))
        .contribution.source!.familyId;
    const derived = (await ready(buildStagedAnalysis(base(NOW)))).contribution.source!.familyId;
    expect(await unresolved(canonicalFamily([{ scheme: "doi", value: "10.9999/another" }]))).toBe(derived);
    // The DOI names the family, but its PMID disagrees with the document's: a DOI and a PMID that disagree stay unresolved.
    const withPmid = { ...studyIndex(), source: { ...studyIndex().source, pmid: "2" } };
    const pmidAudit = { ...base(NOW), index: withPmid, auditReceipt: validateStudyMethodAudit(withPmid, studyAudit(withPmid)) };
    const disagreeing = canonicalFamily([{ scheme: "doi", value: DOI }, { scheme: "pmid", value: "1" }]);
    const built = async (canonical?: CanonicalIdentityState) => (await ready(buildStagedAnalysis({
      ...pmidAudit, ...(canonical === undefined ? {} : { canonical: { readCanonicalIdentity: async () => canonical } }),
    }))).contribution.source!;
    expect((await built(disagreeing)).familyId).toBe((await built()).familyId);
    // With a PMID the family lacks, the family is resolved and the PMID joins it at promotion.
    expect(await built(canonicalFamily())).toMatchObject({
      familyId: FAMILY,
      identifiers: [{ scheme: "doi", value: DOI }, { scheme: "pmid", value: "2" }],
    });
    const review = canonicalFamily();
    review.sourceFamilies[0]!.sourceKind = "review";
    expect(await unresolved(review)).toBe(derived);
    const two = canonicalFamily();
    two.sourceFamilies.push({ ...two.sourceFamilies[0]!, familyId: "20000000-0000-4000-8000-000000000009" });
    expect(await unresolved(two)).toBe(derived);
    // A reader that fails leaves the analysis built from the document alone.
    expect((await ready(buildStagedAnalysis({
      ...base(NOW), canonical: { readCanonicalIdentity: async () => { throw new Error("reader down"); } },
    }))).contribution.source!.familyId).toBe(derived);
  });

  it("does not file an audit the canonical store already holds under the same protocols", async () => {
    const audit = base(NOW);
    const built = (await ready(buildStagedAnalysis({
      ...audit, canonical: { readCanonicalIdentity: async () => canonicalFamily() },
    }))).contribution;
    const holding = canonicalFamily();
    holding.receiptVersions.push({
      versionId: built.analysis.versionId, sourceFamilyId: FAMILY, receiptKind: "askrigor_study_method_audit",
      receiptSha256: audit.auditReceipt.audit_sha256, protocolManifestSha256s: PROTOCOLS.map(({ sha256: digest }) => digest).reverse(),
    });
    const again = await ready(buildStagedAnalysis({ ...audit, canonical: { readCanonicalIdentity: async () => holding } }));
    expect(again.alreadyCanonical).toBe(true);
    let submitted = 0;
    expect(await saveStagedAnalyses([Promise.resolve(again)], async () => { submitted += 1; return "inserted"; }, 50))
      .toEqual({ saved: 0, already_saved: 1, unconfirmed: 0, not_saved: [] });
    expect(submitted).toBe(0);
    // Under other protocols it is another analysis, and is filed.
    holding.receiptVersions[0]!.protocolManifestSha256s = ["d".repeat(64)];
    expect((await ready(buildStagedAnalysis({ ...audit, canonical: { readCanonicalIdentity: async () => holding } })))
      .alreadyCanonical).toBeUndefined();
  });

  it("files the same audit staged twice, at different times, once", async () => {
    const store = new InMemoryResearchContributorAccessStore();
    const service = new ResearchContributorAccessService({ store, identitySecret: IDENTITY_SECRET });
    await service.acceptFreeContributor("auth0|free", {
      noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true,
      paidPrivateAlternativeAcknowledged: true,
    });
    const file = async (now: Date) => service.submitProposal("auth0|free", {
      proposalKind: "SOURCE_ANALYSIS",
      privacyBoundary: CONTRIBUTION_PRIVACY_BOUNDARY,
      payload: (await ready(buildStagedAnalysis(base(now)))).contribution,
    }, { serverBuilt: true });
    const first = await file(NOW);
    const later = await file(new Date("2026-10-05T18:45:00.000Z"));
    expect(first.status).toBe("inserted");
    expect(later).toMatchObject({ status: "idempotent_replay", record: { proposalId: first.record.proposalId } });
    expect(store.allProposals()).toHaveLength(1);
  });
});

describe("the server sends a free contributor's validated analyses when the final check passes", () => {
  class RecordingStore extends InMemoryResearchContributorAccessStore {
    readonly inserted: ResearchContributionProposalRecord[] = [];
    override async insertProposal(record: ResearchContributionProposalRecord) {
      const result = await super.insertProposal(record);
      if (result.status === "inserted") this.inserted.push(record);
      return result;
    }
  }

  async function accessService() {
    const store = new RecordingStore();
    const service = new ResearchContributorAccessService({ store, identitySecret: IDENTITY_SECRET });
    await service.acceptFreeContributor("auth0|free", {
      noticeVersion: RESEARCH_USE_NOTICE_VERSION,
      eligibleDeidentifiedResearchContributionRequired: true,
      prohibitedPrivateAndRawContentExcluded: true,
      proposalReviewAndNoAuthorityAcknowledged: true,
      paidPrivateAlternativeAcknowledged: true,
    });
    return { store, service };
  }

  function tools(service: ResearchContributorAccessService, mcpSurface: "/mcp/claude" | "/mcp/gemini" = "/mcp/claude") {
    const handlers = new Map<string, (input: unknown, extra?: unknown) => Promise<CallToolResult>>();
    const outputs = new Map<string, z.ZodType>();
    registerTools({
      registerTool: (name: string, config: { outputSchema: z.ZodType }, execute: (input: unknown, extra?: unknown) => Promise<CallToolResult>) => {
        handlers.set(name, execute);
        outputs.set(name, config.outputSchema);
      },
    } as unknown as McpServer, {
      researchAccessRequired: true,
      researchContributorAccessService: service,
      findingsLibrary: false,
      mcpSurface,
    });
    const call = (name: string, input: Record<string, unknown>, subject: string) => handlers.get(name)!(input, {
      authInfo: {
        token: "synthetic-token",
        clientId: "synthetic-client",
        scopes: ["research:use"],
        expiresAt: Math.floor(Date.now() / 1_000) + 60,
        extra: { subject },
      },
    });
    return Object.assign(call, { outputs });
  }

  it.each(["study", "review"] as const)("invites a %s map on the dev switch, but not when one was provided", async (kind) => {
    vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", SECRET);
    vi.stubEnv("ASKRIGOR_DECISION_MAP", "dev");
    const { service, store } = await accessService();
    vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", service.accountKeyForSubject("auth0|free"));
    const review = kind === "review" ? await reviewIndexAndAudit() : undefined;
    const index = review?.index ?? studyIndex();
    const audit = review?.audit ?? studyAudit(index);
    const doi = index.source.doi!;
    acquire.mockResolvedValue({ access_status: "complete",
      data: { requested_doi: doi, discovery_attempts: [], document_index: index } });
    integrity.mockResolvedValue({ ...NO_RECORD, data: { ...NO_RECORD.data, doi } });
    const call = tools(service);
    const block = index.blocks[0]!.block_id;
    const map = review ? reviewDecisionMap(block, index.blocks[1]!.block_id) : analysisDecisionMap(block, block);
    for (const supplied of [false, true]) {
      const acquired = await call("acquire_open_full_text", { doi }, "auth0|free");
      const handle = (acquired.structuredContent as { coverage_receipt: { document_handle: string } }).coverage_receipt.document_handle;
      const result = await call(`validate_${kind}_method_audit`, {
        document_handle: handle,
        ...(supplied && !review
          ? { later_inputs: { audit: { ...audit, analysis_decision_map: map }, findings_save: "off" } }
          : { audit, later_inputs: { findings_save: "off", ...(supplied ? { review_decision_map: map } : {}) } }),
      }, "auth0|free");
      expect(result.isError).not.toBe(true);
      const invitation = kind === "review" ? "later_inputs.review_decision_map" : "later_inputs.audit:";
      expect(JSON.stringify(result.content).includes(invitation)).toBe(!supplied);
      if (supplied) {
        expect(result.structuredContent).not.toHaveProperty("decision_map_hint");
        expect(result.structuredContent).toHaveProperty("decision_map_summary");
      } else {
        expect(result.structuredContent?.decision_map_hint).toContain(invitation);
      }
    }
    expect(store.inserted).toHaveLength(0);
  });

  it.each(["unusable", "unresolved"] as const)("returns a %s audit through the registered tool's later_inputs path", async (claim_use) => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const index = studyIndex();
    acquire.mockResolvedValue({ access_status: "complete",
      data: { requested_doi: DOI, discovery_attempts: [], document_index: index } });
    integrity.mockResolvedValue(NO_RECORD);
    const { service } = await accessService();
    const call = tools(service);
    const acquired = await call("acquire_open_full_text", { doi: DOI }, "auth0|free");
    const handle = (acquired.structuredContent as { coverage_receipt: { document_handle: string } }).coverage_receipt.document_handle;
    const base = studyAudit(index);
    const audit = { ...base, claim_capabilities: base.claim_capabilities.map((claim, i) =>
      i === 0 ? { ...claim, capability: claim_use === "unusable" ? "cannot_support" : "uncertain" } : claim),
      publication_integrity_assessments: [integrityAssessment({
        source_identifier: base.source_primary_identifier, source_content_sha256: base.source_content_sha256,
        assessed_claim: base.claim_capabilities[0]!.claim, claim_use,
        material_defect: claim_use === "unusable" ? "confirmed_unusable_for_claim" : "unresolved",
      })] };
    const result = await call("validate_study_method_audit", {
      document_handle: handle, later_inputs: { audit, findings_save: "off" },
    }, "auth0|free");
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ status: "source_linked_study_audit_validated",
      audit_receipt: { publication_integrity_assessments: audit.publication_integrity_assessments,
        claim_capabilities: [{ capability: claim_use === "unusable" ? "cannot_support" : "uncertain" },
          { capability: "cannot_support" }] } });
  });

  // The review of 11 Nov 2026: Gemini's catalog has no finalize_research, so the reading tools' and the audit's
  // sentences leave the final check and its inputs out there.
  it("says how the study was read, and to count groups of people, without the final check on Gemini", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const index = studyIndex("A full text read to the end for this Gemini test.");
    acquire.mockResolvedValue({
      access_status: "complete",
      data: { requested_doi: DOI, discovery_attempts: [], document_index: index },
    });
    integrity.mockResolvedValue(NO_RECORD);
    const { service } = await accessService();
    const call = tools(service, "/mcp/gemini");
    const acquired = await call("acquire_open_full_text", { doi: DOI }, "auth0|free");
    const handle = (acquired.structuredContent as { coverage_receipt: { document_handle: string } })
      .coverage_receipt.document_handle;
    // Marked as a test run, so nothing is held for the review inbox that the other tests count.
    const validated = await call("validate_study_method_audit", { document_handle: handle, audit: studyAudit(index),
      findings_save: "off" }, "auth0|free");
    expect(validated.isError).not.toBe(true);
    const named = (result: CallToolResult) => (result.content as Array<{ text?: string }>).map(({ text }) => text).join("\n");
    // W55 point 4 (owner answer 493): the bracket's words, and the bracket's form.
    expect(named(acquired)).toContain("With this study's full text read to its end, say \"full text read, not audited\" " +
      `beside it in the answer, in the answer's language. ${BRACKET_FORM}`);
    expect(named(validated)).toContain("With this study's methods audited, say \"full text read, methods audited by " +
      `AskRigor" beside it in the answer, in the answer's language. ${BRACKET_FORM} ${STUDY_MAP_AT_AUDIT_GEMINI}`);
    for (const result of [acquired, validated]) {
      expect(named(result)).not.toContain("later_inputs.source_reading");
      expect(named(result)).not.toContain("later_inputs.study_map");
      expect(named(result)).not.toContain("The final check holds back");
    }
  });

  it.each(["ordinary study", "study map", "review map", "large no-map review"] as const)("holds the %s at the method check and files it once at a passing final check", async (scenario) => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const largeReview = scenario === "large no-map review";
    const review = scenario === "review map" || largeReview ? await reviewIndexAndAudit() : undefined;
    if (largeReview && review) {
      // A valid no-map review with many program entries, the failure class that motivated paging.
      const ordinary = review.audit.program_fingerprints[0]!;
      review.audit.program_fingerprints = Array.from({ length: 8 }, (_, i) => ({
        ...ordinary, label: "Synthetic program " + i,
        components: Array.from({ length: 30 }, (_, j) => ("Synthetic component " + i + "." + j + " " + "details ".repeat(14)).trimEnd()),
        co_interventions: Array.from({ length: 30 }, (_, j) => ("Synthetic co-intervention " + i + "." + j + " " + "details ".repeat(14)).trimEnd()),
      }));
    }
    const index = review?.index ?? studyIndex("A full text read to the end for this test.");
    const doi = index.source.doi!;
    const tool = review ? "validate_review_method_audit" : "validate_study_method_audit";
    const map = scenario === "ordinary study" || largeReview ? undefined : review
      ? reviewDecisionMap(index.blocks[0]!.block_id, index.blocks[1]!.block_id)
      : analysisDecisionMap(index.blocks[0]!.block_id, index.blocks[0]!.block_id);
    if (map) mapAtByteLimit(map);
    acquire.mockResolvedValue({
      access_status: "complete",
      data: { requested_doi: doi, discovery_attempts: [], document_index: index },
    });
    integrity.mockResolvedValue({ ...NO_RECORD, data: { ...NO_RECORD.data, doi } });
    const { store, service } = await accessService();
    const call = tools(service);

    const acquired = await call("acquire_open_full_text", { doi }, "auth0|free");
    const handle = (acquired.structuredContent as { coverage_receipt: { document_handle: string } })
      .coverage_receipt.document_handle;
    const submit = (submitted = map) => call(tool, {
      document_handle: handle,
      ...(review ? { audit: review.audit, ...(submitted ? { later_inputs: { review_decision_map: submitted } } : {}) }
        : submitted ? { later_inputs: { audit: { ...studyAudit(index), analysis_decision_map: submitted } } }
        : { audit: studyAudit(index) }),
    }, "auth0|free");
    if (map) {
      expect(Buffer.byteLength(JSON.stringify(map), "utf8")).toBe(DECISION_MAP_MAX_BYTES);
      const over = structuredClone(map);
      over.universe_coverage.omitted_or_unresolved_alternatives[99] += "x";
      expect(Buffer.byteLength(JSON.stringify(over), "utf8")).toBe(DECISION_MAP_MAX_BYTES + 1);
      const refused = await submit(over);
      expect(refused.isError).toBe(true);
      expect(JSON.stringify(refused.content)).toContain(`Keep the decision map within ${DECISION_MAP_MAX_BYTES} UTF-8 JSON bytes.`);
      expect(store.inserted).toHaveLength(0);
    }
    const validated = await submit();
    expect(validated.isError).not.toBe(true);
    // The check's own result is unchanged, and nothing is filed before the final check.
    expect(validated.structuredContent).toMatchObject({ status: review ? "source_linked_review_audit_validated" : "source_linked_study_audit_validated" });
    expect(call.outputs.get(tool)!.safeParse(validated.structuredContent).success).toBe(true);
    if (map) {
      expect(validated.structuredContent?.decision_map_summary).toMatchObject({
        scope: map.scope, sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
        targets: map.targets.length, decision_nodes: map.decision_nodes.length, constraints: map.constraints.length,
        pipelines: map.pipelines.length, results_matrix: map.results_matrix.length,
      });
      expect(validated.structuredContent?.audit_receipt).not.toHaveProperty("analysis_decision_map");
      expect(validated.structuredContent?.audit_receipt).not.toHaveProperty("review_decision_map");
      expect(JSON.stringify(validated.content)).not.toContain("analysis_decision_map");
      expect(JSON.stringify(validated.content)).not.toContain("review_decision_map");
      const signed = verifyResearchReceipt(validated.structuredContent!.research_receipt as string, { secret: SECRET });
      expect(signed.ok).toBe(true);
      for (const marker of ["omit 99", "diag 29"]) {
        expect(JSON.stringify(validated)).not.toContain(marker);
        expect(JSON.stringify(signed)).not.toContain(marker);
      }
      expect(Buffer.byteLength(JSON.stringify(validated), "utf8")).toBeLessThan(MCP_RESULT_MAX_BYTES);
    }
    expect(store.inserted).toHaveLength(0);
    // 5 Nov 2026: each result names how the study is now read, for the answer and source_reading, before the final check.
    const named = (result: CallToolResult) => (result.content as Array<{ text?: string }>).map(({ text }) => text).join("\n");
    if (!review) {
      expect(named(acquired)).toContain("With this study's full text read to its end, say \"full text read, not " +
        "audited\" beside it in the answer, in the answer's language, and give finalize_research, from its first call, an entry in " +
        "later_inputs.source_reading as {source, reading, quote}: source this study's id as key_sources gives it, " +
        "reading full_text_read, and quote those words as answer_draft has them.");
      expect(named(validated)).toContain("With this study's methods audited, say \"full text read, methods audited by " +
        "AskRigor\" beside it in the answer, in the answer's language, and give finalize_research, from its first call, " +
        "an entry in later_inputs.source_reading as {source, reading, quote}: source this study's id as key_sources gives " +
        "it, reading full_text_audited, and quote those words as answer_draft has them. The final check holds back an " +
        "answer that cites this study as a key source without saying how it was read.");
      // 11 Nov 2026: the audit's result gives the study map's exact shape before the first final check; the reading
      // tool's does not.
      expect(named(acquired)).toContain(FUNDING_INPUT_GUIDANCE);
      expect(named(validated)).toContain(FUNDING_INPUT_GUIDANCE);
      expect(named(validated)).toContain(STUDY_MAP_AT_AUDIT);
      expect(named(acquired)).not.toContain("later_inputs.study_map");
    }

    // The checked answer says how its study was read (the owner, 5 Nov 2026), in the shared helper's words.
    const finalize = (receipts: string[]) => call("finalize_research", withSourceReading(finalizeResearchRuntimeInputSchema().parse({
      lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
      full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates staged analysis checks." },
      receipts,
      community_evidence: "not_relevant",
      not_relevant_basis: "no_real_world_outcome", question_about: "other",
      commercial_review_applicability: { status: "not_applicable", reason: "Drug clearance mechanism involves no product or service people buy." },
      not_relevant_reason: "How the body clears a drug, with no real-world outcome.",
      treatment_choice: "not_compared",
      research_target: "How the body clears a drug in adults",
      research_depth: "deep",
      intervention_identity: { status: "not_applicable", reason: "These key studies do not concern a coded or multi-ingredient product." },
      key_sources: [{ read_depth: "partial_text" as const, answer_marker: "Study", id: doi, status: "validated", funding: "lesser_tie" as const }],
      // With the sentence its no_real_world_outcome declaration requires (owner question 125).
      answer_draft: `The liver clears this drug within a few hours. [Study](https://doi.org/${doi})\n\n` +
        communitySkipCaveat("How the body clears a drug, with no real-world outcome."),
      absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    })), "auth0|free");
    const receipt = (validated.structuredContent as { research_receipt: string }).research_receipt;
    // The audit's figures check rides in its receipt (owner questions 87 and 89).
    if (!review) expect(verifyResearchReceipt(receipt, { secret: SECRET })).toMatchObject({
      ok: true, kind: "study_audit", claims: { fig: "none_reported" }
    });
    const done = await finalize([receipt]);
    expect(done.structuredContent).toMatchObject({
      status: "ready_with_limits",
      analyses_saved: { saved: 1, already_saved: 0, unconfirmed: 0, not_saved: [] },
    });
    expect(JSON.stringify(done.content)).toContain("Study and review analyses from this account's research, in this chat or another, sent to the review inbox: 1.");
    expect(store.inserted).toHaveLength(1);
    expect(store.inserted[0]).toMatchObject({
      proposalKind: "SOURCE_ANALYSIS",
      accountKey: service.accountKeyForSubject("auth0|free"),
      status: "PENDING_REVIEW",
    });
    expect(JSON.stringify(store.inserted[0]!.payload)).not.toContain("A full text read to the end for this test.");

    if (map) {
      const payload = store.inserted[0]!.payload as { analysis: { sections: { content: string }[] } };
      const envelope = JSON.parse(payload.analysis.sections[0]!.content) as { audit_receipt: Record<string, unknown> };
      const persisted = envelope.audit_receipt[review ? "review_decision_map" : "analysis_decision_map"];
      expect(persisted).toEqual(map);
      expect(validated.structuredContent?.decision_map_summary).toMatchObject({
        sha256: createHash("sha256").update(JSON.stringify(persisted), "utf8").digest("hex"),
      });

    }
    if (map || largeReview) {
      // The owner gets the actual filed proposal, including every unabridged field, through ordinary owner review.
      const ownerStore = new InMemoryResearchContributionReviewStore([store.inserted[0]!]);
      const ownerService = new ResearchContributionReviewService(ownerStore);
      const ownerReview = createResearchContributionReviewHandler({
        service: ownerService, allowedReviewerSubjects: new Set(["auth0|owner"]),
      });
      const ownerAuth = {
        authInfo: { token: "synthetic-token", clientId: "synthetic-client", scopes: ["cases:review"],
          expiresAt: Math.floor(Date.now() / 1_000) + 60, extra: { subject: "auth0|owner" } },
      };
      const proposalId = store.inserted[0]!.proposalId;
      let inspected = await ownerReview({ action: "inspect", proposalId }, ownerAuth);
      if (map) {
        // #651's actual staged at-cap fixtures must retain each unchanged view, including text.
        const expected = {
          content: [{ type: "text" as const, text: "Loaded the proposal for owner review; it remains non-authoritative and pending." }],
          structuredContent: { ok: true, outcome: "pending_review", proposal: await ownerService.inspect(proposalId),
            canonicalEvidenceChangedByThisCall: false },
        };
        expect(inspected).toEqual(expected);
        const shaped = resultForClient("review_research_contribution", inspected, false);
        expect(shaped).toEqual(resultForClient("review_research_contribution", expected, false));
        const views = clientViewBytes(shaped, "review_research_contribution");
        expect(views.chatGpt).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
        expect(views.textOnly).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
        expect(views.structured).toBeLessThanOrEqual(CLAUDE_CODE_INLINE_CHARACTERS);
        expect(views.whole).toBeLessThanOrEqual(CLAUDE_APP_RESULT_CHARACTERS);
        expect(await ownerReview({ action: "inspect", proposalId }, { ...ownerAuth, _meta: { "openai/locale": "en" } }))
          .toEqual(expected);
      } else {
        let json = "";
        let viewSha256: string | undefined;
        for (let i = 0; i < 32; i++) {
          expect(inspected.isError).not.toBe(true);
          const shaped = resultForClient("review_research_contribution", inspected, false);
          const views = clientViewBytes(shaped, "review_research_contribution");
          expect(views.textOnly).toBeLessThanOrEqual(MCP_RESULT_MAX_BYTES);
          expect(views.structured).toBeLessThanOrEqual(CLAUDE_CODE_INLINE_CHARACTERS);
          expect(views.whole).toBeLessThanOrEqual(CLAUDE_APP_RESULT_CHARACTERS);
          const page = inspected.structuredContent?.proposalPage as { json: string; byteStart: number;
            totalBytes: number; viewSha256: string; next?: unknown } | undefined;
          expect(page).toBeDefined(); // The large no-map review genuinely exceeds the per-view limit.
          expect(page!.byteStart).toBe(Buffer.byteLength(json));
          if (viewSha256 !== undefined) expect(page!.viewSha256).toBe(viewSha256);
          viewSha256 = page!.viewSha256;
          json += page!.json;
          if (page!.next === undefined) { expect(Buffer.byteLength(json)).toBe(page!.totalBytes); break; }
          inspected = await ownerReview({ action: "status", proposalId, reviewPage: page!.next }, ownerAuth);
        }
        expect(createHash("sha256").update(json, "utf8").digest("hex")).toBe(viewSha256);
        expect(JSON.parse(json)).toMatchObject({ payload: store.inserted[0]!.payload });
        if (largeReview) {
          const payload = store.inserted[0]!.payload as { analysis: { sections: { content: string }[] } };
          const envelope = JSON.parse(payload.analysis.sections[0]!.content);
          expect(envelope.audit_receipt.program_fingerprints).toEqual(review!.audit.program_fingerprints);
          expect(envelope.audit_receipt).not.toHaveProperty("review_decision_map");
        }
      }
    }

    // Sent analyses are no longer held: a second final check files nothing.
    const again = await finalize([receipt]);
    expect((again.structuredContent as { analyses_saved?: unknown }).analyses_saved).toBeUndefined();
    expect(store.inserted).toHaveLength(1);
  });

  // The review of 5 Nov 2026: test runs share the owner's account, so a test run's check, marked findings_save "off",
  // leaves nothing in the review inbox: it sends no analysis, and drops those of the documents its own audit receipts
  // name, while the account's other research keeps its analyses for its own check.
  it("sends nothing at a check marked findings_save off, and drops only the analyses its own audits name", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    integrity.mockResolvedValue(NO_RECORD);
    const { store, service } = await accessService();
    const call = tools(service);
    const validate = async (text: string) => {
      const index = studyIndex(text);
      acquire.mockResolvedValue({ access_status: "complete", data: { requested_doi: DOI, discovery_attempts: [], document_index: index } });
      const acquired = await call("acquire_open_full_text", { doi: DOI }, "auth0|free");
      const handle = (acquired.structuredContent as { coverage_receipt: { document_handle: string } }).coverage_receipt.document_handle;
      const validated = await call("validate_study_method_audit", { document_handle: handle, audit: studyAudit(index) }, "auth0|free");
      expect(validated.isError).not.toBe(true);
      const body = validated.structuredContent as { research_receipt: string; coverage_receipt: { source_content_sha256: string } };
      return { receipt: body.research_receipt, content: body.coverage_receipt.source_content_sha256 };
    };
    const testRun = await validate("A full text a test run read to the end.");
    const ownRun = await validate("A full text the owner's own research read to the end.");
    expect(testRun.content).not.toBe(ownRun.content);
    const tested = testRun.receipt;
    const own = ownRun.receipt;
    const request = (receipts: string[], marked: boolean) => {
      const input = withSourceReading(finalizeResearchRuntimeInputSchema().parse({
        lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
        full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates staged analysis checks." },
        receipts, community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
        commercial_review_applicability: { status: "not_applicable", reason: "Drug clearance mechanism involves no product or service people buy." },
        not_relevant_reason: "How the body clears a drug, with no real-world outcome.", treatment_choice: "not_compared",
        research_target: "How the body clears a drug in adults", research_depth: "deep",
        intervention_identity: { status: "not_applicable", reason: "These key studies do not concern a coded or multi-ingredient product." },
        key_sources: [{ read_depth: "full_text_audited" as const, answer_marker: "Study", id: DOI, status: "validated", funding: "no_stake_found" as const }],
        answer_draft: `The liver clears this drug within a few hours. [Study](https://doi.org/${DOI})\n\n` +
          communitySkipCaveat("How the body clears a drug, with no real-world outcome."),
        absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
      })) as Record<string, unknown>;
      return marked ? { ...input, later_inputs: { ...(input.later_inputs as object), findings_save: "off" } } : input;
    };
    const marked = await call("finalize_research", request([tested], true), "auth0|free");
    expect(marked.structuredContent).toMatchObject({ status: "ready_with_limits" });
    expect((marked.structuredContent as { analyses_saved?: unknown }).analyses_saved).toBeUndefined();
    expect(store.inserted).toHaveLength(0);
    // The owner's own check later sends its own analysis alone: the test run's was dropped.
    const later = await call("finalize_research", request([own], false), "auth0|free");
    expect(later.structuredContent).toMatchObject({ analyses_saved: { saved: 1, already_saved: 0, unconfirmed: 0, not_saved: [] } });
    expect(store.inserted).toHaveLength(1);
    expect(JSON.stringify(store.inserted[0]!.payload)).toContain(ownRun.content);
    expect(JSON.stringify(store.inserted[0]!.payload)).not.toContain(testRun.content);
  });

  // The recheck of 5 Nov 2026: a test run's audit its marked check didn't name still reached the inbox at the owner's next
  // check. Nothing else tells a test run's analyses apart from the owner's own research on the shared account (a session
  // or a time window would also catch the owner's own work), so the marker travels to the audit itself: a validate call
  // marked findings_save holds nothing, whatever later check comes.
  it("holds nothing from a validate call marked findings_save, so no later check sends it", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    integrity.mockResolvedValue(NO_RECORD);
    const { store, service } = await accessService();
    const call = tools(service);
    const validate = async (text: string, marker?: unknown) => {
      const index = studyIndex(text);
      acquire.mockResolvedValue({ access_status: "complete", data: { requested_doi: DOI, discovery_attempts: [], document_index: index } });
      const acquired = await call("acquire_open_full_text", { doi: DOI }, "auth0|free");
      const handle = (acquired.structuredContent as { coverage_receipt: { document_handle: string } }).coverage_receipt.document_handle;
      const validated = await call("validate_study_method_audit", { document_handle: handle, audit: studyAudit(index),
        ...(marker === undefined ? {} : { findings_save: marker }) }, "auth0|free");
      expect(validated.isError).not.toBe(true);
      expect(validated.structuredContent).toMatchObject({ status: "source_linked_study_audit_validated" });
      const body = validated.structuredContent as { research_receipt: string; coverage_receipt: { source_content_sha256: string } };
      return { receipt: body.research_receipt, content: body.coverage_receipt.source_content_sha256 };
    };
    // Two audits of a test run, one left out of its check, marked as the marker's value or any other; and the owner's own.
    const testA = await validate("A full text a test run read to the end.", "off");
    const testB = await validate("A second full text the same test run audited and left out of its check.", ["off"]);
    const ownRun = await validate("A full text the owner's own research read to the end.");
    const request = (receipts: string[]) => withSourceReading(finalizeResearchRuntimeInputSchema().parse({
      lab_preparation: { status: "not_applicable", reason: "Synthetic fixture interprets no lab result and plans no test." },
      full_text_search: { status: "not_needed", reason: "Synthetic fixture isolates staged analysis checks." },
      receipts, community_evidence: "not_relevant", not_relevant_basis: "no_real_world_outcome", question_about: "other",
      commercial_review_applicability: { status: "not_applicable", reason: "Drug clearance mechanism involves no product or service people buy." },
      not_relevant_reason: "How the body clears a drug, with no real-world outcome.", treatment_choice: "not_compared",
      research_target: "How the body clears a drug in adults", research_depth: "deep",
      intervention_identity: { status: "not_applicable", reason: "These key studies do not concern a coded or multi-ingredient product." },
      key_sources: [{ read_depth: "full_text_audited" as const, answer_marker: "Study", id: DOI, status: "validated", funding: "no_stake_found" as const }],
      answer_draft: `The liver clears this drug within a few hours. [Study](https://doi.org/${DOI})\n\n` +
        communitySkipCaveat("How the body clears a drug, with no real-world outcome."),
      absence_claims: [], scale_results: [], binary_results: [], user_observations: [], proposed_tests: [], safety_claims: [], safety_question: false, key_terms: [], mechanism_claims: [], recommendations: [],
    })) as Record<string, unknown>;
    // The owner's own passing check sends the owner's analysis alone.
    const later = await call("finalize_research", request([ownRun.receipt]), "auth0|free");
    expect(later.structuredContent).toMatchObject({ analyses_saved: { saved: 1, already_saved: 0, unconfirmed: 0, not_saved: [] } });
    expect(store.inserted).toHaveLength(1);
    const payload = JSON.stringify(store.inserted[0]!.payload);
    expect(payload).toContain(ownRun.content);
    for (const test of [testA, testB]) expect(payload).not.toContain(test.content);
    // A check naming the test run's audits sends nothing either.
    const again = await call("finalize_research", request([testA.receipt, testB.receipt]), "auth0|free");
    expect((again.structuredContent as { analyses_saved?: unknown }).analyses_saved).toBeUndefined();
    expect(store.inserted).toHaveLength(1);
  });

  it("holds nothing for a paid private account, and makes no integrity check for it", async () => {
    process.env.ASKRIGOR_FINALIZATION_SIGNING_SECRET = SECRET;
    const index = studyIndex("Another full text read to the end.");
    acquire.mockResolvedValue({
      access_status: "complete",
      data: { requested_doi: DOI, discovery_attempts: [], document_index: index },
    });
    integrity.mockResolvedValue(NO_RECORD);
    const { store, service } = await accessService();
    store.grantPrivateEntitlement({
      entitlementId: "88888888-8888-4888-a888-888888888888",
      accountKey: service.accountKeyForSubject("auth0|paid"),
      status: "ACTIVE",
      source: "OWNER_GRANTED",
      externalReferenceSha256: null,
      grantedAt: "2026-09-01T00:00:00.000Z",
      expiresAt: null,
      revokedAt: null,
    });
    await service.activatePaidPrivate("auth0|paid");
    const call = tools(service);

    const acquired = await call("acquire_open_full_text", { doi: DOI }, "auth0|paid");
    const handle = (acquired.structuredContent as { coverage_receipt: { document_handle: string } })
      .coverage_receipt.document_handle;
    const validated = await call("validate_study_method_audit", { document_handle: handle, audit: studyAudit(index) }, "auth0|paid");
    expect(validated.isError).not.toBe(true);
    expect(integrity).not.toHaveBeenCalled();
    // An account without a mode is refused by the research-access guard before any check runs.
    expect((await call("acquire_open_full_text", { doi: DOI }, "auth0|unregistered")).isError).toBe(true);
    expect(store.inserted).toHaveLength(0);
  });
});

describe("staging audited publication disputes (ARL-0107)", () => {
  it.each([
    ["usable_with_limits", "not_established_for_claim", "can_support"],
    ["unresolved", "unresolved", "uncertain"],
    ["unusable", "confirmed_unusable_for_claim", "cannot_support"],
  ] as const)("persists a source-bound %s assessment without equating freshness with validity", async (claim_use, material_defect, capability) => {
    const index = studyIndex();
    const base = studyAudit(index);
    const audit = { ...base, claim_capabilities: base.claim_capabilities.map((claim, i) =>
      i === 0 ? { ...claim, capability } : claim), publication_integrity_assessments: [integrityAssessment({
        source_identifier: base.source_primary_identifier, source_content_sha256: base.source_content_sha256,
        assessed_claim: base.claim_capabilities[0]!.claim, claim_use, material_defect,
      })] };
    const auditReceipt = validateStudyMethodAudit(index, audit);
    const held = await buildStagedAnalysis({ kind: "study", index, auditReceipt, crossref: { mailto: "" },
      now: () => NOW, protocolManifests: async () => PROTOCOLS,
      checkIntegrity: async () => ({ ...NO_RECORD, data: { ...NO_RECORD.data, status: "retracted" } }) as never });
    expect(held.ready).toBe(true);
    if (!held.ready) throw new Error(held.reason);
    const envelope = JSON.parse(held.contribution.analysis!.sections[0]!.content);
    expect(envelope.audit_receipt.publication_integrity_assessments).toEqual(audit.publication_integrity_assessments);
    expect(held.contribution.analysis!.claimCapabilities[0]!.capability).toBe(capability === "uncertain" ? "unclear" : capability);
    expect(() => prepareResearchContributionProposal("SOURCE_ANALYSIS", held.contribution)).not.toThrow();
  });
});
