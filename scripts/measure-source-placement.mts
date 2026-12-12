/*
 * Owner answer 493, the open fourth choice (W55 point 7): how often would a placement hold stop an answer? This reads a
 * folder of saved answer drafts and reports, for each, the sources it uses as evidence (key sources, links AskRigor has
 * no record of, ChatGPT source markers) and how many carry their reading beside them under each of two exact rules
 * (apps/research-mcp/src/source-placement.ts). It holds nothing back and the final check never runs it.
 *
 * Usage: npx tsx scripts/measure-source-placement.mts <folder> [--json <file>]
 *
 * Each *.json file in the folder (searched recursively) is one draft, or an array of drafts:
 *   { "id": "...", "answer_draft": "...", "key_sources": [{ "id", "answer_marker", "read_depth" }],
 *     "source_reading": [{ "source", "reading", "quote" }], "unrecorded": ["https://...", "turn0search1"] }
 * Only answer_draft is required. source_reading may also sit in later_inputs. Without "unrecorded", every link no key
 * source's id appears in counts as a link AskRigor has no record of (AskRigor's and the Atlas's addresses left out).
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

import {
  draftPlacement, PLACEMENT_SOURCE_TYPES, PLACEMENT_RULES, summarizePlacements, type DraftPlacement, type PlacementDraft
} from "../apps/research-mcp/src/source-placement.js";

const args = process.argv.slice(2);
const jsonAt = args.indexOf("--json");
const jsonOut = jsonAt >= 0 ? args[jsonAt + 1] : undefined;
const folder = args.find((arg, index) => !arg.startsWith("--") && (jsonAt < 0 || index !== jsonAt + 1));
if (folder === undefined || (jsonAt >= 0 && jsonOut === undefined)) {
  console.error("Usage: npx tsx scripts/measure-source-placement.mts <folder> [--json <file>]");
  process.exit(2);
}

const files = (dir: string): string[] => readdirSync(dir).sort().flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? files(path) : name.endsWith(".json") ? [path] : [];
});

const drafts: DraftPlacement[] = [];
for (const file of files(folder)) {
  const parsed = JSON.parse(readFileSync(file, "utf8")) as PlacementDraft | PlacementDraft[];
  const list = Array.isArray(parsed) ? parsed : [parsed];
  list.forEach((draft, index) => {
    if (typeof draft?.answer_draft !== "string") return;
    const name = relative(folder, file) + (list.length > 1 ? `#${index + 1}` : "");
    drafts.push(draftPlacement({ ...draft, id: draft.id ?? name }, drafts.length,
      process.env.ASKRIGOR_ATLAS_PUBLIC_ORIGIN));
  });
}

const summary = summarizePlacements(drafts);
const lines = [
  `Drafts read: ${summary.drafts}; drafts that use a source as evidence: ${summary.drafts_with_sources}.`,
  ...PLACEMENT_RULES.map((rule) => `Rule ${rule}: would hold ${summary.held[rule]} draft(s) with a source whose ` +
    `reading isn't beside it; ${summary.held_for_placement[rule]} with a reading in the draft but not beside it.`),
  ...PLACEMENT_SOURCE_TYPES.map((kind) => {
    const counts = summary.kinds[kind];
    return `${kind}: ${counts.used} used; ` + PLACEMENT_RULES.map((rule) => `${rule} beside ${counts[rule].beside}, ` +
      `elsewhere ${counts[rule].elsewhere}, missing ${counts[rule].missing}`).join("; ");
  }),
  "Drafts a rule would hold:",
  ...drafts.filter(({ held }) => PLACEMENT_RULES.some((rule) => held[rule])).map(({ id, sources, held }) =>
    `- ${id} (${PLACEMENT_RULES.filter((rule) => held[rule]).join(", ")}): ` + sources
      .filter((source) => PLACEMENT_RULES.some((rule) => source[rule] !== "beside"))
      .map(({ kind, source, same_line: same, first_line: first }) =>
        `${kind} ${source} [same_line ${same}, first_line ${first}]`)
      .join("; "))
];
console.log(lines.join("\n"));
if (jsonOut !== undefined) writeFileSync(jsonOut, `${JSON.stringify({ summary, drafts }, null, 2)}\n`);
