import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Delta = { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };
const record = (): { hrp: Delta; universal: Delta } => JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-26-w100-ten-methods.json", import.meta.url), "utf8"));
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

export function undoW100Hrp(text: string): string {
  if (!text.includes('<Protocol name="HRP" version="20.6.62"')) return text;
  return rewind(text, record().hrp, "W100_HRP");
}

export function undoW100Universal(text: string): string {
  if (!text.includes('<Protocol name="AskRigor.com universal saved instructions" version="20.5.52"')) return text;
  return rewind(text, record().universal, "W100_UNIVERSAL");
}
