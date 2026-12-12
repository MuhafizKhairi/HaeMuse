'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk fix ekstraksi balasan v0.4.2
 * (regresi 12 Des 22:18 WIB: "(blok: 0, ekor: 0 karakter, root: BODY.)").
 * Fixture meniru DOM muse.ai kasus terburuk: TIDAK ADA <main>, komposer
 * position:fixed di dalam wrapper display:contents (offsetParent null),
 * seluruh chat dibungkus <form>, sidebar <nav> berisi daftar sesi.
 * replySnapshotScript diambil LANGSUNG dari main.js (bukan salinan) lewat
 * ekstraksi sumber, lalu dijalankan di halaman fixture via Electron.
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-reply-vm.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { app, WebContentsView } = require('electron');
const { pickReply } = require('../reply-logic');

const SENT = '[Chat Utama HaeMuse] tes apakah sudah normal';
const REPLY = 'Sudah normal, Hafiz! Balasan ini harus terbaca oleh HaeMuse.';

function chatPage(extraMsgs) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin: 0; font-family: sans-serif; }
    .sidebar { width: 200px; float: left; }
    .chat-col { margin-left: 210px; min-height: 600px; }
    .composer-wrap { display: contents; }
    .composer { position: fixed; bottom: 0; left: 210px; right: 0; }
  </style></head><body>
  <nav class="sidebar"><ul class="session-list">
    <li class="session-item">Generate image of cat</li>
    <li class="session-item">Cek api Otakudesu</li>
    <li class="session-item">Buat animasi stickman</li>
  </ul></nav>
  <form id="chat-form"><div class="chat-col">
    <div class="message assistant"><p>Hai halo juga, Hafiz! Masih di sini, CEO standby.</p></div>
    ${extraMsgs}
  </div>
  <div class="composer-wrap"><div class="composer"><textarea placeholder="Tulis pesan..."></textarea></div></div>
  </form></body></html>`;
}
const BASELINE_HTML = chatPage('');
const LIVE_HTML = chatPage(
  `<div class="message user"><p>${SENT}</p></div>` +
  `<div class="message assistant"><p>${REPLY}</p></div>`,
);

// v0.4.4-dev (muse-switcher site-adapters): pesan HANYA ditandai
// data-message-author-role, tanpa class "message assistant" — roleOf
// harus tetap mengenali asisten dari atribut kanonik React itu.
function rolePage(extraMsgs) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin: 0; font-family: sans-serif; }
    .sidebar { width: 200px; float: left; }
    .chat-col { margin-left: 210px; min-height: 600px; }
    .composer-wrap { display: contents; }
    .composer { position: fixed; bottom: 0; left: 210px; right: 0; }
  </style></head><body>
  <nav class="sidebar"><ul class="session-list">
    <li class="session-item">Generate image of cat</li>
  </ul></nav>
  <form id="chat-form"><div class="chat-col">
    <div data-message-author-role="assistant"><p>Hai halo juga, Hafiz! Masih di sini, CEO standby.</p></div>
    ${extraMsgs}
  </div>
  <div class="composer-wrap"><div class="composer"><textarea placeholder="Tulis pesan..."></textarea></div></div>
  </form></body></html>`;
}
const ROLE_BASE_HTML = rolePage('');
const ROLE_LIVE_HTML = rolePage(
  `<div data-message-author-role="user"><p>${SENT}</p></div>` +
  `<div data-message-author-role="assistant"><p>${REPLY}</p></div>`,
);

// Ambil kode ASLI dari main.js (bukan salinan): PAGE_HELPERS,
// CHAT_EXCLUDED_SEL, dan replySnapshotScript.
function loadSnapshotFn() {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const helpersLit = src.match(/const PAGE_HELPERS = (`[\s\S]*?`);/);
  assert.ok(helpersLit, 'PAGE_HELPERS tidak ditemukan di main.js');
  const PAGE_HELPERS = eval(helpersLit[1]); // eslint-disable-line no-eval
  const exclExpr = src.match(/const CHAT_EXCLUDED_SEL = (\[[\s\S]*?\]\.join\(', '\));/);
  assert.ok(exclExpr, 'CHAT_EXCLUDED_SEL tidak ditemukan di main.js');
  const CHAT_EXCLUDED_SEL = eval(exclExpr[1]); // eslint-disable-line no-eval
  const start = src.indexOf('function replySnapshotScript');
  const end = src.indexOf('\nfunction broadcastScript');
  assert.ok(start > 0 && end > start, 'replySnapshotScript tidak ditemukan di main.js');
  const fnSrc = src.slice(start, end);
  return new Function('PAGE_HELPERS', 'CHAT_EXCLUDED_SEL', fnSrc + '\nreturn replySnapshotScript;')(
    PAGE_HELPERS, CHAT_EXCLUDED_SEL);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    if (req.url === '/live') res.end(LIVE_HTML);
    else if (req.url === '/role-base') res.end(ROLE_BASE_HTML);
    else if (req.url === '/role-live') res.end(ROLE_LIVE_HTML);
    else res.end(BASELINE_HTML);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const replySnapshotScript = loadSnapshotFn();
  let passed = 0;
  const check = (name, cond, extra) => {
    assert.ok(cond, `${name} — ${extra || ''}`);
    console.log(`ok - ${name}`);
    passed++;
  };
  try {
    const view = new WebContentsView({
      webPreferences: { partition: 'test-reply-vm', contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    try { view.webContents.setBackgroundThrottling(false); } catch (_) {}
    const loadPage = async (url) => {
      await view.webContents.loadURL(url);
      await new Promise((resolve) => {
        if (!view.webContents.isLoading()) return resolve();
        view.webContents.once('did-finish-load', resolve);
        setTimeout(resolve, 10000);
      });
      await sleep(400);
    };
    await loadPage(`${base}/base`);
    const baseSnap = await view.webContents.executeJavaScript(replySnapshotScript(), true);
    check('baseline snapshot: root BUKAN BODY (kontainer chat ketemu)', baseSnap.diag.root !== 'BODY.', `root=${baseSnap.diag.root}`);
    check('baseline snapshot: blok lama terbaca', baseSnap.blocks.length >= 1, `blok=${baseSnap.blocks.length}`);
    check('baseline snapshot: ekor tidak kosong', baseSnap.diag.tailLen > 0, `ekor=${baseSnap.diag.tailLen}`);

    await loadPage(`${base}/live`);
    const liveSnap = await view.webContents.executeJavaScript(replySnapshotScript(), true);
    check('live snapshot: blok >= 3 (lama + gema + balasan baru)', liveSnap.blocks.length >= 3, `blok=${liveSnap.blocks.length}`);
    check('live snapshot: ekor tidak kosong', liveSnap.diag.tailLen > 0, `ekor=${liveSnap.diag.tailLen}`);
    check('live snapshot: komposer fixed ketemu (shown, bukan offsetParent)', liveSnap.diag.composerFound === true, `composerFound=${liveSnap.diag.composerFound}`);
    const reply = pickReply(liveSnap, baseSnap, SENT);
    check('pickReply kembalikan balasan baru (bukan daftar sesi)', !!reply && reply.includes('Sudah normal'), `reply=${String(reply).slice(0, 80)}`);
    check('pickReply TIDAK kembalikan judul daftar sesi', !reply || !/Generate image of cat|Cek api Otakudesu/.test(reply), `reply=${String(reply).slice(0, 80)}`);

    // Mode longgar juga harus bekerja (tangga darurat).
    const relaxedSnap = await view.webContents.executeJavaScript(replySnapshotScript(true), true);
    check('mode longgar: blok tetap terbaca', relaxedSnap.blocks.length >= 3, `blok=${relaxedSnap.blocks.length}`);
    const replyRelaxed = pickReply(relaxedSnap, baseSnap, SENT);
    check('mode longgar: pickReply tetap kembalikan balasan', !!replyRelaxed && replyRelaxed.includes('Sudah normal'), `reply=${String(replyRelaxed).slice(0, 80)}`);

    // Atribut data-message-author-role saja (tanpa class pesan).
    await loadPage(`${base}/role-base`);
    const roleBaseSnap = await view.webContents.executeJavaScript(replySnapshotScript(), true);
    await loadPage(`${base}/role-live`);
    const roleLiveSnap = await view.webContents.executeJavaScript(replySnapshotScript(), true);
    check('role-attr: blok live >= 3', roleLiveSnap.blocks.length >= 3, `blok=${roleLiveSnap.blocks.length}`);
    check('role-attr: balasan baru ber-role assistant',
      roleLiveSnap.blocks.some((b) => b.role === 'assistant' && b.t.includes('Sudah normal')),
      `blok=${JSON.stringify(roleLiveSnap.blocks.map((b) => b.role))}`);
    const roleReply = pickReply(roleLiveSnap, roleBaseSnap, SENT);
    check('role-attr: pickReply kembalikan balasan baru', !!roleReply && roleReply.includes('Sudah normal'), `reply=${String(roleReply).slice(0, 80)}`);

    try { view.webContents.destroy(); } catch (_) {}
    console.log(`\nSemua ${passed} tes integrasi balasan VM lolos.`);
  } finally {
    server.close();
  }
  app.quit();
}

app.whenReady().then(() => main().catch((e) => { console.error('FAIL -', e.message); app.exit(1); }));
