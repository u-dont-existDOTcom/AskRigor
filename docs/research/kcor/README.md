# KCOR and statistical epistemology — research dossier

Date: 2026-12-04. Status: AI-assisted exploratory methodological investigation, not independently or supervisor reviewed. No publication-approved author response recorded. All benchmark populations are synthetic; no real patient data, private messages or personal identifiers are included. Conclusions concern estimators under the specified designs, not whether any particular vaccination was beneficial or harmful.

## Source and scope

- Author source pinned at [13fea2f962ef7da41b299e45a5c0c58c472f0c31](https://github.com/skirsch/KCOR/tree/13fea2f962ef7da41b299e45a5c0c58c472f0c31). The production estimator code/KCOR.py was executed unchanged (SHA-256 3d9e0320739baa3d11b1058e8b134335f7edcd9a0d7df6ec22234c2abf1f49ef).
- See author [simulation generator](https://github.com/skirsch/KCOR/blob/13fea2f962ef7da41b299e45a5c0c58c472f0c31/test/sim_grid/code/generate_sim_grid.py), [coverage script](https://github.com/skirsch/KCOR/blob/13fea2f962ef7da41b299e45a5c0c58c472f0c31/test/sim_grid/code/compute_bootstrap_coverage.py), and [coverage replicate output](https://github.com/skirsch/KCOR/blob/13fea2f962ef7da41b299e45a5c0c58c472f0c31/test/sim_grid/out/bootstrap_coverage_replicates.csv).
- The technical method's descriptive, baseline-normalized contrast must be distinguished from causal interpretations of mortality patterns. A counterexample to causal interpretation does not necessarily refute the intended descriptive calculation.
- Public discussion: [article and comments](https://kirschsubstack.com/p/czech-data-clearly-shows-covid-vaccines/comments). Fixed cohort membership is distinct from a changing living risk set. The author identified a real indexing problem in an earlier critique; that correction does not resolve changing health selection. Do not infer motives from the dispute.

## Main result: repeated randomized null tests

240 independently generated datasets, 120 per mortality generator. Each has two arms of 120,000 people with identical event-time probabilities, sampled independently, and 156 weeks of follow-up. The independently known null is 1. The production standard analytic confidence interval was evaluated at the final week. Four-week normalization was primary; seven-week sensitivity reused 120 datasets. Accepted runs had both dose-fit statuses OK, no non-OK status or quality flag, and finite bounds, as declared in coverage/plan.json.

| Generator | Generated | Accepted | Accepted intervals containing 1 | Entirely above 1 | Entirely below 1 | Direct risk-ratio intervals containing 1 (all) |
|---|---:|---:|---:|---:|---:|---:|
| Gamma frailty | 120 | 107 | 21 | 48 | 38 | 112 |
| Heterogeneous health | 120 | 101 | 6 | 52 | 43 | 114 |
| Total | 240 | 208 | 27 | 100 | 81 | 226 |

Accepted coverage: 13.0%; 181/208 (87.0%) exclude the null, in both directions. Across all 240 printed intervals, 29 contain the null. Ordinary death-risk-ratio intervals contain the shared null 226/240 (94.2%), or 197/208 (94.7%) in the matched accepted subset. Under non-null alternatives the metrics need not estimate the same quantity. Seven-week accepted coverage: 8/54 and 4/51, respectively. 32/240 primary and 15/120 sensitivity runs were not accepted. This is a test of standard workbook intervals, **not** of fully refitted bootstrap intervals or of every KCOR mode.

The interval formula's treatment of baseline and fitted-frailty uncertainty is a plausible explanation; it has not been isolated experimentally. A bootstrap can address some variance problems, but cannot in itself identify a causal effect.

## Earlier stages

1. Independent core-equation reconstruction: 200 samples per scenario in 11 cases (300,000 people per arm, 260 weeks), testing frailty and selection. Correctly modeled gamma frailty was a useful case. A constant harmful or beneficial proportional effect could be normalized away by construction. This phase used a reimplementation, not the official executable.
2. Production stress tests: 11 scenarios in each of two quiet-window configurations plus two higher-precision checks. Under one window (2021-30 through 2022-24, skip 2, anchor 7), representative final results include: equal null 1.000, unequal gamma-frailty null 1.028, lognormal/gamma null 1.096, immediate harm 0.997, immediate benefit 1.004, delayed harm 1.294, delayed benefit 0.742. A null in which an unrelated early health advantage disappeared gave 1.741 (nominal interval 1.727–1.756; both fit statuses OK, no overall flag). Early-only effect cases were flagged. In the second configuration, even the equal null was flagged; extra precision did not resolve this. This establishes configuration sensitivity, not universal invalidity of multiple quiet windows.
3. Observational stress tests: 14 scenarios, 240,000 people, 156 weeks, plus 24 stochastic production runs (38 official production runs in total). Hidden changing selection can give a false benefit (0.612 under one null); slow unrelated recovery a false harm (1.171); a later shock a false harm (1.132). Under a delayed causal benefit, the anchored target was 0.816 and the official estimate 0.663; under delayed harm, 1.246 and 1.431. A conventional Cox comparator with relevant covariates and correct functional form can do well when the required information exists; crude and incomplete adjustment fail in some scenarios. An oracle model using hidden true variables is not generally available in real-world data. The 3,360 Cox fits used 80 repetitions and three specifications per scenario; they cannot establish general superiority, especially across different estimands. One of 24 stochastic input hashes disagreed and was excluded from paired comparisons. The production results and input generators are preserved here. The full core reconstruction and Cox comparator artifacts were separately retained in the original experiment packages; they are not asserted to be part of this Git snapshot.

## Author bootstrap coverage review

The committed April 2026 output contains 500 repetitions with 200 bootstrap draws per scenario. In four scenarios the original data generator computes expected deaths deterministically rather than generating independently random original samples. Each has only one distinct original estimate across 500 rows and reports 100% coverage. The non-gamma scenario has 500 distinct original estimates and reports 25.4% coverage against a reference estimate. The target in the coverage script comes from the same estimator applied to a single reference draw (seed 0), rather than an independently specified causal truth. Thus the deterministic repetitions are useful for assessing resampling behavior on fixed inputs, not repeated-sampling confidence-interval calibration. This does not establish that the author's bootstrap intervals would fail a genuinely independent test; that comparison remains open.

## Related vaccination study

The withdrawn Louisiana preprint (DOI [10.20944/preprints202512.1865.v1](https://doi.org/10.20944/preprints202512.1865.v1)) compares earlier and later deaths within a selected set of decedents (1,225 children). It does not identify the population risk of death by exposure. The reported conditional odds ratio 1.68 must not be reinterpreted as a 68% increase in population mortality risk. See existing Atlas entries [P-1314](https://askrigor.com/atlas/findings/P-1314), [P-1315](https://askrigor.com/atlas/findings/P-1315), [P-1316](https://askrigor.com/atlas/findings/P-1316), [P-1317](https://askrigor.com/atlas/findings/P-1317), [P-1318](https://askrigor.com/atlas/findings/P-1318) (unreviewed at time of archiving). [Withdrawal notice](https://www.preprints.org/manuscript/202512.1865). Methodological criticism is distinct from any conclusion about research misconduct or whether complete removal was warranted.

## Reproduction

The archived files preserve the execution inputs and results of the official production runs. Scripts use the original sandbox paths /tmp/kcor-holdout-20261204 or /work; map those paths to an isolated scratch directory. Place the pinned author checkout in its KCOR subdirectory, use a separate Python virtual environment, and install the recorded dependencies: NumPy 2.5.5, pandas 3.1.2, SciPy 1.18.1, openpyxl 3.1.5, statsmodels 0.15.0 and PyYAML 6.0.4. Copy the matching YAML to the KCOR data/config location expected by each runner. Inspect the run scripts and original plan before execution; do not modify the pinned estimator. Use distinct output names for every run (initial parallel collisions were corrected by using unique filenames). The coverage runner regenerates fixtures and calls the unchanged production implementation, using the recorded seed and two anchors. Summarize with coverage/summarize.py; compare regenerated results with coverage/production_results.csv, direct_risk_ratio.csv and summary.csv. The production and observational subdirectories contain corresponding generators, configurations and outputs. The archive preserves text outputs rather than every generated workbook. Version and configuration changes require separate labeling, not overwriting previous results.

## Epistemological conclusions and next steps

Precision, calibration, causal identification and decision relevance are distinct. Assess trial and observational evidence on the same basis whether it favors benefit or harm; assess overall mortality separately from disease-specific and nonfatal endpoints. Prefer independent validation on frozen methods with known targets and full uncertainty propagation, explicit failure counts and realistic alternate assumptions. Request the author's review of the exact test and offer to reproduce any suggested corrected configuration, including a full-refit bootstrap. Preserve the original archive, any corrections and any author response explicitly authorized for publication. No claim of independent peer review, actual vaccine effect, or universal estimator ranking is made.

## December 6 continuation

- [m206 boundary validation](m206-boundary-validation-20261206.md): preliminary 600-replicate coverage summaries, boundary-hit frequencies, and the missing reproducibility artifacts.
- [KCOR multiverse analysis design](multiverse-analysis-kcor-m206-20261206.md): literature review and proposed estimand-stratified, defensibility-first multiverse architecture, including an AI analyst discovery lane.- [Draft KCOR multiverse decision registry](multiverse/decision-registry-v0.1.json): machine-readable candidate estimands, decision nodes, DGP scenarios, compatibility rules, and open validation gaps. It is explicitly unreviewed and non-executable.- [Current state and next actions](CURRENT-STATE.md): recovery checkpoint for the open m206 boundary and multiverse work.
- [m206 source, estimand and validation audit](m206-source-and-validation-audit-20261207.md): exact risk-set, gamma-frailty, anchoring and fitting formulas; corrected validation provenance; public critique and independent-review status.
- [Draft machine-readable decision registry v0.2](multiverse/decision-registry-v0.2.json): adds exact m206 estimand mapping, risk-set/hazard choices, optional NPH module and corrected validation provenance.
- [KCOR multiverse runner contract v0.1](multiverse/runner-contract-v0.1.json): proposed immutable run-manifest and aggregation contract for a future GitHub-hosted pilot; not yet executable.


## 2026-12-07 continuation artifacts

- [Current state](CURRENT-STATE.md)
- [m206 source and validation audit](m206-source-and-validation-audit-20261207.md)
- [Paired m206 replay design on the frozen pre-m206 600-dataset archive](paired-replay-design-20261207.md)
- [Decision registry v0.3](multiverse/decision-registry-v0.3.json)
- [Structured source-linked method-analogy audits](multiverse/method-analogy-audits-20261207.json)
- [Readable method-analogy audit report](multiverse/method-analogy-audits-20261207.md)
- [KCOR multiverse analysis](multiverse-analysis-kcor-m206-20261206.md)

The source-audited analogies are methodological inputs, not evidence that KCOR is valid. The next simulation is the paired m206 replay on the frozen pre-m206 `unequal_large` populations; it has not yet been run.
