# Gemini final check

Owner answer 440a authorizes the local build and verification, followed by Claude's review of the receipts and a Gemini test before any release decision.

- Keep the existing Gemini catalog and behavior with the switch off. Freeze the enabled catalog and check the exact wire size and both other connector catalogs.
- Issue a signed, expiring Gemini run at the signed-in HRP index. Sign evidence projected from each participating result. For protocol pages, record the current artifact and the returned canonical byte ranges. Prove full-text continuity from same-run page receipts and bind audits to that chain.
- Check declared source identity, links, and depth against the receipts. Report unmatched other links and protocol evidence gaps. Return a draft digest and a line for Gemini to relay. Keep the request and verification in memory and avoid the call-record and storage paths.
- Verify the receipt, Markdown, pagination, switch, and catalog boundaries with hermetic tests. Record the local gate and leave the branch for the independent review.

`ASKRIGOR_GEMINI_FINAL_CHECK` defaults to `off`, which preserves the previous 24,484-byte Gemini catalog. The enabled catalog serves 24 tools and measures 24,452 UTF-8 bytes using `Buffer.byteLength(JSON.stringify({ tools }))`. The `/mcp` and `/mcp/claude` catalogs retain their existing definitions. Gemini users reconnect once to pick up the enabled catalog.

The Gemini route issues a run token after a successful signed-in HRP index load. The token expires after 30 minutes. The signing context binds the authenticated subject, route, and fresh run nonce. Only the 18 participating protocol and research tools accept the optional `run` parameter. Gemini collects `gemini_receipt` from each result and uses the same run for any corrected draft. The checker rejects duplicate receipts within one submission and receipts from a different account, route, or run. A check on a corrected draft may reuse valid evidence from that run until it expires.

The checker consumes server-issued evidence and the submitted draft in request memory. It performs no call-record lookup, makes no model calls, and stores no new data. It signs the byte ranges returned for the exact canonical protocol version and counts an exhausted full-text read only when same-run page receipts cover the entire document. Other links without receipts appear as notes. A declared key source requires a matching link and receipt. Protocol and research-step gaps are notes.
