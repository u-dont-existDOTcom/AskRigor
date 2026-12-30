import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { undoW418 } from "./undo-w418-comparable-harms.js";

type Delta = { from: { version: string; sha256: string }; to: { version: string; sha256: string }; edits: Array<[string, string]> };
const record = JSON.parse(readFileSync(new URL(
  "../fixtures/protocol-edits/2026-12-27-w230-protocol-currency.json", import.meta.url), "utf8")) as Record<"hrp" | "universal", Delta>;
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** Restore #889's exact bytes so earlier approval tests still check their own version. */
export function undoW230(text: string, protocol: "hrp" | "universal"): string {
  if (protocol === "hrp") text = undoW418(text);
  const delta = record[protocol];
  const name = protocol === "hrp" ? "HRP" : "AskRigor.com universal saved instructions";
  if (!text.includes(`<Protocol name="${name}" version="${delta.to.version}"`)) return text;
  if (hash(text) !== delta.to.sha256) throw new Error("W230_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...delta.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("W230_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== delta.from.sha256) throw new Error("W230_PRIOR_SHA_MISMATCH");
  return text;
}

