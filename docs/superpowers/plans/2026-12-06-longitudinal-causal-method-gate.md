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

1. **Robins, Hernán & Brumback (2000)**, “Marginal structural models to estimate the causal effect of zidovudine on the survival of HIV-positive men,” Epidemiology, DOI 10.1097/00001648-200009000-00012. Exact source resolved via SciSpace record. Its abstract and model-level description are identified; complete paper still needs primary-text audit.
2. **Cole et al. (2007)**, “Determining the Effect of Highly Active Antiretroviral Therapy on Changes in HIV-1 RNA Viral Load Using a Marginal Structural Left-Censored Mean Model,” American Journal of Epidemiology 166(2):219–227, DOI 10.1093/aje/kwm047, PMID 17478436. Exact source resolved and complete PDF text inspected through the reproduced 9-page article (pages 219–227; lines 0–605 and subsequent continuation still needed for the remaining discussion/appendix). Primary PDF copy: https://citeseerx.ist.psu.edu/document?doi=cdcd300355f35b2a2c6f7b1cbdb2e77a6623e69b&repid=rep1&type=pdf. Publisher record: https://doi.org/10.1093/aje/kwm047. This is the actual Cole 2007, not Cole & Hernán 2008.
3. **Cain et al. (2011)**, “When to Initiate Combined Antiretroviral Therapy to Reduce Mortality and AIDS-Defining Illness in HIV-Infected Persons in Developed Countries: An Observational Study,” Annals of Internal Medicine 154(8):509–515, DOI 10.7326/0003-4819-154-8-201104190-00001, PMID 21502648, PMCID PMC3610527. Exact source resolved. Main article text is exposed by the indexed PMC copy; Appendix 2 is explicitly cited as the expanded-data replication and artificial-censoring procedure and remains to be fetched and audited directly. Primary record: https://pubmed.ncbi.nlm.nih.gov/21502648/. Main article: https://pmc.ncbi.nlm.nih.gov/articles/PMC3610527/.
4. **Caniglia et al. (2021)**, “Estimating optimal dynamic treatment strategies under resource constraints using dynamic marginal structural models,” Statistics in Medicine 40(23):4996–5005, DOI 10.1002/sim.9107, PMID 34184763, PMCID PMC9017598. The exact 2019 preprint is **“A Note on Estimating Optimal Dynamic Treatment Strategies Under Resource Constraints Using Dynamic Marginal Structural Models,” arXiv:1903.06488**, dated 14 Feb 2019, with the same four authors. The preprint and journal full-text copies have now both been located; a line-by-line version comparison is not complete. Preprint: https://arxiv.org/abs/1903.06488. Journal full text: https://pmc.ncbi.nlm.nih.gov/articles/PMC9017598/. Journal DOI record: https://doi.org/10.1002/sim.9107.
5. **Cole & Hudgens (2012)**, “Re: ‘Marginal Structural Models for Case-Cohort Study Designs…’,” DOI 10.1093/aje/kws170, is an erratum correcting the notation for the weighted partial-likelihood contribution in both the case-cohort design and Appendix 1's full-cohort form. The notice explicitly states that the error had no consequences for results or simulations. The complete erratum text and PDF were located and inspected. Parent paper: Cole et al. (2012), DOI 10.1093/aje/kwr346; its full PDF has also been located and needs methods review before concluding whether the correction exposes any more general method issue.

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
