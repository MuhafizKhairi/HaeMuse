'use strict';
/*
 * HaeMuse — Tes main-process kuota realtime (v0.4.3):
 * "angka kuota yang di-intercept (subscription.usage) harus tampil realtime
 * di Dashboard & Monitor, bukan cuma di sidebar/chat bar".
 *
 * Memuat main.js ASLI di Node dengan modul 'electron' di-mock (pola yang
 * sama dengan scripts/test-cu-targets-main.js). Yang diuji adalah jalur
 * LIVE yang baru: webRequest.onCompleted di sesi slot -> onUsageNetwork-
 * Activity -> fetch JSON usage di halaman -> applyWebQuota -> pushState.
 * Nilai kuota mock diubah 86 -> 92 -> 10 (reset): state yang di-push ke
 * renderer harus ikut berubah TANPA ada yang memanggil refresh manual.
 * Dijalankan: node scripts/test-quota-realtime-main.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-quota-live-'));
const capturedStates = []; // payload 'state' yang di-push ke renderer

// Nilai kuota mock — diubah di tengah tes untuk meniru pemakaian/reset.
let mockPct = 86;
// Cache intercept basi (tes 6): window.__haeQuotaDetail yang belum diperbarui
// slot — angka LAMA yang tidak boleh dipakai refresh fresh.
let stalePct = null;
const mockUsageJson = () => JSON.stringify({
  subscription: {
    usage: { percentUsed: mockPct, resetAt: '2026-12-14T00:00:00Z' },
    topupBalance: 50000000,
    topupTotal: 50000000,
  },
});
const mockUsageText = () => `Paket gratis\n${mockPct}% digunakan\nBatas mingguan diatur ulang pada 14 Des`;

const usageListeners = []; // callback webRequest.onCompleted per akun
const fakeWC = {
  send(channel, payload) {
    if (channel === 'state') capturedStates.push(JSON.parse(JSON.stringify(payload)));
  },
  on() {}, once() {}, isLoading: () => false, isDestroyed: () => false,
  loadURL: async () => {}, reload() {}, getURL: () => 'https://muse.ai/chat',
  isCrashed: () => false, setBackgroundThrottling() {}, setWindowOpenHandler() {},
  // Halaman stub: fetch JSON usage -> mockPct; scrape teks -> mockPct;
  // sisanya null (komposer tidak ketemu -> slot web gagal cepat).
  executeJavaScript: async (script) => {
    const s = String(script || '');
    // Cache intercept in-page (window.__haeQuotaDetail, detail ternormalisasi).
    if (s.includes('__haeQuotaDetail')) {
      if (stalePct === null) return null;
      return { planLabel: 'Paket gratis', planUsedPercent: stalePct, weeklyPct: stalePct, planSubtext: 'Batas mingguan diatur ulang pada 14 Des', fetchedAt: Date.now() };
    }
    // Scan dokumen tertanam (__NEXT_DATA__ / __next_f): kembalikan payload
    // mentah subscription.usage dengan mockPct TERBARU (server).
    if (s.includes('percentUsed|percent_used')) {
      return { subscription: { usage: { percentUsed: mockPct, resetAt: '2026-12-14T00:00:00Z' }, topupBalance: 50000000, topupTotal: 50000000 } };
    }
    if (s.includes('application/json')) {
      return { ok: true, url: 'https://muse.ai/api/subscription/usage', text: mockUsageJson() };
    }
    if (s.includes('document.body')) {
      return { ok: true, url: 'https://muse.ai/settings/usage', text: mockUsageText() };
    }
    return null;
  },
};
class FakeView {
  constructor() { this.webContents = fakeWC; }
  setBounds() {} setVisible() {} setBackgroundColor() {}
}
class FakeWindow {
  constructor() { this.webContents = fakeWC; }
  loadFile() {} on() {} getContentSize() { return [1380, 900]; }
  isDestroyed() { return false; }
  get contentView() { return { addChildView() {} }; }
}
const fakeSession = {
  setProxy: async () => {}, clearStorageData: async () => {},
  cookies: { set: async () => {}, get: async () => [] },
  webRequest: { onCompleted: (_filter, cb) => { usageListeners.push(cb); } },
};
const handlers = {};
const fakeElectron = {
  app: {
    getPath: (name) => (name === 'userData' ? TMP : TMP),
    getVersion: () => '0.4.3',
    whenReady: () => Promise.resolve(),
    on() {}, quit() {},
  },
  BrowserWindow: FakeWindow,
  WebContentsView: FakeView,
  ipcMain: {
    handle: (channel, fn) => { handlers[channel] = fn; },
    on() {},
  },
  session: { fromPartition: () => fakeSession },
  shell: { openExternal: () => {} },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: () => { throw new Error('keychain tidak tersedia di harness'); },
    decryptString: () => { throw new Error('keychain tidak tersedia di harness'); },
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
const fakeEvent = { sender: { send: (ch, p) => fakeWC.send(ch, p), isDestroyed: () => false } };

let passed = 0; let failed = 0;
function check(name, cond, extra) {
  if (cond) { console.log(`ok - ${name}`); passed++; }
  else { console.error(`FAIL - ${name} — ${extra || ''}`); failed++; }
}

const lastState = () => capturedStates[capturedStates.length - 1] || null;
const quotaOf = (state, id) => {
  const a = state && state.accounts.find((x) => x.id === id);
  return a && a.quota ? a.quota.pct : undefined;
};
// Simulasikan satu respons jaringan usage dari slot (seperti yang dilihat
// webRequest.onCompleted di Electron asli).
const fireUsageTraffic = (url, resourceType = 'xhr') => {
  for (const cb of usageListeners) {
    try { cb({ url, resourceType }); } catch (_) {}
  }
};

async function main() {
  await sleep(100);
  assert.ok(handlers['account:add'], 'handler account:add terdaftar');
  const ceo = await handlers['account:add']({}, { kind: 'web', provider: 'muse', name: 'Muse Ceo' });
  const axiom = await handlers['account:add']({}, { kind: 'web', provider: 'muse', name: 'Axiom' });
  assert.ok(ceo.ok && axiom.ok, 'tambah 2 akun web');
  const ceoId = ceo.account.id; const axiomId = axiom.account.id;

  // Paksa createView (pasang interceptor) lewat satu kirim Chat Utama —
  // slot gagal cepat di mock (komposer null), tapi view + listener jadi.
  await handlers['chatutama:send'](fakeEvent, { ids: [ceoId, axiomId], message: 'halo' });
  await sleep(1500);
  check('interceptor terpasang di sesi tiap slot (2 listener)', usageListeners.length === 2, `listeners=${usageListeners.length}`);

  // 1) Traffic subscription.usage 86% -> pushState bawa pct 86 (tanpa refresh manual).
  capturedStates.length = 0;
  mockPct = 86;
  fireUsageTraffic('https://muse.ai/api/subscription/usage', 'xhr');
  await sleep(1500);
  let st = lastState();
  check('intercept usage 86%: state ter-push dgn pct 86 di kedua akun', !!st && quotaOf(st, ceoId) === 86 && quotaOf(st, axiomId) === 86,
    st ? JSON.stringify(st.accounts.map((a) => [a.name, a.quota && a.quota.pct])) : 'tidak ada state');
  check('intercept usage 86%: reset 14 Des ikut terbaca', !!st && st.accounts.every((a) => (a.quota && a.quota.resetText || '').includes('14 Des')),
    st ? JSON.stringify(st.accounts.map((a) => a.quota && a.quota.resetText)) : '-');
  check('intercept usage 86%: token tambahan 50 M ikut terbaca di state',
    !!st && st.accounts.every((a) => (a.quota && a.quota.additionalTokensText || '') === 'Token tambahan 0% (sisa 50 M token)'),
    st ? JSON.stringify(st.accounts.map((a) => a.quota && a.quota.additionalTokensText)) : '-');

  // 2) Traffic chat/completion BUKAN usage -> tidak ada push baru.
  const statesBefore = capturedStates.length;
  mockPct = 50;
  fireUsageTraffic('https://muse.ai/api/chat', 'xhr');
  fireUsageTraffic('https://muse.ai/api/completions', 'fetch');
  await sleep(1200);
  check('traffic chat/completion tidak memicu refresh kuota', capturedStates.length === statesBefore,
    `before=${statesBefore} after=${capturedStates.length}`);
  st = lastState();
  check('traffic chat tidak mengubah pct (tetap 86)', !!st && quotaOf(st, ceoId) === 86, st ? String(quotaOf(st, ceoId)) : '-');

  // 3) Navigasi dokumen /settings/usage (main_frame) bukan panggilan API -> diam.
  fireUsageTraffic('https://muse.ai/settings/usage', 'main_frame');
  await sleep(1200);
  check('navigasi main_frame tidak memicu refresh kuota', capturedStates.length === statesBefore,
    `before=${statesBefore} after=${capturedStates.length}`);

  // 4) Debounce: akun baru (Claude) dapat 92%, akun lama yang baru saja
  //    terpicu (<15 dtk) tetap 86 — lalu setelah 16 dtk semuanya ikut 10 (reset).
  const claude = await handlers['account:add']({}, { kind: 'web', provider: 'claude', name: 'Claude' });
  assert.ok(claude.ok, 'tambah akun Claude');
  const claudeId = claude.account.id;
  await handlers['chatutama:send'](fakeEvent, { ids: [claudeId], message: 'halo' });
  await sleep(1500);
  check('interceptor terpasang juga untuk akun ke-3', usageListeners.length === 3, `listeners=${usageListeners.length}`);
  mockPct = 92;
  fireUsageTraffic('https://claude.ai/api/subscription/usage', 'xhr');
  await sleep(1500);
  st = lastState();
  check('akun baru dapat 92% dari traffic usage', !!st && quotaOf(st, claudeId) === 92,
    st ? JSON.stringify(st.accounts.map((a) => [a.name, a.quota && a.quota.pct])) : '-');
  check('akun lama ter-debounce: tetap 86 (bukan 92)', !!st && quotaOf(st, ceoId) === 86 && quotaOf(st, axiomId) === 86,
    st ? JSON.stringify(st.accounts.map((a) => [a.name, a.quota && a.quota.pct])) : '-');

  // Reset mingguan: kuota turun ke 10% — setelah debounce lewat, semua ikut.
  mockPct = 10;
  await sleep(16000);
  fireUsageTraffic('https://muse.ai/api/subscription/usage', 'fetch');
  await sleep(1500);
  st = lastState();
  check('reset ke 10%: semua akun ikut berubah tanpa refresh manual', !!st
    && quotaOf(st, ceoId) === 10 && quotaOf(st, axiomId) === 10 && quotaOf(st, claudeId) === 10,
    st ? JSON.stringify(st.accounts.map((a) => [a.name, a.quota && a.quota.pct])) : '-');

  // 5) Regresi Bug B (v0.4.4-dev): refresh manual ("Cek ulang") HARUS baca
  //    ulang halaman Usage walau pct sudah pernah terbaca — dulu dilewati
  //    total kalau pct sudah berupa angka, jadi kuota beku di angka lama.
  mockPct = 55;
  const rr = await handlers['account:refreshQuota']({}, { id: ceoId });
  st = lastState();
  check('refresh manual baca ulang Usage: 10% -> 55%', !!rr && rr.pct === 55 && quotaOf(st, ceoId) === 55,
    `refreshQuota=${JSON.stringify(rr)} state=${st ? quotaOf(st, ceoId) : '-'}`);

  // 6) Fresh mode (v0.4.4, bug Hafiz 13 Des 07:54 WIB "dashboard masih
  //    perlu refresh"): cache intercept basi (86%) TIDAK BOLEH dipakai
  //    refresh otomatis — angka harus dibaca ulang dari server (70%).
  //    Buka dashboard (view:set) memicu refresh fresh semua akun web.
  //    Sebelum perbaikan, refresh non-force menerima cache <30 menit dan
  //    dashboard beku di angka lama sampai tombol Segarkan ditekan.
  stalePct = 86;
  mockPct = 70;
  await handlers['view:set']({}, { mode: 'dashboard' });
  await sleep(2500);
  st = lastState();
  check('fresh: buka dashboard baca ulang dari server (Axiom 10% -> 70%, bukan cache basi 86%)', !!st && quotaOf(st, axiomId) === 70,
    st ? JSON.stringify(st.accounts.map((a) => [a.name, a.quota && a.quota.pct])) : '-');
  check('fresh: akun Claude juga ikut 70% dari server', !!st && quotaOf(st, claudeId) === 70,
    st ? JSON.stringify(st.accounts.map((a) => [a.name, a.quota && a.quota.pct])) : '-');
  check('fresh: akun yang baru di-refresh manual (<60 dtk) tetap 55% (throttle 60 dtk dihormati)', !!st && quotaOf(st, ceoId) === 55,
    st ? JSON.stringify(st.accounts.map((a) => [a.name, a.quota && a.quota.pct])) : '-');

  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
