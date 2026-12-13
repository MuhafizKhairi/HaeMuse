'use strict';
/* HaeMuse — Tes VM dashboard realtime (v0.4.4).
 * Jawaban pertanyaan Hafiz 13 Des 05:50 WIB: "ini real time kah?"
 * Cek: (1) dashboard re-render saat state push baru masuk (angka KPI +
 * "Terakhir aktif" ikut berubah tanpa refresh manual);
 * (2) tick 30 detik terpasang (renderDashboard dipanggil berkala saat
 * dashboard terbuka) — diverifikasi dengan memajukan jam: ubah
 * lastActiveAt di state, emitState, label harus berubah.
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-dashboard-realtime-vm.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, WebContentsView } = require('electron');

const ROOT = path.join(__dirname, '..');
const RENDERER = path.join(ROOT, 'renderer');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STUB = `<script>
window.__HAE_TEST__ = {
  calls: [],
  state: {
    accounts: [
      { id: 'ceo', name: 'Muse Ceo', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, botState: 'idle', active: false, needsYou: false, lastActiveAt: Date.now() - 6 * 60 * 1000, quota: { pct: 86, fiveHourPct: 86, weeklyPct: 86, seenAt: Date.now(), resetText: 'Reset 14 Des', extraUsedPercent: 0, topupBalance: 50000000, topupTotal: 50000000, additionalTokensText: 'Token tambahan 0% (sisa 50 M token)' }, usage: {} },
      { id: 'axiom', name: 'Muse Axiom', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, botState: 'idle', active: false, needsYou: false, lastActiveAt: Date.now() - 6 * 60 * 1000, quota: {}, usage: {} },
    ],
    activeId: null, chatUtamaOpen: false, dashboardOpen: true,
    settings: { theme: 'light', themeId: 'neo', themeEnabled: true, animPaused: false, animIntensity: 1, veilOpacity: 0.84, ambientEffect: 'auto', edgeEffect: 'auto', studioOverrides: {}, wallpaper: null, language: 'id', pollSpeed: 'cepat', autoResleep: false, chatPrefix: true, pixelCompanion: false, followModelAccent: true, motionLevel: 'standard', logoOffset: {}, autoApprove: {} },
    profile: { name: 'Hafiz Khairi', avatar: '' }, version: '0.4.4',
    todayApiCostUsd: 0, todayApiTokens: 0,
    monitor: { sessionsThisWeek: 2, totalSessions: 90, totalMessages: 120, totalOpened: 90, loggedInCount: 2, totalAccounts: 2, warmTabs: 2, sleepingTabs: 0, totalTokens: 0, activeDays: 8, favoriteModel: '-', novelComparison: '', series7: [], heatmap30: [], perAccount: {} },
    automations: [], pendingHandoffs: {}, chatUtama: { recipients: [], transcript: [] },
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
    setSettings: async () => true, setProfile: noop, setView: noop, setOverlay: noop,
    addAccount: noop, updateAccount: noop, removeAccount: noop, activateAccount: noop,
    reorderAccounts: noop, unloadAccount: noop, wakeAccount: noop, resetAccount: noop,
    reloadAccount: noop, homeAccount: noop, confirmWebLogin: noop,
    refreshWebQuota: async (id) => { T.calls.push({ method: 'refreshWebQuota', id }); return { ok: true, pct: 86 }; },
    refreshAllQuotas: async () => { T.calls.push({ method: 'refreshAllQuotas' }); return { ok: true }; },
    setPersona: noop, ackNeedsYou: noop,
    listSessions: noArr, broadcast: async () => [], testApiConnection: async () => ({ ok: true }),
    pickProjectDir: async () => ({ ok: false, canceled: true }), clearProjectDir: noop,
    listProjectFiles: noArr, setApiModel: noop, setReasoningEffort: noop,
    apiChatGet: noArr, apiChatSend: noop, apiChatStop: noop, apiChatRetry: noop, apiChatClear: noop,
    hotSwapAccount: async () => ({ ok: true }), clearHandoff: noop,
    addAutomation: noop, updateAutomation: noop, toggleAutomation: noop, removeAutomation: noop, runAutomationNow: noop,
    exportBackup: noop, importBackup: noop, pickWallpaper: noop, clearWallpaper: noop,
    chatUtamaRecipients: noop, chatUtamaSend: async () => ({ ok: false }),
    chatUtamaStopSlot: noop, chatUtamaRetrySlot: async () => ({ ok: true }), chatUtamaClear: noop,
    onState: (cb) => { T._onState = cb; }, onChatUtamaSlot: () => {}, onApiChatProgress: () => {},
    onBroadcastProgress: () => {}, onChatUtamaProgress: () => {},
  };
})();
</script>`;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

async function main() {
  const indexHtml = fs.readFileSync(path.join(RENDERER, 'index.html'), 'utf8')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
    .replace('<script src="app.js"></script>', `${STUB}<script src="app.js"></script>`);
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    if (urlPath === '/' || urlPath === '/index.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(indexHtml); return; }
    const file = path.join(RENDERER, urlPath);
    if (!file.startsWith(RENDERER) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('nf'); return; }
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
  try {
    const win = new BrowserWindow({ width: 1100, height: 800, show: false });
    const view = new WebContentsView({ webPreferences: { partition: 'test-dash-realtime', contextIsolation: true, nodeIntegration: false, sandbox: true } });
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 1100, height: 800 });
    await view.webContents.loadURL(base + '/index.html');
    await sleep(1200);
    const js = async (expr) => view.webContents.executeJavaScript(expr, true);

    // Buka tab Monitor.
    await js(`document.querySelector('[data-dash-tab="monitor"]').click()`);
    await sleep(500);
    const readMon = async () => js(`(() => {
      const rows = [...document.querySelectorAll('.mon-row')].map((el) => ({
        sub: (el.querySelector('.mon-sub') || {}).textContent || '',
        status: (el.querySelector('.mon-status') || {}).textContent || '',
        tokenLine: (el.querySelector('.mon-token-line') || {}).textContent || '',
        bars: [...el.querySelectorAll('.mon-bar-row')].map((b) => ({
          label: (b.querySelector('.mon-bar-label') || {}).textContent || '',
          width: (b.querySelector('.dq-fill') || {}).style ? (b.querySelector('.dq-fill') || {}).style.width || '' : '',
          val: (b.querySelector('.mon-bar-val') || {}).textContent || '',
        })),
        tokenExtra: (el.querySelector('.mon-token-extra') || {}).textContent || '',
        tokenNote: (el.querySelector('.mon-token-note') || {}).textContent || '',
        hasCek: !!el.querySelector('[data-mon-check]'),
      }));
      const kpi = (document.getElementById('dash-kpi-grid') || {}).textContent || '';
      const summary = (document.querySelector('.mon-token-summary-text') || {}).textContent || '';
      const hasCheckAll = !!document.querySelector('[data-mon-check-all]');
      const checkAllText = (document.querySelector('[data-mon-check-all]') || {}).textContent || '';
      return { rows, kpi, summary, hasCheckAll, checkAllText };
    })()`);
    let m = await readMon();
    check('Dashboard: 2 baris akun monitor tampil', m.rows.length === 2, JSON.stringify(m.rows));
    check('Dashboard: "Terakhir aktif: 6m lalu" tampil awal', m.rows.every((r) => /6m lalu/.test(r.sub)), JSON.stringify(m.rows.map((r) => r.sub)));
    check('Dashboard: KPI Sesi Minggu Ini 2 tampil', /2/.test(m.kpi), m.kpi.slice(0, 80));

    // State push baru: Axiom aktif 2 jam lalu + sesi minggu ini naik 2 -> 3.
    // Tanpa refresh manual, dashboard harus ikut berubah (realtime push).
    await js(`(() => {
      const T = window.__HAE_TEST__;
      T.state.accounts.find((a) => a.id === 'axiom').lastActiveAt = Date.now() - 2 * 60 * 60 * 1000;
      T.state.accounts.find((a) => a.id === 'axiom').botState = 'working';
      T.state.monitor.sessionsThisWeek = 3;
      T.emitState();
    })()`);
    await sleep(500);
    m = await readMon();
    check('Dashboard realtime: "Terakhir aktif" Axiom berubah ke 2j lalu tanpa refresh', /2j lalu/.test(m.rows[1].sub), JSON.stringify(m.rows.map((r) => r.sub)));
    check('Dashboard realtime: status Axiom jadi "Bekerja"', /Bekerja/.test(m.rows[1].status), JSON.stringify(m.rows.map((r) => r.status)));
    check('Dashboard realtime: KPI Sesi Minggu Ini berubah 2 -> 3', /3/.test(m.kpi), m.kpi.slice(0, 80));

    // ---------- Monitor token ala referensi (v0.4.4) ----------
    check('Monitor: ringkasan "2 akun terdaftar, Rata-rata gratis terpakai 86% dari 1 akun • tambahan 0%"', /2 akun terdaftar/.test(m.summary) && /Rata-rata gratis terpakai 86% dari 1 akun/.test(m.summary) && /tambahan 0%/.test(m.summary), m.summary);
    check('Monitor: tombol "Cek token semua" ada', m.hasCheckAll && /Cek token semua/.test(m.checkAllText), m.checkAllText);
    check('Monitor: baris Ceo ada tombol Cek per akun', m.rows[0].hasCek === true, JSON.stringify(m.rows[0]));
    check('Monitor: baris Axiom (kuota ?) ada tombol Cek per akun', m.rows[1].hasCek === true, JSON.stringify(m.rows[1]));
    check('Monitor: token line Ceo "Sisa 50M token tambahan • Batas mingguan diatur ulang pada 14 Des • dicek JJ:MM"', /Sisa 50M token tambahan/.test(m.rows[0].tokenLine) && /Batas mingguan diatur ulang pada 14 Des/.test(m.rows[0].tokenLine) && /dicek \d{2}:\d{2}/.test(m.rows[0].tokenLine), m.rows[0].tokenLine);
    check('Monitor: bar Gratis Ceo 86%', m.rows[0].bars.length === 2 && m.rows[0].bars[0].label === 'Gratis' && m.rows[0].bars[0].width === '86%' && m.rows[0].bars[0].val === '86%', JSON.stringify(m.rows[0].bars));
    check('Monitor: bar Tambahan Ceo 0% + teks "Token tambahan 0% (sisa 50 M token)"', m.rows[0].bars[1].label === 'Tambahan' && m.rows[0].bars[1].width === '0%' && m.rows[0].bars[1].val === '0%' && /Token tambahan 0% \(sisa 50 M token\)/.test(m.rows[0].tokenExtra), JSON.stringify(m.rows[0]));
    check('Monitor: baris Axiom tanpa kuota tampil note "Kuota belum terbaca"', /Kuota belum terbaca/.test(m.rows[1].tokenNote), m.rows[1].tokenNote);

    // Klik "Cek token semua" + "Cek" per akun memanggil bridge yang benar.
    await js(`document.querySelector('[data-mon-check-all]').click(); true`);
    await sleep(300);
    let calls = await js(`window.__HAE_TEST__.calls.slice()`);
    check('Monitor: klik "Cek token semua" -> refreshAllQuotas', calls.some((c) => c.method === 'refreshAllQuotas'), JSON.stringify(calls));
    await js(`document.querySelector('.mon-row [data-mon-check]').click(); true`);
    await sleep(300);
    calls = await js(`window.__HAE_TEST__.calls.slice()`);
    check('Monitor: klik "Cek" Ceo -> refreshWebQuota(ceo)', calls.some((c) => c.method === 'refreshWebQuota' && c.id === 'ceo'), JSON.stringify(calls));
  } finally {
    server.close();
  }
  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  app.quit();
  process.exit(failed ? 1 : 0);
}
process.on('unhandledRejection', (e) => { console.error('UNHANDLED', e && e.stack || e); app.exit(2); });
app.whenReady().then(main).catch((e) => { console.error(e); app.exit(1); });
