# Developer-account Atlas publication and owner-review authorization

**Date:** 12 December 2026

**Status:** PR #684 remains a draft. No production or Auth0 changes have been made.

## Goal

Keep three concepts separate:

- `FREE_CONTRIBUTOR` is the research-sharing mode.
- Developer enrollment is a server-derived account classification.
- Owner review requires both a verified OAuth token carrying `cases:review` and the exact configured owner-reviewer subject.

A developer account can therefore remain in free-contributor mode while its findings cards are held privately for supervisor review.
This narrows publication relative to the existing free-contributor notice; it does not collect or publish more, so the existing acceptance carries forward under the notice's materiality rule. The account remains in FREE_CONTRIBUTOR mode and is not asked to accept again.

## Confirmed production state

- The connected research account is active, has accepted the current notice, and has `findingsSave=true`.
- The account is recognized as a developer in the production developer-account list.
- The production image is commit `4f8f60a1`, which predates PR #684. Its save helper does not pass the developer review marker, and its owner-review handler conflates a wrong subject with a missing scope and issues the same OAuth challenge for both.
- The configured owner-reviewer subject does not map to the connected developer account. Raw subjects and identity secrets were not exposed or recorded.
- The ChatGPT metadata client ID and canonical MCP resource URL are configured. The Auth0 API permission and client-specific `cases:review` grant have not yet been verified in the Auth0 dashboard.
- Production `manage_research_access inspect` does not yet return the `developerAccount` and `ownerReview` diagnostics present in the PR code.

## Implemented in PR #684

- The save path derives `requiresSupervisorReview` from the developer-account list; the client cannot self-assert it.
- Developer cards carry a private `supervisor_review_required` marker on the card and each occurrence. They do not auto-publish, and `publish_cards` cannot bypass review.
- A real hash-bound acceptance or edit publishes the finding with the existing checked status. Rejection publishes nothing.
- Migration `0049` allows an identical unchecked publication to keep its existing P number only when the database verifies the actual acceptance/edit decision for the card being reviewed. It does not adopt withdrawn, rejected, forgotten, erased or previously reviewed publications.
- `manage_research_access inspect` exposes separate `developerAccount` and `ownerReview` gate diagnostics without revealing the raw OAuth subject.
- A wrong reviewer subject is refused without an OAuth challenge. A missing `cases:review` scope is also returned as a configuration error without a reconnect challenge; the server directs the maintainer to verify the Auth0 API permission and ChatGPT client grant first.

## Release order

1. Keep PR #684 a draft until the project coordinator has reviewed it.
2. Verify the Auth0 API defines `cases:review` and the ChatGPT metadata client has the exact user-delegated grant. Verify the owner-reviewer subject from the Auth0 tenant's user record; a developer account reference alone is not reviewer authorization.
3. Confirm with the owner whether the currently connected developer login is intended to be an owner reviewer. Do not add it to the allowlist merely because it is a developer account.
4. Apply migration `0049` before deploying the image containing PR #684.
5. After deployment, call `manage_research_access inspect` only. Confirm `developerAccount=true` and read `ownerReview.hasScope`, `ownerReview.subjectAllowed` and `ownerReview.authorized`. Do not call the owner-only review tool while either gate is false.
6. Verify a saved developer card remains private; acceptance/edit publishes it as checked; rejection publishes nothing; ordinary free-contributor behavior remains unchanged. The changed manage_research_access description/output changes the /mcp and /mcp/claude tool lists; ChatGPT and Claude each need one refresh after release. The /mcp/gemini tool list is unchanged and needs no refresh.

Tool-list versions after this change: /mcp 6f0a86a41b8b1040; /mcp/claude 4546cfaa107656b1; /mcp/gemini remains 7e990710e274f073.

## TESRAN card

The private findings repository's 518 issues and the public Atlas were checked; no TESRAN or magnetized-water card was found. The research is prepared, but it has not been saved: the production image is still the old version and would publish a free-contributor card immediately. Save only after PR #684 is reviewed, migration `0049` is applied and the new server is deployed, so the card enters the private supervisor-review queue.

## Boundaries

No Auth0 grant, allowlist, production environment, database or production image was changed in this work. No AskRigor reauthorization was requested or retried. No card was falsely marked reviewed.
