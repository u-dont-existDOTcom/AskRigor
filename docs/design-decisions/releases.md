## Releases, the tool list and apps

<a id="batch-tool-list-changes"></a>

**The tool list can change when a change is worth an app refresh: changes are batched into few releases, each one's record says the apps need one refresh, and later_inputs stays accepted for apps holding an older list.**\
Why: the owner, 22 Nov 2026: "i didn't mean to freeze the tools list, sorry, undo that", after the freeze ruled out a ChatGPT window that would show the research plan while the AI works. ChatGPT keeps an app's tool list until someone presses Refresh, so each change still costs one refresh and leaves open chats on the old list; before the freeze AskRigor changed its list nearly every release.\
Not done: changing the list every release; running versions or dates in descriptions, which would change it every release. · Decided: frozen 27 Oct 2026 (owner answer 189a); lifted 22 Nov 2026 (the owner's Inbox reply, 12:24 UTC); apps told when to refresh since 22 Oct.

<a id="pending-tool-list-fixes"></a>

**Four waiting tool-list fixes go out in the refresh #648 already needs: the final check's two descriptions, the published DOI pattern with "<" and ">", and the version tool's title and safe-to-repeat mark; on Gemini the title and mark wait for room in its list, and the note field is on six tools (owner answer 499a, the next entry).**\
Why: the owner, 10 Dec 2026, chose to release #648, #649 and #654 together after one small build with the waiting fixes. #648 already changes the list and each change costs every app one refresh, so these ride in the same refresh. Gemini's compact list is 24,484 bytes of its 24,500-byte budget, and neither the note field nor the title and mark fit; AskRigor reads a note Gemini sends anyway into the research record, and how to make room was the owner's question (answered by 499a).\
Not chosen: the other waiting rows, which wait for features that are not on for everyone. · Decided: 10 Dec 2026 (owner answer 484b); built 10 Dec, not yet released.

<a id="gemini-literature-notes"></a>

**On Gemini, the AI's own note goes on six literature tools, and the budget of its catalog with the final check on goes from 24,500 to 24,700 bytes.**\
Why: owner answer 499a (11 Dec 2026). The research record then keeps Gemini's note where the AI draws conclusions and picks its next step: the two literature searches (`search_pubmed`, `search_europe_pmc`), reading a paper in full and continuing it (`acquire_open_full_text`, `continue_open_full_text`), and the study and review audits (`validate_study_method_audit`, `validate_review_method_audit`). The field is a plain `research_note` string with no description, and Gemini's descriptions do not change. The list measures 24,688 bytes: 12 bytes are left under the new budget for later Gemini changes, and a seventh tool would make 24,722. The budget was lowered from 25,000 to 24,500 bytes on 28 Nov 2026 to leave room below the transport's 25,000-byte limit; why that margin was set at 500 bytes is not recorded. Gemini's catalog with the final check off keeps its 24,500-byte budget and does not change. Gemini needs one remove-and-add of AskRigor after the release.\
Not chosen: 499b, nothing more on Gemini until a later change makes room; 499c, shortening the lesson tool's and the final check's descriptions on Gemini to 64 characters each, which fits the six notes within 24,500 bytes but rewrites text the AI acts on. The version tool's title and safe-to-repeat mark stay off Gemini's list. · Decided: 11 Dec 2026 (owner answer 499a); built 11 Dec, not yet released.

<a id="tool-description-safety-review"></a>

**A tool description may change when a platform's safety review flags it.**\
Why: ChatGPT showed “Suspicious instruction” for the account-settings tool, so its documentation says what it does and returns. The results carry the research guidance. The next release costs one refresh per app whose list changes. Gemini does not offer this tool and its list stays as it was.\
The optional discovery reminder is in the result text and the runtime `inspect_reminder` field. The published discovery schemas already allow it. Errors returned as text alone keep their original payload.\
Not done: rewriting all six descriptions (472b), leaving the account-settings wording as it was (472c), or refusing discovery when an account skipped inspect. · Decided: 5 Dec 2026 (owner answer 472a).

<a id="tool-payload-text"></a>

**Every tool result also carries its payload as text, except in ChatGPT, which shows the model both; a protocol page's bytes go in raw, so an app that reads only text can check them.**\
Why: some apps hand the model only a result's text, so the protocol, its index, PubMed records and full-text pages never reached it there (lesson #59), while ChatGPT's context and time limits make a copy costly. A call is ChatGPT's only by exact signals: a `_meta` key starting `openai/`, or a User-Agent starting `openai-mcp/`; any other call gets the copy, since a copy costs tokens where a missing payload breaks research. Each part stays under 50,000 characters, which Claude Code counts in the part it shows, and the whole under the about 150,000 claude.ai takes (measured 8 Nov).\
Not done: patches tool by tool; guessing the app from anything else; changing the tool list, a higher Claude Code limit included. · Decided: 7 Nov 2026 (lesson #59's build); released 9 Nov.

<a id="gemini-authorization"></a>

**Google's Gemini app signs in through AskRigor's own authorization server at `/oauth/gemini`, for `/mcp/gemini` only: AskRigor checks Google's signed key itself and uses Auth0 only for the person's own login; `/mcp` and `/mcp/claude` keep Auth0.**\
Why: Gemini names its connector by a Client ID Metadata Document that authenticates with `private_key_jwt` against keys on www.gstatic.com, which Auth0 refuses on every plan (20 Nov 2026). Built on panva's `oidc-provider` (exact version) rather than hand-built protocol code; tokens are opaque and stored only as HMACs, the subject only encrypted; refresh tokens are not rotated (Google's guide asks so, and every refresh needs Google's single-use signed assertion), a link lasts 180 days at most, and `disconnect_gemini` ends a person's links from any app. Design: `docs/superpowers/plans/2026-11-21-gemini-sign-in-design.md`, red-teamed by Codex.\
Not done: Gemini on `/mcp` (it can't be told from ChatGPT before sign-in); a registration endpoint; showing AskRigor's research notice inside Gemini, whose compact tool list has no `manage_research_access` (the notice is accepted once in Claude or ChatGPT). · Decided: 20 Nov 2026 (owner answer 386b); built 21 Nov, not yet released.

<a id="mcp-title-and-gemini-reports"></a>

**The MCP display title is AskRigor. Gemini offers the same consented report submission as the other connectors.**\
The handshake's version field carries the running versions. Gemini's compact catalog includes `submit_lesson_candidate` and uses the shared research-access and report checks. · Decided: the owner's 27 Nov Inbox request and answer 432 2a.

<a id="gemini-final-check"></a>

**Gemini gets a read-only final check for key citations and declared reading depth, with notes for missing or late protocol evidence.**\
AskRigor issues signed receipts for a signed-in run and checks the draft in memory using those receipts. The switch defaults to off. In dev mode, only signed-in development accounts receive the final-check catalog. In trial mode, those accounts receive it only during a window with Gemini's final check enabled. Claude reviews the receipts and Gemini is tested before the release question. · Decided: 29 Nov 2026 (owner answer 440a and follow-up).

<a id="protocol-version-order"></a>

**A protocol change gets its HRP or Universal version number when it merges, in merge order, and the release re-pins it.**\
Why: drafts used to reserve numbers ahead. On 2 Dec 2026 six open drafts held HRP 20.6.50 to 20.6.55, so a draft waiting for a measurement held up the ones that were ready, and each change of order meant re-pinning every draft behind it. Now a draft keeps the number it was cut with until it merges; then it takes the next number after the last one merged, with that day's revision date, and the release branch re-pins its RevisionHistory entry, the README, the edit fixture, the rewind helper and the version- and hash-pinned tests. The rule's words stay byte for byte as reviewed: the release checks that the earlier version's bytes plus the draft's recorded edits give the merged file, and that the rewind gives the earlier bytes back. First used in the release of owner answer 460a: the precaution paragraph, drafted as HRP 20.6.52, became 20.6.50, and the collection rules, drafted as HRP 20.6.55 and Universal 20.5.50, became 20.6.51 and 20.5.48.\
Not done: reserving numbers for open drafts; renumbering a released version. · Decided: 2 Dec 2026 (the Claude reviews of that day's open drafts, owner-pages `askrigor/gpt-work/2026-12-02-reviews/README.md`; no owner question was needed).

<a id="supported-apps"></a>

**New work targets the ChatGPT app, the Claude connector and the Codex plugin, not Custom GPTs.**\
Why: the owner, 17 Oct: "GPTs are on the way out, so it doesn't make sense to build a new feature for custom GPT if it doesn't work for plugins".\
Decided: 27 Sep 2026; 17 Oct (the owner).

<a id="chatgpt-directory"></a>

**AskRigor's listing in ChatGPT's app directory waits until it works well enough.**\
Why: the owner, 28 Oct: "it still often fails its own checks and doesn't explain why", and people would be sending bug reports nonstop.\
Decided: 28 Oct 2026 (owner answer 192c); still waiting, 5 Nov (258a).

<a id="release-approval"></a>

**A release whose changes are pure fixes goes out without asking; a release with any tradeoff needs the owner's yes first. Lessons and reported fixes are built as soon as they're triaged, and the owner is asked first only when a change alters clinical or scientific method.**\
Why: the owner, 12 Nov: "you can do releases without my yes if you don't think there's any downside to the decisions, and we can roll back if it looks like the release made things worse. just ask me if there are tradeoffs to consider first". A tradeoff is anything that changes what people see or are asked, costs money, changes the data kept or the privacy page, changes clinical or scientific method, or could make answers slower or shorter. Each release record says which rule it went out under, a rollback stays ready, and the next runs are watched. This replaced "every release needs the owner's yes" (21 Oct, owner answer 148a), which still holds for releases with a tradeoff.\
Not done: releasing while a regression run is going. · Decided: 21 Oct 2026 (owner answer 148a); 12 Nov 2026 (the owner, in chat).

<a id="release-frequency"></a>

**At most one release a day; an urgent fix goes out at once.**\
Why: the owner, 3 Dec 2026, asked how much time a deploy takes and whether to limit releases to once a day or once a week unless a fix is urgent, then chose once a day. A release costs about the same whether it carries one draft or twelve: one release branch, one review of the joined change, one kit and rehearsal, one wait for a quiet server and one set of acceptance checks. Release 468b took about 80 minutes from the build task to the last check, 31 of them after the merge, and the server change itself 30 seconds. Urgent means a bug that gives people wrong or unsafe answers, broken sign-in or saving, a privacy or security hole, or the site being down; that release's record says why it couldn't wait. Everything reviewed and ready goes in the day's release, fixes with no tradeoff included, and the owner gets at most one release question a day.\
Not done: one release a week (each thing the owner asks for, and each retest, would wait up to a week, and a bigger release is harder to check and to undo); a release whenever something is ready; a release on a day with nothing ready. · Decided: 3 Dec 2026 (owner answer 469a).

<a id="dependabot-merges"></a>

**Dependabot's updates merge without asking once their full checks pass, several in one branch when main's up-to-date rule would make each wait for the next; merging releases nothing.**\
Why: the owner, 7 Nov (answer 276a), after six updates waited for a `@dependabot rebase` that never came.\
Not done: releasing an update without the owner's yes; merging one whose checks failed or never started. · Decided: 7 Nov 2026 (owner answer 276a).

<a id="post-release-regressions"></a>

**After each release the owner's regression list runs, a release waits while a run is going so the build under test doesn't change, and test runs never save or show cards.**\
Why: a run is what shows whether fixes work in real conversations, and test cards aren't real findings.\
Not done: calling a case fixed after one good run (it needs two passing runs in a row). · Decided: 24 Oct 2026 (test cards set aside, 171); 26 Oct (185b); 29 Oct (193a); 5 Nov (247a; test marker, 257a).

<a id="lean-chatgpt"></a>

**Lean ChatGPT descriptions (W40, 15 Dec 2026) • released 18 Dec 2026 at `dev`: a trial for the owner's development accounts only.**

The owner wants to compare the same 35 operations with shorter descriptions. Only `ASKRIGOR_LEAN_CHATGPT=dev` enables `/mcp/lean`, using the main OAuth resource and a verified research:use subject on the existing dev list. Every request, including discovery, checks membership. Keep the main access checks, receipt identity and review permissions. Record the actual trial route in the call record, error log, full call log and durable research record; apply migration 0062 before enabling the trial. No other switch value exposes the route.

The candidate uses a separate version cache and fixture. Only error results (isError true) carry the original operation and displaced field instructions as reference text. Successful results keep their existing content, structured data and metadata. Count recovery text and first-call errors in the client comparison. Compare the same cases blind before considering release. Removing the setting closes the URL even to clients with cached lists. Rolling back to an older image leaves the newer lean rows in the call log: that image’s list_calls fails for accounts with lean rows until those rows age out (up to seven days).

On 18 Dec 2026 (chat, 00:17 UTC) the owner chose 537 3a, to open it: he adds a second AskRigor connector at `https://mcp.askrigor.com/mcp/lean` in ChatGPT, and the same questions run through both connectors, judged blind. Released that day after migration 0062, at `ASKRIGOR_LEAN_CHATGPT=dev` (docs/audits/2026-12-18-owner-answer-537a-production-release.md#deployed-settings). Offering the shorter list to any other account still waits for that comparison.

<a id="tool-reference-catalog"></a>

**Tool-reference wording comparison (W116, 26 Dec 2026): candidate list only, off by default.**\
The owner wants plain, true reference text instead of descriptions that read like orders. The existing four catalogs
remain byte-for-byte available. The candidate is the actual SDK list projected through a description-only map plus
the existing forum result-size declaration. No tool handler, signed receipt, access check or protocol changes. The
research menu accepts clarifying_question as an alias of its existing steering_choice; old examples and names work.
The old exact name wins if both are given, and ignored alternatives are reported.\
Why one account: two catalog versions must be compared on the actual app before choosing whether to release.
After the owner's later yes, set ASKRIGOR_TOOL_REFERENCE_CATALOG=account and the separate
ASKRIGOR_TOOL_REFERENCE_ACCOUNT_KEY to that one development account's full derived key (not its short displayed
reference). The account must be authenticated with research:use and be on the existing dev list. Neither setting is
changed by this draft. Unset the first setting to restore the original list; refresh that one app only for either
change. All other accounts keep their original list and version. The comparison uses separate version caches; no
provider call or full-release decision accompanies it. See [W116](../superpowers/plans/2026-12-26-w116-tool-reference.md).

<a id="request-limits-by-account-kind"></a>

**Limit request traffic according to account kind, not the old 600 a minute for every signed-in account.** On 26 December 2026 the owner said: “i don't think just anyone should be able to slam the server like that. dev accounts yes. paid accounts can get higher limits we can brainstorm what makes sense.” This replaces decision 579b's uniform signed-in allowance. Free/no-mode accounts receive a lower burst, refill and concurrency ceiling; active paid-private access receives more; the development list retains the former rate. On 26 December at 08:22 UTC the owner answered “586 1c 2a” and added “make sure they are aware they can not run 2 askrigor chats side by side then on free level”. The decided numerical values are together in `MCP_REQUEST_LIMITS` in `apps/research-mcp/src/config.ts`. Classification is server-only, background, bounded and read-only; the development list wins. No persistent quota, new setting, purchase proposal or release authorization follows from this decision. Refused tokens retain the address count of #809. A signed-in limit refusal adds no short or daily debt.


## W142 fifth join — draft, not a release

RELEASE-DAY MARKER: before releasing this build, set the Privacy Notice effective date to the actual release day of the fifth join. The 24 December draft date is not a release decision, and the 27 December date belongs to #813, not this build. No date is asserted here.

OWNER YES REQUIRED BEFORE RELEASE: the coordinator's W142 correction to the shared-copy disclosure applies to the Privacy Notice, confirmation text and receipt, and privacy data map. The exact old/new wording is in the integration ledger. This changes what a person is told about AI processing and possible chat retention; no release approval is inferred.

Outcome, 29 Dec 2026 (owner answer 594 1a): the separate #861 release went live with the reviewed Privacy Notice and Terms effective on this day, the matching shared-copy wording, corrected Terms deletion disclosure and accurate retention of older saved video inputs. No new switch was enabled.
