# Evidence memo 05 — *Introduction to Meta-Analysis* detailed review, including unlisted supplemental chapters

Date: 2026-12-05
Status: interim; full technical review still in progress
Source: attached Borenstein, Hedges, Higgins & Rothstein, *Introduction to Meta-Analysis*, 2nd ed. (2021).
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

Section 6's term scan is specifically HRP 20.6.54. In both newer snapshots `MissingStudiesAndPredictionIntervals` explicitly mentions random-effects pooling, missing studies/outcomes, small-study effects, funnel-plot limitations and sensitivity checks; `ResultsThatDependOnAnalysisChoices` addresses analytic choice, and `MinimalImportantDifferenceAndCoreOutcomes` rejects generic scale cutoffs as a default. The remaining model-estimand, correlated estimates/shared controls, specialized estimator, τ², meta-regression and ROB-ME issues are more specific than those general rules. `Multiplicity` and research unit-of-analysis/overlapping-cohort requirements do not specify covariance-aware synthesis. See [six-method decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules). The owner did not choose a full meta-analysis conduct checklist.

**Original audit record follows (historical).**

## 1. Correction to earlier chapter count

The printed table of contents (PDF pages 4–12) lists 49 main chapters in Parts 1–11. However, the supplied 537-page PDF contains three additional unlisted chapters after Chapter 49:
- Chapter 50: How to Explain the Results of an Analysis (PDF p. 480 onward)
- Chapter 51: Software for Meta-Analysis (PDF p. 508 onward)
- Chapter 52: Web Sites, Societies, Journals, and Books (PDF p. 510 onward)

The first memo's statement that the PDF contains 49 chapters should be read as “49 chapters listed in the printed contents”; the supplied PDF actually includes 52 chapter-labelled sections. The unlisted supplemental material is important, especially Chapter 50's worked reporting examples and Chapters 51–52's software/resource disclosures.

## 2. Chapter-level map of all 52 chapter-labelled sections

The table below identifies the main method and its potential relevance to AskRigor. Chapters marked “overview” or “concluding remarks” are still useful for the book's conceptual structure, but are not independent statistical methods.

| Ch. | Printed title | Main content / potential AskRigor use |
|---|---|---|
| 1 | How a Meta-Analysis Works | Study-specific effect size and variance, precision weighting, summary effect and true-effect dispersion. Helps distinguish estimate, precision and heterogeneity. |
| 2 | Why Perform a Meta-Analysis | Avoid narrative “arithmetic with words” and significance vote counting; accumulate evidence, increase precision and examine consistency. AskRigor must preserve structured non-meta-analytic synthesis when pooling is inappropriate. |
| 3 | Overview | Introduces effect-size and precision concepts; use as navigation, not a separate rule. |
| 4 | Effect Sizes Based on Means | Raw mean differences versus standardized mean differences; same-scale requirement for raw MD; standardization permits combining different scales but may obscure clinical meaning. |
| 5 | Effect Sizes Based on Binary Data (2×2 Tables) | Risk ratio, odds ratio and risk difference; relative and absolute measures answer different questions. Always recover baseline risks and absolute effects for interpretation. |
| 6 | Effect Sizes Based on Correlations | Correlation as effect size, Fisher z transformation and back-transformation; useful for social/behavioral evidence. |
| 7 | Converting Among Effect Sizes | Converts means, binary and correlation metrics, but the authors warn that studies using different measures may differ substantively. Conversion does not establish that synthesis is meaningful. |
| 8 | Factors that Affect Precision | Sample size, design, matching, clustering and effect-size-specific variance; more precise studies carry more statistical information but precision is not freedom from bias. |
| 9 | Concluding Remarks | Recaps effect size and precision; no separate method. |
| 10 | Overview | Introduces fixed-effect and random-effects models; important to distinguish their estimands. |
| 11 | Fixed-Effect Model | Assumes a common true effect; all observed dispersion attributed to sampling error; weights emphasize precision. |
| 12 | Random-Effects Model | Assumes true effects are sampled from a distribution; estimates its mean while accounting for within-study error and between-study variation. |
| 13 | Fixed-Effect Versus Random-Effects Models | Clarifies common-effect versus mean-of-distribution estimands, weight differences, interval widths, model choice and why choosing based on heterogeneity significance is a mistake. Also discusses a “fixed-effects” (plural) approach for finite sets of study-specific effects. |
| 14 | Worked Examples (Part 1) | Worked calculations for standardized mean differences, odds ratios and correlations; useful for validating effect-size extraction and software calculations. |
| 15 | Overview | Introduces heterogeneity as variation in true effects plus sampling error. |
| 16 | Identifying and Quantifying Heterogeneity | Q, I², τ² and related indices; distinguish tests of heterogeneity from magnitude and clinical implications. |
| 17 | Prediction Intervals | Separates CI for mean effect from PI for true effects in new comparable settings; helps avoid overgeneralizing a pooled mean. |
| 18 | Worked Examples (Part 2) | Applied heterogeneity calculations; useful for reproducibility checks. |
| 19 | An Intuitive Look at Heterogeneity | Explains why Q and I² do not directly describe the range of true effects; emphasizes prediction intervals. |
| 20 | Classifying Heterogeneity as Low, Moderate, or High | Strongly discourages low/moderate/high labels based on I²; these can mislead because the same I² can correspond to different absolute dispersion and clinical importance. |
| 21 | Subgroup Analyses | Study subgroup comparisons; distinguish within-study from between-study subgroup comparisons and account for independence/confounding. |
| 22 | Meta-Regression | Study-level moderator analysis, including model and variance explained; interpret as association, not participant-level causal effect. |
| 23 | Notes on Subgroup Analyses and Meta-Regression | Explicitly states moderator relationships are observational even if every included study is randomized; warns about multiplicity, low power and interpreting nonsignificance as no difference. |
| 24 | Looking at the Whole Picture | Emphasizes mean plus dispersion; prediction interval and substantive interpretation, not pooled mean alone. |
| 25 | Limitations of the Random-Effects Model | Random-effects “almost invariably” recommended for published-literature studies if inference is to a universe of comparable studies, but the universe may be unclear or not relevant; model needs enough studies; random-effects weights smaller studies more heavily. |
| 26 | Knapp-Hartung Adjustment | Small-k random-effects inference; normal/Z intervals may be too narrow; Knapp-Hartung often widens uncertainty, especially with few studies. |
| 27 | Overview | Introduces dependent/complex effect-size data structures. |
| 28 | Independent Subgroups Within a Study | Independent subgroup data can contribute independent information; compare subgroups within study where possible to avoid between-study confounding. |
| 29 | Multiple Outcomes or Time-Points Within a Study | Repeated outcomes/timepoints from the same participants are dependent; account for correlations or synthesize carefully. Treating them as independent overweights the study and misstates precision. |
| 30 | Multiple Comparisons Within a Study | Multiple intervention arms sharing one control create correlated estimates; avoid counting the same control group repeatedly as independent; direct treatment A-vs-B comparisons can be preferable. |
| 31 | Notes on Complex Data Structures | Further issues around dependency and multi-arm designs; motivates multilevel, multivariate or robust variance approaches. |
| 32 | Overview | Introduces other issues. |
| 33 | Vote Counting — A New Name for an Old Problem | Significance vote counting is invalid; nonsignificance is not absence of effect. |
| 34 | Power Analysis for Meta-Analysis | Power depends on number of studies as well as participants and between-study variance; moderator/heterogeneity analyses often have low power. |
| 35 | Publication Bias | Distinguishes publication bias from small-study effects; funnel asymmetry can have multiple causes; adjustment methods are sensitivity analyses, not estimators of the true effect. |
| 36 | Overview | Introduces issues related to effect size. |
| 37 | Effect Sizes Rather Than p-Values | Synthesize effect sizes and their uncertainty rather than discrete p-values. |
| 38 | Simpson's Paradox | Do not pool raw totals across studies and then compute a single effect; calculate study-specific effects then synthesize to avoid aggregation reversals/confounding. |
| 39 | Generality of the Basic Inverse-Variance Method | Inverse-variance meta-analysis applies broadly where point estimates and variances exist; individual participant data meta-analysis offers flexibility; Bayesian methods permit complex models but require explicit priors. |
| 40 | Overview | Introduces further methods. |
| 41 | Meta-Analysis Methods Based on Direction and p-Values | Sign tests and p-value combination can answer limited null-hypothesis questions when effect-size synthesis is impossible; they do not estimate effect magnitude. Distinguish these from invalid significance vote counting. |
| 42 | Further Methods for Dichotomous Data | Mantel-Haenszel and Peto methods; may handle sparse/zero-cell data without arbitrary continuity corrections, but assumptions and suitability must be checked. |
| 43 | Psychometric Meta-Analysis | Artifact corrections for measurement error/restriction of range; specialized, assumption-heavy and can increase estimated effects. Do not generalize to ordinary clinical meta-analysis. |
| 44 | Overview | Introduces meta-analysis in context. |
| 45 | When Does It Make Sense to Perform a Meta-Analysis? | Synthesis must match research question and target population; distinguish summary-effect goal from dispersion/moderator goal; small numbers of studies limit τ² estimation. |
| 46 | Reporting the Results of a Meta-Analysis | Tailor report to consistency/dispersion; include forest plots; sensitivity analyses for inclusion criteria, model assumptions and missing data; show robustness. |
| 47 | Cumulative Meta-Analysis | Shows evidence accumulation over time or other study ordering; is a display mechanism, not itself a test of temporal change; repeated looks require multiplicity/monitoring caution if stopping based on results. |
| 48 | Criticisms of Meta-Analysis | Addresses one-number summaries, file-drawer, apples/oranges, garbage-in/garbage-out, ignored studies, disagreement with RCTs and poor execution. Many criticisms apply to narrative reviews too; valid limitations must be addressed, not dismissed. |
| 49 | Comprehensive Meta-Analysis Software | Worked use of CMA; software screenshots and example outputs; authors disclose financial interests in the software. Software outputs must be independently validated. |
| 50 | How to Explain the Results of an Analysis (unlisted in contents) | Provides structured report examples: overview, mean effect, variation/PI, moderator results and context. Valuable output template, but contains potential overstatements discussed below. |
| 51 | Software for Meta-Analysis (unlisted in contents) | Describes CMA, metafor, Stata and RevMan; full disclosure that authors developed CMA and some have financial interest. Version information is stale. |
| 52 | Web Sites, Societies, Journals, and Books (unlisted in contents) | Resource directory including Cochrane, Campbell, journals, software, SRDR+, RobotReviewer and books. Many links/databases are dated and must be rechecked before recommending. |

## 3. Important detailed findings and limitations

### 3.1 Effect-size conversions do not solve substantive incompatibility

Chapter 7 allows conversion among means, binary outcomes and correlations. This is a mathematical convenience, not a license to pool different constructs, populations or estimands. The chapter explicitly warns that different measures may differ in substantive ways. AskRigor should never let a conversion formula decide clinical or conceptual comparability.

### 3.2 Precision weighting is not quality weighting

Chapters 1 and 8 explain that more precise studies receive more weight. This is a statistical property, not a methodological-quality judgment. A large, precise but biased study can dominate an inverse-variance synthesis. AskRigor must not confuse sample size/precision with low risk of bias or high certainty.

### 3.3 Fixed-effect, fixed-effects and random-effects terminology is hazardous

Borenstein distinguishes:
- fixed-effect (singular): one common true effect across all studies;
- fixed-effects (plural): study-specific effects treated as fixed, with inference limited to the included studies;
- random-effects: true effects drawn from a distribution, with inference to a mean and dispersion.

Other sources use “fixed-effect” and “fixed-effects” inconsistently. Cochrane's current Handbook generally uses fixed-effect for the common-effect model. AskRigor should define the estimand and model assumptions rather than rely on model labels alone.

Chapter 13 says model choice must not be based on the heterogeneity test and that a strategy of moving from fixed-effect to random-effects only when the heterogeneity test is significant is a mistake. Chapter 25 later says random-effects is “almost invariably” the model for studies sampled from the published literature. These are not necessarily logically inconsistent: one statement rejects a test-driven decision; the other recommends a model based on the inferential target and assumed study universe. But Chapter 25 is much more prescriptive than current Cochrane's no-universal-model position.

### 3.4 Prediction intervals are useful but not assumption-free

Chapters 17, 19 and 24 strongly recommend prediction intervals because they translate heterogeneity into the range of true effects expected in new comparable settings. They correctly distinguish the CI for the mean from the PI for the distribution of true effects.

Caveats:
- The PI relies on a model for the true-effect distribution (often normal on a transformed scale).
- With few studies, τ² and PI are poorly estimated.
- A PI for a poorly defined “universe of comparable studies” may be meaningless.
- A prediction interval does not automatically establish transportability to a different target population or intervention program.
- τ and τ² are absolute heterogeneity measures; the book's claim that the PI is the only statistic directly addressing effect variation is stronger than necessary. τ/τ² also describe absolute between-study dispersion, though the PI is often easier to interpret clinically.

### 3.5 I² categories

Chapter 20 strongly discourages classifying heterogeneity as low/moderate/high from I² alone. It argues the same I² can correspond to very different absolute dispersion and clinical meaning. Cochrane also warns that simple thresholds should be avoided, though it provides rough contextual ranges. AskRigor's current Heterogeneity rule is closer to the book's position: inspect the substantive sources, model choice and PI, not a threshold label.

### 3.6 Meta-regression is ecological and observational

Chapter 23 explicitly says study-level moderator analyses are observational even when all included studies are RCTs. A study-level association between dose and effect is not proof that individual participants respond differently at higher doses. Low power and multiple testing mean nonsignificance cannot establish no moderator effect.

AskRigor should separate:
- participant-level effect modification tested within randomized trials;
- individual participant data meta-analysis;
- aggregate study-level meta-regression;
- ecological associations across studies.

### 3.7 Dependent effect sizes

Chapters 28–31 are especially valuable and reveal a gap in HRP's current statistical checklist:
- multiple outcomes/timepoints from the same participants are correlated;
- multiple treatment arms sharing a control create dependent estimates;
- independent subgroups can be counted separately only when truly independent;
- using a zero correlation by default can overstate variance and understate precision in some contrasts, while ignoring dependency can understate variance and overstate precision;
- direct treatment A-vs-B contrasts may be preferable to subtracting two comparisons that share a control.

The HRP XML currently contains a Multiplicity rule for outcomes/timepoints, but no explicit meta-analysis rule for dependent effect sizes, shared controls or multivariate/multilevel methods. This is a real gap if AskRigor interprets or performs quantitative meta-analysis. The protocol need not prescribe one estimator; it should require checking dependence and not count correlated estimates as independent.

### 3.8 Publication bias versus small-study effects

Chapter 35 is methodologically cautious:
- a relationship between study size and effect size is a small-study effect, not automatically publication bias;
- true effects may differ in smaller studies;
- trim-and-fill and other adjustments cannot reveal the correct effect size;
- adjusted results should be presented as sensitivity analyses.

This is compatible with Cochrane ROB-ME, which provides a more structured assessment of missing evidence within and across studies. AskRigor should distinguish study non-reporting, outcome non-reporting, small-study effects and other mechanisms rather than use “publication bias” as a catch-all.

### 3.9 Significance vote counting versus p-value combination

Chapter 33 rejects counting significant versus nonsignificant studies. Chapter 41 nevertheless describes sign tests and p-value combination as limited methods when effect-size synthesis is impossible. This is not a contradiction if their purposes are kept separate:
- vote counting by significance discards effect magnitude and treats nonsignificance as no effect;
- formal p-value combination tests a global null but does not estimate effect magnitude;
- effect-size synthesis is preferred when valid effect estimates are available.

### 3.10 Simpson's paradox

Chapter 38 says to calculate effect sizes within each study and then synthesize them, rather than pooling all raw participants across studies and calculating one aggregate effect. This protects against confounding from different baseline rates and allocation proportions across studies. This aligns with HRP's confounding and comparator-lineage safeguards and should be part of any meta-analysis audit.

### 3.11 Rare events

Chapter 42 describes Mantel-Haenszel and Peto methods, including handling zero cells without arbitrary continuity corrections. This can help when assessing rare harms, but no method is universally best. AskRigor should inspect sparse data, imbalance, event rarity, treatment effects, and estimator assumptions rather than accept a pooled odds ratio without checking the method.

### 3.12 Meta-analysis purpose and study comparability

Chapter 45 says whether synthesis is meaningful depends on the question. If estimating a summary effect, populations/interventions should match the target; if explaining dispersion, the analysis must include studies relevant to the moderator question. Technical differences may be addressed statistically, but substantive differences cannot be erased by conversion or random-effects modeling. This aligns with AskRigor's estimand and intervention/comparator congruence rules.

### 3.13 Cumulative meta-analysis

Chapter 47 treats cumulative meta-analysis as a display of evidence accumulation, not itself a test of temporal change. If the question is whether effects change over time, use a moderator analysis; if repeated looks are used to decide when to stop adding studies, account for multiplicity. AskRigor can use cumulative evidence timelines to identify whether conclusions changed, but must not treat sequential updates as independent confirmatory tests.

## 4. Internal inconsistencies or overstatements within the attached book

### BORENSTEIN-01 — Chapter 35 versus Chapter 49 on publication bias

Chapter 35 carefully says small-study effects may have causes other than publication bias, and adjustment methods cannot identify the correct effect. Chapter 49, in the statin example, says it is “likely” that studies are missing due to publication bias “since this is typically the case,” then uses trim-and-fill to estimate two missing studies.

This is stronger than the Chapter 35 caution and is not established merely by funnel asymmetry or trim-and-fill. The authors should have described missing evidence as a possibility and distinguished publication bias from other small-study effects. Classification: tension/overstatement in an illustrative reporting example.

### BORENSTEIN-02 — Chapter 23 versus Chapter 49 on causal-sounding meta-regression language

Chapter 23 explicitly says study-level meta-regression is observational and cannot establish causality, even if all studies are randomized. Chapter 49's ADHD example says each 1 mg dose increase “increases” effect size and SUD status “increases” or lowers predicted effect size, without foregrounding the ecological nature of the relationship.

This wording risks causal interpretation. It should say “was associated with” and explain that study-level dose and SUD differences may be confounded. Classification: inconsistent communication/interpretation, not necessarily a contradiction in the underlying model.

### BORENSTEIN-03 — Chapter 50's standardized-effect labels versus threshold-based clinical interpretation

Chapter 50 labels standardized mean differences 0.20, 0.50 and 0.80 as small/moderate/large or trivial/moderate/large. It converts these to VAS pain points using a particular SD of 20. Those thresholds are context-specific conventions, not universal patient-important thresholds. Current GRADE guidance requires explicit outcome-specific thresholds, and AskRigor should not use Cohen-style labels as clinical importance without validation.

### BORENSTEIN-04 — Chapter 50's confidence-interval explanation

Chapter 50 says a confidence interval tells us that the mean effect in the universe of comparable studies “could fall anywhere in this range.” This is a common informal description but not the strict frequentist interpretation. AskRigor should explain 95% CIs by reference to the long-run coverage of the procedure and distinguish them from Bayesian credible intervals. It should not copy the wording uncritically.

### BORENSTEIN-05 — Chapter 25's “almost invariably” random-effects recommendation

This is stronger than the more conditional model-choice guidance in Chapter 13 and current Cochrane. It is not strictly inconsistent if the target is generalization to a distribution of comparable studies, but it risks becoming a universal default. AskRigor should adopt estimand-first model choice, not a rule that published-literature studies automatically require random effects.

## 5. Potential AskRigor improvements from this book

1. Add an explicit dependency audit for meta-analysis: repeated outcomes/timepoints, multiple arms/shared controls, overlapping subgroups, cluster/crossover designs, and effect-size covariance.
2. Require the synthesis target to be explicit: common effect, mean of a distribution, finite-set study effects, or distribution/heterogeneity.
3. Require model choice rationale independent of heterogeneity test; report assumptions and sensitivity where model choice materially changes conclusions.
4. Prefer absolute heterogeneity and prediction intervals where estimable; do not label I² low/moderate/high as a substantive conclusion.
5. Require PI caveats when few studies or an unclear target universe make it unreliable.
6. Distinguish small-study effects from publication bias; use ROB-ME for meta-analysis missing evidence and report trim-and-fill/selection adjustments as sensitivity analyses only.
7. Prohibit significance vote counting, but allow formal p-value combination only when effect-size synthesis is impossible and the limited null-hypothesis question is explicit.
8. Ensure each study's effect is computed within study before synthesis; do not pool raw totals across studies when study-level baseline rates or allocations differ.
9. Audit multiple outcomes, time points and multi-arm trials for dependency; avoid double-counting and false precision.
10. Distinguish study-level meta-regression from individual-level effect modification and causal moderators.
11. Use cumulative meta-analysis to describe evidence evolution, not as repeated independent hypothesis tests.
12. Treat Cohen-style SMD labels as context-specific and not substitutes for validated MCIDs or GRADE thresholds.
13. Audit meta-analysis software versions, estimators, defaults, missing-data handling and reproducibility. Do not rely solely on screenshots or outputs from a vendor's own software.
14. Include a structured output template: overview/question/target; number and type of studies; effect-size metric; mean effect and absolute translation; CI; heterogeneity statistics; τ/τ²; prediction interval; clinical threshold; subgroup/moderator caveats; missing evidence; sensitivity analyses; and applicability.
15. For rare events, inspect zero-cell handling, continuity correction, event imbalance and the chosen estimator.

## 6. December 5 HRP gap check from canonical XML

The HRP canonical XML (main, HRP 20.6.54) was searched for the relevant terms:
- It has a general Multiplicity rule covering multiple outcomes/timepoints and a Heterogeneity rule requiring inspection of population, burden, dose, formulation, endpoint, study quality, surveillance, model choice and prediction intervals.
- It does not explicitly mention dependent effect sizes, shared control groups, multi-arm covariance, cluster-randomized design, Mantel-Haenszel, Peto, fixed-effect or random-effects estimands, vote counting, p-value combination, cumulative meta-analysis, meta-regression, τ² or ROB-ME.
- It has one MultiArmComparatorTrial design label, but that is about choosing trial arms for causal contrasts, not the meta-analysis dependency problem.
- It does not currently prescribe quantitative meta-analysis calculations, so the proper change may be an audit rule for interpreting published meta-analyses rather than an instruction to perform advanced synthesis.

This is a meaningful coverage gap for interpreting published meta-analyses, but not necessarily a defect if AskRigor's scope is to summarize existing synthesis rather than compute one. A future rule should require recognition and disclosure, not force AskRigor to perform multivariate meta-analysis without the data or expertise.

## 7. Supplemental Chapter 50 reporting cautions

Chapter 50 provides a useful reporting structure:
- Overview: study count, effect measure, rationale for model and target universe.
- Mean effect: effect estimate, CI, absolute translation and null test.
- Variation: Q, I², τ², τ, prediction interval and distribution of true effects.
- Moderator results: dose and other study-level variables.
- Missing evidence: sensitivity analysis.

But it explicitly says the examples illustrate statistical issues and must not be used as evidence about the efficacy or safety of the named interventions; readers must consult original papers.

Chapter 50's 0.20/0.50/0.80 thresholds are teaching conventions.

In Chapter 49's worked CMA examples, the dose/SUD meta-regression needs ecological caveats. Chapter 49's assumption that missing studies likely reflect publication bias should be qualified by Chapter 35's discussion of other causes of funnel asymmetry.

## 8. Supplemental Chapters 51–52: software and resource directory

Chapter 51 describes:
- Comprehensive Meta-Analysis (CMA)
- metafor (R)
- Stata
- RevMan

The authors disclose that they developed CMA and have financial interests in it. Chapter 52 repeats disclosure for CMA and related workshops. This is commendably transparent, but the book's screenshots and worked examples are all CMA-based. AskRigor should not treat CMA as a neutral default; independent reproduction using metafor or another validated implementation is desirable.

The software chapter's version details are stale (it discusses a next release scheduled for 2021). Chapter 52's website directory is also historical. Some entries, such as DARE/NHS EED, CRD databases, old AHRQ links and RobotReviewer, require current availability checks before recommendation. The directory is useful as a bibliography seed, not a current vetted tool list.

## 9. Reading-depth disclosure

This memo is based on:
- Full contents pages and all available chapter “Summary Points” pages found in the uploaded PDF.
- Targeted full-text reading of Chapters 13, 17, 19–20, 23–26, 29–30, 33–35, 38, 41–43, 45–49, and 50–52.
- Cross-checks against current Cochrane Handbook and GRADE Book material.

It is not a claim that every page of the 537-page PDF has been read line-by-line. Additional chapters and source references can be expanded if they become decision-relevant.
