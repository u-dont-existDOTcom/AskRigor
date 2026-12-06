# Longitudinal causal-method gate — current state

**Last reconciled:** 2026-12-06T21:40:40.043Z  
**Task:** `askrigor-longitudinal-causal-method-gate-v1`  
**Status:** `OPEN — source review and benchmark prepared; paired evaluation not run`  
**Branch:** `chat/longitudinal-causal-method-gate-20261206`  
**Base:** `main` at `578cc6fd6c15e4b57419dccd81bcf850622a7f76`  
**Workspace:** GitHub only. No laptop filesystem, local worktree or local storage.

## Owner outcome

Determine whether a conditional extension to AskRigor's existing `StudyMethodReliabilityGate` improves detection and diagnosis of longitudinal causal-method problems without over-triggering, compared with unchanged HRP.

## Verified source and architecture work

1. **Robins, Hernán & Brumback (2000):** foundational MSM paper and its applied zidovudine survival example audited. The source distinguishes treatment-confounder feedback from ordinary time-updated regression.
2. **Cole et al. (2007):** complete viral-load application audit saved at `docs/audits/2026-12-06-cole-2007-viral-load-application-audit.md`. It reports IPTC weights 0.03–48 (1st/99th percentiles 0.19/4.03), four trimming levels, and best/worst dropout sensitivity (−1.91 to −2.30/−0.01). Left-censoring of the outcome is distinguished from right-censoring of follow-up.
3. **Cain et al. (2011):** main text and Appendix 2 narrative inspected. Appendix 2 demonstrates compatible strategy clones, six-month grace periods, strategy-specific artificial censoring and outcome attribution while copies remain compatible. Figure image remains uninspected; its text is not method-critical for the current gate.
4. **Cole et al. (2012) and Cole/Hudgens erratum:** parent case-cohort paper, Appendix 1 and simulation appendix audited. Case-cohort sampling weights are distinct from IPTC weights; the erratum corrects notation without changing results or simulations.
5. **Caniglia et al. (2019–2021):** arXiv v1, both Research Square versions, 2021 journal article and public simulation code inspected. The generic CD4 monitoring rule `N(t)=1{L(t-1)>x}` is retained in all inspected versions, while the application narrative describes more frequent monitoring below the CD4 threshold. The journal does not correct that generic rule; its two-time-point simulation uses a separate rule. The journal also has an internal strict/non-strict resource-cap notation inconsistency. The resource cap is an average per-person use constraint under no interference, not a finite-capacity allocation model. See `docs/audits/2026-12-06-caniglia-2019-2021-dynamic-msm-version-comparison.md`.
6. **Randomized trials:** Rochon et al. (2016) CALERIE full-adherence per-protocol MSM and Coffman et al. (2016) ITT contrast audited. Baseline randomization protects the ITT/treatment-policy effect, not automatically a hypothetical per-protocol effect after nonrandom adherence deviations. See `docs/audits/2026-12-06-rochon-2016-rct-adherence-msm-audit.md` and the paired Coffman source audit.

## HRP fit

- Current main baseline: HRP blob `977afe1941f5e973ec535a4a73b21b08bff01f9c`; study-method audit action blob `d6c7ee9aa72f987f112f8f9bc7492db250e61d1d`.
- Existing HRP already covers broad study-method reliability, target-trial alignment, time zero, estimands, confounding, censoring, evidence integrity and source/version checks.
- The existing MCP action has 13 broad audit domains and source-block-bound findings, but no dedicated structured longitudinal-causal diagnostic for sequential positivity, treatment-confounder feedback, cloning/artificial censoring, case-cohort sampling-weight interactions, or randomized per-protocol adherence.
- Candidate subrule is drafted in `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md`; HRP gap/fit evidence is in `docs/audits/2026-12-06-hrp-longitudinal-method-gate-fit-audit.md` and related coverage map.
- Trigger boundary: a causal claim about time-varying treatment/exposure or a dynamic strategy plus a relevant structure (treatment-confounder feedback, dynamic strategy emulation, or cloning/artificial censoring). Repeated measurements alone do not trigger. Randomized ITT/treatment-policy analyses do not trigger the per-protocol g-method subrule merely because discontinuation occurs; hypothetical per-protocol effects can trigger when time-varying adherence is confounded.

## Canonical benchmark v1 — prepared, not frozen or run

- Public inputs: `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl`
  - Git blob SHA: `a6029c42e954fa082a0cfbf45deb1d86fdf51c0b`
  - 21 unique JSONL records; each exposes only `case_id` and `case_text`.
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v1`, `GRADER-KEY.json`
  - Git blob SHA: `e226b6f48ef5c948c88e08192499c977ad83d16d`
- Private evaluation protocol: same private branch, `EVALUATION-PROTOCOL.md`
  - Git blob SHA: `2883e19af4c170874a1fd3b4c7667ac0d86de164`
- Case composition: 9 core causal-method defects; 1 source-version interpretation case (LCM-18, not a core method defect); 5 adequate/qualified trigger controls; 4 no-trigger controls; 1 target-trial-only control. Total 20; 15 specialized triggers and 5 nontriggers.
- The active lock binds these exact hashes. Re-fetch and compare them immediately before any evaluation. No model outputs or scores exist; the benchmark is not frozen.

## Execution boundary

No verified zero-cost route is available in this session for two isolated, identical-configuration model contexts with web, browser, repository, connector and file-search access disabled. The connected tools do not expose direct model inference or task launch. Paid model/API inference is prohibited by the task's zero-spend boundary; self-evaluation by the producing model is also prohibited. Therefore the paired baseline/candidate run has **not** been performed and no comparative result is claimed.

## Next work

1. Finish independent review of the exact 20 model-input cases, private grader key, source mappings and predeclared scoring thresholds; resolve any remaining case/key mismatch before freezing.
2. Reconfirm the exact three Git blob hashes and 20/20 case-ID match after that review.
3. Determine whether a genuinely zero-cost, isolated, same-model paired execution route exists. If none exists, preserve the prepared artifacts and report the exact capability boundary; do not substitute self-evaluation or paid inference.
4. Only if a valid paired run demonstrates incremental benefit, prepare a minimal candidate change and run exact-head GitHub Actions. No production HRP/Universal change, PR, merge or deployment is authorized now.

## Superseded artifacts

The preliminary 18-case and 22-case packets on owner-pages branches `research/longitudinal-causal-benchmark-20261206` and `research/longitudinal-causal-method-gate-v0.3`, and their public drafts under `docs/benchmarks/longitudinal-causal-method-gate-20261206/`, are superseded. Use only benchmark v1 above.



## Manual paired-run packet — owner action required

A zero-model-API-spend route is prepared using the owner's existing ChatGPT UI, but this chat cannot create or control separate Temporary Chats. The exact private packet is stored in owner-pages branch research/askrigor-longitudinal-causal-benchmark-v1 at research/askrigor-longitudinal-causal-benchmark-v1/MANUAL-CHAT-EXECUTION-PACKET.md (blob SHA 614e0989bf5f977afea6def206047dad2f65afcd).

The packet was read back and its batch-size wording specifies 21 cases in both arms. It gives the exact baseline prompt, candidate prompt, isolated Temporary Chat configuration, private blinded grading procedure, and stop conditions. It does not expose the grader key to either producing chat.

No model outputs have been generated. The minimum remaining owner action is to open two Temporary Chats, run baseline and candidate with the packet's exact artifacts/prompts, save both outputs unchanged, then open the third blinded grading chat. The packet is pinned to public model-input blob bf69ef4ee66a18d8a4084672bf600709b80a2c44, private grader-key blob b3600bd3494e658352a884f88f13ab1da5f5a356 and private protocol blob ec920b4f7df7feabc06389cdcc323e44dc0c7c09. All artifacts are in GitHub; no laptop or local storage is required.
