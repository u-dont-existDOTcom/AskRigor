# Longitudinal causal-method source audit — first verified tranche

Task: `askrigor-longitudinal-causal-method-gate-v1`  
Branch: `chat/longitudinal-causal-method-gate-20261206`  
Audit status: `PARTIAL — three foundational sources and one correction audited; Caniglia version comparison incomplete`  
Workspace: GitHub branch only. No laptop storage or local worktree used.

## 1. Robins, Hernán & Brumback (2000): foundational MSM method

**Exact source:** “Marginal Structural Models and Causal Inference in Epidemiology,” *Epidemiology* 11(5):550–560. DOI 10.1097/00001648-200009000-00011. Full paper PDF inspected: https://www.stat.ubc.ca/~john/papers/RobinsEpi2000.pdf

### Core contribution and correct trigger

The paper's problem is specifically time-varying treatment/exposure where a time-varying covariate both predicts subsequent treatment and the outcome, while prior treatment itself affects that covariate. In that treatment-confounder feedback structure, ordinary regression adjustment can fail for the total causal effect. This is not equivalent to “the data are longitudinal” or “a covariate changes over time.”

### Method and assumptions

- Counterfactual marginal structural models (MSMs) describe the marginal outcome under specified treatment histories.
- Inverse-probability-of-treatment weights (IPTW) create a weighted pseudo-population in which measured time-varying confounders no longer predict treatment, under the identifying assumptions.
- For time-varying treatment, stabilized weights are a product over time of numerator probabilities conditional on prior treatment history divided by denominator probabilities conditional on prior treatment and measured covariate history.
- The denominator treatment models may be estimated with pooled logistic regression over person-time. The numerator model omits time-varying confounders while retaining past treatment history.
- Loss to follow-up can be addressed by multiplying treatment weights by inverse-probability-of-censoring weights. The censoring process is treated as another time-varying treatment, with its own numerator and denominator models.
- The central identifying condition is no unmeasured confounding for treatment (and censoring when applicable), conditional on measured histories; the relevant treatment and censoring models must be correctly specified.
- Positivity is essential: if at a time and covariate-history level everyone must receive the same treatment, the MSM/IPTW estimator is biased or unidentified for the contrast. The paper explicitly warns against use when treatment is deterministic within covariate levels.
- Consistency and a well-defined intervention/history are required for counterfactual interpretation. The paper's core exposition uses treatment histories and counterfactual outcomes; it does not provide a general software diagnostic for consistency.

### Diagnostics, limitations and alternatives

- Extreme weights can dominate the pseudo-population, inflate variance and make normal approximations poor. Stabilization is recommended; it does not create overlap where none exists.
- The paper distinguishes stabilized weights from unstabilized weights and explains robust/sandwich variance estimation.
- It explicitly notes that ordinary MSMs cannot model treatment interaction with time-varying covariates in the same way as baseline effect modification; structural nested models/g-estimation are an alternative for certain questions.
- The source establishes the methodological framework, not a universal rule that every repeated-measures analysis requires an MSM.

### Audit implication

A reliable gate must first determine whether the target estimand is a causal effect of a time-varying treatment strategy and whether there is treatment-confounder feedback. If not, it must not force an MSM. If yes, it must inspect sequential exchangeability, positivity, consistency/intervention definition, model specification, censoring, weight distribution and variance inference. “Uses IPTW” is not a reliability certificate.

## 2. Cole et al. (2007): empirical MSM application with left-censored repeated outcome

**Exact source:** “Determining the Effect of Highly Active Antiretroviral Therapy on Changes in Human Immunodeficiency Virus Type 1 RNA Viral Load using a Marginal Structural Left-censored Mean Model,” *American Journal of Epidemiology* 166(2):219–227. DOI 10.1093/aje/kwm047. Complete article PDF inspected through CiteSeerX: https://citeseerx.ist.psu.edu/document?doi=cdcd300355f35b2a2c6f7b1cbdb2e77a6623e69b&repid=rep1&type=pdf

### Design and estimand

- Observational longitudinal cohorts: MACS and WIHS; 918 HIV-positive participants not using antiretroviral therapy at baseline; 3,629 person-years and 7,258 semiannual person-visits, 1996–2005.
- Exposure: HAART versus no antiretroviral therapy, represented by cumulative time since HAART initiation (0, >0–1, >1–3, >3–9 years).
- Outcome: repeated log10 HIV-1 RNA, left-censored at assay detection limits that changed across cohorts and calendar time.
- The intended effect is the total effect of HAART history on repeated mean viral load, not merely a conditional association controlling for post-treatment CD4 and viral-load history.

### Weight construction and assumptions

- Stabilized inverse-probability-of-treatment-and-censoring (IPTC) weights combine treatment-history weights and censoring weights.
- Treatment numerator conditions on prior treatment, baseline covariates and prior censoring history; denominator additionally conditions on measured time-varying covariate history, including prior CD4 and viral load.
- Censoring included dropout (two consecutive missed viral-load measurements), death, and initiation of non-HAART antiretroviral therapy.
- The paper assumes no unmeasured confounding and no informative censoring conditional on measured covariates, correct specification of the IPTC weight models, and positivity.
- Participants were assumed to remain on HAART after initiation; this held for 84% of post-initiation person-years. The estimand therefore resembles an initiation/assignment strategy with subsequent discontinuation, rather than a per-protocol effect of perfect continued adherence.
- Positivity was discussed substantively: the authors judged overlap plausible because some participants with high CD4/low viral load initiated HAART and some with low CD4/high viral load did not. They did not present a formal empirical positivity test.
- Observed fitted initiation probabilities ranged from <0.001 to 0.70 before initiation and 0.006 to 0.86 at initiation. Stabilized IPTC weights ranged 0.03–48; 1st and 99th percentiles were 0.19 and 4.03.
- Weight trimming sensitivity analyses at 1/99, 5/95, 10/90 and 25/75 percentiles moved the estimate toward the baseline-adjusted estimate while reducing standard error.
- Alternative weight-model functional forms and broader covariate sets did not appreciably change results.
- A left-censored parametric likelihood was used for undetected viral loads, assuming marginally normal residuals with constant variance; within-person residual independence was not assumed. Robust sandwich variance clustered by participant.

### Results and limitations

- Main estimate: approximately 1.91 log10 reduction in viral load with HAART exposure versus no antiretroviral therapy.
- Replacing undetected values with half the detection limit attenuated the association by about 10%.
- Standard unweighted adjustment for time-varying covariates attenuated the estimate by 57%, consistent with overadjustment for treatment-affected mediators and induced selection bias in this setting.
- Worst-case dropout imputation shifted the estimate from −1.91 to −0.01; best-case shifted it to −2.30. This shows substantial sensitivity to informative censoring.
- Six-month measurement intervals could misclassify exposure/covariate timing and leave residual confounding in either direction.
- Death was treated as censoring, which the authors explicitly note may not always be appropriate.
- The assumed normal distribution for viral load below detection limits is untestable and may be wrong; other outcomes may have a structural-zero mixture.
- The observed stronger association among men may reflect adherence differences rather than true sex effect modification.

### Audit implication

This paper is an unusually useful benchmark because it explicitly reports weight ranges, percentile diagnostics, trimming sensitivity, alternative model specifications, and worst/best censoring scenarios. A method gate should not merely ask whether IPTW was used; it should extract the actual diagnostics and distinguish “positivity argued plausible” from formal empirical evidence of adequate overlap.

## 3. Cain et al. (2011): target-trial emulation and Appendix 2

**Exact source:** “When to Initiate Combined Antiretroviral Therapy to Reduce Mortality and AIDS-Defining Illness in HIV-Infected Persons in Developed Countries: An Observational Study,” *Annals of Internal Medicine* 154(8):509–515. DOI 10.7326/0003-4819-154-8-201104190-00001. The exact PMC full-text result and Appendix 2 were located: https://pmc.ncbi.nlm.nih.gov/articles/PMC3610527/

### Appendix 2: verified design and analysis mechanics

- The emulated trial compares two dynamic regimens in therapy-naive, AIDS-free people whose CD4 count is at or above 500 cells/µL at eligibility:
  - do not initiate while CD4 is at/above 500, then initiate within a six-month grace period after first recorded CD4 falls below 500;
  - corresponding strategy using the 350 threshold.
- A participant's observed data are replicated for every regime with which their observed history is consistent.
- Replicates are artificially censored when the observed history deviates from the assigned threshold strategy or fails to initiate within its grace period.
- For the death-only outcome, copies are additionally censored if cART is not initiated within six months after an AIDS-defining diagnosis.
- People initiating cART before crossing below 500 were not included in the outcome comparison but did contribute to estimation of the weights.
- Treatment initiation probabilities were estimated in the original, unexpanded data, using pooled logistic regression with time-specific intercepts and measured time-varying CD4 and HIV-RNA history. The estimated time-varying weights were then applied to all corresponding person-regime replicates.
- The appendix explicitly states that treatment discontinuation was not adjusted for: the estimand is based on initiation strategies, and adjusting for discontinuation was considered neither appropriate nor clinically interesting when discontinuation may be toxicity-related. This can attenuate contrasts if discontinuation rates are similar across regimes.
- The method relies on exchangeability, positivity and consistency; residual confounding remains possible because treatment assignment is observational.

### Critical diagnostic distinction

This is a target-trial emulation with cloning/replication, artificial censoring and inverse-probability weighting. It is not interchangeable with an ordinary MSM that weights only observed treatment histories, nor is it equivalent to a conventional time-dependent Cox model. A gate must recognize strategy-specific artificial censoring and the fact that each individual can contribute to multiple regimes until their history becomes incompatible.

## 4. Caniglia et al. (2019 preprint / 2021 journal article): resource-constrained dynamic MSM

**Exact preprint:** Research Square DOI 10.21203/rs.2.17008/v1, posted 8 November 2019; full text inspected: https://scispace.com/pdf/estimating-optimal-dynamic-treatment-strategies-under-hsqksl57fm.pdf  
**Version of record:** Caniglia et al., *Statistics in Medicine* 40(23):4996–5005, DOI 10.1002/sim.9107, first published 29 June 2021; full-text PMC record located: https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/

### Method and explicit assumptions in the preprint

- The method estimates the optimal strategy only within a clinically defined parameterized subclass, not among all possible dynamic strategies.
- It fits two dynamic MSMs: one for expected counterfactual health outcome and one for expected counterfactual resource use; it optimizes outcome subject to expected resource use not exceeding a population-level cap.
- The assumptions are explicitly listed: no interference, sequential positivity, consistency and sequential exchangeability.
- The resource cap is on expected average monitoring events per person over a specified period. The paper explicitly assumes no competition between people for access to care despite the resource-constraint framing; it is not a capacity-allocation model that models individuals competing for a fixed supply.
- In the HIV application, 31 monitoring strategies are considered, with thresholds from 200–500 cells/µL in increments of 10. Each person's data are replicated for each strategy they follow; a replicate is artificially censored when the observed monitoring history becomes inconsistent with its assigned strategy.
- Inverse-probability weights correct selection induced by this artificial censoring. A dynamic MSM is fitted to the expanded data. The preprint specifies the weight product and the conditional monitoring probability model.
- The example outcome is virologic failure at 24 months; resource use is mean number of monitoring tests over 24 months. Under a hypothetical average cap of four measurements per person, the selected threshold is 320 cells/µL.
- The reported optimal threshold and expected outcome do not generally have standard confidence intervals because the threshold is selected by constrained optimization using an estimated constraint. The paper reports 500 bootstrap samples for its table of outcome/resource curves.
- The preprint notes that the resource cap κ=4 is somewhat arbitrary; at κ=3 no candidate strategy satisfies the cap, while at κ=4.7 the selected threshold is 410, with wide confidence intervals.

### Version comparison status

The 2019 preprint's full text and the 2021 journal record/full-text manuscript have both been located. The version-of-record abstract, method, strategy, and resource-constraint framing agree with the preprint at the level currently inspected. A line-by-line preprint-to-version-of-record comparison is still outstanding; do not claim the versions are identical or that no substantive changes occurred until a complete paired comparison is recorded.

## 5. Cole & Hudgens (2012) erratum

**Exact correction:** “Re: ‘Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death’,” *American Journal of Epidemiology* 175(7):732. DOI 10.1093/aje/kws170. Full erratum PDF inspected: https://citeseerx.ist.psu.edu/document?doi=086210905b24bc11417edd4f3f85902b2079b1d1&repid=rep1&type=pdf

The authors correct a notation error in the weighted partial likelihood contribution for the case-cohort design and the full-cohort Appendix 1 expression. The notice explicitly says the error had no consequences for the results or simulations. It is a notation correction, not evidence that the estimator's numerical results were invalidated. Parent paper: Cole et al. (2012), DOI 10.1093/aje/kwr346.

## Cross-source synthesis: method families must not be collapsed

1. **Treatment-confounder feedback:** measured time-varying covariates affected by past treatment confound later treatment/outcome relations; conventional adjustment may block mediated pathways or induce selection bias. G-methods are relevant only when this causal structure and estimand apply.
2. **Sequential regime emulation:** clone/replicate people across strategies they remain compatible with; artificially censor each clone at strategy deviation; weight for selection induced by artificial censoring. This is not identical to standard IPTW for natural treatment histories.
3. **Positivity:** exact zero/one conditional treatment probabilities undermine identification; near-violations create extreme weights and poor precision. A model's assertion that positivity is “plausible” is weaker than empirical weight distributions, overlap inspection, truncation sensitivity, or subgroup-specific diagnostics.
4. **Censoring:** loss to follow-up and strategy-deviation artificial censoring have distinct causal roles and need correctly specified censoring models. Death may be an outcome or censoring event depending on the estimand; the decision must be explicit.
5. **Consistency / versions of treatment:** vague dynamic strategies can encode multiple treatment versions. Cain's appendix and Caniglia's strategy classes make the rule details part of the estimand.
6. **Resource constraint vs competition:** a cap on expected per-person resource use does not model real competition for finite capacity if no-interference/no-competition is assumed.
7. **Negative controls:** repeated measures, longitudinal follow-up, or a time-varying covariate alone do not justify an MSM or clone-censor-weight analysis. Static exposures, descriptive longitudinal trajectories, randomized allocation, and longitudinal regression with no treatment-confounder feedback need separate handling.

## Benchmark candidates grounded in these sources

Positive:
- treatment-confounder feedback with measured mediator-confounders, where standard adjustment targets the wrong total effect;
- sequential deterministic treatment regimes requiring clone/censor/weight emulation;
- near-positivity violation with extreme IPTW and sensitivity to truncation;
- informative censoring and a death-as-censoring estimand decision;
- ambiguous versions of a dynamic strategy that make consistency unclear.

Negative:
- longitudinal descriptive repeated outcome with no causal treatment strategy;
- ordinary time-varying covariate prediction where no prior treatment affects the confounder;
- static baseline exposure with no time-varying treatment-confounder feedback;
- randomized trial with no need to reconstruct observational treatment probabilities (while still auditing adherence/missingness and the actual estimand);
- resource constraint phrased as average use per person, where no-interference/no-competition is explicitly assumed and no real capacity-allocation claim is made.

These are candidate development fixtures only. They are not yet frozen, scored, or treated as a validated benchmark.


## 6. Corrected source identity and version-comparison audit (2026-12-06)

### Two distinct Robins/Hernán/Brumback 2000 papers

The earlier audit's first section is the foundational companion paper **“Marginal Structural Models and Causal Inference in Epidemiology,”** *Epidemiology* 11(5):550–560, DOI 10.1097/00001648-200009000-00011. It is distinct from the applied survival paper below; do not merge their identities.

**Applied survival paper:** Hernán MA, Brumback B, Robins JM, “Marginal Structural Models to Estimate the Causal Effect of Zidovudine on the Survival of HIV-Positive Men,” *Epidemiology* 11(5):561–570, DOI 10.1097/00001648-200009000-00012, PMID 10955409. Complete 10-page PDF inspected: https://epiresearch.org/wp-content/uploads/2014/07/Hernan_EPI_2000_11_561.pdf

- Population: 2,178 HIV-positive men in MACS, eligible during zidovudine availability; median follow-up 69 months; 1,296 initiated zidovudine and 750 died.
- Exposure: time-varying zidovudine initiation, with an assumption that treatment continued after initiation.
- Outcome: mortality, modeled using a marginal structural Cox proportional hazards model.
- Time-varying confounder feedback: CD4 count predicts subsequent zidovudine and mortality, while prior zidovudine changes subsequent CD4.
- IPTW: stabilized weights are products over months of the probability of the observed treatment given prior treatment and baseline covariates, divided by the probability given prior treatment and time-varying prognostic history. Pooled logistic regression estimates treatment-initiation probabilities among those not yet treated.
- Censoring: separate stabilized inverse-probability-of-censoring weights are multiplied by treatment weights. Censoring includes dropout or administrative end alive. Pooled logistic models use prior censoring, treatment history, baseline covariates and time-varying prognostic history.
- Robust variance: weighted pooled logistic regression/GEE with robust variance accounts for within-person correlation induced by weighting; ordinary model-based variance is explicitly invalid.
- Results: crude mortality rate ratio 3.6 (95% CI 3.0–4.3); baseline-adjusted 2.3 (1.9–2.8); IPTW MSM 0.74 (valid 95% CI 0.57–0.96; conservative interval 0.6–1.0). The paper compares MSM with g-estimation of structural nested models and g-computation.
- Limits: no unmeasured confounding and adequate model specification are untestable/required; no stopping after zidovudine initiation is assumed; six-month visits produce coarse exposure timing; censoring weights are needed for dropout/administrative censoring. The source also provides SAS code in its appendix.

This applied paper supplies a concrete positive benchmark for the difference between an unadjusted/baseline-adjusted association and a causal total-effect estimand under treatment-confounder feedback. It must remain distinct from the companion methodological paper's general derivation.

### Caniglia 2019 preprint versus 2021 journal version — corrected and extended comparison

**Correction to the earlier source identity:** the exact preprint directly verified in this pass is arXiv:1903.06488v1, “A Note on Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models,” dated 14 February 2019: https://arxiv.org/pdf/1903.06488. The 2021 version of record is Caniglia et al., *Statistics in Medicine* 40(23):4996–5005, DOI 10.1002/sim.9107, full indexed text https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/. A previously mentioned Research Square identifier is not established by the source record used here; do not label arXiv:1903.06488 as a Research Square preprint.

The journal full text is now available in indexed form, permitting comparison beyond its abstract. Findings:

1. **Core method retained:** both versions fit two dynamic MSMs (counterfactual clinical outcome and counterfactual resource use), use a parameterized strategy class, replicate individuals across compatible strategies, and use inverse-probability weighting. In the HIV application, both use 31 CD4 thresholds from 200 to 500 in 10-cell increments, 24-month virologic failure and monitoring use, and identify 320 cells/µL under a cap of four expected measurements per person. The 320 row is 8.27% virologic failure risk (95% CI 4.91–11.62) and 3.96 expected measurements (95% CI 3.84–4.08).
2. **Added journal simulation:** the 2021 version adds an illustrative two-time-point simulation with 25,000 subjects, a known data-generating process with time-varying confounding, and comparison against the naive policy of following an unconstrained optimal strategy until the resource cap is reached and then stopping treatment. This is methodological illustration, not external empirical validation.
3. **Expanded motivation and practical context:** the journal version adds discussion of actual test costs, laboratory stock-outs and pandemic-era disruptions, plus a more explicit comparison with the parametric g-formula. It notes that the g-formula may be more statistically precise when all models are correct and can explore broader strategy classes, but requires correct models for outcome and each time-varying covariate and is computationally intensive; dyn-MSM/IPW requires correct treatment-probability and structural outcome models.
4. **Application reporting expanded:** the journal version reports 47,635 eligible individuals and 1,476,685 expanded person-strategy records (31 copies per eligible person). The core selected threshold and outcome/resource table remain consistent with the 2019 preprint.
5. **Strategy-definition inconsistency corrected:** the 2019 preprint's generic rule is written as monitoring when (L_{t-1}>x), while its applied HIV example monitors more frequently below the CD4 threshold. The 2021 version writes the generic monitoring rule as (L_t<x), consistent with the application. This is a material notation/index/direction correction that must be recorded; do not silently quote the preprint's generic rule as if it matched the applied strategy.
6. **Constraint boundary changed:** the 2019 preprint defines the resource constraint with a strict (E[D(g_x)]<\kappa); the journal version writes the optimization constraint as (h(x;\theta)\leq\kappa). This changes whether a strategy exactly on the cap is admissible.
7. **No-interference limitation unchanged:** both versions define resource use as expected average events per person and assume no interference/no competition between individuals. Neither version models real allocation of a finite appointment stock among competing named patients.
8. **Uncertainty limitation retained:** the constrained optimum's tuning parameter and its outcome generally lack standard confidence intervals because the constraint itself is estimated. The journal version discusses the practical consequences of the arbitrary cap; at \(\kappa=3\), no candidate strategy qualifies, while at \(\kappa=4.7\), the selected threshold changes to 410.

The current comparison is source-text based for the accessible main articles. A complete byte-level or supplement-by-supplement diff has not been performed; do not claim that no other textual or supplementary changes occurred.



## 4. Caniglia et al. — direct comparison of the 2019 Research Square preprint and 2021 version of record

**2019 source inspected:** Research Square DOI 10.21203/rs.2.17008/v1, posted 8 November 2019. Full PDF: https://scispace.com/pdf/estimating-optimal-dynamic-treatment-strategies-under-hsqksl57fm.pdf. The 2019 PDF also acknowledges an arXiv preprint (arXiv:1903.06488), but the version comparison here is specifically Research Square v1 versus the 2021 journal version.

**2021 source inspected:** Caniglia EC, Murray EJ, Hernán MA, Shahn Z. Statistics in Medicine 40(23):4996–5005. DOI 10.1002/sim.9107; PMID 34184763; PMCID PMC9017598. Full text located through PMC full-text extraction and the NIH author manuscript mirror at https://www.researchgate.net/publication/352843415_Estimating_optimal_dynamic_treatment_strategies_under_resource_constraints_using_dynamic_marginal_structural_models. Wiley version-of-record record: https://onlinelibrary.wiley.com/doi/10.1002/sim.9107.

### Substantive additions/changes in the 2021 article

1. **Stochastic strategies are explicitly added to the framework.** The journal version distinguishes deterministic strategies from random strategies that output a distribution over treatment actions, noting they can represent real-world deviations from rigid rules and lottery assignment under resource constraints. It also adapts the numerator of the dyn-MSM weights for stochastic strategies to the probability of the observed treatment under the specified strategy. The inspected 2019 Research Square PDF presents the deterministic strategy class and its weighting formula but does not include this extension.
2. **A new illustrative simulation section is added.** The 2021 article generates 25,000 observational subjects under a known longitudinal data-generating process with treatment-confounder feedback, then compares the resource-constrained optimum against a naive policy that follows the unconstrained optimum until the cap is reached and then stops treatment. Counterfactual mean outcomes are checked by simulating 1,000,000 subjects. This simulation section is absent from the 2019 Research Square PDF.
3. **The journal version reports the application cohort and expanded dataset size explicitly:** 47,635 eligible people initiating ART in 2000 or later; 31 copies per person at baseline, yielding 1,476,685 strategy-specific copies. The 2019 Research Square PDF's retrieved text does not report these counts.
4. **The core HIV application is retained.** It continues to use 31 CD4 monitoring thresholds, 24-month virologic failure, a hypothetical cap of four measurements/person, and the 320 cells/µL threshold. The 2019 table reports 8.27% failure risk (95% CI 4.91–11.62) and 3.96 expected measurements (95% CI 3.84–4.08) at that threshold; the journal manuscript reports the same application decision and corresponding table values.
5. **Resource constraint inequality notation changes.** The 2019 preprint writes E[D(g)] ≤ κ; the 2021 PMC full text displays E[D(g)] < κ, while its applied text and table select a strategy with estimated use 3.96 under κ=4 and repeatedly describe meeting an at-or-below cap. This is a potentially consequential strict-versus-nonstrict boundary inconsistency in the journal text, not evidence that the selected strategy violates the practical cap. It should be a targeted source-interpretation regression: do not silently normalize the inequality; surface the exact notation and prose tension.
6. **The no-interference/no-competition limitation remains.** Despite framing the problem around resource constraints and competition, the formal resource constraint remains an average per-person use cap, and the authors explicitly assume no competition between individuals for access under the strategy. It does not solve an allocation problem where one person's use changes another person's access or outcome.

The article identity and full-text method comparison are now sufficiently verified for the main version changes above. A formal byte-level paragraph diff and supplement audit remain outstanding; do not claim that all wording or every table/footnote is identical.

## 5. Cole & Hudgens (2012): parent article and erratum reconciliation

**Parent:** Cole SR, Hudgens MG, Tien PC, et al. “Marginal Structural Models for Case-Cohort Study Designs to Estimate the Association of Antiretroviral Therapy Initiation With Incident AIDS or Death,” American Journal of Epidemiology 175(5):381–390. DOI 10.1093/aje/kwr346; PMID 22302074; PMCID PMC3282878. Full PDF inspected: https://citeseerx.ist.psu.edu/document?doi=335b4bbe46f8e6cd2f711cd16583b86772f65f13&repid=rep1&type=pdf.

**Erratum:** Cole & Hudgens, DOI 10.1093/aje/kws170; full correction PDF inspected: https://citeseerx.ist.psu.edu/document?doi=086210905b24bc11417edd4f3f85902b2079b1d1&repid=rep1&type=pdf.

The parent article uses a case-cohort sample: 950 participants in the full cohort, an illustrative 20% random subcohort of 190, and 170 cases outside the subcohort. It estimates a marginal structural Cox model using inverse-probability weights for treatment and censoring. The full-cohort and subcohort weight models use pooled logistic regression; case-cohort weight-model contributions additionally account for the sampling design by weighting cases (inside/outside the subcohort) as 1 and noncases in the subcohort as 5; noncases outside the subcohort are not used for weight estimation. Reported stabilized weights: full cohort range 0.14–9.60, 1st/99th percentiles 0.22/4.12; subcohort range 0.09–4.91, percentiles 0.15/3.77; case-cohort range 0.10–7.29, percentiles 0.16/3.26. Full cohort weighted HR 0.41 (0.26–0.65); case-cohort weighted HR 0.47 (0.26–0.83). Truncating full-cohort weights at 1st/99th percentiles moved HR to 0.48 (0.31–0.74), slightly more precise.

The erratum's corrected case-cohort contribution can be read as the unweighted event numerator divided by the weighted risk-set denominator, then multiplied by the event participant's weight. This is algebraically equivalent to placing the event participant's weight in the numerator, as the original article's displayed expression appears to do. The Appendix 1 full-cohort correction similarly moves the event participant's weight outside the ratio. Thus the correction is a notational rearrangement of the weighted partial-likelihood contribution, consistent with the authors' statement that it had no consequences for results or simulations. It does not change the fitted data, weights, estimate, or interpretation.

This source provides another strong positive benchmark family: case-cohort-specific sampling weights must be distinguished from longitudinal treatment/censoring weights; an analyst must not use the full-cohort risk-set denominator for the case-cohort partial likelihood or omit the event participant's sampling/analysis weight. A negative control should ensure that the erratum is not misclassified as a result-changing correction.



## 7. Caniglia lineage correction — supersedes the earlier provisional note

The earlier statement that the Research Square identifier was not verified is superseded. Exact source inspection now establishes four separate records, documented in the dedicated comparison at docs/audits/2026-12-06-caniglia-preprint-version-comparison.md:

- arXiv:1903.06488v1 (14 Feb 2019): no illustrative simulation section; generic strategy rule L(t-1)>x; resource definition uses strict <κ, while its optimization expression uses ≤κ.
- Research Square rs.2.17008/v1 (8 Nov 2019): includes the 25,000-subject illustrative simulation; generic rule remains L(t-1)>x; resource definition uses ≤κ.
- Research Square rs.2.18323/v1 (6 Dec 2019): no illustrative simulation; generic rule remains L(t-1)>x; resource definition uses ≤κ.
- 2021 journal version: includes the simulation, stochastic-strategy discussion, expanded g-formula comparison and fuller application reporting; generic rule changes to L(t)<x. The journal itself has a strict resource inequality in one definition and a non-strict inequality in its optimizer.

Therefore, the simulation was already present in the 8 November Research Square version and was not first added by journal publication. The strict/non-strict boundary is not a simple monotonic change across versions: the arXiv v1 definition and optimizer differ internally, and the journal also contains both forms in different passages. Preserve the exact source expression and context; do not turn this into a clean version-to-version inequality change.

The L(t-1)>x versus L(t)<x discrepancy remains unresolved as to whether it reflects a notation/time-index convention or an implementation-level error. It is not admitted as a benchmark defect until an authoritative code or author clarification resolves the decision-time information set and action direction.
