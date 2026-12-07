# KCOR v7.7 estimator and pipeline-universe freeze v1.0

**Freeze date:** 2026-12-07  
**Working branch:** `chat/kcor-statistical-epistemology-20261204`  
**Author source:** `skirsch/KCOR` commit `cd780a1c5df388700f472a22848b3baf7b93bde1` — promoted KCOR v7.7 (m206)  
**Status:** **DESIGN FREEZE COMPLETE; METHOD VALIDATION PENDING**  
**Scope:** Task 4 only — freeze the executable estimator and finite pipeline universe. No simulations, boundary recovery, independent review, CI run, runner implementation or email were performed.

## 1. Freeze decision

The reference implementation is the **promoted root v7.7 executable** at the pinned commit above. The archived m206 candidate overlay is retained as historical evidence only. It is not byte-identical to promoted root v7.7 and inherits a PR6 pre-refresh base without a source commit SHA; it is not an acceptable substitute for the promoted source.

The finite same-estimand pipeline universe is exactly five pipelines:

1. the promoted v7.7 default, using the union of all four configured quiet windows; and
2. four diagnostic sensitivities, each using one of those four windows alone, with every other v7.7 setting held fixed.

No other analytical variants are admitted to this v1.0 universe. The five pipelines are frozen for design and reporting, not endorsed as valid or confirmed. All five have provisional **CONTESTED** defensibility because the quiet-window selection provenance is not outcome-independent and independent statistical review remains pending.

The machine-readable specification is [pipeline-universe-v1.0.json](multiverse/pipeline-universe-v1.0.json).

## 2. Estimand: distinguish the paper target from the executed target

### 2.1 Formal manuscript target

The pinned manuscript's §2.1.1 defines the primary mathematical quantity as the **unanchored depletion-neutralized cumulative-hazard ratio**:

[
K_U(t)=rac{widetilde H_{0,A}(t)}{widetilde H_{0,B}(t)}.
]

This is a descriptive cumulative contrast, not an instantaneous hazard ratio, ATE, ATT or counterfactual survival effect. The manuscript's anchored quantity is a reference-normalized presentation:

[
K_A(t;t_0)=rac{K_U(t)}{K_U(t_0)}.
]

Therefore the earlier registry designation of anchored KCOR as the sole primary estimand was incorrect and is superseded by this freeze.

### 2.2 Executable v7.7 target

The promoted v7.7 code groups by `YearOfBirth` and `Dose`, and calls the frailty fitter separately for each group. The executable primary output is consequently the **per-birth-year-band unanchored ratio**:

[
K_{U,y}(t)=
rac{widetilde H_{0,A,y}(t)}
     {widetilde H_{0,B,y}(t)}.
]

This is the target frozen for executable validation, with each configured birth-year band and dose pair treated as a separate target. It must not be described as identical to the manuscript's cohort-level shared-frailty estimand until the discrepancy in §5.1 is reconciled.

- Primary output field: `KCOR_unanchored`.
- Secondary code-defined presentation: `KCOR_anchored`.
- Legacy `KCOR` field: aliases the anchored output; it must not replace the unanchored primary output.
- Direct all-age (`YearOfBirth=-2`) and ASMR pooled (`YearOfBirth=0`) outputs are separate population/aggregation targets, not interchangeable pipeline variants.
- Different enrollment dates, dose pairs and birth-year bands are separate target populations/contrasts. Use the YAML-declared sets; do not select the most favorable comparison.

### 2.3 Risk set and cumulative-hazard transformation

For a fixed cohort (d):

[
N_d(t)=N_d(0)-D_d(t-1),qquad
MR_{d,t}=rac{D_{d,t}}{N_d(t)}.
]

The executable uses `Dead/Alive`, with `Alive` as the risk set at the start of the week, and the exact weekly discrete-time integrated-hazard increment:

[
Delta H^{obs}_{d,t}=-log(1-MR_{d,t}).
]

The primary history policy is `KCOR_RISK_HISTORY_POLICY=death_only`. Non-death exits, migration, censoring and unexplained changes in cohort membership are not silently absorbed into deaths. The explicit `allow_exits` mode is not part of this core universe.

### 2.4 Gamma frailty and fitting

The executable uses a mean-one gamma frailty with cohort/stratum-specific variance (	heta_d). Under that working model:

[
S_d(t)={1+	heta_d H_{0,d}(t)}^{-1/	heta_d},
]

and

[
widetilde H_{0,d}(t)=
rac{operatorname{expm1}(	heta_d H^{obs}_d(t))}
     {	heta_d},
]

with limit (H^{obs}_d(t)) at (	heta_d=0).

The promoted v7.7 active fitting path calls `fit_theta0_gompertz`, then `_fit_early_calibrated_gamma`, then `kcor_early_fit.fit_proportional`. For each candidate (	heta), it analytically calibrates (k) from the first four accumulating weeks after the stabilization skip and profiles (	heta) against the configured quiet-window weeks.

The frozen defaults are:

| Component | v7.7 reference |
|---|---|
| Stabilization skip | 2 weeks |
| Opening calibration | 4 accumulating weeks after the skip |
| Shared Gompertz slope | 0.085 per year = 0.085/52 per week |
| Opening exposure | (F_gamma(w)=operatorname{expm1}(gamma w)/gamma) |
| Opening rate | (k_d(	heta)=operatorname{expm1}(	heta H_{open,d})/(	heta F_gamma(4))), with the continuous (	heta=0) limit |
| Theta search | Zero plus a 101-point positive grid, followed by bounded local refinement |
| Minimum quiet deaths | 30 |
| Theta upper guard | 500 |
| Upper/insufficient-information fallback | Configured `set_zero` fallback, with status/flags retained |

The four-week opening calibration is **not** the four-week reporting anchor. They are distinct controls even though both currently equal four weeks.

The active fitter does not consume the legacy YAML values `k_anchor_tolerance`, `convergence_tol` or `max_iterations`; they are not decision nodes in this freeze.

### 2.5 Quiet windows

The default quiet mask is the union of all four windows configured in `data/Czech/Czech.yaml`:

| ID | ISO-week range | Config label |
|---|---|---|
| W1 | 2023-19 to 2023-40 | 2023 post COVID |
| W2 | 2022-22 to 2022-25 | post booster |
| W3 | 2021-26 to 2021-36 | post primary |
| W4 | 2024-11 to 2024-14 | post 2024 |

The configuration explicitly states that the historical rationale included CY2023 showing the least vaccine harm and that outcome-independent prespecification has not been established. The union is frozen to preserve the executable default, **not** because it has been shown to be an outcome-independent or valid quiet period.

### 2.6 Reporting anchor and optional NPH module

- `DYNAMIC_HVE_SKIP_WEEKS=2`.
- `KCOR_NORMALIZATION_WEEKS=4`.
- Effective zero-based reference index: (4+2-1=5).
- Root v7.7 code uses the single raw ratio at that effective week for the anchored presentation.
- The Czech configuration uses NPH mode `identified_only` with `identified_alpha=null`; the optional NPH module is inactive by default. Forced (alpha=1.18) is sensitivity-only and excluded from v1.0.

### 2.7 Executable uncertainty procedure

The promoted root reporter uses a full-refit multinomial fixed-cohort history bootstrap:

- `KCOR_BOOTSTRAP_LAYOUT=disjoint`;
- `KCOR_RISK_HISTORY_POLICY=death_only`;
- 999 draws;
- bootstrap seed 33080;
- five workers;
- 95% percentile intervals (2.5th and 97.5th percentiles);
- each draw reconstructs weekly histories and calls `KCOR.process_workbook` for a full refit;
- fit flags and failures remain visible; no silent success-only conditioning.

The basic interval result 586/600 belongs to the pre-m206 baseline, not this v7.7 procedure. Basic and BCa intervals are not admitted to the v1.0 v7.7 pipeline universe.

## 3. Finite pipeline universe v1.0

All five pipelines estimate the same **code-defined per-birth-year-band unanchored target**, conditional on the same structural model and data. Only the quiet-window mask changes. The four single-window variants are diagnostic sensitivities, not competing opportunities to choose a preferred result.

| Pipeline | Quiet-window mask | Role | Equivalence | Provisional defensibility |
|---|---|---|---|---|
| `V77-P0-DEFAULT-UNION` | W1 ∪ W2 ∪ W3 ∪ W4 | Executable reference | E | CONTESTED |
| `V77-P1-QW-2023-POSTCOVID` | W1 only | Diagnostic sensitivity | E | CONTESTED |
| `V77-P2-QW-2022-POSTBOOSTER` | W2 only | Diagnostic sensitivity | E | CONTESTED |
| `V77-P3-QW-2021-POSTPRIMARY` | W3 only | Diagnostic sensitivity | E | CONTESTED |
| `V77-P4-QW-2024-POST` | W4 only | Diagnostic sensitivity | E | CONTESTED |

P0 is already implemented as the root v7.7 default. P1–P4 are configuration-only overrides; none was run or implemented in this task. Report all five; do not select the window with the most favorable result, and do not interpret the number of pipelines as a probability distribution.

The E classification is provisional and means only that the declared mathematical target, population, time origin and structural model are held fixed while the nuisance-fitting window changes. It does not mean the pipelines are unbiased, empirically equivalent or equally defensible.

## 4. Provisional defensibility classifications

The literature supports the *phenomenon* of frailty-induced survivor depletion, but not the specific v7.7 configuration as a validated correction.

- **Exact weekly (-log(1-MR)) increment — DEFENSIBLE conditionally.** It is the exact integrated-hazard increment for the conditional weekly event probability when the start-of-week risk set is correct.
- **Gamma-frailty inversion — DEFENSIBLE within the model; CONTESTED in application.** The closed-form inversion follows from the gamma Laplace transform. However, univariate frailty models require strong parametric assumptions and are weakly identified from a single marginal survival curve; optimizer convergence does not establish a gamma frailty distribution.
- **Gompertz baseline and fixed slope 0.085/year — CONTESTED.** Gompertz is a conventional mortality working model, but this exact shared slope is not independently justified for every cohort or age band here.
- **Four-week opening calibration — CONTESTED.** It is the frozen executable choice, not a literature-established optimum.
- **Four quiet windows — CONTESTED.** The config itself says outcome-independent prespecification has not been established.
- **Full-refit history bootstrap — CONTESTED for inference.** It is the executable uncertainty procedure, but the manuscript describes a different bootstrap and nominal coverage has not been established for a fresh holdout.
- **Fixed-cohort/death-only risk set — DEFENSIBLE conditionally; empirical implementation CONTESTED.** It requires complete fixed-cohort histories with no unrecorded non-death exit or informative censoring.

Methods sources:
- Balan TA, Putter H. *A tutorial on frailty models*. Stat Methods Med Res. 2020;29(11):3424–3454. [DOI](https://doi.org/10.1177/0962280220921889). Explains survivor depletion, marginal versus conditional hazards, frailty-family differences and the limitations of univariate frailty identification.
- Vaupel JW, Manton KG, Stallard E. *The impact of heterogeneity in individual frailty on the dynamics of mortality*. Demography. 1979;16(3):439–454. [PubMed](https://pubmed.ncbi.nlm.nih.gov/510638/). Foundational support for population-level selection/depletion due to heterogeneity; not validation of the v7.7 correction.

## 5. Manuscript–implementation discrepancies

The freeze is executable-source-defined. The root manuscript at the same commit is not a complete specification of the promoted executable:

1. **Frailty by stratum:** manuscript §2.9.1 says age/sex strata are used for aggregation and frailty parameters are not estimated separately by stratum; root v7.7 groups by `YearOfBirth` and `Dose` and calls the fitter separately for each group.
2. **Fitting algorithm:** manuscript §§2.5 and 2.10 describe a delta-iteration/offset-alignment procedure; active root v7.7 code calls the opening-calibrated profile fitter.
3. **Anchor:** manuscript §2.1.1 gives a point-reference formula, while §2.8 describes a mean over a short reference window; root v7.7 code selects a single effective reference week.
4. **Bootstrap:** manuscript §2.9.1 describes contiguous block-preserving aggregated resampling; root v7.7 code uses multinomial fixed-cohort history resampling and a full refit.
5. **Quiet-window prespecification:** the Czech YAML records an outcome-informed historical rationale and says outcome-independent prespecification has not been established.

These differences may affect the estimator, target population, anchored presentation and uncertainty procedure. The code-defined pipeline is frozen for reproducibility, but manuscript equivalence is **not** claimed. Publication claims must wait for reconciliation.

## 6. Explicit exclusions from v1.0

- Weekly Nelson–Aalen increments: the pinned root paper identifies Nelson–Aalen for its event-time Cox illustration; it does not specify a separate weekly-count pipeline in the root source. No weekly Nelson–Aalen alternative is admitted.
- Midpoint-corrected weekly increments: no pinned derivation or v7.7 implementation.
- Lognormal, inverse-Gaussian, two-point or mixture frailty fitters: DGP misspecification tests, not v7.7 estimator pipelines.
- Weibull, piecewise or estimated Gompertz baseline variants: new model pipelines requiring their own specification and target mapping.
- Zero- or one-week stabilization skips: different time origin/early-follow-up target.
- Seven-week or other reporting anchors: separate anchored targets, not the unanchored primary.
- Reference-window-mean anchor: manuscript description not implemented by root v7.7.
- Forced NPH (alpha=1.18): no identified alpha; optional structural extension, not core v1.0.
- Basic or BCa intervals: not implemented by promoted v7.7 reporter.
- Manuscript block bootstrap: not the root executable resampling implementation.
- Shared cohort-level frailty across age bands: manuscript description not implemented by root v7.7.
- `allow_exits` risk-history policy: explicit opt-in, not the death-only core.
- ASMR pooled and direct all-age outputs: separate population/aggregation targets, not pipeline variants.
- Historical m206 candidate overlay: not byte-identical to root v7.7 and inherits an unpinned base.

## 7. Freeze status and what remains open

**Frozen now:** promoted root v7.7 source identity; code-defined per-stratum unanchored primary target; anchored point presentation as secondary; exact default fitting/risk-set/bootstrap behavior; finite five-pipeline quiet-window universe; explicit exclusions and provisional defensibility labels.

**Not frozen here:** confirmatory outer seed schedule, holdout manifest, or any run results. Those are part of the separate validation-execution task.

**Still pending:** independent statistical review; manuscript–implementation reconciliation; GitHub Actions registry/source-provenance check; future smoke/development/confirmatory validation after the separate approval gate.

No simulation was run, no boundary data were recovered, no independent review was conducted, no CI workflow was run, no runner was implemented, and no source code in the author repository was changed.
