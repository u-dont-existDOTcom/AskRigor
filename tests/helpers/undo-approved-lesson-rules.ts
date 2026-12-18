import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { undoSpreadAndOnePersonTrials } from "./undo-spread-and-one-person-trials.js";

export function undoApprovedLessonRules(text: string): string {
  text = undoSpreadAndOnePersonTrials(text);
  const current = '<Protocol name="HRP" version="20.6.54" revisionDate="2026-12-03"';
  if (!text.includes(current)) return text;
  const record = JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-12-02-approved-lesson-rules.json",
    import.meta.url), "utf8")) as {
      from: { sha256: string }; to: { sha256: string }; revision: string; rules: Record<string, string>;
    };
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  if (hash(text) !== record.to.sha256) throw new Error("APPROVED_LESSONS_CURRENT_SHA_MISMATCH");
  for (const snippet of [record.revision, ...Object.values(record.rules)]) {
    if (text.split(snippet).length !== 2) throw new Error("APPROVED_LESSONS_REWIND_ELEMENT_MISSING");
    text = text.replace(snippet, "");
  }
  text = text.replace(current, '<Protocol name="HRP" version="20.6.53" revisionDate="2026-12-03"');
  if (hash(text) !== record.from.sha256) throw new Error("APPROVED_LESSONS_PRIOR_SHA_MISMATCH");
  return text;
}
