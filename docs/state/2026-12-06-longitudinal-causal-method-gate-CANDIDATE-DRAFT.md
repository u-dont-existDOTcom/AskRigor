# Candidate conditional longitudinal causal-method gate

Status: WORKING DRAFT — NOT FROZEN, NOT PART OF THE PUBLIC PROTOCOL

Task: askrigor-longitudinal-causal-method-gate-v1
Purpose: test whether AskRigor's existing study-method audit misses a consequential class of longitudinal causal-method failures, without triggering on ordinary repeated-measures studies.

## 1. Trigger logic

Do not activate this gate merely because a paper:
- collects repeated measurements;
- has a time-dependent outcome or covariate;
- uses a time-dependent Cox model;
- follows people prospectively;
- has a long follow-up period.

Activate the longitudinal causal-method review only when the paper makes or relies on a causal claim about a time-varying exposure/treatment or dynamic strategy and at least one of these structures is present in an observational treatment-assignment analysis, or in a per-protocol/adherence analysis where post-randomization deviations or censoring may be confounded by evolving prognosis:

A. **Treatment-confounder feedback:** a post-baseline covariate predicts subsequent treatment and the outcome, and prior treatment can itself affect that covariate.

B. **Dynamic treatment strategy:** the intervention is a sequence of decisions based on evolving covariate/treatment history, including thresholds, grace periods, switching, continuation, escalation, de-escalation, or monitoring schedules. This is not an automatic observational-weight trigger in a sequentially randomized trial; first use the existing randomized-trial audit, and activate this subgate only for observational assignment or confounded post-randomization adherence/deviation analyses.

C. **Strategy cloning/artificial censoring:** individuals are replicated across compatible strategies and a copy is censored when observed care deviates from its assigned strategy.

D. **Repeated trial emulation:** the study constructs a sequence of trials with different time origins and compares initiators with non-initiators at each eligible time. This activates the existing target-trial alignment audit, but does **not by itself** activate the longitudinal g-method subgate. Activate the latter only if treatment-confounder feedback, a dynamic strategy requiring sequential causal identification, or strategy-specific artificial censoring is also present.

If none of A–C apply, record the reason the longitudinal g-method subgate is not triggered and continue ordinary design-specific review. A D-only case remains under the existing target-trial audit. For randomized trials, baseline randomization identifies the treatment-policy/intention-to-treat effect; post-randomization discontinuation alone does not trigger the g-method subgate when the target remains ITT. A hypothetical per-protocol/sustained-adherence effect is different: trigger the subgate when deviations create selection and evolving prognostic factors predict deviation and outcome, especially when prior treatment affects those factors.

## 2. Required causal question

Before judging the method, state:
- target population and eligibility;
- exact intervention/treatment strategies, including timing, grace periods and treatment history;
- comparator strategy;
- time zero and alignment of eligibility, assignment and follow-up;
- outcome and measurement horizon;
- estimand (e.g. marginal risk difference, risk ratio, hazard ratio, mean outcome under a sustained regime, effect of a dynamic rule);
- treatment discontinuation/adherence policy;
- censoring events and their causal role;
- whether interference between individuals is plausible.

Do not treat an estimate for a sustained static strategy as an estimate for an adaptive dynamic rule, or an average per-person resource cap as a finite-capacity allocation policy.

## 3. Method-selection check

The gate must not prescribe MSM-IPTW as the universal solution. It should require a reasoned method/estimand match:

- **MSM with inverse-probability treatment weighting:** a common route for marginal effects under prespecified sustained treatment histories when time-varying confounders are affected by prior treatment. Requires adequate treatment/censoring models and positivity.
- **Parametric g-formula:** can estimate outcomes under specified static or dynamic regimes by modeling the longitudinal covariate, treatment and outcome processes. Its credibility depends on those models and extrapolation.
- **Structural nested models / g-estimation:** can be useful for blip or incremental treatment effects and treatment decisions that depend on evolving history; may have advantages for dynamic decisions and time-varying effect modification, but implementation and model specification are more specialized.
- **History-adjusted/dynamic MSMs:** can model counterfactual outcomes or effects indexed by observed history or parameterized dynamic strategies; the estimand and strategy class must be explicit.
- **Sequential trial emulation:** can create a series of nested target trials at new time origins, often comparing initiators with non-initiators and using inverse-probability-of-censoring weights for deviations. It may target the same estimand as an MSM in some designs, but not automatically; the paper must show alignment.
- **Cloning/censoring/weighting:** appropriate when strategies are not distinguishable at baseline or include grace periods; each clone follows an assigned strategy and is artificially censored at deviation, with weights addressing induced selection.

Time-zero and immortal-time mechanisms remain under the existing TargetTrialEmulation audit. Distinguish post-assignment eligibility selection from post-eligibility strategy misclassification; cloning is relevant when strategies are indistinguishable at baseline, not as a universal correction for every delayed treatment start. The reviewer must identify why the chosen method fits the estimand and data structure, and why a materially plausible alternative was not used when the choice changes interpretation or validity.

## 4. Identification assumptions and diagnostics

Explicitly separate:
1. **Consistency / intervention versions:** the observed outcome under a received strategy corresponds to the counterfactual outcome under that same well-defined strategy; materially different treatment versions must be considered.
2. **Sequential exchangeability:** at each decision time, conditional on measured history, treatment assignment is independent of relevant future potential outcomes. Identify likely unmeasured indications and clinician information.
3. **Sequential positivity:** every treatment decision required by the target strategy has positive probability at each relevant measured history. Assess at each time/history and for the actual strategy, not merely overall treatment counts.
4. **Model specification:** identify every treatment, censoring, outcome and structural model; assess functional forms, time terms, interactions, history depth, and data-adaptive fitting where applicable.
5. **Censoring assumptions:** distinguish ordinary loss to follow-up, death, treatment switching, administrative end, and artificial censoring due to deviation from an assigned strategy.
6. **No interference:** assess when the intervention or resource allocation can affect other individuals.

For weighting approaches, inspect:
- numerator and denominator covariates and time ordering;
- treatment and censoring probabilities;
- stabilized and cumulative weight distributions;
- minimum/maximum and tail quantiles;
- effective sample size or equivalent concentration diagnostics;
- subgroup/time-specific lack of support;
- sensitivity to truncation/trimming and alternative models;
- whether truncation or target-population restriction changes the estimand or introduces a new bias-variance tradeoff.

Do not treat a plausible narrative that overlap exists as equivalent to diagnostics. Do not label a small estimated propensity as proof of structural positivity failure without examining data support, timing, subgroup size and model specification. Distinguish practical sparsity from structural impossibility.

Potential reusable positivity diagnostic: sequential Positivity Regression Trees (sPoRT; Chatton et al. 2025, DOI 10.1097/EDE.0000000000001902) can identify interpretable time-updated subgroups with weak support under static or dynamic strategies, and can also examine censoring support. It is a diagnostic, not an estimator or repair; it is agnostic to whether a detected violation is structural or practical, which requires domain knowledge. A structural positivity violation is an identification problem: unsupported counterfactuals cannot be recovered without additional assumptions or an explicitly changed target. The parametric g-formula is not an automatic cure; extrapolation beyond observed support rests on model assumptions and must be disclosed, not described as empirical support. Weight truncation trades variance against bias and can shift estimates; it does not automatically redefine the formal estimand. A restricted target population, stochastic intervention or revised strategy does change the target and must be declared explicitly; never silently change it.

## 5. Negative controls / no-trigger cases

The gate should remain inactive for:
- repeated outcome measurements after a single baseline exposure when the causal question and confounding structure do not involve time-varying treatment decisions;
- descriptive longitudinal studies without a causal treatment claim;
- static exposure studies with repeated observations where the relevant confounding is baseline-only;
- randomized longitudinal intention-to-treat analyses where randomized assignment is the target and there is no separate per-protocol/adherence estimand with confounded post-randomization deviations (use the existing randomized-trial audit);
- Coffman et al. 2016's Group Medical Clinics RCT example: baseline-randomized GMC versus usual care, repeated LDL measurements at fixed follow-up times, randomized treatment-policy estimand, analyzed with ANCOVA/LDA/cLDA. Repeated outcomes and follow-up alone do not trigger the g-method subgate. Full text and source-linked audit: `docs/audits/2026-12-06-coffman-2016-longitudinal-rct-negative-control-audit.md`.
- time-varying Cox models where time-dependent covariates are not treatment-affected confounders and no other dynamic strategy structure applies;
- randomized per-protocol studies where deviations are handled with appropriate time-varying censoring/weight methods and measurement is adequate;
- studies that already use a suitable g-method or sequential-trial design and adequately report its assumptions and diagnostics (the gate may verify adequacy but should not demand duplicate analyses).

## 6. Source-grounded positive cases

- Hernán, Brumback & Robins 2000: CD4 is affected by prior zidovudine and predicts subsequent zidovudine and mortality; ordinary time-dependent Cox adjustment is biased for the total effect. The paper uses stabilized IPTW and separate censoring weights, compares MSM with SNM/g-computation, and discusses positivity/model constraints.
- Rochon et al. 2016 (CALERIE RCT): baseline randomization protects the ITT contrast, but the separate full-adherence per-protocol estimand is affected by post-randomization treatment-confounder feedback: prior calorie restriction affects evolving % weight loss, which predicts future adherence and outcomes. The paper uses stabilized weights for continuous adherence and early discontinuation. This is a positive case proving that the trigger must include randomized trials when the estimand is hypothetical full adherence, not just observational cohorts. Full audit: `docs/audits/2026-12-06-rochon-2016-rct-adherence-msm-audit.md`.
- Cole et al. 2007: longitudinal viral-load outcome, time-varying CD4 and prior viral load, stabilized IPTC weights, left-censored outcome likelihood, extreme probabilities/weights, trimming and dropout sensitivity.
- Cain et al. 2011: dynamic CD4 threshold strategies with a six-month initiation grace period, cloning across compatible strategies, artificial censoring on deviation, and censoring weights.
- Caniglia et al. 2019/2021: parameterized dynamic monitoring strategies, cloning/artificial censoring, weighted dynamic MSMs for both clinical outcome and expected resource use, sequential positivity/consistency/exchangeability, and no-interference assumption for average per-person resource constraints. All inspected versions retain the generic indicator `L_{t-1}>x`, despite the applied below-threshold monitoring narrative; this is a source-level ambiguity, not a 2021 correction or proof the empirical code used the wrong rule. The journal version adds a separate illustrative two-time-point simulation using `|L_t|>x_t`, a stochastic-strategy weighting extension and a g-formula comparison. The 25,000-subject simulation is in the 2021 journal author manuscript, not in any of the three 2019 versions. The journal text also has an internal strict/non-strict resource-cap inconsistency (<κ in the early formal definition, ≤κ in the later optimizer and applied algorithm).
- Cole et al. 2012 case-cohort study: combines case-cohort sampling with MSM-IPTW and illustrates sampling-weight interactions; the 2012 erratum corrects weighted partial-likelihood notation without changing results/simulations.
- Young et al. 2019 / Xuan et al. 2024–2025 randomized-trial per-protocol methods: randomization protects the ITT/treatment-policy contrast, but not automatically a hypothetical sustained-adherence contrast after nonrandom deviations; measurement intervals can leave residual time-varying confounding even when IPCW is used.
- Young et al. 2019 and Xuan et al. 2024: randomized assignment protects the ITT/treatment-policy effect, but not a hypothetical per-protocol effect after sustained-treatment deviations when evolving prognostic factors affect deviation and outcome and may be affected by prior treatment. Sparse interval measurement can leave residual confounding even with IPW.
- Dickerman et al. 2019 statin/cancer target-trial emulation: 194 sequential monthly trials, dynamic initiation/continuation strategies, per-protocol artificial censoring at deviation, and time-varying nonstabilized IP weights truncated at the 99th percentile. It is a positive case for dynamic strategy/per-protocol weighting and immortal-time-bias detection, but a negative control for asserting treatment-confounder feedback: the article does not establish that prior statin use caused the updated covariates. The reviewer must keep those structures separate. Full audit: `docs/audits/2026-12-06-dickerman-2019-sequential-trial-per-protocol-audit.md`.

## 7. Evidence and implementation boundary

This draft is derived from primary sources and scholarly discovery but is not a validated rule. HRP 20.6.52 already contains `PatientHistoryAndRecurrenceEvidenceGate/LongitudinalCausalConstraintMap` for individual-case reasoning; that rule is not the same as this study-method audit. The current study-method gate, design-capability matrix, target-trial rule, causal-inference discipline and StudyMethodAudit schema have been mapped in `docs/audits/2026-12-06-longitudinal-causal-hrp-gap-map.md`. The remaining question is empirical incremental benefit, not whether HRP contains any longitudinal reasoning rule. Reuse existing study-method evidence blocks and findings domains wherever possible. Do not add a new tool, blocking final check, schema, protocol version, or production behavior until the positive/negative paired benchmark shows a meaningful incremental benefit.

The benchmark must use exact source-backed cases, preserve the same estimand across method comparisons, include realistic negative controls, and score both missed critical defects and false-positive trigger burden. It must distinguish randomized ITT/treatment-policy estimands (no per-protocol g-method trigger) from hypothetical per-protocol estimands where nonrandom deviations create time-varying selection. See `docs/audits/2026-12-06-rct-per-protocol-longitudinal-causal-source-audit.md`. Synthetic cases remain development evidence, not proof of clinical performance.


## 8. Exact existing-HRP and MCP coverage map

See `docs/state/2026-12-06-longitudinal-causal-method-gate-HRP-COVERAGE-MAP.md`. The candidate is an adaptation within the existing StudyMethodReliabilityGate, not a new top-level module or MCP schema domain. The map also records negative controls for initiation-only estimands and the strict distinction between structural positivity failure and weight instability.


### Caniglia version-lineage diagnostic case

Use the exact version sequence as a source-reconstruction case. All inspected versions retain the generic indicator `N(t)=1{L(t-1)>x}`, while the applied HIV narrative says monitoring is more frequent below the CD4 threshold. The 2021 journal version does not correct this generic rule; its separate two-time-point simulation uses a different strategy class based on `|L(t)|>x(t)`. The reviewer should flag the persistent source-level ambiguity, distinguish it from the simulation rule, and not infer that the empirical implementation was reversed without code or author clarification. The 2021 journal text also has an internal strict/non-strict resource-boundary inconsistency. This case tests source/version accuracy and calibrated uncertainty, not proof of an implementation error.


## 9. Trigger calibration and anti-overtrigger rules

The gate has three distinct outcomes; do not collapse them:

1. **No specialized trigger:** the study does not make an observational causal claim about a time-varying treatment/exposure and does not use a dynamic strategy requiring sequential causal identification. Repeated outcomes, repeated covariates, long follow-up, or a time-dependent Cox model alone are insufficient. Descriptive cohorts and static baseline exposures with repeated outcomes remain in ordinary review.
2. **Trigger, method adequate:** a qualifying structure exists, but the selected method, estimand, assumptions and diagnostics are adequately handled. Record that the specialized review was applicable and found no material defect. Do not invent a flaw, require a second method, or demand a redundant reanalysis.
3. **Trigger, material issue:** identify the exact source-supported defect or reporting gap, its consequence for the estimand, and the minimum evidence needed to resolve it. Distinguish demonstrated identification failure from unverified assumptions or missing reporting.

### Trigger boundaries

- Treatment-confounder feedback is present only when a post-baseline covariate both predicts subsequent treatment and the outcome, and prior treatment can affect that covariate.
- Dynamic strategy emulation triggers when an observational causal claim concerns a sequence of treatment decisions based on evolving history.
- Cloning/artificial censoring triggers when copies are assigned to strategies and censored on deviation; assess the induced selection and weights, not the existence of cloning itself.
- Repeated nested trials with distinct time origins activate the existing TargetTrialEmulation audit. They do not automatically activate the g-method subgate when there is no treatment-confounder feedback, no dynamic strategy requiring sequential identification, and no strategy-specific artificial censoring.
- Randomized longitudinal assignment is reviewed under the trial-design rules first. Do not impose observational g-method assumptions merely because treatment and covariates are measured repeatedly.

### Required distinctions

- A structural positivity violation is not the same as unstable but finite weights or small sample size. Truncation cannot restore unsupported counterfactuals.
- Missing weight diagnostics are a reporting/verification gap, not proof that the estimate is biased. Require distributions, tail quantiles, ESS, balance and sensitivity only where the selected weighting method makes them relevant.
- Weight truncation is a bias-variance tradeoff, not a routine repair. Record the target population/estimand implications.
- Clone-specific artificial censoring is distinct from ordinary loss to follow-up. State exactly which deviation triggers censoring and how selection is handled.
- Case-cohort sampling weights are distinct from treatment and censoring weights. A correct combination is not a defect.
- Treatment discontinuation adjustment depends on the intervention estimand. An initiation-only/assignment-like estimand does not automatically require censoring at discontinuation; a sustained per-protocol estimand must address deviations.
- A resource constraint on expected average use per person is not a finite-capacity allocation model when no-interference/no-competition is assumed.
- A dynamic rule's time index and indicator direction must match the information available at the decision time and the described action. When source versions disagree, record the version-specific discrepancy and do not infer that the empirical implementation followed the wrong rule without evidence.

### Pilot benchmark boundary

The 21-case development pilot is stored in the public benchmark directory as model inputs only. Its grader key is in the owner's private owner-pages repository. The pilot includes trigger-defect, trigger-adequate and no-trigger cases. It is exploratory; it cannot establish general performance or replace a larger untouched holdout.
