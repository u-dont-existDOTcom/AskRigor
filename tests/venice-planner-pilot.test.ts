import type Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RESEARCH_PLANNER_OUTPUT_SCHEMA, type ResearchPlannerClient, type ResearchPlannerSource }
  from "../apps/research-mcp/src/research-planner.js";
import { createResearchReviewer } from "../apps/research-mcp/src/research-reviewer.js";
import { plannerNotUsedSentence } from "../apps/research-mcp/src/research-steering.js";
import { plannerPilot, type FakeEndpoint, type PilotReply } from "./helpers/venice-planner-pilot.js";

const credit = { charge: 4_000, funding: "credit" } as const;
const ambiguous: ResearchPlannerSource = {
  asked: "Why did the factory report more defects after replacing the inspection system?",
  latestMessage: "Separate better detection from a change in actual quality.",
  researchTarget: "An increase in reported defects at an invented factory",
  quickAnswer: "The report could reflect different detection.",
  framing: { likely_question: "What changed the defect count?" },
  claims: [],
  menuHistory: [{ days_ago: 2, lane: "research", you_decide: true, reason: null, tasks: [] }],
};
const lookup: ResearchPlannerSource = {
  asked: "What does HTTP 404 mean?", researchTarget: "Meaning of HTTP 404",
  quickAnswer: "The resource was not found.", claims: [],
};
const research = {
  about: "Check both defect detection and actual production quality.",
  lane: "research", steering_choice: "none",
  tasks: [{ kind: "other", task: "Compare independent audits before and after the inspection change.",
    could_change: "conclusion", sources: 1 }],
};
const aside = { about: "The definition of HTTP 404.", lane: "aside", steering_choice: "none", tasks: [] };
const query = "invented industrial inspection audits";

function response(overrides: Partial<PilotReply> = {}): PilotReply {
  return { model: "claude-opus-5-5", finish: "stop", text: JSON.stringify(research), searches: [query],
    input: 400, output: 100, ...credit, ...overrides };
}

function directFixture(reply: unknown = research) {
  const create = vi.fn<ResearchPlannerClient["beta"]["messages"]["create"]>(async () => ({
    id: "msg_reference", type: "message", role: "assistant", model: "claude-opus-5-5",
    stop_reason: "end_turn", stop_sequence: null,
    content: [{ type: "text", text: JSON.stringify(reply), citations: null }],
    usage: { input_tokens: 800, output_tokens: 200, server_tool_use: { web_search_requests: 1 } },
  }) as Anthropic.Beta.BetaMessage);
  return { beta: { messages: { create } } };
}

function fixture({ direct = directFixture(), ...settings }: Partial<Parameters<typeof plannerPilot>[0]> = {}) {
  const chat = vi.fn<FakeEndpoint["chat"]>().mockImplementation(async () => response());
  const search = vi.fn<FakeEndpoint["search"]>().mockImplementation(async () => ({ ...credit, results: ["Invented audit"] }));
  const pilot = plannerPilot({ endpoint: { chat, search }, direct, ...settings });
  return { ...pilot, chat, search, direct };
}

describe("offline Venice planner pilot", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Outbound network is disabled"); })));
  afterEach(() => {
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it.each([
    { source: ambiguous, output: research },
    { source: lookup, output: aside },
  ])("preserves the request and parses the same plan for $source.asked", async ({ source, output }) => {
    const direct = directFixture(output);
    const run = fixture({ direct });
    run.chat.mockImplementation(async () => response({ text: JSON.stringify(output) }));
    const reference = await run.plan(source, "reference");
    const candidate = await run.plan(source);
    expect(candidate.planning).toEqual(reference.planning);
    expect(candidate.planning.status).toBe("planned");
    expect(candidate.model).toBe("claude-opus-5-5");
    expect(candidate.usage?.searches).toBe(1);
    expect(candidate.costUsd).toBeCloseTo(0.0172);
    expect(run.receipts).toEqual([{ model: "claude-opus-5-5", charge: 12_000, searches: 1 }]);

    const messages = direct.beta.messages.create.mock.calls[0]![0].messages;
    const first = run.chat.mock.calls[0]![0];
    expect(first.messages.slice(1)).toEqual(messages);
    expect(first.messages[0]?.content).toMatchObject({ cache_control: { type: "ephemeral" } });
    expect(JSON.parse(String(messages[0]?.content))).toMatchObject({
      asked: source.asked, latest_message: source.latestMessage ?? null,
      menu_history: source.menuHistory ?? null, framing: source.framing === undefined ? null : {
        likely_question: source.framing.likely_question, premise_doubts: [], redirecting_questions: [],
      },
    });
    expect(first).toMatchObject({ reasoning_effort: "low", response_format: {
      json_schema: { strict: true, schema: RESEARCH_PLANNER_OUTPUT_SCHEMA },
    }, venice_parameters: { enable_web_search: "off", include_venice_system_prompt: false } });
    expect(run.chat.mock.calls[1]![0].messages.at(-1)).toEqual({ role: "user", content: JSON.stringify({
      synthetic_search_results: [{ query, results: ["Invented audit"] }],
    }) });
  });

  it("retries a zero-search plan once and keeps it when the retry fails", async () => {
    const run = fixture();
    run.chat.mockResolvedValueOnce(response({ searches: [] })).mockResolvedValueOnce(429);
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "planned", plan: { searches: 0 } } });
    expect(run.chat).toHaveBeenCalledTimes(2);
    expect(run.search).not.toHaveBeenCalled();
    expect(run.chat.mock.calls[1]![0].messages.at(-1)?.role).toBe("system");
    expect(run.events).toEqual(["reserved", "settled", "no_search", "reserved", "settled", "http_429"]);
  });

  it("ends after two usable plans without searches", async () => {
    const run = fixture();
    run.chat.mockResolvedValue(response({ searches: [] }));
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "planned", plan: { searches: 0 } } });
    expect(run.chat).toHaveBeenCalledTimes(2);
    expect(run.receipts).toEqual([
      { model: "claude-opus-5-5", charge: 4_000, searches: 0 },
      { model: "claude-opus-5-5", charge: 4_000, searches: 0 },
    ]);
    expect(run.balance()).toBe(3 * run.reservation - 8_000);
  });

  it("takes the retry plan when verified searches add results and enforces the per-attempt cap", async () => {
    const run = fixture();
    run.chat.mockResolvedValueOnce(response({ searches: [] }))
      .mockResolvedValueOnce(response({ searches: [query, "independent audit methods"] }));
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "planned", plan: { searches: 2 } } });
    expect(run.chat).toHaveBeenCalledTimes(3);
    expect(run.search).toHaveBeenCalledTimes(2);
  });

  it("counts a search that ran and returned no matches without retrying", async () => {
    const run = fixture();
    run.search.mockResolvedValue({ ...credit, results: [] });
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "planned", plan: { searches: 1 } } });
    expect(run.events).toContain("searched_no_matches");
    expect(run.search).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, [query, query, query]])("does not assert successful search usage from %j", async (searches) => {
    const run = fixture();
    run.chat.mockResolvedValue(response({ searches }));
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "skipped", reason: "error" } });
    expect(run.events).toContain("usage_unknown");
    expect(run.receipts[0]).not.toHaveProperty("searches");
    expect(run.search).not.toHaveBeenCalled();
  });

  it("keeps an explicit search failure distinct", async () => {
    const run = fixture();
    run.search.mockResolvedValue("error");
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "skipped", reason: "error" } });
    expect(run.events).toContain("search_error");
    expect(run.receipts[0]).not.toHaveProperty("searches");
  });

  it.each([
    { name: "unsupported schema", reply: 400, reason: "error" },
    { name: "402 without forwarding", reply: 402, reason: "error" },
    { name: "429 without forwarding", reply: 429, reason: "error" },
    { name: "refusal", reply: response({ finish: "refusal" }), reason: "refusal" },
    { name: "truncation", reply: response({ finish: "length" }), reason: "unreadable" },
    { name: "malformed JSON", reply: response({ text: "{", searches: [] }), reason: "unreadable" },
  ] as const)("preserves caller planning after $name", async ({ reply, reason }) => {
    const run = fixture();
    run.chat.mockResolvedValue(reply);
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "skipped", reason } });
    expect(plannerNotUsedSentence(reason, undefined).length).toBeGreaterThan(0);
    expect(run.direct.beta.messages.create).not.toHaveBeenCalled();
  });

  it.each([402, 429] as const)("forwards %s only when the fake fallback is enabled", async (status) => {
    const run = fixture({ forward: true });
    run.chat.mockResolvedValue(status);
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "planned" } });
    expect(run.direct.beta.messages.create).toHaveBeenCalledTimes(1);
    expect(run.direct.beta.messages.create.mock.calls[0]![0].messages[0]).toEqual(run.chat.mock.calls[0]![0].messages[1]);
  });

  it("holds the synthetic reservation after a timeout", async () => {
    const run = fixture({ timeoutSeconds: 0.03 });
    run.chat.mockImplementation(async (_request, signal) => new Promise((_resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "skipped", reason: "timeout" } });
    expect(run.balance()).toBe(2 * run.reservation);
    expect(run.events).toEqual(["reserved"]);
  });

  it("leaves ineligible requests on the existing paths or skips the candidate before transport", async () => {
    const disabled = fixture({ enabled: false });
    const wrongAccount = fixture();
    const empty = fixture({ credit: 0 });
    const missing = fixture({ capable: false });
    await expect(disabled.plan(lookup)).resolves.toMatchObject({ planning: { status: "planned" } });
    await expect(wrongAccount.plan(lookup, "other-account")).resolves.toMatchObject({ planning: { status: "planned" } });
    await expect(empty.plan(lookup)).resolves.toMatchObject({ planning: { status: "skipped" } });
    await expect(missing.plan(lookup)).resolves.toMatchObject({ planning: { status: "skipped" } });
    expect(missing.events).toEqual(["capability_unavailable"]);
    expect(empty.events).toEqual(["credit_unavailable"]);
    for (const run of [disabled, wrongAccount, empty, missing]) expect(run.chat).not.toHaveBeenCalled();
  });

  it.each([{ funding: "other" }, { charge: 80_001 }] as const)("stops sends after unexpected billing %j", async (billing) => {
    const run = fixture();
    run.chat.mockImplementation(async () => {
      expect(run.balance()).toBe(2 * run.reservation);
      return response(billing);
    });
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "skipped" } });
    await expect(run.plan(lookup)).resolves.toMatchObject({ planning: { status: "skipped" } });
    expect(run.chat).toHaveBeenCalledTimes(1);
    expect(run.events).toEqual(["reserved", "unexpected_billing", "credit_unavailable"]);
  });

  it("stops when a billed charge exceeds the entire available credit", async () => {
    const run = fixture({ credit: 80_000 });
    run.chat.mockResolvedValue(response({ charge: 90_000 }));
    await expect(run.plan(ambiguous)).resolves.toMatchObject({ planning: { status: "skipped" } });
    await expect(run.plan(lookup)).resolves.toMatchObject({ planning: { status: "skipped" } });
    expect(run.balance()).toBe(0);
    expect(run.chat).toHaveBeenCalledTimes(1);
    expect(run.events).toEqual(["reserved", "unexpected_billing", "credit_unavailable"]);
  });

  it("runs the direct independent reviewer and no unrelated operation through Venice", async () => {
    const run = fixture();
    const directReview = directFixture({ gaps: [] });
    const reviewer = createResearchReviewer({
      env: { ASKRIGOR_RESEARCH_REVIEWER: "on", ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE: "invented-reviewer-key" },
      readFile: () => "sk-ant-synthetic-reviewer-offline-only", client: () => directReview, log: () => {},
    });
    await run.plan(ambiguous);
    const sends = run.chat.mock.calls.length;
    await expect(reviewer.review({ asked: ambiguous.asked, researchTarget: ambiguous.researchTarget,
      answer: "Inspection changed. Actual production quality is unresolved." }, "pilot-owner"))
      .resolves.toMatchObject({ reviewing: { status: "reviewed" } });
    expect(run.chat).toHaveBeenCalledTimes(sends);
    expect(directReview.beta.messages.create).toHaveBeenCalledTimes(1);
    expect(run.readDossierPrivacy).toBeDefined();
    await run.readDossierPrivacy!([{ path: "summary", text: "An invented finding for an unrelated operation." }]);
    expect(run.direct.beta.messages.create).toHaveBeenCalledTimes(1);
    expect(run.chat).toHaveBeenCalledTimes(sends);
    expect(run.chat.mock.calls.every(([request]) => request.response_format.json_schema.name === "research_plan")).toBe(true);
  });
});
