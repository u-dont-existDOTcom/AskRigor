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



## 6. Caniglia et al. (2019 Research Square v1) versus 2021 journal version

**2019 source:** Caniglia EC et al., “Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models,” Research Square DOI [10.21203/rs.2.18323/v1](https://doi.org/10.21203/rs.2.18323/v1), posted 6 December 2019. [Full Research Square PDF](https://assets-eu.researchsquare.com/files/rs-8947/v1_covered.pdf?c=1631828748). The Research Square PDF identifies the 2021 *Statistics in Medicine* paper as its version of record.  
**2021 source:** Caniglia EC et al., *Statistics in Medicine* 40(23):4996–5005, DOI [10.1002/sim.9107](https://doi.org/10.1002/sim.9107), PMID 34184763, PMCID PMC9017598. [PMC full-text extraction](https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/).  
**Access:** complete Research Square v1 PDF and full 2021 PMC-indexed article text inspected. This is a substantive version comparison, not just an abstract comparison.

### What remained materially the same

- Same four authors and core method: dynamic marginal structural models for clinical outcome and resource use, strategy replication, artificial censoring when observed histories cease to follow assigned strategies, and inverse-probability weighting.
- Same three explicitly stated identifying assumptions: sequential positivity, consistency and sequential exchangeability.
- Same no-interference assumption, with an explicit statement that the method does not model competition between individuals for access to care, even though the motivation discusses competition and scarcity.
- Same parameterized 31-strategy CD4 monitoring family, eligibility concept, 24-month virologic-failure outcome, hypothetical cap of four monitoring tests per person over 24 months, 500 bootstrap samples, and selected threshold of 320 cells/µL.
- The 2019 Research Square v1 already includes the conservative confidence-bound alternative: choose 300 cells/µL if requiring the upper confidence bound for expected measurements to remain within the cap. This is **not** a feature newly introduced in the 2021 journal version.

### Corrections visible in the 2021 version

1. **Direction of the generic strategy indicator:** the 2019 Research Square v1 defines the example strategy using (1{L_{t-1}>x}), while the 2021 journal version uses (1{L_t<x}). The application throughout both versions says more frequent monitoring occurs when CD4 is *below* the threshold. Given that (L) is CD4 count, the journal version's less-than direction matches the clinical rule; the preprint's greater-than direction appears to be a sign error in the generic strategy definition. Do not silently call this a changed empirical result: the application and reported threshold results are the same.
2. **Resource-boundary inequality:** the 2019 Research Square v1 defines the admissible strategy set with (E[D(g)]<kappa), while the 2021 journal version uses (E[D(g)]leqkappa). The application in the preprint already describes strategies with average resource use at or below the cap. The journal notation therefore aligns the formal definition with the applied selection rule and includes equality at the cap.
3. **More explicit empirical sample counts in the journal text:** the 2021 full-text version reports 47,635 eligible individuals and 1,476,685 expanded strategy copies. These counts were not located in the extracted Research Square v1 text. This is a reporting detail unless the underlying cohort/replication code demonstrates a changed sample; no such change is established here.
4. **Conservative selection:** already present in the 2019 Research Square v1 and retained in 2021. At (kappa=4), the point-estimate optimum is 320 (estimated 3.96 measurements; 95% CI 3.84–4.08); applying the conservative upper-confidence-bound rule selects 300 (3.88; 95% CI 3.75–4.00).
5. **Application and table:** the 2021 table reproduces the same point estimates and confidence intervals as the 2019 Research Square v1, including 8.27% virologic-failure risk and 3.96 expected measurements at threshold 320. No changed numerical result was identified in the main text/table comparison.

### Important unresolved methodological reporting issue

Both the Research Square v1 and the 2021 journal main text say inverse-probability weights are used to correct selection induced by artificial censoring, but neither gives a sufficiently detailed application-specific censoring-weight model specification in the main text to reproduce it: the model form, numerator/denominator covariate history, weight distribution, truncation rule and empirical sequential-positivity diagnostics are not fully reported there. The generic dyn-MSM weight expression is provided, but that is not a complete report of the HIV application’s fitted censoring models. A supplement/code audit may resolve some of this. This is a documentation/replicability question, not proof that the weights were calculated incorrectly.

### Interpretation

The main version-to-version changes are two mathematical corrections: the sign of the generic CD4 threshold strategy and inclusion of equality at the resource cap. The empirical application, reported threshold, table values, assumptions, and central method remain stable. The resource constraint remains an average per-person utilization constraint under no competition, not a model of a fixed number of appointments being allocated among patients. The paper's abstract language about competition should not be used to claim it solves actual queueing/capacity allocation.

