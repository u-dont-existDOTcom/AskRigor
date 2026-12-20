import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, PostgresFollowUpSignalStore,
  FOLLOW_UP_EFFECTS, FOLLOW_UP_GAPS } from "@askrigor/evidence-repository";
import { NOTICE_AGREEMENT } from "../apps/research-mcp/src/account-terms/decision.js";
import { noteFollowUp, splitFollowUp, withoutFollowUpForLogs } from "../apps/research-mcp/src/conversation-learning.js";
import { FOLLOW_UP_EXAMPLE } from "../apps/research-mcp/src/lessons/follow-up-screen.js";
import { registerTools } from "../apps/research-mcp/src/register-tools.js";

const SIGNAL = { gap: "counterexample", effect: "conclusion" } as const;
const subject = "auth0|synthetic-learner";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function session(surface: "/mcp" | "/mcp/claude" = "/mcp") {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-replay-test-signature-0123456789");
  const service = new ResearchContributorAccessService({
    store: new InMemoryResearchContributorAccessStore(),
    identitySecret: new TextEncoder().encode("synthetic-replay-identity-0123456789"),
  });
  await service.acceptFreeContributor(subject, NOTICE_AGREEMENT);
  const key = service.accountKeyForSubject(subject);
  const record = vi.fn(async (): Promise<boolean | "lesson"> => true);
  const lesson = vi.fn(async () => { throw Error("never auto-submit a written lesson"); });
  type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
  const handlers = new Map<string, Handler>();
  registerTools({
    registerTool: (name: string, _config: unknown, handler: Handler) => handlers.set(name, handler),
  } as unknown as McpServer, {
    researchContributorAccessService: service, researchAccessRequired: true, findingsLibrary: false, mcpSurface: surface,
    followUpSignals: { record }, lessonSubmission: lesson,
    secondReader: { enabled: false, readAnswer: async () => ({ status: "skipped", reason: "fixture" }) },
    meaningJudge: { enabled: false, judge: async () => { throw Error("no inference"); } },
  });
  const call = (name: string, input: unknown) => handlers.get(name)!(input, { authInfo: {
    token: "fixture", clientId: "synthetic-client", scopes: ["research:use"], extra: { subject },
    expiresAt: Math.floor(Date.now() / 1000) + 120,
  } });
  const inspect = (later_inputs = {}) => call("manage_research_access", { action: "inspect", later_inputs });
  const finalize = (signal: unknown, more = {}) => call("finalize_research", {
    answer_draft: "The garden is open on Monday.", research_target: "Opening hours of the garden",
    receipts: [], key_sources: [],
    later_inputs: { asked: ["When is the garden open?", "Was Sunday checked?"], follow_up: signal },
    ...more,
  });
  return { key, service, record, lesson, inspect, finalize, call };
}

describe("Learning from follow-ups", () => {
  it.each(["/mcp", "/mcp/claude"] as const)("rechecks the account on %s and saves only a fixed signal", async surface => {
    const { service, key, record, lesson, inspect, finalize } = await session(surface);
    expect((await inspect()).structuredContent).toMatchObject({ conversation_learning: false });
    await finalize(SIGNAL);
    expect(record).not.toHaveBeenCalled();
    expect(await service.setConversationLearning(key, true)).toBe(true);
    const enabled = await inspect();
    expect(enabled.structuredContent).toMatchObject({ conversation_learning: true });
    expect(enabled.structuredContent?.next_step).toContain("later_inputs.follow_up");
    const first = await finalize(SIGNAL);
    expect(first.structuredContent).toMatchObject({ status: "ready_with_limits", next_steps: [] });
    expect(first.structuredContent?.notes).toContainEqual(expect.stringContaining("single well-founded exception"));
    expect(record.mock.calls).toEqual([[key, SIGNAL]]);
    await finalize(SIGNAL, { round_token: first.structuredContent?.round_token,
      carried_state: first.structuredContent?.carry_forward });
    expect(record).toHaveBeenCalledTimes(1);
    await service.setConversationLearning(key, false);
    await finalize(SIGNAL);
    expect(record).toHaveBeenCalledTimes(1);
    expect(lesson).not.toHaveBeenCalled();
  });

  it("saves an exceptional screened idea on Balanced and Personalized, and honors a stricter slider immediately", async () => {
    const { service, key, record, lesson, inspect, finalize } = await session();
    const proposal = { ...SIGNAL, candidate: FOLLOW_UP_EXAMPLE };
    await service.setConversationLearning(key, true);
    expect(await service.storedResearchPrivacy(key)).toBe("balanced");
    for (const level of ["balanced", "personalized"] as const) {
      if (level === "personalized") await service.setResearchPrivacy(key, level);
      expect((await inspect()).structuredContent?.follow_up_sharing).toBe("suggestions");
      record.mockResolvedValueOnce("lesson");
      const pass = await finalize(proposal);
      expect(record).toHaveBeenLastCalledWith(key, proposal);
      expect(pass.structuredContent?.notes).toContainEqual(expect.stringContaining("saved privately"));
      expect(JSON.stringify(pass)).not.toContain(FOLLOW_UP_EXAMPLE.lesson);
      await service.setResearchPrivacy(key, "minimal");
      await finalize(proposal);
      expect(record).toHaveBeenLastCalledWith(key, SIGNAL);
      expect((await inspect()).structuredContent).toMatchObject({ follow_up_sharing: "counts" });
    }
    await service.setConversationLearning(key, false);
    await service.setResearchPrivacy(key, "personalized");
    await finalize(proposal);
    expect(record).toHaveBeenCalledTimes(4);
    expect((await inspect()).structuredContent?.follow_up_sharing).toBe("off");
    expect(lesson).not.toHaveBeenCalled();
  });

  it("discards unscreened text and falls back to categories if the slider cannot be checked", async () => {
    const { service, key, record, finalize } = await session();
    await service.setConversationLearning(key, true);
    const bad = { ...SIGNAL, candidate: { ...FOLLOW_UP_EXAMPLE, example: "Private name from user." } };
    const result = await finalize(bad);
    expect(JSON.stringify(result)).not.toContain("Private name");
    vi.spyOn(service, "storedResearchPrivacy").mockRejectedValue(new Error("unavailable"));
    await finalize({ ...SIGNAL, candidate: FOLLOW_UP_EXAMPLE });
    expect(record.mock.calls).toEqual([[key, SIGNAL], [key, SIGNAL]]);
  });

  it("keeps the manual chat route available while automatic counting is off and submits nothing", async () => {
    const { inspect, lesson, record, call } = await session();
    const available = await inspect();
    expect(available.content).toContainEqual(expect.objectContaining({ text: expect.stringContaining("learn_from_conversation") }));
    expect(available.structuredContent?.settings_guidance).toContain("learn_from_conversation");
    const guide = await inspect({ learn_from_conversation: true });
    expect(guide.structuredContent?.next_step).toContain("earliest clue");
    expect(guide.structuredContent?.next_step).toContain("Only after explicit approval");
    expect(guide.structuredContent).not.toHaveProperty("plain_answer_request");
    expect((await inspect({ learn_from_conversation: "private chat" })).isError).toBe(true);
    expect((await call("manage_research_access", { action: "revoke",
      later_inputs: { learn_from_conversation: true } })).isError).toBe(true);
    expect((await inspect()).structuredContent?.access).toMatchObject({ status: "ACTIVE" });
    expect(record).not.toHaveBeenCalled();
    expect(lesson).not.toHaveBeenCalled();
  });

  it("ignores malformed, incomplete and skipped feedback without suppressing a check", async () => {
    const { service, key, record, finalize } = await session();
    await service.setConversationLearning(key, true);
    for (const signal of ["off", null, "private text", { ...SIGNAL, prompt: "private text" },
      { ...SIGNAL, effect: "personal_preference" }, { gap: "new_scope" }, { gap: "constructor", effect: "correction" }]) {
      const result = await finalize(signal);
      expect(result.structuredContent?.status).toBe("ready_with_limits");
      expect(JSON.stringify(result)).not.toContain("private text");
    }
    expect((await finalize(SIGNAL, { key_sources: [{ id: "10.5555/offline",
      status: "validated", read_depth: "partial_text", answer_marker: "garden" }] })).structuredContent?.status)
      .toBe("not_ready");
    expect(record).not.toHaveBeenCalled();
  });

  it("keeps an outage from blocking research, and leaves existing report permission alone", async () => {
    const { service, key, record, lesson, finalize } = await session();
    await service.setConversationLearning(key, true);
    record.mockRejectedValueOnce(Error("internal data"));
    const result = await finalize(SIGNAL);
    expect(result.structuredContent?.status).toBe("ready_with_limits");
    expect(JSON.stringify(result)).not.toContain("internal data");
    expect(result.structuredContent?.notes).toContainEqual(expect.stringContaining("Could not confirm"));
    expect(lesson).not.toHaveBeenCalled();
  });

  it("respects opt-out on a subsequent attempt of the same check", async () => {
    const { key, service, record, finalize } = await session();
    await service.setConversationLearning(key, true);
    const first = await finalize("off", { key_sources: [{ id: "10.5555/offline",
      status: "validated", read_depth: "partial_text", answer_marker: "garden" }] });
    expect(first.structuredContent?.status).toBe("not_ready");
    const pass = await finalize(SIGNAL, { round_token: first.structuredContent?.round_token,
      carried_state: first.structuredContent?.carry_forward });
    expect(pass.structuredContent?.status).toBe("ready_with_limits");
    expect(record).not.toHaveBeenCalled();
    await finalize(SIGNAL);
    expect(record).toHaveBeenCalledOnce();
  });

  it("never infers a signal or duplicates a report, and bounds waiting for an optional count", async () => {
    const record = vi.fn(async () => true);
    const args = { account: { mode: "FREE_CONTRIBUTOR", accountKey: "synthetic" }, store: { record },
      access: { conversationLearningEnabled: async () => true }, declaration: SIGNAL, reportOffered: true };
    expect(await noteFollowUp({ ...args, declaration: undefined })).toBeUndefined();
    expect(await noteFollowUp({ ...args, declaration: "off" })).toBeUndefined();
    expect(await noteFollowUp({ ...args, account: { ...args.account, mode: "PAID_PRIVATE" } })).toBeUndefined();
    expect(record).not.toHaveBeenCalled();
    expect(await noteFollowUp(args)).not.toContain("submit_lesson_candidate");
    expect(record.mock.calls).toEqual([["synthetic", SIGNAL]]);
    vi.useFakeTimers();
    try {
      record.mockImplementationOnce(() => new Promise<boolean>(() => {}));
      const result = noteFollowUp(args);
      await vi.advanceTimersByTimeAsync(750);
      expect(await result).toContain("Could not confirm");
    } finally { vi.useRealTimers(); }
  });

  it("does not copy even rejected feedback into the call logs", () => {
    const raw = { follow_up: "off", later_inputs: { asked: "ordinary", follow_up: { private: "sensitive" } } };
    expect(splitFollowUp(raw).declaration).toBe("off");
    expect(withoutFollowUpForLogs(raw)).toEqual({ later_inputs: { asked: "ordinary" } });
    expect(withoutFollowUpForLogs({ later_inputs: "invalid" })).toEqual({});
    expect(withoutFollowUpForLogs({ receipts: [], later_inputs: [{ follow_up: { candidate: "private" } }] }))
      .toEqual({ receipts: [] });
  });

  it("strips only its own input and prevents arbitrary values reaching SQL", async () => {
    const raw = { later_inputs: { follow_up: SIGNAL, asked: "ordinary", sense_check: { keep: true } } };
    expect(splitFollowUp(raw).ordinary).toEqual({ later_inputs: { asked: "ordinary", sense_check: { keep: true } } });
    expect(raw.later_inputs.follow_up).toEqual(SIGNAL);
    const query = vi.fn(async () => ({ rowCount: 1, rows: [{ saved: false }] }));
    const db = new PostgresFollowUpSignalStore({ query } as never);
    expect(await db.record("active", { ...SIGNAL, gap: "anything" } as never)).toBe(false);
    await db.record("active", SIGNAL);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("FOR UPDATE"),
      ["active", expect.any(Array), FOLLOW_UP_GAPS.counterexample, FOLLOW_UP_EFFECTS.conclusion, null, null, null]);
    expect(Object.keys(FOLLOW_UP_GAPS)).toHaveLength(12);
    expect(Object.keys(FOLLOW_UP_EFFECTS)).toHaveLength(5);
  });
});
