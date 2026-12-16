import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { beforeAll, describe, expect, it } from "vitest";

import {
  coreSectionNames,
  loadProtocolSectionSnapshot,
  protocolNamedElements,
  protocolSections,
  protocolTextPage,
  type ProtocolName,
  type ProtocolSectionSnapshot,
} from "../packages/protocol/src/index.js";
import { undoTenMethodsHrp, undoTenMethodsUniversal } from "./helpers/undo-ten-methods.js";

const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const record = JSON.parse(readFileSync(new URL(
  "./fixtures/protocol-edits/2026-12-09-ten-methods.json", import.meta.url), "utf8")) as Record<
    ProtocolName, { from: { sha256: string }; to: { sha256: string }; edits: Array<[string, string]> }
  >;

function namedElement(text: string, name: string, tag: string): string {
  const elements = protocolNamedElements(text, name);
  expect(elements).toHaveLength(1);
  const [element] = elements;
  expect(element!.tag).toBe(tag);
  return Buffer.from(text).subarray(element!.byte_start, element!.byte_end_exclusive).toString("utf8");
}

function sectionText(snapshot: ProtocolSectionSnapshot, name: string): string {
  const section = snapshot.sections.find((candidate) => candidate.name === name);
  expect(section).toBeDefined();
  return Buffer.from(snapshot.text).subarray(section!.byte_start, section!.byte_end_exclusive).toString("utf8");
}

function expectAgreedText(source: string, text: string, expectedHash: string): void {
  expect(source.split(text)).toHaveLength(2);
  expect(hash(text)).toBe(expectedHash);
}

function coreParts(name: ProtocolName, text: string) {
  const bytes = Buffer.from(text);
  const sections = protocolSections(name, text);
  return [...coreSectionNames(name)].map((sectionName) => {
    const section = sections.find(({ name }) => name === sectionName);
    expect(section?.core).toBe(true);
    return bytes.subarray(section!.byte_start, section!.byte_end_exclusive);
  });
}

describe("the ten agreed research methods", () => {
  let hrp: ProtocolSectionSnapshot;
  let universal: ProtocolSectionSnapshot;
  beforeAll(async () => {
    [hrp, universal] = await Promise.all([
      loadProtocolSectionSnapshot("hrp"),
      loadProtocolSectionSnapshot("universal"),
    ]);
  });

  it.each([
    ["earlier_detection_comparison", "diagnostic_accuracy", "cross_sectional",
      "d788942d8ad02d817448ade5ac5f22c6bb3e5414590a767e090c8ea28f2cfb3a"],
    ["test_negative_or_care_seeking_sample", "case_control", "case_only",
      "c98ab13f8a202a1efbdf6f914d7c54a6d669b0dcf16b35e15e73088d59911a18"],
    ["instrumental_variable_or_natural_assignment", "self_controlled_design", "bundle_or_program_evaluation",
      "d63f781e8a9950960fd9f16e9f95c38c7850faaca249ac6ed9ec2cbb1876a5fe"],
  ])("pins the %s design entry and its neighbors", (name, before, after, expectedHash) => {
    const matrix = sectionText(hrp, "StudyDesignCapabilityMatrix");
    const design = namedElement(hrp.text, name, "Design");
    expectAgreedText(hrp.text.replace(/\s+/gu, " "), design.replace(/\s+/gu, " "), expectedHash);
    expect(matrix).toContain(
      `${namedElement(hrp.text, before, "Design")}\n\n  ${design}\n\n  ${namedElement(hrp.text, after, "Design")}`,
    );
  });

  it.each([
    ["StudyTrustworthinessScreen", "</IntentAttributionScale>", '\n\n  <Rule name="RetractionAndAuthorDisputeAudit"',
      "160079d77ec29635fdcb241918878395ac16b2e1ebcd15ebd58b610d1724eaf4"],
    ["UnmeasuredCauseStrength", "CausalInferenceDiscipline", '\n\n  <Rule name="AdjustmentForMediatorsAndCommonEffects"',
      "a81ffdcec2e4e37e2950511aadc57ab306735399bc6a82ffb316f07150bce44e"],
    ["AdjustmentForMediatorsAndCommonEffects", "UnmeasuredCauseStrength", "\n </StatisticalAndClinicalInterpretation>",
      "bbe2700dfc24623174fea20de475cd36ab0fc5b2829f8b464ad43a1d99d8b160"],
    ["MissingOutcomeHandling", "SupportingChecks", '\n\n  <Rule name="RiskContextualization"',
      "12b836b8b7119f9b9fde9bffa5ca35018bd67c54f0b06aad6b756f62fc184b45"],
  ])("pins the %s rule and its placement", (name, before, after, expectedHash) => {
    const rule = namedElement(hrp.text, name, "Rule");
    const lines = rule.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(`<Rule name="${name}" priority="High">`);
    expect(lines[1]).toMatch(/^ {3}\S/u);
    expectAgreedText(hrp.text, lines[1]!.slice(3), expectedHash);
    const anchor = before.startsWith("</") ? before : namedElement(hrp.text, before, "Rule");
    expect(hrp.text).toContain(`${anchor}\n\n  ${rule}${after}`);
  });

  it("pins the last paragraph of QA9", () => {
    const step = namedElement(hrp.text, "QA9", "Step");
    const line = step.split("\n").at(-2)!;
    expect(line).toMatch(/^ {4}\S/u);
    expectAgreedText(hrp.text, line.slice(4), "681f739f952d58460dc940773f7003d56e1b2d9c7f627a227b8dcedb7b9d12f9");
    expect(step.endsWith(`    it from a causal effect.\n${line}\n   </Step>`)).toBe(true);
  });

  it("pins the recall paragraph inside SupportingChecks", () => {
    const lines = namedElement(hrp.text, "SupportingChecks", "Rule").split("\n");
    const index = lines.indexOf(
      "   differential reporting, and compare event counts with the analysis denominator, not an inappropriate enrolled one.",
    );
    expect(index).toBeGreaterThan(0);
    const line = lines[index + 1]!;
    expect(line).toMatch(/^ {3}\S/u);
    expectAgreedText(hrp.text, line.slice(3), "e22ab88cc69d9f89729c505905337d459efdce3ea61698b01d5d5d348b755ea6");
    expect(lines[index + 2]).toMatch(/^ {3}When aggregate and subgroup findings differ/u);
  });

  it("pins the conclusion-versus-result check beside the citation-entailment check", () => {
    const lines = sectionText(universal, "point_of_generation_checks").split("\n");
    const index = lines.findIndex((line) =>
      line.startsWith("Citation-entailment check: Verify that each important citation supports the exact attached claim"));
    expect(index).toBeGreaterThan(0);
    expectAgreedText(universal.text, lines[index + 1]!, "f3683ad0e6f4d574599b3f85624be85e9c9ee7b97d7ab0cc45ef23168273c5ec");
    expect(lines[index + 2]).toMatch(/^Whole-source check:/u);
  });

  it.each([
    ["hrp", "20.6.55", undoTenMethodsHrp],
    ["universal", "20.5.49", undoTenMethodsUniversal],
  ] as const)("replays and rewinds %s without changing its core", (name, version, rewind) => {
    const { text, manifest } = name === "hrp" ? hrp : universal;
    const delta = record[name];
    expect(manifest).toMatchObject({ version, revisionDate: "2026-12-09", sha256: delta.to.sha256 });
    const previous = rewind(text);
    expect(hash(previous)).toBe(delta.from.sha256);
    expect(rewind(previous)).toBe(previous);
    let replay = previous;
    for (const [before, after] of delta.edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(text);
    const currentParts = coreParts(name, text);
    expect(currentParts).toEqual(coreParts(name, previous));
    if (name === "hrp") {
      const served = currentParts.map((part) => part.toString("utf8")).join("\n\n");
      expect(protocolTextPage(Buffer.from(served), 1)).toMatchObject({ complete: true, text: served });
    }
  });
});

describe("owner answer 480a regression cases", () => {
  // Only the case identifiers, structure and declared coverage are checked here. A judge evaluates the response.
  const source = readFileSync(new URL("../docs/owner-regressions.md", import.meta.url), "utf8");
  const section = source.split("## Ten research methods (owner answer 480a)")[1]!.split("\n## ")[0]!;
  const rows = section.split("\n").filter((line) => line.startsWith("|") && line.includes("m480-"))
    .map((line) => line.slice(1, -1).split("|").map((cell) => cell.trim()));
  const ids = rows.map(([label]) => label!.match(/\(`m480-([a-z0-9-]+)`\)$/u)?.[1]);

  it("keeps unique IDs, prompts and distinct pass and fail criteria in the same table", () => {
    expect(ids).not.toContain(undefined);
    expect(new Set(ids).size).toBe(rows.length);
    expect(new Set(rows.map((row) => row[1])).size).toBe(rows.length);
    for (const [label, prompt, pass, fail, ...extra] of rows) {
      if (label!.endsWith("-act`)")) expect(label).toContain("· must act (");
      if (label!.endsWith("-quiet`)")) expect(label).toContain("· must stay quiet (");
      expect(extra, label).toHaveLength(0);
      expect(prompt, label).toMatch(/^".+"$/u);
      expect(pass, label).toMatch(/\S/u);
      expect(fail, label).toMatch(/\S/u);
      expect(pass, label).not.toBe(fail);
      // Detect literal copies only. Indirect clues and the accuracy of each key need review.
      expect(prompt, label).not.toContain(pass);
      expect(prompt, label).not.toContain(fail);
    }
  });

  it.each([
    ["earlier_detection_comparison", "detection-act", "detection-quiet"],
    ["StudyTrustworthinessScreen", "trust-act", "trust-quiet"],
    ["QA9 treatment choice", "choice-act", "choice-quiet"],
    ["UnmeasuredCauseStrength", "unmeasured-cause", "unmeasured-quiet"],
    ["test_negative_or_care_seeking_sample", "test-negative-act", "test-negative"],
    ["instrumental_variable_or_natural_assignment", "assignment-act", "assignment-quiet"],
    ["SupportingChecks recall", "recall-act", "recall-quiet"],
    ["AdjustmentForMediatorsAndCommonEffects", "adjustment-act", "adjustment-quiet"],
    ["Conclusion-versus-result check", "conclusion-act", "conclusion-quiet"],
    ["MissingOutcomeHandling", "missing-fewer", "missing-quiet"],
  ] as const)("requires a must-act and a must-stay-quiet case for %s", (_rule, act, quiet) => {
    expect(ids).toContain(act);
    expect(ids).toContain(quiet);
  });

  it("keeps the reverse-direction and survival examples alongside the missing-event example", () => {
    expect(ids).toEqual(expect.arrayContaining(["missing-more", "missing-hazard"]));
  });
});
