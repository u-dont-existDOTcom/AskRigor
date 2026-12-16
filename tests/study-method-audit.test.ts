import { createHash as mapHash } from "node:crypto";
import { clientResultBytes, resultForClient } from "../apps/research-mcp/src/tool-result.js";
import { publicationIntegrityDisposition } from "../apps/research-mcp/src/actions/research-formal-evidence.js";
import { integrityAssessment } from "./helpers/publication-integrity.js";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";
import { compactDecisionMapResult, decisionMapResultNote } from "../apps/research-mcp/src/decision-map-note.js";
import { withLaterInputs } from "../apps/research-mcp/src/later-inputs.js";
import { studyMethodAuditPublishedActionInputSchema } from "../apps/research-mcp/src/actions/open-full-text-route.js";

import {
  analysisDecisionMapSchema,
  type AnalysisDecisionMap,
  externalStudyRelationshipSchema,
  okEnvelope,
} from "@askrigor/contracts";

import {
  STUDY_METHOD_AUDIT_DOMAINS,
  createInMemoryEvidenceArtifactStore,
  createStudyExternalEvidenceCoordinator,
  studyMethodAuditExternalSubmissionSchema,
  studyMethodAuditSubmissionSchema,
  validateStudyMethodAudit,
  validateStudyMethodAuditWithExternalEvidence,
  type StudyExternalEvidenceAuditOutput,
  type StudyMethodAuditExternalSubmission,
  type StudyMethodAuditSubmission
} from "../apps/research-mcp/src/index.js";
import {
  extractAuditablePdf,
  indexJatsStudyDocument,
  type CrossrefPublicationIntegrityData,
  type ForrtReplicationLookupData,
  type EuropePmcFullTextArticle
} from "../packages/sources/src/index.js";
import { syntheticPdf } from "./helpers/synthetic-full-text.js";

const EXTERNAL_SESSION_ID = `ars1_${"E".repeat(32)}`;
const EXTERNAL_SECRET = "method-audit-external-receipt-secret-32-bytes";
const EXTERNAL_PROTOCOLS = {
  universal: {
    name: "AskRigor Universal",
    version: "20.5.14",
    revisionDate: "2026-08-18",
    sha256: "8".repeat(64),
  },
  hrp: {
    name: "AskRigor HRP",
    version: "20.5.22",
    revisionDate: "2026-08-23",
    sha256: "9".repeat(64),
  },
};

async function sourceIndex() {
  const xml = await readFile(
    new URL("fixtures/europe-pmc/full-text.xml", import.meta.url),
    "utf8"
  );
  const article: EuropePmcFullTextArticle = {
    pmcid: "PMC1234567",
    pmid: "40123456",
    doi: "10.1234/recorded.example",
    title: "Recorded full-text study",
    format: "jats_xml",
    document_completeness: "full_text_with_body",
    content_sha256: createHash("sha256").update(xml, "utf8").digest("hex"),
    content_bytes: Buffer.byteLength(xml, "utf8"),
    xml
  };
  return indexJatsStudyDocument(article);
}

async function submission(): Promise<StudyMethodAuditSubmission> {
  const index = await sourceIndex();
  const methodsBlock = index.blocks.find(({ section_path }) =>
    section_path.includes("Methods")
  )!.block_id;
  const resultsBlock = index.blocks.find(({ section_path }) =>
    section_path.includes("Results")
  )!.block_id;
  return {
    source_primary_identifier: index.source.pmcid,
    source_content_sha256: index.source.content_sha256,
    design_label: "randomized parallel-group comparison",
    design_capability_statement: "Random assignment can support the assigned contrast if implementation, follow-up, analysis, and reporting are adequate; it is not a reliability verdict.",
    population_and_stage: "Adults meeting the study eligibility criteria; transport beyond that population remains limited.",
    intervention_program: {
      name: "supervised progressive resistance program",
      components: ["progressive lower-body resistance exercises", "supervised sessions"],
      dose_or_intensity: "program intensity recorded in the methods",
      frequency: "session frequency recorded in the methods",
      duration: "twelve weeks",
      supervision: "supervised",
      adherence: "attendance measured",
      co_interventions: [],
      care_stage: "nonsurgical"
    },
    comparator_program: {
      name: "specified comparator program",
      components: ["comparator components recorded in the methods"],
      dose_or_intensity: "recorded in the methods",
      frequency: "recorded in the methods",
      duration: "twelve weeks",
      supervision: "recorded in the methods",
      adherence: "recorded separately",
      co_interventions: [],
      care_stage: "nonsurgical"
    },
    outcome_and_horizon: "Function at twelve weeks; longer-term durability remains outside this fixture.",
    domain_findings: STUDY_METHOD_AUDIT_DOMAINS.map((domain, index) => ({
      domain,
      status: index === 12 ? "unclear" as const : "limitation_identified" as const,
      plain_language_finding: index === 12
        ? "Independent replication was not described in the indexed fixture."
        : `The ${domain.replaceAll("_", " ")} domain was inspected and retains a stated limitation.`,
      evidence_block_ids: index === 12 ? [] : [index % 2 === 0 ? methodsBlock : resultsBlock],
      unresolved_fields: index === 12 ? ["independent replication"] : []
    })),
    claim_capabilities: [
      {
        claim: "The exact assigned programs can be compared for the recorded functional outcome at twelve weeks.",
        capability: "can_support",
        reason: "The methods and results blocks record the assigned programs and outcome horizon.",
        evidence_block_ids: [methodsBlock, resultsBlock]
      },
      {
        claim: "Every form of exercise has been compared with every alternative treatment.",
        capability: "cannot_support",
        reason: "Only the exact programs and population in this study were inspected.",
        evidence_block_ids: []
      }
    ]
  };
}


function analysisDecisionMap(methodsBlock: string, resultsBlock: string): AnalysisDecisionMap {
  const targetId = "function-12-weeks";
  return {
    map_version: "1.0" as const,
    scope: "individual_study" as const,
    targets: [{
      target_id: targetId,
      estimand: "Difference in mean function score at twelve weeks under assignment to the recorded program versus comparator.",
      population: "Adults meeting the study eligibility criteria.",
      exposure_or_program: "Supervised progressive resistance program.",
      comparator: "Specified comparator program.",
      outcome: "Function score.",
      time_origin: "Randomization.",
      time_horizon: "Twelve weeks.",
      setting: "Study sites.",
      evidence_block_ids: [methodsBlock],
    }],
    decision_nodes: [{
      decision_id: "missing-data",
      layer: "missing_data" as const,
      target_ids: [targetId],
      question: "Which missing-outcome strategy was used?",
      rationale: "Different defensible missing-data choices can alter the analyzed population and estimate.",
      selection_mode: "single" as const,
      decision_timing: "unclear" as const,
      protocol_status: "unclear" as const,
      decision_basis: "auditor_reconstruction" as const,
      decision_basis_note: "The fixture does not identify the study's missing-data decision; these alternatives are recorded as questions, not as claims about what the authors did.",
      options: [
        {
          option_id: "analysis-not-described",
          description: "The source does not describe the missing-data analysis.",
          rationale: "Preserve the actual reporting gap rather than infer an analysis.",
          defensibility: "unknown" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
        {
          option_id: "multiple-imputation",
          description: "A multiple-imputation sensitivity pipeline.",
          rationale: "A plausible alternative to evaluate if suitable data and assumptions are available.",
          defensibility: "core_defensible" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
      ],
      evidence_block_ids: [methodsBlock],
    }, {
      decision_id: "adjustment-set",
      layer: "model" as const,
      target_ids: [targetId],
      question: "Which covariates belong in the outcome model?",
      rationale: "The adjustment set must be justified by the design and causal target, not selected solely by fit.",
      selection_mode: "single" as const,
      decision_timing: "unclear" as const,
      protocol_status: "unclear" as const,
      decision_basis: "auditor_reconstruction" as const,
      decision_basis_note: "The fixture does not specify the adjustment set.",
      options: [
        {
          option_id: "adjustment-not-described",
          description: "The source does not describe the adjustment set.",
          rationale: "Do not infer an unreported covariate set.",
          defensibility: "unknown" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
        {
          option_id: "baseline-covariates",
          description: "A prespecified baseline covariate set.",
          rationale: "A defensible candidate if specified without conditioning on post-assignment variables.",
          defensibility: "core_defensible" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
        {
          option_id: "minimal-adjustment",
          description: "A minimal adjustment set that may omit relevant baseline confounders.",
          rationale: "This can be a defensible alternative in some designs but may be incompatible with the imputation specification.",
          defensibility: "contested_defensible" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
      ],
      evidence_block_ids: [methodsBlock],
    }],
    constraints: [{
      constraint_id: "imputation-requires-baseline-model",
      from_option_id: "multiple-imputation",
      to_option_id: "baseline-covariates",
      relation: "requires" as const,
      rationale: "The illustrative imputation pipeline must use the declared baseline covariate set consistently.",
      evidence_block_ids: [methodsBlock],
    }, {
      constraint_id: "imputation-incompatible-with-minimal-adjustment",
      from_option_id: "multiple-imputation",
      to_option_id: "minimal-adjustment",
      relation: "incompatible_with" as const,
      rationale: "The illustrative imputation pipeline cannot be combined with an unspecified adjustment model.",
      evidence_block_ids: [methodsBlock],
    }],
    pipelines: [{
      pipeline_id: "reported-analysis-unavailable",
      target_id: targetId,
      role: "primary" as const,
      option_ids: ["analysis-not-described", "adjustment-not-described"],
      unresolved_decision_ids: [],
      defensibility: "unknown" as const,
      defensibility_rationale: "The exact analysis choices are not described in the fixture.",
      equivalence_status: "uncertain" as const,
      equivalence_rationale: "The source does not provide enough detail to establish the exact estimand implementation.",
      coverage_state: "not_reported" as const,
      pipeline_kind: "unavailable" as const,
      execution_note: "The exact reported analysis cannot be reconstructed from this source.",
      analyst_provenance: "unknown" as const,
      evidence_block_ids: [methodsBlock],
    }, {
      pipeline_id: "hypothetical-imputation",
      target_id: targetId,
      role: "sensitivity" as const,
      option_ids: ["multiple-imputation", "baseline-covariates"],
      unresolved_decision_ids: [],
      defensibility: "core_defensible" as const,
      defensibility_rationale: "The proposed combination is methodologically coherent, conditional on its assumptions and available data.",
      equivalence_status: "uncertain" as const,
      equivalence_rationale: "The estimand depends on the missingness assumptions and implementation details, which are not available here.",
      coverage_state: "not_reported" as const,
      pipeline_kind: "hypothetical" as const,
      execution_note: "This alternative was not run; no individual-level data or executable code are supplied by the fixture.",
      analyst_provenance: "hypothetical" as const,
      evidence_block_ids: [methodsBlock],
    }],
    results_matrix: [{
      result_id: "reported-result-unavailable",
      target_id: targetId,
      pipeline_id: "reported-analysis-unavailable",
      outcome: "Function score at twelve weeks",
      effect_measure: "mean_difference",
      status: "unavailable" as const,
      failure_reason: "The fixture contains no numerical effect estimate for this outcome.",
      evidence_block_ids: [resultsBlock],
    }, {
      result_id: "imputation-result-not-reported",
      target_id: targetId,
      pipeline_id: "hypothetical-imputation",
      outcome: "Function score at twelve weeks",
      effect_measure: "mean_difference",
      status: "not_reported" as const,
      failure_reason: "The hypothetical pipeline was not executed and no result is reported.",
    }],
    dependence_assessment: {
      relationship_coverage: "all_material_pairs_assessed" as const,
      relationship_coverage_rationale: "There is one material pair in this illustrative map; its dependence is described below.",
      pipeline_relationships: [{
        relationship_id: "reported-vs-imputation",
        pipeline_ids: ["reported-analysis-unavailable", "hypothetical-imputation"],
        pipeline_similarity: "not_assessed" as const,
        pipeline_similarity_basis: "The alternative was not run, so implementation-level similarity cannot be measured.",
        dataset_relationship: "same_dataset" as const,
        dataset_similarity: "high" as const,
        dataset_similarity_basis: "Both pipelines concern the same study cohort, although only one is the source-reported analysis.",
        analyst_relationship: "not_assessed" as const,
        analyst_relationship_basis: "The hypothetical pipeline was not produced by a second analyst or team.",
        shared_or_overlapping_steps: ["same study cohort", "same outcome definition"],
        notes: "Separate analyst teams can make analyst decisions independent, but the shared dataset means their outputs are not independent evidence or replications.",
        evidence_block_ids: [methodsBlock],
      }],
      unassessed_pipeline_pairs: [],
      common_mode_bias: [],
      untested_assumptions: [{
        risk_id: "missingness-mechanism",
        description: "The missingness mechanism is not established by the available fixture.",
        affected_pipeline_ids: ["hypothetical-imputation"],
        status: "unknown" as const,
        evidence_block_ids: [methodsBlock],
      }],
      evidence_block_ids: [methodsBlock],
    },
    validation_manifest: {
      epistemic_phase: "DEVELOPMENT" as const,
      analysis_plan_status: "not_frozen" as const,
      validation_data_independence: "not_applicable" as const,
      validation_used_for_retuning: "not_applicable" as const,
      notes: "This fixture contains no independent validation dataset.",
      evidence_block_ids: [methodsBlock],
    },
    universe_coverage: {
      status: "partial" as const,
      rationale: "The map records one unreported source pipeline and one hypothetical alternative; it does not claim an exhaustive analysis universe.",
      omitted_or_unresolved_alternatives: ["Other missing-data strategies and outcome-model choices were not enumerated."],
      evidence_block_ids: [methodsBlock],
    },
  };
}

async function externalAudit(flagged = false): Promise<StudyExternalEvidenceAuditOutput> {
  const doi = "10.1234/recorded.example";
  const originalCore = {
    doi,
    title: "Recorded full-text study",
    identity_status: "provider_reported" as const,
    identity_basis: ["provider_reported_doi" as const],
  };
  const repetitionCore = {
    doi: "10.1234/recorded.replication",
    title: "Recorded replication",
    identity_status: "provider_reported" as const,
    identity_basis: ["provider_reported_doi" as const],
  };
  const relationshipCore = {
    relationship_kind: "replication" as const,
    relation_direction: "original_to_repetition" as const,
    original_identity: {
      ...originalCore,
      identity_hash: createHash("sha256").update(JSON.stringify(originalCore)).digest("hex"),
    },
    repetition_identity: {
      ...repetitionCore,
      identity_hash: createHash("sha256").update(JSON.stringify(repetitionCore)).digest("hex"),
    },
    provider: "forrt" as const,
    provider_record_id: "replication-1",
    provider_reported_outcome: "failed" as const,
    raw_provider_outcome: "failed",
    implementation_match_audit_status: "not_started" as const,
    linked_source_audit_status: "not_started" as const,
    limitations: ["Provider-reported only."],
  };
  const relationship = externalStudyRelationshipSchema.parse({
    ...relationshipCore,
    relationship_hash: createHash("sha256")
      .update(JSON.stringify(relationshipCore))
      .digest("hex"),
  });
  const crossref = okEnvelope<CrossrefPublicationIntegrityData>({
    provider: "crossref",
    recordType: "publication_integrity",
    primaryIdentifier: doi,
    retrievedAt: "2026-08-24T02:00:00.000Z",
    sourceIdentity: {
      canonical_url: `https://doi.org/${doi}`,
      title: "Recorded full-text study",
      authors_or_channel: ["Example"],
    },
    accessStatus: "metadata_only",
    pagination: { exhausted: true },
    returned: 1,
    data: {
      doi,
      record_state: flagged ? "active_retraction_or_withdrawal" : "no_update_marker_found",
      events: [],
      sources_checked: ["crossref"],
    },
  });
  const forrt = okEnvelope<ForrtReplicationLookupData>({
    provider: "forrt",
    recordType: "replication_relationships",
    primaryIdentifier: doi,
    retrievedAt: "2026-08-24T02:01:00.000Z",
    sourceIdentity: { canonical_url: `https://doi.org/${doi}` },
    accessStatus: "metadata_only",
    pagination: { exhausted: true },
    returned: 1,
    limitations: ["Provider-reported relationship."],
    data: {
      doi,
      lookup_status: "records_available",
      relationships: [relationship],
      rejected_relationship_rows: 0,
      coverage_statement: "Provider-scoped FORRT coverage only.",
    },
  });
  return createStudyExternalEvidenceCoordinator({
    protocolManifests: EXTERNAL_PROTOCOLS,
    crossrefConfig: { mailto: "maintainer@example.test" },
    receiptSecret: EXTERNAL_SECRET,
    receiptKeyId: "external-evidence-v1",
    artifactStore: createInMemoryEvidenceArtifactStore({
      now: () => new Date("2026-08-24T02:02:00.000Z"),
    }),
    now: () => new Date("2026-08-24T02:02:00.000Z"),
    providers: {
      crossref: async () => crossref,
      forrt: async () => forrt,
    },
  }).audit({ session_id: EXTERNAL_SESSION_ID, doi });
}

async function externalSubmission(
  output: StudyExternalEvidenceAuditOutput,
): Promise<StudyMethodAuditExternalSubmission> {
  const base = await submission();
  const relationship = output.bundle.replication_relationships[0]!;
  return studyMethodAuditExternalSubmissionSchema.parse({
    ...base,
    domain_findings: base.domain_findings.map((finding) => ({
      ...finding,
      ...(finding.domain === "replication_contradiction_and_evidence_ancestry"
        ? {
            status: "limitation_identified",
            plain_language_finding: "FORRT reported a linked repetition, but its implementation and source result remain unaudited.",
            unresolved_fields: ["implementation match", "linked source audit"],
          }
        : {}),
      external_evidence_references:
        finding.domain === "replication_contradiction_and_evidence_ancestry"
          ? [{
              external_receipt_payload_sha256: output.receipt.receipt_payload_sha256,
              study_identity_hash: output.study_identity.identity_hash,
              provider: "forrt",
              item_kind: "replication_relationship",
              item_hash: relationship.relationship_hash,
            }]
          : [],
    })),
    external_evidence_binding: {
      external_receipt_payload_sha256: output.receipt.receipt_payload_sha256,
      study_identity_hash: output.study_identity.identity_hash,
      bundle_hash: output.bundle.bundle_hash,
    },
  });
}

describe("study-method audit receipts", () => {
  it("requires body evidence for a supported claim on an unconventional PDF", async () => {
    const doi = "10.1234/verified.pdf";
    const index = await extractAuditablePdf({
      doi,
      canonicalUrl: `https://doi.org/${doi}`,
      allowVerifiedPdfBody: true,
      bytes: syntheticPdf(`Synthetic article\nDOI ${doi}\nAbstract\nThe programs were compared.\nKeywords: exercise\n` +
        "Introduction\nThe study assigned the programs and measured each outcome after twelve weeks.\n" +
        "References\nSynthetic bibliography.")
    });
    expect(index?.pdf_body_review).toBe(true);
    if (index === undefined) throw new Error("Missing verified PDF fixture index");
    const front = index.blocks.find((block) => block.section_path.at(-1) === "Front matter")!.block_id;
    const body = index.blocks.find((block) => block.section_path.at(-1) === "Article body")!.block_id;
    const audit = await submission();
    audit.source_primary_identifier = index.source.primary_identifier;
    audit.source_content_sha256 = index.source.content_sha256;
    for (const finding of audit.domain_findings) {
      if (finding.evidence_block_ids.length > 0) finding.evidence_block_ids = [body];
    }
    const claim = audit.claim_capabilities[0]!;
    claim.evidence_block_ids = [front];
    expect(() => validateStudyMethodAudit(index, audit)).toThrow("requires an Article body block");
    claim.evidence_block_ids = [body];
    expect(validateStudyMethodAudit(index, audit).source_content_sha256).toBe(index.source.content_sha256);
  });
  it("binds every audit domain and claim capability to one exact full-text index", async () => {
    const index = await sourceIndex();
    const audit = await submission();

    const receipt = validateStudyMethodAudit(index, audit);

    expect(receipt).toMatchObject({
      receipt_name: "askrigor_study_method_audit",
      receipt_version: "1.0",
      audit_status: "complete_with_unresolved_fields",
      source_primary_identifier: "PMC1234567",
      source_content_sha256: index.source.content_sha256,
      design_label_is_not_reliability_verdict: true,
      source_block_count: index.blocks.length,
      cited_source_block_count: 2
    });
    expect(receipt.domain_findings.map(({ domain }) => domain))
      .toEqual(STUDY_METHOD_AUDIT_DOMAINS);
    expect(receipt.claim_capabilities.map(({ capability }) => capability))
      .toEqual(["can_support", "cannot_support"]);
    expect(receipt.limitations.join(" ")).toContain(
      "not accepted as reliability verdicts"
    );
  });

  it("rejects missing or duplicated method domains", async () => {
    const audit = await submission();
    audit.domain_findings[12] = {
      ...audit.domain_findings[11]!,
      plain_language_finding: "Duplicate domain fixture."
    };

    expect(studyMethodAuditSubmissionSchema.safeParse(audit).success).toBe(false);
  });

  it("rejects source block identifiers not present in the acquired document", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    audit.claim_capabilities[0]!.evidence_block_ids = [
      "jats_999999_aaaaaaaaaaaa"
    ];

    expect(() => validateStudyMethodAudit(index, audit)).toThrow(
      "Study audit cited an unknown source block"
    );
  });

  it("rejects an umbrella treatment label without an exact program", async () => {
    const audit = await submission();
    audit.intervention_program = {
      ...audit.intervention_program,
      name: "exercise",
      components: ["general movement"]
    };

    const parsed = studyMethodAuditSubmissionSchema.safeParse(audit);

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.map(({ message }) => message)).toContain(
        "generic program names require exact components or the literal program not described"
      );
    }
  });

  it("requires separate statements of what a study can and cannot support", async () => {
    const audit = await submission();
    audit.claim_capabilities = audit.claim_capabilities.filter(({ capability }) =>
      capability !== "cannot_support"
    );

    const parsed = studyMethodAuditSubmissionSchema.safeParse(audit);

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.map(({ message }) => message)).toContain(
        "must state at least one explicit non-capability"
      );
    }
  });

  it("binds the ancestry domain to a verified external relationship without inventing a document block", async () => {
    const index = await sourceIndex();
    const output = await externalAudit();
    const audit = await externalSubmission(output);

    const receipt = validateStudyMethodAuditWithExternalEvidence(
      index,
      audit,
      output,
      {
        sessionId: EXTERNAL_SESSION_ID,
        protocolIdentities: output.receipt.protocol_identities,
      },
      EXTERNAL_SECRET,
    );

    expect(receipt).toMatchObject({
      receipt_name: "askrigor_study_method_audit_external",
      external_audit_binding_validated: true,
      cited_external_reference_count: 1,
      cited_source_block_count: 2,
      external_evidence_binding: {
        external_receipt_payload_sha256: output.receipt.receipt_payload_sha256,
        study_identity_hash: output.study_identity.identity_hash,
        bundle_hash: output.bundle.bundle_hash,
      },
    });
    const ancestry = receipt.domain_findings.find(({ domain }) =>
      domain === "replication_contradiction_and_evidence_ancestry"
    )!;
    expect(ancestry.evidence_block_ids).toEqual([]);
    expect(ancestry.external_evidence_references).toHaveLength(1);
    expect(receipt.limitations.join(" ")).toContain("provider assertions remain");
  });

  it("keeps external references out of every non-ancestry domain and preserves public schema strictness", async () => {
    const output = await externalAudit();
    const audit = await externalSubmission(output);
    const reference = audit.domain_findings.at(-1)!.external_evidence_references[0]!;
    audit.domain_findings[0]!.external_evidence_references = [reference];

    expect(studyMethodAuditExternalSubmissionSchema.safeParse(audit).success).toBe(false);
    const base = await submission();
    expect(studyMethodAuditSubmissionSchema.safeParse({
      ...base,
      external_evidence_binding: audit.external_evidence_binding,
    }).success).toBe(false);
  });

  it("rejects unknown external items, fake document blocks, and changed bundle bindings", async () => {
    const index = await sourceIndex();
    const output = await externalAudit();
    const unknown = await externalSubmission(output);
    unknown.domain_findings.at(-1)!.external_evidence_references[0]!.item_hash =
      "f".repeat(64);
    expect(() => validateStudyMethodAuditWithExternalEvidence(
      index,
      unknown,
      output,
      { sessionId: EXTERNAL_SESSION_ID, protocolIdentities: output.receipt.protocol_identities },
      EXTERNAL_SECRET,
    )).toThrow("unknown or mismatched external evidence");

    const fakeBlock = await externalSubmission(output);
    fakeBlock.domain_findings.at(-1)!.evidence_block_ids = [
      "jats_999999_aaaaaaaaaaaa",
    ];
    expect(() => validateStudyMethodAuditWithExternalEvidence(
      index,
      fakeBlock,
      output,
      { sessionId: EXTERNAL_SESSION_ID, protocolIdentities: output.receipt.protocol_identities },
      EXTERNAL_SECRET,
    )).toThrow("unknown source block");

    const wrongBinding = await externalSubmission(output);
    wrongBinding.external_evidence_binding.bundle_hash = "e".repeat(64);
    expect(() => validateStudyMethodAuditWithExternalEvidence(
      index,
      wrongBinding,
      output,
      { sessionId: EXTERNAL_SESSION_ID, protocolIdentities: output.receipt.protocol_identities },
      EXTERNAL_SECRET,
    )).toThrow("binding mismatch");
  });
});

describe("claim-specific publication-integrity audit binding (ARL-0107)", () => {
  it("keeps a substantiated author response and notice with the exact source hash and claim", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const review = integrityAssessment({ source_identifier: audit.source_primary_identifier,
      source_content_sha256: audit.source_content_sha256, assessed_claim: audit.claim_capabilities[0]!.claim });
    audit.publication_integrity_assessments = [review];
    const receipt = validateStudyMethodAudit(index, audit);
    expect(receipt.publication_integrity_assessments).toEqual([review]);
    const baseline = validateStudyMethodAudit(index, await submission());
    expect(receipt.audit_sha256).not.toBe(baseline.audit_sha256);
    for (const bad of [{ source_identifier: "10.0000/another-paper" },
      { source_content_sha256: "f".repeat(64) }, { assessed_claim: "A different claim." }]) {
      expect(() => validateStudyMethodAudit(index, { ...audit,
        publication_integrity_assessments: [{ ...review, ...bad }] })).toThrow();
    }
  });
  it.each(["unresolved", "unusable"] as const)("preserves %s findings without forcing a positive capability", async (use) => {
    const index = await sourceIndex();
    const audit = await submission();
    audit.claim_capabilities[0]!.capability = use === "unusable" ? "cannot_support" : "uncertain";
    audit.publication_integrity_assessments = [integrityAssessment({
      source_identifier: audit.source_primary_identifier, source_content_sha256: audit.source_content_sha256,
      assessed_claim: audit.claim_capabilities[0]!.claim, claim_use: use,
      material_defect: use === "unusable" ? "confirmed_unusable_for_claim" : "unresolved",
    })];
    expect(validateStudyMethodAudit(index, audit).claim_capabilities[0]!.capability)
      .toBe(use === "unusable" ? "cannot_support" : "uncertain");
    audit.claim_capabilities[0]!.capability = "can_support";
    expect(() => validateStudyMethodAudit(index, audit)).toThrow(/contradicts/u);
  });
  it("requires a substantive assessment for a flagged external record and rejects a different status", async () => {
    const index = await sourceIndex();
    const output = await externalAudit(true);
    const audit = await externalSubmission(output);
    const validate = () => validateStudyMethodAuditWithExternalEvidence(index, audit, output,
      { sessionId: EXTERNAL_SESSION_ID, protocolIdentities: output.receipt.protocol_identities }, EXTERNAL_SECRET);
    expect(validate).toThrow(/requires publication_integrity_assessments/u);
    audit.publication_integrity_assessments = [integrityAssessment({
      source_identifier: audit.source_primary_identifier, source_content_sha256: audit.source_content_sha256,
      assessed_claim: audit.claim_capabilities[0]!.claim,
    })];
    expect(validate().publication_integrity_assessments).toHaveLength(1);
    audit.publication_integrity_assessments[0]!.publication_status = "corrected_or_updated";
    expect(validate).toThrow(/different source, version, claim or status/u);
  });
});

describe("partial outcome integrity disposition (ARL-0107)", () => {
  it("keeps an unaffected usable outcome when another corrected outcome is unusable", async () => {
    const audit = await submission();
    audit.claim_capabilities.push({ ...audit.claim_capabilities[0]!, claim: "The second outcome's data were fabricated.",
      capability: "cannot_support" });
    audit.publication_integrity_assessments = [integrityAssessment({
      source_identifier: audit.source_primary_identifier, source_content_sha256: audit.source_content_sha256,
      assessed_claim: audit.claim_capabilities[2]!.claim, publication_status: "corrected_or_updated",
      current_version_status: "corrected", claim_use: "unusable", material_defect: "confirmed_unusable_for_claim",
    })];
    validateStudyMethodAudit(await sourceIndex(), audit);
    expect(publicationIntegrityDisposition(audit)).toEqual({ allUnusable: false, boundedIntegrity: true });
    audit.claim_capabilities[0]!.capability = "cannot_support";
    expect(publicationIntegrityDisposition(audit)).toEqual({ allUnusable: true, boundedIntegrity: true });
  });
});


describe("optional analysis decision map", () => {
  it("returns the validated study map hash and counts without echoing a map at the size limits", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const map = analysisDecisionMap(index.blocks[0]!.block_id, index.blocks[1]!.block_id);
    map.universe_coverage.omitted_or_unresolved_alternatives = Array.from({length: 100}, (_, i) =>
      ("invented alternative " + i + " ").padEnd(500, "x"));
    audit.analysis_decision_map = map;
    const receipt = validateStudyMethodAudit(index, audit);
    const result = { content: [{ type: "text" as const, text: "validated" }],
      structuredContent: { status: "source_linked_study_audit_validated", audit_receipt: receipt } };
    expect(JSON.stringify(result.structuredContent).length).toBeGreaterThan(50_000);
    const compact = compactDecisionMapResult(result);
    expect(compact.structuredContent?.decision_map_summary).toMatchObject({
      scope: "individual_study", sha256: mapHash("sha256").update(JSON.stringify(receipt.analysis_decision_map)).digest("hex"),
      targets: map.targets.length, decision_nodes: map.decision_nodes.length, constraints: map.constraints.length,
      pipelines: map.pipelines.length, results_matrix: map.results_matrix.length,
    });
    expect(compact.structuredContent?.audit_receipt).not.toHaveProperty("analysis_decision_map");
    expect(receipt.analysis_decision_map).toBeDefined();
    expect(clientResultBytes(resultForClient("validate_study_method_audit", compact, false))).toBeLessThan(40_000);
  });

  it("accepts a complete study audit and map through the later input", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const map = analysisDecisionMap(index.blocks[0]!.block_id, index.blocks[1]!.block_id);
    audit.analysis_decision_map = map;
    let received: unknown;
    const operation = withLaterInputs("validate_study_method_audit", studyMethodAuditPublishedActionInputSchema,
      async (input) => {
        received = input.audit;
        return { content: [] };
      });
    const result = await operation.execute({
      document_handle: "aft1_" + "a".repeat(32),
      later_inputs: { audit, findings_save: "off" },
    });
    expect(result.isError).not.toBe(true);
    expect(received).toMatchObject({ analysis_decision_map: map });
  });

  it("compares a reported estimate with a reconstructed estimate only within the same outcome and measure", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    expect(decisionMapResultNote(validateStudyMethodAudit(index, audit))).toBe("");
    const block = index.blocks[0]!.block_id;
    const map = analysisDecisionMap(block, index.blocks[1]!.block_id);
    audit.analysis_decision_map = map;
    expect(decisionMapResultNote(validateStudyMethodAudit(index, audit))).toBe("");
    const primary = map.pipelines[0]!;
    const sensitivity = map.pipelines[1]!;
    primary.pipeline_kind = "reported";
    primary.analyst_provenance = "study_authors";
    primary.coverage_state = "reported_only";
    primary.equivalence_status = "equivalent";
    primary.defensibility = "contested_defensible";
    primary.option_ids = ["analysis-not-described", "minimal-adjustment"];
    map.decision_nodes[0]!.options[0]!.defensibility = "contested_defensible";
    sensitivity.pipeline_kind = "reconstructed";
    sensitivity.coverage_state = "reconstructed_from_report";
    sensitivity.analyst_provenance = "auditor_reconstruction";
    sensitivity.equivalence_status = "equivalent";
    map.results_matrix.forEach((row, i) => {
      row.status = i === 0 ? "reported" : "reconstructed";
      row.outcome = "Fonction à douze semaines";
      row.estimate_value = i === 0 ? 0.18 : -0.05;
      row.evidence_block_ids = [block];
      delete row.failure_reason;
    });
    const note = () => decisionMapResultNote(validateStudyMethodAudit(index, audit));
    expect(note()).toContain("0.18 (row 1)");
    expect(note()).toContain("-0.05 (reconstructed, row 2)");
    expect(note()).toContain("Contested analysis in row 1");
    expect(note()).toContain("answer’s language");
    expect(note()).not.toContain("Fonction");
    const alternative = map.results_matrix[1]!;
    alternative.outcome = "Fonction à vingt semaines";
    expect(note()).toBe("");
    alternative.outcome = map.results_matrix[0]!.outcome;
    alternative.effect_measure = "standardized difference";
    expect(note()).toBe("");
    alternative.effect_measure = map.results_matrix[0]!.effect_measure;
    sensitivity.equivalence_status = "uncertain";
    expect(note()).toBe("");
    sensitivity.equivalence_status = "equivalent";
    sensitivity.defensibility = "unknown";
    expect(note()).toBe("");
    sensitivity.defensibility = "core_defensible";
    alternative.estimate_value = 0.18;
    expect(note()).toBe("");
  });

  it("validates, source-binds and hashes an explicit per-estimand decision map", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);

    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(true);
    const baseline = validateStudyMethodAudit(index, audit);
    const extra = index.blocks.find(({ block_id }) => block_id !== methodsBlock && block_id !== resultsBlock)!;
    map.targets[0]!.evidence_block_ids = [extra.block_id];
    audit.analysis_decision_map = map;

    const receipt = validateStudyMethodAudit(index, audit);

    expect(receipt.analysis_decision_map).toEqual(map);
    expect(receipt.source_block_count).toBe(baseline.source_block_count);
    expect(receipt.cited_source_block_count).toBe(baseline.cited_source_block_count);
    expect(receipt.audit_status).toBe(baseline.audit_status);
    expect(receipt.cited_source_block_count).toBe(2);
    const changed = {
      ...audit,
      analysis_decision_map: {
        ...map,
        universe_coverage: {
          ...map.universe_coverage,
          rationale: "A materially different coverage declaration.",
        },
      },
    };
    expect(validateStudyMethodAudit(index, changed).audit_sha256).not.toBe(receipt.audit_sha256);
  });

  it("rejects decision-map evidence blocks that are not in the acquired source", async () => {
    const index = await sourceIndex();
    const audit = await submission();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);
    map.targets[0]!.evidence_block_ids = ["jats_999999_aaaaaaaaaaaa"];
    audit.analysis_decision_map = map;

    expect(() => validateStudyMethodAudit(index, audit)).toThrow("unknown source block");
  });

  it("rejects individually available options whose combination violates declared dependencies", async () => {
    const index = await sourceIndex();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);
    map.pipelines[1]!.option_ids = ["multiple-imputation", "minimal-adjustment"];
    map.pipelines[1]!.defensibility = "contested_defensible";

    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(false);
  });


  it("requires explicit provenance and all decisions for a core-defensible pipeline", () => {
    const map = analysisDecisionMap("jats_000001_aaaaaaaaaaaa", "jats_000002_bbbbbbbbbbbb");
    const pipeline = map.pipelines[1]!;
    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(true);
    expect(analysisDecisionMapSchema.safeParse({
      ...map, pipelines: [map.pipelines[0], { ...pipeline, analyst_provenance: undefined }],
    }).success).toBe(false);
    expect(analysisDecisionMapSchema.safeParse({
      ...map, pipelines: [{ ...map.pipelines[0], analyst_provenance: undefined }, pipeline],
    }).success).toBe(false);
    pipeline.option_ids = ["baseline-covariates"];
    pipeline.unresolved_decision_ids = ["missing-data"];
    expect(analysisDecisionMapSchema.safeParse(map).error?.issues.map(({ message }) => message))
      .toContain("A core-defensible pipeline must resolve all decisions for its target.");
    pipeline.defensibility = "unknown";
    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(true);
  });

  it("does not classify a pipeline as core-defensible when a selected option is contested", async () => {
    const index = await sourceIndex();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);
    map.decision_nodes[1]!.options[1]!.defensibility = "contested_defensible";
    map.pipelines[1]!.defensibility = "core_defensible";

    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(false);
  });

  it("requires execution provenance before a pipeline can be classified as rerun", async () => {
    const index = await sourceIndex();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);
    const pipeline = map.pipelines[1]!;
    pipeline.pipeline_kind = "rerun";
    pipeline.coverage_state = "rerunnable_from_data_code";
    pipeline.analyst_provenance = "independent_analyst";
    pipeline.analyst_group_id = "rerun-team";
    map.results_matrix[1]!.status = "computed";
    map.results_matrix[1]!.estimate_value = 0.25;
    delete map.results_matrix[1]!.failure_reason;
    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(false);

    pipeline.run_manifest = {
      data_version: "data-sha256:example",
      code_version: "commit:example",
      software_environment: "R 4.x with declared packages",
      executed_at: "2026-12-07T20:00:00.000Z",
      output_locator: "test-output/result.json",
    };
    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(true);
  });


  it("requires interval type so within-pipeline uncertainty is not mislabeled", async () => {
    const index = await sourceIndex();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);
    const raw = structuredClone(map) as unknown as {
      pipelines: Array<Record<string, unknown>>;
      results_matrix: Array<Record<string, unknown>>;
    };
    raw.pipelines[1]!.pipeline_kind = "reported";
    raw.pipelines[1]!.coverage_state = "reported_only";
    raw.pipelines[1]!.analyst_provenance = "unknown";
    raw.results_matrix[1]!.status = "reported";
    raw.results_matrix[1]!.estimate_value = 0.5;
    raw.results_matrix[1]!.evidence_block_ids = [resultsBlock];
    delete raw.results_matrix[1]!.failure_reason;
    raw.results_matrix[1]!.interval = {
      lower: 0.1,
      upper: 0.9,
      level_percent: 95,
    };

    expect(analysisDecisionMapSchema.safeParse(raw).success).toBe(false);
    (raw.results_matrix[1]!.interval as Record<string, unknown>).interval_type = "confidence";
    expect(analysisDecisionMapSchema.safeParse(raw).success).toBe(true);
  });

  it("rejects validation claims when the validation data were used for retuning", async () => {
    const index = await sourceIndex();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);
    map.validation_manifest = {
      ...map.validation_manifest,
      epistemic_phase: "VALIDATION",
      analysis_plan_status: "frozen_before_validation",
      validation_data_independence: "independent",
      validation_used_for_retuning: "yes",
    };

    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(false);
  });


  it("distinguishes independent analyst teams from similar pipelines on the same dataset", async () => {
    const index = await sourceIndex();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);
    const relationship = map.dependence_assessment.pipeline_relationships[0]!;
    relationship.analyst_relationship = "independent_analysts";
    relationship.analyst_relationship_basis = "The two named pipelines are claimed to come from separate analyst teams.";

    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(false);

    map.pipelines[0]!.pipeline_kind = "reported";
    map.pipelines[0]!.coverage_state = "reported_only";
    map.pipelines[0]!.analyst_provenance = "independent_analyst";
    map.pipelines[0]!.analyst_group_id = "team-a";
    map.pipelines[1]!.pipeline_kind = "reported";
    map.pipelines[1]!.coverage_state = "reported_only";
    map.pipelines[1]!.analyst_provenance = "independent_analyst";
    map.pipelines[1]!.analyst_group_id = "team-b";
    map.results_matrix[0]!.status = "reported";
    map.results_matrix[0]!.estimate_text = "reported estimate A";
    map.results_matrix[0]!.evidence_block_ids = [resultsBlock];
    delete map.results_matrix[0]!.failure_reason;
    map.results_matrix[1]!.status = "reported";
    map.results_matrix[1]!.estimate_text = "reported estimate B";
    map.results_matrix[1]!.evidence_block_ids = [resultsBlock];
    delete map.results_matrix[1]!.failure_reason;

    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(true);
  });

  it("requires pairwise dependence references to name real pipelines", async () => {
    const index = await sourceIndex();
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);
    map.dependence_assessment.pipeline_relationships[0]!.pipeline_ids = [
      "reported-analysis-unavailable",
      "missing-pipeline",
    ];

    expect(analysisDecisionMapSchema.safeParse(map).success).toBe(false);
  });

  it("source-binds the decision map in external-evidence study audit receipts too", async () => {
    const index = await sourceIndex();
    const output = await externalAudit(false);
    const audit = await externalSubmission(output);
    const methodsBlock = index.blocks.find(({ section_path }) => section_path.includes("Methods"))!.block_id;
    const resultsBlock = index.blocks.find(({ section_path }) => section_path.includes("Results"))!.block_id;
    const map = analysisDecisionMap(methodsBlock, resultsBlock);
    audit.analysis_decision_map = map;

    const validate = () => validateStudyMethodAuditWithExternalEvidence(
      index,
      audit,
      output,
      { sessionId: EXTERNAL_SESSION_ID, protocolIdentities: output.receipt.protocol_identities },
      EXTERNAL_SECRET,
    );
    expect(validate().analysis_decision_map).toEqual(map);

    audit.analysis_decision_map.targets[0]!.evidence_block_ids = ["jats_999999_aaaaaaaaaaaa"];
    expect(validate).toThrow("unknown source block");
  });

});
