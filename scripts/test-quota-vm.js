'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk fix kuota v0.4.1 (regresi 12 Des 22:15 WIB).
 * Meniru refreshWebQuotaViaUsagePage di main.js: view tersembunyi
 * (WebContentsView TIDAK ditambahkan ke contentView) memuat halaman Usage,
 * scrape teksnya, parse dengan parseWebQuotaText.
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron scripts/test-quota-vm.js
 * muse.ai asli tidak bisa dimuat di VM (DNS), jadi dipakai fixture lokal
 * yang meniru DOM/teks halaman Usage Muse dari screenshot Hafiz.
 */
const http = require('http');
const assert = require('assert');
const { app, WebContentsView } = require('electron');
const {
  parseWebQuotaText,
  parseUsageJson,
  quotaInterceptScript,
  subscriptionDetailToQuota,
  scanEmbeddedQuotaScript,
  fetchSubscriptionActionDirect,
  openUsageDialogAndScrapeScript,
  pollScrapeForQuota,
  buildQuotaDiag,
  summarizeQuotaDiag,
  selectQuotaFromScrapes,
} = require('../quota-logic');

// Fixture: teks persis halaman Usage di screenshot 12 Des 22:15 WIB.
const USAGE_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Pengaturan</title></head>
<body><div class="settings">
<h1>Pengaturan</h1><h2>Umum</h2><h3>Penggunaan</h3>
<div class="plan"><div>Paket gratis</div><div>86% digunakan</div>
<div>Batas mingguan diatur ulang pada 14 Des</div></div>
<div class="plan"><div>Token tambahan</div><div>0% digunakan (sisa 50 M token)</div>
<div>Tidak pernah kedaluwarsa</div></div>
</div></body></html>`;
const SETTINGS_NO_QUOTA = `<!doctype html><html><head><meta charset="utf-8"></head>
<body><div class="settings"><h1>Pengaturan</h1><p>Selamat datang di Muse.</p></div></body></html>`;
// SPA: angka Usage baru muncul 2,5 detik setelah load (render async / fetch
// API) — meniru muse.ai live. Scrape sekali setelah 1,5 dtk (cara v0.4.2)
// akan dapat halaman kosong.
const USAGE_SPA_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Pengaturan</title></head>
<body><div class="settings"><h1>Pengaturan</h1><h2>Umum</h2><div id="usage"></div>
<script>setTimeout(() => {
  document.getElementById('usage').innerHTML =
    '<h3>Penggunaan</h3><div class="plan"><div>Paket gratis</div><div>86% digunakan</div>' +
    '<div>Batas mingguan diatur ulang pada 14 Des</div></div>';
}, 2500);</script></div></body></html>`;
// Settings dengan tab: seksi Usage BELUM ADA di DOM sampai tab "Penggunaan"
// diklik — meniru SPA yang me-render seksi on demand. (display:none saja
// tidak cukup: innerText elemen tersembunyi tetap mengembalikan teks di
// Chromium, jadi tes akan lolos tanpa klik.)
const SETTINGS_TABS_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>Pengaturan</title></head>
<body><div class="settings"><h1>Pengaturan</h1>
<nav><button type="button">Umum</button><button type="button" id="tab-usage">Penggunaan</button></nav>
<div id="usage"></div>
<script>document.getElementById('tab-usage').addEventListener('click', () => {
  document.getElementById('usage').innerHTML =
    '<h3>Penggunaan</h3><div class="plan"><div>Paket gratis</div><div>86% digunakan</div>' +
    '<div>Batas mingguan diatur ulang pada 14 Des</div></div>';
});</script></div></body></html>`;

// Salinan scrapeQuotaTextScript() dari main.js (harus dijaga sama).
function scrapeQuotaTextScript() {
  return `(() => {
    const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
    const parts = [norm((document.body && document.body.innerText) || '')];
    for (const el of document.querySelectorAll(
      '[role="dialog"], [class*="usage" i], [class*="plan" i], [class*="settings" i]')) {
      const t = norm(el.innerText || '');
      if (t && t.length > 3 && parts.indexOf(t) === -1) parts.push(t);
    }
    return { ok: true, url: String(location.href || ''), text: parts.join('\\n').slice(0, 16000) };
  })()`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Salinan PAGE_HELPERS + clickUsageSectionScript() + scrapeWebMetaScript()
// dari main.js (harus dijaga sama).
const PAGE_HELPERS = `
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const visible = (el) => !!el && el.offsetParent !== null && !el.disabled;
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const clickables = () => [...document.querySelectorAll(
    'a, button, [role="button"], [role="link"], [role="listitem"], li')].filter(visible);
  const labelOf = (el) => norm(el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.textContent);
`;

function clickUsageSectionScript() {
  return `(() => {
    ${PAGE_HELPERS}
    const USAGE_RE = /^(penggunaan|usage)$/i;
    const GENERAL_RE = /^(general|umum)$/i;
    const pick = (re) => clickables().filter(e => {
      const lab = labelOf(e);
      return lab.length > 0 && lab.length < 40 && re.test(lab);
    });
    let els = pick(USAGE_RE);
    if (!els.length) els = pick(GENERAL_RE);
    if (!els.length) return { ok: true, clicked: false };
    els[0].click();
    return { ok: true, clicked: true };
  })()`;
}

function scrapeWebMetaScript(provider) {
  return `(() => {
    ${PAGE_HELPERS}
    const PROV = ${JSON.stringify(provider || 'muse')};
    const url = String(location.href || '');
    const composer = document.querySelector(
      'textarea[placeholder], textarea, div.ProseMirror[contenteditable="true"], rich-textarea div[contenteditable="true"], div[contenteditable="true"][role="textbox"], div[contenteditable="true"], [role="textbox"]');
    const hasComposer = visible(composer);
    const loginPath = /\\/(login|signin|sign-in|auth|oauth|ServiceLogin)/i.test(url);
    const loginBtn = !hasComposer && clickables().some(e =>
      /^(log\\s*in|sign\\s*in|masuk|continue with google|lanjutkan dengan google)$/i.test(labelOf(e)));
    const needsLogin = !hasComposer && (loginPath || loginBtn);
    const generating = clickables().some(e =>
      /^(stop|berhenti|hentikan|stop response|stop generating)/i.test(labelOf(e)) && labelOf(e).length < 40);
    if (PROV === 'gemini') {
      return {
        ok: true, hasComposer, needsLogin, generating,
        pct: null, resetText: '', statusText: generating ? 'Bekerja' : 'Diam',
      };
    }
    let bodySnippet = '';
    try {
      const parts = [norm((document.body && document.body.innerText) || '')];
      for (const el of document.querySelectorAll(
        '[role="dialog"], [role="menu"], [class*="usage" i], [class*="plan" i], [aria-label*="usage" i], [aria-label*="plan" i], [title*="usage" i]')) {
        const t = norm(el.innerText || '');
        if (t && t.length > 3 && parts.indexOf(t) === -1) parts.push(t);
      }
      bodySnippet = parts.join('\\n').slice(0, 16000);
    } catch (_) {}
    return {
      ok: true,
      hasComposer,
      needsLogin,
      generating,
      bodySnippet,
      statusText: generating ? 'Bekerja' : (hasComposer ? 'Diam' : ''),
    };
  })()`;
}

async function main() {
  const server = http.createServer((req, res) => {
    if (req.url === '/settings/usage') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(USAGE_HTML); }
    else if (req.url === '/settings/usage-spa') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(USAGE_SPA_HTML); }
    else if (req.url === '/settings-tabs') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(SETTINGS_TABS_HTML); }
    else { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(SETTINGS_NO_QUOTA); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  let passed = 0;
  const check = (name, cond, extra) => {
    assert.ok(cond, `${name} — ${extra || ''}`);
    console.log(`ok - ${name}`);
    passed++;
  };
  try {
    // 1) View tersembunyi (detached) bisa load + executeJavaScript.
    const qview = new WebContentsView({
      webPreferences: { partition: 'test-quota-vm', contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    try { qview.webContents.setBackgroundThrottling(false); } catch (_) {}
    // loadURL() sudah menunggu load (lihat main.js) — langsung polling.
    await qview.webContents.loadURL(`${base}/settings/usage`);
    await sleep(500);
    const res = await qview.webContents.executeJavaScript(scrapeQuotaTextScript(), true);
    check('view tersembunyi memuat halaman Usage & scrape kembalikan teks', res && res.ok && res.text.includes('Paket gratis'), JSON.stringify(res).slice(0, 200));
    const p = parseWebQuotaText(res.text, 'muse');
    check('parser baca 86% dari teks hasil scrape view', p.pct === 86, `pct=${p.pct}`);
    check('parser baca reset 14 Des dari teks hasil scrape view', p.resetText.includes('14 Des'), p.resetText);
    check('parser catat token tambahan sisa 50 M', p.additionalTokensText.includes('50 M'), p.additionalTokensText);
    // 2) Fallback kandidat: URL pertama tanpa kuota -> URL kedua menang.
    let won = null;
    for (const u of [`${base}/settings`, `${base}/settings/usage`]) {
      await qview.webContents.loadURL(u);
      await sleep(300);
      const r2 = await qview.webContents.executeJavaScript(scrapeQuotaTextScript(), true);
      const p2 = r2 && r2.text ? parseWebQuotaText(r2.text, 'muse') : null;
      if (p2 && typeof p2.pct === 'number') { won = { url: u, pct: p2.pct }; break; }
    }
    check('fallback URL kandidat: settings tanpa kuota dilewati, usage menang', won && won.pct === 86 && won.url.endsWith('/settings/usage'), JSON.stringify(won));
    // 3) v0.4.3 — SPA: angka Usage baru muncul setelah 2,5 dtk. Polling
    //    sampai ~12 dtk harus menemukannya (cara v0.4.2: scrape sekali
    //    setelah 1,5 dtk -> kosong -> null bisu).
    // loadURL() sudah menunggu load (lihat main.js) — langsung polling.
    await qview.webContents.loadURL(`${base}/settings/usage-spa`);
    const polledSpa = await pollScrapeForQuota(
      () => qview.webContents.executeJavaScript(scrapeQuotaTextScript(), true),
      'muse',
      { maxWaitMs: 12000, intervalMs: 500 },
    );
    check('polling temukan 86% dari SPA yang render-nya tertunda 2,5 dtk', polledSpa.parsed && polledSpa.parsed.pct === 86, JSON.stringify(polledSpa.parsed));
    check('polling catat ronde kosong sebelum angka muncul (diagnosa)', polledSpa.attempts.length >= 2 && polledSpa.attempts[0].pct === null, `ronde=${polledSpa.attempts.length}`);
    // 4) v0.4.3 — tab "Penggunaan": seksi Usage tersembunyi sampai diklik.
    // loadURL() sudah menunggu load (lihat main.js) — langsung polling.
    await qview.webContents.loadURL(`${base}/settings-tabs`);
    let clickedOnce = false;
    const polledTabs = await pollScrapeForQuota(
      () => qview.webContents.executeJavaScript(scrapeQuotaTextScript(), true),
      'muse',
      {
        maxWaitMs: 12000,
        intervalMs: 500,
        onEmpty: async () => {
          if (clickedOnce) return;
          clickedOnce = true;
          await qview.webContents.executeJavaScript(clickUsageSectionScript(), true).catch(() => null);
        },
      },
    );
    check('klik tab Penggunaan tampilkan 86% yang tadinya tersembunyi', polledTabs.parsed && polledTabs.parsed.pct === 86, JSON.stringify(polledTabs.parsed));
    check('klik tab hanya dilakukan sekali per halaman', clickedOnce, '');
    // 5) v0.4.3 — slot akun sendiri sedang DI halaman Usage: scrape gaya
    //    slot (refreshWebMeta) harus baca 86% tanpa hidden view.
    // loadURL() sudah menunggu load (lihat main.js) — langsung polling.
    await qview.webContents.loadURL(`${base}/settings/usage`);
    await sleep(300);
    const meta = await qview.webContents.executeJavaScript(scrapeWebMetaScript('muse'), true);
    const pSlot = meta && meta.bodySnippet ? parseWebQuotaText(meta.bodySnippet, 'muse') : null;
    check('scrape slot di halaman Usage baca 86% (tanpa hidden view)', pSlot && pSlot.pct === 86, `pct=${pSlot && pSlot.pct}`);
    // 6) v0.4.3 — halaman tanpa kuota: fallback kembalikan attempts +
    //    diagnosa menyebut URL & isi halaman, bukan null bisu.
    // loadURL() sudah menunggu load (lihat main.js) — langsung polling.
    await qview.webContents.loadURL(`${base}/settings`);
    await sleep(300);
    const rEmpty = await qview.webContents.executeJavaScript(scrapeQuotaTextScript(), true);
    const sel = selectQuotaFromScrapes([
      { url: `${base}/settings/usage`, finalUrl: `${base}/settings`, text: (rEmpty && rEmpty.text) || '' },
    ], 'muse');
    check('halaman tanpa kuota -> parsed null tapi attempts tercatat', sel.parsed === null && sel.attempts.length === 1, JSON.stringify(sel.attempts[0]).slice(0, 120));
    const diag = buildQuotaDiag(sel.attempts, 'angka kuota tidak muncul di halaman Usage');
    const sum = summarizeQuotaDiag(diag);
    check('diagnosa halaman tanpa kuota sebut URL & isi halaman', sum.includes('/settings') && sum.includes('karakter'), sum);
    const diagEmpty = buildQuotaDiag([{ url: `${base}/settings/usage`, finalUrl: `${base}/settings/usage`, text: '' }], 'halaman kosong');
    check('diagnosa halaman kosong sebut 0 karakter', summarizeQuotaDiag(diagEmpty).includes('0 karakter'), summarizeQuotaDiag(diagEmpty));
    // 7) v0.4.4 — subscription.usage tertanam di dokumen awal (RSC/inline
    //    script): wrapper fetch/XHR tidak melihatnya, jadi scan dokumen
    //    sekali tiap load harus menangkap 86% tanpa hidden view.
    const EMBEDDED_HTML = `<!doctype html><html><head><meta charset="utf-8"></head>
<body><div id="chat">halo</div>
<script id="rsc">{"subscription":{"usage":{"percentUsed":86,"resetsAt":1797206400000,"quotaStatus":"OK"},"tier":{"name":"Free"},"usageRowValueLabel":"86% digunakan","topupBalance":50000000,"topupTotal":50000000}}</script>
</body></html>`;
    server.removeAllListeners('request');
    server.on('request', (req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(EMBEDDED_HTML); });
    await qview.webContents.loadURL(`${base}/chat`);
    await sleep(300);
    const embedded = await qview.webContents.executeJavaScript(scanEmbeddedQuotaScript(), true);
    const pEmb = embedded ? parseUsageJson(embedded) : null;
    check('scan dokumen tertanam tangkap subscription.usage 86% (tanpa hidden view)', pEmb && pEmb.pct === 86, `pct=${pEmb && pEmb.pct}`);
    check('scan dokumen tertanam tangkap reset 14 Des + token tambahan 50 M', pEmb && pEmb.resetText === 'Reset 14 Des' && pEmb.additionalTokensText === 'Token tambahan 0% (sisa 50 M token)', JSON.stringify(pEmb));

    // 8) v0.4.4 — Next.js App Router self.__next_f.push([1,"..."]) + wrapper
    //    quotaInterceptScript(): harus tangkap 86%, reset 14 Des, topup 50M.
    const NEXT_F_HTML = `<!doctype html><html><head><meta charset="utf-8"></head>
<body><div id="chat">halo</div>
<script>(self.__next_f=self.__next_f||[]).push([1,${JSON.stringify('5:["$","$L1",null,{"subscription":{"usage":{"percentUsed":86,"resetsAt":1797206400000,"quotaStatus":"OK"},"usageRowLabel":"Paket gratis","topupBalance":50000000,"topupTotal":50000000}}]\n')}])</script>
</body></html>`;
    server.removeAllListeners('request');
    server.on('request', (req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(NEXT_F_HTML); });
    await qview.webContents.loadURL(`${base}/chat-nextf`);
    await sleep(300);
    await qview.webContents.executeJavaScript(quotaInterceptScript(), true);
    const detailNextF = await qview.webContents.executeJavaScript(`window.__haeQuotaDetail || null`, true);
    const qNextF = subscriptionDetailToQuota(detailNextF);
    check('quotaInterceptScript tangkap self.__next_f tertanam (86%, Reset 14 Des, topup 50 M)',
      qNextF && qNextF.pct === 86 && qNextF.resetText === 'Reset 14 Des' && qNextF.additionalTokensText === 'Token tambahan 0% (sisa 50 M token)',
      JSON.stringify(qNextF));

    // 9) v0.4.4 — ldjx7 (Apache-2.0): discovery bundle + POST server action
    //    fetchSubscriptionAction langsung via HTTP + cookie.
    const ACTION_ID = '40deadbeef1234567890abcdef1234567890abcd';
    server.removeAllListeners('request');
    server.on('request', (req, res) => {
      if (req.method === 'POST' && req.headers['next-action'] === ACTION_ID && (req.headers.cookie || '').includes('muse_sess=ok')) {
        res.writeHead(200, { 'Content-Type': 'text/x-component' });
        res.end('0:{"a":"$@1"}\n1:{"subscription":{"usage":{"percentUsed":86,"resetsAt":1797206400000,"quotaStatus":"OK"},"topupBalance":50000000,"topupTotal":50000000}}\n');
        return;
      }
      if (req.url === '/_next/static/chunks/settings-page.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' });
        res.end(`const ref = createServerReference("${ACTION_ID}", callServer, void 0, void 0, "fetchSubscriptionAction");`);
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!doctype html><html><head><script src="/_next/static/chunks/settings-page.js"></script></head><body>chat</body></html>');
    });
    const directRes = await fetchSubscriptionActionDirect({ origin: base, cookieHeader: 'muse_sess=ok' });
    check('POST fetchSubscriptionAction (ldjx7): discovery + POST kembalikan 86% + Reset 14 Des + topup 50 M',
      directRes.ok && directRes.actionId === ACTION_ID && directRes.parsed.pct === 86
      && directRes.parsed.resetText === 'Reset 14 Des'
      && directRes.parsed.additionalTokensText === 'Token tambahan 0% (sisa 50 M token)',
      JSON.stringify(directRes));

    // 10) v0.4.4 — muse2api (MIT): fallback klik buka dialog Usage di halaman
    //     chat, scrape innerText (potong Usage -> Language), tutup kembali,
    //     dan token tambahan TIDAK hilang saat paket utama 100%.
    const DIALOG_HTML = `<!doctype html><html lang="id"><head><meta charset="utf-8"><style>
      #dlg { display: none; position: fixed; inset: 40px; background: #222; color: #fff; padding: 16px; }
      #dlg.open { display: block; }
    </style></head><body>
      <div id="chat">Halaman chat (tidak ada kuota di sini)</div>
      <button type="button" id="btn-settings" aria-label="Pengaturan">Pengaturan</button>
      <div id="dlg" role="dialog" aria-modal="true">
        <div>Akun 12% profil</div>
        <button type="button" id="tab-usage">Penggunaan</button>
        <button type="button" id="btn-close" aria-label="Tutup">×</button>
        <div id="dlg-body"></div>
      </div>
      <script>
        document.getElementById('btn-settings').addEventListener('click', () => {
          document.getElementById('dlg').classList.add('open');
        });
        document.getElementById('tab-usage').addEventListener('click', () => {
          document.getElementById('dlg-body').innerText =
            'Penggunaan\\nPaket gratis\\n100% digunakan\\nBatas mingguan diatur ulang pada 14 Des\\nToken tambahan\\n0% digunakan (sisa 50 M token)\\nBahasa\\nZoom 15%';
        });
        document.getElementById('btn-close').addEventListener('click', () => {
          document.getElementById('dlg').classList.remove('open');
        });
      </script>
    </body></html>`;
    server.removeAllListeners('request');
    server.on('request', (req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(DIALOG_HTML); });
    await qview.webContents.loadURL(`${base}/chat-dialog`);
    await sleep(300);
    const dlgRes = await qview.webContents.executeJavaScript(openUsageDialogAndScrapeScript(), true);
    const dlgParsed = dlgRes && dlgRes.text ? parseWebQuotaText(dlgRes.text, 'muse') : null;
    const dlgStillOpen = await qview.webContents.executeJavaScript(`document.getElementById('dlg').classList.contains('open')`, true);
    check('fallback dialog-klik (muse2api): baca 100% + Reset 14 Des + Token tambahan 0% (sisa 50 M token) & tutup dialog',
      dlgRes && dlgRes.ok && dlgParsed && dlgParsed.pct === 100
      && dlgParsed.resetText === 'Reset 14 Des'
      && dlgParsed.additionalTokensText === 'Token tambahan 0% (sisa 50 M token)'
      && dlgStillOpen === false,
      JSON.stringify({ dlgRes: dlgRes && { ok: dlgRes.ok, len: (dlgRes.text || '').length }, dlgParsed, dlgStillOpen }));

    try { qview.webContents.destroy(); } catch (_) {}
    console.log(`\nSemua ${passed} tes integrasi kuota VM lolos.`);
  } finally {
    server.close();
  }
  app.quit();
}

app.whenReady().then(() => main().catch((e) => { console.error('FAIL -', e.message); app.exit(1); }));
