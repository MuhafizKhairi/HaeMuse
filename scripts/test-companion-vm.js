'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk pixel companion v0.4.4:
 * A) Dasar: quad TETAP 4 spesies (clawd/cat/dragon/whale) di CU + API,
 *    palet tetap (TIDAK PERNAH hitam), tidak terikat model/akun,
 *    toggle on/off, patroli jalan, working lebih cepat, lompat,
 *    hati, langkah kaki, reduced-motion, pause saat hidden.
 * B) Interaksi (Hafiz 23:05-23:06 WIB): drag horizontal, angkat vertikal
 *    ke overlay, tumpuk (diam stabil), lempar (flick) -> tumpukan roboh,
 *    kena companion sendirian -> cuma goyang (tidak jatuh).
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-companion-vm.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { app, BrowserWindow, WebContentsView } = require('electron');

const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
const TL_SRC = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'theme-logic.js'), 'utf8');
const PC_SRC = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'pixel-companion.js'), 'utf8');

const HEART = '<svg viewBox="0 0 7 6" width="14" height="12" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="0" width="2" height="1" fill="#ff5c8a"/><rect x="4" y="0" width="2" height="1" fill="#ff5c8a"/><rect x="0" y="1" width="7" height="1" fill="#ff5c8a"/><rect x="0" y="2" width="7" height="1" fill="#ff5c8a"/><rect x="1" y="3" width="5" height="1" fill="#ff5c8a"/><rect x="2" y="4" width="3" height="1" fill="#ff5c8a"/><rect x="3" y="5" width="1" height="1" fill="#ff5c8a"/></svg>';

function dockHTML(id, species, bubbleText) {
  return `<div id="${id}" class="pixel-companion-dock" data-species="${species}" title="${species} — pixel companion HaeMuse (toggle di Pengaturan)">
    <span class="pixel-heart" aria-hidden="true">${HEART}</span>
    <div class="pixel-sprite" aria-hidden="true"></div>
    <span class="pixel-bubble">${bubbleText}</span>
  </div>`;
}
const SPECIES = ['clawd', 'cat', 'dragon', 'whale'];
const quadHTML = (slot, bubble) => SPECIES.map((sp) => dockHTML(`${slot}-pc-${sp}`, sp, bubble)).join('\n    ');
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head>
<body data-motion-level="standard" style="background:#191919;margin:0">
  <div id="pixel-playground" aria-hidden="true"></div>
  <div class="cu-composer-wrap" id="cu-wrap" style="width:600px;height:110px;margin:60px 0 0 40px;background:#232323">
    ${quadHTML('cu', 'siap!')}
    <div class="cu-composer" style="height:90px"></div>
  </div>
  <div class="api-composer-wrap" id="api-wrap" style="width:600px;height:110px;margin:120px 0 0 40px;background:#232323">
    ${quadHTML('api', 'siap bantu!')}
    <div class="cu-composer" style="height:90px"></div>
  </div>
<script>
  ${TL_SRC.replace('</script', '<\\/script')}
  ${PC_SRC.replace('</script', '<\\/script')}
  window.__PC = window.HAE_PIXEL_COMPANION;
  window.__PC.init();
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
  const view = new WebContentsView({
    webPreferences: { partition: 'test-companion-vm', contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // show:true — window HARUS terlihat supaya document.hidden=false:
  // companion sengaja diam (pause) saat hidden, dan tes butuh tick + fisika jalan.
  const win = new BrowserWindow({ width: 900, height: 700, show: true });
  try {
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 900, height: 700 });
    await view.webContents.loadURL(base);
    await new Promise((resolve) => {
      if (!view.webContents.isLoading()) return resolve();
      view.webContents.once('did-finish-load', resolve);
      setTimeout(resolve, 10000);
    });
    await sleep(600);
    const js = (code) => view.webContents.executeJavaScript(code, true);

    // ---------- A) Perilaku dasar ----------
    const docks = await js(`(() => ({
      cu: ['clawd', 'cat', 'dragon', 'whale'].map((sp) => !!document.getElementById('cu-pc-' + sp)),
      api: ['clawd', 'cat', 'dragon', 'whale'].map((sp) => !!document.getElementById('api-pc-' + sp)),
      pg: !!document.getElementById('pixel-playground'),
    }))()`);
    check('8 dock companion ada (quad CU 4 + quad API 4)', docks.cu.every(Boolean) && docks.api.every(Boolean), JSON.stringify(docks));
    check('overlay #pixel-playground ada', docks.pg, JSON.stringify(docks));

    // 4 sprite spesies render (SVG rect + 2 frame kaki) — tata-bahasa Prism
    // (grid 16x10, PX=3, pupil vertikal 1x2, shade). Palet TETAP per
    // spesies — TIDAK ADA yang hitam #000000 (bug 13 Des 06:00 WIB).
    const sprites = await js(`(() => {
      const out = {};
      for (const id of window.__PC.SPECIES) {
        const svg = document.querySelector('#cu-pc-' + id + ' .pixel-sprite svg');
        out[id] = svg ? {
          species: document.getElementById('cu-pc-' + id).dataset.species,
          rects: svg.querySelectorAll('rect').length,
          legGroups: svg.querySelectorAll('.pc-legs-a, .pc-legs-b').length,
          vb: svg.getAttribute('viewBox'),
          w: svg.getAttribute('width'),
          fills: [...svg.querySelectorAll('rect')].map((r) => r.getAttribute('fill')),
          html: svg.outerHTML,
        } : null;
      }
      return out;
    })()`);
    const EXPECT_COLOR = { clawd: '#d97757', cat: '#947fd6', dragon: '#d7dfef', whale: '#4e6fff' };
    const EXPECT_GEOM = {
      clawd: { vb: '0 0 16 10', w: '48', h: '30', accent: '#bf684c' },
      cat: { vb: '0 0 16 11', w: '48', h: '33', accent: '#735eb5' },
      dragon: { vb: '0 0 18 11', w: '54', h: '33', accent: '#edf1fc' },
      whale: { vb: '0 0 20 10', w: '60', h: '30', accent: '#e5f0ff' },
    };
    for (const id of ['clawd', 'cat', 'dragon', 'whale']) {
      const s = sprites[id];
      const g = EXPECT_GEOM[id];
      check(`sprite ${id} render (Prism ${g.vb}, rect>40, 2 frame kaki)`, !!s && s.species === id && s.rects > 40 && s.legGroups === 2 && s.vb === g.vb && s.w === g.w, JSON.stringify(s));
      check(`sprite ${id} palet Prism asli (${EXPECT_COLOR[id]} + ${g.accent}, TIDAK hitam)`, !!s && s.fills.includes(EXPECT_COLOR[id]) && s.fills.includes(g.accent) && !s.fills.includes('#000000') && !s.html.includes('#000000'), JSON.stringify(s && s.fills));
    }
    // v0.4.4 (koreksi Hafiz 13 Des 06:03 WIB): companion BUKAN per model.
    // Tidak ada lagi API per-provider/per-akun — quad sama di kedua slot.
    const noPerModel = await js(`(() => ({
      detect: typeof window.__PC.detectProvider,
      setProvider: typeof window.__PC.setProvider,
      setProviderForSlot: typeof window.__PC.setProviderForSlot,
      syncAccountDocks: typeof window.__PC.syncAccountDocks,
      cuSpecies: [...document.querySelectorAll('.cu-composer-wrap .pixel-companion-dock')].map((d) => d.dataset.species).sort().join(','),
      apiSpecies: [...document.querySelectorAll('.api-composer-wrap .pixel-companion-dock')].map((d) => d.dataset.species).sort().join(','),
    }))()`);
    check('tidak ada API per-model/per-akun lagi (detect/setProvider/sync dihapus)', noPerModel.detect === 'undefined' && noPerModel.setProvider === 'undefined' && noPerModel.setProviderForSlot === 'undefined' && noPerModel.syncAccountDocks === 'undefined', JSON.stringify(noPerModel));
    check('quad SAMA di kedua slot (CU = API = clawd,cat,dragon,whale)', noPerModel.cuSpecies === 'cat,clawd,dragon,whale' && noPerModel.apiSpecies === 'cat,clawd,dragon,whale', JSON.stringify(noPerModel));

    // Toggle off/on.
    const toggle = await js(`(() => {
      const PC = window.__PC;
      PC.setEnabled(false);
      const off = [...document.querySelectorAll('.pixel-companion-dock')].map((d) => ({
        hidden: d.classList.contains('hidden'),
        display: getComputedStyle(d).display,
      }));
      PC.setEnabled(true);
      const on = [...document.querySelectorAll('.pixel-companion-dock')].map((d) => d.classList.contains('hidden'));
      return { off, on };
    })()`);
    check('toggle off sembunyikan kedelapan dock (quad CU + quad API)', toggle.off.length === 8 && toggle.off.every((o) => o.hidden && o.display === 'none'), JSON.stringify(toggle));
    check('toggle on tampilkan lagi', toggle.on.every((h) => h === false), JSON.stringify(toggle));

    // Bond & Codex (Prism): XP, cooldown, level 1->2 di 30 XP, persist localStorage.
    // Origin tes acak per run (port random) -> storage kosong di awal run.
    const bond = await js(`(() => {
      const PC = window.__PC;
      const t0 = Date.now();
      const first = PC.record('poke', 'whale', t0);
      const again = PC.record('poke', 'whale', t0 + 100); // cooldown 2,5 dtk -> 0 XP
      const later = PC.record('poke', 'whale', t0 + 60000);
      const seq = [
        ['pet', 6], ['tower_stack', 10], ['toss_angry', 3], ['typing_punct', 3], ['send_salute', 4],
      ];
      let lv = 0;
      seq.forEach(([id], i) => { const r = PC.record(id, 'whale', t0 + 120000 + i * 60000); if (r.leveledUp) lv = r.leveledUp; });
      const snap = PC.getBondSnapshot();
      PC._flushBond();
      const stored = JSON.parse(localStorage.getItem('haemuse:companion-bond-v1') || '{}');
      return {
        firstXp: first.xpGained, firstNew: first.discoveredNew,
        againXp: again.xpGained, laterXp: later.xpGained,
        leveledUp: lv, qwenXp: snap.pets.whale.xp, qwenLv: snap.pets.whale.lv,
        storedXp: stored.pets && stored.pets.whale ? stored.pets.whale.xp : null,
        catalogN: PC.CODEX_CATALOG.length,
      };
    })()`);
    check('bond: poke +4 XP, cooldown blokir, lalu +4 XP lagi', bond.firstXp === 4 && bond.firstNew && bond.againXp === 0 && bond.laterXp === 4, JSON.stringify(bond));
    check('bond: 30 XP -> naik Level 2', bond.leveledUp === 2 && bond.qwenLv === 2 && bond.qwenXp >= 30, JSON.stringify(bond));
    check('bond: 17 entri codex + tersimpan di localStorage (mini_crabs dihapus 13 Des 07:38 WIB)', bond.catalogN === 17 && bond.storedXp === bond.qwenXp, JSON.stringify(bond));

    // D) Feed + files_changed + selebrasi level-up (adopsi Prism v0.4.3:
    // dulu ketiganya terkunci 'segera').
    const codexSoon = await js(`(() => ({
      soon: window.__PC.CODEX_CATALOG.filter((e) => e.soon).map((e) => e.id),
      donutHint: window.__PC.CODEX_META.feed_donut.hint,
      coffeeHint: window.__PC.CODEX_META.feed_coffee.hint,
      filesHint: window.__PC.CODEX_META.files_changed.hint,
    }))()`);
    check('D: tidak ada lagi entri codex bertanda segera', codexSoon.soon.length === 0, JSON.stringify(codexSoon));
    check('D: hint codex feed/files_changed diperbarui', codexSoon.donutHint === 'Klik kanan companion' && codexSoon.coffeeHint === 'Alt+klik companion' && codexSoon.filesHint === 'Kirim pesan dengan file terlampir', JSON.stringify(codexSoon));

    // D1) Klik kanan cu dock -> donat (nyam!) + codex feed_donut tercatat.
    const donut = await js(`(() => {
      const PC = window.__PC;
      const before = (PC.getBondSnapshot().codex.feed_donut || {}).n || 0;
      const dock = document.getElementById('cu-pc-clawd');
      dock.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      const snap = PC.getBondSnapshot();
      return {
        before, after: (snap.codex.feed_donut || {}).n || 0,
        bubble: dock.querySelector('.pixel-bubble').textContent,
        jumping: dock.classList.contains('jumping'),
        heart: dock.querySelector('.pixel-heart').classList.contains('show-heart'),
      };
    })()`);
    check('D1: klik kanan -> donat tercatat + bubble nyam! + lompat + hati', donut.after === donut.before + 1 && donut.bubble === 'nyam!' && donut.jumping && donut.heart, JSON.stringify(donut));

    // D2) Alt+klik cu dock -> kopi (slurp~) + codex feed_coffee tercatat.
    const coffee = await js(`(() => {
      const PC = window.__PC;
      const before = (PC.getBondSnapshot().codex.feed_coffee || {}).n || 0;
      const dock = document.getElementById('cu-pc-clawd');
      const r = dock.getBoundingClientRect();
      dock.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, pointerId: 1, isPrimary: true, button: 0, altKey: true }));
      const snap = PC.getBondSnapshot();
      return {
        before, after: (snap.codex.feed_coffee || {}).n || 0,
        bubble: dock.querySelector('.pixel-bubble').textContent,
        jumping: dock.classList.contains('jumping'),
        heart: dock.querySelector('.pixel-heart').classList.contains('show-heart'),
        notDragging: !PC._state.drag,
      };
    })()`);
    check('D2: Alt+klik -> kopi tercatat + bubble slurp~ (tanpa drag)', coffee.after === coffee.before + 1 && coffee.bubble === 'slurp~' && coffee.jumping && coffee.heart && coffee.notDragging, JSON.stringify(coffee));

    // D3) files_changed via recordForSlot (jalur trigger onChatUtamaSlot).
    const filesChanged = await js(`(() => {
      const PC = window.__PC;
      const before = (PC.getBondSnapshot().codex.files_changed || {}).n || 0;
      const res = PC.recordForSlot('cu', 'files_changed');
      const after = (PC.getBondSnapshot().codex.files_changed || {}).n || 0;
      return { ok: res.ok, before, after, xp: res.xpGained };
    })()`);
    check('D3: recordForSlot files_changed ok + tercatat', filesChanged.ok === true && filesChanged.after === filesChanged.before + 1 && filesChanged.xp === 5, JSON.stringify(filesChanged));

    // D4) Level-up clawd: donat+kopi+files_changed sudah +29 XP; poke +4
    // -> 33 XP (Lv 2) dengan selebrasi lompat + hati + bubble "Level 2!".
    const levelUp = await js(`(() => {
      const PC = window.__PC;
      const dock = document.getElementById('cu-pc-clawd');
      const t0 = Date.now() + 1000000;
      const before = PC.getBondSnapshot().pets.clawd.xp;
      const r = PC.record('poke', 'clawd', t0);
      const snap = PC.getBondSnapshot();
      return {
        before, after: snap.pets.clawd.xp, lv: snap.pets.clawd.lv,
        leveledUp: r.leveledUp,
        bubble: dock.querySelector('.pixel-bubble').textContent,
        jumping: dock.classList.contains('jumping'),
        heart: dock.querySelector('.pixel-heart').classList.contains('show-heart'),
      };
    })()`);
    check('D4: level-up clawd -> Lv 2 + bubble Level 2! + lompat + hati', levelUp.leveledUp === 2 && levelUp.lv === 2 && levelUp.before === 29 && levelUp.after === 33 && levelUp.bubble === 'Level 2!' && levelUp.jumping && levelUp.heart, JSON.stringify(levelUp));

    // Doze ala Prism: diam 25 dtk -> mata tertutup + "Zzz"; klik -> bangun grumpy.
    const doze = await js(`(() => {
      const PC = window.__PC;
      const dock = document.getElementById('cu-pc-clawd');
      PC._state.perDock['cu-pc-clawd'].lastActive = Date.now() - 30000;
      PC._tick();
      const dozing = dock.classList.contains('dozing');
      const bubble = dock.querySelector('.pixel-bubble').textContent;
      PC.setDoze(dock, false);
      PC._state.perDock['cu-pc-clawd'].lastActive = Date.now();
      return { dozing, bubble, woke: !dock.classList.contains('dozing') };
    })()`);
    check('doze: idle 25 dtk -> mata tertutup + bubble Zzz', doze.dozing && doze.bubble === 'Zzz' && doze.woke, JSON.stringify(doze));

    // Patroli + working lebih cepat.
    const patrol = await js(`(() => {
      const dock = document.getElementById('cu-pc-clawd');
      const idle = getComputedStyle(dock).animationName;
      const idleDur = getComputedStyle(dock).animationDuration;
      dock.classList.add('working');
      const workDur = getComputedStyle(dock).animationDuration;
      dock.classList.remove('working');
      return { idle, idleDur, workDur };
    })()`);
    check('patroli jalan (animasi pcPatrol)', patrol.idle.includes('pcPatrol'), JSON.stringify(patrol));
    check('working jalan lebih cepat (30s -> 14s)', patrol.idleDur === '30s' && patrol.workDur === '14s', JSON.stringify(patrol));

    // Lompat + hati + langkah kaki.
    const acts = await js(`(() => {
      const PC = window.__PC;
      const dock = document.getElementById('cu-pc-clawd');
      dock.classList.add('working');
      const before = dock.classList.contains('step-b');
      PC._tick();
      const stepped = dock.classList.contains('step-b');
      dock.classList.remove('working');
      const jumped = PC.jump(dock);
      const jumping = dock.classList.contains('jumping');
      const hearted = PC.showHeart(dock);
      const heart = dock.querySelector('.pixel-heart');
      const heartAnim = getComputedStyle(heart).animationName;
      return { before, stepped, jumped, jumping, hearted, heartAnim, heartShown: heart.classList.contains('show-heart') };
    })()`);
    check('langkah kaki ganti frame tiap tick (working)', acts.stepped !== acts.before, JSON.stringify(acts));
    check('lompat: class .jumping muncul', acts.jumped && acts.jumping, JSON.stringify(acts));
    check('hati: class .show-heart + animasi pcHeartFloat', acts.hearted && acts.heartShown && acts.heartAnim.includes('pcHeartFloat'), JSON.stringify(acts));

    // Reduced-motion (motionLevel off) + pause saat hidden.
    const motion = await js(`(() => {
      const PC = window.__PC;
      const dock = document.getElementById('cu-pc-clawd');
      document.body.dataset.motionLevel = 'off';
      const reduced = PC.isReducedMotion();
      const animOff = getComputedStyle(dock).animationName;
      document.body.dataset.motionLevel = 'standard';
      PC.setPaused(true);
      const paused = document.body.classList.contains('pc-paused')
        && getComputedStyle(dock).animationPlayState === 'paused';
      PC.setPaused(false);
      const resumed = !document.body.classList.contains('pc-paused');
      return { reduced, animOff, paused, resumed };
    })()`);
    check('reduced-motion: isReducedMotion + animasi mati (off)', motion.reduced && motion.animOff === 'none', JSON.stringify(motion));
    check('pause hidden: body.pc-paused + animation-play-state paused', motion.paused && motion.resumed, JSON.stringify(motion));

    // Balik arah tiap ujung patroli.
    const flip = await js(`(() => {
      const PC = window.__PC;
      const dock = document.getElementById('cu-pc-clawd');
      PC._flipFacing(dock);
      const flipped = dock.classList.contains('facing-left')
        && getComputedStyle(dock).getPropertyValue('--pc-flip').trim() === '-1';
      PC._flipFacing(dock);
      return { flipped, back: !dock.classList.contains('facing-left') };
    })()`);
    check('balik arah: .facing-left + --pc-flip -1', flip.flipped && flip.back, JSON.stringify(flip));

    // ---------- B) Interaksi drag / angkat / tumpuk / lempar ----------
    const ptr = (type, target, x, y) => `(() => {
      const ev = new PointerEvent('${type}', { bubbles: true, cancelable: true, clientX: ${x}, clientY: ${y}, pointerId: 1, isPrimary: true, button: 0 });
      (${target}).dispatchEvent(ev);
      return true;
    })()`;
    const rectOf = async (id) => js(`(() => { const r = document.getElementById('${id}').getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; })()`);

    // B1) Drag horizontal pelan -> diangkat ke overlay saat bergerak,
    //     lepas pelan -> jatuh kembali ke bar asal.
    const cu0 = await rectOf('cu-pc-clawd');
    await js(ptr('pointerdown', `document.getElementById('cu-pc-clawd')`, cu0.cx, cu0.cy));
    for (let i = 1; i <= 4; i++) {
      await js(ptr('pointermove', 'window', cu0.cx + i * 15, cu0.cy));
      await sleep(70);
    }
    const midDrag = await js(`(() => {
      const d = document.getElementById('cu-pc-clawd');
      return { free: d.classList.contains('free'), inPlayground: d.parentNode.id === 'pixel-playground' };
    })()`);
    check('drag: companion pindah ke overlay (.free) saat diseret', midDrag.free && midDrag.inPlayground, JSON.stringify(midDrag));
    await js(ptr('pointerup', 'window', cu0.cx + 60, cu0.cy));
    await sleep(2600); // jatuh + jeda pulang 900ms
    const backHome = await js(`(() => {
      const d = document.getElementById('cu-pc-clawd');
      return { free: d.classList.contains('free'), home: d.parentNode.classList.contains('cu-composer-wrap') };
    })()`);
    check('lepas pelan: jatuh kembali ke bar asal', !backHome.free && backHome.home, JSON.stringify(backHome));

    // B2) Angkat vertikal -> terangkat, lepas -> kembali ke bar.
    // Turunkan dulu hampir ke bar (cy-10) sebelum lepas: dengan quad 4
    // spesies, lepas pelan dari 75px di atas TEPAT di atas teman lain =
    // menumpuk (by design); di cy-10 alas dock (50) sudah di bawah
    // ambang tumpuk (top+12=42) tapi masih dalam jangkauan nearHomeBar.
    const cu1 = await rectOf('cu-pc-clawd');
    await js(ptr('pointerdown', `document.getElementById('cu-pc-clawd')`, cu1.cx, cu1.cy));
    for (let i = 1; i <= 3; i++) {
      await js(ptr('pointermove', 'window', cu1.cx, cu1.cy - i * 25));
      await sleep(70);
    }
    const lifted = await js(`(() => {
      const d = document.getElementById('cu-pc-clawd');
      const r = d.getBoundingClientRect();
      return { free: d.classList.contains('free'), top: r.top, startTop: ${cu1.top} };
    })()`);
    check('angkat: companion terangkat dari bar (top naik)', lifted.free && lifted.top < lifted.startTop - 20, JSON.stringify(lifted));
    for (const dy of [-50, -25, -10]) {
      await js(ptr('pointermove', 'window', cu1.cx, cu1.cy + dy));
      await sleep(70);
    }
    await js(ptr('pointerup', 'window', cu1.cx, cu1.cy - 10));
    await sleep(2600);
    const backHome2 = await js(`(() => {
      const d = document.getElementById('cu-pc-clawd');
      return { free: d.classList.contains('free'), home: d.parentNode.classList.contains('cu-composer-wrap') };
    })()`);
    check('lepas dari angkatan: kembali ke bar asal', !backHome2.free && backHome2.home, JSON.stringify(backHome2));

    // B3) Klik (tanpa gerak) -> colek (poke): lompat setelah jeda 300ms.
    // Kelas .jumping hanya hidup 600ms -> polling sampai terlihat.
    const cu2 = await rectOf('cu-pc-clawd');
    await js(ptr('pointerdown', `document.getElementById('cu-pc-clawd')`, cu2.cx, cu2.cy));
    await js(ptr('pointerup', 'window', cu2.cx, cu2.cy));
    let clicked = false;
    for (let i = 0; i < 12 && !clicked; i++) {
      await sleep(50);
      clicked = await js(`(() => document.getElementById('cu-pc-clawd').classList.contains('jumping'))()`);
    }
    check('klik companion: colek -> lompat kecil', clicked === true, `jumping=${clicked}`);

    // B3b) Double-click -> elus (pet): hati muncul.
    const cu2b = await rectOf('cu-pc-clawd');
    await js(ptr('pointerdown', `document.getElementById('cu-pc-clawd')`, cu2b.cx, cu2b.cy));
    await js(ptr('pointerup', 'window', cu2b.cx, cu2b.cy));
    await js(ptr('pointerdown', `document.getElementById('cu-pc-clawd')`, cu2b.cx, cu2b.cy));
    await js(ptr('pointerup', 'window', cu2b.cx, cu2b.cy));
    const petted = await js(`(() => document.getElementById('cu-pc-clawd').querySelector('.pixel-heart').classList.contains('show-heart'))()`);
    check('double-click companion: elus -> hati muncul', petted === true, `show-heart=${petted}`);

    // B4) Tumpuk: api-clawd di atas cu-clawd -> diam stabil (tanpa lemparan tidak bergerak).
    const stacked = await js(`(() => {
      const PC = window.__PC;
      PC._stackDock('api-pc-clawd', 'cu-pc-clawd');
      const cu = document.getElementById('cu-pc-clawd');
      const api = document.getElementById('api-pc-clawd');
      const cr = cu.getBoundingClientRect(), ar = api.getBoundingClientRect();
      return {
        bothStacked: cu.classList.contains('stacked') && api.classList.contains('stacked'),
        col: (PC._stacks['cu-pc-clawd'] || {}).members || [],
        gap: cr.top - ar.bottom,
        apiTop: ar.top, apiLeft: ar.left,
      };
    })()`);
    check('tumpuk: 2 tingkat (api-clawd di atas cu-clawd), kolom tercatat', stacked.bothStacked && stacked.col.join(',') === 'cu-pc-clawd,api-pc-clawd' && Math.abs(stacked.gap - 2) < 3, JSON.stringify(stacked));
    await js(`(() => { for (let i = 0; i < 6; i++) window.__PC._tick(); })()`);
    await sleep(800);
    const stable = await js(`(() => {
      const api = document.getElementById('api-pc-clawd');
      const r = api.getBoundingClientRect();
      return { top: r.top, left: r.left };
    })()`);
    check('tumpukan DIAM stabil tanpa lemparan (tidak bergerak sendiri)', Math.abs(stable.top - stacked.apiTop) < 1.5 && Math.abs(stable.left - stacked.apiLeft) < 1.5, `before=${JSON.stringify({ top: stacked.apiTop, left: stacked.apiLeft })} after=${JSON.stringify(stable)}`);

    // B5) Lempar 1 companion ke tumpukan -> tumpukan roboh, lalu pulang.
    const thrown = await js(`(() => {
      const PC = window.__PC;
      PC._throwDock('api-pc-clawd', -60, 250); // atas dilempar ke alasnya
      for (let i = 0; i < 40; i++) PC._stepPhysics(16);
      return {
        stacksLeft: Object.keys(PC._stacks).length,
        cuFlying: !!PC._flying['cu-pc-clawd'],
        cuToppled: document.getElementById('cu-pc-clawd').classList.contains('toppled'),
        cuStacked: document.getElementById('cu-pc-clawd').classList.contains('stacked'),
        cuHome: document.getElementById('cu-pc-clawd').parentNode.classList.contains('cu-composer-wrap'),
      };
    })()`);
    // Bukti roboh: kolom hilang + alas tidak lagi berstatus .stacked
    // (alas bisa sudah jatuh-mendarat di barnya sendiri: cuHome=true).
    check('lempar ke tumpukan: kolom roboh (stack hilang, alas jatuh)', thrown.stacksLeft === 0 && !thrown.cuStacked, JSON.stringify(thrown));
    await sleep(4200); // jatuh + mantul + jeda pulang 900ms
    const afterFall = await js(`(() => ({
      cuHome: document.getElementById('cu-pc-clawd').parentNode.classList.contains('cu-composer-wrap'),
      apiHome: document.getElementById('api-pc-clawd').parentNode.classList.contains('api-composer-wrap'),
      cuFree: document.getElementById('cu-pc-clawd').classList.contains('free'),
      apiFree: document.getElementById('api-pc-clawd').classList.contains('free'),
      stacksLeft: Object.keys(window.__PC._stacks).length,
    }))()`);
    check('sesudah roboh: keduanya kembali ke bar masing-masing', afterFall.cuHome && afterFall.apiHome && !afterFall.cuFree && !afterFall.apiFree && afterFall.stacksLeft === 0, JSON.stringify(afterFall));

    // B6) Lempar ke companion yang SENDIRIAN (bukan tumpukan) -> cuma goyang, tidak jatuh.
    const lone = await js(`(() => {
      const PC = window.__PC;
      const cu = document.getElementById('cu-pc-clawd');
      const api = document.getElementById('api-pc-clawd');
      const cr = cu.getBoundingClientRect();
      PC._throwDock(api, 0, 0);
      const f = PC._flying[api.id];
      f.x = cr.left + 5; f.y = cr.top - 25; f.vx = 0; f.vy = 300; f.rot = 0; f.vrot = 0;
      api.style.left = f.x + 'px'; api.style.top = f.y + 'px';
      for (let i = 0; i < 30; i++) PC._stepPhysics(16);
      return {
        cuToppled: cu.classList.contains('toppled'),
        cuJumping: cu.classList.contains('jumping'),
        cuHome: cu.parentNode.classList.contains('cu-composer-wrap'),
        stacks: Object.keys(PC._stacks).length,
      };
    })()`);
    check('kena yang sendirian: goyang (jumping) tapi TIDAK jatuh/roboh', lone.cuJumping && !lone.cuToppled && lone.cuHome && lone.stacks === 0, JSON.stringify(lone));
    await js(`(() => { const PC = window.__PC; PC.returnHome(document.getElementById('api-pc-clawd')); PC.returnHome(document.getElementById('cu-pc-clawd')); })()`);

    // B7) Skenario kunci Hafiz: menara 2 tingkat + 1 companion (kucing)
    // dilempar ke menara -> menara roboh. (Mini-crab DIHAPUS 13 Des
    // 07:38 WIB atas perintah Hafiz — pelemparnya kini spesies biasa.)
    // PENTING (diagnosa 13 Des ~09:35 WIB, 10x run: 3 pass / 7 fail):
    // rect dock LEBAR (~95-124px, sprite + bubble) sementara wrap cuma
    // 600px — dragon/whale yang patroli SERING sudah menumpuk di titik
    // lempar (40px kanan menara): kucing menabrak mereka di langkah 0,
    // mental balik (vx +420), menara tidak pernah kena. Fisika app-nya
    // BENAR (tabrak dock sendirian = mental, itu perilaku B6); yang
    // salah skenario tesnya: jalur lempar harus bersih. Maka sembunyikan
    // dragon+whale SELAMA lempar (rect 0 -> dilewati loop tabrakan),
    // lalu tampilkan lagi segera sesudah 40 langkah.
    const catThrow = await js(`(() => {
      const PC = window.__PC;
      PC._stackDock('api-pc-clawd', 'cu-pc-clawd');
      const cu = document.getElementById('cu-pc-clawd');
      const api = document.getElementById('api-pc-clawd');
      const cat = document.getElementById('cu-pc-cat');
      const dragon = document.getElementById('cu-pc-dragon');
      const whale = document.getElementById('cu-pc-whale');
      dragon.classList.add('hidden');
      whale.classList.add('hidden');
      const ar = api.getBoundingClientRect();
      // Kucing terbang horizontal dari kanan ke arah menara.
      PC._throwDock(cat, 0, 0);
      const f = PC._flying[cat.id];
      f.x = ar.right + 40; f.y = ar.top; f.vx = -700; f.vy = 0; f.rot = 0; f.vrot = 0;
      cat.style.left = f.x + 'px'; cat.style.top = f.y + 'px';
      for (let i = 0; i < 40; i++) PC._stepPhysics(16);
      dragon.classList.remove('hidden');
      whale.classList.remove('hidden');
      return {
        stacksLeft: Object.keys(PC._stacks).length,
        cuFlying: !!PC._flying['cu-pc-clawd'],
        cuToppled: cu.classList.contains('toppled'),
        cuStacked: cu.classList.contains('stacked'),
        apiStacked: api.classList.contains('stacked'),
        apiFlying: !!PC._flying['api-pc-clawd'],
      };
    })()`);
    check('kucing dilempar ke menara: menara roboh (stack hilang)', catThrow.stacksLeft === 0 && !catThrow.cuStacked && !catThrow.apiStacked, JSON.stringify(catThrow));
    await sleep(4500);
    const afterCat = await js(`(() => ({
      cuHome: document.getElementById('cu-pc-clawd').parentNode.classList.contains('cu-composer-wrap'),
      apiHome: document.getElementById('api-pc-clawd').parentNode.classList.contains('api-composer-wrap'),
      catHome: document.getElementById('cu-pc-cat').parentNode.classList.contains('cu-composer-wrap'),
      stacksLeft: Object.keys(window.__PC._stacks).length,
    }))()`);
    check('sesudah roboh oleh kucing: ketiganya kembali ke bar', afterCat.cuHome && afterCat.apiHome && afterCat.catHome && afterCat.stacksLeft === 0, JSON.stringify(afterCat));

    // ---------- D) v0.4.4: quad TETAP — bukan per akun, fase tersebar ----------
    const quad = await js(`(() => {
      const cu = [...document.querySelectorAll('.cu-composer-wrap .pixel-companion-dock')];
      const api = [...document.querySelectorAll('.api-composer-wrap .pixel-companion-dock')];
      return {
        cuN: cu.length, apiN: api.length,
        cuSpecies: cu.map((d) => d.dataset.species).sort().join(','),
        delays: cu.map((d) => d.style.animationDelay),
        noBlack: [...document.querySelectorAll('.pixel-companion-dock .pixel-sprite svg')].every((svg) => !svg.outerHTML.includes('#000000')),
      };
    })()`);
    check('quad tetap: 4 spesies di CU + 4 di API (clawd,cat,dragon,whale)', quad.cuN === 4 && quad.apiN === 4 && quad.cuSpecies === 'cat,clawd,dragon,whale', JSON.stringify(quad));
    check('quad tetap: fase patroli tersebar (delay beda-beda)', new Set(quad.delays).size === 4 && quad.delays.every((d) => d.startsWith('-')), JSON.stringify(quad.delays));
    check('quad tetap: TIDAK ADA sprite hitam #000000 di semua dock', quad.noBlack === true, JSON.stringify(quad));
    // Klik (tanpa gerak) pada anggota BAWAH tumpukan tidak boleh merobohkan menara.
    const clickStack = await js(`(() => {
      const PC = window.__PC;
      PC._stackDock('api-pc-clawd', 'cu-pc-clawd');
      return Object.keys(PC._stacks).length;
    })()`);
    const cu3 = await rectOf('cu-pc-clawd');
    await js(ptr('pointerdown', `document.getElementById('cu-pc-clawd')`, cu3.cx, cu3.cy));
    await js(ptr('pointerup', 'window', cu3.cx, cu3.cy));
    await sleep(500);
    const clickStackAfter = await js(`(() => ({
      stacksLeft: Object.keys(window.__PC._stacks).length,
      apiStacked: document.getElementById('api-pc-clawd').classList.contains('stacked'),
      apiFlying: !!window.__PC._flying['api-pc-clawd'],
    }))()`);
    check('klik alas tumpukan (tanpa drag): menara TETAP berdiri, tidak roboh', clickStack === 1 && clickStackAfter.stacksLeft === 1 && clickStackAfter.apiStacked && !clickStackAfter.apiFlying, JSON.stringify(clickStackAfter));
    await js(`(() => { const PC = window.__PC; PC.returnHome(document.getElementById('api-pc-clawd')); PC.returnHome(document.getElementById('cu-pc-clawd')); })()`);
    const noTeleport = await js(`(() => {
      const d = document.getElementById('cu-pc-clawd');
      const delay = d.style.animationDelay || '';
      const left = d.getBoundingClientRect().left;
      return { delay, negative: delay.startsWith('-') && delay.endsWith('s'), left };
    })()`);
    check('returnHome: patroli lanjut dari fase tengah (animation-delay negatif), bukan teleport ke kiri', noTeleport.negative === true, JSON.stringify(noTeleport));

    // ---------- C) Statis: index.html + CSS + file modul ----------
    const realHtml = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
    check('index.html: script pixel-companion.js dimuat sebelum app.js',
      realHtml.indexOf('<script src="pixel-companion.js">') !== -1
      && realHtml.indexOf('<script src="pixel-companion.js">') < realHtml.indexOf('<script src="app.js">'));
    check('index.html: quad CU + quad API + playground + codex ada, TANPA kepiting mini',
      ['cu-pc-clawd', 'cu-pc-cat', 'cu-pc-dragon', 'cu-pc-whale', 'api-pc-clawd', 'api-pc-cat', 'api-pc-dragon', 'api-pc-whale'].every((id) => realHtml.includes(`id="${id}"`))
      && realHtml.includes('id="pixel-playground"') && !realHtml.includes('cu-mini-crab') && !realHtml.includes('mini-crab')
      && realHtml.includes('id="companion-codex"') && realHtml.includes('id="codex-grid"'));
    check('styles.css: aturan prefers-reduced-motion untuk companion ada',
      css.includes('@media (prefers-reduced-motion: reduce)') && css.includes('.pixel-companion-dock'));
    check('styles.css: overlay + state free/stacked ada',
      css.includes('#pixel-playground') && css.includes('.pixel-companion-dock.free') && css.includes('.pixel-companion-dock.stacked'));
    check('pixel-companion.js: tanpa aset eksternal (SVG inline data pixel Prism)',
      !PC_SRC.includes('http://') && !PC_SRC.includes('https://') && !PC_SRC.includes('url('));
    check('pixel-companion.js: 4 spesies + palet tetap + ambang lempar diekspor, tanpa warna provider hitam',
      PC_SRC.includes("FLICK_MIN") && ['clawd', 'cat', 'dragon', 'whale'].every((id) => PC_SRC.includes(`'${id}'`))
      && PC_SRC.includes("SPECIES_COLORS") && !PC_SRC.includes("gpt: '#000000'") && !PC_SRC.includes('PROVIDER_COLORS'));
    const creditsMd = fs.readFileSync(path.join(__dirname, '..', 'CREDITS.md'), 'utf8');
    check('CREDITS.md: atribusi GPL-3.0 Obsidian Prism dual-mascot-rig.js ada',
      creditsMd.includes('RMvdesi/obsidian-prism') && creditsMd.includes('GPL-3.0') && creditsMd.includes('dual-mascot-rig.js'));

    try { view.webContents.destroy(); } catch (_) {}
    console.log(`\nSemua ${passed} tes integrasi companion VM lolos.`);
  } finally {
    server.close();
  }
  app.quit();
}

app.whenReady().then(() => main().catch((e) => { console.error('FAIL -', e.message); app.exit(1); }));
