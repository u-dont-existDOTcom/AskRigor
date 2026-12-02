import { createHash } from "node:crypto";

import { undoNamedSellerRecordCheck } from "./undo-named-seller-record-check.js";

/** SHA-256 of HRP 20.6.49 (retraction-dispute audit), before owner answer 427a. */
export const HRP_20_6_49_SHA256 = "6b202fd71285681899ad1a6ef5498cb5b4d5237697689b3a9362e9c06dc5abee";

/** Rewind owner answer 427a to every byte of HRP 20.6.49 for historical protocol fixtures. */
export function undoSizeInContextOfAlternatives(text: string): string {
  text = undoNamedSellerRecordCheck(text);
  const current = '<Protocol name="HRP" version="20.6.50" revisionDate="2026-11-30"';
  if (!text.includes(current)) return text;

  for (const expression of [
    /  <Revision version="20\.6\.50" priority="Critical">\n[\s\S]*?<\/Revision>\n/u,
    /  <Rule name="SizeInContextOfAlternatives" priority="High">\n[\s\S]*?<\/Rule>\n\n(?=  <Rule name="RiskLanguageOutput")/u,
  ]) {
    if ([...text.matchAll(new RegExp(expression.source, "gu"))].length !== 1)
      throw new Error("SIZE_IN_CONTEXT_427_ELEMENT_MISSING");
    text = text.replace(expression, "");
  }
  if (text.split(current).length !== 2) throw new Error("SIZE_IN_CONTEXT_427_VERSION_MISSING");
  text = text.replace(current, '<Protocol name="HRP" version="20.6.49" revisionDate="2026-11-30"');
  if (createHash("sha256").update(text).digest("hex") !== HRP_20_6_49_SHA256)
    throw new Error("SIZE_IN_CONTEXT_427_REWIND_SHA_MISMATCH");
  return text;
}
