import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");

/** Rebuild Universal 20.5.48 for historical protocol checks. */
export function undoCheckFit483aUniversal(text: string): string {
  if (!text.includes('<Protocol name="AskRigor.com universal saved instructions" version="20.5.49" revisionDate="2026-12-09"')) return text;
  const delta = JSON.parse(readFileSync(new URL(
    "../fixtures/protocol-edits/2026-12-09-check-fit-483a.json", import.meta.url), "utf8")).universal as {
    from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]>;
  };
  if (hash(text) !== delta.to.sha256) throw new Error("CHECK_FIT_483A_UNIVERSAL_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...delta.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("CHECK_FIT_483A_UNIVERSAL_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== delta.from.sha256) throw new Error("CHECK_FIT_483A_UNIVERSAL_PRIOR_SHA_MISMATCH");
  return text;
}
