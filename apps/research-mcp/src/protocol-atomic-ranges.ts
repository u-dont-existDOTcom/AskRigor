import { createHash } from "node:crypto";
import { protocolNamedElements, protocolRuleMenu, protocolTextPage, type ProtocolName, type ProtocolSection } from "@askrigor/protocol";

/**
 * Some canonical XML sections are prose rather than named child elements.
 * These labels expose contiguous, complete source clauses, not new or rewritten
 * instructions. Both anchors are resolved inside the canonical parent on every
 * snapshot. If a source revision removes an anchor, do not guess a new range.
 * Ordinary full and legacy loads continue to use the untouched publication
 * sections; the aliases are only added by the relevant-delivery projection.
 */
interface Slice {
  name: string;
  parent: string;
  start: string;
  end: string;
  inclusive?: boolean;
}

const chain = (parent: string, entries: readonly (readonly [string, string])[], end: string): Slice[] =>
  entries.map(([name, start], i) => ({ name, parent, start, end: entries[i + 1]?.[1] ?? end }));

const UNIVERSAL: Slice[] = [
  ...chain("point_of_generation_checks", [
    ["CheckTaskModeIntegration", "Task-mode integration check:"],
    ["CheckRecommendationPreflight", "Recommendation-preflight check:"],
    ["CheckInterviewEvidence", "Interview-evidence check:"],
    ["CheckHeuristicAttractor", "Heuristic-attractor check:"],
    ["CheckEpistemicPhase", "Epistemic-phase check:"],
    ["CheckReinvention", "Reinvention check:"],
    ["CheckWholeArgument", "Whole-argument reconstruction check:"],
    ["CheckPremiseIntegrity", "Premise-integrity check:"],
    ["CheckEvidenceDirection", "Evidence-direction check:"],
    ["CheckSpecificity", "Specificity check:"],
    ["CheckLongitudinalEvidence", "Longitudinal-evidence check:"],
    ["CheckTargetPreservation", "Target-preservation check:"],
    ["CheckPredicateAlignment", "Claim-scope / predicate-alignment check:"],
    ["CheckNormalityBaseRate", "Normality/base-rate check:"],
    ["CheckStrategySwitch", "Strategy-switch check:"],
    ["CheckApplicableGenerationTiming", "These checks should run before producing the answer"],
    ["CheckTaskSpecification", "Task-specification check:"],
    ["CheckForwardMotion", "Forward-motion check:"],
    ["CheckSelfResolution", "Self-resolution check:"],
    ["CheckUserEffortAutomation", "User-effort and automation check:"],
    ["CheckReturnArtifactClosure", "Return-artifact closure check:"],
    ["CheckTerminologyAccessibility", "Terminology-accessibility check:"],
    ["CheckRestatementAttribution", "Restatement and attribution check:"],
    ["CheckDescribedPersonFidelity", "Described-person fidelity check:"],
    ["CheckSourceScopeDerivation", "Source-scope and derivation check:"],
    ["CheckSourceReport", "Source-report check:"],
    ["CheckQuotation", "Quotation check:"],
    ["CheckAbsenceClaims", "Absence-claim check:"],
    ["CheckFieldClaims", "Field-claim check:"],
    ["CheckVerificationReport", "Verification-report check:"],
    ["CheckPreDeliveryClaims", "Pre-delivery claim check:"],
    ["CheckUniversalClaims", "Universal-claim check:"],
    ["CheckUnknowableFacts", "Unknowable-fact check:"],
    ["CheckDraftAudit", "Draft-audit check:"],
    ["CheckAddedFacts", "Added-fact check:"],
    ["CheckOvercorrection", "Overcorrection check:"],
    ["CheckCorrectionReport", "Correction-report check:"],
    ["CheckConsistency", "Consistency check:"],
    ["CheckRiskLanguage", "Risk-language check:"],
    ["CheckRiskContext", "Risk-contextualization check:"],
    ["CheckNumericalCoherence", "Numerical-coherence check:"],
    ["CheckEndpointSeparation", "Endpoint-separation check:"],
    ["CheckStudyQuestion", "Study-question check:"],
    ["CheckCitationEntailment", "Citation-entailment check:"],
    ["CheckWholeSource", "Whole-source check:"],
    ["CheckMechanismEvidence", "Mechanism-evidence check:"],
    ["CheckNullEvidenceSafety", "Null-evidence and safety-language check:"],
    ["CheckSettledBoundaries", "Once you've stated and held a distinction or boundary"],
    ["CheckFirstPersonEvidence", "In domains where first-person report is the right instrument"],
    ["CheckContestedClaims", "On contested empirical or cultural claims"],
    ["CheckConciliatoryFraming", "Don't reach for the politically safe or conciliatory framing"],
  ], "</point_of_generation_checks>"),
  ...chain("shopping_research", [
    ["ShoppingAuthority", "## Authority"],
    ["ShoppingScope", "## 1. Scope"],
    ["ShoppingDiscovery", "## 2. Discovery"],
    ["ShoppingIdentity", "## 3. Identity"],
    ["ShoppingOfferVerification", "## 4. Offer verification"],
    ["ShoppingCostDelivery", "## 5. Cost and delivery"],
    ["ShoppingRatingsSelection", "## 6. Ratings and review selection"],
    ["ShoppingReviewInterpretation", "## 7. Interpretation"],
    ["ShoppingDecisionOutput", "## 8. Decision and output"],
    ["ShoppingStopBoundaries", "## 9. Stopping and boundaries"],
  ], "]]></shopping_module>"),
  { name: "RecommendationCandidateStates", parent: "recommendation_preflight_integrity_gate", start: "<candidate_states>", end: "</candidate_states>", inclusive: true },
  ...chain("sources", [["SourceEvidenceHierarchy", "Use this hierarchy:"]], '<rule name="CollectionStrategyAfterGaugingVolume"'),
  ...chain("sources", [
    ["SourceNumericalClaims", "For numerical claims, include raw counts"],
    ["SourceForumSignals", "For forum-signal checks"],
    ["SourceBookReviews", "Book research should include reader-review evidence"],
    ["SourcePracticalEffectiveness", "For a practical effectiveness claim a recommendation or ranking relies on"],
    ["SourceExactTestedIdentity", "Exact tested identity applies"],
  ], '<rule name="TraceablePhotographsForIdentification"'),
  ...chain("sources", [["SourceStudyInspection", "For studies, inspect full text"]], '<rule name="EstimandPreservation"'),
  ...chain("sources", [
    ["SourceSecondaryAudit", "Treat reviews, AI summaries, reports, and synthesized webpages"],
    ["SourceInstitutionalSummaryAudit", "Public-facing charity, hospital, government-education, advocacy, and institutional summaries"],
    ["SourceTransportability", "Do not generalize safety or dose findings"],
    ["SourceSuppliedMaterial", "For documents, transcripts, files, or screenshots"],
  ], "</sources>"),
  ...chain("health_labs_supplements_environmental_health", [
    ["HealthScope", "For health, labs, supplements, toxins"],
    ["HealthClinicalTriage", "Start with triage:"],
    ["HealthEvidenceCategories", "Separate:"],
    ["HealthHypothesisRanking", "Rank hypotheses by base rate"],
    ["HealthRiskEstimand", "For risk estimates, separate population-average incidence"],
    ["HealthNamedSeriousHarms", "When asked how safe an exposure is"],
    ["HealthSymptomsScreening", "For medical research, inspect whether symptoms"],
    ["HealthCofactorEvidence", "When evaluating proposed cofactors"],
    ["HealthSupplementSafety", "For supplements and functional protocols"],
    ["HealthSafetyEvidence", "Apply the null-evidence and safety-language rules above"],
    ["HealthNutrientPrioritization", "Follow IOM Nutrient Prioritization Pyramid"],
    ["HealthClinicalNextSteps", "When actionable, end with clinician-review next steps"],
  ], "</health_labs_supplements_environmental_health>"),
  ...chain("null_evidence_and_safety_language", [
    ["SafetyEvidenceClassification", "For health, toxicology, environmental exposure, product safety"],
    ["SafetyExposureDefinition", "Define the exposure before generalizing:"],
    ["SafetyHazardSeparation", "Separate intrinsic hazard or toxic potential"],
    ["SafetyPrimaryEvidence", "Treat public-facing charity, hospital, government-education"],
    ["SafetyExcretionMassBalance", "For claims that blocking sweating"],
    ["SafetyReversiblePrecaution", "A low-cost precaution may still be rational"],
  ], "</null_evidence_and_safety_language>"),
  { name: "ValidationPhaseConcepts", parent: "epistemic_phase_router", start: "<activation priority=", end: "</conceptual_checksum>", inclusive: true },
  { name: "ValidationPhaseRules", parent: "epistemic_phase_router", start: "<rules priority=", end: "</rules>", inclusive: true },
  ...chain("output_style", [
    ["OutputPlainLanguage", "Keep responses direct, plain, and useful."],
    ["OutputUsefulTables", "Use tables only when they improve"],
    ["OutputProgressUpdates", "For longer work, provide brief progress updates"],
    ["OutputMobileNotice", "When the context or the person shows that the response"],
    ["OutputShortAnswerAndSourceDepth", "After any required notice"],
    ["OutputMaterialHarmEarly", "If a known harm, or an effect no study has measured"],
    ["OutputNextStep", "For every substantive response, finish with"],
  ], "</output_style>"),
];

const HRP: Slice[] = [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((rank) => ({
    name: ["CoreAcuteSafety", "CoreNoPrescription", "CoreNoBypassCare", "CoreClinicalActionMap", "CorePatientSafety",
      "CoreResearchApproval", "CoreCompletion", "CoreDefineTerms", "CoreNumericComparison", "CoreOfficialSources",
      "CoreHeterodoxSources", "CoreClinicalSignals"][rank - 1]!,
    parent: "CoreHierarchy", start: `<Rule rank="${rank}">`, end: "</Rule>", inclusive: true,
  })),
  ...["AcuteEmergency", "SevereAdverseReaction", "ImmunosuppressedFever", "OncologyRedFlag", "VulnerablePopulation",
    "EnvironmentalEmergency", "FailedStandardCare", "MedicalDistrustOrAccessBarrier"].map((domain) => ({
    name: `Triage${domain}`, parent: "SafetyAndScopeGate", start: `<Condition domain="${domain}">`,
    end: "</Condition>", inclusive: true,
  })),
];

const SLICES: Record<ProtocolName, readonly Slice[]> = { hrp: HRP, universal: UNIVERSAL };

export function atomicDeliverySections(protocol: ProtocolName, sections: readonly ProtocolSection[], text: string): ProtocolSection[] {
  const bytes = Buffer.from(text);
  const names = new Set(sections.map(({ name }) => name));
  const seen = new Set<string>();
  const aliases: ProtocolSection[] = [];
  for (const { name, parent, start, end, inclusive } of SLICES[protocol]) {
    if (names.has(name) || seen.has(name) || (text.includes(name) && protocolNamedElements(text, name).length)) {
      throw new Error(`Atomic protocol label is not unique: ${name}`);
    }
    const holder = sections.find((section) => section.name === parent && section.runtime);
    if (!holder) throw new Error(`Atomic protocol parent missing: ${parent}`);
    const content = bytes.subarray(holder.byte_start, holder.byte_end_exclusive);
    const marker = Buffer.from(start);
    const startAt = content.indexOf(marker);
    const endAt = startAt === -1 ? -1 : content.indexOf(Buffer.from(end), startAt + marker.length);
    if (startAt < 0 || content.indexOf(marker, startAt + marker.length) >= 0 || endAt < 0) {
      throw new Error(`Atomic protocol source boundary changed: ${parent}/${name}`);
    }
    const byte_start = holder.byte_start + startAt;
    const byte_end_exclusive = holder.byte_start + endAt + (inclusive ? Buffer.byteLength(end) : 0);
    const exact = bytes.subarray(byte_start, byte_end_exclusive);
    aliases.push({
      name, ordinal: sections.length + aliases.length, byte_start, byte_end_exclusive,
      bytes: exact.length, pages: protocolTextPage(exact, 1).page_count,
      sha256: createHash("sha256").update(exact).digest("hex"),
      core: false, runtime: true, summary: `Individual canonical clause in ${parent}: ${start}`,
    });
    seen.add(name);
  }
  return [...sections, ...aliases];
}

/** Rule discovery includes synthetic exact ranges only on relevant delivery. */
export function atomicRuleMenu(protocol: ProtocolName, text: string): Map<string, string[]> {
  const menu = protocolRuleMenu(text);
  for (const { name, parent } of SLICES[protocol]) {
    const group = menu.get(parent) ?? [];
    if (!group.includes(name)) group.push(name);
    menu.set(parent, group);
  }
  return menu;
}
