# Ordinary reasoning rules: coverage and narrow repairs

Status: COMPLETE — the requested canonical rule update is merged, released and verified through the connected app and installed package; behavioral effectiveness was not evaluated.

## Task contract

The owner asked on 1 December 2026 to add the previously collected reasoning
rules where AskRigor does not already have them, then look for further rules
motivated by reported everyday logic errors. The collection contains fourteen
rules. The target is canonical protocol coverage, with honest separation between
written instructions, deterministic delivery checks, observed model behavior,
and a live release.

Baseline: main `35457322235fc5f77eaa77ac56d624b7cd430533`; isolated branch
`codex/ordinary-logic-rules-20261201`. Baseline Universal was 20.5.46, SHA-256
`e313306b09da7e359ea326a44c3850af020acbb2550c30bb2cddf46dc6074d9e`.

## Coverage and implemented change

The canonical Universal and HRP audit found ten rules substantively covered.
Four received a narrow clarification in their existing owner sections:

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

The initial scratch environment used Node 24.22.3 and dependencies copied from a
local checkout with identical package and lockfile hashes. The exact repository
pin, Node 24.18.0, was subsequently found through the laptop route; hosted
verification passed for the reviewed head and merged source. The initial
`npm run lessons:status` attempt hit a local tsx IPC permission error. Running the
same script with `node --import tsx` returned `auth_unavailable`; these historical
local results were not zero queue counts. Connector readback succeeded: 86 open
candidates, 53 needing review, 1 accepted but not incorporated, 47 incorporated
or closed, 4 deletion eligible, and no unrecorded suggested-fix lane or lane-PR
item. Categories overlap. No unrelated triage was performed. No paid model or
live-model behavioral evaluation was run.

## Release checkpoint

Implemented Universal 20.5.47, SHA-256
`771c9d8319650617ac62caeb1c2eb1e658f43736db6b6d261933458ebae55ad8`,
215,841 bytes. Independent review found and resolved two overconstraints:
genuinely new evidence can justify revising an obsolete plan without undoing an
intentional user exclusion; comparison fields apply only where relevant. No
remaining substantive conflict was found in the bounded diff.

Local typecheck and build passed. The 35 affected protocol/history test files
passed all 404 tests on final bytes. The initial complete local gate returned 8,078 passed,
13 failed and 9 skipped: eleven failures were obsolete current-version/selector
expectations, and two were environment limits (Docker unavailable and tsx IPC
listen denied). The obsolete expectations were updated without weakening any
assertion; the affected semantic delivery/control tests and new integrity test
then passed 38 tests, with the seven current-header assertions checked separately.
That historical local invocation remains failed; its environment failures and
skips were not converted into passes.

PR #598 merged as `b75c13d93e94895983f0bbb5673d619e25c0dec3`. The exact
reviewed head `35c9be2fc13ea71fbe6f28f50d978fc342c9a073` and the merge share
tree `a3b5692b766a890a8cb857fb643c16a05d4e3e45`. Hosted verification and all
seven checks passed for that head. Full CI also passed for the merge, run
`46562519111`.

Production apply exited zero with `RELEASE_OK` for the merge. The deployed image
is `sha256:75f60325aef832cbc57aad0ffee5fbac01af9b47f99c0e4350b44a6385dc6757`.
Direct/public manifests and the connected app report the new build and exact
Universal bytes; HRP 20.6.49 is unchanged. The connector actually returned all
five changed sections in one complete page, independently hashed. Official
plugin reinstallation succeeded with its eight-file package receipt; the prior
package and registration remain available for rollback. Manual promotion found
no pending work in either queue, and the future timer trigger was verified at
release acceptance. See the [release audit](../../audits/2026-12-01-ordinary-logic-rules-production-release.md)
for exact image, source, protocol, package and rollback identities.

The exact public 35-tool catalog comparison passed, including the three
documented version-bearing description fields; catalog version
`0d6016087ee4bc5a`. The roadmap entry is recorded in source for the next site bundle. The live site
remains on its prior release: publishing all current site and deployment-script
changes would broaden this protocol-only task. The existing OAuth access policy
also excludes Custom GPT research Actions; this release preserves that policy.
No Custom GPT editor write or new GUI behavior run was performed. The synthetic
evaluation cases remain unexecuted, and no behavioral improvement is claimed.

Next: none for the requested implementation and MCP release. Any later behavioral
evaluation should use the paired cases and measure both errors and overcorrection;
it has not been run or authorized as paid work by this task. Resume by reading
this checkpoint and the linked release audit before proposing further changes.
