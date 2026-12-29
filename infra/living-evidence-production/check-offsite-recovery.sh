#!/usr/bin/env bash
set -euo pipefail
stay() { echo "STAY CLOSED: $*" >&2; exit 1; }
compose=(docker compose --project-name askrigor --file /opt/askrigor/compose.yaml --file /opt/askrigor/compose.living-evidence.yaml)
date=$("${compose[@]}" exec -T research-mcp node -e '
const env = process.env;
for (const name of ["ATLAS_PARTICIPATION", "ATLAS_RESEARCH_REQUESTS", "ATLAS_RESEARCH_REQUESTS_PLUGIN",
                    "PUBLIC_DOSSIERS", "EVIDENCE_GAP_INTAKE_ENABLED"]) {
  if (env["ASKRIGOR_" + name] !== "off") { console.error("STAY CLOSED: ASKRIGOR_" + name + " is not explicitly off"); process.exit(1); }
}
for (const [prefix, enabled, schema] of [["LIVING_EVIDENCE_READER", "LIVING_EVIDENCE_REUSE", "LIVING_EVIDENCE_SCHEMA"],
  ["RESEARCH_ACCESS", "RESEARCH_ACCESS", "RESEARCH_ACCESS_DATABASE_SCHEMA"], ["RESEARCH_REVIEW", "RESEARCH_REVIEW", "RESEARCH_REVIEW_DATABASE_SCHEMA"],
  ["EVIDENCE_GAP", "EVIDENCE_GAP_INTAKE", "EVIDENCE_GAP_DATABASE_SCHEMA"]]) {
  const key = "ASKRIGOR_" + prefix + "_DATABASE_URL";
  if (env["ASKRIGOR_" + enabled + "_ENABLED"] !== "true" && !env[key]) continue;
  try {
    const url = new URL(env[key].trim());
    if (!["postgres:", "postgresql:"].includes(url.protocol) || url.hostname !== "living-evidence-postgres" ||
        !["", "5432"].includes(url.port) || url.pathname !== "/askrigor_living_evidence" ||
        [...url.searchParams.keys()].some(k => k !== "sslmode") || (env["ASKRIGOR_" + schema]?.trim() || "living_evidence") !== "living_evidence") throw Error();
  } catch { console.error("STAY CLOSED: " + key + " does not point to the restored database/schema"); process.exit(1); }
}
const date = env.ASKRIGOR_RECOVERY_COPY_DATE;
if (!date || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(date) || !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().replace(".000Z", "Z") !== date) {
  console.error("STAY CLOSED: missing or invalid copy date"); process.exit(1);
}
console.log(date);
') || stay "could not verify the running service settings"
marker=$("${compose[@]}" exec -T living-evidence-postgres sh -eu -c '
PGPASSWORD=$(tr -d "\r\n" < "$POSTGRES_PASSWORD_FILE") psql -XqAt -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$POSTGRES_USER" -d askrigor_living_evidence -c "SELECT copy_date FROM living_evidence.offsite_recovery_marker WHERE singleton AND reset_done;"' 2>/dev/null) || stay "could not read the reset marker"
[[ $marker == "$date" ]] || stay "no completed reset marker for the configured copy date"
echo "OPEN"
