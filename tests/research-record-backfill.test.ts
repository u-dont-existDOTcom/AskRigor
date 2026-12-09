import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import { FULL_CALL_LOG_TRUNCATED } from "../packages/evidence-repository/src/research-full-call-log.js";
import { backfillResearchRecord, prepareResearchRecordBackfill, recoverFullCallPayload } from "../packages/evidence-repository/src/research-record-backfill.js";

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
    const sha = "a".repeat(64);
    const query = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [{ migration_sha256: sha, has_history: true }] });
    await expect(prepareResearchRecordBackfill({ query } as unknown as PoolClient, sha, {}))
      .rejects.toThrowError("RESEARCH_RECORD_BACKFILL_NEEDS_DEV_ACCOUNT_KEYS");
    expect(query.mock.calls[0][0]).toContain("ON CONFLICT (singleton) DO NOTHING");
    expect(query.mock.calls[0][1]).toEqual([sha, expect.stringMatching(/^[0-9a-f]{64}$/u)]);
  });

  it("rejects a change in the schema digest while an interrupted import is pending", async () => {
    const query = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [{ migration_sha256: "a".repeat(64), has_history: false }] });
    await expect(prepareResearchRecordBackfill({ query } as unknown as PoolClient, "b".repeat(64), {}))
      .rejects.toThrowError("MIGRATION_SHA256_MISMATCH");
  });

  it("keeps a digest of the developer list and rejects a different list when resuming", async () => {
    const schemaHash = "a".repeat(64);
    const references = ["0123456789ab", "abcdef987654"];
    let saved: string | undefined;
    const query = vi.fn(async (_sql: string, values?: string[]) => {
      if (values) saved ??= values[1];
      return { rows: [{ migration_sha256: schemaHash, dev_list_sha256: saved, has_history: true }] };
    });
    const prepare = (keys: string[]) => prepareResearchRecordBackfill({ query } as unknown as PoolClient,
      schemaHash, { devAccountReferences: new Set(keys) });
    await prepare(references);
    await prepare([...references].reverse());
    await expect(prepare(references.slice(0, 1))).rejects.toThrow("RESEARCH_RECORD_BACKFILL_DEV_ACCOUNT_KEYS_CHANGED");
    for (const ref of references) expect(JSON.stringify(query.mock.calls)).not.toContain(ref);
  });

  it("checks consent before returning payloads, preserves the source identity and groups only intact calls", async () => {
    const key = "a".repeat(64);
    const row = { id: "10", call_id: null, account_key: key, received_at: "2026-12-08T01:02:03Z", app: "chatgpt", route: "/mcp",
      tool: "read_source", outcome: "answered", dev_default: true, payload: '{"arguments":{"id":"a"},"result":null}' };
    const cut = { ...row, id: "11", call_id: "99f10aa4-54e5-450a-a806-5a2b397bca1a", payload: '{"arguments":' + FULL_CALL_LOG_TRUNCATED };
    let firstPage = true;
    const query = vi.fn(async (sql: string, _args?: unknown[]) => {
      if (sql.includes("FROM research_full_call_log l")) {
        const rows = firstPage ? [row, cut] : [];
        firstPage = false;
        return { rows };
      }
      return { rows: sql.includes("SELECT append_research_record(") ? [{ saved: true }] : [] };
    });
    const grouping = vi.fn(() => ({ receipts: ["b".repeat(64)], targetDigest: "c".repeat(12), question: "Paper \u0000\uD800" }));
    const devReferences = [key.slice(0, 12)];
    await backfillResearchRecord({ query } as unknown as PoolClient, {
      devAccountReferences: new Set(devReferences), groupHistoricalResearchCall: grouping,
    });
    expect(query.mock.calls[1][0]).toContain("SET research_record_dev_account = true");
    expect(query.mock.calls[1][1]).toEqual([devReferences]);
    const [select, parameters] = query.mock.calls[4]!;
    expect(select).toContain("a.status = 'ACTIVE'");
    expect(select).toContain("coalesce(a.keep_research_record, left(a.account_key, 12) = ANY(");
    expect(select).toContain("l.id <= p.upper_id AND (l.received_at,l.id) > (p.last_received_at,p.last_id)");
    expect(select).toContain("ORDER BY l.received_at,l.id LIMIT 16");
    expect(parameters).toEqual([devReferences]);
    expect(query.mock.calls.slice(7, 11)).toEqual([
      [expect.stringContaining("UPDATE research_full_call_log SET call_id"), [[row.id]]],
      [expect.stringContaining("UPDATE research_record_import_progress SET last_received_at"), [cut.received_at, cut.id]],
      ["COMMIT"], ["BEGIN"],
    ]);
    expect(query.mock.lastCall).toEqual(["DELETE FROM research_record_import_progress WHERE singleton"]);
    expect(grouping).toHaveBeenCalledExactlyOnceWith({
      accountKey: key, receivedAt: row.received_at, app: row.app, tool: row.tool, arguments: { id: "a" }, result: null,
    });
    expect(query.mock.calls[5][1]).toEqual([key, true, "log:10", row.received_at, row.route, row.app, row.tool,
      row.outcome, '{"id":"a"}', 'null', { receipts: ["b".repeat(64)], targetDigest: "c".repeat(12), question: "Paper ��" }, false]);
    expect(query.mock.calls[6][1]).toEqual([key, true, cut.call_id, row.received_at, row.route, row.app, row.tool,
      row.outcome, "null", JSON.stringify(cut.payload), {}, true]);
  });

  it.each([true, false])("checks whether a declined import is still eligible before advancing its cursor (%s)", async eligible => {
    let next = true;
    const query = vi.fn(async (sql: string) => {
      if (sql.includes("FROM research_full_call_log l") && next) {
        next = false;
        return { rows: [{ id: "7", received_at: "2026-12-08T01:02:03Z", payload: '{"arguments":null,"result":null}' }] };
      }
      if (sql.includes("SELECT append_research_record(")) return { rows: [{ saved: false }] };
      if (sql.includes("SELECT research_record_writable(")) return { rows: [{ eligible }] };
      return { rows: [] };
    });
    const run = backfillResearchRecord({ query } as unknown as PoolClient, { devAccountReferences: new Set() });
    if (eligible) await expect(run).rejects.toThrowError("RESEARCH_RECORD_BACKFILL_WRITE_FAILED");
    else await expect(run).resolves.toBeUndefined();
    expect(query.mock.calls.some(([sql]) => sql.includes("UPDATE research_record_import_progress"))).toBe(!eligible);
  });
});
