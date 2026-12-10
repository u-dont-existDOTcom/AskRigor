# W17d: the sense check read by the person's own AI

The owner, 30 November 2026: "yes build sense check". On 8 December 2026 the owner said no paid reader on
AskRigor's side is needed for now (the quotation is in [design decisions](../../design-decisions.md)). This rebuild
starts from main and takes draft 591's caller route by removal: AskRigor reads no draft itself.

- [x] Take the caller route: the sense-check module and its history, the `inspect` guidance, the `finalize_research`
  result, later-input parsing, the check-report vocabulary and the skill line, with their tests.
- [x] Leave out the separate provider draft, its merge and the provider policy entry.
- [x] Remove the server reader, its switch, mode `server`, the repair without a caller review, the caller
  replacement of a server result and the compact Gemini hook. A request for a server reading gets one explicit
  sentence and is never a clean result.
- [x] `ASKRIGOR_SENSE_CHECK` takes `off` (default), `dev` or `on`; no deployment sets it.
- [x] The instruction says when the readers read, how the same passing draft comes back, what a repeated round
  does, and how to check each CLI's billing before using it as a reader.
- [x] Rewrite the privacy map section for the caller route; document the check in the
  [final-check docs](../../final-check.md#sense-check-read-by-the-persons-own-ai).
- [x] Tests: the whole caller route through the handlers, the explicit sentence without a network call, no
  provider in the module graph, and the explorer replay unchanged against main.
- [ ] Owner decisions: whether and when to set the switch, and a route for apps that cannot start a subagent.

The development evidence and earlier review dispositions are kept in the
[whole-answer review plan](2026-12-03-whole-answer-review-reliability.md) and its
[development record](../../audits/2026-12-03-sense-check-development.md).
