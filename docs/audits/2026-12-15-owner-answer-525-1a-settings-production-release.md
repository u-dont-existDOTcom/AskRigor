# Production release, 15 December 2026 (owner answer 525.1a: saved findings shown at once and the inspect reminder, switched on)

Status: **released** 2026-12-15 at 22:53 UTC (`APPLY_OK`: two settings added to `runtime.env` on the running build `9012995de1f678699464247a19ec8a6786e46fff`); no site release with it; the last check passed at 23:00 UTC. Its roadmap entry reached the public site on 16 December 2026 at 00:28 UTC ([Site deployed](#site-deployed)).

## The owner's decisions

- **Owner answer 525.1a**, typed by the owner in the chat of the session that ran this release, on 15 December 2026 at about 22:38 UTC. Question 525, part 1, on the owner questions page (asked 15 December 2026 at 03:41 UTC): switch both settings on today; a card whose final check sends no safety-claims list waits for the daily test, as built.
- The decisions it carries out:
  - the owner, 17 November 2026: findings that pass AskRigor's checks show at once (`docs/design-decisions/atlas.md#publish-checked-findings`);
  - owner answer 490a with 2b, 10 December 2026: a finding tied to a declared safety claim waits for the daily quick-answer test, and the setting goes on with the next release (`docs/design-decisions/atlas.md#safety-claim-quote-check`);
  - owner answer 472a, 5 December 2026: the hint to inspect first moves from the account tool's description into discovery results (`docs/design-decisions/releases.md#tool-description-safety-review`).
- 525.1a also settles the case 490a left open. When a final check sends no safety-claims list at all (left out, not sent empty), every finding of that card waits for the daily test, as built. Not chosen: 525.1b (show them at once) and 525.1c (wait for draft 690).
- The design of 19 November 2026 kept the first setting off until the release marking an unconfirmed claim about a named person had shipped and read the findings already shown. That release shipped on 21 November 2026 and began its reading that evening (`docs/audits/2026-11-21-release-b-atlas-person-mark-production-release.md#first-readings`). Since then a newly published finding shows only once that reading has read it (`infra/living-evidence-production/README.md`, Atlas Release B).
- Not a pure-fix release: it changes what is public and when, so it went out on the owner's typed yes.

## What the release carries

- Exactly two lines appended to production's `/opt/askrigor/runtime.env`: `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled` and `ASKRIGOR_INSPECT_REMINDER=enabled`. No image, selector, Compose file, migration, role script, database row, site page, protocol, tool list or other setting changed.
- The running build, `9012995d` (the release of 13 December 2026), already reads both:
  - `apps/research-mcp/src/config.ts#atlasShowSavedFindingsFromEnv` accepts `enabled` after trimming;
  - `apps/research-mcp/src/research-call-recording.ts#inspectReminderEnabled` accepts exactly `enabled`, and never on `/mcp/gemini`.

  Both files, and `apps/research-mcp/src/findings/runtime.ts`, are identical at `9012995d` and at main `13b3a14d`.
- **What changes for people:**
  - **Saved findings show at once.** A finding from a saved findings card that passed the final check and the publication checks now shows on the Atlas pages the day it is saved. It is unreviewed, labelled "Not checked by supervisors yet", and stored as shown automatically (`shown_by` `automatic_showing`, migration 0041).
    - Still published and kept off every list for the daily quick-answer test: a finding the final check tied to a safety claim the answer declared, and every finding of a card whose tie can't be told. That covers a safety list left out (525.1a), cut short, sent in `later_inputs` or not found in the answer, and a final check from before the tie was signed.
    - Unchanged: held findings stay held; findings drawn from YouTube comments, paid private cards and earlier-notice cards publish nothing at the save; cards of the owner's development accounts publish nothing until an owner reviewer accepts or edits them (the 13 December release); a newly published finding shows only once the person-mark reading has read it.
    - Findings saved before the switch keep their state.
  - **The inspect reminder.** On ChatGPT (`/mcp`) and Claude (`/mcp/claude`), a discovery result opens with one sentence: "A research run on this account starts with manage_research_access, action inspect." It comes for an active account whose call record holds no `inspect` in the last hour, in the result's text and in its structured field `inspect_reminder`.
    - The discovery tools: `search_pubmed`, `search_europe_pmc`, `search_clinical_trials`, `search_youtube`, `search_youtube_comments`, `survey_youtube_community`, `scout_gemini_youtube_candidates`, `search_reddit_threads` and `search_research_frontiers`.
    - Each lookup may add up to 300 ms (`apps/research-mcp/src/tool-result.ts#INSPECT_REMINDER_WAIT_MS`); a failed or slow lookup gives the ordinary result. Gemini is unchanged.
- No app needs a refresh: the tool lists are byte for byte the 13 December release's.

## Protocol bytes

Unchanged: HRP 20.6.54 (2026-12-03, `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad`) and Universal 20.5.48 (2026-12-02, `0016ccbd9d3d638624df0200ad452375502dbf97d8aa93a1a9d54e1f1ff8a654`), checked in the image and served live.

## Server

- **Image.** `askrigor-research:9012995de1f678699464247a19ec8a6786e46fff`, ID `sha256:b4c704a854276591f68b6df34074b42b27684d64ce7f7c3fbb275d39a70f088c`. Unchanged: no image was built, loaded or tagged.
- **Before.** The server ran `9012995d` (image `sha256:b4c704a854276591f68b6df34074b42b27684d64ce7f7c3fbb275d39a70f088c`). The read-only check before the change confirmed that `compose.yaml` loads `runtime.env` for `research-mcp` and that every name in it reaches the container.
- **Prior state** (read-only, 22:49:13 UTC):
  - `research-mcp`, container `2784f5cb63c1`, healthy, started 2026-12-13 at 19:37:22 UTC by the 13 December release, with no restart since.
  - `runtime.env`: root `0600`, 8,880 bytes, 110 entries, no name twice, SHA-256 `903acb755f73bdc0d28807a8e23c4574188a16bc4cd8ac94c1f104415c0fb04a`. Neither release name was in it or in the container.
  - Every entry reached the container with an equal value; the container adds only `NODE_ENV`, `NODE_VERSION`, `PATH` and `YARN_VERSION`.
  - The selector `living-evidence-image.env` names `askrigor-research:9012995de1f678699464247a19ec8a6786e46fff`. `compose.yaml` (`0dca1807…`) and `compose.living-evidence.yaml` (`15d3cc3a…`) are the 13 December release's.
- **Change** (`host_apply.py apply 20261215T225329Z`, as root on the host; the laptop kit is `/home/joel/askrigor-releases/20261215-525-1a-settings`):
  - 22:53:31 UTC: preconditions and quiet window held; the backup was written (below); the two lines were written atomically. `runtime.env` stays root `0600`, now 112 entries, SHA-256 `c759afd039a0664f50e63d53bdc590b486c91c9162de003606a09e5dd6818132`.
  - 22:53:32: Compose rendered `research-mcp` with the same image and both names as `enabled`. It was recreated as the runbook recreates it, with both Compose files, project `askrigor` and the selector's image: `up -d --no-deps --no-build --force-recreate --pull never research-mcp`.
  - 22:53:33: the new container `00f64354496b` started; healthy at 22:53:40. `APPLY_OK` at 22:53:41.
  - Caddy kept its container and start time; PostgreSQL was not recreated (`--no-deps`).
- **Promotion.** The selector still names the deployed image. Nothing the promotion runner reads changed: it takes `living-evidence-writer.env`, not `runtime.env`. The oneshot was not started by hand. The timer's own run at 22:55:01 UTC, after the switch, completed with both queues `no_pending_promotion` and nothing failed. At 22:55:52 the timer was enabled and waiting, next at 23:00:08 UTC.

## Quiet window

At 22:49:13 UTC there had been no research call for 358 seconds, no Gemini sign-in or code was pending, and the app's log held no Gemini sign-in event from the last 10 minutes. The apply counted the same again at 22:53:31 UTC, as the 13 December kit did (`QUIET_OK`: no research call in 5 minutes, no pending Gemini sign-in or unused code, no Gemini sign-in event in 10 minutes), and went ahead without waiting.

## Rollback

- **The copy.** `/opt/askrigor/rollbacks/pre-525-1a-settings-20261215T225329Z/runtime.env`: folder root `0700`, file root `0600`, 8,880 bytes, SHA-256 `903acb755f73bdc0d28807a8e23c4574188a16bc4cd8ac94c1f104415c0fb04a`, equal to `runtime.env` before the change. It sits beside the earlier release checkpoints.
- **Both settings off:** `python3 -I /root/askrigor-release-525-1a/host_apply.py rollback /opt/askrigor/rollbacks/pre-525-1a-settings-20261215T225329Z`. It restores the copy and recreates `research-mcp` the same way. It then checks that both names are unset, that every other variable is as before, and loopback health. Not run.
- **One setting off:** remove its line from `runtime.env` (root `0600`, never printing the file) and recreate `research-mcp` with both Compose files, as above. Each turns off alone, with no migration, database step or app refresh.
- **What stays:** findings already shown stay on the pages until someone takes them down (the owner's `keep_for_research` or unpublishing). Each keeps its record as shown automatically (`shown_by`), so its page never says the quick-answer test showed it. With the reminder off, the next result comes without it.

## Migrations

None ran. The release changes two settings on the build already running, whose migrations, to 0058, ran on 13 December 2026.

## Boundaries

No grant, role, account or table changed. No row's content was read: the only queries were the quiet window's counts and the time of the last research call, in read-only transactions. `runtime.env` was listed by name only. No value was printed except the two release values, which are not secret. The copy is root-only.

## Deployed settings

- `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled`
- `ASKRIGOR_INSPECT_REMINDER=enabled`

Before the release neither name was in `runtime.env` or the container: both were unset, which is off. After it each appears once in `runtime.env`, as its last two lines. Inside the container, `printenv ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS ASKRIGOR_INSPECT_REMINDER` printed `enabled` twice: in the apply at 22:53:40 UTC, and again at 22:54:24 and 23:00:07. Every other variable is as before: the container environment's fingerprint without the two names was equal before and after. The in-image probe found each other switch state the 13 December record lists as that record lists it.

## Acceptance

- **In-image probe.** `IN_IMAGE_PROBE_OK`, 32 `ok` lines.
- **Catalog.** `PUBLIC_CATALOG_RECEIPT_OK`: `/mcp` 35 tools, `a1dbbc7c38bd74f7` (was `a1dbbc7c38bd74f7`); `/mcp/claude` 35 tools, `82bb63a8d377377c` (was `82bb63a8d377377c`); `/mcp/gemini` 24 tools, `fe05d881f42d591c` (was `fe05d881f42d591c`).
- **Health, through the public proxy.** Caddy's `mcp.askrigor.com` block, read first, sends every path to `research-mcp:3000` except one route of another project. At 22:54:21 UTC `https://mcp.askrigor.com/healthz` answered 200 `{"status":"ok","service":"askrigor-research","version":"0.1.0"}`. `/version` named build `9012995d` with HRP 20.6.54 and Universal 20.5.48 and their SHA-256. Loopback in the container gave the same at 22:53:41, and the public `/healthz` answered 200 again at 22:59:58.
- **In-image probe in full** (22:54:31 UTC, `release-525-1a-in-image-probe.mjs`): an in-memory client in the running container, with its environment, no network or model call and no account. It checked:
  - the build and both protocols;
  - each surface's list: 35, 35 and 24 tools, versions as above;
  - the stale-list notice for each app's list from before 13 December;
  - `load_protocol`, and the switch states;
  - both release names `enabled`, and the reminder's sentence;
  - `inspectReminderEnabled`: true on `/mcp` and `/mcp/claude`, false on `/mcp/gemini`;
  - `atlasShowSavedFindingsFromEnv()`: true.
- **Tool lists** (22:54:42 UTC):
  - The live `/mcp` list equals `tests/fixtures/frozen-tool-lists/mcp.json` once its three embedded list versions read as the fixture's wording, and the embedded version is `a1dbbc7c38bd74f7`.
  - `/mcp/gemini` equals `gemini.json` as served.
  - `/mcp/claude` refuses an anonymous request with its OAuth challenge, as before; the in-image probe and the connector checked its list.
  - Both public lists, as served, are byte for byte the 13 December release's receipts (SHA-256 `bed2b06f…` and `5c79d15d…`).
  - The Action schema still exposes only the two lesson routes.
- **Connector probe**, through Claude Code's AskRigor connector on the owner's development account (the Claude surface), between 22:54:42 and 22:55:26 UTC. `get_protocol_manifest` for `hrp` and for `universal`, with the `tool_list_version` its field description gives, `ad0494d60fd2376b`. It returned running HRP 20.6.54, Universal 20.5.48 and build `9012995d`, both manifests as above, sign-in accepted and research ready. `ad0494d60fd2376b` is the Claude list from before 13 December, so this client's copy is stale. The notice sits in the result text, which this client doesn't show; the in-image probe shows it for that version. The refresh is the owner's, in that client.
- **The inspect reminder, live.** One `search_pubmed` followed, at 22:55:26 UTC ("hand hygiene compliance hospital staff": 2 of 1,084 records, access complete). Its result carried the structured field `inspect_reminder`: "A research run on this account starts with manage_research_access, action inspect." So the account's call record held no `inspect` in the hour before. This client doesn't show the result text, so the sentence's place at its top was read in the code, not observed.
- **Saved findings shown at once: not yet observed.** No write tool was called, and no card had been saved since the switch. A save from the owner's development accounts can't show it: since 13 December their cards publish nothing until an owner reviewer accepts or edits them. The first real save by another free contributor account will show it, or not.

## Other acceptance

- **Plugin** (22:55:39 UTC): `PLUGIN_INSTALLED_NOT_CURRENT_OR_UNVERIFIED`, as on 13 December. The installed source reads back receipt `a00adfe6a53a37c96b7f820083b923b5b15855160e8752b4f15150a2ad26c0a2`, equal to the package's: no package file (`.codex-plugin/plugin.json`, `skills/`, `assets/`) differs between `9012995d` and main `13b3a14d`, and this release changes none. Codex lists no `askrigor@personal` registration and its cache can't be read, so package currency in Codex is unverified. Nothing was reinstalled.
- **Startup log:** two lines since the recreate, with no credential marker and no error.
- **Lessons** (22:52:11 UTC, `npm run lessons:status`): 102 open candidates, 0 needing review, 46 accepted but not incorporated, 62 incorporated or closed, 4 deletion eligible, and no lane item unrecorded.
- **Site:** no page changed. The roadmap's line for this release goes out with the next site release.
- **Custom GPT:** no editor step; the release changes no instruction, Action or tool.

### Not checked

- The reminder in a real ChatGPT chat, and the sentence's place in the result text in any client.
- A real save showing passing findings at once, and keeping a safety-claim finding, or a card with no safety list, for the daily test.
- The person-mark reading of findings shown at once from now on.
- The promotion oneshot by hand: the timer's own run after the switch passed.

## Site deployed

- **Owner answer 528a, 16 Dec 2026**, typed in chat; the option of question 528 on the owner questions page: "Yes, deploy askrigor.com from main now (a copy of the live site kept, then checks)." Site only: no image, `runtime.env`, database or Caddy configuration changed.
- **When.** Installed on 16 December 2026 at 00:28 UTC (the host's `date -u` read 00:28:28 at the start); `SITE_ACCEPTANCE_OK` at 00:28:58 UTC.
- **What changed live.** Only `site/roadmap/index.html` differs between the release served before, `9012995d` (13 December), and main `cebc705869a60cb4f9f1de9b89ef7b3e05f862c8`: this release's "15 December 2026" entry, the reworded quick-answer line (see Follow-ups) and the "13 December 2026" entry, which that day's record added after its site install. Every other page was already byte for byte main's, before and after.
- **Archive.** `askrigor-site-cebc705869a6.tar.gz`, made with `scripts/create-public-site-archive.sh` in a worktree at `cebc7058` (`npm run test:site`: 10 pages; `npm run test:site-deploy`: 32 tests passed): 344,040 bytes, SHA-256 `7a8a94de25c8088b22dfdd9a8027256f1ae65df1c1cf084736f23a839cab7018`. Its tar equals `git archive` of `cebc7058`'s `site` and `ops/public-site`.
- **Install.** The merge's `ops/public-site/install-public-site.sh` (SHA-256 `2c64fc7c…`, unchanged since `9012995d`), run from the root-only folder `/root/askrigor-release-cebc705869a6` behind the 13 December kit's quiet gate (5,582 seconds since the last research call). Only Caddy was recreated. Active release: `/opt/askrigor/site/releases/cebc705869a60cb4f9f1de9b89ef7b3e05f862c8`. The combined Caddyfile and the Compose overlay have the same fingerprints before and after (`31b6390001ecde0c`, `5f679cf0e41e8274`).
- **Copy of the live site.** `/opt/askrigor/rollbacks/site-pre-528a-cebc705869a6-20261216T002828Z` (root `0700`, files `0400`): `live-site.tar.gz`, the 17 files of `9012995d`'s served `site/`, 330,410 bytes, SHA-256 `b94029cb8df9ad430cf9c9516fdc98069947c23ebbdd43bb93400bddfc4d01ef`, with a per-file SHA-256 list checked against an extraction before the install, and the old `current` link. `releases/9012995de1f678699464247a19ec8a6786e46fff` also stays on the host.
- **Checks.** The installer's own: loopback and public MCP health, and the 10 site routes 200. Then, from the laptop: the 10 pages and `/robots.txt` answer 200, byte for byte equal to `cebc7058`'s `site/` files; `/roadmap` shows the 15 December 2026 entry and the reworded line; the Atlas answers and the support redirects as before; `https://mcp.askrigor.com/healthz` 200, and `/version` still names build `9012995d`; no error in Caddy's log since. `/roadmap/`, with the slash, answers 404 like the other slash forms; the page is at `/roadmap`.
- **Rollback** (not run): `bash /root/askrigor-release-cebc705869a6/site-install-host.sh rollback` installs `9012995d`'s pages (`askrigor-site-rollback-9012995de1f6.tar.gz`, SHA-256 `a0a44d90…`) as `9012995de1f678699464247a19ec8a6786e46fff-r2`. The laptop kit is `/home/joel/askrigor-releases/20261216-528a-site`.

## Follow-ups

- The first real save by a free contributor account that is not a development account: check that its passing findings show at once, and that any safety-claim finding, or every finding of a card with no safety list, waits. Question 525.1a planned this check on the owner's development account, where it can't show. The coordinator, at the next save.
- The first ChatGPT research run that skips `inspect` on an active account: check that the reminder opens a search result. The coordinator, in the owner's ChatGPT.
- Claude Code's AskRigor connector here still holds the Claude list from before 13 December (`ad0494d60fd2376b`). A refresh there is the owner's.
- Package currency in Codex is unverified, as on 13 December. A reinstall changes the owner's Codex profile, so it waits for him to ask.
- The live roadmap's "Why it works this way" still says a finding from AI research is shown only after the quick-answer test. Since this release that holds only for safety-claim findings and cards with no safety list. The pull request carrying this record rewords that line in a commit of its own; it goes live with the next site release.

## Switch report

The output of `npx tsx scripts/switches-report.mts docs/audits/2026-12-15-owner-answer-525-1a-settings-production-release.md` after this release:

## Still only for the owner's development accounts

20 switches in docs/switches.json are only for the owner's development accounts, or start on only for them. Each runs only while what switches it on holds.

- **research-planner** (`ASKRIGOR_RESEARCH_PLANNER`): Right after the quick answer is registered, AskRigor's own call to Claude plans the research: what the question is about, the one question to ask first or none, and the research tasks.
  Since: docs/audits/2026-11-13-research-planner-production-release.md#planner-settings. Finished: yes. Paid: 6 to 9 US cents and 10 to 22 seconds a plan on the test questions (docs/design-decisions/research.md#research-planner); at most USD 1.5 a day and 20 plans a day per account (docs/audits/2026-11-13-research-planner-production-release.md#planner-settings).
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
- **closing-comparison** (`ASKRIGOR_CLOSING_COMPARISON`): The note that closes a checked answer counts what was read of each study and says how, and shows the paper's own sentence where AskRigor finds it.
  Since: docs/audits/2026-11-29-owner-answer-442-production-release.md#dev-account-settings. Finished: yes. Paid: no: no model call; the replay on 8 saved answers cost $0 (docs/audits/2026-11-29-owner-answer-442-production-release.md#evidence-before-release).
  Next step, awaiting owner date: None decided: on 10 Dec 2026 the owner chose to keep it only for his dev accounts (owner answer 486 1b, docs/design-decisions/research.md#study-reading-counts); when it is next reviewed waits for his date.
- **claim-accounting** (`ASKRIGOR_CLAIM_ACCOUNTING`): The research menu accounts for each point of the quick answer a person would act on: a task covers it, or it is left out with a reason.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The measurement, before any release question (docs/design-decisions/research.md#register-actionable-claims).
- **hrp-core** (`ASKRIGOR_HRP_CORE`): Registering the quick answer hands over HRP's core, the exact text load_protocol serves, and the final check notes when no receipt shows it.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Test before and after in the owner's ChatGPT; a release question only if answers improve (docs/design-decisions/research.md#deliver-hrp-core).
- **plan-indirect** (`ASKRIGOR_PLAN_INDIRECT`): AskRigor's own plan reaches for evidence one step away where its searches found little direct evidence, and says it is indirect.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: it changes the planning call's rules, not its number.
  Next step: Test it: docs/design-decisions.md rules out shipping it untested (docs/design-decisions/research.md#indirect-evidence-search).
- **first-look** (`ASKRIGOR_FIRST_LOOK`): AskRigor's own planning call can give a question that needs the person's answers before research a first look: danger signs and one to three questions.
  Since: docs/audits/2026-12-02-owner-answer-460a-production-release.md#first-look. Finished: not tested yet. Paid: no call of its own: it is part of the planning call's reply (apps/research-mcp/src/first-look.ts#FIRST_LOOK_RUBRIC).
  Next step: Record how the trial is judged, then the owner's question about other accounts (docs/design-decisions/research.md#first-look).
- **evidence-explorer** (`ASKRIGOR_EVIDENCE_EXPLORER`): The final-check panel previews a filterable evidence explorer of each source's reading record and the quotes the check found.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The owner's question whether to switch it on for the dev accounts.
- **own-ai-planner** (`ASKRIGOR_OWN_AI_PLANNER`): Inside a dev account's own test window, the person's AI can submit the research plan itself instead of AskRigor's paid planning call, for a comparison.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: that arm makes no paid planning call (docs/design-decisions/spending.md#own-ai-planner-trial).
  Next step: The comparison, on the owner's yes (docs/design-decisions/spending.md#own-ai-planner-trial).
- **own-ai-plan-additions** (written into the code): In the own-AI arm of a dev account's test window that also sets ownAiPlanAdditions, after AskRigor accepts the plan the person's AI submitted, the paid planner proposes up to four tasks the plan is missing, marked as its additions and run on top of the AI's own tasks.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: yes: one paid planner call per registration, within the research planner's caps; about 4 to 9 US cents a call, not yet measured for this use (docs/superpowers/plans/2026-11-30-own-ai-planner-trial.md#what-the-third-arm-adds).
  Next step: The owner's maximum extra time (his question 506), then the comparison on his yes (docs/design-decisions/spending.md#own-ai-planner-trial).
- **plain-guidance** (`ASKRIGOR_PLAIN_GUIDANCE`): AskRigor's results say what a tool does and whose rule or setting applies, instead of giving the AI orders in the tool's own voice.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: The owner's yes to the words in the release question, then one research in his ChatGPT and one in his Claude with it on (docs/design-decisions/research.md#tool-result-explanations).
- **sense-check** (`ASKRIGOR_SENSE_CHECK`): The person's own AI has a fresh reader and a reader from another AI company check that its finished answer makes sense, and AskRigor checks their declared readings in code and sorts the flagged problems into items to fix and notes.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no: AskRigor makes no API call for it; the person's own AI runs both readers. Each submission reruns the ordinary final check, whose own readers, where they are on, can make a call (apps/research-mcp/src/sense-check.ts#SenseCheckMode).
  Next step: The owner's decision on which flagged problems must be fixed, the open points before the switch is set (docs/superpowers/plans/2026-12-10-w17d-sense-check-own-ai.md#before-enabling-sense-check), then a trial on the owner's development accounts.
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
- **developer-findings-review** (written into the code): A designated developer account's findings card remains private until a real hash-bound supervisor acceptance or edit; developer enrollment never marks it checked.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md#what-the-release-carries. Finished: yes. Paid: no.
  Next step, awaiting owner date: Verify the private-to-reviewed path on a real developer card: it stays private when saved, an acceptance or edit publishes it as checked, a rejection publishes nothing (infra/living-evidence-production/README.md#verify-developer-findings).

## Off for everyone

The release record: docs/audits/2026-12-15-owner-answer-525-1a-settings-production-release.md#deployed-settings.
No setting is verified off.
Deployment state is unknown for 27 of 29 settings. Record verified assignments as "- `NAME=value`" under "## Deployed settings".
