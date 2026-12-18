import { createHash } from "node:crypto";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { AnalysisDecisionMap, ReviewDecisionMap } from "@askrigor/contracts";

interface ValidatedMapReceipt {
  analysis_decision_map?: AnalysisDecisionMap;
  review_decision_map?: ReviewDecisionMap;
}

// Called only on the validated audit route. Use the first differing pair in map order,
// never a maximum spread chosen after looking at the results. Keep the auditor's
// free-text fields out of instructions, including when the outcome is in another language.
export function decisionMapResultNote(audit?: ValidatedMapReceipt): string {
  const map = audit?.analysis_decision_map ?? audit?.review_decision_map;
  if (!map) return "";
  const pipelines = new Map(map.pipelines.map((pipeline) => [pipeline.pipeline_id, pipeline] as const));
  const eligible = map.results_matrix.flatMap((row, index) => {
    const pipeline = pipelines.get(row.pipeline_id);
    if (!pipeline || pipeline.target_id !== row.target_id || pipeline.equivalence_status !== "equivalent" ||
        pipeline.unresolved_decision_ids.length !== 0 ||
        (pipeline.defensibility !== "core_defensible" && pipeline.defensibility !== "contested_defensible") ||
        row.estimate_value === undefined || !Number.isFinite(row.estimate_value)) return [];
    if (!(pipeline.pipeline_kind === "reported" && row.status === "reported") &&
        !(pipeline.pipeline_kind === "rerun" && row.status === "computed") &&
        !(pipeline.pipeline_kind === "reconstructed" && row.status === "reconstructed")) return [];
    return [{ row, pipeline, number: index + 1 }];
  });
  for (const primary of eligible) {
    if (primary.pipeline.role !== "primary" || primary.row.status !== "reported") continue;
    const other = eligible.find(({ row, pipeline }) =>
      pipeline.pipeline_id !== primary.pipeline.pipeline_id &&
      row.target_id === primary.row.target_id && row.outcome === primary.row.outcome &&
      row.effect_measure === primary.row.effect_measure && row.estimate_value !== primary.row.estimate_value);
    if (!other) continue;
    const contested = [primary, other].filter(({ pipeline }) => pipeline.defensibility === "contested_defensible")
      .map(({ number }) => number);
    return `The reported primary estimate was ${primary.row.estimate_value} (row ${primary.number}). ` +
      `For the same target, outcome and measure, one alternative gave ${other.row.estimate_value} ` +
      `(${other.pipeline.pipeline_kind}, row ${other.number}). The auditor judged both analyses defensible.` +
      (contested.length ? ` Contested analysis in row ${contested.join(" and ")}.` : "") +
      " Beside the result, explain in the answer’s language which choice changed, both estimates, " +
      "their provenance and uncertainty. These rows alone establish neither independent replication nor significance.";
  }
  return "";
}


// The complete validated map remains in the internal audit receipt (and any
// consented staged analysis). Only this bounded summary leaves in the MCP result.
export const decisionMapSummarySchema = z.object({
  map_version: z.literal("1.0"),
  scope: z.enum(["individual_study", "review_synthesis"]),
  sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  targets: z.number().int().nonnegative(),
  decision_nodes: z.number().int().nonnegative(),
  constraints: z.number().int().nonnegative(),
  pipelines: z.number().int().nonnegative(),
  results_matrix: z.number().int().nonnegative(),
}).strict();

export function compactDecisionMapResult(result: CallToolResult): CallToolResult {
  const body = result.structuredContent;
  if (result.isError || (body?.status !== "source_linked_study_audit_validated" &&
    body?.status !== "source_linked_review_audit_validated")) return result;
  const receipt = body.audit_receipt as (ValidatedMapReceipt & Record<string, unknown>) | undefined;
  if (!receipt) return result;
  const { analysis_decision_map, review_decision_map, ...ordinary } = receipt;
  const map = analysis_decision_map ?? review_decision_map;
  if (map === undefined) return result;
  const summary = decisionMapSummarySchema.parse({
    map_version: map.map_version, scope: map.scope,
    sha256: createHash("sha256").update(JSON.stringify(map), "utf8").digest("hex"),
    targets: map.targets.length, decision_nodes: map.decision_nodes.length,
    constraints: map.constraints.length, pipelines: map.pipelines.length, results_matrix: map.results_matrix.length,
  });
  return { ...result, structuredContent: { ...body, audit_receipt: ordinary, decision_map_summary: summary } };
}
