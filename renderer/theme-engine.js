'use strict';
/*
 * HaeMuse — Unified ASCII Wallpaper, Side Ambient & Chat-Bar Edge Engine (v0.4.0)
 *
 * Diadaptasi langsung dari:
 *  - your_files/HaeMuse-Tema-Batch3-Prototipe.html (adegan ASCII canvas)
 *  - your_files/HaeMuse-Animasi-Ambient-Prototipe.html (10 ambient + 6 tepi 64px)
 *  - v4-design/animasi-ambient/spec.md (budget performa & spesifikasi reaksi)
 *
 * Budget ketat:
 *  - 1 canvas latar (#bg-canvas, maks 130 partikel) + 1 canvas tepi aktif (64px, maks 40 partikel)
 *  - rAF tunggal dibatasi 30fps (~33.3ms/frame)
 *  - Otomatis pause saat document.hidden, animPaused, motionLevel='off', atau themeEnabled=false
 *  - Hormati prefers-reduced-motion: redup 25% + 1 frame statis diam
 */
(function () {
  const TL = window.HAE_THEME_LOGIC;
  if (!TL) return;

  const FRAME_MS = 1000 / TL.TARGET_FPS;
  const MAX_AMB = TL.MAX_AMBIENT_PARTICLES;
  const MAX_EDGE = TL.MAX_EDGE_PARTICLES;

  const KATAKANA = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄ0123456789';

  const mediaReduced = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false, addEventListener: null };

  const cfg = {
    themeId: 'neo',
    mode: 'dark',
    themeEnabled: true,
    asciiScene: null,
    ambient: 'none',
    edge: 'none',
    working: false,
    paused: false,
    motionLevel: 'standard',
    intensity: 1.0,
    veilOpacity: TL.DEFAULT_VEIL,
    hasWallpaper: false,
    wallpaperPaused: false,
  };

  let bgCanvas = null;
  let bgCtx = null;
  let W = 0;
  let H = 0;

  let edgeCanvases = [];
  let previewCanvases = [];

  let parts = [];
  let asciiCols = [];
  let ripples = [];
  let frost = 0;
  let flash = 0;
  let nextFlash = 0;
  let edgeFlash = 0;
  let nextEdgeFlash = 0;
  let meteor = null;

  let rafId = 0;
  let lastFrameTs = 0;
  let prevSeedKey = '';
  let onErrorCb = null;
  let engineDisabledForTheme = '';

  function isReduced() {
    return !!(mediaReduced && mediaReduced.matches);
  }

  function isFrozen() {
    return !cfg.themeEnabled || cfg.paused || cfg.motionLevel === 'off' || document.hidden;
  }

  function motionMultiplier() {
    if (cfg.motionLevel === 'subtle') return 0.65;
    if (cfg.motionLevel === 'ultra') return 1.35;
    return 1.0;
  }

  function getPalette(themeId, mode) {
    const th = TL.getThemeById(themeId);
    const m = mode === 'light' ? 'light' : 'dark';
    return (th.pal && th.pal[m]) || TL.getThemeById('neo').pal[m];
  }

  // Distribusi X yang memprioritaskan tepi kiri & kanan (side-ambient) agar teks tengah tetap lega
  function sideBiasedX(width) {
    const r = Math.random();
    if (r < 0.42) return Math.random() * width * 0.28;
    if (r < 0.84) return width * (0.72 + Math.random() * 0.28);
    return width * (0.28 + Math.random() * 0.44);
  }

  function resizeAll() {
    if (bgCanvas) {
      const bw = Math.max(1, bgCanvas.offsetWidth || window.innerWidth);
      const bh = Math.max(1, bgCanvas.offsetHeight || window.innerHeight);
      if (bgCanvas.width !== bw || bgCanvas.height !== bh) {
        W = bgCanvas.width = bw;
        H = bgCanvas.height = bh;
        seedParticles(true);
      }
    }
    for (const ec of edgeCanvases) {
      if (!ec) continue;
      const ew = Math.max(1, ec.offsetWidth || 0);
      const eh = Math.max(1, ec.offsetHeight || 64);
      if (ew > 1 && (ec.width !== ew || ec.height !== eh)) {
        ec.width = ew;
        ec.height = eh;
      }
    }
  }

  function seedParticles(force) {
    const seedKey = `${cfg.asciiScene || ''}|${cfg.ambient}|${W}x${H}`;
    if (!force && seedKey === prevSeedKey && parts.length) return;
    prevSeedKey = seedKey;

    parts = [];
    asciiCols = [];
    ripples = [];
    frost = 0;
    meteor = null;

    const ambCounts = {
      storm: 130, rain: 110, snow: 90, fire: 70, leaves: 40,
      bubbles: 60, fireflies: 45, aurora: 0, petals: 45, stars: 120,
    };
    const asciiCounts = {
      'digital-rain': 0, koi: 32, aurora: 40, sakura: 45, 'neon-alley': 65,
      ember: 60, nebula: 75, frozen: 65, matcha: 35, pagoda: 35,
      biolum: 65, express: 45, washi: 30,
      beam: 70, whale: 55, islands: 24, windmill: 18, cabin: 75, corona: 65,
    };

    const wantAmb = cfg.ambient !== 'none' ? (ambCounts[cfg.ambient] || 0) : 0;
    const wantAscii = cfg.asciiScene ? (asciiCounts[cfg.asciiScene] || 0) : 0;
    const count = Math.min(MAX_AMB, Math.max(wantAmb, wantAscii));

    const cw = Math.max(320, W || window.innerWidth);
    const ch = Math.max(240, H || window.innerHeight);

    for (let i = 0; i < count; i++) {
      parts.push({
        x: wantAmb && !cfg.asciiScene ? sideBiasedX(cw) : Math.random() * cw,
        y: Math.random() * ch,
        s: 0.45 + Math.random() * 1.55,
        o: Math.random() * Math.PI * 2,
        r: 2 + Math.random() * 4,
        ch: KATAKANA[i % KATAKANA.length],
      });
    }

    if (cfg.asciiScene === 'digital-rain') {
      const colStep = 22;
      const numCols = Math.min(MAX_AMB, Math.max(18, Math.floor(cw / colStep)));
      for (let i = 0; i < numCols; i++) {
        asciiCols.push({
          x: i * colStep + 8,
          y: Math.random() * ch,
          speed: 0.9 + Math.random() * 1.1,
          len: 6 + Math.floor(Math.random() * 10),
          seed: Math.floor(Math.random() * KATAKANA.length),
        });
      }
    }

    if (cfg.asciiScene === 'koi') {
      for (let i = 0; i < 4; i++) {
        ripples.push({
          x: Math.random() * cw,
          y: Math.random() * ch,
          r: Math.random() * 50,
          maxR: 48 + Math.random() * 40,
        });
      }
    }
  }

  /* ==================== 19 ADEGAN ASCII (ADAPTASI REPO & PROTOTIPE) ==================== */
  function drawAsciiScene(ctx, w, h, ts, scene, pal, spd, working, isLight, previewMode) {
    const scale = previewMode ? 0.42 : 1;
    const baseAlpha = isLight ? 0.34 : 0.48;
    ctx.save();
    ctx.globalAlpha = baseAlpha;

    if (scene === 'digital-rain') {
      const fs = Math.max(9, Math.round(15 * scale));
      ctx.font = `700 ${fs}px ui-monospace, Menlo, monospace`;
      const cols = previewMode ? asciiCols.slice(0, 14) : asciiCols;
      if (previewMode && !cols.length) {
        for (let i = 0; i < 12; i++) {
          const x = (i / 12) * w + 4;
          const y = ((ts * 0.04 * spd + i * 29) % (h + 40)) - 20;
          ctx.fillStyle = pal.acc2;
          ctx.fillText(KATAKANA[(i + Math.floor(ts / 300)) % KATAKANA.length], x, y);
          ctx.fillStyle = pal.acc;
          ctx.fillText(KATAKANA[(i * 3 + 5) % KATAKANA.length], x, y - fs);
        }
      } else {
        for (const c of cols) {
          c.y += (0.65 * c.speed) * (working ? 1.9 : 1) * spd;
          if (c.y - c.len * fs > h) { c.y = -fs; c.seed = (c.seed + 3) % KATAKANA.length; }
          for (let k = 0; k < c.len; k++) {
            const cy = c.y - k * fs;
            if (cy < -fs || cy > h + fs) continue;
            ctx.globalAlpha = (k === 0 ? 0.9 : Math.max(0.08, (1 - k / c.len) * 0.55)) * (isLight ? 0.7 : 1);
            ctx.fillStyle = k === 0 ? pal.acc2 : pal.acc;
            const ch = KATAKANA[(c.seed + k + Math.floor(ts / 450)) % KATAKANA.length];
            ctx.fillText(ch, c.x, cy);
          }
        }
      }
    } else if (scene === 'koi') {
      // Riak air menyebar + ikan koi ><(((º> berenang melintas
      ctx.strokeStyle = pal.acc;
      ctx.lineWidth = Math.max(1, 1.4 * scale);
      if (previewMode) {
        const rr = ((ts / 120) % 28) + 4;
        ctx.globalAlpha = 0.5 * (1 - rr / 32);
        ctx.beginPath(); ctx.arc(w * 0.3, h * 0.55, rr, 0, Math.PI * 2); ctx.stroke();
      } else {
        for (const rp of ripples) {
          rp.r += (working ? 0.55 : 0.3) * spd;
          if (rp.r > rp.maxR) { rp.r = 2; rp.x = Math.random() * w; rp.y = Math.random() * h; }
          ctx.globalAlpha = Math.max(0.05, (1 - rp.r / rp.maxR) * 0.42);
          ctx.beginPath(); ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2); ctx.stroke();
        }
      }
      const fs = Math.max(11, Math.round(24 * scale));
      ctx.font = `700 ${fs}px ui-monospace, Menlo, monospace`;
      ctx.fillStyle = pal.acc2;
      ctx.globalAlpha = isLight ? 0.6 : 0.78;
      const kx = (((ts / 28000) * spd) % 1.35 - 0.2) * w;
      const ky = h * 0.48 + Math.sin(ts / 2200) * (16 * scale);
      ctx.fillText('><(((º>', kx, ky);
      ctx.fillStyle = pal.acc;
      ctx.globalAlpha = 0.35;
      const kx2 = (1.2 - (((ts / 34000) * spd) % 1.4)) * w;
      ctx.fillText('<º)))><', kx2, h * 0.72 + Math.cos(ts / 2500) * (12 * scale));
      ctx.font = `${Math.max(9, Math.round(14 * scale))}px ui-monospace, monospace`;
      ctx.fillText('~≈∿', w * 0.14, h * 0.26);
      ctx.fillText('~≈∿', w * 0.78, h * 0.82);
    } else if (scene === 'aurora') {
      // Pita gelombang aurora hijau -> ungu + bintang berkelip ✦
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        const step = previewMode ? 10 : 18;
        for (let x = 0; x <= w; x += step) {
          const y = h * (0.28 + k * 0.16) + Math.sin(x / (150 * scale) + (ts / 4000) * spd + k * 2.1) * (36 * scale);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = k ? pal.acc2 : pal.acc;
        ctx.lineWidth = Math.max(8, 28 * scale);
        ctx.globalAlpha = (isLight ? 0.18 : 0.22) + (working ? 0.12 : 0);
        ctx.stroke();
      }
      ctx.font = `${Math.max(8, Math.round(14 * scale))}px ui-monospace, monospace`;
      ctx.fillStyle = pal.acc2;
      const lim = previewMode ? 10 : Math.min(35, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i] || { x: ((i * 37) % w), y: ((i * 23) % h), o: i };
        ctx.globalAlpha = 0.2 + 0.65 * Math.abs(Math.sin(ts / 1400 + p.o));
        ctx.fillText(i % 2 ? '✦' : '·', previewMode ? (p.x % w) : p.x, previewMode ? (p.y % h) : p.y);
      }
    } else if (scene === 'sakura') {
      // Kelopak ❀✿· jatuh diagonal goyang kiri-kanan
      const fs = Math.max(9, Math.round(16 * scale));
      ctx.font = `${fs}px ui-monospace, monospace`;
      const lim = previewMode ? 12 : Math.min(45, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.y += 0.65 * spd;
          p.x += (0.35 + Math.sin(ts / 1800 + p.o) * 0.65) * spd;
          if (p.y > h + 16) { p.y = -12; p.x = Math.random() * w; }
          if (p.x > w + 16) p.x = -12;
        }
        const px = previewMode ? ((p.x + ts * 0.015 * spd) % w) : p.x;
        const py = previewMode ? ((p.y + ts * 0.02 * spd) % h) : p.y;
        ctx.fillStyle = i % 3 ? pal.acc : pal.acc2;
        ctx.globalAlpha = isLight ? 0.55 : 0.72;
        ctx.fillText(i % 2 ? '❀' : '✿', px, py);
      }
    } else if (scene === 'neon-alley') {
      // Papan neon ▓▒░ ネオン berkedip halus (1x/3dtk) + hujan rintik
      const blink = 0.45 + 0.45 * Math.abs(Math.sin(ts / 1500));
      const fs = Math.max(10, Math.round(22 * scale));
      ctx.font = `900 ${fs}px ui-monospace, monospace`;
      ctx.fillStyle = pal.acc;
      ctx.globalAlpha = blink * (working ? 0.9 : 0.65);
      ctx.fillText('▓▒░ ネオン', w * 0.08, h * 0.25);
      ctx.fillStyle = pal.acc2;
      ctx.globalAlpha = (1 - blink * 0.35) * (working ? 0.9 : 0.6);
      ctx.fillText('NEON ░▒▓', w * 0.72, h * 0.34);
      ctx.strokeStyle = pal.acc2;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.32;
      const lim = previewMode ? 16 : Math.min(65, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.y += 3.8 * spd;
          if (p.y > h) { p.y = -10; p.x = Math.random() * w; }
        }
        const px = previewMode ? (p.x % w) : p.x;
        const py = previewMode ? ((p.y + ts * 0.08 * spd) % h) : p.y;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 1, py + 10 * scale); ctx.stroke();
      }
    } else if (scene === 'ember') {
      // Bara naik ▲◆·° + asap ~ tipis
      const fs = Math.max(9, Math.round(16 * scale));
      ctx.font = `700 ${fs}px ui-monospace, monospace`;
      const lim = previewMode ? 14 : Math.min(60, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.y -= (0.75 + p.s * 0.45) * spd;
          p.x += Math.sin(ts / 1100 + p.o) * 0.45;
          if (p.y < -12) { p.y = h + 10; p.x = Math.random() * w; }
        }
        const px = previewMode ? (p.x % w) : p.x;
        const py = previewMode ? (h - ((p.y + ts * 0.03 * spd) % h)) : p.y;
        ctx.fillStyle = i % 2 ? pal.acc : pal.acc2;
        ctx.globalAlpha = (0.35 + 0.55 * Math.abs(Math.sin(ts / 700 + p.o))) * (working ? 1.15 : 0.85);
        ctx.fillText(i % 4 === 0 ? '▲' : (i % 4 === 1 ? '◆' : (i % 4 === 2 ? '~' : '·')), px, py);
      }
    } else if (scene === 'nebula') {
      // Kabut bintang berputar 1 siklus/16 dtk + bintang ✦·°
      const cx = w * 0.55, cy = h * 0.48;
      const rot = (ts / 16000) * Math.PI * 2 * spd;
      ctx.font = `${Math.max(8, Math.round(15 * scale))}px ui-monospace, monospace`;
      const lim = previewMode ? 16 : Math.min(75, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        const dist = (0.12 + (i / lim) * 0.48) * Math.min(w, h);
        const a = rot + p.o + (i * 0.14);
        const x = cx + Math.cos(a) * dist * 1.35;
        const y = cy + Math.sin(a) * dist * 0.85;
        ctx.fillStyle = i % 3 ? pal.acc2 : pal.acc;
        ctx.globalAlpha = (0.25 + 0.65 * Math.abs(Math.sin(ts / 1100 + p.o))) * (working ? 1.2 : 0.9);
        ctx.fillText(i % 5 === 0 ? '✦' : (i % 3 === 0 ? '∿' : '·'), x, y);
      }
    } else if (scene === 'frozen') {
      // Kristal ❄✦◇ jatuh pelan + kilau acak
      const fs = Math.max(9, Math.round(16 * scale));
      ctx.font = `${fs}px ui-monospace, monospace`;
      const lim = previewMode ? 14 : Math.min(65, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.y += (0.45 + p.s * 0.3) * spd;
          p.x += Math.sin(ts / 2200 + p.o) * 0.35;
          if (p.y > h + 12) { p.y = -10; p.x = Math.random() * w; }
        }
        const px = previewMode ? (p.x % w) : p.x;
        const py = previewMode ? ((p.y + ts * 0.02 * spd) % h) : p.y;
        ctx.fillStyle = i % 2 ? pal.acc : pal.acc2;
        ctx.globalAlpha = (0.35 + 0.55 * Math.abs(Math.sin(ts / 1300 + p.o))) * (isLight ? 0.65 : 0.9);
        ctx.fillText(i % 3 === 0 ? '❄' : (i % 3 === 1 ? '◇' : '✦'), px, py);
      }
    } else if (scene === 'matcha') {
      // Uap naik ~≈∿ 1 siklus/8 dtk + daun ❀· mengambang
      const fs = Math.max(9, Math.round(16 * scale));
      ctx.font = `${fs}px ui-monospace, monospace`;
      const lim = previewMode ? 12 : Math.min(35, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.y -= 0.42 * spd;
          p.x += Math.sin(ts / 2400 + p.o) * 0.45;
          if (p.y < -14) { p.y = h + 10; p.x = Math.random() * w; }
        }
        const px = previewMode ? (p.x % w) : p.x;
        const py = previewMode ? (h - ((p.y + ts * 0.015 * spd) % h)) : p.y;
        ctx.fillStyle = i % 3 ? pal.acc : pal.acc2;
        ctx.globalAlpha = isLight ? 0.42 : 0.55;
        ctx.fillText(i % 3 === 0 ? '❀' : (i % 2 ? '~' : '≈'), px, py);
      }
    } else if (scene === 'pagoda') {
      // Bulan ☾ naik-turun halus 1 siklus/20 dtk + atap pagoda ▲▲▲ + lentera ✦
      const moonY = h * 0.24 + Math.sin((ts / 20000) * Math.PI * 2) * (10 * scale);
      ctx.fillStyle = pal.acc;
      ctx.globalAlpha = 0.85;
      ctx.font = `700 ${Math.max(18, Math.round(58 * scale))}px ui-monospace, monospace`;
      ctx.fillText('☾', w * 0.78, moonY);
      ctx.fillStyle = pal.acc2;
      ctx.globalAlpha = 0.5;
      ctx.font = `700 ${Math.max(14, Math.round(42 * scale))}px ui-monospace, monospace`;
      ctx.fillText('▲▲▲', w * 0.72, h * 0.74);
      ctx.font = `${Math.max(9, Math.round(15 * scale))}px ui-monospace, monospace`;
      const lim = previewMode ? 10 : Math.min(35, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        ctx.fillStyle = i % 2 ? pal.acc : pal.acc2;
        ctx.globalAlpha = (0.25 + 0.65 * Math.abs(Math.sin(ts / 1200 + p.o))) * (working ? 1.25 : 0.85);
        ctx.fillText('✦', previewMode ? (p.x % w) : p.x, previewMode ? (p.y % h) : p.y);
      }
    } else if (scene === 'biolum') {
      // Gelombang ~≈∿ bergulung 1 siklus/10 dtk + titik plankton ✦
      ctx.strokeStyle = pal.acc;
      ctx.lineWidth = Math.max(1.5, 2.5 * scale);
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        const step = previewMode ? 10 : 18;
        for (let x = 0; x <= w; x += step) {
          const y = h * (0.55 + r * 0.13) + Math.sin(x / (90 * scale) + (ts / 3200) * spd + r * 1.7) * (14 * scale);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.globalAlpha = 0.25 + (working ? 0.18 : 0);
        ctx.stroke();
      }
      ctx.font = `${Math.max(8, Math.round(14 * scale))}px ui-monospace, monospace`;
      const lim = previewMode ? 12 : Math.min(55, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        ctx.fillStyle = i % 2 ? pal.acc2 : pal.acc;
        ctx.globalAlpha = 0.25 + 0.7 * Math.abs(Math.sin(ts / 1000 + p.o));
        ctx.fillText(i % 2 ? '✦' : '·', previewMode ? (p.x % w) : p.x, previewMode ? (p.y % h) : p.y);
      }
    } else if (scene === 'express') {
      // Rel ═─ + lampu kota ▓▒░✦ lewat horizontal 1x/3 dtk
      const fs = Math.max(9, Math.round(16 * scale));
      ctx.font = `700 ${fs}px ui-monospace, monospace`;
      const lim = previewMode ? 14 : Math.min(45, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.x -= (2.6 + p.s * 2.2) * spd;
          if (p.x < -36) { p.x = w + 24; p.y = Math.random() * h; }
        }
        const px = previewMode ? (w - ((p.x + ts * 0.08 * spd) % w)) : p.x;
        const py = previewMode ? (p.y % h) : p.y;
        ctx.fillStyle = i % 3 ? pal.acc : pal.acc2;
        ctx.globalAlpha = 0.45 + 0.35 * (p.s / 2);
        ctx.fillText(i % 4 === 0 ? '═══' : (i % 2 ? '✦' : '▓░'), px, py);
      }
    } else if (scene === 'washi') {
      // Serat ▓▒░ nyaris statis (1 px / 5 dtk) — hemat baterai
      const drift = (ts / 5000) % 24;
      const fs = Math.max(9, Math.round(14 * scale));
      ctx.font = `${fs}px ui-monospace, monospace`;
      ctx.fillStyle = pal.acc;
      ctx.globalAlpha = isLight ? 0.16 : 0.2;
      const lim = previewMode ? 10 : Math.min(28, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        const px = ((previewMode ? (p.x % w) : p.x) + drift) % w;
        const py = previewMode ? (p.y % h) : p.y;
        ctx.fillText(i % 2 ? '░' : '▒', px, py);
      }
    }
    // ---- Batch 3: diadaptasi langsung dari HaeMuse-Tema-Batch3-Prototipe.html ----
    else if (scene === 'beam') {
      const cx = w * 0.72, cy = h * 0.34;
      const a = (ts / 12000) * Math.PI * 2 * spd;
      ctx.strokeStyle = pal.acc;
      ctx.lineWidth = (working ? 10 : 5) * scale;
      ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * w, cy + Math.sin(a) * h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - Math.cos(a) * w, cy - Math.sin(a) * h); ctx.stroke();
      ctx.fillStyle = pal.acc;
      ctx.font = `bold ${Math.max(24, Math.round(90 * scale))}px ui-monospace, monospace`;
      ctx.globalAlpha = 0.72;
      ctx.fillText('▲', cx - 32 * scale, cy + 115 * scale);
      ctx.fillStyle = pal.acc2;
      ctx.font = `${Math.max(9, Math.round(14 * scale))}px ui-monospace, monospace`;
      ctx.globalAlpha = 0.35;
      const lim = previewMode ? 12 : Math.min(55, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.y += 2.2 * spd;
          if (p.y > h) { p.y = -10; p.x = Math.random() * w; }
        }
        ctx.fillText('│', previewMode ? (p.x % w) : p.x, previewMode ? ((p.y + ts * 0.06 * spd) % h) : p.y);
      }
    } else if (scene === 'whale') {
      const x = (((ts / 24000) * spd) % 1.4 - 0.2) * w;
      const y = h * 0.46 + Math.sin(ts / 3000) * (14 * scale);
      ctx.fillStyle = pal.acc;
      ctx.font = `bold ${Math.max(26, Math.round(104 * scale))}px ui-monospace, monospace`;
      ctx.globalAlpha = 0.75;
      ctx.fillText('~∿', x, y);
      ctx.fillStyle = pal.acc2;
      ctx.font = `${Math.max(9, Math.round(18 * scale))}px ui-monospace, monospace`;
      ctx.globalAlpha = 0.5;
      const lim = previewMode ? 12 : Math.min(55, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.y -= 0.45 * spd;
          if (p.y < -12) p.y = h + 10;
        }
        ctx.fillText('○', previewMode ? (p.x % w) : p.x, previewMode ? (h - ((p.y + ts * 0.015 * spd) % h)) : p.y);
      }
    } else if (scene === 'islands') {
      const lim = previewMode ? 8 : Math.min(24, parts.length);
      ctx.font = `bold ${Math.max(14, Math.round(42 * scale))}px ui-monospace, monospace`;
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        const y = h * 0.32 + Math.sin(ts / 14000 + p.o) * (12 * scale) + (working ? -6 * scale : 0);
        if (!previewMode && i % 3 === 0) {
          p.x += 0.35 * spd;
          if (p.x > w + 40) p.x = -40;
        }
        const px = previewMode ? ((p.x + (i % 3 === 0 ? ts * 0.01 * spd : 0)) % w) : p.x;
        ctx.fillStyle = i % 3 ? pal.acc : pal.acc2;
        ctx.globalAlpha = isLight ? 0.55 : 0.72;
        ctx.fillText(i % 3 ? '▲' : '☁', px, y + (i % 3 ? 38 * scale : 0));
      }
    } else if (scene === 'windmill') {
      const cx = w * 0.72, cy = h * 0.52;
      const a = (ts / 10000) * Math.PI * 2 * spd;
      ctx.strokeStyle = pal.acc;
      ctx.lineWidth = Math.max(2, 6 * scale);
      ctx.globalAlpha = 0.82;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a + k * 1.5708) * (72 * scale), cy + Math.sin(a + k * 1.5708) * (72 * scale));
        ctx.stroke();
      }
      ctx.fillStyle = pal.acc2;
      ctx.font = `bold ${Math.max(18, Math.round(56 * scale))}px ui-monospace, monospace`;
      ctx.globalAlpha = 0.6;
      ctx.fillText('▲▲', w * 0.12, h * 0.82);
      const bx = (((ts / 15000) * spd) % 1.3 - 0.15) * w;
      ctx.font = `${Math.max(10, Math.round(20 * scale))}px ui-monospace, monospace`;
      ctx.fillText('∿  ∿', bx, h * 0.25);
    } else if (scene === 'cabin') {
      ctx.fillStyle = pal.acc2;
      ctx.font = `${Math.max(9, Math.round(17 * scale))}px ui-monospace, monospace`;
      const lim = previewMode ? 14 : Math.min(75, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.y += 0.7 * spd;
          p.x += Math.sin(ts / 2000 + p.o) * 0.4;
          if (p.y > h) { p.y = 0; p.x = Math.random() * w; }
        }
        ctx.globalAlpha = 0.55;
        ctx.fillText('❄', previewMode ? (p.x % w) : p.x, previewMode ? ((p.y + ts * 0.02 * spd) % h) : p.y);
      }
      ctx.fillStyle = pal.acc;
      ctx.font = `bold ${Math.max(22, Math.round(70 * scale))}px ui-monospace, monospace`;
      ctx.globalAlpha = working ? 0.95 : 0.78;
      ctx.fillText('⌂', w * 0.68, h * 0.66);
      const smokeY = h * 0.54 - ((ts / 90) % (36 * scale));
      ctx.font = `${Math.max(10, Math.round(18 * scale))}px ui-monospace, monospace`;
      ctx.globalAlpha = 0.45;
      ctx.fillText('~', w * 0.70 + Math.sin(ts / 1200) * 6, smokeY);
    } else if (scene === 'corona') {
      const f = 1 + Math.sin(ts / 6000) * 0.15 * (working ? 1.6 : 1);
      ctx.fillStyle = pal.acc;
      ctx.font = `bold ${Math.max(26, Math.round(112 * f * scale))}px ui-monospace, monospace`;
      ctx.globalAlpha = 0.78;
      ctx.fillText('▲', w * 0.62, h * 0.72);
      ctx.fillStyle = pal.acc2;
      ctx.font = `${Math.max(9, Math.round(18 * scale))}px ui-monospace, monospace`;
      const lim = previewMode ? 14 : Math.min(65, parts.length);
      for (let i = 0; i < lim; i++) {
        const p = parts[i];
        if (!p) break;
        if (!previewMode) {
          p.y -= 1.2 * spd;
          if (p.y < -12) p.y = h + 10;
        }
        ctx.globalAlpha = 0.65;
        ctx.fillText(i % 4 === 0 ? '◎' : '✦', previewMode ? (p.x % w) : p.x, previewMode ? (h - ((p.y + ts * 0.03 * spd) % h)) : p.y);
      }
    }

    ctx.restore();
  }

  /* ==================== 10 ANIMASI AMBIENT DI SISI (ADAPTASI PROTOTIPE AMBIENT) ==================== */
  function drawAmbientEffect(ctx, w, h, ts, amb, pal, spd, working, isLight) {
    if (!amb || amb === 'none') return;
    ctx.save();

    // Helper: alpha lebih lembut di zona tengah agar teks selalu nyaman dibaca
    const sideAlpha = (x) => {
      const nx = x / Math.max(1, w);
      return (nx < 0.26 || nx > 0.74) ? 1.0 : 0.45;
    };

    if (amb === 'storm') {
      if (ts > nextFlash) {
        flash = 1;
        nextFlash = ts + (4000 + Math.random() * 5000) / (working ? 2 : 1);
      }
      if (flash > 0) {
        ctx.fillStyle = `rgba(220,235,255,${flash * (isLight ? 0.25 : 0.42)})`;
        ctx.fillRect(0, 0, w, h);
        flash = Math.max(0, flash - 0.14);
      }
      ctx.strokeStyle = pal.acc2;
      ctx.lineWidth = 1.2;
      for (const p of parts) {
        p.y += 7 * spd;
        p.x += 1.5;
        if (p.y > h) { p.y = -10; p.x = sideBiasedX(w); }
        ctx.globalAlpha = 0.65 * sideAlpha(p.x);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 2, p.y + 12); ctx.stroke();
      }
    } else if (amb === 'rain') {
      ctx.strokeStyle = pal.acc2;
      ctx.lineWidth = 1;
      for (const p of parts) {
        p.y += 5 * spd;
        if (p.y > h) { p.y = -10; p.x = sideBiasedX(w); }
        ctx.globalAlpha = 0.6 * sideAlpha(p.x);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 1, p.y + 10); ctx.stroke();
      }
    } else if (amb === 'snow') {
      ctx.fillStyle = isLight ? pal.acc : '#ffffff';
      for (const p of parts) {
        p.y += 0.6 * spd;
        p.x += Math.sin(ts / 2000 + p.o) * 0.5;
        if (p.y > h) { p.y = 0; p.x = sideBiasedX(w); }
        ctx.globalAlpha = 0.85 * sideAlpha(p.x);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 1.3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (amb === 'fire') {
      for (const p of parts) {
        p.y -= 1.4 * spd;
        p.x += Math.sin(ts / 900 + p.o) * 0.6;
        if (p.y < 0) { p.y = h; p.x = sideBiasedX(w); }
        ctx.fillStyle = (p.o > 3.14) ? pal.acc : pal.acc2;
        ctx.globalAlpha = (0.45 + 0.45 * Math.abs(Math.sin(ts / 500 + p.o))) * sideAlpha(p.x);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 2, 0, Math.PI * 2); ctx.fill();
      }
    } else if (amb === 'leaves') {
      for (const p of parts) {
        p.y += 0.8 * spd;
        p.x += Math.sin(ts / 1500 + p.o) * 1.0;
        if (p.y > h) { p.y = 0; p.x = sideBiasedX(w); }
        ctx.fillStyle = p.o > 3 ? pal.acc : pal.acc2;
        ctx.globalAlpha = 0.8 * sideAlpha(p.x);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ts / 3000 + p.o);
        ctx.fillRect(-4, -2, 8, 4);
        ctx.restore();
      }
    } else if (amb === 'bubbles') {
      ctx.strokeStyle = pal.acc2;
      ctx.lineWidth = 1.2;
      for (const p of parts) {
        p.y -= 1.0 * spd;
        p.x += Math.sin(ts / 1200 + p.o) * 0.7;
        if (p.y < 0) { p.y = h; p.x = sideBiasedX(w); }
        ctx.globalAlpha = 0.7 * sideAlpha(p.x);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (amb === 'fireflies') {
      for (const p of parts) {
        p.x += Math.sin(ts / 2500 + p.o) * 0.5;
        p.y += Math.cos(ts / 3000 + p.o) * 0.4;
        if (p.x < 0) p.x = w;
        if (p.x > w) p.x = 0;
        if (p.y < 0) p.y = h;
        if (p.y > h) p.y = 0;
        const a = (0.35 + 0.65 * Math.abs(Math.sin(ts / 900 + p.o))) * (working ? 1 : 0.75);
        ctx.fillStyle = pal.acc;
        ctx.globalAlpha = a * sideAlpha(p.x);
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (amb === 'aurora') {
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 18) {
          const y = h * 0.30 + k * h * 0.14 + Math.sin(x / 160 + (ts / 4000) * spd + k * 2) * 36;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = k ? pal.acc2 : pal.acc;
        ctx.lineWidth = 26;
        ctx.globalAlpha = (isLight ? 0.13 : 0.18) + (working ? 0.1 : 0);
        ctx.stroke();
      }
    } else if (amb === 'petals') {
      for (const p of parts) {
        p.y += 0.6 * spd;
        p.x += Math.sin(ts / 1800 + p.o) * 0.8;
        if (p.y > h) { p.y = 0; p.x = sideBiasedX(w); }
        ctx.fillStyle = pal.acc;
        ctx.globalAlpha = 0.82 * sideAlpha(p.x);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ts / 2500 + p.o);
        ctx.fillRect(-4, -2.5, 8, 5);
        ctx.restore();
      }
    } else if (amb === 'stars') {
      ctx.fillStyle = isLight ? pal.acc2 : '#ffffff';
      for (const p of parts) {
        ctx.globalAlpha = (0.25 + 0.72 * Math.abs(Math.sin(ts / 1200 + p.o))) * sideAlpha(p.x);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 0.9, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 0.9;
      if (!meteor && Math.random() < (working ? 0.004 : 0.0015)) {
        meteor = { x: Math.random() * w * 0.7, y: Math.random() * h * 0.3 };
      }
      if (meteor) {
        meteor.x += 9 * spd;
        meteor.y += 4 * spd;
        ctx.strokeStyle = pal.acc;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(meteor.x, meteor.y);
        ctx.lineTo(meteor.x - 42, meteor.y - 18);
        ctx.stroke();
        if (meteor.x > w + 40) meteor = null;
      }
    }

    ctx.restore();
  }

  /* ==================== 6 ANIMASI TEPI CHAT BAR (STRIP 64PX DI ATAS BAR) ==================== */
  function drawEdgeCanvas(ec, ts, edge, pal, spd, working, reduced) {
    if (!ec) return;
    const w = ec.width;
    const h = ec.height;
    const ectx = ec.getContext('2d');
    if (!ectx || w <= 1 || h <= 1) return;
    ectx.clearRect(0, 0, w, h);

    if (!cfg.themeEnabled || !edge || edge === 'none' || cfg.motionLevel === 'off') return;

    ectx.save();
    if (reduced) {
      // Reduced motion: garis tipis statis elegan
      ectx.strokeStyle = pal.acc;
      ectx.globalAlpha = 0.45;
      ectx.lineWidth = 2;
      ectx.beginPath();
      ectx.moveTo(12, h - 3);
      ectx.lineTo(w - 12, h - 3);
      ectx.stroke();
      ectx.restore();
      return;
    }

    if (edge === 'frost') {
      // Kristal es merambat dari sudut tepi bar (0 -> penuh dalam ~20 dtk pada 30fps) + garis bergelombang biru-putih
      if (frost < 1) frost = Math.min(1, frost + 0.00167 * spd);
      const count = Math.min(MAX_EDGE, 26);
      const iceCol = cfg.mode === 'light' ? '#5db8e8' : '#bfe6f7';
      const waveCol = cfg.mode === 'light' ? '#0284c7' : '#e0f6ff';
      ectx.strokeStyle = iceCol;
      ectx.lineWidth = 1.15;
      for (let i = 0; i < count; i++) {
        const tNorm = i / (count - 1);
        const cornerBias = 1 - Math.sin(tNorm * Math.PI) * 0.55; // lebih lebat di kedua sudut bar
        const x0 = tNorm * w;
        const len = (10 + frost * 44) * cornerBias;
        const a = -Math.PI / 2 + Math.sin(i * 7) * 0.55;
        const shimmer = working ? (0.15 * Math.sin(ts / 220 + i)) : 0;
        ectx.globalAlpha = Math.min(1, (0.38 + frost * 0.48) * cornerBias + shimmer);
        ectx.beginPath();
        ectx.moveTo(x0, h);
        ectx.lineTo(x0 + Math.cos(a) * len, h + Math.sin(a) * len);
        ectx.stroke();
        // Cabang kristal es
        const bx = x0 + Math.cos(a) * len * 0.58;
        const by = h + Math.sin(a) * len * 0.58;
        ectx.beginPath();
        ectx.moveTo(bx, by);
        ectx.lineTo(bx + Math.cos(a - 0.72) * len * 0.45, by + Math.sin(a - 0.72) * len * 0.45);
        ectx.moveTo(bx, by);
        ectx.lineTo(bx + Math.cos(a + 0.72) * len * 0.38, by + Math.sin(a + 0.72) * len * 0.38);
        ectx.stroke();
      }
      // Garis bergelombang biru-putih di atas bar
      ectx.globalAlpha = working ? 0.95 : 0.82;
      ectx.strokeStyle = waveCol;
      ectx.lineWidth = 2;
      ectx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = h - 7 + Math.sin(x / 38 + (ts / 900) * spd) * 3;
        if (x === 0) ectx.moveTo(x, y); else ectx.lineTo(x, y);
      }
      ectx.stroke();
    } else if (edge === 'fire') {
      const count = Math.min(MAX_EDGE, working ? 40 : 28);
      for (let i = 0; i < count; i++) {
        const x = (i / count) * w + Math.sin(ts / 700 + i) * 5;
        const y = h - ((ts / (16 / spd) + i * 37) % 60);
        ectx.fillStyle = i % 2 ? '#ff9a3c' : '#ff5c1f';
        ectx.globalAlpha = Math.max(0.15, (y / h) * 0.85);
        ectx.beginPath(); ectx.arc(x, y, working ? 2.8 : 2.2, 0, Math.PI * 2); ectx.fill();
      }
      ectx.globalAlpha = 0.75 + 0.25 * Math.sin(ts / 450);
      ectx.strokeStyle = '#ff9a3c';
      ectx.lineWidth = working ? 3 : 2.2;
      ectx.beginPath(); ectx.moveTo(0, h - 2); ectx.lineTo(w, h - 2); ectx.stroke();
    } else if (edge === 'lightning') {
      if (ts > nextEdgeFlash) {
        edgeFlash = 1;
        nextEdgeFlash = ts + (4000 + Math.random() * 5000) / (working ? 2 : 1);
      }
      ectx.strokeStyle = pal.acc;
      ectx.lineWidth = working ? 2.4 : 1.8;
      ectx.globalAlpha = 0.9;
      ectx.beginPath();
      let y = h - 14;
      ectx.moveTo(0, y);
      for (let x = 0; x <= w; x += 14) {
        y = h - 14 + Math.sin(x / 22 + (ts / 500) * spd) * 6 + ((Math.sin(x * 1.7 + ts * 0.02) > 0.86) ? (Math.cos(ts + x) * 11) : 0);
        ectx.lineTo(x, y);
      }
      ectx.stroke();
      if (edgeFlash > 0) {
        ectx.fillStyle = `rgba(255,255,255,${edgeFlash * 0.26})`;
        ectx.fillRect(0, 0, w, h);
        edgeFlash = Math.max(0, edgeFlash - 0.22);
      }
    } else if (edge === 'dew') {
      const count = Math.min(MAX_EDGE, 24);
      for (let i = 0; i < count; i++) {
        const x = (i / count) * w + 18;
        const y = ((ts / (42 / spd) + i * 53) % 56) + 4;
        ectx.fillStyle = pal.acc2;
        ectx.globalAlpha = 0.78;
        ectx.beginPath(); ectx.arc(x, y, 2.8, 0, Math.PI * 2); ectx.fill();
      }
      ectx.globalAlpha = 0.7;
      ectx.strokeStyle = pal.acc2;
      ectx.lineWidth = 1.5;
      ectx.beginPath(); ectx.moveTo(0, h - 2); ectx.lineTo(w, h - 2); ectx.stroke();
    } else if (edge === 'neon') {
      const g = ectx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, pal.acc);
      g.addColorStop(0.5, pal.acc2);
      g.addColorStop(1, pal.acc);
      ectx.strokeStyle = g;
      ectx.lineWidth = 3;
      ectx.shadowColor = pal.acc;
      ectx.shadowBlur = 10 + Math.sin((ts / 600) * spd) * 6 * (working ? 1.5 : 1);
      ectx.beginPath(); ectx.moveTo(0, h - 5); ectx.lineTo(w, h - 5); ectx.stroke();
      ectx.shadowBlur = 0;
    } else if (edge === 'waves') {
      ectx.strokeStyle = pal.acc;
      ectx.lineWidth = 2.4;
      ectx.globalAlpha = 0.85;
      ectx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = h - 10 + Math.sin(x / 36 + (ts / 800) * spd) * 5 * (working ? 1.6 : 1);
        if (x === 0) ectx.moveTo(x, y); else ectx.lineTo(x, y);
      }
      ectx.stroke();
    }
    ectx.restore();
  }

  /* ==================== MINI PREVIEW ANIMASI DI PEMILIH TEMA ==================== */
  function drawMiniPreviews(ts) {
    if (!previewCanvases.length) return;
    const reduced = isReduced();
    for (const item of previewCanvases) {
      const cv = item.canvas;
      if (!cv || !cv.isConnected) continue;
      const ctx = cv.getContext('2d');
      if (!ctx) continue;
      const w = cv.width;
      const h = cv.height;
      const pal = getPalette(item.themeId, item.mode);
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, w, h);
      const tAnim = reduced ? 1200 : ts;
      if (item.asciiScene) {
        drawAsciiScene(ctx, w, h, tAnim, item.asciiScene, pal, 1.0, false, item.mode === 'light', true);
      } else {
        // Efek halus pratinjau untuk tema bawaan
        ctx.save();
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = pal.acc;
        ctx.beginPath();
        ctx.arc(w * 0.78 + Math.sin(tAnim / 2200) * 6, h * 0.28, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = pal.acc2;
        ctx.beginPath();
        ctx.arc(w * 0.22 + Math.cos(tAnim / 2500) * 5, h * 0.82, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function clearMainCanvases() {
    if (bgCtx && bgCanvas) bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
    for (const ec of edgeCanvases) {
      if (!ec) continue;
      const c = ec.getContext('2d');
      if (c) c.clearRect(0, 0, ec.width, ec.height);
    }
  }

  function reportEngineError(err, stage) {
    const msg = String((err && err.message) || err || 'Kesalahan canvas tema');
    clearMainCanvases();
    engineDisabledForTheme = `${cfg.themeId}:${cfg.mode}:${cfg.asciiScene || ''}:${cfg.ambient || ''}`;
    if (typeof onErrorCb === 'function') {
      try { onErrorCb({ themeId: cfg.themeId, stage, error: msg }); } catch (_) {}
    }
    return { ok: false, error: msg };
  }

  function drawFrame(ts, singleStatic) {
    const pal = getPalette(cfg.themeId, cfg.mode);
    const isLight = cfg.mode === 'light';
    const reduced = isReduced();
    const spd = (cfg.working ? 1.8 : 1.0) * cfg.intensity * motionMultiplier();
    const curSig = `${cfg.themeId}:${cfg.mode}:${cfg.asciiScene || ''}:${cfg.ambient || ''}`;

    try {
      if (bgCanvas && bgCtx && engineDisabledForTheme !== curSig) {
        const activeBg = cfg.themeEnabled && (cfg.asciiScene || cfg.ambient !== 'none');
        if (!activeBg) {
          bgCtx.clearRect(0, 0, W, H);
        } else {
          if (W <= 1 || H <= 1) resizeAll();
          bgCtx.clearRect(0, 0, W, H);
          if (!cfg.hasWallpaper) {
            bgCtx.fillStyle = pal.bg;
            bgCtx.fillRect(0, 0, W, H);
          }
          const tUse = singleStatic ? 2400 : ts;
          if (cfg.asciiScene) {
            drawAsciiScene(bgCtx, W, H, tUse, cfg.asciiScene, pal, singleStatic ? 0 : spd, cfg.working, isLight, false);
          }
          if (cfg.ambient !== 'none') {
            drawAmbientEffect(bgCtx, W, H, tUse, cfg.ambient, pal, singleStatic ? 0 : spd, cfg.working, isLight);
          }
        }
        bgCanvas.style.opacity = reduced ? '0.25' : '1';
      }

      for (const ec of edgeCanvases) {
        if (!ec || !ec.offsetWidth) continue;
        drawEdgeCanvas(ec, ts, cfg.edge, pal, spd, cfg.working, reduced || singleStatic);
      }

      if (previewCanvases.length) {
        drawMiniPreviews(ts);
      }
      return { ok: true, error: '' };
    } catch (err) {
      return reportEngineError(err, 'drawFrame');
    }
  }

  function loop(ts) {
    rafId = requestAnimationFrame(loop);
    if (ts - lastFrameTs < FRAME_MS) return;
    lastFrameTs = ts;

    if (isFrozen()) {
      // Tetap gambar pratinjau mini jika modal pengaturan terbuka & tidak hidden
      if (!document.hidden && previewCanvases.length && !isReduced()) {
        try { drawMiniPreviews(ts); } catch (_) {}
      }
      return;
    }

    if (isReduced()) return;
    drawFrame(ts, false);
  }

  function syncVideoPlayback() {
    const vid = document.getElementById('live-wp-video');
    if (!vid || !vid.getAttribute('src') || vid.classList.contains('hidden')) return;
    const userPaused = vid.dataset.userPaused === 'true' || !!cfg.wallpaperPaused;
    if (!cfg.themeEnabled || cfg.paused || userPaused || cfg.motionLevel === 'off' || document.hidden || isReduced()) {
      try { vid.pause(); } catch (_) {}
    } else {
      try {
        const p = vid.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    }
  }

  function init(opts) {
    const o = opts || {};
    bgCanvas = o.bgCanvas || document.getElementById('bg-canvas');
    try { bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null; } catch (_) { bgCtx = null; }
    edgeCanvases = (o.edgeCanvases || []).filter(Boolean);
    onErrorCb = typeof o.onError === 'function' ? o.onError : null;
    resizeAll();

    window.addEventListener('resize', resizeAll);
    document.addEventListener('visibilitychange', () => {
      syncVideoPlayback();
      if (!document.hidden && !isFrozen()) {
        resizeAll();
        drawFrame(performance.now(), isReduced());
      }
    });
    if (mediaReduced && mediaReduced.addEventListener) {
      mediaReduced.addEventListener('change', () => {
        syncVideoPlayback();
        drawFrame(performance.now(), isReduced());
      });
    }
    if (!rafId) rafId = requestAnimationFrame(loop);
  }

  function configure(next) {
    try {
      const prevEdge = cfg.edge;
      const prevScene = cfg.asciiScene;
      const prevAmb = cfg.ambient;
      Object.assign(cfg, next || {});
      engineDisabledForTheme = '';

      if (prevEdge !== cfg.edge) frost = 0;
      resizeAll();
      if (prevScene !== cfg.asciiScene || prevAmb !== cfg.ambient) {
        seedParticles(true);
      }
      syncVideoPlayback();

      const wantsBgFx = !!(cfg.themeEnabled && (cfg.asciiScene || cfg.ambient !== 'none'));
      if (!cfg.themeEnabled || cfg.motionLevel === 'off') {
        clearMainCanvases();
        return { ok: true, activeBg: false, error: '' };
      }
      if (wantsBgFx && (!bgCanvas || !bgCtx)) {
        return { ok: false, activeBg: false, error: 'Canvas 2D tidak tersedia untuk animasi latar tema.' };
      }
      // Langsung gambar 1 frame sekarang agar tidak pernah sempat blank saat ganti tema
      const drawn = drawFrame(performance.now(), isReduced() || cfg.paused);
      return { ok: !!drawn.ok, activeBg: wantsBgFx && !!drawn.ok, error: drawn.error || '' };
    } catch (err) {
      return reportEngineError(err, 'configure');
    }
  }

  function setWorking(isWorking) {
    cfg.working = !!isWorking;
  }

  function registerPreviews(items) {
    previewCanvases = Array.isArray(items) ? items : [];
    if (previewCanvases.length) {
      try { drawMiniPreviews(performance.now()); } catch (_) {}
    }
  }

  function clearPreviews() {
    previewCanvases = [];
  }

  window.HAE_THEME_ENGINE = {
    init,
    configure,
    setWorking,
    resizeAll,
    registerPreviews,
    clearPreviews,
    syncVideoPlayback,
  };
})();
