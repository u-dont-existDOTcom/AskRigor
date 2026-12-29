# Production release, 29 December 2026 (owner answer 594: the big release)

Status: **released** 2026-12-29 at 17:26 UTC (`RELEASE_OK ba3fbfe8abe969f3edf177705e09355a636c3455`); site at 17:23 UTC, followed by `VERIFY_OK`, `IN_IMAGE_PROBE_OK`, `PUBLIC_CATALOG_RECEIPT_OK`, `SITE_CHECK_OK after`, `STAGE_D_OK` and exit 0. No stop, retry, finish, resume or rollback recorded in the saved mode logs. All times UTC, from logs, launch records and Git; individual untimestamped events belong to the enclosing interval, not necessarily its start.

**Running build and image:** `ba3fbfe8abe969f3edf177705e09355a636c3455`, tag `askrigor-research:ba3fbfe8abe969f3edf177705e09355a636c3455`, image ID `sha256:be615c1ebe44a27e1f71ce2156c303f1ee4772fa4e41a0d52c2879adbf38014d` (sealed binding, exact image verified; not a separate public image-digest readback). First sampled new build at 17:26:35; completion terminal in the apply interval below.

## The owner's decisions

594 1a authorized merging and releasing #861 on 29 December after 14:00 UTC; 590 3a authorized the short ending where comparison is on. 593a authorized the Terms correction in this release, not the change to the free-use agreement itself (that belongs to the next release). The reviewed funding rules and declaration check carry the decisions 467b and 471. No new switch activation. Earlier release: [28 December](2026-12-28-owner-answer-591a-production-release.md).

## What the release carries

Before: `667e910c26b823588174ed7ba0203bdbefe3836d`, image `sha256:c5d1348d3c8aee302f05eb32766f17dfab42f06daa4d4972f12e69f061ade067`. The merge's Git commit time is 16:21:32 UTC; its tree `e291378d6c92c8b0ffa67a21f8d7cb61d1fdaf5a` equals the reviewed head `a16b947aefffa45e53c007514e781806f7de869b`. The final binding checked the exact merge on main, containing the prior build, not a candidate. Both legal pages' effective date is 29 December 2026.

- Full-text acquisition also tries NCBI PMC if Europe PMC fails or is slow, with identity checks, bounded retries and front-only/access notes. A matching full read supersedes failure; a lead is not a method audit. Saved sessions remain readable by the former build.
- The seventh blocking check requires the AI's key-study funding declaration (including unchecked or unstated). Guidance weighs interested support, independent confirmation and lesser ties. It checks declarations, not the payer or conclusion. Limits/Atlas labels attribute the AI's work. Source-reading conflicts, signed-plan continuity and answer targeting have narrower recovery; coverage is advisory.
- Where quick-answer comparison applies, one or two short sentences on changed, qualified or confirmed points end the answer; the full comparison stays folded in supported panels. Deeper comparison is dev-only; Gemini has no registered comparison.
- Where saved research steps or the optional full call log are in use, new structured YouTube addresses and IDs are represented by fingerprints. Earlier steps can retain originals until deleted; earlier full call logs can retain them until expiry (up to 30 days after the call) or deletion. Daily copies can retain originals for up to 14 days after deletion when daily copies succeed; a failed copy can extend the time. The Privacy Notice says this, and clarifies shared research and what is kept. The Terms now explain that deleting a card does not delete copies in the separately held research or full call log. The new static guide to testing a remedy on yourself is public; its first-look prompt is scoped.
- Compatible storage, moderation and review repairs are in the running build. Reader pages/charts/tree/classification/tags, Traditions, new request directory, preferences, research privacy/learning, candidate references and evidence match stay off. Old request page remains enabled. No promise of uniform AI compliance.

## Protocol bytes

Changed from HRP 20.6.59 (2026-12-25, `3398cba39ef7b7e13766bbc195a8e1337a3d0e16f6d77bf41a9f6a0118cd53a5`) and Universal 20.5.50 (2026-12-17, `c73727b6fc842f82638a6aa034e440f3ceceecc24f7375d4f55f36712981cfa5`) to HRP 20.6.63 (2026-12-26, `7911f51329993b8a76ed4779688933bd37bfd32f79009f67b76a2833641afc21`) and Universal 20.5.51 (2026-12-20, `2ef40776d291c51599e8301ad94a0256aa6a96661db15e6105278d6227a14dd0`), checked in the image and served live. Full hashes and versions in sampled public version responses before and after agree with the sealed manifest; the probe also checks both manifests on all four surfaces.

## Tool lists

Frozen fixtures unchanged; in-image running probe counts, versions and lengths match expectations.

| Surface | Actual tools | List version (unchanged) | Bytes | Fixture SHA-256 |
|---|---:|---|---:|---|
| MCP / ChatGPT | 35 | a1dbbc7c38bd74f7 | 347567 | ca0123b8a3b4def196386031ff28281f3f12f02a79ddd89dae9aa8fddde6e676 |
| Claude | 35 | 82bb63a8d377377c | 410469 | 162dfce9a256c3f861cf52e6c196a11f1ea30efc0a71d7cc92eafc1c00f3ac36 |
| Gemini | 24 | fe05d881f42d591c | 24688 | be8baf212903a10f9cfa551c4ee5b3b8a69e799be5284ca0ca3d4de1ffcc7038 |
| Lean | 35 | 252da8e02929df87 | 256457 | bf9fe88228134933bb4d411e97dac7efb82e8fe4d8a721728207aa5d963a5f59 |

Lean same names/order as MCP. Both manifest calls per surface with current list version lack a refresh notice; with deliberately stale version they show it. Public MCP/Gemini lists equal fixtures; anonymous Claude refused with its own OAuth challenge (401); anonymous/invalid bearer lean refused (401, main resource challenge, private/no-store). The receipt reports action schema checked and refresh not needed, not signed-in list equality for Claude/lean. No installed-package inference.

## Migrations and rights

`LEDGER_BEFORE_OK`: 64 through 0086; apply and verify `MIGRATIONS_OK`: existing 64 unchanged, 74 rows. All ten new entries in runner order, applied during 17:24:35–17:27:12 (individual times not logged); log prefixes match full binding hashes:

| Migration | SHA-256 |
|---|---|
| 0087_account_preferences | df84296952709dc9af76ee069bfbb14e78ac56311cc5a8826b3e5cc05eeed89d |
| 0088_atlas_research_requests | 669747d7b988ea9bf41973cf7c64b01d1d92a7e78eaa92e6199f57c2a50a9843 |
| 0063_research_privacy | b150dea8294834ea76f9f716e85a2439b0279fbb3c027f4fa7351c1dcef51c9b |
| 0069_conversation_learning | f13556d30297c8df0eb093b38aa5a8744c4c67835a53952e5998850d16a6788b |
| 0052_atlas_also_in | d13ba02922139072344e29d68076f1a5c39405e714c860d388e01741846af0f7 |
| 0079_atlas_classification | a0c9c1608d87b138d053d23db35d86ed59cec9097304421418c0ecb87b481d6a |
| 0080_atlas_topic_tags | a94bc24685761283ca490c32e91a7a65feea72ea9b19ed027ebe14d5e7450117 |
| 0081_atlas_report_glance_reader_places | d50fbdbf7188d4204c708d46cefddb958a197bcc2bbe8490ab19e2faef49ee1f |
| 0089_atlas_traditions | a95b82669ccb2b1c2eeaaa9f75e7c8fa4c7f5320a5fccb3bde9735a437c36894 |
| 0091_ncbi_pmc_error_source | 6543da9fc8ba954fa207ec773ee99f25589c72b4885819d1f3c5bd8992d117ec |

`SCHEMA_BASELINE_OK` `71050c76d1ad278572d30673032e7a6a34190b06d40ec22af18ffba71dbbd9d2`; `ACL_BASELINE_OK` `91e9f003f2240fc947b78210fc1c7658bbbf47bef20b85bea2582f38c36167a0`. Apply `OBJECTS_OK`: 17 private and 3 page-read tables, 7 views, 3 sequences, 5 columns, 11 indexes, 30 functions, 10 triggers; two existing functions replaced and basis checks as reviewed. `MIGRATED_SCHEMA_OK` `c9d5a8f5e52f353361ef987c5f9043c32fcc96ce02b0f3e2630814342aa57b68`; `OLD_SCHEMA_UNCHANGED` `530c35e57e2a26f1d07343c5239c15fd56c50e807a9c846fe27ade1e1ae78870`; `OLD_ACL_UNCHANGED` same prior ACL hash; `OTHER_GRANTS_UNCHANGED` 296. Access role: 3 ALTER ROLE, 7 DO, 38 GRANT, 7 REVOKE; review role: 3 ALTER ROLE, 1 DO, 98 GRANT, 9 REVOKE. `GRANTS_OK`: exact reviewed profiles, no non-owner access to 14 unprofiled private tables or inner functions; page-reader read-only on designated objects. Owner-row existence, not identity, checked. Verify rechecked ledger, objects, old schema, grants and old ACL. The migrated-schema fingerprint is the apply checkpoint, not a new hash claimed from verify.

## Rollback

Paired former image/site and checkpoint/dump/pre-site copy. Before `POINT_OF_NO_RETURN` automatic guarded return; after it, finish/fix forward or health-aware manual rollback. No down migration; committed rows/schema stay. Keep session files and keys, cards and erasure obligations. Healthy return requires twelve personal-table counts equal seeds, three cited-record counts zero, independently confirmed writer-state/cited-card conditions; pause protected writes/imports, keep restored accounts revoked. Unhealthy return reports diagnostics; no forced restore. Timer stays stopped until differences and erasure obligations resolve. Site return separately with prior paired installer/archive and inherited address protection. Former-build compatibility rehearsed, not proved live. No restore or rollback.

## Server

- **Binding:** 16:38:39–17:20:16 (local bind; seal at 17:15:06, bind exit 0 before survey). 5,497 source files matched; image archive SHA-256 `7eb72b9482dad37c012aa2cd3d4d1b2f48ebc887cd2c5b3059924c97f95c26f2`; new site archive `e6366a76e6428c34d0f0774fa41f6270be7b33476010c4c694f8f49fe492308a`, prior `816d45772d4a093ff279b023f205b772e4955d57587de54db3339efb54979bc6`. 125 unit tests, 24 offline probe checks, 22 in-image checks, 92 rehearsal checks (clean 21, faults 67, compatibility 2, acceptance 2; finished 16:41:26, 16:55:39, 17:05:11, 17:14:55); 37-file seal. `LOCAL_DRY_RUN_OK`; invented data only.
- **Survey and public before, 17:20:16–17:21:01:** `SURVEY_OK`, exit 0, no checkpoint/staging, quiet counts and queue zero, timer active. Prior site/build, ledger, object absence, schema/ACL, owner row, cited-record, lean, Atlas, planner and ingress checks passed. Capacity: 477,645,971 database bytes, 54,715,342,848 free vs 2,506,679,737 needed; app memory limit 1 GiB. Public-before 17:20:37, `PUBLIC_BEFORE_OK` old version; guide and two new Atlas CSS files 404.
- **Copy, 17:21:01–17:23:04:** all staged checksums passed, `STAGE_OK ba3fbfe8abe969f3edf177705e09355a636c3455 eb531e6493cf95c4d6a628ba6485864fec3ebaaba08b5b100854143140c18afb`, stage exit 0.
- **Static site, 17:23:04–17:24:01:** `SITE_CHECK_OK before`, installer clock 17:23:22; `SITE_COPY_OK` 18 files, `SITE_HOST_INSTALL_DONE`, exit 0, `SITE_CHECK_OK after`. The old backend remained healthy. 15 source files differ, 13 served; 19 served after including guide. Changed bytes match merge, including legal and historical-input dates; address protection stays. Site-step interruption bounds: all three sampled addresses 200 at 17:23:24; at 17:23:26 health got no HTTP response (000), home and version were 200; all three 200 again 17:23:29. Five seconds between good sample timestamps; no exact duration or observed home failure.
- **Preflight, 17:24:01–17:24:35:** `PREFLIGHT_OK`, exit 0. New site, ingress on three approved paths; no calls in five minutes, pending sign-ins/codes zero, sign-in events zero in ten minutes; other survey gates repeated.
- **Apply, 17:24:35–17:27:12:** two further `PREFLIGHT_OK` blocks passed and another quiet check after the dump. `ROLLBACK_READY`, `DUMP_OK` 115,306,383 bytes, SHA-256 prefix `cea6edf5bb715291`; excludes data of research_error_log, research_full_call_log and research_full_call_log_erasures. `PROMOTION_TIMER_STOPPED` (enabled, no run in progress/queued, last successful). Migration, schema and role/grant checks above; `NONE_UNREADABLE` before switch, no cited-record rows in three tables. `SWITCH_BEGINS`, `HTTP_OK` exact new build/manifests, lean refusals, Atlas 200/200, `PLANNER_SETTINGS_OK`, `PLANNER_LOG_OK` (no configuration or reader-expiry error so far), then `POINT_OF_NO_RETURN`. Server-step interruption bounds: home/health/version 200 at 17:26:29 (old build); health and version both 502 at 17:26:31 and 17:26:33, home 200; all 200 with new build at 17:26:35. Six seconds between good sample timestamps, not exact downtime; separate from site step. `PROMOTION_ONESHOT_OK`: no pending findings or contributions, 0 Atlas decisions stored. `PROMOTION_TIMER_OK` next 17:30:03; final `HTTP_OK`, `SELECTOR_BOUND`, `RELEASE_OK`, exit 0. First new-build sample establishes 17:26 service, not a separately timed terminal.
- **After, launched 17:27:12, stage D log starts 17:27:13:** `VERIFY_OK`, verify exit 0, site, HTTP, Atlas/lean/planner and timer passed. `COUNTS`: 0 marked/refused/waiting Atlas decisions, no public dossier copies; new table rows zero except one request seed and one tradition revision seed; all three cited-record counts zero. `ROUTE_LIMIT_NOT_NEEDED` (no newly named route); `STAGE_D_OK`, exit 0, exact terminal time not logged. Complete three-address samples through 17:28:30 remained good after recovery; final home-only sample at 17:28:33 also 200.

## Deployed settings

- `ASKRIGOR_BUILD_COMMIT=ba3fbfe8abe969f3edf177705e09355a636c3455`
- `ASKRIGOR_TRUSTED_CLIENT_IP_HEADER=cf-connecting-ip`
- `ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled`
- `ASKRIGOR_FIRST_LOOK=enabled`
- `ASKRIGOR_GEMINI_FINAL_CHECK=on`
- `ASKRIGOR_CLOSING_COMPARISON=dev`
- `ASKRIGOR_FULL_PROTOCOL=on`
- `ASKRIGOR_INSPECT_REMINDER=enabled`
- `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled`
- `ASKRIGOR_SAME_DEPTH=trial`
- `ASKRIGOR_HEALTH_DECLARATION=trial`
- `ASKRIGOR_LEAN_CHATGPT=dev`
- `ASKRIGOR_RESEARCH_DOSSIERS=enabled`
- `ASKRIGOR_DOSSIER_PRIVACY_READING=on`
- `ASKRIGOR_PUBLIC_DOSSIERS=owner`
- `ASKRIGOR_OWN_DOSSIER_READER=on`
- `ASKRIGOR_OWN_AI_PLANNER=dev`

Read back in the running probe (build also by public version); verify checked the runtime-file/container configuration. No new or changed switch in binding; 19 kept unset (off): `ASKRIGOR_TABLE_FACTS`, `ASKRIGOR_EVIDENCE_EXPLORER`, `ASKRIGOR_PLAIN_GUIDANCE`, `ASKRIGOR_SENSE_CHECK`, `ASKRIGOR_DECISION_MAP`, `ASKRIGOR_OPEN_WORK`, `ASKRIGOR_RELEVANT_INSTRUCTIONS`, `ASKRIGOR_RESEARCH_PLANNER`, `ASKRIGOR_RESEARCH_REVIEWER`, `ASKRIGOR_APIFY_SOURCE_FIT_SHADOW`, `ASKRIGOR_ACCOUNT_PREFERENCES`, `ASKRIGOR_ATLAS_READER_PAGES`, `ASKRIGOR_ATLAS_RESEARCH_REQUESTS_PLUGIN`, `ASKRIGOR_ATLAS_TRADITIONS`, `ASKRIGOR_CONVERSATION_LEARNING`, `ASKRIGOR_EVIDENCE_MATCH`, `ASKRIGOR_RESEARCH_PRIVACY`, `ASKRIGOR_TOOL_REFERENCE_CATALOG`, `ASKRIGOR_TOOL_REFERENCE_ACCOUNT_KEY`. Two retired per-account planner/reviewer limit settings present but inert. Other required settings present (values not published); paid planner and reviewer remain off; both dossier readings offered.

## Acceptance

- `IN_IMAGE_PROBE_OK`: HRP index 61 sections; development-account separation and owner-only publication, private saves/read-before-save, no publication at save. Three database connections configured; access/review/reader may call respectively 2/20/0 of 30 new functions, 17 private-table profiles as reviewed, access/review closed out of 3 page-read tables and 7 views, reader read-only on them; public dossier views answer (0 topics, 0 dossiers). Invented account finds no owner's dossier.
- `PUBLIC_CATALOG_RECEIPT_OK`: exact build and protocol versions, lists/refusals above, Atlas home/topics 200, invented dossier 404, reader pair/check 400, two new CSS files now 200, 13 static changed files byte-matched, no new route, action schema checked. `SITE_CHECK_OK after`: 19 files 200, healthy research server. No live saturation check.
- **Pages, read by a Claude session as a signed-out visitor after the switch:** home, Privacy, Terms, Roadmap, the guide `/test-it-yourself/`, the Atlas home, its request directory, its user count, its search and three findings. Privacy and Terms show 29 December and the approved sentences. The guide opens at computer and phone width (375 px): nothing is cut off and all its jump links work. The request directory says that new proposals aren't open yet and has no form except its search. The three findings show what they showed before. Not seen: the signed-in account page. The approved word list wasn't compared row by row on the live pages.
- **Full texts:** two papers that never arrived in the saved test runs of 25 December were asked for through the signed-in connector. Europe PMC answered the first with an error and was too slow for the second; NCBI PMC delivered both bodies (10.1001/jama.2012.80, 10.1001/jamainternmed.2014.6697), each named as the author's manuscript.
- **Signed-in connector (Claude):** running build and both protocol versions correct; the refresh notice appears for an old or missing list version only. One of two simultaneous calls at 17:33:30 returned "The connector's answer did not arrive" with a 502. A repeat succeeded, 48 later public requests all answered 200, and the server hadn't restarted. The cause is unknown.
- **First real questions after it:** two planted questions, one try each, signed in with a development account, where the person's own AI plans the research. Both apps read build `ba3fbfe8abe9`, HRP 20.6.63 and Universal 20.5.51 with no stale-list message.
  - ChatGPT in the browser (6.2 Sol, thinking level Maximum), 17:29 to about 17:38 UTC: does chamomile tea help with sleep? No question to the person. By its own account 42 AskRigor calls, six of them final checks: the first two returned `not_ready` until the funding of each key study was declared in the expected form. It read nine studies as abstracts only, although one is free to read. The main study figures match the abstracts.
  - Claude app (Opus 5.6), 17:30 to 18:09 UTC: is a named wake-up lamp worth buying? No question before the research. 90 AskRigor calls, three final checks: the first `not_ready` because the key studies' status was missing, then `ready_with_limits` twice. Three studies read in full with a method audit, a fourth in full. The main study figures match the delivered texts.
  - The funding declaration, the short ending and the versions line appeared in both. In both the first check failed on the form of the funding list, not on the evidence; clearer directions are planned.
  - Failures: ChatGPT shortened the answer after the check had passed and dropped its line on when to seek urgent help. It proposed a personal test without linking the new guide, because the rule allows the link only when the person's situation is known. In the Claude app the first passing check let two wrong statements through; the AI corrected both after a note suggested more searches, and had the answer checked again.
  - Two chats show what happened, not how often it does.
- **The installed plugin:** its package files are the same in this build and the one before. No installed copy was found in the readable local plugin folders, so the installed bytes are unverified.

### Not checked / follow-ups

No dump restore, live downgrade, live paid-paper retrieval or request-limit saturation shown. Hosted CI results not in these receipts; bind checks source. No real-question or installed-plugin claim before manual checks. Roadmap update follows; gated features need separate approval.

## Still only for the owner's development accounts

35 switches in docs/switches.json are only for the owner's development accounts, or start on only for them. Each runs only while what switches it on holds.

- **conversation-learning** (`ASKRIGOR_CONVERSATION_LEARNING`): Only active free development accounts with both controls configured and explicit opt-in can contribute unlinked follow-up categories or closed-list rule details.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Keep off until owner approves separate activation after history scrub live; verify the static public privacy paragraph before activation as in W124 release checklist.
- **research-privacy** (`ASKRIGOR_RESEARCH_PRIVACY`): A development account can choose a privacy level, choose whether optional learning may store closed-list rule details and preview its own checked saved passages.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Keep off until owner approves separate activation after history scrub live; verify the static public privacy paragraph before activation as in W124 release checklist.
- **account-preferences** (`ASKRIGOR_ACCOUNT_PREFERENCES`): Shows the signed-in account's presentation editor and sends effective nondefault preferences at the normal opening result to development accounts. Clearing saved choices remains possible while off.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Keep off until the owner authorizes a development-account trial; judge the four versions of the ten saved questions before any wider rollout.
- **tool-reference-catalog** (`ASKRIGOR_TOOL_REFERENCE_CATALOG`): Selects the descriptive candidate list only for one verified development account whose full derived key exactly matches the separate configured key; the current list is unchanged for all other requests.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Owner's later decision: configure the one exact development account, refresh only that app and compare saved runs; unset the switch to restore its old list.
- **account-request-limits** (written into the code): The existing development-account list selects the higher request ceiling without a database lookup; all other verified accounts receive their server-determined free or active paid-private ceiling.
  Since: no release record on main switched it on. Finished: yes. Paid: no.
  Next step, by 27 Dec 2026: Review and rehearse the accepted account limits before the authorized release.
- **relevant-instructions** (`ASKRIGOR_RELEVANT_INSTRUCTIONS`): While its trial runs, AskRigor sends dev accounts fewer rules at the start and lets the AI ask for the rest.
  Since: docs/audits/2026-12-21-relevant-instructions-production-release.md#deployed-settings. Finished: no. Paid: no.
  Next step: Keep the trial off. Agree the fixed always-arriving instruction set and compare real questions against the legacy start before any new owner decision to return the trial. Before the trial returns, update inspect to explain select instead of directing the AI only to index and core, and stop counting a trailing comma in Gemini's sections as an unknown rule.
- **lean-chatgpt** (`ASKRIGOR_LEAN_CHATGPT`): The separate /mcp/lean connector serves short descriptions to verified dev accounts.
  Since: docs/audits/2026-12-18-owner-answer-537a-production-release.md#deployed-settings. Finished: not tested yet. Paid: no.
  Next step: The owner adds a second AskRigor connector at https://mcp.askrigor.com/mcp/lean in his ChatGPT, signed in with his development account; then compare the same questions blind in both ChatGPT connections, including first-call errors and total cost (docs/audits/2026-12-18-owner-answer-537a-production-release.md#follow-ups).
- **research-planner** (`ASKRIGOR_RESEARCH_PLANNER`): Right after the quick answer is registered, AskRigor's own call to Claude plans the research: what the question is about, the one question to ask first or none, and the research tasks.
  Since: docs/audits/2026-11-13-research-planner-production-release.md#planner-settings. Finished: yes. Paid: 6 to 9 US cents and 10 to 22 seconds a plan on the test questions (docs/design-decisions/research.md#research-planner); the shared USD budget remains (the recorded release setting was USD 1.5 a day; current settings are not asserted here). The previous daily cap of 20 plans per account is retired (docs/audits/2026-11-13-research-planner-production-release.md#planner-settings).
  Next step, awaiting owner date: The owner's question whether it goes to every account, which needs a spend ceiling and the notice to say the question goes to Anthropic (docs/design-decisions/research.md#research-planner).
- **research-reviewer** (`ASKRIGOR_RESEARCH_REVIEWER`): At the final check, AskRigor's own call to Claude reviews the draft against the person's words and gives advice only; it never stops an answer.
  Since: docs/audits/2026-11-13-answer-review-production-release.md#reviewer-settings. Finished: yes. Paid: 7 to 10 US cents and 23 to 39 seconds a review, measured 13 Nov 2026 (apps/research-mcp/src/research-reviewer.ts#ASKRIGOR_RESEARCH_REVIEWER_EFFORT); at most USD 3 a day (docs/audits/2026-11-13-answer-review-production-release.md#reviewer-settings).
  Next step, awaiting owner date: The owner's question whether it goes to every account (docs/design-decisions/research.md#draft-reviewer).
- **meaning-judge** (`ASKRIGOR_MEANING_JUDGE`): Once a final check passes, a second model reads the answer and its findings card for what exact checks can't judge, and adds notes only.
  Since: no release record on main switched it on. Finished: no. Paid: USD 0.029 a call on average, at most USD 0.069, over 111 calls (docs/audits/2026-11-04-meaning-judge-validation.md#what-was-measured).
  Next step: Revise job 2's rule and validate on a regression run nothing has read; switching it on, even for the dev accounts, stays the owner's decision (docs/audits/2026-11-04-meaning-judge-validation.md#what-it-comes-to).
- **findings-ledger** (`ASKRIGOR_FINDINGS_LEDGER`): The final check keeps a signed ledger of each problem it reports, so a later check can tell a problem that was fixed from one that was only answered.
  Since: docs/audits/2026-11-21-release-b-atlas-person-mark-production-release.md#settings-after-release. Finished: not tested yet. Paid: no.
  Next step: Record how it is tested on the owner's runs, then the owner's question whether ASKRIGOR_FINDINGS_LEDGER_ACCOUNTS becomes all.
- **evidence-match** (`ASKRIGOR_EVIDENCE_MATCH`): The caller’s AI reviews how each claim fits the evidence and the final check gives advisory notes on the declared passages and source identifiers.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Test the claim-level review on a development account.
- **health-declaration** (`ASKRIGOR_HEALTH_DECLARATION`): The AI declares whether this research target touches health or physical safety. A usable outside declaration at the final check omits health-only requests and keeps the six blocking checks.
  Since: docs/audits/2026-12-17-owner-answer-532a-production-release.md#deployed-settings. Finished: not tested yet. Paid: no additional call.
  Next step: A real try in a test window on the owner's development accounts, then the owner's short question whether it goes on for every account (docs/audits/2026-12-17-owner-answer-532a-production-release.md#follow-ups).
- **closing-comparison** (`ASKRIGOR_CLOSING_COMPARISON`): The note that closes a checked answer counts what was read of each study and says how, and shows the paper's own sentence where AskRigor finds it.
  Since: docs/audits/2026-11-29-owner-answer-442-production-release.md#dev-account-settings. Finished: yes. Paid: no: no model call; the replay on 8 saved answers cost $0 (docs/audits/2026-11-29-owner-answer-442-production-release.md#evidence-before-release).
  Next step, awaiting owner date: None decided: on 10 Dec 2026 the owner chose to keep it only for his dev accounts (owner answer 486 1b, docs/design-decisions/research.md#study-reading-counts); when it is next reviewed waits for his date.
- **claim-accounting** (`ASKRIGOR_CLAIM_ACCOUNTING`): The research menu accounts for each point of the quick answer a person would act on: a task covers it, or it is left out with a reason.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The measurement, before any release question (docs/design-decisions/research.md#register-actionable-claims).
- **hrp-core** (`ASKRIGOR_HRP_CORE`): Registering the quick answer hands over HRP's core, the exact text load_protocol serves, and the final check notes when no receipt shows it.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Test before and after in the owner's ChatGPT; a release question only if answers improve (docs/design-decisions/research.md#deliver-hrp-core). Before switching on, make the final check say that the core rules changed since an older-version receipt, rather than saying there is no receipt.
- **same-depth** (`ASKRIGOR_SAME_DEPTH`): The plan covers downsides and alternatives. The final check shows how many sources on each side were read in full.
  Since: docs/audits/2026-12-17-owner-answer-532a-production-release.md#deployed-settings. Finished: not tested yet. Paid: no extra model calls.
  Next step: Measure the trial against the two controls before a release decision.
- **plan-indirect** (`ASKRIGOR_PLAN_INDIRECT`): AskRigor's own plan reaches for evidence one step away where its searches found little direct evidence, and says it is indirect.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: it changes the planning call's rules, not its number.
  Next step: Test it: docs/design-decisions.md rules out shipping it untested (docs/design-decisions/research.md#indirect-evidence-search).
- **first-look** (`ASKRIGOR_FIRST_LOOK`): AskRigor's own planning call can give a question that needs the person's answers before research a first look: danger signs and one to three questions.
  Since: docs/audits/2026-12-02-owner-answer-460a-production-release.md#first-look. Finished: not tested yet. Paid: no call of its own: it is part of the planning call's reply (apps/research-mcp/src/first-look.ts#FIRST_LOOK_RUBRIC).
  Next step: Record how the trial is judged, then the owner's question about other accounts (docs/design-decisions/research.md#first-look).
- **decision-map** (`ASKRIGOR_DECISION_MAP`): An ordinary validated audit result tells the AI that material analysis choices can be mapped; routine audits need no map.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Compare otherwise identical development calls with the invitation on and off before deciding whether to release.
- **evidence-explorer** (`ASKRIGOR_EVIDENCE_EXPLORER`): The final-check panel previews a filterable evidence explorer of each source's reading record and the quotes the check found.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The owner's question whether to switch it on for the dev accounts.
- **own-ai-planner** (`ASKRIGOR_OWN_AI_PLANNER`): In trial, a development account can compare plans in a timed window. In dev, its own AI plans without a server first look and performs the three AI readings outside Gemini. Off (also unset, misspelt or unknown values) preserves the configured paid planner, judge, reviewer and second reader for development accounts where enabled; it is not a zero-spend fallback.
  Since: docs/audits/2026-12-27-owner-answer-589a-production-release.md#deployed-settings. Finished: not tested yet. Paid: no: that arm makes no paid planning call (docs/design-decisions/spending.md#own-ai-planner-trial).
  Next step: The comparison, on the owner's yes (docs/design-decisions/spending.md#own-ai-planner-trial).
- **own-ai-plan-additions** (written into the code): In the own-AI arm of a dev account's test window that also sets ownAiPlanAdditions, after AskRigor accepts the plan the person's AI submitted, the paid planner proposes up to four tasks the plan is missing, marked as its additions and run on top of the AI's own tasks.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: yes: one paid planner call per registration, within the research planner's caps; about 4 to 9 US cents a call, not yet measured for this use (docs/superpowers/plans/2026-11-30-own-ai-planner-trial.md#what-the-third-arm-adds).
  Next step: The owner's maximum extra time (his question 506), then the comparison on his yes (docs/design-decisions/spending.md#own-ai-planner-trial).
- **plain-guidance** (`ASKRIGOR_PLAIN_GUIDANCE`): AskRigor's results say what a tool does and whose rule or setting applies, instead of giving the AI orders in the tool's own voice.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The owner's yes to the words in the release question, then one research in his ChatGPT and one in his Claude with it on (docs/design-decisions/research.md#tool-result-explanations).
- **apify-source-fit-shadow** (`ASKRIGOR_APIFY_SOURCE_FIT_SHADOW`): Only the authenticated connector owner on the development-account list receives the runtime-only decision advisory on /mcp/claude after a completed passing finalize_research result (no pending work, declared short lookup, or known light/aside lane). An unknown or undeclared lane does not exclude it. This applies to every client on that route meeting the account gate, not Actions; never in the plan; no fetch, disclosure or spend.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: No server model or scraping call; the person's AI evaluates the hypothetical recommendation.
  Next step: Review offline tests and the held-out shadow evaluation before any separately approved activation.
- **sense-check** (`ASKRIGOR_SENSE_CHECK`): The person's own AI has a fresh reader and a reader from another AI company check that its finished answer makes sense, and AskRigor checks their declared readings in code and sorts the flagged problems into items to fix and notes.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: AskRigor makes no API call for it; the person's own AI runs both readers. Each submission reruns the ordinary final check, whose own readers, where they are on, can make a call (apps/research-mcp/src/sense-check.ts#SenseCheckMode).
  Next step: The owner's decision on which flagged problems must be fixed, the open points before the switch is set (docs/superpowers/plans/2026-12-10-w17d-sense-check-own-ai.md#before-enabling-sense-check), then a trial on the owner's development accounts.
- **table-facts** (`ASKRIGOR_TABLE_FACTS`): AskRigor warns when a printed percentage disagrees with its count and computes other figures when the AI names the cells and declares their roles.
  Since: no release record on main switched it on. Finished: no. Paid: no.
  Next step: Review the named-cell build and its reading-result sizes before a development-account trial.
- **learn-mode** (written into the code): Learn mode, which the person turns on by saying so, keeps the account's own answers to the menu of next tasks to inform its later plans, while AskRigor's own planning call is on.
  Since: docs/audits/2026-11-14-learn-mode-production-release.md#learn-mode. Finished: not tested yet. Paid: no.
  Next step: The owner's question about every account (docs/design-decisions/research.md#learn-mode).
- **named-question** (written into the code): The research menu names the one question to ask the person before research, or none, and a refused menu comes back with that place marked.
  Since: docs/audits/2026-11-13-greptile-fixes-question-named-production-release.md#named-question. Finished: no. Paid: no.
  Next step: The owner's question whether the menu's named question stays for the dev accounts now that AskRigor's own planning call names it (owner answer 298b).
- **keep-failed-searches-dev** (written into the code; development accounts start on, other accounts can turn it on): The 30-day error log keeps the search words of failed searches for a dev account unless it turned that off; every other account starts off and can turn it on.
  Since: docs/audits/2026-11-28-owner-answers-436a-437a-production-release.md#error-log. Finished: yes. Paid: no.
  Next step, awaiting owner date: Each release record confirms the developer-account default stays as owner answer 434a decided.
- **research-record-dev** (written into the code; development accounts start on, other accounts can turn it on): The private research record saves a dev account's research steps unless it chose off, and a dev account keeps its record when it leaves active status; every other account starts off and can turn it on.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md#what-the-release-carries. Finished: not tested yet. Paid: no.
  Next step: none recorded.
- **full-call-log-dev** (written into the code; development accounts start on, other accounts can turn it on): The private 30-day full call log keeps a dev account's tool calls unless it chose off; every other account starts off and can turn it on.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md#what-the-release-carries. Finished: not tested yet. Paid: no.
  Next step: none recorded.
- **own-dossier-reader** (`ASKRIGOR_OWN_DOSSIER_READER`): A development account may pair its reader for private dossiers. Waiting copies expire after seven days. Switching off erases waiting copies without buying a reading.
  Since: docs/audits/2026-12-24-owner-answers-561a-563a-production-release.md#deployed-settings. Finished: not tested yet. Paid: No AskRigor API use for a paired account’s dossier readings. The reader’s plan may charge for extra usage.
  Next step, awaiting owner date: Pair the owner's laptop, save one real dossier and read it there.
- **developer-findings-review** (written into the code): A designated developer account's findings card remains private until a real hash-bound supervisor acceptance or edit; developer enrollment never marks it checked.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md#what-the-release-carries. Finished: yes. Paid: no.
  Next step, awaiting owner date: Verify the private-to-reviewed path on a real developer card: it stays private when saved, an acceptance or edit publishes it as checked, a rejection publishes nothing (infra/living-evidence-production/README.md#verify-developer-findings).
- **open-work** (`ASKRIGOR_OPEN_WORK`): A passing final check can list unfinished research tasks, repeated notes and earlier findings to review.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Test whether an AI acts on the list in development chats before deciding on release.

## Off for everyone

The release record: docs/audits/2026-12-29-owner-answer-594-production-release.md#deployed-settings.
No setting is verified off.
Deployment state is unknown for 23 of 31 settings. Record verified assignments as "- `NAME=value`" under "## Deployed settings".
