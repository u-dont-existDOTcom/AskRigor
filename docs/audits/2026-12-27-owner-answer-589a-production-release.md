# Production release, 27 December 2026 (owner answers 577 3a, 578b, 581a, 583 2a, 586 1c 2a, 589a: request limits per account, named sources for confirmed claims on the Atlas, planning by the person's own AI on the owner's accounts, corrected words on the site, HRP 20.6.59; migration 0083)

Status: **released.** The server runs `4c2e1f129ee1070941e5cceb7f763b4968452907`; the release finished at 01:14 UTC on 27 December 2026. Planning by the person's own AI was switched on for the development accounts at 01:21 UTC. **One setting the owner had approved with it was not filled in** (see "The address setting").

## The owner's decisions

- **589a** (27 December 2026, about 01:09 UTC, typed in the chat): release now, and fill in the empty address setting right after it, in the same restart that switches on planning by his own AI.
- **586, 1c and 2a** (26 December, 08:23 UTC): free accounts get 120 requests at first and then 60 a minute; the release once this is built, reviewed and rehearsed, on 27 December at the earliest. He asked that free users be told plainly that two AskRigor chats side by side don't fit their limit.
- **583, 2a** (26 December, 07:37 UTC): right after the release, the person's own AI plans the research, on the owner's accounts only.
- **581a** (26 December, 01:48 UTC): the new words on the site (#827).
- **578b** (25 December): when a source confirms who paid for a study, the Atlas names that source instead of "It might be false", for companies and people (#810).
- **577, 3a** (25 December): two approved wordings change (#808).

## What the release carries

The server ran `f7689532c066f9a7ab8e46bb9e513fc81b116c24` (26 December) before. #813, head `c62f8bf445625141f11847d9550945a5efaff126`, was merged at 00:16 UTC; the merge has the same tree as the reviewed head (`0ef3451147d7158ecc6fd79f316819fe70d76c5b`). It carries:

- **#809 and its follow-ups:** a signed-in request counts for its account, whatever address it comes from. Free: 120 at first, then 60 a minute, 12 at the same time, 5,000 a day. Paid: 480, 240, 24 and 20,000. Development accounts: 600 at first and per minute, 24 at the same time, no daily limit. Without a sign-in: 60 at first and per minute, 16 at the same time, shared. A refused request says how long to wait and isn't counted. "If you use AskRigor for free, run one AskRigor chat at a time" stands on the Add page and in the sign-in step, and the AI is told it.
- **#810:** when the owner's review confirms a claim about a person or a company, the Atlas page can name the source that confirms it instead of the warning. Migration 0083. No such record exists yet: all marked pages keep their warning until one is entered.
- **#811 and #807:** a source the person asks for by name is read before the research plan. Planning by the person's own AI, switched on in a step of its own.
- **#808:** the help line and one sentence of the card rule, as approved (577, 3a).
- **#806:** a question erased from the Atlas can be filed again.
- **#812:** the hosted checks run the two Atlas tests against separate databases.
- **#827:** home, Add, Support, the free-ChatGPT comparison, roadmap and Privacy Notice. ChatGPT's free plan can add AskRigor; the site had said it couldn't. The Add page names the real buttons and explains ChatGPT's warning. Privacy Notice effective 27 December 2026.

The tool lists and the plugin package are unchanged. The roadmap entry of this record's pull request goes out with the next change of the site.

## Protocol bytes

HRP 20.6.58 → **20.6.59** (2026-12-25, `3398cba39ef7b7e13766bbc195a8e1337a3d0e16f6d77bf41a9f6a0118cd53a5`). Universal unchanged: 20.5.50 (2026-12-17, `c73727b6fc842f82638a6aa034e440f3ceceecc24f7375d4f55f36712981cfa5`). Both were read back from the running server.

## Migrations

| Migration | SHA-256 |
| --- | --- |
| `0083_atlas_claim_sources` | `702276479238372714dd79ebc579cebcee054d9c75e478c13bacc4c78552d932` |

It adds two tables (the sources a page may name, and private details), one sequence, two indexes, six functions and three triggers, and replaces the body of the function that clears old disputes. The review role may call three of the functions; the reading role may read the public table only. 64 migrations stand in the ledger; the 63 earlier ones are unchanged. 0084 and 0085 are not in this build.

## Rollback

Prepared before the release: a checkpoint of the settings, the selector and the Compose files, a database dump, the earlier image under a rollback tag, and the earlier site as an archive. The earlier image can read and erase everything this release stores, so going back by hand stays possible. Three things to know: the new tables and the replaced function stay; the earlier build's migration step must never run again on this database, because it would put the older function back; and planning by the person's own AI is switched off first. The site goes back separately. No rollback was needed.

## Server

- **Image.** `askrigor-research:4c2e1f129ee1070941e5cceb7f763b4968452907`, ID `sha256:8e5f2fe7d1ae89f9338f516472d7e967433727a5bbe712d7d2c076defe9d5f10`, built on the laptop from an exact `git archive` of the merge; the server runs the same ID. Before: `f7689532c066f9a7ab8e46bb9e513fc81b116c24`, ID `sha256:8a0812b4f1afb5effdb640f60d1b8c1177daa0a68516e161d2e1836e5fa1e9c6`.
- **Rehearsal** on a throwaway PostgreSQL 17.6, on this merge, finished 00:45 UTC: 73 checks passed (clean run 18, faults put in on purpose 51, earlier image's acceptance scripts on the migrated database 2, this build's 2).
- **Order, all times UTC.** Read-only survey 01:09:50; copy to the server 01:10:12 to 01:11:36; site 01:12:08 to 01:12:28; read-only trial run 01:12:50; release 01:13:11 to 01:14:46 (`RELEASE_OK`); checks after it 01:15:03 to 01:16:00 (`STAGE_D_OK`); planning by the person's own AI switched on and checked by 01:21:56 (`SETTINGS_OK`).
- **Site:** all 18 served files are the commit's bytes; seven of them changed. Before: the site of `f5ad29883fa3803be2ac62c4c0e17851b30274f8`.
- **Quiet window:** no research call in 5 minutes, no pending sign-in, no sign-in event in 10 minutes, counted again right before each of the two restarts.
- **Atlas queue:** empty before the release and after it.
- **Promotion timer:** stopped for each restart, the oneshot run once by hand (nothing pending), started again. The runs at 01:20 and 01:21 finished clean.
- **Checkpoint:** `/opt/askrigor/rollbacks/pre-4c2e1f129ee1070941e5cceb7f763b4968452907`, with a database dump of 79,532,258 bytes. The dump leaves out the contents of the error log and the full call log.

## Deployed settings

- `ASKRIGOR_BUILD_COMMIT=4c2e1f129ee1070941e5cceb7f763b4968452907`
- `ASKRIGOR_OWN_AI_PLANNER=dev` (new, 01:21 UTC)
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

Read as not set, which is off: `ASKRIGOR_RESEARCH_PLANNER`, `ASKRIGOR_RESEARCH_REVIEWER`, `ASKRIGOR_RELEVANT_INSTRUCTIONS`, `ASKRIGOR_TABLE_FACTS`, `ASKRIGOR_EVIDENCE_EXPLORER`, `ASKRIGOR_PLAIN_GUIDANCE`, `ASKRIGOR_SENSE_CHECK`, `ASKRIGOR_DECISION_MAP`, `ASKRIGOR_OPEN_WORK`, `ASKRIGOR_APIFY_SOURCE_FIT_SHADOW`.

Two settings still stand in the settings file and do nothing: `ASKRIGOR_RESEARCH_PLANNER_ACCOUNT_DAILY_CALLS` and `ASKRIGOR_RESEARCH_REVIEWER_ACCOUNT_DAILY_CALLS`.

### The address setting

`ASKRIGOR_TRUSTED_CLIENT_IP_HEADER` is there and empty, before this release and after it. With it empty, all callers without a sign-in share one allowance.

The owner approved filling it in tonight. It was left empty on purpose: a review of the step found that the proxy block of askrigor.com's Atlas pages passes a caller's own address header on, so with the setting filled a visitor could have chosen the address that is counted. A local test confirmed it. #830 overwrites that header, and the setting is to be filled in that release's own restart. The owner was told.

28 December 2026: the small release (#830, owner answer 591a) filled the address setting in its own restart after the proxy repair; both the runtime file and the running container were checked. See the 28 December production release record.

## Acceptance

- **Database:** 64 migrations; the new tables, functions and triggers are there; the 289 grants on the other objects are the ones from before.
- **In the running container:** 35 tools for ChatGPT, Claude and the short list, 24 for Gemini, each with its unchanged list version; the settings as listed; the three database logins reach nothing beyond what 0083 gives them.
- **From outside:** the exact build and both protocol versions; the seven changed site files as in the commit; `/atlas` and `/atlas/topics` answer.
- **A signed-in connector** (Claude) read HRP 20.6.59 from the new build, and its copy of the tool list is current.
- **On a phone** (a browser 375 pixels wide): home, Add, Support, the free-ChatGPT comparison, roadmap, privacy, and the Atlas findings P-1061 and P-1093 with their "Unverified claim" warning. Nothing is wider than the screen; the one-chat sentence, the warnings and "Crisis help" are there.
- **The installed plugin:** this release changes no file of the plugin package and no tool list, so nothing needs a refresh. The installed copy was not read back.
- **A real question in ChatGPT** (GPT 6.2 Sol Maximum, browser) **and in Claude** (Opus 5.6, desktop app), both on development accounts, 01:22 to 01:44 UTC: what helps against calf cramps at night. In both, the person's own AI wrote the research plan, AskRigor accepted it (in Claude after one refusal for a line that was too long), no paid planner ran, and nobody was asked a question first. ChatGPT used 62 AskRigor calls by its own count and three final checks, Claude 43 and two; both ended "ready with limits". No request was refused for its rate.

These two runs also found faults. None is a reason to go back; the repairs are in follow-up drafts:

- **AskRigor's menu left out reading the decisive studies.** It recommends steps until about 10 minutes are used, and the searches use them. ChatGPT read its two most promising trials only as abstracts, although both are free; Claude went beyond the menu and read them in full.
- **A withdrawn and replaced trial wasn't recognized.** `check_retraction_status` asks Crossref, which has no mark for 10.1001/jamainternmed.2024.5726; PubMed's record of it has one. ChatGPT found the notice by itself and named it. Claude read the withdrawn version in full and didn't learn of it.
- The YouTube comment audit gives the comments only with its last page, and each page needs a token of about 17,000 characters copied back. Claude stopped early and used `get_youtube_comments`, whose single result was over that app's size limit. The audit also refuses a whole call for one extra input that other tools ignore.
- The final check said two opposite things about one link, which cost a round.

### Not checked

- The request limits with a real free account.
- A page that names a confirming source: none is entered yet.
- Restoring the dump.
- The bytes of the installed plugin.

## Two tests that failed on the merged commit

"Deterministic verification" passed on the reviewed head and on the last run before the merge, and failed when it ran again on `main`. The tree is the same. Neither failure is a fault of the product:

- `tests/gemini-sign-in-server.test.ts` hit its 10-second limit on a slow machine.
- `tests/lesson-incident-vault.test.ts` checks that a stored, encrypted text doesn't contain "DMSO", and the random encrypted letters spelled those four. The test should look for the whole sentence it stored. That repair is owed.

## Follow-ups

- #830: the proxy line, the address setting, and the word "retractions" on the home page, which reads as a look for withdrawn papers; the final check looks at statements the AI took back. Done 28 December; see the new release record.
- Eleven marked claims on the Atlas have checked sources ready to enter, each after one more reading.
- The DMSO test above.
- The four faults the two real questions found.
- The two settings without effect can be taken out of the settings file in a step of its own.
- 29 December 2026: #861 went live after separate approval; see the [29 December production release record](2026-12-29-owner-answer-594-production-release.md) for the full-text fallback, research guidance, funding check and remaining limits.
