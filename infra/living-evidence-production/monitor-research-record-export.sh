#!/usr/bin/env bash
# Local freshness check and a separate, fixed-message issue for the daily bug checker.
set -euo pipefail
umask 077
export LC_ALL=C
archives=${ASKRIGOR_RESEARCH_RECORD_EXPORTS:-/var/lib/askrigor-research-record-exports}
latest=0
shopt -s nullglob
for archive in "$archives"/research-record-????-??-??.tar; do
  [[ -f $archive && ! -L $archive && -s $archive && ${archive##*/} =~ ^research-record-[0-9]{4}-[0-9]{2}-[0-9]{2}\.tar$ ]] || continue
  modified=$(stat -c '%Y' -- "$archive")
  if (( modified > latest )); then latest=$modified; fi
done

case ${1:-} in
  check)
    now=$(date -u +%s)
    if (( latest == 0 || latest > now || now - latest > 26 * 3600 )); then
      echo 'No verified research-record archive within the last 26 hours. Check the export service.' >&2
      exit 1
    fi
    echo 'A research-record archive is within the 26-hour limit.'
    ;;
  alert)
    # Serialized across timer and export failures. Only a completed newer archive starts a new incident.
    status_dir=${STATE_DIRECTORY:?systemd alert state directory required}
    exec {lock_fd}<"$status_dir"
    flock "$lock_fd"
    if [[ -f $status_dir/reported && $(<"$status_dir/reported") == "$latest" ]]; then exit 0; fi
    credential=${CREDENTIALS_DIRECTORY:?systemd alert credential required}/issue-token
    # Keep credentials out of process arguments, output, the exporter and its archives.
    token=$(<"$credential")
    if [[ ! $token =~ ^[a-zA-Z0-9._-]+$ ]]; then echo 'Invalid issue credential format.' >&2; exit 1; fi
    issue='{"title":"Research record backup needs an operator check","body":"The scheduled private research record export or its 26-hour freshness check failed. The release operator should check the backup and its restore procedure."}'
    status=$(printf 'Authorization: Bearer %s\n' "$token" | curl --disable --silent --show-error \
      --max-time 30 --proto '=https' --output /dev/null --write-out '%{http_code}' \
      --header @- --header 'Content-Type: application/json' --header 'Accept: application/vnd.github+json' \
      --data "$issue" 'https://api.github.com/repos/u-dont-existDOTcom/AskRigor/issues')
    if [[ $status != 201 ]]; then echo 'The daily bug checker issue could not be opened.' >&2; exit 1; fi
    temporary=$(mktemp -- "$status_dir/.reported.XXXXXXXX")
    trap 'rm -f -- "$temporary"' EXIT
    printf '%s\n' "$latest" > "$temporary"
    mv -fT -- "$temporary" "$status_dir/reported"
    ;;
  *) echo 'Choose check or alert.' >&2; exit 2 ;;
esac
