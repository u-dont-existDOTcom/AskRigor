import { createHash } from "node:crypto";
import { atomicDeliverySections, atomicRuleMenu } from "./protocol-atomic-ranges.js";
import { loadProtocolSectionSnapshot, loadProtocolSnapshot, protocolSections, protocolNamedElements, protocolRuleMenu, protocolTextPage, type ProtocolElement, type ProtocolName, type ProtocolSection } from "@askrigor/protocol";

// The historical publication groups in the protocol package remain useful to
// audit earlier releases. Only this projection decides which bytes the client
// receives before it chooses modules. An HRP run starts with its own routing
// rules. Universal keeps precedence and the boundary around untrusted input.
const INITIAL: Record<ProtocolName, readonly string[]> = {
  universal: ["priority", "untrusted_content"],
  hrp: ["NotFlatMerge"],
};

// The health screening lists are deliberately indivisible: the reader needs
// the whole list to notice a trigger, rather than recognizing it before choosing
// a rule. Stable canonical parent names are independent of rank and wording.
const HEALTH_SCREENING = ["CoreHierarchy", "SafetyAndScopeGate"] as const;

// These are exact declarations by the client that understood the question.
// No matching on free text, language, disease names, or names of sources.
export const DECLARATIONS = {
  "@health": {
    universal: ["HealthScope", "HealthRiskEstimand"],
    hrp: [...HEALTH_SCREENING, "RelevanceBeforeWarning", "HazardIsNotRisk", "HarmWarningCalibration"],
  },
  "@decision": { hrp: ["PrimaryTaskFirst", "ModuleBudget", "DecisionAndDeliverable"], universal: [] },
  "@precaution": { hrp: [...HEALTH_SCREENING, "PrecautionaryAdviceTradeoff"], universal: ["SafetyReversiblePrecaution"] },
  "@clinical-workup": {
    hrp: ["ResearchNotPrescription", "DirectClinicalManagementTrigger", "InternalClinicalActionMap",
      "SingleBestControlsPresentationOnly", "NoFalseClinicalDependency", "RealDependenciesRemainContingent",
      "EvidenceSupportedManagementDeparture", "DecisiveRecommendationAfterReconciliation"],
    universal: ["HealthClinicalTriage", "HealthHypothesisRanking", "HealthClinicalNextSteps"],
  },
  "@clinical": {
    hrp: ["EveryCandidateInterventionIsCovered", "CandidateByPatientCrossCheck",
      "MaterialMissingSafetyInputRemainsUnresolved", "ResolveConflictsBeforeRecommendationOrRanking",
      "PreserveContraindicationEvidenceGrade", "CaseSpecificConflictIsNotUniversalBan",
      "AlternativesRemainVisible", "DurationMatchedBenefitAndHarm", "DoseRouteFormContextComparator"],
    universal: [],
  },
  "@environment": {
    hrp: [...HEALTH_SCREENING, "HazardIsNotRisk",
      "ExposureSpecificity", "SourceControlFirst"],
    universal: ["SafetyExposureDefinition", "SafetyHazardSeparation"],
  },
  "@physical-risk": { hrp: ["RiskContextualization"], universal: ["CheckRiskContext"] },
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
const canonicalNeed = (name: string) => name === "@safe" ? "@absence" : name === "@intervention" ? "@clinical" : name;

function declaration(name: string) {
  name = canonicalNeed(name);
  return Object.hasOwn(DECLARATIONS, name) ? DECLARATIONS[name as keyof typeof DECLARATIONS] : undefined;
}

/** Use the same ambiguity policy for signed coverage and for both forms of load. */
export function chooseElement(named: ProtocolElement[]): ProtocolElement | undefined {
  const rules = named.filter(({ tag }) => tag === "Rule" || tag === "rule");
  return named.length === 1 ? named[0] : rules.length === 1 ? rules[0] : undefined;
}

/** Resolve Parent/Rule against exact XML holders. Bare legacy names remain valid
 * for existing direct loads. The qualifier is source context, not extra bytes. */
export function resolveNamedElements(text: string, name: string): ProtocolElement[] {
  const sep = name.indexOf("/");
  if (sep < 0) return protocolNamedElements(text, name);
  if (sep === 0 || sep === name.length - 1 || name.indexOf("/", sep + 1) >= 0) return [];
  const parent = name.slice(0, sep), leaf = name.slice(sep + 1);
  return protocolNamedElements(text, leaf).filter((element) => element.section === parent &&
    ["Rule", "rule", "Step", "step", "Check", "check"].includes(element.tag));
}

const CONTEXTUAL_NAMES = new Set(["QualitySignals", "RedFlags", "SnippetAndPartialAccessTier"]);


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
  const found = resolveNamedElements(text, name);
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
  "@clinical (@intervention) for patient-specific treatment or intervention choice, prevention or management; includes safety reconciliation, clinical action map, @health and @decision. Use @clinical-workup for diagnosis/workup only, where no treatment/intervention is being recommended. Health declarations include the whole CoreHierarchy and SafetyAndScopeGate screening lists automatically; read every trigger even when the question has another topic. If a person is fit and the question concerns general circumstances, child/elder status alone is not a clinical trigger. " +
  "@precaution when materially comparing seeking medical care or testing, or stopping a biomedical exposure for a suspected condition, against waiting or usual care. Not ordinary calls for help during scams, weather, safeguarding or other nonclinical precautions: select SafetyReversiblePrecaution and applicable risk/action rules instead. Give urgent action first. " +
  "@health for illness/injury outcomes or clinical risk, not just interpersonal distress or a child being involved. @environment is for contaminant/toxicant exposure or environmental source control (including polluted air), not lightning, ordinary weather, travel, building hazards or general physical safety; the latter can use @physical-risk where genuine context-specific risk evidence is material. " +
  "@absence (@safe) only when judging human exposure/intervention safety from null or missing harm evidence; includes @health. @serious-harms for biomedical safety, dose/route exposure safety or long-term medicine only where labels, pharmacology, serious-event evidence are applicable. For general hazards use exact relevant risk and action rules instead. Add SafetyExcretionMassBalance only for claims about blocked excretion. " +
  "Missing records, nonhealth null results, or routine calculations trigger none of these. " +
  "@rates for interpreting counts or rates. Use @counts instead for missing or conflicting group sizes. " +
  "A short follow-up alone does not imply a denominator problem. " +
  "@calculate for computation, including unit conversion, or a numerical consistency check. @ai to evaluate AI performance. " +
  "@validation only when data test generalization, freezing, leakage or reuse of development/confirmation data matters, never routine repeat measurements or compliance tests. " +
  "Select individual names whose instruction changes this step. Qualified names are Parent/Rule: the parent is its scope, not an extra rule to load. PractitionerQualityAudit concerns healthcare providers, not contractors; CrowdSourcedAndClinicalSignalAudit concerns firsthand clinical/community outcomes, not general search snippets. Never pick a leaf from its generic title alone. For supplied quotes/options select only relevant comparison, fit, feasibility or ShoppingCostComparison (ownership/unit cost); no shipping, seller, review or orderability checks unless those facts could change the requested purchase. For source verification select the exact source rule: do not add the entire source audit. " +
  "Use whole,SectionName only for a fully triggered mandatory workflow that genuinely requires every rule, not as a relevance shortcut. Add applicable safety, clinical or source rules by their exact names. Use @none alone only if no needs or names apply.";

export function jointNames(request: string[]) {
  const names = new Set(request.map((name) => canonicalNeed(name.trim())));
  if (names.has("@clinical")) names.add("@clinical-workup");
  if (names.has("@clinical-workup")) {
    names.add("@health");
    names.add("@decision");
  }
  if (names.has("@serious-harms") || names.has("@absence")) names.add("@health");
  return names;
}

// Direct alias loads return exact ranges for one protocol, never the other.
// Use the same declaration/dependency expansion as the joint planner so new
// joint aliases cannot lose this reminder.
export function crossProtocolSelectionReminder(protocol: ProtocolName, request: string): string | undefined {
  const other = protocol === "hrp" ? "universal" : "hrp";
  const fields = [...new Set(request.split(",").map((name) => name.trim()))];
  const joint = fields.filter((name) => {
    if (!declaration(name)) return false;
    const needs = [...jointNames([name])].map(declaration);
    return needs.some((need) => need?.[protocol].length) && needs.some((need) => need?.[other].length);
  });
  return joint.length
    ? `This page covers one protocol. Use "select,${joint.join(",")}" to check both protocols.`
    : undefined;
}

type Snapshot = Awaited<ReturnType<typeof deliverySnapshot>>;

// A whole workflow is an explicit one-section exception, not an implicit
// broad load. Keep its selector in the returned arguments so direct delivery
// cannot mistake a planned whole workflow for an accidental parent request.
export function wholeWorkflowName(request: string): string | undefined {
  const fields = request.split(",").map((name) => name.trim());
  return fields.length === 2 && fields[0] === "whole" && fields[1] ? fields[1] : undefined;
}

// Plans and final-check obligations name canonical sections, never the
// whole-workflow delivery verb.
export function protocolCoverageNames(request: string): string[] {
  const whole = wholeWorkflowName(request);
  return whole === undefined ? request.split(",") : [whole];
}

function individualLoadIssue(protocol: ProtocolName, snapshot: Snapshot, name: string,
  menu: () => Map<string, string[]>): string | undefined {
  const owner = snapshot.sections.find((section) => section.name === name);
  if (owner) {
    if (!owner.runtime) return name + " is maintainer material, not a runtime instruction; use explicit protocol viewing for an audit.";
    // These two HRP parents are explicit health-screening exceptions, not
    // general broad workflow loads. Keep the same names in plans and direct
    // loads so the signed check requires the complete canonical ranges.
    const screening = protocol === "hrp" && HEALTH_SCREENING.some((parent) => parent === name);
    const children = owner.core || screening ? undefined : menu().get(name);
    if (children?.length) {
      return "Select applicable individual rules from " + name +
        ". Call load_protocol with section \"rules," + name + "\" for the directory.";
    }
  } else {
    const element = chooseElement(selectedElements(protocol, snapshot.text, name));
    if (element && !snapshot.sections.some((s) => s.runtime && s.name === element.section)) {
      return element.section + " is maintainer material, not a runtime instruction; use explicit protocol viewing for an audit.";
    }
    if (!name.includes("/") && element && !["Rule", "rule", "Step", "step", "Check", "check"].includes(element.tag)) {
      const contained = snapshot.sections.filter((scope) => scope.name !== element.section &&
        scope.byte_start >= element.byte_start && scope.byte_end_exclusive <= element.byte_end_exclusive);
      if (contained.length) return "Select relevant individual clauses within " + name + ": " +
        contained.map(({ name }) => name).join(", ");
      // A named nested container can hold named rules even if no synthetic
      // clauses were needed for its parent. Inspect its own exact XML shape.
      const fragment = Buffer.from(snapshot.text).subarray(element.byte_start, element.byte_end_exclusive).toString();
      const nested = protocolRuleMenu("<protocol>" + fragment + "</protocol>", true);
      if ([...nested.values()].some((names) => names.length > 0)) {
        return "Select applicable individual rules inside " + name + ". Call load_protocol with section \"rules," + element.section + "\" for the directory.";
      }
    }
  }
  return undefined;
}

export function directIndividualLoadIssue(protocol: ProtocolName, snapshot: Snapshot, request: string): string | undefined {
  let directory: Map<string, string[]> | undefined;
  const issues = [...new Set(request.split(",").map((name) => name.trim()))].flatMap((name) => {
    const issue = individualLoadIssue(protocol, snapshot, name,
      () => directory ??= atomicRuleMenu(protocol, snapshot.text));
    return issue === undefined ? [] : [issue];
  });
  return issues.length ? "This request was not loaded. " + issues.join(" ") +
    ' Keep any already chosen individual names. Use "select,@need,..." for a joint plan, or "whole,SectionName" only for a fully triggered mandatory workflow.' : undefined;
}

// A plan contains only arguments for ordinary loads, never canonical text.
// Keep source identity intact. A receipt for one manifest cannot cover another.
export function selectionPlan(snapshots: Record<ProtocolName, Snapshot>, request: string) {
  const fields = request.split(",").map((name) => name.trim());
  // Explicit full-workflow escape keeps accidental parent selections out of the
  // normal plan; exact full/section loads stay available to all legacy clients.
  if (fields[0] === "whole") {
    if (fields.length !== 2) return { error: "Use whole,SectionName for one complete triggered workflow." };
    const section = fields[1]!;
    const owner = (["hrp", "universal"] as const).filter((protocol) =>
      snapshots[protocol].sections.some((s) => s.name === section && s.runtime && !s.core));
    if (owner.length !== 1) return { error: "Choose one unique runtime workflow section from the index." };
    return { loads: [{ protocol: owner[0]!, section: "whole," + section }] };
  }
  const names = [...jointNames(fields)];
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
    if (CONTEXTUAL_NAMES.has(name)) {
      return { error: "Choose the qualified Parent/Rule from the directory for this context-dependent title: " + name };
    }
    // Prefer an exact section over a tag elsewhere, as the signed check does.
    const owners = protocols.filter((protocol) => snapshots[protocol].sections.some((s) => s.name === name));
    const matches = owners.length ? owners : protocols.filter((protocol) =>
      selectedElements(protocol, snapshots[protocol].text, name).length > 0);
    if (matches.length > 1) return { error: "This name occurs in both protocols. Request it directly with its protocol: " + name };
    if (matches.length !== 1) return { error: "Use a unique runtime section, rule or step from the directory: " + name };
    const protocol = matches[0]!;
    const issue = individualLoadIssue(protocol, snapshots[protocol], name,
      () => atomicRuleMenu(protocol, snapshots[protocol].text));
    if (issue !== undefined) return { error: issue };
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
  'For example, "select,@health,@counts". This guide also comes with the index; do not fetch it twice, or get_protocol_manifest ' +
  'just to repeat a manifest already held. Follow every returned load, including later pages, before the relevant step. ' +
  "A plan supplies no rules. " + TASK_GUIDE + " Recheck on a change of question or scope. A held core covers only initial rules. " +
  'Section "rules" or "rules,SectionName" lists individual names. Direct broad parent requests are refused except the whole HRP health screening lists (CoreHierarchy and SafetyAndScopeGate); choose other individual Parent/Rule names. Use "whole,SectionName" only for a fully triggered mandatory workflow. Omitted section does not load instructions. Use "view,full" only for explicit complete-protocol inspection, not routine research.';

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
    'Load HRP index and Universal core if not held. The index gives the selector guide; section "select" alone is for a missing guide. ' +
    'Use "select,@need,..." once for both protocols. Use the manifests returned with loads rather than redundant version/hash calls. ' +
    'Read every returned load/page before its step; reassess on scope changes. ' +
    '@health, @clinical, @decision, @precaution and @counts (CountsNeedTheirGroupSizes) are scoped needs; ' +
    'choose individual rules from the directory, not parent sections. Always name the section; never omit it. Plans alone confer no rule coverage.';
}
