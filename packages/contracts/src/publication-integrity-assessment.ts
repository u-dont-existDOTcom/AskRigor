import { z } from "zod";

/**
 * A reviewer-authored, claim-specific assessment, not a classifier of prose.
 * Shape/binding validation does not prove that the notice, reply or judgment is correct.
 * Optional at legacy boundaries; omission never means an integrity concern was resolved.
 */
const text = (max: number) => z.string().trim().min(1).max(max);
const urls = z.array(z.string().url().max(2_000)).max(12);
export const publicationIntegrityAssessmentSchema = z.object({
  source_identifier: text(2_048),
  source_content_sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  assessed_claim: text(2_000),
  publication_status: z.enum([
    "retracted", "expression_of_concern", "corrected_or_updated", "reinstated", "unknown",
  ]),
  current_version_status: z.enum(["published", "corrected", "republished", "reinstated", "withdrawn", "retracted", "uncertain"]),
  status_checked_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
  version_history: text(2_000),
  notice: z.object({
    status: z.enum(["read", "unavailable", "searched_not_found"]),
    source_urls: urls,
    reason_category: z.enum(["data_or_analysis", "ethics_or_procedure", "authorship_or_publication", "mixed_or_unclear"]),
    reason_and_scope: text(2_000),
  }).strict(),
  author_response: z.object({
    status: z.enum(["read", "unavailable", "searched_not_found"]),
    source_urls: urls,
    substantive_argument: text(2_000),
    assessment: text(2_000),
  }).strict(),
  independent_evidence: z.object({
    status: z.enum(["checked", "unavailable", "searched_not_found"]),
    source_urls: urls,
    // May include an independently reproducible check of the original data/methods, not only another trial.
    assessment: text(2_000),
  }).strict(),
  material_defect: z.enum(["not_established_for_claim", "unresolved", "confirmed_unusable_for_claim"]),
  decision_basis: z.enum([
    "audited_data_or_methods", "administrative_notice_and_verified_version",
    "author_assertion_only", "publication_status_only", "insufficient_evidence",
  ]),
  claim_use: z.enum(["usable_with_limits", "unresolved", "unusable"]),
  rationale: text(2_000),
  limitations: z.array(text(1_000)).min(1).max(12),
}).strict().superRefine((review, context) => {
  const issue = (path: string, message: string) => context.addIssue({ code: "custom", path: [path], message });
  for (const key of ["notice", "author_response", "independent_evidence"] as const) {
    const item = review[key];
    if ((item.status === "read" || item.status === "checked") && item.source_urls.length === 0)
      issue(key, "A claimed reading or independent check names its sources.");
  }
  const unexaminedBasis = ["author_assertion_only", "publication_status_only", "insufficient_evidence"]
    .includes(review.decision_basis);
  if (unexaminedBasis && review.claim_use !== "unresolved")
    issue("claim_use", "Publication status, an author's assertion or insufficient evidence alone leaves usability unresolved.");
  if (review.material_defect === "confirmed_unusable_for_claim" && review.claim_use !== "unusable")
    issue("claim_use", "Confirmed fabricated or otherwise unusable data cannot support this claim.");
  if (review.claim_use === "unusable" && review.material_defect !== "confirmed_unusable_for_claim")
    issue("material_defect", "Exclusion requires an identified defect that makes the evidence unusable for this claim.");
  if (review.material_defect === "unresolved" && review.claim_use !== "unresolved")
    issue("claim_use", "An unresolved material defect cannot be treated as resolved.");
  if (review.claim_use === "usable_with_limits") {
    if (review.material_defect !== "not_established_for_claim")
      issue("material_defect", "Usable evidence needs an explicit assessment of material defects for the exact claim.");
    if (review.notice.status !== "read")
      issue("notice", "Read the notice and affected version before treating a flagged claim as usable.");
    if (review.decision_basis === "audited_data_or_methods" && review.independent_evidence.status !== "checked")
      issue("independent_evidence", "An author denial alone does not resolve a data or method dispute; independently check it.");
    if (review.decision_basis === "administrative_notice_and_verified_version" &&
        !["ethics_or_procedure", "authorship_or_publication"].includes(review.notice.reason_category))
      issue("decision_basis", "A data, analysis or unclear concern cannot be cleared as an administrative notice.");
  }
});
export type PublicationIntegrityAssessment = z.output<typeof publicationIntegrityAssessmentSchema>;

export function integrityCapability(review: PublicationIntegrityAssessment): "can_support" | "uncertain" | "cannot_support" {
  return review.claim_use === "usable_with_limits" ? "can_support"
    : review.claim_use === "unusable" ? "cannot_support" : "uncertain";
}

export function assertIntegrityAssessmentBinding(
  review: PublicationIntegrityAssessment,
  expected: { sourceIdentifier?: string; sourceContentSha256?: string; claim: string; publicationStatus?: string },
): void {
  if ((expected.sourceIdentifier !== undefined && review.source_identifier !== expected.sourceIdentifier) ||
      (expected.sourceContentSha256 !== undefined && review.source_content_sha256 !== expected.sourceContentSha256) ||
      review.assessed_claim !== expected.claim ||
      (expected.publicationStatus !== undefined && review.publication_status !== expected.publicationStatus)) {
    throw new Error("Publication-integrity assessment is bound to a different source, version, claim or status.");
  }
}
