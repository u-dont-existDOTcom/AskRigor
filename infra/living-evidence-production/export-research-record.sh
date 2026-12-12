#!/usr/bin/env bash
# Export the minimum account parents and the private research record from one PostgreSQL snapshot.
set -euo pipefail
export LC_ALL=C
umask 077
if ((EUID != 0)); then echo "The private research-record export must run as root." >&2; exit 1; fi
directory=${STATE_DIRECTORY:-/var/lib/askrigor-research-record-exports}
if [[ $directory != /* || -L $directory ]]; then echo "Expected a real, absolute backup directory." >&2; exit 1; fi
mkdir -p -m 0700 -- "$directory"
if [[ $(stat -c '%u:%a' -- "$directory") != 0:700 ]]; then echo "Backup directory must be root-owned, mode 0700." >&2; exit 1; fi
exec {lock_fd}<"$directory"
flock -n "$lock_fd"
shopt -s nullglob
for orphan in "$directory"/.research-record-*.partial.*; do
  [[ ! -L $orphan ]] && rm -rf -- "$orphan"
done

snapshot_time=$(date -u +%s)
day=$(date -u -d "@$snapshot_time" +%F)
stage=$(mktemp -d -- "$directory/.research-record-$day.partial.XXXXXXXX")
snapshot_pid=
cleanup() {
  if [[ -n $snapshot_pid ]]; then kill "$snapshot_pid" 2>/dev/null || true; fi
  rm -rf -- "$stage"
}
trap cleanup EXIT
database=(docker compose --project-name "${COMPOSE_PROJECT_NAME:-askrigor}" --file /opt/askrigor/compose.yaml
  --file /opt/askrigor/compose.living-evidence.yaml exec -T living-evidence-postgres)
connect='PGPASSWORD=$(tr -d "\r\n" < "$POSTGRES_PASSWORD_FILE"); export PGPASSWORD PGHOST=127.0.0.1 PGUSER="$POSTGRES_USER" PGDATABASE="$POSTGRES_DB"'
# Keep this read-only transaction open until pg_dump has finished using its snapshot.
coproc SNAPSHOT { exec "${database[@]}" sh -eu -c "$connect;"' exec psql -XqAt --no-password -v ON_ERROR_STOP=1'; }
snapshot_pid=$SNAPSHOT_PID
exec {send_sql}>&"${SNAPSHOT[1]}" {read_sql}<&"${SNAPSHOT[0]}"
cat >&"$send_sql" <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL lock_timeout = '30s';
SELECT pg_export_snapshot(), pg_total_relation_size('living_evidence.research_use_accounts') +
  pg_total_relation_size('living_evidence.research_record_steps') +
  pg_total_relation_size('living_evidence.research_record_failures') +
  pg_total_relation_size('living_evidence.research_record_results');
SQL
IFS='|' read -r snapshot estimate <&"$read_sql"
[[ $snapshot =~ ^[[:xdigit:]]+-[[:xdigit:]]+-[0-9]+$ && $estimate =~ ^[0-9]+$ ]]
for archive in "$directory"/research-record-*.tar "$directory"/research-record-*.dump; do
  [[ -f $archive && ! -L $archive ]] || continue
  size=$(stat -c %s -- "$archive")
  if ((size > estimate)); then estimate=$size; fi
done
# One working copy plus the final tar, beside the retained archives, with a 1 GiB reserve.
require_space() {
  local available
  available=$(df -Pk "$directory" | awk 'END {print $4}')
  if [[ ! $available =~ ^[0-9]+$ ]] || (( available * 1024 < $1 + 1073741824 )); then
    echo "Research record export has insufficient free space for staging and its 1 GiB reserve." >&2
    return 1
  fi
}
require_space "$((2 * estimate))"
"${database[@]}" sh -eu -c "$connect;"' exec pg_dump --no-password --snapshot="$1" --format=custom --data-only \
  --strict-names --no-owner --no-privileges --lock-wait-timeout=30s \
  --table=living_evidence.research_record_results --table=living_evidence.research_record_steps \
  --table=living_evidence.research_record_failures --table=living_evidence.research_record_steps_id_seq' pg_dump "$snapshot" \
  > "$stage/records.dump"
# Export only parents referenced in the same snapshot. Access, tokens, preferences and billing stay out.
cat >&"$send_sql" <<'SQL'
SET LOCAL timezone = 'UTC';
COPY (SELECT account_key,created_at FROM living_evidence.research_use_accounts
  WHERE account_key IN (SELECT account_key FROM living_evidence.research_record_steps
    UNION SELECT account_key FROM living_evidence.research_record_results
    UNION SELECT account_key FROM living_evidence.research_record_failures) ORDER BY account_key) TO STDOUT;
COMMIT;
\q
SQL
cat <&"$read_sql" > "$stage/parents.tsv"
wait "$snapshot_pid"
snapshot_pid=
"${database[@]}" pg_restore --file=/dev/null < "$stage/records.dump"
size=$(( $(stat -c %s -- "$stage/records.dump") + $(stat -c %s -- "$stage/parents.tsv") + 10240 ))
require_space "$size"
tar -cf "$stage/archive" -C "$stage" parents.tsv records.dump
# Re-read both tar members before replacement, so a damaged copy leaves yesterday's good archive intact.
for member in parents.tsv records.dump; do tar -xOf "$stage/archive" "$member" | cmp - "$stage/$member"; done
sync -f "$stage/archive"
mv -fT -- "$stage/archive" "$directory/research-record-$day.tar"
sync -f "$directory"
oldest=$(date -u -d "@$((snapshot_time - 13 * 86400))" +%F)
for archive in "$directory"/research-record-*.tar "$directory"/research-record-*.dump; do
  name=${archive##*/}
  if [[ -f $archive && ! -L $archive && $name =~ ^research-record-([0-9]{4}-[0-9]{2}-[0-9]{2})\.(tar|dump)$ ]]; then
    if [[ ${BASH_REMATCH[1]} < $oldest ]]; then rm -- "$archive"; fi
  fi
done
printf 'Research record export verified for %s UTC.\n' "$day"
