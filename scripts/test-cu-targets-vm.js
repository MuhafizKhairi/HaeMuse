'use strict';
/*
 * HaeMuse — Tes repro VM untuk bug target Chat Utama v0.4.3:
 * "slot balasan TIDAK muncul kalau cuma 1 akun dicentang; baru muncul
 * kalau SEMUA akun dicentang" (laporan Hafiz 12 Des 23:10 WIB).
 *
 * Memuat renderer/index.html + app.js ASLI di Electron, dengan window.hae
 * di-stub. Stub chatUtamaSend meniru main.js chatutama:send secara setia
 * (dedupe ids, turn.slots = satu slot per id target, pushState, lalu
 * emit chatutama:slot per slot) — jadi yang diuji di sini adalah jalur
 * RENDERER: checkbox -> resolveCuTargets -> kirim -> render slot.
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-cu-targets-vm.js
 *
 * Tambahan v0.4.3 (tes 5): update slot yang datang SEBELUM state turn-nya
 * (simulasi IPC tidak berurutan / state push telat) — dulu update itu
 * dibuang diam-diam di onChatUtamaSlot dan slot tidak pernah muncul.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { app, BrowserWindow, WebContentsView } = require('electron');

const ROOT = path.join(__dirname, '..');
const RENDERER = path.join(ROOT, 'renderer');

const STUB = `<script>
window.__HAE_TEST__ = {
  calls: [],
  state: {
    accounts: [
      { id: 'ceo', name: 'Muse Ceo', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, active: false, needsYou: false, quota: {}, usage: {} },
      { id: 'axiom', name: 'Axiom', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, active: false, needsYou: false, quota: {}, usage: {} },
    ],
    activeId: null, chatUtamaOpen: true, dashboardOpen: false,
    settings: { theme: 'dark', themeId: 'neo', themeEnabled: true, animPaused: false, animIntensity: 1, veilOpacity: 0.84, ambientEffect: 'auto', edgeEffect: 'auto', studioOverrides: {}, wallpaper: null, language: 'id', pollSpeed: 'cepat', autoResleep: true, chatPrefix: true, pixelCompanion: true, followModelAccent: true, motionLevel: 'standard', logoOffset: {}, autoApprove: { uploadLink: false, driveStorage: false, sendMessage: false, payment: false, deleteData: false, password: false, otp: false } },
    profile: { name: 'Hafiz', avatar: '' }, version: '0.4.3',
    todayApiCostUsd: 0, todayApiTokens: 0,
    monitor: { sessionsThisWeek: 0, totalSessions: 0, totalMessages: 0, totalOpened: 0, loggedInCount: 2, totalAccounts: 2, warmTabs: 0, sleepingTabs: 0, totalTokens: 0, activeDays: 0, favoriteModel: '-', novelComparison: '', series7: [], heatmap30: [], perAccount: {} },
    automations: [], pendingHandoffs: {},
    chatUtama: { recipients: ['ceo', 'axiom'], transcript: [] },
  },
  _onState: null, _onSlot: null, _turnSeq: 0,
  snap() { return JSON.parse(JSON.stringify(this.state)); },
  emitState() { if (this._onState) this._onState(this.snap()); },
  emitSlot(p) { if (this._onSlot) this._onSlot(JSON.parse(JSON.stringify(p))); },
  // Tiruan chatutama:send TANPA emitState — simulasi update slot yang
  // datang sebelum state turn-nya sampai ke renderer.
  sendSlotBeforeState(ids, message) {
    const T = this;
    const seen = new Set(); const targets = [];
    for (const id of (ids || [])) {
      if (!seen.has(id) && T.state.accounts.find((a) => a.id === id)) { seen.add(id); targets.push(id); }
    }
    const text = (message || '').trim();
    if (!targets.length || !text) return null;
    T._turnSeq += 1;
    const turnId = 'turn-' + T._turnSeq;
    const turn = {
      id: turnId, from: 'me', name: T.state.profile.name || 'Aku', text,
      ts: Date.now(), to: targets.map((id) => T.state.accounts.find((a) => a.id === id).name),
      slots: targets.map((id) => {
        const acc = T.state.accounts.find((a) => a.id === id);
        return { slotId: 'slot-' + turnId + '-' + id, turnId, accountId: id, accountName: acc.name,
          kind: acc.kind, provider: acc.provider, model: '', status: 'running', stage: 'open',
          text: '', elapsed: 0, inTokens: 0, outTokens: 0, costUsd: 0, seen: '', files: [],
          rejectedFiles: [], error: '', nonStream: false };
      }),
    };
    T.state.chatUtama.transcript.push(turn);
    // SENGAJA tidak emitState — update slot mendahului state.
    setTimeout(() => {
      for (const s of turn.slots) {
        s.status = 'done'; s.text = 'Balasan dari ' + s.accountName; s.elapsed = 1;
        T.emitSlot({ turnId, slot: s });
      }
    }, 60);
    return turnId;
  },
};
(function () {
  const T = window.__HAE_TEST__;
  const noop = async () => true;
  const noArr = async () => [];
  window.hae = {
    getState: () => Promise.resolve(T.snap()),
    setSettings: async (p) => { Object.assign(T.state.settings, p || {}); return true; },
    setProfile: noop, setView: noop, setOverlay: noop,
    addAccount: noop, updateAccount: noop, removeAccount: noop, reorderAccounts: noop,
    activateAccount: noop, unloadAccount: noop, wakeAccount: noop, resetAccount: noop,
    reloadAccount: noop, homeAccount: noop, confirmWebLogin: noop, refreshWebQuota: noop,
    refreshAllQuotas: noop, setPersona: noop, ackNeedsYou: noop,
    listSessions: noArr, broadcast: async () => [],
    testApiConnection: async () => ({ ok: true }), pickProjectDir: async () => ({ ok: false, canceled: true }),
    clearProjectDir: noop, listProjectFiles: noArr, setApiModel: noop, setReasoningEffort: noop,
    apiChatGet: noArr, apiChatSend: noop, apiChatStop: noop, apiChatRetry: noop, apiChatClear: noop,
    hotSwapAccount: async () => ({ ok: true }), clearHandoff: noop,
    addAutomation: noop, updateAutomation: noop, toggleAutomation: noop, removeAutomation: noop, runAutomationNow: noop,
    exportBackup: noop, importBackup: noop, pickWallpaper: noop, clearWallpaper: noop,
    chatUtamaRecipients: async (ids) => {
      T.calls.push({ method: 'chatUtamaRecipients', ids: (ids || []).slice() });
      T.state.chatUtama.recipients = (ids || []).slice();
      T.emitState();
      return T.state.chatUtama.recipients;
    },
    // Tiruan setia main.js ipcMain.handle('chatutama:send')
    chatUtamaSend: async (ids, message) => {
      T.calls.push({ method: 'chatUtamaSend', ids: (ids || []).slice(), message });
      const seen = new Set(); const targets = [];
      for (const id of (ids || [])) {
        if (!seen.has(id) && T.state.accounts.find((a) => a.id === id)) { seen.add(id); targets.push(id); }
      }
      const text = (message || '').trim();
      if (!targets.length || !text) return { ok: false };
      T._turnSeq += 1;
      const turnId = 'turn-' + T._turnSeq;
      const turn = {
        id: turnId, from: 'me', name: T.state.profile.name || 'Aku', text,
        ts: Date.now(), to: targets.map((id) => T.state.accounts.find((a) => a.id === id).name),
        slots: targets.map((id) => {
          const acc = T.state.accounts.find((a) => a.id === id);
          return { slotId: 'slot-' + turnId + '-' + id, turnId, accountId: id, accountName: acc.name,
            kind: acc.kind, provider: acc.provider, model: '', status: 'running', stage: 'open',
            text: '', elapsed: 0, inTokens: 0, outTokens: 0, costUsd: 0, seen: '', files: [],
            rejectedFiles: [], error: '', nonStream: false };
        }),
      };
      T.state.chatUtama.transcript.push(turn);
      T.emitState();
      setTimeout(() => {
        for (const s of turn.slots) {
          s.status = 'done'; s.text = 'Balasan dari ' + s.accountName; s.elapsed = 1;
          T.emitSlot({ turnId, slot: s });
        }
        T.emitState();
      }, 60);
      return { ok: true, turnId };
    },
    chatUtamaStopSlot: noop, chatUtamaRetrySlot: async () => ({ ok: true }),
    chatUtamaClear: async () => { T.state.chatUtama.transcript = []; T.emitState(); return true; },
    onState: (cb) => { T._onState = cb; },
    onChatUtamaSlot: (cb) => { T._onSlot = cb; },
    onApiChatProgress: () => {}, onBroadcastProgress: () => {}, onChatUtamaProgress: () => {},
  };
})();
</script>`;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const indexHtml = fs.readFileSync(path.join(RENDERER, 'index.html'), 'utf8')
    // CSP halaman asli memblokir <script> inline — untuk harness ini saja
    // CSP dicopot dan stub disisipkan sebelum app.js.
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
    .replace('<script src="app.js"></script>', `${STUB}<script src="app.js"></script>`);
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    if (urlPath === '/' || urlPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(indexHtml); return;
    }
    const file = path.join(RENDERER, urlPath);
    if (!file.startsWith(RENDERER) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404); res.end('nf'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  let passed = 0; let failed = 0;
  const check = (name, cond, extra) => {
    if (cond) { console.log(`ok - ${name}`); passed++; }
    else { console.error(`FAIL - ${name} — ${extra || ''}`); failed++; }
  };
  const js = async (expr) => view.webContents.executeJavaScript(expr, true);

  let view;
  try {
    const win = new BrowserWindow({ width: 1100, height: 800, show: false });
    view = new WebContentsView({ webPreferences: { partition: 'test-cu-targets', contextIsolation: true, nodeIntegration: false, sandbox: true } });
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 1100, height: 800 });
    await view.webContents.loadURL(base + '/index.html');
    await sleep(1200);

    const probe = async () => js(`(() => {
      const recips = [...document.querySelectorAll('.cu-recipient')].map((c) => ({ id: c.value, checked: c.checked }));
      const turns = [...document.querySelectorAll('.cu-turn')].map((t) => ({
        slots: [...t.querySelectorAll('.cu-slot')].map((s) => s.textContent.replace(/\\s+/g, ' ').trim().slice(0, 80)),
      }));
      const sends = window.__HAE_TEST__.calls.filter((c) => c.method === 'chatUtamaSend');
      const toasts = [...document.querySelectorAll('.toast')].map((t) => t.textContent);
      return { recips, turns, sends, toasts, estimate: (document.getElementById('cu-estimate') || {}).textContent || '' };
    })()`);

    // Polling sampai kondisi terpenuhi (timer page hidden bisa ke-throttle).
    const waitFor = async (fn, timeoutMs = 8000) => {
      const start = Date.now();
      for (;;) {
        const pp = await probe();
        if (fn(pp)) return pp;
        if (Date.now() - start > timeoutMs) return pp;
        await sleep(250);
      }
    };
    // Uncheck satu akun dengan query ulang (klik node lama yang sudah diganti
    // renderChatUtama tidak berpengaruh — itu jebakan harness, bukan bug app).
    const uncheckOne = async (id) => {
      await js(`(() => { const c = [...document.querySelectorAll('.cu-recipient')].find((x) => x.value === '${id}'); if (c && c.checked) c.click(); })()`);
      await sleep(400);
    };

    // 0) Sanity: 2 akun, keduanya dicentang (awal = kondisi screenshot)
    let p = await probe();
    check('awal: 2 checkbox target tampil', p.recips.length === 2, JSON.stringify(p.recips));
    check('awal: keduanya dicentang', p.recips.every((r) => r.checked), JSON.stringify(p.recips));

    // 1) REGRESI UTAMA: cuma Axiom dicentang -> kirim -> 1 slot Axiom saja
    await uncheckOne('ceo');
    p = await probe();
    check('uncheck Ceo: hanya Axiom yang dicentang', p.recips.length === 2 && p.recips.find((r) => r.id === 'axiom').checked && !p.recips.find((r) => r.id === 'ceo').checked, JSON.stringify(p.recips));
    await js(`(() => { const i = document.getElementById('cu-input'); i.value = 'halo axiom, kerja ya'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); })()`);
    p = await waitFor((pp) => pp.turns.length === 1 && pp.turns[0].slots.length === 1 && pp.turns[0].slots[0].includes('Balasan dari Axiom'));
    check('1 dicentang: chatUtamaSend dipanggil dgn [axiom] saja', p.sends.length === 1 && JSON.stringify(p.sends[0].ids) === '["axiom"]', JSON.stringify(p.sends));
    check('1 dicentang: tepat 1 turn tampil', p.turns.length === 1, JSON.stringify(p.turns));
    check('1 dicentang: tepat 1 slot tampil', p.turns.length === 1 && p.turns[0].slots.length === 1, JSON.stringify(p.turns));
    check('1 dicentang: slot itu milik Axiom (bukan Ceo)', p.turns.length === 1 && p.turns[0].slots.length === 1 && p.turns[0].slots[0].includes('Axiom') && !p.turns[0].slots[0].includes('Ceo'), JSON.stringify(p.turns));

    // 2) Keduanya dicentang -> kirim -> 2 slot
    await js(`(() => { const c = [...document.querySelectorAll('.cu-recipient')].find((x) => x.value === 'ceo'); c.click(); })()`);
    await sleep(400);
    await js(`(() => { const i = document.getElementById('cu-input'); i.value = 'halo semuanya'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); })()`);
    p = await waitFor((pp) => pp.turns.length === 2 && pp.turns[1].slots.length === 2 && pp.turns[1].slots.every((s) => s.includes('Balasan dari')));
    check('2 dicentang: chatUtamaSend dipanggil dgn [ceo, axiom]', p.sends.length === 2 && p.sends[1].ids.length === 2, JSON.stringify(p.sends));
    check('2 dicentang: turn ke-2 punya 2 slot', p.turns.length === 2 && p.turns[1].slots.length === 2, JSON.stringify(p.turns));

    // 3) 0 dicentang -> kirim ditolak (default behavior tidak berubah)
    await uncheckOne('ceo');
    await uncheckOne('axiom');
    p = await probe();
    check('0 dicentang: tidak ada yang dicentang', p.recips.every((r) => !r.checked), JSON.stringify(p.recips));
    const sendsBefore = p.sends.length;
    await js(`(() => { const i = document.getElementById('cu-input'); i.value = 'ini tidak boleh terkirim'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); })()`);
    await sleep(600);
    p = await probe();
    check('0 dicentang: tidak ada pengiriman baru', p.sends.length === sendsBefore, `before=${sendsBefore} after=${p.sends.length}`);
    check('0 dicentang: toast minta centang/mention', p.toasts.some((t) => /Centang|@nama/i.test(t)), JSON.stringify(p.toasts));

    // 4) @mention 1 akun (tanpa centang) -> slot akun itu saja
    await js(`(() => { const i = document.getElementById('cu-input'); i.value = '@Axiom tolong cek ini'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); })()`);
    p = await waitFor((pp) => pp.turns.length === 3 && pp.turns[2].slots.length === 1 && pp.turns[2].slots[0].includes('Balasan dari Axiom'));
    const lastSend = p.sends[p.sends.length - 1];
    check('@mention 1 akun: chatUtamaSend dipanggil dgn [axiom] saja', lastSend && JSON.stringify(lastSend.ids) === '["axiom"]', JSON.stringify(lastSend));
    check('@mention 1 akun: turn terakhir punya 1 slot Axiom', p.turns.length === 3 && p.turns[2].slots.length === 1 && p.turns[2].slots[0].includes('Axiom'), JSON.stringify(p.turns));

    // 5) REGRESI v0.4.3: update slot datang SEBELUM state turn-nya -> slot
    // tetap muncul (recovery via getState), bukan hilang diam-diam.
    await js(`window.__HAE_TEST__.sendSlotBeforeState(['axiom'], 'slot duluan, state belakangan')`);
    p = await waitFor((pp) => pp.turns.length === 4 && pp.turns[3].slots.length === 1 && pp.turns[3].slots[0].includes('Balasan dari Axiom'));
    check('slot-before-state: turn ke-4 tampil', p.turns.length === 4, JSON.stringify(p.turns));
    check('slot-before-state: 1 slot Axiom tampil + balasan terbaca', p.turns.length === 4 && p.turns[3].slots.length === 1 && p.turns[3].slots[0].includes('Balasan dari Axiom'), JSON.stringify(p.turns));
  } finally {
    server.close();
  }
  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  if (failed) process.exitCode = 1;
  app.quit();
}

app.whenReady().then(main).catch((e) => { console.error(e); process.exitCode = 1; app.quit(); });
