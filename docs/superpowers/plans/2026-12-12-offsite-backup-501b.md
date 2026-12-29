# Off-server locked daily copy (owner decision 501b)

The runbook declared host loss a durability limit, and the daily research-record export (draft 654) stays on the same
disk. [Owner decision 501b]: a storage service outside the hosting provider receives a locked (encrypted) copy straight
from the server every day. [Owner decision 508] (12 December 2026, "1c 2a 3c 4b 5a") settled the five choices this plan
left open; see "Decided by the owner" below.

[owner decision 501b]: ../../design-decisions/privacy.md#offsite-backup
[owner decision 508]: ../../design-decisions/privacy.md#offsite-backup

## What is built (switched off)

- `infra/living-evidence-production/offsite-backup.sh`, run by root from `askrigor-offsite-backup.service` at 03:10 UTC,
  after the 02:15 UTC export. It dumps every production PostgreSQL database with user or research data. The Compose file
  defines one, `askrigor_living_evidence`. Each dump is one custom-format `pg_dump` snapshot, streamed into `age` to the
  owner's public key. Staging receives only the encrypted file, a fifo, the dump's table-of-contents listing (object
  names, no rows), the locked file of the server's secrets and the manifest (no rows). The script uploads the database
  file, then the secrets file, then a manifest with signed HTTPS PUTs (`curl --aws-sigv4`, SHA-256 payload hash,
  Content-MD5; curl 7.87 or newer, checked) to a Backblaze B2 bucket in its EU data centre, with a `writeFiles`-only key
  loaded through `LoadCredential=`. One upload is capped at 5,000,000,000 bytes. It records the success locally.
- The server's secrets ([owner decision 508], 3c): an explicit list in the script, `/opt/askrigor/runtime.env` and the five
  password files under `/opt/askrigor/secrets/` that the runbook and the repository's Compose files name (the base
  `/opt/askrigor/compose.yaml` lives only on the server: install step 1 compares it by hand). `tar` archives them straight
  into `age` to the same public key (`server-secrets.tar.age`, at most 16 MiB); no plain copy is written. The backup
  script on the host never holds a secret value: none enters its arguments, its environment, a message, a stamp or the
  manifest, which lists the file's name, size, SHA-256 and member count. Inside the database container, as before, the
  dump reads the migrator password from its mounted file into its own process environment. The script checks each
  listed file before the dump and again before archiving: a file that is missing, a link, not a regular file, not
  owned by root, unreadable or over 1 MiB (the restore's limit for one file, the same number in both scripts) is a
  problem. A failure of the secrets part fails the run but keeps that day's database copy ([owner decision 508]). After
  a problem with a file, a failed archive, an unreadable size or SHA-256 of the locked file, or a failed secrets upload
  (which has its own 600-second limit), the database copy and a manifest with no `secrets` line are uploaded, the
  success stamp is written, and the run ends with status 4. The unit adds no path restriction: it needs the Docker
  socket, which already gives it the whole host. The script's explicit list is what keeps other files out. Never
  copied: the backup's storage keys, the age identity, TLS keys, and any file off the list.
  `tests/offsite-backup.test.ts` fails if the list, the restore's list and the files the runbook and Compose files
  name drift.
- Leave-outs: the table data of `research_error_log`, `research_full_call_log` and `research_full_call_log_erasures`,
  as the privacy data map and the runbook promise, and of `gemini_oauth_store` ([owner decision 508], 4b: the data map's
  "the table has no off-host backup" stays true, and after a restore every Gemini user signs in once more), plus
  `--no-unlogged-table-data`, and `--no-statistics` from `pg_dump` 18. A second reader checks each dump's table of
  contents as it streams; any data of a left-out table, or any planner statistics, fails the run.
  `tests/offsite-backup.test.ts` fails if the list and the documented promises drift.
- Retention: Object Lock 11 days (Governance, so the owner can delete early with the master key: [owner decision 508],
  5a), a minimum; lifecycle hide due after 11 days and delete due 1 day after hiding, applied by Backblaze on its own
  schedule, which the proposed privacy sentence words as "normally within 14 days" ([owner decision 508], 1c);
  unfinished multipart uploads cancelled after 1 day.
- `monitor-offsite-backup.sh` with an hourly freshness check (27 hours: a day plus the service's 3-hour allowance) and
  the research-record export's fixed-issue alert pattern and Issues credential. The copy's size goes in the daily journal
  line. The backup records each run's start, and its outcome as it ends; the alert reports from that record, with a
  separate pending and reported record for each kind. A failed or killed run, or no copy within 27 hours, files one
  issue per last completed copy. Runs whose secrets were not copied file one issue for the whole series, which says
  the database copy is complete. A new warning past half the upload limit, or with under twice the free space a copy
  needs, files one issue.
- `restore-offsite-backup.sh` for the owner's trusted computer. It lists copies and downloads one with the read key. It
  checks the size and SHA-256 against the manifest and unlocks the copy with the offline identity. `pg_restore` then
  loads it into a separate, empty database in a throwaway PostgreSQL 17.6 container. It checks that the left-out tables
  came back empty. `restore-secrets` downloads a run's secrets file, checks it against the manifest and unlocks it into
  a new or empty directory of the owner's (0700, files 0600), in a directory only the owner or root can change,
  printing file names only. It refuses an archive that holds anything but the listed files, each once, each a
  regular file of at most 1 MiB as Python's tar reader sees it: that reader counts a sparse file as regular, and does
  not check what follows the archive's end. A failed or stopped unlock removes what it wrote, and says so when it
  cannot. After a suspected break-in, `versions` lists every object version and hide marker (ListObjectVersions, all
  pages), and `restore-version` and `restore-secrets-version` work from a chosen manifest version. They take it only
  if the bucket received it before a time the owner gives (`--uploaded-before`, required) and within the run's 3
  hours, with 15 minutes either side for the server's clock (more only with `--clock-difference`), then take the
  oldest version whose size and SHA-256 match.
- Runbook section "Off-server locked daily copy (owner decision 501b)": what it does, what a stolen server key can
  still do, what the secrets copy changes in the risk, the owner's steps (Backblaze B2, EU region, `writeFiles`-only
  key, data processing terms), the release install, the activation step quoting each privacy statement the copy makes
  untrue, the first restore test (now also unlocking the secrets file and checking its list of names), recovery after
  a break-in (which secrets are issued again, and which two come from a run before it) and the proposed privacy-page
  sentence.

## Verification

- `npx vitest run tests/offsite-backup.test.ts`: config and permission refusals, leave-out drift, the activation list,
  signed uploads to a local versioned HTTPS bucket that checks AWS signature version 4, no secret in any argument,
  message, stamp, manifest or staging file (planted secret values, looked for in the stand-ins' environment and on
  disk at fixed moments, so a file made and removed between two looks is not seen; the dump's environment inside the
  container, which holds the migrator password, is not checked), failure cleanup, free space, the lock, the curl version, the size cap, statistics,
  the units, the freshness check, the alert, the restore's refusals, the secrets file's round trip and refusals, what a
  run keeps when a secret file fails its check, the archive fails, its size or SHA-256 cannot be read or the secrets
  upload fails or times out (the database copy, its manifest without a secrets line, status 4, a working database
  restore and a refused secrets restore), each run's recorded outcome, the alert for such runs, an unlock that fails
  late or is stopped, the restore's directory checks, two runs with different secret values, and recovery from a
  simulated break-in (hidden copies, newer versions and a fake run), for the secrets file too.
- `ASKRIGOR_OFFSITE_BACKUP_PG_URL=... npx vitest run tests/offsite-backup.postgres.test.ts`: the same round trip with
  real PostgreSQL, `pg_dump`, `pg_restore`, `age`, `tar` and `curl` against a throwaway server, with invented secret
  files. Since 29 December 2026 the hosted PostgreSQL check runs it too, in the step that runs every PostgreSQL test
  file without skips: the job installs `age` and the PostgreSQL 17 client, and the file takes the job's server from
  `ASKRIGOR_PERSON_PG_URL` when its own variable is not set and the address is 127.0.0.1.
- `npm run verify`.

## Decided by the owner (question 508, 12 December 2026)

- [x] 1c: the proposed privacy sentence says Backblaze normally deletes each copy within 14 days, and that something
  deleted can normally remain in the copies for up to 14 days after its deletion. The retention settings stay as built.
  The owner approves the final words later (owner step 9).
- [x] 2a: Backblaze B2, EU data centre, as the steps are written.
- [x] 3c: the server sends its own secrets, locked, with each daily copy. Built in this round.
- [x] 4b: Gemini's sign-in links (`gemini_oauth_store`) stay out of the copy. Built in this round.
- [x] 5a: the owner can delete a locked copy early with the storage account's master key (Governance mode, as built).

## Open, for the owner

- [ ] Storage account, data processing terms accepted, private bucket with Object Lock (Governance, 11 days),
  lifecycle rule (hide after 11 days, delete 1 day later), `writeFiles`-only upload key checked for the capabilities it
  must not have, read-only key.
- [ ] age identity made offline. The public key and the upload key go on the server (root, 0600).
- [ ] Before any copy: the final words of the privacy-page sentence approved. The sentence and the activation step's
  statements are published in the installing release before its first copy.
- [x] Operator rehearsal with invented data: the opt-in PostgreSQL test with real `age`, `tar` and the target `curl`,
  secrets file included (owner decision 510a). [Rehearsal record](https://github.com/u-dont-existDOTcom/owner-pages/blob/6228fe405bb0b4b2cf4c1e386a698f7c1f09c15b/askrigor/gpt-work/2026-12-15/GPT-ACTIVE-2026-12-16.md#locked-backup-rehearsal): passed at review head
  `f40c76ba22b75a81b49910e186253c8fdf92841d` with the original six-file list. Before installing, rerun the
  acceptance on the reviewed seven-file release candidate (including #556), as install step 1 requires; no
  actual provider or production data was involved in the earlier rehearsal.
- [ ] The sorting of the 22 tables main gained between 24 and 29 December 2026 (migrations 0052, 0069, 0079 to 0081,
  0083, 0087 to 0089), proposed on 29 December 2026 and built: 20 copied; two left out, the research requests' spent
  receipt digests and the count of a day's submissions (24-hour rows; after a restore a receipt from the last day
  could be used once more and the day's count starts at zero). Confirm or change it in the question about installing
  the copy. The activation step now also quotes the deletion statements of those 20 tables.
- [ ] Release installs the scripts and units and runs one copy. The owner's first restore test passes, with the
  secrets file unlocked and its listed names checked. A fresh copy is made just before the timers are enabled.
- [ ] On day 15 after the first copy, list the versions overdue for deletion and any older than 14 days (runbook owner
  step 11) and report how late any is.

## Follow-up

- Done on 29 December 2026: the hosted check runs the real round trip (`tests/offsite-backup.postgres.test.ts`). Main's
  runner for PostgreSQL test files gives each file its own empty server, and the job installs `age` and the
  PostgreSQL 17 client first.
