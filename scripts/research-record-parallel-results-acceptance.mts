import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import type { Pool } from "pg";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { PostgresResearchFullCallLogStore, ResearchContributorAccessService,
  type PostgresResearchContributorAccessStore } from "@askrigor/evidence-repository";
import { researchAccessPoolOptions } from "../apps/research-mcp/src/config.js";
import { RESEARCH_OPERATIONS } from "../apps/research-mcp/src/register-tools.js";
import { PostgresResearchRecordStore } from "../packages/evidence-repository/src/research-record.js";
import { createAccountPostgresPools } from "../packages/evidence-repository/src/runtime-postgres-pool.js";
import { signedResearchClients } from "./research-record-concurrent-append-acceptance.mts";

export async function verifyParallelResults(admin: Pool, accessUrl: string, schema: string,
  access: PostgresResearchContributorAccessStore, identitySecret: Uint8Array, subject: string, failureDirectory: string) {
  const service = new ResearchContributorAccessService({ store: access, identitySecret });
  const account = service.accountKeyForSubject(subject);
  const options = researchAccessPoolOptions({ connectionString: accessUrl, schema, ssl: false, identitySecret });
  const { pool, foregroundPool } = createAccountPostgresPools(options, "research_access");
  const firstConflict = Promise.withResolvers<void>();
  let conflicts = 0;
  pool.on("release", error => {
    if (error && "code" in error && error.code === "55P03" && "where" in error &&
        typeof error.where === "string" && error.where.includes("append_research_record(")) {
      conflicts++;
      firstConflict.resolve();
    }
  });

  const fixtures = Array.from({ length: 8 }, (_, i) => {
    const page = i + 1;
    // The text mirror plus the structured field give each response just over one MiB. Distinct deterministic
    // bytes exercise actual write and compression work, and provide an independent expected result for every page.
    const text = createHash("shake256", { outputLength: 384 * 1024 }).update("synthetic large result " + page).digest("base64url");
    return { args: { protocol: "hrp", page, later_inputs: { research_note: "Parallel synthetic read " + page } },
      result: { ok: true, protocol: "hrp", page, text } };
  });
  const ready = Promise.withResolvers<void>();
  let arrived = 0;
  const operation = RESEARCH_OPERATIONS.find(op => op.name === "load_protocol")!;
  const store = new PostgresResearchRecordStore(pool, schema, foregroundPool);
  const { clients: [client], close } = await signedResearchClients({ researchContributorAccessService: service,
    researchRecord: store, researchFullCallLog: new PostgresResearchFullCallLogStore(pool, schema),
    researchRecordFailureDirectory: failureDirectory, createMcpServer: () => {
      const server = new McpServer({ name: "synthetic-parallel-research", version: "1" });
      server.registerTool(operation.name, { inputSchema: operation.runtimeInputSchema, outputSchema: operation.runtimeOutputSchema },
        async input => {
          const result = fixtures.find(f => f.args.page === input.page)?.result;
          assert.ok(result);
          if (++arrived === fixtures.length) ready.resolve();
          await ready.promise;
          return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
        });
      return server;
    } }, [subject]);
  const locker = await admin.connect();
  try {
    // An ordinary ninth append holds the same lock as the eight concurrent calls. Withhold just its commit until
    // PostgreSQL reports a genuine 55P03 from a durable writer. The warm-up row is outside the eight measured saves.
    await locker.query("BEGIN");
    const warmup = new PostgresResearchRecordStore(locker, schema);
    assert.equal(await warmup.append({ accountKey: account, callId: "synthetic-parallel-warmup",
      receivedAt: new Date().toISOString(), route: "/mcp", app: "unknown", tool: "load_protocol", outcome: "answered",
      arguments: {}, result: { warmup: true } }, false), true);
    const before = Number((await locker.query(`SELECT count(*) FROM ${schema}.research_record_steps WHERE account_key=$1`, [account])).rows[0].count);
    const batch = Promise.allSettled(fixtures.map(f =>
      client!.callTool({ name: operation.name, arguments: f.args }, undefined, { timeout: 15_000 })));
    try {
      await Promise.race([firstConflict.promise, delay(10_000, undefined, { ref: false }).then(() => {
        throw new Error("no durable append encountered the ordinary writer's account lock");
      })]);
      await locker.query("COMMIT");
      const replies = await batch;
      assert.equal(arrived, fixtures.length);
      const ids = new Set<string>();
      const bytes: number[] = [];
      for (const [i, settled] of replies.entries()) {
        if (settled.status === "rejected") throw settled.reason;
        const reply = settled.value;
        const { args, result } = fixtures[i]!;
        assert.match(String(reply.structuredContent?.research_record_guidance), /step was kept/i, "parallel page " + args.page);
        assert.ok(reply.structuredContent?.text === result.text, "the signed client received the complete synthetic source");
        const saved = await admin.query(`SELECT s.call_id,s.arguments_text,r.result_text,s.cut FROM ${schema}.research_record_steps s
          JOIN ${schema}.research_record_results r USING (account_key,result_hash)
          WHERE s.account_key=$1 AND s.tool='load_protocol' AND s.arguments_text::jsonb=$2::jsonb`, [account, JSON.stringify(args)]);
        assert.equal(saved.rowCount, 1);
        const row = saved.rows[0];
        assert.equal(row.cut, false);
        assert.deepEqual(JSON.parse(row.arguments_text), args);
        assert.ok(row.result_text === JSON.stringify(reply), "the complete stored reply must match the signed client's reply byte for byte");
        const stored = JSON.parse(row.result_text);
        assert.ok(stored.structuredContent.text === result.text);
        const mirror = JSON.parse(stored.content.at(-1).text);
        assert.ok(mirror.text === result.text && mirror.page === args.page, "complete text mirror for this page");
        ids.add(row.call_id);
        bytes.push(Buffer.byteLength(row.result_text));
      }
      assert.equal(ids.size, 8);
      assert.ok(bytes.every(n => n >= 1024 * 1024 && n < 1024 * 1024 + 4096));
      const count = Number((await admin.query(`SELECT count(*) FROM ${schema}.research_record_steps WHERE account_key=$1`, [account])).rows[0].count);
      assert.equal(count, before + 8, "a retry must never create a second row for a call");
      assert.equal((await store.list(account)).notices.length, 0);
      assert.deepEqual(await readdir(failureDirectory), []);
      console.log(JSON.stringify({ parallel_research_saves: { calls: ids.size, bytes_per_result: bytes,
        total_bytes: bytes.reduce((total, n) => total + n, 0), observed_durable_lock_timeouts: conflicts, missing: 0 } }));
    } finally {
      ready.resolve();
      await locker.query("ROLLBACK");
      await batch;
    }
  } finally {
    locker.release();
    await close();
    await Promise.all([pool.end(), foregroundPool?.end()]);
  }
}
