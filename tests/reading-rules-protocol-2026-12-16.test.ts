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
import { undoReadingRules529 } from "./helpers/undo-reading-rules.js";

// W50, revised in W46 under 529a. Pin exact text, placement, manifest and reversibility.
const UNITS =
  "For a comparison the answer relies on, state what was assigned or exposed (a person, a body part, a period, a\n" +
  "   plot, a batch, a group), what was measured, and what the analysis counted as independent. Where measurements\n" +
  "   are linked (the same person or unit measured more than once or under both conditions, matched pairs, members of\n" +
  "   one assigned group), check whether the analysis and its interval take the link into account. If they do not,\n" +
  "   keep the estimate and say that the printed interval and p-value do not fit the design, which way they most\n" +
  "   likely err, and whether that could change the conclusion. For paired or repeated readings, identify the test\n" +
  "   behind the estimate and flag beside it any use of a separate-groups test on those readings, even if a chart\n" +
  "   shows the pairs. Check whether the test instead compared one summary per independent unit or the model\n" +
  "   accounted for the link. If the report leaves the test unclear, say so without assuming an error. Linked\n" +
  "   measurements compared with each other but analysed as separate groups usually have their uncertainty\n" +
  "   overstated. Linked measurements that share one condition but are counted as independent have it understated,\n" +
  "   and can show an effect where there is none. Where both occur or the direction cannot be told, say so.\n" +
  "   Recalculate only from figures the report gives. A mismatch limits the stated precision; it is not by itself a\n" +
  "   reason to dismiss the study.";
const TIMING =
  "Build both sentences from what the methods show was done, not from the study's labels. Where material, they\n" +
  "   reflect what was assigned and analysed (UnitsAssignedAndAnalysed) and when each measurement was taken relative\n" +
  "   to the treatment and to any event that provoked the outcome. For that sequence, place the first reading in\n" +
  "   relation to both treatment and the provoking event and say separately whether the outcome was measured when\n" +
  "   treatment began. Distinguish a missing measurement from silence in the report and from a recorded zero. A\n" +
  "   reading just before preventive treatment counts even if the event comes later. When treatment starts before the\n" +
  "   outcome develops, report the difference at the times measured. This design cannot establish relief of an\n" +
  "   already present outcome. A measurement cannot serve as the pretreatment baseline if a provoking event\n" +
  "   intervened between measurement and treatment.";
const CHART =
  "A chart or table shows what was measured, as it was measured. Label each value by when it was measured relative\n" +
  "   to the treatment and to any event between them; show a time that was not measured as not measured, never as\n" +
  "   zero or as an earlier value. Keep linked measurements linked: show the same units under two conditions as pairs\n" +
  "   or differences where the report gives them, and otherwise say on the figure that both sets come from the same\n" +
  "   units. If the study tested paired readings as though the groups were unrelated, identify that error on the\n" +
  "   figure itself even when the pairing is visible. Draw no comparison the reading did not support, and put a limit\n" +
  "   that changes the reading on the figure itself. Where the drawing tool cannot show this, use a table or words\n" +
  "   beside the figure.";

const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const record = JSON.parse(readFileSync(new URL(
  "./fixtures/protocol-edits/2026-12-16-reading-rules.json", import.meta.url), "utf8")) as {
  hrp: { from: { version: string; sha256: string }; to: { version: string; sha256: string }; edits: Array<[string, string]> };
};

describe("529a: reading rules, DesignClaimMatch's timing and the chart rule (HRP 20.6.55)", () => {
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
    expect(rule.text).toBe(`<Rule name="UnitsAssignedAndAnalysed" priority="High">\n   ${UNITS}\n  </Rule>`);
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
    const previous = undoReadingRules529(hrp.text);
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
