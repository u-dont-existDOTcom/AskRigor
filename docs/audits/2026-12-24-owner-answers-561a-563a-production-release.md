# Production release, 24 December 2026 (owner answers 561a and 563a: saving a research dossier when the owner asks, its privacy check, proof of an empty search, and the dossier's small readings without the planning call; migrations 0068, 0071 and 0072)

Status: **prepared, not released.** Every part marked "after the release" is empty until it has been measured.

## The owner's decisions

- **561a** (23 December 2026, 23:33:06 UTC, typed by the owner in the chat of the session that runs this release): release #778, with its three database changes, one designated account and `ASKRIGOR_PUBLIC_DOSSIERS=owner`, then check the live server and save one real dossier from the owner's ChatGPT.
- **563a** (24 December 2026, 00:04 UTC, same chat): the dossier's small paid privacy reading runs by itself (#784) and goes out in this release. The paid planning call and the paid draft review stay off. Not chosen: 563b (the AI that wrote the dossier reads it) and 563c (leave the reading off).
- **564b** (same message): #781 gets its own later release and is not part of this one.

## What the release carries

The server ran `cd1f6f5e8cfcfc71d739ae6ecb3457b7f9a75644` (21 December) before. Merged since:

- **#778:** when the owner asks to save research to the Atlas, the owner's own deidentified dossier can be made public with its findings; a dossier's refused passages are remembered for the same research thread, so a second try cannot slip past the first refusal; a dossier says whether a conclusion used YouTube, and is not saved if one did; "nothing found" needs signed proof that every declared search returned zero records.
- **#784:** the dossier's privacy reading and the comparison of a public dossier with published findings run while the planning call is off, under the same daily cap.
- **#772 and #779:** tests only (no outbound network in tests; a time limit replaced by a growth check).

No page of askrigor.com changes with the server. The tool lists are unchanged.

## Migrations

| Migration | SHA-256 |
| --- | --- |
| `0068_owner_dossier_publication` | `183713b819a521a433059cdfb41bdff4e4aea8fd8176259dc4da97faf9c1fe5b` |
| `0071_dossier_privacy_marks` | `026ea84988d97cc9f2ecfd54604035648d7c2a11694a94610ac5f8ba872a8d28` |
| `0072_zero_record_search` | `335e52b26cca7d56b452e8beed03100845026a3de195d9706dec4255e6dc0e06` |

0061, 0063 to 0067, 0069 and 0070 belong to other drafts or are not used; the runner records each migration by its own name and hash.

## Rollback

Prepared before the release: a checkpoint of the settings, the selector and the Compose files, a database dump, and the earlier image under a rollback tag. One limit is new: once a stored finding rests on `zero_record_search`, the earlier image cannot read it. From then on the way back is a repaired newer image, not the earlier one.

## Server

After the release.

## Deployed settings

After the release. Planned: `ASKRIGOR_BUILD_COMMIT` and `ASKRIGOR_PUBLIC_DOSSIERS=owner` change; `ASKRIGOR_RESEARCH_PLANNER` and `ASKRIGOR_RESEARCH_REVIEWER` stay unset.

## Acceptance

After the release.

### Not checked

After the release.

## Follow-ups

After the release.
