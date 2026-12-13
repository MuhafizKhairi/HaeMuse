'use strict';
/*
 * HaeMuse — Tes VM Electron Linux + Xvfb untuk Live Wallpaper v0.4.4:
 * 1) Auto-repair store lama: video bernama .jpeg yang tersimpan sebagai image
 *    otomatis diperbaiki jadi video saat app dibuka, rename ke .mp4, label (Video),
 *    dan <video> langsung berputar (currentTime maju).
 * 2) Upload video berkedok .jpeg via importWallpaper -> terdeteksi Video (.mp4),
 *    label "Aktif (Video): ...", <video> tampil, loop=true, muted=true, paused=false,
 *    currentTime benar-benar bergerak.
 * 3) Upload video .webm & .mov -> keduanya terdeteksi Video dan berputar.
 * 4) Kontrol video: Pause/Play & Mute/Unmute (default mute) bekerja langsung di DOM.
 * 5) Upload GIF animasi -> terdeteksi GIF, label "Aktif (GIF): ...", tampil di <img>,
 *    Ken Burns nonaktif untuk GIF, dan piksel GIF pada t1 vs t2 BERUBAH (animasi loop jalan!).
 * 6) Upload gambar statis PNG -> label "Aktif (Gambar): ...", Ken Burns aktif secara
 *    default (animationName=wpKenBurns), bisa di-toggle ON/OFF.
 * 7) Kontrol tampilan per wallpaper: fit cover/contain, posisi, blur, brightness,
 *    veil/opacity per wallpaper tercermin di computed style.
 * 8) Daftar wallpaper tersimpan: ganti-ganti instan tanpa upload ulang + hapus
 *    menghapus item & file fisik di disk.
 * 9) Wallpaper per tema: kunci wallpaper khusus untuk Sakura sementara global tetap
 *    video, ganti tema Neo <-> Sakura otomatis berganti wallpaper, dan opsi "Matikan di Tema Ini".
 * 10) Persistensi penuh setelah restart Electron (daftar, aktif, setting per wallpaper,
 *     mapping per tema tetap utuh, video tetap jalan, 0 page exception / console error).
 *
 * Dijalankan: node scripts/test-wallpaper-vm.js
 */
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-wp-vm-'));
const FIX_DIR = path.join(TMP, 'fixtures');
fs.mkdirSync(FIX_DIR, { recursive: true });
const USER_DATA = path.join(TMP, 'userdata');
const CDP_PORT = 9400 + (process.pid % 400);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, extra) {
  if (cond) {
    console.log(`ok - ${name}`);
    passed++;
  } else {
    console.error(`FAIL - ${name} — ${extra || ''}`);
    failed++;
    failures.push(`${name}: ${extra || ''}`);
  }
}

function makeFixtures() {
  // 1) MP4 (VP9 dalam container MP4 asli -> ftyp header + didukung Electron Linux)
  //    diberi nama palsu .jpeg untuk merepro bug utama user!
  const mp4FakeJpeg = path.join(FIX_DIR, '1126903874790024115.jpeg');
  execFileSync('ffmpeg', [
    '-y', '-f', 'lavfi', '-i', 'testsrc=duration=3:size=160x120:rate=15',
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-b:v', '120k',
    '-f', 'mp4', mp4FakeJpeg,
  ], { stdio: 'ignore' });

  // 2) WebM asli (VP8 dalam container WebM -> EBML header)
  const webmFile = path.join(FIX_DIR, 'loop-bg.webm');
  execFileSync('ffmpeg', [
    '-y', '-f', 'lavfi', '-i', 'testsrc2=duration=3:size=160x120:rate=15',
    '-c:v', 'libvpx', '-pix_fmt', 'yuv420p', '-b:v', '120k',
    webmFile,
  ], { stdio: 'ignore' });

  // 3) MOV asli (H.264 dalam container QuickTime MOV -> ftyp qt header)
  const movFile = path.join(FIX_DIR, 'clip.mov');
  execFileSync('ffmpeg', [
    '-y', '-f', 'lavfi', '-i', 'testsrc=duration=3:size=160x120:rate=15',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-f', 'mov', movFile,
  ], { stdio: 'ignore' });

  // 4) GIF animasi asli multi-frame (berganti merah -> hijau -> biru tiap 0.25s, loop tak terbatas)
  const gifFile = path.join(FIX_DIR, 'animated-colors.gif');
  execFileSync('ffmpeg', [
    '-y',
    '-f', 'lavfi', '-i', 'color=c=red:s=64x64:d=0.25:r=10',
    '-f', 'lavfi', '-i', 'color=c=lime:s=64x64:d=0.25:r=10',
    '-f', 'lavfi', '-i', 'color=c=blue:s=64x64:d=0.25:r=10',
    '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1:a=0,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse',
    '-loop', '0',
    gifFile,
  ], { stdio: 'ignore' });

  // 5) Gambar statis PNG asli
  const pngFile = path.join(FIX_DIR, 'scenery.png');
  execFileSync('ffmpeg', [
    '-y', '-f', 'lavfi', '-i', 'color=c=#3366cc:s=160x120:d=0.1',
    '-frames:v', '1', pngFile,
  ], { stdio: 'ignore' });

  return { mp4FakeJpeg, webmFile, movFile, gifFile, pngFile };
}

async function getJson(url) {
  return (await fetch(url)).json();
}

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let idSeq = 0;
    const pending = new Map();
    ws.onopen = () => resolve({
      send: (method, params) => new Promise((res2, rej2) => {
        const id = ++idSeq;
        pending.set(id, { res2, rej2 });
        ws.send(JSON.stringify({ id, method, params: params || {} }));
      }),
      on: (fn) => {
        ws.onmessage = (ev) => {
          const m = JSON.parse(ev.data);
          if (m.id && pending.has(m.id)) {
            const p = pending.get(m.id);
            pending.delete(m.id);
            if (m.error) p.rej2(new Error(JSON.stringify(m.error)));
            else p.res2(m.result);
          } else {
            fn(m);
          }
        };
      },
      close: () => ws.close(),
    });
    ws.onerror = () => reject(new Error('WS error'));
  });
}

function launchApp() {
  return spawn('xvfb-run', [
    '-a', './node_modules/.bin/electron', '--no-sandbox',
    `--user-data-dir=${USER_DATA}`,
    `--remote-debugging-port=${CDP_PORT}`,
    '.',
  ], { cwd: ROOT, stdio: 'ignore', detached: true });
}

function killApp(child) {
  if (!child) return;
  try { process.kill(-child.pid, 'SIGTERM'); } catch (_) {}
  try { execFileSync('pkill', ['-f', `--user-data-dir=${USER_DATA}`], { stdio: 'ignore' }); } catch (_) {}
}

async function connectCdp(pageErrors) {
  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    try {
      const list = await getJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const page = list.find((t) => t.type === 'page' && /index\.html$/.test(t.url));
      if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch (_) {}
  }
  assert.ok(wsUrl, 'target CDP renderer tidak muncul');
  const cdp = await connectWs(wsUrl);
  cdp.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') {
      pageErrors.push('EXC: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 400));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      const txt = (m.params.args || []).map((a) => a.value || a.description || '').join(' ');
      if (!/dbus|DBus/i.test(txt)) pageErrors.push('CONSOLE-ERR: ' + txt.slice(0, 300));
    }
  });
  await cdp.send('Runtime.enable');
  const evl = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('evaluate gagal: ' + JSON.stringify(r.exceptionDetails).slice(0, 600));
    return r.result.value;
  };
  return { cdp, evl };
}

async function waitVideoPlaying(evl, timeoutMs = 6000) {
  const t0 = Date.now();
  let firstTime = null;
  while (Date.now() - t0 < timeoutMs) {
    const info = await evl(`(() => {
      const v = document.getElementById('live-wp-video');
      return {
        hidden: v.classList.contains('hidden'),
        src: v.getAttribute('src') || '',
        readyState: v.readyState,
        paused: v.paused,
        loop: v.loop,
        muted: v.muted,
        currentTime: v.currentTime,
        videoWidth: v.videoWidth,
        videoHeight: v.videoHeight,
      };
    })()`);
    if (!info.hidden && info.readyState >= 2 && !info.paused) {
      if (firstTime === null) firstTime = info.currentTime;
      if (info.currentTime > firstTime + 0.05 || info.currentTime > 0.15) {
        return { ...info, advanced: true };
      }
    }
    await sleep(200);
  }
  const finalInfo = await evl(`(() => {
    const v = document.getElementById('live-wp-video');
    return {
      hidden: v.classList.contains('hidden'),
      src: v.getAttribute('src') || '',
      readyState: v.readyState,
      paused: v.paused,
      loop: v.loop,
      muted: v.muted,
      currentTime: v.currentTime,
      videoWidth: v.videoWidth,
      videoHeight: v.videoHeight,
    };
  })()`);
  return { ...finalInfo, advanced: false };
}

async function main() {
  const fix = makeFixtures();
  const pageErrors = [];
  let child = null;
  let cdp = null;

  try {
    // 0) Pre-seed store lama yang terkena bug: video bernama .jpeg tersimpan sebagai type='image'
    const wpDir = path.join(USER_DATA, 'wallpapers');
    fs.mkdirSync(wpDir, { recursive: true });
    const legacyBadFile = path.join(wpDir, 'custom-wallpaper-legacy.jpeg');
    fs.copyFileSync(fix.mp4FakeJpeg, legacyBadFile);
    const { pathToFileURL } = require('url');
    fs.writeFileSync(path.join(USER_DATA, 'hae-store.json'), JSON.stringify({
      accounts: [],
      settings: {
        theme: 'dark',
        themeId: 'neo',
        themeEnabled: true,
        wallpaper: {
          type: 'image',
          url: pathToFileURL(legacyBadFile).href,
          name: '1126903874790024115.jpeg',
          filePath: legacyBadFile,
        },
      },
      apiChats: {},
    }, null, 2));

    child = launchApp();
    const conn = await connectCdp(pageErrors);
    cdp = conn.cdp;
    const evl = conn.evl;

    // Tunggu UI siap
    await sleep(1200);

    // Buka modal Pengaturan
    await evl(`document.getElementById('btn-settings').click(); true`);
    await sleep(400);

    // 1) Auto-repair store lama
    const repaired = await evl(`(async () => {
      const st = await window.hae.getState();
      return {
        wp: st.settings.wallpaper,
        label: document.getElementById('wp-current-name').textContent,
        imgHidden: document.getElementById('live-wp-img').classList.contains('hidden'),
        vidHidden: document.getElementById('live-wp-video').classList.contains('hidden'),
      };
    })()`);
    check('1a auto-repair: store lama video .jpeg diperbaiki jadi type=video', repaired.wp && repaired.wp.type === 'video', JSON.stringify(repaired.wp));
    check('1b auto-repair: file di disk direname ke .mp4', repaired.wp && /\.mp4$/i.test(repaired.wp.filePath) && /\.mp4$/i.test(repaired.wp.url), JSON.stringify(repaired.wp));
    check('1c auto-repair: label Pengaturan menampilkan (Video), bukan (Gambar)', /Aktif \(Video\):/.test(repaired.label), repaired.label);
    check('1d auto-repair: <video> aktif & <img> tersembunyi', !repaired.vidHidden && repaired.imgHidden, JSON.stringify(repaired));
    const repVid = await waitVideoPlaying(evl);
    check('1e auto-repair: video benar-benar berputar (loop, muted, currentTime maju)', repVid.advanced && repVid.loop && repVid.muted && !repVid.paused, JSON.stringify(repVid));

    // 2) Upload video berkedok .jpeg lewat importWallpaper
    const upMp4 = await evl(`(async () => {
      const r = await window.hae.importWallpaper({ filePath: ${JSON.stringify(fix.mp4FakeJpeg)}, scope: 'global', themeId: 'neo' });
      return r;
    })()`);
    await sleep(400);
    const uiMp4 = await evl(`({
      label: document.getElementById('wp-current-name').textContent,
      imgHidden: document.getElementById('live-wp-img').classList.contains('hidden'),
      vidHidden: document.getElementById('live-wp-video').classList.contains('hidden'),
      vidCtrlHidden: document.getElementById('wp-video-controls').classList.contains('hidden'),
      imgCtrlHidden: document.getElementById('wp-image-controls').classList.contains('hidden'),
    })`);
    const playMp4 = await waitVideoPlaying(evl);
    check('2a upload video berkedok .jpeg: terdeteksi type=video & disimpan sebagai .mp4', upMp4.ok && upMp4.wallpaper.type === 'video' && /\.mp4$/i.test(upMp4.wallpaper.filePath), JSON.stringify(upMp4));
    check('2b upload video berkedok .jpeg: label Pengaturan "Aktif (Video): 1126903874790024115.jpeg"', /Aktif \(Video\): 1126903874790024115\.jpeg/.test(uiMp4.label), uiMp4.label);
    check('2c upload video: <video> tampil, <img> sembunyi, kontrol video muncul', !uiMp4.vidHidden && uiMp4.imgHidden && !uiMp4.vidCtrlHidden && uiMp4.imgCtrlHidden, JSON.stringify(uiMp4));
    check('2d upload video MP4: autoplay, loop=true, muted=true, currentTime maju', playMp4.advanced && playMp4.loop && playMp4.muted && !playMp4.paused && playMp4.videoWidth > 0, JSON.stringify(playMp4));

    // 3) Upload video WebM & MOV
    const upWebm = await evl(`window.hae.importWallpaper({ filePath: ${JSON.stringify(fix.webmFile)}, scope: 'global', themeId: 'neo' })`);
    await sleep(300);
    const playWebm = await waitVideoPlaying(evl);
    check('3a upload WebM: terdeteksi video .webm & berputar', upWebm.ok && upWebm.wallpaper.type === 'video' && upWebm.wallpaper.format === 'webm' && playWebm.advanced, JSON.stringify({ upWebm: upWebm.wallpaper, playWebm }));

    const upMov = await evl(`window.hae.importWallpaper({ filePath: ${JSON.stringify(fix.movFile)}, scope: 'global', themeId: 'neo' })`);
    await sleep(300);
    const playMov = await waitVideoPlaying(evl);
    check('3b upload MOV: terdeteksi video .mov & berputar', upMov.ok && upMov.wallpaper.type === 'video' && upMov.wallpaper.format === 'mov' && playMov.advanced, JSON.stringify({ upMov: upMov.wallpaper, playMov }));

    // 4) Kontrol video: Play/Pause + Mute/Unmute (default mute)
    await evl(`document.getElementById('btn-wp-play-pause').click(); true`);
    await sleep(300);
    const pausedState = await evl(`({
      paused: document.getElementById('live-wp-video').paused,
      btnText: document.getElementById('btn-wp-play-pause').textContent,
    })`);
    check('4a kontrol video: klik Pause Video menjeda <video>', pausedState.paused === true && /Putar Video/.test(pausedState.btnText), JSON.stringify(pausedState));

    await evl(`document.getElementById('btn-wp-play-pause').click(); true`);
    await sleep(400);
    const resumedState = await evl(`({
      paused: document.getElementById('live-wp-video').paused,
      btnText: document.getElementById('btn-wp-play-pause').textContent,
    })`);
    check('4b kontrol video: klik Putar Video melanjutkan <video>', resumedState.paused === false && /Pause Video/.test(resumedState.btnText), JSON.stringify(resumedState));

    const muteBefore = await evl(`document.getElementById('live-wp-video').muted`);
    await evl(`document.getElementById('btn-wp-mute').click(); true`);
    await sleep(250);
    const unmutedState = await evl(`({
      muted: document.getElementById('live-wp-video').muted,
      btnText: document.getElementById('btn-wp-mute').textContent,
    })`);
    await evl(`document.getElementById('btn-wp-mute').click(); true`);
    await sleep(250);
    const remutedState = await evl(`document.getElementById('live-wp-video').muted`);
    check('4c kontrol video: default muted=true, toggle unmute->false, toggle lagi->true', muteBefore === true && unmutedState.muted === false && /Suara Aktif/.test(unmutedState.btnText) && remutedState === true, JSON.stringify({ muteBefore, unmutedState, remutedState }));

    // 5) Upload GIF animasi -> tampil di <img>, label (GIF), dan screenshot compositor berubah antar frame!
    // Catatan: menurut standar HTML5 Canvas 2D, ctx.drawImage(HTMLImageElement) pada GIF
    // WAJIB menggambar frame pertama saja; oleh karena itu kita verifikasi animasi nyata
    // memakai Page.captureScreenshot dari compositor Electron sendiri.
    const upGif = await evl(`window.hae.importWallpaper({ filePath: ${JSON.stringify(fix.gifFile)}, scope: 'global', themeId: 'neo' })`);
    await sleep(300);
    // Turunkan veil GIF sementara & tutup modal sebentar agar GIF terlihat jelas di layar compositor
    await evl(`window.hae.updateWallpaper(${JSON.stringify(upGif.wallpaper.id)}, { veilOpacity: 0 })`);
    await sleep(150);
    const gifInfo = await evl(`(() => {
      const img = document.getElementById('live-wp-img');
      const vid = document.getElementById('live-wp-video');
      return {
        label: document.getElementById('wp-current-name').textContent,
        imgHidden: img.classList.contains('hidden'),
        vidHidden: vid.classList.contains('hidden'),
        kenBurns: img.classList.contains('wp-ken-burns'),
        naturalW: img.naturalWidth,
      };
    })()`);
    // Tutup modal sebentar, ambil 5 screenshot berjarak 220ms pada area latar (kanan sidebar),
    // lalu buka kembali modal Pengaturan.
    await evl(`document.getElementById('modal-settings').classList.add('hidden'); true`);
    await sleep(150);
    const shots = new Set();
    for (let i = 0; i < 6; i++) {
      const snap = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 420, y: 120, width: 48, height: 48, scale: 1 },
      });
      shots.add(snap.data);
      await sleep(220);
    }
    await evl(`document.getElementById('modal-settings').classList.remove('hidden'); true`);
    await sleep(150);
    check('5a upload GIF: terdeteksi format=gif, animated=true, label "Aktif (GIF):"', upGif.ok && upGif.wallpaper.format === 'gif' && upGif.wallpaper.animated === true && /Aktif \(GIF\):/.test(gifInfo.label), JSON.stringify({ wp: upGif.wallpaper, label: gifInfo.label }));
    check('5b upload GIF: tampil di <img>, <video> sembunyi, Ken Burns nonaktif', !gifInfo.imgHidden && gifInfo.vidHidden && !gifInfo.kenBurns && gifInfo.naturalW > 0, JSON.stringify(gifInfo));
    check('5c upload GIF: animasi benar-benar bergerak di layar (>= 2 frame screenshot berbeda)', shots.size >= 2, `uniqueFrames=${shots.size}`);

    // 6) Upload gambar statis PNG -> label (Gambar), Ken Burns aktif & toggleable
    const upPng = await evl(`window.hae.importWallpaper({ filePath: ${JSON.stringify(fix.pngFile)}, scope: 'global', themeId: 'neo' })`);
    await sleep(300);
    const pngInfo = await evl(`(() => {
      const img = document.getElementById('live-wp-img');
      const cs = getComputedStyle(img);
      return {
        label: document.getElementById('wp-current-name').textContent,
        imgHidden: img.classList.contains('hidden'),
        kenBurnsClass: img.classList.contains('wp-ken-burns'),
        animName: cs.animationName,
        imgCtrlHidden: document.getElementById('wp-image-controls').classList.contains('hidden'),
        kbChecked: document.getElementById('field-wp-kenburns').checked,
      };
    })()`);
    check('6a upload gambar statis PNG: label "Aktif (Gambar): scenery.png" & tampil di <img>', upPng.ok && /Aktif \(Gambar\): scenery\.png/.test(pngInfo.label) && !pngInfo.imgHidden, JSON.stringify(pngInfo));
    check('6b gambar statis: Ken Burns aktif default (class wp-ken-burns + keyframes wpKenBurns)', pngInfo.kenBurnsClass && /wpKenBurns/.test(pngInfo.animName) && !pngInfo.imgCtrlHidden && pngInfo.kbChecked, JSON.stringify(pngInfo));

    await evl(`(() => { const el = document.getElementById('field-wp-kenburns'); el.checked = false; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(200);
    const kbOff = await evl(`document.getElementById('live-wp-img').classList.contains('wp-ken-burns')`);
    await evl(`(() => { const el = document.getElementById('field-wp-kenburns'); el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await sleep(200);
    const kbOn = await evl(`document.getElementById('live-wp-img').classList.contains('wp-ken-burns')`);
    check('6c gambar statis: toggle Ken Burns OFF -> mati, ON -> hidup lagi', kbOff === false && kbOn === true, JSON.stringify({ kbOff, kbOn }));

    // 7) Kontrol tampilan per wallpaper: fit, posisi, blur, brightness, veil
    await evl(`(() => {
      const setVal = (id, val, ev) => {
        const el = document.getElementById(id);
        el.value = String(val);
        el.dispatchEvent(new Event(ev, { bubbles: true }));
      };
      setVal('field-wp-fit', 'contain', 'change');
      setVal('field-wp-position', 'top right', 'change');
      setVal('field-wp-blur', '8', 'input');
      setVal('field-wp-brightness', '125', 'input');
      setVal('field-wp-veil', '42', 'input');
    })()`);
    await sleep(350); // tunggu debounce 120ms tersimpan ke main
    const styleCheck = await evl(`(() => {
      const img = document.getElementById('live-wp-img');
      const veil = document.getElementById('bg-veil');
      const cs = getComputedStyle(img);
      const vcs = getComputedStyle(veil);
      return {
        objectFit: cs.objectFit,
        objectPosition: cs.objectPosition,
        filter: cs.filter,
        veilOpacity: parseFloat(vcs.opacity),
      };
    })()`);
    check('7a fit=contain & posisi=top right tercermin di computed style', styleCheck.objectFit === 'contain' && /100%\s+0%/.test(styleCheck.objectPosition), JSON.stringify(styleCheck));
    check('7b blur=8px & brightness=1.25 tercermin di computed filter', /blur\(8px\)/.test(styleCheck.filter) && /brightness\(1\.25\)/.test(styleCheck.filter), JSON.stringify(styleCheck));
    check('7c veil per wallpaper=42% tercermin di #bg-veil opacity', Math.abs(styleCheck.veilOpacity - 0.42) < 0.03, JSON.stringify(styleCheck));

    // 8) Daftar wallpaper tersimpan: ganti-ganti instan + hapus
    const libInfo = await evl(`(() => {
      const items = [...document.querySelectorAll('#wp-library-list .wp-lib-item')];
      return {
        count: items.length,
        ids: items.map((el) => el.dataset.wpId),
      };
    })()`);
    check('8a daftar wallpaper tersimpan memuat semua wallpaper yang diupload (>= 5)', libInfo.count >= 5, JSON.stringify(libInfo));

    // Ganti balik ke WebM lewat klik tombol "Pakai" di daftar tanpa upload ulang
    const webmId = upWebm.wallpaper.id;
    const pngId = upPng.wallpaper.id;
    const movId = upMov.wallpaper.id;
    const movFilePath = upMov.wallpaper.filePath;
    await evl(`document.querySelector('#wp-library-list button[data-wp-act="use"][data-wp-id="${webmId}"]').click(); true`);
    await sleep(400);
    const switchedToWebm = await waitVideoPlaying(evl);
    check('8b ganti wallpaper dari daftar tanpa upload ulang: langsung balik ke WebM & berputar', switchedToWebm.advanced && /\.webm$/i.test(switchedToWebm.src), JSON.stringify(switchedToWebm));

    // Hapus MOV dari daftar -> hilang dari daftar & file fisik terhapus
    await evl(`document.querySelector('#wp-library-list button[data-wp-act="delete"][data-wp-id="${movId}"]').click(); true`);
    await sleep(350);
    const afterDel = await evl(`(async () => {
      const st = await window.hae.getState();
      return {
        hasMov: st.settings.wallpapers.some((w) => w.id === ${JSON.stringify(movId)}),
        count: st.settings.wallpapers.length,
      };
    })()`);
    check('8c hapus wallpaper dari daftar: hilang dari store & file fisik terhapus', !afterDel.hasMov && !fs.existsSync(movFilePath), JSON.stringify({ afterDel, existsOnDisk: fs.existsSync(movFilePath) }));

    // 9) Wallpaper per tema: pasang PNG khusus tema Sakura sementara global tetap WebM
    await evl(`document.querySelector('#theme-grid .theme-card[data-theme-id="sakura"]').click(); true`);
    await sleep(300);
    await evl(`document.querySelector('#wp-library-list button[data-wp-act="theme"][data-wp-id="${pngId}"]').click(); true`);
    await sleep(350);
    const onSakura = await evl(`({
      themeId: document.body.dataset.themeId,
      imgHidden: document.getElementById('live-wp-img').classList.contains('hidden'),
      imgSrc: document.getElementById('live-wp-img').getAttribute('src') || '',
      vidHidden: document.getElementById('live-wp-video').classList.contains('hidden'),
      scopeBadge: document.getElementById('wp-scope-badge').textContent,
    })`);
    check('9a wallpaper per tema: di Sakura tampil PNG khusus Sakura', onSakura.themeId === 'sakura' && !onSakura.imgHidden && onSakura.vidHidden && /\.png$/i.test(onSakura.imgSrc) && /Khusus Sakura/.test(onSakura.scopeBadge), JSON.stringify(onSakura));

    // Pindah ke tema Neo Brutal -> otomatis kembali ke video WebM global!
    await evl(`document.querySelector('#theme-grid .theme-card[data-theme-id="neo"]').click(); true`);
    await sleep(350);
    const onNeo = await waitVideoPlaying(evl);
    check('9b wallpaper per tema: pindah ke Neo otomatis tampil video WebM global & berputar', onNeo.advanced && /\.webm$/i.test(onNeo.src), JSON.stringify(onNeo));

    // Pindah ke orca-dark lalu klik "Matikan di Tema Ini"
    await evl(`document.querySelector('#theme-grid .theme-card[data-theme-id="orca-dark"]').click(); true`);
    await sleep(250);
    await evl(`document.getElementById('btn-wp-off-theme').click(); true`);
    await sleep(250);
    const onOrca = await evl(`({
      hasLiveWp: document.body.classList.contains('has-live-wp'),
      imgHidden: document.getElementById('live-wp-img').classList.contains('hidden'),
      vidHidden: document.getElementById('live-wp-video').classList.contains('hidden'),
    })`);
    check('9c matikan wallpaper khusus di tema Orca Gelap -> tanpa wallpaper di Orca', !onOrca.hasLiveWp && onOrca.imgHidden && onOrca.vidHidden, JSON.stringify(onOrca));

    // Kembali ke Sakura sebelum restart supaya kita cek keduanya setelah restart!
    await evl(`document.querySelector('#theme-grid .theme-card[data-theme-id="sakura"]').click(); true`);
    await sleep(400);

    // 10) Restart Electron dan verifikasi semua persist!
    cdp.close();
    cdp = null;
    killApp(child);
    child = null;
    await sleep(1500);

    child = launchApp();
    const conn2 = await connectCdp(pageErrors);
    cdp = conn2.cdp;
    const evl2 = conn2.evl;
    await sleep(1200);

    const afterRestart = await evl2(`(async () => {
      const st = await window.hae.getState();
      const png = st.settings.wallpapers.find((w) => w.id === ${JSON.stringify(pngId)});
      const img = document.getElementById('live-wp-img');
      const cs = getComputedStyle(img);
      return {
        themeId: st.settings.themeId,
        wpCount: st.settings.wallpapers.length,
        globalId: st.settings.wallpaper && st.settings.wallpaper.id,
        byTheme: st.settings.wallpaperByTheme,
        png,
        imgHidden: img.classList.contains('hidden'),
        objectFit: cs.objectFit,
        filter: cs.filter,
      };
    })()`);
    check('10a restart: tema Sakura + daftar wallpaper + global WebM + mapping per tema persist', afterRestart.themeId === 'sakura' && afterRestart.wpCount >= 4 && afterRestart.globalId === webmId && afterRestart.byTheme.sakura === pngId && afterRestart.byTheme['orca-dark'] === 'none', JSON.stringify(afterRestart));
    check('10b restart: pengaturan per wallpaper (contain, top right, blur 8, brightness 1.25, veil 0.42, kenBurns) persist & aktif di DOM', afterRestart.png && afterRestart.png.fit === 'contain' && afterRestart.png.position === 'top right' && afterRestart.png.blur === 8 && afterRestart.png.brightness === 1.25 && afterRestart.png.veilOpacity === 0.42 && afterRestart.png.kenBurns === true && !afterRestart.imgHidden && afterRestart.objectFit === 'contain', JSON.stringify(afterRestart));

    // Pindah ke Neo setelah restart -> pastikan video WebM global masih langsung berputar!
    await evl2(`document.getElementById('btn-settings').click(); true`);
    await sleep(300);
    await evl2(`document.querySelector('#theme-grid .theme-card[data-theme-id="neo"]').click(); true`);
    await sleep(350);
    const afterRestartVid = await waitVideoPlaying(evl2);
    check('10c restart: pindah ke Neo -> video WebM global langsung berputar otomatis', afterRestartVid.advanced && afterRestartVid.loop && afterRestartVid.muted && !afterRestartVid.paused, JSON.stringify(afterRestartVid));

    check('10d tidak ada page exception atau console error selama seluruh sesi', pageErrors.length === 0, JSON.stringify(pageErrors));
  } finally {
    if (cdp) { try { cdp.close(); } catch (_) {} }
    if (child) killApp(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
  }

  console.log(`\nRingkasan test-wallpaper-vm: ${passed}/${passed + failed} lolos, ${failed} gagal.`);
  if (failed > 0) {
    console.error('Gagal:\n' + failures.join('\n'));
  }
  // Exit eksplisit (fix 13 Des 08:xx WIB): script ini jalan di dalam proses
  // Electron sebagai runner; tanpa app.quit()/process.exit() prosesnya
  // kadang tidak pernah keluar — handshake tutup WebSocket CDP bisa
  // setengah jalan kalau child app sudah di-SIGTERM duluan, event loop
  // tidak pernah kosong, `timeout 900` yang mematikan (exit 124) padahal
  // semua 33 cek lolos. Tes VM lain (companion/reply) pakai app.quit().
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
