'use strict';
/*
 * HaeMuse — Tes VM status kerja + anti-tidur (v0.4.4-dev).
 * Pola muse-switcher (MIT) & ldjx7 (Apache-2.0), ditulis ulang di
 * status-logic.js / quota-logic.js. Dijalankan di Electron asli + fixture
 * lokal (muse.ai tidak resolve di VM):
 *   xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-status-vm.js
 * Cek: probe tombol Stop -> working/idle/needs_auth; rAF watchdog
 * terpasang + idempotent; wrapper fetch tangkap subscription.usage dari
 * halaman (bukan cuma dari URL endpoint); resume reflow jalan.
 */
const http = require('http');
const path = require('path');
const assert = require('assert');
const { app, WebContentsView } = require('electron');
const {
  botStatusProbeScript,
  rafWatchdogScript,
  resumeReflowScript,
  slotKeepAliveInitScript,
  wakeAndSettleScript,
  museSessionKeepAliveScript,
} = require('../status-logic');
const { quotaInterceptScript } = require('../quota-logic');

const WORKING_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <main><div class="chat"><p>Halo Hafiz</p></div></main>
  <div class="composer"><button type="button" aria-label="Stop generating">Stop</button></div>
  <div id="usage-out">belum</div>
  <button type="button" id="refetch">Cek ulang usage</button>
  <script>
    document.getElementById('refetch').addEventListener('click', async () => {
      try {
        const r = await fetch('/api/subscription/usage', { headers: { accept: 'application/json' } });
        const j = await r.json();
        document.getElementById('usage-out').textContent = 'usage:' + (j.subscription && j.subscription.usage && j.subscription.usage.percentUsed);
      } catch (e) { document.getElementById('usage-out').textContent = 'gagal'; }
    });
  </script>
</body></html>`;

const IDLE_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <main><div class="chat"><p>Halo Hafiz</p></div></main>
  <div class="composer"><textarea placeholder="Tulis pesan..."></textarea></div>
</body></html>`;

const AUTH_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body>
  <main><div class="chat"><p>Halo Hafiz</p></div></main>
  <script>window.__museHasPendingApproval = () => true;</script>
</body></html>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  let vmWakeHits = 0;
  const server = http.createServer((req, res) => {
    if (req.url === '/api/session') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'assigned', vm_id: 'vm-test-1', vm_state: 'RUNNING' }));
      return;
    }
    if (req.url === '/api/hatch/vm/wake' && req.method === 'POST') {
      vmWakeHits++;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.url === '/api/subscription/usage') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        subscription: {
          usageRowLabel: 'Paket gratis',
          usage: { state: 'LIMITED', percentUsed: 86, resetsAt: new Date('2026-12-14T00:00:00Z').getTime() },
        },
      }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    if (req.url === '/idle') res.end(IDLE_HTML);
    else if (req.url === '/auth') res.end(AUTH_HTML);
    else res.end(WORKING_HTML);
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
    const view = new WebContentsView({
      webPreferences: { partition: 'test-status-vm', contextIsolation: true, nodeIntegration: false, sandbox: true },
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
    const evalJs = (script) => view.webContents.executeJavaScript(script, true);

    // 1. Halaman dengan tombol Stop -> working.
    await loadPage(`${base}/working`);
    check('probe VM: tombol Stop terlihat -> working', (await evalJs(botStatusProbeScript())) === 'working');

    // 2. rAF watchdog terpasang + idempotent.
    const raf1 = await evalJs(rafWatchdogScript());
    check('rafWatchdog VM: terpasang', raf1.ok === true && raf1.already === false);
    check('rafWatchdog VM: __haeRafInstalled true',
      (await evalJs('(() => !!window.__haeRafInstalled)()')) === true);
    const raf2 = await evalJs(rafWatchdogScript());
    check('rafWatchdog VM: injeksi kedua already', raf2.already === true);

    // 3. Wrapper fetch tangkap subscription.usage dari respons halaman.
    const qi1 = await evalJs(quotaInterceptScript());
    check('quotaIntercept VM: terpasang', qi1.ok === true && qi1.already === false);
    await evalJs(`(() => { document.getElementById('refetch').click(); return true; })()`);
    await sleep(600);
    const detail = await evalJs('(() => window.__haeQuotaDetail || null)()');
    check('quotaIntercept VM: detail kuota 86% dari fetch halaman',
      detail && detail.planUsedPercent === 86, `detail=${JSON.stringify(detail)}`);
    check('quotaIntercept VM: label paket gratis',
      detail && detail.planLabel === 'Paket gratis');
    check('quotaIntercept VM: cache localStorage terisi',
      (await evalJs(`(() => { try { return !!localStorage.getItem('__hae_cached_quota_detail__'); } catch (_) { return false; } })()`)) === true);
    check('quotaIntercept VM: halaman sendiri baca usage 86',
      (await evalJs(`(() => document.getElementById('usage-out').textContent)()`)) === 'usage:86');

    // 4. Resume reflow + keep-alive visibility/WebSocket guard + wake nudge + Muse session/VM keep-alive.
    check('resumeReflow VM: ok', (await evalJs(resumeReflowScript())).ok === true);
    const ka1 = await evalJs(slotKeepAliveInitScript());
    const ka2 = await evalJs(slotKeepAliveInitScript());
    check('slotKeepAliveInit VM: terpasang + idempotent',
      ka1.ok === true && ka1.already === false && ka2.already === true);
    const visCheck = await evalJs('(() => ({ hidden: document.hidden, vis: document.visibilityState }))()');
    check('slotKeepAliveInit VM: document.hidden=false & visibilityState=visible',
      visCheck.hidden === false && visCheck.vis === 'visible', JSON.stringify(visCheck));
    const wakeRes = await evalJs(wakeAndSettleScript());
    check('wakeAndSettle VM: ok & tidak false-positive connecting',
      wakeRes && wakeRes.ok === true && wakeRes.connecting === false, JSON.stringify(wakeRes));
    const sessKa = await evalJs(museSessionKeepAliveScript());
    check('museSessionKeepAlive VM: GET /api/session + POST /api/hatch/vm/wake sukses',
      sessKa && sessKa.ok === true && sessKa.vmId === 'vm-test-1' && sessKa.wakeRequested === true && vmWakeHits === 1,
      `sessKa=${JSON.stringify(sessKa)} vmWakeHits=${vmWakeHits}`);

    // 5. Tanpa tombol Stop -> idle.
    await loadPage(`${base}/idle`);
    check('probe VM: tanpa Stop -> idle', (await evalJs(botStatusProbeScript())) === 'idle');

    // 6. Prompt otorisasi halaman -> needs_auth.
    await loadPage(`${base}/auth`);
    check('probe VM: __museHasPendingApproval -> needs_auth',
      (await evalJs(botStatusProbeScript())) === 'needs_auth');

    try { view.webContents.destroy(); } catch (_) {}
    console.log(`\nSemua ${passed} tes integrasi status VM lolos.`);
  } finally {
    server.close();
  }
  app.quit();
}

app.whenReady().then(() => main().catch((e) => { console.error('FAIL -', e.message); app.exit(1); }));
