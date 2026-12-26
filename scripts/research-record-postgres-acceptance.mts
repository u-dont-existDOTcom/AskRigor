import { ResearchRecordCapture } from "../apps/research-mcp/src/research-record-capture.js";
import { verifyReconstruction } from "./research-record-reconstruction-acceptance.mts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { printResearchRecord } from "./read-research-record.mts";
import { Pool } from "pg";
import {
  FULL_CALL_LOG_TRUNCATED, cleanStoredResearchInputs, researchInputFingerprint, PostgresEvidenceRepository, PostgresResearchRecordStore, type PostgresResearchContributorAccessStore,
} from "@askrigor/evidence-repository";

const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const dev = digest("synthetic-research-record-acceptance-dev");
const ordinary = digest("synthetic-research-record-acceptance-ordinary");

type Entry = Parameters<PostgresResearchRecordStore["append"]>[0];
type Context = { admin: Pool; restricted: Pool; accessStore: PostgresResearchContributorAccessStore; schema: string; adminUrl: string; checks: string[] };

function call(key: string, number: number, time: number): Entry {
  const id = String(number).padStart(12, "0");
  return {
    callId: `dcfa4200-d0d3-407d-83e7-${id}`, accountKey: key, receivedAt: new Date(time + number).toISOString(),
    route: "/mcp", app: "chatgpt", tool: "search_pubmed", outcome: "answered",
    arguments: { query: "Synthetic research", page: number }, result: { content: [{ type: "text", text: "Synthetic result" }] },
  };
}

async function seedAccounts(admin: Pool, schema: string) {
  await admin.query(`INSERT INTO ${schema}.research_use_accounts
    (account_key, status, mode, activated_at, created_at, updated_at)
    VALUES ($1, 'ACTIVE', 'PAID_PRIVATE', now(), now(), now()), ($2, 'ACTIVE', 'PAID_PRIVATE', now(), now(), now())`,
  [dev, ordinary]);
}

/** All of the prose is from tracked public documentation. Use different real paragraphs, identifiers and result pages
 * instead of repeating filler or using random bytes. This workload represents sizes and redundancy, not a real person's calls. */
async function replayEntries(time: number): Promise<Entry[]> {
  const files = [
    "external-study-evidence-sources", "optional-external-study-evidence-adapters", "treatment-landscape-workflow",
    "forum-outlier-and-reddit-retrieval-playbook", "public-review-checklist", "public-evidence-gap-intake",
    "synthetic-evidence-gap-lab", "retraction-watch-snapshot",
  ];
  const corpus = (await Promise.all(files.map((name) =>
    readFile(new URL(`../docs/${name}.md`, import.meta.url), "utf8")))).join("\n");
  const corpusLoop = corpus + corpus;
  const excerpt = (seed: number, size: number) => {
    const start = (7919 * seed) % corpus.length;
    return corpusLoop.slice(start, start + size);
  };
  const conversationDigest = digest("synthetic research conversation");
  const question = "How comparable are the reported findings across the included studies?";
  const entries: Entry[] = [];
  for (let i = 0; i < 150; i++) {
    const base = call(dev, i, time);
    const grouping = { conversationDigest, receipts: [digest(`synthetic receipt ${i}`)] };
    if (i === 0) {
      entries.push({ ...base, tool: "manage_research_access", arguments: { action: "register_plain_answer", plainAnswer: { researchTarget: question,
        text: "The included studies may differ in design and reporting." } }, result: { content: [{ type: "text", text: "Plain answer registered." }] },
        grouping: { ...grouping, registration: grouping.receipts[0]!, question } });
    } else if (i <= 98) {
      const records = Array.from({ length: 12 }, (_, j) => ({
        id: `synthetic-study-${i}-${j}`, title: excerpt(i * 12 + j, 64), abstract: excerpt(i * 12 + j + 37, 400 + 11 * j),
      }));
      entries.push({ ...base, grouping, arguments: { query: `synthetic comparison ${i}`, limit: 12 },
        result: { content: [{ type: "text", text: "Found 12 records." }], structuredContent: { records } } });
    } else if (i < 149) {
      // Forty different reads (24–48k characters) and ten reads of precisely the same paper, as in a repeated lookup.
      const paper = (i - 99) % 40;
      const id = `synthetic-study-${paper}`;
      const body = excerpt(paper + 5, 24_000 + 600 * paper);
      entries.push({ ...base, grouping, tool: "acquire_open_full_text", arguments: { locator: id },
        result: { content: [{ type: "text", text: "Full text follows." }], structuredContent: { id, text: body } } });
    } else {
      entries.push({ ...base, tool: "finalize_research", arguments: { researchTarget: question },
        grouping: { ...grouping, verifiedReceipts: entries.flatMap((item) => item.grouping!.receipts!), finalized: true, question },
        result: { content: [{ type: "text", text: "Synthetic final check complete." }] } });
    }
  }
  return entries;
}

async function measureReplay(context: Context, store: PostgresResearchRecordStore) {
  const { admin, schema } = context;
  const size = async () => Number((await admin.query(`SELECT SUM(pg_total_relation_size(oid)) AS bytes FROM pg_class
    WHERE relnamespace = $1::regnamespace AND relkind = 'r' AND relname LIKE 'research_record_%'`, [schema])).rows[0].bytes);
  const before = await size();
  for (const entry of await replayEntries(Date.now() + 1000)) assert.equal(await store.append(entry, true), true);
  const { rows: [stats] } = await admin.query(`WITH arguments AS (
      SELECT COUNT(*) AS calls, SUM(octet_length(s.arguments_text)) AS raw, SUM(pg_column_size(s.arguments_text)) AS stored,
             SUM(octet_length(r.result_text)) AS all_results
        FROM ${schema}.research_record_steps s JOIN ${schema}.research_record_results r
          ON (r.account_key, r.result_hash) = (s.account_key, s.result_hash) WHERE s.account_key = $1),
    results AS (SELECT COUNT(*) AS distinct_results, SUM(octet_length(result_text)) AS raw,
                       SUM(pg_column_size(result_text)) AS stored FROM ${schema}.research_record_results WHERE account_key = $1)
    SELECT calls::integer, distinct_results::integer, (arguments.raw + all_results)::integer AS logical_bytes,
           (arguments.raw + results.raw)::integer AS deduplicated_bytes, (arguments.stored + results.stored)::integer AS compressed_bytes
      FROM arguments, results`, [dev]);
  assert.equal(stats.calls, 150);
  assert.equal(stats.distinct_results, 140);
  assert.ok(stats.logical_bytes > stats.deduplicated_bytes && stats.deduplicated_bytes > stats.compressed_bytes);
  const relationGrowth = await size() - before;
  process.stdout.write(JSON.stringify({ research_record_replay: { ...stats, relation_growth_bytes: relationGrowth,
    at_2000_calls: { logical_bytes: Math.ceil(stats.logical_bytes * 2000 / 150),
      compressed_bytes: Math.ceil(stats.compressed_bytes * 2000 / 150), relation_growth_bytes: Math.ceil(relationGrowth * 2000 / 150) } } }) + "\n");
}

/** Exercise the counts with the actual maintainer group, on two accounts and both edges of a UTC window. */
async function verifyConversationHintCounts(admin: Pool, schema: string) {
  const client = await admin.connect();
  try {
    await client.query("BEGIN");
    const store = new PostgresResearchRecordStore(client, schema);
    const now = Date.now() + 60_000;
    const hint = { conversationDigest: digest("synthetic chat metadata") };
    await store.setPreference(ordinary, true);
    for (const [index, app, grouping] of [
      [0, "chatgpt", hint], [1, "chatgpt", hint], [2, "chatgpt", {}], [3, "claude", {}],
      [4, "gemini", { registration: digest("synthetic signed run") }], [5, "chatgpt", hint],
    ] as const) {
      assert.equal(await store.append({ ...call(dev, index, now), app, grouping }, true), true);
    }
    assert.equal(await store.append({ ...call(ordinary, 2, now), grouping: hint }, false), true);
    await client.query("SET LOCAL ROLE askrigor_error_log_reader");
    const from = new Date(now + 1).toISOString();
    const to = new Date(now + 5).toISOString();
    const lines: string[] = [];
    await printResearchRecord(store, { mode: "hints", accountKey: dev, from, to },
      async (line) => { lines.push(line); }, async () => []);
    assert.deepEqual(lines.map((line) => JSON.parse(line)), [
      { app: "chatgpt", total: 2, withConversationHint: 1 }, { app: "claude", total: 1, withConversationHint: 0 },
      { app: "gemini", total: 1, withConversationHint: 0 }, { app: "other", total: 0, withConversationHint: 0 },
      { app: "unknown", total: 0, withConversationHint: 0 },
    ]);
    assert.equal((await store.hintCounts(ordinary, from, to))[0]?.total, 1);
    for (const role of ["askrigor_reader", "askrigor_research_access", "askrigor_research_review"]) {
      const access = await client.query("SELECT has_function_privilege($1,$2,'EXECUTE') AS allowed",
        [role, schema + ".research_record_hint_counts(text,timestamptz,timestamptz)"]);
      assert.equal(access.rows[0].allowed, false);
    }
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}

/** The historical grouping callback is synchronous. A separate Node process uses its own PG connection while
 * the real migrator is stopped at row 17, so visibility and locks can be checked without sleeps or a test hook. */
function checkLiveImport(adminUrl: string, schema: string) {
  const run = `import pg from "pg"; import { text } from "node:stream/consumers";
    const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
    try { await client.connect(); await client.query(await text(process.stdin)); } finally { await client.end(); }`;
  execFileSync(process.execPath, ["--input-type=module", "--eval", run], {
    env: { ...process.env, DATABASE_URL: adminUrl }, timeout: 10_000,
    input: `BEGIN;
      SET LOCAL search_path TO ${schema}, public;
      SET LOCAL lock_timeout = '2s';
      DO $proof$ BEGIN
        IF (SELECT count(*) FROM research_record_steps) <> 16 OR
          NOT EXISTS (SELECT FROM research_record_import_progress p JOIN research_full_call_log l
            ON l.id=p.last_id AND l.received_at=p.last_received_at WHERE p.last_id=16 AND p.upper_id=34) OR
          EXISTS (SELECT FROM schema_migrations WHERE migration_id='0055_research_record')
        THEN RAISE EXCEPTION 'first page, resume cursor, or completion ledger incorrect during import'; END IF;
      END $proof$;
      LOCK TABLE research_use_accounts, research_full_call_log IN ROW EXCLUSIVE MODE NOWAIT;
      UPDATE research_use_accounts SET updated_at=clock_timestamp() WHERE account_key='${ordinary}';
      INSERT INTO research_full_call_log(account_key,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
        VALUES('${dev}',clock_timestamp(),1,'/mcp','chatgpt','search_pubmed','answered','{"arguments":{},"result":null}',200);
      COMMIT;`,
  });
}

async function verifyInterruptedImport(admin: Pool, adminUrl: string, schema: string, fragment: string) {
  // All 34 eligible rows have the same timestamp, including both sides of each 16-row batch boundary.
  await admin.query(`INSERT INTO ${schema}.research_full_call_log
    (account_key,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
    SELECT $1, statement_timestamp(), 1, '/mcp','chatgpt','search_pubmed','answered',
      CASE WHEN n=34 THEN $2 ELSE json_build_object('arguments',json_build_object('step',n),
        'result',json_build_object('content',json_build_array(json_build_object('type','text','text','[same as structuredContent]')),
          'structuredContent',json_build_object('step',n)))::text END, 200
    FROM generate_series(1,34) AS seq(n) ORDER BY n`, [dev, fragment]);
  const interrupted = new Error("test interrupt between committed import batches");
  let stop = true;
  const migrator = new PostgresEvidenceRepository({ connectionString: adminUrl, schema,
    devAccountReferences: new Set([dev.slice(0, 12)]), groupHistoricalResearchCall(call) {
      const n = (call.arguments as { step: number }).step;
      if (stop && n === 17) {
        checkLiveImport(adminUrl, schema);
        throw interrupted;
      }
      return { conversationDigest: digest(n <= 2 ? "erase before retry" : "keep across retry") };
    } });
  const store = new PostgresResearchRecordStore(admin, schema);
  try {
    await assert.rejects(migrator.migrate(), error => error === interrupted);
    const groups = (await store.list(dev)).groups;
    const erase = groups.find(group => group.stepCount === 2);
    assert.ok(erase && groups.some(group => group.stepCount === 14));
    assert.equal(await store.deleteConfirmed(dev, erase.id, [{ id: erase.id, stepCount: 2 }]), true);
    const alteredList = new PostgresEvidenceRepository({ connectionString: adminUrl, schema,
      devAccountReferences: new Set([dev.slice(0, 12), ordinary.slice(0, 12)]) });
    try {
      await assert.rejects(alteredList.migrate(), /RESEARCH_RECORD_BACKFILL_DEV_ACCOUNT_KEYS_CHANGED/u);
    } finally { await alteredList.close(); }
    stop = false;
    await migrator.migrate();
    const restored = await store.steps(dev, "all");
    assert.equal(restored.length, 32, "neither the two explicitly deleted steps nor the later W33 insert is imported");
    const expected = Array.from({ length: 31 }, (_, i) => i + 3);
    assert.deepEqual(restored.slice(0, -1).map(step => (step.arguments as { step: number }).step), expected);
    for (const [index, row] of restored.slice(0, -1).entries()) {
      const structuredContent = { step: expected[index] };
      assert.deepEqual(row.result, { content: [{ type: "text", text: JSON.stringify(structuredContent) }], structuredContent });
    }
    assert.ok(restored.at(-1)?.cut);
    assert.deepEqual(restored.at(-1)?.result, { omitted: "incomplete_full_call_payload" });
    assert.equal((await admin.query(`SELECT FROM ${schema}.research_record_import_progress`)).rowCount, 0);
    assert.equal((await admin.query(`SELECT FROM ${schema}.schema_migrations WHERE migration_id='0055_research_record'`)).rowCount, 1);
    await store.deleteAll(dev);
    await migrator.migrate();
    assert.deepEqual(await store.steps(dev, "all"), []);
  } finally { await migrator.close(); }
}

/** Upgrade an actual pre-0055 schema, including W33's cut and text-only-app markers. */
async function verifyBackfill({ adminUrl, checks }: Context, scenario: "empty" | "interrupted" | "populated" = "populated"): Promise<void> {
  const admin = new Pool({ connectionString: adminUrl, max: 1 });
  const schema = "w34_record_upgrade";
  const migrator = new PostgresEvidenceRepository({ connectionString: adminUrl, schema, devAccountReferences: new Set([dev.slice(0, 12)]) });
  const migrations = new URL("../packages/evidence-repository/migrations/", import.meta.url);
  const structuredContent = { matches: 4 };
  const oldPayload = JSON.stringify({ arguments: { query: "public synthetic fixture" },
    result: { content: [{ type: "text", text: "[same as structuredContent]" }], structuredContent } });
  const fragment = '{"arguments":{"query":"synthetic"},"result":"' + "x".repeat(240_000) + FULL_CALL_LOG_TRUNCATED;
  await admin.query(`CREATE SCHEMA ${schema}`);
  try {
    const client = await admin.connect();
    try {
      await client.query("BEGIN");
      const names = (await readdir(migrations)).filter((name) =>
        /^\d{4}_.*\.sql$/u.test(name) && !name.endsWith("_down.sql") && name < "0055_").sort();
      assert.equal(names.at(-1), "0054_research_full_call_log.sql");
      for (const filename of names) {
        const sql = await readFile(new URL(filename, migrations), "utf8");
        await client.query(sql.replaceAll("__SCHEMA__", schema));
        await client.query(`INSERT INTO ${schema}.schema_migrations(migration_id, migration_sha256) VALUES ($1,$2)`,
          [filename.slice(0, -4), digest(sql)]);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally { client.release(); }

    await seedAccounts(admin, schema);
    if (scenario === "interrupted") {
      await verifyInterruptedImport(admin, adminUrl, schema, fragment);
      checks.push("w33_import_commits_each_batch_allows_live_account_and_log_writes_and_resumes_without_recreating_erased_steps");
      return;
    }
    if (scenario === "empty") {
      assert.equal((await admin.query(`SELECT count(*)::integer AS n FROM ${schema}.research_full_call_log`)).rows[0].n, 0);
      await migrator.migrate();
      const flags = await admin.query(`SELECT account_key, research_record_dev_account FROM ${schema}.research_use_accounts`);
      assert.deepEqual(new Map(flags.rows.map(row => [row.account_key, row.research_record_dev_account])),
        new Map([[dev, true], [ordinary, false]]), "migration protects developers before any call writes the flag");
      const store = new PostgresResearchRecordStore(admin, schema);
      assert.equal(await store.append(call(dev, 1, Date.now() + 1000), true), true);
      const history = await store.steps(dev, "all");
      await admin.query(`UPDATE ${schema}.research_use_accounts SET status = 'REVOKED', mode = NULL,
        activated_at = NULL, revoked_at = now() WHERE account_key = $1`, [dev]);
      assert.deepEqual(await store.steps(dev, "all"), history, "direct revocation preserves the migrated developer's record");
      checks.push("empty_diagnostic_log_upgrade_marks_allowlisted_accounts_before_first_call_and_keeps_developer_record");
      return;
    }
    await admin.query(`INSERT INTO ${schema}.research_full_call_log
      (account_key,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
      SELECT key, clock_timestamp(), 2, '/mcp', 'chatgpt', 'search_pubmed','answered',payload,200 FROM
        (VALUES ($1::text,$3::text), ($1,$4), ($2,$3)) AS fixture(key,payload)`, [dev, ordinary, oldPayload, fragment]);
    await migrator.migrate();
    await verifyConversationHintCounts(admin, schema);
    checks.push("reader_counts_supported_conversation_hints_by_app_for_one_account_and_window_without_payloads");
    const reader = await admin.connect();
    try {
      await reader.query("BEGIN READ ONLY");
      await reader.query("SET LOCAL ROLE askrigor_error_log_reader");
      const found = await reader.query(`SELECT ${schema}.resolve_research_record_account($1) AS key`, [dev.slice(0, 12)]);
      assert.deepEqual(found.rows, [{ key: dev }]);
      for (const role of ["askrigor_reader", "askrigor_research_access"]) {
        const access = await reader.query("SELECT has_function_privilege($1,$2,'EXECUTE') AS allowed",
          [role, schema + ".resolve_research_record_account(text)"]);
        assert.equal(access.rows[0].allowed, false);
      }
      const store = new PostgresResearchRecordStore(reader, schema);
      const day = new Date();
      const printed: string[] = [];
      await printResearchRecord(store, { mode: "list", accountKey: dev }, async (line) => { printed.push(line); });
      assert.ok(printed.length > 0, "maintainer can see the imported record");
      printed.length = 0;
      await printResearchRecord(store, { mode: "steps", accountKey: dev, groupId: "all",
        from: new Date(day.getTime() - 60_000).toISOString(), to: new Date(day.getTime() + 60_000).toISOString() },
      async (line) => { printed.push(line); });
      assert.equal(printed.length, 2);
      const imported = printed.map((line) => JSON.parse(line));
      assert.ok(imported.some((step) => step.result?.content?.[0]?.text === JSON.stringify(structuredContent)));
      assert.ok(imported.some((step) => step.cut === true && step.result?.omitted === "incomplete_full_call_payload"));
      assert.deepEqual(await store.steps(ordinary, "all"), []);
      const rights = await reader.query(`SELECT has_table_privilege(current_user, $1, 'INSERT,UPDATE,DELETE') AS mutate`,
        [schema + ".research_record_steps"]);
      assert.equal(rights.rows[0].mutate, false);
      await reader.query("ROLLBACK");
    } finally { reader.release(true); }

    // A legacy backfill records its source row's primary key as log:<id>. Prove this erases the
    // actual imported rows while an identical diagnostic from the same account/time remains untouched.
    const deletion = await admin.connect();
    try {
      await deletion.query("BEGIN");
      await deletion.query("SAVEPOINT original_diagnostics");
      const cloned = await deletion.query(`INSERT INTO ${schema}.research_full_call_log
        (account_key,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
        SELECT account_key,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap
        FROM ${schema}.research_full_call_log WHERE account_key=$1 ORDER BY id LIMIT 1 RETURNING id`, [dev]);
      await new PostgresResearchRecordStore(deletion, schema).deleteAll(dev);
      assert.deepEqual((await deletion.query(`SELECT id FROM ${schema}.research_full_call_log WHERE account_key=$1`, [dev])).rows, cloned.rows);
      assert.equal((await deletion.query(`SELECT id FROM ${schema}.research_full_call_log WHERE account_key=$1`, [ordinary])).rowCount, 1);
      // A crash can empty the UNLOGGED table and reset its identity. A fresh diagnostic can repeat
      // even the same account, ID, payload and timestamp; only the stamped import belongs to this step.
      await deletion.query("ROLLBACK TO SAVEPOINT original_diagnostics");
      const original = (await deletion.query(`SELECT id,received_at::text AS at,payload FROM ${schema}.research_full_call_log
        WHERE account_key=$1 ORDER BY id LIMIT 1`, [dev])).rows[0];
      await deletion.query(`TRUNCATE ${schema}.research_full_call_log RESTART IDENTITY`);
      const reused = await deletion.query(`INSERT INTO ${schema}.research_full_call_log
        (account_key,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
        VALUES ($1,$2,2,'/mcp','chatgpt','search_pubmed','answered',$3,200) RETURNING id`, [dev, original.at, original.payload]);
      assert.equal(reused.rows[0].id, original.id);
      assert.equal((await deletion.query(`SELECT FROM ${schema}.research_record_steps
        WHERE account_key=$1 AND call_id=$2`, [dev, "log:" + original.id])).rowCount, 1);
      await new PostgresResearchRecordStore(deletion, schema).deleteAll(dev);
      assert.deepEqual((await deletion.query(`SELECT id FROM ${schema}.research_full_call_log WHERE account_key=$1`, [dev])).rows,
        reused.rows, "the later row reusing the UNLOGGED identity must survive");
    } finally {
      await deletion.query("ROLLBACK");
      deletion.release();
    }
    checks.push("actual_backfill_log_primary_keys_erase_only_imported_rows_without_matching_by_content_or_time");

    const store = new PostgresResearchRecordStore(admin, schema);
    await admin.query(`UPDATE ${schema}.research_use_accounts SET status = 'REVOKED', mode = NULL,
      activated_at = NULL, revoked_at = now() WHERE account_key = $1`, [dev]);
    assert.equal((await store.steps(dev, "all")).length, 2, "migration protected the imported developer record before its first new call");
    await store.deleteAll(dev);
    await migrator.migrate();
    assert.deepEqual(await store.steps(dev, "all"), [], "re-running migrate must not resurrect deleted history");
    checks.push("w33_upgrade_keeps_only_consenting_history_restores_text_marks_cuts_and_never_restores_erased_rows");
  } finally {
    await migrator.close();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
}

async function verifySignedTargetBindings({ admin, schema, checks }: Context, store: PostgresResearchRecordStore) {
  const key = digest("w34 signed account target acceptance");
  await admin.query(`INSERT INTO ${schema}.research_use_accounts
    (account_key,status,mode,activated_at,created_at,updated_at,keep_research_record)
    VALUES ($1,'ACTIVE','PAID_PRIVATE',now(),now(),now(),true)`, [key]);
  try {
    const time = Date.now() + 1000;
    const alpha = digest("signed target alpha").slice(0, 12);
    const beta = digest("signed target beta").slice(0, 12);
    const regA = digest("plain A"), regB = digest("plain B"), regC = digest("plain C"), paper = digest("paper receipt");
    const thread = digest("chat B");
    const write = async (n: number, grouping: Entry["grouping"], tool = "search_pubmed") =>
      assert.equal(await store.append({ ...call(key, n, time), tool, grouping }, false), true);
    const pages = async (group: string) => (await store.steps(key, group)).map((step) => (step.arguments as { page: number }).page);
    const registration = (id: string, targetDigest: string) => ({ registration: id, receipts: [id], targetDigest });
    const home = (n: number) => digest("call:" + call(key, n, time).callId);
    await write(1, { targetDigest: alpha }); // No registration then. A later one must never claim this step.
    await write(2, registration(regA, alpha), "manage_research_access");
    await write(3, { targetDigest: alpha, receipts: [paper] });
    assert.deepEqual(await pages(home(2)), [2, 3], "an interrupted run with no conversation hint keeps its signed-target step");
    await write(4, { ...registration(regB, beta), conversationDigest: thread }, "manage_research_access");
    await write(5, { targetDigest: alpha, conversationDigest: thread });
    assert.deepEqual(await pages(home(4)), [4, 5], "a different known conversation wins over a hintless registration");
    await write(6, registration(regC, alpha), "manage_research_access");
    await write(7, { targetDigest: alpha });
    await write(8, {});
    assert.deepEqual(await pages(home(2)), [2, 3], "a second registration leaves an earlier exact write with its original research");
    assert.deepEqual(await pages("ungrouped"), [1, 7, 8], "same-target ambiguity and absent proof never merge two chats");
    await write(9, { registration: regC }, "manage_research_access");
    assert.deepEqual(await pages(home(6)), [6, 9], "an explicit registration still identifies the correct same-target research");

    const timeline = await store.ungroupedTimelineIds(key);
    const idToPage = new Map((await store.steps(key, "all")).map((step) => [step.id, (step.arguments as { page: number }).page]));
    assert.deepEqual(timeline.map((item) => [idToPage.get(item.id), item.registrationDivider]),
      [[1,false], [2,true], [4,true], [6,true], [7,false], [8,false]]);
    assert.deepEqual(await store.ungroupedTimelineIds(key, { offset: 2, limit: 2 }), timeline.slice(2, 4));
    assert.deepEqual((await store.ungroupedTimelineIds(key, { allSteps: true })).map((item) => item.id),
      await store.exportIds(key, "all"), "all-mode dividers share one snapshot with every physical step");

    await write(10, { registration: regB, verifiedReceipts: [regB, paper], finalized: true }, "finalize_research");
    assert.ok((await pages(home(4))).includes(3), "another final check verified the same source");
    assert.ok((await pages(home(2))).includes(3), "the source remains with its own exact registration too");
    await store.deleteGroup(key, home(2));
    assert.ok((await pages(home(4))).includes(3), "deleting the source research preserves the other research's verified copy");
    assert.equal((await store.list(key)).groups.some((row) => row.id === home(2)), false);
    await write(11, { targetDigest: alpha });
    assert.ok((await pages("ungrouped")).includes(11), "deleting one registration cannot resolve an earlier target collision");
    checks.push("signed_target_write_time_binding_same_target_ambiguity_registration_dividers_and_shared_source_deletion");
  } finally {
    await admin.query(`DELETE FROM ${schema}.research_use_accounts WHERE account_key = $1`, [key]);
  }
}

async function verifyDiagnosticCopyDeletion({ admin, schema, checks, accessStore }: Context, store: PostgresResearchRecordStore) {
  const key = digest("private record diagnostic copy deletion fixture");
  const log = accessStore.fullCallLogStore();
  await admin.query(`INSERT INTO ${schema}.research_use_accounts
    (account_key,status,mode,activated_at,created_at,updated_at,keep_research_record,keep_full_call_log)
    VALUES ($1,'ACTIVE','PAID_PRIVATE',now(),now(),now(),true,true)`, [key]);
  try {
    const receivedAt = new Date().toISOString();
    const a = digest("copy deletion chat A"), b = digest("copy deletion chat B"), paper = digest("shared source receipt");
    const entry = (number: number, grouping: Entry["grouping"], tool = "search_pubmed"): Entry => ({
      ...call(key, number, 0), receivedAt, tool, arguments: { query: "identical synthetic search" }, grouping,
    });
    const aOnly = entry(1, { conversationDigest: a });
    const bOnly = entry(2, { conversationDigest: b });
    const shared = entry(3, { conversationDigest: b, receipts: [paper] });
    const final = entry(4, { conversationDigest: a, verifiedReceipts: [paper], finalized: true }, "finalize_research");
    const logEntry = (step: Entry) => ({ account_key: key, received_at: step.receivedAt, duration_ms: 2,
      route: "/mcp" as const, app: "chatgpt" as const, tool: step.tool, outcome: "answered" as const,
      payload: JSON.stringify({ arguments: step.arguments, result: step.result }) });
    const linkedCopy = (step: Entry) => log.record({ ...logEntry(step), call_id: step.callId }, false);
    const copies = async () => (await admin.query(`SELECT call_id FROM ${schema}.research_full_call_log
      WHERE account_key=$1 ORDER BY call_id NULLS FIRST`, [key])).rows.map((row) => row.call_id);
    for (const step of [aOnly, bOnly, shared, final]) assert.equal(await store.append(step, false), true);
    for (const step of [aOnly, bOnly, shared]) assert.equal(await linkedCopy(step), true);
    assert.equal(await log.record(logEntry(aOnly), false), true, "a diagnostic-only row without a call ID remains eligible");
    const groupA = digest("conversation:" + a), groupB = digest("conversation:" + b);
    assert.equal((await store.steps(key, groupA)).length, 3);
    assert.equal((await store.steps(key, groupB)).length, 2);
    assert.equal(await store.deleteConfirmed(key, groupA, [{ id: groupA, stepCount: 2 }]), false);
    assert.deepEqual(await copies(), [null, aOnly.callId, bOnly.callId, shared.callId], "a refused deletion removes no copy");

    // A real rollback restores the step, its diagnostic copy and the right to append the outstanding diagnostic.
    const tx = await admin.connect();
    try {
      await tx.query("BEGIN");
      await new PostgresResearchRecordStore(tx, schema).deleteGroup(key, groupA);
      const remaining = await tx.query(`SELECT call_id FROM ${schema}.research_full_call_log
        WHERE account_key=$1 ORDER BY call_id NULLS FIRST`, [key]);
      assert.deepEqual(remaining.rows.map((row) => row.call_id), [null, bOnly.callId, shared.callId]);
    } finally {
      await tx.query("ROLLBACK");
      tx.release();
    }
    assert.deepEqual(await copies(), [null, aOnly.callId, bOnly.callId, shared.callId]);
    assert.equal(await store.deleteConfirmed(key, groupA, [{ id: groupA, stepCount: 3 }]), true);
    assert.deepEqual(await copies(), [null, bOnly.callId, shared.callId], "identical same-time call and shared source kept");
    assert.equal(await linkedCopy(final), false, "a delayed asynchronous diagnostic cannot recreate the erased research");
    assert.deepEqual(await copies(), [null, bOnly.callId, shared.callId]);
    await store.deleteGroup(key, groupB);
    assert.deepEqual(await copies(), [null], "the shared diagnostic is gone with the final membership");

    const markers = schema + ".research_full_call_log_erasures";
    const fields = await admin.query("SELECT attname FROM pg_attribute WHERE attrelid=$1::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum", [markers]);
    assert.deepEqual(fields.rows.map((row) => row.attname).sort(), ["account_key", "call_id", "expires_at"]);
    const rights = await admin.query("SELECT relpersistence,has_table_privilege('askrigor_research_access',oid,'SELECT') AS runtime_read FROM pg_class WHERE oid=$1::regclass", [markers]);
    assert.deepEqual(rights.rows, [{ relpersistence: "p", runtime_read: false }], "a database crash cannot discard the erasure marker");
    const expiry = await admin.query(`SELECT expires_at=$3::timestamptz + interval '720 hours' AS bounded
      FROM ${markers} WHERE account_key=$1 AND call_id=$2`, [key, final.callId, receivedAt]);
    assert.deepEqual(expiry.rows, [{ bounded: true }], "the original call time bounds its erasure marker");
    await admin.query(`UPDATE ${markers} SET expires_at=clock_timestamp()-interval '1 minute' WHERE account_key=$1 AND call_id=$2`, [key, final.callId]);
    await log.sweep();
    assert.equal((await admin.query(`SELECT FROM ${markers} WHERE account_key=$1 AND call_id=$2`, [key, final.callId])).rowCount, 0);
    const stale = { ...final, receivedAt: new Date(Date.now() - 721 * 3_600_000).toISOString() };
    assert.equal(await linkedCopy(stale), false, "a call beyond retention stays ineligible without its marker");
    assert.deepEqual(await copies(), [null]);
    checks.push("same_millisecond_identical_calls_shared_sources_and_late_diagnostic_writes_erase_by_exact_call_id_only");
  } finally {
    await admin.query(`DELETE FROM ${schema}.research_full_call_log WHERE account_key=$1`, [key]);
    await admin.query(`DELETE FROM ${schema}.research_use_accounts WHERE account_key=$1`, [key]);
  }
}

async function verifyDisconnectedWrites(store: PostgresResearchRecordStore, checks: string[]) {
  const time = Date.now() + 1000;
  const entry = call(dev, 901, time);
  const grouping = { conversationDigest: digest("interrupted HTTP request") };
  const args = { query: "synthetic search", later_inputs: { research_note: "Read the next source." } };
  const partial: Entry = { ...entry, arguments: args, outcome: "interrupted", result: null,
    grouping: { ...grouping, replyState: "disconnected" } };
  const late: Entry = { ...entry, arguments: args, grouping: { ...grouping, replyState: "completed_after_disconnect" } };
  assert.equal(await store.append(partial, true), true);
  const group = (await store.list(dev)).groups.find((item) => item.id === digest("conversation:" + grouping.conversationDigest));
  assert.ok(group, "the interrupted call remains in its conversation");
  const [before] = await store.steps(dev, group.id);
  assert.deepEqual(before?.arguments, args);
  assert.equal(before?.result, null);
  assert.equal(before?.replyDelivery, "disconnected");
  await store.noteFailure(dev, true, entry.receivedAt, entry.callId, false);
  assert.deepEqual((await store.list(dev)).notices, [], "saving the interrupted step reconciles its own write timeout");
  await store.noteFailure(dev, true, entry.receivedAt, entry.callId, false, true);
  assert.equal((await store.list(dev)).notices[0]?.count, 1, "a missing late result counts once for the saved step");
  assert.equal(await store.append(late, true), true);
  assert.deepEqual((await store.list(dev)).notices, [], "a late success resolves the missing-result count");
  assert.equal(await store.append(partial, true), true);
  const steps = await store.steps(dev, group.id);
  assert.equal(steps.length, 1, "a late completion and duplicate close describe one step");
  assert.equal(steps[0]?.id, before?.id);
  assert.equal(steps[0]?.replyDelivery, "disconnected");
  assert.equal(steps[0]?.outcome, "answered");
  assert.deepEqual(steps[0]?.result, late.result);
  await store.deleteGroup(dev, group.id);
  assert.equal(await store.append(late, true), false, "a late result cannot resurrect the deleted research");
  assert.deepEqual(await store.steps(dev, group.id), []);
  checks.push("disconnected_call_preserves_note_adds_late_result_once_and_respects_deletion");
}

/** An actual in-flight call spans the preference write. All comparisons use the database clock. */
async function verifyPreferenceBoundaries({ admin, schema, checks }: Context, store: PostgresResearchRecordStore) {
  const developerKey = digest("preference boundary developer");
  const ordinaryKey = digest("preference boundary ordinary");
  const started = async () => (await admin.query(
    `SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at`)).rows[0].at as string;
  const boundary = async (key: string) => (await admin.query(
    `SELECT research_record_changed_at::text AS at FROM ${schema}.research_use_accounts WHERE account_key = $1`, [key])).rows[0].at;
  await admin.query(`INSERT INTO ${schema}.research_use_accounts
    (account_key,status,mode,activated_at,created_at,updated_at)
    SELECT key,'ACTIVE','PAID_PRIVATE',now(),now(),now() FROM unnest($1::text[]) AS key`, [[developerKey, ordinaryKey]]);
  try {
    const capture = new ResearchRecordCapture(store, { env: { ASKRIGOR_DEV_ACCOUNT_KEYS: developerKey } });
    const finish = (key: string, at: string) => capture.finished({ ...call(key, 1, 0), receivedAt: at }, undefined, []);
    const oldDevSave = await boundary(developerKey);
    const firstDevStep = await started();
    assert.equal(await store.setPreference(developerKey, true, true), true);
    assert.equal(await boundary(developerKey), oldDevSave, "saving On for the first time leaves a developer's effective On boundary alone");
    assert.match(String(await finish(developerKey, firstDevStep)), /step was kept/u);
    assert.equal((await store.steps(developerKey, "all")).length, 1);

    const oldOrdinarySave = await boundary(ordinaryKey);
    assert.equal(await store.setPreference(ordinaryKey, false, false), true);
    assert.equal(await boundary(ordinaryKey), oldOrdinarySave, "saving Off for the first time leaves an ordinary account's default alone");
    const beforeFirstOptIn = await started();
    assert.equal(await store.setPreference(ordinaryKey, true, false), true);
    const optedIn = await boundary(ordinaryKey);
    assert.notEqual(optedIn, oldOrdinarySave);
    assert.match(String(await finish(ordinaryKey, beforeFirstOptIn)), /not kept/u);
    const oneMiss = [{ kind: "failed", day: beforeFirstOptIn.slice(0, 10), count: 1 }];
    assert.deepEqual((await store.list(ordinaryKey)).notices, oneMiss, "an actual locked decline while On appears once on its UTC day");
    assert.deepEqual(await store.steps(ordinaryKey, "all"), [], "the declined call leaves no arguments or result");
    const ordinaryInFlight = await started();
    assert.equal(await store.setPreference(ordinaryKey, true, false), true);
    assert.equal(await boundary(ordinaryKey), optedIn);
    assert.match(String(await finish(ordinaryKey, ordinaryInFlight)), /step was kept/u);

    const earlier = await started();
    assert.equal(await store.setPreference(ordinaryKey, false, false), true);
    assert.notEqual(await boundary(ordinaryKey), optedIn);
    await store.noteFailure(ordinaryKey, false, earlier, "paused-miss", true);
    assert.deepEqual((await store.list(ordinaryKey)).notices, oneMiss);
    assert.equal(await store.setPreference(ordinaryKey, true, false), true);
    assert.match(String(await finish(ordinaryKey, earlier)), /not kept/u);
    assert.deepEqual((await store.list(ordinaryKey)).notices, oneMiss, "a pre-pause write cannot create a new failure after re-enabling");
    assert.equal((await store.steps(ordinaryKey, "all")).length, 1, "re-enabling never saves a call across the consent boundary");

    const beforeErase = await started();
    await store.deleteAll(ordinaryKey);
    assert.match(String(await finish(ordinaryKey, beforeErase)), /not kept/u);
    await store.noteFailure(ordinaryKey, false, beforeErase, "pre-erasure-miss", true);
    await store.noteFailure(ordinaryKey, false, beforeErase, "pre-erasure-outage");
    assert.deepEqual(await store.list(ordinaryKey), { groups: [], notices: [] }, "neither a declined call nor an outage retry revives erased data");
    const beforeRevoke = await started();
    await admin.query(`UPDATE ${schema}.research_use_accounts SET status='REVOKED', mode=NULL,
      activated_at=NULL, revoked_at=now() WHERE account_key=$1`, [ordinaryKey]);
    await store.noteFailure(ordinaryKey, false, beforeRevoke, "revoked-miss", true);
    assert.deepEqual(await store.list(ordinaryKey), { groups: [], notices: [] });
    checks.push("unchanged_effective_preference_keeps_inflight_steps_active_declines_count_once_and_pre_pause_revoke_or_erase_stays_private");
  } finally {
    await admin.query(`DELETE FROM ${schema}.research_use_accounts WHERE account_key=ANY($1::text[])`, [[developerKey, ordinaryKey]]);
  }
}

/** W137: old raw rows, shared result, cut record/log and an erasure holding the account lock.
 * The cleanup runs with the actual migrator database; no provider calls or production data. */
async function verifyInputCleanup({ adminUrl, checks }: Context): Promise<void> {
  const schema = "w137_fingerprint_cleanup";
  const pool = new Pool({ connectionString: adminUrl, max: 4 });
  const repository = new PostgresEvidenceRepository({ connectionString: adminUrl, schema });
  const key = "a".repeat(64), erased = "b".repeat(64), secret = Buffer.alloc(32, 42);
  const fingerprint = researchInputFingerprint(secret, key);
  const id = "FakeVid1234", cursor = "synthetic-secret-cursor";
  const receipt = "rr1~youtube_search~video=" + id + "~123~" + "a".repeat(22);
  const keep = "invented search words";
  try {
    await repository.migrate();
    await pool.query(`INSERT INTO ${schema}.research_use_accounts
      (account_key,status,mode,activated_at,created_at,updated_at,keep_research_record)
      VALUES ($1,'ACTIVE','PAID_PRIVATE',now(),now(),now(),true),($2,'ACTIVE','PAID_PRIVATE',now(),now(),now(),true)`, [key, erased]);
    const rawResult = JSON.stringify({ structuredContent: { research_receipt: receipt }, content: [
      { type: "text", text: JSON.stringify({ research_receipt: receipt }) },
    ] });
    const rawArgs = JSON.stringify({ receipts: [receipt], named_target: { video_id: id }, answer_draft: keep });
    const cut = '{"arguments":{"query":' + JSON.stringify(keep) + ',"cursor":"' + cursor + FULL_CALL_LOG_TRUNCATED;
    const append = (account: string, callId: string, tool: string, args: string, result: string, partial = false) =>
      pool.query(`SELECT ${schema}.append_research_record($1,false,$2,clock_timestamp(),'/mcp','chatgpt',$3,'answered',$4,$5,'{}'::jsonb,$6)`,
        [account, callId, tool, args, result, partial]);
    await append(erased, "erase-race", "finalize_research", rawArgs, rawResult);
    await append(key, "shared-1", "finalize_research", rawArgs, rawResult);
    await append(key, "shared-2", "finalize_research", rawArgs, rawResult);
    await append(key, "old-cut", "search_youtube", "null", JSON.stringify(cut), true);
    const log = (tool: string, payload: string) => pool.query(`INSERT INTO ${schema}.research_full_call_log
      (account_key,received_at,duration_ms,route,app,tool,outcome,payload,daily_cap)
      VALUES ($1,clock_timestamp(),1,'/mcp','chatgpt',$2,'answered',$3,200)`, [key, tool, payload]);
    await log("finalize_research", JSON.stringify({ arguments: JSON.parse(rawArgs), result: JSON.parse(rawResult) }));
    await log("search_youtube", cut);
    const before = await pool.query(`SELECT id,call_id,received_at,receipts,verified_receipts,cut FROM ${schema}.research_record_steps WHERE account_key=$1 ORDER BY id`, [key]);
    const blocker = await pool.connect();
    try {
      await blocker.query("BEGIN");
      await blocker.query(`SELECT FROM ${schema}.research_use_accounts WHERE account_key=$1 FOR UPDATE`, [erased]);
      const cleanup = cleanStoredResearchInputs(pool, schema, secret);
      // Wait for the real cleanup transaction to contend on the account; erasure commits first.
      let waiting = false;
      for (let i = 0; i < 100; i++) {
        await blocker.query("SELECT pg_stat_clear_snapshot()");
        const { rows: [row] } = await blocker.query(`SELECT EXISTS (SELECT FROM pg_stat_activity WHERE wait_event_type='Lock'
          AND query LIKE '%w137_fingerprint_cleanup.research_use_accounts%FOR UPDATE%' AND pid<>pg_backend_pid()) AS waiting`);
        if (row?.waiting) { waiting = true; break; }
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      await blocker.query(`SELECT ${schema}.delete_research_record($1,'all')`, [erased]);
      await blocker.query("COMMIT");
      const counts = await cleanup;
      assert.equal(waiting, true, "W137 cleanup waited for the account erasure lock");
      assert.equal(counts.disappeared, 1, "W137 skipped the erased row");
      assert.equal(counts.steps_changed, 3, "W137 changed three steps");
      assert.equal(counts.logs_changed, 2, "W137 changed two log rows");
      assert.equal(counts.results_removed, 2, "W137 removed two unreferenced results");
    } finally { await blocker.query("ROLLBACK").catch(() => undefined); blocker.release(); }
    const after = await pool.query(`SELECT id,call_id,received_at,receipts,verified_receipts,cut FROM ${schema}.research_record_steps WHERE account_key=$1 ORDER BY id`, [key]);
    assert.deepEqual(after.rows, before.rows);
    const { rows } = await pool.query(`SELECT s.arguments_text,r.result_text FROM ${schema}.research_record_steps s JOIN ${schema}.research_record_results r USING(account_key,result_hash) WHERE s.account_key=$1 ORDER BY s.id`, [key]);
    const { rows: logs } = await pool.query(`SELECT payload FROM ${schema}.research_full_call_log ORDER BY id`);
    const all = JSON.stringify([rows, logs]);
    for (const raw of [id, receipt, cursor]) assert.ok(!all.includes(raw));
    assert.ok(all.includes(keep));
    assert.ok(all.includes(fingerprint("video_id", id)));
    assert.equal(rows[0].result_text, rows[1].result_text);
    assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${schema}.research_record_results WHERE account_key=$1`, [key])).rows[0].n, 2);
    assert.equal((await pool.query(`SELECT count(*)::int AS n FROM ${schema}.research_record_steps WHERE account_key=$1`, [erased])).rows[0].n, 0);
    const again = await cleanStoredResearchInputs(pool, schema, secret);
    assert.equal(again.steps_changed + again.logs_changed + again.results_removed, 0);
    checks.push("w137_whole_cut_shared_result_concurrent_erase_and_idempotent_cleanup");
  } finally { await repository.close(); await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); await pool.end(); }
}

export async function verifyResearchRecord(context: Context): Promise<void> {
  await verifyInputCleanup(context);
  await verifyBackfill(context, "empty");
  await verifyBackfill(context, "interrupted");
  await verifyBackfill(context);
  const { admin, restricted, schema, checks } = context;
  const store = new PostgresResearchRecordStore(restricted, schema);
  await seedAccounts(admin, schema);
  try {
    const parentTable = schema + ".research_use_accounts";
    const { rows: [parentRights] } = await restricted.query(
      "SELECT has_table_privilege(current_user, $1, 'DELETE') AS erase, has_table_privilege(current_user, $1, 'TRUNCATE') AS clear",
      [parentTable]);
    assert.deepEqual(parentRights, { erase: false, clear: false }, "the runtime cannot cascade-delete account history");
    checks.push("research_access_login_cannot_delete_or_truncate_parent_accounts");
    await measureReplay(context, store);
    await verifySignedTargetBindings(context, store);
    await verifyDisconnectedWrites(store, checks);
    await verifyDiagnosticCopyDeletion(context, store);
    await verifyPreferenceBoundaries(context, store);
    await verifyReconstruction(admin, schema, store);
    checks.push("private_http_download_reconstructs_single_and_interleaved_interrupted_researches",
      "checked_source_stays_in_earlier_interrupted_download_after_later_research_is_erased");
    assert.equal(await store.append(call(ordinary, 1, Date.now()), false), false, "ordinary accounts default off");
    assert.equal(await store.setPreference(ordinary, true), true);
    const time = Date.now() + 1000;
    const threadA = digest("synthetic chat A");
    const threadB = digest("synthetic chat B");
    const paperReceipt = digest("synthetic shared paper");
    // Both chats run on one account at the same time. Only A's final explicitly verifies the paper from B.
    const concurrent = [
      { ...call(ordinary, 1, time), grouping: { conversationDigest: threadA } },
      { ...call(ordinary, 2, time), grouping: { conversationDigest: threadB } },
      { ...call(ordinary, 3, time), grouping: { conversationDigest: threadB, receipts: [paperReceipt] } },
      call(ordinary, 4, time),
      { ...call(ordinary, 5, time), tool: "finalize_research",
        grouping: { conversationDigest: threadA, verifiedReceipts: [paperReceipt], finalized: true } },
    ];
    assert.deepEqual(await Promise.all(concurrent.map((entry) => store.append(entry, false))), concurrent.map(() => true));
    const groups = (await store.list(ordinary)).groups;
    assert.equal(groups.length, 3);
    const finished = groups.find((group) => group.finalized)!;
    assert.equal(finished.stepCount, 3);
    const finishedSteps = await store.steps(ordinary, finished.id);
    assert.deepEqual(finishedSteps.map((step) => (step.arguments as { page: number }).page), [1, 3, 5]);
    const originalChat = groups.find(group => group.id !== "ungrouped" && !group.finalized);
    assert.ok(originalChat);
    assert.deepEqual((await store.steps(ordinary, originalChat.id)).map(step => (step.arguments as { page: number }).page),
      [2, 3], "the source keeps its interrupted chat as well as the later checked research");
    const exportIds = await store.exportIds(ordinary, finished.id);
    assert.deepEqual(exportIds, finishedSteps.map((step) => step.id));
    assert.deepEqual(await store.stepsById(ordinary, exportIds), finishedSteps);
    assert.deepEqual(await store.stepsById(dev, exportIds), [], "exports cannot cross account");
    assert.equal((await store.steps(dev, finished.id)).length, 0, "group cannot cross account");
    // A second final check verifies the same paper. Whole-account export reads the physical step once;
    // the late write deliberately ties the timestamp of step 2, testing the numeric ID tiebreaker.
    const secondFinal = { ...call(ordinary, 900, time), tool: "finalize_research", receivedAt: concurrent[1]!.receivedAt,
      grouping: { conversationDigest: threadB, verifiedReceipts: [paperReceipt], finalized: true } };
    assert.equal(await store.append(secondFinal, false), true);
    const otherFinal = (await store.list(ordinary)).groups.find((g) => g.finalized && g.id !== finished.id);
    assert.ok(otherFinal);
    assert.ok((await store.steps(ordinary, otherFinal.id)).some((step) => step.id === finishedSteps[1]!.id));
    const allIds = await store.exportIds(ordinary, "all");
    assert.equal(new Set(allIds).size, 6);
    assert.deepEqual((await store.stepsById(ordinary, allIds)).map((step) => (step.arguments as { page: number }).page),
      [1, 2, 900, 3, 4, 5], "whole record includes both groups and the ungrouped call once, by time and then ID");
    checks.push("whole_account_download_preserves_ungrouped_and_shared_steps_once_in_time_and_id_order");
    await store.deleteGroup(ordinary, finished.id);
    assert.deepEqual((await store.steps(ordinary, "all")).map((step) => (step.arguments as { page: number }).page),
      [2, 900, 3, 4], "deleting one research preserves the paper another final check verified");

    const runDigest = digest("synthetic validated Gemini run");
    for (const i of [300, 301]) assert.equal(await store.append({ ...call(ordinary, i, time),
      route: "/mcp/gemini", app: "gemini", grouping: { registration: runDigest } }, false), true);
    const run = (await store.list(ordinary)).groups.find((item) => item.app === "gemini");
    assert.ok(run?.stepCount === 2 && run.id !== "ungrouped", "signed Gemini run groups without a chat hint");

    // Pass the ordinary W33 quota and byte limit on this same UTC day, retaining the complete old-limit-plus payload.
    for (let i = 6; i <= 206; i++) assert.equal(await store.append(call(ordinary, i, time), false), true);
    const large = { ...call(ordinary, 207, time), route: "/mcp/lean", result: { text: "synthetic ☕".repeat(30_000) } };
    assert.equal(await store.append(large, false), true);
    const largeStep = (await store.steps(ordinary, "all", { from: large.receivedAt }))[0];
    assert.deepEqual(largeStep?.result, large.result);
    assert.equal(largeStep?.route, "/mcp/lean");
    const failed = call(ordinary, 208, time);
    await assert.rejects(store.append({ ...failed, outcome: "invalid-for-test" }, false), { code: "23514" });
    await store.noteFailure(ordinary, false, failed.receivedAt, failed.callId);
    await store.noteFailure(ordinary, false, failed.receivedAt, failed.callId);
    assert.deepEqual((await store.list(ordinary)).notices, [{ kind: "failed", day: failed.receivedAt.slice(0, 10), count: 1 }]);
    assert.equal(await store.append(failed, false), true);
    assert.deepEqual((await store.list(ordinary)).notices, [], "successful retry cleared its one failure");
    checks.push("concurrent_chats_receipts_ungrouped_scoped_delete_uncapped_payload_and_dated_write_failure");
    const tables = ["research_record_steps", "research_record_results", "research_record_failures"];
    const counts = (key: string) => Promise.all(tables.map(async (table) => Number((await admin.query(
      `SELECT count(*) AS count FROM ${schema}.${table} WHERE account_key = $1`, [key])).rows[0].count)));
    for (const table of tables) {
      const relation = `${schema}.${table}`;
      assert.equal((await admin.query("SELECT relpersistence FROM pg_class WHERE oid = $1::regclass", [relation])).rows[0].relpersistence, "p");
      const { rows: [grants] } = await admin.query(`SELECT has_table_privilege('askrigor_reader', $1, 'SELECT') AS atlas,
        has_table_privilege('askrigor_research_access', $1, 'SELECT') AS runtime`, [relation]);
      assert.deepEqual(grants, { atlas: false, runtime: false });
    }
    const revoke = async (key: string, developer?: boolean, confirmed = false) => {
      const account = await context.accessStore.getAccount(key);
      assert.ok(account);
      const now = new Date().toISOString();
      return context.accessStore.revokeAccount({ ...account, status: "REVOKED", mode: null, noticeVersion: null,
        agreement: null, activatedAt: null, revokedAt: now, updatedAt: now }, developer === undefined ? undefined : { developer, confirmRecordDeletion: confirmed });
    };
    const summary = async (key: string) => (await store.list(key)).groups.map(({ id, stepCount }) => ({ id, stepCount }));
    const oldView = await summary(ordinary);
    assert.equal(await store.append(call(ordinary, 209, time), false), true);
    assert.equal(await store.deleteConfirmed(ordinary, "all", oldView), false, "a new step requires a fresh confirmation");
    await store.noteFailure(ordinary, false, failed.receivedAt, "synthetic-unfinished-write");
    const beforePause = await counts(ordinary);
    assert.ok(beforePause.every((n) => n > 0));
    assert.equal(await store.setPreference(ordinary, false), true);
    assert.deepEqual(await counts(ordinary), beforePause, "off preserves all steps, results and dated notices");
    assert.equal(await store.append(call(ordinary, 210, time), false), false, "off stops new steps");
    await assert.rejects(revoke(ordinary, false), { code: "RESEARCH_RECORD_DELETE_CONFIRMATION_REQUIRED" });
    assert.equal((await context.accessStore.getAccount(ordinary))?.status, "ACTIVE");
    assert.deepEqual(await counts(ordinary), beforePause, "unconfirmed revoke is atomic even after recording was paused");
    const reactivate = (key: string) => admin.query(`UPDATE ${schema}.research_use_accounts SET status = 'ACTIVE',
      mode = 'PAID_PRIVATE', activated_at = now(), revoked_at = NULL WHERE account_key = $1`, [key]);
    const revokeInSql = (key: string) => admin.query(`UPDATE ${schema}.research_use_accounts SET status = 'REVOKED',
      mode = NULL, activated_at = NULL, revoked_at = now() WHERE account_key = $1`, [key]);
    await revoke(ordinary);
    assert.equal((await context.accessStore.getAccount(ordinary))?.status, "REVOKED");
    assert.deepEqual(await counts(ordinary), beforePause, "a revoke without options preserves every record table");
    await reactivate(ordinary);
    await revokeInSql(ordinary);
    assert.equal((await context.accessStore.getAccount(ordinary))?.status, "REVOKED");
    assert.deepEqual(await counts(ordinary), beforePause, "a direct SQL revoke has no confirmation to erase history");
    await reactivate(ordinary);
    await revoke(ordinary, false, true);
    assert.deepEqual(await counts(ordinary), [0, 0, 0], "confirmed ordinary revoke deletes the paused history and notices");
    checks.push("ordinary_revoke_without_options_and_direct_status_change_keep_all_record_tables_until_explicit_confirmation");

    await store.noteFailure(dev, true, failed.receivedAt, "synthetic-dev-unfinished-write");
    const devCounts = await counts(dev);
    assert.ok(devCounts.every((n) => n > 0));
    assert.equal(await store.setPreference(dev, false), true);
    // A direct status change has no current MCP request; the database remembers the allowlist decision.
    await revokeInSql(dev);
    assert.deepEqual(await counts(dev), devCounts, "developer status change keeps paused steps, results and notices");
    assert.equal(await store.append(call(dev, 211, time), true), false, "revoked developer cannot append");
    const devView = await summary(dev);
    assert.equal(await store.deleteConfirmed(dev, "all", devView), true);
    assert.deepEqual(await counts(dev), [0, 0, 0], "explicit counted deletion still works after developer revocation");

    await reactivate(ordinary);
    assert.equal(await store.setPreference(ordinary, true), true);
    await assert.rejects(revoke(ordinary, false), { code: "RESEARCH_RECORD_DELETE_CONFIRMATION_REQUIRED" },
      "an opted-in account gets advance notice even before its first step");
    await revoke(ordinary, false, true);
    assert.equal((await admin.query(`SELECT keep_research_record FROM ${schema}.research_use_accounts WHERE account_key = $1`,
      [ordinary])).rows[0].keep_research_record, null, "ordinary re-enrolment starts from the default");
    checks.push("pause_preserves_record_counted_deletion_and_guarded_revoke_for_developer_and_ordinary_accounts");
    checks.push("durable_private_research_record_default_consent_content_hash_compression_and_revocation");
  } finally {
    await admin.query(`DELETE FROM ${schema}.research_use_accounts WHERE account_key IN ($1,$2)`, [dev, ordinary]);
  }
}
