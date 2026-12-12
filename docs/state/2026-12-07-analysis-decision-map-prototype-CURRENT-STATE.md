# Current state — analysis decision-map prototype

Date: 2026-12-08

Task ID: `askrigor-analysis-decision-map-prototype-v1`

Status: branch published; PR #651 remains draft; local verification passed; hosted CI passed on the implementation head; owner/Claude review remains

Branch: `task/analysis-decision-map-prototype-20261207`  
Base commit: `578cc6fd6c15e4b57419dccd81bcf850622a7f76`  
Pull request: [#651](https://github.com/u-dont-existDOTcom/AskRigor/pull/651) (open, draft, unmerged)  

## Owner decision — 2026-12-08

The owner explicitly confirmed that implementation/runtime source changes are allowed on this draft branch: “yes draft branch is good then i will have claude review and merge”. This authorizes publishing the draft branch and PR for review only. The owner will arrange Claude review and merge; this worker must not mark the PR ready, merge, release or deploy.

The branch now carries the exclusive active-task lock at `tasks/ACTIVE-TASK.json`. The previous MAST lock was moved to `tasks/suspended/2026-09-01-askrigor-external-evaluation-contribution-v1.json` and marked suspended, not canceled; its parent outcome remains open. Separate PRs #640, #650 and #635 remain separate workstreams.

## Owner outcome

Deliver a small optional analysis-decision-map prototype in a draft GitHub PR. Do not merge or deploy. Keep the feature in the existing study and review audit workflows, with no new final-check blocker or universal score.

## Completed in this branch

- Added `packages/contracts/src/analysis-decision-map.ts`.
- Added study and review map fields to their existing submission/receipt schemas.
- Bound every decision-map evidence reference to the exact acquired document in both study validators (ordinary and external-evidence) and the review validator.
- Exported the contract and MCP-facing types/schemas.
- Published the full strict decision-map schemas in MCP and Claude tool lists.
- Added `review_decision_map` to the review audit's `later_inputs.audit` compatibility path; older MCP/Claude clients can submit the full audit through that path.
- Gemini does not publish `later_inputs`; its slim/on catalog therefore exposes a compact object description for each map, while the server still validates the complete strict contract. Cached Gemini clients need one Refresh per app before using the new fields.
- Preserved the Gemini switch-off catalog byte-for-byte; the enabled catalog is 24,498 bytes (2 bytes below the 24,500-byte limit).
- Regenerated the check-report vocabulary and frozen MCP/Claude/Gemini tool-list fixtures with the repository scripts.
- No tool names were added or removed: MCP/Claude remain 35 tools each; Gemini remains 24 tools. Gemini's existing omission of `later_inputs` is unchanged from the prior fixture.
- Corrected the review contribution test to normalize its JATS index into the auditable-document-index contract.
- Added tests for source binding, hash changes, estimand separation, option compatibility, defensibility, pairwise pipeline/dataset/analyst dependence, validation retuning, rerun provenance, later-input compatibility and persistence/reuse.

## Current implementation model

- Study field: `analysis_decision_map`
- Review field: `review_decision_map`
- Both are optional.
- Each map is part of the existing hash-bound receipt.
- Pipeline records include analyst provenance when known; pairwise dependence keeps analyst/team, pipeline and dataset relationships distinct.
- The receipt is already the persisted audit section in the existing source-free contribution. Study reuse revalidates and preserves the map.
- No HRP/Universal XML or production deployment changes are included.

## Verification status — 2026-12-08

- Runtime: Node `v24.18.0` (the repository's `.nvmrc`). A prior Node 26 run was invalid and is disregarded.
- `npm run typecheck`: passed.
- `npm run test:run -- --maxWorkers=6`: passed; 8,455 tests passed, 8 skipped; 436 test files passed, 3 skipped.
- `npm run build`: passed.
- `scripts/freeze-tool-lists.mts` read-only verification: passed. MCP `dfa850262cc9e986` (35 tools, 404,342 bytes); Claude `99c7ae89c08df551` (35 tools, 467,244 bytes); Gemini `f286e71a28937ac3` (24 tools, 24,498 bytes).
- `scripts/generate-tool-inventory.mts` output exactly matches `docs/tool-inventory-v0.1.0.json`.
- `scripts/generate-check-report-vocabulary.mts` output exactly matches `apps/research-mcp/src/check-report-vocabulary.ts`.
- `git diff HEAD --check`: passed.
- Default 12-worker local full-suite runs hit 10-second test timeouts under parallel load. The affected tests passed individually; the final full suite passed with six workers. The Gemini integration test now has a 30-second per-test allowance for full-suite contention.
- Source implementation commit: `ef221f0cd368c8e91ae388c8acf2f6037fc78223`; handoff documentation commit: `5931534e687d4f4832fb5e28dd7784f3fddd3598`. The branch is pushed; GitHub PR metadata is the authoritative current-head readback.
- Hosted repository workflow policy and AskRigor deterministic verification both passed on implementation head `976838526fc49081401b000d84ffa7fb33a28c4b`. Run IDs: repository workflow policy `48068655940`; deterministic verification `48068655811`. Both jobs and all steps completed successfully. Live GitHub checks are authoritative after any later branch-head change.

## Not yet verified

- Claude review and the owner’s merge decision

## Next action

Owner arranges Claude review of PR #651. Keep it in draft; this worker must not mark it ready, merge, release or deploy. If the branch head changes, verify the live GitHub checks for that exact head before owner review.

## Suspended work

- PR #640 general methodology research remains a separate draft and is not merged or included in this branch.
- Other active branches/worktrees remain untouched.
- Canonical HRP/Universal changes, merge, release and deployment are out of scope.
