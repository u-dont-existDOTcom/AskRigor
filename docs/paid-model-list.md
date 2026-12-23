# Optional paid planner / reviewer model-list configuration (draft)

Both the new shared-list route and the separate OpenAI fallback are off by default. Existing feature switches, account gates, caps and modes are unchanged. This is not a release authorization.

A deployment-managed, read-only JSON file is read at call time by `paid-model-settings.ts`. Use schemaVersion 1, last_checked_utc (ISO UTC), one benchmark/version for comparable scores, ceiling (input/output/cacheWrite/cacheRead USD per million tokens, search USD/use), models (id, provider, exact accepted names, effort high/medium, scores by effort, prices, maxInputTokens), chain (ordered IDs), callers (exact names and scores by effort), and allowedFallbackPairs (ordered reviewed model pairs). No model name is built into the new routing code.

A candidate list is Opus 5.6, Opus 5.5, then GPT-6.2 Sol separately. The provided candidate input/output prices are 4/20, 4/20 and 2/10 respectively; these and the cache/search rates, compatible Claude pairs, and each model's **maximum aggregate billed input tokens including retrieved pages and all search iterations** must be reviewed before use. Missing prices or unknown IDs invalidate the candidate. A response's otherwise unknown model price uses the file ceiling. File ceiling cannot exceed code-owned maxima (input 10, output 50, cache write 12.5, cache read 1, search 0.02). Exact benchmark-version/effort comparisons must be supported; unknown or ambiguous callers do not qualify for OpenAI. Neither a list edit nor model declaration changes existing account access.

Each admissible chain holds worst-case input at the dearest input class, output including thinking (8,000), and at most two searches per model attempt. Planner/review existing persisted counts are used separately within the existing combined ceilings; no new allowance. A call cannot run if the hold cannot be saved or does not fit. A provider's actual bound/rates must be verified during the coordinator's measurement before enabling; large worst-case holds may exceed today's cap. The planner's existing optional search retry is another chain with its own hold and the original deadline; no retry follows an explicit failed/refused chain. No last-known-good disk file is created. A failed reload can use the last approved in-memory snapshot only while its own check date is at most 14 days old. An expired snapshot blocks listed calls without a restart; its date is retained only for stale health reporting. Health field paid_model_list reports status and whether a usable snapshot was retained. The field is present in /healthz while the list switch is on; release verification must account for it in any external monitors comparing that payload.

## Release question (proposed, not authorized)

Before enabling either new route, confirm the measured high/medium effort, time and output limits, approved list/price/input bounds, unchanged existing ceilings and which existing accounts/routes are eligible. Before enabling OpenAI, verify both companies' applicable retention/processing terms (including Anthropic workspace compatibility and any zero-retention qualification), the separate private-file configuration and notice materiality/acceptance. Proposed person-facing notice: "If enabled, AskRigor sends your question, relevant messages and quick answer or draft (including health details and enabled learning history when applicable) to Anthropic. If its eligible models explicitly refuse, your question may be sent to OpenAI only when its model is stronger than the AI you're using. Anthropic may retain the material for 30 days unless zero retention applies; the applicable OpenAI retention terms must be stated in the released notice. Ordinary research can continue through your own AI." No paid measurement or external transfer is authorized by this draft.

## Offline verification — 23 December, F3

The provider adapters were exercised with invented questions and in-memory files/clients; no provider traffic or paid inference was used. All five deliberate single-check removals turned a targeted test red (exit 1), then the original source was restored:

| Check removed | Red test (relative file) |
|---|---|
| Cap admission (`before + amount > state.cap`) | paid-model-chain.test.ts: outstanding reservation retained across restart |
| Strict model eligibility (allow equal score) | paid-model-policy.test.ts: exact caller name/effort and equal rejection |
| Provider-prefix validation (accept any token) | paid-model-chain.test.ts: swapped/shared provider files |
| Independent OpenAI switch | paid-model-policy.test.ts: file cannot enable a recipient; switch-off eligibility |
| Timeout is not refusal | paid-model-chain.test.ts: never steps down after timeout/error/non-refusal |

Restored suite: 20/20 tests across paid-model-chain, paid-model-policy, and paid-model-integration. Integration includes refusal ordering, default off, unknown caller, misplaced OpenAI with switch off, bad list, swapped invented tokens, non-refusal in another language, empty/cut-off/error/timeout, existing persisted spend, and review once-per-question. This validates the offline routing and deterministic accounting, not API availability, quality, maximum billed token bounds or current retention terms.
