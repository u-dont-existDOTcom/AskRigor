import type { Pool } from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PostgresResearchRecordStore, type ResearchRecordEntry } from "../packages/evidence-repository/src/research-record.js";

const entry: ResearchRecordEntry = {
  accountKey: "a".repeat(64), callId: "synthetic-parallel-step", receivedAt: "2026-12-09T00:00:00.000Z",
  route: "/mcp", app: "chatgpt", tool: "get_protocol_manifest", outcome: "answered",
  arguments: { protocol: "hrp" }, result: { content: [{ type: "text", text: "Synthetic result" }] },
};
const lockError = Object.assign(new Error("lock not available"), { code: "55P03" });

function fixture() {
  const query = vi.fn<(sql: string, values: unknown[]) => Promise<{ rows: { saved: boolean }[] }>>();
  // No connect() method: every attempt must go through the pool's auto-releasing query.
  const store = new PostgresResearchRecordStore({ query } as unknown as Pick<Pool, "query">);
  return { store, query };
}

describe("research record append after a lock timeout", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("backs off between attempts and saves the same event with its complete original payload", async () => {
    const { store, query } = fixture();
    query.mockRejectedValueOnce(lockError).mockRejectedValueOnce(lockError)
      .mockRejectedValueOnce(lockError).mockResolvedValue({ rows: [{ saved: true }] });
    const outcome = store.append(entry, false).catch(error => error);
    for (const [index, wait] of [40, 80, 160].entries()) {
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(query).toHaveBeenCalledTimes(index + 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(query).toHaveBeenCalledTimes(index + 2);
    }
    expect(await outcome).toBe(true);
    const [first] = query.mock.calls;
    expect(first[1]).toEqual([entry.accountKey, false, entry.callId, entry.receivedAt, entry.route, entry.app,
      entry.tool, entry.outcome, JSON.stringify(entry.arguments), JSON.stringify(entry.result), {}]);
    for (const attempt of query.mock.calls.slice(1)) expect(attempt).toEqual(first);
  });

  it("returns the last lock error after four unsuccessful attempts", async () => {
    const { store, query } = fixture();
    const last = Object.assign(new Error("still locked"), { code: "55P03" });
    query.mockRejectedValueOnce(lockError).mockRejectedValueOnce(lockError).mockRejectedValueOnce(lockError).mockRejectedValue(last);
    const outcome = store.append(entry, false).catch(error => error);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await outcome).toBe(last);
    expect(query).toHaveBeenCalledTimes(4);
  });

  it("stops when the backoff and another 200 ms lock wait would exceed the retry budget", async () => {
    const { store, query } = fixture();
    query.mockImplementation(() => new Promise((_resolve, reject) => setTimeout(() => reject(lockError), 1_000)));
    const outcome = store.append(entry, false).catch(error => error);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(vi.getTimerCount()).toBe(0);
    expect(await outcome).toBe(lockError);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("checks the remaining time again if the backoff timer woke late", async () => {
    const { store, query } = fixture();
    const clock = vi.spyOn(performance, "now").mockReturnValue(0);
    query.mockRejectedValue(lockError);
    const outcome = store.append(entry, false).catch(error => error);
    await vi.advanceTimersByTimeAsync(1);
    clock.mockReturnValue(1_050);
    await vi.advanceTimersByTimeAsync(39);
    expect(query).toHaveBeenCalledTimes(1);
    expect(await outcome).toBe(lockError);
  });

  it("leaves a refused or erased step unsaved without retrying", async () => {
    const { store, query } = fixture();
    query.mockResolvedValue({ rows: [{ saved: false }] });
    expect(await store.append(entry, false)).toBe(false);
    expect(query).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["08006", "57014", "23514"])("propagates database error %s without retrying", async code => {
    const { store, query } = fixture();
    const error = Object.assign(new Error("synthetic database error"), { code });
    query.mockRejectedValue(error);
    await expect(store.append(entry, false)).rejects.toBe(error);
    expect(query).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

it("projects a direct database append and its pending result before serializing either SQL argument", async () => {
  const { store, query } = fixture();
  query.mockResolvedValue({ rows: [{ saved: true }] });
  const privateResult = { content: [{ type: "text", text: "invented-private-cobalt" }] };
  for (const replyState of ["disconnected", "completed_after_disconnect"] as const) {
    await store.append({ ...entry, tool: "get_youtube_video", result: privateResult, grouping: { replyState } }, false);
  }
  for (const [, args] of query.mock.calls) {
    expect(JSON.stringify(args)).not.toContain("invented-private-cobalt");
    expect(JSON.parse(args[9] as string)).toEqual({ omitted: "youtube_result" });
  }
});
