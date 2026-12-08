#!/usr/bin/env bash
# Daily private export from the existing PostgreSQL service. The operator restores the account rows separately.
set -euo pipefail
export LC_ALL=C
umask 077

if ((EUID != 0)); then
  echo "The private research-record export must run as root." >&2
  exit 1
fi
directory=${STATE_DIRECTORY:-/var/lib/askrigor-research-record-exports}
if [[ $directory != /* || -L $directory ]]; then
  echo "The private export directory must be an absolute, real directory." >&2
  exit 1
fi
mkdir -p -m 0700 -- "$directory"
if [[ $(stat -c '%u:%a' -- "$directory") != 0:700 ]]; then
  echo "The private export directory must be owned by root with mode 0700." >&2
  exit 1
fi
# An operator may run the oneshot by hand. Serialize the archive write, verification and rotation.
exec {lock_fd}<"$directory"
flock -n "$lock_fd"
shopt -s nullglob
for orphan in "$directory"/.research-record-*.partial.*; do
  [[ -f $orphan && ! -L $orphan ]] && rm -- "$orphan"
done

snapshot_time=$(date -u +%s)
day=$(date -u -d "@$snapshot_time" +%F)
temporary=$(mktemp -- "$directory/.research-record-$day.partial.XXXXXXXX")
trap 'rm -f -- "$temporary"' EXIT
target="$directory/research-record-$day.dump"
database=(docker compose --project-name askrigor --file /opt/askrigor/compose.yaml
  --file /opt/askrigor/compose.living-evidence.yaml exec -T living-evidence-postgres)

# No password is passed on a command line or copied to the host. Each archive has one database snapshot.
"${database[@]}" sh -eu -c '
  PGPASSWORD=$(tr -d "\r\n" < "$POSTGRES_PASSWORD_FILE")
  export PGPASSWORD
  exec pg_dump --host=127.0.0.1 --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --no-password \
    --format=custom --data-only --strict-names --no-owner --no-privileges --lock-wait-timeout=30s \
    --table=living_evidence.research_record_results --table=living_evidence.research_record_steps \
    --table=living_evidence.research_record_failures --table=living_evidence.research_record_steps_id_seq
' > "$temporary"
# Read and decompress the whole archive with the matching PostgreSQL tools before replacing today's good copy.
"${database[@]}" pg_restore --file=/dev/null < "$temporary"
sync -f "$temporary"
mv -fT -- "$temporary" "$target"
sync -f "$directory"

oldest=$(date -u -d "@$((snapshot_time - 13 * 86400))" +%F)
for archive in "$directory"/research-record-*.dump; do
  name=${archive##*/}
  if [[ -f $archive && ! -L $archive && $name =~ ^research-record-([0-9]{4}-[0-9]{2}-[0-9]{2})\.dump$ ]]; then
    if [[ ${BASH_REMATCH[1]} < $oldest ]]; then rm -- "$archive"; fi
  fi
done
printf 'Research record export verified for %s UTC.\n' "$day"
