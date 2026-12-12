import { describe, expect, it, vi } from "vitest";
import { printResearchRecord, researchRecordReaderRequest } from "../scripts/read-research-record.mts";

const accountKey = "a".repeat(64);
const groupId = "b".repeat(64);
const from = "2024-12-01T00:00:00.000Z";
const to = "2024-12-02T00:00:00.000Z";
const timestamp = "2024-12-01T00:12:30.123456Z";

describe("private research record terminal reader", () => {
  it("requires an interactive terminal and one account reference or key for summaries and steps", () => {
    for (const args of [["list", accountKey], ["steps", accountKey, groupId, from, to], ["hints", accountKey, from, to]]) {
      expect(() => researchRecordReaderRequest(args, false)).toThrow("interactive terminal");
    }
    for (const args of [[], ["list"], ["list", accountKey.slice(0, 11)], ["list", accountKey, groupId], ["hints", accountKey], ["hints", accountKey, to, from],
      ["hints", accountKey, groupId, from, to],
      ["steps", accountKey, "*", from, to], ["steps", accountKey, groupId, to, from],
      ["steps", accountKey, groupId, "2024-02-30T00:00:00Z", to],
      ["steps", accountKey, groupId, "2024-12-01T00:00:00-03:00", to]]) {
      expect(() => researchRecordReaderRequest(args, true)).toThrow("Usage");
    }
    for (const group of [groupId, "ungrouped", "all"]) {
      expect(researchRecordReaderRequest(["steps", accountKey, group, from, to], true)).toEqual({
        mode: "steps", accountKey, groupId: group, from, to,
      });
    }
  });

  it("lists this account’s groups and missing-step notices without reading any payloads", async () => {
    const groups = [{ id: groupId, day: "2024-12-01", question: "Which papers", app: "chatgpt",
      stepCount: 4, finalized: true, findingsSaved: false }];
    const notices = [{ day: "2024-12-01", kind: "failed" as const, count: 2 }];
    const store = { hintCounts: vi.fn(), list: vi.fn(async () => ({ groups, notices })), steps: vi.fn() };
    const lines: string[] = [];
    await printResearchRecord(store, researchRecordReaderRequest(["list", accountKey], true), async (line) => { lines.push(line); }, vi.fn());
    expect(store.list).toHaveBeenCalledExactlyOnceWith(accountKey);
    expect(store.steps).not.toHaveBeenCalled();
    expect(lines.map((line) => JSON.parse(line))).toEqual([{ group: groups[0] }, { notice: notices[0] }]);
  });

  it("prints only each app's counts for the selected account and UTC window, including zeroes", async () => {
    const counts = ["chatgpt", "claude", "gemini", "other", "unknown"].map((app) => ({
      app, total: app === "chatgpt" ? 3 : 0, withConversationHint: app === "chatgpt" ? 2 : 0,
    }));
    const store = { hintCounts: vi.fn().mockResolvedValue(counts), list: vi.fn(), steps: vi.fn() };
    const lines: string[] = [];
    const reference = accountKey.slice(0, 12);
    const request = researchRecordReaderRequest(["hints", reference, from, to], true);
    expect(request).toEqual({ mode: "hints", accountKey: reference, from, to });
    await printResearchRecord(store, request, async (line) => { lines.push(line); }, async () => [accountKey]);
    expect(store.hintCounts).toHaveBeenCalledExactlyOnceWith(accountKey, from, to);
    expect(lines.map((line) => JSON.parse(line))).toEqual(counts);
    expect(store.steps).not.toHaveBeenCalled();
    expect(store.list).not.toHaveBeenCalled();
  });

  it("resolves a unique displayed reference only within accounts with saved records", async () => {
    const ref = accountKey.slice(0, 12);
    const request = researchRecordReaderRequest(["list", ref], true);
    const resolve = vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([accountKey, ref + "b".repeat(52)])
      .mockResolvedValueOnce([groupId]).mockResolvedValueOnce([accountKey]);
    const store = { hintCounts: vi.fn(), list: vi.fn().mockResolvedValue({ groups: [], notices: [] }), steps: vi.fn() };
    const print = vi.fn();
    await printResearchRecord(store, request, print, resolve);
    await expect(printResearchRecord(store, request, print, resolve)).rejects.toThrow("multiple accounts");
    await expect(printResearchRecord(store, request, print, resolve)).rejects.toThrow("Invalid account reference match");
    expect(store.list).not.toHaveBeenCalled();
    await printResearchRecord(store, request, print, resolve);
    expect(store.list).toHaveBeenCalledExactlyOnceWith(accountKey);
    expect(resolve.mock.calls).toEqual([[ref], [ref], [ref], [ref]]);
    expect(store.steps).not.toHaveBeenCalled();
    expect(print).not.toHaveBeenCalled();
  });

  it("prints the YouTube omission and the error code in the operator's record", async () => {
    const row = { tool: "get_youtube_video", result: { omitted: "youtube_result", error_code: "invented_refusal" } };
    const store = { hintCounts: vi.fn(), list: vi.fn(), steps: vi.fn().mockResolvedValue([row]) };
    const print = vi.fn();
    await printResearchRecord(store, researchRecordReaderRequest(["steps", accountKey, groupId, from, to], true), print, vi.fn());
    expect(JSON.parse(print.mock.calls[0]![0])).toMatchObject({
      result: "What YouTube returned for this step is not kept.", errorCode: "invented_refusal",
    });
  });

  it("pages by exact time and id, including retained older steps and the complete payload in terminal-safe JSON", async () => {
    const payload = { content: [{ type: "text", text: "x".repeat(260 * 1024) + "\u001b[2J\u009b\u202e\n" }],
      structuredContent: { results: [1, 2, 3] } };
    const rows = ["1", "2", "3", "4", "5"].map((id) => ({ id, receivedAt: timestamp, route: "/mcp", app: "chatgpt",
      tool: "read_paper", outcome: "ok", arguments: { query: "synthetic\\quoted" }, result: payload, cut: false }));
    const store = { hintCounts: vi.fn(), list: vi.fn(), steps: vi.fn().mockResolvedValueOnce(rows.slice(0, 4)).mockResolvedValueOnce(rows.slice(4)) };
    const lines: string[] = [];
    await printResearchRecord(store, researchRecordReaderRequest(["steps", accountKey, groupId, from, to], true), async (line) => { lines.push(line); }, vi.fn());
    expect(store.list).not.toHaveBeenCalled();
    expect(store.steps.mock.calls).toEqual([
      [accountKey, groupId, { from, to, limit: 4 }],
      [accountKey, groupId, { from, to, limit: 4, after: { receivedAt: timestamp, id: "4" } }],
    ]);
    expect(lines.map((line) => JSON.parse(line))).toEqual(rows);
    expect(lines.every((line) => !/[\u001b\u009b\u202e\n]/u.test(line))).toBe(true);
  });
});
