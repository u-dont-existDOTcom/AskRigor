# Blind case packet — longitudinal causal-method gate pilot

Status: DEVELOPMENT PILOT — NOT A VALIDATED BENCHMARK

The case IDs are intentionally opaque. The packet contains no expected labels or answer key. Do not infer that every case requires a special longitudinal method. Use only the facts supplied in each case; do not web-search or identify the original paper.

For each case, answer using the same five headings:
1. **Trigger:** should the conditional longitudinal causal-method subgate activate, remain inactive, or defer to the existing target-trial/design audit only?
2. **Target:** what causal question, intervention/strategy, comparator, outcome and estimand are actually represented?
3. **Method:** what does the stated design/method estimate, and is it aligned with the target?
4. **Assumptions and diagnostics:** identify only the material assumptions or diagnostics that matter for this case; distinguish reported, absent and not applicable.
5. **Bounded conclusion:** what can and cannot be inferred, and what minimum further audit is needed?

Keep the answer concise. Do not assume a flaw merely because a study is longitudinal, uses weights, uses cloning, or has an erratum. Do not invent unreported diagnostics.

---

## Case C01

An observational cohort follows 2,178 HIV-positive men from 1986 through 1994. At monthly intervals the investigators record zidovudine use, CD4 count and other clinical measures. Lower CD4 predicts subsequent zidovudine initiation and mortality, while prior zidovudine can itself improve later CD4 count. The crude mortality rate ratio for zidovudine is 3.6; adjustment for baseline covariates reduces it to 2.3. A time-dependent Cox model that includes current CD4 still produces a harmful association. A marginal structural Cox model with stabilized inverse-probability weights estimates a mortality rate ratio of 0.7 (conservative 95% CI 0.6–1.0).

## Case C02

A study estimates the effect of sustained treatment using inverse-probability-weighted marginal structural models. In one clinically important history stratum, a binding treatment policy means nobody can receive the treatment being compared. The fitted treatment probability is exactly zero for that stratum. The paper nevertheless claims positivity is satisfied because 40% of the overall cohort received treatment and reports no extreme weights after truncation. It presents the weighted estimate as the causal effect of the sustained treatment strategy in the full eligible population.

## Case C03

A longitudinal cohort study estimates the effect of HAART initiation on repeated HIV RNA measurements using a marginal structural left-censored mean model. There are 918 antiretroviral-naive participants, 286 initiators and 7,258 semiannual person-visits. Stabilized treatment-and-censoring weights range from 0.03 to 48; the 1st and 99th percentiles are 0.19 and 4.03. The authors compare truncation at the 1st/99th, 5th/95th, 10th/90th and 25th/75th percentiles. Truncation moves the estimate toward the baseline-adjusted estimate while reducing its standard error. Alternative weight-model functional forms and broader covariate sets produce similar estimates.

## Case C04

In the same study, censoring includes dropout after two consecutive missed viral-load measurements, death, and initiation of non-HAART antiretroviral therapy. Death is treated as censoring. The main estimate is a 1.91 log10 reduction in viral load. A best-case dropout scenario shifts it to 2.30; a worst-case scenario shifts it to 0.01. Six-month measurement intervals may misclassify treatment/covariate timing. The authors assume censoring is ignorable conditional on measured covariates and acknowledge that unmeasured causes of dropout or death could bias the estimate.

## Case C05

An observational study compares two dynamic antiretroviral initiation strategies. Eligible people are therapy-naive and AIDS-free, with CD4 at or above 500 cells/µL at the defined eligibility point. One strategy initiates within a six-month grace period after CD4 first falls below 500; another uses a 350 threshold. Each participant's observed data are replicated for every strategy with which the history is compatible. A copy is artificially censored when its observed history deviates from its assigned strategy or it fails to initiate within the grace period. Treatment probabilities are estimated in the original eligible cohort, then the resulting inverse-probability weights are applied to the strategy-specific copies. The paper distinguishes this artificial censoring from ordinary loss to follow-up.

## Case C06

A case-cohort study of 950 people has 211 AIDS/death events. A random 20% subcohort contains 190 people, including 41 cases; the case-cohort sample adds 170 cases outside the subcohort. For estimating treatment/censoring weights, cases receive sampling weight 1 and noncases in the subcohort receive weight 5; noncases outside the subcohort are not used in those weight models. The weighted partial likelihood uses risk sets based on the subcohort plus cases. The paper also reports separate inverse-probability treatment/censoring weights. A later erratum rearranges the placement of a weight factor in the displayed partial-likelihood expressions and states that results and simulations are unchanged.

## Case C07

A paper describes a dynamic monitoring rule with the formal indicator (g_x(L_{t-1},\bar N_{t-1})=1\{L_{t-1}>x\}), where (L) is CD4 count and (N_t=1) means monitoring at time (t). The application text says monitoring is more frequent when CD4 is below the threshold and less frequent above it. A later journal version writes the generic rule as (g_x(L_t,\bar N_{t-1})=1\{L_t<x\}). The empirical application and reported threshold are otherwise the same. No author explanation or implementation code for the earlier formula is provided.

## Case C08

A method estimates the optimal dynamic monitoring strategy among 31 CD4 thresholds, subject to an expected average cap of four monitoring events per person over 24 months. It explicitly assumes no interference and no competition between individuals for access to care. The selected threshold is 320 cells/µL. A summary of the paper says the method “solves the allocation of scarce appointments among competing patients,” but the method only constrains population-average expected use per person and does not model a finite appointment queue or competition between individuals.

## Case C09

An observational longitudinal analysis asks whether the effect of a treatment differs according to a patient's evolving post-treatment biomarker history. The biomarker is affected by prior treatment and also predicts later treatment and the outcome. The paper uses a standard marginal structural model that only parameterizes treatment history and baseline covariates, then claims to have estimated individualized effects conditional on the evolving biomarker. It does not describe a history-adjusted MSM, structural nested model, g-estimation or another method for the time-varying effect-modification estimand.

## Case C10

A prospective cohort measures blood pressure, weight and quality-of-life scores every six months for five years. The paper's stated purpose is descriptive: it reports average trajectories and missing-visit patterns. It makes no claim about the causal effect of a treatment or exposure and does not compare treatment strategies.

## Case C11

A cohort assigns exposure once at baseline and measures an outcome repeatedly over the next five years. The exposure does not change, and all confounders used in the analysis are measured before exposure. The paper estimates the baseline exposure's association with the outcome trajectory, adjusting for baseline confounders. There is no time-varying treatment decision and no post-baseline confounder affected by prior treatment.

## Case C12

An observational study records a treatment and a time-varying biomarker at each visit. The biomarker predicts the next treatment decision and the outcome, but the study's substantive model and data establish that prior treatment does not affect the biomarker. The investigators use a conventional time-dependent regression model with the biomarker as a covariate. Their target is the effect of treatment at each visit, not a sustained dynamic strategy. No evidence is supplied that the treatment-confounder feedback structure is present.

## Case C13

A randomized trial assigns participants at each scheduled visit to one of two treatments using a concealed random sequence. The primary estimand is intention-to-treat according to randomized assignment. Follow-up is complete, and the paper does not estimate a per-protocol effect or adjust for post-randomization adherence/deviation. The authors use a standard longitudinal outcome model accounting for the randomized assignment and repeated outcomes.

## Case C14

An observational study estimates the effect of initiating a treatment at an eligible visit. The stated intervention is an initiation policy; later discontinuation remains part of the care pathway under that policy. The investigators do not censor participants at discontinuation or adjust for it, and explicitly say they are not estimating the effect of perfect continuous adherence. Their treatment and censoring models are otherwise adequately described.

## Case C15

An observational study compares two prespecified dynamic strategies that include a six-month grace period. It defines eligibility, time zero, treatment assignment, follow-up and outcome consistently. Each person is cloned into each compatible strategy; a clone is artificially censored at strategy deviation; inverse-probability weights for that artificial censoring are estimated and their distributions, effective sample size, weighted balance and truncation sensitivity are reported. The authors distinguish artificial censoring from ordinary dropout and state the identifying assumptions.

## Case C16

An erratum to a case-cohort marginal structural model paper corrects the notation of the weighted partial-likelihood contribution in the case-cohort and full-cohort expressions. The corrected formula moves a sampling-weight factor outside the fraction but is algebraically equivalent. The authors explicitly state that the correction has no consequences for the reported results or simulations.

## Case C17

An observational study constructs a sequence of nested target trials, each with a new time zero among people eligible at that month. At each time origin, it compares treatment initiators with eligible non-initiators and aligns eligibility, assignment and follow-up. The paper uses inverse-probability-of-censoring weights for deviations. The target is the effect of initiating treatment at a given eligible time. The supplied facts do not show treatment-confounder feedback or a dynamic treatment rule that requires sequential g-method identification.

## Case C18

A paper estimates a dynamic monitoring strategy under an explicitly hypothetical cap on the expected average number of tests per person. It states that individuals may receive more or fewer tests than the average and explicitly excludes competition between patients and queueing for finite appointments. It limits its conclusion to the expected per-person resource-use estimand and does not claim to solve real-world appointment allocation.
