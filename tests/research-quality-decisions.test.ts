import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const decisions = readFileSync(new URL("../docs/design-decisions/research.md", import.meta.url), "utf8").split(/^\*\*/mu);
const titles = [
  "Carry research coverage from the plan into the final check.",
  "Use consistent written-review counts and put directly applicable evidence beside the result.",
  "Keep a trace of the real Atlas quick-answer comparison.",
];

describe("research quality decisions", () => {
  it.each(titles)("records the reason, scope and owner decision for %s", (title) => {
    const entry = decisions.find((entry) => entry.startsWith(title + "**"));
    expect(entry).toBeDefined();
    expect(entry).toMatch(/^Why: \S/mu);
    expect(entry).toMatch(/^Not done: \S/mu);
    expect(entry).toContain("Decided: 1 Dec 2026 (owner answer 449)");
  });
});
