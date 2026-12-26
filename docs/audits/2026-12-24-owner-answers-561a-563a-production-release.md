# Production release, 24 December 2026 (owner answers 561a, 563a, 565b and 568: saving a research dossier when the owner asks, its privacy check, by the owner's own second AI or by a small paid reading, and proof of an empty search; migrations 0068, 0071, 0072 and 0078)

Status: **released.** The server has run `b3b91cade39b014fc84df1253ffa35458f2a1aba` since 08:28 UTC on 24 December 2026. One acceptance step is open: a real dossier from the owner's ChatGPT, read by the owner's own reader ([Not checked](#not-checked)).

## The owner's decisions

- **561a** (23 December 2026, 23:33:06 UTC, typed by the owner in the chat of the session that runs this release): release #778, with its three database changes, one designated account and `ASKRIGOR_PUBLIC_DOSSIERS=owner`, then check the live server and save one real dossier from the owner's ChatGPT.
- **563a** (24 December 2026, 00:04 UTC, same chat): the dossier's small paid privacy reading runs by itself (#784) and goes out in this release. The paid planning call and the paid draft review stay off. Not chosen: 563b (the AI that wrote the dossier reads it) and 563c (leave the reading off).
- **564b** (same message): #781 gets its own later release and is not part of this one.
- **565b** (24 December 2026, 00:35 UTC, same chat): nothing goes to the server until the owner's own AI accounts can do the privacy reading without a paid call. So #778 and #784 waited for #786.
- **566a** (24 December 2026, 00:55 UTC, same chat): a pass by the owner's own reader, together with the owner's yes to that exact version, is enough for a public dossier of the owner's.
- **568, 1a and 2a** (24 December 2026, 06:32 UTC, same chat): merge #786 and release it together with #778 and #784, `ASKRIGOR_OWN_DOSSIER_READER=on`, with the new privacy words as they are; a timer on the owner's laptop looks for a waiting dossier every 15 minutes.
- **569b** (24 December 2026, 07:14 UTC, same chat): #788 (parse5 8.1.1) is not part of this release and goes first into the next one.

## What the release carries

The server ran `cd1f6f5e8cfcfc71d739ae6ecb3457b7f9a75644` (21 December) before. Merged since:

- **#778:** when the owner asks to save research to the Atlas, the owner's own deidentified dossier can be made public with its findings; a dossier's refused passages are remembered for the same research thread, so a second try cannot slip past the first refusal; a dossier says whether a conclusion used YouTube, and is not saved if one did; "nothing found" needs signed proof that every declared search returned zero records.
- **#784:** the dossier's privacy reading and the comparison of a public dossier with published findings run while the planning call is off, under the same daily cap.
- **#786:** a development account can pair a second AI of its own, which reads a private dossier for personal details before it is stored; no paid call is made for that account. A waiting copy is kept for at most seven days. Everyone else keeps the small paid reading of #784.
- **#772 and #779:** tests only (no outbound network in tests; a time limit replaced by a growth check).

One page of askrigor.com changes, `/privacy` (effective 24 December 2026): how the owner's own reader works and what waits where. It went out before the server. The roadmap entry of this record's pull request goes out with the next change of the site. The tool lists are unchanged.

## Migrations

| Migration | SHA-256 |
| --- | --- |
| `0068_owner_dossier_publication` | `183713b819a521a433059cdfb41bdff4e4aea8fd8176259dc4da97faf9c1fe5b` |
| `0071_dossier_privacy_marks` | `026ea84988d97cc9f2ecfd54604035648d7c2a11694a94610ac5f8ba872a8d28` |
| `0072_zero_record_search` | `335e52b26cca7d56b452e8beed03100845026a3de195d9706dec4255e6dc0e06` |
| `0078_dossier_reader` | `9c9b8bb7f3e27018ee9055b99b3c1f7958c1fbec651756d505385ab9c0780ac2` |

0061, 0063 to 0067, 0069, 0070 and 0073 to 0077 belong to other drafts or are not used; the runner records each migration by its own name and hash.

## Rollback

Prepared before the release: a checkpoint of the settings, the selector and the Compose files, a database dump, and the earlier image under a rollback tag. One limit is new: once a stored finding rests on `zero_record_search`, the earlier image cannot read it. From then on the way back is a repaired newer image, not the earlier one.

## Server

- **Image.** `askrigor-research:b3b91cade39b014fc84df1253ffa35458f2a1aba`, ID `sha256:bf81078b6c3c71314058268a885b14b60c0fd55a33d2db5e62f21d14814d4125`, built on the laptop from an exact `git archive` of the merge. Before: `cd1f6f5e8cfcfc71d739ae6ecb3457b7f9a75644`, ID `sha256:2e0c3dd4190e94e62277cef81cf5f38f23a7d26b37977ebcb576fe5e51b7f135`.
- **Rehearsal** on a throwaway PostgreSQL 17.6, before: 81 checks passed, 58 of them on faults put in on purpose. The kit's own tests noticed 79 of 79 broken copies.
- **Order, all times UTC.** Read-only survey 08:21; copy to the server 08:22; `/privacy` installed 08:26:28, after three waits for a quiet window; read-only trial run 08:26:52; release 08:27:27 to 08:28:45 (`RELEASE_OK`); checks after it until 08:30:36 (`STAGE_D_OK`).
- **Quiet window:** no research call in 5 minutes, no pending sign-in, no sign-in event in 10 minutes, counted again right before the switch.
- **Promotion timer:** stopped for the switch, the oneshot run once by hand on the release image (nothing pending), started again with its next run at 08:30:05.
- **Checkpoint:** `/opt/askrigor/rollbacks/pre-b3b91cade39b014fc84df1253ffa35458f2a1aba`, with a database dump of 42,492,903 bytes. No rollback was needed.

## Deployed settings

| Setting | Before | Now |
| --- | --- | --- |
| `ASKRIGOR_BUILD_COMMIT` | `cd1f6f5e…` | `b3b91cade…` |
| `ASKRIGOR_PUBLIC_DOSSIERS` | not set | `owner` |
| `ASKRIGOR_OWN_DOSSIER_READER` | not set | `on` |
| `ASKRIGOR_RESEARCH_DOSSIERS`, `ASKRIGOR_DOSSIER_PRIVACY_READING` | `enabled`, `on` | the same |
| `ASKRIGOR_RESEARCH_PLANNER`, `ASKRIGOR_RESEARCH_REVIEWER`, `ASKRIGOR_RELEVANT_INSTRUCTIONS` | not set | not set |

`research_dossier_owner_accounts` holds exactly one row, the owner's account. No other row was written by hand.

## Acceptance

- **Database:** 61 migrations, the 57 earlier ones unchanged; the 5 new private tables and 11 functions are there; the 283 grants on other objects are the ones from before.
- **In the running container:** the paid planning call is off and both dossier readings are offered; each database login may run exactly the new functions it needs, and none can read the new private tables.
- **From outside:** the exact build and both protocol versions; 35 tools with an unchanged tool list on each address (24 for Gemini); all 18 pages and files of the site byte for byte; `/atlas` and `/atlas/topics` as before; the four new reader addresses answer as they should.
- **The reader address's limit:** the 13th call in a minute from one address was refused, and a second address was still answered.
- **A signed-in connector** (Claude) read both protocol manifests from the new build.
- **The server's log:** no error in the first six minutes.
- **The owner's reader on the laptop:** built into one file from this commit and run by a 15-minute timer. With invented texts and a pretend server, in the timer's own environment, an ordinary text passed and a text with a name, an age and an address was refused, 6 to 8 seconds each, on the plan and without an API key. The live pairing address gave a code.
- **The installed plugin:** this release changes no file of the plugin package and no tool list, so nothing needs a refresh. The installed copy was not read back.

### Not checked

- A real dossier: pairing by the owner, saving from ChatGPT, the reading, and publishing one version after the owner's yes to it.
- A paid privacy reading on this build.
- Restoring the dump.

## Follow-ups

- Erasing a very large research record (20,000 steps) can run past a minute when PostgreSQL's row counts are out of date. Found in the rehearsal, present before this release. A repair is being written.
- The offsite-backup draft (#679) must leave the reader's waiting texts out of its copy.
- #788 (parse5 8.1.1) goes first into the next release; #781 has its own later release.
