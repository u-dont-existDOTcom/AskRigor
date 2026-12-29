# Production living-evidence repository runbook

Status: reviewed release candidate; activate only from an exact merged AskRigor
image with the base /opt/askrigor/compose.yaml.

## Fixed topology

The repository runs on the existing AskRigor VPS as a distinct pinned
PostgreSQL 17.6 service. It joins only the internal
living_evidence_private network and publishes no host port. The research MCP
keeps its existing public/default network and additionally joins that private
network. The unrelated annas-postgres-1 service is never used.

Both host and local bootstrap connections use SCRAM password authentication.
Local peer authentication is intentionally excluded because the digest-pinned
image runs as operating-system user `postgres` while the bootstrap database
role is the distinct `askrigor_migrator`; peer authentication would reject the
official entrypoint before it could create the database or reader role. The
container health check performs an authenticated `SELECT 1` against the exact
database rather than treating a socket that merely accepts connections as a
successful bootstrap.

Persistent database state is
/opt/askrigor/state/living-evidence-postgres, owned by UID/GID 70 and mode
0700. The database container runs as that non-root UID/GID with a read-only
root filesystem, all capabilities dropped, no-new-privileges, bounded CPU
and memory, and only its database bind plus two tmpfs paths writable.

Five independent random 32-byte hexadecimal passwords live only in:

- /opt/askrigor/secrets/living-evidence-migrator-password
- /opt/askrigor/secrets/living-evidence-reader-password
- /opt/askrigor/secrets/evidence-gap-intake-password
- /opt/askrigor/secrets/research-access-password
- /opt/askrigor/secrets/research-review-password

These five host files are root-owned, group 70, mode 0440 so the non-root PostgreSQL
process can read the Compose bind-mounted secrets without making them
world-readable. The evidence-gap role has `SELECT`, `INSERT`, and `UPDATE`
only on `living_evidence.evidence_gap_submissions`; it has no access to other
repository tables and no `DELETE`, `TRUNCATE`, schema-create, role-create, or
database-create privilege. The research-access role has only the account,
entitlement-read, pending-proposal insert/read, and bounded pending-withdrawal
permissions documented below, and executes one held YouTube findings function
of migration 0019 (hold) and the nine Atlas participation functions
of migration 0022 (a participant's own state, display name, votes, comments,
reports, ending their sessions everywhere, checking a session, and deleting
everything they hold). The research-review role can
execute only the three bounded owner-review functions (inspect, decide, and the
review context of migration 0012), the five Atlas review functions of migration
0017 (inspect cards, decide a card item, record an intent, inspect intents, and
forget cards), the six held YouTube findings functions of migration 0019 (hold,
two reads, two deletions and deleting them all), the six publication functions of migration
0021 (inspect, publish, decide, edit, withdraw, and erase the texts of the
Atlas's publications) and the five moderation functions of migration 0022 (list
comments, moderate a comment, stop or restore a commenter, and set and read the
home page's picks), and has no direct table or sequence privileges. The
ordinary research service receives the reader, evidence-gap intake,
research-access, and research-review URLs through the existing
root-owned mode-0600 runtime.env. The one-shot admin profile receives only the migrator URL
through root-owned mode-0600 living-evidence-writer.env. Neither URL or
password may be printed, checked into Git, copied into a release receipt, or
placed in Compose.

## Reversible activation

1. Record the exact current research image ID/tag, healthy container ID, base
   Compose hash, public 27-tool inventory, protocol manifests, state-directory
   modes, and a rollback copy of the base Compose file.
2. Copy the exact reviewed overlay to
   /opt/askrigor/compose.living-evidence.yaml and the exact reviewed init
   and role-provisioning scripts to
   /opt/askrigor/living-evidence/init-reader.sh and
   /opt/askrigor/living-evidence/provision-evidence-gap-role.sh and
   /opt/askrigor/living-evidence/provision-research-access-role.sh and
   /opt/askrigor/living-evidence/provision-research-review-role.sh. Record hashes
   and use root ownership/mode 0600 for the overlay and 0555 for each script.
3. Create the state directory as UID/GID 70 mode 0700; create the five secret
   files atomically under a root umask from independent openssl random-byte
   calls without printing any value, then set root:70 ownership and mode 0440.
   The third is the evidence-gap intake password, the fourth is the
   research-access password, and the fifth is the research-review password.
4. Create the writer environment and append the four reader configuration
   names to runtime.env with an in-memory, non-echoing editor. The exact
   non-secret settings are schema living_evidence, SSL mode disable on the
   Docker-internal network, and reuse switch true.
5. Render the combined base plus overlay configuration and verify the image,
   no PostgreSQL published port, internal network, mounts, security controls,
   and secret-file references. Start only living-evidence-postgres and wait
   for its health check.
6. Run the exact merged image's one-shot admin entry point with migrate. Then
   run `/usr/local/bin/provision-evidence-gap-role` and
   `/usr/local/bin/provision-research-access-role` and
   `/usr/local/bin/provision-research-review-role` inside only the PostgreSQL
   service. Each reads mounted secrets, revokes repository-wide access, and
   grants only its documented tables and operations. The research-access role
   may select/insert/update `research_use_accounts`, select entitlements,
   select/insert pending proposals, and execute the bounded pending-withdrawal
   function and, from migration 0022, the nine Atlas participation functions.
   It cannot grant entitlements, review proposals, or write canonical
   evidence.
   Verify migration identity and query the catalog as the migrator to prove
   askrigor_reader has CONNECT, schema USAGE, and SELECT on every table/view
   except `held_youtube_findings` (migration 0019) and the notice rollback hold
   tables, which only the migrator reads,
   has no INSERT/UPDATE/DELETE/TRUNCATE privileges, and defaults to read-only
   transactions. Separately connect as `askrigor_evidence_gap_intake` and prove
   that it can select/insert/update the intake table but cannot delete from it,
   select another repository table, create a persistent or temporary object,
   or use another schema. Connect separately as `askrigor_research_access` and
   prove those exact allowlisted operations work while entitlement writes,
   proposal review-state updates, canonical-table writes, deletes, truncation,
   temporary objects, and schema creation fail.
   Connect separately as `askrigor_research_review` and prove that the exact
   inspect/decide/context functions work while direct proposal-table reads or updates,
   canonical-table reads or writes, temporary objects, and schema creation fail.
   Prove too that the five Atlas functions work while the Atlas tables, the
   `atlas_public_number_seq` sequence, `erase_atlas_wording`,
   `atlas_redaction_permits`, `atlas_question_erasable` and
   `atlas_numbers_without_labels` are refused.
7. Recreate only research-mcp with the combined Compose selection. Verify it
   remains non-root/read-only/capability-free, joins exactly its prior network
   plus the internal repository network, stays healthy, and does not emit
   connection strings or database errors.
8. Run a repository miss and normal fresh audit, then import one reviewed
   source-linked audit and run an exact hit plus one deliberately stale/mutated
   forced-fresh case. Record only identifiers, hashes, states, timings, image
   identities, and allowlisted reason codes.

## Public evidence-gap and Auth0 activation

The public form reuses this private PostgreSQL service; Railway is not needed.
Assemble `ASKRIGOR_EVIDENCE_GAP_DATABASE_URL` in the mode-0600 runtime.env with
the dedicated intake role and its Docker-internal hostname. Add a separately
generated 32-byte base64url narrative key, a non-secret key ID, and a separate
high-entropy internal review key. Never print or receipt their values.

The external authorization server is Auth0. Configure the production tenant
for the canonical resource `https://mcp.askrigor.com/mcp`, enable Resource
Parameter Compatibility, Include Issuer in Authorization Responses, and
offline access. Define `research:use` for every connected research user and
`cases:review` only for the owner reviewer. Use a regular confidential OAuth
application with only authorization-code and refresh-token grants, OpenAI's
exact callback URL, and per-application user-delegated grants for those scopes.
Enable the reviewed public account connection for ordinary research users;
keep every unrelated connection disabled. Supply the
static client ID and secret directly in ChatGPT's OAuth setup; never put the
secret in Git or the runtime environment. The runtime receives only the
non-secret Auth0 issuer, JWKS URL, resource URL, exact allowed client ID, and
stable owner-reviewer subject. It rejects a validly signed token from another
client. The exact owner subject is checked independently only for cross-user
case review; it is not a global research-user allowlist. This path avoids Auth0's Enterprise-only
`private_key_jwt` and role-management features.

## Developer findings and owner-review release gate (PR #684)

Developer enrollment is not a research-sharing mode and does not grant owner-review authority. A developer account may
remain in `FREE_CONTRIBUTOR` mode, but the server derives a private `supervisor_review_required` marker at findings save.
The card is not automatically published, and `publish_cards` must refuse it. Only a hash-bound owner acceptance or edit
publishes the corresponding finding with its checked status; rejection publishes nothing. Migration `0049` permits an
identical unchecked publication to retain its existing P number only when the database also verifies the actual
acceptance/edit decision for the card being reviewed. Apply migration `0049` before deploying the image that contains PR
#684; never start the new server image against the old schema.

Owner review has two independent gates: the verified token must contain `cases:review`, and its exact OAuth subject must
match the configured owner-reviewer subject. The primary owner remains the single exact subject in
`ASKRIGOR_OAUTH_ALLOWED_SUBJECT`. When the owner approves a second login for Atlas findings review, set the optional
`ASKRIGOR_OAUTH_ADDITIONAL_FINDINGS_REVIEWER_SUBJECT` in the private runtime configuration, without replacing the primary
owner. It admits only list, inspect, accept, edit and reject findings on the primary ChatGPT connector, never wording
erasure or other owner actions. Both subjects still require the verified token's `cases:review` scope for review. A
developer account reference is not proof of reviewer identity: compare the tenant's exact user subject to the signed-in
account's derived reference within the trusted runtime before setting it. Do not commit or print the actual subject.
Leave the optional setting unset to preserve the previous behavior. Also verify that the Auth0 API defines `cases:review` and
that the ChatGPT metadata client has the user-delegated grant for that scope. Do not ask the person to reconnect or
retry a declined scope request until both the API permission and client grant are correct.

<a id="verify-developer-findings"></a>After deployment, use `manage_research_access` action `inspect` as the read-only diagnostic. For a developer account it
must report `developerAccount=true` and `ownerReview.hasScope`, `ownerReview.subjectAllowed` and `ownerReview.authorized`
separately. Do not call the owner-only review tool while either gate is false. Verify that a newly saved developer card
stays private, an actual acceptance/edit publishes it as checked, a rejection publishes nothing, and an ordinary
free-contributor card retains its existing publication behavior.

Before enabling the switches, deploy the public privacy/terms bytes that name
the case store, OpenAI ChatGPT review, Auth0 reviewer authentication, current
retention, withdrawal behavior, redaction limitations, reciprocal free mode,
and paid-private alternative. The public evidence-gap form remains separate
and pseudonymous; connected research uses Auth0.

Provision a distinct 32-byte canonical base64url identity-HMAC secret and add
the following non-secret research-access configuration to `runtime.env` along
with the dedicated role URL: `ASKRIGOR_RESEARCH_ACCESS_ENABLED=true`, schema
`living_evidence`, Docker-internal SSL mode `disable`, and the same Auth0 OAuth
resource configuration. Never receipt the connection string or identity
secret. There is no checkout in this release; `PAID_PRIVATE` activates only
after a maintainer has separately recorded an active entitlement.

Add `ASKRIGOR_RESEARCH_REVIEW_ENABLED=true`, the dedicated review-role URL,
schema `living_evidence`, and Docker-internal SSL mode `disable` to the same
mode-0600 runtime environment. The review URL must use
`askrigor_research_review`, not the access role or migrator. It can call only
the hash-bound inspect/decide functions, the read-only review context
function, the five Atlas review functions and the six held YouTube findings
functions, and cannot read tables directly.

Owner answer 190a (2026-10-27), extending 140b: all active research accounts, including free contributors, register
a plain answer before research, and their checked answers end with a note
comparing the two. Mark an account dev with `ASKRIGOR_DEV_ACCOUNT_KEYS` in the
same runtime environment: a comma-separated list of account references, the
12 hexadecimal characters AskRigor shows a signed-in user who asks for their
account reference, which are the first 12 of the account's `account_key` in
`research_use_accounts` (a full 64-character key also works; neither is a
secret; an entry that is neither is ignored). Migration
`0013_research_plain_answer_note` adds each account's note setting
(`plain_answer_note`, on by default); the access role's existing table grant
covers it. Apply it with the one-shot admin `migrate` before an image that
reads it serves, since the access store reads that column on every research
call. An earlier image does not read it, so a rollback needs no step.

Owner answer 143a (2026-10-21): a paid private account files a research map
only with the user's yes to the answer's offer. Migration
`0014_research_map_consent` adds `consent_receipt_sha256` to
`research_contribution_proposals` (the SHA-256 of the finalization receipt
whose offer the user accepted, never the receipt), a check that only a
`RESEARCH_FRONTIER` proposal carries one, a unique index so one yes files one
map, and a new body for the proposal account guard that admits an active paid
private account's map with its digest and nothing else from that account. The
access role's existing table grant covers the column. Apply it with the
one-shot admin `migrate` before the image that files such maps serves. An
earlier image never files a paid private proposal, and the guard still admits
free contributors as before, so a rollback needs no step.

Owner question 154 (2026-10-21): an account's connector lessons carry a
detailed report only when the user turned detailed lesson reports on. Migration
`0015_research_detailed_lesson_reports` adds each account's setting
(`detailed_lesson_reports`, off by default; never a report, which is stored only
in the private lessons repository); the access role's account-settings grant
covers it. Apply it with the one-shot admin `migrate` before an image that
reads it serves, since the access store reads that column on every research
call. An earlier image does not read it and accepts no detailed report, so a
rollback needs no step.

Owner answer 171, default 5: migration `0023_research_findings_save_switch` adds the account's `findings_save`
setting, on by default. Only a dev account may change it through `manage_research_access`. The access role's
column-level UPDATE grant covers this setting, the plain-answer note, detailed lesson reports, and the columns
used for enrollment and revocation; it cannot update the account key or creation time. Apply the migration and
reprovision the access role before serving the image that reads the setting. The regression harness turns saving
off before a run and on afterwards, recording both. An earlier image ignores the setting, so rollback to it
requires pausing regressions to avoid saving their cards again; the column and choice can remain in place.

Atlas Release B (19 Nov 2026): migration `0042_atlas_person_readings` adds the readings that mark unverified claims
about named people, the disputed sentences, the private disputes and the reading's daily spend, and its functions;
reprovision the review role (this folder's `provision-research-review-role.sh` grants them). The mark stays off until
`ASKRIGOR_ATLAS_PERSON_MARK` names the instant it was switched on (an ISO time, such as `2026-11-20T09:00:00Z`): findings
published before it show under a banner until the worker has read them, later ones only once read. The reading uses
`ASKRIGOR_ATLAS_PERSON_READING_KEY_FILE` and `_WORKSPACE_ID` (by default the meaning judge's) and
`ASKRIGOR_ATLAS_PERSON_READING_DAILY_CAP_USD` (default 1; for the first 24 hours after the switch the cap is USD 5,
counted under the switch's date, unless the setting is 0). The owner's notices (legal letters, data requests,
refusals, parked findings and changes on findings the owner checked) stay in the private table until he acknowledges
them; nothing is sent. Before the mark, give the daily scheduled check that writes his Inbox a step that calls the
review tool's `list_person_notices` under the owner's login, writes one Inbox item per open notice (kind, finding,
dispute number; a legal one flagged), and calls `ack_person_notice` with `later_inputs.personNotice` when he has
answered it (the shell route is `person-claims-admin.js notices` and `ack <notice> owner`); the log counts what is
open, hourly. The old `ASKRIGOR_ATLAS_PERSON_NOTICE_URL` and `_SECRET` settings are gone. Publish the privacy and terms text with the setting, not before. Roll back only to a build that has Release B: an older image shows these claims without their mark, on lists,
kept pages and lookups alike. If an older image is unavoidable: pause the writers (no saves and no `show_on_pages`), and
with the mark still on, withdraw every publication `node apps/research-mcp/dist/atlas/person-claims-admin.js
rollback-list` prints (unread findings, findings with a marked claim, and findings with a sentence taken off or left
out) with the owner's `unpublish_finding`, and every curated scorecard row (G-number) it prints with the glance review's
withdrawal; only then unset `ASKRIGOR_ATLAS_PERSON_MARK` and let the older image serve. The same tool lists the open disputes (`queue`) and takes a sentence off or puts it back (`take-off`, `restore`).

Earlier notice v3 (owner answers 159, 1b and 7, and 160b, 2026-10-22): the free
contributor notice's third version, `free-contributor-v3-2026-10-22`, says that findings
the owner accepts may be published in the public Atlas and what deleting a
findings card removes and what stays. Migration `0016_research_use_notice_v3`
replaces the account table's notice check, under the name 0011 gave it
(`research_use_accounts_free_notice_check`), with one that admits v1, v2 and
v3; it adds no column or grant. Apply it with the one-shot admin `migrate`
before an image that offers v3 serves, since that image stores v3 rows.

An earlier image, such as build `71f09f63`, reads only v1 and v2 and fails the
access check of an account whose row carries v3, so an image rollback below v3
holds those rows first. `research-use-notice-v3-hold.sql` copies each v3
account row, unchanged, into `research_use_notice_v3_hold` and marks the
account revoked, a state the earlier image reads; the person leaves it by
accepting that image's notice, v2, or by activating an entitled paid private
account. `research-use-notice-v3-restore.sql`, run once an image that reads v3
serves again, puts back each account still exactly in the held state and
empties the table. An account the person changed meanwhile keeps its newer
row, and the v3 image asks a v2 account to accept v3 as usual. Both scripts are
idempotent, run as the migrator in the form of the v2 scripts (the exact
command is in `../../docs/superpowers/plans/2026-10-01-pr246-production-release.md`),
and change no other table: entitlements, proposals and Atlas rows stay as they
are. Only the hold table's owner, the migrator, can read it; the hold removes
every other grant, including the reader's default-privilege one.
`npm run contributor-access:notice-v3-rollback-acceptance` checks both against
real PostgreSQL in Docker. The rollback's order, with migration 0017, is at the
end of the Atlas section below. A rollback to an image that reads only v1 also
runs `research-use-notice-v2-hold.sql`, and later its restore; the two holds
move different rows, so their order does not matter.

Owner answer 171 (2026-10-25; approved, built, not yet released): the free
contributor notice's fourth version, `free-contributor-v4-2026-10-25`, says free
cards publish on save, written without the person and marked "Not checked by
supervisors yet" until review, with votes and comments by signed-in accounts.
Deleting a card removes it from the Atlas unless its findings were accepted;
an accepted finding stays while valid. Paid private findings still publish
only after acceptance. Migration `0020_research_use_notice_v4` admits v1 to v4
under the same `research_use_accounts_free_notice_check`, without new columns
or grants, and is safe to run again. Run the one-shot admin `migrate` before
an image offering v4 serves. Earlier accounts accept v4 before free research.

For an image rollback below v4:

1. Stop and disable `askrigor-research-promotion.timer`.
2. As the migrator, run `research-use-notice-v4-hold.sql` before swapping images.
   It copies v4 rows unchanged into `research_use_notice_v4_hold`, removes all
   non-owner grants and marks those accounts revoked. The person may accept
   the earlier image's notice or activate an entitled paid private account.
3. Restore the selector and runtime settings from this release's rollback
   folder, recreate only `research-mcp` with the earlier reviewed image and
   check its health.
4. Run the v4 hold once more to catch acceptance between the first hold and
   the image swap, then re-enable the timer against the restored image.

Undo no migration: 0020 stays and widens only the notice check. Settings,
entitlements, proposals and Atlas rows stay unchanged. For a target below v3,
also use the v3 pair above; for a target below v2 use the v2 pair. Each hold
moves only its own notice version. To serve v4 again, run this release's
`migrate`, swap to its image, then as the migrator run
`research-use-notice-v4-restore.sql` only after that image serves. It restores
only accounts still exactly in the held state, keeps newer account choices,
and empties the hold table; both scripts are idempotent. The table stores only
the account fields already held, and only the migrator can read it.
`npm run contributor-access:notice-v4-rollback-acceptance` checks the scripts
with real PostgreSQL in Docker, including v1, v2 and v3 accounts, changed
accounts, settings and every other table. It is not part of the hermetic gate.

Owner answer 253a (2026-11-05; built, not yet released): the free contributor
notice's fifth version, `free-contributor-v5-2026-11-05`, says a findings card's
summary of what communities reported holds the communities, counts of what
people reported and links to the forum threads AskRigor read, never their posts
or names, YouTube comments or video IDs. Migration `0028_research_use_notice_v5`
admits v1 to v5 under the same `research_use_accounts_free_notice_check`,
without new columns or grants, and is safe to run again; renumber it when the
Atlas stack next takes in main. Run the one-shot admin `migrate` before an image
offering v5 serves. Earlier accounts, v4's included, accept v5 before free
research, and a card saved for an account still on v4 stores no thread link.
Right after the deploy, before any research or regression run, the owner's
login accepts v5 (`manage_research_access` `inspect`, then
`accept_free_contributor` with the v5 agreement), since free research refuses
an account still on v4. A dev account the regression harness uses first
switches card saving off (`set_findings_save` with `findingsSave: false`, which
works whatever notice the account accepted, since it publishes nothing), then
accepts v5; switching saving back on needs v5.
For an image rollback below v5, follow the v4 order above with
`research-use-notice-v5-hold.sql` and `research-use-notice-v5-restore.sql`
(`research_use_notice_v5_hold`; held accounts may accept v4 on the earlier
image). Undo no migration: 0028 stays and widens only the notice check.
`npm run contributor-access:notice-v5-rollback-acceptance` checks the pair with
real PostgreSQL in Docker, including v1 to v4 accounts.

Owner answer 307b (15 November 2026; built, not yet released): the free
contributor notice's sixth version, `free-contributor-v6-2026-11-15`, says a
card may link a video that a person named. A saved findings card and its page
in the public Atlas may link a YouTube video that a person named themselves (the
asker, someone reporting what worked for them, or AskRigor's owner); videos that
AskRigor itself finds through YouTube's search stay out, as before; cards still
hold no YouTube comments. Migration `0036_research_use_notice_v6` admits v1 to
v6 under the same `research_use_accounts_free_notice_check`, without new columns
or grants, and is safe to run again. Run the one-shot admin `migrate` before an
image offering v6 serves. The privacy page and terms say the same; the release
sets their effective dates. Version 6 is material, so earlier accounts, v5's
included, accept v6 before free research. The owner's own login needs no step:
its first call accepts v6 by the owner's standing instruction and records it
(the next paragraph). Any other dev account the regression harness uses first
switches card saving off (`set_findings_save` with `findingsSave: false`, which
works whatever notice the account accepted, since it publishes nothing), then
accepts v6; switching saving back on needs v6.
For an image rollback below v6, follow the v4 order above with
`research-use-notice-v6-hold.sql` and `research-use-notice-v6-restore.sql`
(`research_use_notice_v6_hold`; held accounts may accept v5 on the earlier
image, the owner's own login too: the standing instruction never reactivates a
revoked login). Undo no migration: 0036 stays and widens only the notice check.
For a target below v5, also use the v5 pair; each hold moves only its own
notice version. Neither script holds how the notice was accepted, so a restored
account's way of acceptance reads as "not recorded".
`npm run contributor-access:notice-v6-rollback-acceptance` checks the pair with
real PostgreSQL in Docker, including v1 to v5 accounts, an account the standing
instruction accepted, and what becomes of the acceptance record.

Image rollback hazard of the same release, as for the release of 5 November
below: an image from before it cannot parse a row that holds a named video's
link (`named_videos`). Three kinds:

- **Publications** whose `published_json` holds it: the earlier image's pages
  leave such an unreviewed publication out, and its publication store refuses the
  row, so its owner tools that list publications fail on it.
- **Atlas intents and accepted versions** whose research holds it
  (`content.research.named_videos`; `atlas_finding_versions.research`): the
  earlier image parses the research strictly.
- **Findings cards** stored with it, which the earlier image's review reads as
  unreadable.

A link is stored only when a research answer names a video and its card is
saved, so check first, read-only, as the migrator:

```sql
SELECT count(*) FROM living_evidence.atlas_publications
 WHERE published_json ? 'named_videos';
SELECT count(*) FROM living_evidence.atlas_finding_intents
 WHERE payload_json -> 'content' -> 'research' ? 'named_videos';
SELECT count(*) FROM living_evidence.atlas_finding_versions
 WHERE research ? 'named_videos';
```

and count the findings cards saved since the release in the owner's review.
With none of any, the rollback needs no step beyond the notice's hold. With
some, the earlier image needs a hotfix that reads them tolerantly, with the
publications withdrawn first if they must not show meanwhile. At the release,
make the first research that names a video the last acceptance step, after
everything else is confirmed, so that a rollback for another reason meets none.

The owner, 6 November 2026 (built, not yet released; plan
`../../docs/superpowers/plans/2026-11-07-next-build.md`): a new notice version asks again only when it collects or
publishes more, and the owner's own login (`ASKRIGOR_OAUTH_ALLOWED_SUBJECT`) accepts each new one by the owner's
standing instruction. Migration `0031_research_notice_acceptance` adds `notice_accepted_by` and
`notice_accepted_at` to `research_use_accounts`, backfills `PERSON` at `activated_at` for active free accounts the
first time it runs, and adds a trigger that clears both whenever a write moves `activated_at` without them, and a
check admitting only `PERSON` and `OWNER_STANDING_INSTRUCTION_2026_11_06`. Its release: run the one-shot admin
`migrate`, then re-run `/usr/local/bin/provision-research-access-role` inside the PostgreSQL container (the grant
now names both columns), before the image that reads them serves. An earlier image never reads the columns, so a
rollback needs no step; its writes leave the pair cleared, which reads as "not recorded", and the notice hold and
restore scripts leave it cleared too. Undo no migration.

Owner answer 419a (26 November 2026; built, not yet released; plan
`../../docs/superpowers/plans/2026-11-25-terms-at-sign-up.md`): AskRigor's terms page at sign-in records a person's
yes there as `PERSON_SIGN_IN_PAGE`. Migration `0044_research_notice_sign_in_page` replaces 0031's
`research_use_accounts_notice_acceptance_check`, under the same name and only while it lacks that value, with one that
also admits it, and adds `research_terms_page_answers` (the security review of 26 Nov 2026): the first answer given
with each of the Action's tokens, by the token's SHA-256, kept only until the token can no longer be used, so it answers
once; each use of the page deletes the rows past their time. Nothing in a row names a person, and no other column, row,
trigger or grant changes; it is safe to run again. Release: run the one-shot admin `migrate`, then re-run
`/usr/local/bin/provision-research-access-role` inside the PostgreSQL container (the grant now names the new table:
select, insert and delete), before the image that uses them serves; the access role's grant already names
`notice_accepted_by`. The page, `/account/terms`, answers 503 until `ASKRIGOR_AUTH0_TERMS_SECRET` is in the research
server's environment, the same value as the Auth0 Action's `TERMS_SECRET`, and is reached only once the owner attaches
the Action. An earlier image never reads `research_terms_page_answers`; leave it in place on a rollback, or empty it
(`DELETE FROM living_evidence.research_terms_page_answers`), which only lets a token still within its ten minutes answer
again. Image rollback hazard: an image from before 0044 cannot read an account row holding `PERSON_SIGN_IN_PAGE`, and
that account's research fails on it. Detach the Auth0 Action first (`../../ops/auth0/actions/terms-at-first-sign-in.md`),
so no new row gets it, then, as the migrator, before the earlier image serves:

```sql
SELECT count(*) FROM living_evidence.research_use_accounts WHERE notice_accepted_by = 'PERSON_SIGN_IN_PAGE';
UPDATE living_evidence.research_use_accounts SET notice_accepted_by = 'PERSON'
 WHERE notice_accepted_by = 'PERSON_SIGN_IN_PAGE';
```

The person's own yes stays theirs, at the same time; only where they gave it is lost. Undo no migration.

Owner answers 279a and 280a (9 November 2026; built, not yet released; plan
`../../docs/superpowers/plans/2026-11-09-research-steering.md`): migration `0032_research_call_record` adds the
content-free call record (`research_call_record`, each row deleted 7 days after its call), and
`0033_research_steering` adds each account's research style (`research_style`, `check_back_minutes`,
`adjustment_detail`, with defaults and a check). The privacy page change for the call record goes live with the site
before or with the image, with its effective date set to the release day. Release: run the one-shot admin `migrate`,
then re-run `/usr/local/bin/provision-research-access-role` (the grant now names the three style columns and the call
record table), before the image that uses them serves. An earlier image reads neither, but it doesn't sweep the call
record either, so a rollback below this image empties the table (`TRUNCATE living_evidence.research_call_record`)
to keep the 7-day promise. Undo no migration.

Owner answer 289a (12 November 2026; released the same day): migration `0034_research_call_record_plan_next` adds
the nullable `research_call_record.plan_next` column, `plan_research`'s decision (`ask` or `go_on`) from AskRigor's own
result, with a check that admits a value only on a `manage_research_access` row with action `plan_research`. The
privacy page's call-record paragraph changes with it. Release: run the one-shot admin `migrate` before the image that
writes the column serves; the access role's table grant already covers a new column, so no role is re-provisioned.
An earlier image writes no decision (the column stays empty), so a rollback needs no step. Undo no migration.

Owner answer 303a (14 November 2026; released the same day at 10:15 UTC, after the owner typed "303a" in chat):
migration `0035_research_menu_learning` adds learn mode for dev accounts: the switch
`research_use_accounts.learn_menu_choices` (false by default), the table `research_menu_choices` (a dev account's own
menu choices and reasons, the newest 20, deleted when learn mode is turned off; revoked from PUBLIC and the canonical
reader, as the call record is), and `research_call_record.plan_lane`, the lane AskRigor's own plan gave a
`register_plain_answer` call, with a check that admits a value only on such a row. Release: run the one-shot admin
`migrate`, then re-run `/usr/local/bin/provision-research-access-role` (the grant now names `learn_menu_choices` and
the new table), before the image that uses them serves. An earlier image neither reads the table nor can turn learn
mode off, so a rollback below this image empties the table and turns the switch off
(`DELETE FROM living_evidence.research_menu_choices; UPDATE living_evidence.research_use_accounts SET
learn_menu_choices = false WHERE learn_menu_choices;`) to keep the promise that what was kept can be deleted. Undo no
migration.

AskRigor#477 stage 1 (owner answer 329a, 16 November 2026; built, not yet released; design
`/home/joel/askrigor-releases/20261116-477/design-v2.md`): migration `0037_research_dossiers` adds a free
contributor's private research dossier: the tables `research_dossiers`, `research_dossier_versions`,
`research_dossier_identifiers`, `research_dossier_requests` (each save request and the version it got, so a retry
returns its own) and `research_dossier_events`, the sequence `research_dossier_number_seq` (ARD numbers, four digits
at least and every digit past them), five SECURITY DEFINER functions and a trigger on `research_use_accounts` that
withdraws an account's dossier versions still waiting for review when the account is revoked. A save checks the
account under a row lock that a revocation, a switch to paid private or card saving switched off waits for, and
that waits for them. It is additive and safe to run again; it changes no existing table, row or grant. Every table
and the sequence are revoked from PUBLIC and from the canonical reader, whose default grants would otherwise read
them; the functions are revoked from PUBLIC. Release, in this order: run the
one-shot admin `migrate`; re-run `/usr/local/bin/provision-research-access-role` (it now grants
`append_research_dossier_version`, `latest_research_dossier_version` and `read_research_dossier_version`) and
`/usr/local/bin/provision-research-review-role` (it now grants `erase_research_dossiers(text, timestamptz)`, which
`forget_card` calls with the research-thread key of the save it forgets, never a card number, which several people's
saves can share);
then serve the image, and only then set `ASKRIGOR_RESEARCH_DOSSIERS=enabled` in `runtime.env` and recreate
`research-mcp`. Without the setting nothing is asked for or saved. Turning it off again stops new saves and keeps what
was saved.

Owner answer 400a (22 November 2026; promise P69): `ASKRIGOR_SAFETY_LIMITS=on` in `runtime.env`, then recreate
`research-mcp`, has `finalize_research` read `later_inputs.safety_limits` (the research steps a model's or app's own
safety rules limited, as the AI declares them under HRP 20.6.44's LimitsNote) and list each as a limit saying who
reports it, with one line above the final check panel's fold (`docs/final-check.md`). Off in the code's default; any
other value, or none, turns it off, which is its rollback: nothing is stored, so nothing needs undoing. AskRigor's own
planning call and review log `fallback_answered` or `fallback_refused` whatever the setting.

W45 (4 December 2026; built, not released): `ASKRIGOR_PLAIN_GUIDANCE` in `runtime.env`, `off` (the default, and any
other value), `dev` or `on`, then recreate `research-mcp`. Where it holds, AskRigor's results say what a tool does and
whose rule or setting applies instead of giving the AI orders (`docs/research-contributor-access.md`); off is its
rollback, since nothing is stored.

Owner answers 413a, 412a and 416a, and promise P90 (24 and 27 November 2026; built, not released):
`ASKRIGOR_CLAIM_ACCOUNTING`, `ASKRIGOR_HRP_CORE`, `ASKRIGOR_PLAN_INDIRECT` and `ASKRIGOR_CLOSING_COMPARISON` in
`runtime.env`, each `off` (the default, and any other value), `trial`, `dev` or `on`, then recreate `research-mcp`. The
first has the research menu account for the quick answer's claims; the second has `register_plain_answer` (or, without
room for it there, `plan_research`) hand over HRP's core, with the final check's one note when no receipt shows it
(`docs/research-contributor-access.md`, `docs/final-check.md`); the third has AskRigor's own plan reach for evidence one
step away, so it changes nothing while `ASKRIGOR_RESEARCH_PLANNER` is off, and nothing for an account AskRigor does not
plan for, whatever its mode. The fourth has the final check's closing comparison count a study read in full or as its
abstract and show the paper's sentence a point rests on when it finds it (`docs/final-check.md`), looking each sentence
up in the texts and under the deadline the source lines use. In mode `trial` a switch holds for a dev account only while
a session's test window has it on (`manage_research_access` action `set_research_trial`), so nothing changes for anyone
by setting it; `dev` holds for every dev account, `on` for every account. Nothing is stored by any of them, a window is
in the process's memory alone, and setting all four to `off` (or removing them) and recreating the service is the
rollback: no migration, grant or tool-list change goes with them.

`ASKRIGOR_FULL_PROTOCOL` in `runtime.env` uses the same four modes and defaults to `off`. It adds the full-protocol
instruction to active accounts' `inspect` results and to successful signed-in calls on `/mcp/gemini` other than
`load_protocol`. In `trial` mode, `later_inputs.researchTrial.fullProtocol` enables it for one dev account's window.
Recreate `research-mcp` after changing the setting. For rollback, set it to `off` or remove it and recreate the service.
The instruction adds no stored data. Each rollout stage requires the owner's approval because answers may take longer.

Owner answer 457 (2 December 2026; built, not released): `ASKRIGOR_FIRST_LOOK=enabled` in `runtime.env`, then recreate
`research-mcp`, turns on the first look's trial for the dev accounts (`ASKRIGOR_DEV_ACCOUNT_KEYS`) only: AskRigor's own
planning call may put a question in lane `first_look` and `register_plain_answer` hands over a first look instead of
research (`docs/research-contributor-access.md`), so it does most while `ASKRIGOR_RESEARCH_PLANNER` is on. Any other
value, or none, is off. Nothing is stored and no tool list changes; setting it to `off` (or removing it) and recreating
the service is the rollback.

W48 table figures (draft, owner answer 516a). Set `ASKRIGOR_TABLE_FACTS` in `runtime.env` and recreate `research-mcp`.
The default is `off`. Mode `dev` enables development accounts. Mode `trial` enables a development account during its
`tableFacts` test window. Other values, including `on`, act as off. An enabled paper read indexes JATS or admitted HTML
table cells and warns about a printed percentage outside its count’s rounding band. Both paper-reading tools accept
`later_inputs.table_figures` for arithmetic on named cells. The index expires with the document handle. To roll back,
set the switch to `off` and recreate the service. See `docs/table-facts.md`.

<a id="inspect-reminder"></a>Owner answer 472a (5 December 2026): set `ASKRIGOR_INSPECT_REMINDER=enabled` in `runtime.env` and recreate
`research-mcp` to turn on the reminder on discovery tools for active accounts on `/mcp` and `/mcp/claude` that have
no inspect in the last hour. Unset, `off`, and every other value leave it off. Each extra lookup may delay the reply by
up to 300 ms. A failed or timed-out lookup gives the ordinary discovery result. Inspect waits up to 300 ms for its
record to be written, then can reply while the write finishes. To roll back, remove the setting or set it to `off`
and recreate `research-mcp`. The switch requires no migration or tool-list refresh.

Owner answer 482c (9 December 2026; released 17 December 2026, `trial` in production under owner answer 532 2a):
`ASKRIGOR_HEALTH_DECLARATION` in `runtime.env`, `off` (the default, and any other value), `trial`, `dev` or `on`, then recreate `research-mcp`. Where it holds, `inspect` asks the
AI whether the research target touches health or safety, the registration's receipt signs the answer, and the final
check leaves the health-only declarations out of research declared outside health and safety (`docs/final-check.md`);
AskRigor's own planning call opens its rubric for questions in any field. Nothing is stored and no tool list changes;
setting it to `off` (or removing it) and recreating the service is the rollback.

Optional, off by default, the owner's decision (Codex's final check): `ASKRIGOR_DOSSIER_PRIVACY_READING=on` in
`runtime.env` has every dossier read for personal details before it is stored
(`apps/research-mcp/src/findings/dossier-privacy-reading.ts`), on the research planner's own Claude API path: its key
file (`ASKRIGOR_RESEARCH_PLANNER_KEY_FILE`), its day's cap (`ASKRIGOR_RESEARCH_PLANNER_DAILY_CAP_USD`, within the
owner's ceiling with the meaning judge's) and its state file. It does not need `ASKRIGOR_RESEARCH_PLANNER=on`: with the
planning call off, those settings still serve this reading and the conflict comparison of public dossiers, and nothing
else. The planner's other settings must stay valid or unset: an invalid one is logged as `settings_invalid` and stops
the readings too, so no dossier is saved. Builds before 24 December 2026 need the planning call on, and with it off
save no dossier. One call per dossier to `claude-haiku-5-5`, the smallest model the
planner prices: at most 64,000 characters of the dossier's text fields (never its identifiers, the chat or the
answer; a typical dossier has about 7,500, and only one near every limit of the schema is longer), 1,024 reply tokens
and 8 seconds, no retry. A refusal, a reply that is no reading, a text too long, a timeout, an error or the day's cap
leave the dossier unsaved, with the reason in `research_dossier`. Expected cost per dossier at the list price the
planner counts (USD 0.10 per million input tokens and 0.50 per million output tokens): about USD 0.0004 for a typical
dossier (some 2,200 tokens in with the rubric, up to 300 out), about USD 0.002 for the longest that fits (some 16,000
tokens in, 1,024 out), never more than about USD 0.007. It sends the dossier's text to Anthropic's API, which the
privacy page says (owner answer 334a, 16 November 2026: the release turns the reading on, with the planner's settings
above in `runtime.env`).

Image rollback hazards (Codex's review of 16 November 2026, finding 7): an earlier image never reads the five
tables, so its pages, review and research are unaffected, and its `finalize_research` drops a
`later_inputs.research_dossier` with a note and checks the answer as before. Two things need care.

1. The notice hold revokes, and revocation withdraws. Roll back no lower than `ce1d677a` when you can: it reads notice
   v6, so no hold runs and no account changes. A target below v6 (`80ebc006` or earlier) needs the v6 hold above, which
   marks every v6 account `REVOKED`; on its own that fires `research_dossiers_withdraw_on_revocation`, which withdraws
   every version of their dossiers still waiting for review, for good: the restore puts the accounts back but never a
   version's review state, since a withdrawal is an append-only event. So for such a target, stop `research-mcp` before
   each run of the hold, run it as the migrator with the trigger off, and turn the trigger on again before
   `research-mcp` starts; the two counts of withdrawals must match (the restore needs no step: the trigger fires only
   when an active account is revoked):

   ```sql
   SELECT count(*) FROM living_evidence.research_dossier_events WHERE event = 'withdrawn';
   ALTER TABLE living_evidence.research_use_accounts DISABLE TRIGGER research_dossiers_withdraw_on_revocation;
   -- here, research-use-notice-v6-hold.sql, as above
   ALTER TABLE living_evidence.research_use_accounts ENABLE TRIGGER research_dossiers_withdraw_on_revocation;
   SELECT count(*) FROM living_evidence.research_dossier_events WHERE event = 'withdrawn';
   ```

   With `research-mcp` stopped, no one's revocation lands while the trigger is off. A person who revokes later, on
   the earlier image, still withdraws their versions, even while the hold has marked their account `REVOKED`: the
   trigger also fires when a revoked account is revoked again at a new time, which is how that revocation is written
   (Codex's second pass), and the restore then leaves their account revoked.
2. An earlier image's `forget_card` cannot erase a dossier, and it strips the research-thread key from the person's
   card markers, the only link this image's `forget_card` follows to their dossiers, those saved without a card too
   (no card number finds a dossier: several people's saves can share one). So while an earlier image serves, hold
   `forget_card` requests until the dossier-aware image serves again (the privacy page promises no deadline). For one
   that cannot wait, first recover the thread key from the named card's issue on GitHub: its body ends with the hidden
   marker `<!-- askrigor-findings-card:<data> -->`, whose data is base64url JSON with the key as `thread`. Then, as the
   migrator, erase that thread's dossiers and check that none is left before the earlier image's `forget_card` runs:

   ```sql
   SELECT living_evidence.erase_research_dossiers('<thread key>', now());
   SELECT count(*) FROM living_evidence.research_dossiers WHERE thread_key = '<thread key>';
   ```

A request that names a dossier by its ARD number is met, on any image, with `SELECT
living_evidence.erase_research_dossiers(thread_key::text, now()) FROM living_evidence.research_dossiers WHERE
dossier_number = 'ARD-0001' AND erased_at IS NULL;` as the migrator, which erases that dossier's research thread, the
person's own. Revocation needs no step: the trigger lives in the database, and an earlier image's migrations never
drop it. A rollback below the image that runs `migrate` with 0037 needs no other change to the database; its own
`migrate` leaves 0037's objects alone. Read-only counts, as the migrator, before and after:

```sql
SELECT count(*) FROM living_evidence.research_dossiers WHERE erased_at IS NULL;
SELECT count(*) FROM living_evidence.research_dossier_versions WHERE erased_at IS NULL;
SELECT event, count(*) FROM living_evidence.research_dossier_events GROUP BY event ORDER BY event;
```

Until the owner's review tool lists dossiers, the owner reads them as the migrator, read-only:
`SELECT d.dossier_number, v.version_number, v.created_at, v.payload_json FROM living_evidence.research_dossiers d JOIN
living_evidence.research_dossier_versions v ON v.dossier_number = d.dossier_number WHERE v.erased_at IS NULL ORDER BY
v.created_at DESC LIMIT 20;`

Undo no migration.

Migration `0038_research_proposal_idempotency_index` (16 November 2026; built, not yet released) adds one index,
`research_contribution_proposals_idempotency_idx`, on `research_contribution_proposals (account_key, proposal_kind,
(payload_json ->> 'idempotencyKey'))` for the statuses `PENDING_REVIEW`, `ACCEPTED` and `REJECTED`: the research-access
role's lookup of an account's own proposal by its idempotency key, which every server-built analysis runs before it is
filed. Without it each lookup reads and decompresses the payload of every proposal; on 16 November 2026 nine made
together for one passing check were all cancelled by the role's five-second statement timeout, and those analyses were
not filed. It changes no table, row, constraint or grant, and no query. Every idempotency key is at most 200 characters,
so no insert can fail on the index.

The migration builds the index in the schema transaction without CONCURRENTLY and takes a
SHARE lock on `research_contribution_proposals` (reads go on, inserts and updates wait). `migrate` already holds that
table under ACCESS EXCLUSIVE until it commits, because re-running 0009 and 0012 drops and recreates their triggers, so
during every `migrate` the research-access role's reads and writes of proposals already wait; the build lengthens that
wait by one pass over every proposal's payload, about 25 microseconds a row with the table cached (0.5 s for 20,000
synthetic proposals of 19 KB, 406 MB), more from a cold disk. A final check that files analyses during that wait may
time out as before; run `migrate` when the table's size makes that matter. Read-only, as the migrator, before and after:

```sql
SELECT count(*), pg_size_pretty(pg_total_relation_size('living_evidence.research_contribution_proposals'))
  FROM living_evidence.research_contribution_proposals;
SELECT indexname, indexdef FROM pg_indexes
  WHERE schemaname = 'living_evidence' AND indexname = 'research_contribution_proposals_idempotency_idx';
```

An earlier image needs no step: its `migrate` re-runs its own migrations and leaves the index alone, and its lookup is
the same query, which uses it. Leave the index in place on a rollback: dropping it brings the timeouts back, and the
next `migrate` that includes 0038 builds it again. Should it ever have to go, drop it outside a transaction without
blocking writes: `DROP INDEX CONCURRENTLY IF EXISTS living_evidence.research_contribution_proposals_idempotency_idx;`.
Undo no migration.

Migration `0039_gemini_oauth_store` (owner answer 386b, 20 November 2026; built, not yet released; design
`../../docs/superpowers/plans/2026-11-21-gemini-sign-in-design.md`, operator notes `../../docs/gemini-connector.md`)
adds one table, `gemini_oauth_store`, and its four indexes: the state of AskRigor's own authorization server for
Google's Gemini app (login sessions, interactions, codes, tokens, grants and client-assertion replay marks). Keys and
indexes are 32-byte HMACs and payloads AES-256-GCM ciphertext under keys derived from `ASKRIGOR_GEMINI_OAUTH_SECRET`,
so the table holds no token, code or subject in the clear. It changes no existing table, row, constraint or grant. It
revokes the table from PUBLIC and `askrigor_reader`; after `migrate`, rerun `provision-research-access-role.sh`, which
grants `askrigor_research_access` SELECT, INSERT, UPDATE and DELETE on it and nothing else. The lock is only the new
table's. Read-only checks, as the migrator:

```sql
SELECT model, count(*) FROM living_evidence.gemini_oauth_store GROUP BY model;
SELECT grantee, privilege_type FROM information_schema.role_table_grants
  WHERE table_schema = 'living_evidence' AND table_name = 'gemini_oauth_store';
```

An earlier image never reads the table, so it needs no step. Rollback: unset `ASKRIGOR_GEMINI_OAUTH` and recreate the
research service; every Gemini path answers 404 again and no link works. Leave the table. To end every link for good
before switching it on again, `DELETE FROM living_evidence.gemini_oauth_store;` as the migrator (or change the secret).
Undo no migration.

Migration `0043_atlas_news_items` (21 November 2026; built, not yet released; plan
`../../docs/superpowers/plans/2026-11-21-atlas-news-stage1.md`) adds Atlas news in shadow: two tables,
`atlas_news_items` (each news check's card as its final check passed it, its draft and the receipt's news claims) and
`atlas_news_days` (each day the owner's day call committed, whole), a sequence for the N-numbers, and four SECURITY
DEFINER functions. It is numbered after the open branches' 0039 to 0042, which may land before or after it; none of
them reads these tables. No role gets a table right, the canonical reader included (the migration revokes the reader's
default privilege, as 0037 does), so no page can read a shadow item or a draft. The research-access role executes
`stage_atlas_news_card` (`provision-research-access-role.sh`); the review role executes `commit_atlas_news_day`,
`withdraw_atlas_news_items` and `inspect_atlas_news` (`provision-research-review-role.sh`). The release runs the
migration, then both provisioning scripts, then deploys with `ASKRIGOR_ATLAS_NEWS=shadow`; with the variable unset or
`off`, nothing stages or commits. `commit_atlas_news_day` compares the run's deadline with `clock_timestamp()` as its
last step, so a late call stores nothing. Read-only, as the migrator:

```sql
SELECT state, count(*) FROM living_evidence.atlas_news_items GROUP BY state;
SELECT news_day, day_version, jsonb_array_length(stored_order), committed_at FROM living_evidence.atlas_news_days
  ORDER BY news_day DESC, day_version DESC LIMIT 14;
```

To stop news, set `ASKRIGOR_ATLAS_NEWS=off` and restart: staging and the news actions stop, and nothing is shown in any
case. The owner's `withdraw_news_item` with `news_number` "all" withdraws every item and keeps each withdrawal on its row.
An earlier image needs no step: it never reads these tables. Undo no migration.

Migration `0040_research_dossier_publications` (AskRigor#477 stage 2, owner answers 331a, 332a and 333a; built, not
yet released; 0039 is another branch's) adds the research dossiers' public copies: `research_dossier_public_notices`
(the notices whose yes covers a dossier on the public Atlas, empty), `research_dossier_publications` (a dossier's public
number, D-1001 onward), `research_dossier_public_versions` (one copy per saved version: shown, held for AskRigor's check
with its reasons, superseded, taken down or erased; its public content, topic, related topics, the dossiers it conflicts
with, where its research ran, whether the privacy reading passed its saved content, without which it never shows, and
whether a claim names a living person, or that its AI did not say, with the owner's recorded statement and decision)
and
`research_dossier_public_events` (append-only), thirteen role functions, three pure helpers that derive a copy from its
private record, two internal functions for the conflict candidates, three for the comparison a show of a held copy is
checked against, one for whether a copy held for the privacy reading alone may show by itself, two that take the per-topic locks (automatic
publication and every review transition that changes what is shown take the same locks, in the same order), and two
views. The research-access role publishes and reads a topic's shown copies
(`publish_research_dossier_version`, which derives the public copy and why it is held from the saved private record and
refuses anything else, and any copy the pages' last check would leave out, and admits copies one topic at a time against the conflict check's candidates, and
`research_dossier_conflict_candidates`, every shown copy on the topic, a linked topic or under another name, a page at a
time); the review role
lists, inspects and decides (`list_research_dossier_publications`, `inspect_research_dossier_publication`,
`decide_research_dossier_publication`, `decide_research_dossier_living_person`, the owner's own decision with his
reason, the only way a copy whose claim names a living person shows, each comparing a held or taken-down copy with the
shown dossiers before it shows it (`research_dossier_show_candidates` lists them; the function lists them again under the
topic locks and refuses a show compared with any other set, and an important conflict, or a comparison that could not be
made, shows nothing without the owner's override, kept with who and when and the pairs of findings for the pages), `state_research_dossier_living_person`, the
owner's own statement, recorded once with who and when, on a copy whose AI did not say whether a claim names one,
without which the ordinary show refuses it, `list_research_dossier_privacy_pending` and
`record_research_dossier_privacy_reading`, a privacy reading made later of a copy held waiting for one, bound to the
digest of the content it read (a refusal is final for that content; a reader that could not read is kept apart as
temporary), `admit_research_dossier_after_privacy` and `list_research_dossier_admission_pending`, which show by itself
a copy held only for the privacy reading once a later reading passed it, if it otherwise qualifies, after fresh
conflict and eligibility checks under the account's, the dossier's and the topic locks (never one the owner held or
took down, nor one refused, withdrawn or ineligible; an important conflict found then holds it for that instead), and
`revise_research_dossier_importance`, a
reviewed revision of an importance mark as a new version, never an edit in place);
the canonical reader reads only the views `research_dossier_public_pages`, `research_dossier_public_history`,
`research_dossier_public_topics` (each shown topic once, for the topics list) and `research_dossier_public_changes` (a
number a trigger raises with every change to the copies, which every server's pages cache under, so a withdrawal or an
erasure is never served from a cache). A
trigger on `research_dossier_events` takes a copy off the pages when its version is withdrawn or rejected, and erases it
when its version is erased, unless the owner accepted it, so an earlier image's revocation and `forget_card` keep them in
step; a trigger on `research_use_accounts` treats losing access like erasure for an accepted copy, detaching its
dossier's copies from the private versions and the account and clearing their origin. Its release: the one-shot admin `migrate`, then re-run `/usr/local/bin/provision-research-access-role` and
`/usr/local/bin/provision-research-review-role`, before the image serves. While public dossiers, the owner's review and
`ASKRIGOR_DOSSIER_PRIVACY_READING=on` are all set, each server reads up to five copies waiting for the privacy reading
every half hour, on the planner's paid path (about USD 0.007 each at most), stopping at the first reading that could not
be made; the owner's `read_dossier_privacy` reads one at once. A copy held for the reading alone that it passes is then
compared with the shown dossiers it could contradict (one more conflict reading on the same path when any shows) and
shown if it otherwise qualifies; one whose comparison could not be made is compared again on a later sweep. Nothing is published until both
`ASKRIGOR_PUBLIC_DOSSIERS=enabled` (off by default; it also needs `ASKRIGOR_RESEARCH_DOSSIERS=enabled`) and the release of
notice v7, on the owner's yes, which adds its version to `research_dossier_public_notices` and to
`PUBLIC_DOSSIER_NOTICE_VERSIONS`. Read-only, as the migrator:
`SELECT state, count(*) FROM living_evidence.research_dossier_public_versions GROUP BY state;`. An earlier image never
reads these tables. Undo no migration; to take everything off the pages at once, set `ASKRIGOR_PUBLIC_DOSSIERS` off
(the pages stop reading the views) or take copies down with `take_down_dossier`. Its own PostgreSQL acceptance:
`npm run dossier-publications:postgres-acceptance`.

Owner answers 254a and 255a (2026-11-05; built, not yet released; plan
`../../docs/superpowers/plans/2026-11-05-atlas-research-behind.md`): migration
`0029_atlas_research_behind` admits `forum_read` among the verified bases of
`atlas_finding_versions` and `held_youtube_findings`, adds the nullable
`atlas_finding_versions.research` jsonb column (the research behind an accepted
finding), and redefines `atlas_redaction_permits()` and `erase_atlas_wording()`
so that an erasure removes that column whole. No role, grant or table is added,
and no row is changed; an earlier image ignores the column. Renumber it when the
Atlas stack next takes in main.

The owner, 6 November 2026 (built, not yet released): migration
`0030_atlas_challenges` adds six nullable columns to `atlas_publications` (a
challenge mark: the usual view, its source's label and https link, the
quick-answer verdict, who marked it as `reviewer:` and 16 hex characters, and
when), one check holding them together, and two review-role functions,
`mark_atlas_challenges` and `inspect_atlas_challenges`. Its release: run the
one-shot admin `migrate` before the new image serves, then re-run
`/usr/local/bin/provision-research-review-role` inside the PostgreSQL container,
which grants the two functions. No tool-list change: `mark_challenge`,
`clear_challenge` and `list_challenges` are runtime actions of
`review_research_contribution`, with their inputs in `later_inputs`. An image
rollback below 0030 needs no drain: the earlier image never reads the columns
and shows no mark. Undo no migration: 0030 stays, with its marks, and its grant
script leaves the two grants in place, harmlessly.

Image rollback hazard (the reviews of 5 November 2026): an image from before this
release cannot parse three kinds of row this release writes.

- **Version 3 publications** (`askrigor.atlas-publication.v3`, the research
  behind a finding and what people report). The earlier image's pages leave out
  an unreviewed publication they can't read (an accepted one shows its F
  number's version), but its publication store refuses such a row, and a
  withdrawn row keeps its published fields: withdrawing them first (the owner's
  `unpublish_finding`, by P number) keeps them off the earlier image's pages,
  while its owner tools that list publications still fail on them.
- **Atlas intents.** An accept or revise intent from this release carries
  `content.research`, and a forum-only one `verifiedBases: ["forum_read"]`
  (in `content`, or, for a re-check, at the payload's top level). The
  earlier image (`bf3581aa`) parses every intent strictly
  (`atlasVersionContentSchema`, whose `ATLAS_VERIFIED_BASES` has no
  `forum_read`), both where its review lists intents (`intentFromRow`) and where
  promotion prepares one (`prepareStoredAtlasIntent`, called by
  `contributeAtlasFinding`). So after a rollback, one such intent, pending or
  completed, breaks the old review's listing and stops its promotion; and a
  revision of a version whose bases hold `forum_read` can't be made there.
- **Findings cards** stored with the research behind it (quotes, readings,
  figures' sources, a forum signal, or `forum_read` among its bases), which the
  earlier image's review reads as unreadable.

So once the release has published, queued or stored any, a rollback to an
earlier image needs a hotfix of that image that reads all three tolerantly,
with the publications withdrawn first if they must not show meanwhile. Check
first with read-only queries, as the migrator (the intents table is private to
the review role's functions):

```sql
SELECT count(*) FROM living_evidence.atlas_publications
 WHERE published_json ->> 'schema' = 'askrigor.atlas-publication.v3';
SELECT count(*) FROM living_evidence.atlas_finding_intents
 WHERE payload_json -> 'content' ? 'research'
    OR payload_json -> 'content' -> 'verifiedBases' ? 'forum_read'
    OR payload_json -> 'verifiedBases' ? 'forum_read';
SELECT count(*) FROM living_evidence.atlas_finding_versions
 WHERE verified_bases ? 'forum_read';
```

and count the findings cards saved since the release in the owner's review.
With none of any, the rollback needs no step.

Atlas phase 2 (owner answers 159 and 160b, 2026-10-22; design
`../../docs/superpowers/plans/2026-10-22-atlas-phase-2-design.md`): the owner
accepts findings from saved findings cards into this database. Migration
`0017_atlas_findings` adds:

- two private review tables, which the review role reaches only through its
  functions: `atlas_card_decisions` (the owner's decision on each card item,
  the only rows that name a card, deleted when the card is forgotten) and
  `atlas_finding_intents` (each decision's hash-bound intent, queued for the
  runner), with the `atlas_public_number_seq` sequence that numbers findings
  from `F-1001`;
- eight canonical tables with the `append_only_guard` trigger:
  `atlas_findings`, `atlas_finding_versions`, `atlas_finding_changes`,
  `atlas_finding_links`, `atlas_finding_link_withdrawals`,
  `atlas_source_checks`, `atlas_redactions` and `atlas_intent_applications`,
  and the `atlas_finding_current` view;
- five SECURITY DEFINER review functions, each revoked from PUBLIC:
  `inspect_atlas_cards`, `decide_atlas_card_item`,
  `record_atlas_finding_intent`, `inspect_atlas_finding_intents` and
  `forget_atlas_cards`;
- writer-only `erase_atlas_wording`, `atlas_redaction_permits`,
  `atlas_question_erasable` and `atlas_numbers_without_labels`, and a new body
  for `reject_living_evidence_mutation()` whose one exception lets
  `erase_atlas_wording` set to a fixed marker, under a redaction row, the
  wording that row covers (decision 7): its version's claim and Atlas texts,
  wording keys (to 64 zeros), numbers' text labels and change notes, the
  rationale of each link touching its finding and each such link's withdrawal
  note, and the finding's question only while no other finding or research
  frontier uses it. Every other column, row and table stays refused, and
  nothing is ever deleted.

Canonical Atlas rows never hold an ARF number, a thread key, a receipt hash, an
account, an answer quote, or YouTube or community data. The owner's call
records a decision and its intent; only the one-shot admin
`promote-accepted` writes canonical rows, after the contribution queue in the
same activation, and it applies an erasure the same way: the redaction rows,
then `erase_atlas_wording`, then the cleared texts of the finished intents that
name the finding, in one transaction. `forget_card` deletes a card's decision
rows through `forget_atlas_cards` and changes no canonical row.

The release, in this order:

1. Run the one-shot admin `migrate`, which applies 0017 (and 0016 if it has not
   run yet), before the new image serves.
2. Re-run `/usr/local/bin/provision-research-review-role` inside the PostgreSQL
   service, so the review role gets the five Atlas grants (the script grants
   exactly those, after the three contribution grants), and prove the role
   boundary as step 6 above says.
3. Bind `/opt/askrigor/living-evidence-image.env` to the deployed image, start
   `askrigor-research-promotion.service` by hand, and expect
   `no_pending_promotion` for both queues (the contribution line and the line
   with `"queue":"atlas_findings"`). Then verify the next timer trigger.
4. Check the 33-tool catalog; the owner refreshes each connector's tool list.

The owner's Atlas actions stay closed behind `ASKRIGOR_ATLAS_REVIEW=enabled`
until all of that is verified. For a rollback, an earlier image never selects
an Atlas intent, so pending intents stay `PENDING` and are neither lost nor
failed; delete no decision, intent or canonical row. A rollback restores
nothing decision 7 removed: erased wording stays erased, and a forgotten card's
decision rows and stripped issues stay gone.

An image rollback below this release, to build `71f09f63` or another image that
reads notice v1 and v2 and no Atlas table, goes in this order:

1. Stop and disable `askrigor-research-promotion.timer`.
2. Run `research-use-notice-v3-hold.sql` as the migrator (notice v3 above).
3. Restore the selector (`/opt/askrigor/living-evidence-image.env`) and
   `runtime.env` from the release's rollback folder, recreate only
   `research-mcp` with the earlier image, and check its health.
4. Run the hold once more. It changes nothing unless an account accepted v3
   between steps 2 and 3, and then it holds that account too.
5. Re-enable the timer against the restored image.

Undo no migration: 0016 and 0017 stay, with every Atlas row. 0016 only widens
the notice check, which the earlier image tolerates; the canonical Atlas tables
are append-only, the earlier image reads no Atlas table, and neither script
touches one. The earlier image needs no `migrate`. If its `migrate` runs, it
ignores the 0016 and 0017 rows in `schema_migrations` and puts back 0001's body
of `reject_living_evidence_mutation()`, without the Atlas erasure exception, so
every guarded row stays refused until this release's `migrate` runs again.

To serve this release again: run its `migrate` before its image serves,
recreate `research-mcp` with that image, then run
`research-use-notice-v3-restore.sql` as the migrator (never while the earlier
image serves), and then steps 2 to 4 of the release above.

Atlas phase 3 (design
`../../docs/superpowers/plans/2026-10-22-atlas-phase-3-design.md`) stores the
fields a findings card's research AI declares for the Atlas pages. Migration
`0018_atlas_card_fields` adds three nullable columns to
`atlas_finding_versions`: `kind`, `subject_type` and `search_scope` (the
searches that found nothing, each a database and its query), under the check
`atlas_finding_versions_card_fields_check` (the kind's and the subject type's
values, and one to ten searches only on a version of kind `nothing_found`). A
finding's subject goes to `claim_versions.program_or_exposure`, its direction to
`claim_versions.direction`, and its first version's kind gives
`claims.claim_type`. It adds the writer-only
`atlas_search_scope_without_queries` and new bodies for
`atlas_redaction_permits` and `erase_atlas_wording`, so decision 7's erasure
also sets each search's query to the fixed marker and keeps its database. It
adds no table, role, grant or sequence, changes no row, and leaves 0017's body of
`reject_living_evidence_mutation()` in force. A version written before it holds
NULL in the new columns and reads back without the fields.

Its release: run the one-shot admin `migrate`, which applies 0018, before the new
image serves; the review role needs no new grant. Then steps 3 and 4 of the
release above: the promotion service by hand, and the 33-tool catalog, where
`finalize_research`, `save_research_findings` and
`review_research_contribution` take new optional fields, so the owner refreshes
each connector's tool list.

An image rollback below phase 3, to the image that serves phases 1 and 2, goes
in this order:

1. Stop and disable `askrigor-research-promotion.timer`.
2. Run `askrigor-research-promotion.service` once by hand with the phase 3
   image, and expect `no_pending_promotion` for the Atlas queue. A current
   writer that cannot parse an intact intent (its stored hash, kind and number
   match) leaves it `PENDING` with `intent_payload_not_applied`, and every
   later Atlas intent waits behind it until a compatible writer serves again.
   An earlier writer predating the new failure rules may instead stop or
   refuse it, and ignores the dependency marks added by migration 0086.
   Close the owner's Atlas actions before draining with the current writer;
   do not roll back while the queue is nonempty. If an intact item is unfamiliar,
   use a compatible writer to drain it first. Leave migration 0086 and its
   marks in place.
3. Keep the owner's Atlas actions closed while the earlier image serves:
   `ASKRIGOR_ATLAS_REVIEW` is not `enabled` in the `runtime.env` it gets. A
   decision it recorded on a finding accepted with phase 3 would write a
   version without the new fields, and an erasure it recorded would leave the
   subject and the searches' queries in the private intents.
4. Restore the selector and `runtime.env` from the release's rollback folder.
   The restored `runtime.env` is the one phases 1 and 2 served with, which
   opens the owner's Atlas actions, so remove its
   `ASKRIGOR_ATLAS_REVIEW=enabled` line before recreating `research-mcp`, as
   step 3 says. Then recreate only `research-mcp` with the earlier image, and
   check its health and that the Atlas actions answer `atlas_review_closed`.
5. Re-enable the timer against the restored image.

The earlier image's findings card is strict, so a `finalize_research` call from
an app whose tool list was refreshed for phase 3 sends the topic and the new
finding fields, which that image refuses: it answers `input_invalid` until the
model leaves them out. After the rollback, each user refreshes the app's tool
list again (today the owner, the only free contributor), so the app sends the
fields the earlier image takes.

Undo no migration: 0018 stays, with its columns and rows. The earlier image
names no new column, so the versions it writes hold NULL there. It needs no
`migrate`; if its `migrate` runs, it ignores 0018's row in `schema_migrations`
and puts back 0017's bodies of `atlas_redaction_permits` and
`erase_atlas_wording`, which leave the searches' queries in place, until phase
3's `migrate` runs again. To serve phase 3 again: run its `migrate` before its
image serves, recreate `research-mcp` with that image, have each user refresh
the app's tool list once more, and only then put the
`ASKRIGOR_ATLAS_REVIEW=enabled` line back and open the owner's Atlas actions.

Held YouTube findings (owner answer 173, 2026-10-25): the findings drawn from
YouTube comments that a saved findings card leaves out (owner answer 170) are
kept in this database, apart from the card, for the owner's review, with no
refreshing; so are the findings of a card whose findings all rest on YouTube
comments, which is not saved as a card. They are kept until deleted (the
owner's rule, 25 October: "don't delete the summaries unless YT tells us to do
that"): on request, when the card is forgotten, or every one at once if YouTube
asks. Nothing deletes a held finding by its age. Migration
`0019_held_youtube_findings` adds:

- the private table `held_youtube_findings`: for each held finding, the saved
  card's ARF issue number (none for a card not saved, which keeps instead the
  card's own general wording of the research question and its topic's key and
  label), the checked card's SHA-256 and the finding's place on that card,
  AskRigor's texts (the claim, whom it applies to, why the usual answer misses
  it, what would change it, and the subject when the card declared one), its
  certainty, kind and direction, its tags and verified bases, and the save time,
  to the millisecond. A unique index keeps one row per finding of one save, with
  a card or without, and a partial index orders the saves with no card for the
  owner's list. No column holds an expiry, a source, a link, the answer quote, a
  contributor or thread key, or any comment text, name, channel, comment or
  video ID. Each `migrate` removes every grant on it but the migrator's own, the
  reader's default-privilege SELECT included;
- six SECURITY DEFINER functions, each revoked from PUBLIC:
  `hold_youtube_findings` (a save's findings, with its card's number or its
  question and topic, never refreshing one held before),
  `inspect_held_youtube_findings` (every held finding of the given cards),
  `inspect_cardless_held_youtube_findings` (those with no card, newest first, a
  page of saves at a time, so paging on returns every one),
  `delete_held_youtube_findings` (a card's), `delete_cardless_held_youtube_findings`
  (a save's with no card, by its checked card's SHA-256) and
  `delete_all_held_youtube_findings` (every row at once, for the day YouTube asks
  AskRigor to delete them).

The research server holds a saved card's left-out findings through the
research-access role, in the background: a failure never fails or delays the
save, and the findings are then not kept. It runs no purge. The owner's review
tool reads, deletes and moves findings through the review role, and deletes
them all with `delete_all_youtube_findings` only when the call says
`confirm: true`; `forget_card` deletes a card's held findings with it.
`npm run contributor-access:postgres-acceptance` checks the table, the
functions, the grants, holding, paging and each deletion against real
PostgreSQL in Docker.

Its release, in this order, before the new image serves:

1. Run the one-shot admin `migrate`, which applies 0019.
2. Inside the PostgreSQL service, re-run `/usr/local/bin/provision-research-access-role` and
   `/usr/local/bin/provision-research-review-role`: the access role gets
   `hold_youtube_findings` alone, and the review role it with
   `inspect_held_youtube_findings`, `inspect_cardless_held_youtube_findings`,
   `delete_held_youtube_findings`, `delete_cardless_held_youtube_findings` and
   `delete_all_held_youtube_findings`. Prove the boundary as step 6 above
   says: each role executes its functions, neither reads, writes or deletes the
   table directly, the access role cannot read or delete held findings, and the
   reader cannot read it.
3. Recreate only `research-mcp` with the new image, and check the 33-tool
   catalog: `review_research_contribution` takes four new actions
   (`list_youtube_findings`, `move_youtube_findings`,
   `delete_youtube_findings` and `delete_all_youtube_findings`) and one new
   field (`cards`), and `list_youtube_findings` takes `cursor`, so the owner
   refreshes each connector's tool list.
4. The owner moves the findings drawn from YouTube comments of the cards stored
   before (ARF-0007, ARF-0012 and ARF-0209) with `move_youtube_findings`, and
   then deletes the earlier revisions GitHub keeps in each rewritten card's edit
   history, as the reply lists them. Owner answer 179a: if every finding of a
   card and its later saves rests on YouTube comments, the move instead holds
   each save's findings with no card number, its own checked card SHA-256,
   save time, research question and topic. Only after every finding is reported
   held does it delete all comments, tombstone the issue (title replaced,
   labels removed, closed as not planned) and lock it. Its forgotten marker
   records `cards: [issue number]`, `forgotten_at` (removal time) and
   `reason: "youtube_findings_held_without_card"`, with no card text or thread
   key. It reads as gone; the owner then deletes the stripped issue in GitHub,
   which removes its edit history too. Every read and check comes first: an
   unreadable save, any finding decision on a card that would go, a publication
   whose card was not forgotten (withdrawn ones included), or a later save
   with a finding to keep prevents removal and changes nothing. The latter
   reports `later_save_kept_findings` and the save's comment; success reports
   `moved_without_card` and each held finding's save day. Retrying finishes any
   failed step without duplicate holds, including locking a tombstone. No new
   migration is required.

An image that serves before step 2 holds nothing (its holds fail, and each card
is saved as before), and its owner's card view says the held findings cannot be
read.

An image rollback below this release recreates only `research-mcp` with the
earlier image, which stores cards without their findings drawn from YouTube
comments, as before, and never holds, reads or deletes held findings. Undo no
migration and delete nothing: the held rows stay, unread, until this release
serves again, as the owner's rule keeps them until deleted. If YouTube asks
AskRigor to delete them while the earlier image serves, delete them all as the
migrator: `SELECT living_evidence.delete_all_held_youtube_findings();`. If the
earlier image's `migrate` runs, it ignores 0019's row in `schema_migrations`
and leaves the table and functions in place.

Decision 171, section 4B (plan
`../../docs/superpowers/plans/2026-10-25-171-atlas-publishing-votes-comments.md`)
publishes a free contributor's findings card in the Atlas as soon as it is
saved. Migration `0021_atlas_publications` adds one private table,
`atlas_publications` (one row per published finding: its public number P-1001
onward from the new sequence `atlas_publication_number_seq`, the card's issue
number and digest with the finding's place for moderation and idempotent
publishing, the published fields, and the state `unreviewed`, `accepted`,
`edited`, `rejected`, `withdrawn` or `held`), and six SECURITY DEFINER
functions for the review role: `inspect_atlas_publications`,
`publish_atlas_findings`, `decide_atlas_publications`,
`edit_atlas_publications`, `withdraw_atlas_publications` and
`erase_atlas_publication_texts`. The reader can select the table, as every
table; the pages read only its published fields. It touches no canonical table
and leaves the guard's body in force. The runtime publishes at a save, and the
owner's publication actions answer, only while `ASKRIGOR_ATLAS_REVIEW=enabled`
and the research-review URL are set.

Its release: run the one-shot admin `migrate`, which applies 0021 (after 0019,
the held YouTube findings, and 0020, notice version 4), before the new image
serves; then re-run
`/usr/local/bin/provision-research-review-role` inside the PostgreSQL container,
which grants the six functions; then the 33-tool catalog, where
`review_research_contribution` takes the new publication actions and fields, so
the owner refreshes each connector's tool list. Before anything is published,
the owner sets the 217 test cards aside (`set_aside_cards` with `cards` naming
ARF-0001, ARF-0016 to ARF-0038, ARF-0042, ARF-0043 and ARF-0049 to ARF-0239, as
section 4G of the 171 plan lists them, sent again until no card waits).

Since owner answer 240a the save path keeps each finding it publishes for
AskRigor's research until the quick-answer test shows it
(`../../docs/atlas-quick-answer-test.md`). The owner, 17 Nov 2026, asked for
what passed the checks to show at once: `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled`
in `runtime.env` makes a saved finding show on the pages at once, unreviewed and
labelled "Not checked by supervisors yet". One kind still waits for the
quick-answer test with the setting on (owner answer 490a with 2b, 10 Dec 2026):
a finding the final check tied to a safety claim the answer declared, and every
finding of a card whose tie can't be told (its safety list left out, cut short,
sent in `later_inputs` or not found in the answer, or a final check from before the tie was signed).
It was to go on only once the later release that marks an unconfirmed claim
about a named person "Unverifiable" (the owner, 19 Nov 2026, 353b and 356a) had
shipped and read the findings already shown. That release shipped on 21 Nov 2026,
and the setting went on in production on 15 Dec 2026 (owner answer 525.1a, which
also keeps a card with its safety list left out waiting:
`../../docs/audits/2026-12-15-owner-answer-525-1a-settings-production-release.md`).
With it off, a save publishes exactly as before: kept for the quick-answer test,
off every list, with its own page and in the research lookup. Findings that
name a living person are published like any other (352b); nothing holds them.

Migration `0041_atlas_show_saved_findings` stores how each publication reached
the pages, as the action that showed it said, at that moment (`shown_by`):
`owner_action` for the owner's `publish_cards`, a decision's publication and his
own `show_on_pages`; `quick_answer_test`, with the test's verdict
(`shown_test_verdict`: `pass`, `headline` or `fail`), for the quick-answer
test's own `show_on_pages`; `automatic_showing` for a save under the setting;
empty, not recorded, for every publication from before 0041 and for one an
earlier image publishes or shows again. The owner's own publishing or showing
is also stored as his decision (`owner_decision`, `owner_decided_at`), which no
save, keeping or showing of the test's changes, so a finding he checked stays
known as his even after it is unpublished and kept again. A page says the
quick-answer test found that a quick AI answer misses a finding only when its
record says the test showed it with a pass, or from a challenge mark's stored
verdict, whether the setting is on or not.

Run the one-shot admin `migrate` before the new image serves, then
`provision-research-review-role.sh`: `migrate` adds four nullable columns, each
held by a check added by name, replaces `publish_atlas_findings` (0021's shape)
and `keep_atlas_publications` (0024's shape), whose grants stand, and adds
`show_atlas_publications`, which the grant script grants to the review role. It
adds no table, trigger or lock and edits no earlier migration. From this
release, whatever calls `show_on_pages` or `publish_cards` says who acts in
`later_inputs.shown_by`: the owner's review connector `owner`; the scheduled
quick-answer test `quick_answer_test`, with `later_inputs.quick_answer_verdict`,
and only for `show_on_pages`. A call that doesn't say is refused and changes
nothing. Held, YouTube-comment and paid private findings are unaffected.

To roll back to the image before this release, leave the setting off. Its
`migrate` passes this database (0021 is unchanged, and it ignores 0041), puts
back 0021's `publish_atlas_findings` and 0024's `keep_atlas_publications`,
which write no route, and never reads the new columns: what it publishes is
not recorded, what it publishes again or shows again keeps the route it had,
and its pages say what they said before this release. This image's next `migrate` replaces the two functions again. Undo no
migration. Before the earlier image serves, the owner's review connector and
the scheduled quick-answer test stop sending `later_inputs.shown_by`, and the
test its `later_inputs.quick_answer_verdict` with `show_on_pages`: the earlier
image refuses both as inputs it doesn't know.

An image rollback below 0021 needs no drain: the earlier image never reads the
table, publishes nothing at a save, and has no publication action. Undo no
migration: 0021 stays, with its rows, which the earlier image ignores; its grant
script leaves the six grants in place, harmlessly. To serve 0021 again, run its
`migrate` before its image serves.

Decision 171, section 4C (design
`../../docs/superpowers/plans/2026-10-25-171-pages-sign-in-design.md`, section
C) serves the public Atlas pages from `research-mcp`: `/atlas` (recently
published, recently checked and contested findings), `/atlas/topics/<topic
key>`, `/atlas/findings/P-<n>`, `/atlas/changes` and the stylesheet
`/atlas/atlas.css`; any other `/atlas` path answers 404. Every `/atlas` path
answers 404 unless `runtime.env` holds `ASKRIGOR_ATLAS_PAGES=enabled`. The pages
read through the SELECT-only reader (`ASKRIGOR_LIVING_EVIDENCE_REUSE_ENABLED=true`
with `ASKRIGOR_LIVING_EVIDENCE_READER_DATABASE_URL`), one read-only snapshot per
page, and select only a publication's public number, state, F number, published
fields and dates; switched on without the reader, they answer 503 and the MCP
server runs on. An unreviewed publication shows with the label "Not checked by
supervisors yet"; an accepted or edited one shows as its F number's latest
version, once the promotion timer has written it; held, rejected and withdrawn
ones never show. Every `/atlas` response carries `Content-Security-Policy:
default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self';
frame-ancestors 'none'; base-uri 'none'; object-src 'none'`,
`X-Content-Type-Options: nosniff`, `Referrer-Policy:
strict-origin-when-cross-origin` and `X-Frame-Options: DENY`, and none sets a
cookie. Rendered pages are cached in memory for 60 seconds (at most 256 pages
and 8 MiB) and dropped on every publication or review write the process makes;
each address may load 60 pages at once, then one a second (an IPv6 address is
counted by its /64).

The apex site's Caddy (`../../ops/public-site/Caddyfile.site`) proxies exactly
`askrigor.com/atlas` and the paths below it (`@atlas path /atlas /atlas/*`)
straight to the research server's container, keeping `Host: askrigor.com`, and
sets the pages' headers there in place of the site's (whose `form-action
'none'` would otherwise join their policy); the site's own headers skip those
paths. The block also sets `X-AskRigor-Client-IP` to the reader's address from
the connection (`{remote_host}`), replacing any value a client sent, and
`X-AskRigor-Proxy-Secret` to a shared secret. The research server believes the
address only on a request that carries that secret (`ASKRIGOR_ATLAS_PROXY_SECRET`
in `runtime.env`) and whose Host is the public origin's host
(`ASKRIGOR_ATLAS_PUBLIC_ORIGIN`, `https://askrigor.com` by default), so a request
that reaches `mcp.askrigor.com` directly cannot choose its address, whatever the
production `mcp.askrigor.com` block forwards; every other request is counted by
its connection's address, and with no secret set none is believed. If a CDN is ever put in front of the apex,
use `{client_ip}` in the block instead, with the CDN's address ranges as
`trusted_proxies` in Caddy's global server options.

The installer needs the upstream and the secret: run it as
`ASKRIGOR_ATLAS_UPSTREAM=<host:port> ASKRIGOR_ATLAS_PROXY_SECRET=<secret>
install-public-site.sh ...`, with the research server's container as the
production Caddyfile already proxies to it (for example `research-mcp:3000`) and
the secret made once on the server, as the other secrets are (32 random bytes in
canonical unpadded base64url, never printed), and put into `runtime.env` as
`ASKRIGOR_ATLAS_PROXY_SECRET` too; pass it to the installer from that file
without echoing it. The installer refuses an upstream that is not a plain
host:port, is a public name, or is not one the production Caddyfile already
uses, and a secret of any other form; it puts both in place of
`{$ASKRIGOR_ATLAS_UPSTREAM}` and `{$ASKRIGOR_ATLAS_PROXY_SECRET}` in the
root-only, mode 0400 combined Caddyfile before Caddy validates it. Read the
production Caddyfile's `mcp.askrigor.com` block (read-only) at release to
confirm the upstream; recreate `research-mcp` with the secret before installing
the packet, or readers are counted by the proxy's address until both hold it.

Its release needs no migration and no grant: the reader can already select
`atlas_publications` (0021 above). When the owner says so, add
`ASKRIGOR_ATLAS_PAGES=enabled` to `runtime.env`, recreate `research-mcp`, check
that `https://mcp.askrigor.com/atlas` answers 200 with the headers above, and
install the public-site packet with the upstream, after which
`https://askrigor.com/atlas` answers the same.

Navigation (owner answer 183b) adds no migration or grant. Check GET and HEAD for
`/atlas/findings`, `/atlas/topics`, `/atlas/map` and `/atlas/search?q=…`: every page header must
offer All findings, Topics, Findings map, What changed and a labelled GET search form, with
the existing sign-in/account entry when enabled. All findings must page newest
first using `before=P-…`, preserving its all/checked/unreviewed/contested filter;
the contested set uses the home lane's definition. Topics must list every
populated topic by label, its count and the no-topic count/link. Search must
match all words with Unicode normalization, case and accent folding (try Latin
accents, Greek/Cyrillic and Japanese), anywhere in a finding's page text (try a
word that only its "What would change it" holds) and inside longer words (a
word of a Chinese or Japanese wording, and, as an example, `vitamin` for
`vitamins`), list the findings whose wording holds the words first, page results
by number with the total shown (past 2,000 matches it says only the first 2,000
are listed), keep a number from matching inside a longer one (try `12 weeks`
against a PMID holding 12), and handle blank, overlong and markup-containing
input as escaped normal pages. Searches match against a 60-second in-memory copy
of the shown findings' public text, dropped on every change; no query is kept. The findings map (plan
`../../docs/superpowers/plans/2026-11-02-atlas-full-text-search-and-findings-map.md`)
must show its rule, its key with "Not checked by supervisors yet", one cluster per
topic whose circles open their findings, and the same findings in the list below;
look at it at phone width and in dark mode. Search responses must be
`private, no-store`, with `Referrer-Policy: no-referrer` and the same HTML meta
policy, no cookies, no account name or form tokens even with a session cookie;
query strings must never enter application, proxy/access/error or analytics
logs. Keep request-URL logging disabled/redacted on both public proxy paths.
Search is excluded from the in-process page cache; list caches retain the
existing bounds, with separate normalized filter/cursor keys.

Search engines (owner answer 224a; plan `../../docs/superpowers/plans/2026-11-02-atlas-foundation-223-225.md`): check
that an unreviewed finding's page, `/atlas/findings?filter=unreviewed` and any search carry
`<meta name="robots" content="noindex">` and the label "Written by an AI, not yet reviewed by a person", that a
reviewed finding's page does not, that `/atlas/sitemap.xml` answers `application/xml` with the topics index and only
reviewed findings and the pages that hold them, and, after the site packet is installed, that
`https://askrigor.com/robots.txt` names that sitemap.

Finding pages in context (plan
`../../docs/superpowers/plans/2026-11-02-atlas-finding-pages-in-context.md`) add no
migration or grant: new publications carry their card's question, usual answer and
sources' titles (`askrigor.atlas-publication.v2`), and the pages read a finding's card
siblings by P number only. After the deploy, run `publish_cards` over the cards that have
unreviewed publications (`list_publications` names them, at most 20 cards a call): each
older publication gets its card's context under the same P number, and the reply names
any whose context would be held. Then check `/atlas/findings/P-1020`: the question above
the finding, "The usual answer", "What this research found" with the card's other
findings linked and labelled, the label "Not checked by supervisors yet" unchanged, and
each source by its title and year where its public record has one; and that every list
(home, All findings, a topic, a search, the map's list) shows the question above each
finding, or "Published without its question". Before rolling back to a build that reads
only version 1, run as the migrator, in the living-evidence schema:
`UPDATE atlas_publications SET published_json = (published_json - 'question' - 'usual_answer' - 'source_details') || '{"schema":"askrigor.atlas-publication.v1"}'::jsonb WHERE published_json ->> 'schema' = 'askrigor.atlas-publication.v2';`
(an older build's publication store refuses a row it cannot read, and its pages leave
such a row out).

Check a topic with a single finding and one with many: inline SVG panels place
findings by certainty, keep unreviewed findings and leads apart, and draw named
connections with linked endpoints. Full questions, findings and links must also
read as plain text below. Each panel holds at most 12 nodes or 12 connections;
wide diagrams scroll within the page. No script, inline style, external SVG
resource, held/withdrawn content or private link rationale may appear. Retain
the existing CSP. Check the pages on the apex proxy as well as the direct
research server; the search HTML referrer policy also protects against a proxy
overriding the response header. These are release checks, not permission for a
worker to deploy or make live requests.

Rollback: remove the `ASKRIGOR_ATLAS_PAGES=enabled` line and recreate
`research-mcp`, and every `/atlas` path answers 404 again; the Caddy route can
stay (it passes those 404s on with the pages' headers), or reinstall the
previous public-site packet to drop it. The pages store nothing, so nothing
else is undone.

The reader layout (the owner's direction 350a of 18 Nov 2026, and his note of
1 Dec 2026; plan `../../docs/superpowers/plans/2026-12-01-atlas-reader-pages.md`):
with `ASKRIGOR_ATLAS_READER_PAGES=enabled` in `runtime.env` (off by default),
findings are listed by the takeaways of their reader texts
(`apps/research-mcp/src/atlas/reader-texts.ts`, reviewed in Git and shipped with
the image), a finding's page leads with it at a glance (how much in people out
of 100, how sure and why, whom it applies to, what was studied, what it shows
and doesn't, what would change it) and keeps the research record below, and a
topic's page links the sites that track its research
(`apps/research-mcp/src/atlas/trackers.ts`). It reads and stores nothing new and
needs no migration. A finding without a reader text keeps its claim as its
title. Rollback: remove the line and recreate `research-mcp`.

Decision 171, sections 4D and 4E (design
`../../docs/superpowers/plans/2026-10-25-171-pages-sign-in-design.md`, sections
D and E) add votes and comments to the finding pages, for people signed in with
the AskRigor login of the apps. Migration `0022_atlas_votes_comments`
(after 0021, the publications, and before 0023, the findings save switch) adds six
private tables: `atlas_participants` (a participant key derived from the account
key the connector derives, never an email address or OAuth subject; the
commenter tag the owner's review names them by; the display name chosen with
the first comment; whether the owner stopped them from commenting),
`atlas_votes` (one `agree` or `disagree` per participant and publication),
`atlas_comments` (C-1001 onward from `atlas_comment_number_seq`, the display
name at posting, a body of at most 2,000 characters, `shown` or `hidden`, a
report count), `atlas_comment_reports` (one per comment and reporter: a
participant key, or a hash of the address under a salt the server keeps in
memory for one day), `atlas_home_picks` (the owner's picks, up to five, with
their public reasons) and `atlas_session_ends` (when a participant signed out
everywhere or deleted everything, by a hash of their key, kept 30 days so every
earlier session is refused). It adds nine SECURITY DEFINER functions for the
research-access role (`inspect_atlas_participant`, `set_atlas_display_name`,
`set_atlas_vote`, `post_atlas_comment`, `delete_atlas_comment`,
`report_atlas_comment`, `end_atlas_sessions`, `atlas_session_current` and
`forget_atlas_participant`) and five for the review
role (`inspect_atlas_comments`, `moderate_atlas_comment`,
`set_atlas_commenter_stopped`, `set_atlas_home_picks` and
`inspect_atlas_home_picks`); neither role gets a table or the sequence. The
reader can select the tables, as every table, and the pages select only vote
totals, shown comments, the signed-in reader's own state and the picks. It
touches no canonical table and no publication.

All of it is off unless `runtime.env` holds `ASKRIGOR_ATLAS_PARTICIPATION=enabled`
with every part: `ASKRIGOR_ATLAS_AUTH0_CLIENT_ID` and
`ASKRIGOR_ATLAS_AUTH0_CLIENT_SECRET`; `ASKRIGOR_ATLAS_SESSION_KEY_BASE64URL`
and `ASKRIGOR_ATLAS_PARTICIPANT_SECRET_BASE64URL`, each 32 random bytes in
canonical base64url, different from each other and from the identity secret;
the research-access URL and `ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL`; and
the connector's `ASKRIGOR_OAUTH_ISSUER_URL` and `ASKRIGOR_OAUTH_JWKS_URL`.
`ASKRIGOR_ATLAS_PUBLIC_ORIGIN` defaults to `https://askrigor.com`. Without any
part, the pages show no form and no sign-in link and the sign-in and form routes
answer 404, so the release can go out before the Auth0 application exists.

The owner's step: in the tenant the connector uses, create a Regular Web
Application for the Atlas with the same connections as the apps' login, allowed
callback URL `https://askrigor.com/atlas/auth/callback`, allowed logout URL
`https://askrigor.com/atlas`, the authorization code grant, client-secret
authentication at the token endpoint and RS256 ID tokens; its client ID and
secret go into `runtime.env` with an in-memory, non-echoing editor, never into
chat, Git or a receipt. Make the session key and the participant secret as the
identity secret above: two independent 32-byte random values in canonical
unpadded base64url, never printed. Changing the session
key signs everyone out; changing the participant secret detaches everyone from
their votes and comments, so it is kept.

Its release: run the one-shot admin `migrate`, which applies 0022, before the
new image serves; then re-run `/usr/local/bin/provision-research-access-role`
and `/usr/local/bin/provision-research-review-role` inside the PostgreSQL
container, which grant the nine and the five functions; then the 33-tool
catalog, where `review_research_contribution` takes the comment actions and
`set_picks`, so the owner refreshes each connector's tool list. With
participation on, check that a finding page shows the vote totals and the
sign-in link, that `/atlas/auth/login` redirects to the tenant's `/authorize`
with `scope=openid`, the tenant's own `/userinfo` audience (never its default
audience, the MCP API, which admits only the connectors' applications),
`code_challenge_method=S256` and the callback above, and, signed in, that a
vote, a comment and its deletion round-trip. Check the header on home, changes, topic and finding pages: Sign in
returns to that page; signed in, Your account shows the chosen display name (or no name before the first comment).
`/atlas?done=signed-in` must show its status notice. Signed-in and known-notice pages must carry
`Cache-Control: private, no-store` and `Vary: Cookie`; a subsequent signed-out request must contain no reader name
in its header or session token. Check `/atlas/account` both signed out (a sign-in link, no error) and signed in, and its HEAD
response with no body and the same private headers. From it, round-trip renaming, sign out, sign out everywhere and
confirmed deletion; each returns to the account page with its notice, and the two sign-outs offer the login's own
browser sign-out. Finding pages keep vote and comment forms and link to Your account for the other controls.
A reader who
reports a comment without signing in is counted by the address the apex block
forwards (an IPv6 address by its /64); a public-site packet from before this
change proxied with `Host: mcp.askrigor.com` and no forwarded address, so every
such reader would share one address hash: install the current packet before
relying on anonymous reports.

The Claude API key (owner answers 221 and 298b): the overlay gives
`research-mcp` one more read-only folder,
`/opt/askrigor/state/claude-api:/run/askrigor-claude-api:ro`, for the key file
of AskRigor's own planning call (`ASKRIGOR_RESEARCH_PLANNER_KEY_FILE=/run/askrigor-claude-api/key`;
`../../docs/research-contributor-access.md`, "AskRigor's own planning call").
The release that turns the call on installs the file from the owner's
computer by script, never through chat, Git, `runtime.env` or a receipt: the
folder owned by the service user (UID and GID 1000), mode `0750`, the file
`key` owned by it, mode `0400`. With no file there, the call stays off and
logs `key_file_unreadable`; nothing else changes. The API workspace ID is a
line of `runtime.env` (`ASKRIGOR_RESEARCH_PLANNER_WORKSPACE_ID`) and is
recorded nowhere in this repository.

The planning call's shared spend across a restart: the overlay also gives
`research-mcp` one folder it may write,
`/opt/askrigor/state/research-planner:/run/askrigor-research-planner`, for the
file that keeps the day's shared spend
(`ASKRIGOR_RESEARCH_PLANNER_STATE_FILE=/run/askrigor-research-planner/state.json`;
`../../docs/research-contributor-access.md`, "Across a restart").
Without it the spend is a number in process memory, so every release or restart
starts it again and the day's cap can be passed on such a day. The release
that sets it, before the deploy: on the host, as root, create
`/opt/askrigor/state/research-planner` owned by the service user (UID and GID
1000), mode `0700`; if a deploy of this overlay came first, Docker has made
the folder itself, empty and owned by root: give it that owner and mode. Then
add the line above to `runtime.env` and recreate `research-mcp` with both
Compose files. Install no file: the service writes `state.json` itself, mode
`0600`, the first time a dev account registers a plain answer, and replaces it
whole at every change. It is one line of JSON: the UTC day, the day's spend in
USD with reservations and, for one release, an empty `account_calls: {}` field
for compatibility with rollback to the previous strict schema. No per-account
counters, key, question or plan. Check after the first plan
that the file is there, owned by UID 1000, mode `0600`, with today's UTC day,
and that the folder holds nothing else (but the review's `reviewer-state.json`,
below, once that is on). With the line absent the service
reads and writes nothing there and counts in memory as before. With a folder
it cannot write, the call still runs, the shared spend stays in memory and the log
says `state_write_failed` once. A file from a later day, or one that is not
as the service writes it, is not used: the log says `state_file_malformed`,
the day starts at zero and the next change replaces the file. To start a
day's counts again on purpose, delete the file and recreate `research-mcp`:
the running service holds them in memory and would write them back. Rollback:
remove the line and recreate `research-mcp`; the folder and its file stay,
read by nothing.

AskRigor's own review of a draft answer (owner answer 301a, 13 November 2026;
`../../docs/research-contributor-access.md`, "AskRigor's own review of a draft
answer"): no new mount and no change to `compose.yaml`. It is off unless
`runtime.env` has `ASKRIGOR_RESEARCH_REVIEWER=on`. Its key file is
`ASKRIGOR_RESEARCH_REVIEWER_KEY_FILE`, or the planning call's
(`/run/askrigor-claude-api/key`) when that line is absent, and its API
workspace `ASKRIGOR_RESEARCH_REVIEWER_WORKSPACE_ID`, or the planning call's;
optional `ASKRIGOR_RESEARCH_REVIEWER_MODEL` (`claude-opus-5-5`),
`ASKRIGOR_RESEARCH_REVIEWER_EFFORT` (`medium`),
`ASKRIGOR_RESEARCH_REVIEWER_DAILY_CAP_USD` (3),
`ASKRIGOR_RESEARCH_REVIEWER_TIMEOUT_SECONDS` (60, at most 120). Its daily cap
with the meaning judge's and the planning call's, each while it is on, may not
pass the owner's USD 7 a day: set the three caps so they fit (for example 1.5,
1.5 and 4), or the review stays off and logs `daily_caps_exceed_owner_ceiling`.
The planning call's and the judge's caps keep their own USD 3 a day together.
Its day's shared spend goes in the planning call's writable folder, in its own file: `ASKRIGOR_RESEARCH_REVIEWER_STATE_FILE=/run/askrigor-research-planner/reviewer-state.json`,
written by the service, mode `0600`, in the planning call's form, with the
same checks after the first review and the same rollback. Settings that are
not valid are logged as a class (`settings_invalid`, `key_file_not_set`,
`key_file_unreadable`) and leave it off; nothing else changes. Rollback: remove
`ASKRIGOR_RESEARCH_REVIEWER=on` and recreate `research-mcp`.
For the release of draft #760, inspect the running container's configuration first;
if present, remove the retired `ASKRIGOR_RESEARCH_PLANNER_ACCOUNT_DAILY_CALLS` and
`ASKRIGOR_RESEARCH_REVIEWER_ACCOUNT_DAILY_CALLS` settings only in the separately
authorized release. No claim is made here about their current production values.

The owner's private page (the owner, 5 November 2026; built, not yet released;
plan `../../docs/superpowers/plans/2026-11-05-atlas-owner-page.md`):
`/atlas/account/private`, there only while participation is on, shows the
signed-in owner the comment maps and links to the owner's pages on GitHub; a
reader who isn't signed in is asked to sign in, and anyone else signed in gets
404. The owner is the connector's owner subject (`ASKRIGOR_OAUTH_ALLOWED_SUBJECT`,
already in `runtime.env`): the Atlas checks ID tokens from the same tenant and
takes their subject as it is, so the owner signing in to the Atlas with that
same login is recognised with no new setting. If the owner signs in to the
Atlas with another login, add `ASKRIGOR_ATLAS_OWNER_SUBJECT` with that login's
exact Auth0 user ID (the tenant's user list shows it); both then count. The
overlay (`compose.yaml` here, which every release installs as
`/opt/askrigor/compose.living-evidence.yaml`) gives `research-mcp` the maps
folder, read-only, beside the Reddit reader's:
`/opt/askrigor/state/private-comment-maps:/var/lib/askrigor-private-comment-maps:ro`.
Add no mount by hand: the next release's overlay would replace the host's copy
and drop it. Its release step, by the operator, before the deploy, never with
the maps in chat, Git or a receipt:

1. On the host, as root, create `/opt/askrigor/state/private-comment-maps`
   owned by the service user (UID and GID 1000), mode `0700`. If a deploy of
   this overlay came first, Docker has made the folder itself, empty and owned
   by root: give it that owner and mode.
2. Copy the owner-pages repository's `askrigor/comment-maps.json` there as
   `comment-maps.json`, owned by UID and GID 1000, mode `0600` (copy to a
   temporary name in the same folder, then rename, so a reader never sees half
   a file). Check it parses as `askrigor.comment-maps.v1` with
   `npx tsx scripts/render-private-comment-maps.mts <file> <page outside the
   repository>` on the owner's computer first.
3. Add to `runtime.env`
   `ASKRIGOR_PRIVATE_COMMENT_MAPS_FILE=/var/lib/askrigor-private-comment-maps/comment-maps.json`;
   then deploy: recreate `research-mcp` with both Compose files, the overlay
   being this release's.
4. Check, through askrigor.com: `/atlas/account/private` signed out shows the
   account pages' sign-in prompt with their headers (`Cache-Control: private,
   no-store`, `Referrer-Policy: strict-origin-when-cross-origin`); signed in as
   another account, 404 with the headers of an address with no page; signed in
   as the owner, the maps and the three GitHub links, with `Cache-Control:
   private, no-store`, `X-Robots-Tag: noindex, nofollow` and `Referrer-Policy:
   no-referrer` (the public-site packet must hold the Atlas block's
   `?Referrer-Policy`, or its Caddy replaces it), and the header's "Your private
   pages" link on every page. A public page must still hold no YouTube text.

To update the maps, repeat step 2: the page reads the file for each request. A
missing file shows "No comment maps are installed", one that doesn't parse
"can't be read". Rollback: the mount now comes with the overlay, so rolling back
means installing an earlier image, which has no such route and reads neither
the setting nor the folder, or an earlier release's overlay, which has no such
mount, and recreating `research-mcp` with both Compose files. To take only the
maps off the page, remove the `runtime.env` line and recreate `research-mcp`:
the page then says no maps are installed, and the mount stays, read by nothing.
Either way the folder and its file stay until the owner says otherwise; delete
them only on the owner's word.

Rollback: remove the `ASKRIGOR_ATLAS_PARTICIPATION=enabled` line and recreate
`research-mcp`; the forms, the sign-in link and the routes go, and the pages
show no votes or comments, while the rows stay in the database unread. An image
rollback below 0022 needs no drain: the earlier image never reads the tables.
Undo no migration: 0022 stays, with its rows; the earlier image's grant scripts
leave the twelve grants in place, harmlessly. Nothing in a rollback deletes a
vote or a comment.

When OAuth research access is active, the server omits legacy research Action
routes so they cannot bypass the mode choice. The separately governed lesson
Action is unaffected. Verify all 27 MCP operations: the mode, proposal, and
owner-review operations are declared non-destructive writes, the other 24 are
read-only, ordinary research requires `research:use`, and cross-user case and
proposal review additionally require the owner subject plus `cases:review`.

Every later Compose command must use both the base and living-evidence overlay;
otherwise the database remains running but the research container loses its
private-network attachment after recreation.

## Curated import

The living-evidence admin import-study-audit command accepts one strict JSON
object on stdin containing the ephemeral exact document index, its already
validated audit receipt, audit timestamps, and a current freshness receipt. It
loads the canonical protocol manifests itself, reruns the existing validator,
rejects prohibited persistent keys, and contributes only the source-free
structured audit. Raw article blocks are never written to the repository or
emitted in the admin receipt.

Use the Compose admin profile and stream the object directly over stdin. Do not
create an import file on the VPS, log stdin, or keep a shell history entry that
contains source text or a database URL. A failed import emits only a bounded
error code. Automatic public-run canonical write-through is not part of this
release; the free-contributor path can create only a pending proposal.

The separate `import-frontier` command accepts one strict, de-identified formal
research-frontier contribution. It verifies the exact current HRP and Universal
manifests, rejects raw/provider/private/community keys, and writes one hashed
append-only transaction. Its formal source classes cannot represent YouTube,
comments, replies, channels, users, or person profiles. Requested and confirmed
date windows remain separate, and gapped deltas require an open coverage-gap
trail. Every lane keeps one temporal coverage basis. A candidate can link to an
audited source family only when the source classes are compatible and the two
records share an exact formal identifier. Stream the JSON object over stdin
using the same one-shot admin profile; do not create a VPS import file or log
the payload.

After the owner accepts an exact proposal, invoke `promote-accepted` through
the one-shot admin profile. Each invocation promotes at most one pending
intent and emits only a bounded receipt; an intent whose canonical write
conflicts deterministically ends `FAILED` with its fixed code on the way, and
the invocation tries the next one. The initial owner-review release used
manual repetition until `no_pending_promotion`. The separately reviewed
promotion-scheduler slice installs a hardened five-minute systemd timer that
invokes this exact command without arguments or a shell; its activation and
rollback contract is in
`../../docs/research-contribution-promotion-scheduler.md`. A failed process
after the canonical writer commit leaves the intent pending, and the next
invocation completes it through the writer's idempotent replay path.
The same invocation then promotes the oldest pending Atlas intent (Atlas phase
2), strictly first in, first out: one SERIALIZABLE transaction holds the writer
lock and the intent's row lock, writes the canonical rows and records the
intent's receipt or fixed failure code together, so an Atlas pass is atomic.
The exact production installation, safe first-attempt recovery, manual run, and
real timer-triggered acceptance are preserved in
`../../docs/audits/2026-09-01-promotion-scheduler-production-release.md` and its
machine JSON.

## Dossier privacy history and zero-record searches (0071 and 0072)

After migration and before serving traffic, rerun the reviewed role provisioners
in the database service. Verify that the access role can execute
`dossier_privacy_history(text, text, text, jsonb)` from
`provision-research-access-role.sh` and the review role can execute
`erase_dossier_privacy_history(text)` from `provision-research-review-role.sh`.
A missing review grant stops `forget_card` for a known thread. The dossier and
its marks remain together because their erasure is one SQL statement.
Earlier decision, publication and held-finding changes may already have
committed. GitHub cleanup has yet to start and the named card still identifies
the thread. Restore the grant, retry the same card and verify completion.

A new source-free search acceptance requires the signed zero-record basis
at the acceptance check, when the review tool prepares the intent, and when
the review store validates the write. Keep writes on that path. The canonical
writer (`prepareStoredAtlasIntent`) checks stored structure, kind, number
and payload hash. It does not recheck zero-record proof. A structurally
valid, hash-matching intent inserted outside that path can therefore be
applied under the earlier rule, even if inserted today.

The intent timestamp records creation, not which writer admitted it.
Deployments can overlap and old intents can be retried. A date cut-off
could strand a valid earlier intent or accept a backdated one. Historical
records retain their actual evidence. No proof is inferred or backfilled.

Once an intent, version, held finding or publication contains
`zero_record_search`, the previous image cannot decode that evidence.
A rollback to it can break inspection, lists and removals. Keep both the
evidence and the widened constraints. Use a reviewed image that understands
the new basis for recovery, or fix forward. Migration 0072 alone adds no
basis to historical rows.

The previous image also leaves private refusal marks behind. Its `forget_card`
does not erase marks written by this version, and it never clears expired
marks. The 24-hour window limits which marks a history lookup returns.
Cleanup runs on a history lookup by a compatible image. Use a recovery image
that erases marks on forget and clears expired marks. If the previous image
handled any forget requests, reconcile those threads before resuming saves.

## Failure and rollback

- Reader timeout, database unavailability, corrupt record, stale freshness,
  unfinished impact propagation, or compatibility mismatch returns the normal
  fresh_study_audit_required boundary. It never blocks a new audit.
- Disable ASKRIGOR_LIVING_EVIDENCE_REUSE_ENABLED, restore the prior research
  image/base Compose selection, and recreate only research-mcp for immediate
  product rollback. Repository rows are retained.
- Disable `ASKRIGOR_EVIDENCE_GAP_INTAKE_ENABLED` and `ASKRIGOR_OAUTH_ENABLED`
  and recreate only research-mcp to remove the form and protected review tool
  from the active runtime without deleting participant rows. Revoke the Auth0
  client grant separately if authorization must be disabled immediately.
- To roll back reciprocal research access, restore the prior reviewed image and
  runtime configuration, then recreate only research-mcp. Merely disabling the
  research-access store while OAuth remains enabled intentionally fails
  research closed; it does not restore anonymous access. Retain account and
  proposal rows for explicit review/deletion rather than deleting them during
  code rollback.
- To roll back to a build before migration 0060, run the previous build's
  `provision-research-review-role.sh` to restore EXECUTE for
  `askrigor_research_review` on `inspect_atlas_cards(integer[])` and the
  11-argument `decide_atlas_card_item` before starting the old service.
  Before restarting, also run this as the migrator in `askrigor_living_evidence`.
  The previous script leaves these three grants in place.

  ```sql
  REVOKE EXECUTE ON FUNCTION living_evidence.inspect_atlas_cards_with_role(integer[]),
    living_evidence.decide_atlas_card_item_with_role(
      integer, text, integer, text, text, text, timestamptz, uuid, jsonb, text, text, text, text),
    living_evidence.atlas_published_positions(text[])
  FROM askrigor_research_review;
  ```

- An image rollback below a free contributor notice that accounts have
  accepted holds that notice's account rows first and restores them once the
  newer image serves again: `research-use-notice-v4-hold.sql` and
  `research-use-notice-v4-restore.sql` in the v4 order above, plus the v3 pair
  for a target reading only v1 and v2, and the v2 pair for one reading only v1.
- Stop the database only after the research service no longer selects the
  overlay. Do not delete its state, secrets, or logical exports as part of a
  code rollback.
- Until the off-server locked daily copy ([owner decision 501b], the last section
  of this runbook) is installed, the owner's steps for it are done and its first
  restore test has passed, production has no automatic off-host backup: treat
  host loss as a declared durability limitation. Once all three are done, a lost
  host loses the database changes since the last daily copy and everything that
  copy does not hold (listed in that section).

### Research error log (owner answers 432, 433a and 438a)

Run migration `0045_research_error_log` before starting the image that writes the
log. The research-access role provisioner below grants the runtime permission
to insert rows, delete expired rows using the timestamp, and update the account
preference.

The Atlas account page offers **Keep my failed searches**. The existing `ASKRIGOR_DEV_ACCOUNT_KEYS` starts those accounts on. `ASKRIGOR_KEEP_FAILED_SEARCHES_DEFAULT` is off by default and accepts `enabled`. Explicit account preferences take priority. Release the approved privacy wording with the writer and set the effective date at release.

**Review before activation.** The optional maintainer provisioning below reconciles the shared reader group's
grants. It restores the original error-log SELECT (0045, unconditional after the prerequisite migration), and
restores the full-call-log SELECT and four read-only research-record function signatures only as their migrations
become available (0054 and 0055).
The hosted contributor-access PostgreSQL acceptance provisions the actual maintainer login and checks those
readers on a disposable database; verify its result on the reviewed release candidate before activation.
Keep the coordinator's two-mode container separate from the interactive terminal reader.

Install the reviewed `provision-research-access-role.sh` and Compose overlay at
the host paths under Reversible activation. Export `ASKRIGOR_RESEARCH_IMAGE`
with the exact reviewed image, then run the following as root after migration.
Replacing a single-file bind source can leave the running container on the old
file. If the checksums differ, the command recreates only the PostgreSQL
service, waits for health, and checks the mount again before provisioning. Plan
for a brief database interruption if recreation is needed. The maintainer
password file is generated once and reused on retry. Keep it out of the runtime
environment and other services' mounts.

The off-server locked copy (owner decision 508, #679) must include this
root-only maintainer password as its seventh listed file. Merge this maintainer
change before #679, which carries the matching backup/restore allowlist,
manifest-count checks and runbook. Do not activate the off-server copy until
this password is provisioned and the combined release candidate's real
invented-data rehearsal has passed. No broader secrets-directory copy is needed.

```sh
(
  set +x
  set -eu
  umask 077
  db_compose() {
    docker compose --project-name askrigor \
      -f /opt/askrigor/compose.yaml -f /opt/askrigor/compose.living-evidence.yaml "$@"
  }
  provisioner=/usr/local/bin/provision-research-access-role
  host_sum=$(sha256sum /opt/askrigor/living-evidence/provision-research-access-role.sh)
  mounted_sum=$(db_compose exec -T living-evidence-postgres sha256sum "$provisioner" </dev/null)
  if [ "${mounted_sum%% *}" != "${host_sum%% *}" ]; then
    db_compose up --detach --no-deps --force-recreate --pull never \
      --timeout 60 --wait --wait-timeout 120 living-evidence-postgres
    mounted_sum=$(db_compose exec -T living-evidence-postgres sha256sum "$provisioner" </dev/null)
    if [ "${mounted_sum%% *}" != "${host_sum%% *}" ]; then
      echo 'The mounted research-access provisioner differs from the installed host script' >&2
      exit 1
    fi
  fi
  db_compose exec -T living-evidence-postgres "$provisioner" </dev/null

  password_file=/opt/askrigor/secrets/research-error-log-maintainer-password
  if [ ! -e "$password_file" ]; then
    temporary_password=$(mktemp "${password_file}.XXXXXX")
    trap 'rm -f -- "$temporary_password"' EXIT
    openssl rand -hex 32 > "$temporary_password"
    chown root:root "$temporary_password"
    ln -T -- "$temporary_password" "$password_file"
  fi
  test ! -L "$password_file"
  test "$(stat -c '%u:%g:%a' -- "$password_file")" = '0:0:600'
  db_compose exec -T living-evidence-postgres "$provisioner" --error-log-maintainer < "$password_file"
)
```

The provisioner gives `askrigor_error_log_maintainer` one inherited membership in
the NOLOGIN `askrigor_error_log_reader` role and gives that role schema USAGE and
SELECT on `living_evidence.research_error_log` and, if present, `research_full_call_log`, plus EXECUTE on the
four research-record reading functions named below. It does not grant access to the underlying record tables.
On this dedicated cluster it also
removes PUBLIC connections to the `postgres` and `template1` maintenance
databases and PUBLIC access to the large-object creation functions and both
`pg_logical_emit_message` overloads in the application database. Continue using
`askrigor_migrator` for database administration. Before accepting the release,
verify the reader's SELECT and prove that application DML, persistent and
temporary object creation, large-object creation, and both logical WAL message
functions are denied in an explicit `READ WRITE` transaction. Verify that the
login cannot read the account table or connect to the maintenance databases.

Owner answer 533 2b keeps the coordinator Unix account as root. The fixed reader
command is a convenience for using the read-only database login, not an access
limit on the coordinator: root can read its password and has general host access.
Install the reviewed `read-research-error-log.sh` as root-owned mode `0555` at
`/opt/askrigor/living-evidence/read-research-error-log.sh`. Keep the password
root-only, and keep the script's parent directories, both Compose files and their
referenced configuration, `/opt/askrigor/.env` if present, and the image selector
writable only by the host administrator. Bind `/opt/askrigor/living-evidence-image.env`
to the exact reviewed image before running either reader. Write one unquoted
ASKRIGOR_RESEARCH_IMAGE assignment; a final newline is optional. The
`askrigor-error-log-coordinator` group and reviewed
`askrigor-error-log-maintainer.sudoers` rule are optional for a future non-root
coordinator account; do not create the group or install the rule for this release.

From a fresh root coordinator session, verify that a date window works and an
attempted Compose option such as `--entrypoint` is rejected by the fixed reader
command. For private fault diagnosis, pass two UTC timestamps. The command starts a one-shot container on the private
database network with the root-only password bind. It returns the counts and
entries in a read-only snapshot that excludes expired rows. Sign-in diagnostic
fields (route and sign_in) require the terminal reader described below; the
coordinator date-window command does not return those fields. Keep that terminal
output out of shared logs, reports and backups.

```sh
/opt/askrigor/living-evidence/read-research-error-log.sh \
  2026-11-28T00:00:00Z 2026-11-29T00:00:00Z
```

For the daily bug checker, install the reviewed
`write-research-error-log-weekly.sh` as root-owned mode `0555` under
`/opt/askrigor/living-evidence/` and the reviewed
`askrigor-research-error-log-weekly.service` and `.timer` under
`/etc/systemd/system/`. Start the service once, verify the resulting file and
then enable the timer and verify its next run.

```sh
systemctl daemon-reload
systemctl start askrigor-research-error-log-weekly.service
stat -c '%U:%G %a %y %n' /var/lib/askrigor-research-error-log/weekly-counts.json
systemctl enable --now askrigor-research-error-log-weekly.timer
systemctl list-timers askrigor-research-error-log-weekly.timer
```

The timer runs Mondays UTC. It passes `--weekly`, which queries only counts
over the preceding 168 hours, grouped by UTC day, tool, outcome, kind, source and
app. It replaces `/var/lib/askrigor-research-error-log/weekly-counts.json`
atomically on success, with owner `root:root` and mode `0600`. The coordinator
uses `/opt/askrigor/living-evidence/read-research-error-log.sh --weekly` as root
to read that exact report. The command prints its modification time on stderr
and the aggregate JSON on stdout. Check that the report is from the expected
weekly run before copying only the JSON to `askrigor/weekly-error-log-counts.json`
in the private GitHub input already configured for the daily bug checker. If no
private input is configured, retain the file on the server until the routine has
one. Delivery uses a manual copy because the server's documented GitHub
credentials have separate repository and purpose boundaries.

Verify expiry, `--exclude-table-data=living_evidence.research_error_log` on
configured logical backups, and that volume snapshots and database statement
logging exclude row payloads. The table is unlogged so WAL and PostgreSQL
physical backups omit its contents. To suspend 438a, stop and disable the
weekly timer, remove the optional non-root coordinator sudoers rule if installed,
then set the maintainer role `NOLOGIN` and terminate any open sessions for that
exact role as the database administrator. Retain the root-only password and report. If
rolling back to an image without the sweep, stop the writer and empty
`living_evidence.research_error_log` using the database administrator. Keep
the nullable account preference column.


#### Sign-in diagnostics and full call log (owner decision, 5 December 2026)

Before starting the writer, run migrations 0053_research_sign_in_diagnostics and 0054_research_full_call_log. Install
and rerun the reviewed /usr/local/bin/provision-research-access-role in the database service after migration.
It enables the runtime's restricted append and expiry functions and the account preference. The runtime must
have no direct SELECT, INSERT or DELETE grant on research_full_call_log. The trigger clears rows when a person
turns the preference off or research access is revoked. Revocation clears a saved on choice and preserves a saved off
choice. An ordinary account must opt in again after accepting research access again.

If dedicated maintainer provisioning has not run, the
database administrator must create the NOLOGIN role askrigor_error_log_reader if needed and the separate LOGIN
askrigor_error_log_maintainer if needed. Set or rotate its password using a root-only file and a protected
administrative session. The login inherits only askrigor_error_log_reader. Give the login CONNECT on the database,
and give its group USAGE on schema living_evidence and SELECT on both living_evidence.research_error_log and
living_evidence.research_full_call_log. The login must have no write grants, membership in the runtime or review
roles, or access to account tables. If the roles are made after migration, apply both table grants explicitly.
Check these privileges before allowing a reader session.

Run `./node_modules/.bin/tsx scripts/read-research-error-log.mts` on the authorized host terminal with ASKRIGOR_ERROR_LOG_READER_DATABASE_URL for that
login. Its original FROM_UTC TO_UTC mode includes anonymous sign-in facts and counts. Each group reports the smallest,
median and largest whole minutes past expiry when available. For the private log, pass
full ACCOUNT_KEY_OR_REFERENCE FROM_UTC TO_UTC, using the exact 64-digit account key or its unique 12-digit
reference. Full rows require an interactive terminal. The reader marks days that reached the cap before those rows.
The cap is 200 rows per ordinary opted-in account per UTC day and 2,000 per developer account per UTC day.
Each payload is at most 256 KiB. Keep the coordinator's weekly output anonymous.
Only the terminal reader supports full logs. Never redirect or forward full rows.

Verify logical backups exclude table data for both tables. PostgreSQL physical backups omit unlogged contents.
Raw database-volume snapshots can contain them and cannot be used as log-free backups. Ensure PostgreSQL logs do
not capture bound parameter values, including on errors. Verify the runtime cannot select either log's content,
the maintainer can read both without writing, and the opt-out, revoke, caps, startup sweep and hourly sweep work.
Before rolling back to an image without the full-log sweep, stop the writer and empty the full-log table as the
database administrator. Keep the preference columns so a later return respects saved choices.

#### Private research record (W34, proposed release)

Before the release, the operator checks database and backup free space, WAL headroom and the expected capture rate against the local replay in the W34 plan. Check the permissions and persistent storage for the research-planner state mount, which can hold owner-only dated write-failure notices. The owner approves public privacy wording explaining the dev default, opt-in, saved arguments and results, the exclusion of YouTube tool results, maintainer access, deletion and backup retention. This setting is independent of the diagnostic log.

Account reads use a 1.5-second database deadline. Deletion, account revocation and expiry use a separate pool with 1.5 seconds to acquire a connection, 60 seconds for a PostgreSQL statement, and 65 seconds for the client to receive its reply. The record and its linked diagnostic copies are erased in one transaction. If the browser cannot confirm a deletion, check the account to see what remains. A failed startup or hourly sweep writes `askrigor_research_sweep_failed` and the sweep name to the service log. Check the next scheduled sweep when investigating an expiry delay.

A record deletion runs in one transaction. If its database statement takes more than 60 seconds, PostgreSQL cancels it and rolls back the entire deletion. All steps and linked diagnostic copies from that deletion remain. Size and server load both affect the time required, so there is no fixed maximum step count. Retrying under the same conditions can reach the same limit. Check the account before reporting that deletion succeeded.

Apply migration 0057 with the preceding record migrations. It sets a 200 ms lock wait inside the durable append, diagnostic append and failed-step notice functions. The pooled connection regains its prior setting when the function exits. During contention, a missed durable save uses the existing warning and dated notice. If the notice cannot take the lock either, the service writes and syncs an empty, owner-only file under `/run/askrigor-research-planner/research-record-notices` on the persistent planner mount. Its name identifies the pseudonymous account, original time and event. Opening the account page, service startup or the hourly sweep replays the notice under the account’s current consent and deletion rules. A successful replay removes the file. If both the database and that directory are unavailable, only the caller’s warning can survive. The migration needs no new grants or environment settings.

If PostgreSQL ends a connection, the HTTP listener stays up. Look for `askrigor_postgres_idle_connection_error` or `askrigor_postgres_checked_out_connection_error` and the pool name in the service log. The latter means a caller held the connection. An open transaction that lost its connection before commit rolls back. If a commit reply was lost, check the stored outcome before retrying a write. Once the database is available, verify a signed-in request and its saved result as well as the health endpoint. The warning contains no database address, credentials, query text or research content.

Drain the W33 MCP writer before migration and pause its expiry sweep. Migration 0055 commits the schema change before importing call contents, so account lookups and preference changes can run between batches. Keep the old diagnostic writer and its expiry job paused until the migrator reports completion. If interrupted, rerun the same migration with the same configuration. Each batch commits up to 16 eligible calls with its cursor. A committed page is skipped on restart. The migrator checks a digest of the configured developer references before continuing a partial import; restore the original list if that check fails. The migration ledger records 0055 only when import completes. Supply the writer’s exact `ASKRIGOR_DEV_ACCOUNT_KEYS` value to the one-time migration without printing it (an explicitly empty value is valid). The content import works without a receipt key. To recover signed target and planning links as well, supply the existing deployed receipt key through its normal secret configuration (`ASKRIGOR_FINALIZATION_SIGNING_SECRET`, or its existing `ASKRIGOR_YOUTUBE_CONTINUATION_SECRET` fallback). The account identity key serves a different purpose. A missing or rotated receipt key leaves unverifiable old links unassigned. If the developer allowlist changes later, synchronize the affected accounts’ stored `research_record_dev_account` flags before changing access status directly in SQL. Migration marks allow-listed accounts even if the diagnostic log is empty. Normal tool revocation reads the current allowlist. A database status change or older caller without explicit confirmation leaves the research record available for readback. Check that eligible surviving diagnostic rows were copied, including truncated rows. Re-run the reviewed research-access role provisioner after migration. The dedicated NOLOGIN group `askrigor_error_log_reader` needs schema USAGE and EXECUTE on `list_research_record(text)`, `read_research_record_steps(text,text,timestamptz,timestamptz,timestamptz,bigint,integer,integer,bigint[],boolean)`, `resolve_research_record_account(text)`, and `research_record_hint_counts(text,timestamptz,timestamptz)` in the living-evidence schema. Migration 0055 applies these if the group already exists. If created later, grant those signatures explicitly. The maintainer's separate read-only LOGIN needs database CONNECT and membership in that group. Check default off, dev default on, and pausing while retaining previous steps. With disposable accounts, verify the ordinary-account download offer before confirmed revocation erases its record, and verify that a dev account can still read its record after revocation. Explicit Atlas erasure shows the count and requires confirmation. Check the account page and terminal reader against the same saved synthetic research.

Apply migration 0056 before starting the new writer. It gives the seven-day call record an insertion number so `list_calls` can show the later insert first when times tie. Existing tied rows receive a stable order during migration. Their original insertion order was never stored.

Include the ordinary research-record tables and their payload data in the logical database backup. Retain both W33 diagnostic table-data exclusions and add `--exclude-table-data=living_evidence.research_full_call_log_erasures`. This table survives a database restart and prevents delayed diagnostic copies from reappearing after deletion. Its short-lived markers have no research content. Check a restored synthetic research, and establish backup rotation, access controls and the handling of later deletions before restoring service from an older copy. Handle backups as private research data. Existing documentation does not establish an automatic encrypted off-host backup.

#### Private daily research-record export (proposed release step)

The [28 November audit](../../docs/audits/2026-11-28-owner-answers-436a-437a-production-release.md) found no scheduled database dump. Later release kits describe individual rollback dumps. No evidence establishes a provider snapshot schedule or retention.

1. Check free space for the live tables, WAL, fourteen daily archives and space to write the next archive. The archives share the database host’s disk. A disk failure can destroy both copies. [Owner decision 501b]'s off-server locked daily copy (the last section of this runbook) carries these tables off the host once it is installed and its first restore test has passed; until then, this archive has no off-host copy. Before staging, the script requires 1 GiB free plus twice the larger of estimated table space and the largest previous archive. Before building the final tar, it rechecks the measured staging size plus the 1 GiB reserve. A failed check preserves the last successful archive.
2. After migration, install the reviewed `export-research-record.sh`, `restore-research-record.sh` and `monitor-research-record-export.sh` from this directory in `/opt/askrigor/living-evidence/` (root-owned, mode 0755). Install the export service and timer, the freshness service and timer, and `askrigor-research-record-export-alert.service` from `deploy/systemd/` in `/etc/systemd/system/`. Supply a dedicated credential restricted to Issues on the AskRigor repository in `/etc/askrigor/research-record-backup-issue-token` (root-owned, mode 0600). Only the alert unit loads it. Reload systemd. Run the export service once and complete the isolated restore below before starting either timer.
3. Enable `askrigor-research-record-export.timer` and `askrigor-research-record-freshness.timer` with `systemctl enable --now`. Check both with `systemctl list-timers`. The daily export runs at 02:15 UTC. Every hour the freshness check exits unsuccessfully for a missing archive or one older than 26 hours. A failed export or freshness check starts the alert unit. It files a fixed issue in the feed the daily bug checker already reads. The issue contains no account data, arguments, archive paths or diagnostic output. Check the service journal if notification fails. A host that is down cannot run its own alert. Keep `/var/lib/askrigor-research-record-exports` root-owned mode 0700 and its archives mode 0600.
4. Run `/opt/askrigor/living-evidence/restore-research-record.sh /var/lib/askrigor-research-record-exports/research-record-YYYY-MM-DD.tar recovery_database` with the actual archive date and the name of a separate, empty, fully migrated database. The archive supplies the pseudonymous key and creation time of each required parent account from the same snapshot as the record tables. Restored parents start inactive. Check a known research across the three tables, its hashes and next sequence value. The archive excludes diagnostic log data, credentials and all other account settings. Before making restored data accessible, reconcile current account ownership, preferences and all erasures since the copy. If that history cannot be verified, keep the restore isolated. The archive retains old rows for up to 14 UTC backup days while exports succeed.
5. To stop future exports, disable both timers with `systemctl disable --now askrigor-research-record-export.timer askrigor-research-record-freshness.timer` and let any running export finish. Secure the surviving archives and handle them under the same retention and deletion policy.

Use the dedicated maintainer login in an interactive terminal. Set its existing database URL and schema as for the error-log reader. Run `npx tsx scripts/read-research-record.mts list ACCOUNT_KEY_OR_REFERENCE` for the research list and notices, or `npx tsx scripts/read-research-record.mts steps ACCOUNT_KEY_OR_REFERENCE GROUP_ID FROM_UTC TO_UTC` for an ordered window. The group selector also accepts `all` and `ungrouped`. To check which apps supplied a usable conversation hint, run `npx tsx scripts/read-research-record.mts hints ACCOUNT_KEY_OR_REFERENCE FROM_UTC TO_UTC`. Each line gives the total saved steps for one app and how many carried a supported hint in that UTC window, up to but excluding the ending time. The command reads counts alone and prints zeroes for apps with no matching steps. Never direct these rows to public output. On rollback, account for the capture gap and preserve the record tables; use the record-capable image before promising someone their steps are being saved.

## Off-server locked daily copy (owner decision 501b)

[Owner decision 501b]: a storage service outside the hosting provider receives a locked (encrypted) copy straight from the server every day. [Owner decision 508] (12 Dec 2026) settled five choices: the public sentence says "normally within 14 days" (1c); the provider is Backblaze B2 in its EU data centre (2a); the server sends its own secrets, locked, with each daily copy (3c); Gemini's sign-in links stay out of the copy (4b); and the owner can delete a locked copy early with the storage account's master key (5a). Status: built and tested here, switched off. Installing it is part of a release. In order: the owner's setup, with the privacy wording approved and published (owner steps 1 to 9); a rehearsal with invented data; the first copy of production data (install step 4); the owner's first restore test; and only then the timers.

What it does. Every day at 03:10 UTC, after the 02:15 UTC research-record export, `offsite-backup.sh` runs as root:

- It dumps every production PostgreSQL database that holds user or research data. Today that is one database, `askrigor_living_evidence` in the `living-evidence-postgres` service (`POSTGRES_DB` in `compose.yaml`). Each dump is one `pg_dump --format=custom` of the whole database, taken from one consistent snapshot.
- The copy leaves out the table data of `living_evidence.research_error_log`, `living_evidence.research_full_call_log`, `living_evidence.research_full_call_log_erasures`, `living_evidence.gemini_oauth_store`, `living_evidence.dossier_privacy_marks`, `living_evidence.dossier_reader_pair`, `living_evidence.dossier_reader_job`, `living_evidence.atlas_research_request_spent`, `living_evidence.atlas_research_request_submissions` and `living_evidence.held_youtube_findings`. The first three are logs that the privacy data map and this runbook keep out of every logical backup. The fourth holds Gemini's sign-in links: the owner chose to leave it out ([owner decision 508], 4b), so the privacy data map's statement that this table has no off-host backup stays true, and after a restore every Gemini user signs in once more. The fifth holds dossier privacy refusal marks for 24 hours; they must not survive in a locked daily copy. After a restore the marks are gone: they only advise the next attempt to save a dossier within that window. The sixth and seventh hold short-lived pairing codes and private dossiers waiting for a reading; both are excluded, including completed job records. The next two belong to research requests (migration 0088, built off): the digests of spent receipts, which last 24 hours, and the count of an account's submissions in a day, whose rows are removed after 24 hours. A copy would keep such rows for about two weeks and would hold nothing worth restoring. The known cost: after a restore both tables are empty, so a receipt spent in the 24 hours before the copy could be used once more, and that day's count of submissions starts at zero. Leaving these two out is a proposal of 29 December 2026, like copying the 20 other tables that main had gained by then; the owner's question about installing the copy confirms both or changes them. W385 additionally leaves out held YouTube findings entirely: even wanted summaries in that store will be lost after recovery, so a provider-requested deletion cannot be undone by restoring that store. All ten empty tables are still restored. It also passes `--no-unlogged-table-data`, and `--no-statistics` when the database's `pg_dump` is version 18 or newer. A second reader lists the dump's table of contents as it streams past. The run fails if any of those tables carries data, or if the dump holds any planner statistics, which could repeat values from those tables. The restore script carries the same list. `tests/offsite-backup.test.ts` fails if either script's list and the documented promises drift apart.
- The copy retains the reader account table (`dossier_reader_account`), which holds the account reference and the key hash, not waiting text. Without it, a paired account could fall back to paid reading silently. Every restore replaces each non-null reader key hash with a SHA-256 digest of fresh random bytes; this preserves enrollment but prevents a previously revoked key from working. The person must revoke and pair again. Unpaired accounts stay unpaired. The PostgreSQL acceptance checks every migrated table against an explicit copied or excluded list and verifies this restore statement.
- Each run also sends the server's secrets ([owner decision 508], 3c), which a rebuild needs and the database copy does not hold: `/opt/askrigor/runtime.env` and the database password files `/opt/askrigor/secrets/living-evidence-migrator-password`, `/opt/askrigor/secrets/living-evidence-reader-password`, `/opt/askrigor/secrets/evidence-gap-intake-password`, `/opt/askrigor/secrets/research-access-password`, `/opt/askrigor/secrets/research-review-password` and `/opt/askrigor/secrets/research-error-log-maintainer-password`. They are the files this runbook and the repository's Compose files name. The script holds them as an explicit list, never a directory, and `tests/offsite-backup.test.ts` fails if the list, the restore script's list and the files the runbook and the repository's Compose files name drift apart. The base `/opt/askrigor/compose.yaml` exists only on the server, so the test cannot read it: install step 1 compares it by hand. `tar` archives the listed files straight into `age`, locked to the same public key as the database copy, as one file, `server-secrets.tar.age`. No unencrypted archive or copy of a secret is written anywhere, staging included, and the server cannot open what it sends. The backup script on the host never holds a secret value: none appears in its command lines, its environment, a message, the journal, a stamp or the manifest. The script opens each file only to check that it can, and `tar` reads it. Inside the database container, as before the secrets were added, the dump reads the migrator password from its mounted file into its own process environment to connect. Before the dump, and again just before archiving, the script checks each listed file: it must be there, a regular file and not a link, owned by root, readable, and at most 1,048,576 bytes, the most the restore takes for one file. If one fails the check, the run copies no secrets but still makes and uploads the database copy (see below). The unit adds no path restriction for these files: it needs the Docker socket, which already gives it the whole host. What keeps other files out of the copy is the script's explicit list. Never copied: the backup's own storage keys (`/etc/askrigor/offsite-backup-s3` and the owner's read key), the age identity (it is never on the server), TLS private keys, and anything not on the list.
- `pg_dump` streams straight into `age`, which locks the copy to the public key or keys in `/etc/askrigor/offsite-backup-recipient`. A plain dump never touches the disk. The root-only staging directory `/var/lib/askrigor-offsite-backup/staging` receives five things: the locked database file; the fifo that feeds the second reader, a pipe that stores nothing on disk; that reader's listing, which names the dump's schemas, tables, indexes and other objects but holds no rows; the locked file of the server's secrets (at most 16 MiB); and the manifest described below, written there just before its upload, which holds no rows either. Before dumping, the script waits up to 15 minutes for the database to accept connections, because after downtime across 03:10 UTC the timer starts the copy as soon as the server is up. The unit does not restart itself after a failure instead: under systemd's default restart mode every failed attempt would still start the alert. The script then checks that the staging disk has the database's size free plus a 1 GiB reserve.
- It uploads the locked database file, then the locked file of the server's secrets, and last a small `manifest.txt`, to `daily/RUN/` in the bucket, where RUN is the UTC time, for example `2026-12-13T031002Z`. The manifest holds the format, run, time, `pg_dump` version, recipient public keys, the left-out tables, each database's table count, latest migration and the row counts of eight core tables (`schema_migrations`, `research_use_accounts`, `research_contribution_proposals`, `evidence_gap_submissions`, `atlas_findings`, `research_dossiers`, `research_record_steps`, `research_record_results`, or `absent` for one the database does not have yet), each file's name, size and SHA-256, and how many files the secrets file holds. It holds no table contents and no secret, nor the secret files' names. The counts are taken by one query just before the dump starts, not inside its snapshot, so the manifest labels the row counts `rows-before-dump`: rows written in between can differ. A run without its manifest is incomplete, and the restore refuses it. Each upload is a single HTTPS PUT signed with `curl --aws-sigv4`, with the file's SHA-256 and MD5 for the bucket to check. The script refuses curl older than 7.87, which cannot sign these uploads. curl retries busy answers and also, with `--retry-all-errors` (curl 7.71 or newer), refused and dropped connections. An upload counts only when curl finishes without error and the bucket answers 200, and the success stamp is written only after the database file and the manifest count. A failed upload of either stops the run there, and the run fails, so the alert files an issue: a database copy already uploaded stays in the bucket (the key cannot delete), but without its manifest the run is incomplete. A failure of the secrets part fails the run but keeps that day's database copy ([owner decision 508]). If a listed secret file fails its check, archiving fails, the locked file's size or SHA-256 cannot be read, or its upload fails, the script names the problem in the journal, removes any partly written secrets file and goes on. That upload has its own time limit, so it cannot use up the service's 3 hours before the manifest: each try at most 600 seconds, and no new try after 600 seconds. It uploads the database file and a manifest with no `secrets` line, writes the success stamp, and ends with status 4 (below). A PUT whose answer was lost on the way back can still have stored a version in the bucket: curl's retry, or the next run under a new name, uploads the file again, so the bucket can hold an extra version that no completed run uses. The restore likewise reads nothing from a download curl did not finish, whatever status came before the connection broke. A copy larger than 5,000,000,000 bytes fails loudly: that is B2's limit for one upload (AWS allows 5 GiB), and the script does not do multipart uploads.
- The storage key comes from a root-only file that systemd passes with `LoadCredential=`. It never appears in a command line, a message or a log, and neither do the endpoint or bucket name. The key has only B2's `writeFiles` capability for the one bucket, limited to names starting `daily/` where the provider offers that (owner step 5), so it cannot list, read or unlock any copy.
- Retention. Object Lock keeps each copy for at least 11 days: a minimum during which neither the server's key nor the read key can delete it, not a promise that it is then removed. The storage account's master key can delete it earlier (Governance mode, [owner decision 508], 5a). The bucket's lifecycle rule (owner step 4) makes each copy due to be hidden 11 days after its upload and due for deletion 1 day after it is hidden. The provider applies such rules in the background on its own schedule, so a copy is removed some time after it is due, and no provider promises how long after. The public sentence therefore says that Backblaze normally deletes each copy within 14 days ([owner decision 508], 1c): a copy is due for deletion 12 days after its upload, which leaves two days for the provider's background run, and the word "normally" keeps the sentence true when the provider runs late. Owner step 11 lists any version still there after it is due, and any older than 14 days. Something deleted from AskRigor stays in the copies made before its deletion until those copies are removed: normally 12 to 14 days after their upload, and sooner only if the owner deletes a copy early with the master key. The same holds for the server's secrets: after a secret is changed, the copies made before still hold the old value until they are removed.
- Once the database file and the manifest are uploaded, it writes the run and time to `/var/lib/askrigor-offsite-backup/last-success`, also when the secrets were not copied, and keeps `last-manifest.txt` beside it. Staging files are removed after every run, successful or not, and at the start of the next one, before any other check can stop it. While it is written, the locked file may grow only to the smaller of the 5,000,000,000-byte upload limit and the free space measured before the dump less the 1 GiB reserve, the table-of-contents listing to 16 MiB and the locked file of the secrets to 16 MiB: the kernel stops a write past that (`ulimit -f`) and the run fails. A hard kill (SIGKILL, or the power going) skips the removal: it can leave the partly or fully written locked file, the locked file of the secrets, the listing (names, no rows) and the manifest in the root-only staging directory, none holding a plain row or a plain secret. systemd stops the unit's other processes with it, and the next run removes the directory first. A rerun makes a new run and never overwrites an earlier copy: the last run's name is recorded in `/var/lib/askrigor-offsite-backup/last-run` before each dump, and a run whose name would not be later (a rerun within the same second, or a clock stepped back) waits up to 5 seconds and otherwise fails before dumping. A lock stops two runs overlapping.
- The daily journal line gives the copy's size in bytes and, when the secrets went with it, how many files; when they did not, it says so and why (below). An hourly freshness check (at minute 40) fails when the last completed copy is missing or started more than 27 hours ago: 24 hours to the next run plus the service's 3-hour allowance, so a run still going at the 05:40 UTC check is not reported late.
- Before a limit stops the copy, each run writes a warning to the journal when the copy passes half the 5,000,000,000-byte upload limit, or when the staging disk has less than twice the free space a copy needs. A warning that the previous copy did not have also ends that run with status 3, once and after its upload, so the alert files an issue; a run whose secrets were not copied ends with status 4 instead, and the alert files the warning's issue too. The list of active warnings stays in `/var/lib/askrigor-offsite-backup/warnings` until they clear.
- A run whose secrets were not copied ends with status 4, after its manifest is uploaded. Its last journal line says that the database copy is uploaded and complete, that the server's secrets were NOT copied, and why. The unit's exit statuses: 0, a complete copy with the secrets; 1, a failed run; 3, a complete copy with a new warning; 4, a complete database copy without the secrets; 128 plus the signal's number for a run that was stopped, for example 143 when systemd stops it at its 3-hour limit.
- Each run records its outcome for the alert, in `/var/lib/askrigor-offsite-backup`. As soon as it holds the lock it writes its start to `run-started`. As it ends it writes `run-outcome`: its start, its exit status, for status 4 the start of the unbroken series of status-4 runs it belongs to, and whether it raised a new warning. A killed run (SIGKILL, or the power going) leaves a start with no outcome. A run that fails before it holds the lock, for example because the state directory is unusable, records nothing.
- A failed run, a failed freshness check, a run whose secrets were not copied or a new warning starts `askrigor-offsite-backup-alert.service`. It reads the run's record and files fixed issues in the feed the daily bug checker reads: "Off-server backup needs an operator check". It keeps three kinds of report apart, each with its own pending and reported record in its own state directory:
  - A failure: a run that ended with any status but 0, 3 or 4; a run with a start but no outcome, once no run holds the backup's lock; or no completed copy within 27 hours. One issue per last completed copy, so a failure after a newer copy files a new one.
  - Secrets not copied (status 4): one issue for the whole series of such runs. A run that copies the secrets again ends it, and the next run without them files a new issue. The issue says the database copy was uploaded and is complete, never that the copy is missing or failed.
  - A new warning: one issue per run that raised one.

  A due report is recorded as pending before it is posted. A post that fails is retried every 30 minutes under that record, so a retry after a newer copy cannot mark the newer copy as already reported. One start of the alert posts every pending report. A run that recorded nothing is seen only by the freshness check, within 27 hours. The freshness check reads the stamp as digits in base 10 and treats any other content as no completed copy. The issue contains no run, path, account, size or diagnostic output. It reuses the research-record export's Issues credential. A host that is down cannot report itself.

What a stolen server key can still do. Whoever takes over the server holds its storage key and the public key. With `writeFiles` alone they can still:

- hide copies: on B2 a delete by name only hides a file, so `list` and `latest` stop showing it;
- upload newer versions under the names of real copies;
- add a fake run, named later than the real ones, holding a dump they locked with the public key;
- upload junk that costs storage until the lifecycle rule, which covers the whole bucket, removes it (only under `daily/` if the key has the name prefix of owner step 5).

They cannot read, list or unlock a copy, the secrets file included, and Object Lock keeps every version the server wrote until its 11 days are up. The section "After a suspected break-in on the server" below restores from those versions.

What the secrets copy changes in the risk ([owner decision 508], 3c). Before it, someone who obtained both the bucket's read access (the read key, or the storage account itself) and the offline identity could open the database copies. Now they also get the server's secrets: the keys that open the evidence-gap narratives and match accounts to sign-ins, the database passwords, and every other key in `runtime.env`. Someone who only breaks into the server gains nothing new: the secrets were on the server already, and the upload key can neither read nor delete a copy. After a secret is changed on the server, the copies made before still hold the old value until they are removed, normally within 14 days. After a suspected break-in, every secret that can be issued again is issued again, and the two that cannot be (the identity-HMAC secret, `ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL`, and the evidence-gap narrative key, `ASKRIGOR_EVIDENCE_GAP_ENCRYPTION_KEY_BASE64URL` with its key ID `ASKRIGOR_EVIDENCE_GAP_ENCRYPTION_KEY_ID`) are taken from a run made before the break-in (see that section below).

What the copy does not hold: files outside PostgreSQL (the research-planner notices, the shared-answers directory, the research-session checkpoints, which the privacy page keeps out of backups, the Retraction Watch mirror, and the other state directories `compose.yaml` mounts into the research service: the Reddit reader's sign-in, the Claude API key and the private comment maps); the rows of Gemini's sign-in links (after a restore every Gemini user signs in once more) and of the 24-hour dossier privacy marks; PostgreSQL roles (their listed passwords are in the secrets file); and every file of the server that is not on the secrets list. Among those: `/opt/askrigor/living-evidence-writer.env`, which holds only the migrator's connection address, whose password is the migrator password file on the list, so it is written again as in "Reversible activation" above; `/opt/askrigor/living-evidence-image.env`, which names the image and holds no secret; the public site's Caddy configuration; any TLS private key; the Compose overlay and the images, which come from this repository and the release record; the base `/opt/askrigor/compose.yaml`, which is in neither this repository nor the copy, so a rebuild needs a copy of it kept somewhere else; and the backup's own keys. The secrets among these can be issued again. With the secrets file, a copy can bring the service back: the restored rows can be matched to sign-ins again, and the evidence-gap narratives can be opened.

[owner decision 501b]: ../../docs/design-decisions/privacy.md#offsite-backup
[owner decision 508]: ../../docs/design-decisions/privacy.md#offsite-backup

### The owner's steps

The storage service is Backblaze B2, in its EU data centre ([owner decision 508], 2a). Menu names and command syntax below could not be checked against Backblaze from here; follow Backblaze's current wording where it differs.

1. **Create the storage account.** Sign up at backblaze.com for B2 Cloud Storage and choose the **EU Central** region when asked (B2 sets the region per account; it cannot be changed later). Turn on two-factor sign-in for the account.
2. **Accept Backblaze's data processing terms.** Backblaze stores AskRigor's locked copies as a processor of personal data. Accept its data processing addendum for the account, as Backblaze's terms describe, and keep a copy with the release record.
3. **Create a private bucket.** In B2, open Buckets, then Create a Bucket. Give it a unique name, for example `askrigor-offsite-` followed by a few random letters. Set Files in Bucket to **Private**. Set Object Lock to **Enable**. Note the bucket's S3 endpoint shown on the Buckets page, which looks like `s3.eu-central-003.backblazeb2.com`. The middle part, `eu-central-003`, is the region.
4. **Set the lock and the lifecycle rule.** In the bucket's Object Lock settings, set the default retention to **Governance** mode for **11 days**. Then open Lifecycle Settings, choose custom lifecycle rules, and add one rule for the whole bucket, with an empty file name prefix, that hides files **11** days after upload and deletes them **1** day after hiding. It covers the whole bucket so that anything a stolen upload key parks outside `daily/` expires too. Whether the console takes an empty prefix as the whole bucket is unconfirmed here; if it insists on a prefix, use `daily/`, make sure the key of step 5 is limited to `daily/`, and tell the operator. In the same rule, or a second one for the whole bucket, also cancel unfinished large-file (multipart) uploads 1 day after they start: B2's lifecycle rules call this `daysFromStartingToCancelingUnfinishedLargeFiles`. The server never starts one, but a stolen upload key could, and their parts cost storage without showing as files. Whether the console offers that setting is unconfirmed here; if it does not, tell the operator. These numbers are when a copy becomes due, not when it goes: Backblaze applies its rules in the background, in a daily run after the days have passed, and does not promise how soon. That is why the privacy sentence says "normally within 14 days" ([owner decision 508], 1c), and step 11 checks it. The lock ends when hiding is due, so it never holds a copy past its deletion. Do not change these numbers without first changing the privacy page.
5. **Create the upload-only key for the server.** Preferred: on the trusted computer, install Backblaze's command-line tool `b2`, sign in with the account's master application key (`b2 account authorize`), run `b2 key create --bucket YOUR-BUCKET-NAME --name-prefix daily/ askrigor-offsite-write writeFiles`, and check the new key with `b2 key list --long` while still signed in, against the list below. Only then sign out with `b2 account clear`, so the master key does not stay on the computer (once signed out, the key can no longer be inspected without signing in again). Check the syntax with `b2 key create --help`; older versions call it `b2 create-key`. It prints the keyID and applicationKey once. Keep them for step 8 and do not save them anywhere else. Fallback: in the web console, open Application Keys, choose Add a New Application Key, allow access to **this bucket only**, set the file name prefix to `daily/` if the form offers one (unconfirmed here), and choose **Write Only**, then check the key in the console's list of keys. Either way, the key's capabilities must pass this list before it goes on the server:
   - It must not have `deleteFiles`, `writeFileRetentions`, `writeFileLegalHolds` or `bypassGovernance`. With `deleteFiles` and `bypassGovernance`, a stolen key could destroy copies despite the lock. With `writeFileRetentions` or `writeFileLegalHolds`, it could keep copies locked long past the lifecycle rule, against the privacy wording.
   - It needs no `listFiles`, `readFiles`, `shareFiles`, nor any capability that changes keys or buckets.
   - The key's name prefix should read `daily/`, so a stolen key can write nowhere else in the bucket. If the console offers no such setting, use the command-line tool; if neither does, the whole-bucket rule of step 4 still removes what it writes elsewhere.
   - Which capabilities the console's Write Only preset includes is unconfirmed here. If it shows any of these, delete that key and use the command-line tool.
   - Whether B2 accepts uploads from a `writeFiles`-only key into an Object Lock bucket is also unconfirmed here. Install step 4 shows it: HTTP status 403 there means the key needs more.
6. **Create the read key for restores.** Add a second key named `askrigor-offsite-read`, for this bucket only, with **Read Only** access (the versions list needs its `listFiles` and `readFiles`, and showing each copy's lock needs `readFileRetentions`). Whether the console's Read Only preset includes `readFileRetentions` is unconfirmed here: check with `b2 key list --long`, and if it is missing, create the key with the command-line tool and `listFiles,readFiles,readFileRetentions`. The upload key of step 5 gets none of these. The read key never goes on the server.
7. **Make the age key pair, keeping the private half offline.** On a trusted computer with `age` installed, plug in a USB stick and run `age-keygen | age --passphrase --armor --output /media/YOU/STICK/askrigor-backup-identity.age`, with your own stick's path. It prints `Public key: age1...`: copy that line, which is the public half and goes to the server. It then asks twice for a passphrase: choose a long one. The private half exists only on the stick, locked by the passphrase, never on the laptop or the server. For a paper copy, run `age --decrypt /media/YOU/STICK/askrigor-backup-identity.age`, write or print the line starting `AGE-SECRET-KEY-1` on paper, keep the paper apart from the stick, and close the terminal. Without the stick or the paper, no copy can ever be opened. The same key also opens the server's secrets in every copy, so keep the stick and the paper as carefully as the server itself.
8. **Put the public key and the upload key on the server.** As root on the server, with a root-only umask so the files are created as root, mode 0600:
   - Run `sh -c 'umask 077; cat > /etc/askrigor/offsite-backup-recipient'`, paste the `age1...` public key, press Enter and then Ctrl-D.
   - Run `sh -c 'umask 077; cat > /etc/askrigor/offsite-backup-s3'`, paste the five lines below with your values, press Enter and then Ctrl-D. Pasting into `cat` keeps the key out of the shell history.
   - Check both with `stat -c '%U %a %n' /etc/askrigor/offsite-backup-recipient /etc/askrigor/offsite-backup-s3`, which should show `root 600` for each.

   ```text
   endpoint=https://s3.eu-central-003.backblazeb2.com
   region=eu-central-003
   bucket=YOUR-BUCKET-NAME
   access_key_id=THE-UPLOAD-KEY-KEYID
   secret_access_key=THE-UPLOAD-KEY-APPLICATIONKEY
   ```

9. **Approve the privacy wording, before any copy is made.** Approve the final words of the privacy-page sentence below, and the activation step's other changes. Your five choices of 12 December ([owner decision 508]) are already built in, so there is nothing else to choose. The operator publishes the approved sentence and the activation step's changes in the release that installs the copy, before install step 4 makes the first copy of production data.
10. **Do the first restore test** (below) as soon as the operator reports the first copy, and tell the operator when it passes. The timers start only after it passes.
11. **On day 15 after the first copy, list what is overdue.** Recreate the read key's file as in step 1 of the restore test, then run:

    ```bash
    ./restore-offsite-backup.sh versions ~/askrigor-offsite-read > versions.txt; echo "status $?"
    awk -v due="$(date -u -d '12 days ago' +%Y-%m-%dT%H:%M:%S)" 'NR > 1 && $4 != "hide-marker" && $3 < due' versions.txt
    awk -v late="$(date -u -d '14 days ago' +%Y-%m-%dT%H:%M:%S)" 'NR > 1 && $4 != "hide-marker" && $3 < late' versions.txt
    rm versions.txt ~/askrigor-offsite-read
    ```

    Status 0 or 3 means the whole listing was read (3: the bucket holds nothing); status 1 means it was not, and nothing below it counts. The first `awk` line prints every version uploaded more than 12 days ago (11 days to hiding and 1 to deletion), that is, every file due for deletion that Backblaze has not removed yet, the secrets files included; a hide marker alone holds no data and is left out. The first copy's files must be among those gone. The listing proves something only because step 4 of the first restore test has seen `versions` list that same copy. If a version is overdue, note how many days late and tell the operator: the privacy wording and the numbers in step 4 are checked against what Backblaze really does. The second `awk` line prints only the versions uploaded more than 14 days ago. Any line there means the privacy sentence's "normally within 14 days" did not hold for that file: tell the operator at once, and decide whether the wording or the numbers change.

### Rehearsal with invented data (operator, before the first copy)

Before any production data goes out, run the whole round trip with invented rows on a computer with this repository at the reviewed commit, Node 24, `age`, the `curl` the server and the trusted computer will use, and a throwaway PostgreSQL 17 superuser on 127.0.0.1 that has no database named `askrigor_living_evidence`: `ASKRIGOR_OFFSITE_BACKUP_PG_URL=postgres://USER:PASSWORD@127.0.0.1:PORT/postgres npx vitest run tests/offsite-backup.postgres.test.ts`. It migrates a fresh database, adds invented rows, makes invented stand-ins for the server's listed secret files, and runs the real backup and restore scripts with real PostgreSQL, `pg_dump`, `pg_restore`, `age`, `tar` and `curl` against a local stand-in for the bucket, unlocking the secrets file too. It must pass. The hosted PostgreSQL check runs the same test with its own tools on every push that touches these files; that does not replace this run on the computer and with the `curl` that will be used. It does not reach the storage provider: the provider's own behaviour (uploads with the `writeFiles`-only key, the lock, version listings) is first seen at install step 4 and in the first restore test.

### Installing at the release (operator)

1. Before installing, check that the rehearsal with invented data above has passed on the reviewed commit, that the release carries the owner's approved privacy sentence and the activation step's changes (owner step 9), that the owner has finished steps 1 to 8, that `/etc/askrigor/research-record-backup-issue-token` (the research-record export's Issues credential) is in place, and that the server has `age`, `curl` 7.87 or newer (`curl --version`; the uploads need 7.87 to sign and 7.71 for `--retry-all-errors`), `openssl` and `tar` (`apt-get install age` on Debian; Debian 12 ships curl 7.88.1, and `tar` is always installed). The script refuses an older curl. Check that the listed secret files of "What it does" are there, root-owned, not links and not too large (`stat -c '%U %G %a %F %s %n' /opt/askrigor/runtime.env /opt/askrigor/secrets/living-evidence-migrator-password /opt/askrigor/secrets/living-evidence-reader-password /opt/askrigor/secrets/evidence-gap-intake-password /opt/askrigor/secrets/research-access-password /opt/askrigor/secrets/research-review-password /opt/askrigor/secrets/research-error-log-maintainer-password`: it names any that is missing; `runtime.env` should show `root root 600 regular file`, the five Compose-mounted password files `root` with group 70's name and `440 regular file`, and the maintainer password file `root root 600 regular file`, and each a size of at most 1048576 bytes). If `ls -A /opt/askrigor/secrets/` lists another file, or `grep -ho '/opt/askrigor/secrets/[A-Za-z0-9._-]*\|/opt/askrigor/[A-Za-z0-9._-]*\.env' /opt/askrigor/compose.yaml /opt/askrigor/compose.living-evidence.yaml | sort -u` names a file that is neither one of the listed files nor one of the two `.env` files "What the copy does not hold" names, stop and tell the reviewer: the base `compose.yaml` lives only on the server, where the test cannot compare it, and the list changes only in a reviewed change. Check also that `/opt/askrigor/living-evidence-image.env`, which the unit loads, sets no variable starting `ASKRIGOR_OFFSITE_BACKUP_TEST_` (those exist for the tests only). The release record names the reviewed commit. The maintainer provisioning in #556 must be released before this backup is installed; COUNT in the messages below is the number of files in the reviewed script list.
2. Install `offsite-backup.sh` and `monitor-offsite-backup.sh` from this directory in `/opt/askrigor/living-evidence/` (root-owned, mode 0755), and record their SHA-256. `restore-offsite-backup.sh` belongs on the owner's trusted computer, not on the server: record its SHA-256 at the reviewed commit too (`git show COMMIT:infra/living-evidence-production/restore-offsite-backup.sh | sha256sum`), for the owner's check in step 1 of the restore test.
3. Install `askrigor-offsite-backup.service`, `askrigor-offsite-backup.timer`, `askrigor-offsite-backup-freshness.service`, `askrigor-offsite-backup-freshness.timer` and `askrigor-offsite-backup-alert.service` from `deploy/systemd/` in `/etc/systemd/system/`, then run `systemctl daemon-reload`. Do not enable anything yet.
4. Run `systemctl start askrigor-offsite-backup.service`. Check `journalctl -u askrigor-offsite-backup.service -n 20`, which should end with `Off-server locked copy RUN uploaded: 1 database file(s) of N bytes, the server's secrets (COUNT files) and the manifest.`, and `cat /var/lib/askrigor-offsite-backup/last-manifest.txt`. If it ends instead with `the server's secrets were NOT copied` (status 4), the database copy was uploaded but the secrets were not, and the line says why. A reason naming one of the server's secret files means that file is missing, a link, not a regular file, not owned by root, unreadable or larger than 1,048,576 bytes: fix the file (the list changes only in a reviewed change), then run the service again, so the RUN given to the owner holds the secrets. HTTP status 403 means the key, its bucket restriction, its name prefix (it must be exactly `daily/`) or the endpoint is wrong, or the `writeFiles`-only key is not enough (owner step 5), or the server's clock is more than about 15 minutes off (check with `timedatectl`). If the run also printed a size or free-space warning, the copy was uploaded, the unit ends with status 3 this once (4 if the secrets were not copied either) and the alert files an issue for the warning: deal with the warning before step 5. Give the owner the RUN name for the first restore test, and the database's size for its memory, from `docker compose --project-name askrigor --file /opt/askrigor/compose.yaml --file /opt/askrigor/compose.living-evidence.yaml exec -T living-evidence-postgres sh -c 'PGPASSWORD=$(tr -d "\r\n" < "$POSTGRES_PASSWORD_FILE") psql -XqAt -h 127.0.0.1 -U "$POSTGRES_USER" -d askrigor_living_evidence -c "SELECT pg_size_pretty(pg_database_size(current_database()))"'`, which connects as the backup does.
5. Wait until the owner's restore test has passed. Then, just before enabling, run `systemctl start askrigor-offsite-backup.service` once more and check that it ends with `uploaded`. Without this fresh copy, the first hourly freshness check could find only the step-4 copy, more than 27 hours old, and file a false alarm. Then run `systemctl enable --now askrigor-offsite-backup.timer askrigor-offsite-backup-freshness.timer` and check both with `systemctl list-timers 'askrigor-offsite-backup*'`. Record the script hashes, the first RUN, the restore's summary line and the timer state in the release record, never a key or endpoint.
6. To stop future copies, run `systemctl disable --now askrigor-offsite-backup.timer askrigor-offsite-backup-freshness.timer` and let a running copy finish. To cut the server off from the bucket, the owner deletes the upload key in B2. Copies already in the bucket, their secrets files included, are removed by the lifecycle rule after they are due (owner step 4). Object Lock keeps them for at least their 11 days unless the owner removes them with the account's master key ([owner decision 508], 5a: the lock is in Governance mode, so the master key can delete a locked copy early, and so could anyone who took over the storage account).

### Turning it on: the statements that change (owner and operator)

The copy makes the statements below untrue. Update them in the same change that publishes the approved privacy-page sentence, in the release that installs the copy, before install step 4 makes the first copy. `tests/offsite-backup.test.ts` fails if the privacy page or the privacy data map gains another such statement that is not quoted here.

- Privacy page, "Storage and retention": "AskRigor currently creates no automatic off-host backup of this database". The approved sentence below replaces it.
- Privacy data map, introduction on the public evidence-gap form: "There is no automatic off-host backup".
- Privacy data map, evidence-gap case storage: "The private VPS database has no automatic off-host backup".
- Data inventory, curated production living-evidence study audit: "No database port is published and no automatic off-host backup is added in this phase".
- Data inventory, private research dossier and research dossier on the public Atlas: "No automatic expiry and no off-host backup in this slice".
- Data inventory, Atlas news in shadow: "No automatic deletion and no off-host backup in this stage".
- Data inventory, connected research-use account and pending contribution proposal: "Pending rows have no automatic expiry in this slice and no automatic off-host backup".
- Privacy data map, erasing findings: "and the database has no automatic off-host backup to hold them".
- Privacy data map, shared questions and answers: the key `ASKRIGOR_SHARED_ANSWERS_KEY_BASE64URL` is "in `runtime.env` only, never printed". A locked copy of `runtime.env` now goes to the bucket each day, so say that too, for example "in `runtime.env` and its locked daily off-server copy only, never printed".
- Also: `docs/public-evidence-gap-intake.md` ("There is no automatic off-host backup of the intake database."), `docs/living-evidence-source-storage-policy.md` (host loss as a declared durability limitation), `docs/live-validation-v3.md` (its step 3 says `/opt/askrigor/runtime.env` "is never printed, copied, uploaded, hashed as content, or included in an evidence archive": still true of the live validation it describes, but the daily copy now sends the file locked, so name that exception), and in this runbook the research-record section's "Existing documentation does not establish an automatic encrypted off-host backup."

Statements about deleting data (added 29 December 2026 with the 20 tables that main had gained and the copy now holds: migrations 0052, 0069, 0079 to 0081, 0083 and 0087 to 0089). Each one below stays true of the live database. Once the copy runs, a deleted row also stays in the locked copies made before its deletion until those are removed, normally 12 to 14 days after their upload. Read each against the approved privacy-page sentence in the same change. Two are marked: their words name only the copy on the server, so they would understate how long deleted data can remain. `tests/offsite-backup.test.ts` fails if a sentence quoted here no longer stands in its document. It cannot find a deletion statement that is missing from this list: that takes a reading of the privacy page and the data map each time a table joins the copy. The tables sorted before 29 December 2026 have not had that reading.

- Privacy data map, where items sit: "Removing the home removes the additional places."
- Privacy data map, the reader's places of reports and glance rows: "Taking down or forgetting the report deletes its keys; withdrawing a glance row deletes its separate key."
- Privacy data map, AI declarations of places and tags: "its separate P override is erased with the publication texts or card forget", "is erased when its last non-erased, non-forgotten publication is gone" and "The sidecar is removed on card forget or publication text erasure."
- Privacy data map, reviewer-checked claim sources: "An erased publication deletes both tables' rows, even ended records, and cannot get another record." and "The dispute retention job deletes the private confirming details and empties the folded names 90 days after a record ends". Marked: "an existing research-record copy can therefore outlast the 90-day purge" names only the research-record copy. A locked copy made before the purge outlasts it too, so say for example "an existing research-record copy or locked off-server copy can therefore outlast the 90-day purge".
- Privacy data map, account answer preferences: "Clear deletes the live preferences row with a revision check; it does not clear check-back, logs, the research record, app copies or backups." and "general database backups may retain the row under their own expiry and restoration policy". Both already allow for a backup. "No new automatic backup, opt-in log or expiry." stays true of the feature itself. Privacy page: "Clearing removes the live preferences, not copies in those records, already received by your AI app or retained in a backup until it expires."
- Privacy data map, research requests (built off, its privacy notice not yet published): "unanswered offers expire after 90 days and are deleted on the next offer or submission anywhere" and "Account-page forget erases contributions, including their ownership keys, and the offer/count rows even if the directory is disabled; proposal removal cascades through discussion and votes." The notice published before the directory is enabled should say that the locked copies keep a forgotten contribution until they are removed.
- Privacy data map, Atlas Traditions metadata: "Erasing a finding’s wording removes its stored label set and comparison lines in the same database transaction".
- Marked: privacy data map, response minimization and security controls, on the research record: "ordinary backup rotation removes deleted copies after 14 days on a successful daily copy, with older copies retained until success if a copy fails". The privacy page says the same of the daily copy on the server: "After each successful copy it removes copies more than 14 days old, so a deleted step normally leaves those copies within 14 days; if a daily copy fails, older copies stay until one succeeds." and "After a step is deleted from the research record, daily copies can keep its original values for up to 14 days when daily copies succeed; a failed copy can extend that time." That rotation does not remove the locked off-server copies. The storage service does, normally within 14 days of each upload, with no promised limit. Say so beside each, for example "The locked off-server copy is separate: the storage service normally deletes each copy within 14 days of its upload."

Four statements stay true. The privacy data map's "AskRigor makes no automatic off-host backup of this directory" stays true: the shared-answers directory holds files outside PostgreSQL. Its row for Gemini's sign-in, "the table has no off-host backup", stays true as well: the copy leaves that table's data out ([owner decision 508], 4b). The dossier privacy marks' 24-hour window also stays true: the rows are excluded and are not brought back by a restore. So do the research requests' two 24-hour statements, "The spent receipt digest lasts 24 hours, pruned on later submits" and "expired count rows are removed on later offers or submits": both tables are excluded, and a restore brings back no row of either.

### The first restore test (on the owner's trusted computer)

This needs a Linux computer with Docker, `age` (the restore has run with real age only at earlier revisions of these scripts, on another computer, with age 1.1.1 and an identity without a passphrase; opening the passphrase-locked identity of owner step 7, and the paper steps below, have not been tried with any version of age), `curl` 7.87 or newer (curl 8.14 to 8.18 sign a `+` in a request's query as a space, curl issue 20543, fixed in 8.19.0: the script refuses such a request with those versions; an Amazon S3 version id or a listing's continuation marker can hold a `+`), `sha256sum`, `python3` (the script reads the bucket's listings with Python's own XML parser, standard library only), the read key, and the USB stick or paper copy. Space: the downloaded locked copy goes to the temporary directory (`$TMPDIR`, else `/tmp`), which needs free disk of at least the copy's size (the BYTES column of `versions`, at most 5,000,000,000 bytes); it is removed after the restore. The restored database lives in the container's memory: its `--tmpfs` `size=` must hold the database's size as the operator reported it (tables and indexes), plus about 2 GiB for the write-ahead log PostgreSQL keeps (1 GiB by default) and the temporary files of index builds, and `--memory` and `--memory-swap` must be `size=` plus about 2 GiB, because files in the container's tmpfs count against its memory limit. The computer needs that much free memory. These margins are estimates; the restore here has run only with small invented databases. It never runs on the server.

1. Copy `restore-offsite-backup.sh` from this directory at the reviewed commit to the computer, and check it: `sha256sum restore-offsite-backup.sh` must print the SHA-256 the release record gives for it (install step 2). Do not run a copy whose checksum differs. Run `sh -c 'umask 077; cat > "$HOME/askrigor-offsite-read"'`, paste the five lines in the format of owner step 8 with the read key's keyID and applicationKey, press Enter and then Ctrl-D.
2. Start a throwaway PostgreSQL 17.6 with no network, bounded memory and its data in memory: `docker run -d --name askrigor-restore --network none --memory 8g --memory-swap 8g --pids-limit 512 --security-opt no-new-privileges --tmpfs /var/lib/postgresql/data:rw,size=6g -e POSTGRES_PASSWORD="$(openssl rand -hex 16)" postgres:17.6-alpine@sha256:747d5ed1fdeeb124b880fbe3d7c6557d2c4064ae41d6b6297d417882effce4be`, with `--memory` and `size=` raised to fit the database (see the requirements above). A copy is untrusted input, and `pg_restore` runs whatever SQL it holds as the container's superuser: the script refuses a container that has a network and notes one without a memory limit. The container is disposable: after any failure, and when the check is done, remove it with `docker rm -f askrigor-restore` and start a new one for the next try; never reuse it or copy anything out of it. Repeat `docker exec askrigor-restore pg_isready -U postgres` until it says `accepting connections`, then run `docker exec askrigor-restore createdb -U postgres restore_check`.
3. List the complete copies with `./restore-offsite-backup.sh list ~/askrigor-offsite-read`. `list` and `versions` read every page of the bucket's listing. A listing read completely that holds nothing ends with status 3 and says so; a listing that could not be read (a refused or broken download, or a page that is not one complete document) ends with status 1 and a message, and never looks empty. Pick the RUN to test, normally the newest.
4. Check the route used after a break-in, and the lock, on that RUN. Run `./restore-offsite-backup.sh versions ~/askrigor-offsite-read RUN`. It must list that copy's three files, `askrigor_living_evidence.pgdump.age`, `manifest.txt` and `server-secrets.tar.age`, each in state `current`; note the version id listed for `manifest.txt` as MANIFEST_VERSION. If it lists nothing or stops with a message, stop here and tell the operator: until `versions` reads this bucket, neither the recovery after a break-in nor owner step 11's check on day 15 can be trusted. Then run `./restore-offsite-backup.sh retention ~/askrigor-offsite-read RUN`. It asks the bucket for the lock on each version of that copy's files and must show `GOVERNANCE` for all three, with a retain-until time about 11 days after the upload time beside it. This is the only check that the lock is really on: a missing lock stops it with a message, and HTTP status 403 means the read key lacks `readFileRetentions` (owner step 6). Stop and tell the operator in either case.
5. Restore the copy twice, and unlock the server's secrets twice: each once by name, and once through the route used after a break-in. Each run downloads its file, checks its size and SHA-256 against the manifest and unlocks it with the identity. The database goes straight into `pg_restore` in one transaction. The secrets go into a new directory that only you can open, inside a private directory that `mktemp -d` makes under `$XDG_RUNTIME_DIR`, else `/dev/shm`. On most Linux computers both are held in memory, but their pages can still be written to swap. You delete it after the check. With the stick plugged in, run these one at a time in one terminal, going on only when the one before ends with status 0 (`echo $?` prints `0`); the identity asks for its passphrase each time:

   ```bash
   ./restore-offsite-backup.sh restore ~/askrigor-offsite-read /media/YOU/STICK/askrigor-backup-identity.age RUN restore_check
   docker exec askrigor-restore dropdb -U postgres restore_check
   docker exec askrigor-restore createdb -U postgres restore_check
   ./restore-offsite-backup.sh restore-version --uploaded-before="$(date -u +%Y-%m-%dT%H:%M:%SZ)" ~/askrigor-offsite-read /media/YOU/STICK/askrigor-backup-identity.age RUN MANIFEST_VERSION restore_check
   secrets=$(mktemp -d "${XDG_RUNTIME_DIR:-/dev/shm}/askrigor-secrets.XXXXXXXX")
   ./restore-offsite-backup.sh restore-secrets ~/askrigor-offsite-read /media/YOU/STICK/askrigor-backup-identity.age RUN "$secrets/by-name"
   ./restore-offsite-backup.sh restore-secrets-version --uploaded-before="$(date -u +%Y-%m-%dT%H:%M:%SZ)" ~/askrigor-offsite-read /media/YOU/STICK/askrigor-backup-identity.age RUN MANIFEST_VERSION "$secrets/by-version"
   rm -r -- "$secrets"
   ```

   With the paper copy instead, put RUN and MANIFEST_VERSION into the second line of this block and paste it into a fresh terminal in the directory holding the script. It makes a new private directory under `$XDG_RUNTIME_DIR`, else `/dev/shm`, takes the `AGE-SECRET-KEY-1` line without showing it, writes it into a new file only you can read (refusing to overwrite one), runs both restores and both unlocks of the secrets with that file, and puts the secrets inside the same directory. It removes the directory when the block ends, after an error too. A kill, a crash or a closed terminal can skip that, so step 7 checks. If the directory is held in memory, a power cut removes it, though its pages may have reached swap.

   ```bash
   (
     set -euo pipefail; run=RUN; manifest_version=MANIFEST_VERSION
     umask 077
     dir=$(mktemp -d "${XDG_RUNTIME_DIR:-/dev/shm}/askrigor-identity.XXXXXXXX")
     trap 'rm -rf -- "$dir"' EXIT
     IFS= read -rs -p 'Type the AGE-SECRET-KEY-1 line from the paper, then Enter: ' key; echo
     (set -C; printf '%s\n' "$key" > "$dir/identity")
     unset key
     ./restore-offsite-backup.sh restore ~/askrigor-offsite-read "$dir/identity" "$run" restore_check
     docker exec askrigor-restore dropdb -U postgres restore_check
     docker exec askrigor-restore createdb -U postgres restore_check
     ./restore-offsite-backup.sh restore-version --uploaded-before="$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
       ~/askrigor-offsite-read "$dir/identity" "$run" "$manifest_version" restore_check
     ./restore-offsite-backup.sh restore-secrets ~/askrigor-offsite-read "$dir/identity" "$run" "$dir/secrets"
     ./restore-offsite-backup.sh restore-secrets-version --uploaded-before="$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
       ~/askrigor-offsite-read "$dir/identity" "$run" "$manifest_version" "$dir/secrets-by-version"
   )
   ```

   The script takes only an identity that is your own regular file, not a link, and refuses an unlocked one (the paper's line) that anyone else on the computer could read. A passphrase-locked identity may be readable by others, as files on a FAT-formatted stick usually are.
6. Each restore that passes prints `Restored copy RUN of askrigor_living_evidence into restore_check: N tables, latest migration M, and the 10 tables left out of the copy are empty.`, then the core tables' row counts from the manifest and from the restored copy side by side. Compare N and M with the release record. The script has already compared the restored copy with its manifest: the table count, the latest migration and which core tables exist must match, or it stops. Row counts are shown, not enforced, and any difference is named: a few rows written as the dump began explain a small one, and a large one is a reason to doubt the copy. A copy of a database that does not have all the left-out tables yet says instead which of them are not in it. If the script stops anywhere after it has started restoring, remove the container (`docker rm -f askrigor-restore`) and start a fresh one before any further try. The restore uses `--no-owner --no-privileges`, so it checks the data, not a production rebuild: rebuilding production also needs the database roles, table ownership and grants that the migrations create, which this copy does not carry. The script refuses a damaged copy, a manifest from another run, a manifest with any line the backup does not write (or one it writes once, repeated), a copy larger than its manifest says, a manifest that does not name exactly an acknowledged exclusion policy (the older nine, or the current ten), a non-empty or missing target, a `pg_restore` older than the `pg_dump` that made the copy, and a restored copy holding rows of a left-out table. For a nine-exclusion copy the script checks the original facts first, empties any held YouTube findings in the isolated database, and warns that the original locked snapshot can still contain these summaries. Add future exclusions only by appending a table to both scripts and registering the former policy length; arbitrary extra or missing names are refused.

   Each unlock of the secrets that passes prints `Unlocked the server's secrets from copy RUN into DIRECTORY: COUNT files, readable only by you.`, then the listed file names, each with its place on the server. Check that they are the files named in "What it does" above. The script never prints what is in them; do not open them for this test. `restore-secrets` then warns that if the server may have been broken into, these files may not be the owner's; `restore-secrets-version` with a time before the break-in avoids that. It writes the files only into that directory (mode 0700, each file 0600), and writes no unlocked copy anywhere else. The directory must be new or empty and yours, named without a trailing slash, in a directory that no one but you or root can change (so not straight in `/dev/shm` or `/tmp`). It refuses a damaged secrets file, a manifest that lists no secrets file or a different number of files, and an archive holding anything but exactly those listed regular files, each at most 1,048,576 bytes. On a refusal, a failed unlock or a stop such as Ctrl-C, it removes the files it wrote and the directory if it made it, and says "Nothing from it was kept."; if it cannot remove them, it says so and names the directory to delete. A kill or a crash skips that removal.
7. Remove the container with `docker rm -f askrigor-restore`, remove the read key's file with `rm ~/askrigor-offsite-read`, make sure no secrets directory is left (`ls "${XDG_RUNTIME_DIR:-/dev/shm}"`), unplug the stick, and tell the operator the result. Restoring into production is a separate reviewed procedure: like the research-record archive, a copy can hold rows deleted since it was made, so later deletions, consent and account ownership are reconciled first.

### After a real loss: before opening the rebuilt server (W385)

1. Fence the old server and keep the replacement inaccessible to the public. Restore into the no-network container as above; a successful restore makes a pending marker for the manifest's created time.
2. On that computer, before transferring the database, run `docker exec -i askrigor-restore psql -X -v ON_ERROR_STOP=1 -U postgres -d restore_check < reset-offsite-recovery.sql` (use the actual isolated database name). If an older copy lacks a required setting/table, stop and bring that isolated database to the reviewed schema first. A failure or interruption is not success; the reset is one transaction and refuses absent or completed markers. Never run it on a serving database. Do not reopen merely because restore succeeded.
3. Transfer only the reset copy and rebuild with reviewed roles/grants. Issue a new `ASKRIGOR_ATLAS_SESSION_KEY_BASE64URL` while preserving identity and participant secrets unless compromised. Replace the terms signing secret on both sides (`ASKRIGOR_AUTH0_TERMS_SECRET` / Auth0 Action `TERMS_SECRET`) so cleared one-time answer hashes cannot permit replay. Connector bearer tokens still expire on their own.
4. Set `ASKRIGOR_ATLAS_PARTICIPATION`, `ASKRIGOR_ATLAS_RESEARCH_REQUESTS`, `ASKRIGOR_ATLAS_RESEARCH_REQUESTS_PLUGIN`, `ASKRIGOR_PUBLIC_DOSSIERS` and `ASKRIGOR_EVIDENCE_GAP_INTAKE_ENABLED` all explicitly to `off`. Set `ASKRIGOR_RECOVERY_COPY_DATE` to that manifest's exact UTC created time (YYYY-MM-DDTHH:mm:ssZ).
5. With ingress still fenced, start the reviewed image and run its existing startup expiry sweeps once; inspect logs for failure, stop if any sweep failed. Compare rebuilt data and public projections before proceeding. Run `bash check-offsite-recovery.sh` on the rebuilt host, to check the running service's environment and the database marker; OPEN checks the specified settings and marker only; it is not authorization to open. The current Atlas report detail and health subgroup paths can still expose report text and names despite the five settings. A name written into a canonical finding can also return on the finding page and through Atlas lookup; participation off does not remove its wording. Keep ingress fenced until those paths are closed and checked, or turn off Atlas pages and separately withhold or reconcile affected findings in tool lookup. STAY CLOSED is always a stop. Keep the closed switches and notice in place; the owner decides any later opening.
6. This is not replay of deletions: data and agreements from the last hours can be back until the same person repeats the change. Saving starts off; nothing in this reset revokes accounts or deletes saved research. The check also refuses a configured application DSN or schema that does not point to the standard restored Compose database, without printing credentials. It cannot check the fence, key rotation, expiry or every public path.

### After a suspected break-in on the server

1. The owner deletes the server's upload key in B2 at once, so nothing more can be added with it. Treat everything uploaded since the break-in may have started as forged.
2. Never use `list` or `latest` now. They show current versions, which an intruder can hide, replace or fake.
3. Set up the trusted computer as for the restore test (steps 1 and 2). Run `./restore-offsite-backup.sh versions ~/askrigor-offsite-read`. It lists every version and hide marker under `daily/`, oldest upload first, with its run, file, upload time, state (`current`, `older` or `hide-marker`), version id and size. The intruder's uploads and hide markers come after the break-in.
4. Decide the earliest time the break-in may have started, in UTC, and when unsure take an earlier time. Pick a run from before it and note the version id of its `manifest.txt` (state `current` or `older`, never `hide-marker`). Run `./restore-offsite-backup.sh restore-version --uploaded-before=YYYY-MM-DDTHH:MM:SSZ ~/askrigor-offsite-read /media/YOU/STICK/askrigor-backup-identity.age RUN MANIFEST_VERSION restore_check`, with that time. `--uploaded-before` is required: the script uses the manifest version only if the bucket's own record of its upload time, to the fraction of a second, is earlier. This is what keeps out a manifest uploaded after the break-in, since a run's name proves nothing. The script also refuses a manifest version uploaded outside the 3 hours in which the server makes that run, with a margin of 15 minutes either side for the server's clock being off. The margin is a choice, not a limit Backblaze was checked to enforce: it narrows what is accepted, and it cannot show that a version came from the server. Further out, the message gives the difference in minutes; pass `--clock-difference=MINUTES` only if you know the server's clock was that far off when it made the run. It then takes the oldest version of the copy whose size and SHA-256 match that manifest, whatever that version's upload time, ignoring hide markers and versions that do not match: the SHA-256 in the manifest already pins the copy's bytes, so the copy's own upload time is not checked. To take the server's secrets from the same run, first make a private directory with `secrets=$(mktemp -d "${XDG_RUNTIME_DIR:-/dev/shm}/askrigor-secrets.XXXXXXXX")`, then run `./restore-offsite-backup.sh restore-secrets-version --uploaded-before=YYYY-MM-DDTHH:MM:SSZ ~/askrigor-offsite-read /media/YOU/STICK/askrigor-backup-identity.age RUN MANIFEST_VERSION "$secrets/run"`, with the same time and manifest version. It makes the same checks on the manifest version, with the same refusals, and takes the oldest version of `server-secrets.tar.age` whose size and SHA-256 match that manifest. It unlocks it into that new directory, readable only by you (held in memory on most Linux computers, as in step 5 of the restore test), and prints the file names, never their contents. A run whose secrets were not copied has no secrets file: pick another run from before the break-in.
5. A copy is untrusted input: whoever held the server could also lock a fake copy with the public key. Restore only into the throwaway container with no network, and check the data there before anything goes to a rebuilt server. The comparison with the manifest's table count, migration and row counts is only as good as the manifest version chosen in step 4: a manifest the intruder wrote would describe the intruder's copy. The same holds for the secrets file: the secrets unlocked in step 4 are only as trustworthy as that manifest version.
6. Act within the run's 11 days: after them Object Lock no longer protects it, and the lifecycle rule hides and then deletes it. With the master key, the owner can lengthen one version's lock to keep it longer, but that keeps data longer than the privacy page says and needs its own decision.
7. Rebuild the server, create a new upload key (owner step 5) and put it on the new server. Its first copy starts a new run.
8. On the rebuilt server, issue every secret that can be issued again anew: the database passwords, and every key in `runtime.env` except the two below, including keys that an outside service issued (make a new one at that service and withdraw the old one there). Take only the two that cannot be issued again from the secrets unlocked in step 4: the identity-HMAC secret `ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL`, without which no restored account matches a sign-in, and the evidence-gap narrative key `ASKRIGOR_EVIDENCE_GAP_ENCRYPTION_KEY_BASE64URL` with its key ID `ASKRIGOR_EVIDENCE_GAP_ENCRYPTION_KEY_ID`, without which no narrative opens. Whoever broke in may know those two; the copy does not change that. One more key costs something to issue again: a new Atlas participant secret (`ASKRIGOR_ATLAS_PARTICIPANT_SECRET_BASE64URL`) detaches everyone from their votes and comments, as the Atlas section above says. Never copy the old `runtime.env` across whole. When done, delete the secrets directory of step 4 (`rm -r -- "$secrets"` in the same terminal, or the `askrigor-secrets.` directory that `ls "${XDG_RUNTIME_DIR:-/dev/shm}"` shows).

### Privacy page wording for the owner to approve

The public privacy page is unchanged until the owner approves the final words. It currently says "AskRigor currently creates no automatic off-host backup of this database", which stays true until the first copy is made, and the privacy data map says the same. Proposed sentence ([owner decision 508]: "normally within 14 days", 1c; Backblaze in the EU, 2a; the server's keys go too, 3c; Gemini's sign-in links stay out, 4b). It is a proposal: the owner approves the final words in owner step 9.

> PROPOSED, NOT YET APPROVED: Each day, AskRigor's server sends a locked (encrypted) copy of its database, without the error log or the records of Google Gemini connections, to Backblaze in the EU, which normally deletes each copy within 14 days. With it goes a locked copy of the server's own keys and passwords, so that AskRigor can be rebuilt if its server is lost. Only AskRigor's owner holds the key that opens these copies. Something deleted from AskRigor can normally remain in them for up to 14 days after its deletion.

Why each part stays true. "Normally" is there because Backblaze applies its deletion rule on its own schedule and does not promise when: as built, each copy is locked for 11 days, due to be hidden then, and due for deletion one day later, which leaves two days for Backblaze's background run. Owner step 11 checks this once, on day 15, for the first copies: a sample, not a watch on every copy. Something deleted is only in copies whose snapshot was taken before its deletion. Each of those is uploaded within its run's 3 hours and is due for deletion 12 days after its upload, so it is normally gone within 14 days of the deletion too. The owner deleting a copy early with the master key ([owner decision 508], 5a) only shortens this. "The error log" is the page's own name for the log it describes under "Operational metadata", and "the records of Google Gemini connections" are what its section "Connecting Google Gemini" says AskRigor keeps, so that section's "Expired records are deleted within an hour" stays true; the copy also leaves out the other two logs listed above, which the page does not describe. The second sentence is there because of [owner decision 508], 3c: the page elsewhere speaks of a "server-held" secret and key, and a reader may want to know that a locked copy of them now leaves the server. Place the sentence where it covers the whole database, for example under "Storage and retention", and replace the evidence-gap sentence quoted above with it or with a pointer to it. It also covers the retention promises the copies lengthen: the 7-day call record, the 90-day dispute messages, deleted research-record steps, withdrawn evidence-gap cases and deleted findings cards. Publish the wording, with its effective date, before install step 4 makes the first copy, and without the words "PROPOSED, NOT YET APPROVED".

## Owner-requested Atlas dossiers (migration 0068)

For the next regular release, apply the migration and provision the access
role before changing the setting. The new owner table starts empty. Only
the operator can designate an account in research_dossier_owner_accounts.
Resolve the full key on the host from the authenticated owner's own record,
cross-check the signed-in developer reviewer, and verify exactly one intended
account. Never put a key in a commit or a log. The API has no enrollment
action for this table.

Use ASKRIGOR_PUBLIC_DOSSIERS=owner. The value enabled is the separate
contributor-notice route. Verify the notice table remains empty, ordinary
accounts keep their private workflow, a background save creates no public
copy and a mismatched or outdated version fails. Use manage_research_access
with inspect_own_dossier before publish_own_dossier on the exact selected
version. Check the returned public URL, supervisor label and topic from a
signed-out client. A hold is a separate result. For an older record lacking
sizes or declarations, prepare a new checked revision before publication.

Rollback by restoring the previous setting and restarting the service. Verify
dossier routes are closed. The earlier image ignores the additive entry
points. Leave saved research intact. Remove a designation if consent ends.

### Atlas placement migration 0052

The existing `atlas_placements` relation remains the source of home placements. `atlas_also_in` holds up to two
secondary rows per home in slots 1 and 2. `atlas_placements_with_also_in` exposes `item_number`, `category_key`,
`subcategory_key`, `placed_at` and `also_in`. The default SELECT privileges let `askrigor_reader` read both
`atlas_also_in` and `atlas_placements_with_also_in`. The review role keeps the two legacy functions and gains
`set_atlas_placements_with_also_in(jsonb, timestamptz)` and `inspect_atlas_placements_with_also_in()`. The access role
and PUBLIC receive neither.

After running `migrate`, re-run `/usr/local/bin/provision-research-review-role` before the new image serves.
`PostgresAtlasPlacementStore` always calls those two new functions. Until the script grants EXECUTE to the review
role, `place_items` and `list_unplaced` fail with “permission denied”.

Stage B2 can check the new columns and grants with the release kit's migration checks. In the acceptance database,
the same checks use the actual role provisioning and exercise the old and new functions against the upgraded schema.

An image-only rollback keeps every home and secondary row. The previous image reads the home table and uses the
old review functions. Its public category tree shows the existing paths it recognizes. Secondary places and homes
in newly added categories become visible again with the new reader pages. The attachment follows the home row's
lifetime even during rollback, and the home's new place takes precedence if an old writer moves it to an existing
secondary place.

### Stored YouTube input fingerprints (W137, draft)
Deploy the reviewed writer before cleaning any historical rows. Do not run this
command as a schema migration. With the reviewed image and existing root-only
environment files, inherit only the existing identity secret into the one-shot
migrator container (do not pass the value as an argument):
```sh
export ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL="$(sed -n 's/^ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL=//p' /opt/askrigor/runtime.env)"
docker compose --project-name askrigor --file /opt/askrigor/compose.yaml \
  --file /opt/askrigor/compose.living-evidence.yaml run --rm --no-deps \
  -e ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL --entrypoint node living-evidence-admin \
  apps/research-mcp/dist/research-input-cleanup-cli.js
unset ASKRIGOR_RESEARCH_IDENTITY_SECRET_BASE64URL
```
The command prints counts only. If interrupted, run it again; a second complete
run must report zero changed steps/logs and zero removed results. Never enable
a restored account until the same command has successfully cleaned its recovery
database and current ownership, preferences and erasures have been reconciled.
The restore script invokes that command with the separate database name. The
existing daily export rotation is unchanged (14 UTC backup days while daily
exports succeed; failure can extend that time). Do not delete older archives
early. Rollback dumps, database WAL/snapshots and already downloaded files are
not erased by rewriting these rows. Changing the identity secret also changes
account derivation and new input fingerprints; existing fingerprints cannot be
re-keyed.
