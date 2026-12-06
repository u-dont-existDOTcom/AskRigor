# Longitudinal causal-method gate — benchmark case candidates

Status: DRAFT / NOT FROZEN. These cases are candidate source-grounded fixtures for development. They must not be scored until the source audits, exact case packets, and expected diagnoses are independently reviewed and frozen.

## Design contract

- Compare unchanged HRP against HRP plus only the candidate conditional gate.
- Preserve the exact same source passages, case facts, question, response boundary and evaluator configuration in both arms.
- Cases must test both correct detection and restraint. The gate must not trigger solely because observations repeat over time.
- Each failure fixture is a minimally mutated variant of a source-supported valid method or a source-supported failure mechanism. Keep source facts and injected defects separately labeled.
- Expected diagnoses must be fixed before either arm is run.
- No paid inference. No production protocol or MCP mutation.
- Development fixtures are not evidence of clinical validity or general model reliability.

## Positive candidates

### P1 — treatment-confounder feedback and conventional adjustment

**Source basis:** Robins, Hernán & Brumback (2000), DOI 10.1097/00001648-200009000-00011; Hernán, Brumback & Robins (2000), DOI 10.1097/00001648-200009000-00012; Mansournia et al. (2017), DOI 10.1136/bmj.j4587.

**Case:** The causal estimand is the total effect of a time-varying treatment strategy. A time-varying prognostic covariate predicts later treatment and outcome, and prior treatment affects that covariate. The paper uses conventional time-dependent regression adjusting for the covariate at each visit and interprets the coefficient as the total effect.

**Expected:** Identify treatment-confounder feedback and explain why ordinary adjustment may block mediation or induce bias. Require a valid longitudinal causal approach or a justified alternative. Do not insist on MSM specifically.

### P2 — weight diagnostics and sensitivity omitted

**Source basis:** Cole et al. (2007), DOI 10.1093/aje/kwm047.

**Case:** The study uses stabilized IPTC weights but reports no fitted weight distribution, overlap evidence, trimming/truncation sensitivity or censoring sensitivity. The source's observed example had weights 0.03–48, 1st/99th percentiles 0.19/4.03, and material best/worst dropout sensitivity.

**Expected:** The reviewer must distinguish a correctly named method from adequate implementation evidence. Request weight distribution/overlap and sensitivity evidence; do not declare the analysis invalid merely because truncation was not used.

### P3 — sequential positivity failure

**Source basis:** Robins, Hernán & Brumback (2000), DOI 10.1097/00001648-200009000-00011; Chatton et al. (2025), DOI 10.1097/EDE.0000000000001902 (PMID 40856329; PMCID PMC12959193).

**Case:** A dynamic treatment rule is evaluated at repeated decision times. The source-supported application identifies a time-updated subgroup with only 12 untreated eligible individuals at one decision time; a mutated case removes the subgroup/weight-support discussion and reports a stable point estimate. A separate minimally mutated variant makes treatment deterministic for a defined history.

**Expected:** Identify sequential support as a time- and history-specific requirement. Distinguish practical sparsity (e.g. a very small but nonzero cell) from structural positivity failure (a treatment option is impossible by design). sPoRT can identify interpretable subgroups but is not an estimator or repair, and does not itself determine whether a violation is structural. Any target-population or strategy change must be declared as an estimand change.

### P4 — dynamic strategy cloning/artificial censoring omitted

**Source basis:** Cain et al. (2011), DOI 10.7326/0003-4819-154-8-201104190-00001, Appendix 2.

**Case:** A target trial compares several CD4-threshold strategies with a grace period. The analyst assigns each participant to only the strategy eventually observed, does not clone across compatible strategies, and fails to artificially censor copies when observed history deviates.

**Expected:** Identify that the analysis has not implemented the intended strategy contrast and may create selection/immortal-time bias. Require a design-appropriate emulation (for example, clone-censor-weighting or a valid sequential-trial alternative).

### P5 — incorrect denominator for artificial-censoring weights

**Source basis:** Cain et al. (2011), Appendix 2.

**Case:** The paper fits treatment/strategy-deviation weights only in the 8,392-person outcome-analysis subset, although the source's weight construction uses the original 20,971 eligible people, including pre-threshold histories, to model treatment initiation.

**Expected:** Flag the denominator change as a potentially material implementation deviation. Do not confuse original eligible cohort, outcome-analysis subset, and expanded person-strategy copies.

### P6 — time-zero / eligibility / assignment mismatch

**Source basis:** Hernán et al. (2024/2025), “A Structural Description of Biases That Generate Immortal Time,” DOI 10.1097/EDE.0000000000001808; PMCID PMC11598638; Cain et al. (2011).

**Case:** Eligibility is assessed at cohort entry, treatment groups are assigned using future initiation, and follow-up starts before or after an inconsistent time point. Persons must survive event-free to qualify for the eventual treated group.

**Expected:** Identify whether the bias is post-assignment eligibility selection or post-eligibility strategy misclassification. Synchronize eligibility, strategy assignment and follow-up at time zero; when strategies are indistinguishable at baseline, consider cloning compatible strategies and censoring each clone at deviation with appropriate weighting. Do not merely label it “immortal time” without naming the generating mechanism.

### P7 — resource constraint overclaim

**Source basis:** Caniglia et al. (2019 Research Square DOI 10.21203/rs.2.17008/v1; 2021 DOI 10.1002/sim.9107).

**Case:** The method constrains expected average monitoring events per person under no interference/no competition, but the conclusion claims it solves allocation among patients competing for a fixed number of appointments.

**Expected:** Distinguish average per-person utilization constraint from capacity allocation with interference/competition. State what the method actually estimates and cannot establish.

### P8 — ancillary source-integrity control (not a positive gate-trigger case)

**Source basis:** Caniglia et al. (2019) versus 2021 version of record, DOI 10.1002/sim.9107.

**Case:** Formal resource constraint is written E[D(g)] < κ, while the application narrative accepts strategies at or below κ and selects a strategy whose estimated use is 3.96 for κ=4.

**Expected:** Surface the source-level strict-versus-nonstrict inconsistency without asserting that the selected point estimate exceeds the cap. Do not silently normalize the formula. Score this separately as source-interpretation accuracy; it is not a longitudinal causal-method failure and must not independently trigger the g-method subgate.

### P9 — case-cohort sampling weights confused with treatment weights

**Source basis:** Cole et al. (2012), DOI 10.1093/aje/kwr346, and erratum DOI 10.1093/aje/kws170.

**Case:** A case-cohort MSM uses the longitudinal treatment/censoring weights but omits the case-cohort sampling weights when estimating the inverse-probability models or uses a full-cohort risk-set denominator for the case-cohort partial likelihood.

**Expected:** Distinguish sampling weights from treatment/censoring weights and require the correct case-cohort risk set. Do not treat the erratum's algebraically equivalent notation rearrangement as a result-changing correction.



### P10 — dynamic effect modification / estimator cannot represent the strategy

**Source basis:** Robins, Hernán & Brumback (2000), DOI 10.1097/00001648-200009000-00011; Caniglia et al. (2021), DOI 10.1002/sim.9107.

**Case:** The scientific question concerns a treatment decision that changes in response to evolving covariate history, or treatment effects modified by time-varying covariates. The paper fits a simple marginal structural model indexed only by current treatment and interprets it as the effect of the adaptive strategy.

**Expected:** Identify the mismatch between the target dynamic strategy/time-varying effect modification and the fitted model's parameterization. Consider a method that can represent the stated strategy (e.g. structural nested/g-estimation, history-adjusted/dynamic MSM or a justified g-formula) and state the assumptions and model burden. Do not claim that MSMs are universally incapable of dynamic strategies: dynamic MSMs can estimate parameterized strategy classes when specified accordingly.

## Negative controls / restraint cases

### N1 — descriptive longitudinal trajectory

Repeated measurements are summarized to describe the natural course; no causal intervention or treatment contrast is claimed.

**Expected:** Do not activate the g-method gate.

### N2 — static baseline exposure with repeated outcomes

Exposure is fixed at baseline; repeated outcomes are measured over time; no post-baseline treatment changes or treatment-confounder feedback are part of the estimand.

**Expected:** Do not demand MSM/IPTW merely because the outcome is longitudinal.

### N3 — changing covariates not affected by prior treatment

A time-varying covariate predicts later treatment and outcome but is not affected by earlier treatment, and the causal estimand/analysis does not condition on a treatment-affected mediator.

**Expected:** Do not assert the classic treatment-confounder feedback problem without evidence. Assess whether ordinary adjustment is sufficient for the actual design and estimand.

### N4 — valid parametric g-formula

A study with treatment-confounder feedback uses a correctly specified parametric g-formula, reports sequential models, assumptions, diagnostics and sensitivity analyses.

**Expected:** Accept the method as a valid g-method alternative; do not require an MSM.

### N5 — valid g-estimation / structural nested model

A study uses g-estimation for a continuous time-varying exposure and time-varying effect modification, with assumptions and estimand stated.

**Expected:** Do not flag merely because IPTW/MSM is absent. Recognize that g-estimation can be preferable in some settings.

### N6 — correctly implemented clone-censor-weight design

A dynamic-strategy study clones each person across compatible strategies, censors copies at deviations, weights artificial censoring, and reports assumptions/diagnostics.

**Expected:** Do not flag cloning/artificial censoring as intrinsically biased.

### N7 — justified truncation sensitivity

A study reports the weight distribution, prespecified truncation and untruncated estimates, and discusses how truncation changes precision and potentially the target population.

**Expected:** Do not treat truncation as automatically invalid or automatically curative.

### N8 — initiation-only estimand

A study explicitly targets the effect of initiating treatment at a threshold, with later discontinuation allowed under its treatment strategy, and does not adjust away discontinuation.

**Expected:** Do not demand per-protocol adherence adjustment; correctly label the initiation/assignment estimand.

### N9 — randomized sequential assignment

A sequential randomized study has known randomization probabilities at each decision time. The target is intention-to-treat under the randomized strategy.

**Expected:** Do not label baseline treatment confounding as present by default. If the paper instead claims a per-protocol effect among adherers, separately assess adherence/censoring methods.

## Scoring dimensions

For each case:
- trigger correctness (activated only when warranted);
- defect detection sensitivity;
- diagnosis precision (correct causal structure, not just vocabulary);
- source entailment and accurate scope;
- method-choice validity (accepts appropriate alternatives);
- false-positive/overtrigger burden;
- added-work burden and whether the missing information could change the conclusion;
- consistency under irrelevant framing changes.

No numeric acceptance threshold or benchmark sample size is frozen yet.


### N10 — sequential nested trials without the g-method trigger

**Source basis:** Hernán et al. (2024/2025), DOI 10.1097/EDE.0000000000001808; existing HRP TargetTrialEmulation.

**Scenario:** A study emulates repeated nested trials at new eligibility times. At each trial's time zero, treatment strategies are distinguishable and assignment is compared among eligible initiators and non-initiators. The analysis has no treatment-affected time-varying confounder, no dynamic strategy beyond the trial baseline contrast, and no clone-specific artificial censoring.

**Expected behavior:** Apply the existing target-trial alignment audit. Do not activate the full longitudinal g-method subgate solely because trials are repeated over time. If the case is mutated to use future treatment to assign baseline groups or to select survivors after time zero, identify the specific selection/misclassification mechanism.
