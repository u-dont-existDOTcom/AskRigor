import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import { FULL_CALL_LOG_TRUNCATED } from "../packages/evidence-repository/src/research-full-call-log.js";
import { backfillResearchRecord, recoverFullCallPayload } from "../packages/evidence-repository/src/research-record-backfill.js";

describe("W33 research record backfill", () => {
  it("restores the text copy of structured content and preserves earlier literal text and all other blocks", () => {
    const data = { title: "Synthetic paper", matches: 2 };
    const marker = "[same as structuredContent]";
    const result = { structuredContent: data, content: [
      { type: "text", text: marker }, { type: "text", text: marker, annotations: { priority: 1 } },
      { type: "image", data: "", mimeType: "image/png" },
    ] };
    const original = JSON.stringify({ arguments: { terms: ["a", "b"] }, result });
    expect(recoverFullCallPayload(original)).toEqual({ arguments: { terms: ["a", "b"] }, result: {
      ...result, content: [result.content[0], { ...result.content[1], text: JSON.stringify(data) }, result.content[2]],
    }, cut: false });
  });

  it("preserves the exact available fragment when the old log cut within an argument", () => {
    const fragment = '{"arguments":{"title":"synthetic' + FULL_CALL_LOG_TRUNCATED;
    expect(recoverFullCallPayload(fragment)).toEqual({ arguments: null, result: fragment, cut: true });
  });

  it("rejects unexpected incomplete records without echoing any private content in an error", () => {
    for (const bad of ['{"private":private-value', 'null', '{"result":"private-value"}']) {
      expect(() => recoverFullCallPayload(bad)).toThrowError(/^RESEARCH_RECORD_BACKFILL_INVALID_PAYLOAD$/u);
    }
  });

  it("requires the migration's explicit dev list if there is anything to copy", async () => {
    const query = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({ rowCount: 1 });
    await expect(backfillResearchRecord({ query } as unknown as PoolClient, {}))
      .rejects.toThrowError("RESEARCH_RECORD_BACKFILL_NEEDS_DEV_ACCOUNT_KEYS");
    expect(query).toHaveBeenCalledTimes(2);
  });

  it("checks consent before returning payloads, preserves the source identity and groups only intact calls", async () => {
    const key = "a".repeat(64);
    const row = { id: "10", account_key: key, received_at: "2026-12-08T01:02:03Z", app: "chatgpt", route: "/mcp",
      tool: "read_source", outcome: "answered", dev_default: true, payload: '{"arguments":{"id":"a"},"result":null}' };
    const cut = { ...row, id: "11", payload: '{"arguments":' + FULL_CALL_LOG_TRUNCATED };
    const query = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [row, cut] })
      .mockResolvedValueOnce({ rows: [{ saved: true }] }).mockResolvedValueOnce({ rows: [{ saved: true }] })
      .mockResolvedValueOnce({ rows: [] });
    const grouping = vi.fn(() => ({ receipts: ["b".repeat(64)], targetDigest: "c".repeat(12), question: "Paper \u0000\uD800" }));
    const devReferences = [key.slice(0, 12)];
    await backfillResearchRecord({ query } as unknown as PoolClient, {
      devAccountReferences: new Set(devReferences), groupHistoricalResearchCall: grouping,
    });
    expect(query.mock.calls[1][0]).toContain("SET research_record_dev_account = true");
    expect(query.mock.calls[1][1]).toEqual([devReferences]);
    expect(query.mock.calls[2][0]).toContain("a.status = 'ACTIVE'");
    expect(query.mock.calls[2][0]).toContain("coalesce(a.keep_research_record, left(a.account_key, 12) = ANY(");
    expect(query.mock.calls[2][0]).toContain("ORDER BY l.received_at,l.id");
    expect(query.mock.calls[2][1]).toEqual(["0", devReferences, "-infinity"]);
    expect(query.mock.calls[5][1]).toEqual(["11", devReferences, cut.received_at]);
    expect(grouping).toHaveBeenCalledExactlyOnceWith({
      accountKey: key, receivedAt: row.received_at, app: row.app, tool: row.tool, arguments: { id: "a" }, result: null,
    });
    expect(query.mock.calls[3][1]).toEqual([key, true, "log:10", row.received_at, row.route, row.app, row.tool,
      row.outcome, '{"id":"a"}', 'null', { receipts: ["b".repeat(64)], targetDigest: "c".repeat(12), question: "Paper ��" }, false]);
    expect(query.mock.calls[4][1]).toEqual([key, true, "log:11", row.received_at, row.route, row.app, row.tool,
      row.outcome, "null", JSON.stringify(cut.payload), {}, true]);
  });

  it("aborts the transaction if an eligible row could not be copied", async () => {
    const query = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [
      { id: "7", payload: '{"arguments":null,"result":null}' },
    ] }).mockResolvedValueOnce({ rows: [{ saved: false }] });
    await expect(backfillResearchRecord({ query } as unknown as PoolClient, { devAccountReferences: new Set() }))
      .rejects.toThrowError("RESEARCH_RECORD_BACKFILL_WRITE_FAILED");
  });
});
