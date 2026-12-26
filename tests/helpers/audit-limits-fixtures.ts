import { DECISION_MAP_MAX_BYTES, type AnalysisDecisionMap, type ReviewDecisionMap } from "@askrigor/contracts";
import { createHash } from "node:crypto";

import { STUDY_METHOD_AUDIT_DOMAINS } from "../../apps/research-mcp/src/index.js";
import type { AuditArea } from "../../apps/research-mcp/src/audit-limits.js";
import type { AuditableDocumentIndex } from "../../packages/sources/src/index.js";

// All study text, programs and findings below are invented test data. A fixture identifier can belong to a
// real paper (including PMC7000049). The fixture describes no findings from that paper.

export function inventedIndex({ pmcid = "PMC7000049", doi = "10.5555/invented.scent.2026",
  text = "Methods and results of an invented study, read to the end." }:
  { pmcid?: string; doi?: string; text?: string } = {}): AuditableDocumentIndex {
  const textHash = createHash("sha256").update(text, "utf8").digest("hex");
  return {
    source: {
      provider: "europe_pmc",
      primary_identifier: pmcid,
      canonical_url: `https://europepmc.org/article/PMC/${pmcid}`,
      doi,
      pmcid,
      title: "An invented study",
      version: "publishedVersion",
      format: "jats_xml",
      content_sha256: createHash("sha256").update(`jats:${text}`, "utf8").digest("hex"),
      document_completeness: "full_text_with_body",
      identity_verification: "pmcid_exact",
    },
    section_paths: [["Results"]],
    blocks: [{
      block_id: `jats_000001_${textHash.slice(0, 12)}`,
      kind: "paragraph",
      section_path: ["Results"],
      text,
      text_sha256: textHash,
    }],
  } as AuditableDocumentIndex;
}

export type AreaStatus = "adequate" | "limitation_identified" | "unclear" | "not_applicable";

/** An invented study's audit: every area adequate unless marked, with each program's name and components. */
export function inventedAudit(index: AuditableDocumentIndex, {
  marked = {}, intervention = ["a component the methods describe"], comparator = ["a component the methods describe"],
  interventionName = "an invented room-scent program", comparatorName = "an invented drink"
}: {
  marked?: Partial<Record<AuditArea, AreaStatus>>; intervention?: string[]; comparator?: string[];
  interventionName?: string; comparatorName?: string;
} = {}) {
  const blockId = index.blocks[0]!.block_id;
  const program = (name: string, components: string[]) => ({
    name, components, dose_or_intensity: "described in the source", frequency: "described in the source",
    duration: "described in the source", supervision: "described in the source",
    adherence: "measured as described in the source", co_interventions: [], care_stage: "other" as const,
  });
  return {
    source_primary_identifier: index.source.primary_identifier,
    source_content_sha256: index.source.content_sha256,
    design_label: "parallel group comparison",
    design_capability_statement: "The design label does not establish reliability; implementation and analysis remain separately audited.",
    population_and_stage: "The invented study's enrolled adults, as the full text describes them.",
    intervention_program: program(interventionName, intervention),
    comparator_program: program(comparatorName, comparator),
    outcome_and_horizon: "The invented outcome at the invented horizon.",
    domain_findings: STUDY_METHOD_AUDIT_DOMAINS.map((domain) => {
      const status = marked[domain] ?? "adequate";
      return {
        domain, status,
        plain_language_finding: `The ${domain.replaceAll("_", " ")} area was inspected.`,
        evidence_block_ids: status === "unclear" ? [] : [blockId],
        unresolved_fields: status === "unclear" ? ["what the paper does not report"] : [],
      };
    }),
    claim_capabilities: [
      { claim: "The invented groups can be compared at the invented horizon.", capability: "can_support" as const,
        reason: "The indexed source states them.", evidence_block_ids: [blockId] },
      { claim: "The invented program works for everyone.", capability: "cannot_support" as const,
        reason: "One invented study bounds it.", evidence_block_ids: [] },
    ],
    reported_figures: [],
    reported_figures_none_reason: "The invented source reports no numeric result.",
  };
}

export function analysisDecisionMap(methodsBlock: string, resultsBlock: string): AnalysisDecisionMap {
  const targetId = "function-12-weeks";
  return {
    map_version: "1.0" as const,
    scope: "individual_study" as const,
    targets: [{
      target_id: targetId,
      estimand: "Difference in mean function score at twelve weeks under assignment to the recorded program versus comparator.",
      population: "Adults meeting the study eligibility criteria.",
      exposure_or_program: "Supervised progressive resistance program.",
      comparator: "Specified comparator program.",
      outcome: "Function score.",
      time_origin: "Randomization.",
      time_horizon: "Twelve weeks.",
      setting: "Study sites.",
      evidence_block_ids: [methodsBlock],
    }],
    decision_nodes: [{
      decision_id: "missing-data",
      layer: "missing_data" as const,
      target_ids: [targetId],
      question: "Which missing-outcome strategy was used?",
      rationale: "Different defensible missing-data choices can alter the analyzed population and estimate.",
      selection_mode: "single" as const,
      decision_timing: "unclear" as const,
      protocol_status: "unclear" as const,
      decision_basis: "auditor_reconstruction" as const,
      decision_basis_note: "The fixture does not identify the study's missing-data decision; these alternatives are recorded as questions, not as claims about what the authors did.",
      options: [
        {
          option_id: "analysis-not-described",
          description: "The source does not describe the missing-data analysis.",
          rationale: "Preserve the actual reporting gap rather than infer an analysis.",
          defensibility: "unknown" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
        {
          option_id: "multiple-imputation",
          description: "A multiple-imputation sensitivity pipeline.",
          rationale: "A plausible alternative to evaluate if suitable data and assumptions are available.",
          defensibility: "core_defensible" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
      ],
      evidence_block_ids: [methodsBlock],
    }, {
      decision_id: "adjustment-set",
      layer: "model" as const,
      target_ids: [targetId],
      question: "Which covariates belong in the outcome model?",
      rationale: "The adjustment set must be justified by the design and causal target, not selected solely by fit.",
      selection_mode: "single" as const,
      decision_timing: "unclear" as const,
      protocol_status: "unclear" as const,
      decision_basis: "auditor_reconstruction" as const,
      decision_basis_note: "The fixture does not specify the adjustment set.",
      options: [
        {
          option_id: "adjustment-not-described",
          description: "The source does not describe the adjustment set.",
          rationale: "Do not infer an unreported covariate set.",
          defensibility: "unknown" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
        {
          option_id: "baseline-covariates",
          description: "A prespecified baseline covariate set.",
          rationale: "A defensible candidate if specified without conditioning on post-assignment variables.",
          defensibility: "core_defensible" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
        {
          option_id: "minimal-adjustment",
          description: "A minimal adjustment set that may omit relevant baseline confounders.",
          rationale: "This can be a defensible alternative in some designs but may be incompatible with the imputation specification.",
          defensibility: "contested_defensible" as const,
          disposition: "included" as const,
          evidence_block_ids: [methodsBlock],
        },
      ],
      evidence_block_ids: [methodsBlock],
    }],
    constraints: [{
      constraint_id: "imputation-requires-baseline-model",
      from_option_id: "multiple-imputation",
      to_option_id: "baseline-covariates",
      relation: "requires" as const,
      rationale: "The illustrative imputation pipeline must use the declared baseline covariate set consistently.",
      evidence_block_ids: [methodsBlock],
    }, {
      constraint_id: "imputation-incompatible-with-minimal-adjustment",
      from_option_id: "multiple-imputation",
      to_option_id: "minimal-adjustment",
      relation: "incompatible_with" as const,
      rationale: "The illustrative imputation pipeline cannot be combined with an unspecified adjustment model.",
      evidence_block_ids: [methodsBlock],
    }],
    pipelines: [{
      pipeline_id: "reported-analysis-unavailable",
      target_id: targetId,
      role: "primary" as const,
      option_ids: ["analysis-not-described", "adjustment-not-described"],
      unresolved_decision_ids: [],
      defensibility: "unknown" as const,
      defensibility_rationale: "The exact analysis choices are not described in the fixture.",
      equivalence_status: "uncertain" as const,
      equivalence_rationale: "The source does not provide enough detail to establish the exact estimand implementation.",
      coverage_state: "not_reported" as const,
      pipeline_kind: "unavailable" as const,
      execution_note: "The exact reported analysis cannot be reconstructed from this source.",
      analyst_provenance: "unknown" as const,
      evidence_block_ids: [methodsBlock],
    }, {
      pipeline_id: "hypothetical-imputation",
      target_id: targetId,
      role: "sensitivity" as const,
      option_ids: ["multiple-imputation", "baseline-covariates"],
      unresolved_decision_ids: [],
      defensibility: "core_defensible" as const,
      defensibility_rationale: "The proposed combination is methodologically coherent, conditional on its assumptions and available data.",
      equivalence_status: "uncertain" as const,
      equivalence_rationale: "The estimand depends on the missingness assumptions and implementation details, which are not available here.",
      coverage_state: "not_reported" as const,
      pipeline_kind: "hypothetical" as const,
      execution_note: "This alternative was not run; no individual-level data or executable code are supplied by the fixture.",
      analyst_provenance: "hypothetical" as const,
      evidence_block_ids: [methodsBlock],
    }],
    results_matrix: [{
      result_id: "reported-result-unavailable",
      target_id: targetId,
      pipeline_id: "reported-analysis-unavailable",
      outcome: "Function score at twelve weeks",
      effect_measure: "mean_difference",
      status: "unavailable" as const,
      failure_reason: "The fixture contains no numerical effect estimate for this outcome.",
      evidence_block_ids: [resultsBlock],
    }, {
      result_id: "imputation-result-not-reported",
      target_id: targetId,
      pipeline_id: "hypothetical-imputation",
      outcome: "Function score at twelve weeks",
      effect_measure: "mean_difference",
      status: "not_reported" as const,
      failure_reason: "The hypothetical pipeline was not executed and no result is reported.",
    }],
    dependence_assessment: {
      relationship_coverage: "all_material_pairs_assessed" as const,
      relationship_coverage_rationale: "There is one material pair in this illustrative map; its dependence is described below.",
      pipeline_relationships: [{
        relationship_id: "reported-vs-imputation",
        pipeline_ids: ["reported-analysis-unavailable", "hypothetical-imputation"],
        pipeline_similarity: "not_assessed" as const,
        pipeline_similarity_basis: "The alternative was not run, so implementation-level similarity cannot be measured.",
        dataset_relationship: "same_dataset" as const,
        dataset_similarity: "high" as const,
        dataset_similarity_basis: "Both pipelines concern the same study cohort, although only one is the source-reported analysis.",
        analyst_relationship: "not_assessed" as const,
        analyst_relationship_basis: "The hypothetical pipeline was not produced by a second analyst or team.",
        shared_or_overlapping_steps: ["same study cohort", "same outcome definition"],
        notes: "Separate analyst teams can make analyst decisions independent, but the shared dataset means their outputs are not independent evidence or replications.",
        evidence_block_ids: [methodsBlock],
      }],
      unassessed_pipeline_pairs: [],
      common_mode_bias: [],
      untested_assumptions: [{
        risk_id: "missingness-mechanism",
        description: "The missingness mechanism is not established by the available fixture.",
        affected_pipeline_ids: ["hypothetical-imputation"],
        status: "unknown" as const,
        evidence_block_ids: [methodsBlock],
      }],
      evidence_block_ids: [methodsBlock],
    },
    validation_manifest: {
      epistemic_phase: "DEVELOPMENT" as const,
      analysis_plan_status: "not_frozen" as const,
      validation_data_independence: "not_applicable" as const,
      validation_used_for_retuning: "not_applicable" as const,
      notes: "This fixture contains no independent validation dataset.",
      evidence_block_ids: [methodsBlock],
    },
    universe_coverage: {
      status: "partial" as const,
      rationale: "The map records one unreported source pipeline and one hypothetical alternative; it does not claim an exhaustive analysis universe.",
      omitted_or_unresolved_alternatives: ["Other missing-data strategies and outcome-model choices were not enumerated."],
      evidence_block_ids: [methodsBlock],
    },
  };
}

export function reviewDecisionMap(methodsBlock: string, resultsBlock: string): ReviewDecisionMap {
  const broadTarget = "all-eligible-designs";
  const randomizedTarget = "randomized-only";
  return {
    map_version: "1.0" as const,
    scope: "review_synthesis" as const,
    targets: [{
      target_id: broadTarget,
      estimand: "Effect across the populations represented by all eligible randomized trials and prospective cohorts.",
      population: "Populations represented by all eligible included study designs.",
      exposure_or_program: "The review's fingerprinted program.",
      comparator: "The comparators represented by the included studies.",
      outcome: "Function.",
      time_origin: "As defined by each included study.",
      time_horizon: "Reported follow-up horizons, retained separately.",
      setting: "Settings represented by included studies.",
      evidence_block_ids: [methodsBlock],
    }, {
      target_id: randomizedTarget,
      estimand: "Effect across populations represented by eligible randomized trials only.",
      population: "Populations represented by eligible randomized trials.",
      exposure_or_program: "The review's fingerprinted program.",
      comparator: "Comparators represented by eligible randomized trials.",
      outcome: "Function.",
      time_origin: "As defined by each randomized trial.",
      time_horizon: "Reported follow-up horizons, retained separately.",
      setting: "Settings represented by eligible randomized trials.",
      evidence_block_ids: [methodsBlock],
    }],
    decision_nodes: [{
      decision_id: "eligible-designs",
      layer: "evidence_selection" as const,
      target_ids: [broadTarget, randomizedTarget],
      question: "Which eligible study-design families are included in the synthesis?",
      rationale: "Including prospective cohorts as well as randomized trials changes the source population and assumptions represented by the synthesis.",
      selection_mode: "single" as const,
      decision_timing: "unclear" as const,
      protocol_status: "unclear" as const,
      decision_basis: "methods_or_supplement" as const,
      decision_basis_note: "The review reports randomized trials and prospective cohorts among included source families; the timing and full implications of any design restriction are not established by this fixture.",
      options: [{
        option_id: "all-eligible-designs",
        description: "Retain the eligible randomized trials and prospective cohorts.",
        rationale: "This represents the source families reported as included by the review.",
        defensibility: "contested_defensible" as const,
        disposition: "included" as const,
        evidence_block_ids: [methodsBlock],
      }, {
        option_id: "randomized-only",
        description: "Restrict the synthesis to eligible randomized trials.",
        rationale: "This is a defensible alternative target when the question is restricted to randomized evidence, but it changes the evidence population.",
        defensibility: "contested_defensible" as const,
        disposition: "included" as const,
        evidence_block_ids: [methodsBlock],
      }],
      evidence_block_ids: [methodsBlock],
    }],
    constraints: [],
    pipelines: [{
      pipeline_id: "reported-broad-review",
      target_id: broadTarget,
      role: "primary" as const,
      option_ids: ["all-eligible-designs"],
      unresolved_decision_ids: [],
      defensibility: "contested_defensible" as const,
      defensibility_rationale: "The reported inclusion of different designs may be defensible for a broad review question but requires design-specific interpretation.",
      equivalence_status: "equivalent" as const,
      equivalence_rationale: "This pipeline represents the broad target defined for this panel.",
      coverage_state: "reported_only" as const,
      pipeline_kind: "reported" as const,
      execution_note: "The review reports both randomized trials and prospective cohorts as included source families.",
      analyst_provenance: "review_authors" as const,
      evidence_block_ids: [methodsBlock],
    }, {
      pipeline_id: "hypothetical-randomized-only",
      target_id: randomizedTarget,
      role: "sensitivity" as const,
      option_ids: ["randomized-only"],
      unresolved_decision_ids: [],
      defensibility: "contested_defensible" as const,
      defensibility_rationale: "A randomized-only synthesis is a defensible but narrower target.",
      equivalence_status: "equivalent" as const,
      equivalence_rationale: "This pipeline is assigned to its own randomized-only target panel rather than treated as the same estimand as the broad review.",
      coverage_state: "not_reported" as const,
      pipeline_kind: "hypothetical" as const,
      execution_note: "The fixture does not report a randomized-only sensitivity synthesis and supplies no data or code to rerun it.",
      analyst_provenance: "hypothetical" as const,
      evidence_block_ids: [methodsBlock],
    }],
    results_matrix: [{
      result_id: "broad-review-result-unavailable",
      target_id: broadTarget,
      pipeline_id: "reported-broad-review",
      outcome: "Function at the reported follow-up horizons",
      effect_measure: "review-level synthesis",
      status: "unavailable" as const,
      failure_reason: "The fixture does not contain a numerical synthesis result.",
      evidence_block_ids: [resultsBlock],
    }, {
      result_id: "randomized-only-result-not-reported",
      target_id: randomizedTarget,
      pipeline_id: "hypothetical-randomized-only",
      outcome: "Function at the reported follow-up horizons",
      effect_measure: "review-level synthesis",
      status: "not_reported" as const,
      failure_reason: "No randomized-only synthesis is reported or computed in this fixture.",
    }],
    dependence_assessment: {
      relationship_coverage: "all_material_pairs_assessed" as const,
      relationship_coverage_rationale: "The only material pipeline pair is compared below; the evidence corpus overlaps by design.",
      pipeline_relationships: [{
        relationship_id: "broad-vs-randomized-only",
        pipeline_ids: ["reported-broad-review", "hypothetical-randomized-only"],
        pipeline_similarity: "not_assessed" as const,
        pipeline_similarity_basis: "The hypothetical restricted synthesis was not run, so implementation-level similarity is not measured.",
        dataset_relationship: "overlapping_datasets" as const,
        dataset_similarity: "high" as const,
        dataset_similarity_basis: "The randomized-only target is a subset of the broad review's included study population.",
        analyst_relationship: "not_assessed" as const,
        analyst_relationship_basis: "The hypothetical restricted synthesis was not independently produced by another analyst team.",
        shared_or_overlapping_steps: ["same search and eligibility framework", "overlapping randomized-trial corpus"],
        notes: "The overlapping evidence base means the two panels are not independent replications.",
        evidence_block_ids: [methodsBlock],
      }],
      unassessed_pipeline_pairs: [],
      common_mode_bias: [],
      untested_assumptions: [{
        risk_id: "design-confounding",
        description: "Differences between randomized trials and prospective cohorts may be associated with differences in population, intervention implementation and confounding control.",
        affected_pipeline_ids: ["reported-broad-review", "hypothetical-randomized-only"],
        status: "possible" as const,
        evidence_block_ids: [methodsBlock],
      }],
      evidence_block_ids: [methodsBlock],
    },
    validation_manifest: {
      epistemic_phase: "DEVELOPMENT" as const,
      analysis_plan_status: "unclear" as const,
      validation_data_independence: "not_applicable" as const,
      validation_used_for_retuning: "not_applicable" as const,
      notes: "This source-level review audit does not claim an independent validation dataset.",
      evidence_block_ids: [methodsBlock],
    },
    universe_coverage: {
      status: "partial" as const,
      rationale: "The fixture records two study-design families but does not enumerate every eligible source or synthesis decision.",
      omitted_or_unresolved_alternatives: ["Other eligible source families and design-specific sensitivity analyses remain unenumerated."],
      evidence_block_ids: [methodsBlock],
    },
  };
}


// Exercise full list counts with concise entries, then pad a substantive free-text list up to the exact UTF-8 limit.
// Include a multibyte character so a character-count check cannot accidentally satisfy the byte-bound test.
export function mapAtByteLimit<T extends AnalysisDecisionMap | ReviewDecisionMap>(map: T): T {
  const alternatives = Array.from({ length: 100 }, (_, i) => `omit ${i}`);
  map.universe_coverage.omitted_or_unresolved_alternatives = alternatives;
  map.results_matrix[0]!.diagnostics = Array.from({ length: 30 }, (_, i) => `diag ${i}`);
  alternatives[0] += "é";
  let remaining = DECISION_MAP_MAX_BYTES - Buffer.byteLength(JSON.stringify(map), "utf8");
  for (let i = 0; remaining > 0 && i < alternatives.length - 1; i++) {
    const add = Math.min(500 - alternatives[i]!.length, remaining);
    alternatives[i] += "x".repeat(add);
    remaining -= add;
  }
  if (remaining !== 0) throw new Error("fixture does not fit the decision-map byte limit");
  return map;
}
