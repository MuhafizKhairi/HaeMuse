'use strict';
/*
 * HaeMuse — Tes main-process: auto online (v0.4.6).
 * Laporan Hafiz 13 Des 2026 11:31 WIB: SEMUA akun Muse (Ceo + Axiom + semua)
 * ke-OFF sendiri kalau lama tidak digunakan, APALAGI saat aplikasi berjalan
 * di background. Auto-tidur sudah dihapus total di v0.4.5, view idle sudah
 * tidak pernah hidden di v0.4.6 — tapi slot TETAP mati, jadi penyebabnya
 * di jalur lain. Tes ini mengunci perbaikan jalur-jalur itu di main.js ASLI
 * (modul 'electron' di-mock, pola sama dengan test-no-autosleep-main.js):
 *  1. powerSaveBlocker 'prevent-app-suspension' DINYALAKAN saat app ready —
 *     tanpa ini macOS App Nap men-suspend timer main-process (probe 5 detik
 *     ikut mati) begitu aplikasi pindah ke background.
 *  2. Jendela utama dibuat dengan backgroundThrottling:false.
 *  3. Renderer crash (render-process-gone) -> view DIBUAT ULANG otomatis
 *     oleh probe tick berikutnya (bukan sekadar reload), TANPA klik manual,
 *     dan akun TIDAK ditandai hibernated (bukan tidur — ini pemulihan).
 *  4. Crash saat botState 'working' (stale, DOM sudah mati) TETAP dipulihkan
 *     — guard 'working' tidak boleh bikin deadlock pemulihan.
 *  5. Akun yang didiamkan lama (beberapa tick probe) tetap bangun + view-nya
 *     tidak pernah di-setVisible(false) / di-unload.
 * Batas tes mock (jujur): App Nap macOS ASLI tidak bisa disimulasikan di
 * Linux — yang dites adalah powerSaveBlocker BENAR-BENAR dipanggil dengan
 * argumen yang benar; efeknya di macOS mengandalkan API Electron itu sendiri.
 * Watchdog probe 30 detik dites unit-nya di test-status.js
 * (shouldForceProbeRun), bukan di sini (butuh 30+ detik tidur timer).
 *
 * Dijalankan: node scripts/test-auto-online-main.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-auto-online-'));

fs.writeFileSync(path.join(TMP, 'hae-store.json'), JSON.stringify({
  accounts: [],
  settings: { pollSpeed: 'cepat' },
  apiChats: {},
}), 'utf8');

let latestState = null;
let viewCounter = 0;
const createdViews = [];   // semua FakeView yang pernah dibuat
const closedViews = [];
const setVisibleCalls = [];
const powerBlockerCalls = { start: [], stop: [], started: new Set() };
const commandLineSwitches = [];
const powerMonitorListeners = {};
const viewOptsList = [];
let mainWindowOpts = null;

function makeFakeWC(viewId) {
  let closed = false;
  let crashed = false;
  let reloads = 0;
  const loadUrls = [];
  let keepAliveCalls = 0;
  let wakeNudgeCalls = 0;
  const listeners = {};
  const wc = {
    _viewId: viewId,
    _url: 'https://muse.ai/chat',
    send(channel, payload) {
      if (channel === 'state') latestState = JSON.parse(JSON.stringify(payload));
    },
    on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    once() {},
    fire(ev, ...args) { for (const fn of (listeners[ev] || [])) { try { fn(...args); } catch (_) {} } },
    isLoading: () => false,
    isDestroyed: () => closed,
    isCrashed: () => crashed,
    set crashed(v) { crashed = !!v; },
    get crashed() { return crashed; },
    get reloadCount() { return reloads; },
    get loadUrls() { return loadUrls; },
    get keepAliveCount() { return keepAliveCalls; },
    get wakeNudgeCount() { return wakeNudgeCalls; },
    close: () => { closed = true; closedViews.push(viewId); },
    loadURL: async (u) => { loadUrls.push(u); if (u) wc._url = u; },
    reload() { reloads++; },
    getURL: () => wc._url,
    setBackgroundThrottling() {},
    setWindowOpenHandler() {},
    executeJavaScript: async (script) => {
      const s = String(script || '');
      if (crashed) throw new Error('Render process gone');
      // museSessionKeepAliveScript (/api/session + /api/hatch/vm/wake)
      if (s.includes('/api/session') && s.includes('/api/hatch/vm/wake')) {
        keepAliveCalls++;
        return { ok: true, statusCode: 200, authExpired: false, sessionStatus: 'assigned', vmId: 'vm-1', vmState: 'RUNNING', wakeRequested: true };
      }
      // wakeAndSettleScript
      if (s.includes('pageshow') && s.includes("new Event('online')")) {
        wakeNudgeCalls++;
        return { ok: true, connecting: false };
      }
      // probeSlotScript (baca __haeQuotaDetail) -> jawaban probe per view.
      if (s.includes('__haeQuotaDetail')) {
        return { ...(wc._probeResult || { bot: 'idle', quota: null, bodyLen: 500, url: wc._url, ws: null, disconnectedUi: false }) };
      }
      // slotAliveScript (ensureView) -> halaman hidup.
      if (s.includes('body.length')) {
        return { ok: true, alive: true, bodyLen: 500, url: wc._url, ws: null, disconnectedUi: false };
      }
      // broadcastScript
      if (s.includes('const MSG =') && s.includes('inputSelectors')) {
        return { ok: true, step: 'terkirim' };
      }
      // waitComposerScript
      if (s.includes('const deadline = Date.now()') && s.includes('contenteditable')) {
        return { ok: true, tag: 'TEXTAREA' };
      }
      // replySnapshotScript
      if (s.includes('const RELAXED =')) {
        return {
          blocks: [{ role: 'assistant', text: 'Riwayat lama' }],
          tail: 'Riwayat lama',
          diag: { nBlocks: 1, tailLen: 12, root: 'main' },
        };
      }
      return { ok: true };
    },
  };
  return wc;
}

const fakeSession = {
  setProxy: async () => {},
  clearStorageData: async () => {},
  webRequest: { onCompleted() {} },
  cookies: { set: async () => {}, get: async () => [] },
};

const handlers = {};
const fakeElectron = {
  app: {
    getPath: () => TMP,
    getVersion: () => '0.4.6',
    whenReady: () => Promise.resolve(),
    commandLine: {
      appendSwitch(k, v) { commandLineSwitches.push(v !== undefined ? [k, v] : [k]); },
    },
    on() {},
    quit() {},
  },
  powerMonitor: {
    on(ev, fn) { (powerMonitorListeners[ev] = powerMonitorListeners[ev] || []).push(fn); },
    fire(ev, ...args) { for (const fn of (powerMonitorListeners[ev] || [])) { try { fn(...args); } catch (_) {} } },
  },
  BrowserWindow: class FakeWindow {
    constructor(opts) {
      mainWindowOpts = opts || {};
      this.webContents = makeFakeWC('main');
    }
    loadFile() {}
    on() {}
    getContentSize() { return [1380, 900]; }
    isDestroyed() { return false; }
    get contentView() { return { addChildView() {}, removeChildView() {} }; }
  },
  WebContentsView: class FakeView {
    constructor(opts) {
      viewOptsList.push(opts || {});
      this.id = ++viewCounter;
      this.webContents = makeFakeWC(this.id);
      createdViews.push(this);
    }
    setBounds() {}
    setVisible(v) { setVisibleCalls.push(v); }
    setBackgroundColor() {}
  },
  powerSaveBlocker: {
    start(type) {
      powerBlockerCalls.start.push(type);
      const id = powerBlockerCalls.start.length;
      powerBlockerCalls.started.add(id);
      return id;
    },
    stop(id) {
      powerBlockerCalls.stop.push(id);
      powerBlockerCalls.started.delete(id);
    },
    isStarted(id) { return powerBlockerCalls.started.has(id); },
  },
  Notification: { isSupported: () => false },
  ipcMain: {
    handle: (channel, fn) => { handlers[channel] = fn; },
    on() {},
  },
  session: { fromPartition: () => fakeSession },
  shell: { openExternal: () => {} },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: () => { throw new Error('no keychain'); },
    decryptString: () => { throw new Error('no keychain'); },
  },
  dialog: {
    showOpenDialog: async () => ({ canceled: true }),
    showSaveDialog: async () => ({ canceled: true }),
  },
};

const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'electron') return fakeElectron;
  return origLoad.call(this, request, parent, isMain);
};

require('../main.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;
function check(name, cond, extra) {
  if (cond) { console.log(`ok - ${name}`); passed++; }
  else { console.error(`FAIL - ${name} — ${extra || ''}`); failed++; }
}

const getAcc = (id) => (latestState && latestState.accounts || []).find((a) => a.id === id);

async function waitFor(cond, timeoutMs, stepMs = 250) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (cond()) return true;
    await sleep(stepMs);
  }
  return cond();
}

async function main() {
  await sleep(300); // beri waktu app.whenReady().then(...) jalan

  // 1) App Nap dicegah: powerSaveBlocker.start('prevent-app-suspension').
  check('auto-online: powerSaveBlocker.start dipanggil sekali dengan prevent-app-suspension',
    powerBlockerCalls.start.length === 1 && powerBlockerCalls.start[0] === 'prevent-app-suspension',
    JSON.stringify(powerBlockerCalls.start));
  check('auto-online: blocker masih aktif (tidak langsung di-stop)',
    powerBlockerCalls.stop.length === 0 && powerBlockerCalls.started.size === 1,
    JSON.stringify(powerBlockerCalls));

  // 2) Jendela utama: backgroundThrottling:false + Chromium anti-throttle switches.
  check('auto-online: jendela utama backgroundThrottling=false',
    mainWindowOpts && mainWindowOpts.webPreferences && mainWindowOpts.webPreferences.backgroundThrottling === false,
    JSON.stringify(mainWindowOpts && mainWindowOpts.webPreferences));
  check('auto-online: Chromium anti-throttle switches terpasang sebelum whenReady',
    commandLineSwitches.some((c) => c[0] === 'disable-background-timer-throttling') &&
    commandLineSwitches.some((c) => c[0] === 'disable-renderer-backgrounding') &&
    commandLineSwitches.some((c) => c[0] === 'disable-backgrounding-occluded-windows') &&
    commandLineSwitches.some((c) => c[0] === 'disable-features' && String(c[1]).includes('CalculateNativeWinOcclusion')),
    JSON.stringify(commandLineSwitches));
  check('auto-online: powerMonitor resume & unlock-screen terdaftar',
    Array.isArray(powerMonitorListeners.resume) && powerMonitorListeners.resume.length >= 1 &&
    Array.isArray(powerMonitorListeners['unlock-screen']) && powerMonitorListeners['unlock-screen'].length >= 1,
    JSON.stringify(Object.keys(powerMonitorListeners)));

  // 3) Bangunkan 3 akun web (Ceo, Axiom, +1) — simulasi "lama tidak dipakai":
  // diamkan melewati beberapa tick probe 5 detik.
  const ids = [];
  const viewsById = {};
  for (const name of ['Ceo', 'Axiom', 'Cadangan']) {
    const res = await handlers['account:add']({}, { kind: 'web', provider: 'muse', name });
    assert.ok(res.ok);
    ids.push(res.account.id);
    const before = createdViews.length;
    await handlers['account:activate']({}, { id: res.account.id });
    // View akun ini = view yang baru dibuat saat activate (tahan terhadap
    // view tersembunyi lain yang mungkin dibuat jalur kuota).
    viewsById[res.account.id] = createdViews[createdViews.length - 1];
    assert.ok(createdViews.length === before + 1, 'activate harus membuat tepat 1 view');
  }
  const createdBeforeIdle = createdViews.length;
  await sleep(11000); // ~2 tick probe 5 detik: akun didiamkan, tanpa klik apa pun
  check('idle lama: semua 3 akun tetap bangun tanpa klik manual',
    ids.every((id) => getAcc(id) && getAcc(id).loaded === true),
    JSON.stringify(ids.map((id) => getAcc(id) && getAcc(id).loaded)));
  check('idle lama: tidak ada view yang di-unload/di-close',
    closedViews.length === 0, `closed=${closedViews.length}`);
  check('idle lama: tidak ada view yang di-setVisible(false)',
    setVisibleCalls.length > 0 && setVisibleCalls.every((v) => v === true),
    JSON.stringify(setVisibleCalls.slice(0, 10)));
  check('idle lama: tidak ada view yang dibuat ulang sia-sia',
    createdViews.length === createdBeforeIdle, `created=${createdViews.length} before=${createdBeforeIdle}`);

  // 4) Renderer crash di Axiom (render-process-gone) -> probe membuat ulang
  // view otomatis, TANPA account:wake manual, akun TIDAK ditandai tidur.
  const axiomId = ids[1];
  const axiomView = viewsById[axiomId];
  assert.ok(axiomView && !axiomView.webContents.isDestroyed());
  const createdBeforeCrash = createdViews.length;
  axiomView.webContents.fire('render-process-gone', {}, { reason: 'crashed' });
  const recreated = await waitFor(() => createdViews.length >= createdBeforeCrash + 1 && axiomView.webContents.isDestroyed(), 15000);
  check('crash Axiom: probe membuat ulang view otomatis (tanpa klik manual)',
    recreated === true, `created=${createdViews.length} before=${createdBeforeCrash} oldDestroyed=${axiomView.webContents.isDestroyed()}`);
  check('crash Axiom: akun tetap bangun + TIDAK ditandai hibernated',
    getAcc(axiomId) && getAcc(axiomId).loaded === true && getAcc(axiomId).hibernation.hibernatedAt === null,
    JSON.stringify(getAcc(axiomId) && { loaded: getAcc(axiomId).loaded, hib: getAcc(axiomId).hibernation }));
  check('crash Axiom: view pengganti ikut dibuat (bukan reload view crash)',
    createdViews.length >= createdBeforeCrash + 1 && createdViews[createdViews.length - 1] && !createdViews[createdViews.length - 1].webContents.isDestroyed(),
    `created=${createdViews.length}`);

  // 5) Crash saat botState 'working' (stale) -> TETAP dipulihkan, tidak deadlock.
  // Buat Ceo 'working' dulu lewat jawaban probe, lalu crash-kan view-nya.
  const ceoId = ids[0];
  const ceoView = viewsById[ceoId];
  ceoView.webContents._probeResult = { bot: 'working', quota: null, bodyLen: 500, url: 'https://muse.ai/chat' };
  const becameWorking = await waitFor(() => getAcc(ceoId) && getAcc(ceoId).botState === 'working', 12000);
  check('setup: Ceo sempat working (probe baca tombol Stop)',
    becameWorking === true, `botState=${getAcc(ceoId) && getAcc(ceoId).botState}`);
  const createdBeforeCeoCrash = createdViews.length;
  ceoView.webContents.crashed = true; // isCrashed() = true
  const ceoRecreated = await waitFor(() => createdViews.length >= createdBeforeCeoCrash + 1 && ceoView.webContents.isDestroyed(), 15000);
  check('crash saat working: view Ceo TETAP dibuat ulang (tidak deadlock di working)',
    ceoRecreated === true, `created=${createdViews.length} oldDestroyed=${ceoView.webContents.isDestroyed()}`);
  check('crash saat working: Ceo tetap bangun + tidak hibernated',
    getAcc(ceoId) && getAcc(ceoId).loaded === true && getAcc(ceoId).hibernation.hibernatedAt === null,
    JSON.stringify(getAcc(ceoId) && { loaded: getAcc(ceoId).loaded, hib: getAcc(ceoId).hibernation }));

  // 6) Setelah semua pemulihan: semua akun tetap bangun bersamaan + semua WebContentsView
  // dibuat dengan backgroundThrottling:false.
  await sleep(6000); // satu tick probe lagi — tidak boleh ada yang mati mendadak
  check('akhir: semua 3 akun masih bangun bersamaan',
    ids.every((id) => getAcc(id) && getAcc(id).loaded === true),
    JSON.stringify(ids.map((id) => getAcc(id) && getAcc(id).loaded)));
  check('slot views: semua WebContentsView dibuat dengan backgroundThrottling=false',
    viewOptsList.length >= 3 && viewOptsList.every((o) => o && o.webPreferences && o.webPreferences.backgroundThrottling === false),
    JSON.stringify(viewOptsList.map((o) => o && o.webPreferences && o.webPreferences.backgroundThrottling)));

  // 7) Tidurkan manual (account:unload) akun ke-3 ('Cadangan') -> harus tetap
  // tidur; lalu simulasikan OS bangun tidur (powerMonitor 'resume'):
  //  - akun yang BANGUN (Ceo & Axiom) di-nudge + keep-alive /api/session & vm/wake
  //  - akun yang DITIDURKAN MANUAL ('Cadangan') TIDAK boleh dibangunkan!
  const cadanganId = ids[2];
  await handlers['account:unload']({}, { id: cadanganId });
  check('tidur manual: Cadangan benar-benar tidur (loaded=false, hibernatedAt terisi)',
    getAcc(cadanganId) && getAcc(cadanganId).loaded === false && !!getAcc(cadanganId).hibernation.hibernatedAt,
    JSON.stringify(getAcc(cadanganId) && { loaded: getAcc(cadanganId).loaded, hib: getAcc(cadanganId).hibernation }));

  const activeViewsBeforeWake = createdViews.filter((v) => !v.webContents.isDestroyed());
  const nudgeSumBefore = activeViewsBeforeWake.reduce((s, v) => s + v.webContents.wakeNudgeCount, 0);
  const kaSumBefore = activeViewsBeforeWake.reduce((s, v) => s + v.webContents.keepAliveCount, 0);
  fakeElectron.powerMonitor.fire('resume');
  const wokeRecovered = await waitFor(() => {
    const nudgeNow = activeViewsBeforeWake.reduce((s, v) => s + v.webContents.wakeNudgeCount, 0);
    const kaNow = activeViewsBeforeWake.reduce((s, v) => s + v.webContents.keepAliveCount, 0);
    return nudgeNow >= nudgeSumBefore + 2 && kaNow >= kaSumBefore + 2;
  }, 8000);
  check('OS resume: semua slot bangun menerima wake nudge + Muse session/VM keep-alive',
    wokeRecovered === true,
    `nudge=${activeViewsBeforeWake.map((v) => v.webContents.wakeNudgeCount)} ka=${activeViewsBeforeWake.map((v) => v.webContents.keepAliveCount)}`);
  check('OS resume: akun yang ditidurkan manual (Cadangan) TETAP tidur (tidak ikut bangun)',
    getAcc(cadanganId) && getAcc(cadanganId).loaded === false && !!getAcc(cadanganId).hibernation.hibernatedAt,
    JSON.stringify(getAcc(cadanganId) && { loaded: getAcc(cadanganId).loaded, hib: getAcc(cadanganId).hibernation }));

  // 8) chrome-error:// dengan bodyLen>100 (halaman error jaringan Chromium) ->
  // probe mendeteksi URL mati dan memulihkan lewat loadURL ke URL Muse aman.
  const freshAcc = await handlers['account:add']({}, { kind: 'web', provider: 'muse', name: 'ErrorSlot' });
  assert.ok(freshAcc.ok);
  await handlers['account:activate']({}, { id: freshAcc.account.id });
  const errView = createdViews[createdViews.length - 1];
  const loadsBefore = errView.webContents.loadUrls.length;
  errView.webContents._url = 'chrome-error://chromewebdata/';
  errView.webContents._probeResult = { bot: 'idle', quota: null, bodyLen: 260, url: 'chrome-error://chromewebdata/', ws: null, disconnectedUi: false };
  const errRecovered = await waitFor(() => errView.webContents.loadUrls.length > loadsBefore, 14000);
  check('chrome-error:// dengan bodyLen 260: probe memulihkan via loadURL ke URL Muse',
    errRecovered === true && /^https:\/\/muse\.ai/i.test(errView.webContents.loadUrls[errView.webContents.loadUrls.length - 1] || ''),
    JSON.stringify(errView.webContents.loadUrls));

  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(1);
});
