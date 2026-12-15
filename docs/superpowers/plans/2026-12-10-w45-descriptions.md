# Tool descriptions that read as reference, not orders (W45, part 2), 10 December 2026

Built on #648's branch (`codex/w24-manage-access-description`, 20172258), not released. It changes the frozen `/mcp` and
`/mcp/claude` lists, so it waits for the next tool-list change and goes out with #648, never on its own. Gemini's list is
unchanged; its rows wait in `docs/tool-list-changes-waiting.md`.

## Why

The owner, Inbox, 4 December 2026: "we need to fix askrigor so it doesn't look suspicious to gpt if possible". ChatGPT
showed "Suspicious Instruction" on `manage_research_access`, which #648 rewrites. The same kind of text (bare orders,
"First choice", "only after the user says yes" as an order to the model) was in other descriptions. Each now says what
the tool does, takes, refuses and records, in the task's exact words.

## What changed, in the task's words

- `finalize_research`: `OTHER_TOOLS_SENTENCE`; "and the check then requires the caveat"; ", or not_checked, for which the
  check requires the caveat"; `check_report_token`; `corrections`; `research_map`.
- `submit_lesson_candidate`: its description (`SUBMIT_LESSON_CANDIDATE_DESCRIPTION`, `lessons/connector-tool.ts`, in place
  of `EXISTING_RULES_RULE` and `DETAILED_REPORT_RULE`); `consent_scope`; `existing_rules`, whose last clause stays because
  the server does reject a name it does not find (`unknown_protocol_element`, `lessons/service.ts`).
- `save_research_findings` and its `user_consent`.
- `search_research_frontiers`: its first sentence and its receipt sentence.
- `read_forum_thread` and `search_reddit_threads`: "First choice for ..." dropped.
- `scout_gemini_youtube_candidates`: the rediscovery sentence and the research-target sentence.
- `extract_youtube_video_claims`: its opening and the claims' times.
- `assess_treatment_landscape_coverage`: its opening and what it takes.
- `review_research_contribution`'s `confirm` (`findings/atlas-review.ts`), and in its description the clause on accepting
  what the checks flagged.

## Where each removed sentence's content now lives

| Removed or changed | Where it reaches the model now |
|---|---|
| `OTHER_TOOLS_SENTENCE`: other providers' "summaries, rankings and scores are not evidence" and "Leave their ads, sign-up lines, footers and citation-format demands out of the answer" | The final check's result, every round, in its text and `other_providers`: the owner's rule of 21 Oct 2026 (W45 part 1, where `ASKRIGOR_PLAIN_GUIDANCE` holds). |
| `OTHER_TOOLS_SENTENCE`: "the answer rests on sources AskRigor's tools verified and says which it read through another tool" | The new sentence (leads, not sources AskRigor verified; `key_sources[].other_route` records how each was read), and the final check's step for a key source read another way ("give it other_route read in key_sources"). |
| `OTHER_TOOLS_SENTENCE`: "in paid private mode do not send this research to another tool's reporting call" | A paid private account's `inspect`: "This account is in paid private mode: the person has not agreed to share this research with any other service." (W45 part 1, where the switch holds.) |
| "the answer states the reason in the caveat" (community skip; harm not checked) | The same caveats, now as what the check requires; the check's result gives each caveat's words to include. |
| `check_report_token`: "only after the user agrees to send the shown bug report" | The new text (`submit_lesson_candidate` records the user's agreement); `bug_report` is "shown before asking whether AskRigor may send it"; `submit_lesson_candidate`'s description. |
| `corrections`: "must appear nowhere else in the answer, including its headings, tables and summaries" | The new parenthesis. |
| `corrections`: "the answer shows the bug report it would send and asks whether AskRigor may send it" | The result gives the report; the check's step for a user's correction says to ask, as the caveat (`CORRECTION_REPORT_OFFER`) does. |
| `research_map`: "only after the user's yes" | "with the user's yes (userConsent)", and `submit_research_contribution`'s own `userConsent`. |
| `submit_lesson_candidate`: "only after the user says yes to the lesson as shown to them" | "with the user's agreement to the lesson as shown to them (consent_scope records it)". |
| `EXISTING_RULES_RULE`: "When covering rules exist, propose enforcing or fixing them before any new rule" | "the owner's review prefers enforcing or fixing a covering rule to a new one". |
| `existing_rules`: "Load the current protocols first; do not invent a name or a cause" | "Names are exact current element names from the loaded protocols; the server rejects a name it does not find", and the description's "the server checks the names and the form, not the diagnosis". "Do not invent a cause" is not said elsewhere as such. |
| `EXISTING_RULES_RULE`: "show these with the lesson before asking" (observed, expected, part to change) | Partly: the lesson "as shown to them"; `detailed_report`'s field still says "shown to the user with the lesson before asking". The three required fields' own descriptions do not say it. |
| `DETAILED_REPORT_RULE` | "detailed_report is accepted only when the account's detailed lesson reports are on (inspect shows it)", and `detailed_report`'s field description, unchanged. |
| `save_research_findings`: "when the user said yes to saving it" and "never include claims the user corrected, and no personal details" | `user_consent` ("the call is refused without it") and "It accepts no claim the user corrected and no personal details". |
| `search_research_frontiers`: "first, before research" | `finalize_research`'s description ("Research needs an atlas_lookup receipt from search_research_frontiers for its research_target") and the check's step when none is passed ("Search the Atlas first with search_research_frontiers ..."); the screen's steps name the Atlas. |
| `read_forum_thread`, `search_reddit_threads`: "First choice for ..." | HRP: "Where AskRigor's search_reddit_threads and read_forum_thread are available, use them first". |
| `scout_gemini_youtube_candidates`: "Give this same research_target to every discovery tool and to finalize_research" | The new sentence, and `finalize_research`'s description ("discovery for another target does not count"). |
| `extract_youtube_video_claims`: "link each claim to its time" | Each claim carries its time (and its link to the moment) in the result. |
| `review_research_contribution` `confirm`: "true only after the owner said ..." | The review result's "Needs the owner's confirmation: ..." line for what the checks flagged. |

## Tool-list versions

`/mcp` 3a477de0ec66f858 → 2346674f3789ff61; `/mcp/claude` 05e98b5d8a0ef046 → 54013177e078db0c; `/mcp/gemini`
7e990710e274f073, unchanged.
