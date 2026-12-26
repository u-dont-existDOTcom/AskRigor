#!/usr/bin/env bash
# Called only inside the disposable PostgreSQL acceptance container, after migrations.
set -euo pipefail
umask 077
[[ $POSTGRES_DB = askrigor_living_evidence && $POSTGRES_USER = askrigor_migrator ]]
export PGUSER="$POSTGRES_USER"
source_db=record_export_test
restore_db=record_restore_test
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
# Both databases start at the release schema. No parent account or record row is copied into the restore target.
createdb -T "$POSTGRES_DB" "$source_db"
createdb -T "$POSTGRES_DB" "$restore_db"
[[ $(psql -XqAt -v ON_ERROR_STOP=1 -d "$restore_db" -c 'SELECT count(*) FROM living_evidence.research_use_accounts') = 0 ]]
export POSTGRES_DB="$source_db" PGDATABASE="$source_db"
psql -X -q -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO living_evidence.research_use_accounts (account_key,status,mode,activated_at,created_at,updated_at)
SELECT repeat(digit,64),'ACTIVE','PAID_PRIVATE',now(),now(),now() FROM unnest(ARRAY['d','e','f']) AS digits(digit);
-- d holds complete steps, f has only a missed step, and e has no research record at all.
UPDATE living_evidence.research_use_accounts SET keep_research_record = true WHERE account_key IN (repeat('d',64),repeat('f',64));
SELECT living_evidence.append_research_record(repeat('d',64),false,'backup-registration',clock_timestamp(),
  '/mcp','chatgpt','manage_research_access','answered','{"action":"register_plain_answer"}','{"ok":true}',
  jsonb_build_object('registration', repeat('a',64), 'receipts', jsonb_build_array(repeat('a',64)),
    'targetDigest','bbbbbbbbbbbb'),false);
SELECT living_evidence.append_research_record(repeat('d',64),false,'backup-search',clock_timestamp(),
  '/mcp','chatgpt','search_youtube','answered','{"query":"synthetic backup fixture","cursor":"synthetic-legacy-page"}',
  '{"omitted":"youtube_result"}','{"targetDigest":"bbbbbbbbbbbb"}',false);
SELECT living_evidence.append_research_record(repeat('d',64),false,'backup-repeat',clock_timestamp(),
  '/mcp','chatgpt','search_youtube','answered','{"query":"a second search"}',
  '{"omitted":"youtube_result"}','{"targetDigest":"bbbbbbbbbbbb"}',false);
SELECT living_evidence.note_research_record_failure(repeat('d',64),false,clock_timestamp(),'backup-failure');
SELECT living_evidence.note_research_record_failure(repeat('f',64),false,clock_timestamp(),'failure-only-parent');
INSERT INTO living_evidence.research_full_call_log
  (account_key,received_at,duration_ms,route,app,tool,outcome,daily_cap,payload)
VALUES (repeat('d',64),now(),4,'/mcp','chatgpt','search_pubmed','answered',200,'diagnostic-only-test-sentinel');
SQL

# Replace only the host's Compose hop. Both PostgreSQL programs and the data they read are real.
mkdir "$work/bin"
cat > "$work/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
set -eu
for word in compose --project-name askrigor --file /opt/askrigor/compose.yaml --file /opt/askrigor/compose.living-evidence.yaml; do
  [[ $1 = "$word" ]]
  shift
done
if [[ $1 = run ]]; then
  [[ "$*" = "run --rm --no-deps -e ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL --entrypoint node living-evidence-admin apps/research-mcp/dist/research-input-cleanup-cli.js record_restore_test" ]]
  # The database container does not contain Node. Verify the hop; the outer hosted
  # harness runs this exact CLI against this still-revoked database next.
  [[ ${ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL:-} =~ ^[A-Za-z0-9_-]{43,}$ ]]
  exit 0
fi
for word in exec -T living-evidence-postgres; do [[ $1 = "$word" ]]; shift; done
exec "$@"
DOCKER
# Exercise the actual failure paths. In a successful run these invoke the real PostgreSQL programs.
export REAL_PG_DUMP=$(command -v pg_dump) REAL_PG_RESTORE=$(command -v pg_restore)
cat > "$work/bin/pg_dump" <<'DUMP'
#!/usr/bin/env bash
if [[ ${FAIL_EXPORT:-} = dump ]]; then printf 'partial dump'; exit 1; fi
exec "$REAL_PG_DUMP" "$@"
DUMP
cat > "$work/bin/pg_restore" <<'RESTORE'
#!/usr/bin/env bash
if [[ ${FAIL_EXPORT:-} = verify ]]; then exit 1; fi
exec "$REAL_PG_RESTORE" "$@"
RESTORE
chmod 0700 "$work/bin/docker" "$work/bin/pg_dump" "$work/bin/pg_restore"
export PATH="$work/bin:$PATH" STATE_DIRECTORY="$work/exports"
exporter=/tmp/export-research-record.sh
bash "$exporter"
archive_on() { date -u -d "@$(( $(date -u +%s) - $1 * 86400 ))" +"$STATE_DIRECTORY/research-record-%F.tar"; }
today=$(archive_on 0)
[[ $(stat -c '%u:%a' "$STATE_DIRECTORY") = 0:700 && $(stat -c '%u:%a' "$today") = 0:600 ]]
previous=$(sha256sum "$today")
for age in {1..16}; do touch "$(archive_on "$age")"; done
touch "$STATE_DIRECTORY/unrelated.txt"
# Report almost no free space on the staging filesystem; call the real utility in every other case.
cat > "$work/bin/df" <<'DF'
#!/usr/bin/env bash
set -eu
if [[ ${LOW_DISK:-} == yes ]]; then
  printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\nfixture 1048576 1048572 4 100%% /\n'
else
  exec /bin/df "$@"
fi
DF
chmod 0700 "$work/bin/df"
if LOW_DISK=yes bash "$exporter" > "$work/low-space" 2>&1; then
  echo "Export ignored the free-space floor" >&2; exit 1
fi
grep -Eiq 'space|storage|avail' "$work/low-space"
[[ $(sha256sum "$today") = "$previous" && -f $(archive_on 16) ]]
for failure in dump verify; do
  if FAIL_EXPORT="$failure" bash "$exporter"; then echo "Accepted a failed $failure" >&2; exit 1; fi
  [[ $(sha256sum "$today") = "$previous" && -f $(archive_on 16) ]]
  [[ -z $(find "$STATE_DIRECTORY" -name '*.partial.*' -print) ]]
done
bash "$exporter"
for age in {0..13}; do [[ -f $(archive_on "$age") ]]; done
for age in {14..16}; do [[ ! -e $(archive_on "$age") ]]; done
[[ -f "$STATE_DIRECTORY/unrelated.txt" ]]

if bash /tmp/restore-research-record.sh "$today" "$source_db" > "$work/source-refusal" 2>&1; then
  echo "Restore accepted the source database as its target" >&2; exit 1
fi
# A missing parent is detectable even when the custom dump itself is valid. A failed restore must roll back all rows.
mkdir "$work/incomplete"
tar -xOf "$today" parents.tsv | sed '$d' > "$work/incomplete/parents.tsv"
tar -xOf "$today" records.dump > "$work/incomplete/records.dump"
incomplete="$work/incomplete/${today##*/}"
tar -cf "$incomplete" -C "$work/incomplete" parents.tsv records.dump
if bash /tmp/restore-research-record.sh "$incomplete" "$restore_db" > "$work/incomplete-error" 2>&1; then
  echo "Restore accepted an archive missing a required parent" >&2; exit 1
fi
[[ $(psql -XqAt -v ON_ERROR_STOP=1 -d "$restore_db" -c 'SELECT count(*) FROM living_evidence.research_use_accounts') = 0 ]]
mkdir -p /opt/askrigor
printf 'ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL=%s\n' 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' > /opt/askrigor/runtime.env
chmod 0600 /opt/askrigor/runtime.env
bash /tmp/restore-research-record.sh "$today" "$restore_db"
rm /opt/askrigor/runtime.env
# Compare every stored column, including the full argument/result byte strings and the failure day.
for table in research_record_steps research_record_results research_record_failures; do
  for db in "$source_db" "$restore_db"; do
    psql -XqAt -v ON_ERROR_STOP=1 --dbname="$db" -c \
      "SELECT row_to_json(r)::text FROM living_evidence.$table r ORDER BY 1" > "$work/$db-$table"
  done
  cmp "$work/$source_db-$table" "$work/$restore_db-$table"
done
# Parents carry only a pseudonymous record owner and their creation timestamp. No login or active consent is restored.
tar -xOf "$today" parents.tsv > "$work/parents"
psql -XqAt -v ON_ERROR_STOP=1 -d "$source_db" -c \
  "COPY (SELECT account_key,created_at FROM living_evidence.research_use_accounts WHERE account_key IN (repeat('d',64),repeat('f',64)) ORDER BY account_key) TO STDOUT" > "$work/expected-parents"
cmp "$work/expected-parents" "$work/parents"
tar -xOf "$today" records.dump | pg_restore --list > "$work/contents"
[[ $(grep -Ec 'TABLE DATA ' "$work/contents") = 3 && $(grep -Ec 'SEQUENCE SET ' "$work/contents") = 1 ]]
if grep -Eq 'research_(full_call_log|error_log|use_accounts)' "$work/contents"; then exit 1; fi
psql -XqAt -v ON_ERROR_STOP=1 --dbname="$restore_db" <<'SQL' > "$work/restored"
SET search_path TO living_evidence;
SELECT count(*) FROM research_record_steps WHERE account_key=repeat('d',64);
SELECT count(*) FROM research_record_results WHERE account_key=repeat('d',64);
SELECT count(*) FROM research_record_steps s JOIN research_record_results r USING (account_key,result_hash)
  WHERE s.tool='search_youtube' AND r.result_text='{"omitted":"youtube_result"}';
SELECT count(*) FROM research_record_failures WHERE account_key=repeat('d',64);
SELECT count(*) FROM research_full_call_log WHERE payload='diagnostic-only-test-sentinel';
SELECT count(*) FROM research_use_accounts WHERE status='REVOKED' AND mode IS NULL AND keep_research_record IS NULL;
SELECT count(*) FROM research_use_accounts WHERE account_key=repeat('e',64);
SELECT count(*) FROM research_record_failures WHERE account_key=repeat('f',64);
SELECT count(*) FROM research_record_steps step JOIN research_record_steps registration
  ON registration.id = step.target_registration_id WHERE registration.call_id = 'backup-registration';
SELECT nextval('research_record_steps_id_seq') > (SELECT max(id) FROM research_record_steps);
SQL
printf '3\n2\n2\n1\n0\n2\n0\n1\n2\nt\n' > "$work/expected"
cmp "$work/expected" "$work/restored"
if bash /tmp/restore-research-record.sh "$today" "$restore_db" > "$work/not-empty" 2>&1; then
  echo "Restore accepted a nonempty target" >&2; exit 1
fi
echo "PASS: private archive restored into an empty migrated database, including parents, failures, exact content and sequence; 1 GiB floor, failed replacement, and 14 UTC dates"
