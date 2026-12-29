// Synthetic-only, repeatable W174 comparison. No private-map discovery or file read.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gitLogLines } from "./check-private-map-leaks.mts";
import { buildIndex, DEFAULT_SCAN_OPTIONS, MAPS_JSON_SCHEMA, scanDiff } from "./lib/private-map-leaks.mts";
import { yearLineKey } from "./lib/private-map-year-lines.mts";

export const YEAR_VIDEO_ONE = "F24YearAbc_";
export const YEAR_VIDEO_TWO = "F24YearDef_";
export const YEAR_INDEX = buildIndex([
  { source: "invented", ordinal: 1, total: "1987", sample: "613", outcome: ["97", "83", "7", "4", "3"], videoIds: [YEAR_VIDEO_ONE] },
  { source: "invented", ordinal: 2, total: "2051", sample: "527", outcome: ["89", "61", "16", "9", "2"], videoIds: [YEAR_VIDEO_TWO] },
]);

export const YEAR_MAPS_JSON = JSON.stringify({
  schema: MAPS_JSON_SCHEMA,
  maps: YEAR_INDEX.maps.map((map) => ({
    video_id: map.videoIds[0], corpus: Number(map.total), sampled: Number(map.sample),
    tried: Number(map.outcome[0]), outcomes: {
      better: Number(map.outcome[1]), no_change: Number(map.outcome[2]),
      worse: Number(map.outcome[3]), mixed: Number(map.outcome[4]),
    },
  })),
});

export function yearDiff(files: Record<string, string[]>, message = "Synthetic change"): string[] {
  const lines = ["\x01" + "d".repeat(40), ...message.split("\n"), "\x02"];
  for (const [path, added] of Object.entries(files)) {
    lines.push("diff --git a/" + path + " b/" + path, "--- /dev/null", "+++ b/" + path,
      "@@ -0,0 +1," + added.length + " @@", ...added.map((line) => "+" + line));
  }
  return lines;
}

type Case = { label: string; leak: boolean; files: Record<string, string[]>; message?: string; knownId?: boolean };
const reader = (line: string, ...more: string[]) => ({ "docs/example.md": [line, ...more] });

// leak = desired outcome from the stipulated scenario. For ordinary cases only, the synthetic reader
// approves the exact eligible candidate lines (the independent byte/path tests are in the test suite).
// Every row runs alone so that a separate, unrelated hit cannot make a leak case look protected.
export const YEAR_CASES: Case[] = [
  { label: "ordinary citation after author", leak: false, files: reader("Smith (1987) found a difference.") },
  { label: "ordinary citation inside parentheses", leak: false, files: reader("The trial (Smith, 1987) found a difference.") },
  { label: "ordinary fullwidth citation", leak: false, files: reader("山田（１９８７）による研究。") },
  { label: "ordinary Arabic digits citation", leak: false, files: reader("الباحث (١٩٨٧) درس ذلك.") },
  { label: "ordinary complete ISO date", leak: false, files: reader("Published 1987-12-29.") },
  { label: "ordinary DOI path", leak: false, files: reader("DOI: 10.4242/1987/article") },
  { label: "ordinary DOI dotted part", leak: false, files: reader("DOI: 10.4242/1987.123") },
  { label: "ordinary copyright", leak: false, files: reader("Copyright © 1987 Example Press") },
  { label: "ordinary title", leak: false, files: reader("# Review of the year 1987") },
  { label: "ordinary study table", leak: false, files: reader("| Smith | 1987 | trial |") },
  { label: "ordinary URL", leak: false, files: reader("https://example.invalid/1987/archive") },
  { label: "ordinary version", leak: false, files: reader("Version v1987.1.2") },
  { label: "ordinary HTML attribute", leak: false, files: { "docs/example.html": ['<time data-year="1987">Year</time>'] } },
  { label: "ordinary HTML reader text", leak: false, files: { "docs/example.html": ["Smith (1987) found a difference."] } },
  { label: "ordinary commit message", leak: false, files: {}, message: "Add Smith (1987) citation" },
  { label: "ordinary filename", leak: false, files: { "docs/study-1987.md": ["A study"] } },
  { label: "ordinary code constant", leak: false, files: { "src/year.ts": ["const year = 1987;"] } },
  { label: "ordinary citation with coincident count", leak: false, files: reader("Smith (1987) found a difference.", "Its sample was 613.") },
  { label: "ordinary different-map count", leak: false, files: reader("Smith (1987) found a difference.", "Another trial enrolled 527.") },
  { label: "ordinary standalone year in prose", leak: false, files: reader("In 1987 the trial began.") },
  { label: "ordinary journal citation", leak: false, files: reader("J Invent Med 1987;160:301–310") },
  { label: "ordinary author and note", leak: false, files: reader("Smith 1987 (note 2) used") },
  { label: "ordinary written date", leak: false, files: reader("3 July 1987.") },
  { label: "ordinary HTML content tagged", leak: false, files: { "docs/example.html": ["<li>Study published 1987; declared"] } },
  { label: "ordinary two year-shaped numbers", leak: false, files: reader("Compare 1987 and 1999.") },

  { label: "leak bare total in prose", leak: true, files: reader("1987 comments") },
  { label: "leak bare total other language", leak: true, files: reader("コメント１９８７件") },
  { label: "leak table cell", leak: true, files: reader("| Corpus | 1987 |") },
  { label: "leak JSON", leak: true, files: { "data/map.json": ['"total": 1987,'] } },
  { label: "leak constant", leak: true, files: { "src/map.ts": ["const total = 1987;"] } },
  { label: "leak filename", leak: true, files: { "docs/corpus-1987.md": ["Report"] } },
  { label: "leak commit", leak: true, files: {}, message: "Mapped 1987 comments" },
  { label: "leak grouped total", leak: true, files: reader("Of 1,987 comments") },
  { label: "leak grouped and citation on one line", leak: true, files: reader("Smith (1987); corpus 1,987.") },
  { label: "leak inline Markdown code", leak: true, files: reader("Corpus: " + String.fromCharCode(96) + "1987" + String.fromCharCode(96)) },
  { label: "leak HTML text in tags", leak: true, files: { "docs/example.html": ["<p>Comments (1987)</p>"] } },
  { label: "leak citation-shaped isolated total", leak: true, files: reader("Comments (1987)") },
  { label: "leak date-shaped isolated total", leak: true, files: reader("1987-12-29") },
  { label: "leak citation shape near sample after", leak: true, files: reader("Comments (1987)", "Read 613.") },
  { label: "leak citation shape near sample before", leak: true, files: reader("Read 613.", "Comments (1987)") },
  { label: "leak citation shape near known video", leak: true, files: reader("Comments (1987)", YEAR_VIDEO_ONE), knownId: true },
  { label: "leak second map with count", leak: true, files: reader("Comments (2051)", "Read 527.") },
  { label: "leak citation shape far from sample", leak: true, files: reader("Comments (1987)", ...Array(7).fill("Text"), "Read 613.") },
  { label: "leak citation shape in fenced code", leak: true, files: reader("~~~", "Comments (1987)", "~~~") },
  { label: "leak invalid calendar date", leak: true, files: reader("1987-02-29") },
  { label: "leak mixed year and total", leak: true, files: reader("Study from 1999; corpus 1987.") },
  { label: "leak two bare matched occurrences", leak: true, files: reader("1987 comments, 1987 results.") },
  { label: "leak two distinct matched totals", leak: true, files: reader("Smith (1987); 2051 comments") },
];

export async function compareYears() {
  const rows = [];
  const allApprovals = new Set<string>();
  for (const item of YEAR_CASES) {
    const lines = yearDiff(item.files, item.message);
    const isPublic = () => item.knownId ?? false;
    const strict = await scanDiff(lines, YEAR_INDEX, { ...DEFAULT_SCAN_OPTIONS, collectYearLines: true }, isPublic);
    const approved = new Set<string>();
    if (!item.leak) {
      for (const candidate of strict.yearLineCandidates) {
        const key = yearLineKey(candidate.path, candidate.sha256);
        approved.add(key);
        allApprovals.add(key);
      }
    }
    const reviewed = await scanDiff(lines, YEAR_INDEX, { ...DEFAULT_SCAN_OPTIONS, approvedYearLines: approved }, isPublic);
    rows.push({ label: item.label, leak: item.leak, strict: strict.findings.length > 0,
      reviewed: reviewed.findings.length > 0, passed: reviewed.yearLinesPassed });
  }
  // Check leakage again with the union of approvals: a previously approved exact line may be reused.
  for (const [i, item] of YEAR_CASES.entries()) {
    if (!item.leak) continue;
    const result = await scanDiff(yearDiff(item.files, item.message), YEAR_INDEX,
      { ...DEFAULT_SCAN_OPTIONS, approvedYearLines: allApprovals }, () => item.knownId ?? false);
    rows[i]!.reviewed = result.findings.length > 0;
    rows[i]!.passed = result.yearLinesPassed;
  }
  return { rows, allApprovals };
}

async function replay() {
  const { rows, allApprovals } = await compareYears();
  console.log("W174_ROW | desired refusal | strict | correctly reviewed | excepted");
  for (const row of rows) console.log("W174_ROW | " + row.label + " | " + Number(row.leak) + " | " + Number(row.strict) + " | " + Number(row.reviewed) + " | " + row.passed);
  for (const policy of ["strict", "reviewed"] as const) {
    const fp = rows.filter((row) => !row.leak && row[policy]).length;
    const fn = rows.filter((row) => row.leak && !row[policy]).length;
    console.log("W174_ERRORS " + policy + " FP=" + fp + " FN=" + fn);
  }
  const main = execFileSync("git", ["rev-parse", "refs/remotes/origin/main"], { encoding: "utf8" }).trim();
  for (const policy of ["strict", "reviewed"] as const) {
    const start = performance.now();
    const result = await scanDiff(gitLogLines([main], process.cwd()), YEAR_INDEX, {
      ...DEFAULT_SCAN_OPTIONS, approvedYearLines: policy === "reviewed" ? allApprovals : new Set(),
    });
    const seconds = ((performance.now() - start) / 1000).toFixed(3);
    console.log("W174_REPLAY " + policy + " main=" + main + " commits=" + result.commits
      + " findings=" + result.findings.length + " passed=" + result.yearLinesPassed + " seconds=" + seconds);
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await replay();
