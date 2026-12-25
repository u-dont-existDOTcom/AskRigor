# Production release, 25 December 2026 (owner answer 571a: six reviewed drafts in one build: an empty search only counts when it holds, a fetched trial registration counts as read, faster deletion of large research records; migration 0082)

Status: **released.** The server has run `f5ad29883fa3803be2ac62c4c0e17851b30274f8` since 09:11 UTC on 25 December 2026.

## The owner's decisions

- **571a** (24 December 2026, about 14:02 UTC, typed by the owner in the chat of the session that runs this release): release the six drafts joined in #795 on 25 December, after 08:30 UTC, and close the drafts #751, #756 and #764, whose notes are in this build; their branches stay.
- **569b** (24 December 2026, about 07:14 UTC, same chat): #788 (parse5 8.1.1) goes first into this release.
- **549, 3a** (23 December 2026, 00:25 UTC, same chat): the Support page links the live lists of bug reports (#794).

## What the release carries

The server ran `b3b91cade39b014fc84df1253ffa35458f2a1aba` (24 December) before. #795, head `50e4230d4f93721979b0b749773daebf4d399aae`, was merged at 08:30:12 UTC; the merge has the same tree as the reviewed head. It carries:

- **#788:** parse5 8.1.1 in both packages.
- **#787:** repairs to the final check and the Atlas: an empty search that other receipts contradict proves nothing; a PubMed error or an unknown search field is not a zero result; accepted findings keep their kind and source rules; a re-check must match the stored searches and the proof of zero records; clearer wording for the kept-card note and the search heading; paper numbers in signed searches are screened only when a receipt confirms them.
- **#790:** migration 0082. Deleting a large private research record, and reading it, no longer depend on PostgreSQL's row estimates.
- **#744:** #718 (offline review of the Observatory), #727 (paging in the owner's review), #728 (corrected notes on how a source was read: fetched trial registrations, video moments), #730 (Apify source-fit notice, off), #735 (follow-ups on study-number checks, off) and #731 (credit rows on the owner's account page).
- **#794:** the Support page links the live public bug lists.
- **#773:** documentation: the trial of relevant instructions is recorded as off (owner answer 552a).

It also brings in the release records of 20 December (two) and 21 December, with their roadmap entry. Two sentences in the 20 December records have since been overtaken: the repair of "nothing found" that one of them calls a draft (#787) is part of this release, and #778, which the other calls merged but not deployed, has been live since 24 December, 08:28 UTC.

Two pages of askrigor.com change: `/support` and `/roadmap`. The tool lists, the plugin package and `/privacy` are unchanged. The roadmap entry of this record's pull request goes out with the next change of the site.

## Protocol bytes

Unchanged: HRP 20.6.57 (2026-12-17, `55e0611ebff9179d64257fdc05df7c21f4df47344b6d94b503032bdc40688a46`) and Universal 20.5.50 (2026-12-17, `c73727b6fc842f82638a6aa034e440f3ceceecc24f7375d4f55f36712981cfa5`), read back from the live server.

## Migrations

| Migration | SHA-256 |
| --- | --- |
| `0082_research_record_deletion_speed` | `f6b04b8f59eaa168b35f2e2768b757d85b71c51a602d24281cee333ec25174e0` |

It replaces the bodies of four functions and adds one index. It adds no table, no function and no grant. 0079 to 0081 belong to other drafts; the runner records each migration by its own name and hash.

## Rollback

Prepared before the release: a checkpoint of the settings, the selector and the Compose files, a database dump, and the earlier image under a rollback tag. This release stores nothing that the earlier image can't read or erase, so going back by hand stays possible. The rehearsal ran the earlier image and its own two acceptance scripts on the migrated database. No rollback was needed.

## Server

- **Image.** `askrigor-research:f5ad29883fa3803be2ac62c4c0e17851b30274f8`, ID `sha256:74b2efd26b2b12ea250b7b1541d9c3da492399e84f282053e597efffd7cb4be0`, built on the laptop from an exact `git archive` of the merge; the server holds the same ID. Before: `b3b91cade39b014fc84df1253ffa35458f2a1aba`, ID `sha256:bf81078b6c3c71314058268a885b14b60c0fd55a33d2db5e62f21d14814d4125`.
- **Rehearsal** on a throwaway PostgreSQL 17.6, on this merge, 08:32 to 09:03 UTC: 67 checks passed (clean run 18, faults put in on purpose 45, earlier image on the migrated database 2, acceptance scripts 2). A trial of the same steps on the reviewed head had passed at 07:54.
- **Order, all times UTC.** Read-only survey 09:06:52; copy to the server until 09:08:30; the two site pages 09:08:57 to 09:09:22; read-only trial run 09:09:37; release 09:10:20 to 09:11:54 (`RELEASE_OK`); checks after it until 09:12:45 (`STAGE_D_OK`).
- **Quiet window:** no research call in 5 minutes, no pending sign-in, no sign-in event in 10 minutes, counted again right before the switch.
- **Promotion timer:** stopped for the switch, the oneshot run once by hand on the release image (nothing pending), started again with its next run at 09:15:14.
- **Checkpoint:** `/opt/askrigor/rollbacks/pre-f5ad29883fa3803be2ac62c4c0e17851b30274f8`, with a database dump of 50,657,077 bytes.
- **Host script:** `read-research-error-log.sh` (#773; it accepts an image setting without a final newline) installed at 09:13, the old copy kept beside the release files. Its weekly mode was run once; the mode that reads the database was not.

## Deployed settings

| Setting | Before | Now |
| --- | --- | --- |
| `ASKRIGOR_BUILD_COMMIT` | `b3b91cade…` | `f5ad29883…` |
| `ASKRIGOR_APIFY_SOURCE_FIT_SHADOW` (new in this build) | not set | not set |
| `ASKRIGOR_TABLE_FACTS` | not set | not set |
| `ASKRIGOR_RESEARCH_PLANNER`, `ASKRIGOR_RESEARCH_REVIEWER`, `ASKRIGOR_RELEVANT_INSTRUCTIONS` | not set | not set |

No other setting changed.

## Acceptance

- **Database:** 62 migrations, the 61 earlier ones unchanged; the new index is there; the 289 grants on the schema's objects are the ones from before.
- **In the running container:** planner off, both dossier readings offered, no configuration error; the three database logins reach nothing new.
- **From outside:** the exact build and both protocol versions; 35 tools with an unchanged tool list on each address (24 for Gemini); all 18 pages and files of the site byte for byte; `/atlas` and `/atlas/topics` as before.
- **A signed-in connector** (Claude) read both protocol manifests from the new build, and its copy of the tool list is current.
- **The server's log:** no error in the first two minutes.
- **The installed plugin:** this release changes no file of the plugin package and no tool list, so nothing needs a refresh. The installed copy was not read back.

### Not checked

- A real dossier: saving from ChatGPT, the reading, and publishing one version after the owner's yes to it (open since 24 December).
- A paid privacy reading on this build.
- Restoring the dump.
- Live tests of the reports that this build should repair (#310, #329, #331, #359, #377, #467).

## Follow-ups

- An empty PubMed search that ends in a query error on its last page leaves the older Actions path "in progress", and it repeats the search.
- The next build is draft #801.
