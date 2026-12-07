# Longitudinal causal-method audit overlay — implementation plan

**Status:** draft proposal prepared; owner review pending  
**Branch:** `chat/longitudinal-causal-method-gate-20261206`  
**Baseline:** AskRigor main `578cc6fd6c15e4b57419dccd81bcf850622a7f76`  
**Related draft:** AskRigor PR #635, statistical epistemology (kept separate; not included in either benchmark condition)

## Owner outcome

Prepare a reviewable, reversible proposal for one conditional longitudinal causal-method audit rule and a fair experiment comparing current HRP with current HRP plus that rule. Do not activate the rule, change canonical protocols, run inference, spend API credits, modify MAST, or claim performance improvement.

## Existing-work scan

- Current HRP 20.6.54 already has decision-important full-text audit, estimand/comparator/time-zero, causal-diagram/target-trial/temporality/sensitivity and source-verification requirements.
- PR #635 proposes broader QA8/QA9 and CausalInferenceDiscipline improvements. This proposal narrows the remaining gap to operational longitudinal method checks and must be reconciled with #635 before any canonical edit.
- Existing MAST paired-condition code is hard-coded to BARE/HRP; its clinical SCT/NOHARM metrics do not measure causal-method audit quality. Do not reuse official MAST results or change sealed MAST manifests.
- Existing benchmark-manifest schema is for actual run epochs; the new JSON is explicitly a proposal record, not a run manifest.
- No new study-design category, parallel policy module, or blocking final-check item is proposed.

## Work completed

1. [x] Loaded current AskRigor and UDA development authority, relevant reasoning/evaluation patterns, current HRP/Universal source sections and repository design decisions.
2. [x] Ran `npm run lessons:status`: available; 95 open candidates, 26 needs review, 22 accepted but not incorporated, 58 incorporated/closed, 4 deletion eligible; lane and open-PR unrecorded counts both zero.
3. [x] Inspected PR #635 and its exact protocol diff; confirmed its general causal-identification changes are separate from this conditional method-specific proposal.
4. [x] Inspected MAST paired-condition code, manifest schema, preflight and no-spend pilot boundaries; identified the hard-coded BARE/HRP condition IDs.
5. [x] Drafted the conditional rule proposal without editing canonical XML.
6. [x] Drafted a separate evaluation proposal record and human-panel rubric without creating a run manifest or running inference.

## Proposed implementation after owner approval

1. Review and approve the exact rule text in `docs/proposals/2026-12-06-longitudinal-causal-method-gate.md`.
2. Complete the outstanding source-linked audits and relevant supplements; revise or remove any candidate benchmark case whose source cannot be validated.
3. Independently validate the synthetic data-generating mechanisms and expected answers.
4. Select and audit a distinct non-HIV held-out validation set after a source-volume/prior-work scan.
5. Reconcile with PR #635, then make one minimal canonical HRP edit inside `StudyMethodReliabilityGate`; preserve all existing rules and versions until the normal authorized release process.
6. Add positive and negative regression cases, including the baseline-only non-trigger control; verify the gate does not demand inapplicable weights or dynamic-regime checks.
7. If the experiment is approved, minimally generalize the existing paired-condition helper while preserving the BARE/HRP API and tests. Do not build a parallel runner or change official MAST scoring.
8. Freeze model/runtime, exact instruction bytes, source packets, tools, reviewers, rubric, analysis and cost limits in a schema-valid run manifest before any execution.
9. Obtain explicit owner authorization for execution and any nonzero spend. Run blinded human scoring, adjudicate disagreements, then evaluate the separate held-out set.
10. Only after evidence of net benefit should production activation be proposed; deployment and release require their normal owner approval.

## Acceptance and boundaries

- Canonical `protocols/HRP_Full.xml` and `protocols/Universal_Instructions.xml` remain byte-identical in this proposal branch.
- Existing MAST manifests, official results, frozen responses and condition mappings remain untouched.
- No model or judge inference, human scoring, paid API spend, external submission or production activation occurs.
- The proposed rule is conditional, high-priority, and nonblocking; missing reporting narrows confidence rather than automatically invalidating a study.
- The benchmark proposal remains `PROPOSAL_NOT_AUTHORIZED` until all prerequisites and explicit owner authorization are satisfied.
- Run JSON parsing, `git diff --check`, relevant documentation/manifest tests, and the full deterministic verification gate before committing.


## Verification results — 2026-12-06

- Proposal JSON parsed; embedded XML rule snippet validated as well-formed; paired-condition and no-inference invariants checked.
- `git diff --check` passed. Canonical HRP and Universal XML are unchanged.
- `npm run verify`: 431 test files passed, 5 failed, 3 skipped (8,430 tests passed, 9 failed, 8 skipped). The failures were confined to environment-sensitive Gemini/Reddit integration tests and HTTP-route timeouts under 439 parallel workers.
- Serial re-run of the five affected files: controlled-research-route, public-gap-oauth-review and research-steering passed; Gemini server and Reddit reader still failed on unavailable PubMed/YouTube test configuration, a fixture-digest mismatch, and synthetic SSH spawn/deadline behavior.
- Full verification is therefore **not clean**. Do not commit or open a PR until the environment-dependent failures are resolved or explicitly dispositioned under the repository verification policy.
