# W130 — request-cost measurement (part 1)
Base: `b9233fa3f8ad6e9655287d23ea1581f3ee3b60db`.

- [ ] Hosted profiling only: cold first request, hundredth request, serial 300-request distributions and mixed 1/8/16 concurrency, by route and request.
- [ ] Post measured PLAN; coordinator decision required before any runtime code changes.
- [ ] After agreement: attack design, implement agreed change, pin byte equivalence and isolation, deterministic work-count guard, same-host before/after comparison, design record and hosted verification.

The measurement is deliberately separate from application code. Use invented accounts, synthetic signed tokens, real local HTTP and PostgreSQL where available, no provider calls or live endpoints. Gemini has no inspect tool; label its HRP index separately. State missing or unmeasurable shares rather than assigning them by guess. Do not change limits, switches, deployment, package dependencies or public language.
