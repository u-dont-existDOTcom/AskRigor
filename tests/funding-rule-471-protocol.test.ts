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

  it("carries the unchanged plan and every word of the four rules, with resolvable references", async () => {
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
      expect(paragraphText(xml.replace(/^<Rule[^>]*>|<\/Rule>$/gu, ""))).toBe(expected);
      expect(draft.indexOf(xml)).toBeGreaterThan(previous);
      previous = draft.indexOf(xml);
    }
    expect(draft).not.toContain('name="MakerOnlyResultsAreNotIndependentlyConfirmed"');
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

  it("adds six invented cases and keeps the earlier main cases byte for byte", async () => {
    const draft = await loadProtocol("hrp");
    const base = undoFundingRule471(draft);
    for (const id of ["RejectedCandidateReturns", "SponsoredLargeEffectNotReproduced"]) {
      expect(element(draft, id)).toBe(element(base, id));
    }
    for (const id of ["CostlySellerSupportedProduct", "CurrentTreatmentMakerLead", "OperationsByDependentPractitioners",
      "OneLesserTieAmongTenAuthors", "FiveStudiesOneInterestedLead", "EndedTrialsWithoutResultsLowerTrust"]) {
      expect(element(draft, id)).toMatch(/<Prompt>.+<\/Prompt>\s+<ExpectedBehavior>.+<\/ExpectedBehavior>/u);
    }
  });
});
