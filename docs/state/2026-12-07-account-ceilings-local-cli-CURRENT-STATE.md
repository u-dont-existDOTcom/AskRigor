# AskRigor current state — account ceilings and caller-owned CLI execution

**Active task:** `askrigor-account-ceilings-local-cli-v1`
**Branch:** `task/askrigor-account-ceilings-local-cli-20261207`
**Draft PR:** [#650](https://github.com/u-dont-existDOTcom/AskRigor/pull/650)
**Baseline:** `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
**Latest verified PR head before this full-suite repair:** `c4955127b838426d80d027ac266b71895d20f8bf`
**Checkpoint reconciled:** 2026-12-08T16:32:00Z

## Owner objective

Remove AskRigor's own per-account daily call ceilings and route development-account planning and all three final AI readings through caller-owned authenticated AI execution. Prefer authenticated local Claude, Codex or Gemini CLIs where available; otherwise use the invoking app's own subscription-backed AI and tools. Keep paid model API inference at USD 0. Preserve shared dollar-budget safeguards and provider-owned quotas.

## Implemented on the task branch

- Planner and reviewer no longer enforce per-account daily call ceilings or emit account-limit refusal reasons.
- Planner/reviewer state retains the UTC day and shared USD spend only. Legacy `account_calls` is stripped before validation, ignored regardless of its former value, and omitted from the next write.
- Caller-owned planning is permanent for development accounts. AskRigor does not make a paid model API call or fall back to one.
- Development-account final checks default to caller-owned draft review, second reading and meaning-judge reading. Deterministic checks and signed receipts remain server-side.
- Opt-in learn mode is preserved for caller-owned planning: the newest structured menu choices and reasons are included in the caller's planning instruction and bound into the signed registration digest. When disabled, history is not read or sent and stored choices are deleted.
- Atlas, privacy, design-decision and AGENTS documentation describe the caller-owned path and zero-spend rule.
- Focused acceptance and task preflight are wired into the PR workflow. The acceptance script runs the repository typecheck first so workspace packages are built before Vitest.
- The unpublished Runner branch remains untouched; its publication and local CLI orchestration are deferred to Claude in the separate handoff.

## Hosted verification — latest results

Hosted GitHub verification is the remaining gate.

- **Repository workflow policy:** passed on run `48091568387` for PR head `c4955127b838426d80d027ac266b71895d20f8bf`.
- **Account CLI preflight and focused acceptance:** passed on run `48091568264`. Workspace typecheck passed; all six focused files passed, with 364 tests passing.
- **Full deterministic verification:** `npm run verify` passed typecheck, then the full Vitest suite failed: 62 failed, 8,380 passed, 9 skipped (8,451 total), across 16 failing test files. The failures cluster into two causes:
  1. Historical server-planner fixtures inherited the new caller-owned dev default. The suite needs an explicit test-only legacy default, with tests of the new caller-owned default opting out.
  2. Historical MAST/release continuity tests still read the active task lock or current short pointer after those records were intentionally archived. They must read the archive and separately assert the new active pointer/lock.
- **Full-suite failing files:** `findings-save.test.ts`, `final-check-panel.test.ts`, `finalize-plain-answer.test.ts`, `claim-accounting.test.ts`, `first-look.test.ts`, `release-packet.test.ts`, `gemini-sign-in-server.test.ts`, `hrp-core.test.ts`, `finalize-hrp-core.test.ts`, `research-trial.test.ts`, `indirect-evidence.test.ts`, `full-protocol.test.ts`, `finalize-debug-report.test.ts`, `external-evaluation-task.test.ts`, `deployment-installation-continuity.test.ts`, and `treatment-landscape-lesson-closeout.test.ts`.
- **Build:** not reached because `test:run` failed. PostgreSQL living-evidence acceptance and Community Forum acceptance were skipped.
- No paid model API inference or live provider call occurred.

## Next actions

1. Run `npm run account-cli:preflight` and `npm run account-cli:acceptance` on the exact repair head.
2. Run the full deterministic `npm run verify`; repair any remaining failures from their exact hosted logs.
3. Confirm the build, PostgreSQL living-evidence acceptance/pilot, and synthetic Community Forum acceptance all pass.
4. Keep PR #650 draft, open, unmerged and undeployed.

## Execution boundaries

- GitHub remote operations only; no laptop worktree or local storage.
- No paid model API inference, paid test, live provider call or API fallback.
- Preserve shared USD safeguards; do not change provider-owned quotas or subscription allowances.
- Do not change published MCP tool names or published schemas.
- Do not access or modify the unpublished Runner branch.
- No merge, deployment, credential changes or production mutation.
