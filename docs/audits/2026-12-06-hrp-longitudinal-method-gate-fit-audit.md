# HRP and StudyMethodAudit fit audit: longitudinal causal-method gate

Task: `askrigor-longitudinal-causal-method-gate-v1`  
Compared against unchanged `main` HRP and StudyMethodAudit source on 2026-12-06.  
Disposition: `ADAPT / COMPOSE` candidate; not an approved protocol change.

## 1. What the current HRP already covers

### StudyMethodReliabilityGate

The existing Critical gate requires complete methods/results inspection for decision-important studies and covers:
- source identity/version, corrections, retractions, registration and analysis-plan timing;
- population, eligibility, selection and transport;
- intervention/comparator program components and fidelity;
- allocation, blinding, deviations, attrition, missing data and denominators;
- outcomes, measurement, horizon, multiplicity, model dependence and uncertainty;
- harms capture, funding/conflicts, analytic control, data/code and replication.

This is a strong general audit requirement, but it does not itself prescribe a conditional causal-method analysis for longitudinal treatment strategies.

### StudyDesignCapabilityMatrix

The matrix distinguishes what prospective cohorts, retrospective cohorts, self-controlled designs, randomized trials, target-trial emulations and other designs can and cannot support. It warns that a self-controlled design cannot automatically establish freedom from time-varying confounding, event-dependent exposure, carryover, seasonality or informative observation.

It does not identify the treatment-confounder-feedback structure or prescribe g-method selection, sequential positivity diagnostics, treatment/censoring weight audits, or clone/artificial-censoring review.

### TargetTrialEmulation

The existing design definition requires eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring and confounders to be specified before observational analysis. This covers important alignment and estimand foundations.

It does not explicitly cover:
- multiple compatible strategy copies/clones;
- strategy-deviation artificial censoring;
- weights correcting selection induced by artificial censoring;
- how the treatment strategy and grace period determine copy compatibility;
- the distinction between ordinary loss-to-follow-up censoring and artificial censoring.

### CausalInferenceDiscipline

The current general rule requires causal diagrams, target-trial logic, negative controls, sensitivity analyses and temporality, and says multivariable adjustment alone does not imply causality. It does not provide the specific longitudinal method-selection and assumption checks identified in the source audits.

### LongitudinalCausalConstraintMap is not the same rule

HRP includes a Critical `LongitudinalCausalConstraintMap`, `PhenotypeEtiologyFirewall` and complete-pattern prediction check inside `PatientHistoryAndRecurrenceEvidenceGate`. Those rules govern an individual person's clinical history and differential diagnosis. They are not a method audit for published longitudinal epidemiological studies. They should not be counted as coverage of MSM, g-method, positivity, artificial censoring or dynamic strategy methodology.

## 2. What the existing MCP StudyMethodAudit can represent

Source: `apps/research-mcp/src/actions/study-method-audit.ts`, unchanged `main` at blob `d6c7ee9aa72f987f112f8f9bc7492db250e61d1d`.

It defines thirteen domains:
1. source identity and version;
2. registration, protocol and analysis plan;
3. population selection and transport;
4. intervention program and fidelity;
5. comparator program and competence;
6. allocation, blinding and deviations;
7. denominators, crossover, attrition and missing data;
8. outcomes, measurement and selective reporting;
9. results, uncertainty and analysis flexibility;
10. harms capture and follow-up;
11. funding, conflicts and analytic control;
12. data, code and reproducibility;
13. replication, contradiction and evidence ancestry.

Each domain finding is currently a generic record containing `domain`, `status`, `plain_language_finding`, `evidence_block_ids` and `unresolved_fields`. This can carry a detailed longitudinal causal-method finding in plain language, but the schema does not mechanically require typed fields for time zero, strategy/grace period, sequential exchangeability, positivity, treatment/censoring weights, weight distributions, or clone-censor operations. There is no dedicated `longitudinal_causal_method` domain.

**Implication:** a first conditional HRP text adaptation can reuse the current audit schema without a new MCP domain. A schema extension is not yet justified; it should be considered only if the paired benchmark shows that prose fields cannot preserve or validate the needed distinctions.

## 3. Narrow residual behavior

The source audits show that “longitudinal” is not itself the trigger. The proposed conditional review should activate only when the study makes a causal claim about a time-varying exposure/treatment or dynamic strategy and at least one material structure applies:

- **Treatment-confounder feedback:** a post-baseline covariate predicts later treatment and outcome, and prior treatment can affect that covariate.
- **Dynamic treatment strategy:** a sequence of decisions depends on evolving covariate/treatment history, including thresholds, grace periods, switching, escalation, de-escalation or monitoring, and the causal contrast is estimated from observational treatment decisions or from post-randomization adherence/deviation with time-varying confounding.
- **Clone/replicate plus artificial censoring:** people are copied across compatible strategies and copies are censored when observed care deviates.

Repeated/sequential target-trial emulation by itself remains within the existing TargetTrialEmulation rule. It activates the longitudinal g-method subgate only if treatment-confounder feedback, a dynamic strategy requiring sequential causal identification, or clone-specific artificial censoring is also present. For randomized trials, an intention-to-treat assignment effect does not require observational treatment weights; a per-protocol/adherence effect may trigger when post-randomization deviations or censoring are confounded by evolving prognosis.

Do not trigger merely because of repeated measures, prospective follow-up, time-dependent covariates, a time-dependent Cox model, or a sequence of nested target trials.

When triggered, require:
1. the target population, eligibility, exact strategies/comparator, time zero, follow-up, outcome horizon and estimand;
2. a causal ordering/diagram that establishes whether prior treatment affects later confounders and later treatment;
3. a reasoned choice among MSM/IPTW, parametric g-formula, structural nested models/g-estimation, history-adjusted/dynamic MSM, sequential trial emulation, or cloning/censoring/weighting;
4. consistency/intervention-version, sequential exchangeability, sequential positivity, model specification, censoring and interference assumptions;
5. for weighting, numerator/denominator history, treatment and censoring processes, stabilized/cumulative weight distribution, tail quantiles, effective sample size or concentration, subgroup/time-specific support, and truncation/model sensitivity;
6. a clear distinction between ordinary dropout, death, treatment switching, administrative censoring and artificial censoring at strategy deviation;
7. explicit non-trigger rationale for ordinary longitudinal analyses without the relevant causal structure.

## 4. Architectural recommendation

- **Reuse** the existing StudyMethodReliabilityGate as the owning protocol section.
- **Adapt** it with one conditional longitudinal causal-method subrule only if the paired benchmark shows an incremental benefit over unchanged HRP.
- **Compose** with existing TargetTrialEmulation, StudyDesignCapabilityMatrix, CausalInferenceDiscipline and StudyMethodAudit evidence blocks; do not duplicate them.
- **Do not** create a parallel generic longitudinal protocol, a new tool, a new MCP domain, a new final-check gate or a production behavior change before benchmark evidence.
- The patient-history `LongitudinalCausalConstraintMap` remains separate and must not be modified for this task.

## 5. Benchmark implications

The benchmark must compare unchanged HRP with the candidate conditional subrule using identical source-grounded positive and negative cases. It should test:
- detection of treatment-confounder feedback and inappropriate conventional adjustment;
- detection of sequential positivity failures and unstable weights;
- exact cloning/artificial-censoring and weight construction;
- target-trial time-zero/eligibility/assignment alignment;
- distinction between average per-person resource constraints and actual capacity competition;
- no-trigger behavior for repeated outcomes, static exposures, ordinary longitudinal prediction and randomized designs without the relevant observational structure.

The primary outcomes are missed critical methodological defects, false-positive triggers, diagnosis precision, unnecessary work burden and answer stability. A green software test alone is not evidence that the gate improves research quality.

## 6. Limits

This is an architecture fit assessment, not a validated intervention. It does not show that the current HRP routinely misses these errors in live use. That claim requires paired benchmark results. No production protocol, app code, schema, connector or public interface has been changed.
