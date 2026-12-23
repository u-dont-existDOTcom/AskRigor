# Unified AskRigor service credits — executable offline contract, 18 December 2026

Owner outcome: one purchased AskRigor balance across optional research services, instead of requiring people to buy separate balances, memberships, or API keys from every supported provider. This extends the [30 November paid-access design](2026-11-30-model-calls-planner-test-and-credits.md) and draft #731's owner credit monitor. It does not create a competing payment system. The basic research protocol remains free; private-mode entitlement, promotional credit, purchased credit, actual provider funds, and local caps are different things. Existing switches and cost limits stay in place.

## Product and operator view

Sell research services (not transferable provider credits or raw API access). A person should see one account-bound credit balance, available versus held, an exact service price or maximum before agreeing, and a simple receipt stating what optional service was provided. The service may use one or multiple approved suppliers; the supplier's credentials and price units stay behind AskRigor. The user can still use their own AI, their own external tools and free routes, without being forced to top up. A service must be demonstrably useful and permitted on that user/app before being offered. Do not use credits to bypass personal subscription terms, access limits, provider privacy rules, or local safety limits. The user does not buy a token or currency redeemable in another provider's account.

Operator sees each supplier workspace/funding source separately: usage/limits, actual balance if documented, reset/expiration, status/observed-at, holds, actual costs (even failed calls), overrun, and warning. Don't turn a usage cap into a claim about prepaid cash. Replenish only through provider console with explicit owner approval. Monitor unknown/stale balances rather than guessing.

Pricing is not approved. Measure per-action direct provider cost (including failed attempts, retries, pagination, model tokens and scraper compute/data), payment fees, refund/chargeback exposure, and support/hosting; check worst-case tail and break-even, not only the average. Test service availability and benefit before setting a quote. Keep credits as integer units with an explicit conversion/pack price, not a dollar promise across all provider balances. Display independently purchased pack balances/receipts on AskRigor's website. No surprise provider overage is passed to the user. Price versions must be stable for accepted operations. Future production must support refunds/currency/taxes/chargeback handling and legal/processor review; suggested purchased credits carry forward while promotional grants have disclosed terms, subject to owner approval. User-paid and owner budget funds remain separate.

## Provider evidence and next authorized read-only integration

Official public documentation reviewed 18 December 2026; no provider account, API key, balance query, or real payment used. Matrix is not a commercial-license grant.

| Pool | Verified reading/interface | Correct interpretation / next step |
| --- | --- | --- |
| Apify | [GET /v2/users/me/limits](https://docs.apify.com/api/v2/users-me-limits-get) contains monthly cycle, current usage and max USD use; [monthly usage](https://docs.apify.com/api/v2/users-usage-monthly-get) adds usage by authorized account. [Limit update documentation](https://docs.apify.com/api/v2/users-me-limits-put) distinguishes prepaid from overages. | Read headroom, not prepaid funds. Prefer a restricted read credential if permitted; otherwise owner snapshot. Do not call PUT. [Acceptable use policy](https://docs.apify.com/legal/acceptable-use-policy) restricts resale of platform features without written approval. Obtain explicit confirmation for the proposed bundled research service if required; review each Actor and source's terms. Not yet a paid service. |
| Venice | [GET /api/v1/api_keys/rate_limits](https://docs.venice.ai/api-reference/endpoint/api_keys/rate_limits) documents accessPermitted, rate limits, USD, DIEM and BUNDLED_CREDITS separately. | Show three pools; missing field unknown; permission is separate. Do not sum or infer currency conversion; nextEpochBegins is not an expiry for every pool. Verify funding type and commercial terms before connecting retail. |
| OpenAlex | [Authentication/usage docs](https://help.openalex.org/api/authentication/#keeping-tabs-on-your-usage) specify free GET /rate-limit, daily budget, remaining/used, prepaid balance and individual reset time. [Error handling](https://help.openalex.org/api/errors/) lists allowance headers. | Use account-specific reset (not UTC midnight, changed on 16 Dec 2026). Separate daily allowance and prepaid USD; never expose raw response—the response can echo the API key. A 503 means lookup failed. Take readings without creating research calls; do not log key-bearing URL, response body or raw headers. |
| Anthropic | [Usage and cost analytics](https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api) reports historical organization usage/cost; [Admin key scope](https://platform.claude.com/docs/en/manage-claude/admin-api-keys) can manage organization; [subscriber credits](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers) describes billing console credit balance. | No documented authoritative current prepaid wallet endpoint established; use owner-entered timestamped console aggregate, optionally reconcile costs with a safe narrowly scoped organization credential. Do not grant a server broad admin access just to monitor. Confirm funding eligible for third-party commercial services; owner personal credits not presumed resellable. |
| Google / Gemini / YouTube | [YouTube quota and compliance](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits) has separate search, upload and general quotas; Pacific reset. Existing Gemini local allowance and video ledgers from #731. | Console readings, not purchased USD. Actual Cloud quota and Gemini funding route need verified account/project scope; do not infer from local cap or default values. |
| InfoAccess, Reddit, other AI apps, source tools and development/hosting | No additional authorized account-specific reading established here. | Separate account/owner and native quotas, verified documented interface only where useful; otherwise manual dated owner reading or unknown, never store personal logins. |

The test-only provider projections validate documented Apify, Venice and OpenAlex shapes against synthetic responses and preserve only selected scalar fields and observation times. Fifteen-minute freshness is a provisional display default; expired periods and malformed/unavailable readings are unknown. No credential, raw payload, network, scheduling, cookie or new runtime route. A later read-only integration needs a dedicated restricted credential and owner approval for any new live external call; no paid probe. Track other providers as unknown rather than blocking approved free services.

## Payment + spending contract tested offline

`tests/fixtures/unified-credit-wallet.ts` is an executable specification, NOT a deployable wallet. Fake IDs, prices and funding units, no real cards or secrets. An order's price/amount/currency/product/account are fixed by the server. Fake verified payment snapshots exercise duplicate, reversed-before-paid, mismatch, and pending events. The fake verification flag is not cryptographic validation; actual integration must verify Stripe signatures, retrieve canonical payment state, bind session/order/payment ID, and use idempotent transaction records. [Stripe fulfillment](https://docs.stripe.com/checkout/fulfillment) and [webhooks](https://docs.stripe.com/webhooks) cover fulfillment and delivery behavior. Don't grant from browser return or a single unverified event.

Prototype reserves all needed provider pools and the account's quoted credit amount atomically within one in-memory transaction. Only a new reservation signals permission to dispatch. The in-memory model does not send a request. A retry returns the existing status. Success settles the fixed accepted service price; unusable result or abandonment releases user hold without erasing provider cost. Unknown provider consumption retains provider hold; separate reconciliation, late result fencing. Full reversals invalidate only their own purchase lots; spent credits go to reconciliation, not another unrelated paid lot. Multi-provider reservation and interleaved attempts verify single-process invariants, not database concurrency. A real wallet needs PostgreSQL transaction/locking, immutable journal, unique IDs, signed/verified provider events, queue/deadline recovery, crash/restart tests, negative/partial/refund/dispute handling, payment currency/legal terms/refund controls, audit without research content and explicit handling of receipts and privacy. A simulated price or pool does not authorize any supplier or actual sellable action.

[ChatGPT plugin guidelines, commerce](https://developers.openai.com/plugins/plugin-guidelines#5-commerce-and-monetization) currently exclude selling digital credits in plugins, including indirect upsells. Existing paid accounts may sign in, and information about availability is permitted within guidelines; no purchase flow or link to start checkout inside ChatGPT. Keep independently accessed website billing separate and verify each app's current rules before offering access. No bypass.

## Money rules to decide before any real payment

These are proposed rules embodied in the offline fixture, not approved customer terms.
All named cases below are in `tests/unified-credit-postgres.test.ts`; the alternatives
need the owner's decision before using real money or dispatching to a supplier.

| Proposed fixture rule | Executable evidence and decision still needed |
| --- | --- |
| Refunding already-spent units records debt against the refunded purchase; other lots stay spendable in full. | “partial refund/chargeback withdraw only their purchase lot; debt recorded after consumption” checks available 100 beside debt 10, then 30, and a further reservation against the other lot. Decide whether to recover that debt from later purchases, hold further paid service, or handle it manually. |
| Money refunds revoke the floor of the **cumulative** refunded proportion in whole credit units, not individually rounded refunds; a sufficiently small refund revokes zero and a full refund revokes all units. | “official signed notifications reconcile registered attempts, exact cumulative money refunds and replacements” checks the cumulative rounding and full-refund behavior. Decide fractional-credit treatment and how it is explained on receipts. |
| A disputed purchase goes on review hold, leaves unrelated purchases available, and abandons affected work; the fixture has no automatic release when a dispute is won. | “disputed canonical purchase suspends only that lot and abandons pending work without granting again” and “a dispute receipt must be coherent and review hold cannot be requeued to release by technical reviewer”. Decide who may release a hold after verified resolution, and on what evidence. |
| After cancellation, including cancellation triggered by a refund or dispute, a late usable result never debits the customer; the supplier's actual cost still counts. | “cancellation fences late success; provider costs retained, no customer debit” and the partial-refund/chargeback case. Decide the user-facing cancellation and recovery terms; no later automatic charge is proposed here. |
| A coherent pending refund does not itself revoke finished units. If a payment company's reported cumulative refund includes pending money and disagrees with the sum of completed refunds, the canonical receipt is invalid. A terminal event with a not-yet-terminal refund also waits for canonical evidence. The inbox tries three times, then retains a review item if the inconsistency persists. | “official signed notifications reconcile registered attempts, exact cumulative money refunds and replacements” (coherent pending refund), “authenticated refund hints require the current canonical receipt to catch up, without trusting hints as funds” (terminal hint), and “exhausted incoherent receipt becomes an attention item; only reviewer can requeue technical failure” (bounded retry). No offline fixture proves how a real payment company reports pending refunds. Decide review/retry and customer treatment after that receipt contract is established. |

## Verification and next steps

At the original in-memory checkpoint, `db82f469f`

- Test-first tests failed for absent fixtures, then passed. Added cancellation/duplicate dispatch regressions failed before repair; then green.
- Build with Node 24.18.0; 11 wallet tests, 4 provider-interpretation tests, 17 existing registry tests passed (32 total). Test files only, no runtime use.
- Independent same-family read-only source review of initial prototype found no blockers; aggregate integer overflow regression added, failed before repair, then green. Pending checkout attempts require canonical real order binding; OpenAlex values are provider-reported, not a derived formula whose prepaid semantics are unverified.
- Future: cross-family review before live billing, PostgreSQL transactional proof of concurrent reservations and webhook validation, verify provider-specific commercial eligibility and current pricing, select initial optional services with measured cost/quality, decide pack terms/refunds/retention with owner. No publication/activation/merger/real provider call/payments in this draft.
- Apify shadow remains distinct (#730, checks green): actual paired app trial must run on an isolated owner-only advisory build, decision-only, zero external retrieval; no production activation. No such isolated app endpoint was verified in this turn.

## Fix-round verification — 23 December 2026

The reviewed draft head `895f34e58d4332901c29ccbc88f6d1c9d743142a` passed
[hosted deterministic verification](https://github.com/u-dont-existDOTcom/AskRigor/actions/runs/51228421870)
(9,667 tests passed, 59 skipped) and the independent
[PostgreSQL acceptances](https://github.com/u-dont-existDOTcom/AskRigor/actions/runs/51228421821).
The credit step now runs real disposable PostgreSQL cases in CI and fails if the
expected named cases are missing or not passed: 43 database cases passed before
restart and six after the same disposable database restarted. The checkout suite
also retains the original wrong-host, session-revocation, expiring-quote and
exact amount/unit checks. The added second-read expiry test at
`f13dd57ed267faeadf7d18c962ba9823a1fdaa4a` uses a replay clock; all six
checkout tests pass. Removing just the session-expiry admission guard returns
303 instead of the required 403, and the test fails. No runtime, monetary contract,
SQL, package or lockfile changes were made in this follow-up round. The current
draft's exact-head hosted result is tracked in the pull request; historical counts
above are not presented as a result for later commits.
