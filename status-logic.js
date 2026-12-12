'use strict';
/*
 * HaeMuse — Logika status kerja + anti-tidur slot (v0.4.4-dev).
 *
 * Pola diadopsi dari repo multi-Muse lain, DITULIS ULANG mengikuti gaya
 * kode HaeMuse (bukan copas mentah):
 * - muse-switcher, lucaisgrowing/muse-switcher (MIT):
 *   `lightBotStatusProbeJs` (probe tombol Stop tiap 5 dtk),
 *   `backgroundRafInitJs` (rAF watchdog anti-stall view tersembunyi),
 *   `foregroundResumeReflowJs` (reflow saat view kembali ke depan),
 *   warm pool maks 8 view + hibernate eksplisit (AppController.swift).
 * - multi-agent-account-manager, ldjx7 (Apache-2.0):
 *   `BACKGROUND_RAF_INIT_JS` (rAF watchdog yang sama),
 *   `maxWarmDesktopViews` (default 10, rentang 2-24) + evict LRU
 *   (session_manager.rs: evict_warm_pool_if_needed).
 * Atribusi lengkap: CREDITS.md.
 *
 * Semua fungsi di sini murni / string script in-page — bisa dites tanpa
 * Electron (node) maupun di VM Electron+Xvfb (scripts/test-status*.js).
 */

const BOT_STATUS_PROBE_INTERVAL_MS = 5000;
// View foreground yang masih kosong setelah jeda ini dianggap gagal load.
const BLANK_VIEW_RELOAD_AFTER_MS = 4500;

// ---------- Probe status kerja (adaptasi lightBotStatusProbeJs) ----------
// Sinyal utama = tombol Stop yang terlihat di DOM (muse.ai menampilkannya
// selama asisten membalas). Sinyal pendukung = kata status sementara di
// elemen aria-live/status (Thinking/Working/... + padanan Indonesianya),
// dan needs_auth kalau halaman sendiri melaporkan prompt otorisasi.
// Sengaja TIDAK memindai seluruh body.innerText tiap probe: kata "Working"
// bisa muncul di isi chat biasa dan bikin false positive.
function botStatusProbeScript() {
  return `(() => {
    try {
      if ((typeof window.__museHasPendingApproval === 'function' && window.__museHasPendingApproval()) ||
          (typeof window.__museFindAuthPrompt === 'function' && window.__museFindAuthPrompt())) {
        return 'needs_auth';
      }
      const inChrome = (el) => {
        let n = el;
        for (let d = 0; n && d < 6; d++, n = n.parentElement) {
          const t = (n.tagName || '').toLowerCase();
          if (t === 'nav' || t === 'aside' || t === 'header') return true;
        }
        return false;
      };
      const isShown = (el) => {
        try {
          if (!el || el.disabled) return false;
          const st = getComputedStyle(el);
          return st.display !== 'none' && st.visibility !== 'hidden';
        } catch (_) { return false; }
      };
      const stopBtn = Array.from(document.querySelectorAll(
        'button[aria-label*="Stop" i], button[aria-label*="Berhenti" i], ' +
        'button[aria-label*="\\u505c\\u6b62"], button[data-testid*="stop" i], [aria-busy="true"]'))
        .some((el) => isShown(el) && !inChrome(el));
      if (stopBtn) return 'working';
      // Fallback: tombol yang teks persisnya Stop / Berhenti.
      const textStop = Array.from(document.querySelectorAll('button'))
        .some((el) => {
          const t = (el.innerText || el.textContent || '').trim();
          return /^(stop|berhenti|stop generating|hentikan)$/i.test(t) && isShown(el) && !inChrome(el);
        });
      if (textStop) return 'working';
      // Kata status sementara — hanya di elemen live/status, bukan isi chat.
      const STATUS_WORDS_RE = /thinking|working|searching|researching|replying|retrieving|generating|loading|berpikir|bekerja|mencari|menjawab|memproses|menghasilkan|\\u601d\\u8003|\\u5de5\\u4f5c|\\u751f\\u6210|\\u6b63\\u5728\\u56de\\u590d|\\u68c0\\u7d22/i;
      const live = Array.from(document.querySelectorAll('[aria-live], [role="status"], [class*="status" i], [class*="thinking" i], [class*="generating" i]'));
      for (const el of live) {
        const t = (el.innerText || el.textContent || '');
        if (t && STATUS_WORDS_RE.test(t)) return 'working';
      }
      return 'idle';
    } catch (_) {
      return 'idle';
    }
  })()`;
}

// ---------- rAF watchdog (adaptasi backgroundRafInitJs) ----------
// View yang disembunyikan/di luar layar bisa bikin requestAnimationFrame
// stall di Chromium — React/DOM slot ikut macet. Override ini membalap
// rAF asli dengan timer 64 ms, dan saat dokumen hidden langsung pakai
// setTimeout 32 ms. Idempotent (guard __haeRafInstalled).
function rafWatchdogScript() {
  return `(() => {
    try {
      if (window.__haeRafInstalled) return { ok: true, already: true };
      window.__haeRafInstalled = true;
      const origRaf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null;
      const origCancel = window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : null;
      if (!origRaf) return { ok: true, already: false };
      let nextId = 1;
      const timers = new Map();
      const natives = new Map();
      window.requestAnimationFrame = (cb) => {
        if (typeof cb !== 'function') return 0;
        const id = nextId++;
        if (document.visibilityState === 'hidden') {
          const tid = setTimeout(() => { timers.delete(id); cb(performance.now()); }, 32);
          timers.set(id, tid);
          return id;
        }
        let fired = false;
        const run = (ts) => {
          if (fired) return;
          fired = true;
          const t = timers.get(id);
          if (t !== undefined) { clearTimeout(t); timers.delete(id); }
          const n = natives.get(id);
          if (n !== undefined) { natives.delete(id); if (origCancel) origCancel(n); }
          cb(ts);
        };
        const tid = setTimeout(() => run(performance.now()), 64);
        timers.set(id, tid);
        const nid = origRaf((ts) => run(ts));
        natives.set(id, nid);
        return id;
      };
      window.cancelAnimationFrame = (id) => {
        if (timers.has(id)) { clearTimeout(timers.get(id)); timers.delete(id); }
        if (natives.has(id)) {
          const nid = natives.get(id);
          natives.delete(id);
          if (origCancel) origCancel(nid);
        } else if (origCancel) {
          origCancel(id);
        }
      };
      return { ok: true, already: false };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  })()`;
}

// ---------- Resume reflow (adaptasi foregroundResumeReflowJs) ----------
// Saat slot kembali ke depan: paksa reflow + dispatch visibilitychange/
// focus/resize — cegah komposer/strip lampiran stuck collapse setelah
// lama di latar (WebKit/ResizeObserver).
function resumeReflowScript() {
  return `(() => {
    try {
      requestAnimationFrame(() => {
        try {
          void document.documentElement.offsetHeight;
          document.dispatchEvent(new Event('visibilitychange'));
          window.dispatchEvent(new Event('focus'));
          window.dispatchEvent(new Event('resize'));
        } catch (_) {}
      });
      return { ok: true };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  })()`;
}

// ---------- Normalisasi status (murni) ----------
// `sending` (HaeMuse sendiri yang kirim) selalu menang: probe DOM bisa
// kelewat sesaat sebelum tombol Stop sempat render.
function normalizeBotState(raw, sending = false) {
  if (sending) return 'working';
  if (raw === 'working' || raw === 'needs_auth') return raw;
  return 'idle';
}

// Notifikasi "selesai membalas" hanya untuk akun latar: working -> idle,
// dan akun itu BUKAN yang sedang dibuka.
function shouldNotifyWorkingDone(prev, next, isActive) {
  return prev === 'working' && next === 'idle' && !isActive;
}

// Health check view foreground: about:blank / kosong setelah sekian detik
// = load gagal -> reload otomatis (pola muse-switcher verifyForegroundHealth).
function shouldReloadBlankView({ url = '', bodyLen = 0, elapsedMs = 0, blankAfterMs = BLANK_VIEW_RELOAD_AFTER_MS } = {}) {
  if (elapsedMs < blankAfterMs) return false;
  const u = String(url || '');
  if (u === 'about:blank' || u === '') return true;
  return Number(bodyLen) < 20;
}

// ---------- Warm pool (adaptasi muse-switcher MAX_WARM_VIEWS + ldjx7) ----------
// HaeMuse default 4 (switcher maks 8, ldjx7 default 10): cukup untuk
// 2-3 akun Hafiz + cadangan, tanpa membebani RAM Electron.
function normalizeMaxWarmViews(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 4;
  return Math.max(1, Math.min(8, Math.round(n)));
}

// 0 = mati (jangan pernah reclaim otomatis). Selain itu menit idle
// sebelum view boleh ditidurkan — hanya kalau autoResleep ON.
// Default 15 (pola riset v0.4.3); undefined/null ikut default.
function normalizeIdleReclaimMins(v) {
  if (v === undefined || v === null || v === '') return 15;
  const n = Number(v);
  if (!Number.isFinite(n)) return 15;
  if (n <= 0) return 0;
  return Math.max(5, Math.min(120, Math.round(n)));
}

// Urutan evict LRU: yang paling lama tidak dipakai keluar duluan.
// TIDAK PERNAH evict akun aktif atau yang sedang bekerja.
function evictWarmPoolOrder({ ids = [], maxWarm = 4, activeId = null, workingIds = [], lastUsed = {} } = {}) {
  const max = normalizeMaxWarmViews(maxWarm);
  const working = new Set(workingIds || []);
  const list = (Array.isArray(ids) ? ids : []).filter((id) => id !== activeId && !working.has(id));
  const evictable = list.length;
  const total = (Array.isArray(ids) ? ids : []).length;
  const excess = Math.max(0, total - max);
  const count = Math.min(excess, evictable);
  if (count <= 0) return [];
  const stamp = (id) => {
    const v = lastUsed instanceof Map ? lastUsed.get(id) : lastUsed[id];
    return typeof v === 'number' && Number.isFinite(v) ? v : 0;
  };
  return list
    .slice()
    .sort((a, b) => stamp(a) - stamp(b))
    .slice(0, count);
}

module.exports = {
  BOT_STATUS_PROBE_INTERVAL_MS,
  BLANK_VIEW_RELOAD_AFTER_MS,
  botStatusProbeScript,
  rafWatchdogScript,
  resumeReflowScript,
  normalizeBotState,
  shouldNotifyWorkingDone,
  shouldReloadBlankView,
  normalizeMaxWarmViews,
  normalizeIdleReclaimMins,
  evictWarmPoolOrder,
};
