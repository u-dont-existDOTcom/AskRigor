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
