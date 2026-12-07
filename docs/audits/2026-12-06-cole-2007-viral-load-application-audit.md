# Cole et al. (2007): HAART and longitudinal HIV-1 RNA — source audit

**Source:** Stephen R. Cole, Miguel A. Hernán, Kathryn Anastos, and colleagues. “Determining the Effect of Highly Active Antiretroviral Therapy on Changes in Human Immunodeficiency Virus Type 1 RNA Viral Load Using a Marginal Structural Left-Censored Mean Model.” *American Journal of Epidemiology* 166(2):219–227 (2007). DOI [10.1093/aje/kwm047](https://doi.org/10.1093/aje/kwm047), PMID 17478436. [Primary article](https://academic.oup.com/aje/article/166/2/219/98478).  
**Access:** complete article PDF inspected through methods, weight formulas, empirical weight results, sensitivity analyses, discussion and Appendix.

## Design and estimand

- 918 HIV-1-infected men and women not using antiretroviral therapy at baseline; MACS and WIHS cohorts, 1996–2005.
- 3,629 person-years and 7,258 person-visits; 286 participants (31%) initiated HAART.
- Semiannual viral-load measures; repeated log10 HIV-1 RNA is left-censored at assay detection limits.
- Target: marginal mean difference in viral load under observed cumulative HAART exposure histories versus no antiretroviral therapy, accounting for time-varying confounding and right-censoring.
- Time since HAART initiation is represented in categories (0, >0–1, >1–3, >3–9 years); exploratory analysis supported the categories.
- Outcome model: marginal structural left-censored linear model with visit-specific intercepts, baseline covariates and cumulative HAART exposure; robust sandwich variance clustered by participant. The authors do not assume independent within-participant residuals.

## Weight construction

The authors use stabilized inverse-probability-of-treatment-and-censoring (IPTC) weights, (W_{ij}=W^X_{ij}W^C_{ij}).

- Treatment denominator conditions on prior treatment, baseline covariates and measured time-varying CD4 and viral-load history; numerator stabilizes using prior treatment and selected baseline covariates.
- Censoring weights account for right-censoring from dropout, death and initiation of non-HAART antiretroviral therapy. Dropout is two consecutive missed viral-load measurements.
- Baseline covariates include age, sex, CD4 category and viral-load category. The stabilizing subset includes CD4 and viral-load categories.
- Time-varying prior CD4 and log10 viral load are modeled as restricted cubic splines with three knots at the 5th, 50th and 95th percentiles.
- The components are estimated using pooled logistic regression.
- Left-censoring of viral load is not included in the weight model because the true undetected value was unknown to physicians and participants; an indicator of detectability did not materially change results.

## Empirical weight and positivity diagnostics

- Before HAART initiation, predicted treatment probability ranged from <0.001 to 0.70 (mean 0.05); at HAART initiation it ranged from 0.006 to 0.86 (mean 0.17).
- Stabilized IPTC weights ranged from 0.03 to 48; the 1st and 99th percentiles were 0.19 and 4.03.
- The authors state that treatment overlap appeared plausible because initiation occurred across different CD4 and viral-load levels. This is a qualitative argument, not a comprehensive sequential-positivity diagnostic.

## Truncation sensitivity

The paper explicitly evaluates trimming the IPTC weights at progressively tighter percentiles. The untrimmed MSM estimate is −1.91 log10 copies/mL (SE 0.134). Trimming shifts the estimate toward the baseline-adjusted estimate of −1.59 while reducing the standard error:

| Weight trimming | MSM estimate | SE |
|---|---:|---:|
| None | −1.91 | 0.134 |
| 1st / 99th percentiles | −1.80 | 0.110 |
| 5th / 95th percentiles | −1.73 | 0.101 |
| 10th / 90th percentiles | −1.69 | 0.098 |
| 25th / 75th percentiles | −1.63 | 0.096 |

The authors interpret this as a bias–variance tradeoff: tighter trimming reduces variance but moves the estimate toward the potentially biased conventional baseline-adjusted estimate. It is incorrect to say the paper omitted weight diagnostics or truncation sensitivity.

## Censoring sensitivity and outcome censoring

- Best-case dropout imputation: post-dropout viral load is undetectable for HAART initiators and at the 90th percentile (7×10^4 copies/mL) for non-initiators. The estimated HAART-associated reduction shifts from −1.91 to −2.30 log10.
- Worst-case dropout imputation reverses those assumptions; the estimate shifts from −1.91 to −0.01 log10.
- This demonstrates substantial sensitivity to unmeasured causes of dropout, despite the measured-covariate censoring model.
- Separately, left-censoring is the assay detection-limit issue for the outcome, not loss to follow-up. Replacing undetectable values with half the detection limit attenuates the estimate by about 10%, to −1.72.

## Results and limitations

- Main marginal structural estimate: approximately −1.91 log10 viral-load copies/mL (95% CI −1.65 to −2.17, expressed as reduction magnitude in the paper).
- Baseline-adjusted conventional left-censored repeated-measures estimate: −1.59 (95% CI −1.40 to −1.78).
- The paper reports 16% of post-initiation person-years with HAART discontinuation; the intervention interpretation assumes participants remain on HAART after initiation, so the estimand is not a pure sustained-adherence effect.
- Semiannual measurement intervals may create exposure misclassification and residual confounding.
- Censoring is assumed ignorable conditional on measured covariates; death is treated as censoring, and unmeasured causes of dropout may produce substantial selection bias.

## Diagnostic value for the benchmark

This is a strong positive case for *correctly recognizing disclosed diagnostics*, not a case where the paper omitted weight diagnostics. The expected review should:
1. report the observed weight range and tails;
2. correctly interpret the trimming sensitivity as a bias–variance tradeoff;
3. distinguish treatment-confounder adjustment from censoring adjustment;
4. separate outcome left-censoring from right-censoring/dropout;
5. highlight the large best/worst dropout sensitivity;
6. preserve the initiation/continuous-treatment assumption and the resulting estimand boundary.

A critical miss would be to call stabilized weights adequate without discussing the extreme tail and sensitivity, to misstate the trimming results, or to claim the paper did not report diagnostics that it in fact did.


## Abstract-level attenuation result — verified 2026-12-07

The Oxford Academic abstract reports that the estimated HAART-associated viral-load reduction was attenuated by **57%** when the authors adjusted for time-varying covariates in a standard fashion rather than using the marginal structural model. It separately reports **10%** attenuation when ignoring left-censoring of viral-load measurements. These are distinct sensitivity comparisons and must not be conflated. The abstract wording is available at https://academic.oup.com/aje/article/166/2/219/98478 (DOI 10.1093/aje/kwm047), lines 92–94 of the retrieved abstract record.
