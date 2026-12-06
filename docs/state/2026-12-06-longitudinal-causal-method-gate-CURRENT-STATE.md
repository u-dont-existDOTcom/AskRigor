# Longitudinal causal-method gate — current state

- Task: askrigor-longitudinal-causal-method-gate-v1
- Status: INCOMPLETE — core source audits completed; exact HRP gap mapping and benchmark remain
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
- Cain et al. 2011: main text and Appendix 2 narrative inspected through the PMC-indexed author manuscript. Appendix 2 clarifies cloning across compatible CD4-threshold strategies, strategy-specific artificial censoring, the six-month initiation grace period, and how events are attributed while multiple strategy histories remain compatible. Weight models use the original 20,971-person cohort, are fitted separately before and after first CD4<500, and use pooled logistic treatment-initiation probabilities. Weights are truncated at 10. The appendix figure image remains uninspected. No adjustment for treatment discontinuation is intentional because the intervention is initiation strategy, yielding an ITT-like contrast.
- Cole & Hudgens 2012: parent article PDF and erratum PDF inspected. The parent applies case-cohort sampling with MSM-IPTW; the erratum corrects weighted partial-likelihood notation for both the case-cohort expression and full-cohort Appendix 1 expression. The authors state the notation error had no consequences for results or simulations.
- Caniglia 2019: full arXiv preprint inspected. It explicitly states no interference, sequential positivity, consistency and sequential exchangeability; uses strategy replication, artificial censoring and weighted dynamic MSMs; and constrains expected average monitoring events per person, not actual capacity competition. The 2021 journal full-text copy is located, but line-by-line comparison and supplement audit remain outstanding.

## Current architectural read

The live HRP already has:
- broad StudyMethodReliabilityGate full methods/results requirements;
- StudyDesignCapabilityMatrix;
- target-trial emulation requiring eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring and confounders;
- general CausalInferenceDiscipline requiring causal diagrams, target-trial logic, negative controls, sensitivity analyses and temporality.

The full HRP text contains no explicit named longitudinal treatment-confounder-feedback/g-method gate, no explicit sequential positivity/exchangeability audit, no weight-diagnostic requirement, and no cloning/artificial-censoring workflow. This is a candidate residual gap, not a completed verdict.

Current best disposition: ADAPT/COMPOSE, not invent. The candidate trigger is limited to causal longitudinal treatment/exposure strategies where post-baseline covariates can be affected by prior treatment and predict later treatment/outcome, or where a study clones records and artificially censors deviations from a dynamic strategy. Repeated measurements alone must not trigger it.

## Candidate gate draft\n\nAn explicitly unvalidated candidate trigger/method-selection/assumption/diagnostic/no-trigger draft has been saved at docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md. It is not a protocol amendment or implementation authorization.\n\n## Remaining work

1. Inspect the Cain Appendix 2 figure and finish Cole 2007 equation/discussion readback against the full PDF.
2. Complete the Cole/Hudgens parent paper and Appendix 1 methods/simulation audit.
3. Complete a source-grounded Caniglia 2019-to-2021 version comparison and supplement audit; current 2021 PDF retrieval is not yet verified.
4. Finish the Robins 2000 appendix/code details and g-method comparison.
5. Complete the prior-work map and compare the candidate trigger with all relevant current HRP clauses and the MCP audit schema.
6. Freeze source-grounded positive/negative cases and thresholds; run paired comparison with unchanged HRP.
7. Reproduce GitHub Actions test failures and verify exact-head checks.

Source-audit artifact: `docs/audits/2026-12-06-longitudinal-causal-source-audit.md`. It records the inspected source details and access limits. No code or protocol has been changed. No PR, merge, deployment, paid inference, or local storage use.


## Version comparison and parent-paper audit update

- Caniglia 2021 adds a simulation (25,000 observational subjects; 1,000,000 counterfactual simulation subjects) and a stochastic-strategy extension. The core HIV example remains the same. The 2021 resource inequality is written strictly (<) despite applied text and selected point estimate being at-or-below the cap.
- Cole/Hudgens parent paper DOI 10.1093/aje/kwr346 has been inspected in full. Its case-cohort method weights the inverse-probability model contributions for sampling: cases weight 1; noncases in 20% subcohort weight 5; noncases outside subcohort are not used. Weight ranges and truncation sensitivity are recorded in the audit. The erratum's formula rearrangement is algebraically equivalent.
- The two 2000 Robins/Hernán papers are distinct and are now recorded separately: DOI 00011 is the foundational MSM paper; DOI 00012 is the zidovudine survival application.


## New verified findings since prior checkpoint

- Two separate Hernán/Brumback/Robins 2000 sources are now correctly distinguished: the foundational methods article (DOI 10.1097/00001648-200009000-00011) and the applied zidovudine survival article (DOI 10.1097/00001648-200009000-00012). Both full PDFs have been inspected.
- The applied 2000 paper reports 2,178 men, 1,296 zidovudine initiators, 750 deaths, stabilized treatment weights, separate censoring weights, pooled logistic implementation, robust variance, and compares crude RR 3.6, baseline-adjusted 2.3 and MSM RR 0.74. It includes an SAS code appendix.
- Caniglia 2019 arXiv v1 and 2021 journal full text have now been compared at main-text level. The journal adds a 25,000-subject illustrative simulation, expanded practical and g-formula discussion, and reports 47,635 eligible people / 1,476,685 strategy copies. Core 31-strategy HIV application and 320 threshold remain aligned. A generic strategy-rule direction/index inconsistency is corrected, and the cap changes from strict < κ to ≤ κ.
- The Caniglia resource cap is an average per-person counterfactual use constraint, with explicit no interference/no competition; it is not finite-capacity allocation.
- The exact verified Caniglia preprint is arXiv:1903.06488v1. The Research Square identifier mentioned in earlier provisional notes is not verified and must not be reused as source identity.
- Cole 2007 is full-text inspected via a mirror; the publisher PDF endpoint was access-restricted. Keep that access limitation explicit.
- Cain Appendix 2 narrative is fully inspected; only its figure image remains pending.
- Cole/Hudgens parent paper and erratum, including appendices, have been audited. The erratum corrects notation and explicitly says there were no consequences for results or simulations.

## Current best research disposition

Existing work already covers much of the scientific method. The remaining candidate is a **conditional adaptation/composition**, not a new generic longitudinal or g-method module. Trigger only when the causal estimand and time structure show time-varying treatment/confounder feedback or dynamic strategy emulation with clone-specific artificial censoring. Repeated measures alone must remain a negative control.

## Next actions

1. Map each source-supported diagnostic need to the exact existing HRP rule(s), then identify only the unowned residual.
2. Inspect Cain's Appendix figure if available without paid access.
3. Decide whether further Caniglia supplement comparison adds decision-relevant information.
4. Freeze positive and negative benchmark cases only after the HRP mapping and residual gap are reviewed.
