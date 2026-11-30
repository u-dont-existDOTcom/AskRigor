import { once } from "node:events";
import { createServer } from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createClaudeProvider } from "../apps/research-mcp/src/claude-provider.js";
import { DOSSIER_CONFLICT_READING_MODEL } from "../apps/research-mcp/src/findings/dossier-conflict-reading.js";
import { createMeaningJudge, type MeaningJudgeBundle } from "../apps/research-mcp/src/meaning-judge.js";
import { createResearchPlanner } from "../apps/research-mcp/src/research-planner.js";
import { createResearchReviewer } from "../apps/research-mcp/src/research-reviewer.js";

const MODEL = "claude-opus-5-5";
const VENICE_KEY = "synthetic-venice-test-key-never-logged";
const ANTHROPIC_KEY = "synthetic-anthropic-test-key-never-logged";
const NOW = Date.parse("2026-11-30T12:00:00Z");
const BUNDLE: MeaningJudgeBundle = {
  answer: "A synthetic answer.", card: null, comments_read: false, key_sources: [],
  comparison: [], limits: [], source_lines: [], significance_mentions: [],
};
const JUDGMENT = { youtube_comments: [], comparison: [], limits: [], standalone: [] };
type Body = Record<string, unknown>;
let veniceStatus: number;
let anthropicStatus: number;
let funding: { USD: number; DIEM: number };
let requestedCost: number;
let replyModel: string | undefined;
let replyText: string | undefined;
let finishReason: string;
let time: number;
let requests: Array<{ path: string; body: Body; authorization?: string }>;
let origin: string;

const server = createServer(async (request, response) => {
  const path = request.url!;
  let payload = "";
  for await (const chunk of request) payload += String(chunk);
  const body: Body = payload === "" ? {} : JSON.parse(payload);
  requests.push({ path, body, authorization: request.headers.authorization });
  response.setHeader("Content-Type", "application/json");
  const send = (status: number, json: unknown) => {
    response.statusCode = status;
    response.end(JSON.stringify(json));
  };
  if (path === "/api/v1/models") return send(200, { data: [MODEL, DOSSIER_CONFLICT_READING_MODEL].map((id) => ({
    id, model_spec: { pricing: { input: { diem: 4 }, output: { diem: 20 } } },
  })) });
  if (path === "/api/v1/api_keys/rate_limits") {
    const tomorrow = new Date(time + 86_400_000).toISOString().slice(0, 10);
    return send(200, { data: { accessPermitted: true, balances: funding, nextEpochBegins: `${tomorrow}T00:00:00Z` } });
  }
  if (path === "/api/v1/chat/completions") {
    if (veniceStatus !== 200) return send(veniceStatus, { error: VENICE_KEY });
    return send(200, { model: replyModel ?? body.model, cost: { diem: requestedCost, usd: 0 },
      choices: [{ finish_reason: finishReason,
        message: { content: replyText ?? JSON.stringify(body.model === MODEL ? JUDGMENT : { conflicts: [] }) } }],
      usage: { prompt_tokens: 100, completion_tokens: 50 },
    });
  }
  if (path === "/v1/messages" || path === "/v1/messages?beta=true") {
    if (anthropicStatus !== 200) return send(anthropicStatus, { error: { message: ANTHROPIC_KEY } });
    return send(200, { model: body.model, stop_reason: "end_turn", usage: { input_tokens: 1_000, output_tokens: 100 },
      content: [{ type: "text", text: JSON.stringify(JUDGMENT), citations: null }] });
  }
  send(404, {});
});

beforeEach(async () => {
  requests = [];
  veniceStatus = 200;
  anthropicStatus = 200;
  funding = { USD: 0, DIEM: 5 };
  requestedCost = 0.01;
  replyModel = undefined;
  replyText = undefined;
  finishReason = "stop";
  time = NOW;
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a loopback address");
  origin = `http://127.0.0.1:${address.port}`;
});
afterEach(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

function fixture(extra: NodeJS.ProcessEnv = {}) {
  const env = { ASKRIGOR_VENICE_API_KEY: VENICE_KEY, ...extra };
  const log = vi.fn();
  const failure = vi.fn();
  const claudeProvider = createClaudeProvider({ env, now: () => time, log, fetcher: (input, options) => {
    const url = new URL(String(input));
    if (url.origin !== "https://api.venice.ai") throw new Error("Unexpected provider origin");
    return fetch(origin + url.pathname, options);
  } });
  const client = ({ apiKey }: { apiKey: string }) => new Anthropic({
    apiKey, baseURL: origin, logLevel: "off", openTelemetry: false, maxRetries: 0,
  });
  return { env, log, failure, claudeProvider, client, now: () => time, readFile: () => ANTHROPIC_KEY };
}

const veniceCalls = () => requests.filter(({ path }) => path === "/api/v1/chat/completions");
const anthropicCalls = () => requests.filter(({ path }) => path.startsWith("/v1/messages"));
const judgeFrom = (dependencies = fixture()) => createMeaningJudge({
  ...dependencies,
  log: dependencies.failure,
  env: { ...dependencies.env, ASKRIGOR_MEANING_JUDGE: "on", ASKRIGOR_MEANING_JUDGE_KEY_FILE: "test-key",
    ASKRIGOR_MEANING_JUDGE_DAILY_CAP_USD: "0.004" },
});

describe("Venice-first Claude calls", () => {
  it("keeps the same model, prompt and JSON schema when Venice runs out of credit and Anthropic answers", async () => {
    const dependencies = fixture();
    const judge = judgeFrom(dependencies);
    expect(await judge.judge(BUNDLE)).toMatchObject({ judgment: { status: "ran" }, costUsd: requestedCost });
    expect(anthropicCalls()).toHaveLength(0);
    veniceStatus = 402;
    expect(await judge.judge({ ...BUNDLE, comments_read: true })).toMatchObject({
      judgment: { status: "ran" }, costUsd: 0.006,
    });
    const [secondVenice] = veniceCalls().slice(1);
    const [anthropic] = anthropicCalls();
    const direct = anthropic!.body as { system?: Array<{ text: string }>; messages?: unknown[]; model?: string;
      max_tokens?: number; output_config?: { effort?: string; format?: { schema?: unknown } } };
    expect(secondVenice!.body).toMatchObject({
      model: direct.model,
      max_completion_tokens: direct.max_tokens,
      messages: [{ role: "system", content: direct.system![0]!.text }, ...direct.messages!],
      reasoning_effort: direct.output_config!.effort,
      response_format: { json_schema: { schema: direct.output_config!.format!.schema } },
      venice_parameters: { include_venice_system_prompt: false },
    });
    expect(secondVenice!.authorization).toBe(`Bearer ${VENICE_KEY}`);
    expect(anthropic!.authorization).toBe(`Bearer ${ANTHROPIC_KEY}`);
    expect(dependencies.log.mock.calls.flat()).toMatchObject([
      { provider: "venice", requested_model: MODEL, served_model: MODEL, cost_usd: requestedCost, outcome: "answered" },
      { provider: "venice", served_model: null, cost_usd: 0, outcome: "failed" },
      { provider: "anthropic", requested_model: MODEL, served_model: MODEL, cost_usd: 0.006, venice_bypass: "credit" },
    ]);
    // Only the Anthropic answer consumed its budget. Venice can still answer after that budget is exhausted.
    expect((await judge.judge({ ...BUNDLE, limits: [{ number: 1, text: "New limit." }] })).judgment)
      .toMatchObject({ status: "skipped", reason: "daily_budget" });
    veniceStatus = 200;
    expect((await judge.judge({ ...BUNDLE, limits: [{ number: 1, text: "A second limit." }] })).judgment.status).toBe("ran");
    expect(anthropicCalls()).toHaveLength(1);
  });

  it("uses the existing failed-call result when both providers are down and never logs their error bodies", async () => {
    const dependencies = fixture();
    veniceStatus = 503;
    anthropicStatus = 529;
    expect((await judgeFrom(dependencies).judge(BUNDLE)).judgment).toEqual({ status: "skipped", reason: "error" });
    expect(dependencies.log.mock.calls.flat()).toMatchObject([
      { provider: "venice", outcome: "failed", cost_usd: null },
      { provider: "anthropic", outcome: "failed", cost_usd: null, venice_bypass: "unavailable" },
    ]);
    expect(JSON.stringify([dependencies.log.mock.calls, dependencies.failure.mock.calls])).not.toMatch(/synthetic-.*-key/);
  });

  it("does not route around a refusal or use a different model, and rejects a reply containing the key", async () => {
    const dependencies = fixture();
    finishReason = "content_filter";
    expect((await judgeFrom(dependencies).judge(BUNDLE)).judgment).toMatchObject({ status: "skipped", reason: "refusal" });
    finishReason = "stop";
    replyModel = "claude-sonnet-5-5";
    expect((await judgeFrom(dependencies).judge(BUNDLE)).judgment.status).toBe("skipped");
    expect(dependencies.log.mock.calls.flat().at(-1)).toMatchObject({
      requested_model: MODEL, served_model: replyModel, outcome: "unreadable", cost_usd: requestedCost,
    });
    replyModel = undefined;
    replyText = VENICE_KEY;
    const call = await judgeFrom(dependencies).judge(BUNDLE);
    expect(call.judgment.status).toBe("skipped");
    expect(JSON.stringify([call, dependencies.log.mock.calls])).not.toContain(VENICE_KEY);
    expect(anthropicCalls()).toHaveLength(0);
  });

  it("keeps the configured cap across calls sharing the route and uses the new credit day after reset", async () => {
    const dependencies = fixture({ ASKRIGOR_VENICE_DAILY_CAP_USD: "0.5" });
    requestedCost = 0.3;
    expect((await judgeFrom(dependencies).judge(BUNDLE)).costUsd).toBe(0.3);
    expect((await judgeFrom(dependencies).judge(BUNDLE)).costUsd).toBe(0.006);
    expect(dependencies.log.mock.calls.flat().at(-1)).toMatchObject({ provider: "anthropic", venice_bypass: "budget" });
    time += 86_400_000;
    expect((await judgeFrom(dependencies).judge(BUNDLE)).costUsd).toBe(0.3);
    expect(veniceCalls()).toHaveLength(2);
    funding = { DIEM: 5, USD: 1 };
    expect((await judgeFrom(dependencies).judge(BUNDLE)).costUsd).toBe(0.006);
    expect(veniceCalls()).toHaveLength(2);
  });

  it("reserves planner money only for Anthropic, and keeps existing hosted search on the planner and reviewer", async () => {
    const dependencies = fixture();
    const planner = createResearchPlanner({ ...dependencies, log: dependencies.failure, env: {
      ...dependencies.env, ASKRIGOR_RESEARCH_PLANNER: "on", ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "test-key",
      ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD: "0",
    } });
    expect(await planner.readDossierConflicts!("synthetic comparison", true)).toMatchObject({
      status: "reply", reply: { conflicts: [] },
    });
    expect(await planner.readDossierConflicts!("synthetic comparison", false)).toEqual({
      status: "unavailable", reason: "daily_budget",
    });
    veniceStatus = 429;
    expect(await planner.readDossierConflicts!("synthetic comparison", true)).toEqual({
      status: "unavailable", reason: "daily_budget",
    });
    expect(anthropicCalls()).toHaveLength(0);

    const plannerWithBudget = createResearchPlanner({ ...dependencies, log: dependencies.failure, env: {
      ...dependencies.env, ASKRIGOR_RESEARCH_PLANNER: "on", ASKRIGOR_RESEARCH_PLANNER_KEY_FILE: "test-key",
      ASKRIGOR_RESEARCH_PLANNER_ACCOUNT_DAILY_CALLS: "1",
    } });
    const reviewer = createResearchReviewer({ ...dependencies, log: dependencies.failure, env: {
      ...dependencies.env, ASKRIGOR_RESEARCH_REVIEWER: "on", ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE: "test-key",
      ASKRIGOR_RESEARCH_REVIEWER_ACCOUNT_DAILY_CALLS: "1",
    } });
    const source = { researchTarget: "synthetic target", answer: "synthetic answer", quickAnswer: "synthetic answer",
      claims: [] };
    await plannerWithBudget.plan(source, "test-account");
    await reviewer.review(source, "test-account");
    expect(anthropicCalls()).toHaveLength(2);
    expect(anthropicCalls().map(({ body }) => body.tools)).toEqual([0, 1].map(() => [
      expect.objectContaining({ type: "web_search_20260209", name: "web_search" }),
    ]));
    expect((await plannerWithBudget.plan({ ...source, researchTarget: "different target" }, "test-account")).planning)
      .toMatchObject({ status: "skipped", reason: "account_limit" });
    expect((await reviewer.review({ ...source, researchTarget: "different target" }, "test-account")).reviewing)
      .toMatchObject({ status: "skipped", reason: "account_limit" });
    expect(veniceCalls()).toHaveLength(2);
  });
});
