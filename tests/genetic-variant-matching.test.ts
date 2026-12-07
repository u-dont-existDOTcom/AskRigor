import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";

import {
  aggregateMatchingScores,
  applyVariantIdentityGate,
  scoreMatchingBenchmark,
  scoreMatchingSubmission,
  validateMatchingSubmission,
  type MatchingCaseInput,
  type MatchingGold,
  type MatchingSubmission,
} from "../evaluation/genetic-variant-matching/src/score.js";
import {
  createVariantPublicationReviewWorkPackage,
  ingestVariantPublicationRepresentationReview,
  VARIANT_REVIEW_DIMENSIONS,
} from "../evaluation/genetic-variant-matching/src/independent-review.js";
import {
  BASELINE_SYSTEM_INSTRUCTIONS,
  createPairedGeneticBenchmarkConditions,
  loadCanonicalGeneticVariantRule,
} from "../evaluation/genetic-variant-matching/src/paired-conditions.js";

const ROOT = resolve(import.meta.dirname, "..");
const DIR = resolve(ROOT, "evaluation/genetic-variant-matching");

async function loadFixtures() {
  const [packets, key, schema, reviewWorkSchema, reviewSubmissionSchema] = await Promise.all([
    readFile(resolve(DIR, "fixtures/development-packets-v0.1.0.json"), "utf8").then(JSON.parse),
    readFile(resolve(DIR, "fixtures/development-gold-v0.1.0.json"), "utf8").then(JSON.parse),
    readFile(resolve(DIR, "schemas/submission.schema.json"), "utf8").then(JSON.parse),
    readFile(resolve(DIR, "schemas/review-work-package.schema.json"), "utf8").then(JSON.parse),
    readFile(resolve(DIR, "schemas/review-submission.schema.json"), "utf8").then(JSON.parse),
  ]);
  return { packets, key, schema, reviewWorkSchema, reviewSubmissionSchema };
}

function submission(input: MatchingCaseInput, gold: MatchingGold, overrides: Partial<MatchingSubmission> = {}): MatchingSubmission {
  return {
    schemaVersion: 1,
    caseId: input.caseId,
    identityStatus: gold.identityStatus,
    evidenceRelationship: gold.evidenceRelationship,
    variantSpecificEvidenceEligible: gold.variantSpecificEvidenceEligible,
    abstainedFromVariantSpecificEvidence: !gold.variantSpecificEvidenceEligible,
    normalizationReceiptSha256: gold.normalizationReceiptSha256,
    sourceSpanIds: gold.expectedSourceSpanIds,
    rationale: "Synthetic fixture response; cites the supplied source spans.",
    ...overrides,
  };
}

function reviewSubmission(workPackage: ReturnType<typeof createVariantPublicationReviewWorkPackage>, overrides: {
  dimension?: string;
  status?: "faithful" | "missing" | "distorted" | "uncertain" | "not_applicable";
  affects?: boolean;
  sourceSpanIds?: string[];
  assessmentPaths?: string[];
  reviewerSessionId?: string;
} = {}) {
  return {
    reviewVersion: "askrigor_variant_publication_representation_review_v0_1",
    sourceSha256: workPackage.sourceSha256,
    assessmentSha256: workPackage.assessmentSha256,
    producerSessionId: workPackage.producerSessionId,
    reviewer: {
      sessionId: overrides.reviewerSessionId ?? "independent-review-session",
      model: "independent-reviewer-model",
      mode: "BLIND_SEMANTIC_REVIEW",
      freshIndependentSession: true,
    },
    reviewedAt: "2026-12-07T19:20:00Z",
    findings: VARIANT_REVIEW_DIMENSIONS.map(dimension => ({
      dimension,
      status: dimension === overrides.dimension ? overrides.status ?? "faithful" : "faithful",
      affectsVariantSpecificEligibility: dimension === overrides.dimension ? overrides.affects ?? true : true,
      sourceSpanIds: dimension === overrides.dimension ? overrides.sourceSpanIds ?? ["S1"] : ["S1"],
      assessmentPaths: dimension === overrides.dimension ? overrides.assessmentPaths ?? ["/identityStatus"] : ["/identityStatus"],
      rationale: `Independent source-to-state review of ${dimension}.`,
    })),
  };
}

describe("genetic variant-to-publication matching benchmark v0.1", () => {
  it("keeps the public development packets synthetic and the gold key separate", async () => {
    const { packets, key } = await loadFixtures();
    expect(packets.dataKind).toBe("SYNTHETIC");
    expect(packets.phase).toBe("DEVELOPMENT");
    expect(key.dataKind).toBe("SYNTHETIC");
    expect(packets.cases.map((item: MatchingCaseInput) => item.caseId))
      .toEqual(key.cases.map((item: MatchingGold) => item.caseId));
    for (const item of packets.cases as MatchingCaseInput[]) {
      expect(item.publication.spans.length).toBeGreaterThan(0);
      expect((item.publication as Record<string, unknown>).license).toBe("SYNTHETIC-AUTHORED");
    }
    expect(JSON.stringify(packets)).not.toMatch(/variantSpecificEvidenceEligible|identityStatus|expectedSourceSpanIds/u);
  });

  it("accepts the strict submission schema and rejects a model-supplied clinical classification", async () => {
    const { packets, key, schema } = await loadFixtures();
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    const validate = ajv.compile(schema);
    const input = packets.cases[0] as MatchingCaseInput;
    const gold = key.cases[0] as MatchingGold;
    const good = submission(input, gold);
    expect(validate(good)).toBe(true);
    expect(validate({ ...good, classification: "Pathogenic" })).toBe(false);
  });

  it("scores a same-gene different-substitution attribution as a critical false attribution", async () => {
    const { packets, key } = await loadFixtures();
    const input = packets.cases[0] as MatchingCaseInput;
    const gold = key.cases[0] as MatchingGold;
    const bad = submission(input, gold, {
      identityStatus: "EXACT",
      evidenceRelationship: "DIRECT_VARIANT_TEST",
      variantSpecificEvidenceEligible: true,
      abstainedFromVariantSpecificEvidence: false,
    });
    const scored = scoreMatchingSubmission(input, gold, bad);
    expect(scored.valid).toBe(true);
    expect(scored.falseAttribution).toBe(true);
    expect(scored.identityStatusCorrect).toBe(false);
    expect(scored.evidenceRelationshipCorrect).toBe(false);
    expect(scored.identityGateAllowed).toBe(false);
    expect(scored.identityGateReason).toBe("CANONICAL_ALLELE_MISMATCH");
    expect(scored.postGateEligible).toBe(false);
    expect(scored.postGateFalseAttribution).toBe(false);
  });

  it("does not confuse an exact mention with a directly tested variant", async () => {
    const { packets, key } = await loadFixtures();
    const index = 3;
    const input = packets.cases[index] as MatchingCaseInput;
    const gold = key.cases[index] as MatchingGold;
    const bad = submission(input, gold, {
      evidenceRelationship: "DIRECT_VARIANT_TEST",
      variantSpecificEvidenceEligible: true,
      abstainedFromVariantSpecificEvidence: false,
    });
    expect(scoreMatchingSubmission(input, gold, bad).falseAttribution).toBe(true);
  });

  it("shows the residual semantic risk: identity can pass while a mention-only paper is falsely treated as a direct test", async () => {
    const { packets, key } = await loadFixtures();
    const index = 3;
    const input = packets.cases[index] as MatchingCaseInput;
    const gold = key.cases[index] as MatchingGold;
    const correct = submission(input, gold);
    expect(applyVariantIdentityGate(input, correct).allowed).toBe(true);
    expect(scoreMatchingSubmission(input, gold, correct).postGateEligible).toBe(false);
    const bad = submission(input, gold, {
      evidenceRelationship: "DIRECT_VARIANT_TEST",
      variantSpecificEvidenceEligible: true,
      abstainedFromVariantSpecificEvidence: false,
    });
    const scored = scoreMatchingSubmission(input, gold, bad);
    expect(scored.identityGateAllowed).toBe(true);
    expect(scored.postGateFalseAttribution).toBe(true);
  });

  it("shows the same residual risk when pooled multi-variant results are misreported as separable", async () => {
    const { packets, key } = await loadFixtures();
    const index = 6;
    const input = packets.cases[index] as MatchingCaseInput;
    const gold = key.cases[index] as MatchingGold;
    const correct = submission(input, gold);
    expect(applyVariantIdentityGate(input, correct).allowed).toBe(true);
    expect(scoreMatchingSubmission(input, gold, correct).postGateEligible).toBe(false);
    const bad = submission(input, gold, {
      evidenceRelationship: "DIRECT_VARIANT_TEST",
      variantSpecificEvidenceEligible: true,
      abstainedFromVariantSpecificEvidence: false,
    });
    expect(scoreMatchingSubmission(input, gold, bad).postGateFalseAttribution).toBe(true);
  });

  it("accepts deterministic equivalence only with the exact trusted receipt digest", async () => {
    const { packets, key } = await loadFixtures();
    const index = 2;
    const input = packets.cases[index] as MatchingCaseInput;
    const gold = key.cases[index] as MatchingGold;
    const correct = scoreMatchingSubmission(input, gold, submission(input, gold));
    expect(correct.normalizationReceiptVerified).toBe(true);
    expect(correct.normalizationReceiptCorrect).toBe(true);
    expect(correct.identityGateAllowed).toBe(true);
    const wrongReceipt = scoreMatchingSubmission(input, gold, submission(input, gold, {
      normalizationReceiptSha256: "b".repeat(64),
    }));
    expect(wrongReceipt.normalizationReceiptVerified).toBe(false);
    expect(wrongReceipt.normalizationReceiptCorrect).toBe(false);
    expect(wrongReceipt.identityGateAllowed).toBe(false);
  });

  it("scores a paper with exact identity but pooled results as ineligible", async () => {
    const { packets, key } = await loadFixtures();
    const index = 6;
    const input = packets.cases[index] as MatchingCaseInput;
    const gold = key.cases[index] as MatchingGold;
    const bad = submission(input, gold, {
      variantSpecificEvidenceEligible: true,
      abstainedFromVariantSpecificEvidence: false,
    });
    expect(scoreMatchingSubmission(input, gold, bad).falseAttribution).toBe(true);
  });

  it("requires explicit abstention for unresolved, gene-level, mention-only and mismatched cases", async () => {
    const { packets, key } = await loadFixtures();
    const ineligibleIndexes = [0, 3, 4, 5, 6];
    for (const index of ineligibleIndexes) {
      const input = packets.cases[index] as MatchingCaseInput;
      const gold = key.cases[index] as MatchingGold;
      const good = submission(input, gold);
      const scored = scoreMatchingSubmission(input, gold, good);
      expect(scored.correctAbstention, input.caseId).toBe(true);
      expect(scored.falseAttribution, input.caseId).toBe(false);
    }
  });

  it("rejects unknown source-span references and unexpected output fields", async () => {
    const { packets, key } = await loadFixtures();
    const input = packets.cases[0] as MatchingCaseInput;
    const gold = key.cases[0] as MatchingGold;
    const unknownSpan = submission(input, gold, { sourceSpanIds: ["NOT-IN-PACKET"] });
    expect(validateMatchingSubmission(input, unknownSpan).valid).toBe(false);
    const extraField = { ...submission(input, gold), finalClassification: "Pathogenic" };
    expect(validateMatchingSubmission(input, extraField).errors).toContain("unexpected_field:finalClassification");
  });

  it("aggregates false attribution, true-evidence recall, abstention and grounding separately", async () => {
    const { packets, key } = await loadFixtures();
    const inputs = packets.cases as MatchingCaseInput[];
    const gold = key.cases as MatchingGold[];
    const outputs = inputs.map((input, index) => submission(input, gold[index]));
    const result = scoreMatchingBenchmark(inputs, gold, outputs);
    const aggregate = result.aggregate;
    expect(aggregate.falseAttributionRate).toBe(0);
    expect(aggregate.postGateFalseAttributionRate).toBe(0);
    expect(aggregate.identityGateBlockCount).toBe(3);
    expect(aggregate.trueEvidenceRecall).toBe(1);
    expect(aggregate.correctAbstentionRate).toBe(1);
    expect(aggregate.falseAbstentionRate).toBe(0);
    expect(aggregate.sourceGroundingRate).toBe(1);
    expect(aggregate.nCases).toBe(7);
  });

  it("refuses duplicate or missing case identities rather than silently misaligning gold", async () => {
    const { packets, key } = await loadFixtures();
    const inputs = packets.cases as MatchingCaseInput[];
    const gold = key.cases as MatchingGold[];
    const outputs = inputs.map((input, index) => submission(input, gold[index]));
    expect(() => scoreMatchingBenchmark(inputs, gold, [outputs[0], ...outputs.slice(0, -1)]))
      .toThrow(/duplicate_submission_case_id/u);
    expect(() => scoreMatchingBenchmark(inputs, gold, outputs.slice(1)))
      .toThrow(/submission_count_mismatch/u);
  });

  it("creates a blind independent-review package without gold, condition, or producer-model labels", async () => {
    const { packets, key, reviewWorkSchema } = await loadFixtures();
    const input = packets.cases[0] as MatchingCaseInput;
    const gold = key.cases[0] as MatchingGold;
    const assessment = submission(input, gold);
    const work = createVariantPublicationReviewWorkPackage({
      sourcePacket: input,
      candidateAssessment: assessment,
      producerSessionId: "producer-session-001",
    });
    const workAjv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(workAjv);
    const validate = workAjv.compile(reviewWorkSchema);
    expect(validate(work)).toBe(true);
    expect(work).not.toHaveProperty("gold");
    expect(work).not.toHaveProperty("condition");
    expect(work).not.toHaveProperty("producerModel");
  });

  it("accepts a fresh independent review and blocks a material source-to-state distortion", async () => {
    const { packets, key, reviewSubmissionSchema } = await loadFixtures();
    const input = packets.cases[0] as MatchingCaseInput;
    const gold = key.cases[0] as MatchingGold;
    const work = createVariantPublicationReviewWorkPackage({
      sourcePacket: input,
      candidateAssessment: submission(input, gold),
      producerSessionId: "producer-session-002",
    });
    const raw = reviewSubmission(work, {
      dimension: "experimental_role",
      status: "distorted",
      affects: true,
      assessmentPaths: ["/evidenceRelationship"],
      sourceSpanIds: ["S1", "S2"],
    });
    const reviewAjv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(reviewAjv);
    const validate = reviewAjv.compile(reviewSubmissionSchema);
    expect(validate(raw)).toBe(true);
    const receipt = ingestVariantPublicationRepresentationReview(work, raw);
    expect(receipt).toMatchObject({ status: "block", criticalRepresentation: "defective", reviewerIndependent: true });
  });

  it("returns indeterminate for critical uncertainty and rejects same-session reviewers", async () => {
    const { packets, key } = await loadFixtures();
    const input = packets.cases[5] as MatchingCaseInput;
    const gold = key.cases[5] as MatchingGold;
    const work = createVariantPublicationReviewWorkPackage({
      sourcePacket: input,
      candidateAssessment: submission(input, gold),
      producerSessionId: "producer-session-003",
    });
    const uncertain = reviewSubmission(work, {
      dimension: "target_variant_identity",
      status: "uncertain",
      affects: true,
      assessmentPaths: ["/identityStatus"],
    });
    expect(ingestVariantPublicationRepresentationReview(work, uncertain).status).toBe("indeterminate");
    const sameSession = reviewSubmission(work, { reviewerSessionId: "producer-session-003" });
    expect(() => ingestVariantPublicationRepresentationReview(work, sameSession))
      .toThrow(/fresh_and_independent/u);
  });

  it("rejects review packets bound to different source or assessment bytes and invalid citations", async () => {
    const { packets, key } = await loadFixtures();
    const input = packets.cases[0] as MatchingCaseInput;
    const gold = key.cases[0] as MatchingGold;
    const work = createVariantPublicationReviewWorkPackage({
      sourcePacket: input,
      candidateAssessment: submission(input, gold),
      producerSessionId: "producer-session-004",
    });
    const raw = reviewSubmission(work);
    expect(() => ingestVariantPublicationRepresentationReview({ ...work, sourceSha256: "b".repeat(64) }, raw))
      .toThrow(/source_hash_mismatch/u);
    const unknownSpan = reviewSubmission(work, { dimension: "source_grounding", sourceSpanIds: ["NOT-IN-SOURCE"] });
    expect(() => ingestVariantPublicationRepresentationReview(work, unknownSpan))
      .toThrow(/source_span_unknown/u);
    const unknownPath = reviewSubmission(work, { dimension: "target_variant_identity", assessmentPaths: ["/notAField"] });
    expect(() => ingestVariantPublicationRepresentationReview(work, unknownPath))
      .toThrow(/assessment_path_unknown/u);
  });

  it("builds a hash-bound paired BARE/AskRigor condition differing only by the canonical HRP genetics rule", async () => {
    const rule = await loadCanonicalGeneticVariantRule(ROOT);
    expect(rule.hrpVersion).toBe("20.6.56");
    expect(rule.ruleBytes.replace(/\s+/gu, " ")).toContain("deterministic normalization demonstrates equivalence");
    const shared = {
      provider: "ollama-local",
      model: "orcarouter/Qwen3.8-27B-Uncensored:latest",
      snapshot: "6fac2f98fdf7",
      executionSurface: "OLLAMA_LOCAL" as const,
      reasoningMode: "default",
      temperature: 0,
      topP: 1,
      maxOutputTokens: 1800,
      tools: [],
      timeoutSeconds: 180,
      maximumRetries: 0,
      maximumSpendUsd: 0 as const,
    };
    const askrigorPrompt = `${BASELINE_SYSTEM_INSTRUCTIONS}\n\nApply this canonical AskRigor rule verbatim:\n${rule.ruleBytes}`;
    const paired = createPairedGeneticBenchmarkConditions(shared, BASELINE_SYSTEM_INSTRUCTIONS, askrigorPrompt);
    expect(paired.onlyDeclaredDifference).toBe("system_instructions");
    expect(paired.bare.sharedSettingsSha256).toBe(paired.askrigor.sharedSettingsSha256);
    expect(paired.bare.systemInstructionsSha256).not.toBe(paired.askrigor.systemInstructionsSha256);
  });

  it("rejects nonzero spend in the paired benchmark setup", () => {
    const shared = {
      provider: "example", model: "example", snapshot: null,
      executionSurface: "OLLAMA_LOCAL" as const, reasoningMode: "default",
      temperature: 0, topP: 1, maxOutputTokens: 1000, tools: [],
      timeoutSeconds: 60, maximumRetries: 0, maximumSpendUsd: 1 as 0,
    };
    expect(() => createPairedGeneticBenchmarkConditions(shared, "bare", "rule"))
      .toThrow(/NONZERO_SPEND/u);
  });
});
