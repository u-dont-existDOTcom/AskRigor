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
