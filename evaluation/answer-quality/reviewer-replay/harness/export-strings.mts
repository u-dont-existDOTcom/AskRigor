// Writes the R0 strings (the real runtime constants, read from the code at the checked-out commit) and the R1 strings
// (R0 with the proposed wording repair, applied as exact substitutions) to ../strings/, with each string's file:line.
//   npx tsx evaluation/answer-quality/reviewer-replay/harness/export-strings.mts
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  FIRST_PASS_GUIDANCE, PASSING_NOTES_HEADING, REPEAT_PASS_GUIDANCE, REPEAT_PASS_NOTES_HEADING,
} from "../../../../apps/research-mcp/src/final-check-messages.js";
import { answerReviewNote } from "../../../../apps/research-mcp/src/research-reviewer.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..", "..", "..");
const OUT = join(HERE, "..", "strings");

// REVIEW_HEAD and REVIEW_TAIL are not exported: read them back from the note the real function builds around a marker.
const MARK = "⁣MARK⁣";
const note = answerReviewNote({ reviewing: { status: "reviewed", review: { gaps: [
  { what: MARK, next_question: MARK, add: MARK, kind: "missing" }], searches: 0 } } })!;
const REVIEW_HEAD = note.slice(0, note.indexOf(` 1. "${MARK}"`));
const REVIEW_TAIL = note.slice(note.lastIndexOf(`To fix: ${MARK} `) + `To fix: ${MARK} `.length);

const R0 = {
  FIRST_PASS_GUIDANCE: { text: FIRST_PASS_GUIDANCE, at: "apps/research-mcp/src/final-check-messages.ts:82-88" },
  REPEAT_PASS_GUIDANCE: { text: REPEAT_PASS_GUIDANCE, at: "apps/research-mcp/src/final-check-messages.ts:91-95" },
  PASSING_NOTES_HEADING: { text: PASSING_NOTES_HEADING, at: "apps/research-mcp/src/final-check-messages.ts:98-100" },
  REPEAT_PASS_NOTES_HEADING: { text: REPEAT_PASS_NOTES_HEADING, at: "apps/research-mcp/src/final-check-messages.ts:101-103" },
  REVIEW_HEAD: { text: REVIEW_HEAD, at: "apps/research-mcp/src/research-reviewer.ts:274-276" },
  REVIEW_TAIL: { text: REVIEW_TAIL, at: "apps/research-mcp/src/research-reviewer.ts:277-283" },
};
// Guard: the line ranges above are where these constants are defined at this commit.
for (const [name, file] of [["FIRST_PASS_GUIDANCE", "final-check-messages.ts"], ["REPEAT_PASS_GUIDANCE", "final-check-messages.ts"],
  ["PASSING_NOTES_HEADING", "final-check-messages.ts"], ["REPEAT_PASS_NOTES_HEADING", "final-check-messages.ts"],
  ["REVIEW_HEAD", "research-reviewer.ts"], ["REVIEW_TAIL", "research-reviewer.ts"]] as const) {
  const lines = readFileSync(join(ROOT, "apps/research-mcp/src", file), "utf8").split("\n");
  const defined = lines.findIndex((line) => new RegExp(`(?:export )?const ${name} =`).test(line)) + 1;
  const declared = Number(R0[name].at.split(":")[1].split("-")[0]);
  if (defined !== declared) throw new Error(`${name} is defined at line ${defined}, not ${declared}`);
}

// R1: the smallest wording repair. Each edit is [constant, exact R0 text, R1 text]; nothing else changes.
// R1 freeze: v1 (see ../REPORT.md for whether it was changed during DEVELOPMENT on the stroke case).
export const R1_EDITS: ReadonlyArray<readonly [keyof typeof R0, string, string]> = [
  ["FIRST_PASS_GUIDANCE",
    "(something a note here says is wrong in it, a limit listed here",
    "(something a note here says is wrong in it, a gap AskRigor's own review names, a missing or buried comparison " +
      "included, a limit listed here"],
  ["REPEAT_PASS_GUIDANCE",
    "any fix its notes and limits call for, and add no closing questions",
    "any fix its notes and limits call for, the gaps AskRigor's own review names included, and add no closing " +
      "questions"],
  ["PASSING_NOTES_HEADING",
    "a note saying something in the answer is wrong is fixed in the draft now",
    "a note saying something in the answer is wrong, or a gap AskRigor's own review names, is fixed in the draft now"],
  ["REPEAT_PASS_NOTES_HEADING",
    "a note saying something in the answer is wrong is fixed in the answer",
    "a note saying something in the answer is wrong, or a gap AskRigor's own review names, is fixed in the answer"],
];

const R1 = Object.fromEntries(Object.entries(R0).map(([name, value]) => [name, { ...value, text: value.text }])) as typeof R0;
for (const [name, from, to] of R1_EDITS) {
  const text = R1[name].text;
  if (text.split(from).length !== 2) throw new Error(`${name}: R0 text to replace is not found exactly once`);
  R1[name] = { ...R1[name], text: text.replace(from, to) };
}

mkdirSync(OUT, { recursive: true });
const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
const base = execFileSync("git", ["merge-base", "HEAD", "origin/main"], { cwd: ROOT, encoding: "utf8" }).trim();
writeFileSync(join(OUT, "R0.json"), `${JSON.stringify({ source_commit: base, worktree_commit: commit, note:
  "Runtime constants as the code at source_commit builds them; REVIEW_HEAD and REVIEW_TAIL read back from answerReviewNote.",
  strings: R0 }, null, 2)}\n`);
writeFileSync(join(OUT, "R1.json"), `${JSON.stringify({ derived_from: "R0.json", edits: R1_EDITS.map(([name, from, to]) =>
  ({ name, from, to })), strings: R1 }, null, 2)}\n`);
const diff = R1_EDITS.map(([name, from, to]) => `--- R0 ${name} (${R0[name].at})\n+++ R1 ${name}\n- ${from}\n+ ${to}\n`).join("\n");
writeFileSync(join(OUT, "R1.diff"), diff);
process.stdout.write(diff);
