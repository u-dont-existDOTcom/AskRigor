# Evidence memo 16 — synthetic regression tests for causal inference, treatment-response heterogeneity, noninferiority and meta-analysis dependence

Date: 2026-12-05
Status: synthetic tests executed; documentation-only findings; no canonical protocol edit
Branch: research/users-guides-methodology-audit-20261205
Target PR: #640

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The numerical assertions are the historical audit's execution results, not tests run during this transfer. A1–A4 exposed a statement in HRP 20.6.54; both later snapshots adopt the corrected `SpreadOfIndividualResults` and single-person trial design, including the lower-bound interpretation and equal-spread non-identifiability, rather than #640's proposed replacement ([individual spreads](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#individual-spreads-and-one-person-trials)). Group B is still a dedicated NI-appraisal proposal; later card figure/margin, missing-outcome and trustworthiness rules cover parts, not assay sensitivity or margin preservation. Group C remains a covariance-aware synthesis gap, distinct from multiplicity and the new decision-map pipeline relations. Group D/current causal source crosswalk is bounded by source access. #829 adds reason/timing, unmeasured cause, IV/natural assignment, care-seeking, recall, collider/mediator and missing-outcome controls; the formal positivity, exchangeability and longitudinal feedback/g-method checklist remains not explicit. See [figure meaning](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#findings-card-figure-meaning), [ten methods](https://github.com/u-dont-existDOTcom/AskRigor/blob/d0ce608d836/docs/design-decisions/research.md#ten-research-methods).

**Original audit record follows (historical).**

## 1. Purpose and boundaries

This memo records deterministic synthetic examples designed to test whether proposed HRP rules behave correctly in known data-generating scenarios. These are not clinical data, empirical effect estimates, or validation of a statistical package. They test logical implications and numerical calculations. All test assertions were executed in Python in this research pass.

The tests target four areas:
1. individual treatment-effect heterogeneity versus observed arm-level spread;
2. noninferiority margin, active-control preservation, assay sensitivity and estimand concordance;
3. correlated effect estimates in multi-arm and repeated-measure meta-analysis;
4. causal-identification conditions and longitudinal treatment-confounder feedback.

No canonical HRP or Universal files were edited.

## 2. Test group A — individual treatment effects are not identified by arm spreads

### A1. Identical arm marginals, different individual effects

Synthetic potential outcomes for four people:

- Control potential outcomes: [-1, -1, +1, +1]
- Treatment potential outcomes under pairing A: [-1, -1, +1, +1]
- Treatment potential outcomes under pairing B: [+1, +1, -1, -1]

In both pairings, the marginal treatment and control distributions have mean 0 and SD 1. But the individual effects differ:

| Pairing | Individual effects | Mean effect | SD of individual effects |
|---|---|---:|---:|
| A | [0, 0, 0, 0] | 0 | 0 |
| B | [+2, +2, -2, -2] | 0 | 2 |

**Assertion passed:** the observed marginal arm distributions are identical, yet one joint pairing has no individual-effect heterogeneity and the other has substantial heterogeneity. The missing cross-world covariance prevents identifying which pairing is true from a parallel-group trial's marginal arm distributions alone.

This is the key reason the historical HRP 20.6.54 claim about equal spreads was invalid; the 20.6.55 revision removed it.

### A2. Wider treated-arm sample spread can occur with a constant treatment effect

A finite population had baseline outcomes [0,0,0,1,1,1,2,2,2,3,3,3]. Every person had exactly the same individual treatment effect: +2. Under a random allocation of six people per arm (fixed synthetic seed 2), the observed values were:

- Treated: [2, 2, 5, 5, 5, 4], sample SD 1.472
- Control: [1, 2, 1, 1, 2, 0], sample SD 0.753

**Assertion passed:** the treated sample SD is almost twice the control sample SD despite a constant treatment effect for every individual. Chance composition in small randomized groups can produce an apparent spread difference.

### A3. Two-sided SD_D bounds and the SD_IR dispute

For a parallel-group trial, the marginal SDs sT and sC imply the Cauchy–Schwarz bounds:

- lower bound for SD_D: |sT − sC|
- upper bound for SD_D: sT + sC

The cross-world correlation remains unknown. Synthetic cases:

| sT | sC | SD_D lower bound | SD_D upper bound | Signed SD_IR statistic |
|---:|---:|---:|---:|---:|
| 1.0 | 1.0 | 0.0 | 2.0 | 0.000 |
| 1.5 | 1.0 | 0.5 | 2.5 | +1.118 |
| 1.0 | 1.5 | 0.5 | 2.5 | −1.118 |

**Assertions passed:**
- Equal marginal SDs do not imply homogeneous individual effects: the upper SD_D bound remains 2.0 when each arm SD is 1.0.
- A variance difference in either direction can yield a positive lower bound under the stated assumptions.
- A rule that only interprets wider treated-arm spread misses the wider-control-arm case.
- SD_IR is not an assumption-free point estimate of SD_D. It corresponds to a particular relationship between the unobserved potential outcomes. Caldwell et al. (2025) and the 2026 exchange dispute the assumptions and practical interpretation; the protocol should not silently choose one side.

### A4. Proposed wording disposition

Keep descriptive arm-level spread reporting. Do not infer who benefits, who does not, or that the mean fits most individuals. If a formal variance comparison is reported, identify the method, scale, baseline adjustment, uncertainty, prespecification and assumptions. Treat a variance difference as a possible signal or bound, not a direct responder classification. Equal variances and nonsignificant tests do not rule out treatment-effect heterogeneity.

The active methodological dispute must remain visible:
- Atkinson & Batterham's SD_IR approach is intended as a preliminary signal in parallel-group trials and has practical advantages.
- Caldwell et al. argue that SD_IR depends on an unobserved cross-world correlation and that two-sided SD_D bounds make this assumption explicit.
- Atkinson et al. reply that SD_D bounds depend on assumptions too, and that SD_IR is a useful special case; Caldwell et al. reply that SD_IR can be misleading unless its implied correlation is justified.

The synthetic tests establish the non-identifiability point; they do not settle the methodological dispute over the best estimator.

## 3. Test group B — noninferiority appraisal

### B1. Margin sensitivity

Synthetic new-minus-active estimate: −2 units, 95% CI [−4, 0].

The conventional noninferiority criterion in this parameterization is met only if the lower confidence limit is greater than −M.

| Margin M | Numerical result |
|---:|---|
| 3 | Fails |
| 4 | Fails at the boundary |
| 5 | Passes |

**Assertion passed:** the same trial result changes classification solely because the margin changes. A statistically passing margin is not necessarily clinically justified.

### B2. Active-control effect preservation

Assume the smallest plausible historical benefit of the active comparator versus placebo is M1 = 8 units. If the clinical rationale requires preserving at least 50% of that effect, the maximum acceptable loss is 4 units in this simplified example.

A margin of 5 would pass the numerical CI test above but would exceed the 4-unit preservation margin.

**Assertion passed:** margin acceptability and confidence-interval placement are separate checks. The margin must be justified by clinical importance and historical active-control evidence; a convenient numerical pass is insufficient.

The 50% figure is only a synthetic example, not a universal threshold.

### B3. Assay-sensitivity failure

Synthetic trial: the new treatment and active comparator both have no effect versus no treatment. Their between-group difference is 0, with a narrow 95% CI [−1, +1], and the nominal margin is 4.

The numerical CI criterion passes. However, the active comparator did not demonstrate its expected effect in the current trial, so assay sensitivity is absent.

**Assertion passed:** an apparent noninferiority result can be uninterpretable when the active control may have been ineffective or inadequately administered. Historical constancy, comparator dose/fidelity, population, adherence, endpoint, follow-up and trial conduct matter.

### B4. ITT/per-protocol discordance

Synthetic margin: 3 units.
- ITT 95% CI: [−2, 0] — numerical noninferiority criterion passes.
- Per-protocol 95% CI: [−5, −3] — criterion fails.

**Assertion passed:** discordant analysis populations should trigger investigation of adherence, crossover, post-randomization selection, missingness and estimand alignment. Neither ITT nor PP labels are self-explanatory proof. ICH E9(R1) requires the target estimand and intercurrent-event strategy to be defined; the analyses must be interpreted in relation to that estimand.

### B5. Proposed disposition

The Users' Guides Chapter 7 already contains the core clinical logic. HRP's gap is operationalization. A dedicated checklist should make the margin, M1/M2 or equivalent preservation logic, assay sensitivity, historical constancy, active-control fidelity, estimand/intercurrent-event strategy, analysis population and confidence-interval criterion traceable. Do not turn this into a universal “both ITT and PP must pass” rule without defining the estimand.

## 4. Test group C — meta-analysis dependence

### C1. Two treatment arms sharing one control

Synthetic three-arm trial: two treatment arms and one shared control, n=50 per arm, outcome SD=1. Two pairwise contrasts reuse the same control participants.

- Variance of each contrast: 0.04
- Covariance between contrasts from the shared control: 0.02
- Correct SE of their equal-weight average, accounting for covariance: 0.1732
- Naive SE if treated as independent: 0.1414

The naive SE is 18.35% smaller than the correct SE.

**Assertion passed:** treating correlated comparisons as independent overstates precision and can over-weight a multi-arm study.

### C2. Repeated outcomes/time points in the same participants

Synthetic two-effect example: each effect estimate has variance 1; correlation is 0.8 because the same participants contribute to both time points.

- Correct SE of the equal-weight average: 0.9487
- Naive independence SE: 0.7071

The naive SE is 25.46% smaller.

**Assertion passed:** repeated outcomes/time points require an explicit selection/combination hierarchy, multivariate or multilevel analysis, robust variance methods, or a sensitivity analysis over plausible correlations.

### C3. Cluster and crossover structures

The regression suite also requires:
- cluster-randomized studies: identify clustering and design effects before pooling;
- crossover studies: identify within-person correlation, period effects and carryover;
- independent subgroups: do not apply a shared-participant penalty where participants are genuinely disjoint;
- multiple outcomes/time points: separate selective outcome reporting from covariance/dependence;
- network or multivariate methods: verify that shared groups are represented once and covariance is handled.

These are test specifications; no clinical dataset or meta-analysis package was used in this pass to validate every model implementation.

### C4. Proposed disposition

Add a meta-analysis dependence/unit-of-analysis check separate from HRP's existing multiplicity rule. Multiplicity concerns multiple opportunities for analysis/selection; dependence concerns covariance among effect estimates and the precision of the synthesis. Both are needed.

## 5. Causal-inference source crosswalk and access boundary

### Current 19 August 2026 edition

The official author page says the online book can be revised without documenting every change and directs readers to the latest version. It links the 19 August 2026 PDF. The current PDF's indexed contents confirm:
- Chapter 19: time-varying treatments, sequential exchangeability and time-varying confounding;
- Chapter 20: treatment-confounder feedback;
- Chapter 21: g-methods for time-varying treatments;
- Chapter 22: target-trial emulation, ITT/per-protocol effects, sustained strategies and time zero.

The current PDF's accessible text from Chapters 3, 10 and 13 explicitly describes exchangeability, positivity and consistency as identifiability conditions. It also says that measurement error and model misspecification can bias estimates, and that the conditions are not empirically testable in full; expert knowledge and sensitivity analysis are needed.

**Access boundary:** the current 2026 PDF's indexed text was accessible through the early chapters and contents, but the current full text for the later Chapters 19–22 could not be opened or downloaded in this environment. The detailed explanation of treatment-confounder feedback and g-methods below was checked in the authors' earlier 2 January 2025 copy, not claimed as a full-text reading of the 2026 edition. The 2026 chapter-level comparison remains provisional until those chapters are retrieved.

### What If concepts versus HRP 20.6.54

| What If concept | Current HRP coverage | Disposition |
|---|---|---|
| Exchangeability | Confounding and omitted-confounder audits, design-specific confounding limits and sensitivity analysis are present; the formal identifying condition is not named. | Partial semantic coverage; add explicit assumption/limitations check. |
| Positivity/overlap | No explicit positivity or overlap requirement found in the loaded causal/statistical modules. | Candidate genuine gap. |
| Consistency / well-defined intervention | Strong operational coverage of exact intervention, dose, route, formulation, schedule, co-interventions, comparator composition and treatment versions. Formal counterfactual consistency is not named. | Substantially covered operationally; clarify formal implication rather than duplicate details. |
| Sequential exchangeability | No explicit rule for treatment assignment conditional on past treatment and covariate history at each time point. | Candidate gap for longitudinal treatment questions. |
| Time-varying confounding | HRP warns that self-controlled designs do not automatically avoid it; broader confounding and temporal rules apply. | Partial coverage. |
| Treatment-confounder feedback | No explicit recognition that past treatment can change a later confounder that predicts subsequent treatment and outcome, making conventional adjustment potentially biased. | Candidate genuine gap. |
| G-methods | No named method routing for longitudinal treatment-confounder feedback. | Conditional method-routing gap, not a universal requirement. |
| Target trial / time zero | HRP requires target-trial logic and explicit time zero, eligibility, comparator and follow-up alignment. | Substantial existing coverage; test for complete protocol elements and immortal-time bias. |

### Why treatment-confounder feedback matters

In a longitudinal study, earlier treatment can change a biomarker or disease state; that state then predicts later treatment and outcome. Ordinary regression adjustment for the time-varying state can block part of the earlier treatment effect or introduce selection bias. The earlier 2025 *What If* edition describes this structure in Chapter 20 and the use of g-methods in Chapter 21. The current 2026 contents retain those dedicated chapters, but their updated text remains uninspected.

The appropriate protocol trigger is not “use g-methods in every cohort.” It is: when treatment or exposure strategies vary over time and a time-varying confounder may be affected by prior treatment, explicitly assess treatment-confounder feedback and whether conventional adjustment identifies the target effect. If not, consider g-methods or another justified design/estimand, and state the extra assumptions.

## 6. Overall regression-suite result

At the initial checkpoint, seven numerical assertions had passed; after adding the three cases in Section 9, the suite totals ten passed assertions:
1. equal marginal distributions can conceal different individual-effect distributions;
2. randomization can produce wider treated-arm sample spread under a constant treatment effect;
3. equal, treatment-wider and control-wider variances yield different SD_D bounds and expose the one-sided HRP rule's limitation;
4. a noninferiority conclusion changes with the margin;
5. numerical noninferiority can pass without assay sensitivity;
6. ITT and PP disagreement must not be hidden;
7. shared-control and repeated-measure dependence can make naive standard errors materially too small;
8. [cluster randomization](#c5-cluster-randomized-trial) can make an individual-level independence calculation understate the standard error;
9. [truly disjoint subgroups](#c6-independent-subgroups) require no dependence adjustment in the worked case;
10. [ignoring crossover pairing](#c7-paired-crossover) can inflate the standard error.

The test suite supports narrowing the HRP SpreadOfIndividualResults rule, adding explicit NI appraisal and meta-analysis dependence checks, and making the causal identification assumptions more explicit. It does not itself validate a new estimator, resolve the SD_IR/SD_D dispute, or settle the current 2026 *What If* longitudinal chapter wording.

## 7. Next steps

1. Retrieve the full 19 August 2026 Chapters 19–22 and reconcile them against the earlier 2025 text.
2. Expand the regression suite to test measurement error, baseline imbalance, differential attrition, independent subgroups, cluster trials, crossover carryover, and sensitivity to the unobserved potential-outcome correlation.
3. Have an independent reviewer inspect the proposed HRP wording against all equivalent existing modules.
4. Present the proposals to the owner before changing any canonical protocol.

## 8. Source links

- Current author page and latest-version notice: https://miguelhernan.org/whatifbook
- Current 19 August 2026 PDF: https://miguelhernan.org/s/hernanrobins_WhatIf_19aug26.pdf
- Earlier 2 January 2025 edition (used only for detailed Chapter 20/21 text in this pass): https://static1.squarespace.com/static/675db8b0dd37046447128f5f/t/677676888e31cc50c2c33877/1735816881944/hernanrobins_WhatIf_2jan25.pdf
- Galanter et al. (2024), https://pmc.ncbi.nlm.nih.gov/articles/PMC11299035/
- Caldwell et al. (2025), https://pmc.ncbi.nlm.nih.gov/articles/PMC13035211/
- Atkinson et al. (2026), https://doi.org/10.1152/japplphysiol.01002.2025
- Caldwell et al. (2026), https://doi.org/10.1152/japplphysiol.00059.2026
- Puhan et al. (2006) didgeridoo RCT, https://pmc.ncbi.nlm.nih.gov/articles/PMC1360393/
- Cochrane Handbook, Chapter 6, https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-06
- Cochrane Handbook, Chapter 23, https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-23



## 9. Additional dependency regression cases

Three more deterministic assertions were run after the initial memo draft:

### C5. Cluster-randomized trial

Synthetic cluster size m=10 and intracluster correlation ICC=0.10:

- Design effect = 1 + (m−1)×ICC = 1.9.
- Correct SE is multiplied by √1.9 = 1.378 relative to an analysis that incorrectly treats all individuals as independent.
- Ignoring clustering understates the correct SE by approximately 27.45%.

**Assertion passed.** Cluster structure must be identified and handled; the exact correction depends on the design and analysis.

### C6. Independent subgroups

Two truly disjoint subgroups each contribute an effect estimate with variance 0.04 and covariance 0.

- Correct variance of their equal-weight average: 0.02.
- Independence calculation: 0.02.

**Assertion passed.** Do not apply a dependence penalty where participants are genuinely independent. The audit must establish actual overlap, not infer it from a shared paper.

### C7. Paired crossover

Two within-person measurements each have variance 1 and within-person correlation 0.8.

- Correct variance of the paired difference: 0.4.
- Incorrect independent-groups variance: 2.0.
- Treating the paired measurements as independent inflates the SE by a factor of √5 ≈ 2.236 in this example.

**Assertion passed.** Dependence does not always make naive intervals too narrow. The direction depends on the design and estimand. The meta-analysis audit must identify the covariance structure rather than use a blanket “correlation narrows intervals” rule.

The executed regression suite now contains ten assertions across individual effects, noninferiority, shared controls, repeated outcomes, clustering, independent subgroups and crossover structure.


## 10. Additional current-edition text verification

The current 19 August 2026 PDF's accessible early chapters directly support two points beyond the contents page: Chapter 1 says individual causal effects are generally not identifiable because only one potential outcome is observed per person; Chapter 3 gives the formal positivity condition and notes that positivity can sometimes be empirically verified. Early cross-references also state that g-methods are the methods of choice for time-varying treatment/confounder settings when conventional stratification can induce selection bias.

The full Chapter 19–22 text remains inaccessible through the current PDF extraction and screenshot route. Therefore, the longitudinal disposition is strengthened by the current book's early cross-references, but the exact updated wording of those later chapters remains unchecked.


## 11. Additional literature check for the causal-identification branch

OpenAlex's all-journals index returned 19 relevant records from 7,839 hits for the combined positivity, exchangeability and time-varying-confounding query. Two PubMed abstracts were read:
- Cole & Hernán 2008 (PMID 18682488 / PMCID PMC2732954): IP weighting for marginal structural models requires consistency, exchangeability, positivity and correct weight-model specification; it can address measured time-varying confounders affected by prior exposure, with diagnostics and sensitivity analysis.
- Naimi et al. 2011 (PMID 21747286 / PMCID PMC3155387): marginal structural models were less biased in most simulated scenarios, but did not fully resolve bias under nonpositivity.

Both full-text acquisition routes timed out; these are abstract-level sources. The evidence therefore supports a conditional method-routing rule, not a blanket promise that g-methods solve all longitudinal confounding.
