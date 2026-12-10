import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// The owner, 29 Nov 2026: "make sure every time you switch something on only for me, you are testing it and not
// forgetting about it so it doesn't stay only for me"; and 9 Dec 2026: "make sure we have a priority not to leave finished
// features only on dev accounts". docs/switches.json lists every behaviour switch the server reads, and every other
// ASKRIGOR_ name it reads as configuration. This test keeps the registry complete: it fails when
// (a) code outside the tests reads an ASKRIGOR_ name that is in neither list;
// (b) an isDevAccount(, switchHolds( or switchHoldsFor( call has no "// switch: <id>" marker on the line before it, or
//     its marker names an id the registry does not have;
// (c) an entry that is only for the dev accounts (who dev or dev_default) and finished has no next_step_due;
// (d) an entry's setting is no longer read anywhere in the code (or, for a switch the code decides, no marker names it).

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const FIXTURES = "tests/fixtures/switch-registry";

type Who = "dev" | "dev_default" | "everyone_by_setting" | "owner_tool";
interface SwitchEntry {
  id: string;
  setting: string | null;
  modes: string[] | null;
  who: Who;
  gates: string;
  owner_answer: string | null;
  since: string | null;
  finished: "yes" | "no" | "untested";
  paid: string;
  next_step: string | null;
  next_step_due: string | null;
  note?: string;
  code: string[];
}
interface Registry {
  switches: SwitchEntry[];
  configuration: { setting: string; what: string; code: string[] }[];
}

const REGISTRY: Registry = JSON.parse(readFileSync(join(ROOT, "docs/switches.json"), "utf8"));

/**
 * Names the code holds that are not settings it reads, so neither list has them: words of the check report's vocabulary
 * (check-report-vocabulary.ts and the contracts), error codes the settings readers throw, a constant of
 * register-tools.ts and a fixed value of the Hermes pilot's policy.
 */
const NOT_SETTINGS = new Set([
  "ASKRIGOR_AUDIT", "ASKRIGOR_CONTEXT_NOTE", "ASKRIGOR_FINDING_VERSION", "ASKRIGOR_SYSTEM",
  "ASKRIGOR_GEMINI_OAUTH_NEEDS_OAUTH", "ASKRIGOR_GEMINI_OAUTH_NEEDS_RESEARCH_ACCESS_DATABASE",
  "ASKRIGOR_GEMINI_OAUTH_SECRET_INVALID", "ASKRIGOR_OAUTH_CLAUDE_RESOURCE_URL_INVALID", "ASKRIGOR_TRANSPORT_FAILURE",
  "ASKRIGOR_HOLDS", "ASKRIGOR_SERVER_ONLY",
]);

const CHECK_CALL = /\b(?:isDevAccount|switchHolds|switchHoldsFor)\(/u;
const CHECK_DEFINITION = /\bfunction\s+(?:isDevAccount|switchHolds|switchHoldsFor)\s*\(/u;
const MARKER = /^\s*\/\/ switch: (.+)$/u;
const MOVE_THE_MARKER = "A refactor that moves an isDevAccount(, switchHolds( or switchHoldsFor( call must move its " +
  "\"// switch: <id>\" marker with it, to the line right before the call; a new call needs a marker naming its entry " +
  "in docs/switches.json (a new switch needs a new entry).";

/** The source files outside the tests under these folders, relative to the repository's root. */
function sourceFiles(...folders: string[]): string[] {
  const files: string[] = [];
  const walk = (folder: string) => {
    for (const name of readdirSync(join(ROOT, folder))) {
      if (name === "node_modules" || name === "dist") continue;
      const path = `${folder}/${name}`;
      if (statSync(join(ROOT, path)).isDirectory()) {
        if (!/^(?:tests?|fixtures)$/u.test(name)) walk(path);
      } else if (/\.(?:ts|mts|cts|tsx|js|mjs|cjs)$/u.test(name) && !/\.d\.ts$|\.test\./u.test(name)) {
        files.push(path);
      }
    }
  };
  folders.forEach(walk);
  return files;
}

/** A file's lines with its comments taken out (a line keeps its number), so a name or a call in a comment counts for nothing. */
function codeLines(text: string): string[] {
  let inBlock = false;
  return text.split("\n").map((line) => {
    if (inBlock) {
      if (!line.includes("*/")) return "";
      inBlock = false;
      return line.slice(line.indexOf("*/") + 2);
    }
    const trimmed = line.trimStart();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) return "";
    if (trimmed.startsWith("/*")) {
      if (!line.includes("*/")) {
        inBlock = true;
        return "";
      }
      return line.slice(line.indexOf("*/") + 2);
    }
    // An address's "://" and a string's "//" stay; a comment at the end of a line goes.
    return line.replace(/\/\*.*?\*\//gu, "").replace(/(^|[^:"'`\\])\/\/.*$/u, "$1");
  });
}

const textOf = (file: string) => readFileSync(join(ROOT, file), "utf8");

/** Every ASKRIGOR_ name the files' code holds, with where. */
function namesRead(files: readonly string[]): Map<string, string[]> {
  const names = new Map<string, string[]>();
  for (const file of files) {
    codeLines(textOf(file)).forEach((code, index) => {
      for (const [name] of code.matchAll(/\bASKRIGOR_[A-Z0-9_]+\b/gu)) {
        names.set(name!, [...(names.get(name!) ?? []), `${file}:${index + 1}`]);
      }
    });
  }
  return names;
}

const listedSettings = (registry: Registry) => new Set([
  ...registry.switches.flatMap(({ setting }) => setting === null ? [] : [setting]),
  ...registry.configuration.map(({ setting }) => setting),
]);

/** (a) Names the code reads that are in neither list. */
function unlistedNames(files: readonly string[], registry: Registry): string[] {
  const listed = listedSettings(registry);
  return [...namesRead(files)].filter(([name]) => !listed.has(name) && !NOT_SETTINGS.has(name))
    .map(([name, where]) => `${where[0]}: ${name} is in neither list of docs/switches.json. Add it to switches if it ` +
      "changes what AskRigor does or for whom, otherwise to configuration (one line: what it is); a name that is no " +
      "setting at all, such as an error code, goes in NOT_SETTINGS in tests/switch-registry.test.ts.");
}

/** Every isDevAccount(, switchHolds( and switchHoldsFor( call in the files, with the ids its marker names. */
function checkCalls(files: readonly string[]): { at: string; ids: string[] | null }[] {
  return files.flatMap((file) => {
    const raw = textOf(file).split("\n");
    return codeLines(raw.join("\n")).flatMap((code, index) => {
      if (!CHECK_CALL.test(code) || CHECK_DEFINITION.test(code)) return [];
      const marker = MARKER.exec(raw[index - 1] ?? "");
      return [{ at: `${file}:${index + 1}`, ids: marker === null ? null : marker[1]!.split(",").map((id) => id.trim()) }];
    });
  });
}

/** (b) Calls without a marker on the line before, or whose marker names an id the registry does not have. */
function markerProblems(files: readonly string[], registry: Registry): string[] {
  const ids = new Set(registry.switches.map(({ id }) => id));
  return checkCalls(files).flatMap(({ at, ids: named }) => named === null
    ? [`${at}: this call has no "// switch: <id>" marker on the line before it. ${MOVE_THE_MARKER}`]
    : named.filter((id) => !ids.has(id))
      .map((id) => `${at}: its marker names "${id}", which docs/switches.json does not have. ${MOVE_THE_MARKER}`));
}

/** (c) Finished entries only for the dev accounts that have no date for their next step. */
function undatedFinished(registry: Registry): string[] {
  return registry.switches
    .filter(({ who, finished, next_step_due }) => (who === "dev" || who === "dev_default") && finished === "yes" &&
      !(typeof next_step_due === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(next_step_due)))
    .map(({ id }) => `${id} is finished and still only for the dev accounts, but has no next_step_due: give its next ` +
      "step a date (YYYY-MM-DD), so it does not stay only for the owner's accounts unnoticed.");
}

/** (d) Settings the code no longer reads, and switches the code decides that no marker names. */
function staleEntries(files: readonly string[], markedFiles: readonly string[], registry: Registry): string[] {
  const read = namesRead(files);
  const marked = new Set(checkCalls(markedFiles).flatMap(({ ids }) => ids ?? []));
  return [
    ...registry.switches.filter(({ setting }) => setting !== null && !read.has(setting))
      .map(({ id, setting }) => `${id}: ${setting} is not read anywhere in the code; the registry has gone stale ` +
        "(remove the entry, or name the setting that replaced it)."),
    ...registry.switches.filter(({ id, setting }) => setting === null && !marked.has(id))
      .map(({ id }) => `${id}: no "// switch: ${id}" marker names it, so the code no longer makes this check; the ` +
        "registry has gone stale (remove the entry, or mark the call that makes the check now)."),
    ...registry.configuration.filter(({ setting }) => !read.has(setting))
      .map(({ setting }) => `configuration: ${setting} is not read anywhere in the code; the registry has gone stale.`),
  ];
}

const SOURCES = sourceFiles("apps", "packages");
const MARKED = sourceFiles("apps/research-mcp/src");

describe("docs/switches.json, the registry of every switch", () => {
  it("(a) has every ASKRIGOR_ name the code outside the tests reads, in one of its two lists", () => {
    const problems = unlistedNames(SOURCES, REGISTRY);
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("(b) is named by a marker on the line before every dev-account and switch check", () => {
    const problems = markerProblems(MARKED, REGISTRY);
    expect(problems, problems.join("\n")).toEqual([]);
    expect(checkCalls(MARKED).length).toBeGreaterThan(0);
  });

  it("(c) gives a date to the next step of every finished feature still only for the dev accounts", () => {
    const problems = undatedFinished(REGISTRY);
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("(d) names only settings the code still reads, and only checks a marker still names", () => {
    const problems = staleEntries(SOURCES, MARKED, REGISTRY);
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("holds each entry once, with the fields and values the registry describes, and cites files that exist", () => {
    const ids = REGISTRY.switches.map(({ id }) => id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    const settings = [...REGISTRY.switches.flatMap(({ setting }) => setting === null ? [] : [setting]),
      ...REGISTRY.configuration.map(({ setting }) => setting)];
    expect(settings.filter((setting, index) => settings.indexOf(setting) !== index)).toEqual([]);
    for (const entry of REGISTRY.switches) {
      expect(Object.keys(entry).filter((key) => key !== "note"), entry.id).toEqual(["id", "setting", "modes", "who",
        "gates", "owner_answer", "since", "finished", "paid", "next_step", "next_step_due", "code"]);
      expect(["dev", "dev_default", "everyone_by_setting", "owner_tool"], entry.id).toContain(entry.who);
      expect(["yes", "no", "untested"], entry.id).toContain(entry.finished);
      expect(entry.gates, entry.id).toMatch(/^\S[^\n]*[.!?]$/u);
      expect(entry.next_step_due === null || /^\d{4}-\d{2}-\d{2}$/u.test(entry.next_step_due), entry.id).toBe(true);
      expect(entry.since === null || /^docs\/audits\/\d{4}-\d{2}-\d{2}-[^:]+-production-release\.md:\d+(?:-\d+)?$/u
        .test(entry.since), entry.id).toBe(true);
      expect(entry.setting === null ? entry.modes === null : (entry.modes ?? []).length > 0, entry.id).toBe(true);
    }
    const cited = [...REGISTRY.switches.flatMap(({ code, since }) => [...code, ...(since === null ? [] : [since])]),
      ...REGISTRY.configuration.flatMap(({ code }) => code)];
    expect(cited.filter((at) => !existsSync(join(ROOT, at.replace(/:\d+(?:-\d+)?$/u, ""))))).toEqual([]);
    // The registry names settings only, never a value of one (no "NAME=value" for the dev accounts' list).
    expect(JSON.stringify(REGISTRY)).not.toMatch(/ASKRIGOR_DEV_ACCOUNT_KEYS\s*=/u);
  });

  it("fails on a source file with an unmarked isDevAccount( call, saying the marker moves with the call", () => {
    const fixture = `${FIXTURES}/unmarked-dev-account-call.ts`;
    const problems = markerProblems([fixture], REGISTRY);
    expect(problems).toEqual([`${fixture}:5: this call has no "// switch: <id>" marker on the line before it. ` +
      MOVE_THE_MARKER]);
    expect(MOVE_THE_MARKER).toContain("must move its \"// switch: <id>\" marker with it");
    // A marker that names an id the registry lacks fails too: here the real code's, once its entry is taken out.
    const without = { ...REGISTRY, switches: REGISTRY.switches.filter(({ id }) => id !== "research-test-window") };
    expect(markerProblems(MARKED, without)).toEqual([expect.stringMatching(
      /^apps\/research-mcp\/src\/research-contributor-access-tool\.ts:\d+: its marker names "research-test-window", which docs\/switches\.json does not have\. A refactor that moves/u)]);
  });

  it("fails on a source file that reads an ASKRIGOR_ name in neither list", () => {
    const fixture = `${FIXTURES}/unknown-setting.ts`;
    expect(unlistedNames([fixture], REGISTRY)).toEqual([`${fixture}:3: ASKRIGOR_NOT_IN_THE_REGISTRY is in neither ` +
      "list of docs/switches.json. Add it to switches if it changes what AskRigor does or for whom, otherwise to " +
      "configuration (one line: what it is); a name that is no setting at all, such as an error code, goes in " +
      "NOT_SETTINGS in tests/switch-registry.test.ts."]);
    // A name in a comment is not read.
    expect([...namesRead([fixture]).keys()]).toEqual(["ASKRIGOR_NOT_IN_THE_REGISTRY"]);
  });

  it("fails on a finished dev entry without a date, and on a setting no longer read", () => {
    const planner = REGISTRY.switches.find(({ id }) => id === "research-planner")!;
    expect(planner).toMatchObject({ who: "dev", finished: "yes" });
    const without = { ...REGISTRY, switches: REGISTRY.switches.map((entry) => entry === planner
      ? { ...entry, next_step_due: null } : entry) };
    expect(undatedFinished(without)).toEqual([expect.stringMatching(/^research-planner is finished and still only/u)]);
    const renamed = { ...REGISTRY, switches: REGISTRY.switches.map((entry) => entry === planner
      ? { ...entry, setting: "ASKRIGOR_RESEARCH_PLANNER_RENAMED" } : entry) };
    expect(staleEntries(SOURCES, MARKED, renamed)).toEqual([
      "research-planner: ASKRIGOR_RESEARCH_PLANNER_RENAMED is not read anywhere in the code; the registry has gone " +
        "stale (remove the entry, or name the setting that replaced it).",
    ]);
  });
});
