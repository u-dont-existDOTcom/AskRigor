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
  "For a comparison the answer relies on, state what was assigned or exposed (a person, a body part, a period, a plot,\n   " +
  "a batch, a group), what was measured, and what the analysis counted as independent. Where measurements are linked\n   " +
  "(the same person or unit measured more than once or under both conditions, matched pairs, members of one assigned\n   " +
  "group), check whether the analysis and its interval take the link into account. If they do not, keep the estimate\n   " +
  "and say that the printed interval and p-value do not fit the design, which way they most likely err, and whether\n   " +
  "that could change the conclusion. Linked measurements compared with each other but analysed as separate groups\n   " +
  "usually have their uncertainty overstated. Linked measurements that share one condition but are counted as\n   " +
  "independent have it understated, and can show an effect where there is none. Where both occur or the direction\n   " +
  "cannot be told, say so. Recalculate only from figures the report gives. A mismatch limits the stated precision; it\n   " +
  "is not by itself a reason to dismiss the study.";
const TIMING =
  "Build both sentences from what the methods show was done, not from the study's labels. Where material, they reflect\n   " +
  "what was assigned and analysed (UnitsAssignedAndAnalysed), and when each measurement was taken relative to the\n   " +
  "treatment and to any event that provoked the outcome. When treatment starts before the outcome develops, report the\n   " +
  "difference at the times measured. This design cannot establish relief of an already present outcome. A measurement\n   " +
  "cannot serve as the pretreatment baseline if a provoking event intervened between measurement and treatment.";
const CHART =
  "A chart or table shows what was measured, as it was measured. Label each value by when it was measured relative to\n   " +
  "the treatment and to any event between them; show a time that was not measured as not measured, never as zero or as\n   " +
  "an earlier value. Keep linked measurements linked: show the same units under two conditions as pairs or differences\n   " +
  "where the report gives them, and otherwise say on the figure that both sets come from the same units. Draw no\n   " +
  "comparison the reading did not support, and put a limit that changes the reading on the figure itself. Where the\n   " +
  "drawing tool cannot show this, use a table or words beside the figure.";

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
