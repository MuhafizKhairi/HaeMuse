'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const TL = require('../renderer/theme-logic');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`ok - ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL - ${name}:`, err.message);
    process.exitCode = 1;
  }
}

test('total tepat 28 tema (6 bawaan + 5 batch1 + 8 batch2 + 6 batch3 + 3 simpel)', () => {
  assert.strictEqual(TL.THEMES.length, 28);
  assert.strictEqual(TL.THEME_IDS.length, 28);
  assert.strictEqual(new Set(TL.THEME_IDS).size, 28);
  assert.strictEqual(TL.THEMES.filter((t) => t.batch === 'builtin').length, 6);
  assert.strictEqual(TL.THEMES.filter((t) => t.batch === 'batch1').length, 5);
  assert.strictEqual(TL.THEMES.filter((t) => t.batch === 'batch2').length, 8);
  assert.strictEqual(TL.THEMES.filter((t) => t.batch === 'batch3').length, 6);
  assert.strictEqual(TL.THEMES.filter((t) => t.batch === 'simple').length, 3);
});

test('tidak ada preset anime berhak cipta bawaan', () => {
  const banned = /miku|furina|gemini-chan|anime|waifu|genshin/i;
  for (const th of TL.THEMES) {
    assert.ok(!banned.test(`${th.id} ${th.name} ${th.desc} ${th.source}`),
      `Tema ${th.id} tidak boleh memakai preset anime`);
  }
});

test('palet asli sumber repo cocok untuk batch 1, batch 2, dan batch 3', () => {
  assert.strictEqual(TL.getThemeById('digital-rain').pal.dark.bg, '#031207');
  assert.strictEqual(TL.getThemeById('digital-rain').pal.dark.acc, '#00ff66');
  assert.strictEqual(TL.getThemeById('koi').pal.dark.acc, '#2dd4bf');
  assert.strictEqual(TL.getThemeById('koi').pal.dark.acc2, '#fb923c');
  assert.strictEqual(TL.getThemeById('aurora').pal.dark.bg, '#050816');
  assert.strictEqual(TL.getThemeById('sakura').pal.light.bg, '#fff5f7');
  assert.strictEqual(TL.getThemeById('neon-alley').pal.dark.acc, '#f472b6');

  assert.strictEqual(TL.getThemeById('ember').pal.dark.bg, '#120b08');
  assert.strictEqual(TL.getThemeById('nebula').pal.dark.acc, '#7b4dff');
  assert.strictEqual(TL.getThemeById('frozen').pal.light.bg, '#eef6fc');
  assert.strictEqual(TL.getThemeById('matcha').pal.light.acc, '#4d7c3a');
  assert.strictEqual(TL.getThemeById('pagoda').pal.dark.acc, '#ffbe55');
  assert.strictEqual(TL.getThemeById('biolum').pal.dark.acc, '#1cc8e8');
  assert.strictEqual(TL.getThemeById('express').pal.dark.acc, '#ffc857');
  assert.strictEqual(TL.getThemeById('washi').pal.light.bg, '#f5f2eb');

  assert.strictEqual(TL.getThemeById('lighthouse').pal.dark.bg, '#070c18');
  assert.strictEqual(TL.getThemeById('whale').pal.dark.acc, '#5ce6ff');
  assert.strictEqual(TL.getThemeById('islands').pal.light.bg, '#d9efff');
  assert.strictEqual(TL.getThemeById('windmill').pal.dark.acc, '#ff9e66');
  assert.strictEqual(TL.getThemeById('cabin').pal.dark.acc, '#ffd27a');
  assert.strictEqual(TL.getThemeById('corona').pal.dark.acc, '#ffaa33');
});

test('palet 3 tema simpel cocok dengan referensi Orca / OpenCode', () => {
  // Orca Terang — Grok Day
  assert.strictEqual(TL.getThemeById('orca-light').pal.light.bg, '#f5f5f5');
  assert.strictEqual(TL.getThemeById('orca-light').pal.light.acc, '#2f64d2');
  assert.strictEqual(TL.getThemeById('orca-light').pal.dark.bg, '#0e0e0e');
  assert.strictEqual(TL.getThemeById('orca-light').pal.dark.acc, '#7aa2f7');
  // Orca Gelap — Orca Midnight / OLED (hitam pekat)
  assert.strictEqual(TL.getThemeById('orca-dark').pal.dark.bg, '#000000');
  assert.strictEqual(TL.getThemeById('orca-dark').pal.dark.panel, '#161616');
  assert.strictEqual(TL.getThemeById('orca-dark').pal.dark.acc, '#7aa2f7');
  // OpenCode — design system resmi (bg hangat #201d1d, aksen diterangkan demi kontras)
  assert.strictEqual(TL.getThemeById('opencode').pal.dark.bg, '#201d1d');
  assert.strictEqual(TL.getThemeById('opencode').pal.dark.panel, '#302c2c');
  assert.strictEqual(TL.getThemeById('opencode').pal.dark.acc, '#4da3ff');
  assert.strictEqual(TL.getThemeById('opencode').pal.light.bg, '#fdfcfc');
  assert.strictEqual(TL.getThemeById('opencode').pal.light.acc, '#0056b3');
  // Simpel = tanpa wallpaper ASCII / ambient / tepi
  for (const id of ['orca-light', 'orca-dark', 'opencode']) {
    const th = TL.getThemeById(id);
    assert.strictEqual(th.asciiScene, null, `${id} tidak boleh punya asciiScene`);
    assert.strictEqual(th.defaultAmbient, 'none', `${id} tidak boleh punya ambient bawaan`);
    assert.strictEqual(th.defaultEdge, 'none', `${id} tidak boleh punya edge bawaan`);
    assert.strictEqual(th.iconStyle, 'clean', `${id} memakai set ikon clean (minimal)`);
  }
});

test('semua 22 tema non-bawaan memiliki blok CSS light dan dark di renderer/styles.css', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
  for (const th of TL.THEMES) {
    if (th.batch === 'builtin') continue;
    assert.ok(css.includes(`body[data-theme-id="${th.id}"][data-theme="dark"]`), `Kurang CSS dark untuk ${th.id}`);
    assert.ok(css.includes(`body[data-theme-id="${th.id}"][data-theme="light"]`), `Kurang CSS light untuk ${th.id}`);
  }
});

test('semua 28 tema terpetakan ke salah satu dari 6 set ikon with icons valid', () => {
  const validIcons = new Set(['neo', 'glass', 'clean', 'pastel', 'midnight', 'sunset']);
  for (const th of TL.THEMES) {
    assert.ok(validIcons.has(TL.getIconStyleForTheme(th.id)), `Icon set invalid untuk ${th.id}`);
  }
});

test('ON/OFF toggle tema kembali ke Neo Brutal sambil menjaga setelan tersimpan', () => {
  const saved = TL.normalizeThemeSettings({
    themeId: 'lighthouse',
    themeEnabled: false,
    ambientEffect: 'storm',
    edgeEffect: 'frost',
    studioOverrides: { lighthouse: { bubbleStyle: 'terminal', avatarSize: 46, avatarRadius: 12 } },
  });
  assert.strictEqual(saved.themeId, 'lighthouse');
  assert.strictEqual(saved.themeEnabled, false);
  assert.strictEqual(TL.getEffectiveThemeId(saved), 'neo');
  assert.strictEqual(TL.getThemeBgColor(saved), '#191919');
  assert.strictEqual(TL.resolveAmbientEffect(saved), 'none');
  assert.strictEqual(TL.resolveEdgeEffect(saved), 'none');
  assert.strictEqual(TL.getEffectiveStudioConfig(saved).bubbleStyle, 'brutal');

  // Saat dinyalakan lagi, semua setelan otomatis kembali
  saved.themeEnabled = true;
  assert.strictEqual(TL.getEffectiveThemeId(saved), 'lighthouse');
  assert.strictEqual(TL.resolveAmbientEffect(saved), 'storm');
  assert.strictEqual(TL.resolveEdgeEffect(saved), 'frost');
  assert.strictEqual(TL.getEffectiveStudioConfig(saved).bubbleStyle, 'terminal');
  assert.strictEqual(TL.getEffectiveStudioConfig(saved).avatarSize, 46);
});

test('budget performa: 10 efek ambient <= 130 partikel, 6 tepi <= 40 partikel, 30fps', () => {
  assert.strictEqual(TL.TARGET_FPS, 30);
  assert.strictEqual(TL.MAX_AMBIENT_PARTICLES, 130);
  assert.strictEqual(TL.MAX_EDGE_PARTICLES, 40);
  const realAmb = TL.AMBIENT_EFFECTS.filter((a) => a.id !== 'auto' && a.id !== 'none');
  const realEdge = TL.EDGE_EFFECTS.filter((e) => e.id !== 'auto' && e.id !== 'none');
  assert.strictEqual(realAmb.length, 10);
  assert.strictEqual(realEdge.length, 6);
  for (const a of realAmb) {
    assert.ok(a.particles <= 130, `Ambient ${a.id} melebihi budget 130`);
  }
  for (const e of realEdge) {
    assert.ok(e.particles <= 40, `Edge ${e.id} melebihi budget 40`);
  }
});

test('deteksi logo provider di chat bar (Muse, Claude, Gemini, GPT + DeepSeek/Qwen/Ollama/Kimi) — logo resmi v0.4.3', () => {
  assert.strictEqual(TL.detectProviderLogo({ kind: 'web', provider: 'muse' }).id, 'muse');
  assert.strictEqual(TL.detectProviderLogo({ kind: 'web', provider: 'claude' }).id, 'claude');
  assert.strictEqual(TL.detectProviderLogo({ kind: 'web', provider: 'gemini' }).id, 'gemini');
  assert.strictEqual(TL.detectProviderLogo({ kind: 'api', model: 'gpt-4o-mini' }).id, 'gpt');
  assert.strictEqual(TL.detectProviderLogo({ kind: 'api', model: 'claude-3-7-sonnet' }).id, 'claude');
  assert.strictEqual(TL.detectProviderLogo({ kind: 'api', model: 'gemini-2.5-pro' }).id, 'gemini');
  // v0.4.1: model-model populer kini punya logo sendiri (dulu fallback 'api')
  assert.strictEqual(TL.detectProviderLogo({ kind: 'api', model: 'deepseek-reasoner' }).id, 'deepseek');
  assert.strictEqual(TL.detectProviderLogo({ kind: 'api', model: 'deepseek-v4.1-flash-1017' }).id, 'deepseek');
  assert.strictEqual(TL.detectProviderLogo({ kind: 'api', model: 'qwen4-max' }).id, 'qwen');
  assert.strictEqual(TL.detectProviderLogo({ kind: 'api', model: 'llama3.1:8b' }).id, 'ollama');
  assert.strictEqual(TL.detectProviderLogo({ kind: 'api', model: 'kimi-k3.1-pro' }).id, 'kimi');
  // v0.4.3: model tak dikenal TANPA logo resmi -> null (logo 'api'
  // geometris dihapus; pill logo disembunyikan app.js, bukan logo palsu).
  assert.strictEqual(TL.detectProviderLogo({ kind: 'api', model: 'model-tak-dikenal-xyz' }), null);
  assert.strictEqual(TL.detectProviderLogo('model-tak-dikenal-xyz'), null);
  // Tanpa akun/model sama sekali -> tetap default Muse (akun Chat Utama).
  assert.strictEqual(TL.detectProviderLogo(null).id, 'muse');
  assert.strictEqual(TL.detectProviderLogo(undefined).id, 'muse');
  assert.ok(!TL.LOGO_IDS.includes('api'), 'Tidak boleh ada lagi logo provider "api"');
  assert.strictEqual(TL.LOGO_IDS.length, 8, 'Harus ada 8 logo provider resmi');
  for (const id of TL.LOGO_IDS) {
    const logo = TL.PROVIDER_LOGOS[id];
    assert.ok(logo && logo.svg && logo.svg.includes('<svg'), `Logo ${id} harus punya SVG`);
    assert.ok(/^#[0-9a-fA-F]{6}$/.test(logo.color), `Logo ${id} harus punya warna hex`);
    // Logo resmi = path merek asli (panjang), bukan bentuk geometris sederhana.
    const pathMatch = logo.svg.match(/<path d="([^"]+)"/);
    assert.ok(pathMatch && pathMatch[1].length > 100, `Logo ${id} harus pakai path merek resmi (panjang), bukan geometris`);
  }
  // Warna hex resmi tiap merek (Simple Icons / muse.ai).
  assert.strictEqual(TL.PROVIDER_LOGOS.muse.color, '#0082FB');
  assert.strictEqual(TL.PROVIDER_LOGOS.claude.color, '#D97757');
  assert.strictEqual(TL.PROVIDER_LOGOS.gemini.color, '#8E75B2');
  assert.strictEqual(TL.PROVIDER_LOGOS.gpt.color, '#000000');
  assert.strictEqual(TL.PROVIDER_LOGOS.deepseek.color, '#5786FE');
  assert.strictEqual(TL.PROVIDER_LOGOS.qwen.color, '#6950EF');
  assert.strictEqual(TL.PROVIDER_LOGOS.ollama.color, '#000000');
  assert.strictEqual(TL.PROVIDER_LOGOS.kimi.color, '#000000');
  // Logo geometris lama harus HILANG TOTAL dari theme-logic.js (grep penanda).
  const src = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'theme-logic.js'), 'utf8');
  for (const dead of [
    'Percikan', 'Asterisk', 'Bintang 4 sisi', 'Simpul heksagonal',
    'Kurung { }', 'Tiga gelombang', 'Kotak bulat + inti', 'Wajik + titik',
    'Bulan sabit', 'geometris orisinal', 'PROVIDER_LOGOS.api',
  ]) {
    assert.ok(!src.includes(dead), `theme-logic.js masih memuat penanda logo geometris lama: "${dead}"`);
  }
  assert.ok(!/M12 2l2\.2 6\.6L21 11/.test(src), 'Path percikan geometris Muse lama masih ada');
  assert.ok(!/M8 4L3 9l5 5M16 4l5 5/.test(src), 'Path kurung { } geometris API lama masih ada');
});

test('logo bar prompt besar + bisa diseret (clamp offset & CSS)', () => {
  assert.strictEqual(TL.LOGO_DRAG_MAX, 160);
  assert.strictEqual(TL.clampLogoOffset(50), 50);
  assert.strictEqual(TL.clampLogoOffset(999), 160);
  assert.strictEqual(TL.clampLogoOffset(-999), -160);
  assert.strictEqual(TL.clampLogoOffset('naik'), 0);
  assert.strictEqual(TL.clampLogoOffset(undefined), 0);
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
  const plogoBlock = css.match(/^\.plogo \{[^}]*\}/m);
  assert.ok(plogoBlock, 'Blok CSS .plogo tidak ditemukan');
  assert.ok(/width:\s*44px/.test(plogoBlock[0]), '.plogo harus 44px (dulu 22px, kekecilan)');
  assert.ok(/cursor:\s*grab/.test(plogoBlock[0]), '.plogo harus bisa diseret (cursor grab)');
  assert.ok(css.includes('.plogo.dragging'), 'styles.css harus punya state .plogo.dragging (terangkat saat diseret)');
  assert.ok(css.includes('.plogo:hover'), 'styles.css harus punya .plogo:hover (terangkat saat hover)');
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
  assert.ok(appJs.includes('initLogoDrag('), 'app.js harus memanggil initLogoDrag');
  assert.ok(appJs.includes('applyLogoOffset('), 'app.js harus menerapkan offset logo tersimpan');
  assert.ok(appJs.includes('logoOffset'), 'app.js harus menyimpan posisi logo di settings.logoOffset');
});

test('strip 8 logo resmi tampil di bar prompt (v0.4.3 — dulu 9 geometris, "api" dihapus)', () => {
  assert.strictEqual(TL.LOGO_IDS.length, 8);
  const html = TL.buildLogoStripHTML('claude');
  for (const id of TL.LOGO_IDS) {
    assert.ok(html.includes(`data-logo-id="${id}"`), `Strip harus memuat logo ${id}`);
  }
  assert.ok(!html.includes('data-logo-id="api"'), 'Strip tidak boleh lagi memuat logo "api"');
  assert.strictEqual((html.match(/plogo-strip-item/g) || []).length, 8, 'Strip harus punya 8 item');
  assert.ok(html.includes('data-logo-id="claude"'), 'Strip harus memuat logo aktif claude');
  assert.ok(/data-logo-id="claude"[^>]*class="[^"]* on/.test(html) || html.includes('plogo-strip-item on'), 'Logo aktif harus ditandai .on');
  // Provider aktif tanpa logo resmi -> tidak ada yang ditandai .on.
  assert.ok(!TL.buildLogoStripHTML(null).includes(' on"'), 'Strip tanpa provider aktif tidak boleh menandai .on');
  assert.ok(!TL.buildLogoStripHTML('api').includes(' on"'), 'Strip dengan id tak dikenal tidak boleh menandai .on');
  // v0.4.3: SEMUA logo di strip adalah logo merek resmi (Simple Icons /
  // muse.ai) — bukan geometris buatan sendiri.
  for (const id of TL.LOGO_IDS) {
    const logo = TL.PROVIDER_LOGOS[id];
    assert.ok(html.includes(logo.svg.slice(0, 60)), `Strip harus memuat SVG resmi ${id}`);
  }
  assert.ok(!/Percikan|Asterisk|Simpul heksagonal|Bulan sabit/.test(html), 'Strip masih memuat deskripsi logo geometris lama');
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
  assert.ok(appJs.includes('renderLogoStrip('), 'app.js harus me-render strip logo');
  assert.ok(appJs.includes('cu-logo-strip') && appJs.includes('api-logo-strip'), 'Strip harus ada di bar Chat Utama DAN bar API');
  assert.ok(/strip\.scrollLeft = sLeft - dx/.test(appJs), 'renderLogoStrip harus menggeser strip lewat scrollLeft saat drag');
  assert.ok(appJs.includes("strip.addEventListener('pointerdown'"), 'Strip harus punya handler pointerdown untuk drag');
  // app.js harus tahan provider tanpa logo (null) — sembunyikan pill, bukan crash.
  assert.ok(appJs.includes('if (!logo)'), 'app.js updateProviderLogo harus menangani logo null');
  assert.ok(appJs.includes("el.style.display = 'none'"), 'app.js harus menyembunyikan pill saat provider tanpa logo resmi');
  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="cu-logo-strip"') && indexHtml.includes('id="api-logo-strip"'), 'index.html harus punya wadah strip di kedua bar');
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
  assert.ok(css.includes('.plogo-strip'), 'styles.css harus punya .plogo-strip');
  assert.ok(/\.prism-bar \.prism-pill \{\s*min-height:\s*44px/.test(css), 'Pill bar harus simetris setinggi 44px (model vs Kuota)');
  // Logo hitam resmi (GPT/Ollama/Kimi) harus di-override putih di tema gelap.
  assert.ok(css.includes('body[data-theme="dark"] .plogo[data-provider="gpt"]'), 'styles.css harus punya override tema gelap untuk logo GPT');
  assert.ok(css.includes('body[data-theme="dark"] .plogo[data-provider="ollama"]'), 'styles.css harus punya override tema gelap untuk logo Ollama');
  assert.ok(css.includes('body[data-theme="dark"] .plogo[data-provider="kimi"]'), 'styles.css harus punya override tema gelap untuk logo Kimi');
  // Animasi putar-idle logo geometris lama harus hilang (logo resmi tidak diputar).
  assert.ok(!css.includes('plogoIdleSlow'), 'styles.css masih memuat keyframe plogoIdleSlow (logo geometris lama)');
  assert.ok(!css.includes('plogoCodeBlink'), 'styles.css masih memuat keyframe plogoCodeBlink (logo { } lama)');
  assert.ok(!css.includes('data-provider="api"'), 'styles.css masih memuat aturan untuk provider "api"');
});

test('avatar sidebar tidak tenggelam: dot online utuh di luar rim (v0.4.2)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
  // Wadah foto TIDAK BOLEH overflow:hidden — itu yang memotong dot di luar rim.
  assert.ok(!/\.prov-tile\.has-photo \{[^}]*overflow:\s*hidden/.test(css), '.prov-tile.has-photo tidak boleh overflow:hidden (memotong dot)');
  assert.ok(!/\.profile-avatar \{[^}]*overflow:\s*hidden/.test(css), '.profile-avatar tidak boleh overflow:hidden (memotong dot)');
  assert.ok(!/\.profile-avatar-lg \{[^}]*overflow:\s*hidden/.test(css), '.profile-avatar-lg tidak boleh overflow:hidden');
  // Gambar tetap rapi lewat border-radius:inherit di img.
  assert.ok(/\.prov-tile img \{[^}]*border-radius:\s*inherit/.test(css), 'img tile harus tetap border-radius:inherit');
  assert.ok(/\.avatar img \{[^}]*border-radius:\s*inherit/.test(css), 'img avatar harus tetap border-radius:inherit');
  // Dot di luar rim (negatif) supaya tidak menutupi wajah/gambar.
  const provDot = css.match(/\.prov-tile \.dot \{[^}]*\}/);
  assert.ok(provDot && /right:\s*-\d+px/.test(provDot[0]) && /bottom:\s*-\d+px/.test(provDot[0]), 'Dot tile harus di luar rim (right/bottom negatif)');
});

test('normalisasi Custom Theme Studio & sanitasi URL live wallpaper', () => {
  const s = TL.normalizeThemeSettings({
    animIntensity: 99,
    veilOpacity: 0.1,
    studioOverrides: {
      sakura: { bubbleStyle: 'pill', composerStyle: 'glass', avatarSize: 999, avatarRadius: -5 },
      invalidTheme: { bubbleStyle: 'pill' },
    },
    wallpaper: { type: 'video', url: 'javascript:alert(1)', name: 'xss.mp4' },
  });
  assert.strictEqual(s.animIntensity, 2.0);
  assert.strictEqual(s.veilOpacity, 0.55);
  assert.strictEqual(s.studioOverrides.sakura.avatarSize, 52);
  assert.strictEqual(s.studioOverrides.sakura.avatarRadius, 0);
  assert.strictEqual(s.studioOverrides.invalidTheme, undefined);
  assert.strictEqual(s.wallpaper, null);

  const okWp = TL.normalizeWallpaper({ type: 'video', url: 'file:///tmp/bg.mp4', name: 'bg.mp4' });
  assert.strictEqual(okWp.type, 'video');
  assert.strictEqual(okWp.name, 'bg.mp4');
});

test('semua 28 tema (termasuk clean dark) memiliki blok CSS light & dark lengkap', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
  for (const th of TL.THEMES) {
    assert.ok(css.includes(`body[data-theme-id="${th.id}"][data-theme="dark"]`), `Kurang CSS dark untuk ${th.id}`);
    assert.ok(css.includes(`body[data-theme-id="${th.id}"][data-theme="light"]`), `Kurang CSS light untuk ${th.id}`);
  }
});

test('persistensi tema: pilih -> simpan ke file -> load ulang -> tema tetap sama', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hae-theme-test-'));
  const storeFile = path.join(tmpDir, 'hae-store.json');
  try {
    let settings = TL.normalizeThemeSettings({});
    assert.strictEqual(settings.themeId, 'neo');

    for (const [id, mode] of [['lighthouse', 'dark'], ['sakura', 'light'], ['digital-rain', 'dark'], ['glass', 'light']]) {
      const pick = TL.selectTheme({ ...settings, theme: mode }, id);
      assert.strictEqual(pick.ok, true, `selectTheme gagal untuk ${id}`);
      assert.strictEqual(pick.settings.themeId, id);
      assert.strictEqual(pick.settings.themeEnabled, true);

      // Simulasi simpan ke disk (seperti saveStore di main.js) lalu buka ulang aplikasi
      fs.writeFileSync(storeFile, TL.serializeThemeSettings(pick.settings));
      const reloaded = TL.deserializeThemeSettings(fs.readFileSync(storeFile, 'utf8'));
      assert.strictEqual(reloaded.themeId, id, `Tema ${id} tidak persisten setelah reload`);
      assert.strictEqual(reloaded.theme, mode, `Mode ${mode} tidak persisten setelah reload`);
      assert.strictEqual(reloaded.themeEnabled, true);
      assert.strictEqual(TL.getEffectiveThemeId(reloaded), id);
      settings = reloaded;
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('tema gagal / rusak -> fallback aman ke tema terakhir yang jalan tanpa blank', () => {
  // ID tema tidak dikenal -> fallback ke tema terakhir yang jalan ('aurora')
  const bad1 = TL.resolveSafeTheme('tema-tidak-ada', 'aurora');
  assert.strictEqual(bad1.ok, false);
  assert.strictEqual(bad1.fallbackUsed, true);
  assert.strictEqual(bad1.themeId, 'aurora');
  assert.ok(bad1.error.includes('Aurora'), `Pesan error harus jelas: ${bad1.error}`);

  // ID kosong + lastWorking juga rusak -> fallback aman ke 'neo'
  const bad2 = TL.resolveSafeTheme('', 'korup');
  assert.strictEqual(bad2.ok, false);
  assert.strictEqual(bad2.fallbackUsed, true);
  assert.strictEqual(bad2.themeId, 'neo');
  assert.ok(bad2.error.length > 10);

  // Kegagalan engine canvas -> fallback aman + pesan error jelas
  const engFail = TL.resolveSafeTheme('lighthouse', 'koi', { engineError: 'Canvas 2D context lost' });
  assert.strictEqual(engFail.ok, false);
  assert.strictEqual(engFail.fallbackUsed, true);
  assert.strictEqual(engFail.themeId, 'koi');
  assert.ok(engFail.error.includes('Canvas 2D context lost'));

  // Simulasi engine renderer saat canvas gagal (getContext null atau throw) -> tidak crash & activeBg=false (tidak blank)
  const engCode = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'theme-engine.js'), 'utf8');
  let reportedErr = null;
  const mockWin = {
    HAE_THEME_LOGIC: TL,
    innerWidth: 1200,
    innerHeight: 800,
    matchMedia: () => ({ matches: false, addEventListener: null }),
    addEventListener() {},
  };
  const mockDoc = {
    hidden: false,
    getElementById: () => null,
    addEventListener() {},
  };
  const runner = new Function('window', 'document', 'performance', 'requestAnimationFrame', engCode);
  runner(mockWin, mockDoc, { now: () => 1000 }, () => 1);
  const engine = mockWin.HAE_THEME_ENGINE;
  assert.ok(engine, 'HAE_THEME_ENGINE harus terinisialisasi');

  // Kasus 1: canvas 2D context tidak tersedia (null)
  engine.init({
    bgCanvas: { width: 800, height: 600, offsetWidth: 800, offsetHeight: 600, style: {}, getContext: () => null },
    edgeCanvases: [],
    onError: (e) => { reportedErr = e; },
  });
  const resNull = engine.configure({
    themeId: 'lighthouse', mode: 'dark', themeEnabled: true,
    asciiScene: 'beam', ambient: 'storm', edge: 'lightning',
    paused: false, motionLevel: 'standard', intensity: 1.0, veilOpacity: 0.84, hasWallpaper: false,
  });
  assert.strictEqual(resNull.ok, false);
  assert.strictEqual(resNull.activeBg, false);
  assert.ok(resNull.error.length > 0);

  // Kasus 2: context melempar error saat draw -> ditangkap aman & onError dipanggil
  engine.init({
    bgCanvas: {
      width: 800, height: 600, offsetWidth: 800, offsetHeight: 600, style: {},
      getContext: () => ({
        save() {}, restore() {}, clearRect() {},
        fillRect() { throw new Error('GPU context lost'); },
      }),
    },
    edgeCanvases: [],
    onError: (e) => { reportedErr = e; },
  });
  const resThrow = engine.configure({
    themeId: 'digital-rain', mode: 'dark', themeEnabled: true,
    asciiScene: 'digital-rain', ambient: 'rain', edge: 'neon',
    paused: false, motionLevel: 'standard', intensity: 1.0, veilOpacity: 0.84, hasWallpaper: false,
  });
  assert.strictEqual(resThrow.ok, false);
  assert.strictEqual(resThrow.activeBg, false);
  assert.ok(reportedErr && /GPU context lost/.test(reportedErr.error));
});

test('toggle Tema OFF -> pemilih tema disabled dengan penjelasan jelas & blokir pilihan', () => {
  const offSettings = TL.normalizeThemeSettings({ themeId: 'lighthouse', themeEnabled: false });
  const psOff = TL.getThemePickerState(offSettings);
  assert.strictEqual(psOff.enabled, false);
  assert.strictEqual(psOff.pickerDisabled, true);
  assert.strictEqual(psOff.effectiveThemeId, 'neo');
  assert.strictEqual(psOff.savedThemeId, 'lighthouse');
  assert.ok(/OFF/i.test(psOff.statusLabel));
  assert.ok(psOff.notice.includes('Neo Brutal') && psOff.notice.includes('Mercusuar Badai'));

  // Memilih tema saat OFF harus ditolak secara eksplisit (bukan diam-diam jalan lalu hilang)
  const blocked = TL.selectTheme(offSettings, 'sakura');
  assert.strictEqual(blocked.ok, false);
  assert.strictEqual(blocked.blocked, true);
  assert.strictEqual(blocked.settings.themeId, 'lighthouse');
  assert.ok(/OFF/i.test(blocked.error));

  // Saat dinyalakan ON kembali -> pemilih aktif dan tema tersimpan kembali dipakai
  const onSettings = TL.normalizeThemeSettings({ ...offSettings, themeEnabled: true });
  const psOn = TL.getThemePickerState(onSettings);
  assert.strictEqual(psOn.enabled, true);
  assert.strictEqual(psOn.pickerDisabled, false);
  assert.strictEqual(psOn.effectiveThemeId, 'lighthouse');
  assert.strictEqual(psOn.notice, '');

  const okPick = TL.selectTheme(onSettings, 'sakura');
  assert.strictEqual(okPick.ok, true);
  assert.strictEqual(okPick.settings.themeId, 'sakura');
});

test('kontras warna ikon mencukupi di mode terang DAN gelap untuk SEMUA 28 tema', () => {
  for (const th of TL.THEMES) {
    for (const mode of ['dark', 'light']) {
      const tk = TL.getThemeIconTokens(th.id, mode);
      const pal = th.pal[mode];
      assert.ok(tk.iconColor && tk.iconMuted && tk.iconAccent && tk.iconOnAccent, `Token ikon tidak lengkap untuk ${th.id}/${mode}`);
      assert.ok(tk.iconOk && tk.iconWarn && tk.iconDanger && tk.onAccent3, `Token status ikon tidak lengkap untuk ${th.id}/${mode}`);

      for (const bg of [tk.bgHex, tk.panelHex]) {
        const cIcon = TL.getContrastRatio(tk.iconColor, bg);
        const cMuted = TL.getContrastRatio(tk.iconMuted, bg);
        const cAcc = TL.getContrastRatio(tk.iconAccent, bg);
        const cOk = TL.getContrastRatio(tk.iconOk, bg);
        const cWarn = TL.getContrastRatio(tk.iconWarn, bg);
        const cDanger = TL.getContrastRatio(tk.iconDanger, bg);
        assert.ok(cIcon >= 7.0, `${th.id}/${mode} iconColor kontras terlalu rendah (${cIcon.toFixed(2)}) terhadap ${bg}`);
        assert.ok(cMuted >= 4.5, `${th.id}/${mode} iconMuted kontras terlalu rendah (${cMuted.toFixed(2)}) terhadap ${bg}`);
        assert.ok(cAcc >= 4.5, `${th.id}/${mode} iconAccent kontras terlalu rendah (${cAcc.toFixed(2)}) terhadap ${bg}`);
        assert.ok(cOk >= 4.5, `${th.id}/${mode} iconOk kontras terlalu rendah (${cOk.toFixed(2)}) terhadap ${bg}`);
        assert.ok(cWarn >= 4.5, `${th.id}/${mode} iconWarn kontras terlalu rendah (${cWarn.toFixed(2)}) terhadap ${bg}`);
        assert.ok(cDanger >= 4.5, `${th.id}/${mode} iconDanger kontras terlalu rendah (${cDanger.toFixed(2)}) terhadap ${bg}`);
      }
      const cOnAcc = TL.getContrastRatio(tk.iconOnAccent, pal.acc);
      assert.ok(cOnAcc >= 4.5, `${th.id}/${mode} iconOnAccent kontras terlalu rendah (${cOnAcc.toFixed(2)}) terhadap ${pal.acc}`);
    }
  }
});

test('ikon dashboard, monitor & sidebar pakai SVG token tema (bukan emoji hardcode) dan with icons utuh', () => {
  const iconsCode = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'icons.js'), 'utf8');
  const box = {};
  new Function('box', `${iconsCode}; box.HAE_ICONS = HAE_ICONS; box.HAE_UI_ICONS = HAE_UI_ICONS;`)(box);

  // 6 set with icons tetap utuh (tidak dirusak)
  for (const style of ['neo', 'glass', 'clean', 'pastel', 'midnight', 'sunset']) {
    assert.ok(box.HAE_ICONS[style], `Set with icons "${style}" hilang`);
    assert.strictEqual(Object.keys(box.HAE_ICONS[style]).length, 15, `Jumlah ikon "${style}" berubah`);
  }
  // Semua ikon UI dashboard/monitor/sidebar memakai currentColor (tanpa hex hardcode)
  for (const name of ['dashboard', 'quota', 'activity', 'shield', 'bot', 'lock', 'bolt', 'refresh', 'sun', 'moon', 'swap', 'warn', 'clock', 'play', 'pause']) {
    const svg = box.HAE_UI_ICONS[name];
    assert.ok(svg && svg.includes('<svg'), `HAE_UI_ICONS.${name} tidak ditemukan`);
    assert.ok(svg.includes('currentColor'), `HAE_UI_ICONS.${name} harus memakai currentColor`);
    assert.ok(!/#[0-9a-fA-F]{3,6}/.test(svg), `HAE_UI_ICONS.${name} tidak boleh punya warna hex hardcode`);
  }

  // Pastikan HTML & JS dashboard/sidebar tidak lagi menaruh emoji warna hardcode di ikon UI
  const html = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
  assert.ok(!html.includes('📊'), 'index.html tidak boleh lagi memakai emoji 📊 hardcode');
  assert.ok(!html.includes('🔒'), 'index.html tidak boleh lagi memakai emoji 🔒 hardcode');
  assert.ok(!appJs.includes('🤖'), 'app.js tidak boleh lagi memakai emoji 🤖 hardcode');
  assert.ok(!appJs.includes('🕒'), 'app.js tidak boleh lagi memakai emoji 🕒 hardcode');
  assert.ok(css.includes('body[data-icon-style="neo"]'), 'styles.css harus mengatur keterbacaan via data-icon-style untuk semua 28 tema');
  assert.ok(css.includes('--icon-color') && css.includes('--icon-accent'), 'styles.css harus mendefinisikan token --icon-color & --icon-accent');
});

test('wallpaper: deteksi jenis dari ISI file, bukan ekstensi (bug 13 Des 08:08 WIB)', () => {
  const D = TL.detectWallpaperKindFromBuffer;
  assert.ok(typeof D === 'function', 'detectWallpaperKindFromBuffer harus diekspor');
  const buf = (arr) => Buffer.from(arr);
  // MP4 bernama .jpeg (kasus Hafiz: 1126903874790024115.jpeg isi video).
  const mp4 = buf([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]);
  assert.deepStrictEqual(D(mp4), { kind: 'video', ext: '.mp4', format: 'mp4', animated: true });
  // MOV (brand qt) bernama .jpeg.
  const mov = buf([0, 0, 0, 20, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20, 0, 0, 0, 0]);
  assert.deepStrictEqual(D(mov), { kind: 'video', ext: '.mov', format: 'mov', animated: true });
  // MOV lama tanpa ftyp (atom moov di awal).
  const movOld = buf([0, 0, 0, 20, 0x6d, 0x6f, 0x6f, 0x76, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepStrictEqual(D(movOld), { kind: 'video', ext: '.mov', format: 'mov', animated: true });
  // WebM (EBML) bernama .jpeg.
  const webm = buf([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepStrictEqual(D(webm), { kind: 'video', ext: '.webm', format: 'webm', animated: true });
  // JPEG bernama .mp4 -> tetap gambar.
  const jpg = buf([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepStrictEqual(D(jpg), { kind: 'image', ext: '.jpg', format: 'jpg', animated: false });
  // PNG bernama .mp4 -> tetap gambar.
  const png = buf([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepStrictEqual(D(png), { kind: 'image', ext: '.png', format: 'png', animated: false });
  // GIF89a = gambar animasi.
  assert.deepStrictEqual(D(buf([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), { kind: 'image', ext: '.gif', format: 'gif', animated: true });
  // WebP statis (tanpa flag ANIM).
  assert.deepStrictEqual(D(buf([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0, 0, 0])), { kind: 'image', ext: '.webp', format: 'webp', animated: false });
  // Tidak dikenali / terlalu pendek -> null (picker tolak, bukan tebak).
  assert.strictEqual(D(buf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])), null);
  assert.strictEqual(D(buf([1, 2, 3])), null);
  assert.strictEqual(D(null), null);
});

test('wallpaper v0.4.4: normalisasi properti, label Video/GIF/Gambar, daftar & per-tema', () => {
  // Video default: muted=true, paused=false, kenBurns=false, fit=cover, position=center
  const vid = TL.normalizeWallpaper({
    id: 'wp-vid-1',
    type: 'image', // salah label — URL .mp4 harus memaksa jadi video!
    url: 'file:///tmp/wp-1.mp4',
    name: '1126903874790024115.jpeg',
    fit: 'contain',
    position: 'top right',
    blur: 99,
    brightness: 2.5,
    veilOpacity: 0.35,
  });
  assert.strictEqual(vid.type, 'video');
  assert.strictEqual(vid.format, 'mp4');
  assert.strictEqual(vid.animated, true);
  assert.strictEqual(vid.muted, true);
  assert.strictEqual(vid.paused, false);
  assert.strictEqual(vid.kenBurns, false);
  assert.strictEqual(vid.fit, 'contain');
  assert.strictEqual(vid.position, 'top right');
  assert.strictEqual(vid.blur, 24);
  assert.strictEqual(vid.brightness, 1.6);
  assert.strictEqual(vid.veilOpacity, 0.35);
  assert.strictEqual(TL.getWallpaperKindLabel(vid), 'Video');

  // GIF animasi: animated=true, kenBurns=false, label='GIF'
  const gif = TL.normalizeWallpaper({
    id: 'wp-gif-1',
    type: 'image',
    format: 'gif',
    url: 'file:///tmp/anim.gif',
    name: 'loop.gif',
  });
  assert.strictEqual(gif.type, 'image');
  assert.strictEqual(gif.animated, true);
  assert.strictEqual(gif.kenBurns, false);
  assert.strictEqual(TL.getWallpaperKindLabel(gif), 'GIF');

  // Gambar statis: kenBurns default true, bisa dimatikan
  const img = TL.normalizeWallpaper({
    id: 'wp-img-1',
    type: 'image',
    url: 'file:///tmp/scenery.png',
    name: 'scenery.png',
  });
  assert.strictEqual(img.animated, false);
  assert.strictEqual(img.kenBurns, true);
  assert.strictEqual(TL.getWallpaperKindLabel(img), 'Gambar');
  const imgNoKb = TL.normalizeWallpaper({ ...img, kenBurns: false });
  assert.strictEqual(imgNoKb.kenBurns, false);

  // Daftar tersimpan + migrasi + per-tema resolveActiveWallpaper
  const norm = TL.normalizeThemeSettings({
    themeId: 'neo',
    themeEnabled: true,
    wallpaper: vid,
    wallpapers: [vid, gif, img],
    wallpaperByTheme: {
      sakura: 'wp-img-1',
      'orca-dark': 'none',
      tidakAda: 'wp-vid-1',
      glass: 'wp-hilang',
    },
  });
  assert.strictEqual(norm.wallpapers.length, 3);
  assert.strictEqual(norm.wallpaperByTheme.sakura, 'wp-img-1');
  assert.strictEqual(norm.wallpaperByTheme['orca-dark'], 'none');
  assert.strictEqual(norm.wallpaperByTheme.tidakAda, undefined);
  assert.strictEqual(norm.wallpaperByTheme.glass, undefined);

  // Resolusi aktif per tema:
  assert.strictEqual(TL.resolveActiveWallpaper(norm, 'neo').id, 'wp-vid-1');
  assert.strictEqual(TL.resolveActiveWallpaper(norm, 'sakura').id, 'wp-img-1');
  assert.strictEqual(TL.resolveActiveWallpaper(norm, 'orca-dark'), null);
  assert.strictEqual(TL.resolveActiveWallpaper({ ...norm, themeEnabled: false }, 'neo'), null);

  // Migrasi store lama (punya wallpaper tapi belum punya wallpapers)
  const migrated = TL.normalizeThemeSettings({ wallpaper: img });
  assert.strictEqual(migrated.wallpapers.length, 1);
  assert.strictEqual(migrated.wallpapers[0].id, migrated.wallpaper.id);
});

if (!process.exitCode) {
  console.log(`\nSemua ${passed} tes tema, studio & animasi lolos.`);
}
