# Ordinary reasoning rules: coverage and narrow repairs

Status: OPEN — source implementation complete; full verification and release pending.

## Task contract

The owner asked on 1 December 2026 to add the previously collected reasoning
rules where AskRigor does not already have them, then look for further rules
motivated by reported everyday logic errors. The collection contains fourteen
rules. The target is canonical protocol coverage, with honest separation between
written instructions, deterministic delivery checks, observed model behavior,
and a live release.

Baseline: main `35457322235fc5f77eaa77ac56d624b7cd430533`; isolated branch
`codex/ordinary-logic-rules-20261201`. Universal is 20.5.46, SHA-256
`e313306b09da7e359ea326a44c3850af020acbb2550c30bb2cddf46dc6074d9e`.

## Coverage and intended change

The complete canonical Universal and HRP audit found ten rules substantively
covered. Four need a narrow clarification in their existing owner sections:

| Collection rule | Existing owner | Remaining clarification |
| --- | --- | --- |
| R02: authoritative state | `adaptive_workflow` | Current instructions and artifact state; preserve intentional removals and supersession. |
| R03: dependencies and timing | `reasoning_selection` | Required-date validity, prerequisite feasibility, downstream commitments and exit costs. |
| R07: acceptance meaning | `instruction_obligation_lifecycle` | Do not turn failure or an omitted check into success by changing what success means. |
| R12: framing stability | `corrections_and_calibration` | Same evidence, question and criteria should retain the same factual verdict; changed evidence, criteria or corrected inference can warrant change. |

A further reported comparison error sharpens R06/R12: bind a comparison to its
actual metric and basis, and make numerical direction agree with tables, prose
and the recommendation. This belongs inside `ComparabilityBeforeOrdering`.

Keep existing rules, HRP, server behavior, permission boundaries, the six blocking
final checks and published tool catalog unchanged. No new review module or paid
inference call is needed. Existing draft review PRs are not runtime enforcement.
Instructions guide behavior; they do not establish empirical prevention.

## Execution and evidence

1. Record exact additive edits and bump Universal to 20.5.47 / 2026-12-01.
2. Preserve historical protocol tests through a reversible edit fixture; advance
   only current-manifest pins. Test the complete XML and actual section loader.
3. Document coverage and a small synthetic regression matrix, including valid
   exceptions. These are evaluation specifications, not observed model passes.
4. Review the exact diff independently; run targeted checks and the repository's
   deterministic verification gate. Keep failures, skips and access limits visible.
5. Prepare the source PR and durable checkpoint, then continue through eligible
   review/release steps. Production completion requires an actual release and
   readback; a source commit or instruction test is not a live behavior result.

Forum reports are discovery evidence, not verified failure rates or proof of an
internal mechanism. Further findings are deduplicated against the prior collection
and existing canonical clauses. Only public source references and generalized
examples belong in this public repository; private conversations and owner maps do
not. Root will deliver the detailed source audit separately.

## Environment and gates

Dependencies were copied from a local checkout with identical package and lockfile
hashes. Current runtime is Node 24.22.3 (repository pin: 24.18.0); the exact pinned
binary has not been located. `npm run lessons:status` hit a local tsx IPC permission
error. Running the same script with `node --import tsx` returned `auth_unavailable`
for lessons and suggested-fix lanes; this is not a zero queue. Connector readback
succeeded: 86 open candidates, 53 needing review, 1 accepted but not incorporated,
47 incorporated or closed, 4 deletion eligible, and no unrecorded suggested-fix
lane or lane-PR item. Categories overlap. No unrelated triage was performed.
No live provider test or paid model evaluation is authorized by this plan.

## Resume checkpoint

Implemented Universal 20.5.47, SHA-256
`771c9d8319650617ac62caeb1c2eb1e658f43736db6b6d261933458ebae55ad8`,
215,841 bytes. Independent review found and resolved two overconstraints:
genuinely new evidence can justify revising an obsolete plan without undoing an
intentional user exclusion; comparison fields apply only where relevant. No
remaining substantive conflict was found in the bounded diff.

Typecheck and build passed. The 35 affected protocol/history test files passed
all 404 tests on final bytes. The complete local gate returned 8,078 passed,
13 failed and 9 skipped: eleven failures were obsolete current-version/selector
expectations, and two were environment limits (Docker unavailable and tsx IPC
listen denied). The obsolete expectations were updated without weakening any
assertion; the affected semantic delivery/control tests and new integrity test
then passed 38 tests, with the seven current-header assertions checked separately.
The complete local gate is not green. Exact hosted verification remains required;
do not turn the two environment failures or nine skips into passes. A source/loader
check does not test model behavior.

The connected production manifest still reports baseline build
`35457322235fc5f77eaa77ac56d624b7cd430533` and Universal 20.5.46. Source changes
are not a live release. No behavioral model evaluation has been run.

Next: resolve the verification result, publish the exact reviewed source PR,
and continue through the applicable protected review/release path. Preserve the
distinction between written guidance and demonstrated model reliability.
