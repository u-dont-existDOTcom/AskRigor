# KCOR research continuation — current state

**Task ID:** KCOR-M206-BOUNDARY-MULTIVERSE-20261206  
**Last updated:** 2026-12-06  
**Working branch:** `chat/kcor-statistical-epistemology-20261204`  
**Prior branch head before checkpoint commit:** `220cd3ab70c23988affc80378ca3e706490c294b`  
**Initial checkpoint commit:** `334db1894cc474a647e14901382140e74b33cbb2`  
**Author baseline:** `skirsch/KCOR` commit `cd780a1c5df388700f472a22848b3baf7b93bde1` (m206 / KCOR 7.7)  
**Status:** OPEN — research design advanced; independent validation artifacts still incomplete.

## Owner outcome

Continue the KCOR methodological review, determine whether a multiverse-analysis lane can improve the work, and preserve reproducible findings for a later author discussion. Do not send further email or make a public causal claim without the owner's approval.

## Current findings

1. m206's full-refit person-history bootstrap is a substantial improvement over the pre-m206 analytical interval procedure in the reported unequal-frailty benchmark.
2. The 4/0.5 summary comparison is encouraging: pre-m206 percentile coverage 502/600 (83.7%) versus m206 percentile 567/600 (94.5%); m206 basic interval 578/600 (96.3%). Raw replicate outputs, exact seeds, and the complete manifests have not been recovered, so this is not yet a reproducible paired comparison.
3. The separate 0/4 boundary suite reports 544/600 anchored and 554/600 unanchored coverage, with 276/600 zero-boundary hits. Other near-zero scenarios also show undercoverage in some estimands. These are summary-only until the full run manifest and replicate-level rows are restored.
4. The candidate S8 result (96/100) reuses the 100 original no-wave datasets from m204. The Round 9 result (109/120 anchored; 104/120 unanchored) is a separate targeted experiment, but its independence from all m206 development decisions is not established.
5. The 240-dataset Joel replay (233/240 four-week; 113/120 seven-week) is a targeted regression/replay set. It should not be called an untouched holdout unless its separation from m206 development is documented.
6. A multiverse lane is useful if it separates estimands, analysis specifications, causal assumptions, data-generating scenarios, and analyst/prompt variation. It must not pool different estimands or treat model frequencies as probabilities of truth.
7. No executable multiverse runner exists yet. The multiverse work is a documented proposal plus a draft decision registry, not a shipped feature.

## Current GitHub artifacts

- [KCOR research dossier](README.md)
- [m206 boundary validation](m206-boundary-validation-20261206.md)
- [KCOR multiverse analysis design](multiverse-analysis-kcor-m206-20261206.md)
- [Draft machine-readable decision registry](multiverse/decision-registry-v0.1.json)

The registry is deliberately marked DRAFT_UNREVIEWED_NOT_EXECUTABLE. It contains 3 estimand families, 11 candidate decision nodes, 9 DGP scenarios, compatibility rules, metrics, validation stages, and an AI-analyst discovery protocol. Exact estimand formulas and all candidate classifications remain open.

## Next actions

1. Recover the original pre-m206 and m206 600-replicate raw rows, exact generating equations, seed derivation, bootstrap algorithm, and run manifests from GitHub or a new GitHub-hosted reproducible run. Do not use the owner's laptop storage.
2. Transcribe the exact anchored and unanchored estimand formulas from the pinned m206 source and manuscript.
3. Independently review the draft decision registry; classify options by defensibility and E/N/U only after the target and rationale are explicit.
4. Build a small deterministic runner around the pinned m206 implementation only after the registry is reviewed. Keep DGP scenarios separate from analytical decision nodes.
5. Freeze a finite validation universe and fresh outer simulation seeds after development decisions are complete. Report all failures and unconditional coverage; accepted-only summaries are secondary.
6. Keep empirical Czech sensitivity, known-truth simulation calibration, causal-graph assumptions, and AI analyst variability in separate result panels.
7. Prepare an author-facing reproducibility package only after raw outputs and manifests are verifiable. No email has been sent from this continuation.

## Nonclaims

- No new KCOR simulation was executed in this continuation.
- No raw 600-replicate data were recovered.
- No independent external review has been completed.
- No conclusion about any actual vaccine effect follows from these synthetic method tests.
