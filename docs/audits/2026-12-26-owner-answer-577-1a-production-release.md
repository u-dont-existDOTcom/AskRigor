# Production release, 26 December 2026 (owner answer 577, 1a: eleven reviewed drafts in one build: "Crisis help" on every Atlas page, all waiting Atlas decisions stored in one run, card words on what a figure counts, HRP 20.6.58; migration 0086)

Status: **released.** The server runs `f7689532c066f9a7ab8e46bb9e513fc81b116c24`; the release finished at 00:51 UTC on 26 December 2026.

## The owner's decisions

- **577, 1a** (25 December 2026, 16:07 UTC, typed by the owner in the chat): release the eleven drafts joined in #801, on 26 December at the earliest, once the rehearsal passes. Part 2 of that question, planning by the person's own AI, was withdrawn before the answer: it stays off.
- **576a** (25 December 2026, 04:39 UTC, same chat): the help line stands on every Atlas page (#798).
- **573a** (24 December 2026, 23:09 UTC): a findings card says what its figure counts (#797).

## What the release carries

The server ran `f5ad29883fa3803be2ac62c4c0e17851b30274f8` (25 December) before. #801, head `4f76a6b2614a3f4b7324487332fb97cb5ecf0a10`, was merged at 00:14:50 UTC; the merge has the same tree as the reviewed head (`4776691503f270d84837d730f22e0c0356d72402`). It carries:

- **#798:** "Crisis help" in the menu of every Atlas page, error pages included, and a box below the page's content with a link to a helpline page and what to do in immediate danger.
- **#799:** the Atlas writer stores all waiting decisions in one run, oldest first, and starts no new one after three minutes; before, it stored one every five minutes. A finding accepted for the first time and not stored yet says it isn't up yet, instead of "not found".
- **#804:** a decision that can never be stored is refused with its reason, and the others go on. Decisions already waiting on a refused one are refused too; a withdrawal or an erasure that stands on its own still goes through. The owner's review shows what was refused and what to do. Migration 0086.
- **#797:** nine lines in the research protocol: when many people never took up, stopped or switched what a study tested, the card gives the result for everyone and that share; for "as good as" or "no effect" it says how big a difference the study's range still allows.
- **#776:** when the AI loads the index of the research protocol, it is asked to give the size of each effect with its comparison, or to say that the size isn't available. If the AI declares its effects, AskRigor notes gaps in what it declared. It blocks nothing.
- **#774:** the AI is asked to keep the finding that changes a decision on the card, and the note on a saved private dossier says when the AI declared no place on the card for it. A dossier that is sent back says more exactly what to correct.
- **#802:** after a first passed check, a note that asks only for an extra input says it is for a later answer.
- **#800:** in the older Actions path, a search that fails on its last page stops instead of repeating.
- **#760:** the person's own AI can plan the research and make the final check's AI readings. **Switched off.** The daily limits on paid plans and paid reviews per account are gone; the shared daily money limits stay. The paid planner and the paid draft review stay off.
- **#796 and #803:** test cases and tests only.

The static site, the tool lists and the plugin package are unchanged. The roadmap entry of this record's pull request goes out with the next change of the site.

## Protocol bytes

HRP 20.6.57 → **20.6.58** (2026-12-24, `07cf305b2e9027556f090dadedb4e1316220048ee1e838dba2d00b370b13c44b`). Universal unchanged: 20.5.50 (2026-12-17, `c73727b6fc842f82638a6aa034e440f3ceceecc24f7375d4f55f36712981cfa5`). Both were read back from the running server.

## Migrations

| Migration | SHA-256 |
| --- | --- |
| `0086_atlas_queue_dependencies` | `150d156cf0cca2f01a6ead5085eb82309bac7c31c457b8061583be46bc615bf5` |

It adds one yes/no column, `dependency_failed`, to `atlas_finding_intents`, "no" everywhere at first. It adds no table, no function and no grant. 0083 to 0085 are not in this build; the runner records each migration by its own name and hash.

## Rollback

Prepared before the release: a checkpoint of the settings, the selector and the Compose files, a database dump, and the earlier image under a rollback tag. The earlier image can read and erase everything this release stores, so going back by hand stays possible, **but only while no Atlas decision waits:** the earlier writer doesn't know the marks of 0086. The rollback step looks at the queue itself and stops before it changes anything. The column and its ledger row stay after a rollback. The rehearsal ran the earlier image's own two acceptance scripts on the migrated database, and going back. No rollback was needed.

## Server

- **Image.** `askrigor-research:f7689532c066f9a7ab8e46bb9e513fc81b116c24`, ID `sha256:8a0812b4f1afb5effdb640f60d1b8c1177daa0a68516e161d2e1836e5fa1e9c6`, built on the laptop from an exact `git archive` of the merge; the server runs the same ID. Before: `f5ad29883fa3803be2ac62c4c0e17851b30274f8`, ID `sha256:74b2efd26b2b12ea250b7b1541d9c3da492399e84f282053e597efffd7cb4be0`.
- **Rehearsal** on a throwaway PostgreSQL 17.6, on this merge, 00:17 to 00:44 UTC: 70 checks passed (clean run 14, faults put in on purpose 52, earlier image's acceptance scripts on the migrated database 2, this build's 2). A trial of the same steps on the reviewed head had passed on 25 December at 11:32.
- **Order, all times UTC.** Read-only survey 00:47:30; copy to the server 00:47:57 to 00:49:26; read-only trial run 00:49:42; release 00:50:09 to 00:51:43 (`RELEASE_OK`); checks after it 00:52:01 to 00:52:30 (`STAGE_D_OK`).
- **Quiet window:** no research call in 5 minutes, no pending sign-in, no sign-in event in 10 minutes, counted again right before the switch.
- **Atlas queue:** empty before the release and after it.
- **Promotion timer:** stopped for the switch, the oneshot run once by hand on the release image (nothing pending), started again with its next run at 00:55:00. The first three runs of the timer after the release finished clean.
- **Checkpoint:** `/opt/askrigor/rollbacks/pre-f7689532c066f9a7ab8e46bb9e513fc81b116c24`, with a database dump of 58,336,670 bytes. The dump leaves out the contents of the error log and the full call log.

## Deployed settings

- `ASKRIGOR_BUILD_COMMIT=f7689532c066f9a7ab8e46bb9e513fc81b116c24`
- `ASKRIGOR_FULL_PROTOCOL=on`
- `ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled`
- `ASKRIGOR_FIRST_LOOK=enabled`
- `ASKRIGOR_GEMINI_FINAL_CHECK=on`
- `ASKRIGOR_CLOSING_COMPARISON=dev`
- `ASKRIGOR_INSPECT_REMINDER=enabled`
- `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled`
- `ASKRIGOR_SAME_DEPTH=trial`
- `ASKRIGOR_HEALTH_DECLARATION=trial`
- `ASKRIGOR_LEAN_CHATGPT=dev`
- `ASKRIGOR_RESEARCH_DOSSIERS=enabled`
- `ASKRIGOR_DOSSIER_PRIVACY_READING=on`
- `ASKRIGOR_PUBLIC_DOSSIERS=owner`
- `ASKRIGOR_OWN_DOSSIER_READER=on`

Read as not set, which is off: `ASKRIGOR_OWN_AI_PLANNER`, `ASKRIGOR_RESEARCH_PLANNER`, `ASKRIGOR_RESEARCH_REVIEWER`, `ASKRIGOR_RELEVANT_INSTRUCTIONS`, `ASKRIGOR_TABLE_FACTS`, `ASKRIGOR_EVIDENCE_EXPLORER`, `ASKRIGOR_PLAIN_GUIDANCE`, `ASKRIGOR_SENSE_CHECK`, `ASKRIGOR_DECISION_MAP`, `ASKRIGOR_OPEN_WORK`, `ASKRIGOR_APIFY_SOURCE_FIT_SHADOW`.

Only `ASKRIGOR_BUILD_COMMIT` changed; it was `f5ad29883…`. Two settings still stand in the settings file and do nothing any more: `ASKRIGOR_RESEARCH_PLANNER_ACCOUNT_DAILY_CALLS` and `ASKRIGOR_RESEARCH_REVIEWER_ACCOUNT_DAILY_CALLS`.

## Acceptance

- **Database:** 63 migrations, the 62 earlier ones unchanged; the new column is there; the 289 grants on the schema's objects are the ones from before.
- **In the running container:** planner off, both dossier readings offered, no planner configuration error in its log; the three database logins reach nothing new.
- **From outside:** the exact build and both protocol versions; 35 tools with an unchanged tool list on each address (24 for Gemini); `/privacy`, `/roadmap` and `/support` as in the commit; `/atlas` and `/atlas/topics` answer as before.
- **A signed-in connector** (Claude) read HRP 20.6.58 from the new build, and its copy of the tool list is current.
- **The help line,** in a browser 375 pixels wide, on the Atlas home page and on finding P-1041: "Crisis help" in the menu, the box and its link are there, nothing scrolls sideways, and the linked helpline page answers.
- **The installed plugin:** this release changes no file of the plugin package and no tool list, so nothing needs a refresh. The installed copy was not read back.

### Not checked

- A real question in ChatGPT and one in Claude on this build.
- The help line with a screen reader.
- Restoring the dump.
- The bytes of the installed plugin.

## Follow-ups

- Two approved wordings change in a later release (577, 3a; draft #808): the help line no longer promises a free helpline, and one sentence of the card rule applies only to the trials it means.
- Planning by the person's own AI stays off. Draft #807 repairs what trials found; it needs new trials and its own yes from the owner.
- The two settings without effect can be taken out of the settings file in a step of its own.
- The next build is draft #813.
