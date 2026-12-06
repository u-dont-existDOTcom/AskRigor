# Conditional longitudinal causal-method gate — research and benchmark plan

## Task identity and authority

- Task ID: `askrigor-longitudinal-causal-method-gate-v1`
- Branch: `chat/longitudinal-causal-method-gate-20261206`
- Base: `main` at `578cc6fd6c15e4b57419dccd81bcf850622a7f76` (2026-12-05)
- Status: `INCOMPLETE`; no source audits, benchmark run, code changes, or PR yet.
- Owner outcome: determine whether a conditional extension to `StudyMethodReliabilityGate` improves detection and diagnosis of longitudinal causal-method problems without over-triggering, compared with unchanged HRP.
- Hard boundaries: no production HRP or Universal changes; no paid model/API inference; no publication or merge; no benchmark freeze until source identities and case definitions are validated.
- Workspace: GitHub branch and GitHub-hosted artifacts only. Do not use owner laptop/local storage for this task.

The prior local branch name was not present on GitHub. This branch is a GitHub reconstruction from current `main`; it does not claim to preserve unavailable local commits or uncommitted changes.

## Independent conception and current interpretation

The surviving continuation record describes a proposed conditional longitudinal causal-method gate inside the existing `StudyMethodReliabilityGate`. Its success condition is improved detection and diagnostic specificity for longitudinal causal inference failures, without activating on ordinary longitudinal analyses that do not require such methods. The original independent-conception document was not found on GitHub and is not reconstructed from memory. This statement is limited to the conception preserved in the current continuation record.

## Existing-work scan and reuse map

### Current AskRigor baseline

- `protocols/HRP_Full.xml` at base SHA `977afe1941f5e973ec535a4a73b21b08bff01f9c` contains `StudyMethodReliabilityGate`, including source identity/version, registration/protocol, population/selection/transport, intervention/comparator, allocation/deviations, denominators/missingness, outcomes, uncertainty, harms, funding/conflicts, reproducibility and evidence ancestry.
- The same HRP contains `StudyDesignCapabilityMatrix`, `TargetTrialEmulation`, explicit time-zero/eligibility/assignment fields, and `CausalInferenceDiscipline` in statistical interpretation. These are existing controls and must not be duplicated or weakened.
- `apps/research-mcp/src/actions/study-method-audit.ts` at base SHA `d6c7ee9aa72f987f112f8f9bc7492db250e61d1d` defines thirteen study-method audit domains and source-block-bound findings. It is a reusable evidence/audit substrate, not proof that a longitudinal diagnostic gate exists.
- `docs/design-decisions.md` is the required design-decision record; no current owner decision authorizing production protocol changes was found in the reviewed entries.

### Scholarly prior-work clusters discovered

- G-methods for treatment-confounder feedback: marginal structural models with inverse-probability weighting, parametric g-formula, and g-estimation of structural nested models.
- Comparative performance and assumptions of MSM-IPTW, history-adjusted MSMs, sequential conditional mean models, g-computation, and g-estimation.
- Sequential trial emulation versus MSM-IPTW, including estimand and time-origin differences.
- Positivity diagnostics and responses in longitudinal treatment regimes, including sequential positivity methods.
- Target-trial alignment and immortal-time bias as eligibility/time-zero/treatment-assignment misalignment.

These clusters show substantial established methods. A bespoke gate cannot be justified merely by renaming these concepts. The likely disposition is `experiment` first, then `adapt` or `compose` only if a source-grounded detection gap remains.

## Source identity register (provisional; not yet audited)

1. Robins, Hernán & Brumback (2000), “Marginal structural models and causal inference in epidemiology,” PMID 10955408, DOI 10.1097/00001648-200009000-00011. Identified; full methods audit outstanding.
2. “Cole 2007” is not yet resolved to an exact paper. Do not silently substitute Cole & Hernán (2008), “Constructing inverse probability weights for marginal structural models,” PMID 18682488, PMCID PMC2732954, DOI 10.1093/aje/kwn164. The 2008 paper is an adjacent candidate, not proof of the intended 2007 source.
3. “Cain 2011, including Appendix 2” is not yet resolved. Candidate sources include Cain et al. (2010), “When to start treatment? A systematic approach to the comparison of dynamic regimes using observational data,” PMID 21972433, PMCID PMC3406513, DOI 10.2202/1557-4679.1212; and Young et al. (2011), “Comparative effectiveness of dynamic treatment regimes: an application of the parametric g-formula,” PMID 24039638, PMCID PMC3769803, DOI 10.1007/s12561-011-9040-7. A separate 2010 Cole et al. paper has Appendix 2 on regression calibration (PMID 19934191, PMCID PMC2800300, DOI 10.1093/aje/kwp329). These are distinct works; the intended source must be established before the audit is assigned.
4. Caniglia et al. (2021), “Estimating optimal dynamic treatment strategies under resource constraints using dynamic marginal structural models,” PMID 34184763, PMCID PMC9017598, DOI 10.1002/sim.9107. Identified; full methods and supplement audit outstanding.
5. Cole & Hudgens (2012), “Re: ‘Marginal Structural Models for Case-Cohort Study Designs…’,” DOI 10.1093/aje/kws170, is an erratum correcting notation in the 2012 case-cohort weighted partial likelihood; the notice states the notation error had no consequences for results or simulations. Parent paper: Cole et al. (2012), PMID 22302074, DOI 10.1093/aje/kwr346. This is a verified candidate for the requested Cole/Hudgens correction, but its relevance to the intended source list must be confirmed.

## Research questions and source audit fields

For each exact source and correction, inspect complete methods, results, appendices, supplements, corrections, and relevant cited primary sources. Record:
- target population, eligibility, treatment strategies and comparator;
- estimand and outcome horizon;
- time-zero and eligibility/assignment/follow-up alignment;
- treatment-confounder feedback and causal ordering;
- consistency, sequential exchangeability, positivity, and model specification assumptions;
- treatment and censoring weight construction, stabilization/truncation, diagnostics and sensitivity analyses;
- missingness, censoring, adherence, treatment switching and post-baseline selection;
- outcome model and effect scale;
- finite-sample behavior, precision, transportability and limitations;
- correction scope and whether it changes equations, implementation, results, or interpretation.

Do not infer unseen appendix or supplement content. Do not treat an abstract, search result, AI extraction, or repository landing page as a full-text audit.

## Benchmark design

Compare two arms on identical, source-grounded cases:
- Control: unchanged HRP at the pinned base.
- Candidate: HRP plus only the proposed conditional gate on the isolated task branch.

Case families should cover genuine longitudinal causal-method defects (including treatment-confounder feedback, sequential positivity, time-zero/eligibility misalignment, censoring/weight construction, and estimand/strategy mismatch) and negative controls (ordinary longitudinal description/regression where the causal-method trigger is not warranted, static exposure studies, randomized designs without the relevant defect, and correct/adequately qualified analyses).

Freeze the case manifest and expected diagnosis before evaluating either arm. Use blinded paired evaluation where feasible. Score:
- sensitivity for source-supported critical defects;
- false-positive/over-trigger rate on negative controls;
- diagnosis precision (correct defect, not just correct vocabulary);
- missed critical defect rate;
- unnecessary added-work / escalation burden;
- answer stability under irrelevant framing changes.

Set sample size and acceptance thresholds only after source validation and a pilot power/precision rationale; do not choose them after inspecting comparative results. Synthetic cases are development tests, not scientific evidence that the method works in practice.

## Implementation and verification

The previous continuation record reports unresolved Gemini fixture/configuration identity, Reddit synthetic SSH execution, and parallel HTTP test timeouts; serial execution resolved three of five failing test files. These are historical reports, not current verification receipts.

GitHub is the only project workspace for this task. Inspect and change files only on this branch. Use GitHub Actions for hosted verification. Do not claim a test passed unless the exact branch head has a successful run. Do not run paid/live provider tests; use deterministic fixtures and mocked boundaries unless a separately authorized zero-spend route exists.

No implementation change is admitted until the source audit and existing-work map identify the actual uncovered behavior. Any eventual change must be minimal, conditional, and added at the existing `StudyMethodReliabilityGate` or existing adjacent rule owner, not as a duplicate parallel protocol. Production protocols remain unchanged until a separate owner-authorized release.

## Acceptance and stopping

A draft PR is permitted only after:
1. exact source identities are resolved and all decision-critical methods/appendices/corrections are audited;
2. an existing-work map records reuse/adapt/compose/experiment and the genuinely novel remainder;
3. positive and negative benchmark cases are source-bound, frozen, and evaluated against unchanged HRP;
4. exact-head CI passes all relevant tests, typecheck and build;
5. the diff and task checkpoint are read back from GitHub and contain no unrelated changes, secrets, paid calls, or production mutation.

Task completion requires protected merge and a durable closeout receipt; this plan does not authorize merging or production deployment.

## Current open work

1. Finish the scholarly prior-work map and exact identification of “Cole 2007” and “Cain 2011 / Appendix 2”.
2. Acquire and audit all five source/correction items; recover full text through primary or lawful repository routes.
3. Define the trigger and diagnostic rubric from the audited source cases, and distinguish it from current HRP coverage.
4. Recover and reproduce the failing GitHub test evidence on the new branch; resolve fixture identity, SSH synthetic execution, and HTTP timeout causes without spending on model APIs.
5. Build the frozen positive/negative case manifest and paired benchmark harness.
6. Run hosted verification; then prepare a draft PR only if all acceptance conditions pass.

## Resume instruction

Continue this task from this branch and this plan. First read `tasks/ACTIVE-TASK.json` and this checkpoint, verify branch head against GitHub, then continue the next open source-identification/audit task. Never use the owner's laptop storage.
