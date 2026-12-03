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
