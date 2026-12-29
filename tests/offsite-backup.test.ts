import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync, chownSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  statSync, symlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  BUCKET, EMPTY_BODY_SHA256, READ_KEY, WRITE_KEY, canonicalQuery, credentialFile, indentXml, makeCertificate,
  queryParameters, runScript, scriptEnvironment, signatureProblem, startFakeS3, toolPath, type FakeS3, type Run,
} from "./helpers/offsite-backup-fixtures.js";

// Owner decision 501b: the daily locked copy that leaves the production server for an outside bucket, with the
// server's secret files beside it (owner decision 508, 3c). Every program the scripts call is real except PostgreSQL,
// age and the Compose hop, which stubs below stand in for; the bucket is a local HTTPS server that checks each AWS
// signature. tests/offsite-backup.postgres.test.ts repeats the round trip with
// real PostgreSQL and real age when a throwaway database server is configured.
const path = (relative: string) => fileURLToPath(new URL("../" + relative, import.meta.url));
const read = (relative: string) => readFileSync(path(relative), "utf8");
const BACKUP = path("infra/living-evidence-production/offsite-backup.sh");
const RESTORE = path("infra/living-evidence-production/restore-offsite-backup.sh");
const MONITOR = path("infra/living-evidence-production/monitor-offsite-backup.sh");
const README = "infra/living-evidence-production/README.md";
const PRIVACY_MAP = "docs/privacy-data-map.md";
const PRIVACY_PAGE = "site/privacy/index.html";
const RECIPIENT = "age1" + "qpzry9x8gf2tvdw0s3jn54khce6mua7l".repeat(2).slice(0, 58);
const DATABASE_PASSWORD = "synthetic-database-password-0001";
const SENTINEL = "plain-sentinel-row";
const EXCLUDED = [
  "living_evidence.research_error_log",
  "living_evidence.research_full_call_log",
  "living_evidence.research_full_call_log_erasures",
  "living_evidence.gemini_oauth_store",
  "living_evidence.dossier_privacy_marks",
  "living_evidence.dossier_reader_pair",
  "living_evidence.dossier_reader_job",
  "living_evidence.atlas_research_request_spent",
  "living_evidence.atlas_research_request_submissions",
  "living_evidence.held_youtube_findings",
];
const TOC = [
  ";", "; Archive created at 2026-12-13 03:10:02 UTC", ";     dbname: askrigor_living_evidence", ";",
  "372; 1259 23434 TABLE living_evidence research_error_log askrigor_migrator",
  "374; 1259 23475 TABLE living_evidence research_full_call_log askrigor_migrator",
  "380; 1259 23580 TABLE living_evidence research_full_call_log_erasures askrigor_migrator",
  "385; 1259 23710 TABLE living_evidence gemini_oauth_store askrigor_migrator",
  "386; 1259 23711 TABLE living_evidence dossier_privacy_marks askrigor_migrator",
  "387; 1259 23712 TABLE living_evidence dossier_reader_pair askrigor_migrator",
  "388; 1259 23713 TABLE living_evidence dossier_reader_job askrigor_migrator",
  "389; 1259 23714 TABLE living_evidence dossier_reader_account askrigor_migrator",
  "390; 1259 23715 TABLE living_evidence atlas_research_request_spent askrigor_migrator",
  "391; 1259 23716 TABLE living_evidence atlas_research_request_submissions askrigor_migrator",
  "392; 1259 23717 TABLE living_evidence held_youtube_findings askrigor_migrator",
  "6137; 0 20003 TABLE DATA living_evidence schema_migrations askrigor_migrator",
  "6283; 0 23523 TABLE DATA living_evidence research_record_steps askrigor_migrator",
  "",
].join("\n");

// The core tables whose rows the manifest counts, and the invented facts the database stand-in reports for them.
const CORE = ["living_evidence.schema_migrations", "living_evidence.research_use_accounts",
  "living_evidence.research_contribution_proposals", "living_evidence.evidence_gap_submissions",
  "living_evidence.atlas_findings", "living_evidence.research_dossiers", "living_evidence.research_record_steps",
  "living_evidence.research_record_results"];
const CORE_ROWS = [57, 3, 2, 5, 11, 4, 120, 30];
const FACTS = ["tables 148", "migration 0057_research_save_lock_wait",
  ...CORE.map((table, index) => `rows ${table} ${CORE_ROWS[index]}`)].join("\n");
const MANIFEST_FACTS = ["tables askrigor_living_evidence 148", "migration askrigor_living_evidence 0057_research_save_lock_wait",
  ...CORE.map((table, index) => `rows-before-dump askrigor_living_evidence ${table} ${CORE_ROWS[index]}`)];

// The server's secret files each copy sends locked (owner decision 508, 3c), under a directory that stands in for the
// server's root, each holding invented values. Every value has letters, so the age stand-in's letter scramble never
// leaves one readable, and none is a word the scripts or their messages use.
const SECRET_FILES = [
  "/opt/askrigor/runtime.env",
  "/opt/askrigor/secrets/living-evidence-migrator-password",
  "/opt/askrigor/secrets/living-evidence-reader-password",
  "/opt/askrigor/secrets/evidence-gap-intake-password",
  "/opt/askrigor/secrets/research-access-password",
  "/opt/askrigor/secrets/research-review-password",
  "/opt/askrigor/secrets/research-error-log-maintainer-password",
];
const SECRET_COUNT = SECRET_FILES.length;
const SECRET_CONTENT: Record<string, string> = {
  "/opt/askrigor/runtime.env": "ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL=plantedIdentityHmacQx7Kp2Lm\n"
    + "ASKRIGOR_EVIDENCE_GAP_ENCRYPTION_KEY_BASE64URL=plantedGapNarrativeKeyWm4Rt9\n"
    + "ASKRIGOR_EVIDENCE_GAP_ENCRYPTION_KEY_ID=plantedGapKeyIdZc6Hy\n",
  "/opt/askrigor/secrets/living-evidence-migrator-password": "plantedMigratorPasswordJh5Ns\n",
  "/opt/askrigor/secrets/living-evidence-reader-password": "plantedReaderPasswordTy8Bc\n",
  "/opt/askrigor/secrets/evidence-gap-intake-password": "plantedIntakePasswordGd3Vf\n",
  "/opt/askrigor/secrets/research-access-password": "plantedAccessPasswordPk6Xw\n",
  "/opt/askrigor/secrets/research-review-password": "plantedReviewPasswordLe2Qz\n",
  "/opt/askrigor/secrets/research-error-log-maintainer-password": "plantedMaintainerPasswordQm4Xs\n",
};
// Files beside them that are not on the list, whose values must never leave: the backup's own storage key, another
// file in the secrets directory, the migrator's connection file and the Claude API key.
const UNLISTED_CONTENT: Record<string, string> = {
  "/etc/askrigor/offsite-backup-s3": "secret_access_key=plantedUnlistedStorageKeyNv3Ab\n",
  "/opt/askrigor/secrets/claude-api-key": "plantedUnlistedSecretsFileHu8Cd\n",
  "/opt/askrigor/living-evidence-writer.env": "DATABASE_URL=postgres://migrator:plantedUnlistedWriterEnvKc5Ef@db/x\n",
  "/opt/askrigor/state/claude-api/key": "plantedUnlistedClaudeKeyRd1Gh\n",
};
const valuesOf = (content: Record<string, string>) => Object.values(content)
  .flatMap((text) => [...text.matchAll(/planted\w+/gu)].map(([value]) => value));
const LISTED_VALUES = valuesOf(SECRET_CONTENT);
const UNLISTED_VALUES = valuesOf(UNLISTED_CONTENT);
const SECRETS = "server-secrets.tar.age";
const STUB_HEADER = "age-encryption.org/v1 synthetic stub\n";

// Every stand-in first checks that no secret value reached it through its environment.
const ENV_CHECK = 'if [ -f "$WORK/env-needles.txt" ] && env | grep -qF -f "$WORK/env-needles.txt"; then '
  + '(ulimit -S -f unlimited; echo leaked > "$WORK/secret-in-env"); fi';
// No file in the backup's state directory or under the restore's temporary directory may hold a planted secret value
// in plain: checked by the age stand-in after locking, by the curl stand-in before each request and after each python3.
const DISK_CHECK = 'for place in "${STATE_DIRECTORY:-}" "${TMPDIR:-}"; do if [ -n "$place" ] && [ -f "$WORK/planted.txt" ] '
  + '&& grep -rlF --devices=skip -f "$WORK/planted.txt" "$place" > /dev/null 2>&1; then '
  + '(ulimit -S -f unlimited; echo leaked > "$WORK/secret-on-disk"); fi; done';

const STUBS: Record<string, string> = {
  docker: `#!/usr/bin/env bash
set -eu
${ENV_CHECK}
printf 'docker %s\\n' "$*" >> "$ARGV_LOG"
if [[ \${1:-} == compose ]]; then
  for word in compose --project-name askrigor --file /opt/askrigor/compose.yaml --file /opt/askrigor/compose.living-evidence.yaml exec -T living-evidence-postgres; do
    [[ \${1:-} == "$word" ]] || { echo "unexpected docker compose call" >&2; exit 97; }
    shift
  done
  exec "$@"
fi
if [[ \${1:-} == exec && \${2:-} == -i && \${3:-} == askrigor-restore ]]; then shift 3; exec "$@"; fi
# The restore checks the container's network mode and memory limit first.
if [[ \${1:-} == inspect && \${2:-} == --format && \${4:-} == -- && \${5:-} == askrigor-restore ]]; then
  printf '%s\\n' "\${CONTAINER_ISOLATION:-none 8589934592}"; exit 0
fi
echo "unexpected docker call" >&2
exit 97
`,
  pg_dump: `#!/bin/sh
${ENV_CHECK}
printf 'pg_dump %s\\n' "$*" >> "$ARGV_LOG"
if [ "$1" = --version ]; then echo "pg_dump (PostgreSQL) \${PG_DUMP_VERSION:-17.6}"; exit 0; fi
printf '%s\\n' "$@" > "$WORK/pg_dump.args"
# A listed secret file that goes missing while the dump runs.
[ -z "\${REMOVE_DURING_DUMP:-}" ] || rm -f -- "$REMOVE_DURING_DUMP"
# A dump that hangs, so a test can stop the run while it is going (the real sleep, not the stand-in below).
[ -z "\${HANG_DUMP:-}" ] || command -p sleep 30
# The password arrives through the environment from the container's secret file, never as an argument.
[ "$PGPASSWORD" = "$(cat "$POSTGRES_PASSWORD_FILE")" ] && [ "$PGHOST" = 127.0.0.1 ] && [ "$PGUSER" = "$POSTGRES_USER" ] || exit 96
cat "$WORK/plain.bin"
if [ "\${FAIL:-}" = dump ]; then exit 1; fi
exit 0
`,
  psql: `#!/bin/sh
${ENV_CHECK}
printf 'psql %s\\n' "$*" >> "$ARGV_LOG"
# A database that is still starting refuses its first DB_READY_AFTER connections.
if [ -n "\${DB_READY_AFTER:-}" ]; then
  tries=$(( $(cat "$WORK/connections" 2>/dev/null || echo 0) + 1 ))
  echo "$tries" > "$WORK/connections"
  [ "$tries" -gt "$DB_READY_AFTER" ] || { echo "psql: connection refused" >&2; exit 2; }
fi
case "$*" in
  *pg_database_size*) echo "\${DB_SIZE:-4096}"; exit 0 ;;
  *"SELECT 1"*) echo 1; exit 0 ;;
esac
sql=$(cat)
# The facts query: the source database's answer for the backup, the recovery database's for the restore.
case $sql in
  *"-- askrigor core facts"*)
    case "$*" in *--username=postgres*) printf '%s\\n' "\${RESTORED_FACTS:-$FACTS}" ;; *) printf '%s\\n' "\${SOURCE_FACTS:-$FACTS}" ;; esac
    [ "\${FAIL:-}" != facts ] || exit 1
    exit 0 ;;
esac
# As PostgreSQL does, a statement that names a missing table fails before any of it runs.
for table in \${ABSENT_TABLES:-}; do
  case $sql in *"FROM $table;"*|*"FROM $table)"*) echo "ERROR:  relation \"$table\" does not exist" >&2; exit 1 ;; esac
done
case $sql in
  *"FROM pg_database WHERE datname"*) echo "\${TARGET_EXISTS:-1}" ;;
  *"FROM pg_class"*) echo "\${TARGET_RELATIONS:-0}" ;;
  *"DELETE FROM living_evidence.held_youtube_findings;"*)
    [ "\${FAIL:-}" != held-purge ] || exit 1
    printf '%s\\n' "$sql" > "$WORK/held-purge.sql" ;;
  *"count(*) FROM living_evidence.held_youtube_findings;"*)
    if [ -f "$WORK/held-purge.sql" ] && [ "\${FAIL:-}" != held-remains ]; then echo 0
    elif [ "\${ROWS_IN:-}" = living_evidence.held_youtube_findings ]; then echo 1
    else echo "\${EXCLUDED_ROWS:-0}"; fi ;;
  *"INSERT INTO living_evidence.offsite_recovery_marker"*)
    printf '%s\\n' "$sql" > "$WORK/recovery-marker.sql"
    [ "\${FAIL:-}" != marker ] || exit 1
    ;;
  *"UPDATE living_evidence.dossier_reader_account"*)
    printf '%s\\n' "$sql" > "$WORK/reader-rotation.sql"
    [ "\${FAIL:-}" != reader-rotation ] || exit 1
    ;;
  *"IS NOT NULL;"*)
    for table in \${ABSENT_TABLES:-}; do case $sql in *"'$table'"*) echo f; exit 0 ;; esac; done
    echo t ;;
  # Rows of a left-out table: EXCLUDED_ROWS in each, or one in the table ROWS_IN names.
  *"count(*) FROM living_evidence."*)
    case $sql in *"FROM \${ROWS_IN:-none};"*) echo 1 ;; *) echo "\${EXCLUDED_ROWS:-0}" ;; esac ;;
  *) exit 95 ;;
esac
`,
  pg_restore: `#!/bin/sh
${ENV_CHECK}
printf 'pg_restore %s\\n' "$*" >> "$ARGV_LOG"
case "$1" in
  --version) echo "pg_restore (PostgreSQL) \${PG_RESTORE_VERSION:-17.6}" ;;
  --list)
    if [ "\${FAIL:-}" = toc ]; then exit 1; fi
    # Fails only after reading the whole stream, so nothing upstream of the reader fails with it.
    if [ "\${FAIL:-}" = toc-late ]; then cat > /dev/null; cat "$TOC"; exit 1; fi
    cat "$TOC" ;;
  *)
    printf '%s\\n' "$@" > "$WORK/pg_restore.args"
    cat > "$WORK/restored.bin"
    if grep -rlF --devices=skip ${SENTINEL} "$TMPDIR" > /dev/null 2>&1; then echo leaked > "$WORK/plain-on-disk"; fi
    if [ "\${FAIL:-}" = restore ]; then exit 1; fi ;;
esac
`,
  // Stands in for age: a reversible scramble, so a test can tell the locked stream from the plain one.
  age: `#!/bin/sh
${ENV_CHECK}
# The backup runs age under a soft file-size limit; this log is the stand-in's own, so it lifts that limit for it.
(ulimit -S -f unlimited; printf 'age %s\\n' "$*" >> "$ARGV_LOG")
if [ "$1" = --version ]; then echo "\${AGE_VERSION:-1.1.1}"; exit 0; fi
if [ "$1" = --encrypt ]; then
  [ "$2" = --recipients-file ] && [ "$4" = --output ] && grep -q '^age1' "$3" || exit 94
  if [ "\${FAIL:-}" = age ]; then cat > /dev/null; exit 1; fi
  # A write stopped at the file-size limit ends the stand-in with tr's status, as it ends age.
  { printf 'age-encryption.org/v1 synthetic stub\\n'; tr 'A-Za-z' 'N-ZA-Mn-za-m'; } > "$5" || exit $?
  # At the end of its input, no file in the state directory may hold the plain dump or a plain secret.
  if grep -rlF --devices=skip ${SENTINEL} "$STATE_DIRECTORY" > /dev/null 2>&1; then echo leaked > "$WORK/plain-on-disk"; fi
  ${DISK_CHECK}
  exit 0
fi
if [ "$1" = --decrypt ]; then
  [ "$2" = --identity ] && [ -r "$3" ] && [ "$4" = -- ] || exit 94
  # An identity that does not open the file.
  if [ "\${FAIL:-}" = age-decrypt ]; then echo "age: error: no identity matched any of the recipients" >&2; exit 1; fi
  tail -n +2 "$5" | tr 'N-ZA-Mn-za-m' 'A-Za-z'
  # A file whose end does not authenticate: the whole archive comes out first, then age fails. With LOCK_AFTER, it
  # first waits (up to 10 s) until the reader has written the listed files there, then makes that directory read-only.
  if [ "\${FAIL:-}" = age-decrypt-late ]; then
    if [ -n "\${LOCK_AFTER:-}" ]; then
      tries=0
      while [ "$(ls -A -- "$LOCK_AFTER" 2> /dev/null | wc -l)" -lt ${SECRET_COUNT} ] && [ "$tries" -lt 200 ]; do
        command -p sleep 0.05; tries=$((tries + 1))
      done
      chmod 500 -- "$LOCK_AFTER"
    fi
    echo "age: error: failed to decrypt and authenticate payload chunk" >&2; exit 1
  fi
  # An unlock that is still going when the test stops it.
  if [ "\${FAIL:-}" = age-decrypt-hang ]; then command -p sleep 30; fi
  exit 0
fi
exit 94
`,
  curl: `#!/bin/sh
${ENV_CHECK}
${DISK_CHECK}
# The restore runs curl under a soft file-size limit; this log is the stand-in's own, so it lifts that limit for it.
(ulimit -S -f unlimited; printf 'curl %s\\n' "$*" >> "$ARGV_LOG")
# With LIST_STAGING, what the backup's staging directory holds at each call, one line per call.
if [ -n "\${LIST_STAGING:-}" ] && [ -d "$STATE_DIRECTORY/staging" ]; then
  (ulimit -S -f unlimited; echo $(ls -A -- "$STATE_DIRECTORY/staging") >> "$WORK/staging.log")
fi
if [ "$1" = --version ] && [ -n "\${CURL_VERSION:-}" ]; then
  echo "curl $CURL_VERSION (x86_64-pc-linux-gnu) libcurl/$CURL_VERSION OpenSSL/3.0.13"; exit 0
fi
# With CURL_SECRETS_EXIT, the upload of the server's secrets ends with that exit status (28: curl's time limit).
if [ -n "\${CURL_SECRETS_EXIT:-}" ]; then
  case "$*" in *"--upload-file "*/${SECRETS}*) cat > /dev/null; exit "$CURL_SECRETS_EXIT" ;; esac
fi
# With CURL_NO_RETRY, the real curl runs without its retry options, so a test sees one attempt's outcome at once. With
# CURL_NO_MAX_FILESIZE, without --max-filesize, as a curl that cannot stop a transfer of unannounced size would be.
if [ -n "\${CURL_NO_RETRY:-}\${CURL_NO_MAX_FILESIZE:-}" ]; then
  skip=
  for argument do
    shift
    if [ -n "$skip" ]; then skip=; continue; fi
    case $argument in
      --retry|--retry-delay) if [ -n "\${CURL_NO_RETRY:-}" ]; then skip=1; continue; fi ;;
      --retry-all-errors) if [ -n "\${CURL_NO_RETRY:-}" ]; then continue; fi ;;
      --max-filesize) if [ -n "\${CURL_NO_MAX_FILESIZE:-}" ]; then skip=1; continue; fi ;;
    esac
    set -- "$@" "$argument"
  done
fi
exec "$REAL_CURL" "$@"
`,
  // Reports a chosen size for the locked dump, so the single-upload limit is tested without writing 5 GB.
  stat: `#!/bin/sh
${ENV_CHECK}
if [ -n "\${STAT_SIZE:-}" ] && [ "$1" = -c ] && [ "$2" = %s ] && [ "$3" = -- ]; then
  case $4 in *.pgdump.age) echo "$STAT_SIZE"; exit 0 ;; esac
fi
# Reports another owner for the file STAT_FOREIGN names, as for a file another user owns.
if [ -n "\${STAT_FOREIGN:-}" ] && [ "$1" = -c ] && [ "$2" = %u ] && [ "$3" = -- ] && [ "$4" = "$STAT_FOREIGN" ]; then
  echo 65534; exit 0
fi
# With STAT_FAIL_SECRETS, the size of the staged locked file of the server's secrets cannot be read.
if [ -n "\${STAT_FAIL_SECRETS:-}" ] && [ "$1" = -c ] && [ "$2" = %s ] && [ "$3" = -- ]; then
  case $4 in */${SECRETS}) echo "stat: synthetic failure" >&2; exit 1 ;; esac
fi
exec "$REAL_STAT" "$@"
`,
  // Reports a chosen free space (100 GiB unless told otherwise), so no test depends on the disk it runs on.
  df: `#!/bin/sh
${ENV_CHECK}
if [ "\${LOW_DISK:-}" = yes ]; then available=4; else available=\${DF_AVAILABLE_KB:-104857600}; fi
printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\nfixture 209715200 0 %s 50%% /\\n' "$available"
`,
  sleep: `#!/bin/sh
${ENV_CHECK}
printf 'sleep %s\\n' "$*" >> "$ARGV_LOG"
`,
  date: `#!/bin/sh
${ENV_CHECK}
if [ -n "\${FAKE_EPOCH:-}" ] && [ "$*" = "-u +%s" ]; then echo "$FAKE_EPOCH"; else exec "$REAL_DATE" "$@"; fi
`,
  // The real tar, which archives the secret files; FAIL=tar stands in for a failed archive.
  tar: `#!/bin/sh
${ENV_CHECK}
(ulimit -S -f unlimited; printf 'tar %s\\n' "$*" >> "$ARGV_LOG")
if [ "\${FAIL:-}" = tar ]; then echo "tar: synthetic failure" >&2; exit 2; fi
exec "$REAL_TAR" "$@"
`,
  // The real python3, which reads listings and the unlocked archive of secrets; after it ends, the disk check. For the
  // archive's reader (the program that imports tarfile): with PY_NOISE it prints that text and fails instead, as a
  // crashing interpreter might; with SWAP_TARGET it first puts something else where the restore made its directory,
  // SWAP_TO_LINK's link or another directory of the user's holding SWAP_TO_FILE (made before the first is removed, so
  // it never gets the same inode).
  python3: `#!/bin/sh
${ENV_CHECK}
case "\${3:-}" in
  *tarfile*)
    if [ -n "\${PY_NOISE:-}" ]; then printf '%s\\n' "$PY_NOISE" >&2; cat > /dev/null; exit 2; fi
    if [ -n "\${SWAP_TO_LINK:-}" ]; then rmdir -- "$SWAP_TARGET" && ln -s -- "$SWAP_TO_LINK" "$SWAP_TARGET"
    elif [ -n "\${SWAP_TARGET:-}" ]; then
      mkdir -m 0700 -- "$SWAP_TARGET.new" && echo synthetic > "$SWAP_TARGET.new/$SWAP_TO_FILE" &&
        rmdir -- "$SWAP_TARGET" && mv -T -- "$SWAP_TARGET.new" "$SWAP_TARGET"
    fi ;;
esac
"$REAL_PYTHON3" "$@"
status=$?
${DISK_CHECK}
exit $status
`,
};

let s3: FakeS3;
let work: string;
let certificate: { cert: string; key: string };
const temporary: string[] = [];
const real = { curl: toolPath("curl"), df: toolPath("df"), date: toolPath("date"), stat: toolPath("stat"),
  tar: toolPath("tar"), python3: toolPath("python3") };
const plain = "PGDMP synthetic custom-format stand-in\n"
  + Array.from({ length: 6000 }, (_, row) => `${SENTINEL} ${row} synthetic research payload\n`).join("");
const rot13 = (text: string) => text.replace(/[A-Za-z]/gu, (c) => {
  const base = c <= "Z" ? 65 : 97;
  return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
});
const sha256 = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
const rot13Bytes = (bytes: Buffer) => Buffer.from(Array.from(bytes, (byte) => (byte >= 65 && byte <= 90
  ? ((byte - 65 + 13) % 26) + 65 : byte >= 97 && byte <= 122 ? ((byte - 97 + 13) % 26) + 97 : byte)));
// An archive locked in the age stand-in's form, made by the real tar from files written under a directory of its own:
// each member a file with the given content, a link, or a hard link to an earlier member (which tar archives as a
// hard-link entry); `again` names members archived a second time.
function lockedArchive(members: Array<[string, string | { link: string } | { hardLink: string }]>,
  again: string[] = []): Buffer {
  const root = mkdtempSync(join(work, "forge-"));
  for (const [name, content] of members) {
    mkdirSync(join(root, dirname(name)), { recursive: true });
    if (typeof content === "string") writeFileSync(join(root, name), content, { mode: 0o600 });
    else if ("link" in content) symlinkSync(content.link, join(root, name));
    else linkSync(join(root, content.hardLink), join(root, name));
  }
  // The one-byte-over case makes an archive just over 1 MiB, Node's default output limit for spawnSync: past it the
  // child is killed (status null) or not, depending on which finishes first, so the limit is raised well above it.
  const made = spawnSync(real.tar, ["--create", "--file=-", "--format=ustar", "--numeric-owner", "--no-recursion",
    `--directory=${root}`, "--", ...members.map(([name]) => name), ...again], { maxBuffer: 16 * 1024 * 1024 });
  rmSync(root, { recursive: true, force: true });
  expect(made.error).toBeUndefined();
  expect(made.status).toBe(0);
  return Buffer.concat([Buffer.from(STUB_HEADER), rot13Bytes(made.stdout)]);
}

beforeAll(async () => {
  const shared = mkdtempSync(join(tmpdir(), "offsite-test-shared-"));
  temporary.push(shared);
  certificate = makeCertificate(shared);
  s3 = await startFakeS3(certificate);
});
afterAll(async () => {
  await s3.close();
  for (const directory of temporary) rmSync(directory, { recursive: true, force: true });
});
beforeEach(() => {
  s3.lock.mode = "GOVERNANCE";
  s3.chunked.enabled = false;
  s3.listPage.size = 1000;
  s3.objects.clear();
  s3.objects.now = () => Date.now();
  s3.objects.plusInVersionIds = false;
  s3.versionPage.size = 1000;
  s3.versionLayout.rewrite = (xml) => xml;
  s3.requests.length = 0;
  work = mkdtempSync(join(tmpdir(), "offsite-test-"));
  temporary.push(work);
  mkdirSync(join(work, "bin"));
  for (const [name, text] of Object.entries(STUBS)) writeFileSync(join(work, "bin", name), text, { mode: 0o700 });
  mkdirSync(join(work, "cfg"), { mode: 0o700 });
  mkdirSync(join(work, "creds"), { mode: 0o700 });
  mkdirSync(join(work, "tmp"), { mode: 0o700 });
  writeFileSync(join(work, "cfg", "recipient"), `# public key of the owner's offline identity\n${RECIPIENT}\n`, { mode: 0o600 });
  writeFileSync(join(work, "cfg", "offsite-backup-s3"), credentialFile(s3.port, WRITE_KEY), { mode: 0o600 });
  writeFileSync(join(work, "creds", "offsite-s3"), credentialFile(s3.port, WRITE_KEY), { mode: 0o600 });
  writeFileSync(join(work, "cfg", "read"), credentialFile(s3.port, READ_KEY), { mode: 0o600 });
  writeFileSync(join(work, "cfg", "identity"), "AGE-SECRET-KEY-1SYNTHETICSTANDINONLY\n", { mode: 0o600 });
  writeFileSync(join(work, "cfg", "password"), DATABASE_PASSWORD + "\n", { mode: 0o600 });
  writeFileSync(join(work, "toc.txt"), TOC);
  writeFileSync(join(work, "plain.bin"), plain);
  for (const [file, text] of Object.entries({ ...SECRET_CONTENT, ...UNLISTED_CONTENT })) {
    mkdirSync(join(secretRoot(), dirname(file)), { recursive: true, mode: 0o700 });
    // As on the server: runtime.env root-only, each database password also readable by PostgreSQL's group.
    writeFileSync(join(secretRoot(), file), text, { mode: file.endsWith("-password") ? 0o440 : 0o600 });
  }
  writeFileSync(join(work, "planted.txt"), [...LISTED_VALUES, ...UNLISTED_VALUES].join("\n") + "\n");
  writeFileSync(join(work, "env-needles.txt"), [...LISTED_VALUES, ...UNLISTED_VALUES, WRITE_KEY.secret, READ_KEY.secret]
    .join("\n") + "\n");
});

const state = () => join(work, "state");
const secretRoot = () => join(work, "root");
function environment(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return scriptEnvironment({
    PATH: `${join(work, "bin")}:${process.env.PATH}`,
    CURL_CA_BUNDLE: certificate.cert,
    WORK: work, ARGV_LOG: join(work, "argv.log"), TOC: join(work, "toc.txt"), TMPDIR: join(work, "tmp"),
    REAL_CURL: real.curl, REAL_DF: real.df, REAL_DATE: real.date, REAL_STAT: real.stat, REAL_TAR: real.tar,
    REAL_PYTHON3: real.python3, ASKRIGOR_OFFSITE_BACKUP_TEST_SECRET_ROOT: secretRoot(),
    STATE_DIRECTORY: state(), CREDENTIALS_DIRECTORY: join(work, "creds"),
    ASKRIGOR_OFFSITE_BACKUP_RECIPIENTS: join(work, "cfg", "recipient"),
    ASKRIGOR_OFFSITE_BACKUP_CREDENTIAL_SOURCE: join(work, "cfg", "offsite-backup-s3"),
    ASKRIGOR_OFFSITE_BACKUP_TEST_OWNER_UID: String(process.getuid?.() ?? 0),
    POSTGRES_USER: "askrigor_migrator", POSTGRES_PASSWORD_FILE: join(work, "cfg", "password"), FACTS,
    ...extra,
  });
}
const backup = (extra: NodeJS.ProcessEnv = {}) => runScript(BACKUP, [], environment(extra));
// Waits, up to 20 seconds, until the condition holds.
async function until(condition: () => boolean) {
  for (const end = Date.now() + 20_000; !condition();) {
    if (Date.now() > end) throw new Error("the condition did not come true within 20 seconds");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
const restore = (args: string[], extra: NodeJS.ProcessEnv = {}) => runScript(RESTORE, args, environment(extra));
const argv = () => (existsSync(join(work, "argv.log")) ? readFileSync(join(work, "argv.log"), "utf8") : "");
const manifestOf = (run: string) => s3.objects.get(`daily/${run}/manifest.txt`)?.toString("utf8") ?? "";
const runs = () => [...new Set([...s3.objects.keys()].map((key) => key.split("/")[1]))].sort();

// Nothing secret in any process argument, message, stamp, manifest or bucket object: the key, the bucket, the endpoint,
// the password, and every planted value of the server's secret files, on the list or not. Nor in any stand-in's
// environment.
function expectNoSecrets(...outputs: string[]) {
  const secrets = [WRITE_KEY.secret, WRITE_KEY.id, READ_KEY.secret, READ_KEY.id, BUCKET, `127.0.0.1:${s3.port}`,
    DATABASE_PASSWORD, "AGE-SECRET-KEY", ...LISTED_VALUES, ...UNLISTED_VALUES];
  const kept = [argv(), ...outputs];
  for (const name of ["last-success", "last-manifest.txt"]) {
    if (existsSync(join(state(), name))) kept.push(readFileSync(join(state(), name), "utf8"));
  }
  for (const object of s3.objects.values()) kept.push(object.toString("latin1"));
  for (const text of kept) for (const secret of secrets) expect(text).not.toContain(secret);
  expect(existsSync(join(work, "secret-in-env"))).toBe(false);
}
function expectNothingStaged() {
  expect(existsSync(join(state(), "staging"))).toBe(false);
  expect(existsSync(join(work, "plain-on-disk"))).toBe(false);
  expect(existsSync(join(work, "secret-on-disk"))).toBe(false);
}
// A directory the restore unlocked the server's secrets into: only its user may enter it, and it holds exactly the
// listed files under their last names, each only its user's, byte for byte as on the server.
function expectUnlocked(directory: string, content: Record<string, string> = SECRET_CONTENT) {
  expect(statSync(directory).mode & 0o777).toBe(0o700);
  expect(readdirSync(directory).sort()).toEqual(SECRET_FILES.map((file) => file.split("/").at(-1)!).sort());
  for (const file of SECRET_FILES) {
    const unlocked = join(directory, file.split("/").at(-1)!);
    expect(readFileSync(unlocked, "utf8"), file).toBe(content[file]);
    expect(statSync(unlocked).mode & 0o777, file).toBe(0o600);
  }
}
// The record each run leaves for the alert: its start when it began, and at exit "START STATUS SINCE WARNING".
const START = /^\d{1,12}\.\d{9}$/u;
const started = () => readFileSync(join(state(), "run-started"), "utf8").trim();
const outcome = () => (existsSync(join(state(), "run-outcome"))
  ? readFileSync(join(state(), "run-outcome"), "utf8") : null);
// The refusal for a run whose manifest lists no secrets file.
const notCopied = (run: string) => `The server's secrets were not copied in run ${run}. Name another run.\n`;
function expectRefused(result: Run, message: RegExp) {
  expect(result.status).not.toBe(0);
  expect(result.stderr).toMatch(message);
  expect(s3.objects.size).toBe(0);
  expect(existsSync(join(state(), "last-success"))).toBe(false);
}
// A failure of the secrets part fails the run but keeps that day's database copy (owner decision 508). The run uploaded
// its database copy and a manifest without a secrets line, wrote the success stamp and the outcome the alert reads
// (status 4, and the start of the series of such runs it belongs to: its own unless given), first named the problem,
// then ended with status 4 and a last line saying both; that run's database copy restores, and unlocking its secrets
// is refused.
async function expectDatabaseKeptWithoutSecrets(result: Run, epoch: string, run: string, reason: string,
  since?: string) {
  expect(result.status).toBe(4);
  expect(result.stdout).toBe("");
  const locked = s3.objects.get(`daily/${run}/askrigor_living_evidence.pgdump.age`)!;
  expect(locked.toString("utf8")).toBe(STUB_HEADER + rot13(plain));
  expect([...s3.objects.keys()].filter((key) => key.startsWith(`daily/${run}/`)).sort())
    .toEqual([`daily/${run}/askrigor_living_evidence.pgdump.age`, `daily/${run}/manifest.txt`]);
  expect(manifestOf(run)).toBe([
    "askrigor-offsite-backup 1", `run ${run}`, `created ${run.slice(0, 13)}:${run.slice(13, 15)}:${run.slice(15, 17)}Z`,
    "pg_dump 17.6", `recipient ${RECIPIENT}`, ...EXCLUDED.map((table) => `excluded-table-data ${table}`),
    ...MANIFEST_FACTS,
    `file askrigor_living_evidence askrigor_living_evidence.pgdump.age ${locked.length} ${sha256(locked)}`, "",
  ].join("\n"));
  const lines = result.stderr.split("\n");
  expect(lines).toContain(`${reason[0]!.toUpperCase()}${reason.slice(1)}. The server's secrets are not copied in this `
    + "run; the database copy goes on.");
  expect(lines.at(-1)).toBe("");
  expect(lines.at(-2)).toBe(`Off-server locked copy ${run}: the database copy is uploaded and complete (1 database `
    + `file(s) of ${locked.length} bytes, and the manifest), but the server's secrets were NOT copied: ${reason}. The run `
    + "ends as failed (status 4); the alert files one issue while the secrets keep failing.");
  expect(readFileSync(join(state(), "last-success"), "utf8")).toBe(`${epoch}\n${run}\n`);
  expect(started()).toMatch(START);
  expect(outcome()).toBe(`${started()} 4 ${since ?? started()} -\n`);
  expect(existsSync(join(state(), "secrets-failed"))).toBe(false);
  expect(readFileSync(join(state(), "last-manifest.txt"), "utf8")).toBe(manifestOf(run));
  expectNothingStaged();
  expectNoSecrets(result.stdout, result.stderr);
  const restored = await restore(["restore", join(work, "cfg", "read"), join(work, "cfg", "identity"), run, "restore_check"]);
  expect(restored.stderr).toBe("");
  expect(restored.status).toBe(0);
  expect(restored.stdout).toMatch(new RegExp(`^Restored copy ${run} of askrigor_living_evidence into restore_check: `
    + `148 tables, latest migration 0057_research_save_lock_wait, and the ${EXCLUDED.length} tables left out of the copy are empty\\.\\n`, "u"));
  expect(readFileSync(join(work, "restored.bin"), "utf8")).toBe(plain);
  const unlocked = await restore(["restore-secrets", join(work, "cfg", "read"), join(work, "cfg", "identity"), run,
    join(work, "unlocked")]);
  expect(unlocked).toMatchObject({ status: 1, stdout: "", stderr: notCopied(run) });
  expect(existsSync(join(work, "unlocked"))).toBe(false);
  expect(readdirSync(join(work, "tmp"))).toEqual([]);
  expectNoSecrets(restored.stdout, restored.stderr, unlocked.stdout, unlocked.stderr);
}

describe("the daily locked copy", () => {
  it("streams the dump stand-in through the age stand-in, uploads it, the locked secrets and the manifest with real curl and the write key",
    { timeout: 60_000 }, async () => {
      const result = await backup({ FAKE_EPOCH: "1797131402" });
      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
      const run = "2026-12-13T031002Z";
      // Every request was signed by the write key: the data first, then the server's secrets, and the manifest last.
      const locked = s3.objects.get(`daily/${run}/askrigor_living_evidence.pgdump.age`)!;
      const secrets = s3.objects.get(`daily/${run}/${SECRETS}`)!;
      expect(s3.requests).toEqual([
        { method: "PUT", path: `/${BUCKET}/daily/${run}/askrigor_living_evidence.pgdump.age`, problem: null,
          payloadHash: sha256(locked) },
        { method: "PUT", path: `/${BUCKET}/daily/${run}/${SECRETS}`, problem: null, payloadHash: sha256(secrets) },
        { method: "PUT", path: `/${BUCKET}/daily/${run}/manifest.txt`, problem: null,
          payloadHash: sha256(manifestOf(run)) },
      ]);
      // The journal line gives the copy's size and how many secret files went with it.
      expect(result.stdout).toBe(`Off-server locked copy ${run} uploaded: 1 database file(s) of ${locked.length} bytes, `
        + `the server's secrets (${SECRET_COUNT} files) and the manifest.\n`);
      expect(locked.toString("utf8")).toBe("age-encryption.org/v1 synthetic stub\n" + rot13(plain));
      expect(locked.toString("utf8")).not.toContain(SENTINEL);
      expect(manifestOf(run)).toBe([
        "askrigor-offsite-backup 1", `run ${run}`, "created 2026-12-13T03:10:02Z", "pg_dump 17.6", `recipient ${RECIPIENT}`,
        ...EXCLUDED.map((table) => `excluded-table-data ${table}`), ...MANIFEST_FACTS,
        `secrets ${SECRETS} ${secrets.length} ${sha256(secrets)} ${SECRET_COUNT}`,
        `file askrigor_living_evidence askrigor_living_evidence.pgdump.age ${locked.length} ${sha256(locked)}`, "",
      ].join("\n"));
      // tar is given the listed paths, relative to the root, one by one: never a directory or a pattern.
      expect(argv()).toContain("tar --create --file=- --format=ustar --numeric-owner --no-recursion --hard-dereference "
        + `--directory=${secretRoot()} -- ${SECRET_FILES.map((file) => file.slice(1)).join(" ")}\n`);
      expect(secrets.subarray(0, STUB_HEADER.length).toString("latin1")).toBe(STUB_HEADER);
      expect(readFileSync(join(state(), "last-success"), "utf8")).toBe(`1797131402\n${run}\n`);
      expect(readFileSync(join(state(), "last-manifest.txt"), "utf8")).toBe(manifestOf(run));
      // The outcome the alert reads: this run's start, status 0, no series of runs without secrets, no new warning.
      expect(started()).toMatch(START);
      expect(outcome()).toBe(`${started()} 0 - -\n`);
      // One custom-format dump of the whole database, leaving out every documented log's rows.
      expect(readFileSync(join(work, "pg_dump.args"), "utf8").trim().split("\n")).toEqual([
        "--no-password", "--format=custom", "--dbname=askrigor_living_evidence", "--lock-wait-timeout=30s",
        "--no-unlogged-table-data", ...EXCLUDED.map((table) => `--exclude-table-data=${table}`),
      ]);
      expect(argv()).toContain(`age --encrypt --recipients-file ${join(work, "cfg", "recipient")} --output `);
      // Refused and dropped connections are retried too, not only busy answers.
      expect(argv()).toMatch(/^curl .* --retry 4 --retry-delay 15 --retry-all-errors --upload-file /mu);
      expectNothingStaged();
      expectNoSecrets(result.stdout, result.stderr);
    });

  it("removes a crashed run's staging files and adds a new copy on every rerun", { timeout: 60_000 }, async () => {
    mkdirSync(join(state(), "staging"), { recursive: true, mode: 0o700 });
    chmodSync(state(), 0o700);
    writeFileSync(join(state(), "staging", "askrigor_living_evidence.pgdump.age"), "half-written synthetic copy");
    expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
    expect((await backup({ FAKE_EPOCH: "1797217802" })).status).toBe(0);
    expect(runs()).toEqual(["2026-12-13T031002Z", "2026-12-14T031002Z"]);
    expect(readFileSync(join(state(), "last-success"), "utf8")).toBe("1797217802\n2026-12-14T031002Z\n");
    expectNothingStaged();
  });

  it("leaves out planner statistics when the database's pg_dump is 18 or newer", { timeout: 60_000 }, async () => {
    const result = await backup({ FAKE_EPOCH: "1797131402", PG_DUMP_VERSION: "18.1" });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(readFileSync(join(work, "pg_dump.args"), "utf8").trim().split("\n")).toEqual([
      "--no-password", "--format=custom", "--dbname=askrigor_living_evidence", "--lock-wait-timeout=30s",
      "--no-unlogged-table-data", ...EXCLUDED.map((table) => `--exclude-table-data=${table}`), "--no-statistics",
    ]);
    expect(manifestOf("2026-12-13T031002Z")).toContain("\npg_dump 18.1\n");
  });

  it("stops before uploading a copy larger than one PUT may carry, 5,000,000,000 bytes", { timeout: 60_000 }, async () => {
    const over = await backup({ FAKE_EPOCH: "1797131402", STAT_SIZE: "5000000001" });
    expect(over.status).toBe(1);
    expect(over.stderr).toBe("The locked dump of askrigor_living_evidence exceeds the 5,000,000,000-byte single-upload "
      + "limit. Nothing was uploaded.\n");
    expect(s3.requests).toEqual([]);
    expect(existsSync(join(state(), "last-success"))).toBe(false);
    expectNothingStaged();
    const at = await backup({ FAKE_EPOCH: "1797131403", STAT_SIZE: "5000000000" });
    // Uploaded, with the warning for passing half the limit.
    expect(at.status).toBe(3);
    expect(manifestOf("2026-12-13T031003Z"))
      .toMatch(/^file askrigor_living_evidence askrigor_living_evidence\.pgdump\.age 5000000000 [0-9a-f]{64}$/mu);
  });

  it("accepts a curl that reports 7.87.0 or newer (the signing here is by this computer's own curl)", { timeout: 60_000 }, async () => {
    expect((await backup({ FAKE_EPOCH: "1797131402", CURL_VERSION: "7.87.0" })).status).toBe(0);
    expect((await backup({ FAKE_EPOCH: "1797217802", CURL_VERSION: "8.11.1" })).status).toBe(0);
    expect(runs()).toEqual(["2026-12-13T031002Z", "2026-12-14T031002Z"]);
  });

  it("uploads nothing and keeps the last success when the dump, the readback, the leave-out check or age fails",
    { timeout: 60_000 }, async () => {
      expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
      const before = readFileSync(join(state(), "last-success"), "utf8");
      writeFileSync(join(work, "leaky-toc.txt"), TOC + "6290; 0 23475 TABLE DATA living_evidence research_full_call_log askrigor_migrator\n");
      // Owner decision 508, 4b: rows of Gemini's sign-in links fail the run as well.
      writeFileSync(join(work, "gemini-toc.txt"), TOC + "6295; 0 23710 TABLE DATA living_evidence gemini_oauth_store askrigor_migrator\n");
      writeFileSync(join(work, "marks-toc.txt"), TOC + "6296; 0 23711 TABLE DATA living_evidence dossier_privacy_marks askrigor_migrator\n");
      for (const table of ["dossier_reader_pair", "dossier_reader_job", "atlas_research_request_spent", "atlas_research_request_submissions", "held_youtube_findings"]) {
        writeFileSync(join(work, table + "-toc.txt"), TOC + `6297; 0 23712 TABLE DATA living_evidence ${table} askrigor_migrator\n`);
      }
      writeFileSync(join(work, "empty-toc.txt"), TOC.split("\n").filter((line) => !line.includes("TABLE DATA")).join("\n"));
      // PostgreSQL 18's statistics entries, here for an index on a left-out log: the entry names the index, not the log.
      writeFileSync(join(work, "statistics-toc.txt"),
        TOC + "6301; 0 0 STATISTICS DATA living_evidence research_error_log_created_at_idx \n");
      const cases: Array<[NodeJS.ProcessEnv, RegExp]> = [
        ...["dossier_reader_pair", "dossier_reader_job", "atlas_research_request_spent", "atlas_research_request_submissions", "held_youtube_findings"].map((table): [NodeJS.ProcessEnv, RegExp] =>
          [{ TOC: join(work, table + "-toc.txt") }, /Nothing was uploaded\./u]),
        [{ FAIL: "dump" }, /locked dump of askrigor_living_evidence failed \(dump 1, .*\)\. Nothing was uploaded\./u],
        [{ FAIL: "age" }, /locked dump of askrigor_living_evidence failed \(.*, age 1, .*\)\. Nothing was uploaded\./u],
        [{ FAIL: "toc" }, /locked dump of askrigor_living_evidence failed \(.*, readback 1\)\. Nothing was uploaded\./u],
        // The reader read everything and then failed, so only its own status shows the failure.
        [{ FAIL: "toc-late" },
          /locked dump of askrigor_living_evidence failed \(dump 0, copy 0, age 0, readback 1\)\. Nothing was uploaded\./u],
        [{ TOC: join(work, "statistics-toc.txt") },
          /held planner statistics, which can repeat values of the tables that stay out of the copy/u],
        [{ TOC: join(work, "leaky-toc.txt") }, /held rows of a table that stays out of the copy/u],
        [{ TOC: join(work, "gemini-toc.txt") }, /held rows of a table that stays out of the copy/u],
        [{ TOC: join(work, "marks-toc.txt") }, /held rows of a table that stays out of the copy/u],
        [{ TOC: join(work, "empty-toc.txt") }, /holds no table data/u],
      ];
      for (const [index, [extra, message]] of cases.entries()) {
        s3.requests.length = 0;
        const result = await backup({ FAKE_EPOCH: String(1797217802 + index), ...extra });
        expect(result.status, JSON.stringify(extra)).toBe(1);
        expect(result.stderr).toMatch(message);
        expect(s3.requests).toEqual([]);
        expect(readFileSync(join(state(), "last-success"), "utf8")).toBe(before);
        expectNothingStaged();
        expectNoSecrets(result.stdout, result.stderr);
      }
      expect(runs()).toEqual(["2026-12-13T031002Z"]);
    });

  it("leaves a run without its manifest, and no success, when the bucket refuses an upload", { timeout: 60_000 },
    async () => {
      s3.refuse("PUT", /\.pgdump\.age$/u, 403);
      const refusedData = await backup({ FAKE_EPOCH: "1797131402" });
      expect(refusedData.status).toBe(1);
      expect(refusedData.stderr).toBe("Uploading askrigor_living_evidence.pgdump.age failed (curl exit 0, HTTP status 403). "
        + "The run is incomplete without its manifest.\n");
      s3.refuse("PUT", /manifest\.txt$/u, 403);
      const refusedManifest = await backup({ FAKE_EPOCH: "1797217802" });
      expect(refusedManifest.status).toBe(1);
      expect(refusedManifest.stderr).toMatch(/Uploading manifest\.txt failed \(curl exit 0, HTTP status 403\)/u);
      expect([...s3.objects.keys()].filter((key) => key.endsWith("manifest.txt"))).toEqual([]);
      expect(existsSync(join(state(), "last-success"))).toBe(false);
      expectNothingStaged();
      expectNoSecrets(refusedData.stderr, refusedManifest.stderr);
    });

  it("keeps the day's database copy and uploads its manifest without a secrets line when the secrets upload is refused, and the next run copies them",
    { timeout: 60_000 }, async () => {
      s3.refuse("PUT", /server-secrets\.tar\.age$/u, 403);
      const result = await backup({ FAKE_EPOCH: "1797131402" });
      const run = "2026-12-13T031002Z";
      // The database copy first, then the refused secrets file, and the manifest all the same: nothing was deleted.
      expect(s3.requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
        `PUT /${BUCKET}/daily/${run}/askrigor_living_evidence.pgdump.age`, `PUT /${BUCKET}/daily/${run}/${SECRETS}`,
        `PUT /${BUCKET}/daily/${run}/manifest.txt`]);
      expect(result.stderr.split("\n")[0]).toBe(`Uploading ${SECRETS} failed (curl exit 0, HTTP status 403). The `
        + "server's secrets are not copied in this run; the database copy goes on.");
      await expectDatabaseKeptWithoutSecrets(result, "1797131402", run,
        `uploading ${SECRETS} failed (curl exit 0, HTTP status 403)`);
      // The restore lists the run: its manifest is there.
      expect(await restore(["list", join(work, "cfg", "read")])).toMatchObject({ status: 0, stdout: `${run}\n`, stderr: "" });
      // The next run copies the secrets again, and its outcome says so.
      const next = await backup({ FAKE_EPOCH: "1797217802" });
      expect(next).toMatchObject({ status: 0, stderr: "" });
      expect(manifestOf("2026-12-14T031002Z")).toMatch(new RegExp(String.raw`^secrets server-secrets\.tar\.age \d+ [0-9a-f]{64} ${SECRET_COUNT}$`, "mu"));
      expect(outcome()).toBe(`${started()} 0 - -\n`);
    });

  it("keeps the day's database copy when archiving the secrets fails, removing the partly written secrets file first",
    { timeout: 60_000 }, async () => {
      const result = await backup({ FAKE_EPOCH: "1797131402", FAIL: "tar", LIST_STAGING: "1" });
      expect(result.stderr.split("\n").slice(0, 2)).toEqual(["tar: synthetic failure", "The locked copy of the server's "
        + "secrets failed (archive 2, age 0). The server's secrets are not copied in this run; the database copy goes on."]);
      // Each upload: the age stand-in wrote a secrets file before tar's failure showed, and it is gone before any upload.
      const staged = readFileSync(join(work, "staging.log"), "utf8").trim().split("\n");
      expect(staged).toEqual(["askrigor_living_evidence.pgdump.age", "askrigor_living_evidence.pgdump.age manifest.txt"]);
      expect(s3.requests.map(({ path }) => path.split("/").at(-1))).toEqual(["askrigor_living_evidence.pgdump.age",
        "manifest.txt"]);
      await expectDatabaseKeptWithoutSecrets(result, "1797131402", "2026-12-13T031002Z",
        "the locked copy of the server's secrets failed (archive 2, age 0)");
    });

  it("keeps the day's database copy when a listed secret file goes missing while the dump runs",
    { timeout: 60_000 }, async () => {
      const result = await backup({ FAKE_EPOCH: "1797131402",
        REMOVE_DURING_DUMP: join(secretRoot(), "opt/askrigor/secrets/living-evidence-reader-password") });
      // The check just before archiving finds it, after the dump; tar never runs.
      expect(argv()).toContain("pg_dump --no-password");
      expect(argv()).not.toMatch(/^tar /mu);
      await expectDatabaseKeptWithoutSecrets(result, "1797131402", "2026-12-13T031002Z",
        "the server's secret file /opt/askrigor/secrets/living-evidence-reader-password is missing or cannot be reached");
    });

  // The server's secret files (owner decision 508, 3c): each must be there, a regular file, not a link, root's own. A
  // problem found before the dump skips the secrets and keeps the day's database copy (owner decision 508).
  const secretProblems: Array<[string, () => NodeJS.ProcessEnv | void, string]> = [
    ["a listed secret file is missing", () => {
      rmSync(join(secretRoot(), "opt/askrigor/secrets/research-review-password"));
    }, "/opt/askrigor/secrets/research-review-password is missing or cannot be reached"],
    ["a listed secret file is a link", () => {
      writeFileSync(join(work, "cfg", "runtime.env.elsewhere"), "synthetic elsewhere\n", { mode: 0o600 });
      rmSync(join(secretRoot(), "opt/askrigor/runtime.env"));
      symlinkSync(join(work, "cfg", "runtime.env.elsewhere"), join(secretRoot(), "opt/askrigor/runtime.env"));
    }, "/opt/askrigor/runtime.env is a link"],
    ["a listed secret file is a directory", () => {
      rmSync(join(secretRoot(), "opt/askrigor/secrets/evidence-gap-intake-password"));
      mkdirSync(join(secretRoot(), "opt/askrigor/secrets/evidence-gap-intake-password"), { mode: 0o700 });
    }, "/opt/askrigor/secrets/evidence-gap-intake-password is not a regular file"],
    ["another user owns a listed secret file (as the stat stand-in reports it)", () => ({
      STAT_FOREIGN: join(secretRoot(), "opt/askrigor/secrets/research-access-password") }),
      "/opt/askrigor/secrets/research-access-password is not owned by root"],
    // One byte over the most the restore takes for one file.
    ["a listed secret file is larger than the restore takes", () => {
      rmSync(join(secretRoot(), "opt/askrigor/secrets/research-review-password"));
      writeFileSync(join(secretRoot(), "opt/askrigor/secrets/research-review-password"), "z".repeat(1048577),
        { mode: 0o440 });
    }, "/opt/askrigor/secrets/research-review-password is larger than 1048576 bytes"],
  ];
  it.each(secretProblems)("keeps the day's database copy, copies no secrets and ends with status 4 when %s",
    { timeout: 60_000 }, async (_, change, problem) => {
      const result = await backup({ FAKE_EPOCH: "1797131402", ...(change() ?? {}) });
      expect(argv()).toContain("pg_dump --no-password");
      expect(argv()).not.toMatch(/^tar /mu);
      // Named once, before the dump, not again before archiving.
      expect(result.stderr.match(/secrets are not copied in this run/gu)).toHaveLength(1);
      await expectDatabaseKeptWithoutSecrets(result, "1797131402", "2026-12-13T031002Z", `the server's secret file ${problem}`);
    });

  it("holds each secret file to the same limit as the restore, by the same number in both scripts", () => {
    const limitOf = (file: string) => {
      const found = /^secret_file_limit=(\d+)$/mu.exec(readFileSync(file, "utf8"));
      if (found === null) throw new Error(`no secret_file_limit in ${file}`);
      return Number(found[1]);
    };
    expect(limitOf(BACKUP)).toBe(1048576);
    expect(limitOf(RESTORE)).toBe(limitOf(BACKUP));
  });

  it("gives the upload of the server's secrets its own 600-second limit, and counts a timeout there as a secrets problem",
    { timeout: 60_000 }, async () => {
      expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
      const uploads = argv().split("\n").filter((line) => line.startsWith("curl --disable") && line.includes("--upload-file"));
      expect(uploads).toHaveLength(3);
      for (const line of uploads) {
        expect(line.includes(" --max-time 600 --retry-max-time 600 "), line).toBe(line.includes(`/${SECRETS} `));
      }
      // curl's exit status 28 is its time limit.
      const first = started();
      const result = await backup({ FAKE_EPOCH: "1797217802", CURL_SECRETS_EXIT: "28" });
      expect(started()).not.toBe(first);
      await expectDatabaseKeptWithoutSecrets(result, "1797217802", "2026-12-14T031002Z",
        `uploading ${SECRETS} failed (curl exit 28, HTTP status none)`);
    });

  it("keeps the day's database copy, and uploads no secrets, when the locked secrets file's size or SHA-256 cannot be read",
    { timeout: 60_000 }, async () => {
      const reason = "the size or SHA-256 of the locked file of the server's secrets could not be read";
      const uploaded = () => s3.requests.map(({ path }) => path.split("/").at(-1));
      const unreadSize = await backup({ FAKE_EPOCH: "1797131402", STAT_FAIL_SECRETS: "1" });
      expect(uploaded()).toEqual(["askrigor_living_evidence.pgdump.age", "manifest.txt"]);
      await expectDatabaseKeptWithoutSecrets(unreadSize, "1797131402", "2026-12-13T031002Z", reason);
      const series = started();
      // sha256sum fails on that file alone.
      writeFileSync(join(work, "bin", "sha256sum"), `#!/bin/sh\ncase "$*" in */${SECRETS}) echo "sha256sum: synthetic `
        + `failure" >&2; exit 1 ;; esac\nexec ${toolPath("sha256sum")} "$@"\n`, { mode: 0o700 });
      s3.requests.length = 0;
      const unreadSha = await backup({ FAKE_EPOCH: "1797217802" });
      expect(uploaded()).toEqual(["askrigor_living_evidence.pgdump.age", "manifest.txt"]);
      await expectDatabaseKeptWithoutSecrets(unreadSha, "1797217802", "2026-12-14T031002Z", reason, series);
    });

  it("records each run's start, and its outcome at exit: a stopped run's status, and nothing for a killed one",
    { timeout: 60_000 }, async () => {
      // A run started apart from this process's group, whose dump hangs until the test sends the whole group a signal.
      const stopped = async (epoch: string, signal: NodeJS.Signals) => {
        writeFileSync(join(work, "argv.log"), "");
        const child = spawn("bash", [BACKUP], { env: environment({ FAKE_EPOCH: epoch, HANG_DUMP: "1" }), stdio: "ignore",
          detached: true });
        const closed = new Promise<number | null>((resolve) => { child.on("close", (code) => resolve(code)); });
        await until(() => argv().includes("pg_dump --no-password"));
        process.kill(-child.pid!, signal);
        return closed;
      };
      expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
      const first = started();
      expect(outcome()).toBe(`${first} 0 - -\n`);
      // Stopped, as systemd stops it at its time limit (SIGTERM): the outcome gives status 143, and staging is removed.
      expect(await stopped("1797217802", "SIGTERM")).toBe(143);
      const terminated = started();
      expect(terminated).not.toBe(first);
      expect(outcome()).toBe(`${terminated} 143 - -\n`);
      expectNothingStaged();
      // Killed (SIGKILL, or the power going): a start with no outcome of its own.
      expect(await stopped("1797304202", "SIGKILL")).toBeNull();
      expect(started()).toMatch(START);
      expect(started()).not.toBe(terminated);
      expect(outcome()).toBe(`${terminated} 143 - -\n`);
    });

  it("records, for each run whose secrets were not copied, the start of the series of such runs it belongs to",
    { timeout: 60_000 }, async () => {
      const review = join(secretRoot(), "opt/askrigor/secrets/research-review-password");
      const kept = readFileSync(review);
      const day = (n: number) => String(1797131402 + n * 86_400);
      rmSync(review);
      expect((await backup({ FAKE_EPOCH: day(0) })).status).toBe(4);
      const series = started();
      expect(outcome()).toBe(`${series} 4 ${series} -\n`);
      expect((await backup({ FAKE_EPOCH: day(1) })).status).toBe(4);
      expect(outcome()).toBe(`${started()} 4 ${series} -\n`);
      // A run that copies the secrets again ends the series.
      writeFileSync(review, kept, { mode: 0o440 });
      expect((await backup({ FAKE_EPOCH: day(2) })).status).toBe(0);
      rmSync(review);
      expect((await backup({ FAKE_EPOCH: day(3) })).status).toBe(4);
      expect(outcome()).toBe(`${started()} 4 ${started()} -\n`);
      // So does any other run that ends with an outcome: a failed run in between starts a new series too.
      expect((await backup({ FAKE_EPOCH: day(4), FAIL: "dump" })).status).toBe(1);
      expect(outcome()).toBe(`${started()} 1 - -\n`);
      expect((await backup({ FAKE_EPOCH: day(5) })).status).toBe(4);
      expect(outcome()).toBe(`${started()} 4 ${started()} -\n`);
    });

  it("locks exactly the listed files into the secrets archive, and never a file beside them such as the storage key",
    { timeout: 60_000 }, async () => {
      const result = await backup({ FAKE_EPOCH: "1797131402" });
      expect(result.status).toBe(0);
      const locked = s3.objects.get(`daily/2026-12-13T031002Z/${SECRETS}`)!;
      expect(locked.subarray(0, STUB_HEADER.length).toString("latin1")).toBe(STUB_HEADER);
      // Undo the stand-in's lock, then read the archive with the real tar.
      const archive = rot13Bytes(locked.subarray(STUB_HEADER.length));
      const listing = spawnSync(real.tar, ["--list", "--file=-"], { input: archive });
      expect(listing.status).toBe(0);
      expect(listing.stdout.toString("utf8").trim().split("\n")).toEqual(SECRET_FILES.map((file) => file.slice(1)));
      for (const file of SECRET_FILES) {
        const extracted = spawnSync(real.tar, ["--extract", "--to-stdout", "--file=-", "--", file.slice(1)], { input: archive });
        expect(extracted.stdout.toString("utf8"), file).toBe(SECRET_CONTENT[file]);
      }
      const plainArchive = archive.toString("latin1");
      for (const value of LISTED_VALUES) expect(plainArchive).toContain(value);
      for (const value of UNLISTED_VALUES) expect(plainArchive).not.toContain(value);
      expectNothingStaged();
      expectNoSecrets(result.stdout, result.stderr);
    });

  it("counts no upload whose answer broke off, though the bucket stored it, and the next run uploads again",
    { timeout: 60_000 }, async () => {
      // The bucket stores the manifest and answers 200, but the connection drops before the answer ends. curl then exits
      // with a number other than 0, and which one depends on its version (18 with curl 8.5, 56 with curl 8.18), so the
      // number is not pinned.
      s3.cut("PUT", /manifest\.txt$/u, 0);
      const cut = await backup({ FAKE_EPOCH: "1797131402", CURL_NO_RETRY: "1" });
      expect(cut.status).toBe(1);
      expect(cut.stderr).toMatch(
        /^Uploading manifest\.txt failed \(curl exit [1-9]\d*, HTTP status 200\)\. The run is incomplete without its manifest\.\n$/u,
      );
      expect(existsSync(join(state(), "last-success"))).toBe(false);
      // The lost answer still left a stored version.
      expect(s3.objects.has("daily/2026-12-13T031002Z/manifest.txt")).toBe(true);
      expectNothingStaged();
      const next = await backup({ FAKE_EPOCH: "1797131462" });
      expect(next.status).toBe(0);
      expect(readFileSync(join(state(), "last-success"), "utf8")).toBe("1797131462\n2026-12-13T031102Z\n");
      expect(runs()).toEqual(["2026-12-13T031002Z", "2026-12-13T031102Z"]);
    });

  it("stops a staging file at its limit while it is written: the locked dump, and the table of contents",
    { timeout: 60_000 }, async () => {
      // 100 KiB above the 1 GiB reserve: enough for the 4,096-byte estimate, too little for this ~240 kB stand-in copy.
      const capped = await backup({ FAKE_EPOCH: "1797131402", DF_AVAILABLE_KB: String(1048576 + 100) });
      expect(capped.status).toBe(1);
      // The shell may first report the stand-in's tr stopped by SIGXFSZ ("File size limit exceeded").
      expect(capped.stderr.split("\n").at(-2) + "\n").toBe("The locked dump of askrigor_living_evidence reached the 102400-byte limit for its staging "
        + "file (the smaller of the single-upload limit and the free space less the 1 GiB reserve) and was stopped. "
        + "Nothing was uploaded.\n");
      expect(s3.requests).toEqual([]);
      expectNothingStaged();
      // A table-of-contents listing past 16 MiB stops its reader, and with it the run.
      writeFileSync(join(work, "huge-toc.txt"), TOC + "; ".padEnd(16 * 1024 * 1024, "x") + "\n");
      const toc = await backup({ FAKE_EPOCH: "1797131403", TOC: join(work, "huge-toc.txt") });
      expect(toc.status).toBe(1);
      expect(toc.stderr).toMatch(/^The locked dump of askrigor_living_evidence failed \(.*readback 153\)\. Nothing was uploaded\.$/mu);
      expect(s3.requests).toEqual([]);
      expectNothingStaged();
    });

  it("removes what a killed run left in staging before any other check can stop the next run", { timeout: 60_000 },
    async () => {
      mkdirSync(join(state(), "staging"), { recursive: true, mode: 0o700 });
      writeFileSync(join(state(), "staging", "askrigor_living_evidence.pgdump.age"), "left by a killed run");
      chmodSync(join(work, "cfg", "offsite-backup-s3"), 0o644);
      const result = await backup({ FAKE_EPOCH: "1797131402" });
      expect(result).toMatchObject({ status: 1,
        stderr: "The storage credential file must be a root-owned regular file with mode 0600.\n" });
      expect(existsSync(join(state(), "staging"))).toBe(false);
    });

  it("never reuses a run name: waits for the clock to pass the last one, and otherwise refuses before the dump",
    { timeout: 60_000 }, async () => {
      expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
      expect(readFileSync(join(state(), "last-run"), "utf8")).toBe("2026-12-13T031002Z\n");
      const before = readFileSync(join(state(), "last-success"), "utf8");
      const refusedFor = (clock: string) => `This run's name, ${clock}, is not later than the last run's, `
        + "2026-12-13T031002Z: the clock is behind. A run name must never repeat. Nothing was uploaded.\n";
      // The same second again, and a clock stepped back: five one-second waits, then a refusal before any dump.
      for (const [epoch, name] of [["1797131402", "2026-12-13T031002Z"], ["1797131302", "2026-12-13T030822Z"]] as const) {
        s3.requests.length = 0;
        writeFileSync(join(work, "argv.log"), "");
        const again = await backup({ FAKE_EPOCH: epoch });
        expect(again).toMatchObject({ status: 1, stderr: refusedFor(name) });
        expect(argv().match(/^sleep 1$/gmu)).toHaveLength(5);
        expect(argv()).not.toContain("pg_dump --no-password");
        expect(s3.requests).toEqual([]);
        expect(readFileSync(join(state(), "last-success"), "utf8")).toBe(before);
        expect(readFileSync(join(state(), "last-run"), "utf8")).toBe("2026-12-13T031002Z\n");
        expectNothingStaged();
      }
      // A clock that moves on: one wait, then the next second's name.
      writeFileSync(join(work, "clock"), "1797131402");
      writeFileSync(join(work, "bin", "date"), '#!/bin/sh\nif [ "$*" = "-u +%s" ]; then n=$(cat "$WORK/clock"); '
        + 'echo "$n"; echo $((n + 1)) > "$WORK/clock"; exit 0; fi\nexec "$REAL_DATE" "$@"\n', { mode: 0o700 });
      writeFileSync(join(work, "argv.log"), "");
      expect(await backup()).toMatchObject({ status: 0, stderr: "" });
      expect(argv().match(/^sleep 1$/gmu)).toHaveLength(1);
      expect(runs()).toEqual(["2026-12-13T031002Z", "2026-12-13T031003Z"]);
      expect(readFileSync(join(state(), "last-run"), "utf8")).toBe("2026-12-13T031003Z\n");
      // A record that cannot be read could let a name repeat: refused.
      writeFileSync(join(state(), "last-run"), "yesterday\n");
      expect((await backup({ FAKE_EPOCH: "1797217802" })).stderr).toBe("The record of the last run's name is unreadable, so "
        + "a new name could repeat it. Nothing was uploaded.\n");
    });

  it("warns once, after uploading, when a copy passes half the upload limit or free space falls under twice the need",
    { timeout: 60_000 }, async () => {
    const warnings = () => (existsSync(join(state(), "warnings")) ? readFileSync(join(state(), "warnings"), "utf8") : null);
    const half = "Warning: this copy is 2500000001 bytes, past half the 5,000,000,000-byte single-upload limit.\n";
    // 1,500,000 KiB free against 4,096 database bytes plus the 1 GiB reserve: enough, but under twice that.
    const low = "Warning: staging had 1536000000 bytes free, under twice the 1073745920 bytes a copy needs.\n";
    const first = await backup({ FAKE_EPOCH: "1797131402", STAT_SIZE: "2500000001" });
    expect(first.status).toBe(3);
    expect(first.stderr).toBe(half);
    expect(first.stdout).toBe("Off-server locked copy 2026-12-13T031002Z uploaded: 1 database file(s) of 2500000001 "
      + `bytes, the server's secrets (${SECRET_COUNT} files) and the manifest.\n`);
    expect(readFileSync(join(state(), "last-success"), "utf8")).toBe("1797131402\n2026-12-13T031002Z\n");
    // The active warnings, and the run's outcome, which says it raised a new one.
    expect(warnings()).toBe("size\n");
    expect(outcome()).toBe(`${started()} 3 - warning\n`);
    // The same warning again: in the journal, but the run succeeds, so no second issue.
    const again = await backup({ FAKE_EPOCH: "1797217802", STAT_SIZE: "2500000001" });
    expect(again).toMatchObject({ status: 0, stderr: half });
    expect(warnings()).toBe("size\n");
    expect(outcome()).toBe(`${started()} 0 - -\n`);
    const disk = await backup({ FAKE_EPOCH: "1797304202", STAT_SIZE: "2500000001", DF_AVAILABLE_KB: "1500000" });
    expect(disk).toMatchObject({ status: 3, stderr: half + low });
    expect(warnings()).toBe("size\ndisk\n");
    expect(outcome()).toBe(`${started()} 3 - warning\n`);
    const clear = await backup({ FAKE_EPOCH: "1797390602" });
    expect(clear).toMatchObject({ status: 0, stderr: "" });
    expect(warnings()).toBeNull();
    // A run whose secrets were not copied and that raises a new warning ends with status 4, and its outcome names both.
    rmSync(join(secretRoot(), "opt/askrigor/runtime.env"));
    const both = await backup({ FAKE_EPOCH: "1797477002", STAT_SIZE: "2500000001" });
    expect(both.status).toBe(4);
    expect(outcome()).toBe(`${started()} 4 ${started()} warning\n`);
    expect(runs()).toEqual(["2026-12-13T031002Z", "2026-12-14T031002Z", "2026-12-15T031002Z", "2026-12-16T031002Z",
      "2026-12-17T031002Z"]);
    expectNothingStaged();
  });

  it("waits, 30 tries 30 s apart (sleep stubbed), for a database stand-in that refuses its first connections", { timeout: 60_000 }, async () => {
    const waited = await backup({ FAKE_EPOCH: "1797131402", DB_READY_AFTER: "2" });
    expect(waited.stderr).toBe("");
    expect(waited.status).toBe(0);
    expect(argv().match(/^sleep 30$/gmu)).toHaveLength(2);
    rmSync(join(work, "connections"));
    writeFileSync(join(work, "argv.log"), "");
    s3.requests.length = 0;
    const gaveUp = await backup({ FAKE_EPOCH: "1797217802", DB_READY_AFTER: "100" });
    expect(gaveUp.status).toBe(1);
    expect(gaveUp.stderr).toBe("The database did not accept connections within 15 minutes. Nothing was uploaded.\n");
    expect(argv().match(/^sleep 30$/gmu)).toHaveLength(29);
    expect(s3.requests).toEqual([]);
    expectNothingStaged();
  });

  it("checks the free space df reports (a stand-in here) before it dumps anything", { timeout: 60_000 }, async () => {
    expectRefused(await backup({ LOW_DISK: "yes" }), /insufficient free space for staging and its 1 GiB reserve/u);
    expect(existsSync(join(work, "pg_dump.args"))).toBe(false);
    expectRefused(await backup({ DB_SIZE: String(2 ** 60) }), /insufficient free space/u);
  });

  it("refuses a second run while one holds the lock", { timeout: 60_000 }, async () => {
    mkdirSync(state(), { mode: 0o700 });
    const holder = spawn("flock", [state(), "sleep", "30"], { stdio: "ignore", detached: true });
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));
      expectRefused(await backup(), /Another off-server backup is already running/u);
    } finally { process.kill(-holder.pid!, "SIGTERM"); }
  });

  const configurations: Array<[string, () => NodeJS.ProcessEnv | void, RegExp]> = [
    ["not run as root", () => ({ ASKRIGOR_OFFSITE_BACKUP_TEST_OWNER_UID: String((process.getuid?.() ?? 0) + 1) }),
      /must run as root/u],
    ["a curl older than 7.87", () => ({ CURL_VERSION: "7.86.0" }), /needs curl 7\.87 or newer to sign its uploads/u],
    ["a missing recipient file", () => { rmSync(join(work, "cfg", "recipient")); }, /recipient file must be a root-owned/u],
    ["a recipient file others can read", () => { chmodSync(join(work, "cfg", "recipient"), 0o644); },
      /recipient file must be a root-owned regular file with mode 0600/u],
    ["a recipient file that is a link", () => {
      writeFileSync(join(work, "cfg", "elsewhere"), RECIPIENT + "\n", { mode: 0o600 });
      rmSync(join(work, "cfg", "recipient"));
      symlinkSync(join(work, "cfg", "elsewhere"), join(work, "cfg", "recipient"));
    }, /recipient file must be/u],
    ["a private identity on the server", () => {
      writeFileSync(join(work, "cfg", "recipient"), "AGE-SECRET-KEY-1SYNTHETICSTANDINONLY\n", { mode: 0o600 });
    }, /holds a private age identity\. Remove it from this server/u],
    ["something other than an age public key", () => {
      writeFileSync(join(work, "cfg", "recipient"), "ssh-ed25519 AAAAsynthetic\n", { mode: 0o600 });
    }, /may hold only age public keys/u],
    ["no recipient at all", () => { writeFileSync(join(work, "cfg", "recipient"), "# none yet\n", { mode: 0o600 }); },
      /holds no age public key/u],
    ["a credential source others can read", () => { chmodSync(join(work, "cfg", "offsite-backup-s3"), 0o640); },
      /storage credential file must be a root-owned regular file with mode 0600/u],
    ["no credential from systemd", () => ({ CREDENTIALS_DIRECTORY: "" }), /LoadCredential=/u],
    ["a plain-HTTP endpoint", () => {
      writeFileSync(join(work, "creds", "offsite-s3"),
        credentialFile(s3.port, WRITE_KEY).replace("https://", "http://"), { mode: 0o600 });
    }, /endpoint must be https:\/\/host with no path/u],
    ["an endpoint with a path", () => {
      writeFileSync(join(work, "creds", "offsite-s3"),
        credentialFile(s3.port, WRITE_KEY).replace(/(endpoint=\S+)/u, "$1/bucket"), { mode: 0o600 });
    }, /endpoint must be https/u],
    ["an unknown setting", () => {
      writeFileSync(join(work, "creds", "offsite-s3"), credentialFile(s3.port, WRITE_KEY) + "prefix=x\n", { mode: 0o600 });
    }, /has an unknown setting\.$/mu],
    ["a setting given twice", () => {
      writeFileSync(join(work, "creds", "offsite-s3"), credentialFile(s3.port, WRITE_KEY) + "region=eu-central-003\n",
        { mode: 0o600 });
    }, /sets region twice/u],
    ["a line that is not name=value", () => {
      writeFileSync(join(work, "creds", "offsite-s3"), credentialFile(s3.port, WRITE_KEY) + WRITE_KEY.secret + "\n",
        { mode: 0o600 });
    }, /not name=value/u],
    ["no secret", () => {
      writeFileSync(join(work, "creds", "offsite-s3"),
        credentialFile(s3.port, WRITE_KEY).replace(/secret_access_key=.*\n/u, ""), { mode: 0o600 });
    }, /storage secret is missing or malformed/u],
    ["a secret that could break out of curl's quoting", () => {
      writeFileSync(join(work, "creds", "offsite-s3"),
        credentialFile(s3.port, WRITE_KEY).replace(WRITE_KEY.secret, 'synthetic"\\injected-secret'), { mode: 0o600 });
    }, /storage secret is missing or malformed/u],
    ["a state directory that is a link", () => {
      mkdirSync(join(work, "real-state"), { mode: 0o700 });
      symlinkSync(join(work, "real-state"), state());
    }, /real, absolute state directory/u],
    ["a state directory others can enter", () => { mkdirSync(state(), { mode: 0o755 }); chmodSync(state(), 0o755); },
      /state directory must be root-owned, mode 0700/u],
    // The tests' own hook is refused outright; problems with the server's secret files are tested above.
    ["a secret root for the tests that is a link", () => {
      symlinkSync(secretRoot(), join(work, "root-link"));
      return { ASKRIGOR_OFFSITE_BACKUP_TEST_SECRET_ROOT: join(work, "root-link") };
    }, /^Expected a real, absolute directory as the tests' secret root\.$/mu],
  ];
  it.each(configurations)("refuses %s before touching the database or the bucket", async (_, change, message) => {
    const extra = change() ?? {};
    const result = await backup(extra);
    expectRefused(result, message);
    expect(argv()).not.toMatch(/^(?:docker|pg_dump|tar) |^curl (?!--version$)/mu);
    expectNoSecrets(result.stdout, result.stderr);
  });

  it.skipIf(process.getuid?.() === 0)("keeps the day's database copy and copies no secrets when it cannot read a listed secret file",
    { timeout: 60_000 }, async () => {
      chmodSync(join(secretRoot(), "opt/askrigor/runtime.env"), 0o000);
      const result = await backup({ FAKE_EPOCH: "1797131402" });
      expect(argv()).not.toMatch(/^tar /mu);
      await expectDatabaseKeptWithoutSecrets(result, "1797131402", "2026-12-13T031002Z",
        "the server's secret file /opt/askrigor/runtime.env cannot be read");
    });

  // A file mode 0600 that belongs to someone else: made with chown when the tests run as root, otherwise one of the
  // host's own root-only files. Only the ownership check can refuse it.
  const foreign: string | null = (() => {
    if (process.getuid?.() === 0) return "chown";
    const listed = (directory: string, pattern: RegExp) =>
      (existsSync(directory) ? readdirSync(directory).filter((name) => pattern.test(name)).map((name) => join(directory, name)) : []);
    return [...listed("/etc/ssh", /^ssh_host_.*_key$/u), ...listed("/boot", /^System\.map/u)].find((file) => {
      try {
        const info = statSync(file);
        return info.isFile() && (info.mode & 0o077) === 0 && info.uid !== process.getuid?.();
      } catch { return false; }
    }) ?? null;
  })();
  it.skipIf(foreign === null)("refuses a secret file that another user owns, even with mode 0600", async () => {
    let recipients = join(work, "cfg", "recipient");
    if (foreign === "chown") chownSync(recipients, 65534, 65534);
    else recipients = foreign!;
    expect(statSync(recipients).mode & 0o077).toBe(0);
    const result = await backup({ ASKRIGOR_OFFSITE_BACKUP_RECIPIENTS: recipients });
    expectRefused(result, /^The age recipient file must be a root-owned regular file with mode 0600\.$/mu);
    expect(argv()).not.toMatch(/^(?:docker|pg_dump) |^curl (?!--version$)/mu);
  });
});

describe("the facts the manifest gives the restore", () => {
  it("counts the core tables just before the dump, and uploads nothing when that count fails or reads wrong",
    { timeout: 60_000 }, async () => {
      expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
      const log = argv();
      expect(log.indexOf("psql -XqAt --no-password -v ON_ERROR_STOP=1 --dbname=askrigor_living_evidence\n"))
        .toBeLessThan(log.indexOf("pg_dump --no-password"));
      expect(manifestOf("2026-12-13T031002Z")).toContain(MANIFEST_FACTS.join("\n") + "\n");
      s3.objects.clear();
      rmSync(join(state(), "last-success"));
      expectRefused(await backup({ FAKE_EPOCH: "1797131403", FAIL: "facts" }),
        /^Could not count the core tables of askrigor_living_evidence before its dump\. Nothing was uploaded\.$/mu);
      const wrong = FACTS.replace("rows living_evidence.atlas_findings 11\n", "");
      expectRefused(await backup({ FAKE_EPOCH: "1797131404", SOURCE_FACTS: wrong }),
        /^The count of askrigor_living_evidence's core tables had an unexpected form\. Nothing was uploaded\.$/mu);
      expectNothingStaged();
    });

  it("keeps the core-table list, the facts query and their reader the same in the backup and the restore", () => {
    const block = (text: string) => text.slice(text.indexOf("# The core tables whose rows the manifest counts"),
      text.indexOf("\n}\n", text.indexOf("read_facts() {")) + 3);
    const backupBlock = block(readFileSync(BACKUP, "utf8"));
    expect(backupBlock).toContain("facts_sql() {");
    expect(backupBlock).toBe(block(readFileSync(RESTORE, "utf8")));
    for (const table of CORE) expect(backupBlock).toContain(`\n  ${table}\n`);
  });
});

describe("what the copy leaves out", () => {
  const script = read("infra/living-evidence-production/offsite-backup.sh");
  const list = (name: string, text = script) => {
    const match = new RegExp(`^${name}=\\(([^)]*)\\)`, "mu").exec(text);
    if (match === null) throw new Error(`${name} not found`);
    return match[1]!.trim().split(/\s+/u);
  };
  const section = (text: string, heading: string) => {
    const lines = text.split("\n");
    const start = lines.findIndex((line) => line.startsWith(heading));
    if (start < 0) throw new Error(`no section ${heading}`);
    const level = /^#+/u.exec(heading)![0].length;
    const end = lines.findIndex((line, index) => index > start && /^#+ /u.test(line) && /^#+/u.exec(line)![0].length <= level);
    return lines.slice(start, end < 0 ? undefined : end).join("\n");
  };
  // Each documented promise to keep a log's table data out of logical backups, in the section of the table it means.
  const PROMISES: Array<{ doc: string; heading: string; sentence: string; tables: string[] }> = [
    { doc: PRIVACY_MAP, heading: "## Research tool error log", sentence: "Logical backups exclude the table's data",
      tables: ["living_evidence.research_error_log"] },
    { doc: PRIVACY_MAP, heading: "## Opt-in full MCP call log", sentence: "This table is unlogged and excluded from logical backups",
      tables: ["living_evidence.research_full_call_log"] },
    { doc: PRIVACY_MAP, heading: "## My research record", sentence: "Diagnostic rows and these markers are excluded from logical backups",
      tables: ["living_evidence.research_full_call_log_erasures"] },
    // Owner decision 508, 4b: Gemini's sign-in links stay out of the copy, so this row of the data map stays true.
    { doc: PRIVACY_MAP, heading: "## Research processing and retention", sentence: "the table has no off-host backup",
      tables: ["living_evidence.gemini_oauth_store"] },
    { doc: PRIVACY_MAP, heading: "## Research processing and retention", sentence: "Its rows are excluded from the daily locked copy",
      tables: ["living_evidence.dossier_privacy_marks"] },
    { doc: PRIVACY_MAP, heading: "## Research processing and retention", sentence: "The daily locked copy excludes the data of `dossier_reader_pair` and `dossier_reader_job`",
      tables: ["living_evidence.dossier_reader_pair", "living_evidence.dossier_reader_job"] },
    // Research requests (migration 0088): two tables whose rows last 24 hours. The heading is given up to its
    // work number, so the entry survives the day the section stops saying "built off".
    { doc: PRIVACY_MAP, heading: "### Research requests (W114",
      sentence: "The daily locked copy excludes the data of `atlas_research_request_spent` and `atlas_research_request_submissions`",
      tables: ["living_evidence.atlas_research_request_spent", "living_evidence.atlas_research_request_submissions"] },
    { doc: PRIVACY_MAP, heading: "## Off-server locked daily copy (owner decision 501b; built, not installed)",
      sentence: "and of the held YouTube store, `held_youtube_findings`", tables: ["living_evidence.held_youtube_findings"] },
    { doc: README, heading: "### Research error log", sentence: "--exclude-table-data=living_evidence.research_error_log",
      tables: ["living_evidence.research_error_log"] },
    { doc: README, heading: "#### Sign-in diagnostics and full call log",
      sentence: "Verify logical backups exclude table data for both tables",
      tables: ["living_evidence.research_error_log", "living_evidence.research_full_call_log"] },
    { doc: README, heading: "#### Private research record",
      sentence: "--exclude-table-data=living_evidence.research_full_call_log_erasures",
      tables: ["living_evidence.research_full_call_log_erasures"] },
  ];
  // A promise about files outside PostgreSQL, which this copy never reads.
  const NOT_DATABASE = ["it is excluded from backups, removed by the bounded expiry sweep"];
  // A sentence that repeats one of the promises above in general words, in a section that does not name the table.
  // `sentence` is the part on one line that the search below meets; `whole` is the sentence as read, and `tables`
  // the tables it means, which the promises above must already keep out.
  const RESTATED: Array<{ doc: string; heading: string; sentence: string; whole: string; tables: string[] }> = [
    // The signed-receipt paragraph (on main since 25 December 2026): its "independent full call log" is the opt-in
    // full MCP call log, the table research_full_call_log.
    { doc: PRIVACY_MAP, heading: "## Response minimization and security controls",
      sentence: "retention, excluded from backups, and deletes it on disable or revoke",
      whole: "The independent full call log, when enabled, may keep the same material within its existing caps and "
        + "30-day retention, excluded from backups, and deletes it on disable or revoke.",
      tables: ["living_evidence.research_full_call_log"] },
  ];
  // This feature's own sections restate the list; the last test below checks that they match it.
  const OWN_SECTION = "## Off-server locked daily copy (owner decision 501b)";
  const OWN_MAP_SECTION = "## Off-server locked daily copy (owner decision 501b; built, not installed)";

  it("keeps out exactly the tables named in the promise sentences it quotes from the privacy data map and the runbook", () => {
    const promised = new Set<string>();
    for (const { doc, heading, sentence, tables } of PROMISES) {
      const text = section(read(doc), heading);
      expect(text, `${doc} ${heading}`).toContain(sentence);
      for (const table of tables) {
        expect(text, `${heading} names ${table}`).toContain(table.split(".")[1]);
        promised.add(table);
      }
    }
    expect(new Set(list("excluded_table_data"))).toEqual(promised);
    expect(list("excluded_table_data")).toEqual(EXCLUDED);
    // The restore carries the same list, so it can refuse a manifest that names fewer.
    expect(list("excluded_table_data", read("infra/living-evidence-production/restore-offsite-backup.sh")))
      .toEqual(list("excluded_table_data"));
  });

  it("requires the short-lived dossier privacy marks to be excluded in both backup and restore", () => {
    expect(list("excluded_table_data")).toContain("living_evidence.dossier_privacy_marks");
    expect(list("excluded_table_data", read("infra/living-evidence-production/restore-offsite-backup.sh")))
      .toContain("living_evidence.dossier_privacy_marks");
  });

  it("finds no other sentence matching its English phrases for keeping data out of backups (a promise worded otherwise passes unseen)", () => {
    const phrase = /exclud\w* (?:\w+ )?from (?:[\w-]+ )*backups?|backups? exclude|exclude-table-data|(?:out|kept out|stays? out) of (?:\w+ )*backups?/iu;
    const known = [...[...PROMISES, ...RESTATED].map(({ sentence }) => sentence), ...NOT_DATABASE];
    for (const doc of [PRIVACY_MAP, PRIVACY_PAGE, README]) {
      let text = read(doc);
      if (doc === README) text = text.replace(section(text, OWN_SECTION), "");
      if (doc === PRIVACY_MAP) text = text.replace(section(text, OWN_MAP_SECTION), "");
      if (doc === PRIVACY_PAGE) text = text.replace(/<[^>]+>/gu, " ");
      const sentences = text.split(/(?<=[.!?])\s+/u).filter((sentence) => phrase.test(sentence));
      for (const sentence of sentences) {
        expect(known.some((promise) => sentence.includes(promise)), `${doc}: an unlisted backup promise: ${sentence}`)
          .toBe(true);
      }
    }
  });

  it("keeps out the table each restated promise means, and finds each restatement where the list says it is", () => {
    const promised = new Set(PROMISES.flatMap(({ tables }) => tables));
    for (const { doc, heading, sentence, whole, tables } of RESTATED) {
      const text = section(read(doc), heading);
      expect(text, `${doc} ${heading}`).toContain(sentence);
      expect(text.replace(/\s+/gu, " "), `${doc} ${heading}`).toContain(whole);
      expect(whole).toContain(sentence);
      for (const table of tables) {
        expect(promised.has(table), `${whole} means ${table}, which no listed promise names`).toBe(true);
        expect(list("excluded_table_data"), table).toContain(table);
      }
    }
  });

  it("covers every exclusion the runbook asks of a logical backup and every unlogged log table in the migrations", () => {
    const listed = new Set(list("excluded_table_data"));
    for (const [, table] of read(README).matchAll(/--exclude-table-data=([a-z_]+\.[a-z_]+)/gu)) {
      expect(listed.has(table!), table).toBe(true);
    }
    const migrations = path("packages/evidence-repository/migrations");
    for (const file of readdirSync(migrations).filter((name) => name.endsWith(".sql"))) {
      for (const [, table] of readFileSync(join(migrations, file), "utf8")
        .matchAll(/CREATE UNLOGGED TABLE(?: IF NOT EXISTS)? (?:__SCHEMA__\.)?([a-z_]+)/gu)) {
        expect(listed.has(`living_evidence.${table}`), `${file}: ${table!}`).toBe(true);
      }
    }
  });

  it("names the same leave-outs in its runbook section, and dumps the one database Compose defines", () => {
    const own = section(read(README), OWN_SECTION);
    const named = own.split("\n").find((line) => line.startsWith("- The copy leaves out the table data of"));
    expect(named).toBeDefined();
    expect([...named!.matchAll(/`(living_evidence\.[a-z_]+)`/gu)].map(([, table]) => table)).toEqual(EXCLUDED);
    const mapped = /It leaves out the table data of [^.]*\./u.exec(section(read(PRIVACY_MAP), OWN_MAP_SECTION));
    expect(mapped).not.toBeNull();
    expect([...mapped![0].matchAll(/`([a-z_]+)`/gu)].map(([, table]) => `living_evidence.${table}`)).toEqual(EXCLUDED);
    const compose = read("infra/living-evidence-production/compose.yaml");
    expect([...compose.matchAll(/^\s+image: postgres:/gmu)]).toHaveLength(1);
    expect([...compose.matchAll(/^\s+POSTGRES_DB: (\S+)$/gmu)].map(([, name]) => name)).toEqual(list("databases"));
  });

  it("quotes, in the activation step, deletion statements that still stand word for word in their documents (it cannot find one that is not listed)", () => {
    const flat = (text: string) => text.replace(/\s+/gu, " ");
    const activation = flat(section(read(README), "### Turning it on: the statements that change"));
    // Sentences about deleting rows of tables the copy holds, and the three whose 24-hour or backup words stay true.
    const fromMap = [
      "Removing the home removes the additional places.",
      "Taking down or forgetting the report deletes its keys; withdrawing a glance row deletes its separate key.",
      "its separate P override is erased with the publication texts or card forget",
      "is erased when its last non-erased, non-forgotten publication is gone",
      "The sidecar is removed on card forget or publication text erasure.",
      "An erased publication deletes both tables' rows, even ended records, and cannot get another record.",
      "The dispute retention job deletes the private confirming details and empties the folded names 90 days after a record ends",
      "an existing research-record copy can therefore outlast the 90-day purge",
      "Clear deletes the live preferences row with a revision check; it does not clear check-back, logs, the research record, app copies or backups.",
      "general database backups may retain the row under their own expiry and restoration policy",
      "No new automatic backup, opt-in log or expiry.",
      "unanswered offers expire after 90 days and are deleted on the next offer or submission anywhere",
      "Account-page forget erases contributions, including their ownership keys, and the offer/count rows even if the directory is disabled; proposal removal cascades through discussion and votes.",
      "Erasing a finding’s wording removes its stored label set and comparison lines in the same database transaction",
      "ordinary backup rotation removes deleted copies after 14 days on a successful daily copy, with older copies retained until success if a copy fails",
      "The spent receipt digest lasts 24 hours, pruned on later submits",
      "expired count rows are removed on later offers or submits",
    ];
    const fromPage = [
      "Clearing removes the live preferences, not copies in those records, already received by your AI app or retained in a backup until it expires.",
      "After each successful copy it removes copies more than 14 days old, so a deleted step normally leaves those copies within 14 days; if a daily copy fails, older copies stay until one succeeds.",
      "After a step is deleted from the research record, daily copies can keep its original values for up to 14 days when daily copies succeed; a failed copy can extend that time.",
    ];
    const map = flat(read(PRIVACY_MAP).replace(section(read(PRIVACY_MAP), OWN_MAP_SECTION), ""));
    const page = flat(read(PRIVACY_PAGE).replace(/<[^>]+>/gu, " "));
    for (const quote of fromMap) {
      expect(map.split(quote), `${PRIVACY_MAP}: ${quote}`).toHaveLength(2);
      expect(activation, quote).toContain(`"${quote}"`);
    }
    for (const quote of fromPage) {
      expect(page.split(quote), `${PRIVACY_PAGE}: ${quote}`).toHaveLength(2);
      expect(activation, quote).toContain(`"${quote}"`);
    }
  });

  it("quotes, in the activation step, every privacy statement its English phrases for no off-host backup find", () => {
    const flat = (text: string) => text.replace(/\s+/gu, " ");
    const activation = flat(section(read(README), "### Turning it on: the statements that change"));
    const map = read(PRIVACY_MAP);
    // The shared-answers directory holds files outside PostgreSQL, which the copy never reads; Gemini's sign-in links
    // stay out of the copy (owner decision 508, 4b).
    const staysTrue = ["AskRigor makes no automatic off-host backup of this directory", "the table has no off-host backup"];
    const found: string[] = [];
    for (const text of [map.replace(section(map, OWN_MAP_SECTION), ""), read(PRIVACY_PAGE).replace(/<[^>]+>/gu, " ")]) {
      for (const [fragment] of flat(text).matchAll(/[^.;|,:]*off-host backup[^.;|,:]*/giu)) {
        if (!staysTrue.includes(fragment.trim())) found.push(fragment.trim());
      }
    }
    expect(found.length).toBeGreaterThanOrEqual(9);
    for (const statement of found) expect(activation, statement).toContain(`"${statement}"`);
  });

  // Every Compose file in the repository, wherever it sits.
  const composeFiles = (() => {
    const skip = new Set(["node_modules", ".git", "dist", "coverage", "output", ".worktrees", ".artifacts"]);
    const found: string[] = [];
    const walk = (relative: string) => {
      for (const entry of readdirSync(path(relative), { withFileTypes: true })) {
        const next = relative === "" ? entry.name : `${relative}/${entry.name}`;
        if (entry.isDirectory() && !skip.has(entry.name)) walk(next);
        else if (entry.isFile() && /compose[^/]*\.ya?ml$/u.test(entry.name)) found.push(next);
      }
    };
    walk("");
    return found.sort();
  })();

  it("sends exactly the secret files the runbook and every Compose file name, the same in the restore and the runbook's list", () => {
    const listed = list("secret_files");
    expect(listed).toEqual(SECRET_FILES);
    // Each entry one exact path: no pattern, variable or directory, and nothing under /etc/askrigor, where the backup's
    // own storage key lives.
    for (const file of listed) expect(file, file).toMatch(/^\/opt\/askrigor\/(?:secrets\/)?[a-z0-9][a-z0-9.-]*$/u);
    expect(composeFiles).toContain("infra/living-evidence-production/compose.yaml");
    const runbook = read(README);
    const named = new Set<string>(["/opt/askrigor/runtime.env"]);
    expect(runbook).toContain("/opt/askrigor/runtime.env");
    for (const text of [runbook, ...composeFiles.map(read)]) {
      for (const [file] of text.matchAll(/\/opt\/askrigor\/secrets\/[A-Za-z0-9._-]+/gu)) named.add(file);
    }
    expect([...named].sort()).toEqual([...listed].sort());
    // Every environment file under /opt/askrigor that they name is on the list, or one the runbook says stays out.
    const notCopied = ["/opt/askrigor/living-evidence-writer.env", "/opt/askrigor/living-evidence-image.env"];
    const own = section(runbook, OWN_SECTION);
    for (const text of [runbook, ...composeFiles.map(read)]) {
      for (const [file] of text.matchAll(/\/opt\/askrigor\/[A-Za-z0-9._/-]+\.env\b/gu)) {
        expect(listed.includes(file) || notCopied.includes(file), file).toBe(true);
      }
    }
    for (const file of notCopied) expect(own, file).toContain(`\`${file}\``);
    // The restore expects the same files, and the runbook lists them.
    expect(list("secret_files", read("infra/living-evidence-production/restore-offsite-backup.sh"))).toEqual(listed);
    const bullet = own.split("\n").find((line) => line.startsWith("- Each run also sends the server's secrets"));
    expect(bullet).toBeDefined();
    // The secret and environment files the bullet names, in order: exactly the list.
    expect([...bullet!.matchAll(/`(\/opt\/askrigor\/(?:secrets\/[^`]+|[^`/]+\.env))`/gu)].map(([, file]) => file))
      .toEqual(listed);
  });
});

describe("the freshness check and the alert", () => {
  const unit = (name: string) => read(`deploy/systemd/${name}`);
  const alert = "askrigor-offsite-backup-alert.service";

  it("declares, in the unit files, a daily 03:10 UTC timer after the 02:15 export, catch-up after downtime, and no self-enabling", () => {
    const timer = unit("askrigor-offsite-backup.timer").split("\n");
    expect(timer.filter((line) => line.startsWith("OnCalendar="))).toEqual(["OnCalendar=*-*-* 03:10:00 UTC"]);
    expect(timer).toEqual(expect.arrayContaining(["Persistent=true", "Unit=askrigor-offsite-backup.service",
      "WantedBy=timers.target"]));
    expect(read("deploy/systemd/askrigor-research-record-export.timer")).toContain("OnCalendar=*-*-* 02:15:00 UTC");
    const service = unit("askrigor-offsite-backup.service").split("\n");
    expect(service).toEqual(expect.arrayContaining([
      "Type=oneshot", "User=root", "Group=root", "UMask=0077", "StateDirectory=askrigor-offsite-backup",
      "StateDirectoryMode=0700", "LoadCredential=offsite-s3:/etc/askrigor/offsite-backup-s3",
      "ExecStart=/opt/askrigor/living-evidence/offsite-backup.sh", "OnFailure=" + alert, "ProtectSystem=strict",
      "NoNewPrivileges=yes", "CapabilityBoundingSet=", "RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6",
    ]));
    expect(service.join("\n")).not.toMatch(/PrivateNetwork=yes|TEST_|issue-token/u);
    // The unit loads the credential from the file whose permissions the script checks.
    expect(read("infra/living-evidence-production/offsite-backup.sh"))
      .toContain("credential_source=${ASKRIGOR_OFFSITE_BACKUP_CREDENTIAL_SOURCE:-/etc/askrigor/offsite-backup-s3}");
    // Nothing enables itself: the release installs the units and the operator starts the timers after the first restore.
    for (const name of readdirSync(path("deploy/systemd")).filter((file) => file.startsWith("askrigor-offsite-backup"))) {
      expect(unit(name)).not.toMatch(/^(Also|Alias)=/mu);
      if (name.endsWith(".service")) expect(unit(name)).not.toContain("[Install]");
    }
  });

  it("names the separate issue reporter as OnFailure of both units, and only it loads the issue token (unit files read, systemd not run)", () => {
    const check = unit("askrigor-offsite-backup-freshness.service");
    expect(check).toContain("OnFailure=" + alert);
    expect(check).toContain("PrivateNetwork=yes");
    expect(check).toContain("ExecStart=/opt/askrigor/living-evidence/monitor-offsite-backup.sh check");
    expect(check).not.toContain("LoadCredential");
    const timer = unit("askrigor-offsite-backup-freshness.timer");
    expect(timer).toContain("OnCalendar=*-*-* *:40:00 UTC");
    expect(timer).toContain("Persistent=true");
    expect(unit(alert)).toContain("LoadCredential=issue-token:/etc/askrigor/research-record-backup-issue-token");
    expect(unit(alert)).toContain("ExecStart=/opt/askrigor/living-evidence/monitor-offsite-backup.sh alert");
    expect(unit(alert)).toContain("Restart=on-failure");
  });

  it("fails for a missing, malformed, future or more than 27-hour-old stamp, not for a run within its 3 hours", () => {
    const seconds = 1_800_000_000;
    writeFileSync(join(work, "bin", "date"), `#!/bin/sh\necho ${seconds}\n`, { mode: 0o700 });
    mkdirSync(state(), { mode: 0o700 });
    const check = () => spawnSync("bash", [MONITOR, "check"], { encoding: "utf8",
      env: { ...process.env, PATH: `${join(work, "bin")}:${process.env.PATH}`, ASKRIGOR_OFFSITE_BACKUP_STATE: state() } }).status;
    expect(check()).toBe(1);
    writeFileSync(join(state(), "last-success"), "not a time\n");
    expect(check()).toBe(1);
    const age = (secondsOld: number) => {
      writeFileSync(join(state(), "last-success"), `${seconds - secondsOld}\n2026-12-13T031002Z\n`);
      return check();
    };
    // The check at 05:40 UTC while the 03:10 run is 2.5 hours into its 3 hours: 26.5 hours since the last start.
    expect(age(26.5 * 3600)).toBe(0);
    expect(age(27 * 3600)).toBe(0);
    expect(age(27 * 3600 + 1)).toBe(1);
    expect(age(-60)).toBe(1);
    // Digits only, read in base 10: a leading zero is still decimal, and 08 is not a time an hour ago.
    writeFileSync(join(state(), "last-success"), `0${seconds - 3600}\n2026-12-13T031002Z\n`);
    expect(check()).toBe(0);
    for (const stamp of ["08", "09", " 1799996400", "1799996400 ", "+1799996400", "1799996400.5"]) {
      writeFileSync(join(state(), "last-success"), `${stamp}\n2026-12-13T031002Z\n`);
      expect(check(), JSON.stringify(stamp)).toBe(1);
    }
  });

  // The alert's rig: a curl stand-in that records each request and answers the status in a file (201 unless a test
  // writes another), a clock at a chosen second, the backup's state directory and the alert's own. Each start returns
  // its exit status and the kinds of issue it tried to post, in order.
  const BODIES: Record<string, string> = {
    failure: "copy or its 27-hour freshness check failed",
    secrets: "database copy was uploaded and is complete, but the server secret files were not copied with it",
    warning: "passed half of its single-upload size limit or the server had less than twice",
  };
  const DAY1 = 1797131402;
  const day = (n: number) => DAY1 + (n - 1) * 86_400;
  // A run's start as the backup records it, to the nanosecond.
  const S = (epoch: number) => `${epoch - 2}.250000000`;
  function alertRig() {
    const sent = join(work, "request");
    const code = join(work, "status");
    writeFileSync(code, "201");
    writeFileSync(join(work, "bin", "curl"), '#!/bin/sh\ncat >/dev/null\nprintf "%s\\n" "$@" >> "$REQUEST"\ncat "$STATUS"\n',
      { mode: 0o700 });
    mkdirSync(join(work, "alert"), { mode: 0o700 });
    mkdirSync(state(), { mode: 0o700 });
    writeFileSync(join(work, "creds", "issue-token"), "synthetic-only-token");
    const env = { ...process.env, PATH: `${join(work, "bin")}:${process.env.PATH}`, REQUEST: sent, STATUS: code,
      ASKRIGOR_OFFSITE_BACKUP_STATE: state(), STATE_DIRECTORY: join(work, "alert"), CREDENTIALS_DIRECTORY: join(work, "creds") };
    const kindsOf = (posted: string) => {
      const lines = posted.split("\n");
      return lines.flatMap((line, index) => (index > 0 && lines[index - 1] === "--data"
        ? [Object.entries(BODIES).find(([, body]) => line.includes(body))?.[0] ?? "unknown"] : []));
    };
    const all: string[] = [];
    return {
      all,
      at: (now: number) => { writeFileSync(join(work, "bin", "date"), `#!/bin/sh\necho ${now}\n`, { mode: 0o700 }); },
      answer: (status: string) => { writeFileSync(code, status); },
      // A completed copy: the success stamp the backup writes, the epoch its run is named for.
      copied: (epoch: number) => {
        const iso = new Date(epoch * 1000).toISOString();
        writeFileSync(join(state(), "last-success"),
          `${epoch}\n${iso.slice(0, 11)}${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z\n`);
      },
      // A run's records: its start, and its outcome unless it was killed.
      ran: (epoch: number, status: number | null, since = "-", warning = "-") => {
        writeFileSync(join(state(), "run-started"), `${S(epoch)}\n`);
        if (status !== null) writeFileSync(join(state(), "run-outcome"), `${S(epoch)} ${status} ${since} ${warning}\n`);
      },
      check: () => spawnSync("bash", [MONITOR, "check"], { env }).status,
      send: () => {
        const before = existsSync(sent) ? readFileSync(sent, "utf8") : "";
        const status = spawnSync("bash", [MONITOR, "alert"], { env }).status;
        const posted = (existsSync(sent) ? readFileSync(sent, "utf8") : "").slice(before.length);
        all.push(posted);
        return { status, kinds: kindsOf(posted) };
      },
    };
  }
  // No request carries the credential, a stamp, a run's start or name, or a path.
  const expectPlain = (requests: string[]) => {
    for (const text of requests.filter((request) => request !== "")) {
      expect(text).toContain("https://api.github.com/repos/u-dont-existDOTcom/AskRigor/issues");
      expect(text).toContain('"title":"Off-server backup needs an operator check"');
      expect(text).not.toMatch(/synthetic-only-token|17971\d{5}|2026-12-\d\dT\d{6}Z|\/opt\/askrigor|\/var\/lib/u);
    }
  };

  it("posts one fixed issue per failed run's incident, posts again on the start after a failed post, and sends no stamp, run or credential", () => {
    const rig = alertRig();
    rig.copied(day(1));
    rig.ran(day(1), 0);
    // The run of the 14th fails.
    rig.ran(day(2), 1);
    rig.at(day(2) + 3600);
    rig.answer("503");
    expect(rig.send()).toEqual({ status: 1, kinds: ["failure"] });
    rig.answer("201");
    expect(rig.send()).toEqual({ status: 0, kinds: ["failure"] });
    expect(rig.send()).toEqual({ status: 0, kinds: [] });
    // A newer completed copy, then a failure after it: a new incident.
    rig.copied(day(3));
    rig.ran(day(3), 0);
    rig.ran(day(4), 1);
    rig.at(day(4) + 3600);
    expect(rig.send()).toEqual({ status: 0, kinds: ["failure"] });
    // A run that ends with any other status but 0, 3 and 4 is a failure too: here one stopped by SIGTERM (143).
    rig.copied(day(5));
    rig.ran(day(6), 143);
    rig.at(day(6) + 3600);
    expect(rig.send()).toEqual({ status: 0, kinds: ["failure"] });
    expectPlain(rig.all);
  });

  it("keeps the report a failed post was for, so its retry after a newer copy still reports the next failure", () => {
    const rig = alertRig();
    rig.copied(day(1));
    rig.ran(day(2), 1);
    rig.at(day(2) + 3600);
    rig.answer("503");
    expect(rig.send().status).toBe(1);
    expect(readFileSync(join(work, "alert", "pending-failure"), "utf8")).toBe(`${day(1)}\n`);
    // The next day's copy succeeds before systemd retries the post.
    rig.copied(day(3));
    rig.ran(day(3), 0);
    rig.at(day(3) + 3600);
    rig.answer("201");
    expect(rig.send()).toEqual({ status: 0, kinds: ["failure"] });
    expect(readFileSync(join(work, "alert", "reported-failure"), "utf8")).toBe(`${day(1)}\n`);
    expect(existsSync(join(work, "alert", "pending-failure"))).toBe(false);
    // The run after that fails, leaving the copy of the 15th as the last success: it is a new incident.
    rig.ran(day(4), 1);
    rig.at(day(4) + 3600);
    expect(rig.send()).toEqual({ status: 0, kinds: ["failure"] });
    expect(rig.send()).toEqual({ status: 0, kinds: [] });
    expectPlain(rig.all);
  });

  it("reports a run's new size or free-space warning once, as its own incident, and a later failure after it", () => {
    const rig = alertRig();
    rig.copied(day(1));
    rig.ran(day(1), 3, "-", "warning");
    rig.at(day(1) + 3600);
    expect(rig.send()).toEqual({ status: 0, kinds: ["warning"] });
    expect(rig.send()).toEqual({ status: 0, kinds: [] });
    // The next run fails and leaves the same last success: a failure issue all the same, then nothing more.
    rig.ran(day(2), 1);
    rig.at(day(2) + 3600);
    expect(rig.send()).toEqual({ status: 0, kinds: ["failure"] });
    expect(rig.send()).toEqual({ status: 0, kinds: [] });
    expectPlain(rig.all);
  });

  it("reports runs whose secrets were not copied as one incident while it lasts, never as a failed copy, and a new one after a run copies them",
    () => {
      const rig = alertRig();
      // The run of the 13th uploaded its database copy and manifest but not the secrets: status 4.
      rig.copied(day(1));
      rig.ran(day(1), 4, S(day(1)));
      rig.at(day(1) + 3600);
      // The freshness check counts that copy: the database has its day's copy.
      expect(rig.check()).toBe(0);
      // A post that fails keeps the report as it was, and its retry posts it.
      rig.answer("503");
      expect(rig.send()).toEqual({ status: 1, kinds: ["secrets"] });
      expect(readFileSync(join(work, "alert", "pending-secrets"), "utf8")).toBe(`${S(day(1))}\n`);
      rig.answer("201");
      expect(rig.send()).toEqual({ status: 0, kinds: ["secrets"] });
      // The alert started again for the same run files nothing, and never a failure issue.
      expect(rig.send()).toEqual({ status: 0, kinds: [] });
      // The next day's run misses its secrets as well: the same incident, no new issue.
      rig.copied(day(2));
      rig.ran(day(2), 4, S(day(1)));
      rig.at(day(2) + 3600);
      expect(rig.send()).toEqual({ status: 0, kinds: [] });
      // A run copies them again (it ends with status 0, so no alert starts), then the next one misses them: new incident.
      rig.copied(day(3));
      rig.ran(day(3), 0);
      rig.copied(day(4));
      rig.ran(day(4), 4, S(day(4)));
      rig.at(day(4) + 3600);
      expect(rig.send()).toEqual({ status: 0, kinds: ["secrets"] });
      expectPlain(rig.all);
    });

  it("files both issues when a run fails the day after a run whose secrets were not copied, while that report is still pending",
    () => {
      const rig = alertRig();
      rig.copied(day(1));
      rig.ran(day(1), 4, S(day(1)));
      rig.at(day(1) + 3600);
      rig.answer("503");
      expect(rig.send()).toEqual({ status: 1, kinds: ["secrets"] });
      // The next day's run fails outright while GitHub still refuses: each report stays pending under its own key.
      rig.ran(day(2), 1);
      rig.at(day(2) + 3600);
      expect(rig.send()).toEqual({ status: 1, kinds: ["failure", "secrets"] });
      expect(readFileSync(join(work, "alert", "pending-failure"), "utf8")).toBe(`${day(1)}\n`);
      expect(readFileSync(join(work, "alert", "pending-secrets"), "utf8")).toBe(`${S(day(1))}\n`);
      // One start files both.
      rig.answer("201");
      expect(rig.send()).toEqual({ status: 0, kinds: ["failure", "secrets"] });
      expect(rig.send()).toEqual({ status: 0, kinds: [] });
      expectPlain(rig.all);
    });

  it("reports a killed run, which left a start without its outcome, as a failure, but not a run still holding the backup's lock",
    { timeout: 60_000 }, async () => {
      const rig = alertRig();
      rig.copied(day(1));
      rig.ran(day(1), 0);
      rig.ran(day(2), null);
      rig.at(day(2) + 3600);
      // While a run holds the backup's lock, it is still going: nothing to report yet.
      const holder = spawn("flock", [state(), "sleep", "30"], { stdio: "ignore", detached: true });
      try {
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(rig.send()).toEqual({ status: 0, kinds: [] });
      } finally { process.kill(-holder.pid!, "SIGTERM"); }
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(rig.send()).toEqual({ status: 0, kinds: ["failure"] });
      expect(rig.send()).toEqual({ status: 0, kinds: [] });
      expectPlain(rig.all);
    });

  it("reports no completed copy within 27 hours, when the freshness check starts it, once per last copy", () => {
    const rig = alertRig();
    rig.copied(day(1));
    rig.ran(day(1), 0);
    // Started with nothing due, it posts nothing.
    rig.at(day(1) + 3600);
    expect(rig.send()).toEqual({ status: 0, kinds: [] });
    // No run since: the check fails and starts the alert.
    rig.at(day(1) + 27 * 3600 + 1);
    expect(rig.check()).toBe(1);
    expect(rig.send()).toEqual({ status: 0, kinds: ["failure"] });
    expect(rig.send()).toEqual({ status: 0, kinds: [] });
    // With no copy and no record at all, the first start reports a failure.
    rmSync(join(state(), "last-success"));
    rmSync(join(state(), "run-started"));
    rmSync(join(state(), "run-outcome"));
    expect(rig.send()).toEqual({ status: 0, kinds: ["failure"] });
    expectPlain(rig.all);
  });

  it("reports a new warning of a run whose secrets were not copied as its own issue, so the series never hides it", () => {
    const rig = alertRig();
    rig.copied(day(1));
    rig.ran(day(1), 4, S(day(1)), "warning");
    rig.at(day(1) + 3600);
    expect(rig.send()).toEqual({ status: 0, kinds: ["secrets", "warning"] });
    rig.copied(day(2));
    rig.ran(day(2), 4, S(day(1)));
    rig.at(day(2) + 3600);
    expect(rig.send()).toEqual({ status: 0, kinds: [] });
    rig.copied(day(3));
    rig.ran(day(3), 4, S(day(1)), "warning");
    rig.at(day(3) + 3600);
    expect(rig.send()).toEqual({ status: 0, kinds: ["warning"] });
    expectPlain(rig.all);
  });
});

describe("restoring on a trusted machine", () => {
  const RUN = "2026-12-13T031002Z";
  const made = async () => {
    expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
    s3.requests.length = 0;
    writeFileSync(join(work, "argv.log"), "");
  };
  const args = (target = "restore_check") => ["restore", join(work, "cfg", "read"), join(work, "cfg", "identity"), RUN, target];

  it("lists only complete copies, downloads one with the read key, checks it and streams the age stand-in's output into the pg_restore stand-in",
    { timeout: 60_000 }, async () => {
      await made();
      s3.objects.set("daily/2026-12-14T031002Z/askrigor_living_evidence.pgdump.age", Buffer.from("no manifest yet"));
      const listed = await restore(["list", join(work, "cfg", "read")]);
      expect(listed).toMatchObject({ status: 0, stdout: `${RUN}\n`, stderr: "" });
      const result = await restore(args());
      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
      expect(result.stdout).toBe(`Restored copy ${RUN} of askrigor_living_evidence into restore_check: 148 tables, `
        + `latest migration 0057_research_save_lock_wait, and the ${EXCLUDED.length} tables left out of the copy are empty.\n`
        + "The table count, the latest migration and which core tables exist match the manifest.\n"
        + "Rows of the core tables, counted by the backup just before the dump, then restored:\n"
        + CORE.map((table, index) => `  ${table} ${CORE_ROWS[index]} ${CORE_ROWS[index]}\n`).join("")
        + "Every count matches.\n"
        + "The recovery database holds private research data. Remove the container when the check is done.\n");
      expect(readFileSync(join(work, "restored.bin"), "utf8")).toBe(plain);
      expect(readFileSync(join(work, "pg_restore.args"), "utf8").trim().split("\n")).toEqual([
        "--username=postgres", "--dbname=restore_check", "--no-owner", "--no-privileges", "--exit-on-error",
        "--single-transaction",
      ]);
      expect(s3.requests.every(({ method, problem }) => method === "GET" && problem === null)).toBe(true);
      // Every download has an overall time limit, not only one for connecting.
      expect(argv()).toMatch(/^curl --disable --config - .* --connect-timeout 30 --max-time 10800 /mu);
      expect(argv()).not.toMatch(/^curl --disable (?!.* --max-time 10800 ).*$/mu);
      expect(readdirSync(join(work, "tmp"))).toEqual([]);
      expect(existsSync(join(work, "plain-on-disk"))).toBe(false);
      expect((await restore(["restore", join(work, "cfg", "read"), join(work, "cfg", "identity"), "latest", "restore_two"]))
        .status).toBe(0);
      // age 1.0.0 is not refused (review 2, finding 3b).
      expect((await restore(args("restore_three"), { AGE_VERSION: "v1.0.0" })).status).toBe(0);
      expectNoSecrets(listed.stdout, listed.stderr, result.stdout, result.stderr);
    });

  it("sends the empty body's SHA-256 itself on every list, version list and download, as curl 7.87 and 7.88 need",
    { timeout: 60_000 }, async () => {
      await made();
      expect((await restore(["list", join(work, "cfg", "read")])).status).toBe(0);
      expect((await restore(["versions", join(work, "cfg", "read")])).status).toBe(0);
      expect((await restore(args())).status).toBe(0);
      const kinds = s3.requests.map(({ path }) => (path.includes("list-type=2") ? "list"
        : path.includes("versions") ? "versions" : "download"));
      expect(new Set(kinds)).toEqual(new Set(["list", "versions", "download"]));
      expect(s3.requests.every(({ payloadHash, problem }) => payloadHash === EMPTY_BODY_SHA256 && problem === null))
        .toBe(true);
      // The stand-in bucket refuses a signed request that carries no payload hash, as S3 does.
      expect(signatureProblem("GET", new URL(`https://127.0.0.1/${BUCKET}?list-type=2`), {
        authorization: `AWS4-HMAC-SHA256 Credential=${READ_KEY.id}/20261213/eu-central-003/s3/aws4_request, `
          + `SignedHeaders=host;x-amz-date, Signature=${"0".repeat(64)}`,
      }, Buffer.alloc(0))).toBe("missing payload hash");
      // The header is the script's own, not left to the installed curl, which adds it only from curl 8.
      const calls = argv().split("\n").filter((line) => line.startsWith("curl --disable"));
      expect(calls.length).toBe(s3.requests.length);
      for (const call of calls) expect(call).toContain(` --header x-amz-content-sha256: ${EMPTY_BODY_SHA256} `);
    });

  it("follows every page of the current listing for latest, and tells a listing read empty from one not read",
    { timeout: 60_000 }, async () => {
      const empty = await restore(["list", join(work, "cfg", "read")]);
      expect(empty).toMatchObject({ status: 3, stderr: "",
        stdout: "The bucket holds no complete copy under daily/ (its listing was read completely).\n" });
      const none = await restore(["versions", join(work, "cfg", "read")]);
      expect(none).toMatchObject({ status: 3, stderr: "",
        stdout: "The bucket holds no version or hide marker of any copy under daily/ (its listing was read completely).\n" });
      writeFileSync(join(work, "cfg", "read"), credentialFile(s3.port, WRITE_KEY), { mode: 0o600 });
      const unread = await restore(["versions", join(work, "cfg", "read")]);
      expect(unread).toMatchObject({ status: 1, stdout: "" });
      expect(unread.stderr).toMatch(/HTTP status 403/u);
      writeFileSync(join(work, "cfg", "read"), credentialFile(s3.port, READ_KEY), { mode: 0o600 });
      await made();
      expect((await backup({ FAKE_EPOCH: "1797217802" })).status).toBe(0);
      s3.requests.length = 0;
      // One key per page: the second run's manifest is on the fifth page of six.
      s3.listPage.size = 1;
      expect(await restore(["list", join(work, "cfg", "read")]))
        .toMatchObject({ status: 0, stderr: "", stdout: `${RUN}\n2026-12-14T031002Z\n` });
      const pages = s3.requests.map(({ path }) => path);
      expect(pages[0]).toBe(`/${BUCKET}?list-type=2&prefix=daily%2F`);
      expect(pages).toHaveLength(6);
      expect(pages.slice(1).every((path) => /^\/[^?]+\?continuation-token=t%2F[A-Za-z0-9_-]+%3D&list-type=2&prefix=daily%2F$/u
        .test(path))).toBe(true);
      rmSync(join(work, "restored.bin"), { force: true });
      expect((await restore(["restore", join(work, "cfg", "read"), join(work, "cfg", "identity"), "latest", "restore_two"]))
        .stdout).toMatch(/^Restored copy 2026-12-14T031002Z of askrigor_living_evidence into restore_two: /u);
    });

  it("refuses a damaged copy, a busy or wrong target, an old pg_restore and an exposed read key before restoring",
    { timeout: 60_000 }, async () => {
      await made();
      const genuineManifest = s3.objects.get(`daily/${RUN}/manifest.txt`)!.toString("utf8");
      const cases: Array<[string, () => NodeJS.ProcessEnv | void, RegExp, string[]?]> = [
        ["a target that is not empty", () => ({ TARGET_RELATIONS: "12" }), /is not empty/u],
        ["a target that does not exist", () => ({ TARGET_EXISTS: "0" }), /Create the empty recovery database/u],
        ["the maintenance database", () => undefined, /separate, empty recovery database/u, args("postgres")],
        ["an older pg_restore", () => ({ PG_RESTORE_VERSION: "16.4" }), /older than the pg_dump/u],
        ["a read key others can read", () => { chmodSync(join(work, "cfg", "read"), 0o644); }, /mode 0600/u],
        ["a curl older than 7.87", () => ({ CURL_VERSION: "7.86.0" }), /needs curl 7\.87 or newer/u],
        ["a manifest from another run", () => {
          for (const name of ["manifest.txt", "askrigor_living_evidence.pgdump.age"]) {
            s3.objects.set(`daily/2026-12-14T031002Z/${name}`, s3.objects.get(`daily/${RUN}/${name}`)!);
          }
        }, /^The manifest belongs to another run\.$/mu,
          ["restore", join(work, "cfg", "read"), join(work, "cfg", "identity"), "2026-12-14T031002Z", "restore_check"]],
        ["a run that is not there", () => undefined, /HTTP status 404/u,
          ["restore", join(work, "cfg", "read"), join(work, "cfg", "identity"), "2026-12-01T031002Z", "restore_check"]],
        ["the write key", () => { writeFileSync(join(work, "cfg", "read"), credentialFile(s3.port, WRITE_KEY), { mode: 0o600 }); },
          /HTTP status 403/u],
        ["a damaged copy", () => {
          const key = `daily/${RUN}/askrigor_living_evidence.pgdump.age`;
          const object = Buffer.from(s3.objects.get(key)!);
          object[object.length - 1] ^= 1;
          s3.objects.set(key, object);
        }, /SHA-256 does not match its manifest/u],
        ["a manifest that leaves out one of the logs", () => {
          const key = `daily/${RUN}/manifest.txt`;
          s3.objects.set(key, Buffer.from(s3.objects.get(key)!.toString("utf8")
            .replace("excluded-table-data living_evidence.research_full_call_log_erasures\n", "")));
        }, /^The manifest does not list living_evidence\.research_full_call_log_erasures among the tables left out of the copy\./mu],
        // From the genuine manifest, so that only Gemini's line is missing.
        ["a manifest that leaves out Gemini's sign-in links", () => {
          expect(genuineManifest).toContain("excluded-table-data living_evidence.gemini_oauth_store\n");
          s3.objects.set(`daily/${RUN}/manifest.txt`, Buffer.from(genuineManifest
            .replace("excluded-table-data living_evidence.gemini_oauth_store\n", "")));
        }, /^The manifest does not list living_evidence\.gemini_oauth_store among the tables left out of the copy\./mu],
        ["a manifest that leaves out the dossier privacy marks", () => {
          expect(genuineManifest).toContain("excluded-table-data living_evidence.dossier_privacy_marks\n");
          s3.objects.set(`daily/${RUN}/manifest.txt`, Buffer.from(genuineManifest
            .replace("excluded-table-data living_evidence.dossier_privacy_marks\n", "")));
        }, /^The manifest does not list living_evidence\.dossier_privacy_marks among the tables left out of the copy\./mu],
      ];
      for (const [name, change, message, given] of cases) {
        writeFileSync(join(work, "cfg", "read"), credentialFile(s3.port, READ_KEY), { mode: 0o600 });
        chmodSync(join(work, "cfg", "read"), 0o600);
        const extra = change() ?? {};
        rmSync(join(work, "restored.bin"), { force: true });
        const result = await restore(given ?? args(), extra);
        expect(result.status, name).toBe(1);
        expect(result.stderr, name).toMatch(message);
        expect(existsSync(join(work, "restored.bin")), name).toBe(false);
        expect(readdirSync(join(work, "tmp")), name).toEqual([]);
        expectNoSecrets(result.stdout, result.stderr);
      }
    });

  it("reads nothing from a transfer that broke off after status 200: a listing cut short, one cut at its end, a manifest",
    { timeout: 60_000 }, async () => {
      await made();
      // Where the version listing's first complete entry ends.
      let firstEntry = 0;
      s3.versionLayout.rewrite = (xml) => { firstEntry = xml.indexOf("</Version>") + "</Version>".length; return xml; };
      expect((await restore(["versions", join(work, "cfg", "read")])).status).toBe(0);
      expect(firstEntry).toBeGreaterThan(10);
      // GPT's case: one complete entry, then the document breaks off and curl ends with an exit other than 0; and a listing whose
      // every byte arrived before the connection dropped short of the announced length.
      for (const keep of [firstEntry, "all"] as const) {
        s3.cut("GET", /^\?.*versions=/u, keep);
        const result = await restore(["versions", join(work, "cfg", "read")]);
        expect(result.status, String(keep)).toBe(1);
        expect(result.stdout, String(keep)).toBe("");
        // curl's exit number for a transfer that broke off depends on its version, so only "not 0" is checked.
        expect(result.stderr, String(keep)).toMatch(
          /^A download from the bucket did not complete \(curl exit [1-9]\d*, HTTP status 200\)\. Nothing from it was used; try again\.\n$/u,
        );
      }
      s3.cut("GET", /^daily\/.*\/manifest\.txt$/u, "all");
      rmSync(join(work, "restored.bin"), { force: true });
      const restored = await restore(args());
      expect(restored.status).toBe(1);
      expect(restored.stderr).toMatch(/^A download from the bucket did not complete \(curl exit [1-9]\d*, HTTP status 200\)\./u);
      expect(existsSync(join(work, "restored.bin"))).toBe(false);
    });

  it("stops a download at its limit while it runs, announced or not: a big manifest, a copy past its manifest's size",
    { timeout: 60_000 }, async () => {
      await made();
      const manifestKey = `daily/${RUN}/manifest.txt`;
      const genuine = s3.objects.get(manifestKey)!;
      s3.objects.set(manifestKey, Buffer.concat([genuine, Buffer.alloc(200_000, "#")]));
      const stopped = (bytes: number) => `A download from the bucket was larger than the ${bytes} bytes this script allows `
        + "for it and was stopped. Nothing from it was used.\n";
      // Announced in Content-Length: curl refuses it before writing.
      expect(await restore(args())).toMatchObject({ status: 1, stderr: stopped(65536) });
      // Not announced, and with a curl that would not stop it: the kernel stops the write at the limit.
      s3.chunked.enabled = true;
      expect(await restore(args(), { CURL_NO_MAX_FILESIZE: "1" })).toMatchObject({ status: 1, stderr: stopped(65536) });
      s3.chunked.enabled = false;
      s3.objects.set(manifestKey, genuine);
      // A current copy larger than its manifest says is stopped at the manifest's size.
      const copyKey = `daily/${RUN}/askrigor_living_evidence.pgdump.age`;
      const size = s3.objects.get(copyKey)!.length;
      s3.objects.set(copyKey, Buffer.concat([s3.objects.get(copyKey)!, Buffer.alloc(100_000, 1)]));
      s3.chunked.enabled = true;
      expect(await restore(args(), { CURL_NO_MAX_FILESIZE: "1" })).toMatchObject({ status: 1, stderr: stopped(size) });
      expect(existsSync(join(work, "restored.bin"))).toBe(false);
      expect(readdirSync(join(work, "tmp"))).toEqual([]);
    });

  it("refuses a manifest with a repeated, unknown or oversized line, another file name or more left-out tables",
    { timeout: 60_000 }, async () => {
      await made();
      const key = `daily/${RUN}/manifest.txt`;
      const genuine = s3.objects.get(key)!.toString("utf8");
      const cases: Array<[string, string, number]> = [
        ["a repeated run line", genuine.replace(`run ${RUN}\n`, `run ${RUN}\nrun ${RUN}\n`), 3],
        ["an unknown line", genuine + "note synthetic\n", genuine.split("\n").length],
        ["a size past the upload limit", genuine.replace(/ (\d+) ([0-9a-f]{64})\n/u, " 5000000001 $2\n"),
          genuine.split("\n").length - 1],
        ["another file name", genuine.replace("askrigor_living_evidence askrigor_living_evidence.pgdump.age",
          "askrigor_living_evidence other.pgdump.age"), genuine.split("\n").length - 1],
        ["a repeated left-out table", genuine.replace("excluded-table-data living_evidence.research_error_log\n",
          "excluded-table-data living_evidence.research_error_log\nexcluded-table-data living_evidence.research_error_log\n"), 7],
      ];
      for (const [name, text, line] of cases) {
        s3.objects.set(key, Buffer.from(text));
        s3.requests.length = 0;
        const result = await restore(args());
        expect(result.status, name).toBe(1);
        expect(result.stderr, name).toBe(`The manifest's line ${line} is not one the backup writes, or repeats one it `
          + "writes once. The restore refuses such a copy.\n");
        expect(s3.requests.some(({ path }) => path.includes(".pgdump.age")), name).toBe(false);
      }
      s3.objects.set(key, Buffer.from(genuine.replace("excluded-table-data living_evidence.research_error_log\n",
        "excluded-table-data living_evidence.research_error_log\nexcluded-table-data living_evidence.research_record_steps\n")));
      expect((await restore(args())).stderr).toBe(`The manifest lists more tables as left out of the copy than the ${EXCLUDED.length} this `
        + "script knows. The restore refuses such a copy.\n");
    });

  it("compares the restored copy with the manifest's facts: table count, migration and core tables must match",
    { timeout: 60_000 }, async () => {
      await made();
      const restoredFacts = (edit: (lines: string[]) => void) => {
        const lines = FACTS.split("\n");
        edit(lines);
        return { RESTORED_FACTS: lines.join("\n") };
      };
      const discard = "Remove the container (docker rm -f askrigor-restore) and do not use this copy.\n";
      const cases: Array<[string, (lines: string[]) => void, string]> = [
        ["a table count", (lines) => { lines[0] = "tables 147"; }, "147 tables where the manifest says 148"],
        ["a migration", (lines) => { lines[1] = "migration 0056_research_call_record_insertion_order"; },
          "latest migration 0056_research_call_record_insertion_order where the manifest says 0057_research_save_lock_wait"],
        ["a missing core table", (lines) => { lines[6] = "rows living_evidence.atlas_findings absent"; },
          "living_evidence.atlas_findings is missing where the manifest says present"],
      ];
      for (const [name, edit, mismatch] of cases) {
        const result = await restore(args(), restoredFacts(edit));
        expect(result.status, name).toBe(1);
        expect(result.stderr, name).toBe(`The restored copy does not match its manifest: ${mismatch}. ${discard}`);
        expect(result.stdout, name).toBe("");
      }
      // Row counts are compared side by side, and a difference is named, not refused: they were taken before the dump.
      const counts = await restore(args(), restoredFacts((lines) => { lines[8] = "rows living_evidence.research_record_steps 123"; }));
      expect(counts.stderr).toBe("");
      expect(counts.status).toBe(0);
      expect(counts.stdout).toContain("\n  living_evidence.research_record_steps 120 123\n");
      expect(counts.stdout).toContain("\nThese differ: living_evidence.research_record_steps (120 before the dump, 123 restored). "
        + "Rows written as the dump began can explain a small difference; a large one is a reason to doubt this copy.\n");
      // A manifest without the facts is refused before anything is downloaded.
      const key = `daily/${RUN}/manifest.txt`;
      s3.objects.set(key, Buffer.from(s3.objects.get(key)!.toString("utf8").replace(/^tables .*\n/mu, "")));
      s3.requests.length = 0;
      expect((await restore(args())).stderr).toBe("The manifest does not give askrigor_living_evidence's table count, latest "
        + "migration and core-table rows. The restore refuses such a copy.\n");
      expect(s3.requests.some(({ path }) => path.includes(".pgdump.age"))).toBe(false);
    });

  it("takes only the user's own regular identity file, and an unlocked one only when no one else can read it",
    { timeout: 60_000 }, async () => {
      await made();
      const identity = join(work, "cfg", "identity");
      const withIdentity = (path: string) => ["restore", join(work, "cfg", "read"), path, RUN, "restore_check"];
      symlinkSync(identity, join(work, "cfg", "identity-link"));
      mkdirSync(join(work, "cfg", "identity-directory"));
      for (const path of [join(work, "cfg", "identity-link"), join(work, "cfg", "identity-directory")]) {
        expect(await restore(withIdentity(path)), path).toMatchObject({ status: 1,
          stderr: "The age identity must be your own regular file, readable by you, and not a link.\n" });
      }
      expect((await restore(withIdentity(join(work, "cfg", "absent")))).stderr)
        .toBe("The age identity file is missing. Plug in the offline copy.\n");
      for (const mode of [0o640, 0o604, 0o644]) {
        chmodSync(identity, mode);
        expect(await restore(withIdentity(identity)), mode.toString(8)).toMatchObject({ status: 1, stderr: "The age "
          + "identity file is not passphrase-locked and others on this computer can read it. Use the paper steps in the "
          + "runbook, which keep it in a private directory, or chmod 600 it.\n" });
      }
      expect(s3.requests).toEqual([]);
      // A passphrase-locked identity, armored or binary, may be readable by others, as on a FAT-formatted stick.
      for (const [name, text] of [["armored", "-----BEGIN AGE ENCRYPTED FILE-----\nYWdlLWVuY3J5cHRpb24ub3JnL3YxCg==\n"
        + "-----END AGE ENCRYPTED FILE-----\n"], ["binary", "age-encryption.org/v1\n-> scrypt c3ludGhldGlj 18\n"]]) {
        const locked = join(work, "cfg", `locked-${name}.age`);
        writeFileSync(locked, text, { mode: 0o644 });
        rmSync(join(work, "restored.bin"), { force: true });
        const result = await restore(withIdentity(locked));
        expect(result.stderr, name).toBe("");
        expect(result.status, name).toBe(0);
      }
    });

  it("refuses a container Docker (stubbed) reports with a network, and notes one without a memory limit", { timeout: 60_000 },
    async () => {
      await made();
      const networked = await restore(args(), { CONTAINER_ISOLATION: "bridge 8589934592" });
      expect(networked.status).toBe(1);
      expect(networked.stderr).toBe("The container askrigor-restore has a network (bridge). Start it with --network none, "
        + "as the runbook shows, and remove this one.\n");
      expect(argv()).not.toMatch(/^pg_restore --username/mu);
      const unbounded = await restore(args(), { CONTAINER_ISOLATION: "none 0" });
      expect(unbounded.status).toBe(0);
      expect(unbounded.stderr).toBe("Note: the container askrigor-restore has no memory limit (docker run --memory), so a "
        + "hostile copy could use all of this computer's memory.\n");
    });

  it("restores a copy of a database the psql stand-in reports without some of the left-out logs, and says which", { timeout: 60_000 }, async () => {
    await made();
    const result = await restore(args(), {
      ABSENT_TABLES: "living_evidence.research_full_call_log living_evidence.research_full_call_log_erasures" });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout.split("\n")[0]).toBe(`Restored copy ${RUN} of askrigor_living_evidence into restore_check: `
      + "148 tables, latest migration 0057_research_save_lock_wait, and the tables left out of the copy are empty or "
      + "not in this copy (not in it: living_evidence.research_full_call_log, "
      + "living_evidence.research_full_call_log_erasures).");
  });

  it("accepts only the exact nine-name historic policy and removes its held YouTube rows before success",
    { timeout: 60_000 }, async () => {
      await made();
      const key = `daily/${RUN}/manifest.txt`;
      const legacy = s3.objects.get(key)!.toString("utf8").replace("excluded-table-data living_evidence.held_youtube_findings\n", "");
      s3.objects.set(key, Buffer.from(legacy));
      const result = await restore(args(), { ROWS_IN: "living_evidence.held_youtube_findings" });
      expect(result.status).toBe(0);
      expect(result.stderr).toContain("the locked original can still hold them");
      expect(readFileSync(join(work, "held-purge.sql"), "utf8")).toBe("DELETE FROM living_evidence.held_youtube_findings;\n");
      expect(result.stdout).toContain("the 9 tables left out of the copy are empty");
      for (const fail of ["held-purge", "held-remains"]) {
        rmSync(join(work, "held-purge.sql"), { force: true });
        const failed = await restore(args(), { ROWS_IN: "living_evidence.held_youtube_findings", FAIL: fail });
        expect(failed.status).toBe(1);
        expect(failed.stdout).not.toContain("Restored copy");
      }
      rmSync(join(work, "held-purge.sql"), { force: true });
      const mismatched = await restore(args(), { RESTORED_FACTS: FACTS.replace("tables 148", "tables 147") });
      expect(mismatched.status).toBe(1);
      expect(existsSync(join(work, "held-purge.sql"))).toBe(false);
      s3.objects.set(key, Buffer.from(legacy.replace("excluded-table-data living_evidence.gemini_oauth_store",
        "excluded-table-data living_evidence.held_youtube_findings")));
      expect((await restore(args())).stderr).toContain("The manifest does not list living_evidence.gemini_oauth_store");
    });

  it("checks all five running switches and the exact completed copy marker", async () => {
    const fake = join(work, "check-bin");
    mkdirSync(fake);
    writeFileSync(join(fake, "docker"), `#!/bin/sh
set -eu
while [ "$1" != exec ]; do shift; done
shift 2
service=$1
shift
case "$service" in
  research-mcp) exec "$@" ;;
  living-evidence-postgres) [ "\${MARKER_FAIL:-}" != yes ] || exit 1; printf '%s\\n' "\${MARKER:-}" ;;
  *) exit 99 ;;
esac
`, { mode: 0o755 });
    const switches = ["ATLAS_PARTICIPATION", "ATLAS_RESEARCH_REQUESTS", "ATLAS_RESEARCH_REQUESTS_PLUGIN",
      "PUBLIC_DOSSIERS", "EVIDENCE_GAP_INTAKE_ENABLED"].map(name => "ASKRIGOR_" + name);
    const date = "2026-12-13T03:10:02Z";
    const settings = { ...Object.fromEntries(switches.map(name => [name, "off"])),
      ASKRIGOR_RESEARCH_ACCESS_ENABLED: "true",
      ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: "postgresql://invented:not-a-secret@living-evidence-postgres:5432/askrigor_living_evidence" };
    const check = (extra: NodeJS.ProcessEnv = {}) => runScript(path("infra/living-evidence-production/check-offsite-recovery.sh"),
      [], { ...process.env, PATH: fake + ":" + process.env.PATH, ...settings, ASKRIGOR_RECOVERY_COPY_DATE: date, MARKER: date, ...extra });
    expect(await check()).toEqual({ status: 0, stdout: "OPEN\n", stderr: "" });
    for (const name of switches) {
      for (const value of ["on", "", "false"]) {
        const result = await check({ [name]: value });
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(name);
        expect(result.stdout).not.toContain("OPEN");
      }
    }
    for (const extra of [{ MARKER: "" }, { MARKER: "2026-12-12T03:10:02Z" }, { MARKER_FAIL: "yes" },
      { ASKRIGOR_RECOVERY_COPY_DATE: "" }, { ASKRIGOR_RECOVERY_COPY_DATE: "2026-02-30T03:10:02Z" },
      { ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: "" },
      { ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: "postgresql://invented:not-a-secret@old-db/askrigor_living_evidence" },
      { ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL: "postgresql://invented:not-a-secret@living-evidence-postgres/askrigor_living_evidence?host=old-db" },
      { ASKRIGOR_RESEARCH_ACCESS_DATABASE_SCHEMA: "other" }]) {
      const result = await check(extra);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("STAY CLOSED");
      expect(result.stderr).not.toContain("not-a-secret");
      expect(result.stdout).not.toContain("OPEN");
    }
  });

  it("writes a pending marker only after a verified restore and refuses marker failure", { timeout: 60_000 }, async () => {
    await made();
    const marker = join(work, "recovery-marker.sql");
    const wrong = await restore(args(), { RESTORED_FACTS: FACTS.replace("tables 148", "tables 147") });
    expect(wrong.status).toBe(1);
    expect(existsSync(marker)).toBe(false);
    expect((await restore(args(), { FAIL: "reader-rotation" })).status).toBe(1);
    expect(existsSync(marker)).toBe(false);
    const failed = await restore(args(), { FAIL: "marker" });
    expect(failed.status).toBe(1);
    expect(failed.stdout).not.toContain("Restored copy");
    expect(failed.stderr).toContain("Could not mark the verified restore");
    expect((await restore(args())).status).toBe(0);
    expect(readFileSync(marker, "utf8")).toContain("VALUES (true, '2026-12-13T03:10:02Z', false)");
    expect(readFileSync(marker, "utf8")).toContain("reset_done=false");
  });

  it("invalidates recovered reader keys before success and refuses a rotation error", { timeout: 60_000 }, async () => {
    await made();
    const result = await restore(args());
    expect(result.status).toBe(0);
    const sql = readFileSync(join(work, "reader-rotation.sql"), "utf8");
    expect(sql).toContain("UPDATE living_evidence.dossier_reader_account");
    expect(sql).toContain("WHERE reader_hash IS NOT NULL");
    const failed = await restore(args(), { FAIL: "reader-rotation" });
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain("Could not invalidate the recovered private-reader keys");
    expect(failed.stdout).not.toContain("Restored copy");
    rmSync(join(work, "reader-rotation.sql"));
    const old = await restore(args(), { ABSENT_TABLES: "living_evidence.dossier_reader_account" });
    expect(old.status).toBe(0);
    expect(existsSync(join(work, "reader-rotation.sql"))).toBe(false);
  });

  it("refuses a restore that held rows the copy should have left out, of a log, Gemini's sign-in links or dossier privacy marks",
    { timeout: 60_000 }, async () => {
      await made();
      const result = await restore(args(), { EXCLUDED_ROWS: "1" });
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/holds rows of living_evidence\.research_error_log, which the copy should leave out/u);
      const gemini = await restore(args(), { ROWS_IN: "living_evidence.gemini_oauth_store" });
      expect(gemini.status).toBe(1);
      expect(gemini.stderr).toMatch(/holds rows of living_evidence\.gemini_oauth_store, which the copy should leave out/u);
      const marks = await restore(args(), { ROWS_IN: "living_evidence.dossier_privacy_marks" });
      expect(marks.status).toBe(1);
      expect(marks.stderr).toMatch(/holds rows of living_evidence\.dossier_privacy_marks, which the copy should leave out/u);
      for (const table of ["dossier_reader_pair", "dossier_reader_job", "atlas_research_request_spent", "atlas_research_request_submissions", "held_youtube_findings"]) {
        const reading = await restore(args(), { ROWS_IN: `living_evidence.${table}` });
        expect(reading.status).not.toBe(0);
        expect(reading.stderr).toContain(`holds rows of living_evidence.${table}, which the copy should leave out`);
      }
    });
});

describe("unlocking the server's secrets on a trusted machine", () => {
  const RUN = "2026-12-13T031002Z";
  const made = async () => {
    expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
    s3.requests.length = 0;
    writeFileSync(join(work, "argv.log"), "");
  };
  const target = () => join(work, "unlocked");
  const args = (directory = target(), run = RUN) =>
    ["restore-secrets", join(work, "cfg", "read"), join(work, "cfg", "identity"), run, directory];
  // What restore-secrets prints, ending with its warning about a server that may have been broken into.
  const unlockedText = (run: string, directory: string) => [
    `Unlocked the server's secrets from copy ${run} into ${directory}: ${SECRET_COUNT} files, readable only by you.`,
    ...SECRET_FILES.map((file) => `  ${file.split("/").at(-1)} (on the server: ${file})`),
    "These files hold the server's secrets in plain text. Delete the directory as soon as you no longer need it.",
    "If the server may have been broken into, these files may not be the owner's: use restore-secrets-version with a "
      + "time before the break-in.", "",
  ].join("\n");
  const keptNothing = (reason: string) => `The locked file of the server's secrets ${reason}. Nothing from it was kept.\n`;
  const unlockFailed = /Unlocking the locked file of the server's secrets failed\. Check the identity\. Nothing from it was kept\.\n$/u;

  it("unlocks a run's secrets file into a new directory only its user can open, byte for byte, and prints names only",
    { timeout: 60_000 }, async () => {
      await made();
      const result = await restore(args());
      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
      expect(result.stdout).toBe(unlockedText(RUN, target()));
      expectUnlocked(target());
      // Read with the read key alone: no container, no database.
      expect(s3.requests.every(({ method, problem }) => method === "GET" && problem === null)).toBe(true);
      expect(s3.requests.map(({ path }) => path)).toContain(`/${BUCKET}/daily/${RUN}/${SECRETS}`);
      expect(argv()).not.toMatch(/^(?:docker|pg_restore|psql) /mu);
      expect(readdirSync(join(work, "tmp"))).toEqual([]);
      expectNothingStaged();
      expectNoSecrets(result.stdout, result.stderr);
      // latest, into an empty directory of the user's own, which is made private first.
      mkdirSync(join(work, "empty"), { mode: 0o755 });
      chmodSync(join(work, "empty"), 0o755);
      const latest = await restore(args(join(work, "empty"), "latest"));
      expect(latest).toMatchObject({ status: 0, stderr: "", stdout: unlockedText(RUN, join(work, "empty")) });
      expectUnlocked(join(work, "empty"));
      expectNothingStaged();
    });

  it("unlocks two listed files that are hard links to one file on the server, each as its own regular file",
    { timeout: 60_000 }, async () => {
      // tar would archive the second as a hard-link entry, which the restore refuses, without --hard-dereference.
      const access = join(secretRoot(), "opt/askrigor/secrets/research-access-password");
      const review = join(secretRoot(), "opt/askrigor/secrets/research-review-password");
      rmSync(review);
      linkSync(access, review);
      await made();
      const result = await restore(args());
      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
      expect(readFileSync(join(target(), "research-review-password"), "utf8"))
        .toBe(SECRET_CONTENT["/opt/askrigor/secrets/research-access-password"]);
      expect(statSync(join(target(), "research-review-password")).nlink).toBe(1);
    });

  it("unlocks each run's own secrets, by name and by version, when the values changed between two runs",
    { timeout: 60_000 }, async () => {
      // The bucket's clock within each run's window, so the by-version route takes its manifest.
      s3.objects.now = () => (1797131402 + 3) * 1000;
      expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
      // Every listed file gets a new invented value before the next run, which no check may find in plain either.
      const second = Object.fromEntries(Object.entries(SECRET_CONTENT).map(([file, text]) =>
        [file, text.replace(/planted(\w+)/gu, "plantedSecondRun$1")]));
      for (const [file, text] of Object.entries(second)) {
        rmSync(join(secretRoot(), file));
        writeFileSync(join(secretRoot(), file), text, { mode: file.endsWith("-password") ? 0o440 : 0o600 });
      }
      const values = valuesOf(second);
      writeFileSync(join(work, "planted.txt"), values.join("\n") + "\n", { flag: "a" });
      writeFileSync(join(work, "env-needles.txt"), values.join("\n") + "\n", { flag: "a" });
      s3.objects.now = () => (1797217802 + 3) * 1000;
      expect((await backup({ FAKE_EPOCH: "1797217802" })).status).toBe(0);
      const runs: Array<[string, Record<string, string>]> = [["2026-12-13T031002Z", SECRET_CONTENT],
        ["2026-12-14T031002Z", second]];
      for (const [run, content] of runs) {
        const byName = await restore(args(join(work, `by-name-${run}`), run));
        expect(byName).toMatchObject({ status: 0, stderr: "" });
        expectUnlocked(join(work, `by-name-${run}`), content);
        const manifest = s3.objects.history.find(({ key }) => key === `daily/${run}/manifest.txt`)!.versionId;
        const byVersion = await restore(["restore-secrets-version", "--uploaded-before=2026-12-16T00:00:00Z",
          join(work, "cfg", "read"), join(work, "cfg", "identity"), run, manifest, join(work, `by-version-${run}`)]);
        expect(byVersion).toMatchObject({ status: 0, stderr: "" });
        expectUnlocked(join(work, `by-version-${run}`), content);
        expect(byVersion.stdout).not.toContain("If the server may have been broken into");
        for (const value of valuesOf(content)) expect(byName.stdout + byVersion.stdout).not.toContain(value);
      }
      expect(existsSync(join(work, "secret-in-env"))).toBe(false);
      expectNothingStaged();
    });

  it("unlocks a secret file exactly at the limit both scripts hold each file to", { timeout: 60_000 }, async () => {
    const runtime = join(secretRoot(), "opt/askrigor/runtime.env");
    const full = SECRET_CONTENT["/opt/askrigor/runtime.env"]!.padEnd(1048576, "z");
    writeFileSync(runtime, full, { mode: 0o600 });
    await made();
    const result = await restore(args());
    expect(result).toMatchObject({ status: 0, stderr: "" });
    expect(readFileSync(join(target(), "runtime.env"), "utf8")).toBe(full);
  });

  it("refuses a directory that is not new or empty, a link, a file or another user's, before downloading anything",
    { timeout: 60_000 }, async () => {
      await made();
      mkdirSync(join(work, "full"));
      writeFileSync(join(work, "full", ".kept"), "synthetic\n");
      mkdirSync(join(work, "real-empty"));
      symlinkSync(join(work, "real-empty"), join(work, "linked"));
      writeFileSync(join(work, "a-file"), "synthetic\n");
      const cases: Array<[string, string]> = [[join(work, "full"), "is not empty"], [join(work, "linked"), "is a link"],
        [join(work, "a-file"), "is not a directory"]];
      // A directory that belongs to root, for a user who is not root.
      if (process.getuid?.() !== 0) cases.push(["/usr", "is not your own"]);
      for (const [directory, problem] of cases) {
        const result = await restore(args(directory));
        expect(result.status, directory).toBe(1);
        expect(result.stderr, directory).toBe(`The directory ${directory} ${problem}. Name a new directory, or an empty `
          + "one of your own.\n");
        expect(s3.requests, directory).toEqual([]);
      }
      expect(readdirSync(join(work, "full"))).toEqual([".kept"]);
      expect(readdirSync(join(work, "real-empty"))).toEqual([]);
    });

  it("refuses a directory named with a trailing slash, or in a directory others can write to, before downloading anything",
    { timeout: 60_000 }, async () => {
      await made();
      mkdirSync(join(work, "real-empty"));
      symlinkSync(join(work, "real-empty"), join(work, "linked"));
      // The slash would make the link look like the directory it points to.
      const slashed = await restore(args(join(work, "linked") + "/"));
      expect(slashed).toMatchObject({ status: 1, stdout: "", stderr: `Name the directory ${join(work, "linked")}/ `
        + "without a trailing slash.\n" });
      // A parent that its group, or everyone, can write to: another user could swap the directory there.
      for (const mode of [0o770, 0o777, 0o1777]) {
        mkdirSync(join(work, "shared"), { mode: 0o700 });
        chmodSync(join(work, "shared"), mode);
        const result = await restore(args(join(work, "shared", "secrets")));
        expect(result, mode.toString(8)).toMatchObject({ status: 1, stdout: "", stderr: `The directory `
          + `${join(work, "shared", "secrets")} is in ${join(work, "shared")}, which others can write to. `
          + "Name one in a directory only you can change, such as one made by mktemp -d.\n" });
        expect(readdirSync(join(work, "shared")), mode.toString(8)).toEqual([]);
        rmSync(join(work, "shared"), { recursive: true });
      }
      expect(s3.requests).toEqual([]);
      expect(readdirSync(join(work, "real-empty"))).toEqual([]);
    });

  it("writes only into the directory it checked: one swapped for a link or another directory is refused, untouched",
    { timeout: 60_000 }, async () => {
      await made();
      mkdirSync(join(work, "elsewhere"), { mode: 0o700 });
      // Swapped, after the script made it and before the reader opens it, for a link to an empty private directory.
      const linked = await restore(args(), { SWAP_TARGET: target(), SWAP_TO_LINK: join(work, "elsewhere") });
      expect(linked).toMatchObject({ status: 1, stdout: "",
        stderr: keptNothing("could not be written: its directory could not be opened") });
      expect(readdirSync(join(work, "elsewhere"))).toEqual([]);
      expect(lstatSync(target()).isSymbolicLink()).toBe(true);
      rmSync(target());
      // Swapped for another private directory of the user's that already holds a file.
      const other = await restore(args(), { SWAP_TARGET: target(), SWAP_TO_FILE: "bystander" });
      expect(other).toMatchObject({ status: 1, stdout: "",
        stderr: keptNothing("could not be written: its directory is not the one this script checked") });
      expect(readdirSync(target())).toEqual(["bystander"]);
      expect(readdirSync(join(work, "tmp"))).toEqual([]);
    });

  it("refuses a damaged secrets file, a manifest without one or with another count, and a wrong identity, keeping nothing",
    { timeout: 60_000 }, async () => {
      await made();
      const manifestKey = `daily/${RUN}/manifest.txt`;
      const secretsKey = `daily/${RUN}/${SECRETS}`;
      const genuineManifest = s3.objects.get(manifestKey)!;
      const genuineSecrets = s3.objects.get(secretsKey)!;
      const cases: Array<[string, () => NodeJS.ProcessEnv | void, string | RegExp]> = [
        ["a damaged file", () => {
          const damaged = Buffer.from(genuineSecrets);
          damaged[damaged.length - 1] ^= 1;
          s3.objects.set(secretsKey, damaged);
        }, "The downloaded copy's SHA-256 does not match its manifest.\n"],
        ["a run whose secrets were not copied", () => {
          s3.objects.set(manifestKey, Buffer.from(genuineManifest.toString("utf8").replace(/^secrets .*\n/mu, "")));
        }, notCopied(RUN)],
        ["another count of files", () => {
          s3.objects.set(manifestKey, Buffer.from(genuineManifest.toString("utf8").replace(new RegExp(`^(secrets .*) ${SECRET_COUNT}$`, "mu"), (_, line: string) => `${line} ${SECRET_COUNT - 1}`)));
        }, `The manifest says the locked file of the server's secrets holds ${SECRET_COUNT - 1} files, and this script expects ${SECRET_COUNT}. The `
          + "restore refuses such a copy.\n"],
        ["an identity that does not open it", () => ({ FAIL: "age-decrypt" }), unlockFailed],
        // age gives out the whole archive and only then fails: the reader has written all listed files by then.
        ["a file whose end does not authenticate", () => ({ FAIL: "age-decrypt-late" }), unlockFailed],
      ];
      for (const [name, change, message] of cases) {
        s3.objects.set(manifestKey, genuineManifest);
        s3.objects.set(secretsKey, genuineSecrets);
        const extra = change() ?? {};
        const result = await restore(args(), extra);
        expect(result.status, name).toBe(1);
        if (typeof message === "string") expect(result.stderr, name).toBe(message);
        else expect(result.stderr, name).toMatch(message);
        expect(existsSync(target()), name).toBe(false);
        expect(readdirSync(join(work, "tmp")), name).toEqual([]);
        expectNothingStaged();
        expectNoSecrets(result.stdout, result.stderr);
      }
      // The same late failure into an empty directory of the user's own: it stays, emptied.
      mkdirSync(target(), { mode: 0o700 });
      const given = await restore(args(), { FAIL: "age-decrypt-late" });
      expect(given.status).toBe(1);
      expect(given.stderr).toMatch(unlockFailed);
      expect(readdirSync(target())).toEqual([]);
    });

  it.skipIf(process.getuid?.() === 0)("says plainly, naming the directory, when it cannot remove what it unlocked",
    { timeout: 60_000 }, async () => {
      await made();
      // age fails late, after making the directory read-only once the reader has written the listed files into it.
      const result = await restore(args(), { FAIL: "age-decrypt-late", LOCK_AFTER: target() });
      try {
        expect(result.status).toBe(1);
        expect(result.stderr).toMatch(new RegExp("Unlocking the locked file of the server's secrets failed\\. Check the "
          + `identity\\. Some of what it wrote could not be removed: delete the directory ${target()} yourself, as it `
          + "may hold the server's secrets in plain text\\.\\n$", "u"));
        expect(result.stderr).not.toContain("Nothing from it was kept");
        expect(readdirSync(target())).toHaveLength(SECRET_COUNT);
      } finally {
        chmodSync(target(), 0o700);
      }
    });

  it("removes what it unlocked when it is stopped (SIGTERM or SIGINT to its process group) before the end",
    { timeout: 60_000 }, async () => {
      await made();
      for (const signal of ["SIGTERM", "SIGINT"] as const) {
        const child = spawn("bash", [RESTORE, ...args()], { env: environment({ FAIL: "age-decrypt-hang" }),
          stdio: ["ignore", "pipe", "pipe"], detached: true });
        let stderr = "";
        child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
        const closed = new Promise<number | null>((resolve) => { child.on("close", (code) => resolve(code)); });
        // age has given out the whole archive and hangs; the reader has written the listed files.
        await until(() => existsSync(target()) && readdirSync(target()).length === SECRET_COUNT);
        process.kill(-child.pid!, signal);
        expect(await closed, signal).toBe(signal === "SIGTERM" ? 143 : 130);
        expect(stderr, signal).toMatch(/The unlock of the server's secrets was stopped\. Nothing from it was kept\.\n$/u);
        expect(stderr, signal).not.toMatch(/Traceback|KeyboardInterrupt/u);
        expect(existsSync(target()), signal).toBe(false);
        expect(readdirSync(join(work, "tmp")), signal).toEqual([]);
      }
    });

  it("shows only its own fixed messages for the archive's reader, never text the reader or Python printed",
    { timeout: 60_000 }, async () => {
      await made();
      const result = await restore(args(), { PY_NOISE: "Traceback (synthetic): plantedNoiseFromReaderZq4 runtime.env" });
      expect(result).toMatchObject({ status: 1, stdout: "", stderr: keptNothing("could not be read") });
      expect(existsSync(target())).toBe(false);
    });

  it("refuses an archive holding anything but exactly the listed regular files within the limit, and removes what it wrote",
    { timeout: 60_000 }, async () => {
      await made();
      const manifestKey = `daily/${RUN}/manifest.txt`;
      const genuine = s3.objects.get(manifestKey)!.toString("utf8");
      const listed = SECRET_FILES.map((file): [string, string] => [file.slice(1), "forged synthetic value\n"]);
      const cases: Array<[string, Buffer, string]> = [
        // Last, so the listed files are written before the refusal, and must be removed again.
        ["a file not on the list", lockedArchive([...listed, ["opt/askrigor/secrets/claude-api-key", "forged\n"]]),
          "holds a file that is not on this script's list"],
        ["a link in place of a listed file", lockedArchive([[listed[0]![0], { link: "/etc/hostname" }], ...listed.slice(1)]),
          "holds an entry that is not a regular file"],
        ["a hard-link entry in place of a listed file", lockedArchive([...listed.slice(0, -1),
          [listed.at(-1)![0], { hardLink: listed[0]![0] }]]), "holds an entry that is not a regular file"],
        ["a listed file twice", lockedArchive(listed, [listed[0]![0]]), "holds a file twice"],
        ["one listed file missing", lockedArchive(listed.slice(0, -1)), `holds ${SECRET_COUNT - 1} of the ${SECRET_COUNT} files on this script's list`],
        ["a file one byte over the limit", lockedArchive([...listed.slice(0, -1), [listed.at(-1)![0], "z".repeat(1048577)]]),
          "holds a file larger than 1048576 bytes"],
        ["no archive at all", Buffer.from(STUB_HEADER + rot13("not an archive of any kind\n")),
          "is not a complete archive of the kind the backup writes"],
      ];
      for (const [index, [name, body, reason]] of cases.entries()) {
        s3.objects.set(`daily/${RUN}/${SECRETS}`, body);
        s3.objects.set(manifestKey, Buffer.from(genuine.replace(new RegExp(String.raw`^secrets (\S+) \d+ [0-9a-f]{64} ${SECRET_COUNT}$`, "mu"),
          `secrets $1 ${body.length} ${sha256(body)} ${SECRET_COUNT}`)));
        // The first into an empty directory of the user's own, which stays, emptied; the others into one the script makes
        // and removes.
        const given = index === 0;
        if (given) mkdirSync(target(), { mode: 0o700 });
        const result = await restore(args());
        expect(result.status, name).toBe(1);
        expect(result.stderr, name).toBe(keptNothing(reason));
        if (given) {
          expect(readdirSync(target()), name).toEqual([]);
          rmSync(target(), { recursive: true });
        } else {
          expect(existsSync(target()), name).toBe(false);
        }
        expect(readdirSync(join(work, "tmp")), name).toEqual([]);
      }
    });
});

describe("recovering after a break-in on the server", () => {
  // Two genuine runs, then what whoever holds the server's key can still do: hide every copy of the first run, add
  // newer versions of the second run's files and add a fake later run. Object Lock keeps the versions the server wrote.
  const R1 = "2026-12-13T031002Z";
  const R2 = "2026-12-14T031002Z";
  const FAKE = "2026-12-15T031002Z";
  const E2 = 1797217802;
  const BREAK_IN = 1797260000;
  const DATA = "askrigor_living_evidence.pgdump.age";
  const forgedSecrets = () => lockedArchive(SECRET_FILES.map((file): [string, string] =>
    [file.slice(1), "forged by whoever holds the server key\n"]));
  const at = (epoch: number) => { s3.objects.now = () => epoch * 1000; };
  // The upload time as the bucket gives it, fractional seconds included.
  const stamp = (time: number) => new Date(time).toISOString();
  const lockedLength = Buffer.byteLength("age-encryption.org/v1 synthetic stub\n" + rot13(plain));
  const forgedPlain = "PGDMP forged by whoever holds the server key\n";
  const forged = Buffer.from("age-encryption.org/v1 synthetic stub\n" + rot13(forgedPlain));
  // Whoever holds the server also holds the public key, so a forged manifest can name it.
  const forgedManifest = (run: string) => ["askrigor-offsite-backup 1", `run ${run}`, "created 2026-12-15T03:10:02Z",
    "pg_dump 17.6", `recipient ${RECIPIENT}`, ...EXCLUDED.map((table) => `excluded-table-data ${table}`), ...MANIFEST_FACTS,
    `file askrigor_living_evidence ${DATA} ${forged.length} ${sha256(forged)}`, ""].join("\n");
  const version = (key: string, nth = 0) =>
    s3.objects.history.filter((entry) => entry.key === key && entry.body !== null)[nth]!.versionId;

  async function attacked() {
    at(1797131402 + 3);
    expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
    // Same-size versions inside the second run's window that are not its files, so only their SHA-256 tells them apart.
    at(E2 + 1);
    s3.objects.set(`daily/${R2}/${DATA}`, Buffer.alloc(lockedLength, "x"));
    at(E2 + 2);
    s3.objects.set(`daily/${R2}/${SECRETS}`, Buffer.alloc(s3.objects.get(`daily/${R1}/${SECRETS}`)!.length, "x"));
    at(E2 + 3);
    expect((await backup({ FAKE_EPOCH: String(E2) })).status).toBe(0);
    at(BREAK_IN);
    s3.objects.delete(`daily/${R1}/${DATA}`);
    at(BREAK_IN + 1);
    s3.objects.delete(`daily/${R1}/manifest.txt`);
    at(BREAK_IN + 2);
    s3.objects.set(`daily/${R2}/${DATA}`, forged);
    at(BREAK_IN + 3);
    s3.objects.set(`daily/${R2}/manifest.txt`, Buffer.from(forgedManifest(R2)));
    at(BREAK_IN + 4);
    s3.objects.set(`daily/${FAKE}/${DATA}`, forged);
    at(BREAK_IN + 5);
    s3.objects.set(`daily/${FAKE}/manifest.txt`, Buffer.from(forgedManifest(FAKE)));
    // The secrets too: the first run's hidden, and a forged newer version of the second run's.
    at(BREAK_IN + 6);
    s3.objects.delete(`daily/${R1}/${SECRETS}`);
    at(BREAK_IN + 7);
    s3.objects.set(`daily/${R2}/${SECRETS}`, forgedSecrets());
    s3.requests.length = 0;
    writeFileSync(join(work, "argv.log"), "");
  }
  const read = () => join(work, "cfg", "read");
  const identity = () => join(work, "cfg", "identity");
  // After every upload in these tests, so that only the run's window decides; the break-in tests name an earlier time.
  const LATER = "--uploaded-before=2026-12-16T00:00:00Z";

  it("shows that the current listing and latest then lead to the fake run", { timeout: 60_000 }, async () => {
    await attacked();
    expect(await restore(["list", read()])).toMatchObject({ status: 0, stdout: `${R2}\n${FAKE}\n` });
    const latest = await restore(["restore", read(), identity(), "latest", "restore_check"]);
    expect(latest.stderr).toBe("");
    expect(latest.status).toBe(0);
    expect(readFileSync(join(work, "restored.bin"), "utf8")).toBe(forgedPlain);
  });

  // All on one line, as Amazon sends it, and one tag per line with indentation, as Backblaze's API page prints it.
  const LAYOUTS: Array<[string, (xml: string) => string]> = [["on one line", (xml) => xml],
    ["indented, one tag per line", indentXml]];

  it.each(LAYOUTS)("lists every version and hide marker, page by page, oldest upload first, from a listing %s",
    { timeout: 60_000 }, async (_, layout) => {
    await attacked();
    s3.versionLayout.rewrite = layout;
    s3.versionPage.size = 3;
    const result = await restore(["versions", read()]);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const latest = new Map(s3.objects.history.map((entry) => [entry.key, entry.versionId]));
    expect(result.stdout).toBe(["RUN OBJECT UPLOADED STATE VERSION BYTES", ...s3.objects.history.map((entry) => {
      const [, run, object] = entry.key.split("/");
      const state = entry.body === null ? "hide-marker" : latest.get(entry.key) === entry.versionId ? "current" : "older";
      return [run, object, stamp(entry.lastModified), state, entry.versionId, entry.body?.length ?? "-"].join(" ");
    }), ""].join("\n"));
    const pages = s3.requests.filter(({ path }) => path.includes("versions"));
    expect(pages.length).toBe(Math.ceil(s3.objects.history.length / 3));
    expect(pages.slice(1).every(({ path }) => path.includes("key-marker=") && path.includes("version-id-marker="))).toBe(true);
    expect(s3.requests.every(({ method, problem }) => method === "GET" && problem === null)).toBe(true);
    // One run alone: its three files' versions, then the three hide markers the intruder added.
    const one = await restore(["versions", read(), R1]);
    const r1 = s3.objects.history.filter(({ key }) => key.startsWith(`daily/${R1}/`));
    expect(r1.map(({ body }) => (body === null ? "hide-marker" : "version")))
      .toEqual(["version", "version", "version", "hide-marker", "hide-marker", "hide-marker"]);
    expect(one.stdout.trim().split("\n").slice(1)).toEqual(r1.map((entry) => [R1, entry.key.split("/")[2],
      stamp(entry.lastModified), entry.body === null ? "hide-marker" : "older", entry.versionId,
      entry.body?.length ?? "-"].join(" ")));
    expectNoSecrets(result.stdout, result.stderr, one.stdout, one.stderr);
  });

  it.each(LAYOUTS)("restores a named run's own versions, past its hide markers and newer versions, from a listing %s",
    { timeout: 60_000 }, async (_, layout) => {
    await attacked();
    s3.versionLayout.rewrite = layout;
    const first = await restore(["restore-version", LATER, read(), identity(), R1, version(`daily/${R1}/manifest.txt`),
      "restore_check"]);
    expect(first.stderr).toBe("");
    expect(first.status).toBe(0);
    expect(first.stdout).toMatch(new RegExp(`^Restored copy ${R1} of askrigor_living_evidence into restore_check: `, "u"));
    expect(readFileSync(join(work, "restored.bin"), "utf8")).toBe(plain);
    s3.requests.length = 0;
    rmSync(join(work, "restored.bin"));
    const second = await restore(["restore-version", LATER, read(), identity(), R2, version(`daily/${R2}/manifest.txt`),
      "restore_two"]);
    expect(second.status).toBe(0);
    expect(readFileSync(join(work, "restored.bin"), "utf8")).toBe(plain);
    // The same-size stand-in was fetched and rejected by its SHA-256; the forged newer version was never fetched.
    const fetched = s3.requests.filter(({ path }) => path.includes(`/daily/${R2}/${DATA}?versionId=`)).map(({ path }) =>
      decodeURIComponent(path.split("versionId=")[1]!));
    expect(fetched).toEqual([version(`daily/${R2}/${DATA}`, 0), version(`daily/${R2}/${DATA}`, 1)]);
    expect(readdirSync(join(work, "tmp"))).toEqual([]);
    expectNoSecrets(first.stdout, first.stderr, second.stdout, second.stderr);
  });

  it("unlocks a named run's own secrets the same way, past its hide marker, a same-size stand-in and a forged version",
    { timeout: 60_000 }, async () => {
    await attacked();
    const first = await restore(["restore-secrets-version", LATER, read(), identity(), R1,
      version(`daily/${R1}/manifest.txt`), join(work, "unlocked-r1")]);
    expect(first.stderr).toBe("");
    expect(first.status).toBe(0);
    expect(first.stdout).toMatch(new RegExp(`^Unlocked the server's secrets from copy ${R1} into `, "u"));
    expectUnlocked(join(work, "unlocked-r1"));
    s3.requests.length = 0;
    const second = await restore(["restore-secrets-version", LATER, read(), identity(), R2,
      version(`daily/${R2}/manifest.txt`), join(work, "unlocked-r2")]);
    expect(second.stderr).toBe("");
    expect(second.status).toBe(0);
    expectUnlocked(join(work, "unlocked-r2"));
    // The same-size stand-in was fetched and rejected by its SHA-256; the forged newer version was never fetched.
    const fetched = s3.requests.filter(({ path }) => path.includes(`/daily/${R2}/${SECRETS}?versionId=`)).map(({ path }) =>
      decodeURIComponent(path.split("versionId=")[1]!));
    expect(fetched).toEqual([version(`daily/${R2}/${SECRETS}`, 0), version(`daily/${R2}/${SECRETS}`, 1)]);
    // The same refusals as for the database: the intruder's manifest version, uploaded long after the run's window,
    // and one uploaded after --uploaded-before, which is required.
    const outside = await restore(["restore-secrets-version", LATER, read(), identity(), R2,
      version(`daily/${R2}/manifest.txt`, 1), join(work, "unlocked-forged")]);
    expect(outside.status).toBe(1);
    expect(outside.stderr).toMatch(/^That manifest version was uploaded at 2026-12-14T14:53:23\.000Z, 524 minutes outside the 3 hours in which the server makes run 2026-12-14T031002Z/mu);
    const missing = await restore(["restore-secrets-version", read(), identity(), R1, version(`daily/${R1}/manifest.txt`),
      join(work, "unlocked-forged")]);
    expect(missing.stderr).toBe("restore-secrets-version needs --uploaded-before=YYYY-MM-DDTHH:MM:SSZ: a UTC time before "
      + "which the break-in cannot have started. Only a manifest version the bucket received before that time is used.\n");
    const early = await restore(["restore-secrets-version", "--uploaded-before=2026-12-13T03:10:05Z", read(), identity(),
      R1, version(`daily/${R1}/manifest.txt`), join(work, "unlocked-forged")]);
    expect(early.stderr).toMatch(/^That manifest version was uploaded at 2026-12-13T03:10:05\.002Z, not before 2026-12-13T03:10:05Z\./u);
    expect(existsSync(join(work, "unlocked-forged"))).toBe(false);
    expect(readdirSync(join(work, "tmp"))).toEqual([]);
    expectNothingStaged();
    expectNoSecrets(first.stdout, first.stderr, second.stdout, second.stderr);
  });

  it("refuses, by version, a secrets file whose size or SHA-256 matches no version of it, unlocking nothing",
    { timeout: 60_000 }, async () => {
    at(1797131402 + 3);
    expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
    const key = `daily/${R1}/manifest.txt`;
    const genuine = s3.objects.get(key)!.toString("utf8");
    const line = new RegExp(String.raw`^secrets (\S+) (\d+) ([0-9a-f]{64}) ${SECRET_COUNT}$`, "mu").exec(genuine)!;
    // Manifest versions inside the run's window naming another SHA-256, and another size.
    at(1797131402 + 60);
    s3.objects.set(key, Buffer.from(genuine.replace(line[3]!, "0".repeat(64))));
    at(1797131402 + 61);
    s3.objects.set(key, Buffer.from(genuine.replace(line[0], `secrets ${line[1]} ${Number(line[2]) + 1} ${line[3]} ${SECRET_COUNT}`)));
    for (const [nth, fetches] of [[1, 1], [2, 0]] as const) {
      s3.requests.length = 0;
      const result = await restore(["restore-secrets-version", LATER, read(), identity(), R1, version(key, nth),
        join(work, "unlocked")]);
      expect(result.status, String(nth)).toBe(1);
      expect(result.stderr, String(nth)).toBe(`No version of ${SECRETS} in run ${R1} matches its manifest.\n`);
      expect(s3.requests.filter(({ path }) => path.includes(`/${SECRETS}?versionId=`)), String(nth)).toHaveLength(fetches);
      expect(existsSync(join(work, "unlocked")), String(nth)).toBe(false);
    }
  });

  // RFC 3986 encoding once, as AWS Signature Version 4 wants each query name and value.
  const once = (value: string) => encodeURIComponent(value)
    .replace(/[!'()*]/gu, (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase());
  const queryOf = (path: string) => path.split("?").slice(1).join("?");

  it("sends each query already in the canonical form it signs: the first and a continued page, and a version download",
    { timeout: 60_000 }, async () => {
    await attacked();
    s3.versionPage.size = 3;
    expect((await restore(["versions", read()])).status).toBe(0);
    const pages = s3.requests.map(({ path }) => path).filter((path) => path.includes("versions"));
    // The fake bucket's order: keys ascending, each key's versions newest first. The third entry ends page one.
    const ordered = [...s3.objects.history].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1
      : b.lastModified - a.lastModified));
    expect(pages[0]).toBe(`/${BUCKET}?prefix=daily%2F&versions=`);
    expect(pages[1]).toBe(`/${BUCKET}?key-marker=${once(ordered[2]!.key)}&prefix=daily%2F`
      + `&version-id-marker=${once(ordered[2]!.versionId)}&versions=`);
    expect(pages[1]).toMatch(/&version-id-marker=v\d{4}\.[0-9a-f]{6}%2FQ%3D&versions=$/u);
    s3.requests.length = 0;
    const manifest = version(`daily/${R1}/manifest.txt`);
    expect((await restore(["restore-version", LATER, read(), identity(), R1, manifest, "restore_check"])).status).toBe(0);
    expect(s3.requests.map(({ path }) => path)).toContain(`/${BUCKET}/daily/${R1}/manifest.txt?versionId=${once(manifest)}`);
    // The bucket rebuilds the canonical string by the specification: decode once ("+" and %2B stay a plus), encode once
    // with only unreserved characters bare, sort by name, "=" after every name.
    expect(canonicalQuery(queryParameters("versions&prefix=daily%2f&key-marker=a%2Bb+c%26d")!))
      .toBe("key-marker=a%2Bb%2Bc%26d&prefix=daily%2F&versions=");
    expect(queryParameters("prefix=%zz")).toBeNull();
    // Every query on the wire is exactly the canonical string the bucket rebuilds from it, so no curl can sign another.
    for (const { path, problem } of s3.requests) {
      expect(problem, path).toBeNull();
      expect(queryOf(path), path).toBe(canonicalQuery(queryParameters(queryOf(path))!));
    }
  });

  // curl 8.14.0 to 8.18.x decode a %2B in a query and sign it as a space (curl issue 20543, fixed in 8.19.0).
  const curlVersion = /^curl (\d+)\.(\d+)/u.exec(spawnSync(toolPath("curl"), ["--version"], { encoding: "utf8" }).stdout);
  const curlSignsPlusAsSpace = curlVersion !== null && Number(curlVersion[1]) === 8 && Number(curlVersion[2]) >= 14
    && Number(curlVersion[2]) <= 18;

  it("refuses, with curl 8.14 to 8.18, to send a query holding a \"+\" that curl would sign as a space",
    { timeout: 60_000 }, async () => {
    s3.objects.plusInVersionIds = true;
    at(1797131402 + 3);
    expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
    s3.requests.length = 0;
    const manifest = version(`daily/${R1}/manifest.txt`);
    expect(manifest).toContain("+");
    const refused = await restore(["restore-version", LATER, read(), identity(), R1, manifest, "restore_check"],
      { CURL_VERSION: "8.18.0" });
    expect(refused.status).toBe(1);
    expect(refused.stderr).toBe("curl 8.18 signs a \"+\" in a request's query as a space, and the bucket would refuse "
      + "this request (curl issue 20543, fixed in curl 8.19.0). Run the restore with curl 8.19 or newer, or 8.13 or older.\n");
    expect(s3.requests.some(({ path }) => path.includes("%2B"))).toBe(false);
  });

  it.skipIf(curlSignsPlusAsSpace)("restores through a version id holding a \"+\" with a curl that signs it as sent",
    { timeout: 60_000 }, async () => {
    s3.objects.plusInVersionIds = true;
    at(1797131402 + 3);
    expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
    s3.requests.length = 0;
    const manifest = version(`daily/${R1}/manifest.txt`);
    const result = await restore(["restore-version", LATER, read(), identity(), R1, manifest, "restore_check"]);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(s3.requests.some(({ path }) => path.includes(`versionId=${once(manifest)}`) && path.includes("%2B"))).toBe(true);
  });

  it("stops at a listing entry it cannot read, and reports, without listing them, names the server never writes",
    { timeout: 60_000 }, async () => {
    await attacked();
    s3.objects.set("daily/notes.txt", Buffer.from("parked by whoever holds the server key"));
    const reported = await restore(["versions", read()]);
    expect(reported.status).toBe(0);
    expect(reported.stderr).toBe(
      "Left out of the list: 1 versions or hide markers under daily/ with names the server never writes.\n");
    expect(reported.stdout).not.toContain("notes.txt");
    expect(reported.stdout.trim().split("\n")).toHaveLength(1 + s3.objects.history.length - 1);
    // One entry without its size, in either layout: the command stops instead of listing the rest as if it were all.
    for (const [, layout] of LAYOUTS) {
      s3.versionLayout.rewrite = (xml) => layout(xml.replace(/<Size>\d+<\/Size>/u, ""));
      const damaged = await restore(["versions", read()]);
      expect(damaged.status).toBe(1);
      expect(damaged.stderr).toBe(`This script could not read 1 of the ${s3.objects.history.length} entries on a page `
        + "of the bucket's listing. Nothing was listed or restored.\n");
      expect(damaged.stdout).toBe("");
    }
  });

  it("shows the lock the bucket reports on every version of a run's files, and fails clearly without one",
    { timeout: 60_000 }, async () => {
    await attacked();
    const result = await restore(["retention", read(), R2]);
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const versions = s3.objects.history.filter(({ key, body }) => key.startsWith(`daily/${R2}/`) && body !== null)
      .sort((a, b) => a.lastModified - b.lastModified);
    expect(result.stdout).toBe(["OBJECT VERSION UPLOADED MODE RETAIN_UNTIL", ...versions.map((entry) =>
      [entry.key.split("/")[2], entry.versionId, stamp(entry.lastModified), "GOVERNANCE",
        stamp(entry.lastModified + 11 * 86_400_000)].join(" ")), ""].join("\n"));
    const asked = s3.requests.map(({ path }) => path).filter((path) => path.includes("retention="));
    expect(asked).toHaveLength(versions.length);
    expect(asked.every((path) => /\?retention=&versionId=v\d{4}\.[0-9a-f]{6}%2FQ%3D$/u.test(path))).toBe(true);
    s3.lock.mode = null;
    const none = await restore(["retention", read(), R2]);
    expect(none.status).toBe(1);
    expect(none.stderr).toBe(`The bucket reports no lock on ${versions[0]!.key.split("/")[2]} version `
      + `${versions[0]!.versionId} of run ${R2} (HTTP status 404). Do not rely on this copy being kept; tell the operator.\n`);
    s3.lock.mode = "GOVERNANCE";
    s3.refuse("GET", new RegExp(`^daily/${R2}/`, "u"), 403);
    const refused = await restore(["retention", read(), R2]);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/\(HTTP status 403\)\. The read key needs permission to read object retention: readFileRetentions on Backblaze B2, s3:GetObjectRetention on Amazon S3\.\n$/u);
    s3.versionLayout.rewrite = (xml) => xml;
    expect(await restore(["retention", read(), "2026-12-01T031002Z"])).toMatchObject({ status: 1,
      stderr: "Run 2026-12-01T031002Z has no version of its files in the bucket.\n" });
  });

  it("follows a continuation marker holding an ampersand, an XML escape the reader decodes, across a page boundary",
    { timeout: 60_000 }, async () => {
    await attacked();
    // A name the server never writes, parked so that it ends the first page of the run's listing.
    const parked = `daily/${R1}/askrigor_living_evidence.pgdump.age&notes`;
    s3.objects.set(parked, Buffer.from("parked by whoever holds the server key"));
    const listed = s3.objects.history.filter(({ key }) => key.startsWith(`daily/${R1}/`))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : b.lastModified - a.lastModified));
    s3.versionPage.size = listed.findIndex(({ key }) => key === parked) + 1;
    const result = await restore(["versions", read(), R1]);
    expect(result.stderr).toBe(`Left out of the list: 1 versions or hide markers under daily/${R1}/ with names the server `
      + "never writes.\n");
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split("\n")).toHaveLength(1 + listed.length - 1);
    const continued = s3.requests.map(({ path }) => path).filter((path) => path.includes("key-marker="));
    expect(continued).toHaveLength(Math.ceil(listed.length / s3.versionPage.size) - 1);
    expect(continued[0]).toContain(`key-marker=${once(parked)}&`);
    expect(continued[0]).toContain("%26notes&");
  });

  it("refuses a page cut short inside a complete transfer, or without its truncation element, as unreadable",
    { timeout: 60_000 }, async () => {
    await attacked();
    const cases: Array<[string, (xml: string) => string, string]> = [
      ["cut after its first entry", (xml) => xml.slice(0, xml.indexOf("</Version>") + "</Version>".length),
        "is not one complete XML document"],
      ["without IsTruncated", (xml) => xml.replace(/<IsTruncated>\w+<\/IsTruncated>/u, ""),
        "is incomplete: no IsTruncated"],
      ["for another prefix", (xml) => xml.replace(/<Prefix>[^<]*<\/Prefix>/u, "<Prefix>daily/other/</Prefix>"),
        "is incomplete: the listing is for another prefix"],
      ["with a document type", (xml) => xml.replace("?>", "?><!DOCTYPE x [<!ENTITY e \"e\">]>"),
        "holds a declaration this script does not accept"],
    ];
    for (const [name, rewrite, reason] of cases) {
      s3.versionLayout.rewrite = rewrite;
      const result = await restore(["versions", read()]);
      expect(result.status, name).toBe(1);
      expect(result.stdout, name).toBe("");
      expect(result.stderr, name).toBe(`A page of the bucket's listing could not be read: it ${reason}. Nothing was listed `
        + "or restored.\n");
    }
  });

  it("orders versions by the bucket's full upload time, fractions of a second included", { timeout: 60_000 },
    async () => {
    at(1797131402 + 3);
    expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
    // The copy uploaded again 0.4 s after the manifest, within the same second.
    s3.objects.now = () => (1797131402 + 3) * 1000 + 400;
    s3.objects.set(`daily/${R1}/${DATA}`, s3.objects.get(`daily/${R1}/${DATA}`)!);
    const result = await restore(["versions", read(), R1]);
    expect(result.status).toBe(0);
    const rows = result.stdout.trim().split("\n").slice(1).map((line) => line.split(" "));
    expect(rows.map(([, object, uploaded]) => `${object} ${uploaded}`)).toEqual(s3.objects.history.map((entry) =>
      `${entry.key.split("/")[2]} ${stamp(entry.lastModified)}`));
    expect(rows.at(-1)![1]).toBe(DATA);
  });

  it("uses only a manifest version the bucket received before --uploaded-before, which restore-version requires",
    { timeout: 60_000 }, async () => {
    await attacked();
    const before = "--uploaded-before=2026-12-14T14:00:00Z";
    const missing = await restore(["restore-version", read(), identity(), R1, version(`daily/${R1}/manifest.txt`),
      "restore_check"]);
    expect(missing).toMatchObject({ status: 1, stderr: "restore-version needs --uploaded-before=YYYY-MM-DDTHH:MM:SSZ: a "
      + "UTC time before which the break-in cannot have started. Only a manifest version the bucket received before that "
      + "time is used.\n" });
    for (const malformed of ["2026-12-14", "2026-02-30T00:00:00Z", "2026-12-14T14:00:00+01:00"]) {
      expect((await restore(["restore-version", `--uploaded-before=${malformed}`, read(), identity(), R1,
        version(`daily/${R1}/manifest.txt`), "restore_check"])).stderr, malformed).toMatch(/as a real UTC time/u);
    }
    expect((await restore(["restore-version", before, before, read(), identity(), R1, version(`daily/${R1}/manifest.txt`),
      "restore_check"])).stderr).toBe("Give --uploaded-before once.\n");
    expect(s3.requests).toEqual([]);
    // The intruder's newer manifest of the second run, within the run's window only if the clock allowance were huge.
    const forgedVersion = version(`daily/${R2}/manifest.txt`, 1);
    const refused = await restore(["restore-version", "--clock-difference=9999", before, read(), identity(), R2,
      forgedVersion, "restore_check"]);
    expect(refused).toMatchObject({ status: 1, stderr: "That manifest version was uploaded at 2026-12-14T14:53:23.000Z, "
      + "not before 2026-12-14T14:00:00Z. Treat it as possibly written after the break-in, and pick an older version "
      + "from the versions list.\n" });
    expect(s3.requests.some(({ path }) => path.includes("manifest.txt?versionId="))).toBe(false);
    // Fractions count: the manifest, uploaded at 03:10:05.002 (after the copy and the secrets, a millisecond apart), is
    // not before 03:10:05.
    const r1 = version(`daily/${R1}/manifest.txt`);
    expect((await restore(["restore-version", "--uploaded-before=2026-12-13T03:10:05Z", read(), identity(), R1, r1,
      "restore_check"])).stderr).toMatch(/^That manifest version was uploaded at 2026-12-13T03:10:05\.002Z, not before /u);
    const accepted = await restore(["restore-version", "--uploaded-before=2026-12-13T03:10:06Z", read(), identity(), R1,
      r1, "restore_check"]);
    expect(accepted.stderr).toBe("");
    expect(accepted.status).toBe(0);
    expect(readFileSync(join(work, "restored.bin"), "utf8")).toBe(plain);
  });

  it("takes a run whose server clock ran up to 15 minutes off, and one further off only with --clock-difference",
    { timeout: 60_000 }, async () => {
    // The server names each run by its own clock, here 14 and then 20 minutes fast; the bucket records the true time.
    at(1797131402 - 14 * 60);
    expect((await backup({ FAKE_EPOCH: "1797131402" })).status).toBe(0);
    at(E2 - 20 * 60);
    expect((await backup({ FAKE_EPOCH: String(E2) })).status).toBe(0);
    const fast = await restore(["restore-version", LATER, read(), identity(), R1, version(`daily/${R1}/manifest.txt`),
      "restore_check"]);
    expect(fast.stderr).toBe("");
    expect(fast.status).toBe(0);
    const further = (flags: string[]) => restore(["restore-version", ...flags, LATER, read(), identity(), R2,
      version(`daily/${R2}/manifest.txt`), "restore_two"]);
    const refused = await further([]);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/, 20 minutes outside the 3 hours in which the server makes run 2026-12-14T031002Z, and 15 minutes are allowed for the server's clock\. .* run again with --clock-difference=20\.$/mu);
    const allowed = await further(["--clock-difference=20"]);
    expect(allowed.stderr).toBe("");
    expect(allowed.status).toBe(0);
    expect((await further(["--clock-difference=many"])).stderr).toMatch(/whole number of minutes/u);
    // Read in base 10: 09 minutes is less than the 20 needed, not a number Bash fails to read and the check skips.
    const octal = await further(["--clock-difference=09"]);
    expect(octal.status).toBe(1);
    expect(octal.stderr).toMatch(/, 20 minutes outside the 3 hours .* and 9 minutes are allowed for the server's clock\./u);
    expect((await further(["--clock-difference=0020"])).status).toBe(0);
  });

  it("refuses a manifest version uploaded outside its run's window, a hide marker and an unknown version",
    { timeout: 60_000 }, async () => {
      await attacked();
      const marker = s3.objects.history.find((entry) => entry.key === `daily/${R1}/manifest.txt` && entry.body === null)!;
      const cases: Array<[string, string, RegExp]> = [
        [R2, version(`daily/${R2}/manifest.txt`, 1),
          /^That manifest version was uploaded at 2026-12-14T14:53:23\.000Z, 524 minutes outside the 3 hours in which the server makes run 2026-12-14T031002Z, and 15 minutes are allowed for the server's clock\. Treat it as not written by the server\. Only if you know the server's clock was that far off when it made this run, run again with --clock-difference=524\.$/mu],
        [FAKE, version(`daily/${FAKE}/manifest.txt`), /outside the 3 hours in which the server makes run/u],
        [R1, marker.versionId, /^Run 2026-12-13T031002Z has no manifest version .+\. Pick one from the versions list\.$/mu],
        [R1, "v9999+unknown/Q=", /has no manifest version/u],
      ];
      for (const [run, id, message] of cases) {
        const result = await restore(["restore-version", LATER, read(), identity(), run, id, "restore_check"]);
        expect(result.status, `${run} ${id}`).toBe(1);
        expect(result.stderr).toMatch(message);
        expect(existsSync(join(work, "restored.bin"))).toBe(false);
      }
    });
});
