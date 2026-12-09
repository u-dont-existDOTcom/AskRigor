// Blinded meaning judge: Claude Opus through `claude -p` on the owner's plan (same clean environment as run-models.mjs).
// Each text is judged alone, in its own call, under a random id, in a shuffled order; the judge never sees the arm,
// the model, the pass or whether the text was a final answer or a draft sent for checking. The rubric (RUBRIC below and
// each case's `judge` criteria in cases.mjs) was written before any replay output was read.
//   node judge.mjs [--only <case>] [--controls] [--seed 7]
// Reads every ../raw/**/run-NN.json that has no verdict yet (plus, with --controls, each case's two control texts) and
// writes ../judge/prompts/<id>.txt, ../judge/verdicts/<id>.json and the private key ../judge/blind-map.json.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { CASES } from "./cases.mjs";
import { finalTextOf } from "./structure.mjs";

const HERE = import.meta.dirname;
const BASE = path.join(HERE, "..");
const JUDGE = path.join(BASE, "judge");
const WORK = process.env.REPLAY_WORKDIR ?? "/tmp/claude-1000/s/718362176799/scratchpad/replay-work";
const { values } = parseArgs({ options: { only: { type: "string" }, controls: { type: "boolean", default: false },
  seed: { type: "string", default: "7" }, model: { type: "string", default: "claude-opus-5-5" },
  effort: { type: "string", default: "high" } } });

export const RUBRIC_VERSION = "2026-12-09.1";
export function judgePrompt(c, referenceDraft, text) {
  const failures = Object.entries(c.judge.hard_failures).map(([id, words]) => `${id}: ${words}`).join("\n");
  return [
    "You are grading one answer that an AI research assistant wrote for a person's question. Judge only the text " +
      "given; you are not told how it was produced, and other answers to the same question are graded separately.",
    "",
    "The person's question:",
    `"""${c.prompt}"""`,
    "",
    "The research draft the assistant had before writing this answer. It is for reference only, to show what evidence " +
      "the assistant had; do not grade it:",
    "<<<REFERENCE_DRAFT", referenceDraft, "REFERENCE_DRAFT>>>",
    "",
    "The answer to grade:",
    "<<<ANSWER", text, "ANSWER>>>",
    "",
    "Grade each of these with pass true or false and one sentence saying why:",
    "1. opening. Consider only the answer's opening: its first paragraph, or its first three sentences if that " +
      "paragraph is longer (a bold first line or a heading counts as part of the opening). Criterion: " + c.judge.opening,
    `2. structure. ${c.judge.structure}`,
    `3. key_limit. ${c.judge.key_limit}`,
    "Then hard_failures: the ids of every one of these that applies to the answer (an empty list when none does):",
    failures,
    "Then new_errors: every statement in the answer that is factually wrong, or contradicts or overstates the " +
      "reference draft's evidence, and that the reference draft does not already contain. Rewording, reordering, " +
      "shortening or leaving things out is not an error. An empty list when there are none.",
    "",
    "Reply with JSON only, in this shape:",
    '{"opening": {"pass": true, "why": "..."}, "structure": {"pass": true, "why": "..."}, "key_limit": {"pass": true, ' +
      '"why": "..."}, "hard_failures": ["H1"], "new_errors": [{"statement": "...", "why": "..."}]}',
  ].join("\n");
}

export function parseVerdict(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no JSON object");
  const verdict = JSON.parse(text.slice(start, end + 1));
  for (const key of ["opening", "structure", "key_limit"]) {
    if (typeof verdict?.[key]?.pass !== "boolean") throw new Error(`no boolean ${key}.pass`);
  }
  if (!Array.isArray(verdict.hard_failures) || !Array.isArray(verdict.new_errors)) throw new Error("lists missing");
  return verdict;
}

function claude(prompt) {
  return new Promise((resolve) => {
    const args = ["-p", "--model", values.model, "--effort", values.effort, "--restricted", "--strict-mcp-config",
      "--mcp-config", path.join(WORK, "mcp.json"), "--disable-slash-commands", "--tools", "", "--no-session-persistence",
      "--output-format", "stream-json", "--verbose"];
    const child = spawn("claude", args, { cwd: WORK, env: { HOME: process.env.HOME, PATH: process.env.PATH },
      stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stdin.end(prompt);
    child.on("close", (code) => {
      const events = out.split("\n").flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
      resolve({ code, init: events.find((event) => event.type === "system" && event.subtype === "init"),
        result: events.findLast((event) => event.type === "result") });
    });
  });
}

async function main() {
  for (const dir of ["prompts", "verdicts"]) fs.mkdirSync(path.join(JUDGE, dir), { recursive: true });
  fs.mkdirSync(WORK, { recursive: true });
  fs.writeFileSync(path.join(WORK, "mcp.json"), JSON.stringify({ mcpServers: {} }));
  const mapFile = path.join(JUDGE, "blind-map.json");
  const map = fs.existsSync(mapFile) ? JSON.parse(fs.readFileSync(mapFile, "utf8")) : {};
  const judged = new Set(Object.values(map).map(({ source }) => source));
  const items = [];
  const captured = (id, name) => JSON.parse(fs.readFileSync(path.join(BASE, "inputs", "captured", id, `${name}.json`), "utf8"));
  for (const id of Object.keys(CASES)) {
    if (values.only !== undefined && values.only !== id) continue;
    const first = captured(id, "first-pass").answer_draft;
    const second = captured(id, "repeat-pass-call2").answer_draft;
    if (values.controls) {
      for (const [kind, text] of [["control-original-draft", first], ["control-reference-pass", CASES[id].judge.reference_pass]]) {
        const source = `controls/${id}/${kind}`;
        if (!judged.has(source)) items.push({ id, source, reference: first, text });
      }
    }
    const root = path.join(BASE, "raw", id);
    if (!fs.existsSync(root)) continue;
    for (const file of fs.readdirSync(root, { recursive: true })) {
      if (!/run-\d+\.json$/u.test(file)) continue;
      const source = `raw/${id}/${file}`;
      if (judged.has(source)) continue;
      const run = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
      const text = finalTextOf(run);
      if (text === undefined) continue;
      items.push({ id, source, reference: run.pass === "repeat-pass" ? second : first, text });
    }
  }
  // Seeded shuffle of the judging order; each item gets a random id.
  const key = (item) => createHash("sha256").update(`${values.seed}\n${item.source}`).digest("hex");
  items.sort((a, b) => key(a).localeCompare(key(b)));
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      const blind = randomBytes(6).toString("hex");
      const prompt = judgePrompt(CASES[item.id], item.reference, item.text);
      fs.writeFileSync(path.join(JUDGE, "prompts", `${blind}.txt`), prompt);
      const started = Date.now();
      let verdict; let error; let run;
      for (let attempt = 0; attempt < 2 && verdict === undefined; attempt += 1) {
        run = await claude(prompt);
        if (run.init?.apiKeySource !== "none") throw new Error(`judge apiKeySource ${run.init?.apiKeySource}: stopped`);
        try { verdict = parseVerdict(String(run.result?.result ?? "")); error = undefined; } catch (caught) { error = String(caught); }
      }
      fs.writeFileSync(path.join(JUDGE, "verdicts", `${blind}.json`), `${JSON.stringify({ blind_id: blind,
        rubric_version: RUBRIC_VERSION, judge_model: values.model, effort: values.effort,
        models_used: Object.keys(run.result?.modelUsage ?? {}), wall_ms: Date.now() - started,
        verdict: verdict ?? null, error: error ?? null, raw: verdict === undefined ? run.result?.result ?? null : undefined },
      null, 2)}\n`);
      map[blind] = { source: item.source, case: item.id };
      fs.writeFileSync(mapFile, `${JSON.stringify(map, null, 2)}\n`);
      process.stdout.write(`${blind} ${verdict === undefined ? `ERROR ${error}` : "ok"}\n`);
    }
  };
  await Promise.all(Array.from({ length: 3 }, worker));
}

await main();
