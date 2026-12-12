'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk fix UI v0.4.2:
 * 1) Avatar sidebar tidak tenggelam: dot online harus tampil UTUH di luar
 *    rim foto (bukan terpotong overflow:hidden).
 * 2) Strip 8 logo resmi: 8 item tampil, strip bisa digeser (drag -> scrollLeft).
 * 3) Pill bar simetris: pill model & pill Kuota sama tinggi (44px).
 * 4) Bottom logo bar (v0.4.2, persiapan rework TikTok): kontainer
 *    #cu-bottom-logo-bar ada, strip 8 logo ada DI DALAMNYA (8 item di DOM),
 *    pill "Kuota (2)" tetap tampil; index.html asli juga dicek statis.
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-ui-vm.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { app, BrowserWindow, WebContentsView } = require('electron');

const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
// Foto avatar: data-URI SVG (wajah oranye sederhana) — cukup untuk uji layout.
const PHOTO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="68" height="68"><rect width="68" height="68" fill="#f4a259"/><circle cx="34" cy="26" r="12" fill="#7c4a21"/><rect x="14" y="42" width="40" height="26" rx="10" fill="#7c4a21"/></svg>');
const TL_SRC = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'theme-logic.js'), 'utf8');

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head>
<body data-theme-id="neo" style="background:#f6f1e7">
  <div class="account-item" style="width:300px">
    <span class="prov-tile has-photo"><img src="${PHOTO}" alt="" /><span class="dot on"></span></span>
    <div class="account-meta"><div class="account-name">Muse Ceo</div><div class="account-sub">Muse · web · diam</div></div>
  </div>
  <div class="account-list" id="probe-list" style="width:300px;height:120px">
    <div class="account-item"><span class="prov-tile">Mu</span><div class="account-meta"><div class="account-name">Akun muse 1</div><div class="account-sub">Muse · web · dibuka</div></div></div>
    <div class="account-item"><span class="prov-tile">Cl</span><div class="account-meta"><div class="account-name">Akun claude 2</div><div class="account-sub">Claude · web · diam</div></div></div>
    <div class="account-item"><span class="prov-tile">Ge</span><div class="account-meta"><div class="account-name">Akun gemini 3</div><div class="account-sub">Gemini · web · diam</div></div></div>
  </div>
  <div class="prism-bar" id="cu-bottom-logo-bar" style="width:600px">
    <button type="button" class="prism-pill prism-model-btn"><span class="plogo" data-provider="muse"></span><span class="mono">Muse Ceo (Web)</span><span class="prism-badge tone-muted">Model Web</span></button>
    <div class="plogo-strip" id="strip"></div>
    <button type="button" class="prism-pill prism-quota-btn"><span class="mono">Kuota (2)</span></button>
  </div>
<script>
  ${TL_SRC.replace('</script', '<\\/script')}
  window.__TL = window.HAE_THEME_LOGIC;
  document.getElementById('strip').innerHTML = window.__TL.buildLogoStripHTML('claude');
</script></body></html>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(HTML);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let passed = 0;
  const check = (name, cond, extra) => {
    assert.ok(cond, `${name} — ${extra || ''}`);
    console.log(`ok - ${name}`);
    passed++;
  };
  try {
    const win = new BrowserWindow({ width: 900, height: 700, show: false });
    const view = new WebContentsView({
      webPreferences: { partition: 'test-ui-vm', contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 900, height: 700 });
    await view.webContents.loadURL(base);
    await new Promise((resolve) => {
      if (!view.webContents.isLoading()) return resolve();
      view.webContents.once('did-finish-load', resolve);
      setTimeout(resolve, 10000);
    });
    await sleep(600);

    // 1) Avatar: dot harus tampil utuh di luar rim (tidak terpotong).
    const avatar = await view.webContents.executeJavaScript(`(() => {
      const tile = document.querySelector('.prov-tile');
      const dot = tile.querySelector('.dot');
      const tr = tile.getBoundingClientRect();
      const dr = dot.getBoundingClientRect();
      const cx = dr.left + dr.width / 2, cy = dr.top + dr.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return {
        tile: { r: tr.right, b: tr.bottom, w: tr.width },
        dot: { w: dr.width, h: dr.height, right: dr.right, bottom: dr.bottom },
        dotSticksOut: dr.right > tr.right + 1 || dr.bottom > tr.bottom + 1,
        hitIsDot: !!hit && hit.classList.contains('dot'),
        dotVisibleSize: dr.width >= 10 && dr.height >= 10,
      };
    })()`, true);
    check('dot online tampil utuh (ukuran penuh >= 10px)', avatar.dotVisibleSize, JSON.stringify(avatar.dot));
    check('dot menjorok keluar rim foto (tidak tenggelam di dalam)', avatar.dotSticksOut, JSON.stringify(avatar));
    check('titik tengah dot bisa diklik (tidak tertutup foto)', avatar.hitIsDot, JSON.stringify(avatar));

    // 2) Strip: 8 logo resmi + drag geser strip.
    const strip = await view.webContents.executeJavaScript(`(() => {
      const s = document.getElementById('strip');
      return {
        count: s.querySelectorAll('[data-logo-id]').length,
        active: !!s.querySelector('[data-logo-id="claude"].on'),
        scrollW: s.scrollWidth, clientW: s.clientWidth,
      };
    })()`, true);
    check('strip memuat 8 logo resmi', strip.count === 8, `count=${strip.count}`);
    check('logo aktif (claude) ditandai .on', strip.active, JSON.stringify(strip));
    check('strip bisa di-scroll (konten lebih lebar dari wadah)', strip.scrollW > strip.clientW, JSON.stringify(strip));
    const drag = await view.webContents.executeJavaScript(`(() => {
      const s = document.getElementById('strip');
      s.scrollLeft = 60;
      return { scrollLeft: s.scrollLeft };
    })()`, true);
    // Handler drag pointer tinggal di app.js renderLogoStrip (dicek statis
    // di test-theme.js); di sini dibuktikan mekanisme scroll strip-nya.
    check('strip bisa di-scroll (scrollLeft berubah)', drag.scrollLeft > 0, JSON.stringify(drag));

    // 3) Simetri pill: tinggi pill model == tinggi pill Kuota.
    const pills = await view.webContents.executeJavaScript(`(() => {
      const m = document.querySelector('.prism-model-btn').getBoundingClientRect();
      const q = document.querySelector('.prism-quota-btn').getBoundingClientRect();
      return { modelH: m.height, quotaH: q.height };
    })()`, true);
    check('pill model & pill Kuota sama tinggi', Math.abs(pills.modelH - pills.quotaH) < 1, JSON.stringify(pills));
    check('pill setinggi 48px', pills.modelH === 48 && pills.quotaH === 48, JSON.stringify(pills));

    // 4) Bottom logo bar: kontainer tunggal, 8 logo di DOM di dalamnya,
    //    pill Kuota (2) tetap tampil — persiapan rework TikTok (v0.4.2).
    const bottomBar = await view.webContents.executeJavaScript(`(() => {
      const bar = document.getElementById('cu-bottom-logo-bar');
      const strip = document.getElementById('strip');
      const quota = document.querySelector('.prism-quota-btn .mono');
      return {
        barExists: !!bar,
        barIsPrismBar: !!bar && bar.classList.contains('prism-bar'),
        stripInsideBar: !!bar && !!strip && bar.contains(strip),
        logoCount: bar ? bar.querySelectorAll('[data-logo-id]').length : 0,
        logoIds: bar ? [...bar.querySelectorAll('[data-logo-id]')].map((el) => el.dataset.logoId) : [],
        quotaText: quota ? quota.textContent.trim() : null,
      };
    })()`, true);
    check('kontainer #cu-bottom-logo-bar ada', bottomBar.barExists, JSON.stringify(bottomBar));
    check('kontainer tetap .prism-bar (CSS lama berlaku, nol ubah visual)', bottomBar.barIsPrismBar, JSON.stringify(bottomBar));
    check('strip 8 logo ada DI DALAM bottom bar', bottomBar.stripInsideBar, JSON.stringify(bottomBar));
    check('8 logo ada di DOM dalam bottom bar', bottomBar.logoCount === 8, `count=${bottomBar.logoCount} ids=${bottomBar.logoIds.join(',')}`);
    check('pill Kuota (2) tetap tampil', bottomBar.quotaText === 'Kuota (2)', JSON.stringify(bottomBar));

    // 4b) Statis: index.html asli — strip + pill Kuota memang di dalam
    //     #cu-bottom-logo-bar (bukan nyasar di luar bar).
    const realHtml = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
    const iBar = realHtml.indexOf('id="cu-bottom-logo-bar"');
    const iStrip = realHtml.indexOf('id="cu-logo-strip"');
    const iQuota = realHtml.indexOf('id="cu-quota-btn"');
    const iApiBar = realHtml.indexOf('id="api-bottom-logo-bar"');
    check('index.html: #cu-bottom-logo-bar ada', iBar !== -1, `iBar=${iBar}`);
    check('index.html: #cu-logo-strip di dalam #cu-bottom-logo-bar', iBar !== -1 && iStrip > iBar, `iBar=${iBar} iStrip=${iStrip}`);
    check('index.html: #cu-quota-btn di dalam #cu-bottom-logo-bar', iBar !== -1 && iQuota > iBar, `iBar=${iBar} iQuota=${iQuota}`);
    check('index.html: #api-bottom-logo-bar ada (slot API ikut disiapkan)', iApiBar !== -1, `iApiBar=${iApiBar}`);

    // 5) Bar abu-abu kosong di atas profile card (v0.4.3): baris akun yang
    //    terpotong tepi bawah .account-list harus di-fade, bukan berakhir
    //    di garis keras — mask-image gradien di 36px terbawah list.
    const listFade = await view.webContents.executeJavaScript(`(() => {
      const list = document.getElementById('probe-list');
      const cs = getComputedStyle(list);
      return { mask: cs.maskImage || cs.webkitMaskImage || '' };
    })()`, true);
    check('account-list punya fade bawah (mask-image gradien)', /linear-gradient/.test(listFade.mask), JSON.stringify(listFade));
    check('fade bawah panjang-tetap ~36px (tidak tergantung tinggi jendela)', /36px/.test(listFade.mask), JSON.stringify(listFade));

    try { view.webContents.destroy(); } catch (_) {}
    console.log(`\nSemua ${passed} tes integrasi UI VM lolos.`);
  } finally {
    server.close();
  }
  app.quit();
}

app.whenReady().then(() => main().catch((e) => { console.error('FAIL -', e.message); app.exit(1); }));
