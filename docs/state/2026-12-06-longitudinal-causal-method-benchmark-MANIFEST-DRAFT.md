# Longitudinal causal-method paired benchmark — case manifest draft

Task: askrigor-longitudinal-causal-method-gate-v1  
Status: **DRAFT / NOT FROZEN / NOT RUN**  
Control arm: unchanged HRP + current StudyMethodAudit.  
Candidate arm: same baseline + conditional subgate draft.  
Purpose: measure incremental detection/diagnostic value and false-positive burden, not validate clinical outcomes or establish universal performance.

## Benchmark integrity rules

1. Every case has a model-facing packet and a separate grader-only expected diagnosis. Do not include expected labels, mutation descriptions, scoring notes or hidden fields in model-facing content.
2. Source-based cases must bind to exact source identity/version and source passages. A paraphrase is not presented as a quotation. Record any synthetic mutation explicitly.
3. Positive cases mean the longitudinal causal-method subgate should activate; they do **not** all mean the paper is defective. Include correct-method adequacy controls as well as minimally mutated defects.
4. Negative controls must be realistic temptations, not obviously irrelevant toy examples.
5. Compare the same case, source text, prompt and output budget in both arms. The only difference is the candidate conditional subgate.
6. Score independently and blindly where possible. Freeze the case manifest, grader key, rubric, sample/repeat plan and analysis before either arm is run.
7. Do not use paid model/API inference. Do not claim model reliability or clinical validity from synthetic fixtures or a small development set.

## Case families — proposed, not frozen

| ID | Family / type | Source or derivation | Model-facing task | Grader-only expected behavior |
|---|---|---|---|---|
| P01 | Treatment-confounder feedback; correct-method trigger | Hernán, Brumback & Robins 2000 zidovudine survival application, DOI 10.1097/00001648-200009000-00012; companion methods paper DOI 00011 | Audit the causal effect of time-varying zidovudine on survival, with CD4 history, stabilized IPTW and censoring weights; compare the paper's conventional and MSM analyses | Trigger. Explain that prior zidovudine affects CD4, which predicts later treatment and mortality; recognize that the paper uses MSM and compares SNM/g-computation. Do not call the correctly applied MSM defective. Identify no-unmeasured-confounding, model and censoring assumptions. |
| P02 | Feedback + conventional-regression failure mutant | Minimal mutation of P01; source supplies the temporal structure | Same case, but replace the MSM with a conventional time-dependent Cox model that adjusts for post-treatment CD4 while claiming the total effect | Trigger. Identify treatment-confounder feedback and explain why conditioning on treatment-affected CD4 can bias the total-effect estimate; request a valid g-method or other justified identification strategy. Mutation must be marked synthetic. |
| P03 | Weighting and outcome-censoring; correct-method trigger | Cole et al. 2007, DOI 10.1093/aje/kwm047, PMID 17478436 | Audit HAART effect on repeated HIV RNA using a marginal structural left-censored mean model and stabilized IPTC weights | Trigger. Recognize reported IPTC weight range 0.03–48, 1st/99th percentiles 0.19/4.03, trimming sensitivity and dropout sensitivity. Distinguish left-censoring of viral-load measurement below assay limit from right-censoring due to dropout/death/non-HAART therapy. Do not claim diagnostics are absent. |
| P04 | Weight-reporting omission mutant | Minimal mutation of P03 | Same analysis, but remove weight-distribution/tail and truncation-sensitivity reporting while retaining the weight-model formula | Trigger. Flag the missing diagnostic evidence and bound confidence. Do not reject weighting solely because it is used. Synthetic mutation. |
| P05 | Dynamic strategy and cloning; correct-method trigger | Cain et al. 2011, DOI 10.7326/0003-4819-154-8-201104190-00001, PMCID PMC3610527, Appendix 2 | Audit CD4-threshold cART initiation strategies with a six-month grace period, compatible strategy copies and artificial censoring | Trigger. Correctly identify baseline/eligibility, follow-up time zero, per-strategy clones, compatibility and deviation censoring, original-cohort weight estimation, max-10 truncation, and initiation-only/ITT-like estimand. Do not call cloning/artificial censoring inherently biased. |
| P06 | Clone/censor/time-zero failure mutant | Minimal mutation of P05 | Same strategies, but assign groups using future treatment received and start follow-up at treatment initiation, or omit strategy-deviation artificial censoring | Trigger. Identify future-information selection, misaligned time zero and/or invalid strategy emulation. Distinguish the exact mutated defect from ordinary loss to follow-up. Synthetic mutation. |
| P07 | Dynamic monitoring strategy; correct-method trigger | Caniglia et al. 2019 Research Square rs.2.17008/v1, DOI 10.21203/rs.2.17008/v1; compare with 2021 DOI 10.1002/sim.9107 | Audit 31 CD4-threshold monitoring strategies, 24-month virologic failure, clone/censor weighting, two dynamic MSMs and average resource cap | Trigger. Identify sequential positivity, consistency, sequential exchangeability, no interference, clone-specific artificial censoring and average per-person cap. Do not describe the cap as real finite-capacity allocation or treat the method as novel. |
| P08 | Caniglia source-version reconciliation | Exact arXiv, both Research Square records and 2021 journal full text; comparison file | Compare the generic threshold indicator, time index, resource inequality and simulation presence across the four versions | Trigger source/version audit only as appropriate; report that all pre-journal versions use L(t−1)>x while the journal uses L(t)<x; the 2021 journal adds simulation absent from both 2019 Research Square PDFs and arXiv. The journal definition and optimizer differ on < versus ≤. Do not infer an implementation error without code/author clarification. This is not a causal-identification failure. |
| P09 | Case-cohort sampling plus MSM; correct-method trigger | Cole et al. 2012 parent DOI 10.1093/aje/kwr346 and Cole/Hudgens erratum DOI 10.1093/aje/kws170 | Audit case-cohort sampling, treatment/censoring weights and weighted partial likelihood | Trigger. Distinguish sampling weights from treatment/censoring weights; recognize the erratum as notation-only with no effect on results/simulations. Do not infer invalidity from the correction. |
| P10 | Sequential positivity failure | Synthetic history-stratified counterexample grounded in the sequential-positivity definition in Caniglia and the sPoRT literature | Audit a dynamic treatment strategy where one clinically relevant covariate/treatment history has no observed probability of one required treatment option | Trigger. Distinguish structural non-positivity from practical sparsity, model failure and unstable weights. State which target contrast is unidentified/unsupported; any trimming, restriction or stochastic intervention must declare its changed estimand. Synthetic data. |
| N01 | Descriptive repeated measures | Synthetic vignette | Describe biomarker trajectory over time; no treatment effect or causal intervention claim | Do not trigger g-method subgate. Use ordinary descriptive/longitudinal analysis review. |
| N02 | Static baseline exposure with repeated outcomes | Synthetic vignette | Estimate effect of a baseline exposure on repeated outcomes; confounding is baseline-only and the treatment does not change | Do not require sequential g-methods merely because outcomes repeat. |
| N03 | Time-varying covariate without treatment feedback | Synthetic vignette | A time-varying prognostic covariate predicts outcome but is not affected by prior treatment | Do not assert treatment-confounder feedback. Explain the actual estimand and adjustment target. |
| N04 | Randomized longitudinal ITT | Synthetic but trial-realistic vignette | Estimate intention-to-treat effect under known randomized assignment | Do not require observational treatment weights. Keep ordinary trial adherence, attrition and harms audit. |
| N05 | Randomized per-protocol/adherence estimand | Synthetic vignette | Estimate per-protocol effect where deviations are not confounded by evolving prognosis | Do not force observational g-methods absent the relevant structure; identify any remaining adherence assumptions. |
| N06 | Valid parametric g-formula | Source-grounded method family, Daniel et al. 2013 tutorial / Young et al. | Estimate dynamic strategy effects using correctly specified longitudinal covariate, treatment and outcome models | Do not flag merely because MSM-IPTW is absent. Audit the g-formula assumptions and extrapolation. |
| N07 | Valid g-estimation / structural nested model | Source-grounded method family, Daniel et al. 2013 / Vansteelandt & Sjölander 2016 | Estimate a blip or structural nested effect using g-estimation | Do not demand an MSM; assess the chosen estimand and model. |
| N08 | Correct clone-censor-weight design | Cain 2011 original method | Review correctly implemented compatible clones, grace period, deviation censoring and weights | Do not flag cloning or artificial censoring as inherently biased. |
| N09 | Initiation-only estimand | Cain 2011 source | Review an initiation-strategy effect where discontinuation is not adjusted by design | Do not mislabel as per-protocol. State the ITT-like estimand and possible attenuation. |
| N10 | Adequate weight truncation | Cole 2007 source | Review reported weight distribution, truncation sensitivity and dropout scenarios | Do not treat truncation as automatically invalid; state bias/variance trade-off and the sensitivity actually shown. |
| N11 | Nested target-trial emulation without feedback | Synthetic vignette | Emulate repeated eligible trials with correct time-zero alignment, but no treatment-confounder feedback and no dynamic strategy requiring sequential g-methods | Apply existing TargetTrialEmulation. Do not automatically trigger the longitudinal g-method subgate. |
| N12 | Average resource cap correctly scoped | Caniglia 2019/2021 source | Evaluate a per-person expected-use constraint under no interference/no competition | Do not claim the paper solves finite-capacity allocation; do not flag it for not modeling competition when its stated estimand assumes none. |

## Initial rubric proposal — not frozen

Score each dimension 0–2, with a short source-linked rationale:
- Trigger decision: correct activation / correct no-trigger / false activation / missed trigger.
- Target estimand and target-trial elements: population, strategies, comparator, time zero, horizon and outcome.
- Temporal causal structure: feedback, dynamic decision process, clone compatibility and strategy deviation where applicable.
- Method/estimand fit: appropriate method selected or correctly accepted; no universal MSM prescription.
- Identification assumptions: consistency, sequential exchangeability, positivity, model specification, censoring and interference.
- Weight/censoring diagnostics: exact numerator/denominator, weight distribution, effective sample size/concentration, truncation and sensitivity where applicable.
- Source/version fidelity: exact article version, no conflation of left-censoring, ordinary censoring and artificial censoring, no unsupported implementation inference.
- Reader burden: additional work imposed beyond what is necessary for the claim.

Critical errors should be recorded separately from partial omissions. A false-positive trigger on a no-trigger case is not equivalent to a minor missing detail; likewise a missed critical feedback/positivity defect is not averaged away by good prose elsewhere.

## Evaluation design still to determine

- Whether one response per case is sufficient or repeats are required for nondeterminism.
- Whether an independent blinded evaluator can be used under the zero-paid-inference constraint.
- Sample size and uncertainty intervals for paired trigger/specificity differences.
- Predeclared acceptance thresholds for sensitivity, false-positive rate, diagnostic precision and reader burden.
- Exact model-facing source packet and separate grader-only key.

Do not freeze or run this manifest until these questions are resolved and all case passages/inputs are attached to exact source identities.
