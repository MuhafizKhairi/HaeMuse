'use strict';
/*
 * HaeMuse — Pixel Companion (v0.4.4)
 *
 * Empat hewan pixel TETAP yang selalu ada di ATAS chat bar (Chat Utama
 * + slot Akun API), apapun akun/model yang dipakai — web maupun API.
 * Koreksi Hafiz 13 Des 06:03 WIB: companion BUKAN per model ("pakai model
 * A ada icon A" itu salah tangkap). Yang benar kayak Obsidian Prism:
 * semua companion dari repo itu langsung ada di chat sebagai bawaan.
 *
 * Spesies tetap (quad Prism): clawd, cat, dragon, whale.
 * (Kepiting mini DIHAPUS 13 Des 07:38 WIB atas perintah Hafiz — masuk
 * list, diputuskan lagi nanti.)
 * Data pixel & palet sprite diambil langsung dari Obsidian Prism
 * (repo RMvdesi/obsidian-prism, GPL-3.0, file dual-mascot-rig.js:
 * PALETTES, CLAWD_PARTS, CAT_PARTS, DRAGON_PARTS, WHALE_PARTS).
 * Lihat CREDITS.md.
 * Palet tiap spesies TETAP (bukan warna provider): clawd #d97757,
 * cat #947fd6, dragon #d7dfef, whale #4e6fff — jadi sprite TIDAK PERNAH
 * jadi hitam (bug 13 Des 06:00 WIB: provider GPT/ollama/kimi = #000000).
 *
 * - Jalan: patroli kiri-kanan (animasi CSS pcPatrol di dock), kaki
 *   melangkah 2 frame (grup .pc-legs-a/.pc-legs-b), sesekali lompat,
 *   sesekali muncul hati pixel di atas kepala. Keempat spesies patroli
 *   dengan fase tersebar (animation-delay negatif) supaya tidak menumpuk.
 * - Status kerja: jalan lebih cepat + langkah lebih rapat + lompat lebih
 *   sering (baca class .working di dock — di-toggle app.js untuk SEMUA
 *   dock di slot yang bekerja).
 * - Ringan: animasi CSS + 1 interval 160ms untuk semua dock (tanpa canvas,
 *   tanpa requestAnimationFrame). Pause saat window hidden
 *   (visibilitychange -> body.pc-paused) + hormati prefers-reduced-motion
 *   dan motionLevel 'off' (cek tiap tick + aturan CSS).
 * - Toggle di Pengaturan (field-pixel-companion, settings.pixelCompanion)
 *   sudah ada sejak v0.4.0 — modul ini hanya menuruti class .hidden.
 * - Interaksi (v0.4.3): drag horizontal di atas bar, angkat (drag
 *   vertikal) ke overlay window-level, susun/tumpuk antar companion
 *   (letak pelan di atas teman -> menempel diam), lempar (flick) ->
 *   projectile + gravitasi; tumpukan HANYA roboh kalau kena lemparan.
 * - Klik/colek TIDAK lagi merobohkan menara (detach hanya saat diangkat);
 *   pulang tanpa teleport (animation-delay negatif).
 *
 * Modul murni UMD (seperti theme-logic.js): bisa di-require di Node
 * untuk tes logika, dan terekspos sebagai window.HAE_PIXEL_COMPANION
 * di renderer. Akses DOM hanya di dalam fungsi, bukan saat load.
 */
(function (root, factory) {
  const exportsObj = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  }
  if (root) {
    root.HAE_PIXEL_COMPANION = exportsObj;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Spesies TETAP (quad Prism) — selalu ada di chat, tidak terikat
  // akun/model (koreksi Hafiz 13 Des 06:03 WIB). Palet TETAP per spesies
  // (warna Prism, BUKAN warna provider) — sprite tidak pernah hitam.
  const SPECIES = ['clawd', 'cat', 'dragon', 'whale'];
  const SPECIES_COLORS = {
    clawd: '#d97757', cat: '#947fd6', dragon: '#d7dfef', whale: '#4e6fff',
  };
  const SPECIES_NAMES = {
    clawd: 'Clawd', cat: 'Kucing', dragon: 'Naga', whale: 'Paus',
  };
  // --- Data pixel & palet maskot Obsidian Prism (RMvdesi/obsidian-prism, GPL-3.0) ---
  // Sumber: dual-mascot-rig.js (PALETTES, CLAWD_PARTS, CAT_PARTS, DRAGON_PARTS,
  // WHALE_PARTS).
  // PX = 3 untuk 4 spesies utama (clawd 16x10 -> 48x30, cat 16x11 -> 48x33,
  // dragon 18x11 -> 54x33, whale 20x10 -> 60x30). TICK 100ms, tanpa outline
  // hitam, pupil 1x2 'o', shade 's', detail warna asli Prism (q/U/T/X/H/R).
  const HEART_COLOR = '#ff5c8a';
  // Peta hati 7x6 — sama dengan SVG hati di index.html (X = isi).
  const HEART_ROWS = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];

  const SPRITES = {
    clawd: {
      w: 16, h: 10, px: 3,
      palette: { '#': '#d97757', s: '#bf684c', o: '#141413' },
      body: {
        y0: 0,
        rows: [
          '..############..',
          '..############..',
          '..############..',
          '..############..',
          '..############..',
          '################',
          '################',
          '..############..',
        ],
      },
      eyesOpen: { y0: 2, rows: ['....o......o....', '....o......o....'] },
      eyesShut: { y0: 3, rows: ['...oo......oo...'] },
      legsA: { y0: 8, rows: ['...#.s....#.s...', '...#......#.....'] },
      legsB: { y0: 8, rows: ['...s.#....s.#...', '.....#......#...'] },
    },
    cat: {
      w: 16, h: 11, px: 3,
      palette: { '#': '#947fd6', s: '#735eb5', o: '#141413' },
      body: {
        y0: 0,
        rows: [
          '..#..........#..',
          '..##........##..',
          '..############..',
          '..############..',
          '..############..',
          '..############..',
          '..############..',
          '..############..',
          '..############..',
        ],
      },
      eyesOpen: { y0: 4, rows: ['....o......o....', '....o......o....'] },
      eyesShut: { y0: 5, rows: ['...oo......oo...'] },
      legsA: {
        y0: 4,
        rows: [
          '...............s',
          '...............#',
          '...............#',
          '..............##',
          '................',
          '...#.s....#.s...',
          '...#......#.....',
        ],
      },
      legsB: {
        y0: 4,
        rows: [
          '...............#',
          '...............#',
          '..............s#',
          '..............#.',
          '................',
          '...s.#....s.#...',
          '.....#......#...',
        ],
      },
    },
    dragon: {
      w: 18, h: 11, px: 3,
      palette: {
        '#': '#d7dfef', s: '#95a1c2', o: '#1e1936',
        q: '#bfbde6', U: '#edf1fc', T: '#a3a5d6', X: '#818ab2',
      },
      body: {
        y0: 0,
        rows: [
          '..T............T..',
          '...XT........TX...',
          '..############....',
          'X.############.X..',
          'Xq############qX..',
          '.X############X...',
          '..###UUUUUU###....',
          '..###qqqqqq###....',
          '..###UUUUUU###....',
        ],
      },
      eyesOpen: { y0: 4, rows: ['....o......o......', '....o......o......'] },
      eyesShut: { y0: 5, rows: ['...oo......oo.....'] },
      legsA: {
        y0: 5,
        rows: [
          '.................T',
          '................XT',
          '...............##.',
          '..............##s.',
          '...##......ss.....',
          '...##.............',
        ],
      },
      legsB: {
        y0: 6,
        rows: [
          '.................T',
          '...............##T',
          '..............##s.',
          '...ss......##.....',
          '...........##.....',
        ],
      },
    },
    whale: {
      w: 20, h: 10, px: 3,
      palette: { '#': '#4e6fff', s: '#3450cf', o: '#141413', U: '#e5f0ff', T: '#a8cbff' },
      body: {
        y0: 1,
        rows: [
          '...##########.......',
          '..############......',
          '..############......',
          '..############......',
          '..############......',
          '..##UUUUUUUU##......',
          '..#UUUUUUUUUU#......',
          '...#UUUUUUUU#.......',
          '....TTTTTTTT........',
        ],
      },
      eyesOpen: { y0: 3, rows: ['....o......o........', '....o......o........'] },
      eyesShut: { y0: 4, rows: ['...oo......oo.......'] },
      legsA: {
        y0: 0,
        rows: [
          '...............#..#.',
          '...............####.',
          '...............###..',
          '..............###...',
          '.............###....',
          'ss...........##s....',
          '.s..................',
        ],
      },
      legsB: {
        y0: 2,
        rows: [
          '................#..#',
          '...............####.',
          '...............###..',
          '..............###...',
          '.s...........##s....',
          'ss..................',
        ],
      },
    },
  };
  // Warna sprite = palet TETAP spesies (bukan warna provider — itu yang
  // bikin GPT/ollama/kimi jadi hitam #000000 di v0.4.3).
  function speciesColor(id) {
    return SPECIES_COLORS[id] || SPECIES_COLORS.clawd;
  }

  function layerToRects(layer, palette) {
    if (!layer || !layer.rows) return '';
    const y0 = layer.y0 || 0;
    let out = '';
    for (let y = 0; y < layer.rows.length; y++) {
      const row = layer.rows[y];
      for (let x = 0; x < row.length; x++) {
        const fill = palette[row[x]];
        if (fill) out += `<rect x="${x}" y="${y0 + y}" width="1" height="1" fill="${fill}"/>`;
      }
    }
    return out;
  }

  // Sprite Prism W x H pada skala sp.px (3 untuk 4 spesies utama).
  // Urutan layer mengikuti buildClipLayers Prism: ekor/kaki di belakang badan, mata di atas.
  // opts.shut: mata tertutup gaya Prism (eyes.shut) saat doze.
  function buildSpriteSVG(speciesId, opts) {
    const id = SPRITES[speciesId] ? speciesId : 'clawd';
    const sp = SPRITES[id];
    const shut = !!(opts && opts.shut);
    const px = sp.px || 3;
    const eyes = shut ? sp.eyesShut : sp.eyesOpen;
    return `<svg class="pc-svg" viewBox="0 0 ${sp.w} ${sp.h}" width="${sp.w * px}" height="${sp.h * px}" shape-rendering="crispEdges" aria-hidden="true">`
      + `<g class="pc-legs-a">${layerToRects(sp.legsA, sp.palette)}</g>`
      + `<g class="pc-legs-b">${layerToRects(sp.legsB, sp.palette)}</g>`
      + layerToRects(sp.body, sp.palette)
      + layerToRects(eyes, sp.palette)
      + `</svg>`;
  }

  function buildHeartSVG() {
    let out = `<svg viewBox="0 0 7 6" width="14" height="12" shape-rendering="crispEdges" aria-hidden="true">`;
    for (let y = 0; y < HEART_ROWS.length; y++) {
      for (let x = 0; x < HEART_ROWS[y].length; x++) {
        if (HEART_ROWS[y][x] === 'X') out += `<rect x="${x}" y="${y}" width="1" height="1" fill="${HEART_COLOR}"/>`;
      }
    }
    return out + '</svg>';
  }

  // Quad tetap per slot: 4 spesies di Chat Utama + 4 di slot API.
  const SLOT_DOCK_IDS = {
    cu: ['cu-pc-clawd', 'cu-pc-cat', 'cu-pc-dragon', 'cu-pc-whale'],
    api: ['api-pc-clawd', 'api-pc-cat', 'api-pc-dragon', 'api-pc-whale'],
  };
  const ALL_DOCKS = [...SLOT_DOCK_IDS.cu, ...SLOT_DOCK_IDS.api];
  const TICK_MS = 100; // Prism TICK=100ms (denyut animasi diskret)
  const DOZE_TICK_MS = 400; // Prism DOZE_TICK=400ms (saat tidur/doze)
  const DOZE_AFTER_MS = 25000; // diam 25 dtk -> doze (mata tertutup, "Zzz")
  const _state = {
    started: false, timer: null, tickCount: 0,
    perDock: {}, // dockId -> { jumpIn, heartIn }
    stacks: {},   // columnId (id dock bawah) -> { members: [dockId, ...] }
    flying: {},   // dockId -> { x,y,w,h,vx,vy,rot,vrot,toppled,hitAt }
    drag: null,   // { dock, startX, startY, rect, lifted, samples, x, y }
    returnTimers: {},
  };
  let _physTimer = null;

  /* ---------- Interaksi: drag + angkat + tumpuk + lempar (v0.4.3) ----------
     Aturan Hafiz (23:06 WIB): tumpukan BERDIRI DIAM kalau tidak dilempar;
     tumpukan HANYA roboh kalau ada companion yang DILEMPAR (flick, ada
     kecepatan) dan mengenai tumpukan itu. Jadi:
     - Stack stabil: anggota tumpukan tanpa timer/fisika, diam total.
     - Lempar = projectile (kecepatan awal + gravitasi + pantulan).
     - Kena anggota tumpukan -> SELURUH kolom roboh (jatuh + guling,
       lalu kembali ke bar masing-masing).
     - Kena companion yang sendirian -> cuma mental + goyang (bukan
       tumpukan, jadi tidak jatuh).
     - Letak pelan (tanpa kecepatan) di tempat lain -> jatuh kembali ke
       bar asalnya (gravitasi ringan + mendarat di bar).
     Fisika ringan: 1 interval 16ms yang HANYA jalan saat ada yang
     terbang/jatuh; diam total saat window hidden (skip saat
     document.hidden) dan saat reduced-motion (lempar dimatikan, lepas
     langsung kembali ke bar). Catatan: #api-chat & #chat-utama saling
     eksklusif (satu view aktif), jadi 2 companion hanya bisa bertemu
     lewat overlay #pixel-playground saat salah satunya diangkat. */
  const PLAYGROUND_ID = 'pixel-playground';
  const GRAVITY = 2600;      // px/s^2
  const FLICK_MIN = 800;     // px/s — di bawah ini = letak pelan, bukan lempar
  const THROW_MAX = 2400;    // px/s — batas kecepatan lempar
  const RESTITUTION = 0.45;  // pantulan dinding/lantai (cepat reda biar cepat pulang)

  // Semua dock yang ADA di DOM (bukan daftar ID hardcode).
  function docks() {
    if (typeof document === 'undefined') return [];
    return Array.from(document.querySelectorAll('.pixel-companion-dock'));
  }

  function dockEl(dockOrId) {
    if (!dockOrId) return null;
    if (typeof dockOrId === 'string') {
      return (typeof document !== 'undefined') ? document.getElementById(dockOrId) : null;
    }
    return dockOrId;
  }

  function isReducedMotion() {
    if (typeof document !== 'undefined' && document.body
      && document.body.dataset && document.body.dataset.motionLevel === 'off') return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
    }
    return false;
  }

  function isDockActive(dock) {
    return !!dock && !dock.classList.contains('hidden');
  }

  // Render ulang sprite dock dari dataset.species-nya (palet tetap).
  function renderSpecies(dockOrId) {
    const dock = dockEl(dockOrId);
    if (!dock) return false;
    const id = SPRITES[dock.dataset.species] ? dock.dataset.species : 'clawd';
    dock.dataset.species = id;
    const sprite = dock.querySelector('.pixel-sprite');
    if (sprite) sprite.innerHTML = buildSpriteSVG(id, { shut: dock.classList.contains('dozing') });
    const name = SPECIES_NAMES[id] || id;
    dock.title = `${name} — pixel companion HaeMuse (toggle di Pengaturan)`;
    return true;
  }
  function docksForSlot(slotKey) {
    return (SLOT_DOCK_IDS[slotKey] || []).map((id) => dockEl(id)).filter(Boolean);
  }

  function setEnabled(on) {
    docks().forEach((dock) => {
      if (!on) returnHome(dock); // pulangkan dulu yang sedang diangkat/terbang/menumpuk
      dock.classList.toggle('hidden', !on);
    });
  }

  function setPaused(paused) {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('pc-paused', !!paused);
  }

  function jump(dockOrId) {
    const dock = dockEl(dockOrId);
    if (!dock || isReducedMotion()) return false;
    dock.classList.remove('jumping');
    void dock.offsetWidth; // restart animasi lompat
    dock.classList.add('jumping');
    // Token: timer lompatan lama tidak boleh menghapus lompatan baru
    // yang dimulai sebelum timer lama menembak.
    const t = (dock._pcJumpToken = (dock._pcJumpToken || 0) + 1);
    setTimeout(() => { if (dock._pcJumpToken === t) dock.classList.remove('jumping'); }, 600);
    return true;
  }

  function showHeart(dockOrId) {
    const dock = dockEl(dockOrId);
    if (!dock || isReducedMotion()) return false;
    const heart = dock.querySelector('.pixel-heart');
    if (!heart) return false;
    heart.classList.remove('show-heart');
    void heart.offsetWidth;
    heart.classList.add('show-heart');
    const t = (dock._pcHeartToken = (dock._pcHeartToken || 0) + 1);
    setTimeout(() => { if (dock._pcHeartToken === t) heart.classList.remove('show-heart'); }, 1300);
    return true;
  }

  function _flipFacing(dock) {
    dock.classList.toggle('facing-left');
  }

  function _rand(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  // Satu tick 160ms untuk kedua dock: langkah kaki + jadwal lompat/hati.
  // Diam total saat tab hidden, reduced-motion, atau dock disembunyikan.
  function _tick() {
    _state.tickCount++;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (isReducedMotion()) return;
    docks().forEach((dock) => {
      if (!isDockActive(dock)) return;
      if (dock.classList.contains('free')) return; // di-drag / terbang / menumpuk
      if (dock.classList.contains('stacked')) return; // tumpukan diam total
      const id = dock.id;
      const st = _state.perDock[id] || (_state.perDock[id] = { jumpIn: _rand(40, 90), heartIn: _rand(120, 220), lastActive: Date.now() });
      const working = dock.classList.contains('working');
      // Doze ala Prism: diam >25 dtk (tidak bekerja) -> mata tertutup, "Zzz".
      if (working) {
        st.lastActive = Date.now();
      } else if (Date.now() - (st.lastActive || Date.now()) > DOZE_AFTER_MS) {
        setDoze(dock, true);
      }
      if (dock.classList.contains('dozing')) return; // tidur: 0fps, diam total
      // Langkah: tiap tick saat bekerja, tiap 2 tick saat idle.
      if (working || _state.tickCount % 2 === 0) dock.classList.toggle('step-b');
      if (--st.jumpIn <= 0) {
        jump(dock);
        st.jumpIn = working ? _rand(18, 40) : _rand(40, 90);
      }
      if (--st.heartIn <= 0) {
        showHeart(dock);
        st.heartIn = _rand(120, 220);
      }
    });
  }

  /* ---------- Bond & Codex (diadaptasi dari Prism mascot-bond-core) ----------
     17 interaksi, XP, cooldown, level 1-5 (0/30/90/200/360 XP) — sama
     seperti Prism, tapi per SPESIES (4) bukan per provider.
     Simpan lokal: localStorage 'haemuse:companion-bond-v1' (tanpa ubah
     main.js/settings, mengikuti pola Prism). Event 'hae:companion-bond'
     untuk UI Codex di Pengaturan. */
  const BOND_KEY = 'haemuse:companion-bond-v1';
  const BOND_LEVELS = [
    { lv: 1, minXp: 0, title: 'Kenalan' },
    { lv: 2, minXp: 30, title: 'Teman' },
    { lv: 3, minXp: 90, title: 'Sahabat' },
    { lv: 4, minXp: 200, title: 'Keluarga' },
    { lv: 5, minXp: 360, title: 'Legenda' },
  ];
  const CODEX_CATALOG = [
    { id: 'poke', cat: 'direct', xp: 4, cdMs: 2500 },
    { id: 'pet', cat: 'direct', xp: 6, cdMs: 4000 },
    { id: 'feed_donut', cat: 'direct', xp: 12, cdMs: 8000 },
    { id: 'feed_coffee', cat: 'direct', xp: 12, cdMs: 8000 },
    { id: 'sleep_wake', cat: 'direct', xp: 5, cdMs: 5000 },
    { id: 'tower_stack', cat: 'direct', xp: 10, cdMs: 12000 },
    { id: 'toss_angry', cat: 'direct', xp: 3, cdMs: 10000 },
    { id: 'chroma_cat', cat: 'direct', xp: 15, cdMs: 30000, secret: true },
    { id: 'typing_punct', cat: 'workflow', xp: 3, cdMs: 8000 },
    { id: 'send_salute', cat: 'workflow', xp: 4, cdMs: 5000 },
    { id: 'slash_theater', cat: 'workflow', xp: 8, cdMs: 10000 },
    { id: 'camp_handoff', cat: 'workflow', xp: 4, cdMs: 6000 },
    { id: 'code_copied', cat: 'workflow', xp: 5, cdMs: 8000 },
    { id: 'ripple_gaze', cat: 'workflow', xp: 3, cdMs: 12000 },
    { id: 'task_complete', cat: 'ecosystem', xp: 8, cdMs: 15000 },
    { id: 'files_changed', cat: 'ecosystem', xp: 5, cdMs: 12000 },
    { id: 'drag_social', cat: 'ecosystem', xp: 6, cdMs: 15000 },
  ];
  const CODEX_BY_ID = Object.fromEntries(CODEX_CATALOG.map((e) => [e.id, e]));
  const CODEX_META = {
    poke: { name: 'Colek', hint: 'Klik companion sekali' },
    pet: { name: 'Elus', hint: 'Double-click companion' },
    feed_donut: { name: 'Kasih donat', hint: 'Klik kanan companion' },
    feed_coffee: { name: 'Kasih kopi', hint: 'Alt+klik companion' },
    sleep_wake: { name: 'Bangunin', hint: 'Klik companion yang lagi doze (Zzz)' },
    tower_stack: { name: 'Menara', hint: 'Tumpuk companion di atas yang lain' },
    toss_angry: { name: 'Lempar', hint: 'Flick companion sampai terlempar' },
    chroma_cat: { name: '???', hint: 'Rahasia' },
    typing_punct: { name: 'Tanda baca', hint: 'Ketik . ! ? di chat' },
    send_salute: { name: 'Salam kirim', hint: 'Kirim pesan ke agent' },
    slash_theater: { name: 'Teater slash', hint: 'Ketik / di chat' },
    camp_handoff: { name: 'Handoff', hint: 'Pindah Chat Utama ↔ API' },
    code_copied: { name: 'Salin kode', hint: 'Salin konteks hot-swap' },
    ripple_gaze: { name: 'Tatapan', hint: 'Arahkan kursor ke companion' },
    task_complete: { name: 'Tugas selesai', hint: 'Agent selesai bekerja' },
    files_changed: { name: 'File berubah', hint: 'Kirim pesan dengan file terlampir' },
    drag_social: { name: 'Seret-seretan', hint: 'Seret companion / tabrakan' },
  };
  const _bondLast = new Map();
  let _bondTimer = null;
  function emptyBond() {
    const pets = {};
    for (const id of SPECIES) pets[id] = { xp: 0 };
    return { v: 1, pets, codex: {} };
  }
  function loadBond() {
    const base = emptyBond();
    try {
      if (typeof localStorage === 'undefined') return base;
      const raw = localStorage.getItem(BOND_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1) return base;
      // Migrasi sekali jalan (v0.4.4): Bond lama per provider dipetakan
      // ke spesies (claude->clawd, gemini->cat, gpt->dragon, deepseek->whale).
      const LEGACY_MAP = { clawd: 'claude', cat: 'gemini', dragon: 'gpt', whale: 'deepseek' };
      for (const id of SPECIES) {
        let xp = Number(parsed.pets && parsed.pets[id] && parsed.pets[id].xp);
        if (!Number.isFinite(xp) || xp <= 0) xp = Number(parsed.pets && parsed.pets[LEGACY_MAP[id]] && parsed.pets[LEGACY_MAP[id]].xp);
        if (Number.isFinite(xp) && xp > 0) base.pets[id].xp = Math.floor(xp);
      }
      if (parsed.codex && typeof parsed.codex === 'object') {
        for (const [id, rec] of Object.entries(parsed.codex)) {
          if (!CODEX_BY_ID[id] || !rec) continue;
          const n = Number(rec.n);
          if (Number.isFinite(n) && n > 0) base.codex[id] = { n: Math.floor(n), p: Array.isArray(rec.p) ? rec.p.filter((p) => SPECIES.includes(p)) : [] };
        }
      }
    } catch (_) {}
    return base;
  }
  let _bond = loadBond();
  function saveBondNow() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(BOND_KEY, JSON.stringify(_bond));
    } catch (_) {}
  }
  function scheduleBondSave() {
    if (_bondTimer) return;
    _bondTimer = setTimeout(() => { _bondTimer = null; saveBondNow(); }, 2500);
  }
  function resolveBondLevel(xp) {
    const val = Number.isFinite(Number(xp)) ? Math.max(0, Number(xp)) : 0;
    let idx = 0;
    for (let i = 1; i < BOND_LEVELS.length; i++) if (val >= BOND_LEVELS[i].minXp) idx = i;
    const cur = BOND_LEVELS[idx], nxt = BOND_LEVELS[idx + 1] || null;
    return { lv: cur.lv, title: cur.title, minXp: cur.minXp, nextMinXp: nxt ? nxt.minXp : null, xp: val,
      progress: nxt ? Math.max(0, Math.min(1, (val - cur.minXp) / (nxt.minXp - cur.minXp))) : 1 };
  }
  function getBondSnapshot() {
    const pets = {}, codex = {};
    for (const id of SPECIES) pets[id] = { xp: _bond.pets[id].xp, ...resolveBondLevel(_bond.pets[id].xp) };
    for (const e of CODEX_CATALOG) {
      const rec = _bond.codex[e.id];
      if (rec) codex[e.id] = { n: rec.n, p: rec.p.slice() };
    }
    return { v: 1, pets, codex };
  }
  function dockBySpecies(id) {
    return docks().find((d) => d.dataset.species === id) || null;
  }
  // Spesies pemilik interaksi.
  function speciesOf(dock) {
    if (!dock) return 'clawd';
    return (dock.dataset.species && SPECIES.includes(dock.dataset.species)) ? dock.dataset.species : 'clawd';
  }
  function flashBubble(dock, text, ms) {
    const bubble = dock && dock.querySelector('.pixel-bubble');
    if (!bubble) return;
    const prev = bubble.textContent;
    bubble.textContent = text;
    setTimeout(() => { if (bubble.textContent === text) bubble.textContent = prev; }, ms || 1200);
  }
  // Beri XP ke SATU spesies untuk satu entri codex (cooldown per spesies).
  function grantXp(entryId, speciesId, nowMs) {
    const item = CODEX_BY_ID[entryId];
    const fail = { ok: false, entryId, xpGained: 0, leveledUp: 0 };
    if (!item || item.soon || !SPECIES.includes(speciesId)) return fail;
    const tNow = (nowMs !== undefined && Number.isFinite(Number(nowMs))) ? Number(nowMs) : Date.now();
    const pet = _bond.pets[speciesId];
    const prevLv = resolveBondLevel(pet.xp).lv;
    let xpGained = 0;
    const cdKey = `${entryId}:${speciesId}`;
    const lastAt = _bondLast.get(cdKey);
    if (lastAt === undefined || tNow - lastAt >= item.cdMs) {
      pet.xp += item.xp;
      xpGained = item.xp;
      _bondLast.set(cdKey, tNow);
    }
    const lv = resolveBondLevel(pet.xp).lv;
    return { ok: true, entryId, speciesId, xpGained, leveledUp: lv > prevLv ? lv : 0, xp: pet.xp, lv };
  }
  // Catat satu entri codex SEKALI (n naik 1x) untuk daftar spesies —
  // dipakai recordForSlot supaya 4 spesies di satu slot tidak bikin n naik 4x.
  function noteCodexEntry(entryId, speciesList) {
    const item = CODEX_BY_ID[entryId];
    if (!item || item.soon) return null;
    const rec = _bond.codex[entryId] || (_bond.codex[entryId] = { n: 0, p: [] });
    const wasDiscovered = rec.n > 0;
    rec.n += 1;
    let firstForAny = false;
    for (const s of speciesList) {
      if (!rec.p.includes(s)) { rec.p.push(s); firstForAny = true; }
    }
    scheduleBondSave();
    return { discoveredNew: !wasDiscovered || firstForAny, rec };
  }
  function record(entryId, speciesId, nowMs) {
    const g = grantXp(entryId, speciesId, nowMs);
    if (!g.ok) return { ok: false, entryId, xpGained: 0, discoveredNew: false, leveledUp: 0 };
    const noted = noteCodexEntry(entryId, [speciesId]);
    const res = { ...g, providerId: speciesId, discoveredNew: noted ? noted.discoveredNew : false };
    if (res.discoveredNew || g.xpGained > 0 || res.leveledUp) {
      if (res.leveledUp) {
        const dock = dockBySpecies(speciesId);
        if (dock) {
          flashBubble(dock, `Level ${res.lv}!`, 2000);
          jump(dock);
          showHeart(dock);
        }
      }
      try {
        if (typeof window !== 'undefined' && window.dispatchEvent && typeof CustomEvent === 'function') {
          window.dispatchEvent(new CustomEvent('hae:companion-bond', { detail: { ...res, snapshot: getBondSnapshot() } }));
        }
      } catch (_) {}
    }
    return res;
  }
  // Event slot (ketik/kirim/selesai) dicatat untuk KEEMPAT spesies di slot
  // itu — mereka semua ada di chat, jadi semua ikut dapat XP; tapi n
  // entri codex naik 1x saja (bukan 4x).
  function recordForSlot(slotKey, entryId) {
    // Spesies dari dock slot (DOM kalau ada, kalau tidak dari id dock
    // 'cu-pc-<spesies>' / 'api-pc-<spesies>').
    const speciesList = (SLOT_DOCK_IDS[slotKey] || []).map((id) => {
      const d = dockEl(id);
      return d ? speciesOf(d) : id.replace(/^[a-z]+-pc-/, '');
    }).filter((sp) => SPECIES.includes(sp));
    if (!speciesList.length) return { ok: false, entryId, xpGained: 0, discoveredNew: false, leveledUp: 0 };
    const tNow = Date.now();
    const grants = speciesList.map((sp) => grantXp(entryId, sp, tNow));
    if (!grants.some((g) => g.ok)) return { ok: false, entryId, xpGained: 0, discoveredNew: false, leveledUp: 0 };
    const noted = noteCodexEntry(entryId, speciesList);
    const xpGained = grants.length ? grants[0].xpGained : 0;
    const leveledUp = Math.max(0, ...grants.map((g) => g.leveledUp || 0));
    const lv = Math.max(0, ...grants.map((g) => g.lv || 0));
    const res = { ok: true, entryId, speciesId: speciesList[0], providerId: speciesList[0],
      xpGained, discoveredNew: noted ? noted.discoveredNew : false, leveledUp, xp: grants[0].xp || 0, lv };
    if (res.discoveredNew || xpGained > 0 || leveledUp) {
      if (leveledUp) {
        for (const g of grants) {
          if (!g.leveledUp) continue;
          const dock = dockBySpecies(g.speciesId);
          if (dock) { flashBubble(dock, `Level ${g.lv}!`, 2000); jump(dock); showHeart(dock); }
        }
      }
      try {
        if (typeof window !== 'undefined' && window.dispatchEvent && typeof CustomEvent === 'function') {
          window.dispatchEvent(new CustomEvent('hae:companion-bond', { detail: { ...res, snapshot: getBondSnapshot() } }));
        }
      } catch (_) {}
    }
    return res;
  }
  const _workingPrev = {};
  function noteWorking(slotKey, isWorking) {
    const prev = !!_workingPrev[slotKey];
    _workingPrev[slotKey] = !!isWorking;
    const ds = docksForSlot(slotKey);
    if (!ds.length) return;
    if (isWorking) ds.forEach((dock) => pokeActivity(dock));
    if (prev && !isWorking) recordForSlot(slotKey, 'task_complete');
  }

  /* ---------- Doze / poke / pet (gaya Prism) ---------- */
  function setDoze(dock, on) {
    const was = dock.classList.contains('dozing');
    if (on === was) return;
    dock.classList.toggle('dozing', on);
    const sprite = dock.querySelector('.pixel-sprite');
    if (sprite) sprite.innerHTML = buildSpriteSVG(dock.dataset.species || 'clawd', { shut: on });
    const bubble = dock.querySelector('.pixel-bubble');
    if (bubble) bubble.textContent = on ? 'Zzz' : (dock.classList.contains('working') ? 'lagi bekerja…' : (dock.id.startsWith('api-') ? 'siap bantu!' : 'siap!'));
  }
  function pokeActivity(dock) {
    const st = _state.perDock[dock.id] || (_state.perDock[dock.id] = {});
    st.lastActive = Date.now();
    if (dock.classList.contains('dozing')) setDoze(dock, false);
  }
  function doPoke(dock) {
    jump(dock);
    record('poke', speciesOf(dock));
    flashBubble(dock, '!', 900);
  }
  function doPet(dock) {
    showHeart(dock);
    record('pet', speciesOf(dock));
    flashBubble(dock, 'hehe~', 1200);
  }
  // Kasih makan (diadopsi dari Prism dual-mascot-rig feedActor: klik kanan
  // = donat, Alt+klik = kopi — pose + hati + catat bond).
  function doFeed(dock, item) {
    pokeActivity(dock);
    showHeart(dock);
    jump(dock);
    record(item === 'coffee' ? 'feed_coffee' : 'feed_donut', speciesOf(dock));
    flashBubble(dock, item === 'coffee' ? 'slurp~' : 'nyam!', 1200);
  }
  function handleClick(dock) {
    pokeActivity(dock);
    const now = Date.now();
    const last = dock._pcLastClick || 0;
    if (now - last < 300) {
      dock._pcLastClick = 0;
      if (dock._pcPokeTimer) { clearTimeout(dock._pcPokeTimer); dock._pcPokeTimer = null; }
      doPet(dock);
    } else {
      dock._pcLastClick = now;
      dock._pcPokeTimer = setTimeout(() => { dock._pcPokeTimer = null; doPoke(dock); }, 300);
    }
  }

  function playground() {
    if (typeof document === 'undefined') return null;
    let pg = document.getElementById(PLAYGROUND_ID);
    if (!pg) {
      pg = document.createElement('div');
      pg.id = PLAYGROUND_ID;
      pg.setAttribute('aria-hidden', 'true');
      document.body.appendChild(pg);
    }
    return pg;
  }

  function rectOf(dock) { return dock.getBoundingClientRect(); }

  function columnOf(dockId) {
    for (const key of Object.keys(_state.stacks)) {
      if (_state.stacks[key].members.includes(dockId)) return key;
    }
    return null;
  }

  function columnTopRect(colId) {
    const col = _state.stacks[colId];
    const topId = col.members[col.members.length - 1];
    return { id: topId, rect: rectOf(dockEl(topId)) };
  }

  // Bekukan companion yang sedang patroli di posisinya (matikan animasi
  // patrol TANPA lompat ke left:12px — simpan left inline relatif wrap).
  function freezeDock(dock) {
    if (dock.classList.contains('free')) return;
    const wr = dock.parentNode.getBoundingClientRect();
    const r = rectOf(dock);
    dock.style.left = `${r.left - wr.left}px`;
    dock.classList.add('stacked');
  }

  // Pasang semua listener + state awal untuk SATU dock (dipakai init()
  // untuk semua dock statis di index.html).
  function wireDock(dock) {
    if (!dock || dock._pcWired) return;
    dock._pcWired = true;
    if (!dock._pcHome) dock._pcHome = { parent: dock.parentNode, next: dock.nextSibling };
    renderSpecies(dock);
    _state.perDock[dock.id] = { jumpIn: _rand(40, 90), heartIn: _rand(120, 220), lastActive: Date.now() };
    // Balik arah sprite tiap ujung patroli (animasi alternate).
    dock.addEventListener('animationiteration', () => _flipFacing(dock));
    // Drag + angkat + tumpuk + lempar.
    dock.addEventListener('pointerdown', onPointerDown);
    // Klik kanan = kasih donat (diadopsi dari Prism feedActor).
    dock.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      doFeed(dock, 'donut');
    });
    // Tatapan (ripple_gaze): arahkan kursor ke companion.
    dock.addEventListener('pointerenter', () => {
      record('ripple_gaze', speciesOf(dock));
    });
  }

  function liftToOverlay(dock) {
    const pg = playground();
    if (!pg) return;
    if (dock.parentNode !== pg) {
      const r = rectOf(dock);
      if (!dock._pcHome) dock._pcHome = { parent: dock.parentNode, next: dock.nextSibling };
      pg.appendChild(dock);
      dock.style.left = `${r.left}px`;
      dock.style.top = `${r.top}px`;
      dock.style.transform = '';
    }
    dock.classList.add('free');
    dock.classList.remove('step-b');
  }

  // Lepas anggota dari kolomnya. Kalau yang dilepas anggota bawah dan
  // masih ada yang di atasnya -> yang di atas kehilangan penopang, jatuh.
  // Sisa 1 anggota: kolom tetap hidup sebagai "alas tumpukan" (tetap bisa
  // roboh kalau dilempar — aturan Hafiz) sampai anggota terakhir lepas.
  function detachFromColumn(dock) {
    const colId = columnOf(dock.id);
    if (!colId) return;
    const col = _state.stacks[colId];
    const idx = col.members.indexOf(dock.id);
    col.members = col.members.filter((id) => id !== dock.id);
    dock.classList.remove('stacked');
    if (idx === 0 && col.members.length > 0) {
      const above = col.members.slice();
      delete _state.stacks[colId];
      above.forEach((id) => {
        const d = dockEl(id);
        if (d) { d.classList.remove('stacked'); startFlight(d, _rand(-120, 120), -_rand(80, 200), { vrot: _rand(-300, 300), toppled: true }); }
      });
    } else if (col.members.length === 0) {
      delete _state.stacks[colId];
    }
  }

  function returnHome(dock) {
    if (!dock) return;
    if (_state.drag && _state.drag.dock === dock) return; // sedang dipegang
    if (_state.returnTimers[dock.id]) { clearTimeout(_state.returnTimers[dock.id]); delete _state.returnTimers[dock.id]; }
    delete _state.flying[dock.id];
    detachFromColumn(dock);
    const wasDozing = dock.classList.contains('dozing');
    dock.classList.remove('free', 'held', 'stacked', 'toppled', 'step-b', 'jumping', 'grumpy', 'landed', 'dozing');
    if (wasDozing) {
      const sprite = dock.querySelector('.pixel-sprite');
      if (sprite) sprite.innerHTML = buildSpriteSVG(dock.dataset.species || 'clawd', { shut: false });
    }
    dock.style.left = ''; dock.style.top = ''; dock.style.transform = '';
    // Pulang tanpa teleport: patroli dilanjutkan dari fase acak di tengah
    // bar (animation-delay negatif), bukan lompat ke left:12px.
    dock.style.animationDelay = `${(-Math.random() * 30).toFixed(1)}s`;
    const home = dock._pcHome;
    if (home && home.parent) home.parent.insertBefore(dock, home.next);
    maybeStopPhysLoop();
  }

  function ensurePhysLoop() {
    if (_physTimer) return;
    let last = (typeof performance !== 'undefined') ? performance.now() : Date.now();
    _physTimer = setInterval(() => {
      const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
      const dt = now - last; last = now;
      _stepPhysics(dt);
      if (Object.keys(_state.flying).length === 0) maybeStopPhysLoop();
    }, 16);
  }

  function maybeStopPhysLoop() {
    if (_physTimer && Object.keys(_state.flying).length === 0) {
      clearInterval(_physTimer); _physTimer = null;
    }
  }

  function startFlight(dock, vx, vy, opts) {
    const o = opts || {};
    detachFromColumn(dock);
    liftToOverlay(dock);
    dock.classList.remove('held', 'stacked', 'jumping');
    const r = rectOf(dock);
    _state.flying[dock.id] = {
      x: r.left, y: r.top, w: r.width, h: r.height,
      vx: Math.max(-THROW_MAX, Math.min(THROW_MAX, vx || 0)),
      vy: Math.max(-1800, Math.min(1800, vy || 0)),
      rot: 0, vrot: o.vrot || 0, toppled: !!o.toppled, hitAt: 0,
      mode: o.mode || 'drop', bounces: 0,
    };
    ensurePhysLoop();
  }

  function landSquash(dock) {
    dock.classList.remove('landed');
    void dock.offsetWidth;
    dock.classList.add('landed');
    setTimeout(() => dock.classList.remove('landed'), 220);
  }

  function applyFlightTransform(dock, f) {
    dock.style.left = `${f.x}px`;
    dock.style.top = `${f.y}px`;
    dock.style.transform = f.rot ? `rotate(${f.rot}deg)` : '';
  }

  // Satu langkah fisika (dtMs). Dipanggil interval 16ms + diekspos untuk tes.
  function _stepPhysics(dtMs) {
    if (typeof document !== 'undefined' && document.hidden) return;
    const dt = Math.max(1, Math.min(50, dtMs || 16)) / 1000;
    const vw = window.innerWidth, vh = window.innerHeight;
    for (const id of Object.keys(_state.flying)) {
      const f = _state.flying[id];
      const dock = dockEl(id);
      if (!dock) { delete _state.flying[id]; continue; }
      const prevBottom = f.y + f.h;
      f.vy += GRAVITY * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.vrot * dt;
      if (f.x < 0) { f.x = 0; f.vx = Math.abs(f.vx) * RESTITUTION; }
      if (f.x + f.w > vw) { f.x = vw - f.w; f.vx = -Math.abs(f.vx) * RESTITUTION; }
      if (f.y < 0) { f.y = 0; f.vy = Math.abs(f.vy) * RESTITUTION; }
      // Tabrakan dengan companion lain (ala Prism: bump / dragBump /
      // ballisticBump -> drag_social).
      const now = (typeof performance !== 'undefined') ? performance.now() : 0;
      if (now - f.hitAt > 150) {
        for (const other of docks()) {
          if (other === dock || _state.flying[other.id]) continue;
          const or = rectOf(other);
          if (or.width === 0) continue; // section tersembunyi
          const overlap = f.x < or.right - 2 && f.x + f.w > or.left + 2
            && f.y < or.bottom - 2 && f.y + f.h > or.top + 2;
          if (!overlap) continue;
          f.hitAt = now;
          const colId = columnOf(other.id);
          if (colId) {
            collapseColumn(colId); // kena tumpukan -> roboh semua
            record('drag_social', speciesOf(other));
          } else {
            jump(other); // kena yang sendirian -> cuma goyang
            record('drag_social', speciesOf(other));
          }
          f.vx = -f.vx * 0.6;
          f.vy = -160;
          break;
        }
      }
      // Mendarat kembali di bar asalnya (hanya kalau datang dari atas garis bar
      // DAN sudah cukup pelan — lemparan kencang (|vx| >= 200) TIDAK boleh
      // "ditangkap" bar di tengah jalan: kucing yang dilempar ke menara
      // harus sampai ke menara dulu, bukan mendarat di bar sebelum menabrak.
      // Fix 13 Des 08:xx WIB: B7 companion-vm gagal intermiten — kucing
      // vx=-700 mendarat di bar asalnya di langkah ~10, sebelum mencapai
      // menara di langkah ~12.)
      let landed = false;
      if (f.vy > 0 && Math.abs(f.vx) < 200 && dock._pcHome && dock._pcHome.parent) {
        const wr = dock._pcHome.parent.getBoundingClientRect();
        if (wr.width > 0) {
          const barTop = wr.top;
          const cx = f.x + f.w / 2;
          if (prevBottom < barTop - 2 && f.y + f.h >= barTop
            && cx >= wr.left && cx <= wr.right) landed = true;
        }
      }
      if (landed) { landSquash(dock); returnHome(dock); continue; }
      // Lantai bawah window. Pantulan ala Prism: maks 2x,
      // restitusi 0.36 — lalu diam & pulang.
      const floorY = vh - f.h - 4;
      if (f.y >= floorY) {
        f.y = floorY;
        const maxB = 2;
        const rest = 0.36;
        if (Math.abs(f.vy) > 260 && f.bounces < maxB) {
          f.vy = -f.vy * rest; f.vx *= 0.82; f.bounces += 1;
        } else {
          f.vy = 0; f.vx *= 0.75;
          if (Math.abs(f.vx) < 25) {
            delete _state.flying[id];
            landSquash(dock);
            if (f.mode === 'throw') {
              // Habis dilempar -> sewot sebentar (toss_angry, gaya Prism).
              dock.classList.add('grumpy');
              flashBubble(dock, 'hmp!', 1500);
              setTimeout(() => dock.classList.remove('grumpy'), 1600);
            } else {
              dock.classList.add('toppled');
            }
            _state.returnTimers[id] = setTimeout(() => returnHome(dock), 900);
            maybeStopPhysLoop();
            applyFlightTransform(dock, f);
            continue;
          }
        }
      }
      applyFlightTransform(dock, f);
    }
  }

  // Seluruh kolom roboh: semua anggota jatuh + guling, lalu pulang ke bar.
  function collapseColumn(colId) {
    const col = _state.stacks[colId];
    if (!col) return false;
    delete _state.stacks[colId];
    col.members.forEach((mid) => {
      const dock = dockEl(mid);
      if (!dock) return;
      dock.classList.remove('stacked');
      startFlight(dock, _rand(-260, 260), -_rand(140, 340), { vrot: _rand(-480, 480), toppled: true });
    });
    return true;
  }

  // Dekat bar asal? (tengah-x di dalam wrap & bawah dock <= 40px dari atas bar)
  // -> lepas pelan di sini langsung duduk kembali, tanpa jatuh ke lantai.
  function nearHomeBar(dock) {
    if (!dock._pcHome || !dock._pcHome.parent) return false;
    const wr = dock._pcHome.parent.getBoundingClientRect();
    if (wr.width === 0) return false;
    const r = rectOf(dock);
    const cx = r.left + r.width / 2;
    return cx >= wr.left && cx <= wr.right && Math.abs(r.bottom - wr.top) <= 40;
  }

  // Letak pelan di atas companion lain -> menempel jadi tumpukan (diam).
  function tryStack(dragged) {
    const dr = rectOf(dragged);
    const cx = dr.left + dr.width / 2, bottom = dr.bottom;
    for (const other of docks()) {
      if (other === dragged || _state.flying[other.id]) continue;
      let target = other, targetRect = rectOf(other);
      const colId = columnOf(other.id);
      if (colId) { const top = columnTopRect(colId); target = dockEl(top.id); targetRect = top.rect; }
      if (targetRect.width === 0) continue;
      if (cx >= targetRect.left - 6 && cx <= targetRect.right + 6
        && bottom >= targetRect.top - 18 && bottom <= targetRect.top + 12) {
        const x = targetRect.left, y = targetRect.top - dr.height - 2;
        dragged.style.left = `${x}px`;
        dragged.style.top = `${y}px`;
        dragged.style.transform = '';
        dragged.classList.remove('held');
        dragged.classList.add('stacked');
        freezeDock(target);
        target.classList.add('stacked');
        if (colId) _state.stacks[colId].members.push(dragged.id);
        else _state.stacks[other.id] = { members: [other.id, dragged.id] };
        record('tower_stack', speciesOf(dragged));
        return true;
      }
    }
    return false;
  }

  function velocityFromSamples(samples) {
    if (!samples || samples.length < 2) return { vx: 0, vy: 0 };
    const last = samples[samples.length - 1];
    let first = samples[0];
    for (let i = samples.length - 1; i >= 0; i--) {
      if (last.t - samples[i].t <= 120) first = samples[i]; else break;
    }
    const dt = (last.t - first.t) / 1000;
    if (dt < 0.008) return { vx: 0, vy: 0 };
    return { vx: (last.x - first.x) / dt, vy: (last.y - first.y) / dt };
  }

  function onPointerDown(e) {
    if (!e.isPrimary || (typeof e.button === 'number' && e.button !== 0)) return;
    const dock = e.currentTarget;
    if (_state.flying[dock.id] || (_state.drag && _state.drag.dock === dock)) return;
    // Alt+klik = kasih kopi (diadopsi dari Prism feedActor). Return awal:
    // tanpa drag, tanpa poke — hanya feed.
    if (e.altKey) { doFeed(dock, 'coffee'); return; }
    if (_state.returnTimers[dock.id]) { clearTimeout(_state.returnTimers[dock.id]); delete _state.returnTimers[dock.id]; }
    // Bangunin yang lagi doze -> grumpy (ala Prism sleepWakeGrumpy).
    if (dock.classList.contains('dozing')) {
      setDoze(dock, false);
      record('sleep_wake', speciesOf(dock));
      flashBubble(dock, 'hmp!', 1500);
      dock.classList.add('grumpy');
      setTimeout(() => dock.classList.remove('grumpy'), 1600);
    } else {
      pokeActivity(dock);
    }
    // JANGAN lepas dari tumpukan di sini: klik/colek biasa (tanpa drag)
    // tidak boleh merobohkan menara. detachFromColumn hanya saat dock
    // benar-benar DIANGKAT (onPointerMove, sesudah melewati ambang lift).
    const r = rectOf(dock);
    const t = (typeof performance !== 'undefined') ? performance.now() : Date.now();
    _state.drag = {
      dock, startX: e.clientX, startY: e.clientY, rect: r, lifted: false,
      samples: [{ x: e.clientX, y: e.clientY, t }],
    };
    try { dock.setPointerCapture(e.pointerId); } catch (_) {}
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    if (e.preventDefault) e.preventDefault();
  }

  function onPointerMove(e) {
    const drag = _state.drag;
    if (!drag || !e.isPrimary) return;
    const t = (typeof performance !== 'undefined') ? performance.now() : Date.now();
    drag.samples.push({ x: e.clientX, y: e.clientY, t });
    if (drag.samples.length > 8) drag.samples.shift();
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (!drag.lifted && (Math.abs(dx) > 6 || Math.abs(dy) > 8)) {
      liftToOverlay(drag.dock);
      // Baru diangkat -> lepas dari kolom (anggota di atasnya jatuh).
      detachFromColumn(drag.dock);
      drag.dock.classList.add('held');
      drag.lifted = true;
      record('drag_social', speciesOf(drag.dock));
    }
    if (!drag.lifted) return;
    const w = drag.rect.width, h = drag.rect.height;
    const x = Math.max(0, Math.min(window.innerWidth - w, drag.rect.left + dx));
    const y = Math.max(0, Math.min(window.innerHeight - h, drag.rect.top + dy));
    drag.dock.style.left = `${x}px`;
    drag.dock.style.top = `${y}px`;
    drag.x = x; drag.y = y;
  }

  function onPointerUp(e) {
    const drag = _state.drag;
    _state.drag = null;
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    if (!drag) return;
    const dock = drag.dock;
    const upX = (e && typeof e.clientX === 'number') ? e.clientX : drag.startX;
    const upY = (e && typeof e.clientY === 'number') ? e.clientY : drag.startY;
    const moved = Math.hypot(upX - drag.startX, upY - drag.startY);
    if (!drag.lifted) {
      if (moved < 6) handleClick(dock); // klik = colek, double-click = elus
      return;
    }
    dock.classList.remove('held');
    if (isReducedMotion()) { returnHome(dock); return; }
    const v = velocityFromSamples(drag.samples);
    const speed = Math.hypot(v.vx, v.vy);
    if (speed >= FLICK_MIN) {
      record('toss_angry', speciesOf(dock)); // dilempar -> sewot
      startFlight(dock, v.vx, v.vy, { mode: 'throw' }); // LEMPAR
      return;
    }
    if (tryStack(dock)) return; // letak pelan di atas teman -> tumpuk, diam
    if (nearHomeBar(dock)) { returnHome(dock); return; } // lepas dekat bar -> duduk kembali
    startFlight(dock, v.vx * 0.25, 0, { mode: 'drop' }); // letak pelan -> jatuh kembali ke bar
  }

  // Hook tes: lempar 1 companion dengan kecepatan (px/s).
  function _throwDock(dockOrId, vx, vy) {
    const dock = dockEl(dockOrId);
    if (!dock || isReducedMotion()) return false;
    record('toss_angry', speciesOf(dock));
    startFlight(dock, vx, vy, { mode: 'throw' });
    return true;
  }

  // Hook tes: tumpuk 1 companion langsung di atas yang lain.
  function _stackDock(dockOrId, targetDockOrId) {
    const dock = dockEl(dockOrId), target = dockEl(targetDockOrId);
    if (!dock || !target) return false;
    detachFromColumn(dock);
    liftToOverlay(dock);
    const tr = rectOf(target);
    const dr = rectOf(dock);
    dock.style.left = `${tr.left}px`;
    dock.style.top = `${tr.top - dr.height - 2}px`;
    dock.style.transform = '';
    dock.classList.add('stacked');
    freezeDock(target);
    target.classList.add('stacked');
    const colId = columnOf(target.id);
    if (colId) _state.stacks[colId].members.push(dock.id);
    else _state.stacks[target.id] = { members: [target.id, dock.id] };
    record('tower_stack', speciesOf(dock));
    return true;
  }

  function init() {
    if (_state.started) return;
    _state.started = true;
    if (typeof document === 'undefined') return;
    docks().forEach((dock) => {
      wireDock(dock);
    });
    // Fase patroli tersebar: 4 spesies di satu bar tidak menumpuk di
    // titik yang sama (delay negatif tersebar 30 dtk / jumlah dock).
    for (const wrap of ['.cu-composer-wrap', '.api-composer-wrap']) {
      const wrapEl = document.querySelector(wrap);
      if (!wrapEl) continue;
      const ds = Array.from(wrapEl.querySelectorAll('.pixel-companion-dock'));
      ds.forEach((dock, i) => {
        dock.style.animationDelay = `${(-(i * (30 / Math.max(1, ds.length)))).toFixed(1)}s`;
      });
    }
    document.addEventListener('visibilitychange', () => {
      setPaused(document.hidden);
      if (document.hidden) saveBondNow(); // flush bond (ala Prism)
    });
    setPaused(document.hidden);
    if (!_state.timer) _state.timer = setInterval(_tick, TICK_MS);
  }

  return {
    SPECIES,
    SPECIES_COLORS,
    SPECIES_NAMES,
    SLOT_DOCK_IDS,
    SPRITES,
    HEART_COLOR,
    TICK_MS,
    DOZE_AFTER_MS,
    FLICK_MIN,
    GRAVITY,
    THROW_MAX,
    BOND_LEVELS,
    CODEX_CATALOG,
    CODEX_META,
    BOND_KEY,
    buildSpriteSVG,
    buildHeartSVG,
    speciesColor,
    speciesOf,
    dockBySpecies,
    renderSpecies,
    docksForSlot,
    setEnabled,
    setPaused,
    isReducedMotion,
    jump,
    showHeart,
    returnHome,
    playground,
    record,
    recordForSlot,
    noteWorking,
    getBondSnapshot,
    resolveBondLevel,
    setDoze,
    init,
    // Diekspos untuk tes VM (bukan API publik app):
    _tick,
    _flipFacing,
    _stepPhysics,
    _throwDock,
    _stackDock,
    _collapseColumn: collapseColumn,
    _flushBond: saveBondNow,
    _docks: docks,
    _stacks: _state.stacks,
    _flying: _state.flying,
    _state,
  };
}));
