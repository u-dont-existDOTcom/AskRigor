# Evidence memo 13 — effect-size synthesis, Simpson's paradox, p-value methods and further techniques (Borenstein Chapters 36–43)

Date: 2026-12-05
Status: chapter-level review; no protocol edit
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

Both snapshots retain effect magnitude, count/interval, estimand, adjustment, aggregation and heterogeneity checks; these support the positive comparisons but do not name sign tests, formal p-value pooling, Bayesian meta-analysis priors or specialized Peto/Mantel–Haenszel and psychometric corrections as required methods. The newer `ResultsThatDependOnAnalysisChoices` specifically rejects interpreting the proportion of significant analyses as the probability of truth, while #829's conditioning and unmeasured-cause rules help explain aggregate-versus-stratum distortions. Neither is a ban on formal p-value combination. See [six methods](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules) and [ten methods](https://github.com/u-dont-existDOTcom/AskRigor/blob/d0ce608d836/docs/design-decisions/research.md#ten-research-methods).

**Original audit record follows (historical).**

## 1. Chapter 36 — Overview

The book reiterates that effect-size estimates are the core inputs to most meta-analyses. They allow the analyst to estimate magnitude, assess dispersion, calculate a summary effect and compare subgroups. It contrasts this with narrative reviews that often treat p-values as discrete pieces of information.

It also notes that the same statistical framework can be extended to single-group summary measures (means, risks, rates, prevalence), individual participant data (IPD) meta-analysis and Bayesian methods.

## 2. Chapter 37 — Effect sizes rather than p-values

The book argues that effect size plus its confidence interval is generally more informative than a p-value:
- the effect size describes magnitude;
- the interval describes precision;
- the p-value combines magnitude and precision relative to a null hypothesis;
- identical p-values can arise from different effect sizes and sample sizes;
- a statistically significant result does not establish clinical importance;
- a nonsignificant result does not establish no effect.

The chapter contrasts narrative reviews that synthesize discrete p-values with meta-analysis that combines effect-size estimates in a single statistical model.

AskRigor alignment: strong agreement with WordsAreNotSizes, AbsoluteImpact, null-association calibration and the requirement to report effect estimates with uncertainty. This chapter is not a blanket prohibition on every p-value combination method; Chapter 41 clarifies the narrower role of such methods.

## 3. Chapter 38 — Simpson's paradox

The book argues that a meta-analysis should generally compute an effect estimate within each study and then combine study-level effects, rather than blindly pooling raw data across studies before computing a single effect. This preserves the comparison within each study and can avoid Simpson's paradox, where an aggregate association reverses the direction seen within strata because the composition of the groups differs.

The chapter's example is observational: the proportion of people with different risk profiles varies across studies/strata, and a crude aggregate comparison can be confounded by those compositional differences.

Important nuance: this is not a universal ban on all data pooling. Proper stratified methods (e.g. Mantel–Haenszel), IPD models that retain study/stratum structure, and other appropriate approaches can pool information without collapsing across confounded strata. The error is an unadjusted aggregate that discards the study/stratum structure and its comparator.

AskRigor alignment:
- ComparatorLineageAndProgramCongruenceAudit and StudyDesignCapabilityMatrix already preserve comparator identity and design-specific contrasts.
- ResearchQuestionAndEstimandGate requires explicit comparator composition, time zero and selection condition.
- CausalInferenceDiscipline requires causal diagrams and does not let multivariable adjustment alone imply causality.
Potential enhancement: include Simpson's paradox as a synthetic test for aggregation and subgroup reversal, rather than adding a standalone rule if existing causal/estimand rules already cover it.

## 4. Chapter 39 — Generality of the inverse-variance method

The authors generalize the basic inverse-variance method: if each study provides a point estimate and its variance, many different kinds of parameters can be synthesized. Examples include means, proportions, prevalence, rates, hazard ratios, correlations and other estimates.

They discuss:
- single-group summaries such as prevalence;
- alternative effect-size and variance estimators;
- individual participant data meta-analysis, which offers flexibility to harmonize definitions, analyze subgroups and fit common models, but requires access to participant-level data and additional expertise;
- Bayesian meta-analysis, which combines prior distributions with observed data.

Bayesian results can provide direct posterior probabilities for ranges or thresholds, but prior distributions must be specified and may influence the result. Sensitivity to alternative plausible priors is important. If the prior materially changes the posterior, the data may be insufficiently informative to dominate prior assumptions. Flexible Bayesian software permits complex models but does not remove the need to justify assumptions.

AskRigor implication: distinguish a statistical method's computational generality from the comparability of the estimates being synthesized. An inverse-variance formula does not make different estimands interchangeable. For Bayesian analyses, report priors, sensitivity and whether conclusions depend on them.

## 5. Chapter 40 — Further methods overview

The book distinguishes the main effect-size/inverse-variance approach from methods that combine p-values or effect directions and specialized approaches for binary or correlational data. It emphasizes that the alternative methods answer different questions and have different limitations.

## 6. Chapter 41 — Methods based on direction and p-values

This chapter makes an important distinction:
- Vote counting by counting statistically significant versus nonsignificant studies is invalid (see Chapter 33).
- The sign test, which counts the direction of effects regardless of significance, is a valid test under its assumptions, but ignores effect magnitude.
- Combining p-values is a valid way to test whether evidence against the null exists across studies, but does not estimate the magnitude or clinical importance of the effect.

The authors say p-value methods may be appropriate when effect-size meta-analysis is not possible and the only available question is whether the null hypothesis can be rejected. They are not substitutes for effect-size synthesis when magnitudes and uncertainty can be recovered.

AskRigor implication: do not label all p-value synthesis invalid. Keep the specific distinction between invalid significance vote-counting, valid sign tests, and valid p-value combination for a narrow null-hypothesis question.

## 7. Chapter 42 — Further methods for dichotomous data

Covers Mantel–Haenszel methods and the Peto one-step odds-ratio method. These are specialized approaches with assumptions and applicability conditions; Peto methods are not a generic fix for all rare-event meta-analyses, particularly where treatment effects are large or allocation is unbalanced.

AskRigor implication: if a review relies on Peto or another specialized rare-event method, identify the method and check its assumptions, especially event rarity, treatment effect size and allocation balance. Do not infer that “rare event” alone makes a method suitable.

## 8. Chapter 43 — Psychometric meta-analysis

This chapter describes corrections for artifacts such as measurement unreliability and range restriction, which can attenuate observed correlations. These corrections require assumptions and estimates of artifact distributions; the correction can materially change the result. It is specialized to psychometric/organizational research and should not be transferred to clinical effect measures without a suitable rationale.

AskRigor implication: distinguish observed effects from artifact-corrected estimates; disclose which artifacts were corrected, source of artifact values, assumptions and sensitivity. Do not treat a corrected estimate as the observed data.

## 9. Contradiction and alignment register

| ID | Source position | AskRigor relationship | Assessment |
|---|---|---|---|
| META-13-01 | Effect sizes and CIs preferred over p-values for magnitude and precision. | HRP WordsAreNotSizes and AbsoluteImpact. | Strong agreement. |
| META-13-02 | Significance vote-counting is invalid; sign tests and p-value combination can be valid for narrower questions. | HRP has no blanket p-value prohibition. | Clarification: preserve method-specific distinction. |
| META-13-03 | Compute study-specific effects before synthesis to avoid Simpson's paradox. | HRP comparator/estimand and causal controls. | Strong conceptual agreement; add regression examples for aggregate reversals. |
| META-13-04 | Inverse-variance method applies to many point estimates. | HRP MetaAnalysisInputQuality and estimand-preservation. | Statistical generality must not be confused with substantive comparability. |
| META-13-05 | Bayesian meta-analysis permits direct posterior probabilities but requires priors. | HRP has no detailed Bayesian meta-analysis rule in the sections reviewed. | Potential gap for reporting priors/sensitivity when Bayesian results are used. |
| META-13-06 | Peto/Mantel–Haenszel are specialized binary-data methods. | HRP does not specify specialized estimator assumptions. | Require method identification and assumption check when relevant. |
| META-13-07 | Psychometric artifact corrections can adjust observed correlations. | HRP does not specify psychometric correction. | Specialized scope; do not import universally. |

## 10. Decision status

- Confirmed: effect-size synthesis is generally preferable to p-value-only summaries when magnitude matters.
- Confirmed: vote counting by significance is invalid; sign tests and p-value combination are valid for narrower questions.
- Confirmed: Simpson's paradox can make crude aggregate comparisons misleading; preserve within-study/stratum contrasts.
- Confirmed: Bayesian meta-analysis requires transparent prior specification and sensitivity.
- Confirmed: specialized binary-data and psychometric corrections are not universal methods.
- Recommended: add targeted synthetic tests for Simpson's paradox, p-value method classification, Bayesian prior sensitivity and specialized estimator scope; no canonical protocol change yet.

## 11. Source access

Borenstein et al. (2021), attached PDF, Chapters 36–43 were inspected through targeted full-text search and extraction. This memo is a structured chapter summary, not a line-by-line reproduction.
