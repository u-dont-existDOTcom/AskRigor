# Research plan: Users' Guides, meta-analysis methods, and AskRigor alignment

Date: 2026-12-05
Status: active; research in progress
Branch: `research/users-guides-methodology-audit-20261205`
Baseline: `main` at branch creation
Scope: documentation and evidence ledger only. No live HRP/Universal edits, no release, no deployment.

## Owner objective

Critically and comprehensively compare the 2015 *Users' Guides to the Medical Literature* (uploaded Essentials volume), the attached 2021 second edition of *Introduction to Meta-Analysis*, current freely available methodological resources, and AskRigor's current HRP and Universal protocols. Record benefits, disagreements within and between resources, contradictions with AskRigor, disputed appraisal frameworks (especially Guyatt/GRADE criticism of ROBINS-I), source-access limitations, and reasoned dispositions. Preserve details rather than compressing them into a short summary.

## Scope clarification

The user's numbered resource list maps to the earlier recommendations:
1. Cochrane Handbook — user confirms available from the official site.
2. GRADE Book — user confirms available from the official site.
3. Hernán & Robins, *Causal Inference: What If* — user confirms available free.
4. Borenstein et al., *Introduction to Meta-Analysis*, 2nd ed. (2021) — attached PDF, now located and confirmed.
5. Straus et al., *Evidence-Based Medicine: How to Practice and Teach EBM*, 5th ed. — user could not find it; search availability independently before asking them for anything.

## Hard constraints

- Do not edit canonical HRP or Universal protocol files.
- Do not merge, release, deploy, or touch production.
- Do not treat tool/framework popularity as proof of validity.
- Preserve exact quotations, source identity, date/version, and passage/page references for load-bearing claims.
- Distinguish a source's explicit position from our interpretation.
- Record conflicts rather than silently harmonizing them.
- A methodological disagreement is not automatically a contradiction: classify scope mismatch, terminology mismatch, different estimand, different assumptions, genuine incompatibility, or unresolved empirical question.
- No source may be used beyond the scope it can establish.
- Do not include private user data, raw private research content, secrets, credentials or provider dumps.

## Required work packages

1. Recover the previous Users' Guides analysis and any existing GitHub notes; determine whether the earlier review was actually persisted. Correct or extend it without erasing provenance.
2. Read the attached Borenstein et al. book across all 49 chapters listed in the printed contents and the three supplemental chapters 50–52 present in the PDF, prioritizing effect sizes, fixed/random effects, heterogeneity, prediction intervals, subgroup/meta-regression, complex data structures, vote counting, power, publication bias, cumulative meta-analysis, criticisms of meta-analysis, and software disclosure.
3. Read the current Cochrane Handbook, GRADE Book and *Causal Inference: What If* from official/free sources; record exact versions and access coverage.
4. Find and read the Guyatt/GRADE criticism of ROBINS-I and the ROBINS-I authors' replies/defenses. Identify the precise tool/version, target use, feasibility claims, conceptual disagreements and any later developments. Do not generalize criticism of one use/version into a rejection of all nonrandomized evidence appraisal.
5. Find the 5th-edition EBM book independently; this is complete to the extent possible: the Elsevier publisher page and Google Books preview are located, but no free complete text was found. Do not ask the user to supply it unless full-book analysis becomes important.
6. Compare every material method against the current HRP and Universal source text. Map existing coverage, partial coverage, gaps, tensions, and genuine conflicts.
7. Create a decision ledger: retain, adapt, reject, defer, test, or owner decision required. Every proposed protocol change needs a reason, source evidence, affected existing rules, risks, and regression tests.
8. Build a cross-resource disagreement register and an explicit unresolved-questions list.
9. Validate source claims and citations; distinguish full text from abstract, snippet, table-of-contents, and inaccessible source.
10. Prepare a final detailed report and a separate concise owner summary. Do not implement protocol changes without a separate authorized task and review.

## Protocol execution note / blocker

AskRigor access inspection returned ACTIVE FREE_CONTRIBUTOR and required plain-answer registration; both were completed. AskRigor's returned next-step instruction required `plan_research` before substantive search. The current connected tool catalog did not expose a `plan_research` function (verified by enumerating all AskRigor tools); the call was therefore unavailable. This is an explicit protocol-execution blocker, not a claim that planning was completed. The Atlas lookup was performed as the prescribed first discovery step and returned no matching prior finding/frontier. Continue only bounded independent work that does not falsely claim the missing planning step was satisfied; recheck tool availability before further AskRigor research/finalization.

## Current source inventory

- Uploaded *Users' Guides to the Medical Literature: Essentials*, 3rd ed. (2015): accessible in conversation.
- *Introduction to Meta-Analysis*, 2nd ed. (2021), Borenstein, Hedges, Higgins & Rothstein: attached PDF located; 537 PDF pages including front matter and references; 49 chapters in the printed contents plus unlisted supplemental chapters 50–52.
- Cochrane Handbook: official online resource confirmed by user; exact version/access to be logged.
- GRADE Book: official online resource confirmed by user; exact version/access to be logged.
- *Causal Inference: What If*: free online resource confirmed by user; exact version/access to be logged.
- *Evidence-Based Medicine: How to Practice and Teach EBM*, 5th ed.: not yet located; independent search pending.

## Initial verified observations from the attached Borenstein book

- The second edition is copyright 2021 and has 49 chapters listed in the contents (PDF pages 4–12), plus unlisted supplemental chapters 50–52 in the supplied PDF.
- Chapter 13 explicitly warns that the model should not be chosen based on the test for heterogeneity.
- Chapter 17 covers prediction intervals, distinct from confidence intervals for the mean effect.
- Chapter 20 warns against classifying heterogeneity as low/moderate/high because such labels can misdirect interpretation; it prefers absolute heterogeneity measures.
- Chapter 23 states that subgroup analyses and meta-regression are observational, and discusses multiplicity and low power.
- Chapter 33 rejects vote counting as invalid.
- Chapter 34 contrasts planning for precision with planning for power.
- Chapter 35 explicitly distinguishes publication bias from small-study effects, warns that methods do not reveal the "correct" effect size, and describes model limitations.
- Chapter 37 recommends effect sizes rather than p-values.
- Chapter 38 discusses Simpson's paradox.
- Chapter 45 says meta-analysis is not limited to identical studies, but whether synthesis is meaningful depends on the goal and the studies' comparability.
- Chapter 48 addresses criticisms including one-number summaries, file-drawer problem, apples/oranges, garbage-in/garbage-out, ignored studies, disagreement with RCTs, and poor execution.
- Chapter 49 discloses that the authors developed Comprehensive Meta-Analysis software and some have a financial interest in it. This is a direct commercial conflict disclosure relevant when evaluating software advocacy, not evidence by itself that the methods are invalid.

## Initial AskRigor alignment observations

The currently loaded HRP is 20.6.54 (2026-12-03); Universal is 20.5.48 (2026-12-02). The HRP already includes, among others:
- EvidenceLayers / NoSingleLayerDominates
- ResearchQuestionAndEstimandGate
- EvidenceQualityBiasAndCOI
- StatisticalAndClinicalInterpretation
- StudyDesignCapabilityMatrix
- SourceVerificationAndCitationAudit
- UniversalFullTextAcquisitionProtocol
- StudyMethodReliabilityGate
- QuantitativeRiskAndResearchAudit
- ResearchOrchestrationAndModeSelectionGate
- BidirectionalEvidenceDiscoveryAndTriangulationLoop

The exact text of each relevant rule must be read before deciding it is missing or contradictory. HRP summaries and section names are navigation only, not substitutes for full canonical text.

## Immediate next steps

1. Retry discovery of the missing AskRigor planner tool / refresh tool catalog; do not represent the plan call as done.
2. Read the complete relevant HRP/Universal sections and record exact rule names and text.
3. Continue source acquisition for ROBINS-I dispute and the three official resources.
4. Expand the Borenstein chapter-by-chapter evidence notes.
5. Commit each durable research increment to this branch; maintain a changelog and current-state checkpoint.


## Progress checkpoint — 2026-12-05

Completed and committed:
- `docs/research/users-guides-methodology-audit/01-evidence-and-contradictions.md`: Borenstein book map and ROBINS-I/GRADE dispute chronology.
- `02-current-guidance-and-meta-analysis-conflicts.md`: current Cochrane/GRADE/ROBINS-I/QUADAS-3 resource comparison and corrections.
- `03-users-guides-chapter-review-and-hrp-crosswalk.md`: chapter-level Users' Guides review and HRP alignment/gap register.
- `04-treatment-response-heterogeneity-and-hrp-rule-audit.md`: full dispute map for SD_IR versus SD_D and proposed correction to the HRP SpreadOfIndividualResults rule; no protocol edit.
- `05-random-effects-and-heterogeneity-guidance-conflicts.md`: detailed Borenstein Chapter 25 versus current Cochrane Chapter 10 model-choice tension, I² thresholds, prediction intervals, and meta-regression cautions.
- `docs/INDEX.md` updated to index this active research dossier.

New important finding:
The HRP SpreadOfIndividualResults rule is overconfident. Equal arm-level variances do not establish that the average effect fits most people; a parallel-group RCT cannot directly observe individual causal effects. A variance difference can be an exploratory signal, but the SD_IR/SD_D methodological dispute remains active. See memo 04 for both sides, source links, limits and proposed regression tests.

New methodological comparison:
Borenstein Chapter 25 says random-effects is almost invariably appropriate for literature-derived studies but documents a “useful fiction” and demanding assumptions. Current Cochrane Chapter 10 gives no universal model-choice recommendation and warns random-effects may exacerbate small-study bias. Both reject choosing a model by the heterogeneity test. See memo 05.

Remaining work:
1. Continue full-text reading of the Users' Guides and Borenstein book, especially all statistical and diagnostic/prognostic chapters and cited primary methods papers.
2. Inspect the complete HRP/Universal modules for target-universe, meta-analysis model selection, I², publication bias and study-level versus participant-level heterogeneity; identify any existing coverage before proposing edits.
3. Read the full cited SD_IR/SD_D methodological papers and supplements, including Atkinson et al. 2018/2019, Mills et al. supplementary material, Gadbury et al. and the 2026 correspondence.
4. Complete the official-source reading of Cochrane, GRADE Book and Hernán & Robins, recording chapter dates and any unavailable full text.
5. Independently search the 5th-edition Straus EBM book further; so far only publisher metadata and limited preview are available.
6. Build a consolidated contradiction register and owner decision ledger; no canonical protocol changes until explicitly authorized.

Protocol blocker:
The required AskRigor planning step remains blocked because the connected AskRigor tool catalog does not expose `plan_research`. This was checked again; the function is not callable. Do not claim full AskRigor protocol completion or call finalization without the required planning/Atlas receipts. Continue bounded source reading and repository documentation only, and retry the tool catalog before resuming AskRigor-gated research.


## Progress checkpoint — 2026-12-05, continued

New memo committed:
- `docs/research/users-guides-methodology-audit/06-hernan-robins-causal-inference-and-hrp-crosswalk.md`: What If structure, exchangeability/positivity/consistency, effect modification versus interaction, selection and measurement bias, time-varying confounding, target-trial emulation, HRP coverage and potential gaps, and Straus EBM 5th-edition access status.

Important access qualification:
The official What If author page links the latest 19 August 2026 PDF, but that PDF could not be fetched through the available retrieval routes. The 2 January 2025 author-hosted copy is indexed with chapter contents and selected passages; memo 06 does not claim a full read of the latest edition. Resource 5 (Straus et al.) is now independently located, but only publisher metadata and limited Google Books preview are available, not the full book.

New crosswalk observations:
- HRP contains target-trial logic, causal diagrams, confounding/selection/measurement checks, time-zero and estimand fields, but does not explicitly name exchangeability or positivity in the canonical XML.
- The HRP also does not explicitly name treatment-confounder feedback or g-methods. These are potential gaps to verify against semantically equivalent existing rules before proposing edits.
- ROBINS-I is an appraisal tool, not a causal estimator; a low ROBINS-I rating cannot prove exchangeability, positivity or consistency.

Next:
1. Map the exact HRP/Universal rules that may cover these causal-identification conditions in other language.
2. Read the relevant What If chapters and cited primary methods papers as far as accessible; keep the latest-version access limitation visible.
3. Continue the full Borenstein book review and the Cochrane/GRADE comparison.
4. Recheck AskRigor planner availability before further AskRigor tool research or finalization.


## Progress checkpoint — 2026-12-05, ROBINS-I pathways

New memo committed:
- `docs/research/users-guides-methodology-audit/07-robins-i-core-grade-and-pragmatic-pathways.md`: exact distinction between the 2019 GRADE Guideline 18 ROBINS-I pathway, the 2025 Core GRADE critique, the current 2026 GRADE Book dual pathway, the November 2025 ROBINS-I V2 draft, and Penn CEP's September 2025 pragmatic adaptation.

Important refinement:
The evidence does not support saying Guyatt categorically rejects ROBINS-I. Core GRADE 4 criticizes V1's complexity, time burden and poor usability, while the current GRADE Book retains a high-start ROBINS-I route for advanced users. Penn CEP independently created a streamlined local adaptation because the full V2 tool is time-consuming. No formal point-by-point ROBINS-I developer reply to Core GRADE 4 was located; V2 development and a 2026 GIN abstract are relevant but not a direct rebuttal.

AskRigor tool check:
The connected AskRigor catalog was re-enumerated. It exposes protocol loading, PubMed/full-text/audit/finalization and other research tools, but still does not expose the required plan_research function. This remains a hard protocol blocker. Do not claim the planning or finalization steps were completed.

Next:
- Continue the full-text and chapter crosswalk for Borenstein and Users' Guides.
- Complete the semantic coverage audit for Hernán & Robins' exchangeability, positivity, consistency, time-varying confounding and target-trial requirements.
- Continue official GRADE Book / Cochrane reading and verify all versions and dates.
- Preserve the owner decision list; do not modify canonical protocols.


## Progress checkpoint — 2026-12-05, noninferiority appraisal

New memo committed:
- `docs/research/users-guides-methodology-audit/08-noninferiority-and-estimand-appraisal-gap.md`: detailed comparison of Users' Guides Chapter 7, ICH E10, FDA 2016 noninferiority guidance, ICH E9(R1), CONSORT noninferiority reporting and current HRP.

Confirmed protocol under-specification:
The HRP currently states that a properly designed active-comparator trial can support noninferiority/equivalence within a prespecified margin and warns that relative evidence does not establish absolute benefit versus non-exposure. However, it does not explicitly require checking the clinical/statistical justification of the margin, assay sensitivity, constancy of the active-control effect, preservation of comparator benefit, or the estimand/intercurrent-event strategy. This is now recorded as a concrete candidate gap, not yet a proposed canonical edit.

Important methodological nuance:
The Users' Guides recommends comparing ITT and per-protocol analyses for reassurance in NI trials. ICH E9(R1) adds the modern estimand framework: the analysis must match the treatment effect of interest and explicitly address intercurrent events. ITT and PP are not interchangeable labels and neither is automatically decisive without defining the estimand and assumptions.

Next:
1. Continue Borenstein chapter review and full cross-resource contradiction register.
2. Verify whether any other HRP/Universal sections already cover these NI elements in equivalent language.
3. Design synthetic tests for margin inflation, missing assay sensitivity, failed constancy, poor adherence, rescue therapy, and discordant ITT/PP analyses.
4. Keep all proposed protocol changes in the decision ledger only; do not modify canonical XML without owner approval.


## Progress checkpoint — 2026-12-05, risk-of-bias tool scope

New memo committed:
- `docs/research/users-guides-methodology-audit/09-design-specific-risk-of-bias-tool-map.md`: ROBINS-I versus ROBINS-E, Newcastle-Ottawa limitations, Cochrane Chapter 25 update lag and QUADAS-3 transition.

Confirmed:
The HRP's generic “Observational: ROBINS-I or Newcastle-Ottawa” line is under-specified. ROBINS-I is for nonrandomized intervention effects; ROBINS-E is for nonrandomized exposure effects in follow-up cohort studies. Both have scope/version boundaries. Cochrane Chapter 25 remains a 2019 chapter and predates ROBINS-E and the November 2025 ROBINS-I V2 draft. QUADAS-3 is now available for new diagnostic-accuracy reviews, while QUADAS-2 remains relevant for legacy reviews.

No canonical protocol files have been edited. The proposed tool-selection map remains a documented recommendation pending full cross-module gap verification and owner approval.


## Progress checkpoint — 2026-12-05, dependent meta-analysis data

New memo committed:
- `docs/research/users-guides-methodology-audit/10-dependent-effect-sizes-and-unit-of-analysis.md`: Borenstein Chapters 27–31 and current Cochrane Chapters 3, 5, 6, 9 and 23 on multiple subgroups, multiple outcomes/time points, shared control groups, multi-arm trials and dependent effect estimates.

Confirmed additional HRP gap:
The existing Multiplicity rule addresses analytic flexibility, selective reporting, multiple outcomes/time points and overlapping windows, but the canonical HRP/Universal do not explicitly require a meta-analysis unit-of-analysis audit for correlated effect sizes. Shared controls and repeated outcomes can be double-counted and make confidence intervals too narrow if their dependence is ignored. This is a separate statistical issue from selective outcome reporting. Proposed controls and regression cases are in memo 10; no protocol edit made.


## Progress checkpoint — 2026-12-05, effect-size and precision chapters

New memo committed:
- `docs/research/users-guides-methodology-audit/11-effect-size-metrics-conversion-and-precision.md`: Borenstein Chapters 3–9 on effect-size versus treatment-effect terminology, raw/standardized mean differences, RR/OR/RD, correlations/Fisher z, conversion assumptions, and precision.

Important distinction:
Numerical conversion among effect-size metrics does not establish that studies estimate the same causal/descriptive parameter or are substantively comparable. The book explicitly warns that conversion assumptions should be disclosed and sensitivity analyses may be needed. This supports HRP's existing estimand and endpoint-congruence rules; it is not a reason to pool different constructs or designs automatically.


## Progress checkpoint — 2026-12-05, model terminology

New memo committed:
- `docs/research/users-guides-methodology-audit/12-fixed-effect-fixed-effects-terminology.md`: Borenstein Chapters 10/13 and Cochrane style guide distinguish fixed-effect (common-effect) from fixed-effects (finite set of included studies). The difference changes the target of inference, not just spelling.

Important clarification:
A fixed-effects (plural) analysis can describe the average effects in the particular included study set without generalizing to future studies. This is distinct from a common-effect model (one true effect shared by all studies) and from random-effects (mean of an assumed distribution in a wider universe). The report must name the target explicitly.


## Progress checkpoint — 2026-12-05, Chapters 36–43

New memo committed:
- `docs/research/users-guides-methodology-audit/13-effect-size-synthesis-simpsons-paradox-and-further-methods.md`: Borenstein Chapters 36–43 on effect-size versus p-value synthesis, Simpson's paradox, inverse-variance generality, IPD, Bayesian meta-analysis, sign tests, p-value combination, Peto/Mantel–Haenszel methods and psychometric artifact correction.

Important nuance:
Chapter 41 distinguishes invalid vote counting by statistical significance from valid sign tests and valid p-value combination methods. The latter answer narrower questions (direction or evidence against a null) and do not estimate effect magnitude. This distinction is now explicit in the research record.

Simpson's paradox:
Borenstein emphasizes computing study-specific comparisons before synthesis rather than naively pooling raw counts across studies/strata. Current Cochrane guidance uses stratified/appropriate methods; this is not a ban on pooling data but a warning against discarding study/stratum structure and creating a confounded aggregate.


## Progress checkpoint — prior review recovery

New memo committed:
- `docs/research/users-guides-methodology-audit/00-prior-review-recovery-and-persistence.md`: records the earlier Users' Guides review's known scope and conclusions, and explicitly states that no verifiable GitHub path, commit, PR or artifact was found for that earlier analysis. The current dossier reconstructs and extends the work; it does not claim verbatim recovery of the prior analysis.

The prior analysis covered the 2015 Essentials volume's 18 chapters in seven sections, the Ask–Acquire–Appraise–Apply–Act workflow, risk-of-bias/results distinction, applicability and patient-important outcomes, GRADE, and limitations around hierarchy misuse, constant relative effects, sponsorship/selective reporting, modern causal inference, epistemology and AI. These points are now preserved alongside the detailed chapter review.


## Progress checkpoint — 2026-12-05, Chapters 44–49

New memo committed:
- `docs/research/users-guides-methodology-audit/14-reporting-cumulative-analysis-criticisms-and-software-coi.md`: Borenstein Chapters 44–49 on synthesis/report matching, cumulative meta-analysis, repeated-look type-I error, common criticisms, narrative-review comparison and the authors' CMA software financial-interest disclosure.

Important findings:
- Cumulative meta-analysis is a display mechanism, not a test of time trends; repeated prospective updates with significance-based stopping need multiplicity/sequential-monitoring controls.
- If between-study dispersion dominates, the report should focus on dispersion rather than a single pooled number.
- File-drawer and primary-study quality problems affect all forms of literature review, not only meta-analysis.
- The book's authors disclose a commercial financial interest in CMA software; this is a relevant COI example, not proof of invalid methods.


## Progress update (2026-12-05, after first research pass)

Completed and stored on this branch:
- Recovered the earlier Users' Guides review context; no verifiable earlier GitHub artifact was found, so the chapter review and crosswalk have now been reconstructed in memo 03.
- Identified that the supplied Borenstein PDF contains 49 chapters in the printed contents plus unlisted supplemental chapters 50–52; see memo 05 and memos 11–14.
- Read all available Borenstein chapter summary pages and targeted full-text chapters, and documented the 52 chapter-labelled sections and internal inconsistencies.
- Retrieved current Cochrane Handbook and GRADE Book material; documented chapter-specific update dates and the dual GRADE pathways for NRSI.
- Verified primary sources on ROBINS-I V1/V2, ROBINS-E, GRADE Guideline 18, Core GRADE 4 and its erratum, the ROBINS-I misuse review, QUADAS-3, and the Penn CEP pragmatic adaptation.
- Documented the noninferiority appraisal gap, dependent-effect-size/unit-of-analysis gap, effect-size metrics and terminology, Simpson's paradox and further methods, and reporting/cumulative analysis/software conflict-of-interest issues.
- Audited HRP SpreadOfIndividualResults against potential-outcomes theory and the current SD_IR/SD_D debate; owner decision remains required.
- Created a draft PR and indexed all research notes in docs/INDEX.md.

Remaining:
- The required AskRigor plan_research and brief screening actions are not exposed in the current connected tool catalog. The task-specific GitHub plan is not a substitute. Do not claim full AskRigor protocol completion or call finalization until the missing actions are available.
- The official 2026 Hernán & Robins PDF is free on the authors' site, but direct download/ingestion failed through current tools. A 2025 indexed copy and crosswalk are documented in memo 06. Owner upload of the current PDF is needed for a complete version-specific read.
- Continue verifying the ROBINS-I/ROBINS-E tool boundaries and any author/developer responses; keep draft status explicit.
- Continue comparing all proposed HRP changes against canonical XML and existing rules before recommending any exact edits.
- No live protocol changes are authorized.


## Repository / pull request checkpoint — 2026-12-05

Verified existing draft PR:
- PR #640: https://github.com/u-dont-existDOTcom/AskRigor/pull/640
- State: open, draft, mergeable; not merged.
- Base: main at e158cbb6b430ed963e3fa1d926d4f2e5d5175183.
- Head branch: research/users-guides-methodology-audit-20261205.
- Latest verified head at this checkpoint: 8d4d7551c1a19e611312dce0f31d1fb5bd6cba47.

The existing PR is the durable review surface. Continue pushing documentation-only commits to this same branch/PR; do not create a duplicate PR, merge, release, deploy or modify canonical HRP/Universal XML.


## AskRigor tool-surface recheck — 2026-12-05

Re-enumerated the connected AskRigor tool catalog. It exposes access inspection/registration, protocol loading/integrity verification, PubMed/Europe PMC/full-text acquisition and validation, trial/retraction searches, research-frontier search, community tools and finalize_research. It does not expose the required brief screening action or plan_research. This is a verified tool-surface limitation, not an assumption that the actions were completed elsewhere. No further AskRigor-gated research or finalization should be represented as fully compliant until both required actions are available and executed.


## Causal-inference semantic coverage recheck

The exact canonical HRP/Universal XML search has now been completed for the main What If identification terms. It refines the gap classification:
- Exchangeability is partially covered through confounder/omitted-confounder audits and sensitivity analysis, but not named as an explicit identification assumption.
- Positivity/overlap has no explicit named rule.
- Consistency is substantially covered operationally through exact intervention versions, dose, route, formulation, schedule, co-interventions and comparator composition, though not named as a potential-outcomes assumption.
- Time-varying confounding is mentioned only as a limitation of self-controlled designs; treatment-confounder feedback is not named.
- Target-trial logic and time zero are present, but a full target-trial emulation checklist is not.
- Immortal-time bias is named once as a check item in `EvidenceQualityBiasAndCOI` (HRP line 4295 on main). The check has no dedicated time-zero rule.
- G-methods, propensity scores and instrumental variables are not named; these are conditional method options, not universal requirements.

Memo 06 now includes the exact partial/absent coverage table. This avoids labeling operationally covered concepts as wholly absent.


## Latest verified PR checkpoint — 2026-12-05

PR #640 remains open, draft, mergeable and unmerged. Base remains main at e158cbb6b430ed963e3fa1d926d4f2e5d5175183. Latest verified head: d932cc6840a80b7e9a173488d5fd2d734921d02d. The branch comparison shows documentation-only changes (research memos, plan and docs index); no canonical HRP or Universal XML changes. Continue using this same draft PR.


## Continued research checkpoint — 2026-12-05

### AskRigor planning status corrected

The earlier blocker note is superseded. The required planning action was successfully executed via `manage_research_access(action="plan_research")`, which returned three recommended tasks: (1) source recheck of Users' Guides/Borenstein/Cochrane; (2) exact canonical HRP/Universal gap verification; (3) current GRADE and risk-of-bias tool comparison. A separate standalone planner tool is not in the catalog, but the action route worked. The task was planned and execution continued.

An exact-target Atlas lookup returned no relevant stored findings or open trails. The previous unrelated Atlas search matches were not relevant to this methodology audit.

### New source rechecks and corrections

- Reopened Users' Guides Chapter 7 (pp. 129–146). It already provides a detailed noninferiority appraisal: clinical margin choice, preservation of a proportion of the active control's minimum plausible benefit, active comparator administration and historical event-rate comparison, and the limitations of ITT and per-protocol analyses. The HRP gap is an operationalization gap, not a gap in the source literature. Memo 08 and the decision log were refined.
- Acquired and read the full ROBINS-E primary paper (PMCID PMC11098530; DOI 10.1016/j.envint.2024.108602) to exhaustion. It confirms ROBINS-E is for follow-up cohort exposure effects, includes a time-varying confounding variant, separates risk of bias from study sensitivity, and does not replace a separate COI assessment. Memo 07 updated.
- Rechecked Borenstein Chapters 35, 49 and 50 in the supplied PDF. Two previous chapter references were wrong: the “publication bias is likely because this is typically the case” wording and the dose/SUD meta-regression are in Chapter 49, not Chapter 50. The Chapter 35 critique of small-study effects still applies. Memo 09 corrected.
- Verified current Cochrane Chapter 6 (last updated August 2023) and Chapter 23 (last updated November 2026). Chapter 6 explicitly covers repeated outcomes/timepoints and shared multi-arm controls; Chapter 23 explicitly addresses correlated multi-arm comparisons and double-counting.
- Current GRADE Book pages (October 2026), Core GRADE 4 (2025), ROBINS-I V2 official draft page, ROBINS-E official tool page and QUADAS-3 official page were rechecked. Core GRADE 4's critique of ROBINS-I V1 is about usability/application burden, not a categorical rejection. The current GRADE Book still presents both start-low and advanced ROBINS-I/high-start approaches.

### AskRigor receipts added this pass

- ROBINS-E PubMed record: PMID 38555664.
- ROBINS-E full text read to exhaustion: PMCID PMC11098530.
- Europe PMC full-text section search: BODY query for time-varying confounding in PMID 38555664.
- Core GRADE 4 PubMed record: PMID 40360206.
- Core GRADE 4 publisher full-text route was attempted but blocked; only PubMed abstract and accessible web search excerpts are used, not a claimed full-text read.
- Exact-target Atlas lookup returned no findings.

No canonical HRP or Universal XML files were edited. Continue the same draft PR #640.


## AskRigor map filing and latest repository check — 2026-12-05

The deidentified research frontier was submitted to AskRigor's shared research repository:
- Proposal ID: `bc95fa22-cbd4-4da0-8f76-3d154a172fea`
- Status: `PENDING_REVIEW`
- Write status: inserted as a proposal; canonical evidence unchanged.
- The map records PubMed/Europe PMC retrieval, ROBINS-E full-text reading, Core GRADE 4 access limitation, the exact-target Atlas lookup, and three open leads. No raw chat, personal data, raw source content, raw provider response or community data was persisted.

Latest PR check before this checkpoint:
- PR #640 remains open, draft, mergeable and unmerged.
- Base main: e158cbb6b430ed963e3fa1d926d4f2e5d5175183.
- Head branch: research/users-guides-methodology-audit-20261205.
- Verified head before this plan update: a1a22b6b40747dd9e1fc6739bf090bdc6e51c94d.
- No canonical HRP/Universal files were edited; no merge, release or deployment.


## PR mergeability recheck — after the map-filing checkpoint

After the latest plan commit, GitHub reports PR #640 still open, draft and unmerged, but `mergeable=false`. This may indicate a conflict or a GitHub mergeability state requiring refresh; no rebase or conflict resolution was attempted because this task is documentation-only and does not authorize changing PR integration state. Verify again before any future rebase or merge request.
 

## Continued pass — synthetic regression suite and current What If access — 2026-12-05

### Current *What If* edition

- Official author page checked: https://miguelhernan.org/whatifbook. It says to use the latest online copy because revisions may not be documented and links the 19 August 2026 PDF.
- The current 2026 PDF was accessed through its indexed web text for contents and early chapters. It explicitly includes Chapters 19–22 on time-varying treatments, sequential exchangeability, treatment-confounder feedback, g-methods and target-trial emulation.
- Current 2026 text accessible in this pass confirms exchangeability, positivity and consistency as identification conditions in early chapters.
- The current full text of later Chapters 19–22 could not be retrieved through web open/download. The detailed treatment-confounder feedback explanation was therefore inspected in the authors' earlier 2 January 2025 edition, and must not be described as a full read of the 2026 text.
- The prior 2026 PDF access blocker is partially resolved: current edition identity, contents and early chapters are now verified; later longitudinal chapter text remains inaccessible.

### Synthetic regression results

Created `16-synthetic-regression-tests-and-current-causal-inference-crosswalk.md`. Seven deterministic assertions passed:
1. same arm marginals can conceal individual-effect SD 0 or 2;
2. randomization can create a wider treated-arm sample SD despite a constant individual effect;
3. two-sided SD_D bounds reveal that greater control-arm variance also matters and equal variances do not prove homogeneity;
4. NI result changes with margin and preservation requirement;
5. a nominal NI pass can occur without assay sensitivity;
6. ITT/PP disagreement requires estimand-aligned interpretation;
7. shared-control and repeated-measure dependence can materially understate SE if ignored.

These are synthetic logical tests only; they do not validate a clinical estimate or a statistical package.

### Repository updates

- Added memo 16 with test vectors, exact calculations, source boundaries and remaining work.
- Updated the individual-response, noninferiority, meta-analysis-dependence and causal-inference memos.
- Updated the decision log with a precise causal-identification coverage map.
- No canonical HRP or Universal XML changed.
- No merge, rebase, release or deployment was performed.



## Final checkpoint — extended regression and canonical XML verification

- Expanded the synthetic suite from seven to ten deterministic assertions. Added cluster-randomized design effect, independent-subgroup covariance zero, and paired-crossover within-person correlation cases. All three additional assertions passed.
- Directly fetched and searched the complete canonical HRP and Universal XML files on main. Neither contains explicit “positivity,” “exchangeability,” “treatment-confounder feedback,” “sequential exchangeability,” or “g-methods” rules. HRP contains one “time-varying confounding” reference in its self-controlled-design limitation and one “target-trial logic” reference in its causal-inference discipline. General uses of “consistency” and “overlap” are not the potential-outcomes identification conditions.
- Updated memo 06, memo 16 and the decision log with this exact XML search and the added tests.
- PR #640 remains open, draft and unmerged; base main remains e158cbb6b430ed963e3fa1d926d4f2e5d5175183. Latest verified head: 938e461866912c872dccd8448469d09b902bb4b2. GitHub currently reports mergeable=false. No rebase, merge, release or deployment was attempted.
- No canonical HRP or Universal files were edited.


## Current-edition access and final PR state correction — 2026-12-05

- The current 19 August 2026 PDF's indexed text includes full relevant early-chapter passages, not only its table of contents: Chapter 1 says individual causal effects are generally not identifiable because only one potential outcome is observed per person; Chapter 3 defines positivity; early cross-references say g-methods are preferred for time-varying treatment/confounder settings where conventional stratification can induce selection bias.
- The later full Chapters 19–22 still could not be retrieved: the PDF extraction available to the browser ends before those pages, and screenshot access to the printed Chapter 20 page failed. The remaining source task is specifically the detailed current-edition longitudinal chapters, not the identification concepts already verified.
- Regression test count reconciled: 10 assertions total = 2 individual-response cases, 3 noninferiority cases (margin/preservation combined, assay sensitivity, ITT/PP discordance), and 5 dependence cases (shared control, repeated measures, clustering, independent subgroups, crossover). All 10 passed.
- PR #640 latest verified head: 1174b6d968a38ba949ab3883fe74032d197b6a16. Compare endpoint: 98 commits ahead, 0 behind, merge base equals main e158cbb6b430ed963e3fa1d926d4f2e5d5175183. No review threads and no commit status checks are reported. PR metadata still says mergeable=false but provides no reason. This does not block review of the open draft; any rebase/merge is deferred. No rebase, merge, release or deployment was performed.


## Multiverse synthesis checkpoint — 2026-12-07

Added memo 17, \`docs/research/users-guides-methodology-audit/17-multiverse-analysis-and-analytic-flexibility.md\`, as a general AskRigor synthesis of multiverse analysis and analytic flexibility.

The synthesis separates target/estimand space, analysis/specification space, causal-assumption space, known-truth DGP space, analyst-discovery space, source/corpus-selection space, and deliberately invalid stress tests. It also clarifies that bootstrap is nested uncertainty estimation, not a separate multiverse; that specification frequency is not probability of truth; that different estimands must not be averaged; and that stable results across specifications can retain common-mode bias.

Current AskRigor coverage was checked against main:
- HRP already has the development/validation phase router and validation firewall, plus multiplicity, risk-window aggregation and model-flexibility checks.
- The 13-domain study audit includes results uncertainty/analysis flexibility; the review audit includes pooling/models/prediction/sensitivity.
- Study Lab includes selected influence analyses (leave-one-out, exclusion of high-concern studies, outcome reclassification, alternative model and alternative bias assumption).
- The forum-analysis design already separates the neutral primary denominator from directional sensitivity/discovery searches.

The main gap is structural: the current study/review audits record narrative domain findings, not a versioned, queryable registry binding estimands, decision nodes, admissibility/equivalence, outcome visibility, pipeline runs, DGP scenarios and independent-validation provenance. The proposed next step is an additive, initially nonblocking registry and results matrix, not a universal engine or a seventh final-check blocker.

The multiverse memo is scoped to AskRigor's general scientific research-assessment methodology. It is a bounded synthesis of major methods relevant to that objective, not an exhaustive systematic review of every cited paper.

No canonical HRP/Universal files, runtime code, published tool list, release or deployment were changed.

## Expanded multiverse synthesis and final implementation crosswalk — 2026-12-07

Memo 17 has been expanded with a source-grounded synthesis of the interdisciplinary 2026 guide, the 2025 Auspurg / Ganslmeier-Vlandas exchange, full-text specification-curve and many-analyst studies, a replication-degrees-of-freedom example, and the preregistration/pre-analysis-plan evidence.

The main conceptual refinements are:
- The core multiverse is a defensible pipeline set for a specified target and dataset. Estimand variants, causal-assumption scenarios, known-truth DGP simulation, analyst discovery, source/corpus selection and independent validation are related layers but should not all be blindly crossed into one Cartesian product.
- Defensibility is contested. Avoid both mechanical inclusion of every combination and overly narrow pruning that hard-codes one school of theory. Preserve core-defensible, contested-defensible, alternative-target, unsupported and unknown states.
- Equivalence is purpose-relative and needs an explicit criterion and threshold. Covariate variation may change the estimand or causal identification rather than merely provide a same-estimand robustness check.
- Pipeline similarity and dataset similarity are distinct; overlapping pipelines are dependent, and similar processed datasets can make consistency appear stronger than it is.
- Probabilistic uncertainty within a pipeline differs from possibilistic uncertainty across pipelines. Specification frequencies are not probabilities of truth.
- Specification-curve inference is specialized null-generating resampling with design-specific assumptions, not a generic p-value over a multiverse. No pipeline vote-count or ordinary independent-sample test is appropriate.
- A multiverse cannot discover every tacit analyst decision; many-analyst work is a useful complementary discovery method. It does not turn analyst frequency into truth.
- Preregistration timestamps are not enough. The specificity and timing of the protocol/statistical-analysis plan, outcome visibility, amendments and deviations must be checked.

Current main-branch coverage was rechecked. HRP already has an epistemic phase router, multiplicity/risk-window rules, interpretation and method-reliability gates. Study and review audit schemas have relevant narrative domains, and Study Lab has selected influence analyses. The remaining implementation gap is a structured, queryable analysis-decision map and per-target results matrix; this is not a lack of broad principles.

**Recommended final change:** optional, nonblocking, descriptive analysis_decision_map in the study-method-audit runtime input, with a review-level counterpart only when a review has material synthesis choices. Do not make multiverse computation mandatory for every paper, do not add a new final-check blocker, and do not modify canonical HRP/Universal until the owner separately approves a scientific-method change.

No code, canonical protocol, published tool list, release or deployment has been changed in this pass.
