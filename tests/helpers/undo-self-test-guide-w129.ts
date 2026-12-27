import { undoW191Hrp } from "./undo-w191-method-join.js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type Manifest = { version: string; revisionDate: string; sha256: string };

export function selfTestGuideW129Edits(): { from: Manifest; to: Manifest; edits: Array<[string, string]> } {
  return JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-12-26-w129-self-test-guide.json",
    import.meta.url), "utf8")).hrp;
}

/** Rewind only the exact reviewed W129 HRP to the previous funding-rule bytes. */
export function undoSelfTestGuideW129(text: string): string {
  text = undoW191Hrp(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.63" revisionDate="2026-12-26"')) return text;
  const { from, to, edits } = selfTestGuideW129Edits();
  const hash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
  if (hash(text) !== to.sha256) throw new Error("W129_CURRENT_PROTOCOL_SHA_MISMATCH");
  for (const [before, after] of [...edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("W129_PROTOCOL_EDIT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== from.sha256) throw new Error("W129_PRIOR_PROTOCOL_SHA_MISMATCH");
  return text;
}
