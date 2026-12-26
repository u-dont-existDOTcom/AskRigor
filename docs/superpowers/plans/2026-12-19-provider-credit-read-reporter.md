# Opt-in provider balance reader (development only)

The owner needs a consolidated view of supplier credits, separate from customer credits and local spending caps. The owner-only account monitor (#731) deliberately has no provider requests. The unified-credit draft (#734) uses offline fixtures. Neither is changed here.

This increment is a one-shot command using existing, explicitly selected credentials in an authorized isolated environment. No service, cron, UI, automatic purchase, wallet debit, new key, credential transfer, or deployment. A result belongs to the credential used, not necessarily the AskRigor runtime's account. Do not import it into an owner view as an AskRigor balance until that binding is confirmed; retain time and provenance and mark stale/unavailable observations. Missing inputs or failures are unknown, not zero.

Official interfaces (verified 2026-12-19):
- [OpenAlex authentication and usage](https://help.openalex.org/api/authentication/): GET /rate-limit is free, supports bearer auth, returns daily budget, daily use, daily remainder, separate prepaid balance, and the account-specific reset. Response may contain a key; never emit it.
- [Venice rate limits](https://docs.venice.ai/api-reference/endpoint/api_keys/rate_limits): GET /api/v1/api_keys/rate_limits with bearer auth returns access, USD and DIEM balances and next epoch. Not a generation endpoint; the reference does not separately promise a zero-priced call. Confirm authorized no-cost access before a live Venice read. No live Venice request in this increment.

Run these dry checks with Node 24. Neither sends a request.
```sh
node scripts/read-provider-credits.mjs --provider openalex
node scripts/read-provider-credits.mjs --provider venice
```

A live read requires separate approval for that provider and call. Only then append `--read` to one command. In the module API, only the Boolean `read: true` opts in. A string such as `"false"` leaves the reader off.

The explicit read takes only ASKRIGOR_CREDIT_READ_OPENALEX_KEY or ASKRIGOR_CREDIT_READ_VENICE_KEY respectively, supplied by the operator's already authorized environment, never command arguments, guessed account, alternate key, or repo file. Use a trusted runtime with HTTP/debug tracing disabled. Do not paste secrets into chat, shell command lines, git, or reports. Do not route through a proxy with request logging. A missing key returns unknown without calling anything. Each request uses the provider’s fixed HTTPS endpoint and an eight-second timeout. The reader rejects redirects and stops after 512 KiB. There are no retries.

The result names the fixed public endpoint even when a read fails. It omits credentials, response bodies and exception text. The OpenAlex check accepts an exact key echo or a matching prefix and suffix separated by three dots, with at least three visible characters on each side and at least one hidden character. A mismatch or unfamiliar format gives an unknown result. Matching the visible ends cannot establish account ownership.

Missing or malformed amounts, nonzero amounts rounded to zero and integers outside JavaScript’s safe range stay unknown. Ordinary decimal amounts are approximate. The reporter preserves a genuine zero and keeps the currencies separate. Use it for monitoring only. An explicit read exits with code 1 if the result is partial or unknown.

For an initial test use stand-in responses including actual zero, missing fields, malformed data, echoed credentials, rejected requests, redirects and oversized responses; exercise the actual CLI's no-read/no-key path. Existing provider accounts remain manual until authorized credential-local reads can be demonstrated. Apify, Anthropic, Gemini and the remaining providers stay as separately labeled unknown/manual rows pending an appropriate read-only account interface. No payment or checkout behavior changes.
