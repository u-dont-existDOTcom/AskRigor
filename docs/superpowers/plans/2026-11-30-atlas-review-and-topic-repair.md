# Atlas contribution review and publication topics

## Goal

Restore read-only review of saved proposals while keeping acceptance hash-bound and canonical promotion separate. Let an authorized Atlas reviewer change or clear a publication's display topic by P number. The edit preserves its visibility, review label and history, identifier, and evidence.

## Evidence and implementation

- The review-role statement budget is five seconds. Migration 0012 expands the pending proposal payloads for the related list and repeats the work for its count. On PostgreSQL 17.6, the original query timed out at five seconds against 6,000 synthetic pending proposals with 64 candidate identifiers apiece.
- Index the same canonical identity keys on the proposal table, keep exact identity intersection and pending/queued rules, and compute the related preview and count from one read. Keep the role's timeout and the existing acceptance and promotion gates.
- Store display topic metadata separately from submitted JSON and canonical F records. Use the existing owner review action surface and normal Atlas read paths. Preserve the kept-for-research boundary.
- Verify the old database failure and rerun that case after migration. Check the production-shaped restricted database roles locally. Exercise the Atlas review and reader routes with synthetic findings.

## Operation after release

Apply migrations before starting the repaired runtime and provision both existing database roles. The identity column
backfills existing proposals and builds its index in the migration transaction, so schedule the table lock as part of
the release. An earlier runtime can ignore both additions. Replaying the older migrations would restore the old review
query, so an application rollback does not run an older migration command.

Inspect or check the original proposal again before making any acceptance decision. Use the owner review action
`move_publication` with a single P number, `topicKey` and `topicLabel`. Omit both topic fields to restore its original
placement. Curated collections reserve their keys and determine membership separately. Moving a publication kept
for research does not add it to public topic listings. Where the person-claim privacy screen is active, a newly
filed topic can wait for a reading. The original topic and finding can continue to show while the prior reading
still attests to them. A move never releases topics held by the screen. The existing
`show_on_pages` action is a separate owner decision and preserves the review label.

## Delivery boundary

Draft pull request from main. Live deployment, research approval and publication decisions are separate. No case data belongs in this public repository.
