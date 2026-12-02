import { createHash } from "node:crypto";

/** SHA-256 of HRP 20.6.50 (owner answer 427a), before owner answer 428b. */
export const HRP_20_6_50_SHA256 = "2f9aaa6798202de8d2e8c99de5230e6e27f7f636ff757c496e99ff48deaf34aa";

/** Rewind owner answer 428b to every byte of HRP 20.6.50 for historical protocol fixtures. */
export function undoNamedSellerRecordCheck(text: string): string {
  const current = '<Protocol name="HRP" version="20.6.51" revisionDate="2026-11-30"';
  if (!text.includes(current)) return text;

  for (const expression of [
    /  <Revision version="20\.6\.51" priority="Critical">\n[\s\S]*?<\/Revision>\n/u,
    /  <Rule name="NamedSellerRecordCheck" priority="Critical">\n[\s\S]*?<\/Rule>\n\n(?=  <Rule name="NoProtocolStacking")/u,
  ]) {
    if ([...text.matchAll(new RegExp(expression.source, "gu"))].length !== 1)
      throw new Error("NAMED_SELLER_428_ELEMENT_MISSING");
    text = text.replace(expression, "");
  }
  if (text.split(current).length !== 2) throw new Error("NAMED_SELLER_428_VERSION_MISSING");
  text = text.replace(current, '<Protocol name="HRP" version="20.6.50" revisionDate="2026-11-30"');
  if (createHash("sha256").update(text).digest("hex") !== HRP_20_6_50_SHA256)
    throw new Error("NAMED_SELLER_428_REWIND_SHA_MISMATCH");
  return text;
}
