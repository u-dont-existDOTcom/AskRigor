import { readFile } from "node:fs/promises";

import { expect, it } from "vitest";

it("records the December lesson decisions and the scope left for later work", async () => {
  const decisions = await readFile(new URL("../docs/design-decisions/research.md", import.meta.url), "utf8");
  const entry = decisions.split("\n\n").find((paragraph) =>
    paragraph.endsWith("Decided: 2 Dec 2026 (owner answers 446 and 447)")) ?? "";

  expect(entry).toMatch(/^\*\*[^\n]+\*\*\\\nWhy: [^\n]+\\\nNot done: /u);
  expect(entry).toContain("JATS extraction already keeps short bodies");
  for (const [lesson, scope] of [
    ["446.5", "Independent public readback and correction of a previously saved report"],
    ["446.6", "Short papers on the PDF and HTML routes"],
    ["446.9", "Transport-failure wording and error kinds other than type, size and option"],
    ["446.10", "A separately verified reading route"],
    ["447.2", "Saving the comparison with its run provenance"],
  ]) expect(entry).toContain(`${scope} (${lesson}).`);
});
