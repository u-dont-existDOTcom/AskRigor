# W17d: the sense check read by the person's own AI

The owner, 30 November 2026: "yes build sense check". On 8 December 2026 the owner said Venice is not needed
for now (the quotation is in [design decisions](../../design-decisions.md)). This rebuild starts from main and
takes draft 591's caller route by removal: AskRigor reads no draft itself.

- [x] Take the caller route: the sense-check module and its history, the `inspect` guidance, the `finalize_research`
  result, later-input parsing and the check-report vocabulary, with their tests.
- [x] Leave the skill line ("Follow active `sense_check` guidance.") out of `skills/askrigor/SKILL.md` while the
  switch is off, so the installed plugin package stays as released. The line and its test in
  `tests/plugin-package.test.ts` return in the change that sets the switch, whose release reinstalls the package.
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
- [x] GPT's review and fix round, 12 December 2026 (nine points): the readers start only after a pass with no
  research pending; an identical draft cannot be reported as repaired; the second reader's candidates are labelled
  by position, not by the first reader's own IDs; the Claude sign-in is checked before any text is supplied; the
  ordinary reviewer's inputs are as on main; a malformed mode cannot lose the ordinary result.
- [x] Merge main's plain guidance (W45, `ASKRIGOR_PLAIN_GUIDANCE`): both sides kept; the two switches are
  independent.
- [x] Merge main's switch registry (#671): the `sense-check` entry in `docs/switches.json`, off and not released,
  and a `// switch: sense-check` marker before each of its checks.
- [x] A `later_inputs.sense_check` sent where the switch does not hold stays in the call and gets the note main
  gives any unknown later input, not silence (Claude's review, finding 7).
- [ ] Owner decisions: whether and when to set the switch, and a route for apps that cannot start a subagent.
- [ ] Owner decision before the switch is set: which flagged problems the writer is told to fix or dispute. As
  built, only those a reader at another company confirms with the same kind of problem; one confirmed with a
  different kind stays an open note.
- [x] The instruction's words after Claude's review of the fix round (findings 1, 3 and 4; the switch is off, so
  nothing live changed): the Claude reader's status must have no `apiKeySource`, and no `ANTHROPIC_API_KEY`,
  `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_USE_BEDROCK` or `CLAUDE_CODE_USE_VERTEX` may be set
  for the run, with account details from the status kept out of the declaration; the sentence on repeated model
  calls names the draft review, the second reader, the meaning judge and the dossier privacy reader; the second
  reader's prompt calls the positional IDs and passages "hints only" again, which moved the rubric ID to
  `5c91f9ea…`.
- [ ] <a id="before-enabling-sense-check"></a>Also before the switch is set (Claude's review of the fix round, 12 December 2026):
  - Run the two readers once on the planted and clean passages with the final second-reader prompt: no reader run
    has used it, nor the fix round's wording before it.
  - [x] Finding 2: `prepare_second` with the bound first reply returns the exact usable candidate array without
    using the attempt; a mismatched second binding returns the same array without using the attempt. The caller
    adds it to the unchanged first-reader input instead of receiving another copy of the whole draft. A plain
    `caller` declaration with first alone remains the existing fallback when no independent verdict is available.
    The registered-tool regression checks preparation, mismatched binding, retry and the one-attempt boundary.
    Reader rubric, company independence, verdict criteria and ordinary final-check gates are unchanged.
  - [x] Finding 8: inspect sends the full instruction only under `sense_check.instruction`. The brief reference
    in the text summary gives no sharing permission. The structured payload reaches ChatGPT directly and
    text-only clients as JSON, without repeating the instruction in the summary or `next_step`. Paid-private
    consent wording is unchanged. Registered-tool tests check both client views on free and paid-private fixtures,
    one copy of the instruction, and the 40,000-byte text budget.
  - The skill line returns with the change that sets the switch (above).

The development evidence and earlier review dispositions are kept in the
[whole-answer review plan](2026-12-03-whole-answer-review-reliability.md) and its
[development record](../../audits/2026-12-03-sense-check-development.md).
