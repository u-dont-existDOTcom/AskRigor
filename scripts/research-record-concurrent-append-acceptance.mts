import assert from "node:assert/strict";
import { readdir, stat } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Pool } from "pg";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ResearchContributorAccessService, type PostgresResearchContributorAccessStore } from "@askrigor/evidence-repository";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { createJwtOAuthResourceServer } from "../apps/research-mcp/src/oauth-resource-server.js";
import { createAskRigorHttpServer, type AskRigorHttpServerOptions } from "../apps/research-mcp/src/server.js";

async function until(check: () => Promise<boolean>, message: string) {
  const deadline = performance.now() + 12_000;
  while (!await check()) {
    assert.ok(performance.now() < deadline, message);
    await delay(10);
  }
}

export async function signedResearchClients(options: AskRigorHttpServerOptions, subjects: string[]) {
  const issuer = new URL("https://identity.synthetic.invalid/");
  const resource = new URL("https://research.synthetic.invalid/mcp");
  const clientId = "synthetic-concurrent-research";
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const oauth = createJwtOAuthResourceServer({ resourceUrl: resource, issuerUrl: issuer, allowedClientIds: [clientId],
    jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] }) });
  const listener = createAskRigorHttpServer({ ...options, publicServerEnabled: true, oauthResourceServer: oauth });
  await new Promise<void>(resolve => listener.listen(0, "127.0.0.1", resolve));
  const endpoint = new URL("http://127.0.0.1:" + (listener.address() as AddressInfo).port + "/mcp");
  const clients = subjects.map(() => new Client({ name: clientId, version: "1" }));
  async function close() {
    await Promise.all(clients.map(c => c.close()));
    await new Promise<void>((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  }
  try {
    for (const [i, subject] of subjects.entries()) {
      const token = await new SignJWT({ sub: subject, client_id: clientId, scope: "research:use" })
        .setProtectedHeader({ alg: "RS256" }).setIssuer(issuer.href).setAudience(resource.href).setExpirationTime("5m").sign(privateKey);
      await clients[i]!.connect(new StreamableHTTPClientTransport(endpoint, { requestInit: { headers: { authorization: "Bearer " + token } } }));
    }
    return { clients, close };
  } catch (error) {
    await close();
    throw error;
  }
}

export async function verifySaveDuringErasure(admin: Pool, schema: string, access: PostgresResearchContributorAccessStore,
  identitySecret: Uint8Array, failureDirectory: string, subjects: [string, string], erase: () => Promise<number>) {
  const service = new ResearchContributorAccessService({ store: access, identitySecret });
  const [deleting, recording] = subjects.map(s => service.accountKeyForSubject(s));
  const { clients, close } = await signedResearchClients({ researchContributorAccessService: service,
    researchCallRecord: access.callRecordStore(), researchRecord: access.researchRecordStore(),
    researchFullCallLog: access.fullCallLogStore(), researchRecordFailureDirectory: failureDirectory }, subjects);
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
      let answered = 0;
      const contenders = Promise.allSettled([1, 2, 3].map(async n => {
        const reply = await manifest(clients[0]!, "Same account concurrent call " + n);
        answered++;
        return reply;
      }));
      try {
        // Three calls can take up to six write connections (record plus diagnostic). A fast refusal can
        // already have returned its slot. Either condition establishes actual contention before B calls.
        await until(async () => answered > 0 || (await admin.query(`SELECT count(*)::int AS n FROM pg_stat_activity
          WHERE datname=current_database() AND wait_event_type='Lock'
          AND (query LIKE '%append_research_record(%' OR query LIKE '%append_research_full_call_log(%' OR
               query LIKE '%note_research_record_failure(%')`)).rows[0].n >= 4, "A's requests never contended for their saves");
        const note = "Independent research while another account is deleting.";
        const start = performance.now();
        const reply = await manifest(clients[1]!, note);
        const saveMs = Math.round(performance.now() - start);
        assert.equal(reply.structuredContent?.ok, true);
        assert.match(String(reply.structuredContent?.research_record_guidance), /step was kept/i,
          "B must receive a confirmed save while A's deletion still holds its account lock");
        const result = await admin.query(`SELECT s.arguments_text,r.result_text FROM ${schema}.research_record_steps s
          JOIN ${schema}.research_record_results r USING (account_key,result_hash)
          WHERE s.account_key=$1 AND s.tool='get_protocol_manifest' AND s.arguments_text::jsonb #>> '{later_inputs,research_note}'=$2`,
        [recording, note]);
        assert.equal(result.rowCount, 1);
        assert.deepEqual(JSON.parse(result.rows[0].arguments_text), { protocol: "hrp", later_inputs: { research_note: note } });
        assert.deepEqual(JSON.parse(result.rows[0].result_text).content, reply.content);
        assert.deepEqual(JSON.parse(result.rows[0].result_text).structuredContent, reply.structuredContent);
        for (const settled of await contenders) {
          if (settled.status === "rejected") throw settled.reason;
          assert.match(String(settled.value.structuredContent?.research_record_guidance), /could not confirm/i);
        }
        // The deletion still holds A's row, so even the database notice has to wait for replay.
        const files = (await readdir(failureDirectory)).sort();
        assert.equal(files.length, answered);
        const missedIds: string[] = [];
        for (const name of files) {
          assert.equal(name.slice(0, 64), deleting);
          const notice = /^-(\d{13})-([a-f0-9-]{36})$/u.exec(name.slice(64));
          assert.ok(notice, "the private journal uses only the account, time and event ID");
          const file = await stat(join(failureDirectory, name));
          assert.ok(file.isFile() && file.size === 0 && (file.mode & 0o777) === 0o600);
          missedIds.push(notice[2]!);
        }
        assert.equal(new Set(missedIds).size, answered);
        const notices = await admin.query(`SELECT call_id FROM ${schema}.research_record_failures WHERE account_key=$1`, [deleting]);
        assert.equal(notices.rowCount, 0);
        return { saveMs, missed: answered, files, missedIds };
      } finally {
        await contenders;
      }
    } finally {
      await locker.query("ROLLBACK");
      const [erased] = await deletion;
      if (erased.status === "rejected") throw erased.reason;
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
