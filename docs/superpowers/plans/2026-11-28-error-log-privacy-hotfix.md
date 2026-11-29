# Error-log privacy hotfix for release K+L

- Project paper identifiers from provider-confirmed identity fields and allowlisted provider response fields. Keep only allowlisted numeric search filters.
- Record a fixed source name at provider dispatch. Keep screened words only for matching attempts and suppress words for refusals.
- Hold the account row lock through the log insert. Apply sign-in notice writes only while the account and preference match the handler's read.
- Classify Atlas attempt failures and blocked forum reads in the log. Check the delivered HRP page spans before issuing a core receipt.
- Exercise all seven findings with synthetic fixtures and run the scoped Vitest files offline on Node 24.18.0.
