# Rochon et al. (2016): randomized-trial adherence and longitudinal MSM audit

**Source:** Rochon J, Bhapkar M, Pieper CF, Kraus WE, for the CALERIE Study Group. “Application of the Marginal Structural Model to Account for Suboptimal Adherence in a Randomized Controlled Trial.” *Contemporary Clinical Trials Communications* 4:222–228 (2016). DOI 10.1016/j.conctc.2016.10.005; PMID 27900372; PMCID PMC5124349; trial NCT00427193.

**Full-text access:** complete seven-page PDF read to exhaustion; title-matched DOI and PMCID. Content SHA-256: `c1196e43073fe16dd06de4bcb5acd269d0059bade3e5890dcee5eeb498d11570`. AskRigor source-linked 13-domain study-method audit validated; audit SHA-256 `f968bdbef040a7efbd6d32678d9186b8041956f06d3ba411ee64eb2edbc7216c`. The validator establishes source linkage and checklist coverage, not semantic correctness.

## Trial and target estimands

- CALERIE was a single-blind, multicenter RCT, randomized 2:1 to 25% calorie restriction (CR) or ad libitum control, stratified by site, sex and BMI.
- 218 participants started their assigned intervention: 143 CR and 75 control.
- Healthy non-obese adults were enrolled (men 21–50, women 21–47; BMI 22 to <28 kg/m²).
- Follow-up was 24 months. RMR and core temperature were measured at baseline, months 12 and 24 in all participants, with additional months 6 and 18 assessments in the CR arm.
- The primary intention-to-treat (ITT) analysis used Gaussian repeated-measures models with treatment, time and treatment-by-time interaction.
- The secondary per-protocol target was the counterfactual effect if CR participants achieved the prescribed adherence profile: 11% weight loss at month 6 and 15.5% at months 12, 18 and 24.

## Why baseline randomization does not remove the per-protocol problem

The paper explicitly describes percent weight loss (%WL) as a time-varying adherence confounder: it is influenced by past and current treatment effectiveness while simultaneously affecting future outcomes. The evolving %WL also predicts future adherence. Early discontinuation is a separate time-varying selection process.

Thus:
- ITT preserves the randomized treatment-policy estimand and uses conventional repeated-measures analysis.
- The full-adherence per-protocol estimand is different. Conditioning on achieved adherence or simply deleting non-adherers would introduce selection bias.
- A longitudinal MSM/IPW analysis is used to address post-randomization time-varying confounding for the full-adherence estimand.

This is a decisive positive example showing that the conditional gate must not be restricted to observational cohorts. It should activate for randomized trials when the analysis targets a hypothetical per-protocol/full-adherence effect and post-randomization adherence/deviation is confounded by evolving covariates affected by prior treatment.

## Weight construction

Two ancillary models were used:
1. **Continuous adherence (%WL):** among CR participants, pooled observations across four follow-up visits; ordinary least-squares/Gaussian model of observed %WL. The denominator included time-dependent covariates and lagged %WL; the numerator excluded time-dependent covariates (while retaining the specified baseline/time-independent terms and lagged %WL). Cumulative probabilities were multiplied across visits to create participant- and time-specific stabilized weights.
2. **Early discontinuation:** pooled logistic regression modeling continuation versus discontinuation at each visit, conditional on having remained in the intervention through the prior visit. Stabilized weights were calculated with and without time-dependent covariates.

The final CR participant-time weight was the product of the stabilized %WL and discontinuation weights. Controls received weight 1.0 because adherence to a calorie target was not defined for them.

Time-dependent covariates considered included dietary intake, physical activity, safety markers, intervention-session attendance and related measures. The authors explicitly state the sequential ignorability assumption: no unmeasured confounding conditional on past %WL and covariate history.

## Weight diagnostics and limitations

- 26 CR participants discontinued before study end: 6 before M6, 8 before M12, 11 before M18 and 1 before M24.
- Most stabilized weights were below 2.0; the maximum was 6.9.
- The unstructured covariance matrix caused convergence problems in the weighted GEE and was replaced with compound symmetry plus a robust covariance estimator.
- The authors did not propagate sampling variability in the estimated weights into their MSM standard errors; they suggest bootstrap methods for future work.
- The paper acknowledges that one can never be certain all relevant predictors of adherence were identified.

## Results

The MSM predicted adjusted RMR reductions of 57.7 ± 13.8 kcal/day at month 12 and 58.6 ± 15.0 at month 24 under the target adherence profile. ITT reductions were 48.2 ± 9.2 and 38.2 ± 11.3, respectively. Core-temperature findings changed little under the MSM.

## Gate implications

A robust conditional rule should:
- distinguish the randomized ITT treatment-policy estimand from the per-protocol/full-adherence estimand;
- not assume baseline randomization protects a post-randomization adherence analysis from confounding;
- identify whether adherence is affected by prior treatment and whether it predicts future outcome and adherence;
- distinguish continuous adherence weighting from early-discontinuation/censoring weighting;
- inspect numerator/denominator covariate histories, cumulative stabilized weights, weight tails, and sensitivity to model specification;
- preserve weight-estimation uncertainty and missing confounder limitations;
- avoid activating the subgate for the ordinary ITT analysis merely because outcomes are repeatedly measured.

This source pairs well with Coffman et al. (2016) as a contrast: both are baseline-randomized longitudinal studies, but only Rochon targets a full-adherence per-protocol estimand with treatment-confounder feedback.
