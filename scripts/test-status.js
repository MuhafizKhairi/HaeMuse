'use strict';
/*
 * HaeMuse — Unit tests untuk status kerja + anti-tidur slot (v0.4.4-dev).
 * Pola dari muse-switcher (MIT) & multi-agent-account-manager (ldjx7,
 * Apache-2.0), ditulis ulang di status-logic.js.
 * Dijalankan: node scripts/test-status.js
 * Script in-page di-eval dengan DOM stub (node:vm) — tanpa Electron.
 */
const assert = require('assert');
const vm = require('vm');
const {
  BOT_STATUS_PROBE_INTERVAL_MS,
  botStatusProbeScript,
  rafWatchdogScript,
  resumeReflowScript,
  normalizeBotState,
  shouldNotifyWorkingDone,
  shouldReloadBlankView,
  normalizeMaxWarmViews,
  normalizeIdleReclaimMins,
  evictWarmPoolOrder,
} = require('../status-logic');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const ok = (name, cond) => { assert(cond, name); console.log('ok -', name); n++; };

// ---------- Stub DOM minimal untuk probe ----------
function makeEl({ tag = 'BUTTON', label = '', testid = '', text = '', disabled = false, display = 'block', visibility = 'visible', parent = null, cls = '' } = {}) {
  const el = {
    tagName: tag,
    disabled,
    innerText: text,
    textContent: text,
    className: cls,
    parentElement: parent,
    _style: { display, visibility },
    getAttribute: (name) => {
      if (name === 'aria-label') return label || null;
      if (name === 'data-testid') return testid || null;
      return null;
    },
  };
  return el;
}

function makeDoc({ buttons = [], live = [], busy = [] } = {}) {
  const allButtons = buttons;
  return {
    querySelectorAll: (sel) => {
      // Selector probe gabungan ('button[aria-label...], [aria-busy]')
      // mengandung kata 'button' — cek itu dulu sebelum '[aria-busy'.
      if (sel.includes('button')) return allButtons.filter((el) => el.tagName === 'BUTTON');
      if (sel.includes('[aria-live]')) return live;
      if (sel.includes('[aria-busy')) return busy;
      return [];
    },
  };
}

function runProbe({ buttons = [], live = [], busy = [], hasPendingApproval = false } = {}) {
  const sandbox = {
    console, setTimeout, clearTimeout,
    document: makeDoc({ buttons, live, busy }),
    getComputedStyle: (el) => el._style || { display: 'block', visibility: 'visible' },
  };
  sandbox.window = sandbox;
  if (hasPendingApproval) sandbox.window.__museHasPendingApproval = () => true;
  vm.createContext(sandbox);
  return vm.runInContext(botStatusProbeScript(), sandbox);
}

// 1. Interval probe 5 detik (pola muse-switcher probeTimer).
ok('interval probe 5 detik', BOT_STATUS_PROBE_INTERVAL_MS === 5000);

// 2. Tombol Stop terlihat -> working.
ok('probe: tombol Stop aria-label -> working',
  runProbe({ buttons: [makeEl({ label: 'Stop generating' })] }) === 'working');

// 3. Tombol Stop data-testid -> working.
ok('probe: tombol data-testid stop -> working',
  runProbe({ buttons: [makeEl({ testid: 'stop-button' })] }) === 'working');

// 4. Tombol teks "Berhenti" -> working.
ok('probe: tombol teks Berhenti -> working',
  runProbe({ buttons: [makeEl({ text: 'Berhenti' })] }) === 'working');

// 5. Tanpa tombol Stop -> idle.
ok('probe: tanpa Stop -> idle', runProbe({}) === 'idle');

// 6. Tombol Stop disabled -> idle (bukan working palsu).
ok('probe: Stop disabled -> idle',
  runProbe({ buttons: [makeEl({ label: 'Stop', disabled: true })] }) === 'idle');

// 7. Tombol Stop di dalam <nav> -> idle (chrome UI, bukan status kerja).
ok('probe: Stop di dalam nav -> idle',
  runProbe({ buttons: [makeEl({ label: 'Stop', parent: makeEl({ tag: 'NAV' }) })] }) === 'idle');

// 8. Kata status di elemen aria-live -> working.
ok('probe: aria-live "Thinking…" -> working',
  runProbe({ live: [makeEl({ tag: 'DIV', text: 'Thinking…' })] }) === 'working');

// 9. Kata status di ISI chat biasa (bukan live) -> tetap idle (anti false positive).
ok('probe: kata Working di luar live -> idle',
  runProbe({ buttons: [makeEl({ tag: 'DIV', text: 'Working on it' })] }) === 'idle');

// 10. needs_auth kalau halaman melaporkan prompt otorisasi.
ok('probe: __museHasPendingApproval -> needs_auth',
  runProbe({ hasPendingApproval: true }) === 'needs_auth');

// 11. normalizeBotState: sending menang; raw asing -> idle.
ok('normalizeBotState: sending paksa working',
  normalizeBotState('idle', true) === 'working' && normalizeBotState('needs_auth', true) === 'working');
ok('normalizeBotState: raw asing -> idle',
  normalizeBotState('ngawur') === 'idle' && normalizeBotState('working') === 'working');

// 12. Notifikasi hanya working -> idle di akun latar.
ok('shouldNotifyWorkingDone: hanya transisi working->idle + latar',
  shouldNotifyWorkingDone('working', 'idle', false) === true &&
  shouldNotifyWorkingDone('working', 'idle', true) === false &&
  shouldNotifyWorkingDone('idle', 'idle', false) === false &&
  shouldNotifyWorkingDone('working', 'working', false) === false);

// 13. Health check: blank hanya setelah 4,5 dtk.
ok('shouldReloadBlankView: about:blank / kosong setelah 4,5 dtk',
  shouldReloadBlankView({ url: 'about:blank', bodyLen: 0, elapsedMs: 5000 }) === true &&
  shouldReloadBlankView({ url: 'https://muse.ai/chat', bodyLen: 0, elapsedMs: 5000 }) === true &&
  shouldReloadBlankView({ url: 'https://muse.ai/chat', bodyLen: 500, elapsedMs: 5000 }) === false &&
  shouldReloadBlankView({ url: 'about:blank', bodyLen: 0, elapsedMs: 1000 }) === false);

// 14. normalizeMaxWarmViews: default 4, clamp 1-8.
ok('normalizeMaxWarmViews: default 4, clamp 1-8',
  normalizeMaxWarmViews(undefined) === 4 && normalizeMaxWarmViews(0) === 1 &&
  normalizeMaxWarmViews(99) === 8 && normalizeMaxWarmViews(2) === 2);

// 15. normalizeIdleReclaimMins: default 15, 0 = mati, clamp 5-120.
ok('normalizeIdleReclaimMins: default 15, 0 mati, clamp 5-120',
  normalizeIdleReclaimMins(undefined) === 15 && normalizeIdleReclaimMins(0) === 0 &&
  normalizeIdleReclaimMins(2) === 5 && normalizeIdleReclaimMins(999) === 120 &&
  normalizeIdleReclaimMins(30) === 30);

// 16. Evict LRU: pool penuh -> yang paling lama tidak dipakai keluar dulu.
ok('evictWarmPoolOrder: LRU saat pool penuh',
  JSON.stringify(evictWarmPoolOrder({
    ids: ['a', 'b', 'c', 'd', 'e'], maxWarm: 4, activeId: 'e',
    workingIds: [], lastUsed: { a: 100, b: 200, c: 300, d: 400, e: 500 },
  })) === JSON.stringify(['a']));

// 17. Evict: tidak pernah akun aktif / sedang bekerja.
ok('evictWarmPoolOrder: tidak pernah evict aktif/bekerja',
  JSON.stringify(evictWarmPoolOrder({
    ids: ['a', 'b', 'c'], maxWarm: 1, activeId: 'a',
    workingIds: ['b'], lastUsed: { a: 1, b: 2, c: 3 },
  })) === JSON.stringify(['c']) &&
  JSON.stringify(evictWarmPoolOrder({
    ids: ['a', 'b'], maxWarm: 1, activeId: 'a',
    workingIds: ['b'], lastUsed: { a: 1, b: 2 },
  })) === JSON.stringify([]));

// 18. Evict: pool belum penuh -> tidak ada yang keluar.
ok('evictWarmPoolOrder: pool belum penuh -> []',
  evictWarmPoolOrder({ ids: ['a', 'b'], maxWarm: 4, activeId: 'a', workingIds: [], lastUsed: {} }).length === 0);

// 19. rAF watchdog: terpasang, fallback setTimeout saat hidden, idempotent.
(async () => {
  const sandbox = {
    console, setTimeout, clearTimeout,
    performance: { now: () => Date.now() },
    document: { visibilityState: 'hidden' },
  };
  sandbox.window = sandbox;
  sandbox.window.requestAnimationFrame = (cb) => { setTimeout(() => cb(1), 1000); return 99; };
  sandbox.window.cancelAnimationFrame = () => {};
  vm.createContext(sandbox);
  const first = vm.runInContext(rafWatchdogScript(), sandbox);
  ok('rafWatchdog: terpasang sekali', first.ok === true && sandbox.window.__haeRafInstalled === true);
  const second = vm.runInContext(rafWatchdogScript(), sandbox);
  ok('rafWatchdog: injeksi kedua sudah terpasang', second.already === true);
  let fired = false;
  sandbox.window.requestAnimationFrame(() => { fired = true; });
  await sleep(120);
  ok('rafWatchdog: callback jalan via setTimeout 32ms saat hidden', fired === true);
})().then(async () => {
  // 20. Resume reflow: jalan tanpa error, dispatch event.
  const dispatched = [];
  const sandbox = {
    console, setTimeout, clearTimeout,
    Event: function Event(type) { this.type = type; },
    document: {
      documentElement: { offsetHeight: 800 },
      dispatchEvent: (e) => dispatched.push('doc:' + e.type),
    },
    requestAnimationFrame: (cb) => { setTimeout(cb, 0); return 1; },
  };
  sandbox.window = sandbox;
  sandbox.window.dispatchEvent = (e) => dispatched.push('win:' + e.type);
  vm.createContext(sandbox);
  const r = vm.runInContext(resumeReflowScript(), sandbox);
  ok('resumeReflow: return ok', r.ok === true);
  await sleep(50);
  ok('resumeReflow: dispatch visibilitychange/focus/resize',
    dispatched.includes('doc:visibilitychange') && dispatched.includes('win:focus') && dispatched.includes('win:resize'));

  console.log(`\nSemua ${n} tes status kerja & anti-tidur lolos.`);
}).catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
