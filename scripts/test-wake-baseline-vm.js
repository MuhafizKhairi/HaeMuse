'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk bug 13 Des 07:49 WIB:
 * Axiom tidur kalau tidak dibuka beberapa menit, lalu setelah dibangunkan
 * slot menampilkan DUMP RIWAYAT LAMA sebagai "balasan", bukan balasan baru.
 *
 * Dua lapis perbaikan yang diuji di sini (end-to-end di Electron):
 *  1. Baseline STABIL (main.js runChatUtamaSlot): cold load SPA me-render
 *     riwayat bertahap — snapshot pertama yang tidak kosong itu SEPARUH
 *     riwayat. Baseline baru diterima kalau dua snapshot berurutan
 *     identik (baselineSignature). Fixture halaman streaming: 1 blok lama
 *     dulu, lalu +1 blok tiap ~700 mdtk sampai 5 blok, lalu stabil.
 *     Baseline yang diterima HARUS berisi ke-5 blok lama.
 *  2. pickReply tidak mengembalikan dump lama (reply-logic.js jalur D):
 *     dengan baseline stabil, snapshot live (riwayat lengkap + gema +
 *     balasan baru) harus menghasilkan balasan baru saja — dan sebelum
 *     balasan baru render, pickReply harus null (polling menunggu),
 *     bukan dump riwayat lama.
 *
 * replySnapshotScript diambil LANGSUNG dari main.js (bukan salinan),
 * seperti scripts/test-reply-vm.js.
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-wake-baseline-vm.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { app, WebContentsView } = require('electron');
const { pickReply, baselineSignature } = require('../reply-logic');

const SENT = '[Chat Utama HaeMuse] pagi, silahkan tambah ke sumber urip 7 acak sekarang';
const NEW_REPLY = 'Pagi! Sudah ditambah 7 acak ke Sumber Urip.';
const OLD_TEXTS = [
  'tolong refill followers JualFollowers 1000',
  'CS nya slow respon banget',
  'Doraemon lucu banget wkwk',
  'oke nanti ku cek',
  'makasih ya',
];

function streamPage() {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin: 0; font-family: sans-serif; }
    .sidebar { width: 200px; float: left; }
    .chat-col { margin-left: 210px; min-height: 600px; }
    .composer-wrap { display: contents; }
    .composer { position: fixed; bottom: 0; left: 210px; right: 0; }
  </style></head><body>
  <nav class="sidebar"><ul class="session-list">
    <li class="session-item">Refill followers</li>
    <li class="session-item">Doraemon</li>
  </ul></nav>
  <form id="chat-form"><div class="chat-col" id="chat-col">
    <div class="message user"><p>${OLD_TEXTS[0]}</p></div>
  </div>
  <div class="composer-wrap"><div class="composer"><textarea placeholder="Tulis pesan..."></textarea></div></div>
  </form><script>
    // Cold load SPA: riwayat mengalir masuk bertahap, bukan sekaligus.
    const rest = ${JSON.stringify(OLD_TEXTS.slice(1))};
    const roles = ['user', 'assistant', 'assistant', 'user'];
    let i = 0;
    const iv = setInterval(() => {
      if (i >= rest.length) { clearInterval(iv); return; }
      const d = document.createElement('div');
      d.className = 'message ' + roles[i];
      const p = document.createElement('p');
      p.textContent = rest[i];
      d.appendChild(p);
      document.getElementById('chat-col').appendChild(d);
      i++;
    }, 700);
  </script></body></html>`;
}

function livePage(withReply) {
  const olds = OLD_TEXTS.map((t, i) =>
    `<div class="message ${i % 2 === 0 ? 'user' : 'assistant'}"><p>${t}</p></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body { margin: 0; font-family: sans-serif; }
    .sidebar { width: 200px; float: left; }
    .chat-col { margin-left: 210px; min-height: 600px; }
    .composer-wrap { display: contents; }
    .composer { position: fixed; bottom: 0; left: 210px; right: 0; }
  </style></head><body>
  <nav class="sidebar"><ul class="session-list">
    <li class="session-item">Refill followers</li>
    <li class="session-item">Doraemon</li>
  </ul></nav>
  <form id="chat-form"><div class="chat-col">
    ${olds}
    <div class="message user"><p>${SENT}</p></div>
    ${withReply ? `<div class="message assistant"><p>${NEW_REPLY}</p></div>` : ''}
  </div>
  <div class="composer-wrap"><div class="composer"><textarea placeholder="Tulis pesan..."></textarea></div></div>
  </form></body></html>`;
}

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
    if (req.url === '/stream') res.end(streamPage());
    else if (req.url === '/live') res.end(livePage(true));
    else if (req.url === '/live-noreply') res.end(livePage(false));
    else res.end(streamPage());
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
      webPreferences: { partition: 'test-wake-baseline-vm', contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    try { view.webContents.setBackgroundThrottling(false); } catch (_) {}
    const loadPage = async (url) => {
      // loadURL() sendiri resolve saat halaman selesai dimuat — JANGAN
      // menunggu did-finish-load lagi sesudahnya: event itu bisa sudah
      // lewat sebelum listener dipasang, lalu jatuh ke fallback 10 dtk
      // dan riwayat streaming keburu lengkap semua (tes ini butuh
      // snapshot PERTAMA yang masih separuh).
      await view.webContents.loadURL(url);
      await sleep(150);
    };
    const snap = async () => view.webContents.executeJavaScript(replySnapshotScript(), true);

    // ---------- 1. Cold load: riwayat mengalir masuk bertahap ----------
    await loadPage(`${base}/stream`);
    const first = await snap();
    check('wake: snapshot pertama cuma separuh riwayat (1 blok lama)',
      first.blocks.length === 1, `blok=${first.blocks.length}`);

    // Loop stabilitas baseline — LOGIKA YANG SAMA dengan runChatUtamaSlot
    // di main.js: terima baseline hanya kalau dua snapshot berurutan
    // identik (baselineSignature), maks 8 percobaan, jeda 800 mdtk.
    let baseline = null;
    let prevSig = null;
    let stable = false;
    for (let attempt = 0; attempt < 8; attempt++) {
      const s = await snap();
      if (s && Array.isArray(s.blocks) && s.blocks.length > 0) {
        const sig = baselineSignature(s);
        if (sig === prevSig) { baseline = s; stable = true; break; }
        prevSig = sig;
        baseline = s;
      } else {
        prevSig = null;
      }
      if (attempt < 7) await sleep(800);
    }
    check('wake: baseline mencapai stabil (dua snapshot berurutan identik)', stable === true);
    check('wake: baseline stabil berisi SEMUA 5 blok riwayat lama',
      baseline && baseline.blocks.length === 5, `blok=${baseline && baseline.blocks.length}`);
    check('wake: baseline stabil memuat teks riwayat terakhir',
      baseline && baseline.blocks.some((b) => (b.t || '').includes('makasih ya')),
      JSON.stringify((baseline && baseline.blocks || []).map((b) => b.t)));

    // ---------- 2. Live: riwayat lengkap + gema + balasan baru ----------
    await loadPage(`${base}/live`);
    await sleep(400);
    const liveSnap = await snap();
    const reply = pickReply(liveSnap, baseline, SENT);
    check('wake: pickReply kembalikan balasan baru', !!reply && reply.includes('Sudah ditambah 7 acak'), `reply=${String(reply).slice(0, 80)}`);
    check('wake: balasan TIDAK memuat dump riwayat lama',
      !reply || !/refill followers|slow respon|Doraemon/.test(reply), `reply=${String(reply).slice(0, 80)}`);

    // ---------- 3. Live TANPA balasan baru: polling harus menunggu ----------
    await loadPage(`${base}/live-noreply`);
    await sleep(400);
    const noReplySnap = await snap();
    const noReply = pickReply(noReplySnap, baseline, SENT);
    check('wake: belum ada balasan baru -> null (bukan dump lama)', noReply === null, `reply=${String(noReply).slice(0, 80)}`);

    try { view.webContents.destroy(); } catch (_) {}
    console.log(`\nSemua ${passed} tes bangun-dari-tidur VM lolos.`);
  } finally {
    server.close();
  }
  app.quit();
}

app.whenReady().then(() => main().catch((e) => { console.error('FAIL -', e.message); app.exit(1); }));
