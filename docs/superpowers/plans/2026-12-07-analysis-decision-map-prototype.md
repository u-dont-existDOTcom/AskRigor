# Optional analysis decision-map prototype

Date: 2026-12-08

Status: branch published; draft pull request open; local verification passed; hosted CI passed on the implementation head; owner/Claude review pending; no merge or deployment

Branch: `task/analysis-decision-map-prototype-20261207`  
Base: `main` at `578cc6fd6c15e4b57419dccd81bcf850622a7f76`

## Owner decision — 2026-12-08

The owner confirmed: “yes draft branch is good then i will have claude review and merge”. Implementation/runtime source changes are therefore permitted on this draft branch. This worker may publish the branch and keep PR #651 in draft; Claude review and merge remain with the owner. No merge, release or deployment is authorized here.

The branch-bound active-task lock is `tasks/ACTIVE-TASK.json`. The previous MAST task lock is preserved as suspended, not canceled, at `tasks/suspended/2026-09-01-askrigor-external-evaluation-contribution-v1.json`.

## Owner objective

Implement the optional analysis-decision-map proposal from the general AskRigor multiverse-methodology synthesis. Extend the existing source-linked individual-study and systematic-review audit workflows. Make material analytical choices and their consequences explicit without making multiverse analysis mandatory or turning specification counts into evidence.

The general research synthesis remains in draft PR #640, including memo 17, “Multiverse Analysis and Analytic Flexibility.” This implementation branch is based on main and does not depend on merging that documentation PR.

## Hard boundaries

- Draft PR only. No merge, release, deployment, or production mutation.
- Do not edit canonical HRP or Universal protocol files.
- Do not add a new audit workflow, final-check blocker, or universal robustness score.
- Do not generate a Cartesian product of every possible option.
- Do not add an automatic multiverse execution engine or data-generating simulation. The prototype records only explicitly named reported, reconstructed, hypothetical, unavailable or actually rerun pipelines.
- Do not average results across different estimands or interpret pipeline frequency as probability of truth.
- Keep RoB 2, ROBINS-I/E, QUADAS-3, PROBAST+AI and qualitative appraisal tools separate; their findings can inform the map but are not folded into its score.
- Omission of the map must preserve the existing study/review audit behavior.

## Existing architecture used

- `studyMethodAuditSubmissionSchema` and `validateStudyMethodAudit`
- `studyMethodAuditExternalSubmissionSchema` and `validateStudyMethodAuditWithExternalEvidence`
- `reviewMethodAuditSubmissionSchema` and `validateReviewMethodAudit`
- Existing hash-bound study/review audit receipts
- Existing source-free living-evidence contribution and study-audit reuse paths

No second audit route or new scoring layer is introduced.

## Contract design

New contract module: `packages/contracts/src/analysis-decision-map.ts`.

It exports two optional contracts:

- `analysisDecisionMapSchema` for individual studies
- `reviewDecisionMapSchema` for systematic reviews and meta-analyses

Each map records:

1. Explicit target/estimand panels with population, exposure/program, comparator, outcome, time origin, horizon and setting.
2. Decision nodes, alternative options, their rationale and defensibility classification.
3. Decision timing relative to outcome visibility, protocol status and the basis from which the decision is known.
4. Dependencies and compatibility constraints between options.
5. Explicit named pipelines, with defensibility, equivalence, data/code availability, execution status and run provenance when actually rerun.
6. A result row for every pipeline, including not-reported, unavailable and failed cases.
7. Pairwise pipeline relationships that separately record pipeline similarity, dataset relationship/similarity and analyst/team relationship, plus common-mode risks and untested assumptions. Pipeline-level analyst provenance is recorded when known.
8. Development/validation phase, plan freeze status and whether validation data were used for retuning.
9. A declared analysis-universe coverage status and omitted/unresolved alternatives.

The contract is descriptive, non-scoring and strict. It rejects unknown IDs, duplicate options, invalid combinations, mismatched target/result assignments, unsupported execution-status combinations, invalid source-block formats, and false independent-validation declarations.

## Integration

- Add optional `analysis_decision_map` to the existing individual-study submission shape. The shared shape also carries it through the external-evidence study submission and receipt.
- Add optional `review_decision_map` to the existing review submission and receipt.
- Publish the full strict map schemas to MCP and Claude. Older MCP/Claude clients can submit the complete study or review audit through `later_inputs.audit`.
- Keep the Gemini slim/on catalog within its 24,500-byte transport limit by exposing a compact object description for each map while retaining the complete strict runtime validator. The current 24-tool slim/on catalog is 24,498 bytes; Gemini does not publish `later_inputs` (unchanged from the prior fixture), and cached Gemini clients need one Refresh per app.
- Preserve the Gemini switch-off catalog byte-for-byte; omission preserves the prior behavior on every surface.
- Regenerate the check-report vocabulary and frozen MCP/Claude/Gemini tool-list fixtures using the repository scripts; no new tool is added.
- Validate every map evidence-block ID against the exact acquired document's known blocks.
- Include the map in the existing submission hash, audit receipt, source-free contribution and repository reuse path.
- Preserve the existing 13 study-audit and 12 review-audit domains. The map is not a new appraisal domain or final-check gate.
- Update MCP tool descriptions to document the optional fields and their source/hash behavior.

## Regression coverage

- Valid optional study and review maps.
- Existing audit tests remain map-omitted controls.
- Unknown evidence-block IDs rejected in study, external-evidence study and review routes.
- Pipeline dependencies and incompatibilities enforced even when individual options are separately included.
- Core-defensible pipelines cannot contain contested, unsupported or unknown options.
- Pairwise dependence references must name real pipelines.
- Pipeline similarity, dataset similarity and analyst/team relationships are represented separately; an independent-analyst claim requires two distinct analyst/team keys.
- Results remain attached to the pipeline's target; different estimands stay in separate panels.
- Validation cannot be labelled independent after validation data were used for retuning.
- A rerun requires a run manifest and can carry a computed result.
- Study and review contributions preserve the map inside the existing hash-bound receipt; study repository reuse revalidates and returns it.

## Acceptance

1. All changed files are on this branch and the branch diff contains only this prototype, its documentation, and the branch-bound task-lock transition preserving the suspended prior task.
2. Typecheck, tests and build pass in CI.
3. The PR remains draft and unmerged.
4. No canonical protocol file, production environment or unrelated task state is changed.

## Verification — 2026-12-08

- Node `v24.18.0` (`.nvmrc`).
- `npm run typecheck`: passed.
- `npm run test:run -- --maxWorkers=6`: 8,455 passed, 8 skipped; 436 test files passed, 3 skipped.
- `npm run build`: passed.
- Read-only `scripts/freeze-tool-lists.mts`: passed; MCP 35 tools, Claude 35 tools, Gemini 24 tools and 24,498 bytes (below the 24,500-byte limit).
- Generated tool inventory and report vocabulary each match their checked-in files byte-for-byte.
- `git diff HEAD --check`: passed.
- Private-map publication check: passed on `origin/main..HEAD`; 55 commits checked against 40 map records from two local files; nothing to refuse.
- Task-lock preflight: passed on the clean, published branch.
- Source implementation commit: `ef221f0cd368c8e91ae388c8acf2f6037fc78223`; handoff documentation commit: `5931534e687d4f4832fb5e28dd7784f3fddd3598`. The branch is pushed; GitHub PR metadata is the authoritative current-head readback.
- Full local verification: Node 24.18.0; typecheck and build passed; Vitest 8,455 passed, 8 skipped across 436 passing test files and 3 skipped.
- A default 12-worker local test run hit a 10-second timeout under parallel load; the affected tests passed individually and the full suite passed with six workers. Hosted repository workflow policy and AskRigor deterministic verification both passed on implementation head `976838526fc49081401b000d84ffa7fb33a28c4b` (runs `48068655940` and `48068655811`); all steps completed successfully. Live GitHub checks are authoritative after any later branch-head change.

## Known protocol/tool limitation

AskRigor's connected research planner was unavailable for this task because the account had reached its daily 20-call limit. A plain-answer registration and Atlas screen were attempted, but their connector responses did not expose an inspectable disposition in this session. This does not block bounded implementation work, but no claim is made that registration succeeded, that AskRigor's own `plan_research` call ran, or that a new literature review was completed.
