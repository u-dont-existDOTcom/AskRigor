import { createHash } from "node:crypto";

/** SHA-256 of HRP 20.6.49 (owner answer 427a), before owner answer 428b. */
export const HRP_20_6_49_SHA256 = "c7c55f619920bda145e011b6bbcb0d0dd925dc04aa59e6327a4fef4f775d5bf9";

/** Rewind owner answer 428b to every byte of HRP 20.6.49 for historical protocol fixtures. */
export function undoNamedSellerRecordCheck(text: string): string {
  const current = '<Protocol name="HRP" version="20.6.50" revisionDate="2026-11-27"';
  if (!text.includes(current)) return text;

  for (const expression of [
    /  <Revision version="20\.6\.50" priority="Critical">\n[\s\S]*?<\/Revision>\n/u,
    /  <Rule name="NamedSellerRecordCheck" priority="Critical">\n[\s\S]*?<\/Rule>\n\n(?=  <Rule name="NoProtocolStacking")/u,
  ]) {
    if ([...text.matchAll(new RegExp(expression.source, "gu"))].length !== 1)
      throw new Error("NAMED_SELLER_428_ELEMENT_MISSING");
    text = text.replace(expression, "");
  }
  if (text.split(current).length !== 2) throw new Error("NAMED_SELLER_428_VERSION_MISSING");
  text = text.replace(current, '<Protocol name="HRP" version="20.6.49" revisionDate="2026-11-27"');
  if (createHash("sha256").update(text).digest("hex") !== HRP_20_6_49_SHA256)
    throw new Error("NAMED_SELLER_428_REWIND_SHA_MISMATCH");
  return text;
}
