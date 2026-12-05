# W24 account-settings tool wording

Owner answer 472a, 5 December 2026.

- Apply the approved description and six field edits to `manage_research_access`. Keep the guidance where the model gets the result, including the account-reference instruction and the choice to turn detailed lesson reports on or off.
- With `ASKRIGOR_INSPECT_REMINDER=enabled`, prepend the approved reminder to discovery results for active accounts on MCP surfaces with the settings tool, if their call record has no inspect in the last 60 minutes. Use a single existence lookup on the existing account and time index. Each extra read and inspect’s wait for its own write is capped at 300 ms. Discovery answers normally when either read fails or times out. Inspect can reply while a slow write finishes in the background. The reminder is a separate opening text block so JSON remains intact, and also appears in the runtime field `inspect_reminder`. All affected published discovery schemas already accept this field. Content-only errors keep their original payload. The switch defaults off.
- Regenerate the frozen lists and inventory, compare their contents and versions, and verify the stale-list note. Gemini has its own catalog.
- Run the affected tests and the complete deterministic checks. Open a draft against main for review.

Three result wording changes go beyond the original wording task and stay in the build:

- Dev-account inspect explains that a regression run can turn findings-card saving off and back on while keeping the final check, caveats and answer the same.
- Paid-private status results explain that saving the findings card, research map or lesson feedback takes the person's yes for that answer.
- The plain-answer request says to give the same research target to the discovery tools and `finalize_research`. Inspect now also carries that request in `plain_answer_request`.

## Lookup cost

The original run used PostgreSQL 17.6 with 505,101 synthetic rows and a warm loopback connection. The three measured accounts had separate keys from the background history. Each time represents one SQL round trip, measured 500 times per case after warming. The query returns one Boolean and uses the existing index for the account and time window.

| Rows in the account's last hour | Inspect | Median | 95th percentile |
| ---: | --- | ---: | ---: |
| 51 | Present | 0.334 ms | 0.422 ms |
| 50 | Absent | 0.271 ms | 0.328 ms |
| 5,000 | Absent | 0.682 ms | 0.774 ms |

### Reproducing the measurements

Use a fresh tmpfs-backed PostgreSQL 17.6 container bound to a loopback port. Apply the repository's call-record migration
`0032` and the account migrations `0009`, `0011`, `0013`, `0015`, `0016`, `0020`, `0023`, `0028`, `0031`,
`0033`–`0036` and `0044`, replacing `__SCHEMA__` with a test schema. Use a fixed clock of 5 Dec 2026 at 00:00 UTC.
Give 1,000 synthetic free accounts keys from 1 through 1,000 rendered as zero-padded, 64-character hexadecimal.
Insert 500 `search_pubmed` calls per account, one every ten minutes starting ten minutes before the clock.
Add 50 calls for each of accounts 1 and 2 and 5,000 for a paid account with key 1,001, one every 0.6 seconds going
back from the clock. Account 1 also gets one `manage_research_access` / `inspect` at 30 seconds before the clock.
The paid account has an active, unexpired entitlement. Key 1,002 has no account row. Run `ANALYZE` on all three tables.

Run the exact statements in `PostgresResearchCallRecordStore.hasRecentInspect`,
`PostgresResearchContributorAccessStore.getAccount` (without the failed-search preference), and, for the paid account
only, `hasActivePrivateEntitlement`. Use Node's `pg` pool with one reusable loopback connection. For the call record,
pass the account key, the clock minus one hour and the clock. For account access, time the account statement and,
where applicable, the entitlement statement in sequence as one observation. For each case, warm up with 30 calls,
then take 500 sequential `performance.now()` timings covering each full database round trip. Sort ascending and take
the 250th and 475th observations.

| Case at review | Statements | Median | 95th percentile |
| --- | ---: | ---: | ---: |
| Call record, 56 rows in the last hour and inspect present | 1 | 0.328 ms | 0.426 ms |
| Call record, 55 rows and inspect absent | 1 | 0.293 ms | 0.362 ms |
| Call record, 5,000 rows and inspect absent | 1 | 0.743 ms | 0.915 ms |
| Account check, active free | 1 | 0.228 ms | 0.282 ms |
| Account check, active paid and entitled | 2 | 0.412 ms | 0.469 ms |
| Account check, unenrolled | 1 | 0.208 ms | 0.244 ms |

The switch off adds no reads. Guarded discovery reuses the existing access check. Public discovery adds the account
check for a signed-in caller and proceeds to the call-record read only for an active account. The measurements
cover database round trips on synthetic data. Production latency was left unmeasured.
