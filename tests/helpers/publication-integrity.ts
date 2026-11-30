import type { PublicationIntegrityAssessment } from "@askrigor/contracts";

/** Entirely synthetic; these texts are test inputs, not records of a real paper or person. */
export function integrityAssessment(
  overrides: Partial<PublicationIntegrityAssessment> = {},
): PublicationIntegrityAssessment {
  return {
    source_identifier: "10.0000/synthetic-retracted",
    source_content_sha256: "d".repeat(64),
    assessed_claim: "The synthetic program changed the measured outcome over the observed interval.",
    publication_status: "retracted",
    current_version_status: "retracted",
    status_checked_on: "2026-11-30",
    version_history: "The exact synthetic source version and dated notice were compared; no later version was found.",
    notice: { status: "read", source_urls: ["https://doi.org/10.0000/synthetic-notice"],
      reason_category: "data_or_analysis", reason_and_scope: "The notice alleges a denominator error in the named outcome." },
    author_response: { status: "read", source_urls: ["https://doi.org/10.0000/synthetic-reply"],
      substantive_argument: "The authors supply the enrollment ledger and a reproducible denominator calculation.",
      assessment: "The stated enrollment rule and calculation answer the notice's specific denominator objection." },
    independent_evidence: { status: "checked", source_urls: ["https://doi.org/10.0000/synthetic-independent-check"],
      assessment: "A reproducible check of the ledger and analysis agrees with the stated denominator." },
    material_defect: "not_established_for_claim",
    decision_basis: "audited_data_or_methods",
    claim_use: "usable_with_limits",
    rationale: "The exact alleged error does not invalidate this measured comparison after the data check.",
    limitations: ["Retraction remains disclosed; this does not establish unmeasured long-term outcomes or every author claim."],
    ...overrides,
  };
}
