# Restricted transaction entry points — 18 December 2026

This is the `92df76c0d` checkpoint. Later offline tests cover checkout, signed notifications and recovery. The login itself receives trusted instructions. Only the adapter checks the processor signature.

Continuation of [the durable credit fixture](2026-12-18-durable-credit-transaction-fixture.md), draft #734. This remains disposable test code, not production billing. One AskRigor balance covers approved optional research services; standard research remains free. No credentials, real payment, external call, price, migration, deployment, or merge.

## Proof

Real PostgreSQL logins have distinct entry points: a buyer is bound to its synthetic account via immutable-to-that-login role bindings and session_user, can read balance and reserve/cancel only that account's operations; the owner can read aggregate provider capacity but cannot read user orders or change balances. The trusted payment adapter can apply a verified canonical snapshot and cannot call worker or buyer functions or access raw tables. The trusted execution worker may claim and settle operations for the matching account, not grant credits. None of these logins has direct ledger write grants. Private helpers are not executable by callers.

Read and write SECURITY DEFINER functions now have separate non-login, non-superuser owners with explicit table privileges. No schema creation grant after installation; no direct UPDATE/DELETE/TRUNCATE grant on the journal. Writer functions pin search_path with pg_temp last. Administrator still creates the test schema, seeds fake orders/quotes/pools, and inspects state; no production credentials. Two buyer logins demonstrate identities with separate seeded balances, not the application's actual auth/session mapping. Worker and payment roles are trusted service principals, not end-user roles or evidence that real upstream receipts are authentic.

All financial mutation logic previously in the TS administrator transaction wrapper now lives in the shared database command functions. The existing synthetic notification adapter validates the exact fake envelope and injected canonical snapshot before invoking the restricted payment login. Both the regression harness and restricted command tests exercise the same SQL, not separate ledgers. Tests use real separate PostgreSQL connections, not SET ROLE. The immutable journal, row mutex, atomic lot and provider holds, duplicate notifications/dispatch, cancellation, actual overrun, reversal and database restart remain.

## Local run

Node 24.18.0; cached pinned PostgreSQL image with isolated random container/volume and loopback port:

- `timeout 360 bash scripts/run-unified-credit-postgres-fixture.sh`: 12 actual SQL checks plus one connection-isolation check across both phases (13 distinct). Initial 12 passed/one phase-skip; restart 2 passed/11 phase-skips; one isolation check runs twice. The prior test-first missing writer-login path is now implemented.
- `timeout 1800 npx vitest run --maxWorkers=2 tests/unified-credit-wallet.test.ts tests/provider-observation.test.ts tests/unified-credit-postgres.test.ts tests/switch-registry.test.ts`: 33 passed (32 previous + isolation), 12 explicit DB phase skips. Across actual DB + regular suite = 45 distinct focused checks.
- `timeout 1800 npm run build`: passed.
- Added adversarial tests: wrong price, duplicate reservation, forged session attribute and temporary mapping table, cross-account cancellation/operation binding, forbidden helper calls/role escalation/schema creation/raw mutations; incorrect canonical buyer and duplicate payment binding; worker account mismatch, duplicate claim, missing/negative/fractional/string costs, and idempotent cancellation. Valid operations still complete and unaffected account funds/holds remain intact.

## Still required before production

The canonical revision and HMAC envelope are test-only semantics, NOT processor SDK verification, event ordering, true payment status or monetary refund mapping. Official processor library/API adapter, server-authenticated principal-to-account mapping, pool/connection credential design and role lifecycle, trusted worker receipt reconciliation, exact currency/minor-unit and refund/dispute handling, replay/outbox/unknown external-send behavior, audit and recovery, real supplier balance reads and commercial rights, approved price and user terms remain open. Quote IDs are fixture-wide service quotes, not production user-specific expiring quotes. Benchmarking contention is also open. No live processor/provider access, paid probes, pricing, or activation is implied. The provider monitor is separate draft #731; source-fit advisory #730 remains a separate default-off draft and its paired real app trial is unrun.

The older doc records the previous read-only checkpoint; this file supersedes that checkpoint's writer limitation only for the test-only implementation.

## Independent review

Same-model-family read-only review of the SQL/TS/tests found no blocking fixture defect. Confirmed explicit trusted search path, non-login owners, revoked public execute, buyer session identity, private helpers and serialized transactions. Review emphasized that the trusted processor/worker roles can fabricate their inputs if compromised, that global operation collision messages can expose existence, and that a single mutex/idle transaction can cause contention or denial of service. Production requires authenticated receipt/worker boundaries and opaque operation errors, timeouts, and contention tests. No cross-family review.
