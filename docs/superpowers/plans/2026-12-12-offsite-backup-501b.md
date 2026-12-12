# Off-server locked daily copy (owner decision 501b)

The owner checked that netcup makes no automatic backups of the production server. The runbook declared host loss a
durability limit, and the daily research-record export (draft 654) stays on the same disk. Owner decision 501b: a
storage service outside netcup receives a locked (encrypted) copy straight from the server every day.

## What is built (switched off)

- `infra/living-evidence-production/offsite-backup.sh`, run by root from `askrigor-offsite-backup.service` at 03:10 UTC,
  after the 02:15 UTC export. It dumps every production PostgreSQL database with user or research data. The Compose file
  defines one, `askrigor_living_evidence`. Each dump is one custom-format `pg_dump` snapshot, streamed into `age` to the
  owner's public key. Staging receives only the encrypted file, a fifo, the dump's table-of-contents listing (object
  names, no rows) and the manifest (no rows). The script uploads the file and then a manifest with signed HTTPS PUTs (`curl --aws-sigv4`, SHA-256
  payload hash, Content-MD5; curl 7.87 or newer, checked) to an S3-compatible bucket, with a `writeFiles`-only key
  loaded through `LoadCredential=`. One upload is capped at 5,000,000,000 bytes. It records the success locally.
- Leave-outs: the table data of `research_error_log`, `research_full_call_log` and `research_full_call_log_erasures`,
  as the privacy data map and the runbook promise, plus `--no-unlogged-table-data`, and `--no-statistics` from
  `pg_dump` 18. A second reader checks each dump's table of contents as it streams; any data of a left-out table, or
  any planner statistics, fails the run. `tests/offsite-backup.test.ts` fails if the list and the documented promise
  drift.
- Retention: Object Lock 11 days (Governance), a minimum; lifecycle hide due after 11 days and delete due 1 day after
  hiding, applied by the provider on its own schedule (no upper bound promised); unfinished multipart uploads cancelled
  after 1 day.
- `monitor-offsite-backup.sh` with an hourly freshness check (27 hours: a day plus the service's 3-hour allowance) and
  the research-record export's fixed-issue alert pattern and Issues credential. The copy's size goes in the daily journal
  line; a new warning past half the upload limit, or with under twice the free space a copy needs, files one issue.
- `restore-offsite-backup.sh` for the owner's trusted computer. It lists copies and downloads one with the read key. It
  checks the size and SHA-256 against the manifest and unlocks the copy with the offline identity. `pg_restore` then
  loads it into a separate, empty database in a throwaway PostgreSQL 17.6 container. It checks that the left-out logs
  came back empty. After a suspected break-in, `versions` lists every object version and hide marker
  (ListObjectVersions, all pages) and `restore-version` restores a named run from a chosen manifest version, refusing a
  version uploaded outside the run's 3-hour window and taking the copy version whose size and SHA-256 match.
- Runbook section "Off-server locked daily copy (owner decision 501b)": what it does, what a stolen server key can
  still do, the owner's steps (B2 as the worked example, EU region, `writeFiles`-only key, data processing terms), the
  release install, the activation step quoting each privacy statement the copy makes untrue, the first restore test,
  recovery after a break-in and the proposed privacy-page sentence.

## Verification

- `npx vitest run tests/offsite-backup.test.ts`: config and permission refusals, leave-out drift, the activation list,
  signed uploads to a local versioned HTTPS bucket that checks AWS signature version 4, no secret in any argument,
  message, stamp or manifest, failure cleanup, free space, the lock, the curl version, the size cap, statistics, the
  units, the freshness check, the alert, the restore's refusals, and recovery from a simulated break-in (hidden copies,
  newer versions and a fake run).
- `ASKRIGOR_OFFSITE_BACKUP_PG_URL=... npx vitest run tests/offsite-backup.postgres.test.ts`: the same round trip with
  real PostgreSQL, `pg_dump`, `pg_restore`, `age` and `curl` against a throwaway server.
- `npm run verify`.

## Open, for the owner

- [ ] Storage account, data processing terms accepted, private bucket with Object Lock (Governance, 11 days),
  lifecycle rule (hide after 11 days, delete 1 day later), `writeFiles`-only upload key checked for the capabilities it
  must not have, read-only key.
- [ ] age identity made offline. The public key and the upload key go on the server (root, 0600).
- [ ] Before any copy: privacy-page sentence approved with the provider's name; Gemini's sign-in table
  (`gemini_oauth_store`) kept, with the data map row reworded, or its data left out as well; and whether the first copy
  waits for an off-server copy of the server's secrets. The sentence and the activation step's statements are published
  in the installing release before its first copy.
- [ ] Operator rehearsal with invented data: the opt-in PostgreSQL test with real `age` and the target `curl`.
- [ ] Release installs the scripts and units and runs one copy. The owner's first restore test passes. A fresh copy is
  made just before the timers are enabled.
- [ ] On day 15 after the first copy, list the versions overdue for deletion (runbook owner step 11) and report how late
  any is.
- [ ] Decide separately whether the server's secrets (runtime.env, /opt/askrigor/secrets) get their own offline copy.
  The database copy does not hold them, and a rebuild needs them.

## Follow-up

- A CI job for the real round trip (`tests/offsite-backup.postgres.test.ts`). CI's database already holds
  `askrigor_living_evidence`, which the test refuses to touch, and CI has no `age`. The job needs a separate PostgreSQL
  server (or the test a different database name) and `age` installed. Not done here: `.github/` is unchanged.
