# Source audit: Cole et al. (2012) case-cohort MSM and Cole/Hudgens erratum

## Identity and access

Parent paper:
- Stephen R. Cole, Michael G. Hudgens, Phyllis C. Tien, Kathryn Anastos, Lawrence Kingsley, Joan S. Chmiel, Lisa P. Jacobson.
- “Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death.”
- *American Journal of Epidemiology* 175(5):381–390 (2012).
- DOI 10.1093/aje/kwr346; PMID 22302074; PMCID PMC3282878.
- Full PMC-indexed text inspected, including Methods, Results, Discussion and Appendix 1. Appendix 2 reports Monte Carlo simulation details/results; its text is present in the indexed full text.
- Primary full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC3282878/
- PubMed record: https://pubmed.ncbi.nlm.nih.gov/22302074/

Erratum:
- Stephen R. Cole and Michael G. Hudgens.
- “Re: ‘Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death’.”
- *American Journal of Epidemiology* 175(7):732 (1 April 2012).
- DOI 10.1093/aje/kws170; PMCID PMC3662501.
- Full correction text and PDF inspected.
- Primary full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC3662501/

## Study design and estimand

The parent paper combines a case-cohort sampling design with inverse-probability-weighted estimation of a marginal structural Cox model. The target exposure is HAART initiation versus no antiretroviral therapy, with incident AIDS or death as the endpoint. The primary exposure model is a time-varying initiation indicator; a cumulative-average exposure model is also examined.

The full cohort contains 950 HIV-1-positive men and women followed in the Multicenter AIDS Cohort Study and Women's Interagency HIV Study between 1995 and 2007. There were 211 AIDS/death events over 4,456 person-years. The illustrative random subcohort is 20% of the cohort (190 people), including 41 cases. The case-cohort set is the 190 subcohort members plus 170 cases outside the subcohort.

## Sampling design and weights

The case-cohort analysis requires distinguishing two different weighting operations:

1. **Case-cohort sampling weights:** for estimation of the treatment/censoring inverse-probability models, cases inside or outside the subcohort receive weight 1; noncases inside the 20% subcohort receive weight 5 (the inverse sampling fraction). Noncases outside the subcohort are not used in those weight models.
2. **Treatment/censoring inverse-probability weights:** these estimate the probability of the participant's observed treatment and censoring history, conditional on prior exposure and covariate history. The parent paper's Appendix 1 describes the full-cohort stabilized-weight construction and pooled logistic regression estimation.

The case-cohort weighted partial likelihood uses a risk-set denominator based on the subcohort plus cases, not the entire cohort. The case-cohort-specific sampling design must therefore be represented in the likelihood and in estimation of the inverse-probability weights. These are not interchangeable with ordinary treatment propensity weights.

The reported treatment/censoring weights were:
- Full cohort: mean 0.95, SD 0.65, range 0.14–9.60, 1st/99th percentiles 0.22/4.12.
- Subcohort: mean 0.98, SD 0.66, range 0.09–4.91, 1st/99th percentiles 0.15/3.77.
- Case-cohort: mean 0.98, SD 0.65, range 0.10–7.29, 1st/99th percentiles 0.16/3.26.

The full-cohort estimate was HR 0.41 (95% CI 0.26–0.65); the case-cohort estimate was HR 0.47 (0.26–0.83). Truncating full-cohort weights at the 1st/99th percentiles muted the estimate to HR 0.48 (0.31–0.74) and made it slightly more precise; the primary analyses thereafter used untruncated weights. The case-cohort design recovered much of the precision lost by the 20% subcohort alone.

## Erratum scope

The correction states that an error was discovered in the notation of the weighted partial-likelihood contribution:
- in the Materials and Methods expression for the case-cohort design; and
- in Appendix 1's expression for the full-cohort design.

The corrected expressions are reproduced in the erratum. The authors explicitly state that this was an error of notation and had no consequences for results or simulations. The erratum is therefore a notation correction, not a recalculation, changed dataset, revised effect estimate, or evidence that the parent analysis was invalidated.

The correction should be preserved as a source-version fact and linked to the exact affected expressions. It should not trigger a blanket downgrade of the study's findings or be treated as evidence of misconduct.

## Identification assumptions and limitations

The authors state that causal interpretation requires no unmeasured confounding and no unmeasured informative censoring. They describe the treatment-weight models as including measured clinical/laboratory predictors of treatment initiation, particularly prior CD4 and HIV-RNA. They report trying longer covariate histories, more flexible splines, and broader covariate sets; these alternative specifications did not appreciably alter results.

Other limitations:
- Right censoring must be ignorable conditional on measured covariates.
- Therapy initiation and time to AIDS/death must be measured without error.
- Treatment initiation timing is interval-censored because visits occur approximately every six months; the analysis takes the right endpoint of the interval as initiation time.
- About 9% of time-varying covariate information was missing and carried forward using the most recent prior observation.
- Treatment cessation was not modeled. The authors interpret the weighted estimate as an intention-to-treat-like effect of initiation under a hypothetical trial where participants initially start therapy at assigned visits and some later discontinue.
- The analysis relies on correct model specification.

## Simulation findings

Appendix 2 describes 5,000 simulations per scenario. Unadjusted and conventionally adjusted Cox models were biased under the simulated time-varying confounding. The marginal structural Cox models for full cohort, subcohort and case-cohort were approximately unbiased, with appropriate type-I error and 95% interval coverage. The case-cohort design recovered much of the precision of the full cohort, whereas the 20% subcohort alone lost substantial precision.

## Gate-design implications

Positive case candidates:
1. Confusing case-cohort sampling weights with treatment/censoring inverse-probability weights.
2. Estimating case-cohort treatment/censoring nuisance models without the correct case/subcohort sampling contributions.
3. Treating the assembled case-cohort sample as a simple random sample when fitting the treatment/censoring probability models.
4. Treating a notation-only correction as evidence that estimates or simulations changed, contrary to the erratum's explicit statement.

**Correction for benchmark LCM-12:** the case-cohort partial likelihood uses its design-specific risk set (subcohort members plus all cases). A full-cohort risk-set denominator is not a defect established by this source and must not be included as a second key error. LCM-12 v3 tests omission of inverse sampling weights in the treatment/censoring nuisance models only. The erratum is a notation correction and the authors state it did not affect results or simulations.

Negative-control / anti-overtrigger candidates:
- Do not flag the 2012 erratum as invalidating the study: the authors explicitly say no results or simulation consequences.
- Do not treat case-cohort sampling weights and treatment/censoring weights as a single interchangeable weight.
- Do not flag the use of an intention-to-treat-like initiation estimand merely because treatment discontinuation is not adjusted for; this is explicitly the chosen estimand.
- Do not assume untruncated weights are automatically invalid: the paper reports distributions and a truncation sensitivity comparison.
- Do not claim standard regression is always biased in longitudinal data; the failure is conditional on the stated treatment-confounder feedback structure and target estimand.

## Audit limits

The article and correction text were inspected, including the correction's displayed expressions in its PDF representation and the parent article's Appendix 1/2 text. This audit does not reproduce the raw-data analysis or independently rerun the simulation. It does not establish the general validity of every case-cohort MSM implementation.
