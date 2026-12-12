#!/usr/bin/env bash
# Freshness check for the off-server locked copy (owner decision 501b) and fixed-message issues for the daily bug checker.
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
# The stamp is the start of the last good run. 24 hours to the next run plus the service's 3-hour allowance: a run still
# going at the check at 05:40 UTC is not late, and the check at 06:40 finds a missed or killed run.
stale() {
  local now
  now=$(date -u +%s)
  ((latest == 0 || latest > now || now - latest > 27 * 3600))
}

case ${1:-} in
  check)
    if stale; then
      echo 'No completed off-server locked copy within the last 27 hours. Check the off-server backup service.' >&2
      exit 1
    fi
    echo 'An off-server locked copy completed within the 27-hour limit.'
    ;;
  alert)
    # Started when the backup or the freshness check fails, and again every 30 minutes while a post fails. Serialized.
    status_dir=${STATE_DIRECTORY:?systemd alert state directory required}
    exec {lock_fd}<"$status_dir"
    flock "$lock_fd"
    # The backup's record of its last run: run-started holds its start, and run-outcome, written as it ends, holds
    # "START STATUS SINCE WARNING" (offsite-backup.sh says what each means). A record this script cannot read counts as
    # no outcome.
    start_pattern='^[0-9]{1,12}\.[0-9]{9}$'
    started='' outcome=()
    if [[ -f $state/run-started && ! -L $state/run-started ]]; then IFS= read -r started < "$state/run-started" || true; fi
    if [[ -f $state/run-outcome && ! -L $state/run-outcome ]]; then read -r -a outcome < "$state/run-outcome" || true; fi
    if ((${#outcome[@]} != 4)) || [[ ! ${outcome[0]} =~ $start_pattern || ! ${outcome[1]} =~ ^[0-9]{1,3}$ ||
        ! ${outcome[3]} =~ ^(-|warning)$ ]]; then
      outcome=()
    elif [[ ${outcome[1]} == 4 && ! ${outcome[2]} =~ $start_pattern ]]; then
      outcome=()
    fi
    # The reports due now, each under the key that makes it one incident. A failure: a run that ended with any status
    # but 0, 3 or 4, a run that started and recorded no outcome while no run holds the backup's lock (it was killed),
    # or no completed copy within 27 hours; keyed by the last completed copy's stamp, so only a newer completed copy
    # starts a new failure incident. A run whose secrets were not copied (status 4): keyed by the start of its series,
    # so one issue covers the series, and the next problem after a run that copied them files a new one. Never reported
    # as a failure: that run's database copy is complete. A new size or free-space warning: keyed by its run's start.
    due_failure='' due_secrets='' due_warning=''
    if ((${#outcome[@]} == 0)) || [[ $started != "${outcome[0]}" ]]; then
      if [[ -z $started ]] || flock -n -s "$state" true; then due_failure=$latest; fi
    else
      case ${outcome[1]} in
        0 | 3) ;;
        4) due_secrets=${outcome[2]} ;;
        *) due_failure=$latest ;;
      esac
      [[ ${outcome[3]} != warning ]] || due_warning=${outcome[0]}
    fi
    if stale; then due_failure=$latest; fi
    # Each kind has its own pending and reported record, so a report that cannot be posted never hides another kind. A
    # due report is recorded as pending first, under its key now, and stays pending until it is posted: a retry after a
    # newer copy posts it under the key it had, and so cannot mark the newer copy as reported. A newer report of the
    # same kind that became due meanwhile is posted after it.
    record() {
      local value=''
      if [[ -f $status_dir/$1 && ! -L $status_dir/$1 ]]; then IFS= read -r value < "$status_dir/$1" || true; fi
      printf '%s' "$value"
    }
    keep() {
      local temporary
      temporary=$(mktemp -- "$status_dir/.$1.XXXXXXXX")
      printf '%s\n' "$2" > "$temporary"
      mv -fT -- "$temporary" "$status_dir/$1"
    }
    due() { local name=due_$1; printf '%s' "${!name}"; }
    for kind in failure secrets warning; do
      key=$(due "$kind")
      if [[ -n $key && $key != "$(record "reported-$kind")" && ! -e $status_dir/pending-$kind ]]; then
        keep "pending-$kind" "$key"
      fi
    done
    [[ -e $status_dir/pending-failure || -e $status_dir/pending-secrets || -e $status_dir/pending-warning ]] || exit 0
    credential=${CREDENTIALS_DIRECTORY:?systemd alert credential required}/issue-token
    # Keep credentials out of process arguments, output, the backup and its bucket.
    token=$(<"$credential")
    if [[ ! $token =~ ^[a-zA-Z0-9._-]+$ ]]; then echo 'Invalid issue credential format.' >&2; exit 1; fi
    # One fixed issue per report: no run, path, account, size or diagnostic output.
    post() {
      local issue answer
      case $1 in
        failure) issue='{"title":"Off-server backup needs an operator check","body":"The scheduled locked off-server database copy or its 27-hour freshness check failed. The release operator should check the backup service, the storage account and the restore procedure."}' ;;
        secrets) issue='{"title":"Off-server backup needs an operator check","body":"The latest locked off-server database copy was uploaded and is complete, but the server secret files were not copied with it. The release operator should read the backup service journal, which names the secret file or step that failed, and fix the cause. No other issue is filed while the secrets keep failing; the next run that copies them ends this incident."}' ;;
        warning) issue='{"title":"Off-server backup needs an operator check","body":"The latest locked off-server database copy was uploaded, but it passed half of its single-upload size limit or the server had less than twice the free space a copy needs. The release operator should read the backup service journal and plan for the limit before it stops the copy."}' ;;
      esac
      answer=$(printf 'Authorization: Bearer %s\n' "$token" | curl --disable --silent --show-error \
        --max-time 30 --proto '=https' --output /dev/null --write-out '%{http_code}' \
        --header @- --header 'Content-Type: application/json' --header 'Accept: application/vnd.github+json' \
        --data "$issue" 'https://api.github.com/repos/u-dont-existDOTcom/AskRigor/issues') || return 1
      [[ $answer == 201 ]]
    }
    failed=0
    for kind in failure secrets warning; do
      while key=$(record "pending-$kind"); [[ -n $key ]]; do
        if ! post "$kind"; then failed=1; break; fi
        keep "reported-$kind" "$key"
        rm -f -- "$status_dir/pending-$kind"
        next=$(due "$kind")
        if [[ -n $next && $next != "$key" ]]; then keep "pending-$kind" "$next"; fi
      done
    done
    if ((failed)); then echo 'The daily bug checker issue could not be opened.' >&2; exit 1; fi
    ;;
  *) echo 'Choose check or alert.' >&2; exit 2 ;;
esac
