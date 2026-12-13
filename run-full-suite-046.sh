#!/usr/bin/env bash
# HaeMuse v0.4.6 — FULL suite runner (satu pass).
# Pemakaian: ./run-full-suite-046.sh <pass-number>  -> log di test-runs/pass046-<N>.log
# Keluar 0 hanya kalau SEMUA tes 100% hijau.
set -u
PASS="${1:-1}"
ROOT="$(cd "$(dirname "$0")" && pwd)"
LOGDIR="$ROOT/test-runs"
mkdir -p "$LOGDIR"
LOG="$LOGDIR/pass046-${PASS}.log"
ELECTRON="$ROOT/node_modules/.bin/electron"

: > "$LOG"
echo "=== HaeMuse v0.4.6 FULL SUITE — PASS $PASS — $(date '+%F %T %Z') ===" | tee -a "$LOG"

FAILED=0
run() { # run <label> <cmd...>
  local label="$1"; shift
  echo "" | tee -a "$LOG"
  echo "--- $label ---" | tee -a "$LOG"
  "$@" >>"$LOG" 2>&1
  local rc=$?
  if [ $rc -eq 0 ]; then echo "RESULT $label: OK (exit 0)" | tee -a "$LOG";
  else echo "RESULT $label: FAIL (exit $rc)" | tee -a "$LOG"; FAILED=1; fi
  return $rc
}

cd "$ROOT"
# --- Unit (node) ---
run unit-reply        node scripts/test-reply.js
run unit-api          node scripts/test-api.js
run unit-quota        node scripts/test-quota.js
run unit-theme        node scripts/test-theme.js
run unit-status       node scripts/test-status.js
# --- Main-process (node) ---
run main-cu-targets   node scripts/test-cu-targets-main.js
run main-quota-rt     node scripts/test-quota-realtime-main.js
run main-no-autosleep node scripts/test-no-autosleep-main.js
run main-auto-online node scripts/test-auto-online-main.js
# --- VM Electron + Xvfb ---
run vm-reply          timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-reply-vm.js
run vm-quota          timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-quota-vm.js
run vm-ui             timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-ui-vm.js
run vm-companion      timeout 900 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-companion-vm.js
run vm-sidebar        timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-sidebar-vm.js
run vm-status         timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-status-vm.js
run vm-cu-targets     timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-cu-targets-vm.js
run vm-quota-rt       timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-quota-realtime-vm.js
run vm-logo-probe     timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-logo-probe.js
run vm-dashboard-rt   timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-dashboard-realtime-vm.js
run vm-markdown       timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-markdown-vm.js
run vm-model-picker   timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-model-picker-vm.js
run vm-simple-theme   timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-simple-theme-vm.js
run vm-wake-baseline  timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-wake-baseline-vm.js
run vm-wallpaper      timeout 900 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-wallpaper-vm.js
run vm-no-sleep       timeout 600 xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-no-sleep-vm.js
# --- Regresi FULL ---
run regression-vm     timeout 900 node scripts/test-regression-vm.js

echo "" | tee -a "$LOG"
if [ $FAILED -eq 0 ]; then
  echo "=== PASS $PASS: SEMUA HIJAU ===" | tee -a "$LOG"
else
  echo "=== PASS $PASS: ADA YANG GAGAL ===" | tee -a "$LOG"
fi
exit $FAILED
