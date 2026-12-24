import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import Anthropic from "@anthropic-ai/sdk";
import { createResearchPlanner, researchPlanOf, type ResearchPlannerSource } from "../apps/research-mcp/src/research-planner.js";
import { createResearchReviewer, answerReviewOf } from "../apps/research-mcp/src/research-reviewer.js";
import { capsBesideTheReviewUsd, dossierPrivacyReaderOf } from "../apps/research-mcp/src/register-tools.js";
import { DOSSIER_PRIVACY_READING_MODEL } from "../apps/research-mcp/src/findings/dossier-privacy-reading.js";
import { paidModelNotice } from "../apps/research-mcp/src/research-steering.js";
const DAY = "2026-12-23";
const time = Date.parse(DAY + "T21:30:00Z");
const fakeA = "sk-ant-" + "fixture".repeat(4);
const fakeO = "sk-" + "fixture".repeat(4);
const price = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2, search: 0.01 };
const policy = () => ({
  schemaVersion: 1, last_checked_utc: "2026-12-23T21:00:00Z", benchmark: "invented-test-v1", ceiling: price,
  models: [
    { id: "fixture-claude-one", provider: "anthropic", names: ["fixture-claude-one"], effort: "high", scores: {}, prices: price, maxInputTokens: 100_000 },
    { id: "fixture-claude-two", provider: "anthropic", names: ["fixture-claude-two"], effort: "medium", scores: {}, prices: price, maxInputTokens: 100_000 },
    { id: "fixture-openai", provider: "openai", names: ["fixture-openai"], effort: "high", scores: { high: 40 }, prices: price, maxInputTokens: 100_000 },
  ],
  chain: ["fixture-claude-one", "fixture-claude-two", "fixture-openai"],
  allowedFallbackPairs: [["fixture-claude-one", "fixture-claude-two"]],
  callers: [{ names: ["fixture-weaker"], scores: { medium: 10 } }],
});
const source: ResearchPlannerSource = { researchTarget: "Invented question about a cube", quickAnswer: "It has six faces.",
  claims: ["It has six faces."], asked: "How many faces are there?", callerModel: { model: "fixture-weaker", effort: "medium" } };
const plan = { about: "Counting the faces of a cube", steering_choice: "none", lane: "research",
  tasks: [{ task: "Check the geometry of the cube", kind: "other", could_change: "detail", sources: 1 }] };
const review = { gaps: [{ what: "The definition is missing.", next_question: "What is a cube?", add: "Define a cube.", kind: "missing" }] };
const claude = (status: string, data: unknown): Anthropic.Beta.BetaMessage => ({
  model: "fixture-claude-two", stop_reason: status, content: [{ type: "text", text: JSON.stringify(data) }],
  usage: { input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0,
    server_tool_use: { web_search_requests: 1 },
    ...(status === "refusal" ? { iterations: [
      { type: "message", model: "fixture-claude-one", input_tokens: 400, output_tokens: 40 },
      { type: "fallback_message", model: "fixture-claude-two", input_tokens: 600, output_tokens: 60 },
    ] } : {}) },
}) as unknown as Anthropic.Beta.BetaMessage;
const open = (data: unknown) => new Response(JSON.stringify({
  status: "completed", model: "fixture-openai", usage: { input_tokens: 2000, output_tokens: 200,
    input_tokens_details: { cached_tokens: 0 } },
  output: [{ type: "web_search_call", status: "completed", action: { sources: [{ url: "https://example.invalid/cube" }] } },
    { type: "message", content: [{ type: "output_text", text: JSON.stringify(data) }] }],
}));
function setup(data: unknown, switchOn = true) {
  const env = { ASKRIGOR_RESEARCH_PLANNER: "on", ASKRIGOR_RESEARCH_REVIEWER: "on",
    ASKRIGOR_PAID_MODEL_LIST: "on", ASKRIGOR_PAID_OPENAI_FALLBACK: switchOn ? "on" : "off",
    ASKRIGOR_PAID_MODEL_LIST_FILE: "/fixture/list", ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "/fixture/anthropic",
    ASKRIGOR_PAID_OPENAI_KEY_FILE: "/fixture/openai", ASKRIGOR_RESEARCH_PLANNER_STATE_FILE: "/fixture/planner-state",
    ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE: "/fixture/review-state" };
  const state = JSON.stringify({ schema_version: 1, utc_day: DAY, spent_usd: 0, account_calls: {} });
  const files = new Map([["/fixture/list", JSON.stringify(policy())], ["/fixture/anthropic", fakeA], ["/fixture/openai", fakeO],
    ["/fixture/planner-state", state], ["/fixture/review-state", state]]);
  const send = vi.fn(async () => claude("refusal", {}));
  const openSend = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    expect(url === "https://api.openai.com/v1/responses").toBe(true);
    expect(init?.redirect === "error").toBe(true);
    const auth = new Headers(init?.headers).get("Authorization");
    expect(auth === "Bearer " + fakeO && !auth.includes(fakeA)).toBe(true);
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe("fixture-openai");
    expect(body.store).toBe(false);
    expect(body.max_tool_calls).toBe(2);
    expect(body.reasoning.effort).toBe("high");
    expect(body.text.format.type).toBe("json_schema");
    expect(JSON.stringify(body).includes("fixture-weaker")).toBe(false);
    return open(data);
  });
  const readFile = vi.fn((path: string) => { if (!files.has(path)) throw Error("fixture absent"); return files.get(path)!; });
  const log = vi.fn();
  const deps = { env, now: () => time, log, readFile, writeFile: (path: string, text: string) => { files.set(path, text); },
    client: (settings: { apiKey: string }) => {
      expect(settings.apiKey === fakeA && settings.apiKey !== fakeO).toBe(true);
      return { beta: { messages: { create: send } } };
    }, paidFetch: openSend as typeof fetch };
  return { deps, env, files, send, openSend, readFile, log };
}
it("shared plan and review parsing preserve ordinary names and reject only the existing prefix or exact credential", () => {
  for (const phrase of ["sk-hynix-hbm4-memory-roadmap-2026", "https://example.invalid/sk-telecom-user-data-breach-report",
    "Assess a risk-benefit-assessment-of-screening"]) {
    expect(researchPlanOf({ ...plan, about: phrase }, 0)?.about).toBe(phrase);
    expect(answerReviewOf({ gaps: [{ ...review.gaps[0], what: phrase }] }, 0)?.gaps[0].what).toBe(phrase);
  }
  const invented = "sk-" + "fixture".repeat(4);
  expect(researchPlanOf({ ...plan, about: invented }, 0)?.about).toBe(invented);
  expect(researchPlanOf({ ...plan, about: "x" + invented }, 0, invented)).toBeUndefined();
  expect(answerReviewOf({ gaps: [{ ...review.gaps[0], what: invented }] }, 0, invented)).toBeUndefined();
  expect(researchPlanOf({ ...plan, about: "xsk-ant-invented" }, 0)).toBeUndefined();
});
it("the second adapter refuses its exact invented credential in either plan or review output", async () => {
  const f = setup({ ...plan, about: fakeO });
  expect((await createResearchPlanner(f.deps).plan(source, "fixture-account")).planning).toEqual({ status: "skipped", reason: "unreadable" });
  expect(f.openSend).toHaveBeenCalledOnce();
  const g = setup({ gaps: [{ ...review.gaps[0], what: fakeO }] });
  const given = { asked: source.asked, researchTarget: source.researchTarget, answer: source.quickAnswer, callerModel: source.callerModel };
  expect((await createResearchReviewer(g.deps).review(given, "fixture-account")).reviewing).toEqual({ status: "skipped", reason: "unreadable" });
  expect(g.openSend).toHaveBeenCalledOnce();
});
it("planner uses explicit Claude models and stronger OpenAI only after refusal, charging both attempts", async () => {
  const f = setup(plan);
  const planner = createResearchPlanner(f.deps);
  const result = await planner.plan(source, "fixture-account");
  expect(result.planning.status).toBe("planned");
  expect(result.model).toBe("fixture-openai");
  expect(result.costUsd).toBeCloseTo(0.016 + 0.022);
  expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(result.costUsd);
  expect(f.send).toHaveBeenCalledOnce();
  const body = f.send.mock.calls[0] as unknown as [Anthropic.Beta.MessageCreateParamsNonStreaming];
  expect(body[0].model).toBe("fixture-claude-one");
  expect(body[0].fallbacks).toEqual([{ model: "fixture-claude-two", max_tokens: 8000, output_config: { effort: "medium" } }]);
  expect(body[0].output_config?.effort).toBe("high");
  expect(f.openSend).toHaveBeenCalledOnce();
});
it("reviewer uses the same list, preserves once-per-question and charges its existing state", async () => {
  const f = setup(review);
  const reviewer = createResearchReviewer(f.deps);
  const given = { asked: source.asked, researchTarget: source.researchTarget, answer: source.quickAnswer, callerModel: source.callerModel };
  const result = await reviewer.review(given, "fixture-account");
  expect(result.reviewing.status).toBe("reviewed");
  expect(result.model).toBe("fixture-openai");
  expect(JSON.parse(f.files.get("/fixture/review-state")!).spent_usd).toBeCloseTo(result.costUsd);
  expect((await reviewer.review(given, "fixture-account")).reviewing).toEqual({ status: "skipped", reason: "given_before" });
  expect(f.openSend).toHaveBeenCalledOnce();
});
it("off, unknown caller, malformed list, or misplaced provider never dispatches OpenAI", async () => {
  for (const mode of ["off", "unknown", "misplaced", "off-misplaced", "broken", "swapped"] as const) {
    const f = setup(plan, mode !== "off" && mode !== "off-misplaced");
    if (mode === "misplaced" || mode === "off-misplaced") f.files.set("/fixture/list", JSON.stringify({ ...policy(), chain: ["fixture-openai", "fixture-claude-one"] }));
    if (mode === "broken") f.files.set("/fixture/list", "{}");
    if (mode === "swapped") f.files.set("/fixture/openai", fakeA);
    const planner = createResearchPlanner(f.deps);
    const result = await planner.plan(mode === "unknown" ? { ...source, callerModel: undefined } : source, "fixture-account");
    expect(result.planning.status).toBe("skipped");
    expect(f.openSend).not.toHaveBeenCalled();
    if (mode === "misplaced" || mode === "off-misplaced" || mode === "broken") expect(f.send).not.toHaveBeenCalled();
    if (mode === "off" || mode === "unknown") {
      expect(f.send).toHaveBeenCalledOnce();
      expect(f.readFile.mock.calls.some(([path]) => path === "/fixture/openai")).toBe(false);
    }
  }
});
it("a successful first provider steps down to nobody and refunds the unused estimated hold", async () => {
  const f = setup(plan);
  f.send.mockImplementation(async () => {
    expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(2.68);
    return claude("end_turn", plan);
  });
  const result = await createResearchPlanner(f.deps).plan(source, "fixture-account");
  expect(result.planning.status).toBe("planned");
  expect(result.costUsd).toBeCloseTo(0.016);
  expect(f.openSend).not.toHaveBeenCalled();
  expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(0.016);
});
it("new disclosure names possible recipients only under separate switches", () => {
  expect(paidModelNotice("plan", {})).toBe("");
  for (const kind of ["plan", "review", "additions"] as const) {
    const first = paidModelNotice(kind, { ASKRIGOR_PAID_MODEL_LIST: "on" });
    const both = paidModelNotice(kind, { ASKRIGOR_PAID_MODEL_LIST: "on", ASKRIGOR_PAID_OPENAI_FALLBACK: "on" });
    expect(first).toContain("Anthropic may keep it under its own privacy terms.");
    expect(first).not.toContain("OpenAI");
    expect(both).toContain("OpenAI may keep it under its own privacy terms.");
    for (const notice of [first, both]) expect(notice).not.toMatch(/30 days|zero retention|Opus|GPT-\d|Claude/i);
  }
});
it("paid notices distinguish additions from the learning-history bundle", () => {
  const env = { ASKRIGOR_PAID_MODEL_LIST: "on", ASKRIGOR_PAID_OPENAI_FALLBACK: "on" };
  expect(paidModelNotice("plan", env)).toContain("any enabled learning history");
  expect(paidModelNotice("additions", env)).toContain("framing and checked plan");
  expect(paidModelNotice("additions", env)).not.toContain("learning history");
  expect(paidModelNotice("review", env)).not.toContain("learning history");
});
it("the paid planner and review privacy map names both account records", () => {
  const map = readFileSync(new URL("../docs/privacy-data-map.md", import.meta.url), "utf8");
  for (const action of ["planning call", "review of a draft answer"]) {
    const row = map.split("\n").find(line => line.startsWith("| AskRigor's own " + action + " on "));
    expect(row).toContain("If the account enables the full call log, the private research record, or both, the original input follows the retention rules of each enabled record.");
  }
});
it("live-path fake provider errors, empty/cut-off and foreign-language non-refusals do not cross companies", async () => {
  const messages = [claude("max_tokens", plan), claude("end_turn", "Je ne peux pas répondre."),
    { ...claude("end_turn", plan), content: [] }];
  for (const message of messages) {
    const f = setup(plan);
    f.send.mockResolvedValue(message);
    expect((await createResearchPlanner(f.deps).plan(source, "fixture-account")).planning.status).toBe("skipped");
    expect(f.openSend).not.toHaveBeenCalled();
  }
  const fail = setup(plan);
  fail.send.mockRejectedValue(new Error("invented error with private fixture question and " + fakeA));
  expect((await createResearchPlanner(fail.deps).plan(source, "fixture-account")).planning).toEqual({ status: "skipped", reason: "error" });
  expect(fail.openSend).not.toHaveBeenCalled();
  expect(JSON.stringify(fail.log.mock.calls).includes(fakeA)).toBe(false);
  expect(JSON.stringify(fail.log.mock.calls).includes("private fixture question")).toBe(false);
  const timeout = setup(plan);
  Object.assign(timeout.env, { ASKRIGOR_RESEARCH_PLANNER_TIMEOUT_SECONDS: "0.01" });
  timeout.send.mockImplementation(async () => new Promise<Anthropic.Beta.BetaMessage>(() => {}));
  expect((await createResearchPlanner(timeout.deps).plan(source, "fixture-account")).planning).toEqual({ status: "skipped", reason: "timeout" });
  expect(timeout.openSend).not.toHaveBeenCalled();
});

it("list-mode planner, additions and reviewer cannot send or bootstrap zero spend from absent or malformed state", async () => {
  const given = { asked: source.asked, researchTarget: source.researchTarget, answer: source.quickAnswer, callerModel: source.callerModel };
  const paths = ["/fixture/planner-state", "/fixture/review-state"];
  for (const bad of [undefined, "{malformed", JSON.stringify({ schema_version: 1, utc_day: "2027-01-01", spent_usd: 0, account_calls: {} })]) {
    const f = setup(plan);
    for (const path of paths) {
      if (bad === undefined) f.files.delete(path);
      else f.files.set(path, bad);
    }
    const planner = createResearchPlanner(f.deps);
    const reviewer = createResearchReviewer(f.deps);
    expect((await planner.plan(source, "fixture-account")).planning).toEqual({ status: "skipped", reason: "daily_budget" });
    expect((await planner.addToPlan!(source, researchPlanOf(plan, 1)!, "fixture-account")).adding).toEqual({ status: "skipped", reason: "daily_budget" });
    expect((await reviewer.review(given, "fixture-account")).reviewing).toEqual({ status: "skipped", reason: "daily_budget" });
    expect(f.send).not.toHaveBeenCalled();
    expect(f.openSend).not.toHaveBeenCalled();
    for (const path of paths) expect(f.files.get(path)).toBe(bad);
    expect(f.log.mock.calls.filter(([category]) => category === "paid_spend_state_unavailable")).toHaveLength(2);
  }
});

it("a recommended but overloaded fallback, or missing iteration, never permits another company", async () => {
  for (const mode of ["overloaded", "absent-iteration"] as const) {
    const f = setup(plan);
    const message = claude("refusal", {});
    const partial = { ...message, usage: { ...message.usage, iterations: message.usage.iterations?.slice(0, 1) },
      stop_details: mode === "overloaded" ? { recommended_model: "fixture-claude-two" } : null } as Anthropic.Beta.BetaMessage;
    f.send.mockResolvedValue(partial);
    expect((await createResearchPlanner(f.deps).plan(source, "fixture-account")).planning.status).toBe("skipped");
    expect(f.send).toHaveBeenCalledOnce();
    expect(f.openSend).not.toHaveBeenCalled();
  }
});

it("both dossier readings refuse absent, malformed, or unwritable list-mode spend state", async () => {
  for (const bad of ["missing", "invalid", "unwritable"] as const) {
    const f = setup(plan);
    if (bad === "missing") f.files.delete("/fixture/planner-state");
    if (bad === "invalid") f.files.set("/fixture/planner-state", "{}");
    const planner = createResearchPlanner({ ...f.deps, ...(bad === "unwritable" ?
      { writeFile: () => { throw Error("fixture disk failure"); } } : {}) });
    expect(await planner.readDossierPrivacy!([{ path: "question", text: "Invented cube question" }]))
      .toEqual({ status: "unavailable", reason: "daily_budget" });
    expect(await planner.readDossierConflicts!("{}")).toEqual({ status: "unavailable", reason: "daily_budget" });
    expect(f.send).not.toHaveBeenCalled();
    expect(f.openSend).not.toHaveBeenCalled();
  }
});
it("the real planner state file retains the outstanding hold across a reconstructed planner", async () => {
  const f = setup(plan);
  const dir = mkdtempSync(join(tmpdir(), "paid-fixture-"));
  const path = join(dir, "state.json");
  try {
    writeFileSync(path, f.files.get("/fixture/planner-state")!);
    const { writeFile: _mockWrite, ...rest } = f.deps;
    const deps = { ...rest, env: { ...f.env, ASKRIGOR_RESEARCH_PLANNER_STATE_FILE: path },
      readFile: (name: string) => name === path ? readFileSync(path, "utf8") : f.readFile(name) };
    f.send.mockImplementation(async () => {
      // Two Claude holds ($0.5 + $0.48 + $0.02 each), one OpenAI ($0.5 + $0.16 + $0.02).
      expect(JSON.parse(readFileSync(path, "utf8")).spent_usd).toBeCloseTo(2.68);
      const restarted = createResearchPlanner(deps);
      expect((await restarted.plan({ ...source, asked: "A different cube question" }, "other-account")).planning)
        .toEqual({ status: "skipped", reason: "daily_budget" });
      return claude("end_turn", plan);
    });
    expect((await createResearchPlanner(deps).plan(source, "fixture-account")).planning.status).toBe("planned");
    expect(f.send).toHaveBeenCalledOnce();
    expect(JSON.parse(readFileSync(path, "utf8")).spent_usd).toBeCloseTo(0.016);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it("a listed light plan still supplies its lane when the final check's target is reworded", async () => {
  const f = setup(plan);
  f.send.mockResolvedValue(claude("end_turn", { ...plan, lane: "light" }));
  const planner = createResearchPlanner(f.deps);
  expect((await planner.plan(source, "fixture-account")).planning).toMatchObject({ status: "planned", plan: { lane: "light" } });
  expect(await planner.lane(source.asked, "fixture-account", "Reworded target about faces")).toBe("light");
  expect(await planner.lane(source.asked, "other-account", "Reworded target about faces")).toBeUndefined();
  expect(f.send).toHaveBeenCalledOnce();
  expect(f.openSend).not.toHaveBeenCalled();
});

it("definite HTTP errors release the real hold; connection loss and timeout retain the attempted share", async () => {
  for (const status of [400, 401, 429, 499, 503, 529]) {
    const f = setup(plan);
    f.send.mockImplementation(async () => {
      expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(2.68);
      throw new Anthropic.APIError(status, undefined, "fixture rejection", undefined);
    });
    expect((await createResearchPlanner(f.deps).plan(source, "fixture-account")).costUsd).toBe(0);
    expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBe(0);
    expect(f.openSend).not.toHaveBeenCalled();
    const g = setup(plan);
    g.openSend.mockImplementation(async () => new Response("", { status }));
    expect((await createResearchPlanner(g.deps).plan(source, "fixture-account")).costUsd).toBeCloseTo(0.016);
    expect(JSON.parse(g.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(0.016);
  }
  for (const status of [500, 501, 502, 504, 520, 530, 599]) {
    const f = setup(plan);
    f.send.mockImplementation(async () => { throw new Anthropic.APIError(status, undefined, "fixture server error", undefined); });
    expect((await createResearchPlanner(f.deps).plan(source, "fixture-account")).costUsd).toBeCloseTo(2);
    expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(2);
    expect(f.openSend).not.toHaveBeenCalled();
    const g = setup(plan);
    g.openSend.mockResolvedValue(new Response("", { status }));
    expect((await createResearchPlanner(g.deps).plan(source, "fixture-account")).costUsd).toBeCloseTo(0.016 + 0.68);
    expect(JSON.parse(g.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(0.016 + 0.68);
  }
  for (const mode of ["connection", "timeout"] as const) {
    const f = setup(plan);
    Object.assign(f.env, { ASKRIGOR_RESEARCH_PLANNER_TIMEOUT_SECONDS: "0.01" });
    f.send.mockImplementation(async () => {
      expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(2.68);
      if (mode === "connection") throw Error("fixture disconnect");
      return new Promise<Anthropic.Beta.BetaMessage>(() => {});
    });
    expect((await createResearchPlanner(f.deps).plan(source, "fixture-account")).costUsd).toBeCloseTo(2);
    expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(2);
    expect(f.openSend).not.toHaveBeenCalled();
  }
});

it("an unlisted answering model settles at the server ceiling rather than the lower file ceiling", async () => {
  const f = setup(plan);
  f.send.mockResolvedValue({ ...claude("end_turn", plan), model: "unlisted-fixture" });
  expect((await createResearchPlanner(f.deps).plan(source, "fixture-account")).costUsd).toBeCloseTo(0.035);
  expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(0.035);
  const g = setup(plan);
  g.openSend.mockImplementation(async () => {
    const body = await open(plan).json();
    return new Response(JSON.stringify({ ...body, model: "unlisted-second-fixture" }));
  });
  expect((await createResearchPlanner(g.deps).plan(source, "fixture-account")).costUsd).toBeCloseTo(0.066);
  expect(JSON.parse(g.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(0.066);
});

it("a backwards midnight correction retains spending in both lanes, with the list on or off", async () => {
  for (const listed of ["on", "off"]) {
    const f = setup(plan, false);
    Object.assign(f.env, { ASKRIGOR_PAID_MODEL_LIST: listed });
    let clock = time;
    const deps = { ...f.deps, now: () => clock };
    const planner = createResearchPlanner(deps);
    const reviewer = createResearchReviewer(deps);
    clock += 86_400_000;
    f.send.mockResolvedValue(claude("end_turn", plan));
    const first = await planner.plan(source, "fixture-account");
    f.send.mockResolvedValue(claude("end_turn", review));
    const given = { asked: source.asked, researchTarget: source.researchTarget, answer: source.quickAnswer };
    const firstReview = await reviewer.review(given, "fixture-account");
    expect(first.costUsd).toBeGreaterThan(0);
    expect(firstReview.costUsd).toBeGreaterThan(0);
    clock -= 86_400_000;
    f.send.mockResolvedValue(claude("end_turn", plan));
    const second = await planner.plan({ ...source, asked: "Different words about the cube" }, "other-account");
    f.send.mockResolvedValue(claude("end_turn", review));
    const secondReview = await reviewer.review({ ...given, asked: "Different words about the cube" }, "other-account");
    for (const [path, total] of [
      ["/fixture/planner-state", first.costUsd + second.costUsd],
      ["/fixture/review-state", firstReview.costUsd + secondReview.costUsd],
    ] as const) {
      const state = JSON.parse(f.files.get(path)!);
      expect(state.utc_day).toBe("2026-12-24");
      expect(state.spent_usd).toBeCloseTo(total);
      expect(Object.keys(state.account_calls)).toHaveLength(2);
    }
  }
});

it("intrinsically unaffordable chains log once, not as merely depleted daily spend", async () => {
  const f = setup(plan);
  Object.assign(f.env, { ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD: "1" });
  const planner = createResearchPlanner(f.deps);
  for (const account of ["first", "second"]) {
    expect((await planner.plan(source, account)).planning).toEqual({ status: "skipped", reason: "daily_budget" });
  }
  expect(f.log.mock.calls.filter(([category]) => category === "model_list_hold_exceeds_cap_planner")).toHaveLength(1);
  expect(f.send).not.toHaveBeenCalled();
  expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBe(0);
});

it("list review honours its own provider file and workspace, with collision refusal", async () => {
  const f = setup(review);
  const workspace = "wrkspc_" + "a".repeat(24);
  Object.assign(f.env, { ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE: "/fixture/reviewer-provider",
    ASKRIGOR_RESEARCH_REVIEWER_WORKSPACE_ID: workspace });
  f.files.set("/fixture/reviewer-provider", fakeA);
  const client = vi.fn((settings: { apiKey: string; workspaceId?: string }) => {
    expect(settings.workspaceId).toBe(workspace);
    return f.deps.client(settings);
  });
  f.send.mockResolvedValue(claude("end_turn", review));
  const given = { asked: source.asked, researchTarget: source.researchTarget, answer: source.quickAnswer };
  expect((await createResearchReviewer({ ...f.deps, client }).review(given, "fixture-account")).reviewing.status).toBe("reviewed");
  expect(client).toHaveBeenCalledOnce();
  expect(f.readFile.mock.calls.some(([path]) => path === "/fixture/reviewer-provider")).toBe(true);
  expect(f.readFile.mock.calls.some(([path]) => path === "/fixture/anthropic")).toBe(false);
  const g = setup(review);
  Object.assign(g.env, { ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE: "/fixture/openai" });
  expect(createResearchReviewer(g.deps).enabled).toBe(false);
  expect(g.log).toHaveBeenCalledWith("paid_provider_files_invalid");
  expect(g.send).not.toHaveBeenCalled();
});

it("the same words cost no second plan within the hour after caller declaration or list change", async () => {
  const f = setup(plan);
  f.send.mockResolvedValue(claude("end_turn", plan));
  let clock = time;
  const planner = createResearchPlanner({ ...f.deps, now: () => clock });
  const first = await planner.plan(source, "fixture-account");
  expect(first.planning.status).toBe("planned");
  expect(first.costUsd).toBeCloseTo(0.016);
  f.files.set("/fixture/list", JSON.stringify({ ...policy(), benchmark: "invented-test-v2" }));
  for (const callerModel of [undefined, { model: "unknown", effort: "high" }]) {
    const again = await planner.plan({ ...source, callerModel, researchTarget: "Corrected cube target" }, "fixture-account");
    expect(again).toMatchObject({ cached: true, costUsd: 0, planning: { status: "planned" } });
  }
  expect(f.send).toHaveBeenCalledOnce();
  expect(f.openSend).not.toHaveBeenCalled();
  expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(0.016);
  clock += 60 * 60_000 + 1;
  expect((await planner.plan(source, "fixture-account")).cached).toBe(false);
  expect(f.send).toHaveBeenCalledTimes(2);
  expect(JSON.parse(f.files.get("/fixture/planner-state")!).spent_usd).toBeCloseTo(0.032);
});

it("list mode keeps dossier-only readings on one durable planner cap while planning is off", async () => {
  const f = setup(plan);
  Object.assign(f.env, { ASKRIGOR_RESEARCH_PLANNER: "off", ASKRIGOR_DOSSIER_PRIVACY_READING: "on",
    ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD: "1.5" });
  // The dossier-only path should not depend on availability of the separate planning list or second adapter.
  f.files.delete("/fixture/list");
  f.files.delete("/fixture/openai");
  const initial = { schema_version: 1, utc_day: DAY, spent_usd: 0.4, account_calls: {} };
  f.files.set("/fixture/planner-state", JSON.stringify(initial));
  const reviewState = f.files.get("/fixture/review-state");
  const planner = createResearchPlanner(f.deps);
  expect(Object.keys(planner).sort()).toEqual(
    ["dailyCapUsd", "enabled", "lane", "plan", "readDossierConflicts", "readDossierPrivacy"]);
  expect(planner.enabled).toBe(false);
  expect(planner.dailyCapUsd).toBe(1.5);
  expect(capsBesideTheReviewUsd({ enabled: true, dailyCapUsd: 1 }, planner)).toBe(2.5);
  expect((await planner.plan(source, "fixture-account")).planning).toEqual({ status: "skipped", reason: "off" });
  expect(await planner.lane(source.asked, "fixture-account", source.researchTarget)).toBeUndefined();
  expect(f.send).not.toHaveBeenCalled();
  expect(f.files.get("/fixture/planner-state")).toBe(JSON.stringify(initial));
  const reply = (data: unknown) => ({ ...claude("end_turn", data), model: DOSSIER_PRIVACY_READING_MODEL,
    usage: { input_tokens: 1000, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } }) as Anthropic.Beta.BetaMessage;
  const spend = () => JSON.parse(f.files.get("/fixture/planner-state")!);
  f.send.mockImplementationOnce(async () => {
    expect(spend().spent_usd).toBeCloseTo(0.41); // $0.01 privacy hold
    return reply({ decision: "pass", reason: "none", path: "" });
  }).mockImplementationOnce(async () => {
    expect(spend().spent_usd).toBeCloseTo(0.42015); // $0.02 conflict hold after settling $0.00015
    return reply({ conflicts: [] });
  });
  const privacy = dossierPrivacyReaderOf({ dossierPrivacyReading: true, researchPlanner: planner })!;
  expect(await privacy([{ path: "question", text: "Invented cube question" }])).toEqual({ status: "pass" });
  expect(spend().spent_usd).toBeCloseTo(0.40015);
  expect(await planner.readDossierConflicts!("{}")).toEqual({ status: "reply", reply: { conflicts: [] } });
  expect(spend().spent_usd).toBeCloseTo(0.40030);
  expect(spend().account_calls).toEqual({});
  expect(f.files.get("/fixture/review-state")).toBe(reviewState);
  expect(f.send).toHaveBeenCalledTimes(2);
  expect(f.openSend).not.toHaveBeenCalled();
  for (const args of f.send.mock.calls) expect((args as unknown as [Anthropic.Beta.MessageCreateParamsNonStreaming])[0].model)
    .toBe(DOSSIER_PRIVACY_READING_MODEL);
});

it("dossier-only list mode refuses invalid or unwritable state and both-off initializes no client", async () => {
  for (const bad of ["missing", "invalid", "unwritable"] as const) {
    const f = setup(plan);
    Object.assign(f.env, { ASKRIGOR_RESEARCH_PLANNER: "off", ASKRIGOR_DOSSIER_PRIVACY_READING: "on" });
    if (bad === "missing") f.files.delete("/fixture/planner-state");
    if (bad === "invalid") f.files.set("/fixture/planner-state", "{}");
    const planner = createResearchPlanner({ ...f.deps, ...(bad === "unwritable" ?
      { writeFile: () => { throw Error("fixture disk failure"); } } : {}) });
    expect(await planner.readDossierPrivacy!([{ path: "question", text: "Invented cube question" }]))
      .toEqual({ status: "unavailable", reason: "daily_budget" });
    expect(await planner.readDossierConflicts!("{}")).toEqual({ status: "unavailable", reason: "daily_budget" });
    expect(f.send).not.toHaveBeenCalled();
    expect(f.openSend).not.toHaveBeenCalled();
  }
  const f = setup(plan);
  Object.assign(f.env, { ASKRIGOR_RESEARCH_PLANNER: "off", ASKRIGOR_DOSSIER_PRIVACY_READING: "off" });
  const client = vi.fn(f.deps.client);
  const off = createResearchPlanner({ ...f.deps, client });
  expect(Object.keys(off).sort()).toEqual(["enabled", "lane", "plan"]);
  expect(capsBesideTheReviewUsd({ enabled: true, dailyCapUsd: 1 }, off)).toBe(1);
  expect(client).not.toHaveBeenCalled();
  expect(f.readFile).not.toHaveBeenCalled();
});

it("a single listed Claude refusal without iterations cannot send to the second company", async () => {
  const f = setup(plan);
  f.files.set("/fixture/list", JSON.stringify({ ...policy(), chain: ["fixture-claude-one", "fixture-openai"] }));
  const message = claude("refusal", {});
  f.send.mockResolvedValue({ ...message, model: "fixture-claude-one",
    usage: { ...message.usage, iterations: undefined } });
  const result = await createResearchPlanner(f.deps).plan(source, "fixture-account");
  expect(result.planning).toEqual({ status: "skipped", reason: "refusal" });
  expect(result.costUsd).toBeCloseTo(0.016);
  expect(f.send).toHaveBeenCalledOnce();
  expect(f.openSend).not.toHaveBeenCalled();
});
