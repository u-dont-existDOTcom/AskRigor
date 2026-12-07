# KCOR m206 source, estimand and validation provenance audit

**Date:** 2026-12-07  
**Status:** Source-level audit and evidence reconciliation; not independent peer review and not a causal evaluation.  
**Author repository snapshot:** `skirsch/KCOR` commit `cd780a1c5df388700f472a22848b3baf7b93bde1`.  
**Working branch:** `u-dont-existDOTcom/AskRigor` — `chat/kcor-statistical-epistemology-20261204`.

## Executive findings

1. The m206 paper defines a **descriptive, depletion-neutralized cumulative cohort contrast**, not a causal effect estimator. It explicitly disclaims ATE/ATT and counterfactual survival estimation.
2. The m206 source code does use a weekly risk-set denominator: the weekly mortality ratio is deaths divided by the cohort still at risk at the start of the week. It then forms a discrete-time cumulative hazard and applies a gamma-frailty inversion.
3. The earlier public criticism that the method contains no risk-set term does not describe the current m206 source. However, the current method assumes no loss to follow-up other than death; non-death exits, migration and informative censoring remain important stress cases.
4. The earlier claim that m206 achieved 567/600 percentile coverage and 578/600 basic coverage was incorrect. The 567/600 figure belongs to a different pre-m206 post-quiet-decrease scenario. The 578/600 figure was not located. The correct pre-m206 unequal-frailty result is 502/600 percentile and 586/600 basic.
5. The m206 S8 96/100 result reuses the original 100 no-wave datasets from m204. It is a replay, not an untouched holdout.
6. The m206 240-dataset comparison is a paired, targeted null replay: m206 covered 233/240 four-week intervals versus 29/240 for v7.6 on the same datasets. It is promising, but the available history does not establish that those outcomes were withheld from all m206 development decisions.
7. The previously reported 0/4 600-replicate boundary result has not been recovered as raw replicate rows plus a complete run manifest. It remains an unverified summary and should not be used as a confirmed validation result.

## 1. Exact m206 estimand and source mapping

### 1.1 Risk set and observed cumulative hazard

The paper defines the cohort risk set as the original fixed cohort minus deaths before the current week:

[
N_d(t)=N_d(0)-D_d(t-1).
]

For each cohort (d), the weekly mortality ratio is:

[
MR_{d,t}=rac{D_{d,t}}{N_d(t)}.
]

The m206 implementation maps this to its weekly `Dead` and `PT` fields; the code comments identify `PT` as the population alive at the start of the week. The weekly discrete-time cumulative-hazard increment is:

[
Delta H^{obs}_{d,t}=-log(1-MR_{d,t}),
]

and the observed cumulative hazard is the sum of those weekly increments. This is not a raw cumulative-death-count ratio: it uses the current risk-set denominator.

The fixed-cohort formulation assumes no loss to follow-up except death. Migration, censoring, non-death exit, cohort switching or other unrecorded changes in membership can invalidate the risk-set reconstruction.

### 1.2 Gamma-frailty inversion

The paper assumes a mean-one gamma frailty multiplier (Z_d), with variance (	heta_d), and a conditional cumulative baseline hazard (H_{0,d}(t)). Under this model, the marginal survival function is:

[
S_d(t)={1+	heta_d H_{0,d}(t)}^{-1/	heta_d}.
]

Writing (H^{obs}_d(t)=-log S_d(t)), the depletion-neutralized cumulative hazard is:

[
widetilde H_{0,d}(t)=
rac{exp{	heta_d H^{obs}_d(t)}-1}{	heta_d}.
]

At (	heta_d=0), the continuous limit is (H^{obs}_d(t)).

The code implements the same gamma inversion through an `expm1(theta * H_obs) / theta` transformation, with a zero-variance limit. The frailty parameter is cohort-specific; it is not estimated by pooling the two cohorts' frailty distributions.

### 1.3 Unanchored and anchored outputs

The unanchored descriptive ratio is:

[
K_U(t)=rac{widetilde H_{0,1}(t)}
              {widetilde H_{0,0}(t)}.
]

The anchored output is:

[
K_A(t;t_0)=rac{K_U(t)}{K_U(t_0)}.
]

Equivalently, this is the ratio of each cohort's cumulative hazard relative to its own value at the reference time. The cumulative hazards retain their pre-reference contributions; they are not reset to zero at the anchor.

The m206 code stores the raw ratio as `KCOR_unanchored` and the normalized ratio as `KCOR_anchored`; the backward-compatible `KCOR` output is anchored.

The configured reference is four accumulating weeks after the stabilization skip. With two skipped weeks and zero-based time indexing, the effective code index is five:

[
t_{0,mathrm{effective}} =
KCOR_NORMALIZATION_WEEKS+
DYNAMIC_HVE_SKIP_WEEKS-1=4+2-1=5.
]

This is the fourth accumulated week after the two-week skip, not a five-week reference period.

### 1.4 Opening calibration and quiet-window fit

The m206 candidate uses the first four accumulating weeks for opening-survival calibration. Given the configured Gompertz slope (gamma), the unit-rate integrated exposure over (w) weeks is:

[
F_gamma(w)=rac{exp(gamma w)-1}{gamma},
]

with the continuous limit (F_0(w)=w).

For a candidate frailty variance (	heta_d), the opening survival information calibrates the cohort-specific Gompertz rate. The candidate (	heta_d) is then selected by bounded search to minimize squared differences between predicted and observed integrated hazards over the prespecified quiet weeks, excluding the opening calibration weeks. This is a profile/least-squares fitting procedure, not a general maximum-likelihood fit.

The exact opening-calibration length, quiet-window dates, skip length, Gompertz slope and optimizer settings are therefore important registered decision nodes.

### 1.5 Formal interpretation and limits

The m206 paper explicitly states that KCOR is not an ATE/ATT estimator and does not recover counterfactual survival curves under hypothetical interventions. It is a descriptive cumulative cohort contrast on a depletion-neutralized scale; it is not an instantaneous hazard ratio.

A stable anchored ratio does not establish that the cohorts are exchangeable or that a vaccination effect is identified. In particular, frailty correction does not by itself remove time-varying healthy-vaccinee selection, non-death censoring, migration, unmeasured time-varying confounding, or errors in cohort construction.

The paper describes a Nelson–Aalen increment as a sensitivity alternative and says the resulting trajectories were unchanged. I have not yet located a standalone executable script, seed manifest and replicate-level output for that sensitivity. Treat the manuscript statement as a claim to reproduce in the next validation pass, not as independently verified evidence.

## 2. Validation evidence: reconcile by design, not by headline percentage

| Artifact | Method / DGP | Results | Correct interpretation |
|---|---|---:|---|
| Pre-m206 corrected 600-run, `unequal_large` | Fixed-rate production implementation; 1,000,000 per cohort; gamma variances 4 and 0.5; 600 outer replicates; 999 bootstrap draws; seed namespace 942107; quiet window 6–40; target week 52; effect window 44–51; source snapshot `ab5baf07` | Percentile 502/600 (83.7%); basic 586/600 (97.7%) | A corrected pre-m206 baseline, not an m206 result. The manifest records the separate Monte Carlo sample-clock correction. |
| m206 S8/current validation | Gamma variances 4 and 0.5; 1,000,000 per cohort; 100 replicates; 199 bootstrap draws; seed 20261124; skip 2; quiet windows 2–26 and 35–52 | 96/100 (96.0%); Wilson 95% interval 90.1–98.9% | The README says S8 reuses the original 100 no-wave datasets from m204. This is a replay, not an untouched holdout. |
| m206 four-week null replay | 240 datasets: 120 gamma and 120 heterogeneous; 120,000 per arm; full-refit person-history bootstrap, 999 draws; m206 and v7.6 run on the same generated histories | m206 233/240 (97.1%); v7.6 29/240 (12.1%). Among 208 v7.6-accepted datasets: m206 203/208 (97.6%); v7.6 27/208 (13.0%). | Strong paired targeted evidence under these simulated null settings. Development/selection history is not documented well enough to call it an untouched confirmatory holdout. |
| m206 seven-week sensitivity | Same 120 datasets used for the primary subset; alternate anchor | m206 113/120 (94.2%); v7.6 12/120 (10.0%) | A sensitivity on reused datasets, not an independent replication. |
| Round 9 targeted run | Separate smaller-cohort design; 120 replicates; 999 draws | 109/120 anchored; 104/120 unanchored | Useful targeted evidence; independence from all m206 development decisions is not established. |
| Previously reported 0/4 boundary summary | 600-replicate zero-versus-positive-frailty boundary case | Earlier notes reported 544/600 anchored, 554/600 unanchored, and 276/600 zero-boundary hits | Raw replicate rows and a complete manifest have not been located in the pinned author repository or current research branch. Keep this as an unverified summary until recovered or rerun. |

### 2.1 Paired four-week comparison

The raw m206 replicate file permits a paired comparison on the same 240 datasets. The coverage indicators show:

- 29 datasets: both m206 and v7.6 intervals covered the null;
- 204 datasets: m206 covered and v7.6 did not;
- 0 datasets: v7.6 covered and m206 did not;
- 7 datasets: neither covered.

This is a substantial difference in this targeted simulation. It does not establish general calibration across other DGPs or cure selection bias if the same outcomes informed method development.

### 2.2 Corrections to earlier summaries

- The 567/600 result belongs to a separate pre-m206 `post_quiet_decrease` scenario; it is not m206 coverage.
- The 578/600 basic-interval result was not located. The pre-m206 `unequal_large` basic result is 586/600.
- The m206 96/100 result is S8 and reuses m204 no-wave datasets; it must not be described as an independent holdout.
- The 0/4 600-run summary remains unverified without its raw data and manifest.

## 3. Monte Carlo sample-clock issue

Open PR #4, “Fix Monte Carlo sample clocks and fit diagnostics,” identifies a bug in the production `make_monte_carlo` workflow: elapsed time was grouped by birth year and dose without including `mc_id`, so multiple samples combined in one worksheet could contaminate one another's time histories.

The m206 candidate overlay's own `KCOR.py` includes `mc_id` in its Monte Carlo time-grouping and normalization keys. The pre-m206 600-run manifest also records production revision `ab5baf07`, which contains the sample-aware correction. The m206 S8 validation script generates and refits each simulated dataset directly rather than using the affected combined-workbook `make_monte_carlo` path.

Therefore, PR #4 is an open production-integration item, but the evidence inspected does not show that this specific bug invalidates the above m206 candidate results. The exact runner and imported `KCOR.py` hash must remain bound in every future run manifest.

## 4. Public critiques and independent-validation status

### Paul Fischer

Paul Fischer publicly criticized the earlier KCOR construction in the Substack comment thread under “Comments on my new KCOR algorithm.” His objections include whether the method really uses a survival risk set, whether the cumulative-hazard construction is valid, and whether the result can be given a causal interpretation. Steve Kirsch replied publicly.

For the current m206 version, the specific claim that no risk-set denominator is used does not match the inspected source: the paper defines the fixed-cohort risk set and the code calculates weekly mortality from deaths divided by the population at risk. The paper also explicitly disclaims causal ATE/ATT interpretation. These version-specific corrections do not settle the remaining assumptions about no non-death loss to follow-up, gamma frailty, quiet-window validity, selection and causal identification.

This is a public critique and response, not a peer-reviewed independent validation.

### Saar Wilf

A public Kirsch-authored debate article reports Wilf's external challenge and the author's responses. The article acknowledges corrections involving cohort inclusion, a denominator double-subtraction and confidence-interval width. The original external analysis document was not located in the public repository, so these details are recorded as the author's account of the dispute, not as an independently reproduced audit.

### GitHub review history

- PR #5 (“Add KCOR critique, evidence, proposed resolutions”) and PR #6 (“KCOR revision: review findings, corrections and proposed method improvements”) are contributor review/revision work. No external review approvals or review comments are recorded on those PRs.
- PR #4, which contains the sample-clock fix, remains open.
- No GitHub issues were found in the inspected repository state.
- The repository contains separate reviewer files (including an epidemiologist review DOCX and an Risch review PDF). Their contents have not yet been audited here; they are not counted as reproducible validation.

Targeted PubMed/Europe PMC and public-repository searches did not locate a peer-reviewed independent publication validating the KCOR estimator. This is a bounded search result, not proof that no such work exists.

## 5. Consequences for the KCOR multiverse

The registry should explicitly include these m206 decision nodes:

1. **Risk-set construction and exit handling:** fixed cohort with death-only exit; non-death censoring; migration; informative loss; competing events.
2. **Weekly hazard increment:** exact discrete increment (-log(1-MR)); Nelson–Aalen (D/N); any midpoint-corrected alternative. Keep the alternative implementation and its output hash.
3. **Opening calibration:** number of opening weeks, time origin and calibration formula.
4. **Quiet-window choice:** number, boundaries, gap handling and evidence that each window is genuinely quiet.
5. **Frailty family and variance:** gamma, lognormal, discrete mixtures, zero and near-zero boundaries; equal or unequal cohort variance.
6. **Baseline hazard:** Gompertz slope, fixed versus estimated slope, and alternative baseline forms.
7. **Optional NPH/wave module:** no wave term versus the optional exponent/wave specification; report separately if it changes the target.
8. **Anchor and horizon:** anchored versus unanchored, four versus other accumulating weeks, effective code index, and endpoint week.
9. **Bootstrap and diagnostics:** full-refit person-history bootstrap, resampling unit, interval type, failed refits, residual flags and acceptance policy.

The simulation DGP registry must separately vary non-death exits, changing selection, non-gamma frailty, baseline-hazard misspecification and known time-varying effects. Agreement across specifications that all share the same fixed-cohort/no-censoring assumption is not evidence against bias from that shared assumption.

## 6. Next actions

1. Recover the raw 0/4 boundary experiment and its exact generator, seed list, code hashes and replicate-level outputs. If they cannot be recovered, rerun that exact registered design on a GitHub-hosted runner.
2. Reproduce the claimed Nelson–Aalen sensitivity with a script, manifest and replicate-level comparison.
3. Freeze the m206 estimand and decision-node registry before any new validation run.
4. Generate fresh outer datasets and seeds that were not used for m204, m205, m206 or prior tuning. Run enough outer replicates to give useful coverage precision, and preserve every failure and boundary hit.
5. Obtain an independent statistical review of the risk-set, frailty, quiet-window and causal-identification assumptions.
6. Keep all real-world Czech-data interpretation separate from synthetic known-truth calibration.

## Sources

- [Pinned m206 source commit](https://github.com/skirsch/KCOR/tree/cd780a1c5df388700f472a22848b3baf7b93bde1)
- [m206 estimator code](https://github.com/skirsch/KCOR/blob/cd780a1c5df388700f472a22848b3baf7b93bde1/KCOR%20critique/iterative%20review/candidates/m206/overlay/code/KCOR.py)
- [m206 early-fit code](https://github.com/skirsch/KCOR/blob/cd780a1c5df388700f472a22848b3baf7b93bde1/KCOR%20critique/iterative%20review/candidates/m206/overlay/code/kcor_early_fit.py)
- [m206 paper](https://github.com/skirsch/KCOR/blob/cd780a1c5df388700f472a22848b3baf7b93bde1/KCOR%20critique/iterative%20review/candidates/m206/overlay/documentation/preprint/paper.md)
- [Paul Fischer public comment thread](https://kirschsubstack.com/p/comments-on-my-new-kcor-algorithm/comments)
- [Kirsch's public account of the Wilf debate](https://kirschsubstack.com/p/the-33m-debate-wilf-fails-to-falsify)
- [Levitt et al. 2023 mortality multiverse](https://doi.org/10.1007/s10654-023-00998-2)
- [Wang et al. 2024 mortality specification curve](https://doi.org/10.1016/j.jclinepi.2024.111278)
- [Kowall et al. 2025 epidemiology multi-analyst study](https://doi.org/10.1007/s10654-025-01235-8)

**Nonclaims:** This audit does not establish any vaccine effect, does not independently validate KCOR for real-world causal interpretation, and does not treat the author's public responses or contributor PRs as external peer review.


## 7. Exact formula-to-code mapping (source commit `cd780a1c5df388700f472a22848b3baf7b93bde1`)

Let (d\in\{A,B\}) denote the numerator and denominator cohorts. For each accumulating week:

[
MR_d(s)=\frac{D_d(s)}{R_d(s)},\qquad
\Delta H_{\mathrm{obs},d}(s)=-\log(1-MR_d(s)),\qquad
H_{\mathrm{obs},d}(t)=\sum_{s\le t}\Delta H_{\mathrm{obs},d}(s).
]

For gamma frailty variance (\theta_d), the depletion-neutralized cumulative baseline hazard is

[
\widetilde H_{0,d}(t)=
\begin{cases}
\dfrac{\exp(\theta_d H_{\mathrm{obs},d}(t))-1}{\theta_d},&\theta_d>0,\\
H_{\mathrm{obs},d}(t),&\theta_d=0.
\end{cases}
]

The paper's unanchored estimand is

[
K_U(t)=\frac{\widetilde H_{0,A}(t)}{\widetilde H_{0,B}(t)}.
]

The anchored estimand is

[
K_A(t;t_0)=\frac{K_U(t)}{K_U(t_0)}.
]

The code mapping is explicit in `KCOR.py::_set_kcor_reference`: `KCOR_unanchored` receives the raw cumulative-hazard ratio; `KCOR_anchored` receives that ratio divided by its value at the configured reference index; legacy `KCOR` aliases the anchored column. A zero or non-finite denominator/reference makes the corresponding value unavailable rather than silently clipped.

### Early baseline calibration and quiet-window fit

With fixed Gompertz slope (\gamma), define

[
F_\gamma(s)=\frac{e^{\gamma s}-1}{\gamma}.
]

The first four accumulating weeks supply the opening observed hazard (H_{4,d}). For each candidate (\theta), the baseline rate is calibrated analytically:

[
k_d(\theta)=\frac{\operatorname{expm1}(\theta H_{4,d})}{\theta F_\gamma(4)},
\qquad
k_d(0)=\frac{H_{4,d}}{F_\gamma(4)}.
]

For a quiet week (s) and cumulative proportional gap offset (a), the weekly integrated hazard is

[
q(s;k,\theta,a)=\frac{1}{\theta}
\log\!\left(
1+\frac{\theta k\,[F_\gamma(s+1)-F_\gamma(s)]}
{1+\theta[kF_\gamma(s)+a]}
\right),
]

with the continuous (\theta=0) limit. The fitter recomputes nonnegative cumulative gap offsets for every candidate (\theta) and minimizes

[
\widehat\theta_d=
\arg\min_{0\le\theta\le\theta_{\max}}
\sum_{s\in\mathcal Q_d}
\left[h^{\mathrm{eff}}_d(s)-
q(s;k_d(\theta),\theta,a_d(s;\theta))\right]^2.
]

The source implementation is `KCOR.py::fit_theta0_gompertz` calling `kcor_early_fit.py::fit_proportional`. The latter contains the analytic opening calibration, `expm1(theta * hazard)/theta` continuous-limit inversion, a bounded candidate search and local refinement of detected minima.

### Reference-index arithmetic

The code sets

[
t_0^{\mathrm{index}}=
\mathrm{KCOR\_NORMALIZATION\_WEEKS}
+\mathrm{DYNAMIC\_HVE\_SKIP\_WEEKS}-1.
]

With four accumulating reference weeks and a two-week stabilization skip, the effective zero-based index is 5. This is distinct from a calendar-week label and must be recorded explicitly in simulations.

## 8. Pre-m206 archive recovery and correction of the 567/600 attribution

The original pre-m206 archive is present in the pinned author repository, including the 42,730,127-byte `datasets.zip`, the run manifest, the assessment CSV/summary and a completion audit:

`KCOR critique/objections/1.3/objection3_corrected_validation/final_2026-11-10/`

The `unequal_large` scenario has 600 outer datasets, 999 bootstrap draws each, (n=1{,}000{,}000) total with 50/50 arm weights (approximately 500,000 per cohort), frailty variances 4 and 0.5, baseline rate 0.001/week, 100 weeks, quiet weeks 6–40 and target week 52. The exact seed namespace is 942107; the scenario index is 2. Its pre-m206 coverage is 502/600 percentile and 586/600 basic.

The same pre-m206 archive contains a separate `post_quiet_decrease` scenario with generating target approximately 0.9513513 and coverage 567/600 percentile, 588/600 basic. That is the source of the 567/600 numerical collision. It is **not** an m206 null result. The earlier attribution of 567/600 (and 578/600) to m206 is withdrawn.

The m206 zero-versus-positive-frailty 600-dataset boundary figures (544/600 anchored, 554/600 unanchored, 276/600 zero-boundary hits) remain summary-only until their original raw rows and run manifest are recovered. The separate 100-dataset m206 S8 validation, 120-dataset Round 9 validation and 240-dataset paired null replay remain distinct experiments.

## 9. Next execution step

Run the pinned m206 full-refit/bootstrap pipeline on the exact frozen pre-m206 `unequal_large` populations, reusing the archived bootstrap seed components for a paired historical comparison. This is not an independent holdout. The detailed GitHub-hosted execution specification is in [paired-replay-design-20261207.md](paired-replay-design-20261207.md).
