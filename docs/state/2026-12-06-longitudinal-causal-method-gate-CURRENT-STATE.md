# Longitudinal causal-method gate — current state

## Task identity

- Task ID: `askrigor-longitudinal-causal-method-gate-v1`
- Status: `INCOMPLETE — source audit and candidate fit assessment complete; benchmark v1 prepared but not frozen or run`
- Branch: `chat/longitudinal-causal-method-gate-20261206`
- Base: `main` at `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
- Active lock: `tasks/ACTIVE-TASK.json`
- Plan: `docs/superpowers/plans/2026-12-06-longitudinal-causal-method-gate.md`
- Source registry: `docs/state/2026-12-06-longitudinal-causal-method-gate-SOURCE-REGISTRY.json`
- Candidate draft: `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md`
- Workspace: GitHub only. No laptop storage or local worktree.

## Owner outcome

Determine whether a conditional extension to AskRigor's existing `StudyMethodReliabilityGate` improves detection and diagnosis of longitudinal causal-method problems without over-triggering, compared with unchanged HRP.

## Authority and boundaries

- No production HRP or Universal change.
- No paid model/API inference or provider spend.
- No MCP schema/tool changes, PR, merge, deployment or publication under this task.
- The independent semantic-review DEVELOPMENT evaluation on its separate branch remains untouched.
- The prior local-only branch was not present on GitHub. This work is a GitHub reconstruction from current `main`; no claim is made that local-only commits or uncommitted files were recovered.
- Do not mix the active benchmark v1 with superseded 11-, 18- or 22-case drafts.

## Verified source audit

The source packet has been inspected at primary/full-text depth except where a specific limitation is noted.

1. **Robins, Hernán & Brumback (2000)**, theoretical MSM paper, DOI `10.1097/00001648-200009000-00011`, and the distinct applied zidovudine survival paper, DOI ending `00012`, were separately identified and inspected. The theoretical paper establishes the two-part treatment-confounder-feedback condition: a time-varying covariate predicts later treatment and outcome, and prior treatment can affect that covariate. It explains why conventional adjustment may be biased and presents MSM/IPTW and structural nested models/g-estimation with their assumptions.
2. **Cole et al. (2007)**, left-censored repeated HIV RNA outcome, DOI `10.1093/aje/kwm047`, PMID `17478436`, full nine-page article inspected through discussion, limitations and robust-variance appendix. It reports 918 participants, 7,258 semiannual person-visits, stabilized treatment/censoring weight distributions, percentile diagnostics, truncation sensitivity and dropout sensitivity. The publisher PDF endpoint was access-restricted; the complete article was inspected via a full-text mirror.
3. **Cain et al. (2011)**, dynamic ART initiation, DOI `10.7326/0003-4819-154-8-201104190-00001`, main article and Appendix 2 narrative inspected in the PMC-indexed author manuscript. The Appendix 2 figure image remains uninspected; the narrative, formulas and tables provide the operational clone/censor/weight details used in the audit. The paper distinguishes the 20,971 eligible cohort, 8,392 later outcome subset, six-month grace period, strategy-specific copies/artificial censoring, original-cohort weight fitting, separate pre/post-threshold models, truncation and initiation-only estimand.
4. **Cole et al. (2012)** case-cohort parent and Appendices 1–2 inspected. The Cole/Hudgens erratum is a notation correction and explicitly states no consequences for results or simulations. Case-cohort sampling weights are distinct from treatment/censoring weights.
5. **Caniglia et al. (2019–2021)**: four records were kept distinct and inspected—arXiv:1903.06488v1; Research Square DOI `10.21203/rs.2.17008/v1` (8 Nov 2019); Research Square DOI `10.21203/rs.2.18323/v1` (6 Dec 2019); and 2021 journal article DOI `10.1002/sim.9107`. The journal adds a stochastic-strategy weighting extension, g-formula comparison, a 25,000-subject illustrative simulation, expanded resource/stock-out context and fuller application reporting (47,635 eligible people; 1,476,685 strategy copies). The author-associated public R simulation repository and its README/`rc_sim.R` were inspected.
6. **Caniglia generic strategy-rule ambiguity:** all inspected versions retain the generic prior-visit indicator (N_t=1\{L_{t-1}>x\}). The 2021 journal does not replace it with a current-visit below-threshold rule. Its simulation has a separate two-time-point strategy rule. The generic expression appears inconsistent with the applied narrative of more frequent monitoring below the CD4 threshold, but this is a source-level ambiguity across versions, not proof that the empirical implementation was reversed.
7. **Resource cap:** arXiv v1 uses a strict (<\kappa) expression in an early formal definition and (\leq\kappa) in its optimizer. Both Research Square versions use (\leq\kappa). The 2021 journal uses (<\kappa) in an early formal definition but (\leq\kappa) in the later optimizer and applied algorithm (four or fewer measurements). This is an internal journal-text inconsistency, not a clean change in the implemented estimand.
8. **Randomized per-protocol example:** Rochon et al. (2016), CALERIE RCT, full source and source-linked audit inspected. The ITT treatment-policy contrast remains a conventional repeated-measures RCT analysis; the separate full-adherence per-protocol estimand has post-randomization treatment-confounder feedback and uses stabilized weights for continuous adherence plus separate early-discontinuation/censoring weights. Coffman et al. (2016) is the paired ITT negative control.

Detailed records:
- `docs/audits/2026-12-06-longitudinal-causal-method-source-audit.md`
- `docs/audits/2026-12-06-hernan-2000-zidovudine-survival-application-audit.md`
- `docs/audits/2026-12-06-cain-2011-appendix2-longitudinal-method-audit.md`
- `docs/audits/2026-12-06-cole-hudgens-2012-case-cohort-msm-audit.md`
- `docs/audits/2026-12-06-caniglia-preprint-version-comparison.md`
- `docs/audits/2026-12-06-caniglia-2019-2021-dynamic-msm-version-comparison.md`
- `docs/audits/2026-12-06-caniglia-journal-simulation-code-audit.md`
- `docs/audits/2026-12-06-hrp-longitudinal-method-gate-fit-audit.md`
- `docs/audits/2026-12-06-rct-per-protocol-longitudinal-causal-source-audit.md`

## Existing-work and HRP fit

Disposition: **ADAPT/COMPOSE + experiment**, not invent.

Established methods already cover MSM/IPTW, parametric g-formula, SNM/g-estimation, history-adjusted/dynamic MSMs, sequential trial emulation, clone-censor-weight, sequential positivity diagnostics and weight-truncation trade-offs.

Current HRP already covers broad study-method review, design capability, target-trial alignment and general causal discipline. It does not explicitly route the reader through the two-part treatment-confounder-feedback trigger, g-method selection, sequential positivity/weight diagnostics, or strategy-specific artificial censoring. The similarly named `LongitudinalCausalConstraintMap` is for an individual clinical history, not an epidemiological study-method audit.

The existing `StudyMethodAudit` action has thirteen broad evidence-linked domains and free-text findings. It can carry method-specific details; no new typed schema/domain or tool is presently justified.

The working candidate is one conditional subrule inside the existing `StudyMethodReliabilityGate`. It does not trigger for repeated measures alone, static exposure, descriptive trajectories, or randomized ITT/treatment-policy assignment where adherence is not the target. A randomized per-protocol/adherence estimand may trigger when post-randomization deviations are confounded by evolving prognosis. Initiation-only estimands do not automatically require discontinuation adjustment. Structural positivity failure is an identification problem, not a weight-truncation inconvenience. A per-person average resource cap is not a finite-capacity competition model.

Fit audit: `docs/audits/2026-12-06-hrp-longitudinal-method-gate-fit-audit.md`.

## Canonical benchmark v1 — prepared, not frozen or run

The only active pilot is the 20-case v1 packet:

- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl`
- Current model-input Git blob SHA: `a6029c42e954fa082a0cfbf45deb1d86fdf51c0b`
- Public README: `benchmarks/longitudinal-causal-method-gate/v1/README.md`
- Baseline runner: `benchmarks/longitudinal-causal-method-gate/v1/RUNNER-BASELINE.md`
- Candidate runner: `benchmarks/longitudinal-causal-method-gate/v1/RUNNER-CANDIDATE.md`
- Output receipt: `benchmarks/longitudinal-causal-method-gate/v1/RUN-RECEIPT-TEMPLATE.md`
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v1`, file `GRADER-KEY.json`, blob SHA `e226b6f48ef5c948c88e08192499c977ad83d16d`
- Private evaluation protocol: same branch, `EVALUATION-PROTOCOL.md`, blob SHA `ec920b4f7df7feabc06389cdcc323e44dc0c7c09`

Composition: 9 core causal-method/reporting defects, 1 source-version interpretation case, 6 adequate-method trigger controls, 4 no-trigger controls, and 1 no-trigger/ordinary-target-trial-only control. The model-facing JSONL has 20 unique IDs (LCM-01–LCM-20) and exposes only `case_id` and `case_text`; no labels or grader fields are present. The private key and evaluation protocol remain private. Trigger status and defect status are separate.

The packet remains DRAFT / NOT FROZEN. No model outputs or scores have been generated. Any case edit after observing outputs requires a new benchmark version and untouched holdout. The 11-, 18- and 22-case drafts are superseded and explicitly marked; do not mix them with v1.

## Paired-run boundary

The required comparison is two fresh isolated contexts using identical model/version, thinking effort, tool permissions and output schema:
- Arm A: unchanged Universal + HRP.
- Arm B: the same bytes plus only the working candidate subrule.

Both arms must have web, browser, repository, connector and file-search retrieval disabled; provide only the case-specific text and neutral instruction. Outputs must be frozen, condition labels masked, and an independent evaluator must grade them using the private key. The producing model must not grade itself.

The current connected tools expose GitHub, AskRigor research/audit actions and Railway cloud-agent status/model-list actions, but no callable cloud-agent task-launch action or other verified direct model-inference action for two isolated, identical-configuration runs. Railway's read-only model list includes ChatGPT and Anthropic options; that does not establish a zero-cost execution route. The zero-spend boundary remains active. Do not use paid model/API inference or claim a paired evaluation from self-review.

## Remaining work

1. Independently review the exact v1 case texts and private key; freeze the manifest and evaluation protocol only after this review.
2. Run both arms only through a verified zero-cost authorized surface with separate fresh contexts and exact output capture. If no such route is available, leave the pilot unrun and record that boundary.
3. Have an independent evaluator score frozen outputs with condition labels masked. Report core defect sensitivity, source-version interpretation accuracy, adequate-trigger precision, no-trigger specificity, false critical claims, added-work burden and interface failures separately.
4. If the pilot shows incremental benefit without over-triggering, prepare a minimal protocol edit on this branch and run exact-head GitHub Actions. Otherwise revise or reject the candidate; do not add a new tool/schema domain without evidence.

## Current stop boundary

The source audit and architecture-fit work are complete enough to define the pilot. The next decisive observation is the paired model output, but this session has no verified zero-cost launch route for two independent model contexts. Do not simulate that observation, self-grade, spend API credits or claim validation. Continue only if an authorized zero-cost paired-run surface becomes available or the owner supplies frozen outputs.


## Independent review of benchmark v1 — not frozen

A private review note is saved in owner-pages at research/askrigor-longitudinal-causal-benchmark-v1/INDEPENDENT-REVIEW-v1.md. It confirms the 20-case design is useful but identifies narrow case-adequacy refinements for LCM-03, LCM-07, LCM-15 and LCM-19. It also confirms the LCM-14 grace-period/time-zero case should trigger the conditional review while the ordinary target-trial audit owns alignment; LCM-17 remains target-trial-only; LCM-18 is a source-level ambiguity, not evidence of reversed empirical implementation.

**Hash reconciliation is currently blocking freeze:** the latest public model-input blob is a6029c42e954fa082a0cfbf45deb1d86fdf51c0b, the private grader-key blob is e226b6f48ef5c948c88e08192499c977ad83d16d, and the private evaluation-protocol blob is c042b47147570fc077e54ce6558765c75356edd4. The private protocol still embeds the previous model-input hash c46116aa09162d203b893c7b59874b4c0b72a4d9. The active task lock binds the current blob IDs, but the protocol body must be updated and all three artifacts re-read before freeze.

The private review also notes that LCM-03/07 should either explicitly include the assumptions/model specifications they are intended to test as adequate controls, or the grader should narrow its verdict to the specific clone/censor/weighting feature and mark other assumptions unassessable. LCM-15's method adequacy must be bounded to the average-use estimand; missing empirical weight diagnostics remain a reporting limitation. LCM-19 must distinguish ordinary MSMs for sustained histories from history-adjusted/dynamic MSMs that can represent adaptive rules.


## Manual zero-spend paired-run route prepared

A three-Temporary-Chat packet is saved privately at `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v1`, file `MANUAL-CHAT-EXECUTION-PACKET.md` (blob `b046cb515cd8599485b055963076c5338661dc42`). It provides exact prompts for:
1. unchanged HRP baseline arm;
2. candidate-subrule arm;
3. blinded independent grading arm.

No model/API spend is required. The owner must open three Temporary Chats and run the prompts because no connected tool can create and control isolated ChatGPT contexts. The packet specifies identical model/reasoning/tool configuration, no web or external retrieval, fresh contexts, exact output capture, anonymized grading and explicit stop conditions. It is prepared, not executed; no outputs or performance claims exist.

Current v1 composition: 21 cases = 9 core defects + 1 source-interpretation case + 6 adequate-trigger controls + 4 no-trigger controls + 1 target-trial-only control. This is exploratory only, not confirmatory validation. The benchmark remains not frozen until the case packet receives independent review and the exact model-input/key/protocol hashes are read back together.
