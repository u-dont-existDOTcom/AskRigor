import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("describes how to select trial cases without pointing to private files", () => {
  const plan = readFileSync(new URL(
    "../docs/superpowers/plans/2026-11-30-own-ai-planner-trial.md", import.meta.url
  ), "utf8");
  expect(plan).toContain("November 21 and 22");
  expect(/\baskrigor\/(?:[a-z0-9][\w.-]*\/)+/u.test(plan), "private directory path").toBe(false);
  expect(/github\.com\/[^/\s]+\/owner-pages(?:[/?#\s]|$)/iu.test(plan), "private repository link").toBe(false);
});
