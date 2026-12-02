import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { undoSizeInContextOfAlternatives } from "./undo-size-in-context-of-alternatives.js";

export function undoRetractionDisputeAudit(text: string): string {
  text = undoSizeInContextOfAlternatives(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.49" revisionDate="2026-11-30"')) return text;
  const record = JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-11-30-retraction-dispute.json",
    import.meta.url), "utf8")).hrp as { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  if (hash(text) !== record.to.sha256) throw new Error("RETRACTION_DISPUTE_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...record.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("RETRACTION_DISPUTE_REWIND_ELEMENT_MISSING");
    text = text.replace(after, before);
  }
  if (hash(text) !== record.from.sha256) throw new Error("RETRACTION_DISPUTE_PRIOR_SHA_MISMATCH");
  return text;
}
