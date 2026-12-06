# Longitudinal causal-method source audit — first primary-source pass

**Task:** `askrigor-longitudinal-causal-method-gate-v1`  
**Branch:** `chat/longitudinal-causal-method-gate-20261206`  
**Status:** partial source audit; not a protocol recommendation, not a benchmark result.

This record separates inspected source content from interpretation. Search snippets and scholarly extraction are discovery aids only. Where the complete source or appendix has not been inspected, that is stated.

## 1. Cain et al. (2011): target-trial emulation and Appendix 2

**Source:** Cain LE et al., “When to Initiate Combined Antiretroviral Therapy to Reduce Mortality and AIDS-Defining Illness in HIV-Infected Persons in Developed Countries: An Observational Study,” *Annals of Internal Medicine* 154(8):509–515 (2011), DOI [10.7326/0003-4819-154-8-201104190-00001](https://doi.org/10.7326/0003-4819-154-8-201104190-00001), PMID 21502648, PMCID PMC3610527.  
**Access:** indexed full article text and Appendix 2 narrative retrieved from the PMC-indexed author manuscript; the original Appendix Figure was not separately inspected in this pass. The online supplemental PDF containing Tables S1/S2 was also inspected; it illustrates expanded records, but is not a substitute for Appendix 2.

### Target trial and estimand

- Eligible population: HIV-infected, age at least 18, ART-naive, no prior AIDS-defining illness, no pregnancy when known, no prior CD4 below 500 cells/µL, and CD4/HIV-RNA measurements within six months. Baseline is the first time all criteria are met.
- The comparison is between dynamic initiation strategies: do not start while CD4 is at/above a threshold; start within six months after the recorded CD4 count first falls below that threshold.
- The primary thresholds discussed in Appendix 2 are 500 and 350 cells/µL. The analysis generalizes to thresholds 200–500 in 10-cell increments.
- Follow-up starts at the first CD4 below 500 cells/µL, not at the first future treatment date. This is central to the estimand and the handling of the grace period.
- Outcomes: all-cause mortality and AIDS-defining illness or death. For the mortality-only outcome, clones are also censored if cART is not initiated within six months of an AIDS-defining illness diagnosis.

### Appendix 2: expansion and artificial censoring

Appendix 2 frames the observational analysis as emulation of a hypothetical nonblinded randomized trial. For each person, determine which threshold strategies are still compatible with the observed treatment/CD4 history. Make an exact copy of the person's data for each compatible threshold. Artificially censor a copy when the observed history ceases to follow that assigned strategy.

The six worked examples establish important edge cases:

- A person whose first CD4 below 500 is 450 and who has not initiated treatment is initially compatible with both the 500 and 350 thresholds. If treatment begins in month four while CD4 remains above 350, the 350-threshold copy is censored then; later outcome information contributes only to the 500 strategy.
- If treatment begins ten months after the first CD4 below 500 while still above 350, the copy for the 500 strategy is censored after its six-month grace period; the 350 copy is censored when the person initiates before crossing 350. Later outcomes contribute to neither strategy.
- If a CD4 of 300 is recorded in month eight before treatment, the 350 copy remains compatible while the 500 copy is already censored.
- If the first CD4 below 500 is already below 350 and treatment begins in month two, both strategy copies remain compatible; an outcome occurring before treatment is counted for both because both histories were still compatible when the outcome occurred.
- A person who initiated before ever crossing below 500 is excluded from the outcome analysis for these strategies, but still contributes to estimation of the weights.

These examples are not equivalent to classifying each person once by the treatment they eventually received. The same observed person can contribute to several compatible strategy copies until a strategy-specific deviation occurs.

### Weight construction

- The outcome model is fitted to the expanded data set.
- The probability models are fitted in the original, unexpanded study population of 20,971 eligible persons.
- Separate pooled-logistic treatment-initiation weight models are fitted for person-time before and after the first CD4 below 500.
- Time-fixed covariates before the threshold crossing are measured at initial baseline; after crossing, they are measured at the first CD4 below 500.
- Weight-model predictors include baseline covariates, time-varying CD4 and HIV-RNA, time since last laboratory measurement, and (for mortality alone) AIDS-defining illness diagnosis.
- For uncensored observations, the probability of the person's observed treatment history is equivalent to the probability of remaining uncensored. The paper uses inverse probabilities of this history to correct selection induced by artificial censoring.
- Weights are truncated at a maximum of 10 for statistical efficiency; the authors report truncation had little effect on estimates.
- The method intentionally does not adjust for treatment discontinuation. The target intervention is defined by initiation; this produces an intention-to-treat-like contrast and may attenuate differences if discontinuation differs by strategy. The authors argue that adjusting for discontinuation would not be appropriate or clinically interesting if discontinuation is often toxicity-related.

### Interpretation and limits

This paper is a concrete example of cloning, strategy-specific artificial censoring, and inverse-probability weighting. It also shows why a methods audit must distinguish:
1. ordinary loss-to-follow-up / administrative censoring;
2. artificial censoring caused by deviation from an assigned strategy;
3. the treatment-history probabilities used to weight the artificially censored clones.

Do not describe the method as merely “IPCW for dropout”: its defining censoring is strategy-deviation censoring. Do not infer that the analysis has separately corrected every source of ordinary loss-to-follow-up or competing-risk selection; the audited text here does not establish that.

## 2. Caniglia et al. (2019): dynamic MSM under an average resource constraint

**Source:** Caniglia EC, Murray EJ, Hernán MA, Shahn Z, “A Note on Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models,” arXiv:1903.06488v1, submitted 14 February 2019. [Abstract and version record](https://arxiv.org/abs/1903.06488); [full PDF](https://arxiv.org/pdf/1903.06488).  
**Access:** complete 11-page preprint text inspected.

### Exact assumptions stated

The preprint explicitly states:
- no interference between individuals;
- sequential positivity;
- consistency;
- sequential exchangeability.

It defines the counterfactual resource constraint as a cap on the expected number of treatment/monitoring events per individual over a fixed period, and optimizes expected outcome over a parameterized class of dynamic strategies subject to that constraint.

**Important scope limitation:** although the motivation discusses competition for resources, the stated counterfactual setup assumes no competition between individuals for access to care. This is an average per-person utilization constraint, not a finite-capacity allocation, queueing, or interference model.

### Method

- Discrete-time longitudinal data with time-varying covariate and monitoring histories.
- A parameterized family of dynamic monitoring strategies.
- Replicate each subject for each strategy that the observed history follows; construct an expanded data set.
- Fit weighted least-squares dynamic marginal structural models for both counterfactual clinical outcome and counterfactual resource use.
- Weight contributions by the product over time of a reference monitoring density divided by the observed-history monitoring probability.
- Choose the strategy maximizing expected clinical outcome while satisfying the expected resource-use cap.

### HIV monitoring application

- Population: ART-naive people with HIV who initiated ART in 2000 or later and achieved confirmed viral suppression within 12 months; baseline at confirmed suppression, with age/CD4/no prior AIDS/pregnancy criteria.
- 31 monitoring strategies defined by CD4 thresholds 200–500 cells/µL in 10-cell increments, with more frequent monitoring below threshold and less frequent monitoring above threshold.
- Follow-up to death, pregnancy, loss to follow-up, or administrative end.
- Outcome: virologic failure at 24 months.
- Artificial censoring occurs when a person's observed monitoring history no longer follows the assigned strategy; inverse-probability weights address selection induced by this censoring.
- Under a hypothetical average cap of four measurements per person over 24 months, the selected CD4 threshold was 320 cells/µL.
- The paper reports wide confidence intervals and notes that the selected optimum is only within the parameterized strategy class. The resource cap of four was chosen illustratively; different caps yield different optima.

### Diagnostic implication

The existence of repeated measures or a dynamic strategy does not by itself establish that the method is defective. The source-specific audit must ask whether the target strategy, sequential assumptions, support at each history, replication/censoring rule, and weighting process are coherent with the estimand. A “resource constraint” label must not be misread as a true system-capacity model.

## 3. Cole & Hudgens (2012): erratum

**Source:** Cole SR, Hudgens MG, “Re: ‘Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death’,” *American Journal of Epidemiology* 175(7):732 (2012), DOI [10.1093/aje/kws170](https://doi.org/10.1093/aje/kws170). [Primary erratum record](https://academic.oup.com/aje/article/175/7/732/155766); [indexed full notice](https://pmc.ncbi.nlm.nih.gov/articles/PMC3662501/).

The erratum corrects notation in the weighted partial-likelihood contribution for a failing participant in both the case-cohort Methods expression and the full-cohort expression in Appendix 1. The authors explicitly state that the notation error had no consequences for results or simulations. It is therefore a notation correction, not evidence of a changed estimate, invalid simulation, or general failure of marginal structural models. The parent 2012 case-cohort paper still requires a full methods audit before the correction can be interpreted in its full technical context.

## 4. Implications for a conditional AskRigor gate

The source evidence supports several *distinct* candidate diagnostic questions, but does not yet establish that HRP lacks them:

1. Is the estimand a sustained/dynamic strategy or a point exposure, and does the model actually represent it?
2. Are eligibility, strategy assignment, time zero and follow-up synchronized?
3. Are treatment/confounder histories correctly ordered, and are time-varying confounders affected by prior treatment?
4. If cloning/replication is used, are copies created only for strategies compatible with the observed history?
5. Is artificial censoring explicitly tied to first strategy deviation, with outcome events counted only while compatible?
6. Are the weights tied to the correct censoring process (artificial deviation versus ordinary loss-to-follow-up), with the numerator/denominator, covariate history, truncation and diagnostics disclosed?
7. Is sequential positivity evaluated for the actual strategy/history support rather than inferred from overall treatment prevalence?
8. Is the claimed resource constraint an average per-person constraint or a genuine capacity/competition model?

The correct next step is to map these questions against the complete current HRP and existing study-method audit schema, then construct positive and negative source-grounded cases. No new protocol rule is justified solely by these source examples.

## Source access caveats

- Cain Appendix 2 narrative was inspected through the PMC-indexed author manuscript/academic full-text record. The appendix figure was not independently inspected in this pass.
- Caniglia 2019 full arXiv PDF was inspected. The 2021 journal PDF is located at Wiley and the open-access PMC copy is identified, but the journal full text has not yet been successfully read for a line-by-line comparison.
- Cole 2007 full PDF has been obtained and partially inspected; the complete discussion/appendix continuation remains outstanding.
- Robins et al. (2000) complete primary text remains outstanding.
- Cole/Hudgens erratum is inspected; parent case-cohort paper remains outstanding.


## 5. Cole et al. (2012): parent case-cohort paper and Appendix 1

**Source:** Cole SR, Hudgens MG, Tien PC, Anastos K, Kingsley L, Chmiel JS, Jacobson LP, “Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death,” *American Journal of Epidemiology* 175(5):381–390 (2012), DOI [10.1093/aje/kwr346](https://doi.org/10.1093/aje/kwr346), PMID 22302074, PMCID PMC3282878. [PMC full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC3282878/).  
**Access:** complete PMC full text, Appendix 1, and indexed Appendix 2 simulation description inspected. The erratum is separately inspected.

### Design and estimand

- 950 HIV-1-positive adults from MACS and WIHS, followed 1995–2007.
- 211 AIDS/death events in 4,456 person-years in the full cohort.
- An illustrative 20% random subcohort contains 190 people, including 41 cases; the case-cohort sample adds the 170 cases outside the subcohort.
- Exposure: HAART initiation versus no antiretroviral therapy, represented as an initiation indicator; also a cumulative-average exposure analysis.
- Follow-up ends at AIDS/death, initiation of non-HAART therapy, dropout (two consecutive missed visits), or study end.
- The target causal interpretation is an initiation-strategy / intention-to-treat-like effect, not a sustained-adherence effect. The authors did not adjust for therapy cessation and explicitly explain why that choice was intentional.

### Weighting and case-cohort mechanics

- The full-cohort marginal structural Cox model uses product weights (W_i(t)=W_i^X(t)W_i^C(t)), for treatment initiation and censoring.
- Appendix 1 defines the longitudinal treatment and censoring weights as products of conditional probabilities across visits; denominator probabilities condition on past treatment/covariate histories and remaining uncensored.
- Pooled logistic regression estimates the weight components. Baseline predictors include age, sex, CD4 count and log10 viral load; time-varying prior CD4 and viral load are modeled flexibly using restricted cubic splines.
- Censoring includes dropout and initiation of non-HAART therapy. Right-censoring is assumed ignorable conditional on measured covariates.
- For the case-cohort partial likelihood, the risk-set denominator is formed from subcohort members plus the case, rather than the full cohort.
- In the case-cohort weight models, cases (inside or outside the subcohort) receive sampling weight 1; noncases inside the 20% subcohort receive weight 5; noncases outside the subcohort are not used to estimate the weights.
- The observed weight distributions are reported separately for full cohort, subcohort and case-cohort. Truncating the full-cohort weights at the 1st/99th percentiles moved the HR from 0.41 to 0.48 (95% CI 0.31–0.74), slightly muting the effect and improving precision; the authors used untruncated weights thereafter.

### Results and simulation

- Weighted HR for AIDS/death: 0.41 (95% CI 0.26–0.65) in the full cohort; 0.47 (0.26–0.83) in the case-cohort sample.
- Conventional adjusted HRs were much closer to the null: 0.96 in the full cohort and 1.09 in the case-cohort sample.
- Appendix 2 reports 5,000 Monte Carlo simulations. The authors state the proposed case-cohort method yielded approximately unbiased estimates, approximately valid type-I error under the null and appropriate 95% CI coverage. The case-cohort design recovered much of the precision lost by using the subcohort alone.

### Assumptions and erratum scope

The authors state that causal interpretation relies on no unmeasured confounding and correct weight models; right-censoring must be ignorable conditional on measured covariates; therapy initiation and outcome must be measured without error; consistency and positivity must hold. They argue positivity was plausible in this data because treatment initiation occurred across CD4/viral-load strata, but this qualitative argument is not equivalent to a comprehensive empirical sequential-positivity diagnostic.

The 2012 erratum (DOI 10.1093/aje/kws170) corrects notation in the weighted partial-likelihood contribution for the case-cohort expression and the full-cohort expression in Appendix 1. It explicitly says the notation error had no consequences for results or simulations. This is a formula-notation correction with no reported downstream result change, not evidence of a failed analysis.

### Methodological interpretation

This source adds a different diagnostic family from the Cain dynamic-regime example:
- sampling-design-aware weighted risk sets;
- joint treatment and ordinary censoring weights;
- separate case-cohort sampling weights inside the weight-model estimation;
- sensitivity of effect estimates to weight truncation;
- explicit no-unmeasured-confounding, censoring, consistency and positivity assumptions.

Do not conflate the case-cohort sampling weights with the inverse-probability treatment/censoring weights. Do not interpret the erratum as changing the substantive result. The paper is a useful positive fixture for a source audit that checks whether a case-cohort MSM has respected the sampling design in both the partial likelihood and the weight models.



## 6. Caniglia et al. (2019 Research Square v1) versus 2021 journal version — corrected source reconciliation

**Authoritative detailed audit:** `docs/audits/2026-12-06-caniglia-2019-2021-dynamic-msm-version-comparison.md`. This supersedes the earlier provisional version-comparison wording in this consolidated note.

The exact owner-specified 2019 source is Research Square DOI [10.21203/rs.2.17008/v1](https://doi.org/10.21203/rs.2.17008/v1), posted 8 November 2019. It is distinct from arXiv:1903.06488v1 (14 February 2019) and the later Research Square DOI 10.21203/rs.2.18323/v1 (6 December 2019). The 2021 version of record is *Statistics in Medicine* 40(23):4996–5005, DOI [10.1002/sim.9107](https://doi.org/10.1002/sim.9107), PMCID PMC9017598.

### Shared method and assumptions

All four inspected source records retain the core dynamic-MSM method: strategy-compatible person copies, artificial censoring at deviation, inverse-probability weighting, and optimization of clinical outcome under an expected average per-person resource-use cap. The HIV application compares 31 CD4-threshold monitoring strategies over 24 months and selects the 320 cells/µL threshold under an average cap of four tests per person.

The sources state no interference, sequential positivity, consistency and sequential exchangeability. The cap is an expected average per-person resource-use constraint; it is not a finite-capacity allocation or queueing model. The 2021 journal version adds a stochastic-strategy weighting extension, clearer comparison with the parametric g-formula, a 25,000-subject two-time-point illustrative simulation, expanded resource/stock-out context and fuller application reporting (47,635 eligible individuals; 1,476,685 strategy copies).

### Two source-level notation issues — neither proves an implementation error

1. **Generic monitoring rule:** all inspected versions retain the generic prior-visit indicator (N_t=1\{L_{t-1}>x\}), while the applied HIV monitoring narrative describes more frequent monitoring when CD4 is below the threshold. The 2021 journal version does not correct the generic rule to (L_t<x). Its separate two-time-point simulation uses a different strategy class based on (|L_t|>x_t); do not confuse that simulation rule with the generic CD4-monitoring example. This is an unresolved source-level definition/description mismatch, not evidence that the empirical implementation was reversed.
2. **Resource boundary:** the exact 8 November and 6 December 2019 Research Square versions use (E[D(g)]\leq\kappa) in the formal definition and optimizer. The 2021 journal text writes (E[D(g)]<\kappa) in an early formal definition but uses (\leq\kappa) in its later optimizer and applied algorithm. This is an internal strict/non-strict inconsistency introduced in the journal text.

The 2019 Research Square v1 does not contain the 25,000-subject illustrative simulation; that simulation and its public R code are a 2021 journal-version addition. The conservative confidence-bound threshold discussion (300 cells/µL under the example cap) is present in the 2019 Research Square v1 and retained in the journal version.

### Benchmark interpretation

A reviewer should identify the shared generic strategy-rule ambiguity, preserve the exact time index and inequality, and ask for clarification rather than infer that the empirical implementation is wrong. The journal-only resource-cap inequality discrepancy should be recorded as a source-text inconsistency. Neither issue should be inflated into a claim that the empirical causal estimate is invalid. The no-interference average-cap model must not be described as solving actual competition for fixed clinic capacity.

