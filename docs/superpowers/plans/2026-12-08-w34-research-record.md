# W34 · Saving research steps for the person who ran them

On 2 December the owner asked to be able to reconstruct research and start later work from it. On 8 December he reported losing work and made saving steps the first priority. This draft stacks on W33. It covers collection and private readback. It does not require refreshing an app.

## What a person can recover

Save both halves of a finished MCP tool call, including errors and full-text reads, after removing known sign-in values. PostgreSQL holds the account's steps in ordinary backed-up tables. Store each identical result only once per account. Do not discard another day's steps because an account is busy. Import surviving W33 rows for eligible accounts once. Release schema locks before the data import. Commit each batch with its cursor so interruption never requires replaying an already committed page. The import preserves private content even when an old receipt key is unavailable. The existing matching signing key can recover historical receipt bindings. W33 did not retain conversation hints. Preserve the fact that an old row was cut. A prior call that neither record captured cannot be reconstructed. A download is one plain-text attachment for a new chat. It starts with the question and a chronological reading of the steps, notes and sources, then carries the complete JSON data. Both sections follow the same snapshot of ordered step IDs; each pass fetches the payloads in small account-scoped batches. A deletion during the download aborts the file; slow clients do not hold a database transaction open.

An active dev account starts on and other accounts start off. The person's saved choice wins. Turning off pauses new steps. An ordinary account's revocation deletes its saved record only after a warning, a download offer and explicit confirmation. A status change without confirmation preserves the record. A developer account that leaves active status retains its existing record until the person explicitly confirms deletion on Atlas. Deleting just one research leaves other researches alone. The private Atlas account page shows 25 initially closed steps per page, so a 150-step research takes six pages. It offers a file for each research, a whole-record download that includes every shared or ungrouped step once in time and step-ID order, and dated counts of incomplete or missing writes. The maintainer can inspect an exact account in a terminal. Everyone else's default is an open decision for the owner.

An eligible finished call reports whether its step was kept. A registration reports the account's recording status. A failed or uncertain write must leave a visible warning, including when PostgreSQL cannot confirm it in time. The tool's normal answer still reaches the caller. Gemini’s acknowledgement says whether this call supplied a note. Its next catalog refresh can advertise notes.

### Parent account lifetime

The three record tables reference `research_use_accounts` with `ON DELETE CASCADE`. An audit of the application, repository SQL, migrations and deployed role scripts found no runtime path that deletes or truncates that parent. Revocation updates the existing row’s status. Atlas erasure deletes authorized child data. Direct parent deletes in the repository clean up synthetic accounts in disposable PostgreSQL acceptance databases. The PostgreSQL gate checks that the research-access login has neither DELETE nor TRUNCATE on the parent. An administrator deliberately deleting a parent row would still cause the documented cascade.

## Which steps belong together

Use verified receipts to connect a final check with the recorded calls they identify. A plain-answer registration can start a research. On a recording account, ChatGPT and Claude receive a signed ID for that individual registration event. Identical answers registered in the same second can share a plain-answer receipt, so their continuation IDs use separate event identifiers. Returning it in `later_inputs.research_id` identifies the research even across chats. The ID has no time expiry and is not a login credential. Verification uses the same configured signing key. If that key changes, an older ID no longer verifies. An import can preserve bindings that the earlier log actually contained; an ID first introduced by this draft cannot recover missing historical membership. A missing or unusable ID never blocks the tool call. An exact conversation hint, when present, lets later work follow the registration in that conversation. Keep only an account-bound keyed digest of the hint. A question's words, access token, account, route or nearness in time cannot identify a conversation.

Signed registration and certain Atlas, YouTube discovery, coverage and passed-final receipts carry a research target. The usual PubMed, Europe PMC and trials searches, paper reads and method audits do not carry that binding. A paper receipt can still connect to a later final check that verifies it. That adds a membership and preserves the source in its original research and download. Deleting the later research keeps the shared source. An interrupted call without a verified binding or a trusted hint stays ungrouped. Each registration appears as a dated divider in the ungrouped timeline. A divider describes time and gives the person context; it makes no claim that a nearby call belongs to that question.

OpenAI documents the optional tool-call key `openai/session` as a conversation ID. Claude Code HTTP captures show a tool-use identifier and progress tokens that change between calls. Gemini CLI constructs a progress token for each call. Neither value is a conversation link. Gemini can still supply AskRigor’s own signed research-run handle on the supported final-check path. There was no private production capture and there is no verified stable hint for Claude or Gemini's consumer web apps. Ambiguous calls remain readable under Ungrouped steps.

- [ChatGPT client metadata](https://developers.openai.com/plugins/reference)
- [Claude Code HTTP wire observations](https://github.com/anthropics/claude-code/issues/41836)
- [Gemini CLI MCP client](https://github.com/google-gemini/gemini-cli/blob/main/packages/core/src/tools/mcp-client.ts)

AskRigor sees what a research app sends to its tools. With recording on, ChatGPT and Claude can send a short optional note about a previous result, the next step and reason, or an external source and what it said. The app decides what to relay. AskRigor cannot independently retrieve its private reasoning, intervening chat text, browser pages or an unsubmitted answer. Gemini keeps voluntarily supplied notes now. Advertising them waits for its next catalog refresh. Its calls and results are eligible under the same account preference.

## Verification and release

Exercise the ordinary account default, saved choices, simultaneous chats, ambiguous calls, secret removal, full payloads, failed writes, inherited cuts, deletion, terminal and signed-in access, and PostgreSQL role permissions. Replay public synthetic data through the local database, including long reads, repeated results and varied calls. Report the uncompressed payload, actual stored bytes, and extrapolation at 2,000 calls per day. Relation and index space, backups and write-ahead logging must be distinguished from a payload-only measurement.

### Interrupted research acceptance

Run `node --import tsx scripts/reconstruct-research-record.mts DOWNLOADED_FILE` in the checkout to print the private reconstruction locally. The reader takes that attachment as its only research input. It reports the steps in time order with the recorded search terms, dates, counts, source material, relayed notes, explicit drafts and any visible cuts. It uses no model and makes no network requests. A draft can be recovered only when an app has sent its text. The download carries a count and checksum so a partial transfer or accidental change to the complete data is detectable. These check the exported steps; a call missed before storage still belongs in the account’s dated failure notices.

Compare a single interrupted research with its independent synthetic input, then repeat with two interleaved researches on one account. No final check may supply membership in either case. A missing step, missing note, substituted source result, missing supplied draft or undisclosed cut fails the acceptance.

### Interrupted requests

Track the original tool arguments and optional note as soon as the server can identify the caller. If the HTTP stream or the per-request MCP server closes early, save one step marked “reply did not reach the app.” Add the actual result to the saved step when the tool finishes. Give the whole request one event ID so a socket close, a late result and a retry of the write all refer to the same step. A late result may update a surviving step. Deleting the step prevents the late result from bringing it back. The download preserves both the delivery mark and the tool outcome. If the initial save failed, keep the dated missed-step notice. A late result cannot recreate an absent step because the person may have deleted it. The separate diagnostic log can have no copy of an interrupted call. An HTTP reply can also finish after the app silently stops waiting on an open connection. Only the app knows whether it used the reply.

### Signed-in calls during a database outage

Foreground MCP account reads and signed-in Atlas reads have a 1,500 ms limit for acquiring a connection, waiting for a query reply and executing a statement. This matches the Atlas reader. A local statement can be canceled by PostgreSQL, while the client deadline also covers a paused or unreachable server. A request can make several reads. On the public manifest the server can still return protocol information, explain that it could not check the account, and warn if it could not confirm the save. A guarded tool must establish access before starting research.

Mixed account stores reserve five connections for foreground reads and five for writes, within the existing limit of ten. Deletion, revocation and expiry use the write pool. Acquiring a connection still has a 1,500 ms limit. PostgreSQL allows a statement 60 seconds and the client allows 65 seconds for its reply, so PostgreSQL can cancel an overdue statement and send the outcome. The longer budget lets one transaction remove a research and its linked diagnostic copies together. It also keeps a large deletion from occupying the connections used to check sign-in. If the outcome cannot be confirmed, the account page directs the person to check what remains.

Record appends, diagnostic appends and missed-step notices use those same writers. Migration 0057 gives these three database operations a 200 ms limit on each lock wait. It leaves time for brief concurrent saves on one account, releases writers when an erasure holds that account's lock and lets another account save. The setting ends when the function returns. If an eligible record append times out, the caller sees the existing warning. If the notice also times out, the server journals it for the existing consent-checked replay.

### Deleting a diagnostic copy

For new calls, carry the same random call ID to the diagnostic log and the research record. For an older unlinked diagnostic call, stamp the row at import with a reserved ID derived from its original row number. Require that stamp when deleting, in case the unlogged table later reuses its numerical IDs. Delete the matching copy only when the underlying step is erased, so a step another research still holds survives. Keep a content-free marker until the original call's 30-day diagnostic window ends if a delayed diagnostic write could still arrive. Existing live rows from a writer that omitted the common ID cannot be matched by time, tool or content. Parallel chats can send identical calls, and the diagnostic log can cut their payloads. Warn at deletion about any diagnostic call that cannot be matched to a saved step, including a call for which a step was never saved. The separate diagnostic preference also preserves the timings, error codes and sign-in facts that the research record does not store.

### Local PostgreSQL replay

`npm run contributor-access:postgres-acceptance` runs a 150-call research through the restricted write role, using only synthetic identifiers and tracked public prose. It includes 98 search pages, 50 full-text reads (40 distinct, 24,000 to 47,400 characters), registration and a final check. There were 140 distinct results. The projection scales this particular mix by 2,000/150, rounded up to whole bytes.

| What was measured | 150 calls | Projection per 2,000 calls |
| --- | ---: | ---: |
| Arguments and results before deduplication or compression | 2,437,743 B | 32,503,240 B |
| After deduplication, before compression | 2,164,947 B | 28,865,960 B |
| Compressed stored payload | 1,256,501 B | 16,753,347 B |
| Growth of tables, indexes and TOAST, in allocated pages | 1,777,664 B | 23,702,187 B |

Physical growth includes the record's metadata and allocated database pages. It excludes WAL, backups and other database traffic. Research with PDFs, large images or unusually repetitive reads can have a different footprint. The release capacity decision should use free space and actual traffic.

The release operator checks free space for the database, write-ahead log and backups first, drains old writers, pauses the diagnostic sweeper, applies the migration with the configured dev account list, verifies migration counts, applies narrow role grants and checks backup and restore on a private scratch database. The owner approves accurate public privacy wording before release. A rollback to an older writer stops durable capture. Preserve the tables and verify deletions when returning to service.

### Scheduled recovery copy

The 28 November host audit found no scheduled PostgreSQL dump. Release kits make individual rollback dumps in /opt/askrigor/rollbacks; they establish no recurring schedule or retention period. Provider snapshots are unverified. Stage 1 supplies a daily root-only export of the three durable record tables, their identity sequence and the minimum parent account fields for an independent restore. All come from one database snapshot. It keeps 14 UTC days in /var/lib/askrigor-research-record-exports on the database host. This protects against some database mistakes. Recovery after losing that host requires a separate copy off-host. Restore privately into an empty, migrated database. The archive supplies inactive parent rows. Review any later erasures and separately re-establish account identity and access before reconnecting readers. Moving a copy off this disk is a later decision for the owner.

## Next stages

**Stage 2.** Let `askrigor_holds` show previously completed searches on the same question for this signed-in account, with dates, result counts and sources already read. Let a chat request pages of its own earlier steps by opaque record ID and bounded cursor. ChatGPT and Claude can use the existing account tool's later-inputs paging pattern. Gemini lacks that account tool and its regular catalog omits later inputs. For a reader available in all three apps, batch the smallest shared list change with the entries waiting for refresh. Reading an old record must respect deletions and the account boundary.

**Stage 3.** Use the owner's 453 3b layers on Atlas pages, with a short answer, expandable study results and source details. Design consent and review for any material offered to the public Atlas. Keep the originating account's private record private. Stage 1 copies no step to public Atlas.
