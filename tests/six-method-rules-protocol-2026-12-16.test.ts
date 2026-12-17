import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  coreSectionNames, loadProtocol, protocolNamedElements, protocolSections,
} from "@askrigor/protocol";
import { undoSourceReading493Hrp } from "./helpers/undo-source-reading-493.js";
import { undoSixMethodRules } from "./helpers/undo-six-method-rules.js";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const normalize = (text: string) => text.trim().replace(/\s+/gu, " ");
const current = await loadProtocol("hrp");
const hrp = undoSourceReading493Hrp(current);
const prior = undoSixMethodRules(hrp);

function rule(text: string, name: string, section: string): string {
  const matches = protocolNamedElements(text, name);
  expect(matches).toHaveLength(1);
  const item = matches[0]!;
  expect(item).toMatchObject({ tag: "Rule", section });
  return Buffer.from(text).subarray(item.byte_start, item.byte_end_exclusive).toString();
}

function core(text: string) {
  const bytes = Buffer.from(text);
  const sections = protocolSections("hrp", text).filter(({ core }) => core);
  expect(sections.map(({ name }) => name).sort()).toEqual([...coreSectionNames("hrp")].sort());
  return Object.fromEntries(sections.map(({ name, byte_start, byte_end_exclusive }) =>
    [name, bytes.subarray(byte_start, byte_end_exclusive).toString()]));
}

describe("research methods approved in 525.7a", () => {
  it.each([
    ["MinimalImportantDifferenceAndCoreOutcomes", "HardOutcomesFirst",
      "4202fc578dac655d9c0466421f7b198b3359d5e4b446202a695c0937234b7d2c"],
    ["AIPerformanceClaims", "ModelCalibration",
      "0d5d6657f876f5b571f523b90f0e1065ae6a494fb258077acfd3adf4992df9b8"],
    ["ResultsThatDependOnAnalysisChoices", "Multiplicity",
      "6327fa21aeb0a7536ab07eebf3eace4655aea55813d9dabc5e67292160ed7550"],
    ["MissingStudiesAndPredictionIntervals", "MetaAnalysisInputQuality",
      "c9e20e98ba4a4fba6778ee23f43903606bde21b714afa30cc188f4bb0e31989f"],
    ["LowPowerOverstatesSignificantEffects", "MissingStudiesAndPredictionIntervals",
      "5decdfe09ab49ebc9bd65d716daca2abc6ab729cfc7c34cdbb82219004f0ee07"],
  ])("places %s at its approved location with its exact text", (name, neighbor, hash) => {
    const section = "StatisticalAndClinicalInterpretation";
    const element = rule(hrp, name, section);
    expect(element.startsWith(`<Rule name="${name}" priority="High">`)).toBe(true);
    expect(hrp).toContain(`${rule(hrp, neighbor, section)}\n\n  ${element}`);
    expect(sha(normalize(element.slice(element.indexOf(">") + 1, element.lastIndexOf("<"))))).toBe(hash);
    expect(protocolNamedElements(prior, name)).toHaveLength(0);
  });

  it("appends F after the five original sentences in the Critical reference-class rule", () => {
    const name = "RiskAdjectiveRequiresReferenceClass";
    const section = "ResearchQuestionAndEstimandGate";
    const original = rule(prior, name, section);
    const current = rule(hrp, name, section);
    expect(original.startsWith('<Rule name="RiskAdjectiveRequiresReferenceClass" priority="Critical">')).toBe(true);
    const prefix = original.slice(0, original.lastIndexOf("</Rule>")).trimEnd();
    expect(sha(normalize(prefix.slice(prefix.indexOf(">") + 1)))).toBe("a130ff1b29da04e187ab4b7183f4c80cbe27111844966c50749fba87c75afb74");
    expect(current.startsWith(prefix + "\n")).toBe(true);
    const addition = current.slice(prefix.length, current.lastIndexOf("</Rule>"));
    expect(sha(normalize(addition))).toBe("a8714d447d7236c560c9fd11618f5c64e9093d3f45ed48f94454df0cead9b0b8");
  });

  it("excludes the search note and optional design calculation", () => {
    expect(normalize(hrp)).not.toContain("The prompt-wording part rests on search only.");
    expect(normalize(hrp)).not.toContain("a design calculation across several plausible true effects");
  });

  it("preserves every HRP core section through the six edits", () => {
    const current = core(hrp);
    expect(current).toEqual(core(prior));
    expect(Buffer.byteLength(Object.values(current).join("\n\n"))).toBe(39_995);
  });

  it("binds the new manifest and first revision to the previous draft", async () => {
    await expectCurrentProtocol("hrp", current);
    expect(hrp).toContain('<Protocol name="HRP" version="20.6.56" revisionDate="2026-12-17"');
    expect(hrp).toMatch(/<RevisionHistory>\s*<Revision version="20\.6\.56" priority="High">\s*Owner answer 525\.7a/u);
    expect(sha(hrp)).toBe("88ce021bb3eee839ffe0d90ce2f2f03cff63553f0b0e7ec50c81f00f1dac0ae9");
    expect(sha(prior)).toBe("a6f614bbbaf6ca0a406a5b34fb9f6d64ec13a9f5f5cc57d270ced16a9f98dbe2");
  });
});

describe("later method judgment cases", () => {
  const cases = JSON.parse(readFileSync(new URL(
    "../evaluation/rule-cases-525-7a/cases.json", import.meta.url), "utf8",
  )) as Array<{ id: string; rule: string; kind: string; modelled_on: string; outside_health: boolean;
    setup: string; pass: string; fail: string }>;
  it("retains the setup, judgment criteria and provenance", () => {
    expect(cases).toHaveLength(37);
    for (const row of cases) {
      for (const value of [row.setup, row.pass, row.fail, row.modelled_on]) expect(value).toMatch(/\S/u);
      expect(typeof row.outside_health).toBe("boolean");
      expect(["must_act", "must_stay_quiet"]).toContain(row.kind);
    }
  });

  it.each([
    ["A", 6], ["B", 6], ["C", 6], ["D", 6], ["E", 8], ["F", 5],
  ] as const)("keeps each %s case, including when to stay quiet", (letter, count) => {
    const rows = cases.filter((row) => row.rule === letter);
    expect(rows.map(({ id }) => id).sort()).toEqual(Array.from({ length: count }, (_, i) => letter + (i + 1)));
    expect(rows.some((row) => row.kind === "must_act")).toBe(true);
    expect(rows.some((row) => row.kind === "must_stay_quiet")).toBe(true);
    if (letter !== "A") expect(rows.some((row) => row.outside_health)).toBe(true);
  });
});
