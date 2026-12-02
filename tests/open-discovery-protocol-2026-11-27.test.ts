import { undoLessonFollowThroughUniversal } from "./helpers/undo-lesson-follow-through-universal.js";
import { createHash } from "node:crypto";
import { undoRetractionDisputeAudit } from "./helpers/undo-retraction-dispute.js";

import { describe, expect, it } from "vitest";

import { getProtocolManifest, loadProtocol, protocolNamedElements, protocolSections } from "../packages/protocol/src/index.js";
import { HRP_20_6_47_SHA256, INVENTORY_LIST_20_6_47, INVENTORY_LIST_20_6_48, undoOpenDiscovery527 }
  from "./helpers/undo-open-discovery-527.js";

/**
 * The owner's approved words (owner answer 424a, 27 Nov 2026; AskRigor#527), copied exactly from the owner's decisions
 * page (question 424): the rule after its name and priority.
 */
const RULE_TEXT = "Apply to open requests for ways to address a health problem or goal, in any language. Do not widen " +
  "requests confined to named options, standard care, a diagnosis or a lookup; honour explicit limits; urgent action " +
  "comes first (SafetyAndScopeGate). Before candidates are chosen or read in depth, run an open discovery pass seeded " +
  "only by the condition, its stage and the outcomes that matter, never by a candidate's name: recent human studies, " +
  "reviews and registered trials of emerging or investigational options, with functional outcomes. A remembered " +
  "list, the plain answer, a plan's tasks or Atlas findings are not coverage. Record each discovery search and each " +
  "candidate family it surfaces; follow each up by name or record why not, and add it to the inventory. Report " +
  "striking uncontrolled signals as research priorities (PreserveSignal, SignalNotProtocol), never ranked against " +
  "controlled effects.";
const INVENTORY_ADDITION = "emerging or investigational options";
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

/** Every Rule element, in document order; HRP's rules are never nested or self-closing. */
function rules(text: string): string[] {
  const blocks = [...text.matchAll(/<Rule\b[^>]*>[\s\S]*?<\/Rule>/gu)].map(([block]) => block);
  expect(blocks).toHaveLength(text.match(/<Rule\b/gu)!.length);
  return blocks;
}

/** Opening tags of the rules, other than the new one, whose bytes differ between the two versions. */
function changedRules(current: string, previous: string): string[] {
  const before = rules(previous);
  const now = rules(current).filter((block) => !block.startsWith('<Rule name="OpenDiscoveryBeforeShortlist"'));
  expect(now).toHaveLength(before.length);
  return now.flatMap((block, index) => block === before[index] ? [] : [/^<Rule\b[^>]*>/u.exec(block)![0]]);
}

describe("HRP 20.6.48: OpenDiscoveryBeforeShortlist (owner answer 424a, AskRigor#527)", () => {
  it("keeps the owner's approved words exactly", () => {
    expect(hash(RULE_TEXT)).toBe("734b0083a705adb44228d919fe5b6b59644893f840a38c613ac909d6df5aaef5");
  });

  it("names the new version and puts its revision first", async () => {
    const text = undoRetractionDisputeAudit(await loadProtocol("hrp"));
    await expect(getProtocolManifest("hrp")).resolves.toEqual({
      name: "HRP", version: "20.6.49", revisionDate: "2026-11-30", sha256: hash(await loadProtocol("hrp")),
    });
    expect(hash(text)).toBe("c599319a6eee7df85363724da2b1cdf09979600124591f0e36d0c1e592f6b525");
    expect(text).toContain(' <RevisionHistory>\n  <Revision version="20.6.48" priority="Critical">\n' +
      "   Owner-approved question 424 (2026-11-27, answer a): AskRigor#527. ");
    const revision = /  <Revision version="20\.6\.48" priority="Critical">[\s\S]*?<\/Revision>/u.exec(text)![0];
    expect(flat(revision)).toContain("Adds OpenDiscoveryBeforeShortlist, after TreatmentSpaceInventoryBeforeSelection");
    expect(flat(revision)).toContain("gains emerging or investigational options");
    for (const line of revision.split("\n")) expect(line.length).toBeLessThanOrEqual(WIDTH);
    expect(text.indexOf('<Revision version="20.6.48"')).toBeLessThan(text.indexOf('<Revision version="20.6.47"'));
  });

  it("adds the rule word for word right after TreatmentSpaceInventoryBeforeSelection, in its neighbours' wrapping", async () => {
    const text = undoRetractionDisputeAudit(await loadProtocol("hrp"));
    const rule = element(text, "OpenDiscoveryBeforeShortlist");
    expect(rule).toMatchObject({ tag: "Rule", section: "TreatmentLandscapeAndVideoSelectionGate" });
    const lines = rule.xml.split("\n");
    expect(lines[0]).toBe('<Rule name="OpenDiscoveryBeforeShortlist" priority="Critical">');
    expect(lines.at(-1)).toBe("  </Rule>");
    const body = lines.slice(1, -1);
    // Only line breaks and the rule's three-space indent stand where the approved text has single spaces.
    expect(body.map((line) => line.slice(3)).join(" ")).toBe(RULE_TEXT);
    for (const [index, line] of body.entries()) {
      expect(line).toMatch(/^ {3}\S/u);
      expect(line.length, line).toBeLessThanOrEqual(WIDTH);
      if (index > 0) expect(`${body[index - 1]!} ${line.trim().split(" ")[0]!}`.length).toBeGreaterThan(WIDTH);
    }
    const inventory = element(text, "TreatmentSpaceInventoryBeforeSelection");
    expect(inventory.section).toBe(rule.section);
    const bytes = Buffer.from(text);
    expect(bytes.subarray(inventory.byte_end_exclusive, rule.byte_start).toString("utf8")).toBe("\n\n  ");
    const next = element(text, "ExactProgramFingerprint");
    expect(bytes.subarray(rule.byte_end_exclusive, next.byte_start).toString("utf8")).toBe("\n\n  ");
    expect(flat(text).split(RULE_TEXT)).toHaveLength(2);
    expect(text.split('<Rule name="OpenDiscoveryBeforeShortlist"')).toHaveLength(2);
  });

  it("adds emerging or investigational options to the inventory rule's list of option kinds, and nothing else", async () => {
    const text = undoRetractionDisputeAudit(await loadProtocol("hrp"));
    const inventory = element(text, "TreatmentSpaceInventoryBeforeSelection");
    expect(inventory.xml).toContain(INVENTORY_LIST_20_6_48);
    expect(flat(inventory.xml)).toContain("heterodox or adjunct approaches; emerging or investigational options; " +
      "traditional, regional or folk options (TraditionalSystemAccount/OptionsFromLivingTraditions); procedures and " +
      "surgery; multimodal programs;");
    // The list's words, the addition aside, are 20.6.47's, rewrapped.
    expect(flat(INVENTORY_LIST_20_6_48).replace(`${INVENTORY_ADDITION}; `, "")).toBe(flat(INVENTORY_LIST_20_6_47));
    const previous = undoOpenDiscovery527(text);
    expect(flat(inventory.xml).replace(`${INVENTORY_ADDITION}; `, ""))
      .toBe(flat(element(previous, "TreatmentSpaceInventoryBeforeSelection").xml));
  });

  it("changes no other rule's text and no other byte: without the additions the file is HRP 20.6.47", async () => {
    const text = undoRetractionDisputeAudit(await loadProtocol("hrp"));
    const previous = undoOpenDiscovery527(text);
    expect(hash(previous)).toBe(HRP_20_6_47_SHA256);
    expect(undoOpenDiscovery527(previous)).toBe(previous);
    expect(rules(text)).toHaveLength(rules(previous).length + 1);
    expect(changedRules(text, previous)).toEqual(['<Rule name="TreatmentSpaceInventoryBeforeSelection" priority="Critical">']);
    expect(previous).not.toContain("OpenDiscoveryBeforeShortlist");
    expect(previous).not.toContain(INVENTORY_ADDITION);
  });

  it("would catch a changed word in any other rule", async () => {
    const text = undoRetractionDisputeAudit(await loadProtocol("hrp"));
    const tampered = text.replace("Fingerprint each material candidate and comparator by components;",
      "Fingerprint each candidate and comparator by components;");
    expect(tampered).not.toBe(text);
    expect(() => undoOpenDiscovery527(tampered)).toThrow("OPEN_DISCOVERY_527_REWIND_SHA_MISMATCH");
  });

  it("leaves every module's index line, the always-loaded core and Universal unchanged", async () => {
    const text = undoRetractionDisputeAudit(await loadProtocol("hrp"));
    const now = protocolSections("hrp", text);
    const before = protocolSections("hrp", undoOpenDiscovery527(text));
    const index = (sections: typeof now) => sections.map(({ name, summary, core, runtime }) =>
      ({ name, summary: name === "RevisionHistory" ? "" : summary, core, runtime }));
    expect(index(now)).toEqual(index(before));
    expect(now.find(({ name }) => name === "RevisionHistory")!.summary)
      .toMatch(/^Owner-approved question 424 \(2026-11-27, answer a\): /u);
    expect(now.filter(({ sha256 }, ordinal) => sha256 !== before[ordinal]!.sha256).map(({ name }) => name))
      .toEqual(["RevisionHistory", "TreatmentLandscapeAndVideoSelectionGate"]);
    expect(now.filter(({ core }) => core).reduce((sum, { bytes }) => sum + bytes, 0)).toBe(39_983);
    expect(now.find(({ name }) => name === "TreatmentLandscapeAndVideoSelectionGate"))
      .toMatchObject({ core: false, runtime: true, pages: 1 });
    const universal = await undoLessonFollowThroughUniversal(await loadProtocol("universal"));
    expect(universal).toContain('version="20.5.46" revisionDate="2026-10-21"');
    expect(hash(universal)).toBe("e313306b09da7e359ea326a44c3850af020acbb2550c30bb2cddf46dc6074d9e");
  });
});
