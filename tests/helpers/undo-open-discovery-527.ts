import { createHash } from "node:crypto";

import { undoSizeInContextOfAlternatives } from "./undo-size-in-context-of-alternatives.js";

/** HRP 20.6.47's lines of TreatmentSpaceInventoryBeforeSelection's list, which HRP 20.6.48 rewrapped. */
export const INVENTORY_LIST_20_6_47 =
  "   lifestyle programs; nutritional and self-directed approaches; heterodox or adjunct approaches; traditional,\n" +
  "   regional or folk options (TraditionalSystemAccount/OptionsFromLivingTraditions); procedures and surgery;\n" +
  "   multimodal programs; nonaction or natural history; failure and progression; and eventual standard-treatment trajectories.\n";
/** The same list in HRP 20.6.48, with "emerging or investigational options" (owner answer 424a). */
export const INVENTORY_LIST_20_6_48 =
  "   lifestyle programs; nutritional and self-directed approaches; heterodox or adjunct approaches; emerging or\n" +
  "   investigational options; traditional, regional or folk options (TraditionalSystemAccount/OptionsFromLivingTraditions);\n" +
  "   procedures and surgery; multimodal programs; nonaction or natural history; failure and progression; and eventual\n" +
  "   standard-treatment trajectories.\n";
/** SHA-256 of HRP 20.6.47 (owner answer 422a), the branch's base when owner answer 424a was added. */
export const HRP_20_6_47_SHA256 = "46b635b8a7e900aee5761c4b2e6a9c509278a87f4edb56e3981344d9f66fc7ea";

/**
 * Rewind owner answer 424a (HRP 20.6.48: OpenDiscoveryBeforeShortlist and the inventory's emerging or investigational
 * options; AskRigor#527) to every byte of HRP 20.6.47, before older exact protocol fixtures are compared.
 */
export function undoOpenDiscovery527(text: string): string {
  text = undoSizeInContextOfAlternatives(text);
  if (!text.includes('<Protocol name="HRP" version="20.6.48" revisionDate="2026-11-27"')) return text;
  for (const expression of [
    /  <Revision version="20\.6\.48" priority="Critical">\n[\s\S]*?<\/Revision>\n/u,
    /  <Rule name="OpenDiscoveryBeforeShortlist" priority="Critical">\n[\s\S]*?<\/Rule>\n\n(?=  <Rule name="ExactProgramFingerprint")/u,
  ]) {
    if ([...text.matchAll(new RegExp(expression.source, "gu"))].length !== 1)
      throw new Error("OPEN_DISCOVERY_527_ELEMENT_MISSING");
    text = text.replace(expression, "");
  }
  if (text.split(INVENTORY_LIST_20_6_48).length !== 2) throw new Error("OPEN_DISCOVERY_527_INVENTORY_MISSING");
  text = text.split(INVENTORY_LIST_20_6_48).join(INVENTORY_LIST_20_6_47);
  const current = '<Protocol name="HRP" version="20.6.48" revisionDate="2026-11-27"';
  if (text.split(current).length !== 2) throw new Error("OPEN_DISCOVERY_527_VERSION_MISSING");
  text = text.split(current).join('<Protocol name="HRP" version="20.6.47" revisionDate="2026-11-26"');
  if (createHash("sha256").update(text).digest("hex") !== HRP_20_6_47_SHA256)
    throw new Error("OPEN_DISCOVERY_527_REWIND_SHA_MISMATCH");
  return text;
}
