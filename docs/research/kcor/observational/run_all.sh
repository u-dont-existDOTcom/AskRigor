#!/usr/bin/env bash
set -u
ROOT=/tmp/kcor-holdout-20261204
cd "$ROOT/KCOR/code" || exit 90
ulimit -v 2500000
for f in "$ROOT"/observational/inputs/*.xlsx; do
  s=$(basename "$f" .xlsx)
  mkdir -p "$ROOT/observational/outputs/$s"
  echo "START $s"
  OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 \
  timeout -k 3 75s nice -n 10 \
    bwrap --unshare-all --die-with-parent \
      --ro-bind /usr /usr --ro-bind /bin /bin --ro-bind /lib /lib --ro-bind /lib64 /lib64 \
      --proc /proc --dev /dev --tmpfs /tmp --bind "$ROOT" /work \
      --chdir /work/KCOR/code \
      --setenv HOME /work --setenv TMPDIR /work/tmp --setenv DATASET KCOR_OBS \
      --setenv SA_COHORTS 2021_24 --setenv SA_DOSE_PAIRS 1,0 \
      --setenv SA_YOB 1950 --setenv SA_ANCHOR_WEEKS 7 \
      --setenv PYTHONNOUSERSITE 1 \
      /work/venv/bin/python KCOR.py "/work/observational/inputs/$s.xlsx" \
      "/work/observational/outputs/$s/result.xlsx" "Primary Analysis" \
      "/work/observational/outputs/$s/log.txt" > "$ROOT/observational/outputs/$s/stdout.txt" 2>&1
  code=$?
  if [ "$code" -eq 0 ]; then
    printf 'SUCCESS %-28s ' "$s"
    grep -E '\[KCOR\] Elapsed time' "$ROOT/observational/outputs/$s/stdout.txt" | tail -1
  else
    echo "FAIL $s code=$code"
    tail -12 "$ROOT/observational/outputs/$s/stdout.txt"
  fi
done
echo "ALL_OBSERVATIONAL_SCENARIOS_ATTEMPTED"
