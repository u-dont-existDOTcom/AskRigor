import { z } from "zod";

// Bound the normalized UTF-8 JSON in addition to the individual item limits. The full map is
// retained inside a JSON-encoded audit section, not sent back by the validation tool.
export const DECISION_MAP_MAX_BYTES = 9_500;

const nonEmptyText = (maximum: number) => z.string().trim().min(1).max(maximum);
const identifierSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/);
const evidenceBlockIdSchema = z.string().regex(/^(?:jats|pdf|direct)_[0-9]{6}_[a-f0-9]{12}$/);
const evidenceBlockIdsSchema = z.array(evidenceBlockIdSchema).max(100).optional();

const defensibilitySchema = z.enum([
  "core_defensible",
  "contested_defensible",
  "unsupported",
  "unknown",
]);
const optionDispositionSchema = z.enum(["included", "excluded", "deferred", "unresolved"]);
const decisionTimingSchema = z.enum([
  "before_outcome_visibility",
  "after_outcome_visibility",
  "unclear",
  "not_applicable",
]);
const protocolStatusSchema = z.enum([
  "prespecified",
  "amended_before_outcome_visibility",
  "post_hoc_after_outcome_visibility",
  "not_applicable",
  "unclear",
]);
const coverageStateSchema = z.enum([
  "reported_only",
  "reconstructed_from_report",
  "rerunnable_from_data_code",
  "not_reported",
  "inaccessible",
  "sampled_not_exhaustive",
]);
const pipelineKindSchema = z.enum([
  "reported",
  "reconstructed",
  "rerun",
  "hypothetical",
  "unavailable",
]);
const resultStatusSchema = z.enum([
  "reported",
  "reconstructed",
  "computed",
  "not_reported",
  "failed",
  "unavailable",
]);
const similaritySchema = z.enum(["high", "moderate", "low", "unknown", "not_assessed"]);
const decisionBasisSchema = z.enum([
  "protocol_or_registry",
  "statistical_analysis_plan",
  "methods_or_supplement",
  "code_or_data",
  "auditor_reconstruction",
  "not_reported",
  "unclear",
]);
const epistemicPhaseSchema = z.enum(["DEVELOPMENT", "VALIDATION", "MIXED", "UNCLEAR"]);
const phaseAnswerSchema = z.enum(["yes", "no", "unclear", "not_applicable"]);

const targetSchema = z.object({
  target_id: identifierSchema,
  estimand: nonEmptyText(500),
  population: nonEmptyText(500),
  exposure_or_program: nonEmptyText(500),
  comparator: nonEmptyText(500),
  outcome: nonEmptyText(500),
  time_origin: nonEmptyText(240),
  time_horizon: nonEmptyText(240),
  setting: nonEmptyText(240),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

const optionSchema = z.object({
  option_id: identifierSchema,
  description: nonEmptyText(500),
  rationale: nonEmptyText(1000),
  defensibility: defensibilitySchema,
  disposition: optionDispositionSchema,
  source_or_authority: nonEmptyText(500).optional(),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

const constraintSchema = z.object({
  constraint_id: identifierSchema,
  from_option_id: identifierSchema,
  to_option_id: identifierSchema,
  relation: z.enum(["requires", "excludes", "compatible_with", "incompatible_with"]),
  rationale: nonEmptyText(1000),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

const runManifestSchema = z.object({
  data_version: nonEmptyText(240),
  code_version: nonEmptyText(240),
  software_environment: nonEmptyText(500),
  executed_at: z.string().datetime({ offset: true }),
  random_seed: nonEmptyText(120).optional(),
  output_locator: nonEmptyText(500).optional(),
}).strict();

const pipelineSchema = z.object({
  pipeline_id: identifierSchema,
  target_id: identifierSchema,
  role: z.enum(["primary", "sensitivity", "alternative", "other"]),
  option_ids: z.array(identifierSchema).min(1).max(100),
  unresolved_decision_ids: z.array(identifierSchema).max(100),
  defensibility: defensibilitySchema,
  defensibility_rationale: nonEmptyText(1000),
  equivalence_status: z.enum(["equivalent", "non_equivalent", "uncertain"]),
  equivalence_rationale: nonEmptyText(1000),
  coverage_state: coverageStateSchema,
  pipeline_kind: pipelineKindSchema,
  execution_note: nonEmptyText(1000),
  analyst_provenance: z.enum([
    "study_authors",
    "review_authors",
    "independent_analyst",
    "auditor_reconstruction",
    "hypothetical",
    "unknown",
  ]),
  analyst_group_id: identifierSchema.optional(),
  run_manifest: runManifestSchema.optional(),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

const resultSchema = z.object({
  result_id: identifierSchema,
  target_id: identifierSchema,
  pipeline_id: identifierSchema,
  outcome: nonEmptyText(300),
  effect_measure: nonEmptyText(120),
  estimate_value: z.number().finite().optional(),
  estimate_text: nonEmptyText(300).optional(),
  interval: z.object({
    lower: z.number().finite(),
    upper: z.number().finite(),
    interval_type: z.enum(["confidence", "credible", "prediction", "compatibility", "other"]),
    level_percent: z.number().positive().max(100).optional(),
    note: nonEmptyText(500).optional(),
  }).strict().optional(),
  decision_thresholds: z.array(z.object({
    label: nonEmptyText(200),
    value: z.number().finite().nullable().optional(),
    unit: nonEmptyText(80).optional(),
    interpretation: nonEmptyText(500),
  }).strict()).max(20).optional(),
  diagnostics: z.array(nonEmptyText(500)).max(30).optional(),
  status: resultStatusSchema,
  failure_reason: nonEmptyText(1000).optional(),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

const riskSchema = z.object({
  risk_id: identifierSchema,
  description: nonEmptyText(1000),
  affected_pipeline_ids: z.array(identifierSchema).min(1).max(200),
  status: z.enum(["identified", "possible", "not_identified", "unknown"]),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

const pipelinePairSchema = z.array(identifierSchema).length(2);

const pipelineRelationshipSchema = z.object({
  relationship_id: identifierSchema,
  pipeline_ids: pipelinePairSchema,
  pipeline_similarity: similaritySchema,
  pipeline_similarity_basis: nonEmptyText(1000),
  dataset_relationship: z.enum([
    "same_dataset",
    "overlapping_datasets",
    "independent_datasets",
    "unknown",
  ]),
  dataset_similarity: similaritySchema,
  dataset_similarity_basis: nonEmptyText(1000),
  analyst_relationship: z.enum([
    "same_analyst_or_team",
    "independent_analysts",
    "partially_overlapping_team",
    "unknown",
    "not_assessed",
  ]),
  analyst_relationship_basis: nonEmptyText(1000),
  shared_or_overlapping_steps: z.array(nonEmptyText(300)).max(30),
  notes: nonEmptyText(1000),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

const dependenceAssessmentSchema = z.object({
  relationship_coverage: z.enum([
    "all_material_pairs_assessed",
    "selected_pairs_assessed",
    "not_assessed",
    "not_applicable_single_pipeline",
    "unclear",
  ]),
  relationship_coverage_rationale: nonEmptyText(1000),
  pipeline_relationships: z.array(pipelineRelationshipSchema).max(500),
  unassessed_pipeline_pairs: z.array(pipelinePairSchema).max(500),
  common_mode_bias: z.array(riskSchema).max(100),
  untested_assumptions: z.array(riskSchema).max(100),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

const validationManifestSchema = z.object({
  epistemic_phase: epistemicPhaseSchema,
  analysis_plan_status: z.enum([
    "frozen_before_validation",
    "not_frozen",
    "unclear",
    "not_applicable",
  ]),
  validation_data_independence: z.enum([
    "independent",
    "reused_development",
    "unclear",
    "not_applicable",
  ]),
  validation_used_for_retuning: phaseAnswerSchema,
  notes: nonEmptyText(1000),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

const universeCoverageSchema = z.object({
  status: z.enum(["declared_complete", "partial", "sampled", "not_attempted", "blocked"]),
  rationale: nonEmptyText(1000),
  omitted_or_unresolved_alternatives: z.array(nonEmptyText(500)).max(100),
  evidence_block_ids: evidenceBlockIdsSchema,
}).strict();

function createDecisionMapSchema<
  TScope extends "individual_study" | "review_synthesis",
  TLayers extends readonly [string, ...string[]],
>(scope: TScope, layers: TLayers) {
  const decisionNodeSchema = z.object({
    decision_id: identifierSchema,
    layer: z.enum(layers),
    target_ids: z.array(identifierSchema).min(1).max(30),
    question: nonEmptyText(500),
    rationale: nonEmptyText(1000),
    selection_mode: z.enum(["single", "multiple"]),
    decision_timing: decisionTimingSchema,
    protocol_status: protocolStatusSchema,
    decision_basis: decisionBasisSchema,
    decision_basis_note: nonEmptyText(1000),
    options: z.array(optionSchema).min(2).max(30),
    evidence_block_ids: evidenceBlockIdsSchema,
  }).strict();

  return z.object({
    map_version: z.literal("1.0"),
    scope: z.literal(scope),
    targets: z.array(targetSchema).min(1).max(30),
    decision_nodes: z.array(decisionNodeSchema).min(1).max(100),
    constraints: z.array(constraintSchema).max(200),
    pipelines: z.array(pipelineSchema).min(1).max(200),
    results_matrix: z.array(resultSchema).min(1).max(500),
    dependence_assessment: dependenceAssessmentSchema,
    validation_manifest: validationManifestSchema,
    universe_coverage: universeCoverageSchema,
  }).strict().superRefine((map, context) => {
    if (new TextEncoder().encode(JSON.stringify(map)).byteLength > DECISION_MAP_MAX_BYTES) {
      context.addIssue({ code: "custom", message: `Keep the decision map within ${DECISION_MAP_MAX_BYTES} UTF-8 JSON bytes. Shorten the map or omit it for a routine audit.` });
      return;
    }
    const issue = (path: (string | number)[], message: string) => {
      context.addIssue({ code: "custom", path, message });
    };
    const ensureUnique = (
      values: string[],
      path: (string | number)[],
      label: string,
    ) => {
      const seen = new Set<string>();
      values.forEach((value, index) => {
        if (seen.has(value)) issue([...path, index], `${label} must be unique`);
        seen.add(value);
      });
    };

    const targetIds = map.targets.map((target) => target.target_id);
    const targetIdSet = new Set(targetIds);
    const sourceBlockIds = new Set<string>();
    const collectEvidence = (ids?: string[]) => ids?.forEach((id) => sourceBlockIds.add(id));
    map.targets.forEach((target) => collectEvidence(target.evidence_block_ids));
    map.decision_nodes.forEach((node) => {
      collectEvidence(node.evidence_block_ids);
      node.options.forEach((option) => collectEvidence(option.evidence_block_ids));
    });
    map.constraints.forEach((constraint) => collectEvidence(constraint.evidence_block_ids));
    map.pipelines.forEach((pipeline) => collectEvidence(pipeline.evidence_block_ids));
    map.results_matrix.forEach((result) => collectEvidence(result.evidence_block_ids));
    collectEvidence(map.dependence_assessment.evidence_block_ids);
    map.dependence_assessment.pipeline_relationships.forEach((relationship) =>
      collectEvidence(relationship.evidence_block_ids),
    );
    map.dependence_assessment.common_mode_bias.forEach((risk) => collectEvidence(risk.evidence_block_ids));
    map.dependence_assessment.untested_assumptions.forEach((risk) => collectEvidence(risk.evidence_block_ids));
    collectEvidence(map.validation_manifest.evidence_block_ids);
    collectEvidence(map.universe_coverage.evidence_block_ids);
    if (sourceBlockIds.size === 0) {
      issue(["targets"], "A decision map must cite at least one source block from the acquired document.");
    }
    ensureUnique(targetIds, ["targets"], "target_id");

    type DecisionNode = (typeof map.decision_nodes)[number];
    type DecisionOption = DecisionNode["options"][number];
    type Pipeline = (typeof map.pipelines)[number];

    const nodeById = new Map<string, DecisionNode>();
    const optionById = new Map<string, {
      node: DecisionNode;
      nodeIndex: number;
      option: DecisionOption;
      optionIndex: number;
    }>();
    const decisionIds = map.decision_nodes.map((node) => node.decision_id);
    ensureUnique(decisionIds, ["decision_nodes"], "decision_id");

    map.decision_nodes.forEach((node, nodeIndex) => {
      nodeById.set(node.decision_id, node);
      ensureUnique(node.target_ids, ["decision_nodes", nodeIndex, "target_ids"], "target_id");
      node.target_ids.forEach((targetId, targetIndex) => {
        if (!targetIdSet.has(targetId)) {
          issue(
            ["decision_nodes", nodeIndex, "target_ids", targetIndex],
            `Unknown target_id: ${targetId}`,
          );
        }
      });

      if (
        node.decision_timing === "after_outcome_visibility" &&
        ["prespecified", "amended_before_outcome_visibility"].includes(node.protocol_status)
      ) {
        issue(
          ["decision_nodes", nodeIndex, "protocol_status"],
          "A decision made after outcome visibility cannot be classified as prespecified or amended before outcome visibility.",
        );
      }
      if (
        node.decision_timing === "before_outcome_visibility" &&
        node.protocol_status === "post_hoc_after_outcome_visibility"
      ) {
        issue(
          ["decision_nodes", nodeIndex, "protocol_status"],
          "A decision made before outcome visibility cannot be classified as post hoc after outcome visibility.",
        );
      }
      if (
        node.decision_timing === "not_applicable" &&
        !["not_applicable", "unclear"].includes(node.protocol_status)
      ) {
        issue(
          ["decision_nodes", nodeIndex, "protocol_status"],
          "A not-applicable decision timing must use a not-applicable or unclear protocol status.",
        );
      }
      if (
        node.decision_basis === "not_reported" &&
        node.decision_timing !== "unclear" &&
        node.decision_timing !== "not_applicable"
      ) {
        issue(
          ["decision_nodes", nodeIndex, "decision_timing"],
          "When the decision basis is not reported, its timing cannot be asserted without another source.",
        );
      }
      if (
        ["protocol_or_registry", "statistical_analysis_plan", "methods_or_supplement", "code_or_data"].includes(node.decision_basis) &&
        !node.evidence_block_ids?.length
      ) {
        issue(
          ["decision_nodes", nodeIndex, "evidence_block_ids"],
          "A source-reported decision basis must cite the source blocks that establish it.",
        );
      }

      node.options.forEach((option, optionIndex) => {
        if (
          ["core_defensible", "contested_defensible"].includes(option.defensibility) &&
          !option.evidence_block_ids?.length &&
          option.source_or_authority === undefined
        ) {
          issue(
            ["decision_nodes", nodeIndex, "options", optionIndex],
            "A core- or contested-defensible option needs source evidence or a named authority.",
          );
        }
        if (optionById.has(option.option_id)) {
          issue(
            ["decision_nodes", nodeIndex, "options", optionIndex, "option_id"],
            `Duplicate option_id: ${option.option_id}`,
          );
        } else {
          optionById.set(option.option_id, { node, nodeIndex, option, optionIndex });
        }
      });
    });

    const constraintIds = map.constraints.map((constraint) => constraint.constraint_id);
    ensureUnique(constraintIds, ["constraints"], "constraint_id");
    map.constraints.forEach((constraint, constraintIndex) => {
      if (constraint.from_option_id === constraint.to_option_id) {
        issue(["constraints", constraintIndex], "A compatibility constraint must connect two different options.");
      }
      for (const key of ["from_option_id", "to_option_id"] as const) {
        if (!optionById.has(constraint[key])) {
          issue(
            ["constraints", constraintIndex, key],
            `Unknown option_id: ${constraint[key]}`,
          );
        }
      }
    });

    const pipelineIds = map.pipelines.map((pipeline) => pipeline.pipeline_id);
    const pipelineIdSet = new Set(pipelineIds);
    ensureUnique(pipelineIds, ["pipelines"], "pipeline_id");
    const pipelineById = new Map<string, Pipeline>();
    const allowedCoverageByKind: Record<string, string[]> = {
      reported: ["reported_only", "sampled_not_exhaustive"],
      reconstructed: ["reconstructed_from_report", "sampled_not_exhaustive"],
      rerun: ["rerunnable_from_data_code", "sampled_not_exhaustive"],
      hypothetical: ["rerunnable_from_data_code", "not_reported", "sampled_not_exhaustive"],
      unavailable: ["inaccessible", "not_reported", "sampled_not_exhaustive"],
    };

    map.pipelines.forEach((pipeline, pipelineIndex) => {
      pipelineById.set(pipeline.pipeline_id, pipeline);
      if (!targetIdSet.has(pipeline.target_id)) {
        issue(["pipelines", pipelineIndex, "target_id"], `Unknown target_id: ${pipeline.target_id}`);
      }
      ensureUnique(pipeline.option_ids, ["pipelines", pipelineIndex, "option_ids"], "option_id");
      ensureUnique(
        pipeline.unresolved_decision_ids,
        ["pipelines", pipelineIndex, "unresolved_decision_ids"],
        "decision_id",
      );

      if (
        ["reported", "reconstructed"].includes(pipeline.pipeline_kind) &&
        !pipeline.evidence_block_ids?.length
      ) {
        issue(
          ["pipelines", pipelineIndex, "evidence_block_ids"],
          "Reported and reconstructed pipelines must cite the source blocks that establish their provenance.",
        );
      }
      if (!allowedCoverageByKind[pipeline.pipeline_kind]?.includes(pipeline.coverage_state)) {
        issue(
          ["pipelines", pipelineIndex, "coverage_state"],
          `coverage_state is incompatible with pipeline_kind ${pipeline.pipeline_kind}.`,
        );
      }
      if (
        pipeline.pipeline_kind === "hypothetical" &&
        pipeline.analyst_provenance !== "hypothetical"
      ) {
        issue(
          ["pipelines", pipelineIndex, "analyst_provenance"],
          "A hypothetical pipeline must identify its analyst provenance as hypothetical.",
        );
      }
      if (
        pipeline.analyst_provenance === "independent_analyst" &&
        pipeline.analyst_group_id === undefined
      ) {
        issue(
          ["pipelines", pipelineIndex, "analyst_group_id"],
          "An independent analyst pipeline needs a non-identifying analyst or team key so separate teams are not conflated.",
        );
      }
      if (pipeline.pipeline_kind === "rerun" && !pipeline.run_manifest) {
        issue(
          ["pipelines", pipelineIndex, "run_manifest"],
          "A rerun requires a run manifest with data, code, environment and execution provenance.",
        );
      }
      if (pipeline.pipeline_kind !== "rerun" && pipeline.run_manifest) {
        issue(
          ["pipelines", pipelineIndex, "run_manifest"],
          "A run manifest is only valid for a pipeline actually rerun from data and code.",
        );
      }

      const selectedByNode = new Map<string, string[]>();
      const selectedOptionIds = new Set<string>();
      const selectedOptions: DecisionOption[] = [];
      pipeline.option_ids.forEach((optionId, optionIndex) => {
        selectedOptionIds.add(optionId);
        const reference = optionById.get(optionId);
        if (!reference) {
          issue(
            ["pipelines", pipelineIndex, "option_ids", optionIndex],
            `Unknown option_id: ${optionId}`,
          );
          return;
        }
        if (reference.option.disposition !== "included") {
          issue(
            ["pipelines", pipelineIndex, "option_ids", optionIndex],
            `Pipeline options must be included in the declared universe; ${optionId} is ${reference.option.disposition}.`,
          );
        }
        if (!reference.node.target_ids.includes(pipeline.target_id)) {
          issue(
            ["pipelines", pipelineIndex, "option_ids", optionIndex],
            `Option ${optionId} belongs to a decision node that does not apply to target ${pipeline.target_id}.`,
          );
        }
        selectedOptions.push(reference.option);
        const selected = selectedByNode.get(reference.node.decision_id) ?? [];
        selected.push(optionId);
        selectedByNode.set(reference.node.decision_id, selected);
      });

      const unresolvedSet = new Set(pipeline.unresolved_decision_ids);
      if (pipeline.defensibility === "core_defensible" && unresolvedSet.size > 0) {
        issue(
          ["pipelines", pipelineIndex, "unresolved_decision_ids"],
          "A core-defensible pipeline must resolve all decisions for its target.",
        );
      }
      pipeline.unresolved_decision_ids.forEach((decisionId, unresolvedIndex) => {
        const node = nodeById.get(decisionId);
        if (!node) {
          issue(
            ["pipelines", pipelineIndex, "unresolved_decision_ids", unresolvedIndex],
            `Unknown decision_id: ${decisionId}`,
          );
        } else if (!node.target_ids.includes(pipeline.target_id)) {
          issue(
            ["pipelines", pipelineIndex, "unresolved_decision_ids", unresolvedIndex],
            `Decision ${decisionId} does not apply to target ${pipeline.target_id}.`,
          );
        }
        if (selectedByNode.has(decisionId)) {
          issue(
            ["pipelines", pipelineIndex, "unresolved_decision_ids", unresolvedIndex],
            "A decision cannot be both selected and unresolved in the same pipeline.",
          );
        }
      });

      map.decision_nodes.forEach((node, nodeIndex) => {
        if (!node.target_ids.includes(pipeline.target_id)) return;
        const selected = selectedByNode.get(node.decision_id) ?? [];
        const unresolved = unresolvedSet.has(node.decision_id);
        if (!unresolved && selected.length === 0) {
          issue(
            ["pipelines", pipelineIndex],
            `Pipeline ${pipeline.pipeline_id} must select an option or explicitly mark decision ${node.decision_id} unresolved.`,
          );
        }
        if (node.selection_mode === "single" && selected.length > 1) {
          issue(
            ["pipelines", pipelineIndex, "option_ids"],
            `Decision ${node.decision_id} allows only one option in this pipeline.`,
          );
        }
        if (unresolved && selected.length > 0) {
          issue(
            ["pipelines", pipelineIndex],
            `Decision ${node.decision_id} cannot be both selected and unresolved.`,
          );
        }
      });

      if (
        pipeline.defensibility === "core_defensible" &&
        selectedOptions.some((option) => option.defensibility !== "core_defensible")
      ) {
        issue(
          ["pipelines", pipelineIndex, "defensibility"],
          "A core-defensible pipeline cannot include an option classified as contested, unsupported or unknown.",
        );
      }
      if (
        pipeline.defensibility === "contested_defensible" &&
        selectedOptions.some((option) => ["unsupported", "unknown"].includes(option.defensibility))
      ) {
        issue(
          ["pipelines", pipelineIndex, "defensibility"],
          "A contested-defensible pipeline cannot include an unsupported or unknown option.",
        );
      }

      map.constraints.forEach((constraint, constraintIndex) => {
        const hasFrom = selectedOptionIds.has(constraint.from_option_id);
        const hasTo = selectedOptionIds.has(constraint.to_option_id);
        if (constraint.relation === "requires" && hasFrom && !hasTo) {
          issue(
            ["pipelines", pipelineIndex, "option_ids"],
            `Pipeline ${pipeline.pipeline_id} selects ${constraint.from_option_id} but omits required option ${constraint.to_option_id} (constraint ${constraint.constraint_id}).`,
          );
        }
        if (
          ["excludes", "incompatible_with"].includes(constraint.relation) &&
          hasFrom &&
          hasTo
        ) {
          issue(
            ["pipelines", pipelineIndex, "option_ids"],
            `Pipeline ${pipeline.pipeline_id} combines incompatible options from constraint ${constraint.constraint_id}.`,
          );
        }
      });
    });

    const resultIds = map.results_matrix.map((result) => result.result_id);
    ensureUnique(resultIds, ["results_matrix"], "result_id");
    const resultKeys = new Set<string>();
    const allowedResultsByPipelineKind: Record<string, string[]> = {
      reported: ["reported", "not_reported", "unavailable"],
      reconstructed: ["reconstructed", "not_reported", "unavailable"],
      rerun: ["computed", "failed", "not_reported", "unavailable"],
      hypothetical: ["not_reported", "unavailable"],
      unavailable: ["not_reported", "unavailable"],
    };

    map.results_matrix.forEach((result, resultIndex) => {
      const pipeline = pipelineById.get(result.pipeline_id);
      if (!pipeline) {
        issue(
          ["results_matrix", resultIndex, "pipeline_id"],
          `Unknown pipeline_id: ${result.pipeline_id}`,
        );
        return;
      }
      if (result.target_id !== pipeline.target_id) {
        issue(
          ["results_matrix", resultIndex, "target_id"],
          "A result row must remain attached to the estimand/target of its pipeline; results from different targets must not be combined.",
        );
      }
      const resultKey = `${result.pipeline_id}\u0000${result.outcome}`;
      if (resultKeys.has(resultKey)) {
        issue(
          ["results_matrix", resultIndex],
          "A pipeline may have only one row per outcome; use a distinct outcome label when horizons or definitions differ.",
        );
      }
      resultKeys.add(resultKey);

      if (!allowedResultsByPipelineKind[pipeline.pipeline_kind]?.includes(result.status)) {
        issue(
          ["results_matrix", resultIndex, "status"],
          `Result status ${result.status} is incompatible with pipeline_kind ${pipeline.pipeline_kind}.`,
        );
      }
      if (["reported", "reconstructed", "computed"].includes(result.status)) {
        if (result.estimate_value === undefined && result.estimate_text === undefined) {
          issue(
            ["results_matrix", resultIndex],
            "A reported, reconstructed or computed result needs an estimate or an explicit textual result.",
          );
        }
      }
      if (["reported", "reconstructed"].includes(result.status) && !result.evidence_block_ids?.length) {
        issue(
          ["results_matrix", resultIndex, "evidence_block_ids"],
          "Reported and reconstructed results must cite at least one source block.",
        );
      }
      if (["not_reported", "failed", "unavailable"].includes(result.status) && !result.failure_reason) {
        issue(
          ["results_matrix", resultIndex, "failure_reason"],
          "A not-reported, failed or unavailable result needs an explicit reason.",
        );
      }
      if (
        ["not_reported", "failed", "unavailable"].includes(result.status) &&
        (result.estimate_value !== undefined || result.estimate_text !== undefined || result.interval !== undefined)
      ) {
        issue(
          ["results_matrix", resultIndex],
          "A not-reported, failed or unavailable result cannot also present an estimate or interval.",
        );
      }
      if (result.interval && result.interval.lower > result.interval.upper) {
        issue(
          ["results_matrix", resultIndex, "interval"],
          "An interval's lower bound cannot exceed its upper bound.",
        );
      }
    });

    map.pipelines.forEach((pipeline, pipelineIndex) => {
      if (!map.results_matrix.some((result) => result.pipeline_id === pipeline.pipeline_id)) {
        issue(
          ["pipelines", pipelineIndex],
          `Pipeline ${pipeline.pipeline_id} requires at least one result-matrix row, including an explicit unavailable or not-reported row when necessary.`,
        );
      }
    });

    const validateRiskPipelineReferences = (
      risks: (typeof map.dependence_assessment.common_mode_bias),
      path: (string | number)[],
    ) => {
      ensureUnique(risks.map((risk) => risk.risk_id), path, "risk_id");
      risks.forEach((risk, riskIndex) => {
        ensureUnique(
          risk.affected_pipeline_ids,
          [...path, riskIndex, "affected_pipeline_ids"],
          "pipeline_id",
        );
        risk.affected_pipeline_ids.forEach((pipelineId, pipelineIndex) => {
          if (!pipelineIdSet.has(pipelineId)) {
            issue(
              [...path, riskIndex, "affected_pipeline_ids", pipelineIndex],
              `Unknown pipeline_id: ${pipelineId}`,
            );
          }
        });
      });
    };
    const dependence = map.dependence_assessment;
    if (pipelineIds.length === 1 && dependence.relationship_coverage !== "not_applicable_single_pipeline") {
      issue(
        ["dependence_assessment", "relationship_coverage"],
        "A single-pipeline map must mark pairwise dependence as not applicable.",
      );
    }
    if (pipelineIds.length > 1 && dependence.relationship_coverage === "not_applicable_single_pipeline") {
      issue(
        ["dependence_assessment", "relationship_coverage"],
        "Pairwise dependence is applicable when multiple pipelines are present.",
      );
    }
    if (
      dependence.relationship_coverage === "not_assessed" &&
      dependence.pipeline_relationships.length > 0
    ) {
      issue(
        ["dependence_assessment", "pipeline_relationships"],
        "An unassessed dependence declaration cannot contain assessed pipeline relationships.",
      );
    }
    if (
      dependence.relationship_coverage === "not_assessed" &&
      dependence.unassessed_pipeline_pairs.length === 0
    ) {
      issue(
        ["dependence_assessment", "unassessed_pipeline_pairs"],
        "Unassessed dependence coverage must name at least one material pipeline pair that remains unassessed.",
      );
    }
    if (
      ["all_material_pairs_assessed", "selected_pairs_assessed"].includes(dependence.relationship_coverage) &&
      dependence.pipeline_relationships.length === 0
    ) {
      issue(
        ["dependence_assessment", "pipeline_relationships"],
        "Assessed dependence coverage requires at least one explicit pipeline pair.",
      );
    }
    if (
      dependence.relationship_coverage === "selected_pairs_assessed" &&
      dependence.unassessed_pipeline_pairs.length === 0
    ) {
      issue(
        ["dependence_assessment", "unassessed_pipeline_pairs"],
        "Selected-pair coverage must name at least one material pair that remains unassessed.",
      );
    }
    if (
      dependence.relationship_coverage === "all_material_pairs_assessed" &&
      dependence.unassessed_pipeline_pairs.length > 0
    ) {
      issue(
        ["dependence_assessment", "unassessed_pipeline_pairs"],
        "All-material-pairs coverage cannot leave a material pair explicitly unassessed.",
      );
    }
    if (
      dependence.relationship_coverage === "not_applicable_single_pipeline" &&
      (dependence.pipeline_relationships.length > 0 || dependence.unassessed_pipeline_pairs.length > 0)
    ) {
      issue(
        ["dependence_assessment"],
        "Single-pipeline maps cannot declare pipeline pairs.",
      );
    }
    const relationshipIds = dependence.pipeline_relationships.map((item) => item.relationship_id);
    ensureUnique(relationshipIds, ["dependence_assessment", "pipeline_relationships"], "relationship_id");
    const assessedPairKeys = new Set<string>();
    dependence.pipeline_relationships.forEach((relationship, relationshipIndex) => {
      ensureUnique(
        relationship.pipeline_ids,
        ["dependence_assessment", "pipeline_relationships", relationshipIndex, "pipeline_ids"],
        "pipeline_id",
      );
      const pairKey = [...relationship.pipeline_ids].sort().join("|");
      if (assessedPairKeys.has(pairKey)) {
        issue(
          ["dependence_assessment", "pipeline_relationships", relationshipIndex, "pipeline_ids"],
          "A pipeline pair may be assessed only once.",
        );
      }
      assessedPairKeys.add(pairKey);
      relationship.pipeline_ids.forEach((pipelineId, pipelineIndex) => {
        if (!pipelineIdSet.has(pipelineId)) {
          issue(
            ["dependence_assessment", "pipeline_relationships", relationshipIndex, "pipeline_ids", pipelineIndex],
            `Unknown pipeline_id: ${pipelineId}`,
          );
        }
      });
      const [leftId, rightId] = relationship.pipeline_ids;
      const left = pipelineById.get(leftId!);
      const right = pipelineById.get(rightId!);
      if (
        relationship.analyst_relationship === "independent_analysts" &&
        left !== undefined &&
        right !== undefined &&
        (
          left.analyst_provenance !== "independent_analyst" ||
          right.analyst_provenance !== "independent_analyst" ||
          left.analyst_group_id === undefined ||
          right.analyst_group_id === undefined ||
          left.analyst_group_id === right.analyst_group_id
        )
      ) {
        issue(
          ["dependence_assessment", "pipeline_relationships", relationshipIndex, "analyst_relationship"],
          "Independent-analyst relationships require two separately identified independent analyst or team groups.",
        );
      }
      if (
        relationship.analyst_relationship === "same_analyst_or_team" &&
        left !== undefined &&
        right !== undefined &&
        left.analyst_group_id !== undefined &&
        right.analyst_group_id !== undefined &&
        left.analyst_group_id !== right.analyst_group_id
      ) {
        issue(
          ["dependence_assessment", "pipeline_relationships", relationshipIndex, "analyst_relationship"],
          "A same-analyst-or-team relationship cannot name two different analyst group IDs.",
        );
      }
    });
    const unassessedPairKeys = new Set<string>();
    dependence.unassessed_pipeline_pairs.forEach((pair, pairIndex) => {
      ensureUnique(
        pair,
        ["dependence_assessment", "unassessed_pipeline_pairs", pairIndex],
        "pipeline_id",
      );
      const pairKey = [...pair].sort().join("|");
      if (unassessedPairKeys.has(pairKey) || assessedPairKeys.has(pairKey)) {
        issue(
          ["dependence_assessment", "unassessed_pipeline_pairs", pairIndex],
          "A pipeline pair cannot be duplicated or both assessed and unassessed.",
        );
      }
      unassessedPairKeys.add(pairKey);
      pair.forEach((pipelineId, pipelineIndex) => {
        if (!pipelineIdSet.has(pipelineId)) {
          issue(
            ["dependence_assessment", "unassessed_pipeline_pairs", pairIndex, pipelineIndex],
            `Unknown pipeline_id: ${pipelineId}`,
          );
        }
      });
    });
    validateRiskPipelineReferences(
      dependence.common_mode_bias,
      ["dependence_assessment", "common_mode_bias"],
    );
    validateRiskPipelineReferences(
      dependence.untested_assumptions,
      ["dependence_assessment", "untested_assumptions"],
    );

    if (
      map.universe_coverage.status === "declared_complete" &&
      map.universe_coverage.omitted_or_unresolved_alternatives.length > 0
    ) {
      issue(
        ["universe_coverage", "omitted_or_unresolved_alternatives"],
        "A declared-complete analysis universe cannot list omitted or unresolved alternatives.",
      );
    }

    if (
      map.validation_manifest.epistemic_phase === "VALIDATION" &&
      map.validation_manifest.validation_data_independence !== "independent"
    ) {
      issue(
        ["validation_manifest", "validation_data_independence"],
        "A VALIDATION phase requires data independent of development.",
      );
    }
    if (
      map.validation_manifest.epistemic_phase === "VALIDATION" &&
      map.validation_manifest.validation_used_for_retuning !== "no"
    ) {
      issue(
        ["validation_manifest", "validation_used_for_retuning"],
        "Data used for retuning cannot remain an independent VALIDATION phase.",
      );
    }
    if (
      map.validation_manifest.epistemic_phase === "VALIDATION" &&
      map.validation_manifest.analysis_plan_status !== "frozen_before_validation"
    ) {
      issue(
        ["validation_manifest", "analysis_plan_status"],
        "A VALIDATION phase requires a frozen analysis plan before validation.",
      );
    }
  });
}

const decisionMapGuide =
  " For a published paper, DEVELOPMENT covers exploration or tuning. VALIDATION tests a previously frozen plan " +
  "on independent data without retuning. Use MIXED for both and UNCLEAR when the paper does not establish the phase. " +
  "Defensibility is the auditor's judgment. A named authority is unverified free text. Core pipelines resolve all decisions. " +
  "Give analyst_provenance explicitly, including hypothetical for an unrun hypothetical pipeline. " +
  "Both excludes and incompatible_with forbid a pair. compatible_with records a judgment and imposes no constraint.";

export const analysisDecisionMapSchema = createDecisionMapSchema(
  "individual_study",
  [
    "measurement",
    "population_selection",
    "cohort_construction",
    "variable_definition",
    "data_processing",
    "missing_data",
    "model",
    "estimation",
    "multiplicity",
    "causal_assumption",
    "other",
  ] as const,
).describe(
  "Optional, descriptive, non-scoring record of material analytical choices in an individual study. Include explicit targets/estimands, defensible and excluded options with reasons, dependencies, timing relative to outcome visibility, only named pipelines, and a separate results matrix for each target. Record what was reported, reconstructed, rerun, hypothetical or unavailable. Intervals describe uncertainty conditional on their own pipeline; variation between pipeline rows is a sensitivity range, not a probability distribution over specifications. Do not generate a Cartesian product, average different estimands, assign a universal robustness score, or treat specification counts as probabilities of truth. Omit for routine studies where this decision space is not material." + decisionMapGuide,
);

export const reviewDecisionMapSchema = createDecisionMapSchema(
  "review_synthesis",
  [
    "evidence_selection",
    "source_ancestry",
    "program_compatibility",
    "outcome_and_horizon",
    "pooling_model",
    "prediction",
    "sensitivity",
    "missing_results",
    "publication_bias",
    "other",
  ] as const,
).describe(
  "Optional, descriptive, non-scoring record of material evidence-selection and synthesis choices in a systematic review or meta-analysis. Keep target/estimand panels separate, record only explicit pipelines and their result rows, and distinguish evidence selection from synthesis choices. Intervals describe uncertainty conditional on their own pipeline; variation between pipeline rows is a sensitivity range, not a probability distribution over specifications. Do not generate a Cartesian product, average different estimands, assign a universal robustness score, or treat specification counts as probabilities of truth. Omit when material synthesis choices are absent." + decisionMapGuide,
);

export type AnalysisDecisionMap = z.output<typeof analysisDecisionMapSchema>;
export type ReviewDecisionMap = z.output<typeof reviewDecisionMapSchema>;

export function decisionMapEvidenceBlockIds(
  map: AnalysisDecisionMap | ReviewDecisionMap | undefined,
): string[] {
  if (!map) return [];
  const ids = new Set<string>();
  const add = (values?: string[]) => values?.forEach((value) => ids.add(value));

  map.targets.forEach((target) => add(target.evidence_block_ids));
  map.decision_nodes.forEach((node) => {
    add(node.evidence_block_ids);
    node.options.forEach((option) => add(option.evidence_block_ids));
  });
  map.constraints.forEach((constraint) => add(constraint.evidence_block_ids));
  map.pipelines.forEach((pipeline) => add(pipeline.evidence_block_ids));
  map.results_matrix.forEach((result) => add(result.evidence_block_ids));
  map.dependence_assessment.pipeline_relationships.forEach((relationship) =>
    add(relationship.evidence_block_ids),
  );
  add(map.dependence_assessment.evidence_block_ids);
  map.dependence_assessment.common_mode_bias.forEach((risk) => add(risk.evidence_block_ids));
  map.dependence_assessment.untested_assumptions.forEach((risk) => add(risk.evidence_block_ids));
  add(map.validation_manifest.evidence_block_ids);
  add(map.universe_coverage.evidence_block_ids);

  return [...ids];
}
