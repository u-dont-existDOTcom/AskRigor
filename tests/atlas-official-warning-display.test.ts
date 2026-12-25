import { describe, expect, it } from "vitest";
import { shownOfficialWarnings } from "../apps/research-mcp/src/atlas/official-warning-display.js";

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
        `${reader} from Example Medicines Office (Exampleland), for Example A injection, tablet, injection; Adults (printed: 2024; opened: 2026-12-24).`,
        `The label lists more. ${reviewer ? "AskRigor's reviewer chose these" : "An AI chose these"}; AskRigor didn't check them.`,
      ]);
      expect(block.link).toBe(exampleRead.url);
      expect(block.linkText).toBe("Read the label");
    });
  }
});
