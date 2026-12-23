import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Manifest = { version: string; revisionDate: string; sha256: string };

export function fundingRule471Edits(): { from: Manifest; to: Manifest; edits: Array<[string, string]> } {
  return JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-12-21-funding-rule-471-recut.json",
    import.meta.url), "utf8")).hrp;
}

/** Undo funding HRP 20.6.58 to exact 20.6.57 merged main. The old 20.6.55 fixture is historical provenance. */
export function undoFundingRule471(text: string): string {
  if (!text.includes('<Protocol name="HRP" version="20.6.58" revisionDate="2026-12-23"')) return text;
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
