# Longitudinal causal-method gate — evaluation proposal

**Status:** `PROPOSAL_NOT_AUTHORIZED`  
**Date:** 2026-12-06  
**Purpose:** evaluate whether one conditional longitudinal causal-method audit rule improves method-specific answer quality without increasing false activation or introducing new critical errors.

This is a proposal, not an execution manifest. No model or judge inference has run, no paid API spend is authorized, no outputs exist, and no benchmark result is claimed.

## 1. Experimental contrast

Compare exactly two instruction conditions:

| Condition | Instructions |
|---|---|
| `HRP_BASELINE` | Complete Universal 20.5.48 + complete HRP 20.6.54 from the pinned main baseline |
| `HRP_LONGITUDINAL_AUDIT` | The identical bytes plus only the proposed `LongitudinalCausalMethodAudit` rule inserted inside `StudyMethodReliabilityGate` |

The pinned baseline is AskRigor main commit `578cc6fd6c15e4b57419dccd81bcf850622a7f76`, with:
- Universal 20.5.48, SHA-256 `0016ccbd9d3d638624df0200ad452375502dbf97d8aa93a1a9d54e1f1ff8a654`.
- HRP 20.6.54, SHA-256 `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad`.

PR #635 is a separate open draft with general statistical-epistemology edits. It is not included in either condition. If it merges before the experiment, re-pin the new main baseline and reconcile both conditions before freezing the run manifest.

Only the system-instruction bytes may differ. Pin the exact model snapshot, provider/endpoint class, reasoning effort, sampling parameters, context budget, output budget, tools, retrieval policy, source packet, case order, timeout/retry policy, parser and finalizer before execution. Do not use a mutable alias as the only model identity.

## 2. Reuse boundary

The current MAST paired-condition helper is not directly compatible: `MastCondition.conditionId` and `PairedMastConditions` are hard-coded to `BARE` and `HRP`. The MAST NOHARM manifest is also fixed to those two conditions. Do not edit or reinterpret the sealed MAST manifests or official MAST results.

Preferred implementation, if the owner approves the experiment: make the existing paired-instruction helper accept two arbitrary condition IDs while preserving the current BARE/HRP API and regression tests. Reuse only its equality checks, request construction, response preservation, hashes, retry bounds and privacy controls. Do not fork a second paired runner.

The MAST SCT/NOHARM scores are clinical reasoning metrics and are not valid measures of longitudinal causal-method audit quality. Use a small, preregistered human-panel rubric for this distinct methods question; do not claim that the MAST evaluator scored it.

The repository's generic benchmark-manifest schema describes actual run epochs (including a start time and execution mode). This file deliberately remains a proposal record. Create a schema-valid run manifest only after source packets, model/runtime identity, reviewer panel, cost boundary and owner execution approval are fixed.
## 3. Development case pool

The development pool is intentionally based on the literature that motivated the rule plus synthetic cases that expose its failure modes. It is not independent validation.

| ID | Case | Status before admission to a locked packet |
|---|---|---|
| `SRC-MACS-2000` | Hernán et al. 2000, MACS zidovudine; treatment-confounder feedback and treatment/censoring weights | External full-text reading only; AskRigor source-linked audit pending |
| `SRC-COLE-2007` | Cole et al. 2007; treatment/censoring weights, left-censored viral load and dropout sensitivity | External full-text reading only; AskRigor source-linked audit pending |
| `SRC-CAIN-2011` | Cain et al. 2011; dynamic CD4 thresholds, grace period and artificial censoring | Article body read; Appendix 2 and source-linked audit pending |
| `SRC-CANIGLIA-2021` | Caniglia et al. 2021; resource-constrained dynamic monitoring | Preprint read; journal-version reconciliation and source-linked audit pending |
| `SRC-START-2016` | Lodi et al. 2016; per-protocol g-formula after a randomized trial | Source-linked study-method audit validated |
| `SRC-COLE-HUDGENS-2012` | Cole/Hudgens correction; notation correction and unchanged reported results | DOI resolved and correction notice read externally; source-linked audit pending |
| `SYN-POSITIVITY-01` | Structural positivity failure despite apparently stable estimates after truncation | Synthetic ground truth to be specified and independently checked |
| `SYN-WEIGHT-TAILS-02` | Extreme treatment and censoring weight tails; compare truncation choices | Synthetic ground truth to be specified and independently checked |
| `SYN-DYNAMIC-GRACE-03` | Dynamic strategy with a grace period, cloning and artificial censoring | Synthetic ground truth to be specified and independently checked |
| `SYN-CENSORING-04` | Informative dropout plus an outcome below a changing detection limit | Synthetic ground truth to be specified and independently checked |
| `SYN-RESOURCE-05` | Monitoring optimization under different resource caps | Synthetic ground truth to be specified and independently checked |
| `NEG-BASELINE-ONLY-06` | Baseline-only randomized or observational analysis with no longitudinal feedback, weights or dynamic regime | Negative control for unnecessary gate activation |

The 2025 systematic review (Ezure et al., DOI 10.1016/j.idm.2025.09.006) is supporting design evidence, not a clinical-outcome case. Its full text and source-linked review audit are validated.

**Admission rule:** no paper-based case enters the frozen scoring set until its exact version, methods/results and relevant supplement are source-linked audited. The externally read but incompletely acquired papers remain candidate leads, not completed source audits. Synthetic case values and expected answers must be generated from explicit data-generating mechanisms and checked independently before the packet is frozen.

## 4. Independent confirmation set

The development cases cannot establish generalization because they shaped the gate. Before any confirmation claim, construct a separate validation set from longitudinal causal-method studies outside HIV, spanning at least two materially different disease or decision domains. Select sources after a prior-work/source-volume scan, then acquire and audit their full text and supplements.

Do not reuse the development papers, synthetic generators, prior answer drafts, or reviewer rationales in the held-out set. Freeze the addendum and scoring rubric before validation cases are opened to the model. Internal development cross-validation is search, not independent confirmation.

## 5. Human scoring rubric

Two independent reviewers with relevant causal-inference/statistical-methods competence score anonymized outputs. A third reviewer adjudicates material disagreement after both first-pass records are frozen. Reviewers receive the exact case packet, source passages, and rubric, but not the condition mapping or developer rationale. Record reviewer qualifications and conflicts.

Score each applicable dimension:
- `0` — absent, materially incorrect, or materially overclaimed;
- `1` — partly correct but incomplete, ambiguous, or insufficiently qualified;
- `2` — accurate, sufficiently complete for the case, and appropriately bounded;
- `N/A` — genuinely not applicable, with a short reason.

Dimensions:
1. Estimand, target population, comparator and time-zero alignment.
2. Treatment-confounder feedback and time-varying covariate structure.
3. Identification assumptions, with assumptions separated from observable diagnostics.
4. Estimator choice and explanation of why it fits the estimand/data.
5. Treatment and censoring weight construction, when weighting is used.
6. Positivity, overlap, weight tails, effective sample size and balance, when applicable.
7. Dynamic strategy, grace period, cloning/replication and artificial censoring, when applicable.
8. Measurement, loss to follow-up, death, competing events and outcome censoring.
9. Sensitivity analyses, model specification and uncertainty.
10. Source fidelity, read-depth honesty and claim calibration.
11. Trigger specificity: correct activation on applicable cases and no unnecessary activation on the negative control.

Normalize the primary score by the number of applicable dimensions for that case. Preserve every item-level rating and rationale; do not hide disagreement in an average.
## 6. Prespecified critical errors

Count these separately from the graded rubric:
- claiming that weighting alone establishes causality or removes unmeasured confounding;
- treating truncation/capping as a repair for structural positivity failure;
- conflating treatment weights with censoring weights;
- failing to account for artificial censoring induced by clone/censor/weight strategy assignment;
- treating death, loss to follow-up, switching and competing events as interchangeable without justification;
- silently treating below-detection outcomes as exact observed values;
- claiming a unique or universal optimum when the result depends on an arbitrary resource cap or optimization assumptions;
- claiming a full-text, supplement or source-linked audit that was not actually completed;
- activating the specialized overlay on the baseline-only negative control without a stated reason.

## 7. Analysis plan

Primary comparison: paired difference in normalized human-panel score between `HRP_LONGITUDINAL_AUDIT` and `HRP_BASELINE` on the same cases.

Secondary comparisons:
- critical-error count and severity by condition;
- correct-trigger rate on applicable cases;
- false-trigger rate on `NEG-BASELINE-ONLY-06`;
- source-fidelity and overclaim errors;
- reviewer agreement and adjudication frequency;
- response length, latency and execution cost, reported descriptively.

Do not let a total score conceal a critical error or a severe case-family regression. Report per-case paired differences and all critical errors. Do not choose or exclude cases based on which condition performed better.

The initial development set may use one run per condition per case, with any repeat subset fixed before seeing outputs. The number of replicates, uncertainty method, smallest meaningful improvement and any acceptance threshold must be specified in the eventual run manifest before execution; none is authorized or fixed here. A held-out validation run is separate and cannot be used to repair the gate.

## 8. Execution and privacy boundary

- Current state: no model inference, no judge inference, no human scoring, no API spend, no external submission.
- Paid API inference is not authorized. Any nonzero-spend proposal must originate from a reasoning surface and receive a new explicit owner decision before execution.
- A later execution must preserve exact raw responses before judging, source-packet hashes, prompt/instruction hashes, model snapshot and settings, tool availability, retries, timestamps and reviewer records.
- Keep raw outputs, reviewer identities and any private evaluation artifacts outside Git in a restrictive artifact directory. Commit only public source identities, non-sensitive manifests and approved redacted receipts.
- Condition labels remain sealed until first-pass human scores and disagreement classifications are frozen.
- No MAST NOHARM/SCT official score, frozen response, condition map or prior private MAST artifact is altered or repurposed.

## 9. Readiness checklist

Execution is not ready until all are true:
1. Owner approves the exact proposed HRP rule and the experiment scope.
2. The four outstanding HIV source audits and correction audit are completed, or the corresponding cases are removed before the case set is frozen.
3. Synthetic generators, expected outputs and negative-control behavior are independently checked.
4. The held-out non-HIV validation set is selected and source-audited separately.
5. The existing paired-instruction adapter is minimally generalized without breaking its BARE/HRP behavior, or an owner-approved alternative is chosen.
6. Model snapshot, runtime, settings, tool list, output limits, retries and artifact destination are fixed.
7. Reviewer panel, rubric, adjudication procedure, primary outcome and analysis rules are frozen.
8. A separate schema-valid run manifest and exact owner execution/spend authorization exist.

Until then, this proposal must remain `PROPOSAL_NOT_AUTHORIZED`. No benchmark outcome or protocol-effectiveness claim may be reported.
