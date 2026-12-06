# Primary-source audit: Robins et al. (2000) and Cole et al. (2012) case-cohort MSM

## 1. Robins, Hernán & Brumback (2000)

**Source:** “Marginal Structural Models and Causal Inference in Epidemiology,” *Epidemiology* 11(5):550–560, DOI 10.1097/00001648-200009000-00011, PMID 10955408. Full 11-page article PDF inspected.

### What the paper establishes

The target problem is a time-varying exposure with covariates that both predict subsequent exposure and the outcome, while prior exposure itself changes those covariates. In this structure, conventional adjustment may be biased whether or not the time-varying confounder history is included in the outcome regression. The paper explicitly identifies the two structural conditions and illustrates them with CD4 count, AZT treatment and mortality.

MSMs describe marginal counterfactual outcome distributions under specified exposure histories. IPTW constructs a pseudo-population in which treatment is unconfounded by measured covariates, under the identifying assumption that there are no unmeasured confounders given the measured history. The stabilized longitudinal treatment weight is the product over time of:
- numerator: probability of the observed treatment at each time conditional on prior treatment history;
- denominator: probability of the observed treatment conditional on prior treatment history and the measured covariate history.

The paper recommends stabilized weights because unstabilized longitudinal weights can have enormous variation and highly variable, non-normal sampling distributions.

Loss to follow-up is treated as another time-varying treatment. The combined IPTC weight multiplies the treatment weight by a censoring weight whose numerator conditions on prior censoring and treatment history and whose denominator additionally conditions on measured covariate history. The weighted outcome model is fitted among uncensored participants. Identification requires no unmeasured confounding for both treatment and censoring.

### Critical positivity boundary

The paper does not merely mention positivity as a generic assumption. It explicitly states that MSM/IPTW estimators are biased and should not be used when, at any time, a covariate level deterministically forces the same treatment for everyone at that level. Examples include off-work periods that make occupational exposure impossible, and prior surgical removal of the cervix that makes later cervical screening impossible. It notes structural nested model g-estimation as an alternative in such circumstances.

This distinction is important for the proposed gate: a nonzero overall treatment rate or a finite sample weight distribution does not establish sequential positivity for every relevant history. Conversely, a lack of observed treatment in a sparse stratum is not automatically proof of a structural violation; the target strategy, measured history, and support must be examined.

### Model-capability boundary

The paper states that a standard MSM cannot model treatment interaction with a time-varying covariate. For effect modification by a time-varying covariate, it directs the reader to structural nested models. A gate must not recommend an MSM merely because it handles time-dependent confounding; it must check whether the scientific target requires time-varying effect modification that the chosen MSM cannot represent.

### Audit limits

This is a methods paper with illustrative mathematical exposition, not a general diagnostic performance validation. Its identifying assumptions are not empirically testable from observed data alone. The paper explicitly says unmeasured confounding cannot be ruled out from observed treatment/covariate/outcome data.

Primary full-text source: https://epiresearch.org/wp-content/uploads/2014/07/Robins_EPI_2000_11_550.pdf

## 2. Cole et al. (2012), with Cole & Hudgens correction

**Parent source:** “Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death,” *American Journal of Epidemiology* 175(5):381–390, DOI 10.1093/aje/kwr346, PMID 22302074, PMCID PMC3282878. Full 10-page article PDF inspected.

**Correction:** Cole & Hudgens, “Re: ‘Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death’,” DOI 10.1093/aje/kws170. The correction is explicitly described as a notation error in the weighted partial-likelihood contribution for the case-cohort analysis and the full-cohort form in Appendix 1; the notice says it had no consequences for the results or simulations.

### Study and estimand

The study used 950 HIV-positive adults from MACS and WIHS, followed between 1995 and 2007. The endpoint was first AIDS diagnosis or death. The exposure was HAART initiation versus no antiretroviral therapy. In the full cohort, 211 events occurred over 4,456 person-years. An illustrative 20% random subcohort contained 190 participants, including 41 cases.

The marginal structural Cox model's primary exposure is an initiation indicator. The article separately considers cumulative average exposure. Participants were censored for initiation of non-HAART therapy, dropout (two consecutive missed visits), or administrative end. Missing time-varying covariate information after baseline (9%) was carried forward from the most recent prior observed value.

### Treatment/censoring weights and case-cohort sampling

The article's Appendix 1 defines separate inverse-probability-of-treatment and inverse-probability-of-censoring components. Treatment initiation probabilities are modeled over repeated visits conditional on prior treatment/censoring and measured time-varying covariate history; censoring probabilities are modeled conditional on prior censoring, treatment and covariate history. The full-text Appendix 1 provides the explicit products. Pooled logistic regression estimates the weight components.

For the case-cohort design, the weight models themselves account for the sampling scheme:
- cases, whether inside or outside the subcohort, receive sampling weight 1;
- noncases in the 20% subcohort receive sampling weight 5;
- noncases outside the subcohort are not used to estimate the inverse-probability weights.

The weighted partial-likelihood risk set is also adjusted for case-cohort sampling. This is distinct from the treatment/censoring weights; the design-sampling correction and causal IPTC correction must not be conflated.

Observed IPTC weight distributions were:
- full cohort: mean 0.95, SD 0.65, range 0.14–9.60, 1st/99th percentiles 0.22/4.12;
- subcohort: mean 0.98, SD 0.66, range 0.09–4.91, 1st/99th percentiles 0.15/3.77.

The IPTW marginal structural Cox hazard ratio was 0.41 (95% CI 0.26–0.65) in the full cohort and 0.47 (0.26–0.83) in the case-cohort sample. Standard unweighted analyses were much closer to the null.

### Limitations and estimand-specific interpretation

The authors state that causal interpretation requires no unmeasured confounding, ignorable right-censoring conditional on measured covariates, correct model specification, and accurate treatment initiation/outcome measurement. They explored alternative weight-model functional forms and covariate sets without appreciable changes, but did not perform a sensitivity analysis for unmeasured confounding.

Therapy cessation was not adjusted for. The authors explicitly interpret the target as an intention-to-treat-like effect of initiation: participants start therapy at their assigned visit, initially comply, and some later discontinue. This is not automatically a flaw; it is part of the intervention/estimand definition. The six-month visit interval can misclassify initiation timing and reintroduce residual confounding in either direction.

### Appendix 2 and correction scope

The parent article's Appendix 2 contains Monte Carlo simulation results evaluating finite-sample properties of the case-cohort method. The erratum concerns notation in the weighted partial-likelihood expression, not the simulation design or reported effect estimates. The correction explicitly states that the notation error had no consequences for results or simulations. No evidence from this correction supports labeling the paper's numerical findings invalid.

### Gate-design implications

Positive cases:
1. Failing to distinguish the treatment/censoring IPTC weights from the case-cohort sampling weights.
2. Estimating case-cohort weight models using noncases outside the sampled subcohort as if their detailed covariates were observed.
3. Failing to use the correct risk-set construction for a case-cohort weighted partial likelihood.
4. Treating the erratum as evidence that the reported estimates or simulations changed, despite the authors' explicit statement that they did not.
5. Misrepresenting an initiation-only estimand as a per-protocol effect of sustained treatment.

Negative controls:
- Do not flag initiation-only estimands merely because treatment cessation is not adjusted for when the authors explicitly define the estimand that way.
- Do not flag a 20% subcohort design simply because it excludes noncases outside the subcohort; that is the design, with appropriate weights.
- Do not claim that the correction invalidated results or simulations.
- Do not conflate sampling weights with IPTC weights.

Primary full-text sources:
- Parent PDF: https://citeseerx.ist.psu.edu/document?doi=132d043c9b2213436f4a237a2660469f274a8f99&repid=rep1&type=pdf
- Parent PMC: https://pmc.ncbi.nlm.nih.gov/articles/PMC3282878/
- Erratum DOI: https://doi.org/10.1093/aje/kws170

## 3. Cross-source implications

Across Robins 2000, Cole 2007, Cain 2011 and Cole 2012, a common method family emerges, but the specific data structures and estimands differ:
- standard longitudinal treatment histories with time-varying confounders affected by prior exposure;
- repeated outcomes with left-censoring and dropout;
- dynamic threshold strategies implemented through cloning/replication and artificial censoring;
- case-cohort sampling layered on top of causal IPTC weighting.

A conditional gate should therefore trigger on the *causal structure and estimator requirements*, not merely the presence of repeated measurements, a Cox model, a weight, or the phrase “marginal structural model.” It must separately recognize sequential positivity, treatment-confounder feedback, artificial-censoring selection, case-cohort sampling, and the target estimand. This is a source-derived candidate architecture, not yet a validated gate or a production recommendation.
