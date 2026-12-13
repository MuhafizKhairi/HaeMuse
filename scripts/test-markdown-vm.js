'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk render Markdown v0.4.4:
 * Balasan bot (API + Chat Utama) harus dirender sebagai Markdown — bold,
 * italic, heading, list, code block/inline, quote, link, tabel — bukan
 * tampil mentah ("**Prompt gambar siap pakai**" harus jadi bold).
 * Adopsi marked v12 (MIT) + DOMPurify v3 (MPL-2.0/Apache-2.0) dari
 * renderer/vendor/ (bukan parser dari nol). Sanitasi: <script>,
 * javascript: URL, dan atribut event harus dibuang.
 * Pesan user tetap esc+br (ketikan sendiri tidak berubah makna); pesan
 * yang masih streaming tetap esc+br (Markdown parsial bisa rusak).
 *
 * Memuat renderer/index.html + app.js ASLI di Electron, dengan window.hae
 * di-stub (pola scripts/test-model-picker-vm.js).
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-markdown-vm.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, WebContentsView } = require('electron');

const ROOT = path.join(__dirname, '..');
const RENDERER = path.join(ROOT, 'renderer');

const MD_BOT = [
  '## Prompt gambar siap pakai',
  'Ini **bold** dan *miring* plus `kode inline`.',
  '',
  '- apel',
  '- jeruk',
  '',
  '```js',
  'const x = 1;',
  '```',
  '',
  '> quote penting',
  '',
  '[Klik di sini](https://example.com)',
  '',
  '| Nama | Nilai |',
  '|---|---|',
  '| A | 1 |',
].join('\n');

const MD_XSS = [
  '<script>alert(1)</script>',
  '[klik jahat](javascript:alert(1))',
  '<img src="x" onerror="alert(1)">',
].join('\n');

const STUB = `<script>
window.__HAE_TEST__ = {
  calls: [],
  state: {
    accounts: [
      { id: 'bansos-api', name: 'Bansos API', kind: 'api', provider: '', avatar: '', model: 'gpt-6.3-astra', loginState: 'ok', loaded: false, ready: false, sending: false, active: true, needsYou: false, quota: {}, usage: {} },
    ],
    activeId: 'bansos-api', chatUtamaOpen: false, dashboardOpen: false,
    settings: { theme: 'dark', themeId: 'neo', themeEnabled: true, animPaused: false, animIntensity: 1, veilOpacity: 0.84, ambientEffect: 'auto', edgeEffect: 'auto', studioOverrides: {}, wallpaper: null, language: 'id', pollSpeed: 'cepat', autoResleep: false, chatPrefix: true, pixelCompanion: false, followModelAccent: true, motionLevel: 'standard', logoOffset: {}, autoApprove: { uploadLink: false, driveStorage: false, sendMessage: false, payment: false, deleteData: false, password: false, otp: false } },
    profile: { name: 'Hafiz', avatar: '' }, version: '0.4.4',
    todayApiCostUsd: 0, todayApiTokens: 0,
    monitor: { sessionsThisWeek: 0, totalSessions: 0, totalMessages: 0, totalOpened: 0, loggedInCount: 1, totalAccounts: 1, warmTabs: 0, sleepingTabs: 0, totalTokens: 0, activeDays: 0, favoriteModel: '-', novelComparison: '', series7: [], heatmap30: [], perAccount: {} },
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
    activateAccount: async (id) => { T.state.activeId = id; T.emitState(); return true; },
    reorderAccounts: noop, unloadAccount: noop, wakeAccount: noop, resetAccount: noop,
    reloadAccount: noop, homeAccount: noop, confirmWebLogin: noop, refreshWebQuota: noop,
    refreshAllQuotas: noop, setPersona: noop, ackNeedsYou: noop,
    listSessions: noArr, broadcast: async () => [],
    testApiConnection: async () => ({ ok: true }),
    pickProjectDir: async () => ({ ok: false, canceled: true }),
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
    view = new WebContentsView({ webPreferences: { partition: 'test-markdown-vm', contextIsolation: true, nodeIntegration: false, sandbox: true } });
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 1100, height: 800 });
    await view.webContents.loadURL(base + '/index.html');
    await sleep(1200);
    const js = async (expr) => view.webContents.executeJavaScript(expr, true);

    // Library termuat.
    let p = await js(`({ marked: typeof window.marked, purify: typeof window.DOMPurify, renderMd: typeof renderMarkdown })`);
    check('lib: marked + DOMPurify + renderMarkdown tersedia', p.marked === 'object' && (p.purify === 'object' || p.purify === 'function') && p.renderMd === 'function', JSON.stringify(p));

    // Isi transkrip API: 1 pesan user + 1 balasan Markdown + 1 pesan XSS.
    await js(`(() => {
      const acc = window.__HAE_TEST__.state.accounts[0];
      apiChatsCache.set(acc.id, [
        { id: 'u1', role: 'user', text: 'tolong **tidak bold** di pesanku', ts: Date.now() },
        { id: 'b1', role: 'assistant', text: ${JSON.stringify(MD_BOT)}, status: 'done', inTokens: 10, outTokens: 20, costUsd: 0, model: 'gpt-6.3-astra', ts: Date.now() },
        { id: 'x1', role: 'assistant', text: ${JSON.stringify(MD_XSS)}, status: 'done', inTokens: 1, outTokens: 1, costUsd: 0, model: 'gpt-6.3-astra', ts: Date.now() },
      ]);
      renderApiTranscript(acc);
      return true;
    })()`);
    await sleep(200);

    const bubbles = await js(`(() => {
      const out = [...document.querySelectorAll('#api-transcript .cu-bubble')].map((b) => b.innerHTML);
      return { count: out.length, user: out[0] || '', bot: out[1] || '', xss: out[2] || '' };
    })()`);
    check('api: 3 bubble tampil', bubbles.count === 3, JSON.stringify(bubbles.count));
    check('api: **bold** jadi <strong>', /<strong>bold<\/strong>/.test(bubbles.bot), bubbles.bot.slice(0, 200));
    check('api: *miring* jadi <em>', /<em>miring<\/em>/.test(bubbles.bot), bubbles.bot.slice(0, 200));
    check('api: heading ## jadi <h2>', /<h2[^>]*>Prompt gambar siap pakai<\/h2>/.test(bubbles.bot), bubbles.bot.slice(0, 200));
    check('api: list jadi <ul> dengan 2 <li>', /<ul>/.test(bubbles.bot) && (bubbles.bot.match(/<li>/g) || []).length >= 2, bubbles.bot.slice(0, 400));
    check('api: code block jadi <pre><code> (const x = 1)', /<pre><code[^>]*>const x = 1;/.test(bubbles.bot), bubbles.bot.slice(0, 600));
    check('api: `kode inline` jadi <code>', /<code>kode inline<\/code>/.test(bubbles.bot), bubbles.bot.slice(0, 300));
    check('api: > quote jadi <blockquote>', /<blockquote>/.test(bubbles.bot) && /quote penting/.test(bubbles.bot), bubbles.bot.slice(0, 600));
    check('api: link tampil + target _blank', /<a href="https:\/\/example\.com"[^>]*target="_blank"[^>]*>Klik di sini<\/a>/.test(bubbles.bot), bubbles.bot.slice(0, 600));
    check('api: tabel jadi <table>', /<table>/.test(bubbles.bot) && /<th>Nama<\/th>/.test(bubbles.bot), bubbles.bot.slice(0, 800));
    check('api: pesan user TIDAK di-Markdown (tetap literal **tidak bold**)', !/<strong>/.test(bubbles.user) && /\*\*tidak bold\*\*/.test(bubbles.user), bubbles.user.slice(0, 200));
    check('xss: <script> dibuang', !/<script/i.test(bubbles.xss), bubbles.xss.slice(0, 300));
    check('xss: javascript: URL dibuang', !/javascript:/i.test(bubbles.xss), bubbles.xss.slice(0, 300));
    check('xss: atribut onerror dibuang', !/onerror/i.test(bubbles.xss), bubbles.xss.slice(0, 300));

    // Jalur Chat Utama: renderSlotHtml untuk slot API yang selesai.
    const slotHtml = await js(`renderSlotHtml({ id: 't1' }, { accountId: 'bansos-api', accountName: 'Bansos API', kind: 'api', status: 'done', text: ${JSON.stringify(MD_BOT)}, inTokens: 10, outTokens: 20, costUsd: 0 })`);
    check('cu-slot: **bold** jadi <strong>', /<strong>bold<\/strong>/.test(slotHtml), slotHtml.slice(0, 200));
    check('cu-slot: code block + tabel tampil', /<pre><code[^>]*>const x = 1;/.test(slotHtml) && /<table>/.test(slotHtml), slotHtml.slice(0, 600));

    // Streaming (running) tetap esc+br, bukan Markdown parsial.
    const runHtml = await js(`renderSlotHtml({ id: 't2' }, { accountId: 'bansos-api', accountName: 'Bansos API', kind: 'api', status: 'running', text: 'parsing **belum', inTokens: 0, outTokens: 0, costUsd: 0 })`);
    check('cu-slot: status running tetap literal (tanpa <strong>)', !/<strong>/.test(runHtml) && /\*\*belum/.test(runHtml), runHtml.slice(0, 200));

    console.log(`\nMARKDOWN: ${passed} lolos, ${failed} gagal`);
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
