# Longitudinal causal-method gate — current state

- Task: `askrigor-longitudinal-causal-method-gate-v1`
- Status: `INCOMPLETE — source tranche complete; HRP coverage map saved; paired benchmark not started`
- Branch: `chat/longitudinal-causal-method-gate-20261206`
- Base commit: `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
- Plan: `docs/superpowers/plans/2026-12-06-longitudinal-causal-method-gate.md`
- Source registry: `docs/state/2026-12-06-longitudinal-causal-method-gate-SOURCE-REGISTRY.json`
- HRP coverage map: `docs/state/2026-12-06-longitudinal-causal-method-gate-HRP-COVERAGE-MAP.md`
- Candidate draft: `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md`
- Workspace: GitHub only. No laptop storage or local worktree.

## Owner outcome

Determine whether a conditional longitudinal causal-method gate improves detection and diagnosis without over-triggering compared with unchanged HRP.

## Verified source work

- Robins, Hernán & Brumback (2000) foundational MSM paper and the distinct companion zidovudine survival application have both been fully inspected.
- Cole et al. (2007) full text was inspected through the discussion, limitations and appendix using a full-text mirror. The publisher PDF endpoint was access-restricted; this remains an explicit source-access limitation.
- Cain et al. (2011) main article and Appendix 2 narrative have been inspected in the PMC-indexed author manuscript. The Appendix 2 figure image remains uninspected. The audit captures six clone-compatibility examples, six-month grace period, strategy-specific artificial censoring, original-cohort weight fitting, separate pre/post-CD4 threshold models, truncation at 10, and the initiation-only estimand.
- Cole et al. (2012) case-cohort parent paper and Appendix 1/2 have been inspected; Cole/Hudgens erratum is notation-only and explicitly says no effect on results or simulations.
- Four Caniglia source records are now distinguished: arXiv:1903.06488v1; Research Square DOI 10.21203/rs.2.17008/v1 (8 Nov 2019); Research Square DOI 10.21203/rs.2.18323/v1 (6 Dec 2019); and the 2021 journal article DOI 10.1002/sim.9107. The full texts of both Research Square PDFs and the arXiv PDF were inspected separately.
- The 2021 journal version adds a 25,000-subject illustrative simulation absent from the arXiv and both 2019 Research Square PDFs. The public R code repository `CausalInference/Resource_Constrained_dynMSM_Simulation` was inspected; its README and `rc_sim.R` match the journal simulation description. The earlier statement that the 8 Nov 2019 Research Square preprint contained the simulation was incorrect and is superseded.
- The 2021 version also expands the g-formula comparison and stochastic-strategy discussion, reports 47,635 eligible individuals and 1,476,685 strategy copies, and changes the generic strategy indicator from `L_(t-1)>x` to `L_t<x`. The latter aligns the formal direction with the clinical application but its historical implementation impact remains unconfirmed. The journal text also shows a strict/non-strict resource-boundary discrepancy between a formal definition and later optimization/applied wording; preserved as a source inconsistency, not silently normalized.
- Full source comparisons and the simulation-code audit are saved in `docs/audits/2026-12-06-caniglia-preprint-version-comparison.md`, `docs/audits/2026-12-06-caniglia-2019-2021-dynamic-msm-version-comparison.md`, and `docs/audits/2026-12-06-caniglia-journal-simulation-code-audit.md`.

Detailed source audits:
- `docs/audits/2026-12-06-longitudinal-causal-source-audit.md`
- `docs/audits/2026-12-06-robins-2000-cole-hudgens-2012-source-audit.md`
- `docs/audits/2026-12-06-cain-2011-appendix2-longitudinal-method-audit.md`
- `docs/audits/2026-12-06-cole-hudgens-2012-case-cohort-msm-audit.md`

## Existing-work and architecture result

Disposition is **ADAPT/COMPOSE + experiment**, not invent. Existing methods already include MSM/IPTW, g-formula, g-estimation/SNMM, history-adjusted/dynamic MSMs, sequential trials, clone-censor-weight, sPoRT sequential positivity diagnostics and weighted balance diagnostics.

Current HRP already covers full study-method/source audit, design capability, target-trial alignment, and general causal discipline. It does not explicitly route the reader through the conditional treatment-confounder-feedback/g-method selection problem, sequential positivity/assumptions, weight diagnostics or clone-specific artificial censoring.

The existing MCP StudyMethodAudit schema has 13 fixed domains with evidence-linked plain-language findings. It can carry these findings in existing domains; a new domain/tool is not justified. The narrow candidate is a conditional subrule within the existing StudyMethodReliabilityGate, not a parallel top-level protocol module.

The exact mapping and trigger boundaries are in `docs/state/2026-12-06-longitudinal-causal-method-gate-HRP-COVERAGE-MAP.md`. Repeated measures alone must not trigger. The g-formula is not a cure for structural positivity failure; initiation-only estimands do not automatically require discontinuation adjustment; truncation is a bias/variance tradeoff, not a routine repair.

## Candidate draft

`docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md` is working material only. It is not frozen, not in the public protocol and not an implementation authorization.

## Remaining work

1. Decide whether the Cain Appendix 2 figure and Caniglia supplement add decision-relevant information; otherwise record bounded limits and proceed.
2. Freeze positive and negative source-grounded benchmark cases, including no-trigger cases and method/estimand mismatches.
3. Predeclare scoring, sample-size/precision rationale and evaluator boundary before running either arm.
4. Run blinded paired evaluation against unchanged HRP; score missed critical defects, diagnosis precision, false-positive trigger burden and unnecessary extra work.
5. Only if the paired result shows meaningful benefit, prepare a minimal candidate change on this branch and run exact-head GitHub Actions.

## Boundaries

No production HRP/Universal mutation, paid inference, merge, deployment, publication, or local/laptop storage. No PR yet. The root owner outcome remains OPEN until the paired benchmark and authorized reviewable result exist.

## Resume instruction

Read `tasks/ACTIVE-TASK.json`, this checkpoint, the source registry, HRP coverage map and candidate draft from this branch. Continue with source-grounded positive/negative benchmark case construction. Do not use laptop storage.


## Caniglia version-lineage correction

The exact source packet contains four distinct records: arXiv:1903.06488v1; Research Square rs.2.17008/v1 (8 Nov 2019); Research Square rs.2.18323/v1 (6 Dec 2019); and the 2021 journal article. Their differences are recorded in `docs/audits/2026-12-06-caniglia-preprint-version-comparison.md`. The 2021 journal article includes the illustrative simulation, absent from arXiv and both Research Square versions; changes the generic strategy indicator/time index; retains the non-strict resource cap; and adds g-formula comparison and fuller sample reporting. The earlier claim that the simulation was newly added only in 2021 is superseded. The strategy-indicator discrepancy remains unresolved as to implementation impact.


## HRP coverage map completed

Saved: docs/audits/2026-12-06-longitudinal-causal-HRP-coverage-map.md

The audit confirms substantial existing coverage, but a narrower study-level gap:
- StudyMethodReliabilityGate requires complete study-method auditing, exact intervention/comparator, attrition, missingness, outcomes, uncertainty and source-linked claims.
- StudyDesignCapabilityMatrix includes TargetTrialEmulation as a named method, requiring eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring and confounders.
- StatisticalAndClinicalInterpretation/CausalInferenceDiscipline requires causal diagrams, target-trial logic, negative controls, sensitivity and temporality.
- The separate PatientHistoryAndRecurrenceEvidenceGate has a LongitudinalCausalConstraintMap for an individual's history. It is not a study-level g-method/positivity/weighting gate and must not be counted as one.
- The current 13-domain study-method audit schema can hold narrative source-linked findings but has no typed fields for sequential positivity, treatment/censoring weight diagnostics, strategy cloning or artificial censoring.

## Current disposition

Adapt/compose is the current best candidate, not invention. Reuse the existing study-method audit and its source-linked findings. A first experiment should add only a conditional review section to StudyMethodReliabilityGate; no new tool, schema, database, blocking final check or production protocol change is currently justified.

The conditional trigger must require a causal question about time-varying treatment/exposure or a dynamic strategy plus a relevant structure (treatment-confounder feedback, strategy cloning/artificial censoring, or repeated trial emulation). Repeated measures alone must remain a negative control.

## Updated Caniglia comparison

The 2019 source packet includes arXiv:1903.06488v1 and two verified Research Square versions (rs.2.17008/v1 and rs.2.18323/v1). The 2021 journal main text adds a 25,000-subject illustrative simulation (absent from all three 2019 versions), expands the g-formula discussion, reports 47,635 eligible people / 1,476,685 strategy copies, and changes the generic strategy rule's index/direction notation. It also changes the resource cap from strict < κ to ≤ κ. The applied 31-strategy threshold-320 HIV results remain aligned. A supplementary-material/byte-level comparison remains open.

## Remaining work

1. Decide whether the Cain Appendix figure and Caniglia supplements contain any method-critical information beyond the audited main text.
2. Finish the prior-work map and identify the precise source-supported behavior that current HRP does not enforce.
3. Refine the candidate draft against the coverage map, including the distinction between randomized ITT and per-protocol estimands.
4. Independently review the 18-case private packet for ambiguity and source fidelity; freeze hashes and expected diagnoses only after review.
5. Verify whether a zero-spend paired execution route with separate contexts is available; do not use paid model/API calls.
6. If a valid route exists, run the paired benchmark with unchanged HRP as control and assess false-positive burden as carefully as sensitivity.


## Latest research update

- Caniglia version comparison: journal version adds an illustrative simulation and stochastic-strategy extension; retains the core 320 threshold and applied results; formal strict < versus ≤ preprint/application wording is a candidate source-consistency defect.
- Cole/Hudgens parent paper full PDF inspected. The erratum's formula change is algebraically equivalent; no effect on results/simulations, matching the authors' statement.
- Created HRP gap assessment with a conditional trigger, audit fields, positive cases and negative controls. It remains a candidate specification pending the remaining source image/supplement work and benchmark.


## HRP / StudyMethodAudit fit audit

Saved: `docs/audits/2026-12-06-hrp-longitudinal-method-gate-fit-audit.md`.

The exact HRP read confirms:
- `StudyMethodReliabilityGate` is broad but does not name longitudinal causal method selection or g-method assumptions/diagnostics.
- `TargetTrialEmulation` requires eligibility, strategies, time zero, assignment, follow-up, outcomes, censoring and confounders, but does not specify cloning, artificial censoring or strategy-deviation weights.
- `StudyDesignCapabilityMatrix` and `CausalInferenceDiscipline` supply general design and causal reasoning, not this specialized method check.
- The similarly named `LongitudinalCausalConstraintMap` is inside the patient-history differential module and applies to individual case histories, not epidemiological study-method audits.
- The existing StudyMethodAudit has thirteen broad domains and generic source-bound findings; it can carry the necessary detail in prose but has no typed longitudinal causal fields.

Preliminary architecture disposition remains ADAPT/COMPOSE: reuse the existing StudyMethodReliabilityGate and StudyMethodAudit, add no parallel protocol or new schema/tool unless the paired benchmark demonstrates a real incremental need. The exact conditional trigger and method-selection checklist are in the fit audit.



## Caniglia source correction — exact owner-specified DOI

The exact Research Square source requested in the task is confirmed: DOI 10.21203/rs.2.17008/v1, posted 8 November 2019. The DOI and date are visible on the PDF's first page. It is distinct from arXiv:1903.06488v1 and from the later RS rs.2.18323/v1. The 2021 journal paper cites the arXiv version; that does not replace the exact Research Square source.

Correction to earlier state summaries:
- The exact RS rs.2.17008/v1 has no illustrative simulation section. The journal version adds the 25,000-subject simulation. Earlier claims that RS rs.2.17008/v1 contains the simulation are wrong.
- RS rs.2.17008/v1 and rs.2.18323/v1 use <= kappa; arXiv v1 uses < kappa in its resource-definition equation and <= kappa in its optimizer; the journal definition uses < kappa in one passage and <= kappa in its optimizer.
- All pre-journal versions use the generic prior-visit threshold indicator L(t-1)>x; the journal changes to current-visit L(t)<x. The applied strategy in both versions monitors more frequently below the CD4 threshold, so the pre-journal generic indicator appears directionally inconsistent with the applied rule. The journal version's direction matches the application. This remains a source-level discrepancy pending decision-time reconciliation, not a confirmed implementation bug.

The 2021 journal version adds stochastic-strategy discussion/weight numerator, a g-formula comparison, an illustrative simulation absent from both 2019 Research Square PDFs and the arXiv precursor, expanded cost/stock-out motivation and more application details. The shared HIV application and selected 320 cells/µL threshold remain aligned.

Detailed comparison: docs/audits/2026-12-06-caniglia-2019-2021-dynamic-msm-version-comparison.md. Main-text comparison is complete; supplement/code review remains open only if method-critical.


## Private benchmark workspace

A private benchmark packet now exists in `u-dont-existDOTcom/owner-pages`, branch `research/longitudinal-causal-method-gate-20261206`, path `askrigor/longitudinal-causal-method-gate-20261206`.

- `model-facing-cases-v0.2.md`: 18 source-grounded pilot cases (9 positive, 9 negative/no-trigger or valid-method controls), including the randomized-trial per-protocol versus ITT boundary.
- `grader-key-v0.2.md`: expected diagnoses and source basis, stored separately and never supplied to the evaluated model.
- `model-facing-cases-v0.1.md` and `grader-key-v0.1.md` remain unchanged historical drafts.
- `README.md` and `checkpoint.md`: evaluation boundaries and resume instructions.

The packet is draft only: not frozen, not run, and not evidence of model performance. The 18-case set is a feasibility pilot, not a precise sensitivity/specificity validation. No model/API inference has been run and the zero-spend boundary remains active. Refine each case against exact source passages and the HRP coverage map; freeze packet/key hashes and predeclare evaluator configuration before any scoring.


## Caniglia simulation-code correction

The exact 2019 Research Square PDFs rs.2.17008/v1 and rs.2.18323/v1, and arXiv:1903.06488v1, contain no illustrative simulation section. The 2021 journal manuscript does, and its author-associated public R repository (created 22 March 2021) contains the matching 25,000-subject simulation. The source lineage and audit are in `docs/audits/2026-12-06-caniglia-journal-simulation-code-audit.md`. This corrects the earlier contradictory note in the preprint comparison: the simulation was not in the 8 November 2019 Research Square PDF.


## Caniglia version comparison correction

The first draft of the version comparison incorrectly attributed the 25,000-subject simulation to Research Square rs.2.17008/v1. Direct full-text searches of the arXiv PDF and both Research Square PDFs show no simulation section or 25,000-subject sample. The 2021 journal author manuscript contains the simulation at Section 4.1. The current version-comparison report supersedes all earlier statements.
