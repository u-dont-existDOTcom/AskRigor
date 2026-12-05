# Research requests from checked research, with public discussion

## Owner outcome and scope

Supersedes the email intake of #618. People propose a worthwhile unanswered
research question from their AskRigor research conversation, after the evidence
gap is checked. AskRigor maintains a directory of ideas for independent
researchers: it does not perform, commission, fund or recruit for those studies.
Give the directory categories, per-proposal priority votes and discussion.
No owner inbox, automatic external messages, payment, participant recruitment,
or new paid model calls.

Reuse the signed finalization/absence-search evidence, the runtime-only
manage_research_access actions, and Atlas's existing account, origin, CSRF and
rate-limit mechanisms. Do not use a findings card or a personal report as a
proposal. Existing votes on findings mean something different, and their
database references are restricted to findings. Separate request rows and
discussion keep evidence, priorities and hypotheses separate.

## Submission contract

The AI evaluates whether an exact unanswered question merits new work, not
whether its preferred answer is proven. Search alternate terms, independent
literature indexes and trial registries where applicable; screen the matching
records and citation chains; audit the closest decision-relevant studies.
If an exact study was found or an inaccessible study could answer the question,
do not list it as a verified gap. Existing study designs that only partly answer
the question can be cited with the precise missing contrast.

On a passing final check, an optional de-identified candidate can be checked
against the exact declared absence sentence, the same account's plain-answer
registration, signed complete focused searches (PubMed/Europe PMC plus
OpenAlex, different queries; ClinicalTrials.gov for a proposed human trial),
alternate-name search declarations, and full-text audits of cited nearest
studies. Screen counts, query relevance, citation chaining, novelty,
de-identification and the importance of the question are model judgments, not
proved by a receipt or a regex. No new paid model call. Publish only the
bounded claim that the checked searches did not identify an answering study;
do not assert universal nonexistence. The server binds a digest of the exact
public copy and the submitting account into the passing finalization receipt.

The AI shows the exact public copy, explains publication and asks explicit
permission. Only then call manage_research_access action submit_research_request
with later_inputs.atlasResearchRequest: {proposal, finalizationReceipt,
confirmed:true}. Refuse expired, wrong-account, changed, insufficiently checked
or unconfirmed proposals. No copy of the chat, raw answer, private target,
account identity, raw receipt or personal story is published or stored as
proposal content. A signed-in proposer can withdraw; account deletion erases
their proposals and participation. General free-contributor consent is not
consent to publish a research request, including for paid private users.

## Directory and release

Keep the existing route and original request; the original was a bounded
earlier review, not verified under the new submission contract. Clearly label
it as such. New requests have RR numbers, category, rationale, study-design
sketch, nearest study citations and search scope/date. Filter by category and
rank by priority votes or recency. Signed-in readers vote once per proposal,
change/clear votes, post and delete comments and flag inappropriate content.
Use existing account, origin and CSRF checks. No personal details or links in
comments (public citation IDs allowed in proposal references). Moderators can
remove abusive comments or proposals. Treat votes as research priority, not
scientific validation.

The existing page switch stays. The new data-backed workflow is separately
off by default; no email intake even when it is off. Keep deletion operational
when the new workflow is disabled. Migration and role grants must be tested
against a disposable database; do not modify production before review and
the release decision. Existing MCP catalog stays byte-identical where possible
via runtime-only later_inputs. Gemini's compact catalog lacks the account tool;
do not claim direct Gemini submission until separately implemented.

## Acceptance

1. No mailto/intake email on the page, clear host-only wording.
2. Valid signed research gap produces an exact offer; no offer from missing,
   failed, stale, mismatched or nonqualifying search evidence. Submission binds
   consent, account and exact public copy, and is idempotent. No proposal on
   a normal final check without a candidate.
3. Separate persisted requests, sorted/filterable, safe escaping, visible
   provenance, votes, comments and moderation/deletion; signed-out read only,
   authenticated and same-origin token checks for writes.
4. Test switch-off and account deletion, DB role/privacy boundaries, duplicate
   submissions, cross-account attempts, and retention/rollback. No change to
   the six blocking final-check rules or existing publication semantics.

Checkpoint: branch from current main at 25f672525; build in an isolated
worktree. Owner explicitly requested plugin intake, no emails, verified gaps,
categories, votes and comments. Do not infer approval to deploy unrelated
merged release bundles or widen private-data collection. Review exact changes
and migration before production.

## Local verification and release handoff

Implemented the signed proposal offer and consent-bound submission, persistent
category directory, priority votes, anonymous comments, flagging and owner
moderation. The former curated proposal is seeded as legacy, not as a newly
verified gap. No email submission links remain in this code. Existing
regression suite (Atlas pages, contributor access, frozen tool lists and final
gate): 292 passed. New request contract/finalization/rendering: 3 passed.
Disposable PostgreSQL 17 migration and lifecycle: 1 passed, including repeated
migration, private-table privilege denial, duplicate votes, account erasure,
withdrawal, flag deduplication, and no resurrection of moderated legacy content.

New runtime config: after applying 0049 and granting the access/review functions,
set ASKRIGOR_ATLAS_RESEARCH_REQUESTS_PLUGIN=enabled. Keep the existing Atlas
page switch and participation enabled. For rollback after any submissions, use
read-only (rather than disabled or an old image), so the directory and account
erasure/withdrawal remain available. Do not erase existing proposal records.
The production deployment requires review of the new persistent data boundary
and coordination with the currently merged release. The research scope/novelty
assessment is model-assisted and bounded to the searches, not independently
proven. The old live page is not changed until a reviewed release.


## Researcher progress and roadmap (2 December 2026)

Owner addition: researchers can report that the research is underway or complete
and supply details. Implemented in the existing draft before migration 0049 is
released. One current update per signed-in account per proposal; multiple
accounts can report independent studies. Statuses: being researched, completed,
paused. An optional DOI, PMID, PMCID or NCT number links to a registration,
protocol, preprint or publication. No claimed identity or study status is
independently verified. Completion of a study is not resolution of the question.
Updates are explicitly consented, anonymous, dated, editable, withdrawable,
flaggable and removable by the moderator. Read-only operation permits contributors to remove their own content and the
owner to remove proposals, comments and updates. The directory displays progress counts.

### Prioritized brainstorm — proposed, not yet approved or built

1. **Gap resolution distinct from project status.** Add a "found an answering
   study" contribution path. AskRigor checks the exact comparison, outcomes and
   methods against that proposal, and records partially answered / answered /
   still open, with public citations and date. Never close a question just
   because somebody reports a completed study. Replications and null findings
   remain useful.
2. **Avoid duplicate requests.** Search the directory before accepting a new
   proposal; suggest nearby questions, grouping only genuinely equivalent
   comparisons and preserving meaningful distinctions and existing votes.
3. **Find useful projects.** Search text and study population, discipline,
   research method, and status; offer "no study reported yet", underway,
   results reported and gaps needing replication. Include explicit feasibility
   context (student projects, collaboration, larger studies) without promising
   funding or assigning arbitrary scientific-quality scores.
4. **Follow questions.** Allow optional bookmarks and an in-account activity
   feed when new progress, results, or methodological comments arrive. No
   required email, automated outreach, or new notification spending.
5. **Improve proposed designs.** Structured suggestions for controls, outcomes,
   practical difficulties and refinements, with version history and clear
   distinction between the original question and edited design. Show null or
   adverse findings and limitations just as visibly as positive results.
6. **Make research discoverable and attributable.** Stable proposal citations,
   related Atlas evidence, public machine-readable export, optional public
   author/researcher attribution and links to ORCID or institutional profiles
   only with permission. Do not equate a profile link with verified identity.
7. **Scale moderation and freshness.** A flagged-content inbox, date of latest
   search and project update, user-initiated rechecks, optional reminders to
   update stale status, and clear correction/withdrawal history that respects
   deletion requests. Keep direct coordination, recruitment, and donations on
   independent platforms rather than routing them to the owner.

The highest-value next implementation is evidence-linked gap resolution and
duplicate detection, followed by research-status filtering and following.
These are suggestions, not implied authorization to collect more data, make
paid calls, notify users or add an external integration.

### Progress feature acceptance

The original proposal stays a legacy question; progress reports do not certify
its literature search. Tests exercise separate reports for separate accounts,
edit, flag deduplication, role boundaries, moderation, account erasure,
sign-in, origin and CSRF checks, explicit public consent and safe canonical
study reference links. Post-migration read-only mode must preserve removal.
Continue the review of the entire draft (including the original research-gap
verification) and data lifecycle before release. No production change in this
extension.

Progress extension local checks: build and typecheck passed; 144 tests
passed in the Atlas pages, participation, research-request and frozen-tool-list
suites. Disposable PostgreSQL 17 lifecycle test passed after fixing a
database-regex repetition-count limitation caught by the first run.
The separate reports, privilege and account-erasure paths were exercised.
No new tool definition or paid API call. Hosted checks and independent
review are still required before release of the data-backed directory.

### Continuation, 3 December

Hosted verification initially failed on eight contract pins; regenerated the
debug vocabulary, updated the exact allowed-later-input expectations, added
the exact new function grants to the role audits, and updated the migration
chain pin in acceptance. Main's release record was merged without code
conflicts. Added actual account-operation submit/withdraw coverage, including
refusal without consent and altered proposal. Fixed receipt replay by hashing
the verified authenticated body rather than the raw token representation.
Account erasure retains access to request data with the directory disabled.
No new research method, paid calls or catalog changes. The original
brainstorm remains suggestions, not built or part of this release.

## Privacy notice for the release that enables `ASKRIGOR_ATLAS_RESEARCH_REQUESTS_PLUGIN`

Publish this update to the privacy notice before enabling proposal submissions.
In the same notice, expand the sentence that begins “Paid private mode submits
no research progress except…” to also list a research request the person approves.

### Research requests in the Atlas

When this feature is enabled, a research account can publish a general
research question through its connected AI after AskRigor checks its declared
search coverage. Your AI must show you the exact proposal and obtain your
permission before sending it for publication, whether you use free contributor
or paid private mode. The public record contains the question, why it matters,
the proposed design, limitations, public references and the declared search
queries, coverage and dates. It does not include your account name, email
address, raw chat or private research receipt. Please review the public copy
and exclude personal information. The checks cannot guarantee de-
identification or that no relevant study exists.

Signed-in readers can vote on research priority, comment, flag content and
report the status of their own independent research. Comments and research
updates are public and anonymous on the page; updates contain the status,
details, optional public study identifier and date. Votes are displayed as
totals. AskRigor keeps private derived participant keys for ownership, votes,
flags, updates, moderation and deletion, not email addresses. It keeps a
SHA-256 digest of the authenticated part of the proposal receipt for 24 hours
to prevent replay; expired digests are removed on subsequent submissions. No
new model provider is used for publishing proposals or posting updates.

Remove your vote, comment or progress report from the proposal page, withdraw
your own proposal and its discussion from that page or through AskRigor, or
delete everything you hold in the Atlas from your signed-in account. The
operator can remove inappropriate content. Public copies already fetched by
others may remain outside AskRigor. Research requests are ideas for
independent investigators, not studies conducted, commissioned or funded by
AskRigor; reported progress and results are not independently verified.
