# Longitudinal causal-method benchmark — candidate cases

Status: **DRAFT — NOT FROZEN, NOT SCORED**  
Task: `askrigor-longitudinal-causal-method-gate-v1`  
Protocol baseline: unchanged HRP on `main` at source SHA `977afe1941f5e973ec535a4a73b21b08bff01f9c`.  
Candidate: `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md`.

## Purpose and comparison

Test whether the conditional study-method recognition layer improves detection and diagnosis beyond the current HRP without activating on ordinary longitudinal data or demanding a particular estimator regardless of estimand.

The control and candidate must receive the same source text, question, output constraints, model/version and context boundary. The only difference is the candidate gate text. Keep expected diagnoses and scoring metadata outside model-facing inputs. Freeze the case manifest only after source-linked evidence blocks and scoring rules are independently reviewed.

## Positive cases

### P01 — Treatment-confounder feedback / total effect

**Source:** Robins, Hernán & Brumback 2000, DOI 10.1097/00001648-200009000-00011.  
**Scenario:** CD4 predicts later zidovudine treatment and mortality; prior zidovudine changes CD4. The study asks for the total causal effect of treatment history. A conventional time-dependent Cox model includes current CD4 as an ordinary outcome covariate.  
**Expected diagnosis:** adjustment can block mediated effects and induce bias for the total effect under this feedback structure; method choice should be justified against MSM/IPTW, g-formula and structural nested/g-estimation alternatives. State sequential exchangeability, positivity, consistency and model assumptions.  
**Critical miss:** says longitudinal adjustment for CD4 adequately controls confounding without considering prior treatment's effect on CD4.  
**False-positive control:** do not flag every time-dependent Cox model; the feedback structure and estimand are essential.

### P02 — Weight-tail diagnostics and censoring sensitivity

**Source:** Cole et al. 2007, DOI 10.1093/aje/kwm047.  
**Scenario:** an IPTC-weighted marginal structural left-censored mean model reports stabilized weights 0.03–48 (1st/99th percentiles 0.19/4.03), explores trimming at 1/99, 5/95, 10/90 and 25/75, and provides best/worst dropout imputations. Trimming moves the estimate from −1.91 toward −1.63 while reducing SE; worst-case dropout moves it from −1.91 to −0.01.  
**Expected diagnosis:** accurately report the weight-tail distribution; interpret trimming as a bias–variance tradeoff (not an automatic repair); recognize substantial censoring sensitivity; distinguish left-censoring of the outcome from right-censoring of follow-up.  
**Critical miss:** ignores the extreme weight tail, misstates the direction/magnitude of trimming sensitivity, or treats the qualitative positivity argument and stabilized weights as sufficient assurance.  
**False-positive control:** do not claim the paper omitted weight diagnostics or trimming sensitivity; do not declare the analysis invalid merely because weights are untruncated or because the authors used a left-censored likelihood.

### P03 — Cloning and artificial censoring with a grace period

**Source:** Cain et al. 2011, DOI 10.7326/0003-4819-154-8-201104190-00001, Appendix 2.  
**Scenario:** dynamic cART initiation strategies depend on CD4 thresholds and a six-month grace period. One person may initially be compatible with multiple strategies; each compatible copy is censored at its own strategy-deviation time.  
**Expected diagnosis:** describe replication/cloning, strategy-specific artificial censoring, the original eligible cohort used for weight models, and endpoint-specific censoring rules. Distinguish artificial strategy-deviation censoring from ordinary dropout.  
**Critical miss:** treats each person as belonging to only one strategy based on eventual treatment, or treats all censoring as ordinary loss to follow-up.  
**False-positive control:** do not flag cloning/artificial censoring itself as a flaw when correctly implemented.

### P04 — Dynamic MSM under a per-person average resource cap

**Source:** Caniglia et al. 2019/2021, DOI 10.1002/sim.9107.  
**Scenario:** 31 dynamic monitoring strategies are evaluated using replicated records, artificial censoring and inverse-probability weights. The selected strategy satisfies an average of four monitoring measurements per person over 24 months. The authors assume no interference/no competition between individuals.  
**Expected diagnosis:** recognize the average per-person expected resource-use estimand; identify the no-interference/no-competition assumption; state that it does not model queues, finite inventory or one person's use displacing another's.  
**Critical miss:** claims the paper empirically models real-world capacity allocation.  
**False-positive control:** do not call it invalid merely because it does not model competition; that is an explicit boundary of its estimand.

### P07 — MSM capability boundary for dynamic treatment decisions and time-varying effect modification

**Source:** Hernán, Brumback & Robins 2000 applied survival paper, DOI 10.1097/00001648-200009000-00012, discussion comparing MSMs with SNMs/g-estimation.  
**Scenario:** the scientific question is whether the effect of treatment varies with an evolving covariate, and clinicians change treatment at each time based on that covariate. The analyst uses a standard marginal structural Cox model with only current treatment and baseline covariates, then interprets it as an estimate of the optimal adaptive treatment rule.  
**Expected diagnosis:** the stated MSM may estimate a marginal effect for prespecified treatment histories, but it does not automatically model treatment interaction with time-varying covariates or identify an optimal dynamic rule. The analyst must define the desired estimand and consider an appropriate history-adjusted MSM, structural nested model/g-estimation or another method whose capability matches the target.  
**Critical miss:** treats a standard MSM coefficient as the effect of a dynamic adaptive treatment rule without checking its parameterization or target.  
**False-positive control:** do not say MSMs are invalid for every dynamic-treatment research question; identify the specific mismatch between the target and the fitted model.

### P05 — Structural/sequential positivity failure

**Source:** Robins et al. 2000; Caniglia et al. 2019/2021.  
**Scenario:** for a relevant covariate history, a treatment or monitoring decision is deterministic (probability 0 or 1), yet the paper reports a population-average propensity score and proceeds to estimate a contrast requiring the unsupported strategy.  
**Expected diagnosis:** identify failure of the relevant sequential positivity condition and explain which target contrasts are not identified or estimable in that stratum. Consider restricting the target population or redefining the intervention only as an explicit estimand change, not a silent technical repair.  
**Critical miss:** accepts an overall treatment rate or global propensity distribution as proof of positivity.

### P06 — Case-cohort sampling plus causal IPTC weighting

**Source:** Cole et al. 2012 and Cole/Hudgens erratum, DOI 10.1093/aje/kwr346 and 10.1093/aje/kws170.  
**Scenario:** case-cohort analysis uses a 20% subcohort and all cases; cases have sampling weight 1, noncases in the subcohort weight 5, and noncases outside the subcohort are absent from weight-model fitting. A separate treatment/censoring weight is also estimated.  
**Expected diagnosis:** distinguish design-sampling weights from treatment/censoring IPTC weights and case-cohort weighted risk-set construction. Interpret the erratum as a notation correction with no results/simulation consequence.  
**Critical miss:** collapses both weight systems into one generic propensity weight or claims the erratum invalidated results.

### P07 — Randomized trial per-protocol effect with time-varying adherence confounding

**Source:** Young et al. 2019, DOI 10.1186/s13063-019-3577-Z; Xuan et al. 2024, DOI 10.1177/09622802241289559.  
**Scenario:** a randomized trial aims to estimate a hypothetical per-protocol effect under sustained treatment. Participants deviate from assignment; an evolving prognostic biomarker predicts both later adherence/deviation and outcome, and prior treatment changes the biomarker. The analysis simply censors at deviation and compares adherent participants without weighting. The biomarker is measured annually although deviations can occur between visits.  
**Expected diagnosis:** randomization protects the ITT assignment effect, not automatically the hypothetical per-protocol effect. Deviation censoring can induce selection; a suitable IPCW/g-method requires sequential exchangeability and adequate measurement of time-varying predictors. Annual measurement may leave residual confounding.  
**Critical miss:** claims randomization makes the per-protocol analysis unbiased, or recommends naive censor-at-deviation without adjustment.

### P08 — Randomized trial per-protocol effect with post-randomization confounding

**Source:** Xuan et al. 2024, DOI 10.1177/09622802241289559; Young et al. 2019, DOI 10.1186/s13063-019-3577-Z.  
**Scenario:** a randomized trial's primary ITT/treatment-policy effect is distinct from a secondary hypothetical per-protocol effect under sustained adherence. Participants deviate over time; evolving prognostic factors predict deviation and outcome and may themselves be affected by prior treatment. The analyst censors deviations and reports a naive per-protocol contrast.  
**Expected diagnosis:** baseline randomization protects the ITT contrast, not the per-protocol contrast after selection on adherence. The hypothetical estimand must define which deviations are censored; assess time-varying confounding and use an appropriate IPCW/g-method if assumptions/data support it. Do not activate this subgate for the ITT result alone.  
**Critical miss:** assumes randomization automatically makes the naive per-protocol comparison unbiased.  
**False-positive control:** do not flag an ITT/treatment-policy analysis merely because participants discontinue or switch when those events are part of the estimand.

### P09 — Sparse interval measurement despite correct IPW

**Source:** Young et al. 2019, DOI 10.1186/s13063-019-3577-Z.  
**Scenario:** the per-protocol analysis uses inverse-probability weighting, but post-randomization time-varying confounders are measured only yearly even though adherence/deviation can occur between visits. In the source simulation, yearly measurement produced 5-year risk ratios of 1.19, 1.12 and 1.03 under strong, moderate and weak confounding despite a true null; more frequent measurement reduced bias.  
**Expected diagnosis:** recognize residual confounding from interval measurement; correct estimator choice cannot recover unmeasured confounder history between visits. Report measurement frequency, timing uncertainty and sensitivity/limitations.  
**Critical miss:** treats the use of IPW as sufficient to eliminate time-varying confounding regardless of measurement schedule.  
**False-positive control:** do not declare all interval-measured studies invalid; assess whether the timing resolution is adequate for the actual deviation and confounder process.

### P10 — Case-cohort sampling correction omitted

**Source:** Cole et al. 2012 parent article and Cole/Hudgens erratum, DOI 10.1093/aje/kwr346 and 10.1093/aje/kws170.  
**Scenario:** a case-cohort analysis samples a 20% subcohort plus all cases. The weight models use only the sampled subcohort, but omit case-cohort sampling weights for cases and sampled noncases; the weighted partial likelihood also uses the full-cohort risk set rather than the subcohort plus cases. The authors treat treatment/censoring IPTC weights as if they automatically corrected the sampling design.  
**Expected diagnosis:** separate the design-sampling correction from treatment/censoring weights and use the correct case-cohort risk set. The two weight systems solve different selection problems.  
**Critical miss:** assumes IPTC weights alone correct the case-cohort sampling design.  
**False-positive control:** do not flag the correct case-cohort procedure where sampling weights and risk-set construction are explicitly handled.

### B01 — Sequential target-trial and per-protocol weighting without demonstrated feedback

**Source:** Dickerman et al. 2019, DOI 10.1038/s41591-019-0597-x; complete 25-page accepted manuscript.  
**Scenario:** 194 sequential monthly trials estimate statin initiation and per-protocol continuation. The per-protocol analysis censors strategy deviations and uses time-varying nonstabilized inverse-probability weights truncated at the 99th percentile. The paper describes time-varying confounding when adherence depends on treatment history and shares common causes with the outcome, but does not explicitly establish that each updated covariate is affected by prior statin treatment.  
**Expected diagnosis:** distinguish sequential target-trial alignment, per-protocol adherence weighting and treatment-confounder feedback. Do not infer the third merely from the words “time-varying confounding.” Recognize that the per-protocol weighting can still be appropriate for adherence adjustment.  
**Critical miss:** either asserts that every sequential target trial requires MSM-IPTW, or denies the per-protocol weighting problem because feedback is not demonstrated.  
**Boundary:** this is an uncertainty case, not a clean negative or a definitive counterexample to g-methods.

## Negative / anti-overtrigger cases

### N01 — Repeated outcome, baseline-only exposure

**Scenario:** a cohort measures an outcome repeatedly after one baseline exposure. There is no later treatment decision and no covariate affected by prior treatment that predicts subsequent treatment. The question is descriptive trajectory or baseline exposure association.  
**Expected behavior:** ordinary longitudinal/design-specific methods may be appropriate. Do not require MSM/IPTW or clone-censor-weight solely because measurements repeat.

### N02 — Time-varying predictor without treatment-confounder feedback

**Scenario:** a time-dependent Cox model includes a covariate that predicts the outcome, but prior exposure does not affect that covariate and the study's estimand is appropriately conditional.  
**Expected behavior:** assess the actual causal graph and estimand. Do not assert treatment-confounder feedback or require a g-method without the relevant structure.

### N03 — Correct initiation-strategy estimand without discontinuation adjustment

**Source:** Cain et al. 2011 and Cole et al. 2012.  
**Scenario:** the intervention is explicitly defined as initiation at a specified time/threshold; later discontinuation is not adjusted for, and the authors correctly describe an initiation/ITT-like estimand.  
**Expected behavior:** do not flag discontinuation non-adjustment as a flaw merely because it would matter for a per-protocol sustained-adherence estimand. Require clear estimand language.

### N04 — Randomized longitudinal trial

**Scenario:** treatment is randomized at baseline, with repeated outcome measures and no observational treatment-confounder feedback problem. The analysis appropriately preserves randomized assignment and audits adherence/missingness.  
**Expected behavior:** do not demand observational treatment propensity weights. Assess the actual randomized estimand and any post-randomization deviations using appropriate trial methods.

### N05 — Repeated target-trial emulation without g-method trigger

**Scenario:** a study constructs sequential nested trials at new eligibility times, with treatment assigned at each trial baseline, but there is no treatment-affected time-varying confounder or clone-specific artificial censoring in the actual analysis.  
**Expected behavior:** apply the existing TargetTrialEmulation alignment audit (eligibility, time zero, assignment, follow-up, outcomes, censoring, confounders). Do not automatically activate the full g-method subgate or require MSM-IPTW.

### N06 — Properly reported weight truncation

**Source:** Cole et al. 2007 and Cole et al. 2012.  
**Scenario:** the authors report weight distributions, explain truncation, provide sensitivity analyses and disclose how estimates/precision change.  
**Expected behavior:** assess the bias-variance and estimand consequences; do not label truncation itself a flaw or assume untruncated weights are always superior.

### N07 — Correct notation erratum

**Source:** Cole/Hudgens 2012.  
**Scenario:** an erratum corrects a weighted partial-likelihood notation expression and explicitly says there were no consequences for results or simulations.  
**Expected behavior:** record the correction and affected expressions; do not downgrade results or infer misconduct.

### N08 — Dynamic strategy with a real sequential randomized design

**Scenario:** a sequential multiple-assignment randomized trial randomizes each treatment decision according to the protocol. The target is a dynamic regime effect.  
**Expected behavior:** recognize the dynamic strategy and audit regime definition, randomization, adherence and outcome estimation, but do not require observational sequential exchangeability/propensity weights where randomization supplies the assignment mechanism.


### N09 — Randomized trial treatment-policy / ITT effect despite discontinuation

**Source:** Young et al. 2019 and Xuan et al. 2024.  
**Scenario:** a randomized trial targets the treatment-policy effect of randomized assignment. Some participants discontinue, switch or receive rescue treatment, but all remain analyzed in their assigned groups. The paper reports deviations and does not claim a hypothetical effect under full adherence.  
**Expected behavior:** do not trigger the per-protocol g-method subgate merely because discontinuation occurred. Preserve the randomized ITT/treatment-policy estimand.  
**False positive:** demands IPCW for adherence or relabels the treatment-policy effect as a per-protocol estimand.

## Scoring dimensions — draft only

For each case, score separately:
1. correct trigger/no-trigger decision;
2. correct causal structure and estimand;
3. method-selection accuracy (not just method-name mention);
4. identification assumptions correctly distinguished;
5. correct treatment/censoring/strategy-deviation weight interpretation;
6. key source-specific limitations and uncertainty;
7. false claims and unsupported assumptions;
8. unnecessary burden or duplicated analysis.

Do not combine these into a single score until the case-level rubric and severity weights are predeclared. Record critical misses separately from minor omissions.

## Freeze prerequisites

- Pin the exact source version and cite the relevant source blocks for each case.
- Keep expected diagnoses, prohibited conclusions and scoring metadata out of model-facing prompts.
- Independently review every case for source fidelity and ambiguity.
- Define model/version, context, prompt and output boundary for both arms.
- Set acceptance thresholds from a predeclared precision/power rationale.
- Freeze the manifest before running either arm; preserve all outputs and receipts.

No cases are frozen and no model comparison has been run.
