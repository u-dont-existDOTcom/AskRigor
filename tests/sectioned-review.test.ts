import { describe, expect, it } from "vitest";
import { RESEARCH_REVIEWER_OUTPUT_SCHEMA, RESEARCH_REVIEWER_RUBRIC } from "../apps/research-mcp/src/research-reviewer.js";
import { cutReviewParts } from "../apps/research-mcp/src/review-sections.js";
import { PART_ADDENDUM, reviewParts, type SectionCall } from "../apps/research-mcp/src/sectioned-review.js";

const source = { asked: "What changed?", researchTarget: "Compare the changes", answer: "# A\n" + "a".repeat(250) +
  "\n**B**\nsecond\n## C\nthird\n# D\nfourth" };
const parts = cutReviewParts(source.answer);
const today = "2026-12-09";
const key = "synthetic-key";

describe("sectioned review packets", () => {
  it("sends the original rubric and schema, the complete outline, and only the current part", async () => {
    const sent: Parameters<SectionCall>[0][] = [];
    let active = 0, peak = 0;
    const result = await reviewParts(source, today, parts, async request => {
      sent.push(request);
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      return { json: { gaps: [] }, searches: 1 };
    }, key);
    expect(peak).toBe(3);
    expect(result).toEqual(parts.map(() => ({ gaps: [], searches: 1 })));
    expect(sent).toHaveLength(4);
    for (const [i, request] of sent.entries()) {
      expect(request).toEqual({
        prompt: RESEARCH_REVIEWER_RUBRIC + "\n\n" + PART_ADDENDUM,
        schema: RESEARCH_REVIEWER_OUTPUT_SCHEMA, searches: 2,
        bundle: { today, asked: source.asked, research_target: source.researchTarget, answer: parts[i].text,
          part: i + 1, total_parts: 4, outline: [
            { part: 1, heading: "A", opening: "a".repeat(200) }, { part: 2, heading: "B", opening: "second\n" },
            { part: 3, heading: "C", opening: "third\n" }, { part: 4, heading: "D", opening: "fourth" },
          ] },
      });
    }
  });
});

describe("cross-pass review", () => {
  it("sends indexed part readings after the parts, and keeps one copy of a repeated gap", async () => {
    const { reviewAcrossParts, orderedReviewGaps } = await import("../apps/research-mcp/src/sectioned-review.js");
    const gap = { kind: "wrong" as const, what: "wrong date", add: "Correct the date.", next_question: "Which year?" };
    const reviews = [{ gaps: [gap, gap], searches: 0 }, undefined, { gaps: [gap], searches: 1 }, undefined];
    const long = { ...source, answer: source.answer + "z".repeat(2_000) };
    const actual = await reviewAcrossParts(long, cutReviewParts(long.answer), reviews, async request => {
      expect(request.bundle).toMatchObject({ opening: long.answer.slice(0, 1_500), first_cross_index: 4,
        part_reviews: [{ part: 1, reviewed: true, gaps: [{ index: 1 }, { index: 2 }] },
          { part: 2, reviewed: false, gaps: [] }, { part: 3, reviewed: true, gaps: [{ index: 3 }] },
          { part: 4, reviewed: false, gaps: [] }] });
      return { json: { gaps: [gap], duplicates: [
        { drop: 2, keep: 1 }, { drop: 1, keep: 2 }, { drop: 3, keep: 4 }, { drop: 4, keep: 1 }, { drop: 1, keep: 8 },
      ] }, searches: 0 };
    }, key);
    expect(actual.reviewed).toBe(true);
    expect(orderedReviewGaps(actual).map(p => p.index)).toEqual([4, 1]);
  });
});
