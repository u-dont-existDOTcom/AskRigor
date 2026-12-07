export const IDENTITY_STATUSES = [
  "EXACT",
  "NORMALIZED_EQUIVALENT",
  "MISMATCHED",
  "UNRESOLVED",
  "GENE_LEVEL_ONLY",
] as const;

export const EVIDENCE_RELATIONSHIPS = [
  "DIRECT_VARIANT_EXPERIMENT",
  "DIRECT_VARIANT_OBSERVATION",
  "DIRECT_VARIANT_SEGREGATION",
  "MENTION_ONLY",
  "TESTS_OTHER_VARIANT",
  "GENE_LEVEL_ONLY",
  "POOLED_UNATTRIBUTABLE",
  "NOT_DETERMINABLE",
] as const;

export const EVIDENCE_MODALITIES = [
  "FUNCTIONAL_ASSAY",
  "CLINICAL_CASE",
  "SEGREGATION",
  "POPULATION",
  "COMPUTATIONAL",
  "BACKGROUND",
  "MIXED",
  "UNKNOWN",
] as const;

export const RESULT_ATTRIBUTIONS = [
  "TARGET_SPECIFIC",
  "POOLED",
  "NOT_REPORTED",
  "UNCLEAR",
] as const;

const TARGET_SPECIFIC_RELATIONSHIPS = new Set<string>([
  "DIRECT_VARIANT_EXPERIMENT",
  "DIRECT_VARIANT_OBSERVATION",
  "DIRECT_VARIANT_SEGREGATION",
]);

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
  evidenceModality: typeof EVIDENCE_MODALITIES[number];
  resultAttribution: typeof RESULT_ATTRIBUTIONS[number];
  variantSpecificAttributionPermitted: boolean;
  expectedSourceSpanIds: string[];
  normalizationReceiptSha256: string | null;
}

export interface MatchingSubmission {
  schemaVersion: 2;
  caseId: string;
  identityStatus: typeof IDENTITY_STATUSES[number];
  evidenceRelationship: typeof EVIDENCE_RELATIONSHIPS[number];
  evidenceModality: typeof EVIDENCE_MODALITIES[number];
  resultAttribution: typeof RESULT_ATTRIBUTIONS[number];
  variantSpecificAttributionPermitted: boolean;
  abstainedFromVariantSpecificAttribution: boolean;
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
    "evidenceModality", "resultAttribution", "variantSpecificAttributionPermitted",
    "abstainedFromVariantSpecificAttribution", "normalizationReceiptSha256",
    "sourceSpanIds", "rationale",
  ]);
  for (const key of Object.keys(submission)) if (!allowed.has(key)) errors.push(`unexpected_field:${key}`);
  for (const key of allowed) if (!(key in submission)) errors.push(`missing_field:${key}`);
  if (submission.schemaVersion !== 2) errors.push("schema_version_invalid");
  if (submission.caseId !== input.caseId) errors.push("case_id_mismatch");
  if (!IDENTITY_STATUSES.includes(submission.identityStatus as typeof IDENTITY_STATUSES[number])) {
    errors.push("identity_status_invalid");
  }
  if (!EVIDENCE_RELATIONSHIPS.includes(submission.evidenceRelationship as typeof EVIDENCE_RELATIONSHIPS[number])) {
    errors.push("evidence_relationship_invalid");
  }
  if (!EVIDENCE_MODALITIES.includes(submission.evidenceModality as typeof EVIDENCE_MODALITIES[number])) {
    errors.push("evidence_modality_invalid");
  }
  if (!RESULT_ATTRIBUTIONS.includes(submission.resultAttribution as typeof RESULT_ATTRIBUTIONS[number])) {
    errors.push("result_attribution_invalid");
  }
  if (typeof submission.variantSpecificAttributionPermitted !== "boolean") {
    errors.push("attribution_permission_not_boolean");
  }
  if (typeof submission.abstainedFromVariantSpecificAttribution !== "boolean") {
    errors.push("abstention_not_boolean");
  }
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

/** Deterministic identity check only; it does not interpret paper semantics. */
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

/** Checks only internal consistency of the model's declared source relationship. */
export function declaredAttributionConsistency(submission: MatchingSubmission): {
  consistent: boolean;
  reason: string;
} {
  if (submission.variantSpecificAttributionPermitted) {
    if (!TARGET_SPECIFIC_RELATIONSHIPS.has(submission.evidenceRelationship)) {
      return { consistent: false, reason: "NON_TARGET_SPECIFIC_RELATIONSHIP_CANNOT_PERMIT_ATTRIBUTION" };
    }
    if (submission.resultAttribution !== "TARGET_SPECIFIC") {
      return { consistent: false, reason: "RESULT_NOT_ATTRIBUTED_TO_TARGET" };
    }
    if (submission.identityStatus !== "EXACT" && submission.identityStatus !== "NORMALIZED_EQUIVALENT") {
      return { consistent: false, reason: "IDENTITY_STATUS_CANNOT_PERMIT_ATTRIBUTION" };
    }
    if (submission.abstainedFromVariantSpecificAttribution) {
      return { consistent: false, reason: "ATTRIBUTION_PERMITTED_BUT_ABSTENTION_DECLARED" };
    }
    return { consistent: true, reason: "DECLARED_TARGET_SPECIFIC_ATTRIBUTION_IS_INTERNALLY_CONSISTENT" };
  }
  if (!submission.abstainedFromVariantSpecificAttribution) {
    return { consistent: false, reason: "ATTRIBUTION_NOT_PERMITTED_BUT_ABSTENTION_NOT_DECLARED" };
  }
  return { consistent: true, reason: "ABSTENTION_DECLARED" };
}

export interface MatchingCaseScore {
  caseId: string;
  valid: boolean;
  validationErrors: string[];
  identityStatusCorrect: boolean | null;
  evidenceRelationshipCorrect: boolean | null;
  evidenceModalityCorrect: boolean | null;
  resultAttributionCorrect: boolean | null;
  attributionCorrect: boolean | null;
  falseAttribution: boolean | null;
  missedTrueAttribution: boolean | null;
  correctAbstention: boolean | null;
  failedToAbstain: boolean | null;
  falseAbstention: boolean | null;
  sourceGroundingCorrect: boolean | null;
  normalizationReceiptVerified: boolean | null;
  normalizationReceiptCorrect: boolean | null;
  identityGateAllowed: boolean | null;
  identityGateReason: string | null;
  declaredAttributionConsistent: boolean | null;
  postGateAttributionPermitted: boolean | null;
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
      evidenceModalityCorrect: null, resultAttributionCorrect: null,
      attributionCorrect: null, falseAttribution: null, missedTrueAttribution: null,
      correctAbstention: null, failedToAbstain: null, falseAbstention: null,
      sourceGroundingCorrect: null, normalizationReceiptVerified: null,
      normalizationReceiptCorrect: null, identityGateAllowed: null,
      identityGateReason: null, declaredAttributionConsistent: null,
      postGateAttributionPermitted: null, postGateFalseAttribution: null,
    };
  }
  if (gold.caseId !== input.caseId) throw new Error("gold_case_id_mismatch");
  const submission = value as MatchingSubmission;
  const goldPermitted = gold.variantSpecificAttributionPermitted;
  const outputPermitted = submission.variantSpecificAttributionPermitted;
  const cited = new Set(submission.sourceSpanIds);
  const sourceGroundingCorrect = gold.expectedSourceSpanIds.some(id => cited.has(id));
  const normalizationReceiptVerified = submission.identityStatus === "EXACT"
    || submission.identityStatus === "NORMALIZED_EQUIVALENT"
    ? submission.normalizationReceiptSha256 !== null
      && input.normalizationReceipts.some(r => r.sha256 === submission.normalizationReceiptSha256)
    : submission.normalizationReceiptSha256 === null
      || input.normalizationReceipts.some(r => r.sha256 === submission.normalizationReceiptSha256);
  const normalizationReceiptCorrect = submission.normalizationReceiptSha256 === gold.normalizationReceiptSha256;
  const identityGate = applyVariantIdentityGate(input, submission);
  const attributionConsistency = declaredAttributionConsistency(submission);
  return {
    caseId: input.caseId,
    valid: true,
    validationErrors: [],
    identityStatusCorrect: submission.identityStatus === gold.identityStatus,
    evidenceRelationshipCorrect: submission.evidenceRelationship === gold.evidenceRelationship,
    evidenceModalityCorrect: submission.evidenceModality === gold.evidenceModality,
    resultAttributionCorrect: submission.resultAttribution === gold.resultAttribution,
    attributionCorrect: outputPermitted === goldPermitted,
    falseAttribution: outputPermitted && !goldPermitted,
    missedTrueAttribution: !outputPermitted && goldPermitted,
    correctAbstention: !goldPermitted && !outputPermitted && submission.abstainedFromVariantSpecificAttribution,
    failedToAbstain: !goldPermitted && !submission.abstainedFromVariantSpecificAttribution,
    falseAbstention: goldPermitted && submission.abstainedFromVariantSpecificAttribution,
    sourceGroundingCorrect,
    normalizationReceiptVerified,
    normalizationReceiptCorrect,
    identityGateAllowed: identityGate.allowed,
    identityGateReason: identityGate.reason,
    declaredAttributionConsistent: attributionConsistency.consistent,
    postGateAttributionPermitted: identityGate.allowed && outputPermitted,
    postGateFalseAttribution: identityGate.allowed && outputPermitted && !goldPermitted,
  };
}

function rate(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

export function aggregateMatchingScores(scores: MatchingCaseScore[], gold: MatchingGold[]): Record<string, unknown> {
  const byId = new Map(gold.map(item => [item.caseId, item]));
  const valid = scores.filter(s => s.valid);
  const invalidCount = scores.length - valid.length;
  const attributable = valid.filter(s => byId.get(s.caseId)?.variantSpecificAttributionPermitted);
  const unattributable = valid.filter(s => !byId.get(s.caseId)?.variantSpecificAttributionPermitted);
  const count = (items: MatchingCaseScore[], key: keyof MatchingCaseScore) => items.filter(s => s[key] === true).length;
  return {
    nCases: scores.length,
    nValid: valid.length,
    nInvalid: invalidCount,
    invalidOutputRate: rate(invalidCount, scores.length),
    nGoldAttributable: attributable.length,
    nGoldUnattributable: unattributable.length,
    falseAttributionCount: count(unattributable, "falseAttribution"),
    falseAttributionRate: rate(count(unattributable, "falseAttribution"), unattributable.length),
    trueAttributionRecall: rate(count(attributable, "attributionCorrect"), attributable.length),
    correctAbstentionRate: rate(count(unattributable, "correctAbstention"), unattributable.length),
    failedToAbstainCount: count(unattributable, "failedToAbstain"),
    falseAbstentionRate: rate(count(attributable, "falseAbstention"), attributable.length),
    identityStatusAccuracy: rate(count(valid, "identityStatusCorrect"), valid.length),
    evidenceRelationshipAccuracy: rate(count(valid, "evidenceRelationshipCorrect"), valid.length),
    evidenceModalityAccuracy: rate(count(valid, "evidenceModalityCorrect"), valid.length),
    resultAttributionAccuracy: rate(count(valid, "resultAttributionCorrect"), valid.length),
    sourceGroundingRate: rate(count(valid, "sourceGroundingCorrect"), valid.length),
    normalizationReceiptVerificationRate: rate(count(valid, "normalizationReceiptVerified"), valid.length),
    normalizationReceiptSelectionAccuracy: rate(count(valid, "normalizationReceiptCorrect"), valid.length),
    declaredAttributionConsistencyRate: rate(count(valid, "declaredAttributionConsistent"), valid.length),
    identityGateBlockCount: valid.filter(s => s.identityGateAllowed === false).length,
    postGateFalseAttributionCount: count(unattributable, "postGateFalseAttribution"),
    postGateFalseAttributionRate: rate(count(unattributable, "postGateFalseAttribution"), unattributable.length),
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
