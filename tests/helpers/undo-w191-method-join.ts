import { undoW230 } from "./undo-w230-protocol-currency.js";
import { undoW226Universal } from "./undo-w226-tool-list-currency.js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Delta = { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };
const record = (): { hrp: Delta; universal: Delta } => JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-27-w191-method-join.json", import.meta.url), "utf8"));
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

export function undoW191Hrp(text: string): string {
  text = undoW230(text, "hrp");
  if (!text.includes('<Protocol name="HRP" version="20.6.64"')) return text;
  return rewind(text, record().hrp, "W191_HRP");
}

export function undoW191Universal(text: string): string {
  text = undoW226Universal(text);
  if (!text.includes('<Protocol name="AskRigor.com universal saved instructions" version="20.5.53"')) return text;
  return rewind(text, record().universal, "W191_UNIVERSAL");
}
