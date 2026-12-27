import { undoW230 } from "./undo-w230-protocol-currency.js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Delta = { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** Restore W191's exact Universal bytes before checking its earlier approval. */
export function undoW226Universal(text: string): string {
  text = undoW230(text, "universal");
  if (!text.includes('<Protocol name="AskRigor.com universal saved instructions" version="20.5.54"')) return text;
  const { universal: delta } = JSON.parse(readFileSync(new URL(
    "../fixtures/protocol-edits/2026-12-27-w226-tool-list-currency.json", import.meta.url), "utf8")) as { universal: Delta };
  if (hash(text) !== delta.to.sha256) throw new Error("W226_UNIVERSAL_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...delta.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("W226_UNIVERSAL_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== delta.from.sha256) throw new Error("W226_UNIVERSAL_PRIOR_SHA_MISMATCH");
  return text;
}
