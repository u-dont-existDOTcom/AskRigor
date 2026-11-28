import { createHash } from "node:crypto";

import { undoNamedSellerRecordCheck } from "./undo-named-seller-record-check.js";

/** SHA-256 of HRP 20.6.48 (owner answer 424a), before owner answer 427a. */
export const HRP_20_6_48_SHA256 = "c599319a6eee7df85363724da2b1cdf09979600124591f0e36d0c1e592f6b525";

/** Rewind owner answer 427a to every byte of HRP 20.6.48 for historical protocol fixtures. */
export function undoSizeInContextOfAlternatives(text: string): string {
  text = undoNamedSellerRecordCheck(text);
  const current = '<Protocol name="HRP" version="20.6.49" revisionDate="2026-11-27"';
  if (!text.includes(current)) return text;

  for (const expression of [
    /  <Revision version="20\.6\.49" priority="Critical">\n[\s\S]*?<\/Revision>\n/u,
    /  <Rule name="SizeInContextOfAlternatives" priority="High">\n[\s\S]*?<\/Rule>\n\n(?=  <Rule name="RiskLanguageOutput")/u,
  ]) {
    if ([...text.matchAll(new RegExp(expression.source, "gu"))].length !== 1)
      throw new Error("SIZE_IN_CONTEXT_427_ELEMENT_MISSING");
    text = text.replace(expression, "");
  }
  if (text.split(current).length !== 2) throw new Error("SIZE_IN_CONTEXT_427_VERSION_MISSING");
  text = text.replace(current, '<Protocol name="HRP" version="20.6.48" revisionDate="2026-11-27"');
  if (createHash("sha256").update(text).digest("hex") !== HRP_20_6_48_SHA256)
    throw new Error("SIZE_IN_CONTEXT_427_REWIND_SHA_MISMATCH");
  return text;
}
