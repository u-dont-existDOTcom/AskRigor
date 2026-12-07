# Exact HRP and StudyMethodAudit coverage map

Task: `askrigor-longitudinal-causal-method-gate-v3`  
Branch: `chat/longitudinal-causal-method-gate-20261206`  
Baseline: AskRigor `main` at `578cc6fd6c15e4b57419dccd81bcf850622a7f76`; canonical HRP blob `977afe1941f5e973ec535a4a73b21b08bff01f9c`; study-method action blob `d6c7ee9aa72f987f112f8f9bc7492db250e61d1d`.

## Existing coverage

| Need | Current source and coverage | Status |
|---|---|---|
| Define population, exposure/intervention, comparator, outcome and horizon | `project/PROJECT_INSTRUCTIONS.md` requires exact population, exposure/intervention, comparator, outcome and horizon; HRP's TargetTrialEmulation requires eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring and confounders. | Covered generally |
| Inspect full methods, results, source version and limitations | HRP `StudyMethodReliabilityGate` / `DecisionImportantStudyAudit` and `AccessibleFullTextFirst`. | Covered |
| Distinguish association from causality | HRP `CausalInferenceDiscipline` requires DAGs, target-trial logic, negative controls, sensitivity analyses and temporality; prohibits inferring causality from multivariable adjustment alone. | Covered generally |
| Identify treatment-confounder feedback | No explicit requirement to identify the two-part structure: a post-baseline covariate predicts subsequent treatment and outcome, while prior treatment changes that covariate. | Residual gap |
| Select among MSM/IPTW, g-formula, g-estimation/SNMM, HA-MSM, sequential trials and clone-censor-weight | No explicit method-selection/estimand matching path or statement that these methods target distinct parameterizations/estimands and have different failure modes. | Residual gap |
| Check sequential exchangeability, consistency, positivity and no interference | HRP has generic confounding/selection/design controls but no explicit sequential identification-assumption checklist for time-varying strategies. | Residual gap |
| Audit treatment and censoring weights | No explicit numerator/denominator history, stabilized cumulative weights, weight distribution, tail quantiles, effective sample size, weighted balance, truncation sensitivity or alternative-model checks. | Residual gap |
| Distinguish ordinary censoring from artificial strategy-deviation censoring | HRP audits attrition, missingness and censoring generically, but does not operationalize cloning/replication and strategy-specific artificial censoring. | Residual gap |
| Distinguish time-varying strategy from simple repeated measures | No explicit longitudinal causal-method no-trigger condition. | Residual gap |
| Distinguish per-person average resource use from finite capacity competition | No explicit no-interference/resource allocation boundary. | Residual gap |
| Preserve treatment initiation vs per-protocol estimand | HRP audits fidelity/adherence and care sequence, but does not explicitly require matching discontinuation adjustment to the intervention estimand in g-method analyses. | Partially covered |

## Existing MCP StudyMethodAudit schema

The action `apps/research-mcp/src/actions/study-method-audit.ts` defines exactly thirteen fixed domains. There is no dedicated causal-method field or domain. The schema is strict and each domain finding has:
- domain;
- status (`adequate`, `limitation_identified`, `unclear`, `not_applicable`);
- plain-language finding (up to 2,000 characters);
- source block IDs;
- unresolved fields.

Relevant existing domains can carry the findings without a new domain:
- `population_selection_and_transport`: eligibility, target population and strategy support;
- `intervention_program_and_fidelity`: dynamic strategy, treatment timing, adherence and discontinuation;
- `comparator_program_and_competence`: comparator strategy and care pathway;
- `allocation_blinding_and_deviations`: assignment process and deviation;
- `denominators_crossover_attrition_and_missing_data`: person-time, censoring, clone expansion, artificial censoring and missingness;
- `results_uncertainty_and_analysis_flexibility`: weight distribution, model specification, positivity diagnostics, balance, effective sample size, truncation and sensitivity;
- `data_code_and_reproducibility`: code and reproducibility of weight/clone construction;
- `replication_contradiction_and_evidence_ancestry`: external replication and method provenance.

The current schema's fixed domain count and strict shape are reasons not to add a new tool/domain merely to encode the candidate gate. A conditional HRP reasoning rule can route findings into existing fields. Only a benchmark-proven need for machine-readable causal-specific fields would justify a later schema proposal; that is outside this task's present authorization.

## Candidate conditional trigger — v3

Activate only when a study makes a causal claim about a time-varying treatment/exposure or dynamic treatment strategy using observational longitudinal data, or estimates a hypothetical per-protocol/full-adherence effect in a randomized trial, and at least one of the following structures is material:

1. **Treatment-confounder feedback:** a time-varying covariate predicts later treatment/adherence and the outcome, and prior treatment can affect that covariate.
2. **Dynamic strategy emulation:** the causal intervention is a sequence of treatment decisions based on evolving treatment/covariate history, and the analysis estimates the effect of following that strategy.
3. **Strategy-deviation censoring:** participants are cloned/replicated across compatible strategies and copies are artificially censored at deviation, or adherence/deviation censoring is used to identify a sustained/per-protocol strategy.

Sequential-trial emulation is not an independent trigger by name alone; it must instantiate one of these structures. A randomized ITT/treatment-policy analysis is not triggered merely because it has repeated outcomes or follow-up. A randomized per-protocol/full-adherence analysis can trigger when post-randomization adherence/deviation meets the feedback, dynamic-strategy or strategy-deviation conditions.

Do not trigger merely because there are repeated measures, a time-varying outcome, long follow-up, a time-dependent Cox model, or a changing prognostic covariate without the required causal structure.

## Method-selection correction

The gate must not present g-methods as interchangeable or as a fixed menu:
- MSM/IPTW, parametric g-formula, g-estimation/SNMM, HA-MSM, sequential trials and clone-censor-weight differ in parameterization, data use, assumptions and estimands.
- Require the author to state the target estimand and why the chosen estimator identifies it under the available data structure.
- Structural positivity failure is an identification problem, not a weight-stability inconvenience. No estimator can recover an unsupported counterfactual without additional assumptions or a changed target.
- The parametric g-formula is not an automatic cure for positivity violations; it may extrapolate through model assumptions, which must be disclosed and cannot be described as empirical support.
- Weight truncation trades variance against bias and can alter the effective target; require the analysis to report what changed rather than treating truncation as a routine repair.
- Sequential trial emulation can target the same parameter as a specified MSM in some settings, but this must be demonstrated, not assumed.
- Clone-censor-weight and ordinary loss-to-follow-up weighting are not synonymous; record the exact censoring event and its causal role.
- An initiation estimand does not automatically require adjustment for treatment discontinuation; adjustment must follow the intervention definition (Cain 2011 and Cole et al. 2012 are explicit negative controls).

## Benchmark scope boundary — v3

The 22-case v3 pilot tests a defined subset of the candidate rule: treatment-confounder feedback, dynamic strategies, artificial strategy-deviation censoring, positivity, case-cohort sampling, sequential-trial near-misses, resource constraints, source-version interpretation, and randomized ITT versus per-protocol boundaries. It does **not** include a dedicated g-formula case or a dedicated g-estimation/SNMM case. Therefore it cannot validate selection among the full family of g-methods; the rule's estimator discussion remains a methodological guardrail, not a tested benchmark claim.

Three harder no-trigger/near-miss controls are LCM-01 (fixed baseline exposure with repeated outcomes/prognostic measurements), LCM-13 (time-varying biomarker predicts later treatment and outcome but is not affected by prior treatment), and LCM-17 (sequential trial emulation with baseline initiation only and no dynamic strategy/deviation censoring). Together with the randomized ITT and descriptive controls, these are a targeted check only; five controls do not estimate a general false-positive rate.

## Disposition

**ADAPT/COMPOSE + experiment.** The likely implementation, if justified, is a concise conditional subrule within the existing `StudyMethodReliabilityGate`, reusing the existing StudyMethodAudit domains. No new tool, schema domain, blocking final check, or parallel top-level protocol module is justified by current evidence.

This is a coverage map and a gap hypothesis, not an acceptance verdict. The next decisive step is a paired positive/negative benchmark against unchanged HRP.
