import { describe, expect, it } from "vitest";
import { ambiguousCountOnly, screenFindingsText, withoutStudyForms } from "../apps/research-mcp/src/findings/text-screen.js";
import { screenPrivateText } from "../apps/research-mcp/src/lessons/privacy-screen.js";
import { contactDetailKinds } from "../apps/research-mcp/src/atlas/contact-check.js";
import { dossierPrivacyRule } from "../apps/research-mcp/src/findings/dossier-privacy.js";

// Synthetic strings in national/international phone shapes, not contact records.
// The old verdict uses the unchanged default lesson screen and unchanged withoutStudyForms.
const cases = [
  ["US", "+1 (202) 555-0198", false, false],
  ["Canada", "(613) 555-0198", false, false],
  ["UK", "+44 20 7946 0198", false, false],
  ["France", "06 12 34 56 78", false, false],
  ["Germany", "tel 0301234567", false, false],
  ["Poland", "601 234 567", false, false],
  ["Spain", "612 345 678", false, false],
  ["Australia", "0412 345 678", false, false],
  ["India", "+91 98765 43210", false, false],
  ["Japan", "03-1234-5678", false, false],
  ["Brazil", "+55 (11) 91234-5678", false, false],
  ["China", "138 1234 5678", false, false],
  ["Egypt", "+20 100 123 4567", false, false],
  ["bare digit run", "0301234567", false, false],
  ["dots", "01.23.45.67.89", false, false],
  ["Unicode Arabic digits", "٠٥٠ ١٢٣ ٤٥٦٧", true, false],
  ["Unicode Hindi digits", "+९१ ९८७६५ ४३२१०", true, false],
  ["full width", "０６ １２ ３４ ５６ ７８", true, false],
  ["Unicode dash", "030–1234567", true, false],
  ["ISO", "Data cut-off 2025-06-30.", false, true],
  ["two dates", "The trial ran from 2019-03-01 to 2021-06-30.", false, true],
  ["record date", "Edition not identified by the page; web page as read 2026-12-26", false, true],
  ["dotted date", "26.12.2026", false, true],
  ["dotted year first", "2026.12.26", false, true],
  ["leap", "2024-02-29", false, true],
  ["not leap", "2025-02-29", false, false],
  ["invalid month", "2026-13-26", false, false],
  ["invalid day", "31.04.2026", false, false],
  ["mixed separator", "2026-12.26", true, false],
  ["written date", "26 December 2026", true, true],
  ["slash date", "12/26/2026", true, true],
  ["Arabic date", "٢٠٢٦-١٢-٢٦", true, true],
  ["trial registry", "EudraCT 2019-001234-12", false, true],
  ["EU CT suffix", "EU CT 2023-501234-12-00", false, true],
  ["ISRCTN", "ISRCTN84201936", false, true],
  ["ACTRN", "ACTRN12620000032954", false, true],
  ["DRKS", "DRKS00031842", false, true],
  ["NCT", "NCT01234567", true, true],
  ["PMID", "PMID 31234567", true, true],
  ["wrong registry length", "ISRCTN842019360", false, false],
  ["registry + phone", "ACTRN12620000032954 0301234567", false, false],
  ["registry + phone suffix", "EudraCT 2019-001234-12-1234", false, false],
  ["count", "1 200 000 people", false, true],
  ["two digit count", "12 345 678 patients", false, true],
  ["dotted count", "1.234.567 people", false, true],
  ["comma count", "1,234,567 people", true, true],
  ["narrow no-break count", "1\u202f200\u202f000 people", true, true],
  ["leading zero group", "01 234 567", false, false],
  ["international count shape", "+1 200 000", false, false],
  ["parenthesized trunk", "(1) 234 567", false, false],
  ["long group", "1 234 567 890", false, false],
  ["date next to phone", "2026-12-26 0301234567", false, false],
  ["phone next to date", "0301234567 2026-12-26", false, false],
  ["date plus short continuation", "+1 2026-12-26", false, false],
  ["date and phone separate", "2026-12-26; tel 0301234567", false, false],
  ["count and phone separate", "1 200 000 people; tel 0301234567", false, false],
  ["email beside date", "2026-12-26; example@example.org", false, false],
  ["personal narrative", "I was diagnosed on 2026-12-26.", false, false],
  // Claude's review: the exact form that originally lost the record card, and nearby counterexamples.
  ["version mark", "v2 (2024-03-15)", false, true],
  ["date with clock and UTC", "2026-12-26 08:22 UTC", false, true],
  ["ISO timestamp", "2026-12-26T08:22:10Z", false, true],
  ["date with seconds", "as of 2026-12-26 08:22:10", false, true],
  ["ISO range", "2019-03-01–2021-06-30", false, true],
  ["dotted range", "2019.03.01-2021.06.30", false, true],
  ["count range", "5 000 000–6 000 000 people", false, true],
  ["phone prefix with parenthesized date", "+1 (2026-12-26)", false, false],
  ["invalid clock seconds", "2026-12-26 08:22:99", false, false],
  ["timestamp next to phone", "2026-12-26 08:22 UTC tel 0301234567", false, false],
  ["invalid date range", "2019-03-01–2021-02-29", false, false],
  ["count range with 3-3-3 phone", "5 000 000–601 234 567", false, false],
  ["birth date ISO", "Date of birth: 1980-05-12", false, false],
  ["DOB ISO", "DOB 1980-05-12", false, false],
  ["born numeric", "born 12.05.1980", false, false],
  ["born ISO", "born 1980-05-12", false, false],
  ["French birth date", "né le 12.05.1980", false, false],
  ["German birth date", "Geboren am 12.05.1980", false, false],
  ["Spanish birth date", "fecha de nacimiento: 12.05.1980", false, false],
  ["Portuguese birth date", "data de nascimento: 12.05.1980", false, false],
  ["Italian birth date", "data di nascita: 12.05.1980", false, false],
  ["written birth date", "born 12 May 1980", true, false],
  ["slash DOB", "DOB 05/12/1980", true, false],
  ["French written birth date", "né le 12 mai 1980", true, false],
  ["German written birth date", "Geboren am 12 Mai 1980", true, false],
  ["Spanish written birth date", "nacido 12 mayo 1980", true, false],
  ["Portuguese written birth date", "nascido 12 maio 1980", true, false],
  ["Italian written birth date", "nato 12 maggio 1980", true, false],
  ["study field name", "Date of birth was recorded as a covariate.", true, true],
  ["group birth boundary", "Women born on 1 May 1950 or later were eligible.", true, true],
  ["phone with words", "Contact 601 234 567 for the record.", false, false],
  // Second review: the range itself is not a marked individual birth date.
  ["birth cohort days", "The 1946 birth cohort (born 3-9 March 1946)", true, true],
  ["birth cohort days comma", "The cohort, born 1-7 March 1958, was followed", true, true],
  ["birth days to", "born 3 to 9 March 1946", true, true],
  ["birth days and", "born 3 and 9 March 1946", true, true],
  ["birth month-first range", "born March 3-9, 1946", true, true],
  ["birth two written dates", "born 3 March 1946 to 9 March 1946", true, true],
  ["birth two dotted dates", "born 12.05.1980 and 18.05.1980", false, true],
  ["birth ISO range", "born 1980-05-12–1980-05-18", false, true],
  ["birth range then person's date", "born 3-9 March 1946; born 12 May 1980", true, false],
  ["birth label range", "DOB 3-9 March 1946", true, true],
  ["known limit numeric initials", "Patient M.K., 1980-05-12", false, true],
  ["known limit written initials", "Patient M.K., 12 May 1980", true, true],
  ["software open projects", "An analysis of 1,200 open-source projects on GitHub…", false, false],
  ["software figures", "Code to create the figures is on GitHub.", false, false],
] as const;

describe("W171 A: before and after, phone exceptions only", () => {
  it.each(cases)("%s: %s (old %s, new %s)", (_name, value, oldPass, newPass) => {
    expect(screenPrivateText(withoutStudyForms(value)) === undefined).toBe(oldPass);
    expect(screenFindingsText(value) === undefined).toBe(newPass);
  });

  it("a 3-3-3 aggregate count is refused but the suggested equivalent form passes", () => {
    expect(screenFindingsText("500 000 000 people")).toBe("direct_identifier");
    expect(screenFindingsText("500 million people")).toBeUndefined();
    expect(screenFindingsText("500 million people; tel 0301234567")).toBe("direct_identifier");
  });

  it("the count hint is restricted to rounded millions, not arbitrary phone-shaped 3-3-3 groups", () => {
    expect(ambiguousCountOnly("The registry covers 500 000 000 people.", "open_leads[0]")).toBe(true);
    expect(ambiguousCountOnly("Contact 601 234 567 for the record.", "open_leads[0]")).toBe(false);
    expect(ambiguousCountOnly("The registry covers 500 000 000 people; tel 0301234567.", "open_leads[0]")).toBe(false);
  });

  it("the record surface accepts the exact reviewed version, clock and range forms", () => {
    const field = "findings[0].record_citations[0].edition_or_version";
    for (const [, value] of cases.slice(58, 65)) expect(screenFindingsText(value, field), value).toBeUndefined();
    expect(screenFindingsText("+1 (2026-12-26)", field)).toBe("direct_identifier");
  });

  it("all marked birth-date values use the same findings and dossier reason in all six languages", () => {
    for (const [, value] of cases.slice(70, 86)) {
      expect(screenFindingsText(value), value).toBe("date_of_birth");
      expect(dossierPrivacyRule(value), value).toBe("date_of_birth");
    }
    expect(screenFindingsText("Date of birth was recorded as a covariate.")).toBeUndefined();
    expect(dossierPrivacyRule("Date of birth was recorded as a covariate.")).toBeUndefined();
    expect(screenFindingsText("born 3-9 March 1946; born 12 May 1980")).toBe("date_of_birth");
  });

  it("the record surface keeps its other contact checks and strict bare-number check", () => {
    const field = "findings[0].record_citations[0].edition_or_version";
    expect(screenFindingsText("Edition not identified by the page; web page as read 2026-12-26", field)).toBeUndefined();
    expect(screenFindingsText("2026-12-26 @synthetic_handle", field)).toBe("direct_identifier");
    expect(screenFindingsText("2026-12-26, 0301234567", field)).toBe("direct_identifier");
  });

  it("does not loosen the lesson or comment check, or the dossier's birth-date check", () => {
    expect(screenPrivateText("2026-12-26")).toBe("direct_identifier");
    expect(contactDetailKinds("601 234 567")).toContain("phone_number");
    expect(dossierPrivacyRule("Date of birth: 2026-12-26")).toBe("date_of_birth");
  });
});
