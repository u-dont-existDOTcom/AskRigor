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

The branch extends the existing `GeneticVariantDiscipline` rule to HRP 20.6.57, adds exact variant-to-publication matching regressions, and now contains a development-only benchmark harness under `evaluation/genetic-variant-matching/`. No new genetics runtime module, personal-genome workflow, or clinical service is created. The benchmark's committed packets are synthetic and test the scorer only; no model inference or comparative-performance claim has yet been made.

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

The bounded evidence tasks are covered by the tracked consumer-genetics, clinical-AI-validation, and PRS/clinical-validity audits. A more detailed 6 December evidence review was prepared locally at the time and is now included in `docs/audits/2026-12-06-genetic-variant-discipline-evidence-review.md`.

- Full-text acquisition and 13-domain method audit completed for Weedon et al. (2021), the large paired SNP-chip/sequencing evaluation.
- Full-text acquisition and 13-domain method audit completed for Tandy-Connor et al. (2018), the clinical referral series. Its 40% non-confirmation figure is restricted to 43 referred variant findings; all authors were employees of the confirming laboratory, a direct conflict that materially downgrades the study.
- Full text acquired for the Blout Zawatsky et al. (2021) research-biobank study, and the ACMG/AMP 2015 and ClinGen SVI PVS1 and PS3/BS3 guidance.
- FDA pharmacogenetic-association and direct-to-consumer testing resources, and CPIC guidance, were included in the PGx review.
- PubMed/Europe PMC searches for array no-calls and DTC missing-genotype rates did not identify a representative vendor-wide estimate. The protocol consequence is explicit: no-call/missing/low-confidence means unknown, never negative.
- A limited ForumSignal sweep was attempted through YouTube scouting/community review and Reddit thread search. Forum material is qualitative only and is not used to estimate prevalence or analytical validity.
- The evidence review keeps array- and cohort-specific estimates separate; no universal DTC false-positive rate is claimed.
- The protocol's clinical boundary remains: confirm potentially pathogenic/actionable findings with a validated clinical assay before action; VUS is non-actionable; consumer PGx raw data must not independently trigger medication changes.

The targeted protocol test file was run under Node 24.18.0 with a time limit. At the time of this 6 December checkpoint the branch was local and no draft PR had been opened. No merge, deployment, release, or external communication was performed.

Still owner-gated: the separate deeper AI-model validation/calibration and prospective clinical-impact lanes. They should not be represented as completed by this bounded protocol/evidence review.

## 6 December 2026 — continued AI-assisted genetic interpretation evidence review

The tracked source audits remain the repository references; the expanded evidence review is now published at `docs/audits/2026-12-06-genetic-variant-discipline-evidence-review.md`.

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

- A strict v0.2 model-output schema that prohibits a final ACMG/AMP classification and separates identity, source relationship, evidence modality, result attribution, and target-specific attribution permission.
- Separate identity statuses and evidence relationships, so an exact mention is not automatically a directly tested variant and pooled results are not treated as separable evidence.
- A deterministic identity gate that requires a trusted normalization receipt, source-span linkage, and exact canonical-allele agreement. It blocks same-gene/different-substitution and unresolved-identity errors.
- A separate score for model-only false attribution and false attribution that survives the deterministic identity gate. The gate cannot validate whether a paper only mentions the variant or whether pooled results are attributable; those remain semantic-review tasks.
- A fresh-session v0.2 independent representation-review work package, strict review schema, and receipt validator. It verifies source/assessment hashes, reviewer independence, source-span IDs, JSON Pointers, and all nine semantic dimensions, including separate source-relationship and evidence-modality checks. It is an audit of source-to-state fidelity, not a substitute for expert gold labels.
- Nine synthetic DEVELOPMENT cases and twenty-three focused TypeScript regression tests. The packets and gold key are separate. These fixtures validate the contract only; they are not biomedical evidence or model-performance data. Python unit tests cover the ERepo extractor and label-stripped intake generator.
- A paired `BARE` versus `ASKRIGOR_GENETICS_RULE` condition builder that binds the exact HRP 20.6.57 rule and hashes shared settings. It hard-refuses nonzero spend.
- A local Ollama adapter and preflight. A first attempt to load the local 27B model caused substantial memory/swap pressure and produced no model response; it was stopped to avoid burdening the owner's machine. No inference or comparison result was generated. The runner now defaults to a one-case smoke test and supports explicit case limits.

**Final verification, 7 December 2026:** On repository-pinned Node 24.18.0, `npm run typecheck` passed; the full Vitest suite with `--maxWorkers=4` passed 437 test files with three skipped, 8,463 tests passed and eight skipped; and `npm run build` passed. The unbounded default-concurrency `npm run verify` had one Gemini HTTP test timeout under full-suite load; that file passed in isolation, and the bounded four-worker full suite passed without failures. Python unit tests passed 32/32, repository compliance audit passed with no findings, `git diff --check` passed, and the nine-case local Ollama preflight passed with a zero-dollar ceiling. No model inference was run.

**Not yet done:** no model inference has been run; no real publication pair has been independently adjudicated; no reviewer has been assigned; no clinical classification or clinical-utility test has been run. The review prompt, package schema, submission schema, deterministic receipt validator, ERepo candidate index, and local 120-case label-stripped pilot payload exist, but no real-source review result exists. Next: check access/licenses and supplements for the pilot, assign two independent qualified reviewers plus a third adjudicator, capture upstream-curation/model-exposure attestations, and preserve the admin mapping outside reviewer access. Because CAIDs and PMIDs are public and the source index is public, the current intake is not secure blinding; it is DEVELOPMENT/DISCOVERY only. A truly independent validation set must be sampled separately from ERepo and kept hidden from model development.

The lesson queue status was checked at 2026-12-07T22:48:41Z: available; 95 open candidates, 26 needing review, 22 accepted but not incorporated, 58 incorporated or closed, and four deletion-eligible. Both lane and lane-pull status were available with zero unrecorded items. No lesson-queue mutation was made.

## 7 December 2026 — real-source gold-set construction

A prior-work scan found that variant-to-publication matching is already an active benchmark area. The objective is therefore an independent adjudication extension and paired AskRigor evaluation, not a claim to have invented the task.

- AutoPM3 / PM3-Bench (Bioinformatics 2025; DOI 10.1093/bioinformatics/btaf382; PMCID PMC12263107) provides 1,027 ClinGen-derived variant–publication pairs, with a published 195-pair evaluation partition. The repository data file at pinned commit `44d2fd1ac400460d291d923d1e7bf2d446398b3f` has 1,027 rows; its `eval` partition has 195 rows, 100 unique PMIDs, 155 CAIDs, and no duplicate CAID–PMID pairs. A metadata-only candidate index was generated at `evaluation/genetic-variant-matching/source-pools/pm3-bench-candidate-index-v0.1.0.json`; it excludes raw comments, patient counts, in-trans variants, and source article text. This public evaluation partition is DEVELOPMENT/replication only, not held-out validation.
- VarLitBench (OpenReview K6a9oPleRc, 2026) is the closest PS3/BS3 prior work: 463 ClinGen variants, normalized synonym sets, and `matched` / `heuristic` / `single_variant_study` / `unsuccessful` statuses, with `not clear` abstention. These statuses are model-produced, not independently adjudicated pair-level gold. The paper identifies curator-rationale uncertainty and recommends multi-annotator/adjudicated references. Its heuristic and single-variant-study states must not pass the deterministic identity gate without explicit equivalence proof.
- CIViC-Fact (2026-06-09) is complementary claim-to-source-span verification, not general germline variant identity. It inherits per-article licenses; the full build's most restrictive license is CC BY-NC-SA, so it is not an unrestricted commercial dataset.
- ClinGen ERepo API was verified directly. A versioned record for CA114363 includes the exact variant, a PM3 `CriterionAssessment`, and a `traceableAuthorStatement` PMID link. This provides a strong future candidate generator, but the curator comment and classification are not independent gold for source interpretation. Full extraction of a fresh criterion-specific ERepo pool has not yet been performed.

The real-source adjudication protocol is documented in `evaluation/genetic-variant-matching/real-source-adjudication-protocol-v0.1.0.md`. The benchmark schema and scorer have now been upgraded to v0.2.0, separating identity status, source relationship, evidence modality, result attribution, and target-specific attribution permission. The independent-review schema also separates source relationship from evidence modality across nine review dimensions. This resolves the v0.1 conflation of PM3 clinical observations/segregation with PS3/BS3 functional experiments. Real model inference remains gated on expert gold labels and per-source license checks.

**Current state:** 195 unadjudicated PM3-Bench development pairs and 2,315 unadjudicated ERepo PS3/BS3 citation candidates indexed; zero real gold labels; zero real-source model runs; no held-out validation set. The benchmark and review schemas are v0.2.0. Final pinned-Node-24 verification passed: 437 Vitest files passed, three skipped; 8,463 tests passed, eight skipped; build passed; Python tests 32/32; compliance audit clean; nine-case local preflight passed at USD 0. The 120-case label-stripped pilot is stored locally with the admin map separate, but no reviewers are assigned and source access/license checks are incomplete. Two independent qualified reviewers plus third-party adjudication are required before calling any real-source labels gold. Source article text is not committed; each article's access and license must be checked individually.

## 7 December 2026 — HRP 20.6.57 evidence-modality clarification

A final inspection of the 20.6.56 wording found that "the publication's tested variant" could be read too narrowly and exclude legitimate PM3 clinical observations or segregation/phase reports. HRP 20.6.57 now distinguishes the source relationship (functional experiment, clinical observation, segregation/phase, mention-only, other variant, gene-level, pooled, unresolved), evidence modality, and result attribution. A clinical observation or segregation finding may be target-specific but is not a functional assay and cannot be promoted to PS3/BS3. Heuristic or single-variant-study matching is a retrieval lead only; pooled results are not target-specific unless separately attributable. Five new regression cases cover these distinctions.

**Current HRP:** `20.6.57` (revision date 2026-12-07), SHA-256 `22a532f1aebfa1dff19c702dfdbe1ad8fcc687bb216003b873d50a1dfd5f6142`. The historical 20.6.56 revision and its undo fixture are preserved. `tests/helpers/undo-genetic-variant-discipline.ts` now reverses both 20.6.57 and 20.6.56 in sequence to reconstruct the original 20.6.54 baseline for core-preservation tests.

## 7 December 2026 — ClinGen ERepo source-pool construction

A fresh ERepo extraction was completed for criterion-linked PS3/BS3 source leads. The live summary API returned 14,054 interpretation records (13,993 distinct CAIDs; 14,003 CAID-condition pairs; 48 rows without CAID) across 29 pages. The candidate selector found 2,127 records with PS3 or BS3 in `metCodes`; three lacked CAIDs, leaving 2,124 SEPIO fetch candidates. 2,123 SEPIO records were retrieved; one record returned HTTP 400 on both classification and interpretation endpoints. The retrieved records contained 1,813 PS3-Met and 310 BS3-Met assessments. The resulting metadata-only index contains 2,315 citation-linked pairs (2,011 PS3; 304 BS3), 1,159 distinct PMIDs, four DOIs and 1,703 CAIDs. 418 records had no citation attached to the relevant criterion evidence item. The exact summary-page manifest hash is `7734d17bc1ea196ec9b12cf98f80d7270fc603e80fb418e6a9eaa7b1062188d`.

The extractor distinguishes 1,092 `traceable_author_statement` references from 1,382 curator-comment PMID references and six curator-comment DOI references. It preserves source item IDs/paths, record/page SHA-256 hashes and comment hashes, but copies no raw comments, summary-description text, patient-level content or article text. ClinGen curated content is CC0 1.0 under its official Terms of Use (attribution/access date requested); linked journal article rights remain separate. ERepo's JSON-LD response identifies `Evidence Repository.Beta-1 (Unofficial)` and describes the schema as an unfinished prototype. The index is marked `PARTIAL_SOURCE_RECORD_ACCESS` because of the missing CAIDs and one failed SEPIO record.

A 120-case deterministic pilot intake was generated locally: 60 PS3 and 60 BS3 candidates, one candidate per distinct PMID. The reviewer payload uses opaque IDs and omits criterion/outcome labels, while the admin mapping is stored outside the payload. It is not secure blinding because the source identifiers and source pool are public; reviewers must attest whether they consulted prior curation or model outputs. No reviewer has been assigned, no primary-paper license/access review is complete, and zero real gold labels have been assigned. The pilot is DEVELOPMENT/DISCOVERY only, not validation.

## Current HRP 20.6.57 state

HRP 20.6.57 SHA-256: `22a532f1aebfa1dff19c702dfdbe1ad8fcc687bb216003b873d50a1dfd5f6142`. It distinguishes exact identity from source relationship, evidence modality and result attribution; clinical observations and segregation/phase evidence may be target-specific but are not functional assays or PS3/BS3. Historical replay reverses both the 20.6.57 and 20.6.56 edits to the original 20.6.54 baseline.


## 7 December 2026 — final pinned-runtime verification and handoff readiness

The final completion gate passed on Node 24.18.0 using four Vitest workers to avoid the one 10-second Gemini HTTP timeout observed only under the default full-suite concurrency. `npm run typecheck` passed; `npm run test:run -- --maxWorkers=4` passed 437 files with three skipped (8,463 tests passed, eight skipped); `npm run build` passed. Python unit tests passed 32/32; the UDA repository compliance audit returned no findings; `git diff --check` passed; and the local Ollama preflight verified all nine synthetic cases at a maximum spend of USD 0. No inference was run. The default-concurrency `npm run verify` did not pass cleanly because of the single Gemini timeout; the bounded full sequence is the verified result and should be reported as such.

The root README and generated debug-report vocabulary were refreshed to HRP 20.6.57. All current-manifest test expectations were updated while preserving historical version fixtures. The 120-case reviewer payload and admin-only mapping were regenerated against the final ERepo index hash and stored separately outside the repository in a private owner-only directory (directory mode 0700; files mode 0600). The exact local path is not committed. The payload remains non-securely blinded because public CAIDs/PMIDs can be reverse-searched. No gold labels or reviewer assignments exist.

The lesson queue was checked at 2026-12-07T22:48:41Z: 95 open candidates, 26 needing review, 22 accepted but not incorporated, 58 incorporated or closed, four deletion-eligible, and zero unrecorded lane or lane-pull items. No queue changes were made.

The remaining engineering action is review the final diff, commit and push `chat/genetic-variant-discipline-20261205`, then provide a GitHub handoff. The branch remains unmerged and undeployed under the active main-branch task lock. The next scientific action is per-article rights/access/supplement screening and independent human adjudication, not model inference.
