# Evidence memo 01 — source inventory, book structure, and ROBINS-I/GRADE disagreement

Date: 2026-12-05
Status: interim; not a final adjudication
Historical parent plan: retained in draft #640, not transferred with these evidence memos.
Branch: research/users-guides-methodology-audit-20261205

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The tool-list concerns ASK-ROBINS-01 and ASK-QUADAS-01 still describe both rule snapshots: `EvidenceQualityBiasAndCOI` lists ROBINS-I/NOS under observational studies and QUADAS-2 for diagnostic tests, without the proposed version/design map. Neither explicitly sets the GRADE NRSI starting pathway. The proposal to distinguish mean-effect intervals from prediction intervals is partly implemented in `MissingStudiesAndPredictionIntervals` (HRP 20.6.56, both snapshots); it requires the latter alongside random-effects pooling or an explanation when too few studies support it. It is not a full model-selection or prediction-interval methodology. See the six-method decision in [#841](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules).

**Original audit record follows (historical).**

## 1. Resource 4 located and identified

The attachment is *Introduction to Meta-Analysis*, second edition (2021), by Michael Borenstein, Larry V. Hedges, Julian P.T. Higgins and Hannah R. Rothstein (Wiley; ISBN 9781119558354). The PDF has 537 pages including front matter and references. The printed table of contents (PDF pages 4–12) lists 49 main chapters; the supplied PDF also contains unlisted supplemental chapters 50–52 after Chapter 49. See evidence memo 05. This corrects the earlier resource list: the attached book is the second edition, not the first edition.

### Chapter map and first-pass priorities

- Chapters 1–2: how meta-analysis works; why it is done; clinical importance and consistency.
- Chapters 3–9: effect-size metrics for means, binary data and correlations; conversions; precision.
- Chapters 10–14: fixed-effect and random-effects models; model meaning; worked examples.
- Chapters 15–20: heterogeneity, prediction intervals, interpretation and classification.
- Chapters 21–23: subgroup analyses and meta-regression, including multiplicity and the fact that these are observational comparisons across studies.
- Chapters 24–26: whole-picture interpretation, random-effects limitations, Knapp–Hartung.
- Chapters 27–31: dependent/complex data structures, multiple outcomes, time points and comparisons.
- Chapters 32–35: vote counting, power, publication bias.
- Chapters 36–39: effect sizes versus p-values, Simpson's paradox, generality of inverse-variance methods and Bayesian approaches.
- Chapters 40–43: further methods, p-value combination, dichotomous data, psychometric meta-analysis.
- Chapters 44–49: context, when synthesis is appropriate, reporting, cumulative meta-analysis, criticisms of meta-analysis and software.

### Specific points already verified from the book

1. Chapter 13 says the model should not be chosen based on the heterogeneity test. The fixed-effect and random-effects models estimate different quantities; choosing a model based on a preliminary significance test is not a sound substitute for deciding the estimand and assumptions.
2. Chapter 17 distinguishes a prediction interval for the distribution of true effects in new settings from a confidence interval around the mean effect. AskRigor should not present the latter as showing how much effects vary across settings.
3. Chapter 20 explicitly warns that labels such as low/moderate/high heterogeneity can misdirect attention. Absolute measures and the substantive range of effects are more informative than labels alone.
4. Chapter 23 warns that subgroup analyses and meta-regression are observational at the study level; multiplicity and low power matter. Ecological associations between study characteristics and effect sizes do not establish individual-level effect modification or causal moderators.
5. Chapter 33 rejects vote counting based on the number of statistically significant versus nonsignificant studies. This is not the same as a sign test or a properly specified combination of p-values.
6. Chapter 34 distinguishes planning for precision from planning for power; precision is often the more useful target for a synthesis.
7. Chapter 35 separates publication bias from small-study effects, warns that statistical procedures do not reveal the "correct" effect size, and discusses the limitations of models used to assess missing studies.
8. Chapter 37 argues for interpreting effect sizes rather than p-values alone.
9. Chapter 38 covers Simpson's paradox, relevant to aggregation and stratification.
10. Chapter 45 says there is no universal rule that studies must be identical to synthesize; whether combining is meaningful depends on the purpose, study similarity, design and interpretation. The authors use the fruit-salad analogy but do not imply arbitrary pooling is safe.
11. Chapter 48 addresses common criticisms: one number cannot summarize a field; file-drawer problem; mixing apples and oranges; garbage in/garbage out; ignored studies; disagreements with RCTs; and poor meta-analysis conduct.
12. Chapter 49 discloses that the authors developed Comprehensive Meta-Analysis software and that some have a financial interest in it. This is a material conflict to disclose when assessing software recommendations, but is not by itself evidence that the statistical methods are invalid.

These are initial findings from contents and targeted extracted passages; a complete chapter-by-chapter critical reading remains in progress. Page numbers in the contents refer to printed pages, not PDF page indexes.

## 2. ROBINS-I: primary-source chronology and disagreement

### 2016 — original ROBINS-I

Sterne et al., “ROBINS-I: a tool for assessing risk of bias in non-randomised studies of interventions,” BMJ 2016;355:i4919. DOI: https://doi.org/10.1136/bmj.i4919

The tool compares a nonrandomized study's result with a hypothetical target randomized trial that would answer the same question. Its original seven domains include confounding, participant selection, intervention classification, deviations from intended interventions, missing data, outcome measurement, and selective reporting. The tool was designed for nonrandomized studies of interventions (NRSI), not every observational exposure question.

### 2018 online / 2019 print — GRADE Guideline 18 (co-authored by Guyatt)

Schünemann et al., “GRADE guidelines: 18. How ROBINS-I and other tools to assess risk of bias in nonrandomized studies should be used to rate the certainty of a body of evidence,” J Clin Epidemiol. 2019;111:105–114. DOI: https://doi.org/10.1016/j.jclinepi.2018.01.012; PMID 29432858; PMCID PMC6692166.

This paper is co-authored by Gordon Guyatt and officially endorsed by the GRADE Working Group. It is not anti-ROBINS-I. It describes opportunities and challenges and argues that ROBINS-I can place randomized and nonrandomized evidence on a common, absolute risk-of-bias scale. When using ROBINS-I within GRADE, it proposes beginning the NRS body at high certainty and downgrading for risk of bias, generally by at least two levels to low or very low. Large effects, dose-response, or plausible biases that would strengthen rather than undermine the inference may mitigate downgrading. It also explicitly warns of misuse and says the approach requires further detailed guidance and examples.

This is an important historical position and must not be erased by later guidance.

### 2021 — empirical review of real-world ROBINS-I use

Igelström et al., “Cochrane's risk of bias tool for non-randomized studies (ROBINS-I) is frequently misapplied: A methodological systematic review,” J Clin Epidemiol. 2021;140:22–32. DOI: https://doi.org/10.1016/j.jclinepi.2021.08.022; PMID 34437948; PMCID PMC8809341.

In 124 systematic reviews, the authors found:
- serious/critical risk of bias in 54% of assessments on average, most commonly confounding;
- 20% of reviews modified the rating scale;
- 20% understated overall risk of bias;
- 19% included critical-risk studies in evidence synthesis;
- 94% did not describe the ROBINS-I pre-assessment stage that lists relevant confounding domains and co-interventions;
- only 5% gave explicit justifications for both overall and domain-level judgments.

The authors state Cochrane recommends ROBINS-I only for teams with extensive methodological expertise. Their conclusion is not that observational evidence should be ignored; it is that ROBINS-I is complex and frequently misapplied, and an apparently rigorous tool can create false confidence if used poorly. Easier tools such as Newcastle–Ottawa may omit important bias domains. The trade-off is rigor versus usability, not simply a contest between a "good" and "bad" tool.

### 2022 — GRADE Guidance 24 on integration of RCTs and NRSI

GRADE Guidance 24, “Optimizing the integration of randomized and non-randomized studies of interventions in evidence syntheses and health guidelines,” is available open access at https://pmc.ncbi.nlm.nih.gov/articles/PMC8982640/.

This guidance says GRADE does not require one specific risk-of-bias instrument if the chosen instrument is suitable and the assessment is transparent. It describes ROBINS-I as useful for understanding similarities between RCTs and NRSI through the target-trial framework. It also emphasizes that large, precise NRSI estimates can still mislead when biased, and that combining RCT and NRSI evidence requires care. It notes that examples of NRSI achieving comparable certainty are scarce.

### 2024 archived version / 2025 draft — ROBINS-I V2

The original ROBINS-I V1 must not be conflated with V2. The official tool page says a revised V2 draft was posted on 20 November 2025 and remains subject to change; it also provides an archived November 2024 version. Do not describe V2 as a finalized replacement. The November 2025 draft:
- reduces the domains from seven to six (removing deviations from intended interventions);
- changes the signalling-question structure and algorithms;
- introduces a triage stage for identifying studies at critical risk;
- refines effect-of-interest specification;
- adds explicit immortal-time-bias questions;
- expands missing-data questions;
- is scoped to follow-up/cohort studies of interventions.

V2 is not a generic tool for nonrandomized studies of exposures; ROBINS-E is the separate framework for exposure questions. V2 is not intended for randomized trials (RoB 2 is used there), nor automatically for case-control studies or case series. Official tool site: https://www.riskofbias.info/welcome/robins-i-v2. See evidence memo 02 for the exact draft status and changes.

### 2025 — Core GRADE 4, led by Guyatt

Guyatt et al., “Core GRADE 4: rating certainty of evidence—risk of bias, publication bias, and reasons for rating up certainty,” BMJ 2025;389:e083864. DOI: https://doi.org/10.1136/bmj-2024-083864; PMID 40360206.

This is the source most directly relevant to the user's recollection of Guyatt's criticism. It is not accurate to summarize it as a categorical rejection of ROBINS-I. It does, however, explicitly describe important problems with ROBINS-I V1:
- teams often do not use it correctly;
- time to complete it is problematic;
- usability is poor;
- questions are misunderstood;
- instructions are unclear;
- application is demanding.

The authors say these experiences suggest ROBINS-I may not be particularly well aligned with Core GRADE principles, while acknowledging it may appeal to GRADE users who want to go beyond Core GRADE. The article also discusses the revised V2 separately.

Core GRADE's own approach starts NRSI at low certainty and uses a simpler high/low individual-study risk-of-bias classification, then considers the weight of high- and low-risk studies and whether their results differ. This differs from the 2019 GRADE Guideline 18 approach that starts high when ROBINS-I is used and generally downgrades at least two levels. This is a real evolution/tension in GRADE's approach, not a contradiction that should be hidden.

Important correction: the 2025 article's figure 2 had an erratum on 29 July 2025. The corrected wording is “Appreciable” (not “No appreciable”) evidence exists from low-risk-of-bias studies. Any use of that decision pathway must use the corrected figure. Erratum: https://doi.org/10.1136/bmj.r1468; PMID 40730385; PMCID PMC12305402.

### What the "wildly unfeasible" quote does and does not establish

Searches of PubMed and web results have not yet located a primary passage in which Guyatt uses the exact phrase “wildly unfeasible.” Do not quote or attribute those exact words to him until the original source is located. The 2025 Core GRADE 4 paper is a verified primary source for his co-authored critique of feasibility/usability and alignment, but it does not establish that exact wording in the text reviewed so far.

## 3. Provisional contradiction register

| ID | Pair of positions | Classification | Current interpretation |
|---|---|---|---|
| ROBINS-01 | GRADE Guideline 18 (2019) vs Core GRADE 4 (2025) | Methodological evolution / tension | 2019 supports initial-high-plus-ROBINS-I downgrading; 2025 Core GRADE uses NRSI initial-low and simpler high/low study judgments. Preserve both and identify which GRADE version is being applied. |
| ROBINS-02 | ROBINS-I V1 complexity vs its use in routine reviews | Empirical implementation failure | The tool's conceptual sophistication does not guarantee valid application. Require expertise, transparent pre-assessment, domain-level rationales and outcome-specific judgments; otherwise do not report an authoritative ROBINS-I grade. |
| ROBINS-03 | ROBINS-I V1/V2 vs generic observational appraisal | Scope mismatch | ROBINS-I is for nonrandomized intervention studies; V2 is narrower (follow-up cohort intervention studies). Do not apply it indiscriminately to exposure studies, case-control studies or all observational evidence. |
| ROBINS-04 | ROBINS-I target-trial absolute benchmark vs GRADE's starting-low rule | Different architecture / estimand of rating | ROBINS-I rates study-level risk against an ideal target RCT; GRADE rates certainty of a body of evidence. These are related but not interchangeable judgments. |
| ASK-ROBINS-01 | HRP EvidenceQualityBiasAndCOI lists “ROBINS-I or Newcastle-Ottawa Scale” for observational studies | Potential protocol under-specification | No version, design-specific scope, expertise threshold, pre-assessment requirements or decision rule is named. This may permit a generic or misapplied tool. Needs deeper HRP-wide trace before calling it a contradiction. |
| ASK-QUADAS-01 | HRP lists QUADAS-2; current QUADAS-3 exists (2026) | Likely stale protocol reference | Verify QUADAS-3 status, intended use and transition before proposing update. |

## 4. Provisional implications for AskRigor (not protocol edits)

1. Do not automatically adopt ROBINS-I as the mandatory appraisal tool for all observational studies.
2. If the question is about a nonrandomized intervention effect, identify whether ROBINS-I V2 is within scope (follow-up cohort design). For other designs, select a fit-for-purpose framework and state its limitations.
3. If the question is about nonrandomized exposures, assess ROBINS-E rather than forcing ROBINS-I.
4. Separate study-level risk of bias from body-level certainty. Do not use a ROBINS-I rating as if it were a GRADE certainty rating.
5. If ROBINS-I is used, require target-trial specification, outcome/result-specific judgments, pre-assessment of confounders and co-interventions, domain-specific justifications, and qualified reviewers. If these cannot be done, disclose the limitation and use a more transparent structured narrative rather than inventing a score.
6. Keep Core GRADE and ROBINS-I as competing/alternative approaches where appropriate; do not merge their distinct assumptions without an explicit rationale.
7. The HRP's current “ROBINS-I or Newcastle-Ottawa” wording needs a full concept trace before editing. It may be under-specified, but other HRP rules may already limit it.
8. No protocol change is authorized in this task.

## 5. Access and execution limitations

- AskRigor manage_research_access inspection was performed; plain answer registered.
- The initial planning-tool blocker is superseded. The required planning action later succeeded through `manage_research_access(action="plan_research")`, as recorded in [memo 09](09-decision-log-and-open-questions.md#4-askrigor-protocol-execution). Finalization remains unverified.
- Atlas lexical lookup returned no matching stored finding/frontier; this does not establish absence of relevant research.
- PubMed searches returned primary records for GRADE Guideline 18 and related studies. PubMed does not index the exact phrase “wildly unfeasible.”
- The full text of GRADE Guideline 18 and Igelström et al. is openly accessible through PMC. Core GRADE 4 is available through BMJ and its PMC record, with an erratum.
- The current official ROBINS-I V2 tool page has been identified, but its full technical manual and author response/FAQ require deeper reading.
