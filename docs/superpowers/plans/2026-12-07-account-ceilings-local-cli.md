# AskRigor account ceilings and caller-owned CLI execution

**Task ID:** `askrigor-account-ceilings-local-cli-v1`
**Branch:** `task/askrigor-account-ceilings-local-cli-20261207`
**Base:** `578cc6fd6c15e4b57419dccd81bcf850622a7f76`
**Started:** 2026-12-07T01:05:58.347Z

> **Fix round (10 Dec 2026), after the review of 8 Dec 2026 and owner answer 494a:** part A stands. Parts B and C hold
> only with `ASKRIGOR_OWN_AI_PLANNER=dev`, a real setting with three values: `off` (the default, including a misspelt or unknown value) uses the configured
> paid path for development accounts wherever the paid planner, judge, reviewer or second reader is on; it is not
> a zero-spend fallback. `trial`
> keeps the blind comparison's two arms, the account's own AI and AskRigor's paid planning call, which stays until the
> comparison has run and the owner decides; `dev` is parts B and C, and ends the first look on dev accounts. The
> Gemini route's hidden legacy full check keeps configured server readings in every mode; its published compact
> read-only check has no such readings and neither catalog offers plain-answer registration. `AGENTS.md` and owner answers 221, 298b and 301a stay
> as main has them, and the task lock and state file stay where they were. Which value production gets is the owner's.

## Owner outcome

Remove the daily per-account call ceilings that restrict the owner's AskRigor development account, and use authenticated caller-owned AI execution instead of AskRigor-paid model API inference. Prefer the owner's local Claude, Codex and Gemini CLIs when the execution environment has them. Preserve the USD 0 paid-model-API ceiling.

The server cannot directly spawn a CLI on the owner's laptop. The supported server-side seam is therefore caller-owned planning plus caller-owned final readings. The unpublished Runner is a separate follow-up for Claude and is not part of this implementation.

## Confirmed baseline

1. Production release records show **20 new plans per account per day** for the planner and **20 reviews per account per day** for the reviewer. The source defaults are 10, but production overrides both to 20:
   - `docs/audits/2026-11-13-research-planner-production-release.md`
   - `docs/audits/2026-11-13-answer-review-production-release.md`
2. The planner and reviewer enforce these limits through `ASKRIGOR_RESEARCH_PLANNER_ACCOUNT_DAILY_CALLS`, `ASKRIGOR_RESEARCH_REVIEWER_ACCOUNT_DAILY_CALLS`, and persisted `account_calls` counters. Their shared USD budgets are separate safeguards and must remain.
3. `own_ai_plan` and server-side plan validation already exist, but caller-owned planning is currently limited to a development-account test window.
4. `later_inputs.ai_readings: "caller"` already leaves all three final AI readings to the invoking app: the draft review, second reading and meaning judge. The caller marker is currently opt-in.
5. `governance/chat-work-authority-policy.json` records `paidModelInferenceAllowed: false`, `maximumModelApiSpendUsd: 0`, and `paidModelApiPathStatus: CANCELED_BY_OWNER`. Owner answers 221, 298b and 301a stand as `docs/design-decisions.md` records them.
6. The published MCP tool list must remain unchanged. Hidden runtime later-input support may be extended without changing published tool names or schemas.

## Implementation sequence

### A. Remove per-account call ceilings

- Remove planner and reviewer account-call defaults, environment parsing, counter checks and account-limit skip reasons.
- Stop writing per-account counters to the planner/reviewer state files.
- Keep the state parser backward-compatible with legacy `account_calls` fields and ignore their contents. For one release write an empty `account_calls: {}` compatibility field so the previous strict schema preserves shared spend on rollback; no account-level counters are written.
- Preserve the planner/reviewer shared daily USD budgets, reservation/settlement logic, cache behavior, one-review-per-question behavior, and account-specific pause semantics.
- Remove account-limit language from runtime messages and the Atlas account page.
- Preserve external provider rate limits and subscription quotas; this change only removes AskRigor's own per-account call ceiling.

### B. Make caller-owned execution the dev-account default

- Make the existing signed `own_ai_plan` submission and server-side structural checks available for every dev-account registration, not only a test window.
- Do not provide a paid-API fallback when the caller plan is unavailable. Keep the existing no-paid-call ordinary-screen fallback.
- Make `ai_readings: caller` the default for dev-account final checks, while retaining the explicit marker for any other account.
- Ensure the server skips all three model-based readings for a dev account in this mode. The deterministic finalization rules and receipt checks continue to run unchanged.
- In dev mode, use the caller for planning and for ChatGPT and Claude final readings on developer accounts. Keep the existing Gemini final readings and the separately configured dossier privacy and conflict checks. Those checks can still use the planner client.
- Tell the caller to prefer an authenticated local CLI when available, never to invoke a paid model API, and otherwise use the caller's own subscription-backed AI/search tools.

### C. Documentation and governance

- Update the Atlas feature description to show caller-owned planning/readings, no AskRigor per-account call cap, and no paid model API spend for those caller-owned paths; show the configured shared caps for remaining Gemini readings and dossier checks.
- Update the privacy/data-flow documentation: the server validates the caller's plan and finalization declarations but does not send dev-account questions/drafts to Anthropic for these readings.
- Leave `AGENTS.md` and the historical owner answers unchanged. In the policy JSON, keep the original decisions and append the dated notes recording retirement of the per-account planner/reviewer counters for current owner development accounts (including the trial's addition call), with all shared USD caps and original spending authority unchanged.
- Record in `docs/design-decisions.md` the switch's three values, the retired per-account limits and owner answer 494a.
- Preserve the published MCP tool catalog byte-for-byte.

### D. Regression and verification

Required regression cases:

1. More than 20 distinct planner registrations by one account in a UTC day are not refused for an account-call limit.
2. More than 20 distinct reviewer calls by one account in a UTC day are not refused for an account-call limit.
3. The shared USD budget still refuses calls when exhausted, across accounts.
4. A legacy state file containing `account_calls` is accepted, ignored, and rewritten without those counters.
5. Caller-owned planning is available to a dev account without opening a trial window; a non-dev account does not receive the hidden plan-submission path.
6. Caller-owned plan unavailability never falls back to a paid server planner.
7. A dev-account final check automatically leaves the reviewer, second reader and meaning judge to the caller, while deterministic rule checks and receipts remain unchanged.
8. Explicit `ai_readings: caller` continues to work for non-dev accounts.
9. The Atlas and privacy documentation no longer describe the 20-per-account caps as active.
10. The published MCP tool names and schemas are unchanged.

Point 5 of the 23 December fix round (commit `94a85ee4`) exercised the native Gemini MCP wire on a local HTTP
server with stand-in sign-in and mocked readings. This is a synthetic integration test, not a live Gemini login,
provider call or production acceptance.

Run the focused task acceptance command and the full `npm run verify` on the exact PR head through GitHub Actions. No paid API inference or live-provider calls are authorized.

## Deferred Claude handoff

After this server-side PR is complete, Claude should publish and integrate the existing unpublished Runner branch, then implement local CLI orchestration and P47 receipt binding. The exact deferred work is in [the Runner follow-up handoff](../../handoffs/2026-12-07-runner-local-cli-publication-follow-up.md). Do not access a laptop worktree in this task.

## Completion boundary

A passing source/test change and green hosted CI can make the PR ready for owner review. This task does **not** authorize merging, deployment, credential changes, production environment edits, or any paid model API inference.
