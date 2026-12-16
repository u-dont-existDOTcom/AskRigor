import { describe, expect, it } from "vitest";
import { RESEARCH_REVIEWER_OUTPUT_SCHEMA, RESEARCH_REVIEWER_RUBRIC } from "../apps/research-mcp/src/research-reviewer.js";
import { cutReviewParts } from "../apps/research-mcp/src/review-sections.js";
import { PART_ADDENDUM, reviewParts, type SectionCall } from "../apps/research-mcp/src/sectioned-review.js";

const source = { asked: "What changed?", researchTarget: "Compare the changes", answer: "# A\n" + "a".repeat(11000) +
  "\n**B**\n" + "b".repeat(11000) + "\n## C\n" + "c".repeat(11000) + "\n# D\n" + "d".repeat(11000) };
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
            { part: 1, heading: "A", opening: "a".repeat(200) }, { part: 2, heading: "B", opening: "b".repeat(200) },
            { part: 3, heading: "C", opening: "c".repeat(200) }, { part: 4, heading: "D", opening: "d".repeat(200) },
          ] },
      });
    }
  });
});

describe("cross-pass review", () => {
  it("keeps complete Unicode characters at both excerpt boundaries", async () => {
    const { reviewAcrossParts } = await import("../apps/research-mcp/src/sectioned-review.js");
    const first = "# A\n" + "x".repeat(199);
    const answer = (first + "🌿").padEnd(1499, "y") + "🌿 and more";
    const excerpt = answer.slice(0, 1499);
    const outline = [{ part: 1, heading: "A", opening: "x".repeat(199) }];
    await reviewAcrossParts({ ...source, answer }, cutReviewParts(answer), [undefined], async request => {
      expect(request.bundle).toMatchObject({ opening: excerpt, outline });
      return { json: { gaps: [], duplicates: [] }, searches: 0 };
    }, key);
  });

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

describe("missing claims checked against full parts", () => {
  it("requires a positive reading and a verbatim quote from an eligible part", async () => {
    const { checkPresence, hasPresenceQuote, orderedReviewGaps } = await import("../apps/research-mcp/src/sectioned-review.js");
    const sections = ["# 一\n你好世界。", "# 二\nمرحبا\n  بكم.", "# 三\n结束。"].map(s => cutReviewParts(s)[0]);
    const gap = { kind: "missing" as const, what: "a detail", add: "Give it.", next_question: "Which?" };
    const reading = { reviewed: true, duplicates: [], partGaps: [{ index: 1, part: 1, gap }, { index: 2, part: 2, gap }],
      crossGaps: [{ index: 3, part: 0, gap }, { index: 4, part: 0, gap: { ...gap, kind: "wrong" as const } }] };
    const sent: Parameters<SectionCall>[0][] = [];
    const covered = await checkPresence(sections, reading, async request => {
      sent.push(request);
      const entries = [
        [{ index: 1, present: true, quote: "你好世界。" }, { index: 2, present: true, quote: "你好世界。" },
          { index: 3, present: true, quote: "您好世界。" }],
        [{ index: 1, present: true, quote: "مرحبا بكم." }, { index: 3, present: false, quote: "مرحبا بكم." }],
        [{ index: 3, present: true, quote: "  " }, { index: 4, present: true, quote: "结束。" }],
      ];
      return { json: { checks: entries[sent.length - 1] }, searches: 0 };
    });
    expect(sent.map(request => request.bundle)).toEqual(sections.map((p, i) => ({ part: p.text,
      missing: [...reading.partGaps, reading.crossGaps[0]].filter(g => g.part !== i + 1)
        .map(g => ({ index: g.index, ...g.gap })) })));
    expect(sent.every(request => request.searches === 0 && request.effort === "low")).toBe(true);
    expect(hasPresenceQuote("A statement.", "A paraphrase.")).toBe(false);
    expect(covered).toEqual([{ index: 2, coveredBy: 1 }, { index: 1, coveredBy: 2 }]);
    expect(orderedReviewGaps(reading, covered).map(g => g.index)).toEqual([3, 4]);
  });
});

describe("sectioned advisory note", () => {
  it("reports only the count of covered points and flags incomplete checks", async () => {
    const { answerReviewNote } = await import("../apps/research-mcp/src/research-reviewer.js");
    const { runSectionedReview, CROSS_SCHEMA, PRESENCE_SCHEMA } = await import("../apps/research-mcp/src/sectioned-review.js");
    const gap = { kind: "missing", what: "A detail", add: "Give the detail.", next_question: "Which one?" };
    const quote = "b".repeat(20);
    const result = await runSectionedReview(source, today, async request => {
      if (request.schema === CROSS_SCHEMA) return undefined;
      if (request.schema === PRESENCE_SCHEMA) {
        if ("part" in request.bundle && request.bundle.part === parts[1].text) {
          return { json: { checks: [{ index: 1, present: true, quote }] }, searches: 0 };
        }
        return undefined;
      }
      return { json: { gaps: "part" in request.bundle && request.bundle.part === 1 ? [gap] : [] }, searches: 0 };
    }, key);
    const note = answerReviewNote(result)!;
    expect(note).toContain("Points set aside as covered elsewhere: 1.");
    expect(note).not.toContain(quote);
    expect(note).not.toContain(gap.what);
    expect(note).toContain("presence check did not finish");
    expect(note).toContain("review across parts did not finish");
  });

  it("shows cross points first, all surviving part points in order, and incomplete coverage", async () => {
    const { answerReviewNote } = await import("../apps/research-mcp/src/research-reviewer.js");
    const { runSectionedReview, CROSS_PASS_PROMPT } = await import("../apps/research-mcp/src/sectioned-review.js");
    const gap = { kind: "wrong", what: "Omitted result", next_question: "Which result?", add: "Give the result." };
    const result = await runSectionedReview(source, today, async request => {
      if (request.prompt === CROSS_PASS_PROMPT) return { json: { gaps: [gap], duplicates: [] }, searches: 1 };
      if ("part" in request.bundle && request.bundle.part === 2) return undefined;
      return { json: { gaps: [gap, gap, gap] }, searches: 1 };
    }, key);
    const note = answerReviewNote(result)!;
    expect(note).toContain("sectioned review of this long draft");
    expect(note).toContain("advice: the check's result stands");
    expect(note.match(/\d+\. \[[^\]]+\]/gu)).toEqual(["1. [whole answer]", "2. [part 1 (A)]", "3. [part 1 (A)]",
      "4. [part 1 (A)]", "5. [part 3 (C)]", "6. [part 3 (C)]", "7. [part 3 (C)]", "8. [part 4 (D)]",
      "9. [part 4 (D)]", "10. [part 4 (D)]"]);
    expect(note).toContain("Parts not reviewed: part 2 (B)");
    expect(note).toContain("Points set aside as covered elsewhere: 0.");
    expect(note).not.toContain("presence check did not finish");
    expect(result).toMatchObject({ parts: 4, calls: 5, partGaps: 9, crossGaps: 1, covered: [] });
    const allFailed = await runSectionedReview(source, today, async () => undefined, key);
    expect(answerReviewNote(allFailed)).toContain("did not run");
    expect(answerReviewNote(allFailed)).toContain("part 1 (A), part 2 (B), part 3 (C), part 4 (D)");
    expect(allFailed.calls).toBe(4);
  });
});

it("lets a measurement harness replay the production packets through one import", async () => {
  const harness = await import("../scripts/sectioned-review-measurement.mts");
  const requests: Parameters<SectionCall>[0][] = [];
  const gap = { kind: "missing", what: "A date", add: "Supply the date.", next_question: "When?" };
  const result = await harness.runSectionedReview(source, today, async request => {
    requests.push(request);
    if (request.schema === harness.CROSS_SCHEMA) return { json: { gaps: [gap], duplicates: [] }, searches: 0 };
    if (request.schema === harness.PRESENCE_SCHEMA) return { json: { checks: [] }, searches: 0 };
    expect(request.prompt).toBe(harness.RESEARCH_REVIEWER_RUBRIC + "\n\n" + harness.PART_ADDENDUM);
    expect(request.schema).toBe(harness.RESEARCH_REVIEWER_OUTPUT_SCHEMA);
    return { json: { gaps: [] }, searches: 0 };
  }, key);
  expect(harness.cutReviewParts).toBe(cutReviewParts);
  expect(requests.filter(r => r.prompt === harness.CROSS_PASS_PROMPT)).toHaveLength(1);
  expect(requests.filter(r => r.prompt === harness.PRESENCE_PROMPT)).toHaveLength(result.parts);
  expect(harness.hasPresenceQuote("مرحبا\nبكم", "مرحبا بكم")).toBe(true);
  expect(harness.orderedReviewGaps({ reviewed: true, crossGaps: [], partGaps: [], duplicates: [] })).toEqual([]);
});
