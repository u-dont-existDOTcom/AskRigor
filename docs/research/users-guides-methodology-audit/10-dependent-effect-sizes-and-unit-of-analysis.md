# Evidence memo 10 — dependent effect sizes, multiple outcomes, time points and shared control groups

Date: 2026-12-05
Status: active meta-analysis methods crosswalk
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

Both snapshots retain `Multiplicity`, `MetaAnalysisInputQuality`, `Heterogeneity`, the research unit-of-analysis/overlapping-cohort checks and the multi-arm contrast-design guidance; nothing there requires covariance accounting for shared controls or repeated effect estimates. The optional decision-map contract now records relationships/dependence among analytical pipelines, not a statistical unit-of-analysis correction for pooled effect sizes. The rule-level gap is still specific to covariance-aware synthesis, not all overlap or dependence. See [decision maps](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#analysis-decision-maps).

**Original audit record follows (historical).**

## 1. Why this matters

A meta-analysis can include multiple effect estimates from the same study. Those estimates may not be statistically independent because they reuse the same participants, outcomes, time points or control group. Treating them as independent can produce incorrect standard errors, confidence intervals and weights, and can spuriously increase precision.

The current HRP StatisticalAndClinicalInterpretation rule Multiplicity says to audit multiple outcomes, time points, overlapping risk windows, subwindows, products, doses, subgroups, interim looks, model choices and unregistered analyses. This is useful for detecting selective reporting and analytic flexibility. However, the canonical HRP does not explicitly describe the separate unit-of-analysis problem of dependent effect sizes in meta-analysis.

## 2. Borenstein et al., Introduction to Meta-Analysis, 2nd ed. (2021), Part 7

Part 7 has Chapters 27–31 and distinguishes three structures:

1. Independent subgroups within a study (Chapter 28): each participant belongs to only one subgroup; subgroup results contribute independent information, subject to the design and subgroup question.
2. Multiple outcomes or time points within the same participants (Chapter 29): the effect estimates are dependent because they reuse the same participants. Their covariance/correlation must be considered when synthesizing them or comparing outcomes/time points.
3. Multiple comparisons sharing a control group (Chapter 30): comparisons are dependent because the same control participants contribute to more than one effect estimate. Counting the shared control more than once creates a unit-of-analysis error.

Chapter 31 summarizes the differences and the need to account for redundancy in information. For multiple outcomes/time points, the correlation can take a range of values; if it is unknown, use a plausible range and sensitivity analysis rather than silently assuming zero. For a shared control group, the dependence is also material. Direct comparison of treatment A versus treatment B within the study may be preferable when the question is to compare the interventions.

### Specific points from the book

- Independent subgroups are genuinely independent only when participants do not overlap; their effective sample sizes can be added.
- Multiple outcomes/time points from the same participants are correlated; treating them as independent yields incorrect variance estimates.
- A shared control group reused in multiple comparisons causes dependent effect estimates and double-counts participants if the correlations are ignored.
- For multiple outcomes, the variance of a composite depends on the correlation among outcomes. When the correlation is unknown, a plausible range and sensitivity analysis can be informative.
- The book distinguishes combining outcomes to estimate an overall effect from comparing effects across outcomes; higher correlations can have different implications for precision depending on the target contrast.
- For multiple treatment arms, the preferred way to compare A versus B is often to use a direct A-versus-B comparison, removing the shared control from that comparison; where that is not possible, use a suitable composite or advanced method.

## 3. Current Cochrane guidance

### Chapter 6 — Choosing effect measures and computing estimates of effect

Section 6.2 identifies unit-of-analysis issues: cluster randomization, crossover trials, multiple observations on the same outcome, and repeated measurements. It distinguishes the direction of error by design: ignoring clustering is likely to overestimate precision (confidence intervals too narrow, weights too large), whereas ignoring some within-person correlations in matched/crossover settings can underestimate precision (confidence intervals too wide, weights too small). The direction is not universal; it depends on the structure and estimand.

Section 6.2.4 says results from multiple time points for each study cannot be combined in a standard meta-analysis without a unit-of-analysis error. Section 6.2.9 says multi-arm studies need care; including the same control group twice in the same meta-analysis creates a serious unit-of-analysis problem. The Handbook says analyses must avoid arbitrary omission of relevant groups and double-counting participants. Options include combining groups, separating comparisons, using network meta-analysis or accounting for correlation.

Current Chapter 6 (last updated August 2023): https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-06

### Chapter 23 — Including variants on randomized trials

Section 23.3.4 states that simply entering several comparisons with a shared intervention group into one meta-analysis must be avoided, because this double-counts participants and leaves the correlation between comparisons unaddressed. It lists approaches:
- combine relevant intervention groups to create a single pairwise comparison (recommended in most situations);
- select one pair and exclude other groups;
- split the shared group into smaller groups to create approximately independent comparisons;
- include correlated comparisons and account for the correlation;
- conduct network meta-analysis.

It also distinguishes independent comparisons (no shared group) from correlated comparisons (a shared intervention group), and notes subtle complications for random-effects analysis even with independent comparisons.

Current Chapter 23 (last updated November 2026): https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-23

### Chapters 3, 5 and 9 — outcome multiplicity

Cochrane Chapter 3 says multiple outcomes, instruments and time points from the same participants create statistically dependent effects. Review authors should pre-specify a result-selection approach independent of the observed result, or use methods that account for dependence, and document all eligible outcomes and which were selected.

Chapter 5 says protocols should specify which outcome domains, measurement tools, time points and summary statistics will be collected; a hierarchy or result-selection strategy can prevent post-hoc selection of favorable results.

Chapter 9 asks review authors to tabulate available measures/time frames and pre-specify methods to handle multiplicity.

This goes beyond the current HRP Multiplicity rule by explicitly addressing dependence and the unit of analysis in a meta-analysis.

## 4. Confirmed HRP gap

A search of the current canonical HRP XML and Universal XML found:
- HRP Multiplicity mentions multiple outcomes, time points, risk windows, subgroups and analytic flexibility.
- HRP MetaAnalysisInputQuality says pooled estimates cannot repair systematically biased inputs, incompatible endpoints or incomparable populations.
- HRP does contain a MultiArmComparatorTrial design label, but it concerns choosing arms when both relative and absolute contrasts are decision-relevant; it does not address the statistical dependence created by reusing a shared control group in a meta-analysis. Neither canonical protocol explicitly mentions dependent effect sizes, repeated outcome/time-point correlations, shared control groups, multi-arm study double-counting, or the unit-of-analysis problem.
- Universal has no corresponding explicit instruction.

This is a confirmed documentation/enforcement gap for meta-analysis interpretation and synthesis. It is distinct from the HRP's existing concern about multiplicity as selective analysis/reporting.

## 5. Proposed addition concept (not implemented)

When appraising or performing a meta-analysis, require an audit of dependence among effect estimates:
1. Identify whether each study contributes more than one effect estimate to the same pooled analysis.
2. Determine whether estimates reuse participants through multiple outcomes, time points, subgroups, crossover periods, cluster structures, repeated events or shared control groups.
3. Distinguish independent subgroups/comparisons from correlated effects.
4. Do not enter multiple correlated comparisons as independent observations.
5. Prefer a prespecified result-selection hierarchy, combination of clinically equivalent arms/outcomes, separate outcome/time-horizon analyses, multivariate/multilevel methods, robust variance estimation or network meta-analysis as appropriate.
6. If correlations are unknown, state the assumed values and perform sensitivity analyses over plausible ranges; do not silently assume independence.
7. Report the number of unique studies and participants separately from the number of effect estimates.
8. For multi-arm studies, avoid both arbitrary omission of relevant groups and double-counting shared participants.
9. Distinguish outcome multiplicity/selection bias from statistical dependence; they are related but separate problems.

Before implementation, create regressions with:
- three-arm trial sharing one control in two pairwise comparisons;
- multiple outcomes measured in the same participants;
- repeated time points from the same participants;
- independent subgroups with no participant overlap;
- a cluster-randomized study;
- crossover study with repeated periods and carryover;
- multiple independent comparisons in one study;
- unknown outcome correlation with sensitivity analysis;
- a meta-analysis that selects the most favorable outcome/time point post hoc;
- a meta-analysis with a multivariate or network approach that correctly handles dependence.

## 6. Relationship to AskRigor's existing multiplicity rules

Do not replace or weaken the current HRP Multiplicity rule. It addresses multiple testing, selective reporting, subgroup flexibility, overlapping risk windows and unregistered analyses. The new concept would add a separate statistical unit-of-analysis requirement for synthesis. The two controls should be connected but not conflated:
- multiplicity asks whether many analyses/outcomes were available and whether selection distorted the reported result;
- dependence asks whether effect estimates share information and whether their covariance was accounted for in the synthesis.

## 7. Decision status

- Confirmed: Borenstein Chapters 27–31 treat dependent effect sizes and shared control groups as distinct meta-analysis problems.
- Confirmed: current Cochrane Chapters 3, 5, 6, 9 and 23 provide explicit guidance on outcome multiplicity, repeated measures, multi-arm studies and double-counting.
- Confirmed: current HRP/Universal mention multiplicity but do not explicitly require a meta-analysis dependence/unit-of-analysis audit.
- Recommended: add a dedicated synthesis-dependence check, separate from the existing multiplicity/selective-reporting rule; owner review required.

## 8. Sources

- Borenstein et al. 2021, *Introduction to Meta-Analysis*, 2nd ed., Chapters 27–31, attached PDF.
- Cochrane Chapter 3: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-03
- Cochrane Chapter 5: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-05
- Cochrane Chapter 6: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-06
- Cochrane Chapter 9: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-09
- Cochrane Chapter 23: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-23


## 9. Synthetic covariance regression results — 2026-12-05

Memo 16 records two executed numerical tests:

- **Shared control:** with two contrasts each using n=50 treatment and the same n=50 control, outcome SD=1, each contrast variance is 0.04 and their covariance is 0.02. The equal-weight mean's correct SE is 0.1732; treating contrasts as independent gives 0.1414, an 18.35% understatement.
- **Repeated outcomes/time points:** with two estimates of variance 1 and correlation 0.8 from the same participants, the correct equal-weight SE is 0.9487; assuming independence gives 0.7071, a 25.46% understatement.

Both assertions passed. These are simple synthetic examples, not a package validation. The direction and magnitude of error depend on the dependence structure; do not claim every ignored correlation always narrows intervals. The unit-of-analysis check should identify the actual structure and use a suitable model or sensitivity analysis.
