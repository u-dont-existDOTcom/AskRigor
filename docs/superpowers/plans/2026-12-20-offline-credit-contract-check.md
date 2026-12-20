# Offline credit contract review, 20 December 2026

This round checks whether one account can use a single service balance without being billed for a failed service,
a duplicate receipt or a reversed purchase. The supplier can incur a cost even if the buyer owes nothing.
Those two records have to remain independent when a response is lost or a process restarts.

1. Compare the in-memory wallet with the database for pending payments and reversals that affect more than one purchase.
2. Check account identity, timing and freshness when the simulated supplier fails or reports a correction.
3. Check that payment adapters cannot claim one another’s records and that a stale transaction cannot grant credit twice.
4. Check the authenticated sandbox forms, private account views, checkout history and recording limits.
5. Give each correction a failing example. Rerun the isolated database, including a real restart, and the full suite.
   Compare the descriptions in the earlier reports to the paths exercised today. Report what remains untested.

Use the existing test-only Stripe package at the approved exact version. Use synthetic orders, injected observations
and loopback services only. Do not install a route, payment method, price, real account, credential or provider.
The planned checks do not authorize an actual purchase, balance request, service dispatch or deployment.
