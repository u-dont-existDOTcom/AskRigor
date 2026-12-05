import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { undoApprovedLessonRules } from "./undo-approved-lesson-rules.js";
import { undoW14EvidenceAndContact } from "./undo-w14-evidence-and-contact.js";
import { undoAnswerQuality } from "./undo-answer-quality.js";

type Delta = { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };
const record = (): { hrp: Delta; universal: Delta } => JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-02-collection-rules-455.json", import.meta.url), "utf8"));
const hash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

function rewind(text: string, delta: Delta, label: string): string {
  if (hash(text) !== delta.to.sha256) throw new Error(`${label}_CURRENT_SHA_MISMATCH`);
  for (const [before, after] of [...delta.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error(`${label}_REWIND_ELEMENT_MISSING`);
    text = text.replace(after, () => before);
  }
  if (hash(text) !== delta.from.sha256) throw new Error(`${label}_PRIOR_SHA_MISMATCH`);
  return text;
}

/** W22's proposed HRP 20.6.52 back to the 20.6.51 release, byte for byte. */
export function undoMakerStudyWeight(text: string): string {
  if (!text.includes('<Protocol name="HRP" version="20.6.52" revisionDate="2026-12-03"')) return text;
  const { hrp } = JSON.parse(readFileSync(new URL(
    "../fixtures/protocol-edits/2026-12-03-maker-study-weight.json", import.meta.url), "utf8")) as { hrp: Delta };
  return rewind(text, hrp, "MAKER_STUDY_WEIGHT_HRP");
}

/** HRP 20.6.51 (owner answers 455 3a, 458 1a 2a 3a 4a) back to 20.6.50, byte for byte. */
export function undoCollectionRules455Hrp(text: string): string {
  text = undoAnswerQuality(undoW14EvidenceAndContact(undoApprovedLessonRules(text)));
  if (!text.includes('<Protocol name="HRP" version="20.6.51" revisionDate="2026-12-02"')) return text;
  return rewind(text, record().hrp, "COLLECTION_RULES_455_HRP");
}

/** Universal 20.5.48 (owner answer 458 1a) back to 20.5.47, byte for byte; other versions pass through. */
export function undoCollectionRules455Universal(text: string): string {
  if (!text.includes('version="20.5.48" revisionDate="2026-12-02"')) return text;
  return rewind(text, record().universal, "COLLECTION_RULES_455_UNIVERSAL");
}
