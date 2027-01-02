import { undoW191Universal } from "./undo-w191-method-join.js";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/** Rebuild Universal 20.5.50 exactly before testing a historical protocol layer. */
export function undoLessonFollowThroughUniversal(text: string): string {
  text = undoW191Universal(text);
  if (!text.includes('version="20.5.51" revisionDate="2026-12-20"')) return text;
  const recorded = JSON.parse(readFileSync(new URL(
    "../fixtures/protocol-edits/2026-12-01-lesson-follow-through-universal.json", import.meta.url,
  ), "utf8")).universal as {
    from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]>;
  };
  const hash = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
  if (hash(text) !== recorded.to.sha256) throw new Error("LESSON_FOLLOW_THROUGH_UNIVERSAL_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...recorded.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("LESSON_FOLLOW_THROUGH_UNIVERSAL_EDIT_MISMATCH");
    text = text.replace(after, () => before);
  }
  if (hash(text) !== recorded.from.sha256) throw new Error("LESSON_FOLLOW_THROUGH_UNIVERSAL_REWIND_SHA_MISMATCH");
  return text;
}
