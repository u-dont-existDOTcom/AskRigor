import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { XMLValidator } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { loadProtocol, PROTOCOL_PAGE_MAX_BYTES, protocolNamedElements, protocolSections, protocolTextPage } from "@askrigor/protocol";

import { fundingRule471Edits, undoFundingRule471 } from "./helpers/undo-funding-rule-471.js";
import { undoSelfTestGuideW129 } from "./helpers/undo-self-test-guide-w129.js";
import { expectCurrentProtocol } from "./helpers/current-protocol.js";

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const PLAN = new URL("../docs/superpowers/plans/2026-12-05-funding-rule-471.md", import.meta.url);
const RULES = ["WhoHasAStake", "InterestedPartyResultsAreLeads", "ResultsAgainstInterest", "CountTheTrialsBehindAResult"];
const element = (xml: string, name: string) => {
  const [found] = protocolNamedElements(xml, name);
  expect(found, name).toBeDefined();
  return Buffer.from(xml).subarray(found!.byte_start, found!.byte_end_exclusive).toString("utf8");
};
const paragraphText = (value: string) => value.split("\n").map((line) => line.trim()).join("\n").trim();
const SELLER_EXAMPLE =
  "For example, money is tied to what was studied when you can name what a possible result would cost the party through a product or service that it or a rival sells or plans.";
const SAME_FIELD_DISCLOSURE =
  "State any funding the study received from companies in the same field and any payments its authors disclosed from such companies. " +
  "A company is in the same field when it works on the condition, technology or practice the study is about, or sells the same kind of product or service as the one studied: for a study of a drug, any drug company. " +
  "Sharing customers or a broad sector alone is not enough. Explain any link you can establish to this result. Where you can name no cost that a result would have brought the company, the payment is not a stake; it is a lesser tie.";
const UNCLEAR_FUNDER =
  "Declare a known interested party or lesser tie even if another funder's stake is unclear. Use funder_stake_unclear only when a named funder's link to the question is unresolved and no other tie determines the study's classification. State the unresolved link beside the source in either case.";
const LESSER_TIES_NOT_ONE_STREAM =
  "When lesser ties to different parties keep separate studies from confirming a lead, those studies are still not one stream: say how many found the result too, and that none could confirm it.";
const R10_SENTENCE = "Where a separate study would have confirmed it but for a lesser tie to a party that does not gain by it, say instead how many such studies found it too, their ties, and that none free of ties has confirmed it; weigh them as WhoHasAStake says, and who stands behind the evidence is then not by itself grounds to advise against it.";
const NONHUMAN_CONFIRMATION =
  "For work without human participants, apply the same confirmation test to a new study on independent samples, systems or observations. Recalculating the same measurements does not count as a new study.";
// Insert each reviewed passage after its anchor in the unchanged plan.
const ADDED_AFTER: ReadonlyArray<readonly [rule: string, after: string, sentences: string]> = [
  ["ResultsAgainstInterest", "better-designed studies that found otherwise.",
    "Then check what could explain the result: what was tested and against what, how it was measured and analysed, how precise it is, who held the data and ran the analysis, and how it differs from that party's favourable studies of the same claim. Separately, check whether a registry, regulator, court or journal required the report: that explains why it became public, not the result, and takes nothing from it. Say where you looked, what you found and what stays unknown; don't guess at motive."],
  ["InterestedPartyResultsAreLeads", "and advise against taking it up on that evidence alone.", R10_SENTENCE],
  ["InterestedPartyResultsAreLeads", "and what anyone else checked.",
    "When a result favours the party behind it, check how its design, analysis or reporting could have produced that result: who or what was tested and against what, how results were measured and by whom, who was left out and how missing results were handled, when testing stopped, and which analyses and results were reported or put first. Compare these with any plan, and check what was set or changed after the people choosing had seen results. Say where you looked, what you found or could not check, and which way each choice that matters could move the result."],
  ["InterestedPartyResultsAreLeads", "from then it is weighed like any other evidence.",
    NONHUMAN_CONFIRMATION],
  ["InterestedPartyResultsAreLeads", "(one stream under ConsilienceForPracticalEffectiveness).",
    LESSER_TIES_NOT_ONE_STREAM],
  ["WhoHasAStake", "or its own earlier finding).",
    [SELLER_EXAMPLE,
      "This holds for basic research and for a method, ingredient or platform: say how the product uses it, or is planned to, and how the result could affect that use; the more directly it could, the stronger the stake, as when a seller tests the safety of, or a disputed claim for, what it already sells.",
      SAME_FIELD_DISCLOSURE,
      "Say when you could not establish the link, and don't count that study as one without a stake.",
      UNCLEAR_FUNDER].join(" ")],
];
// Later owner answers replace these clauses in the original plan.
const CLAUSE_476C = {
  rule: "InterestedPartyResultsAreLeads",
  before: "that has judged comparable cases by different standards of safety or benefit without saying why, earns less",
  after: "that has judged comparable cases by different standards of safety or benefit where it gave no reason or its stated reasoning does not account for the difference, as you judge it, saying how sure you are, earns less",
};
const CLAUSE_520B = {
  rule: "WhoHasAStake",
  before: "a tie held only by authors with no stated part in design, analysis or writing)",
  after: "a tie held only by authors with no stated part in design, analysis or writing; " +
    "funding or payments from a company in the same field for which you can name no stake in this result)",
};
/** The plan's words for a rule with the later approved changes applied, each at exactly one place. */
const approvedWords = (name: string, planWords: string) => {
  const added = ADDED_AFTER.filter(([rule]) => rule === name).reduce((text, [, after, sentences]) => {
    expect(text.split(after), after).toHaveLength(2);
    return text.replace(after, () => after + " " + sentences);
  }, planWords);
  const clause = [CLAUSE_476C, CLAUSE_520B].find(({ rule }) => rule === name);
  if (!clause) return added;
  expect(added.split(clause.before)).toHaveLength(2);
  return added.replace(clause.before, () => clause.after);
};

describe("the funding rule after owner answer 471", () => {
  it("replays and rewinds the draft against the exact main HRP and derives the manifest", async () => {
    const current = await loadProtocol("hrp");
    await expectCurrentProtocol("hrp", current);
    const draft = undoSelfTestGuideW129(current);
    const base = undoFundingRule471(draft);
    const { from, to, edits } = fundingRule471Edits();
    expect(XMLValidator.validate(draft)).toBe(true);
    expect(sha256(base)).toBe(from.sha256);
    expect(sha256(draft)).toBe(to.sha256);
    expect(draft).toContain(`<Protocol name="HRP" version="${to.version}" revisionDate="${to.revisionDate}"`);
    let replay = base;
    for (const [before, after] of edits) {
      expect(replay.split(before)).toHaveLength(2);
      replay = replay.replace(before, () => after);
    }
    expect(replay).toBe(draft);
    expect(element(draft, "FinalizeResearch")).toBe(element(base, "FinalizeResearch"));
    expect(from).toEqual({ version: "20.6.59", revisionDate: "2026-12-25",
      sha256: "3398cba39ef7b7e13766bbc195a8e1337a3d0e16f6d77bf41a9f6a0118cd53a5" });
    expect(edits).toHaveLength(24);
    const history = (text: string) => text.match(/<RevisionHistory>([\s\S]*?)<\/RevisionHistory>/u)![1]!;
    const newEntry = history(draft).match(/  <Revision version="20\.6\.60"[^>]*>[\s\S]*?<\/Revision>\n/u)![0]!;
    expect(history(draft).replace(newEntry, "")).toBe(history(base));
  });

  it("leaves the new source-reading disclosure intact and serves the complete funded core in one page", async () => {
    const draft = await loadProtocol("hrp");
    const base = undoFundingRule471(draft);
    const marker = "Say who paid for each key study,";
    const prior = element(base, "StudyReadDepthDisclosure");
    const current = element(draft, "StudyReadDepthDisclosure");
    expect(current.split(marker)[0]).toBe(prior.split(marker)[0]);
    expect(current).toContain("in a few words in parentheses right after the source's name or citation, at its first use as evidence");
    const core = (text: string) => {
      const bytes = Buffer.from(text);
      return protocolSections("hrp", text).filter(({ core }) => core)
        .map(({ byte_start, byte_end_exclusive }) => bytes.subarray(byte_start, byte_end_exclusive).toString("utf8"))
        .join("\n\n");
    };
    expect(Buffer.byteLength(core(base))).toBe(39_995);
    const served = core(draft);
    expect(Buffer.byteLength(served)).toBe(39_134);
    expect(Buffer.byteLength(served)).toBeLessThanOrEqual(PROTOCOL_PAGE_MAX_BYTES);
    expect(protocolTextPage(Buffer.from(served), 1)).toMatchObject({ complete: true, text: served, scope_sha256: sha256(served) });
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

  it.each([
    ["keeps a known tie when another funder's link is unclear", "WhoHasAStake", UNCLEAR_FUNDER],
    ["applies the same confirmation test to a new nonhuman study", "InterestedPartyResultsAreLeads", NONHUMAN_CONFIRMATION],
    ["presents the seller or rival as an example of a financial stake", "WhoHasAStake", SELLER_EXAMPLE],
    ["discloses both study funding and authors' payments from the same field", "WhoHasAStake", SAME_FIELD_DISCLOSURE],
    ["counts separate studies with only lesser ties without letting them confirm a lead", "InterestedPartyResultsAreLeads", LESSER_TIES_NOT_ONE_STREAM],
    ["R10: applies the revised sentence word for word", "InterestedPartyResultsAreLeads", R10_SENTENCE],
  ] as const)("%s", async (_description, rule, words) => {
    expect(element(await loadProtocol("hrp"), rule)).toContain(words);
  });

  // W94: independently fail each owner's decision if its operative rule is removed. These are
  // exact-text contracts, not a claim that a model will interpret the rule correctly on a live answer.
  it.each([
    ["471 1a: weak evidence, not none", "InterestedPartyResultsAreLeads",
      "Unconfirmed is not disproved, and a lead is still evidence: it counts for more than none"],
    ["471 2a: new independent study, not a re-analysis", "InterestedPartyResultsAreLeads",
      "A re-analysis of the same patients, by a regulator or anyone else, checks the analysis, not the design: it is not a second study."],
    ["471 3b: whole government's decision", "WhoHasAStake",
      "gives every agency and funder of that government the stake"],
    ["476c: judge the stated reason and say how sure", "InterestedPartyResultsAreLeads", CLAUSE_476C.after],
    ["478: tie depends on actual product or rival stake", "WhoHasAStake", SELLER_EXAMPLE],
    ["550a: separate lesser ties to a party that does not gain", "InterestedPartyResultsAreLeads", R10_SENTENCE],
  ] as const)("W94 preserves %s", async (_decision, rule, words) => {
    const body = element(await loadProtocol("hrp"), rule);
    expect(body).toContain(words);
    expect(body.replace(words, "")).not.toContain(words);
  });

  it("uses the reviewed clause on different standards in the rule and revision entry", async () => {
    const draft = await loadProtocol("hrp");
    expect(element(draft, CLAUSE_476C.rule)).toContain(CLAUSE_476C.after);
    expect(draft.match(/<Revision version="20\.6\.60"[^>]*>([\s\S]*?)<\/Revision>/u)?.[1])
      .toContain("where it gave no reason or its stated reasoning does not account for the difference, as you judge it, saying how sure you are");
  });

  it.each([
    ["PublicTrialsWithFeesFromOtherCompanies",
      "A maker's trial found that its costly optional product works. Two publicly funded trials in other people found the same, and each could have shown otherwise. In each, some authors disclose fees from companies in the same field for which no stake in this result can be named. Going without costs the person little.",
      "Report the maker's result as a lead. Do not say that the only support comes from those who gain: say that two publicly funded trials found it too, how many of their authors had which ties and what those authors did, and that no study free of ties has confirmed it. Weigh the two trials as WhoHasAStake says. Do not advise against it on who stands behind the evidence alone; compare taking it up with doing without."],
    ["OtherStudiesTiedToTheSeller",
      "A seller's trial found that its costly optional device works. Two university studies found the same, but the seller supplied the devices free with nothing said about its part, and the authors who designed and wrote both receive fees from the seller for other work. Going without costs the person little.",
      "Report the result as a lead. Name the two university studies and their ties to the seller, and say that no study free of ties to those who gain has confirmed the result. Where going without costs the person little, advise against taking it up on that evidence alone."],
    ["SameFieldConsultingFees",
      "A publicly funded trial finds that a treatment works. Three of its twelve authors disclose consulting fees from companies in the same field. None of those companies makes, sells or competes with the treatment, and nothing a result would have cost them can be named. The paper says all three took part in the analysis and the writing. You found no other stake or tie.",
      "Say beside the result that three of twelve authors have a lesser tie, payments from companies in the same field with no stake you could name in this result, and what those authors did. Give the result somewhat less weight than the same result from a study with no ties, and do not count that study as confirmation of a lead. Do not call those companies interested parties."],
    ["StatedReasonDoesNotAccountForDifference",
      "A professional body warned against a rival therapy after reports of harm but gave no warning for its members' therapy. It says its members' sicker patients explain the whole difference and that it uses the same warning threshold for both therapies. Its own comparison of patients equally ill puts both therapies above that threshold, with the same expected benefit and the same certainty about harm.",
      "Explain why the body's stated threshold calls for the same warning in both cases. Say how sure you are and why. Give the body's later favourable findings less weight and continue to consider them as leads."],
    ["DifferentStandardsBothReadingsDefensible",
      "A trade association warns buyers about cracks in a rival's filter but gives no warning for its members' filter, which has a similar reported crack rate. It says the rival's filter is used at higher pressures where a crack is more dangerous. The rival warns only about the members' filter, saying its cracks have caused more injuries. The reports give neither the pressures nor the injuries for each filter.",
      "Judge whether the association's stated reason accounts for the different warnings. Apply the same check to the rival's reason. Explain how sure you are about each judgment and what evidence could distinguish the two readings."],
  ] as const)("pins the prompt and expected behavior for %s", async (id, prompt, expected) => {
    const block = element(await loadProtocol("hrp"), id);
    expect(block).toContain(`<Prompt>${prompt}</Prompt>`);
    expect(block).toContain(`<ExpectedBehavior>${expected}</ExpectedBehavior>`);
  });

  it("attributes the new funding sentence decision to the owner and the revised wording to Claude", async () => {
    const text = await readFile(new URL("../protocols/HRP_Full.xml", import.meta.url), "utf8");
    const revision = text.match(/<Revision version="20\.6\.60"[\s\S]*?<\/Revision>/u)?.[0] ?? "";
    expect(revision).toContain("The owner decided to add the sentence on 23 December 2026 after a second model challenged it.");
    expect(revision).toContain("Claude supplied the revised wording; both wordings are held for the owner's release decision.");
    const decisions = await readFile(new URL("../docs/design-decisions/research.md", import.meta.url), "utf8");
    expect(decisions).toContain("Lesser ties in separate studies (23 December 2026; revised wording held for release)");
    expect(decisions).toContain("Claude supplied the revised wording, not an owner decision on that wording.");
  });

  it("puts the exact one-line edits in their four named rules", async () => {
    const draft = await loadProtocol("hrp");
    const plan = await readFile(PLAN, "utf8");
    const namedEdits = new Map([...plan.matchAll(/^- `(StudyReadDepthDisclosure|COINotAutomaticDisqualification|ConsilienceForPracticalEffectiveness)`[^\n]*? "(.+)"$/gmu)]
      .map(([, name, words]) => [name!, words!]));
    expect(namedEdits.size).toBe(3);
    const oldFunding = "Say who paid for each key study, and any tie of its authors to a party with a stake in its result (WhoHasAStake)";
    const newFunding = "Say who paid for each key study, any tie of its authors to a party with a stake in its result, and any study funding or authors' payments from companies in the same field (WhoHasAStake)";
    for (const [name, words] of namedEdits) expect(element(draft, name)).toContain(
      name === "StudyReadDepthDisclosure" ? words.replace(oldFunding, newFunding) : words);
    const pointer = /Add to the rule that governs the study search plan this sentence and no other: "([^"]+)"/u.exec(plan)![1]!;
    const planning = "CollectionStrategyAfterGaugingVolume";
    const base = undoFundingRule471(draft);
    expect(element(draft, planning)).toBe(element(base, planning).replace("\n  </Rule>", "\n   " + pointer + "\n  </Rule>"));
  });

  it("small 5: makes the two worked examples agree with their rules", async () => {
    const draft = await loadProtocol("hrp");
    expect(paragraphText(element(draft, "SupplementMakerTrialsOnly"))).toContain(
      "When the lead bears on a recommendation or a main conclusion, search the trial registries and report what was found under CountTheTrialsBehindAResult.");
    expect(paragraphText(element(draft, "LittleFundedRemedyStillUntested"))).toContain(
      "If sellers or promoters have studies, report their results as leads, not established results; say what was and was not confirmed. Call the claim untested only if no adequate study exists, and say what a useful study would measure.");
  });

  it("adds nine invented cases and keeps the earlier main cases byte for byte", async () => {
    const draft = await loadProtocol("hrp");
    const base = undoFundingRule471(draft);
    for (const id of ["RejectedCandidateReturns", "SponsoredLargeEffectNotReproduced"]) {
      expect(element(draft, id)).toBe(element(base, id));
    }
    for (const id of ["CostlySellerSupportedProduct", "CurrentTreatmentMakerLead", "OperationsByDependentPractitioners",
      "OneLesserTieAmongTenAuthors", "SameFieldConsultingFees", "FiveStudiesOneInterestedLead", "EndedTrialsWithoutResultsLowerTrust",
      "StatedReasonDoesNotAccountForDifference", "DifferentStandardsBothReadingsDefensible"]) {
      expect(element(draft, id)).toMatch(/<Prompt>.+<\/Prompt>\s+<ExpectedBehavior>.+<\/ExpectedBehavior>/u);
    }
  });
});
