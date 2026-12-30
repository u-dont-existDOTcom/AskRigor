import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Delta = { from: { version: string; sha256: string }; to: { version: string; sha256: string }; edits: Array<[string, string]> };
const { hrp } = JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-30-w418-comparable-harms.json", import.meta.url), "utf8")) as { hrp: Delta };
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** Restore the exact prior version, including the owner-approved wording. */
export function undoW418(text: string): string {
  if (!text.includes(`<Protocol name="HRP" version="${hrp.to.version}"`)) return text;
  if (hash(text) !== hrp.to.sha256) throw new Error("W418_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...hrp.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("W418_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== hrp.from.sha256) throw new Error("W418_PRIOR_SHA_MISMATCH");
  return text;
}
