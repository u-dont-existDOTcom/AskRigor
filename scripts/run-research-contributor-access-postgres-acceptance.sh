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
openssl rand -hex 32 >"$temporary_dir/maintainer-password"
migrator_password="$(tr -d '\r\n' <"$temporary_dir/migrator-password")"
access_password="$(tr -d '\r\n' <"$temporary_dir/access-password")"
review_password="$(tr -d '\r\n' <"$temporary_dir/review-password")"
reader_password="$(tr -d '\r\n' <"$temporary_dir/reader-password")"
maintainer_password="$(tr -d '\r\n' <"$temporary_dir/maintainer-password")"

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

# The shared diagnostic reader already exists on the deployed schema; migrations grant its existing privileges.
docker exec "$container_name" psql -Xq -v ON_ERROR_STOP=1 -U askrigor_migrator -d askrigor_living_evidence \
  -c 'CREATE ROLE askrigor_error_log_reader NOLOGIN'
DATABASE_URL="$admin_url" npx tsx \
  scripts/research-contributor-access-postgres-acceptance.mts migrate

# Verify the production export against real migrated tables and a second, isolated restore database.
docker cp infra/living-evidence-production/export-research-record.sh "$container_name:/tmp/export-research-record.sh"
docker cp infra/living-evidence-production/restore-research-record.sh "$container_name:/tmp/restore-research-record.sh"
docker cp scripts/check-research-record-export.sh "$container_name:/tmp/check-research-record-export.sh"
docker exec "$container_name" bash /tmp/check-research-record-export.sh
# Run the actual restore cleanup CLI from the hosted Node process, not the PostgreSQL-only container.
for attempt in 1 2; do
  counts=$(ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA \
    ASKRIGOR_LIVING_EVIDENCE_WRITER_DATABASE_URL="$admin_url" npx tsx apps/research-mcp/src/research-input-cleanup-cli.ts record_restore_test)
  node -e 'const c=JSON.parse(process.argv[1]); if(c.steps_changed !== Number(process.argv[2])) process.exit(1)' "$counts" "$((2-attempt))"
done
docker exec "$container_name" psql -XqAt -v ON_ERROR_STOP=1 -U askrigor_migrator -d record_restore_test \
  -c "SELECT count(*) FROM living_evidence.research_record_steps WHERE arguments_text LIKE '%synthetic-legacy-page%'" | grep -x 0
docker exec "$container_name" psql -XqAt -v ON_ERROR_STOP=1 -U askrigor_migrator -d record_restore_test \
  -c "SELECT count(*) FROM living_evidence.research_record_steps WHERE arguments_text LIKE '%page_marker:v1:%'" | grep -x 1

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

# Real maintainer provisioning after migration: run it twice to test reconciliation and retry, with synthetic
# credentials passed only on stdin. Later readers must NOT repair privileges themselves.
for attempt in 1 2; do
  docker exec -i \
    --env POSTGRES_USER=askrigor_migrator \
    --env POSTGRES_DB=askrigor_living_evidence \
    --env POSTGRES_PASSWORD_FILE=/tmp/migrator-password \
    "$container_name" sh /tmp/provision-research-access-role --error-log-maintainer < "$temporary_dir/maintainer-password"
done

maintainer_url="postgresql://askrigor_error_log_maintainer:${maintainer_password}@127.0.0.1:${host_port}/askrigor_living_evidence"
access_url="postgresql://askrigor_research_access:${access_password}@127.0.0.1:${host_port}/askrigor_living_evidence"
review_url="postgresql://askrigor_research_review:${review_password}@127.0.0.1:${host_port}/askrigor_living_evidence"
reader_url="postgresql://askrigor_reader:${reader_password}@127.0.0.1:${host_port}/askrigor_living_evidence"
DATABASE_URL="$admin_url" \
ASKRIGOR_RESEARCH_ACCESS_DATABASE_URL="$access_url" \
ASKRIGOR_RESEARCH_REVIEW_DATABASE_URL="$review_url" \
ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL="$reader_url" \
ASKRIGOR_ERROR_LOG_MAINTAINER_DATABASE_URL="$maintainer_url" \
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

# The old script predates the three new grants. Follow the rollback runbook.
docker exec -i "$container_name" sh -c '
  PGPASSWORD="$(cat /tmp/migrator-password)" exec psql -X -v ON_ERROR_STOP=1 \
    -h 127.0.0.1 -U askrigor_migrator -d askrigor_living_evidence
' <<'SQL'
REVOKE EXECUTE ON FUNCTION living_evidence.inspect_atlas_cards_with_role(integer[]),
  living_evidence.decide_atlas_card_item_with_role(
    integer, text, integer, text, text, text, timestamptz, uuid, jsonb, text, text, text, text),
  living_evidence.atlas_published_positions(text[])
FROM askrigor_research_review;
SQL

docker exec -i "$container_name" sh -c '
  PGPASSWORD="$(cat /tmp/review-password)" exec psql -X -v ON_ERROR_STOP=1 \
    -h 127.0.0.1 -U askrigor_research_review -d askrigor_living_evidence
' <<'SQL'
BEGIN;
DO $rollback$
DECLARE
  accepted_number text;
  original_number text;
  adopted record;
  digest text;
  reviewed_card integer;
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
  -- The old service supplies just the digest as argument two, with no publicationDigest key.
  -- Exercise a signed decision and a legacy NULL digest (the old service only writes the latter).
  FOREACH reviewed_card IN ARRAY ARRAY[9003, 9006] LOOP
    digest := encode(sha256(convert_to('synthetic-publication-content:' || reviewed_card, 'UTF8')), 'hex');
    SELECT public_number INTO STRICT accepted_number FROM living_evidence.inspect_atlas_cards(ARRAY[reviewed_card])
      WHERE item_kind = 'finding' AND item_number = 1 AND decision = 'accepted';
    SELECT publication_number INTO STRICT original_number FROM living_evidence.publish_atlas_findings(
      70000 + reviewed_card, digest, '[{"findingNumber":1,"published":{},"state":"unreviewed"}]', now(), false)
      WHERE outcome = 'published';
    SELECT * INTO STRICT adopted FROM living_evidence.publish_atlas_findings(
      reviewed_card, digest, jsonb_build_array(jsonb_build_object('findingNumber', 1, 'published', '{}'::jsonb,
        'state', 'accepted', 'atlasNumber', accepted_number, 'shownBy', 'owner_action', 'reviewedDuplicate', true)),
      now(), false);
    IF adopted.outcome IS DISTINCT FROM 'reviewed_duplicate' OR adopted.publication_number <> original_number
       OR adopted.card_number <> reviewed_card OR adopted.state <> 'accepted'
       OR adopted.atlas_number IS DISTINCT FROM accepted_number THEN
      RAISE EXCEPTION 'Legacy publish did not adopt the existing publication';
    END IF;
  END LOOP;
END;
$rollback$;
ROLLBACK;
SQL
echo "PASS: pre-0060 review provisioning restores legacy decision, inspection and duplicate adoption on the migrated schema"
