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
createdb -T "$POSTGRES_DB" "$source_db"
export POSTGRES_DB="$source_db" PGDATABASE="$source_db"
psql -X -q -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO living_evidence.research_use_accounts (account_key,status,mode,activated_at,created_at,updated_at)
VALUES (repeat('d',64),'ACTIVE','PAID_PRIVATE',now(),now(),now());
SQL
# Same migrated schema and existing account identity, with empty record tables. Settings are restored separately.
createdb -T "$source_db" "$restore_db"
psql -X -q -v ON_ERROR_STOP=1 <<'SQL'
UPDATE living_evidence.research_use_accounts SET keep_research_record = true WHERE account_key = repeat('d',64);
SELECT living_evidence.append_research_record(repeat('d',64),false,'backup-registration',clock_timestamp(),
  '/mcp','chatgpt','manage_research_access','answered','{"action":"register_plain_answer"}','{"ok":true}',
  jsonb_build_object('registration', repeat('a',64), 'receipts', jsonb_build_array(repeat('a',64)),
    'targetDigest','bbbbbbbbbbbb'),false);
SELECT living_evidence.append_research_record(repeat('d',64),false,'backup-search',clock_timestamp(),
  '/mcp','chatgpt','search_youtube','answered','{"query":"synthetic backup fixture"}',
  '{"structuredContent":{"count":3}}','{"targetDigest":"bbbbbbbbbbbb"}',false);
SELECT living_evidence.append_research_record(repeat('d',64),false,'backup-repeat',clock_timestamp(),
  '/mcp','chatgpt','search_youtube','answered','{"query":"a second search"}',
  '{"structuredContent":{"count":3}}','{"targetDigest":"bbbbbbbbbbbb"}',false);
SELECT living_evidence.note_research_record_failure(repeat('d',64),false,clock_timestamp(),'backup-failure');
INSERT INTO living_evidence.research_full_call_log
  (account_key,received_at,duration_ms,route,app,tool,outcome,daily_cap,payload)
VALUES (repeat('d',64),now(),4,'/mcp','chatgpt','search_pubmed','answered',200,'diagnostic-only-test-sentinel');
SQL

# Replace only the host's Compose hop. Both PostgreSQL programs and the data they read are real.
mkdir "$work/bin"
cat > "$work/bin/docker" <<'DOCKER'
#!/usr/bin/env bash
set -eu
for word in compose --project-name askrigor --file /opt/askrigor/compose.yaml --file /opt/askrigor/compose.living-evidence.yaml exec -T living-evidence-postgres; do
  [[ $1 = "$word" ]]
  shift
done
if [[ ${FAIL_EXPORT:-} = dump && $1 = sh ]]; then printf 'partial dump'; exit 1; fi
if [[ ${FAIL_EXPORT:-} = verify && $1 = pg_restore ]]; then exit 1; fi
exec "$@"
DOCKER
chmod 0700 "$work/bin/docker"
export PATH="$work/bin:$PATH" STATE_DIRECTORY="$work/exports"
exporter=/tmp/export-research-record.sh
bash "$exporter"
archive_on() { date -u -d "@$(( $(date -u +%s) - $1 * 86400 ))" +"$STATE_DIRECTORY/research-record-%F.dump"; }
today=$(archive_on 0)
[[ $(stat -c '%u:%a' "$STATE_DIRECTORY") = 0:700 && $(stat -c '%u:%a' "$today") = 0:600 ]]
previous=$(sha256sum "$today")
for age in {1..16}; do touch "$(archive_on "$age")"; done
touch "$STATE_DIRECTORY/unrelated.txt"
for failure in dump verify; do
  if FAIL_EXPORT="$failure" bash "$exporter"; then echo "Accepted a failed $failure" >&2; exit 1; fi
  [[ $(sha256sum "$today") = "$previous" && -f $(archive_on 16) ]]
  [[ -z $(find "$STATE_DIRECTORY" -name '*.partial.*' -print) ]]
done
bash "$exporter"
for age in {0..13}; do [[ -f $(archive_on "$age") ]]; done
for age in {14..16}; do [[ ! -e $(archive_on "$age") ]]; done
[[ -f "$STATE_DIRECTORY/unrelated.txt" ]]

pg_restore --single-transaction --exit-on-error --data-only --no-owner --dbname="$restore_db" "$today"
# Compare every stored column, including the full argument/result byte strings and the failure day.
for table in research_record_steps research_record_results research_record_failures; do
  for db in "$source_db" "$restore_db"; do
    psql -XqAt -v ON_ERROR_STOP=1 --dbname="$db" -c       "SELECT row_to_json(r)::text FROM living_evidence.$table r ORDER BY 1" > "$work/$db-$table"
  done
  cmp "$work/$source_db-$table" "$work/$restore_db-$table"
done
pg_restore --list "$today" > "$work/contents"
[[ $(grep -Ec 'TABLE DATA ' "$work/contents") = 3 && $(grep -Ec 'SEQUENCE SET ' "$work/contents") = 1 ]]
if grep -Eq 'research_(full_call_log|error_log|use_accounts)' "$work/contents"; then exit 1; fi
psql -XqAt -v ON_ERROR_STOP=1 --dbname="$restore_db" <<'SQL' > "$work/restored"
SET search_path TO living_evidence;
SELECT count(*) FROM research_record_steps WHERE account_key=repeat('d',64);
SELECT count(*) FROM research_record_results WHERE account_key=repeat('d',64);
SELECT count(*) FROM research_record_failures WHERE account_key=repeat('d',64);
SELECT count(*) FROM research_full_call_log WHERE payload='diagnostic-only-test-sentinel';
SELECT keep_research_record IS NULL FROM research_use_accounts WHERE account_key=repeat('d',64);
SELECT count(*) FROM research_record_steps step JOIN research_record_steps registration
  ON registration.id = step.target_registration_id WHERE registration.call_id = 'backup-registration';
SELECT nextval('research_record_steps_id_seq') > (SELECT max(id) FROM research_record_steps);
SQL
printf '3\n2\n1\n0\nt\n2\nt\n' > "$work/expected"
cmp "$work/expected" "$work/restored"
echo "PASS: research record export and restore, deduplicated content, sequence, exclusions, root-only modes, failed replacement and 14 UTC dates"
