# Evidence memo 05 — random-effects model choice, I² interpretation, and Cochrane/Borenstein tensions

Date: 2026-12-05
Status: active; source comparison in progress
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

Section 7's older coverage scan is dated. `Heterogeneity` and `MetaAnalysisInputQuality` persist, and `MissingStudiesAndPredictionIntervals` in both snapshots now explicitly addresses random-effects prediction intervals, missing studies/outcomes, small-study effects and funnel-plot limits. This is the narrower approved rule ([six methods decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules)); it does not prescribe a model estimand, τ² estimator, general minimum study count beyond useful prediction/funnel limits, or I² thresholds. No universal random-effects default was adopted.

**Original audit record follows (historical).**

## 1. Source versions checked

- Borenstein, Hedges, Higgins and Rothstein, *Introduction to Meta-Analysis*, 2nd ed. (2021), Chapters 17, 19, 20, 23, 25 and 26. Attached PDF, full text inspected by targeted page extraction and search.
- Cochrane Handbook for Systematic Reviews of Interventions, Chapter 10, version 6.5.1, last updated November 2026.
- HRP 20.6.54 (2026-12-03), especially StatisticalAndClinicalInterpretation, EvidenceLayers and StudyMethodReliabilityGate.

## 2. Fixed-effect versus random-effects: real difference in emphasis

### Borenstein Chapter 25

Chapter 25 says that when studies are pulled from the literature, the random-effects model is “almost invariably” the model that should be used. It argues that random-effects is appropriate when the goal is to infer to a universe of comparable studies and describe both the mean and dispersion of true effects.

But the chapter also gives five assumptions:
A. The universe for inference is clearly defined and relevant to policy.
B. The studies performed are a random sample from that universe.
C. The included studies are an unbiased sample of studies performed.
D. There are enough studies to estimate between-study variance reliably.
E. True effects follow an appropriate distribution (the usual assumption is normality).

The chapter admits these assumptions are often violated in literature-derived meta-analyses. It calls this a “useful fiction”: the model gives a framework for thinking about mean and dispersion, but the analyst must assess how assumption violations affect results. It also notes that the intended universe may not be well defined, may not be the universe actually sampled, and may not be the policy-relevant universe. With only two or three studies and a broad universe, it describes the model as untenable and discusses difficult alternatives, including wide Knapp–Hartung intervals, a fixed-effects model explicitly restricted to included studies, or a forest plot without a summary estimate.

### Cochrane Chapter 10 (November 2026)

Cochrane defines fixed-effect as estimating a typical intervention effect under a common-effect assumption, and random-effects as estimating an average across an assumed distribution of effects. It states that it does not make a universal recommendation between the models.

It recognizes the argument for random-effects because identical true effects across studies are often implausible. However, it also emphasizes:
- A random-effects model gives relatively more weight to smaller studies.
- If smaller studies systematically differ because of publication bias or within-study bias, random-effects can exacerbate the bias.
- Where funnel plot asymmetry is present, both fixed-effect and random-effects may be problematic.
- Authors may present both, neither, or perform sensitivity analysis addressing small studies.
- Model choice must never be based on the heterogeneity test.
- Random-effects does not remove heterogeneity; the mean and its confidence interval do not describe the width of the effect distribution.
- Prediction intervals are useful but depend on assumptions and can be unstable with few studies.

### Classification of model-choice guidance

This is a real difference in prescriptiveness, not a disagreement about the mathematical definition of the models. Borenstein gives a strong general preference for random-effects when the literature is the sampling frame; Cochrane's current intervention-review guidance deliberately avoids a universal recommendation and puts greater emphasis on bias from small studies and funnel asymmetry.

Neither source says that random-effects automatically fixes heterogeneity or that model choice can be delegated to a heterogeneity p-value.

### Implications for AskRigor model choice

AskRigor should not encode “always random effects” or “random effects whenever I² is nonzero.” It should require:
1. The target estimand: common effect among included studies, mean effect across a defined distribution, or another target.
2. The universe to which the result is intended to generalize.
3. Whether the included studies plausibly represent that universe and whether selection/publication bias is likely.
4. How small-study weighting affects the result.
5. Whether the studies are sufficiently comparable for a clinically meaningful synthesis.
6. Sensitivity to fixed-effect and random-effects models when the choice could change interpretation.
7. The width of the distribution (e.g. prediction interval) separately from uncertainty around the mean.

## 3. I² and “low/moderate/high” heterogeneity labels

### Borenstein Chapter 20

The chapter strongly discourages classifying heterogeneity as low, moderate or high based on I². It argues that I² is a relative measure of the proportion of observed dispersion attributable to heterogeneity rather than sampling error; it does not express the absolute magnitude of effect variation. The same I² can correspond to very different substantive amounts of heterogeneity depending on the precision and scale of the studies. It recommends focusing on absolute heterogeneity measures, such as τ or τ², and the distribution/prediction interval.

### Cochrane Chapter 10

Cochrane states that thresholds for interpreting I² can be misleading and that simple thresholds should be avoided. It nevertheless supplies a rough guide for randomized trials:
- 0–40%: might not be important;
- 30–60%: may represent moderate heterogeneity;
- 50–90%: may represent substantial heterogeneity;
- 75–100%: considerable heterogeneity.

Cochrane explicitly says these ranges overlap, and interpretation depends on magnitude and direction of effects and strength of evidence; uncertainty in I² is substantial with few studies. It warns that χ² has low power with few/small studies, so a nonsignificant result is not evidence of no heterogeneity, while many studies can make the test detect clinically unimportant variation.

### Classification of I² guidance

Borenstein's categorical rejection is stronger than Cochrane's qualified use of rough ranges. This is a genuine difference in how to communicate I², though Cochrane's own warning substantially narrows the apparent disagreement. It would be inaccurate to say Cochrane endorses rigid cutoffs.

### Implications for AskRigor heterogeneity reporting

The HRP does not currently use I² cutoffs in its heterogeneity rule. This is a strength. Its instruction to inspect heterogeneity and prediction intervals before pooling is compatible with both sources. A future change should preserve this and explicitly avoid treating the Cochrane ranges as hard decision thresholds.

## 4. Heterogeneity is not necessarily true effect variation

Cochrane 10.10.1 makes an important distinction:
- Clinical diversity: participants, interventions and outcomes differ.
- Methodological diversity: study designs, outcome measurement and risk of bias differ.
- Statistical heterogeneity: observed effects differ more than expected from chance alone.

Cochrane explicitly notes that heterogeneity caused by methodological diversity or outcome assessment may mean studies are not estimating the same quantity, and does not necessarily mean the true intervention effect varies. Heterogeneity caused by methodological diversity can indicate differing degrees of bias.

This supports AskRigor's current rule that pooled estimates cannot repair biased inputs or incompatible endpoints. It also means that “heterogeneity” should not automatically be interpreted as a biologically real difference in treatment response.

## 5. Prediction intervals

Borenstein Chapter 17 distinguishes:
- Confidence interval for the mean effect: uncertainty about the mean of the distribution.
- Prediction interval: the likely range of underlying effects in a new study from the relevant universe.

Chapter 19 argues that Q, p-values, confidence intervals and I² do not by themselves communicate the substantive amount of heterogeneity. A prediction interval can be more directly interpretable.

Cochrane 10.10.4.2–10.10.4.3 agrees that the random-effects confidence interval describes uncertainty in the location of the mean, not the width of the effect distribution, and recommends prediction intervals when there are a reasonable number of studies and no clear funnel plot asymmetry. Cochrane cautions that prediction intervals rely on a normal distribution assumption and can be spuriously wide or narrow when there are few studies.

This is strong agreement. AskRigor's existing prediction-interval requirement is justified, but should always include the number of studies, uncertainty in τ² and the assumed target universe.

## 6. Meta-regression and subgroup analyses

Borenstein Chapter 23 explicitly calls subgroup analyses and meta-regression observational, with risks from multiple comparisons and low statistical power.

Cochrane Chapter 10 adds that study-level subgroup comparisons and meta-regressions are observational even when individuals were randomized within trials: studies themselves were not randomized to their characteristics. Confounding by study-level factors can create misleading associations. It recommends caution with post-hoc analyses and favors within-study relationships over between-study comparisons.

Cochrane Chapter 26 states that individual participant data (IPD) are the most reliable and often the only way to assess participant-characteristic effect modification. It recommends estimating within-trial interaction terms and pooling them across studies. Comparing separate subgroup meta-analyses can conflate within- and between-study interactions and may be biased.

This is a direct reinforcement of AskRigor's causal-inference discipline. A study-level meta-regression cannot establish an individual-level moderator effect.

## 7. Current HRP alignment and remaining gaps

HRP 20.6.54:
- StatisticalAndClinicalInterpretation requires inspection of heterogeneity, population, burden, dose, formulation, endpoint definition, study quality, surveillance, model choice and prediction intervals before pooling.
- MetaAnalysisInputQuality states that pooled estimates cannot repair systematically biased inputs, incompatible endpoints or incomparable populations.
- CausalInferenceDiscipline requires causal diagrams, target-trial logic, negative controls and sensitivity analyses where appropriate; multivariable adjustment alone does not imply causality.
- StudyMethodReliabilityGate prevents design labels or publication status from replacing inspection of methods.
- EvidenceLayers/NoSingleLayerDominates keeps evidence weight claim-specific.

These rules already cover many of the key cautions. The most useful possible enhancement is not to add another generic heterogeneity paragraph, but to make the estimand/universe and small-study bias/model sensitivity explicit in the meta-analysis interpretation path.

Potential gap to verify in the full HRP before proposing any edit:
- Does the protocol explicitly require documenting the target universe for random-effects generalization?
- Does it require assessing whether random-effects reweighting toward smaller studies interacts with funnel asymmetry or within-study bias?
- Does it distinguish statistical heterogeneity due to true effect modification from heterogeneity due to different bias or different estimands?
- Does it require a prediction interval to be qualified when the number of studies is small or the normality assumption is doubtful?

No protocol change is made in this memo.

## 8. Decision status

- Confirmed: Borenstein Chapter 25 is more prescriptive in favor of random-effects than current Cochrane Chapter 10.
- Confirmed: both sources recognize that random-effects inference depends on assumptions and does not remove heterogeneity.
- Confirmed: Cochrane warns random-effects can exacerbate small-study bias and gives no universal model-choice rule.
- Confirmed: Borenstein strongly discourages I² low/moderate/high classification; Cochrane gives overlapping rough ranges but explicitly warns against simple thresholds.
- Confirmed: both support prediction intervals as distinct from confidence intervals around the mean, with small-study limitations.
- Confirmed: both call subgroup/meta-regression observational at study level and vulnerable to confounding/multiplicity.
- Recommended: preserve the HRP's no-automatic-model/no-I²-threshold approach; consider explicit target-universe and small-study-weighting checks only if absent from the full HRP.

## 9. Source links

- Cochrane Chapter 10, version 6.5.1, updated November 2026: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-10
- Cochrane Chapter 26, last updated October 2019: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-26
- Borenstein et al. 2021, attached PDF, Chapters 17, 19, 20, 23, 25 and 26.
