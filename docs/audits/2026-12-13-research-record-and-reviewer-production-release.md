# Production release, 13 December 2026 (owner answer 518a and PR #684)

Status: **released** 2026-12-13 at 19:37 UTC (`RELEASE_OK 9012995de1f678699464247a19ec8a6786e46fff`); the public site at 19:43 UTC; the last check passed at 19:46 UTC.

The owner's decisions:

- He chose 518a, "release as built", for the private research record on 12 December 2026 (Inbox 17:04 UTC, chat 17:07 UTC).
- He asked for the reviewer change in chat on 13 December 2026 at about 10:25 UTC: "also pls finish this so i can have my permission corrected", about PR #684.
- At 10:29 UTC he answered "yes approve" to the message saying the release carries main's unreleased merges plus #684.
- The full protocol for every account is owner answer 486 2a (10 December 2026).

## What the release carries

Production ran `4f8f60a1dd84fbc980921d467ec3ada443022b67` (release 468b, 3 December 2026). The release carries every merge since, in order:

| Pull request | Reviewed head | Merge | Change |
| --- | --- | --- | --- |
| #633 | `3a94c064` | `08aa184c` | The 468b release record; one release a day (469a). |
| #634 | `714325cb` | `e158cbb6` | Dependency updates, 3 December 2026 (276a). |
| #641 | `f9fa5679` | `578cc6fd` | Dependency updates, 5 December 2026. |
| #665 | `e0481428` | `266727c5` | W45: result texts that read as reference, behind `ASKRIGOR_PLAIN_GUIDANCE` (off). |
| #678 | `b2176ee4` | `b07cee28` | Dependency updates, 12 December 2026: Anthropic SDK 1.18.0, jose 6.3.1, oidc-provider 9.16.1. |
| #671 | `a3dd79e3` | `2702b97d` | W51: the registry of every switch and dev-account check (`docs/switches.json`) and its test. |
| #668 | `6c52df65` | `2cbbca4e` | W17d: the sense check read by the person's own AI, behind `ASKRIGOR_SENSE_CHECK` (off). |
| #673 | `5f196f56` | `525f5024` | W53: safety-claim findings wait for the daily test and others show at once, behind `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS` (left unset). |
| #674 | `9fa6dafc` | `a5d53e88` | 497b: a third way in the own-AI planner trial, behind `ASKRIGOR_OWN_AI_PLANNER` (off). |
| #672 | `c8b0a026` | `74804928` | W49: a study audit's own limits reach the final check (bug reports 103, 119, 134). |
| #654 | `7fd7e550` | `0f182319` | W34: the complete private research record, the private 30-day full call log and the anonymous sign-in diagnostics (518a). |
| #684 | `a1e4a8c8` | in #688 | Developer accounts' findings stay private until an owner reviewer accepts or edits them, and a second login can review findings. |
| #688 | `d8699136` | `9012995d` | #684, and the privacy and terms pages dated 13 December 2026. Its tree, `437e2a0545de2f62d5648da1eb453f421f35ac1b`, equals its head's. |

PR #684 was reviewed by a second model at maximum effort and found ready to merge. Its migration 0049 ran in the contributor-access PostgreSQL acceptance on GitHub (one-off PR #687: `PASS 157 checks`). The follow-ups that review named are listed in PR #688 and below.

## Protocol bytes

Unchanged: HRP 20.6.54 (2026-12-03, `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad`) and Universal 20.5.48 (2026-12-02, `0016ccbd9d3d638624df0200ad452375502dbf97d8aa93a1a9d54e1f1ff8a654`), checked in the image and served live.

## Server

- **Image.** `askrigor-research:9012995de1f678699464247a19ec8a6786e46fff`, ID `sha256:b4c704a854276591f68b6df34074b42b27684d64ce7f7c3fbb275d39a70f088c`. Built on the laptop from an exact `git archive` of the merge. Archive `image.tar.gz`: 125,735,798 bytes, SHA-256 `5f0df727284de8a08eadf558816e014a398d2cd832dfd86066dd748abba6eb0f`. Staged with 20 checksum lines passing.
- **Before.** The server ran `4f8f60a1` (image `sha256:55f7cb6843d1ec76114c107b1fe096f1c7463c4a7b540714fc67d54f28a7f24f`). The read-only check before staging confirmed that `compose.yaml` loads `runtime.env` for `research-mcp` and that every name in it reaches the container.
- **Quiet window.** Preflight waited for five minutes with no research call and ten without a sign-in event. It ran twice more inside apply: `PREFLIGHT_OK`, capacity 112,962,707 database bytes against 61 GB free, statement logging off.
- **Rollback.** `ROLLBACK_READY /opt/askrigor/rollbacks/pre-9012995de1f678699464247a19ec8a6786e46fff`. The checkpoint holds runtime.env, the selector, both compose files, the access-role script and `transaction.json`. The rollback image is tagged `askrigor-research:rollback-pre-9012995de1f6`. `DUMP_OK`: 22,199,448 bytes, without the data of `research_error_log`, `research_full_call_log` and `research_full_call_log_erasures`.
- **Migrations.** `MIGRATIONS_OK`, seven new, in one run:

  | Migration | SHA-256 |
  | --- | --- |
  | `0049_atlas_reviewed_duplicate` | `d8f46b852586b80c161ff38fe6ba17c492cae4f4e4da2fe4bb0278f580fc28e2` |
  | `0053_research_sign_in_diagnostics` | `daa58b4406f81ad69a8c20c1381f59f8652c03b90e0a300103ef9f8200eadab0` |
  | `0054_research_full_call_log` | `627ff61fcf4067da3c1bf30a6b8de172951673dc2bf3ed698917400d55601346` |
  | `0055_research_record` | `4b93e003aae3f44ea1d601baf5b10e6f020d01ee3a5f64fc271dac84c208040c` |
  | `0056_research_call_record_insertion_order` | `a6a7c91c0dccd173bbe175b423a47fb5d3122beeb3f9d828e51a0736dc72b6e9` |
  | `0057_research_save_lock_wait` | `a714e9b0eb2b3b1e573fc47fdb0c4d83b055c1227ef66b39fed034d54545c96f` |
  | `0058_research_record_pending_marker` | `88bc8ddbbbc274e6115af3e87e03844f36b6f2f2b74cee30b848270816d70995` |

  `IMPORT_OK`: nothing to import, because 4f8f60a1 never wrote a full call log.
- **Access role.** The access-role script was rewritten in place (`f325fb867693299632deafc070df1cce7ecf1848972d27050ba94efbc6163ab1`) and run: `ACCESS_ROLE_PROVISIONED {"ALTER ROLE": 3, "DO": 4, "GRANT": 32, "REVOKE": 7}`.
- **Boundaries.** `BOUNDARIES_OK`:
  - the runtime role has no table right on the six new tables;
  - it holds the ten function grants, `keep_full_call_log` select and update, and `keep_research_record` select only;
  - the reader role reads none of the six tables;
  - the maintainer group reads the full call log and runs the four record functions, and has no members.
- **Switch.** `research-mcp` was recreated on the new image (`HTTP_OK` through loopback and the public proxy).
- **Promotion.** The selector `/opt/askrigor/living-evidence-image.env` names the release. The oneshot promotion ran: `PROMOTION_ONESHOT_OK {"atlas_findings": "no_pending_promotion", "contribution": "no_pending_promotion"}`, and the timer waits for its next run.
- **Rollback path.** `deploy_host.py rollback` from `/root/askrigor-release-9012995de1f6`. It restores runtime.env (without the reviewer line), the selector and the old image, and keeps the seven additive migrations. The old image's own migrate ran complete on a migrated database in the local rehearsal. The site rollback archive is `askrigor-site-rollback-4f8f60a1dd84.tar.gz` (341,859 bytes, `b16ab7237f4da8ae90d95d8b7d4117065a2b943acafa4912d01694d446195092`). Emptying the full call log on a rollback needs the owner's yes naming it.

## Deployed settings

- `ASKRIGOR_BUILD_COMMIT=9012995de1f678699464247a19ec8a6786e46fff`
- `ASKRIGOR_FULL_PROTOCOL=on`
- `ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled`
- `ASKRIGOR_FIRST_LOOK=enabled`
- `ASKRIGOR_GEMINI_FINAL_CHECK=on`
- `ASKRIGOR_CLOSING_COMPARISON=dev`

Release apply checked each value above exactly, before and after.

- `ASKRIGOR_FULL_PROTOCOL` went from `dev` to `on` (owner answer 486 2a). The other four were kept as they were.
- `ASKRIGOR_OAUTH_ADDITIONAL_FINDINGS_REVIEWER_SUBJECT` is set, new. Its value is the owner's exact sign-in subject, which he gave in chat on 13 December 2026. It is kept only in the server's private runtime configuration and is never recorded here.
  - Before writing it, preflight derived the subject's account reference with the running server's own identity secret. The reference was `65c4e892de17`, the ChatGPT development account of owner answer 196a's record, and it differs from the primary owner subject's.
  - The primary owner subject is unchanged.
- `ASKRIGOR_INSPECT_REMINDER` and `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS` were left unset: question 518 named neither as going on. Each goes into a later release that names it to the owner.
- `ASKRIGOR_PLAIN_GUIDANCE`, `ASKRIGOR_SENSE_CHECK`, `ASKRIGOR_EVIDENCE_EXPLORER` and `ASKRIGOR_OWN_AI_PLANNER` are unset (off), checked.
- The two development-account references are unchanged.

The container's environment fingerprint, minus the changed names, was equal before and after.

## The daily research-record export

- `RECORD_EXPORT_INSTALLED`: three scripts and five units, each loaded from its reviewed bytes. The issue token is present as `root:root 600` and was never read. No test alert was sent, because it would file a public issue.
- `RECORD_EXPORT_RAN_ONCE` at 19:38 UTC: `research-record-2026-12-13.tar`, 10,240 bytes, mode 600, in a `root:root 700` folder. Its members are `parents.tsv` (0 lines) and `records.dump` (2,335 bytes).
- `RECORD_EXPORT_TIMERS_ENABLED` with `--restore-deferred`. The export runs daily at 02:15 UTC and the freshness check hourly at :30.
- The isolated restore check is deferred. It is owed after the owner's first real research is saved: on a separate, empty, migrated database, with his OK for reading that research, which is then dropped.

## Acceptance

- **Site.** Public-site release `9012995d` installed at 19:43 UTC. It waited three times for five quiet minutes. `SITE_ACCEPTANCE_OK` at 19:44 UTC: every page equals the merge's, and `/privacy` and `/terms` read "Effective December 13, 2026".
- **In-image probe.** `IN_IMAGE_PROBE_OK`, 29 `ok` lines: the build, both protocols, each surface's count and version, the stale-list notice shown for each previous list and absent for the release's, and the settings above (the reviewer setting as set and distinct, never its value).
- **Catalog.** `PUBLIC_CATALOG_RECEIPT_OK`: `/mcp` 35 tools, `a1dbbc7c38bd74f7` (was `0d6016087ee4bc5a`); `/mcp/claude` 35 tools, `82bb63a8d377377c` (was `ad0494d60fd2376b`); `/mcp/gemini` 24 tools, `fe05d881f42d591c` (was `7e990710e274f073`). No tool was added or removed. **The apps need one refresh:** ChatGPT and Claude each need one refresh, and Gemini needs AskRigor removed and added again.
- **Connector probe.** `get_protocol_manifest` from Claude Code's AskRigor connector, with its pre-release list `ad0494d60fd2376b`, at about 19:45 UTC. It returned running HRP 20.6.54, Universal 20.5.48, build `9012995d`, both manifests as above, sign-in accepted and research ready. The stale-list notice sits in the result's text, which this client does not show; the in-image probe saw it.
- **The reviewer change.** At 19:46 UTC the owner's ChatGPT made one read-only `manage_research_access` `inspect` call. It returned `developerAccount: true`, `accountReference: 65c4e892de17` and `ownerReview` with `hasScope: true`, `subjectAllowed: true`, `authorized: true` and `findingsOnly: true`. The login can review findings and no other owner action. No review decision was made in the test.
- **Plugin.** `PLUGIN_INSTALLED_NOT_CURRENT_OR_UNVERIFIED`. The installed source reads back receipt `a00adfe6a53a37c96b7f820083b923b5b15855160e8752b4f15150a2ad26c0a2`. Codex lists no `askrigor@personal` registration and has no AskRigor cache copy, so package currency in Codex is unverified. The package has not changed since `4f8f60a1`. A reinstall would change the owner's Codex profile, so it is left for him to ask for.

## Follow-ups (from the review of #684)

- The held developer is also a reviewer, so an AI could accept its own account's card. ChatGPT asks first, but no record says which reviewer decided.
- After an adoption, the ordinary duplicate lists as "publishing did not complete".
- The second login can act on any card, not only developer cards.
- The hold does not apply to cards saved before the release.
- Migration 0049's `EXISTS` could also match `card_sha256`.
- A `forget_card` refile loses the paid-private marker.
- Stale lines in `docs/switches.json`, and the source of a decisions entry.

## Switch report

The output of `npx tsx scripts/switches-report.mts docs/audits/2026-12-13-research-record-and-reviewer-production-release.md` after this release:

### Still only for the owner's development accounts

20 switches in docs/switches.json are only for the owner's development accounts, or start on only for them. Each runs only while what switches it on holds.

- **research-planner** (`ASKRIGOR_RESEARCH_PLANNER`): Right after the quick answer is registered, AskRigor's own call to Claude plans the research: what the question is about, the one question to ask first or none, and the research tasks.
  Since: docs/audits/2026-11-13-research-planner-production-release.md:66. Finished: yes. Paid: 6 to 9 US cents and 10 to 22 seconds a plan on the test questions (docs/design-decisions.md:134); at most USD 1.5 a day and 20 plans a day per account (docs/audits/2026-11-13-research-planner-production-release.md:67-68).
  Next step, awaiting owner date: The owner's question whether it goes to every account, which needs a spend ceiling and the notice to say the question goes to Anthropic (docs/design-decisions.md:135).
- **research-reviewer** (`ASKRIGOR_RESEARCH_REVIEWER`): At the final check, AskRigor's own call to Claude reviews the draft against the person's words and gives advice only; it never stops an answer.
  Since: docs/audits/2026-11-13-answer-review-production-release.md:26. Finished: yes. Paid: 7 to 10 US cents and 23 to 39 seconds a review, measured 13 Nov 2026 (apps/research-mcp/src/research-reviewer.ts:368); at most USD 3 a day (docs/audits/2026-11-13-answer-review-production-release.md:26).
  Next step, awaiting owner date: The owner's question whether it goes to every account (docs/design-decisions.md:139).
- **meaning-judge** (`ASKRIGOR_MEANING_JUDGE`): Once a final check passes, a second model reads the answer and its findings card for what exact checks can't judge, and adds notes only.
  Since: no release record on main switched it on. Finished: no. Paid: USD 0.029 a call on average, at most USD 0.069, over 111 calls (docs/audits/2026-11-04-meaning-judge-validation.md:12-13).
  Next step: Revise job 2's rule and validate on a regression run nothing has read; switching it on, even for the dev accounts, stays the owner's decision (docs/audits/2026-11-04-meaning-judge-validation.md:70-73).
- **findings-ledger** (`ASKRIGOR_FINDINGS_LEDGER`): The final check keeps a signed ledger of each problem it reports, so a later check can tell a problem that was fixed from one that was only answered.
  Since: docs/audits/2026-11-21-release-b-atlas-person-mark-production-release.md:107. Finished: not tested yet. Paid: no.
  Next step: Record how it is tested on the owner's runs, then the owner's question whether ASKRIGOR_FINDINGS_LEDGER_ACCOUNTS becomes all.
- **closing-comparison** (`ASKRIGOR_CLOSING_COMPARISON`): The note that closes a checked answer counts what was read of each study and says how, and shows the paper's own sentence where AskRigor finds it.
  Since: docs/audits/2026-11-29-owner-answer-442-production-release.md:21. Finished: yes. Paid: no: no model call; the replay on 8 saved answers cost $0 (docs/audits/2026-11-29-owner-answer-442-production-release.md:26-27).
  Next step, awaiting owner date: None decided: on 10 Dec 2026 the owner chose to keep it only for his dev accounts (owner answer 486 1b, docs/design-decisions.md:89); when it is next reviewed waits for his date.
- **claim-accounting** (`ASKRIGOR_CLAIM_ACCOUNTING`): The research menu accounts for each point of the quick answer a person would act on: a task covers it, or it is left out with a reason.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The measurement, before any release question (docs/design-decisions.md:95).
- **hrp-core** (`ASKRIGOR_HRP_CORE`): Registering the quick answer hands over HRP's core, the exact text load_protocol serves, and the final check notes when no receipt shows it.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Test before and after in the owner's ChatGPT; a release question only if answers improve (docs/design-decisions.md:99).
- **plan-indirect** (`ASKRIGOR_PLAN_INDIRECT`): AskRigor's own plan reaches for evidence one step away where its searches found little direct evidence, and says it is indirect.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: it changes the planning call's rules, not its number.
  Next step: Test it: docs/design-decisions.md rules out shipping it untested (docs/design-decisions.md:115).
- **first-look** (`ASKRIGOR_FIRST_LOOK`): AskRigor's own planning call can give a question that needs the person's answers before research a first look: danger signs and one to three questions.
  Since: docs/audits/2026-12-02-owner-answer-460a-production-release.md:4. Finished: not tested yet. Paid: no call of its own: it is part of the planning call's reply (apps/research-mcp/src/first-look.ts:11).
  Next step: Record how the trial is judged, then the owner's question about other accounts (docs/design-decisions.md:171).
- **evidence-explorer** (`ASKRIGOR_EVIDENCE_EXPLORER`): The final-check panel previews a filterable evidence explorer of each source's reading record and the quotes the check found.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The owner's question whether to switch it on for the dev accounts.
- **own-ai-planner** (`ASKRIGOR_OWN_AI_PLANNER`): Inside a dev account's own test window, the person's AI can submit the research plan itself instead of AskRigor's paid planning call, for a comparison.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: that arm makes no paid planning call (docs/design-decisions.md:482).
  Next step: The comparison, on the owner's yes (docs/design-decisions.md:483-484).
- **own-ai-plan-additions** (written into the code): In the own-AI arm of a dev account's test window that also sets ownAiPlanAdditions, after AskRigor accepts the plan the person's AI submitted, the paid planner proposes up to four tasks the plan is missing, marked as its additions and run on top of the AI's own tasks.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: yes: one paid planner call per registration, within the research planner's caps; about 4 to 9 US cents a call, not yet measured for this use (docs/superpowers/plans/2026-11-30-own-ai-planner-trial.md:92-93).
  Next step: The owner's maximum extra time (his question 506), then the comparison on his yes (docs/design-decisions.md:493-494).
- **plain-guidance** (`ASKRIGOR_PLAIN_GUIDANCE`): AskRigor's results say what a tool does and whose rule or setting applies, instead of giving the AI orders in the tool's own voice.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The owner's yes to the words in the release question, then one research in his ChatGPT and one in his Claude with it on (docs/design-decisions.md:107).
- **sense-check** (`ASKRIGOR_SENSE_CHECK`): The person's own AI has a fresh reader and a reader from another AI company check that its finished answer makes sense, and AskRigor checks their declared readings in code and sorts the flagged problems into items to fix and notes.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: AskRigor makes no API call for it; the person's own AI runs both readers. Each submission reruns the ordinary final check, whose own readers, where they are on, can make a call (apps/research-mcp/src/sense-check.ts:263-264).
  Next step: The owner's decision on which flagged problems must be fixed, the open points before the switch is set (docs/superpowers/plans/2026-12-10-w17d-sense-check-own-ai.md:44), then a trial on the owner's development accounts.
- **learn-mode** (written into the code): Learn mode, which the person turns on by saying so, keeps the account's own answers to the menu of next tasks to inform its later plans, while AskRigor's own planning call is on.
  Since: docs/audits/2026-11-14-learn-mode-production-release.md:13. Finished: not tested yet. Paid: no.
  Next step: The owner's question about every account (docs/design-decisions.md:178).
- **named-question** (written into the code): The research menu names the one question to ask the person before research, or none, and a refused menu comes back with that place marked.
  Since: docs/audits/2026-11-13-greptile-fixes-question-named-production-release.md:8. Finished: no. Paid: no.
  Next step: The owner's question whether the menu's named question stays for the dev accounts now that AskRigor's own planning call names it (owner answer 298b).
- **keep-failed-searches-dev** (written into the code; development accounts start on, other accounts can turn it on): The 30-day error log keeps the search words of failed searches for a dev account unless it turned that off; every other account starts off and can turn it on.
  Since: docs/audits/2026-11-28-owner-answers-436a-437a-production-release.md:21-22. Finished: yes. Paid: no.
  Next step, awaiting owner date: Each release record confirms the developer-account default stays as owner answer 434a decided.
- **research-record-dev** (written into the code; development accounts start on, other accounts can turn it on): The private research record saves a dev account's research steps unless it chose off, and a dev account keeps its record when it leaves active status; every other account starts off and can turn it on.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md:28. Finished: not tested yet. Paid: no.
  Next step: none recorded.
- **full-call-log-dev** (written into the code; development accounts start on, other accounts can turn it on): The private 30-day full call log keeps a dev account's tool calls unless it chose off; every other account starts off and can turn it on.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md:28. Finished: not tested yet. Paid: no.
  Next step: none recorded.
- **developer-findings-review** (written into the code): A designated developer account's findings card remains private until a real hash-bound supervisor acceptance or edit; developer enrollment never marks it checked.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md:29. Finished: yes. Paid: no.
  Next step, awaiting owner date: Verify the private-to-reviewed path on a real developer card: it stays private when saved, an acceptance or edit publishes it as checked, a rejection publishes nothing (infra/living-evidence-production/README.md:179-180).

### Off for everyone

The release record: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md.
No setting is verified off.
Deployment state is unknown for 26 of 29 settings. Record verified assignments as "- `NAME=value`" under "## Deployed settings".
