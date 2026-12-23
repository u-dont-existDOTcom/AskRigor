#!/usr/bin/env bash
# Isolated test-only PostgreSQL. No production URL or external provider can be used.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
image="postgres:17.6-alpine@sha256:747d5ed1fdeeb124b880fbe3d7c6557d2c4064ae41d6b6297d417882effce4be"
docker image inspect "$image" >/dev/null
work="$(mktemp -d "$PWD/.credit-fixture.XXXXXXXXXXXX")"
name="askrigor-credit-fixture-${work##*.}"
volume="${name}-data"
container=""
created_volume=false
cleanup(){
  if [[ -n "$container" ]]; then docker rm --force "$container" >/dev/null 2>&1 || true; fi
  if [[ "$created_volume" == true ]]; then docker volume rm "$volume" >/dev/null 2>&1 || true; fi
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
umask 077
openssl rand -hex 32 >"$work/password"
password="$(tr -d '\r\n' <"$work/password")"
if docker volume inspect "$volume" >/dev/null 2>&1; then echo "Fixture volume name collision" >&2; exit 1; fi
docker volume create "$volume" >/dev/null
created_volume=true
container="$(docker run --pull=never --detach --name "$name" \
  --env POSTGRES_DB=askrigor_credit_fixture --env POSTGRES_USER=credit_fixture \
  --env POSTGRES_PASSWORD_FILE=/run/secrets/password \
  --mount "type=bind,src=$work/password,dst=/run/secrets/password,readonly" \
  --mount "type=volume,src=$volume,dst=/var/lib/postgresql/data" \
  --publish 127.0.0.1::5432 "$image")"
ready(){
  for _ in $(seq 1 45); do
    if docker exec "$container" pg_isready --host 127.0.0.1 --username credit_fixture --dbname askrigor_credit_fixture >/dev/null 2>&1; then return; fi
    sleep 1
  done
  echo "Synthetic PostgreSQL did not start" >&2; exit 1
}
connect_fixture(){
  ready
  for _ in $(seq 1 30); do
    port="$(docker port "$container" 5432/tcp | sed -E 's/.*:([0-9]+)$/\1/')"
    if [[ "$port" =~ ^[0-9]+$ ]]; then
      export ASKRIGOR_SYNTHETIC_CREDIT_PG_URL="postgresql://credit_fixture:${password}@127.0.0.1:${port}/askrigor_credit_fixture"
      if node --input-type=module -e 'import pg from "pg"; const c=new pg.Client({connectionString:process.env.ASKRIGOR_SYNTHETIC_CREDIT_PG_URL,connectionTimeoutMillis:1000}); try{await c.connect(); await c.query("SELECT 1");}catch{process.exitCode=1}finally{await c.end().catch(()=>{})}' >/dev/null 2>&1; then return; fi
    fi
    sleep 1
  done
  echo "Synthetic PostgreSQL loopback endpoint did not become ready" >&2; exit 1
}
run_phase(){
  local phase="$1" suite="$2" minimum="$3" report="$work/$1.json"
  ASKRIGOR_SYNTHETIC_CREDIT_PHASE="$phase" timeout 120 npx --no-install vitest run --maxWorkers=2 \
    --reporter=default --reporter=json --outputFile.json="$report" tests/unified-credit-postgres.test.ts
  # A green run of the three non-database checks is not a database acceptance.
  node --input-type=module - "$report" "$suite" "$minimum" <<'JS'
import { readFileSync } from "node:fs";
const [file, suite, minimum] = process.argv.slice(2);
const report = JSON.parse(readFileSync(file, "utf8"));
const cases = report.testResults.flatMap(result => result.assertionResults)
  .filter(result => result.ancestorTitles.includes(suite));
if (report.success !== true || cases.length < Number(minimum) || cases.some(result => result.status !== "passed")) {
  console.error("Incomplete synthetic PostgreSQL suite:", suite, cases.length, "cases reported");
  process.exit(1);
}
console.log(suite + ": " + cases.length + " database cases passed");
JS
}
connect_fixture
run_phase initial "isolated durable credit journal — real PostgreSQL and fake notifications" 43
docker restart --time 5 "$container" >/dev/null
connect_fixture
run_phase restart "same PostgreSQL database after actual restart" 6
echo "Synthetic PostgreSQL transaction and database restart checks complete"
