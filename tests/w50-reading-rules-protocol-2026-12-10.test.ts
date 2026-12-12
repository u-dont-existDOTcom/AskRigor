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

// W50 (10 Dec 2026), bug reports 132 to 134. The three reading rules are owner answer 489a's words (units, blinding,
// delivery). DesignClaimMatch's timing sentence (redrafted after GPT's review on 12 Dec 2026) and the chart rule are
// drafts awaiting the owner's decision. Each is pinned word for word here.
const UNITS =
  "For a comparison the answer relies on, state what was assigned or exposed (a person, a body part, a period, a plot, " +
  "a batch, a group), what was measured, and what the analysis counted as independent. Where measurements are linked " +
  "(the same person or unit measured more than once or under both conditions, matched pairs, members of one assigned " +
  "group), check whether the analysis and its interval take the link into account. If they do not, keep the estimate " +
  "and say that the printed interval and p-value do not fit the design, which way they most likely err, and whether " +
  "that could change the conclusion. Linked measurements compared with each other but analysed as separate groups " +
  "usually have their uncertainty overstated. Linked measurements that share one condition but are counted as " +
  "independent have it understated, and can show an effect where there is none. Where both occur or the direction " +
  "cannot be told, say so. Recalculate only from figures the report gives. A mismatch limits the stated precision; it " +
  "is not by itself a reason to dismiss the study.";
const BLINDING =
  "Placebo, sham, blinded and \"purpose not disclosed\" say what was intended, not what people could tell. Where " +
  "knowing the assignment could change an outcome or how it is reported, say what was done to make the arms hard to " +
  "tell apart (look, taste, smell, sensation, procedure, side effects), who could still tell and by what cue, and what " +
  "any reported check of people's guesses showed and when it was made. Correct guesses can come from a real effect as " +
  "well as from a cue. Where a noticeable cue was left unmatched and nothing reported shows that people could not " +
  "tell, say so beside the result, for benefits and harms alike, and treat knowing as one explanation to test for " +
  "outcomes that people report or can influence, not as the default (NoFavoredExplanationPrivilege). That a study " +
  "used a control called placebo does not show that the treatment can be blinded.";
const COMPARATOR =
  "Say too how the control differed from the active treatment to the senses and in side effects, where that could " +
  "reveal the assignment (BlindingIsAFinding).";
const DELIVERY =
  "Where the result could depend on who delivers the program or on how it is adjusted to the person, record in the " +
  "supervision and dose-or-intensity fields who delivered it and with what training, and whether it was fixed in " +
  "advance or adjusted during delivery and by what rule. A claim that a null result came from poor delivery or from " +
  "the wrong version is a new hypothesis to test, not an explanation (AverageNullDoesNotRuleOutConditionalEffect).";
const TIMING =
  "Build both sentences from what the methods show was done, not from the study's labels. Where material, they " +
  "reflect what was assigned and analysed (UnitsAssignedAndAnalysed), whether people could tell the arms apart " +
  "(BlindingIsAFinding), who delivered the program and how it was adjusted (ExactProgramFingerprint), and when each " +
  "measurement was taken relative to the treatment and to any event that provoked the outcome. When treatment starts before " +
  "the outcome develops, report the difference at the times measured. This design cannot establish relief of an " +
  "already present outcome. A measurement cannot serve as the pretreatment baseline if a provoking event intervened " +
  "between measurement and treatment.";
const CHART =
  "A chart or table shows what was measured, as it was measured. Label each value by when it was measured relative " +
  "to the treatment and to any event between them; show a time that was not measured as not measured, never as zero " +
  "or as an earlier value. Keep linked measurements linked: show the same units under two conditions as pairs or " +
  "differences where the report gives them, and otherwise say on the figure that both sets come from the same units. " +
  "Draw no comparison the reading did not support, and put a limit that changes the reading on the figure itself. " +
  "Where the drawing tool cannot show this, use a table or words beside the figure.";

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

  it("derives HRP 20.6.55 of 10 Dec 2026 from the file's bytes", async () => {
    expect(await getProtocolManifest("hrp")).toEqual({
      name: "HRP", version: "20.6.55", revisionDate: "2026-12-10", sha256: record.hrp.to.sha256,
    });
    expect(hash(hrp.text)).toBe(record.hrp.to.sha256);
  });

  it("adds UnitsAssignedAndAnalysed word for word, just before DesignClaimMatch in StudyDesignCapabilityMatrix", () => {
    const rule = only("UnitsAssignedAndAnalysed");
    expect(rule).toMatchObject({ tag: "Rule", section: "StudyDesignCapabilityMatrix" });
    expect(rule.text).toBe(`<Rule name="UnitsAssignedAndAnalysed">\n   ${UNITS}\n  </Rule>`);
    expect(hrp.text).toContain(`  </Design>\n\n  ${rule.text}\n\n  <Rule name="DesignClaimMatch" priority="Critical">`);
  });

  it("adds BlindingIsAFinding word for word after NoDesignOrPublicationStatusReliabilityShortcut", () => {
    const rule = only("BlindingIsAFinding");
    expect(rule).toMatchObject({ tag: "Rule", section: "StudyMethodReliabilityGate" });
    expect(rule.text).toBe(`<Rule name="BlindingIsAFinding">\n   ${BLINDING}\n  </Rule>`);
    const previous = only("NoDesignOrPublicationStatusReliabilityShortcut").text;
    expect(hrp.text).toContain(`${previous}\n\n  ${rule.text}\n\n  <Rule name="DecisionImportantStudyAudit"`);
  });

  it("ends ExactComparatorIdentityAndComposition with the sentence on the control's cues", () => {
    expect(only("ExactComparatorIdentityAndComposition").text)
      .toMatch(new RegExp(`clarification\\.\\n {3}${escapeRegExp(COMPARATOR)}\\n {2}</Rule>$`, "u"));
  });

  it("adds the delivery sentences to ExactProgramFingerprint after the one ending \"or unrelated to surgery.\"", () => {
    expect(only("ExactProgramFingerprint").text)
      .toContain(`postoperative, or unrelated to surgery. ${DELIVERY} Missing material details are\n`);
  });

  it("adds the three items to the study audit list", () => {
    const audit = only("DecisionImportantStudyAudit").text;
    expect(audit).toContain(
      "   exact intervention and comparator components, dose or intensity, frequency, duration, supervision, " +
      "who delivered it, whether it was fixed or adjusted, fidelity, adherence,\n");
    expect(audit).toContain(
      "   allocation, concealment, feasible blinding and what shows it held, deviations, crossover, attrition, ");
    expect(audit).toContain("   analysis population, the units assigned and analysed, sensitivity analyses, and enrolled, ");
  });

  it("adds the methods-and-timing sentence after DesignClaimMatch's two existing sentences", () => {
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

  it("cites only rule names that exist once each", () => {
    for (const name of ["UnitsAssignedAndAnalysed", "BlindingIsAFinding", "ExactProgramFingerprint",
      "NoFavoredExplanationPrivilege", "AverageNullDoesNotRuleOutConditionalEffect"]) {
      expect(only(name).tag, name).toBe("Rule");
    }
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

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
