import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import MarkdownIt from "markdown-it";

import { markdownAnchors, switchCitationProblems } from "./switch-citations.mts";

// The list each production release record pastes (AGENTS.md, Workflow): from docs/switches.json, every switch still only
// for the owner's development accounts, and every switch for everyone that the newest release record names as off.
// The owner, 29 Nov 2026: "make sure every time you switch something on only for me, you are testing it and not
// forgetting about it so it doesn't stay only for me".
//
// Usage: npx tsx scripts/switches-report.mts [docs/audits/<date>-…-production-release.md]
// Without an argument it reads the newest release record in docs/audits.

interface SwitchEntry {
  id: string;
  code: string[];
  setting: string | null;
  modes: string[] | null;
  who: "dev" | "dev_default" | "everyone_by_setting" | "owner_tool";
  gates: string;
  since: string | null;
  finished: "yes" | "no" | "untested";
  paid: string;
  next_step: string | null;
  next_step_due: string | null;
}

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const AUDITS = join(ROOT, "docs/audits");
const RECORD_NAME = /^(\d{4}-\d{2}-\d{2})-.+-production-release\.md$/u;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The release time a record's opening lines state (the latest HH:MM UTC there), for records of the same day. */
function releasedAt(text: string): string {
  const times = [...text.split("\n").slice(0, 12).join("\n").matchAll(/\b(\d{2}:\d{2}) UTC\b/gu)].map(([, time]) => time!);
  return times.sort().at(-1) ?? "";
}

/** The newest production release record: the latest date in its name, then the latest release time it states. */
function newestRecord(): string {
  const records = readdirSync(AUDITS).filter((name) => RECORD_NAME.test(name)).map((name) => {
    const text = readFileSync(join(AUDITS, name), "utf8");
    return { name, key: `${RECORD_NAME.exec(name)![1]} ${releasedAt(text)} ${name}` };
  });
  if (records.length === 0) throw new Error("No production release record in docs/audits.");
  return join("docs/audits", records.sort((a, b) => a.key.localeCompare(b.key)).at(-1)!.name);
}

/** Read only standalone assignments in the record's "## Deployed settings" section.
 * A missing or contradictory assignment leaves that setting unknown. */
function deployedSettings(text: string, settings: ReadonlySet<string>) {
  const deployed = new Map<string, string | null>();
  const lines = text.split(/\r?\n/u);
  const tokens = new MarkdownIt("commonmark").parse(text, {});
  for (const [index, token] of tokens.entries()) {
    if (token.type !== "heading_open" || token.tag !== "h2" || token.level !== 0 ||
      tokens[index + 1]?.content !== "Deployed settings" || !token.map) continue;
    // Only the consecutive, standalone assignments beneath this heading are evidence.
    for (let line = token.map[1]; line < lines.length; line++) {
      const row = lines[line]!;
      if (!row.trim()) continue;
      // A value may be an ISO date and time (ASKRIGOR_ATLAS_PERSON_MARK's mode), with its colons and offset sign.
      const match = /^- `([A-Z][A-Z0-9_]*)=([a-zA-Z0-9_.:+-]+)`\s*$/u.exec(row);
      if (!match) break;
      const name = match[1]!;
      const value = match[2]!;
      if (!settings.has(name)) continue;
      const prior = deployed.get(name);
      if (prior === undefined) deployed.set(name, value);
      else if (prior !== value) deployed.set(name, null);
    }
  }
  if (deployed.size && markdownAnchors(text).filter((id) => id === "deployed-settings").length !== 1) {
    throw new Error("Ambiguous #deployed-settings anchor in the release record.");
  }
  return deployed;
}

/**
 * Whether a deployed value switches the entry off: off itself, or, by the registry's rule ("any other value is off"),
 * any value outside its modes. Where a mode describes its values instead of naming one (the person mark's ISO date and
 * time), only off is known to be off.
 */
function isOff(entry: SwitchEntry, value: string): boolean {
  if (value === "off") return true;
  const modes = entry.modes ?? [];
  return modes.length > 0 && modes.every((mode) => /^[a-zA-Z0-9_.:+-]+$/u.test(mode)) && !modes.includes(value);
}

const date = (day: string) => {
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  return `${dayOfMonth} ${MONTHS[month! - 1]} ${year}`;
};
const finished = { yes: "yes", no: "no", untested: "not tested yet" } as const;
const sentence = (text: string) => /[.!?]$/u.test(text) ? text : `${text}.`;

/** Render before a new record is created, or from the CLI's existing file. Includes the final newline. */
export function renderSwitchReport(
  record: string,
  recordText: string,
  { newest = false, readSource = (file: string) => readFileSync(join(ROOT, file), "utf8") } = {},
): string {
  const registry = JSON.parse(readSource("docs/switches.json")) as {
    switches: SwitchEntry[];
    configuration: { setting: string; code: string[] }[];
  };
  const problems = switchCitationProblems(registry, readSource);
  if (problems.length) throw new Error(problems.join("\n"));
  const which = newest ? "The newest release record" : "The release record";
  const devOnly = registry.switches.filter(({ who }) => who === "dev" || who === "dev_default");
  const everyone = registry.switches.filter(({ who, setting }) => who === "everyone_by_setting" && setting !== null);
  const deployed = deployedSettings(recordText, new Set(everyone.map(({ setting }) => setting!)));

  const lines: string[] = [
    "## Still only for the owner's development accounts",
    "",
    `${devOnly.length} switches in docs/switches.json are only for the owner's development accounts, or start on only ` +
      "for them. Each runs only while what switches it on holds.",
    "",
  ];
  for (const entry of devOnly) {
    const setting = entry.setting === null ? "written into the code" : `\`${entry.setting}\``;
    const start = entry.who === "dev_default" ? "; development accounts start on, other accounts can turn it on" : "";
    lines.push(`- **${entry.id}** (${setting}${start}): ${sentence(entry.gates)}`);
    lines.push(`  Since: ${entry.since ?? "no release record on main switched it on"}. Finished: ${finished[entry.finished]}. ` +
      `Paid: ${sentence(entry.paid)}`);
    const due = entry.next_step_due === "awaiting owner date" ? ", awaiting owner date"
      : entry.next_step_due === null ? "" : `, by ${date(entry.next_step_due)}`;
    lines.push(`  Next step${due}: ` +
      `${entry.next_step === null ? "none recorded." : sentence(entry.next_step)}`);
  }
  lines.push("", "## Off for everyone", "");
  lines.push(`${which}: ${record}${deployed.size ? "#deployed-settings" : ""}.`);
  const unknown = everyone.filter(({ setting }) => !deployed.get(setting!)).length;
  let off = 0;
  for (const entry of everyone) {
    const evidence = deployed.get(entry.setting!);
    if (evidence && isOff(entry, evidence)) {
      off++;
      const value = evidence === "off" ? "" : `=${evidence}`;
      lines.push(`- **${entry.id}** (\`${entry.setting}${value}\`): ${sentence(entry.gates)}`);
    }
  }
  if (off === 0) lines.push("No setting is verified off.");
  if (unknown) lines.push(`Deployment state is unknown for ${unknown} of ${everyone.length} settings. ` +
    'Record verified assignments as "- `NAME=value`" under "## Deployed settings".');
  return lines.join("\n") + "\n";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const path = process.argv[2];
  const record = path === undefined ? newestRecord() : relative(ROOT, resolve(path));
  const recordText = readFileSync(join(ROOT, record), "utf8");
  process.stdout.write(renderSwitchReport(record, recordText, { newest: path === undefined }));
}
