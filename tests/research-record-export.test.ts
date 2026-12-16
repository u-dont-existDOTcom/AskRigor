import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const unit = (extension: string) => readFileSync(new URL(
  `../deploy/systemd/askrigor-research-record-export.${extension}`, import.meta.url,
), "utf8").split(/\r?\n/u);

it("schedules the root-only archive once per UTC day and catches up after downtime", () => {
  const timer = unit("timer");
  expect(timer.filter((line) => line.startsWith("OnCalendar="))).toEqual(["OnCalendar=*-*-* 02:15:00 UTC"]);
  expect(timer).toEqual(expect.arrayContaining([
    "Persistent=true", "Unit=askrigor-research-record-export.service", "WantedBy=timers.target",
  ]));
  expect(unit("service")).toEqual(expect.arrayContaining([
    "Type=oneshot", "User=root", "Group=root", "UMask=0077", "StateDirectory=askrigor-research-record-exports",
    "StateDirectoryMode=0700", "ExecStart=/opt/askrigor/living-evidence/export-research-record.sh",
  ]));
});

const monitor = fileURLToPath(new URL("../infra/living-evidence-production/monitor-research-record-export.sh", import.meta.url));
const systemUnit = (name: string) => readFileSync(new URL("../deploy/systemd/" + name, import.meta.url), "utf8");
const alert = "askrigor-research-record-export-alert.service";
const exportsPath = (path: string) => join(path, "research-record-2026-12-08.tar");

it("both backup failures and the independent hourly age check reach the separate issue reporter", () => {
  const service = systemUnit("askrigor-research-record-export.service");
  const check = systemUnit("askrigor-research-record-freshness.service");
  const timer = systemUnit("askrigor-research-record-freshness.timer");
  for (const value of [service, check]) {
    expect(value).toContain("OnFailure=" + alert);
    expect(value).not.toContain("LoadCredential");
  }
  expect(timer).toContain("OnCalendar=*-*-* *:30:00 UTC");
  expect(timer).toContain("Persistent=true");
  expect(systemUnit(alert)).toContain("LoadCredential=issue-token:");
  expect(systemUnit(alert)).toContain("Restart=on-failure");
});

it("fails for a missing or more than 26-hour-old archive, and ignores partial files and symlinks", () => {
  const work = mkdtempSync(join(tmpdir(), "archive-freshness-"));
  try {
    const seconds = 1_800_000_000;
    writeFileSync(join(work, "date"), "#!/bin/sh\necho " + seconds + "\n", { mode: 0o700 });
    const check = () => spawnSync("bash", [monitor, "check"], { encoding: "utf8",
      env: { ...process.env, PATH: work + ":" + process.env.PATH, ASKRIGOR_RESEARCH_RECORD_EXPORTS: work } }).status;
    expect(check()).toBe(1);
    const partial = join(work, ".research-record-today.partial");
    writeFileSync(partial, "unfinished");
    symlinkSync(partial, exportsPath(work));
    expect(check()).toBe(1);
    unlinkSync(exportsPath(work));
    writeFileSync(exportsPath(work), "verified synthetic file");
    function age(secondsOld: number) {
      utimesSync(exportsPath(work), seconds - secondsOld, seconds - secondsOld);
      return check();
    }
    expect(age(26 * 3600)).toBe(0);
    expect(age(26 * 3600 + 1)).toBe(1);
    expect(age(-60)).toBe(1);
  } finally { rmSync(work, { recursive: true, force: true }); }
});

it("posts a fixed issue once per incident, retries a failed post and never sends archive or credential contents in the issue", () => {
  const work = mkdtempSync(join(tmpdir(), "archive-incident-"));
  try {
    const sent = join(work, "request");
    const code = join(work, "status");
    writeFileSync(join(work, "curl"), '#!/bin/sh\ncat >/dev/null\nprintf "%s\\n" "$@" >> "$REQUEST"\ncat "$STATUS"\n', { mode: 0o700 });
    writeFileSync(join(work, "issue-token"), "synthetic-only-token");
    writeFileSync(exportsPath(work), "synthetic-private-record");
    const send = () => spawnSync("bash", [monitor, "alert"], { env: { ...process.env, PATH: work + ":" + process.env.PATH,
      REQUEST: sent, STATUS: code, ASKRIGOR_RESEARCH_RECORD_EXPORTS: work, STATE_DIRECTORY: work, CREDENTIALS_DIRECTORY: work } }).status;
    writeFileSync(code, "503");
    expect(send()).toBe(1);
    writeFileSync(code, "201");
    expect(send()).toBe(0);
    expect(send()).toBe(0);
    const first = readFileSync(sent, "utf8");
    expect(first.match(/https:\/\/api\.github\.com\/repos\/u-dont-existDOTcom\/AskRigor\/issues/gu)).toHaveLength(2);
    expect(first).not.toMatch(/synthetic-private-record|synthetic-only-token/u);
    const earlier = Math.floor(Date.now() / 1000) - 7200;
    utimesSync(exportsPath(work), earlier, earlier);
    expect(send()).toBe(0);
    expect(readFileSync(sent, "utf8").length).toBeGreaterThan(first.length);
  } finally { rmSync(work, { recursive: true, force: true }); }
});
