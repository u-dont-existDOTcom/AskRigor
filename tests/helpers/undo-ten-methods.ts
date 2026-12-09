import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Delta = { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };

const record = (): { hrp: Delta; universal: Delta } => JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-09-ten-methods.json", import.meta.url), "utf8"));
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

function rewind(text: string, delta: Delta, label: string): string {
  if (hash(text) !== delta.to.sha256) throw new Error(`${label}_CURRENT_SHA_MISMATCH`);
  for (const [before, after] of [...delta.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error(`${label}_REWIND_ELEMENT_MISSING`);
    text = text.replace(after, () => before);
  }
  if (hash(text) !== delta.from.sha256) throw new Error(`${label}_PRIOR_SHA_MISMATCH`);
  return text;
}

/** Restore HRP 20.6.54 before running tests for earlier revisions. */
export function undoTenMethodsHrp(text: string): string {
  if (!text.includes('<Protocol name="HRP" version="20.6.55"')) return text;
  return rewind(text, record().hrp, "TEN_METHODS_HRP");
}

/** Restore Universal 20.5.48 before running tests for earlier revisions. */
export function undoTenMethodsUniversal(text: string): string {
  if (!text.includes('<Protocol name="AskRigor.com universal saved instructions" version="20.5.49"')) return text;
  return rewind(text, record().universal, "TEN_METHODS_UNIVERSAL");
}
