import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export function undoQ535Hrp(text: string): string {
  if (!text.includes('<Protocol name="HRP" version="20.6.55" revisionDate="2026-12-17"')) return text;
  const { hrp } = JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-12-17-q535.json",
    import.meta.url), "utf8")) as { hrp: { from: { sha256: string }; to: { sha256: string }; edits: [string, string][] } };
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  if (hash(text) !== hrp.to.sha256) throw new Error("Q535_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...hrp.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("Q535_REWIND_ELEMENT_MISSING");
    text = text.replace(after, before);
  }
  if (hash(text) !== hrp.from.sha256) throw new Error("Q535_PRIOR_SHA_MISMATCH");
  return text;
}
