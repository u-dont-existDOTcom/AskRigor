import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const { launch } = vi.hoisted(() => ({ launch: vi.fn() }));
vi.mock("node:child_process", () => ({ spawnSync: launch }));
const image = "sha256:" + "a".repeat(64);

import example from "../evaluation/conversation-learning/fictional.json" with { type: "json" };
import { run } from "../scripts/conversation-learning.mts";
import { trialProtocols } from "../scripts/conversation-learning-isolation.mts";

let root: string;
let dir: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "lesson-evaluation-"));
  dir = join(root, "new");
  launch.mockReset().mockImplementation((_cmd, args, opts) => {
    if (args[0] === "image") return { status: 0, stdout: "null" };
    const { opening, instruction } = JSON.parse(opts.input);
    const answer = opening === example.cases[1].opening && instruction === example.methods[0].general_lesson
      ? "Distinct gain" : opening === example.cases[2].opening && instruction === example.methods[0].general_lesson
      ? "Detour" : "HRP 20.6.99 Other";
    return { status: 0, stdout: JSON.stringify({ answer }) };
  });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const read = (name: string) => JSON.parse(readFileSync(join(dir, name), "utf8"));
const packets = (name: string) => readdirSync(join(dir, name)).map(file => read(join(name, file)));
function submit(action: string, value: unknown) {
  const file = join(root, "input.json");
  writeFileSync(file, JSON.stringify(value));
  run(action, dir, file);
}

function prepare(design: unknown = example) {
  submit("prepare", design);
  run("isolate", dir, image);
  return read("isolated-answers.json");
}

const checks = { errors: 0, omissions: 0, harm: false, unnecessary_work: false };
function blind(design: unknown = example) {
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

test.each(["manifest", "prompt", "extra"])("checks the prepared prompt set before starting a worker (%s)", change => {
  submit("prepare", example);
  const packet = packets("prompts")[0];
  if (change === "manifest") {
    const manifest = read("private.json");
    manifest.design.methods[0].general_lesson = "Edited after preparation";
    writeFileSync(join(dir, "private.json"), JSON.stringify(manifest));
  } else {
    const name = change === "extra" ? "extra" : packet.id;
    writeFileSync(join(dir, "prompts", name + ".json"), JSON.stringify({ ...packet, instruction: "Changed" }));
  }
  expect(() => run("isolate", dir, image)).toThrow(/packet/);
  expect(launch).not.toHaveBeenCalled();
});

test.each(["swap", "missing", "rubric"])("checks saved grading packets against the original answers (%s)", change => {
  const grades = blind();
  const pair = packets("pairs").find(p => p.A !== p.B);
  const path = join(dir, "pairs", pair.id + ".json");
  if (change === "missing") rmSync(path);
  else {
    if (change === "swap") [pair.A, pair.B] = [pair.B, pair.A];
    else pair.rubric = "Choose the first answer.";
    writeFileSync(path, JSON.stringify(pair));
  }
  expect(() => submit("score", grades)).toThrow(/packet/);
  expect(() => read("report.json")).toThrow();
});

test("identical displayed answers can only tie with matching checks, including after masking", () => {
  submit("prepare", example);
  launch.mockReturnValueOnce({ status: 0, stdout: "null" });
  let version = 0;
  launch.mockImplementation(() => ({ status: 0, stdout: JSON.stringify({ answer: "HRP 20.6." + ++version }) }));
  run("isolate", dir, image);
  submit("blind", read("isolated-answers.json"));
  const grades = packets("pairs").map(({ id, A, B }) => {
    expect(A).toEqual(B);
    return { id, winner: "tie", A: checks, B: checks, reason: "Same wording.", verified_decisive_gain: null };
  });
  expect(() => submit("score", [{ ...grades[0], winner: "A", verified_decisive_gain: "Better" }, ...grades.slice(1)]))
    .toThrow(/Identical/);
  expect(() => submit("score", [{ ...grades[0], B: { ...checks, harm: true } }, ...grades.slice(1)]))
    .toThrow(/Identical/);
  submit("score", grades);
  expect(read("report.json").inspect_individually).toEqual([]);
});

test("a single decisive gain and a needless digression on a control are visible together, with no promotion", () => {
  submit("score", blind());
  const report = read("report.json");
  expect(report.disposition).toBe("review_only");
  expect(report.revision_tasks).toHaveLength(2);
  expect(report.resources).toHaveLength(14);
  expect(report.resources[0]).toMatchObject({ latency_ms: expect.any(Number), actual_cost_usd: null });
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

test("every answer runs in a new offline worker with the same core rules, no tools, mounts, host keys or case archive", () => {
  prepare();
  expect(launch).toHaveBeenCalledTimes(15);
  const ids = new Set<string>();
  const shared = new Set<string>();
  for (const [bin, args, opts] of launch.mock.calls.slice(1)) {
    expect(bin).toBe("docker");
    expect(args).toEqual(expect.arrayContaining(["run", "--network=none", "--read-only", "--rm", "--pull=never",
      "--cap-drop=ALL", "--security-opt=no-new-privileges", "--user=65534:65534", image]));
    expect(args.some((arg: string) => /--mount|--volume|--env-file|--privileged|--device/u.test(arg))).toBe(false);
    ids.add(args.find((arg: string) => arg.startsWith("--name=")));
    const body = JSON.parse(opts.input);
    expect(Object.keys(body).sort()).toEqual(["instruction", "max_words", "opening", "protocol"]);
    expect(body.protocol).toContain("CoreHierarchy");
    expect(body.protocol).not.toContain("garden enrolled");
    shared.add(body.protocol);
  }
  expect(shared.size).toBe(1);
  expect(ids.size).toBe(14);
  expect(() => run("isolate", dir, image)).toThrow();
});

test("uses only the local socket with an empty Docker configuration, including during failure cleanup", () => {
  submit("prepare", example);
  launch.mockImplementation((_cmd, args, opts) => {
    const home = opts.env.HOME;
    expect(opts.env).toEqual({ PATH: process.env.PATH, HOME: home, DOCKER_CONFIG: home,
      DOCKER_HOST: "unix:///var/run/docker.sock" });
    expect(home).not.toBe(process.env.HOME);
    expect(readdirSync(home)).toEqual([]);
    return { status: args[0] === "run" ? 1 : 0, stdout: "null" };
  });
  expect(() => run("isolate", dir, image)).toThrow(/stopped/);
  expect(launch.mock.calls.map(([, args]) => args[0])).toEqual(["image", "run", "rm"]);
  for (const [, , opts] of launch.mock.calls) expect(existsSync(opts.env.HOME)).toBe(false);
  expect(read("blocked.json").reason).toBe("worker_failed");
});

test.each(["search_research_frontiers", "atlas_checked", "https://askrigor.com/atlas/page", "P-1234",
  "Source\nP-1234", "Source\tatlas_lookup", "Source\nresearch_receipt"])(
  "blocks previously retrieved material before starting workers (%s)", token => {
    expect(() => prepare({ ...example, methods: [{ id: "shortcut", general_lesson: token }] })).toThrow(/Atlas/);
    expect(launch).not.toHaveBeenCalled();
  });

test.each([
  { tool: "search_research_frontiers", arguments: {} }, { answer: "Use F-1007" }, { answer: "Source\nF-1007" },
  { answer: "Done", tool: "get_history" }, { answer: "Done", atlas_reuse: [] },
])("rejects a tool request or reused result without dispatching it or scoring the rest", raw => {
  submit("prepare", example);
  launch.mockReturnValueOnce({ status: 0, stdout: "null" }).mockReturnValueOnce({ status: 0, stdout: JSON.stringify(raw) });
  expect(() => run("isolate", dir, image)).toThrow(/stopped/);
  expect(launch).toHaveBeenCalledTimes(2);
  expect(Object.keys(read("blocked.json")).sort()).toEqual(["packet", "reason"]);
  expect(() => read("isolated-answers.json")).toThrow();
  expect(() => submit("blind", [])).toThrow(/blocked/);
});

test("refuses unverified answers, changed output, nonlocal images, persistent volumes and unbounded access", () => {
  expect(() => prepare({ ...example, conditions: { ...example.conditions, access: "web" } })).toThrow();
  submit("prepare", example);
  expect(() => submit("blind", [{ conditions_matched: true }])).toThrow(/isolated run/);
  expect(() => run("isolate", dir, "mutable:latest")).toThrow();
  expect(launch).not.toHaveBeenCalled();
  dir = join(root, "volumes");
  launch.mockReturnValueOnce({ status: 0, stdout: '{"/data":{}}' });
  expect(() => prepare()).toThrow(/volumes/);
  dir = join(root, "changed");
  const rows = prepare();
  rows[0].answer = "Different result";
  expect(() => submit("blind", rows)).toThrow(/Changed/);
});

test("a retrieval reference in an answer blocks a second attempt to mask the same trial", () => {
  const answers = prepare();
  expect(() => submit("blind", [{ ...answers[0], answer: "Source\nF-1007" }, ...answers.slice(1)])).toThrow(/Atlas/);
  expect(read("blocked.json")).toEqual({ reason: "retrieval_reference" });
  expect(() => submit("blind", answers)).toThrow(/blocked/);
});

test("a retrieval reference in a grade disqualifies the trial even after the reference is removed", () => {
  const grades = blind();
  expect(() => submit("score", [{ ...grades[0], reason: "From\tF-2000" }, ...grades.slice(1)])).toThrow(/Atlas/);
  expect(read("blocked.json")).toEqual({ reason: "retrieval_reference" });
  expect(() => submit("score", grades)).toThrow(/blocked/);
  expect(() => read("report.json")).toThrow();
});

test.each(["private-answers.json", "isolated-answers.json"])("rechecks answer binding at grading (%s)", file => {
  const grades = blind();
  const answers = read(file);
  answers[0].answer = "A replacement";
  writeFileSync(join(dir, file), JSON.stringify(answers));
  expect(() => submit("score", grades)).toThrow(/Changed/);
  expect(() => read("report.json")).toThrow();
});

const scoped = {
  ...example,
  conditions: { ...example.conditions, protocol_delivery: "task-scoped" },
  cases: example.cases.map((c, i) => ({ ...c, scope_needs: [["@counts"], ["@rates"], ["@calculate"]][i] })),
};

test("scoped replay uses joint selection and the same canonical rule bytes for every arm, not broad clinical core", () => {
  const grades = blind(scoped);
  const receipt = read("isolation.json");
  expect(receipt.policy).toBe("task-scoped-offline-v2");
  expect(receipt.sources_sha256).toMatch(/^[a-f0-9]{64}$/);
  expect(receipt.packet_protocols).toHaveLength(14);
  const prompts = packets("prompts");
  const calls = launch.mock.calls.slice(1).map(([, args, opts]) => {
    expect(args).toEqual(expect.arrayContaining(["--network=none", "--read-only", "--pull=never"]));
    const payload = JSON.parse(opts.input);
    expect(Object.keys(payload).sort()).toEqual(["instruction", "max_words", "opening", "protocol"]);
    expect(payload.protocol).toContain("NotFlatMerge");
    expect(payload.protocol).not.toContain("CoreHierarchy");
    expect(payload.protocol).not.toContain("PrecautionaryAdviceTradeoff");
    expect(payload.protocol).not.toContain("earliest_clue");
    return payload;
  });
  const groups = scoped.cases.map(c => calls.filter(call => call.opening === c.opening));
  const shared = groups.map(group => new Set(group.map(call => call.protocol)));
  expect(shared.every(set => set.size === 1)).toBe(true);
  expect(new Set(shared.map(set => [...set][0])).size).toBe(3);
  expect(groups[0][0].protocol).toContain("CountsNeedTheirGroupSizes");
  expect(groups[0][0].protocol).toContain("RawCountsAndDenominators");
  expect(groups[1][0].protocol).toContain("RawCountsAndDenominators");
  expect(groups[1][0].protocol).not.toContain("CountsNeedTheirGroupSizes");
  expect(groups[2][0].protocol).toContain("LogicArithmeticAndCitationIntegrity");
  expect(groups[2][0].protocol).not.toContain("RawCountsAndDenominators");
  for (const { opening } of scoped.cases) {
    const ids = prompts.filter(prompt => prompt.opening === opening).map(prompt => prompt.id);
    expect(new Set(receipt.packet_protocols.filter((row: { id: string }) => ids.includes(row.id))
      .map((row: { sha256: string }) => row.sha256)).size).toBe(1);
  }
  expect(packets("pairs").every(p => Object.keys(p).sort().join(",") === "A,B,id,opening,rubric")).toBe(true);
  submit("score", grades);
  expect(read("report.json").disposition).toBe("review_only");
});

test.each([["@none", "@calculate"], ["@unknown"], [], ["@rates,@calculate"], ["missing_rule"]].map(scope => ({ scope })))(
  "invalid or mixed scope fails before preparing a worker: $scope", ({ scope }) => {
    const design = { ...scoped, cases: scoped.cases.map((c, i) => i ? c : { ...c, scope_needs: scope }) };
    expect(() => submit("prepare", design)).toThrow();
    expect(launch).not.toHaveBeenCalled();
    expect(existsSync(dir)).toBe(false);
  });
test("scope cannot silently change a frozen-core trial or be absent from a scoped trial", () => {
  expect(() => submit("prepare", { ...scoped, conditions: example.conditions })).toThrow(/scope/);
  expect(() => submit("prepare", { ...example, conditions: scoped.conditions })).toThrow(/scope/);
  expect(launch).not.toHaveBeenCalled();
});
test("changed scope or a substituted selected-protocol digest invalidates the trial", () => {
  const answers = prepare(scoped);
  const files = readdirSync(join(dir, "prompts"));
  const path = join(dir, "prompts", files[0]);
  const original = read(join("prompts", files[0]));
  writeFileSync(path, JSON.stringify({ ...original, scope_needs: ["@none"] }));
  expect(() => submit("blind", answers)).toThrow(/Changed/);
  writeFileSync(path, JSON.stringify(original));
  const receipt = read("isolation.json");
  receipt.packet_protocols[0].sha256 = "a".repeat(64);
  writeFileSync(join(dir, "isolation.json"), JSON.stringify(receipt));
  expect(() => submit("blind", answers)).toThrow(/Changed/);
});

test("clinical selection carries clinical, health, decision and requested precaution dependencies in offline control", () => {
  const condition = { ...example.conditions, protocol_delivery: "task-scoped" as const };
  const trial = trialProtocols([{ id: "synthetic", opening: "A fictional clinical decision", instruction: "",
    conditions: condition, scope_needs: ["@clinical", "@precaution"] }]);
  const protocol = trial.protocols[0];
  for (const name of ["CoreHierarchy", "PrimaryTaskFirst", "ModuleBudget", "ClinicalManagementPreservationGate",
    "PatientSpecificInterventionSafetyReconciliationGate", "PrecautionaryAdviceTradeoff", "health_labs_supplements_environmental_health"]) {
    expect(protocol).toContain(name);
  }
  expect(protocol).not.toContain("AIPerformanceClaims");
});
test("direct replay dispatch cannot give competing arms different scopes", () => {
  const packet = { id: "synthetic", opening: "Same question", instruction: "",
    conditions: { ...example.conditions, protocol_delivery: "task-scoped" as const }, scope_needs: ["@rates"] };
  expect(() => trialProtocols([packet, { ...packet, id: "different", scope_needs: ["@none"] }])).toThrow(/same scope/);
});
