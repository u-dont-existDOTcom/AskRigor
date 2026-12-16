import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { beforeAll, describe, expect, it } from "vitest";

import {
  coreSectionNames,
  getProtocolManifest,
  loadProtocolSectionSnapshot,
  protocolNamedElements,
  protocolSections,
  type ProtocolSectionSnapshot,
} from "../packages/protocol/src/index.js";
import { undoW50ReadingRules } from "./helpers/undo-w50-reading-rules.js";

// W50, revised in W46 under 529a. Pin exact text, placement, manifest and reversibility.
const UNITS =
  "For a comparison that matters, trace assignment or exposure, measurement and the unit treated as independent. When\n   " +
  "each person or other unit contributes both conditions, explain the pairing in the answer and check the test\n   " +
  "separately. If the authors applied an independent-groups test to the paired readings, flag that mismatch beside the\n   " +
  "estimate even when a chart shows the pairs. Distinguish tests on independent unit summaries from tests on the raw\n   " +
  "readings. Check matched pairs, repeated observations and assignment by group for the same issue. If the analysis is\n   " +
  "unclear, leave it unresolved. For a mismatch, retain the estimate and explain how the interval and p-value could\n   " +
  "mislead and whether the conclusion could change. With positive correlation, ignoring a pair across conditions tends\n   " +
  "to overstate uncertainty in a difference of means. Counting correlated observations within one condition separately\n   " +
  "can understate it. If effects compete or the direction is unclear, say so. Recalculate only with sufficient\n   " +
  "reported data.";
const TIMING =
  "Base both sentences on the methods, including the comparison units (UnitsAssignedAndAnalysed). When timing matters,\n   " +
  "place the first reading relative to treatment and any event that could change the outcome. Separately say whether\n   " +
  "symptoms or the relevant outcome were measured at treatment start and give that reading if available. Distinguish\n   " +
  "an explicit gap from unclear reporting and from a measured zero. An earlier value cannot stand in for the starting\n   " +
  "state across an intervening provocation. A reading immediately before preventive treatment can serve as baseline if\n   " +
  "the event comes later. Compare results at the observed times. Without evidence that the outcome already existed at\n   " +
  "treatment, do not infer relief. Leave onset, peak and recovery unresolved unless the observations establish them.";
const CHART =
  "On a chart or table comparing two observations per person, make clear that each pair comes from one participant.\n   " +
  "For other units, show the corresponding link. Show reported pairs or their differences when available. With only\n   " +
  "aggregate results, state what the two sets have in common on the figure without inventing individual values. Check\n   " +
  "the analysis as well (UnitsAssignedAndAnalysed). If a test for unrelated groups ignored those pairs, flag it on the\n   " +
  "display even if the pairing is visible. Give measurement times relative to the intervention and any intervening\n   " +
  "event. Mark relevant gaps without substituting zero or an earlier value. Keep material limits next to the result\n   " +
  "and use adjacent text if the display cannot carry them.";

const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const record = JSON.parse(readFileSync(new URL(
  "./fixtures/protocol-edits/2026-12-10-w50-reading-rules.json", import.meta.url), "utf8")) as {
  hrp: { from: { version: string; sha256: string }; to: { version: string; sha256: string }; edits: Array<[string, string]> };
};

describe("W50: reading rules, DesignClaimMatch's timing and the chart rule (HRP 20.6.55)", () => {
  let hrp: ProtocolSectionSnapshot;
  beforeAll(async () => { hrp = await loadProtocolSectionSnapshot("hrp"); });

  const only = (name: string) => {
    const elements = protocolNamedElements(hrp.text, name);
    expect(elements, name).toHaveLength(1);
    const [element] = elements;
    return { ...element!, text: Buffer.from(hrp.text).subarray(element!.byte_start, element!.byte_end_exclusive).toString("utf8") };
  };

  it("derives HRP 20.6.55 of 16 Dec 2026 from the file's bytes", async () => {
    expect(await getProtocolManifest("hrp")).toEqual({
      name: "HRP", version: "20.6.55", revisionDate: "2026-12-16", sha256: record.hrp.to.sha256,
    });
    expect(hash(hrp.text)).toBe(record.hrp.to.sha256);
  });

  it("adds UnitsAssignedAndAnalysed word for word, just before DesignClaimMatch in StudyDesignCapabilityMatrix", () => {
    const rule = only("UnitsAssignedAndAnalysed");
    expect(rule).toMatchObject({ tag: "Rule", section: "StudyDesignCapabilityMatrix" });
    expect(rule.text).toBe(`<Rule name="UnitsAssignedAndAnalysed">\n   ${UNITS}\n  </Rule>`);
    expect(hrp.text).toContain(`  </Design>\n\n  ${rule.text}\n\n  <Rule name="DesignClaimMatch" priority="Critical">`);
  });

  it("checks the units in the study audit", () => {
    const audit = only("DecisionImportantStudyAudit").text;
    expect(audit).toContain("   analysis population, the units assigned and analysed, sensitivity analyses, and enrolled, ");
  });

  it("adds the methods and timing guidance after DesignClaimMatch's two existing sentences", () => {
    expect(only("DesignClaimMatch").text).toBe(
      "<Rule name=\"DesignClaimMatch\" priority=\"Critical\">\n" +
      "   Before interpreting a finding, write one sentence stating what the design and comparator can estimate and one sentence\n" +
      "   stating what they cannot estimate. Include component-to-program scope and adverse-event capture limits when material.\n" +
      `   ${TIMING}\n  </Rule>`);
  });

  it("adds FiguresKeepWhatWasMeasured word for word after EvidenceTable, outside the core", () => {
    const rule = only("FiguresKeepWhatWasMeasured");
    expect(rule).toMatchObject({ tag: "Rule", section: "OutputFormatting" });
    expect(rule.text).toBe(`<Rule name="FiguresKeepWhatWasMeasured" priority="Medium">\n   ${CHART}\n  </Rule>`);
    expect(hrp.text).toContain(`${only("EvidenceTable").text}\n\n  ${rule.text}\n\n  <Rule name="ResearchOrchestrationPreflightOutput"`);
    expect(coreSectionNames("hrp")).not.toContain("OutputFormatting");
  });

  it("replays the recorded edits over 20.6.54 and rewinds them byte for byte, leaving the core and final check alone", () => {
    const previous = undoW50ReadingRules(hrp.text);
    expect(hash(previous)).toBe(record.hrp.from.sha256);
    expect(record.hrp.from.version).toBe("20.6.54");
    let replay = previous;
    for (const [before, after] of record.hrp.edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(hrp.text);

    const part = (text: string, name: string) => {
      const section = protocolSections("hrp", text).find((candidate) => candidate.name === name)!;
      return Buffer.from(text).subarray(section.byte_start, section.byte_end_exclusive).toString("utf8");
    };
    for (const name of [...coreSectionNames("hrp"), "FinalSelfCheck"]) {
      expect(part(hrp.text, name), name).toBe(part(previous, name));
    }
  });
});
