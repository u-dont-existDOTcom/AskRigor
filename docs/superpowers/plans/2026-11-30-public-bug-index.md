# Searchable bug reports and priorities

## Owner preview

The bug index and the owner's priority view use one set of tables in AskRigor's existing database. GitHub still owns the reports. The preview lives under `/atlas/bugs`, starts off, and opens only to signed-in accounts on AskRigor's existing development list. Only an account already recognized as the Atlas owner can review, remove or pin reports. The development preview stays private. The approved public rollout below has its own switch.

### Reports and proposed fixes

- Read open issues without a GitHub credential. Check the exact repository ID and its public visibility before and after reading. Follow GitHub's next-page link only for that repository. Check any missing saved issue individually before removing it. Skip pull requests and issues with the `bug-index-hide` label. The importer has no access to the private lessons repository.
- Include issues marked with GitHub's `bug` label or an explicit `Bug:`, `Bug report:` or `Regression:` title prefix. The owner can review the remaining open issues, mark bugs for inclusion or exclude non-bugs. Most current open issues have no bug label, so the first review is needed before the index can claim to cover the full backlog.
- Initially a bug shows a generic title and its GitHub link. Search matches issue numbers, reviewed titles and reviewed fix proposals. The owner opens the source in GitHub and approves the exact current technical title. GitHub stays the place to edit titles. A source edit invalidates the approval and shows the generic title again. The owner can clear an approved title at once.
- Proposed fixes belong under a `Proposed fixes` heading in the original public issue, one plain-text bullet per option. The owner can approve or remove each option from the index. Submitting an approval reads only the issue the owner selected and checks the exact public text. A GitHub update hides that issue's approved proposals until the owner rechecks them. Rechecking restores votes for lines still present and removes votes for lines that changed or disappeared. A report can be fixed at any time, including when no one has voted.
- A reporter can close their issue in GitHub. If someone else filed it for them, they can contact AskRigor through Support, sharing only the issue link. The owner can hide it in the index immediately, including when GitHub is unavailable, and handle any redaction or deletion in GitHub separately. A hide survives a reopened issue. On a successful refresh, closed, deleted, transferred and excluded reports lose their indexed text, votes and pin. GitHub history and copies elsewhere are outside the index's control.

### Votes and the owner's order

- One vote per signed-in AskRigor account per bug or proposed fix. A person can withdraw each vote or remove all their bug index votes. The Atlas account erase action also removes every bug and fix vote, even when the preview is off or the account has left the development list. The database deduplicates repeats. It keeps a code derived for this index, with the item voted on. The page shows totals and the visitor's own votes. It does not show voter names, account identifiers or individual voting histories.
- Higher bug vote totals rise automatically. Ties use GitHub issue order, oldest first. Fix votes are counted separately. The owner can pin a bug at a position or clear its pin, including moving a popular bug down. Unpinned bugs fill the remaining places in community order.
- The page shows both the current priority order and the order by votes. The owner's private pages link to the priority list and show a reminder when pins put a less-voted bug ahead of a more-voted bug. Tied totals don't trigger a reminder. It stays visible while the orders disagree and clears when they agree. During a source outage, it says when the comparison is from the last check. No email or other outbound message is needed for the preview.

### Data and failure behavior

The routine import uses issue numbers, status flags, the source update time and title fingerprints. GitHub's unauthenticated issue feed sends issue bodies. The importer discards those fields when decoding the response. Only an explicit owner review reads the selected issue's proposal lines and checks their fingerprints in memory. The approved technical lines are the only issue text saved or displayed. The database never keeps comments, people, attachments, research questions, answers or issue bodies. A text check can catch some obvious contact details. The owner must still read the lines for their meaning before approving them. Review screens open the source on GitHub and don't echo the lines awaiting approval.

The first allowed request renews an expired snapshot. A successful check is valid for five minutes. A failed check never saves a partial list, and an unverified list isn't shown or opened for votes after it expires. GitHub edits and removals can take up to that interval to appear. The owner's hide action uses the database directly and takes effect without waiting for GitHub. Search words are used for the request only. Preview pages use private, no-store responses and aren't logged by the website's access log.

## Design review

| What could go wrong | Change to the design |
| --- | --- |
| A public issue contains private research text, or someone puts it in a later edit. | Display only generic rows until a technical line has been reviewed. Bind the review to the current text and drop it when the source changes. Keep bodies, comments, names and arbitrary links out of the searchable store. |
| The report was never labeled, or an open pull request appears in the issue feed. | Start with explicit bug declarations, give the owner the unclassified issues for review and filter out pull requests at import. |
| GitHub returns one page, redirects, fails mid-list or the repository becomes private. | Use the fixed public repository without credentials, validate its identity and visibility and reject incomplete refreshes. Expire the last verified snapshot. |
| A vote is retried, submitted twice, or arrives after its proposal has been edited. | Set or remove votes by account and choice. Apply source changes and vote eligibility under the same database lock. Hide previously approved proposals when GitHub reports an issue update. Keep votes for matching lines when the owner rechecks them. |
| A pin makes the popular list useless, or harmless ties trigger a warning. | Show the vote-only order alongside the effective order and flag only a reversal of unequal vote totals. A pinned bug can move down as well as up. |
| GitHub is down when a reporter asks for removal. | Provide an immediate owner hide with a stored issue-number marker that persists across refreshes. Keep the removal path available during a source outage. |
| A preview URL or search term becomes visible outside the intended accounts. | Check the current AskRigor session and development list before loading data. Use existing form protections, no shared cache and no index-route access logs. |
| An AI triage message invents impact or republishes private evidence. | Send only reviewed public comparison data. Ask the AI to cite the visible reports and state what is unknown. Require the owner’s approval of the exact wording and its comparison code. |

## Approved rollout

The owner approved the public index after the backlog review, voting on checked public proposals, the privacy update before public voting, and owner-reviewed AI comparisons on the existing subscription. He confirmed all four decisions on 1 December 2026.

1. In the development preview, use the review page to classify unmarked issues and approve the exact technical titles and proposed fixes that can appear publicly. Leave sensitive wording out. The index gives the owner the number of unclassified issues, and a public reader sees only reports with checked titles and their checked proposals.
2. For an authorized rollout, open public browsing in read-only mode after that review. Check the page while signed out, then publish the Support link in that same release. Publish the updated privacy notice before switching on signed-in voting. Use the same database for all stages.
3. When voted and pinned orders disagree, the owner can copy a comparison packet from the review page into a separate conversation on the existing Claude subscription used for triage. The packet carries only checked report titles, bug numbers, vote totals and the two orders. Draft the explanation without fetching the original reports or reading the private triage history. The owner checks the exact explanation and comparison code, then approves it on the review page. It is shown only while the current reviewed reports, vote totals and orders match that code. The owner can remove it from the review page.

The scheduled checker handles its usual triage separately. The comparison has no metered API call or change to AskRigor's research instructions. The draft uses synthetic content for verification.

## Site text for the public stage

Publish the Support section in the same release that sets `ASKRIGOR_BUG_INDEX_PUBLIC=read-only`, after verifying that signed-out readers can open the index. Publish the privacy section before setting `ASKRIGOR_BUG_INDEX_PUBLIC=enabled` to open voting.

### Support page

```html
    <section id="bug-reports"><h2>Bug reports and priorities</h2><p><a href="/atlas/bugs">Search open bug reports and proposed fixes</a>. You can compare the current priorities with the order by votes. If a report was filed for you and you want it removed from the index, email us its GitHub link.</p></section>
```

### Privacy page

```html
    <section><h2>Public bug index and votes</h2><p>You can browse and search AskRigor’s bug index without signing in. Search words are used for the current request. To vote on a bug or proposed fix, sign in to AskRigor. AskRigor stores a private code derived from your account and the report or proposal you voted for. The public page shows vote totals. Your account name and individual votes are private. The owner may share reviewed report titles, the two priority orders and aggregate vote counts with the AI used to triage bugs. The owner checks any explanation before it appears.</p><p>You can withdraw a vote or remove all your bug and fix votes on the index. In your <a href="/atlas/account">Atlas account</a>, confirm you want to delete everything you hold in the Atlas and choose <strong>Delete them all</strong>. This also deletes your bug and fix votes when the index is switched off. AskRigor deletes votes for a closed, removed or excluded report, and deletes proposal votes when a recheck confirms the wording changed or was removed. Close your GitHub issue to remove it from the index, or send its link to <a href="/support">AskRigor Support</a> if it was filed for you. GitHub controls the original issue and its history.</p></section>
```

## Checking the draft

Use a development instance with the regular Atlas sign-in and database. Apply the migrations and set `ASKRIGOR_BUG_INDEX_PREVIEW=enabled` there, with the owner on `ASKRIGOR_DEV_ACCOUNT_KEYS`. Sign in on the Account page and follow the bug reports link. Check the owner-only review page, both orders, and the accounting and erasure tests.

The separate `ASKRIGOR_BUG_INDEX_PUBLIC` switch starts at `disabled`. Use `read-only` for anonymous browsing and `enabled` for signed-in voting. Disable it to remove public access or return it to `read-only` to pause new votes. Turn off the development preview separately. The [site text for the public stage](#site-text-for-the-public-stage) ships according to step 2.

## Follow-on review

Review the draft's public read and vote boundaries, owner-only comparison and approval, the privacy notice, and account erase. The live backlog still needs the owner's review before the public rollout. The duplicate draft stays open for the owner to close.
