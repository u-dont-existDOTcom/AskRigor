#!/usr/bin/env bash
# On a trusted machine, never the production server (owner decision 501b): download one locked off-server copy with
# the owner's separate read key, check it against its manifest, unlock it with the owner's offline age identity and
# restore it into a separate, empty database in a throwaway PostgreSQL container. The unlocked dump is never written
# to disk: age streams it straight into pg_restore. A copy is untrusted input: restore it only into that container.
# After a suspected break-in on the server, use `versions` and `restore-version` with a run from before it: a stolen
# server key can hide copies and add newer versions and later runs, but Object Lock keeps the versions it wrote.
set -euo pipefail
export LC_ALL=C
umask 077

fail() { printf '%s\n' "$1" >&2; exit 1; }
usage() {
  fail "Usage: restore-offsite-backup.sh list READ_CREDENTIALS
       restore-offsite-backup.sh versions READ_CREDENTIALS [RUN]
       restore-offsite-backup.sh restore READ_CREDENTIALS AGE_IDENTITY RUN|latest TARGET_DATABASE [SOURCE_DATABASE]
       restore-offsite-backup.sh restore-version [--clock-difference=MINUTES] READ_CREDENTIALS AGE_IDENTITY RUN MANIFEST_VERSION TARGET_DATABASE [SOURCE_DATABASE]"
}
(($# >= 2)) || usage
command=$1
# How many minutes the server's clock may have been off when it made a run (restore-version only; see below).
clock_minutes=15
if [[ $command == restore-version && $2 == --clock-difference=* ]]; then
  clock_minutes=${2#--clock-difference=}
  [[ $clock_minutes =~ ^[0-9]{1,4}$ ]] || fail "Give --clock-difference=MINUTES as a whole number of minutes."
  set -- "$1" "${@:3}"
  (($# >= 2)) || usage
fi
credentials=$2
case $command in
  list) (($# == 2)) || usage ;;
  versions) (($# == 2 || $# == 3)) || usage ;;
  restore) (($# == 5 || $# == 6)) || usage ;;
  restore-version) (($# == 6 || $# == 7)) || usage ;;
  *) usage ;;
esac
for program in curl sha256sum; do command -v "$program" > /dev/null || fail "Install $program first."; done
# curl signs with the payload hash given in an x-amz-content-sha256 header only from 7.87.0, and curl 7.87 and 7.88 do
# not add that header, which S3 requires, to a GET by themselves (an independent review read their source). Every
# request here has no body, so each one sends the SHA-256 of the empty string explicitly (empty_body_sha256 below).
[[ $(curl --version) =~ ^curl\ ([0-9]+)\.([0-9]+) ]] || fail "Could not read curl's version."
curl_major=$((10#${BASH_REMATCH[1]})) curl_minor=$((10#${BASH_REMATCH[2]}))
if ((curl_major < 7 || (curl_major == 7 && curl_minor < 87))); then
  fail "The restore needs curl 7.87 or newer to sign its requests."
fi

# The read key is the owner's own: a regular file owned by this user, with no group or other access.
if [[ ! -f $credentials || -L $credentials || $(stat -c '%u' -- "$credentials") != "$EUID" ||
    $(( 8#$(stat -c '%a' -- "$credentials") & 8#077 )) != 0 ]]; then
  fail "The read credential file must be your own regular file with mode 0600."
fi
endpoint='' region='' bucket='' access_key_id='' secret_access_key=''
seen=' '
while IFS= read -r line || [[ -n $line ]]; do
  line=${line%$'\r'}
  [[ -z $line || $line == \#* ]] && continue
  [[ $line =~ ^([a-z_]+)=(.*)$ ]] || fail "The read credential file has a line that is not name=value."
  name=${BASH_REMATCH[1]}
  case $name in endpoint|region|bucket|access_key_id|secret_access_key) ;;
    *) fail "The read credential file has an unknown setting." ;;
  esac
  [[ $seen != *" $name "* ]] || fail "The read credential file sets $name twice."
  seen+="$name "
  printf -v "$name" '%s' "${BASH_REMATCH[2]}"
done < "$credentials"
[[ $endpoint =~ ^https://[A-Za-z0-9.-]+(:[0-9]{1,5})?$ ]] || fail "The storage endpoint must be https://host with no path."
[[ $region =~ ^[a-z0-9-]{1,40}$ ]] || fail "The storage region is missing or malformed."
[[ $bucket =~ ^[A-Za-z0-9][A-Za-z0-9.-]{1,61}[A-Za-z0-9]$ ]] || fail "The storage bucket name is missing or malformed."
[[ $access_key_id =~ ^[A-Za-z0-9]{8,128}$ ]] || fail "The storage key id is missing or malformed."
[[ $secret_access_key =~ ^[A-Za-z0-9+/=._~-]{16,256}$ ]] || fail "The storage secret is missing or malformed."

run_pattern='^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z$'
# The logs whose table data stays out of every copy, the same list as offsite-backup.sh's (tests/offsite-backup.test.ts
# compares them). A manifest that does not name all of them is refused, so the row check after the restore never rests
# on the copy's own manifest alone.
excluded_table_data=(
  living_evidence.research_error_log
  living_evidence.research_full_call_log
  living_evidence.research_full_call_log_erasures
)
version_pattern='^[A-Za-z0-9._+/=-]{1,1024}$'
work=$(mktemp -d -- "${TMPDIR:-/tmp}/askrigor-offsite-restore.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
# RFC 3986 encoding for a query value: every byte except the unreserved A-Z a-z 0-9 - . _ ~ as %XX in capitals, once.
encode() {
  local text=$1 out='' character i
  for ((i = 0; i < ${#text}; i++)); do
    character=${text:i:1}
    case $character in
      [A-Za-z0-9._~-]) out+=$character ;;
      *) printf -v character '%%%02X' "'$character"; out+=$character ;;
    esac
  done
  printf '%s' "$out"
}
# A query string in the canonical form AWS Signature Version 4 signs: from NAME ENCODED_VALUE pairs, each value already
# encoded once by encode(), sorted by name, and every name followed by "=" even with no value. Sent in this form, the
# bytes on the wire are the bytes every curl from 7.87 signs, and the bytes the bucket rebuilds to check the signature.
canonical_query() {
  local pairs=() sorted=() IFS
  while (($# >= 2)); do pairs+=("$1=$2"); shift 2; done
  mapfile -t sorted < <(printf '%s\n' "${pairs[@]}" | LC_ALL=C sort -t = -k 1,1)
  IFS='&'
  printf '?%s' "${sorted[*]}"
}
# GET one object or listing (path after the bucket) into a private file. The key stays out of arguments and output.
# Each try may take at most 3 hours (a 5,000,000,000-byte copy needs about 463 kB/s), so a stalled download ends.
empty_body_sha256=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
fetch() {
  local status code=0
  # curl 8.14 to 8.18 decode a %2B in a query value and sign it as a space, so the bucket refuses the request (curl issue
  # 20543, fixed in 8.19.0). An S3 version id or a continuation marker can hold a "+".
  if [[ $1 == *\?*%2B* ]] && ((curl_major == 8 && curl_minor >= 14 && curl_minor <= 18)); then
    fail "curl $curl_major.$curl_minor signs a \"+\" in a request's query as a space, and the bucket would refuse this request (curl issue 20543, fixed in curl 8.19.0). Run the restore with curl 8.19 or newer, or 8.13 or older."
  fi
  status=$(printf 'url = "%s/%s%s"\nuser = "%s:%s"\naws-sigv4 = "aws:amz:%s:s3"\n' "$endpoint" "$bucket" "$1" \
      "$access_key_id" "$secret_access_key" "$region" |
    curl --disable --config - --silent --proto '=https' --tlsv1.2 --connect-timeout 30 --max-time 10800 --retry 4 \
      --retry-delay 5 --header "x-amz-content-sha256: $empty_body_sha256" --output "$2" --write-out '%{http_code}') ||
    code=$?
  # Nothing is read from a transfer that curl did not finish, whatever status the bucket sent before it broke off.
  if [[ $code != 0 ]]; then
    fail "A download from the bucket did not complete (curl exit $code, HTTP status ${status:-none}). Nothing from it was used; try again."
  fi
  [[ $status == 200 ]] || fail "Downloading from the bucket failed (HTTP status ${status:-none}). Check the read key."
}
runs() {
  fetch "$(canonical_query list-type 2 prefix daily)" "$work/listing.xml"
  if grep -q '<IsTruncated>true</IsTruncated>' "$work/listing.xml"; then
    echo "The bucket lists more than one page of copies; showing the first page only." >&2
  fi
  grep -o '<Key>daily/[0-9]\{4\}-[0-9]\{2\}-[0-9]\{2\}T[0-9]\{6\}Z/manifest\.txt</Key>' "$work/listing.xml" |
    sed 's|^<Key>daily/||; s|/manifest\.txt</Key>$||' | sort -u || true
}
# One field of the listing element being read.
field() { sed -n "s|.*<$1>\([^<]*\)</$1>.*|\1|p" <<< "$element"; }
# Every version and hide marker under a prefix, through all pages, as lines of
# "RUN OBJECT UPLOADED KIND VERSION_ID BYTES", oldest upload first. KIND is current, older or hide-marker.
# A listing may come on one line or indented with one tag per line, so each page is joined into one line before it is
# split into entries. An entry whose name, version id, upload time or size cannot be read stops the command, so an
# unreadable listing never looks like an empty bucket. Names the server never writes are counted and left out.
object_versions() {
  local key_marker='' version_marker='' pages=0 pairs element key run object version uploaded latest size kind
  local entries unreadable others=0
  : > "$work/versions.txt"
  while :; do
    pairs=(prefix "$(encode "$1")" versions '')
    [[ -n $key_marker ]] && pairs+=(key-marker "$(encode "$key_marker")")
    [[ -n $version_marker ]] && pairs+=(version-id-marker "$(encode "$version_marker")")
    fetch "$(canonical_query "${pairs[@]}")" "$work/page.xml"
    tr -d '\r\n' < "$work/page.xml" > "$work/page.flat"
    entries=0 unreadable=0
    while IFS= read -r element || [[ -n $element ]]; do
      case $element in '<Version>'*) kind=version ;; '<DeleteMarker>'*) kind=hide-marker ;; *) continue ;; esac
      ((++entries))
      key=$(field Key) version=$(field VersionId) uploaded=$(field LastModified) latest=$(field IsLatest)
      size=$(field Size)
      if [[ $uploaded =~ ^([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})(\.[0-9]+)?Z$ ]]; then
        uploaded=${BASH_REMATCH[1]}Z
      else
        uploaded=
      fi
      if [[ -z $key || -z $uploaded || ! $version =~ $version_pattern ]] ||
          [[ $kind == version && ! $size =~ ^[0-9]+$ ]]; then
        ((++unreadable))
        continue
      fi
      if [[ ! $key =~ ^daily/([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z)/(manifest\.txt|[a-z0-9_]+\.pgdump\.age)$ ]]; then
        ((++others))
        continue
      fi
      run=${BASH_REMATCH[1]} object=${BASH_REMATCH[2]}
      if [[ $kind == version ]]; then
        if [[ $latest == true ]]; then kind=current; else kind=older; fi
      else
        size=-
      fi
      printf '%s %s %s %s %s %s\n' "$run" "$object" "$uploaded" "$kind" "$version" "$size" >> "$work/versions.txt"
    done < <(sed -e 's/<Version>/\n&/g; s/<DeleteMarker>/\n&/g' -- "$work/page.flat")
    if ((unreadable > 0)); then
      fail "This script could not read $unreadable of the $entries entries on a page of the bucket's version listing. Nothing was listed or restored."
    fi
    grep -q '<IsTruncated>true</IsTruncated>' "$work/page.flat" || break
    key_marker=$(sed -n 's|.*<NextKeyMarker>\([^<]*\)</NextKeyMarker>.*|\1|p' "$work/page.flat")
    version_marker=$(sed -n 's|.*<NextVersionIdMarker>\([^<]*\)</NextVersionIdMarker>.*|\1|p' "$work/page.flat")
    [[ -n $key_marker ]] || fail "The bucket's version listing has no next page marker."
    ((++pages < 1000)) || fail "The bucket's version listing has more than 1000 pages."
  done
  if ((others > 0)); then
    echo "Left out of the list: $others versions or hide markers under $1 with names the server never writes." >&2
  fi
  sort -k3,3 -k1,1 -k2,2 -o "$work/versions.txt" -- "$work/versions.txt"
}

if [[ $command == list ]]; then
  listed=$(runs)
  [[ -n $listed ]] || fail "The bucket holds no complete copy."
  printf '%s\n' "$listed"
  exit 0
fi
if [[ $command == versions ]]; then
  prefix=daily/
  if (($# == 3)); then
    [[ $3 =~ $run_pattern ]] || fail "Name the copy as listed, for example 2026-12-13T031000Z."
    prefix=daily/$3/
  fi
  object_versions "$prefix"
  [[ -s $work/versions.txt ]] || fail "The bucket holds no version of any copy under $prefix."
  printf 'RUN OBJECT UPLOADED STATE VERSION BYTES\n'
  cat -- "$work/versions.txt"
  exit 0
fi

identity=$3
run=$4
if [[ $command == restore-version ]]; then
  manifest_version=$5 target=$6 source_database=${7:-askrigor_living_evidence}
else
  manifest_version='' target=$5 source_database=${6:-askrigor_living_evidence}
fi
container=${ASKRIGOR_RESTORE_CONTAINER:-askrigor-restore}
command -v age > /dev/null || fail "Install age first."
command -v docker > /dev/null || fail "Install Docker first."
[[ -f $identity && -r $identity ]] || fail "The age identity file is missing or unreadable. Plug in the offline copy."
if [[ $run == latest ]]; then
  run=$(runs | tail -n 1)
  [[ -n $run ]] || fail "The bucket holds no complete copy."
fi
[[ $run =~ $run_pattern ]] || fail "Name the copy as listed, for example 2026-12-13T031000Z."
if [[ $command == restore-version && ! $manifest_version =~ $version_pattern ]]; then
  fail "Name the manifest's version as the versions list shows it."
fi
if [[ ! $target =~ ^[a-z][a-z0-9_]{0,62}$ || $target == postgres || $target == template0 || $target == template1 ]]; then
  fail "Name a separate, empty recovery database (lowercase letters, digits and underscores)."
fi
[[ $source_database =~ ^[a-z][a-z0-9_]{0,62}$ ]] || fail "The source database name is malformed."

if [[ $command == restore-version ]]; then
  # The server uploads a run's files after the run starts and within the service's 3-hour limit. A run's name comes from
  # the server's clock, but a version's upload time from the bucket's. The bucket still accepts signed uploads from a
  # server whose clock is up to about 15 minutes off (Amazon's limit for signed requests as review 2 recalled it; not
  # checked against either company's documentation here), so a version up to 15 minutes outside the window can still be
  # the server's. Further out it is refused, with the difference, unless --clock-difference allows that much.
  started=$(date -u -d "${run:0:10} ${run:11:2}:${run:13:2}:${run:15:2}" +%s)
  # Whole minutes, rounded up, by which an upload time falls outside the run's 3 hours; 0 inside them.
  minutes_outside() {
    local uploaded
    uploaded=$(date -u -d "$1" +%s)
    if ((uploaded < started)); then
      echo $(((started - uploaded + 59) / 60))
    elif ((uploaded > started + 3 * 3600)); then
      echo $(((uploaded - started - 3 * 3600 + 59) / 60))
    else
      echo 0
    fi
  }
  object_versions "daily/$run/"
  chosen=$(awk -v version="$manifest_version" '$2 == "manifest.txt" && $5 == version && $4 != "hide-marker"' \
    "$work/versions.txt")
  [[ -n $chosen ]] || fail "Run $run has no manifest version $manifest_version. Pick one from the versions list."
  read -r _ _ uploaded _ <<< "$chosen"
  outside=$(minutes_outside "$uploaded")
  if ((outside > clock_minutes)); then
    fail "That manifest version was uploaded at $uploaded, $outside minutes outside the 3 hours in which the server makes run $run, and $clock_minutes minutes are allowed for the server's clock. Treat it as not written by the server. Only if you know the server's clock was that far off when it made this run, run again with --clock-difference=$outside."
  fi
  fetch "/daily/$run/manifest.txt$(canonical_query versionId "$(encode "$manifest_version")")" "$work/manifest.txt"
else
  fetch "/daily/$run/manifest.txt" "$work/manifest.txt"
fi
[[ $(head -n 1 -- "$work/manifest.txt") == 'askrigor-offsite-backup 1' ]] || fail "The manifest has an unknown format."
grep -qx "run $run" "$work/manifest.txt" || fail "The manifest belongs to another run."
dump_major=$(sed -n 's/^pg_dump \([0-9][0-9]*\).*/\1/p' "$work/manifest.txt")
[[ $dump_major =~ ^[0-9]+$ ]] || fail "The manifest does not say which pg_dump made the copy."
excluded=()
while read -r kind table; do
  [[ $kind == excluded-table-data ]] || continue
  [[ $table =~ ^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$ ]] || fail "The manifest lists a malformed table name."
  excluded+=("$table")
done < "$work/manifest.txt"
for table in "${excluded_table_data[@]}"; do
  [[ " ${excluded[*]} " == *" $table "* ]] ||
    fail "The manifest does not list $table among the logs left out of the copy. The restore refuses such a copy."
done
entry=$(grep -E "^file $source_database [a-z0-9_]+\.pgdump\.age [0-9]+ [0-9a-f]{64}$" "$work/manifest.txt") ||
  fail "The manifest has no copy of $source_database."
read -r _ _ file bytes sha <<< "$entry"

pg=(docker exec -i "$container")
restore_version=$("${pg[@]}" pg_restore --version) || fail "Start the throwaway PostgreSQL container $container first."
[[ $restore_version =~ ^pg_restore\ \(PostgreSQL\)\ ([0-9]+) ]] || fail "Could not read the container's pg_restore version."
((BASH_REMATCH[1] >= dump_major)) || fail "The container's pg_restore is older than the pg_dump that made the copy."
query() { "${pg[@]}" psql -XqAt -v ON_ERROR_STOP=1 --username=postgres --dbname="$1"; }
exists=$(query postgres <<< "SELECT count(*) FROM pg_database WHERE datname = '$target';")
[[ $exists == 1 ]] || fail "Create the empty recovery database $target in the container first."
relations=$(query "$target" <<'SQL'
SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND n.nspname NOT LIKE 'pg\_toast%'
  AND n.nspname NOT LIKE 'pg\_temp%';
SQL
)
[[ $relations == 0 ]] || fail "The recovery database $target is not empty. Restore only into a new, empty database."

matches() {
  local actual
  [[ $(stat -c %s -- "$work/$file") == "$bytes" ]] || return 1
  actual=$(sha256sum -- "$work/$file")
  [[ ${actual%% *} == "$sha" ]]
}
if [[ $command == restore-version ]]; then
  # The oldest version of the copy whose size and SHA-256 match the chosen manifest. That SHA-256 already pins the
  # bytes, so only the manifest version's upload time is checked against the run's window.
  found=
  while read -r _ object _ kind version size; do
    [[ $object == "$file" && $kind != hide-marker && $size == "$bytes" ]] || continue
    fetch "/daily/$run/$file$(canonical_query versionId "$(encode "$version")")" "$work/$file"
    if matches; then found=$version; break; fi
  done < "$work/versions.txt"
  [[ -n $found ]] || fail "No version of $file in run $run matches its manifest."
else
  fetch "/daily/$run/$file" "$work/$file"
  [[ $(stat -c %s -- "$work/$file") == "$bytes" ]] || fail "The downloaded copy's size does not match its manifest."
  matches || fail "The downloaded copy's SHA-256 does not match its manifest."
fi

# age asks for the identity's passphrase on the terminal when the offline copy is passphrase-protected.
if ! age --decrypt --identity "$identity" -- "$work/$file" |
    "${pg[@]}" pg_restore --username=postgres --dbname="$target" --no-owner --no-privileges --exit-on-error \
      --single-transaction; then
  fail "The restore failed and was rolled back. Check the identity, the container and the recovery database."
fi
rm -f -- "$work/$file"

# PostgreSQL looks up every table a statement names before it runs any of it, so whether a table exists is asked in a
# query of its own, and its rows are counted only when it does. A copy of a database that predates a log lacks it.
in_target() {
  local answer
  answer=$(query "$target" <<< "SELECT to_regclass('$1') IS NOT NULL;")
  [[ $answer == t || $answer == f ]] || fail "Could not ask the recovery database $target whether $1 exists."
  [[ $answer == t ]]
}
present=() absent=()
for table in "${excluded[@]}"; do
  if ! in_target "$table"; then absent+=("$table"); continue; fi
  rows=$(query "$target" <<< "SELECT count(*) FROM $table;")
  [[ $rows == 0 ]] || fail "The restored copy holds rows of $table, which should stay out of backups. Drop $target."
  present+=("$table")
done
tables=$(query "$target" <<< "SELECT count(*) FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema');")
latest=none
if in_target living_evidence.schema_migrations; then
  latest=$(query "$target" <<< "SELECT max(migration_id) FROM living_evidence.schema_migrations;")
fi
if ((${#absent[@]} == 0)); then
  logs="the ${#present[@]} logs that stay out of backups are empty"
else
  printf -v names '%s, ' "${absent[@]}"
  logs="the logs that stay out of backups are empty or not in this copy (not in it: ${names%, })"
fi
printf 'Restored copy %s of %s into %s: %s tables, latest migration %s, and %s.\n' \
  "$run" "$source_database" "$target" "$tables" "$latest" "$logs"
printf 'The recovery database holds private research data. Remove the container when the check is done.\n'
