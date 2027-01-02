# InfoAccess account connection (opt-in)

The issuer uses the existing Atlas sign-in and current authenticated account session. The external service seals a fresh OAuth request, registered client, callback origin and retention in an authenticated encrypted handoff. The account confirmation derives the key solely from the verified Atlas session and does not buy credits or authorize a charge. Only a fresh authorization is linked; existing shared-key connections are unchanged.

Enable the issuer only when the matching InfoAccess consumer, its transactional account-link migration, and a real browser/PKCE acceptance test are ready. The variables are:

- `ASKRIGOR_INFOACCESS_ACCOUNT_LINK=enabled`
- `ASKRIGOR_INFOACCESS_ACCOUNT_LINK_HANDOFF_KEY`: a dedicated, random, canonical base64url-encoded 32-byte key also configured on InfoAccess.
- `ASKRIGOR_INFOACCESS_ACCOUNT_LINK_ISSUER_PKCS8`: the base64url-encoded DER PKCS#8 Ed25519 private key. InfoAccess receives only the corresponding SPKI public key.

The issuer is unavailable if the configuration or existing Atlas participation sign-in is missing. The issuer and consumer origins and handoff destinations are fixed to the production AskRigor domains. The handoff expires with the originating OAuth request, and the signed grant expires in two minutes. The InfoAccess consumer must atomically consume it with its original OAuth request and CSRF check.

Do not configure real keys in source, logs or a public dashboard. The controlled rollout must verify two different accounts connecting the same client, reconnecting, token refresh/revocation, quota isolation, and no paid balance mutation. No paid wallet activation is part of this change.

Deploy the matching public site policy with the issuer. The browser may send
the final form only to the fixed InfoAccess completion endpoint, and only
after a successful same-origin consent POST. A signed-out visitor follows a
sign-in link before consent so the identity provider opens in its own
navigation. Verify both that path and an existing signed-in session in a
browser. If either fails, turn off the consumer entry point first, then
the issuer. Keep the binding and quota tables intact during rollback.
