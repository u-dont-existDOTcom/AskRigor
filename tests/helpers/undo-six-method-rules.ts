import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { undoSourceReading493Hrp } from "./undo-source-reading-493.js";

export function undoSixMethodRules(text: string): string {
  text = undoSourceReading493Hrp(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.56" revisionDate="2026-12-17"')) return text;
  const { hrp } = JSON.parse(readFileSync(new URL(
    "../fixtures/protocol-edits/2026-12-16-six-method-rules.json", import.meta.url,
  ), "utf8")) as { hrp: { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> } };
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  if (hash(text) !== hrp.to.sha256) throw new Error("SIX_METHODS_CURRENT_PROTOCOL_SHA_MISMATCH");
  for (const [before, after] of [...hrp.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("SIX_METHODS_PROTOCOL_EDIT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== hrp.from.sha256) throw new Error("SIX_METHODS_PRIOR_PROTOCOL_SHA_MISMATCH");
  return text;
}
