import { expect, it } from "vitest";
import { readFile } from "node:fs/promises";
it("W146 review 5 — records the four changed catalogs, old list behavior and one refresh per app", async () => {
  const text = await readFile(new URL("../docs/tool-list-changes-waiting.md",import.meta.url),"utf8");
  const row = text.split("\n").find(line=>line.startsWith("| W146"));
  expect(row).toBeDefined();
  for(const phrase of ["MCP", "Claude", "Gemini", "lean", "later_inputs", "one refresh per app", "anyOf"]) expect(row).toContain(phrase);
});

