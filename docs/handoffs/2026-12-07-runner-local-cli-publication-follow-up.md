# Deferred Claude handoff — publish and integrate the local CLI Runner

**Status:** deferred; do not start until the AskRigor server-side account-ceilings PR is complete and ready for owner review.

## Goal

Publish the existing unpublished `askrigor-runner-deep` repository/branch `deep-research` to a private GitHub repository, then integrate the owner's locally authenticated CLI providers so AskRigor's research workflow can use subscription-backed CLI execution instead of paid model APIs.

## Constraints

- Do not use paid Anthropic/OpenAI/Gemini model API inference or add API fallback.
- Use the owner's authenticated local CLI sessions, not copied API keys:
  - Claude CLI / Claude Code
  - Codex CLI / ChatGPT authentication
  - Gemini CLI / the owner's eligible Google subscription authentication
- Do not bypass provider quotas, subscription limits, or provider terms.
- Keep the Runner repository private unless the owner explicitly changes that.
- Preserve the AskRigor published MCP tool list.
- Do not merge or deploy without owner approval.
- Keep the Runner's research evidence, private state, and credentials out of Git.

## Required work

1. Locate the existing `askrigor-runner-deep` repository and `deep-research` branch on the owner's machine only after the owner authorizes that handoff. Do not guess a repository URL.
2. Create or identify a private GitHub repository and publish the exact branch with its existing history. Verify the remote head SHA and compare it with the local branch head before proceeding.
3. Recover the exact P47 implementation, tests and uncommitted changes. Preserve the current AskRigor draft PR and do not rewrite unrelated history.
4. Implement provider adapters that invoke the authenticated local CLIs with bounded timeouts, deterministic arguments, no shell interpolation, safe output capture, and no retry that can duplicate an irreversible action.
5. Route planning and all three final AI readings through the local CLI workflow. Pass the caller-owned markers and signed plan submissions to AskRigor; never fall back to server-side paid model APIs.
6. Complete P47 integration with AskRigor:
   - add the `runner_readings` contract;
   - bind the compact runner-summary digest;
   - bind the independent cold-reader disposition into the signed finalization receipt;
   - verify exact returned-answer bytes and privacy-safe retention;
   - preserve explicit findings-save suppression when required.
7. Add regression cases for missing/partial CLI output, malformed plans, retries, process termination, receipt mismatch, stale state, privacy leaks, and finalization failures.
8. Run the Runner and AskRigor regression suites on exact GitHub commit SHAs. Keep the PR draft until all acceptance conditions pass.

## Acceptance evidence

- Private GitHub repository URL, published branch and exact head SHA.
- Source-to-remote history reconciliation.
- Exact provider CLI version/authentication checks without exposing credentials.
- No paid model API requests or API-key fallback.
- Regression test results and exact commit SHA.
- P47 receipt/answer-binding verification, including cold-reader disposition.
- Explicit record that no merge or deployment occurred.


## Server-side prerequisite — account ceilings and caller-owned AI

The server-side AskRigor branch establishes the caller-owned contract that the Runner work must consume. It holds
with `ASKRIGOR_OWN_AI_PLANNER=dev`. Unset, misspelt or unknown values fall to `off`, which uses the paid path
for development accounts wherever the paid planner, judge, reviewer or second reader is on; it is not a
zero-spend fallback. With `trial`, the authorized comparison windows choose who plans. The
Gemini route is unchanged by the caller-owned switch: its compact catalog does not offer plain-answer registration;
a direct legacy registration is refused. Its hidden legacy full check keeps configured server-side readings,
while the published read-only check, when enabled, runs none of the three full readings:

- Development-account planning is caller-owned by default. The invoking app should prefer an authenticated local Claude, Codex or Gemini CLI where available; otherwise it uses its own subscription-backed AI and tools.
- With `dev`, caller-owned planning and the three caller-owned final readings outside Gemini make no server-paid model API call or fallback. The Gemini route's legacy full-check readings and separately configured dossier checks remain under their shared caps.
- All three final AI readings (draft review, second reading and meaning judge) are caller-owned by default for development accounts outside the Gemini route. Deterministic finalization checks and signed receipts remain server-side.
- There are no AskRigor per-account daily planner/reviewer call ceilings. Provider-owned quotas and subscription allowances remain unchanged.
- If learn mode is enabled, the server includes the latest 20 structured menu choices and reasons in the caller-owned planning instruction and binds that exact history into the registration digest. A changed history invalidates the old registration; turning learn mode off deletes the saved learn-mode history and sends no more of it. The app/chat/provider and the two independent account logs can retain copies already returned; both logs default to on for dev accounts. Use the Atlas account's **Keep my full call log** off control and **Delete my entire research record** (and pause recording) to delete the separate live server copies.
- Keep the published MCP tool names and schemas unchanged. Do not add a paid API fallback.

Claude's follow-up should publish/integrate the existing Runner branch, implement authenticated local-CLI orchestration and P47 receipt binding against this contract, add fake-runner tests, and return the exact commit/PR handoff. Do not merge, deploy or spend without the owner's separate authorization.
