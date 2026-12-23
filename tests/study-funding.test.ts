import { describe, expect, it } from "vitest";
import { checkStudyFunding, type fundingRecommendationsSchema } from "../apps/research-mcp/src/study-funding.js";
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
      expect(result.hasAgainstInterest(["b"])).toBe(false);
      expect(result.notes.join(" ")).toContain("direction of the result");
    });
  it.each(["interested_party", "lesser_tie"] as const)("recognizes a declared %s result against interest", status => {
    const result = check([source("a", status)], ["a"]);
    expect(result.hasAgainstInterest(["a"])).toBe(true);
    expect(result.notes).toEqual([]);
  });
});
