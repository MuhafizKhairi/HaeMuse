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
    ],
    activeId: null, chatUtamaOpen: false, dashboardOpen: false,
    settings: { theme: 'dark', themeId: 'neo', themeEnabled: true, animPaused: false, animIntensity: 1, veilOpacity: 0.84, ambientEffect: 'auto', edgeEffect: 'auto', studioOverrides: {}, wallpaper: null, language: 'id', pollSpeed: 'cepat', autoResleep: true, chatPrefix: true, pixelCompanion: true, followModelAccent: true, motionLevel: 'standard', logoOffset: {}, autoApprove: { uploadLink: false, driveStorage: false, sendMessage: false, payment: false, deleteData: false, password: false, otp: false } },
    profile: { name: 'Hafiz', avatar: '' }, version: '0.4.3',
    todayApiCostUsd: 0, todayApiTokens: 0,
    monitor: { sessionsThisWeek: 0, totalSessions: 0, totalMessages: 0, totalOpened: 0, loggedInCount: 2, totalAccounts: 4, warmTabs: 0, sleepingTabs: 0, totalTokens: 0, activeDays: 0, favoriteModel: '-', novelComparison: '', series7: [], heatmap30: [], perAccount: {} },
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
    const win = new BrowserWindow({ width: 1100, height: 800, show: false });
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
    check('sidebar: 4 baris akun tampil', p.items.length === 4, JSON.stringify(p.items.map((i) => i.id)));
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
    check('A4: drop bawah -> muse-web pindah sesudah gpt-api', JSON.stringify(order) === '["claude-web","gpt-api","muse-web","mock-api"]', JSON.stringify(order));
    // A4d) drop mock-api di atas claude-web: [mock, claude, gpt, muse].
    const clRect2 = await rectOf('claude-web');
    await dragEvt('dragstart', `document.querySelector('.account-item[data-id="mock-api"]')`, 0);
    await dragEvt('dragover', `document.querySelector('.account-item[data-id="claude-web"]')`, clRect2.top + clRect2.height * 0.25);
    await dragEvt('drop', `document.querySelector('.account-item[data-id="claude-web"]')`, clRect2.top + clRect2.height * 0.25);
    await sleep(500);
    order = await orderOf();
    check('A4: drop atas -> mock-api pindah sebelum claude-web', JSON.stringify(order) === '["mock-api","claude-web","gpt-api","muse-web"]', JSON.stringify(order));
    p = await probe();
    const reorders = p.calls.filter((c) => c.method === 'reorderAccounts');
    check('A4: reorderAccounts dipanggil 2x dengan urutan benar', reorders.length === 2
      && JSON.stringify(reorders[0].ids) === '["claude-web","gpt-api","muse-web","mock-api"]'
      && JSON.stringify(reorders[1].ids) === '["mock-api","claude-web","gpt-api","muse-web"]',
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
  } finally {
    server.close();
  }
  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  if (failed) process.exitCode = 1;
  app.quit();
}

app.whenReady().then(main).catch((e) => { console.error(e); process.exitCode = 1; app.quit(); });
