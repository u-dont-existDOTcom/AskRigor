# Evidence memo 02 — current Cochrane/GRADE guidance and cross-resource conflicts

Date: 2026-12-05
Status: interim; source comparison in progress
Branch: research/users-guides-methodology-audit-20261205
Companion: docs/research/users-guides-methodology-audit/01-evidence-and-contradictions.md

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The original model-choice, I² and ROB-ME recommendations are still research proposals, not rules: `Heterogeneity`, `MetaAnalysisInputQuality` and `MissingStudiesAndPredictionIntervals` now cover inputs, dispersion, missing studies/outcomes, small-study effects and prediction intervals, but neither snapshot prescribes a common-effect versus random-effects estimand, I² cutoffs, ROB-ME or meta-regression estimator rules. `MinimalImportantDifferenceAndCoreOutcomes` now asks for patient-anchored scale thresholds and omitted core outcomes; it is narrower than a general GRADE threshold/pathway requirement. The generic ROBINS-I/NOS, QUADAS-2 and GRADE entries remain. See [six methods](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules).

**Original audit record follows (historical).**

## 1. Corrected resource inventory and access

### Resource 1 — Cochrane Handbook

The current official page reports version 6.5.1 (2026). Chapter 10 was updated November 2026; Chapter 13 was last updated August 2024; Chapter 25 (non-randomized study risk of bias) still cites a last update of October 2019. Therefore, “current Handbook” does not mean every chapter is current. Version/change history: https://www.cochrane.org/authors/handbooks-and-manuals/handbook/versions-and-changes-handbook

The current Chapter 10 is available at https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-10. It explicitly warns against starting statistical analysis before the review question, eligibility, study identification, data, risk of bias and meaningful comparisons are established.

Chapter 13 is available at https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-13 and contains the ROB-ME method.

Chapter 25 is available at https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-25. It still describes the earlier ROBINS-I version and says a new version is under preparation, while directing readers to the live ROBINS-I site for current variants. This is an update lag that must be made explicit when using the Handbook.

### Resource 2 — GRADE Book

The official GRADE Book is available at https://book.gradepro.org/. It is being progressively updated and is intended to replace the GRADE Handbook by the end of 2026. It is not yet a complete replacement for every topic: for chapters not yet revised, the site directs readers to the older GRADE Handbook.

A key current chapter, “Principles for assessing the certainty of interventions,” was last modified 19 October 2026:
https://book.gradepro.org/guideline/principles-for-assessing-the-certainty-of-interventions

This chapter is critical to resolving the ROBINS-I dispute. It explicitly presents two approaches for NRSI:
- start low, recognizing inherent confounding and selection concerns, then rate up only under specified conditions; or
- for advanced GRADE users applying a structured tool such as ROBINS-I, start high and then assess confounding and selection bias against a target trial, potentially rating down by two levels or less.

The chapter says both approaches usually lead to the same final certainty rating, while the second offers greater flexibility and is appropriate for more advanced users. It therefore preserves a ROBINS-I/high-start pathway rather than categorically rejecting ROBINS-I.

The chapter also:
- defines certainty relative to an explicit range or threshold of interest;
- recommends absolute estimates for certainty judgments;
- says certainty is rated across the body of evidence for each outcome, not as a generic label for a study;
- warns against double-counting overlapping GRADE domains;
- recommends independent assessors and transparent reporting.

The “Decision Thresholds” chapter (last modified 19 October 2026) is at https://book.gradepro.org/guideline/decision-thresholds. Thresholds are explicit, outcome-specific reference points defining trivial/small/moderate/large effects and decision changes.

The “Overview of the GRADE approach” chapter (last modified 22 October 2026) is at https://book.gradepro.org/guideline/overview-of-the-grade-approach. It describes the dual start-low/start-high pathway and explicitly says ROBINS-I use can justify a high starting point followed by structured downgrading.

The “GRADE Recommendations” chapter (last modified 19 October 2026) is at https://book.gradepro.org/guideline/grade-recommendations. It says strong recommendations despite low/very-low certainty should be exceptional and carefully justified; it also separates certainty in outcome estimates from certainty in the overall net effect, which depends on values placed on outcomes.

### Resource 3 — Causal Inference: What If

Official author page: https://miguelhernan.org/whatifbook. Hernán and Robins (2020) provide the latest freely accessible online text and code/data. The authors say they may revise/correct the online text without documenting every change; therefore record retrieval date and local version/checksum if downloaded. The book is divided into causal inference without models, with models, and complex longitudinal data.

### Resource 4 — Introduction to Meta-Analysis

The attached PDF is Borenstein, Hedges, Higgins and Rothstein, *Introduction to Meta-Analysis*, 2nd ed. (2021), 49 main chapters listed in the printed contents, plus unlisted supplemental Chapters 50–52 in the supplied PDF. Full PDF is available in this conversation.

### Resource 5 — Evidence-Based Medicine: How to Practice and Teach EBM

Found independently. Elsevier official publisher page:
https://shop.elsevier.com/books/evidence-based-medicine/straus/978-0-7020-6296-4
Google Books limited preview:
https://books.google.com/books?id=BkRPDwAAQBAJ
Authors: Sharon E. Straus, Paul Glasziou, W. Scott Richardson and R. Brian Haynes. 5th edition, 2018/2019; 336 pages; ISBN 9780702062964 (print) / 9780702062971 (e-book).
Its contents cover answerable questions, acquiring evidence, appraising evidence, therapy, diagnosis/screening, prognosis, harm, evaluation and teaching EBM.
The full book was not found freely available through the official sources reviewed. Google Books offers selected pages, not a complete free text. No need to ask the owner to upload it yet; we can use the contents, publisher description, and selected preview for limited comparison, but must not pretend to have read the full book.

## 2. Cochrane Chapter 10 (updated November 2026) versus Borenstein Chapter 25

### Points of agreement

- Both reject choosing the meta-analysis model based on a statistical test for heterogeneity.
- Both distinguish the mean effect from the dispersion of true effects.
- Both recognize that a random-effects model assumes a distribution (usually normal) of true effects.
- Both emphasize that random-effects models do not make heterogeneity disappear.
- Both recognize that publication bias and small-study effects can distort the results.
- Both support using prediction intervals to communicate between-study variation, while recognizing assumptions and uncertainty.
- Both warn that few studies yield unreliable estimates of between-study variance.
- Both treat study selection and the target universe as substantive assumptions, not merely statistical details.

### Material tension

Borenstein Chapter 25 says that when studies are drawn from the literature, random-effects is “almost invariably” the model that should be used, because the aim is to generalize to a universe of comparable studies and describe the mean and dispersion. It then calls this a “useful fiction” because the studies in the literature are rarely a random sample of a clearly defined target universe and are often a biased sample of studies performed.

Cochrane Chapter 10 does not give a universal recommendation. It distinguishes:
- fixed-effect: a typical effect among included studies under the common-effect assumption;
- random-effects: an average effect under an assumed distribution of effects.

Cochrane warns that random-effects gives relatively more weight to smaller studies, and if smaller studies are systematically different due to publication bias or within-study bias, random-effects can exacerbate that bias. It says where funnel plot asymmetry is present, both fixed-effect and random-effects may be problematic; authors may present both, neither, or a sensitivity analysis. It says the choice must never be made on the heterogeneity test.

Classification: a real difference in prescriptiveness and emphasis, not a disagreement about the mathematical definitions. Cochrane's current chapter is the more nuanced and current guidance for intervention meta-analysis. Borenstein's Chapter 25 is a useful conceptual warning about the fictive target universe and random sampling assumptions, but its “almost invariably” recommendation should not be copied into AskRigor as a rule.

AskRigor implication: require authors/analysts to specify the estimand and inferential target (common effect, mean of a distribution, or another target), justify model assumptions, inspect small-study effects and selection mechanisms, and avoid automatic random-effects defaults. Where relevant, report sensitivity to alternative models and explain how weights shift. Do not let the model choice be determined by a heterogeneity p-value.

## 3. Borenstein Chapter 35 versus Cochrane Chapter 13 (ROB-ME)

### Agreement

Both recognize that the included studies/results may be a biased subset of all eligible evidence; both explain that publication/non-reporting bias can affect primary literature and systematic reviews; both distinguish small-study effects from publication bias; both warn that funnel plot asymmetry has multiple possible explanations; both recommend searching beyond journal publications, including registries, grey literature and other data sources; both warn that statistical methods cannot reveal the one “correct” adjusted effect.

### Cochrane's important advance

Chapter 13 (updated August 2024) provides a formal ROB-ME structure for a specific meta-analysis result. It separates:
- non-reporting bias within identified studies (“known unknowns”);
- non-reporting bias across studies (“unknown unknowns”).

It encourages protocol/register comparisons, identifying expected outcomes that are not reported, and checking for unlocated studies. It emphasizes that comprehensive searching alone is insufficient, and that selective non-reporting within identified studies is often the most labour-intensive but valuable assessment. Funnel plots and asymmetry tests have documented limitations and are only one signal among several.

Borenstein Chapter 35 is a valuable conceptual and statistical introduction, but does not replace the structured ROB-ME audit.

AskRigor implication: use ROB-ME only for the scope it was designed for (missing evidence in a meta-analysis), and integrate its questions into evidence synthesis audits. For ordinary narrative research answers, retain the underlying checks—registries, protocols, regulatory documents, expected outcomes, and missing reports—without pretending a ROB-ME formal assessment has been completed.

## 4. Borenstein Chapter 45 versus Cochrane Chapter 10

Both reject the simplistic “apples and oranges” objection. Borenstein says whether synthesis is meaningful depends on the question and whether the studies address a coherent target; the purpose may be to estimate a mean, describe dispersion, or examine patterns. Cochrane requires sufficient similarity in participants, interventions, comparisons and outcomes for a clinically meaningful answer, but explicitly says clinical diversity does not automatically preclude meta-analysis if the question and interpretation are clear.

Classification: complementary rather than contradictory. The operational difference is that Cochrane states a stronger conduct expectation for intervention reviews. AskRigor should not use “studies differ” as a blanket reason against pooling, but should require an explicit synthesis target, meaningful clinical interpretation, subgroup structure where justified, and a description of the included-study universe.

## 5. Borenstein Chapter 23 versus Cochrane Chapter 10 on subgroup analyses and meta-regression

Both warn that study-level subgroup/meta-regression analyses are observational and underpowered. Cochrane explicitly cautions against interpreting study-level associations as causal effect modifiers; randomized within-study comparisons of participant-level modifiers are stronger. Dose-response conclusions based on between-study differences require particular caution; randomized dose comparisons within studies provide stronger evidence. AskRigor should distinguish:
- within-study randomized interaction evidence;
- individual participant data interaction analysis;
- aggregate study-level meta-regression;
- ecological associations;
- post hoc subgroup exploration.

A significant study-level meta-regression coefficient is not proof that a participant-level characteristic modifies treatment effect.

## 6. Borenstein Chapter 33/37 versus current Cochrane/AskRigor

Borenstein rejects vote counting based on whether individual studies cross a significance threshold and recommends effect-size synthesis rather than p-value comparisons. Cochrane Chapter 13 also discourages “positive/negative” labels because statistical significance is an arbitrary threshold and may not reflect clinical/policy significance. These positions strongly agree with AskRigor's existing StatisticalAndClinicalInterpretation rules (WordsAreNotSizes, Multiplicity, AbsoluteImpact, Heterogeneity).

Do not misread this as a blanket prohibition on every method that combines p-values: Borenstein Chapter 41 separately treats formal p-value combination methods. The rejected method is vote counting by significance status, not every possible p-value synthesis.

## 7. GRADE threshold-based certainty: potential mismatch with AskRigor

The 2026 GRADE Book now explicitly anchors certainty to a target range or threshold. This can improve transparency and connect evidence estimates to meaningful decisions. However, the threshold is context- and outcome-specific and may depend on values or stakeholder judgments.

AskRigor is a general research assistant, not necessarily a clinical guideline panel. It should not silently invent a minimal important difference, decision threshold, baseline risk, or value judgment. It should:
- report the estimate and its uncertainty independently;
- identify whether a validated/accepted threshold exists;
- state who selected it and for what context;
- show how conclusions change across plausible thresholds when threshold choice is contested;
- distinguish certainty that an effect estimate lies on one side of a threshold from confidence that an intervention is universally “effective” or “worthwhile”.

The GRADE Book also says certainty is assessed across the body of evidence for each outcome, not for each individual study. This reinforces the need to separate study-level appraisal from outcome-level certainty.

## 8. Provisional revised ROBINS-I conclusion

The current GRADE Book (October 2026) explicitly recognizes both low-start and high-start approaches for NRSI. It says the low-start approach is simpler and acknowledges confounding/selection bias from the outset; the high-start approach is for advanced users who apply a structured target-trial tool such as ROBINS-I and then downgrade according to the assessment. It says the approaches usually converge on the same final certainty rating, while the high-start route offers greater flexibility.

Therefore:
- The 2019 GRADE Guideline 18 is not simply contradicted or repudiated by the 2025 Core GRADE paper.
- Core GRADE 4 expresses a simpler core pathway and documents real usability failures of ROBINS-I V1.
- The current 2026 GRADE Book explicitly preserves the more advanced ROBINS-I/high-start pathway.
- The actual decision is not “ROBINS-I yes/no”; it is whether the question/design, tool version, expertise, target-trial specification and reporting capacity justify that pathway.
- ROBINS-I V2 remains a draft, not a finalized stable instrument.

## 9. Official ROBINS-I V2 status corrected

The official ROBINS-I V2 page (https://www.riskofbias.info/welcome/robins-i-v2) says a revised version was posted 20 November 2025 and is still a draft subject to change. The archived November 2024 version is also available.

The Nov 2025 draft:
- uses algorithms to map signalling responses to proposed judgements;
- adds strong/weak yes/no response levels;
- adds a triage stage for critical-risk studies;
- refines effect-of-interest specification;
- drops pre-specification of co-interventions;
- drops the deviations-from-intended-intervention domain;
- splits confounding variants for intention-to-treat versus per-protocol effects;
- adds immortal-time-bias questions in intervention classification and participant selection;
- expands the missing-data domain;
- adds a pre-specified analysis-plan question.

The page explicitly says it describes the tool for follow-up (cohort) studies and that refinements are likely. This is not a finalized general replacement. The previous memo's wording that V2 was simply “released” in November 2024 is superseded by this official status.

## 10. QUADAS-3 confirmed and HRP gap

QUADAS-3 was published 17 February 2026, with a revised tool and explanation-and-elaboration document. Official tool page: https://www.bristol.ac.uk/population-health-sciences/projects/quadas/quadas-3/quadas-3-tool/

It has six phases, including specification of an ideal test accuracy trial, and assesses risk of bias at the estimate level across four domains: participants, index test, target condition, and analysis. The first three domains also receive applicability assessments.

The HRP EvidenceQualityBiasAndCOI list currently says QUADAS-2. This is a confirmed stale named framework reference unless there is an explicit compatibility/legacy rule elsewhere. Do not simply delete QUADAS-2: existing reviews and older studies may have been appraised with it. The protocol should eventually distinguish QUADAS-3 as the current preferred tool for new diagnostic accuracy reviews and QUADAS-2 as a legacy tool for older reviews or when a project explicitly used it.

## 11. Resource 5 availability conclusion

The fifth-edition EBM book is findable through Elsevier, Google Books and library catalogs. Google Books exposes selected pages only. The official publisher offers purchase access; no free complete official copy was located. It is not necessary for the current project because the uploaded Users' Guides, Cochrane, GRADE and Causal Inference resources provide the more methodologically relevant material. If the owner wants its full text analyzed, they would need to provide authorized access or a copy.

## 12. Open questions

1. What is the exact source of Guyatt's remembered phrase “wildly unfeasible”? The 2025 Core GRADE 4 article substantiates usability/time/complexity criticisms but not that exact phrase.
2. How should AskRigor handle ROBINS-I V2 while it remains a draft? Likely document the draft status and avoid presenting it as finalized; if used, identify exact version and limitations.
3. Does HRP's broad “ROBINS-I or Newcastle-Ottawa” wording get narrowed by other rules? Full cross-reference still required.
4. Does HRP's current QUADAS-2 reference need replacement, dual-version handling, or only a current-version note? QUADAS-3 has been verified as published.
5. What decision thresholds, if any, are appropriate in general AskRigor answers where the user has not supplied values? Do not invent thresholds.
6. How should evidence from RCTs and NRSI be integrated for different estimands and populations? GRADE Guidance 24 and Hernán/Robins need deeper comparison.
7. The Cochrane Handbook Chapter 25 is still a 2019 text and does not yet fully reflect the Nov 2025 draft ROBINS-I V2. Treat the Handbook and live tool site as separate versioned sources.

## 13. Source access and citation record

Full/current online sources read:
- Cochrane Handbook Chapter 10, last updated November 2026, version 6.5.1.
- Cochrane Handbook Chapter 13, last updated August 2024, version 6.5.
- Cochrane Handbook Chapter 25, last updated October 2019, displayed in current version 6.5.
- GRADE Book pages last modified October 2026: principles for certainty, decision thresholds, overview, recommendations.
- Official ROBINS-I V2 tool page, Nov 2025 draft and archived Nov 2024 version.
- QUADAS-3 official Bristol tool page and primary paper.
- Hernán and Robins author page and free book.

The above are not protocol changes. They are evidence and conflict records only.
