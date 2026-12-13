'use strict';
/* Probe: bar abu-abu kosong di bawah daftar akun sidebar (laporan Hafiz 23:09 & 05:44 WIB).
 * Muat renderer asli dengan 2 akun, ukur elemen apa yang ada tepat di atas profile-card. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, WebContentsView } = require('electron');

const ROOT = path.join(__dirname, '..');
const RENDERER = path.join(ROOT, 'renderer');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STUB = `<script>
window.__HAE_TEST__ = {
  state: {
    accounts: [
      { id: 'ceo', name: 'Muse Ceo', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, botState: 'idle', active: false, needsYou: false, quota: {}, usage: {} },
      { id: 'axiom', name: 'Muse Axiom', kind: 'web', provider: 'muse', avatar: '', model: '', loginState: 'ok', loaded: true, ready: true, sending: false, botState: 'idle', active: false, needsYou: false, quota: {}, usage: {} },
    ],
    activeId: null, chatUtamaOpen: false, dashboardOpen: false,
    settings: { theme: 'light', themeId: 'neo', themeEnabled: true, animPaused: false, animIntensity: 1, veilOpacity: 0.84, ambientEffect: 'auto', edgeEffect: 'auto', studioOverrides: {}, wallpaper: null, language: 'id', pollSpeed: 'cepat', autoResleep: true, chatPrefix: true, pixelCompanion: false, followModelAccent: true, motionLevel: 'standard', logoOffset: {}, autoApprove: {} },
    profile: { name: 'Hafiz Khairi', avatar: '' }, version: '0.4.4',
    todayApiCostUsd: 0, todayApiTokens: 0,
    monitor: { sessionsThisWeek: 0, totalSessions: 0, totalMessages: 0, totalOpened: 0, loggedInCount: 2, totalAccounts: 2, warmTabs: 0, sleepingTabs: 0, totalTokens: 0, activeDays: 0, favoriteModel: '-', novelComparison: '', series7: [], heatmap30: [], perAccount: {} },
    automations: [], pendingHandoffs: {}, chatUtama: { recipients: [], transcript: [] },
  },
  snap() { return JSON.parse(JSON.stringify(this.state)); },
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
    reloadAccount: noop, homeAccount: noop, confirmWebLogin: noop, refreshWebQuota: noop,
    refreshAllQuotas: noop, setPersona: noop, ackNeedsYou: noop,
    listSessions: noArr, broadcast: async () => [], testApiConnection: async () => ({ ok: true }),
    pickProjectDir: async () => ({ ok: false, canceled: true }), clearProjectDir: noop,
    listProjectFiles: noArr, setApiModel: noop, setReasoningEffort: noop,
    apiChatGet: noArr, apiChatSend: noop, apiChatStop: noop, apiChatRetry: noop, apiChatClear: noop,
    hotSwapAccount: async () => ({ ok: true }), clearHandoff: noop,
    addAutomation: noop, updateAutomation: noop, toggleAutomation: noop, removeAutomation: noop, runAutomationNow: noop,
    exportBackup: noop, importBackup: noop, pickWallpaper: noop, clearWallpaper: noop,
    chatUtamaRecipients: noop, chatUtamaSend: async () => ({ ok: false }),
    chatUtamaStopSlot: noop, chatUtamaRetrySlot: async () => ({ ok: true }), chatUtamaClear: noop,
    onState: () => {}, onChatUtamaSlot: () => {}, onApiChatProgress: () => {},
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

  const win = new BrowserWindow({ width: 1280, height: 800, show: false });
  const view = new WebContentsView({ webPreferences: { partition: 'test-greybar', contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.contentView.addChildView(view);
  view.setBounds({ x: 0, y: 0, width: 1280, height: 800 });
  await view.webContents.loadURL(base + '/index.html');
  await sleep(1500);
  const js = async (expr) => view.webContents.executeJavaScript(expr, true);

  const info = await js(`(async () => {
    const out = {};
    const list = document.getElementById('account-list');
    const prof = document.getElementById('profile-card');
    const sb = document.getElementById('sidebar');
    const r = (el) => { const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height), left: Math.round(b.left), width: Math.round(b.width) }; };
    out.sidebar = r(sb);
    out.list = r(list);
    out.listScroll = { scrollHeight: list.scrollHeight, clientHeight: list.clientHeight, overflow: list.scrollHeight > list.clientHeight };
    out.listChildren = [...list.children].map((c) => ({ cls: c.className, text: (c.textContent || '').slice(0, 40), rect: r(c), bg: getComputedStyle(c).backgroundColor }));
    out.profile = r(prof);
    out.listBg = getComputedStyle(list).backgroundColor;
    out.listMask = getComputedStyle(list).webkitMaskImage || getComputedStyle(list).maskImage;
    out.sidebarBg = getComputedStyle(sb).backgroundColor;
    // Elemen di titik tengah antara bawah list dan atas profile card.
    const midY = (list.getBoundingClientRect().bottom + prof.getBoundingClientRect().top) / 2;
    const midX = list.getBoundingClientRect().left + list.getBoundingClientRect().width / 2;
    const el = document.elementFromPoint(midX, midY);
    out.midPoint = { x: Math.round(midX), y: Math.round(midY), el: el ? el.tagName + '.' + el.className + ' #' + el.id : null,
      bg: el ? getComputedStyle(el).backgroundColor : null, rect: el ? r(el) : null };
    // Scan vertikal: elemen + warna latar di tiap 10px dari bawah akun ke-2 sampai profile card.
    const items = [...document.querySelectorAll('.account-item')];
    const lastBottom = items.length ? items[items.length - 1].getBoundingClientRect().bottom : 0;
    const scan = [];
    for (let y = Math.round(lastBottom) + 2; y < Math.round(prof.getBoundingClientRect().top); y += 8) {
      const e = document.elementFromPoint(midX, y);
      scan.push({ y, el: e ? (e.tagName + '.' + String(e.className).slice(0, 40)) : null, bg: e ? getComputedStyle(e).backgroundColor : null });
    }
    out.scan = scan;
    out.lastItemBottom = Math.round(lastBottom);
    // Teori bar abu-abu: akun AKTIF punya hard-shadow + translate -> overflow
    // horizontal -> scrollbar horizontal di bawah list. Cek scrollWidth.
    const first = document.querySelector('.account-item');
    out.before = { scrollW: list.scrollWidth, clientW: list.clientWidth, scrollH: list.scrollHeight, clientH: list.clientHeight };
    if (first) first.classList.add('active');
    await new Promise((r) => setTimeout(r, 300));
    out.afterActive = { scrollW: list.scrollWidth, clientW: list.clientWidth, hOverflow: list.scrollWidth > list.clientWidth };
    // Hover juga: actions muncul -> lebar bertambah?
    if (first) first.classList.add('hover-test');
    out.hoverSim = { scrollW: list.scrollWidth, clientW: list.clientWidth };
    return out;
  })()`);
  console.log(JSON.stringify(info, null, 2));
  const shot = await view.webContents.capturePage();
  fs.writeFileSync('/tmp/greybar.png', shot.toPNG());
  console.log('SHOT /tmp/greybar.png');
  app.quit();
}
process.on('unhandledRejection', (e) => { console.error('UNHANDLED', e && e.stack || e); app.exit(2); });
setTimeout(() => { console.error('WATCHDOG TIMEOUT'); app.exit(3); }, 45000).unref();
app.whenReady().then(main).catch((e) => { console.error('MAIN FAIL', e && e.stack || e); app.exit(1); });
