# A disciplined multiverse for KCOR m206

**Date:** 2026-12-06  
**Status:** Research design proposal; not an implemented AskRigor runner, not a validated KCOR result, and not a publication-approved assessment.  
**Parent work:** KCOR 7.7 / m206 review and boundary validation.

## Executive answer

A multiverse-analysis lane is useful for KCOR, but only if it is built as a **defensibility-first, estimand-stratified robustness system**. It should expose which analytical decisions move KCOR's outputs, which assumptions are contested, and which results survive independent known-truth tests.

It should not:
- enumerate arbitrary Cartesian products of every possible setting;
- average estimates that target different populations, time horizons, or estimands;
- interpret the fraction of specifications supporting a result as a probability that the result is true;
- select the most favorable specification;
- substitute a large collection of AI-generated analyses for independent validation;
- turn a descriptive baseline-normalized contrast into a causal effect.

The most useful design combines four distinct components:

1. **A deterministic specification multiverse** for defensible analysis pipelines.
2. **A causal-assumption multiverse** for rival causal graphs and identification assumptions.
3. **An AI/many-analyst discovery lane** that exposes analyst-dependent choices and omissions.
4. **A known-truth simulation lane** that measures bias, calibration, coverage, and failure under independent data-generating processes.

These components must remain distinguishable in both the data model and the final report.

The companion [draft machine-readable decision registry](multiverse/decision-registry-v0.1.json) records candidate estimands, decision nodes, DGP scenarios, compatibility rules, and unresolved classifications. It is deliberately marked unreviewed and non-executable.

## 1. Current KCOR baseline and validation context

- Author repository: [skirsch/KCOR](https://github.com/skirsch/KCOR).
- Current default: [m206 / KCOR 7.7 commit cd780a1](https://github.com/skirsch/KCOR/commit/cd780a1c5df388700f472a22848b3baf7b93bde1), merged from PR #6.
- The default workbook pipeline uses opening-survival calibration, fixed-cohort weekly histories, and full-refit person-history percentile-bootstrap intervals. The documented default is 999 draws, five workers, and seed 33080. See [current executable guide](https://github.com/skirsch/KCOR/blob/cd780a1c5df388700f472a22848b3baf7b93bde1/docs/executables.md).
- The candidate fitter profiles the opening rate for each candidate frailty variance and searches the bounded frailty-variance domain against the designated quiet weeks. See [kcor_early_fit.py](https://github.com/skirsch/KCOR/blob/cd780a1c5df388700f472a22848b3baf7b93bde1/KCOR%20critique/iterative%20review/candidates/m206/overlay/code/kcor_early_fit.py).
- The candidate's S8 result is 96/100 coverage, but S8 reuses the 100 original no-wave datasets from m204. It is a useful development/replay result, not automatically an untouched external validation set.
- Round 9 reports 109/120 anchored and 104/120 unanchored coverage, with true frailty variances 0 and 4, cohort sizes 50,000 and 100,000, and 999 bootstrap resamples. It is a separate targeted experiment; the available record does not establish whether its design was held out from all method-development decisions.
- Joel's m206 replay reports 233/240 four-week and 113/120 seven-week null coverage. The seven-week sensitivity reuses the primary datasets. These are valuable targeted results, but the independent status of the datasets relative to m206's design decisions has not been documented.
- The December 6 600-replicate boundary summaries are preserved separately in [m206 boundary validation](m206-boundary-validation-20261206.md). The raw replicate files and full manifest have not been recovered. Treat those numbers as preliminary summaries until the exact generator, seeds, configuration, and replicate-level outputs are restored.

**Key implication:** m206 has encouraging evidence, but the current record does not yet demonstrate a clean separation between method development, targeted regression testing, and independent validation. A multiverse lane can make that separation explicit.

## 2. What the methodological literature contributes

### Foundational frameworks

- [Steegen et al. (2016), Increasing Transparency Through a Multiverse Analysis](https://www.psychologicalscience.org/journals/perspectives/1745691616658637/): systematically expose analytical choices rather than silently selecting one path.
- Simonsohn, Simmons & Nelson (2020), *Specification Curve Analysis*, Nature Human Behaviour 4, 1208–1214: display estimates across a structured set of specifications and make the decision pattern visible.
- [Del Giudice & Gangestad (2021), A Traveler's Guide to the Multiverse](https://doi.org/10.1177/2515245920954925): distinguish equivalent, nonequivalent, and uncertain analytical decisions; evaluate the choices rather than treating every pipeline as interchangeable.
- [Lundberg, Johnson & Stewart (2021), What Is Your Estimand?](https://doi.org/10.1177/00031224211004187): state the theoretical target, link it to an empirical estimand under explicit identification assumptions, then estimate it. This is essential before comparing pipelines.
- [Short et al. (2026), Multicurious: A Multidisciplinary Guide to Multiverse Analysis](https://doi.org/10.1177/25152459261434881): the most useful current procedural synthesis. It recommends assessing pipeline defensibility first, then equivalence, and documenting valid combinations and decision dependencies rather than mechanically crossing every option.

### The debate over what belongs in the universe

There is a genuine methodological disagreement, not a settled rule that either “few models” or “all models” is always best.

- [Ganslmeier & Vlandas (2025)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12207428/) found extensive model uncertainty across 3.6 billion estimates, with sampling and measurement choices often contributing more variation than control-set choices.
- [Auspurg (2025)](https://pubmed.ncbi.nlm.nih.gov/41115196/) argues that mechanical Cartesian products can include temporally invalid, poorly specified, underpowered, or estimand-incompatible models and thereby exaggerate uncertainty.
- [Ganslmeier & Vlandas's reply (2025)](https://www.pnas.org/doi/full/10.1073/pnas.2523374122) responds that “justified” is itself contested: narrowing the universe can hide legitimate disagreements about measurement, samples, controls, and theory.

The appropriate KCOR resolution is not to choose one side silently. Record each contested assumption, the candidate worlds or pipelines it licenses, the rationale for inclusion/exclusion, and whether it changes the estimand. Keep results conditional on those alternatives rather than burying them in one pooled distribution.

### AI analyst multiverses

Two 2026 papers are directly relevant:

- [Bertran, Fogliato & Wu (2026), Many AI Analysts, One Dataset](https://doi.org/10.1073/pnas.2606495123), PNAS: approximately 5,000 autonomous analyses across three datasets, four LLMs, and five personas. A separate auditor screened all runs; 3,303/4,946 (67%) passed. Even among compliant runs, model and persona affected results. The authors explicitly state that AI-generated analyst paths need not match human analysts' paths and that LLM auditors require further validation.
For KCOR, AI analysts are most useful for **discovering candidate decision nodes and overlooked pipelines**. Their outputs are not votes, independent replications, or probabilities of correctness. A separate deterministic replay and independent statistical review must evaluate each proposed pipeline.

## 3. The proposed KCOR multiverse architecture

### A. Estimand registry — first, not last

Every pipeline must bind to an explicit target record:

- target population and cohort membership;
- exposure/treatment contrast;
- outcome definition;
- time origin and follow-up horizon;
- reference/anchor period;
- scale and mathematical definition of the contrast;
- whether the target is descriptive or causal;
- identification assumptions required for any causal interpretation.

At minimum, keep these target families separate:

1. **Anchored descriptive KCOR:** the baseline-normalized cumulative contrast for a specified reference period, population, and endpoint.
2. **Unanchored descriptive contrast:** the corresponding unanchored cumulative quantity. Do not pool it with the anchored target.
3. **Alternative anchor or horizon targets:** changing the reference period or endpoint changes the target and therefore creates a separate estimand panel.
4. **Causal intervention effects:** these require a separately justified counterfactual estimand and identification assumptions. KCOR's descriptive output, a good fit, or a stable multiverse does not establish those assumptions.

The exact formulas should be transcribed from the current m206 source and manuscript into the registry. Do not infer an estimand from a label such as “anchored” or “unanchored”.

### B. Decision-node registry

The following are candidate nodes. They are not all automatically interchangeable or all automatically admissible.

| Decision domain | KCOR options to examine | Initial classification |
|---|---|---|
| Cohort construction | Fixed cohort, age/dose strata, disjoint versus overlapping pools, all-ages pooling | Often changes target population or dependence structure; separate when it does |
| Anchor/reference | Four versus seven weeks; alternative reference dates | Changes the anchored target unless the target is held fixed and only the estimator changes |
| Quiet fitting windows | Window start/end, one versus multiple windows, gap handling | Same target only when each window is defensibly quiet and estimates the same nuisance structure |
| Stabilization | Skip length and enrollment-time origin | Could alter target population/time origin or nuisance fit; document separately |
| Baseline hazard | Fixed Gompertz slope, estimated slope, alternative hazard forms | Model-assumption sensitivity; compare on a common target only when outputs are mapped to that target |
| Frailty | Gamma, lognormal, two-point, bimodal, mixtures; equal versus unequal variance; dependence/correlation | Model-assumption sensitivity; do not treat a misspecified fit as equivalent merely because it converges |
| Frailty fitting | Opening-rate calibration, theta search bounds, optimizer/tolerances, minimum-death fallback | Estimation-algorithm sensitivity; preserve boundary and failure states |
| Uncertainty | Full-refit person-history bootstrap; percentile, basic, BCa or other justified intervals; cluster resampling if required | Same target, different uncertainty procedures; compare calibration and width |
| Diagnostics | Residual screen, fit flags, thresholds, reporting/exclusion rules | Decision-rule multiverse; never silently drop flagged draws after seeing results |
| Follow-up | Endpoint week and duration | Changes the time-specific target; report as separate horizon panels |

The decision registry must record, for each option: rationale, source or theory, required data, assumptions, compatibility constraints, estimand impact, expected failure modes, and whether the option was proposed before or after results were visible.

### C. Defensibility and equivalence labels

Use two distinct labels; do not collapse them into one yes/no decision.

**Defensibility**
- DEFENSIBLE: a plausible scientific/statistical route for the stated target.
- CONTESTED: a credible alternative assumption exists; preserve both conditional analyses.
- UNSUPPORTED: violates the data structure, temporal ordering, estimator assumptions, or target definition.
- UNKNOWN: insufficient information to decide.

**Equivalence**
- E: alternatives target the same construct/estimand and are sufficiently comparable for a shared robustness panel.
- N: alternatives are defensibly different in estimand, target population, time horizon, measurement, or relevant precision; keep separate.
- U: equivalence is unresolved; report separately until justified.

The pipeline builder should use a dependency graph and compatibility rules, not a naive Cartesian product. Invalid combinations remain in an exclusion ledger with the exact reason; they are not quietly deleted.

### D. Separate the data-generating-process multiverse

The simulation truth is not an analyst choice. Keep it in a separate DGP registry.

For KCOR, include at least:

- equal and unequal gamma frailty;
- zero and near-zero variance in either arm;
- non-gamma frailty (lognormal, two-point, bimodal, mixtures);
- alternative baseline hazards and slope misspecification;
- correlated/clustered heterogeneity where scientifically plausible;
- null, immediate, delayed, transient, and anchor-overlapping intervention effects;
- unrelated time-varying health selection and rebound;
- incomplete histories, documented exhaustion, informative exit, and missing weeks.

The existing boundary suite's reported 0/4 undercoverage and high zero-boundary frequency are exactly the kind of failure that should remain visible in this layer. Do not treat the DGP scenarios as interchangeable analysis specifications.

## 4. What the lane should calculate

For every admissible pipeline and DGP scenario, retain replicate-level output and report:

- point-estimate bias and RMSE against the exact target;
- empirical interval coverage with exact binomial confidence intervals;
- interval width and distributional shape;
- false-positive and power behavior under null and non-null truths;
- zero-boundary frequency by arm, in original fits and bootstrap refits;
- optimizer convergence, operational fit failures, unavailable intervals, and valid bootstrap draw counts;
- residual-screen flags separately from fit failures;
- differences from the reference m206 pipeline on the same generated dataset.

Run every pipeline on the same underlying simulated histories and seeds where the target and data structure permit. This makes pipeline comparisons paired and reduces Monte Carlo noise. Use a separate untouched seed set for validation after the pipeline universe and code are frozen.

A coverage result from 600 independent outer datasets has Monte Carlo standard error about 0.9 percentage points when true coverage is near 95% (roughly ±1.7 percentage points for a 95% interval). A 120-dataset run has materially wider uncertainty (roughly ±3.9 points). Report the coverage interval, not just the percentage.

Do not:
- condition the primary coverage claim on fit acceptance unless the acceptance rule was fixed in advance; report unconditional and accepted-only results separately;
- discard boundary hits or failed refits from the denominator without a declared rule;
- interpret a fraction of specifications with a positive/significant result as a probability of harm or benefit;
- average across distinct estimands;
- treat 999 bootstrap draws as 999 independent datasets. Bootstrap draws quantify within-dataset uncertainty; outer DGP replicates estimate repeated-sampling performance.

For equivalent specifications, compare both point outputs and full bootstrap distributions. A distributional-distance or cluster view may identify which pipelines are close, peripheral, or boundary-dominated. Treat these as descriptive summaries until an estimator-specific inferential procedure is validated.

## 5. AI analyst lane: discovery, not adjudication

Use independent AI analysts to discover overlooked analytical choices, not to choose the winning result.

Suggested design:
1. Give each analyst the same m206 source commit, data, and explicit estimand.
2. Hide other analysts' outputs and prior conclusions.
3. Ask for a complete pipeline, code, decision log, rationale, and exact output.
4. Include neutral and skeptical review roles; optionally include deliberately confirmation-seeking prompts as a separate steering stress test, never as the primary scientific universe.
5. Have a separate reviewer assess estimand alignment, data integrity, model assumptions, inference, and conclusion discipline.
6. Re-run every retained pipeline mechanically from its code and source manifest.
7. Add newly discovered options to the decision registry before they enter the next validation universe.

The 2026 PNAS AI-analyst study found that only 67% of 4,946 runs passed its auditor, and that model/persona effects persisted among compliant runs. Its authors also caution that AI-generated paths may not match human analysts' paths and that LLM auditors require further validation. Therefore, AI votes or agreement rates are not evidence of correctness.

The Agentic Bootstrap m-value may be explored as a measure of how extreme a reported result is within a specified agent-generated analysis space. It is not a p-value, not the probability that the claim is false, and not meaningful without a defensible, transparent agent-sampling design.

## 6. Software reuse

- **SMART** ([official app](https://www.apps.meta-rep.lmu.de/SMART/)): useful as a model for the decision registry and preregistration record. The app guides and documents defensibility/equivalence decisions but explicitly does not decide which options are defensible; it does not execute KCOR analyses.
- **RobustiPy** ([repository](https://github.com/RobustiPy/robustipy)): a Python multiverse library, but the inspected current documentation centers on OLS and logistic regression. It is not a drop-in for m206's nonlinear survival/frailty fitter or person-history bootstrap. Treat it as a design reference only.
- **dagmv** ([repository](https://github.com/sokubo/dagmv)): a causal-graph-conditioned multiverse implementation for regression models; useful for the rival-DAG/adjustment-set concept, not a direct KCOR runtime.

Do not import a framework merely because it is called a multiverse tool. Reuse its registry/reporting concepts only where they match KCOR's data model, estimand, and inferential requirements.

## 7. Recommended first KCOR pilot

Start with a bounded pilot rather than billions of models:

1. Freeze the m206 source commit and exact primary anchored estimand.
2. Recover the raw 600-replicate boundary suite and its manifest before reusing its summaries.
3. Build the decision registry for four high-impact domains: quiet-window selection, frailty distribution, baseline-hazard assumptions, and interval construction. Keep anchor/horizon changes in separate estimand panels.
4. Have two or more independent statistical reviewers plus several AI analysts propose missing options and challenge the admissibility rules.
5. Classify all options as defensible/contested/unsupported/unknown and E/N/U; document every exclusion and dependency.
6. Run a small discovery set to test execution and identify high-impact interactions.
7. Freeze a finite validation universe and generate fresh independent outer datasets/seeds after the m206 code and pipeline rules are fixed.
8. Report the full per-pipeline results, not only a pooled summary or selected “best” pipeline.
9. Keep empirical Czech-data sensitivity separate from known-truth simulation calibration. The empirical data have no known causal truth and cannot validate causal identification.

## 8. Decision

**Use the multiverse lane for KCOR.** Its highest value is to expose analytical degrees of freedom, separate estimands from estimator choices, and identify which assumptions drive instability. Pair it with a distinct independent simulation-validation lane and a causal-assumption register.

Do not implement a general-purpose multiverse engine yet. The next concrete artifact should be a machine-readable KCOR decision-node/estimand registry plus a deterministic runner specification for the m206 source. The existing 600-replicate boundary outputs must be recovered or rerun from a complete manifest before they are used as a validation baseline.

This is a proposed research workflow. It does not change the m206 estimator, establish that any vaccine effect exists, or authorize a public causal claim.

## 9. m206 source and validation corrections (7 Dec 2026)

The companion [source, estimand and validation audit](m206-source-and-validation-audit-20261207.md) now pins the current m206 mathematical definition and reconciles the previously mixed validation summaries. The [v0.2 machine-readable registry](multiverse/decision-registry-v0.2.json) adds risk-set/exit handling, weekly hazard-increment choices, opening calibration and the optional NPH module.

Key corrections:

- The m206 paper explicitly defines a fixed-cohort risk set and disclaims causal ATE/ATT interpretation. Its weekly mortality ratio uses deaths divided by the population at risk at the start of the week, then a discrete-time cumulative-hazard increment.
- The current m206 code applies gamma-frailty inversion to that cumulative hazard and forms anchored output by dividing the unanchored ratio by its value at the reference week.
- The pre-m206 600-run unequal-frailty result is 502/600 percentile and 586/600 basic. It is not m206.
- The m206 S8 result is 96/100, but reuses the original 100 no-wave datasets from m204; it is not an untouched holdout.
- The m206 240-dataset paired null replay is 233/240 versus 29/240 for v7.6 on the same data; method-selection independence remains unknown.
- The previously reported 0/4 600-replicate boundary summary remains unverified because its raw replicate rows and manifest have not been recovered.
- The paper's Nelson–Aalen sensitivity statement still needs a reproducible code/output artifact.

The multiverse must therefore distinguish estimator choices from DGP assumptions, and it must not pool anchored, unanchored, alternative horizons, or the optional NPH module as if they estimated one identical quantity.

## 10. Shared-assumption bias and multiplicity

A multiverse can show that conclusions survive the analytical choices it varies. It cannot show that all specifications are unbiased when they share the same wrong assumption. If every pipeline uses the same fixed-cohort risk set, assumes no non-death loss to follow-up, fits gamma frailty, and treats the same selected cohort comparison as valid, all pipelines can agree and still share the same bias. This is common-mode bias, not robustness evidence.

The DGP suite must therefore vary assumptions that the analysis pipelines may share:

- non-gamma and near-zero frailty;
- time-varying healthy-vaccinee-type selection and rebound;
- non-death exits, migration, censoring and cohort switching;
- risk-set mismeasurement;
- baseline-hazard misspecification;
- negative-control outcomes or periods where the generated truth is exactly 1.

Report these DGP stress tests separately from the analysis-specification multiverse. A result that is robust across pipelines but fails under one plausible DGP is not validated.

**Multiplicity policy for the first KCOR pilot:** choose and document one primary pipeline for each declared estimand, but do not treat that choice as proof of objectivity or as a substitute for an untouched holdout. Use the multiverse primarily as a transparent descriptive robustness map. Do not select the most favorable pipeline or interpret the fraction of specifications with a positive/significant result as a probability of truth. If the project wants a global inferential statement across specifications, derive and validate an estimator-specific joint procedure under the null before using it. Until that exists, report per-pipeline intervals and the full result distribution without a pooled multiverse p-value.

## 11. Boundary pile-up and ordered validation recovery

The earlier working summary reported 276/600 zero-boundary hits in the 0/4 frailty case. If that summary is correct, it corresponds to 46% of outer fits reaching the zero-variance boundary. That is not a cosmetic optimizer detail: it indicates a substantial portion of the estimator is operating at a parameter boundary, where ordinary interval approximations and bootstrap distributions may be nonregular. The raw rows and manifest have not been recovered, so the 46% figure remains conditional on an unverified summary and must not be presented as a confirmed m206 result.

The next steps are ordered:

1. Recover the raw boundary replicate rows, exact generator, seeds, configuration and source hashes.
2. If recovery fails, rerun the exact registered boundary DGP on GitHub-hosted infrastructure, preserving every fit failure and boundary hit.
3. Reproduce the paired comparison using identical outer datasets and seeds where possible.
4. Establish the method-selection history for S8, Round 9 and the 240-dataset replay before assigning any confirmatory status.
5. Only then freeze a new untouched validation set and run the reviewed multiverse universe.

The work can proceed as research and GitHub documentation now. It should not be described as a confirmatory result until the independent validation boundary is demonstrated.


## 10. Source-audited applied analogies (2026-12-07)

Three full-text sources have now undergone source-linked, 13-domain study-method audits. Their structured audits and evidence-block IDs are in `multiverse/method-analogy-audits-20261207.json`; the readable audit report is `multiverse/method-analogy-audits-20261207.md`.

### 10.1 Levitt, Zonta and Ioannidis (2023): baseline and horizon multiverse

The paper enumerated 66 consecutive-year baseline windows (1–11 years) and projected periods of 1–4 years across 33 high-income countries. Absolute excess-mortality magnitudes varied materially across baseline choices, while relative country rankings were comparatively stable for many countries.

**KCOR use:** vary the reference period and projection horizon as explicit design dimensions. Report the stability of magnitude separately from the stability of rank or qualitative classification. Do not infer that this validates KCOR's frailty correction: the paper does not evaluate gamma frailty or KCOR. The authors also acknowledge that age-bin and population/time-trend choices were not fully included.

### 10.2 Wang et al. (2024): specification curve in mortality epidemiology

The paper implemented 1,440 specifications and retained 1,208 after excluding 232 with implausibly wide confidence intervals. The retained hazard ratios ranged from 0.51 to 1.75, with median 0.94 (IQR 0.83–1.05). The optional-covariate universe was sampled rather than exhaustively enumerated, and the authors frame the work as proof of concept.

**KCOR use:** make the defensible analytic universe explicit before inspecting results. Record why each specification is included or excluded. Distinguish a complete enumeration from a sampled subset. Do not treat the fraction of specifications supporting a conclusion as a probability that the conclusion is true.

### 10.3 Kowall et al. (2025): multi-analyst variation and estimand identity

Sixteen analyst groups (24 researchers) independently analyzed a shared epidemiological question. Much of the overall spread arose because cross-sectional and longitudinal analyses answered different questions. Within comparable wave-1 longitudinal analyses, adjustment-set choices produced a narrower RR range of 1.10 to 1.16.

**KCOR use:** establish estimand identity before interpreting between-analysis variation as method sensitivity. A change in target population, time origin, exposure definition or follow-up may change the question itself. It should not be averaged with alternative estimators that preserve the same target.

### 10.4 Three distinct KCOR multiverses

The registry now separates three universes that must not be collapsed:

1. **Estimand multiverse:** changes the target question (population, cohort entry, exposure contrast, outcome, time origin, follow-up horizon, or summary measure). Each estimand gets its own result distribution.
2. **Analysis/specification multiverse:** holds the estimand and data-generating process fixed while varying defensible analysis choices (quiet-window placement, opening calibration, stabilization skip, frailty fitting/guard rules, gap-offset rules, interval construction, pooling/standardization and optional NPH settings).
3. **Data-generating-process multiverse:** holds the estimator fixed while varying known truths and failure conditions (frailty variance pairs, group sizes, baseline rates, frailty-distribution misspecification, waves/shocks, time-varying effects, differential selection and sample size).

A fourth, separately labeled **stress-test suite** should contain deliberately misspecified or invalid cases. Those results are diagnostic tests of failure behavior, not candidate specifications to average into the main multiverse.

### 10.5 KCOR-specific reporting rules

- Keep unanchored KCOR and anchored KCOR separate. Unanchored KCOR is the ratio of depletion-neutralized cumulative hazards; anchored KCOR is that ratio divided by its value at the reference week. Anchoring changes the target from a cumulative ratio to relative change since the reference.
- Keep all-replicate performance primary. Accepted-only performance is secondary and must be accompanied by the number and reasons for excluded or unavailable fits.
- For every DGP/specification pair, report coverage, bias, RMSE, interval width, fit failures, diagnostic flags, boundary hits and false-positive behavior under null scenarios.
- Compare methods on identical outer datasets and, where useful, identical bootstrap resamples. Then run a separate untouched holdout after the method and specification universe are frozen.
- Do not select the best-performing specification on the same validation replicates and then describe its performance on those replicates as independent validation.
- Do not interpret the proportion of specifications supporting a result as a probability unless a defensible probability distribution over specifications has been specified.
- Record all plausible but omitted dimensions as open gaps rather than implying the tested universe is exhaustive.

These analogies justify the *design* of a KCOR multiverse. They do not establish the validity, calibration or causal interpretation of KCOR itself.
