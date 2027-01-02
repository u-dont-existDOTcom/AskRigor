import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { undoLessonFollowThroughUniversal } from "./undo-lesson-follow-through-universal.js";
import { undoCardWords573aHrp } from "./undo-card-words-573a.js";

// Owner answer 493 2b (10 Dec 2026): how each source was read goes beside the source. The recorded edits take HRP
// 20.6.56 to 20.6.57 and Universal 20.5.49 to 20.5.50; these helpers rewind them byte for byte, so a test that checks
// an earlier version's words reads that version. Other versions pass through.
type Delta = { from: { version: string; sha256: string }; to: { version: string; sha256: string };
  edits: Array<[string, string]> };
const record = (): { hrp: Delta; universal: Delta } => JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-10-source-reading-493.json", import.meta.url), "utf8"));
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

/** HRP 20.6.57 (owner answer 493 2b) back to 20.6.56, byte for byte. */
export function undoSourceReading493Hrp(text: string): string {
  text = undoCardWords573aHrp(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.57" revisionDate="2026-12-17"')) return text;
  return rewind(text, record().hrp, "SOURCE_READING_493_HRP");
}

/** Universal 20.5.50 (owner answer 493 2b) back to 20.5.49, byte for byte. */
export function undoSourceReading493Universal(text: string): string {
  text = undoLessonFollowThroughUniversal(text);
  if (!text.includes('version="20.5.50" revisionDate="2026-12-17"')) return text;
  return rewind(text, record().universal, "SOURCE_READING_493_UNIVERSAL");
}
