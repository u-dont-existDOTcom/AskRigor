// Local, no-network helper: input is a privately held JSON packet, output contains only structural status.
import { validateClaimPacket } from "../apps/research-mcp/src/claim-completeness.js";
import { readFileSync } from "node:fs";
let report;
try { report = validateClaimPacket(JSON.parse(readFileSync(0, "utf8"))); }
catch { report = { status: "incomplete", problems: ["Invalid JSON input."] }; }
console.log(JSON.stringify(report));
process.exitCode = report.status === "structurally_complete" ? 0 : 1;
