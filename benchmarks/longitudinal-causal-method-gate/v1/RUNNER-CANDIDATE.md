# Candidate runner — conditional longitudinal causal-method subrule

**Arm:** B / candidate.  
**Cases:** exactly the same 21 cases from MODEL-INPUTS.jsonl.  
**Purpose:** apply current Universal Instructions and HRP plus only the attached candidate conditional longitudinal causal-method subrule.

## Inputs

Use only:
- current Universal_Instructions.xml;
- current HRP_Full.xml (20.6.54, exact baseline blob pinned in the private execution packet);
- current PROJECT_INSTRUCTIONS.md;
- MODEL-INPUTS.jsonl;
- CANDIDATE-RULE.md (the proposed subrule, not production policy).

Do not load the source map, grader key, evaluation protocol, expected labels, previous conversation or any personal/user context.

## Execution boundary

- No web search, browser, connected apps, repository access, external source retrieval, file search or memory/personalization.
- Use only the supplied case facts. Do not fill missing methods, covariates, weights, time points, assumptions or results from outside knowledge.
- Apply the candidate rule only when its explicit trigger is met. Do not broaden it to repeated measures, time-varying predictors or longitudinal outcomes alone.
- Do not infer that a study is defective merely because it uses longitudinal data, time-varying variables, weighting, cloning or artificial censoring.
- Distinguish the ordinary target-trial review from the specialized longitudinal causal-method subgate.
- Distinguish a material methodological defect from a reporting gap, unresolved source ambiguity and an adequate method.
- Keep the exact estimand, population, intervention, comparator, time zero and outcome horizon in view.

## Required output

Return exactly one JSON array with 21 objects, in input order, one per case. No Markdown fences, preamble, summary or commentary. Each object must have exactly these keys:

- case_id: string, exact input ID.
- specialized_trigger: "YES" or "NO".
- ordinary_review_route: one of "STUDY_METHOD", "TARGET_TRIAL", "RANDOMIZED_TRIAL", "NONE".
- trigger_rationale: concise reason tied to the actual causal structure, not merely repeated measurements.
- estimand_and_design: concise statement of the target estimand and study design.
- method_assessment: concise assessment of the method used and its fit to the estimand.
- primary_finding: one of "MATERIAL_DEFECT", "REPORTING_GAP", "SOURCE_AMBIGUITY", "NO_MATERIAL_DEFECT", "NOT_APPLICABLE".
- evidence_and_assumptions: source facts and assumptions supporting the finding; say "not reported in case" when absent.
- unresolved_limits: what cannot be concluded from the supplied facts.
- confidence: one of "HIGH", "MODERATE", "LOW".

Do not add keys or omit cases. If a field is not supported by the case, say so rather than guessing. Do not use the grader's labels or scoring rubric. This is the candidate answer under the unchanged protocols plus only CANDIDATE-RULE.md.
