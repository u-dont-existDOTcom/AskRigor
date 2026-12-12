#!/usr/bin/env bash
# Freshness check for the off-server locked copy (owner decision 501b) and a fixed-message issue for the daily bug checker.
set -euo pipefail
umask 077
export LC_ALL=C
state=${ASKRIGOR_OFFSITE_BACKUP_STATE:-/var/lib/askrigor-offsite-backup}
stamp=$state/last-success
# The backup writes this stamp only after every encrypted file and the manifest reached the bucket.
latest=0
if [[ -f $stamp && ! -L $stamp ]]; then
  read -r first < "$stamp" || true
  if [[ ${first:-} =~ ^[0-9]{1,12}$ ]]; then latest=$first; fi
fi

case ${1:-} in
  check)
    # The stamp is the start of the last good run. 24 hours to the next run plus the service's 3-hour allowance: a run
    # still going at the check at 05:40 UTC is not late, and the check at 06:40 finds a missed or killed run.
    now=$(date -u +%s)
    if (( latest == 0 || latest > now || now - latest > 27 * 3600 )); then
      echo 'No completed off-server locked copy within the last 27 hours. Check the off-server backup service.' >&2
      exit 1
    fi
    echo 'An off-server locked copy completed within the 27-hour limit.'
    ;;
  alert)
    # Serialized across timer and backup failures. Only a newer completed copy starts a new incident.
    status_dir=${STATE_DIRECTORY:?systemd alert state directory required}
    exec {lock_fd}<"$status_dir"
    flock "$lock_fd"
    # A copy that uploaded but raised a new size or free-space warning ended with status 3, and the first line of the
    # warnings file names its run. That warning is reported once, on its own, so a later failure of the next run, which
    # leaves the same last success, still files its issue.
    kind=failure
    if [[ -f $state/warnings && ! -L $state/warnings ]]; then
      read -r raised < "$state/warnings" || true
      if [[ ${raised:-} == "$latest" && ! ( -f $status_dir/reported-warning &&
          $(<"$status_dir/reported-warning") == "$latest" ) ]]; then
        kind=warning
      fi
    fi
    if [[ $kind == failure && -f $status_dir/reported && $(<"$status_dir/reported") == "$latest" ]]; then exit 0; fi
    credential=${CREDENTIALS_DIRECTORY:?systemd alert credential required}/issue-token
    # Keep credentials out of process arguments, output, the backup and its bucket.
    token=$(<"$credential")
    if [[ ! $token =~ ^[a-zA-Z0-9._-]+$ ]]; then echo 'Invalid issue credential format.' >&2; exit 1; fi
    issue='{"title":"Off-server backup needs an operator check","body":"The scheduled locked off-server database copy or its 27-hour freshness check failed. The release operator should check the backup service, the storage account and the restore procedure."}'
    if [[ $kind == warning ]]; then
      issue='{"title":"Off-server backup needs an operator check","body":"The latest locked off-server database copy was uploaded, but it passed half of its single-upload size limit or the server had less than twice the free space a copy needs. The release operator should read the backup service journal and plan for the limit before it stops the copy."}'
    fi
    status=$(printf 'Authorization: Bearer %s\n' "$token" | curl --disable --silent --show-error \
      --max-time 30 --proto '=https' --output /dev/null --write-out '%{http_code}' \
      --header @- --header 'Content-Type: application/json' --header 'Accept: application/vnd.github+json' \
      --data "$issue" 'https://api.github.com/repos/u-dont-existDOTcom/AskRigor/issues')
    if [[ $status != 201 ]]; then echo 'The daily bug checker issue could not be opened.' >&2; exit 1; fi
    temporary=$(mktemp -- "$status_dir/.reported.XXXXXXXX")
    trap 'rm -f -- "$temporary"' EXIT
    printf '%s\n' "$latest" > "$temporary"
    if [[ $kind == warning ]]; then mv -fT -- "$temporary" "$status_dir/reported-warning"
    else mv -fT -- "$temporary" "$status_dir/reported"; fi
    ;;
  *) echo 'Choose check or alert.' >&2; exit 2 ;;
esac
