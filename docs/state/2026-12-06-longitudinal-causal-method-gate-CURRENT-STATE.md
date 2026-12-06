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

- Public model inputs: `benchmarks/longitudinal-causal-method-gate/v1/MODEL-INPUTS.jsonl`
  - Git blob SHA: `bf69ef4ee66a18d8a4084672bf600709b80a2c44`
  - 21 unique JSONL records; each exposes only `case_id` and `case_text`.
- Private grader key: `u-dont-existDOTcom/owner-pages`, branch `research/askrigor-longitudinal-causal-benchmark-v1`, `GRADER-KEY.json`
  - Git blob SHA: `b3600bd3494e658352a884f88f13ab1da5f5a356`
- Private evaluation protocol: same private branch, `EVALUATION-PROTOCOL.md`
  - Git blob SHA: `ec920b4f7df7feabc06389cdcc323e44dc0c7c09`
- Manual execution packet: same private branch, `MANUAL-CHAT-EXECUTION-PACKET.md`
  - Git blob SHA: `31c0507de6c860b083435b0eeb25f6b4a8f17b4f`
- Candidate subrule draft: `docs/state/2026-12-06-longitudinal-causal-method-gate-CANDIDATE-DRAFT.md`
  - Git blob SHA: `bde497ec11b2185bc2496d0565965ec6bc8dcc20`
- Composition: 9 core causal-method defects; 1 source-version interpretation case; 6 adequate-method trigger controls; 4 no-trigger controls; 1 target-trial-only control. Total 21; 16 specialized triggers and 5 nontriggers. Trigger status is distinct from defect status.
- LCM-18 preserves the source-version ambiguity: all inspected versions retain generic prior-visit (L(t-1)>x); the journal does not correct this to a current-visit below-threshold indicator. The separate two-time-point simulation is not the generic monitoring example.
- LCM-21 tests sequential trial/per-protocol emulation without evidence of treatment-confounder feedback; it should trigger the conditional review but not invent feedback.

The active task lock binds the exact current hashes above. The private evaluation protocol binds the model-input and grader-key hashes. Re-fetch and compare all hashes immediately before execution. The packet remains draft, not frozen, and not run. No model outputs or scores exist.

## Execution boundary and owner action

A zero-model-API-spend manual route is prepared using three separate ChatGPT Temporary Chats:
1. unchanged-HRP baseline;
2. candidate-HRP;
3. blinded grader, only after both outputs are frozen.

The exact prompts, artifact identities, model/reasoning matching requirements, no-web/no-connector constraints, private-key handling, output schema and stop conditions are in the private manual packet. This is owner-operated; this chat cannot create or control the separate Temporary Chats. No automated task-launch route is available. Do not self-evaluate, use paid inference or provider spend, or proceed if the UI cannot enforce identical model/reasoning/tool boundaries.

**Minimum owner action:** open the two producing Temporary Chats, attach the exact common artifacts specified in the packet, run both arms without cross-chat contamination, save both outputs unchanged, then open the third blinded grading chat. No laptop/local storage is needed; all artifacts are in GitHub.

## Next work

1. Owner executes the manual three-Temporary-Chat packet or identifies an authorized zero-cost route that preserves the same isolation.
2. Re-fetch the exact public input, candidate, private key and evaluation-protocol blobs immediately before execution.
3. Preserve outputs unchanged and freeze them before blinded grading.
4. Score only with the private grader key; keep interface failures separate from semantic errors.
5. Treat results as an exploratory pilot, not general validation. A larger untouched holdout is required before any efficacy claim.
6. No production HRP/Universal change, MCP schema change, PR, merge or deployment is authorized by this pilot.

## Superseded artifacts

The preliminary 18-case and 22-case packets on owner-pages branches `research/longitudinal-causal-benchmark-20261206` and `research/longitudinal-causal-method-gate-v0.3`, and their public drafts under `docs/benchmarks/longitudinal-causal-method-gate-20261206/`, are superseded. Use only benchmark v1 above.



## Manual paired-run packet — owner action required

A zero-model-API-spend route is prepared using the owner's existing ChatGPT UI, but this chat cannot create or control separate Temporary Chats. The exact private packet is stored in owner-pages branch research/askrigor-longitudinal-causal-benchmark-v1 at research/askrigor-longitudinal-causal-benchmark-v1/MANUAL-CHAT-EXECUTION-PACKET.md (blob SHA f2c18ba8ca22d372109632de4f18855811289384).

The packet was read back and its batch-size wording specifies 21 cases in both arms. It gives the exact baseline prompt, candidate prompt, isolated Temporary Chat configuration, private blinded grading procedure, and stop conditions. It does not expose the grader key to either producing chat.

No model outputs have been generated. The minimum remaining owner action is to open two Temporary Chats, run baseline and candidate with the packet's exact artifacts/prompts, save both outputs unchanged, then open the third blinded grading chat. The packet is pinned to public model-input blob bf69ef4ee66a18d8a4084672bf600709b80a2c44, private grader-key blob b3600bd3494e658352a884f88f13ab1da5f5a356 and private protocol blob ec920b4f7df7feabc06389cdcc323e44dc0c7c09. All artifacts are in GitHub; no laptop or local storage is required.


The manual execution packet now delegates output schema and per-case instructions to the canonical baseline/candidate runner files, avoiding a second divergent prompt schema. It is pinned to the latest candidate draft and 21-case model-input blob.
