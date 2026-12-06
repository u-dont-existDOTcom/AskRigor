# HRP gap map: longitudinal causal-method audit

Task: `askrigor-longitudinal-causal-method-gate-v1`  
Status: source-grounded mapping; candidate residual gap only; no protocol recommendation or benchmark result.

## Authority inspected

- Canonical HRP: `protocols/HRP_Full.xml`, main blob `977afe1941f5e973ec535a4a73b21b08bff01f9c`.
- Existing study-method implementation: `apps/research-mcp/src/actions/study-method-audit.ts`, main blob `d6c7ee9aa72f987f112f8f9bc7492db250e61d1d`.
- Existing design decisions: `docs/design-decisions.md`, main blob `3c3125ae2e7082e07f5e98e4a5f299551563b965`.
- Source audit artifacts: the Robins/Hernán, Cole 2007, Cain 2011, Caniglia 2019/2021, and Cole/Hudgens 2012 files linked in the current task source registry.

## Existing controls and their actual scope

| Existing control | What it already covers | What it does not explicitly require |
|---|---|---|
| `StudyMethodReliabilityGate` | Full methods/results audit; source/version; protocol/registration; population; intervention/comparator; allocation; denominators; outcomes; harms; funding; reproducibility; evidence ancestry. | A conditional treatment-confounder-feedback trigger; sequential exchangeability/positivity; method selection among MSM/g-formula/SNM; explicit treatment/censoring/clone weights and diagnostics. |
| `StudyDesignCapabilityMatrix` | Design-specific inference boundaries, including self-controlled designs' vulnerability to time-varying confounding, event-dependent exposure and carryover. | How to audit a longitudinal causal estimator's identifying assumptions or its weighting/replication process. |
| `TargetTrialEmulation` | Eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring and confounders must be defined before analyzing observational data. | Clone-per-compatible-strategy mechanics, artificial censoring at strategy deviation, grace-period handling, clone-specific IPCW, or sequential positivity diagnostics. |
| `CausalInferenceDiscipline` | Causal diagrams, target-trial logic, negative controls, sensitivity analyses and temporality; multivariable adjustment alone does not imply causality. | A named conditional rule for treatment-confounder feedback and a source-specific diagnostic checklist for sequential g-methods. |
| `PatientHistoryAndRecurrenceEvidenceGate` / `LongitudinalCausalConstraintMap` | Individual-case patient-history reasoning: extract 3–7 causal constraints and test hypotheses against chronology, recurrence, dechallenge/rechallenge, treatment response and functional trajectory. | Epidemiologic study-method review of longitudinal treatment strategies. This is a different unit of analysis and must not be treated as already solving the present gap. |
| Study-method audit implementation | Thirteen source-bound audit domains and structured finding records with source-block IDs and unresolved fields. This is a usable evidence substrate. | Typed longitudinal causal fields for sequential assumptions, treatment/censoring weights, positivity and artificial-censoring design. Existing findings can still describe these in source-bound prose; absence of typed fields is not proof that the workflow cannot do so. |

## Source-supported residual needs

The audited papers demonstrate distinct failure classes:

1. **Treatment-confounder feedback:** a time-varying covariate predicts later treatment and outcome, while prior treatment affects that covariate. Standard adjustment can fail for the total effect. This is not triggered by repeated measures alone.
2. **Sequential positivity:** treatment support must exist at each relevant time/history for the target strategy. Overall prevalence or a finite weight range is insufficient. Structural impossibility must be distinguished from sparse empirical support and model misspecification.
3. **Dynamic strategy estimand:** treatment timing, thresholds, grace periods, switching and adherence policy define the intervention. A sustained static regime, initiation-only regime and adaptive dynamic rule are not interchangeable.
4. **Cloning/artificial censoring:** when people are compatible with multiple strategies, copies may be created per compatible strategy and artificially censored at the first strategy-specific deviation. The resulting selection requires an appropriate weight model. This is distinct from ordinary dropout or administrative censoring.
5. **Weight diagnostics:** numerator/denominator histories, time ordering, stabilized and cumulative distributions, tails, effective sample size/concentration, time/subgroup support and truncation sensitivity matter. A generic statement that IPTW was used is not adequate.
6. **Estimator capability:** MSMs, g-formula, SNMs/g-estimation and sequential trial emulation answer different questions and have different support/model requirements. MSMs are not universally preferred; SNMs can be better for dynamic decisions/time-varying effect modification or deterministic treatment histories.
7. **Case-cohort design overlay:** sampling weights and risk-set construction are additional design-specific layers, distinct from treatment/censoring weights.
8. **Resource-constraint semantics:** an average expected resource-use cap under no interference is not a real finite-capacity allocation model.

## Gap verdict

The current HRP has strong general study-method and causal-inference coverage, but no explicit conditional observational longitudinal-treatment method-selection and diagnostics rule was found in the inspected complete HRP. The existing target-trial and causal-inference rules cover parts of the problem but do not state the g-method assumptions or clone/censor/weight mechanics.

The patient-history longitudinal causal-constraint rule is not a substitute: it protects an individual case's timeline and causal explanation, not a study's longitudinal treatment assignment and estimator identification.

**Current disposition: ADAPT/COMPOSE, subject to paired benchmark.** The most economical candidate is a compact conditional extension within the existing `StudyMethodReliabilityGate` / causal inference rule owner, reusing existing source-bound findings. Do not create a standalone generic “longitudinal studies” gate, a new tool, or a new public protocol module unless the benchmark shows the existing insertion point cannot express the needed behavior.

## Benchmark obligations

The paired evaluation must include:
- positive cases with actual treatment-confounder feedback, sequential positivity failure, clone-specific artificial censoring, incorrect weight construction, and time-zero/strategy misalignment;
- negative controls: repeated outcomes after one baseline exposure, descriptive longitudinal reports, randomized trials without observational feedback, valid MSM/SNM/g-formula analyses, and correct clone–censor–weight analyses;
- a matched estimand and same source text for unchanged HRP versus candidate;
- scoring for missed critical defect, diagnosis precision, false-positive trigger rate and unnecessary added-work burden.

The benchmark is development evidence only. It cannot prove general clinical validity. No production rule is justified until exact source cases, thresholds and evaluation boundaries are frozen and the candidate materially improves the paired results.
