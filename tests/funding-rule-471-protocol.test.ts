import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { getProtocolManifest, loadProtocol, protocolNamedElements, protocolSections } from "@askrigor/protocol";

import { fundingRule471Edits, undoFundingRule471 } from "./helpers/undo-funding-rule-471.js";

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const PLAN = new URL("../docs/superpowers/plans/2026-12-05-funding-rule-471.md", import.meta.url);
const RULES = ["WhoHasAStake", "InterestedPartyResultsAreLeads", "ResultsAgainstInterest", "CountTheTrialsBehindAResult"];
const element = (xml: string, name: string) => {
  const [found] = protocolNamedElements(xml, name);
  expect(found, name).toBeDefined();
  return Buffer.from(xml).subarray(found!.byte_start, found!.byte_end_exclusive).toString("utf8");
};
const paragraphText = (value: string) => value.split("\n").map((line) => line.trim()).join("\n").trim();
// The review of #631 (8 Dec 2026, point 6): three sentences from the owner's directions of 8 December, each added
// word for word right after the named sentence of the plan's text.
const ADDED_AFTER: ReadonlyArray<readonly [rule: string, after: string, sentences: string]> = [
  ["ResultsAgainstInterest", "better-designed studies that found otherwise.",
    "Then check what could explain the result: what was tested and against what, how it was measured and analysed, how precise it is, who held the data and ran the analysis, and how it differs from that party's favourable studies of the same claim. Separately, check whether a registry, regulator, court or journal required the report: that explains why it became public, not the result, and takes nothing from it. Say where you looked, what you found and what stays unknown; don't guess at motive."],
  ["InterestedPartyResultsAreLeads", "and what anyone else checked.",
    "When a result favours the party behind it, check how its design, analysis or reporting could have produced that result: who or what was tested and against what, how results were measured and by whom, who was left out and how missing results were handled, when testing stopped, and which analyses and results were reported or put first. Compare these with any plan, and check what was set or changed after the people choosing had seen results. Say where you looked, what you found or could not check, and which way each choice that matters could move the result."],
  ["WhoHasAStake", "or its own earlier finding).",
    "Money is tied to what was studied when you can name what a possible result would cost the party through a product or service that it or a rival sells or plans. This holds for basic research and for a method, ingredient or platform: say how the product uses it, or is planned to, and how the result could affect that use; the more directly it could, the stronger the stake, as when a seller tests the safety of, or a disputed claim for, what it already sells. Funding from a company in the same field is stated; by itself it is neither a stake nor a lesser tie. Say when you could not establish the link, and don't count that study as one without a stake."],
];
// Owner answer 476c (10 December 2026): this exact clause replaces the plan's "without saying why" clause. Its wording
// still awaits a check by another company's model before release.
const CLAUSE_476C = {
  rule: "InterestedPartyResultsAreLeads",
  before: "that has judged comparable cases by different standards of safety or benefit without saying why, earns less",
  after: "that has judged comparable cases by different standards of safety or benefit where no reason it has stated accounts for the difference (as you judge it, saying how sure you are), earns less",
};
/** The plan's words for a rule with the later approved changes applied, each at exactly one place. */
const approvedWords = (name: string, planWords: string) => {
  const added = ADDED_AFTER.filter(([rule]) => rule === name).reduce((text, [, after, sentences]) => {
    expect(text.split(after), after).toHaveLength(2);
    return text.replace(after, () => after + " " + sentences);
  }, planWords);
  if (name !== CLAUSE_476C.rule) return added;
  expect(added.split(CLAUSE_476C.before)).toHaveLength(2);
  return added.replace(CLAUSE_476C.before, () => CLAUSE_476C.after);
};

describe("the funding rule after owner answer 471", () => {
  it("replays and rewinds the draft against the exact main HRP and derives the manifest", async () => {
    const draft = await loadProtocol("hrp");
    const base = undoFundingRule471(draft);
    const { from, to, edits } = fundingRule471Edits();
    expect(XMLValidator.validate(draft)).toBe(true);
    expect(sha256(base)).toBe(from.sha256);
    expect(sha256(draft)).toBe(to.sha256);
    expect(await getProtocolManifest("hrp")).toEqual({ name: "HRP", ...to });
    let replay = base;
    for (const [before, after] of edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(draft);
    expect(element(draft, "FinalizeResearch")).toBe(element(base, "FinalizeResearch"));
  });

  it("carries the unchanged plan and every word of the four rules with the later approved sentences, with resolvable references", async () => {
    const draft = await loadProtocol("hrp");
    const plan = await readFile(PLAN, "utf8");
    expect(createHash("sha1").update("blob " + Buffer.byteLength(plan) + "\0" + plan).digest("hex"))
      .toBe("e87cb4059e30fafc6972d2b26c1917f672743a2a");
    let previous = draft.indexOf('<Rule name="StudyReadDepthDisclosure"');
    for (const name of RULES) {
      const block = plan.split("> **" + name + "** (")[1]!.split("\n\n")[0]!;
      const [priority, ...body] = block.split("). ");
      const expected = body.join("). ").replaceAll(/^> ?/gmu, "");
      const xml = element(draft, name);
      expect(xml).toContain('priority="' + priority + '"');
      expect(paragraphText(xml.replace(/^<Rule[^>]*>|<\/Rule>$/gu, ""))).toBe(approvedWords(name, expected));
      expect(draft.indexOf(xml)).toBeGreaterThan(previous);
      previous = draft.indexOf(xml);
    }
    expect(draft).not.toContain('name="MakerOnlyResultsAreNotIndependentlyConfirmed"');
    expect(draft).not.toContain("without saying why");
    expect(draft.split(CLAUSE_476C.after)).toHaveLength(2);
    const sections = new Set(protocolSections("hrp", draft).map(({ name }) => name));
    for (const name of ["ConsilienceForPracticalEffectiveness", "SafestOptionsFirst", "ClinicalManagementPreservationGate",
      "SafetyAndScopeGate", "CoreHierarchy", "IntentAttributionFirewall", "NullAssociationLanguageCalibration",
      "AverageNullDoesNotRuleOutConditionalEffect", ...RULES]) {
      expect(sections.has(name) || protocolNamedElements(draft, name).length === 1, name).toBe(true);
    }
  });

  it("puts the exact one-line edits in their four named rules", async () => {
    const draft = await loadProtocol("hrp");
    const plan = await readFile(PLAN, "utf8");
    const namedEdits = new Map([...plan.matchAll(/^- `(StudyReadDepthDisclosure|COINotAutomaticDisqualification|ConsilienceForPracticalEffectiveness)`[^\n]*? "(.+)"$/gmu)]
      .map(([, name, words]) => [name!, words!]));
    expect(namedEdits.size).toBe(3);
    for (const [name, words] of namedEdits) expect(element(draft, name)).toContain(words);
    const pointer = /Add to the rule that governs the study search plan this sentence and no other: "([^"]+)"/u.exec(plan)![1]!;
    const planning = "CollectionStrategyAfterGaugingVolume";
    const base = undoFundingRule471(draft);
    expect(element(draft, planning)).toBe(element(base, planning).replace("\n  </Rule>", "\n   " + pointer + "\n  </Rule>"));
  });

  it("adds eight invented cases and keeps the earlier main cases byte for byte", async () => {
    const draft = await loadProtocol("hrp");
    const base = undoFundingRule471(draft);
    for (const id of ["RejectedCandidateReturns", "SponsoredLargeEffectNotReproduced"]) {
      expect(element(draft, id)).toBe(element(base, id));
    }
    for (const id of ["CostlySellerSupportedProduct", "CurrentTreatmentMakerLead", "OperationsByDependentPractitioners",
      "OneLesserTieAmongTenAuthors", "FiveStudiesOneInterestedLead", "EndedTrialsWithoutResultsLowerTrust",
      // Owner answer 476c: what judging the stated reason costs (two defensible readings, verdicts that can vary, and
      // same-group figures most pairs lack), with the answer saying how sure it is.
      "StatedReasonDoesNotAccountForDifference", "DifferentStandardsBothReadingsDefensible"]) {
      expect(element(draft, id)).toMatch(/<Prompt>.+<\/Prompt>\s+<ExpectedBehavior>.+<\/ExpectedBehavior>/u);
    }
  });
});
