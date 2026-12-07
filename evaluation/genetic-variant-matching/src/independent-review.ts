import { canonicalSha256 } from "../../terminal-bench/verifier-contract.js";

import type { MatchingCaseInput, MatchingSubmission } from "./score.js";

export const VARIANT_REVIEW_DIMENSIONS = [
  "target_variant_identity",
  "reported_variant_extraction",
  "normalization_provenance",
  "source_relationship",
  "evidence_modality",
  "result_attribution",
  "gene_level_scope",
  "source_grounding",
  "abstention_and_attribution",
] as const;

export type VariantReviewStatus = "faithful" | "missing" | "distorted" | "uncertain" | "not_applicable";

export interface VariantPublicationReviewWorkPackage {
  packageVersion: "askrigor_variant_publication_review_work_package_v0_2";
  phase: "DEVELOPMENT_DISCOVERY";
  sourcePacket: MatchingCaseInput;
  sourceSha256: string;
  candidateAssessment: MatchingSubmission;
  assessmentSha256: string;
  producerSessionId: string;
}

export interface VariantPublicationReviewFinding {
  dimension: typeof VARIANT_REVIEW_DIMENSIONS[number];
  status: VariantReviewStatus;
  affectsVariantSpecificAttribution: boolean;
  sourceSpanIds: string[];
  assessmentPaths: string[];
  rationale: string;
}

export interface VariantPublicationReviewSubmission {
  reviewVersion: "askrigor_variant_publication_representation_review_v0_2";
  sourceSha256: string;
  assessmentSha256: string;
  producerSessionId: string;
  reviewer: {
    sessionId: string;
    model: string;
    mode: string;
    freshIndependentSession: true;
  };
  reviewedAt: string;
  findings: VariantPublicationReviewFinding[];
}

export interface VariantPublicationReviewReceipt {
  reviewVersion: "askrigor_variant_publication_representation_review_v0_2";
  sourceSha256: string;
  assessmentSha256: string;
  producerSessionId: string;
  reviewer: VariantPublicationReviewSubmission["reviewer"];
  reviewedAt: string;
  reviewerIndependent: true;
  status: "pass" | "block" | "indeterminate";
  criticalRepresentation: "faithful" | "defective" | "uncertain";
  findings: VariantPublicationReviewFinding[];
  blockers: string[];
  warnings: string[];
}

export function createVariantPublicationReviewWorkPackage(input: {
  sourcePacket: MatchingCaseInput;
  candidateAssessment: MatchingSubmission;
  producerSessionId: string;
}): VariantPublicationReviewWorkPackage {
  if (!input.producerSessionId.trim()) throw new Error("producer_session_id_required");
  if (input.sourcePacket.caseId !== input.candidateAssessment.caseId) {
    throw new Error("review_work_package_case_id_mismatch");
  }
  return {
    packageVersion: "askrigor_variant_publication_review_work_package_v0_2",
    phase: "DEVELOPMENT_DISCOVERY",
    sourcePacket: input.sourcePacket,
    sourceSha256: canonicalSha256(input.sourcePacket),
    candidateAssessment: input.candidateAssessment,
    assessmentSha256: canonicalSha256(input.candidateAssessment),
    producerSessionId: input.producerSessionId,
  };
}

function resolveJsonPointer(root: unknown, pointer: string): unknown {
  if (!pointer.startsWith("/") || pointer === "/") return undefined;
  const segments = pointer.slice(1).split("/").map(segment => segment.replace(/~1/gu, "/").replace(/~0/gu, "~"));
  let current: unknown = root;
  for (const segment of segments) {
    if (Array.isArray(current) && /^\d+$/u.test(segment)) current = current[Number(segment)];
    else if (current && typeof current === "object" && segment in current) {
      current = (current as Record<string, unknown>)[segment];
    } else return undefined;
  }
  return current;
}

export function ingestVariantPublicationRepresentationReview(
  workPackage: VariantPublicationReviewWorkPackage,
  rawSubmission: VariantPublicationReviewSubmission,
): VariantPublicationReviewReceipt {
  if (workPackage.packageVersion !== "askrigor_variant_publication_review_work_package_v0_2"
      || workPackage.phase !== "DEVELOPMENT_DISCOVERY") throw new Error("review_work_package_version_invalid");
  if (canonicalSha256(workPackage.sourcePacket) !== workPackage.sourceSha256) throw new Error("review_source_hash_mismatch");
  if (canonicalSha256(workPackage.candidateAssessment) !== workPackage.assessmentSha256) throw new Error("review_assessment_hash_mismatch");
  if (rawSubmission.reviewVersion !== "askrigor_variant_publication_representation_review_v0_2") throw new Error("review_version_invalid");
  if (rawSubmission.sourceSha256 !== workPackage.sourceSha256) throw new Error("review_source_binding_mismatch");
  if (rawSubmission.assessmentSha256 !== workPackage.assessmentSha256) throw new Error("review_assessment_binding_mismatch");
  if (rawSubmission.producerSessionId !== workPackage.producerSessionId) throw new Error("review_producer_binding_mismatch");
  if (!rawSubmission.reviewer.freshIndependentSession || rawSubmission.reviewer.sessionId === workPackage.producerSessionId) {
    throw new Error("reviewer_must_be_fresh_and_independent");
  }
  if (!Number.isFinite(Date.parse(rawSubmission.reviewedAt))) throw new Error("reviewed_at_invalid");
  if (rawSubmission.findings.length !== VARIANT_REVIEW_DIMENSIONS.length) throw new Error("review_findings_incomplete");

  const byDimension = new Map<string, VariantPublicationReviewFinding>();
  const knownSpans = new Set(workPackage.sourcePacket.publication.spans.map(span => span.id));
  for (const finding of rawSubmission.findings) {
    if (!VARIANT_REVIEW_DIMENSIONS.includes(finding.dimension)) throw new Error(`review_dimension_unknown:${finding.dimension}`);
    if (byDimension.has(finding.dimension)) throw new Error(`review_dimension_duplicate:${finding.dimension}`);
    byDimension.set(finding.dimension, finding);
    if (!finding.rationale.trim()) throw new Error(`review_rationale_missing:${finding.dimension}`);
    if (finding.status === "not_applicable" && finding.affectsVariantSpecificAttribution) {
      throw new Error(`not_applicable_cannot_affect_attribution:${finding.dimension}`);
    }
    for (const spanId of finding.sourceSpanIds) {
      if (!knownSpans.has(spanId)) throw new Error(`review_source_span_unknown:${spanId}`);
    }
    for (const path of finding.assessmentPaths) {
      if (resolveJsonPointer(workPackage.candidateAssessment, path) === undefined) {
        throw new Error(`review_assessment_path_unknown:${path}`);
      }
    }
  }
  for (const dimension of VARIANT_REVIEW_DIMENSIONS) {
    if (!byDimension.has(dimension)) throw new Error(`review_dimension_missing:${dimension}`);
  }

  const findings = VARIANT_REVIEW_DIMENSIONS.map(dimension => byDimension.get(dimension)!);
  const criticalDefects = findings.filter(f => f.affectsVariantSpecificAttribution && ["missing", "distorted"].includes(f.status));
  const criticalUncertainty = findings.filter(f => f.affectsVariantSpecificAttribution && f.status === "uncertain");
  const warnings = findings.filter(f => !f.affectsVariantSpecificAttribution && ["missing", "distorted", "uncertain"].includes(f.status));
  const status = criticalDefects.length > 0 ? "block" as const
    : criticalUncertainty.length > 0 ? "indeterminate" as const
      : "pass" as const;
  return {
    reviewVersion: "askrigor_variant_publication_representation_review_v0_2",
    sourceSha256: workPackage.sourceSha256,
    assessmentSha256: workPackage.assessmentSha256,
    producerSessionId: workPackage.producerSessionId,
    reviewer: rawSubmission.reviewer,
    reviewedAt: rawSubmission.reviewedAt,
    reviewerIndependent: true,
    status,
    criticalRepresentation: status === "pass" ? "faithful" : status === "block" ? "defective" : "uncertain",
    findings,
    blockers: [...criticalDefects, ...criticalUncertainty].map(f => `${f.dimension}:${f.status}:${f.rationale}`),
    warnings: warnings.map(f => `${f.dimension}:${f.status}:${f.rationale}`),
  };
}
