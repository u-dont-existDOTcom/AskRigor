import { createHash } from "node:crypto";
import { loadProtocolSectionSnapshot, protocolNamedElements, protocolTextPage, type ProtocolElement, type ProtocolName, type ProtocolSection } from "@askrigor/protocol";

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
const DECLARATIONS = {
  "@health": {
    universal: ["health_labs_supplements_environmental_health"],
    hrp: ["CoreHierarchy", "SafetyAndScopeGate", "EpistemicSafetyRules"],
  },
  "@absence": {
    universal: ["null_evidence_and_safety_language"],
    hrp: ["NullEvidenceAndSafetyLanguage"],
  },
} as const;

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

export async function deliverySnapshot(protocol: ProtocolName) {
  const snapshot = await loadProtocolSectionSnapshot(protocol);
  return { ...snapshot, sections: deliverySections(protocol, snapshot.sections, snapshot.text) };
}

// Expand explicit declarations before the ordinary exact-name resolver. It
// checks missing/ambiguous names and removes duplicates and contained ranges.
// The returned scope hash and page ranges still come from the actual XML.
export function selectionRequest(protocol: ProtocolName, request: string): string {
  if (!request.includes("@")) return request;
  return request.split(",").flatMap((part) => {
    const name = part.trim();
    return name === "@health" || name === "@absence" ? DECLARATIONS[name][protocol] : [part];
  }).join(",");
}

export const SELECTION_GUIDE = "Choose by meaning for this question and step. Recheck when the scope changes. " +
  "Use exact section names or individual rule names for a narrower need. Include every triggered requirement. " +
  'To see individual rules and steps before loading a whole section, use section "rules" or "rules,SectionName". ' +
  "Choose a whole section only if its full workflow applies. For clinical, exposure or health decisions or interpretation, " +
  "include @health in each applicable protocol before analysis (urgent action first). For claims of safety, including " +
  "undetected harm, include @absence. Neither is triggered by a calculation alone, a missing field or a nonclinical null. " +
  "Add the specific clinical or research modules the question requires. " +
  "A held core covers only the initial rules. Reassess the other sections on each new question.";

export function selectionGuide(protocol: ProtocolName): string {
  return SELECTION_GUIDE + " " + (protocol === "hrp"
    ? "For counts check CountsNeedTheirGroupSizes. For partial sources use UnverifiedSpecificsLimitConfidence. " +
      "For narrow calculations select relevant steps such as ArithmeticCoherence and RawCountsAndDenominators. " +
      "For studies check the design and method. For public answers include ReaderFacingAnswer and applicable output checks."
    : "For evidence, sources, comparisons, corrections or reader-facing prose, select the corresponding rules only where applicable.") +
    " " + Object.entries(DECLARATIONS).map(([name, parts]) => name + " = " + parts[protocol].join(", ")).join(". ") + ".";
}
