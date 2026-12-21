import { createHash } from "node:crypto";
import { atomicDeliverySections, atomicRuleMenu } from "./protocol-atomic-ranges.js";
import { loadProtocolSectionSnapshot, loadProtocolSnapshot, protocolSections, protocolNamedElements, protocolTextPage, type ProtocolElement, type ProtocolName, type ProtocolSection } from "@askrigor/protocol";

// The historical publication groups in the protocol package remain useful to
// audit earlier releases. Only this projection decides which bytes the client
// receives before it chooses modules. An HRP run starts with its own routing
// rules. Universal keeps precedence and the boundary around untrusted input.
const INITIAL: Record<ProtocolName, readonly string[]> = {
  universal: ["priority", "untrusted_content"],
  hrp: ["NotFlatMerge"],
};

// These are exact declarations by the client that understood the question.
// No matching on free text, language, disease names, or names of sources.
export const DECLARATIONS = {
  "@health": {
    universal: ["HealthScope", "HealthRiskEstimand"],
    hrp: ["CoreAcuteSafety", "RelevanceBeforeWarning", "HazardIsNotRisk", "HarmWarningCalibration"],
  },
  "@decision": { hrp: ["PrimaryTaskFirst", "ModuleBudget"], universal: [] },
  "@precaution": { hrp: ["PrecautionaryAdviceTradeoff"], universal: ["SafetyReversiblePrecaution"] },
  "@clinical": {
    hrp: ["CoreNoPrescription", "CoreNoBypassCare", "CoreClinicalActionMap", "TriageAcuteEmergency",
      "ResearchNotPrescription", "DirectClinicalManagementTrigger", "InternalClinicalActionMap",
      "SingleBestControlsPresentationOnly", "NoFalseClinicalDependency", "RealDependenciesRemainContingent",
      "EvidenceSupportedManagementDeparture", "DecisiveRecommendationAfterReconciliation"],
    universal: ["HealthClinicalTriage", "HealthHypothesisRanking", "HealthClinicalNextSteps"],
  },
  "@intervention": {
    hrp: ["CorePatientSafety", "EveryCandidateInterventionIsCovered", "CandidateByPatientCrossCheck",
      "MaterialMissingSafetyInputRemainsUnresolved", "ResolveConflictsBeforeRecommendationOrRanking",
      "PreserveContraindicationEvidenceGrade", "CaseSpecificConflictIsNotUniversalBan",
      "AlternativesRemainVisible", "DurationMatchedBenefitAndHarm", "DoseRouteFormContextComparator"],
    universal: [],
  },
  "@environment": {
    hrp: ["CoreAcuteSafety", "TriageEnvironmentalEmergency", "HazardIsNotRisk", "RelevanceBeforeWarning",
      "ExposureSpecificity", "SourceControlFirst"],
    universal: ["SafetyExposureDefinition", "SafetyHazardSeparation"],
  },
  "@absence": {
    universal: ["SafetyEvidenceClassification", "SafetyExposureDefinition", "SafetyHazardSeparation", "SafetyPrimaryEvidence"],
    hrp: ["NullEvidenceClassification", "NoWeaselSafetySubstitution", "SafetyClaimScope", "UnknownIsNotZero", "HazardExposureRiskSeparation"],
  },
  "@serious-harms": { hrp: ["HarmWarningCalibration"], universal: ["HealthNamedSeriousHarms"] },
  "@rates": { hrp: ["RawCountsAndDenominators"], universal: [] },
  "@counts": { hrp: ["CountsNeedTheirGroupSizes", "RawCountsAndDenominators"], universal: [] },
  "@ai": { hrp: ["AIPerformanceClaims"], universal: [] },
  "@validation": { hrp: [], universal: ["ValidationPhaseConcepts", "ValidationPhaseRules"] },
  "@calculate": { hrp: ["LogicArithmeticAndCitationIntegrity"], universal: [] },
} as const;

// Keep the old spelling available for already deployed clients.
const canonicalNeed = (name: string) => name === "@safe" ? "@absence" : name;

function declaration(name: string) {
  name = canonicalNeed(name);
  return Object.hasOwn(DECLARATIONS, name) ? DECLARATIONS[name as keyof typeof DECLARATIONS] : undefined;
}

/** Use the same ambiguity policy for signed coverage and for both forms of load. */
export function chooseElement(named: ProtocolElement[]): ProtocolElement | undefined {
  const rules = named.filter(({ tag }) => tag === "Rule" || tag === "rule");
  return named.length === 1 ? named[0] : rules.length === 1 ? rules[0] : undefined;
}

export function deliverySections(protocol: ProtocolName, sections: readonly ProtocolSection[], text: string): ProtocolSection[] {
  const required = new Set(INITIAL[protocol]);
  // Architecture also includes rules about drafting the public answer. Do
  // not send those to a model performing an intermediate calculation.
  const entries = [...sections];
  if (protocol === "hrp") {
    const [rule, duplicate] = protocolNamedElements(text, "NotFlatMerge");
    if (!rule || duplicate || rule.section !== "Architecture" || sections.some(({ name }) => name === "NotFlatMerge")) {
      throw new Error("Cannot resolve the unique HRP selection rule.");
    }
    const { byte_start, byte_end_exclusive } = rule;
    const bytes = Buffer.from(text).subarray(byte_start, byte_end_exclusive);
    entries.push({ name: "NotFlatMerge", ordinal: entries.length, byte_start, byte_end_exclusive, bytes: bytes.length,
      pages: protocolTextPage(bytes, 1).page_count, sha256: createHash("sha256").update(bytes).digest("hex"),
      runtime: true, core: true, summary: "Architecture rule for selecting the modules that govern this step." });
  }
  const result = entries.map((section) => ({ ...section, core: section.runtime && required.delete(section.name) }));
  if (required.size) throw new Error("The protocol routing sections are incomplete.");
  return atomicDeliverySections(protocol, result, text);
}

// Cache the projection, not the canonical file or its manifest. Every call
// reads and validates the current canonical bytes; a changed source invalidates
// all its ranges and name lookups. Limit state to the two running manifests.
const projected = new Map<ProtocolName, { text: string; sections: ProtocolSection[]; names: Map<string, ProtocolElement[]> }>();

export async function deliverySnapshot(protocol: ProtocolName, relevant = true) {
  if (!relevant) return loadProtocolSectionSnapshot(protocol);
  const snapshot = await loadProtocolSnapshot(protocol);
  let entry = projected.get(protocol);
  if (entry?.text !== snapshot.text) {
    entry = { text: snapshot.text, sections: deliverySections(protocol, protocolSections(protocol, snapshot.text), snapshot.text), names: new Map() };
    projected.set(protocol, entry);
  }
  return { ...snapshot, sections: entry.sections };
}

function selectedElements(protocol: ProtocolName, text: string, name: string): ProtocolElement[] {
  const entry = projected.get(protocol);
  const cached = entry?.text === text ? entry.names.get(name) : undefined;
  if (cached) return cached;
  const found = protocolNamedElements(text, name);
  if (found.length && entry?.text === text && entry.names.size < 2000) entry.names.set(name, found);
  return found;
}

// Expand explicit declarations before the ordinary exact-name resolver. It
// checks missing/ambiguous names and removes duplicates and contained ranges.
// The returned scope hash and page ranges still come from the actual XML.
export function selectionRequest(protocol: ProtocolName, request: string): string {
  if (!request.includes("@")) return request;
  return request.split(",").flatMap((part) => {
    const name = part.trim();
    // A single-protocol request must never silently drop an out-of-scope
    // declaration, especially if there is another valid name in the list.
    // A direct clinical declaration must carry its local safety dependencies too.
    // It still needs the other protocol's load; joint planning is preferred.
    const local = [...jointNames([name])].flatMap((need) => [...(declaration(need)?.[protocol] ?? [])]);
    return local?.length ? [...local] : [part];
  }).join(",");
}

export const PRACTICAL_INTENT_GUIDANCE = "Identify the primary purpose before choosing sources or modules: explanation/evidence, a choice or action, or both. " +
  "Do not turn a research-only question into an unsolicited personal action plan. For a concrete risk question with an implied decision, answer the risk question first and give brief conditional actions where they matter. " +
  "For a choice, identify the goal and realistic options, including waiting or nonaction, their costs, timing and reversibility. " +
  "Lead with the supported next action or conditional options. Ask only for missing facts that could change the decision; give useful conditional guidance when possible. " +
  "Distinguish emergency, prompt assessment, routine follow-up and monitoring/self-care where supported. Give time-critical action first. " +
  "Neither assume worst-case risk from possibility alone nor dismiss material danger. Do not invent risks, reassurance or decision thresholds. " +
  "For mixed questions give the requested practical and evidence components. Search for unresolved facts that materially change the conclusion; apply every mandatory module its trigger requires.";

export const TASK_GUIDE = "Choose all needs by meaning for this step, in any language. " +
  // The longer decision-map wording remains a separate research experiment.
  "Identify the primary purpose: evidence, a choice or action, or both. Give urgent action first; apply every mandatory module its trigger requires. " +
  "@decision for a requested or clearly implied choice or practical action, in any domain. " +
  "@clinical for direct diagnosis, workup, treatment, prevention or management; includes @health and @decision. Add @intervention for patient-specific intervention recommendations/rankings. Include applicable Triage... rules for vulnerable people, acute reactions, care barriers and other safety triggers. " +
  "@precaution only when materially recommending seeking care, medical testing, calling for help or stopping harmful exposure; not ordinary caution. " +
  "@health for health outcome/risk; @environment instead for environmental exposure/source control without a clinical problem. " +
  "@absence (@safe) only for judging human safety from null or missing harm evidence; @serious-harms when evaluating exposure safety, comparing safety or endorsing long-term medicine. Add SafetyExcretionMassBalance only for claims about blocked excretion. " +
  "Missing records, nonhealth null results, or routine calculations trigger none of these. " +
  "@rates for interpreting counts or rates. Use @counts instead for missing or conflicting group sizes. " +
  "A short follow-up alone does not imply a denominator problem. " +
  "@calculate for computation, including unit conversion, or a numerical consistency check. @ai to evaluate AI performance. " +
  "@validation only when data test generalization, freezing, leakage or reuse of development/confirmation data matters, never routine repeat measurements or compliance tests. " +
  "Select individual names whose instruction changes this step. For supplied quotes/options select only the relevant cost, fit, feasibility or comparison rules; no shopping discovery, seller, review or orderability checks unless those facts could change the requested purchase. For source verification select the exact source rule: do not add the entire source audit. " +
  "Add applicable safety, clinical or source rules by their exact names. Use @none alone only if no needs or names apply.";

export function jointNames(request: string[]) {
  const names = new Set(request.map((name) => canonicalNeed(name.trim())));
  if (names.has("@intervention")) names.add("@clinical");
  if (names.has("@clinical")) {
    names.add("@health");
    names.add("@decision");
  }
  if (names.has("@serious-harms")) names.add("@health");
  return names;
}

type Snapshot = Awaited<ReturnType<typeof deliverySnapshot>>;

// A plan contains only arguments for ordinary loads, never canonical text.
// Keep source identity intact. A receipt for one manifest cannot cover another.
export function selectionPlan(snapshots: Record<ProtocolName, Snapshot>, request: string) {
  const names = [...jointNames(request.split(","))];
  const selected = { hrp: new Set<string>(), universal: new Set<string>() };
  const protocols = ["hrp", "universal"] as const;
  if (names.length === 1 && names[0] === "@none") return { loads: [] };
  for (const name of names) {
    const parts = declaration(name);
    if (parts) {
      for (const protocol of protocols) {
        for (const part of parts[protocol]) selected[protocol].add(part);
      }
      continue;
    }
    if (!name || name.startsWith("@")) return { error: "Use known needs, or @none alone. " + TASK_GUIDE };
    // Prefer an exact section over a tag elsewhere, as the signed check does.
    const owners = protocols.filter((protocol) => snapshots[protocol].sections.some((s) => s.name === name));
    const matches = owners.length ? owners : protocols.filter((protocol) =>
      selectedElements(protocol, snapshots[protocol].text, name).length > 0);
    if (matches.length > 1) return { error: "This name occurs in both protocols. Request it directly with its protocol: " + name };
    if (matches.length !== 1) return { error: "Use a unique runtime section, rule or step from the directory: " + name };
    const protocol = matches[0]!;
    const children = owners.length ? atomicRuleMenu(protocol, snapshots[protocol].text).get(name) : undefined;
    if (children?.length) {
      return { error: "Select applicable individual rules from " + name +
        ": " + children.join(", ") + ". Use rules," + name + " for the directory." };
    }
    selected[protocol].add(name);
  }
  const loads = [];
  for (const protocol of protocols) {
    const { sections, text } = snapshots[protocol];
    // Check declared names against the running release too. Never give a
    // partial plan after a rename, or route a reader to maintenance material.
    for (const name of selected[protocol]) {
      const owner = sections.find((s) => s.name === name)?.name ?? chooseElement(selectedElements(protocol, text, name))?.section;
      if (!sections.some((s) => s.runtime && s.name === owner)) {
        return { error: "Cannot resolve a unique runtime entry for " + name + ". Check the index." };
      }
    }
    if (selected[protocol].size) loads.push({ protocol, section: [...selected[protocol]].join(",") });
  }
  return { loads };
}

export const SELECTION_GUIDE = 'Use load_protocol with either protocol and section "select,@need,..." once for both. ' +
  'For example, "select,@health,@counts". Follow every returned load, including later pages, before the relevant step. ' +
  "A plan supplies no rules. " + TASK_GUIDE + " Recheck on a change of question or scope. A held core covers only initial rules. " +
  'Section "rules" or "rules,SectionName" lists individual names. Select individual names instead of parent sections; only request a complete section directly when its whole workflow is required.';

export function selectionGuide(protocol: ProtocolName): string {
  return SELECTION_GUIDE + (protocol === "hrp"
    ? " @counts includes CountsNeedTheirGroupSizes. For partial sources check UnverifiedSpecificsLimitConfidence. " +
      "For inconsistent estimates check ArithmeticCoherence. For studies check design and method. For public answers include ReaderFacingAnswer and applicable output checks."
    : " Add applicable source, comparison, correction and writing checks.");
}

// Core handoffs share a tight byte budget with an account's other holdings.
// Keep the full task guide at the index/selector, not copied into each handoff.
export function selectionStartupGuide(): string {
  return 'Identify the primary task: evidence, practical decision, or both. Give urgent action first. ' +
    'Load Universal core if not held. Use load_protocol section "select" for the guide, then "select,@need,..." for both protocols. ' +
    'Read all returned loads and pages before the relevant step; reassess on scope changes. ' +
    '@health, @clinical, @decision, @precaution and @counts (CountsNeedTheirGroupSizes) are scoped needs; ' +
    'choose individual rules from the directory, not parent sections. Plans alone confer no rule coverage.';
}
