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
5. Find the 5th-edition EBM book independently; if unavailable, record exact searches and access barriers. Do not ask the user to supply it until reasonable public routes are exhausted.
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
