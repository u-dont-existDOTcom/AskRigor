// Local only. Reads private source/answer/review and returns private mechanical binding output.
import { readFileSync } from "node:fs";
import { applyTargetedReview } from "../apps/research-mcp/src/targeted-claim-review.js";
let result;
try { result = applyTargetedReview(JSON.parse(readFileSync(0, "utf8"))); }
catch { result = { status: "invalid_packet", applied: 0, issues: [], bindings: [] }; }
console.log(JSON.stringify(result));
process.exitCode = result.status === "structurally_bound" ? 0 : 1;
