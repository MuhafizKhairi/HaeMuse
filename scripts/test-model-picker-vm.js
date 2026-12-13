'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk dropdown Model custom v0.4.4:
 * PENGGANTI <datalist> (bug: panah dropdown tidak bisa dipencet).
 * Akar masalah: Chromium memfilter opsi datalist berdasarkan teks yang
 * sudah terisi di input. Form dibuka dengan nilai "gpt-4o-mini", sedangkan
 * 10 model hasil Tes koneksi (bansos) tidak ada yang cocok -> panah diklik,
 * daftar kosong, kelihatan seperti panah mati. Dropdown custom selalu
 * menampilkan SEMUA model saat panah diklik; mengetik baru memfilter.
 * Mencakup: dialog "Colok API Sendiri" (field-api-model) + pemilih model
 * chat API 1-on-1 (api-model-picker).
 *
 * Memuat renderer/index.html + app.js ASLI di Electron, dengan window.hae
 * di-stub (pola scripts/test-sidebar-vm.js).
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-model-picker-vm.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, WebContentsView } = require('electron');

const ROOT = path.join(__dirname, '..');
const RENDERER = path.join(ROOT, 'renderer');

const MODELS = ['claude-opus-5.5', 'claude-fable-5.2', 'gpt-6.3-astra', 'gpt-6.2-sol', 'gemini-4-carbon', 'deepseek-v4.1-flash-1017', 'qwen4-max', 'glm-5.4', 'kimi-k3.1-pro', 'minimax-m4'];

const STUB = `<script>
window.__HAE_TEST__ = {
  calls: [],
  models: ${JSON.stringify(MODELS)},
  state: {
    accounts: [
      { id: 'muse-web', name: 'Muse Web', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, active: true, needsYou: false, quota: { pct: 86, fiveHourPct: 86, weeklyPct: 86, seenAt: Date.now() }, usage: {} },
      { id: 'bansos-api', name: 'Bansos API', kind: 'api', provider: '', avatar: '', model: 'gpt-6.3-astra', loginState: 'ok', loaded: false, ready: false, sending: false, active: false, needsYou: false, quota: {}, usage: {}, cachedModels: ${JSON.stringify(MODELS)} },
    ],
    activeId: 'muse-web', chatUtamaOpen: false, dashboardOpen: false,
    settings: { theme: 'dark', themeId: 'neo', themeEnabled: true, animPaused: false, animIntensity: 1, veilOpacity: 0.84, ambientEffect: 'auto', edgeEffect: 'auto', studioOverrides: {}, wallpaper: null, language: 'id', pollSpeed: 'cepat', autoResleep: false, chatPrefix: true, pixelCompanion: true, followModelAccent: true, motionLevel: 'standard', logoOffset: {}, autoApprove: { uploadLink: false, driveStorage: false, sendMessage: false, payment: false, deleteData: false, password: false, otp: false } },
    profile: { name: 'Hafiz', avatar: '' }, version: '0.4.4',
    todayApiCostUsd: 0, todayApiTokens: 0,
    monitor: { sessionsThisWeek: 2, totalSessions: 90, totalMessages: 0, totalOpened: 90, loggedInCount: 2, totalAccounts: 2, warmTabs: 2, sleepingTabs: 0, totalTokens: 0, activeDays: 0, favoriteModel: '-', novelComparison: '', series7: [], heatmap30: [], perAccount: {} },
    automations: [], pendingHandoffs: {},
    chatUtama: { recipients: [], transcript: [] },
  },
  _onState: null,
  snap() { return JSON.parse(JSON.stringify(this.state)); },
  emitState() { if (this._onState) this._onState(this.snap()); },
};
(function () {
  const T = window.__HAE_TEST__;
  const noop = async () => true;
  const noArr = async () => [];
  window.hae = {
    getState: () => Promise.resolve(T.snap()),
    setSettings: async (p) => { Object.assign(T.state.settings, p || {}); return true; },
    setProfile: noop, setView: noop, setOverlay: noop,
    addAccount: async (p) => { T.calls.push({ method: 'addAccount', params: p }); return { ok: true, id: 'new-api' }; },
    updateAccount: async (p) => { T.calls.push({ method: 'updateAccount', params: p }); return { ok: true }; },
    removeAccount: noop,
    activateAccount: async (id) => { T.calls.push({ method: 'activateAccount', id }); T.state.activeId = id; for (const a of T.state.accounts) a.active = (a.id === id); T.emitState(); return true; },
    reorderAccounts: noop, unloadAccount: noop, wakeAccount: noop, resetAccount: noop,
    reloadAccount: noop, homeAccount: noop, confirmWebLogin: noop, refreshWebQuota: noop,
    refreshAllQuotas: noop, setPersona: noop, ackNeedsYou: noop,
    listSessions: noArr, broadcast: async () => [],
    testApiConnection: async () => ({ ok: true, message: 'Koneksi OK \\u00b7 10 model ditemukan', models: T.models.slice() }),
    pickProjectDir: async () => ({ ok: false, canceled: true }),
    clearProjectDir: noop, listProjectFiles: noArr,
    setApiModel: async (id, model) => { T.calls.push({ method: 'setApiModel', id, model }); return true; },
    setReasoningEffort: noop,
    apiChatGet: noArr, apiChatSend: noop, apiChatStop: noop, apiChatRetry: noop, apiChatClear: noop,
    hotSwapAccount: async () => ({ ok: true }), clearHandoff: noop,
    addAutomation: noop, updateAutomation: noop, toggleAutomation: noop, removeAutomation: noop, runAutomationNow: noop,
    exportBackup: noop, importBackup: noop, pickWallpaper: noop, clearWallpaper: noop,
    chatUtamaRecipients: noop, chatUtamaSend: async () => ({ ok: false }),
    chatUtamaStopSlot: noop, chatUtamaRetrySlot: async () => ({ ok: true }),
    chatUtamaClear: noop,
    onState: (cb) => { T._onState = cb; },
    onChatUtamaSlot: () => {}, onApiChatProgress: () => {},
    onBroadcastProgress: () => {}, onChatUtamaProgress: () => {},
  };
})();
</script>`;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const indexHtml = fs.readFileSync(path.join(RENDERER, 'index.html'), 'utf8')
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
  let view;
  try {
    const win = new BrowserWindow({ width: 1100, height: 800, show: false });
    view = new WebContentsView({ webPreferences: { partition: 'test-model-picker-vm', contextIsolation: true, nodeIntegration: false, sandbox: true } });
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 1100, height: 800 });
    await view.webContents.loadURL(base + '/index.html');
    await sleep(1200);
    const js = async (expr) => view.webContents.executeJavaScript(expr, true);
    const click = async (id) => js(`document.getElementById('${id}').click(); true`);

    // ---------- 0. datalist sudah tidak ada ----------
    let p = await js(`(() => ({
      datalists: document.querySelectorAll('datalist').length,
      formListAttr: document.getElementById('field-api-model').getAttribute('list'),
      headListAttr: document.getElementById('api-model-picker').getAttribute('list'),
      formArrow: !!document.getElementById('btn-api-model-arrow'),
      headArrow: !!document.getElementById('btn-api-model-head-arrow'),
      formPicker: !!document.getElementById('api-form-model-picker'),
      headPicker: !!document.getElementById('api-active-model-picker'),
    }))()`);
    check('datalist: tidak ada elemen <datalist> lagi', p.datalists === 0, JSON.stringify(p));
    check('datalist: input form tidak punya atribut list', p.formListAttr === null, JSON.stringify(p));
    check('datalist: input chat-head tidak punya atribut list', p.headListAttr === null, JSON.stringify(p));
    check('dropdown: tombol panah form + chat-head ada', p.formArrow && p.headArrow, JSON.stringify(p));
    check('dropdown: popup form + chat-head ada', p.formPicker && p.headPicker, JSON.stringify(p));

    // ---------- 1. Dialog "Colok API Sendiri": Tes koneksi -> panah -> pilih ----------
    await js(`openAccountModal(null); showAccountStep('api'); true`);
    await sleep(200);
    p = await js(`(() => ({
      modalOpen: !document.getElementById('modal-account').classList.contains('hidden'),
      modelVal: document.getElementById('field-api-model').value,
    }))()`);
    check('form: modal API terbuka, model terisi default gpt-4o-mini', p.modalOpen && p.modelVal === 'gpt-4o-mini', JSON.stringify(p));

    await click('btn-api-test');
    await sleep(400);
    p = await js(`(() => ({
      status: document.getElementById('api-test-status').textContent,
      models: apiFormModels.length,
    }))()`);
    check('form: Tes koneksi OK, 10 model ditemukan', /10 model/.test(p.status) && p.models === 10, JSON.stringify(p));

    // Skenario bug Hafiz: nilai input "gpt-4o-mini" TIDAK cocok dengan 10
    // model bansos — panah tetap harus menampilkan semua 10 model.
    await click('btn-api-model-arrow');
    await sleep(550);
    p = await js(`(() => {
      const pk = document.getElementById('api-form-model-picker');
      const items = [...pk.querySelectorAll('.model-pick-item')].map((b) => b.dataset.model);
      const r = pk.getBoundingClientRect();
      const m = document.querySelector('.modal').getBoundingClientRect();
      return { visible: !pk.classList.contains('hidden'), count: items.length, items, rect: { x: r.x, y: r.y, w: r.width, h: r.height }, modalBottom: m.bottom };
    })()`);
    check('form: panah diklik dengan nilai gpt-4o-mini -> popup tampil 10 model', p.visible && p.count === 10, JSON.stringify(p));
    check('form: popup muat di dalam modal (tidak terpotong)', p.rect.y + p.rect.h <= p.modalBottom + 1 && p.rect.w > 100, JSON.stringify({ bottom: p.rect.y + p.rect.h, modalBottom: p.modalBottom }));

    // BUG 13 Des 07:47 WIB "dropdown ketimpa": background lama var(--surface)
    // tidak pernah didefinisikan -> picker transparan, daftar model menimpa
    // field Folder + tombol bawah (teks bertumpuk). Background harus opak.
    p = await js(`(() => {
      const pk = document.getElementById('api-form-model-picker');
      const bg = getComputedStyle(pk).backgroundColor;
      const m = bg.match(/rgba?\\(([^)]+)\\)/);
      const parts = m ? m[1].split(',').map((s) => parseFloat(s)) : [];
      const alpha = parts.length === 4 ? parts[3] : 1;
      const r = pk.getBoundingClientRect();
      const el = document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(20, r.height / 2));
      return { bg, alpha, hitInside: !!(el && pk.contains(el)) };
    })()`);
    check('form: background dropdown OPAK (alpha 1) — tidak tembus ke field bawah', p.alpha === 1, JSON.stringify(p));
    check('form: titik tengah dropdown mengenai picker sendiri (bukan field di bawahnya)', p.hitInside === true, JSON.stringify(p));

    // Pilih model ke-7 (qwen4-max) dari daftar.
    await js(`[...document.querySelectorAll('#api-form-model-picker .model-pick-item')].find((b) => b.dataset.model === 'qwen4-max').click(); true`);
    await sleep(150);
    p = await js(`(() => ({
      val: document.getElementById('field-api-model').value,
      hidden: document.getElementById('api-form-model-picker').classList.contains('hidden'),
    }))()`);
    check('form: klik qwen4-max -> input berubah, popup menutup', p.val === 'qwen4-max' && p.hidden, JSON.stringify(p));

    // Filter dengan mengetik "deep" -> hanya deepseek.
    await js(`(() => { const i = document.getElementById('field-api-model'); i.value = 'deep'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(150);
    p = await js(`(() => {
      const pk = document.getElementById('api-form-model-picker');
      return { visible: !pk.classList.contains('hidden'), items: [...pk.querySelectorAll('.model-pick-item')].map((b) => b.dataset.model) };
    })()`);
    check('form: ketik "deep" -> popup filter hanya deepseek', p.visible && p.items.length === 1 && p.items[0] === 'deepseek-v4.1-flash-1017', JSON.stringify(p));

    // Kosongkan ketikan -> semua 10 muncul lagi.
    await js(`(() => { const i = document.getElementById('field-api-model'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(150);
    p = await js(`document.querySelectorAll('#api-form-model-picker .model-pick-item').length`);
    check('form: ketikan dihapus -> 10 model muncul lagi', p === 10, String(p));

    // Daftar kosong -> panah menampilkan petunjuk, bukan daftar kosong misterius.
    // (Tutup dulu popup yang masih terbuka dari langkah filter, baru buka lagi.)
    await js(`document.getElementById('btn-api-model-arrow').click(); true`);
    await sleep(150);
    await js(`populateApiFormDatalist([]); document.getElementById('btn-api-model-arrow').click(); true`);
    await sleep(550);
    p = await js(`(() => {
      const pk = document.getElementById('api-form-model-picker');
      return { visible: !pk.classList.contains('hidden'), hint: (pk.querySelector('.model-pick-empty') || {}).textContent || '', items: pk.querySelectorAll('.model-pick-item').length };
    })()`);
    check('form: 0 model -> popup tampil petunjuk "Tes koneksi dulu"', p.visible && /Tes koneksi/.test(p.hint) && p.items === 0, JSON.stringify(p));
    await js(`document.getElementById('btn-api-model-arrow').click(); true`); // tutup lagi
    await sleep(100);

    // Simpan akun dengan model pilihan (kimi-k3.1-pro).
    await js(`populateApiFormDatalist(window.__HAE_TEST__.models.slice()); true`);
    await js(`(() => {
      document.getElementById('field-api-name').value = 'Bansos Test';
      document.getElementById('field-api-url').value = 'https://bansos.gratis/v1';
      document.getElementById('field-api-key').value = 'sk-test-dummy';
      document.getElementById('field-api-model').value = 'kimi-k3.1-pro';
      return true;
    })()`);
    // Form: tunggu simpan selesai total (closeModal animasi + activate
    // akun baru) sebelum mengaktifkan akun lain — kalau tidak, activate
    // akun baru yang tertunda akan menimpa activeId setelahnya.
    await click('btn-api-save');
    await sleep(900);
    p = await js(`window.__HAE_TEST__.calls.filter((c) => c.method === 'addAccount')`);
    check('form: Simpan akun -> addAccount dipanggil dengan model kimi-k3.1-pro', p.length === 1 && p[0].params.model === 'kimi-k3.1-pro' && p[0].params.kind === 'api', JSON.stringify(p));

    // ---------- 2. Pemilih model chat API 1-on-1 ----------
    // "Pakai" butuh akun API yang aktif (applyActiveApiModel membaca
    // state.activeId) — aktifkan dulu akun Bansos.
    await js(`activate('bansos-api'); true`);
    await sleep(400);
    p = await js(`(() => ({
      val: document.getElementById('api-model-picker').value,
      cached: apiActiveModels.length,
    }))()`);
    check('head: panel API tampil, model gpt-6.3-astra, 10 model cached', p.val === 'gpt-6.3-astra' && p.cached === 10, JSON.stringify(p));

    await click('btn-api-model-head-arrow');
    await sleep(200);
    p = await js(`(() => {
      const pk = document.getElementById('api-active-model-picker');
      return { visible: !pk.classList.contains('hidden'), count: pk.querySelectorAll('.model-pick-item').length };
    })()`);
    check('head: panah diklik -> popup tampil 10 model', p.visible && p.count === 10, JSON.stringify(p));

    await js(`[...document.querySelectorAll('#api-active-model-picker .model-pick-item')].find((b) => b.dataset.model === 'gemini-4-carbon').click(); true`);
    await sleep(150);
    p = await js(`(() => ({
      val: document.getElementById('api-model-picker').value,
      hidden: document.getElementById('api-active-model-picker').classList.contains('hidden'),
    }))()`);
    check('head: klik gemini-4-carbon -> input berubah, popup menutup', p.val === 'gemini-4-carbon' && p.hidden, JSON.stringify(p));

    // Tombol "Pakai" menerapkan model yang dipilih. Pastikan dulu akun API
    // yang aktif (aktivasi bisa tertimpa race dari alur simpan akun baru).
    await js(`activate('bansos-api'); true`);
    await sleep(300);
    await click('btn-api-model-apply');
    await sleep(200);
    p = await js(`window.__HAE_TEST__.calls.filter((c) => c.method === 'setApiModel')`);
    check('head: Pakai -> setApiModel dipanggil dengan gemini-4-carbon', p.length >= 1 && p[p.length - 1].model === 'gemini-4-carbon', JSON.stringify(p));

    // Esc menutup popup.
    await click('btn-api-model-head-arrow');
    await sleep(150);
    await js(`document.getElementById('api-model-picker').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
    await sleep(150);
    p = await js(`document.getElementById('api-active-model-picker').classList.contains('hidden')`);
    check('head: Esc menutup popup', p === true, String(p));

    console.log(`\nMODEL-PICKER: ${passed} lolos, ${failed} gagal`);
  } catch (e) {
    console.error('FATAL', e);
    failed++;
  } finally {
    try { if (view) view.webContents.destroy(); } catch (_) {}
    server.close();
    app.quit();
  }
  process.exit(failed ? 1 : 0);
}

app.whenReady().then(main);
