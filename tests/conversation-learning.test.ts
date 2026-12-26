import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryResearchContributorAccessStore, ResearchContributorAccessService, PostgresFollowUpSignalStore,
  FOLLOW_UP_EFFECTS, FOLLOW_UP_GAPS, type ResearchFullCallLogEntry, type ResearchRecordEntry } from "@askrigor/evidence-repository";
import { NOTICE_AGREEMENT } from "../apps/research-mcp/src/account-terms/decision.js";
import { liveFollowUpRuleNames, noteFollowUp, splitFollowUp, withoutFollowUpNotesForLogs } from "../apps/research-mcp/src/conversation-learning.js";
import { loadProtocol, protocolRuleMenu } from "@askrigor/protocol";
const RULE_DETAIL = { rule: "NotFlatMerge", reason: "not_selected" } as const;
import { registerTools } from "../apps/research-mcp/src/register-tools.js";

const SIGNAL = { gap: "counterexample", effect: "conclusion" } as const;
const subject = "auth0|synthetic-learner";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function session(surface: "/mcp" | "/mcp/claude" | "/mcp/gemini" = "/mcp", learningConfigured = true) {
  vi.stubEnv("ASKRIGOR_FINALIZATION_SIGNING_SECRET", "synthetic-replay-test-signature-0123456789");
  const accountStore = new InMemoryResearchContributorAccessStore();
  const service = new ResearchContributorAccessService({
    store: accountStore,
    identitySecret: new TextEncoder().encode("synthetic-replay-identity-0123456789"),
  });
  await service.acceptFreeContributor(subject, NOTICE_AGREEMENT);
  const key = service.accountKeyForSubject(subject);
  vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", key);
  const record = vi.fn(async (): Promise<boolean | "rule_detail"> => true);
  const lesson = vi.fn(async () => { throw Error("never auto-submit a written lesson"); });
  type Handler = (input: unknown, extra?: unknown) => Promise<CallToolResult>;
  const handlers = new Map<string, Handler>();
  const options = {
    researchContributorAccessService: service, researchAccessRequired: true, findingsLibrary: false, mcpSurface: surface,
    geminiFinalCheckEnabled: surface === "/mcp/gemini",
    followUpSignals: learningConfigured ? { record } : undefined, lessonSubmission: lesson,
    secondReader: { enabled: false, readAnswer: async () => ({ status: "skipped", reason: "fixture" }) },
    meaningJudge: { enabled: false, judge: async () => { throw Error("no inference"); } },
  } satisfies Parameters<typeof registerTools>[1];
  registerTools({
    registerTool: (name: string, _config: unknown, handler: Handler) => handlers.set(name, handler),
  } as unknown as McpServer, options);
  const extra = { authInfo: {
    token: "fixture", clientId: "synthetic-client", scopes: ["research:use"], extra: { subject },
    expiresAt: Math.floor(Date.now() / 1000) + 120,
  } };
  const call = (name: string, input: unknown, caller: unknown = extra) => handlers.get(name)!(input, caller);
  const inspect = (later_inputs = {}) => call("manage_research_access", { action: "inspect", later_inputs });
  const finalize = (signal: unknown, more = {}) => call("finalize_research", {
    answer_draft: "The garden is open on Monday.", research_target: "Opening hours of the garden",
    receipts: [], key_sources: [],
    later_inputs: { asked: ["When is the garden open?", "Was Sunday checked?"], follow_up: signal },
    ...more,
  });
  return { key, service, accountStore, record, lesson, inspect, finalize, call, extra, options };
}

describe("Learning from follow-ups", () => {
  it("ignores a stale contribution when the server switch is off, without rejecting the ordinary check", async () => {
    const { service, key, record, inspect, finalize } = await session("/mcp", false);
    await service.setConversationLearning(key, true);
    expect((await inspect()).structuredContent).not.toHaveProperty("conversation_learning");
    const ordinary = await finalize(undefined, { later_inputs: {} });
    const stale = await finalize(SIGNAL, { later_inputs: { follow_up: SIGNAL } });
    expect(stale.structuredContent?.status).toEqual(ordinary.structuredContent?.status);
    expect(stale.structuredContent?.notes).toContainEqual(expect.stringContaining('Unknown later input "follow_up" for finalize_research.'));
    expect(ordinary.structuredContent?.notes ?? []).not.toContainEqual(expect.stringContaining("follow_up"));
    expect(stale.isError).not.toBe(true);
    expect(record).not.toHaveBeenCalled();
  });
  it("a new notice in chat clears an earlier yes, states that rule and does not count until the person opts in again", async () => {
    const { service, key, accountStore, record, inspect, call, finalize } = await session();
    const row = (await accountStore.getAccount(key))!;
    expect(await accountStore.saveAccountIfUnchanged({ ...row, noticeVersion: "free-contributor-v4-2026-10-25" }, row,
      { conversationLearning: true })).toBe(true);
    expect((await accountStore.getAccount(key))?.conversationLearning).toBe(true);
    const before = await inspect();
    expect(before.structuredContent?.next_step).toContain("A new notice ends any earlier yes to follow-up learning");
    const accepted = await call("manage_research_access", { action: "accept_free_contributor", agreement: NOTICE_AGREEMENT });
    expect(accepted.structuredContent).toMatchObject({ conversation_learning: false, follow_up_sharing: "off" });
    expect(await service.conversationLearningEnabled(key)).toBe(false);
    await finalize(SIGNAL);
    expect(record).not.toHaveBeenCalled();
    expect(await service.setConversationLearning(key,true)).toBe(true);
    await finalize(SIGNAL);
    expect(record).toHaveBeenCalledExactlyOnceWith(key,SIGNAL);
  });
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
    expect(first.structuredContent?.notes).toContainEqual(expect.stringContaining("Follow-up counted by category only"));
    expect(record.mock.calls).toEqual([[key, SIGNAL]]);
    await finalize(SIGNAL, { round_token: first.structuredContent?.round_token,
      carried_state: first.structuredContent?.carry_forward });
    expect(record).toHaveBeenCalledTimes(1);
    await service.setConversationLearning(key, false);
    await finalize(SIGNAL);
    expect(record).toHaveBeenCalledTimes(1);
    expect(lesson).not.toHaveBeenCalled();
  });

  it("counts nothing on the Gemini final-check route even when learning is enabled", async () => {
    const { service, key, record, lesson, call } = await session("/mcp/gemini");
    await service.setConversationLearning(key, true);
    expect(await service.conversationLearningEnabled(key)).toBe(true);
    const opened = await call("load_protocol", { protocol: "hrp", section: "index" });
    const run = opened.structuredContent?.run;
    const receipt = opened.structuredContent?.gemini_receipt;
    expect(run).toMatch(/^ar-gr1\./u);
    expect(receipt).toEqual(expect.any(String));
    const input = { run, receipts: [receipt], sections: [], key_sources: [], answer_draft: "A synthetic answer." };
    for (const args of [input, { ...input, later_inputs: { follow_up: { ...SIGNAL, ...RULE_DETAIL } } }]) {
      // The second call also probes the registered handler directly: the compact
      // public input schema does not expose later_inputs.
      const result = await call("finalize_research", args);
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toMatchObject({ status: "passed", relay: expect.any(String) });
      expect(record).not.toHaveBeenCalled();
      expect(lesson).not.toHaveBeenCalled();
    }
  });

  it.each(["/mcp", "/mcp/claude"] as const)("exposes only the complete names directory to eligible learners on %s", async surface => {
    const { service, key, record, call, inspect, extra } = await session(surface);
    const rules = { protocol: "hrp", section: "rules" };
    await service.setResearchPrivacy(key, "balanced");
    expect((await call("load_protocol", rules)).isError).toBe(true);
    await service.setConversationLearning(key, true);
    await service.setResearchPrivacy(key, "minimal");
    expect((await call("load_protocol", rules)).isError).toBe(true);
    for (const level of ["balanced", "personalized"] as const) {
      await service.setResearchPrivacy(key, level);
      const result = await inspect();
      const condition = 'send rule and reason inside follow_up only if both full lists are in this chat, otherwise send just gap and effect, which is a complete contribution.';
      expect(result.structuredContent?.next_step).toContain(condition);
      expect(result.content).toContainEqual(expect.objectContaining({ text: expect.stringContaining(condition) }));
      expect(result.structuredContent?.next_step).toContain("Only after giving the original answer and finding that a follow-up really changed it");
      for (const protocol of ["hrp", "universal"] as const) {
        const dir = await call("load_protocol", { ...rules, protocol });
        expect(dir.isError).not.toBe(true);
        const index = dir.structuredContent?.index as { summary: string }[];
        const names = new Set(index.flatMap(row => row.summary.split(", ")));
        expect(names).toEqual(new Set([...protocolRuleMenu(await loadProtocol(protocol)).values()].flat()));
        expect(dir.structuredContent).not.toHaveProperty("text");
        expect(dir.structuredContent).not.toHaveProperty("selection_guide");
      }
      expect((await call("load_protocol", { ...rules, page: 2 })).isError).toBe(true);
      expect((await call("load_protocol", { ...rules, section: "rules,Architecture" })).isError).toBe(true);
      expect((await call("load_protocol", { ...rules, section: "select" })).isError).toBe(true);
      expect((await call("load_protocol", { ...rules, section: "index" })).structuredContent).not.toHaveProperty("selection_guide");
      expect((await call("load_protocol", { ...rules, section: "core" })).structuredContent).not.toHaveProperty("selection_guide");
      expect((await call("load_protocol", rules, {})).isError).toBe(true);
      expect((await call("load_protocol", rules, { ...extra, surface: "action" })).isError).toBe(true);
      vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", "");
      expect((await call("load_protocol", rules)).isError).toBe(true);
      vi.stubEnv("ASKRIGOR_DEV_ACCOUNT_KEYS", key);
    }
    expect(record).not.toHaveBeenCalled();
    await service.setConversationLearning(key, false);
    expect((await call("load_protocol", rules)).isError).toBe(true);
    await service.setConversationLearning(key, true);
    vi.spyOn(service, "storedResearchPrivacy").mockRejectedValueOnce(new Error("unavailable"));
    expect((await call("load_protocol", rules)).isError).toBe(true);
    await service.revoke(subject);
    expect((await call("load_protocol", rules)).isError).toBe(true);
  });

  it("does not expose the learning directory with learning unconfigured or on Gemini", async () => {
    for (const [surface, configured] of [["/mcp", false], ["/mcp/gemini", true]] as const) {
      const { service, key, call } = await session(surface, configured);
      await service.setResearchPrivacy(key, "balanced");
      await service.setConversationLearning(key, true);
      const dir = await call("load_protocol", { protocol: "hrp", section: "rules" });
      expect(dir.structuredContent?.index).toBeUndefined();
      expect(dir.structuredContent?.text).toBeUndefined();
    }
  });

  it.each(["minimal", "balanced", "personalized"] as const)("accepts categories alone as a complete contribution at %s", async level => {
    const { service, key, record, finalize } = await session();
    await service.setConversationLearning(key, true);
    await service.setResearchPrivacy(key, level);
    const pass = await finalize(SIGNAL);
    expect(record).toHaveBeenCalledExactlyOnceWith(key, SIGNAL);
    expect(pass.structuredContent?.notes).toContain("Follow-up counted by category only. No rule changed.");
    expect(pass.structuredContent?.notes).not.toContainEqual(expect.stringContaining("Rule details were"));
    expect(pass.structuredContent?.next_steps).toEqual([]);
  });

  it("saves live rule details on Balanced and Personalized, and honors a stricter slider immediately", async () => {
    const { service, key, record, lesson, inspect, finalize } = await session();
    const proposal = { ...SIGNAL, ...RULE_DETAIL };
    await service.setConversationLearning(key, true);
    expect(await service.storedResearchPrivacy(key)).toBe("minimal");
    for (const level of ["balanced", "personalized"] as const) {
      await service.setResearchPrivacy(key, level);
      expect((await inspect()).structuredContent?.follow_up_sharing).toBe("rule_details");
      record.mockResolvedValueOnce("rule_detail");
      const pass = await finalize(proposal);
      expect(record).toHaveBeenLastCalledWith(key, proposal);
      expect(pass.structuredContent?.notes).toContainEqual(expect.stringContaining("counted with the rule and reason"));
      expect(JSON.stringify(pass)).not.toContain(RULE_DETAIL.rule);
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

  it.each(["minimal", "balanced", "personalized"] as const)(
    "adds no extra end-of-answer offer at any level (%s)", async level => {
      const { service, key, record, finalize } = await session();
      await service.setConversationLearning(key, true);
      await service.setResearchPrivacy(key, level);
      if (level !== "minimal") record.mockResolvedValueOnce("rule_detail");
      const pass = await finalize({ ...SIGNAL, ...RULE_DETAIL });
      expect(record).toHaveBeenCalledExactlyOnceWith(key, level === "minimal" ? SIGNAL : { ...SIGNAL, ...RULE_DETAIL });
      const notes = pass.structuredContent?.notes as string[];
      expect(notes).toContain(level === "minimal" ? "Follow-up counted by category only. No rule changed."
        : "Follow-up counted with the rule and reason privately for review. No rule changed.");
      expect(JSON.stringify(pass)).not.toContain("submit_lesson_candidate");
      expect(pass.structuredContent?.next_steps).toEqual([]);
    });

  it("accepts exactly live menu names and all reason codes, not invented wording", async () => {
    const { service, key, record, finalize } = await session();
    await service.setConversationLearning(key, true);
    await service.setResearchPrivacy(key, "balanced");
    const names = await liveFollowUpRuleNames();
    expect(names).toEqual(new Set((await Promise.all([loadProtocol("hrp"), loadProtocol("universal")]))
      .flatMap(text => [...protocolRuleMenu(text).values()].flat())));
    expect(names.has(RULE_DETAIL.rule)).toBe(true);
    for (const detail of [
      { rule: "no_rule", reason: "no_rule" }, { rule: "no_rule", reason: "unknown" },
      ...["not_selected", "not_received", "not_followed", "unknown"].map(reason => ({ rule: RULE_DETAIL.rule, reason })),
    ]) {
      record.mockResolvedValueOnce("rule_detail");
      const pass = await finalize({ ...SIGNAL, ...detail });
      expect(record).toHaveBeenLastCalledWith(key, { ...SIGNAL, ...detail });
      expect(pass.structuredContent?.notes).toContain("Follow-up counted with the rule and reason privately for review. No rule changed.");
    }
    for (const bad of [{ rule: "Private invented name", reason: "not_followed" },
      { rule: RULE_DETAIL.rule, reason: "Private explanation" }, { rule: RULE_DETAIL.rule, reason: "no_rule" },
      { rule: "no_rule", reason: "not_selected" }, { rule: RULE_DETAIL.rule }, { reason: "not_selected" }]) {
      const result = await finalize({ ...SIGNAL, ...bad });
      expect(record).toHaveBeenLastCalledWith(key, SIGNAL);
      expect(result.structuredContent?.notes).toContain("Follow-up counted by category only. No rule changed. Rule details were incomplete, unavailable or not from the closed lists.");
      expect(JSON.stringify(result)).not.toContain("Private");
    }
    const obsolete = await finalize({ ...SIGNAL, candidate: { lesson: "Private text" } });
    expect(record).toHaveBeenLastCalledWith(key, SIGNAL);
    expect(obsolete.structuredContent?.notes).toContain("Follow-up counted by category only. No rule changed.");
    expect(JSON.stringify(obsolete)).not.toContain("Private text");
    vi.spyOn(service, "storedResearchPrivacy").mockRejectedValue(new Error("unavailable"));
    expect((await finalize({ ...SIGNAL, ...RULE_DETAIL })).structuredContent?.notes)
      .toContain("Follow-up counted by category only. No rule changed.");
    expect(record).toHaveBeenLastCalledWith(key, SIGNAL);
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

  it("keeps a refusal on an invalid retry without counting it as a round or dropping earlier state", async () => {
    const { key, service, record, finalize, inspect } = await session();
    await service.setConversationLearning(key, true);
    expect((await inspect()).structuredContent?.next_step).toContain("on every attempt");
    const problem = { key_sources: [{ id: "10.5555/offline",
      status: "validated", read_depth: "partial_text", answer_marker: "garden" }] };
    const first = (await finalize(undefined, problem)).structuredContent!;
    expect(first.round).toMatchObject({ number: 1 });
    const invalid = await finalize("off", { round_token: first.round_token, answer_draft: null });
    const retry = invalid.structuredContent!;
    expect(retry.next_step_kinds).toEqual(["input_invalid"]);
    expect(retry.round).toBeUndefined();
    expect(retry.round_token).toEqual(expect.any(String));
    expect(retry.round_token).not.toEqual(first.round_token);
    expect(invalid.content[0]).toMatchObject({ text: expect.stringContaining(String(retry.round_token)) });
    const again = (await finalize(undefined, { round_token: retry.round_token, research_target: null })).structuredContent!;
    expect(again.round_token).toBe(retry.round_token);
    const resumed = (await finalize(SIGNAL, { ...problem,
      round_token: again.round_token, carried_state: first.carry_forward })).structuredContent!;
    expect(resumed.round).toMatchObject({ number: 2 });
    expect((await finalize(SIGNAL, { round_token: resumed.round_token, carried_state: resumed.carry_forward }))
      .structuredContent?.status).toBe("ready_with_limits");
    expect(record).not.toHaveBeenCalled();
    await finalize(SIGNAL);
    expect(record).toHaveBeenCalledOnce();
  });

  it("carries only the opt-out from a malformed first attempt, even with no usable target", async () => {
    const { key, service, record, finalize } = await session();
    await service.setConversationLearning(key, true);
    expect((await finalize(undefined, { research_target: null })).structuredContent?.round_token).toBeUndefined();
    const invalid = (await finalize("off", { research_target: null, round_token: "unusable" })).structuredContent!;
    expect(invalid.round_token).toEqual(expect.any(String));
    expect(invalid.round).toBeUndefined();
    const pass = (await finalize(SIGNAL, { round_token: invalid.round_token })).structuredContent!;
    expect(pass.status).toBe("ready_with_limits");
    expect(pass.round).toMatchObject({ number: 1 });
    expect(record).not.toHaveBeenCalled();
  });

  it("never infers a signal or duplicates a report, and bounds waiting for an optional count", async () => {
    const record = vi.fn(async () => true);
    const args = { account: { mode: "FREE_CONTRIBUTOR", accountKey: "synthetic" }, store: { record },
      access: { conversationLearningEnabled: async () => true }, declaration: SIGNAL };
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

  it("keeps ordinary result notes and a matching JSON mirror when omitting a contribution receipt", () => {
    const note = "Follow-up counted with the rule and reason privately for review. No rule changed.";
    const structured = { status: "ready", notes: ["Ordinary note.", note] };
    const original = { structuredContent: structured, content: [
      { type: "text", text: "Before\n- Ordinary note.\n- " + note + "\nAfter" },
      { type: "text", text: JSON.stringify(structured) },
    ] };
    const ordinary = { status: "ready", notes: ["Ordinary note."] };
    expect(withoutFollowUpNotesForLogs(original)).toEqual({ structuredContent: ordinary, content: [
      { type: "text", text: "Before\n- Ordinary note.\nAfter" },
      { type: "text", text: JSON.stringify(ordinary) },
    ] });
    expect(original.structuredContent.notes).toEqual(["Ordinary note.", note]);
  });

  it("strips only its own input and prevents arbitrary values reaching SQL", async () => {
    expect(splitFollowUp({ later_inputs: JSON.stringify({ follow_up: "off", asked: "ordinary" }) })).toEqual({ordinary:{later_inputs:{asked:"ordinary"}},declaration:"off"});
    const raw = { later_inputs: { follow_up: SIGNAL, asked: "ordinary", sense_check: { keep: true } } };
    expect(splitFollowUp(raw).ordinary).toEqual({ later_inputs: { asked: "ordinary", sense_check: { keep: true } } });
    expect(raw.later_inputs.follow_up).toEqual(SIGNAL);
    const query = vi.fn(async () => ({ rowCount: 1, rows: [{ saved: false }] }));
    const db = new PostgresFollowUpSignalStore({ query } as never);
    expect(await db.record("active", { ...SIGNAL, gap: "anything" } as never)).toBe(false);
    await db.record("active", SIGNAL);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("FOR UPDATE"),
      ["active", expect.any(Array), FOLLOW_UP_GAPS.counterexample, FOLLOW_UP_EFFECTS.conclusion, null, null]);
    expect(Object.keys(FOLLOW_UP_GAPS)).toHaveLength(12);
    expect(Object.keys(FOLLOW_UP_EFFECTS)).toHaveLength(5);
  });
});
