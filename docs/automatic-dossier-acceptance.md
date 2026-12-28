# Verify automatic Atlas publication before release

This is a release checklist for #477. A successful migration, a private dossier or a public findings card cannot establish that readers can find a complete dossier.

**Draft database compatibility.** Migrations 0073, 0074, 0076 and 0077 changed in place before release.
A database that applied an earlier draft of any changed file cannot upgrade in place.
Use a fresh disposable database for verification. Preserve existing data and migration
digests. An installation already using a draft needs a separately reviewed migration.

## Before enabling

Check the owner's standing permission before applying 0073 or adding a designation.
Migration 0073 enrolls eligible designated accounts automatically. A later designation
also enrolls an eligible account, including one with a contributor grant. An earlier
choice of off stays off. This also applies when the system recorded off because
saving stopped, the plan changed or access was interrupted, even if the person never
chose off. Restoring eligibility or adding a designation leaves that record off.
A pause alone gives no permission and does not open the sharing section outside automatic mode. In automatic mode, qualifying new research can then appear
without a save request, including routine results and findings of no effect. Check
that the copy carries the unreviewed label until someone reviews it.

Removing a designation while the owner grant is active withdraws that permission.
It erases unaccepted automatic copies, including held ones.

Withdrawal leaves the status and private version link of an explicitly published
dossier copy unchanged. Check both orders under one public number. A held explicit
revision stays held when the earlier automatic copy is removed. If an unaccepted
automatic revision replaced an accepted explicit copy, removing that revision
leaves no public page or visible history. The accepted copy stays superseded.
Withdrawal never republishes an older version.

Check the paired findings separately. Withdrawal by an eligible account removes
all its publication jobs, including jobs for explicitly published versions.
Unreviewed or held paired findings are withdrawn unless they have a separate
owner decision or were shown by owner action. An accepted finding keeps its
own decision. A pending card can no longer be linked by the cancelled job.
The dossier can therefore remain visible after its paired findings disappear.

Accepted automatic copies can remain public without their private version links. Verify those effects on
test data. Keep the designation in place for a temporary rollback.

1. Record the revision, previous settings, approved release window, and rollback image. Apply the forward migrations through 0077, including the exact-version owner actions in 0068. Provision both research roles. Verify the restricted reader view and that neither the reader nor anonymous sessions can list permissions, private versions, jobs or account history.
2. Verify the designated owner through the existing operator-only designation procedure. An ordinary developer flag is insufficient. Do not enable a generic v6 public notice. Keep existing records private. For other contributors, show the optional v7 supplement in account settings. Only a new, explicit agreement authorizes future dossiers. A planning preference or overall privacy setting cannot supply consent.
3. Confirm private saving, the findings library, its review inbox, the signed-out Atlas origin, the privacy reader and the existing conflict check are functioning under the approved operating policy. A disabled reader is a failed precondition. Do not enable a paid service for this check. Do not substitute a client assertion for required independent readings.
4. Use the approved release configuration. Private saving needs `ASKRIGOR_RESEARCH_DOSSIERS=enabled`, the existing reading uses `ASKRIGOR_DOSSIER_PRIVACY_READING=on`, and prospective publication uses `ASKRIGOR_PUBLIC_DOSSIERS=automatic`. Separately verify the existing `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS` policy. Safety claims still wait for checks. Inspect the held copies in `list_dossiers` with reason `safety_review_pending` during the existing quick-answer test. Check the whole card, including every claim if the signed positions are absent. If the card is missing, wait for exact late-card reconciliation or a corrected submission. Leave failures held. After a pass use the ordinary reviewed show action without claiming supervisor acceptance. The worker then verifies the page and submits the paired findings to their own checks. A dedicated `ASKRIGOR_BLIND_EVALUATION=enabled` process must have no Atlas access. Never run the following public test on a blind process.
5. Confirm the explicit owner review path still names the exact version and digest. Only a real review can earn that label. Reconcile earlier requested owner work on that separate path. Do not bulk-enable earlier private dossiers.

## From the research client to the reader

ChatGPT, Claude and the runner use the same research tools. Verify that registration precedes evidence collection, planning returns the correct dossier request, and the first passing finalization carries the research and its signed receipts. A one-fact lookup is outside this workflow. Gemini's read-only check cannot publish. Keep the answer gate independent of the archive status.

Start one new conversation under the designated account and a different conversation under an ordinary, independently consenting account. Confirm the topics are fresh at test time. Example prompts, to be replaced if previously researched, are

- “Does putting a lid on a saucepan reduce energy use by the same amount during heating and simmering? Compare measurements on different cooktops and explain any exceptions.”
- “How much electricity can line drying laundry save compared with vented, condenser and heat-pump dryers? Compare the measurements per load and per kilogram, including differences in moisture left after spinning.”

The second question is designed to test a familiar conclusion. Record the strong ordinary baseline and whether the comparison genuinely saves substantial retrieval or verification work. Never force a positive judgment. If it does not qualify, keep the result and use another fresh question.

Finish normally. Close each research chat. Do not issue a save, owner review or manual publisher command. Record the dossier and findings statuses independently. Recheck the account page after completion. The latest ten current-grant attempts are private to each signed-in account.

For each account, record the deployment revision, client, UTC time, question, resulting public URLs, displayed versions and actual review labels. Do not record account keys, conversation IDs, raw inputs, private receipts or provider text. From a clean session with no authorization header or cookies, open each page, then search by a natural term and an alias. Follow the topic to the full write-up and associated findings. Compare source identifiers, depth of reading, searches, exclusions, group and outcome sizes, results, uncertainty, disagreements, negative findings and unresolved leads against the checked research. Verify that the summary has not replaced the full dossier. No automatic run may be credited with supervisor review.

Start another permitted research question related to each topic. Record which prior source or comparison was located and reused, what was rechecked and what work it saved. A lookup result alone is insufficient. Leave #477 open until both examples have this evidence.

## Failure and recovery checks

| Exercise | Required observation |
| --- | --- |
| v6 only, paid private, saving disabled, personal material, or a blind run | No unauthorized public copy, finding, search result or cache entry. A v6 account can still contribute eligible standalone cards. Blind runs also have no Atlas reads or writes. |
| Missing dossier, missing sample size or unverified source | A specific repair request while receipts are available. No public card discloses held research. A rejected privacy input must never be persisted to make retry easier. |
| Incorrect privacy refusal | Correct the flagged field or reading using the original evidence and recheck. Retry only the corrected authorized version. |
| Important conflict, named person, or safety check | Existing review requirements remain in force. A review change must invalidate earlier confirmation and trigger the appropriate checks. |
| Timeout before or after the public write, lost lease or worker restart | Recover the committed version without duplicate pages. A late checked card cannot silently count as a verified cardless run: when its queue acknowledgement is lost, the server must match its exact previously prepared record/receipt/thread and bind an immutable successor, before normal admission. |
| Duplicate and corrected version | Repeat the same evidence and confirm the same D number. Change the evidence and confirm the same number with the new version. Check direct, topic, search and cached views. Independent moderation decisions survive. |
| Withdrawal during a lease and after display | Check public copies, paired findings, topic labels, search, snippets and caches while signed out. No pending write may restore the withdrawn version. An independently accepted copy may remain detached under the existing terms. |

The worker reports stage counts and oldest age through `dossier_publication_job_status()`. Alerts use the event `dossier_publication` and contain only a category, count and age. Investigate a missing dossier during the same run. Check reader availability, review holds and the site for stalled publication or a missing page. Never clear a hold to suppress a warning.

## Recovery before the database accepts a version

A timeout or transport error gets one retry in the active automatic run. Check that a disabled reader, denied budget or privacy refusal stops without a repeated reading. Disconnect after a successful private append but before its response. The retry must use the identical version, payload and request key. Stop the process after the commit and verify that another worker recovers the same job.

In a synthetic test, submit a final bare PubMed or DOI link in a finding or value explanation. A matching study and signed reading may let the server replace the link with its source identifier. Verify the independent privacy check sees the corrected content. Repeat with a private query string and a search hit lacking a reading. Neither may be saved. For any other refusal, keep rejected text out of storage and correct the specific field with the original receipts. No durable retry can reconstruct a dossier that was never supplied or was unsafe to store. For a checked card, test a crash after the card commits but before confirmation: the pending dossier must retain only server-derived hashes and the existing signed safety positions, keep the pending copy held and schedule exact reconciliation. The worker must refuse a different receipt, a mismatched normalized record, an ambiguous or moderated card or a stale lease/grant. No fresh card is manufactured. The bounded, marker-only card scan runs in the server job with ordinary retry backoff; an incomplete scan cannot authorize a match. If the card was never committed, prepared metadata was never captured, or an old deduplicated card did not record the new receipt, the server cannot identify the exact committed card; the repair remains held.

When an authorized dossier is missing a field, check the repair instruction separately from the answer. The strict runner can use at most one remaining correction round after delivering the answer, with a 90-second deadline. Check that it preserves the original answer and research target. A failed attempt must leave the answer usable. A client that ignores the request will leave the missing-dossier alert unresolved.

Warm the registration search cache in a second process. Withdraw an unreviewed contribution from the first process, including after disabling and restoring saving. Check both search and new research suggestions immediately. No old suggestion may reappear during a reader outage.

## Rollback

Stop new automatic starts by returning the switch to its prior value and restarting the affected services. The `owner` setting keeps the explicit review path and existing displayed dossiers. Check that earlier verified links and withdrawal still work on the account page after rollback, after a plan change and with saving off. Confirm that the removal form cannot enable publication. Turn public dossiers off to remove the dossier pages from service if necessary. Retain the migrations, consent history, withdrawals and retry state. Check pending work before resuming. For a privacy incident also withdraw the affected records through review, invalidate cached responses and check both cards and dossiers anonymously. Disabling future automation alone does not withdraw published material.

### Full report acceptance (required in the same release)

For every qualifying automatic publication the researching client sends a complete public report in the finalization call, with summary, methods, checks, interpretation, limitations, references and next steps when applicable. The checked receipt binds the exact bundle. A missing or altered report requests repair without blocking the answer; no partial dossier is published. For public aggregate NCHS mortality results include all exact dataset declarations, archive and layout references, filters, denominators, counts, reproduction steps and the exact script matching the declared SHA-256, if a script hash was supplied. A standalone dataset report must be descriptive and explicitly caller-computed; the data/calculation are not independently verified by AskRigor. The source-family adapter is intentionally limited to public NCHS mortality, and the report is bounded to 48 KB, not an unrestricted uploaded file.

Local regression: `tests/research-dossier-publication.test.ts` exercises a registered prospective dataset-only save, actual anonymous HTTP page/listing/search readback and a worker finishing only after complete content. It also refuses missing, modified, private and script-incomplete submissions. `tests/research-finalization-gate.test.ts` verifies the exact report and dataset digests in the actual finalization receipt. `tests/dossier-report-projection.postgres.test.ts` exercises migration 0091 on fresh PostgreSQL. Existing automatic MCP tests check report-missing repair and ordinary notice exclusion.

Release acceptance: use a new consented public investigation from the actual connected client, with safe invented demonstration data clearly labeled as synthetic or a preapproved public aggregate. Verify the exact report by an anonymous reader after the worker finishes, then withdraw an unaccepted test publication and verify the withdrawal. If no approved live test is available, report that blocked rather than claiming production verification. Do not expose raw personal data or spend research credits without approval.
