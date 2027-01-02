# Evidence memo 03 — full Users' Guides chapter review and HRP crosswalk

Date: 2026-12-05
Status: interim critical review; additional chapters and primary-source verification may extend it
Source: *Users' Guides to the Medical Literature: Essentials*, 3rd ed. (2015), uploaded PDF, 545 pages. Chapter page numbers below are printed book pages unless stated otherwise.
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The chapter-by-chapter HRP 20.6.54 descriptions and UG-01–12 are historical. Both newer snapshots still have question-specific `EvidenceLayers`/`NoSingleLayerDominates`, full-text/source triage, `ResearchQuestionAndEstimandGate`, comparator-lineage and method audits, conditional risk and `AbsoluteImpact`/`NNTAndNNH`, design-specific capability descriptions, `ModelCalibration`, and the generic appraisal-tool list. UG-07/08/09 remain partial or tool-routing gaps, not absence of general study appraisal. UG-11 is now partly addressed by `AIPerformanceClaims`; the named appraisal tools have not been updated. The proposed clinically important interval comparison is partly addressed by `MinimalImportantDifferenceAndCoreOutcomes`; the owner chose that scope rather than a universal threshold rule ([decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules)). #829 additionally specifies earlier-detection comparisons, care-seeking/test-negative samples and IV/natural assignment; a trustworthiness screen, confounding by reason/timing, unmeasured-confounder strength, recall bias, mediator/collider adjustment and missing-outcome handling extend the chapter 5/6/10/11/12 appraisal comparisons. Its Universal conclusion-versus-result check strengthens UG-04/10. These are model-facing additions, not proof a system performs every audit ([ten-method decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/d0ce608d836/docs/design-decisions/research.md#ten-research-methods)).

**Original audit record follows (historical).**

## 1. What the book is — and is not

The supplied file is the Essentials version, 18 chapters in seven sections. The larger Manual includes additional chapters. In particular, the chapter “Evidence-Based Medicine and the Theory of Knowledge” is referenced in the Essentials' introductory material but is not itself included in this uploaded 18-chapter volume. The user's original request therefore cannot be fully satisfied on epistemology from this file alone.

The book is aimed at clinicians applying evidence to individual patient care. It is not a comprehensive systematic-review manual, a general philosophy of science text, or a modern AI research methods guide. Its methods are often useful to AskRigor, but the clinical point-of-care workflow must not be mistaken for a complete deep-research protocol.

## 2. Chapter-by-chapter assessment

### Chapter 1 — How to Use the Medical Literature (pp. 1–8)

Core workflow: Ask → Acquire → Appraise → Apply → Act. Appraisal is split into risk of bias and results; application is split into generalizability/particularization and patient importance/trade-offs.

Important nuance on pp. 4–6: the authors say that if rigorous systematic reviews are available, efficient EBM can bypass critical appraisal of primary studies and proceed to review appraisal; if rigorous evidence-based recommendations exist, the clinician can evaluate them directly. They immediately qualify this: recommendations may be inconsistent with best evidence or patient values. Search examples are illustrations, not definitive current searches, because literature and databases change.

AskRigor comparison:
- Strong alignment with ResearchQuestionAndEstimandGate, StudyMethodReliabilityGate, StatisticalAndClinicalInterpretation and source verification.
- Tension with UniversalFullTextAcquisitionProtocol: the book's point-of-care shortcut favors appraisal of rigorous reviews rather than every primary study; HRP requires decision-critical primary studies to be read/audited when their unseen methods/results could change the conclusion. This is not a logical contradiction: different operational goals. For routine point-of-care use, a current rigorous review may be sufficient; for deep, controversial, safety or disputed claims, selective primary-source verification is justified. AskRigor's definition of “decision-critical” should prevent needless full-text review of every study, but the bar must not be lowered when a pivotal study could change the conclusion.
- Figure 1-1 on printed p. 5 makes the five-step loop explicit; useful as an explanatory diagram for the protocol.
- “Apply” requires both transportability and patient-important outcome relevance; a result can be valid in its study population yet not apply to the target user.

### Chapter 2 — What Is Evidence-Based Medicine? (pp. 9–23)

Three principles: best available evidence, methods for judging confidence in estimates, and evidence alone is insufficient for clinical decisions because benefits, harms, burdens, costs and values/preferences must be considered.

The chapter's cumulative meta-analysis examples (Figures 2-1 and 2-2, pp. 11–13) show that expert recommendations can lag behind accumulated evidence, including continuing to recommend an intervention despite lack of evidence of benefit. This supports AskRigor's insistence on inspecting the evidence rather than treating expert consensus as decisive.

The chapter presents an evidence hierarchy for therapy (n-of-1 randomized trials, multi-patient RCTs, observational studies with patient-important outcomes, basic research, clinical experience) on p. 15. Crucially, it says the hierarchy is “far from absolute” and introduces GRADE as a more sophisticated framework. It notes that observational evidence can be upgraded for large and consistent effects (examples include insulin in diabetic ketoacidosis and hip replacement for severe osteoarthritis). It also says “there is always evidence”; the evidence may simply warrant very low confidence.

AskRigor comparison:
- The hierarchy is a useful teaching aid but must not be implemented as a universal ranking. AskRigor's NoSingleLayerDominates and EvidenceLayerMisuseControl are more explicit and generalizable across question types. The book itself qualifies the hierarchy, and it gives different top designs for diagnostic and prognostic questions.
- For treatment-effect estimation, the book's general preference for RCTs is compatible with StudyDesignCapabilityMatrix when randomization is feasible and properly implemented. It is not a reason to discount observational evidence for rare harms, long-term outcomes or infeasible/ethically impossible randomization.
- Strong alignment with the HRP rule that policy/authority does not settle biology and that a non-significant result does not establish no effect.
- Patient values are not a substitute for empirical effect estimation. AskRigor should separate effect estimates from value-based choices, and not invent patient preferences.

### Chapter 3 — What Is the Question? (pp. 25–42)

Distinguishes background from foreground questions and three uses of literature: staying alert to new evidence, solving a defined problem, and answering background questions. Introduces PICO and variants for prognosis and diagnostic accuracy; identifies five question types (therapy, harm, differential diagnosis, diagnosis, prognosis) and links them to appropriate designs.

Important: a question must be sufficiently precise to search and appraise; overly narrow eligibility criteria can exclude relevant studies, while a poorly defined question creates ambiguity about the relevant evidence.

AskRigor comparison:
- Strong alignment with ResearchQuestionAndEstimandGate and StudyDesignCapabilityMatrix.
- PICO alone is not enough for complex causal questions, harms, exposure timing, competing risks, diagnostic thresholds, or program/component comparisons. AskRigor's richer estimand fields are more expressive; PICO should be a simple view, not a replacement.
- The book's alerting systems are dated examples; retain the principle of active evidence surveillance, not the named products or their performance claims.

### Chapter 4 — Finding Current Best Evidence (pp. 43–84)

The book recommends first searching evidence summaries/guidelines, then preappraised research, then non-preappraised primary literature when the upper levels fail, are outdated, do not cover the question, or are suspect. It discusses federated searching across levels, search filters, and broad versus narrow strategies.

Crucial qualifications:
- No single resource is a one-stop shop.
- Resources at different levels are complementary.
- Higher-level summaries can be stale because of processing delays.
- Lower-level databases are broader and less specific.
- Question type affects resource suitability: Cochrane-style RCT-oriented sources may be inadequate for rare harms; background questions may be better served by topic summaries.
- Preappraisal increases the likelihood of finding sound evidence but does not guarantee it; the reader should still critically appraise the evidence.
- Google is not a transparent evidence filter, but can help with background questions, unfamiliar terminology, rare patterns and search-term discovery. Google Scholar may retrieve more records than PubMed but its algorithms are opaque.
- Free-only searching can create a partial and biased view of evidence.
- The authors' PubMed filters and named services are from 2013–2015 and must not be copied as current validated search strategies without revalidation.

AskRigor comparison:
- Apparent tension: the book proposes a sequential top-of-pyramid-first clinical search, while HRP EvidenceLayers says layers are not a fixed discovery order and calls for early bounded sampling across relevant layers. This is primarily a difference in purpose. The book optimizes efficient clinician access to trustworthy current recommendations; AskRigor handles deep, controversial, safety and real-world questions where lower-tier clinical signals, traditional evidence, regulatory sources or unusual outcomes may reveal terminology and hypotheses absent from summaries.
- Reconciliation: begin with high-quality syntheses as an efficient map, but do not let them dictate discovery order or suppress other relevant layers. Search newer primary studies beyond the review's cutoff; inspect registries and regulatory evidence for harms; sample relevant clinical/community sources early when they can identify variants, rare signals or overlooked outcomes.
- Strong alignment with HRP's warning that guidelines vary greatly in trustworthiness and require process transparency.
- HRP's multi-layer and citation-backchain requirements go beyond the book's older search examples.

### Chapter 5 — Why Study Results Mislead: Bias and Random Error (pp. 85–94)

Explains random error as imprecision and bias as systematic deviation. Describes bias from baseline prognostic differences, differences arising during the study (co-intervention, placebo effects, outcome assessment), and differences at study completion (loss to follow-up, early stopping, exclusions). Table 5-1 compares bias-reduction strategies for RCTs and observational harm studies.

Useful teaching model, but it is not a complete taxonomy of modern causal bias. It does not fully develop selection/collider bias, time-varying confounding, immortal time bias, positivity, measurement error, negative controls, target trial emulation, or sensitivity analysis for unmeasured confounding.

AskRigor comparison:
- Strong alignment with StudyMethodReliabilityGate, EvidenceQualityBiasAndCOI and the HRP's explicit confounding, selection and missing-data safeguards.
- The book's three-stage teaching model should not be used as an exhaustive list. Hernán & Robins' causal framework and modern design-specific tools are needed for longitudinal observational studies.
- Important point: randomization primarily balances baseline prognostic factors for the assigned contrast; it does not guarantee adequate follow-up, valid outcomes, adherence, correct analysis or reporting. HRP says this explicitly.

### Chapter 6 — Therapy (Randomized Trials) (pp. 95–126)

Appraisal covers randomization sequence, allocation concealment, baseline prognostic balance, blinding, co-interventions, follow-up, intention-to-treat, stopping early, outcome relevance, magnitude and precision, and applicability. It emphasizes patient-important outcomes and warns against relying on surrogate outcomes.

AskRigor comparison:
- Strong alignment with StudyMethodReliabilityGate, StudyDesignCapabilityMatrix and StatisticalAndClinicalInterpretation.
- HRP is more explicit about comparator composition, sponsor control, dose/formulation, endpoint ancestry, adverse-event solicitation and post-discontinuation capture.
- The book's checklist is useful pedagogically but should not be converted into a simplistic pass/fail score. The importance of each domain depends on the outcome, estimand and study context.

### Chapter 7 — How to Use a Noninferiority Trial (pp. 127–148)

This is especially important. The book says noninferiority margins must be clinically defensible and not accepted uncritically from investigators. An overly permissive margin can permit a treatment that is meaningfully worse to be declared noninferior. It examines preservation of the standard treatment effect, assay sensitivity, comparator performance, adherence and analysis populations.

It warns that intention-to-treat analyses can bias toward noninferiority when nonadherence dilutes differences, while per-protocol analyses can compromise randomization; agreement between both analyses provides reassurance, and disagreement weakens inference.

AskRigor comparison:
- StudyDesignCapabilityMatrix recognizes that noninferiority is only within a prespecified margin but does not, in the visible design entry, require justification of the margin, assay sensitivity, active-control constancy/preservation, or both ITT and per-protocol analyses.
- This is a potential gap in the specific noninferiority appraisal path, not proof that the entire HRP lacks these safeguards. Search all HRP sections for existing margin/assay-sensitivity rules before proposing a change.
- Modern guidance should be checked before copying the book's treatment of ITT and PP: neither analysis is universally unbiased for every estimand. Define whether the target is treatment-policy/assignment or adherence/per-protocol effect; interpret both with the assumptions they require.

### Chapter 8 — Does Treatment Lower Risk? (pp. 149–164)

Explains 2x2 tables, absolute risks, risk differences, relative risks, relative risk reductions, odds ratios, NNT/NNH and survival analysis. It correctly emphasizes that relative reductions can sound impressive when absolute baseline risk is low; NNT requires a defined follow-up period; survival methods account for differing follow-up; competing risks matter.

Potentially overstrong heuristic: on pp. 155–156, the authors suggest a more or less constant relative risk reduction is usually reasonable and recommend assuming it unless evidence suggests otherwise. This is a simplifying clinical heuristic, not a universal transportability rule. Effect modification can occur; baseline risk may be a proxy for other effect modifiers; absolute effects depend on baseline risk and time horizon.

AskRigor comparison:
- Strong alignment with HRP AbsoluteImpact, NNTAndNNH, ConditionalRiskLanguage, risk adjective reference-class rule and time-horizon fields.
- HRP should not adopt a universal constant-RRR assumption. If transporting relative effects to a different baseline risk, state the assumption and check for effect modifiers; present sensitivity across plausible relative effects when the assumption matters.
- AskRigor's requirement to provide both arms' rates, counts, time horizon and harms is more explicit.

### Chapter 9 — Confidence Intervals (pp. 165–178)

Argues that the question “was the study large enough?” should be answered by examining the confidence interval relative to effects that would matter, rather than relying on sample-size/power calculations or a p-value threshold. Negative trials often fail to exclude important benefit or harm.

Important caveat: confidence intervals quantify sampling uncertainty under the statistical model; they do not account for systematic bias, poor measurement, selective reporting or model misspecification. The book's explanation is clinically useful but should be supplemented with technically precise frequentist interpretation and Bayesian alternatives where relevant.

AskRigor comparison:
- Strong alignment with WordsAreNotSizes, AbsoluteImpact and null-association calibration.
- The HRP should explicitly require comparing intervals with clinically meaningful thresholds where available, while disclosing who chose the threshold and not inventing one.
- GRADE Book 2026's threshold-based certainty framework is a current extension, but thresholds are decision-context dependent.

### Chapter 10 — Harm (Observational Studies) (pp. 179–210)

Explains why RCTs often cannot answer harm questions: unethical exposure assignment, rare or delayed outcomes, inadequate follow-up, and poor harms reporting. Covers cohort and case-control studies, confounding, selection and exposure/outcome measurement. It argues that randomized trials can give less biased estimates when feasible, but observational designs are essential for many harms.

AskRigor comparison:
- Strong agreement with NoSingleLayerDominates: the best design depends on the question and feasibility; observational evidence is often indispensable for rare, delayed or unethical-to-randomize exposures.
- HRP's design matrix is more detailed, covering self-controlled, ecological, passive/active surveillance and case-only designs.
- The chapter's risk-of-bias questions are not a substitute for a current design-specific appraisal framework. ROBINS-I is not appropriate for every exposure or observational design; ROBINS-E and other tools may be relevant.
- Do not treat an association as causal merely because exposure preceded outcome; use modern confounding and selection-bias analysis.

### Chapter 11 — The Process of Diagnosis (pp. 211–222)

Explains diagnostic reasoning as updating pretest probability with new information, not simply recognizing a disease from a symptom. It emphasizes clinical context, prevalence and sequential testing.

AskRigor comparison:
- Supports the HRP's need to define the target condition, population and clinical context before interpreting a test.
- For non-clinical research, the same Bayesian updating principle can be used, but avoid pretending that qualitative clinical priors are measured probabilities.

### Chapter 12 — Diagnostic Tests (pp. 223–250)

Covers sensitivity, specificity, likelihood ratios, pretest/posttest probabilities, reference standards and the design features needed for credible diagnostic accuracy studies. Important concerns include appropriate patient spectrum, blinding and verification against the reference standard.

AskRigor comparison:
- Strong alignment with design-specific appraisal.
- HRP names QUADAS-2, but QUADAS-3 was published in 2026 and should be assessed as the current diagnostic accuracy tool for new reviews. QUADAS-2 should remain identifiable for legacy reviews rather than being erased.
- A diagnostic accuracy estimate does not establish clinical utility or improved patient outcomes; HRP already says this.

### Chapter 13 — Prognosis (pp. 251–268)

Emphasizes representative inception cohorts, complete follow-up, sufficient duration, measurement of prognostic factors, and applicability to the individual. Distinguishes predicting future outcomes from estimating treatment effects.

AskRigor comparison:
- Strong alignment with prospective cohort capability and transportability requirements.
- Prediction models need more modern appraisal than this chapter supplies: calibration, discrimination, overfitting, external validation, missing data, data leakage and fairness. PROBAST+AI and TRIPOD+AI are appropriate supplements.

### Chapter 14 — The Process of a Systematic Review and Meta-analysis (pp. 269–290)

Covers review question, protocol, search, selection, extraction, risk-of-bias assessment, synthesis and transparent reporting. A review's credibility depends on its methods, not its title or pooled estimate.

AskRigor comparison:
- Strong alignment with research orchestration, source verification, search audit, evidence ancestry and full-text acquisition.
- Modern Cochrane, PRISMA 2020/PRISMA-S and ROB-ME are more current operational references.
- The book's process chapter is not a substitute for current search reporting and missing-evidence appraisal.

### Chapter 15 — Understanding and Applying Results of Systematic Reviews and Meta-analysis (pp. 291–326)

Separates review conduct from confidence in the evidence estimates. Discusses GRADE, risk of bias, inconsistency, indirectness, imprecision and publication bias. It advocates outcome-specific risk-of-bias appraisal and transparent confidence ratings.

AskRigor comparison:
- Strong alignment with the distinction between study quality, review quality and certainty in a body of evidence.
- The book uses the older GRADE framing and language; current GRADE Book (October 2026) adds threshold-anchored certainty assessment, explicit absolute estimates, updated NRSI pathways and guidance on avoiding double-counting.
- Do not assign one generic certainty label to a whole review or all outcomes.

### Chapter 16 — Network Meta-analysis (pp. 327–356)

Explains direct and indirect comparisons, the transitivity assumption, inconsistency, and confidence in each pairwise comparison. Rankings should not be interpreted without examining the evidence underlying each comparison.

AskRigor comparison:
- Strong alignment with design/estimand specificity and uncertainty.
- Add CINeMA for structured network meta-analysis confidence appraisal. Do not treat treatment rankings as proof of meaningful differences when estimates are imprecise or indirect.

### Chapter 17 — Clinical Practice Guidelines and Decision Analyses (pp. 357–388)

Evaluates recommendation development, systematic review underpinning, guideline panel composition, conflicts of interest, values, resources and decision analyses. Emphasizes that guideline recommendations can diverge from evidence or patient values and should be appraised rather than accepted by authority.

AskRigor comparison:
- Strong alignment with the guideline/source audit and symmetric COI rules.
- AGREE II remains useful for guideline reporting/quality, but it does not replace checking evidence certainty, panel conflicts, sponsor influence, recommendation logic or the evidence-to-decision pathway.
- GRADE EtD and current threshold guidance provide more current frameworks.

### Chapter 18 — Decision Making and the Patient (pp. 389–416)

Distinguishes paternalistic, informed and shared decision-making models. Emphasizes communication of absolute risks and patient preferences, and acknowledges that individuals differ in the role they want to play.

AskRigor comparison:
- Useful for communicating evidence without imposing values.
- AskRigor is not the patient's clinician and should not silently convert an evidence estimate into a personal recommendation. It can explain trade-offs, identify preference-sensitive choices and ask what matters to the user when necessary.
- This chapter is clinical and interpersonal; its principles should be adapted, not treated as a generic AI recommendation algorithm.

## 3. Cross-resource and HRP contradiction/tension register

| ID | Resource position | AskRigor position | Classification | Disposition |
|---|---|---|---|---|
| UG-01 | Therapy evidence hierarchy places RCTs above observational studies, with a hierarchy diagram (Ch. 2, p. 15). | EvidenceLayers / NoSingleLayerDominates; claim-specific weight. | Apparent contradiction; scope-specific. The book itself says the hierarchy is far from absolute and uses different hierarchies for diagnosis/prognosis. | Keep HRP's claim-specific rule; use RCT preference only for causal intervention effects when randomization is feasible and adequate. |
| UG-02 | Clinical efficiency can bypass appraisal of primary studies when rigorous systematic reviews/recommendations exist (Ch. 1, pp. 4–6). | HRP full-text audit of decision-critical primary studies. | Workflow-depth tension. | Use the review as initial evidence map, but audit pivotal, newer, contradictory or decision-changing primary sources in deep/controversial reviews. |
| UG-03 | Start at the top of the evidence pyramid and move down when needed (Ch. 4, pp. 56–75). | HRP evidence layers are not a fixed discovery order; early bounded sampling across relevant layers. | Workflow difference due different purpose. | Start with current syntheses for efficiency but do not let the pyramid suppress early exploration of relevant lower-level signals or other evidence layers. |
| UG-04 | Preappraisal increases likelihood of good evidence but is not a guarantee; summaries may be stale or incomplete (Ch. 4, pp. 57–67). | HRP requires source/citation verification and full-text boundaries. | Agreement. | Retain both. |
| UG-05 | Assume a roughly constant relative risk reduction across risk groups unless evidence suggests otherwise (Ch. 8, pp. 155–156). | HRP emphasizes conditional risk, estimand-specific population and transportability; no blanket constant-RRR assumption. | Potential overgeneralization in book. | Do not encode as a default. Explicitly test effect modification and show assumptions when transporting effects. |
| UG-06 | RCTs generally less biased for harms when feasible, but often infeasible for rare/delayed/unethical exposures (Ch. 10, pp. 184–186). | HRP NoSingleLayerDominates; observational/case/surveillance layers matter for rare harms. | Agreement with qualifications. | Retain design-specific reasoning; do not elevate RCTs for harms when they cannot detect the harm of interest. |
| UG-07 | Noninferiority requires justified margin, preserved active-control effect, and careful ITT/PP interpretation (Ch. 7). | HRP identifies noninferiority only within prespecified margin, but no visible dedicated margin appraisal in design matrix. | Potential HRP gap. | Search all modules before proposing addition; define estimand and test margin, assay sensitivity, comparator constancy and ITT/PP. |
| UG-08 | Older GRADE certainty categories and risk-of-bias framing (Ch. 15). | HRP says GRADE or transparent modified GRADE. | Update needed, not contradiction. | Use current GRADE Book where applicable; record exact GRADE version and threshold choices. |
| UG-09 | Book uses QUADAS-style diagnostic appraisal (2015). | HRP currently names QUADAS-2. | Both stale relative to QUADAS-3 (2026). | Plan a dual-version/legacy transition; do not erase old QUADAS-2 appraisals. |
| UG-10 | Book's search databases, filters, federated resources and summary products are dated (Ch. 4). | HRP requires current searches and citation tracing. | Currency issue. | Keep principles, revalidate current tools/filters; never reuse 2013 search performance claims as current. |
| UG-11 | Book's diagnosis/prognosis appraisal is primarily clinical and pre-AI. | HRP has model calibration rule; modern PROBAST+AI/QUADAS-3 exist. | Incomplete coverage in book, not direct contradiction. | Add modern tools to future gap review. |
| UG-12 | Book's individual-patient application and shared decision framework. | AskRigor separates evidence from values and has no clinician-patient relationship. | Scope mismatch. | Communicate trade-offs; do not make personal clinical decisions or invent values. |

## 4. Book-specific caveats and limitations

1. The Essentials volume omits the Manual's “Evidence-Based Medicine and the Theory of Knowledge” chapter. It cannot alone supply the requested epistemological depth.
2. It is a 2015 book; many named search tools, databases, guideline portals, filters and example performance values are historical.
3. It is strongly oriented to clinical decisions and individual patient care. AskRigor addresses non-clinical, public-policy, mechanistic, historical, environmental, social and product questions as well.
4. Its evidence hierarchy is a teaching device, not a universal epistemic ranking.
5. Its constant-relative-risk heuristic should not be universalized.
6. The noninferiority chapter's practical treatment of ITT/PP requires modern estimand-specific interpretation.
7. Its bias taxonomy is useful but less complete than modern causal inference and current risk-of-bias frameworks.
8. Its GRADE section predates current threshold-centered GRADE Book chapters and current ROBINS-I V2 draft.
9. It does not cover AI search, extraction, appraisal or validation.
10. Authors and chapter contributors should be audited for conflicts where a specific method, tool or commercial resource is recommended. The book's references and institutional context are not a substitute for source-level conflict assessment.

## 5. Current HRP coverage verified

HRP version 20.6.54 (revision 2026-12-03; SHA-256 68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad) includes:
- EvidenceLayers / NoSingleLayerDominates / EvidenceLayerMisuseControl / EvidenceLayersAreNotAFixedDiscoveryOrder / ClaimSpecificEvidenceUtility.
- ResearchQuestionAndEstimandGate with explicit population, exposure, comparator, comparator class/composition, inferential contrast, intervention scope, endpoint and time horizon.
- StudyDesignCapabilityMatrix for RCT, active comparator/noninferiority, external/historical control, self-controlled, prospective/retrospective cohort, case-control, case-only, case series, ecological, passive/active surveillance, diagnostic accuracy, cross-sectional, animal/in-vitro.
- StudyMethodReliabilityGate and DecisionImportantStudyAudit.
- UniversalFullTextAcquisitionProtocol with source triage, access status, lawful escalation, extraction ledger and claim-local uncertainty.
- StatisticalAndClinicalInterpretation with absolute effects, NNT/NNH, multiplicity, heterogeneity, prediction intervals, surrogate/hard outcomes, model calibration and causal inference discipline.
- SourceVerificationAndCitationAudit with source hierarchy, citation entailment, backchaining, primary source checks and full-text escalation.

### Confirmed under-specification/stale references in HRP

The exact tool list in EvidenceQualityBiasAndCOI currently reads:
- RCT: Cochrane RoB 2
- Observational: ROBINS-I or Newcastle-Ottawa Scale
- Systematic review: AMSTAR 2
- Diagnostic test: QUADAS-2
- Guideline: AGREE II
- Animal study: SYRCLE
- Certainty: GRADE or transparent modified GRADE

This list is under-specified:
- “Observational” is too broad. ROBINS-I is an intervention-effect tool, not a universal tool for all observational exposure questions or every design.
- It does not specify ROBINS-I version; the live ROBINS-I V2 is a November 2025 draft for follow-up/cohort studies, while the Cochrane Handbook Chapter 25 remains a 2019 chapter.
- It does not mention ROBINS-E for nonrandomized exposure studies.
- It does not specify when Newcastle-Ottawa is an acceptable fallback or its limitations.
- QUADAS-2 is stale for new diagnostic accuracy reviews because QUADAS-3 was published in 2026.
- The “GRADE or transparent modified GRADE” wording does not identify version, starting approach for NRSI, decision thresholds, or safeguards against double-counting.

These are confirmed observations about the tool list, but not yet proof that every related protocol section lacks the relevant safeguards. The HRP's other rules often constrain the listed tools. Full cross-module search and tests are required before proposing exact edits.

## 6. Important HRP rules that already go beyond the book

- StudyMethodReliabilityGate explicitly prevents a randomized, blinded, peer-reviewed or prestigious publication label from acting as a reliability shortcut.
- UniversalFullTextAcquisitionProtocol distinguishes full text inspected, extraction inspected, partial text, abstract only, snippet, inaccessible, route failure and identity unresolved. It requires claim-local uncertainty, not whole-answer paralysis.
- StudyReadDepthDisclosure requires reading depth, funding, author employment and study-specific methodological findings to be reported.
- EvidenceQualityBiasAndCOI includes a nuanced intent-attribution firewall: design limitation, directional bias, conflict, negligence, misconduct and confirmed fraud are separate.
- SourceVerificationAndCitationAudit treats books as citation maps, not automatic authorities, and requires primary-source traceability.
- HRP's no-single-layer rule explicitly says relevance controls inclusion and evidence quality controls conclusion weight. This is more precise than a simple hierarchy.

These are substantive strengths and should not be duplicated by importing the Users' Guides checklists.

## 7. Potential HRP improvement decisions (not yet approved)

1. Replace the generic observational tool line with a design- and estimand-specific decision map; include ROBINS-I V1/V2 draft scope and ROBINS-E scope, and make NOS a disclosed lower-resolution option rather than an equivalent substitute.
2. Add QUADAS-3 as current diagnostic accuracy appraisal while preserving QUADAS-2 for legacy appraisals.
3. Specify the two current GRADE NRSI pathways (start-low vs advanced ROBINS-I/high-start) and require explicit choice/rationale/version; do not falsely portray Guyatt as categorically anti-ROBINS-I.
4. Add a dedicated noninferiority checklist if no existing module covers margin justification, assay sensitivity, preservation of active control, ITT/per-protocol estimands and comparator quality.
5. Clarify that absolute effect calculations across populations require a defensible baseline risk and explicit effect-transport assumptions; do not assume constant relative effects.
6. Ensure the current Cochrane Handbook chapter update dates are tracked, especially where Chapter 25 remains stale relative to ROBINS-I V2.
7. Add modern diagnosis/prognosis/AI prediction standards where relevant, not as universal mandatory checks.

No canonical HRP or Universal file has been edited. These are proposals awaiting full gap verification, owner review and regression tests.
