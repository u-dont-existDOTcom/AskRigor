import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// scripts/switches-report.mts, the list each production release record pastes (AGENTS.md, Workflow): what is still only
// for the owner's development accounts, from docs/switches.json, and what the release record names as off for everyone.

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const registry = JSON.parse(readFileSync(new URL("../docs/switches.json", import.meta.url), "utf8")) as {
  switches: { id: string; who: string; setting: string | null; since: string | null; modes: string[] | null;
    next_step_due: string | null }[];
};
const report = (...args: string[]) => execFileSync(process.execPath, ["--import", "tsx", "scripts/switches-report.mts",
  ...args], { cwd: ROOT, encoding: "utf8", stdio: "pipe" });

function withRecord(contents: string, check: (path: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), "switches-report-"));
  try {
    const path = join(dir, "release.md");
    writeFileSync(path, contents);
    check(path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("the switches report", () => {
  it("uses deployed assignments and ignores a rollback and a pasted report", () => {
    withRecord([
      "## Deployed settings", "- `ASKRIGOR_SAFETY_LIMITS=on`", "- `ASKRIGOR_PUBLIC_DOSSIERS=off`",
      "   ## Rollback", "- `ASKRIGOR_SAFETY_LIMITS=off`", "## Off for everyone",
      "- **safety-limits** (`ASKRIGOR_SAFETY_LIMITS`, line 8)",
    ].join("\n"), (path) => {
      const off = report(relative(ROOT, path)).split("## Off for everyone")[1];
      expect(off).toContain(`${relative(ROOT, path)}#deployed-settings`);
      expect(off).not.toContain("**safety-limits**");
      expect(off).toContain("**public-dossiers** (`ASKRIGOR_PUBLIC_DOSSIERS`)");
    });
  });

  it("does not cite an ambiguous deployed settings section", () => {
    withRecord([
      '<a id="deployed-settings"></a>', "", "## Deployed settings", "- `ASKRIGOR_PUBLIC_DOSSIERS=off`",
    ].join("\n"), (path) => {
      expect(() => report(path)).toThrow(/Ambiguous #deployed-settings/u);
    });
  });

  it("reports unknown when the record contains only rollback instructions", () => {
    withRecord("## Rollback\n- `ASKRIGOR_SAFETY_LIMITS=off`", (path) => {
      expect(report(relative(ROOT, path)).split("## Off for everyone")[1]).toMatch(/unknown/iu);
    });
  });

  it("leaves conflicting verified assignments unknown and ignores a fenced example", () => {
    withRecord([
      "~~~md", "## Deployed settings", "- `ASKRIGOR_PUBLIC_DOSSIERS=off`", "~~~",
      "## Deployed settings", "- `ASKRIGOR_SAFETY_LIMITS=on`", "- `ASKRIGOR_SAFETY_LIMITS=off`",
    ].join("\n"), (path) => {
      const off = report(relative(ROOT, path)).split("## Off for everyone")[1];
      expect(off).toContain("No setting is verified off.");
      expect(off).toMatch(/unknown for (\d+) of \1 settings/u);
    });
  });

  it("reads an ISO date and time as a value and goes on to the assignments after it", () => {
    const everyone = registry.switches.filter(({ who, setting }) => who === "everyone_by_setting" && setting !== null)
      .length;
    withRecord([
      "## Deployed settings", "- `ASKRIGOR_ATLAS_PERSON_MARK=2026-11-21T09:30:00+00:00`",
      "- `ASKRIGOR_PUBLIC_DOSSIERS=off`",
    ].join("\n"), (path) => {
      const off = report(relative(ROOT, path)).split("## Off for everyone")[1]!;
      expect(off).toContain("**public-dossiers** (`ASKRIGOR_PUBLIC_DOSSIERS`)");
      expect(off).not.toContain("No setting is verified off.");
      expect(off).not.toContain("**atlas-person-mark**");
      expect(off).toContain(`unknown for ${everyone - 2} of ${everyone} settings`);
    });
  });

  it("counts any value outside a switch's modes as off, and a partial mode as not off", () => {
    withRecord([
      "## Deployed settings", "- `ASKRIGOR_OAUTH_ENABLED=false`", "- `ASKRIGOR_SECOND_READER=disabled`",
      "- `ASKRIGOR_GEMINI_FINAL_CHECK=dev`", "- `ASKRIGOR_PUBLIC_USER_COUNTS=off`",
      "- `ASKRIGOR_ATLAS_PERSON_MARK=2026-11-21T09:30:00Z`", "- `ASKRIGOR_SAFETY_LIMITS=on`",
    ].join("\n"), (path) => {
      const off = report(relative(ROOT, path)).split("## Off for everyone")[1]!;
      expect(off).toContain("**oauth-sign-in** (`ASKRIGOR_OAUTH_ENABLED=false`)");
      expect(off).toContain("**second-reader** (`ASKRIGOR_SECOND_READER=disabled`)");
      expect(off).toContain("**public-user-counts** (`ASKRIGOR_PUBLIC_USER_COUNTS`)");
      for (const id of ["gemini-final-check", "atlas-person-mark", "safety-limits"]) expect(off).not.toContain(`**${id}**`);
    });
  });

  it("prints the same report for an absolute and a relative path", () => {
    withRecord("## Deployed settings\n- `ASKRIGOR_SAFETY_LIMITS=off`", (path) => {
      expect(report(path)).toBe(report(relative(ROOT, path)));
    });
  });

  it("labels finished features with pending dates as awaiting owner date", () => {
    const text = report();
    const pending = registry.switches.filter(({ who, next_step_due }) =>
      (who === "dev" || who === "dev_default") && next_step_due === "awaiting owner date");
    expect(text.match(/Next step, awaiting owner date:/gu) ?? []).toHaveLength(pending.length);
  });

  it("lists every switch still only for the dev accounts, with its next step's date", () => {
    const text = report();
    const devOnly = registry.switches.filter(({ who }) => who === "dev" || who === "dev_default");
    expect(text.startsWith("## Still only for the owner's development accounts\n")).toBe(true);
    expect([...text.matchAll(/^- \*\*([a-z0-9-]+)\*\*/gmu)].map(([, id]) => id)
      .slice(0, devOnly.length)).toEqual(devOnly.map(({ id }) => id));
    expect(text).toContain("- **research-planner** (`ASKRIGOR_RESEARCH_PLANNER`): Right after the quick answer");
    for (const { id, since, next_step_due: due } of devOnly) {
      const section = text.split(`- **${id}**`)[1]!.split("\n- **")[0]!;
      if (since) expect(section).toContain(`Since: ${since}.`);
      if (due === "awaiting owner date") expect(section).toContain("Next step, awaiting owner date:");
      else if (due !== null) {
        const date = new Date(`${due}T00:00:00Z`).toLocaleDateString("en-GB", {
          day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
        });
        expect(section).toContain(`Next step, by ${date.replace("Sept", "Sep")}:`);
      }
    }
    expect(text).toContain("- **learn-mode** (written into the code): ");
    expect(text).not.toContain("**atlas-pages**");
  });

  it("reports unknown for older prose records and identifies the newest record by default", () => {
    const old = report("docs/audits/2026-11-21-release-b-atlas-person-mark-production-release.md");
    const off = old.split("## Off for everyone")[1]!;
    expect(off).toContain("Deployment state is unknown");
    expect(off).not.toContain("#deployed-settings");
    expect(off).not.toContain("**public-dossiers**");
    expect(report()).toMatch(/^The newest release record: docs\/audits\/\d{4}-\d{2}-\d{2}-.+-production-release\.md(?:#deployed-settings)?\.$/mu);
  });
});
