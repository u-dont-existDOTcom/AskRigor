import { createHash } from "node:crypto";

import { undoOpenDiscovery527 } from "./undo-open-discovery-527.js";

/**
 * Rewind owner answer 422a (HRP 20.6.47: lessons #81 and #83) to every byte of HRP 20.6.46, before older exact
 * protocol fixtures are compared.
 */
export function undoLessons81And83(text: string): string {
  text = undoOpenDiscovery527(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.47" revisionDate="2026-11-26"')) return text;
  for (const expression of [
    /  <Revision version="20\.6\.47" priority="Critical">\n[\s\S]*?<\/Revision>\n/u,
    /\n\n  <Rule name="OtherOptionsAreNotEvidenceAgainst" priority="Critical">[^\n]*<\/Rule>(?=\n <\/ComparisonEstimandAndDoseExposureIntegrityGate>\n)/u,
    /\n   For a study read in full, also say what the reading found,[\s\S]*?stand in for what the reading found\.(?=\n  <\/Rule>\n)/u,
  ]) {
    if ([...text.matchAll(new RegExp(expression.source, "gu"))].length !== 1)
      throw new Error("LESSONS_81_83_ELEMENT_MISSING");
    text = text.replace(expression, "");
  }
  const current = '<Protocol name="HRP" version="20.6.47" revisionDate="2026-11-26"';
  if (text.split(current).length !== 2) throw new Error("LESSONS_81_83_VERSION_MISSING");
  text = text.split(current).join('<Protocol name="HRP" version="20.6.46" revisionDate="2026-11-22"');
  if (createHash("sha256").update(text).digest("hex") !==
      "d7dd99297c422faa381ef4ecb0db1a95ed0ad27ed52a1f574fc458c47dab6e65")
    throw new Error("LESSONS_81_83_REWIND_SHA_MISMATCH");
  return text;
}
