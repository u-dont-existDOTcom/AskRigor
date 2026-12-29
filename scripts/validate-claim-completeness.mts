// Local no-network helper. Default strict; opt-in uniquely binds only unchanged source passages.
import { validateClaimPacket, normalizeClaimPacketReferences } from "../apps/research-mcp/src/claim-completeness.js";
import { readFileSync } from "node:fs";
let report;
try {
  const args = process.argv.slice(2), raw = JSON.parse(readFileSync(0, "utf8"));
  if (args.length === 0) report = validateClaimPacket(raw);
  else if (args.length === 1 && args[0] === "--resolve-unique") {
    const r = normalizeClaimPacketReferences(raw);
    report = { ...r.validation, normalization: r.status, bindings: r.bindings, remapped_count: r.bindings.filter(b => b.status === "remapped").length };
    if (r.status !== "normalized") report.status = "incomplete";
  } else report = { status: "incomplete", problems: ["Unknown option."] };
} catch { report = { status: "incomplete", problems: ["Invalid JSON input."] }; }
console.log(JSON.stringify(report));
process.exitCode = report.status === "structurally_complete" ? 0 : 1;
