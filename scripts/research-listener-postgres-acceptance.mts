import { withoutGuidanceField } from "../apps/research-mcp/src/tool-result.js";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { on, once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { PostgresResearchRecordStore, RESEARCH_USE_NOTICE_VERSION, researchAccountKeyForSubject } from "@askrigor/evidence-repository";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { Pool } from "pg";
import { createRuntimePostgresPool } from "../packages/evidence-repository/src/runtime-postgres-pool.js";
import { createJwtOAuthResourceServer } from "../apps/research-mcp/src/oauth-resource-server.js";
import { createAskRigorHttpServer } from "../apps/research-mcp/src/server.js";

const subject = "synthetic-idle-connection-account";
const clientId = "synthetic-idle-connection-client";
const identity = Buffer.alloc(32, 73);
const accountKey = researchAccountKeyForSubject(identity, subject);

type DisconnectWindow = "between queries" | "during query";
const pendingQuery = "SELECT pg_sleep(30)";

async function interruptibleTransaction(pool: Pool, window: DisconnectWindow) {
  const connection = await pool.connect();
  try {
    await connection.query("BEGIN");
    const write = await connection.query(`UPDATE living_evidence.research_use_accounts SET detailed_lesson_reports=true
      WHERE account_key=$1 RETURNING pg_backend_pid() AS pid`, [accountKey]);
    assert.equal(write.rowCount, 1);
    process.send!({ pid: write.rows[0].pid });
    if (window === "between queries") {
      // Leave the client checked out without a query or a test error listener while its socket closes.
      const [resume] = await once(process, "message", { signal: AbortSignal.timeout(10_000) });
      assert.equal(resume, "resume");
    } else {
      await assert.rejects(connection.query(pendingQuery));
    }
    await assert.rejects(connection.query("COMMIT"));
    await assert.rejects(connection.query("ROLLBACK"));
  } finally {
    connection.release();
  }
}

async function serve() {
  // No admin credentials or public issuer in the child. Each signed call writes through this same one-slot record pool.
  const pool = createRuntimePostgresPool({ connectionString: process.env.ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL,
    max: 1 }, "research_access");
  process.on("message", (window) => {
    if (window === "between queries" || window === "during query") {
      void interruptibleTransaction(pool, window).then(() => process.send!({ interrupted: true }),
        () => process.send!({ interrupted: false }));
    }
  });
  const issuer = new URL("https://identity.synthetic.invalid/");
  const resource = new URL("https://research.synthetic.invalid/mcp");
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const oauth = createJwtOAuthResourceServer({ resourceUrl: resource, issuerUrl: issuer,
    allowedClientIds: [clientId], jwks: createLocalJWKSet({ keys: [await exportJWK(publicKey)] }) });
  const listener = createAskRigorHttpServer({ publicServerEnabled: true, oauthResourceServer: oauth,
    researchRecord: new PostgresResearchRecordStore(pool), researchRecordFailureDirectory: process.env.TMPDIR });
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const bearer = await new SignJWT({ sub: subject, client_id: clientId, scope: "research:use" })
    .setProtectedHeader({ alg: "RS256" }).setIssuer(issuer.href).setAudience(resource.href)
    .setExpirationTime("2m").sign(privateKey);
  process.send!({ port: (listener.address() as AddressInfo).port, bearer });
}

async function verify() {
  // The Docker acceptance harness creates this local database and both credentials afresh.
  const adminUrl = new URL(process.env.DATABASE_URL!);
  const accessUrl = new URL(process.env.ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL!);
  assert.ok(adminUrl.hostname === "127.0.0.1" && accessUrl.host === adminUrl.host &&
    adminUrl.pathname === "/askrigor_living_evidence" && accessUrl.pathname === adminUrl.pathname &&
    accessUrl.username === "askrigor_research_access", "expected the disposable acceptance database");
  const tag = "askrigor-acceptance-recovery-" + process.pid;
  accessUrl.searchParams.set("application_name", tag);
  const admin = new Pool({ connectionString: adminUrl.href, max: 1 });
  const directory = await mkdtemp(join(tmpdir(), "askrigor-recovery-"));
  const child = fork(fileURLToPath(import.meta.url), ["serve"], {
    execArgv: ["--import", "tsx"], stdio: ["ignore", "ignore", "pipe", "ipc"],
    env: { PATH: process.env.PATH, TMPDIR: directory, ASKRIGOR_RESEARCH_ACCESS_ENABLED: "true",
      ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: accessUrl.href, ASKRIGOR_DEV_ACCOUNT_KEYS: accountKey.slice(0, 12),
      ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL: identity.toString("base64url") },
  });
  const exited = once(child, "exit");
  const messages = on(child, "message", { close: ["exit"], signal: AbortSignal.timeout(45_000) });
  async function nextMessage() {
    const { value, done } = await messages.next();
    assert.ok(!done, "test listener exited unexpectedly");
    return value[0];
  }
  let stderr = "";
  child.stderr!.setEncoding("utf8").on("data", (chunk: string) => { stderr += chunk; });
  const client = new Client({ name: "synthetic-recovery-client", version: "1" });
  try {
    const ready = await nextMessage();
    const base = new URL("http://127.0.0.1:" + ready.port);
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", base),
      { requestInit: { headers: { authorization: "Bearer " + ready.bearer } } }));
    const acceptance = await client.callTool({ name: "manage_research_access", arguments: {
      action: "accept_free_contributor", agreement: { noticeVersion: RESEARCH_USE_NOTICE_VERSION,
        eligibleDeidentifiedResearchContributionRequired: true, prohibitedPrivateAndRawContentExcluded: true,
        proposalReviewAndNoAuthorityAcknowledged: true, paidPrivateAlternativeAcknowledged: true },
    } });
    assert.equal(acceptance.structuredContent?.ok, true);
    async function keptManifest(note: string) {
      const reply = await client.callTool({ name: "get_protocol_manifest",
        arguments: { protocol: "hrp", later_inputs: { research_note: note } } }, undefined, { timeout: 7_500 });
      assert.equal(reply.structuredContent?.ok, true);
      assert.match(String(reply.structuredContent?.research_record_guidance), /step was kept/i);
      const stored = await admin.query(`SELECT r.result_text FROM living_evidence.research_record_steps s
        JOIN living_evidence.research_record_results r USING (account_key,result_hash)
        WHERE s.account_key=$1 AND s.tool='get_protocol_manifest'
          AND s.arguments_text::jsonb #>> '{later_inputs,research_note}'=$2`, [accountKey, note]);
      assert.equal(stored.rowCount, 1);
      const storedReply = JSON.parse(stored.rows[0].result_text);
      assert.deepEqual(storedReply.content, reply.content);
      assert.ok(Array.isArray(reply.structuredContent?.ai_guidance));
      assert.equal(storedReply.structuredContent.ai_guidance, undefined);
      assert.deepEqual(storedReply.structuredContent, withoutGuidanceField(reply.structuredContent!));
    }
    await keptManifest("Before local backend termination.");
    // Wait for the background diagnostics to return their connections. End every connection in this pool,
    // never an in-flight query, so the next persisted reply also proves pg opened a new connection.
    let terminated = 0;
    const idleDeadline = performance.now() + 5_000;
    while (!terminated) {
      const ended = await admin.query(`WITH runtime AS MATERIALIZED (SELECT pid,state FROM pg_stat_activity
        WHERE datname=current_database() AND usename='askrigor_research_access' AND application_name=$1)
        SELECT pg_terminate_backend(pid,5000) AS done FROM runtime
        WHERE state='idle' AND NOT EXISTS (SELECT FROM runtime WHERE state<>'idle')`, [tag]);
      assert.ok(ended.rows.every((row) => row.done), "could not end all idle listener backends");
      terminated = ended.rows.length;
      if (!terminated) {
        assert.ok(performance.now() < idleDeadline, "no idle listener backends found");
        await delay(25);
      }
    }
    const warning = JSON.stringify({ event: "askrigor_postgres_idle_connection_error", pool: "research_access" });
    const deadline = performance.now() + 5_000;
    while (!stderr.split("\n").includes(warning)) {
      assert.ok(child.exitCode === null && performance.now() < deadline, "idle disconnect diagnostic missing");
      await delay(25);
    }
    assert.equal((await fetch(new URL("/healthz", base), { signal: AbortSignal.timeout(3_000) })).status, 200);
    await keptManifest("After local backend termination.");
    for (const window of ["between queries", "during query"] as const) {
      child.send(window);
      const { pid } = await nextMessage();
      const state = window === "between queries" ? "idle in transaction" : "active";
      const waitUntil = performance.now() + 5_000;
      while (true) {
        const session = await admin.query(`SELECT state,query FROM pg_stat_activity
          WHERE pid=$1 AND usename='askrigor_research_access' AND application_name=$2`, [pid, tag]);
        if (session.rows[0]?.state === state && (state !== "active" || session.rows[0].query === pendingQuery)) break;
        assert.ok(performance.now() < waitUntil, "transaction did not reach the expected query boundary");
        await delay(10);
      }
      assert.equal((await admin.query("SELECT pg_terminate_backend($1,5000) AS ended", [pid])).rows[0].ended, true);
      if (window === "between queries") {
        const checkedOutWarning = JSON.stringify({ event: "askrigor_postgres_checked_out_connection_error", pool: "research_access" });
        const until = performance.now() + 5_000;
        while (!stderr.split("\n").includes(checkedOutWarning)) {
          assert.ok(child.exitCode === null && performance.now() < until, "checked-out disconnect diagnostic missing or listener exited");
          await delay(10);
        }
        child.send("resume");
      }
      assert.deepEqual(await nextMessage(), { interrupted: true });
      const { rows } = await admin.query("SELECT detailed_lesson_reports FROM living_evidence.research_use_accounts WHERE account_key=$1", [accountKey]);
      assert.equal(rows[0].detailed_lesson_reports, false, "terminated transaction committed its change");
      assert.equal((await fetch(new URL("/healthz", base), { signal: AbortSignal.timeout(3_000) })).status, 200);
      await keptManifest("Saved after backend termination " + window + ".");
    }
    for (const value of [subject, clientId, ready.bearer, accessUrl.password, adminUrl.password]) {
      assert.ok(value && !stderr.includes(value), "listener diagnostics exposed a fixture credential or identity");
    }
    console.log(JSON.stringify({ status: "PASS", check: "same_listener_answers_and_saves_after_idle_and_checked_out_postgres_backends_end",
      checked_out_windows: ["between queries", "during query"],
      terminated_idle_connections: terminated }));
  } finally {
    await messages.return();
    await client.close().catch(() => undefined);
    child.kill();
    await exited;
    await admin.end();
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[2] === "serve") await serve();
else await verify();
