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
  SESSION_KEEPALIVE_INTERVAL_MS,
  WS_DEAD_NUDGE_AFTER_MS,
  WS_DEAD_RELOAD_AFTER_MS,
  CHROMIUM_ANTI_THROTTLE_SWITCHES,
  DEAD_SLOT_PROBE_FAILS,
  DEAD_SLOT_MIN_VIEW_AGE_MS,
  RECOVER_BACKOFF_MS,
  PROBE_WATCHDOG_INTERVAL_MS,
  PROBE_WATCHDOG_STALL_MS,
  applyAntiThrottleSwitches,
  pickDeadSlotRecovery,
  pickConnectionRecovery,
  shouldForceProbeRun,
  botStatusProbeScript,
  slotKeepAliveInitScript,
  slotAliveScript,
  slotViewPlacement,
  isDeadSlotUrl,
  shouldAutoReloadDeadSlot,
  rafWatchdogScript,
  resumeReflowScript,
  wakeAndSettleScript,
  museSessionKeepAliveScript,
  shouldRunSessionKeepAlive,
  normalizeBotState,
  shouldNotifyWorkingDone,
  shouldReloadBlankView,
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

// 14. Regresi: fitur auto-tidur sudah dihapus total dari kode sumber.
(() => {
  const fs = require('fs');
  const path = require('path');
  const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
  ok('no-autosleep: main.js tidak punya maybeResleep/reclaimIdleViews/idleReclaimTimer/evictWarmPool',
    !/maybeResleep|reclaimIdleViews|idleReclaimTimer|evictWarmPool/.test(mainSrc));
  ok('no-autosleep: renderer tidak punya kontrol auto-resleep / max-warm-views',
    !htmlSrc.includes('field-auto-resleep') && !htmlSrc.includes('field-max-warm-views') &&
    !appSrc.includes('field-auto-resleep') && !appSrc.includes('field-max-warm-views'));
})();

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

  // 21. slotAliveScript: halaman hidup -> alive + bodyLen + url.
  {
    const sb = {
      console,
      document: { body: { innerText: 'halo Axiom, ada 200 karakter isi chat di sini' } },
      location: { href: 'https://muse.ai/chat/abc' },
    };
    sb.window = sb;
    vm.createContext(sb);
    const a = vm.runInContext(slotAliveScript(), sb);
    ok('slotAlive: halaman hidup dilaporkan hidup', a.alive === true && a.bodyLen > 20 && a.url === 'https://muse.ai/chat/abc');
  }
  // 22. slotAliveScript: halaman kosong -> bodyLen 0 (sinyal mati).
  {
    const sb = {
      console,
      document: { body: { innerText: '' } },
      location: { href: 'https://muse.ai/' },
    };
    sb.window = sb;
    vm.createContext(sb);
    const a = vm.runInContext(slotAliveScript(), sb);
    ok('slotAlive: halaman kosong bodyLen 0', a.alive === true && a.bodyLen === 0);
  }
  // 23. shouldAutoReloadDeadSlot: 3x gagal probe berturut-turut -> reload.
  ok('deadSlot: 3x gagal probe -> reload',
    shouldAutoReloadDeadSlot({ failCount: DEAD_SLOT_PROBE_FAILS, bodyLen: 500, viewAgeMs: 1000 }) === true);
  // 24. shouldAutoReloadDeadSlot: 2x gagal saja -> belum reload.
  ok('deadSlot: 2x gagal probe -> belum reload',
    shouldAutoReloadDeadSlot({ failCount: DEAD_SLOT_PROBE_FAILS - 1, bodyLen: 500, viewAgeMs: 1000 }) === false);
  // 25. shouldAutoReloadDeadSlot: view tua + body kosong -> reload.
  ok('deadSlot: view 60 dtk + body 5 karakter -> reload',
    shouldAutoReloadDeadSlot({ failCount: 0, bodyLen: 5, viewAgeMs: 60000 }) === true);
  // 26. shouldAutoReloadDeadSlot: view BARU + body kosong -> JANGAN reload (SPA masih load).
  ok('deadSlot: view 5 dtk + body 0 -> jangan reload',
    shouldAutoReloadDeadSlot({ failCount: 0, bodyLen: 0, viewAgeMs: 5000 }) === false);
  // 27. shouldAutoReloadDeadSlot: view tua + body berisi -> jangan reload.
  ok('deadSlot: view 60 dtk + body 5000 -> jangan reload',
    shouldAutoReloadDeadSlot({ failCount: 0, bodyLen: 5000, viewAgeMs: 60000 }) === false);
  // 28. Ambang konsisten: DEAD_SLOT_MIN_VIEW_AGE_MS = 30 dtk.
  ok('deadSlot: ambang umur view 30 dtk', DEAD_SLOT_MIN_VIEW_AGE_MS === 30000);
  // 29. slotViewPlacement: view aktif -> visible + bounds asli.
  {
    const b = { x: 240, y: 48, width: 960, height: 752 };
    const p = slotViewPlacement(true, b);
    ok('placement: view aktif visible + bounds asli',
      p.visible === true && p.bounds.x === 240 && p.bounds.width === 960);
  }
  // 30. slotViewPlacement: view idle -> TETAP visible, digeser x=-10000.
  {
    const b = { x: 240, y: 48, width: 960, height: 752 };
    const p = slotViewPlacement(false, b);
    ok('placement: view idle TIDAK PERNAH hidden (visible=true, x=-10000)',
      p.visible === true && p.bounds.x === -10000 && p.bounds.width === 960);
  }
  // 31. pickDeadSlotRecovery (v0.4.6 auto online): crash + idle -> recreate.
  ok('recovery: crash + idle -> recreate',
    pickDeadSlotRecovery({ crashed: true, sending: false, lastRecoverAtMs: 0, nowMs: 1000000 }) === 'recreate');
  // 32. Crash + sedang mengirim -> wait (jangan ganggu kiriman hidup).
  ok('recovery: crash + sending -> wait',
    pickDeadSlotRecovery({ crashed: true, sending: true, lastRecoverAtMs: 0, nowMs: 1000000 }) === 'wait');
  // 33. Crash + backoff < 60 dtk sejak pemulihan terakhir -> wait.
  ok('recovery: crash + backoff 60 dtk belum lewat -> wait',
    pickDeadSlotRecovery({ crashed: true, sending: false, lastRecoverAtMs: 950000, nowMs: 1000000 }) === 'wait');
  ok('recovery: ambang backoff 60 dtk', RECOVER_BACKOFF_MS === 60000);
  // 34. TIDAK crash + mati -> reload (bukan recreate).
  ok('recovery: tidak crash + idle -> reload',
    pickDeadSlotRecovery({ crashed: false, sending: false, lastRecoverAtMs: 0, nowMs: 1000000 }) === 'reload');
  // 35. TIDAK crash + sedang mengirim -> wait.
  ok('recovery: tidak crash + sending -> wait',
    pickDeadSlotRecovery({ crashed: false, sending: true, lastRecoverAtMs: 0, nowMs: 1000000 }) === 'wait');
  // 36. shouldForceProbeRun (watchdog 30 dtk): probe diam 31 dtk -> paksa.
  ok('watchdog: probe diam 31 dtk -> paksa probe',
    shouldForceProbeRun({ lastProbeAtMs: 1000000, nowMs: 1031000 }) === true);
  // 37. Probe diam 10 dtk -> jangan paksa (masih dalam toleransi).
  ok('watchdog: probe diam 10 dtk -> jangan paksa',
    shouldForceProbeRun({ lastProbeAtMs: 1000000, nowMs: 1010000 }) === false);
  // 38. Belum pernah probe sama sekali -> jangan paksa (startup).
  ok('watchdog: lastProbeAt 0 -> jangan paksa',
    shouldForceProbeRun({ lastProbeAtMs: 0, nowMs: 1031000 }) === false);
  ok('watchdog: interval 30 dtk + ambang stall 30 dtk',
    PROBE_WATCHDOG_INTERVAL_MS === 30000 && PROBE_WATCHDOG_STALL_MS === 30000);

  // 39. applyAntiThrottleSwitches: semua flag anti-throttle Chromium dipasang.
  {
    const calls = [];
    const applied = applyAntiThrottleSwitches({
      commandLine: { appendSwitch: (k, v) => calls.push(v !== undefined ? [k, v] : [k]) },
    });
    ok('chromium switches: 4 flag anti-throttle terpasang',
      applied.length === CHROMIUM_ANTI_THROTTLE_SWITCHES.length &&
      calls.some((c) => c[0] === 'disable-background-timer-throttling') &&
      calls.some((c) => c[0] === 'disable-renderer-backgrounding') &&
      calls.some((c) => c[0] === 'disable-backgrounding-occluded-windows') &&
      calls.some((c) => c[0] === 'disable-features' && String(c[1]).includes('CalculateNativeWinOcclusion')));
    ok('chromium switches: aman bila commandLine tidak ada (mock)',
      applyAntiThrottleSwitches({}).length === 0);
  }

  // 40. package.json macOS NSAppSleepDisabled = true.
  {
    const fs = require('fs');
    const path = require('path');
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    ok('package.json: build.mac.extendInfo.NSAppSleepDisabled = true',
      pkg.build && pkg.build.mac && pkg.build.mac.extendInfo && pkg.build.mac.extendInfo.NSAppSleepDisabled === true);
  }

  // 41. slotKeepAliveInitScript: visibility selalu visible, blokir visibilitychange liar,
  // izinkan synthetic wake, dan pantau WebSocket lewat Proxy.
  {
    const docListeners = {};
    const winListeners = {};
    const makeEv = (type) => ({
      type,
      stopped: false,
      stopImmediatePropagation() { this.stopped = true; },
    });
    class FakeWS {
      constructor(url) {
        this.url = url;
        this._l = {};
      }
      addEventListener(ev, fn) { (this._l[ev] = this._l[ev] || []).push(fn); }
      emit(ev, payload) { for (const fn of (this._l[ev] || [])) fn(payload || {}); }
    }
    const sb = {
      console, Object, Date, Math, Number, Proxy, Reflect,
      Event: function Event(t) { return makeEv(t); },
      document: {
        hidden: true,
        visibilityState: 'hidden',
        body: { innerText: 'Halo chat biasa' },
        addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); },
        dispatchEvent(ev) {
          for (const fn of (docListeners[ev.type] || [])) {
            fn(ev);
            if (ev.stopped) break;
          }
        },
      },
      WebSocket: FakeWS,
    };
    sb.window = sb;
    sb.window.addEventListener = (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); };
    sb.window.dispatchEvent = (ev) => {
      for (const fn of (winListeners[ev.type] || [])) {
        fn(ev);
        if (ev.stopped) break;
      }
    };
    vm.createContext(sb);
    const r1 = vm.runInContext(slotKeepAliveInitScript(), sb);
    const r2 = vm.runInContext(slotKeepAliveInitScript(), sb);
    ok('keepAliveInit: terpasang & idempotent', r1.ok === true && r1.already === false && r2.already === true);
    ok('keepAliveInit: document.hidden=false & visibilityState=visible',
      sb.document.hidden === false && sb.document.visibilityState === 'visible');

    let spaSawVisibility = 0;
    sb.document.addEventListener('visibilitychange', () => { spaSawVisibility++; });
    // Event visibilitychange liar dari OS -> DIBLOKIR
    sb.document.dispatchEvent(makeEv('visibilitychange'));
    ok('keepAliveInit: blokir visibilitychange liar saat background', spaSawVisibility === 0);
    // wakeAndSettleScript -> IZINKAN lewat __haeAllowVisibilityEvent
    const wr = vm.runInContext(wakeAndSettleScript(), sb);
    ok('wakeAndSettle: synthetic visibilitychange diteruskan ke SPA', wr.ok === true && spaSawVisibility === 1);

    // WebSocket Proxy tracking: open -> message -> close
    const ws = new sb.window.WebSocket('wss://muse.ai/ws');
    ws.emit('open');
    ws.emit('message', { data: 'ping' });
    ok('keepAliveInit WS proxy: openCount=1 saat terbuka',
      sb.window.__haeWsState.openedCount === 1 && sb.window.__haeWsState.openCount === 1 && sb.window.__haeWsState.lastMsgAt > 0);
    ws.emit('close', { code: 1006 });
    ok('keepAliveInit WS proxy: openCount=0 + lastCloseCode=1006 saat putus',
      sb.window.__haeWsState.openedCount === 1 && sb.window.__haeWsState.openCount === 0 && sb.window.__haeWsState.lastCloseCode === 1006);
  }

  // 42. isDeadSlotUrl & shouldAutoReloadDeadSlot: chrome-error:// dengan bodyLen>100 tetap dianggap mati!
  ok('deadSlotUrl: deteksi chrome-error:// & about:blank',
    isDeadSlotUrl('chrome-error://chromewebdata/') === true &&
    isDeadSlotUrl('about:blank') === true &&
    isDeadSlotUrl('') === true &&
    isDeadSlotUrl('https://muse.ai/chat') === false);
  ok('deadSlot: chrome-error:// + bodyLen 250 tetap reload setelah 5 dtk',
    shouldAutoReloadDeadSlot({ failCount: 0, bodyLen: 250, viewAgeMs: 6000, url: 'chrome-error://chromewebdata/' }) === true);
  ok('deadSlot: wsDeadMs >= 45 dtk -> reload',
    shouldAutoReloadDeadSlot({ failCount: 0, bodyLen: 500, viewAgeMs: 60000, url: 'https://muse.ai/chat', wsDeadMs: WS_DEAD_RELOAD_AFTER_MS }) === true);

  // 43. pickConnectionRecovery: 15 dtk -> nudge, 45 dtk -> reload, hormati sending/working/backoff.
  ok('connRecovery: <15 dtk -> none',
    pickConnectionRecovery({ wsDeadMs: 10000 }) === 'none');
  ok('connRecovery: 16 dtk belum di-nudge -> nudge',
    pickConnectionRecovery({ wsDeadMs: WS_DEAD_NUDGE_AFTER_MS + 1000, nudged: false }) === 'nudge');
  ok('connRecovery: 16 dtk sudah di-nudge -> none (tunggu 45 dtk)',
    pickConnectionRecovery({ wsDeadMs: WS_DEAD_NUDGE_AFTER_MS + 1000, nudged: true }) === 'none');
  ok('connRecovery: 45 dtk idle -> reload',
    pickConnectionRecovery({ wsDeadMs: WS_DEAD_RELOAD_AFTER_MS, nudged: true, nowMs: 1000000, lastRecoverAtMs: 0 }) === 'reload');
  ok('connRecovery: 45 dtk tapi sedang sending/working -> none',
    pickConnectionRecovery({ wsDeadMs: WS_DEAD_RELOAD_AFTER_MS, sending: true, nowMs: 1000000 }) === 'none' &&
    pickConnectionRecovery({ wsDeadMs: WS_DEAD_RELOAD_AFTER_MS, working: true, nowMs: 1000000 }) === 'none');
  ok('connRecovery: 45 dtk tapi backoff 60 dtk belum lewat -> none',
    pickConnectionRecovery({ wsDeadMs: WS_DEAD_RELOAD_AFTER_MS, nowMs: 1000000, lastRecoverAtMs: 960000 }) === 'none');

  // 44. museSessionKeepAliveScript (pola muse2api MIT + ldjx7 Apache-2.0).
  {
    const reqs = [];
    const sb = {
      console, Date, Math, JSON, String,
      crypto: { randomUUID: () => '11111111-2222-3333-4444-555555555555' },
      fetch: async (url, init) => {
        reqs.push({ url, method: init && init.method, body: init && init.body });
        if (url === '/api/session') {
          return { ok: true, status: 200, json: async () => ({ status: 'assigned', vm_id: 'vm-abc', vm_state: 'SLEEPING' }) };
        }
        if (url === '/api/hatch/vm/wake') {
          return { ok: true, status: 200, json: async () => ({ ok: true }) };
        }
        return { ok: false, status: 404 };
      },
    };
    vm.createContext(sb);
    const res = await vm.runInContext(museSessionKeepAliveScript(), sb);
    ok('sessionKeepAlive: GET /api/session lalu POST /api/hatch/vm/wake',
      res.ok === true && res.vmId === 'vm-abc' && res.wakeRequested === true &&
      reqs.length === 2 && reqs[0].url === '/api/session' && reqs[1].url === '/api/hatch/vm/wake' &&
      JSON.parse(reqs[1].body).vm_id === 'vm-abc');
  }
  {
    let wakeCalled = false;
    const sb = {
      console, Date, Math, JSON, String,
      fetch: async (url) => {
        if (url === '/api/hatch/vm/wake') wakeCalled = true;
        return { ok: false, status: 401 };
      },
    };
    vm.createContext(sb);
    const res = await vm.runInContext(museSessionKeepAliveScript(), sb);
    ok('sessionKeepAlive: HTTP 401 -> authExpired tanpa panggil vm/wake',
      res.ok === false && res.authExpired === true && wakeCalled === false);
  }

  // 45. shouldRunSessionKeepAlive: hanya akun Muse bangun, bukan login/tidur/provider lain.
  ok('shouldRunSessionKeepAlive: Muse bangun & chat -> true',
    shouldRunSessionKeepAlive({ provider: 'muse', isLoaded: true, url: 'https://muse.ai/thread/1', nowMs: 1000000 }) === true);
  ok('shouldRunSessionKeepAlive: akun tidur (isLoaded=false) -> false',
    shouldRunSessionKeepAlive({ provider: 'muse', isLoaded: false, url: 'https://muse.ai/thread/1' }) === false);
  ok('shouldRunSessionKeepAlive: provider claude/gemini -> false',
    shouldRunSessionKeepAlive({ provider: 'claude', isLoaded: true, url: 'https://claude.ai/new' }) === false);
  ok('shouldRunSessionKeepAlive: halaman login -> false',
    shouldRunSessionKeepAlive({ provider: 'muse', isLoaded: true, url: 'https://muse.ai/login' }) === false);
  ok('shouldRunSessionKeepAlive: dalam interval 10 mnt -> false kecuali force',
    shouldRunSessionKeepAlive({ provider: 'muse', isLoaded: true, url: 'https://muse.ai/chat', lastKeepAliveAtMs: 900000, nowMs: 900000 + SESSION_KEEPALIVE_INTERVAL_MS - 1000 }) === false &&
    shouldRunSessionKeepAlive({ provider: 'muse', isLoaded: true, url: 'https://muse.ai/chat', lastKeepAliveAtMs: 900000, nowMs: 900000 + 1000, force: true }) === true);

  console.log(`\nSemua ${n} tes status kerja & anti-tidur lolos.`);
}).catch((err) => {
  console.error('FAIL:', err.message);
  process.exit(1);
});
