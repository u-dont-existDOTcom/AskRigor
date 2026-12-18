# Production release, 18 December 2026 (owner answers 537 1a, 2a and 3a and 539 1a: the next build, PR #726, migration 0062, the maintainer login and the site, with the shorter ChatGPT list for the development accounts)

Status: **released** 2026-12-18 at 02:17 UTC (`RELEASE_OK 3fca76b5b6744d75d7823c488193975a6286f358`); the public site at 02:19 UTC; the last check passed at 02:20 UTC, the connector probe ([Acceptance](#acceptance)). This record's roadmap entry goes out with a later site install, from this record's merge ([Site deployed](#site-deployed)).

## The owner's decisions

- **Owner answer 537: 1a, 2a and 3a**, typed by the owner in the chat of the session that ran this release; that session's transcript records the message on 18 December 2026 at 00:17:34 UTC. Question 537 is on the owner questions page.
  - **1a:** release #726 as built, that day: the server with database update 0062, #556's login and timer, and the site, each with a copy kept to roll back; then the plugin check (a reinstall in his Codex only if he asks), this record and the roadmap line. Not chosen: 1b (without #700 and #708) and 1c (not that day).
  - **2a:** the privacy page's new words for the coordinator sessions say how long their transcripts are really kept: they stay on the owner's computer and are not deleted automatically. With them come the sentence on the sessions' full access to the server, "entries" for what the login shows, and Anthropic in the list of outside providers. Not chosen: 2b (keep the 30 days and delete the laptop's older transcripts) and 2c (hold #556).
  - **3a:** open the shorter ChatGPT list (#698) at `/mcp/lean` for his development accounts: he adds a second AskRigor connector at that address in ChatGPT, and the same questions run through both, judged blind. Not chosen: 3b (keep it closed) and 3c (take #698 out).
- **Owner answer 539: 1a**, in the same chat; the transcript records it at 01:09:17 UTC. Three more sentences on the privacy page, so that it agrees with 2a: the error log's entries are deleted from AskRigor's server within 30 days, what a session read can stay in its transcripts after the server's copy is deleted, and every entry is deleted from the server within 30 days. Then #726 released with #556 that day. Not chosen: 1b (release without #556).
- `ASKRIGOR_DECISION_MAP` and `ASKRIGOR_OPEN_WORK` stay unset (off): question 537 said the build's new switches arrive off, and only 3a opens the third.
- The two trials of 17 December stay as they were: `ASKRIGOR_SAME_DEPTH=trial` and `ASKRIGOR_HEALTH_DECLARATION=trial`.
- Not a pure-fix release: research rules, a public privacy page and the database change, so it went out on the owner's typed yes.

## What the release carries

Production ran `6c3c5b04f29af7134ccbe9f2d89f7d349b82e039` (the release of 17 December 2026). The release carries main at `3fca76b5b6744d75d7823c488193975a6286f358`, the merge of PR #726 (the next build, 14 drafts), committed on 18 December 2026 at 01:13:18 UTC with parents `aa40b6bb` (main) and `652023b0`. Its tree, `cba27f92c1870a0ae4a02c00b3c027781129dce4`, equals that of the checked head `652023b0c2c7dd5fa14521649a67d2b2894d30f7`, where all nine hosted checks passed (9,566 tests passed, 10 skipped). Main had not moved past `3fca76b5` when this record was written, so nothing newer was left out.

Main's other merge since `6c3c5b04` is #724 (the 17 December release record and its roadmap line), which changed documents and the roadmap page only; that page went out with a site-only install on 17 December at 07:06 UTC.

The 14 drafts, each merged into the build at the reviewed head its merge commit names, grouped as question 537 listed them:

**People using AskRigor may notice**

- #680 at `16af899d`, then its fix at `35c1aa4b`: beside each source's first use as evidence, the answer says how it was read (all of it, part of it, only a summary or a search result, or not read) and, for a study, whether AskRigor audited its methods; the AI's own reading of a link AskRigor has no record of is marked "unseen by AskRigor", which the final check asks for (owner answers 493 and 519a, 10 to 12 December 2026; HRP 20.6.57 and Universal 20.5.50). The fix stops it saying a video's comments were read when they weren't shown.
- #700 at `19151050`: HRP 20.6.55: how much individual results vary in a trial (SpreadOfIndividualResults, replaced), trials in one person (`n_of_1_trial`) and one sentence on stopping and restarting a treatment (RechallengeWeight) (owner answers 491a, 496a, 525.5a and 531a, 10 to 16 December 2026).
- #708 at `b6593161`: HRP 20.6.56: five new rules (MinimalImportantDifferenceAndCoreOutcomes, AIPerformanceClaims, ResultsThatDependOnAnalysisChoices, MissingStudiesAndPredictionIntervals, LowPowerOverstatesSignificantEffects) and a passage on estimating a probability from comparable cases in RiskAdjectiveRequiresReferenceClass (owner answer 525.7a, 15 December 2026).
- #715 at `38cdf592`: when no open copy is found after a declared public-copy search, the result says the declaration doesn't show the search ran, and what to run or pass next.
- #716 at `53723315`: a partial full-text extraction is explained.
- #717 at `62fd968b`: those full-text next steps and the source-reading notes also in the structured result, for apps that read only that part.
- #719 at `36575dea`: an unread paper's limits say what AskRigor's routes observed (no open copy they could read in full, or a copy that needs a login), not that no copy exists, and remind the AI to run the exact-title and DOI search if it didn't.
- #723 at `2eadfa2d`: a study with a verified full reading is reported as read in full, its methods not audited by AskRigor, instead of with its earlier lead's limits.
- #725 at `090d5d01`: when the plan recommends reading a video, it tells the AI, for a question outside health, to ask for claims of any kind before the first reading (question 536's fix).

**On askrigor.com, with the site install**

- #556's privacy words at `c7d3e7b6` (537 2a's words and 539 1a's three sentences) and `b5a7a7b6` (the providers list's test pin): the coordinator sessions and their full access to the server, their transcripts kept on the owner's computer without automatic deletion, error-log entries deleted from the server within 30 days, and Anthropic among the outside providers. The page went live saying "Effective December 17, 2026" ([Site deployed](#site-deployed)).

**Only the owner would notice**

- #556 at `67601059`, then its runbook fix at `e03ce194`: the read-only maintainer login, its fixed reader and the weekly fault counts (no search words) for the daily bug checker (owner answers 438a and 533 1a 2b; [Boundaries](#boundaries)).
- #698 at `7c389ff6`: the shorter ChatGPT list at `/mcp/lean`, the same 35 tools in 256,457 bytes against `/mcp`'s 347,567, for the owner's development accounts only; database update `0062_lean_chatgpt_log_route` (now `dev`: [Deployed settings](#deployed-settings)).

**Nobody would notice**

- #651 at `c1840d90`: analysis decision maps for study and review audits, behind `ASKRIGOR_DECISION_MAP` (unset, off).
- #703 at `1367f58c`: a list of unconfirmed research work after a passing check, behind `ASKRIGOR_OPEN_WORK` (unset, off).
- #714 at `0c69f1e3`: two sense-check fixes (a retried candidate binding, a duplicate inspect sentence removed), behind `ASKRIGOR_SENSE_CHECK` (unset, off).

Also:

- No existing tool list changed: the frozen fixtures for `/mcp`, `/mcp/claude` and `/mcp/gemini` at `3fca76b5` are byte for byte `6c3c5b04`'s, so no app needs a refresh. The new fixture `lean.json` is `/mcp/lean`'s list. #717 added one row to `docs/tool-list-changes-waiting.md` for a later batch.
- HRP goes from 20.6.54 to 20.6.57 (#700, #708, #680) and Universal from 20.5.49 to 20.5.50 (#680: `output_style` gives the four reading levels and puts the note at each source's first use as evidence).
- The plugin package changes: one line of `skills/askrigor/SKILL.md` (#680). `.codex-plugin/plugin.json` and `assets/` are unchanged.

## Protocol bytes

Changed from HRP 20.6.54 (2026-12-03, `68ec571fbb23f045587744b990be150ce9362fc173d4fda1478ac54d857e36ad`) and Universal 20.5.49 (2026-12-09, `86d616c401b60f3c57c363e9a8a481e6868dc28b1d3002082ead53437ec5df31`): HRP 20.6.57 (2026-12-17, `55e0611ebff9179d64257fdc05df7c21f4df47344b6d94b503032bdc40688a46`) and Universal 20.5.50 (2026-12-17, `c73727b6fc842f82638a6aa034e440f3ceceecc24f7375d4f55f36712981cfa5`), checked in the image and served live.

## Server

- **Image.** `askrigor-research:3fca76b5b6744d75d7823c488193975a6286f358`, ID `sha256:ff428e5ed79d81b077b9db1f083a20512ccbba0c5580426c30dea4a42d9b9060`. Built on the laptop from an exact `git archive` of the merge. Archive `image.tar.gz`: 126,114,620 bytes, SHA-256 `56f9aa33101984ea5dcd3c875c53b16df5d6ad463ba8b78cba4d7e2bcb0fb122`. Staged with 20 checksum lines passing.
  - The source archive, `source.tar.gz` (13,518,396 bytes, SHA-256 `da6e7c9e483baa01828f553f0f53d16b96fe2329c8b4411b91ccc5d41e88ef12`), was checked file by file against the merge (5,231 files). The build ran from 01:14:59 to 01:15:07 UTC (its log's clock) with the 17 December kit's flags (`--pull=false --platform linux/amd64`, label = the merge, no build arguments), on Docker's layer cache from a build of the reviewed candidate `a623e350` begun at 01:09:40 UTC; the image runs as `node` in `/app`. Read in the image: both protocol files, every migration file (58, the last two `0060` and `0062`) and the migrate runner's list, the switch registry, and the maintainer's reader, which loads and refuses a call without arguments.
  - After `docker load`, apply checked the loaded image's ID, platform, label, user and working directory before the checkpoint.
- **Before.** The server ran `6c3c5b04` (image `sha256:1fb1a0328c710022d9767fddfd2a167ecb6a5fbfe509b53198dddc777d72c8e1`), released on 17 December at 06:02 UTC. The site served `aa40b6bb` (17 December, 07:06 UTC).
- **Prior state** (read-only, 02:08 UTC):
  - `research-mcp` ran label and image `6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`, `sha256:1fb1a032…`, healthy; the selector `/opt/askrigor/living-evidence-image.env` named `askrigor-research:6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`; the site was `/opt/askrigor/site/releases/aa40b6bb51384b7b8f13c352d5a94b399978159d/site`.
  - The review-role script was the 17 December release's (`a70f71fa…`) and the access-role script `f325fb86…`; `compose.yaml` was `0dca1807…` and `compose.living-evidence.yaml` `15d3cc3a…`.
  - The promotion timer was loaded, active, waiting and enabled, its next trigger at 02:10:10 UTC; the promotion and export services were inactive, their last runs a success.
  - Neither weekly unit existed; `/opt/askrigor/secrets` was `root:root 700`; no maintainer password, weekly report, checkpoint or staging folder for this release existed yet; 57 GB were free on the host's disk.
  - From the laptop, anonymously, `/mcp/lean` answered 404 with and without a made-up bearer (`PUBLIC_BEFORE_OK`).
- **Staging.** The local gate passed at 02:08:17 UTC (`LOCAL_DRY_RUN_OK`). `stage.sh` then copied the kit's 17 host files, the image archive and both site archives to the root-only folder `/root/askrigor-release-3fca76b5b674` (`root:root 700`), with all 20 checksum lines passing on the host: `STAGE_OK` at 02:12:15 UTC.
- **The daily export.** The research-record export runs at 02:15 UTC, and preflight and apply stop, changing nothing, while it runs, so stage B started after it. The deploying session read it as finished at 02:15:07 UTC; that read is not saved in the kit.
- **Apply** (`deploy_host.py apply`, as root on the host from `/root/askrigor-release-3fca76b5b674`; the laptop kit is `/home/joel/askrigor-releases/20261218-537a-726`). A separate preflight started at 02:16:27 UTC (`PREFLIGHT_OK`, `MODE_EXIT preflight 0`); apply's log is stamped 02:16:34 UTC, and stage B's console closed at 02:17:31 UTC with `STAGE_B_EXIT 0`. Apply printed, in order:
  1. the preflight twice, before and after loading the image: `QUIET_OK`, `LEAN_ROUTE_CLOSED /mcp/lean answers 404 on the running build`, `PROMOTION_AS_FOUND` (below), `ROUTES_BEFORE_OK` (the four route checks 0062 replaces exist under their names), `CAPACITY` (database 138,488,979 bytes; 60,642,349,056 bytes free before the load and 60,390,100,992 after, 1,489,208,761 needed; statement and parameter logging off) and `PREFLIGHT_OK read-only baseline, settings, migration ledger, route checks, capacity, candidate Compose, Caddy, SQL, systemd, HTTP and /mcp/lean`;
  2. `ROLLBACK_READY` and `DUMP_OK` ([Rollback](#rollback)), then `QUIET_OK` once more before the automatic rollback was armed;
  3. `PROMOTION_TIMER_STOPPED` (below);
  4. `MIGRATIONS_OK` and `OBJECTS_OK` ([Migrations](#migrations));
  5. `runtime.env` with the new build and the new line `ASKRIGOR_LEAN_CHATGPT=dev`, the selector naming the release, and `research-mcp` recreated, then `HTTP_OK exact build and manifests via loopback and public Caddy; active Caddy config preserved` and `LEAN_ROUTE_OK` ([Acceptance](#acceptance));
  6. `PROMOTION_ONESHOT_OK`, `PROMOTION_TIMER_OK` and `HTTP_OK` again (below);
  7. `SELECTOR_BOUND …`, `RELEASE_OK 3fca76b5b6744d75d7823c488193975a6286f358` and `MODE_EXIT apply 0`.

  During the site install, at 02:19:29 UTC, Docker showed `research-mcp` up for 2 minutes and healthy.
- **Promotion timer.** `askrigor-research-promotion.timer` was found loaded, active, waiting and enabled by the read at 02:08 UTC and by preflight: `PROMOTION_AS_FOUND {"next": "Fri 2026-12-18 02:20:11 UTC", "timer_active": "active", "timer_sub": "waiting", "timer_unit_file": "enabled"}`. AGENTS.md's promotion steps applied in full:
  - stopped for the migration and the switch, its unit file left enabled: `PROMOTION_TIMER_STOPPED for the migration and the switch; unit file enabled; no run in progress or queued; the last run a success`;
  - the selector bound to the release image, so it now names `askrigor-research:3fca76b5b6744d75d7823c488193975a6286f358`;
  - the hardened oneshot run once by hand on the release image, after it served and passed its checks: `PROMOTION_ONESHOT_OK {"atlas_findings": "no_pending_promotion", "contribution": "no_pending_promotion"}`;
  - the timer started again, with its next trigger ahead: `PROMOTION_TIMER_OK next=Fri 2026-12-18 02:20:08 UTC`;
  - `SELECTOR_BOUND askrigor-research:3fca76b5b6744d75d7823c488193975a6286f358; the oneshot ran once on it by hand; the timer is enabled and waiting again`.

  New since 17 December: apply also reads the timer's `LoadState`, so a wrong unit name can never pass as "inactive".

## Quiet window

Preflight, from 02:16:27 UTC, found the window quiet at once: `QUIET_OK zero calls in 5m, zero pending sign-ins/codes, zero sign-in events in 10m` (no research call in 5 minutes, no pending Gemini sign-in or unused code, and no Gemini sign-in event in 10 minutes). Apply counted the same three more times, before and after loading the image and after the dump, before arming the automatic rollback; none had to wait. The site install's own gate, at 02:19:25 UTC, found 2,440 seconds since the newest research call.

## Rollback

- **The checkpoint.** `ROLLBACK_READY /opt/askrigor/rollbacks/pre-3fca76b5b6744d75d7823c488193975a6286f358`: runtime.env, the selector, both Compose files, the dump and `transaction.json`. The rollback image is tagged `askrigor-research:rollback-pre-3fca76b5b674`.
- **The dump.** `DUMP_OK`: 28,031,222 bytes, SHA-256 beginning `31ce85e02b65dc95`, a logical dump of schema `living_evidence` in the checkpoint, without the data of `research_error_log`, `research_full_call_log` and `research_full_call_log_erasures`. The local rehearsal's dump was 1,070,757 bytes.
- **Order.** A full rollback takes the site first, then stage C, then the server: the server's rollback refuses while stage C is applied.
- **Server rollback** (not run): `python3 run-release-mode.py rollback` from the laptop kit, which runs `deploy_host.py rollback` from `/root/askrigor-release-3fca76b5b674`. In order:
  - it stops and disables the exact promotion timer, stops a running or queued oneshot and removes only its fixed runner container;
  - it restores runtime.env (the old build, without the lean line) and the selector;
  - it recreates `research-mcp` on `askrigor-research:6c3c5b04f29af7134ccbe9f2d89f7d349b82e039`, checks HTTP and requires `/mcp/lean` to answer 404 again;
  - it keeps migration 0062, which only widens four route checks (`6c3c5b04`'s own migrate ran complete on the migrated database in the rehearsal), and the rows recorded on `/mcp/lean`: the old build's list of past calls fails for those accounts until the rows age out, up to seven days, the cost question 537 3a stated. It deletes no proposal, promotion intent, receipt, Atlas decision or canonical evidence.

  The timer stays disabled after a rollback; re-enabling it on `6c3c5b04` takes one manual oneshot run first (the kit's RUNBOOK).
- **Stage C rollback** (not run): `python3 run-release-mode.py --stage c rollback`, in the README's suspend order: the weekly timer disabled and stopped, its container removed, the maintainer set NOLOGIN and its sessions ended, the access-role script and the overlay restored, the host scripts and units moved into the checkpoint `/opt/askrigor/rollbacks/pre-3fca76b5b6744d75d7823c488193975a6286f358-maintainer`. As the README says, it keeps the root-only password file and the weekly report, both roles and their grants (the maintainer NOLOGIN) and the PUBLIC revocations.
- **The lean list alone:** remove its line from `runtime.env` (never printing the file) and recreate `research-mcp` with both Compose files. Unset closes `/mcp/lean`, with no migration, database step or app refresh.
- **The site:** see [Site deployed](#site-deployed).

## Migrations

`MIGRATIONS_OK 0062_lean_chatgpt_log_route=7d439df9c11a6834; 0049, 0053 to 0058 and 0060 unchanged`: one new migration.

| Migration | SHA-256 |
| --- | --- |
| `0062_lean_chatgpt_log_route` | `7d439df9c11a6834531bd5f68e7da28929bbb4bc1ae884540d1325fedcea8a1d` |

- There is no 0061, on purpose: the image's migrate runner lists 0060, then 0062, and records or compares each by its own name and SHA-256; nothing requires consecutive numbers. The ledger guard allowed exactly 0062 beyond 0060.
- `OBJECTS_OK the route checks of research_call_record, research_error_log, research_full_call_log and research_record_steps allow /mcp, /mcp/claude, /mcp/gemini and /mcp/lean, validated`.
- Migrate ran with standard input closed and without `ASKRIGOR_DEV_ACCOUNT_KEYS`.
- Rehearsed on the laptop on a throwaway PostgreSQL 17.6, the production pin: `REHEARSAL_OK`, with the release's migrate twice, a `--resume` read of the ledger, `6c3c5b04`'s own migrate on the migrated database (complete), then the release's again.

## Boundaries

- **The maintainer login (#556, stage C).** After `RELEASE_OK`, `maintainer_host.py` ran its preflight at 02:18:37 UTC and apply from 02:18:39 UTC; stage C's console closed at 02:18:47 UTC with `STAGE_C_EXIT 0`. As found: the NOLOGIN role `askrigor_error_log_reader` with no members, no password file, and PUBLIC able to connect to `postgres` and `template1`, create large objects and write WAL messages. Apply printed, in order:
  - `MAINTAINER_CHECKPOINT /opt/askrigor/rollbacks/pre-3fca76b5b6744d75d7823c488193975a6286f358-maintainer`;
  - `MAINTAINER_PASSWORD_CREATED /opt/askrigor/secrets/research-error-log-maintainer-password (root:root 0600; not shown)`: generated on the host, and never printed, put on a command line or in an environment, or copied to the laptop;
  - `OVERLAY_OK 27175dd44b591dd3`: the profile-gated `research-error-log-maintainer` service renders with the release image and the root-only password bind;
  - `ACCESS_ROLE_PROVISIONED {"ALTER ROLE": 3, "DO": 4, "GRANT": 32, "REVOKE": 7}` (the runtime role's grants, unchanged SQL), then `MAINTAINER_PROVISIONED` (the password through psql's `\password`, a SCRAM verifier);
  - `CATALOG_OK`: the reader NOLOGIN; the login `askrigor_error_log_maintainer` LOGIN INHERIT (SCRAM, read-only by default, `search_path` `pg_catalog`) with one membership (inherit, no set, no admin); SELECT on `research_error_log` and `research_full_call_log` and EXECUTE on the four record readers, nothing else of its own; PUBLIC without CONNECT on `postgres` or `template1`, TEMPORARY, CREATE on `public`, large-object creation or either WAL-message function;
  - `MAINTAINER_LIVE_OK`: as the maintainer, the error log and the full call log read; writes, tables, large objects and WAL messages denied (42501); the account, call-record and record-step tables denied; `postgres` and `template1` refuse the login;
  - `FILES_INSTALLED` (the fixed reader and the weekly writer as root `0555`, the weekly service and timer as root `0644`) and `FIXED_READER_OK` (the maintainer read an empty window; `--entrypoint` refused);
  - `WEEKLY_REPORT_OK /var/lib/askrigor-research-error-log/weekly-counts.json root:root 0600, counts only, 152 rows (contents not shown)`, `WEEKLY_TIMER_OK next=Mon 2026-12-21 00:00:00 UTC` and `WEEKLY_READ_OK`;
  - `MAINTAINER_OK 3fca76b5b6744d75d7823c488193975a6286f358: the maintainer login, the fixed reader and the weekly counts are live` and `MODE_EXIT maintainer-apply 0`.
- **Root.** The coordinator stays root on the server (owner answer 533 2b); no sudoers rule or group was made. The fixed reader is a convenience, not an access limit (`docs/design-decisions/error-log.md#error-log-maintainer`).
- **After the PUBLIC revocations** the research server kept working: the site install's checks at 02:19 UTC and the connector probe at 02:20 UTC, which signed in and found research access ready, ran after them.
- **The review role** is unchanged (`a70f71fa…`, the 17 December release's); stage B wrote no role script.
- No row's content was read: the kit read catalog facts, the quiet window's counts, the migration ledger and SQLSTATE codes, and the weekly report's contents were not shown. No value from runtime.env or the container was printed except the build and the switch states in the probe; `ASKRIGOR_GEMINI_BILLING` and the reviewer subject were checked as present only.

## Deployed settings

- `ASKRIGOR_BUILD_COMMIT=3fca76b5b6744d75d7823c488193975a6286f358`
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

Apply checked each value above exactly, in `runtime.env` and in the running container, after the switch, and the container's environment fingerprint, minus the two changed names, equalled the one read before it. The in-image probe read each again at 02:18 UTC.

- `ASKRIGOR_LEAN_CHATGPT=dev` (owner answer 537 3a) is a new line in runtime.env; before the release it was unset, which closes `/mcp/lean` (404). Only `dev` opens it, and only for a signed-in account on the development list. The in-image probe read the lean list in the running container (35 tools, `252da8e02929df87`, the same names in the same order as `/mcp`); the lean-gate probe on the same image, before the release, found `/mcp/lean` closed under every other value and an account outside the list refused (403).
- `ASKRIGOR_BUILD_COMMIT` went from `6c3c5b04f29af7134ccbe9f2d89f7d349b82e039` to the merge.
- The other nine were kept as they were: `ASKRIGOR_FULL_PROTOCOL` (owner answer 486 2a), `ASKRIGOR_ATLAS_RESEARCH_REQUESTS` (the owner, 2 December), `ASKRIGOR_FIRST_LOOK` (owner answer 461a), `ASKRIGOR_GEMINI_FINAL_CHECK` (on since 30 November), `ASKRIGOR_CLOSING_COMPARISON` (owner answer 486 1b), `ASKRIGOR_INSPECT_REMINDER` and `ASKRIGOR_ATLAS_SHOW_SAVED_FINDINGS` (owner answer 525.1a), and `ASKRIGOR_SAME_DEPTH` and `ASKRIGOR_HEALTH_DECLARATION` (owner answers 532 1a and 2a), where `trial` holds only for one of the owner's development accounts inside a test window.
- `ASKRIGOR_TABLE_FACTS`, `ASKRIGOR_EVIDENCE_EXPLORER`, `ASKRIGOR_OWN_AI_PLANNER`, `ASKRIGOR_PLAIN_GUIDANCE`, `ASKRIGOR_SENSE_CHECK`, `ASKRIGOR_DECISION_MAP` and `ASKRIGOR_OPEN_WORK` are unset (off), checked. The probe read the modes as `same depth trial, health declaration trial, table facts off, decision map off`, and that only `dev` opens the decision map.
- `ASKRIGOR_GEMINI_BILLING` and `ASKRIGOR_OAUTH_ADDITIONAL_FINDINGS_REVIEWER_SUBJECT` are each set once, their values never read out; the probe found the reviewer subject distinct from the primary owner's.
- The two development-account references are unchanged; the lean list serves exactly these accounts.

## Acceptance

- **In-image probe.** `IN_IMAGE_PROBE_OK`, 45 `ok` lines.
- **Catalog.** `PUBLIC_CATALOG_RECEIPT_OK`: `/mcp` 35 tools, `a1dbbc7c38bd74f7` (was `a1dbbc7c38bd74f7`); `/mcp/claude` 35 tools, `82bb63a8d377377c` (was `82bb63a8d377377c`); `/mcp/gemini` 24 tools, `fe05d881f42d591c` (was `fe05d881f42d591c`).
- **No app refresh.** No existing tool list changed, so no app needs one: the receipt's `refresh_needed` is false for ChatGPT, Claude and Gemini. `/mcp/lean` is a new connector, which the owner adds in ChatGPT ([Follow-ups](#follow-ups)).
- **In-image probe in full** (02:18 UTC, `release-537a-in-image-probe.mjs`): an in-memory client in the running container, with its environment, no network or model call and no account. It checked:
  - the build and both protocols;
  - each surface's list, with the tool counts and versions of the catalog line above, and the lean list: 35 tools, `252da8e02929df87`, 256,457 bytes against `/mcp`'s 347,567, the same names in the same order;
  - `get_protocol_manifest` on each of the four surfaces: no stale-list notice with the current list, and the notice with an older one (`/mcp`'s list from before 13 December, `0d6016087ee4bc5a`; Claude's, `ad0494d60fd2376b`; Gemini's, `7e990710e274f073`; and, on `/mcp/lean`, `/mcp`'s current list);
  - `load_protocol` (the HRP index, 61 sections);
  - each setting's state, the billing and reviewer settings only as set;
  - the modes as the code reads them ([Deployed settings](#deployed-settings)).
- **Catalog in full** (02:18:22 UTC, anonymous, from the laptop):
  - `/mcp` and `/mcp/gemini` equal their frozen fixtures, unchanged since the previous build; `serverInfo.version` is `0.1.0+hrp.20.6.57.universal.20.5.50.build.3fca76b5b6744d75d7823c488193975a6286f358` on both, and `/version` names the build and both protocols.
  - `/mcp/claude` refuses an anonymous initialize with its OAuth challenge (401), as before; the in-image probe and the connector probe checked its list.
  - `/mcp/lean` refuses an anonymous request and a made-up bearer with 401, the main resource's challenge and `Cache-Control: private, no-store`; before the release it answered 404.
  - The Action schema still exposes only the two lesson routes.
- **Health and HTTP.** Apply's `HTTP_OK`, twice: the exact build and manifests through loopback and the public Caddy, with Caddy's active configuration as before. `LEAN_ROUTE_OK` checked the same two refusals on the container's loopback, as the catalog receipt did through the public address; the 403 for an account outside the list that its line also names is the lean-gate probe's, before the release. After the site install, at 02:19:47 UTC, `https://mcp.askrigor.com/healthz` answered 200 and `/version` named build `3fca76b5`.
- **Connector probe** (02:20 UTC), through Claude Code's AskRigor connector in the deploying session, the Claude surface: `get_protocol_manifest` for `hrp` and for `universal`, read-only, with `tool_list_version` `82bb63a8d377377c`, the value its description gives. It returned running HRP 20.6.57, Universal 20.5.50 and build `3fca76b5b6744d75d7823c488193975a6286f358`; both manifests matched (HRP 20.6.57, 2026-12-17, `55e0611e…`; Universal 20.5.50, 2026-12-17, `c73727b6…`); sign-in accepted, research access ready and no stale-list notice: `CONNECTOR_PROBE_OK`. On 17 December this client's description gave `ad0494d60fd2376b`, Claude's list from before 13 December; it now gives the current one, so that difference is gone.

## Other acceptance

- **Plugin** (02:19:51 UTC): `PLUGIN_INSTALLED_NOT_CURRENT_OR_UNVERIFIED`. This release changes the package (one line of `skills/askrigor/SKILL.md`): its receipt is `787cfcd3908c4d5acea793dac506f928db7a38671199de2c1a6810d8a5c8b7d0`. The installed source reads back `a00adfe6a53a37c96b7f820083b923b5b15855160e8752b4f15150a2ad26c0a2`, the previous package. Codex's cache copy can't be read and Codex lists no `askrigor@personal` registration, so package currency in Codex is unverified. Nothing was reinstalled: owner answer 537 1a keeps a reinstall in his Codex for when he asks.
- **Site:** installed and accepted ([Site deployed](#site-deployed)).
- **Custom GPT:** no editor step; no instruction, Action or tool changed.

### Not checked

- **The lean list in the owner's ChatGPT:** the second connector isn't added yet, so `/mcp/lean` has served no real client. An account outside the development list was refused (403) only by the lean-gate probe on the same image before the release, not in production.
- **The release's answer changes in a real chat:** the reading beside each source (#680), the method rules' nine new or revised passages (#700, #708), the full-text next steps and limits (#715 to #723) and the video plan's hint (#725) were not observed by this release's checks.
- **The check by hand afterwards:** the deploying session reported it at 02:20:00 UTC as the RUNBOOK expects (the selector, both timers, both services' last results, the container's label and health); its output is not in the kit. It ran before the promotion timer's first run on the release, due at 02:20:08 UTC, so no saved read shows that run.
- **The weekly counts on schedule:** the first timed run is due on Mon 21 Dec 2026 at 00:00 UTC; the run by hand at 02:18 UTC wrote the report.
- **The lessons queue before the release:** the kit holds no `npm run lessons:status` receipt.
- **This record's roadmap entry on the live site:** it goes out with a later site install, with the privacy page's corrected date.

## Site deployed

- **When.** The site check before the install ran at 02:19:19 UTC (`SITE_BEFORE_RECORDED`). The install started at 02:19:25 UTC (the host's `date -u`); Caddy was recreated at 02:19:27, and the log closed with `SITE_HOST_INSTALL_DONE 3fca76b5b6744d75d7823c488193975a6286f358` (the laptop's copy at 02:19:30 UTC). `SITE_ACCEPTANCE_OK` at 02:19:47 UTC.
- **Install.** The merge's `ops/public-site/install-public-site.sh` (SHA-256 `6277bcce32a23472cca939fc8c4272c442b86348f37aa28d89baf99dabb670d7`, unchanged since `6c3c5b04`), run from `/root/askrigor-release-3fca76b5b674` after the research server was confirmed on `3fca76b5` and askrigor.com on `aa40b6bb`, behind the quiet gate above. Only Caddy was recreated; `research-mcp` stayed up and healthy. Active release: `/opt/askrigor/site/releases/3fca76b5b6744d75d7823c488193975a6286f358`. The fingerprints of the Caddyfile (`9ae76626443304b3`) and `compose.site.yaml` (`5f679cf0e41e8274`) stayed as they were: no route changed.
- **Archive.** `askrigor-site-3fca76b5b674.tar.gz`: 349,263 bytes, SHA-256 `73862a1bb3cf5c4b661f9122e9aa05590296dc191ee3b2fb9c7f811c8423a9cd`, made by the merge's own `scripts/create-public-site-archive.sh`, which validates the site first. Its tar equals `git archive` of `3fca76b5`'s `site` and `ops/public-site`.
- **What changed live.** Only `/privacy`: 52,536 bytes (`3636ff08eb362852`) before, 53,393 bytes (`7d958cfecf01c593`) after, dated "Effective December 17, 2026", the day its first draft (`104fd49b`) was written; the pull request carrying this record dates it December 18, 2026, the day its words went live. The other ten pages and `/robots.txt` are unchanged.
- **Copy of the live site.** `/opt/askrigor/rollbacks/site-pre-537a-3fca76b5b674-20261218T021925Z`: `BACKUP_OK`, 18 files, `live-site.tar.gz` 337,186 bytes, SHA-256 `c80efc61fff252f319a0df7e99b1c14eee3d4bce9d90cedd4fd98932e679495a`.
- **Checks** (from the laptop, after the install): the 11 pages and `/robots.txt` answer 200, byte for byte equal to the merge's files; the privacy page's date; the Atlas answers and the support redirects as before; `https://mcp.askrigor.com/healthz` 200 and `/version` on the release build.
- **Rollback** (not run): `bash /root/askrigor-release-3fca76b5b674/site-install-host.sh rollback` installs `aa40b6bb`'s pages with the same installer and the 17 December roadmap install's archive (`askrigor-site-rollback-aa40b6bb5138.tar.gz`, 348,933 bytes, SHA-256 `7e144b78b648c20864f94926f42a4f66ef12fd0440237f5dc1ebebcd45e7c888`), as `aa40b6bb51384b7b8f13c352d5a94b399978159d-r2`.
- **The roadmap.** This record's "18 December 2026" entry is in the pull request carrying this record, with the privacy page's corrected date; both reach askrigor.com with the next site install from main.

## Follow-ups

- **The shorter ChatGPT list (owner answer 537 3a):** the owner adds a second AskRigor connector at `https://mcp.askrigor.com/mcp/lean` in his ChatGPT, signed in with his development account; then the same questions run through both connectors, judged blind, counting first-call errors and total cost. The owner, then the coordinator.
- **The privacy page's date:** it says "Effective December 17, 2026", and its new words went live on 18 December at 02:19 UTC. Question 537's release-day steps dated it to the release day. The pull request carrying this record corrects it to "Effective December 18, 2026", live with the roadmap's site install. The coordinator.
- **The weekly counts:** check the first timed run on Mon 21 Dec 2026 at 00:00 UTC. The coordinator.
- **The off-server copy of the database (#679, owner decision 508):** not in this release. It needs the owner's own steps, then #679 built and released after this one, since the README makes the maintainer's password one of the files it copies. The owner, then the coordinator.
- **The plugin:** this release's package differs from the installed one (`SKILL.md`), and Codex's registration is missing. A reinstall changes the owner's Codex profile, so it waits for him to ask (owner answer 537 1a).
- **The two trials of 17 December:** the outside-health declaration's real try and the same-depth measurement, as the 17 December record says. The coordinator.
- **The roadmap entry** for 18 December reaches askrigor.com with the next site install, with the privacy page's date.

## Switch report

The output of `npx tsx scripts/switches-report.mts docs/audits/2026-12-18-owner-answer-537a-production-release.md` after this release:

## Still only for the owner's development accounts

26 switches in docs/switches.json are only for the owner's development accounts, or start on only for them. Each runs only while what switches it on holds.

- **lean-chatgpt** (`ASKRIGOR_LEAN_CHATGPT`): The separate /mcp/lean connector serves short descriptions to verified dev accounts.
  Since: docs/audits/2026-12-18-owner-answer-537a-production-release.md#deployed-settings. Finished: not tested yet. Paid: no.
  Next step: The owner adds a second AskRigor connector at https://mcp.askrigor.com/mcp/lean in his ChatGPT, signed in with his development account; then compare the same questions blind in both ChatGPT connections, including first-call errors and total cost (docs/audits/2026-12-18-owner-answer-537a-production-release.md#follow-ups).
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
- **decision-map** (`ASKRIGOR_DECISION_MAP`): An ordinary validated audit result tells the AI that material analysis choices can be mapped; routine audits need no map.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Compare otherwise identical development calls with the invitation on and off before deciding whether to release.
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
- **open-work** (`ASKRIGOR_OPEN_WORK`): A passing final check can list unfinished research tasks, repeated notes and earlier findings to review.
  Since: no release record on main switched it on. Finished: not tested yet. Paid: no.
  Next step: Test whether an AI acts on the list in development chats before deciding on release.

## Off for everyone

The release record: docs/audits/2026-12-18-owner-answer-537a-production-release.md#deployed-settings.
No setting is verified off.
Deployment state is unknown for 24 of 29 settings. Record verified assignments as "- `NAME=value`" under "## Deployed settings".
