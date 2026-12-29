# Exact owner-review proposal paging (18 December 2026)

## Scope and measurements

Follow up on #651, now in main. Large valid filed proposals must not be refused
or have fields silently omitted. Measure the existing registered owner-review
tool on main 3fca76b5 first. The filed synthetic at-cap study and review-map
fixtures yielded respectively 25,988 and 25,178 UTF-8 bytes of proposal JSON.
The result before the additional text copy measured 26,160 and 25,350.
The earlier 52,241 and 50,621 figures counted both representations together;
they were not the text-only view. As documented in docs/claude-connector.md,
both at-cap proposals fit each client view and must remain whole. Only truly
oversized proposals page; the large no-map review exercises that path.
Measured again through the actual filed fixtures after the fix (UTF-8 bytes):

| Filed fixture | ChatGPT combined | Text only | Structured only | Whole non-ChatGPT |
|---|---:|---:|---:|---:|
| At-cap study map | 26,220 | 26,160 | 26,081 | 55,687 |
| At-cap review map | 25,410 | 25,350 | 25,271 | 53,659 |

Both return the original, whole proposal and text.
These measurements use actually staged, validated and filed test proposals,
not a sample of production data; no production access was used.

## Contract

Small proposals retain the original result. Oversized proposals return exact
UTF-8 JSON fragments in proposalPage, including the view digest, existing
payload digest, proposal ID, byte boundaries and total size. Both structured data and text give the exact status nextCall and numeric
contiguity instructions: start at zero, each start equals the preceding end,
the final end equals totalBytes, and all view hashes match. Concatenate the
fragments unchanged; no model-side SHA computation required. An 8-hex CRC32
transcription check binds the view hash, start and mode; it is not an
authorization credential. The separate SHA-256 view identity remains unchanged. Fragments cannot cut a UTF-8 scalar. Measure each client view as the other tools do, with 1 KiB headroom below
MCP_RESULT_MAX_BYTES for the unshaped text plus data (the text-only copy and
structured-only view). Preserve the ChatGPT combined JSON size check; for other
clients the whole shaped reply stays below 150,000 bytes. Every continuation reauthenticates against the
existing owner grant and rereads the proposal, without caching or persisting
anything. If the view changes, discard fragments and start again. Decisions
retain their existing reviewed-payload digest checks; subsequent pages of
decision acknowledgements use read-only status and never replay a decision.

No new package, tool, published tool schema, protocol version, data collection,
storage, or change to contributor/Atlas/shared-answer authority is involved.

## Tests

Registered-tool regressions reconstruct the exact proposal, including Unicode,
escaping, related/preflight/promotion fields where present; both client shapes
must stay below the wire budget. Exercise stale views, invalid offsets,
unauthorized continuations and decision acknowledgement paging. The existing
end-to-end contributor staging and filing tests now measure the shaped size
and read all pages. Include the motivating large no-map review (eight
fingerprints with thirty components and thirty cointerventions each).
