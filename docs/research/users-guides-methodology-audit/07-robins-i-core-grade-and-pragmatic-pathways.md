# Evidence memo 07 — ROBINS-I, Core GRADE, pragmatic adaptations, and developer response status

Date: 2026-12-05
Status: active source comparison
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The historical W22 note-versus-block distinction has been superseded at #841: `StudyReadDepthDisclosure`, `WhoHasAStake` and funding rules and the seventh final-check block require a declaration for key studies; same-field lesser ties are not independence, and unknown funding is not affirmative reassurance. #829 comes from a different base and retains method/COI appraisal; do not claim that it incorporates #841's funding gate. See [study funding disclosure](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#study-funding-disclosure), [funding decisions](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#lesser-ties-separate-studies). Both snapshots keep broad ROBINS-I/NOS, QUADAS-2 and GRADE tool entries without the suggested version-specific pathways. #829's `AdjustmentForMediatorsAndCommonEffects`, `UnmeasuredCauseStrength`, confounding reason/timing and `MissingOutcomeHandling` sharpen the reasons the CEP confounding and selection shortcut is unsafe; they do not designate a new ROBINS-I/GRADE route. [Ten methods decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/d0ce608d836/docs/design-decisions/research.md#ten-research-methods).

**Original audit record follows (historical).**

## 1. The issue is not a simple Guyatt-versus-ROBINS-I split

The sources show several distinct positions:
- GRADE Guideline 18 (2019), co-authored by Guyatt, explains how ROBINS-I can be used to assess risk of bias in NRSI and how that study-level assessment can inform certainty in a body of evidence.
- Core GRADE 4 (2025), led by Guyatt, proposes a simpler core approach and explicitly documents ROBINS-I V1's practical problems: frequent incorrect use, time burden, poor usability, misunderstood questions, unclear instructions and demanding application. It says the tool may still appeal to GRADE users who want to go beyond Core GRADE.
- The current GRADE Book (October 2026) preserves both the simple start-low pathway and an advanced pathway that uses a structured tool such as ROBINS-I, starts NRSI at high certainty, then assesses and downgrades for confounding/selection bias. It says the two pathways usually reach similar final certainty, while the advanced route gives more flexibility.
- ROBINS-I developers have produced V2, which changes the signalling questions, adds algorithms and triage, and addresses immortal-time bias. The current November 2025 document remains a draft.
- Penn Medicine's Center for Evidence-based Practice published a pragmatic adaptation of ROBINS-I V2 in September 2025, explicitly to reduce the time required for full appraisal while preserving the domain structure and GRADE-compatible graded responses.

It is therefore inaccurate to say that Guyatt categorically rejects ROBINS-I. It is accurate to say that the Core GRADE approach criticizes V1's usability and does not require it; the current GRADE Book retains it as an advanced option.

## 2. Core GRADE 4: exact scope of the criticism

Guyatt et al. “Core GRADE 4: rating certainty of evidence—risk of bias, publication bias, and reasons for rating up certainty.” BMJ 2025;389:e083864. DOI: 10.1136/bmj-2024-083864; PMID 40360206.

The article says ROBINS-I V1 has been frequently misused, is time-consuming, has poor usability, its questions are misunderstood, instructions are unclear and its application is demanding. The authors say these experiences suggest ROBINS-I may not be particularly well aligned with Core GRADE principles, while acknowledging it may appeal to GRADE users willing to go beyond Core GRADE.

The article does not declare ROBINS-I invalid or prohibit its use. It explicitly recognizes ROBINS-I and V2 as options for NRSI risk-of-bias assessment. It distinguishes Core GRADE's low-start approach from ROBINS-I's more elaborate incorporation of residual confounding into study-level appraisal.

The article's Figure 2 was corrected on 29 July 2025. The corrected box says “Appreciable” evidence exists from low-risk-of-bias studies, not “No appreciable.” Any reproduction or use of the algorithm must use the corrected figure.

## 3. Current GRADE Book (October 2026): dual approach

The current GRADE Book pages “Principles for assessing the certainty of interventions” (last modified 19 October 2026) and “Overview of the GRADE approach” (last modified 22 October 2026) explicitly present two NRSI routes:

A. Core/simple route:
- Start NRSI at low certainty.
- Assess study risk of bias and the body of evidence.
- Consider rating up only under specified conditions.
- This route recognizes the inherent risk of confounding and selection bias from the outset.

B. Advanced ROBINS-I route:
- If a structured tool such as ROBINS-I is applied, start NRSI at high certainty.
- Assess confounding and selection against a target trial.
- Downgrade according to the structured risk-of-bias judgment, potentially by two levels or less.
- The GRADE Book says both approaches usually lead to the same final certainty rating, while the advanced route provides greater flexibility and is intended for advanced users.

This matters because it shows the 2025 Core GRADE critique is not the whole current GRADE position. It is a simpler core pathway within a broader GRADE ecosystem that retains the structured ROBINS-I route.

The two routes should not be silently combined. A review must say which approach it uses and why. Starting low and then also applying the full two-level ROBINS-I downgrade can double-count the same confounding/selection concern unless a specific rule justifies it.

## 4. ROBINS-I developers' response/status

The official ROBINS-I V2 page (https://www.riskofbias.info/welcome/robins-i-v2) states that the revised V2 document posted 20 November 2025 is still a draft subject to change. The developers are Jonathan Sterne and Julian Higgins. The V2 changes include:
- algorithms mapping signalling responses to proposed domain judgments;
- strong/weak yes/no response levels;
- triage for studies at critical risk;
- refined effect-of-interest specification;
- dropping pre-specification of important co-interventions;
- dropping the deviations-from-intended-intervention domain;
- separate confounding variants for intention-to-treat and per-protocol effects, with baseline and time-varying confounding addressed for the per-protocol route;
- new immortal-time-bias questions in intervention classification and participant selection;
- expanded missing-data questions;
- a prespecified analysis-plan question.

A GIN 2026 conference abstract by Julian Higgins and Jonathan Sterne, on behalf of the ROBINS-I Development Group, describes V2 as intended to strengthen evaluations of NRSI and notes that methods for causal effects and risk-of-bias appraisal have developed considerably since V1. It is a conference abstract, not a full peer-reviewed response to Core GRADE 4.

No direct, formal developer response to Guyatt's Core GRADE 4 critique was located in the public sources checked. The development of V2 is relevant as a response to broader usability and methodological concerns, but it should not be described as a point-by-point rebuttal unless such a source is found.

## 5. Pragmatic ROBINS-I adaptation — Penn Medicine CEP (September 2025)

The University of Pennsylvania Center for Evidence-based Practice published a “Pragmatic ROBINS-I tool for appraising risk of bias in non-randomized studies” in September 2025:
https://www.med.upenn.edu/CEP/assets/user-content/documents/pragmatic-robins-i-for-appraising-risk-of-bias-in-non-randomized-studies-of-interventions-09-2025.pdf

The document explicitly says the full ROBINS-I 2 rubric is time-consuming, so CEP created a streamlined version to allow faster evaluation and presentation consistent with its other quality-appraisal tools.

Useful points:
- It retains the structured risk-of-bias domains and distinguishes risk of bias from mere reporting defects.
- It uses “yes,” “probably yes,” “weak no,” “strong no,” “insufficient reporting,” and “critical risk” categories.
- It states that ROBINS-I V2's graded answers align with GRADE and that a “strong no” may justify downgrading, while a single “weak no” usually does not; multiple weak concerns may collectively warrant downgrade.
- It warns that risk-of-bias judgments are subjective and there is no gold standard.
- It says users should not add up quality points or rank studies by a total score. They should describe stronger/weaker individual studies and risks affecting the evidence base.
- It notes that GRADE's simple NRSI starting-low approach already accounts for the general weakness of nonrandomized studies.

This adaptation demonstrates a practical middle ground: retain structured domains and graded judgments while reducing the workload. However, it is a local adaptation, not the official ROBINS-I V2 tool. Its questions and thresholds should not be presented as the canonical instrument without saying it is the CEP version.

### Version caveat: the current GRADE Book does not explicitly endorse ROBINS-I V2

The October 2026 GRADE Book describes an advanced high-start pathway using a structured tool such as ROBINS-I, but the page does not clearly identify V1 or the November 2025 V2 draft. Because the official V2 page still labels the current V2 as a draft and restricts it to follow-up cohort intervention studies, do not describe the GRADE Book as endorsing ROBINS-I V2 specifically. For each use, record:
- the exact ROBINS-I version/date;
- the study design and effect of interest;
- whether the tool is final or draft;
- whether the chosen version is within scope;
- which GRADE starting pathway is being applied.

The 2019 GRADE Guideline 18 and the current GRADE Book support the advanced high-start/structured-appraisal approach in principle, but that is not blanket validation of every version or local adaptation. The 2025 Core GRADE low-start pathway remains a valid alternative.

### Critical reading of the Penn CEP adaptation (primary PDF, pp. 1–5)

The actual five-page PDF has now been read, not just its abstract or description.

Version relationship:
- The Penn document is dated September 2025.
- The official ROBINS-I site says the current revised V2 draft was posted 20 November 2025.
- Therefore the Penn adaptation predates the current November 2025 draft and cannot be assumed to map to that exact version. It appears to use the earlier 2024 V2 framework; verify its mapping before adoption.
- It retains a “post-intervention confounding” section that asks whether care/interventions were delivered consistently, and it refers to ROBINS-I V2 domain numbering. The November 2025 official draft says it dropped the deviations-from-intended-intervention domain. These are version-sensitive differences.

Useful features:
- It distinguishes risk of bias from mere reporting completeness and rejects additive quality scores.
- It preserves structured domains and graded responses; it adds a triage/exclusion category for critical risk.
- It adds a conflict-of-interest domain explicitly as a CEP addition, not an official ROBINS-I domain.
- It recognizes that judgments are subjective and no gold standard exists.
- It allows a local appraisal to note additional risks not represented by the rubric.

Concerns / conflicts with current AskRigor:
1. **W22 funding disclosure conflict.** The CEP tool says that if authors report no conflicts but do not disclose the funding source, the reviewer can mark “Probably yes” to being free of conflict. On main, HRP's `StudyReadDepthDisclosure` asks who paid for each key study, and the final check repeats the request as a note. At the time of this audit, W22 (owner answer 467b, [draft PR #631](https://github.com/u-dont-existDOTcom/AskRigor/pull/631), unmerged) would make a who-paid declaration for each key source a blocking check (now present in #841, not #829; see update). Keep the funding disclosure requirement when using this appraisal. A missing funding disclosure does not establish independence.
2. **Confounding simplification.** The CEP tool suggests that significant baseline differences can be upgraded to “Probably yes” if investigators use regression or ANOVA to control confounding. Adjustment alone does not establish adequate control. AskRigor must inspect whether the right confounders were measured, whether the adjustment set is causally appropriate, whether measurement and model specification are adequate, whether time-varying confounding/positivity are addressed, and whether residual confounding remains. A non-significant baseline test is not evidence of balance.
3. **External validity mixed into selection-bias domain.** The document itself acknowledges that selective enrollment may affect external validity rather than internal validity and says reviewers may report it outside risk-of-bias assessment. AskRigor should keep applicability/transportability separate from internal risk of bias.
4. **Local COI domain is not official ROBINS-I.** It may be useful, but must be labeled as a CEP extension. HRP's payer-declaration and maker/independent/mixed classification is more granular.
5. **GRADE pathway is incomplete by 2026 standards.** The CEP tool says NRSI start low, which is a valid Core GRADE pathway, but the current GRADE Book also recognizes the advanced ROBINS-I/high-start pathway. The CEP document should not be presented as the only GRADE-compatible method.
6. **Efficiency versus fidelity.** A pragmatic checklist can reduce burden, but it cannot be represented as equivalent to the full tool unless its lost detail and validation status are disclosed.

Disposition: treat the Penn document as an example of a local, time-saving adaptation, not a canonical replacement. Its useful design principles are structured domains, explicit judgments and no point totals. Its funding shortcut and confounding upgrade rule should not be imported into HRP.



### Critical appraisal of the Penn CEP pragmatic adaptation

The PDF was opened and read in full (5 pages). It is useful as an example of reducing reviewer workload, but it should not be adopted as a drop-in equivalent to ROBINS-I V2.

Three specific concerns:

1. **Confounding adjustment shortcut (PDF p. 2, lines 64–77):** the tool says that where significant patient-group differences exist, efforts to control confounding “such as regression analysis or ANOVA” can upgrade a strong/weak No to Probably Yes. This is under-specified and risks over-crediting adjustment. A regression or ANOVA label does not establish that the right confounders were measured, modeled correctly, had adequate overlap, were not measured with serious error, and that residual/unmeasured confounding is sufficiently controlled. HRP's CausalInferenceDiscipline explicitly says multivariable adjustment alone does not imply causality. A more defensible appraisal would require the causal rationale, covariate timing, measurement, model specification, overlap/positivity, sensitivity to unmeasured confounding and the estimand.

2. **Selection/applicability conflation (PDF p. 3, lines 92–105):** the pre-intervention selection section mixes selective enrollment/assignment (which may threaten internal validity) with representativeness/generalizability (external validity). It suggests that if such biases are expected to underestimate effect, an upgrade in GRADE may be justified. This requires careful separation: selection into the study may create internal selection bias, while a different target population is usually an indirectness/applicability question. A presumed direction of bias is not enough by itself to upgrade certainty; the mechanism and magnitude must be justified.

3. **Funding disclosure response (PDF p. 4, lines 136–144):** the adaptation asks whether investigators are free from conflicts and funding is reported, then says that if authors report no conflicts but do not disclose funding, the response should be “Probably yes.” This is not sufficiently conservative. Missing funding-source disclosure is uncertainty, not affirmative evidence that the study is independent or probably free of a material conflict. HRP's StudyReadDepthDisclosure and SymmetricCOI require stating who paid or that the paper does not say; they do not convert missing information into reassurance. A safer response is “insufficient reporting/unknown” or a separately documented concern, depending on the form's response options.

Additional limitations:
- The added COI question is a local CEP domain, not part of ROBINS-I V2. COI is relevant to credibility but should not be mechanically treated as a risk-of-bias domain or automatic disqualification.
- The adaptation states that two Strong No answers do not automatically imply a two-level downgrade; this is sensible as a warning against arithmetic scoring, but the actual certainty decision must remain outcome- and evidence-base-specific.
- The adaptation is based on the ROBINS-I V2 draft and its own simplified rubric. It is not the canonical tool and does not document a validation study showing equivalent inter-rater reliability or decision accuracy.

Therefore memo 07's recommendation remains: do not treat the Penn CEP adaptation as canonical or automatically superior. It may be a useful local workflow template, but its shortcuts require correction or explicit safeguards before AskRigor could adopt it.
## 6. Why this matters for AskRigor

The current HRP list says “ROBINS-I or Newcastle-Ottawa Scale” for observational studies and “GRADE or a transparent modified GRADE” for certainty. That is too broad without a design-specific decision map.

Potentially better approach:
1. Define the question and estimand before choosing a tool.
2. Distinguish intervention effects from exposure associations. ROBINS-I is for nonrandomized intervention studies; ROBINS-E is a separate tool for nonrandomized exposure studies.
3. Distinguish study-level risk of bias from body-level certainty.
4. Choose a version and record it: ROBINS-I V1, ROBINS-I V2 November 2025 draft, or a clearly labeled local adaptation.
5. If using Core GRADE, start NRSI at low certainty and do not automatically add the advanced ROBINS-I high-start pathway.
6. If using the advanced ROBINS-I/GRADE pathway, specify the target trial, confounding and selection domains, exact result/estimand and reasons for downgrading.
7. Do not use Newcastle-Ottawa as an equivalent substitute for ROBINS-I; explain its lower-resolution structure and what it does not assess.
8. State reviewer expertise and whether independent duplicate assessment was performed.
9. Keep unresolved risk-of-bias judgments explicit rather than forcing a numerical quality score.

## 7. Contradiction register update

| ID | Source pair | Classification | Current interpretation |
|---|---|---|---|
| ROBINS-01 | GRADE Guideline 18 (2019) vs Core GRADE 4 (2025) | Evolution / different pathways | 2019 details a ROBINS-I integration route; 2025 Core GRADE prioritizes a simpler start-low route and criticizes V1 usability. |
| ROBINS-02 | Core GRADE 4 (2025) vs current GRADE Book (Oct 2026) | Apparent tension, resolved by scope | Core GRADE is the simplified core approach; the current book retains a high-start ROBINS-I pathway for advanced users. |
| ROBINS-03 | ROBINS-I V1 vs ROBINS-I V2 | Version change | V2 has material structural changes and remains a draft as of 20 Nov 2025. V1 and V2 assessments are not interchangeable. |
| ROBINS-04 | Full ROBINS-I V2 vs Penn CEP pragmatic adaptation | Tool adaptation | The CEP version streamlines the full tool; it is not the official instrument. |
| ROBINS-05 | ROBINS-I vs ROBINS-E | Scope difference | Intervention effects versus exposure associations. Do not apply ROBINS-I generically to all observational evidence. |
| ASK-ROBINS-01 | HRP tool list vs current framework scope | Under-specification | “Observational” is too broad; tool version, design, question type and GRADE pathway are not stated in the list. |

## 8. Decision status

- Confirmed: Guyatt's Core GRADE 4 criticizes ROBINS-I V1's usability and application burden, but does not categorically reject ROBINS-I.
- Confirmed: current GRADE Book explicitly preserves an advanced ROBINS-I/high-start route alongside Core GRADE's start-low route.
- Confirmed: ROBINS-I V2 remains a draft, currently scoped to follow-up cohort studies of interventions.
- Confirmed: Penn CEP created a pragmatic adaptation because the full instrument is time-consuming.
- Not found: a formal point-by-point ROBINS-I developer response to Core GRADE 4.
- Recommended: AskRigor should name the exact appraisal pathway and tool version rather than list ROBINS-I/NOS and GRADE as generic interchangeable labels.

## 9. Sources

- Core GRADE 4: https://www.bmj.com/content/389/bmj-2024-083864
- Core GRADE 4 correction: https://www.bmj.com/content/390/bmj.r1468
- Current GRADE Book overview: https://book.gradepro.org/guideline/overview-of-the-grade-approach
- Current GRADE Book principles: https://book.gradepro.org/guideline/principles-for-assessing-the-certainty-of-interventions
- Official ROBINS-I V2 page: https://www.riskofbias.info/welcome/robins-i-v2
- GIN 2026 conference abstract: https://g-i-n.net/wp-content/uploads/2026/09/GIN2026-Abstract-Book.pdf
- Penn CEP pragmatic adaptation: https://www.med.upenn.edu/CEP/assets/user-content/documents/pragmatic-robins-i-for-appraising-risk-of-bias-in-non-randomized-studies-of-interventions-09-2025.pdf


## 10. Full-text recheck of the ROBINS-E primary paper

The full text of Higgins et al. 2024 was acquired and read to exhaustion through Europe PMC (PMCID PMC11098530; DOI 10.1016/j.envint.2024.108602). This confirms and sharpens the tool-scope map:

- ROBINS-E's first version is specifically for cohort/follow-up studies of causal exposure effects, not intervention effects and not all observational designs.
- It assesses a specific result and its target causal contrast, using seven domains and signalling questions.
- Its confounding domain includes two variants: baseline confounding, and baseline plus time-varying confounding when exposure varies over follow-up and time-varying prognostic factors affect subsequent exposure.
- It explicitly separates risk of bias from broader study sensitivity (for example whether exposure range and follow-up are adequate).
- It does not directly assess financial conflicts of interest. The authors say COI should still be routinely assessed and displayed separately because incentives can affect the question studied or credibility, not only internal validity.
- The authors say variants for case-control and other epidemiologic designs were future work. The current official page still labels the released tool “Version 24 March 2024.”

Important version nuance: PubMed's metadata record was revised in November 2026, but the official ROBINS-E tool page continues to label the released tool “Version 24 March 2024.” A metadata update date must not be mistaken for a new tool version.

This source directly supports the recommendation to separate intervention-effect appraisal (ROBINS-I) from exposure-effect appraisal (ROBINS-E), and to keep COI and study sensitivity visible outside the core risk-of-bias judgment.


## 11. Exact HRP 20.6.54 routing versus current tool scope

The canonical `EvidenceQualityBiasAndCOI` tool list currently states:
- RCT → Cochrane RoB 2
- Observational → ROBINS-I or Newcastle-Ottawa Scale
- Systematic review → AMSTAR 2
- Diagnostic test → QUADAS-2
- Guideline → AGREE II
- Animal study → SYRCLE risk of bias
- Intervention reporting → TIDieR and CONSORT-Herbal when applicable
- Certainty → GRADE or a transparent modified GRADE

The list does not distinguish nonrandomized intervention effects from nonrandomized exposure effects, does not specify the cohort-only scope of ROBINS-I V2 or ROBINS-E, and still names QUADAS-2 without noting QUADAS-3 for new diagnostic-accuracy reviews. The separate design matrix does distinguish diagnostic accuracy as a design, but it does not supply the updated appraisal-tool route.

The same HRP tool list says only “GRADE or a transparent modified GRADE” for certainty. It does not specify which of the two current GRADE Book pathways to use for NRSI, nor warn against combining the start-low route with the advanced ROBINS-I/high-start route in a way that double-counts confounding/selection.

This makes the protocol gap concrete: the current routing language is generic, not simply missing a name. A future change should route by causal question and design, record exact tool/version, and explicitly state the chosen GRADE pathway. ROBINS-I V2 should be labeled as a draft (official page says the 20 November 2025 version remains subject to change), not presented as a stable finalized tool.
