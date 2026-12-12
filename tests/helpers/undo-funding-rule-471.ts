import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Manifest = { version: string; revisionDate: string; sha256: string };

export function fundingRule471Edits(): { from: Manifest; to: Manifest; edits: Array<[string, string]> } {
  return JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-12-05-funding-rule-471.json",
    import.meta.url), "utf8")).hrp;
}

/** Undo the entire funding draft from HRP 20.6.55 to the merged main bytes. */
export function undoFundingRule471(text: string): string {
  if (!text.includes('<Protocol name="HRP" version="20.6.55" revisionDate="2026-12-05"')) return text;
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
