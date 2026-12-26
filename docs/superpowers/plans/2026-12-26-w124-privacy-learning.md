# W124 — privacy level and conversation learning (F17)

- Base: accepted #841 plus exact accepted #838, merged first. Keep #745 and #748 unchanged.
- Port the account privacy setting and private passage preview only to the current account page. Minimal by default; other choices remain independent. Do not revive the old, blocked source-first continuation or paid planner.
- Port optional follow-up learning and sign-in/account controls, unticked; only active dev free contributors on full ChatGPT/Claude checks. Use #838 input scrub; remove learning acknowledgments from account histories. Follow-up declaration never adds a blocking check. Add only receipt distinctions from #762.
- Two separate off-by-default dev switches; learning requires both. Apply 0063 and 0069 after 0088, without modifying the original 63 migrations. Hosted verification only, synthetic fixtures, no provider or release. Test empty and reconstructed live schema, existing account defaults, actual row-lock ordering, stale tabs, mode/revocation, off/malformed follow-up, closed-list rule names and reasons and unchanged frozen tool lists.
- Owner review: confirm defaults for existing/new accounts; separate Learn Mode remains as in #841. Source glossary/continuation absent; no automatic sharing. Word ledger in notes W124-files/WORDS.md. Do not activate before #838 is live and rollback and public-site switch configuration are checked. Both the value and monotonic choice revision are compared, including when the value returns to the same value after two saves.


## Future release notes — required check, not a release or an authorization

- [ ] Confirm the #838 history scrub is the live rollback target before learning can be turned on.
- [ ] Publish and verify the static development-trial paragraph at the actual public /privacy response before activating either trial switch. It is true when the switches are off or on. Only the research server reads the two switches; no Caddy settings or template are needed. No activation in W124.
- [ ] Owner decision for new and existing accounts: in both groups without a saved choice, Minimal means only totals if separately opted in; Balanced would additionally permit the closed-list rule details if opted in; Personalized would additionally make manually selected passages available from an existing record. None starts learning or sharing automatically.
