# KCOR m206 — boundary-coverage continuation

**Date:** 2026-12-06  
**Status:** PRELIMINARY SUMMARY ONLY — raw replicate rows and the complete frozen boundary-run specification have not yet been recovered. Do not cite this note as a fully reproducible simulation report.

## Frozen software baseline

- Author repository: [skirsch/KCOR](https://github.com/skirsch/KCOR)
- m206 / KCOR 7.7 commit: [cd780a1c5df388700f472a22848b3baf7b93bde1](https://github.com/skirsch/KCOR/commit/cd780a1c5df388700f472a22848b3baf7b93bde1)
- Candidate method: opening-survival calibration for each candidate frailty variance, followed by a full-refit person-history bootstrap. Default ordinary workbook interval uses 999 bootstrap draws.
- Candidate review and source: [m206 README](https://github.com/skirsch/KCOR/blob/cd780a1c5df388700f472a22848b3baf7b93bde1/KCOR%20critique/iterative%20review/candidates/m206/README.md), [early fitter](https://github.com/skirsch/KCOR/blob/cd780a1c5df388700f472a22848b3baf7b93bde1/KCOR%20critique/iterative%20review/candidates/m206/overlay/code/kcor_early_fit.py), [current validation design](https://github.com/skirsch/KCOR/blob/cd780a1c5df388700f472a22848b3baf7b93bde1/KCOR%20critique/iterative%20review/candidates/m206/overlay/analysis/current_validation/README.md).

## 1. Fresh 600-dataset positive-frailty validation

The recovered run summary describes 600 independently generated datasets, 1,000,000 people per simulation, true frailty variances 4 versus 0.5, 999 person-bootstrap draws, one quiet window, wave correction off, and a fresh seed namespace. The full run manifest (including exact seed, hazard generator, dates/windows, skip and anchor, interval implementation details, and raw replicate path) is not present in the recovered record.

| Interval | Coverage | Exact 95% binomial CI |
|---|---:|---:|
| Percentile | 567/600 (94.5%) | 92.36%–96.18% |
| Basic | 578/600 (96.33%) | 94.50%–97.69% |

Additional recorded summaries: all 600 original fits passed; no bootstrap fits were operationally flagged; mean point estimate 1.00405 against target 1 (bias +0.00405); RMSE 0.01220; mean interval width 0.04794.

Both coverage confidence intervals include 95%. This run therefore does not demonstrate a material coverage failure in this positive-frailty configuration. The basic interval covered more often than the percentile interval in this sample, but that difference is not itself evidence that the basic interval is generally superior. The missing manifest and replicate-level data prevent independent reproduction of this run from this note alone.

## 2. Boundary and near-boundary suite

The recovered summary records 600 datasets per scenario. It does not retain the exact cohort size, event generator, seed, time horizon, quiet-window dates, skip/anchor, bootstrap draw count, interval formula for this suite, fit-failure counts, or raw replicate rows. Coverage percentages below are therefore preserved as reported; do not assume they are percentile intervals until the run script is recovered.

| True frailty variances (numerator / denominator) | Anchored coverage | Exact 95% CI | Unanchored coverage | Exact 95% CI | Zero-boundary fit hits |
|---|---:|---:|---:|---:|---:|
| 4 / 0.5 | 572/600 (95.3%) | 93.33%–96.88% | 573/600 (95.5%) | 93.52%–97.01% | Not retained |
| 0 / 0.5 | 569/600 (94.8%) | 92.75%–96.46% | 557/600 (92.8%) | 90.47%–94.77% | Not retained |
| 4 / 0 | 582/600 (97.0%) | 95.30%–98.21% | 566/600 (94.3%) | 92.17%–96.04% | Not retained |
| 0 / 4 | 544/600 (90.7%) | 88.05%–92.87% | 554/600 (92.3%) | 89.91%–94.33% | 276/600 |
| 0.1 / 0.5 | 575/600 (95.8%) | 93.91%–97.29% | 561/600 (93.5%) | 91.22%–95.34% | 246/600 |
| 0.25 / 0.5 | 570/600 (95.0%) | 92.94%–96.60% | 555/600 (92.5%) | 90.09%–94.48% | 271/600 |

The binomial intervals quantify Monte Carlo uncertainty in each estimated coverage rate; they are not confidence intervals for an individual KCOR estimate.

### Preliminary interpretation

1. The 0/4 case shows clear undercoverage in both anchored and unanchored results: the upper ends of both exact coverage intervals are below 95%.
2. The 0/0.5 case has an unanchored coverage interval whose upper end is also below 95%; its anchored interval is compatible with 95%.
3. The 4/0.5 positive-frailty control is compatible with nominal coverage for both estimands. The 4/0 control is above nominal for anchored coverage and compatible with 95% for unanchored coverage.
4. The small-positive cases do not eliminate boundary concerns: the fitted zero-variance component still hit zero in 246/600 and 271/600 datasets, respectively. This is evidence of substantial boundary pile-up in those configurations, not by itself proof that the estimator is biased or that every interval fails.
5. Unanchored coverage is below 95% in several configurations, including positive/small-positive cases. The 0/4 result therefore cannot yet be attributed solely to a zero-variance boundary. The variance asymmetry, target ratio, weak information, bootstrap skewness, and interval construction need to be separated.

The counts do not establish a general failure of m206. They identify a boundary-sensitive configuration that requires a frozen, fully reproducible follow-up.

## 3. What remains to be recovered

Before presenting this as a reproducible independent validation, recover or rerun and commit:

- Exact generating equations, group sizes, baseline rates, follow-up weeks, and all true parameter values.
- Enrollment date, quiet-window start/end, stabilization skip, anchor length, Gompertz slope, fit bounds/tolerances, and all config flags.
- Seed namespace and deterministic seed derivation per replicate.
- Bootstrap unit and algorithm (person-history resampling, within-arm independence, resample count, full-refit steps, interval formulas).
- Replicate-level point estimates, both interval endpoints, fitted frailty parameters, zero-boundary hits by arm and by bootstrap draw, optimizer statuses, operational fit flags, residual flags, and unavailable draws.
- A checksum manifest for source, configuration, scripts, and output files.

Do not reconstruct these fields from rounded summary percentages or substitute the candidate's separate Round 9 script. That script is a different 120-dataset experiment with true variances 0 and 4, cohort sizes 50,000 and 100,000, 90 weeks, and 999 refits; it reports 109/120 anchored and 104/120 unanchored coverage. It is useful corroboration that zero-variance settings deserve dedicated validation, but it is not the 600-dataset boundary suite.

## 4. Proposed next boundary experiment

Once the original run manifest and rows are recovered, preserve it unchanged and add a preregistered extension:

1. Re-run the exact 0/4 and 4/0.5 designs from the same frozen software commit and configuration.
2. Keep 0/0.5 and 4/0 as reciprocal one-boundary controls; retain 0.1/0.5 and 0.25/0.5 as small-positive controls.
3. Report percentile and basic intervals separately. Do not select the preferred interval after seeing which covers more often.
4. Record point-estimate bias/RMSE, interval width, empirical coverage with exact binomial intervals, zero-hit frequency by arm, bootstrap zero-hit frequency, and all failed/unavailable refits.
5. Stratify coverage descriptively by whether the original point fit hits zero, while explicitly labelling this as post-fit conditioning rather than a nominal unconditional coverage guarantee.
6. Compare the bootstrap distribution shape and endpoint behavior around zero; determine whether percentile/basic differences arise from skewness, point-mass pile-up, or a systematic point-estimate offset.
7. Add a larger sample-size condition to distinguish a finite-information boundary problem from a persistent calibration defect. Keep all other design features fixed.
8. Preserve the original analysis and report every attempted run, including failures. No diagnostic-based exclusion should be introduced after inspecting coverage.

## Bottom line

The fresh 4/0.5 m206 run is compatible with 95% coverage for both percentile and basic intervals. The separate 0/4 boundary suite reports materially lower coverage (90.7% anchored; 92.3% unanchored), with the zero-frailty estimate reaching its boundary in 276/600 datasets. That is the current lead finding, but the full design and replicate-level artifacts are missing from the recoverable record. The next step is to restore those exact artifacts or rerun the boundary suite from a fully specified frozen manifest before making a stronger claim or sending Kirsch a reproducibility package.

## 5. Historical pre-m206 comparison

The same project history contains a prior 600-dataset November-design result for the unequal-frailty case (reported generating variances 4 versus 0.5, with one million people per group):

| Pipeline/report | Interval | Coverage | Provenance status |
|---|---|---:|---|
| Pre-m206 production | Percentile | 502/600 (83.7%) | Kirsch explicitly described this as the November study's corrected pre-m206 percentile result in his December 6 email |
| Pre-m206 production | Basic | 586/600 (97.7%) | Recorded in the earlier analysis summary; raw replicate output not recovered |
| m206 | Percentile | 567/600 (94.5%) | Recorded in the December 6 m206 run summary; raw replicate output and complete run manifest not recovered |
| m206 | Basic | 578/600 (96.3%) | Recorded in the December 6 m206 run summary; raw replicate output and complete run manifest not recovered |

The m206 run summary also recorded mean point estimate 1.00405 against target 1.0 (bias +0.00405), RMSE 0.01220, and mean percentile-interval width 0.04794. The earlier pre-m206 summary recorded a mean estimate around 1.00461.

The percentile coverage rises descriptively from 83.7% to 94.5% (+10.8 percentage points). This is encouraging evidence that m206 may have addressed the earlier unequal-frailty undercoverage. It is **not yet a paired comparison or a fully reproduced validation result**: the raw data, seed derivation, exact run manifests, and replicate-level endpoints have not been recovered, so exact seed identity and pairedness are unverified. The basic-interval figures are also prior analysis summaries, not independently reconstructed from raw rows.

This positive-frailty result does not cancel the separate zero-boundary concern. The 0/4 suite still reports 90.7% anchored and 92.3% unanchored coverage, with 276/600 zero-boundary hits. The two results describe different parameter regimes and must remain separate.

Before using this comparison as a definitive m206 improvement claim, recover both versions' raw replicate-level outputs and manifests, verify the exact DGP and interval formulas, and calculate paired coverage differences if the same outer datasets/seeds were used. If the seed sets differ, report independent coverage estimates and their binomial intervals rather than a paired effect.
