import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { ResearchOperationHandler } from "./research-operation.js";
import { verifyResearchReceipt } from "./research-receipts.js";

/** Set on a separate evaluation process before it starts. A tool input cannot change the mode. */
export function blindEvaluationEnabled(value = process.env.ASKRIGOR_BLIND_EVALUATION): boolean {
  return value?.trim() === "enabled";
}

const unavailable = new Set([
  "search_research_frontiers", "get_research_frontier", "submit_research_contribution",
  "review_research_contribution", "review_evidence_gap_submissions", "submit_lesson_candidate",
  "save_research_findings",
]);

export function blindRefusal(): CallToolResult {
  return { isError: true, content: [{ type: "text", text:
    "Blind evaluation. Atlas access, prior research and publication are disabled. Continue with independent " +
    "sources. Do not use an earlier Atlas receipt or retry this operation in the evaluation." }] };
}

/** Deny access before even opening a cache, a fallback reader, a review tool or a save queue. */
export function blindOperation(name: string, run: ResearchOperationHandler): ResearchOperationHandler {
  if (unavailable.has(name)) return async () => blindRefusal();
  if (name !== "manage_research_access") return run;
  return async (input, extra) => {
    if (input.action !== "inspect" && input.action !== "register_plain_answer" && input.action !== "plan_research") {
      return blindRefusal();
    }
    return run(input, extra);
  };
}

/** The signed test marker must win over any top-level or nested request to save. Never rewrite the caller's object. */
export function blindFinalInput(input: Record<string, unknown>): Record<string, unknown> {
  const isolated = { ...input, findings_save: "off" };
  let later = input.later_inputs;
  const encoded = typeof later === "string";
  if (typeof later === "string") {
    try { later = JSON.parse(later); } catch { return isolated; }
  }
  if (later === null || typeof later !== "object" || Array.isArray(later) || !Object.hasOwn(later, "findings_save")) {
    return isolated;
  }
  const { findings_save: _ignored, ...rest } = later as Record<string, unknown>;
  return { ...isolated, later_inputs: encoded ? JSON.stringify(rest) : rest };
}

export function importsAtlas(input: { atlas_reuse?: readonly unknown[] | undefined; receipts: readonly string[] },
  secret: string | undefined): boolean {
  if (input.atlas_reuse?.length) return true;
  return secret !== undefined && input.receipts.some(token => {
    const receipt = verifyResearchReceipt(token, { secret });
    return receipt.ok && receipt.kind === "atlas_lookup";
  });
}
