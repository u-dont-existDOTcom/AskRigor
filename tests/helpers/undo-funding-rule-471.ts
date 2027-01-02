import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { undoSelfTestGuideW129 } from "./undo-self-test-guide-w129.js";

type Manifest = { version: string; revisionDate: string; sha256: string };

export function fundingRule471Edits(): { from: Manifest; to: Manifest; edits: Array<[string, string]> } {
  return JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-12-26-funding-rule-471-current.json",
    import.meta.url), "utf8")).hrp;
}

/** Undo funding HRP 20.6.60 to exact 20.6.59 target. The earlier fixtures are historical provenance. */
export function undoFundingRule471(text: string): string {
  text = undoSelfTestGuideW129(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.60" revisionDate="2026-12-26"')) return text;
  const { from, to, edits } = fundingRule471Edits();
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  if (hash(text) !== to.sha256) throw new Error("FUNDING_RULE_471_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("FUNDING_RULE_471_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== from.sha256) throw new Error("FUNDING_RULE_471_PRIOR_SHA_MISMATCH");
  return text;
}
