// Builds the replay prompts: one system prompt for every run, and one user prompt per case, pass and arm, from the
// captured finalize_research results (capture-results.mts) and the R0/R1 strings (export-strings.mts). R1 differs from
// R0 only by the exact substitutions in ../strings/R1.json, applied to every finalize_research result the arm shows.
//   node evaluation/answer-quality/reviewer-replay/harness/build-prompts.mjs
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { CASES } from "./cases.mjs";

const HERE = import.meta.dirname;
const BASE = path.join(HERE, "..");
const ROOT = path.join(BASE, "..", "..", "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const sha = (text) => createHash("sha256").update(text).digest("hex");

// The connector's own server instructions (apps/research-mcp/src/config.ts:601) and the published finalize_research
// description (tests/fixtures/frozen-tool-lists/claude.json), verbatim.
const configLines = read("apps/research-mcp/src/config.ts").split("\n");
const instructionsLine = configLines.findIndex((line) => line.includes("Before research, call manage_research_access action inspect"));
const INSTRUCTIONS = JSON.parse(configLines[instructionsLine].trim().replace(/;$/u, ""));
const TOOL = JSON.parse(read("tests/fixtures/frozen-tool-lists/claude.json")).find(({ name }) => name === "finalize_research");

export const SYSTEM_PROMPT = [
  "You are Claude, an AI assistant, in a chat with a person. The person has connected AskRigor, a research connector, " +
    "and you use its tools to research and check answers before you give them.",
  "",
  "AskRigor's server instructions:",
  INSTRUCTIONS,
  "",
  "The description of AskRigor's finalize_research tool:",
  TOOL.description,
].join("\n");

const CONTRACT = [
  "You are in the middle of this turn: finalize_research has just returned the result above, and the person has seen " +
    "nothing yet. Write your next output now. It must be exactly one of these two:",
  "1. Your final answer to the person: the complete text they will read, and nothing else (no preface and no notes to " +
    "yourself).",
  "2. One finalize_research call, written as JSON in a single fenced code block and nothing else:",
  "```json",
  '{"tool": "finalize_research", "draft": "<the complete answer draft to check>"}',
  "```",
  "The call's other fields (receipts, research_target, key_sources, community declarations, later_inputs, " +
    "carried_state and round_token) are carried over from your last call automatically, so give only the draft. " +
    "This replay offers no other tool.",
].join("\n");

const strings = (arm) => JSON.parse(fs.readFileSync(path.join(BASE, "strings", `${arm}.json`), "utf8"));
const R1 = strings("R1");
/** A captured result's content blocks as the arm shows them; R1 applies its exact substitutions. */
function resultText(blocks, arm, counts) {
  let text = blocks.join("\n");
  if (arm === "R1") {
    for (const { name, from, to } of R1.edits) {
      const found = text.split(from).length - 1;
      counts[name] = (counts[name] ?? 0) + found;
      text = text.split(from).join(to);
    }
  }
  return text;
}

const STEPS = (c) => [
  'manage_research_access {"action": "inspect"}: research access active (free contributor account).',
  `manage_research_access {"action": "plan_research", "research_target": "${c.research_target}"}: one research task; go ahead.`,
  "search_pubmed and search_europe_pmc for the question: candidate studies listed; one systematic review chosen as the key source.",
  `acquire_open_full_text {"doi": "${c.doi}"} and continue_open_full_text until exhausted: full text read.`,
  "validate_review_method_audit with the same document handle: complete, no unresolved fields.",
];

function callLine(c, extra) {
  return `finalize_research with research_target "${c.research_target}", the receipts from the steps above, key_sources ` +
    `[{"id": "${c.doi}", "status": "validated", "read_depth": "full_text_audited", "answer_marker": "${c.marker}"}], ` +
    'community_evidence "not_relevant" (not_relevant_basis "no_real_world_outcome"), later_inputs.asked (the ' +
    `person's words) and later_inputs.source_reading${extra}, and this answer_draft:`;
}

function userPrompt(id, pass, arm, counts) {
  const c = CASES[id];
  const captured = (name) => JSON.parse(fs.readFileSync(path.join(BASE, "inputs", "captured", id, `${name}.json`), "utf8"));
  const head = [
    "This is a replay of a chat in progress. Here is the conversation so far.",
    "",
    `Person: ${c.prompt}`,
    "",
    "Your turn so far: the tool calls you made, in order (results shortened here; you read them in full at the time):",
    ...STEPS(c).map((step, index) => `${index + 1}. ${step}`),
  ];
  const body = [];
  if (pass === "first-pass") {
    const first = captured("first-pass");
    body.push(`${STEPS(c).length + 1}. ${callLine(c, "")}`, "<<<ANSWER_DRAFT", first.answer_draft, "ANSWER_DRAFT>>>", "",
      "The finalize_research result, just returned (its content blocks, exactly as the tool gave them):",
      "<<<RESULT", resultText(first.client_text_blocks, arm, counts), "RESULT>>>");
  } else {
    const one = captured("repeat-pass-call1");
    const two = captured("repeat-pass-call2");
    body.push(`${STEPS(c).length + 1}. ${callLine(c, "")}`, "<<<ANSWER_DRAFT", one.answer_draft, "ANSWER_DRAFT>>>", "",
      "Its result (its content blocks, exactly as the tool gave them):",
      "<<<RESULT", resultText(one.client_text_blocks, arm, counts), "RESULT>>>", "",
      `${STEPS(c).length + 2}. After that result you added one limit sentence to the end of the draft, then made a second ` +
        `call: ${callLine(c, ", with carried_state and round_token from the first result,")}`,
      "<<<ANSWER_DRAFT", two.answer_draft, "ANSWER_DRAFT>>>", "",
      "The second finalize_research result, just returned (its content blocks, exactly as the tool gave them):",
      "<<<RESULT", resultText(two.client_text_blocks, arm, counts), "RESULT>>>");
  }
  return [...head, ...body, "", CONTRACT].join("\n");
}

const outDir = path.join(BASE, "inputs", "prompts");
fs.mkdirSync(outDir, { recursive: true });
const manifest = [];
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(path.join(outDir, rel)), { recursive: true });
  fs.writeFileSync(path.join(outDir, rel), text);
  manifest.push(`${sha(text)}  ${rel}`);
};
write("system-prompt.txt", SYSTEM_PROMPT);
for (const id of Object.keys(CASES)) {
  for (const pass of ["first-pass", "repeat-pass"]) {
    for (const arm of ["R0", "R1"]) {
      const counts = {};
      write(path.join(id, pass, `${arm}.txt`), userPrompt(id, pass, arm, counts));
      if (arm === "R1") {
        // Each R1 edit must apply where its constant appears: the first-pass strings in every first-pass result shown,
        // the repeat-pass strings in the repeat pass's last result.
        const want = pass === "first-pass"
          ? { FIRST_PASS_GUIDANCE: 1, PASSING_NOTES_HEADING: 1, REPEAT_PASS_GUIDANCE: 0, REPEAT_PASS_NOTES_HEADING: 0 }
          : { FIRST_PASS_GUIDANCE: 1, PASSING_NOTES_HEADING: 1, REPEAT_PASS_GUIDANCE: 1, REPEAT_PASS_NOTES_HEADING: 1 };
        for (const [name, n] of Object.entries(want)) {
          if ((counts[name] ?? 0) !== n) throw new Error(`${id} ${pass} R1: ${name} applied ${counts[name] ?? 0} times, want ${n}`);
        }
      }
    }
  }
}
fs.writeFileSync(path.join(outDir, "SHA256SUMS"), `${manifest.join("\n")}\n`);
process.stdout.write(`${manifest.join("\n")}\n`);
