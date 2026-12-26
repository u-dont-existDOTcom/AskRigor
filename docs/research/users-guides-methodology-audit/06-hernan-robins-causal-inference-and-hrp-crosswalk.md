# Evidence memo 06 — Hernán & Robins, Causal Inference: What If, and HRP crosswalk

Date: 2026-12-05
Status: source/version-limited review; further full-text inspection required
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The term counts and line numbers below are for HRP 20.6.54 / Universal 20.5.48. In #841 the confounding, selection, time-zero, target-trial, intervention identity and comparator controls survive. #829 adds an explicit design entry for IV/natural assignment (including identification assumptions and effect population), care-seeking/test-negative sampling, confounding by treatment reason/timing, unmeasured-confounder-strength analysis, post-outcome recall and mediator/collider adjustment. Its `MissingOutcomeHandling` also strengthens missing-data reasoning. Thus the table's IV absence and generic-only adjustment assessment no longer hold for #829. Neither draft explicitly names exchangeability, positivity, sequential exchangeability, treatment-confounder feedback or g-methods as a general longitudinal identification checklist; the newer rules are partial operational coverage, not a substitute for those assumptions. The older immortal-time/target-trial and well-defined intervention observations remain bounded to the named rules. See [ten methods decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/d0ce608d836/docs/design-decisions/research.md#ten-research-methods) and [observational adjustments](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#observational-adjustments): by default report doubtful adjustments rather than all adjusted variables; no blocking check was chosen.

**Original audit record follows (historical).**

## 1. Source identity and access

Official author page: https://miguelhernan.org/whatifbook
Citation: Hernán MA, Robins JM (2020). *Causal Inference: What If*. Boca Raton: Chapman & Hall/CRC.

The authors state that the book is freely downloadable and is divided into three parts: causal inference without models, causal inference with models, and causal inference from complex longitudinal data. The page explicitly says the online text may be revised/corrected without documenting all changes and instructs readers to use the latest version. The official page currently links a PDF named hernanrobins_WhatIf_19aug26.pdf.

Access limitation: the current 19 August 2026 PDF link was identified from the official author page, but the current web and file retrieval routes did not return the PDF contents. A 2 January 2025 author-hosted copy is indexed and search snippets expose its table of contents and selected passages. The notes below therefore distinguish source-verified contents/snippets from full-text reading. Do not claim that the full current 2026 version has been read. Reopen and compare the 2026 edition before finalizing the chapter-level assessment.

## 2. Book structure verified from the author-hosted 2 January 2025 copy

### Part I — Causal inference without models
1. A definition of causal effect
2. Randomized experiments
3. Observational studies
4. Effect modification
5. Interaction
6. Graphical representation of causal effects
7. Confounding
8. Selection bias
9. Measurement bias and “noncausal” diagrams
10. Random variability

### Part II — Causal inference with models
11. Why model?
12. IP weighting and marginal structural models
13. Standardization and the parametric g-formula
14. G-estimation of structural nested models
15. Outcome regression and propensity scores
16. Instrumental variable estimation
17. Causal survival analysis
18. Variable selection for causal inference

### Part III — Causal inference from complex longitudinal data
19. Time-varying treatments
20. Treatment-confounder feedback
21. G-methods for time-varying treatments
22. Target trial emulation
23. Causal mediation

The book's structure is important: it treats time-varying treatment and treatment-confounder feedback as distinct, difficult problems, rather than assuming ordinary regression adjustment is sufficient.

## 3. Core conceptual contribution

The book's causal question is counterfactual: what would the outcome have been under one well-defined intervention versus another? It emphasizes the distinction between:
- an individual causal effect, which requires comparing two potential outcomes for the same person;
- a population average causal effect, which can be identified under assumptions even though both potential outcomes cannot be observed for the same person.

This distinction is directly relevant to the HRP SpreadOfIndividualResults issue recorded in memo 04. An observed change in a treated individual is not that person's causal treatment effect. A parallel-group trial observes one potential outcome per participant, not both.

## 4. Observational-study identification conditions

The 2 January 2025 indexed text describes three key conditions for identifying causal effects from observational data:

1. Exchangeability: after conditioning on measured covariates, the treatment groups are comparable with respect to the potential outcomes (no residual confounding under the chosen conditioning set).
2. Positivity: within the covariate strata relevant to the target population, there is a positive probability of receiving each treatment strategy being compared.
3. Consistency: the observed outcome under the treatment actually received corresponds to the potential outcome under the specified intervention; the intervention must be sufficiently well-defined, and different treatment versions cannot be silently treated as identical.

The book stresses that these conditions can be heroic in observational studies. When they fail, a sophisticated estimator does not automatically recover a causal effect. The validity of the estimate depends on the assumptions, not merely the software or adjustment procedure.

The target-trial idea is introduced in Chapter 3: specify the hypothetical randomized trial that would answer the causal question, then describe how the observational data emulate its components. The protocol includes eligibility criteria, treatment strategies, assignment procedures, follow-up, outcomes, causal contrast and analysis. The book later develops sustained treatment strategies and time zero in Chapter 22.

## 5. Important methodological distinctions

### Effect modification versus interaction

Chapter 4 covers heterogeneity of treatment effects and effect modification. Chapter 5 treats interaction as the joint causal effect of two interventions. These are not simply interchangeable labels:
- Effect modification is about variation in a treatment effect across strata or covariate values.
- Interaction is a joint-intervention concept and is scale-dependent.
- A statistical interaction term is not automatically a biological mechanism or proof of synergy.
- The target contrast and scale must be specified before describing interaction.

### Confounding versus selection bias versus measurement bias

The book separates these structures:
- Confounding: common causes of treatment and outcome.
- Selection bias: conditioning on a common effect/collider or selecting into the analyzed sample in a way that induces noncomparability.
- Measurement bias: mismeasurement of treatment, outcome or confounders; exchangeability, positivity and consistency alone do not solve measurement bias.

This is useful because “adjusted for confounders” is not a universal response to all bias. Adjustment can create bias when conditioning on colliders or inappropriate variables; mismeasured covariates may leave residual confounding or create other errors.

### Time-varying confounding and treatment-confounder feedback

Chapters 19–21 explain why standard regression can fail when:
- past treatment affects a time-varying confounder;
- that confounder affects future treatment and outcome;
- the confounder is therefore both a consequence of prior treatment and a confounder of later treatment.

Simply adjusting for the time-varying confounder can block part of the earlier treatment effect or induce bias. G-methods (including inverse-probability weighting/marginal structural models, the g-formula and G-estimation) were developed for such structures, under their own assumptions.

### Target trial emulation and time zero

Chapter 22 covers intention-to-treat and per-protocol effects, sustained strategies, emulating trials using observational data, and time zero. This is directly relevant to immortal-time bias, eligibility alignment, treatment assignment and follow-up start. A study that defines eligibility, treatment assignment and follow-up at inconsistent times can create serious bias even if it adjusts for many covariates.

## 6. Comparison with HRP 20.6.54

HRP 20.6.54 already contains meaningful partial coverage:
- ResearchQuestionAndEstimandGate explicitly specifies target population, exposure/intervention, comparator, comparator composition, inferential contrast, endpoint and time horizon; it also includes time zero, risk windows, control windows, selection conditions, temporal null models and ascertainment.
- StudyDesignCapabilityMatrix distinguishes prospective/retrospective cohort, case-control, self-controlled, ecological, passive surveillance and other designs, and explicitly says observational associations cannot automatically establish causality.
- StudyMethodReliabilityGate requires examination of confounding, selection, measurement, missing data, exposure and outcome definitions, analysis population and sensitivity analyses.
- StatisticalAndClinicalInterpretation requires causal diagrams, target-trial logic, negative controls and sensitivity analyses where appropriate, and says multivariable adjustment alone does not imply causality.
- UniversalFullTextAcquisitionProtocol requires extraction of adjustment variables, omitted confounders, time zero, selection conditions, ascertainment, and outcome definitions.
- ComparatorLineageAndProgramCongruenceAudit handles predecessor/comparator ancestry and the limits of relative comparisons.

These are real strengths. The book should not be imported as though HRP has no causal inference safeguards.

### Potential gaps to verify

The canonical HRP and Universal XML do not use the exact terms “exchangeability” or “positivity” in their current text. They also do not appear to name “treatment-confounder feedback” or “g-methods” explicitly. This does not prove the concepts are absent: related safeguards may be expressed in other language. The following should be checked as distinct questions:

1. Does the protocol require an explicit exchangeability/conditional-exchangeability assessment for observational causal claims, including plausible unmeasured confounding?
2. Does it require a positivity/overlap check and disclosure when some target-population strata have no comparable treatment options?
3. Does it define the intervention sufficiently to satisfy consistency, including treatment versions, dose, route, adherence, treatment strategy and co-interventions?
4. Does it detect time-varying confounding and treatment-confounder feedback, and prevent ordinary regression adjustment from being treated as adequate?
5. Does it require eligibility, treatment assignment and follow-up to align at time zero when emulating sustained treatment strategies?
6. Does it distinguish the estimand (assignment/ITT, per-protocol, sustained strategy, treatment-policy) before choosing adjustment and censoring methods?
7. Does it require explicit assumptions for instrumental-variable, difference-in-differences, regression-discontinuity or other alternative identification strategies rather than treating them as generic fixes for unmeasured confounding?
8. Does it separate effect modification from interaction and require the scale to be stated?

The exact source text should be traced before labeling any item a confirmed gap. HRP already has a number of design-specific and time-zero controls.



### Coverage classification after exact canonical XML search

A full text search of HRP 20.6.54 and Universal 20.5.48 clarifies the potential gaps:

| What If concept | Exact HRP coverage | Status |
|---|---|---|
| Exchangeability / conditional exchangeability | HRP audits confounders and omitted confounders, selection, baseline severity and sensitivity; it does not name exchangeability or explicitly require an identification-assumption statement. | Partial conceptual coverage; explicit assumption check may improve precision. |
| Positivity / overlap | No explicit term or rule requiring overlap/positivity assessment was found. | Potential gap. |
| Consistency / well-defined intervention versions | HRP captures dose, route, formulation, schedule, component, bundle, comparator composition, co-interventions and exposure regime. | Strong operational partial coverage; no explicit potential-outcome consistency assumption. |
| Treatment-confounder feedback | No explicit mention. | Potential gap for longitudinal observational studies. |
| Time-varying confounding | Mentioned only as a limitation of self-controlled designs; not developed as treatment-confounder feedback or longitudinal causal identification. | Partial recognition, not a full longitudinal causal method. |
| G-methods / IP weighting / g-formula / G-estimation | No explicit named methods found. | Potential method-selection gap when treatment-confounder feedback applies; not a universal requirement. |
| Target trial | StatisticalAndClinicalInterpretation says to use target-trial logic; ResearchQuestionAndEstimandGate has population, exposure, comparator, endpoint, time zero, risk windows and selection fields. | Strong partial coverage; not a full target-trial emulation protocol with all trial components. |
| Immortal-time bias | HRP names it once as a bias check in `EvidenceQualityBiasAndCOI` (line 4295 on main); it gives no time-zero rule tied to that check. | Partial coverage; a fuller time-zero rule for longitudinal observational emulation remains a candidate. |
| Propensity scores / IV methods | No explicit named method found in 20.6.54 (IV/natural assignment now explicit in #829; see update). | Not necessarily a defect; method selection should depend on the estimand and identification assumptions. |

This corrects any impression that all these concepts are absent. Several are covered operationally in other language, especially intervention version consistency and target-trial/estimand fields. The strongest remaining candidates are positivity, explicit exchangeability/identification assumptions, time-varying confounding/treatment-confounder feedback, immortal-time bias and g-method selection when applicable.

## 7. ROBINS-I relationship

ROBINS-I is a risk-of-bias appraisal tool for nonrandomized studies of interventions; Hernán and Robins provide a causal-inference framework and methods for defining and identifying causal effects. They are related but not interchangeable:
- ROBINS-I does not itself estimate the causal effect.
- A ROBINS-I judgment does not prove exchangeability, positivity or consistency.
- A “low risk” tool rating should not be treated as proof that unmeasured confounding is absent.
- A target-trial label does not guarantee the observational data actually emulate the target trial.
- The target-trial specification, estimand and identifying assumptions should be explicit before applying an appraisal tool.

This is a critical distinction for AskRigor's current broad “ROBINS-I or Newcastle-Ottawa Scale” entry. A structured risk-of-bias tool should not replace the causal identification analysis.

## 8. Resource 5 — Straus et al. EBM 5th edition

Independent search confirms the fifth edition exists:
Straus SE, Glasziou P, Richardson WS, Haynes RB. *Evidence-Based Medicine: How to Practice and Teach EBM*. 5th ed. Elsevier, 2018/2019. ISBN 9780702062964 (print) / 9780702062971 (e-book).

Publisher page: https://shop.elsevier.com/books/evidence-based-medicine/straus/978-0-7020-6296-4
Google Books preview: https://books.google.com/books?id=BkRPDwAAQBAJ

Contents cover asking answerable clinical questions, acquiring evidence, appraising evidence, therapy, diagnosis/screening, prognosis, harm, evaluation and teaching. The publisher page offers purchase access; Google Books shows limited preview/contents, not a complete freely readable book. Do not claim to have read the full text. Resource 5 is located bibliographically but remains full-text inaccessible through the public routes checked.

## 9. Current decision status

- Confirmed: What If is a relevant causal-inference resource, and the latest official author page links a 19 August 2026 revision.
- Confirmed: the 2 January 2025 indexed copy's contents cover DAGs, confounding, selection bias, measurement bias, positivity/exchangeability/consistency, time-varying confounding, g-methods and target-trial emulation.
- Access-limited: the latest 2026 PDF could not be retrieved in this environment; the 2025 copy is only partially visible through search-indexed excerpts. No full-book chapter audit is claimed.
- Confirmed: the current HRP has strong partial coverage of target-trial logic, confounding, selection, measurement, time zero and estimands.
- Potential gap: explicit positivity, exchangeability and treatment-confounder-feedback checks are not named in the current canonical text. Their substantive coverage needs a rule-by-rule crosswalk before proposing additions.
- Confirmed: ROBINS-I is not a substitute for causal identification analysis.
- Confirmed: the Straus 5th edition is located, but full text is not freely available through the official sources checked.

## 10. Sources

- Official author page and latest-version notice: https://miguelhernan.org/whatifbook
- Indexed author-hosted 2 January 2025 copy: https://miguelhernan.org/s/hernanrobins_WhatIf_2jan25.pdf
- Officially linked 19 August 2026 latest PDF (retrieval failed in this environment): https://miguelhernan.org/s/hernanrobins_WhatIf_19aug26.pdf
- Hernán & Robins, target trial and identification conditions: search-indexed excerpts from Chapters 3 and 22 of the author-hosted copy.
- Elsevier publisher page for Straus et al.: https://shop.elsevier.com/books/evidence-based-medicine/straus/978-0-7020-6296-4
- Google Books limited preview: https://books.google.com/books?id=BkRPDwAAQBAJ


### Additional exact crosswalk: HRP tool list and GRADE pathways

HRP 20.6.54 `EvidenceQualityBiasAndCOI` currently routes all observational studies to “ROBINS-I or Newcastle-Ottawa Scale,” and diagnostic studies to QUADAS-2; certainty is “GRADE or a transparent modified GRADE.” It does not distinguish intervention from exposure effects or specify the NRSI starting pathway. The October 2026 GRADE Book explicitly presents both start-low and advanced ROBINS-I/high-start routes. The protocol therefore needs a declared route and a safeguard against double-counting confounding/selection, not merely a longer list of tools.


## 11. Updated source access and causal-identification crosswalk — 2026-12-05

The current official author page (https://miguelhernan.org/whatifbook) links the latest 19 August 2026 PDF and warns that the online text may be revised without a detailed change log. The current PDF's indexed contents confirm the same longitudinal structure: Chapter 19 time-varying treatments and sequential exchangeability; Chapter 20 treatment-confounder feedback; Chapter 21 g-methods; Chapter 22 target-trial emulation, ITT/per-protocol effects and time zero.

The current 2026 PDF text accessible in this pass includes the Part I identification conditions. It describes conditional exchangeability, positivity and consistency as requirements for identifying causal effects, and states that the identifying assumptions are not all empirically verifiable. It also warns that model adjustment cannot compensate for a failure of positivity or an ill-defined intervention.

**Access boundary:** the current 2026 PDF's indexed text for early chapters and contents was accessible, but its later full-text Chapters 19–22 could not be opened or downloaded in this environment. The detailed Chapter 20 explanation of treatment-confounder feedback and Chapter 21 g-methods below was checked in the authors' 2 January 2025 copy, not claimed as full-text reading of the 2026 edition. The latest edition's contents confirm those chapters remain present; the chapter-level text comparison remains provisional.

### Refined HRP/Universal coverage map

- **Exchangeability:** partial semantic coverage through confounding/omitted-confounder audits and sensitivity analysis; no explicit identifying-assumption declaration.
- **Positivity/overlap:** no explicit positivity or overlap requirement found in the loaded HRP causal/statistical modules.
- **Consistency:** strong operational coverage of intervention identity/version, dose, route, formulation, schedule, co-interventions and comparator composition; formal counterfactual consistency is not named.
- **Sequential exchangeability:** no explicit rule for time-varying treatment conditional on past treatment and covariate history.
- **Time-varying confounding:** partial coverage; HRP says self-controlled designs do not automatically avoid it.
- **Treatment-confounder feedback:** no explicit recognition that past treatment can change a later confounder that affects subsequent treatment and outcome.
- **G-methods:** no named method-routing instruction for treatment-confounder feedback; these are conditional methods, not universal requirements.
- **Target trial/time zero:** substantial existing coverage; HRP requires target-trial logic and explicit time zero, but the full emulation checklist and immortal-time bias should be tested for completeness.

### Synthetic regression status

Memo 16 records seven executed assertions across individual treatment effects, noninferiority and meta-analysis dependence. These tests do not validate the causal estimators in What If. The next source-dependent step is to retrieve the complete 19 August 2026 Chapters 19–22 and compare their exact language with HRP before finalizing any longitudinal-causal wording.


## 12. Exact canonical XML scan — 2026-12-05

The full canonical XML files on main were fetched directly and searched, in addition to the section-level protocol-loader checks. This is a term-location audit, not a substitute for semantic reading.

| Term | HRP XML | Universal XML | Interpretation |
|---|---:|---:|---|
| positivity | 0 | 0 | No explicit positivity requirement found. |
| exchangeability | 0 | 0 | No explicit exchangeability requirement found. |
| treatment-confounder feedback | 0 | 0 | Not named. |
| sequential exchangeability | 0 | 0 | Not named. |
| g-methods | 0 | 0 | Not named. |
| time-varying confounding | 1 | 0 | HRP occurrence is the self-controlled-design limitation; no longitudinal treatment-feedback rule. |
| target-trial logic | 1 | 0 | HRP names target-trial logic in its causal-inference discipline; Universal has no corresponding explicit target-trial rule. |
| consistency | 13 | 6 | These are general uses (source/protocol/internal consistency and related language), not an explicit potential-outcomes consistency condition. |
| overlap | 20 | 3 | Uses concern overlapping windows/cohorts/records or other ordinary overlap, not positivity/overlap of treatment assignment across covariate strata. |

The exact XML scan confirms the distinction between terminology and semantic coverage:
- HRP already has confounder/selection audits, time zero, target-trial logic, sensitivity analysis, and exact intervention/comparator identity.
- Those rules partially cover exchangeability and consistency operationally.
- The formal positivity condition and longitudinal sequential-exchangeability/treatment-confounder-feedback structure are not explicit in either canonical XML.
- A proposed change should not simply add vocabulary. It should add a triggered check for the target causal contrast, the relevant covariate strata, treatment availability/overlap, well-defined intervention versions, and—when treatment varies over time—past treatment, time-varying confounders and whether conventional adjustment remains valid.


## 13. Additional direct text from the current 19 August 2026 PDF

The current PDF is not limited to its table of contents. Its accessible early-chapter text directly states:
- Chapter 1: only one of an individual's two potential outcomes is observed; individual causal effects are generally not identifiable from observed data.
- Chapter 3: positivity requires a positive probability of each treatment level for every relevant covariate stratum in the target population; the text notes that positivity can sometimes be empirically checked, unlike exchangeability.
- Chapter 4/7 cross-references: when time-varying treatments require adjustment for variables affected by prior treatment, conventional stratification can be biased; the authors state that g-methods are the methods of choice in this setting because conventional stratification may induce selection bias.

This current-edition text strengthens the identification and treatment-feedback conclusions. However, the full text of Chapters 19–22 themselves still was not accessible: the PDF extraction ends before those pages, and an attempted screenshot of the printed Chapter 20 page failed. The detailed longitudinal chapter exposition remains unverified in the 2026 version.


## 14. Additional peer-reviewed methodological sources — 2026-12-05

Two additional sources were located through OpenAlex's all-journals index and their PubMed abstracts were read:

- Cole & Hernán (2008), “Constructing inverse probability weights for marginal structural models” (PMID 18682488; PMCID PMC2732954; DOI 10.1093/aje/kwn164). Its abstract states that weighting can adjust measured confounding and selection under consistency, exchangeability, positivity and correct weight-model specification, and that unlike standard statistical methods it can appropriately adjust for measured time-varying confounders affected by prior exposure. It also emphasizes diagnostics and sensitivity analyses.
- Naimi et al. (2011), “A comparison of methods to estimate the hazard ratio under conditions of time-varying confounding and nonpositivity” (PMID 21747286; PMCID PMC3155387; DOI 10.1097/EDE.0b013e31822549e8). Its abstract reports that marginal structural Cox models were less biased in most simulated scenarios, but neither standard nor marginal structural Cox models fully resolve bias under time-varying confounding and nonpositivity.

Full-text acquisition was attempted for both; Europe PMC timed out and the owner library had no admitted public copy. Their abstracts are the basis for the statements above. This supports a critical protocol caveat: g-methods can address treatment-confounder feedback under their assumptions, but they do not repair positivity violations or misspecified treatment/weight models.
