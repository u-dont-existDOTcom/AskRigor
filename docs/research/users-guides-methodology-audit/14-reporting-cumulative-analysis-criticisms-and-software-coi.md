# Evidence memo 14 — reporting, cumulative synthesis, critiques and software disclosure (Borenstein Chapters 44–49)

Date: 2026-12-05
Status: chapter-level review; no protocol edit
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

Positive comparisons to `MetaAnalysisInputQuality`, comparator lineage, heterogeneity, interim looks and `SymmetricCOI` remain. `MissingStudiesAndPredictionIntervals` now explicitly distinguishes prediction intervals, missing evidence and small-study sensitivity; `ResultsThatDependOnAnalysisChoices` adds robustness checks. Neither adopts a specific cumulative stopping or software-version/reporting checklist. #841 also has more granular funding declarations; the same-field and unresolved-funding decisions do not presume independence. See [six methods](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules) and [funding decisions](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#lesser-ties-separate-studies).

**Original audit record follows (historical).**

## 1. Chapter 44 — Overview

The final section is about matching the synthesis/report to the goal, the included studies, the method and the conclusions. There is no single best way to perform or report every meta-analysis.

## 2. Chapter 45 — When does it make sense to perform a meta-analysis?

The chapter rejects the simplistic “apples and oranges” objection. Whether studies can be combined depends on the target question:
- A narrow synthesis may estimate a precise effect for a tightly defined population/intervention.
- A broader synthesis may aim to estimate a mean across diverse settings or describe dispersion.
- Some syntheses may focus on dispersion rather than the mean.
- The study designs should match the question; randomized and observational studies often address different estimands and should generally be analyzed separately unless they plausibly address a common question and do not disagree.
- The number of studies matters for estimating between-study variance; with very few studies, there may be no good model-based option and the limitations should be stated.

Important nuance: Chapter 45 says random-effects can be used to describe a range of true effects and prediction intervals, but only if the studies' diversity is meaningful for the target question. Heterogeneity is not automatically an error, but it must be interpreted.

AskRigor alignment: strong agreement with ResearchQuestionAndEstimandGate, StudyDesignCapabilityMatrix, ComparatorLineageAndProgramCongruenceAudit and MetaAnalysisInputQuality. The protocol should not reject pooling simply because studies differ, but should not combine studies that estimate different contrasts or answer incompatible questions.

## 3. Chapter 46 — Reporting the results of a meta-analysis

The chapter says the report must match the goal and observed structure of the synthesis:
- If effects are consistent, focus on the summary effect and its robustness.
- If effects vary modestly, report the mean and the dispersion.
- If effects vary substantially, or the goal is to explain variation, focus on the dispersion itself rather than reducing the field to one number.

It recommends forest plots to display individual study estimates and the summary result. It also emphasizes sensitivity analysis for decisions and assumptions that may influence the conclusion, including inclusion criteria and imputed values used to compute effects or variances.

AskRigor alignment: the HRP already requires sensitivity analysis and prediction intervals where heterogeneity is substantial. The reporting rule should ensure that the answer explains the pattern of study effects, not merely the pooled diamond or p-value.

## 4. Chapter 47 — Cumulative meta-analysis

A cumulative meta-analysis is a sequence of standard meta-analyses, adding one study at a time and displaying how the estimate and precision change as studies accumulate. Chronological ordering shows how evidence developed over time; sorting by another factor can show how the summary changes across that factor.

Important distinction:
- Cumulative meta-analysis is a display mechanism, not a separate analytic method.
- If the goal is to test whether an effect changed over time or across a covariate, use subgroup analysis/meta-regression rather than treating a cumulative plot as a test.
- If the analysis is updated repeatedly and investigators stop when a p-value becomes significant, the repeated looks inflate type I error unless sequential monitoring/group-sequential methods or another appropriate correction is used.
- Clinicians and patients may still need decisions using the evidence currently available; prospective cumulative monitoring should not be confused with a license to repeatedly test at an unadjusted 0.05 threshold.

AskRigor alignment: HRP Multiplicity already audits interim looks and model choices. The book provides a concrete use case: repeated meta-analysis updates with stopping when the result becomes significant. Add this as a regression case for repeated evidence updates and p-hacking.

## 5. Chapter 48 — Criticisms of meta-analysis

The chapter addresses several common criticisms and acknowledges that some are legitimate:
1. One number cannot summarize a research field. The authors agree that the report should focus on dispersion when heterogeneity is substantial.
2. The file-drawer problem can bias a meta-analysis because missing studies are not a random subset. The authors say this affects narrative reviews and primary literature searches as well, not only meta-analysis.
3. Mixing apples and oranges. The authors argue that synthesis may be meaningful when the target question calls for it, but the diversity must be acknowledged and interpreted.
4. Garbage in, garbage out. Statistical pooling cannot repair flawed primary studies.
5. Important studies are ignored. The search and inclusion process must be audited.
6. Meta-analysis can disagree with randomized trials. The authors say differences may arise from bias, different study populations, designs or methods; disagreement should trigger investigation rather than automatic acceptance of either result.
7. Meta-analyses are performed poorly. A meta-analysis is not inherently trustworthy because it is called a meta-analysis.
8. Is a narrative review better? The authors argue that narrative reviews share many of the same biases and often make them less visible because they do not formally quantify the evidence.

AskRigor alignment:
- Strong agreement with SourceVerificationAndCitationAudit, BooksAreCitationMapsNotAutomaticAuthorities, UniversalFullTextAcquisitionProtocol, MetaAnalysisInputQuality and NoSingleLayerDominates.
- The HRP's explicit primary-study audit and source/citation trace are stronger than the book's broad introductory discussion.
- The book's defense of synthesis should not be read as permission to pool incompatible estimands; Chapter 45 and the target question govern inclusion.
- A meta-analysis disagreeing with RCTs should trigger an evidence-ancestry, selection, comparator, risk-of-bias and estimand audit, not an assumption that one source class is always right.

## 6. Chapter 49 — Comprehensive Meta-Analysis software

The authors disclose that they developed Comprehensive Meta-Analysis (CMA) software and that some authors have a financial interest in it. This is a direct commercial conflict disclosure.

This does not invalidate the book's methods or formulas by itself. It does mean:
- recommendations or examples favoring CMA should be considered with that conflict disclosed;
- software outputs should be independently checked where results are decision-critical;
- the software's convenience or popularity does not validate the model or assumptions;
- other software implementations should be considered when relevant.

AskRigor alignment: HRP SymmetricCOI explicitly includes book, course, vendor, affiliate, patent and royalty incentives. The book's own disclosure is a good example of why this rule should apply symmetrically to authors of methodological resources, not only pharmaceutical/device studies.

## 7. Cross-resource and HRP implications

| ID | Finding | Other-resource comparison | AskRigor status |
|---|---|---|---|
| META-14-01 | The report should focus on dispersion when effects vary substantially. | Cochrane Chapter 10 also requires heterogeneity to shape interpretation; Borenstein Chapters 17/19/20 explain prediction intervals and absolute heterogeneity. | HRP requires prediction intervals but could more explicitly say not to report a single mean as the main result when dispersion dominates. |
| META-14-02 | Cumulative meta-analysis is display, not a test of time trends. | Cochrane also separates planned sequential monitoring and multiplicity from ordinary meta-analysis. | HRP Multiplicity covers interim looks; add cumulative-meta-analysis regression case. |
| META-14-03 | Repeatedly testing updated cumulative meta-analyses until significance inflates type I error. | Sequential trial monitoring literature provides formal corrections. | Existing Multiplicity rule likely covers it; ensure explicit operational trigger. |
| META-14-04 | Meta-analysis is vulnerable to missing studies and poor primary evidence. | Cochrane ROB-ME and source reporting add structured missing-evidence methods. | HRP source search, full-text and bias controls are strong; formal ROB-ME should be used only when applicable. |
| META-14-05 | CMA authors disclose a financial interest. | Current Cochrane and GRADE guidance also require conflicts to be considered. | HRP SymmetricCOI already covers this; no gap. |

## 8. Decision status

- Confirmed: reporting should match whether the synthesis goal is a mean, dispersion, or pattern across moderators.
- Confirmed: cumulative meta-analysis is a display mechanism; testing trends requires appropriate analysis.
- Confirmed: repeated unadjusted significance testing during prospective updates inflates false-positive risk.
- Confirmed: standard meta-analysis does not escape the file-drawer problem or primary-study bias.
- Confirmed: the book's authors disclose a commercial interest in CMA software.
- Recommended: add regression cases for repeated cumulative updates, dispersion-dominant syntheses and software COI disclosure; no canonical protocol change yet.

## 9. Source access

Borenstein et al. (2021), attached PDF, Chapters 44–49 were inspected through targeted full-text search and extraction. Chapter 49's disclosure is recorded; no independent audit of CMA's current version or features was performed.
