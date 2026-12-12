'use strict';
/*
 * HaeMuse — Tes main-process untuk bug target Chat Utama v0.4.3:
 * "slot balasan TIDAK muncul kalau cuma 1 akun dicentang".
 *
 * Memuat main.js ASLI di Node dengan modul 'electron' di-mock (tanpa
 * binary Electron, tanpa jendela, tanpa data asli — userData diarahkan ke
 * direktori temp). Yang diuji adalah handler IPC ASLI 'chatutama:send':
 * turn.slots harus berisi tepat satu slot per id target, dan state yang
 * di-push ke renderer harus memuat turn tersebut.
 * Dijalankan: node scripts/test-cu-targets-main.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-cu-test-'));
const capturedStates = []; // payload 'state' yang di-push ke renderer
const capturedSlots = [];  // payload 'chatutama:slot' yang di-emit ke renderer

const fakeWC = {
  send(channel, payload) {
    if (channel === 'state') capturedStates.push(JSON.parse(JSON.stringify(payload)));
    else if (channel === 'chatutama:slot') capturedSlots.push(JSON.parse(JSON.stringify(payload)));
  },
  on() {}, once() {}, isLoading: () => false, isDestroyed: () => false,
  loadURL: async () => {}, reload() {}, getURL: () => 'https://muse.ai/chat',
  isCrashed: () => false, setBackgroundThrottling() {}, setWindowOpenHandler() {},
  // Halaman stub: semua injeksi mengembalikan null (komposer tidak ketemu)
  // -> slot web gagal cepat dengan status 'error', TAPI slot tetap ada.
  executeJavaScript: async () => null,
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

async function main() {
  await sleep(100); // biarkan app.whenReady().then() jalan (loadStore + createWindow)
  assert.ok(handlers['chatutama:send'], 'handler chatutama:send terdaftar');
  assert.ok(handlers['account:add'], 'handler account:add terdaftar');

  const ceo = await handlers['account:add']({}, { kind: 'web', provider: 'muse', name: 'Muse Ceo' });
  const axiom = await handlers['account:add']({}, { kind: 'web', provider: 'muse', name: 'Axiom' });
  assert.ok(ceo.ok && axiom.ok, 'tambah 2 akun web');
  const ceoId = ceo.account.id; const axiomId = axiom.account.id;

  const lastStateWithTurn = (turnId) => {
    for (let i = capturedStates.length - 1; i >= 0; i--) {
      const t = capturedStates[i].chatUtama.transcript.find((m) => m.id === turnId);
      if (t) return { state: capturedStates[i], turn: t };
    }
    return null;
  };

  // 1) REGRESI UTAMA: cuma Axiom -> 1 slot Axiom
  capturedStates.length = 0; capturedSlots.length = 0;
  const r1 = await handlers['chatutama:send'](fakeEvent, { ids: [axiomId], message: 'halo axiom, kerja ya' });
  check('1 target: handler ok', r1 && r1.ok === true, JSON.stringify(r1));
  await sleep(3000); // beri waktu slot web gagal-cepat (komposer stub null)
  const found1 = r1 && r1.turnId ? lastStateWithTurn(r1.turnId) : null;
  check('1 target: turn ter-push ke renderer', !!found1, `turnId=${r1 && r1.turnId} states=${capturedStates.length}`);
  check('1 target: turn punya tepat 1 slot', !!found1 && found1.turn.slots.length === 1, found1 && JSON.stringify(found1.turn.slots.map((s) => s.accountId)));
  check('1 target: slot itu milik Axiom', !!found1 && found1.turn.slots[0].accountId === axiomId && found1.turn.slots[0].accountName === 'Axiom', found1 && JSON.stringify(found1.turn.slots));
  check('1 target: slot punya status akhir (bukan hilang)', !!found1 && ['error', 'done', 'stopped', 'running'].includes(found1.turn.slots[0].status), found1 && JSON.stringify(found1.turn.slots[0].status));
  check('1 target: ada emit chatutama:slot untuk Axiom', capturedSlots.some((p) => p.turnId === r1.turnId && p.slot.accountId === axiomId), JSON.stringify(capturedSlots.map((p) => p.slot && p.slot.accountId)));

  // 2) Dua target -> 2 slot, urutan dipertahankan
  capturedStates.length = 0; capturedSlots.length = 0;
  const r2 = await handlers['chatutama:send'](fakeEvent, { ids: [ceoId, axiomId], message: 'halo semuanya' });
  await sleep(3000);
  const found2 = r2 && r2.turnId ? lastStateWithTurn(r2.turnId) : null;
  check('2 target: handler ok', r2 && r2.ok === true, JSON.stringify(r2));
  check('2 target: turn punya tepat 2 slot', !!found2 && found2.turn.slots.length === 2, found2 && JSON.stringify(found2.turn.slots.length));
  check('2 target: urutan slot = urutan ids', !!found2 && found2.turn.slots[0].accountId === ceoId && found2.turn.slots[1].accountId === axiomId, found2 && JSON.stringify(found2.turn.slots.map((s) => s.accountId)));

  // 3) 0 target -> ditolak, tidak ada turn baru
  const statesBefore = capturedStates.length;
  const r3 = await handlers['chatutama:send'](fakeEvent, { ids: [], message: 'tidak boleh terkirim' });
  check('0 target: handler menolak', r3 && r3.ok === false, JSON.stringify(r3));
  check('0 target: tidak ada state baru ter-push', capturedStates.length === statesBefore, `before=${statesBefore} after=${capturedStates.length}`);

  // 4) id tidak dikenal difilter, duplikat di-dedupe
  const r4 = await handlers['chatutama:send'](fakeEvent, { ids: [axiomId, 'id-ngawur', axiomId], message: 'dedupe ya' });
  await sleep(3000);
  const found4 = r4 && r4.turnId ? lastStateWithTurn(r4.turnId) : null;
  check('dedupe: 1 slot walau id dobel + ngawur', !!found4 && found4.turn.slots.length === 1 && found4.turn.slots[0].accountId === axiomId, found4 && JSON.stringify(found4.turn && found4.turn.slots.map((s) => s.accountId)));

  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
