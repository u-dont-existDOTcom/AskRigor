import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parseSync, Visitor, type ESTree } from "vite";
import { describe, expect, it } from "vitest";

import { markdownAnchors, switchCitationProblems } from "../scripts/switch-citations.mts";

// The owner, 29 Nov 2026: "make sure every time you switch something on only for me, you are testing it and not
// forgetting about it so it doesn't stay only for me"; and 9 Dec 2026: "make sure we have a priority not to leave finished
// features only on dev accounts". docs/switches.json lists every behaviour switch the server reads, and every other
// setting it reads as configuration. This test fails when
// (a) a detected environment read is in neither list;
// (b) a switch helper call or dev-account predicate has no registry marker on the previous line;
// (c) a finished dev or dev_default entry has neither a real date nor an explicit pending date;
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

const CHECK_CALLS = new Set(["isDevAccount", "devFeatureEnabled", "switchHolds", "switchHoldsFor", "devAccount"]);
const CONFIG_READERS = new Set(["requiredEnvironment", "requiredSecret", "positiveDecimalEnvironment"]);
const MOVE_THE_MARKER = 'A refactor must move its "// switch: <id>" marker with it, to the line before the check.';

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

type MarkedCheck = { at: string; ids: string[] | null };
type SourceFacts = { reads: Map<string, string[]>; checks: MarkedCheck[] };
const scanned = new Map<string, SourceFacts>();

function memberName(node: ESTree.MemberExpression): string | undefined {
  if (!node.computed && node.property.type === "Identifier") return node.property.name;
  if (node.computed && node.property.type === "Literal" && typeof node.property.value === "string") return node.property.value;
}

function nameOf(node: ESTree.Node) {
  return node.type === "Identifier" ? node.name : node.type === "MemberExpression" ? memberName(node) : undefined;
}

/** Direct reads on process.env, an injected env, or the n8n expression environment. */
function environment(node: ESTree.Node) {
  return node.type === "Identifier" ? node.name === "env" || node.name === "$env"
    : node.type === "MemberExpression" && nameOf(node.object) === "process" && memberName(node) === "env";
}

function sourceFacts(file: string): SourceFacts {
  const cached = scanned.get(file);
  if (cached) return cached;
  const source = readFileSync(join(ROOT, file), "utf8");
  const reads = new Map<string, string[]>();
  const checks: MarkedCheck[] = [];
  const record = (name: string, line: number) => {
    if (/^[A-Z][A-Z0-9_]*$/u.test(name)) reads.set(name, [...(reads.get(name) ?? []), `${file}:${line}`]);
  };
  function scan(text: string, lineOffset = 0) {
    const parsed = parseSync(file.endsWith(".json") ? "expression.js" : file, text, { preserveParens: false });
    if (parsed.errors.length) throw new Error(`Cannot scan ${file}: ${parsed.errors[0]!.message}`);
    const lines = text.split("\n");
    const lineEnds: number[] = [];
    let offset = 0;
    for (const line of lines) lineEnds.push(offset += line.length + 1);
    const lineOf = (pos: number) => lineEnds.findIndex((end) => end > pos) + 1;
    const markers = new Map<number, string[]>();
    for (const comment of parsed.comments) {
      if (comment.type !== "Line" || !comment.value.startsWith(" switch: ")) continue;
      const line = lineOf(comment.start);
      if (lines[line - 1]!.trim() === `//${comment.value.trimEnd()}`) {
        markers.set(line, comment.value.slice(" switch: ".length).split(",").map((id) => id.trim()));
      }
    }
    const checked = new Set<number>();
    const check = (pos: number) => {
      const line = lineOf(pos);
      if (!checked.has(line)) checks.push({ at: `${file}:${line + lineOffset}`, ids: markers.get(line - 1) ?? null });
      checked.add(line);
    };
    // Account membership is also passed around as a boolean. Inspect its use as a predicate,
    // independently of the call that originally computed it.
    const predicate = (node: ESTree.Node) => {
      if (["devAccount", "devResearcher"].includes(nameOf(node) ?? "")) check(node.start);
    };
    const writes = new Set<number>();
    new Visitor({
      AssignmentExpression(node) {
        if (node.operator === "=") writes.add(node.left.start);
      },
      UnaryExpression(node) {
        if (node.operator === "delete") writes.add(node.argument.start);
        if (node.operator === "!") predicate(node.argument);
      },
      ConditionalExpression(node) { predicate(node.test); },
      IfStatement(node) { predicate(node.test); },
      LogicalExpression(node) { predicate(node.left); predicate(node.right); },
      BinaryExpression(node) { predicate(node.left); predicate(node.right); },
      MemberExpression(node) {
        if (environment(node.object) && !writes.has(node.start)) {
          const name = memberName(node);
          if (name) record(name, lineOffset + lineOf(node.start));
        }
      },
      VariableDeclarator(node) {
        if (node.init && environment(node.init) && node.id.type === "ObjectPattern") {
          for (const property of node.id.properties) {
            if (property.type === "Property" && !property.computed && property.key.type === "Identifier") {
              record(property.key.name, lineOffset + lineOf(property.start));
            }
          }
        }
      },
      CallExpression(node) {
        const name = nameOf(node.callee);
        if (CHECK_CALLS.has(name ?? "")) check(node.callee.start);
        const key = node.arguments[0];
        if (CONFIG_READERS.has(name ?? "") && key?.type === "Literal" && typeof key.value === "string") {
          record(key.value, lineOffset + lineOf(key.start));
        }
      },
    }).visit(parsed.program);
  }
  if (file.endsWith(".workflow.json")) {
    // n8n executes these JSON string values as expressions; other workflow text is descriptive.
    const workflow = parseSync("workflow.js", `(${source})`);
    if (workflow.errors.length) throw new Error(`Cannot scan ${file}`);
    new Visitor({
      Literal(node) {
        if (typeof node.value !== "string") return;
        const expression = /^=\{\{([\s\S]+)\}\}$/u.exec(node.value)?.[1];
        if (expression) scan(`(${expression})`, source.slice(0, node.start - 1).split("\n").length - 1);
      },
    }).visit(workflow.program);
  } else scan(source);
  const facts = { reads, checks };
  scanned.set(file, facts);
  return facts;
}

function namesRead(files: readonly string[]) {
  const reads = new Map<string, string[]>();
  for (const file of files) {
    for (const [name, at] of sourceFacts(file).reads) reads.set(name, [...(reads.get(name) ?? []), ...at]);
  }
  return reads;
}

const listedSettings = (registry: Registry) => new Set([
  ...registry.switches.flatMap(({ setting }) => setting === null ? [] : [setting]),
  ...registry.configuration.map(({ setting }) => setting),
]);

/** (a) Names the code reads that are in neither list. */
function unlistedNames(files: readonly string[], registry: Registry): string[] {
  const listed = listedSettings(registry);
  return [...namesRead(files)].filter(([name]) => !listed.has(name))
    .map(([name, where]) => `${where[0]}: ${name} is in neither list of docs/switches.json. Add it to switches if it ` +
      "changes what AskRigor does or for whom, otherwise to configuration.");
}

const checkCalls = (files: readonly string[]) => files.flatMap((file) => sourceFacts(file).checks);

/** (b) Calls without a marker on the line before, or whose marker names an id the registry does not have. */
function markerProblems(files: readonly string[], registry: Registry): string[] {
  const ids = new Set(registry.switches.map(({ id }) => id));
  return checkCalls(files).flatMap(({ at, ids: named }) => named === null
    ? [`${at}: this check has no "// switch: <id>" marker on the line before it. ${MOVE_THE_MARKER}`]
    : named.filter((id) => !ids.has(id))
      .map((id) => `${at}: its marker names "${id}", which docs/switches.json does not have. ${MOVE_THE_MARKER}`));
}

function validDue(due: unknown): boolean {
  if (due === "awaiting owner date") return true;
  if (typeof due !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(due)) return false;
  const date = new Date(`${due}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === due;
}

/** (c) Finished entries only for the dev accounts that have no date for their next step. */
function undatedFinished(registry: Registry): string[] {
  return registry.switches
    .filter(({ who, finished, next_step_due }) => (who === "dev" || who === "dev_default") && finished === "yes" &&
      !validDue(next_step_due))
    .map(({ id }) => `${id} is finished and still only for the dev accounts, but its next_step_due is missing or not a ` +
      "real date: give its next step a calendar date (YYYY-MM-DD) or explicitly record \"awaiting owner date\".");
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

const SOURCES = [...sourceFiles("apps", "packages"), "ops/n8n/askrigor-control-plane.workflow.json"];
const MARKED = sourceFiles("apps/research-mcp/src");

describe("docs/switches.json, the registry of every switch", () => {
  it("cites the table-facts mode decisions for acquisition and continuation", () => {
    const file = "apps/research-mcp/src/register-tools.ts";
    const { program } = parseSync(file, readFileSync(join(ROOT, file), "utf8"));
    const decisions: string[] = [];
    new Visitor({
      BinaryExpression(node) {
        if (node.left.type !== "CallExpression" || nameOf(node.left.callee) !== "tableFactsModeFromEnv" ||
          node.right.type !== "Literal" || node.right.value !== "off") return;
        const fn = program.body.find((item) => item.start <= node.start && node.end <= item.end);
        if (fn?.type === "FunctionDeclaration" && fn.id) decisions.push(fn.id.name);
      },
    }).visit(program);
    expect(decisions.sort()).toEqual(["tableFactsFor", "tableFactsSwitchOn"]);
    const code = REGISTRY.switches.find(({ id }) => id === "table-facts")?.code;
    expect(code).toEqual(expect.arrayContaining(decisions.map((name) => `${file}#${name}`)));
  });

  it("(a) has every setting name the code outside the tests reads, in one of its two lists", () => {
    const problems = unlistedNames(SOURCES, REGISTRY);
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("(b) is named by a marker on the line before every dev-account and switch check", () => {
    const problems = markerProblems(MARKED, REGISTRY);
    expect(problems, problems.join("\n")).toEqual([]);
    expect(checkCalls(MARKED).length).toBeGreaterThan(0);
  });

  it("(c) records a date or a pending owner date for every finished dev-only feature", () => {
    const problems = undatedFinished(REGISTRY);
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("(d) names only settings the code still reads, and only checks a marker still names", () => {
    const problems = staleEntries(SOURCES, MARKED, REGISTRY);
    expect(problems, problems.join("\n")).toEqual([]);
  });

  it("holds each entry once, with the fields and values the registry describes, and contains no development account keys", () => {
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
      expect(entry.next_step_due === null || validDue(entry.next_step_due), entry.id).toBe(true);
      expect(entry.setting === null ? entry.modes === null : (entry.modes ?? []).length > 0, entry.id).toBe(true);
    }
    // The registry names settings only, never a value of one (no "NAME=value" for the dev accounts' list).
    expect(JSON.stringify(REGISTRY)).not.toMatch(/ASKRIGOR_DEV_ACCOUNT_KEYS\s*=/u);
  });

  it("resolves references in prose as well as code and production release fields", () => {
    expect(JSON.stringify(REGISTRY)).not.toMatch(/[\w./-]+\.\w+:\d+/u);
    expect(switchCitationProblems(REGISTRY)).toEqual([]);
  });

  it("rejects a partial symbol, a missing file, stale prose and a non-production since record", () => {
    const entry = {
      id: "example",
      code: ["tests/fixtures/switch-registry/setting-reads.ts#YOUTUBE_API",
        "tests/fixtures/switch-registry/missing.ts#ABSENT"],
      since: "docs/design-decisions/research.md#research-planner",
      note: "First (docs/design-decisions/research.md#research-planner), then (docs/design-decisions/research.md#absent).",
      paid: "See docs/design-decisions/research.md:12-14.",
      next_step: "See docs/design-decisions/research.md#research-plan.",
      owner_answer: "See docs/design-decisions/research.md#.",
      gates: "See docs/design-decisions/research.md#research-and-sources or docs/design-decisions/research.md.",
    };
    const problems = switchCitationProblems({ switches: [entry], configuration: [] });
    expect(problems.map((problem) => problem.split(":")[0])).toEqual([
      "example.code", "example.code", "example.since", "example.note", "example.paid", "example.next_step",
      "example.owner_answer", "example.gates", "example.gates",
    ]);
  });

  it("counts duplicate IDs and heading collisions, ignoring code examples", () => {
    expect(markdownAnchors([
      "## Deployed settings", "", '<a id="deployed-settings"></a>', "", '<a id="deployed-settings"></a>', "",
      '`<a id="example"></a>`', "", "~~~md", "## Deployed settings", '<a id="fenced"></a>', "~~~",
    ].join("\n"))).toEqual(["deployed-settings", "deployed-settings", "deployed-settings"]);
  });

  it("indexes every area and assigns a unique subject ID to every decision, even if no switch cites it", () => {
    const index = readFileSync(join(ROOT, "docs/design-decisions.md"), "utf8");
    const areas = [...index.matchAll(/\]\(design-decisions\/([\w-]+\.md)\)/gu)].map((match) => match[1]!);
    const directory = join(ROOT, "docs/design-decisions");
    expect(areas.length).toBeGreaterThan(0);
    expect([...areas].sort()).toEqual(readdirSync(directory).filter((name) => name.endsWith(".md")).sort());
    const names = new Set<string>();
    for (const area of areas) {
      const source = readFileSync(join(directory, area), "utf8");
      const ids = [...source.matchAll(/^<a id="([a-z][a-z0-9-]*)"><\/a>\n\n(?=\*\*)/gmu)].map((match) => match[1]!);
      expect(ids.length, area).toBeGreaterThan(0);
      expect(ids, area).toHaveLength(source.match(/^\*\*/gmu)?.length ?? 0);
      const anchors = markdownAnchors(source);
      expect(source.match(/<a (?:id|name)=/gu) ?? [], area).toHaveLength(ids.length);
      for (const id of ids) {
        expect(anchors.filter((name) => name === id), area).toHaveLength(1);
        expect(names.has(id), `duplicate decision ID ${id} in ${area}`).toBe(false);
        names.add(id);
      }
    }
  });

  it("catches a raw first-look dev-account predicate without a marker", () => {
    expect(markerProblems([`${FIXTURES}/raw-dev-gate.ts`], REGISTRY)).toHaveLength(1);
  });

  it("a diagnostic string cannot keep a deleted setting in the registry", () => {
    const planner = REGISTRY.switches.find(({ id }) => id === "research-planner")!;
    expect(staleEntries([`${FIXTURES}/setting-reads.ts`], [], { configuration: [], switches: [planner] }))
      .toEqual([expect.stringContaining("ASKRIGOR_RESEARCH_PLANNER is not read")]);
  });

  it("finds non-prefixed environment reads and keys passed to configuration helpers", () => {
    const fixture = `${FIXTURES}/setting-reads.ts`;
    expect([...namesRead([fixture]).keys()]).toEqual(["YOUTUBE_API_KEY", "FIXTURE_SECRET"]);
    expect(unlistedNames([fixture], { configuration: [], switches: [] })).toHaveLength(2);
  });

  it("requires a real calendar date or an explicit pending owner date", () => {
    const planner = REGISTRY.switches.find(({ id }) => id === "research-planner")!;
    const problems = (due: string) => undatedFinished({ configuration: [], switches: [{ ...planner, next_step_due: due }] });
    expect(problems("2026-13-99")).toHaveLength(1);
    expect(problems("2026-02-29")).toHaveLength(1);
    expect(problems("2028-02-29")).toEqual([]);
    expect(problems("awaiting owner date")).toEqual([]);
  });

  it("rejects an unmarked isDevAccount call with whitespace before the parentheses", () => {
    const fixture = `${FIXTURES}/unmarked-dev-account-call.ts`;
    const problems = markerProblems([fixture], REGISTRY);
    expect(problems).toEqual([`${fixture}:5: this check has no "// switch: <id>" marker on the line before it. ` +
      MOVE_THE_MARKER]);
    expect(MOVE_THE_MARKER).toContain("must move its \"// switch: <id>\" marker with it");
    // A marker that names an id the registry lacks fails too: here the real code's, once its entry is taken out.
    const without = { ...REGISTRY, switches: REGISTRY.switches.filter(({ id }) => id !== "research-test-window") };
    expect(markerProblems(MARKED, without)).toEqual([expect.stringMatching(
      /^apps\/research-mcp\/src\/research-contributor-access-tool\.ts:\d+: its marker names "research-test-window", which docs\/switches\.json does not have\. A refactor must move/u)]);
  });

  it("fails on a source file that reads an ASKRIGOR_ name in neither list", () => {
    const fixture = `${FIXTURES}/unknown-setting.ts`;
    expect(unlistedNames([fixture], REGISTRY)).toEqual([`${fixture}:3: ASKRIGOR_NOT_IN_THE_REGISTRY is in neither ` +
      "list of docs/switches.json. Add it to switches if it changes what AskRigor does or for whom, otherwise to " +
      "configuration."]);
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
