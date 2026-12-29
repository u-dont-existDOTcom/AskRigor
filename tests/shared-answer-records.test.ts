import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
import { PostgresResearchFullCallLogStore, PostgresResearchRecordStore,
  capProjectedFullCallPayload, storedFullCallPayload, storedResearchArguments, storedResearchResult,
  type ResearchRecordEntry, type ResearchFullCallLogEntry } from "@askrigor/evidence-repository";
import { fullCallLogPayload } from "../apps/research-mcp/src/research-full-call-log.js";
import { ResearchRecordCapture } from "../apps/research-mcp/src/research-record-capture.js";

const tool = "manage_research_access";
const when = "2026-12-29T12:00:00.000Z";
const copy = { question: "W374QuestionCanary", answer: "W374AnswerCanary", improve: "W374ImproveCanary", confirmed: true };
const code = "sa1-" + "X".repeat(22);
const extra = "W374RefusalCanary";
const privateWords = [...Object.values(copy).filter((value): value is string => typeof value === "string"), code, extra];
const args = { action: "share_answer", later_inputs: { sharedAnswer: copy, research_note: extra }, [extra]: code };
const successBody = { ok: true, sharedAnswer: { code, expiresAt: when, kept: extra } };
const shareResult = { content: [{ type: "text", text: "Sent: " + code }, { type: "text", text: JSON.stringify(successBody) }],
  structuredContent: successBody, _meta: { echo: copy } };
const refusal = { isError: true, content: [{ type: "text", text: JSON.stringify(args) + extra }],
  structuredContent: { ok: false, problems: [copy.question, extra], error: { code: "invalid_request", message: copy.answer } },
  request: args };
const deletionArgs = { action: "delete_shared_answer", later_inputs: { shareCode: code }, bad: copy };
const deletion = (deleted: boolean) => ({ content: [{ type: "text", text: code + extra }],
  structuredContent: { ok: true, sharedAnswerDeleted: deleted }, _meta: { code } });
const expectedShare = { structuredContent: { ok: true, sharedAnswerSaved: true } };
const expectedDeletion = (deleted: boolean) => ({ structuredContent: { ok: true, sharedAnswerDeleted: deleted } });
const log = (input: unknown, result: unknown) => JSON.parse(fullCallLogPayload(input, result, [], { tool }));

function noPrivate(value: unknown) {
  const encoded = JSON.stringify(value);
  for (const sentinel of privateWords) expect(encoded, sentinel).not.toContain(sentinel);
  expect(encoded).not.toContain('"sharedAnswer"'); // no raw copy or code fields; Saved/Deleted marker is distinct
  expect(encoded).not.toContain("shareCode");
}

function recordFixture() {
  const rows: ResearchRecordEntry[] = [];
  const capture = new ResearchRecordCapture({ preference: async () => true,
    append: async row => { rows.push(structuredClone(row)); return true; }, noteFailure: vi.fn() });
  return { rows, capture };
}
const base = { accountKey: "a".repeat(64), receivedAt: when, app: "chatgpt", route: "/mcp", tool, outcome: "answered" };
const id = "8a9b4e51-a4e4-4e88-940d-4a3950de84cb";

describe("W374 part 3: only the share/delete event survives in the two optional account records", () => {
  it.each([
    ["share", args, shareResult, "answered", expectedShare],
    ["share refusal", args, refusal, "refused", null],
    ["RPC refusal, malformed copy", { action: "share_answer", later_inputs: JSON.stringify({ sharedAnswer: copy }), other: code },
      { code: -32602, message: JSON.stringify(copy) + code }, "refused", null],
    ["delete", deletionArgs, deletion(true), "answered", expectedDeletion(true)],
    ["delete absent", deletionArgs, deletion(false), "answered", expectedDeletion(false)],
    ["delete refusal", deletionArgs, refusal, "refused", null],
  ] as const)("both write paths retain only the action and known outcome: %s", async (_label, input, result, outcome, expected) => {
    const before = structuredClone({ input, result });
    const { rows, capture } = recordFixture();
    expect(await capture.finished({ ...base, outcome, arguments: input, result }, {}, [], { callId: id }))
      .toBe("This step was kept without the shared copy or its code.");
    expect(rows).toHaveLength(1);
    const saved = rows[0]!;
    expect(saved).toMatchObject({ receivedAt: when, outcome, arguments: { action: input.action }, callId: id });
    expect(saved.arguments).toEqual({ action: input.action });
    expect(saved.result).toEqual(expected);
    noPrivate(saved);
    const diagnostic = log(input, result);
    expect(diagnostic).toEqual({ arguments: { action: input.action }, result: expected });
    noPrivate(diagnostic);
    expect({ input, result }).toEqual(before); // the tool and the user's live reply are unaffected
  });

  it.each([
    ["wrong action, copy", { action: "share", later_inputs: { sharedAnswer: copy } }, "unrecognized"],
    ["wrong action, code", { action: extra, later_inputs: { shareCode: code } }, "unrecognized"],
    ["missing action, copy", { later_inputs: { sharedAnswer: copy } }, "unrecognized"],
    ["missing action, code", { later_inputs: { shareCode: code } }, "unrecognized"],
    ["top-level copy", { action: "inspect", sharedAnswer: copy }, "inspect"],
    ["top-level code", { shareCode: code }, "unrecognized"],
    ["recognized action, copy in serialized later inputs", { action: "revoke", later_inputs: JSON.stringify({ sharedAnswer: copy }) }, "revoke"],
    ["invalid field still counts", { action: "inspect", later_inputs: { shareCode: null }, echo: code }, "inspect"],
  ] as const)("protects an explicitly supplied copy/code even when the call is invalid: %s", async (_label, input, action) => {
    const event = { arguments: { action }, result: null };
    const { rows, capture } = recordFixture();
    await capture.finished({ ...base, outcome: "refused", arguments: input, result: refusal }, {}, [], { callId: id });
    expect(rows[0]).toMatchObject({ ...event, receivedAt: when, outcome: "refused" });
    expect(rows[0]!.arguments).toEqual(event.arguments);
    noPrivate(rows);
    expect(log(input, refusal)).toEqual(event);
    const query = vi.fn(async (_sql: string, _values: unknown[]) => ({ rows: [{ saved: true }] }));
    const record = new PostgresResearchRecordStore({ query } as unknown as Pick<Pool, "query">);
    const full = new PostgresResearchFullCallLogStore({ query } as unknown as Pool);
    await record.append({ ...base, outcome: "refused", arguments: input, result: refusal }, false);
    await full.record({ account_key: base.accountKey, received_at: when, duration_ms: 1,
      route: "/mcp", app: "chatgpt", tool, outcome: "refused",
      payload: JSON.stringify({ arguments: input, result: refusal }) }, false);
    const stored = query.mock.calls.map(call => call[1]);
    expect(JSON.parse(String(stored[0]![8]))).toEqual(event.arguments);
    expect(JSON.parse(String(stored[0]![9]))).toBeNull();
    expect(JSON.parse(String(stored[1]![10]))).toEqual(event);
    noPrivate(stored);
  });

  it("keeps neither interrupted inputs nor the eventual code saved with the same event", async () => {
    const { rows, capture } = recordFixture();
    const call = { ...base, arguments: args, result: shareResult };
    await capture.finished(call, {}, [], { callId: id, replyState: "disconnected" });
    await capture.finished(call, {}, [], { callId: id, replyState: "completed_after_disconnect" });
    expect(rows.map(row => ({ id: row.callId, at: row.receivedAt, args: row.arguments, result: row.result, state: row.grouping?.replyState }))).toEqual([
      { id, at: when, args: { action: "share_answer" }, result: null, state: "disconnected" },
      { id, at: when, args: { action: "share_answer" }, result: expectedShare, state: "completed_after_disconnect" },
    ]);
    noPrivate(rows);
    expect(log(args, null)).toEqual({ arguments: { action: "share_answer" }, result: null });
  });

  it("projects before length caps regardless of key order, and discards a raw cut fragment with known action", async () => {
    const huge = copy.answer.repeat(35_000) + code;
    const oversized = { later_inputs: { sharedAnswer: { ...copy, answer: huge } }, action: "share_answer" };
    const { rows, capture } = recordFixture();
    await capture.finished({ ...base, arguments: oversized, result: refusal, outcome: "refused" }, {}, []);
    const text = fullCallLogPayload(oversized, refusal, [], { tool });
    expect(text.length).toBeLessThan(250);
    expect(JSON.parse(text)).toEqual({ arguments: { action: "share_answer" }, result: null });
    expect(rows[0]!.arguments).toEqual({ action: "share_answer" });
    noPrivate(rows); noPrivate(text);
    const rawCut = capProjectedFullCallPayload(JSON.stringify({ arguments: { action: "share_answer", huge }, result: shareResult }));
    expect(rawCut).toContain(copy.answer);
    const query = vi.fn(async (_sql: string, _values: unknown[]) => ({ rows: [{ saved: true }] }));
    const store = new PostgresResearchFullCallLogStore({ query } as unknown as Pool);
    const entry: ResearchFullCallLogEntry = { account_key: base.accountKey, received_at: when, duration_ms: 1,
      route: "/mcp", app: "chatgpt", tool, outcome: "refused", payload: rawCut };
    await store.record(entry, false);
    const values = query.mock.calls[0]![1];
    expect(JSON.parse(String(values[10]))).toEqual({ arguments: { action: "share_answer" }, result: null });
    noPrivate(values);
  });

  it("projects a direct cut through a share field before its value or action can be recovered", async () => {
    const query = vi.fn(async (_sql: string, _values: unknown[]) => ({ rows: [{ saved: true }] }));
    const store = new PostgresResearchFullCallLogStore({ query } as unknown as Pool);
    const huge = copy.answer.repeat(35_000);
    for (const input of [
      { sharedAnswer: { ...copy, answer: huge }, action: "inspect" },
      { action: "inspect", later_inputs: { shareCode: code + huge } },
    ]) {
      const payload = capProjectedFullCallPayload(JSON.stringify({ arguments: input, result: refusal }));
      await store.record({ account_key: base.accountKey, received_at: when, duration_ms: 1, route: "/mcp",
        app: "chatgpt", tool, outcome: "refused", payload }, false);
    }
    expect(JSON.parse(String(query.mock.calls[0]![1][10]))).toEqual({ arguments: { action: "unrecognized" }, result: null });
    expect(JSON.parse(String(query.mock.calls[1]![1][10]))).toEqual({ arguments: { action: "inspect" }, result: null });
    noPrivate(query.mock.calls);
    // Quoting the field name in ordinary prose, even in a cut, is not sending it.
    const ordinary = capProjectedFullCallPayload(JSON.stringify({ arguments: { action: "inspect", later_inputs: {
      research_note: 'Example: "sharedAnswer": ' + huge } }, result: null }));
    await store.record({ account_key: base.accountKey, received_at: when, duration_ms: 1, route: "/mcp",
      app: "chatgpt", tool, outcome: "answered", payload: ordinary }, false);
    expect(query.mock.calls[2]![1][10]).toBe(ordinary);
  });

  it("projects direct new SQL writes too, without changing the historical/read projection", async () => {
    const query = vi.fn(async (_sql: string, _values: unknown[]) => ({ rows: [{ saved: true }] }));
    const record = new PostgresResearchRecordStore({ query } as unknown as Pick<Pool, "query">);
    const full = new PostgresResearchFullCallLogStore({ query } as unknown as Pool);
    const entry = { ...base, callId: id, arguments: args, result: shareResult,
      grouping: { question: copy.question, conversationDigest: code, receipts: [code] } };
    await record.append(entry, false);
    await full.record({ account_key: base.accountKey, received_at: when, duration_ms: 1, route: "/mcp", app: "chatgpt",
      tool, outcome: "answered", payload: JSON.stringify({ arguments: args, result: shareResult }) }, false);
    const recordValues = query.mock.calls[0]![1], fullValues = query.mock.calls[1]![1];
    expect(JSON.parse(String(recordValues[8]))).toEqual({ action: "share_answer" });
    expect(JSON.parse(String(recordValues[9]))).toEqual(expectedShare);
    expect(recordValues[10]).toEqual({});
    expect(JSON.parse(String(fullValues[10]))).toEqual({ arguments: { action: "share_answer" }, result: expectedShare });
    noPrivate(recordValues); noPrivate(fullValues);
    const old = JSON.stringify({ arguments: args, result: shareResult });
    expect(storedResearchArguments(tool, args)).toEqual(args);
    expect(storedResearchResult(tool, shareResult, undefined, undefined, args)).toEqual(shareResult);
    expect(storedFullCallPayload(tool, old)).toBe(old);
    // Reprojecting an already-safe entry at the second writer is idempotent.
    await record.append({ ...entry, arguments: { action: "share_answer" }, result: expectedShare }, false);
    expect(query.mock.calls[2]![1]).toEqual(recordValues);
  });

  it("does not change another action or another tool just because the same words are quoted", async () => {
    const input = { action: "inspect", later_inputs: { research_note: copy.question } };
    const result = { structuredContent: { ok: true, message: code }, content: [{ type: "text", text: copy.answer }] };
    expect(log(input, result)).toEqual({ arguments: input, result });
    expect(JSON.parse(fullCallLogPayload(args, shareResult, [], { tool: "search_pubmed" })))
      .toEqual({ arguments: args, result: { ...shareResult, content: [shareResult.content[0],
        { type: "text", text: "[same as structuredContent]" }] } });
    const { rows, capture } = recordFixture();
    await capture.finished({ ...base, arguments: input, result }, {}, []);
    expect(rows[0]!.arguments).toEqual(input);
    expect(JSON.stringify(rows[0]!.result)).toContain(code);
  });
});
