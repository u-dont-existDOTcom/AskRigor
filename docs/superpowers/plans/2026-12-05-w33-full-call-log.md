# W33 sign-in diagnostics and full call log

Owner decision, 5 December 2026. Stack this draft on the W24 branch. Keep the authorization advertisements, protocol and tool catalogs unchanged.

1. Observe actual MCP replies and transport challenges. Project a fixed sign-in reason, the sent challenge code if present, and signature-verified JWT facts into the anonymous log. Derive any full-log account key from an accepted sign-in or an independently signature-verified JWT from the trusted issuer. Never grant access based on this diagnostic path.
2. Keep full arguments and the result text and structured content for active dev accounts and accounts with a saved yes. Check consent before encoding the payload, and again under the account lock in PostgreSQL. A preference or status change blocks older queued writes. An off choice or revocation removes the rows in the same transaction.
3. Cap each payload at 256 KiB and keep the first 200 admitted calls per account per UTC day. The byte bound leaves room for ordinary result text and the cap keeps the upper payload volume around 50 MiB per account per UTC day. Results bigger than the byte cap get a visible UTF-8-safe cut marker. Both logs expire within 30 days.
4. Use the existing Atlas account form's session and CSRF checks. Extend the restricted operator reader with anonymous counts and a terminal-only account mode. Review the OAuth scope and audience hypotheses and the separate reader rollout in the draft description.
5. Verify signatures and anonymous stored fields with signed synthetic JWTs. Verify caps, preferences, revoke, retention and role isolation against a disposable PostgreSQL. Run the tests referencing changed functions, compile and run the full gate, then check the catalog bytes before the draft goes up.
