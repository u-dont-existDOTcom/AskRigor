#!/usr/bin/env bash
# Restore only a private research-record archive into a separate, migrated recovery database.
set -euo pipefail
export LC_ALL=C
umask 077
if (( EUID != 0 || $# != 2 )); then echo "Usage as root: restore-research-record.sh /absolute/archive.tar recovery_database" >&2; exit 1; fi
archive=$1
destination=$2
if [[ $archive != /* || ! -f $archive || -L $archive || $(stat -c '%u:%a' -- "$archive") != 0:600 ||
    $(stat -c '%u:%a' -- "$(dirname -- "$archive")") != 0:700 ]]; then
  echo "Expected a root-owned 0600 archive in its private 0700 directory." >&2; exit 1
fi
if [[ ! $destination =~ ^[a-z][a-z0-9_]{0,62}$ || $destination = postgres || $destination = template[01] ]]; then
  echo "Expected a dedicated recovery database name." >&2; exit 1
fi
if [[ $(tar -tf "$archive") != $'parents.tsv\nrecords.dump' ]]; then echo "Unexpected archive members." >&2; exit 1; fi
database=(docker compose --project-name "${COMPOSE_PROJECT_NAME:-askrigor}" --file /opt/askrigor/compose.yaml
  --file /opt/askrigor/compose.living-evidence.yaml exec -T living-evidence-postgres)
# The caller supplies a trusted archive from the reviewed exporter. Read only its two fixed members without extracting files.
restore_sql() {
  cat <<'SQL' || return 1
BEGIN;
SET LOCAL lock_timeout = '30s';
LOCK TABLE living_evidence.research_use_accounts, living_evidence.research_record_results,
  living_evidence.research_record_steps, living_evidence.research_record_failures IN SHARE ROW EXCLUSIVE MODE;
DO $check$
BEGIN
  IF NOT EXISTS (SELECT FROM living_evidence.schema_migrations WHERE migration_id = '0055_research_record')
    OR EXISTS (SELECT FROM living_evidence.research_use_accounts)
    OR EXISTS (SELECT FROM living_evidence.research_record_results)
    OR EXISTS (SELECT FROM living_evidence.research_record_steps)
    OR EXISTS (SELECT FROM living_evidence.research_record_failures) THEN
    RAISE EXCEPTION 'Restore requires an empty, migrated research database.';
  END IF;
END
$check$;
CREATE TEMP TABLE restore_record_parents (account_key char(64) PRIMARY KEY, created_at timestamptz NOT NULL) ON COMMIT DROP;
COPY restore_record_parents(account_key,created_at) FROM stdin;
SQL
  tar -xOf "$archive" parents.tsv | awk -F '\t' \
    'NF != 2 || length($1) != 64 || $1 ~ /[^0-9a-f]/ || $2 !~ /^[0-9 .:+-]+$/ {exit 1} {print}' || return 1
  cat <<'SQL' || return 1
\.
INSERT INTO living_evidence.research_use_accounts(account_key,created_at,updated_at,status,revoked_at)
  SELECT account_key,created_at,greatest(created_at,now()),'REVOKED',greatest(created_at,now()) FROM restore_record_parents;
SQL
  tar -xOf "$archive" records.dump | "${database[@]}" pg_restore --data-only --no-owner --no-privileges --file=- || return 1
  printf 'COMMIT;\n'
}
# Keep private COPY rows out of console and service journals, including PostgreSQL's default error context.
if ! restore_sql | "${database[@]}" sh -eu -c '
  if [ "$1" = "$POSTGRES_DB" ]; then exit 1; fi
  PGPASSWORD=$(tr -d "\r\n" < "$POSTGRES_PASSWORD_FILE")
  export PGPASSWORD
  exec psql -Xq --no-password -v ON_ERROR_STOP=1 -v VERBOSITY=terse --host=127.0.0.1 --username="$POSTGRES_USER" --dbname="$1"
' psql "$destination" > /dev/null 2>/dev/null; then
  echo "Restore failed. Check the archive and the separate, empty, migrated recovery database." >&2
  exit 1
fi
# Keep the restored parents revoked. Run the reviewed image's identical cleanup with the existing
# account secret, inherited by name (not placed in arguments or printed). Do not expose an unclean restore.
ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL=$(sed -n 's/^ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL=//p' /opt/askrigor/runtime.env)
export ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL
if [[ ! $ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL =~ ^[A-Za-z0-9_-]{43,}$ ]] ||
  ! docker compose --project-name "${COMPOSE_PROJECT_NAME:-askrigor}" --file /opt/askrigor/compose.yaml \
    --file /opt/askrigor/compose.living-evidence.yaml run --rm --no-deps \
    -e ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL --entrypoint node living-evidence-admin \
    apps/research-mcp/dist/research-input-cleanup-cli.js "$destination"; then
  echo "Restore cleanup failed. Restored accounts remain revoked; do not make this database accessible." >&2
  exit 1
fi
unset ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL
printf 'Research record restored and cleaned in %s. All restored account parents have revoked access.\n' "$destination"
