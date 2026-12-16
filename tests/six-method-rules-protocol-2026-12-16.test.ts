import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  coreSectionNames, loadProtocol, protocolNamedElements, protocolSections, type ProtocolName,
} from "@askrigor/protocol";
import { undoSixMethodRules } from "./helpers/undo-six-method-rules.js";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const normalize = (text: string) => text.trim().replace(/\s+/gu, " ");
const hrp = await loadProtocol("hrp");
const prior = undoSixMethodRules(hrp);

function rule(text: string, name: string, section: string): string {
  const matches = protocolNamedElements(text, name);
  expect(matches).toHaveLength(1);
  const item = matches[0]!;
  expect(item).toMatchObject({ tag: "Rule", section });
  return Buffer.from(text).subarray(item.byte_start, item.byte_end_exclusive).toString();
}

function core(protocol: ProtocolName, text: string) {
  const bytes = Buffer.from(text);
  const sections = protocolSections(protocol, text).filter(({ core }) => core);
  expect(sections.map(({ name }) => name).sort()).toEqual([...coreSectionNames(protocol)].sort());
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

  it("preserves both served cores, with every Universal section pinned to the base", async () => {
    const current = core("hrp", hrp);
    expect(current).toEqual(core("hrp", prior));
    expect(Buffer.byteLength(Object.values(current).join("\n\n"))).toBe(39_995);
    const universal = core("universal", await loadProtocol("universal"));
    expect(Buffer.byteLength(Object.values(universal).join("\n\n"))).toBe(27_467);
    expect(Object.fromEntries(Object.entries(universal).map(([name, text]) => [name, sha(text)]))).toEqual({
      priority: "b4713433eb2b3d09ac44e12beafab2088b63e4cd1ace62a5b5900844fec91a7b",
      epistemics: "23e47dbe33107b78d92c6ebf7d0a6ab99aaa4f12055bfb9b17116787d63e42ea",
      sources: "91a104bdd5e76aeb7c020380f2a0247d0802f02c886c31006169ccbdd0afc408",
      untrusted_content: "3e4f2f3ff2a8cb97fe3cf519d13ba924798512c3097cb3df951a4612c41a5136",
      reasoning_style: "067876743a65fc73a45f75d034e6220a9749f6dd09b4e969bfaf16b06ed3099f",
      corrections_and_calibration: "8465165b3f5253c989e69ef02a1348ae8215ba3aca2ea1b058b9cb34df048078",
      health_labs_supplements_environmental_health: "3cd03768d7847109ce33d8ca5d79a16a1fd65ed0dd925b5231d827b0f66de2ce",
      null_evidence_and_safety_language: "dcb222de218c01e6b8cae83bf2dd99486ce64acc0dc04f485c68487f10596a8b",
      output_style: "3c2b886875ac27012a301f7d3232123b64ab516863835d62279aeac50a05ae84",
    });
  });

  it("binds the new manifest and first revision to the previous draft", async () => {
    await expectCurrentProtocol("hrp", hrp);
    expect(hrp).toContain('<Protocol name="HRP" version="20.6.56" revisionDate="2026-12-16"');
    expect(hrp).toMatch(/<RevisionHistory>\s*<Revision version="20\.6\.56" priority="High">\s*Owner answer 525\.7a/u);
    expect(sha(hrp)).toBe("550040023ac580e4f661e164ec36c6b15b32b6245282de3773cba08413f394ec");
    expect(sha(prior)).toBe("f038ec639973204205f97db909c022e0b1e4ca99b91df7d4188dbbee81b19c4a");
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
