# KCOR research continuation — current state

**Task ID:** KCOR-M206-BOUNDARY-MULTIVERSE-20261206  
**Last updated:** 2026-12-07  
**Working branch:** `chat/kcor-statistical-epistemology-20261204`  
**Author baseline:** `skirsch/KCOR` commit `cd780a1c5df388700f472a22848b3baf7b93bde1` (m206 candidate / KCOR 7.7)  
**Status:** OPEN — source audit and multiverse design advanced; untouched validation and boundary recovery remain open.

## Owner outcome

Continue the KCOR methodological review, determine whether a multiverse-analysis lane can improve the work, and preserve reproducible findings for later author discussion. Do not send further email or make a public causal claim without the owner's approval.

## Critical source-level findings

1. The m206 paper's formal estimand is a **descriptive, depletion-neutralized cumulative cohort contrast**, not a causal ATE/ATT or counterfactual survival effect.
2. The current m206 source uses a weekly risk-set denominator: weekly deaths divided by the cohort still at risk at the start of the week. It then forms a discrete-time cumulative hazard and applies a gamma-frailty inversion.
3. The method assumes a fixed cohort and no loss to follow-up other than death. Non-death exits, migration, censoring and informative loss remain important stress cases.
4. Anchoring divides the unanchored cumulative-hazard ratio by its value at the configured reference week. With four accumulating weeks and a two-week stabilization skip, the effective zero-based reference index is 5.
5. The paper says a Nelson–Aalen increment sensitivity produced unchanged trajectories. A standalone script, manifest and replicate-level output for that sensitivity have not yet been located.
6. The m206 candidate code includes `mc_id` in its Monte Carlo time-grouping keys. Open PR #4 fixes a related issue in the main production workflow; the m206 candidate path appears to contain the sample-aware grouping, but production integration of PR #4 remains open.

## Corrected validation record

- **Pre-m206 600-run unequal-frailty baseline:** 502/600 percentile coverage (83.7%) and 586/600 basic coverage (97.7%). This is the fixed-rate pre-m206 implementation, not m206. The run used 1,000,000 per cohort, gamma variances 4 and 0.5, 999 bootstrap draws, seed namespace 942107, quiet window 6–40, target week 52, and effect window 44–51. Its manifest records the sample-clock correction revision `ab5baf07`.
- **m206 S8/current validation:** 96/100 coverage (96.0%), Wilson 95% interval 90.1–98.9%. It used 199 bootstrap draws and seed 20261124. The README explicitly says S8 reuses the original 100 no-wave datasets from m204; this is a replay, not an untouched holdout.
- **m206 four-week paired null replay:** 233/240 m206 intervals covered the null versus 29/240 v7.6 intervals on the same simulated datasets. Among the 208 v7.6-accepted datasets, m206 covered 203/208 and v7.6 27/208. Paired discordances: 204 m206-only, zero v7.6-only, 29 both, seven neither. This is strong targeted paired evidence, but the development/selection history is not sufficiently documented to call it an untouched confirmatory holdout.
- **m206 seven-week sensitivity:** 113/120 versus 12/120; it reuses the same 120 datasets as the primary subset and is not an independent replication.
- **Round 9:** 109/120 anchored and 104/120 unanchored; useful targeted evidence, but its independence from all m206 development decisions is not established.
- **Previously reported 0/4 boundary summary:** earlier notes reported 544/600 anchored, 554/600 unanchored and 276/600 zero-boundary hits. Raw replicate rows and a complete run manifest have not been located in the pinned author repository or current research branch. Keep this as an unverified summary until recovered or rerun.
- **Correction:** 567/600 belongs to a separate pre-m206 post-quiet-decrease scenario, not m206. 578/600 was not located; the pre-m206 unequal-frailty basic result is 586/600.

## Independent review status

- Public critiques include Paul Fischer's Substack comment-thread critique and a public Kirsch-authored account of the Saar Wilf debate. Neither is a peer-reviewed independent validation. The current m206 source resolves one version-specific point in the Fischer debate (the risk-set denominator is explicit), but causal identification and the no-non-death-loss assumption remain separate questions.
- The repository's PR #5 and PR #6 are contributor critique/revision work; no external review approvals or review comments are recorded. PR #4, the sample-clock fix, remains open.
- The repository contains separate reviewer artifacts (an epidemiologist review DOCX and an Risch review PDF); their contents have not yet been audited and they are not counted as reproducible validation.
- Targeted PubMed/Europe PMC and public-repository searches did not locate a peer-reviewed independent KCOR validation. This is a bounded search result, not proof of absence.

## Current GitHub artifacts

- [KCOR research dossier](README.md)
- [m206 boundary validation](m206-boundary-validation-20261206.md)
- [KCOR multiverse analysis design](multiverse-analysis-kcor-m206-20261206.md)
- [m206 source, estimand and validation audit](m206-source-and-validation-audit-20261207.md)
- [Draft machine-readable decision registry v0.1](multiverse/decision-registry-v0.1.json)
- [Draft machine-readable decision registry v0.2](multiverse/decision-registry-v0.2.json)

The [GitHub-hosted runner contract](multiverse/runner-contract-v0.1.json) now defines immutable source/estimand/pipeline/DGP/bootstrap/run records and aggregation invariants. It is a contract only; no runner has been implemented.

The v0.1 registry is retained as the initial design snapshot. The v0.2 registry adds the exact m206 estimand, risk-set/exit assumptions, hazard-increment choices, opening calibration, optional NPH module and corrected validation provenance. Both are explicitly `DRAFT_UNREVIEWED_NOT_EXECUTABLE`. The next revision should add the exact m206 estimand, risk-set and exit assumptions, hazard-increment choice, optional NPH module, and corrected validation provenance.

## Next actions

1. Recover the raw 0/4 boundary experiment and its exact generator, seeds, code hashes and replicate-level outputs. If it cannot be recovered, rerun that exact registered design on a GitHub-hosted runner.
2. Reproduce the paper's Nelson–Aalen sensitivity with a script, manifest and replicate-level comparison.
3. Freeze the m206 estimand and decision-node registry before new validation.
4. Generate fresh outer datasets and seeds not used for m204, m205, m206 or prior tuning. Preserve all failures and boundary hits.
5. Obtain independent statistical review of risk-set construction, frailty, quiet-window validity and causal-identification assumptions.
6. Keep empirical Czech-data sensitivity, known-truth simulation calibration, and causal claims in separate reporting lanes.

## Nonclaims

- No new KCOR simulation was executed in this continuation.
- No raw 0/4 600-replicate boundary data were recovered.
- The m206 96/100 S8 result is not an untouched holdout.
- The 240-replicate paired comparison is not a confirmatory holdout without method-selection provenance.
- No conclusion about an actual vaccine effect follows from these synthetic method tests.


## 2026-12-07 continuation update

### Completed in this continuation

- Transcribed the m206 paper and implementation formulas: unanchored and anchored KCOR, gamma-frailty inversion, early rate calibration, quiet-window objective, gap-offset formula and effective anchor-index arithmetic.
- Created decision registry v0.3 with source-transcribed estimands, explicit code-column mapping, corrected validation provenance and the three audited methodological analogies.
- Completed source-linked 13-domain study-method audits for Levitt et al. (2023), Wang et al. (2024) and Kowall et al. (2025). All three full texts were read to exhaustion and their audit validators accepted the structured audits; protocol/analysis-plan status remains unresolved where the articles do not establish it.
- Recovered the pre-m206 600-dataset input archive: `datasets.zip` (42,730,127 bytes), manifest, completion audit, replicate-level CSV and summary. The frozen `unequal_large` design has n=1,000,000 total with 50/50 arm weights (approximately 500,000 per cohort), not one million per cohort. Its pre-m206 coverage is 502/600 percentile and 586/600 basic.
- Resolved the 567/600 provenance collision. It belongs to the pre-m206 `post_quiet_decrease` scenario (truth approximately 0.9513513; 567/600 percentile and 588/600 basic), not an m206 positive-frailty null run. The old m206 attribution is withdrawn; 578/600 is not located.
- Prepared the GitHub-hosted paired replay specification for running m206 full-refit bootstrap on the exact frozen pre-m206 `unequal_large` populations.

### New artifacts

- [m206 source and validation audit](m206-source-and-validation-audit-20261207.md)
- [Paired m206 replay design](paired-replay-design-20261207.md)
- [Decision registry v0.3](multiverse/decision-registry-v0.3.json)
- [Structured method-analogy audits](multiverse/method-analogy-audits-20261207.json)
- [Readable method-analogy audit report](multiverse/method-analogy-audits-20261207.md)
- [KCOR multiverse analysis](multiverse-analysis-kcor-m206-20261206.md)

### Remaining work

1. Implement and smoke-test the GitHub Actions adapter, then run the paired m206 full-refit bootstrap on the frozen 600 `unequal_large` populations. This is a historical paired reanalysis, not a fresh holdout.
2. Recover or rerun the separate zero-versus-positive-frailty 600-dataset boundary experiment; its 544/600 anchored, 554/600 unanchored and 276/600 zero-boundary-hit figures remain summary-only without raw rows and a run manifest.
3. Reproduce the Nelson–Aalen increment sensitivity using pinned code, manifest and replicate-level outputs.
4. Freeze the estimand/specification registry and then create a genuinely untouched holdout for independent validation.
5. Obtain independent statistical review of the estimator, diagnostic gates and multiverse design.

**No new KCOR simulation was executed in this continuation.** All new numerical corrections above come from archived source files and validated summaries; the paired replay remains pending.
