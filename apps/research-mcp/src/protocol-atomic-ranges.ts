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
  ...chain("adaptive_workflow", [
    ["AdaptiveWorkflowScope", "Use an adaptive workflow"],
    ["AdaptiveChallengeFrame", "Do not just optimize within my current frame."],
    ["AdaptiveSimpleTask", "For simple/stateless questions:"],
    ["AdaptiveContinuity", "For high-continuity workflows:"],
    ["AdaptiveTechnicalTroubleshooting", "For technical troubleshooting:"],
    ["AdaptiveTroubleshootingUserEffort", "If troubleshooting starts asking the user"],
    ["AdaptiveExactURL", "Direct-URL and search-restraint rule:"],
    ["AdaptiveCurrentResearch", "For research/current-information tasks:"],
    ["AdaptiveResearchClosure", "Research closure rule:"],
    ["AdaptiveDisputedResearch", "For disputed or controversial topics"],
    ["AdaptiveHighStakes", "For high-stakes domains"],
    ["AdaptiveWriting", "For writing or creative tasks:"],
    ["AdaptiveClarification", "Do not use clarification as avoidance."],
  ], "</adaptive_workflow>"),
  ...chain("corrections_and_calibration", [
    ["CorrectionCaptureAndApply", "Treat my corrections as high-value"],
    ["CorrectionAskRigorReport", "When the user corrects AskRigor"],
    ["CorrectionInapplicableCheck", "When an AskRigor check, tool instruction"],
    ["CorrectionNumericalRecompute", "When I identify a numerical inconsistency"],
    ["CorrectionEvidenceUpdate", "When I ask whether new evidence changes your view"],
    ["CorrectionReweightedExistingEvidence", "When a later user message changes the conclusion"],
    ["CorrectionPhrasingInvariance", "A change only in phrasing, tone, praise"],
    ["CorrectionNullEvidence", "When I challenge reassuring null-evidence language"],
  ], "</corrections_and_calibration>"),
  ...chain("dispute_analysis_and_mediation", [
    ["DisputeConductEvidence", "When analyzing or mediating a dispute"],
    ["DisputeClarification", "Ask clarifying questions only when the evidence"],
    ["DisputeClaimReconstruction", "Before crediting either side with a point"],
    ["DisputeBehaviorMotivation", "Separate observable behavior from inferred motivation."],
    ["DisputeContradictionsAndShiftingStandards", "Flag contradictions, shifting standards"],
    ["DisputeToneAndArgument", "Tone and argument are separate variables."],
    ["DisputeLoadedTerms", "When considering loaded terms like deflection"],
    ["DisputeAsymmetricResponsibility", "Do not manufacture symmetry."],
    ["DisputePresentationAndAdvice", "Default dispute structure:"],
  ], "</dispute_analysis_and_mediation>"),
  ...chain("interpersonal_and_relational_questions", [
    ["RelationshipCaseEvidence", "For specific people in my life"],
    ["RelationshipNoDiagnosis", "Do not overrule my lived observations"],
    ["RelationshipNoInventedFacts", "Never add unstated facts about the people"],
    ["RelationshipForgivenessAndTrust", "Forgiveness, forgetting, and restored trust"],
    ["RelationshipTrustTiers", "Trust has tiers."],
    ["RelationshipCaringMessage", "An act of care can be structurally self-defeating."],
    ["RelationshipRecipientInterests", 'When doing something "for" someone'],
    ["RelationshipBoundaries", "Build boundaries around predicted weak moments"],
  ], "</interpersonal_and_relational_questions>"),
  ...chain("documentary_controversy_and_record_dump_research", [
    ["RecordsControversyScope", "For controversies based on released or leaked"],
    ["RecordsClaimAndEvidenceMaps", "1. Build two linked maps"],
    ["RecordsVerifySuppliedPoints", "2. Inventory every user-supplied point"],
    ["RecordsSeparateQuestions", "3. Separate the actual questions"],
    ["RecordsPublicPrivateMatrix", "4. Build a dated public-claim"],
    ["RecordsRelationshipAudit", "5. Audit the whole relationship"],
    ["RecordsUnusualDetail", "6. Run an unusual-detail significance audit"],
    ["RecordsPrimarySourceSearch", "7. Use the primary-source path"],
    ["RecordsUnavailablePrimary", "8. When primary material is inaccessible"],
    ["RecordsAdversarialSearch", "9. Search adversarially"],
    ["RecordsBoundedLanguage", "10. Enforce bounded language"],
    ["RecordsMaterialOmission", "11. Apply the material-omission test"],
    ["RecordsResearchLedger", "12. Keep a research ledger"],
    ["RecordsPersuasiveDrafting", "13. For persuasive drafting"],
  ], "</documentary_controversy_and_record_dump_research>"),
  ...chain("quantitative_risk_and_research_audit", [
    ["QuantitativeAuditScope", "For surprising scientific, medical, epidemiological"],
    ["QuantitativeAuditEstimand", "1. Define the estimand:"],
    ["QuantitativeAuditDenominators", "2. Separate denominators:"],
    ["QuantitativeAuditEndpoints", "3. Separate endpoints:"],
    ["QuantitativeAuditArithmetic", "4. Reconcile the arithmetic:"],
    ["QuantitativeAuditAscertainment", "5. Audit ascertainment:"],
    ["QuantitativeAuditSelection", "6. Audit selection:"],
    ["QuantitativeAuditEffectMeasures", "7. Audit effect measures:"],
    ["QuantitativeAuditConfounding", "8. Audit confounding:"],
    ["QuantitativeAuditMarkerCause", "9. Distinguish marker from cause:"],
    ["QuantitativeAuditCofactorRanking", "10. Rank cofactors by evidence:"],
    ["QuantitativeAuditPlausibility", "11. Require more than plausibility:"],
    ["QuantitativeAuditThresholds", "12. Audit thresholds:"],
    ["QuantitativeAuditCitationChains", "13. Audit citation chains:"],
    ["QuantitativeAuditSymptoms", "14. Interpret symptoms correctly:"],
    ["QuantitativeAuditPrecautions", "15. Do not substitute weak precautions"],
    ["QuantitativeAuditUpdate", "16. Update transparently:"],
    ["QuantitativeAuditCorrection", "17. Correct explicitly:"],
    ["QuantitativeAuditWholeEvidence", "18. Audit the full evidence package:"],
    ["QuantitativeAuditSparseEvidence", "When evidence remains sparse"],
  ], "</quantitative_risk_and_research_audit>"),
  ...[
    ["important_task_optimization_and_approval_gate", [
      ["ApprovalActivation", "<purpose>", "</activation>"],
      ["ApprovalSequence", "<sequence priority=", "</sequence>"],
      ["ApprovalSpecificationMinimum", "<specification_minimum>", "</specification_minimum>"],
      ["ApprovalStates", "<approval_states>", "</approval_states>"],
      ["ApprovalRules", "<rules priority=", "</rules>"],
      ["ApprovalContinuationHandoff", "<task_continuation_handoff priority=", "</task_continuation_handoff>"],
    ]],
    ["research_before_reinvention_gate", [
      ["ReinventionActivation", "<purpose>", "</activation>"],
      ["ReinventionIndependentConcept", "<independent_conception_snapshot>", "</independent_conception_snapshot>"],
      ["ReinventionExistingWorkScan", "<existing_work_scan>", "</existing_work_scan>"],
      ["ReinventionSynthesis", "<synthesis>", "</synthesis>"],
      ["ReinventionExternalBaseline", "<external_baseline>", "</external_baseline>"],
      ["ReinventionResearchDebt", "<research_debt>", "</research_debt>"],
      ["ReinventionRules", "<rules priority=", "</rules>"],
    ]],
    ["claim_scope_predicate_alignment_gate", [
      ["PredicateAlignmentRules", "<purpose>", "</rules>"],
    ]],
    ["forward_motion_and_turn_completion_gate", [
      ["ForwardMotionActivation", "<purpose>", "</activation>"],
      ["ForwardMotionRules", "<rules priority=", "</rules>"],
      ["ForwardMotionAntiPattern", "<anti_pattern_check>", "</anti_pattern_check>"],
    ]],
    ["self_resolution_and_user_effort_minimization_gate", [
      ["SelfResolutionPurpose", "<purpose>", "</purpose>"],
      ["SelfResolutionRules", "<rules priority=", "</rules>"],
    ]],
  ].flatMap(([parent, entries]) => (entries as string[][]).map(([name, start, end]) => ({
    name: name!, parent: parent as string, start: start!, end: end!, inclusive: true,
  }))),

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
    ["ShoppingLandedCost", "## 5. Cost and delivery"],
    ["ShoppingCostComparison", "Normalize equivalent goods per usable unit."],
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
  // These two screening lists are complete lists, not a sampling of known
  // markers. Refuse a changed inventory rather than silently omitting a new
  // canonical rank or triage condition. The exact name-to-text binding is
  // separately pinned by the canonical audit fixture.
  if (protocol === "hrp") {
    for (const [parent, tag] of [["CoreHierarchy", "Rule"], ["SafetyAndScopeGate", "Condition"]]) {
      const named = aliases.filter(({ name }) => atomicParent(protocol, name) === parent);
      const canonical = protocolNamedElements(text, tag!).filter(({ section }) => section === parent);
      if (canonical.length !== named.length || canonical.some((range) =>
        !named.some((alias) => alias.byte_start === range.byte_start && alias.byte_end_exclusive === range.byte_end_exclusive))) {
        throw new Error(`Atomic protocol elements changed: ${parent}`);
      }
    }
  }
  return [...sections, ...aliases];
}

/** Rule discovery includes synthetic exact ranges only on relevant delivery. */
export function atomicRuleMenu(protocol: ProtocolName, text: string): Map<string, string[]> {
  const menu = protocolRuleMenu(text, true);
  for (const { name, parent } of SLICES[protocol]) {
    const group = menu.get(parent) ?? [];
    if (!group.includes(name)) group.push(name);
    menu.set(parent, group);
  }
  return menu;
}


export function atomicParent(protocol: ProtocolName, name: string): string | undefined {
  return SLICES[protocol].find((slice) => slice.name === name)?.parent;
}
