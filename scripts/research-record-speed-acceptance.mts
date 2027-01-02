import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { Pool, type PoolClient } from "pg";
import { PostgresEvidenceRepository } from "../packages/evidence-repository/src/index.js";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const key = digest("synthetic-speed-account");
const other = digest("synthetic-speed-other-account");
const states = ["never", "nearly-empty", "full"] as const;
type Statistics = (typeof states)[number];
// A statement may be slow on a shared runner. This is only a hang guard;
// the performance verdict comes from the same-run growth and plan checks.
const hangTimeoutMs = 120_000;
// Match the existing 8 KiB large-deletion acceptance, including the one-in-five diagnostic copy.
const payload = `jsonb_build_object('content',jsonb_build_array(jsonb_build_object('type','text','text',
  $1::text || i::text || repeat(' Synthetic study result.',342))))::text`;
const receipt = (i: string) => `encode(sha256(convert_to('receipt:' || (${i})::text,'UTF8')),'hex')`;
const call = (i: string) => `md5('speed:' || (${i})::text)::uuid`;
const groupId = (i: number) => digest("call:" + createHash("md5").update("speed:" + i).digest("hex").replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5"));
const tableNames = ["research_record_steps", "research_record_results", "research_full_call_log", "research_full_call_log_erasures"];

// Keep the same 400 rows per day, but put the 720-hour cutoff between
// batches, not inside the 400-second batch just after midnight. A single
// per-fixture moment also covers both inserts in the nearly-empty state.
const seedReceivedAt = (moment: string) =>
  `${moment}::timestamptz - ((i-1)/400+1)*interval '24 hours' - interval '12 hours' + (i%400)*interval '1 second'`;

async function seed(c: PoolClient, s: string, account: string, from: number, to: number, n: number, moment: string, readShape = false) {
  const args = [account, from, to, n, moment];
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
      arguments_text,result_hash,conversation_digest,registration,target_registration_id,receipts,verified_receipts,finalized,findings_saved,run_start)
    OVERRIDING SYSTEM VALUE
    SELECT i,$1,${call("i")}::text,${seedReceivedAt('$5')},
      '/mcp','chatgpt','acquire_open_full_text','answered',jsonb_build_object('paper',i)::text,
      sha256(convert_to(result,'UTF8')),
      ${readShape ? `CASE WHEN i <= $4::int/2 THEN ${receipt("start_id")} END` : receipt("start_id")},
      ${readShape ? `CASE WHEN i <= $4::int/2 THEN ${receipt("start_id")} ELSE ${receipt("0")} END` : receipt("start_id")},
      CASE WHEN i%2=0 ${readShape ? "AND i <= $4::int/2" : ""} THEN start_id END, ARRAY[${receipt("i")}],
      CASE WHEN i=end_id ${readShape ? "AND i <= $4::int/2" : ""} THEN ARRAY(SELECT ${receipt("v")} FROM generate_series(start_id,end_id) v) ELSE '{}'::text[] END,
      i=end_id ${readShape ? "AND i <= $4::int/2" : ""},i=end_id ${readShape ? "AND i <= $4::int/2" : ""},
      ${readShape ? "i=$4::int/2+1" : "false"}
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

async function measure(c: PoolClient, label: string, sql: string, args: unknown[], verify: (rows: any[]) => void | Promise<void>, prepare?: () => Promise<void>) {
  return inTransaction(c, async () => {
    await c.query(`SET LOCAL statement_timeout='${hangTimeoutMs}ms'`);
    await prepare?.();
    const start = performance.now();
    let rows: any[];
    try {
      ({ rows } = await c.query(sql, args));
    } catch (error) {
      if ((error as { code?: string }).code !== "57014") throw error;
      const timedOut = { label, ms: Math.round(performance.now() - start), status: "timeout" as const };
      console.log(JSON.stringify({ speedMeasurement: timedOut }));
      return timedOut;
    }
    const measured = { label, ms: Math.round(performance.now() - start), status: "ok" as const };
    console.log(JSON.stringify({ speedMeasurement: measured }));
    await verify(rows);
    return measured;
  });
}

// A new schema for each state avoids ANALYZE/catalog residue from earlier fixtures.
// The caller must pass the disposable acceptance database, never a runtime database.
export async function withSpeedFixture(adminUrl: string, state: Statistics, n: number,
    fn: (c: PoolClient, s: string, moment: string) => Promise<void>, readShape = false) {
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
    const moment: string = (await c.query("SELECT clock_timestamp()::text AS moment")).rows[0].moment;
    if (state === "nearly-empty") {
      await seed(c, s, key, 1, 1, n, moment, readShape);
      for (const table of tableNames) await c.query(`ANALYZE ${s}.${table}`);
    }
    await seed(c, s, key, state === "nearly-empty" ? 2 : 1, n, n, moment, readShape);
    if (state === "full") for (const table of tableNames) await c.query(`ANALYZE ${s}.${table}`);
    const stats = (await c.query(`SELECT relname,reltuples,relpages FROM pg_class
      WHERE relnamespace=$1::regnamespace AND relname=ANY($2::text[]) ORDER BY relname`, [s, tableNames])).rows;
    const metadata = (await c.query(`SELECT count(*)::int AS steps,count(*) FILTER (WHERE cardinality(receipts)=1)::int AS receipts,
      count(registration)::int AS registrations,count(target_registration_id)::int AS bound,
      count(*) FILTER (WHERE finalized)::int AS finals,sum(cardinality(verified_receipts))::int AS verified,
      min(octet_length(r.result_text))::int AS min_result_bytes
      FROM ${s}.research_record_steps t JOIN ${s}.research_record_results r USING (account_key,result_hash)`)).rows[0];
    assert.deepEqual(metadata, { steps:n, receipts:n, registrations:n, bound:readShape ? n/4 : n/2, finals:readShape ? 1 : 2, verified:readShape ? n/2 : n, min_result_bytes: metadata.min_result_bytes });
    assert.ok(metadata.min_result_bytes >= 8000);
    const stepStats = stats.find(row=>row.relname==="research_record_steps");
    assert.equal(Number(stepStats.reltuples), state==="never" ? -1 : state==="nearly-empty" ? 1 : n);
    console.log(JSON.stringify({ statistics:state, n, stats, metadata, ...(readShape ? {readShape:true} : {}) }));
    await fn(c, s, moment);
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

type SpeedReport = { state: Statistics; n: number; measurements: Awaited<ReturnType<typeof measure>>[] };

// Fourfold read workloads in the available hosted runs grew at most 5.30x;
// doubled deletion workloads at most 2.19x for erasure and 2.63x for
// the 8-to-21ms diagnostic retention case. Keep the prior 7x/3.5x margins
// (below quadratic 16x/4x), with their small scheduler/rounding allowances.
// The grouping fixture now also uses fourfold growth. Do not compare times
// between machines; even on one machine these are empirical checks, not an
// asymptotic proof. Fast operations retain exact plan/row checks.
function scalingFaults(reports: SpeedReport[], smallN: number, largeN: number,
    growth: number, jitterMs: number, logKey: string) {
  const faults: string[] = [];
  const ratios = [];
  for (const state of states) {
    const small = reports.find(r => r.state === state && r.n === smallN)!;
    const large = reports.find(r => r.state === state && r.n === largeN)!;
    assert.deepEqual(large.measurements.map(m => m.label), small.measurements.map(m => m.label));
    for (const m of small.measurements) {
      const big = large.measurements.find(r => r.label === m.label)!;
      const ratio = big.ms / Math.max(m.ms, 1);
      const permittedMs = growth * m.ms + jitterMs;
      ratios.push({ state, label: m.label, [`ms${smallN / 1000}k`]: m.ms,
        [`ms${largeN / 1000}k`]: big.ms, ratio: Number(ratio.toFixed(2)), permittedMs,
        smallStatus: m.status, largeStatus: big.status });
      if (m.status !== "ok" || big.status !== "ok") {
        faults.push(`${state}/${m.label}: ${smallN} ${m.status} ${m.ms}ms, ${largeN} ${big.status} ${big.ms}ms`);
      } else if (big.ms > permittedMs) {
        faults.push(`${state}/${m.label} grew ${ratio.toFixed(2)}x (${m.ms}ms -> ${big.ms}ms; allowed ${permittedMs}ms)`);
      }
    }
  }
  console.log(JSON.stringify({ [logKey]: ratios }));
  return faults;
}

export async function verifyResearchRecordSpeed(adminUrl: string, checks: string[]) {
  const results = [...await measureReceiptGrouping(adminUrl, 5_000), ...await measureReceiptGrouping(adminUrl, 20_000)];
  assert.deepEqual(scalingFaults(results, 5_000, 20_000, 7, 150, "receiptGroupingScalingRatios"), [],
    "Receipt-bearing research record grouping, list and deletion scaling");
  checks.push("research_record_receipt_grouping_list_and_deletion_scale_at_5000_and_20000_in_all_three_statistics_states");
  await verifyResearchRecordReads(adminUrl, checks);
  await compareResearchRecordReads(adminUrl, checks);
  await compareResearchRecordFunctions(adminUrl, checks);
  await verifyResearchRecordScaling(adminUrl, checks);
}

// Compare with the actual installed 0055 bodies, not a second implementation
// of their rules. Each trial starts with identical rows and rolls back both
// the deletion and any function replacements. No production data or schema.
export async function compareResearchRecordFunctions(adminUrl: string, checks: string[]) {
  const old = await readFile(new URL("../packages/evidence-repository/migrations/0055_research_record.sql", import.meta.url), "utf8");
  const migration = await readFile(new URL("../packages/evidence-repository/migrations/0082_research_record_deletion_speed.sql", import.meta.url), "utf8");
  const oldBodies = [
    ["research_record_memberships", "CREATE OR REPLACE FUNCTION list_research_record"],
    ["erase_research_step_diagnostic", "DROP TRIGGER IF EXISTS research_record_erase_diagnostic"],
    ["delete_research_record", "-- The account page gives the person"],
  ].map(([name,end]) => {
    const start = old.indexOf("CREATE OR REPLACE FUNCTION "+name+"(");
    const finish = old.indexOf(end!,start);
    assert.ok(start>=0 && finish>start, name);
    return old.slice(start,finish);
  }).join("\n");
  await withSpeedFixture(adminUrl,"full",20,async(c,s)=>{
    // Step 2 is shared by both finals. Step 3 has a conflicting bound and
    // explicit start; step 4 is Gemini; step 5 has only the bound start.
    // Step 6 resolves through its conversation; 7 and 8 duplicate a receipt;
    // 9 cannot use that ambiguous receipt and has no other grouping hint.
    // Step 12 is a saved finding verifying a final, 13 is a no-hint final.
    // Add a duplicate within a single receipt array and a NULL on step 14.
    await c.query(`UPDATE ${s}.research_record_steps SET
      verified_receipts=CASE WHEN id=10 THEN ARRAY[${receipt("1")},${receipt("2")},${receipt("3")},${receipt("4")},${receipt("5")},${receipt("6")}]
        WHEN id=20 THEN ARRAY[${receipt("2")},${receipt("11")},${receipt("15")},${receipt("16")},${receipt("17")},${receipt("18")},${receipt("19")}]
        WHEN id=12 THEN ARRAY[${receipt("10")}]
        WHEN id=13 THEN '{}'::text[] ELSE verified_receipts END,
      app=CASE WHEN id=4 THEN 'gemini' ELSE app END,
      target_registration_id=CASE WHEN id=3 THEN 11 WHEN id IN (5,6,7,8,9,13,14) THEN CASE WHEN id=5 THEN 1 END ELSE target_registration_id END,
      registration=CASE WHEN id IN (5,6,7,8,13,14) THEN NULL WHEN id=9 THEN ${receipt("7")} ELSE registration END,
      conversation_digest=CASE WHEN id IN (7,8,9,13,14) THEN NULL ELSE conversation_digest END,
      receipts=CASE WHEN id IN (7,8) THEN ARRAY[${receipt("7")}]
        WHEN id=14 THEN ARRAY[${receipt("14")},${receipt("14")},NULL] ELSE receipts END,
      findings_saved=findings_saved OR id=12, finalized=finalized OR id=13,
      cut=id=6, question=CASE WHEN id=1 THEN 'Synthetic question' END
      WHERE account_key=$1`,[key]);
    // Keep a result hash shared across unrelated steps, plus an older orphan.
    // Copy a hash and exact diagnostic call ID into another account.
    await c.query(`UPDATE ${s}.research_record_steps SET result_hash=(SELECT result_hash FROM ${s}.research_record_steps WHERE id=15) WHERE id=3`);
    await c.query(`INSERT INTO ${s}.research_record_results(account_key,result_hash,result_text)
      SELECT $2,result_hash,result_text FROM ${s}.research_record_results WHERE account_key=$1 AND result_hash=
      (SELECT result_hash FROM ${s}.research_record_steps WHERE id=1)`,[key,other]);
    await c.query(`INSERT INTO ${s}.research_record_steps(id,account_key,call_id,received_at,route,app,tool,outcome,arguments_text,result_hash,receipts,verified_receipts,finalized,findings_saved)
      OVERRIDING SYSTEM VALUE SELECT 101,$1,call_id,received_at,route,app,tool,outcome,arguments_text,result_hash,'{}','{}',false,false
      FROM ${s}.research_record_steps WHERE id=1`,[other]);
    await c.query(`INSERT INTO ${s}.research_full_call_log(account_key,call_id,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
      SELECT $2,call_id,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap FROM ${s}.research_full_call_log
      WHERE account_key=$1 AND call_id=${call("1")}`,[key,other]);
    await c.query(`INSERT INTO ${s}.research_record_failures(account_key,day,call_id)
      VALUES ($1,current_date,'synthetic-failure'),($2,current_date,'other-failure')`,[key,other]);
    const acl = async () => (await c.query(`SELECT proname,proacl::text,prosecdef,provolatile,proconfig
      FROM pg_proc WHERE pronamespace=$1::regnamespace AND proname=ANY($2::text[]) ORDER BY proname`,
      [s,["research_record_memberships","erase_research_step_diagnostic","delete_research_record","read_research_record_steps"]])).rows;
    const rights = await acl();
    const bodies=async()=> (await c.query(`SELECT proname,prosrc FROM pg_proc WHERE pronamespace=$1::regnamespace
      AND proname=ANY($2::text[]) ORDER BY proname`,[s,["research_record_memberships","erase_research_step_diagnostic","delete_research_record"]])).rows;
    const candidateBodies=await bodies();
    // Reapplying CREATE OR REPLACE and the IF NOT EXISTS index retains ACLs.
    await inTransaction(c,async()=>{
      await c.query(migration.replaceAll("__SCHEMA__",s));
      assert.deepEqual(await acl(),rights);
    });
    const snapshot = async () => ({
      memberships:(await c.query(`SELECT step_id::text,group_id FROM ${s}.research_record_memberships($1) ORDER BY step_id,group_id`,[key])).rows,
      list:(await c.query(`SELECT ${s}.list_research_record($1) AS result`,[key])).rows[0].result,
      steps:(await c.query(`SELECT account_key,id::text,call_id,encode(result_hash,'hex') AS hash,target_registration_id::text FROM ${s}.research_record_steps ORDER BY account_key,id`)).rows,
      results:(await c.query(`SELECT account_key,encode(result_hash,'hex') AS hash FROM ${s}.research_record_results ORDER BY account_key,result_hash`)).rows,
      diagnostics:(await c.query(`SELECT account_key,call_id::text FROM ${s}.research_full_call_log ORDER BY account_key,call_id`)).rows,
      erasures:(await c.query(`SELECT account_key,call_id::text,expires_at FROM ${s}.research_full_call_log_erasures ORDER BY account_key,call_id`)).rows,
      failures:(await c.query(`SELECT account_key,day,call_id,result_missing FROM ${s}.research_record_failures ORDER BY account_key,call_id`)).rows,
      preferences:(await c.query(`SELECT account_key,keep_research_record,keep_full_call_log,
        research_record_changed_at IS NOT NULL AS record_changed,
        research_record_notice_reset_at IS NOT NULL AS notice_reset
        FROM ${s}.research_use_accounts ORDER BY account_key`)).rows,
    });
    const before=await snapshot();
    const groups=before.list.groups.map(({id,stepCount}:any)=>({id,stepCount}));
    assert.ok(before.memberships.some(row=>row.step_id==="9" && row.group_id==="ungrouped"));
    assert.ok(before.memberships.some(row=>row.step_id==="2" && row.group_id===groupId(1)));
    assert.ok(before.memberships.some(row=>row.step_id==="2" && row.group_id===groupId(11)));
    assert.ok(before.memberships.some(row=>row.step_id==="3" && row.group_id===groupId(1)));
    assert.ok(before.memberships.some(row=>row.step_id==="4" && row.group_id===digest("gemini-run:"+digest("receipt:1"))));
    const modes = [
      {label:"all", group:"all", expected:[...groups].reverse(), ok:true},
      {label:"group", group:groupId(1), expected:groups.filter((g:any)=>g.id===groupId(1)), ok:true},
      {label:"ungrouped", group:"ungrouped", expected:null, ok:true},
      {label:"no-op-existing-orphan", group:digest("no-such-group"), expected:null, ok:true},
      {label:"no-op-confirmed", group:digest("no-such-group"), expected:[], ok:false},
      {label:"stale", group:"all", expected:[{id:groupId(1),stepCount:999}], ok:false},
      {label:"malformed", group:"all", expected:{not:"array"}, ok:false},
      {label:"invalid-group", group:"bad", expected:null, ok:false},
      {label:"invalid-account", group:"all", expected:null, ok:false, invalidKey:true},
    ];
    for(const mode of modes){
      const trial=async(original:boolean)=>inTransaction(c,async()=>{
        if(original){
          // The admin connection's search_path is not the migration connection's.
          // Qualify the declarations, not merely their internal table references.
          await c.query(oldBodies.replaceAll("__SCHEMA__",s).replaceAll("CREATE OR REPLACE FUNCTION ","CREATE OR REPLACE FUNCTION "+s+"."));
          const replaced=await bodies();
          assert.deepEqual(replaced.map(r=>r.proname),candidateBodies.map(r=>r.proname));
          for(let i=0;i<replaced.length;i++)assert.notEqual(replaced[i].prosrc,candidateBodies[i].prosrc,replaced[i].proname+" must really be replaced");
        } else assert.deepEqual(await bodies(),candidateBodies);
        assert.deepEqual(await acl(),rights);
        assert.deepEqual(await snapshot(),before,mode.label+" before");
        const deleted=(await c.query(`SELECT ${s}.delete_research_record($1,$2,$3::jsonb) AS deleted`,
          [mode.invalidKey?"bad":key,mode.group,mode.expected===null?null:JSON.stringify(mode.expected)])).rows[0].deleted;
        assert.equal(deleted,mode.ok,mode.label);
        const after=await snapshot();
        if(!mode.ok) assert.deepEqual(after,before);
        assert.deepEqual(after.steps.filter(row=>row.account_key===other),before.steps.filter(row=>row.account_key===other));
        assert.deepEqual(after.results.filter(row=>row.account_key===other),before.results.filter(row=>row.account_key===other));
        assert.deepEqual(after.diagnostics.filter(row=>row.account_key===other),before.diagnostics.filter(row=>row.account_key===other));
        if(mode.label==="group"){
          assert.ok(after.steps.some(row=>row.id==="2"));
          assert.ok(!after.steps.some(row=>row.id==="3"));
          assert.ok(after.steps.some(row=>row.id==="15" && after.results.some(result=>result.account_key===key && result.hash===row.hash)));
        }
        if(mode.label==="no-op-existing-orphan"){
          assert.deepEqual(after.steps,before.steps);
          assert.equal(after.results.length,before.results.length-1);
        }
        if(mode.label==="all"){
          assert.ok(after.steps.every(row=>row.account_key!==key));
          assert.ok(after.results.every(row=>row.account_key!==key));
          assert.ok(after.diagnostics.every(row=>row.account_key!==key));
          assert.ok(after.failures.every(row=>row.account_key!==key));
          assert.equal(after.erasures.filter(row=>row.account_key===key).length,20);
          assert.ok(after.preferences.find(row=>row.account_key===key)?.record_changed);
          assert.ok(after.preferences.find(row=>row.account_key===key)?.notice_reset);
        }
        return after;
      });
      assert.deepEqual(await trial(false),await trial(true),mode.label+" exact comparison against 0055");
    }
    console.log(JSON.stringify({comparison:"0055",memberships:before.memberships,groups:groups,trialModes:modes.map(m=>m.label)}));
  });
  checks.push("research_record_0082_memberships_list_and_deleted_rows_match_0055_with_shared_ambiguous_orphan_and_cross_account_cases");
}

// Test both sizes and all three catalog states without timing data generation,
// rollback or assertions. Compare matched operations within this run, not
// against an absolute elapsed-time target.
// The same seeding expression and strict 720-hour comparison used by the
// scaling assertion, evaluated at four UTC starts. Check both sides of the
// cutoff, for both sizes and all deletion modes, including time elapsed after
// seeding. The real trigger still uses clock_timestamp(); the half-day gap
// leaves its cutoff safely between the same batches during the benchmark.
async function verifySpeedFixtureClock(c: PoolClient) {
  for (const time of ["00:00:01", "00:03:00", "00:06:39", "12:00:00"]) {
    const moment = `2026-12-27T${time}Z`;
    for (const n of [20_000, 40_000]) {
      const { rows } = await c.query(`WITH seeded AS (
        SELECT i,${seedReceivedAt("$1")} AS received_at FROM generate_series(1,$2::int) i
      )
      SELECT elapsed,
        count(*) FILTER (WHERE received_at>$1::timestamptz+elapsed*interval '1 second'-interval '720 hours')::int AS all,
        count(*) FILTER (WHERE i<=$2::int/2 AND received_at>$1::timestamptz+elapsed*interval '1 second'-interval '720 hours')::int AS grouped,
        count(*) FILTER (WHERE i>$2::int/2 AND received_at>$1::timestamptz+elapsed*interval '1 second'-interval '720 hours')::int AS ungrouped
      FROM seeded CROSS JOIN (VALUES (0),(400),(7200)) t(elapsed) GROUP BY elapsed ORDER BY elapsed`,[moment,n]);
      const expected = { all: 11600, grouped: Math.min(n/2,11600), ungrouped: Math.max(0,11600-n/2) };
      assert.deepEqual(rows,[0,400,7200].map(elapsed=>({elapsed,...expected})),`UTC fixture ${time}/${n}`);
      console.log(JSON.stringify({speedFixtureClock:{time,n,rows}}));
    }
  }
}

export async function verifyResearchRecordScaling(adminUrl: string, checks: string[]) {
  const reports: { state:Statistics; n:number; measurements:Awaited<ReturnType<typeof measure>>[] }[] = [];
  for(const state of states){
    for(const n of [20_000,40_000]){
      await withSpeedFixture(adminUrl,state,n,async(c,s,moment)=>{
        if (state === "never" && n === 20_000) {
          await verifySpeedFixtureClock(c);
          checks.push("research_record_speed_fixture_same_cutoff_at_four_utc_starts");
        }
        const expected=[{id:groupId(1),stepCount:n/2},{id:groupId(n/2+1),stepCount:n/2}];
        const conditions={
          all:"true",group:"id<="+(n/2),ungrouped:"id>"+(n/2)
        };
        const measurements:Awaited<ReturnType<typeof measure>>[]=[];
        const counts=async()=> (await c.query(`SELECT
          (SELECT count(*)::int FROM ${s}.research_record_steps WHERE account_key=$1) AS steps,
          (SELECT count(*)::int FROM ${s}.research_record_results WHERE account_key=$1) AS results,
          (SELECT count(*)::int FROM ${s}.research_full_call_log WHERE account_key=$1) AS copies,
          (SELECT count(*)::int FROM ${s}.research_full_call_log_erasures WHERE account_key=$1) AS markers,
          (SELECT count(*)::int FROM ${s}.research_record_failures WHERE account_key=$1) AS failures`,[key])).rows[0];
        for(const mode of ["all","group","ungrouped"] as const){
          const removed=mode==="all"?n:n/2;
          const group=mode==="all"?"all":mode==="group"?expected[0]!.id:"ungrouped";
          const snapshot=mode==="all"?expected:mode==="group"?[expected[0]]:[{id:"ungrouped",stepCount:n/2}];
          // Dates reflect the existing acceptance fixture; older steps must not
          // leave a diagnostic erasure marker after the 720-hour window.
          const expectedMarkers=(await c.query(`SELECT count(*)::int AS count FROM ${s}.research_record_steps
            WHERE account_key=$1 AND (${conditions[mode]}) AND received_at>$2::timestamptz-interval '720 hours'`,[key,moment])).rows[0].count;
          for(const confirmed of [false,true]){
            const label=mode+(confirmed?"-confirmed":"");
            const m=await measure(c,label,`SELECT ${s}.delete_research_record($1,$2,$3::jsonb) AS deleted`,
              [key,group,confirmed?JSON.stringify(snapshot):null],async rows=>{
                assert.equal(rows[0].deleted,true);
                assert.deepEqual(await counts(),{steps:n-removed,results:n-removed,copies:(n-removed)/5,markers:expectedMarkers,failures:mode==="all"?0:1},label);
                const account=(await c.query(`SELECT keep_research_record,research_record_changed_at IS NOT NULL AS changed,
                  research_record_notice_reset_at IS NOT NULL AS reset FROM ${s}.research_use_accounts WHERE account_key=$1`,[key])).rows[0];
                assert.deepEqual(account,{keep_research_record:true,changed:mode==="all",reset:mode==="all"});
              },async()=>{
                await c.query(`INSERT INTO ${s}.research_record_failures(account_key,day,call_id) VALUES($1,current_date,'scale-failure')`,[key]);
                if(mode==="ungrouped"){
                  // The first research's final still verifies its own half.
                  // Remove all avenues of membership for the other half.
                  await c.query(`UPDATE ${s}.research_record_steps SET registration=${receipt("0")},target_registration_id=NULL,
                    conversation_digest=NULL,verified_receipts='{}',finalized=false,findings_saved=false
                    WHERE account_key=$1 AND id>$2`,[key,n/2]);
                }
              });
            measurements.push(m);
          }
        }
        // Inspect the actual orphan-cleanup plan after deleting half the rows,
        // for the planner state seen by the real function. In particular the
        // = ANY list must not be linearly tested for every row of a full scan.
        await inTransaction(c,async()=>{
          await c.query(`SET LOCAL statement_timeout='${hangTimeoutMs}ms'`);
          await c.query(`DELETE FROM ${s}.research_record_steps WHERE account_key=$1 AND id<=$2`,[key,n/2]);
          // Explain the installed deletion's orphan statement, rather than a
          // hand-copied ideal query that could survive a regression in SQL.
          const { rows } = await c.query(`SELECT prosrc FROM pg_proc
            WHERE pronamespace=$1::regnamespace AND proname='delete_research_record'`, [s]);
          assert.equal(rows.length, 1);
          const start = `DELETE FROM ${s}.research_record_results r`;
          const body: string = rows[0].prosrc;
          const offset = body.indexOf(start);
          const end = body.indexOf(";", offset);
          assert.ok(offset >= 0 && end > offset && body.indexOf(start, offset + start.length) === -1,
            "locate the installed orphan-cleanup statement exactly once");
          const sql = body.slice(offset, end).replaceAll("p_key::char(64)", "$1::char(64)");
          const plan=(await c.query("EXPLAIN (FORMAT JSON) "+sql,[key])).rows[0]["QUERY PLAN"][0].Plan;
          console.log(JSON.stringify({orphanCleanupPlan:{state,n,plan}}));
          // A full scan of the inputs to EXCEPT is fine; applying the array
          // as a per-row filter on the deletion target is the quadratic risk.
          const nodes = (node:any):any[] => [node,...(node.Plans??[]).flatMap(nodes)];
          const planNodes=nodes(plan);
          assert.ok(planNodes.some(node=>/result_hash = ANY/.test(node["Index Cond"]??"")),
            "orphan hash array must be used in the target index condition");
          assert.ok(planNodes.every(node=>!/result_hash = ANY/.test(node.Filter??"")),
            "orphan hash array must not be scanned once per result row");
        });
        const revoke=await measure(c,"confirmed-revoke",`UPDATE ${s}.research_use_accounts SET
          status='REVOKED',mode=NULL,activated_at=NULL,revoked_at=now() WHERE account_key=$1 RETURNING status`,[key],async rows=>{
            assert.equal(rows[0].status,"REVOKED");
            const remaining=await counts();
            assert.equal(remaining.steps,0);assert.equal(remaining.results,0);assert.equal(remaining.copies,0);assert.equal(remaining.failures,0);
          },async()=>{
            // This is the existing transaction-local confirmation supplied by
            // revokeAccount, in the disposable acceptance only.
            await c.query("SELECT set_config('askrigor.confirm_research_record_deletion','on',true)");
            await c.query(`INSERT INTO ${s}.research_record_failures(account_key,day,call_id) VALUES($1,current_date,'scale-failure')`,[key]);
          });
        measurements.push(revoke);
        const expire=await measure(c,"diagnostic-retention",`SELECT ${s}.expire_research_full_call_log() AS removed`,[],async rows=>{
          assert.equal(rows[0].removed,n/2);
          assert.deepEqual(await counts(),{steps:n,results:n,copies:n/2,markers:n/2,failures:0});
        },async()=>{
          // 20k/40k diagnostic rows and markers, half expired and half kept.
          // Re-establish the requested catalog state with the same technique
          // as the main fixture (TRUNCATE resets relation size/statistics).
          await c.query(`TRUNCATE ${s}.research_full_call_log,${s}.research_full_call_log_erasures`);
          const fill=async(from:number,to:number)=>{
            await c.query(`INSERT INTO ${s}.research_full_call_log(account_key,call_id,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
              SELECT $1::text,${call("i")},now()-(CASE WHEN i<=$4::int/2 THEN interval '721 hours' ELSE interval '1 hour' END),
                1,'/mcp','chatgpt','acquire_open_full_text','answered',${payload},200 FROM generate_series($2::int,$3::int) i`,[key,from,to,n]);
            await c.query(`INSERT INTO ${s}.research_full_call_log_erasures(account_key,call_id,expires_at)
              SELECT $1::text,${call("i")},now()+(CASE WHEN i<=$4::int/2 THEN interval '-1 hour' ELSE interval '1 hour' END)
              FROM generate_series($2::int,$3::int) i`,[key,from,to,n]);
          };
          if(state==="nearly-empty"){
            await fill(1,1);
            await c.query(`ANALYZE ${s}.research_full_call_log,${s}.research_full_call_log_erasures`);
          }
          await fill(state==="nearly-empty"?2:1,n);
          if(state==="full") await c.query(`ANALYZE ${s}.research_full_call_log,${s}.research_full_call_log_erasures`);
          const stats=(await c.query(`SELECT relname,reltuples FROM pg_class WHERE relnamespace=$1::regnamespace AND relname=ANY($2::text[]) ORDER BY relname`,
            [s,["research_full_call_log","research_full_call_log_erasures"]])).rows;
          for(const row of stats) assert.equal(Number(row.reltuples),state==="never"?-1:state==="nearly-empty"?1:n);
        });
        measurements.push(expire);
        const report={state,n,measurements}; reports.push(report);
        console.log(JSON.stringify({deletionScaling:report}));
        assert.deepEqual(measurements.filter(m=>m.status!=="ok"),[],state+" "+n+" deletion hang guard");
      });
    }
  }
  assert.deepEqual(scalingFaults(reports, 20_000, 40_000, 3.5, 50, "deletionScalingRatios"), [],
    "Research record deletion scaling");
  checks.push("research_record_all_group_ungrouped_confirmed_revoke_and_diagnostic_retention_scale_at_20000_and_40000_in_three_statistics_states");
}

// Exercise the SQL used by the account-page store, including the two export
// passes. Read the installed SQL body for EXPLAIN: a Function Scan alone hides
// the inner plan where the statistics-dependent fan-out occurs.
const readParameterTypes = {
  p_key:"text",p_group:"text",p_from:"timestamptz",p_to:"timestamptz",
  p_after:"timestamptz",p_after_id:"bigint",p_limit:"integer",p_offset:"integer",
  p_ids:"bigint[]",p_ids_only:"boolean",
};
async function explainRead(c: PoolClient,s: string,name: string,args: unknown[],analyze: boolean,generic = false) {
  const {rows}=await c.query(`SELECT prosrc FROM pg_proc WHERE pronamespace=$1::regnamespace AND proname=$2`,[s,name]);
  assert.equal(rows.length,1);
  const types=name==="list_research_record" ? {p_key:"text"} : readParameterTypes;
  const params=Object.entries(types);
  const sql=rows[0].prosrc.replace(/\bp_[a-z_]+\b/g,(param:string)=>{
    const i=params.findIndex(([p])=>p===param);
    assert.ok(i>=0,param);
    return `($${i+1}::${params[i]![1]})`;
  });
  const plan=await inTransaction(c,async()=>{
    await c.query(`SET LOCAL statement_timeout='${hangTimeoutMs}ms'`);
    return (await c.query(`EXPLAIN (${generic ? "GENERIC_PLAN TRUE, " : analyze ? "ANALYZE, BUFFERS, " : ""}VERBOSE, FORMAT JSON) ${sql}`,generic?[]:args)).rows[0]["QUERY PLAN"][0].Plan;
  });
  const nodes=(node:any,guards:string[]=[]):any[]=>{
    const active=[...guards,...(node["One-Time Filter"]?[node["One-Time Filter"]]:[])];
    return [{...node,guards:active},...(node.Plans??[]).flatMap((child:any)=>nodes(child,active))];
  };
  return nodes(plan);
}

export async function verifyResearchRecordReads(adminUrl: string, checks: string[]) {
  const reports:{state:Statistics;n:number;measurements:Awaited<ReturnType<typeof measure>>[]}[]=[];
  const faults:string[]=[];
  for(const state of states){
    for(const n of [5_000,20_000]){
      await withSpeedFixture(adminUrl,state,n,async(c,s)=>{
        const ordered=(await c.query(`SELECT id::text,encode(result_hash,'hex') AS hash,
          (run_start OR (registration IS NOT NULL AND registration=ANY(receipts))) AS "registrationDivider"
          FROM ${s}.research_record_steps WHERE account_key=$1 ORDER BY received_at,id`,[key])).rows;
        const grouped=ordered.filter(r=>Number(r.id)<=n/2);
        const timeline=ordered.filter(r=>Number(r.id)>n/2||r.registrationDivider);
        const batch=timeline.slice(0,5); // RECORD_DOWNLOAD_BATCH_SIZE
        const timelinePage=timeline.slice(0,51); // RECORD_PAGE_SIZE + 1
        const page=grouped.slice(0,50);
        const textProjection='id,"receivedAt",route,app,tool,outcome,arguments_text,result_text,cut,disconnected';
        const args=(group:string,limit:number|null=null,ids:string[]|null=null,only=false)=>[key,group,null,null,null,null,limit,0,ids,only];
        const checkText=(rows:any[],expected:any[])=>{
          assert.deepEqual(rows.map(r=>r.id),expected.map(r=>r.id));
          for(let i=0;i<rows.length;i++){
            assert.equal(digest(rows[i].result_text),expected[i].hash);
            assert.equal(JSON.parse(rows[i].arguments_text).paper,Number(expected[i].id));
          }
        };
        const specs=[
          {label:"list",name:"list_research_record",args:[key],projection:"",verify:(rows:any[])=>{
            assert.deepEqual(rows[0].result.groups.map(({id,stepCount}:any)=>({id,stepCount})).sort((a:any,b:any)=>a.id.localeCompare(b.id)),
              [{id:groupId(1),stepCount:n/2},{id:"ungrouped",stepCount:n/2}].sort((a,b)=>a.id.localeCompare(b.id)));
          }},
          {label:"steps-first-50",name:"read_research_record_steps",args:args(groupId(1),50),projection:textProjection,verify:(r:any[])=>checkText(r,page)},
          {label:"exportIds",name:"read_research_record_steps",args:args(groupId(1),null,null,true),projection:"id",verify:(r:any[])=>assert.deepEqual(r.map(x=>x.id),grouped.map(x=>x.id))},
          {label:"ungroupedTimelineIds",name:"read_research_record_steps",args:args("ungrouped-timeline",null,null,true),projection:'id,"registrationDivider"',verify:(r:any[])=>assert.deepEqual(r,timeline.map(({id,registrationDivider})=>({id,registrationDivider})))},
          {label:"stepsById",name:"read_research_record_steps",args:args("all",null,batch.map(r=>r.id).reverse()),projection:textProjection,verify:(r:any[])=>checkText(r,batch)},
          {label:"stepsById-page",name:"read_research_record_steps",args:args("all",null,timelinePage.map(r=>r.id)),projection:textProjection,verify:(r:any[])=>checkText(r,timelinePage)},
          {label:"ungroupedTimelinePage",name:"read_research_record_steps",args:args("ungrouped-timeline",51,null,true),projection:'id,"registrationDivider"',verify:(r:any[])=>assert.deepEqual(r,timeline.slice(0,51).map(({id,registrationDivider})=>({id,registrationDivider})))},
          {label:"wholeRecordIds",name:"read_research_record_steps",args:args("all",null,null,true),projection:'id,"registrationDivider"',verify:(r:any[])=>assert.deepEqual(r,ordered.map(({id,registrationDivider})=>({id,registrationDivider})))},
        ];
        const measurements=[];
        for(const spec of specs){
          const label=`${state}/${n}/${spec.label}`;
          const sql=spec.name==="list_research_record"?`SELECT ${s}.${spec.name}($1) AS result`:
            `SELECT ${spec.projection} FROM ${s}.${spec.name}(${spec.args.map((_,i)=>"$"+(i+1)).join(",")})`;
          const m=await measure(c,spec.label,sql,spec.args,spec.verify);
          measurements.push(m);
          if(m.status!=="ok") faults.push(label+" timed out");
          // A plan with actual loops proves the inner scan count, not just a
          // planner estimate. On a failed baseline get its non-running plan.
          let nodes:any[];
          try {nodes=await explainRead(c,s,spec.name,spec.args,m.status==="ok");}
          catch(error){if((error as {code?:string}).code!=="57014")throw error;faults.push(label+" EXPLAIN ANALYZE timed out");nodes=await explainRead(c,s,spec.name,spec.args,false);}
          const only=spec.args[9]===true;
          const relations=nodes.filter(p=>p["Relation Name"]||p["Function Name"]==="research_record_memberships");
          const brief=relations.map(p=>({type:p["Node Type"],relation:p["Relation Name"]??p["Function Name"],loops:p["Actual Loops"]??null,
            rows:p["Actual Rows"]??null,index:p["Index Cond"]??p["Recheck Cond"]??null,filter:p.Filter??null}));
          console.log(JSON.stringify({readPlan:label,nodes:brief}));
          if(only && relations.some(p=>p["Relation Name"]==="research_record_results"&&(p["Actual Loops"]??1)>0))
            faults.push(label+" ID-only plan reads results");
          if(!only && spec.name==="read_research_record_steps" && m.status==="ok"){
            const selected=spec.label==="steps-first-50"?page.length:spec.label==="stepsById-page"?timelinePage.length:batch.length;
            const fetched=relations.filter(p=>p["Relation Name"]==="research_record_results")
              .reduce((sum,p)=>sum+(p["Actual Rows"]??0)*(p["Actual Loops"]??0),0);
            if(fetched!==selected) faults.push(label+" result rows read "+fetched+" for "+selected+" chosen IDs");
            const argsFetched=relations.filter(p=>p["Relation Name"]==="research_record_steps"&&(p.Output??[]).some((v:string)=>/\.arguments_text$/.test(v)))
              .reduce((sum,p)=>sum+(p["Actual Rows"]??0)*(p["Actual Loops"]??0),0);
            if(argsFetched!==selected)faults.push(label+" argument rows read "+argsFetched+" for "+selected+" chosen IDs");
            if(spec.args[8]!==null){
              const metadata=relations.filter(p=>p["Relation Name"]==="research_record_steps"&&p["Parent Relationship"]!=="SubPlan")
                .reduce((sum,p)=>sum+(p["Actual Rows"]??0)*(p["Actual Loops"]??0),0);
              if(metadata!==selected)faults.push(label+" metadata rows read "+metadata+" for "+selected+" explicit IDs");
            }
          }
          if(spec.args[1]==="all" && relations.some(p=>p["Function Name"]==="research_record_memberships"&&(p["Actual Loops"]??1)>0))
            faults.push(label+" all/ID batch needlessly computes membership");
          for(const p of nodes){
            const loops=p["Actual Loops"]??0, rows=p["Actual Rows"]??0;
            if(loops>1 && rows*loops>8*n)faults.push(label+" repeated "+p["Node Type"]+" "+rows*loops+" rows");
            if(p["Function Name"]==="research_record_memberships" && loops>1)faults.push(label+" repeated membership function");
            if(loops>1 && ["research_record_steps","research_record_results"].includes(p["Relation Name"])){
              const cond=p["Index Cond"]??p["Recheck Cond"]??"";
              const exact=p["Relation Name"]==="research_record_steps"?/\bid\s*=/.test(cond):/\baccount_key\s*=/.test(cond)&&/\bresult_hash\s*=/.test(cond);
              if(!exact) faults.push(label+" repeated non-keyed table scan "+p["Relation Name"]);
            }
          }
        }
        // The store's repeated stepsById export batches must not rescan the
        // account per batch in the generic plan. Inspect the two guarded
        // candidate branches as well as the actual specialized plans above.
        const generic=await explainRead(c,s,"read_research_record_steps",args("all",null,batch.map(r=>r.id)),false,true);
        const gSteps=generic.filter(p=>p["Relation Name"]==="research_record_steps");
        const gResults=generic.filter(p=>p["Relation Name"]==="research_record_results");
        const gSummary=[...gSteps,...gResults].map(p=>({relation:p["Relation Name"],node:p["Node Type"],
          parent:p["Parent Relationship"],index:p["Index Cond"]??null,filter:p.Filter??null,guards:p.guards}));
        console.log(JSON.stringify({genericReadPlan:{state,n,access:gSummary}}));
        const noIds=gSteps.filter(p=>p.guards.some((g:string)=>/\$9 IS NULL/.test(g)));
        const ids=gSteps.filter(p=>p.guards.some((g:string)=>/\$9 IS NOT NULL/.test(g)));
        const exactId=(p:any)=>/Index Scan|Index Only Scan/.test(p["Node Type"])&&/\bid\s*=\s*[^=]+\.id\b/.test(p["Index Cond"]??"");
        if(noIds.length!==1||ids.length!==1||!exactId(ids[0])||
          gSteps.some(p=>!noIds.includes(p)&&!ids.includes(p)&&!(p["Parent Relationship"]==="SubPlan"&&exactId(p))))
          faults.push(state+"/"+n+" generic explicit-ID path is not isolated from the whole-account scan");
        if(gResults.length!==1||!/\baccount_key\s*=/.test(gResults[0]["Index Cond"]??"")||
          !/\bresult_hash\s*=/.test(gResults[0]["Index Cond"]??"")) faults.push(state+"/"+n+" generic result lookup is not exact");
        const report={state,n,measurements};
        reports.push(report);
        console.log(JSON.stringify({recordReads:report,liveReadLimitMs:1500}));
      },true);
    }
  }
  faults.push(...scalingFaults(reports, 5_000, 20_000, 7, 150, "readScalingRatios"));
  assert.deepEqual(faults,[],"Research record read plans and scaling");
  checks.push("research_record_list_group_page_export_ids_ungrouped_timeline_and_id_batch_scale_without_repeated_scans");
}

// Reproduce the actual 0055 read and membership functions under distinct,
// schema-qualified names in a disposable schema. Compare every returned
// column and row order, not merely counts, with deterministic random shapes.
export async function compareResearchRecordReads(adminUrl:string,checks:string[]) {
  const old=await readFile(new URL("../packages/evidence-repository/migrations/0055_research_record.sql",import.meta.url),"utf8");
  const original=(name:string,end:string)=>{
    const start=old.indexOf("CREATE OR REPLACE FUNCTION "+name+"(");
    const finish=old.indexOf("CREATE OR REPLACE FUNCTION "+end+"(",start);
    assert.ok(start>=0&&finish>start,name);
    return old.slice(start,finish);
  };
  // A fixed PRNG seed makes any counterexample repeatable without touching SQL
  // random seeds or a server setting.
  let rng=0x7900082;
  const pick=(n:number)=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return (rng>>>0)%n;};
  const choose=<T>(items:readonly T[])=>items[pick(items.length)]!;
  const accounts=Array.from({length:192},(_,i)=>digest("synthetic-read-compare-account:"+i));
  const shapes=accounts.map((account_key,i)=>{
    const count=5+pick(24);
    const ids=Array.from({length:count},(_,j)=>1000+32*i+j);
    return {account_key,ids,receipts:ids.map(x=>digest("random-receipt:"+x))};
  });
  const allIds=shapes.flatMap(x=>x.ids);
  const steps=shapes.flatMap(({account_key,ids,receipts},a)=>ids.map((id,j)=>{
    const r=receipts[j]!;
    const registration=choose([r,choose(receipts),null,digest("missing-registration:"+a)]);
    const emitted=choose<string[]|null[]>([[r],[],[r,r],[choose(receipts)],[null]]);
    const verified=Array.from({length:pick(6)},()=>choose([choose(receipts),digest("missing-receipt:"+a),null]));
    const result_text=JSON.stringify({synthetic_result:pick(6)}); // Shared hash, including across accounts.
    const app=choose(["chatgpt","claude","gemini","other","unknown"]);
    const outcome=choose(["answered","failed","refused","interrupted"]);
    return {id,account_key,call_id:`synthetic-read-${id}`,
      received_at:new Date(Date.UTC(2026,0,1,0,0,pick(7))).toISOString(),
      route:"/mcp",app,outcome,tool:"acquire_open_full_text",
      arguments_text:JSON.stringify({synthetic_step:id}),result_text,result_hash:digest(result_text),
      conversation_digest:choose([null,digest("conversation-a:"+a),digest("conversation-b:"+a)]),
      registration:j===0?r:registration,target_registration_id:choose([null,null,choose(ids),choose(allIds)]),
      receipts:j===0?[r]:emitted,verified_receipts:verified,finalized:pick(4)===0,findings_saved:pick(3)===0,
      run_start:pick(5)===0,cut:pick(5)===0,disconnected:outcome==="interrupted"||pick(5)===0};
  }));
  await withSpeedFixture(adminUrl,"full",20,async(c,s)=>{
    const oldMembership=original("research_record_memberships","list_research_record")
      .replace("CREATE OR REPLACE FUNCTION research_record_memberships(","CREATE OR REPLACE FUNCTION "+s+".research_record_memberships_0055(")
      .replaceAll("__SCHEMA__",s);
    const oldRead=original("read_research_record_steps","delete_research_record")
      .replace("CREATE OR REPLACE FUNCTION read_research_record_steps(","CREATE OR REPLACE FUNCTION "+s+".read_research_record_steps_0055(")
      .replaceAll("__SCHEMA__",s).replaceAll(s+".research_record_memberships(",s+".research_record_memberships_0055(");
    await c.query(oldMembership+oldRead);
    const installed=(await c.query(`SELECT proname,prosrc,proconfig,prosecdef,provolatile FROM pg_proc
      WHERE pronamespace=$1::regnamespace AND proname=ANY($2::text[]) ORDER BY proname`,
      [s,["read_research_record_steps","read_research_record_steps_0055","research_record_memberships","research_record_memberships_0055"]])).rows;
    assert.equal(installed.length,4);
    for(const name of ["read_research_record_steps","research_record_memberships"]){
      const newer=installed.find(x=>x.proname===name),prior=installed.find(x=>x.proname===name+"_0055");
      assert.notEqual(newer.prosrc,prior.prosrc);
      assert.deepEqual([newer.proconfig,newer.prosecdef,newer.provolatile],[prior.proconfig,prior.prosecdef,prior.provolatile]);
    }
    await c.query(`INSERT INTO ${s}.research_use_accounts(account_key,status,mode,activated_at,created_at,updated_at,keep_research_record)
      SELECT k,'ACTIVE','PAID_PRIVATE',now(),now(),now(),true FROM unnest($1::text[]) k`,[accounts]);
    await c.query(`INSERT INTO ${s}.research_record_results(account_key,result_hash,result_text)
      SELECT DISTINCT account_key,decode(result_hash,'hex'),result_text
      FROM jsonb_to_recordset($1::jsonb) AS j(account_key text,result_hash text,result_text text)`,[JSON.stringify(steps)]);
    await c.query(`INSERT INTO ${s}.research_record_steps(id,account_key,call_id,received_at,route,app,tool,outcome,arguments_text,result_hash,
      conversation_digest,registration,target_registration_id,receipts,verified_receipts,finalized,findings_saved,run_start,cut,disconnected)
      OVERRIDING SYSTEM VALUE SELECT id,account_key,call_id,received_at,route,app,tool,outcome,arguments_text,decode(result_hash,'hex'),
        conversation_digest,registration,target_registration_id,receipts,verified_receipts,finalized,findings_saved,run_start,cut,disconnected
      FROM jsonb_to_recordset($1::jsonb) AS j(id bigint,account_key text,call_id text,received_at timestamptz,route text,app text,tool text,
        outcome text,arguments_text text,result_hash text,conversation_digest text,registration text,target_registration_id bigint,
        receipts text[],verified_receipts text[],finalized boolean,findings_saved boolean,run_start boolean,cut boolean,disconnected boolean)`,[JSON.stringify(steps)]);
    await c.query(`ANALYZE ${s}.research_record_steps,${s}.research_record_results`);
    let comparisons=0,comparedRows=0;
    const counts:Record<string,number>={};
    const compare=async(label:string,args:unknown[],allowed:Set<string>)=>{
      const params=args.map((_,i)=>"$"+(i+1)).join(",");
      const projected=(name:string)=>`coalesce((SELECT jsonb_agg(to_jsonb(r)-'ordinality' ORDER BY ordinality)
        FROM ${s}.${name}(${params}) WITH ORDINALITY r),'[]'::jsonb)`;
      const {rows}=await c.query(`SELECT ${projected("read_research_record_steps")} AS candidate,${projected("read_research_record_steps_0055")} AS original`,args);
      const row=rows[0];
      assert.deepEqual(row.candidate,row.original,JSON.stringify({label,args}));
      for(const step of row.candidate){
        assert.ok(allowed.has(step.id),"cross-account step "+step.id);
        if(args[9]===true){
          assert.equal(step.arguments_text,null);
          assert.equal(step.result_text,null);
        }
      }
      comparisons++;comparedRows+=row.candidate.length;counts[label]=(counts[label]??0)+1;
    };
    for(const shape of shapes){
      const {account_key,ids}=shape,allowed=new Set(ids.map(String));
      const groupRows=(await c.query(`SELECT group_id FROM ${s}.research_record_memberships($1)
        UNION SELECT group_id FROM ${s}.research_record_memberships_0055($1) ORDER BY group_id`,[account_key])).rows;
      const groups=[...new Set(groupRows.map(x=>x.group_id).concat(["all","ungrouped",digest("nonexistent-group")]))];
      const of=(group:string,limit:number|null=null,offset=0,only=false,requested:string[]|null=null,
        from:string|null=null,to:string|null=null,after:string|null=null,afterId:string|null=null)=>
        [account_key,group,from,to,after,afterId,limit,offset,requested,only];
      const date=(seconds:number)=>new Date(Date.UTC(2026,0,1,0,0,seconds)).toISOString();
      const tied=steps.find(row=>row.id===ids[1])!;
      for(const group of groups){
        await compare("steps",of(group,50),allowed);
        await compare("offset",of(group,3,2),allowed);
        await compare("time-window",of(group,6,1,false,null,date(1),date(5)),allowed);
        await compare("cursor-tied-time",of(group,5,0,false,null,null,null,tied.received_at,String(tied.id)),allowed);
        await compare("exportIds",of(group,null,0,true),allowed);
      }
      await compare("ungroupedTimelineIds",of("ungrouped-timeline",null,0,true),allowed);
      await compare("ungroupedTimelinePage",of("ungrouped-timeline",4,3,true),allowed);
      await compare("wholeRecordIds",of("all",null,0,true),allowed);
      const foreign=allIds.find(id=>!allowed.has(String(id)))!;
      const requested=[String(ids.at(-1)),String(ids[0]),String(ids[0]),String(ids[1]),String(foreign),"999999999"].reverse();
      await compare("stepsById",of("all",null,0,false,requested),allowed);
      await compare("stepsById-empty",of("all",null,0,false,[]),allowed);
      await compare("stepsById-page",of("all",null,0,false,ids.map(String).reverse()),allowed);
    }
    await compare("wrong-account",[digest("missing-account"),"all",null,null,null,null,null,0,null,false],new Set());
    await compare("invalid-account",["invalid","all",null,null,null,null,null,0,null,true],new Set());
    assert.ok(comparisons>=192*10&&comparedRows>192*5);
    console.log(JSON.stringify({readComparison:{seed:"0x7900082",accounts:accounts.length,steps:steps.length,comparisons,comparedRows,counts}}));
  });
  checks.push("research_record_reader_0082_matches_0055_every_column_and_order_for_random_accounts_store_queries");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) throw new Error("Disposable DATABASE_URL required");
  if (process.argv.includes("--compare-reads")) await compareResearchRecordReads(process.env.DATABASE_URL, []);
  else if (process.argv.includes("--reads")) await verifyResearchRecordReads(process.env.DATABASE_URL, []);
  else if (process.argv.includes("--scale")) await verifyResearchRecordScaling(process.env.DATABASE_URL, []);
  else if (process.argv.includes("--compare")) await compareResearchRecordFunctions(process.env.DATABASE_URL, []);
  else if (process.argv.includes("--verify")) await verifyResearchRecordSpeed(process.env.DATABASE_URL, []);
  else await measureReceiptGrouping(process.env.DATABASE_URL);
}
