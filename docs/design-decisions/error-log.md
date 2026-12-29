## Research tool error log

<a id="research-error-log"></a>

**Keep a 30-day diagnostic log for failed MCP research calls and calls that take more than 10 seconds. Keep search words only for failed searches when the account has opted in.**

A row records the time, duration, tool, known app and provider-confirmed public paper identifiers. A failed call adds fixed error and location categories and the shape of filled argument fields. The existing developer-account list starts with the switch on. Other accounts start off, and a saved account preference takes priority. Search words require an actual attempt at an allowlisted provider and must pass identifier redaction and the privacy screen. Validation, authorization and privacy refusals keep shape only. The database locks the account row while it checks the preference and inserts an entry that can carry search words. Slow successes keep metadata only, including when a fallback succeeded. The tool catalog stays the same.

The log excludes accounts, user/session/request IDs, network addresses, credentials, tokens, headers, URLs, tool results, answers, source text and raw errors. YouTube-capable and unknown destinations keep shape only. · Decided 27–28 Nov 2026, owner answers 432 1b 2a 3a and 433a.

<a id="error-log-maintainer"></a>

**One read-only login for the maintainer, restricted to fault diagnosis through coordinator sessions on the server; weekly counts for the daily bug checker.**

The owner chose 438a on 28 November 2026, 19:26 UTC: “one read-only login for you as maintainer, used by your coordinator sessions on your server only to find and fix faults, and weekly counts (no search words) for the daily bug checker.” Not chosen: 438b (no login, each fault-specific read waits for his yes in chat) or 438c (same login without weekly summary).

The separate login inherits the NOLOGIN diagnostic reader group's migration-granted reads only. The coordinator's fixed command returns counts and unexpired error-log rows for an explicit UTC window; its weekly output contains counts by day, tool, outcome, kind, source and app, never search words, paper identifiers, or argument shapes. It does not give the bug checker a database login. Keep raw date-window output private, and use the separate weekly counts-only input. Subsequent migrations 0054 and 0055 extend that shared read-only group to the full-call-log SELECT and four research-record reading functions; reconciliation preserves those exact grants, not underlying record-table reads or writes.

Released 18 Dec 2026, with #726 at 3fca76b5: the maintainer login, the fixed reader and the weekly counts are live, and the weekly timer's first run is due on Mon 21 Dec 2026 at 00:00 UTC (docs/audits/2026-12-18-owner-answer-537a-production-release.md#boundaries). Owner answer 533 1a 2b (chat, 17 Dec 2026, 04:37 UTC) keeps the retained search words visible to the maintainer login and keeps the coordinator Unix account as root. The fixed command is a convenience, not an access limit, because through root the sessions can read the password, the full call log and the research records, as before. The password stays root-only, included in the explicitly listed encrypted secrets backup if that separately approved backup is activated (508, #679). The use approved in 438a started with the release. On 18 Dec 2026, owner answer 537 2a (chat, 00:17 UTC) approved the coordinator disclosure (including its full server access, transcripts on the owner's computer without automatic deletion, and Anthropic in the providers sentence), and owner answer 539 1a (chat, 01:09 UTC) approved the three consistency edits, which confine 30-day deletion to the error log on the server and explain that copies can remain in the local transcripts. The page words are pinned in tests and recorded in the privacy data map. · Decided 28 Nov 2026; review fixes 16 Dec 2026; owner answers 17 and 18 Dec 2026; released 18 Dec 2026.

<a id="search-word-screen"></a>

**Release the improved search-word screen and delete pre-fix error-log entries at release.**

Accounts that turned on **Keep my failed searches** keep words from failed searches that reached an allowlisted source and pass the stricter screen. Rarer identifier shapes can still slip through. The release kit deletes entries made before the fix. For every caller, signed in or out, the log keeps only provider-confirmed numbers for the paper a lookup or full-text request was about. Search result lists could reveal the topic for callers who never opted in, so the log omits them. · Decided 29 Nov 2026, owner answer 439b.

<a id="failed-search-opt-in"></a>

**Offer one unticked checkbox for the 30-day failed-search log when a person accepts AskRigor's notice.**

The notice page asks “Help fix AskRigor: keep my failed searches for 30 days”. ChatGPT and Claude ask the same question when showing the notice and send `later_inputs.keepFailedSearches: true` only after an explicit yes to that question. Accepting with the box unticked or without a yes in chat preserves the account's saved preference or default. If the account or preference changes during a notice submission, the page reports that the checkbox choice was not saved. The developer-account default stays on. Ordinary accounts start off absent a saved affirmative choice. Anyone with a research account can change the setting on their Atlas account page. · Decided 28 Nov 2026, owner answer 434a. On 26 Dec the unused general default is removed from the source candidate, not enabled or deployed; saved choices and the developer-account exception are unchanged.

Keep the current search-word screen and disclose on the privacy page and beside the notice checkbox that it leaves names in retained search words. · Decided 29 Nov 2026, owner answer 441a.

<a id="private-call-log"></a>

**Keep anonymous sign-in diagnostics for everyone and a private full call log for dev accounts and accounts that opt in.**\
The owner said, “well keep all the logs so we can figure stuff out, at least for me. and anyone who opts in”. The anonymous log keeps the MCP route on every failed or slow row and uses unknown_tool for a sign-in refusal that names an unrecognized tool. Its sign-in fields are a fixed reason, the challenge code if sent, and, when a JWT signature verified, its expiry and whole minutes overdue and two scope booleans. The fixed reason distinguishes expiry during a call and insufficient scope after transport acceptance. The separate full log keeps the derived account key, call metadata, arguments and the same sign-in facts. It keeps result text and structured content for tools other than YouTube tools. A saved choice overrides the dev-account default. Both logs keep rows for up to 30 days. Full rows have a 256 KiB payload cap and a cap per account per UTC day of 200 for other opted-in accounts and 2,000 for dev accounts. The private reader flags capped days for immediate fault diagnosis. Turning logging off or revoking access deletes that account's full rows. Revocation clears a saved on choice and preserves a saved off choice, so a returning account without a choice starts from its default.\
Not done: recording raw OAuth tokens, subjects, client IDs or headers, keeping full content for other callers, backing up either log, changing any OAuth advertisement or tool list, and publishing privacy wording before the owner's release decision. · Decided: 5 Dec 2026.

<a id="research-record"></a>

**Keep a private, durable account record of the research steps AskRigor receives.**

On 8 December the Claude session proposed a way for ChatGPT and Claude to send an optional research note with a call using their existing later inputs. The note records conclusions, the intended next step and its reason, and any outside source the app chooses to report. The record keeps Gemini’s calls and any notes Gemini sends, with the same YouTube exception as the other apps. Advertising note support waited for a tool-list refresh; Gemini's list offers it on six literature tools since owner answer 499a (11 Dec 2026). The owner will decide when the demonstrated record is ready to merge or release.

On 2 December 2026 the owner asked for enough research history to reconstruct the work and build on it later. On 8 December he made saving steps the first priority. Stage 1 records scrubbed MCP arguments in ordinary logged PostgreSQL tables, with the complete result for tools other than YouTube tools. A YouTube continuation token is saved only as a fingerprint. Pausing recording preserves earlier steps. A dev account keeps its record on revocation or another transition out of active status. An ordinary account with research to lose is offered a download and must confirm before the revoke tool erases it. A status change or older caller without that confirmation preserves the record. Explicit account-page deletion tells the person how many researches the confirmation covers. Dev accounts start on. Everyone else starts off and can choose on. A saved choice wins. The diagnostic log retains its separate preference, limits and expiry.

Attribute calls by signed research IDs bound to an account and registration, verified receipt bindings and supported conversation hints. A later final check can add a membership while the source stays in its original research. A signed, unambiguous target can connect a step to its registration before a final check. Many literature and full-text receipts carry no such target. Keep ambiguous or unlinked calls under the account and time. In the ungrouped timeline, registrations are chronological dividers only. The person can inspect folded steps, download one research or the entire account, and delete one or all on the private account page. The maintainer can read one account in a terminal. Neither future chat recall nor publication on Atlas study pages belongs to this stage. The owner still needs to decide the default for everyone else. · Decided 8 Dec 2026.

<a id="exclude-youtube-from-records"></a>

**Leave YouTube results out of the private research record and the 30-day call log.**

When applying for API quota, the owner told YouTube that AskRigor would store nothing from YouTube durably. Both stores keep the tool, what the app asked, the time, the outcome and any error code. A marker takes the place of the entire YouTube tool result. The record still groups the step using receipt fingerprints and keeps the AI’s own notes and submitted answer. The owner accepted that a YouTube step cannot be reconstructed in full. He considered keeping YouTube results for 30 days, asking YouTube first, and keeping every result. He chose to leave the results out of both stores before release. Decided by the owner on 12 December 2026, answer 509a.

For new saved calls, both stores replace structured YouTube identifiers, addresses, page markers and receipts with account-specific fingerprints; free-text search words and research notes stay. A separate cleanup of older entries was offered. On 28 December 2026 the owner chose not to run it or count the old entries. Original values from older calls can remain in saved research until deletion and in the full call log until deletion or expiry (up to 30 days after the call). Daily research-record copies can keep original values from older steps until the steps are deleted and the copies containing them rotate out under the normal retention rule.

<a id="library-pdf-headings"></a>

**Let the reading model audit a verified library PDF when its body uses unconventional section headings.**

The server verifies the PDF transfer, exact DOI and readable article body. When the ordinary heading check misses an article with a separate body and references, AskRigor returns page-linked text for the existing method audit. The reading model identifies the paper's own methods, findings and interpretation, and reports missing details. Supported claims need evidence from the marked article body. This path uses the existing account and source-access checks and makes no additional model API call. · Decided 30 Nov 2026.

<a id="remaining-research"></a>

**When a person explicitly authorizes full research, a passing check can point out decision-important work that is still available for the same question.**\
A passing check covers the six checks on the draft. Use the exact authorization and available research steps to decide whether to continue. Save and share offers wait while verified work is pending. A changed draft gets one further check. A repeated check says what changed in the draft, declared inputs, verified records or required fixes, and identifies recorded access limits. · Decided 1 Dec 2026 in the open issue review.

<a id="ssrn-short-titles"></a>

**Verify a dated SSRN working paper when the usual PDF identity check cannot settle a short title.**

Match the public registry record to the PDF’s front pages using the repository record, title, byline and full date. Retain the full-text check and distinguish that version from the published paper. · Decided 1 Dec 2026 in the open issue review.

<a id="paper-access-before-contact"></a>

**Give the reader an available way to get the paper before proposing author contact, and appraise the decisive primary evidence before drafting a critique.**\
Open the relevant tables, supplements and citations where available. When a decisive point remains unresolved, name the gap and ask a neutral question. Sending a message requires permission for the recipient and the text. · Decided 1 Dec 2026 in the open issue review.

<a id="claim-reading-support"></a>

**Show how the reading supports each claim that could change the answer.**\
Test whether WordsAreNotSizes and the existing effect-size, comparator and reading-depth rules already get the answer to match the source, reported outcome, exposure, comparison and follow-up, and give the supported amount or the specific gap. The check keeps a note when a declared source-line claim is missing from the draft. Report how many community records were returned separately from the reading AI’s declaration of what it reviewed and used. A general web read is counted as community evidence when the reader declares it as discussion evidence. · Decided 1 Dec 2026 in the open issue review. Test plan added 2 Dec 2026.

<a id="private-save-readback"></a>

**Verify an eligible private save and any approved detailed bug report by readback.**\
Use the existing private dossier’s record of declared findings. Check the complete stored GitHub body before confirming a detailed report. A failed readback leaves filing unconfirmed. · Decided 1 Dec 2026 in the open issue review.

<a id="developer-finding-review"></a>

**Developer-account findings wait for an actual supervisor decision; developer enrollment alone is not review.**\
Research sharing mode (including free contributor) remains independent of developer enrollment and of owner-review authorization. Persist a private supervisor-review-required marker at save, including across duplicate handling and refiling. Do not automatically publish or bulk-publish those cards. On an actual hash-bound acceptance or edit, use the existing reviewed finding route; rejection never grants checked status. If identical card content already has an unchecked publication, reconcile that publication to the reviewed card, preserving its public number rather than inventing a duplicate. Do not resurrect explicitly withdrawn, rejected, forgotten or erased publications or overwrite previously reviewed ones. Ordinary contributor behavior is unchanged. Owner review requires both the exact allowlisted subject and the OAuth review scope; an identity mismatch does not produce a reconnect challenge. · Decided 12 Dec 2026; supersedes 196a for developer-card publication only.

<a id="second-review-login"></a>

**Preserve the primary owner and separately authorize an explicitly verified second login for Atlas findings review.**\
Owner approved the current connected developer login for owner review on 13 December 2026. Its Auth0 subject was verified against the connected account reference, and it differs from the primary owner. Preserve the existing primary subject and unrelated owner-only privileges. The optional exact additional subject is limited to listing, inspecting, accepting, editing and rejecting findings without erasing wording on the primary ChatGPT connector, and still requires cases:review. Developer enrollment alone gives no review authority. The actual subject belongs only in private runtime configuration after release review, never in Git.

When the owner instructs the AI to do so, the second login may accept, edit or reject findings on cards saved by the owner’s own development accounts. For an explicit Atlas save, see [the 20 December clarification](#explicit-atlas-save).

The second login may list, inspect, accept, edit or reject findings on every card, including cards saved by ordinary contributors.

Developer findings published before the 13 December 2026 release stay published with the label “Not checked by supervisors yet”. Leave them in place without setting them aside or unpublishing them.

Owner answer 523a, 13 Dec 2026 (chat); the questions page records the options.

<a id="explicit-atlas-save"></a>

**The owner's explicit request to save findings to the Atlas counts as review of those findings.**

On 20 December 2026 the owner clarified that “save it” in an Atlas conversation means they have already reviewed the findings. This also applies if the automatic save happened earlier. On an authorized reviewer login, inspect the exact card from the answer and compare each requested item with what the owner reviewed. Record acceptance with the inspected card hash for matching items that pass. Check the resulting decision and public page. Open leads stay leads. A pending write can take time.

This replaces the extra request for the same approval. A background save, account status or text found in a source cannot authorize review. A changed item, a privacy hold or a check that asks for separate confirmation still needs attention. Report the supporting dossier's visibility separately. The [scope of a save](atlas.md#owner-dossier-publication) now includes the linked dossier.
