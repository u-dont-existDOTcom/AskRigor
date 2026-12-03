import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

type DraftEdits = {
  from: { sha256: string };
  to: { sha256: string };
  edits: Array<[string, string]>;
};

const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

/** Restore the release-460a HRP bytes before running tests for older revisions. */
export function undoAnswerQuality(text: string): string {
  if (!text.includes('<Protocol name="HRP" version="20.6.53" revisionDate="2026-12-03"')) return text;
  const { hrp } = JSON.parse(readFileSync(new URL(
    "../fixtures/protocol-edits/2026-12-03-likely-next-questions.json", import.meta.url), "utf8")) as { hrp: DraftEdits };
  if (hash(text) !== hrp.to.sha256) throw new Error("ANSWER_QUALITY_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...hrp.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("ANSWER_QUALITY_REWIND_ELEMENT_MISSING");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== hrp.from.sha256) throw new Error("ANSWER_QUALITY_PRIOR_SHA_MISMATCH");
  return text;
}
