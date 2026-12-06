# Primary-source audit: Hernán, Brumback & Robins (2000) — applied marginal structural Cox model

## Identity and access

- Full title: “Marginal Structural Models to Estimate the Causal Effect of Zidovudine on the Survival of HIV-Positive Men”
- Authors: Miguel Ángel Hernán, Babette Brumback, James M. Robins
- *Epidemiology* 11(5):561–570 (2000)
- DOI: 10.1097/00001648-200009000-00012
- PMID: 10955409
- Full 10-page PDF inspected: https://epiresearch.org/wp-content/uploads/2014/07/Hernan_EPI_2000_11_561.pdf

This is the applied survival paper, distinct from the companion foundational methods paper “Marginal Structural Models and Causal Inference in Epidemiology” (DOI 10.1097/00001648-200009000-00011).

## Study and estimand

The study included 2,178 HIV-positive men in the Multicenter AIDS Cohort Study who were alive during the period zidovudine became available, had no AIDS-defining illness, and were not on antiretroviral therapy at their first eligible visit. Participants were followed at semiannual visits; median follow-up was 69 months. During follow-up, 1,296 initiated zidovudine and 750 died.

The causal target is the marginal effect on mortality under sustained treatment histories, operationalized as continuous zidovudine versus remaining unexposed. The analysis simplifies the treatment process by assuming that once zidovudine begins, it is not stopped, and models the hazard as depending on current treatment status. Those are substantive intervention/model assumptions, not innocuous implementation details.

## Time-varying confounding structure

Past CD4 count predicts both subsequent zidovudine initiation and mortality, while prior zidovudine changes later CD4. The paper explains why ordinary time-dependent Cox adjustment is biased whether or not the time-varying covariates are included as regressors. Adjusting for a covariate affected by prior treatment can remove part of the total treatment effect or create a noncausal association, while omitting prior treatment history leaves confounding of current treatment.

## Weight construction and estimation

- Stabilized IPTW numerator: treatment probability conditional on past treatment history and baseline covariates.
- IPTW denominator: treatment probability conditional on past treatment and time-varying prognostic history.
- Treatment probabilities are estimated by pooled logistic regression over person-months, with a time-dependent intercept.
- Censoring is modeled separately, with a censoring weight whose numerator conditions on prior censoring, treatment history and baseline covariates; denominator additionally conditions on time-varying covariate history.
- The final analysis weight is the product of treatment and censoring weights.
- Weighted pooled logistic regression is used as a practical approximation to the weighted Cox model; robust/GEE variance is required because weighting induces within-person correlation. Ordinary model-based weighted-logistic confidence intervals are invalid for this purpose.

The paper explicitly assumes all relevant time-varying confounders are measured and included. It states that causal interpretation depends on this untestable no-unmeasured-confounding assumption and on measured covariates being sufficient to adjust for censoring.

## Results and empirical weight diagnostics

The crude mortality rate ratio was 3.6 (95% CI 3.0–4.3); baseline-covariate adjustment gave 2.3 (1.9–2.8); the stabilized MSM estimate was 0.7 (conservative 95% CI 0.6–1.0). A standard time-dependent Cox model adjusting for current covariates gave 0.4, which the authors explain does not estimate the same causal contrast.

The article does not merely report that weights were “reasonable.” It quantifies the estimated probability of each subject's observed treatment and censoring histories:
- At 24 months, treatment-history probabilities conditional on time-varying covariates ranged from 0.002 to 0.939; corresponding unstabilized IPTW contributions ranged from approximately 1.06 to 500.
- Stabilized treatment weights at 24 months were centered near 1 and ranged 0.14–6.67.
- The variance of stabilized weights increased over time; unstabilized weights were increasingly skewed and variable.
- At 84 months, the median estimated probability of the observed treatment history conditional on time-varying covariates was 0.02, with a minimum of 0.001. This is a concrete warning that longitudinal support can deteriorate over follow-up even where treatment is not structurally deterministic.

The authors found the estimates robust to different sufficiently flexible ways of modeling the time-dependent baseline intercept. They also warn that highly variable/skewed weights can produce very wide confidence intervals and poor coverage unless sample sizes are very large.

## Method-selection limits: MSM versus SNM/g-estimation

The authors compare MSM-IPTW with parametric g-computation, g-estimation of structural nested models, and iterative conditional expectations. Under fully saturated models with discrete treatments/confounders at a few time points and large samples, several approaches can be equivalent. In realistic sparse multivariate settings they diverge because modeling assumptions are needed.

They state that structural nested models can be advantageous when positivity fails for MSMs, because g-estimation need not model treatment probabilities through the entire follow-up in the same way. They also state that MSMs are much less useful than SNMs for treatment interaction with time-varying covariates and for dynamic treatment plans where the decision at a given month depends on evolving covariate history. This is a central method-selection distinction: a standard MSM is not a universal solution for adaptive dynamic treatment rules.

## Gate-design implications

Positive cases:
1. Treating a conventional time-dependent Cox coefficient adjusted for a treatment-affected confounder as the total causal effect.
2. Failing to distinguish the total effect under a prespecified sustained regime from a dynamic rule that adapts to evolving covariates.
3. Ignoring the separate censoring process or multiplying treatment/censoring weights incorrectly.
4. Reporting stabilized weights without examining the underlying history probabilities, their tails, or deterioration over time.
5. Using ordinary model-based standard errors after weighting despite within-person induced dependence.
6. Choosing MSM-IPTW when a deterministic treatment history violates positivity or when the target is time-varying effect modification better represented by a structural nested model.

Negative controls:
- Do not claim that the MSM estimate is automatically superior because it differs from the conventional Cox estimate; the causal interpretation still rests on untestable assumptions and correct models.
- Do not treat a low observed probability in a sparse tail as proof of structural positivity failure without inspecting the data structure, history, model and target population.
- Do not treat the no-discontinuation assumption as a hidden fact; it explicitly defines the simplified intervention and must be compared with actual discontinuation.
- Do not confuse a sustained static strategy with a dynamic clinical decision rule.

## Audit limits

This is a single applied cohort example, not a validation of general MSM diagnostic performance. The study's identifying assumptions remain untestable from its observed data alone. The results depend on a sustained-treatment simplification and on correct treatment/censoring models.
