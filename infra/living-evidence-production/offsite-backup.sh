#!/usr/bin/env bash
# Owner decision 501b: send a locked (age-encrypted) logical copy of every production database to an outside
# S3-compatible bucket once a day. Plain dumps never touch the disk: pg_dump streams into age, and only the encrypted
# file, a fifo, the dump's table-of-contents listing (object names, no rows) and the manifest (no rows) are staged.
# Owner decision 508 (3c): each run also sends the server's secret files listed below, archived by tar straight into
# age to the same public key, so no plain copy of them is written either and the server cannot open what it sends.
# A failure of the secrets part fails the run but keeps that day's database copy (owner decision 508): the database
# copy and a manifest that lists no secrets are uploaded, and the run then ends with status 4.
# Exit status: 0, a complete copy with the server's secrets; 1, a failed run, with no complete copy from it; 3, a
# complete copy with the secrets that raised a new size or free-space warning; 4, a complete database copy whose
# secrets were not copied. Each run records its start in the state directory as it begins, and its outcome as it ends
# (run-started and run-outcome, below); the alert reports from that record.
# The storage key can add files but cannot list or read them. It can still hide copies, add newer versions under the
# same names and add fake later runs; Object Lock keeps every version this script wrote for its retention (the runbook
# says how to recover).
set -euo pipefail
export LC_ALL=C
umask 077

fail() { printf '%s\n' "$1" >&2; exit 1; }
# Root runs this from systemd. The hermetic tests run it as their own user by naming that uid; production never sets it.
owner_uid=${ASKRIGOR_OFFSITE_BACKUP_TEST_OWNER_UID:-0}
if [[ ! $owner_uid =~ ^[0-9]+$ ]] || ((EUID != owner_uid)); then fail "The off-server backup must run as root."; fi
command -v flock > /dev/null || fail "The off-server backup needs flock installed on the host."

directory=${STATE_DIRECTORY:-/var/lib/askrigor-offsite-backup}
recipients=${ASKRIGOR_OFFSITE_BACKUP_RECIPIENTS:-/etc/askrigor/offsite-backup-recipient}
credential_source=${ASKRIGOR_OFFSITE_BACKUP_CREDENTIAL_SOURCE:-/etc/askrigor/offsite-backup-s3}
credential=${CREDENTIALS_DIRECTORY:-/nonexistent}/offsite-s3

# Every production PostgreSQL database that holds user or research data: compose.yaml's living-evidence-postgres
# service holds exactly one (POSTGRES_DB). Add a database here, and to the restore steps, if the deployment gains one.
databases=(askrigor_living_evidence)
# The tables whose data stays out of every copy: the three logs the privacy data map and this runbook keep out of every
# logical backup, and Gemini's sign-in links, whose row in the privacy data map says the table has no off-host backup
# (owner decision 508, 4b: after a restore every Gemini user signs in once more), and short-lived dossier privacy
# marks (migration 0071, a 24-hour window), and private-reader pair codes and waiting jobs (0078), and the research
# requests' 24-hour rows (0088): the digests of spent receipts and the count of a day's submissions. Their tables are
# still created on restore, empty. W385 also leaves out held YouTube findings: the owner can permanently lose them
# on recovery instead of keeping or reinstating summaries that YouTube asked to have deleted.
# tests/offsite-backup.test.ts fails if this list and the documented promises drift.
excluded_table_data=(
  living_evidence.research_error_log
  living_evidence.research_full_call_log
  living_evidence.research_full_call_log_erasures
  living_evidence.gemini_oauth_store
  living_evidence.dossier_privacy_marks
  living_evidence.dossier_reader_pair
  living_evidence.dossier_reader_job
  living_evidence.atlas_research_request_spent
  living_evidence.atlas_research_request_submissions
  living_evidence.held_youtube_findings
)
# The server's secret files a rebuild needs and the database copy does not hold (owner decision 508, 3c): runtime.env
# and the database passwords that the runbook and compose.yaml name. An explicit list, never a directory, so
# nothing else is copied: never the backup's own storage key, nothing under /etc/askrigor, no TLS key.
# restore-offsite-backup.sh carries the same list; tests/offsite-backup.test.ts fails if the lists and the paths the
# runbook and compose.yaml name drift apart.
secret_files=(
  /opt/askrigor/runtime.env
  /opt/askrigor/secrets/living-evidence-migrator-password
  /opt/askrigor/secrets/living-evidence-reader-password
  /opt/askrigor/secrets/evidence-gap-intake-password
  /opt/askrigor/secrets/research-access-password
  /opt/askrigor/secrets/research-review-password
  /opt/askrigor/secrets/research-error-log-maintainer-password
)
secrets_name=server-secrets.tar.age
# The most one secret file may hold, in bytes: the same number restore-offsite-backup.sh refuses a file over (the tests
# compare them), so a copy this script uploads can always be unlocked.
secret_file_limit=1048576
# The hermetic tests read the listed paths under a directory of their own; production never sets it.
secret_root=${ASKRIGOR_OFFSITE_BACKUP_TEST_SECRET_ROOT:-}
# The core tables whose rows the manifest counts, the same list as restore-offsite-backup.sh's (the tests compare them).
core_tables=(
  living_evidence.schema_migrations
  living_evidence.research_use_accounts
  living_evidence.research_contribution_proposals
  living_evidence.evidence_gap_submissions
  living_evidence.atlas_findings
  living_evidence.research_dossiers
  living_evidence.research_record_steps
  living_evidence.research_record_results
)
# One query for a database's facts, the same in both scripts: "tables N" (ordinary and partitioned tables outside the
# system schemas), "migration ID" or "migration none", then "rows TABLE N" or "rows TABLE absent" for each core table in
# order. A table is counted only when it exists, inside query_to_xml, because PostgreSQL looks up every table a
# statement names before running any of it.
facts_sql() {
  local list
  printf -v list "'%s'," "${core_tables[@]}"
  cat <<SQL
-- askrigor core facts
SELECT 'tables ' || count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
  AND n.nspname NOT LIKE 'pg\_toast%' AND n.nspname NOT LIKE 'pg\_temp%';
SELECT 'migration ' || CASE WHEN to_regclass('living_evidence.schema_migrations') IS NULL THEN 'none'
  ELSE coalesce((xpath('/row/m/text()', query_to_xml(
    'SELECT max(migration_id) AS m FROM living_evidence.schema_migrations', false, true, '')))[1]::text, 'none') END;
SELECT 'rows ' || t || ' ' || CASE WHEN to_regclass(t) IS NULL THEN 'absent'
  ELSE (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM %s', t), false, true, '')))[1]::text END
FROM unnest(ARRAY[${list%,}]) WITH ORDINALITY AS core(t, position) ORDER BY position;
SQL
}
# Reads facts_sql's answer from standard input into fact_tables, fact_migration and fact_rows (one per core table), or
# returns 1 when the answer is not exactly that.
read_facts() {
  local lines=() i
  mapfile -t lines
  ((${#lines[@]} == ${#core_tables[@]} + 2)) || return 1
  [[ ${lines[0]} =~ ^tables\ ([0-9]{1,9})$ ]] || return 1
  fact_tables=${BASH_REMATCH[1]}
  [[ ${lines[1]} =~ ^migration\ ([A-Za-z0-9_.-]{1,128})$ ]] || return 1
  fact_migration=${BASH_REMATCH[1]}
  fact_rows=()
  for i in "${!core_tables[@]}"; do
    [[ ${lines[i + 2]} =~ ^rows\ ([a-z_.]+)\ ([0-9]{1,15}|absent)$ && ${BASH_REMATCH[1]} == "${core_tables[i]}" ]] || return 1
    fact_rows+=("${BASH_REMATCH[2]}")
  done
}
# One PUT may carry at most 5 GB on B2 (5 GiB on AWS). A larger copy needs a multipart upload, which this script does not
# attempt, so it stops at the smaller figure.
max_object_bytes=5000000000

# A secret-bearing file: a regular file (not a link) owned by the backup's own user, with no group or other access.
private_file() {
  [[ -f $1 && ! -L $1 && $(stat -c '%u' -- "$1") == "$owner_uid" ]] && (( (8#$(stat -c '%a' -- "$1") & 8#077) == 0 ))
}
# What is wrong with one listed secret file, or nothing: it must be there, a regular file and not a link, owned by the
# backup's own user (root), readable by it, and no larger than the limit above. Group read stays allowed: the five
# database passwords are root:70, mode 0440, for PostgreSQL's own user. The file is opened, never read: no secret value
# enters this script.
secret_problem() {
  local path=$secret_root$1
  if [[ ! -e $path && ! -L $path ]]; then echo "is missing or cannot be reached"
  elif [[ -L $path ]]; then echo "is a link"
  elif [[ ! -f $path ]]; then echo "is not a regular file"
  elif [[ $(stat -c '%u' -- "$path") != "$owner_uid" ]]; then echo "is not owned by root"
  elif ! { : < "$path"; } 2> /dev/null; then echo "cannot be read"
  elif (( $(stat -c %s -- "$path" 2> /dev/null || echo 0) > secret_file_limit )); then
    echo "is larger than $secret_file_limit bytes"
  fi
}
# What went wrong with the server's secrets in this run, or nothing. A problem with them never costs the day's database
# copy (owner decision 508): skip_secrets remembers the first one, names it in the journal (a path and what is wrong,
# never a value), and the secrets are skipped while the database copy goes on. The run ends with status 4 after the
# manifest.
skip_secrets() {
  [[ -n $secrets_problem ]] || secrets_problem=$1
  printf "%s. The server's secrets are not copied in this run; the database copy goes on.\n" "${1^}" >&2
}
check_secret_files() {
  local secret problem
  for secret in "${secret_files[@]}"; do
    problem=$(secret_problem "$secret")
    if [[ -n $problem ]]; then
      skip_secrets "the server's secret file $secret $problem"
      return 0
    fi
  done
}
if [[ -n $secret_root && ( $secret_root != /* || -L $secret_root || ! -d $secret_root ) ]]; then
  fail "Expected a real, absolute directory as the tests' secret root."
fi
if [[ $directory != /* || -L $directory ]]; then fail "Expected a real, absolute state directory."; fi
mkdir -p -m 0700 -- "$directory"
if [[ $(stat -c '%u:%a' -- "$directory") != "$owner_uid:700" ]]; then fail "The state directory must be root-owned, mode 0700."; fi
exec {lock_fd}<"$directory"
flock -n "$lock_fd" || fail "Another off-server backup is already running."
# The record the alert reads. As soon as this run holds the lock, it writes its start (the epoch, to the nanosecond)
# to run-started. As it ends, however it ends short of being killed, it writes "START STATUS SINCE WARNING" to
# run-outcome: its exit status; for status 4, the start of the first of the unbroken series of status-4 runs it
# belongs to (its own start unless the previous run that recorded an outcome also ended with status 4); and "warning"
# if it raised a new size or free-space warning. A killed run leaves a start with no outcome of its own. A stop
# (SIGTERM, SIGINT, SIGHUP) ends the run with 128 plus the signal's number, so its outcome is never 0.
started=$(date -u +%s.%N)
[[ $started =~ ^[0-9]{1,12}\.[0-9]{9}$ ]] || fail "Could not read the clock."
printf '%s\n' "$started" > "$directory/.run-started.new"
mv -fT -- "$directory/.run-started.new" "$directory/run-started"
# Staging holds only the encrypted file, the fifo the table-of-contents reader reads from, that reader's listing,
# which names the dump's objects and holds no rows, the encrypted file of the server's secrets, and the manifest,
# written just before its upload (no rows either). What a killed run left behind is removed first, before any other
# check can stop this run, and after every run.
stage=$directory/staging
verifier='' secrets_problem='' new_warning=0
finish() {
  local status=$? since=- warned=- previous=()
  set +e
  if [[ -n $verifier ]]; then kill "$verifier" 2> /dev/null; fi
  rm -rf -- "$stage"
  if ((status == 4)); then
    since=$started
    if [[ -f $directory/run-outcome && ! -L $directory/run-outcome ]]; then
      read -r -a previous < "$directory/run-outcome"
      if [[ ${previous[1]:-} == 4 && ${previous[2]:-} =~ ^[0-9]{1,12}\.[0-9]{9}$ ]]; then since=${previous[2]}; fi
    fi
  fi
  ((new_warning == 0)) || warned=warning
  printf '%s %s %s %s\n' "$started" "$status" "$since" "$warned" > "$directory/.run-outcome.new" &&
    mv -fT -- "$directory/.run-outcome.new" "$directory/run-outcome"
}
trap finish EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
rm -rf -- "$stage"
mkdir -m 0700 -- "$stage"
# tar is not among them: it archives only the server's secrets, and a failure there must not cost the database copy.
for program in age curl docker openssl sha256sum tee; do
  command -v "$program" > /dev/null || fail "The off-server backup needs $program installed on the host."
done
# curl signs with the payload hash given in x-amz-content-sha256 only from 7.87.0; older curl uploads are refused (403).
# 7.87 also covers --retry-all-errors below, which needs 7.71.
[[ $(curl --version) =~ ^curl\ ([0-9]+)\.([0-9]+) ]] || fail "Could not read curl's version."
if ((BASH_REMATCH[1] < 7 || (BASH_REMATCH[1] == 7 && BASH_REMATCH[2] < 87))); then
  fail "The off-server backup needs curl 7.87 or newer to sign its uploads."
fi
private_file "$recipients" || fail "The age recipient file must be a root-owned regular file with mode 0600."
private_file "$credential_source" || fail "The storage credential file must be a root-owned regular file with mode 0600."
private_file "$credential" || fail "systemd must load the storage credential as offsite-s3 (LoadCredential=)."
check_secret_files

recipient_keys=()
while IFS= read -r line || [[ -n $line ]]; do
  line=${line%$'\r'}
  [[ -z $line || $line == \#* ]] && continue
  if [[ $line == AGE-SECRET-KEY-* ]]; then
    fail "The recipient file holds a private age identity. Remove it from this server and keep it offline."
  fi
  [[ $line =~ ^age1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{58}$ ]] || fail "The recipient file may hold only age public keys (age1...)."
  recipient_keys+=("$line")
done < "$recipients"
((${#recipient_keys[@]} > 0)) || fail "The recipient file holds no age public key."

# name=value lines. Values never appear in messages, arguments or logs.
endpoint='' region='' bucket='' access_key_id='' secret_access_key=''
seen=' '
while IFS= read -r line || [[ -n $line ]]; do
  line=${line%$'\r'}
  [[ -z $line || $line == \#* ]] && continue
  [[ $line =~ ^([a-z_]+)=(.*)$ ]] || fail "The storage credential file has a line that is not name=value."
  name=${BASH_REMATCH[1]}
  case $name in endpoint|region|bucket|access_key_id|secret_access_key) ;;
    *) fail "The storage credential file has an unknown setting." ;;
  esac
  [[ $seen != *" $name "* ]] || fail "The storage credential file sets $name twice."
  seen+="$name "
  printf -v "$name" '%s' "${BASH_REMATCH[2]}"
done < "$credential"
[[ $endpoint =~ ^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?$ ]] || fail "The storage endpoint must be https://host with no path."
[[ $region =~ ^[a-z0-9-]{1,40}$ ]] || fail "The storage region is missing or malformed."
[[ $bucket =~ ^[A-Za-z0-9][A-Za-z0-9.-]{1,61}[A-Za-z0-9]$ ]] || fail "The storage bucket name is missing or malformed."
[[ $access_key_id =~ ^[A-Za-z0-9]{8,128}$ ]] || fail "The storage key id is missing or malformed."
[[ $secret_access_key =~ ^[A-Za-z0-9+/=._~-]{16,256}$ ]] || fail "The storage secret is missing or malformed."

database=(docker compose --project-name "${COMPOSE_PROJECT_NAME:-askrigor}" --file /opt/askrigor/compose.yaml
  --file /opt/askrigor/compose.living-evidence.yaml exec -T living-evidence-postgres)
connect='PGPASSWORD=$(tr -d "\r\n" < "$POSTGRES_PASSWORD_FILE"); export PGPASSWORD PGHOST=127.0.0.1 PGUSER="$POSTGRES_USER"'
# After downtime across 03:10 UTC the persistent timer starts this as soon as the host is up, possibly before the
# database accepts connections, so wait for it, up to 15 minutes. The unit does not restart itself instead: under
# systemd's default restart mode every failed attempt would still start the OnFailure= alert.
for ((attempt = 1; ; attempt++)); do
  ready=$("${database[@]}" sh -eu -c "$connect;"' exec psql -XqAt --no-password -v ON_ERROR_STOP=1 --dbname="$1" \
    -c "SELECT 1"' psql "${databases[0]}" 2> /dev/null) || true
  [[ $ready == 1 ]] && break
  ((attempt < 30)) || fail "The database did not accept connections within 15 minutes. Nothing was uploaded."
  sleep 30
done
version=$("${database[@]}" pg_dump --version)
[[ $version =~ ^pg_dump\ \(PostgreSQL\)\ ([0-9]+(\.[0-9]+)?) ]] || fail "Could not read the database container's pg_dump version."
pg_dump_version=${BASH_REMATCH[1]}
dump_options=()
for table in "${excluded_table_data[@]}"; do dump_options+=("--exclude-table-data=$table"); done
# From PostgreSQL 18, pg_dump can also write planner statistics, whose most common values could repeat the left-out logs.
if ((${pg_dump_version%%.*} >= 18)); then dump_options+=(--no-statistics); fi

# One encrypted copy beside the live database, plus a 1 GiB reserve. The database size bounds its compressed dump.
estimate=0
for name in "${databases[@]}"; do
  size=$("${database[@]}" sh -eu -c "$connect;"' exec psql -XqAt --no-password -v ON_ERROR_STOP=1 --dbname="$1" \
    -c "SELECT pg_database_size(current_database())"' psql "$name")
  [[ $size =~ ^[0-9]+$ ]] || fail "Could not measure the database size."
  estimate=$((estimate + size))
done
need=$((estimate + 1073741824))
available=$(df -Pk -- "$stage" | awk 'END {print $4}')
if [[ ! $available =~ ^[0-9]+$ ]] || (( available * 1024 < need )); then
  fail "The off-server backup has insufficient free space for staging and its 1 GiB reserve."
fi

# A run name is never used twice. A rerun within the same second, or after the clock stepped back, would put a new copy
# under an earlier run's prefix, where that run's manifest could then describe different data. The last name taken is
# recorded before the dump; a new run waits at most 5 seconds for the clock to pass it, and otherwise refuses.
last_run=''
if [[ -e $directory/last-run || -L $directory/last-run ]]; then
  if [[ -f $directory/last-run && ! -L $directory/last-run ]]; then IFS= read -r last_run < "$directory/last-run" || true; fi
  [[ $last_run =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z$ ]] ||
    fail "The record of the last run's name is unreadable, so a new name could repeat it. Nothing was uploaded."
fi
for ((waited = 0; ; waited++)); do
  run_epoch=$(date -u +%s)
  run=$(date -u -d "@$run_epoch" +%Y-%m-%dT%H%M%SZ)
  [[ -n $last_run && ! $run > $last_run ]] || break
  if ((waited == 5)); then
    fail "This run's name, $run, is not later than the last run's, $last_run: the clock is behind. A run name must never repeat. Nothing was uploaded."
  fi
  sleep 1
done
printf '%s\n' "$run" > "$directory/.last-run.new"
mv -fT -- "$directory/.last-run.new" "$directory/last-run"
files=()
facts=()
total_bytes=0
staged=0
for name in "${databases[@]}"; do
  file=$name.pgdump.age
  # Each staging file may grow only to the smaller of the single-upload limit and the free space measured above less the
  # 1 GiB reserve and what is already staged. The kernel stops a write past it (the soft ulimit -f, in KiB), so a dump
  # larger than its estimate cannot fill the disk. The table-of-contents listing may grow to 16 MiB.
  limit=$((available * 1024 - 1073741824 - staged))
  ((limit <= max_object_bytes)) || limit=$max_object_bytes
  limit_kib=$((limit / 1024))
  ((limit_kib > 0)) || fail "The off-server backup has no space left for staging $name. Nothing was uploaded."
  # The facts the restore compares, taken just before this database's dump. pg_dump's snapshot starts a moment later,
  # so a row count can differ by rows written in between: the manifest labels them rows-before-dump.
  answer=$("${database[@]}" sh -eu -c "$connect;"' exec psql -XqAt --no-password -v ON_ERROR_STOP=1 --dbname="$1"' \
    psql "$name" < <(facts_sql)) || fail "Could not count the core tables of $name before its dump. Nothing was uploaded."
  read_facts <<< "$answer" || fail "The count of $name's core tables had an unexpected form. Nothing was uploaded."
  facts+=("tables $name $fact_tables" "migration $name $fact_migration")
  for index in "${!core_tables[@]}"; do facts+=("rows-before-dump $name ${core_tables[index]} ${fact_rows[index]}"); done
  # A second reader lists the stream's table of contents as it passes, so the leave-outs are checked in the copy itself.
  mkfifo -m 0600 -- "$stage/toc.fifo"
  (ulimit -S -f 16384; exec "${database[@]}" sh -c 'pg_restore --list && exec cat > /dev/null') < "$stage/toc.fifo" \
    > "$stage/toc" &
  verifier=$!
  # pg_dump takes one consistent snapshot of the database for the whole dump.
  set +e
  "${database[@]}" sh -eu -c "$connect;"' name=$1; shift; exec pg_dump --no-password --format=custom \
    --dbname="$name" --lock-wait-timeout=30s --no-unlogged-table-data "$@"' pg_dump "$name" "${dump_options[@]}" |
    tee -- "$stage/toc.fifo" | (ulimit -S -f "$limit_kib"; exec age --encrypt --recipients-file "$recipients" \
      --output "$stage/$file")
  statuses=("${PIPESTATUS[@]}")
  wait "$verifier"
  statuses+=("$?")
  set -e
  verifier=
  # A program stopped at the limit dies of SIGXFSZ (status 153), or, as Go programs such as age do, gets an error from
  # the write and exits; either way the file has reached the limit.
  if [[ ${statuses[2]} != 0 && -f $stage/$file ]] && (($(stat -c %s -- "$stage/$file") >= limit_kib * 1024)); then
    fail "The locked dump of $name reached the $((limit_kib * 1024))-byte limit for its staging file (the smaller of the single-upload limit and the free space less the 1 GiB reserve) and was stopped. Nothing was uploaded."
  fi
  if [[ ${statuses[*]} != '0 0 0 0' ]]; then
    fail "The locked dump of $name failed (dump ${statuses[0]}, copy ${statuses[1]}, age ${statuses[2]}, readback ${statuses[3]}). Nothing was uploaded."
  fi
  rm -f -- "$stage/toc.fifo"
  grep -Eq '^[0-9]+; [0-9]+ [0-9]+ TABLE DATA ' "$stage/toc" || fail "The dump of $name holds no table data."
  for table in "${excluded_table_data[@]}"; do
    if grep -Eq "^[0-9]+; [0-9]+ [0-9]+ TABLE DATA ${table%%.*} ${table#*.}( |\$)" "$stage/toc"; then
      fail "The dump of $name held rows of a table that stays out of the copy. Nothing was uploaded."
    fi
  done
  # Statistics entries name a table or an index, so an index on a left-out table would hide behind its own name: the
  # copy holds no statistics at all.
  if grep -Eq '^[0-9]+; [0-9]+ [0-9]+ STATISTICS DATA ' "$stage/toc"; then
    fail "The dump of $name held planner statistics, which can repeat values of the tables that stay out of the copy. Nothing was uploaded."
  fi
  rm -f -- "$stage/toc"
  files+=("$name:$file")
  staged=$((staged + $(stat -c %s -- "$stage/$file")))
done

# The server's secret files, archived by tar straight into age to the same public key: no plain archive or copy of any
# of them is written, staging included, and no value passes through this script, its arguments or its messages. tar
# archives each listed path itself, never what a link points to and nothing inside a directory (--no-recursion), and
# the list is checked once more just before. Two listed paths that are hard links to one file are both archived as
# regular files (--hard-dereference), which the restore requires. The archive names the paths without their leading
# "/". Its encrypted file may grow to 16 MiB. A failed archive, or an encrypted file whose size or SHA-256 cannot be
# read, is remembered, its file removed, and the database copy goes on.
[[ -n $secrets_problem ]] || check_secret_files
if [[ -z $secrets_problem ]]; then
  secret_members=()
  for secret in "${secret_files[@]}"; do secret_members+=("${secret#/}"); done
  set +e
  tar --create --file=- --format=ustar --numeric-owner --no-recursion --hard-dereference \
    --directory="${secret_root:-/}" -- \
    "${secret_members[@]}" | (ulimit -S -f 16384; exec age --encrypt --recipients-file "$recipients" \
      --output "$stage/$secrets_name")
  statuses=("${PIPESTATUS[@]}")
  set -e
  if [[ ${statuses[*]} != '0 0' ]]; then
    rm -f -- "$stage/$secrets_name"
    skip_secrets "the locked copy of the server's secrets failed (archive ${statuses[0]}, age ${statuses[1]})"
  fi
fi
# Its size and SHA-256, for the manifest, read before its upload.
if [[ -z $secrets_problem ]]; then
  if ! secrets_bytes=$(stat -c %s -- "$stage/$secrets_name") || [[ ! $secrets_bytes =~ ^[0-9]+$ ]] ||
      ! secrets_sha=$(sha256sum -- "$stage/$secrets_name") || [[ ! ${secrets_sha%% *} =~ ^[0-9a-f]{64}$ ]]; then
    rm -f -- "$stage/$secrets_name"
    skip_secrets "the size or SHA-256 of the locked file of the server's secrets could not be read"
  fi
fi

# The manifest's file lines, and the size check, before any upload. The manifest itself is written after the upload of
# the server's secrets, because it lists them only when they reached the bucket.
file_lines=()
for entry in "${files[@]}"; do
  file=${entry#*:}
  bytes=$(stat -c %s -- "$stage/$file")
  ((bytes <= max_object_bytes)) ||
    fail "The locked dump of ${entry%%:*} exceeds the 5,000,000,000-byte single-upload limit. Nothing was uploaded."
  total_bytes=$((total_bytes + bytes))
  sha=$(sha256sum -- "$stage/$file")
  file_lines+=("file ${entry%%:*} $file $bytes ${sha%% *}")
done

# The configuration on standard input keeps the endpoint, bucket and key out of process arguments and error output.
# An upload counts only when curl ends with exit status 0 and the bucket answered 200. A PUT whose answer was lost can
# still have stored a version; curl's retry, or the next run under a new name, uploads it again. A failed upload of the
# database copy or the manifest stops the run. A failed upload of the server's secrets (third argument "secrets") is
# remembered instead, and the run goes on to the manifest. That upload has its own time limit: each try at most 600
# seconds, and no new try after 600 seconds (curl's --max-time counts each try), so a slow upload of the secrets
# cannot use up the service's 3 hours before the manifest.
put_object() {
  local sha md5 status code=0 limits=()
  if ! sha=$(sha256sum -- "$stage/$1") || ! md5=$(openssl dgst -md5 -binary -- "$stage/$1" | base64); then
    if [[ ${3:-} == secrets ]]; then
      skip_secrets "reading $1 for its upload failed"
      return 0
    fi
    fail "Reading $1 for its upload failed. The run is incomplete without its manifest."
  fi
  sha=${sha%% *}
  [[ ${3:-} != secrets ]] || limits=(--max-time 600 --retry-max-time 600)
  status=$(printf 'url = "%s/%s/daily/%s/%s"\nuser = "%s:%s"\naws-sigv4 = "aws:amz:%s:s3"\n' "$endpoint" "$bucket" "$run" \
      "$1" "$access_key_id" "$secret_access_key" "$region" |
    curl --disable --config - --silent --proto '=https' --tlsv1.2 --connect-timeout 30 "${limits[@]}" --speed-limit 1024 \
      --speed-time 120 --retry 4 --retry-delay 15 --retry-all-errors --upload-file "$stage/$1" --header "Content-Type: $2" \
      --header "x-amz-content-sha256: $sha" --header "Content-MD5: $md5" --output /dev/null --write-out '%{http_code}') ||
    code=$?
  if [[ $code != 0 || $status != 200 ]]; then
    if [[ ${3:-} == secrets ]]; then
      skip_secrets "uploading $1 failed (curl exit $code, HTTP status ${status:-none})"
      return 0
    fi
    fail "Uploading $1 failed (curl exit $code, HTTP status ${status:-none}). The run is incomplete without its manifest."
  fi
}
# The database copy first, then the server's secrets, and the manifest last: a run without one is incomplete, and the
# restore refuses it. A failed upload of the database copy or the manifest stops the run there; what was already
# uploaded stays (this key cannot delete).
for entry in "${files[@]}"; do put_object "${entry#*:}" application/octet-stream; done
[[ -n $secrets_problem ]] || put_object "$secrets_name" application/octet-stream secrets

{
  printf 'askrigor-offsite-backup 1\nrun %s\ncreated %s\npg_dump %s\n' "$run" \
    "$(date -u -d "@$run_epoch" +%Y-%m-%dT%H:%M:%SZ)" "$pg_dump_version"
  for key in "${recipient_keys[@]}"; do printf 'recipient %s\n' "$key"; done
  for table in "${excluded_table_data[@]}"; do printf 'excluded-table-data %s\n' "$table"; done
  printf '%s\n' "${facts[@]}"
  # The encrypted file of the server's secrets, only when this run uploaded it: its name, size, SHA-256 and how many
  # files it holds, never their names or contents.
  if [[ -z $secrets_problem ]]; then
    printf 'secrets %s %s %s %s\n' "$secrets_name" "$secrets_bytes" "${secrets_sha%% *}" "${#secret_files[@]}"
  fi
  printf '%s\n' "${file_lines[@]}"
} > "$stage/manifest.txt"
put_object manifest.txt text/plain

printf '%s\n%s\n' "$run_epoch" "$run" > "$directory/.last-success.new"
mv -fT -- "$directory/.last-success.new" "$directory/last-success"
mv -fT -- "$stage/manifest.txt" "$directory/last-manifest.txt"

# Warn before a limit stops the copy: past half the single-upload limit, or with free space under twice what a copy
# needs. Each warning goes to the journal on every run, and the warnings file lists the active ones. A warning that the
# previous copy did not have also ends this run with status 3, once and after the upload, so the unit's OnFailure= alert
# files an issue. A run whose secrets were not copied ends with status 4 instead; its outcome still says it raised a
# new warning, and the alert reports that warning too.
warnings=()
if ((total_bytes > max_object_bytes / 2)); then
  warnings+=(size)
  echo "Warning: this copy is $total_bytes bytes, past half the 5,000,000,000-byte single-upload limit." >&2
fi
if ((available * 1024 < 2 * need)); then
  warnings+=(disk)
  echo "Warning: staging had $((available * 1024)) bytes free, under twice the $need bytes a copy needs." >&2
fi
previous=()
if [[ -f $directory/warnings && ! -L $directory/warnings ]]; then mapfile -t previous < "$directory/warnings"; fi
for kind in "${warnings[@]}"; do [[ " ${previous[*]} " == *" $kind "* ]] || new_warning=1; done
if ((${#warnings[@]} == 0)); then
  rm -f -- "$directory/warnings"
else
  printf '%s\n' "${warnings[@]}" > "$directory/.warnings.new"
  mv -fT -- "$directory/.warnings.new" "$directory/warnings"
fi
if [[ -n $secrets_problem ]]; then
  printf "Off-server locked copy %s: the database copy is uploaded and complete (%s database file(s) of %s bytes, and the manifest), but the server's secrets were NOT copied: %s. The run ends as failed (status 4); the alert files one issue while the secrets keep failing.\n" \
    "$run" "${#files[@]}" "$total_bytes" "$secrets_problem" >&2
  exit 4
fi
printf "Off-server locked copy %s uploaded: %s database file(s) of %s bytes, the server's secrets (%s files) and the manifest.\n" \
  "$run" "${#files[@]}" "$total_bytes" "${#secret_files[@]}"
if ((new_warning)); then exit 3; fi
