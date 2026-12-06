# Dickerman et al. 2019 — longitudinal causal-method boundary audit

Task: `askrigor-longitudinal-causal-method-gate-v1`
Source: Barbra A. Dickerman, Xabier García-Albéniz, Roger W. Logan, Spiros Denaxas, Miguel A. Hernán. “Avoidable flaws in observational analyses: an application to statins and cancer.” *Nature Medicine* 25:1601–1606 (2019). DOI [10.1038/s41591-019-0597-x](https://doi.org/10.1038/s41591-019-0597-x), PMID 31591592, PMCID PMC7076561.
Full text: [UCL Discovery accepted manuscript PDF](https://discovery.ucl.ac.uk/id/eprint/10084474/3/Denaxas%20AN97797_Dickerman_clean_final_27Aug19_v2.pdf).
Read mode: complete 25-page accepted manuscript; methods, tables, appendices/extended-data descriptions and limitations inspected.

## Why this source matters

This paper was surfaced by AskRigor's Atlas as a potentially relevant longitudinal causal-inference precedent. The Atlas findings are marked “Not checked by supervisors yet”; they are leads, not evidence. The primary source was independently inspected here.

It is a strong boundary case because it combines 194 sequential monthly target-trial emulations, baseline treatment assignment and eligibility/time-zero alignment, intention-to-treat and per-protocol estimands, strategy-deviation censoring, time-varying nonstabilized inverse-probability weights, and 99th-percentile weight truncation with sensitivity checks.

However, the paper's description of “time-varying confounding” does not itself establish that the updated covariates were affected by prior statin treatment. The method gate must not infer treatment-confounder feedback from the phrase alone.

## Design and estimands

The authors use CPRD/CALIBER electronic health records for 733,804 UK adults and emulate 194 monthly trials between January 1999 and February 2015. Each trial begins when eligibility criteria are first met at that monthly time origin. Individuals can contribute to more than one trial.

The target strategies are (1) initiate a statin at baseline and continue until a contraindication develops, or (2) do not initiate during follow-up unless an indication develops. They estimate an observational analogue of the intention-to-treat effect (baseline initiation versus non-initiation) and the per-protocol effect of following the dynamic continuation/non-initiation strategies. The study reports 28,408 incident cancers over up to ten years.

## Per-protocol method and weights

For the per-protocol analysis, participants are censored when they deviate from their assigned strategy: initiators are censored when they stop statins without a contraindication; non-initiators are censored when they start statins without an indication.

The authors then use time-varying, nonstabilized inverse-probability weights to adjust for time-varying confounding that may arise when adherence depends on treatment history and shares common causes with the outcome. The denominator conditions on observed treatment history and covariate history. The covariate history is summarized by baseline values and the most recent measurement.

The updated covariates include updated values of baseline covariates and an indicator for cancer at another site in site-specific cancer analyses. The paper does not explicitly demonstrate, covariate by covariate, which of these are affected by prior statin treatment. That distinction is not resolved by the term “time-varying confounding.”

The weights are truncated at the 99th percentile. Sensitivity analyses extend the prescription-gap definition from 30 to 60 days, add physical activity/alcohol/family history/region/influenza vaccination/cancer screening, carry forward ever-diagnosis indicators for cardiovascular disease and diabetes, truncate at the 99.5th percentile, and add inverse-probability weights for loss to follow-up.

## Results relevant to method interpretation

The intention-to-treat estimate for total cancer was HR 1.02 (95% CI 0.99–1.05); the per-protocol estimate was HR 1.01 (0.96–1.06). The 10-year cancer-free survival differences were −0.5% (−1.0%, 0.0%) and −0.3% (−1.5%, 0.5%), respectively.

The authors also replicated an earlier analysis that classified people using their observed statin duration over follow-up and included prevalent users. This generated an implausibly protective HR around 0.22–0.23. The main identified flaw was using postbaseline duration to define baseline treatment groups, creating immortal-time/selection bias. This is distinct from treatment-confounder feedback.

## Method-gate lesson

The source supports three separate diagnostic questions: (1) does the paper emulate a target trial with eligibility, strategy, time zero and assignment aligned; (2) does the per-protocol estimand censor strategy deviations and adjust for determinants of adherence using an appropriate method; (3) is there actual treatment-confounder feedback (prior treatment affects a later confounder that predicts subsequent treatment/outcome), or only time-varying confounding/adherence adjustment without demonstrated feedback?

Do not collapse these questions. Sequential trial emulation alone is not proof that MSM/IPTW is required. Conversely, the per-protocol adherence analysis may warrant weighting even when treatment-confounder feedback is not established. The gate should state the source's uncertainty rather than assume either answer.

## Benchmark role

Classify this as a **boundary/uncertainty case**, not a clean negative: a correct reviewer identifies sequential trial emulation, distinct ITT/per-protocol estimands, strategy-deviation censoring and IP weighting; does not claim the paper demonstrates treatment-confounder feedback unless the source supports it; does not automatically flag weighting as erroneous or treat every repeated trial origin as clone-censor-weight emulation; and recognizes immortal-time bias in the prior-duration analysis as a separate flaw.