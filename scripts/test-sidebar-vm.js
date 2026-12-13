'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk adopsi sidebar v0.4.3:
 * A1 logo provider resmi di tile (TL.detectProviderLogo; fallback bolt/
 *    monogram kalau tak dikenal),
 * A2 mini quota bar per baris akun (pola muse-switcher / Stacking),
 * A3 tombol ⚡ Best Quota (pola muse-switcher + Stacking),
 * A4 drag reorder dengan garis sisip berbasis setengah baris.
 *
 * Memuat renderer/index.html + app.js ASLI di Electron, dengan window.hae
 * di-stub (pola scripts/test-cu-targets-vm.js).
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-sidebar-vm.js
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
      // Web muse: terpakai 86% (sisa 14%).
      { id: 'muse-web', name: 'Muse Web', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, active: false, needsYou: false, quota: { pct: 86, fiveHourPct: 86, weeklyPct: 86, seenAt: Date.now() }, usage: {} },
      // Web claude: terpakai 20% (sisa 80%) -> pemenang Best Quota.
      { id: 'claude-web', name: 'Claude Web', kind: 'web', provider: 'claude', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, active: false, needsYou: false, quota: { pct: 20, fiveHourPct: 20, weeklyPct: 20, seenAt: Date.now() }, usage: {} },
      // API gpt-4o-mini: 250rb tok hari ini (5h 100%), 1,5jt tok total (mingguan 100%) -> sisa 0%.
      { id: 'gpt-api', name: 'GPT API', kind: 'api', provider: '', avatar: '', model: 'gpt-4o-mini', loginState: 'ok', loaded: false, ready: false, sending: false, active: false, needsYou: false, quota: {}, usage: { todayDate: (function () { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })(), todayInTokens: 250000, todayOutTokens: 0, todayCostUsd: 0, totalCostUsd: 0, totalInTokens: 1500000, totalOutTokens: 0 } },
      // API model tak dikenal: terpakai 50% (sisa 50%) -> tile fallback bolt.
      { id: 'mock-api', name: 'Mock API', kind: 'api', provider: '', avatar: '', model: 'mock-model', loginState: 'ok', loaded: false, ready: false, sending: false, active: false, needsYou: false, quota: {}, usage: { todayDate: (function () { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })(), todayInTokens: 100000, todayOutTokens: 25000, todayCostUsd: 0, totalCostUsd: 0, totalInTokens: 750000, totalOutTokens: 0 } },
      // Web kuota tak terbaca + quotaNote PANJANG (bug 13 Des 06:14 WIB:
      // note panjang bikin tombol kuota 309px, nama akun jadi 0px, sidebar
      // cuma tulis "WEB"). Nama harus tetap tampil.
      { id: 'long-note-web', name: 'Muse Longnote', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, active: false, needsYou: false, quota: { quotaNote: 'halaman slot belum terbaca — cek login / koneksi lalu segarkan lagi' }, usage: {} },
    ],
    activeId: null, chatUtamaOpen: false, dashboardOpen: false,
    settings: { theme: 'dark', themeId: 'neo', themeEnabled: true, animPaused: false, animIntensity: 1, veilOpacity: 0.84, ambientEffect: 'auto', edgeEffect: 'auto', studioOverrides: {}, wallpaper: null, language: 'id', pollSpeed: 'cepat', autoResleep: true, chatPrefix: true, pixelCompanion: true, followModelAccent: true, motionLevel: 'standard', logoOffset: {}, autoApprove: { uploadLink: false, driveStorage: false, sendMessage: false, payment: false, deleteData: false, password: false, otp: false } },
    profile: { name: 'Hafiz', avatar: '' }, version: '0.4.3',
    todayApiCostUsd: 0, todayApiTokens: 0,
    monitor: { sessionsThisWeek: 0, totalSessions: 0, totalMessages: 0, totalOpened: 0, loggedInCount: 2, totalAccounts: 5, warmTabs: 0, sleepingTabs: 0, totalTokens: 0, activeDays: 0, favoriteModel: '-', novelComparison: '', series7: [], heatmap30: [], perAccount: {} },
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
    addAccount: noop, updateAccount: noop, removeAccount: noop,
    activateAccount: async (id) => {
      T.calls.push({ method: 'activateAccount', id });
      T.state.activeId = id;
      for (const a of T.state.accounts) a.active = (a.id === id);
      T.emitState();
      return true;
    },
    reorderAccounts: async (ids) => {
      T.calls.push({ method: 'reorderAccounts', ids: (ids || []).slice() });
      const byId = Object.fromEntries(T.state.accounts.map((a) => [a.id, a]));
      T.state.accounts = (ids || []).map((id) => byId[id]).filter(Boolean);
      T.emitState();
      return true;
    },
    unloadAccount: noop, wakeAccount: noop, resetAccount: noop,
    reloadAccount: noop, homeAccount: noop, confirmWebLogin: noop, refreshWebQuota: noop,
    refreshAllQuotas: noop, setPersona: noop, ackNeedsYou: noop,
    listSessions: noArr, broadcast: async () => [],
    testApiConnection: async () => ({ ok: true }), pickProjectDir: async () => ({ ok: false, canceled: true }),
    clearProjectDir: noop, listProjectFiles: noArr, setApiModel: noop, setReasoningEffort: noop,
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
    // show:true (bukan false) — tes hover butuh mouse sungguhan via
    // sendInputEvent; jendela tersembunyi mengabaikan input mouse di Xvfb.
    const win = new BrowserWindow({ width: 1100, height: 800, show: true });
    view = new WebContentsView({ webPreferences: { partition: 'test-sidebar-vm', contextIsolation: true, nodeIntegration: false, sandbox: true } });
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 1100, height: 800 });
    await view.webContents.loadURL(base + '/index.html');
    await sleep(1200);
    const js = async (expr) => view.webContents.executeJavaScript(expr, true);

    const probe = async () => js(`(() => {
      const items = [...document.querySelectorAll('.account-item')].map((el) => ({
        id: el.dataset.id,
        tileLogo: (el.querySelector('.prov-tile .plogo') || {}).dataset
          ? (el.querySelector('.prov-tile .plogo') || {}).dataset.provider || null : null,
        tileLogoSvg: !!el.querySelector('.prov-tile .plogo svg'),
        tileFallbackIco: !!el.querySelector('.prov-tile .prov-tile-ico'),
        barWidth: (el.querySelector('.acc-quota-fill') || {}).style
          ? (el.querySelector('.acc-quota-fill') || {}).style.width || null : null,
        barTitle: (el.querySelector('.acc-quota-bar') || {}).title || null,
        nameText: (el.querySelector('.account-name') || {}).textContent || null,
        nameW: el.querySelector('.account-name') ? Math.round(el.querySelector('.account-name').getBoundingClientRect().width) : null,
        nameTitle: (el.querySelector('.account-name') || {}).title || null,
        quotaW: el.querySelector('.account-quota') ? Math.round(el.querySelector('.account-quota').getBoundingClientRect().width) : null,
        quotaSub: (el.querySelector('.quota-sub') || {}).textContent || null,
      }));
      return {
        items,
        bestBtn: !!document.getElementById('btn-best-quota'),
        toasts: [...document.querySelectorAll('.toast')].map((t) => t.textContent),
        calls: window.__HAE_TEST__.calls.slice(),
        activeId: window.__HAE_TEST__.state.activeId,
      };
    })()`);

    // ---------- A1 + A2: tile logo & mini bar ----------
    let p = await probe();
    check('sidebar: 5 baris akun tampil', p.items.length === 5, JSON.stringify(p.items.map((i) => i.id)));
    check('A3: tombol ⚡ Kuota Terbanyak ada di sidebar', p.bestBtn === true, 'btn-best-quota tidak ada');
    const byId = Object.fromEntries(p.items.map((i) => [i.id, i]));
    check('A1: tile Muse Web pakai logo resmi muse', byId['muse-web'].tileLogo === 'muse' && byId['muse-web'].tileLogoSvg, JSON.stringify(byId['muse-web']));
    check('A1: tile Claude Web pakai logo resmi claude', byId['claude-web'].tileLogo === 'claude' && byId['claude-web'].tileLogoSvg, JSON.stringify(byId['claude-web']));
    check('A1: tile GPT API pakai logo resmi gpt', byId['gpt-api'].tileLogo === 'gpt' && byId['gpt-api'].tileLogoSvg, JSON.stringify(byId['gpt-api']));
    check('A1: tile model tak dikenal fallback bolt (tanpa .plogo)', byId['mock-api'].tileLogo === null && !byId['mock-api'].tileLogoSvg && byId['mock-api'].tileFallbackIco, JSON.stringify(byId['mock-api']));
    check('A2: bar Muse Web 86% terpakai', byId['muse-web'].barWidth === '86%', JSON.stringify(byId['muse-web']));
    check('A2: bar Claude Web 20% terpakai', byId['claude-web'].barWidth === '20%', JSON.stringify(byId['claude-web']));
    check('A2: bar GPT API 100% terpakai', byId['gpt-api'].barWidth === '100%', JSON.stringify(byId['gpt-api']));
    check('A2: bar Mock API 50% terpakai', byId['mock-api'].barWidth === '50%', JSON.stringify(byId['mock-api']));

    // ---------- Nama akun selalu tampil (bug 13 Des 06:14 WIB) ----------
    // quotaNote panjang tidak boleh menjepit nama jadi 0px (dulu: tombol
    // kuota 309px, nama 0px, sidebar cuma tulis "WEB").
    check('Nama: semua akun tampil nama lengkap tanpa hover', p.items.every((i) => i.nameText && i.nameText.length > 0), JSON.stringify(p.items.map((i) => i.nameText)));
    check('Nama: lebar nama >= 48px di semua baris', p.items.every((i) => i.nameW >= 48), JSON.stringify(p.items.map((i) => [i.id, i.nameW])));
    check('Nama: akun quotaNote panjang tetap tampil namanya', byId['long-note-web'].nameText === 'Muse Longnote' && byId['long-note-web'].nameW >= 48, JSON.stringify(byId['long-note-web']));
    check('Nama: tombol kuota tidak melebar melewati 100px', p.items.every((i) => i.quotaW <= 100), JSON.stringify(p.items.map((i) => [i.id, i.quotaW])));
    check('Nama: sub kuota tak terbaca pendek ("tidak terbaca"), bukan note panjang', byId['long-note-web'].quotaSub === 'tidak terbaca', JSON.stringify(byId['long-note-web']));
    check('Nama: title nama ada untuk hover (nama lengkap saat terpotong)', p.items.every((i) => i.nameTitle && i.nameTitle.length > 0), JSON.stringify(p.items.map((i) => i.nameTitle)));

    // ---------- A3: Best Quota ----------
    await js(`document.getElementById('btn-best-quota').click()`);
    await sleep(500);
    p = await probe();
    const act = p.calls.filter((c) => c.method === 'activateAccount');
    check('A3: klik Best Quota -> activate akun sisa terbanyak (Claude Web, 80%)', act.length === 1 && act[0].id === 'claude-web' && p.activeId === 'claude-web', JSON.stringify({ act, activeId: p.activeId }));
    check('A3: toast menyebut nama + sisa kuota', p.toasts.some((t) => /Claude Web/.test(t) && /80%/.test(t)), JSON.stringify(p.toasts));

    // ---------- A4: drag reorder, garis sisip setengah baris ----------
    const dragEvt = (type, el, clientY) => js(`(() => {
      const t = ${el};
      const ev = new DragEvent('${type}', { bubbles: true, cancelable: true, clientY: ${clientY} });
      t.dispatchEvent(ev);
      return true;
    })()`);
    const rectOf = (id) => js(`(() => { const r = document.querySelector('.account-item[data-id="${id}"]').getBoundingClientRect(); return { top: r.top, height: r.height }; })()`);
    const orderOf = async () => (await probe()).items.map((i) => i.id);

    // A4a) dragover setengah BAWAH gpt-api -> garis bawah.
    const gptRect = await rectOf('gpt-api');
    await dragEvt('dragstart', `document.querySelector('.account-item[data-id="muse-web"]')`, 0);
    await dragEvt('dragover', `document.querySelector('.account-item[data-id="gpt-api"]')`, gptRect.top + gptRect.height * 0.75);
    let cls = await js(`(() => { const el = document.querySelector('.account-item[data-id="gpt-api"]'); return { bottom: el.classList.contains('drag-over-bottom'), top: el.classList.contains('drag-over-top') }; })()`);
    check('A4: dragover setengah bawah -> garis drag-over-bottom', cls.bottom === true && cls.top === false, JSON.stringify(cls));
    // A4b) dragover setengah ATAS claude-web -> garis atas, garis bawah gpt hilang.
    const clRect = await rectOf('claude-web');
    await dragEvt('dragover', `document.querySelector('.account-item[data-id="claude-web"]')`, clRect.top + clRect.height * 0.25);
    cls = await js(`(() => ({
      claudeTop: document.querySelector('.account-item[data-id="claude-web"]').classList.contains('drag-over-top'),
      gptBottom: document.querySelector('.account-item[data-id="gpt-api"]').classList.contains('drag-over-bottom'),
    }))()`);
    check('A4: dragover setengah atas -> garis drag-over-top (garis lama hilang)', cls.claudeTop === true && cls.gptBottom === false, JSON.stringify(cls));
    // A4c) drop muse-web di bawah gpt-api: [claude, gpt, muse, mock].
    await dragEvt('dragover', `document.querySelector('.account-item[data-id="gpt-api"]')`, gptRect.top + gptRect.height * 0.75);
    await dragEvt('drop', `document.querySelector('.account-item[data-id="gpt-api"]')`, gptRect.top + gptRect.height * 0.75);
    await sleep(500);
    let order = await orderOf();
    check('A4: drop bawah -> muse-web pindah sesudah gpt-api', JSON.stringify(order) === '["claude-web","gpt-api","muse-web","mock-api","long-note-web"]', JSON.stringify(order));
    // A4d) drop mock-api di atas claude-web: [mock, claude, gpt, muse].
    const clRect2 = await rectOf('claude-web');
    await dragEvt('dragstart', `document.querySelector('.account-item[data-id="mock-api"]')`, 0);
    await dragEvt('dragover', `document.querySelector('.account-item[data-id="claude-web"]')`, clRect2.top + clRect2.height * 0.25);
    await dragEvt('drop', `document.querySelector('.account-item[data-id="claude-web"]')`, clRect2.top + clRect2.height * 0.25);
    await sleep(500);
    order = await orderOf();
    check('A4: drop atas -> mock-api pindah sebelum claude-web', JSON.stringify(order) === '["mock-api","claude-web","gpt-api","muse-web","long-note-web"]', JSON.stringify(order));
    p = await probe();
    const reorders = p.calls.filter((c) => c.method === 'reorderAccounts');
    check('A4: reorderAccounts dipanggil 2x dengan urutan benar', reorders.length === 2
      && JSON.stringify(reorders[0].ids) === '["claude-web","gpt-api","muse-web","mock-api","long-note-web"]'
      && JSON.stringify(reorders[1].ids) === '["mock-api","claude-web","gpt-api","muse-web","long-note-web"]',
      JSON.stringify(reorders));

    // ---------- A3b: semua kuota tak dikenal -> toast, tanpa activate ----------
    await js(`(() => {
      const T = window.__HAE_TEST__;
      T.state.accounts = [
        { id: 'w1', name: 'Web Satu', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, active: false, needsYou: false, quota: {}, usage: {} },
        { id: 'w2', name: 'Web Dua', kind: 'web', provider: 'claude', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, active: false, needsYou: false, quota: {}, usage: {} },
      ];
      T.emitState();
    })()`);
    await sleep(600);
    const actBefore = (await probe()).calls.filter((c) => c.method === 'activateAccount').length;
    await js(`document.getElementById('btn-best-quota').click()`);
    await sleep(500);
    p = await probe();
    const actAfter = p.calls.filter((c) => c.method === 'activateAccount').length;
    check('A3: kuota tak dikenal -> toast minta Segarkan Kuota, tanpa pindah akun', actAfter === actBefore && p.toasts.some((t) => /belum terbaca|Segarkan Kuota/.test(t)), JSON.stringify({ actBefore, actAfter, toasts: p.toasts }));
    check('A2: kuota tak dikenal -> tidak ada mini bar', p.items.every((i) => i.barWidth === null), JSON.stringify(p.items));

    // ---------- v0.4.4: status "Bekerja" selalu kelihatan tanpa hover ----------
    // Akar bug: listSig tidak memasukkan botState, jadi perubahan probe
    // idle->working tidak me-render ulang daftar (sub-line + dot diam).
    // Tes: ubah HANYA botState w1 idle->working, emitState, cek DOM.
    const workProbe = async () => js(`(() => {
      const item = document.querySelector('.account-item[data-id="w1"]');
      if (!item) return null;
      return {
        sub: (item.querySelector('.account-sub') || {}).textContent || '',
        isWorking: item.classList.contains('is-working'),
        dotWork: !!(item.querySelector('.prov-tile .dot.work') || item.querySelector('.dot.work')),
      };
    })()`);
    let w = await workProbe();
    check('Bekerja: sebelum probe, sub-line bukan "sedang bekerja"', w && !/sedang bekerja/.test(w.sub), JSON.stringify(w));
    await js(`(() => { const T = window.__HAE_TEST__; T.state.accounts.find((a) => a.id === 'w1').botState = 'working'; T.emitState(); })()`);
    await sleep(500);
    w = await workProbe();
    check('Bekerja: botState working -> sub-line "sedang bekerja…" tanpa hover', w && /sedang bekerja/.test(w.sub), JSON.stringify(w));
    check('Bekerja: item dapat class is-working + dot berdenyut (work)', w && w.isWorking === true && w.dotWork === true, JSON.stringify(w));
    await js(`(() => { const T = window.__HAE_TEST__; T.state.accounts.find((a) => a.id === 'w1').botState = 'idle'; T.emitState(); })()`);
    await sleep(500);
    w = await workProbe();
    check('Bekerja: botState kembali idle -> sub-line bukan "sedang bekerja"', w && !/sedang bekerja/.test(w.sub) && w.isWorking === false, JSON.stringify(w));

    // ---------- v0.4.4: glitch sub-line sidebar (bug Hafiz 13 Des 07:56 WIB) ----------
    // Screenshot: baris Ceo "Muse · sedang bekerja…" membungkus 2 baris dan
    // baris keduanya menabrak "Token tambahan 0%..."; baris Bansos (model
    // panjang) juga tumpang tindih. Akar: .account-item.is-working
    // .account-sub melepas nowrap (white-space:normal) + hover menukar
    // .account-quota display:none / .account-actions in-flow, jadi lebar
    // .account-meta berubah tiap hover/re-render. Skenario persis
    // screenshot: Ceo bekerja 100% + token tambahan, Axiom diam 42%,
    // Bansos API bekerja model panjang.
    await js(`(() => {
      const T = window.__HAE_TEST__;
      const today = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
      T.state.accounts = [
        { id: 'ceo', name: 'Ceo', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, botState: 'working', active: false, needsYou: false, quota: { pct: 100, fiveHourPct: 100, weeklyPct: 100, seenAt: Date.now(), resetText: 'Reset 14 Des', additionalTokensText: 'Token tambahan 0% (sisa 30 M token)', extraUsedPercent: 0, topupBalance: 30000000, topupTotal: 30000000 }, usage: {} },
        { id: 'axiom', name: 'Axiom', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, botState: 'idle', active: false, needsYou: false, quota: { pct: 42, fiveHourPct: 42, weeklyPct: 42, seenAt: Date.now(), resetText: 'Reset 15 Des', additionalTokensText: 'Token tambahan 0% (sisa 31 M token)', extraUsedPercent: 0, topupBalance: 31000000, topupTotal: 31000000 }, usage: {} },
        { id: 'bansos', name: 'Bansos', kind: 'api', provider: '', avatar: '', model: 'deepseek-v4.1-flash-1017', loginState: 'ok', loaded: false, ready: false, sending: true, botState: 'working', active: true, needsYou: false, quota: {}, usage: { todayDate: today, todayInTokens: 20000, todayOutTokens: 23000, todayCostUsd: 0.14, totalCostUsd: 0.14, totalInTokens: 20000, totalOutTokens: 23000 } },
      ];
      T.emitState();
    })()`);
    await sleep(600);
    const layoutProbe = async () => js(`(() => {
      const rows = [...document.querySelectorAll('.account-item')].map((el) => {
        const sub = el.querySelector('.account-sub');
        const extra = el.querySelector('.quota-extra');
        const bar = el.querySelector('.acc-quota-bar');
        const meta = el.querySelector('.account-meta');
        const cs = sub ? getComputedStyle(sub) : null;
        const sr = sub ? sub.getBoundingClientRect() : null;
        const er = extra ? extra.getBoundingClientRect() : null;
        const br = bar ? bar.getBoundingClientRect() : null;
        return {
          id: el.dataset.id,
          height: Math.round(el.getBoundingClientRect().height),
          metaW: meta ? Math.round(meta.getBoundingClientRect().width) : null,
          subText: sub ? sub.textContent : '',
          subWhiteSpace: cs ? cs.whiteSpace : null,
          subOverflow: cs ? cs.overflow : null,
          subWrap: sr ? (sr.height > 16) : null,
          // Tumpang tindih = bawah sub melewati atas elemen di bawahnya.
          subOverExtra: (sr && er) ? (sr.bottom > er.top + 1) : false,
          subOverBar: (sr && br) ? (sr.bottom > br.top + 1) : false,
          subBottom: sr ? Math.round(sr.bottom) : null,
          extraTop: er ? Math.round(er.top) : null,
          quotaVis: (el.querySelector('.account-quota') || {}) ? getComputedStyle(el.querySelector('.account-quota')).visibility : null,
          quotaDisp: (el.querySelector('.account-quota') || {}) ? getComputedStyle(el.querySelector('.account-quota')).display : null,
          actionsDisp: (el.querySelector('.account-actions') || {}) ? getComputedStyle(el.querySelector('.account-actions')).display : null,
        };
      });
      return { rows };
    })()`);
    let lp = await layoutProbe();
    check('Glitch: 3 baris skenario screenshot tampil', lp.rows.length === 3, JSON.stringify(lp.rows.map((r) => r.id)));
    check('Glitch: sub-line SEMUA baris nowrap (termasuk yang bekerja)', lp.rows.every((r) => r.subWhiteSpace === 'nowrap' && r.subOverflow === 'hidden'), JSON.stringify(lp.rows.map((r) => [r.id, r.subWhiteSpace, r.subOverflow])));
    check('Glitch: sub-line tidak membungkus (tinggi 1 baris) di semua baris', lp.rows.every((r) => r.subWrap === false), JSON.stringify(lp.rows.map((r) => [r.id, r.subWrap, r.subText])));
    check('Glitch: sub Ceo tidak menabrak "Token tambahan 0%..."', lp.rows.find((r) => r.id === 'ceo').subOverExtra === false, JSON.stringify(lp.rows.find((r) => r.id === 'ceo')));
    check('Glitch: sub tidak menabrak bar kuota di baris mana pun', lp.rows.every((r) => r.subOverBar === false), JSON.stringify(lp.rows.map((r) => [r.id, r.subOverBar])));
    // Tinggi baris tetap saat status berubah working <-> idle (re-render).
    const hBefore = Object.fromEntries(lp.rows.map((r) => [r.id, r.height]));
    await js(`(() => { const T = window.__HAE_TEST__; T.state.accounts.find((a) => a.id === 'ceo').botState = 'idle'; T.state.accounts.find((a) => a.id === 'ceo').sending = false; T.state.accounts.find((a) => a.id === 'bansos').sending = false; T.state.accounts.find((a) => a.id === 'bansos').botState = 'idle'; T.emitState(); })()`);
    await sleep(500);
    lp = await layoutProbe();
    const hIdle = Object.fromEntries(lp.rows.map((r) => [r.id, r.height]));
    await js(`(() => { const T = window.__HAE_TEST__; T.state.accounts.find((a) => a.id === 'ceo').botState = 'working'; T.state.accounts.find((a) => a.id === 'bansos').sending = true; T.state.accounts.find((a) => a.id === 'bansos').botState = 'working'; T.emitState(); })()`);
    await sleep(500);
    lp = await layoutProbe();
    const hWorking = Object.fromEntries(lp.rows.map((r) => [r.id, r.height]));
    check('Glitch: tinggi baris tetap saat working -> idle -> working', ['ceo', 'axiom', 'bansos'].every((id) => hBefore[id] === hIdle[id] && hIdle[id] === hWorking[id]), JSON.stringify({ hBefore, hIdle, hWorking }));
    check('Glitch: setelah flip status, tetap tidak ada tumpang tindih', lp.rows.every((r) => r.subOverExtra === false && r.subOverBar === false), JSON.stringify(lp.rows.map((r) => [r.id, r.subOverExtra, r.subOverBar])));
    // Hover asli (mouse sungguhan via sendInputEvent): tombol kuota cuma
    // visibility:hidden (slot 92px dipertahankan), aksi melayang tanpa
    // mengubah lebar meta, sub tetap tidak menabrak.
    const ceoRect = await js(`(() => { const r = document.querySelector('.account-item[data-id="ceo"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const metaWBefore = (await layoutProbe()).rows.find((r) => r.id === 'ceo').metaW;
    view.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(ceoRect.x), y: Math.round(ceoRect.y) });
    await sleep(400);
    lp = await layoutProbe();
    const ceoRow = lp.rows.find((r) => r.id === 'ceo');
    check('Glitch: hover -> tombol kuota visibility:hidden (bukan display:none)', ceoRow.quotaVis === 'hidden' && ceoRow.quotaDisp !== 'none', JSON.stringify({ vis: ceoRow.quotaVis, disp: ceoRow.quotaDisp }));
    check('Glitch: hover -> tombol aksi muncul', ceoRow.actionsDisp === 'flex', JSON.stringify({ actionsDisp: ceoRow.actionsDisp }));
    check('Glitch: hover -> lebar kolom meta tidak berubah', ceoRow.metaW === metaWBefore, JSON.stringify({ before: metaWBefore, after: ceoRow.metaW }));
    check('Glitch: hover -> sub tetap tidak menabrak extra/bar', ceoRow.subOverExtra === false && ceoRow.subOverBar === false, JSON.stringify(ceoRow));
    // Badai re-render: 3x emitState dengan perubahan status/kuota.
    for (let i = 0; i < 3; i++) {
      await js(`(() => { const T = window.__HAE_TEST__; const c = T.state.accounts.find((a) => a.id === 'ceo'); c.botState = c.botState === 'working' ? 'idle' : 'working'; c.quota.pct = 100 - ${i}; T.emitState(); })()`);
      await sleep(400);
    }
    lp = await layoutProbe();
    check('Glitch: setelah 3x re-render, tetap tidak ada tumpang tindih', lp.rows.every((r) => r.subOverExtra === false && r.subOverBar === false), JSON.stringify(lp.rows.map((r) => [r.id, r.subOverExtra, r.subOverBar])));

    // ---------- v0.4.4: diffing sidebar + hover batas antar baris (bug Hafiz 13 Des 08:02-08:03 WIB, video) ----------
    // Video: baris Ceo berkedip/bertumpuk TERUS saat kursor di sekitar
    // Ceo/Axiom. Dua akar: (1) tiap state push (probe 5 dtk, seenAt berubah
    // di tiap refresh kuota) me-rebuild SELURUH daftar lewat innerHTML —
    // node baris dihancurkan + dibuat ulang, hover hilang sesaat, layout
    // berkedip; (2) hover neo translate(-1px,-1px) menggeser baris 1px ke
    // atas — batas antar baris ikut bergeser di bawah kursor diam, hover
    // pindah ke tetangga, balik lagi, osilasi. Perbaikan: diffing in-place
    // + hover tanpa geser posisi.
    // (a) Diffing: node DOM baris HARUS sama setelah probe berkali-kali.
    await js(`(() => { window.__rowCeo = document.querySelector('.account-item[data-id="ceo"]'); window.__rowAxiom = document.querySelector('.account-item[data-id="axiom"]'); return true; })()`);
    const nodeSame = async () => js(`(() => ({
      ceo: window.__rowCeo === document.querySelector('.account-item[data-id="ceo"]'),
      axiom: window.__rowAxiom === document.querySelector('.account-item[data-id="axiom"]'),
    }))()`);
    for (let i = 0; i < 10; i++) {
      await js(`(() => { const T = window.__HAE_TEST__; const c = T.state.accounts.find((a) => a.id === 'ceo'); const x = T.state.accounts.find((a) => a.id === 'axiom'); c.botState = c.botState === 'working' ? 'idle' : 'working'; c.quota.pct = 100 - ${i}; c.quota.seenAt = Date.now(); x.botState = x.botState === 'working' ? 'idle' : 'working'; T.emitState(); })()`);
      await sleep(150);
    }
    let ns = await nodeSame();
    check('Diffing: node DOM baris Ceo + Axiom SAMA setelah 10x probe', ns.ceo === true && ns.axiom === true, JSON.stringify(ns));
    lp = await layoutProbe();
    check('Diffing: setelah 10x probe, sub tetap 1 baris tanpa tumpang tindih', lp.rows.every((r) => r.subWrap === false && r.subOverExtra === false && r.subOverBar === false), JSON.stringify(lp.rows.map((r) => [r.id, r.subWrap, r.subOverExtra, r.subOverBar])));
    // (b) Diffing meng-update ISI tanpa ganti node: sub + hero ikut berubah.
    const ceoLive = await js(`(() => { const el = document.querySelector('.account-item[data-id="ceo"]'); return { sub: (el.querySelector('.account-sub') || {}).textContent || '', hero: (el.querySelector('.quota-hero') || {}).textContent || '' }; })()`);
    check('Diffing: isi baris ikut berubah (sub + hero kuota terbaru)', /sedang bekerja|web/.test(ceoLive.sub) && /9[0-9]%|100%/.test(ceoLive.hero), JSON.stringify(ceoLive));
    // (c) Hover di BATAS Ceo/Axiom: posisi baris tidak bergeser + hover stabil.
    // List punya gap 6px antar baris — titik batas persis jatuh di celah
    // (tidak ada baris yang ter-hover), jadi uji 2px di DALAM tiap sisi
    // batas: bawah Ceo (harus Ceo, stabil) dan atas Axiom (harus Axiom).
    const boundary = await js(`(() => { const c = document.querySelector('.account-item[data-id="ceo"]').getBoundingClientRect(); const x = document.querySelector('.account-item[data-id="axiom"]').getBoundingClientRect(); return { ceoTop: c.top, ceoBottom: c.bottom, axiomTop: x.top, midX: c.left + c.width / 2 }; })()`);
    const hoverIdAt = async (y) => {
      view.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(boundary.midX), y: Math.round(y) });
      await sleep(300);
      const samples = [];
      for (let i = 0; i < 6; i++) {
        samples.push(await js(`(() => { const h = document.querySelector('.account-item:hover'); return h ? h.dataset.id : null; })()`));
        await sleep(200);
      }
      return samples;
    };
    const hoverCeo = await hoverIdAt(boundary.ceoBottom - 2);
    const afterHover = await js(`(() => { const c = document.querySelector('.account-item[data-id="ceo"]').getBoundingClientRect(); const h = document.querySelector('.account-item:hover'); return { ceoTop: c.top, hoverTransform: h ? getComputedStyle(h).transform : null }; })()`);
    check('Batas: posisi baris Ceo TIDAK bergeser saat hover (tanpa translate)', afterHover.ceoTop === boundary.ceoTop, JSON.stringify({ before: boundary.ceoTop, after: afterHover.ceoTop }));
    check('Batas: baris hover tidak pakai transform geser', afterHover.hoverTransform === 'none' || afterHover.hoverTransform === 'matrix(1, 0, 0, 1, 0, 0)', JSON.stringify({ transform: afterHover.hoverTransform }));
    check('Batas: hover 2px di dalam bawah Ceo stabil di Ceo (tidak flip-flop)', hoverCeo.every((s) => s === 'ceo'), JSON.stringify(hoverCeo));
    const hoverAxiom = await hoverIdAt(boundary.axiomTop + 2);
    check('Batas: hover 2px di dalam atas Axiom stabil di Axiom (tidak flip-flop)', hoverAxiom.every((s) => s === 'axiom'), JSON.stringify(hoverAxiom));
    // (d) Garis sisip drag HANYA saat drag, dan probe tidak menghapusnya.
    await js(`(() => { const T = window.__HAE_TEST__; T.state.accounts.find((a) => a.id === 'ceo').botState = 'working'; T.emitState(); })()`);
    await sleep(400);
    let noDragLine = await js(`(() => document.querySelectorAll('.account-item.drag-over-top, .account-item.drag-over-bottom').length)()`);
    check('Batas: tanpa drag, tidak ada garis sisip di baris mana pun', noDragLine === 0, `lines=${noDragLine}`);
    const axRect = await js(`(() => { const r = document.querySelector('.account-item[data-id="axiom"]').getBoundingClientRect(); return { top: r.top, height: r.height }; })()`);
    await dragEvt('dragstart', `document.querySelector('.account-item[data-id="ceo"]')`, 0);
    await dragEvt('dragover', `document.querySelector('.account-item[data-id="axiom"]')`, axRect.top + axRect.height * 0.75);
    let dragLine = await js(`(() => document.querySelector('.account-item[data-id="axiom"]').classList.contains('drag-over-bottom'))()`);
    check('Batas: saat drag, garis sisip bawah muncul di Axiom', dragLine === true, `line=${dragLine}`);
    await js(`(() => { const T = window.__HAE_TEST__; const c = T.state.accounts.find((a) => a.id === 'ceo'); c.botState = 'idle'; c.quota.pct = 99; c.quota.seenAt = Date.now(); T.emitState(); })()`);
    await sleep(400);
    dragLine = await js(`(() => document.querySelector('.account-item[data-id="axiom"]').classList.contains('drag-over-bottom'))()`);
    check('Batas: probe di tengah drag TIDAK menghapus garis sisip', dragLine === true, `line=${dragLine}`);
    ns = await nodeSame();
    check('Batas: probe di tengah drag TIDAK mengganti node baris', ns.ceo === true && ns.axiom === true, JSON.stringify(ns));
    await js(`(() => { const list = document.getElementById('account-list'); list.dispatchEvent(new Event('dragend', { bubbles: true })); return true; })()`);
    await sleep(300);
    noDragLine = await js(`(() => document.querySelectorAll('.account-item.drag-over-top, .account-item.drag-over-bottom, .account-item.dragging').length)()`);
    check('Batas: dragend menghapus garis sisip + kelas dragging', noDragLine === 0, `left=${noDragLine}`);
    // Kembalikan mouse ke luar daftar supaya tes berikutnya bersih.
    view.webContents.sendInputEvent({ type: 'mouseMove', x: 600, y: 700 });
    await sleep(300);

    // ---------- v0.4.4: bar abu-abu sidebar HILANG ----------
    const grey = await js(`(() => {
      const list = document.getElementById('account-list');
      const cs = getComputedStyle(list);
      // Paksa kondisi terburuk: akun aktif (hard-shadow) + semua baris.
      const first = document.querySelector('.account-item');
      if (first) first.classList.add('active');
      return {
        overflowX: cs.overflowX,
        mask: cs.maskImage || cs.webkitMaskImage || '',
        hOverflow: list.scrollWidth > list.clientWidth,
        scrollW: list.scrollWidth, clientW: list.clientWidth,
        snap: cs.scrollSnapType || '',
      };
    })()`);
    check('GreyBar: overflow-x hidden di #account-list', grey.overflowX === 'hidden', JSON.stringify(grey));
    check('GreyBar: mask fade bawah dihapus', grey.mask === 'none' || grey.mask === '', JSON.stringify(grey));
    check('GreyBar: tidak ada overflow horizontal (scrollbar horizontal mati)', grey.hOverflow === false, JSON.stringify(grey));

    // ---------- v0.4.4: foto default provider = logo resmi HD ----------
    const logos = await js(`(() => [...document.querySelectorAll('[data-logo-provider]')].map((el) => ({
      prov: el.dataset.logoProvider, hasSvg: !!el.querySelector('svg'),
    })))()`);
    check('LogoProvider: kartu Muse/Claude/Gemini pakai logo resmi (svg)', logos.length === 3 && logos.every((l) => l.hasSvg), JSON.stringify(logos));
    // Buka dialog Tambah Akun -> jalur Web -> preview tanpa foto = logo Muse.
    await js(`document.getElementById('btn-add').click()`);
    await sleep(500);
    await js(`document.getElementById('btn-path-web').click()`);
    await sleep(500);
    const prev = await js(`(() => {
      const el = document.getElementById('account-preview');
      return el ? { hasSvg: !!el.querySelector('svg'), hasLogo: el.classList.contains('has-logo'), text: (el.textContent || '').trim() } : null;
    })()`);
    check('LogoProvider: preview akun baru tanpa foto = logo resmi Muse (bukan "?")', prev && prev.hasSvg === true && prev.hasLogo === true, JSON.stringify(prev));
    // Ganti provider ke Claude -> preview ikut ganti logo.
    await js(`document.querySelector('[data-web-prov="claude"]').click()`);
    await sleep(500);
    const prevCl = await js(`(() => {
      const el = document.getElementById('account-preview');
      return el ? { hasSvg: !!el.querySelector('svg'), color: el.style.color || '' } : null;
    })()`);
    check('LogoProvider: pilih Claude -> preview logo ikut ganti', prevCl && prevCl.hasSvg === true, JSON.stringify(prevCl));
  } finally {
    server.close();
  }
  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  app.quit();
  process.exit(failed ? 1 : 0);
}

app.whenReady().then(main).catch((e) => { console.error(e); process.exitCode = 1; app.quit(); });
