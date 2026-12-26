import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("retains every old privacy sentence and existing link in the approved destination, and rejects omissions", () => {
  const output = execFileSync(process.execPath, [fileURLToPath(new URL("../scripts/check-w122-privacy-preservation.mjs", import.meta.url))], { encoding: "utf8" });
  expect(output).toContain('"units":364');
  expect(output).toContain("4 negative controls rejected");
});
