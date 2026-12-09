import type { PoolClient } from "pg";
import { FULL_CALL_LOG_TRUNCATED } from "./research-full-call-log.js";
import { storedResearchRecordGrouping, type ResearchRecordEntry, type ResearchRecordGrouping } from "./research-record.js";

type HistoricalCall = Pick<ResearchRecordEntry, "accountKey" | "tool" | "app" | "receivedAt" | "arguments" | "result">;

export interface ResearchRecordBackfillOptions {
  devAccountReferences?: ReadonlySet<string>;
  /** Uses only the same receipt evidence as a live call. W33 never stored transport metadata. */
  groupHistoricalResearchCall?: (call: HistoricalCall) => ResearchRecordGrouping;
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function recoverFullCallPayload(text: string): { arguments: unknown; result: unknown; cut: boolean } {
  // A historical cut can fall in a property name or string. Preserve the entire scrubbed fragment.
  if (text.endsWith(FULL_CALL_LOG_TRUNCATED)) return { arguments: null, result: text, cut: true };
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    // JSON.parse's own error may expose part of the private payload in an admin log.
    throw new Error("RESEARCH_RECORD_BACKFILL_INVALID_PAYLOAD");
  }
  if (!object(payload) || !Object.hasOwn(payload, "arguments") || !Object.hasOwn(payload, "result")) {
    throw new Error("RESEARCH_RECORD_BACKFILL_INVALID_PAYLOAD");
  }
  const result = payload.result;
  if (object(result) && result.structuredContent != null && Array.isArray(result.content)) {
    const lastText = result.content.findLast((block: unknown) => object(block) && block.type === "text");
    if (object(lastText) && lastText.text === "[same as structuredContent]") {
      lastText.text = JSON.stringify(result.structuredContent);
    }
  }
  return { arguments: payload.arguments, result, cut: false };
}

interface HistoricalRow {
  id: string;
  account_key: string;
  received_at: string;
  app: string;
  route: string;
  tool: string;
  outcome: string;
  payload: string;
  dev_default: boolean;
}

/** Called once inside the transaction which records 0055 in schema_migrations. */
export async function backfillResearchRecord(client: PoolClient, options: ResearchRecordBackfillOptions): Promise<void> {
  // The release drains the old writer first. Keep the sweep and any in-flight inserts outside the snapshot.
  await client.query("LOCK TABLE research_full_call_log IN SHARE MODE");
  if (options.devAccountReferences === undefined) {
    const { rowCount } = await client.query("SELECT 1 FROM research_full_call_log LIMIT 1");
    if (rowCount) throw new Error("RESEARCH_RECORD_BACKFILL_NEEDS_DEV_ACCOUNT_KEYS");
    return;
  }
  // Bound node memory to sixteen 256-KiB W33 payloads per page. Return only eligible content to the migrator.
  const devReferences = [...options.devAccountReferences];
  await client.query(`UPDATE research_use_accounts SET research_record_dev_account = true
    WHERE NOT research_record_dev_account AND left(account_key, 12) = ANY($1::text[])`, [devReferences]);
  // Establish signed target bindings in the order the old server received calls, including tied times.
  let lastTime = "-infinity";
  let lastId = "0";
  for (;;) {
    const { rows } = await client.query<HistoricalRow>(`
      SELECT l.id::text AS id, l.account_key::text AS account_key,
        to_char(l.received_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS received_at,
        l.route, l.app, l.tool, l.outcome, l.payload, left(l.account_key, 12) = ANY($2::text[]) AS dev_default
      FROM research_full_call_log l JOIN research_use_accounts a USING (account_key)
      WHERE (l.received_at,l.id) > ($3::timestamptz,$1::bigint) AND a.status = 'ACTIVE'
        AND coalesce(a.keep_research_record, left(a.account_key, 12) = ANY($2::text[]))
        AND (a.research_record_changed_at IS NULL OR l.received_at >= a.research_record_changed_at)
      ORDER BY l.received_at,l.id LIMIT 16`, [lastId, devReferences, lastTime]);
    if (rows.length === 0) return;
    for (const row of rows) {
      const payload = recoverFullCallPayload(row.payload);
      const grouping = !payload.cut && options.groupHistoricalResearchCall
        ? options.groupHistoricalResearchCall({ accountKey: row.account_key, receivedAt: row.received_at,
          app: row.app, tool: row.tool, arguments: payload.arguments, result: payload.result })
        : {};
      const { rows: appended } = await client.query<{ saved: boolean }>(
        "SELECT append_research_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) AS saved",
        [row.account_key, row.dev_default, "log:" + row.id, row.received_at, row.route, row.app, row.tool,
          row.outcome, JSON.stringify(payload.arguments), JSON.stringify(payload.result),
          storedResearchRecordGrouping(grouping), payload.cut]);
      if (!appended[0]?.saved) throw new Error("RESEARCH_RECORD_BACKFILL_WRITE_FAILED");
    }
    const tail = rows[rows.length - 1]!;
    lastId = tail.id;
    lastTime = tail.received_at;
  }
}
