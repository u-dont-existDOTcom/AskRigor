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

async function measure(c: PoolClient, label: string, sql: string, args: unknown[], verify: (rows: any[]) => void | Promise<void>, prepare?: () => Promise<void>, timeout = limit) {
  return inTransaction(c, async () => {
    await prepare?.();
    await c.query(`SET LOCAL statement_timeout='${timeout}ms'`);
    const start = performance.now();
    try {
      const { rows } = await c.query(sql, args);
      const ms = Math.round(performance.now() - start);
      await verify(rows);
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
      [s,["research_record_memberships","erase_research_step_diagnostic","delete_research_record"]])).rows;
    const rights = await acl();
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
        if(original) await c.query(oldBodies.replaceAll("__SCHEMA__",s));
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
// rollback or assertions. The 40k cap scales with the original 20k five-second
// limit; the ratio assertion also catches a near-quadratic increase.
export async function verifyResearchRecordScaling(adminUrl: string, checks: string[]) {
  const reports: { state:Statistics; n:number; measurements:Awaited<ReturnType<typeof measure>>[] }[] = [];
  for(const state of states){
    for(const n of [20_000,40_000]){
      await withSpeedFixture(adminUrl,state,n,async(c,s)=>{
        const timeout=limit*n/20_000;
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
            WHERE account_key=$1 AND (${conditions[mode]}) AND received_at>clock_timestamp()-interval '720 hours'`,[key])).rows[0].count;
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
              },timeout);
            measurements.push(m);
          }
        }
        // Inspect the actual orphan-cleanup plan after deleting half the rows,
        // for the planner state seen by the real function. In particular the
        // = ANY list must not be linearly tested for every row of a full scan.
        await inTransaction(c,async()=>{
          await c.query(`DELETE FROM ${s}.research_record_steps WHERE account_key=$1 AND id<=$2`,[key,n/2]);
          const plan=(await c.query(`EXPLAIN (FORMAT JSON) DELETE FROM ${s}.research_record_results r
            WHERE account_key=$1::char(64) AND result_hash=ANY(ARRAY(
              SELECT result_hash FROM ${s}.research_record_results WHERE account_key=$1::char(64)
              EXCEPT SELECT result_hash FROM ${s}.research_record_steps WHERE account_key=$1::char(64)))`,[key])).rows[0]["QUERY PLAN"][0].Plan;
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
          },timeout);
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
        },timeout);
        measurements.push(expire);
        const report={state,n,measurements}; reports.push(report);
        console.log(JSON.stringify({deletionScaling:report}));
        assert.deepEqual(measurements.filter(m=>m.status!=="ok" || m.ms>=timeout),[],state+" "+n+" deletion timeouts");
      });
    }
  }
  const ratios=[];
  for(const state of states){
    const small=reports.find(r=>r.state===state&&r.n===20_000)!;
    const large=reports.find(r=>r.state===state&&r.n===40_000)!;
    for(const m of small.measurements){
      const big=large.measurements.find(r=>r.label===m.label)!;
      const ratio=big.ms/Math.max(m.ms,1);
      ratios.push({state,label:m.label,ms20k:m.ms,ms40k:big.ms,ratio:Number(ratio.toFixed(2))});
      // A small fixed allowance prevents a millisecond-scale scheduler hiccup
      // failing the test; it does not excuse a 4x increase on the slow paths.
      assert.ok(big.ms<=3.5*m.ms+50,JSON.stringify(ratios.at(-1)));
    }
  }
  console.log(JSON.stringify({deletionScalingRatios:ratios}));
  checks.push("research_record_all_group_ungrouped_confirmed_revoke_and_diagnostic_retention_scale_at_20000_and_40000_in_three_statistics_states");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) throw new Error("Disposable DATABASE_URL required");
  if (process.argv.includes("--scale")) await verifyResearchRecordScaling(process.env.DATABASE_URL, []);
  else if (process.argv.includes("--compare")) await compareResearchRecordFunctions(process.env.DATABASE_URL, []);
  else if (process.argv.includes("--verify")) await verifyResearchRecordSpeed(process.env.DATABASE_URL, []);
  else await measureReceiptGrouping(process.env.DATABASE_URL);
}
