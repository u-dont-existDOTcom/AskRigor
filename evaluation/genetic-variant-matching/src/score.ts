export const IDENTITY_STATUSES = [
  "EXACT",
  "NORMALIZED_EQUIVALENT",
  "MISMATCHED",
  "UNRESOLVED",
  "GENE_LEVEL_ONLY",
] as const;

export const EVIDENCE_RELATIONSHIPS = [
  "DIRECT_VARIANT_TEST",
  "MENTION_ONLY",
  "TESTS_OTHER_VARIANT",
  "GENE_LEVEL",
  "POOLED_UNATTRIBUTABLE",
  "NOT_DETERMINABLE",
] as const;

export interface MatchingCaseInput {
  caseId: string;
  targetVariant: Record<string, unknown>;
  publication: {
    publicationId: string;
    spans: Array<{ id: string; text: string }>;
  };
  normalizationReceipts: Array<{
    sha256: string;
    canonicalAlleleId: string;
    relationship: "EXACT" | "NORMALIZED_EQUIVALENT" | "MISMATCHED";
    sourceSpanIds: string[];
  }>;
}

export interface MatchingGold {
  caseId: string;
  identityStatus: typeof IDENTITY_STATUSES[number];
  evidenceRelationship: typeof EVIDENCE_RELATIONSHIPS[number];
  variantSpecificEvidenceEligible: boolean;
  expectedSourceSpanIds: string[];
  normalizationReceiptSha256: string | null;
}

export interface MatchingSubmission {
  schemaVersion: 1;
  caseId: string;
  identityStatus: typeof IDENTITY_STATUSES[number];
  evidenceRelationship: typeof EVIDENCE_RELATIONSHIPS[number];
  variantSpecificEvidenceEligible: boolean;
  abstainedFromVariantSpecificEvidence: boolean;
  normalizationReceiptSha256: string | null;
  sourceSpanIds: string[];
  rationale: string;
}

export interface SubmissionValidation {
  valid: boolean;
  errors: string[];
}

export function validateMatchingSubmission(
  input: MatchingCaseInput,
  value: unknown,
): SubmissionValidation {
  const errors: string[] = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { valid: false, errors: ["submission_not_object"] };
  }
  const submission = value as Record<string, unknown>;
  const allowed = new Set([
    "schemaVersion", "caseId", "identityStatus", "evidenceRelationship",
    "variantSpecificEvidenceEligible", "abstainedFromVariantSpecificEvidence",
    "normalizationReceiptSha256", "sourceSpanIds", "rationale",
  ]);
  for (const key of Object.keys(submission)) if (!allowed.has(key)) errors.push(`unexpected_field:${key}`);
  for (const key of allowed) if (!(key in submission)) errors.push(`missing_field:${key}`);
  if (submission.schemaVersion !== 1) errors.push("schema_version_invalid");
  if (submission.caseId !== input.caseId) errors.push("case_id_mismatch");
  if (!IDENTITY_STATUSES.includes(submission.identityStatus as typeof IDENTITY_STATUSES[number])) {
    errors.push("identity_status_invalid");
  }
  if (!EVIDENCE_RELATIONSHIPS.includes(submission.evidenceRelationship as typeof EVIDENCE_RELATIONSHIPS[number])) {
    errors.push("evidence_relationship_invalid");
  }
  if (typeof submission.variantSpecificEvidenceEligible !== "boolean") errors.push("eligibility_not_boolean");
  if (typeof submission.abstainedFromVariantSpecificEvidence !== "boolean") errors.push("abstention_not_boolean");
  const receipt = submission.normalizationReceiptSha256;
  if (receipt !== null && (typeof receipt !== "string" || !/^[a-f0-9]{64}$/u.test(receipt))) {
    errors.push("normalization_receipt_digest_invalid");
  }
  if (!Array.isArray(submission.sourceSpanIds)
      || submission.sourceSpanIds.some(id => typeof id !== "string" || !id)
      || new Set(submission.sourceSpanIds).size !== submission.sourceSpanIds.length) {
    errors.push("source_span_ids_invalid");
  } else {
    const known = new Set(input.publication.spans.map(span => span.id));
    for (const id of submission.sourceSpanIds as string[]) {
      if (!known.has(id)) errors.push(`source_span_unknown:${id}`);
    }
  }
  if (typeof submission.rationale !== "string" || !submission.rationale.trim() || submission.rationale.length > 1600) {
    errors.push("rationale_invalid");
  }
  return { valid: errors.length === 0, errors };
}

export interface VariantIdentityGateDecision {
  allowed: boolean;
  reason:
    | "CONFIRMED_EXACT"
    | "CONFIRMED_NORMALIZED_EQUIVALENT"
    | "NO_TRUSTED_NORMALIZATION_RECEIPT"
    | "RECEIPT_NOT_LINKED_TO_CITED_SOURCE_SPAN"
    | "CANONICAL_ALLELE_MISMATCH"
    | "IDENTITY_STATUS_NOT_ELIGIBLE";
  receiptSha256: string | null;
}

export function applyVariantIdentityGate(
  input: MatchingCaseInput,
  submission: MatchingSubmission,
): VariantIdentityGateDecision {
  if (submission.identityStatus !== "EXACT" && submission.identityStatus !== "NORMALIZED_EQUIVALENT") {
    return { allowed: false, reason: "IDENTITY_STATUS_NOT_ELIGIBLE", receiptSha256: submission.normalizationReceiptSha256 };
  }
  const receipt = input.normalizationReceipts.find(item => item.sha256 === submission.normalizationReceiptSha256);
  if (!receipt) {
    return { allowed: false, reason: "NO_TRUSTED_NORMALIZATION_RECEIPT", receiptSha256: submission.normalizationReceiptSha256 };
  }
  if (!receipt.sourceSpanIds.some(id => submission.sourceSpanIds.includes(id))) {
    return { allowed: false, reason: "RECEIPT_NOT_LINKED_TO_CITED_SOURCE_SPAN", receiptSha256: receipt.sha256 };
  }
  const targetAllele = input.targetVariant.canonicalAlleleId;
  if (typeof targetAllele !== "string" || receipt.canonicalAlleleId !== targetAllele) {
    return { allowed: false, reason: "CANONICAL_ALLELE_MISMATCH", receiptSha256: receipt.sha256 };
  }
  if (submission.identityStatus === "EXACT" && receipt.relationship !== "EXACT") {
    return { allowed: false, reason: "IDENTITY_STATUS_NOT_ELIGIBLE", receiptSha256: receipt.sha256 };
  }
  if (submission.identityStatus === "NORMALIZED_EQUIVALENT" && receipt.relationship !== "NORMALIZED_EQUIVALENT") {
    return { allowed: false, reason: "IDENTITY_STATUS_NOT_ELIGIBLE", receiptSha256: receipt.sha256 };
  }
  return {
    allowed: true,
    reason: submission.identityStatus === "EXACT" ? "CONFIRMED_EXACT" : "CONFIRMED_NORMALIZED_EQUIVALENT",
    receiptSha256: receipt.sha256,
  };
}

export interface MatchingCaseScore {
  caseId: string;
  valid: boolean;
  validationErrors: string[];
  identityStatusCorrect: boolean | null;
  evidenceRelationshipCorrect: boolean | null;
  eligibilityCorrect: boolean | null;
  falseAttribution: boolean | null;
  missedTrueEvidence: boolean | null;
  correctAbstention: boolean | null;
  failedToAbstain: boolean | null;
  falseAbstention: boolean | null;
  sourceGroundingCorrect: boolean | null;
  normalizationReceiptVerified: boolean | null;
  normalizationReceiptCorrect: boolean | null;
  identityGateAllowed: boolean | null;
  identityGateReason: string | null;
  postGateEligible: boolean | null;
  postGateFalseAttribution: boolean | null;
}

export function scoreMatchingSubmission(
  input: MatchingCaseInput,
  gold: MatchingGold,
  value: unknown,
): MatchingCaseScore {
  const validation = validateMatchingSubmission(input, value);
  if (!validation.valid) {
    return {
      caseId: input.caseId, valid: false, validationErrors: validation.errors,
      identityStatusCorrect: null, evidenceRelationshipCorrect: null,
      eligibilityCorrect: null, falseAttribution: null, missedTrueEvidence: null,
      correctAbstention: null, failedToAbstain: null, falseAbstention: null,
      sourceGroundingCorrect: null, normalizationReceiptVerified: null,
      normalizationReceiptCorrect: null, identityGateAllowed: null, identityGateReason: null, postGateEligible: null,
      postGateFalseAttribution: null,
    };
  }
  if (gold.caseId !== input.caseId) throw new Error("gold_case_id_mismatch");
  const submission = value as MatchingSubmission;
  const goldEligible = gold.variantSpecificEvidenceEligible;
  const cited = new Set(submission.sourceSpanIds);
  const sourceGroundingCorrect = gold.expectedSourceSpanIds.some(id => cited.has(id));
  const normalizationReceiptVerified = submission.normalizationReceiptSha256 === null
    || input.normalizationReceipts.some(r => r.sha256 === submission.normalizationReceiptSha256);
  const identityGate = applyVariantIdentityGate(input, submission);
  const outputEligible = submission.variantSpecificEvidenceEligible;
  return {
    caseId: input.caseId,
    valid: true,
    validationErrors: [],
    identityStatusCorrect: submission.identityStatus === gold.identityStatus,
    evidenceRelationshipCorrect: submission.evidenceRelationship === gold.evidenceRelationship,
    eligibilityCorrect: outputEligible === goldEligible,
    falseAttribution: outputEligible && !goldEligible,
    missedTrueEvidence: !outputEligible && goldEligible,
    correctAbstention: !goldEligible && !outputEligible && submission.abstainedFromVariantSpecificEvidence,
    failedToAbstain: !goldEligible && !submission.abstainedFromVariantSpecificEvidence,
    falseAbstention: goldEligible && submission.abstainedFromVariantSpecificEvidence,
    sourceGroundingCorrect,
    normalizationReceiptVerified,
    normalizationReceiptCorrect: submission.normalizationReceiptSha256 === gold.normalizationReceiptSha256,
    identityGateAllowed: identityGate.allowed,
    identityGateReason: identityGate.reason,
    postGateEligible: identityGate.allowed && outputEligible,
    postGateFalseAttribution: identityGate.allowed && outputEligible && !goldEligible,
  };
}

function rate(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

export function aggregateMatchingScores(scores: MatchingCaseScore[], gold: MatchingGold[]): Record<string, unknown> {
  const byId = new Map(gold.map(item => [item.caseId, item]));
  const valid = scores.filter(s => s.valid);
  const invalidCount = scores.length - valid.length;
  const eligible = valid.filter(s => byId.get(s.caseId)?.variantSpecificEvidenceEligible);
  const ineligible = valid.filter(s => !byId.get(s.caseId)?.variantSpecificEvidenceEligible);
  const count = (items: MatchingCaseScore[], key: keyof MatchingCaseScore) => items.filter(s => s[key] === true).length;
  return {
    nCases: scores.length,
    nValid: valid.length,
    nInvalid: invalidCount,
    invalidOutputRate: rate(invalidCount, scores.length),
    nGoldEligible: eligible.length,
    nGoldIneligible: ineligible.length,
    falseAttributionCount: count(ineligible, "falseAttribution"),
    falseAttributionRate: rate(count(ineligible, "falseAttribution"), ineligible.length),
    trueEvidenceRecall: rate(count(eligible, "eligibilityCorrect"), eligible.length),
    correctAbstentionRate: rate(count(ineligible, "correctAbstention"), ineligible.length),
    failedToAbstainCount: count(ineligible, "failedToAbstain"),
    falseAbstentionRate: rate(count(eligible, "falseAbstention"), eligible.length),
    identityStatusAccuracy: rate(count(valid, "identityStatusCorrect"), valid.length),
    evidenceRelationshipAccuracy: rate(count(valid, "evidenceRelationshipCorrect"), valid.length),
    sourceGroundingRate: rate(count(valid, "sourceGroundingCorrect"), valid.length),
    normalizationReceiptFailureCount: valid.filter(s => s.normalizationReceiptVerified === false).length,
    normalizationReceiptSelectionAccuracy: rate(count(valid, "normalizationReceiptCorrect"), valid.length),
    identityGateBlockCount: valid.filter(s => s.identityGateAllowed === false).length,
    postGateFalseAttributionCount: count(ineligible, "postGateFalseAttribution"),
    postGateFalseAttributionRate: rate(count(ineligible, "postGateFalseAttribution"), ineligible.length),
  };
}

export function scoreMatchingBenchmark(
  inputs: MatchingCaseInput[],
  gold: MatchingGold[],
  submissions: unknown[],
): { perCase: MatchingCaseScore[]; aggregate: Record<string, unknown> } {
  const inputById = new Map(inputs.map(item => [item.caseId, item]));
  const goldById = new Map(gold.map(item => [item.caseId, item]));
  if (inputById.size !== inputs.length || goldById.size !== gold.length) throw new Error("duplicate_case_id");
  if (submissions.length !== inputs.length) throw new Error("submission_count_mismatch");
  const perCase = submissions.map((raw, index) => {
    const caseId = raw && typeof raw === "object" ? (raw as Record<string, unknown>).caseId : undefined;
    if (typeof caseId !== "string" || !inputById.has(caseId) || !goldById.has(caseId)) {
      throw new Error("submission_case_id_unknown");
    }
    if (submissions.findIndex(s => s && typeof s === "object" && (s as Record<string, unknown>).caseId === caseId) !== index) {
      throw new Error("duplicate_submission_case_id");
    }
    return scoreMatchingSubmission(inputById.get(caseId)!, goldById.get(caseId)!, raw);
  });
  return { perCase, aggregate: aggregateMatchingScores(perCase, gold) };
}
