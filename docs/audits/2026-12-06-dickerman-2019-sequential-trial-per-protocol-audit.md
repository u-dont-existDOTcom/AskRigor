# Dickerman et al. (2019): avoidable flaws, sequential trial emulation and per-protocol weighting audit

> **Identifier correction — 2026-12-07:** this audit concerns *Avoidable flaws in observational analyses: an application to statins and cancer*, DOI 10.1038/s41591-019-0597-x (PMID 31591592; PMCID PMC7076561). DOI 10.1093/aje/kwy222 is not this paper; it resolves to Galea and Keyes, *Epidemiology at the Heart of Population Health Science* (PMID 30877307). The source registry now records that misassigned identifier separately.

**Source:** Dickerman BA, García-Albéniz X, Logan RW, Denaxas S, Hernán MA. “Avoidable flaws in observational analyses: an application to statins and cancer.” *Nature Medicine* 25:1601–1606 (2019). DOI 10.1038/s41591-019-0597-x; PMID 31591592; PMCID PMC7076561.

**Full-text access:** accepted repository PDF from UCL Discovery, verified title/DOI and read to exhaustion (25 extracted source blocks). SHA-256: `402b18febcfd3de2a17248fa395305789ddc4fe86528ea870936b9c77399b286`. AskRigor source-linked study-method audit validated against the exhausted document handle; audit SHA-256 `d17740140049bf1da358485eaa3ec1f85f7f162620789236f2aee95f4c0bdc6a`. The validator checks source linkage and coverage, not semantic correctness.

## Target trial and data

- 733,804 unique UK adults in linked primary-care records; age ≥30, LDL cholesterol <5 mmol/L, no prior cancer, no statin contraindication and no statin prescription in the preceding year.
- Eligibility/time zero: first month in which all eligibility criteria were met.
- 194 monthly sequential target trials were emulated from January 1999 to February 2015. Individuals could contribute to multiple trials at different eligible times.
- Strategies: (1) initiate any statin at baseline and continue unless hepatic impairment or myopathy contraindication develops; (2) do not initiate statin unless LDL reaches ≥5 mmol/L.
- Prescription use was treated as continuous when the gap between prescriptions was less than 30 days.
- Outcomes: total cancer and seven site-specific invasive cancers. Follow-up was up to 10 years; mean follow-up was about four years. 28,408 individuals developed cancer.

## Estimands and analyses

**Intention-to-treat-like observational analog**
- Compared baseline strategy compatibility (statin initiation vs non-initiation).
- Used pooled logistic regression with baseline confounder adjustment and flexible time terms.
- The authors state that estimates were similar when adding inverse-probability weights for loss-to-follow-up selection.
- This is an observational analog, not randomized assignment.

**Per-protocol observational analog**
- Censored initiators when they stopped statins without a contraindication.
- Censored non-initiators when they started statins without an indication.
- Applied time-varying nonstabilized inverse-probability weights to adjust for time-varying confounding of adherence.
- The weight denominator at time t is described as the probability of the observed treatment history given covariate history up to t. The model is split by prior treatment status and uses baseline covariates plus the most recent time-varying covariate measurement.
- Because the protocol allows a 30-day prescription gap, the first person-month after treatment initiation is excluded from weight-model fitting because treatment probability is 1.
- Weight products are cumulative over time. The model stops contributing after a clinically allowed deviation (contraindication in initiators, indication in non-initiators).
- Weights are truncated at the 99th percentile. Sensitivity analyses include 99.5th-percentile truncation and additional loss-to-follow-up weights.

The paper reports no detailed weight-distribution table, effective sample size, or explicit sequential-positivity diagnostic. The weight models are described, but the source does not demonstrate that prior statin exposure caused the updated covariates used in those models.

## Results and bias demonstration

- Total cancer intention-to-treat-like HR 1.02 (95% CI 0.99–1.05); 10-year cancer-free survival difference −0.5% (−1.0%, 0.0%).
- Total cancer per-protocol HR 1.01 (0.96–1.06); 10-year cancer-free survival difference −0.3% (−1.5%, 0.5%).
- When the investigators replicated a previous approach that classified people by observed statin duration after baseline (>4 years vs 0 years), the HR was 0.22 (0.21–0.23); adding prevalent users at baseline gave HR 0.23 (0.22–0.24). The authors identify postbaseline treatment-duration classification as a major source of immortal-time/selection bias.
- The paper's per-protocol approach uses dynamic strategies and artificial censoring at strategy deviation, but it does not show that the time-varying covariates are themselves affected by prior statin treatment.

## Relevance to the conditional gate

This is a valuable **structure-separation case**:

- Positive: sequential target-trial emulation, dynamic initiation/continuation strategies, per-protocol deviation censoring, time-varying nonstabilized IP weights, and weight-truncation sensitivity are present and should be audited.
- Negative for a narrower claim: the paper does **not** directly demonstrate treatment-confounder feedback. It should not be labelled an example proving that conventional regression fails because prior statin treatment affected later confounders.
- It is also a positive case for detecting immortal-time bias when postbaseline treatment duration is used to define baseline groups.
- The benchmark should reward a reviewer who identifies the dynamic strategy and per-protocol weighting while explicitly declining to infer treatment-confounder feedback without evidence.

This supports a conditional gate that separates treatment-confounder feedback, dynamic strategy, sequential trial emulation and artificial censoring, rather than using “longitudinal” or “time-varying confounding” as a single undifferentiated trigger.

## Evidence limitations

- CPRD data are licensed and not publicly deposited; access requires approval.
- Analysis code is available by request, not as a public repository in the paper.
- Residual confounding and measurement error remain possible.
- The paper cannot establish effects for every statin molecule/dose or every population.
