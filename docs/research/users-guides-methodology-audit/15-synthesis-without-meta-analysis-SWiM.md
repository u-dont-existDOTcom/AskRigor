# Evidence memo 15 — structured synthesis without meta-analysis (SWiM)

Date: 2026-12-05
Status: current methodological addition; no protocol edit made
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The older positive description of evidence layers, heterogeneity and multiplicity remains true. Neither newer snapshot names SWiM or includes a full checklist of its nine reporting items. `MissingStudiesAndPredictionIntervals` is about pooled effects, not a substitute for structured non-meta-analytic synthesis. `ResultsThatDependOnAnalysisChoices` addresses defensible analytic choices, not all SWiM reporting. The proposal remains a bounded methodology gap rather than a new rule.

**Original audit record follows (historical).**

## 1. Why this matters

Borenstein et al., *Introduction to Meta-Analysis*, Chapter 2 criticizes traditional narrative reviews that merely describe studies or count statistically significant versus nonsignificant findings. It argues that this can amount to “arithmetic with words” and that meta-analysis provides a formal method for combining results.

This criticism is valid for unstructured narrative summaries and significance vote counting. It should not be generalized to mean that every systematic review must perform a quantitative meta-analysis. There are legitimate situations where pooling is inappropriate or impossible because outcomes, interventions, designs, populations, measures or estimands are too different, or the data are insufficient.

The Cochrane Handbook has a dedicated current chapter on synthesis without meta-analysis:
https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-12

The SWiM guideline is:
Campbell et al. (2020), “Synthesis without meta-analysis (SWiM) in systematic reviews: reporting guideline,” BMJ 2020;368:l6890. DOI: https://doi.org/10.1136/bmj.l6890; full text: https://www.bmj.com/content/368/bmj.l6890

## 2. What SWiM provides

SWiM is a reporting guideline for systematic reviews that synthesize quantitative effects without meta-analysis. It provides nine items covering:
- how studies are grouped for synthesis;
- how studies are prioritized;
- the metric used to summarize effects;
- the synthesis method and its rationale;
- how heterogeneity is investigated;
- how certainty/limitations are considered;
- how data are presented;
- how the synthesis is interpreted;
- how the synthesis is reported.

It is not:
- a risk-of-bias tool;
- a statistical estimator of pooled effect;
- a license to count significant versus nonsignificant studies;
- proof that narrative synthesis is unbiased or comprehensive.

It improves transparency when quantitative pooling is not appropriate. It should be used with appropriate risk-of-bias appraisal and certainty assessment, not instead of them.

## 3. Relationship to Borenstein and Cochrane

- Borenstein Chapter 2 is right to reject unstructured narrative summaries and significance vote counting.
- Cochrane Chapter 12 and SWiM show that systematic synthesis without meta-analysis can still be rigorous and transparent.
- Borenstein Chapter 45 also recognizes that synthesis purpose and study comparability determine whether meta-analysis makes sense.
- Therefore, the sources are not fundamentally contradictory. The risk is that Borenstein's strong rhetoric about narrative reviews could be misread as requiring meta-analysis in every systematic review.

AskRigor should explicitly distinguish:
1. unstructured narrative review;
2. systematic review with structured synthesis without meta-analysis;
3. quantitative meta-analysis;
4. formal p-value combination when effect-size pooling is impossible.

These are different methods with different inferential limits.

## 4. AskRigor gap and proposed application

The HRP contains evidence-layer synthesis, heterogeneity and multiplicity safeguards, but the canonical XML does not explicitly mention SWiM or its nine reporting items. It also does not provide a complete structured checklist for non-meta-analytic synthesis.

Potential improvement:
- When no meta-analysis is performed, require an explicit reason (clinical/methodological heterogeneity, incompatible estimands, missing data, too few studies, etc.).
- Group studies by clinically/methodologically defensible characteristics, not by result direction or statistical significance.
- State the synthesis metric and method.
- Avoid vote counting by p-value.
- Present individual study effects and uncertainty where possible.
- Explain how heterogeneity was investigated.
- Assess risk of bias and certainty across outcomes.
- Explain what the synthesis can and cannot establish.

This would make narrative synthesis more rigorous without forcing invalid pooling.

## 5. Recommendation

Add SWiM and Cochrane Chapter 12 to AskRigor's reference library for systematic reviews without meta-analysis. Use SWiM as a reporting completeness check, not as a substitute for the underlying appraisal and synthesis reasoning.
