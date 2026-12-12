import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { getProtocolManifest, loadProtocol, protocolNamedElements } from "@askrigor/protocol";
import { undoApprovedLessonRules } from "./helpers/undo-approved-lesson-rules.js";
import { undoW14EvidenceAndContact } from "./helpers/undo-w14-evidence-and-contact.js";
import { undoAnswerQuality } from "./helpers/undo-answer-quality.js";
import { undoCollectionRules455Hrp, undoCollectionRules455Universal } from "./helpers/undo-collection-rules-455.js";
import { undoSourceReading493Hrp, undoSourceReading493Universal } from "./helpers/undo-source-reading-493.js";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const element = (text: string, name: string) => protocolNamedElements(text, name)
  .map((e) => Buffer.from(text, "utf8").subarray(e.byte_start, e.byte_end_exclusive).toString("utf8"));
const flat = (value: string) => value.replace(/\s+/gu, " ");
const recorded = async () => JSON.parse(await readFile(new URL(
  "./fixtures/protocol-edits/2026-12-02-collection-rules-455.json", import.meta.url), "utf8"));

describe("collection rules of owner answers 455 3a and 458 1a 2a 3a 4a (2 Dec 2026)", () => {
  it("rewinds both protocols to the bytes before them (HRP 20.6.50, Universal 20.5.47) and derives both manifests from the new bytes", async () => {
    const { hrp, universal } = await recorded();
    const runningHrp = await loadProtocol("hrp");
    const currentHrp = undoAnswerQuality(undoW14EvidenceAndContact(undoApprovedLessonRules(runningHrp)));
    // Universal 20.5.49 (owner answer 493 2b) sits on this layer: read 20.5.48 through its undo helper.
    const runningUniversal = await loadProtocol("universal");
    const currentUniversal = undoSourceReading493Universal(runningUniversal);
    expect(XMLValidator.validate(currentHrp)).toBe(true);
    expect(XMLValidator.validate(currentUniversal)).toBe(true);
    expect(hash(undoCollectionRules455Hrp(currentHrp))).toBe("b46f7a81ffa52bdabac44fdc050a0eea32f50c4851d2d2075648b47b7a802bf3");
    expect(hash(undoCollectionRules455Universal(currentUniversal)))
      .toBe("771c9d8319650617ac62caeb1c2eb1e658f43736db6b6d261933458ebae55ad8");
    const replay = (text: string, edits: Array<[string, string]>) =>
      edits.reduce((value, [before, after]) => value.replace(before, () => after), text);
    expect(replay(undoCollectionRules455Hrp(currentHrp), hrp.edits)).toBe(currentHrp);
    expect(replay(undoCollectionRules455Universal(currentUniversal), universal.edits)).toBe(currentUniversal);
    expect(await getProtocolManifest("hrp")).toEqual({ name: "HRP", version: "20.6.55", revisionDate: "2026-12-12",
      sha256: hash(runningHrp) });
    expect(await getProtocolManifest("universal")).toEqual({ name: "AskRigor.com universal saved instructions",
      version: "20.5.49", revisionDate: "2026-12-12", sha256: hash(runningUniversal) });
    expect(hash(currentUniversal)).toBe(universal.to.sha256);
  });

  it("adds the gauge-first rule once in HRP, after SourceBudget, with the strict core only beside the wider collection", async () => {
    const text = undoSourceReading493Hrp(await loadProtocol("hrp"));
    const rule = element(text, "CollectionStrategyAfterGaugingVolume");
    expect(rule).toHaveLength(1);
    const body = flat(rule[0]!);
    for (const words of ["only after gauging how much relevant material exists", "a guess from memory is not a gauge",
      "narrow by nothing", "never how common it is", "beside the wider collection and never in place of it",
      "as the item itself describes it", "sort and weigh such an item and do not exclude it",
      "write the gauge and both cases into the specification and the prompt"]) expect(body).toContain(words);
    expect(text.indexOf('<Rule name="SourceBudget"')).toBeLessThan(text.indexOf('<Rule name="CollectionStrategyAfterGaugingVolume"'));
    expect(text.indexOf('<Rule name="CollectionStrategyAfterGaugingVolume"')).toBeLessThan(text.indexOf('<Rule name="ModeSelection"'));
    const previous = undoCollectionRules455Hrp(text);
    for (const core of ["Purpose", "Architecture", "CoreHierarchy", "SafetyAndScopeGate", "EpistemicSafetyRules",
      "EvidenceLayers", "HeterodoxEpistemology"]) expect(element(text, core)).toEqual(element(previous, core));
    expect(flat(element(text, "PreflightBeforeBroadSearch")[0]!)).toContain("how much relevant material exists");
  });

  it("makes a prompt for another tool carry the collection rules and name no option for an open request", async () => {
    const text = await loadProtocol("hrp");
    const handoff = flat(element(text, "ModeSpecificPromptAndHandoff")[0]!);
    for (const words of ["load the rules it hands off before writing it, not from memory",
      "it names no option to look for, not as an example either", "to be checked but not used as discovery seeds",
      "a plain mark, in the prompt's language, where something was not reported"]) expect(handoff).toContain(words);
    expect(flat(element(text, "PreflightOnlyResponse")[0]!)).toContain("its copyable prompt meets ModeSpecificPromptAndHandoff");
  });

  it("gives the forum audit prompt an open form, a gauge, ceilings that are not quotas and commercial bias", async () => {
    const text = await loadProtocol("hrp");
    const template = flat(element(text, "DeepForumAuditActivationPrompt")[0]!);
    for (const words of ["For an open request, where no option is named, the prompt instead opens",
      "First gauge how many relevant threads your searches show", "read it whole, replies included",
      "Stop when two searches from clearly different angles",
      "State platform-access, moderation, commercial, survivor, publication, and missing-denominator biases."])
      expect(template).toContain(words);
    expect(flat(element(text, "SourceBudget")[0]!)).toContain("it gives ceilings, not quotas, for communities searched");
    for (const id of ["CollectionStrategyChosenWithoutGauge", "LargeCorpusReadAsStrictCoreOnly",
      "PreflightPromptFiltersByGradingCriteria", "OpenDiscoveryPromptNamesExamples", "OpenRequestForumPromptNamesAnOption"])
      expect(element(text, id)).toHaveLength(1);
  });

  it("adds no causes-first lane (458 4a) and leaves the shared mechanism rule as it was", async () => {
    const text = await loadProtocol("hrp");
    const previous = undoCollectionRules455Hrp(text);
    for (const name of ["SharedMechanismSearch", "OpenDiscoveryBeforeShortlist", "TieredInclusionInsteadOfPrematureExclusion",
      "CommercialAndCommunityBias", "ResearchHandoffTargetFidelity"]) {
      expect(element(text, name)).toHaveLength(1);
      expect(element(text, name)).toEqual(element(previous, name));
    }
    expect(text).not.toContain("from the problem's side");
  });

  it("puts the Universal form in the first-loaded sources section and names it in the preflight specification", async () => {
    const text = await loadProtocol("universal");
    const rule = element(text, "CollectionStrategyAfterGaugingVolume");
    expect(rule).toHaveLength(1);
    const sources = text.slice(text.indexOf("<sources>"), text.indexOf("</sources>"));
    expect(sources).toContain('<rule name="CollectionStrategyAfterGaugingVolume" priority="Critical">');
    for (const words of ["a guess from memory is not a gauge", "If all of it can be read, narrow by nothing.",
      "a pick by popularity, ease of access or outcome words shows what exists, never how common it is",
      "for health research, HRP's rule of this name gives the health form",
      "The user's limits and any count the user asked for bind."]) expect(flat(rule[0]!)).toContain(words);
    expect(text).toContain("what the gauge showed and how items will be picked (sources/CollectionStrategyAfterGaugingVolume)");
  });
});
