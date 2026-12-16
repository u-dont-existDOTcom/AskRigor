import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { undoCollectionRules455Hrp } from "./undo-collection-rules-455.js";

/** HRP 20.6.50 (owner answer 448) back to 20.6.49, byte for byte, after rewinding any newer version first. */
export function undoPrecautionaryAdviceTradeoff(text: string): string {
  text = undoCollectionRules455Hrp(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.50" revisionDate="2026-12-02"')) return text;

  const path = new URL("../fixtures/protocol-edits/2026-12-01-precautionary-advice.json", import.meta.url);
  const { hrp } = JSON.parse(readFileSync(path, "utf8")) as {
    hrp: { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };
  };
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  if (hash(text) !== hrp.to.sha256) throw new Error("PRECAUTIONARY_ADVICE_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...hrp.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("PRECAUTIONARY_ADVICE_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== hrp.from.sha256) throw new Error("PRECAUTIONARY_ADVICE_PRIOR_SHA_MISMATCH");
  return text;
}
