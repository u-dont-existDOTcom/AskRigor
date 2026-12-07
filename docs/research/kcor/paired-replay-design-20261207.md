# Paired m206 replay on the frozen pre-m206 600-dataset archive

**Date:** 2026-12-07  
**Status:** Design frozen for implementation; replay not yet executed.  
**Execution location:** GitHub-hosted Actions runner only. Do not use the user's laptop or local persistent storage.

## 1. Why this replay is the next priority

Steve Kirsch's December 6 response recommended applying the full refit/bootstrap pipeline to the frozen independent datasets, preserving the generating target, settings, diagnostic rules and failure reporting.

The pre-m206 archive is now located. It contains the original simulated population histories, per-replicate metadata, pre-m206 replicate outputs and a completion audit. This means the next comparison does not need to regenerate the old populations.

This is a **paired historical reanalysis**, not a fresh independent holdout: the 600 datasets were already used in the pre-m206 validation. A new untouched holdout must remain a separate later stage.

## 2. Frozen source data

Pinned source repository: `skirsch/KCOR`  
Pinned source commit: `cd780a1c5df388700f472a22848b3baf7b93bde1`

| Artifact | Repository path |
|---|---|
| Raw population-history archive (42,730,127 bytes) | `KCOR critique/objections/1.3/objection3_corrected_validation/final_2026-11-10/datasets.zip` |
| Original design | `KCOR critique/objections/1.3/objection3_corrected_validation/design.json` |
| Original run manifest | `KCOR critique/objections/1.3/objection3_corrected_validation/final_2026-11-10/manifest.json` |
| Original completion audit | `KCOR critique/objections/1.3/objection3_corrected_validation/final_2026-11-10/assessment/completion_audit.json` |
| Pre-m206 replicate results | `KCOR critique/objections/1.3/objection3_corrected_validation/final_2026-11-10/assessment/replicates.csv` |
| Pre-m206 summary | `KCOR critique/objections/1.3/objection3_corrected_validation/final_2026-11-10/assessment/summary.json` |

The archive contains the frozen generated histories for the original scenarios. The assessment CSV has 4,800 rows (600 outer replicates across eight scenarios). The completion audit reports that the original archive, seed replays, summaries and hashes passed its checks.

## 3. Exact target scenario

Run only `unequal_large` for the first paired m206 replay.

| Design field | Frozen value |
|---|---:|
| Outer replicates | 600 |
| Total population per replicate | 1,000,000 |
| Arm weights | 0.5 / 0.5 |
| Approximate population per arm | 500,000 |
| Frailty variances | 4 and 0.5 |
| Baseline rate | 0.001 per week |
| Follow-up | 100 weeks |
| Target week | 52 |
| Quiet window | Weeks 6–40 |
| Stabilization skip | 2 weeks |
| Reference | Four accumulating weeks; zero-based effective index 5 |
| Bootstrap draws per outer replicate | 999 |
| Seed namespace | 942107 |
| Scenario index | 2 (`unequal_large`) |
| Bootstrap RNG seed components | `[942107, 2, repetition, 1]` |

The design's `n=1,000,000` is **total across both arms**, not one million per arm. The 50/50 arm weights imply approximately 500,000 people per cohort. This corrects the imprecise “one million per cohort” wording in earlier notes.

The original scenario has no injected treatment effect. Its target is 1 for the depletion-neutralized cumulative-hazard ratio. The `effect_window` field in the shared design applies to other scenarios; it is not an effect injection in `unequal_large`.

## 4. Verified pre-m206 baseline

The raw `m185` replicate archive gives:

| Interval | Covered | Coverage |
|---|---:|---:|
| Percentile | 502/600 | 83.67% |
| Basic | 586/600 | 97.67% |

All 600 outer point estimates were accepted under the original gate; the archived summary reports no bootstrap fit failures for this scenario.

A separate scenario, `post_quiet_decrease`, has target approximately 0.9513513 and gives **567/600 percentile** and **588/600 basic** coverage. This is the source of the numerical 567/600 collision. It is not an m206 result and must not be relabeled as one. No verified m206 567/600 or 578/600 positive-frailty null result is currently available.

## 5. m206 implementation to replay

Use the m206 source at the pinned commit:

- `KCOR critique/iterative review/candidates/m206/overlay/code/KCOR.py`
- `KCOR critique/iterative review/candidates/m206/overlay/code/kcor_early_fit.py`

The m206 pipeline uses early baseline calibration and quiet-window frailty fitting. Its source defaults include `gamma_per_year=0.085`, `k_anchor_weeks=4`, and a `theta0_max=500` degenerate-fit guard unless a pinned dataset configuration overrides them. The paired-run manifest must record the resolved values rather than assuming they match the pre-m206 configuration (which used a ceiling of 100).

For each arm and each original/bootstrap population:

1. Reconstruct weekly deaths and beginning-of-week risk sets from the archived count array.
2. Compute weekly observed hazards and apply the two-week stabilization skip.
3. Use the same four-week opening calibration and the frozen quiet window (weeks 6–40).
4. Refit the m206 frailty parameter with `fit_theta0_gompertz`, passing both `deaths_arr` and `risk_arr`, and with the optional NPH/wave correction disabled.
5. Apply the m206 degenerate-fit guard exactly as the production path does; retain the diagnostic flags and fit failures.
6. Invert the observed cumulative hazard using the fitted gamma-frailty parameter.
7. Calculate both estimands separately at week 52:
   - Unanchored: `K_U(52) = H0_tilde_num(52) / H0_tilde_den(52)`
   - Anchored: `K_A(52;5) = K_U(52) / K_U(5)`
8. Refit every bootstrap resample. Do not reuse pre-m206 fitted parameters or intervals.

Use the same bootstrap seed components `[942107, 2, repetition, 1]` for a paired comparison of resampling noise. Preserve the archived outer populations; do not regenerate them.

## 6. Required outputs

For every outer replicate, preserve:

- original-data point estimate for both unanchored and anchored KCOR;
- 999 bootstrap estimates for both estimands, or a lossless compressed representation;
- percentile and basic intervals;
- number of finite bootstrap estimates and bootstrap fit failures;
- per-arm fitted `k` and `theta`, fit status, residual metrics and every diagnostic flag;
- acceptance status under the m206 production diagnostic gate;
- outer-replicate ID, seed components, and SHA-256 of the input count array.

The aggregate report must show:

- coverage across all 600 outer replicates (primary);
- accepted-only coverage (secondary, never substituted for all-replicate coverage);
- percentile and basic intervals for both estimands;
- Wilson intervals for Monte Carlo coverage;
- mean error, RMSE, mean interval width and interval-width distribution;
- paired per-replicate differences from the archived pre-m206 point estimates and interval widths;
- all failures, unavailable fits and zero-boundary fits.

Do not silently drop failed or unavailable replicates from the primary denominator.

## 7. GitHub-hosted execution plan

Implement as a manual-dispatch GitHub Actions workflow with:

- source checkout pinned to `skirsch/KCOR@cd780a1c5df388700f472a22848b3baf7b93bde1`;
- 10 deterministic shards of 60 outer replicates;
- a small push-triggered smoke test (two outer replicates, five bootstrap draws);
- exact dependency versions recorded in the manifest;
- per-shard CSV/NPZ outputs and SHA-256 checksums;
- an aggregation job that verifies exactly 600 unique outer replicate IDs and 999 draws per estimand per replicate;
- a commit of the final manifest, replicate results, compressed draws and summary back to this AskRigor branch.

No laptop worktree, local cache or local persistent storage is part of this workflow.

## 8. Interpretation boundary

This replay answers: **How does the pinned m206 full-refit pipeline behave on the exact frozen populations used in the pre-m206 unequal-frailty benchmark?**

It does not answer: whether m206 generalizes to untouched populations, whether the gamma-frailty assumptions are true in real vaccine cohorts, or whether KCOR identifies a causal vaccine effect. A fresh holdout must be generated only after the m206 code, diagnostic gate and specification universe are frozen.
