#!/usr/bin/env bash
# HaeMuse v0.4.3 — FULL test suite runner (satu pass).
# Pemakaian: ./run-full-suite.sh <pass-number>   -> log di test-runs/pass<N>.log
# Keluar 0 hanya kalau SEMUA tes 100% hijau.
set -u
PASS="${1:-1}"
ROOT="$(cd "$(dirname "$0")" && pwd)"
LOGDIR="$ROOT/test-runs"
mkdir -p "$LOGDIR"
LOG="$LOGDIR/pass${PASS}.log"
ELECTRON="$ROOT/node_modules/.bin/electron"

: > "$LOG"
echo "=== HaeMuse v0.4.3 FULL SUITE — PASS $PASS — $(date '+%F %T %Z') ===" | tee -a "$LOG"

FAILED=0
run() { # run <label> <cmd...>
  local label="$1"; shift
  echo "" | tee -a "$LOG"
  echo "--- $label ---" | tee -a "$LOG"
  "$@" >>"$LOG" 2>&1
  local rc=$?
  if [ $rc -eq 0 ]; then echo "RESULT $label: OK (exit 0)" | tee -a "$LOG";
  else echo "RESULT $label: FAIL (exit $rc)" | tee -a "$LOG"; FAILED=1; fi
  # bersihkan Xvfb/Electron yatim antar tes
  pkill -x Xvfb 2>/dev/null; pkill -f "electron.*test-" 2>/dev/null; sleep 1
  return $rc
}

cd "$ROOT"
# --- Unit (node) ---
run unit-reply        node scripts/test-reply.js
run unit-api          node scripts/test-api.js
run unit-quota        node scripts/test-quota.js
run unit-theme        node scripts/test-theme.js
run unit-status       node scripts/test-status.js
# --- Main-process (node, electron di-mock) ---
run main-cu-targets   node scripts/test-cu-targets-main.js
run main-quota-rt     node scripts/test-quota-realtime-main.js
# --- VM Electron + Xvfb ---
run vm-reply          xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-reply-vm.js
run vm-quota          xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-quota-vm.js
run vm-ui             xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-ui-vm.js
run vm-companion      xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-companion-vm.js
run vm-sidebar        xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-sidebar-vm.js
run vm-status         xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-status-vm.js
run vm-cu-targets     xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-cu-targets-vm.js
run vm-quota-rt       xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-quota-realtime-vm.js
run vm-logo-probe     xvfb-run -a "$ELECTRON" --no-sandbox scripts/test-logo-probe.js
# --- Regresi FULL (node, spawn electron sendiri) ---
run regression-vm     node scripts/test-regression-vm.js

echo "" | tee -a "$LOG"
if [ $FAILED -eq 0 ]; then
  echo "=== PASS $PASS: SEMUA HIJAU ===" | tee -a "$LOG"
else
  echo "=== PASS $PASS: ADA YANG GAGAL ===" | tee -a "$LOG"
fi
exit $FAILED
