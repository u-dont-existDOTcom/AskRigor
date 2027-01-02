import { describe, expect, it } from "vitest";
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import { renderOfficialWarningsSection } from "../apps/research-mcp/src/atlas/pages.js";
import type { ShownFinding } from "../apps/research-mcp/src/atlas/page-data.js";
import { officialWarningDisplayFailures, shownOfficialWarnings } from "../apps/research-mcp/src/atlas/official-warning-display.js";

describe("W72 declared search results", () => {
  const cases = [
    [undefined, "The AI that wrote this finding says it"],
    [{ read_by: "ai", chosen_by: "person" }, "AskRigor's reviewer says an AI"],
    [{ read_by: "person", chosen_by: "person" }, "AskRigor's reviewer says they"],
  ] as const;

  for (const [reviewer, speaker] of cases) {
    it(`attributes both unsuccessful searches to ${speaker}`, () => {
      const declaration = (entry: unknown) => ({ entries: [entry], ...(reviewer === undefined ? {} : { reviewer }) });
      expect(shownOfficialWarnings(declaration({ status: "none_found", where: "Example Medicines Office" }))?.[0]?.lines)
        .toEqual([`${speaker} looked for an official source in Example Medicines Office and found none.`]);
      expect(shownOfficialWarnings(declaration({ status: "could_not_open", where: "Example Medicines Office", url: "https://medicine.example/label" }))?.[0])
        .toMatchObject({ lines: [`${speaker} found an official source at Example Medicines Office but could not open it.`],
          link: "https://medicine.example/label" });
    });
  }
});

const exampleRead = {
  status: "read" as const, agency: "Example Medicines Office", country: "Exampleland", product: "Example A",
  form: "tablet", route: "oral", use: "Adults", source_type: "label" as const, printed_date: "2024",
  opened_on: "2026-12-24", url: "https://medicine.example/label",
  warnings: [{ warning: "The label describes an invented interaction.", basis: "reports_unknown_rate" as const, evidence: "Rate unknown." }],
  withdrawal: {year: 2019, reason: "Invented safety signal.", after: "Reintroduced in a different form."},
};

describe("W72 warning-first reading order", () => {
  for (const [reviewer, prefix, reader] of [
    [undefined, "the AI that wrote this finding", "The AI that wrote this finding says it read the label"],
    [{read_by:"ai",chosen_by:"person"}, "AskRigor's reviewer", "An AI read this label for AskRigor's reviewer"],
    [{read_by:"person",chosen_by:"person"}, "AskRigor's reviewer", "AskRigor's reviewer read this label"],
  ] as const) {
    it(`keeps a short speaker line and mismatch before warnings; metadata afterwards: ${reader}`, () => {
      const entry = {...exampleRead, status:"read_other", product:"Example A injection", route:"injection", mismatch:"Different route."};
      const block = shownOfficialWarnings({entries:[entry], ...(reviewer === undefined ? {} : {reviewer})})?.[0]!;
      expect(block.lines).toEqual([
        `From the Exampleland label, according to ${prefix}:`,
        "Different product or use: Different route.",
        "The label describes an invented interaction. Evidence: Reports with unknown rate. Rate unknown.",
        "The source describes a withdrawal in Exampleland in 2019 of Example A injection: Invented safety signal. Afterwards: Reintroduced in a different form.",
        `${reader}. Source: Example Medicines Office (Exampleland), for Example A injection, tablet, injection; Adults (printed: 2024; opened: 2026-12-24).`,
        `The label lists more. ${reviewer ? "AskRigor's reviewer chose these" : "An AI chose these"}; AskRigor didn't check them.`,
      ]);
      expect(block.link).toBe(exampleRead.url);
      expect(block.linkText).toBe("Read the label");
    });
  }
});

function sectionText(finding: Pick<ShownFinding, "officialWarnings" | "officialWarningsWithheld">): string {
  const rendered = renderOfficialWarningsSection(finding as ShownFinding);
  if (!rendered) return "";
  function text(node: DefaultTreeAdapterTypes.Node): string {
    return "value" in node ? node.value : "childNodes" in node ? node.childNodes.map(text).join("") : "";
  }
  function lines(node: DefaultTreeAdapterTypes.Node): string[] {
    return "tagName" in node && (node.tagName === "p" || node.tagName === "h2") ? [text(node)]
      : "childNodes" in node ? node.childNodes.flatMap(lines) : [];
  }
  return lines(parseFragment(rendered.value)).join("\n");
}

it("W185 explains the missing denominator in the rendered warning without changing known counts", () => {
  const entry = {...exampleRead, warnings: [
    { warning: "An invented symptom.", basis: "human_rate", evidence: "The source states this figure.", rate: { reported: "2%", denominator: "unknown" } },
    { warning: "Another invented symptom.", basis: "human_rate", evidence: "The source gives counts.", rate: { events: 1, denominator: 50 } },
  ]};
  const text = sectionText({officialWarnings: shownOfficialWarnings({entries:[entry]})});
  expect(text).toContain("An invented symptom. Evidence: Rate in people; 2% (how many people used it isn't known). The source states this figure.");
  expect(text).toContain("Another invented symptom. Evidence: Rate in people; 1 of 50. The source gives counts.");
  expect(text).not.toContain("denominator");
});

describe("W72 words for a newcomer and complete rendered sections", () => {
  const withheld = "Official warnings\nOfficial warnings are on record for this page. They are not shown until their text has been checked for statements about people.";
  it("uses the owner's plain wording both for an entire withheld declaration and for a withheld source", () => {
    expect(sectionText({officialWarningsWithheld: true})).toBe(withheld);
    expect(sectionText({officialWarnings: [{withheld: true, lines: [], link: null, linkText: "Source", readLabel: false}]})).toBe(withheld);
  });

  const readers = [
    ["Writing AI", undefined, "The AI that wrote this finding says it didn't look for official warnings."],
    ["Reviewer; AI read, reviewer chose", {read_by:"ai",chosen_by:"person"}, "AskRigor's reviewer says an AI didn't look for official warnings."],
    ["Reviewer; person read and chose", {read_by:"person",chosen_by:"person"}, "AskRigor's reviewer says they didn't look for official warnings."],
  ] as const;
  for (const [reader, reviewer, notLookedFor] of readers) {
    it(`renders all six states for ${reader}`, () => {
      const entries = [
        exampleRead,
        {...exampleRead,status:"read_other",product:"Example A solution",form:"solution",route:"injection",mismatch:"This label is for an injected solution, not the tablet."},
        {status:"none_found",where:"Example Medicines Office database"},
        {status:"could_not_open",where:"Example Medicines Office",url:"https://medicine.example/label"},
        {status:"not_looked_for"},
        {status:"not_applicable",reason:"Not about use of a medicine."},
      ];
      const sections = entries.map(entry => ({ state: entry.status, text: sectionText({
        officialWarnings: shownOfficialWarnings({entries:[entry], ...(reviewer === undefined ? {} : {reviewer})}),
      }) }));
      expect(sections[4]!.text).toBe("Official warnings\n" + notLookedFor);
      expect(sections[5]!.text).toBe("");
      expect(sections.slice(0,5).every(section => section.text.startsWith("Official warnings\n"))).toBe(true);
      expect(sections[0]!.text).toContain("Read the label");
      expect(sections[1]!.text).toContain("This label is for an injected solution, not the tablet.");
      expect(sections[2]!.text).toContain("found none.");
      expect(sections[3]!.text).toContain("could not open it.\nSource");
      if (process.env.W72_SHOW_SECTION_TEXT === "1") console.log("W72_SECTIONS", JSON.stringify({reader,sections}));
    });
  }
});

it("names the exact failed display checks without returning warning text; absence is not failure", () => {
  const badShape = {entries: [{...exampleRead, printed_date: "2024-02-30"}]};
  const badText = {entries: [{status: "none_found", where: "Contact example@medicine.example"}]};
  expect(officialWarningDisplayFailures(badShape)).toEqual(["declaration validation"]);
  expect(officialWarningDisplayFailures(badText)).toContain("contact-details check");
  expect(shownOfficialWarnings(badShape)).toBeUndefined();
  expect(shownOfficialWarnings(badText)).toBeUndefined();
  expect(officialWarningDisplayFailures({entries: [{status: "not_applicable", reason: "Not medicinal."}]})).toEqual([]);
  expect(officialWarningDisplayFailures(undefined)).toEqual([]);
});
