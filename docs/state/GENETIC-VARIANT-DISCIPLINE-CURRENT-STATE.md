# Genetic variant discipline — current state

**Task ID:** `askrigor-genetic-variant-discipline-v1`

**Branch:** `chat/genetic-variant-discipline-20261205`

**Baseline:** `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
**Status:** `ACTIVE / BENCHMARK_DEVELOPMENT / NO_DEPLOYMENT`

## Active task lock

Branch-local task lock: `tasks/branch-locks/askrigor-genetic-variant-discipline-v1.json`. Keep `tasks/ACTIVE-TASK.json` as the canonical main-branch lock for `askrigor-external-evaluation-contribution-v1`; never replace it from an isolated task worktree. Keep this work isolated and do not merge until the main-branch task releases its lock.

## Owner outcome

Continue the general DNA protocol review and improve AskRigor's conservative interpretation protocol. This is not a request to interpret the owner's personal genome.

## Completed

- Recovered the prior DNA protocol review and the standalone v0.2 design.
- Confirmed HRP already separates analytical validity from clinical validity/utility; the existing genetics rule is the correct integration point.
- Read Weedon et al. 2021 BMJ n214 to exhaustion and completed a source-linked method audit; recorded results and limitations in `docs/audits/2026-12-05-consumer-snp-array-accuracy-audit.md`.
- Reviewed ACMG/AMP 2015 and ClinGen 2025 material with access/read-depth limits preserved.
- Read the PRS-RS main article through PMC and extracted all 22 reporting items; reviewed ACMG 2023 clinical/laboratory points-to-consider tables.
- Read and method-audited eMERGE IV, the 2026 local-optimization biobank study, the Samoan lipid-score study, the Peruvian cardiometabolic cohort and the 2021 rare-variant Axiom QC paper.
- Completed the software/input/default matrix for platform array calling, called-genotype QC, normalization, annotation, imputation and PRS calculation; see `docs/audits/2026-12-05-genetic-analysis-software-matrix.md`.
- Recorded evidence, method audits and access limits in `docs/audits/2026-12-05-prs-reporting-and-clinical-validity-audit.md` and `docs/audits/2026-12-05-consumer-snp-array-accuracy-audit.md`.
- Read the 2018 DTC raw-genotype confirmation case series to exhaustion and passed its source-linked method audit; reviewed the 2023 patient-experience and 2021 genetic-counselor surveys at abstract level, and read the 2016 ACMG DTC position statement from the official PDF.
- Reviewed FDA's current DTC guidance and product-specific confirmation conditions. Read TRIPOD+AI, PROBAST+AI, DECIDE-AI and FUTURE-AI to exhaustion and passed guideline-development method audits; added scope-specific framework boundaries and a model-version/drift stress case to the existing genetics rule. See `docs/audits/2026-12-05-consumer-genetics-and-clinical-ai-validation-audit.md`.
- Remaining evidence gaps: full text of the 2023 patient-experience article and 2026 CNV/AI review if a public copy becomes available. No personal genome analysis, current-vendor benchmark, AI model benchmark or deployment.

## Current implementation

The branch extends the existing `GeneticVariantDiscipline` rule to HRP 20.6.56, adds exact variant-to-publication matching regressions, and now contains a development-only benchmark harness under `evaluation/genetic-variant-matching/`. No new genetics runtime module, personal-genome workflow, or clinical service is created. The benchmark's committed packets are synthetic and test the scorer only; no model inference or comparative-performance claim has yet been made.

## Historical verification before 7 December 2026

- The first unbounded full run at 439 workers produced 8,427 passed, 13 failed and 8 skipped: 12 failures were 10-second timeouts and one was the genuine parent-task-lock mismatch. The parent task record has since been restored; `tasks/ACTIVE-TASK.json` is unchanged, and the DNA task is isolated in `tasks/branch-locks/askrigor-genetic-variant-discipline-v1.json`.
- A later 439-worker pre-PR run, after task-state restoration, produced 8,429 passed, 11 failed and 8 skipped; inspection of all 11 failure blocks confirmed they were 10-second `TestTimeoutError`s under 439 workers, with no assertion failures.
- The task-state regression test `tests/external-evaluation-task.test.ts` was rerun after restoration: 4/4 passed.
- Full verification sequence with four Vitest workers and the default 10-second test timeout passed: `npm run typecheck`, `npm run test:run -- --maxWorkers=4`, and `npm run build`. Vitest: 436 files passed, 3 skipped; 8,440 tests passed, 0 failed. Test duration 329.36 seconds. `git diff --check` passed.
- A later repeat of the same four-worker suite had one 10-second `TestTimeoutError` in `tests/gemini-sign-in-server.test.ts` (8,439 passed, 1 timed out); it was not an assertion failure. The affected Gemini test file then passed independently, 18/18, in 21.46 seconds. The earlier full verification remains a clean pass; record this as a transient concurrent-load timeout, not as a code assertion defect.
- The genetic edit fixture reverses the current HRP 20.6.55 changes byte-for-byte to `origin/main` HRP 20.6.54, SHA-256 `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad`. Current HRP 20.6.55 SHA-256 is `71949e19df8197a2379d79b0048a96cfdf334288b9065841afce3dc708bc5c90`.
- These earlier full-suite passes applied to HRP 20.6.55 before the 7 December matching-gate and benchmark changes. They are historical and do not supersede the current verification record below.
- Continuation instruction: follow every step of AskRigor's protocol exactly and fix all problems it indicates. Preserve the main task lock, keep work on this branch, and do not merge or deploy while the parent task is active.
- No personal genome analysis, current-vendor performance benchmark, model comparison, or deployment has been performed. Do not merge while the main-branch exclusive task remains active; merge and deployment are unauthorized.

## Suspended competing sources

The main-branch active task lock remains unchanged. This branch is a separate task worktree; no main-branch task lock, other worktree, global roadmap or unrelated lesson/release queue is modified. Do not merge this branch while another main-branch exclusive task remains active.

## 6 December 2026 — evidence review continuation

The bounded evidence tasks are covered by the tracked consumer-genetics, clinical-AI-validation, and PRS/clinical-validity audits. A more detailed 6 December evidence review was prepared locally but is not included in this GitHub change.

- Full-text acquisition and 13-domain method audit completed for Weedon et al. (2021), the large paired SNP-chip/sequencing evaluation.
- Full-text acquisition and 13-domain method audit completed for Tandy-Connor et al. (2018), the clinical referral series. Its 40% non-confirmation figure is restricted to 43 referred variant findings; all authors were employees of the confirming laboratory, a direct conflict that materially downgrades the study.
- Full text acquired for the Blout Zawatsky et al. (2021) research-biobank study, and the ACMG/AMP 2015 and ClinGen SVI PVS1 and PS3/BS3 guidance.
- FDA pharmacogenetic-association and direct-to-consumer testing resources, and CPIC guidance, were included in the PGx review.
- PubMed/Europe PMC searches for array no-calls and DTC missing-genotype rates did not identify a representative vendor-wide estimate. The protocol consequence is explicit: no-call/missing/low-confidence means unknown, never negative.
- A limited ForumSignal sweep was attempted through YouTube scouting/community review and Reddit thread search. Forum material is qualitative only and is not used to estimate prevalence or analytical validity.
- The evidence review keeps array- and cohort-specific estimates separate; no universal DTC false-positive rate is claimed.
- The protocol's clinical boundary remains: confirm potentially pathogenic/actionable findings with a validated clinical assay before action; VUS is non-actionable; consumer PGx raw data must not independently trigger medication changes.

The targeted protocol test file was run under Node 24.18.0 with a time limit. Full GitHub-hosted checks were not run because this branch remains local and has not been pushed to a draft PR. No merge, deployment, release, or external communication was performed.

Still owner-gated: the separate deeper AI-model validation/calibration and prospective clinical-impact lanes. They should not be represented as completed by this bounded protocol/evidence review.

## 6 December 2026 — continued AI-assisted genetic interpretation evidence review

The tracked source audits remain the repository references; the expanded evidence review remains local and was not pushed.

Five additional full-text study-method audits were submitted and validated in this continuation: the 2026 Genome Biology benchmark of generative-AI variant summarization; the 2026 medRxiv PS4 evidence-extraction benchmark; the Precision Grounding submitted manuscript; the 2026 NEJM AI clinical reanalysis study; and the VUS.Life embedding classifier. The 2026 missense-calibration paper remains abstract-only. The final journal full text for Precision Grounding was not retrieved; the audit is of its submitted manuscript.

The strongest clinical-impact signal is the NEJM AI retrospective study: 18/376 new local diagnoses (4.8%), including seven rediscoveries; all returned diagnoses required expert adjudication and CLIA confirmation. There was no contemporary human-only comparator or prospective controlled evaluation.

The strongest task-specific evidence-extraction benchmark is the PS4 preprint: 281 publication-variant pairs, five reasoning models, 93.6–97.9% variant-detection accuracy and 73.0–91.1% exact PS4-count concordance. It is one ACMG criterion, not full classification. The preprint contains a numerical inconsistency: 22/28 negative controls is 78.57%, not its printed 75.56%; the supplement remains unread.

A new literature-matching failure mode was identified in the Genome Biology benchmark: an EGFR A289V summary cited A289D literature. This supports a proposed explicit exact-variant-to-publication matching gate with fail-closed abstention. The current HRP GeneticVariantDiscipline rule already covers genotype-call identity, provenance, external validation and human review, but does not explicitly require this literature evidence-matching gate. This is an owner decision, not implemented.

VUS.Life is an embedding/k-NN classifier, not a generative LLM. Its strong leave-one-out MCC did not transport uniformly to held-out ClinGen sets; the authors also filed a patent directly related to the method despite declaring no competing interests. The missense-calibration paper's abstract suggests REVEL, AlphaMissense and PrimateAI-3D can be complementary under gene-specific PP3/BP4 rules, but full methods and calibration remain unverified.

Community evidence remains anecdotal: Reddit threads describe AI disagreement, VUS uncertainty and raw-DNA interpretation risks; no prevalence estimate is made. YouTube comment retrieval was incomplete.

Next: complete the AskRigor final research check; retrieve the PS4 and NEJM AI supplements and final Precision Grounding paper if accessible; then ask the owner whether to add the exact-variant-to-publication matching and abstention requirement to the existing HRP rule. Do not modify runtime protocol wording without owner approval.\n
## 7 December 2026 — implementation continuation

The owner explicitly authorized implementation of the exact variant-to-publication evidence-matching gate identified in the 6 December AI-assisted genetic interpretation review. HRP was advanced to 20.6.56 (revision date 2026-12-07) by extending the existing `GeneticVariantDiscipline` rule; no parallel genetics module or DNA parser was added.

The new gate requires normalized variant identity matching between the target and the publication's tested variant, records the match state, rejects evidence from a different substitution/transcript/nearby position as variant-specific support, preserves correctly scoped gene-level context, and abstains from evidence-dependent ACMG/AMP application when identity is unresolved. Three stress cases cover same-gene/different-substitution, deterministic normalized equivalence, and unresolved identity.

The canonical HRP SHA-256 is `5d57f465e43fc142128b8e446e1c7695cac09c63a10b5907adf87c735eae0b29`. Focused protocol/replay and preservation tests passed: 7 files, 92 tests. `npm run typecheck` and `npm run build` passed. The full suite was attempted but is not green: four unrelated/historical integration tests remain failing (`finalize-debug-report`, `release-packet`, `action-http` malformed raw-target handling, and the older question-109 HRP replay chain). The bounded-protocol-page test was updated for the new manifest and passes separately. Do not claim a full-suite pass. Implementation commit `4ce98b250072f2d9b8e43ed910d6ae26eea7b07b` was pushed to `chat/genetic-variant-discipline-20261205`. No merge or deployment is authorized. The branch remains isolated; no merge or deployment is authorized.

## 7 December 2026 — benchmark development continuation

The next objective is to test whether the new HRP safeguard actually changes model behaviour relative to ordinary AI, not to expand the global remedy atlas or add a new genetics runtime. Existing work was inspected and reused rather than rebuilt:

- ClawBench provides a constraint-gradient benchmark architecture and separates model reasoning from deterministic execution; its public task focus is variant classification and variant calling, not variant-to-publication attribution.
- AcmGENTIC / *Large Language Models for Variant-Centric Functional Evidence Mining* provides variant normalization and full-paper PS3/BS3 extraction, but its matching outcomes are not independently scored as a pair-level precision/recall task. It conflates identity relation with `single-variant-study` inference in its match labels.
- AskRigor's own MAST paired-condition helper and benchmark-governance manifest provide the hash-bound paired-run and immutable-manifest pattern. The epistemic-verifier A/B work provides the crucial separation between semantic source-to-state translation errors and deterministic gate errors.

Implemented under `evaluation/genetic-variant-matching/`:

- A strict model-output schema that prohibits a final ACMG/AMP classification in this matching task.
- Separate identity statuses and evidence relationships, so an exact mention is not automatically a directly tested variant and pooled results are not treated as separable evidence.
- A deterministic identity gate that requires a trusted normalization receipt, source-span linkage, and exact canonical-allele agreement. It blocks same-gene/different-substitution and unresolved-identity errors.
- A separate score for model-only false attribution and false attribution that survives the deterministic identity gate. The gate cannot validate whether a paper only mentions the variant or whether pooled results are attributable; those remain semantic-review tasks.
- A fresh-session independent representation-review work package, strict review schema, and receipt validator. It verifies source/assessment hashes, reviewer independence, source-span IDs, JSON Pointers, and all required semantic dimensions. It is an audit of source-to-state fidelity, not a substitute for expert gold labels.
- Seven synthetic DEVELOPMENT cases and eighteen focused regression tests. The packets and gold key are separate. These fixtures validate the contract only; they are not biomedical evidence or model-performance data.
- A paired `BARE` versus `ASKRIGOR_GENETICS_RULE` condition builder that binds the exact HRP 20.6.56 rule and hashes shared settings. It hard-refuses nonzero spend.
- A local Ollama adapter and preflight. A first attempt to load the local 27B model caused substantial memory/swap pressure and produced no model response; it was stopped to avoid burdening the owner's machine. No inference or comparison result was generated. The runner now defaults to a one-case smoke test and supports explicit case limits.

**Current verification:** the focused benchmark regression suite passes. Earlier focused protocol/preservation tests passed 92/92; typecheck and build passed after HRP 20.6.56. The full repository suite was attempted and was not green: four unrelated/historical integration test failures remain (finalization debug-report vocabulary, release-packet historical acceptance evidence, Action HTTP malformed raw-target handling, and the older question-109 HRP replay chain). The bounded protocol-page test passes independently. No full-suite pass is claimed.

**Not yet done:** no model inference has been run; no real publication pairs or expert gold labels have been added; no independent semantic representation review has been wired into this benchmark; no clinical classification or clinical-utility test has been run. The next safe step is either a one-case local smoke run on a smaller model / adequately provisioned host or an owner-approved subscription-CLI run, followed by construction of a real-source, independently adjudicated, publication- and gene-disjoint set. The real validation set must remain hidden from model prompts.

The lesson queue was checked at session start: status available; no unrecorded lesson-lane or pull items were reported.
