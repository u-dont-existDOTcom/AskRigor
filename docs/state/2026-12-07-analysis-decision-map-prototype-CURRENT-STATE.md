# Current state — analysis decision-map prototype

Date: 2026-12-07  
Task ID: `askrigor-analysis-decision-map-prototype-v1`  
Status: draft PR open; CI pending  
Branch: `task/analysis-decision-map-prototype-20261207`  
Base commit: `578cc6fd6c15e4b57419dccd81bcf850622a7f76`  
Pull request: [#651](https://github.com/u-dont-existDOTcom/AskRigor/pull/651) (open, draft, unmerged)  
Current head: `b249594527bb84f8dcaa1d9ae78c491bef4f0c79`

## Owner outcome

Deliver a small optional analysis-decision-map prototype in a draft GitHub PR. Do not merge or deploy. Keep the feature in the existing study and review audit workflows, with no new final-check blocker or universal score.

## Completed in this branch

- Added `packages/contracts/src/analysis-decision-map.ts`.
- Added study and review map fields to their existing submission/receipt schemas.
- Bound every decision-map evidence reference to the exact acquired document in both study validators (ordinary and external-evidence) and the review validator.
- Exported the contract and MCP-facing types/schemas.
- Updated the MCP audit tool descriptions.
- Added tests for source binding, hash changes, estimand separation, option compatibility, defensibility, pairwise dependence, validation retuning, rerun provenance and persistence/reuse.

## Current implementation model

- Study field: `analysis_decision_map`
- Review field: `review_decision_map`
- Both are optional.
- Each map is part of the existing hash-bound receipt.
- Pipeline records include analyst provenance when known; pairwise dependence keeps analyst/team, pipeline and dataset relationships distinct.
- The receipt is already the persisted audit section in the existing source-free contribution. Study reuse revalidates the receipt and should preserve the map.
- No HRP/Universal XML or runtime deployment changes are included.

## Verification status

- Repository workflow policy: queued for current head.
- AskRigor deterministic verification: pending for current head.
- Earlier deterministic run was cancelled when later commits superseded its head; it is not a passing or failing result.

## Not yet verified

- TypeScript typecheck
- Full Vitest suite
- Build
- GitHub Actions results for the draft PR
- Final diff and branch scope review

## Next action

Inspect the exact changed-file list (14 files), wait for CI on the current head, and repair any typecheck/test/build failures on this branch. Do not mark complete until those checks and the draft-PR state are verified.

## Suspended work

- PR #640 general methodology research remains a separate draft and is not merged or included in this branch.
- Other active branches/worktrees remain untouched.
- Canonical HRP/Universal changes, merge, release and deployment are out of scope.
