import { describe, expect, it } from "vitest";
import { checkStudyFunding, FUNDING_INPUT_GUIDANCE, isFundingLimit, signedFundingFlags, type fundingRecommendationsSchema } from "../apps/research-mcp/src/study-funding.js";
import type { z } from "zod";

type Source = Parameters<typeof checkStudyFunding>[0]["sources"][number];
const source = (id: string, status: Source["status"]): Source => ({ id, name: id, status,
  fullRead: true, quote: undefined, handles: [] });
const recommendation = (sources: string[], against_interest: string[] | null = []): z.output<typeof fundingRecommendationsSchema>[number] =>
  ({ recommendation: "synthetic recommendation", sources, against_interest, independent_search: "none_found", registry_count: "not_counted" });
const check = (sources: Source[], against_interest: string[] | null) => checkStudyFunding({ sources,
  recommendations: [recommendation(sources.map(({ id }) => id), against_interest)], normalizeId: id => id,
  textOf: undefined, registrySearchPassed: () => false });

describe("declared direction of study funding", () => {
  it.each(["no_stake_found", "not_checked", "paper_doesnt_say", "funder_stake_unclear", undefined] as const)(
    "does not recognize against-interest direction for %s", status => {
      const result = check([source("a", "interested_party"), source("b", status)], ["b"]);
      expect(result.allAgainstInterest(["b"])).toBe(false);
      expect(result.limits.join(" ")).toContain("direction of the result");
      if (status !== "no_stake_found") {
        expect(result.limits.join(" ")).toContain("No study cited for synthetic recommendation was shown to be independent.");
        expect(result.limits).toContain("No count of trials run by interested parties was reported for synthetic recommendation.");
      }
    });
  it.each(["interested_party", "lesser_tie"] as const)("recognizes a declared %s result against interest", status => {
    const result = check([source("a", status)], ["a"]);
    expect(result.allAgainstInterest(["a"])).toBe(true);
    expect(result.notes).toEqual([]);
  });
});

it("keeps unreadable direction and trial count as panel-only limits, not AI notes", () => {
  const result = checkStudyFunding({ sources: [source("a", "interested_party")],
    recommendations: [{ ...recommendation(["a"], ["missing"]), registry_count: null }],
    normalizeId: id => id, textOf: undefined, registrySearchPassed: () => false });
  expect(result.notes).toEqual([]);
  expect(result.limits).toEqual([
    "The direction of the result for synthetic recommendation could not be read from the declaration.",
    "No study cited for synthetic recommendation was shown to be independent. The AI counted all the cited studies as by parties who gain from the result. The AI reports finding no study shown to be independent.",
    "The trial count supplied for synthetic recommendation could not be verified.",
  ]);
  expect(result.limits.every(isFundingLimit)).toBe(true);
});

it("W263 A1: every interested source must be declared against interest in every recommendation citing it", () => {
  const studies = [source("seller", "interested_party"), source("separate", "lesser_tie")];
  const findings = [{ sources: ["seller", "separate"] }];
  for (const direction of [["seller"], ["separate"], [], ["missing"], ["seller", "separate"]]) {
    const result = check(studies, direction);
    const flags = signedFundingFlags(findings, result.statusesFor, result.allAgainstInterest);
    expect(flags).toEqual(direction.length === 2 ? [] : ["1:independence_unconfirmed"]);
  }
  // Not having checked a study's funding remains a factual limit, even with against-interest studies.
  const mixed = check([...studies, source("unchecked", "not_checked")], ["seller", "separate"]);
  expect(mixed.limits.join(" ")).toContain("Who paid was not checked");
  expect(signedFundingFlags([{ sources: ["seller", "separate", "unchecked"] }],
    mixed.statusesFor, mixed.allAgainstInterest)).toEqual(["1:funding_not_checked"]);
});

it("W263 A1: benefit and harm citing the same study retain both flags regardless of recommendation order", () => {
  const favorable = { ...recommendation(["seller"]), recommendation: "benefit" };
  const adverse = { ...recommendation(["seller"], ["seller"]), recommendation: "harm" };
  for (const recommendations of [[favorable, adverse], [adverse, favorable]]) {
    const result = checkStudyFunding({ sources: [source("seller", "interested_party")], recommendations,
      normalizeId: id => id, textOf: undefined, registrySearchPassed: () => false });
    expect(signedFundingFlags([{ sources: ["seller"] }, { sources: ["seller"] }],
      result.statusesFor, result.allAgainstInterest)).toEqual(["1:interested_party_only", "2:interested_party_only"]);
  }
});

it("W263 A1: an unreadable or absent direction cannot clear a funding caution", () => {
  const adverse = recommendation(["seller"], ["seller"]);
  for (const recommendations of [[], [recommendation(["other"], ["other"])],
    [adverse, recommendation(["seller"], null)], [recommendation(["seller"], null), adverse]]) {
    const result = checkStudyFunding({ sources: [source("seller", "interested_party"), source("other", "lesser_tie")],
      recommendations, normalizeId: id => id, textOf: undefined, registrySearchPassed: () => false });
    expect(signedFundingFlags([{ sources: ["seller"] }], result.statusesFor, result.allAgainstInterest))
      .toEqual(["1:interested_party_only"]);
  }
  const clean = checkStudyFunding({ sources: [source("seller", "interested_party"), source("other", "lesser_tie")],
    recommendations: [adverse, recommendation(["seller", "other"], ["seller", "other"])],
    normalizeId: id => id, textOf: undefined, registrySearchPassed: () => false });
  expect(signedFundingFlags([{ sources: ["seller", "other"] }], clean.statusesFor, clean.allAgainstInterest)).toEqual([]);
});

it("small 3: names each unverified trial count rather than collapsing two recommendations", () => {
  const result = checkStudyFunding({ sources: [source("a", "interested_party")],
    recommendations: [recommendation(["a"]), { ...recommendation(["a"]), recommendation: "another option" }],
    normalizeId: id => id, textOf: undefined, registrySearchPassed: () => false });
  expect(result.limits.filter(limit => limit.startsWith("No count of trials run by interested parties"))).toEqual([
    "No count of trials run by interested parties was reported for synthetic recommendation.",
    "No count of trials run by interested parties was reported for another option.",
  ]);
});

it("keeps an uncheckable declared trial count panel-only and identifies the party", () => {
  const result = checkStudyFunding({ sources: [source("a", "interested_party")],
    recommendations: [{ ...recommendation(["a"]), registry_count: { registry: "ctgov", search_query: "invented query",
      party: "Synthetic sponsor", found: 4, with_results: 2, ended_without_results: 1, set_aside: 1 } }],
    normalizeId: id => id, textOf: undefined, registrySearchPassed: () => false });
  expect(result.notes).toEqual([]);
  const message = "The count of trials run by Synthetic sponsor for synthetic recommendation could not be checked against the registry search.";
  expect(result.limits).toContain(message);
  expect(isFundingLimit(message)).toBe(true);
  expect(result.limits.join(" ")).not.toContain("receipt");
});

it("W263 A5: attributes both absent-funding statements to the AI and classifies them as funding limits", () => {
  const result = check([source("synthetic-paper", "paper_doesnt_say")], []);
  expect(result.limits).toContain("The AI found no statement of who paid in synthetic-paper.");
  expect(result.limits).toContain("The AI found no statement of who paid in some of the papers behind synthetic recommendation.");
  expect(result.limits.every(isFundingLimit)).toBe(true);
});

it("W263 A7: report-only conclusions need no funding recommendation input", () => {
  expect(FUNDING_INPUT_GUIDANCE).toContain("For each recommendation or main conclusion that rests on a key study give later_inputs.funding_recommendations");
  expect(FUNDING_INPUT_GUIDANCE).toContain("Give an empty list if none does.");
  const result = checkStudyFunding({ sources: [], recommendations: [], normalizeId: id => id,
    textOf: undefined, registrySearchPassed: () => false });
  expect(result.notes).toEqual([]);
  expect(result.limits).toEqual([]);
});
