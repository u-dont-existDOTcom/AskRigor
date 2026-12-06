# Hernán, Brumback & Robins (2000): zidovudine survival application audit

**Exact source:** Miguel A. Hernán, Babette Brumback, James M. Robins. “Marginal Structural Models to Estimate the Causal Effect of Zidovudine on the Survival of HIV-Positive Men.” *Epidemiology* 11(5):561–570 (2000). DOI [10.1097/00001648-200009000-00012](https://doi.org/10.1097/00001648-200009000-00012); PMID 10955409.

**Distinct companion source:** Robins, Hernán & Brumback, “Marginal Structural Models and Causal Inference in Epidemiology,” *Epidemiology* 11(5):550–560, DOI 10.1097/00001648-200009000-00011. Both 2000 articles have now been separately identified and inspected. Do not merge their identities or treat the applied article as the general methods paper.

**Access:** Complete 10-page applied article PDF inspected, including weight formulas, empirical weight tables, method comparison, discussion, assumptions and SAS code appendix.

## Design and estimand

- Observational Multicenter AIDS Cohort Study; 2,178 HIV-positive men eligible while alive, without prior AIDS-defining illness and not yet receiving antiretroviral therapy.
- 1,296 initiated zidovudine; 750 died; median follow-up approximately 69 months.
- The causal target is a marginal structural Cox model comparing sustained zidovudine exposure with no exposure, conditional on baseline covariates. The model assumes, for simplicity, that once started, zidovudine is not stopped and that the hazard depends on treatment history only through current treatment.
- The key feedback structure is explicit: CD4 count predicts mortality and subsequent zidovudine initiation, while prior zidovudine changes subsequent CD4. This is treatment-confounder feedback.

## Why ordinary adjustment fails

The authors state two conditions under which standard time-dependent Cox adjustment may be biased, whether or not time-varying covariates are added:
1. a time-dependent covariate predicts the outcome and subsequent treatment;
2. past treatment predicts the later level of that covariate.

They show the standard Cox coefficient is an association parameter, not the marginal causal effect, even when the time-varying confounder is included as a regressor. Adding current and past treatment terms can define a different conditional/direct contrast, not the overall marginal effect. The paper explicitly warns against treating these coefficients as interchangeable.

## Weight construction and implementation

The final weight is the product of:
- a stabilized inverse-probability-of-treatment weight; and
- a stabilized inverse-probability-of-censoring weight.

For each month, the treatment numerator conditions on past treatment and baseline covariates; the denominator additionally conditions on the measured time-varying covariate history. The censoring numerator conditions on prior censoring, treatment history and baseline covariates; the denominator additionally includes the measured time-varying covariate history. The two weight components are multiplied.

The paper uses four pooled logistic models (treatment numerator/denominator and censoring numerator/denominator), person-month records, and a weighted pooled logistic survival model. The 2,178 men contribute 143,194 person-months. The time-dependent intercept in the weight models must be estimated flexibly: the authors recommend borrowing strength across time (e.g. three-month windows) or using smoothing/splines rather than fitting an unstable independent intercept for every month. The final weighted outcome model uses robust variance via GEE because weighting induces within-person correlation.

## Empirical support and weight diagnostics

At 24 months:
- estimated probability of observed treatment history conditional on time-varying covariates ranged from 0.002 to 0.939;
- corresponding unstabilized treatment weights ranged from approximately 1.06 to 500;
- stabilized treatment weights ranged from 0.14 to 6.67;
- estimated probability of remaining uncensored conditional on time-varying covariates ranged from 0.199 to 0.997;
- stabilized censoring weights ranged from 0.93 to 1.23.

At 84 months, the minimum probability of the observed treatment history was 0.001; the minimum probability of remaining uncensored was 0.244. The distribution of stabilized weights remained centered around 1 but its variance increased over time; unstabilized weights were skewed and much more variable.

The paper does not present a weight-truncation analysis for this application. It compares stabilized and nonstabilized weights: the point estimates were nearly identical, but the nonstabilized 95% conservative interval was 30% wider. Do not invent a truncation procedure or claim it was done.

## Results

- Crude mortality rate ratio: 3.6 (95% CI 3.0–4.3).
- Baseline-covariate adjusted rate ratio: 2.3 (95% CI 1.9–2.8).
- Stabilized IPTW MSM estimate: approximately 0.74 (95% conservative CI 0.57–0.96); the abstract rounds this to 0.7 (0.6–1.0).
- The authors explain the large reversal as confounding by indication from time-varying prognostic factors.

## Method-selection boundaries

The paper compares MSM/IPTW with structural nested models (SNMs)/g-estimation and the parametric g-computation algorithm.

Two particularly important limits:
1. **Deterministic positivity failure:** if, at any time and covariate history, all subjects with a particular covariate level are certain to receive the same exposure, the MSM/IPTW estimator should not be used. The authors give examples such as occupational exposures that cannot occur while off work and cervical screening after surgical removal of the cervix. They identify SNM/g-estimation as an alternative in such settings.
2. **Time-varying effect modification / dynamic plans:** MSMs are useful for prespecified treatment histories, but are less useful than SNMs for modeling treatment interaction with a time-varying covariate and for dynamic treatment plans based on evolving covariate history. The authors explicitly caution that actual medical regimens are often dynamic.

The methods are not interchangeable. A gate must ask what the target intervention is and whether the selected method can represent that intervention and effect modification. It must not automatically recommend MSM/IPTW simply because time-varying confounding exists.

## Assumptions and limitations

- Accurate month of treatment initiation and death.
- Measured covariates sufficient to adjust for confounding and selection due to loss to follow-up; the authors explicitly say this assumption is untestable from the observed data.
- Correct treatment-initiation and censoring probability models given the past.
- Correct specification of the marginal structural Cox model.
- No stopping zidovudine after initiation in the primary model.
- Positivity/support for the treatment histories of interest; the empirical probability and weight tails demonstrate why this cannot be assumed from overall treatment prevalence.
- The model assumes current treatment is sufficient to represent treatment history for the specified hazard contrast; alternative specifications are possible.

## Gate-relevant lessons

- A causal audit should check the two-part feedback structure explicitly, not merely look for the phrase “time-dependent confounding.”
- It should distinguish a marginal total effect under sustained treatment history from a conditional current-treatment effect or a dynamic treatment rule.
- It should require treatment and censoring weight formulas, time ordering, history depth, empirical probability/weight distributions, and robust variance handling.
- It should identify structural positivity failures and consider SNM/g-estimation or a different estimand rather than force MSM/IPTW.
- It should detect when time-varying effect modification or a dynamic treatment plan is central and MSM is not sufficiently expressive.
- It should distinguish stabilized weights from truncation; stabilization is not a substitute for support diagnostics or a model-fit check.

This is a source-specific audit, not proof that MSMs generally work or fail, and not a performance validation of the proposed AskRigor gate.
