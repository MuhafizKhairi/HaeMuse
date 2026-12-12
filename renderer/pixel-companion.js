'use strict';
/*
 * HaeMuse — Pixel Companion "Musi" (v0.4.3)
 *
 * Karakter pixel kecil yang jalan mondar-mandir di ATAS chat bar
 * (Chat Utama + Akun API), satu sprite per provider/model — seperti
 * companion di Obsidian Prism, tapi 100% ORISINAL: semua sprite digambar
 * dari nol sebagai peta pixel di file ini (SVG rect, bukan aset siapa pun).
 *
 * - 9 sprite: muse, claude, gemini, gpt, api, deepseek, qwen, ollama, kimi.
 *   Sprite pixel critter orisinal (bukan logo) — warnanya ikut warna aksen
 *   resmi provider di theme-logic.js; sprite 'api' dipakai untuk model
 *   tak dikenal. Companion TIDAK kena penggantian logo v0.4.3.
 * - Jalan: patroli kiri-kanan (animasi CSS pcPatrol di dock), kaki
 *   melangkah 2 frame (grup .pc-legs-a/.pc-legs-b), sesekali lompat,
 *   sesekali muncul hati pixel di atas kepala.
 * - Ganti provider/model -> sprite ikut ganti (via updateProviderLogo
 *   di app.js, satu-satunya choke point logo provider).
 * - Status kerja: jalan lebih cepat + langkah lebih rapat + lompat lebih
 *   sering (baca class .working di dock — sudah di-toggle app.js).
 * - Ringan: animasi CSS + 1 interval 160ms untuk 2 dock (tanpa canvas,
 *   tanpa requestAnimationFrame). Pause saat window hidden
 *   (visibilitychange -> body.pc-paused) + hormati prefers-reduced-motion
 *   dan motionLevel 'off' (cek tiap tick + aturan CSS).
 * - Toggle di Pengaturan (field-pixel-companion, settings.pixelCompanion)
 *   sudah ada sejak v0.4.0 — modul ini hanya menuruti class .hidden.
 * - Interaksi (v0.4.3): drag horizontal di atas bar, angkat (drag
 *   vertikal) ke overlay window-level, susun/tumpuk antar companion
 *   (letak pelan di atas teman -> menempel diam), lempar (flick) ->
 *   projectile + gravitasi; tumpukan HANYA roboh kalau kena lemparan.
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
  const PROVIDER_IDS = ['muse', 'claude', 'gemini', 'gpt', 'api', 'deepseek', 'qwen', 'ollama', 'kimi'];

  // Warna aksen per provider — sama dengan PROVIDER_LOGOS di theme-logic.js
  // (fallback lokal supaya modul tetap jalan tanpa theme-logic).
  // v0.4.3: hex resmi merek (Simple Icons / muse.ai). 'api' tetap ada di
  // sini karena companion punya sprite sendiri untuk model tak dikenal —
  // companion TIDAK kena penggantian logo (task terpisah, sprite orisinal).
  const PROVIDER_COLORS = {
    muse: '#0082FB', claude: '#D97757', gemini: '#8E75B2', gpt: '#000000',
    api: '#f59e0b', deepseek: '#5786FE', qwen: '#6950EF', ollama: '#000000', kimi: '#000000',
  };
  const PROVIDER_NAMES = {
    muse: 'Muse', claude: 'Claude', gemini: 'Gemini', gpt: 'GPT',
    api: 'API Sendiri', deepseek: 'DeepSeek', qwen: 'Qwen', ollama: 'Ollama / Lokal', kimi: 'Kimi',
  };
  // --- Tata-bahasa pixel Prism (diadaptasi dari Obsidian Prism, GPL-3.0) ---
  // Grid 16x10, PX = 3 (48x30 px di layar), TICK 100ms, tanpa outline,
  // pupil vertikal 1x2 'o', bayangan gelap 's', pose grounded maxY=9.
  // Bentuk tiap provider digambar ulang dalam tata-bahasa ini (bukan
  // salinan piksel Prism): spark, asterisk, bintang 4 sisi, heksagon,
  // robot { }, gelombang, kotak+inti, wajik, bulan sabit.
  // '#' = warna provider, 's' = shade (accent digelapkan), 'o' = tinta
  // pupil (1x2 vertikal, gaya resmi Clawd), '.' = transparan.
  const INK = '#141413';   // tinta pupil Prism
  const HEART_COLOR = '#ff5c8a';

  function shadeColor(hex) {
    const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#7a6a63';
    const n = parseInt(m[1], 16);
    const ch = (v) => Math.max(0, Math.min(255, Math.round(v * 0.55)));
    const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
    return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
  }

  const SPRITES = {
    muse: {
      body: [
        '......##........',
        '.....####.......',
        '....######......',
        '...########.....',
        '..##o####o##....',
        '..##o####o##....',
        '...########.....',
        '....##ss##......',
      ],
      legsA: ['...##....##.....', '...##....##.....'],
      legsB: ['....##..##......', '....##..##......'],
    },
    claude: {
      body: [
        '...##....##.....',
        '...##....##.....',
        '....######......',
        '..##########....',
        '..##o####o##....',
        '..##o####o##....',
        '..##########....',
        '...###ss###.....',
      ],
      legsA: ['...##....##.....', '...##....##.....'],
      legsB: ['....##..##......', '....##..##......'],
    },
    gemini: {
      body: [
        '......##........',
        '......##........',
        '.....####.......',
        '.....####.......',
        '...########.....',
        '..##o####o##....',
        '..##o####o##....',
        '....###ss##.....',
      ],
      legsA: ['...##....##.....', '...##....##.....'],
      legsB: ['....##..##......', '....##..##......'],
    },
    gpt: {
      body: [
        '....######......',
        '...########.....',
        '...########.....',
        '..##########....',
        '..##o####o##....',
        '..##o####o##....',
        '..##########....',
        '...###ss###.....',
      ],
      legsA: ['...##....##.....', '...##....##.....'],
      legsB: ['....##..##......', '....##..##......'],
    },
    api: {
      body: [
        '......##........',
        '......##........',
        '....######......',
        '...########.....',
        '...##oooo##.....',
        '...##oooo##.....',
        '...########.....',
        '....##ss##......',
      ],
      legsA: ['...##....##.....', '...##....##.....'],
      legsB: ['....##..##......', '....##..##......'],
    },
    deepseek: {
      body: [
        '..##......##....',
        '..###....###....',
        '..##########....',
        '.############...',
        '..##o####o##....',
        '..##o####o##....',
        '..##########....',
        '...###ss###.....',
      ],
      legsA: ['...##....##.....', '...##....##.....'],
      legsB: ['....##..##......', '....##..##......'],
    },
    qwen: {
      body: [
        '....######......',
        '...########.....',
        '...########.....',
        '...########.....',
        '...##o##o##.....',
        '...##o##o##.....',
        '...####s###.....',
        '....######......',
      ],
      legsA: ['...##....##.....', '...##....##.....'],
      legsB: ['....##..##......', '....##..##......'],
    },
    ollama: {
      body: [
        '..##......##....',
        '..###....###....',
        '....######......',
        '....######......',
        '...########.....',
        '...##o##o##.....',
        '...########.....',
        '....##ss##......',
      ],
      legsA: ['...##....##.....', '...##....##.....'],
      legsB: ['....##..##......', '....##..##......'],
    },
    kimi: {
      body: [
        '......######....',
        '.....########...',
        '....#########...',
        '....#######.....',
        '....##o###o#....',
        '....##o###o#....',
        '....#########...',
        '.....###ss##....',
      ],
      legsA: ['...##....##.....', '...##....##.....'],
      legsB: ['....##..##......', '....##..##......'],
    },
    // Kepiting mini (gaya mini-crab Prism): 12x6, PX=3. Bukan provider —
    // teman kecil yang bisa dilempar ke tumpukan (mini_crabs).
    crab: {
      body: [
        '.##......##.',
        '.###....###.',
        '..########..',
        '..#oo##oo#..',
        '..########..',
      ],
      legsA: ['...#..#..#..'],
      legsB: ['....#..#..#.'],
    },
  };
  const CRAB_COLOR = '#d97757'; // oranye clawd Prism (atribusi di notes)
  const CRAB_ID = 'crab';

  function providerColor(id) {
    if (id === CRAB_ID) return CRAB_COLOR;
    const tl = (typeof globalThis !== 'undefined' && globalThis.HAE_THEME_LOGIC) || null;
    if (tl && tl.PROVIDER_LOGOS && tl.PROVIDER_LOGOS[id]) return tl.PROVIDER_LOGOS[id].color;
    return PROVIDER_COLORS[id] || PROVIDER_COLORS.muse;
  }

  function pixelColor(ch, accent, shut) {
    if (ch === '#') return accent;
    if (ch === 's') return shadeColor(accent);
    if (ch === 'o') return shut ? shadeColor(accent) : INK;
    return null;
  }

  function rowsToRects(rows, y0, accent, shut) {
    let out = '';
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const fill = pixelColor(row[x], accent, shut);
        if (fill) out += `<rect x="${x}" y="${y0 + y}" width="1" height="1" fill="${fill}"/>`;
      }
    }
    return out;
  }

  // Sprite W x H (badan + kaki), PX=3 -> companion 48x30, crab 36x18.
  // opts.shut: mata tertutup (doze/grumpy — pupil jadi shade).
  function buildSpriteSVG(providerId, opts) {
    const id = SPRITES[providerId] ? providerId : 'muse';
    const sp = SPRITES[id];
    const accent = providerColor(id);
    const shut = !!(opts && opts.shut);
    const W = sp.body[0].length;
    const H = sp.body.length + sp.legsA.length;
    return `<svg class="pc-svg" viewBox="0 0 ${W} ${H}" width="${W * 3}" height="${H * 3}" shape-rendering="crispEdges" aria-hidden="true">`
      + rowsToRects(sp.body, 0, accent, shut)
      + `<g class="pc-legs-a">${rowsToRects(sp.legsA, sp.body.length, accent, shut)}</g>`
      + `<g class="pc-legs-b">${rowsToRects(sp.legsB, sp.body.length, accent, shut)}</g>`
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

  // Deteksi provider — delegasi ke theme-logic kalau ada (satu sumber
  // kebenaran dengan logo bar), fallback regex lokal kalau tidak.
  function detectProvider(accountOrModel) {
    const tl = (typeof globalThis !== 'undefined' && globalThis.HAE_THEME_LOGIC) || null;
    if (tl && typeof tl.detectProviderLogo === 'function') {
      try {
        const logo = tl.detectProviderLogo(accountOrModel);
        if (logo && PROVIDER_IDS.includes(logo.id)) return logo.id;
      } catch (_) { /* jatuh ke fallback */ }
    }
    if (!accountOrModel) return 'muse';
    if (typeof accountOrModel === 'string') {
      const m = accountOrModel.toLowerCase();
      if (/claude|opus|sonnet|haiku|anthropic/.test(m)) return 'claude';
      if (/gemini|palm|google/.test(m)) return 'gemini';
      if (/gpt|o1|o3|o4|openai|chatgpt/.test(m)) return 'gpt';
      if (/deepseek/.test(m)) return 'deepseek';
      if (/qwen|tongyi/.test(m)) return 'qwen';
      if (/ollama|llama|mistral/.test(m)) return 'ollama';
      if (/kimi|moonshot/.test(m)) return 'kimi';
      if (/muse/.test(m)) return 'muse';
      return 'api';
    }
    if (accountOrModel.kind === 'web') {
      if (accountOrModel.provider === 'claude') return 'claude';
      if (accountOrModel.provider === 'gemini') return 'gemini';
      return 'muse';
    }
    return detectProvider(accountOrModel.model || accountOrModel.baseUrl || '');
  }

  const SLOT_DOCKS = { cu: 'cu-pixel-companion', api: 'api-pixel-companion' };
  const ALL_DOCKS = ['cu-pixel-companion', 'api-pixel-companion', 'cu-mini-crab'];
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

  function docks() {
    if (typeof document === 'undefined') return [];
    return ALL_DOCKS
      .map((id) => document.getElementById(id))
      .filter(Boolean);
  }

  function isMini(dock) {
    return !!dock && dock.dataset.kind === 'mini';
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

  function setProvider(dockOrId, providerId) {
    const dock = dockEl(dockOrId);
    if (!dock || isMini(dock) || !PROVIDER_IDS.includes(providerId)) return false;
    const sprite = dock.querySelector('.pixel-sprite');
    // Sudah provider ini DAN svg sudah ter-render -> tidak perlu apa-apa.
    if (dock.dataset.provider === providerId && sprite && sprite.querySelector('svg')) return true;
    dock.dataset.provider = providerId;
    if (sprite) sprite.innerHTML = buildSpriteSVG(providerId, { shut: dock.classList.contains('dozing') });
    const name = PROVIDER_NAMES[providerId] || providerId;
    dock.title = `${name} — pixel companion HaeMuse (toggle di Pengaturan)`;
    return true;
  }

  function setProviderForSlot(slotKey, providerId) {
    const dockId = SLOT_DOCKS[slotKey];
    if (!dockId) return false;
    return setProvider(dockId, providerId);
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
      if (isMini(dock)) {
        // Kepiting mini: tidak doze — sesekali dash cepat (gaya Prism).
        if (working || _state.tickCount % 2 === 0) dock.classList.toggle('step-b');
        if (Math.random() < 0.015 && !dock.classList.contains('dashing')) {
          dock.classList.add('dashing');
          setTimeout(() => dock.classList.remove('dashing'), 1200);
        }
        return;
      }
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
     18 interaksi, XP, cooldown, level 1-5 (0/30/90/200/360 XP) — sama
     seperti Prism, tapi per provider HaeMuse (9) bukan per spesies.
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
    { id: 'mini_crabs', cat: 'ecosystem', xp: 10, cdMs: 30000 },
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
    mini_crabs: { name: 'Kepiting mini', hint: 'Main dengan kepiting mini' },
  };
  const _bondLast = new Map();
  let _bondTimer = null;
  function emptyBond() {
    const pets = {};
    for (const id of PROVIDER_IDS) pets[id] = { xp: 0 };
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
      for (const id of PROVIDER_IDS) {
        const xp = Number(parsed.pets && parsed.pets[id] && parsed.pets[id].xp);
        if (Number.isFinite(xp) && xp > 0) base.pets[id].xp = Math.floor(xp);
      }
      if (parsed.codex && typeof parsed.codex === 'object') {
        for (const [id, rec] of Object.entries(parsed.codex)) {
          if (!CODEX_BY_ID[id] || !rec) continue;
          const n = Number(rec.n);
          if (Number.isFinite(n) && n > 0) base.codex[id] = { n: Math.floor(n), p: Array.isArray(rec.p) ? rec.p.filter((p) => PROVIDER_IDS.includes(p)) : [] };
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
    for (const id of PROVIDER_IDS) pets[id] = { xp: _bond.pets[id].xp, ...resolveBondLevel(_bond.pets[id].xp) };
    for (const e of CODEX_CATALOG) {
      const rec = _bond.codex[e.id];
      if (rec) codex[e.id] = { n: rec.n, p: rec.p.slice() };
    }
    return { v: 1, pets, codex };
  }
  function dockByProvider(id) {
    return docks().find((d) => !isMini(d) && d.dataset.provider === id) || null;
  }
  // Provider pemilik interaksi: mini-crab ikut provider bar Chat Utama.
  function providerOf(dock) {
    if (!dock) return 'muse';
    if (isMini(dock)) {
      const cu = dockEl('cu-pixel-companion');
      return (cu && cu.dataset.provider) || 'muse';
    }
    return dock.dataset.provider || 'muse';
  }
  function flashBubble(dock, text, ms) {
    const bubble = dock && dock.querySelector('.pixel-bubble');
    if (!bubble) return;
    const prev = bubble.textContent;
    bubble.textContent = text;
    setTimeout(() => { if (bubble.textContent === text) bubble.textContent = prev; }, ms || 1200);
  }
  function record(entryId, providerId, nowMs) {
    const item = CODEX_BY_ID[entryId];
    const fail = { ok: false, entryId, xpGained: 0, discoveredNew: false, leveledUp: 0 };
    if (!item || item.soon || !PROVIDER_IDS.includes(providerId)) return fail;
    const tNow = (nowMs !== undefined && Number.isFinite(Number(nowMs))) ? Number(nowMs) : Date.now();
    const rec = _bond.codex[entryId] || (_bond.codex[entryId] = { n: 0, p: [] });
    const wasDiscovered = rec.n > 0;
    rec.n += 1;
    const firstForProvider = !rec.p.includes(providerId);
    if (firstForProvider) rec.p.push(providerId);
    const pet = _bond.pets[providerId];
    const prevLv = resolveBondLevel(pet.xp).lv;
    let xpGained = 0;
    const cdKey = `${entryId}:${providerId}`;
    const lastAt = _bondLast.get(cdKey);
    if (firstForProvider || lastAt === undefined || tNow - lastAt >= item.cdMs) {
      pet.xp += item.xp;
      xpGained = item.xp;
      _bondLast.set(cdKey, tNow);
    }
    const lv = resolveBondLevel(pet.xp).lv;
    const res = { ok: true, entryId, providerId, xpGained, discoveredNew: !wasDiscovered || firstForProvider, leveledUp: lv > prevLv ? lv : 0, xp: pet.xp, lv };
    scheduleBondSave();
    if (res.discoveredNew || xpGained > 0 || res.leveledUp) {
      if (res.leveledUp) {
        const dock = dockByProvider(providerId);
        if (dock) {
          flashBubble(dock, `Level ${lv}!`, 2000);
          // Selebrasi level-up ala Prism celebrateDone: lompat + hati.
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
  function recordForSlot(slotKey, entryId) {
    const dock = dockEl(SLOT_DOCKS[slotKey]);
    if (!dock) return { ok: false, entryId, xpGained: 0, discoveredNew: false, leveledUp: 0 };
    return record(entryId, dock.dataset.provider || 'muse');
  }
  const _workingPrev = {};
  function noteWorking(slotKey, isWorking) {
    const prev = !!_workingPrev[slotKey];
    _workingPrev[slotKey] = !!isWorking;
    const dock = dockEl(SLOT_DOCKS[slotKey]);
    if (!dock) return;
    if (isWorking) pokeActivity(dock);
    if (prev && !isWorking) recordForSlot(slotKey, 'task_complete');
  }

  /* ---------- Doze / poke / pet (gaya Prism) ---------- */
  function setDoze(dock, on) {
    if (isMini(dock)) return;
    const was = dock.classList.contains('dozing');
    if (on === was) return;
    dock.classList.toggle('dozing', on);
    const sprite = dock.querySelector('.pixel-sprite');
    if (sprite) sprite.innerHTML = buildSpriteSVG(dock.dataset.provider || 'muse', { shut: on });
    const bubble = dock.querySelector('.pixel-bubble');
    if (bubble) bubble.textContent = on ? 'Zzz' : (dock.classList.contains('working') ? 'lagi bekerja…' : (dock.id === 'api-pixel-companion' ? 'siap bantu!' : 'siap!'));
  }
  function pokeActivity(dock) {
    const st = _state.perDock[dock.id] || (_state.perDock[dock.id] = {});
    st.lastActive = Date.now();
    if (dock.classList.contains('dozing')) setDoze(dock, false);
  }
  function doPoke(dock) {
    jump(dock);
    record(isMini(dock) ? 'mini_crabs' : 'poke', providerOf(dock));
    flashBubble(dock, '!', 900);
  }
  function doPet(dock) {
    showHeart(dock);
    record(isMini(dock) ? 'mini_crabs' : 'pet', providerOf(dock));
    flashBubble(dock, 'hehe~', 1200);
  }
  // Kasih makan (diadopsi dari Prism dual-mascot-rig feedActor: klik kanan
  // = donat, Alt+klik = kopi — pose + hati + catat bond).
  function doFeed(dock, item) {
    pokeActivity(dock);
    showHeart(dock);
    jump(dock);
    record(item === 'coffee' ? 'feed_coffee' : 'feed_donut', providerOf(dock));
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
    if (wasDozing && !isMini(dock)) {
      const sprite = dock.querySelector('.pixel-sprite');
      if (sprite) sprite.innerHTML = buildSpriteSVG(dock.dataset.provider || 'muse', { shut: false });
    }
    dock.style.left = ''; dock.style.top = ''; dock.style.transform = '';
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
      // ballisticBump -> drag_social; kena kepiting -> mini_crabs).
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
          const crabInvolved = isMini(dock) || isMini(other);
          if (colId) {
            collapseColumn(colId); // kena tumpukan -> roboh semua
            record(crabInvolved ? 'mini_crabs' : 'drag_social', providerOf(other));
          } else if (isMini(other)) {
            // Kepiting kena lemparan -> mental terbang (mini_crabs).
            startFlight(other, f.vx * 0.5, -220, { mode: 'fall' });
            record('mini_crabs', providerOf(other));
          } else if (isMini(dock)) {
            jump(other); // kepiting nabrak yang sendirian -> goyang
            record('mini_crabs', providerOf(other));
          } else {
            jump(other); // kena yang sendirian -> cuma goyang
            record('drag_social', providerOf(other));
          }
          f.vx = -f.vx * 0.6;
          f.vy = -160;
          break;
        }
      }
      // Mendarat kembali di bar asalnya (hanya kalau datang dari atas garis bar).
      let landed = false;
      if (f.vy > 0 && dock._pcHome && dock._pcHome.parent) {
        const wr = dock._pcHome.parent.getBoundingClientRect();
        if (wr.width > 0) {
          const barTop = wr.top;
          const cx = f.x + f.w / 2;
          if (prevBottom < barTop - 2 && f.y + f.h >= barTop
            && cx >= wr.left && cx <= wr.right) landed = true;
        }
      }
      if (landed) { landSquash(dock); returnHome(dock); continue; }
      // Lantai bawah window. Pantulan ala Prism: maks 2x (companion) /
      // 1x (mini), restitusi 0.36 / 0.32 — lalu diam & pulang.
      const floorY = vh - f.h - 4;
      if (f.y >= floorY) {
        f.y = floorY;
        const mini = isMini(dock);
        const maxB = mini ? 1 : 2;
        const rest = mini ? 0.32 : 0.36;
        if (Math.abs(f.vy) > 260 && f.bounces < maxB) {
          f.vy = -f.vy * rest; f.vx *= mini ? 0.78 : 0.82; f.bounces += 1;
        } else {
          f.vy = 0; f.vx *= 0.75;
          if (Math.abs(f.vx) < 25) {
            delete _state.flying[id];
            landSquash(dock);
            if (f.mode === 'throw' && !mini) {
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
  // Kepiting mini tidak bisa menumpuk / ditumpuki (dia pelempar, bukan menara).
  function tryStack(dragged) {
    if (isMini(dragged)) return false;
    const dr = rectOf(dragged);
    const cx = dr.left + dr.width / 2, bottom = dr.bottom;
    for (const other of docks()) {
      if (other === dragged || isMini(other) || _state.flying[other.id]) continue;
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
        record('tower_stack', providerOf(dragged));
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
    if (e.altKey && !isMini(dock)) { doFeed(dock, 'coffee'); return; }
    if (_state.returnTimers[dock.id]) { clearTimeout(_state.returnTimers[dock.id]); delete _state.returnTimers[dock.id]; }
    // Bangunin yang lagi doze -> grumpy (ala Prism sleepWakeGrumpy).
    if (dock.classList.contains('dozing')) {
      setDoze(dock, false);
      record('sleep_wake', dock.dataset.provider || 'muse');
      flashBubble(dock, 'hmp!', 1500);
      dock.classList.add('grumpy');
      setTimeout(() => dock.classList.remove('grumpy'), 1600);
    } else {
      pokeActivity(dock);
    }
    detachFromColumn(dock); // pegang anggota tumpukan -> lepas dari kolom (atasnya jatuh)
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
      drag.dock.classList.add('held');
      drag.lifted = true;
      record(isMini(drag.dock) ? 'mini_crabs' : 'drag_social', providerOf(drag.dock));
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
      record(isMini(dock) ? 'mini_crabs' : 'toss_angry', providerOf(dock)); // dilempar -> sewot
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
    record(isMini(dock) ? 'mini_crabs' : 'toss_angry', providerOf(dock));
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
    record('tower_stack', providerOf(dock));
    return true;
  }

  function init() {
    if (_state.started) return;
    _state.started = true;
    if (typeof document === 'undefined') return;
    docks().forEach((dock) => {
      if (!dock._pcHome) dock._pcHome = { parent: dock.parentNode, next: dock.nextSibling };
      if (isMini(dock)) {
        const sprite = dock.querySelector('.pixel-sprite');
        if (sprite && !sprite.querySelector('svg')) sprite.innerHTML = buildSpriteSVG(CRAB_ID);
      } else {
        setProvider(dock, dock.dataset.provider || 'muse');
      }
      _state.perDock[dock.id] = { jumpIn: _rand(40, 90), heartIn: _rand(120, 220), lastActive: Date.now() };
      // Balik arah sprite tiap ujung patroli (animasi alternate).
      dock.addEventListener('animationiteration', () => _flipFacing(dock));
      // Drag + angkat + tumpuk + lempar.
      dock.addEventListener('pointerdown', onPointerDown);
      // Klik kanan = kasih donat (diadopsi dari Prism feedActor); kepiting
      // mini dikecualikan — menu konteks tetap muncul untuknya.
      dock.addEventListener('contextmenu', (e) => {
        if (isMini(dock)) return;
        e.preventDefault();
        doFeed(dock, 'donut');
      });
      // Tatapan (ripple_gaze): arahkan kursor ke companion.
      dock.addEventListener('pointerenter', () => {
        if (isMini(dock)) record('mini_crabs', providerOf(dock));
        else record('ripple_gaze', providerOf(dock));
      });
    });
    document.addEventListener('visibilitychange', () => {
      setPaused(document.hidden);
      if (document.hidden) saveBondNow(); // flush bond (ala Prism)
    });
    setPaused(document.hidden);
    if (!_state.timer) _state.timer = setInterval(_tick, TICK_MS);
  }

  return {
    PROVIDER_IDS,
    PROVIDER_COLORS,
    PROVIDER_NAMES,
    SPRITES,
    HEART_COLOR,
    TICK_MS,
    DOZE_AFTER_MS,
    FLICK_MIN,
    GRAVITY,
    THROW_MAX,
    CRAB_ID,
    CRAB_COLOR,
    BOND_LEVELS,
    CODEX_CATALOG,
    CODEX_META,
    BOND_KEY,
    buildSpriteSVG,
    buildHeartSVG,
    detectProvider,
    providerColor,
    providerOf,
    isMini,
    setProvider,
    setProviderForSlot,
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
