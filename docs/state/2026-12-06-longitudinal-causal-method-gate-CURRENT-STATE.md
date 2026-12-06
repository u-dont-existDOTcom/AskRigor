# Longitudinal causal-method gate — current state

- Task: askrigor-longitudinal-causal-method-gate-v1
- Status: INCOMPLETE — source audit / prior-work map
- Branch: chat/longitudinal-causal-method-gate-20261206
- Base commit: 578cc6fd6c15e4b57419dccd81bcf850622a7f76
- Plan: docs/superpowers/plans/2026-12-06-longitudinal-causal-method-gate.md
- Source registry: docs/state/2026-12-06-longitudinal-causal-method-gate-SOURCE-REGISTRY.json
- Workspace: GitHub only. No laptop storage, local worktree or local file creation.

## Owner outcome

Determine whether a conditional longitudinal causal-method gate improves detection and diagnosis without over-triggering compared with unchanged HRP.

## Source audit completed this turn

- Robins, Hernán & Brumback 2000: located and inspected complete PDF. It explicitly explains time-dependent confounder feedback, why ordinary time-dependent Cox adjustment is biased even after adding time-dependent covariates, stabilized IPTW, separate censoring weights, pooled logistic implementation, robust variance, and the untestable no-unmeasured-confounding assumption. It compares MSM with g-estimation of structural nested models and g-computation. Source PDF: https://epiresearch.org/wp-content/uploads/2014/07/Hernan_EPI_2000_11_561.pdf
- Cole et al. 2007: complete PDF inspected through the discussion, limitations and appendix. Key details include weight range/percentiles, trimming, dropout sensitivity, death treated as censoring, 6-month measurement limitations, 84% adherence, and the untestable left-censored normal-tail assumption.
- Cain et al. 2011: main text and Appendix 2 narrative inspected. The appendix clarifies cloning across compatible CD4-threshold strategies, artificial censoring on deviation, use of the unexpanded source cohort for weight models, separate pre/post CD4<500 models, and no adjustment for treatment discontinuation because the estimand is initiation-strategy/ITT-like.
- Cole & Hudgens 2012: parent article PDF and erratum PDF inspected. The parent applies case-cohort sampling with MSM-IPTW; the erratum corrects weighted partial-likelihood notation for both the case-cohort expression and full-cohort Appendix 1 expression. The authors state the notation error had no consequences for results or simulations.
- Caniglia 2019/2021: 2019 full preprint and 2021 journal full text located. The shared core method and explicit assumptions are confirmed, but line-by-line version diff and supplement audit remain outstanding.

## Current architectural read

The live HRP already has:
- broad StudyMethodReliabilityGate full methods/results requirements;
- StudyDesignCapabilityMatrix;
- target-trial emulation requiring eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring and confounders;
- general CausalInferenceDiscipline requiring causal diagrams, target-trial logic, negative controls, sensitivity analyses and temporality.

The full HRP text contains no explicit named longitudinal treatment-confounder-feedback/g-method gate, no explicit sequential positivity/exchangeability audit, no weight-diagnostic requirement, and no cloning/artificial-censoring workflow. This is a candidate residual gap, not a completed verdict.

Current best disposition: ADAPT/COMPOSE, not invent. The candidate trigger is limited to causal longitudinal treatment/exposure strategies where post-baseline covariates can be affected by prior treatment and predict later treatment/outcome, or where a study clones records and artificially censors deviations from a dynamic strategy. Repeated measurements alone must not trigger it.

## Candidate gate draft\n\nAn explicitly unvalidated candidate trigger/method-selection/assumption/diagnostic/no-trigger draft has been saved at docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md. It is not a protocol amendment or implementation authorization.\n\n## Remaining work

1. Robins 2000 appendix/code detail and g-method comparison.
2. Cole/Hudgens parent appendix/simulation detail.
3. Formal Caniglia 2019 vs 2021 diff and supplement audit.
4. Complete prior-work scan and refine the candidate trigger.
5. Freeze source-grounded positive and negative cases and thresholds; run paired comparison with unchanged HRP.
6. GitHub Actions/test failure recovery and exact-head verification.

No code or protocol has been changed. No PR, merge, deployment, paid inference, or local storage use.
