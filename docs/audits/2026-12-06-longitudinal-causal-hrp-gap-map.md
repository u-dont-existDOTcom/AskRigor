# HRP coverage map — longitudinal causal-method gate

Task: `askrigor-longitudinal-causal-method-gate-v1`  
Comparison baseline: `main`, HRP SHA `977afe1941f5e973ec535a4a73b21b08bff01f9c`  
Status: semantic source map complete for the reviewed clauses; candidate gap remains unvalidated.

## 1. Existing controls that already cover part of the problem

| Current HRP owner | Existing coverage | What it does not specifically require |
|---|---|---|
| `StudyMethodReliabilityGate/DecisionImportantStudyAudit` | Full methods/results audit of population, interventions/comparators, allocation, deviations, denominators, missingness, outcomes, model dependence, harms, COI, data/code, replication and limitations | Does not name treatment-confounder feedback, sequential g-method selection, positivity or weight-distribution diagnostics, or clone/artificial-censoring requirements |
| `StudyDesignCapabilityMatrix` | Identifies what prospective cohorts, retrospective cohorts, self-controlled designs and other designs can/cannot support; self-controlled designs explicitly do not automatically exclude time-varying confounding, carryover, seasonality or informative observation | Does not distinguish time-varying treatment confounders affected by prior treatment from other longitudinal confounding, or map the correct g-method to the estimand |
| `ResearchDesignAndTracking/TargetTrialEmulation` | Requires eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring and confounders | Does not explicitly require clone/replicate compatibility, strategy-deviation artificial censoring, or the corresponding inverse-probability weights when strategies have grace periods or are not distinguishable at baseline |
| `StatisticalAndClinicalInterpretation/CausalInferenceDiscipline` | Requires causal diagrams, target-trial logic, negative controls, sensitivity analyses and temporality; rejects causal inference from multivariable adjustment alone | Is a high-level discipline rule, not an operational decision tree for longitudinal treatment-confounder feedback, sequential exchangeability/positivity or weight diagnostics |
| `PatientHistoryAndRecurrenceEvidenceGate/LongitudinalCausalConstraintMap` | Requires 3–7 source-linked longitudinal observations to constrain an individual patient's differential; tests hypotheses against the complete case history | Applies to individual-case clinical reasoning, not to auditing statistical methods in published longitudinal treatment studies. It must not be mistaken for the proposed study-method gate |
| `apps/research-mcp/src/actions/study-method-audit.ts` | Thirteen generic evidence domains: source/version, registration, population, intervention, comparator, allocation, denominators, outcomes, results, harms, funding, reproducibility, replication/ancestry; source-block-bound findings | Provides a useful evidence substrate, but the current domain list has no typed longitudinal causal structure, method-selection, positivity/weight diagnostic or clone/censor domain |

## 2. Exact residual candidate

The plausible residual is not “HRP lacks causal inference” or “HRP lacks longitudinal evidence.” It is narrower:

**A conditional study-method recognition and audit layer for causal claims about time-varying treatment/exposure strategies where (i) post-baseline covariates affected by prior treatment predict later treatment and outcome, or (ii) dynamic strategy adherence is represented by cloning/replication and artificial censoring.**

The candidate layer would:
1. identify the causal estimand and exact strategy class;
2. determine whether treatment-confounder feedback is actually present;
3. select or assess a suitable established method rather than prescribing MSM-IPTW universally;
4. audit consistency, sequential exchangeability, sequential positivity and model specification;
5. distinguish ordinary loss to follow-up, death, treatment switching and strategy-deviation artificial censoring;
6. for weighting, inspect numerator/denominator histories, weight ranges/tails, effective sample size, support, truncation and sensitivity;
7. preserve no-trigger cases where repeated measures do not create this causal structure.

## 3. Trigger boundary correction

Do not let a broad “sequential trial emulation” label trigger the entire g-method gate. Target-trial alignment is already an HRP requirement. If a paper emulates repeated trials with new time origins, apply the existing target-trial alignment audit. Activate the longitudinal g-method subgate only if treatment-confounder feedback, a dynamic treatment strategy requiring sequential causal identification, or clone/artificial-censoring is actually present.

Likewise, the individual-case longitudinal constraint map is not a proxy for this study-method audit. The two rules have different objects, users and failure modes.

## 4. Provisional disposition

`ADAPT/COMPOSE` is the current working disposition, not an implementation decision. Reuse:
- existing StudyMethodReliabilityGate full-text/source requirements;
- existing StudyDesignCapabilityMatrix;
- existing TargetTrialEmulation;
- existing CausalInferenceDiscipline;
- existing source-block-bound study-method audit records.

Only add conditional operational detail if the paired benchmark shows a decision-relevant improvement over unchanged HRP. No duplicate top-level protocol, new estimator, new tool, schema, blocking final check, or production change is currently justified.

## 5. Falsification criteria

The residual-gap hypothesis should be rejected or narrowed if unchanged HRP already:
- reliably identifies the treatment-confounder feedback structure;
- chooses/assesses appropriate g-methods against the estimand;
- checks sequential positivity and actual weight distributions/tails;
- distinguishes artificial censoring from ordinary dropout;
- avoids over-triggering on the negative controls.

The candidate should be retained only if it reduces missed critical source-grounded defects without a material increase in false-positive triggers, duplicated analysis or burden.
