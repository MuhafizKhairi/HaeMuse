'use strict';
/*
 * HaeMuse — Tes VM kuota realtime (v0.4.3):
 * "angka kuota yang di-intercept (subscription.usage) harus tampil realtime
 * di Dashboard & Monitor, bukan cuma di sidebar/chat bar".
 *
 * Bagian 1 (Electron asli): fixture halaman chat memanggil endpoint
 * /api/subscription/usage — listener webRequest.onCompleted (pola yang
 * sama dengan main.js installQuotaUsageInterceptor) harus menangkapnya,
 * dan fetchUsageJsonScript yang dijalankan di halaman harus mengembalikan
 * JSON usage yang sama. Nilai mock diubah 86 -> 92 -> listener ikut kena.
 * Bagian 2 (renderer asli): state push berisi kuota baru (seperti yang
 * dikirim main.js lewat pushState setelah intercept) harus mengubah kartu
 * Dashboard & baris Monitor LANGSUNG — tanpa ada klik "Cek ulang" /
 * refresh manual apa pun (dibuktikan: stub refreshWebQuota tidak pernah
 * dipanggil).
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-quota-realtime-vm.js
 * muse.ai asli tidak bisa dimuat di VM (DNS) — dipakai fixture lokal.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { app, BrowserWindow, WebContentsView } = require('electron');
const { parseUsageJson, looksLikeUsageApiUrl, scanEmbeddedQuotaScript } = require('../quota-logic');

const ROOT = path.join(__dirname, '..');
const RENDERER = path.join(ROOT, 'renderer');

let mockPct = 86;
const CHAT_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Chat Mock</title></head>
<body><div id="usage-out">belum</div>
<button type="button" id="refetch">Cek ulang usage</button>
<script>
async function loadUsage() {
  try {
    const r = await fetch('/api/subscription/usage', { headers: { accept: 'application/json' } });
    const j = await r.json();
    document.getElementById('usage-out').textContent = 'usage:' + (j.subscription && j.subscription.usage && j.subscription.usage.percentUsed);
  } catch (e) { document.getElementById('usage-out').textContent = 'gagal'; }
}
document.getElementById('refetch').addEventListener('click', loadUsage);
loadUsage();
</script></body></html>`;

// Salinan fetchUsageJsonScript() dari main.js (harus dijaga sama).
function fetchUsageJsonScript(url) {
  return `(() => {
    const U = ${JSON.stringify(String(url || ''))};
    return (async () => {
      try {
        if (!U || new URL(U).origin !== location.origin) return { ok: false, url: U, text: '' };
        const r = await fetch(U, { credentials: 'include', headers: { accept: 'application/json' } });
        const text = await r.text();
        return { ok: r.ok, url: U, text: String(text || '').slice(0, 20000) };
      } catch (e) {
        return { ok: false, url: U, text: '' };
      }
    })();
  })()`;
}

const STUB = `<script>
window.__HAE_TEST__ = {
  calls: [],
  state: {
    accounts: [
      { id: 'ceo', name: 'Muse Ceo', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ready', loaded: true, ready: true, sending: false, active: false, needsYou: false,
        quota: { pct: 86, fiveHourPct: 86, weeklyPct: 86, resetText: 'Reset 14 Des', fiveHourReset: '14 Des', weeklyReset: '14 Des', seenAt: Date.now() }, usage: {} },
      { id: 'axiom', name: 'Axiom', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ready', loaded: true, ready: true, sending: false, active: false, needsYou: false,
        quota: { pct: 86, fiveHourPct: 86, weeklyPct: 86, resetText: 'Reset 14 Des', fiveHourReset: '14 Des', weeklyReset: '14 Des', seenAt: Date.now() }, usage: {} },
    ],
    activeId: null, chatUtamaOpen: false, dashboardOpen: true,
    settings: { theme: 'dark', themeId: 'neo', themeEnabled: true, animPaused: false, animIntensity: 1, veilOpacity: 0.84, ambientEffect: 'auto', edgeEffect: 'auto', studioOverrides: {}, wallpaper: null, language: 'id', pollSpeed: 'cepat', autoResleep: true, chatPrefix: true, pixelCompanion: true, followModelAccent: true, motionLevel: 'standard', logoOffset: {}, autoApprove: { uploadLink: false, driveStorage: false, sendMessage: false, payment: false, deleteData: false, password: false, otp: false } },
    profile: { name: 'Hafiz', avatar: '' }, version: '0.4.3',
    todayApiCostUsd: 0, todayApiTokens: 0,
    monitor: { sessionsThisWeek: 3, totalSessions: 10, totalMessages: 25, totalOpened: 12, loggedInCount: 2, totalAccounts: 2, warmTabs: 2, sleepingTabs: 0, totalTokens: 0, activeDays: 2, favoriteModel: '-', novelComparison: '', series7: [], heatmap30: [], perAccount: {} },
    automations: [], pendingHandoffs: {},
    chatUtama: { recipients: ['ceo', 'axiom'], transcript: [] },
  },
  _onState: null,
  snap() { return JSON.parse(JSON.stringify(this.state)); },
  emitState() { if (this._onState) this._onState(this.snap()); },
  // Meniru main.js pushState setelah intercept usage: ubah kuota lalu push.
  setQuota(id, pct, extra) {
    const a = this.state.accounts.find((x) => x.id === id);
    if (!a) return false;
    a.quota.pct = pct; a.quota.fiveHourPct = pct; a.quota.weeklyPct = pct;
    if (extra && typeof extra === 'object') Object.assign(a.quota, extra);
    a.quota.seenAt = Date.now();
    this.emitState();
    return true;
  },
};
(function () {
  const T = window.__HAE_TEST__;
  const noop = async () => true;
  const noArr = async () => [];
  window.hae = {
    getState: () => Promise.resolve(T.snap()),
    setSettings: async (p) => { Object.assign(T.state.settings, p || {}); return true; },
    setProfile: noop, setView: async (mode) => { T.state.dashboardOpen = mode === 'dashboard'; T.state.chatUtamaOpen = mode === 'chat-utama'; T.emitState(); return true; },
    setOverlay: noop,
    addAccount: noop, updateAccount: noop, removeAccount: noop, reorderAccounts: noop,
    activateAccount: noop, unloadAccount: noop, wakeAccount: noop, resetAccount: noop,
    reloadAccount: noop, homeAccount: noop, confirmWebLogin: noop,
    refreshWebQuota: async (id) => { T.calls.push({ method: 'refreshWebQuota', id }); return { ok: true, pct: 86 }; },
    refreshAllQuotas: noop, setPersona: noop, ackNeedsYou: noop,
    listSessions: noArr, broadcast: async () => [],
    testApiConnection: async () => ({ ok: true }), pickProjectDir: async () => ({ ok: false, canceled: true }),
    clearProjectDir: noop, listProjectFiles: noArr, setApiModel: noop, setReasoningEffort: noop,
    apiChatGet: noArr, apiChatSend: noop, apiChatStop: noop, apiChatRetry: noop, apiChatClear: noop,
    hotSwapAccount: async () => ({ ok: true }), clearHandoff: noop,
    addAutomation: noop, updateAutomation: noop, toggleAutomation: noop, removeAutomation: noop, runAutomationNow: noop,
    exportBackup: noop, importBackup: noop, pickWallpaper: noop, clearWallpaper: noop,
    chatUtamaRecipients: noop,
    chatUtamaSend: noop, chatUtamaStopSlot: noop, chatUtamaRetrySlot: async () => ({ ok: true }),
    chatUtamaClear: noop,
    onState: (cb) => { T._onState = cb; },
    onChatUtamaSlot: () => {},
    onApiChatProgress: () => {}, onBroadcastProgress: () => {}, onChatUtamaProgress: () => {},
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
    if (urlPath === '/api/subscription/usage') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ subscription: { usage: { percentUsed: mockPct, resetAt: '2026-12-14T00:00:00Z' } } }));
      return;
    }
    if (urlPath === '/chat') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(CHAT_HTML); return; }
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

  const win = new BrowserWindow({ width: 1100, height: 800, show: false });
  try {
    // ---- Bagian 1: intercept jaringan usage di sesi slot (Electron asli) ----
    const slotView = new WebContentsView({
      webPreferences: { partition: 'test-quota-realtime', contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    win.contentView.addChildView(slotView);
    slotView.setBounds({ x: 0, y: 0, width: 800, height: 600 });
    const fired = [];
    slotView.webContents.session.webRequest.onCompleted({ urls: ['*://*/*'] }, (details) => {
      if ((details.resourceType === 'xhr' || details.resourceType === 'fetch')
        && looksLikeUsageApiUrl(details.url)) fired.push(details.url);
    });
    await slotView.webContents.loadURL(`${base}/chat`);
    await sleep(1500);
    const out1 = await slotView.webContents.executeJavaScript(`document.getElementById('usage-out').textContent`, true);
    check('fixture chat memuat usage 86% dari endpoint', out1 === 'usage:86', `out=${out1}`);
    check('webRequest menangkap panggilan /api/subscription/usage', fired.some((u) => u.includes('/api/subscription/usage')), JSON.stringify(fired));
    const fetched1 = await slotView.webContents.executeJavaScript(fetchUsageJsonScript(`${base}/api/subscription/usage`), true);
    check('fetchUsageJsonScript kembalikan JSON usage dari halaman', fetched1 && fetched1.ok && fetched1.text.includes('percentUsed'), JSON.stringify(fetched1).slice(0, 160));
    check('parseUsageJson dari hasil fetch = 86', fetched1 && parseUsageJson(fetched1.text).pct === 86, fetched1 && JSON.stringify(parseUsageJson(fetched1.text)));

    // Nilai berubah 86 -> 92 (dipakai): traffic baru + fetch baru ikut 92.
    mockPct = 92;
    fired.length = 0;
    await slotView.webContents.executeJavaScript(`document.getElementById('refetch').click()`, true);
    await sleep(1200);
    const out2 = await slotView.webContents.executeJavaScript(`document.getElementById('usage-out').textContent`, true);
    check('nilai berubah 86 -> 92: halaman ikut 92', out2 === 'usage:92', `out=${out2}`);
    check('traffic usage baru ikut tertangkap setelah perubahan', fired.some((u) => u.includes('/api/subscription/usage')), JSON.stringify(fired));
    const fetched2 = await slotView.webContents.executeJavaScript(fetchUsageJsonScript(`${base}/api/subscription/usage`), true);
    check('fetch ulang JSON usage = 92', fetched2 && parseUsageJson(fetched2.text).pct === 92, fetched2 && JSON.stringify(parseUsageJson(fetched2.text)));
    try { slotView.webContents.destroy(); } catch (_) {}

    // ---- Bagian 2: dashboard & monitor ikut berubah via state push ----
    const view = new WebContentsView({
      webPreferences: { partition: 'test-quota-realtime-dash', contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 1100, height: 800 });
    await view.webContents.loadURL(`${base}/index.html`);
    await sleep(1200);
    const js = async (expr) => view.webContents.executeJavaScript(expr, true);
    const probeDash = () => js(`(() => {
      const cards = [...document.querySelectorAll('.dq-card')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim().slice(0, 140));
      const monRows = [...document.querySelectorAll('.mon-row')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim().slice(0, 140));
      const refreshCalls = window.__HAE_TEST__.calls.filter((c) => c.method === 'refreshWebQuota').length;
      return { cards, monRows, refreshCalls };
    })()`);
    const waitFor = async (fn, timeoutMs = 8000) => {
      const start = Date.now();
      for (;;) {
        const pp = await probeDash();
        if (fn(pp)) return pp;
        if (Date.now() - start > timeoutMs) return pp;
        await sleep(250);
      }
    };
    let p = await probeDash();
    check('dashboard awal: 2 kartu kuota tampil', p.cards.length === 2, JSON.stringify(p.cards));
    check('dashboard awal: kedua kartu 86%', p.cards.every((c) => c.includes('86%')), JSON.stringify(p.cards));

    // Simulasi pushState main.js setelah intercept: Ceo 86 -> 92.
    await js(`window.__HAE_TEST__.setQuota('ceo', 92)`);
    p = await waitFor((pp) => pp.cards.length === 2 && pp.cards[0].includes('92%'));
    check('pushState 92%: kartu Ceo berubah ke 92% tanpa refresh manual', p.cards[0].includes('92%'), JSON.stringify(p.cards));
    check('pushState 92%: kartu Axiom tetap 86%', p.cards[1].includes('86%'), JSON.stringify(p.cards));
    check('pushState 92%: TIDAK ada panggilan refresh manual', p.refreshCalls === 0, `refreshCalls=${p.refreshCalls}`);

    // Monitor tab ikut berubah juga (qi.hero per akun).
    await js(`(() => { const b = document.querySelector('[data-dash-tab="monitor"]'); if (b) b.click(); return true; })()`);
    await sleep(600);
    p = await probeDash();
    check('monitor: baris Ceo tampil 92%', p.monRows.some((r) => r.includes('Muse Ceo') && r.includes('92%')), JSON.stringify(p.monRows));
    check('monitor: baris Axiom tampil 86%', p.monRows.some((r) => r.includes('Axiom') && r.includes('86%')), JSON.stringify(p.monRows));

    // Reset mingguan: Axiom 86 -> 10, dashboard + monitor ikut langsung.
    await js(`(() => { const b = document.querySelector('[data-dash-tab="quotas"]'); if (b) b.click(); return true; })()`);
    await sleep(400);
    await js(`window.__HAE_TEST__.setQuota('axiom', 10)`);
    p = await waitFor((pp) => pp.cards.length === 2 && pp.cards[1].includes('10%'));
    check('reset 10%: kartu Axiom berubah ke 10% tanpa refresh manual', p.cards[1].includes('10%'), JSON.stringify(p.cards));
    check('reset 10%: tetap TIDAK ada panggilan refresh manual', p.refreshCalls === 0, `refreshCalls=${p.refreshCalls}`);
    await js(`(() => { const b = document.querySelector('[data-dash-tab="monitor"]'); if (b) b.click(); return true; })()`);
    await sleep(600);
    p = await probeDash();
    check('reset 10%: monitor Axiom tampil 10%', p.monRows.some((r) => r.includes('Axiom') && r.includes('10%')), JSON.stringify(p.monRows));

    // ---- Bagian 3 (Regresi v0.4.4): subscription.usage tertanam (86%,
    //      topup 50M, reset 14 Des) -> tampil lengkap di sidebar + dashboard
    //      + popup Quotas/Overview, dan topup TIDAK hilang saat % utama 100%. ----
    const EMBEDDED_SLOT_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body>
      <div id="chat">halo</div>
      <script>(self.__next_f=self.__next_f||[]).push([1,${JSON.stringify('5:["$","$L1",null,{"subscription":{"usage":{"percentUsed":86,"resetsAt":1797206400000,"quotaStatus":"OK"},"usageRowLabel":"Paket gratis","topupBalance":50000000,"topupTotal":50000000}}]\n')}])</script>
    </body></html>`;
    const embSlot = new WebContentsView({
      webPreferences: { partition: 'test-quota-embedded-slot', contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    win.contentView.addChildView(embSlot);
    embSlot.setBounds({ x: 0, y: 0, width: 600, height: 400 });
    await embSlot.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(EMBEDDED_SLOT_HTML));
    await sleep(400);
    const embObj = await embSlot.webContents.executeJavaScript(scanEmbeddedQuotaScript(), true);
    const embParsed = embObj ? parseUsageJson(embObj) : null;
    try { embSlot.webContents.destroy(); } catch (_) {}
    check('regresi tertanam: scan + parse dapat 86%, Reset 14 Des, Token tambahan 0% (sisa 50 M token)',
      embParsed && embParsed.pct === 86 && embParsed.resetText === 'Reset 14 Des'
      && embParsed.additionalTokensText === 'Token tambahan 0% (sisa 50 M token)',
      JSON.stringify(embParsed));

    // Dorong hasil parse ke renderer (meniru applyWebQuota -> pushState).
    await js(`(() => {
      const b = document.querySelector('[data-dash-tab="quotas"]'); if (b) b.click();
      return window.__HAE_TEST__.setQuota('ceo', ${embParsed.pct}, ${JSON.stringify({
        resetText: embParsed.resetText,
        fiveHourReset: embParsed.weeklyReset,
        weeklyReset: embParsed.weeklyReset,
        additionalTokensText: embParsed.additionalTokensText,
        extraUsedPercent: embParsed.extraUsedPercent,
        topupBalance: embParsed.topupBalance,
        topupTotal: embParsed.topupTotal,
      })});
    })()`);
    await sleep(500);

    const ui86 = await js(`(() => {
      const sideRow = document.querySelector('.account-item[data-id="ceo"]');
      const sideText = sideRow ? sideRow.textContent.replace(/\\s+/g, ' ').trim() : '';
      const dashCards = [...document.querySelectorAll('.dq-card')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim());
      return { sideText, dashCeo: dashCards[0] || '' };
    })()`);
    check('sidebar tampil lengkap: 86% + Reset 14 Des + Token tambahan 0% (sisa 50 M token)',
      ui86.sideText.includes('86%') && ui86.sideText.includes('Reset 14 Des') && ui86.sideText.includes('Token tambahan 0% (sisa 50 M token)'),
      ui86.sideText);
    check('dashboard tampil lengkap: 86% + Reset 14 Des + Token tambahan 0% (sisa 50 M token)',
      ui86.dashCeo.includes('86%') && ui86.dashCeo.includes('Reset 14 Des') && ui86.dashCeo.includes('Token tambahan 0% (sisa 50 M token)'),
      ui86.dashCeo);

    // Buka popup Quotas/Overview (#prism-quota-popup) — cek tab Quotas & tab Overview.
    await js(`(() => { openPrismQuotaPopup(document.getElementById('cu-quota-btn') || document.body); return true; })()`);
    await sleep(300);
    const popQuotas86 = await js(`(document.getElementById('prism-quota-popup').textContent || '').replace(/\\s+/g, ' ').trim()`);
    check('popup Quotas tampil lengkap: 86% + Reset 14 Des + Token tambahan 0% (sisa 50 M token)',
      popQuotas86.includes('86%') && popQuotas86.includes('Reset 14 Des') && popQuotas86.includes('Token tambahan 0% (sisa 50 M token)'),
      popQuotas86);
    await js(`(() => { const b = document.querySelector('[data-pq-tab="overview"]'); if (b) b.click(); return true; })()`);
    await sleep(250);
    const popOverview86 = await js(`(document.getElementById('prism-quota-popup').textContent || '').replace(/\\s+/g, ' ').trim()`);
    check('popup Overview tampil lengkap: 86% + Reset 14 Des + Token tambahan 0% (sisa 50 M token)',
      popOverview86.includes('86%') && popOverview86.includes('Reset 14 Des') && popOverview86.includes('Token tambahan 0% (sisa 50 M token)'),
      popOverview86);

    // Regresi % utama 100%: token tambahan TIDAK boleh hilang di sidebar, dashboard, maupun popup.
    await js(`(() => {
      window.__HAE_TEST__.setQuota('ceo', 100, {
        resetText: 'Reset 14 Des',
        fiveHourReset: '14 Des',
        weeklyReset: '14 Des',
        additionalTokensText: 'Token tambahan 0% (sisa 50 M token)',
        extraUsedPercent: 0,
        topupBalance: 50000000,
        topupTotal: 50000000,
      });
      const b = document.querySelector('[data-pq-tab="quotas"]'); if (b) b.click();
      return true;
    })()`);
    await sleep(400);
    const ui100 = await js(`(() => {
      const sideRow = document.querySelector('.account-item[data-id="ceo"]');
      const sideText = sideRow ? sideRow.textContent.replace(/\\s+/g, ' ').trim() : '';
      const dashCeo = ([...document.querySelectorAll('.dq-card')][0] || { textContent: '' }).textContent.replace(/\\s+/g, ' ').trim();
      const popText = (document.getElementById('prism-quota-popup').textContent || '').replace(/\\s+/g, ' ').trim();
      return { sideText, dashCeo, popText };
    })()`);
    check('saat kuota utama 100%: token tambahan tetap tampil di sidebar + dashboard + popup',
      ui100.sideText.includes('100%') && ui100.sideText.includes('Token tambahan 0% (sisa 50 M token)')
      && ui100.dashCeo.includes('100%') && ui100.dashCeo.includes('Token tambahan 0% (sisa 50 M token)')
      && ui100.popText.includes('100%') && ui100.popText.includes('Token tambahan 0% (sisa 50 M token)'),
      JSON.stringify(ui100));
  } finally {
    server.close();
  }
  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  app.quit();
  process.exit(failed ? 1 : 0);
}

app.whenReady().then(main).catch((e) => { console.error(e); process.exitCode = 1; app.quit(); });
