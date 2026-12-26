import { createHash } from "node:crypto";
import { loadProtocolSectionSnapshot, protocolNamedElements, protocolTextPage, type ProtocolElement, type ProtocolName, type ProtocolSection } from "@askrigor/protocol";

// Section "core" serves the live core groups in the protocol package unless
// ASKRIGOR_RELEVANT_INSTRUCTIONS holds for the account. Only in that case does
// this projection select the initial bytes before the client chooses modules:
// HRP starts with its routing rules; Universal keeps precedence and the
// boundary around untrusted input.
const INITIAL: Record<ProtocolName, readonly string[]> = {
  universal: ["priority", "untrusted_content"],
  hrp: ["NotFlatMerge"],
};

// These are exact declarations by the client that understood the question.
// No matching on free text, language, disease names, or names of sources.
const DECLARATIONS = {
  "@health": {
    universal: ["health_labs_supplements_environmental_health"],
    hrp: ["CoreHierarchy", "SafetyAndScopeGate", "EpistemicSafetyRules"],
  },
  "@decision": {
    hrp: ["PrimaryTaskFirst", "ModuleBudget"],
    universal: [],
  },
  "@precaution": {
    hrp: ["PrecautionaryAdviceTradeoff"],
    universal: [],
  },
  "@clinical": {
    hrp: ["ClinicalManagementPreservationGate", "PatientSpecificInterventionSafetyReconciliationGate"],
    universal: [],
  },
  "@absence": {
    universal: ["null_evidence_and_safety_language"],
    hrp: ["NullEvidenceAndSafetyLanguage"],
  },
  "@rates": { hrp: ["RawCountsAndDenominators"], universal: [] },
  "@counts": { hrp: ["CountsNeedTheirGroupSizes", "RawCountsAndDenominators"], universal: [] },
  "@ai": { hrp: ["AIPerformanceClaims"], universal: [] },
  "@validation": { hrp: [], universal: ["epistemic_phase_router"] },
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
  return result;
}

export async function deliverySnapshot(protocol: ProtocolName, relevant = true) {
  const snapshot = await loadProtocolSectionSnapshot(protocol);
  return relevant ? { ...snapshot, sections: deliverySections(protocol, snapshot.sections, snapshot.text) } : snapshot;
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
    const local = name === "@clinical"
      ? [...jointNames([name])].flatMap((need) => [...(declaration(need)?.[protocol] ?? [])])
      : declaration(name)?.[protocol];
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

export const METHOD_SECTION_GUIDE = "For a study-dependent question, choose the applicable study rules: " +
  "StudyDesignCapabilityMatrix for earlier detection/screening, test-negative samples and natural assignment; " +
  "EvidenceQualityBiasAndCOI for study trustworthiness; QuantitativeRiskAndResearchAudit for treatment choice, recalled exposure and missing outcomes; " +
  "StatisticalAndClinicalInterpretation for unmeasured causes and adjustment; Universal point_of_generation_checks for a study conclusion. " +
  "Select only the relevant sections or exact names; a simple factual lookup does not require a methods audit. ";

export const TASK_GUIDE = "Choose all needs by meaning for this step, in any language. " +
  // The longer decision-map wording remains a separate research experiment.
  "Identify the primary purpose: evidence, a choice or action, or both. Give urgent action first; apply every mandatory module its trigger requires. " +
  "@decision for a requested or clearly implied choice or practical action, in any domain. " +
  "@clinical for direct diagnosis, workup, treatment, prevention or management; includes @health and @decision. " +
  "@precaution when materially recommending a health or injury precaution such as calling for help, seeking care, medical testing or stopping harmful exposure, including as a later drafting step. " +
  "For ordinary nonhealth choices use @decision, not @precaution just because an action is cautious. " +
  "@health to judge health outcomes, risks of injury or illness, clinical decisions or exposure effects (urgent action first). " +
  "@safe when judging a claim that something is safe for people or that no harms occurred. This includes @health. " +
  "Missing records, null results outside health, and math alone trigger neither. " +
  "@rates for interpreting counts or rates. Use @counts instead for missing or conflicting group sizes. " +
  "A short follow-up alone does not imply a denominator problem. " +
  "@calculate for computation, including unit conversion, or a numerical consistency check. @ai to evaluate AI performance. " +
  "@validation for leakage, reuse of test data or independent confirmation. " +
  METHOD_SECTION_GUIDE + "Add any relevant exact names from the index or rule directory. Use @none alone only if no needs or names apply.";

export function jointNames(request: string[]) {
  const names = new Set(request.map((name) => canonicalNeed(name.trim())));
  if (names.has("@clinical")) {
    names.add("@health");
    names.add("@decision");
  }
  if (names.has("@absence")) names.add("@health");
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
      protocolNamedElements(snapshots[protocol].text, name).length > 0);
    if (matches.length > 1) return { error: "This name occurs in both protocols. Request it directly with its protocol: " + name };
    if (matches.length !== 1) return { error: "Use a unique runtime section, rule or step from the directory: " + name };
    selected[matches[0]!].add(name);
  }
  const loads = [];
  for (const protocol of protocols) {
    const { sections, text } = snapshots[protocol];
    // Check declared names against the running release too. Never give a
    // partial plan after a rename, or route a reader to maintenance material.
    for (const name of selected[protocol]) {
      const owner = sections.find((s) => s.name === name)?.name ?? chooseElement(protocolNamedElements(text, name))?.section;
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
  'Section "rules" or "rules,SectionName" lists individual names. Choose a whole section only for its full workflow.';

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
    'add exact names from the index where applicable. Plans alone confer no rule coverage.';
}
