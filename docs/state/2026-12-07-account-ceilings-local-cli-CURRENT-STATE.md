# AskRigor current state — account ceilings and caller-owned CLI execution

**Active task:** `askrigor-account-ceilings-local-cli-v1`
**Branch:** `task/askrigor-account-ceilings-local-cli-20261207`
**Draft PR:** [#650](https://github.com/u-dont-existDOTcom/AskRigor/pull/650)
**Baseline:** `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
**Last inspected PR head before this checkpoint update:** `f78c5ce3ec4691894aa1076deff2ca7a03bc27d4`
**Updated:** 2026-12-08T01:17:54.681Z

## Owner objective

Remove AskRigor's own per-account daily call ceilings and route development-account planning and all three final AI readings through caller-owned authenticated AI execution. Prefer authenticated local Claude, Codex or Gemini CLIs where available; otherwise use the invoking app's own subscription-backed AI and tools. Keep paid model API inference at USD 0. Preserve shared dollar-budget safeguards and provider-owned quotas.

## Implemented on the task branch

- Planner and reviewer no longer enforce per-account daily call ceilings or emit account-limit refusal reasons.
- Planner/reviewer state retains the UTC day and shared USD spend only. Legacy `account_calls` is stripped before validation, ignored regardless of its former value, and omitted from the next write.
- Caller-owned planning is the permanent default for development accounts. The invoking app receives the rubric/schema, performs the screen and search, and submits a receipt-bound plan. AskRigor does not make a paid model API call or fall back to one.
- Development-account final checks default to caller-owned draft review, second reading and meaning-judge reading. Deterministic checks and signed receipts remain server-side.
- Opt-in learn mode is preserved for caller-owned planning: when enabled, the newest structured menu choices and reasons are included in the caller's planning instruction and bound into the signed registration digest. When disabled, history is not read or sent and stored choices are deleted.
- Atlas, privacy, design-decision and AGENTS documentation describe the caller-owned path and zero-spend rule.
- The published MCP tool names and schemas remain unchanged.
- The unpublished Runner branch remains untouched; its publication and local CLI orchestration are deferred to Claude in the separate handoff.

## Hosted verification — current failure and next repair

**Hosted GitHub verification is the remaining gate.** The latest inspected run on `f78c5ce3ec4691894aa1076deff2ca7a03bc27d4` completed the repository workflow-policy check successfully, but the deterministic verification job failed at step 7, `npm run account-cli:preflight`, with:

`ACTIVE_TASK_CURRENT_STATE_MISMATCH missing=Hosted GitHub verification is the remaining gate`

The checkpoint had not been updated after implementation, so the preflight correctly refused to proceed. The focused task acceptance and subsequent full deterministic checks were skipped; no test result can be claimed from that run.

The task lock and this checkpoint are now being reconciled to the observed failure. Next: rerun hosted verification, then fix any actual focused-test or full-suite failures from their exact logs. Do not weaken the preflight to hide stale state.

## Execution boundaries

- GitHub remote operations only; no laptop worktree or local storage.
- No paid model API inference, paid test, live provider call or API fallback.
- Preserve shared USD safeguards; do not change provider-owned quotas or subscription allowances.
- Do not change published MCP tool names or published schemas.
- Do not access or modify the unpublished Runner branch.
- Keep PR #650 draft, open, unmerged and undeployed. No credential or production-environment changes.

## Next action

Repair the counter-removal and caller-owned learn-mode regression tests, then rerun `npm run account-cli:preflight`, `npm run account-cli:acceptance` and the full deterministic hosted verification on the exact updated PR head.
