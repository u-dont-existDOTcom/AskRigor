# Bug report index and priorities

## Goal and scope

Give readers a searchable list of outstanding AskRigor bugs, a vote for each report and proposed fix, and a view of what rises to the top. Give the owner the same list with controls for his priorities and a reminder when those priorities put a less-voted bug first. Leave publishing and changes to what AskRigor tells an AI for the owner's decision.

## Where the list comes from

GitHub is the source of which reports are open. AskRigor's database holds one copy of the information needed to build both views. The preview reads the public AskRigor repository through GitHub's ordinary read-only interface, without credentials. It checks the exact repository ID and its public visibility before and after reading. It follows GitHub's validated next-page link. When a saved issue is missing from the list, it checks the issue directly and keeps the saved votes and priority if the issue is still open. It excludes pull requests. The preview refreshes when opened after five minutes, and shows an unavailable page if it cannot refresh. The owner can still take a report down during a GitHub outage.

Some open reports are labeled `bug` or start with an explicit `Bug:` or `Regression:` marker. Many have no consistent marker. Those declarations can identify a report automatically. The owner can add an unmarked issue by its GitHub issue number. A neutral link to the original issue is enough to list a report. The owner can make it searchable by title after reviewing the exact title on GitHub for personal or research details. Search matches approved titles, including the titles of proposed fixes, and issue numbers. A change to a title withdraws the old approved copy automatically. Closing an issue removes it and its votes on the next complete refresh. This approach keeps GitHub state and vote totals in sync without re-entering them.

The owner can attach an open issue from the same repository as a proposed fix for a bug, using its checked GitHub title. A bug can have several proposed fixes. Each fix gets its own vote total. The preview uses links to the original issues as the record of the proposals. The public launch question below covers how new proposals should be added.

## Voting, the owner's order and the reminder

Reuse AskRigor's web sign-in. A signed-in account can cast or remove one vote per bug and one per proposed fix. Store a private voting key and the item voted for. Show totals and the signed-in person's own vote. The final priority list reserves the owner's numbered positions and fills the gaps from most to fewest votes. That lets the owner move a popular bug lower. When pins compete for a position, use votes and then the older issue number to keep the order stable. Clearing a position returns the bug to the community order. People can work on or ship a fix at any vote total.

The owner's preview shows the community order beside the working priority order. It shows a reminder on every visit where a report with strictly more votes sits below a report with fewer votes because of an override. It gives an example and clears when the orders agree on all strict preferences. No message is sent off-site. Other development accounts can try voting and search, while the owner alone can set positions, approve titles, attach fixes, and withdraw reports.

## Privacy and removal

Keep the feature off by default. The first switch admits only the owner's AskRigor development accounts and the existing owner sign-in. Use AskRigor's existing signed session, same-origin forms and per-address limit. Keep the pages out of shared caches and search engines. The public site and sitemap have no entry for the preview.

Store issue numbers, whether the issue declared itself a bug, a fingerprint of its current title, and any expressly checked title. Keep report bodies, comments, submitted research, reporter names, attachments and private lessons out of the store and the page. Display copy is plain text and links point only to that repository's issue pages. The database keeps no query history. A checked title must be about the software. If its wording cannot be reused without exposing research, leave the neutral link.

A reporter can close their issue on GitHub, or contact AskRigor using its existing privacy contact if they cannot close it or need it taken down sooner. The owner can withdraw it from the preview immediately. Withdrawal removes the local text, votes, priority and attached proposals and remembers the issue number so a refresh cannot bring it back. The withdrawal leaves the source issue under GitHub's own controls. A preview voter can undo a vote. The Atlas account erase action removes their report and fix votes even when the preview is off or their account can no longer use it.

## Red-team changes

| What could go wrong | Change in the design |
| --- | --- |
| A public issue title contains part of a person's research, or is edited after review | Default to a neutral link. Require a human check of the exact title before storing or searching the displayed copy. Clear approval when the source title changes. |
| A pull request looks like an issue, or a repository moves or becomes private | Select one fixed public repository and match each result to it. Reject redirects and partial reads. Ignore pull requests and withhold the list when a refresh fails. |
| A report comes back after someone asks for removal | Save a withdrawal record before deleting the index entry. Apply that record on every refresh and discard votes and priority with the withdrawn report. |
| Repeated submissions or another site's form change the count | Require a current AskRigor session, a form sent from AskRigor, and a token tied to the action and item. Make each account's vote unique in the database. Someone with several accounts can still cast several votes, so the owner can intervene. |
| A popular proposed fix blocks a faster or safer repair | Keep fix votes separate from report ranking. Use the votes only to show preferences. |
| A tie or one extra vote with no change in order nags the owner | Put a single reminder in the owner view, and compare only pairs with different vote counts. |
| An AI assessment repeats issue text, seems binding, or outlives a changed order | Leave it out of the preview. Propose a later, clearly labeled assessment bound to the two orders it reviewed, based on checked public summaries and aggregate counts. |

## Questions before a public launch

- **Should readers see the index, vote totals, proposed fixes and the final priority order?** Recommend a read-only public page with sign-in required to vote, owner adjustments labeled where they affect order, and voter identities private. Review the open GitHub backlog for unmarked bugs before launch. Start new bug reports with a standard GitHub label and keep sensitive titles behind neutral links.
- **Should proposed fixes use public issues in the AskRigor repository?** Recommend a short software-only proposal on GitHub linked to the original bug, with AskRigor showing only the checked title and vote total. Show any new proposal to its author before posting it.
- **Should the same AI that triages reports compare the two orders and show its reasoning to both audiences?** Recommend a review in the existing triage session using checked public summaries and aggregate vote counts. Treat severity, who is affected, and workarounds as evidence. Label its judgment and show it only while the reviewed orders match. Start on the existing subscription with no paid API calls.
- **Should the privacy page describe vote storage and withdrawal before the public vote opens?** Recommend updating it first. Explain the account-linked voting key, public totals, vote removal, deletion with the account and when the report leaves the index, and the separate process for taking down a GitHub issue. Keep private lessons and research text outside this feature.

## Verification for this draft

- Exercise the same server route and voting store used by the preview with synthetic issues and accounts.
- Check membership, owner-only actions, cross-site refusals, repeat votes, search, overrides, and ties. Verify proposal votes never change bug order.
- Check that a full GitHub refresh reconciles verified closures and title edits, an omitted open issue keeps its votes, and a withdrawal before the first refresh keeps the report out. Check that a request in flight cannot save a vote after account erase.
- Run the repository's deterministic and site checks. Hand the draft and test results to the follow-on Claude review.

## Continue the review

On a development instance with Atlas sign-in, apply the database migration and set `ASKRIGOR_BUG_REPORT_INDEX=dev`. Sign in with the existing owner account or a listed development account and open `/atlas/bug-reports`. The switch accepts only `dev`. Set it back to `off` to hide the route and stop refreshes while preserving the preview's database state. A public release needs the decisions above and a separate review.

## Follow-on review

This duplicate draft stays open for the owner to close. The retained preview also puts the disagreement reminder on the owner's private page and uses the same exact repository checks.
