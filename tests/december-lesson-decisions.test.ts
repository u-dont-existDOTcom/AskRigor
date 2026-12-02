import { readFile } from "node:fs/promises";

import { expect, it } from "vitest";

it("records the December lesson decisions and the scope left for later work", async () => {
  const decisions = await readFile(new URL("../docs/design-decisions.md", import.meta.url), "utf8");
  const entry = decisions.split("**2 December 2026 lesson follow-through.**")[1]?.split("\n\n")[0] ?? "";

  expect(entry).toContain("Short JATS bodies were already kept before this PR.");
  for (const [lesson, scope] of [
    ["446.5", "Independent public readback and correction of a previously saved report."],
    ["446.6", "Short papers on the PDF and HTML routes."],
    ["446.9", "Transport-failure wording and error kinds other than type, size and option."],
    ["446.10", "A separately verified reading route."],
    ["447.2", "Saving the comparison with its run provenance."],
  ]) expect(entry).toContain(`- ${lesson}. ${scope}`);
});
