#!/usr/bin/env bash
# Freshness check for the off-server locked copy (owner decision 501b) and a fixed-message issue for the daily bug checker.
set -euo pipefail
umask 077
export LC_ALL=C
state=${ASKRIGOR_OFFSITE_BACKUP_STATE:-/var/lib/askrigor-offsite-backup}
stamp=$state/last-success
# The backup writes this stamp only after every encrypted file and the manifest reached the bucket. Its first line must
# be digits alone, read in base 10 (Bash would read a leading 0 as octal, and fail on 08); anything else counts as no
# completed copy, 0.
latest=0
if [[ -f $stamp && ! -L $stamp ]]; then
  IFS= read -r first < "$stamp" || true
  if [[ ${first:-} =~ ^[0-9]{1,12}$ ]]; then latest=$((10#$first)); fi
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
    # The incident this start reports, as KIND KEY: failure, secrets or warning, and the last completed copy's stamp. An
    # incident an earlier start could not send is kept in the pending file and sent first, under the key it had then, so
    # a retry after a newer copy cannot mark that newer copy as reported. While one is pending, a later incident folds
    # into it: the operator reads the journal for the rest.
    kind='' key=''
    if [[ -f $status_dir/pending && ! -L $status_dir/pending ]]; then
      read -r kind key < "$status_dir/pending" || true
      [[ $kind =~ ^(failure|secrets|warning)$ && $key =~ ^[0-9]{1,12}$ ]] || kind=''
    fi
    if [[ -z $kind ]]; then
      # A copy whose database part was uploaded and complete, but whose server secrets were not copied (owner decision
      # 508), ended with status 4, and the secrets-failed file names its run. A copy that uploaded but raised a new size
      # or free-space warning ended with status 3, and the first line of the warnings file names its run. Each is
      # reported once, on its own, so a later failure of the next run, which leaves the same last success, still files
      # its issue. Neither is reported as a missing copy: the database has that day's copy.
      kind=failure key=$latest
      if [[ -f $state/secrets-failed && ! -L $state/secrets-failed ]]; then
        read -r failed < "$state/secrets-failed" || true
        if [[ ${failed:-} =~ ^[0-9]{1,12}$ ]] && ((10#$failed == latest)) &&
            ! [[ -f $status_dir/reported-secrets && $(<"$status_dir/reported-secrets") == "$latest" ]]; then
          kind=secrets
        fi
      fi
      if [[ $kind == failure && -f $state/warnings && ! -L $state/warnings ]]; then
        read -r raised < "$state/warnings" || true
        if [[ ${raised:-} =~ ^[0-9]{1,12}$ ]] && ((10#$raised == latest)) &&
            ! [[ -f $status_dir/reported-warning && $(<"$status_dir/reported-warning") == "$latest" ]]; then
          kind=warning
        fi
      fi
      if [[ $kind == failure && -f $status_dir/reported && $(<"$status_dir/reported") == "$latest" ]]; then exit 0; fi
      pending=$(mktemp -- "$status_dir/.pending.XXXXXXXX")
      printf '%s %s\n' "$kind" "$key" > "$pending"
      mv -fT -- "$pending" "$status_dir/pending"
    fi
    credential=${CREDENTIALS_DIRECTORY:?systemd alert credential required}/issue-token
    # Keep credentials out of process arguments, output, the backup and its bucket.
    token=$(<"$credential")
    if [[ ! $token =~ ^[a-zA-Z0-9._-]+$ ]]; then echo 'Invalid issue credential format.' >&2; exit 1; fi
    issue='{"title":"Off-server backup needs an operator check","body":"The scheduled locked off-server database copy or its 27-hour freshness check failed. The release operator should check the backup service, the storage account and the restore procedure."}'
    if [[ $kind == warning ]]; then
      issue='{"title":"Off-server backup needs an operator check","body":"The latest locked off-server database copy was uploaded, but it passed half of its single-upload size limit or the server had less than twice the free space a copy needs. The release operator should read the backup service journal and plan for the limit before it stops the copy."}'
    elif [[ $kind == secrets ]]; then
      issue='{"title":"Off-server backup needs an operator check","body":"The latest locked off-server database copy was uploaded and is complete, but the server secret files were not copied with it. The release operator should read the backup service journal, which names the secret file or step that failed and any size or free-space warning of the same run, and fix the cause before the next daily run."}'
    fi
    status=$(printf 'Authorization: Bearer %s\n' "$token" | curl --disable --silent --show-error \
      --max-time 30 --proto '=https' --output /dev/null --write-out '%{http_code}' \
      --header @- --header 'Content-Type: application/json' --header 'Accept: application/vnd.github+json' \
      --data "$issue" 'https://api.github.com/repos/u-dont-existDOTcom/AskRigor/issues')
    if [[ $status != 201 ]]; then echo 'The daily bug checker issue could not be opened.' >&2; exit 1; fi
    temporary=$(mktemp -- "$status_dir/.reported.XXXXXXXX")
    trap 'rm -f -- "$temporary"' EXIT
    printf '%s\n' "$key" > "$temporary"
    # A warning raised by the run whose secrets were not copied is reported with that issue, which points to the
    # journal; otherwise it would be lost once the next copy replaced the last success.
    if [[ $kind == secrets ]]; then
      cp -- "$temporary" "$status_dir/.reported-warning.new"
      mv -fT -- "$status_dir/.reported-warning.new" "$status_dir/reported-warning"
    fi
    case $kind in
      warning) mv -fT -- "$temporary" "$status_dir/reported-warning" ;;
      secrets) mv -fT -- "$temporary" "$status_dir/reported-secrets" ;;
      *) mv -fT -- "$temporary" "$status_dir/reported" ;;
    esac
    rm -f -- "$status_dir/pending"
    ;;
  *) echo 'Choose check or alert.' >&2; exit 2 ;;
esac
