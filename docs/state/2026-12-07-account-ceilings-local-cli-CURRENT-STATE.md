# AskRigor current state — account ceilings and caller-owned CLI execution

**Active task:** `askrigor-account-ceilings-local-cli-v1`
**Branch:** `task/askrigor-account-ceilings-local-cli-20261207`
**Draft PR:** [#650](https://github.com/u-dont-existDOTcom/AskRigor/pull/650)
**Baseline:** `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
**First repair commit, pre-follow-up verification:** `200f358007f1465f52d604ae28af95c51e6b90bf`
**Checkpoint reconciled:** 2026-12-08T14:55:51.034Z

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

- **Repository workflow policy:** passed on PR head `200f358007f1465f52d604ae28af95c51e6b90bf`.
- **Account CLI task preflight:** passed on run `48090364998`; the required baseline and hosted-gate markers were present.
- **Workspace typecheck prerequisite:** passed on run `48090364998`.
- **Focused regression suite:** run `48090364998` executed the six focused test files and reduced the previous 15 assertion failures to three. The remaining failures were: the planner test checked the failure sentence in the wrong field; a no-words planning test expected retired wording; and the finalization test expected the paid server reviewer to run when caller-owned readings are the default. This checkpoint repairs those expectations and strengthens the no-paid-fallback assertion.
- **Full `npm run verify`:** not yet passed. The workflow stopped after the focused acceptance failures; PostgreSQL and Community Forum acceptance were not run.

## Next actions

1. Rerun `npm run account-cli:preflight` and `npm run account-cli:acceptance` on the exact new PR head.
2. Repair any remaining focused failures from their exact hosted logs.
3. Complete the full deterministic `npm run verify` and the workflow's PostgreSQL and Community Forum acceptance gates.
4. Update PR #650 with exact hosted results; keep it draft, open, unmerged and undeployed.

## Execution boundaries

- GitHub remote operations only; no laptop worktree or local storage.
- No paid model API inference, paid test, live provider call or API fallback.
- Preserve shared USD safeguards; do not change provider-owned quotas or subscription allowances.
- Do not change published MCP tool names or published schemas.
- Do not access or modify the unpublished Runner branch.
- No merge, deployment, credential changes or production mutation.
