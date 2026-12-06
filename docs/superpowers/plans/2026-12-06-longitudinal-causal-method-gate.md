# Conditional longitudinal causal-method gate — research and benchmark plan

## Task identity and authority

- Task ID: `askrigor-longitudinal-causal-method-gate-v1`
- Branch: `chat/longitudinal-causal-method-gate-20261206`
- Base: `main` at `578cc6fd6c15e4b57419dccd81bcf850622a7f76` (2026-12-05)
- Status: `INCOMPLETE`; source audits are underway; benchmark not run; no production code changes or PR.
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

## Source identity register (identities resolved; first source-audit tranche saved)

1. **Robins, Hernán & Brumback (2000), foundational methods paper**, “Marginal structural models and causal inference in epidemiology,” DOI 10.1097/00001648-200009000-00011. Complete PDF inspected; full audit is recorded in the source audit. The distinct companion application paper on zidovudine survival is DOI 10.1097/00001648-200009000-00012; do not conflate the two.
3. **Cole et al. (2007)**, exact source resolved and complete nine-page article including discussion, limitations, references and robust-variance appendix inspected (DOI 10.1093/aje/kwm047; PMID 17478436).
4. **Cain et al. (2011)**, “When to Initiate Combined Antiretroviral Therapy to Reduce Mortality and AIDS-Defining Illness in HIV-Infected Persons in Developed Countries: An Observational Study,” Annals of Internal Medicine 154(8):509–515, DOI 10.7326/0003-4819-154-8-201104190-00001, PMID 21502648, PMCID PMC3610527. Exact source resolved. Main article and Appendix 2 narrative inspected in the PMC-indexed full text. The source-bound audit is saved at `docs/audits/2026-12-06-cain-2011-appendix2-longitudinal-method-audit.md`; Appendix 2 figure image remains to be inspected. Primary record: https://pubmed.ncbi.nlm.nih.gov/21502648/. Main article: https://pmc.ncbi.nlm.nih.gov/articles/PMC3610527/.
4. **Caniglia et al. (2019/2021)**: four distinct source records are identified—arXiv:1903.06488v1; Research Square DOI 10.21203/rs.2.17008/v1 (8 Nov 2019); Research Square DOI 10.21203/rs.2.18323/v1 (6 Dec 2019); and the 2021 *Statistics in Medicine* version DOI 10.1002/sim.9107 (PMID 34184763; PMCID PMC9017598). All four main texts were inspected. The 2021 journal version adds the 25,000-subject illustrative simulation (absent from all three preprints), expands the g-formula comparison and stochastic-strategy discussion, reports 47,635 eligible individuals and 1,476,685 strategy copies, and revises the generic strategy rule from `L_(t-1)>x` to `L_t<x`. The matching R simulation code in `CausalInference/Resource_Constrained_dynMSM_Simulation` was inspected. Full version-lineage audit: `docs/audits/2026-12-06-caniglia-preprint-version-comparison.md`.
6. **Cole et al. (2012) parent and Cole/Hudgens erratum**: parent article DOI 10.1093/aje/kwr346, PMID 22302074, PMCID PMC3282878; full paper and Appendices 1–2 inspected. The separate correction DOI 10.1093/aje/kws170 corrects the notation of the case-cohort and full-cohort weighted partial-likelihood contributions. The corrected formula is algebraically equivalent to the original placement of the weight factor; authors state no consequences for results or simulations. Source audit: `docs/audits/2026-12-06-cole-hudgens-2012-case-cohort-msm-audit.md`.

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



## Newly verified source findings (2026-12-06 continuation)

### Cole et al. (2007): source-specific methodological findings

The paper used 918 antiretroviral-naive HIV-positive participants, median follow-up 5.8 years, 3,629 person-years, and 286 HAART initiators. It estimated a 1.9 log10 reduction in HIV RNA after HAART initiation (95% CI 1.7–2.2), with semiannual repeated measures and a marginal structural left-censored mean model. The result was attenuated 10% when left-censoring was ignored and 57% when standard time-varying covariate adjustment replaced the MSM. These are reported abstract-level facts, not yet the full methods audit.

The SciSpace extraction surfaced important source-specific limitations to verify in the primary PDF: six-month measurement intervals, left-censoring assumptions, death treated as censoring, an assumed post-initiation HAART continuation despite discontinuation in 16% of post-initiation person-years, and a worst-case dropout sensitivity analysis that moved the estimate from -1.91 to -0.01. It also indicates that the authors considered positivity plausible based on observed treatment across CD4/viral-load strata, but does not establish that empirical weight-distribution diagnostics were reported. These extracted claims must be checked against the actual paper before use as benchmark ground truth.

### Cain et al. (2011): source-specific facts and remaining full-text gap

The exact record confirms a prospective observational HIV-CAUSAL design using dynamic marginal structural models, with 20,971 therapy-naive people whose baseline CD4 was at least 500 cells/mm3 and no prior AIDS-defining illness; 8,392 later entered the CD4 200–499 range and contributed to the relevant analysis. Compared with the 500 threshold, mortality HRs were 1.01 (95% CI 0.84–1.22) at 350 and 1.20 (0.97–1.48) at 200; the combined AIDS/death HRs were 1.38 (1.23–1.56) and 1.90 (1.67–2.15). The abstract states residual confounding may remain. Full methods, appendix 2, weighting/censoring details and diagnostic reporting are still not audited.

### Caniglia et al. (2019 preprints / 2021 version): full preprint content inspected

The Research Square PDFs expose the full main text. The two preprint identities are rs.2.17008/v1 (posted 8 Nov 2019) and rs.2.18323/v1 (posted 6 Dec 2019); both state the 2021 Statistics in Medicine article as version of record. The inspected text for both follows the same core method:
- define a parameterized class of dynamic monitoring strategies;
- estimate expected clinical outcome and expected resource use using two dynamic marginal structural models;
- replicate each person across the strategies they follow and use inverse-probability weights;
- in the HIV application, clone each person across 31 CD4 thresholds and artificially censor a clone when observed data cease to follow that strategy;
- estimate 24-month virologic failure and expected monitoring events, then optimize within an average resource cap.

The explicit identification assumptions are sequential positivity, consistency, sequential exchangeability, and no interference. The authors also explicitly assume no competition between individuals for access to care, despite the resource-constraint framing. The constraint is a population-average expected number of monitoring events per person, not a model of allocating scarce appointments to named people. The illustrative cap is four tests per person over 24 months. The selected threshold is 320 cells/µL; the table gives 8.27% virologic failure risk (95% CI 4.91–11.62) and 3.96 expected measurements (95% CI 3.84–4.08). The authors note that ordinary methods do not generally provide confidence intervals for the constrained optimal threshold or its expected outcome; they discuss an alternative conservative choice of 300 cells/µL using the confidence-bound constraint. The cap of four was chosen somewhat arbitrarily; at a cap of three no strategy qualified, and at 4.7 the selected threshold moved to 410.

A consequential interpretation correction: the paper's resource constraint does not model actual competition between patients. It optimizes an average per-person use under an explicit no-interference/no-competition assumption. A review gate should flag this if the paper is claimed to solve real capacity allocation, but should not call it a failure to satisfy its own stated mathematical target.

The current version-comparison evidence establishes matching central method, assumptions, application, threshold and table values between the two Research Square preprints. The accessible Wiley version-of-record abstract and bibliographic record match the same method and outcome. A full paragraph/table diff between each preprint and the journal full text remains unverified; do not claim exact textual identity or list changes without the journal body.

### Cole & Hudgens (2012) correction: audited notice

The correction DOI 10.1093/aje/kws170 corrects notation in the weighted partial-likelihood contributions for the case-cohort design and full-cohort Appendix 1 of the parent article DOI 10.1093/aje/kwr346. The authors explicitly state the notation error had no consequences for results or simulations. This is a notation correction, not evidence that the underlying results were recalculated or invalidated. The parent paper and its Appendix 1 still require full methodological audit if they are part of the intended task.


## Source audit record

The first source-audit tranche is saved at `docs/audits/2026-12-06-longitudinal-causal-method-source-audit.md`; the separate Cain Appendix 2 and Cole/Hudgens case-cohort audits are saved alongside it. The Caniglia 2019/2021 content-level comparison is now complete for the main texts; the remaining boundary is supplementary-material/version-diff verification, not basic method identification.

## Source audit artifacts added

- Cain et al. (2011), including Appendix 2: `docs/audits/2026-12-06-cain-2011-appendix2-longitudinal-method-audit.md`. This records the strategy definitions, eligibility/time origin, copy-per-compatible-threshold design, artificial censoring, treatment/censoring weights, outcome-specific rule and limitations.
- Cole et al. / Hudgens (2012), including the parent article's Appendix 1 and Appendix 2 plus the erratum: `docs/audits/2026-12-06-cole-hudgens-2012-case-cohort-msm-audit.md`. This distinguishes case-cohort sampling weights from treatment/censoring weights, documents the risk-set construction, and records the erratum's explicit no-consequences statement.

The source registry records these as audited, with the Cain appendix figure still outstanding. These are source-specific method audits, not validation of the underlying datasets or causal assumptions.

## HRP gap assessment

The current HRP already contains StudyMethodReliabilityGate, StudyDesignCapabilityMatrix, CausalInferenceDiscipline and TargetTrialEmulation. The current study-method-audit implementation exposes 13 generic domains. A full-source search found no explicit trigger for treatment-confounder feedback, sequential positivity/exchangeability, g-method selection, weight diagnostics, or cloning/artificial censoring. The proposed conditional trigger and audit sequence are documented in `docs/audits/2026-12-06-longitudinal-causal-hrp-gap-assessment.md`. This is a candidate specification, not yet frozen or authorized as a protocol change.

## Draft benchmark case candidates

A first source-grounded candidate set is saved at `docs/benchmarks/longitudinal-causal-method-gate-v1/CASE-CANDIDATES.md`. It contains positive cases for treatment-confounder feedback, IPTC diagnostics, positivity, clone/artificial censoring, time-zero mismatch, resource-cap overclaim, formula inequality mismatch and case-cohort sampling weights; negative controls include descriptive longitudinal work, static exposure, valid g-formula/g-estimation, correct clone-censor-weight, initiation-only estimands and sequential randomization. The manifest is explicitly DRAFT and must not be frozen or scored until source gaps are closed and expected diagnoses independently reviewed.

## HRP gap map and private benchmark packet

The exact HRP and existing StudyMethodAudit schema are mapped in `docs/state/2026-12-06-longitudinal-causal-method-gate-HRP-COVERAGE-MAP.md`. The residual is a conditional subrule within the existing `StudyMethodReliabilityGate`; no new MCP tool, schema domain, blocking final check or parallel top-level module is justified at this stage.

A private benchmark packet is staged in `u-dont-existDOTcom/owner-pages`, branch `research/longitudinal-causal-method-gate-20261206`, path `askrigor/longitudinal-causal-method-gate-20261206`. It contains separate model-facing case packets and a private grader key. The initial 16-case set (8 positive, 8 negative/no-trigger or valid-method controls) is draft-only, not frozen and not run. It is a feasibility pilot, not a precise sensitivity/specificity estimate. No paid model/API inference has been performed.

## Benchmark design

A private, unvalidated 11-case development pilot has been prepared in the owner's private GitHub repository, branch research/askrigor-longitudinal-gate-20261206:
- askrigor/longitudinal-causal-gate/model-facing-pilot-v0.1.md
- askrigor/longitudinal-causal-gate/private-answer-key-v0.1.md

The model-facing packet and private key are separate; no latent answer key is stored in the public AskRigor repository. The pilot includes positive feedback/positivity/cloning/censoring cases, triggered-but-adequate cases, and no-trigger repeated-measurement/randomized/descriptive controls. It is development-only, not frozen or validation evidence. See the private packet for case details.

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

1. Inspect the Cain Appendix 2 figure and finish the Cole 2007 equation/discussion readback against the full PDF.
2. Complete the Cole/Hudgens parent paper and Appendix 1 methods/simulation audit; preserve the erratum's stated notation-only/no-results-impact scope.
3. Complete a source-grounded Caniglia 2019-to-2021 version comparison and supplement audit. The 2019 preprint is fully inspected; the journal PDF is located but not yet fully read.
4. Finish the Robins 2000 appendix/code details and g-method comparison.
5. Complete the prior-work map and compare each candidate diagnostic with all relevant current HRP clauses and the existing MCP audit schema.
6. Derive a narrow trigger plus explicit negative controls; repeated measures alone must not activate it.
7. Build source-grounded positive/negative fixtures, freeze the manifest and thresholds, then run a paired comparison against unchanged HRP.
8. Reproduce GitHub Actions test failures and verify exact-head tests/typecheck/build. Only then prepare a draft PR if all acceptance conditions pass.

The first primary-source audit tranche is saved at `docs/audits/2026-12-06-longitudinal-causal-source-audit.md`. It includes Cain Appendix 2 narrative details, the Caniglia 2019 assumption/method audit, and the Cole/Hudgens erratum scope.

## Resume instruction

Continue this task from this branch and this plan. First read `tasks/ACTIVE-TASK.json` and this checkpoint, verify branch head against GitHub, then continue the next open source-identification/audit task. Never use the owner's laptop storage.


## Superseding source-audit corrections — 2026-12-06

The current authoritative source record is docs/state/2026-12-06-longitudinal-causal-method-gate-SOURCE-REGISTRY.json and the detailed audit is docs/audits/2026-12-06-longitudinal-causal-method-source-audit.md. They supersede provisional statements above where they conflict.

1. There are **two distinct 2000 Hernán/Brumback/Robins papers**:
   - Foundational methods: “Marginal Structural Models and Causal Inference in Epidemiology,” DOI 10.1097/00001648-200009000-00011.
   - Applied zidovudine survival: “Marginal Structural Models to Estimate the Causal Effect of Zidovudine on the Survival of HIV-Positive Men,” DOI 10.1097/00001648-200009000-00012.
   Both full PDFs have now been inspected. Keep separate source identities.
2. Cole et al. (2007) full article text has been inspected through the discussion via a full-text mirror. The publisher PDF endpoint was access-restricted, so do not claim the inspected mirror is a publisher-authenticated PDF.
3. Cain et al. (2011) main article and Appendix 2 narrative have been inspected in the PMC-indexed author manuscript. The Appendix 2 figure image remains pending; the text gives the six hypothetical examples and weight-model procedure.
4. Cole/Hudgens (2012) erratum and parent paper, including Appendices 1 and 2, have been audited. The correction is notation-only and explicitly has no consequences for results or simulations.
5. The verified 2019 Caniglia preprint is arXiv:1903.06488v1, not an established Research Square identifier. Its 2021 journal full text has now been compared at main-text level. The journal version adds a 25,000-subject illustrative simulation, expanded practical/g-formula discussion and application sample-size reporting; the 31-strategy HIV application and 320 threshold/results remain aligned. It also corrects the generic monitoring-rule notation/direction and changes the resource-cap inequality from strict < κ to ≤ κ. Full supplement/byte-level comparison remains open.
6. The resource constraint in Caniglia remains an average expected number of events per person under explicit no-interference/no-competition assumptions; it is not an actual finite-capacity allocation model.

## Updated remaining work

1. Inspect the Cain Appendix figure image if it can be retrieved without paid access; the text audit is complete.
2. Verify the Cole 2007 full-text mirror against a publisher-authenticated copy if a lawful open route appears; otherwise preserve the access limitation.
3. Complete Caniglia supplement/version comparison only if a supplement contains method-critical material not in the full main text.
4. Complete the existing-work map against current HRP, including explicit mapping of the existing TargetTrialEmulation, CausalInferenceDiscipline, and StudyMethodReliabilityGate to the source-supported diagnostic needs.
5. Decide whether the residual gap is narrow enough for a conditional adaptation/composition. Do not write a parallel generic g-method rule.
6. Only then define and freeze positive/negative benchmark cases, run paired evaluation, and investigate the historical GitHub Actions failures.

The branch remains research/development only. No production protocol, app code, connector, database, plugin or public interface has been changed; no PR or merge has been created.


## Updated source-audit conclusions

The first source audit now includes the complete 2019 Research Square Caniglia PDF and the 2021 journal author manuscript, plus the Cole/Hudgens 2012 parent article and its erratum. It distinguishes the two different Robins/Hernán 2000 articles (DOIs 00011 and 00012) rather than conflating their titles. See `docs/audits/2026-12-06-longitudinal-causal-method-source-audit.md` and the separate Cain Appendix 2 audit.

The 2021 Caniglia version adds a stochastic-strategy extension and an illustrative simulation absent from the 2019 Research Square PDF; the applied HIV example and main selected threshold/results are retained. The journal version's strict-versus-nonstrict resource inequality is a specific source-interpretation issue for the benchmark. Cole/Hudgens' erratum is algebraically equivalent notation, consistent with its no-result-impact statement.


## Current consolidated status — 2026-12-06

The current authoritative source registry, detailed source audits, candidate draft and exact HRP/MCP coverage map supersede earlier provisional source-status and next-step statements above. The core source audit is complete enough to begin benchmark construction; only the Cain Appendix 2 figure image and any decision-relevant Caniglia supplement material remain optional source refinements. The next step is to freeze source-grounded positive/negative cases and a no-trigger set, then predeclare scoring and evaluation boundaries before running the paired benchmark. The residual gap is a conditional subrule within the existing StudyMethodReliabilityGate; no new MCP tool/schema domain or parallel top-level module is justified.


## Caniglia version-lineage correction — 2026-12-06

The previous superseding note that described the 2021 journal version as adding the simulation section is incomplete and is superseded by the four-record comparison in `docs/audits/2026-12-06-caniglia-preprint-version-comparison.md`.

There are four distinct records:
- arXiv:1903.06488v1 (14 Feb 2019): no illustrative simulation section; generic strategy indicator `1{L_(t-1)>x}`; strict resource inequality `< κ`.
- Research Square rs.2.17008/v1 (8 Nov 2019): includes the two-time-point illustrative simulation; retains the generic indicator; uses `≤ κ`.
- Research Square rs.2.18323/v1 (6 Dec 2019): no illustrative simulation; retains the generic indicator; uses `≤ κ`.
- 2021 journal DOI 10.1002/sim.9107: includes the simulation; changes the generic indicator to `1{L_t<x}`; uses `≤ κ`; adds explicit g-formula comparison and fuller application reporting.

The 2021 journal article cites the arXiv record. The two Research Square uploads are distinct and must not be collapsed. The generic strategy-indicator discrepancy between pre-journal versions and the journal is unresolved as to implementation effect; do not use it as a positive benchmark fixture until authoritative code or author clarification resolves it.

The comparison is substantive but not byte-level; supplements and code remain outstanding.


## HRP coverage map and candidate benchmark

- Current HRP coverage is mapped in `docs/audits/2026-12-06-longitudinal-causal-hrp-gap-map.md`. It distinguishes the existing individual-case `LongitudinalCausalConstraintMap` from a study-method audit of time-varying treatment strategies. Do not describe HRP as having no longitudinal causal reasoning.
- The candidate trigger is narrowed: repeated trial emulation alone invokes the existing target-trial alignment audit, not automatically the full g-method subgate. The latter requires treatment-confounder feedback, a dynamic strategy requiring sequential causal identification, or strategy-specific artificial censoring.
- A draft positive/negative case set is saved at `docs/state/2026-12-06-longitudinal-causal-method-gate-BENCHMARK-DRAFT.md`. It is not frozen or scored.

## Next execution frontier

1. Complete source-to-claim links for the remaining figure/supplement material only if it can change the diagnostic rubric.
2. Review the HRP coverage map and candidate trigger against the complete source audit; remove any duplicated requirements and keep the existing individual-case rule separate.
3. Independently review the draft positive/negative cases for ambiguity, source fidelity and trigger validity.
4. Only then freeze the manifest and run a paired comparison. No production change or new tool/schema is authorized by this research task.


## Current gap assessment

The first candidate conditional trigger and audit rubric are in `docs/audits/2026-12-06-longitudinal-causal-hrp-gap-assessment.md`. It requires a causal estimand plus time-varying treatment, then treatment-confounder feedback or dynamic strategy emulation; it explicitly excludes descriptive/predictive longitudinal work and accepts valid g-formula/g-estimation alternatives. Positive and negative case families are proposed but not frozen.



## Exact Caniglia DOI and version-comparison correction — 2026-12-06

This section supersedes conflicting Caniglia lineage statements above.

The user's exact source DOI, **10.21203/rs.2.17008/v1**, is confirmed on the first page of the Research Square PDF itself: posted 8 November 2019, with the 2021 Statistics in Medicine article named as its version of record. It is not an unverified identifier. The separate arXiv:1903.06488v1 (14 February 2019) and later Research Square rs.2.18323/v1 (6 December 2019) are distinct records. The 2021 journal article cites the arXiv record; that does not replace the user's explicitly named Research Square version.

The exact Research Square rs.2.17008/v1 PDF contains **no illustrative simulation section** (full-text search finds no “illustrative simulation” or “25,000” section). The arXiv v1 and later RS rs.2.18323/v1 also do not contain the simulation. The 2021 journal version does add a 25,000-subject illustrative simulation. Earlier plan/state wording that the exact rs.2.17008/v1 contains the simulation is incorrect and is superseded.

The exact rs.2.17008/v1 uses the weak inequality <= kappa in the resource constraint. The related arXiv v1 uses strict < kappa. The later RS rs.2.18323/v1 uses <= kappa. The 2021 journal's optimization equation uses <= kappa, although an introductory prose/formula passage uses < kappa. Do not describe the journal as having globally changed the constraint from strict to weak; the issue is an internal prose/equation inconsistency in the journal relative to the exact RS v1.

All three pre-journal versions (arXiv v1, RS rs.2.17008/v1 and RS rs.2.18323/v1) give the generic threshold strategy with the prior-visit covariate and indicator L(t-1)>x. The 2021 journal changes this to current-visit L(t)<x. Since the applied strategy in all versions is more frequent monitoring when CD4 is below the threshold, the journal's direction is consistent with the applied strategy, while the pre-journal generic indicator appears directionally inconsistent. The time index also changes from t-1 to t. This discrepancy remains a source-level finding; do not treat it as a proven implementation defect without reconciling the decision-time convention or obtaining author clarification.

The 2021 journal version adds stochastic-strategy discussion and its corresponding weighting numerator, a parametric g-formula comparison, the 25,000-subject simulation, expanded costs/stock-outs motivation, and more detailed application reporting. The shared HIV application retains 31 CD4 thresholds, cloning/artificial censoring, weighted outcome and resource-use models, 24-month virologic failure, and the 320 cells/µL threshold. Full text comparison record: `docs/audits/2026-12-06-caniglia-2019-2021-dynamic-msm-version-comparison.md`.

This is a content-level main-text comparison, not a byte-level diff or independent reanalysis. Supplement/code review remains open only if it contains method-critical material.


## Benchmark candidate checkpoint

The initial candidate case set is saved but not frozen. No model runs or scoring have been performed. The next research action is to finish the Cain Appendix 2 figure and Caniglia supplement/version comparison, then source-anchor each case and determine whether the HRP baseline already catches it through another clause.


## Caniglia simulation-code source

The 2021 journal manuscript's illustrative simulation has an author-associated public code repository: `https://github.com/CausalInference/Resource_Constrained_dynMSM_Simulation`. The repository's `rc_sim.R` and README were inspected at the current public `main` tree; the audit is `docs/audits/2026-12-06-caniglia-journal-simulation-code-audit.md`. It is one 25,000-subject illustrative data-generating process plus a one-million-subject Monte Carlo evaluation of the fitted strategies, not a repeated-simulation robustness validation. No private HIV-CAUSAL data are included.


## Caniglia source-lineage correction (2026-12-06)

The source packet contains four distinct records: arXiv:1903.06488v1, Research Square rs.2.17008/v1 (8 Nov 2019), Research Square rs.2.18323/v1 (6 Dec 2019), and the 2021 journal article. Direct full-text searches of all three 2019 PDFs show no simulation section or 25,000-subject simulation. The 2021 journal author manuscript contains the illustrative simulation. The two Research Square versions both use the generic indicator `L_{t-1}>x` and non-strict resource cap `<=kappa`; arXiv uses the same indicator but strict `<kappa`; the journal changes the indicator to `L_t<x` and retains `<=kappa`. The strategy indicator remains a source-level inconsistency until the authors' code or clarification establishes implementation impact. See `docs/audits/2026-12-06-caniglia-preprint-version-comparison.md`.
