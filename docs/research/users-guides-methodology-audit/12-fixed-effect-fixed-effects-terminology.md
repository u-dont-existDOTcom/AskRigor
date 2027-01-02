# Evidence memo 12 — fixed-effect, fixed-effects and common-effect terminology

Date: 2026-12-05
Status: terminology clarification; no protocol change
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The newer `MissingStudiesAndPredictionIntervals` rule explicitly names random-effects pooling and a prediction interval, and `Heterogeneity` asks about model choice. Neither rule defines the common-effect, finite-study and distribution-mean estimands described here or chooses a universal model. The narrower approved rule is recorded in [six methods](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules).

**Original audit record follows (historical).**

## 1. Why this needs its own record

The terms “fixed-effect”, “fixed-effects”, “common-effect” and “random-effects” are not used consistently across the literature. Confusing fixed-effect (singular) with fixed-effects (plural) can change the implied estimand and generalization target.

## 2. Borenstein et al., Chapter 10 and Chapter 13

Chapter 10 says the model commonly called fixed-effect is more descriptively called common-effect: it assumes one true effect size underlies all studies, and observed differences arise from sampling error. Random-effects allows true effects to vary across studies and estimates the mean of a distribution of effects.

Chapter 13 then explicitly distinguishes:
- fixed-effect (singular): all studies share a common true effect; inference is about that common effect;
- fixed-effects (plural): true effects vary across studies, but the pool of studies is treated as fixed; inference is limited to the populations/studies included in the analysis, without generalization to a wider universe;
- random-effects: studies are treated as a sample from a wider universe of comparable studies; inference is about the mean of that distribution.

Borenstein says the fixed-effects (plural) and common-effect approaches have the same computational formula/results in the described formulation, but different interpretations and target populations. The book focuses mainly on fixed-effect (singular) and random-effects, while noting fixed-effects (plural) may be useful when there are too few studies to estimate between-study variance reliably or when the goal is restricted to the included studies (for example, a narrowly defined regulatory dossier).

## 3. Cochrane terminology

Cochrane's style guide explicitly distinguishes:
- fixed-effect model: compared with random-effects; commonly used for a common-effect assumption;
- fixed-effects model: the pool of studies is assumed fixed and the estimate is the average effect of just those studies, without aiming to generalize to future studies.

Cochrane says the plural form would rarely be appropriate for a Cochrane review and should be clearly indicated if used, to avoid editorially changing it to the singular fixed-effect model.

Official terminology page:
https://www.cochrane.org/authors/handbooks-and-manuals/style-manual/names-common-terms-and-terminology/common-terms-and-terminology

Current Chapter 10 (version 6.5.1, updated November 2026) primarily describes fixed-effect as the common-effect/equal-effects assumption and random-effects as an assumed distribution of effects. It also notes that a fixed-effect result may be interpreted without making a common-effect assumption, reflecting the fixed-effects (plural) interpretation.

## 4. Why it matters

A pooled number can mean different things:
- common true effect shared by all included studies;
- weighted average of a finite, fixed set of study effects;
- mean of a distribution of effects in a wider universe of studies.

These are different inferential targets. A confidence interval around a weighted average does not automatically justify generalization to new populations or settings. Conversely, a random-effects estimate does not automatically generalize to any arbitrary future population; the target universe and sampling assumptions still matter.

## 5. AskRigor implications

The HRP should not simply say “fixed-effect or random-effects” without recording which inferential target is intended when the distinction could change the answer. In particular:
1. Name the estimand and target universe before choosing a model.
2. If using common-effect/fixed-effect, state the common-effect assumption and whether the result is interpreted as common across all studies.
3. If using fixed-effects (plural), label it explicitly as inference limited to the included study set; do not generalize to future settings.
4. If using random-effects, state the assumed distribution and the target universe, and disclose the representativeness/selection assumptions.
5. Do not let software labels decide the terminology; verify the model and interpretation.

This clarification complements memo 05; it does not change its main finding that Cochrane gives no universal recommendation between common-effect and random-effects for intervention reviews.

## 6. Decision status

- Confirmed: Borenstein explicitly distinguishes fixed-effect (singular) from fixed-effects (plural).
- Confirmed: Cochrane's style guide also distinguishes the terms and warns that fixed-effects plural should be clearly labeled.
- Confirmed: the distinction is about the inference target, not merely spelling.
- Recommended: make model target explicit in AskRigor meta-analysis interpretation where material; no protocol edit without owner approval.

## 7. Sources

- Borenstein et al. 2021, *Introduction to Meta-Analysis*, 2nd ed., Chapters 10 and 13, attached PDF.
- Cochrane style guide: https://www.cochrane.org/authors/handbooks-and-manuals/style-manual/names-common-terms-and-terminology/common-terms-and-terminology
- Cochrane Handbook Chapter 10: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-10
