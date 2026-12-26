# Evidence memo 11 — effect-size metrics, conversion assumptions and precision (Borenstein Chapters 3–9)

Date: 2026-12-05
Status: chapter-level source review; no protocol edit
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The positive comparisons to estimand, capability, endpoint congruence, absolute impacts and NNT/NNH survive both rule snapshots; `MinimalImportantDifferenceAndCoreOutcomes` adds patient-anchored scale thresholds, and `LowPowerOverstatesSignificantEffects` adds a separate precision warning. Neither sets a general conversion-assumption/variance-transformation checklist. #829's `StudyTrustworthinessScreen` reinforces separating mathematical feasibility, selective reporting and credibility from precision. See [six methods](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules) and [ten methods](https://github.com/u-dont-existDOTcom/AskRigor/blob/d0ce608d836/docs/design-decisions/research.md#ten-research-methods).

**Original audit record follows (historical).**

## 1. Chapter 3 — Overview: effect size, treatment effect and single-group summary

Borenstein et al. distinguish:
- Effect size: an index quantifying a relationship between variables or a difference between groups.
- Treatment effect: an effect-size index used to quantify the impact of a deliberate intervention.
- Single-group summary: a pooled mean, risk or rate in one population; it is not a treatment effect and is not an effect size in the relational sense.

The mathematical computation may be the same, but the interpretation and causal status are not. An observational association should not be called a treatment effect merely because it is represented by a ratio or difference.

AskRigor alignment: this strongly supports ResearchQuestionAndEstimandGate, StudyDesignCapabilityMatrix and causal-inference discipline. It also reinforces the distinction between an association, a causal effect and a descriptive population parameter.

## 2. Chapters 4–6 — selecting the effect-size metric

### Chapter 4: means

For continuous outcomes:
- Raw mean difference is preferred when studies use the same meaningful scale.
- Standardized mean difference (Cohen's d / Hedges' g) is useful when studies measure the same construct on different scales.
- Response ratios are another option in suitable settings.

The standardized mean difference removes the original units, which can improve comparability but makes interpretation less direct and depends on the standardization denominator. Hedges' g corrects small-sample bias in d.

### Chapter 5: binary data

For 2×2 data, the chapter covers:
- risk ratio (RR);
- odds ratio (OR);
- risk difference (RD).

Ratios are analyzed on a log scale and converted back for presentation. The choice of measure matters: odds ratios and risk ratios can differ materially when outcomes are common. The risk difference directly reflects absolute impact and depends on baseline risk.

### Chapter 6: correlations

The correlation coefficient r can be used as an effect-size index. Because its variance depends strongly on r, the book recommends transforming r to Fisher's z for analysis, then transforming the summary estimate back to r for presentation.

AskRigor alignment: HRP's AbsoluteImpact rule, NNT/NNH requirements and words-are-not-sizes principle fit the need to report measures in meaningful units. A further communication safeguard is to state why a chosen effect-size metric is appropriate and not treat standardized metrics, ratios and absolute differences as interchangeable.

## 3. Chapter 7 — converting among effect sizes

The chapter gives conversions between log odds ratios and standardized mean differences, and between standardized mean differences and correlations. It emphasizes that conversion formulas also require converting the variance.

Crucial qualification: combining studies reported on different metrics is appropriate only when the studies are comparable in relevant substantive ways. Converting the numbers does not make different populations, exposures, outcomes, comparators or estimands comparable. The authors give the example that randomized trials measuring the same continuous outcome, some reporting it continuously and others dichotomizing it, may be combined after conversion; by contrast, observational studies reporting correlations may be substantively different from studies reporting odds ratios.

The authors say conversions depend on assumptions about the underlying traits/effects. When those assumptions may not hold exactly, converting may be preferable to omitting studies (which could create a biased sample), but sensitivity analysis comparing results with and without converted studies is important.

AskRigor alignment: strong support for the existing estimand and endpoint-congruence rules. Potential additional check: when an answer combines converted effect sizes, explicitly name the conversion, assumptions, variance transformation and sensitivity analysis; do not assume a common numerical scale proves a common causal estimand.

## 4. Chapter 8 — factors that affect precision

Precision is represented by variance, standard error and confidence interval. The chapter identifies:
- sample size as a dominant determinant;
- study design as another determinant (matched/paired designs can be more precise than independent groups; clustering reduces effective precision);
- effect-size-specific factors that also influence variance.

Larger sample sizes generally produce more precise estimates, but a large sample does not correct systematic bias, wrong estimand, poor measurement or nonrepresentative selection. The book's focus is precision, not validity.

AskRigor alignment: StudyMethodReliabilityGate already prevents sample size or randomization labels from replacing methodological appraisal. The HRP should keep precision and risk of bias as separate dimensions.

## 5. Chapter 9 — concluding remarks

The authors note that effect-size formulas are not limited to the examples in Chapters 4–6. Hazard ratios, rate ratios and single-group prevalence/mean/rate summaries are also possible. Once each study's effect-size estimate and variance are correctly computed, the meta-analysis formulas can be applied across metrics.

This is a useful statistical generalization but should not be overextended: the formula being reusable does not establish that the study results are conceptually combinable or estimate the same parameter.

## 6. Contradictions and AskRigor implications

| ID | Source claim | Potential misuse | AskRigor disposition |
|---|---|---|---|
| ES-01 | Different metrics can be converted to a common effect-size scale. | Treating numerical convertibility as proof of comparable estimands. | Preserve target population, comparator, outcome, time horizon and causal/descriptive status before conversion. |
| ES-02 | SMD permits synthesis across different measurement scales. | Treating different constructs as the same because they are both standardized. | Require construct equivalence and clinical/substantive relevance; standardization does not solve construct mismatch. |
| ES-03 | OR, RR and RD all describe binary contrasts. | Treating OR as RR for common outcomes or ignoring baseline risk. | Report measure and baseline risk; do not silently relabel OR as RR. |
| ES-04 | Conversion can prevent omission of studies using a different metric. | Forcing incompatible observational designs into one pooled estimate. | Use conversions only when substantive comparability is justified; perform sensitivity analyses with and without converted studies. |
| ES-05 | Larger samples increase precision. | Treating precision as validity or as evidence against bias. | Keep precision separate from internal validity, selection, confounding, measurement and transportability. |
| ES-06 | The same synthesis formulas apply to many effect-size indices. | Assuming any index can be pooled with any other after transformation. | Preserve the estimand and effect measure's substantive interpretation; formula compatibility is not evidence compatibility. |

## 7. Source access and status

The attached Borenstein et al. (2021) PDF was inspected through targeted full-text extraction for Chapters 3–9 and the table of contents. These are source-derived chapter notes; they are not a claim that every page of every chapter has been exhaustively line-edited. No canonical HRP or Universal file was modified.
