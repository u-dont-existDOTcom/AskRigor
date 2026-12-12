import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { InMemoryResearchCallRecordStore, InMemoryResearchContributorAccessStore,
  ResearchContributorAccessService } from "@askrigor/evidence-repository";
import { describe, expect, it, vi } from "vitest";
import { forTextClients, waitForPendingCallRecords } from "../apps/research-mcp/src/tool-result.js";
import { RESEARCH_USE_SCOPE } from "../apps/research-mcp/src/oauth-resource-server.js";
import { INSPECT_REMINDER, researchCallRecordingOptions, startResearchCallRecordSweep, withInspectReminder } from "../apps/research-mcp/src/research-call-recording.js";

const subject = "synthetic-private-subject-not-to-retain";
const service = new ResearchContributorAccessService({ store: new InMemoryResearchContributorAccessStore(),
  identitySecret: Buffer.alloc(32, 19) });
const accountKey = service.accountKeyForSubject(subject);
const extra = () => ({ authInfo: { token: "private-token", clientId: "private-client", scopes: [RESEARCH_USE_SCOPE],
  expiresAt: Date.now() / 1_000 + 300, extra: { subject } } });
const answered: CallToolResult = { content: [{ type: "text", text: "private result" }], structuredContent: { ok: true } };
const setup = () => {
  const store = new InMemoryResearchCallRecordStore();
  return { store, recording: researchCallRecordingOptions(store, service, "/mcp") };
};

describe("the optional inspect reminder", () => {
  it("keeps JSON byte-for-byte and leaves content-only errors alone", async () => {
    const { store } = setup();
    const json = { type: "text" as const, text: '{"ok":true}' };
    const result = { ...answered, content: [json] };
    const marked = await withInspectReminder(result, store, accountKey);
    expect(marked.content).toEqual([{ type: "text", text: INSPECT_REMINDER }, json]);
    expect(marked.structuredContent?.inspect_reminder).toBe(INSPECT_REMINDER);
    const error = { isError: true, content: [{ ...json, text: '{"ok":false}' }] };
    expect(await withInspectReminder(error, store, accountKey)).toBe(error);
  });

  it("leaves the result alone when the call record throws", async () => {
    const { store } = setup();
    vi.spyOn(store, "hasRecentInspect").mockImplementation(() => { throw new Error("unavailable"); });
    expect(await withInspectReminder(answered, store, accountKey)).toBe(answered);
  });

  it("stops waiting for a lookup that never resolves after 300 ms", async () => {
    vi.useFakeTimers();
    try {
      const { store } = setup();
      vi.spyOn(store, "hasRecentInspect").mockImplementation(() => new Promise(() => {}));
      const reply = vi.fn();
      const lookup = withInspectReminder(answered, store, accountKey).then(reply);
      await vi.advanceTimersByTimeAsync(299);
      expect(reply).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      await lookup;
      expect(reply).toHaveBeenCalledExactlyOnceWith(answered);
    } finally { vi.useRealTimers(); }
  });

  it.each([false, true])("waits for the inspect write up to the deadline (times out: %s)", async (late) => {
    vi.useFakeTimers();
    try {
      const { store, recording } = setup();
      const pending = Promise.withResolvers<void>();
      const save = store.record.bind(store);
      vi.spyOn(store, "record").mockImplementation(async (entry) => {
        await pending.promise;
        await save(entry);
      });
      const inspect = forTextClients("manage_research_access", async () => answered,
        { ...recording, awaitInspectWrite: true });
      const replied = vi.fn(async () => store.hasRecentInspect(accountKey, new Date()));
      const result = inspect({ action: "inspect" }, extra()).then(replied);
      await vi.advanceTimersByTimeAsync(299);
      expect(replied).not.toHaveBeenCalled();
      if (late) await vi.advanceTimersByTimeAsync(1);
      else pending.resolve();
      expect(await result).toBe(!late);
      pending.resolve();
      await waitForPendingCallRecords(store);
      expect(await store.hasRecentInspect(accountKey, new Date())).toBe(true);
    } finally { vi.useRealTimers(); }
  });
});

describe("background call recording", () => {
  it("reports each failed expiry without private details and runs again the next hour", async () => {
    vi.useFakeTimers();
    const store = new InMemoryResearchCallRecordStore();
    const failure = new Error("private database and research details");
    const sweep = vi.spyOn(store, "sweep").mockRejectedValueOnce(failure).mockRejectedValueOnce(failure);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const timer = startResearchCallRecordSweep(store, { name: "full_call_log", runOnStart: true });
    try {
      expect(timer.hasRef()).toBe(false);
      await vi.advanceTimersByTimeAsync(0);
      expect(sweep).toHaveBeenCalledExactlyOnceWith(expect.any(Date));
      await vi.advanceTimersByTimeAsync(3_599_999);
      expect(sweep).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(sweep).toHaveBeenCalledTimes(2);
      await vi.advanceTimersByTimeAsync(3_600_000);
      expect(sweep).toHaveBeenCalledTimes(3);
      const fixed = JSON.stringify({ event: "askrigor_research_sweep_failed", sweep: "full_call_log" });
      expect(warning.mock.calls).toEqual([[fixed], [fixed]]);
    } finally { clearInterval(timer); vi.useRealTimers(); vi.restoreAllMocks(); }
  });
  it.each([
    [{ error: { code: "research_access_required" } }, "research_access_required"],
    [{ error: { code: "bad code private marker" }, code: "fixed_code" }, "fixed_code"],
    [{ error: { code: 9 }, code: "fallback_code" }, "fallback_code"],
    [{ error: { code: "BAD" }, code: "invalid/code" }, "other"],
    [{}, "other"],
  ])("records refused results using only a fixed-shaped code: %j", async (structuredContent, code) => {
    const { store, recording } = setup();
    const result: CallToolResult = { ...answered, structuredContent, isError: true };
    await forTextClients("load_protocol", async () => result, recording)({}, extra());
    await waitForPendingCallRecords(store);
    expect(await store.list(accountKey, new Date())).toEqual([expect.objectContaining({
      tool: "load_protocol", action: null, outcome: "refused", code,
    })]);
  });

  it("preserves the exact thrown error and records failed without its content", async () => {
    const { store, recording } = setup();
    const error = new Error("private exception marker");
    await expect(forTextClients("load_protocol", async () => { throw error; }, recording)({}, extra())).rejects.toBe(error);
    await waitForPendingCallRecords(store);
    const rows = await store.list(accountKey, new Date());
    expect(rows).toEqual([expect.objectContaining({ outcome: "failed", code: null })]);
    expect(JSON.stringify(rows)).not.toContain(error.message);
  });

  it.each(["inspect", "list_calls", "share_report", "invented_private_action", 17, null])(
    "keeps only an action in the runtime enum: %s", async (action) => {
      const { store, recording } = setup();
      await forTextClients("manage_research_access", async () => answered, recording)({ action }, extra());
      await waitForPendingCallRecords(store);
      expect((await store.list(accountKey, new Date()))[0]!.action)
        .toBe(["inspect", "list_calls", "share_report"].includes(String(action)) ? action : "other");
    });

  it("retains no argument, result, identity or header", async () => {
    const { store, recording } = setup();
    await forTextClients("manage_research_access", async () => answered, recording)({
      action: "inspect", marker: "distinctive-call-argument-marker",
    }, { ...extra(), _meta: { "openai/locale": "private-meta" },
      requestInfo: { headers: { "user-agent": "private-agent", "x-private": "private-header" } } });
    await waitForPendingCallRecords(store);
    const rows = await store.list(accountKey, new Date());
    expect(rows).toEqual([expect.objectContaining({ action: "inspect", chatgpt: true, code: null, outcome: "answered" })]);
    expect(Object.keys(rows[0]!).sort()).toEqual(["accountKey", "receivedAt", "tool", "action", "route", "chatgpt",
      "outcome", "code", "durationMs"].sort());
    const encoded = JSON.stringify(rows);
    for (const marker of [subject, "private-token", "private-client", "private-meta", "private-agent", "private-header",
      "distinctive-call-argument-marker", "private result"]) expect(encoded).not.toContain(marker);
  });

  it("keeps raw sense-check repair inputs and results out of answered, refused and failed call records", async () => {
    const sent = {
      answer: "synthetic-private-current-answer-marker",
      prior_answer: "synthetic-private-prior-answer-marker",
      prior_result: "synthetic-private-prior-result-marker",
      reader_input: "synthetic-private-reader-input-marker",
      repair_input: "synthetic-private-repair-input-marker",
    };
    const returned = {
      answer: "synthetic-private-returned-answer-marker",
      prior_answer: "synthetic-private-returned-prior-answer-marker",
      prior_result: "synthetic-private-returned-prior-result-marker",
      reader_input: "synthetic-private-returned-reader-input-marker",
      repair_input: "synthetic-private-returned-repair-input-marker",
    };
    const payload = (words: typeof sent) => ({
      mode: "repair", prior_answer: words.prior_answer,
      prior_result: { fix: [{ reason: words.prior_result, quotes: [{ text: words.prior_answer }] }] },
      review: { reader_input: JSON.stringify({ answer: words.answer, context: words.reader_input }) },
      repair_input: JSON.stringify({ prior_answer: words.prior_answer, context: words.repair_input }),
    });
    const input = { answer_draft: sent.answer, later_inputs: { sense_check: payload(sent) } };

    for (const outcome of ["answered", "refused", "failed"] as const) {
      for (const chatgpt of [false, true]) {
        const { store, recording } = setup();
        const result: CallToolResult = {
          content: [{ type: "text", text: returned.answer }],
          structuredContent: { status: "ready_with_limits", sense_check: payload(returned),
            ...(outcome === "refused" ? { error: { code: "invalid_declaration", message: returned.reader_input } } : {}) },
          ...(outcome === "refused" ? { isError: true } : {}),
        };
        const failure = new Error(JSON.stringify(result));
        let received: unknown;
        const handler = forTextClients("finalize_research", async (value) => {
          received = value;
          if (outcome === "failed") throw failure;
          return result;
        }, recording);
        const request = { ...extra(), ...(chatgpt ? { _meta: { "openai/locale": "en" } } : {}) };
        if (outcome === "failed") await expect(handler(input, request)).rejects.toBe(failure);
        else {
          const delivered = await handler(input, request);
          expect(delivered.structuredContent).toBe(result.structuredContent);
          if (chatgpt) expect(delivered).toBe(result);
          else {
            const last = delivered.content.at(-1)!;
            expect(last.type).toBe("text");
            if (last.type === "text") expect(JSON.parse(last.text)).toEqual(result.structuredContent);
          }
        }
        expect(received).toBe(input);
        await waitForPendingCallRecords(store);
        const rows = await store.list(accountKey, new Date());
        expect(rows).toEqual([{
          accountKey, receivedAt: expect.any(Date), tool: "finalize_research", action: null, route: "/mcp",
          chatgpt, outcome, code: outcome === "refused" ? "invalid_declaration" : null, durationMs: expect.any(Number),
        }]);
        const persisted = JSON.stringify(rows);
        for (const marker of [...Object.values(sent), ...Object.values(returned)]) expect(persisted).not.toContain(marker);
        for (const field of ["sense_check", "prior_answer", "prior_result", "reader_input", "repair_input"]) {
          expect(persisted).not.toContain(field);
        }
      }
    }
  });

  it.each([undefined, {}, { authInfo: { ...extra().authInfo, expiresAt: undefined } },
    { authInfo: { ...extra().authInfo, expiresAt: 0 } }, { authInfo: { ...extra().authInfo, scopes: [] } },
    { authInfo: { ...extra().authInfo, extra: { subject: 123 } } },
    { authInfo: { ...extra().authInfo, extra: { subject: "" } } },
    { ...extra(), surface: "action" }])("records nothing without a valid MCP sign-in: %j", async (request) => {
      const { store, recording } = setup();
      await forTextClients("load_protocol", async () => answered, recording)({}, request);
      await waitForPendingCallRecords(store);
      expect(await store.list(accountKey, new Date())).toEqual([]);
    });

  it.each([false, true])("returns the same result with or without a store (ChatGPT: %s)", async (chatgpt) => {
    const { store, recording } = setup();
    const request = { ...extra(), ...(chatgpt ? { _meta: { "openai/locale": "en" } } : {}) };
    const without = await forTextClients("load_protocol", async () => answered)({}, request);
    const withStore = await forTextClients("load_protocol", async () => answered, recording)({}, request);
    expect(withStore).toEqual(without);
    if (chatgpt) expect(withStore).toBe(answered);
    await waitForPendingCallRecords(store);
  });

  it("does not await a slow write and silently swallows synchronous and asynchronous store failures", async () => {
    const { store, recording } = setup();
    let release!: () => void;
    const write = vi.spyOn(store, "record").mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve; }))
      .mockImplementationOnce(() => { throw new Error("private failure"); })
      .mockRejectedValueOnce(new Error("private rejection"));
    const errorLog = vi.spyOn(console, "error");
    const warnLog = vi.spyOn(console, "warn");
    const infoLog = vi.spyOn(console, "info");
    const log = vi.spyOn(console, "log");
    try {
      const handler = forTextClients("load_protocol", async () => answered, recording);
      expect(await handler({}, extra())).toEqual(await forTextClients("load_protocol", async () => answered)({}, extra()));
      expect(write).toHaveBeenCalledOnce();
      release();
      await handler({}, extra());
      await handler({}, extra());
      await waitForPendingCallRecords(store);
      for (const spy of [errorLog, warnLog, infoLog, log]) expect(spy).not.toHaveBeenCalled();
    } finally { vi.restoreAllMocks(); }
  });

  // Owner answer 289a: an answered plan_research call also keeps the decision AskRigor's own result made, ask or go_on;
  // nothing the person or the AI wrote, and no other call, ever stores one.
  it.each(["ask", "go_on"] as const)("keeps plan_research's decision from its own result: %s", async (next) => {
    const { store, recording } = setup();
    const result: CallToolResult = { content: [{ type: "text", text: "private menu text" }],
      structuredContent: { ok: true, researchMenu: { next, tasks: [] }, next_step: "private step" } };
    await forTextClients("manage_research_access", async () => result, recording)({ action: "plan_research",
      later_inputs: { researchMenu: { research_target: "private target marker", next: "go_on" } } }, extra());
    await waitForPendingCallRecords(store);
    const rows = await store.list(accountKey, new Date());
    expect(rows).toEqual([expect.objectContaining({ action: "plan_research", outcome: "answered", planNext: next })]);
    expect(JSON.stringify(rows)).not.toMatch(/private target marker|private menu text|private step/u);
  });

  it("stores no decision for another call, a refused plan_research, a value of its own, or one only the input gave", async () => {
    const menu = (next: unknown): CallToolResult => ({ content: [{ type: "text", text: "x" }],
      structuredContent: { ok: true, researchMenu: { next } } });
    const cases: Array<[string, Record<string, unknown>, CallToolResult]> = [
      ["manage_research_access", { action: "inspect" }, menu("ask")],
      ["manage_research_access", { action: "register_plain_answer" }, menu("go_on")],
      ["load_protocol", { action: "plan_research" }, menu("ask")],
      ["manage_research_access", { action: "plan_research" }, { ...menu("ask"), isError: true }],
      ["manage_research_access", { action: "plan_research" }, menu("maybe")],
      ["manage_research_access", { action: "plan_research" }, menu({ next: "ask" })],
      ["manage_research_access", { action: "plan_research", researchMenu: { next: "ask" }, next: "ask" }, answered],
    ];
    for (const [tool, input, result] of cases) {
      const { store, recording } = setup();
      await forTextClients(tool, async () => result, recording)(input, extra());
      await waitForPendingCallRecords(store);
      const rows = await store.list(accountKey, new Date());
      expect(rows, JSON.stringify([tool, input])).toHaveLength(1);
      expect(rows[0], JSON.stringify([tool, input])).not.toHaveProperty("planNext");
    }
  });

  // Its twin (owner answer 303a's build, migration 0035): an answered register_plain_answer call keeps the lane AskRigor's
  // own plan gave it, from its own result; nothing the person or the AI wrote, and no other call, stores one.
  it.each(["research", "light", "aside"] as const)("keeps the lane of AskRigor's own plan from its result: %s",
    async (lane) => {
      const { store, recording } = setup();
      const result: CallToolResult = { content: [{ type: "text", text: "private plan text" }], structuredContent: {
        ok: true, research_plan: { source: "askrigor_planning_call", about: "private about marker", lane } } };
      await forTextClients("manage_research_access", async () => result, recording)({ action: "register_plain_answer",
        later_inputs: { asked: "private words marker" } }, extra());
      await waitForPendingCallRecords(store);
      const rows = await store.list(accountKey, new Date());
      expect(rows).toEqual([expect.objectContaining({ action: "register_plain_answer", outcome: "answered",
        planLane: lane })]);
      expect(rows[0]).not.toHaveProperty("planNext");
      expect(JSON.stringify(rows)).not.toMatch(/private about marker|private plan text|private words marker/u);
    });

  it("stores no lane for another call, a refused registration, a plan not AskRigor's own, or one only the input gave",
    async () => {
      const plan = (research_plan: unknown): CallToolResult => ({ content: [{ type: "text", text: "x" }],
        structuredContent: { ok: true, research_plan } });
      const own = { source: "askrigor_planning_call", lane: "light" };
      const cases: Array<[string, Record<string, unknown>, CallToolResult]> = [
        ["manage_research_access", { action: "plan_research" }, plan(own)],
        ["manage_research_access", { action: "inspect" }, plan(own)],
        ["load_protocol", { action: "register_plain_answer" }, plan(own)],
        ["manage_research_access", { action: "register_plain_answer" }, { ...plan(own), isError: true }],
        ["manage_research_access", { action: "register_plain_answer" }, plan({ ...own, source: "other" })],
        ["manage_research_access", { action: "register_plain_answer" }, plan({ ...own, lane: "heavy" })],
        // Owner answer 457: a first look's lane is not one the call record keeps (migration 0035 allows three).
        ["manage_research_access", { action: "register_plain_answer" }, plan({ ...own, lane: "first_look" })],
        ["manage_research_access", { action: "register_plain_answer" }, plan("light")],
        ["manage_research_access", { action: "register_plain_answer", research_plan: own }, answered],
      ];
      for (const [tool, input, result] of cases) {
        const { store, recording } = setup();
        await forTextClients(tool, async () => result, recording)(input, extra());
        await waitForPendingCallRecords(store);
        const rows = await store.list(accountKey, new Date());
        expect(rows, JSON.stringify([tool, input])).toHaveLength(1);
        expect(rows[0], JSON.stringify([tool, input])).not.toHaveProperty("planLane");
      }
    });

  it.each([[0, 399.6, 400], [20, 19, 0], [0, 99_999_999, 86_400_000]])(
    "rounds and clamps duration (%s, %s)", async (start, end, expected) => {
      const { store, recording } = setup();
      const clock = vi.spyOn(performance, "now").mockReturnValueOnce(start).mockReturnValueOnce(end);
      try {
        await forTextClients("load_protocol", async () => answered, recording)({}, extra());
        await waitForPendingCallRecords(store);
        expect((await store.list(accountKey, new Date()))[0]!.durationMs).toBe(expected);
      } finally { clock.mockRestore(); }
    });
});
