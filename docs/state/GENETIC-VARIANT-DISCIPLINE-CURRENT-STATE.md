# Genetic variant discipline — current state

**Task ID:** `askrigor-genetic-variant-discipline-v1`

**Branch:** `chat/genetic-variant-discipline-20261205`

**Baseline:** `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
**Status:** `ACTIVE / IMPLEMENTATION_COMPLETE / FINAL_REVIEW / NO_DEPLOYMENT`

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

The branch extends the existing `GeneticVariantDiscipline` rule, adds stress cases and regression tests, and updates HRP to 20.6.55. No new genetics module is created. The full standalone design remains a research source, not a deployed service.

## Verification and remaining work

- The first unbounded full run at 439 workers produced 8,427 passed, 13 failed and 8 skipped: 12 failures were 10-second timeouts and one was the genuine parent-task-lock mismatch. The parent task record has since been restored; `tasks/ACTIVE-TASK.json` is unchanged, and the DNA task is isolated in `tasks/branch-locks/askrigor-genetic-variant-discipline-v1.json`.
- A later 439-worker pre-PR run, after task-state restoration, produced 8,429 passed, 11 failed and 8 skipped; inspection of all 11 failure blocks confirmed they were 10-second `TestTimeoutError`s under 439 workers, with no assertion failures.
- The task-state regression test `tests/external-evaluation-task.test.ts` was rerun after restoration: 4/4 passed.
- Full verification sequence with four Vitest workers and the default 10-second test timeout passed: `npm run typecheck`, `npm run test:run -- --maxWorkers=4`, and `npm run build`. Vitest: 436 files passed, 3 skipped; 8,440 tests passed, 0 failed. Test duration 329.36 seconds. `git diff --check` passed.
- A later repeat of the same four-worker suite had one 10-second `TestTimeoutError` in `tests/gemini-sign-in-server.test.ts` (8,439 passed, 1 timed out); it was not an assertion failure. The affected Gemini test file then passed independently, 18/18, in 21.46 seconds. The earlier full verification remains a clean pass; record this as a transient concurrent-load timeout, not as a code assertion defect.
- The genetic edit fixture reverses the current HRP 20.6.55 changes byte-for-byte to `origin/main` HRP 20.6.54, SHA-256 `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad`. Current HRP 20.6.55 SHA-256 is `71949e19df8197a2379d79b0048a96cfdf334288b9065841afce3dc708bc5c90`.
- Remaining: publish the reviewed branch and provide a GitHub handoff; no PR has been opened. AskRigor's deeper evidence tasks are not yet started: (1) direct clinical validation of AI variant classification, (2) audit of leading models for leakage, labels, variant-class/ancestry coverage, external validation and calibration, and (3) prospective impact on diagnostic yield, time to diagnosis, management and patient outcomes. Continue only after the owner chooses the research depth for those lanes.
- Continuation instruction: follow every step of AskRigor's protocol exactly and fix all problems it indicates. Preserve the main task lock, keep work on this branch, and do not merge or deploy while the parent task is active.
- No personal genome analysis, current-vendor benchmark, AI model benchmark or deployment. Do not merge while the main-branch exclusive task remains active; merge and deployment are unauthorized.

## Suspended competing sources

The main-branch active task lock remains unchanged. This branch is a separate task worktree; no main-branch task lock, other worktree, global roadmap or unrelated lesson/release queue is modified. Do not merge this branch while another main-branch exclusive task remains active.
