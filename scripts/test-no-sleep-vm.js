'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk bug 13 Des 11:07 WIB:
 * Axiom masih "mati" kalau lama tidak dibuka, padahal auto-tidur sudah
 * dihapus total di v0.4.5 (maybeResleep/reclaimIdleViews dihapus, semua
 * view tetap loaded).
 *
 * Akar masalah yang ditemukan: layoutViews() masih memanggil
 * setVisible(false) untuk view idle — di macOS WebKit me-throttle view
 * tersembunyi + SPA muse.ai menghentikan koneksi live-nya saat
 * document.visibilityState = hidden. View tidak di-unload, tapi halaman di
 * dalamnya effectively mati: timer React stall, probe 5 detik tidak bisa
 * bicara dengan halaman, dan saat dibuka lagi slot tampak blank/stale.
 *
 * Perbaikan (v0.4.6) yang diuji di sini, end-to-end di Electron+Xvfb:
 *  1. slotViewPlacement() (status-logic.js, dipakai layoutViews di main.js)
 *     TIDAK PERNAH mengembalikan visible:false — view idle digeser ke luar
 *     layar (x: -10000) tapi tetap visible.
 *  2. View "Axiom" yang didiamkan 5 detik di luar layar (simulasi lama tidak
 *     dibuka) tetap document.visibilityState = 'visible', timer-nya tetap
 *     jalan full-rate, dan isinya tetap bisa dibaca probe (slotAliveScript
 *     bodyLen > 0) — tanpa reload, tanpa klik manual.
 *  3. Kontrol: view yang di-setVisible(false) seperti kode lama melaporkan
 *     document.visibilityState = 'hidden' — bukti jalur lama memang
 *     mematikan halaman.
 *  4. (v0.4.6 auto online, laporan Hafiz 13 Des 11:31 WIB) Aplikasi di-
 *     MINIMIZE (simulasi berjalan di background): view slot yang didiamkan
 *     di luar layar tetap hidup — timer jalan full-rate, isi tetap bisa
 *     dibaca probe — lalu restore, isi masih ada tanpa reload. Catatan
 *     jujur: minimize di Xvfb/Linux bukan App Nap macOS asli — yang
 *     dibuktikan di sini adalah view + timer tidak mati saat jendela
 *     diminimize; App Nap-nya dicegah powerSaveBlocker di main.js (diuji
 *     mock di test-auto-online-main.js).
 *
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-no-sleep-vm.js
 */
const http = require('http');
const assert = require('assert');
const { app, BrowserWindow, WebContentsView } = require('electron');
const { slotViewPlacement, slotAliveScript } = require('../status-logic');

const LIVE_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div id="chat">Axiom hidup — riwayat chat di sini</div>
<script>
  window.__ticks = 0;
  setInterval(() => { window.__ticks++; }, 100);
</script>
</body></html>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(LIVE_HTML);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let passed = 0;
  const check = (name, cond, extra) => {
    assert.ok(cond, `${name} — ${extra || ''}`);
    console.log(`ok - ${name}`);
    passed++;
  };
  const win = new BrowserWindow({ width: 1200, height: 800, show: true });
  const bounds = { x: 240, y: 48, width: 960, height: 752 };
  try {
    // 1. Aturan penempatan: tidak pernah hidden.
    const pShown = slotViewPlacement(true, bounds);
    check('placement: view aktif visible + bounds asli',
      pShown.visible === true && pShown.bounds.x === 240 && pShown.bounds.width === 960);
    const pIdle = slotViewPlacement(false, bounds);
    check('placement: view idle TETAP visible (tidak pernah hidden)',
      pIdle.visible === true);
    check('placement: view idle digeser ke luar layar x=-10000',
      pIdle.bounds.x === -10000 && pIdle.bounds.width === 960);

    const makeView = async (noThrottle = true) => {
      const v = new WebContentsView({
        webPreferences: { partition: `test-no-sleep-${Date.now()}-${Math.random()}`, contextIsolation: true, nodeIntegration: false, sandbox: true },
      });
      // Seperti createView di main.js, view slot memakai
      // setBackgroundThrottling(false) — KECUALI view kontrol (noThrottle=false)
      // yang sengaja memakai throttling default untuk membuktikan bahaya
      // setVisible(false) pada kode lama. Di Linux, backgroundThrottling(false)
      // MENUTUPI efek hidden (visibilityState tetap 'visible'), jadi kontrol
      // harus tanpa itu supaya efeknya kelihatan; di macOS, menurut
      // muse-switcher/ldjx7, view hidden tetap di-throttle WebKit meski
      // backgroundThrottling dimatikan — makanya fix-nya "jangan pernah hide".
      if (noThrottle) { try { v.webContents.setBackgroundThrottling(false); } catch (_) {} }
      win.contentView.addChildView(v);
      await v.webContents.loadURL(base);
      await new Promise((resolve) => {
        if (!v.webContents.isLoading()) return resolve();
        v.webContents.once('did-finish-load', resolve);
        setTimeout(resolve, 10000);
      });
      await sleep(300);
      return v;
    };

    // 2. View "Axiom": didiamkan di luar layar 5 detik (simulasi lama tidak dibuka).
    const axiom = await makeView();
    const placeIdle = slotViewPlacement(false, bounds);
    axiom.setBounds(placeIdle.bounds);
    axiom.setVisible(placeIdle.visible);
    const ticksBefore = await axiom.webContents.executeJavaScript('(() => window.__ticks)()', true);
    await sleep(5000);
    const visIdle = await axiom.webContents.executeJavaScript('(() => document.visibilityState)()', true);
    check('Axiom idle 5 dtk: visibilityState tetap visible (tidak hidden)',
      visIdle === 'visible', `visibilityState=${visIdle}`);
    const ticksAfter = await axiom.webContents.executeJavaScript('(() => window.__ticks)()', true);
    check('Axiom idle 5 dtk: timer halaman tetap jalan full-rate',
      ticksAfter - ticksBefore >= 30, `ticks ${ticksBefore} -> ${ticksAfter} (harap >= +30)`);
    const alive = await axiom.webContents.executeJavaScript(slotAliveScript(), true);
    check('Axiom idle 5 dtk: probe liveness baca isi halaman (bodyLen > 0)',
      alive && alive.alive === true && alive.bodyLen > 20, `alive=${JSON.stringify(alive)}`);

    // 3. Axiom dibawa ke depan lagi — isi masih ada, tanpa reload.
    const placeShown = slotViewPlacement(true, bounds);
    axiom.setBounds(placeShown.bounds);
    axiom.setVisible(placeShown.visible);
    await sleep(400);
    const bodyStillThere = await axiom.webContents.executeJavaScript(
      '(() => (document.body.innerText || "").includes("Axiom hidup"))()', true);
    check('Axiom dibuka lagi: isi masih ada tanpa reload', bodyStillThere === true);

    // 4. Kontrol (kode lama): view dibuka dulu (visible), lalu disembunyikan
    // seperti layoutViews lama saat pindah akun -> halaman hidden + timer
    // di-throttle (gejala "mati"). View kontrol sengaja TANPA
    // setBackgroundThrottling(false) — lihat catatan di makeView.
    const kontrol = await makeView(false);
    kontrol.setBounds(bounds);
    kontrol.setVisible(true);
    await sleep(500);
    const visKontrolShown = await kontrol.webContents.executeJavaScript('(() => document.visibilityState)()', true);
    check('Kontrol: view yang dibuka visible dulu',
      visKontrolShown === 'visible', `visibilityState=${visKontrolShown}`);
    kontrol.setVisible(false);
    const ticksKontrolBefore = await kontrol.webContents.executeJavaScript('(() => window.__ticks)()', true);
    await sleep(3000);
    const visKontrol = await kontrol.webContents.executeJavaScript('(() => document.visibilityState)()', true);
    check('Kontrol kode lama: setVisible(false) -> visibilityState hidden',
      visKontrol === 'hidden', `visibilityState=${visKontrol}`);
    const ticksKontrolAfter = await kontrol.webContents.executeJavaScript('(() => window.__ticks)()', true);
    check('Kontrol kode lama: timer halaman di-throttle saat hidden (gejala mati)',
      ticksKontrolAfter - ticksKontrolBefore <= 10,
      `ticks ${ticksKontrolBefore} -> ${ticksKontrolAfter} dalam 3 dtk (harap <= +10)`);

    // 5. (v0.4.6 auto online) Aplikasi di-HIDE = berjalan di background
    // (minimize() tidak bisa diandalkan di Xvfb tanpa window manager, jadi
    // dipakai hide/show yang deterministik): Axiom tetap di luar layar
    // (idle), didiamkan 5 detik lagi.
    win.hide();
    await sleep(300);
    check('background: jendela benar-benar hide (tidak kelihatan)', win.isVisible() === false);
    const ticksBgBefore = await axiom.webContents.executeJavaScript('(() => window.__ticks)()', true);
    await sleep(5000);
    const visBg = await axiom.webContents.executeJavaScript('(() => document.visibilityState)()', true);
    check('background 5 dtk: visibilityState Axiom tetap visible',
      visBg === 'visible', `visibilityState=${visBg}`);
    const ticksBgAfter = await axiom.webContents.executeJavaScript('(() => window.__ticks)()', true);
    check('background 5 dtk: timer Axiom tetap jalan full-rate',
      ticksBgAfter - ticksBgBefore >= 30, `ticks ${ticksBgBefore} -> ${ticksBgAfter} (harap >= +30)`);
    const aliveBg = await axiom.webContents.executeJavaScript(slotAliveScript(), true);
    check('background 5 dtk: probe liveness tetap baca isi Axiom (bodyLen > 0)',
      aliveBg && aliveBg.alive === true && aliveBg.bodyLen > 20, `alive=${JSON.stringify(aliveBg)}`);
    win.show();
    await sleep(400);
    const bodyAfterBg = await axiom.webContents.executeJavaScript(
      '(() => (document.body.innerText || "").includes("Axiom hidup"))()', true);
    check('background: setelah show lagi, isi Axiom masih ada tanpa reload', bodyAfterBg === true);

    try { axiom.webContents.destroy(); } catch (_) {}
    try { kontrol.webContents.destroy(); } catch (_) {}
    console.log(`\nSemua ${passed} tes no-sleep VM lolos.`);
  } finally {
    server.close();
    try { win.destroy(); } catch (_) {}
  }
  app.quit();
}

app.whenReady().then(() => main().catch((e) => { console.error('FAIL -', e.message); app.exit(1); }));
