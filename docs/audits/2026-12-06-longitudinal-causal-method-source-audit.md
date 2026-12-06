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
