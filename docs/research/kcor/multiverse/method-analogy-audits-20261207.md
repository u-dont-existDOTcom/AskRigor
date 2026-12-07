# Source-audited methodological analogies for KCOR multiverse design

**Date:** 2026-12-07  
**Status:** Three full-text, source-linked study-method audits validated. All three audit receipts are complete with unresolved fields, chiefly prospective registration/analysis-plan details. This is methodological context, not validation of KCOR.

Structured 13-domain audits, source hashes, evidence-block IDs and validator receipts are in [method-analogy-audits-20261207.json](method-analogy-audits-20261207.json).

## Audited sources

| Source | Design | Key empirical result | What it contributes to KCOR |
|---|---|---|---|
| Levitt, Zonta & Ioannidis (2023), [DOI](https://doi.org/10.1007/s10654-023-00998-2) | Ecological mortality multiverse | 66 consecutive-year baseline windows and 1–4-year projections; absolute excess-mortality magnitudes varied, while many country rankings were comparatively stable | Vary reference windows, projection horizons and aggregation choices; distinguish magnitude stability from rank stability |
| Wang et al. (2024), [DOI](https://doi.org/10.1016/j.jclinepi.2024.111278) | Observational mortality specification curve | 1,440 specifications; 1,208 retained; HR range 0.51–1.75, median 0.94 (IQR 0.83–1.05) | Enumerate defensible choices for cohort eligibility, covariates, exposure definitions, follow-up and model; make inclusion/exclusion rules explicit before inspecting results |
| Kowall et al. (2025), [DOI](https://doi.org/10.1007/s10654-025-01235-8) | 16-group multi-analyst epidemiology study | Much of the overall spread arose because cross-sectional and longitudinal analysts answered different estimand questions; comparable longitudinal analyses were more homogeneous | Define estimand identity before classifying a result as method sensitivity; separate estimand changes from model-choice changes |

## Interpretation limits

### 1. Levitt et al.

The paper supports sensitivity analysis over reference periods and projection horizons in its 33-country mortality dataset. It does not test gamma-frailty correction, KCOR, or vaccine effects. It also acknowledges that age-bin and population/time-trend choices were not fully included.

### 2. Wang et al.

The paper demonstrates specification-curve analysis in one NHANES example. The 1,440 implemented specifications included a random sample of optional-covariate combinations; 232 wide-interval specifications were excluded, leaving 1,208. The study is explicitly a proof of concept, with a single baseline dietary assessment. It does not establish a causal red-meat effect or validate KCOR.

### 3. Kowall et al.

The key lesson is that a large range of estimates can be misleading if the analyses do not share the same estimand. Cross-sectional and longitudinal analyses may answer different questions. Within comparable longitudinal analyses, model and adjustment-set choices had smaller effects in this example. This does not imply that all analytic choices are harmless or that KCOR is validated.

## Design rules adopted for KCOR

1. **Define the estimand first.** Fix target population, cohort entry, exposure contrast, outcome, time origin, follow-up horizon, intercurrent-event handling and summary measure before comparing methods.
2. **Separate estimand multiverses from specification multiverses.** Changes to cohort membership, time origin or exposure definition answer different questions; changes to a fitting window or interval method may preserve the same estimand.
3. **Separate working-model variants from stress tests.** Defensible alternatives, deliberately misspecified models and invalid implementations must be labeled separately and must not be pooled into one average.
4. **Do not interpret the proportion of specifications supporting a result as a probability that the result is true.** It describes the selected specification universe.
5. **Record the full specification universe and exclusion rules before inspecting outcome rankings.** Report omitted but plausible choices as gaps.
6. **Keep development, matched reanalysis and independent validation separate.** Reusing a frozen dataset can support paired method comparison, but does not create a fresh holdout if the data informed method development.
7. **No methodological analogy is evidence of KCOR validity.** These papers inform the design of the audit; direct KCOR claims require KCOR-specific simulations, source audits and independent review.

## Audit receipt summary

| Source | Full text exhausted | Source blocks | Cited blocks | Audit SHA-256 |
|---|---:|---:|---:|---|
| Levitt et al. 2023 | Yes | 11 | 6 | `8b373f05569540fa4d997b3e9baa6763ee711ed3080e7044c2c5f0b9df8ba5cd` |
| Wang et al. 2024 | Yes | 13 | 9 | `30efa6c56a7404405df3be40e357183bffa17e9ce32ba05e1eadf1310f1a7bd3` |
| Kowall et al. 2025 | Yes | 59 | 17 | `7377191c2fe6737366052d80abf6a01f9e13a0c00967dc23e355fcca5dcca74f` |

All three validator receipts state that source linkage and checklist coverage were validated, but that this does not prove every interpretation semantically correct. Registration/protocol status remains unresolved where the article did not establish it.
