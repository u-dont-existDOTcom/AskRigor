import { lstatSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { z } from "zod";
import type { ProtocolManifest } from "../packages/protocol/src/index.js";
import { validateWhatsNew } from "./validate-public-site.mts";

// npx tsx scripts/release-record.mts --inputs .artifacts/release.json
// npx tsx scripts/release-record.mts --check docs/audits/<date>-<slug>-production-release.md
// Public receipts from a successful deploy only. Times are HH:MM UTC.
// Omit optional receipts when the corresponding checks have not been verified.
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u);
const commit = z.string().regex(/^[a-f0-9]{40}$/u);
const image = z.string().regex(/^sha256:[a-f0-9]{64}$/u);
const listHash = z.string().regex(/^[a-f0-9]{16}$/u);
const count = z.int().positive();
const releaseInputs = z.strictObject({
  date: z.iso.date(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
  title: z.string().min(1).max(200).regex(/^[^\p{Cc}\p{Zl}\p{Zp}<>`]+$/u),
  releaseTime: clock,
  deployedCommit: commit,
  previousCommit: commit,
  imageId: image,
  previousImageId: image,
  siteReleaseTime: clock,
  lastCheckTime: clock.optional(),
  // The laptop git-archive build and staging receipt in the December 13 record.
  archive: z.strictObject({
    bytes: count, sha256: z.string().regex(/^[a-f0-9]{64}$/u), checksumLines: count,
  }).optional(),
  beforeEnvironmentChecked: z.boolean().optional(),
  protocolsVerifiedInImageAndLive: z.boolean().optional(),
  inImageProbeOkLines: count.optional(),
  catalog: z.array(z.strictObject({
    path: z.enum(["/mcp", "/mcp/claude", "/mcp/gemini"]),
    toolCount: count, listHash, previousHash: listHash,
  })).length(3).refine((rows) => new Set(rows.map(({ path }) => path)).size === rows.length),
  settings: z.record(z.string(), z.string()),
});
type Inputs = z.infer<typeof releaseInputs>;

// Resolve first, then reject links in every path component, including the output directory.
// A second name for a private file must not turn it into a public JSON receipt.
function repoFile(path: string, directory = false): string {
  const parts = relative(ROOT, resolve(path)).split(sep);
  if (parts[0] === ".." || !parts[0]) throw new Error("Expected a path inside the repository.");
  let current = ROOT;
  for (const [i, part] of parts.entries()) {
    current = join(current, part);
    const stat = lstatSync(current);
    if (i < parts.length - 1 || directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) {
      throw new Error("Expected a repository path without links.");
    }
  }
  return current;
}

function parseReleaseInputs(path: string): Inputs {
  if (!path.endsWith(".json")) throw new Error("Expected a repository JSON file.");
  const source = readFileSync(repoFile(path), "utf8");
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch {
    throw new Error("Invalid release JSON.");
  }
  // Object parsers can silently drop this key. Refuse it just like any other unknown name.
  if (raw && typeof raw === "object" && "settings" in raw && raw.settings &&
    typeof raw.settings === "object" && Object.hasOwn(raw.settings, "__proto__")) {
    throw new Error("Unknown deployed setting: __proto__");
  }
  const result = releaseInputs.safeParse(raw);
  if (!result.success) {
    // Parser errors can quote the original value. Report only the schema field.
    throw new Error(`Invalid release input in ${result.error.issues[0]?.path[0] ?? "receipt"}.`);
  }
  return result.data;
}

// configuration[] includes credentials, private subjects, URLs and file names.
// Membership alone is never permission to publish an arbitrary value.
export function releaseSettingLines(input: Pick<Inputs, "settings" | "deployedCommit">): string {
  const registry = JSON.parse(readFileSync(repoFile(join(ROOT, "docs/switches.json")), "utf8")) as {
    switches: { setting: string | null; modes: string[] | null }[];
    configuration: { setting: string }[];
  };
  const allowed = new Set(registry.configuration.map(({ setting }) => setting));
  allowed.add("ASKRIGOR_BUILD_COMMIT");
  return Object.entries(input.settings).map(([name, value]) => {
    const entry = registry.switches.find(({ setting }) => setting === name);
    if (!entry && !allowed.has(name)) throw new Error(`Unknown deployed setting: ${JSON.stringify(name)}`);
    // Only this switch's exact modes qualify. Never fall back to a configuration rule for a switch.
    const safe = entry ? Array.isArray(entry.modes) && entry.modes.includes(value) :
      (name === "ASKRIGOR_BUILD_COMMIT" && value === input.deployedCommit) ||
      (name === "NODE_ENV" && ["production", "development", "test"].includes(value)) ||
      (name === "PORT" && /^[1-9]\d{0,4}$/u.test(value) && Number(value) <= 65535) ||
      (name.endsWith("_SSLMODE") && ["require", "disable"].includes(value)) ||
      (name.endsWith("_EFFORT") && ["minimal", "low", "medium", "high", "xhigh", "max"].includes(value)) ||
      (/_(?:TIMEOUT_SECONDS|ACCOUNT_DAILY_CALLS)$/u.test(name) && /^\d{1,6}$/u.test(value)) ||
      (/_(?:DAILY_CAP|MONTHLY_BUDGET)_USD$/u.test(name) && /^\d{1,6}(?:\.\d{1,6})?$/u.test(value));
    if (!safe) throw new Error(`No public value allowed for this assignment: ${name}`);
    return `- \`${name}=${value}\``;
  }).join("\n");
}

export function releaseServerLines(input: Inputs): string {
  const { deployedCommit, imageId, previousCommit, previousImageId, archive } = input;
  const build = archive ? " Built on the laptop from an exact `git archive` of the merge. " +
    `Archive \`image.tar.gz\`: ${archive.bytes.toLocaleString("en-US")} bytes, SHA-256 \`${archive.sha256}\`. ` +
    `Staged with ${archive.checksumLines} checksum lines passing.` : "";
  const before = input.beforeEnvironmentChecked ? " The read-only check before staging confirmed that `compose.yaml` " +
    "loads `runtime.env` for `research-mcp` and that every name in it reaches the container." : "";
  return `- **Image.** \`askrigor-research:${deployedCommit}\`, ID \`${imageId}\`.${build}\n` +
    `- **Before.** The server ran \`${previousCommit.slice(0, 8)}\` (image \`${previousImageId}\`).${before}`;
}

// A changed record names both the old and the new pair. Only the final pair is current.
// On December 3 the final revision of each protocol is the last matching table row.
export function previousProtocolBytes(record: string): string {
  const section = record.split(/^## Protocol bytes\s*$/mu)[1]?.split(/^## /mu)[0] ?? "";
  const pair = ["HRP", "Universal"].map((name) => {
    const prose = new RegExp(name + " ([\\d.]+) \\(([\\d-]+), `([a-f0-9]{64})`\\)", "gu");
    const table = new RegExp("^\\| " + name + "[^|]*\\| ([\\d.]+) \\| ([\\d-]+) \\| `([a-f0-9]{64})` \\|", "gmu");
    const match = [...section.matchAll(prose)].at(-1) ?? [...section.matchAll(table)].at(-1);
    if (!match) throw new Error(`Cannot establish ${name} from the preceding release's Protocol bytes.`);
    return `${name} ${match[1]} (${match[2]}, \`${match[3]}\`)`;
  });
  return pair.join(" and ");
}

function earlierRelease(input: Inputs): string | undefined {
  const audits = repoFile(join(ROOT, "docs/audits"), true);
  const releases = readdirSync(audits).filter((name) =>
    /^\d{4}-\d{2}-\d{2}-.+-production-release\.md$/u.test(name) && name.slice(0, 10) <= input.date);
  let newest = "";
  let previous: string | undefined;
  for (const name of releases.sort().reverse()) {
    const date = name.slice(0, 10);
    if (date < newest.slice(0, 10)) break;
    const text = readFileSync(repoFile(join(audits, name)), "utf8");
    const time = /^Status: .*? at (\d\d:\d\d) UTC/mu.exec(text)?.[1];
    if (date === input.date && (!time || time >= input.releaseTime)) continue;
    const key = `${date} ${time ?? ""}`;
    if (key > newest) {
      newest = key;
      previous = text;
    }
  }
  return previous;
}

export function protocolBytesLine(manifests: readonly [ProtocolManifest, ProtocolManifest], previous: string | undefined, verified: boolean): string {
  const current = manifests.map(({ version, revisionDate, sha256 }, index) =>
    `${index === 0 ? "HRP" : "Universal"} ${version} (${revisionDate}, \`${sha256}\`)`).join(" and ");
  const old = previous === undefined ? undefined : previousProtocolBytes(previous);
  const change = !old ? "Initial" : old === current ? "Unchanged" : `Changed from ${old}`;
  return `${change}: ${current}${verified ? ", checked in the image and served live" : ""}.`;
}

async function readReleaseManifests() {
  for (const file of ["HRP_Full.xml", "Universal_Instructions.xml"]) repoFile(join(ROOT, "protocols", file));
  const { getProtocolManifest } = await import("../packages/protocol/src/index.ts");
  return Promise.all([getProtocolManifest("hrp"), getProtocolManifest("universal")]);
}

function releaseDateLabel(date: string): string {
  return new Date(date).toLocaleDateString("en-GB", {
    timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
  });
}

function releaseDraft(input: Inputs, protocols: string, settings: string): string {
  const day = releaseDateLabel(input.date);
  const last = input.lastCheckTime ? `; the last check passed at ${input.lastCheckTime} UTC` : "";
  const receipts = input.catalog.map(({ path, toolCount, listHash, previousHash }) =>
    `\`${path}\` ${toolCount} tools, \`${listHash}\` (was \`${previousHash}\`)`);
  const probe = input.inImageProbeOkLines
    ? `\`IN_IMAGE_PROBE_OK\`, ${input.inImageProbeOkLines} \`ok\` lines.`
    : "No receipt supplied.";
  const author = (heading: string, prompt: string) => `## ${heading}\n\nTODO(release-author): ${prompt}`;
  return [
    `# Production release, ${day} (${input.title})`,
    `Status: **released** ${input.date} at ${input.releaseTime} UTC (\`RELEASE_OK ${input.deployedCommit}\`); ` +
      `the public site at ${input.siteReleaseTime} UTC${last}.`,
    author("The owner's decisions", "Record the release authority and decisions."),
    author("What the release carries", "List the reviewed changes since the previous release."),
    "## Protocol bytes",
    protocols,
    "## Server",
    releaseServerLines(input),
    author("Quiet window", "Describe the preflight and any waiting."),
    author("Rollback", "Give the verified rollback path and its limits."),
    author("Migrations", "Record migration results and checksums, or explain why none ran."),
    author("Boundaries", "Describe access checks, grants and data boundaries."),
    "## Deployed settings",
    settings,
    "## Acceptance",
    `- **In-image probe.** ${probe}\n- **Catalog.** \`PUBLIC_CATALOG_RECEIPT_OK\`: ${receipts.join("; ")}.`,
    author("Other acceptance", "Record site, connector, refresh and plugin checks and any gaps."),
    author("Follow-ups", "Name remaining work and who will do it."),
  ].join("\n\n") + "\n";
}

async function writeReleaseRecord(path: string): Promise<string> {
  const input = parseReleaseInputs(path);
  const record = `docs/audits/${input.date}-${input.slug}-production-release.md`;
  const settings = releaseSettingLines(input);
  const previous = earlierRelease(input);
  const protocols = protocolBytesLine(await readReleaseManifests(), previous, input.protocolsVerifiedInImageAndLive === true);
  const text = releaseDraft(input, protocols, settings);
  const { renderSwitchReport } = await import("./switches-report.mts");
  const report = renderSwitchReport(record, text, {
    readSource: (file) => readFileSync(repoFile(join(ROOT, file)), "utf8"),
  });
  const intro = `The output of \`npx tsx scripts/switches-report.mts ${record}\` after this release:`;
  writeFileSync(join(ROOT, record), `${text}\n## Switch report\n\n${intro}\n\n${report}`, { flag: "wx" });
  return record;
}

/** Drafts can retain the existing date. The release-record check cannot pass a stale notice. */
function privacyReleaseProblems(): string[] {
  const files = readdirSync(repoFile(join(ROOT, "docs/audits"), true));
  const newest = files.filter(name => /^\d{4}-\d{2}-\d{2}-.+-production-release\.md$/u.test(name))
    .map(name => name.slice(0, 10)).filter(date => z.iso.date().safeParse(date).success).sort().at(-1);
  if (newest === undefined) return [];
  const privacy = readFileSync(repoFile(join(ROOT, "site/privacy/index.html")), "utf8");
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const matches = [...privacy.matchAll(/<p class="meta">Effective ([A-Za-z]+) (\d{1,2}), (\d{4})<\/p>/gu)];
  if (matches.length !== 1) return ["Expected exactly one valid Privacy Notice effective date."];
  const [, month, day, year] = matches[0]!;
  const number = months.indexOf(month!) + 1;
  const effective = [year, String(number).padStart(2, "0"), day!.padStart(2, "0")].join("-");
  if (!z.iso.date().safeParse(effective).success) return ["Expected a valid Privacy Notice effective date."];
  return effective < newest
    ? ["Privacy Notice effective date is older than the newest release record (" + newest + "). Set the notice to the actual release day."]
    : [];
}

function checkReleaseRecord(path: string): void {
  const name = relative(join(ROOT, "docs/audits"), resolve(path));
  const date = name.slice(0, 10);
  if (name.includes(sep) || !/^\d{4}-\d{2}-\d{2}-.+-production-release\.md$/u.test(name) ||
    !z.iso.date().safeParse(date).success) {
    throw new Error("Expected docs/audits/<date>-<slug>-production-release.md.");
  }
  const text = readFileSync(repoFile(path), "utf8");
  const roadmap = readFileSync(repoFile(join(ROOT, "site/roadmap/index.html")), "utf8");
  const problems = validateWhatsNew(roadmap, [name]);
  if (problems.length) {
    const summary = `<summary>${releaseDateLabel(date)}</summary>`;
    if (!problems.some((message) => message.includes(summary))) problems.push(summary);
    problems.push(`For a quiet release, include ${date} in the comment for releases people wouldn't notice.`);
  }
  problems.push(...privacyReleaseProblems());
  if (text.includes("TODO(release-author)")) problems.unshift(`${name} still contains TODO(release-author).`);
  if (problems.length) throw new Error(problems.join("\n"));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , mode, path, ...extra] = process.argv;
    if (!path || extra.length || (mode !== "--inputs" && mode !== "--check")) {
      throw new Error("Usage: release-record.mts --inputs <path> | --check <record>");
    }
    if (mode === "--check") checkReleaseRecord(path);
    else console.log(await writeReleaseRecord(path));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Release record failed.");
    process.exitCode = 1;
  }
}
