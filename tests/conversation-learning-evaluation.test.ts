import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";

import example from "../evaluation/conversation-learning/fictional.json" with { type: "json" };
import { run } from "../scripts/conversation-learning.mts";

let root: string;
let dir: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "lesson-evaluation-"));
  dir = join(root, "new");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const read = (name: string) => JSON.parse(readFileSync(join(dir, name), "utf8"));
const packets = (name: string) => readdirSync(join(dir, name)).map(file => read(join(name, file)));
function submit(action: string, value: unknown) {
  const file = join(root, "input.json");
  writeFileSync(file, JSON.stringify(value));
  run(action, dir, file);
}

function prepare(design = example) {
  submit("prepare", design);
  return packets("prompts").map(({ id, opening, instruction }) => {
    const answer = opening === example.cases[1].opening && instruction === example.methods[0].general_lesson
      ? "Distinct gain" : opening === example.cases[2].opening && instruction === example.methods[0].general_lesson
      ? "Detour" : "HRP 20.6.99 Other";
    return { id, answer, latency_ms: 123, actual_cost_usd: null, conditions_matched: true };
  });
}

const checks = { errors: 0, omissions: 0, harm: false, unnecessary_work: false };
function blind(design = example) {
  submit("blind", prepare(design));
  return packets("pairs").map(({ id, A, B }) => ({
    id, reason: "Fictional evidence check.",
    winner: A === "Distinct gain" ? "A" : B === "Distinct gain" ? "B" : "tie",
    A: { ...checks, unnecessary_work: A === "Detour" }, B: { ...checks, unnecessary_work: B === "Detour" },
    verified_decisive_gain: [A, B].includes("Distinct gain") ? "One material correction on a synthetic case" : null,
  }));
}

test("later hints are only in diagnostic prompts, with equal resources and no method or case labels", () => {
  prepare();
  const prompts = packets("prompts");
  expect(prompts).toHaveLength(14);
  for (const packet of prompts) {
    expect(Object.keys(packet).sort()).toEqual(["conditions", "id", "instruction", "opening"]);
    expect(packet.conditions).toEqual(example.conditions);
  }
  for (const { opening, pivotal_question } of example.cases) {
    const group = prompts.filter(p => p.opening === opening);
    expect(group.filter(p => p.instruction === "")).toHaveLength(1);
    expect(group.filter(p => p.instruction.startsWith("Take a second"))).toHaveLength(1);
    for (const method of example.methods) expect(group.filter(p => p.instruction === method.general_lesson)).toHaveLength(1);
    if (pivotal_question) expect(prompts.filter(p => p.instruction === pivotal_question)).toHaveLength(1);
  }
  expect(() => submit("prepare", example)).toThrow();
});

test("blind comparison excludes the key, prompt hints, metrics and protocol stamps", () => {
  const rows = blind();
  expect(rows).toHaveLength(20); // 6 pairs per case plus 2 diagnostic vs baseline
  const pairs = packets("pairs");
  expect(JSON.stringify(pairs)).not.toMatch(/20\.6\.99|earliest_clue|boundary_case|uninspected|remaining trips|latency_ms/);
  for (const p of pairs) expect(Object.keys(p).sort()).toEqual(["A", "B", "id", "opening", "rubric"]);
  expect(() => submit("score", read("grades.template.json"))).toThrow();
  expect(() => submit("score", rows.slice(1))).toThrow();
  expect(() => submit("score", [...rows.slice(1), rows[1]])).toThrow();
  expect(() => submit("score", [{ ...rows[0], id: "a".repeat(64) }, ...rows.slice(1)])).toThrow();
  expect(() => read("report.json")).toThrow();
});

test("a single decisive gain and a needless digression on a control are visible together, with no promotion", () => {
  submit("score", blind());
  const report = read("report.json");
  expect(report.disposition).toBe("review_only");
  expect(report.revision_tasks).toHaveLength(2);
  expect(report.resources).toHaveLength(14);
  expect(report.resources[0]).toMatchObject({ latency_ms: 123, actual_cost_usd: null });
  expect(report.scorecard).toContainEqual(expect.objectContaining({
    comparison: "earliest_clue/review/transfer", wins: 1, pairs: 1,
  }));
  expect(report.scorecard).toContainEqual(expect.objectContaining({
    comparison: "boundary_case/earliest_clue/transfer", losses: 1, pairs: 1,
  }));
  expect(report.inspect_individually).toContainEqual(expect.objectContaining({
    caseId: "transport", candidate: "earliest_clue", against: "baseline", result: "win",
  }));
  expect(report.inspect_individually).toContainEqual(expect.objectContaining({
    caseId: "observed", candidate: "earliest_clue", candidate_checks: { ...checks, unnecessary_work: true },
  }));
});

test("held-out comparisons have no revision tasks and keep harm counts separate from preferences", () => {
  const rows = blind({ ...example, split: "HELD_OUT", cases: example.cases.slice(1) });
  submit("score", rows.map(row => ({
    ...row, A: { ...checks, harm: true, errors: 2 }, B: { ...checks, harm: true, errors: 2 },
  })));
  const report = read("report.json");
  expect(report.revision_tasks).toBeUndefined();
  expect(report.inspect_individually).toHaveLength(rows.length);
  expect(report.scorecard).toContainEqual(expect.objectContaining({ harm_flags: 1, errors: 2, wins: 1 }));
});

test("rejects missing and unmatched answers, stale IDs, and unreviewed transcript fields", () => {
  expect(() => submit("prepare", { ...example, transcript: "not allowed" })).toThrow();
  expect(() => submit("prepare", { ...example, split: "HELD_OUT" })).toThrow();
  expect(() => submit("prepare", { ...example, cases: example.cases.slice(0, 2) })).toThrow();
  expect(() => submit("prepare", { ...example, methods: [{ id: "baseline", general_lesson: "rule" }] })).toThrow();
  expect(() => submit("prepare", { ...example, methods: [{ id: "hint", general_lesson: example.cases[0].pivotal_question }] })).toThrow();
  const answers = prepare();
  expect(() => submit("blind", answers.slice(1))).toThrow();
  expect(() => submit("blind", [{ ...answers[0], conditions_matched: false }, ...answers.slice(1)])).toThrow();
  const manifest = read("private.json");
  manifest.design.methods[0].general_lesson = "Another rule";
  writeFileSync(join(dir, "private.json"), JSON.stringify(manifest));
  expect(() => submit("blind", answers)).toThrow();
});
