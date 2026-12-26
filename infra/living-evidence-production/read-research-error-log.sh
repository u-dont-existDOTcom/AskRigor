#!/bin/sh
set -eu
export LC_ALL=C TZ=UTC0

usage() {
  echo 'Usage: read-research-error-log.sh --weekly | --follow-ups | FROM_UTC TO_UTC (ISO UTC, end exclusive)' >&2
  exit 2
}

# Use fixed-width UTC fields so ordering does not depend on the host date parser.
# The two accepted precisions compare equally at a whole second.
utc_timestamp() {
  case "$1" in
    *.[0-9][0-9][0-9]Z) seconds="${1%.*}"; fraction="${1##*.}" ;;
    *Z) seconds="${1%Z}"; fraction=000Z ;;
    *) return 1 ;;
  esac
  case "$seconds" in
    [0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]) ;;
    *) return 1 ;;
  esac
  clock="${seconds#*T}"
  [ "${clock%%:*}" -lt 24 ] || return 1
  calendar="${seconds%T*}"
  year="${calendar%%-*}"
  month_day="${calendar#*-}"
  day="${month_day#*-}"
  case "${month_day%-*}" in
    01|03|05|07|08|10|12) last=31 ;;
    04|06|09|11) last=30 ;;
    02)
      # Prefix a 1 to avoid interpreting zero-padded years as octal.
      year=$((1$year - 10000))
      last=28
      if [ $((year % 400)) -eq 0 ] || { [ $((year % 4)) -eq 0 ] && [ $((year % 100)) -ne 0 ]; }; then
        last=29
      fi ;;
    *) return 1 ;;
  esac
  [ "$day" -ge 1 ] && [ "$day" -le "$last" ] || return 1
  printf '%s.%s\n' "$seconds" "$fraction"
}

if [ "$#" -eq 1 ] && [ "$1" = --weekly ]; then
  report=/var/lib/askrigor-research-error-log/weekly-counts.json
  # Keep the timestamp and contents on the same file if the timer replaces it during this read.
  exec 3< "$report"
  /usr/bin/stat -Lc 'Weekly counts generated (UTC): %y' /proc/self/fd/3 >&2
  exec /usr/bin/cat <&3
fi

if [ "$#" -eq 1 ]; then
  [ "$1" = --follow-ups ] || usage
else
  [ "$#" -eq 2 ] || usage
  from=$(utc_timestamp "$1") || usage
  to=$(utc_timestamp "$2") || usage
  [ "$from" \< "$to" ] || usage
fi

# Use only the host's reviewed Compose inputs and local daemon for the privileged call.
project_dir=/opt/askrigor
IFS= read -r image_setting < "$project_dir/living-evidence-image.env" || [ -n "$image_setting" ]
case "$image_setting" in
  ASKRIGOR_RESEARCH_IMAGE=?*) ;;
  *) echo 'Expected ASKRIGOR_RESEARCH_IMAGE in the reviewed image selector.' >&2; exit 1 ;;
esac
cd "$project_dir"
exec /usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin HOME=/root DOCKER_HOST=unix:///var/run/docker.sock \
  "$image_setting" "/usr/libexec/docker/cli-plugins/docker-compose" --project-name askrigor \
  --file "$project_dir/compose.yaml" --file "$project_dir/compose.living-evidence.yaml" \
  run --rm --no-deps --pull never --interactive=false -T research-error-log-maintainer "$@" </dev/null
