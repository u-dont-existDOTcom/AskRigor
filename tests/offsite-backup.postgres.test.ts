import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import pg from "pg";
import { describe, expect, it } from "vitest";

import { PostgresEvidenceRepository } from "@askrigor/evidence-repository";

import {
  READ_KEY, WRITE_KEY, credentialFile, makeCertificate, runScript, scriptEnvironment, startFakeS3, toolPath,
} from "./helpers/offsite-backup-fixtures.js";

// Owner decisions 501b and 508, end to end with real PostgreSQL, pg_dump, pg_restore, tar, age and curl: the migrated
// schema with synthetic rows in kept and excluded tables, including short-lived dossier privacy marks, goes out locked through
// the fake bucket, with invented secret files beside it, comes back with the read key, unlocks with the identity and
// restores into a second, empty database, where every kept table matches and the left-out tables are empty; the secret
// files unlock into a new private directory, byte for byte. Then, with the copy hidden and its manifest overwritten as a
// stolen server key could do, the run's own versions restore into a third and unlock the secrets again. A
// nine-exclusion legacy copy genuinely carrying held YouTube findings restores without those rows. Finally, with
// one left-out log dropped from the source, a new copy restores and names the missing log. Run with
// ASKRIGOR_OFFSITE_BACKUP_PG_URL, a superuser URL for a throwaway server on 127.0.0.1 where the database
// askrigor_living_evidence (the backup script's own name for it) does not exist yet. The four recovery databases get
// names unique to this run. The test drops only the databases it created, and the role askrigor_reader only if it
// created it. The hermetic version is tests/offsite-backup.test.ts.
//
// The hosted check's scripts/run-postgres-test-files.sh starts one empty server for each PostgreSQL test file and
// gives its address as ASKRIGOR_PERSON_PG_URL. This file takes that address only when its own variable is not set,
// and only when it names 127.0.0.1, so it can never run against any other server. With an address, a missing tool
// fails the test by name; it never turns into a skip. These are the programs the two scripts and this test start
// (docker is this test's own stand-in).
const TOOLS = ["age", "age-keygen", "pg_dump", "pg_restore", "tar", "curl", "openssl", "python3", "sha256sum", "flock"];
const sharedLocalUrl = (() => {
  const shared = process.env.ASKRIGOR_PERSON_PG_URL;
  if (shared === undefined) return undefined;
  try { return new URL(shared).hostname === "127.0.0.1" ? shared : undefined; } catch { return undefined; }
})();
const URL_TEXT = process.env.ASKRIGOR_OFFSITE_BACKUP_PG_URL ?? sharedLocalUrl;
const script = (name: string) => fileURLToPath(new URL(`../infra/living-evidence-production/${name}`, import.meta.url));
const SOURCE = "askrigor_living_evidence";
const RUN_SUFFIX = `_${process.pid}_${randomBytes(3).toString("hex")}`;
const TARGET = `offsite_restore_check${RUN_SUFFIX}`;
const RECOVERED = `offsite_restore_version${RUN_SUFFIX}`;
const LEGACY = `offsite_restore_legacy${RUN_SUFFIX}`;
const WITHOUT_LOG = `offsite_restore_absent${RUN_SUFFIX}`;
const ROLE = "askrigor_reader";
const LEFT_OUT = ["research_error_log", "research_full_call_log", "research_full_call_log_erasures", "gemini_oauth_store", "dossier_privacy_marks", "dossier_reader_pair", "dossier_reader_job",
  "atlas_research_request_spent", "atlas_research_request_submissions", "held_youtube_findings"];
// The server's secret files the copy sends (owner decision 508, 3c), with invented values, under a directory that stands
// in for the server's root.
const SECRET_CONTENT: Record<string, string> = {
  "/opt/askrigor/runtime.env": "ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL=plantedRealRunIdentityVb4\n",
  "/opt/askrigor/secrets/living-evidence-migrator-password": "plantedRealRunMigratorTn7\n",
  "/opt/askrigor/secrets/living-evidence-reader-password": "plantedRealRunReaderJw2\n",
  "/opt/askrigor/secrets/evidence-gap-intake-password": "plantedRealRunIntakeQs9\n",
  "/opt/askrigor/secrets/research-access-password": "plantedRealRunAccessMf3\n",
  "/opt/askrigor/secrets/research-review-password": "plantedRealRunReviewYk6\n",
  "/opt/askrigor/secrets/research-error-log-maintainer-password": "plantedRealRunMaintainerQm4\n",
};
const FIXTURE = `
INSERT INTO living_evidence.research_use_accounts (account_key,status,mode,activated_at,created_at,updated_at)
VALUES (repeat('d',64),'ACTIVE','PAID_PRIVATE',now(),now(),now());
UPDATE living_evidence.research_use_accounts SET keep_research_record=true, keep_full_call_log=true, keep_failed_searches=true,
  learn_menu_choices=true, research_privacy='personalized', detailed_lesson_reports=true, plain_answer_note=false,
  research_style='autonomous', check_back_minutes=50, adjustment_detail='all' WHERE account_key = repeat('d',64);
INSERT INTO living_evidence.research_use_accounts (account_key,status,mode,activated_at,created_at,updated_at,research_record_dev_account)
VALUES (repeat('f',64),'ACTIVE','PAID_PRIVATE',now(),now(),now(),true);
INSERT INTO living_evidence.account_preferences VALUES (repeat('d',64),gen_random_uuid(),
'{"terms":"more","length":"detailed","layout":"bullets","subjects":{}}');
INSERT INTO living_evidence.research_menu_choices VALUES (repeat('d',64),now(),'research',false,'[]','invented choice');
INSERT INTO living_evidence.research_terms_page_answers VALUES (repeat('9',64),'accept',now()+interval '5 minutes');
SELECT living_evidence.append_research_record(repeat('d',64),false,'offsite-search',clock_timestamp(),
  '/mcp','chatgpt','search_youtube','answered','{"query":"synthetic offsite kept-row sentinel"}',
  '{"structuredContent":{"count":3}}','{"targetDigest":"bbbbbbbbbbbb"}',false);
INSERT INTO living_evidence.research_full_call_log (account_key,received_at,duration_ms,route,app,tool,outcome,daily_cap,payload)
VALUES (repeat('d',64),now(),4,'/mcp','chatgpt','search_pubmed','answered',200,'synthetic full-call-log sentinel');
INSERT INTO living_evidence.research_error_log (received_at,duration_ms,tool,outcome,app,paper_identifiers,route,kind,source,shape)
VALUES (now(),12000,'search_pubmed','error','chatgpt','[]','/mcp','source_timeout','pubmed','{"sentinel":"synthetic error-log sentinel"}');
INSERT INTO living_evidence.research_full_call_log_erasures (account_key,call_id,expires_at)
VALUES (repeat('d',64),'00000000-0000-4000-8000-000000000501',now() + interval '30 days');
INSERT INTO living_evidence.gemini_oauth_store (model,key,payload,expires_at)
VALUES ('AccessToken',decode(repeat('ab',32),'hex'),convert_to('synthetic gemini sign-in sentinel ' || repeat('x',8),'UTF8'),
  now() + interval '1 hour');
INSERT INTO living_evidence.dossier_privacy_marks (thread_key,run_key,rule,path,expires_at)
VALUES (repeat('a',64),repeat('b',64),'direct_identifier','findings[0].claim',now() + interval '24 hours');
INSERT INTO living_evidence.dossier_reader_account(account_key,reader_hash,paired_at)
VALUES (repeat('d',64),repeat('c',64),now()), (repeat('e',64),NULL,NULL);
INSERT INTO living_evidence.dossier_reader_pair(code_hash,proof_hash,expires_at)
VALUES (repeat('1',64),repeat('2',64),now() + interval '10 minutes');
INSERT INTO living_evidence.dossier_reader_job(id,account_key,thread_key,request_key,created_at,expires_at,correct_until,candidate,digest)
VALUES ('00000000-0000-4000-8000-000000000502',repeat('d',64),repeat('a',64),repeat('b',64),
now(),now()+interval '7 days',now()+interval '24 hours','{"sentinel":"synthetic waiting dossier"}',repeat('9',64));
INSERT INTO living_evidence.atlas_research_request_spent(digest,expires_at)
VALUES (repeat('7',64),now() + interval '24 hours');
INSERT INTO living_evidence.atlas_research_request_submissions(actor_key)
VALUES (repeat('d',64));
INSERT INTO living_evidence.held_youtube_findings(card_sha256,finding_number,question,claim,certainty,
  applies_to,why_not_usual,what_would_change_it,tags,verified_bases,saved_at)
VALUES (repeat('a',64),1,'Invented question','synthetic held YouTube sentinel','low','Invented group',
  'Invented reason','Invented evidence','[]','["comment_audit"]',now());
`;
// Replaces only the host's Compose hop and the trusted machine's container hop. Everything behind them is real.
const DOCKER = `#!/usr/bin/env bash
set -eu
if [[ $1 == compose ]]; then
  for word in compose --project-name askrigor --file /opt/askrigor/compose.yaml --file /opt/askrigor/compose.living-evidence.yaml exec -T living-evidence-postgres; do
    [[ $1 == "$word" ]] || exit 97
    shift
  done
  exec "$@"
fi
# The restore asks Docker for the container's network mode and memory limit; this stands in for an isolated container.
if [[ $1 == inspect && $2 == --format && $4 == -- && $5 == askrigor-restore ]]; then echo "none 8589934592"; exit 0; fi
[[ $1 == exec && $2 == -i && $3 == askrigor-restore ]] || exit 97
shift 3
arguments=()
for argument in "$@"; do arguments+=("\${argument/#--username=postgres/--username=$RESTORE_USER}"); done
PGHOST=127.0.0.1 exec "\${arguments[@]}"
`;

describe.skipIf(URL_TEXT === undefined)("the off-server locked copy on real PostgreSQL and age", () => {
  it("restores kept data (rotating reader key hashes) and every left-out table empty, and unlocks the secrets, also from a hidden run's versions",
    { timeout: 300_000 }, async () => {
    const url = new URL(URL_TEXT!);
    expect(["127.0.0.1", "localhost"]).toContain(url.hostname);
    for (const tool of TOOLS) toolPath(tool);
    const user = decodeURIComponent(url.username);
    const password = decodeURIComponent(url.password);
    const at = (database: string) => { const copy = new URL(url); copy.pathname = "/" + database; return copy.toString(); };
    const admin = new pg.Client({ connectionString: URL_TEXT });
    await admin.connect();
    // pg_dump refuses a server newer than itself; say so here, by version, before the scripts run.
    const dumpMajor = Number(/\d+/u.exec(spawnSync(toolPath("pg_dump"), ["--version"], { encoding: "utf8" }).stdout)?.[0]);
    const serverMajor = Math.floor(Number((await admin.query("SHOW server_version_num")).rows[0].server_version_num) / 10000);
    if (!(dumpMajor >= serverMajor)) {
      await admin.end();
      throw new Error(`pg_dump is version ${dumpMajor}, older than the PostgreSQL ${serverMajor} test server`);
    }
    const work = mkdtempSync(join(tmpdir(), "offsite-test-pg-"));
    const certificate = makeCertificate(work);
    const s3 = await startFakeS3(certificate);
    // Each database and the role are recorded as soon as this test has created them, and only those are dropped.
    const created: string[] = [];
    let roleCreated = false;
    try {
      const existing = await admin.query("SELECT datname FROM pg_database WHERE datname = $1", [SOURCE]);
      expect(existing.rows, `this test needs a throwaway server without a database named ${SOURCE}`).toEqual([]);
      for (const database of [SOURCE, TARGET, RECOVERED, LEGACY, WITHOUT_LOG]) {
        await admin.query(`CREATE DATABASE ${database}`);
        created.push(database);
      }
      if ((await admin.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [ROLE])).rowCount === 0) {
        await admin.query(`CREATE ROLE ${ROLE} NOLOGIN`);
        roleCreated = true;
      }
      const repository = new PostgresEvidenceRepository({ connectionString: at(SOURCE), schema: "living_evidence" });
      await repository.migrate();
      await (repository as unknown as { pool: pg.Pool }).pool.end();
      const source = new pg.Client({ connectionString: at(SOURCE) });
      await source.connect();
      await source.query(FIXTURE);

      mkdirSync(join(work, "bin"));
      writeFileSync(join(work, "bin", "docker"), DOCKER, { mode: 0o700 });
      for (const name of ["cfg", "creds", "tmp"]) mkdirSync(join(work, name), { mode: 0o700 });
      const keygen = spawnSync(toolPath("age-keygen"), ["-o", join(work, "cfg", "identity")], { encoding: "utf8" });
      const recipient = /age1[0-9a-z]{58}/u.exec(keygen.stderr)![0];
      writeFileSync(join(work, "cfg", "recipient"), recipient + "\n", { mode: 0o600 });
      writeFileSync(join(work, "cfg", "offsite-backup-s3"), credentialFile(s3.port, WRITE_KEY), { mode: 0o600 });
      writeFileSync(join(work, "creds", "offsite-s3"), credentialFile(s3.port, WRITE_KEY), { mode: 0o600 });
      writeFileSync(join(work, "cfg", "read"), credentialFile(s3.port, READ_KEY), { mode: 0o600 });
      writeFileSync(join(work, "cfg", "password"), password + "\n", { mode: 0o600 });
      for (const [file, text] of Object.entries(SECRET_CONTENT)) {
        mkdirSync(join(work, "root", dirname(file)), { recursive: true, mode: 0o700 });
        writeFileSync(join(work, "root", file), text, { mode: file.endsWith("-password") ? 0o440 : 0o600 });
      }
      // The unlocked files: only their user may enter the directory, each file only its user's, byte for byte.
      const expectUnlocked = (directory: string) => {
        expect(statSync(directory).mode & 0o777).toBe(0o700);
        expect(readdirSync(directory).sort()).toEqual(Object.keys(SECRET_CONTENT).map((file) => file.split("/").at(-1)!).sort());
        for (const [file, text] of Object.entries(SECRET_CONTENT)) {
          const unlocked = join(directory, file.split("/").at(-1)!);
          expect(readFileSync(unlocked, "utf8"), file).toBe(text);
          expect(statSync(unlocked).mode & 0o777, file).toBe(0o600);
        }
      };
      const env = scriptEnvironment({
        PATH: `${join(work, "bin")}:${process.env.PATH}`, CURL_CA_BUNDLE: certificate.cert, TMPDIR: join(work, "tmp"),
        STATE_DIRECTORY: join(work, "state"), CREDENTIALS_DIRECTORY: join(work, "creds"),
        ASKRIGOR_OFFSITE_BACKUP_RECIPIENTS: join(work, "cfg", "recipient"),
        ASKRIGOR_OFFSITE_BACKUP_CREDENTIAL_SOURCE: join(work, "cfg", "offsite-backup-s3"),
        ASKRIGOR_OFFSITE_BACKUP_TEST_OWNER_UID: String(process.getuid?.() ?? 0),
        ASKRIGOR_OFFSITE_BACKUP_TEST_SECRET_ROOT: join(work, "root"),
        POSTGRES_USER: user, POSTGRES_PASSWORD_FILE: join(work, "cfg", "password"), PGPORT: url.port || "5432",
        PGPASSWORD: password, RESTORE_USER: user,
      });

      const sent = await runScript(script("offsite-backup.sh"), [], env);
      expect(sent.stderr).toBe("");
      expect(sent.status).toBe(0);
      const [locked] = [...s3.objects.entries()].filter(([key]) => key.endsWith(".pgdump.age"));
      const copyDate = /^created (.+)$/mu.exec(s3.objects.get(locked![0].replace(/[^/]+$/u, "manifest.txt"))!.toString("utf8"))![1];
      expect(locked).toBeDefined();
      expect(locked![1].subarray(0, 21).toString("latin1")).toBe("age-encryption.org/v1");
      for (const sentinel of ["kept-row sentinel", "full-call-log sentinel", "error-log sentinel", "gemini sign-in sentinel"]) {
        expect(locked![1].toString("latin1")).not.toContain(sentinel);
      }
      const [lockedSecrets] = [...s3.objects.entries()].filter(([key]) => key.endsWith("/server-secrets.tar.age"));
      expect(lockedSecrets).toBeDefined();
      expect(lockedSecrets![1].subarray(0, 21).toString("latin1")).toBe("age-encryption.org/v1");
      for (const value of Object.values(SECRET_CONTENT)) {
        expect(lockedSecrets![1].toString("latin1")).not.toContain(value.trim().split("=").at(-1)!);
      }
      const opened = spawnSync(toolPath("age"), ["--decrypt", "--identity", join(work, "cfg", "identity")],
        { input: locked![1] });
      expect(opened.stdout.subarray(0, 5).toString("latin1")).toBe("PGDMP");

      const restored = await runScript(script("restore-offsite-backup.sh"),
        ["restore", join(work, "cfg", "read"), join(work, "cfg", "identity"), "latest", TARGET], env);
      expect(restored.stderr).toBe("");
      expect(restored.status).toBe(0);
      expect(restored.stdout).toMatch(new RegExp(`^Restored copy \\d{4}-\\d{2}-\\d{2}T\\d{6}Z of askrigor_living_evidence into ${TARGET}: `
        + `\\d+ tables, latest migration \\d{4}_[a-z0-9_]+, and the ${LEFT_OUT.length} tables left out of the copy are empty\\.\\n`
        + "The table count, the latest migration and which core tables exist match the manifest\\.\\n", "u"));
      // The kept row is in the copy, and the manifest counted it.
      expect(restored.stdout).toContain("\n  living_evidence.research_record_steps 1 1\n");
      // The secret files, unlocked with the real identity into a new directory.
      const unlocked = await runScript(script("restore-offsite-backup.sh"),
        ["restore-secrets", join(work, "cfg", "read"), join(work, "cfg", "identity"), "latest", join(work, "unlocked")], env);
      expect(unlocked.stderr).toBe("");
      expect(unlocked.status).toBe(0);
      expect(unlocked.stdout).toMatch(new RegExp(String.raw`^Unlocked the server's secrets from copy \d{4}-\d{2}-\d{2}T\d{6}Z into .*: ${Object.keys(SECRET_CONTENT).length} files, readable only by you\.\n`, "u"));
      for (const value of Object.values(SECRET_CONTENT)) expect(unlocked.stdout).not.toContain(value.trim().split("=").at(-1)!);
      expectUnlocked(join(work, "unlocked"));

      const target = new pg.Client({ connectionString: at(TARGET) });
      await target.connect();
      try {
        const tables = (await source.query<{ table_name: string }>("SELECT table_name FROM information_schema.tables "
          + "WHERE table_schema = 'living_evidence' AND table_type = 'BASE TABLE' ORDER BY 1")).rows.map((row) => row.table_name);
        expect(tables).toEqual(expect.arrayContaining([...LEFT_OUT, "research_record_steps", "research_use_accounts"]));
        const digest = async (client: pg.Client, table: string) => (await client.query<{ rows: string; digest: string }>(
          `SELECT count(*)::text AS rows, md5(coalesce(string_agg(t::text, '|' ORDER BY t::text), '')) AS digest FROM living_evidence.${table} t`))
          .rows[0]!;
        for (const table of tables) {
          const [before, after] = [await digest(source, table), await digest(target, table)];
          if (LEFT_OUT.includes(table)) {
            expect(before.rows, table).toBe("1");
            expect(after.rows, table).toBe("0");
          } else if (table === "offsite_recovery_marker") {
            expect(before.rows).toBe("0");
            expect((await target.query("SELECT copy_date, reset_done FROM living_evidence.offsite_recovery_marker")).rows)
              .toEqual([{ copy_date: copyDate, reset_done: false }]);
          } else if (table === "dossier_reader_account") {
            const accounts = async (client: pg.Client) => (await client.query(
              "SELECT reader_hash, (to_jsonb(a)-'reader_hash')::text AS other FROM living_evidence.dossier_reader_account a ORDER BY account_key"
            )).rows;
            const old = await accounts(source);
            const rotated = await accounts(target);
            expect(rotated.map(row => row.other)).toEqual(old.map(row => row.other));
            expect(rotated[0].reader_hash).toMatch(/^[a-f0-9]{64}$/u);
            expect(rotated[0].reader_hash).not.toBe(old[0].reader_hash);
            expect(rotated[1].reader_hash).toBeNull();
          } else {
            expect(after, table).toEqual(before);
          }
        }
        expect((await target.query("SELECT count(*)::int AS n FROM living_evidence.research_record_steps")).rows[0].n).toBe(1);
        const reset = readFileSync(script("reset-offsite-recovery.sql"), "utf8");
        const accountsBefore = await digest(target, "research_use_accounts");
        const stepsBefore = await digest(target, "research_record_steps");
        const tokensBefore = await digest(target, "research_terms_page_answers");
        await expect(source.query(reset)).rejects.toThrow("No pending verified restore");
        await source.query("ROLLBACK");
        await target.query(` CREATE FUNCTION living_evidence.reject_reset_marker() RETURNS trigger LANGUAGE plpgsql
          AS 'BEGIN RAISE EXCEPTION ''synthetic reset interruption''; END;' ;
          CREATE TRIGGER reject_reset_marker BEFORE UPDATE ON living_evidence.offsite_recovery_marker
          FOR EACH ROW EXECUTE FUNCTION living_evidence.reject_reset_marker();`);
        await expect(target.query(reset)).rejects.toThrow("synthetic reset interruption");
        await target.query("ROLLBACK");
        expect(await digest(target, "research_use_accounts")).toEqual(accountsBefore);
        expect(await digest(target, "research_terms_page_answers")).toEqual(tokensBefore);
        expect((await target.query("SELECT reset_done FROM living_evidence.offsite_recovery_marker")).rows)
          .toEqual([{ reset_done: false }]);
        await target.query("DROP TRIGGER reject_reset_marker ON living_evidence.offsite_recovery_marker; DROP FUNCTION living_evidence.reject_reset_marker()");
        await target.query(reset);
        expect((await target.query(`SELECT count(*)::int AS n FROM living_evidence.research_use_accounts
          WHERE status='ACTIVE' AND mode='PAID_PRIVATE' AND keep_research_record IS FALSE
          AND keep_full_call_log IS FALSE AND keep_failed_searches IS FALSE AND learn_menu_choices IS FALSE
          AND conversation_learning IS FALSE AND findings_save IS FALSE AND detailed_lesson_reports IS FALSE
          AND plain_answer_note IS TRUE AND research_privacy='minimal' AND research_style='balanced'
          AND check_back_minutes=10 AND adjustment_detail='flagged'`)).rows).toEqual([{ n: 2 }]);
        expect(await digest(target, "research_record_steps")).toEqual(stepsBefore);
        for (const table of ["research_terms_page_answers", "research_menu_choices", "account_preferences"]) {
          expect((await digest(target, table)).rows).toBe("0");
        }
        expect((await target.query("SELECT copy_date, reset_done FROM living_evidence.offsite_recovery_marker")).rows)
          .toEqual([{ copy_date: copyDate, reset_done: true }]);
        await expect(target.query(reset)).rejects.toThrow("No pending verified restore");
        await target.query("ROLLBACK");
      } finally { await target.end(); }
      await source.end();
      expect(readFileSync(join(work, "state", "last-success"), "utf8")).toMatch(/^\d+\n\d{4}-\d{2}-\d{2}T\d{6}Z\n$/u);

      // A stolen server key overwrites the manifest and hides every file; the run's own versions still restore.
      const run = /^Restored copy (\S+) /u.exec(restored.stdout)![1]!;
      const manifestVersion = s3.objects.history.find(({ key }) => key === `daily/${run}/manifest.txt`)!.versionId;
      s3.objects.set(`daily/${run}/manifest.txt`, Buffer.from("forged\n"));
      for (const key of [...s3.objects.keys()]) s3.objects.delete(key);
      const recovered = await runScript(script("restore-offsite-backup.sh"), ["restore-version",
        `--uploaded-before=${new Date(Date.now() + 1000).toISOString().replace(/\.\d+Z$/u, "Z")}`, join(work, "cfg", "read"),
        join(work, "cfg", "identity"), run, manifestVersion, RECOVERED], env);
      expect(recovered.stderr).toBe("");
      expect(recovered.status).toBe(0);
      expect(recovered.stdout.replace(RECOVERED, TARGET)).toBe(restored.stdout);
      const unlockedAgain = await runScript(script("restore-offsite-backup.sh"), ["restore-secrets-version",
        `--uploaded-before=${new Date(Date.now() + 1000).toISOString().replace(/\.\d+Z$/u, "Z")}`, join(work, "cfg", "read"),
        join(work, "cfg", "identity"), run, manifestVersion, join(work, "unlocked-by-version")], env);
      expect(unlockedAgain.stderr).toBe("");
      expect(unlockedAgain.status).toBe(0);
      expectUnlocked(join(work, "unlocked-by-version"));

      // Simulate the pre-W385 backup script by leaving out only its tenth exclusion. Prove the older locked dump
      // really holds the table data rather than merely altering the new manifest, then restore it through the new policy.
      const oldScript = join(work, "old-offsite-backup.sh");
      writeFileSync(oldScript, readFileSync(script("offsite-backup.sh"), "utf8")
        .replace("  living_evidence.held_youtube_findings\n", ""));
      const beforeMarker = new pg.Client({ connectionString: at(SOURCE) });
      await beforeMarker.connect();
      try { await beforeMarker.query("DROP TABLE living_evidence.offsite_recovery_marker"); }
      finally { await beforeMarker.end(); }
      const legacySent = await runScript(oldScript, [], env);
      expect(legacySent.status).toBe(0);
      expect(legacySent.stderr).toBe("");
      const legacyRun = /Off-server locked copy (\S+)/u.exec(legacySent.stdout)![1];
      const legacyLocked = s3.objects.get("daily/" + legacyRun + "/askrigor_living_evidence.pgdump.age")!;
      const oldDump = spawnSync(toolPath("age"), ["--decrypt", "--identity", join(work, "cfg", "identity")],
        { input: legacyLocked, maxBuffer: 32 * 1024 * 1024 });
      expect(oldDump.status, oldDump.stderr.toString("utf8")).toBe(0);
      const oldToc = spawnSync(toolPath("pg_restore"), ["--list"], { input: oldDump.stdout, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
      expect(oldToc.status, oldToc.stderr).toBe(0);
      expect(oldToc.stdout).toContain("TABLE DATA living_evidence held_youtube_findings");
      const legacyRestored = await runScript(script("restore-offsite-backup.sh"),
        ["restore", join(work, "cfg", "read"), join(work, "cfg", "identity"), "latest", LEGACY], env);
      expect(legacyRestored.status).toBe(0);
      expect(legacyRestored.stderr).toContain("the locked original can still hold them");
      const legacy = new pg.Client({ connectionString: at(LEGACY) });
      await legacy.connect();
      try {
        expect((await legacy.query("SELECT count(*)::int AS n FROM living_evidence.held_youtube_findings")).rows[0].n).toBe(0);
        expect((await legacy.query("SELECT count(*)::int AS n FROM living_evidence.research_record_steps")).rows[0].n).toBe(1);
        expect((await legacy.query("SELECT reset_done FROM living_evidence.offsite_recovery_marker")).rows)
          .toEqual([{ reset_done: false }]);
        await legacy.query(readFileSync(script("reset-offsite-recovery.sql"), "utf8"));
        expect((await legacy.query("SELECT reset_done FROM living_evidence.offsite_recovery_marker")).rows)
          .toEqual([{ reset_done: true }]);
      } finally { await legacy.end(); }

      // A source without one of the left-out logs: the copy restores and the summary names the missing log, where a
      // single statement that both checked and counted it failed on PostgreSQL's lookup of the missing table.
      const older = new pg.Client({ connectionString: at(SOURCE) });
      await older.connect();
      await older.query("DROP TABLE living_evidence.research_full_call_log_erasures CASCADE");
      await older.end();
      const resent = await runScript(script("offsite-backup.sh"), [], env);
      expect(resent.stderr).toBe("");
      expect(resent.status).toBe(0);
      const without = await runScript(script("restore-offsite-backup.sh"),
        ["restore", join(work, "cfg", "read"), join(work, "cfg", "identity"), "latest", WITHOUT_LOG], env);
      expect(without.stderr).toBe("");
      expect(without.status).toBe(0);
      expect(without.stdout).toMatch(/, and the tables left out of the copy are empty or not in this copy \(not in it: living_evidence\.research_full_call_log_erasures\)\.\n/u);
    } finally {
      await s3.close();
      for (const database of created) await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
      // After its databases, which hold the grants to it.
      if (roleCreated) await admin.query(`DROP ROLE IF EXISTS ${ROLE}`);
      await admin.end();
      rmSync(work, { recursive: true, force: true });
    }
  });
});
