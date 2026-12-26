import type { Pool } from "pg";
import { researchInputFingerprint } from "./research-input-fingerprint.js";
import { storedResearchArguments, storedResearchResult } from "./research-stored-result.js";
import { storedResearchQuestion } from "./research-record.js";
import { FULL_CALL_LOG_TRUNCATED, readYoutubeFullCallPayload, safeOrdinaryFullCallFragment, storedFullCallPayload } from "./research-full-call-log.js";

export type CleanupCounts = { examined: number; steps_changed: number; logs_changed: number; results_removed: number; cut: number; disappeared: number };

/** Run only with the migrator role, after the new writers are in service. Each transaction locks the
 * account before reading a row, the same order as appends and erasures. Restarting from zero is safe. */
export async function cleanStoredResearchInputs(pool: Pool, schema: string, secret: Uint8Array): Promise<CleanupCounts> {
  if (!/^[a-z][a-z0-9_]{0,62}$/u.test(schema) || secret.byteLength < 32) throw new Error("RESEARCH_INPUT_CLEANUP_CONFIG");
  const counts: CleanupCounts = { examined: 0, steps_changed: 0, logs_changed: 0, results_removed: 0, cut: 0, disappeared: 0 };
  for (const table of ["research_record_steps", "research_full_call_log"] as const) {
    const { rows: [bound] } = await pool.query<{ upper: string }>(`SELECT coalesce(max(id),0)::text AS upper FROM ${schema}.${table}`);
    let cursor = "0";
    for (;;) {
      const { rows: page } = await pool.query<{ id: string; account_key: string }>(
        `SELECT id::text, account_key::text FROM ${schema}.${table} WHERE id > $1 AND id <= $2 ORDER BY id LIMIT 16`, [cursor, bound!.upper]);
      if (!page.length) break;
      for (const target of page) {
        cursor = target.id;
        counts.examined++;
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const locked = await client.query(`SELECT account_key FROM ${schema}.research_use_accounts WHERE account_key=$1 FOR UPDATE`, [target.account_key]);
          if (!locked.rowCount) { counts.disappeared++; await client.query("COMMIT"); continue; }
          const fingerprint = researchInputFingerprint(secret, target.account_key);
          if (table === "research_record_steps") {
            const { rows: [row] } = await client.query<{ tool: string; arguments_text: string; result_text: string; result_hash: Buffer; cut: boolean; question: string | null }>(
              `SELECT s.tool,s.arguments_text,s.result_hash,s.cut,s.question,r.result_text FROM ${schema}.research_record_steps s
                 JOIN ${schema}.research_record_results r USING (account_key,result_hash)
                 WHERE s.id=$1 AND s.account_key=$2 FOR UPDATE OF s`, [target.id, target.account_key]);
            if (!row) { counts.disappeared++; await client.query("COMMIT"); continue; }
            let args = JSON.parse(row.arguments_text), result = JSON.parse(row.result_text);
            if (row.cut) {
              counts.cut++;
              if (typeof result === "string" && result.endsWith(FULL_CALL_LOG_TRUNCATED) && !safeOrdinaryFullCallFragment(row.tool, result)) {
                const recovered = readYoutubeFullCallPayload(row.tool, result, fingerprint);
                args = recovered.arguments;
                result = recovered.result ?? { omitted: "incomplete_full_call_payload" };
              }
            }
            const question = row.question === null ? null : storedResearchQuestion(row.question, fingerprint, args);
            const argsText = JSON.stringify(storedResearchArguments(row.tool, args, undefined, fingerprint));
            const resultText = JSON.stringify(storedResearchResult(row.tool, result, undefined, fingerprint, args));
            if (argsText !== row.arguments_text || resultText !== row.result_text || question !== row.question) {
              await client.query(`INSERT INTO ${schema}.research_record_results(account_key,result_hash,result_text)
                VALUES($1,sha256(convert_to($2,'UTF8')),$2) ON CONFLICT DO NOTHING`, [target.account_key, resultText]);
              await client.query(`UPDATE ${schema}.research_record_steps SET arguments_text=$3,result_hash=sha256(convert_to($4,'UTF8')),question=$5
                WHERE id=$1 AND account_key=$2`, [target.id, target.account_key, argsText, resultText, question]);
              const removed = await client.query(`DELETE FROM ${schema}.research_record_results r WHERE r.account_key=$1 AND r.result_hash=$2
                AND NOT EXISTS (SELECT FROM ${schema}.research_record_steps s WHERE s.account_key=r.account_key AND s.result_hash=r.result_hash)`,
                [target.account_key, row.result_hash]);
              counts.results_removed += removed.rowCount ?? 0;
              counts.steps_changed++;
            }
          } else {
            const { rows: [row] } = await client.query<{ tool: string; payload: string; error_code: string | null }>(
              `SELECT tool,payload,error_code FROM ${schema}.research_full_call_log WHERE id=$1 AND account_key=$2 FOR UPDATE`,
              [target.id, target.account_key]);
            if (!row) { counts.disappeared++; await client.query("COMMIT"); continue; }
            if (row.payload.endsWith(FULL_CALL_LOG_TRUNCATED)) counts.cut++;
            const projected = storedFullCallPayload(row.tool, row.payload, row.error_code ?? undefined, fingerprint);
            if (projected !== row.payload) {
              await client.query(`UPDATE ${schema}.research_full_call_log SET payload=$3 WHERE id=$1 AND account_key=$2`,
                [target.id, target.account_key, projected]);
              counts.logs_changed++;
            }
          }
          await client.query("COMMIT");
        } catch {
          await client.query("ROLLBACK").catch(() => undefined);
          // PostgreSQL and JSON errors can quote private values. Never log their messages.
          throw new Error("RESEARCH_INPUT_CLEANUP_FAILED");
        } finally { client.release(); }
      }
    }
  }
  return counts;
}
