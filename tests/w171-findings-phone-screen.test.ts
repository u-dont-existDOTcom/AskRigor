import { describe, expect, it } from "vitest";
import { screenFindingsText, withoutStudyForms } from "../apps/research-mcp/src/findings/text-screen.js";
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
