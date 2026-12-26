# W114: checked research proposals on the accepted build

Base: #830 at eed8926ac148b2f809e7b0697515bcc9d72e9062. Bring over the owner-approved feature of #623 at 09086bd38, not its old surroundings. Separate disabled-by-default setting; no public tool-list changes, provider calls, release, or new packages.

## Plan (before implementation)

- **Consent choices — changed:** current free/paid notice, recording and saved-findings choices remain untouched; an exact, explicit, separate yes for the public proposal, never inferred from any account setting.
- **Privacy page — changed:** current notice is authoritative; leave its bytes alone while off, list the enabling update and all new data in the release handoff.
- **Account deletion — changed:** current Atlas forget flow has a separate research-record choice; remove proposal/participation data independently of that choice and even with requests off. Preserve current revoke/record semantics.
- **Account rate limits — changed:** base MCP limiter now counts signed-in accounts; use existing Atlas form buckets plus a bounded durable proposal cap and exact duplicate/replay check.
- **Research record — changed:** private record follows existing preferences; do not use it as a public proposal or suggest that withdrawal deletes a recorded call.
- **Saved findings — changed:** separate from the request; no dependency on the save switch or publication of a card, and don't offer while more research is required. The owner's 26 December review gives the existing paid-private findings/map save offer first priority, then an existing answer-sharing offer, then a research request; never reserve a suppressed proposal.
- **Atlas person check — changed:** current reading/sentence marks cover findings, not arbitrary request text. Queue every new proposal, comment and progress report privately for owner reading of the exact copy before publication; refuse public display of pending text; no new automated reader/spend. Named people/companies are considered in that reading, not guessed by a word list. Owner may reject or remove; edits return to reading. Public lookup does not include request text.
- **Page helpers — changed:** current route/context, escaping, shell, session, origin, CSRF, limits and owner check win. Keep curated page exactly as today when off.

Migration 0049 is already claimed by reviewed duplicates and the loader executes SQL in a fixed list through 0086 (including installed SQL on each run); use **0088_atlas_research_requests** after 0086, leaving 0087 to #834. Verify empty and already-current schemas and repeated migration, exact access/review grants, no private table access, on hosted PostgreSQL.

| Item | Public after reading | Private/owner | Take back / account forget |
|---|---|---|---|
| Proposal | Exact approved question, rationale, gap, design, limitations, study refs, bounded declared searches/dates | Pending exact copy; derived participant ownership, replay/offer digests only | Proposer/owner remove whole proposal and discussion; forget removes it |
| Who sent it | Anonymous | Derived key for ownership, never shown; no account email/name | Forget deletes the key's contributions |
| Votes | Totals (priority, not evidence) | Own vote; derived keys, owner moderation | Change/remove own; forget removes vote |
| Comments | Anonymous exact read text and date | Pending text owner-only, ownership, flags | Author/owner delete; forget deletes |
| Progress | Anonymous status, exact read details, optional public study reference, date; not verified/resolution | Pending text owner-only, ownership, flags | Author/owner remove; edits need reading; forget deletes |
| Removal | No removed/pending text; other published proposals unchanged | Only necessary ownership and moderation data under feature retention | Forget leaves no proposal/participation row of that key; external copies and separately opted-in call records may remain |

Abuse: cap submissions by account and existing transport limit; exact canonical title/digest and receipt replay guard, including withdrawn receipt; offer only after a passing finished check and genuine checked gap, one short final-answer sentence once per account/question while its offer remains (unanswered offers expire after 90 days), no automatic submission; require exact copy and explicit consent declaration, never claim server observes chat assent. Treat all submitted text as data (escaped HTML, never included in Atlas AI lookup); no review or publish by text instruction. Test named-person comment, deletion, on/off/on, high volume, repeat, unconfirmed/altered submission, injection and privacy/role boundaries.

## Steps

1. Port persistence and exact grants, private review/limits/offer guard; hosted disposable checks.
2. Adapt finalization/account path and deletion to the current build; no tool-list changes.
3. Port pages with review queue, read-only removal and fixed off behavior; enumerate public wording.
4. Attack and verify exact head; record release obligations, open limits and DONE.

## Release gates (not a release)

Apply 0088 and the exact access and review grants before this runtime; the account erasure path uses them even when the directory is switched off. Leave ASKRIGOR_ATLAS_RESEARCH_REQUESTS_PLUGIN=disabled; only the reviewed enabling release may change it to enabled alongside existing Atlas pages, research requests, participation, receipt signing and review configuration. Use read-only for a pause after submissions exist: allow removals and owner rejection, not new posts or approvals. An old image cannot erase the new tables. Do not drop them during rollback.

Privacy notice to be approved and published before enabling (the existing privacy page is unchanged in this draft):

> When research requests are enabled, your AI may suggest an unanswered question after finished AskRigor research. It must show you the exact proposal and obtain your separate yes before sending it to AskRigor, including in paid private mode. The proposal is written in English for the Atlas; if you use another language, your AI shows a translation beside the exact English copy. No message comes after you send it; the proposal’s own page shows whether it has been published. The operator reads each proposal, comment or research update privately before deciding whether to publish the exact text. Approved text is public without your account name or email address; a proposal includes the question, rationale, design, limits, public study numbers and the declared searches, dates and counts. AskRigor confirms that the searches ran, not which studies the AI found relevant or what they establish. A search can miss relevant studies. Please exclude personal information; the check cannot establish that no relevant study exists. Priority votes are shown as totals; comments and updates are anonymous, and an update's status and reference are not independently verified. A completed study does not establish that the question is answered. AskRigor keeps derived participant keys, pending text, exact question/copy digests to prevent repeat offers, up to five offers/submissions per rolling day, and a receipt digest for 24 hours to prevent replay. The receipt digest contains no text or account key. An unanswered offer is deleted after 90 days, on the next offer or submission, along with expired daily submission rows. Submitted offers keep their consumed marker until account erasure so a withdrawn question cannot be sent again. Expired receipt digests are cleared on later submissions. No new model provider is used for reading or publishing this text. Withdraw your proposal and its discussion, remove your vote, comment or progress report, or delete all your Atlas participation from your account page (even while this feature is off). The operator can remove inappropriate text. External copies and your separately opted-in private research record or call log can remain. AskRigor does not fund or conduct the proposed research.

Add to the current paid-private exception sentence: “or a research request whose exact public copy the person separately agrees may be sent for reading and publication.” Add the proposal example to the research-record paragraph: withdrawing a proposal does not delete its recorded tool call. Review the present data map and terms before enabling; no changes to the notice or existing choice in this off build.

Limitations: exact normalized title and submitted copy, not semantic duplicate detection or novelty proof; model declarations about relevance/absence and agreement are not independently observed chat assent. Owner reading cannot prove facts by itself; reject if evidence or appropriateness is not established. Request text is not part of the Atlas AI lookup. A client reading an HTML page outside the lookup must itself treat user content as untrusted.

## Owner review, 26 Dec 2026

- Read privately using the public proposal's section layout, searches beneath; 100 oldest across all three kinds, exact total in the queue and reviewer-only link; timestamp ties use kind and numeric id. No change to the exact-copy token or grants.
- State only that AskRigor confirmed the searches ran. English exact proposal plus a translation beside it when needed; no notification, check its page for status. A prior save/share offer has precedence, and an ineligible proposal never demands another check.
- Delete unanswered offers after 90 days on the same maintenance path as daily rows; retain submitted markers until account erasure. Existing privacy page and tool list remain unchanged off.
- Hosted regressions for mixed queue overflow/order, paid-private offer priority, nonblocking ineligibility, and expiry/retention. Measure the first inspect's actual text and structured JSON byte difference without deduplicating that guidance yet. No local tests, provider calls or release.
