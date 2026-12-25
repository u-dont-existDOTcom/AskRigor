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
