'use strict';
/*
 * HaeMuse — Tes main-process: fitur auto-tidur dihapus total.
 * Memuat main.js ASLI di Node dengan modul 'electron' di-mock:
 * - Store lama dengan autoResleep:true dibersihkan.
 * - Membangunkan banyak slot (>4) tidak pernah menidurkan/evict slot lain.
 * - Broadcast ke akun yang ditidurkan manual -> auto-wake, kirim, TETAP BANGUN.
 * - Chat Utama ke akun yang ditidurkan manual -> auto-wake, kirim, TETAP BANGUN.
 * - Edit akun (account:update) tidak menidurkan slot.
 * - List sesi (sessions:list) membangunkan slot dan membiarkannya tetap bangun.
 * - Hanya account:unload (Tidur manual) yang menidurkan slot.
 *
 * Dijalankan: node scripts/test-no-autosleep-main.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-no-autosleep-'));

// Seed store lama yang masih punya setting auto-tidur aktif.
fs.writeFileSync(path.join(TMP, 'hae-store.json'), JSON.stringify({
  accounts: [],
  settings: {
    autoResleep: true,
    maxWarmViews: 1,
    idleReclaimMins: 5,
    warmPoolMigrated: true,
    pollSpeed: 'cepat',
  },
  apiChats: {},
}), 'utf8');

let latestState = null;
let viewCounter = 0;
const closedViews = [];

function makeFakeWC(viewId) {
  let closed = false;
  let sentMsg = null;
  let snapshotCalls = 0;
  return {
    send(channel, payload) {
      if (channel === 'state') latestState = JSON.parse(JSON.stringify(payload));
    },
    on() {},
    once() {},
    isLoading: () => false,
    isDestroyed: () => closed,
    close: () => { closed = true; closedViews.push(viewId); },
    loadURL: async () => {},
    reload() {},
    getURL: () => 'https://muse.ai/chat',
    isCrashed: () => false,
    setBackgroundThrottling() {},
    setWindowOpenHandler() {},
    executeJavaScript: async (script) => {
      const s = String(script || '');
      // broadcastScript (cek lebih dulu sebelum waitComposerScript)
      if (s.includes('const MSG =') && s.includes('inputSelectors')) {
        sentMsg = s;
        return { ok: true, step: 'terkirim' };
      }
      // waitComposerScript
      if (s.includes('const deadline = Date.now()') && s.includes('contenteditable')) {
        return { ok: true, tag: 'TEXTAREA' };
      }
      // listSessionsScript
      if (s.includes('const UI_WORDS') && s.includes('const titles = []')) {
        return ['Sesi 1', 'Sesi 2'];
      }
      // replySnapshotScript
      if (s.includes('const RELAXED =')) {
        snapshotCalls++;
        if (sentMsg) {
          return {
            blocks: [
              { role: 'assistant', text: 'Riwayat lama' },
              { role: 'user', text: '[Chat Utama HaeMuse] tes bangun' },
              { role: 'assistant', text: 'Halo, aku sudah bangun dan membalas!' },
            ],
            tail: 'Riwayat lama\n[Chat Utama HaeMuse] tes bangun\nHalo, aku sudah bangun dan membalas!',
            diag: { nBlocks: 3, tailLen: 82, root: 'main' },
          };
        }
        return {
          blocks: [{ role: 'assistant', text: 'Riwayat lama' }],
          tail: 'Riwayat lama',
          diag: { nBlocks: 1, tailLen: 12, root: 'main' },
        };
      }
      return { ok: true };
    },
  };
}

const mainWC = makeFakeWC('main');

class FakeView {
  constructor() {
    this.id = ++viewCounter;
    this.webContents = makeFakeWC(this.id);
  }
  setBounds() {}
  setVisible() {}
  setBackgroundColor() {}
}

class FakeWindow {
  constructor() { this.webContents = mainWC; }
  loadFile() {}
  on() {}
  getContentSize() { return [1380, 900]; }
  isDestroyed() { return false; }
  get contentView() { return { addChildView() {}, removeChildView() {} }; }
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
    getVersion: () => '0.4.4',
    whenReady: () => Promise.resolve(),
    on() {},
    quit() {},
  },
  BrowserWindow: FakeWindow,
  WebContentsView: FakeView,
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
const fakeEvent = { sender: { send: () => {}, isDestroyed: () => false } };

let passed = 0;
let failed = 0;
function check(name, cond, extra) {
  if (cond) { console.log(`ok - ${name}`); passed++; }
  else { console.error(`FAIL - ${name} — ${extra || ''}`); failed++; }
}

const getAcc = (id) => (latestState && latestState.accounts || []).find((a) => a.id === id);

async function main() {
  await sleep(100);

  // 1) Store lama dengan autoResleep:true dibersihkan.
  const initSettings = (await handlers['state:get']()).settings;
  check('store lama: autoResleep dihapus', !('autoResleep' in initSettings), JSON.stringify(initSettings));
  check('store lama: maxWarmViews dihapus', !('maxWarmViews' in initSettings), JSON.stringify(initSettings));
  check('store lama: idleReclaimMins dihapus', !('idleReclaimMins' in initSettings), JSON.stringify(initSettings));

  // 2) settings:set tidak bisa menghidupkan autoResleep lagi.
  const afterPatch = await handlers['settings:set']({}, { autoResleep: true, maxWarmViews: 1, idleReclaimMins: 5 });
  check('settings:set abaikan autoResleep/maxWarmViews/idleReclaimMins',
    !('autoResleep' in afterPatch) && !('maxWarmViews' in afterPatch) && !('idleReclaimMins' in afterPatch),
    JSON.stringify(afterPatch));

  // 3) Tambah 6 akun web & bangunkan semuanya -> tidak ada satu pun yang di-evict/ditidurkan!
  const ids = [];
  for (let i = 1; i <= 6; i++) {
    const res = await handlers['account:add']({}, { kind: 'web', provider: 'muse', name: `Akun ${i}` });
    assert.ok(res.ok);
    ids.push(res.account.id);
    await handlers['account:activate']({}, { id: res.account.id });
  }
  const allLoaded = ids.every((id) => getAcc(id) && getAcc(id).loaded === true);
  check('6 akun dibangunkan: semuanya tetap bangun (tidak ada LRU eviction)',
    allLoaded && closedViews.length === 0,
    `loaded=${ids.map((id) => getAcc(id)?.loaded)} closed=${closedViews.length}`);

  // 4) Edit akun non-aktif (account:update) tidak menidurkan slot.
  await handlers['account:update']({}, { id: ids[0], name: 'Akun 1 Renamed', proxy: '' });
  check('account:update akun non-aktif: tetap bangun',
    getAcc(ids[0]).loaded === true && closedViews.length === 0,
    `loaded=${getAcc(ids[0])?.loaded} closed=${closedViews.length}`);

  // 5) Tidurkan manual akun 0 & akun 1 lewat account:unload.
  await handlers['account:unload']({}, { id: ids[0] });
  await handlers['account:unload']({}, { id: ids[1] });
  check('account:unload manual: akun 0 & 1 benar-benar tidur',
    getAcc(ids[0]).loaded === false && !!getAcc(ids[0]).hibernation.hibernatedAt &&
    getAcc(ids[1]).loaded === false && !!getAcc(ids[1]).hibernation.hibernatedAt,
    JSON.stringify([getAcc(ids[0])?.loaded, getAcc(ids[1])?.loaded]));

  // 6) Broadcast ke akun 0 (yang sedang tidur) -> auto-wake, kirim, dan TETAP BANGUN!
  const closedBeforeBc = closedViews.length;
  const bcRes = await handlers['broadcast:run'](fakeEvent, {
    targets: [{ id: ids[0], session: 'active' }],
    message: 'halo broadcast ke akun tidur',
  });
  check('broadcast ke akun tidur: kirim sukses',
    Array.isArray(bcRes) && bcRes.length === 1 && bcRes[0].ok === true,
    JSON.stringify(bcRes));
  check('broadcast ke akun tidur: auto-wake & TETAP BANGUN setelah selesai',
    getAcc(ids[0]).loaded === true && getAcc(ids[0]).hibernation.hibernatedAt === null &&
    closedViews.length === closedBeforeBc,
    `loaded=${getAcc(ids[0])?.loaded} hib=${getAcc(ids[0])?.hibernation?.hibernatedAt} closedDiff=${closedViews.length - closedBeforeBc}`);

  // 7) Chat Utama ke akun 1 (yang sedang tidur) -> auto-wake, kirim, dan TETAP BANGUN!
  const closedBeforeCu = closedViews.length;
  const cuRes = await handlers['chatutama:send'](fakeEvent, {
    ids: [ids[1]],
    message: 'tes bangun',
  });
  check('chatutama ke akun tidur: handler ok', cuRes && cuRes.ok === true, JSON.stringify(cuRes));
  // Tunggu runChatUtamaSlot selesai (baseline settle + send + poll)
  const deadline = Date.now() + 12000;
  let cuDone = false;
  while (Date.now() < deadline) {
    const turn = (latestState.chatUtama.transcript || []).find((t) => t.id === cuRes.turnId);
    const slot = turn && turn.slots && turn.slots[0];
    if (slot && slot.status !== 'running') {
      cuDone = slot.status === 'done';
      break;
    }
    await sleep(250);
  }
  check('chatutama ke akun tidur: slot selesai & terima balasan', cuDone === true);
  check('chatutama ke akun tidur: auto-wake & TETAP BANGUN setelah selesai',
    getAcc(ids[1]).loaded === true && getAcc(ids[1]).hibernation.hibernatedAt === null &&
    closedViews.length === closedBeforeCu,
    `loaded=${getAcc(ids[1])?.loaded} hib=${getAcc(ids[1])?.hibernation?.hibernatedAt} closedDiff=${closedViews.length - closedBeforeCu}`);

  // 8) sessions:list ke akun tidur -> auto-wake & TETAP BANGUN!
  await handlers['account:unload']({}, { id: ids[2] });
  check('account:unload manual akun 2: tidur', getAcc(ids[2]).loaded === false);
  const closedBeforeSess = closedViews.length;
  const sessRes = await handlers['sessions:list']({}, { id: ids[2] });
  check('sessions:list ke akun tidur: berhasil & akun TETAP BANGUN',
    sessRes.ok === true && getAcc(ids[2]).loaded === true && closedViews.length === closedBeforeSess,
    JSON.stringify({ sessRes, loaded: getAcc(ids[2])?.loaded }));

  // 9) Semua 6 akun tetap bangun sekarang.
  check('semua 6 akun masih bangun bersamaan',
    ids.every((id) => getAcc(id) && getAcc(id).loaded === true),
    JSON.stringify(ids.map((id) => getAcc(id)?.loaded)));

  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(1);
});
