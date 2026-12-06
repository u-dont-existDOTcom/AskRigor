# Longitudinal causal-method gate — current state

## Task identity

- Task ID: `askrigor-longitudinal-causal-method-gate-v1`
- Status: `INCOMPLETE — source audit and candidate fit assessment complete; 21-case pilot prepared, owner-operated paired run pending`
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
- Do not mix active benchmark v1 with superseded 9-, 18-, 20- or 22-case drafts.

## Verified source audit

1. **Robins, Hernán & Brumback (2000)**, theoretical MSM paper, DOI `10.1097/00001648-200009000-00011`, and the distinct applied zidovudine survival paper, DOI ending `00012`, were separately identified and inspected. The theoretical paper establishes the two-part treatment-confounder-feedback condition: a time-varying covariate predicts later treatment and outcome, and prior treatment can affect that covariate. It explains why conventional adjustment may be biased and presents MSM/IPTW and structural nested models/g-estimation with their assumptions.
2. **Cole et al. (2007)**, left-censored repeated HIV RNA outcome, DOI `10.1093/aje/kwm047`, PMID `17478436`, full article inspected through discussion, limitations and robust-variance appendix. It reports 918 participants, 7,258 semiannual person-visits, stabilized treatment/censoring weight distributions, percentile diagnostics, truncation sensitivity and dropout sensitivity. The publisher PDF endpoint was access-restricted; the complete article was inspected via a full-text mirror.
3. **Cain et al. (2011)**, dynamic ART initiation, DOI `10.7326/0003-4819-154-8-201104190-00001`, main article and Appendix 2 narrative inspected in the PMC-indexed author manuscript. The Appendix 2 figure image remains uninspected; the narrative, formulas and tables provide the operational clone/censor/weight details used in the audit. The paper distinguishes the 20,971 eligible cohort, 8,392 later outcome subset, six-month grace period, strategy-specific copies/artificial censoring, original-cohort weight fitting, separate pre/post-threshold models, truncation and initiation-only estimand.
4. **Cole et al. (2012)** case-cohort parent and Appendices 1–2 inspected. The Cole/Hudgens erratum is a notation correction and explicitly states no consequences for results or simulations. Case-cohort sampling weights are distinct from treatment/censoring weights.
5. **Caniglia et al. (2019–2021)**: four records were kept distinct and inspected—arXiv:1903.06488v1; Research Square DOI `10.21203/rs.2.17008/v1` (8 Nov 2019); Research Square DOI `10.21203/rs.2.18323/v1` (6 Dec 2019); and 2021 journal article DOI `10.1002/sim.9107`. The journal adds a stochastic-strategy weighting extension, g-formula comparison, a 25,000-subject illustrative simulation, expanded resource/stock-out context and fuller application reporting (47,635 eligible people; 1,476,685 strategy copies). The author-associated public R simulation repository and its README/`rc_sim.R` were inspected.
6. **Caniglia generic strategy-rule ambiguity:** all inspected versions retain the generic prior-visit indicator (N_t=1\{L_{t-1}>x\}). The 2021 journal does not replace it with a current-visit below-threshold rule. Its simulation has a separate two-time-point strategy rule. The generic expression appears inconsistent with the applied narrative of more frequent monitoring below the CD4 threshold, but this is a source-level ambiguity across versions, not proof that the empirical implementation was reversed.
7. **Resource cap:** arXiv v1 uses a strict (<\kappa) expression in an early formal definition and (\leq\kappa) in its optimizer. Both Research Square versions use (\leq\kappa). The 2021 journal uses (<\kappa) in an early formal definition but (\leq\kappa) in the later optimizer and applied algorithm (four or fewer measurements). This is an internal journal-text inconsistency, not a clean change in the implemented estimand.
8. **Randomized trials:** Rochon et al. (2016) CALERIE full-adherence per-protocol MSM and Coffman et al. (2016) ITT contrast audited. Baseline randomization protects the ITT/treatment-policy effect, not automatically a hypothetical per-protocol effect after nonrandom adherence deviations.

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

- Public inputs: `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl`
  - Git blob SHA: `bf69ef4ee66a18d8a4084672bf600709b80a2c44`
  - 21 unique JSONL records (LCM-01–LCM-21); each exposes only `case_id` and `case_text`.
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v1`, `GRADER-KEY.json`
  - Git blob SHA: `b3600bd3494e658352a884f88f13ab1da5f5a356`
- Private evaluation protocol: same branch, `EVALUATION-PROTOCOL.md`
  - Git blob SHA: `ec920b4f7df7feabc06389cdcc323e44dc0c7c09`
- Candidate rule: public AskRigor branch `chat/longitudinal-causal-method-gate-20261206`, `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md`, blob `483d062d8fd875f8792fca89e6d9b4aeac32d420`.
- Private manual execution packet: owner-pages branch `research/askrigor-longitudinal-causal-benchmark-v1`, `MANUAL-CHAT-EXECUTION-PACKET.md`
  - Git blob SHA: `b35e1c2d4a96c757e1f10357fa3181d048063864`.
- Composition: 9 core causal-method/reporting defects; 1 source-version interpretation case; 6 adequate/qualified longitudinal-method cases; 4 no-trigger cases; 1 ordinary-target-trial-only case. Total 21; 16 specialized triggers and 5 nontriggers. Trigger status and defect status are separate.
- The 9-, 18-, 20- and 22-case drafts are superseded. Use only this v1 packet and its matching private key/protocol.

## Paired-run boundary

The manual packet specifies three separate Temporary Chats: baseline HRP, candidate HRP plus only the conditional subrule, and a blinded independent grader. Both producing chats must use the same model/version/reasoning configuration, exact case order and output schema, with web, browser, repository, connector and file-search access disabled. The private grader key must not be exposed to either producing chat.

This is a manual owner-operated route using the owner's existing ChatGPT UI. This session cannot create or control separate Temporary Chats. The connected tools expose GitHub, AskRigor research/audit actions and Railway cloud-agent status/model-list actions, but no callable task-launch action for isolated model execution. No model outputs or scores have been generated. No paid model/API inference or provider spend is authorized; do not self-grade.

## Remaining work

1. Owner runs the two producing arms in separate Temporary Chats using the private manual execution packet and saves both outputs unchanged to GitHub.
2. Owner opens the third blinded grading chat as instructed; grader uses the private key only after both outputs are frozen.
3. Reconcile any interface failures separately from semantic misses; report core defect sensitivity, source-version interpretation, adequate-trigger precision, no-trigger specificity, false critical claims and added-work burden separately.
4. If the pilot shows incremental benefit without over-triggering, prepare a minimal protocol edit and run exact-head GitHub Actions. Otherwise revise or reject the candidate. No production protocol change, PR, merge or deployment is authorized now.

## Superseded artifacts

The preliminary 18-case private key on owner-pages branch `research/longitudinal-causal-benchmark-20261206`, the 22-case v0.3 draft, and earlier public 9-/20-case packets are superseded. Their files explicitly say so. The only active benchmark is the 21-case v1 packet above.


The candidate arm is now pinned to the isolated subrule `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-RULE.md` (blob `483d062d8fd875f8792fca89e6d9b4aeac32d420`), not the longer explanatory candidate draft. The manual packet's prompts now define the exact JSON output schema directly and require external retrieval tools to be disabled; the superseded runner prompts are not to be attached.


The manual packet was repaired to use the compact standalone CANDIDATE-RULE and the explicit JSON output schema; it no longer points at superseded generic runner files or the longer research draft. It now gives the exact baseline, candidate and blinded-grader instructions for 21 cases. The packet hash is b35e1c2d4a96c757e1f10357fa3181d048063864 and the active lock binds it.
