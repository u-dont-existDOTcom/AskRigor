import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { undoCardWords577Hrp } from "./undo-card-words-577-3a.js";

// Owner answer 573a (24 Dec 2026): rewind the approved findings-card wording to the reviewed 20.6.57 bytes.
type Delta = { from: { version: string; sha256: string }; to: { version: string; sha256: string };
  edits: Array<[string, string]> };
const record = (): { hrp: Delta } => JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-24-card-words-573a.json", import.meta.url), "utf8"));
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

export function undoCardWords573aHrp(text: string): string {
  text = undoCardWords577Hrp(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.58" revisionDate="2026-12-24"')) return text;
  const { hrp } = record();
  if (hash(text) !== hrp.to.sha256) throw new Error("CARD_WORDS_573A_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...hrp.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("CARD_WORDS_573A_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== hrp.from.sha256) throw new Error("CARD_WORDS_573A_PRIOR_SHA_MISMATCH");
  return text;
}
