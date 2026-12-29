#!/usr/bin/env bash
# On a trusted machine, never the production server (owner decision 501b): download one locked off-server copy with
# the owner's separate read key, check it against its manifest, unlock it with the owner's offline age identity and
# restore it into a separate, empty database in a throwaway PostgreSQL container. The unlocked dump is never written
# to disk: age streams it straight into pg_restore. A copy is untrusted input: restore it only into that container.
# After a suspected break-in on the server, use `versions` and `restore-version` with a run from before it: a stolen
# server key can hide copies and add newer versions and later runs, but Object Lock keeps the versions it wrote.
# `restore-secrets` and `restore-secrets-version` unlock a run's locked file of the server's secrets (owner decision
# 508, 3c) into a new private directory, without writing a plain copy anywhere else, and print only the files' names.
# An unlock that fails or is stopped removes what it wrote.
set -euo pipefail
export LC_ALL=C
umask 077

fail() { printf '%s\n' "$1" >&2; exit 1; }
usage() {
  fail "Usage: restore-offsite-backup.sh list READ_CREDENTIALS
       restore-offsite-backup.sh versions READ_CREDENTIALS [RUN]
       restore-offsite-backup.sh retention READ_CREDENTIALS RUN
       restore-offsite-backup.sh restore READ_CREDENTIALS AGE_IDENTITY RUN|latest TARGET_DATABASE [SOURCE_DATABASE]
       restore-offsite-backup.sh restore-version --uploaded-before=YYYY-MM-DDTHH:MM:SSZ [--clock-difference=MINUTES] READ_CREDENTIALS AGE_IDENTITY RUN MANIFEST_VERSION TARGET_DATABASE [SOURCE_DATABASE]
       restore-offsite-backup.sh restore-secrets READ_CREDENTIALS AGE_IDENTITY RUN|latest TARGET_DIRECTORY
       restore-offsite-backup.sh restore-secrets-version --uploaded-before=YYYY-MM-DDTHH:MM:SSZ [--clock-difference=MINUTES] READ_CREDENTIALS AGE_IDENTITY RUN MANIFEST_VERSION TARGET_DIRECTORY"
}
(($# >= 2)) || usage
command=$1
# The options of restore-version and restore-secrets-version, in either order. --uploaded-before is required: the UTC
# time before which the break-in cannot have started. Only a manifest version the bucket received before it is used.
# --clock-difference: how many minutes the server's clock may have been off when it made the run (see below).
clock_minutes=15
uploaded_before=''
if [[ $command == restore-version || $command == restore-secrets-version ]]; then
  clock_given=''
  while (($# >= 2)) && [[ $2 == --* ]]; do
    case $2 in
      --clock-difference=*)
        [[ -z $clock_given ]] || fail "Give --clock-difference once."
        clock_given=1 clock_minutes=${2#--clock-difference=}
        [[ $clock_minutes =~ ^[0-9]{1,4}$ ]] || fail "Give --clock-difference=MINUTES as a whole number of minutes."
        # Read in base 10: Bash would read 08 as a broken octal number, and the window check would pass silently.
        clock_minutes=$((10#$clock_minutes)) ;;
      --uploaded-before=*)
        [[ -z $uploaded_before ]] || fail "Give --uploaded-before once."
        uploaded_before=${2#--uploaded-before=}
        if [[ ! $uploaded_before =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ ]] ||
            [[ $(date -u -d "$uploaded_before" +%Y-%m-%dT%H:%M:%SZ 2> /dev/null) != "$uploaded_before" ]]; then
          fail "Give --uploaded-before=YYYY-MM-DDTHH:MM:SSZ as a real UTC time, for example 2026-12-14T00:00:00Z."
        fi ;;
      *) usage ;;
    esac
    set -- "$1" "${@:3}"
  done
  [[ -n $uploaded_before ]] ||
    fail "$command needs --uploaded-before=YYYY-MM-DDTHH:MM:SSZ: a UTC time before which the break-in cannot have started. Only a manifest version the bucket received before that time is used."
  (($# >= 2)) || usage
fi
credentials=$2
case $command in
  list) (($# == 2)) || usage ;;
  versions) (($# == 2 || $# == 3)) || usage ;;
  retention) (($# == 3)) || usage ;;
  restore) (($# == 5 || $# == 6)) || usage ;;
  restore-version) (($# == 6 || $# == 7)) || usage ;;
  restore-secrets) (($# == 5)) || usage ;;
  restore-secrets-version) (($# == 6)) || usage ;;
  *) usage ;;
esac
for program in curl python3 sha256sum; do command -v "$program" > /dev/null || fail "Install $program first."; done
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
# The tables whose data stays out of every copy, the same list as offsite-backup.sh's (tests/offsite-backup.test.ts
# compares them): three logs, Gemini's sign-in links (owner decision 508, 4b), and short-lived dossier privacy marks
# (migration 0071, a 24-hour window), and private-reader pair codes and waiting jobs (0078), and the research requests'
# 24-hour rows (0088): the digests of spent receipts and the count of a day's submissions. A manifest that does not
# name the exact exclusions of a known policy is refused; never rely on the copy's own manifest alone. W385
# appends held YouTube findings. Keep this list append-only; each prior policy is an exact prefix, not a subset.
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
# The server's secret files in each run's locked file of secrets, the same list as offsite-backup.sh's (the tests
# compare them). The archive names each without its leading "/"; the restore writes each under its last name. Each may
# hold at most secret_file_limit bytes, the same number as offsite-backup.sh's (the tests compare them).
secret_file_limit=1048576
secret_files=(
  /opt/askrigor/runtime.env
  /opt/askrigor/secrets/living-evidence-migrator-password
  /opt/askrigor/secrets/living-evidence-reader-password
  /opt/askrigor/secrets/evidence-gap-intake-password
  /opt/askrigor/secrets/research-access-password
  /opt/askrigor/secrets/research-review-password
  /opt/askrigor/secrets/research-error-log-maintainer-password
)
version_pattern='^[A-Za-z0-9._+/=-]{1,1024}$'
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
work=$(mktemp -d -- "${TMPDIR:-/tmp}/askrigor-offsite-restore.XXXXXXXX")
# On every exit, the work directory goes. An unlock of the server's secrets that started (unlocking) and did not finish
# (unlocked), because it failed or was stopped, first removes exactly the files it wrote, then the directory if it made
# it, and says whether that worked. A stop (SIGTERM, SIGINT, SIGHUP) ends the script with 128 plus the signal's number.
unlocking='' unlocked='' made='' secrets_message=''
finish() {
  local status=$?
  set +e
  if [[ -n $unlocking && -z $unlocked ]]; then
    secrets_message=${secrets_message:-"The unlock of the server's secrets was stopped."}
    if python3 -I -c "$secrets_cleanup" "$target" "$work/unlocked.dir" "$work/unlocked.record" "$made" 2> /dev/null; then
      printf '%s Nothing from it was kept.\n' "$secrets_message" >&2
    else
      printf "%s Some of what it wrote could not be removed: delete the directory %s yourself, as it may hold the server's secrets in plain text.\n" \
        "$secrets_message" "$target" >&2
    fi
  fi
  rm -rf -- "$work"
  exit "$status"
}
trap finish EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
# Ends a started unlock as failed, with this message.
secrets_fail() {
  secrets_message=$1
  exit 1
}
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
# GET one object or listing (path after the bucket) into a private file, at most LIMIT bytes: fetch PATH FILE LIMIT
# [STATUSES]. Any HTTP status but 200 stops the script, except those listed in STATUSES, which the caller handles; the
# status is left in fetched_status.
# The key stays out of arguments and output. Each try may take at most 3 hours (a 5,000,000,000-byte copy needs about
# 463 kB/s), so a stalled download ends. The limit holds while the download runs: curl refuses an answer that announces
# more, and the kernel stops curl writing past it (the soft ulimit -f, in KiB), whatever the curl version.
empty_body_sha256=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
manifest_limit=65536
listing_limit=16777216
secrets_limit=16777216
max_object_bytes=5000000000
fetch() {
  local status code=0 limit=$3
  # curl 8.14 to 8.18 decode a %2B in a query value and sign it as a space, so the bucket refuses the request (curl issue
  # 20543, fixed in 8.19.0). An S3 version id or a continuation marker can hold a "+".
  if [[ $1 == *\?*%2B* ]] && ((curl_major == 8 && curl_minor >= 14 && curl_minor <= 18)); then
    fail "curl $curl_major.$curl_minor signs a \"+\" in a request's query as a space, and the bucket would refuse this request (curl issue 20543, fixed in curl 8.19.0). Run the restore with curl 8.19 or newer, or 8.13 or older."
  fi
  status=$(printf 'url = "%s/%s%s"\nuser = "%s:%s"\naws-sigv4 = "aws:amz:%s:s3"\n' "$endpoint" "$bucket" "$1" \
      "$access_key_id" "$secret_access_key" "$region" |
    (ulimit -S -f $(((limit + 1023) / 1024)); exec curl --disable --config - --silent --proto '=https' --tlsv1.2 \
      --connect-timeout 30 --max-time 10800 --retry 4 --retry-delay 5 --max-filesize "$limit" \
      --header "x-amz-content-sha256: $empty_body_sha256" --output "$2" --write-out '%{http_code}')) || code=$?
  # 63: curl refused the announced size; 153: the kernel stopped it at the limit (signal 25, SIGXFSZ).
  if [[ $code == 63 || $code == 153 ]] || [[ -f $2 && $(stat -c %s -- "$2") -gt $limit ]]; then
    rm -f -- "$2"
    fail "A download from the bucket was larger than the $limit bytes this script allows for it and was stopped. Nothing from it was used."
  fi
  # Nothing is read from a transfer that curl did not finish, whatever status the bucket sent before it broke off.
  if [[ $code != 0 ]]; then
    fail "A download from the bucket did not complete (curl exit $code, HTTP status ${status:-none}). Nothing from it was used; try again."
  fi
  fetched_status=$status
  [[ $status == 200 || " ${4:-} " == *" $status "* ]] ||
    fail "Downloading from the bucket failed (HTTP status ${status:-none}). Check the read key."
}
# The bucket's listings are XML. This reader, run as `python3 -I` with the standard library only, parses one page with a
# real XML parser and prints what the shell needs. It refuses a page that is not one complete document, lacks
# IsTruncated or is for another prefix, and any document type or entity. Its lines are "entry RUN OBJECT UPLOADED STATE
# VERSION BYTES ORDER" for each version or hide marker with a name the server writes (versions), or "run RUN" for each
# manifest (objects), then "page ENTRIES UNREADABLE OTHERS TRUNCATED NEXT NEXT_VERSION", the markers percent-encoded once
# ("%" for none). ORDER is the upload time with nine fractional digits, so versions sort by the bucket's full time.
listing_reader=$(cat <<'PY'
import re, sys, urllib.parse, xml.etree.ElementTree as ET

def stop(reason):
    sys.stderr.write(reason + "\n")
    sys.exit(2)

mode, path, prefix = sys.argv[1:4]
with open(path, "rb") as handle:
    data = handle.read()
try:
    text = data.decode("utf-8")
except UnicodeDecodeError:
    stop("is not UTF-8")
# S3 listings use no document type, entity, comment or CDATA section; refusing every "<!" keeps entity expansion out.
if "<!" in text:
    stop("holds a declaration this script does not accept")
try:
    root = ET.fromstring(data)
except ET.ParseError:
    stop("is not one complete XML document")
namespace = ""
if root.tag.startswith("{"):
    namespace = root.tag[: root.tag.index("}") + 1]
    if namespace != "{http://s3.amazonaws.com/doc/2006-03-01/}":
        stop("has an unknown XML namespace")
time_pattern = re.compile(r"^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$")
expected = {"versions": "ListVersionsResult", "objects": "ListBucketResult", "retention": "Retention"}[mode]
if root.tag != namespace + expected:
    stop("is not a " + expected)

def one(element, name, required=True):
    found = element.findall(namespace + name)
    if len(found) > 1:
        raise ValueError(name + " twice")
    if not found:
        if required:
            raise ValueError("no " + name)
        return None
    return found[0].text or ""

# Every value goes back to the shell percent-encoded once (RFC 3986), so no byte of a marker can reach a query unencoded.
def encoded(value):
    return urllib.parse.quote(value, safe="-_.~") if value else "%"

# An object's lock (GetObjectRetention): its mode and the time until which it holds.
if mode == "retention":
    try:
        lock_mode = one(root, "Mode", False)
        until = one(root, "RetainUntilDate", False)
    except ValueError as problem:
        stop("is incomplete: " + str(problem))
    if not lock_mode or not until:
        stop("gives no lock")
    if lock_mode not in ("GOVERNANCE", "COMPLIANCE") or time_pattern.match(until) is None:
        stop("gives a lock this script cannot read")
    sys.stdout.write("retention " + lock_mode + " " + until + "\n")
    sys.exit(0)

try:
    truncated = one(root, "IsTruncated")
    if truncated not in ("true", "false"):
        raise ValueError("IsTruncated is neither true nor false")
    if one(root, "Prefix") != prefix:
        raise ValueError("the listing is for another prefix")
except ValueError as problem:
    stop("is incomplete: " + str(problem))

name_pattern = re.compile(r"^daily/(\d{4}-\d{2}-\d{2}T\d{6}Z)/(manifest\.txt|server-secrets\.tar\.age|[a-z0-9_]+\.pgdump\.age)$")
version_pattern = re.compile(r"^[A-Za-z0-9._+/=-]{1,1024}$")
entries = unreadable = others = 0
lines = []
if mode == "versions":
    for element in root:
        if element.tag == namespace + "Version":
            kind = "version"
        elif element.tag == namespace + "DeleteMarker":
            kind = "hide-marker"
        else:
            continue
        entries += 1
        try:
            key = one(element, "Key")
            version = one(element, "VersionId")
            latest = one(element, "IsLatest")
            uploaded = one(element, "LastModified")
            size = one(element, "Size", kind == "version")
            moment = time_pattern.match(uploaded)
            if not version_pattern.match(version) or latest not in ("true", "false") or moment is None:
                raise ValueError("unreadable field")
            if kind == "version" and not re.match(r"^\d{1,15}$", size):
                raise ValueError("unreadable size")
        except ValueError:
            unreadable += 1
            continue
        name = name_pattern.match(key)
        if name is None:
            others += 1
            continue
        state = "hide-marker" if kind == "hide-marker" else "current" if latest == "true" else "older"
        # The upload time as the bucket gave it, and beside it the same time with nine fractional digits for ordering.
        order = moment.group(1) + "." + (moment.group(2) or "").ljust(9, "0") + "Z"
        lines.append(" ".join(["entry", name.group(1), name.group(2), uploaded, state, version,
                               size if kind == "version" else "-", order]))
    next_key = next_version = None
    if truncated == "true":
        next_key = one(root, "NextKeyMarker", False)
        next_version = one(root, "NextVersionIdMarker", False)
        if not next_key:
            stop("is truncated but gives no next key marker")
        if next_version is None:
            stop("is truncated but gives no next version id marker")
    lines.append(" ".join(["page", str(entries), str(unreadable), str(others), truncated,
                           encoded(next_key), encoded(next_version)]))
else:
    for element in root.findall(namespace + "Contents"):
        entries += 1
        try:
            key = one(element, "Key")
        except ValueError:
            unreadable += 1
            continue
        name = re.match(r"^daily/(\d{4}-\d{2}-\d{2}T\d{6}Z)/manifest\.txt$", key)
        if name:
            lines.append("run " + name.group(1))
    token = None
    if truncated == "true":
        token = one(root, "NextContinuationToken", False)
        if not token:
            stop("is truncated but gives no continuation token")
    lines.append(" ".join(["page", str(entries), str(unreadable), "0", truncated, encoded(token), "-"]))
sys.stdout.write("\n".join(lines) + "\n")
PY
)
# The unlocked archive of the server's secrets arrives on standard input, straight from age. This reader, run as
# `python3 -I` with the standard library only, takes it as a stream. It opens the directory named first once, without
# following a link, and goes on only if that is the directory the script checked (its device and inode, in the second
# file), the user's own and empty; it makes it private (0700). Through that open directory it writes each listed file
# under its last name, mode 0600, refusing to follow a link or replace a file, and adds each name to the record (the
# third file) as the file is made. It never uses a name from the archive as a path: a file not on the list, one listed
# twice, anything but a regular file, a file over the limit (the fourth argument), or a list not complete refuses the
# whole archive. It reads its input to the end either way, so age's own status says only whether it could unlock the
# file. On any failure it prints one fixed line and ends with status 2. The script shows only lines it knows
# (secrets_reason) and removes what the record names (secrets_cleanup).
secrets_reader=$(cat <<'PY'
import os, signal, stat, sys, tarfile

class Refused(Exception):
    pass

problem = None
try:
    target, checked, record, limit = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
    wanted = {name: name.rsplit("/", 1)[-1] for name in sys.argv[5:]}
    with open(checked) as handle:
        identity = tuple(int(part) for part in handle.read().split())
    try:
        directory = os.open(target, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    except OSError:
        raise Refused("could not be written: its directory could not be opened")
    found = os.fstat(directory)
    if (found.st_dev, found.st_ino) != identity:
        raise Refused("could not be written: its directory is not the one this script checked")
    if found.st_uid != os.geteuid() or os.listdir(directory):
        raise Refused("could not be written: its directory is not your own and empty")
    os.fchmod(directory, 0o700)
    if stat.S_IMODE(os.fstat(directory).st_mode) != 0o700:
        raise Refused("could not be written: its directory could not be made private")
    stops = {signal.SIGINT, signal.SIGTERM, signal.SIGHUP}
    seen = set()
    with open(record, "a") as written:
        archive = tarfile.open(fileobj=sys.stdin.buffer, mode="r|")
        for member in archive:
            if member.name not in wanted:
                raise Refused("holds a file that is not on this script's list")
            if member.name in seen:
                raise Refused("holds a file twice")
            if not member.isreg():
                raise Refused("holds an entry that is not a regular file")
            if member.size > limit:
                raise Refused("holds a file larger than %d bytes" % limit)
            seen.add(member.name)
            source = archive.extractfile(member)
            # Made and recorded with stops held back, so that a stop cannot fall between the two.
            held = signal.pthread_sigmask(signal.SIG_BLOCK, stops)
            try:
                descriptor = os.open(wanted[member.name], os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600,
                                     dir_fd=directory)
                try:
                    written.write(wanted[member.name] + "\n")
                    written.flush()
                except BaseException:
                    os.close(descriptor)
                    os.unlink(wanted[member.name], dir_fd=directory)
                    raise
            finally:
                signal.pthread_sigmask(signal.SIG_SETMASK, held)
            try:
                os.fchmod(descriptor, 0o600)
                left = member.size
                while left > 0:
                    chunk = source.read(min(65536, left))
                    if not chunk:
                        raise Refused("ends inside a file")
                    view = memoryview(chunk)
                    while view:
                        view = view[os.write(descriptor, view):]
                    left -= len(chunk)
            finally:
                os.close(descriptor)
        archive.close()
    if seen != set(wanted):
        raise Refused("holds %d of the %d files on this script's list" % (len(seen), len(wanted)))
except Refused as reason:
    problem = str(reason)
except (tarfile.TarError, EOFError):
    problem = "is not a complete archive of the kind the backup writes"
except KeyboardInterrupt:
    problem = "was stopped before the end"
except OSError:
    problem = "could not be written into its directory"
except BaseException:
    problem = "could not be read"
try:
    while sys.stdin.buffer.read(65536):
        pass
except BaseException:
    pass
if problem is not None:
    try:
        sys.stderr.write(problem + "\n")
        sys.stderr.flush()
    finally:
        os._exit(2)
PY
)
# The reader's line, if it is one of its own fixed lines. Any other text it or Python printed is never shown.
secrets_reason() {
  local line=''
  IFS= read -r line < "$work/secrets.err" || true
  case $line in
    "could not be written: its directory could not be opened" | \
      "could not be written: its directory is not the one this script checked" | \
      "could not be written: its directory is not your own and empty" | \
      "could not be written: its directory could not be made private" | \
      "holds a file that is not on this script's list" | "holds a file twice" | \
      "holds an entry that is not a regular file" | "holds a file larger than $secret_file_limit bytes" | \
      "ends inside a file" | "holds "[0-9]" of the ${#secret_files[@]} files on this script's list" | \
      "is not a complete archive of the kind the backup writes" | "was stopped before the end" | \
      "could not be written into its directory") printf '%s' "$line" ;;
    *) printf 'could not be read' ;;
  esac
}
# Removes what an unlock that did not finish wrote: the names in the record, from the directory the script checked
# (its device and inode, in the second file), and then that directory if the script made it (fourth argument). Ends
# with status 1 when something it wrote could not be removed, or may still be there.
secrets_cleanup=$(cat <<'PY'
import os, stat, sys

target, checked, record, made = sys.argv[1:5]
try:
    with open(checked) as handle:
        identity = tuple(int(part) for part in handle.read().split())
except (OSError, ValueError):
    identity = None
names = []
if os.path.lexists(record):
    with open(record) as handle:
        names = [line.rstrip("\n") for line in handle if line.strip()]
# A directory still, not only the same inode number, which a link made in its place may get.
try:
    found = os.lstat(target)
    ours = identity is not None and stat.S_ISDIR(found.st_mode) and (found.st_dev, found.st_ino) == identity
except FileNotFoundError:
    ours = False
if names:
    if not ours:
        sys.exit(1)
    directory = os.open(target, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    opened = os.fstat(directory)
    if (opened.st_dev, opened.st_ino) != identity:
        sys.exit(1)
    for name in names:
        try:
            os.unlink(name, dir_fd=directory)
        except FileNotFoundError:
            pass
    os.close(directory)
if made and ours:
    os.rmdir(target)
PY
)
# Parses the page in $2 for mode $1 (versions or objects) and prefix $3 into $work/page.lines.
read_listing() {
  if ! python3 -I -c "$listing_reader" "$1" "$2" "$3" > "$work/page.lines" 2> "$work/reader.err"; then
    fail "A page of the bucket's listing could not be read: it $(head -c 200 -- "$work/reader.err" | tr -cd '[:print:]'). Nothing was listed or restored."
  fi
  [[ $(tail -n 1 -- "$work/page.lines") =~ ^page\ ([0-9]+)\ ([0-9]+)\ ([0-9]+)\ (true|false)\ ([^ ]+)\ ([^ ]+)$ ]] ||
    fail "The listing reader gave no page summary."
  page=("${BASH_REMATCH[@]:1}")
  if ((page[1] > 0)); then
    fail "This script could not read ${page[1]} of the ${page[0]} entries on a page of the bucket's listing. Nothing was listed or restored."
  fi
}
# Every complete copy (a run with a manifest) under daily/, through all pages, sorted, into $work/runs.txt.
runs() {
  local token='' pages=0 pairs
  : > "$work/runs.raw"
  while :; do
    pairs=(list-type 2 prefix "$(encode daily/)")
    [[ -n $token ]] && pairs+=(continuation-token "$token")
    fetch "$(canonical_query "${pairs[@]}")" "$work/listing.xml" "$listing_limit"
    read_listing objects "$work/listing.xml" daily/
    sed -n 's/^run //p' -- "$work/page.lines" >> "$work/runs.raw"
    [[ ${page[3]} == true ]] || break
    [[ ${page[4]} != "$token" ]] || fail "The bucket's listing repeats its continuation token."
    token=${page[4]}
    ((++pages < 1000)) || fail "The bucket's listing has more than 1000 pages."
  done
  sort -u -o "$work/runs.txt" -- "$work/runs.raw"
}
# Every version and hide marker under a prefix, through all pages, into $work/versions.txt as lines of
# "RUN OBJECT UPLOADED STATE VERSION_ID BYTES ORDER", oldest upload first. STATE is current, older or hide-marker.
# An entry this script cannot read stops the command, so an unreadable listing never looks like an empty bucket.
# Names the server never writes are counted and left out.
object_versions() {
  local key_marker='' version_marker='' pages=0 pairs others=0
  : > "$work/versions.raw"
  while :; do
    pairs=(prefix "$(encode "$1")" versions '')
    [[ -n $key_marker ]] && pairs+=(key-marker "$key_marker")
    [[ -n $version_marker ]] && pairs+=(version-id-marker "$version_marker")
    fetch "$(canonical_query "${pairs[@]}")" "$work/page.xml" "$listing_limit"
    read_listing versions "$work/page.xml" "$1"
    sed -n 's/^entry //p' -- "$work/page.lines" >> "$work/versions.raw"
    others=$((others + page[2]))
    [[ ${page[3]} == true ]] || break
    [[ ${page[5]} == % ]] && page[5]=''
    if [[ ${page[4]} == "$key_marker" && ${page[5]} == "$version_marker" ]]; then
      fail "The bucket's version listing does not move on to a next page."
    fi
    key_marker=${page[4]} version_marker=${page[5]}
    ((++pages < 1000)) || fail "The bucket's version listing has more than 1000 pages."
  done
  if ((others > 0)); then
    echo "Left out of the list: $others versions or hide markers under $1 with names the server never writes." >&2
  fi
  sort -k7,7 -k1,1 -k2,2 -o "$work/versions.txt" -- "$work/versions.raw"
}

# A listing read completely that holds nothing ends with status 3 and says so; a listing that could not be read ends
# with status 1, as every other failure does.
if [[ $command == list ]]; then
  runs
  if [[ ! -s $work/runs.txt ]]; then
    echo "The bucket holds no complete copy under daily/ (its listing was read completely)."
    exit 3
  fi
  cat -- "$work/runs.txt"
  exit 0
fi
if [[ $command == versions ]]; then
  prefix=daily/
  if (($# == 3)); then
    [[ $3 =~ $run_pattern ]] || fail "Name the copy as listed, for example 2026-12-13T031000Z."
    prefix=daily/$3/
  fi
  object_versions "$prefix"
  if [[ ! -s $work/versions.txt ]]; then
    echo "The bucket holds no version or hide marker of any copy under $prefix (its listing was read completely)."
    exit 3
  fi
  printf 'RUN OBJECT UPLOADED STATE VERSION BYTES\n'
  cut -d ' ' -f 1-6 -- "$work/versions.txt"
  exit 0
fi
# The lock the bucket reports on every version of one run's files: Object Lock's mode and the time until which it holds
# each version. A lock the bucket does not report is not trusted to be there.
if [[ $command == retention ]]; then
  [[ $3 =~ $run_pattern ]] || fail "Name the copy as listed, for example 2026-12-13T031000Z."
  object_versions "daily/$3/"
  shown=0
  printf 'OBJECT VERSION UPLOADED MODE RETAIN_UNTIL\n'
  while read -r _ object uploaded kind version _ _; do
    [[ $kind != hide-marker ]] || continue
    fetch "/daily/$3/$object$(canonical_query retention '' versionId "$(encode "$version")")" "$work/retention.xml" \
      "$manifest_limit" "400 403 404"
    case $fetched_status in
      403) fail "The bucket refused to show the lock on $object version $version (HTTP status 403). The read key needs permission to read object retention: readFileRetentions on Backblaze B2, s3:GetObjectRetention on Amazon S3." ;;
      400 | 404) fail "The bucket reports no lock on $object version $version of run $3 (HTTP status $fetched_status). Do not rely on this copy being kept; tell the operator." ;;
    esac
    if ! python3 -I -c "$listing_reader" retention "$work/retention.xml" - > "$work/retention.line" 2> "$work/reader.err"; then
      fail "The bucket's report of the lock on $object version $version $(head -c 200 -- "$work/reader.err" | tr -cd '[:print:]'). Do not rely on this copy being kept; tell the operator."
    fi
    read -r _ lock_mode retain_until < "$work/retention.line"
    printf '%s %s %s %s %s\n' "$object" "$version" "$uploaded" "$lock_mode" "$retain_until"
    ((++shown))
  done < "$work/versions.txt"
  ((shown > 0)) || fail "Run $3 has no version of its files in the bucket."
  exit 0
fi

identity=$3
run=$4
# The two -version commands take a chosen manifest version; the two secrets commands need no database.
by_version='' secrets_only=''
[[ $command != *-version ]] || by_version=1
[[ $command != restore-secrets* ]] || secrets_only=1
if [[ -n $by_version ]]; then
  manifest_version=$5 target=$6 source_database=${7:-askrigor_living_evidence}
else
  manifest_version='' target=$5 source_database=${6:-askrigor_living_evidence}
fi
container=${ASKRIGOR_RESTORE_CONTAINER:-askrigor-restore}
command -v age > /dev/null || fail "Install age first."
[[ -n $secrets_only ]] || command -v docker > /dev/null || fail "Install Docker first."
# The identity is the owner's own: a regular file, not a link, owned by this user. An unlocked one (AGE-SECRET-KEY-1...)
# must have no group or other access. A passphrase-locked one, which opens nothing without its passphrase, may be
# readable by others, as files on a FAT-formatted USB stick usually are.
[[ -e $identity || -L $identity ]] || fail "The age identity file is missing. Plug in the offline copy."
if [[ -L $identity || ! -f $identity || ! -r $identity || $(stat -c '%u' -- "$identity") != "$EUID" ]]; then
  fail "The age identity must be your own regular file, readable by you, and not a link."
fi
identity_header=$(head -c 34 -- "$identity" | tr -cd '[:print:]')
if [[ $identity_header != '-----BEGIN AGE ENCRYPTED FILE-----' && $identity_header != age-encryption.org/v1* ]] &&
    (( (8#$(stat -c '%a' -- "$identity") & 8#077) != 0 )); then
  fail "The age identity file is not passphrase-locked and others on this computer can read it. Use the paper steps in the runbook, which keep it in a private directory, or chmod 600 it."
fi
if [[ $run == latest ]]; then
  runs
  run=$(tail -n 1 -- "$work/runs.txt")
  [[ -n $run ]] || fail "The bucket holds no complete copy under daily/ (its listing was read completely)."
fi
[[ $run =~ $run_pattern ]] || fail "Name the copy as listed, for example 2026-12-13T031000Z."
if [[ -n $by_version && ! $manifest_version =~ $version_pattern ]]; then
  fail "Name the manifest's version as the versions list shows it."
fi
# What is wrong with the directory named for the server's secrets, or nothing: it must be new, or an empty directory of
# your own, and never a link. The reader checks it again, through the directory it opens, before writing anything.
target_problem() {
  if [[ -L $target ]]; then echo "is a link"
  elif [[ ! -e $target ]]; then return 0
  elif [[ ! -d $target ]]; then echo "is not a directory"
  elif [[ $(stat -c '%u' -- "$target") != "$EUID" ]]; then echo "is not your own"
  elif [[ ! -r $target || ! -x $target ]]; then echo "cannot be read"
  elif [[ $(shopt -s nullglob dotglob; set -- "$target"/*; echo $#) != 0 ]]; then echo "is not empty"
  fi
}
if [[ -n $secrets_only ]]; then
  [[ -n $target ]] || fail "Name a new directory for the server's secrets."
  # A trailing slash would make a link look like the directory it points to.
  [[ $target != */ ]] || fail "Name the directory $target without a trailing slash."
  # In a directory that someone other than you or root can write to, another user could put something in its place.
  parent=${target%/*}
  [[ $target == */* ]] || parent=.
  [[ -n $parent ]] || parent=/
  [[ -d $parent ]] || fail "The directory $target cannot be made: $parent is not a directory."
  read -r parent_owner parent_mode < <(stat -L -c '%u %a' -- "$parent")
  if [[ $parent_owner != "$EUID" && $parent_owner != 0 ]] || (( (8#$parent_mode & 8#022) != 0 )); then
    fail "The directory $target is in $parent, which others can write to. Name one in a directory only you can change, such as one made by mktemp -d."
  fi
  problem=$(target_problem)
  [[ -z $problem ]] || fail "The directory $target $problem. Name a new directory, or an empty one of your own."
else
  if [[ ! $target =~ ^[a-z][a-z0-9_]{0,62}$ || $target == postgres || $target == template0 || $target == template1 ]]; then
    fail "Name a separate, empty recovery database (lowercase letters, digits and underscores)."
  fi
  [[ $source_database =~ ^[a-z][a-z0-9_]{0,62}$ ]] || fail "The source database name is malformed."
fi

if [[ -n $by_version ]]; then
  # The server uploads a run's files after the run starts and within the service's 3-hour limit. A run's name comes from
  # the server's clock, but a version's upload time from the bucket's. A margin of 15 minutes either side allows for the
  # server's clock being off; it is a choice, not a limit either provider was checked to enforce on signed requests.
  # Further out a version is refused, with the difference, unless --clock-difference allows that much. What keeps out a
  # manifest uploaded after a break-in is --uploaded-before, checked first.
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
  read -r _ _ uploaded _ _ _ order <<< "$chosen"
  # The bucket's own upload time, to the fraction of a second, must be earlier than --uploaded-before.
  if [[ ! $order < "${uploaded_before%Z}.000000000Z" ]]; then
    fail "That manifest version was uploaded at $uploaded, not before $uploaded_before. Treat it as possibly written after the break-in, and pick an older version from the versions list."
  fi
  outside=$(minutes_outside "$uploaded")
  if ((outside > clock_minutes)); then
    fail "That manifest version was uploaded at $uploaded, $outside minutes outside the 3 hours in which the server makes run $run, and $clock_minutes minutes are allowed for the server's clock. Treat it as not written by the server. Only if you know the server's clock was that far off when it made this run, run again with --clock-difference=$outside."
  fi
  fetch "/daily/$run/manifest.txt$(canonical_query versionId "$(encode "$manifest_version")")" "$work/manifest.txt" \
    "$manifest_limit"
else
  fetch "/daily/$run/manifest.txt" "$work/manifest.txt" "$manifest_limit"
fi
# The manifest is untrusted input too: every line must be one the backup writes, each at most as often as it writes it.
[[ $(head -n 1 -- "$work/manifest.txt") == 'askrigor-offsite-backup 1' ]] || fail "The manifest has an unknown format."
manifest_run='' created='' dump_major='' recipients=0 excluded=() files=() file='' bytes='' sha=''
facts_seen=' ' expected_tables='' expected_migration='' expected_rows=()
secrets_file='' secrets_bytes='' secrets_sha='' secrets_count=''
line_number=0
while IFS= read -r line || [[ -n $line ]]; do
  ((++line_number))
  ((line_number > 1)) || continue
  if [[ $line =~ ^run\ ([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z)$ && -z $manifest_run ]]; then
    manifest_run=${BASH_REMATCH[1]}
  elif [[ $line =~ ^created\ [0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$ && -z $created ]]; then
    created=$line
  elif [[ $line =~ ^pg_dump\ ([0-9]{1,3})(\.[0-9]{1,3})?$ && -z $dump_major ]]; then
    dump_major=$((10#${BASH_REMATCH[1]}))
  elif [[ $line =~ ^recipient\ age1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{58}$ ]] && ((recipients < 16)); then
    ((++recipients))
  elif [[ $line =~ ^excluded-table-data\ ([a-z_][a-z0-9_]{0,62}\.[a-z_][a-z0-9_]{0,62})$ &&
      " ${excluded[*]} " != *" ${BASH_REMATCH[1]} "* ]]; then
    excluded+=("${BASH_REMATCH[1]}")
  elif [[ $line =~ ^tables\ ([a-z][a-z0-9_]{0,62})\ ([0-9]{1,9})$ && $facts_seen != *" tables:${BASH_REMATCH[1]} "* ]]; then
    facts_seen+="tables:${BASH_REMATCH[1]} "
    [[ ${BASH_REMATCH[1]} != "$source_database" ]] || expected_tables=${BASH_REMATCH[2]}
  elif [[ $line =~ ^migration\ ([a-z][a-z0-9_]{0,62})\ ([A-Za-z0-9_.-]{1,128})$ &&
      $facts_seen != *" migration:${BASH_REMATCH[1]} "* ]]; then
    facts_seen+="migration:${BASH_REMATCH[1]} "
    [[ ${BASH_REMATCH[1]} != "$source_database" ]] || expected_migration=${BASH_REMATCH[2]}
  elif [[ $line =~ ^rows-before-dump\ ([a-z][a-z0-9_]{0,62})\ ([a-z_.]+)\ ([0-9]{1,15}|absent)$ &&
      " ${core_tables[*]} " == *" ${BASH_REMATCH[2]} "* &&
      $facts_seen != *" rows:${BASH_REMATCH[1]}:${BASH_REMATCH[2]} "* ]]; then
    facts_seen+="rows:${BASH_REMATCH[1]}:${BASH_REMATCH[2]} "
    if [[ ${BASH_REMATCH[1]} == "$source_database" ]]; then
      for index in "${!core_tables[@]}"; do
        [[ ${core_tables[index]} != "${BASH_REMATCH[2]}" ]] || expected_rows[index]=${BASH_REMATCH[3]}
      done
    fi
  elif [[ $line =~ ^secrets\ (server-secrets\.tar\.age)\ ([0-9]{1,10})\ ([0-9a-f]{64})\ ([0-9]{1,3})$ &&
      -z $secrets_file ]] && ((10#${BASH_REMATCH[2]} > 0 && 10#${BASH_REMATCH[2]} <= secrets_limit)); then
    secrets_file=${BASH_REMATCH[1]} secrets_bytes=$((10#${BASH_REMATCH[2]})) secrets_sha=${BASH_REMATCH[3]}
    secrets_count=$((10#${BASH_REMATCH[4]}))
  elif [[ $line =~ ^file\ ([a-z][a-z0-9_]{0,62})\ ([a-z0-9_]+\.pgdump\.age)\ ([0-9]{1,10})\ ([0-9a-f]{64})$ &&
      " ${files[*]} " != *" ${BASH_REMATCH[1]} "* && ${BASH_REMATCH[2]} == "${BASH_REMATCH[1]}.pgdump.age" ]] &&
      ((10#${BASH_REMATCH[3]} > 0 && 10#${BASH_REMATCH[3]} <= max_object_bytes)); then
    files+=("${BASH_REMATCH[1]}")
    if [[ ${BASH_REMATCH[1]} == "$source_database" ]]; then
      file=${BASH_REMATCH[2]} bytes=$((10#${BASH_REMATCH[3]})) sha=${BASH_REMATCH[4]}
    fi
  else
    fail "The manifest's line $line_number is not one the backup writes, or repeats one it writes once. The restore refuses such a copy."
  fi
done < "$work/manifest.txt"
[[ -n $created && -n $dump_major ]] && ((recipients > 0)) || fail "The manifest is incomplete."
[[ $manifest_run == "$run" ]] || fail "The manifest belongs to another run."
# Exactly a known policy: each historic length names a complete, exact prefix of the append-only list above.
# When B appends its own exclusion, add 10 to this list; neither a missing required name nor an extra name is allowed.
legacy_exclusion_counts=(9)
policy_count=${#excluded_table_data[@]}
for count in "${legacy_exclusion_counts[@]}"; do
  [[ ${#excluded[@]} != "$count" ]] || policy_count=$count
done
for table in "${excluded_table_data[@]:0:policy_count}"; do
  [[ " ${excluded[*]} " == *" $table "* ]] ||
    fail "The manifest does not list $table among the tables left out of the copy. The restore refuses such a copy."
done
((${#excluded[@]} == policy_count)) ||
  fail "The manifest lists more tables as left out of the copy than the ${#excluded_table_data[@]} this script knows. The restore refuses such a copy."
[[ -n $file ]] || fail "The manifest has no copy of $source_database."
if [[ -z $expected_tables || -z $expected_migration ]] || ((${#expected_rows[@]} != ${#core_tables[@]})); then
  fail "The manifest does not give $source_database's table count, latest migration and core-table rows. The restore refuses such a copy."
fi

# Checks a file downloaded into $work against the size and SHA-256 its manifest gives: matches FILE BYTES SHA256.
matches() {
  local actual
  [[ $(stat -c %s -- "$work/$1") == "$2" ]] || return 1
  actual=$(sha256sum -- "$work/$1")
  [[ ${actual%% *} == "$3" ]]
}
# Downloads one of the run's files into $work and checks it against the manifest: download FILE BYTES SHA256. By name,
# or with a chosen manifest version the oldest version of the file whose size and SHA-256 match it. That SHA-256
# already pins the bytes, so only the manifest version's upload time is checked against the run's window.
download() {
  local found='' object kind version size
  if [[ -n $by_version ]]; then
    while read -r _ object _ kind version size _; do
      [[ $object == "$1" && $kind != hide-marker && $size == "$2" ]] || continue
      fetch "/daily/$run/$1$(canonical_query versionId "$(encode "$version")")" "$work/$1" "$2"
      if matches "$1" "$2" "$3"; then found=$version; break; fi
    done < "$work/versions.txt"
    [[ -n $found ]] || fail "No version of $1 in run $run matches its manifest."
  else
    fetch "/daily/$run/$1" "$work/$1" "$2"
    [[ $(stat -c %s -- "$work/$1") == "$2" ]] || fail "The downloaded copy's size does not match its manifest."
    matches "$1" "$2" "$3" || fail "The downloaded copy's SHA-256 does not match its manifest."
  fi
}

# The server's secrets: downloaded and checked like the database copy, then unlocked straight into the reader above,
# which writes them into a private directory (mode 0700, each file 0600). No plain copy is written anywhere else, and
# only the files' names are printed. From the moment the directory is ready, a failure or a stop removes what was
# written (finish, above).
if [[ -n $secrets_only ]]; then
  [[ -n $secrets_file ]] || fail "The server's secrets were not copied in run $run. Name another run."
  ((secrets_count == ${#secret_files[@]})) ||
    fail "The manifest says the locked file of the server's secrets holds $secrets_count files, and this script expects ${#secret_files[@]}. The restore refuses such a copy."
  download "$secrets_file" "$secrets_bytes" "$secrets_sha"
  problem=$(target_problem)
  [[ -z $problem ]] || fail "The directory $target $problem. Name a new directory, or an empty one of your own."
  if [[ ! -e $target ]]; then
    mkdir -m 0700 -- "$target" || fail "Could not make the directory $target."
    made=1
  fi
  unlocking=1
  stat -c '%d %i' -- "$target" > "$work/unlocked.dir" || secrets_fail "The directory $target could not be read."
  members=()
  for secret in "${secret_files[@]}"; do members+=("${secret#/}"); done
  # age asks for the identity's passphrase on the terminal when the offline copy is passphrase-protected.
  set +e
  age --decrypt --identity "$identity" -- "$work/$secrets_file" |
    python3 -I -c "$secrets_reader" "$target" "$work/unlocked.dir" "$work/unlocked.record" "$secret_file_limit" \
      "${members[@]}" 2> "$work/secrets.err"
  statuses=("${PIPESTATUS[@]}")
  set -e
  rm -f -- "$work/$secrets_file"
  [[ ${statuses[0]} == 0 ]] || secrets_fail "Unlocking the locked file of the server's secrets failed. Check the identity."
  [[ ${statuses[1]} == 0 ]] || secrets_fail "The locked file of the server's secrets $(secrets_reason)."
  unlocked=1
  printf "Unlocked the server's secrets from copy %s into %s: %s files, readable only by you.\n" "$run" "$target" \
    "${#secret_files[@]}"
  for secret in "${secret_files[@]}"; do printf '  %s (on the server: %s)\n' "${secret##*/}" "$secret"; done
  printf "These files hold the server's secrets in plain text. Delete the directory as soon as you no longer need it.\n"
  # A run's current files are whatever the server's key wrote last: after a break-in, they may be the intruder's.
  # restore-secrets-version takes only a version the bucket received before a time the owner gives.
  if [[ $command == restore-secrets ]]; then
    printf "If the server may have been broken into, these files may not be the owner's: use restore-secrets-version with a time before the break-in.\n"
  fi
  exit 0
fi

# A copy can hold any SQL its maker chose, and pg_restore runs it as the container's superuser: the container must have
# no network, and should have a memory limit.
isolation=$(docker inspect --format '{{.HostConfig.NetworkMode}} {{.HostConfig.Memory}}' -- "$container" 2> /dev/null) ||
  fail "Start the throwaway PostgreSQL container $container first."
read -r network memory_limit <<< "$isolation"
[[ $network == none ]] ||
  fail "The container $container has a network ($network). Start it with --network none, as the runbook shows, and remove this one."
if [[ ! $memory_limit =~ ^[0-9]+$ ]] || ((memory_limit == 0)); then
  echo "Note: the container $container has no memory limit (docker run --memory), so a hostile copy could use all of this computer's memory." >&2
fi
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

download "$file" "$bytes" "$sha"

# age asks for the identity's passphrase on the terminal when the offline copy is passphrase-protected.
if ! age --decrypt --identity "$identity" -- "$work/$file" |
    "${pg[@]}" pg_restore --username=postgres --dbname="$target" --no-owner --no-privileges --exit-on-error \
      --single-transaction; then
  fail "The restore failed and was rolled back. Check the identity. Remove the container (docker rm -f $container) and start a new one before trying again."
fi
rm -f -- "$work/$file"

# PostgreSQL looks up every table a statement names before it runs any of it, so whether a table exists is asked in a
# query of its own, and its rows are counted only when it does. A copy of a database that predates a table lacks it.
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
  [[ $rows == 0 ]] || fail "The restored copy holds rows of $table, which the copy should leave out. Remove the container (docker rm -f $container) and do not use this copy."
  present+=("$table")
done
# The restored copy's facts, by the query the backup ran just before the dump. The table count, the latest migration
# and which core tables exist must match the manifest. Row counts are shown side by side: the backup counted them just
# before pg_dump's snapshot began, so rows written in between can make a small difference.
answer=$(query "$target" < <(facts_sql)) ||
  fail "Could not count the restored copy's tables. Remove the container (docker rm -f $container) and do not use this copy."
read_facts <<< "$answer" ||
  fail "The count of the restored copy's tables had an unexpected form. Remove the container (docker rm -f $container) and do not use this copy."
mismatches=()
[[ $fact_tables == "$expected_tables" ]] || mismatches+=("$fact_tables tables where the manifest says $expected_tables")
if [[ $fact_migration != "$expected_migration" ]]; then
  mismatches+=("latest migration $fact_migration where the manifest says $expected_migration")
fi
row_lines=() differ=()
for index in "${!core_tables[@]}"; do
  before=${expected_rows[index]} after=${fact_rows[index]}
  if [[ $before == absent || $after == absent ]]; then
    [[ $before == "$after" ]] || mismatches+=("${core_tables[index]} is $([[ $after == absent ]] && echo missing || echo present) where the manifest says $([[ $before == absent ]] && echo absent || echo present)")
  elif [[ $before != "$after" ]]; then
    differ+=("${core_tables[index]} ($before before the dump, $after restored)")
  fi
  row_lines+=("  ${core_tables[index]} $before $after")
done
if ((${#mismatches[@]} > 0)); then
  printf -v names '%s; ' "${mismatches[@]}"
  fail "The restored copy does not match its manifest: ${names%; }. Remove the container (docker rm -f $container) and do not use this copy."
fi
# A nine-exclusion copy may actually hold the old YouTube summaries. Only after checking the original manifest and
# its facts, erase those rows on this isolated recovery database or refuse success. The locked original is unchanged.
if ((policy_count == 9)); then
  if in_target living_evidence.held_youtube_findings; then
    query "$target" <<< "DELETE FROM living_evidence.held_youtube_findings;" ||
      fail "Could not clear recovered held YouTube findings. Remove the container (docker rm -f $container) and do not use this copy."
    [[ $(query "$target" <<< "SELECT count(*) FROM living_evidence.held_youtube_findings;") == 0 ]] ||
      fail "Recovered held YouTube findings remain. Remove the container (docker rm -f $container) and do not use this copy."
  fi
  echo "This older copy did not exclude held YouTube findings. Any recovered held rows have been removed here; the locked original can still hold them." >&2
fi
# A key revoked since the dump must not become usable again. A non-null hash is also
# the enrollment marker: preserve enrollment (no paid fallback) but invalidate all
# recovered keys. Random UUID bytes are generated per row by PostgreSQL; no key is issued.
if in_target living_evidence.dossier_reader_account; then
  query "$target" <<'READER_KEYS_SQL' ||
UPDATE living_evidence.dossier_reader_account
SET reader_hash = pg_catalog.encode(pg_catalog.sha256(
  pg_catalog.uuid_send(pg_catalog.gen_random_uuid()) || pg_catalog.uuid_send(pg_catalog.gen_random_uuid())), 'hex')
WHERE reader_hash IS NOT NULL;
READER_KEYS_SQL
    fail "Could not invalidate the recovered private-reader keys. Remove the container (docker rm -f $container) and do not use this copy."
fi
# Only the verified, isolated restore receives a pending marker, even when its dump predates the table.
query "$target" <<MARKER_SQL ||
BEGIN;
SET LOCAL client_min_messages=warning;
CREATE TABLE IF NOT EXISTS living_evidence.offsite_recovery_marker (
  singleton boolean PRIMARY KEY CHECK (singleton),
  copy_date text NOT NULL,
  reset_done boolean NOT NULL
);
REVOKE ALL ON living_evidence.offsite_recovery_marker FROM PUBLIC;
INSERT INTO living_evidence.offsite_recovery_marker VALUES (true, '${created#created }', false)
ON CONFLICT (singleton) DO UPDATE SET copy_date=EXCLUDED.copy_date, reset_done=false;
COMMIT;
MARKER_SQL
  fail "Could not mark the verified restore. Remove the container (docker rm -f $container) and do not use this copy."
tables=$fact_tables latest=$fact_migration
if ((${#absent[@]} == 0)); then
  logs="the ${#present[@]} tables left out of the copy are empty"
else
  printf -v names '%s, ' "${absent[@]}"
  logs="the tables left out of the copy are empty or not in this copy (not in it: ${names%, })"
fi
printf 'Restored copy %s of %s into %s: %s tables, latest migration %s, and %s.\n' \
  "$run" "$source_database" "$target" "$tables" "$latest" "$logs"
printf 'The table count, the latest migration and which core tables exist match the manifest.\n'
printf 'Rows of the core tables, counted by the backup just before the dump, then restored:\n'
printf '%s\n' "${row_lines[@]}"
if ((${#differ[@]} == 0)); then
  printf 'Every count matches.\n'
else
  printf -v names '%s, ' "${differ[@]}"
  printf 'These differ: %s. Rows written as the dump began can explain a small difference; a large one is a reason to doubt this copy.\n' "${names%, }"
fi
printf 'The recovery database holds private research data. Remove the container when the check is done.\n'
