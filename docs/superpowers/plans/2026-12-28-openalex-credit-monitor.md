# OpenAlex credit visibility and account linkage

## Scope
- [x] Owner-only credit dashboard reads a fresh, sanitized provider snapshot.
- [x] Validate size, schema, reset/observation timestamps, numeric consistency; missing/stale/invalid => unknown.
- [x] Test parsing and read-only file handling with synthetic amounts. No provider requests or spending from this dashboard.
- [ ] Full hosted deterministic CI and review before merge.
- [x] Add the read-only directory mount to the production overlay and verify the reader on the host in isolation.
- [ ] Install the production read-only directory mount (not a single-file mount, since snapshot writer replaces the file atomically) and ASKRIGOR_OPENALEX_CREDIT_SNAPSHOT_PATH, e.g. /run/infoaccess-credits/openalex.json; use existing owner-only route. Check dashboard with sanitized snapshot.
- [ ] Build and verify account linkage and unified-credit settlement; do not activate paid downloads until the prerequisites below.

## Contract
JSON version 1: provider "openalex", observed_at/reset_at ISO UTC strings, daily_limit_usd, daily_used_usd, daily_remaining_usd, prepaid_remaining_usd (nonnegative finite numbers, with null allowed for unknown prepaid only). Refresh periodically; reader treats snapshots older than 15 minutes or past provider reset as unknown. No credentials, per-user balances, article identifiers or research content.

## Account and settlement bridge (not deployed)
The existing InfoAccess credential is shared and cannot attest to a distinct person. A stable verified AskRigor account ID must be issued through an expiring single-use server-side OAuth/linking exchange tied to the authenticated AskRigor account and InfoAccess connection; do not trust a caller-supplied ID, arbitrary token label, or rotating connection ID as a person. Existing legacy users receive a visibly shared migration allowance. Linked free non-developer accounts receive five actual archive download attempts per UTC day; developer entitlement is attested separately server-side. Cached or non-OpenAlex PDFs do not consume that allowance. Do not cap all users collectively at five.

A production wallet is needed: before an over-free-limit archive attempt reserve credits for the account against a versioned provider price in a transactional ledger with idempotency key (operation ID + provider route). Deny if balance is insufficient, no verified account, ambiguous pricing or unavailable ledger. Commit actual provider charge after a definite billed response; release only when known not billed. Resolve ambiguous interrupted requests through reconciliation rather than retrying or double-debiting. Provider and user accounting remain separate; never debit a shared key. Purchased balance, expenses, remaining free attempts, and disputes must be visible in the user's dashboard; operator provider balance stays owner-only. Production thresholds, price/markup, checkout, refund policy and reconciliation require actual approval and testing before charging.
