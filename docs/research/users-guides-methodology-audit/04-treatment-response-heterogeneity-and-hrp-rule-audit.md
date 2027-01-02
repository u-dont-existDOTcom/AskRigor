# Evidence memo 04 — treatment-response heterogeneity and the HRP spread rule

Date: 2026-12-05
Status: active dispute review; no protocol change
Branch: research/users-guides-methodology-audit-20261205
Related HRP: 20.6.54 (2026-12-03), StatisticalAndClinicalInterpretation / SpreadOfIndividualResults

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The criticism concerns HRP 20.6.54, not the current draft rule. Both #841 and #829 have the revised 20.6.55 `SpreadOfIndividualResults`: either-direction comparable spreads can bound dispersion on the observed occasion/scale, not identify responders; equal spreads are uninformative; uncertainty, attrition, allocation and measurement, percentage effects and within-person variability are alternatives. The recorded choice was 491a/496a, 525.5a and corrected 531a, rejecting the old #640 proposed replacement and description-only alternatives. The SD_IR versus SD_D methodological dispute remains open, but the particular one-sided overstatement is repaired. See [individual spreads decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#individual-spreads-and-one-person-trials).

**Original audit record follows (historical).**

## 1. Why this issue was opened

The current HRP rule says that a clearly wider spread in the treated arm suggests that people respond differently, some much and some little or not at all, while similar spread suggests the average fits most people. It was added after the owner's reading of a didgeridoo trial (owner answer 244a, 5 November 2026; HRP revision 20.6.39). The intention—to avoid hiding individual variation behind group means—is reasonable. The inference is too strong.

## 2. Essential distinction

Let Y_i(T) and Y_i(C) be person i's potential outcomes under treatment and control. The individual causal effect is D_i = Y_i(T) − Y_i(C); treatment-response heterogeneity (TRH) is variation in D_i.

In a parallel-group RCT, each person is observed under only one assigned condition. The trial can estimate an average treatment effect, but it cannot directly observe each person's D_i or the correlation between their two potential outcomes. The variance identity is:

Var(D) = σ_T² + σ_C² − 2ρ_TC σ_T σ_C.

The marginal variances can be estimated from the arms; the cross-world correlation ρ_TC cannot be empirically identified from an ordinary parallel-group design. Different plausible values of ρ_TC can produce materially different SD_D values.

Consequences:
- Observed outcome variance is not the same as variance of individual causal treatment effects.
- Change-score variance is not automatically treatment-response variance.
- Wider treatment-arm dispersion can be an exploratory clue, but does not establish who benefited, who did not, or why.
- Similar group variances do not establish homogeneous individual treatment effects; heterogeneity can exist when marginal variances are equal.
- A nonsignificant variance test does not establish absence of TRH.
- Variance differences can reflect baseline composition, measurement properties, scale choice, within-person fluctuation, adherence, model misspecification or differential follow-up.

## 3. Primary sources and the active disagreement

### Atkinson and Batterham (2015)

Atkinson G, Batterham AM. True and false interindividual differences in the physiological response to an intervention. Experimental Physiology. 2015;100(6):577–588. DOI: [10.1113/EP085070](https://doi.org/10.1113/EP085070). They propose comparing change-score SDs in experimental and control arms. Their SD_IR statistic is the square root of the difference in change-score variances when experimental variance is greater. This is more defensible than arbitrary responder counts, but depends on assumptions about potential outcomes and sources of change-score variability.

### Mills et al. (2021)

Mills HL, Higgins JPT, Morris RW, et al. Detecting heterogeneity of intervention effects using analysis and meta-analysis of differences in variance between trial arms. Epidemiology. 2021;32(6):846–854. DOI: 10.1097/EDE.0000000000001401; PMID 34432720; PMCID PMC8478324. They examine variance differences, ratios, log SD ratios and coefficients of variation. In their worked single-trial example, the variance difference was largely due to baseline prevalence of depression. They advise investigating effect modifiers and alternatives such as compliance or model misspecification. Coefficient-of-variation comparisons require a ratio scale with a meaningful zero. Variance comparisons can be useful signals, not automatic proof of individual response heterogeneity.

### Caldwell et al. (2025)

Caldwell AR, Allison DB, Brown AW, et al. Concerns regarding the standard deviation of individual responses for assessing treatment response heterogeneity. Journal of Applied Physiology. 2025;139(5):1220–1227. DOI: 10.1152/japplphysiol.00485.2025; PMID 41026878; PMCID PMC13035211. They acknowledge SD_IR improves on responder counting, but identify three limits: the unobservable correlation between treatment and control potential outcomes; the assumption that TRH exists only when treatment variance exceeds control variance; and lower statistical efficiency than alternative heteroskedasticity tests. They advocate bounds for SD_D across plausible ρ_TC values and sensitivity analysis. They warn that nonsignificant variance tests cannot rule out TRH and suggest replicate crossover designs may be more informative.

### Atkinson, Lolli and Batterham (2026) response

Atkinson G, Lolli L, Batterham AM. Misconceptions about variance comparisons for exploring the presence of treatment response heterogeneity in randomized controlled trials. Journal of Applied Physiology. 2026;140(1):206–207. DOI: 10.1152/japplphysiol.01002.2025; PMID 41505717. They argue SD_IR is useful preliminary/exploratory information in well-designed RCTs, retains outcome units, can be obtained from design-specific models including covariates, and is not limited to change scores or intended to identify named responders. They argue SD_D also depends on an unknown correlation and can conflate response heterogeneity with measurement error/within-person variation. A clinically meaningful variance difference can justify further study, particularly where crossover designs are impractical.

### Caldwell et al. (June 2026) reply

Caldwell AR, Allison DB, Brown AW, et al. Reply to Atkinson et al. Journal of Applied Physiology. 2026;140(6):1777–1778. DOI: 10.1152/japplphysiol.00059.2026; PMID 42283565. They argue SD_IR is a special case of SD_D under a particular assumption about ρ_TC, not assumption-free. The potential-outcomes approach makes the unknown correlation explicit and permits sensitivity analysis. They argue that identical treatments imply ρ_TC=1 and SD_D=0, and that the Atkinson counterexample confuses true and estimated correlations and measurement reliability. They distinguish population treatment-effect heterogeneity from decision-theoretic personalization for an individual.

### Balanced reading

Both sides agree that arbitrary responder counts are poor, individual observed change is not the individual causal effect, measurement error and within-person fluctuation matter, and ordinary parallel-group RCTs are not ideal for identifying individual treatment-effect heterogeneity. The dispute concerns which assumptions are more transparent and practically useful. It is not settled by the correspondence. SD_IR can be a preliminary signal; it must not be presented as direct observation of individual causal effects. SD_D bounds make the unidentifiable correlation explicit but may be broad and depend on assumptions about measurement error and the plausible range of ρ_TC.

## 4. Confirmed problem in the historical HRP 20.6.54 wording

The sentence “similar spread suggests the average fits most people” is not justified. Equal marginal variances do not imply zero or negligible variance in individual treatment effects. The sentence “a clearly wider spread in the treated arm suggests people respond differently” is too causal and specific unless an appropriate variance analysis is reported and its assumptions addressed. The rule also treats post-treatment outcome SDs, change-score SDs and individual response variability as though interchangeable; they are not.

A caveat about chance and ordinary variation does not resolve the unobserved correlation between potential outcomes. The current rule is an internal tension with HRP's StudyMethodReliabilityGate, StudyDesignCapabilityMatrix, ResearchQuestionAndEstimandGate and broader causal-inference discipline.

## 5. Proposed replacement concept (not implemented)

When a study reports outcome distributions or variability by arm, describe observed distributions separately from causal treatment effects. Do not infer that wider treatment-arm dispersion proves that some individuals benefited more or less, or that similar dispersion means the average effect fits most individuals. If a variance-comparison analysis is reported, identify its method, scale, baseline adjustment, outcome definition, assumptions, uncertainty and prespecification. Treat a variance difference as a possible signal for further investigation, not direct identification of individual causal effects. Equal variances or a nonsignificant variance test do not rule out treatment-effect heterogeneity. Claims about individual response heterogeneity require a design or analysis addressing the counterfactual problem, such as a justified replicate crossover/repeated n-of-1 design or explicit potential-outcomes sensitivity analysis, with remaining assumptions stated.

Before implementation, build regressions for: baseline imbalance; measurement error and within-person fluctuation; equal variances with heterogeneous effects; greater control variance; low-powered nonsignificant tests; replicate versus single-cycle crossover; active-comparator trials without an inert control; clinically important variance change without predictors; and homogeneous effects. Owner review is required because the current rule was owner-added.

## 6. Cochrane and Borenstein cross-check

Cochrane Handbook Chapter 26 (last updated October 2019, in Handbook version 6.5, 2024) says individual participant data are the most reliable and often the only way to investigate participant-characteristic effect modification. It recommends estimating within-trial interactions and pooling them; comparing separate subgroup meta-analyses conflates within- and between-trial interactions and can be biased.

Cochrane Handbook Chapter 10 (last updated November 2026, version 6.5.1) says study-level subgroup/meta-regression analyses are observational and may be confounded; within-study relationships are more reliable than between-study relationships; subgroup claims require direct comparisons; and change-score variability depends on within-person variability and may be affected by measurement error.

Borenstein et al., Introduction to Meta-Analysis, 2nd ed. (2021): Chapter 17 distinguishes confidence intervals for mean effects from prediction intervals for new studies; Chapter 19 explains that Q, p-values, CIs and I² do not by themselves convey substantive heterogeneity; Chapter 20 discourages low/moderate/high I² labels and favors absolute heterogeneity; Chapter 23 calls subgroup analyses and meta-regression observational and warns about multiplicity and low power; Chapter 25 details the assumptions behind random-effects generalization; Chapter 26 discusses Knapp–Hartung uncertainty adjustment. These are between-study issues, not individual treatment-response heterogeneity. Do not transfer conclusions across levels.

## 7. Decision status

- Confirmed at the time: HRP 20.6.54 overstated what equal or unequal group spreads establish about individual causal treatment responses.
- Confirmed: equal group variances do not rule out heterogeneous individual treatment effects.
- Confirmed: a variance difference can be a useful exploratory signal, but interpretation is contested and assumption-dependent.
- Not established: SD_IR or SD_D bounds is universally superior for every design and use.
- Not established: arm-level variance differences identify which individuals are responders or nonresponders.
- Recommended: owner review of replacement concept and synthetic regressions before any protocol edit.

## 8. Sources and access

- Caldwell et al. 2025: https://pmc.ncbi.nlm.nih.gov/articles/PMC13035211/
- Atkinson et al. 2026 letter: https://doi.org/10.1152/japplphysiol.01002.2025
- Caldwell et al. 2026 reply: https://doi.org/10.1152/japplphysiol.00059.2026
- Mills et al. 2021: https://pmc.ncbi.nlm.nih.gov/articles/PMC8478324/
- Cochrane Handbook Chapter 26: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-26
- Cochrane Handbook Chapter 10: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-10
- Borenstein et al. 2021: attached PDF in this conversation; Chapters 17, 19, 20, 23, 25 and 26 inspected through targeted full-text extraction.

Caveat: the 2026 Atkinson letter and Caldwell reply are short correspondence, not definitive resolution. Their arguments should be checked against the full cited methodological papers and supplements before final adjudication.

## 9. Synthetic regression tests added

Memo 16 records executed tests of:
1. identical arm marginals paired with homogeneous versus heterogeneous individual effects;
2. wider treated-arm sample SD arising by chance under a constant individual effect;
3. SD_D bounds for equal, treatment-wider and control-wider population SDs.

All assertions passed. The tests support the shared-ground conclusion: arm-level variance is descriptive, not a direct observation of each person's causal response. They do not settle the methodological disagreement. The two-sided bound framework and SD_IR special-case argument remain competing approaches whose assumptions must be explicit.
