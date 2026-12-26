import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { getProtocolManifest } from "@askrigor/protocol";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { previousProtocolBytes, protocolBytesLine, releaseServerLines, releaseSettingLines } from "../scripts/release-record.mts";

const root = fileURLToPath(new URL("..", import.meta.url));
const record = "docs/audits/2099-02-03-example-production-release.md";
const roadmap = "site/roadmap/index.html";
const privacy = "site/privacy/index.html";
const inputs = {
  date: "2099-02-03", slug: "example", title: "Example release",
  releaseTime: "01:02", siteReleaseTime: "01:03", lastCheckTime: "01:04",
  deployedCommit: "a".repeat(40), previousCommit: "b".repeat(40),
  imageId: "sha256:" + "c".repeat(64), previousImageId: "sha256:" + "d".repeat(64),
  inImageProbeOkLines: 7,
  catalog: [
    { path: "/mcp", toolCount: 5, listHash: "a".repeat(16), previousHash: "b".repeat(16) },
    { path: "/mcp/claude", toolCount: 4, listHash: "c".repeat(16), previousHash: "d".repeat(16) },
    { path: "/mcp/gemini", toolCount: 3, listHash: "e".repeat(16), previousHash: "f".repeat(16) },
  ],
  settings: { ASKRIGOR_BUILD_COMMIT: "a".repeat(40), NODE_ENV: "production" },
} as const;

// Run the actual CLIs under an isolated root so no concurrent site or release test sees a fake audit.
let dir: string;
function put(path: string, contents: string) {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), contents);
}
function run(script: string, ...args: string[]) {
  return spawnSync(process.execPath, ["--import", "tsx", `scripts/${script}.mts`, ...args], {
    cwd: dir, encoding: "utf8", stdio: "pipe",
  });
}
const generate = () => run("release-record", "--inputs", "example.json");
const check = () => run("release-record", "--check", record);
const summary = "<summary>3 February 2099</summary>";

describe("production release record", () => {
  beforeEach(() => {
    mkdirSync(join(root, ".artifacts"), { recursive: true });
    dir = mkdtempSync(join(root, ".artifacts/release-test-"));
    for (const file of [
      "scripts/release-record.mts", "scripts/switches-report.mts", "scripts/switch-citations.mts",
      "scripts/validate-public-site.mts", "packages/protocol/src/index.ts", "packages/protocol/src/sections.ts",
      "protocols/HRP_Full.xml", "protocols/Universal_Instructions.xml",
    ]) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      copyFileSync(join(root, file), join(dir, file));
    }
    mkdirSync(join(dir, "docs/audits"), { recursive: true });
    put("docs/switches.json", JSON.stringify({
      switches: [
        { id: "example", setting: "EXAMPLE_SWITCH", modes: ["off", "preview"], who: "everyone_by_setting",
          gates: "Example", code: [], since: null },
        { id: "other", setting: "OTHER_SWITCH", modes: ["enabled"], who: "everyone_by_setting",
          gates: "Other", code: [], since: null },
      ],
      configuration: ["NODE_ENV", "ASKRIGOR_ACTIONS_API_KEY"].map((setting) => ({ setting, code: [] })),
    }));
    put("example.json", JSON.stringify(inputs));
    put(roadmap, `<section id="whats-new">${summary}</section>`);
    put(privacy, '<p class="meta">Effective February 3, 2099</p>');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("writes exact fixed sections and the CLI's entire report, and refuses to overwrite author edits", async () => {
    const hrp = await getProtocolManifest("hrp");
    const universal = await getProtocolManifest("universal");
    const pair = `HRP ${hrp.version} (${hrp.revisionDate}, \`${hrp.sha256}\`) and ` +
      `Universal ${universal.version} (${universal.revisionDate}, \`${universal.sha256}\`)`;
    put("docs/audits/2099-02-02-old-production-release.md", "older");
    put("docs/audits/2099-02-03-earlier-production-release.md",
      `Status: **released** 2099-02-03 at 01:01 UTC\n\n## Protocol bytes\n\nUnchanged: ${pair}.\n`);
    put("docs/audits/2099-02-03-later-production-release.md", "Status: **released** 2099-02-03 at 01:05 UTC");
    put("docs/audits/2099-02-04-future-production-release.md", "later");
    const result = generate();
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toBe(record + "\n");
    const text = readFileSync(join(dir, record), "utf8");
    const [draft, pasted] = text.split("## Switch report\n\n");
    const cli = run("switches-report", record);
    expect(cli.status, cli.stderr).toBe(0);
    expect(pasted).toBe(`The output of \`npx tsx scripts/switches-report.mts ${record}\` after this release:\n\n${cli.stdout}`);
    expect(pasted).toContain(`The release record: ${record}.`);
    const judgments = [...draft!.matchAll(/^## (.+)\n\nTODO\(release-author\): (.+)\n\n/gmu)];
    expect(judgments.map((m) => m[1])).toEqual([
      "The owner's decisions", "What the release carries", "Quiet window", "Rollback", "Migrations",
      "Boundaries", "Other acceptance", "Follow-ups",
    ]);
    expect(draft!.replace(/^## .+\n\nTODO\(release-author\): .+\n\n/gmu, "")).toBe([
      "# Production release, 3 February 2099 (Example release)",
      `Status: **released** 2099-02-03 at 01:02 UTC (\`RELEASE_OK ${inputs.deployedCommit}\`); ` +
        "the public site at 01:03 UTC; the last check passed at 01:04 UTC.",
      "## Protocol bytes", `Unchanged: ${pair}.`,
      "## Server",
      `- **Image.** \`askrigor-research:${inputs.deployedCommit}\`, ID \`${inputs.imageId}\`.\n` +
        `- **Before.** The server ran \`bbbbbbbb\` (image \`${inputs.previousImageId}\`).`,
      "## Deployed settings",
      `- \`ASKRIGOR_BUILD_COMMIT=${inputs.deployedCommit}\`\n- \`NODE_ENV=production\``,
      "## Acceptance",
      "- **In-image probe.** `IN_IMAGE_PROBE_OK`, 7 `ok` lines.\n" +
        "- **Catalog.** `PUBLIC_CATALOG_RECEIPT_OK`: `/mcp` 5 tools, `aaaaaaaaaaaaaaaa` (was `bbbbbbbbbbbbbbbb`); " +
        "`/mcp/claude` 4 tools, `cccccccccccccccc` (was `dddddddddddddddd`); " +
        "`/mcp/gemini` 3 tools, `eeeeeeeeeeeeeeee` (was `ffffffffffffffff`).",
      "",
    ].join("\n\n"));
    put(record, "preserve these edits");
    const again = generate();
    expect(again.status).toBe(1);
    expect(again.stderr).toContain("EEXIST");
    expect(readFileSync(join(dir, record), "utf8")).toBe("preserve these edits");
  }, 30_000);

  it("publishes an exact declared mode and uses it in the switch report", () => {
    put("example.json", JSON.stringify({ ...inputs, settings: { EXAMPLE_SWITCH: "off" } }));
    const result = generate();
    expect(result.status, result.stderr).toBe(0);
    const text = readFileSync(join(dir, record), "utf8");
    expect(text).toContain("## Deployed settings\n\n- `EXAMPLE_SWITCH=off`\n\n");
    expect(text).toContain("- **example** (`EXAMPLE_SWITCH`): Example.");
  });

  it("rejects another switch's mode, different case and extra whitespace without echoing the value", () => {
    for (const value of ["enabled", "PREVIEW", "preview "]) {
      put("example.json", JSON.stringify({ ...inputs, settings: { EXAMPLE_SWITCH: value } }));
      const result = generate();
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("No public value allowed for this assignment: EXAMPLE_SWITCH");
      expect(result.stdout + result.stderr).not.toContain(value);
      expect(existsSync(join(dir, record))).toBe(false);
    }
  });

  it("regenerates the public December 13 Deployed settings list byte for byte with the real registry", () => {
    const published = readFileSync(join(root, "docs/audits/2026-12-13-research-record-and-reviewer-production-release.md"), "utf8");
    const expected = published.split("## Deployed settings\n\n")[1]!.split("\n\n")[0]!;
    const deployedCommit = /RELEASE_OK ([a-f0-9]{40})/u.exec(published)![1]!;
    const settings = {
      ASKRIGOR_BUILD_COMMIT: deployedCommit,
      ASKRIGOR_FULL_PROTOCOL: "on",
      ASKRIGOR_ATLAS_RESEARCH_REQUESTS: "enabled",
      ASKRIGOR_FIRST_LOOK: "enabled",
      ASKRIGOR_GEMINI_FINAL_CHECK: "on",
      ASKRIGOR_CLOSING_COMPARISON: "dev",
    };
    expect(releaseSettingLines({ deployedCommit, settings })).toBe(expected);
  });

  it.each(["UNLISTED", "ASKRIGOR_ACTIONS_API_KEY", "ASKRIGOR_BUILD_COMMIT", "NODE_ENV"])(
    "rejects unsafe assignments to %s before writing or printing values", (name) => {
      put("example.json", JSON.stringify({ ...inputs, settings: { [name]: "invented-private-value" } }));
      const result = generate();
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(name);
      expect(result.stdout + result.stderr).not.toContain("invented-private-value");
      expect(existsSync(join(dir, record))).toBe(false);
    },
  );

  it("rejects outside paths, links, environment files, invalid JSON and traversal in slugs", () => {
    put("runtime.env", JSON.stringify(inputs));
    symlinkSync("runtime.env", join(dir, "alias.json"));
    for (const file of ["../../package.json", "runtime.env", "alias.json"]) {
      expect(run("release-record", "--inputs", file).status).toBe(1);
    }
    put("example.json", '{"example":"invented-private-value"');
    const malformed = generate();
    expect(malformed.status).toBe(1);
    expect(malformed.stderr).not.toContain("invented-private-value");
    put("example.json", JSON.stringify({ ...inputs, slug: "../outside" }));
    expect(generate().stderr).toContain("slug");
  });

  it("checks markers and roadmap dates independently, accepting a summary or a quiet date", () => {
    put(record, "Text with TODO(release-author) still inside it.");
    expect(check().stderr).toContain("TODO(release-author)");
    expect(check().status).toBe(1);
    put(record, "# Finished release\n\nAll author sections complete.\n");
    put(roadmap, '<section id="whats-new"></section>');
    const missing = check();
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain(summary);
    for (const coverage of [summary, "<!-- Releases people wouldn't notice: 2099-02-02, 2099-02-03 -->"]) {
      put(roadmap, `<section id="whats-new">${coverage}</section>`);
      expect(check().status).toBe(0);
    }
  });

  it("refuses a stale Privacy Notice at release check, even if the roadmap and older record pass", () => {
    put(record, "# Finished release");
    put("docs/audits/2099-02-04-newest-production-release.md", "# Newest release");
    expect(check().status).toBe(1);
    expect(check().stderr).toContain("Privacy Notice effective date is older than the newest release record");
    expect(check().stderr).toContain("2099-02-04");
    put(privacy, '<p class="meta">Effective February 4, 2099</p>');
    expect(check().status).toBe(0);
    put(privacy, '<p class="meta">Effective February 30, 2099</p>');
    expect(check().status).toBe(1);
    expect(check().stderr).toContain("valid Privacy Notice effective date");
  });

  it("keeps the existing release-day decision explicit for both draft dates", () => {
    const decisions = readFileSync(join(root, "docs/design-decisions/releases.md"), "utf8");
    const marker = decisions.split("\n").find(line => line.startsWith("RELEASE-DAY MARKER:"));
    expect(marker).toContain("actual release day");
    expect(marker).toContain("24 December");
    expect(marker).toContain("27 December");
    expect(marker).toContain("not this build");
  });

  it("compares hashes even when versions match and takes the current pair from a changed record", () => {
    const hrp = { name: "HRP", version: "1.2", revisionDate: "2099-02-01", sha256: "a".repeat(64) };
    const universal = { ...hrp, name: "Universal", sha256: "b".repeat(64) };
    const previous = "## Protocol bytes\n\n" + protocolBytesLine([hrp, universal], undefined, false);
    const next = [hrp, { ...universal, sha256: "c".repeat(64) }] as const;
    const changed = protocolBytesLine(next, previous, false);
    expect(changed).toContain(`Changed from ${previousProtocolBytes(previous)}: HRP `);
    expect(protocolBytesLine(next, "## Protocol bytes\n\n" + changed, false)).toMatch(/^Unchanged: HRP /u);
    expect(() => previousProtocolBytes("## Protocol bytes\n\nunknown")).toThrow(/Cannot establish/u);
  });

  it("reproduces the public December 13 Protocol bytes and both Server lines byte for byte", () => {
    const read = (name: string) => readFileSync(join(root, "docs/audits", name + "-production-release.md"), "utf8");
    const prior = read("2026-12-03-owner-answer-468b");
    const published = read("2026-12-13-research-record-and-reviewer");
    // Historical inputs stay tied to the released bytes even after the next protocol revision.
    const historical = (name: string) => {
      const [, version, revisionDate, sha256] = new RegExp(name + " ([\\d.]+) \\(([\\d-]+), `([a-f0-9]{64})`\\)")
        .exec(published)!;
      return { name, version: version!, revisionDate: revisionDate!, sha256: sha256! };
    };
    const line = protocolBytesLine([historical("HRP"), historical("Universal")], prior, true);
    const server = releaseServerLines({
      ...inputs,
      catalog: [...inputs.catalog],
      deployedCommit: "9012995de1f678699464247a19ec8a6786e46fff",
      previousCommit: "4f8f60a1dd84fbc980921d467ec3ada443022b67",
      imageId: "sha256:b4c704a854276591f68b6df34074b42b27684d64ce7f7c3fbb275d39a70f088c",
      previousImageId: "sha256:55f7cb6843d1ec76114c107b1fe096f1c7463c4a7b540714fc67d54f28a7f24f",
      archive: { bytes: 125_735_798, sha256: "5f0df727284de8a08eadf558816e014a398d2cd832dfd86066dd748abba6eb0f", checksumLines: 20 },
      beforeEnvironmentChecked: true,
    });
    const expected = published.slice(published.indexOf("## Protocol bytes"), published.indexOf("- **Quiet window."));
    expect(`## Protocol bytes\n\n${line}\n\n## Server\n\n${server}\n`).toBe(expected);
  });
});
