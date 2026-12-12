'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk pixel companion v0.4.3:
 * A) Dasar: 2 dock ada, 9 sprite orisinal render, ganti provider ikut
 *    model, toggle on/off, patroli jalan, working lebih cepat, lompat,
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

function dockHTML(id, bubbleId, bubbleText) {
  return `<div id="${id}" class="pixel-companion-dock" data-provider="muse" title="Musi — pixel companion HaeMuse (toggle di Pengaturan)">
    <span class="pixel-heart" aria-hidden="true">${HEART}</span>
    <div class="pixel-sprite" aria-hidden="true"></div>
    <span class="pixel-bubble" id="${bubbleId}">${bubbleText}</span>
  </div>`;
}
function crabHTML() {
  return `<div id="cu-mini-crab" class="pixel-companion-dock mini-crab" data-kind="mini" title="Kepiting mini — seret &amp; lempar ke tumpukan!">
    <span class="pixel-heart" aria-hidden="true">${HEART}</span>
    <div class="pixel-sprite" aria-hidden="true"></div>
  </div>`;
}

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head>
<body data-motion-level="standard" style="background:#191919;margin:0">
  <div id="pixel-playground" aria-hidden="true"></div>
  <div class="cu-composer-wrap" id="cu-wrap" style="width:600px;height:110px;margin:60px 0 0 40px;background:#232323">
    ${dockHTML('cu-pixel-companion', 'cu-pixel-bubble', 'siap!')}
    ${crabHTML()}
    <div class="cu-composer" style="height:90px"></div>
  </div>
  <div class="api-composer-wrap" id="api-wrap" style="width:600px;height:110px;margin:120px 0 0 40px;background:#232323">
    ${dockHTML('api-pixel-companion', 'api-pixel-bubble', 'siap bantu!')}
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
      cu: !!document.getElementById('cu-pixel-companion'),
      api: !!document.getElementById('api-pixel-companion'),
      crab: !!document.getElementById('cu-mini-crab'),
      pg: !!document.getElementById('pixel-playground'),
    }))()`);
    check('3 dock companion ada (cu + api + kepiting mini)', docks.cu && docks.api && docks.crab, JSON.stringify(docks));
    check('overlay #pixel-playground ada', docks.pg, JSON.stringify(docks));

    // 9 sprite orisinal render (SVG rect + 2 frame kaki) — tata-bahasa Prism
    // (grid 16x10, PX=3, pupil vertikal 1x2, shade).
    const sprites = await js(`(() => {
      const out = {};
      for (const id of window.__PC.PROVIDER_IDS) {
        window.__PC.setProvider('cu-pixel-companion', id);
        const svg = document.querySelector('#cu-pixel-companion .pixel-sprite svg');
        out[id] = svg ? {
          provider: document.getElementById('cu-pixel-companion').dataset.provider,
          rects: svg.querySelectorAll('rect').length,
          legGroups: svg.querySelectorAll('.pc-legs-a, .pc-legs-b').length,
          vb: svg.getAttribute('viewBox'),
          w: svg.getAttribute('width'),
        } : null;
      }
      window.__PC.setProvider('cu-pixel-companion', 'muse');
      const crabSvg = document.querySelector('#cu-mini-crab .pixel-sprite svg');
      out.crab = crabSvg ? { rects: crabSvg.querySelectorAll('rect').length, vb: crabSvg.getAttribute('viewBox'), w: crabSvg.getAttribute('width') } : null;
      return out;
    })()`);
    for (const id of ['muse', 'claude', 'gemini', 'gpt', 'api', 'deepseek', 'qwen', 'ollama', 'kimi']) {
      const s = sprites[id];
      check(`sprite ${id} render (Prism 16x10, rect>40, 2 frame kaki)`, !!s && s.provider === id && s.rects > 40 && s.legGroups === 2 && s.vb === '0 0 16 10' && s.w === '48', JSON.stringify(s));
    }
    check('sprite kepiting mini render (12x6, PX=3)', !!sprites.crab && sprites.crab.rects > 30 && sprites.crab.vb === '0 0 12 6' && sprites.crab.w === '36', JSON.stringify(sprites.crab));

    // Deteksi provider dari model/akun.
    const detect = await js(`(() => {
      const PC = window.__PC;
      return {
        claude: PC.detectProvider('claude-opus-4-5'),
        gemini: PC.detectProvider('gemini-2.5-pro'),
        gpt: PC.detectProvider('gpt-5'),
        deepseek: PC.detectProvider('deepseek-chat'),
        qwen: PC.detectProvider('qwen3-235b'),
        ollama: PC.detectProvider('llama3.1:8b'),
        kimi: PC.detectProvider('kimi-k2'),
        web: PC.detectProvider({ kind: 'web', provider: 'gemini' }),
        none: PC.detectProvider(null),
        api: PC.detectProvider('model-tanpa-nama-xyz'),
      };
    })()`);
    check('deteksi provider dari nama model (9 kasus)', detect.claude === 'claude' && detect.gemini === 'gemini'
      && detect.gpt === 'gpt' && detect.deepseek === 'deepseek' && detect.qwen === 'qwen'
      && detect.ollama === 'ollama' && detect.kimi === 'kimi' && detect.web === 'gemini'
      && detect.none === 'muse' && detect.api === 'api', JSON.stringify(detect));

    // Ganti provider per slot.
    const slot = await js(`(() => {
      window.__PC.setProviderForSlot('api', 'deepseek');
      window.__PC.setProviderForSlot('cu', 'kimi');
      return {
        api: document.getElementById('api-pixel-companion').dataset.provider,
        cu: document.getElementById('cu-pixel-companion').dataset.provider,
      };
    })()`);
    check('provider switch per slot (api=deepseek, cu=kimi)', slot.api === 'deepseek' && slot.cu === 'kimi', JSON.stringify(slot));
    await js(`(() => { window.__PC.setProviderForSlot('api', 'muse'); window.__PC.setProviderForSlot('cu', 'muse'); })()`);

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
    check('toggle off sembunyikan ketiga dock (cu + api + kepiting)', toggle.off.every((o) => o.hidden && o.display === 'none'), JSON.stringify(toggle));
    check('toggle on tampilkan lagi', toggle.on.every((h) => h === false), JSON.stringify(toggle));

    // Bond & Codex (Prism): XP, cooldown, level 1->2 di 30 XP, persist localStorage.
    // Origin tes acak per run (port random) -> storage kosong di awal run.
    const bond = await js(`(() => {
      const PC = window.__PC;
      const t0 = Date.now();
      const first = PC.record('poke', 'qwen', t0);
      const again = PC.record('poke', 'qwen', t0 + 100); // cooldown 2,5 dtk -> 0 XP
      const later = PC.record('poke', 'qwen', t0 + 60000);
      const seq = [
        ['pet', 6], ['tower_stack', 10], ['toss_angry', 3], ['typing_punct', 3], ['send_salute', 4],
      ];
      let lv = 0;
      seq.forEach(([id], i) => { const r = PC.record(id, 'qwen', t0 + 120000 + i * 60000); if (r.leveledUp) lv = r.leveledUp; });
      const snap = PC.getBondSnapshot();
      PC._flushBond();
      const stored = JSON.parse(localStorage.getItem('haemuse:companion-bond-v1') || '{}');
      return {
        firstXp: first.xpGained, firstNew: first.discoveredNew,
        againXp: again.xpGained, laterXp: later.xpGained,
        leveledUp: lv, qwenXp: snap.pets.qwen.xp, qwenLv: snap.pets.qwen.lv,
        storedXp: stored.pets && stored.pets.qwen ? stored.pets.qwen.xp : null,
        catalogN: PC.CODEX_CATALOG.length,
      };
    })()`);
    check('bond: poke +4 XP, cooldown blokir, lalu +4 XP lagi', bond.firstXp === 4 && bond.firstNew && bond.againXp === 0 && bond.laterXp === 4, JSON.stringify(bond));
    check('bond: 30 XP -> naik Level 2', bond.leveledUp === 2 && bond.qwenLv === 2 && bond.qwenXp >= 30, JSON.stringify(bond));
    check('bond: 18 entri codex + tersimpan di localStorage', bond.catalogN === 18 && bond.storedXp === bond.qwenXp, JSON.stringify(bond));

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
      const dock = document.getElementById('cu-pixel-companion');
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
      const dock = document.getElementById('cu-pixel-companion');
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

    // D4) Level-up muse: donat+kopi+files_changed sudah +29 XP; poke +4
    // -> 33 XP (Lv 2) dengan selebrasi lompat + hati + bubble "Level 2!".
    const levelUp = await js(`(() => {
      const PC = window.__PC;
      const dock = document.getElementById('cu-pixel-companion');
      const t0 = Date.now() + 1000000;
      const before = PC.getBondSnapshot().pets.muse.xp;
      const r = PC.record('poke', 'muse', t0);
      const snap = PC.getBondSnapshot();
      return {
        before, after: snap.pets.muse.xp, lv: snap.pets.muse.lv,
        leveledUp: r.leveledUp,
        bubble: dock.querySelector('.pixel-bubble').textContent,
        jumping: dock.classList.contains('jumping'),
        heart: dock.querySelector('.pixel-heart').classList.contains('show-heart'),
      };
    })()`);
    check('D4: level-up -> Lv 2 + bubble Level 2! + lompat + hati', levelUp.leveledUp === 2 && levelUp.lv === 2 && levelUp.before === 29 && levelUp.after === 33 && levelUp.bubble === 'Level 2!' && levelUp.jumping && levelUp.heart, JSON.stringify(levelUp));

    // Patroli kepiting mini (pcPatrolCrab, lebih cepat).
    const crabPatrol = await js(`(() => {
      const crab = document.getElementById('cu-mini-crab');
      return { anim: getComputedStyle(crab).animationName, dur: getComputedStyle(crab).animationDuration };
    })()`);
    check('kepiting mini patroli sendiri (pcPatrolCrab 12s)', crabPatrol.anim.includes('pcPatrolCrab') && crabPatrol.dur === '12s', JSON.stringify(crabPatrol));

    // Doze ala Prism: diam 25 dtk -> mata tertutup + "Zzz"; klik -> bangun grumpy.
    const doze = await js(`(() => {
      const PC = window.__PC;
      const dock = document.getElementById('cu-pixel-companion');
      PC._state.perDock['cu-pixel-companion'].lastActive = Date.now() - 30000;
      PC._tick();
      const dozing = dock.classList.contains('dozing');
      const bubble = dock.querySelector('.pixel-bubble').textContent;
      PC.setDoze(dock, false);
      PC._state.perDock['cu-pixel-companion'].lastActive = Date.now();
      return { dozing, bubble, woke: !dock.classList.contains('dozing') };
    })()`);
    check('doze: idle 25 dtk -> mata tertutup + bubble Zzz', doze.dozing && doze.bubble === 'Zzz' && doze.woke, JSON.stringify(doze));

    // Patroli + working lebih cepat.
    const patrol = await js(`(() => {
      const dock = document.getElementById('cu-pixel-companion');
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
      const dock = document.getElementById('cu-pixel-companion');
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
      const dock = document.getElementById('cu-pixel-companion');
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
      const dock = document.getElementById('cu-pixel-companion');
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
    const cu0 = await rectOf('cu-pixel-companion');
    await js(ptr('pointerdown', `document.getElementById('cu-pixel-companion')`, cu0.cx, cu0.cy));
    for (let i = 1; i <= 4; i++) {
      await js(ptr('pointermove', 'window', cu0.cx + i * 15, cu0.cy));
      await sleep(70);
    }
    const midDrag = await js(`(() => {
      const d = document.getElementById('cu-pixel-companion');
      return { free: d.classList.contains('free'), inPlayground: d.parentNode.id === 'pixel-playground' };
    })()`);
    check('drag: companion pindah ke overlay (.free) saat diseret', midDrag.free && midDrag.inPlayground, JSON.stringify(midDrag));
    await js(ptr('pointerup', 'window', cu0.cx + 60, cu0.cy));
    await sleep(2600); // jatuh + jeda pulang 900ms
    const backHome = await js(`(() => {
      const d = document.getElementById('cu-pixel-companion');
      return { free: d.classList.contains('free'), home: d.parentNode.classList.contains('cu-composer-wrap') };
    })()`);
    check('lepas pelan: jatuh kembali ke bar asal', !backHome.free && backHome.home, JSON.stringify(backHome));

    // B2) Angkat vertikal -> terangkat, lepas -> kembali ke bar.
    const cu1 = await rectOf('cu-pixel-companion');
    await js(ptr('pointerdown', `document.getElementById('cu-pixel-companion')`, cu1.cx, cu1.cy));
    for (let i = 1; i <= 3; i++) {
      await js(ptr('pointermove', 'window', cu1.cx, cu1.cy - i * 25));
      await sleep(70);
    }
    const lifted = await js(`(() => {
      const d = document.getElementById('cu-pixel-companion');
      const r = d.getBoundingClientRect();
      return { free: d.classList.contains('free'), top: r.top, startTop: ${cu1.top} };
    })()`);
    check('angkat: companion terangkat dari bar (top naik)', lifted.free && lifted.top < lifted.startTop - 20, JSON.stringify(lifted));
    await js(ptr('pointerup', 'window', cu1.cx, cu1.cy - 75));
    await sleep(2600);
    const backHome2 = await js(`(() => {
      const d = document.getElementById('cu-pixel-companion');
      return { free: d.classList.contains('free'), home: d.parentNode.classList.contains('cu-composer-wrap') };
    })()`);
    check('lepas dari angkatan: kembali ke bar asal', !backHome2.free && backHome2.home, JSON.stringify(backHome2));

    // B3) Klik (tanpa gerak) -> colek (poke): lompat setelah jeda 300ms.
    // Kelas .jumping hanya hidup 600ms -> polling sampai terlihat.
    const cu2 = await rectOf('cu-pixel-companion');
    await js(ptr('pointerdown', `document.getElementById('cu-pixel-companion')`, cu2.cx, cu2.cy));
    await js(ptr('pointerup', 'window', cu2.cx, cu2.cy));
    let clicked = false;
    for (let i = 0; i < 12 && !clicked; i++) {
      await sleep(50);
      clicked = await js(`(() => document.getElementById('cu-pixel-companion').classList.contains('jumping'))()`);
    }
    check('klik companion: colek -> lompat kecil', clicked === true, `jumping=${clicked}`);

    // B3b) Double-click -> elus (pet): hati muncul.
    const cu2b = await rectOf('cu-pixel-companion');
    await js(ptr('pointerdown', `document.getElementById('cu-pixel-companion')`, cu2b.cx, cu2b.cy));
    await js(ptr('pointerup', 'window', cu2b.cx, cu2b.cy));
    await js(ptr('pointerdown', `document.getElementById('cu-pixel-companion')`, cu2b.cx, cu2b.cy));
    await js(ptr('pointerup', 'window', cu2b.cx, cu2b.cy));
    const petted = await js(`(() => document.getElementById('cu-pixel-companion').querySelector('.pixel-heart').classList.contains('show-heart'))()`);
    check('double-click companion: elus -> hati muncul', petted === true, `show-heart=${petted}`);

    // B4) Tumpuk: api di atas cu -> diam stabil (tanpa lemparan tidak bergerak).
    const stacked = await js(`(() => {
      const PC = window.__PC;
      PC._stackDock('api-pixel-companion', 'cu-pixel-companion');
      const cu = document.getElementById('cu-pixel-companion');
      const api = document.getElementById('api-pixel-companion');
      const cr = cu.getBoundingClientRect(), ar = api.getBoundingClientRect();
      return {
        bothStacked: cu.classList.contains('stacked') && api.classList.contains('stacked'),
        col: (PC._stacks['cu-pixel-companion'] || {}).members || [],
        gap: cr.top - ar.bottom,
        apiTop: ar.top, apiLeft: ar.left,
      };
    })()`);
    check('tumpuk: 2 tingkat (api di atas cu), kolom tercatat', stacked.bothStacked && stacked.col.join(',') === 'cu-pixel-companion,api-pixel-companion' && Math.abs(stacked.gap - 2) < 3, JSON.stringify(stacked));
    await js(`(() => { for (let i = 0; i < 6; i++) window.__PC._tick(); })()`);
    await sleep(800);
    const stable = await js(`(() => {
      const api = document.getElementById('api-pixel-companion');
      const r = api.getBoundingClientRect();
      return { top: r.top, left: r.left };
    })()`);
    check('tumpukan DIAM stabil tanpa lemparan (tidak bergerak sendiri)', Math.abs(stable.top - stacked.apiTop) < 1.5 && Math.abs(stable.left - stacked.apiLeft) < 1.5, `before=${JSON.stringify({ top: stacked.apiTop, left: stacked.apiLeft })} after=${JSON.stringify(stable)}`);

    // B5) Lempar 1 companion ke tumpukan -> tumpukan roboh, lalu pulang.
    const thrown = await js(`(() => {
      const PC = window.__PC;
      PC._throwDock('api-pixel-companion', -60, 250); // atas dilempar ke alasnya
      for (let i = 0; i < 40; i++) PC._stepPhysics(16);
      return {
        stacksLeft: Object.keys(PC._stacks).length,
        cuFlying: !!PC._flying['cu-pixel-companion'],
        cuToppled: document.getElementById('cu-pixel-companion').classList.contains('toppled'),
        cuStacked: document.getElementById('cu-pixel-companion').classList.contains('stacked'),
        cuHome: document.getElementById('cu-pixel-companion').parentNode.classList.contains('cu-composer-wrap'),
      };
    })()`);
    // Bukti roboh: kolom hilang + alas tidak lagi berstatus .stacked
    // (alas bisa sudah jatuh-mendarat di barnya sendiri: cuHome=true).
    check('lempar ke tumpukan: kolom roboh (stack hilang, alas jatuh)', thrown.stacksLeft === 0 && !thrown.cuStacked, JSON.stringify(thrown));
    await sleep(4200); // jatuh + mantul + jeda pulang 900ms
    const afterFall = await js(`(() => ({
      cuHome: document.getElementById('cu-pixel-companion').parentNode.classList.contains('cu-composer-wrap'),
      apiHome: document.getElementById('api-pixel-companion').parentNode.classList.contains('api-composer-wrap'),
      cuFree: document.getElementById('cu-pixel-companion').classList.contains('free'),
      apiFree: document.getElementById('api-pixel-companion').classList.contains('free'),
      stacksLeft: Object.keys(window.__PC._stacks).length,
    }))()`);
    check('sesudah roboh: keduanya kembali ke bar masing-masing', afterFall.cuHome && afterFall.apiHome && !afterFall.cuFree && !afterFall.apiFree && afterFall.stacksLeft === 0, JSON.stringify(afterFall));

    // B6) Lempar ke companion yang SENDIRIAN (bukan tumpukan) -> cuma goyang, tidak jatuh.
    const lone = await js(`(() => {
      const PC = window.__PC;
      const cu = document.getElementById('cu-pixel-companion');
      const api = document.getElementById('api-pixel-companion');
      const cr = cu.getBoundingClientRect();
      PC._throwDock(api, 0, 0);
      const f = PC._flying[api.id];
      f.x = cr.left + 5; f.y = cr.top - 40; f.vx = 0; f.vy = 300; f.rot = 0; f.vrot = 0;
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
    await js(`(() => { const PC = window.__PC; PC.returnHome(document.getElementById('api-pixel-companion')); PC.returnHome(document.getElementById('cu-pixel-companion')); })()`);

    // B7) Skenario kunci Hafiz: menara 2 tingkat + KEPITING MINI dilempar
    // ke menara -> menara roboh. (Kepiting = pelempar ketiga.)
    const crabThrow = await js(`(() => {
      const PC = window.__PC;
      PC._stackDock('api-pixel-companion', 'cu-pixel-companion');
      const cu = document.getElementById('cu-pixel-companion');
      const api = document.getElementById('api-pixel-companion');
      const crab = document.getElementById('cu-mini-crab');
      const ar = api.getBoundingClientRect();
      // Kepiting terbang horizontal dari kanan ke arah menara.
      PC._throwDock(crab, 0, 0);
      const f = PC._flying[crab.id];
      f.x = ar.right + 40; f.y = ar.top; f.vx = -700; f.vy = 0; f.rot = 0; f.vrot = 0;
      crab.style.left = f.x + 'px'; crab.style.top = f.y + 'px';
      for (let i = 0; i < 40; i++) PC._stepPhysics(16);
      return {
        stacksLeft: Object.keys(PC._stacks).length,
        cuFlying: !!PC._flying['cu-pixel-companion'],
        cuToppled: cu.classList.contains('toppled'),
        cuStacked: cu.classList.contains('stacked'),
        apiStacked: api.classList.contains('stacked'),
        apiFlying: !!PC._flying['api-pixel-companion'],
      };
    })()`);
    check('kepiting dilempar ke menara: menara roboh (stack hilang)', crabThrow.stacksLeft === 0 && !crabThrow.cuStacked && !crabThrow.apiStacked, JSON.stringify(crabThrow));
    await sleep(4500);
    const afterCrab = await js(`(() => ({
      cuHome: document.getElementById('cu-pixel-companion').parentNode.classList.contains('cu-composer-wrap'),
      apiHome: document.getElementById('api-pixel-companion').parentNode.classList.contains('api-composer-wrap'),
      crabHome: document.getElementById('cu-mini-crab').parentNode.classList.contains('cu-composer-wrap'),
      stacksLeft: Object.keys(window.__PC._stacks).length,
    }))()`);
    check('sesudah roboh oleh kepiting: ketiganya kembali ke bar', afterCrab.cuHome && afterCrab.apiHome && afterCrab.crabHome && afterCrab.stacksLeft === 0, JSON.stringify(afterCrab));

    // ---------- C) Statis: index.html + CSS + file modul ----------
    const realHtml = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
    check('index.html: script pixel-companion.js dimuat sebelum app.js',
      realHtml.indexOf('<script src="pixel-companion.js">') !== -1
      && realHtml.indexOf('<script src="pixel-companion.js">') < realHtml.indexOf('<script src="app.js">'));
    check('index.html: kedua dock + playground + kepiting + codex ada',
      realHtml.includes('id="cu-pixel-companion"') && realHtml.includes('id="api-pixel-companion"')
      && realHtml.includes('id="pixel-playground"') && realHtml.includes('id="cu-mini-crab"')
      && realHtml.includes('id="companion-codex"') && realHtml.includes('id="codex-grid"'));
    check('styles.css: aturan prefers-reduced-motion untuk companion ada',
      css.includes('@media (prefers-reduced-motion: reduce)') && css.includes('.pixel-companion-dock'));
    check('styles.css: overlay + state free/stacked ada',
      css.includes('#pixel-playground') && css.includes('.pixel-companion-dock.free') && css.includes('.pixel-companion-dock.stacked'));
    check('pixel-companion.js: tanpa aset eksternal (murni buatan sendiri)',
      !PC_SRC.includes('http://') && !PC_SRC.includes('https://') && !PC_SRC.includes('url('));
    check('pixel-companion.js: 9 id provider + ambang lempar diekspor',
      PC_SRC.includes("FLICK_MIN") && ['muse', 'claude', 'gemini', 'gpt', 'api', 'deepseek', 'qwen', 'ollama', 'kimi'].every((id) => PC_SRC.includes(`'${id}'`)));

    try { view.webContents.destroy(); } catch (_) {}
    console.log(`\nSemua ${passed} tes integrasi companion VM lolos.`);
  } finally {
    server.close();
  }
  app.quit();
}

app.whenReady().then(() => main().catch((e) => { console.error('FAIL -', e.message); app.exit(1); }));
