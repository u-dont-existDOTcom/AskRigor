import assert from "node:assert/strict";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Pool } from "pg";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { ResearchContributorAccessService, type PostgresResearchContributorAccessStore } from "@askrigor/evidence-repository";
import { withoutDeliveryGuidance } from "../apps/research-mcp/src/tool-result.js";
import { signedResearchClients } from "./lib/signed-research-clients.mts";
import { measureMegabyteCalls } from "./research-record-parallel-results-acceptance.mts";

async function until(check: () => Promise<boolean>, message: string) {
  const deadline = performance.now() + 12_000;
  while (!await check()) {
    assert.ok(performance.now() < deadline, message);
    await delay(10);
  }
}

export async function verifySaveDuringErasure(admin: Pool, schema: string, access: PostgresResearchContributorAccessStore,
  identitySecret: Uint8Array, failureDirectory: string, subjects: [string, string], erase: () => Promise<number>) {
  const service = new ResearchContributorAccessService({ store: access, identitySecret });
  const deleting = service.accountKeyForSubject(subjects[0]);
  const recording = service.accountKeyForSubject(subjects[1]);
  const options = { researchContributorAccessService: service,
    researchCallRecord: access.callRecordStore(), researchRecord: access.researchRecordStore(),
    researchFullCallLog: access.fullCallLogStore(), researchRecordFailureDirectory: failureDirectory };
  const { clients, close } = await signedResearchClients(options, [subjects[1]]);
  const locker = await admin.connect();
  try {
    const manifest = (client: Client, note: string) => client.callTool({ name: "get_protocol_manifest",
      arguments: { protocol: "hrp", later_inputs: { research_note: note } } }, undefined, { timeout: 12_000 });

    // Pin exactly one of A's steps. The real erase now holds A's account lock until we let it finish.
    // This gives fast and slow test hosts the same overlap, without blocking any rows belonging to B.
    await locker.query("BEGIN");
    const held = await locker.query(`SELECT pg_backend_pid() AS pid FROM ${schema}.research_record_steps
      WHERE account_key=$1 ORDER BY id LIMIT 1 FOR UPDATE`, [deleting]);
    assert.equal(held.rowCount, 1);
    const deletion = Promise.allSettled([erase()]);
    try {
      await until(async () => (await admin.query(`SELECT EXISTS (SELECT FROM pg_stat_activity
        WHERE $1=ANY(pg_blocking_pids(pid)) AND query LIKE '%delete_research_record(%') AS waiting`, [held.rows[0].pid])).rows[0].waiting,
      "the signed-in deletion did not reach A's locked step");
      let saveMs = 0;
      // Both accounts and the Atlas erasure share the same five write connections.
      const blocked = await measureMegabyteCalls(admin, schema, options, subjects[0], deleting,
        "deleting account during erasure", "missed", async () => {
          await until(async () => (await admin.query(`SELECT count(*)::int AS n FROM pg_stat_activity
            WHERE datname=current_database() AND wait_event_type='Lock'
            AND (query LIKE '%append_research_record(%' OR query LIKE '%append_research_full_call_log(%' OR
                 query LIKE '%note_research_record_failure(%')`)).rows[0].n >= 4, "A's saves never contended for the pool");
          const note = "Independent research while another account is deleting.";
          const start = performance.now();
          const reply = await manifest(clients[0]!, note);
          saveMs = Math.round(performance.now() - start);
          assert.equal(reply.structuredContent?.ok, true);
          assert.match(String(reply.structuredContent?.research_record_guidance), /step was kept/i);
          const result = await admin.query(`SELECT s.arguments_text,r.result_text FROM ${schema}.research_record_steps s
            JOIN ${schema}.research_record_results r USING (account_key,result_hash)
            WHERE s.account_key=$1 AND s.tool='get_protocol_manifest' AND s.arguments_text::jsonb #>> '{later_inputs,research_note}'=$2`,
          [recording, note]);
          assert.equal(result.rowCount, 1);
          assert.deepEqual(JSON.parse(result.rows[0].arguments_text), { protocol: "hrp", later_inputs: { research_note: note } });
          assert.ok(Array.isArray(reply.structuredContent?.ai_guidance), "the structured-only viewer receives the delivery guidance");
          assert.equal(result.rows[0].result_text, JSON.stringify(withoutDeliveryGuidance(reply)));
          assert.equal(JSON.parse(result.rows[0].result_text).structuredContent.ai_guidance, undefined);
        });
      await measureMegabyteCalls(admin, schema, options, subjects[1], recording,
        "independent account during erasure", "saved");
      // The deletion still holds A's row, so even the database notice has to wait for replay.
      const files = (await readdir(failureDirectory)).sort();
      assert.equal(files.length, blocked.length);
      const missedIds: string[] = [];
      for (const name of files) {
        assert.equal(name.slice(0, 64), deleting);
        const notice = /^-(\d{13})-([a-f0-9-]{36})$/u.exec(name.slice(64));
        assert.ok(notice, "the private journal uses only the account, time and event ID");
        const file = await stat(join(failureDirectory, name));
        assert.ok(file.isFile() && file.size === 0 && (file.mode & 0o777) === 0o600);
        missedIds.push(notice[2]!);
      }
      assert.equal(new Set(missedIds).size, blocked.length);
      const notices = await admin.query(`SELECT call_id FROM ${schema}.research_record_failures WHERE account_key=$1`, [deleting]);
      assert.equal(notices.rowCount, 0);
      return { saveMs, missed: blocked.length, files, missedIds };
    } finally {
      await locker.query("ROLLBACK");
      const [erased] = await deletion;
      if (erased.status === "rejected") throw erased.reason;
      console.log(JSON.stringify({ case_g_erasure_ms_including_test_hold: erased.value }));
    }
  } finally {
    locker.release();
    await close();
  }
}

/** A function setting follows its operation even when a caller wraps it in a transaction on the same connection. */
export async function verifySaveLockPolicy(admin: Pool, schema: string) {
  const session = await admin.connect();
  try {
    const policies = await session.query(`SELECT proname, coalesce(proconfig,'{}') AS settings FROM pg_proc p
      JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=$1 AND
      (proname,pronargs) IN (('append_research_full_call_log',13),('append_research_record',12),
        ('note_research_record_failure',6),('delete_research_record',3)) ORDER BY proname`, [schema]);
    assert.equal(policies.rowCount, 4);
    for (const { proname, settings } of policies.rows) {
      const locks = (settings as string[]).filter(s => s.startsWith("lock_timeout="));
      assert.deepEqual(locks, proname === "delete_research_record" ? [] : ["lock_timeout=200ms"], proname);
    }
    await session.query("BEGIN");
    await session.query("SET LOCAL lock_timeout = '7s'");
    await session.query(`SELECT ${schema}.append_research_record(NULL,false,'synthetic-probe',now(),'/mcp','unknown',
      'get_protocol_manifest','answered','{}','{}','{}',false)`);
    assert.equal((await session.query("SHOW lock_timeout")).rows[0].lock_timeout, "7s");
    await session.query(`SELECT ${schema}.delete_research_record(NULL,'all')`);
    assert.equal((await session.query("SHOW lock_timeout")).rows[0].lock_timeout, "7s");
  } finally {
    await session.query("ROLLBACK");
    session.release();
  }
}
