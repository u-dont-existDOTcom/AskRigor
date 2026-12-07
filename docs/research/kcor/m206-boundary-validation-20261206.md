# KCOR m206 — boundary and coverage evidence reconciliation

**Date:** 2026-12-07  
**Status:** Mixed provenance. Several raw simulation artifacts are available; the previously reported 0/4 600-replicate boundary summary remains unverified.

## 1. Pre-m206 unequal-frailty 600-run baseline

The author's archived `objection3_corrected_validation/final_2026-11-10` run contains the `unequal_large` scenario:

- Population: 1,000,000 per cohort.
- Gamma frailty variances: 4 and 0.5.
- Outer simulations: 600.
- Bootstrap draws: 999.
- Seed namespace: 942107.
- Quiet window: weeks 6–40.
- Target week: 52.
- Effect window: weeks 44–51.
- Implementation: fixed-rate pre-m206 estimator.
- Production revision: `ab5baf07`, which includes the Monte Carlo sample-clock correction.

Reported coverage:

| Interval | Coverage |
|---|---:|
| Percentile | 502/600 (83.7%) |
| Basic | 586/600 (97.7%) |

This is a pre-m206 baseline, not an m206 result. Its DGP and quiet-window configuration differ from the m206 S8 validation, so the percentages are not a paired comparison.

## 2. m206 S8/current validation

The pinned m206 candidate's `overlay/analysis/current_validation` reports 96/100 coverage (96.0%), with a Wilson 95% interval of 90.1–98.9%.

- Population: 1,000,000 per cohort.
- Frailty variances: 4 and 0.5.
- Outer simulations: 100.
- Bootstrap draws: 199.
- Seed: 20261124.
- Stabilization skip: two weeks.
- Quiet windows: 2–26 and 35–52.

The current-validation README explicitly says S8 reuses the original 100 no-wave datasets from m204. Therefore this is a replay, not an untouched independent holdout. It is encouraging but should not be presented as confirmatory external validation.

## 3. m206 paired four-week null replay

The archived `m206 results/null-replicates.csv` contains 240 simulated datasets (120 gamma and 120 heterogeneous scenarios), with m206 and v7.6 evaluated on the same inputs.

| Comparison | m206 | v7.6 |
|---|---:|---:|
| Four-week, all 240 datasets | 233/240 (97.1%) | 29/240 (12.1%) |
| Four-week, 208 v7.6-accepted datasets | 203/208 (97.6%) | 27/208 (13.0%) |
| Seven-week sensitivity, 120 reused datasets | 113/120 (94.2%) | 12/120 (10.0%) |

The four-week paired coverage indicators were:

| Paired outcome | Datasets |
|---|---:|
| Both covered | 29 |
| m206 covered, v7.6 missed | 204 |
| v7.6 covered, m206 missed | 0 |
| Neither covered | 7 |

This is a strong targeted paired result under the simulated null conditions. It is not an untouched confirmatory holdout: the available provenance does not document that these outcomes were hidden from every m206 development decision. The seven-week result reuses the same 120 datasets and must not be counted as another independent replication.

## 4. Round 9 targeted run

Round 9 reports 109/120 anchored and 104/120 unanchored coverage with 999 bootstrap draws in a smaller-cohort design. It is useful targeted evidence, but its independence from all m206 development decisions is not established. Keep it separate from the 240-replicate paired replay and the S8 replay.

## 5. Previously reported zero-versus-positive boundary result

Earlier working notes reported a 600-replicate (	heta=0) versus (	heta=4) boundary case with:

- 544/600 anchored coverage;
- 554/600 unanchored coverage;
- 276/600 zero-boundary hits.

The raw replicate rows, generator, seed derivation, exact configuration and complete run manifest have not been located in the pinned author repository or the current research branch. These figures remain **summary-only and unverified**. Do not use them as a reproducible m206 result until the underlying artifact is recovered or the exact registered design is rerun.

## 6. Corrections to earlier summaries

- 567/600 is the pre-m206 `post_quiet_decrease` scenario, not m206.
- 578/600 was not found. The archived pre-m206 `unequal_large` basic result is 586/600.
- The m206 S8 result is 96/100 and reuses m204 datasets.
- The m206 paired null result is 233/240 versus 29/240 on the same data, with accepted-subset coverage 203/208 versus 27/208.
- No new simulation was run while preparing this reconciliation.

## 7. Next validation requirements

1. Recover the raw 0/4 boundary data and complete manifest or rerun the exact registered DGP on GitHub-hosted infrastructure.
2. Freeze the m206 code, estimand and decision registry before generating fresh holdout seeds.
3. Use sufficient outer replicates for precise coverage estimates and preserve all fit failures, boundary hits, residual flags and unavailable intervals.
4. Reproduce the manuscript's Nelson–Aalen sensitivity with code and replicate-level outputs.
5. Report S8, Round 9, the 240-replicate paired replay and any new holdout as separate evidence strata.
