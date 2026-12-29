import type { PoolClient } from "pg";
import { researchInputFingerprint, type ResearchInputFingerprint } from "./research-input-fingerprint.js";
import { sha256 } from "./hash.js";
import { isYoutubeResearchTool, storedResearchArguments, storedResearchResult } from "./research-stored-result.js";
import { FULL_CALL_LOG_TRUNCATED, readYoutubeFullCallPayload, safeOrdinaryFullCallFragment } from "./research-full-call-log.js";
import { storedResearchRecordGrouping, type ResearchRecordEntry, type ResearchRecordGrouping } from "./research-record.js";

type HistoricalCall = Pick<ResearchRecordEntry, "accountKey" | "tool" | "app" | "receivedAt" | "arguments" | "result">;

export interface ResearchRecordBackfillOptions {
  devAccountReferences?: ReadonlySet<string>;
  storageFingerprintSecret?: Uint8Array;
  /** For legacy calls, use only their original receipt evidence. Omitted results can carry the digests derived at capture. */
  groupHistoricalResearchCall?: (call: HistoricalCall) => ResearchRecordGrouping;
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function recoverFullCallPayload(text: string, tool?: string, fingerprint?: ResearchInputFingerprint): { arguments: unknown; result: unknown; cut: boolean } {
  // A historical cut can fall inside a protected value or result. Recover complete arguments only.
  if (text.endsWith(FULL_CALL_LOG_TRUNCATED)) {
    if (safeOrdinaryFullCallFragment(tool ?? "", text)) return { arguments: null, result: text, cut: true };
    const recovered = readYoutubeFullCallPayload(tool ?? "", text, fingerprint);
    return { arguments: recovered.arguments, result: recovered.result ?? { omitted: "incomplete_full_call_payload" }, cut: true };
  }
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
  call_id: string | null;
  account_key: string;
  received_at: string;
  app: string;
  route: string;
  tool: string;
  outcome: string;
  error_code: string | null;
  payload: string;
  dev_default: boolean;
}

/** Persist the source high-water mark with the schema. The release drains W33 writes and pauses expiry first. */
export async function prepareResearchRecordBackfill(client: PoolClient, migrationSha256: string,
  options: ResearchRecordBackfillOptions): Promise<void> {
  // The caller provides normalized references. Bind the checkpoint to the same set, independent of its order.
  const devListSha256 = sha256(JSON.stringify([...(options.devAccountReferences ?? [])].sort()));
  await client.query(`INSERT INTO research_record_import_progress(migration_sha256,dev_list_sha256,upper_id)
    SELECT $1,$2,coalesce(max(id),0) FROM research_full_call_log ON CONFLICT (singleton) DO NOTHING`, [migrationSha256, devListSha256]);
  const { rows: [state] } = await client.query<{ migration_sha256: string; dev_list_sha256: string; has_history: boolean }>(
    "SELECT migration_sha256,dev_list_sha256,upper_id > 0 AS has_history FROM research_record_import_progress WHERE singleton");
  if (state?.migration_sha256 !== migrationSha256) throw new Error("MIGRATION_SHA256_MISMATCH migration=0055_research_record");
  if (state.has_history && options.devAccountReferences === undefined) throw new Error("RESEARCH_RECORD_BACKFILL_NEEDS_DEV_ACCOUNT_KEYS");
  if (state.dev_list_sha256 !== devListSha256) throw new Error("RESEARCH_RECORD_BACKFILL_DEV_ACCOUNT_KEYS_CHANGED");
}

/** The caller holds the session migration lock. Leave the ledger and checkpoint deletion in the same final transaction. */
export async function backfillResearchRecord(client: PoolClient, options: ResearchRecordBackfillOptions): Promise<void> {
  const devReferences = [...(options.devAccountReferences ?? [])];
  await client.query("BEGIN");
  // Mark every matching account, including accounts with no diagnostic rows. Release these locks before copying.
  await client.query(`UPDATE research_use_accounts SET research_record_dev_account = true
    WHERE NOT research_record_dev_account AND left(account_key, 12) = ANY($1::text[])`, [devReferences]);
  await client.query("COMMIT");
  for (;;) {
    await client.query("BEGIN");
    // Each page holds at most sixteen 256-KiB W33 payloads. Read the durable cursor at full PostgreSQL precision.
    const { rows } = await client.query<HistoricalRow>(`
      SELECT l.id::text AS id, l.call_id::text AS call_id, l.account_key::text AS account_key,
        to_char(l.received_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS received_at,
        l.route, l.app, l.tool, l.outcome, l.error_code, l.payload, left(l.account_key, 12) = ANY($1::text[]) AS dev_default
      FROM research_full_call_log l JOIN research_use_accounts a USING (account_key)
      JOIN research_record_import_progress p ON p.singleton
      WHERE l.id <= p.upper_id AND (l.received_at,l.id) > (p.last_received_at,p.last_id) AND a.status = 'ACTIVE'
        AND coalesce(a.keep_research_record, left(a.account_key, 12) = ANY($1::text[]))
        AND (a.research_record_changed_at IS NULL OR l.received_at >= a.research_record_changed_at)
      ORDER BY l.received_at,l.id LIMIT 16`, [devReferences]);
    if (rows.length === 0) {
      await client.query("DELETE FROM research_record_import_progress WHERE singleton");
      return;
    }
    const importedLegacyIds: string[] = [];
    for (const row of rows) {
      const fingerprint = options.storageFingerprintSecret && researchInputFingerprint(options.storageFingerprintSecret, row.account_key);
      const omitted = isYoutubeResearchTool(row.tool) ? readYoutubeFullCallPayload(row.tool, row.payload, fingerprint) : undefined;
      const payload = omitted ?? recoverFullCallPayload(row.payload, row.tool, fingerprint);
      const grouping = (!payload.cut || omitted && payload.arguments !== null) && options.groupHistoricalResearchCall
        ? options.groupHistoricalResearchCall({ accountKey: row.account_key, receivedAt: row.received_at,
          app: row.app, tool: row.tool, arguments: payload.arguments, result: payload.result })
        : {};
      const { rows: appended } = await client.query<{ saved: boolean }>(
        "SELECT append_research_record($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) AS saved",
        [row.account_key, row.dev_default, row.call_id ?? "log:" + row.id, row.received_at, row.route, row.app, row.tool,
          row.outcome, JSON.stringify(storedResearchArguments(row.tool, payload.arguments, undefined, fingerprint)),
          JSON.stringify(storedResearchResult(row.tool, payload.result, row.error_code ?? undefined, fingerprint, payload.arguments)),
          storedResearchRecordGrouping({ ...grouping, ...omitted?.grouping }, fingerprint, payload.arguments), payload.cut]);
      if (!appended[0]?.saved) {
        // The append locked this account. A pause, erasure or revocation since the page read can disqualify the row.
        const { rows: [check] } = await client.query<{ eligible: boolean }>(
          "SELECT research_record_writable($1,$2,$3) AS eligible", [row.account_key, row.dev_default, row.received_at]);
        if (check?.eligible !== false) throw new Error("RESEARCH_RECORD_BACKFILL_WRITE_FAILED");
      } else if (row.call_id === null) {
        importedLegacyIds.push(row.id);
      }
    }
    if (importedLegacyIds.length) {
      // The unlogged table can lose its identity sequence on crash. Mark these exact source rows in the same
      // transaction as their durable steps; a new legacy row reusing an integer ID will lack this stamp.
      await client.query("UPDATE research_full_call_log SET call_id = lpad(to_hex(id),32,'0')::uuid " +
        "WHERE id = ANY($1::bigint[]) AND call_id IS NULL", [importedLegacyIds]);
    }
    const tail = rows[rows.length - 1]!;
    await client.query("UPDATE research_record_import_progress SET last_received_at = $1, last_id = $2 WHERE singleton",
      [tail.received_at, tail.id]);
    await client.query("COMMIT");
  }
}
