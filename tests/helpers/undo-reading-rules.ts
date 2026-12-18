import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Delta = { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };

const record = (): { hrp: Delta } => JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-16-reading-rules.json", import.meta.url), "utf8"));
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** Restore HRP 20.6.57 from the 529a draft, byte for byte; other versions pass through. */
export function undoReadingRules529(text: string): string {
  if (!text.includes('<Protocol name="HRP" version="20.6.58" revisionDate="2026-12-18"')) return text;
  const delta = record().hrp;
  if (hash(text) !== delta.to.sha256) throw new Error("REPLAY_529_READING_RULES_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...delta.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("REPLAY_529_READING_RULES_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== delta.from.sha256) throw new Error("REPLAY_529_READING_RULES_PRIOR_SHA_MISMATCH");
  return text;
}
