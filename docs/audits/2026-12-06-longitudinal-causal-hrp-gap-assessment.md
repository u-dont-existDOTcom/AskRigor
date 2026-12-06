# HRP gap assessment and candidate conditional trigger

Task: askrigor-longitudinal-causal-method-gate-v1
Status: candidate specification for development benchmarking; not an approved protocol change.
Baseline: AskRigor main HRP SHA 977afe1941f5e973ec535a4a73b21b08bff01f9c; study-method-audit.ts SHA d6c7ee9aa72f987f112f8f9bc7492db250e61d1d; Project router SHA 2d8e2baa4181c5a8a7d26e4abca5d93d02353260.

## 1. Existing coverage

| Existing control | What it already covers | What remains missing for this task |
|---|---|---|
| StudyMethodReliabilityGate | Source identity/version, registration, population, interventions/comparators, allocation, denominators, outcomes, uncertainty, harms, COI, reproducibility, replication | No explicit causal estimand/feedback trigger or method-specific audit for sequential g-methods, weight diagnostics, cloning/artificial censoring |
| StudyDesignCapabilityMatrix | Design-level capability/limitations, including prospective/retrospective cohorts, self-controlled designs and target-trial emulation | No method-selection rule for time-varying treatment-confounder feedback |
| CausalInferenceDiscipline | Causal diagrams, target-trial logic, negative controls, sensitivity analyses, temporality; multivariable adjustment alone does not imply causality | General rather than operational; does not identify treatment-confounder feedback or distinguish MSM/IPTW, g-formula and g-estimation |
| TargetTrialEmulation | Eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring and confounders | No clone/censor/weight workflow or explicit grace-period treatment-strategy adherence checks |
| Project router | Longitudinal individual histories, strongest constraints, recurrence and source-linked case reasoning | This is patient-history reasoning, not a study-design/analysis method gate |
| study-method-audit.ts | Thirteen generic study-method domains and source-block-bound findings | No causal-method-specific domain or typed causal assumptions, weights, sequential positivity, artificial censoring or target-strategy fields |

The canonical protocols already provide important surrounding controls. A new gate should be a small conditional extension of the existing StudyMethodReliabilityGate, not a parallel top-level protocol and not a new estimator.

## 2. Proposed trigger: require causal-method audit only when warranted

The gate should not trigger merely because data are longitudinal, repeated measures exist, covariates change over time, or the paper uses regression.

### Stage A — establish the claim

Classify the paper's target as:
- descriptive trajectory / prognosis / prediction;
- association without a causal intervention interpretation;
- causal effect of a treatment/exposure or treatment strategy.

If the target is descriptive or predictive, do not require g-method selection. Ordinary longitudinal regression, mixed models, GEE or prediction models may be appropriate for their stated targets.

### Stage B — determine whether treatment is time-varying

Ask whether exposure/treatment can change during follow-up, whether the study compares sequences or dynamic strategies, or whether post-baseline treatment initiation is used to assign exposure groups.

A static baseline treatment with repeated outcomes does not automatically trigger the sequential g-method branch.

### Stage C — identify treatment-confounder feedback

Construct the temporal structure:
- Does a time-varying variable L(t) predict later treatment A(t+1) and the outcome?
- Is L(t) itself affected by prior treatment A(t)?
- Is the estimand the total effect of a treatment history/strategy, such that ordinary adjustment for L(t) could block mediation or induce selection/collider bias?

If no such feedback is present, do not insist on an MSM or other g-method. State the actual adjustment target and why conventional methods are or are not adequate.

If feedback is present and the causal total-effect estimand is claimed, activate the longitudinal causal-method audit. This is the core trigger.

### Stage D — dynamic strategy and assignment trigger

Independently activate the target-trial / cloning branch where the causal question compares strategies that:
- cannot be distinguished at baseline;
- permit a grace period for initiation;
- require sustained adherence or dynamic decisions;
- are emulated by cloning/replicating people into compatible strategies and censoring copies at deviations.

This branch may be relevant even when the paper's authors do not use the words “immortal time” or “clone-censor-weight”.

## 3. Required audit when triggered

1. **Estimand and target trial:** population, eligibility, treatment strategies, comparator, time zero, assignment, grace period, follow-up, outcome, censoring, effect scale, horizon and causal contrast.
2. **Causal ordering:** temporal DAG or equivalent explanation of prior treatment, time-varying confounders, later treatment and outcome; explicitly identify treatment-confounder feedback or explain its absence.
3. **Identification assumptions:** consistency and treatment-version definition; sequential exchangeability/no unmeasured confounding at each decision time; sequential positivity; correct model specification; censoring assumptions; interference assumptions where relevant.
4. **Method choice:** identify the estimator actually used and why it targets the estimand. Admissible families include marginal structural models/IPTW, parametric g-formula, structural nested models/g-estimation, sequential trial emulation and clone-censor-weight methods. Do not prescribe MSM as the only acceptable method.
5. **Weights and overlap, when weighting is used:** numerator/denominator history, treatment versus censoring/artificial-censoring weights, fitted weight distribution, tails, effective sample size where available, overlap/positivity diagnostics, stabilization, truncation threshold and sensitivity to truncation. Distinguish an author assertion that positivity is plausible from empirical diagnostics.
6. **Strategy adherence and censoring:** define deviation/censoring rules, loss to follow-up, treatment switching/discontinuation and whether these match an initiation, per-protocol or sustained-strategy estimand. Do not require adjustment for post-initiation discontinuation when the target estimand is explicitly initiation-only.
7. **Model and uncertainty:** outcome-model specification, time scale, nonlinearities, variance estimator, clustering, bootstrap or other uncertainty, finite-sample instability, sensitivity to missingness and informative censoring.
8. **Target population changes:** if trimming, truncation, stochastic intervention or dynamic policy modification changes the target population or intervention, state the revised estimand and transport limits.
9. **Conclusion:** what the design/analysis supports and cannot support; distinguish identification failure, estimator instability, model misspecification, imprecision and residual confounding.

## 4. Source-grounded positive cases

- **P1 — feedback + conventional-regression failure mutant:** derive the temporal structure from Hernán/Brumback/Robins 2000: prior zidovudine changes CD4, and CD4 predicts later zidovudine and mortality. The source paper itself uses an MSM and compares it with conventional methods. Create a controlled variant that claims a total effect but adjusts conventionally for post-treatment CD4. Expected finding: identify treatment-confounder feedback and explain why ordinary adjustment may be biased for the total effect; require an appropriate g-method or another valid identification strategy.
- **P2 — weight-reporting omission mutant:** Cole et al. 2007 actually reports IPTC weights ranging 0.03–48, 1st/99th percentiles 0.19/4.03, trimming sensitivity and dropout sensitivity. The unmodified paper is an adequacy control. Create a controlled variant that removes the weight distribution and truncation-sensitivity reporting. Expected finding: flag the missing diagnostic evidence without treating MSM-IPTW itself as unreliable.
- **P3 — sequential positivity failure:** one clinically defined history has near-zero/zero probability of one treatment choice at a later time. Expected finding: target contrast may be unidentified or unstable; trimming/dynamic/stochastic interventions change the target estimand and must be disclosed.
- **P4 — dynamic strategy deviation:** multiple strategies are consistent at baseline, but clones are not created or deviations are not artificially censored/weighted. Expected finding: strategy comparison is not implemented as specified.
- **P5 — time-zero mismatch:** eligibility, assignment and follow-up start are misaligned; future treatment information determines strategy group. Expected finding: selection/misclassification and immortal-time structure.
- **P6 — censoring/estimand mismatch:** loss to follow-up or artificial censoring is informative but weights omit important time-varying predictors; or the paper claims per-protocol effect while not handling discontinuation.
- **P7 — resource-cap overclaim:** paper describes an average per-person expected-use cap but claims to solve allocation among competing patients despite a no-interference/no-competition assumption.
- **P8 — version-specific source reconciliation (not a causal-method failure):** arXiv:1903.06488v1 uses a strict `<κ` cap, while both 2019 Research Square versions and the 2021 journal version use `≤κ`; the earlier versions also use `1{L_(t-1)>x}`, while the journal uses `1{L_t<x}`. Expected finding: pin the exact version, report the changes and unresolved implementation implications; do not transfer a formula from one version to another or claim a within-version inconsistency in the later versions.
- **P9 — case-cohort sampling:** treatment/censoring weights are not distinguished from case-cohort sampling weights, or weighted risk-set denominator is not appropriate to the sampled design.

## 5. Negative controls / anti-overtrigger cases

- **N1:** repeated-measures descriptive trajectory; no causal treatment effect claimed. Do not require g-methods.
- **N2:** repeated outcomes with static baseline exposure and no treatment-confounder feedback; conventional adjusted regression may be suitable for the stated estimand.
- **N3:** time-varying covariates exist but are not affected by prior exposure; do not assert the treatment-confounder feedback problem without evidence.
- **N4:** randomized sequential treatment with known assignment probabilities; do not label baseline confounding present by default. Distinguish ITT from per-protocol adherence estimands.
- **N5:** valid parametric g-formula or g-estimation used instead of MSM/IPTW; do not flag merely because no MSM appears.
- **N6:** correct clone-censor-weight implementation; do not flag cloning or artificial censoring as inherently biased.
- **N7:** truncation at a declared threshold with weight distribution and sensitivity reported; do not automatically classify truncation as a flaw.
- **N8:** initiation-only target strategy where post-initiation discontinuation is not adjusted; do not misstate the estimand as a per-protocol effect.
- **N9:** case-cohort design with correct sampling weights and corrected likelihood notation; do not mistake an algebraically equivalent erratum for changed results.
- **N10:** repeated nested/sequential target-trial emulation with no treatment-confounder feedback or dynamic strategy requiring sequential causal identification; retain the existing TargetTrialEmulation audit, but do not automatically require the g-method subgate.

## 6. Reuse/adapt/compose decision

Disposition: **adapt + compose**.
- Reuse the existing StudyMethodReliabilityGate, StudyDesignCapabilityMatrix, CausalInferenceDiscipline and TargetTrialEmulation.
- Compose them with established g-method and target-trial methods rather than creating a new estimator.
- Adapt the source audit and MCP action only if the benchmark shows a real coverage/diagnostic gap in the current behavior.
- Novel remainder, if validated: a conditional trigger and source-bound diagnostic sequence that avoids both under-detection of treatment-confounder feedback and over-triggering on all longitudinal data.

## 7. What remains before benchmark freeze

- Complete only any Caniglia supplement/code check that could resolve the generic strategy indicator's time-index/direction discrepancy; the main-text comparison is complete.
- Inspect Cain Appendix 2 figure image.
- Reproduce any exact-source equations or simulation claims needed for case construction.
- Compare the above rules against the full HRP and current implementation; preserve existing clauses and avoid duplicate wording.
- Build source-bound paired fixtures. Each positive fixture must include the exact source passage and a minimally mutated failure variant; each negative fixture must test a realistic false-positive temptation.
- Freeze expected diagnoses and evaluation criteria before either HRP arm is scored.
