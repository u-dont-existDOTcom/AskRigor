import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadProtocol, protocolNamedElements } from "@askrigor/protocol";

import { undoW418 } from "./helpers/undo-w418-comparable-harms.js";

import { undoApprovedLessonRules } from "./helpers/undo-approved-lesson-rules.js";
import { undoSpreadAndOnePersonTrials } from "./helpers/undo-spread-and-one-person-trials.js";

describe("owner-approved December lesson guidance", () => {
  let protocol: string;

  beforeAll(async () => { protocol = await loadProtocol("hrp"); });

  const rule = (name: string) => {
    const bytes = Buffer.from(protocol);
    return protocolNamedElements(protocol, name)
      .map(({ byte_start: start, byte_end_exclusive: end }) => bytes.subarray(start, end).toString());
  };

  afterAll(() => {
    const initial = undoApprovedLessonRules(protocol);
    const selfCheck = (text: string) => text.match(/<FinalSelfCheck[\s\S]*?<\/FinalSelfCheck>/u)?.[0];
    // HRP 20.6.54 is these rules' own version; undo all three later releases in order.
    const ownVersion = undoSpreadAndOnePersonTrials(protocol);
    expect(ownVersion).toContain('version="20.6.54"');
    expect(selfCheck(ownVersion)).toBe(selfCheck(initial));
  });

  it("Describe the evidence required for population policy reviews", () => {
    expect(rule("PopulationPolicyCoverage")).toEqual(["<Rule name=\"PopulationPolicyCoverage\" priority=\"High\">\n   Classify the decision first. For a population policy or schedule comparison, check the relevant policy alternatives, implementation evidence, human outcomes, harms and remaining gaps. Run treatment-landscape checks when the person is also choosing among clinical treatment options.\n  </Rule>"]);
  });

  it("Distinguish extracted text from unread paper components", () => {
    expect(rule("ExtractedAndUninspectedPaperComponents")).toEqual(["<Rule name=\"ExtractedAndUninspectedPaperComponents\" priority=\"High\">\n   Say which parts of this copy you can read. List image-only figures, omitted table bodies and other material components the text route did not return. Report reading to the end of the extracted text and inspection of those components as separate facts.\n  </Rule>"]);
  });

  it("Set conflicting table figures aside pending reconciliation", () => {
    expect(rule("ConflictingSourceTableCheck")).toEqual(["<Rule name=\"ConflictingSourceTableCheck\" priority=\"High\">\n   If a table's population, intervention or outcome conflicts with the surrounding article, set its figures aside and check the original page or an independent copy. Use the figures when the source and comparison are reconciled. Explain the uncertainty if they remain unresolved.\n  </Rule>"]);
  });

  it("Match the extractor to the question and report the reading route", () => {
    expect(rule("ExtractorScopeAndReadingProvenance")).toEqual(["<Rule name=\"ExtractorScopeAndReadingProvenance\" priority=\"High\">\n   Check the extractor’s subject, language and what it can read before choosing it. State which route supplied the text, how much you read, and which route verified the reading. Use a route that covers the non-health question before giving a conclusion about it.\n  </Rule>"]);
  });

  it("Keep tested regimens separate from individual optimization", () => {
    expect(rule("TestedVersusIndividuallyOptimizedRegimens")).toEqual(["<Rule name=\"TestedVersusIndividuallyOptimizedRegimens\" priority=\"High\">\n   Name how each regimen was selected, such as fixed, weight-adjusted, self-selected, adjusted for tolerability, or individually optimized. Limit a null result to the regimen tested. When individual optimization is the question, distinguish existing dose-response evidence from what a blinded optimization followed by independent validation would test.\n  </Rule>"]);
  });

  it("Trace material identity through the sample and assay", () => {
    expect(rule("MaterialIdentityThroughAssay")).toEqual(["<Rule name=\"MaterialIdentityThroughAssay\" priority=\"High\">\n   Record which species or product, variety or isolate, batch, sample, and measurement method each result refers to. Connect only identities the sources support. State the detection limit for a below-detection result and keep unmatched samples out of numerical comparisons.\n  </Rule>"]);
  });

  it("Lead with comparable absolute benefit and harm estimates", () => {
    expect(rule("ComparableAbsoluteOutcomesFirst")).toEqual(["<Rule name=\"ComparableAbsoluteOutcomesFirst\" priority=\"High\">\n   For a decision or benefit-harm comparison that isn't urgent, put the main absolute benefits and harms of each option that matters, including alternatives, together near the top. Put serious harms first, but include harms that disrupt ordinary life. Show both groups' figures where the evidence supports them, with the population, denominator, time horizon and uncertainty beside each. Say what the comparison group got if it changes what the figures mean. Name important figures or comparison details you didn't find. Label whether an estimate came from a comparison that can support a causal conclusion.\n  </Rule>"]);
  });

  it("Preserves the owner-approved wording at the previous exact version", () => {
    const prior = undoW418(protocol);
    expect(prior).toContain("Put the main absolute benefit and serious harm estimates together at the top, with the population, denominator, time horizon and uncertainty visible beside each. Label whether an estimate came from a comparison that can support a causal conclusion.");
    expect(prior).not.toContain('version="20.6.67"');
    expect(undoW418(prior)).toBe(prior);
    expect(() => undoW418(protocol.replace("ordinary life", "ordinary work"))).toThrow("W418_CURRENT_SHA_MISMATCH");
  });

  it("Distinguish textual absence from empirical and clinical absence", () => {
    expect(rule("KindsOfAbsenceAndEvidence")).toEqual(["<Rule name=\"KindsOfAbsenceAndEvidence\" priority=\"High\">\n   Say whether the claim concerns exact wording in a named text, evidence found in an empirical search, or an effect a comparison can rule out. For a text search, give the edition or corpus, terms, and coverage limits. Use clinical study and precision checks for claims about clinical effects.\n  </Rule>"]);
  });
});
