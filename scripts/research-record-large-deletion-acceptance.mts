import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { Pool } from "pg";
import { PostgresResearchContributorAccessStore, researchAccountKeyForSubject } from "@askrigor/evidence-repository";
import { researchAccessPoolOptions } from "../apps/research-mcp/src/config.js";
import { ResearchRecordCapture } from "../apps/research-mcp/src/research-record-capture.js";
import { closeAtlasServers, fixture, tokenFor } from "../tests/helpers/atlas-participation-fixture.js";
import { verifySaveDuringErasure, verifySaveLockPolicy } from "./research-record-concurrent-append-acceptance.mts";
import { verifyParallelResults } from "./research-record-parallel-results-acceptance.mts";

const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const stepsPerResearch = 10_000;

/** Load distinct, 8 KiB synthetic tool results in bulk. One in five calls also has its exact diagnostic copy;
 * at 400 calls per UTC day this fits the ordinary account's 200-copy daily limit. The actual erasures below
 * all use the restricted login, the server's pool configuration and the production SQL/triggers. */
async function seedResearch(admin: Pool, schema: string, key: string, hint: string, count: number) {
  const seeded = await admin.query(`WITH payloads AS MATERIALIZED (
      SELECT n, gen_random_uuid() AS call_id,
        jsonb_build_object('content', jsonb_build_array(jsonb_build_object('type','text','text',
          $2::text || n::text || repeat(' Synthetic study result.', 342))))::text AS result
      FROM generate_series(1,$3::integer) AS n
    ), results AS (
      INSERT INTO ${schema}.research_record_results(account_key,result_hash,result_text)
      SELECT $1,sha256(convert_to(result,'UTF8')),result FROM payloads RETURNING result_hash
    ), steps AS (
      INSERT INTO ${schema}.research_record_steps(account_key,call_id,received_at,route,app,tool,outcome,
        arguments_text,result_hash,conversation_digest,receipts,verified_receipts,finalized,findings_saved)
      SELECT $1,p.call_id::text,date_trunc('day',now()) - ((p.n - 1)/400+1)*interval '1 day' + (p.n%400)*interval '1 second',
        '/mcp','chatgpt','acquire_open_full_text','answered',jsonb_build_object('paper',p.n)::text,r.result_hash,$2,
        '{}','{}',false,false FROM payloads p JOIN results r ON r.result_hash=sha256(convert_to(p.result,'UTF8'))
      RETURNING account_key,call_id,received_at,arguments_text
    )
    INSERT INTO ${schema}.research_full_call_log(account_key,call_id,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
    SELECT s.account_key,p.call_id,s.received_at,1,'/mcp','chatgpt','acquire_open_full_text','answered',
      jsonb_build_object('arguments',s.arguments_text::jsonb,'result',p.result::jsonb)::text,200
      FROM steps s JOIN payloads p ON s.call_id=p.call_id::text WHERE p.n%5=1`, [key, hint, count]);
  assert.equal(seeded.rowCount, Math.ceil(count / 5));
}

export async function verifyLargeRecordDeletion(admin: Pool, accessUrl: string, schema: string, checks: string[]) {
  const access = new PostgresResearchContributorAccessStore(researchAccessPoolOptions({
    connectionString: accessUrl, schema, ssl: false, identitySecret: Buffer.alloc(32, 19),
  }));
  const store = access.researchRecordStore();
  const failureDirectory = await mkdtemp(join(tmpdir(), "askrigor-contended-saves-"));
  const capture = new ResearchRecordCapture(store, { failureDirectory });
  const atlas = await fixture({ researchRecord: {
    isDevAccount: () => false, enabled: key => store.preference(key, false), setPreference: store.setPreference.bind(store),
    async list(key) { await capture.flushFailures(key); return store.list(key); },
    ungroupedTimelineIds: store.ungroupedTimelineIds.bind(store), steps: store.steps.bind(store),
    stepsById: store.stepsById.bind(store), exportIds: store.exportIds.bind(store), deleteConfirmed: store.deleteConfirmed.bind(store),
  } });
  const subject = "synthetic-bulk-deletion";
  const key = researchAccountKeyForSubject(atlas.settings.identitySecret, subject);
  const independentSubject = "synthetic-independent-account";
  const independent = researchAccountKeyForSubject(atlas.settings.identitySecret, independentSubject);
  const other = digest("synthetic-bulk-revocation");
  const first = digest("synthetic-first-bulk-research");
  const second = digest("synthetic-second-bulk-research");
  const keep = digest("synthetic-preserved-research");
  const path = "/atlas/account/research-record";
  const counts = async (account: string) => (await admin.query(`SELECT
    (SELECT count(*)::integer FROM ${schema}.research_record_steps WHERE account_key=$1) AS steps,
    (SELECT count(*)::integer FROM ${schema}.research_record_results WHERE account_key=$1) AS results,
    (SELECT count(*)::integer FROM ${schema}.research_full_call_log WHERE account_key=$1) AS copies`, [account])).rows[0];
  try {
    await admin.query(`INSERT INTO ${schema}.research_use_accounts
      (account_key,status,mode,activated_at,created_at,updated_at,keep_research_record,keep_full_call_log)
      SELECT key,'ACTIVE','PAID_PRIVATE',now()-interval '29 days',now()-interval '29 days',now(),true,true
      FROM unnest($1::text[]) AS key`, [[key, other, independent]]);
    await seedResearch(admin, schema, key, first, stepsPerResearch);
    await seedResearch(admin, schema, key, keep, 1);
    await seedResearch(admin, schema, other, first, stepsPerResearch);
    const full = { steps: stepsPerResearch, results: stepsPerResearch, copies: stepsPerResearch / 5 };
    const withSentinel = { steps: full.steps + 1, results: full.results + 1, copies: full.copies + 1 };
    assert.deepEqual(await counts(key), withSentinel);
    assert.deepEqual(await counts(other), full);
    const cookie = await atlas.signIn(subject);
    const eraseForm = async (pagePath: string, action: string) => {
      const page = await atlas.get(pagePath, cookie);
      assert.equal(page.response.status, 200);
      const form = page.body.split(`action="${action}"`)[1]?.split("</form>")[0] ?? "";
      const snapshot = form.match(/name="snapshot" value="([a-f0-9]{64})"/u)?.[1];
      assert.ok(snapshot, "the signed-in person can see the exact-count deletion form");
      const start = performance.now();
      const erased = await atlas.post(action, { csrf: tokenFor(page.body, action), snapshot, confirm: "yes" }, { cookie });
      assert.equal(erased.status, 303, "confirmed deletion must complete through the signed-in Atlas route");
      return Math.round(performance.now() - start);
    };
    const groupPath = `${path}/${digest("conversation:" + first)}`;
    const groupMs = await eraseForm(groupPath, groupPath + "/delete");
    assert.deepEqual(await counts(key), { steps: 1, results: 1, copies: 1 });
    assert.deepEqual((await store.list(key)).groups.map(g => g.id), [digest("conversation:" + keep)]);
    assert.deepEqual(await counts(other), full);
    await seedResearch(admin, schema, key, second, stepsPerResearch);
    assert.deepEqual(await counts(key), withSentinel);
    const allMs = await eraseForm("/atlas/account", path + "/delete-all");
    const empty = { steps: 0, results: 0, copies: 0 };
    assert.deepEqual(await counts(key), empty);
    assert.deepEqual(await counts(other), full);
    const ordinary = await access.getAccount(other);
    assert.ok(ordinary);
    const time = new Date().toISOString();
    const revokeStart = performance.now();
    await access.revokeAccount({ ...ordinary, status: "REVOKED", mode: null, noticeVersion: null, agreement: null,
      activatedAt: null, revokedAt: time, updatedAt: time }, { developer: false, confirmRecordDeletion: true });
    const revokeMs = Math.round(performance.now()-revokeStart);
    assert.deepEqual(await counts(other), empty);
    assert.equal((await access.getAccount(other))?.status, "REVOKED");
    checks.push("atlas_deletes_one_and_all_large_researches_and_confirmed_revocation_erases_10000_steps_and_linked_copies");
    console.log(JSON.stringify({ large_research_record: { group_steps: stepsPerResearch, group_ms: groupMs,
      whole_record_steps: stepsPerResearch + 1, whole_record_ms: allMs, revoked_steps: stepsPerResearch, revoke_ms: revokeMs } }));

    const concurrentGroup = digest("synthetic-concurrent-erasure");
    await seedResearch(admin, schema, key, concurrentGroup, 20_000);
    const concurrentPath = path + "/" + digest("conversation:" + concurrentGroup);
    const { saveMs, missed, files, missedIds } = await verifySaveDuringErasure(admin, schema, access, atlas.settings.identitySecret,
      failureDirectory, [subject, independentSubject], () => eraseForm(concurrentPath, concurrentPath + "/delete"));
    assert.deepEqual(await counts(key), empty);
    assert.deepEqual((await readdir(failureDirectory)).sort(), files, "all notices survive the completed deletion");
    const account = await atlas.get("/atlas/account", cookie);
    assert.equal(account.response.status, 200);
    const replayed = await admin.query(`SELECT call_id FROM ${schema}.research_record_failures
      WHERE account_key=$1 ORDER BY call_id`, [key]);
    assert.deepEqual(replayed.rows.map(row => row.call_id), missedIds.sort());
    assert.deepEqual(await readdir(failureDirectory), [], "successful replay removes the journal files");
    const failures = (await store.list(key)).notices.filter(notice => notice.kind === "failed");
    assert.equal(failures.reduce((total, notice) => total + notice.count, 0), missed);
    for (const { day, count } of failures) {
      assert.ok(account.body.includes(`${day} (UTC) · ${count} ${count === 1 ? "step" : "steps"} that could not be saved`),
        "the signed-in account page reports each missed call against its UTC day");
    }
    assert.equal((await store.list(independent)).notices.length, 0);
    checks.push("concurrent_account_saves_before_20000_step_erasure_finishes_and_contending_calls_show_as_unsaved");
    console.log(JSON.stringify({ concurrent_research_save: { deleted_steps: 20_000, other_account_saved_ms: saveMs,
      deleting_account_unsaved_steps: missed } }));
    checks.push("missed_step_journal_survives_entire_group_erasure_and_replays_each_event_once");
    await verifyParallelResults(admin, accessUrl, schema, access, atlas.settings.identitySecret, independentSubject, failureDirectory);
    checks.push("eight_parallel_megabyte_results_survive_a_real_durable_lock_timeout_with_exact_replies_and_no_missed_steps");
    await verifySaveLockPolicy(admin, schema);
    checks.push("short_save_lock_wait_is_scoped_to_three_save_operations_and_restores_the_callers_limit");

    // Make the sweep wait longer than a foreground query even on the fastest DB. Observe it waiting on
    // our exact blocker before timing the pause. A short pool timeout would cancel it and leave the row behind.
    await admin.query(`INSERT INTO ${schema}.research_full_call_log
      (account_key,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
      VALUES ($1,now()-interval '31 days',1,'/mcp','chatgpt','search_pubmed','answered','{}',200)`, [key]);
    const locker = await admin.connect();
    try {
      await locker.query("BEGIN");
      await locker.query(`LOCK TABLE ${schema}.research_full_call_log IN SHARE MODE`);
      const pid = (await locker.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      const sweep = access.fullCallLogStore().sweep().then(count => ({count}), () => ({count: -1}));
      const start = performance.now();
      while (!(await admin.query("SELECT EXISTS(SELECT FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))) AS waiting", [pid])).rows[0].waiting) {
        assert.ok(performance.now()-start < 4_000, "the sweep did not reach the locked diagnostic log");
        await delay(20);
      }
      await delay(1_750);
      await locker.query("COMMIT");
      assert.ok((await sweep).count >= 1, "the delayed expiry sweep still removes expired rows");
      assert.equal((await counts(key)).copies, 0);
      checks.push("expiry_sweep_waits_past_foreground_deadline_and_erases_the_expired_diagnostic");
    } finally {
      await locker.query("ROLLBACK");
      locker.release();
    }
  } finally {
    await closeAtlasServers();
    await access.close();
    await rm(failureDirectory, { recursive: true, force: true });
    await admin.query(`DELETE FROM ${schema}.research_full_call_log WHERE account_key=ANY($1::text[])`, [[key, other, independent]]);
    await admin.query(`DELETE FROM ${schema}.research_use_accounts WHERE account_key=ANY($1::text[])`, [[key, other, independent]]);
  }
}
