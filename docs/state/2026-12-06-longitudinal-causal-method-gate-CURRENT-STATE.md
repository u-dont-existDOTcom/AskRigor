# Longitudinal causal-method gate — current state

- Task: `askrigor-longitudinal-causal-method-gate-v1`
- Status: `INCOMPLETE`
- Branch: `chat/longitudinal-causal-method-gate-20261206`
- Base commit: `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
- Plan: `docs/superpowers/plans/2026-12-06-longitudinal-causal-method-gate.md`
- Active lock: `tasks/ACTIVE-TASK.json`
- Workspace rule: GitHub only; do not access laptop storage or local worktrees.

## Owner outcome

Determine whether a conditional longitudinal causal-method gate improves detection and diagnosis without over-triggering compared with unchanged HRP.

## Verified progress

- Confirmed the prior local branch name is absent from GitHub. This branch was created from current `main`; no claim is made that local-only work was recovered.
- Read AskRigor's root instructions, project inheritance, documentation index, design decisions, active-task lock, and canonical HRP/Universal sources.
- Confirmed current `StudyMethodReliabilityGate` already includes a broad source/method audit and that existing HRP includes target-trial, time-zero, design-capability and causal-inference controls.
- Identified the existing source-bound audit implementation in `apps/research-mcp/src/actions/study-method-audit.ts`.
- Scholarly discovery surfaced established g-methods, MSM-IPTW, g-computation, g-estimation, sequential trials, positivity diagnostics, and target-trial/immortal-time literature.
- Verified the identity of Robins, Hernán & Brumback (2000); Cole & Hernán (2008); Cain et al. (2010); Young et al. (2011); Caniglia et al. (2021); and the Cole/Hudgens (2012) erratum. The original shorthand “Cole 2007” and “Cain 2011 including Appendix 2” remain unresolved as exact requested source identities.
- No full-text audit has yet been admitted. Europe PMC acquisition previously timed out and candidate URLs were rejected for identity mismatch; that technical failure is not evidence about the papers.

## Not done

1. Resolve the intended “Cole 2007” and “Cain 2011 / Appendix 2” references from the original task/source citation trail.
2. Acquire complete full texts and supplements; audit methods, tables, appendices, and the Cole/Hudgens erratum.
3. Complete prior-work map and identify the specific behavior not already covered by HRP.
4. Reproduce and fix Gemini fixture/configuration, Reddit synthetic SSH, and parallel HTTP test failures.
5. Build source-grounded positive/negative fixtures, freeze the manifest and thresholds, and run paired comparison against unchanged HRP.
6. Run exact-head GitHub Actions; prepare a draft PR only if all gates pass.

## Boundaries

No production HRP/Universal changes, no paid model/API inference, no merge, no PR, and no laptop/local storage. The current branch is a planning/research checkpoint only. No code has been changed.
