#!/bin/sh
set -eu
umask 077

state_dir="${STATE_DIRECTORY:?systemd state directory is required}"
temporary_report="$(mktemp "$state_dir/.weekly-counts.XXXXXX")"
trap 'rm -f -- "$temporary_report"' EXIT
trap 'exit 1' HUP INT TERM

/usr/libexec/docker/cli-plugins/docker-compose --project-name askrigor \
  --file /opt/askrigor/compose.yaml --file /opt/askrigor/compose.living-evidence.yaml \
  run --rm --no-deps --pull never -T --name askrigor-research-error-log-weekly \
  research-error-log-maintainer --weekly >"$temporary_report"

mv -f -- "$temporary_report" "$state_dir/weekly-counts.json"
