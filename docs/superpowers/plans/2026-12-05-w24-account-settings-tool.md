# W24 account-settings tool wording

Owner answer 472a, 5 December 2026.

- Apply the approved description and six field edits to `manage_research_access`. Keep the guidance where the model gets the result, including the account-reference instruction and the choice to turn detailed lesson reports on or off.
- With `ASKRIGOR_INSPECT_REMINDER=enabled`, prepend the approved reminder to discovery results for active accounts on MCP surfaces with the settings tool, if their call record has no inspect in the last 60 minutes. Use a single existence lookup on the existing account and time index. Let inspect finish writing its existing record before replying while the switch is enabled. Keep the feature off by default and let discovery answer normally on lookup failure.
- Regenerate the frozen lists and inventory, compare their contents and versions, and verify the stale-list note. Gemini has its own catalog.
- Run the affected tests and the complete deterministic checks. Open a draft against main for review.

## Lookup cost

Local PostgreSQL 17.6 with 505,101 synthetic rows and a warm loopback connection. Each time represents one SQL round trip, measured 500 times per case after warming. The query returns one Boolean and uses the existing index for the account and time window.

| Rows in the account's last hour | Inspect | Median | 95th percentile |
| ---: | --- | ---: | ---: |
| 51 | Present | 0.334 ms | 0.422 ms |
| 50 | Absent | 0.271 ms | 0.328 ms |
| 5,000 | Absent | 0.682 ms | 0.774 ms |

The switch off adds no reads. Searches that already check active access reuse that check. A search open to everyone checks active access first for a signed-in account when enabled. These times measure the extra call-record read, with production latency left unmeasured.
