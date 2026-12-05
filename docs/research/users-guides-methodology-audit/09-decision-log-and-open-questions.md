# Decision log and open questions — evidence-methods audit

Date: 2026-12-05
Branch: research/users-guides-methodology-audit-20261205
Draft PR: https://github.com/u-dont-existDOTcom/AskRigor/pull/640
Status: ongoing research; no protocol changes approved or implemented.

This log records provisional dispositions, not owner-approved protocol changes. The detailed reasoning and sources are in the linked evidence memos.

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
| D-13 | Meta-analysis dependence | ADD AUDIT RULE IF QUANTITATIVE SYNTHESIS IS IN SCOPE | Check multiple outcomes/timepoints, multi-arm/shared-control designs, overlapping subgroups, cluster/crossover structures and correlated estimates. HRP has multiplicity but no explicit meta-analysis dependency rule. |
| D-14 | Vote counting | RETAIN PROHIBITION | Counting statistically significant versus nonsignificant studies is invalid. Formal p-value combination is a separate limited method and does not estimate effect magnitude. |
| D-15 | Publication bias / missing evidence | ADD ROB-ME AS SCOPE-LIMITED REFERENCE | Use ROB-ME for missing evidence in meta-analyses; retain protocol/registry and outcome non-reporting audits for broader research. Distinguish publication bias from small-study effects. |
| D-16 | Subgroup/meta-regression | STRENGTHEN ECOLOGICAL WARNING | Study-level meta-regression is observational even if included studies are RCTs; do not infer individual-level effect modification or causation. |
| D-17 | Noninferiority trials | ADD DEDICATED APPRAISAL PATH | HRP currently identifies noninferiority within a prespecified margin but lacks visible requirements for margin justification, assay sensitivity, active-control constancy/preservation and estimand-specific ITT/PP interpretation. |
| D-18 | Constant relative risk assumption | DO NOT UNIVERSALIZE | Users' Guides uses it as a heuristic; HRP should state assumptions and test transportability/effect modification. |
| D-19 | Clinical importance thresholds | USE OUTCOME-SPECIFIC, NOT COHEN CUT-OFFS | GRADE thresholds depend on outcome/context and values. Do not treat SMD 0.2/0.5/0.8 as universal MCIDs. |
| D-20 | HRP SpreadOfIndividualResults | OWNER REVIEW REQUIRED | Keep descriptive arm-spread reporting, but qualify claims about individual causal responses. Equal arm variances do not establish homogeneity; variance-difference methods are contested and assumption-dependent. |
| D-21 | Software for meta-analysis | REQUIRE METHOD/VERSION/DEFAULTS DISCLOSURE | Reproduce important results where possible; do not treat CMA screenshots or any package's defaults as neutral authority. |
| D-22 | Cumulative meta-analysis | USE AS EVIDENCE TIMELINE, NOT REPEATED INDEPENDENT TESTS | If sequential monitoring/stopping is used, account for multiplicity. |

## 2. High-priority contradictions and tensions

1. **Guyatt / ROBINS-I / GRADE:** 2019 Guideline 18 (ROBINS-I integration and high-start path), 2025 Core GRADE 4 (usability concerns and simple low-start core), and the 2026 GRADE Book (explicitly retains both low-start and advanced ROBINS-I/high-start paths). This is an evolution and two-pathway choice, not a categorical rejection.
2. **Borenstein / Cochrane on random effects:** Borenstein Chapter 25 says random effects are “almost invariably” appropriate for literature studies when generalizing to a universe; current Cochrane says there is no universal model recommendation and warns random-effects can give more weight to small biased studies. Both reject model choice by heterogeneity test.
3. **Borenstein internal tension:** Chapter 35's careful distinction between small-study effects and publication bias is not matched by Chapter 50's claim that publication bias is likely because it is typical. Chapter 23's ecological warning is not foregrounded in Chapter 50's causal-sounding meta-regression prose.
4. **AskRigor internal tension:** SpreadOfIndividualResults interprets arm variability as individual response heterogeneity, while the causal inference framework says the joint distribution of potential outcomes is unobserved. Differences can bound heterogeneity under assumptions, but do not identify individual responders; equal variances do not show homogeneity.
5. **AskRigor tool routing:** generic “ROBINS-I or Newcastle-Ottawa” and QUADAS-2 are under-specified/stale relative to ROBINS-I V2 draft, ROBINS-E and QUADAS-3.
6. **AskRigor meta-analysis audit:** the protocol has multiplicity and heterogeneity safeguards but no explicit dependent-effect-size/shared-control audit; published meta-analyses can therefore overcount correlated estimates if the source review is flawed.
7. **AskRigor noninferiority:** design recognition exists but the margin and assay-sensitivity appraisal path is not explicit in the relevant canonical modules.

## 3. Access inventory

- Users' Guides Essentials, 3rd ed. (2015): uploaded full PDF; chapter analysis in memo 03.
- Borenstein et al., Introduction to Meta-Analysis, 2nd ed. (2021): uploaded PDF; printed contents list 49 chapters, plus unlisted supplemental Chapters 50–52 in the supplied file; detailed review in memo 05.
- Cochrane Handbook: official site, version 6.5.1 (2026); note that Chapter 25 is still a 2019 text.
- GRADE Book: official site; updated October 2026; not all chapters complete, so use older GRADE Handbook for unrevised chapters.
- Hernán & Robins, Causal Inference: What If: free current PDF on author site (19 Aug 2026) located, but direct retrieval/ingestion failed through current tools. An older indexed version and chapter crosswalk are in memo 06. Owner upload of current PDF would enable full verification.
- Straus et al., Evidence-Based Medicine: How to Practice and Teach EBM, 5th ed.: publisher and Google Books preview located; no free complete text found. Full review is not required for current work; owner upload only if a full book-level review is desired.

## 4. AskRigor protocol execution blocker

- Access inspect performed; account mode was ACTIVE FREE_CONTRIBUTOR.
- Plain answer registered.
- Atlas discovery performed.
- The connected AskRigor tool catalog did not expose the required brief screening action or plan_research function. Direct invocation was attempted; no usable planner result was returned.
- The task-specific plan is stored in GitHub, but this is not a substitute for AskRigor's own mandatory planning call.
- Do not call finalize_research or claim full protocol compliance until the missing AskRigor actions are available and the plan is accepted.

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
| D-23 | Borenstein Chapter 35 versus Chapter 50 | Ch. 35 carefully distinguishes publication bias from other small-study effects and says adjustments do not reveal the correct effect; Ch. 50's statin example says publication bias is likely because it is typical and uses trim-and-fill. | Treat the Ch. 50 wording as an illustrative overstatement; do not infer publication bias from funnel asymmetry or trim-and-fill alone. |
| D-24 | Borenstein Chapter 23 versus Chapter 50 | Ch. 23 says study-level meta-regression is observational and not causal; Ch. 50's ADHD example uses causal-sounding “increases” language for study-level dose and SUD moderators. | Rephrase as association; disclose ecological/confounding limitations. |
| D-25 | Borenstein Chapter 50 confidence-interval explanation | The chapter uses informal wording that a confidence interval means the mean effect “could fall anywhere in this range.” | Do not copy as strict frequentist interpretation; explain long-run coverage and distinguish Bayesian credible intervals. |
| D-26 | Borenstein Chapter 50 SMD thresholds | It labels 0.20/0.50/0.80 as small/moderate/large or trivial/moderate/large. | Context-specific conventions, not universal clinical importance thresholds or MCIDs. Use outcome-specific GRADE thresholds where justified. |
| D-27 | Borenstein Chapters 51–52 software/resource directory | CMA examples and software recommendations reflect author commercial interests; version details and online resource directory are dated. | Use as a bibliography seed; verify current tools and disclose author/software COI. |

The supplied PDF has 52 chapter-labelled sections, although the printed contents list only 49 main chapters. Chapters 50–52 are supplemental and must be included in the audit.

## 7. Current HRP meta-analysis coverage, exact term search

A full-text search of the canonical HRP XML found no explicit references to fixed-effect/common-effect, random-effects, I², τ², meta-regression, vote counting, p-value combination or ROB-ME. The HRP does have a MultiArmComparatorTrial design label, but this is a causal-contrast design aid, not a meta-analysis dependence method. It has Multiplicity and Heterogeneity rules, but these do not specify model estimands, effect-size dependency or meta-analysis-specific methods.

This confirms a gap for interpreting published meta-analyses. It does not imply AskRigor must calculate advanced meta-analysis models itself; a source-appraisal/audit requirement may be sufficient.

