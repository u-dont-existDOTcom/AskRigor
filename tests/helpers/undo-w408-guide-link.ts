import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Manifest = { version: string; revisionDate: string; sha256: string };
export function guideLinkW408Edits(): { from: Manifest; to: Manifest; edits: Array<[string, string]> } {
  return JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-12-30-w408-guide-link.json",
    import.meta.url), "utf8")).hrp;
}

/** Restore W230's exact HRP before replaying its and older historical edits. */
export function undoW408Hrp(text: string): string {
  const { from, to, edits } = guideLinkW408Edits();
  if (!text.includes(`<Protocol name="HRP" version="${to.version}"`)) return text;
  const hash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
  if (hash(text) !== to.sha256) throw new Error("W408_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("W408_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== from.sha256) throw new Error("W408_PRIOR_SHA_MISMATCH");
  return text;
}
