#!/usr/bin/env bash
set -Eeuo pipefail

# Match ci.yml and the other PostgreSQL acceptance wrappers.
postgres_image="postgres:17.6-alpine@sha256:747d5ed1fdeeb124b880fbe3d7c6557d2c4064ae41d6b6297d417882effce4be"
umask 077
temporary_dir="$(mktemp -d -t askrigor-postgres-test-files.XXXXXX)"
container_name="${temporary_dir##*/}"
cleanup() {
  docker rm --force "$container_name" >/dev/null 2>&1 || true
  rm -rf -- "$temporary_dir"
}
trap cleanup EXIT

git ls-files -z -- ':(glob)tests/*.postgres.test.ts' > "$temporary_dir/files"
mapfile -d '' -t files < "$temporary_dir/files"
if (( ${#files[@]} == 0 )); then
  echo "No tracked tests/*.postgres.test.ts files found" >&2
  exit 1
fi

openssl rand -hex 32 > "$temporary_dir/password"
password="$(tr -d '\r\n' < "$temporary_dir/password")"
report="$temporary_dir/test-result.json"
for file in "${files[@]}"; do
  echo "Running $file in its own empty PostgreSQL database"
  docker run --detach --name "$container_name" \
    --env POSTGRES_DB=askrigor_test --env POSTGRES_USER=askrigor_test \
    --env POSTGRES_PASSWORD_FILE=/run/secrets/postgres-password \
    --mount "type=bind,src=$temporary_dir/password,dst=/run/secrets/postgres-password,readonly" \
    --tmpfs /var/lib/postgresql/data --publish 127.0.0.1::5432 \
    "$postgres_image" >/dev/null

  ready=false
  for _ in $(seq 1 45); do
    if docker exec "$container_name" pg_isready --host 127.0.0.1 \
      --username askrigor_test --dbname askrigor_test >/dev/null 2>&1; then
      ready=true
      break
    fi
    sleep 1
  done
  if [[ "$ready" != true ]]; then
    echo "PostgreSQL test container did not become ready" >&2
    exit 1
  fi
  port="$(docker port "$container_name" 5432/tcp | sed -E 's/.*:([0-9]+)$/\1/')"
  if [[ ! "$port" =~ ^[0-9]+$ ]]; then
    echo "Could not resolve PostgreSQL test port" >&2
    exit 1
  fi

  # Vitest itself returns success for a wholly skipped file. Require a fresh
  # JSON report for this exact file, with at least one test and every test passed.
  rm -f -- "$report"
  ASKRIGOR_PERSON_PG_URL="postgresql://askrigor_test:${password}@127.0.0.1:${port}/askrigor_test" \
    npm run test:run -- "$file" --reporter=default --reporter=json --outputFile.json="$report"
  jq -er --arg file "$file" '
    if .success == true and (.testResults | length) == 1 and
      (.testResults[0].name | endswith("/" + $file)) and
      .numTotalTests > 0 and .numPassedTests == .numTotalTests and
      .numPendingTests == 0 and .numTodoTests == 0 and .numFailedTests == 0
    then "PASS: \($file): \(.numPassedTests) tests passed, none skipped"
    else error("\($file): incomplete run (\(.numPassedTests) passed, \(.numPendingTests) skipped, \(.numTodoTests) todo, \(.numFailedTests) failed, \(.numTotalTests) total)")
    end
  ' "$report"
  docker rm --force "$container_name" >/dev/null
done
