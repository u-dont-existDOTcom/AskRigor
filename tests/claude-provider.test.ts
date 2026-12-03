import { scryptSync } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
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
const VERIFICATION_SALT = Buffer.alloc(16, 1);
const VERIFIED_FINGERPRINT = scryptSync(VENICE_KEY, VERIFICATION_SALT, 32).toString("hex");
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
let modelCapabilities: Body;
let diemCost: number;
let cashCost: number;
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
    id, model_spec: { capabilities: modelCapabilities, pricing: { input: { diem: 4 }, output: { diem: 20 } } },
  })) });
  if (path === "/api/v1/api_keys/rate_limits") {
    const tomorrow = new Date(time + 86_400_000).toISOString().slice(0, 10);
    return send(200, { data: { accessPermitted: true, balances: funding, nextEpochBegins: `${tomorrow}T00:00:00Z` } });
  }
  if (path === "/api/v1/chat/completions") {
    if (veniceStatus !== 200) return send(veniceStatus, { error: VENICE_KEY });
    return send(200, { model: replyModel ?? body.model, cost: { diem: diemCost, usd: cashCost },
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
  modelCapabilities = { supportsResponseSchema: true, supportsReasoningEffort: true };
  diemCost = 0.01;
  cashCost = 0;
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

function verification(diem = 5, overrides: Body = {}) {
  return JSON.stringify({
    keySalt: VERIFICATION_SALT.toString("hex"),
    keyFingerprint: VERIFIED_FINGERPRINT,
    apiKeyType: "INFERENCE",
    limitPeriod: "EPOCH",
    consumptionLimits: { usd: 0, diem },
    ...overrides,
  });
}

function fixture(extra: NodeJS.ProcessEnv = {}) {
  const env = {
    ASKRIGOR_VENICE_API_KEY: VENICE_KEY,
    ASKRIGOR_VENICE_DATA_FLOW_APPROVED: "on",
    ASKRIGOR_VENICE_KEY_VERIFICATION: verification(Number(extra.ASKRIGOR_VENICE_DAILY_CAP_USD ?? 5)),
    ...extra,
  };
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
  it.each(["research_planner", "research_reviewer", "person_reading", "dossier_privacy"] as const)(
    "keeps text-only %s calls on Anthropic even for an owner development account", async (operation) => {
      const dependencies = fixture();
      const body: Anthropic.MessageCreateParamsNonStreaming = {
        model: MODEL, max_tokens: 50, messages: [{ role: "user", content: "Synthetic request." }],
      };
      const client = dependencies.client({ apiKey: ANTHROPIC_KEY });
      const result = await dependencies.claudeProvider.call(body, {
        operation, ownerDev: true, timeoutMs: 5_000, signal: new AbortController().signal,
      }, () => client.messages.create(body), () => 0);
      expect(result.provider).toBe("anthropic");
      expect(requests.map(({ path }) => path)).toEqual(["/v1/messages"]);
      expect(dependencies.log).toHaveBeenCalledWith(expect.objectContaining({ operation, venice_bypass: "scope" }));
    });

  it("requires account eligibility for the meaning judge, even when the same draft was already checked", async () => {
    const dependencies = fixture();
    const judge = judgeFrom(dependencies);
    expect((await judge.judge(BUNDLE, true)).judgment.status).toBe("ran");
    expect(veniceCalls()).toHaveLength(1);
    const requestCount = requests.length;
    expect(await judge.judge(BUNDLE)).toMatchObject({ judgment: { status: "ran" }, cached: false });
    expect(requests.slice(requestCount).map(({ path }) => path)).toEqual(["/v1/messages"]);
  });

  it.each([
    ["structured response support", { supportsReasoningEffort: true }],
    ["reasoning effort support", { supportsResponseSchema: true }],
  ] as const)("uses direct Anthropic when Venice does not advertise %s", async (_label, capabilities) => {
    modelCapabilities = capabilities;
    const dependencies = fixture();
    expect((await judgeFrom(dependencies).judge(BUNDLE, true)).judgment.status).toBe("ran");
    expect(requests.map(({ path }) => path)).toEqual(["/api/v1/models", "/v1/messages"]);
    expect(dependencies.log).toHaveBeenCalledWith(expect.objectContaining({ venice_bypass: "unsupported_request" }));
  });

  it("sends nothing to Venice until the owner approves the data flow, even with a verified key", async () => {
    const dependencies = fixture({ ASKRIGOR_VENICE_DATA_FLOW_APPROVED: undefined });
    expect(await judgeFrom(dependencies).judge(BUNDLE, true)).toMatchObject({ judgment: { status: "ran" } });
    expect(requests.map(({ path }) => path)).toEqual(["/v1/messages"]);
    expect(dependencies.claudeProvider.enabled).toBe(false);
  });

  it.each([
    ["missing key verification", { ASKRIGOR_VENICE_KEY_VERIFICATION: undefined }],
    ["unreadable key verification", { ASKRIGOR_VENICE_KEY_VERIFICATION: "invalid JSON" }],
    ["a missing fingerprint salt", { ASKRIGOR_VENICE_KEY_VERIFICATION: verification(5, { keySalt: "" }) }],
    ["a malformed fingerprint", { ASKRIGOR_VENICE_KEY_VERIFICATION: verification(5, { keyFingerprint: "bad" }) }],
    ["a rotated secret", { ASKRIGOR_VENICE_API_KEY: "different-synthetic-key" }],
    ["an admin key", { ASKRIGOR_VENICE_KEY_VERIFICATION: verification(5, { apiKeyType: "ADMIN" }) }],
    ["a limit that resets monthly", { ASKRIGOR_VENICE_KEY_VERIFICATION: verification(5, { limitPeriod: "MONTH" }) }],
    ["no non-DIEM limit", { ASKRIGOR_VENICE_KEY_VERIFICATION: verification(5, { consumptionLimits: { diem: 5 } }) }],
    ["a positive non-DIEM limit", { ASKRIGOR_VENICE_KEY_VERIFICATION: verification(5, { consumptionLimits: { usd: 1, diem: 5 } }) }],
    ["a provider limit above the configured cap", { ASKRIGOR_VENICE_KEY_VERIFICATION: verification(6) }],
    ["a cap above the owner's decision", { ASKRIGOR_VENICE_DAILY_CAP_USD: "10" }],
  ] as Array<[string, NodeJS.ProcessEnv]>)("does not use Venice with %s", async (_reason, env) => {
    const dependencies = fixture(env);
    expect(await judgeFrom(dependencies).judge(BUNDLE, true)).toMatchObject({ judgment: { status: "ran" } });
    expect(requests.map(({ path }) => path)).toEqual(["/v1/messages"]);
    expect(dependencies.claudeProvider.enabled).toBe(false);
  });

  it("documents both routes, the upstream retention uncertainty, and the ineffective store field", () => {
    const dataMap = readFileSync(new URL("../docs/privacy-data-map.md", import.meta.url), "utf8");
    const map = dataMap.split("## Venice for development accounts")[1]!.split("## Purpose and boundary")[0]!;
    expect(map).toContain("without retaining their content");
    expect(map).toContain("the prompt reaches Anthropic");
    expect(map).toContain("within 30 days");
    expect(map).toContain("Venice’s agreement with Anthropic");
    expect(map).toContain("`store: false`");
    expect(map).toContain("the same prompt can be sent directly to Anthropic");
    expect(map).toContain("missing model capabilities");
    expect(map).toContain("daily credit limit");
    expect(map).toContain("the separately enabled sense-check pilot");
    const senseCheck = dataMap.split("## Sense-check development pilot")[1]!;
    expect(senseCheck).toContain("OpenAI's GPT-6.2 Sol");
    expect(senseCheck).toContain("Venice accepts `store: false` for compatibility and ignores it.");
    expect(senseCheck).toContain("retention and data controls for this Venice relay are unverified");
    expect(senseCheck).toContain("https://developers.openai.com/api/docs/guides/your-data");
    const dossier = dataMap.split("\n").find((line) => line.startsWith("| Research dossier on the public Atlas"));
    expect(dossier).toContain("the Venice route described above");
    expect(dossier).toContain("Later comparisons and other accounts use direct Anthropic");
  });

  it("keeps the same model, prompt and JSON schema when Venice runs out of credit and Anthropic answers", async () => {
    const dependencies = fixture();
    const judge = judgeFrom(dependencies);
    expect(await judge.judge(BUNDLE, true)).toMatchObject({ judgment: { status: "ran" }, costUsd: 0 });
    expect(anthropicCalls()).toHaveLength(0);
    veniceStatus = 402;
    expect(await judge.judge({ ...BUNDLE, comments_read: true }, true)).toMatchObject({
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
    expect(secondVenice!.body).not.toHaveProperty("store");
    expect(secondVenice!.authorization).toBe(`Bearer ${VENICE_KEY}`);
    expect(anthropic!.authorization).toBe(`Bearer ${ANTHROPIC_KEY}`);
    expect(dependencies.log.mock.calls.flat()).toMatchObject([
      { provider: "venice", requested_model: MODEL, served_model: MODEL, cost_diem: diemCost, cost_usd: 0, outcome: "answered" },
      { provider: "venice", served_model: null, cost_diem: 0, cost_usd: 0, outcome: "failed" },
      { provider: "anthropic", requested_model: MODEL, served_model: MODEL, cost_usd: 0.006, venice_bypass: "credit" },
    ]);
    // Only the Anthropic answer consumed its budget. Venice can still answer after that budget is exhausted.
    expect((await judge.judge({ ...BUNDLE, limits: [{ number: 1, text: "New limit." }] }, true)).judgment)
      .toMatchObject({ status: "skipped", reason: "daily_budget" });
    veniceStatus = 200;
    expect((await judge.judge({ ...BUNDLE, limits: [{ number: 1, text: "A second limit." }] }, true)).judgment.status).toBe("ran");
    expect(anthropicCalls()).toHaveLength(1);
  });

  it("uses the existing failed-call result when both providers are down and never logs their error bodies", async () => {
    const dependencies = fixture();
    veniceStatus = 503;
    anthropicStatus = 529;
    expect((await judgeFrom(dependencies).judge(BUNDLE, true)).judgment).toEqual({ status: "skipped", reason: "error" });
    expect(dependencies.log.mock.calls.flat()).toMatchObject([
      { provider: "venice", outcome: "failed", cost_diem: null, cost_usd: null },
      { provider: "anthropic", outcome: "failed", cost_usd: null, venice_bypass: "unavailable" },
    ]);
    expect(JSON.stringify([dependencies.log.mock.calls, dependencies.failure.mock.calls])).not.toMatch(/synthetic-.*-key/);
  });

  it("does not route around a refusal or use a different model, and rejects a reply containing the key", async () => {
    const dependencies = fixture();
    finishReason = "content_filter";
    expect((await judgeFrom(dependencies).judge(BUNDLE, true)).judgment).toMatchObject({ status: "skipped", reason: "refusal" });
    finishReason = "stop";
    replyModel = "claude-sonnet-5-5";
    expect((await judgeFrom(dependencies).judge(BUNDLE, true)).judgment.status).toBe("skipped");
    expect(dependencies.log.mock.calls.flat().at(-1)).toMatchObject({
      requested_model: MODEL, served_model: replyModel, outcome: "unreadable", cost_diem: diemCost, cost_usd: 0,
    });
    replyModel = undefined;
    replyText = VENICE_KEY;
    const call = await judgeFrom(dependencies).judge(BUNDLE, true);
    expect(call.judgment.status).toBe("skipped");
    expect(JSON.stringify([call, dependencies.log.mock.calls])).not.toContain(VENICE_KEY);
    expect(anthropicCalls()).toHaveLength(0);
  });

  it("alerts on a cash charge even when the reply is unusable and stops further Venice requests", async () => {
    const dependencies = fixture();
    cashCost = 0.02;
    replyModel = "claude-unexpected-model";
    const result = await judgeFrom(dependencies).judge(BUNDLE, true);
    expect(result.judgment.status).toBe("skipped");
    expect(anthropicCalls()).toHaveLength(0);
    expect(dependencies.log.mock.calls.flat()).toMatchObject([
      { event: "venice_unexpected_usd_charge", operation: "meaning_judge", usd_charged: 0.02 },
      { provider: "venice", cost_diem: diemCost, cost_usd: 0.02, outcome: "unreadable" },
    ]);
    const requestCount = requests.length;
    time += 86_400_000;
    expect((await judgeFrom(dependencies).judge(BUNDLE, true)).judgment.status).toBe("ran");
    expect(requests.slice(requestCount).map(({ path }) => path)).toEqual(["/v1/messages"]);
  });

  it("keeps the configured cap across calls sharing the route and uses the new credit day after reset", async () => {
    const dependencies = fixture({ ASKRIGOR_VENICE_DAILY_CAP_USD: "0.5" });
    diemCost = 0.3;
    expect((await judgeFrom(dependencies).judge(BUNDLE, true)).costUsd).toBe(0);
    expect(dependencies.log.mock.calls.flat().at(-1)).toMatchObject({ provider: "venice", cost_diem: 0.3 });
    expect((await judgeFrom(dependencies).judge(BUNDLE, true)).costUsd).toBe(0.006);
    expect(dependencies.log.mock.calls.flat().at(-1)).toMatchObject({ provider: "anthropic", venice_bypass: "budget" });
    time += 86_400_000;
    expect((await judgeFrom(dependencies).judge(BUNDLE, true)).costUsd).toBe(0);
    expect(dependencies.log.mock.calls.flat().at(-1)).toMatchObject({ provider: "venice", cost_diem: 0.3 });
    expect(veniceCalls()).toHaveLength(2);
    funding = { DIEM: 5, USD: 1 };
    expect((await judgeFrom(dependencies).judge(BUNDLE, true)).costUsd).toBe(0.006);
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
