# Decision log and open questions — evidence-methods audit

Date: 2026-12-05
Branch: research/users-guides-methodology-audit-20261205
Draft PR: https://github.com/u-dont-existDOTcom/AskRigor/pull/640
Status: ongoing research; no protocol changes approved or implemented.

This log records provisional dispositions, not owner-approved protocol changes. The detailed reasoning and sources are in the linked evidence memos.

**26 December 2026 cross-check.** This is a historical memo from draft #640 (`f493a4a250`); its dated source findings, software observations, and proposed changes describe that audit, not the present service. For the rule comparison below, #841 (`b9233fa3f`, HRP 20.6.60 / Universal 20.5.51) and #829 (`d0ce608d836`, HRP 20.6.62 / Universal 20.5.52) were inspected separately. They are draft snapshots, not assertions about what is deployed. No external source was re-read, no new research was run, and no rule is changed by this note.

The D/X dispositions are the December 5 audit, not approvals. D-20/X-18 was repaired differently from #640's suggested rule: [individual spreads](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#individual-spreads-and-one-person-trials) records the rejected 491b and accepted corrected 531a, with single-person trial guidance. D-12/X-08, D-15/X-16 and D-19/X-15 gain partial coverage under `MissingStudiesAndPredictionIntervals` and `MinimalImportantDifferenceAndCoreOutcomes`; general model choice/D-10, I²/D-11, ROB-ME and tool routing/D-04–09/X-11 remain unspecified. D-13/X-12 remains a dependence-specific gap; `Multiplicity` and unit-of-analysis/overlap checks are not covariance estimation. D-17/X-19 is partly addressed by the [figure meaning decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#findings-card-figure-meaning), not a dedicated NI path. X-20 and the causal table are partly addressed by #829's reason/timing, unmeasured causes, IV/natural assignment, care-seeking samples, recall, conditioning and missing outcome instructions, but formal longitudinal identification assumptions remain not explicit. The historical random-effects absence in §7 is now false in both drafts. The [six-method decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#six-method-rules), [ten-method decision](https://github.com/u-dont-existDOTcom/AskRigor/blob/d0ce608d836/docs/design-decisions/research.md#ten-research-methods) and [decision maps](https://github.com/u-dont-existDOTcom/AskRigor/blob/b9233fa3f/docs/design-decisions/research.md#analysis-decision-maps) are later records; neither branch is evidence of release. The execution log below is of the earlier audit only.

**Original audit record follows (historical).**

## 1. Provisional dispositions

| ID | Topic | Current disposition | Reason / condition |
|---|---|---|---|
| D-01 | Users' Guides evidence hierarchy | RETAIN with qualification | The book itself says the hierarchy is far from absolute. Preserve HRP's question-specific NoSingleLayerDominates rule; RCTs generally strongest for feasible intervention-effect estimation, not all questions. |
| D-02 | Search order | ADAPT | Use current syntheses as an efficient starting map, but preserve early bounded sampling across relevant evidence layers for deep/controversial/rare-harm questions. |
| D-03 | Primary-study full-text review | RETAIN, clarify triage | Point-of-care EBM can rely on a rigorous current review; deep research still needs full-text checks for pivotal/new/contradictory studies whose methods could change the answer. Do not require every irrelevant primary paper to be read. |
| D-04 | ROBINS-I | DO NOT make universal | It is an intervention-effect tool, not a generic observational tool. V1 is complex and frequently misapplied; V2 is a draft scoped to follow-up cohort intervention studies. Use only with design fit, exact version and expertise. |
| D-05 | ROBINS-E | ADD TO TOOL-ROUTING CONSIDERATION | The official tool is for follow-up studies of exposures; it is not a universal tool for every observational design. |
| D-06 | GRADE NRSI starting level | PRESERVE BOTH CURRENT PATHWAYS | Current GRADE Book (Oct 2026) explicitly supports start-low and advanced ROBINS-I/high-start approaches. Require an explicit selected pathway/version and prevent double-counting. |
| D-07 | Penn CEP pragmatic ROBINS-I adaptation | DO NOT treat as canonical | It is a local adaptation, predates the Nov 2025 ROBINS-I V2 draft, and includes a weak funding-disclosure shortcut and potentially over-permissive confounding adjustment rule. |
| D-08 | QUADAS-3 | UPDATE REFERENCE FOR NEW REVIEWS | QUADAS-3 is published (2026); retain QUADAS-2 as legacy rather than erase old assessments. |
| D-09 | PROBAST+AI / TRIPOD+AI | ADD TO FUTURE PREDICTION-MODEL ROUTING | The Users' Guides predates modern AI prediction models. |
| D-10 | Meta-analysis model selection | ESTIMAND-FIRST, NOT TEST-FIRST | Do not select fixed/random effects based on heterogeneity p-value. Do not impose a universal random-effects default. Explain common-effect vs mean-of-distribution vs finite-study target. |
| D-11 | I² labels | AVOID AS CONCLUSIONS | Both Borenstein and Cochrane caution against simple low/moderate/high labels; report absolute heterogeneity and clinical meaning. |
| D-12 | Prediction intervals | USE WITH CAVEATS | Valuable for distribution of true effects, but depend on assumptions and are unreliable with few studies or an undefined target universe. |
| D-13 | Meta-analysis dependence | ADD AUDIT RULE IF QUANTITATIVE SYNTHESIS IS IN SCOPE | Check multiple outcomes/timepoints, multi-arm/shared-control designs, overlapping subgroups, cluster/crossover structures and correlated estimates. HRP has multiplicity but no explicit meta-analysis dependency rule. Synthetic shared-control and repeated-measure tests show naive independence can materially understate SE. |
| D-14 | Vote counting | RETAIN PROHIBITION | Counting statistically significant versus nonsignificant studies is invalid. Formal p-value combination is a separate limited method and does not estimate effect magnitude. |
| D-15 | Publication bias / missing evidence | ADD ROB-ME AS SCOPE-LIMITED REFERENCE | Use ROB-ME for missing evidence in meta-analyses; retain protocol/registry and outcome non-reporting audits for broader research. Distinguish publication bias from small-study effects. |
| D-16 | Subgroup/meta-regression | STRENGTHEN ECOLOGICAL WARNING | Study-level meta-regression is observational even if included studies are RCTs; do not infer individual-level effect modification or causation. |
| D-17 | Noninferiority trials | ADD DEDICATED APPRAISAL PATH | The Users' Guides Ch. 7 and ICH/FDA guidance already give detailed margin, active-control-effect-preservation and ITT/PP cautions. HRP recognizes noninferiority within a prespecified margin but lacks an explicit operational checklist for these checks and modern estimand/intercurrent-event alignment. Synthetic tests confirm the numerical conclusion can flip with the margin and can pass despite absent assay sensitivity. |
| D-18 | Constant relative risk assumption | DO NOT UNIVERSALIZE | Users' Guides uses it as a heuristic; HRP should state assumptions and test transportability/effect modification. |
| D-19 | Clinical importance thresholds | USE OUTCOME-SPECIFIC, NOT COHEN CUT-OFFS | GRADE thresholds depend on outcome/context and values. Do not treat SMD 0.2/0.5/0.8 as universal MCIDs. |
| D-20 | HRP SpreadOfIndividualResults | SUPERSEDED by the 16 December decision (see update) | Keep descriptive arm-spread reporting, but qualify claims about individual causal responses. Synthetic tests show identical marginal arm distributions can coexist with SD of individual effects 0 or 2; a wider treated sample SD can occur under a constant treatment effect. Equal arm variances do not establish homogeneity; variance-difference methods are contested and assumption-dependent. |
| D-21 | Software for meta-analysis | REQUIRE METHOD/VERSION/DEFAULTS DISCLOSURE | Reproduce important results where possible; do not treat CMA screenshots or any package's defaults as neutral authority. |
| D-22 | Cumulative meta-analysis | USE AS EVIDENCE TIMELINE, NOT REPEATED INDEPENDENT TESTS | If sequential monitoring/stopping is used, account for multiplicity. |

## 2. High-priority contradictions and tensions

1. **Guyatt / ROBINS-I / GRADE:** 2019 Guideline 18 (ROBINS-I integration and high-start path), 2025 Core GRADE 4 (usability concerns and simple low-start core), and the 2026 GRADE Book (explicitly retains both low-start and advanced ROBINS-I/high-start paths). This is an evolution and two-pathway choice, not a categorical rejection.
2. **Borenstein / Cochrane on random effects:** Borenstein Chapter 25 says random effects are “almost invariably” appropriate for literature studies when generalizing to a universe; current Cochrane says there is no universal model recommendation and warns random-effects can give more weight to small biased studies. Both reject model choice by heterogeneity test.
3. **Borenstein internal tension (corrected chapter references):** Chapter 35 carefully distinguishes small-study effects from publication bias, but Chapter 49's worked CMA example says missing studies are likely due to publication bias “since this is typically the case” and then applies trim-and-fill. Chapter 35 itself warns that funnel asymmetry and trim-and-fill cannot distinguish publication bias from genuine effect differences when true effects vary. Chapter 23's warning that subgroup/meta-regression analyses are observational is not foregrounded in Chapter 49's causal-sounding prose about study-level dose and SUD moderators.
4. **AskRigor internal tension:** SpreadOfIndividualResults interprets arm variability as individual response heterogeneity, while the causal inference framework says the joint distribution of potential outcomes is unobserved. Differences can bound heterogeneity under assumptions, but do not identify individual responders; equal variances do not show homogeneity.
5. **AskRigor tool routing:** generic “ROBINS-I or Newcastle-Ottawa” and QUADAS-2 are under-specified/stale relative to ROBINS-I V2 draft, ROBINS-E and QUADAS-3. Full-text ROBINS-E confirms the 2024 tool is follow-up cohort only, has a time-varying-confounding variant, and does not replace a separate COI assessment.
6. **AskRigor meta-analysis audit:** the protocol has multiplicity and heterogeneity safeguards but no explicit dependent-effect-size/shared-control audit; published meta-analyses can therefore overcount correlated estimates if the source review is flawed.
7. **AskRigor noninferiority:** design recognition exists but the margin and assay-sensitivity appraisal path is not explicit in the relevant canonical modules.

## 3. Access inventory

- Users' Guides Essentials, 3rd ed. (2015): uploaded full PDF; chapter analysis in memo 03.
- Borenstein et al., Introduction to Meta-Analysis, 2nd ed. (2021): uploaded PDF; printed contents list 49 chapters, plus unlisted supplemental Chapters 50–52 in the supplied file; detailed review in memo 05.
- Cochrane Handbook: official site, version 6.5.1 (2026); note that Chapter 25 is still a 2019 text.
- GRADE Book: official site; updated October 2026; not all chapters complete, so use older GRADE Handbook for unrevised chapters.
- Hernán & Robins, Causal Inference: What If: free current PDF on author site (19 Aug 2026) located, but direct retrieval/ingestion failed through current tools. An older indexed version and chapter crosswalk are in memo 06. Owner upload of current PDF would enable full verification.
- Straus et al., Evidence-Based Medicine: How to Practice and Teach EBM, 5th ed.: publisher and Google Books preview located; no free complete text found. Full review is not required for current work; owner upload only if a full book-level review is desired.

## 4. AskRigor protocol execution

- Access inspection was performed in the earlier audit.
- Plain answer registered before research.
- The required planning action was successfully executed as `manage_research_access(action="plan_research")`; it returned a plan with three recommended research tasks (source recheck, canonical HRP/Universal gap verification, and current GRADE/tool comparison). Execution proceeded on those tasks.
- Atlas lookup was performed before substantive research; the exact-target lookup returned no matching findings or open trails.
- The current tool catalog has no separate standalone `plan_research` or brief-screen tool, but the planning action works through `manage_research_access`. The source scoping and Atlas checks served as the bounded initial screen.
- Finalization remains mandatory; do not claim a completed AskRigor check until `finalize_research` passes.

## 5. Work status

- Branch: research/users-guides-methodology-audit-20261205
- Draft PR: #640 — https://github.com/u-dont-existDOTcom/AskRigor/pull/640
- Documentation only. No canonical HRP/Universal files edited.
- No merge, release, deployment or production access.
- The branch contains the plan, source/contradiction memos, chapter reviews, causal-inference and ROBINS-I comparisons, noninferiority gap analysis, and index updates.
- Further source verification and final owner decisions remain open.


## 6. Additional Borenstein internal tensions and supplemental material

| ID | Issue | Source comparison | Disposition |
|---|---|---|---|
| D-23 | Borenstein Chapter 35 versus Chapter 49 | Ch. 35 carefully distinguishes publication bias from other small-study effects and says adjustments do not reveal the correct effect; Ch. 49's CMA worked example says missing studies are likely due to publication bias “since this is typically the case” and applies trim-and-fill. | Treat Ch. 49's assumption as illustrative, not a general diagnostic rule; do not infer publication bias from funnel asymmetry or trim-and-fill alone. |
| D-24 | Borenstein Chapter 23 versus Chapter 49 | Ch. 23 says study-level meta-regression is observational and not causal; Ch. 49's ADHD example describes dose and SUD as predictors of study-level effect size using causal-sounding “increases” language. | Rephrase as association; disclose ecological/confounding limitations. |
| D-25 | Borenstein Chapter 50 confidence-interval explanation | The chapter uses informal wording that a confidence interval means the mean effect “could fall anywhere in this range.” | Do not copy as strict frequentist interpretation; explain long-run coverage and distinguish Bayesian credible intervals. |
| D-26 | Borenstein Chapter 50 SMD thresholds | It labels 0.20/0.50/0.80 as small/moderate/large or trivial/moderate/large. | Context-specific conventions, not universal clinical importance thresholds or MCIDs. Use outcome-specific GRADE thresholds where justified. |
| D-27 | Borenstein Chapters 51–52 software/resource directory | CMA examples and software recommendations reflect author commercial interests; version details and online resource directory are dated. | Use as a bibliography seed; verify current tools and disclose author/software COI. |

The supplied PDF has 52 chapter-labelled sections, although the printed contents list only 49 main chapters. Chapters 50–52 are supplemental and must be included in the audit. A full-text recheck corrected two chapter references: the dose/SUD meta-regression and “publication bias is typical” statements are in Chapter 49 (CMA software worked example), not Chapter 50.

## 7. HRP 20.6.54 meta-analysis coverage, historical term search

A full-text search of the canonical HRP XML found no explicit references to fixed-effect/common-effect, random-effects, I², τ², meta-regression, vote counting, p-value combination or ROB-ME. The HRP does have a MultiArmComparatorTrial design label, but this is a causal-contrast design aid, not a meta-analysis dependence method. It has Multiplicity and Heterogeneity rules, but these do not specify model estimands, effect-size dependency or meta-analysis-specific methods.

This confirms a gap for interpreting published meta-analyses. It does not imply AskRigor must calculate advanced meta-analysis models itself; a source-appraisal/audit requirement may be sufficient.



## 8. Expanded cross-resource contradiction and tension register

| ID | Source positions / affected rule | Classification | Current disposition |
|---|---|---|---|
| X-01 | Users' Guides Ch. 2 presents a therapy evidence hierarchy; HRP EvidenceLayers says no single layer dominates. | Apparent contradiction, narrowed by the book itself. | The book says the hierarchy is far from absolute and uses different hierarchies for diagnosis/prognosis. Retain claim-specific evidence weighting. |
| X-02 | Users' Guides Ch. 1/4 recommends efficient top-of-pyramid searching and may bypass primary-study appraisal when rigorous reviews exist; HRP full-text gate audits decision-critical primary studies. | Different workflow scope. | Point-of-care EBM can rely on a current rigorous review; deep, disputed or safety research still audits pivotal/new/contradictory studies. |
| X-03 | Users' Guides Ch. 4 describes sequential search from summaries down; HRP EvidenceLayers calls for early bounded sampling across relevant layers. | Different research objectives. | Use summaries as efficient map but do not let them suppress rare-harm, community, grey or other relevant evidence layers. |
| X-04 | Users' Guides Ch. 8 suggests assuming a roughly constant relative risk reduction unless evidence says otherwise; HRP requires conditional-risk and transportability discipline. | Heuristic versus general rule. | Do not universalize constant RRR; state assumptions and check effect modification/baseline risk. |
| X-05 | Users' Guides Ch. 7 recommends comparing ITT and per-protocol analyses for NI reassurance; ICH E9(R1) requires estimand/intercurrent-event alignment. | Modern methodological qualification. | Do not treat ITT and PP labels as interchangeable or automatically decisive; define estimand and assumptions. |
| X-06 | Borenstein Ch. 25 strongly recommends random-effects for literature-derived studies; Cochrane Ch. 10 gives no universal model recommendation and warns about small-study weighting bias. | Difference in prescriptiveness. | Estimand-first choice; never select model by heterogeneity test; assess target universe and small-study bias. |
| X-07 | Borenstein Ch. 20 strongly discourages I² low/moderate/high labels; Cochrane Ch. 10 supplies overlapping rough ranges but says simple thresholds should be avoided. | Difference in communication emphasis. | Do not treat I² ranges as fixed thresholds; report absolute heterogeneity and substantive implications. |
| X-08 | Borenstein Ch. 17/19 and Cochrane Ch. 10 distinguish CI for mean from PI for true effects in new settings; HRP requires PIs but lacks detailed caveats in the short rule. | Strong agreement with implementation gap. | Keep PI distinct from CI; state number of studies, τ² uncertainty, distribution assumptions and target universe. |
| X-09 | Borenstein Ch. 23 and Cochrane Ch. 10 treat study-level meta-regression as observational; causal language in Borenstein Ch. 49 is stronger. | Internal inconsistency/communication overstatement. | Use “associated with,” not “causes”; do not infer participant-level effect modification from study-level moderator analyses. |
| X-10 | Core GRADE 4 (2025) criticizes ROBINS-I V1 usability; current GRADE Book (Oct 2026) preserves an advanced ROBINS-I/high-start pathway. | Different GRADE pathways, not categorical rejection. | State which pathway/version is used and prevent double-counting confounding/selection. |
| X-11 | ROBINS-I V2, ROBINS-E and QUADAS-3 have newer scopes/versions than HRP's generic tool list. | Protocol under-specification/staleness. | Add design-specific tool routing, version labels and legacy handling only after owner approval. |
| X-12 | Borenstein Ch. 28–31 and Cochrane Ch. 6/23 require dependency/unit-of-analysis controls; HRP Multiplicity addresses multiple analyses but not correlated effect estimates. | Confirmed coverage gap. | Add meta-analysis dependence audit separate from selective-reporting multiplicity. |
| X-13 | Borenstein Ch. 33 rejects significance vote counting; Ch. 41 permits sign tests and p-value combination for narrower questions. | Apparent contradiction resolved by method purpose. | Ban significance vote counting; allow formal p-value combination only for an explicitly limited null-hypothesis question when effect sizes cannot be synthesized. |
| X-14 | Borenstein Ch. 38 warns against pooling raw data across studies before computing effects; Cochrane uses stratified methods to preserve within-study comparisons. | Methodological agreement, not anti-pooling. | Preserve study/stratum structure; appropriate stratified, multilevel or network methods may pool without crude aggregation. |
| X-15 | Borenstein Ch. 50 uses Cohen-style SMD labels and informal CI language; current GRADE requires outcome-specific thresholds and formal certainty judgments. | Context-specific teaching example versus current decision framework. | Do not use 0.2/0.5/0.8 as universal MCIDs; do not copy informal CI interpretation as strict frequentist meaning. |
| X-16 | Borenstein Ch. 35 carefully distinguishes publication bias from small-study effects; Ch. 49's CMA example says missing studies are likely due to publication bias “since this is typically the case,” then uses trim-and-fill. | Internal tension in example framing. | Ch. 35 itself says asymmetry/trim-and-fill cannot distinguish publication bias from real effect differences in random-effects settings; treat Ch. 49 as illustrative and do not generalize its assumption. |
| X-17 | Borenstein Ch. 49/51–52 presents CMA and discloses author financial interests; its directory/version examples are historical. | COI and currency limitation. | Preserve disclosure; verify software versions, defaults and resource availability before recommendation. |
| X-18 | HRP 20.6.54 SpreadOfIndividualResults inferred individual response differences from arm spread; potential-outcomes theory and the SD_IR/SD_D dispute show non-identifiability. | Confirmed internal HRP overreach. | Keep descriptive spread; do not infer responders or homogeneity from arm SDs; owner review required. |
| X-19 | HRP noninferiority design entry recognizes prespecified margins but lacks explicit margin justification, assay sensitivity, constancy and estimand strategy. | Confirmed protocol under-specification. | Add dedicated NI appraisal only after owner review and synthetic tests. |
| X-20 | Hernán & Robins' identification conditions (exchangeability, positivity, consistency) and time-varying treatment-confounder feedback are not named in canonical HRP/Universal. | Potential semantic coverage gap. | Map equivalent existing rules before deciding whether explicit identification assumptions need to be added. |



## 9. Exact HRP tool-routing and GRADE-pathway gap

Canonical HRP 20.6.54 `EvidenceQualityBiasAndCOI` currently routes RCTs to Cochrane RoB 2; “Observational” to ROBINS-I or Newcastle-Ottawa; systematic reviews to AMSTAR 2; diagnostic tests to QUADAS-2; guidelines to AGREE II; animal studies to SYRCLE; and certainty to GRADE or transparent modified GRADE. This is under-specified because it does not distinguish intervention effects from exposure effects, identify ROBINS-E, record ROBINS-I V2's cohort-only draft status, or route new diagnostic-accuracy reviews to QUADAS-3. The separate `StudyDesignCapabilityMatrix` describes diagnostic accuracy but does not update the tool route.

The HRP also does not specify which current GRADE pathway is used for NRSI. The October 2026 GRADE Book explicitly describes (a) starting NRSI at low certainty, and (b) starting high when a structured tool such as ROBINS-I is used to assess confounding/selection against a target trial. It warns against double-counting overlapping GRADE domains. The HRP's generic “GRADE or transparent modified GRADE” wording leaves the selected route and double-counting safeguard unspecified. This is a confirmed tool-routing and reporting gap, not a claim that GRADE itself lacks guidance.


## 10. Synthetic regression tests and causal-inference crosswalk — 2026-12-05

Memo 16 records seven executed deterministic assertions:
- identical potential-outcome marginal distributions can correspond to individual-effect SD 0 or 2;
- random allocation can yield a wider treated-arm sample SD despite a constant +2 treatment effect for every person;
- equal, treatment-wider and control-wider arm SDs yield different SD_D bounds, exposing the current HRP rule's one-sided framing;
- noninferiority classification changes with the margin, and a numerical pass can be uninterpretable without assay sensitivity;
- ITT/PP discordance must be investigated against the target estimand;
- shared-control comparisons and repeated outcomes can materially understate SE if treated as independent.

All seven executed assertions passed. These are synthetic logical tests, not clinical datasets or package validation.

### Refined causal-inference dispositions

The 19 August 2026 *What If* PDF was located on the official author site. The current PDF's indexed early chapters confirm exchangeability, positivity and consistency as identification conditions, and its contents confirm dedicated later chapters on sequential exchangeability, treatment-confounder feedback, g-methods and target-trial emulation.

The current 2026 PDF's later full-text chapters could not be retrieved in this environment. Detailed treatment-confounder feedback text was therefore checked against the earlier 2 January 2025 author-hosted edition, not claimed as a full read of the current edition.

| Concept | HRP 20.6.54 disposition |
|---|---|
| Exchangeability | Partial: confounder and sensitivity audits exist; formal identifying condition not named |
| Positivity/overlap | No explicit rule found in loaded relevant HRP modules; candidate gap |
| Consistency | Substantial operational coverage through exact intervention identity/version and comparator details; formal potential-outcomes consistency not named |
| Sequential exchangeability | Not explicit for time-varying strategies |
| Time-varying confounding | Partial: self-controlled designs warn it is not automatically avoided |
| Treatment-confounder feedback | No explicit rule found; candidate gap |
| G-methods | Not named; conditional method-routing gap, not universal requirement |
| Target trial/time zero | Substantial coverage; completeness of full emulation checklist remains to test |

The strongest next proposal is not “add more causal jargon.” It is a triggered identification-assumptions check for observational causal claims, with a longitudinal branch only when treatment strategies vary over time. That branch should test sequential exchangeability, positivity at each treatment time, consistency of treatment versions, treatment-confounder feedback, and whether conventional adjustment remains valid.

No canonical HRP or Universal files were changed.


### Exact canonical XML scan

A direct text search of the full main-branch HRP and Universal XML confirms:
- “positivity,” “exchangeability,” “treatment-confounder feedback,” “sequential exchangeability,” and “g-methods” occur zero times in both files.
- “time-varying confounding” occurs once in HRP, in the self-controlled-design limitation; it is absent from Universal.
- “target-trial logic” occurs once in HRP's causal-inference discipline; it is absent from Universal.
- “consistency” and “overlap” occur in both XML files, but their contexts concern general internal/source consistency and ordinary overlap of windows, cohorts or records—not the formal potential-outcomes assumptions of consistency or positivity.

This exact scan strengthens the conclusion that positivity and treatment-confounder feedback are not explicit canonical checks, while preserving the existing partial coverage for confounding, exact treatment identity, target-trial logic and time zero.


### Current What If full-text clarification

The current 19 August 2026 PDF's accessible early chapters directly state that individual causal effects are generally not identifiable because only one potential outcome is observed per person, define positivity for relevant covariate strata, and state that g-methods are the methods of choice when time-varying confounders affected by prior treatment make conventional adjustment vulnerable to selection bias. The full text of Chapters 19–22 was still not retrievable, so their detailed current-edition exposition remains open.


### Causal-methods literature expansion

OpenAlex's all-journals index returned 19 relevant records from 7,839 hits for a combined query covering positivity, exchangeability, overlap and longitudinal treatment-confounder feedback. PubMed abstracts were read for:
- Cole & Hernán 2008, PMID 18682488 / PMCID PMC2732954: IP weighting for marginal structural models requires consistency, exchangeability, positivity and correct weight-model specification; it can address measured time-varying confounders affected by prior exposure, with diagnostics and sensitivity analysis.
- Naimi et al. 2011, PMID 21747286 / PMCID PMC3155387: marginal structural models were less biased in most simulated scenarios, but did not fully resolve bias under nonpositivity.

Both full-text retrieval attempts timed out; conclusions are abstract-level. This strengthens the conditional g-method routing proposal while explicitly preventing the false claim that g-methods fix positivity violations or misspecified models.
