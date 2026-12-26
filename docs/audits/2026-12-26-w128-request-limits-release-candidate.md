# W128 — account request limits, next release candidate (#813)

Draft only; not a production release record. Base ec627a6a9f3864613dd4e4342792771cf28d57f7.
Owner direction 26 December 2026 supersedes 579b; numerical proposal question 586 is pending.
The sole policy table is `MCP_REQUEST_LIMITS` in `apps/research-mcp/src/config.ts`.

- All verified MCP surfaces share short and daily debt and live account permits. Free and paid daily debt refills continuously, not at midnight. Dev has no daily charge.
- Dev list wins without an account DB read. Active paid mode and active entitlement are both required for paid; everything else free. Background single-flight classification with at most two in-flight reads, bounded 10,000-key cache and minute refresh; unreadable falls back to last known or free. A cold paid account begins free until the read completes. Expiry is not guaranteed during DB outage or refresh saturation.
- Debt refills under the old known policy until the change is observed; absolute debt is carried forward, even if it exceeds the new capacity. Existing daily debt continues to decay at the last limited rate while dev. Existing live permits finish; a downgraded account cannot acquire until below its new cap.
- The existing #809 bearer slot/sign-in/address count/public slot order is preserved. A refused token spends an address token even if public slots are full. Verified account limit refusals spend neither short nor daily debt.
- 429 rate_limit_exceeded, 503 concurrency_limit_exceeded; existing numeric JSON-RPC code and symbolic message unchanged. Retry-After is seconds, also in error.data.retryAfterSeconds and the repeat instruction in error.data.message. Concurrency uses two seconds as a retry suggestion, not a reservation. Rate wait assumes unchanged kind and no intervening charges.
- Per-process bounds only; hard-cap LRU eviction and restart reset counts; no global RPM limit, persistent quota, fairness guarantee or claim of distributed attack resistance. No new package, setting, provider call, tool-list or protocol text change. Site terms already refer generically to rate limits; no conflicting numeric statement found.

Hosted acceptance required at the exact new head; no release or production checks authorized by this record.
