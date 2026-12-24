# Production release, 17 December 2026 (owner answer 532 1a and 2a: the next build, PR #712, migration 0060 and the site, with two trials on the development accounts)

Status: **released** 2026-12-17 at 06:02 UTC (`RELEASE_OK 6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`); the public site at 06:04 UTC; the last check passed at 06:37 UTC, a read of the promotion timer's own runs ([Server](#server)). This record's roadmap entry goes out with a later site install, from this record's merge ([Site deployed](#site-deployed)).

## The owner's decisions

- **Owner answer 532: 1a, 2a and 3a**, typed by the owner in the chat of the session that ran this release; that session's transcript records the message on 17 December 2026 at 04:37:11 UTC. Question 532 is on the owner questions page.
  - **1a:** release #712 as built: the server with database update 0060, then the site, each with a copy kept to roll back; then the checks, this record and the roadmap line. Not chosen: 1b (the server now, the site later) and 1c (not tonight).
  - **The same-depth trial, with 1a:** the question's "Still only for you" section said that with a yes to 1, `ASKRIGOR_SAME_DEPTH` goes to `trial`, inside a test window on the owner's development accounts only, for the measurement he chose on 15 December 2026 (owner answer 525.6a, `docs/design-decisions/final-check.md#same-depth`).
  - **2a:** `ASKRIGOR_HEALTH_DECLARATION=trial` on the owner's development accounts for a real try, then a short question to switch it on for everyone (`docs/design-decisions/final-check.md#health-declaration`). Not chosen: 2b (on for everyone at once) and 2c (the "doesn't fit" line taken out until the switch is on).
  - **3a:** one live test of the video reader after the release: one public YouTube video outside health, read once by Gemini from the owner's development account in ChatGPT, then AskRigor's final check. Still to come; it is not part of this release's acceptance.
- `ASKRIGOR_TABLE_FACTS` stays unset (off): question 532 said it stays off.
- Not a pure-fix release: public pages and the database change, so it went out on the owner's typed yes.

## What the release carries

Production ran `9012995de1f678699464247a19ec8a6786e46fff` (the release of 13 December 2026, recreated on the same image with two settings on 15 December). The release carries main at `6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`, the merge of PR #712 (the next build, 19 drafts), committed on 17 December 2026 at 04:40:47 UTC with parents `ea093f39` (main) and `caa69467`. Its tree, `db096c3d14155d4abee3bd831e66f88f5587ae0f`, equals that of the checked head `caa69467e15ebc36cf760825abe50fbb9ea62e79`, where all nine hosted checks passed (9,351 tests passed, 9 skipped). Main had not moved past `6c3c5b04` when this record was written, so nothing newer was left out.

Main's other merges since `9012995d` changed documents, tests, CI, scripts and the roadmap page, and no file under `apps/` or `packages/`: #689 (the 13 December release record), #694 (PostgreSQL acceptances by label or changed paths), #695 (protocol versions read from the manifest in tests), #693 (design decisions split by area), #692 (GPT worker instructions apart, stale state archived), #696 (the release-record script), #699 (the 15 December release record) and #707 (the site install of 16 December, added to the 15 December record).

The 19 drafts, each merged into the build at the reviewed head its merge commit names, grouped as question 532 listed them:

**People using AskRigor may notice**

- #658 at `20c92da5`: when a check, tool instruction or rule assumes something the question can't involve, the AI says so in one plain sentence and offers one report, shown first and sent only after a yes (Universal 20.5.49; owner answer 483a, 9 December 2026).
- #702 at `b143586f`: the AI can ask AskRigor to collect the claims in a public YouTube video on a question outside health; health videos are read as before, and a health reading that finds no claims points to the other reading, which counts the whole video again against the daily 8 hours.
- #704 at `d7e42c89`: after a save, the AI is told for each finding whether it is public (with its link), waiting for its privacy reading or not shown, and whether reviewers checked it, as the owner asked on 2 December; a repeated save reads only its own card.
- #709 at `14cb62d3`: the final check stops contradicting itself when the AI read a paper in full through another tool; that reading stays a lead and gets no AskRigor credit.
- #705 at `839e484f`: when the AI drafts a bug report, it is asked for the general fault behind it and a made-up case in another field, in the owner's approved sentence.
- #710 at `3dcd3dff`: when AskRigor refuses a lesson's category or a public-copy search, it gives the allowed values so the AI can correct the call.

**On askrigor.com, with the site install**

- #659 at `00167108`, then its page fixes at `f7e0803a`: the home page's "Who to trust, and how" section, a menu link on every page, and the new page How well it works (the owner's request of 9 December).
- #572 at `8378ebf6`: the Add page says "In Grok: not yet".
- #573 at `cadda069`, then its page fixes at `6486b82f`: the Support page: what a pledge buys, with the rough $10-per-fix estimate the owner chose to keep on 10 December; how to report a bug from ChatGPT, Claude and Gemini; the open-bug count; sharing what you tried; a forum to come.

**Only the owner would notice**

- #690 at `9491d425`: each accept, edit or reject of a findings card records which login made it; the review list stops saying "publishing did not complete" after a takeover; a takeover needs exactly the content that was inspected; a paid-private card that is forgotten and filed again stays private. Database update `0060_atlas_reviewed_duplicate_hash`.

**Nobody would notice**

- #660 at `c000cb63`: the outside-health declaration, behind `ASKRIGOR_HEALTH_DECLARATION` (now `trial`: [Deployed settings](#deployed-settings)).
- #701 at `7b7a55a0`: the same-reading-depth trial, behind `ASKRIGOR_SAME_DEPTH` (now `trial`; development accounts only, even when on).
- #681 at `85eaf818`: facts from a paper's own tables, behind `ASKRIGOR_TABLE_FACTS` (unset, off); it brings the package parse5 8.0.1.
- #697 at `37df0194`: a developer script that measures the tool lists.
- #643 at `b325d463`: a document on how Cochrane's 1.27 funding figure was calculated.
- #655 at `9c89e209`: answer-quality and speed experiment plans and data.
- #578 at `5a03f835`: a design document for the planner comparison and credits.
- #706 at `5b2dbddc`, squashed: a document on who moved first in 19 European safety withdrawals.
- #644 at `1bc72e46`, squashed: a document on organisations' track records and vaccine withdrawals.

Also:

- No tool list changed: the frozen fixtures at `6c3c5b04` are byte for byte `9012995d`'s. No app needs a refresh. Four rows joined `docs/tool-list-changes-waiting.md` for a later batch.
- Universal goes from 20.5.48 to 20.5.49 (#658: one paragraph in corrections_and_calibration and its revision note); HRP is unchanged.
- The plugin package (`.codex-plugin/plugin.json`, `skills/`, `assets/`) is unchanged since `4f8f60a1`.

## Protocol bytes

Changed from HRP 20.6.54 (2026-12-03, `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad`) and Universal 20.5.48 (2026-12-02, `0016ccbd9d3d638624df0200ad452375502dbf97d8aa93a1a9d54e1f1ff8a654`): HRP 20.6.54 (2026-12-03, `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad`) and Universal 20.5.49 (2026-12-09, `86d616c401b60f3c57c363e9a8a481e6868dc28b1d3002082ead53437ec5df31`), checked in the image and served live.

## Server

- **Image.** `askrigor-research:6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`, ID `sha256:1fb1a0328c710022d9767fddfd2a167ecb6a5fbfe509b53198dddc777d72c8e1`. Built on the laptop from an exact `git archive` of the merge (`source.tar.gz`: 13,282,271 bytes, SHA-256 `ebce1c84a57b7c42ff39f070473374b4327d353bda77898a830b06eb94dbed49`). Archive `image.tar.gz`: 125,944,547 bytes, SHA-256 `6d65e8cd1d9cfdb0e311d8e249f0de005307bba71aedcda79135b877bb8c2062`. Staged with 13 checksum lines passing.
  - The build ran from 04:54:48 to 04:56:30 UTC, from the archive checked file by file against the merge (5,186 files), with the 13 December kit's flags (`--pull=false --platform linux/amd64`, label = the merge, no build arguments); the image runs as `node` in `/app`. Read in the image: both protocol files, every migration file (57, the last `0060`) and the switch registry.
  - After `docker load`, apply checked the loaded image's ID, platform, label, user and working directory before the checkpoint.
- **Before.** The server ran `9012995d` (image `sha256:b4c704a854276591f68b6df34074b42b27684d64ce7f7c3fbb275d39a70f088c`), released on 13 December at 19:37 UTC and recreated on the same image on 15 December at 22:53 UTC. The site served `cebc7058` (16 December, 00:28 UTC).
- **Prior state** (read-only, 05:30 UTC):
  - `research-mcp` ran label and image `9012995de1f678699464247a19ec8a6786e46fff`, `sha256:b4c704a8…`; the selector `/opt/askrigor/living-evidence-image.env` named `askrigor-research:9012995de1f678699464247a19ec8a6786e46fff`; the site was `/opt/askrigor/site/releases/cebc705869a60cb4f9f1de9b89ef7b3e05f862c8/site`.
  - The review-role script was `9012995d`'s (`d5d9a2d776f6649de2d9133447eeec3b4a9789990b718391d25190b6b02f2feb`) and the access-role script `f325fb86…`; `compose.yaml` (`0dca1807…`) and `compose.living-evidence.yaml` (`15d3cc3a…`) were the 13 December release's.
  - The promotion timer was active, waiting and enabled; the promotion and export services were inactive.
  - 57 GB were free on the host's disk; no checkpoint or staging folder for this release existed yet.
- **Apply** (`deploy_host.py apply`, as root on the host from `/root/askrigor-release-6c3c5b04f29a`; the laptop kit is `/home/joel/askrigor-releases/20261217-532a-712`). It started at 06:01:32 UTC, after a separate preflight from 06:01:27 (`PREFLIGHT_OK`, `MODE_EXIT preflight 0`), and printed, in order:
  1. the preflight twice, before and after loading the image: `QUIET_OK`, `PROMOTION_AS_FOUND` (below), `CAPACITY` (database 136,490,131 bytes; 61,048,160,256 bytes free before the load and 60,797,214,720 after, 1,483,212,217 needed; statement and parameter logging off) and `PREFLIGHT_OK read-only baseline, settings, migration ledger, capacity, candidate Compose, Caddy, SQL, systemd and HTTP`;
  2. `ROLLBACK_READY` and `DUMP_OK` ([Rollback](#rollback)), then `QUIET_OK` once more before the automatic rollback was armed;
  3. `PROMOTION_TIMER_STOPPED` (below);
  4. `MIGRATIONS_OK` and `OBJECTS_OK` ([Migrations](#migrations));
  5. `REVIEW_ROLE_PROVISIONED` and `REVIEW_GRANTS_OK` ([Boundaries](#boundaries));
  6. `runtime.env` with the new build and the two new lines, the selector naming the release, and `research-mcp` recreated: the new container started at 06:02:30 UTC (its `docker inspect` start time, which the deploying session read at 06:03 UTC). Then `HTTP_OK exact build and manifests via loopback and public Caddy; active Caddy config preserved`;
  7. `PROMOTION_ONESHOT_OK`, `PROMOTION_TIMER_OK` and `HTTP_OK` again (below);
  8. `SELECTOR_BOUND …`, `RELEASE_OK 6c3c5b04f29af7134ccbe9f2d89f7d349b82e039` and `MODE_EXIT apply 0`. The log closed at 06:02:44 UTC.
- **Promotion timer.** `askrigor-research-promotion.timer` was found active, waiting and enabled, by the read-only host read at 05:30 UTC and by preflight: `PROMOTION_AS_FOUND {"next": "Thu 2026-12-17 06:05:04 UTC", "timer_active": "active", "timer_sub": "waiting", "timer_unit_file": "enabled"}`. An earlier read in the deploying session had said "inactive": it queried `askrigor-living-evidence-promotion.timer`, a unit name that does not exist. The kit was re-planned on the 05:30 read before any production change, so AGENTS.md's promotion steps applied in full:
  - stopped for the migration and the switch, its unit file left enabled: `PROMOTION_TIMER_STOPPED for the migration and the switch; unit file enabled; no run in progress or queued; the last run a success`;
  - the selector bound to the release image, so it now names `askrigor-research:6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`;
  - the hardened oneshot run once by hand on the release image, after it served and passed its checks: `PROMOTION_ONESHOT_OK {"atlas_findings": "no_pending_promotion", "contribution": "no_pending_promotion"}`;
  - the timer started again, with its next trigger ahead: `PROMOTION_TIMER_OK next=Thu 2026-12-17 06:05:06 UTC`;
  - `SELECTOR_BOUND askrigor-research:6c3c5b04f29af7134ccbe9f2d89f7d349b82e039; the oneshot ran once on it by hand; the timer is enabled and waiting again`;
  - after the release, a read-only read on the host by the deploying session at 06:37 UTC: `askrigor-research-promotion.timer` loaded, active, waiting and enabled, its next trigger at 06:40:02 UTC; the promotion service ran and finished at 06:25:10, 06:30:16 and 06:35:17 UTC, each time with both queues' admin receipts `status: complete`. The lines read held no earlier run, the one due at 06:05:06 UTC included.

## Quiet window

Preflight, from 06:01:27 UTC, found the window quiet at once: `QUIET_OK zero calls in 5m, zero pending sign-ins/codes, zero sign-in events in 10m` (no research call in 5 minutes, no pending Gemini sign-in or unused code, and no Gemini sign-in event in 10 minutes). Apply counted the same three more times, before and after loading the image and after the dump, before arming the automatic rollback; none had to wait. The site install's own gate, at 06:04:12 UTC, found 6,212 seconds since the newest research call.

## Rollback

- **The checkpoint.** `ROLLBACK_READY /opt/askrigor/rollbacks/pre-6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`: runtime.env, the selector, both Compose files, the review-role script as found and `transaction.json`. The rollback image is tagged `askrigor-research:rollback-pre-6c3c5b04f29a`.
- **The dump.** `DUMP_OK`: 27,630,949 bytes, SHA-256 beginning `acfcdd1ccf87706b`, a logical dump of schema `living_evidence` in the checkpoint, without the data of `research_error_log`, `research_full_call_log` and `research_full_call_log_erasures`. The local rehearsal's dump, at 05:49 UTC, was 1,058,031 bytes.
- **Server rollback** (not run): `python3 run-release-mode.py rollback` from the laptop kit, which runs `deploy_host.py rollback` from `/root/askrigor-release-6c3c5b04f29a`. In order:
  - it stops and disables the exact promotion timer, stops a running or queued oneshot and removes only its fixed runner container;
  - it restores runtime.env (the old build, without the two new lines) and the selector;
  - it writes and runs `9012995d`'s review-role script (`d5d9a2d7…`), then revokes the three new functions from the review role, before the old image serves (the README's steps for a build before migration 0060);
  - it recreates `research-mcp` on `askrigor-research:9012995de1f678699464247a19ec8a6786e46fff` and checks HTTP;
  - it keeps migration 0060, which is additive (the old build's own migrate ran complete on the migrated database in the rehearsal), and deletes no proposal, promotion intent, receipt, Atlas decision or canonical evidence.

  The timer stays disabled after a rollback; re-enabling it on `9012995d` takes one manual oneshot run first (the kit's RUNBOOK).
- **One trial off:** remove its line from `runtime.env` (never printing the file) and recreate `research-mcp` with both Compose files. Unset is off for both; each turns off alone, with no migration, database step or app refresh.
- **The site:** see [Site deployed](#site-deployed).

## Migrations

`MIGRATIONS_OK 0060_atlas_reviewed_duplicate_hash=a7775502061b6331; 0049 and 0053 to 0058 unchanged`: one new migration.

| Migration | SHA-256 |
| --- | --- |
| `0060_atlas_reviewed_duplicate_hash` | `a7775502061b6331ff6748e8c9edcd307fa0485de0c13973b5813349be5b7ecd` |

- `OBJECTS_OK two nullable columns, three new functions, publish_atlas_findings replaced, the two old review functions kept, no PUBLIC EXECUTE; marked decisions 0`. The three new functions are SECURITY DEFINER.
- Migrate ran with standard input closed and without `ASKRIGOR_DEV_ACCOUNT_KEYS`: only 0055's first run reads it, and the ledger has held 0055 since 13 December.
- Rehearsed on the laptop on a throwaway PostgreSQL 17.6, the production pin: `REHEARSAL_OK`, last at 05:49 UTC, including `9012995d`'s own migrate on the migrated database (complete) and a resume that found 1 of 1 release migration already recorded.

## Boundaries

- **The review role.** The merge's `infra/living-evidence-production/provision-research-review-role.sh` (`a70f71fadd3b0e159f4ec2557e516b765b4ede8b26f712486d8f01a145159923`) was written in place over `9012995d`'s, its SHA-256 checked on the host and inside the database container, and run after the migration, before the new image served: `REVIEW_ROLE_PROVISIONED {"ALTER ROLE": 3, "DO": 1, "GRANT": 73, "REVOKE": 9}`.
- `REVIEW_GRANTS_OK the review role runs inspect_atlas_cards_with_role, decide_atlas_card_item_with_role and atlas_published_positions, no longer the two old review functions; the runtime and reader roles none of the three`.
- Between the role step and the switch, inside the quiet window, the old server's two review calls were no longer granted; only the owner's findings review uses them.
- The access-role script is unchanged (`f325fb86…`) and was only checked.
- No row's content was read: the kit read catalog facts, the quiet window's counts, the migration ledger and a count of decisions using the new columns (0). No value from runtime.env or the container was printed except the build and the switch states in the probe; `ASKRIGOR_GEMINI_BILLING` and the reviewer subject were checked as present only.

## Deployed settings

- `ASKRIGOR_BUILD_COMMIT=6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`
- `ASKRIGOR_FULL_PROTOCOL=on`
- `ASKRIGOR_ATLAS_RESEARCH_REQUESTS=enabled`
- `ASKRIGOR_FIRST_LOOK=enabled`
- `ASKRIGOR_GEMINI_FINAL_CHECK=on`
- `ASKRIGOR_CLOSING_COMPARISON=dev`
- `ASKRIGOR_INSPECT_REMINDER=enabled`
- `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS=enabled`
- `ASKRIGOR_SAME_DEPTH=trial`
- `ASKRIGOR_HEALTH_DECLARATION=trial`

Apply checked each value above exactly, in `runtime.env` and in the running container, after the switch, and the container's environment fingerprint, minus the three changed names, equalled the one read before it. The in-image probe read each again at 06:03 UTC.

- `ASKRIGOR_SAME_DEPTH=trial` (owner answer 532 1a) and `ASKRIGOR_HEALTH_DECLARATION=trial` (owner answer 532 2a) are new lines in runtime.env; before the release neither was set, which is off. `trial` holds only for one of the owner's development accounts inside a test window opened through `manage_research_access`. The probe read the running code's rule as `dev+window=true dev+no-window=false other+window=false other+no-window=false`, and the modes as `same depth trial, health declaration trial, table facts off`.
- `ASKRIGOR_BUILD_COMMIT` went from `9012995de1f678699464247a19ec8a6786e46fff` to the merge.
- The other seven were kept as they were: `ASKRIGOR_FULL_PROTOCOL` (owner answer 486 2a), `ASKRIGOR_ATLAS_RESEARCH_REQUESTS` (the owner, 2 December), `ASKRIGOR_FIRST_LOOK` (owner answer 461a), `ASKRIGOR_GEMINI_FINAL_CHECK` (on since 30 November), `ASKRIGOR_CLOSING_COMPARISON` (owner answer 486 1b), and `ASKRIGOR_INSPECT_REMINDER` and `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS` (owner answer 525.1a).
- `ASKRIGOR_TABLE_FACTS`, `ASKRIGOR_EVIDENCE_EXPLORER`, `ASKRIGOR_OWN_AI_PLANNER`, `ASKRIGOR_PLAIN_GUIDANCE` and `ASKRIGOR_SENSE_CHECK` are unset (off), checked.
- `ASKRIGOR_GEMINI_BILLING` and `ASKRIGOR_OAUTH_ADDITIONAL_FINDINGS_REVIEWER_SUBJECT` are each set once, their values never read out; the probe found the reviewer subject distinct from the primary owner's.
- The two development-account references are unchanged.

## Acceptance

- **In-image probe.** `IN_IMAGE_PROBE_OK`, 39 `ok` lines.
- **Catalog.** `PUBLIC_CATALOG_RECEIPT_OK`: `/mcp` 35 tools, `a1dbbc7c38bd74f7` (was `a1dbbc7c38bd74f7`); `/mcp/claude` 35 tools, `82bb63a8d377377c` (was `82bb63a8d377377c`); `/mcp/gemini` 24 tools, `fe05d881f42d591c` (was `fe05d881f42d591c`).
- **No app refresh.** No tool list changed, so no app needs one: the receipt's `refresh_needed` is false for ChatGPT, Claude and Gemini.
- **In-image probe in full** (06:03 UTC, `release-532a-in-image-probe.mjs`): an in-memory client in the running container, with its environment, no network or model call and no account. It checked:
  - the build and both protocols;
  - each surface's list, with the tool counts and versions of the catalog line above, and Gemini's research note on every one of its changed tools;
  - `get_protocol_manifest` on each surface: no stale-list notice with the current list, and the notice with that surface's list from before 13 December;
  - `load_protocol` (the HRP index);
  - each setting's state, the billing and reviewer settings only as set;
  - `inspectReminderEnabled`: true on `/mcp` and `/mcp/claude`, false on `/mcp/gemini`, with the reminder's sentence; `atlasShowSavedFindingsFromEnv()`: true;
  - the modes as the code reads them, and the `trial` rule ([Deployed settings](#deployed-settings)).
- **Catalog in full** (06:04:54 UTC, anonymous, from the laptop):
  - `/mcp` equals `tests/fixtures/frozen-tool-lists/mcp.json` with its three `tool_list_version` descriptions set back to the fixture's wording, and embeds `a1dbbc7c38bd74f7` in them; `/mcp/gemini` equals `gemini.json` as served.
  - `/mcp/claude` refuses an anonymous initialize with its OAuth challenge (401), as before; the in-image probe and the connector probe checked its list.
  - `serverInfo.version` is `0.1.0+hrp.20.6.54.universal.20.5.49.build.6c3c5b04f29af7134ccbe9f2d89f7d349b82e039` on `/mcp` and `/mcp/gemini`, and `/version` names the build and both protocols.
  - The Action schema still exposes only the two lesson routes.
- **Health and HTTP.** Apply's `HTTP_OK`, twice: the exact build and manifests through loopback and the public Caddy, with Caddy's active configuration as before. After the site install, at 06:04:36 UTC, `https://mcp.askrigor.com/healthz` answered 200 and `/version` named build `6c3c5b04`.
- **Connector probe** (06:05 UTC), through Claude Code's AskRigor connector in the deploying session, the Claude surface: `get_protocol_manifest` for `hrp` and for `universal`, read-only, with the `tool_list_version` its description gives. It returned running HRP 20.6.54, Universal 20.5.49 and build `6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`; both manifests matched (HRP 20.6.54, 2026-12-03, `68ec571f…`; Universal 20.5.49, 2026-12-09, `86d616c4…`); sign-in accepted and research access ready: `CONNECTOR_PROBE_OK`.
  - **One difference from the kit's expectation.** The kit expected this client's description to give `82bb63a8d377377c`, unchanged since 13 December, and no notice. It gave `ad0494d60fd2376b`, the Claude list from before 13 December, and no stale-list notice appeared, although that version was sent. In the running container, the in-image probe got the notice for that version on `/mcp/claude`. Why it did not appear here was not investigated in this release; acceptance rests on the running versions and manifests, which matched.

## Other acceptance

- **Plugin** (06:05:29 UTC): `PLUGIN_INSTALLED_NOT_CURRENT_OR_UNVERIFIED`, as on 13 and 15 December. The installed source reads back receipt `a00adfe6a53a37c96b7f820083b923b5b15855160e8752b4f15150a2ad26c0a2` exactly, equal to the package's: no package file (`.codex-plugin/plugin.json`, `skills/`, `assets/`) differs between `4f8f60a1` and `6c3c5b04`. Codex's cache copy can't be read and Codex lists no `askrigor@personal` registration, so package currency in Codex is unverified. Nothing was reinstalled: a reinstall changes the owner's Codex profile, so it waits for him to ask.
- **Site:** installed and accepted ([Site deployed](#site-deployed)).
- **Custom GPT:** no editor step; no instruction, Action or tool changed.

### Not checked

- **3a, the live Gemini video test.** Still to come: one public YouTube video outside health, from the owner's development account in ChatGPT.
- **Either trial in a real chat:** not part of this release's checks.
- **The release's answer changes in a real chat:** the "doesn't fit" line (#658), the claims of a video outside health (#702) and the save statuses (#704) were not observed by this release's checks.
- **The rest of the RUNBOOK's check by hand afterwards:** the 06:37 UTC read ([Server](#server)) shows the timer and its runs from 06:25:10 UTC. No later read shows the selector or the container's health, and none shows the run due at 06:05:06 UTC.
- **The lessons queue before the release:** the kit holds no `npm run lessons:status` receipt.
- **This record's roadmap entry on the live site:** it goes out with a later site install.

## Site deployed

- **When.** The site check before the install ran at 06:04:10 UTC (`SITE_BEFORE_RECORDED`). The install started at 06:04:12 UTC (the host's `date -u`); Caddy was recreated at 06:04:14, and the log closed at 06:04:17 with `SITE_HOST_INSTALL_DONE 6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`. `SITE_ACCEPTANCE_OK` at 06:04:36 UTC.
- **Install.** The merge's `ops/public-site/install-public-site.sh` (SHA-256 `6277bcce32a23472cca939fc8c4272c442b86348f37aa28d89baf99dabb670d7`), run from the root-only folder `/root/askrigor-release-6c3c5b04f29a` after the research server was confirmed on `6c3c5b04` and askrigor.com on `cebc7058`, behind the quiet gate above. Only Caddy was recreated; `research-mcp` stayed up and healthy. Active release: `/opt/askrigor/site/releases/6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`. The Caddyfile's fingerprint went from `31b6390001ecde0c` to `9ae76626443304b3` (the new `/how-well-it-works` route); `compose.site.yaml` stayed `5f679cf0e41e8274`.
- **Archive.** `askrigor-site-6c3c5b04f29a.tar.gz`: 348,631 bytes, SHA-256 `0722d1a20a6dd4fdc1224e69b6f9ed86bda4906287a31e6014028a294c4825a4`. Its tar equals `git archive` of `6c3c5b04`'s `site` and `ops/public-site` (`npm run test:site`: 11 pages).
- **What changed live.** The new page `/how-well-it-works` (404 before, 200 after). Changed: the home page, `/add`, `/compare`, `/compare/free-chatgpt`, `/how-to-research`, `/privacy`, `/roadmap`, `/sign-in-help`, `/support` and `/terms`. The privacy, terms and sign-in help pages changed only by the new menu link. `/robots.txt` is unchanged.
- **Copy of the live site.** `/opt/askrigor/rollbacks/site-pre-532a-6c3c5b04f29a-20261217T060412Z` (folder root `0700`, files `0400`): `BACKUP_OK`, 17 files, `live-site.tar.gz` 330,768 bytes, SHA-256 `01d497535ab6cdeb77442f6b9f63f54489808c6135f5ca15a4f1c6f1c0ae5124`.
- **Checks** (from the laptop, after the install): the 11 pages and `/robots.txt` answer 200, byte for byte equal to the merge's files, and `/how-well-it-works` among them; the home page's "Who to trust, and how" heading and its link to the new page, and the new page's heading "How well AskRigor catches errors"; the Atlas answers, the research-requests sentence (no email address) and the support redirects as before; `https://mcp.askrigor.com/healthz` 200 and `/version` on the release build.
- **Rollback** (not run): `bash /root/askrigor-release-6c3c5b04f29a/site-install-host.sh rollback` installs `cebc7058`'s pages with `cebc7058`'s own installer (`2c64fc7c…`) and archive (`askrigor-site-rollback-cebc705869a6.tar.gz`, 344,040 bytes, SHA-256 `7a8a94de25c8088b22dfdd9a8027256f1ae65df1c1cf084736f23a839cab7018`) as `cebc705869a60cb4f9f1de9b89ef7b3e05f862c8-r2`, with the Caddyfile rendered without the new route. A full rollback takes the site first, then the server.
- **The roadmap.** This record's "17 December 2026" entry is in the pull request carrying this record; it reaches askrigor.com with the next site install from main.

## Follow-ups

- **3a:** the live Gemini video test, from the owner's development account in ChatGPT, with #702's steps: a short public video outside health, `extract_youtube_video_claims` with `later_inputs.claim_domain: "other"`, its continuation while Gemini reads, then `finalize_research`. The coordinator, next.
- **The outside-health trial:** a real try in a test window on the owner's development accounts, then the owner's short question whether it goes on for every account (owner answer 532 2a). The coordinator.
- **The same-depth trial:** the measurement against the two controls before a release decision (owner answer 525.6a). The coordinator.
- **The connector probe's missing notice:** find out why Claude Code's connector showed no stale-list notice for its list from before 13 December. That client still holds `ad0494d60fd2376b`; a refresh there is the owner's.
- **The plugin:** package currency in Codex is unverified, with its registration missing since 7 December. Re-registering changes the owner's Codex profile, so it waits for him to ask.
- **The roadmap entry** for 17 December reaches askrigor.com with the next site install.

## Switch report

The output of `npx tsx scripts/switches-report.mts docs/audits/2026-12-17-owner-answer-532a-production-release.md` after this release:

## Still only for the owner's development accounts

23 switches in docs/switches.json are only for the owner's development accounts, or start on only for them. Each runs only while what switches it on holds.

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
  Next step: Test before and after in the owner's ChatGPT; a release question only if answers improve (docs/design-decisions/research.md#deliver-hrp-core).
- **same-depth** (`ASKRIGOR_SAME_DEPTH`): The plan covers downsides and alternatives. The final check shows how many sources on each side were read in full.
  Since: docs/audits/2026-12-17-owner-answer-532a-production-release.md#deployed-settings. Finished: not tested yet. Paid: no extra model calls.
  Next step: Measure the trial against the two controls before a release decision.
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
- **developer-findings-review** (written into the code): A designated developer account's findings card remains private until a real hash-bound supervisor acceptance or edit; developer enrollment never marks it checked.
  Since: docs/audits/2026-12-13-research-record-and-reviewer-production-release.md#what-the-release-carries. Finished: yes. Paid: no.
  Next step, awaiting owner date: Verify the private-to-reviewed path on a real developer card: it stays private when saved, an acceptance or edit publishes it as checked, a rejection publishes nothing (infra/living-evidence-production/README.md#verify-developer-findings).

## Off for everyone

The release record: docs/audits/2026-12-17-owner-answer-532a-production-release.md#deployed-settings.
No setting is verified off.
Deployment state is unknown for 24 of 29 settings. Record verified assignments as "- `NAME=value`" under "## Deployed settings".
