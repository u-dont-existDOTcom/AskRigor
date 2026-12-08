# AskRigor current state — account ceilings and caller-owned CLI execution

**Active task:** `askrigor-account-ceilings-local-cli-v1`
**Branch:** `task/askrigor-account-ceilings-local-cli-20261207`
**Draft PR:** [#650](https://github.com/u-dont-existDOTcom/AskRigor/pull/650)
**Baseline:** `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
**PR head before this checkpoint correction:** `03c695a45688c15bfa2d7a8aef8d016be8393a17`
**Updated:** 2026-12-08T01:27:05.545Z

## Owner objective

Remove AskRigor's own per-account daily call ceilings and route development-account planning and all three final AI readings through caller-owned authenticated AI execution. Prefer authenticated local Claude, Codex or Gemini CLIs where available; otherwise use the invoking app's own subscription-backed AI and tools. Keep paid model API inference at USD 0. Preserve shared dollar-budget safeguards and provider-owned quotas.

## Implemented on the task branch

- Planner and reviewer no longer enforce per-account daily call ceilings or emit account-limit refusal reasons.
- Planner/reviewer state retains the UTC day and shared USD spend only. Legacy `account_calls` is stripped before validation, ignored regardless of its former value, and omitted from the next write.
- Caller-owned planning is the permanent default for development accounts. The invoking app receives the rubric/schema, performs the screen and search, and submits a receipt-bound plan. AskRigor does not make a paid model API call or fall back to one.
- Development-account final checks default to caller-owned draft review, second reading and meaning-judge reading. Deterministic checks and signed receipts remain server-side.
- Opt-in learn mode is preserved for caller-owned planning: when enabled, the newest structured menu choices and reasons are included in the caller's planning instruction and bound into the signed registration digest. When disabled, history is not read or sent and stored choices are deleted.
- Atlas, privacy, design-decision and AGENTS documentation describe the caller-owned path and zero-spend rule.
- Regression tests now cover legacy state compatibility, shared spend enforcement, caller-owned learn-mode continuity, and all three caller-owned final readings.
- The published MCP tool names and schemas remain unchanged.
- The unpublished Runner branch remains untouched; its publication and local CLI orchestration are deferred to Claude in the separate handoff.

## Hosted verification — current failure and next repair

**Hosted GitHub verification is the remaining gate.** The task preflight now passes. The latest focused acceptance run on `3a4bb6f1e7c355657ca587c77bf184757ea0a3f8` failed before test collection because the workspace package `@askrigor/evidence-repository` exposes its built `dist` entrypoint and the focused test step ran before the TypeScript workspace build. All six selected suites reported the same module-resolution error; zero test cases ran, so this was not an application assertion failure.

The acceptance script now runs the repository's timeout-bounded `npm run typecheck` before the focused Vitest files, building the workspace packages through the normal project-reference graph. The full `npm run verify` remains the later authoritative gate.

## Execution boundaries

- GitHub remote operations only; no laptop worktree or local storage.
- No paid model API inference, paid test, live provider call or API fallback.
- Preserve shared USD safeguards; do not change provider-owned quotas or subscription allowances.
- Do not change published MCP tool names or published schemas.
- Do not access or modify the unpublished Runner branch.
- Keep PR #650 draft, open, unmerged and undeployed. No credential or production-environment changes.

## Next action

Rerun `npm run account-cli:preflight`, `npm run account-cli:acceptance` (now with the workspace typecheck prerequisite) and full deterministic hosted verification on the exact updated PR head.
