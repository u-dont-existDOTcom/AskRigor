import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  coreSectionNames, loadProtocol, protocolNamedElements, protocolSections, protocolTextPage,
} from "@askrigor/protocol";
import { undoSixMethodRules } from "./helpers/undo-six-method-rules.js";
import { undoSpreadAndOnePersonTrials } from "./helpers/undo-spread-and-one-person-trials.js";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const current = await loadProtocol("hrp");
const hrp = undoSixMethodRules(current);

function element(name: string, section: string, tag = "Rule", priority = "High"): string {
  const found = protocolNamedElements(hrp, name);
  expect(found).toHaveLength(1);
  const [item] = found;
  expect(item).toMatchObject({ section, tag });
  const xml = Buffer.from(hrp).subarray(item!.byte_start, item!.byte_end_exclusive).toString();
  if (tag === "Rule") expect(xml.startsWith(`<Rule name="${name}" priority="${priority}">`)).toBe(true);
  return xml.slice(xml.indexOf(">") + 1, xml.lastIndexOf("<")).trim().replace(/\s+/gu, " ");
}

function core(text: string) {
  const bytes = Buffer.from(text);
  const sections = protocolSections("hrp", text).filter((entry) => entry.core);
  expect(sections.map(({ name }) => name).sort()).toEqual([...coreSectionNames("hrp")].sort());
  return sections.map(({ byte_start, byte_end_exclusive }) => bytes.subarray(byte_start, byte_end_exclusive).toString());
}

describe("individual results and tests in one person (531a, 525.5a)", () => {
  it("uses the approved spread rule alone", () => {
    const spread = element("SpreadOfIndividualResults", "StatisticalAndClinicalInterpretation");
    expect(sha(spread)).toBe("eebe0573e6b89e4fc86c6052b9fb25018c41c8eca51ffae2c8167d7bd60f7340");
    for (const old of [
      "a similar spread suggests the average fits most people",
      "A clearly wider spread in the treated arm suggests people respond differently",
      "repeated treatment periods in the same people, or individual data",
      "treatment-related dispersion",
    ]) expect(spread).not.toContain(old);
  });

  it("inserts the approved design immediately after the self-controlled design", () => {
    const text = element("n_of_1_trial", "StudyDesignCapabilityMatrix", "Design");
    expect(text.startsWith("A planned trial")).toBe(true);
    expect(sha("a" + text.slice(1))).toBe("564f6e3ecce65326d17b8fa8591d40ebd03a6eda459cda6e5513c7586422102c");
    expect(text).not.toContain("a counted result");
    const section = protocolSections("hrp", hrp).find(({ name }) => name === "StudyDesignCapabilityMatrix")!;
    const matrix = Buffer.from(hrp).subarray(section.byte_start, section.byte_end_exclusive).toString();
    const ids = [...matrix.matchAll(/<Design id="([^"]+)"/gu)].map((m) => m[1]);
    expect(ids).toHaveLength(18);
    expect(ids.indexOf("self_controlled_design")).toBeGreaterThanOrEqual(0);
    expect(ids[ids.indexOf("self_controlled_design") + 1]).toBe("n_of_1_trial");
  });

  it("retains the original sentence and appends exactly the approved restart guidance", () => {
    const text = element("RechallengeWeight", "CrowdSourcedAndClinicalSignalAudit");
    const original = "Repeated withdrawal and rechallenge with temporal specificity increases signal strength but does not eliminate confounding. ";
    expect(text.startsWith(original + "When the person knew")).toBe(true);
    expect(sha("w" + text.slice(original.length + 1))).toBe("bd811a559408a06092379ab1c9109d99d33e6b26ed859f0fc859dd31be11c7a9");
    expect(text).not.toContain("large, quick and visible to others");
  });

  it("binds the first revision and manifest to the new bytes and restores the prior release", async () => {
    await expectCurrentProtocol("hrp", current);
    expect(hrp).toContain('<Protocol name="HRP" version="20.6.55" revisionDate="2026-12-17"');
    expect(hrp).toMatch(/<RevisionHistory>\s*<Revision version="20\.6\.55" priority="High">\s*Owner answers 491a and 496a/u);
    expect(sha(hrp)).toBe("a6f614bbbaf6ca0a406a5b34fb9f6d64ec13a9f5f5cc57d270ced16a9f98dbe2");
    const prior = undoSpreadAndOnePersonTrials(hrp);
    expect(sha(prior)).toBe("68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad");
    expect(core(hrp)).toEqual(core(prior));
    const page = Buffer.from(core(hrp).join("\n\n"));
    expect(page.length).toBe(39_995);
    expect(protocolTextPage(page, 1).complete).toBe(true);
  });
});

describe("later judgment cases", () => {
  const cases = JSON.parse(readFileSync(new URL(
    "../evaluation/rule-cases-525-4a-5a/cases.json", import.meta.url), "utf8",
  )) as Array<{ id: string; rule: string; kind: string; outside_health: boolean; misfire: string | null;
    setup: string; pass: string; fail: string }>;

  it("names all 36 cases and separates their setups from the scoring criteria", () => {
    const passages = [
      element("SpreadOfIndividualResults", "StatisticalAndClinicalInterpretation"),
      element("n_of_1_trial", "StudyDesignCapabilityMatrix", "Design"),
      element("RechallengeWeight", "CrowdSourcedAndClinicalSignalAudit"),
      element("ObjectiveSubjectiveSeparation", "CrowdSourcedAndClinicalSignalAudit", "Rule", "Critical"),
    ];
    const sentences = new Intl.Segmenter("en", { granularity: "sentence" });
    const ruleText = passages.flatMap((text) => [...sentences.segment(text)].map(({ segment }) => segment));
    const normalize = (text: string) => text.trim().replace(/\s+/gu, " ").toLowerCase();
    expect(cases).toHaveLength(36);
    for (const item of cases) {
      for (const field of [item.setup, item.pass, item.fail]) expect(field).toMatch(/\S/u);
      for (const answer of [item.pass, item.fail, ...ruleText]) {
        expect(normalize(item.setup), item.id).not.toContain(normalize(answer));
      }
      expect(["must_act", "must_stay_quiet"]).toContain(item.kind);
      expect(typeof item.outside_health).toBe("boolean");
      if (item.misfire !== null) expect(item.misfire).toMatch(/\S/u);
    }
  });

  it.each([
    ["spread", "S", 18], ["one_person_trial", "N", 7], ["stop_restart", "R", 11],
  ] as const)("covers %s including silence and transfer outside health", (rule, prefix, count) => {
    const rows = cases.filter((item) => item.rule === rule);
    expect(rows.map((item) => item.id).sort()).toEqual(
      Array.from({ length: count }, (_, i) => prefix + (i + 1)).sort(),
    );
    expect(rows.some((item) => item.kind === "must_act")).toBe(true);
    expect(rows.some((item) => item.kind === "must_stay_quiet")).toBe(true);
    expect(rows.some((item) => item.outside_health)).toBe(true);
  });
});
