# AskRigor current state — account ceilings and caller-owned CLI execution

**Active task:** `askrigor-account-ceilings-local-cli-v1`  
**Branch:** `task/askrigor-account-ceilings-local-cli-20261207`  
**Exact baseline:** `578cc6fd6c15e4b57419dccd81bcf850622a7f76`  
**Updated:** 2026-12-07T01:05:58.347Z

## Owner objective

Remove AskRigor's own per-account daily call ceilings and use caller-owned authenticated AI execution for the owner's development account. Prefer local Claude/Codex/Gemini CLIs where available. Keep paid model API inference at USD 0. Preserve shared dollar-budget safeguards and all provider-owned quotas.

## Current status

- The remote task branch exists at the exact main baseline above.
- The prior MAST task lock has been copied verbatim to `tasks/history/2026-09-01-askrigor-external-evaluation-contribution-v1.json`; the old MAST state file remains untouched as historical evidence.
- Root `CURRENT-STATE.md` and PR #594 remain untouched and are suspended competing sources for this task.
- Production release evidence confirms both planner and reviewer were configured for 20 new calls per account per day; their source defaults are 10.
- No source-code changes, tests, PR or deployment have yet been made in this task.
- No laptop worktree/storage or paid API call has been used.

## Work remaining

1. Remove planner/reviewer account-call counters and account-limit refusals; keep shared USD budgets and read legacy state compatibly.
2. Make the existing caller-owned plan submission permanent for dev accounts, with no paid API fallback.
3. Default dev-account final checks to caller-owned reviewer, second reader and meaning judge; keep deterministic server checks.
4. Disable the server-side paid model inference route for the dev-account workflow, including planner-backed dossier reads.
5. Update Atlas, privacy documentation, design decisions and `AGENTS.md`.
6. Add focused regression tests and task preflight/acceptance scripts.
7. Verify the exact PR head with hosted checks and leave it draft/unmerged/undeployed.

## Execution boundaries

- GitHub remote operations only; do not use a laptop worktree or local storage.
- Do not invoke any paid model API. Do not make live-provider calls.
- Do not change published MCP tool names or schemas.
- Do not alter provider-owned quotas or subscription limits.
- Do not touch the unpublished Runner `deep-research` branch. Claude receives the deferred handoff at `docs/handoffs/2026-12-07-runner-local-cli-publication-follow-up.md`.
- Do not merge or deploy.

## First next action

Implement the planner/reviewer counter removal and caller-owned dev-account mode, beginning with `research-planner.ts`, `research-reviewer.ts`, `research-trial.ts`, `config.ts`, `register-tools.ts`, and their focused tests.
