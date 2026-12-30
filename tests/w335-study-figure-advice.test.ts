import { describe, expect, it } from "vitest";
import { screenFindingsText } from "../apps/research-mcp/src/findings/text-screen.js";
import { dossierPrivacyRule } from "../apps/research-mcp/src/findings/dossier-privacy.js";
import { COUNT_FORM_GUIDANCE } from "../apps/research-mcp/src/findings/card-reminder.js";
import { dossierProblemExplanation } from "../apps/research-mcp/src/findings/dossier.js";
import contacts from "./fixtures/w335-invented-contacts.json";

// Invented research figures and reserved/invalid phone shapes only. Verdicts on contacts were
// captured at the pinned parent, not derived from the changed implementation.
const advice = "Only for study figures checked against their public source, preserve meaning, value, units and precision. " +
  "Group counts as usual for the answer's language; if refused, use apostrophes as thousands separators or exact place-value words. " +
  "Write range separators as words. Resubmit the whole field. Omit contacts and private details; never rewrite them. " +
  "Keep quotations verbatim and identifier digits unchanged. If still refused, hold.";
const passes = [
  "1,234,567", "123,456,789", "1.234.567", "1\u2009234\u2009567", "1'234'567", "123'456'789",
  "123’456’789", "١٢٣٬٤٥٦٬٧٨٩", "123 Millionen 456 Tausend 789", "123 millions 456 mille 789",
  "123 millones 456 mil 789", "1億2345万6789",
  "2004–2012", "2004 bis 2012", "2004 à 2012", "2004 a 2012", "с 2004 по 2012", "2004 から 2012", "من ٢٠٠٤ لـ ٢٠١٢",
  "Die Nachbeobachtung dauerte von 2004 bis 2012.", "Le suivi a duré de 2004 à 2012.",
  "El seguimiento duró de 2004 a 2012.", "0,515 à 0,814",
  "731 participants, including 418 women.",
];
const phoneHolds = ["123.456.789", "123\u2009456\u2009789", "123\u202f456\u202f789", "1000-2000 mg", "731 (418 women)"];
const scriptHolds = [
  "123 миллиона 456 тысяч 789", "١٢٣ مليونًا و٤٥٦ ألفًا و٧٨٩",
  "2004年から2012年", "من ٢٠٠٤ إلى ٢٠١٢",
  "Наблюдение с 2004 по 2012 год.", "追跡期間は2004年から2012年まで。", "استمرت المتابعة من ٢٠٠٤ إلى ٢٠١٢.",
];
describe("W335: wording only, all privacy gates stay in force", () => {
  it("gives the exact conditional advice in the card reminder's count guidance and two deterministic dossier privacy explanations", () => {
    expect(COUNT_FORM_GUIDANCE).toContain(advice);
    for (const reason of ["direct_identifier", "contact_details"]) {
      expect(dossierProblemExplanation(reason)).toContain("blocks this submission");
      expect(dossierProblemExplanation(reason)).toContain(advice);
    }
    for (const reason of ["unscreened_script", "mixed_script", "personal_relation", "secret_like_data", "privacy_reading_personal_relation"]) {
      expect(dossierProblemExplanation(reason) ?? "").not.toContain(advice);
    }
  });
  it.each(passes)("accepts unchanged or precisely expressed invented figure: %s", (text) => {
    expect(screenFindingsText(text)).toBeUndefined();
    expect(dossierPrivacyRule(text)).toBeUndefined();
  });
  it.each(phoneHolds)("continues to refuse the original phone-shaped study figure: %s", (text) => {
    expect(screenFindingsText(text)).toBe("direct_identifier");
    expect(dossierPrivacyRule(text)).toBe("direct_identifier");
  });
  it.each(scriptHolds)("does not bypass the dossier's script gate: %s", (text) => {
    expect(screenFindingsText(text)).toBeUndefined();
    expect(dossierPrivacyRule(text)).toBe("unscreened_script");
  });
  it("preserves W332 contact verdicts except four explicitly restored W396 ranges; literal compliance omits contacts", () => {
    expect(contacts).toHaveLength(102);
    for (const row of contacts) {
      // W396: live passed T01 (telephone), T02 (bare pair), T03 (contact) and T04 (study range).
      // Two four-digit numbers separated by a range dash read as a range whatever word precedes
      // them; a contact in that exact shape cannot be distinguished from a range by shape alone.
      // The original verdicts remain in the fixture; only these four change.
      const restoredRange = ["T01", "T02", "T03", "T04"].includes(row.id);
      expect(screenFindingsText(row.text) ?? null, row.id).toBe(restoredRange ? null : row.f);
      expect(dossierPrivacyRule(row.text) ?? null, row.id).toBe(restoredRange ? null : row.d);
      // Known contact-only field: omit it. Mixed case: retain the independently known figure
      // without the contact. This is a fixture-truth exercise, not a contact/meaning detector.
      if (row.withoutContact !== null) {
        expect(screenFindingsText(row.withoutContact), row.id).toBeUndefined();
        expect(dossierPrivacyRule(row.withoutContact), row.id).toBeUndefined();
      }
    }
  });
});
