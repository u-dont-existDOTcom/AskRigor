#!/usr/bin/env bash
set -Eeuo pipefail

postgres_image="postgres:17.6-alpine@sha256:747d5ed1fdeeb124b880fbe3d7c6557d2c4064ae41d6b6297d417882effce4be"
container_name="askrigor-research-access-acceptance-$$"
temporary_dir="$(mktemp -d -t askrigor-research-access-acceptance.XXXXXX)"

cleanup() {
  docker rm --force "$container_name" >/dev/null 2>&1 || true
  rm -rf -- "$temporary_dir"
}
trap cleanup EXIT

umask 077
openssl rand -hex 32 >"$temporary_dir/migrator-password"
openssl rand -hex 32 >"$temporary_dir/access-password"
openssl rand -hex 32 >"$temporary_dir/review-password"
openssl rand -hex 32 >"$temporary_dir/reader-password"
migrator_password="$(tr -d '\r\n' <"$temporary_dir/migrator-password")"
access_password="$(tr -d '\r\n' <"$temporary_dir/access-password")"
review_password="$(tr -d '\r\n' <"$temporary_dir/review-password")"
reader_password="$(tr -d '\r\n' <"$temporary_dir/reader-password")"

docker run --detach --name "$container_name" \
  --env POSTGRES_DB=askrigor_living_evidence \
  --env POSTGRES_USER=askrigor_migrator \
  --env POSTGRES_PASSWORD_FILE=/run/secrets/migrator-password \
  --mount "type=bind,src=$temporary_dir/migrator-password,dst=/run/secrets/migrator-password,readonly" \
  --tmpfs /var/lib/postgresql/data \
  --publish 127.0.0.1::5432 \
  "$postgres_image" >/dev/null

ready=false
for _ in $(seq 1 45); do
  if docker exec "$container_name" pg_isready --host 127.0.0.1 \
    --username askrigor_migrator --dbname askrigor_living_evidence >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  echo "PostgreSQL acceptance container did not become ready" >&2
  exit 1
fi

host_port="$(docker port "$container_name" 5432/tcp | sed -E 's/.*:([0-9]+)$/\1/')"
if [[ ! "$host_port" =~ ^[0-9]+$ ]]; then
  echo "Could not resolve PostgreSQL acceptance port" >&2
  exit 1
fi
admin_url="postgresql://askrigor_migrator:${migrator_password}@127.0.0.1:${host_port}/askrigor_living_evidence"

# The public runtime's read-only canonical reader, as production's init script creates it before the first migration.
docker cp infra/living-evidence-production/init-reader.sh "$container_name:/tmp/init-reader"
docker cp "$temporary_dir/reader-password" "$container_name:/tmp/reader-password"
docker exec \
  --env POSTGRES_USER=askrigor_migrator \
  --env POSTGRES_DB=askrigor_living_evidence \
  --env ASKRIGOR_READER_PASSWORD_FILE=/tmp/reader-password \
  "$container_name" sh /tmp/init-reader

DATABASE_URL="$admin_url" npx tsx \
  scripts/research-contributor-access-postgres-acceptance.mts migrate

# Verify the production export against real migrated tables and a second, isolated restore database.
docker cp infra/living-evidence-production/export-research-record.sh "$container_name:/tmp/export-research-record.sh"
docker cp infra/living-evidence-production/restore-research-record.sh "$container_name:/tmp/restore-research-record.sh"
docker cp scripts/check-research-record-export.sh "$container_name:/tmp/check-research-record-export.sh"
docker exec "$container_name" bash /tmp/check-research-record-export.sh

docker cp infra/living-evidence-production/provision-research-access-role.sh \
  "$container_name:/tmp/provision-research-access-role"
docker cp "$temporary_dir/migrator-password" "$container_name:/tmp/migrator-password"
docker cp "$temporary_dir/access-password" "$container_name:/tmp/access-password"
docker exec \
  --env POSTGRES_USER=askrigor_migrator \
  --env POSTGRES_DB=askrigor_living_evidence \
  --env POSTGRES_PASSWORD_FILE=/tmp/migrator-password \
  --env ASKRIGOR_RESEARCH_ACCESS_PASSWORD_FILE=/tmp/access-password \
  "$container_name" sh /tmp/provision-research-access-role

docker cp infra/living-evidence-production/provision-research-review-role.sh \
  "$container_name:/tmp/provision-research-review-role"
docker cp "$temporary_dir/review-password" "$container_name:/tmp/review-password"
docker exec \
  --env POSTGRES_USER=askrigor_migrator \
  --env POSTGRES_DB=askrigor_living_evidence \
  --env POSTGRES_PASSWORD_FILE=/tmp/migrator-password \
  --env ASKRIGOR_RESEARCH_REVIEW_PASSWORD_FILE=/tmp/review-password \
  "$container_name" sh /tmp/provision-research-review-role

access_url="postgresql://askrigor_research_access:${access_password}@127.0.0.1:${host_port}/askrigor_living_evidence"
review_url="postgresql://askrigor_research_review:${review_password}@127.0.0.1:${host_port}/askrigor_living_evidence"
reader_url="postgresql://askrigor_reader:${reader_password}@127.0.0.1:${host_port}/askrigor_living_evidence"
DATABASE_URL="$admin_url" \
ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL="$access_url" \
ASKRIGOR_RESEARCH_REVIEW_DATABASE_URL="$review_url" \
ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL="$reader_url" \
  npx tsx scripts/research-contributor-access-postgres-acceptance.mts verify

# Gemini's sign-in (owner answer 386b): its sealed rows as the research-access role, after the same provisioning.
ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL="$access_url" \
ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL="$reader_url" \
  npx tsx scripts/gemini-sign-in-postgres-acceptance.mts

# The listener must survive real idle and checked-out connection loss and persist the next call as its restricted runtime role.
DATABASE_URL="$admin_url" \
ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL="$access_url" \
  npx tsx scripts/research-listener-postgres-acceptance.mts

# Rehearse an image rollback last, leaving migration 0060 in place. The fixture is
# the unmodified script from 6ad38dd8, also available in shallow CI checkouts.
docker exec -i \
  --env POSTGRES_USER=askrigor_migrator \
  --env POSTGRES_DB=askrigor_living_evidence \
  --env POSTGRES_PASSWORD_FILE=/tmp/migrator-password \
  --env ASKRIGOR_RESEARCH_REVIEW_PASSWORD_FILE=/tmp/review-password \
  "$container_name" sh -s < tests/fixtures/provision-research-review-role-pre-0060.sh

docker exec -i "$container_name" sh -c '
  PGPASSWORD="$(cat /tmp/review-password)" exec psql -X -v ON_ERROR_STOP=1 \
    -h 127.0.0.1 -U askrigor_research_review -d askrigor_living_evidence
' <<'SQL'
BEGIN;
DO $rollback$
BEGIN
  PERFORM * FROM living_evidence.decide_atlas_card_item(
    9012, 'finding', 1, 'rejected', repeat('a', 64), 'Rollback rehearsal.', now(), NULL, NULL, NULL, NULL);
  IF NOT EXISTS (
    SELECT 1 FROM living_evidence.inspect_atlas_cards(ARRAY[9012])
    WHERE card_number = 9012 AND item_kind = 'finding' AND item_number = 1
      AND decision = 'rejected' AND owner_reason = 'Rollback rehearsal.'
  ) THEN
    RAISE EXCEPTION 'Legacy review role could not read back its decision after rollback';
  END IF;
END;
$rollback$;
ROLLBACK;
SQL
echo "PASS: pre-0060 review provisioning restores legacy decision and inspection on the migrated schema"
