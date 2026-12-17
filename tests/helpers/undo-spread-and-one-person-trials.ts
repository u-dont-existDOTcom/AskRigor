import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { undoSixMethodRules } from "./undo-six-method-rules.js";

export function undoSpreadAndOnePersonTrials(text: string): string {
  text = undoSixMethodRules(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.55" revisionDate="2026-12-17"')) return text;
  const { hrp } = JSON.parse(readFileSync(new URL(
    "../fixtures/protocol-edits/2026-12-16-spread-and-one-person-trials.json", import.meta.url,
  ), "utf8")) as { hrp: { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> } };
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  if (hash(text) !== hrp.to.sha256) throw new Error("SPREAD_AND_ONE_PERSON_CURRENT_PROTOCOL_SHA_MISMATCH");
  for (const [before, after] of [...hrp.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("SPREAD_AND_ONE_PERSON_PROTOCOL_EDIT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== hrp.from.sha256) throw new Error("SPREAD_AND_ONE_PERSON_PRIOR_PROTOCOL_SHA_MISMATCH");
  return text;
}
