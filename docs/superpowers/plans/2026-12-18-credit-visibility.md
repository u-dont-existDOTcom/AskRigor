# Credit visibility and top-ups — draft, 18 Dec 2026

Owner request: monitor everything that requires credits so more can be purchased when necessary; let users purchase credits they themselves use. Complement the existing comprehensive [model-call inventory and paid-access proposal](2026-11-30-model-calls-planner-test-and-credits.md); do not introduce a second checkout, entitlement or spending authority.

## First increment: read-only owner monitor

Use the signed-in Atlas account page's existing authenticated owner identity; no change for ordinary accounts, no public balance, no new telemetry, provider requests, settings or spending. Display separate rows for provider credit (unknown unless independently reconciled), local caps and usage/reservations, and free quotas. Read existing Gemini scout (UTC month) and video (Pacific day) ledgers and the running planner/reviewer’s current UTC-day in-memory aggregate, including reservations. The monitor does not read their files or roll their day; failed saves while the process runs cannot make the displayed amount stale. A prior day or no spending today is zero; an unreadable or malformed initial count is unknown for that day. A restart can lose unsaved counts. This is local accounting, not a provider bill. Planner privacy/conflict/additions share the planner pool, not another balance. Preserve native units and reset times, distinguish configured cap from actual spendable balance, and never sum unrelated currencies or times. Label a local pool low at 80% used; a local exhausted limit does not itself imply buying credit would restore access. If provider accounting is not available, say so and identify the provider console or the required reconciliation. The monitor is not an authorization gate or a prediction of provider invoices.

The several existing credits and quotas are not fungible: Claude API monthly provider allowance, local daily planner/reviewer/judge and person reader limits, second reader provider, Gemini scout's local priced-equivalent cap on unbilled service, Gemini video time, YouTube daily API quota, OpenAlex free keyed/IP-shared credits, Reddit/InfoAccess free access, and separately owned subscription/tool allowances. The page says provider balances are not visible, shows available local amounts first, then the remaining local states and where to check at providers. Omit unbuilt user purchases, dev services, app subscriptions and Apify. The generic second reader may already use Venice; the dedicated route is a separate proposal. Never imply a connector has access to an external wallet. No changes to draft provider routes or shadow trial.

## Next increment: authoritative provider reconciliation and user credits

Separate provider pool from user balance, including provider/workspace, funding source, unit, scope, observed-at, period/reset, source/provenance and unknown/error. Use supported read-only provider balance/usage interfaces if available, otherwise a timestamped owner-entered snapshot (never secrets). Mask all account references; only owner sees totals, each signed-in account only its own credits and receipts. Show likely shortages/unknown balance in the existing account settings; alerts based on existing limits and observed balance; buy through the provider console, never automatically. No top-up may bypass a local safety cap.

For eligible optional services follow the existing paid-access plan: independently reached website checkout, verified paid webhook, integer monetary units, immutable idempotent grant/reservation/settlement/release/refund records, atomic user AND provider budget reservation, at-most-once charge, no charge for unusable result, no data transfer or send without separate approved consent. Show per-use maximum price before confirmation, balance and receipts; free route remains available and no charge for standard required AskRigor steps. Don't silently use another account's funds or conflate a subscription with an API balance. Payment metadata must exclude research topics, content, source URLs and health data. Do not sell credits for provider services AskRigor cannot legally resell or meter. Confirm current provider/app/payment rules and terms before launch. Owner provider funding is not a retail balance. Existing support donations do not grant credits or private entitlement.

No pricing, checkout configuration, new billing data retention, provider key, purchase, autotop-up, charge or public offering is authorized by this read-only draft. Before payment sandbox, agree the credit product/terms, refundable failure behavior and precise privacy boundary; re-use the existing plan, review and test with fake webhooks and concurrent reservations. Live provider balance verification and production changes require separate authorization.

## Verification
- [x] Owner-only rows; ordinary and development non-owner account content unchanged.
- [x] Local remaining/low/exhausted, missing/malformed/future and valid earlier day, units/periods, draft/not-integrated status; no balance inferred from cap.
- [x] Test owner-gated read invocation; no additional read of state files for non-owner; no provider calls or ledger writes.
- [x] Node 24.18.0 build; focused account, credit monitor and switch registry tests: 39 passed.
- [x] Independent read-only implementation review: no blockers; clarified dedicated Venice versus generic second reader, effective configuration versus switch, and local period wording.
- [ ] Hosted checks.

## Claude round 1 review (#731)
- [x] 1. Valid earlier UTC day resets to zero; future/malformed/unreadable stay unknown.
- [x] 2. Integer-unit threshold and amount display.
- [x] 3. Real reviewer state and cap.
- [x] 4. Provider balances not visible; numbered rows first; omit unbuilt rows.
- [x] 5. Plain wording.
- [x] 6. Real gate and edge tests.
- [x] 7. Default cap comes from the reviewer runtime; import its shared constant in fixtures, not a second production default. Merged main 3d17b6bf into the draft without conflict.

## Claude round 2 review (#731)
- [x] 1. A configured missing file (ENOENT) reads zero; no other error becomes zero. Both row outputs and a real absent file tested.
- [x] 2. Display dollars and cents (nearest cent, half up; positive amounts below a cent say less than $0.01). Statuses still use exact integer nano-dollars; rounding is disclosed, and video units unchanged. Tests pin both review examples and adjacent thresholds.
- [x] 3. Meaning-judge text describes only the configured daily limit, or its unknown/off state; spending remains unknown. No ledger or provider balance inferred. Tests cover enabled, unknown cap, and off.
- [x] Optional: distinguish the reviewer switch being on from the runtime being available; test invalid settings, shared cap and unreadable key, without a ledger read or model call.

## Claude round 3 review (#731)
- [x] 1. The running planner and reviewer provide the read-only UTC-day amount, including reservations, even when a state-file save fails. The page never interprets their files. An uncertain starting amount stays unknown for that day; day rollover is not triggered by a display read. Tests cover real features with fake clients and absent parent, read-only, stale, writable and unconfigured persistence, plus owner-only invocation.
- [x] 2. A single hasAmounts decision gates amount-specific limit text as well as ordering. No amounts are described for off, unconfigured, unknown, zero-cap or unavailable rows.
- [x] 3. The common paid-feature row logic distinguishes a switched-on but unavailable planner or reviewer from an off switch.
- [x] 4. Rounded numeric remaining equals the shown cap minus the shown used amount (not below zero). Exact statuses and positive sub-cent wording stay unchanged; video time stays in whole seconds.
- [x] 5. Gemini setup text covers the receipt configuration as well as the unbilled key; no zero-cap usage snapshot is requested; zero-cap meaning judge states nothing can be spent; curly apostrophe.
