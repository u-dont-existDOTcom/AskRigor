// Private local execution only; never run in CI or on the AskRigor server.
// Pass --confirm-authorized-subscription-only only after the person authorized this exact packet's transfer to Claude
// and verified that subscription usage will not incur additional charges (including disabled extra usage).
import { readFileSync } from "node:fs";
import { reviewWithClaude } from "./lib/claim-completeness-claude.mjs";
let report;
try {
  const consent = process.argv.slice(2).length === 1 && process.argv[2] === "--confirm-authorized-subscription-only";
  report = consent ? reviewWithClaude(JSON.parse(readFileSync(0, "utf8")), true)
    : { status: "unavailable", reason: "specific_transfer_and_subscription_consent_required" };
} catch { report = { status: "unavailable", reason: "invalid_json_or_local_failure" }; }
console.log(JSON.stringify(report));
process.exitCode = report.status === "caller_review_received" ? 0 : 1;
