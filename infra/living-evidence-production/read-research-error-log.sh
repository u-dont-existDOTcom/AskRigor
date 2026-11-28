#!/bin/sh
set -eu
export LC_ALL=C TZ=UTC0

usage() {
  echo 'Usage: read-research-error-log.sh --weekly | FROM_UTC TO_UTC (ISO UTC, end exclusive)' >&2
  exit 2
}

utc_timestamp() {
  case "$1" in
    ????-??-??T??:??:??Z) expected="${1%Z}.000Z" ;;
    ????-??-??T??:??:??.???Z) expected="$1" ;;
    *) return 1 ;;
  esac
  timestamp=$(/usr/bin/date -u --date="$1" '+%Y-%m-%dT%H:%M:%S.%3NZ' 2>/dev/null) || return 1
  [ "$timestamp" = "$expected" ] || return 1
  printf '%s\n' "$timestamp"
}

if [ "$#" -eq 1 ] && [ "$1" = --weekly ]; then
  report=/var/lib/askrigor-research-error-log/weekly-counts.json
  # Keep the timestamp and contents on the same file if the timer replaces it during this read.
  exec 3< "$report"
  /usr/bin/stat -Lc 'Weekly counts generated (UTC): %y' /proc/self/fd/3 >&2
  exec /usr/bin/cat <&3
fi

[ "$#" -eq 2 ] || usage
from=$(utc_timestamp "$1") || usage
to=$(utc_timestamp "$2") || usage
[ "$from" \< "$to" ] || usage

# Use only the host's reviewed Compose inputs and local daemon for the privileged call.
project_dir=/opt/askrigor
IFS= read -r image_setting < "$project_dir/living-evidence-image.env"
case "$image_setting" in
  ASKRIGOR_RESEARCH_IMAGE=?*) ;;
  *) echo 'Expected ASKRIGOR_RESEARCH_IMAGE in the reviewed image selector.' >&2; exit 1 ;;
esac
cd "$project_dir"
exec /usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin HOME=/root DOCKER_HOST=unix:///var/run/docker.sock \
  "$image_setting" "/usr/libexec/docker/cli-plugins/docker-compose" --project-name askrigor \
  --file "$project_dir/compose.yaml" --file "$project_dir/compose.living-evidence.yaml" \
  run --rm --no-deps --pull never --interactive=false -T research-error-log-maintainer "$@" </dev/null
