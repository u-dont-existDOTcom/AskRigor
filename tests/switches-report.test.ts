import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// scripts/switches-report.mts, the list each production release record pastes (AGENTS.md, Workflow): what is still only
// for the owner's development accounts, from docs/switches.json, and what the release record names as off for everyone.

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const registry = JSON.parse(readFileSync(new URL("../docs/switches.json", import.meta.url), "utf8")) as {
  switches: { id: string; who: string; next_step_due: string | null }[];
};
const report = (...args: string[]) => execFileSync(process.execPath, ["--import", "tsx", "scripts/switches-report.mts",
  ...args], { cwd: ROOT, encoding: "utf8" });

describe("the switches report", () => {
  it("lists every switch still only for the dev accounts, with its next step's date", () => {
    const text = report();
    const devOnly = registry.switches.filter(({ who }) => who === "dev" || who === "dev_default");
    expect(text.startsWith("## Still only for the owner's development accounts\n")).toBe(true);
    expect([...text.matchAll(/^- \*\*([a-z0-9-]+)\*\*/gmu)].map(([, id]) => id)
      .slice(0, devOnly.length)).toEqual(devOnly.map(({ id }) => id));
    expect(text).toContain("- **research-planner** (`ASKRIGOR_RESEARCH_PLANNER`): Right after the quick answer");
    // Each finished one's next step with its date, as the registry gives it (2026-12-17 reads "17 Dec 2026").
    for (const { next_step_due: due } of devOnly.filter(({ next_step_due }) => next_step_due !== null)) {
      const [year, month, day] = due!.split("-").map(Number);
      const words = `${day} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][month! - 1]} ${year}`;
      expect(text).toContain(`  Next step, by ${words}: `);
    }
    expect(text).toContain("- **learn-mode** (written into the code): ");
    expect(text).not.toContain("**atlas-pages**");
  });

  it("names as off for everyone only what the release record says exactly is off", () => {
    const older = report("docs/audits/2026-11-21-release-b-atlas-person-mark-production-release.md");
    const off = older.slice(older.indexOf("## Off for everyone"));
    expect([...off.matchAll(/^- \*\*([a-z0-9-]+)\*\* \(`(ASKRIGOR_[A-Z_]+)`, line (\d+)\)/gmu)]
      .map(([, id, setting, line]) => [id, setting, Number(line)])).toEqual([
      ["atlas-show-saved-findings", "ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS", 108],
      ["public-dossiers", "ASKRIGOR_PUBLIC_DOSSIERS", 19],
    ]);
    // The 3 Dec 2026 record states its settings in prose ("off unless exactly enabled"), which the report does not read.
    expect(report("docs/audits/2026-12-03-owner-answer-468b-production-release.md")).toMatch(new RegExp("The release " +
      "record, docs/audits/2026-12-03-owner-answer-468b-production-release\\.md, names none of the \\d+ settings for " +
      "everyone as off in a form this script reads exactly"));
    // Without an argument it reads the newest record in docs/audits.
    expect(report()).toMatch(/^(?:The newest release record|Settings for everyone that the newest release record), docs\/audits\/\d{4}-\d{2}-\d{2}-[^,]+-production-release\.md, names/mu);
  });
});
