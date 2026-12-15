import { describe, expect, it } from "vitest";
import { publicationIntegrityAssessmentSchema, integrityCapability, assertIntegrityAssessmentBinding } from "@askrigor/contracts";
import { integrityAssessment } from "./helpers/publication-integrity.js";

describe("claim-specific retraction and author-dispute judgments (ARL-0107)", () => {
  it("admits a substantiated rebuttal without removing the publication label", () => {
    const result = publicationIntegrityAssessmentSchema.parse(integrityAssessment());
    expect(result.publication_status).toBe("retracted");
    expect(integrityCapability(result)).toBe("can_support");
    expect(result.author_response.substantive_argument).toContain("ledger");
  });
  it.each(["author_assertion_only", "publication_status_only", "insufficient_evidence"] as const)(
    "%s cannot establish either validity or invalidity", (decision_basis) => {
      for (const claim_use of ["usable_with_limits", "unusable"] as const) {
        const material_defect = claim_use === "unusable" ? "confirmed_unusable_for_claim" : "not_established_for_claim";
        expect(publicationIntegrityAssessmentSchema.safeParse(integrityAssessment({
          decision_basis, claim_use, material_defect,
        })).success).toBe(false);
      }
      const unresolved = publicationIntegrityAssessmentSchema.parse(integrityAssessment({
        decision_basis, claim_use: "unresolved", material_defect: "unresolved",
      }));
      expect(integrityCapability(unresolved)).toBe("uncertain");
    });
  it("requires an independent check before an author's data rebuttal can establish usable evidence", () => {
    const review = integrityAssessment();
    review.independent_evidence.status = "unavailable";
    expect(publicationIntegrityAssessmentSchema.safeParse(review).success).toBe(false);
  });
  it("keeps confirmed fabricated or otherwise unusable data excluded despite a denial", () => {
    const review = integrityAssessment({ material_defect: "confirmed_unusable_for_claim", claim_use: "unusable" });
    review.author_response.substantive_argument = "The authors deny the investigation without supplying data.";
    expect(integrityCapability(publicationIntegrityAssessmentSchema.parse(review))).toBe("cannot_support");
    expect(publicationIntegrityAssessmentSchema.safeParse({ ...review, claim_use: "usable_with_limits" }).success).toBe(false);
  });
  it("keeps administrative withdrawal and republication separate from data invalidity", () => {
    const review = integrityAssessment({
      current_version_status: "republished", decision_basis: "administrative_notice_and_verified_version",
      version_history: "The old version was withdrawn for duplicate publication; the same identified work was republished.",
    });
    review.notice.reason_category = "authorship_or_publication";
    review.notice.reason_and_scope = "The withdrawal notice states the results remain valid and identifies no data defect.";
    review.author_response = { status: "searched_not_found", source_urls: [],
      substantive_argument: "No separate reply was found.", assessment: "No author defense was inferred." };
    review.independent_evidence = { status: "checked", source_urls: ["https://example.test/republished-version"],
      assessment: "The current version and duplication history were checked; this source is counted once." };
    expect(integrityCapability(publicationIntegrityAssessmentSchema.parse(review))).toBe("can_support");
    review.notice.reason_category = "mixed_or_unclear";
    expect(publicationIntegrityAssessmentSchema.safeParse(review).success).toBe(false);
  });
  it("does not turn a corrigendum alone into critical concern", () => {
    const review = integrityAssessment({ publication_status: "corrected_or_updated", current_version_status: "corrected" });
    expect(integrityCapability(publicationIntegrityAssessmentSchema.parse(review))).toBe("can_support");
  });
  it("rejects wrong source, version, claim or recorded status rather than transporting a favorable audit", () => {
    const review = integrityAssessment();
    const expected = { sourceIdentifier: review.source_identifier, sourceContentSha256: review.source_content_sha256,
      claim: review.assessed_claim, publicationStatus: review.publication_status };
    expect(() => assertIntegrityAssessmentBinding(review, expected)).not.toThrow();
    for (const wrong of [{ sourceIdentifier: "10.0000/other" }, { sourceContentSha256: "e".repeat(64) },
      { claim: "A different outcome" }, { publicationStatus: "unknown" }]) {
      expect(() => assertIntegrityAssessmentBinding(review, { ...expected, ...wrong })).toThrow("different source");
    }
  });
});
