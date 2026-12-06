# Source audit: Cain et al. (2011), including Appendix 2

## Identity and access

- Full title: “When to Initiate Combined Antiretroviral Therapy to Reduce Mortality and AIDS-Defining Illness in HIV-Infected Persons in Developed Countries: An Observational Study”
- Authors: Lauren E. Cain, Roger Logan, James M. Robins, Jonathan A. C. Sterne, Caroline A. Sabin, and HIV-CAUSAL Collaboration colleagues
- Journal: *Annals of Internal Medicine* 154(8):509–515 (19 April 2011)
- DOI: 10.7326/0003-4819-154-8-201104190-00001
- PMID: 21502648; PMCID: PMC3610527
- Primary article and Appendix 2 text inspected through the PMC-indexed full text. Appendix 2 is included in the retrieved text, not inferred from the abstract.
- Primary source: https://pmc.ncbi.nlm.nih.gov/articles/PMC3610527/
- Appendix Figure page: https://pmc.ncbi.nlm.nih.gov/articles/PMC3610527/figure/F1/ (source image locator: `nihms411085f1.jpg`). The figure page's accessible HTML exposes the caption but not the image pixels; the image itself has not been visually inspected.
- Bibliographic record: https://pubmed.ncbi.nlm.nih.gov/21502648/

## Question and target strategies

The study compares dynamic cART initiation strategies defined by CD4 thresholds from 0.200 to 0.500 × 10^9 cells/L, in 0.010 increments. Under each threshold strategy, a person should not initiate cART while their CD4 count is at or above the threshold, and should initiate within six months after the recorded CD4 count first falls below it.

Two outcomes were analyzed:
- all-cause mortality;
- AIDS-defining illness or death.

The primary contrast is between threshold strategies, not a generic “ever treated” versus “never treated” exposure.

## Population, eligibility and time origin

The prospective HIV-CAUSAL Collaboration data came from 12 cohorts in Europe and the US Veterans Health Administration system. Eligibility criteria included age at least 18, ART-naive status, no prior AIDS-defining illness, no pregnancy where known, no prior CD4 count below 0.500 × 10^9 cells/L, and CD4/HIV-RNA measurements within six months.

The original eligible baseline was the first time all criteria were met. There were 20,971 eligible persons with baseline CD4 at or above 0.500 × 10^9 cells/L. Of these, 8,392 subsequently had a CD4 count in the 0.200–0.499 range and entered the outcome analysis.

For the threshold comparison, follow-up began when CD4 first decreased below 0.500 × 10^9 cells/L. This distinction matters: the 20,971-person eligible cohort supplies the weight-model history, while the 8,392-person subset supplies the expanded outcome-analysis population. The two denominators must not be interchanged.

## Design: replication and artificial censoring

This is an observational emulation of a hypothetical nonblinded trial. Each person's observed history may be consistent with several CD4-threshold strategies. Rather than assign one threshold at random, the investigators made an exact copy of the person's data for every threshold with which the history was consistent.

A copy was artificially censored when the observed history stopped following its assigned threshold strategy. Examples in Appendix 2:
- A copy assigned to the 0.350 threshold is censored if treatment begins while CD4 remains above 0.350, even if the same person's copy assigned to 0.500 remains adherent.
- A copy assigned to 0.500 is censored if treatment has not begun within six months after CD4 first falls below 0.500.
- A person whose observed history remains compatible with both strategies contributes a copy to each; an outcome occurring before divergence can count under both.
- Persons who initiate cART before ever crossing below 0.500 are excluded from the outcome analysis, but their pre-threshold history contributes to estimation of weights.

The actual analysis generalizes the two-threshold illustration to thresholds 0.200–0.500 in 0.010 increments.

For the death-only outcome, copies were also censored if cART was not initiated within six months after diagnosis of an AIDS-defining illness. This rule does not apply identically to the combined AIDS-or-death endpoint and must be represented as endpoint-specific.

## Weight construction and truncation

The investigators used inverse-probability weights to correct potential selection bias induced by artificial censoring. The weight is described as the inverse probability of a person's observed treatment history / remaining uncensored under the assigned strategy.

- Weight models were fit using the original 20,971-person eligible population, not only the 8,392-person outcome subset.
- Pooled logistic models for cART initiation included baseline covariates, time-varying CD4 (restricted cubic spline with five knots), HIV-RNA category, AIDS-defining illness for the death-only outcome, and time since last laboratory measurement.
- Separate weight models were fit for person-time before and after the first CD4 count below 0.500.
- Before crossing 0.500, time-fixed covariates were measured at original baseline; after crossing, time-fixed covariates were measured at the first CD4 count below 0.500.
- After crossing 0.500, the weight model was fit in the unexpanded data set. For uncensored observations, the probability of having one's own treatment history is equivalent to the probability of remaining uncensored.
- Weights were truncated at a maximum value of 10 for statistical efficiency. The authors state truncation had little effect on estimates; detailed weight-distribution summaries are not supplied in the retrieved Appendix 2 text.

This is a specific clone/replicate–artificial-censoring–IPCW construction. It should not be reduced to a generic treatment-propensity score model or confused with ordinary loss-to-follow-up censoring.

## Outcome model and uncertainty

The outcome model was pooled logistic regression with CD4 threshold as a continuous predictor using a restricted cubic spline, plus flexible time and baseline covariates. Robust standard errors were used for hazard-ratio estimates. Weighted models with threshold-by-follow-up-time interactions were used for absolute risk/survival curves; a nonparametric bootstrap with 500 samples provided confidence intervals for survival estimates.

## Findings

Compared with initiating at 0.500, the mortality hazard ratio was 1.01 (95% CI 0.84–1.22) for threshold 0.350 and 1.20 (0.97–1.48) for threshold 0.200. For AIDS-defining illness or death, corresponding hazard ratios were 1.38 (1.23–1.56) and 1.90 (1.67–2.15). The authors concluded earlier initiation at 0.500 improved AIDS-free survival, while mortality did not differ substantially between thresholds 0.300 and 0.500.

## Stated limitations and interpretation boundaries

- Treatment timing was not randomized; residual confounding may remain.
- The authors could not adjust for health-seeking behavior or other unmeasured factors associated with early initiation and prognosis.
- Serious nonfatal outcomes other than AIDS-defining illnesses were not consistently collected.
- The participating cohorts were from developed countries; generalization to developing-country/resource-limited settings was not supported.
- Average follow-up was under two years; long-term toxicity and non-AIDS mortality remained uncertain.
- cART discontinuation was not adjusted for. The authors explain that the target regimes are defined by initiation only; adjusting for discontinuation would not be appropriate for this initiation-strategy estimand, particularly where discontinuation may be toxicity-related. This is an explicit estimand choice, not automatically a design flaw.

## Gate-design implications

Positive case candidates supported by this source:
1. Failing to clone/replicate a person across every compatible strategy, or assigning a single strategy arbitrarily and losing efficiency.
2. Failing to artificially censor a clone when observed treatment history diverges from its assigned dynamic strategy.
3. Failing to weight for selection induced by artificial censoring.
4. Estimating those weights from an incorrectly restricted denominator rather than the original eligible population, where that changes the relevant treatment-history probabilities.
5. Omitting time-varying treatment determinants (e.g., CD4 and HIV-RNA) from the relevant weight models.
6. Treating outcome-specific artificial-censoring rules as interchangeable across death and composite outcomes.
7. Misstating the target estimand by requiring adjustment for post-initiation discontinuation when the strategy is explicitly initiation-only.

Negative-control / anti-overtrigger candidates:
- A correct clone–censor–weight implementation should not be flagged merely because it duplicates records or artificially censors copies; those are core design steps.
- Truncation at a stated maximum of 10 is not automatically a flaw; the source reports little effect in this analysis. A reviewer should request the weight distribution and sensitivity evidence where absent, not presume truncation invalidates the result.
- Do not label this study a randomized trial: it emulates a hypothetical randomized strategy comparison using observational data.
- Do not claim that the authors established no residual confounding; they explicitly acknowledge it.
- Do not conflate the original eligible denominator (20,971), outcome-analysis subset (8,392), and expanded person-threshold copies.
- Do not call the exclusion of persons who initiated before crossing below 0.500 an unexplained post-baseline exclusion without first recognizing the target-trial eligibility and weight-model role described in the paper.

## Audit limits

This audit covers the main article and Appendix 2 as retrieved. It does not independently reproduce the underlying dataset, rerun the weighting analysis, verify raw code, or validate the causal assumptions. No claim is made that this single study establishes the general performance of the method.


## Recheck of Appendix 2 and figure access — 2026-12-06

The live PMC full-text page was reopened and Appendix 2 re-read. The six person histories in the narrative explicitly cover:
- person 1: two compatible copies initially; the 0.350-threshold copy is artificially censored when initiation occurs above 0.350 in month four;
- person 2: cART initiation after the six-month grace period for the 0.500 strategy and after the ten-month point for the 0.350 strategy, so both copies are censored;
- person 3: a 0.300 measurement in month eight preserves the 0.350 copy after the 0.500 copy is censored;
- person 4: both copies remain compatible after initiation in month two;
- person 5: outcome in month one counts under both strategies because both copies were still compatible;
- person 6: early initiation before the first CD4 decline below 0.500 excludes the person from the outcome analysis but retains their history in weight estimation.

The live text also confirms that the death-only endpoint adds a separate censoring condition for failure to initiate within six months after AIDS diagnosis; that condition is not stated as applying identically to the composite AIDS-or-death endpoint. Weight models use the original 20,971 eligible persons; outcome analysis uses the 8,392-person subset. The article's Appendix 2 narrative is therefore directly inspectable and source-verified.

The Appendix Figure page was opened. It exposes the caption and the locator `nihms411085f1.jpg`, but the accessible HTML view does not expose image pixels, and attempts to open the direct image endpoint did not resolve. The six histories are fully described in the adjacent Appendix 2 text, but the image's visual layout and any graphical labels remain unverified. Do not mark the image as visually inspected.
