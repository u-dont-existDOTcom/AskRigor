import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/** HRP 20.6.55 (question 455, part 3a) back to 20.6.49, byte for byte; any other version passes through. */
export function undoForumCommercialBias(text: string): string {
  if (!text.includes('<Protocol name="HRP" version="20.6.55" revisionDate="2026-12-02"')) return text;
  const record = JSON.parse(readFileSync(new URL("../fixtures/protocol-edits/2026-12-02-forum-commercial-bias.json",
    import.meta.url), "utf8")).hrp as { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> };
  const hash = (value: string) => createHash("sha256").update(value).digest("hex");
  if (hash(text) !== record.to.sha256) throw new Error("FORUM_COMMERCIAL_BIAS_CURRENT_SHA_MISMATCH");
  for (const [before, after] of [...record.edits].reverse()) {
    if (text.split(after).length !== 2) throw new Error("FORUM_COMMERCIAL_BIAS_REWIND_ELEMENT_MISSING");
    text = text.replace(after, before);
  }
  if (hash(text) !== record.from.sha256) throw new Error("FORUM_COMMERCIAL_BIAS_PRIOR_SHA_MISMATCH");
  return text;
}
