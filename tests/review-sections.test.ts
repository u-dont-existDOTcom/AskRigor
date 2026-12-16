import { describe, expect, it } from "vitest";
import { cutReviewParts } from "../apps/research-mcp/src/review-sections.js";

describe("lossless review sections", () => {
  it.each([
    ["# Opening\r\n", "The next sentence. ", "\r\n", "**Conclusion**"],
    ["## افتتاح\n", "هذه جملة. ", "\n", "__الخاتمة__"],
    ["### 开头 ###\r", "这是一句话。", "\r", "**结论**"],
  ])("reconstructs %s including mixed Unicode and line boundaries", (opening, words, newline, last) => {
    const draft = opening + words.repeat(5_000) + newline.repeat(2) + last + newline + "🌿".repeat(20_000);
    const parts = cutReviewParts(draft);
    expect(parts.map(p => p.text).join("")).toBe(draft);
    expect(parts.every(p => p.text.length < 20_000 && p.text.isWellFormed())).toBe(true);
    expect(parts.filter(p => p.heading === parts[0]!.heading).length).toBeGreaterThan(1);
    expect(parts.at(-1)!.heading).toBe(last.slice(2, -2));
  });
  it("prefers paragraphs to lines, lines to sentences and sentences to a hard cut", () => {
    for (const first of ["a\r\n \r\n", "a\r\n", "Alpha. "]) {
      const later = first.includes(" \r") ? "b\r\n" : "";
      const draft = first + later + "长".repeat(20_000);
      expect(cutReviewParts(draft)[0]!.text).toBe(first);
    }
    expect(cutReviewParts("x".repeat(20_000)).map(p => p.text.length)).toEqual([19_999, 1]);
  });
  it("packs many short sections without splitting any of them", () => {
    const sections = Array.from({ length: 15 }, (_, i) => `## Part ${i}\n${"x".repeat(2000)}\n`);
    const parts = cutReviewParts(sections.join(""));
    expect(parts.map(p => p.text)).toEqual([sections.slice(0, 9).join(""), sections.slice(9).join("")]);
    expect(parts.map(p => p.heading)).toEqual(["Part 0", "Part 9"]);
  });
  it("keeps a heading with the body even when the body needs a hard cut", () => {
    for (const header of ["## Results\n", "# Intro\n\n## Results\n\n"]) {
      const draft = header + "z".repeat(25_000);
      const parts = cutReviewParts(draft);
      expect(parts.map(p => p.text.length)).toEqual([19_999, draft.length - 19_999]);
      expect(parts.map(p => p.text).join("")).toBe(draft);
      expect(parts[0].heading).toBe("Results");
    }
  });
  it("keeps fenced examples, inline bold, indented code and a preamble attached to their text", () => {
    const draft = "preamble\n# One\n**one** and **two**\n~~~\n## example\n~~~\n    # code\n**Two**\nend";
    expect(cutReviewParts(draft)).toEqual([{ text: draft, heading: null, bodyStart: 0 }]);
    expect(cutReviewParts(draft).map(p => p.text).join("")).toBe(draft);
  });
});
