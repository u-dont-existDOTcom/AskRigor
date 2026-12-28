# Targeted omission review follow-up (development only)

Owner continuation: compare direct ordinary answer against minimal source-grounded anchored corrections by GPT and Claude on a matched frozen draft. Prior pilot had a useful but very slow full review and opaque block-ID transcription failures. Use deterministic exact-passage binding within the same packet; refuse ambiguity, absence, duplicate IDs and invalid anchors; preserve untouched answer bytes. No new MCP tool/schema, storage, blocking check, default switch, production inference or deployment. Claude subscription-only helper stays unchanged; any one-off authorized free-credit pilot requires independently verified remaining credit, provider-native bounded invocation and no API fallback. No paid call without these.

1. [x] Implement local exact resolver and targeted repair helper; dev guidance only, synthetic focused tests.
2. [x] Exercise actual MCP development endpoint in isolated worktree with fresh keyed cases, same source packet and draft, compare paired incremental elapsed times; no keys in provider prompt.
3. [x] Freeze and independently blind-grade outputs. Record actual receipts, limitations and anonymized aggregate, no raw evidence or account details on repo. Push checkpoints to draft only.

Session preflight: current UDA origin/main loaded; lessons queue 107 open, 5 review, 46 accepted not incorporated, 62 incorporated/closed, 5 deletion eligible; suggested-fix lane 0. Focused tests measured with current UDA observer. This is an incremental adaptation of existing claim-check mechanism, not a new general research architecture. No production or account changes.

Implementation checkpoint: 17 synthetic targeted tests green, prior connector/CLI/validator suites green, project typecheck green. Local CLI accepts only a frozen packet and proposed review; no net or model. Dev guidance advertises optional anchored minimal repair. Structural diagnostics never claim semantic correctness.

Follow-up checkpoint: legacy strict validator stays exact by default; explicit local `--resolve-unique` route normalizes a nonmutating copy, returns indexed binding diagnostics and reruns strict validation. Replayed prior private failed packet: strict still rejected three misbound references; opt-in resolved all three unique verbatim passages, complete, no unresolved. Synthetic ambiguous/absent and preservation tests pass. Plan reminder now explicitly offers the targeted alternative.

Completed diagnostic: [anonymized pilot aggregate](../../audits/2026-12-28-targeted-claim-completeness-pilot.md). All 3 paired arms live; no full-block gain, lower targeted latency than historical comparator, Claude faster than GPT here. All nine actual rule checks ready_with_limits. No default change or full release acceptance; no deployment.
