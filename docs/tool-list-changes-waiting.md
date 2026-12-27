# Changes ready for the next tool-list change

The tool list may change again (the owner, 22 November 2026, lifting the freeze of owner answer 189a). Each change
costs every app one Refresh, so fixes that need the published list are collected here and go out together in the next
release that changes the list, with what each would change and what holds meanwhile. That release's record says the
apps need one refresh. Fixes that fit the later shapes, the runtime enums, results or the protocol are still made at
once.

The forum-reader build included the unified `description_only` spelling, PMID/PMCID-only full-text acquisition, and
`caveats` wording and behavior under every check status.

| Waiting change | Why it needs the list | Meanwhile | Found |
|---|---|---|---|
| `review_research_contribution`: say that a saved card waits for the quick-answer test, where it now says a free contributor's card is published as soon as it is saved. | The description is in the frozen list. | Owner answer 240a publishes less than they say, so nothing is shown that the notice doesn't cover. `docs/atlas-quick-answer-test.md` has the real behavior. With `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled` (the owner, 17 Nov 2026) a saved card's findings show at once, as the description says, and this row closes once a release turns it on. | 4 Nov 2026 |
| `read_forum_thread`: declare `_meta["anthropic/maxResultSizeChars"]` 250000 in tools/list, so Claude Code shows a thread read of up to 250,000 characters inline instead of saving any result over 50,000 to a file. | The key is in the tool's tools/list entry; Claude Code reads it nowhere else. | `apps/research-mcp/src/result-size-limits.ts` holds it, with each large tool's measured bound, behind `ASKRIGOR_DECLARE_RESULT_SIZES=enabled` (off): the release that turns it on rewrites the frozen lists with it on. Protocol pages, full-text pages, video audits and the Atlas lookup are paged under 50,000 already; `get_youtube_comments` needs a page size before any size can be declared. | Server fix 3, 17 November 2026 |
| `manage_research_access` `plainAnswer.claims`: say "the points of it the person would act on, decide by or repeat as fact (usually 2 or 3; verdicts on the question's premises first)" in place of "Its main claims", once owner answer 413a's research half is on for every account. | It is published text. | Where `ASKRIGOR_CLAIM_ACCOUNTING` holds (off, not released), inspect's request and the registration's result say so, beside a published description that asks for the main claims; whether the two wordings pull apart in an app is for the test round to see. | AskRigor#520 (413a's research half), 24 November 2026 |
| `finalize_research` `plain_answer_comparison`: publish each entry's `source_sentence` (the study's own sentence a point rests on, copied whole and exactly) and say in `sources` that a study read here counts when it was audited, read in full or read as its abstract, once owner answer 416a is on for every account. | It is published text and a published field. | Where `ASKRIGOR_CLOSING_COMPARISON` holds (off, not released), the comparison's later form takes `source_sentence` at the top level or in `later_inputs.plain_answer_comparison`, and the registration's result and the check's notes say so, beside a published `sources` description that names only audited studies. | Owner answer 416a, 27 November 2026 |
| Update the publication wording in `review_research_contribution` to read “Eligible findings on an ordinary free contributor’s card receive publication numbers at save. Visibility depends on the Atlas display and safety checks. Developer findings stay private even in free contributor mode. Only a supervisor’s `accept_finding` or `edit_finding` on the inspected card publishes the corresponding finding as checked. Rejection publishes nothing. `publish_cards` accepts up to 20 eligible cards, including earlier research, and refuses both paid-private cards and cards marked for supervisor review.” | Both passages are in the published description. Combine this correction with the quick-answer wording above when the list next changes. | The server already enforces both holds. Developer enrollment alone never marks a finding checked. | Review of #684, 13 Dec 2026 |
| `finalize_research` `key_sources.read_depth`: add that `full_text_read` may also be the AI’s own declaration of an outside full reading for `lead_only` with `other_route: read` and an accepted lead. | The description is published in tools/list. | The acquisition result and final check explain the exception; it earns no AskRigor full-text or audit credit. | AskRigor#709, 16 December 2026 |
| `finalize_research` `full_text_search`, `lab_preparation` and `intervention_identity`: say that research declared outside health and safety in `later_inputs.health_question` is not asked for them (`full_text_search` and `intervention_identity`: unless a key source is biomedical), where they now say they are required or needed when `key_sources` is non-empty, once owner answer 482c's declaration is on for every account. | It is published text. | Where `ASKRIGOR_HEALTH_DECLARATION` holds (off, not released), `inspect`'s request and the registration's result say what the final check asks. | Owner answer 482c, 9 December 2026 |
| `acquire_open_full_text`: replace "Records expanded public-copy searches with public_copy_search; lead receipts require exact DOI and known-title queries without technical failures." with "Report in public_copy_search only the public-copy searches you actually ran, for the exact DOI (or PMCID/PMID without a DOI) and the known title. A completed lead also needs a call in which no fetch failed for a technical reason (an outage, rate limit, timeout or network error)." | The sentence is in the published description. | The result guidance says to report searches actually run; a declaration checks the query strings, not whether the caller ran the search. The tool list, receipt conditions and protocol are unchanged. | 16 December 2026, P281 replay follow-up |
| `lookup_atlas`: publish the per-finding `also_called` result field (the matching tag names or other names for alias-assisted results). | It is a published result field; the frozen tool list changes only at its next authorized refresh. | The runtime result already carries it with reader pages on; unknown fields are allowed by the existing published result shape. | Review of #792, 24 December 2026 |
| `finalize_research` `answer_draft` blocking-check description: replace bare “retractions” with “whether a statement taken back earlier in this conversation is still in the answer”. | Built in W219B for this authorized refresh; retain the row until the release record. | The gate checks the AI's withdrawn statements, not whether a paper has been withdrawn. The separate `check_retraction_status` tool checks publication records. | #861 review, 27 Dec 2026 |
| Both `finalize_research.input.carried_state` descriptions in `tool-reference-catalog.ts`: replace “observations, retractions, outcomes” with “observations, statements taken back earlier in this conversation, outcomes”. | Built in W219B for this authorized refresh; retain the row until the release record. | The signed same-conversation carry state already contains the AI's own retracted statements; it is not a paper-status registry. | #861 review, 27 Dec 2026 |

## Later agreement words — not part of this change

The Terms and the accepted free-use agreement both say “everything that ties it to you is removed” when a findings
card is deleted. Revisit the pair together: the Privacy page says “everything in the card system that ties it to you”
and separately explains that logs or research records may still hold copies. A new agreement text asks every person
to agree again; that deletion sentence remains unchanged in both here. The Roadmap's paid-use sentence is already right.
(#861 review, 27 Dec 2026)

| W146: `audit_youtube_video_community` optional `comment_search_words`, separate per-step sought counts and last-step deliberately sought comments, compact `next_call` arguments in the form supplied by the caller (including its signed run if present) and situation-first guidance; open published output unions as `anyOf`. | The inputs, result fields, guidance and open-union shape are published; all four frozen lists (MCP, Claude, Gemini enabled and lean) change from the prior accepted integration. Batch with the next release: one refresh per app. | Older lists can use `later_inputs.comment_search_words` where they have `later_inputs`; the Gemini enabled list has the direct field. Wordless steps remain blind and explicitly not searched. A searched step with unread comments gives counts only; up to 24 selected IDs are carried for refetch alongside the blind sample on the terminal step (up to one additional normal provider batch). Runtime parsing stays strict; a client retaining the draft’s exclusive output union can still reject a searched result until refreshed. No release or refresh has been made here. | W146, review of #859, 26 December 2026 |

| W151: delete only the word `stateless` from `audit_youtube_video_community`'s full published description. | The description is published; MCP version 984b8321b4fffcdc → 197c979b7a180d8b (354988 → 354978 bytes), Claude fefb652a97fd2444 → ce304af45481be42 (417890 → 417880 bytes); lean 2b3c93cf3055b09e and Gemini 08a9b7ce2ce1aeb9 unchanged. | The existing field carries the short value; an older list still accepts it and the signed full-token fallback. No new fields or change to counts, sample, receipts or the Action. Batch with W146: one refresh per app, not a second refresh. No release or refresh here. | W151, 26 December 2026 |

## W116 — candidate only, not released

Today's four frozen lists and all pending rows above remain in force. The account-scoped candidate takes the two
publication/visibility corrections together, the existing 250000-character forum-result metadata on non-Gemini
surfaces, the outside full-reading exception, and the actual public-copy-search wording. The claim-accounting,
closing-comparison and health-declaration rows remain held until their named owner decisions or account-wide releases.
Gemini's compact candidate fixes #666's deferred text (complete protocol/version/digest descriptions, final check,
lesson wording), without adding/removing a parameter or enlarging its budget. Gemini's version-title/idempotent mark
is still held. No setting, mandatory field or runtime check changes in this trial. The [W116 ledger](superpowers/plans/2026-12-26-w116-tool-reference.md)
has exact current, old proposal and candidate tables, and the rollback and approval boundaries.

## W214 — third release draft, not released

The ordinary and Claude lists now carry the plain-answer short-ending description, the two publication
wording repairs together, the outside full-reading exception, and the actual public-copy-search wording.
The measured forum-size mark is declared by default in ordinary, Claude and lean lists (explicit
`ASKRIGOR_DECLARE_RESULT_SIZES=off` rolls back just the mark). The Gemini list is unchanged.
W146 and W151 are already included; the claim-accounting, closing-comparison field, and health-declaration
rows still wait for account-wide decisions 413a, 416a and 482c respectively. The `also_called` field is
not a wording repair; it remains for a separately authorized field publication. W116's account-scoped
candidate remains gated and its historical receipt is preserved; its obsolete comparison wording is
corrected too. No app has been refreshed or setting changed here.
