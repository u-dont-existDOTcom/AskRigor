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
