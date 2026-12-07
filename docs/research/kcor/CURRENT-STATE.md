# KCOR research continuation — current state

**Task ID:** KCOR-M206-BOUNDARY-MULTIVERSE-20261206  
**Last updated:** 2026-12-07  
**Working branch:** `chat/kcor-statistical-epistemology-20261204`  
**Promoted author baseline:** `skirsch/KCOR` commit `cd780a1c5df388700f472a22848b3baf7b93bde1` — KCOR v7.7 (m206)  
**Status:** OPEN — source audits finalized, registry validator and GitHub workflow implemented, paired validation planned but not run.

## Owner outcome

Continue the KCOR methodological review, determine whether a multiverse-analysis lane can improve the work, and preserve reproducible findings for later author discussion. Do not send further email or make a public causal claim without the owner's approval. Do not use local laptop storage.

## Completed in this continuation

1. Completed source-linked full-text method audits for Levitt et al. 2023, Wang et al. 2024 and Kowall et al. 2025. Each source was read to exhaustion and passed a 13-domain study-method audit with three explicit claim-capability determinations. Receipts are stored in [study-method-audit-records-20261207.json](study-method-audit-records-20261207.json).
2. Corrected the m206 source audit with the exact opening-calibration formula, fixed shared Gompertz slope, separate opening-calibration and reporting-anchor controls, gamma working-model interpretation, and source-version reconciliation.
3. Created decision registry v0.3 with the promoted v7.7 source hashes, candidate-overlay provenance, corrected validation classifications, new decision nodes and DGP stress scenarios.
4. Created runner contract v0.2 and paired known-truth validation plan v0.1.
5. Implemented `scripts/kcor/validate_registry.py`, unit tests and [.github/workflows/kcor-registry-validation.yml](../../.github/workflows/kcor-registry-validation.yml). The workflow verifies pinned source hashes, candidate overlay integrity, code-function parity, preserved paired results and the known candidate-base materialization block. It does not run simulations.
6. Updated the research README, boundary evidence reconciliation and multiverse design.

## Exact m206 method points

- Weekly risk set: (N_d(t)=N_d(0)-D_d(t-1)), assuming fixed cohort membership and death-only exit.
- Weekly mortality ratio: (MR_{d,t}=D_{d,t}/N_d(t)).
- Weekly integrated-hazard increment: (-log(1-MR_{d,t})).
- Gamma-frailty inversion: (widetilde H_{0,d}(t)=operatorname{expm1}(	heta_d H^{obs}_d(t))/	heta_d), with the zero-variance limit.
- Default shared Gompertz slope: (gamma=0.085) per year ((0.085/52) per week), fixed within a run; cohort-specific (k_d) is recalibrated for each candidate (	heta_d).
- Opening calibration: four accumulating weeks after the two-week stabilization skip; (k_d(	heta)=operatorname{expm1}(	heta H_{open,d})/(	heta F_gamma(4))).
- Reporting anchor: also four accumulating weeks by default, but this is a separate control. With two skipped weeks the effective zero-based anchor index is 5.
- Anchored and unanchored cumulative-hazard contrasts are distinct estimands. The paper explicitly says KCOR is not an ATE/ATT estimator and does not identify counterfactual outcomes.

## Promoted v7.7 versus archived candidate

- Promoted root v7.7 is the default at commit `cd780a1c5df388700f472a22848b3baf7b93bde1`; it includes full-refit person-history intervals.
- The archived m206 candidate overlay is not byte-identical to root v7.7. Its `KCOR.py` still carries the `v7.6` version label, while its manifest identifies the m206 candidate.
- Five checked core functions are identical between candidate and root: `hazard_from_mr`, `invert_gamma_frailty`, `fit_theta0_gompertz`, `_set_kcor_reference` and `get_gompertz_theta_fit_config`. The `kcor_early_fit.py` file is byte-identical. The optional `kcor_survivor.py` module differs.
- The m206 manifest lists 116 overlay files. The manifest and key code files were checked manually; the GitHub Actions validator is designed to hash-check all 116. Full overlay integrity remains pending that CI run. The inherited m185 base is described only as “PR6 pre-refresh root” and has no source commit SHA. Several inherited files differ from the current root, so the archived candidate materializer is not reproducible from the current public checkout.
- The 240-dataset paired replay records the candidate `KCOR.py` hash and matching early fitter, but its `bootstrap_reporting.py` hash does not match the promoted root reporter and the v7.6 comparator hash is absent. It remains targeted paired evidence, not a fully reproducible root v7.7 validation.

## Corrected validation record

| Evidence | Result | Status |
|---|---:|---|
| Pre-m206 unequal-frailty 600-run | 502/600 percentile; 586/600 basic | Archived pre-m206 baseline |
| m206 S8 | 96/100, 199 draws | Reuses m204 no-wave datasets; candidate/manual bootstrap, not root v7.7 full-refit |
| m206 paired null replay | 233/240 vs 29/240 on same datasets | Strong targeted paired result; incomplete bootstrap/comparator provenance |
| m206 seven-week sensitivity | 113/120 vs 12/120 | Reuses primary datasets |
| Round 9 | 109/120 anchored; 104/120 unanchored | Targeted run; holdout status unknown |
| Previously reported 0/4 boundary suite | 544/600 anchored; 554/600 unanchored; 276/600 zero hits | Summary-only; raw rows and complete manifest not recovered |
| Promoted root v7.7 | Source pinned and hashed | No fresh known-truth holdout run yet |

Corrections: 567/600 belongs to a separate pre-m206 post-quiet-decrease scenario, not m206. The 578/600 basic figure was not located; the pre-m206 unequal-large basic result is 586/600.

## Multiverse and paired-validation status

- The multiverse is a defensibility-first, estimand-stratified robustness map, not a vote or a probability distribution over truth.
- Analysis-specification variation is separate from DGP stress tests. Shared assumptions can create common-mode bias even when every pipeline agrees.
- The paired plan compares promoted root v7.7 with pinned v7.6 on identical outer datasets, with separate anchored/unanchored targets, full provenance, all failures retained and deterministic seed manifests.
- Planned scale: smoke 3×10, development 30×99, confirmatory 600×999, with deterministic shards if needed.
- Primary DGPs include equal and unequal gamma nulls, reciprocal zero-boundary cases, near-zero frailty, non-gamma frailty, baseline misspecification, post-anchor effects, time-varying selection, non-death exits and a zero-gap positive-frailty regression case.
- The paired plan is **not run**. No new simulation was executed in this continuation.

## Current GitHub artifacts

- [Research dossier](README.md)
- [m206 source, estimand and validation audit](m206-source-and-validation-audit-20261207.md)
- [Validated study-method audit receipts](study-method-audit-records-20261207.json)
- [Boundary and coverage evidence reconciliation](m206-boundary-validation-20261206.md)
- [Multiverse design](multiverse-analysis-kcor-m206-20261206.md)
- [Decision registry v0.3](multiverse/decision-registry-v0.3.json)
- [Runner contract v0.2](multiverse/runner-contract-v0.2.json)
- [Paired validation plan v0.1](paired-validation-plan-v0.1.json)
- [Registry validator](../../scripts/kcor/validate_registry.py)
- [GitHub Actions workflow](../../.github/workflows/kcor-registry-validation.yml)

## Next actions

1. Run and inspect the GitHub Actions registry/source-provenance check; fix any schema or source-hash mismatch.
2. Recover the exact PR6 pre-refresh base commit or document that the archived candidate materializer cannot be reproduced; do not guess the base.
3. Recover the 0/4 600-run raw rows, generator and seed manifest, or replace it with the clearly labelled new v7.7 boundary design in the paired plan.
4. Obtain independent statistical review of the v7.7 estimand, fixed Gompertz slope, gamma working model, risk-set assumptions and interval procedure.
5. Freeze the registry, seed schedule and paired method universe.
6. Run smoke, development and then confirmatory validation on GitHub-hosted infrastructure only.
7. Reproduce the manuscript's Nelson–Aalen sensitivity with code and replicate-level output.

## Nonclaims

- No new simulation was run in this continuation.
- The promoted root v7.7 pipeline has not yet been validated on a fresh confirmatory holdout.
- The 240-dataset paired replay is not fully reproducible from the current public source hashes.
- The 0/4 600-replicate boundary summary remains unverified.
- No conclusion about any real-world vaccine effect follows from these synthetic method tests.
