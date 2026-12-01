import { undoLessonFollowThroughUniversal } from "./helpers/undo-lesson-follow-through-universal.js";
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { getProtocolManifest, loadProtocol as loadCurrentProtocol, protocolNamedElements, protocolSections }
  from "../packages/protocol/src/index.js";
import { undoLessons81And83 } from "./helpers/undo-lessons-81-83.js";
import { HRP_20_6_47_SHA256, undoOpenDiscovery527 } from "./helpers/undo-open-discovery-527.js";

/**
 * HRP 20.6.47 exactly: since HRP 20.6.48 (owner answer 424a, AskRigor#527) the current file is rewound first, so these
 * tests keep checking what 20.6.47 added against its own bytes.
 */
async function loadProtocol(protocol: "hrp"): Promise<string> {
  const text = undoOpenDiscovery527(await loadCurrentProtocol(protocol));
  expect(hash(text)).toBe(HRP_20_6_47_SHA256);
  return text;
}

/** The owner's approved words (owner answer 422a, 26 Nov 2026), copied exactly. */
const LESSON_81 = `<Rule name="OtherOptionsAreNotEvidenceAgainst" priority="Critical">Another option that may also work is not evidence against the one asked about. Other options, how popular they are, or their evidence never lower the answer's estimate of whether the asked-about option works, or its confidence in it, whether by what it says, by the order it gives or by its tone. Say that one option works better than another only when a study compared them directly, or an analysis compared them through a shared comparison treatment; name that study, what it found, and how closely its people and doses match the question. Otherwise describe each option's evidence separately and say that no comparison was found. Saying which option has more or stronger evidence, or which one a guideline prefers, is allowed when it is said as exactly that; it is not a finding that the asked-about option works less well.</Rule>`;
const LESSON_83 = "For a study read in full, also say what the reading found, in plain words and specific to that study: what makes its result trustworthy, or the problems that most affect the claim it supports (for example, no comparison group, few people, a short follow-up, or people unlike the reader). Give more words to a study central to the answer and at least one sentence to a minor one. A validated method audit shows the reading was done, not that the study is sound: never let that label, or a general phrase that would fit any study, stand in for what the reading found.";
/** SHA-256 of origin/main's protocols/HRP_Full.xml (HRP 20.6.46) when these two additions were made. */
const HRP_20_6_46 = "d7dd99297c422faa381ef4ecb0db1a95ed0ad27ed52a1f574fc458c47dab6e65";
const WIDTH = 118;

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const flat = (text: string) => text.replace(/\s+/gu, " ").trim();

/** The one element with this name, with its exact XML. */
function element(text: string, name: string) {
  const [found, ...others] = protocolNamedElements(text, name);
  expect(others, name).toEqual([]);
  const xml = Buffer.from(text).subarray(found!.byte_start, found!.byte_end_exclusive).toString("utf8");
  return { ...found!, xml };
}

/** Lesson 83's lines inside StudyReadDepthDisclosure: from its first words to the line before the rule closes. */
function lesson83Lines(ruleXml: string): string[] {
  const lines = ruleXml.split("\n");
  const first = lines.findIndex((line) => line.startsWith("   For a study read in full,"));
  expect(first).toBeGreaterThan(0);
  expect(lines.at(-1)).toBe("  </Rule>");
  return lines.slice(first, -1);
}

/** Every Rule element, named or not, in document order; HRP's rules are never nested or self-closing. */
function rules(text: string): string[] {
  const blocks = [...text.matchAll(/<Rule\b[^>]*>[\s\S]*?<\/Rule>/gu)].map(([block]) => block);
  expect(blocks).toHaveLength(text.match(/<Rule\b/gu)!.length);
  expect(blocks.filter((block) => block.slice(1).includes("<Rule"))).toEqual([]);
  return blocks;
}

/** Opening tags of the rules, other than lesson 81's, whose bytes differ between the two versions. */
function changedRules(current: string, previous: string): string[] {
  const before = rules(previous);
  const now = rules(current).filter((block) => block !== LESSON_81);
  expect(now).toHaveLength(before.length);
  return now.flatMap((block, index) => block === before[index] ? [] : [/^<Rule\b[^>]*>/u.exec(block)![0]]);
}

describe("HRP 20.6.47: lessons #81 and #83 (owner answer 422a)", () => {
  it("keeps the owner's approved words exactly", () => {
    expect(hash(LESSON_81)).toBe("65472579132996504c93da62a8079c8284701b54558eb23cf27c2a36ab7b661c");
    expect(hash(LESSON_83)).toBe("0328d3f4fc655639dfb157c91cdf59981ad893316c173f8a5395f71cde92a3a8");
  });

  it("names the new version and puts its revision first", async () => {
    const text = await loadProtocol("hrp");
    expect(text.split('<Protocol name="HRP" version="20.6.47" revisionDate="2026-11-26"')).toHaveLength(2);
    // Since HRP 20.6.48 the running file is newer; its own test checks its manifest.
    await expect(getProtocolManifest("hrp")).resolves.toMatchObject({ name: "HRP", version: "20.6.49" });
    expect(text).toContain(' <RevisionHistory>\n  <Revision version="20.6.47" priority="Critical">\n' +
      "   Owner-approved question 422 (2026-11-26, answer a): ");
    const revision = /  <Revision version="20\.6\.47" priority="Critical">[\s\S]*?<\/Revision>/u.exec(text)![0];
    expect(flat(revision)).toContain("OtherOptionsAreNotEvidenceAgainst, after CrossAgentRankingResolution");
    expect(flat(revision)).toContain("StudyReadDepthDisclosure: for a study read in full");
    for (const line of revision.split("\n")) expect(line.length).toBeLessThanOrEqual(WIDTH);
    expect(text.indexOf('<Revision version="20.6.47"')).toBeLessThan(text.indexOf('<Revision version="20.6.46"'));
  });

  it("adds lesson 81 byte for byte as the rule right after CrossAgentRankingResolution", async () => {
    const text = await loadProtocol("hrp");
    expect(text.split(`\n  ${LESSON_81}\n`)).toHaveLength(2);
    expect(text.split('<Rule name="OtherOptionsAreNotEvidenceAgainst"')).toHaveLength(2);
    const rule = element(text, "OtherOptionsAreNotEvidenceAgainst");
    expect(rule).toMatchObject({ tag: "Rule", section: "ComparisonEstimandAndDoseExposureIntegrityGate", xml: LESSON_81 });
    const previous = element(text, "CrossAgentRankingResolution");
    expect(previous).toMatchObject({ tag: "Rule", section: rule.section });
    const bytes = Buffer.from(text);
    expect(bytes.subarray(previous.byte_end_exclusive, rule.byte_start).toString("utf8")).toBe("\n\n  ");
    const close = "\n </ComparisonEstimandAndDoseExposureIntegrityGate>\n";
    expect(bytes.subarray(rule.byte_end_exclusive, rule.byte_end_exclusive + Buffer.byteLength(close)).toString("utf8"))
      .toBe(close);
    const order = rules(text);
    expect(order[order.indexOf(LESSON_81) - 1]).toMatch(/^<Rule name="CrossAgentRankingResolution" /u);
  });

  it("adds lesson 83 to StudyReadDepthDisclosure after its funding paragraph, in the rule's own wrapping", async () => {
    const text = await loadProtocol("hrp");
    const rule = element(text, "StudyReadDepthDisclosure");
    expect(rule).toMatchObject({ tag: "Rule", section: "UniversalFullTextAcquisitionProtocol" });
    const lines = lesson83Lines(rule.xml);
    const all = rule.xml.split("\n");
    expect(all[all.indexOf(lines[0]!) - 1]).toBe("   maker.");
    // Only line breaks and the rule's three-space indent stand where the approved text has single spaces.
    expect(lines.map((line) => line.slice(3)).join(" ")).toBe(LESSON_83);
    for (const [index, line] of lines.entries()) {
      expect(line).toMatch(/^ {3}\S/u);
      expect(line.length, line).toBeLessThanOrEqual(WIDTH);
      if (index > 0) expect(`${lines[index - 1]!} ${line.trim().split(" ")[0]!}`.length).toBeGreaterThan(WIDTH);
    }
    expect(flat(rule.xml).endsWith(`${LESSON_83} </Rule>`)).toBe(true);
    expect(flat(text).split(LESSON_83)).toHaveLength(2);
  });

  it("changes no other rule's text and no other byte: without the additions the file is origin/main's", async () => {
    const text = await loadProtocol("hrp");
    const previous = undoLessons81And83(text);
    expect(hash(previous)).toBe(HRP_20_6_46);
    expect(undoLessons81And83(previous)).toBe(previous);
    expect(rules(text)).toHaveLength(rules(previous).length + 1);
    expect(changedRules(text, previous)).toEqual(['<Rule name="StudyReadDepthDisclosure" priority="Critical">']);
    const now = element(text, "StudyReadDepthDisclosure").xml;
    expect(now.replace(`\n${lesson83Lines(now).join("\n")}`, "")).toBe(element(previous, "StudyReadDepthDisclosure").xml);
    expect(element(text, "CrossAgentRankingResolution").xml).toBe(element(previous, "CrossAgentRankingResolution").xml);
    expect(previous).not.toContain("OtherOptionsAreNotEvidenceAgainst");
    expect(flat(previous)).not.toContain("also say what the reading found");
  });

  it("would catch a changed word in any other rule", async () => {
    const text = await loadProtocol("hrp");
    const previous = undoLessons81And83(text);
    const tampered = text.replace("Before strict ordinal ranking,", "Before any ordinal ranking,");
    expect(tampered).not.toBe(text);
    expect(() => undoLessons81And83(tampered)).toThrow("LESSONS_81_83_REWIND_SHA_MISMATCH");
    expect(changedRules(tampered, previous)).toEqual([
      '<Rule name="CrossAgentRankingResolution" priority="Critical">',
      '<Rule name="StudyReadDepthDisclosure" priority="Critical">',
    ]);
  });

  it("leaves every module's index line, the always-loaded core and Universal unchanged", async () => {
    const text = await loadProtocol("hrp");
    const now = protocolSections("hrp", text);
    const before = protocolSections("hrp", undoLessons81And83(text));
    // RevisionHistory (not loaded for research) takes its index line from its newest entry.
    const index = (sections: typeof now) => sections.map(({ name, summary, core, runtime }) =>
      ({ name, summary: name === "RevisionHistory" ? "" : summary, core, runtime }));
    expect(index(now)).toEqual(index(before));
    expect(now.find(({ name }) => name === "RevisionHistory")).toMatchObject({ runtime: false, core: false });
    expect(now.find(({ name }) => name === "RevisionHistory")!.summary)
      .toMatch(/^Owner-approved question 422 \(2026-11-26, answer a\): /u);
    expect(now.filter(({ sha256 }, ordinal) => sha256 !== before[ordinal]!.sha256).map(({ name }) => name))
      .toEqual(["RevisionHistory", "ComparisonEstimandAndDoseExposureIntegrityGate", "UniversalFullTextAcquisitionProtocol"]);
    expect(now.filter(({ core }) => core).reduce((sum, { bytes }) => sum + bytes, 0)).toBe(39_983);
    for (const name of ["ComparisonEstimandAndDoseExposureIntegrityGate", "UniversalFullTextAcquisitionProtocol"])
      expect(now.find((section) => section.name === name)).toMatchObject({ core: false, runtime: true, pages: 1 });
    const universal = await undoLessonFollowThroughUniversal(await loadCurrentProtocol("universal"));
    expect(universal).toContain('version="20.5.46" revisionDate="2026-10-21"');
    expect(hash(universal)).toBe("e313306b09da7e359ea326a44c3850af020acbb2550c30bb2cddf46dc6074d9e");
  });
});
