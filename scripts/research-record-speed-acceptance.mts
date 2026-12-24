import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { Pool, type PoolClient } from "pg";
import { PostgresEvidenceRepository } from "../packages/evidence-repository/src/index.js";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const key = digest("synthetic-speed-account");
const other = digest("synthetic-speed-other-account");
const states = ["never", "nearly-empty", "full"] as const;
type Statistics = (typeof states)[number];
const limit = 5_000;
// Match the existing 8 KiB large-deletion acceptance, including the one-in-five diagnostic copy.
const payload = `jsonb_build_object('content',jsonb_build_array(jsonb_build_object('type','text','text',
  $1::text || i::text || repeat(' Synthetic study result.',342))))::text`;
const receipt = (i: string) => `encode(sha256(convert_to('receipt:' || (${i})::text,'UTF8')),'hex')`;
const call = (i: string) => `md5('speed:' || (${i})::text)::uuid`;
const groupId = (i: number) => digest("call:" + createHash("md5").update("speed:" + i).digest("hex").replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5"));
const tableNames = ["research_record_steps", "research_record_results", "research_full_call_log", "research_full_call_log_erasures"];

async function seed(c: PoolClient, s: string, account: string, from: number, to: number, n: number) {
  const args = [account, from, to, n];
  await c.query(`INSERT INTO ${s}.research_record_results(account_key,result_hash,result_text)
    SELECT $1,sha256(convert_to(result,'UTF8')),result FROM (
      SELECT ${payload} AS result FROM generate_series($2::int,$3::int) i
    ) p`, args.slice(0, 3));
  await c.query(`WITH p AS MATERIALIZED (
    SELECT i,${payload} AS result,
      CASE WHEN i <= $4::int/2 THEN 1 ELSE $4::int/2+1 END AS start_id,
      CASE WHEN i <= $4::int/2 THEN $4::int/2 ELSE $4::int END AS end_id
    FROM generate_series($2::int,$3::int) i
  ), inserted AS (
    INSERT INTO ${s}.research_record_steps(id,account_key,call_id,received_at,route,app,tool,outcome,
      arguments_text,result_hash,conversation_digest,registration,target_registration_id,receipts,verified_receipts,finalized,findings_saved)
    OVERRIDING SYSTEM VALUE
    SELECT i,$1,${call("i")}::text,date_trunc('day',now())-((i-1)/400+1)*interval '1 day'+(i%400)*interval '1 second',
      '/mcp','chatgpt','acquire_open_full_text','answered',jsonb_build_object('paper',i)::text,
      sha256(convert_to(result,'UTF8')), ${receipt("start_id")},${receipt("start_id")},
      CASE WHEN i%2=0 THEN start_id END, ARRAY[${receipt("i")}],
      CASE WHEN i=end_id THEN ARRAY(SELECT ${receipt("v")} FROM generate_series(start_id,end_id) v) ELSE '{}'::text[] END,
      i=end_id,i=end_id
    FROM p RETURNING id,account_key,call_id,received_at,arguments_text
  )
  INSERT INTO ${s}.research_full_call_log(account_key,call_id,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
  SELECT s.account_key,s.call_id::uuid,s.received_at,1,'/mcp','chatgpt','acquire_open_full_text','answered',
    jsonb_build_object('arguments',s.arguments_text::jsonb,'result',p.result::jsonb)::text,200
  FROM inserted s JOIN p ON p.i=s.id WHERE p.i%5=1`, args);
}

async function inTransaction<T>(c: PoolClient, fn: () => Promise<T>): Promise<T> {
  await c.query("BEGIN");
  try { return await fn(); } finally { await c.query("ROLLBACK"); }
}

async function measure(c: PoolClient, label: string, sql: string, args: unknown[], verify: (rows: any[]) => void) {
  return inTransaction(c, async () => {
    await c.query(`SET LOCAL statement_timeout='${limit}ms'`);
    const start = performance.now();
    try {
      const { rows } = await c.query(sql, args);
      const ms = Math.round(performance.now() - start);
      verify(rows);
      return { label, ms, status: "ok" as const };
    } catch (error) {
      if ((error as { code?: string }).code !== "57014") throw error;
      return { label, ms: Math.round(performance.now() - start), status: "timeout" as const };
    }
  });
}

// A new schema for each state avoids ANALYZE/catalog residue from earlier fixtures.
// The caller must pass the disposable acceptance database, never a runtime database.
export async function withSpeedFixture(adminUrl: string, state: Statistics, n: number,
    fn: (c: PoolClient, s: string) => Promise<void>) {
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(adminUrl).hostname), "Disposable loopback PostgreSQL only");
  const s = `speed_${state.replace("-", "_")}_${n}`;
  const pool = new Pool({ connectionString: adminUrl });
  const c = await pool.connect();
  const repository = new PostgresEvidenceRepository({ connectionString: adminUrl, schema: s });
  let created = false;
  try {
    // Refuse to delete or reuse a pre-existing schema even if it has the expected name.
    assert.equal((await c.query("SELECT 1 FROM pg_namespace WHERE nspname=$1", [s])).rowCount, 0);
    created = true;
    await repository.migrate();
    for (const table of tableNames) await c.query(`ALTER TABLE ${s}.${table} SET (autovacuum_enabled=false)`);
    await c.query(`INSERT INTO ${s}.research_use_accounts
      (account_key,status,mode,activated_at,created_at,updated_at,keep_research_record,keep_full_call_log)
      SELECT k,'ACTIVE','PAID_PRIVATE',now(),now(),now(),true,true FROM unnest($1::text[]) k`, [[key, other]]);
    if (state === "nearly-empty") {
      await seed(c, s, key, 1, 1, n);
      for (const table of tableNames) await c.query(`ANALYZE ${s}.${table}`);
    }
    await seed(c, s, key, state === "nearly-empty" ? 2 : 1, n, n);
    if (state === "full") for (const table of tableNames) await c.query(`ANALYZE ${s}.${table}`);
    const stats = (await c.query(`SELECT relname,reltuples,relpages FROM pg_class
      WHERE relnamespace=$1::regnamespace AND relname=ANY($2::text[]) ORDER BY relname`, [s, tableNames])).rows;
    const metadata = (await c.query(`SELECT count(*)::int AS steps,count(*) FILTER (WHERE cardinality(receipts)=1)::int AS receipts,
      count(registration)::int AS registrations,count(target_registration_id)::int AS bound,
      count(*) FILTER (WHERE finalized)::int AS finals,sum(cardinality(verified_receipts))::int AS verified,
      min(octet_length(r.result_text))::int AS min_result_bytes
      FROM ${s}.research_record_steps t JOIN ${s}.research_record_results r USING (account_key,result_hash)`)).rows[0];
    assert.deepEqual(metadata, { steps:n, receipts:n, registrations:n, bound:n/2, finals:2, verified:n, min_result_bytes: metadata.min_result_bytes });
    assert.ok(metadata.min_result_bytes >= 8000);
    const stepStats = stats.find(row=>row.relname==="research_record_steps");
    assert.equal(Number(stepStats.reltuples), state==="never" ? -1 : state==="nearly-empty" ? 1 : n);
    console.log(JSON.stringify({ statistics:state, n, stats, metadata }));
    await fn(c, s);
  } finally {
    await repository.close();
    if (created) await c.query(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
    c.release();
    await pool.end();
  }
}

export async function measureReceiptGrouping(adminUrl: string, n = 20_000) {
  const results = [];
  const expected = [{ id:groupId(1), stepCount:n/2 }, { id:groupId(n/2+1), stepCount:n/2 }];
  for (const state of states) {
    await withSpeedFixture(adminUrl, state, n, async (c, s) => {
      const m = await measure(c,"memberships",`SELECT count(*)::int AS count FROM ${s}.research_record_memberships($1)`,[key],
        rows=>assert.equal(rows[0].count,n));
      const l = await measure(c,"list",`SELECT ${s}.list_research_record($1) AS result`,[key],rows=>{
        assert.deepEqual(rows[0].result.groups.map(({id,stepCount}:any)=>({id,stepCount})).sort((a:any,b:any)=>a.id.localeCompare(b.id)),
          [...expected].sort((a,b)=>a.id.localeCompare(b.id)));
      });
      const g = await measure(c,"group",`SELECT ${s}.delete_research_record($1,$2,NULL) AS deleted`,[key,expected[0]!.id],
        rows=>assert.equal(rows[0].deleted,true));
      const a = await measure(c,"all-confirmed",`SELECT ${s}.delete_research_record($1,'all',$2::jsonb) AS deleted`,
        [key,JSON.stringify(expected)], rows=>assert.equal(rows[0].deleted,true));
      const row = {state,n,measurements:[m,l,g,a]};
      console.log(JSON.stringify(row)); results.push(row);
    });
  }
  return results;
}

export async function verifyResearchRecordSpeed(adminUrl: string, checks: string[]) {
  const results = await measureReceiptGrouping(adminUrl);
  const failures = results.flatMap(row=>row.measurements.filter(m=>m.status!=="ok" || m.ms>=limit)
    .map(m=>`${row.state}/${m.label}: ${m.status} ${m.ms}ms`));
  assert.deepEqual(failures, [], "Receipt-bearing research record operations must finish within five seconds");
  checks.push("research_record_receipt_grouping_list_and_deletion_within_five_seconds_in_all_three_statistics_states");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) throw new Error("Disposable DATABASE_URL required");
  if (process.argv.includes("--verify")) await verifyResearchRecordSpeed(process.env.DATABASE_URL, []);
  else await measureReceiptGrouping(process.env.DATABASE_URL);
}
