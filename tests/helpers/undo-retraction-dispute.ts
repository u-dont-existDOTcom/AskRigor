import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export function undoApprovedLessonRules(text: string): string {
  const current = '<Protocol name="HRP" version="20.6.54" revisionDate="2026-12-02"';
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
  text = text.replace(current, '<Protocol name="HRP" version="20.6.49" revisionDate="2026-11-30"');
  if (hash(text) !== record.from.sha256) throw new Error("APPROVED_LESSONS_PRIOR_SHA_MISMATCH");
  return text;
}

export function undoRetractionDisputeAudit(text: string): string {
  text = undoApprovedLessonRules(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.49" revisionDate="2026-11-30"')) return text;
  const record = JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-11-30-retraction-dispute.json",
    import.meta.url), "utf8")).hrp as { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  if (hash(text) !== record.to.sha256) throw new Error("RETRACTION_DISPUTE_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...record.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("RETRACTION_DISPUTE_REWIND_ELEMENT_MISSING");
    text = text.replace(after, before);
  }
  if (hash(text) !== record.from.sha256) throw new Error("RETRACTION_DISPUTE_PRIOR_SHA_MISMATCH");
  return text;
}
