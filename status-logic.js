'use strict';
/*
 * HaeMuse — Logika status kerja + anti-stall + keep-alive slot (v0.4.4–v0.4.6).
 *
 * Pola diadopsi dari repo multi-Muse lain, DITULIS ULANG mengikuti gaya
 * kode HaeMuse (bukan copas mentah):
 * - muse-switcher, lucaisgrowing/muse-switcher (MIT):
 *   `lightBotStatusProbeJs` (probe tombol Stop tiap 5 dtk),
 *   `backgroundRafInitJs` (rAF watchdog anti-stall view tersembunyi),
 *   `foregroundResumeReflowJs` (reflow saat view kembali ke depan),
 *   `wakeGroupWebViewJs` (nudge focus/visibilitychange/pageshow + deteksi banner offline),
 *   `NSWorkspace.didWakeNotification` (pemulihan saat sistem bangun tidur),
 *   `handleNavigationError` (auto-retry saat load gagal).
 * - multi-agent-account-manager, ldjx7 (Apache-2.0):
 *   `BACKGROUND_RAF_INIT_JS` (rAF watchdog),
 *   `BackgroundThrottlingPolicy::Disabled` (matikan throttling sejak view dibuat),
 *   `Proxy(window.WebSocket)` (`session_manager.rs`, pantau kesehatan WebSocket slot),
 *   `wake_and_settle_group_webview` (nudge wake + deteksi connecting/offline),
 *   `POST /api/hatch/vm/wake` (`protocol_muse.rs`, bangunkan VM cloud Muse).
 * - muse2api (MusangAPI), czg86389-hub/muse2api (MIT):
 *   `renew_session_http` & `_keepalive_loop` (`engine.py`, `app.py` — perpanjang
 *   sesi berkala `GET /api/session` + `POST /api/hatch/vm/wake` tiap 10 menit
 *   agar cookie `hatch_vml`/`hatch_sess` terotasi dan VM cloud tidak tidur).
 * Atribusi lengkap: CREDITS.md.
 *
 * Semua fungsi di sini murni / string script in-page — bisa dites tanpa
 * Electron (node) maupun di VM Electron+Xvfb (scripts/test-status*.js).
 */

const BOT_STATUS_PROBE_INTERVAL_MS = 5000;
// View foreground yang masih kosong setelah jeda ini dianggap gagal load.
const BLANK_VIEW_RELOAD_AFTER_MS = 4500;
// Keep-alive sesi & VM cloud muse.ai tiap 10 menit (pola muse2api MIT).
const SESSION_KEEPALIVE_INTERVAL_MS = 10 * 60 * 1000;
// Jeda antar akun saat sapuan keep-alive (pola muse2api app.py:2949).
const SESSION_KEEPALIVE_STAGGER_MS = 500;
// WebSocket mati / banner offline: 15 dtk -> nudge lunak + wake VM; 45 dtk -> reload.
const WS_DEAD_NUDGE_AFTER_MS = 15000;
const WS_DEAD_RELOAD_AFTER_MS = 45000;
// Jeda settle jaringan setelah OS bangun tidur / layar dibuka sebelum pulihkan slot.
const WAKE_RECOVERY_DELAY_MS = 2500;

// Flag Chromium agar renderer & timer TIDAK PERNAH di-throttle saat aplikasi
// di background atau tertutup jendela lain (terutama Native Window Occlusion
// macOS + IntensiveWakeUpThrottling). Harus dipasang sebelum app.whenReady().
const CHROMIUM_ANTI_THROTTLE_SWITCHES = [
  ['disable-background-timer-throttling'],
  ['disable-renderer-backgrounding'],
  ['disable-backgrounding-occluded-windows'],
  ['disable-features', 'CalculateNativeWinOcclusion,IntensiveWakeUpThrottling'],
];

function applyAntiThrottleSwitches(appObj) {
  const applied = [];
  if (!appObj || !appObj.commandLine || typeof appObj.commandLine.appendSwitch !== 'function') {
    return applied;
  }
  for (const entry of CHROMIUM_ANTI_THROTTLE_SWITCHES) {
    try {
      if (entry.length > 1) appObj.commandLine.appendSwitch(entry[0], entry[1]);
      else appObj.commandLine.appendSwitch(entry[0]);
      applied.push(entry[0]);
    } catch (_) {}
  }
  return applied;
}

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

// ---------- Keep-alive in-page: visibility guard + WebSocket tracker ----------
// Mencegah SPA muse.ai memutus koneksi / pause heartbeat saat jendela macOS
// tertutup (occluded), minimize, pindah Space, atau di background:
//  1. Kunci document.hidden = false & document.visibilityState = 'visible'.
//  2. Redam event visibilitychange / webkitvisibilitychange / freeze / pagehide
//     di fase capture KECUALI bila sengaja dipicu HaeMuse (__haeAllowVisibilityEvent)
//     saat reflow / bangun dari tidur OS.
//  3. Bungkus window.WebSocket memakai Proxy non-intrusif (pola ldjx7
//     session_manager.rs + muse-switcher netHookInitJs) untuk melacak apakah
//     WebSocket halaman sempat terbuka lalu mati total di background.
// Idempotent (guard __haeKeepAliveInstalled). Dipasang di dom-ready & did-finish-load.
function slotKeepAliveInitScript() {
  return `(() => {
    try {
      if (window.__haeKeepAliveInstalled) return { ok: true, already: true };
      window.__haeKeepAliveInstalled = true;
      window.__haeAllowVisibilityEvent = false;

      // 1) Pastikan halaman selalu melihat dirinya 'visible' (anti-pause SPA).
      try {
        const defineVis = (target) => {
          if (!target) return;
          try {
            Object.defineProperty(target, 'hidden', { configurable: true, get: () => false });
          } catch (_) {}
          try {
            Object.defineProperty(target, 'visibilityState', { configurable: true, get: () => 'visible' });
          } catch (_) {}
          try {
            Object.defineProperty(target, 'webkitHidden', { configurable: true, get: () => false });
          } catch (_) {}
          try {
            Object.defineProperty(target, 'webkitVisibilityState', { configurable: true, get: () => 'visible' });
          } catch (_) {}
        };
        defineVis(document);
      } catch (_) {}

      const blockHiddenEvent = (ev) => {
        try {
          if (window.__haeAllowVisibilityEvent) return;
          if (ev && typeof ev.stopImmediatePropagation === 'function') {
            ev.stopImmediatePropagation();
          }
        } catch (_) {}
      };
      for (const evName of ['visibilitychange', 'webkitvisibilitychange', 'freeze']) {
        try { document.addEventListener(evName, blockHiddenEvent, true); } catch (_) {}
      }
      for (const evName of ['pagehide', 'freeze']) {
        try { window.addEventListener(evName, blockHiddenEvent, true); } catch (_) {}
      }

      // 2) Pantau kesehatan WebSocket tanpa mengubah frame/URL/protokol (pola ldjx7 Proxy).
      const wsState = window.__haeWsState || {
        openedCount: 0,
        openCount: 0,
        lastOpenAt: 0,
        lastMsgAt: 0,
        lastCloseAt: 0,
        lastCloseCode: 0,
      };
      window.__haeWsState = wsState;
      if (typeof window.WebSocket === 'function' && !window.__haeWsProxyInstalled) {
        window.__haeWsProxyInstalled = true;
        const OrigWS = window.WebSocket;
        window.WebSocket = new Proxy(OrigWS, {
          construct(target, args, newTarget) {
            const ws = Reflect.construct(target, args, newTarget);
            try {
              let trackedOpen = false;
              ws.addEventListener('open', () => {
                if (!trackedOpen) {
                  trackedOpen = true;
                  wsState.openedCount += 1;
                  wsState.openCount += 1;
                }
                wsState.lastOpenAt = Date.now();
              });
              ws.addEventListener('message', () => {
                wsState.lastMsgAt = Date.now();
              });
              ws.addEventListener('close', (ev) => {
                if (trackedOpen) {
                  trackedOpen = false;
                  wsState.openCount = Math.max(0, wsState.openCount - 1);
                }
                wsState.lastCloseAt = Date.now();
                wsState.lastCloseCode = Number((ev && ev.code) || 0);
              });
            } catch (_) {}
            return ws;
          },
        });
      }
      return { ok: true, already: false };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  })()`;
}

// ---------- Resume reflow (adaptasi foregroundResumeReflowJs) ----------
// Saat slot kembali ke depan: paksa reflow + dispatch visibilitychange/
// focus/resize — cegah komposer/strip lampiran stuck collapse setelah
// lama di latar (WebKit/ResizeObserver). Mengizinkan event melewati
// guard __haeAllowVisibilityEvent supaya SPA menerima sinyal wake.
function resumeReflowScript() {
  return `(() => {
    try {
      requestAnimationFrame(() => {
        try {
          void document.documentElement.offsetHeight;
          window.__haeAllowVisibilityEvent = true;
          try {
            document.dispatchEvent(new Event('visibilitychange'));
          } finally {
            window.__haeAllowVisibilityEvent = false;
          }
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

// ---------- Wake & settle nudge (adaptasi wakeGroupWebViewJs + wake_and_settle_group_webview) ----------
// Dipanggil saat OS bangun dari tidur (powerMonitor resume/unlock-screen),
// saat jendela dipulihkan, atau saat WebSocket/UI slot terdeteksi terputus:
// memicu event focus/visibilitychange/pageshow/online supaya klien WebSocket
// SPA langsung menyambung ulang tanpa perlu reload halaman penuh.
function wakeAndSettleScript() {
  return `(() => {
    try {
      window.__haeAllowVisibilityEvent = true;
      try {
        document.dispatchEvent(new Event('visibilitychange'));
      } finally {
        window.__haeAllowVisibilityEvent = false;
      }
      window.dispatchEvent(new Event('focus'));
      try {
        if (typeof PageTransitionEvent === 'function') {
          window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        } else {
          window.dispatchEvent(new Event('pageshow'));
        }
      } catch (_) {}
      window.dispatchEvent(new Event('online'));
      const txt = ((document.body && document.body.innerText) || '').slice(0, 900);
      const connecting = /(?:\\u6b63\\u5728\\u8fde\\u63a5|\\u8fde\\u63a5\\u4e2d|\\u6b63\\u5728\\u9884\\u70ed|\\u9884\\u70ed\\u4e2d|\\u79bb\\u7ebf|\\u91cd\\u8fde\\u4e2d|Connecting|Reconnecting|Warming up|Disconnected|Connection lost|Offline|Menghubungkan|Terputus)/i.test(txt);
      return { ok: true, connecting };
    } catch (e) {
      return { ok: false, connecting: false, error: String((e && e.message) || e) };
    }
  })()`;
}

// ---------- Keep-alive sesi + VM cloud muse.ai (adaptasi muse2api MIT + ldjx7 Apache-2.0) ----------
// Dijalankan di dalam slot muse.ai yang sedang bangun (same-origin + cookie jar
// + proxy partisi akun otomatis dipakai, dan header Set-Cookie rotasi
// hatch_vml / hatch_sess langsung tersimpan di Chromium):
//  1. GET /api/session -> perpanjang sesi & cek status VM cloud (assigned + vm_id).
//  2. POST /api/hatch/vm/wake -> jaga VM cloud tetap bangun (tidak tidur saat idle).
function museSessionKeepAliveScript() {
  return `(async () => {
    try {
      const r = await fetch('/api/session', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      });
      if (r.status === 401) {
        return { ok: false, statusCode: 401, authExpired: true, sessionStatus: '', vmId: '', vmState: '', wakeRequested: false };
      }
      if (!r.ok) {
        return { ok: false, statusCode: r.status || 0, authExpired: false, sessionStatus: '', vmId: '', vmState: '', wakeRequested: false };
      }
      let sj = null;
      try { sj = await r.json(); } catch (_) { sj = null; }
      if (!sj || typeof sj !== 'object') {
        return { ok: false, statusCode: r.status || 200, authExpired: false, sessionStatus: '', vmId: '', vmState: '', wakeRequested: false };
      }
      const sessionStatus = String(sj.status || '');
      const vmId = String(sj.vm_id || sj.vmId || '');
      const vmState = String(sj.vm_state || sj.vmState || '');
      let wakeRequested = false;
      if (sessionStatus === 'assigned' && vmId && vmState.toUpperCase() !== 'DISABLED') {
        try {
          const attemptId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
            ? crypto.randomUUID()
            : ('hae-' + Date.now() + '-' + Math.random().toString(16).slice(2));
          const rw = await fetch('/api/hatch/vm/wake', {
            method: 'POST',
            credentials: 'include',
            cache: 'no-store',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ vm_id: vmId, retry_count: 0, connect_attempt_id: attemptId }),
          });
          wakeRequested = !!(rw && rw.ok);
        } catch (_) {}
      }
      return {
        ok: sessionStatus === 'assigned',
        statusCode: r.status || 200,
        authExpired: false,
        sessionStatus,
        vmId,
        vmState,
        wakeRequested,
      };
    } catch (e) {
      return { ok: false, statusCode: 0, authExpired: false, sessionStatus: '', vmId: '', vmState: '', wakeRequested: false, error: String((e && e.message) || e) };
    }
  })()`;
}

// Keputusan murni: apakah akun ini perlu disapu keep-alive sesi+VM sekarang?
// HANYA untuk akun Muse yang SEDANG BANGUN (tidak pernah menyentuh akun yang
// ditidurkan manual!), tidak crash, tidak sedang loading, dan bukan halaman login.
function shouldRunSessionKeepAlive({
  provider = '',
  isLoaded = false,
  isCrashed = false,
  isLoading = false,
  url = '',
  lastKeepAliveAtMs = 0,
  nowMs = Date.now(),
  intervalMs = SESSION_KEEPALIVE_INTERVAL_MS,
  force = false,
} = {}) {
  if (provider !== 'muse') return false;
  if (!isLoaded || isCrashed || isLoading) return false;
  const u = String(url || '');
  if (isDeadSlotUrl(u)) return false;
  if (/\/(login|signin|sign-in|auth)\b|auth\.meta\.com/i.test(u)) return false;
  if (!force && lastKeepAliveAtMs && (nowMs - lastKeepAliveAtMs < intervalMs)) return false;
  return true;
}

// ---------- Penempatan view slot (v0.4.6 — Axiom mati kalau lama tidak dibuka) ----------
// Pure: view aktif di area konten, view lain di luar layar TAPI TETAP
// visible — TIDAK PERNAH hidden. Sebelumnya view idle di-setVisible(false)
// dan di macOS WebKit me-throttle view tersembunyi + SPA muse.ai
// menghentikan koneksi live-nya saat document.visibilityState = hidden.
function slotViewPlacement(shown, bounds) {
  if (shown) return { bounds: { ...bounds }, visible: true };
  return { bounds: { ...bounds, x: -10000 }, visible: true };
}

// URL yang menandakan halaman slot rusak / error page Chromium (bodyLen
// pada chrome-error:// bisa >100 karakter sehingga lolos cek bodyLen lama).
function isDeadSlotUrl(url) {
  const u = String(url || '').trim();
  if (!u || u === 'about:blank') return true;
  return /^(?:chrome-error|edge-error):|^about:neterror/i.test(u);
}

// ---------- Liveness slot (v0.4.6 — Axiom mati kalau lama tidak dibuka) ----------
// Probe 5 detik cuma membaca tombol Stop: halaman yang stall/blank tetap
// menjawab 'idle' dengan senang hati, jadi slot mati tidak pernah ketahuan.
// Skrip ini mengembalikan bukti hidup halaman (panjang body + URL + status
// WebSocket + deteksi banner offline/reconnecting) supaya probe bisa
// membedakan "diam" vs "mati / putus koneksi".
function slotAliveScript() {
  return `(() => {
    try {
      const body = (document.body && document.body.innerText) || '';
      const wsRaw = window.__haeWsState || null;
      const ws = wsRaw ? {
        openedCount: Number(wsRaw.openedCount || 0),
        openCount: Number(wsRaw.openCount || 0),
        lastOpenAt: Number(wsRaw.lastOpenAt || 0),
        lastMsgAt: Number(wsRaw.lastMsgAt || 0),
        lastCloseAt: Number(wsRaw.lastCloseAt || 0),
        lastCloseCode: Number(wsRaw.lastCloseCode || 0),
      } : null;
      let disconnectedUi = false;
      try {
        const DISCONN_RE = /(?:reconnecting|disconnected|connection lost|offline|connecting to|warming up|\\u6b63\\u5728\\u8fde\\u63a5|\\u91cd\\u8fde\\u4e2d|\\u5df2\\u79bb\\u7ebf|\\u8fde\\u63a5\\u5df2\\u65ad\\u5f00|terputus|menghubungkan ulang)/i;
        const nodes = document.querySelectorAll
          ? Array.from(document.querySelectorAll('[role="alert"], [role="status"], [aria-live], [class*="connect" i], [class*="offline" i], [class*="reconnect" i], [class*="banner" i], [class*="toast" i]'))
          : [];
        for (const el of nodes) {
          const t = ((el.innerText || el.textContent || '') + '').trim();
          if (t && t.length <= 140 && DISCONN_RE.test(t)) {
            let visible = true;
            try {
              if (typeof getComputedStyle === 'function') {
                const st = getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden') visible = false;
              }
            } catch (_) {}
            if (visible) { disconnectedUi = true; break; }
          }
        }
      } catch (_) {}
      return { alive: true, bodyLen: body.length, url: String(location.href || ''), ws, disconnectedUi };
    } catch (e) {
      return { alive: false, bodyLen: 0, url: '', ws: null, disconnectedUi: false };
    }
  })()`;
}

// Berapa kali probe boleh gagal berturut-turut sebelum slot dianggap mati
// dan di-reload otomatis (3 x 5 detik = ~15 detik tanpa respons).
const DEAD_SLOT_PROBE_FAILS = 3;
// View yang baru dibuat boleh kosong sebentar (SPA masih load) — hanya
// view yang umurnya sudah lewat ambang ini yang boleh di-reload karena blank.
const DEAD_SLOT_MIN_VIEW_AGE_MS = 30000;

// ---------- Pemulihan slot mati di background (v0.4.6 — auto online) ----------
// Laporan Hafiz 13 Des 11:31 WIB: SEMUA akun ke-OFF sendiri kalau lama tidak
// dipakai, APALAGI saat aplikasi di background. Penyebab di sisi app yang
// sudah diperbaiki sebelumnya (view idle hidden, probe buta terhadap halaman
// stall) belum mencakup DUA jalur ini:
//  (a) App Nap macOS: saat aplikasi di background, macOS men-suspend timer
//      main-process (probe 5 detik ikut mati) — dicegah powerSaveBlocker di
//      main.js, dan watchdog di bawah memaksa probe jalan lagi begitu timer
//      hidup kembali (mis. sehabis bangun tidur / App Nap sempat jalan).
//  (b) Renderer crash: view yang crash tidak pernah dibuat ulang oleh probe —
//      reload() di atas WebContents yang crash tidak bisa diandalkan, dan
//      tidak ada listener 'render-process-gone' sama sekali.
// Keputusan murni pemulihan slot mati (dipakai probeAllBotStatus di main.js):
//  - crashed + TIDAK sedang mengirim -> 'recreate' (buat ulang view total:
//    unload + createView, supaya interceptor kuota + rAF watchdog ikut
//    terpasang lagi). 'working' dari botState SENGAJA diabaikan kalau crashed:
//    botState itu turunan DOM yang sudah mati — kalau dipakai sebagai guard,
//    slot yang crash persis saat membalas tidak pernah pulih (deadlock:
//    probe melewati view crash, botState 'working' tidak pernah berubah).
//    Guard yang benar untuk crash hanyalah kiriman yang MASIH HIDUP
//    (slotSending/cuSending — set ini dibersihkan di finally sendToAccount /
//    runChatUtamaSlot, jadi 'wait' selalu berbatas).
//  - tidak crash + mati (probe gagal / blank) -> 'reload' (halaman biasa).
//  - sedang mengirim (sending) ATAU backoff < 60 dtk sejak pemulihan
//    terakhir -> 'wait' (jangan ganggu kiriman, jangan reload berulang).
const RECOVER_BACKOFF_MS = 60000;
function pickDeadSlotRecovery({ crashed = false, sending = false, lastRecoverAtMs = 0, nowMs = Date.now() } = {}) {
  if (sending) return 'wait';
  if (nowMs - lastRecoverAtMs < RECOVER_BACKOFF_MS) return 'wait';
  return crashed ? 'recreate' : 'reload';
}

// Keputusan bertahap saat WebSocket slot mati atau UI menampilkan banner
// offline/reconnecting terus-menerus:
//  - 15 dtk -> 'nudge' dulu (kirim event wake + /api/session + /api/hatch/vm/wake
//    tanpa membongkar DOM).
//  - 45 dtk -> 'reload' penuh (hormati backoff 60 dtk & jangan ganggu sending/working).
function pickConnectionRecovery({
  wsDeadMs = 0,
  disconnectedMs = 0,
  nudged = false,
  sending = false,
  working = false,
  lastRecoverAtMs = 0,
  nowMs = Date.now(),
} = {}) {
  if (sending || working) return 'none';
  const downMs = Math.max(Number(wsDeadMs) || 0, Number(disconnectedMs) || 0);
  if (downMs >= WS_DEAD_RELOAD_AFTER_MS) {
    return (nowMs - lastRecoverAtMs >= RECOVER_BACKOFF_MS) ? 'reload' : 'none';
  }
  if (downMs >= WS_DEAD_NUDGE_AFTER_MS && !nudged) {
    return 'nudge';
  }
  return 'none';
}

// Watchdog probe: kalau probe 5 detik tidak jalan lebih lama dari ambang ini
// (timer main-process ke-suspend App Nap / laptop tidur / event-loop stall),
// probe harus dipaksa jalan SEKALI sekarang — jangan tunggu tick berikutnya.
// Dipakai interval 30 detik di main.js; fungsi murni supaya bisa dites.
const PROBE_WATCHDOG_INTERVAL_MS = 30000;
const PROBE_WATCHDOG_STALL_MS = 30000;
function shouldForceProbeRun({ lastProbeAtMs = 0, nowMs = Date.now(), stallMs = PROBE_WATCHDOG_STALL_MS } = {}) {
  if (!lastProbeAtMs) return false;
  return nowMs - lastProbeAtMs > stallMs;
}

// Keputusan murni: apakah slot harus di-reload otomatis karena mati?
// failCount = gagal probe berturut-turut; bodyLen = panjang body saat ini;
// viewAgeMs = umur view sejak dibuat; url = URL saat ini (tangkap chrome-error://).
// Jangan pernah reload saat sending / working — itu diurus pemanggil, bukan fungsi ini.
function shouldAutoReloadDeadSlot({ failCount = 0, bodyLen = -1, viewAgeMs = 0, url = '', wsDeadMs = 0, disconnectedMs = 0 } = {}) {
  if (failCount >= DEAD_SLOT_PROBE_FAILS) return true;
  const u = String(url || '').trim();
  if (/^(?:chrome-error|edge-error):|^about:neterror/i.test(u) && viewAgeMs >= 5000) return true;
  if (viewAgeMs >= DEAD_SLOT_MIN_VIEW_AGE_MS && (u === 'about:blank' || (bodyLen >= 0 && bodyLen < 20))) return true;
  if (wsDeadMs >= WS_DEAD_RELOAD_AFTER_MS) return true;
  if (disconnectedMs >= WS_DEAD_RELOAD_AFTER_MS) return true;
  return false;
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

// Health check view foreground: about:blank / chrome-error / kosong setelah sekian detik
// = load gagal -> reload otomatis (pola muse-switcher verifyForegroundHealth).
function shouldReloadBlankView({ url = '', bodyLen = 0, elapsedMs = 0, blankAfterMs = BLANK_VIEW_RELOAD_AFTER_MS } = {}) {
  if (elapsedMs < blankAfterMs) return false;
  if (isDeadSlotUrl(url)) return true;
  return Number(bodyLen) < 20;
}

module.exports = {
  BOT_STATUS_PROBE_INTERVAL_MS,
  BLANK_VIEW_RELOAD_AFTER_MS,
  SESSION_KEEPALIVE_INTERVAL_MS,
  SESSION_KEEPALIVE_STAGGER_MS,
  WS_DEAD_NUDGE_AFTER_MS,
  WS_DEAD_RELOAD_AFTER_MS,
  WAKE_RECOVERY_DELAY_MS,
  CHROMIUM_ANTI_THROTTLE_SWITCHES,
  DEAD_SLOT_PROBE_FAILS,
  DEAD_SLOT_MIN_VIEW_AGE_MS,
  RECOVER_BACKOFF_MS,
  PROBE_WATCHDOG_INTERVAL_MS,
  PROBE_WATCHDOG_STALL_MS,
  applyAntiThrottleSwitches,
  pickDeadSlotRecovery,
  pickConnectionRecovery,
  shouldForceProbeRun,
  botStatusProbeScript,
  slotKeepAliveInitScript,
  slotAliveScript,
  slotViewPlacement,
  isDeadSlotUrl,
  shouldAutoReloadDeadSlot,
  rafWatchdogScript,
  resumeReflowScript,
  wakeAndSettleScript,
  museSessionKeepAliveScript,
  shouldRunSessionKeepAlive,
  normalizeBotState,
  shouldNotifyWorkingDone,
  shouldReloadBlankView,
};
