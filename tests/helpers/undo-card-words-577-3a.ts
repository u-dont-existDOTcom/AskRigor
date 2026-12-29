import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { undoFundingRule471 } from "./undo-funding-rule-471.js";

// Owner answer 577 (3a, 25 Dec 2026): rewind the trial-scoped wording to the reviewed 20.6.58 bytes.
type Delta = { from: { version: string; sha256: string }; to: { version: string; sha256: string };
  edits: Array<[string, string]> };
const record = (): { hrp: Delta } => JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-25-card-words-577-3a.json", import.meta.url), "utf8"));
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

export function undoCardWords577Hrp(text: string): string {
  text = undoFundingRule471(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.59" revisionDate="2026-12-25"')) return text;
  const { hrp } = record();
  if (hash(text) !== hrp.to.sha256) throw new Error("CARD_WORDS_577_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...hrp.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("CARD_WORDS_577_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== hrp.from.sha256) throw new Error("CARD_WORDS_577_PRIOR_SHA_MISMATCH");
  return text;
}
