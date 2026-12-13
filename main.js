'use strict';
/*
 * HaeMuse — main process.
 *
 * Logic (own implementation, inspired by the multi-account manager pattern
 * popularised by ldjx7/multi-agent-account-manager, Apache-2.0):
 *  - Akun Web (Muse, Claude, Gemini): tiap slot adalah WebContentsView dengan
 *    session partition persisten ("persist:hae-<id>"), terisolasi penuh.
 *  - Akun API (OpenAI-compatible): chat via fetch streaming SSE, API key WAJIB
 *    disimpan terenkripsi di Keychain sistem (Electron safeStorage), tidak pernah
 *    plaintext di localStorage / hae-store.json. Mendukung folder proyek lokal +
 *    @mention file dengan batas 200KB dan penolakan file biner/rahasia.
 *  - Broadcast & Chat Utama: mendukung lintas provider (Akun Web + Akun API)
 *    dengan slot balasan dikunci urutan @mention (tidak reflow), Stop/Coba lagi
 *    per slot, dan kuota 3 keadaan (diketahui / basi / '?').
 */
const {
  app, BrowserWindow, WebContentsView, ipcMain, session, shell, safeStorage, dialog, Notification,
  powerSaveBlocker, powerMonitor,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const crypto = require('crypto');
const { pickReply, decideCompletion, baselineSignature } = require('./reply-logic');
const {
  WEB_PROVIDERS,
  todayKey,
  normalizeAccount,
  normalizeBaseUrl,
  buildApiEndpoint,
  classifyApiError,
  createSseParser,
  parseNonStreamResponse,
  isLocalBaseUrl,
  estimateTokens,
  calculateCost,
  listProjectFiles,
  resolveProjectFileMentions,
  buildApiMessages,
  buildWebPrompt,
  encryptBackup,
  decryptBackup,
} = require('./api-logic');
const {
  REASONING_EFFORTS,
  MOTION_LEVELS,
  normalizeAutoApprovePolicy,
  parseWebQuotaText,
  normalizeMonitor,
  recordActivity,
  computeMonitorSummary,
  normalizeHibernation,
  isSafeRestoreUrl,
  normalizePersona,
  buildPersonaSystemPrompt,
  computeNeedsYou,
  buildHandoffContext,
  computeNextRunAt,
  normalizeAutomation,
  isAutomationDue,
  checkAutomationSafety,
  normalizeQuotaDiag,
  buildQuotaDiag,
  summarizeQuotaDiag,
  pollScrapeForQuota,
  looksLikeUsagePage,
  looksLikeLoginPage,
  looksLikeUsageApiUrl,
  looksLikeRscOrServerAction,
  looksLikeUsageNetworkEvent,
  parseUsageJson,
  mapSubscriptionUsage,
  subscriptionDetailToQuota,
  quotaInterceptScript,
  scanEmbeddedQuotaScript,
  fetchSubscriptionActionDirect,
  openUsageDialogAndScrapeScript,
  shouldSkipHiddenView,
  HIDDEN_VIEW_EMPTY_FAIL_LIMIT,
  shouldRefreshQuotaOnUsageActivity,
} = require('./quota-logic');
// v0.4.4–v0.4.6: status kerja + anti-stall + keep-alive — pola muse-switcher (MIT),
// multi-agent-account-manager (ldjx7, Apache-2.0), & muse2api (MIT), ditulis ulang (status-logic.js).
const {
  BOT_STATUS_PROBE_INTERVAL_MS,
  BLANK_VIEW_RELOAD_AFTER_MS,
  SESSION_KEEPALIVE_INTERVAL_MS,
  SESSION_KEEPALIVE_STAGGER_MS,
  WAKE_RECOVERY_DELAY_MS,
  DEAD_SLOT_PROBE_FAILS,
  DEAD_SLOT_MIN_VIEW_AGE_MS,
  RECOVER_BACKOFF_MS,
  PROBE_WATCHDOG_INTERVAL_MS,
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
} = require('./status-logic');

// v0.4.6 auto online: pasang flag anti-throttle Chromium SEBELUM app.whenReady()
// agar Native Window Occlusion macOS & IntensiveWakeUpThrottling tidak pernah
// membekukan timer/WebSocket slot saat HaeMuse di background.
applyAntiThrottleSwitches(app);

const {
  THEME_IDS,
  AMBIENT_IDS,
  EDGE_IDS,
  MAX_SAVED_WALLPAPERS,
  normalizeThemeSettings,
  normalizeStudioOverride,
  normalizeWallpaper,
  detectWallpaperKindFromBuffer,
  getThemeBgColor,
} = require('./renderer/theme-logic');

const SIDEBAR_W = 292;
const TOPBAR_H = 60;
const CHAT_PREFIX = '[Chat Utama HaeMuse] ';
const REPLY_TIMEOUT_MS = 90000; // batas keras: tampilkan parsial, jangan menggantung
const POLL_SPEEDS = { cepat: 500, normal: 700, hemat: 1500 };
const themeBg = () => getThemeBgColor(store.settings);

let win = null;
let overlayOpen = false;
let chatUtamaOpen = false;
let dashboardOpen = false;
let activeId = null;

// Orca: hot-swap handoff sementara & guard automasi berjalan
const pendingHandoffs = new Map();     // targetAccountId -> handoffObj
const runningAutomations = new Set();  // automationId
let automationTimer = null;
let quotaLiveTimer = null;

/** @type {Map<string, Electron.WebContentsView>} */
const views = new Map();
// v0.4.6: umur view (sejak createView) + hitung gagal probe 5 detik
// berturut-turut — dipakai deteksi slot mati (auto-reload, lihat
// probeAllBotStatus + ensureView). Dihapus saat view di-unload.
const viewCreatedAt = new Map(); // accountId -> timestamp view dibuat
const probeFailCount = new Map(); // accountId -> gagal probe berturut-turut
const lastDeadReloadAt = new Map(); // accountId -> timestamp reload otomatis terakhir (backoff)
const lastSessionKeepAliveAt = new Map(); // accountId -> timestamp keep-alive /api/session + vm/wake terakhir
const slotDisconnectedSince = new Map(); // accountId -> sejak kapan WS mati / UI offline terdeteksi
const slotNudgedForOutage = new Set(); // accountId -> sudah dikirim wake nudge lunak untuk gangguan saat ini
/*
 * Slot yang sedang ditunggu balasannya (Chat Utama). Slot ini TIDAK boleh
 * di-setVisible(false): halaman tersembunyi bisa berhenti render sehingga
 * balasan tidak pernah muncul di DOM yang dibaca polling. Sebagai gantinya
 * slot digeser ke luar layar tapi tetap "visible" agar terus render.
 */
const renderingIds = new Set();
const slotReady = new Map();
const slotSending = new Set();
const cuSending = new Set(); // akun yang sedang bekerja lewat Chat Utama (API + Web)
let probeTimer = null;      // probe status kerja 5 detik (muse-switcher)
let probeWatchdogTimer = null; // watchdog probe 30 detik (v0.4.6 auto online)
let sessionKeepAliveTimer = null; // keep-alive sesi & VM cloud muse.ai tiap 10 menit (muse2api MIT)
let wakeRecoveryTimer = null; // debounce pemulihan slot setelah OS resume / unlock-screen
let lastProbeAt = 0;        // kapan probeAllBotStatus terakhir mulai jalan
let probeRunning = false;
let probeRunningSince = 0;
// v0.4.6 auto online (laporan Hafiz 13 Des 11:31 WIB — semua akun ke-OFF
// sendiri kalau lama tidak dipakai, apalagi saat app di background):
//  - appNapBlockerId: powerSaveBlocker 'prevent-app-suspension' — TANPA ini
//    macOS App Nap men-suspend timer main-process saat app di background,
//    jadi probe 5 detik / automasi / kuota ikut mati. View off-screen +
//    setBackgroundThrottling(false) saja TIDAK cukup (itu sisi renderer).
//  - crashedSlotIds: slot yang renderer-nya mati ('render-process-gone') —
//    probe membuat ulang view-nya, bukan sekadar reload (lihat
//    pickDeadSlotRecovery di status-logic.js).
let appNapBlockerId = null;
const crashedSlotIds = new Set();

// Kontrol Stop per slot Chat Utama & per chat 1-on-1 Akun API
const activeCuSlots = new Map();   // slotId -> { kind, abortController?, cancelled: boolean }
const activeApiChats = new Map();  // accountId -> { abortController, msgId }

// ---------- store ----------
const storePath = () => path.join(app.getPath('userData'), 'hae-store.json');
const secretsPath = () => path.join(app.getPath('userData'), 'hae-secrets.json');
let store = { accounts: [], settings: {}, apiChats: {} };
let secretsCache = { version: 1, keys: {} };

// ---------- Keychain / safeStorage untuk API key ----------
function loadSecretsFile() {
  try {
    const raw = JSON.parse(fs.readFileSync(secretsPath(), 'utf8'));
    if (raw && typeof raw === 'object' && raw.keys && typeof raw.keys === 'object') {
      secretsCache = { version: 1, keys: { ...raw.keys } };
      return;
    }
  } catch (_) {}
  secretsCache = { version: 1, keys: {} };
}

function writeSecretsFile() {
  const p = secretsPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(secretsCache, null, 2), { mode: 0o600 });
  try { fs.chmodSync(p, 0o600); } catch (_) {}
}

function saveApiKey(accountId, plainKey) {
  const k = String(plainKey || '').trim();
  if (!k) {
    if (secretsCache.keys[accountId]) {
      delete secretsCache.keys[accountId];
      writeSecretsFile();
    }
    return { ok: true, stored: false };
  }
  if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
    throw new Error('Keychain sistem (safeStorage) tidak tersedia; API key tidak disimpan dalam bentuk plain.');
  }
  const encBuf = safeStorage.encryptString(k);
  secretsCache.keys[accountId] = encBuf.toString('base64');
  writeSecretsFile();
  return { ok: true, stored: true };
}

function loadApiKey(accountId) {
  const b64 = secretsCache.keys && secretsCache.keys[accountId];
  if (!b64) return '';
  if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
    throw new Error('Keychain sistem (safeStorage) tidak tersedia untuk membaca API key.');
  }
  return safeStorage.decryptString(Buffer.from(b64, 'base64'));
}

function hasApiKey(accountId) {
  return !!(secretsCache.keys && secretsCache.keys[accountId]);
}

function deleteApiKey(accountId) {
  if (secretsCache.keys && secretsCache.keys[accountId]) {
    delete secretsCache.keys[accountId];
    writeSecretsFile();
  }
}

// ---------- Store normalization ----------
function enrichAccountV4(a) {
  const acc = normalizeAccount(a);
  acc.persona = normalizePersona(a && a.persona, acc.name);
  acc.hibernation = normalizeHibernation(a && a.hibernation);
  if (typeof (a && a.lastActiveAt) === 'number') acc.lastActiveAt = a.lastActiveAt;
  if (acc.kind === 'api') {
    acc.reasoningEffort = REASONING_EFFORTS.includes(a && a.reasoningEffort) ? a.reasoningEffort : 'off';
    if (a && typeof a.quotaBudgetUsd === 'number' && a.quotaBudgetUsd > 0) {
      acc.quotaBudgetUsd = a.quotaBudgetUsd;
    }
  } else if (a && a.quota && typeof a.quota === 'object') {
    if (typeof a.quota.fiveHourPct === 'number') acc.quota.fiveHourPct = a.quota.fiveHourPct;
    if (typeof a.quota.weeklyPct === 'number') acc.quota.weeklyPct = a.quota.weeklyPct;
    if (typeof a.quota.fiveHourReset === 'string') acc.quota.fiveHourReset = a.quota.fiveHourReset;
    if (typeof a.quota.weeklyReset === 'string') acc.quota.weeklyReset = a.quota.weeklyReset;
    if (typeof a.quota.resetAt === 'number') acc.quota.resetAt = a.quota.resetAt;
    // v0.4.3: quotaNote & token tambahan sempat hilang tiap restart karena
    // normalizeAccount membangun ulang quota hanya dengan 4 field — padahal
    // catatan jujur "kuota tidak terbaca..." justru harus bertahan.
    if (typeof a.quota.quotaNote === 'string') acc.quota.quotaNote = a.quota.quotaNote;
    if (typeof a.quota.additionalTokensText === 'string') acc.quota.additionalTokensText = a.quota.additionalTokensText;
    if (typeof a.quota.extraUsedPercent === 'number') acc.quota.extraUsedPercent = a.quota.extraUsedPercent;
    if (typeof a.quota.topupBalance === 'number') acc.quota.topupBalance = a.quota.topupBalance;
    if (typeof a.quota.topupTotal === 'number') acc.quota.topupTotal = a.quota.topupTotal;
  }
  // Diagnosa scrape terakhir (lihat quotaDiag) — dipertahankan apa adanya.
  if (a && a.quotaDiag && typeof a.quotaDiag === 'object') {
    acc.quotaDiag = normalizeQuotaDiag(a.quotaDiag);
  }
  return acc;
}

function normalizeStore() {
  if (!Array.isArray(store.accounts)) store.accounts = [];
  store.accounts = store.accounts.map((a) => enrichAccountV4(a));
  if (!store.settings || typeof store.settings !== 'object') store.settings = {};
  const s = Object.assign(store.settings, normalizeThemeSettings(store.settings));
  // Auto-repair wallpaper lama yang salah deteksi (misal video bernama .jpeg tersimpan sebagai image)
  const wpRepaired = repairStoredWallpapers(s);
  if (wpRepaired) {
    Object.assign(store.settings, normalizeThemeSettings(store.settings));
  }
  if (s.language !== 'en') s.language = 'id';
  if (!POLL_SPEEDS[s.pollSpeed]) s.pollSpeed = 'cepat';
  // Fitur auto-tidur slot sudah dihapus total: sekali slot dibangunkan,
  // slot tidak pernah tidur otomatis lagi (hanya lewat tombol Tidurkan
  // manual atau saat aplikasi ditutup). Bersihkan sisa setting lama.
  delete s.autoResleep;
  delete s.maxWarmViews;
  delete s.idleReclaimMins;
  delete s.warmPoolMigrated;
  if (typeof s.chatPrefix !== 'boolean') s.chatPrefix = true;
  if (typeof s.pixelCompanion !== 'boolean') s.pixelCompanion = true;
  if (typeof s.followModelAccent !== 'boolean') s.followModelAccent = true;
  if (!MOTION_LEVELS.includes(s.motionLevel)) s.motionLevel = 'standard';
  s.autoApprove = normalizeAutoApprovePolicy(s.autoApprove);
  store.monitor = normalizeMonitor(store.monitor);
  if (!Array.isArray(store.automations)) store.automations = [];
  store.automations = store.automations.map((item) => normalizeAutomation(item));
  if (!store.profile || typeof store.profile !== 'object') store.profile = {};
  if (typeof store.profile.name !== 'string') store.profile.name = '';
  if (typeof store.profile.avatar !== 'string') store.profile.avatar = '';
  if (!store.chatUtama || typeof store.chatUtama !== 'object') store.chatUtama = {};
  if (!Array.isArray(store.chatUtama.recipients)) store.chatUtama.recipients = [];
  if (!Array.isArray(store.chatUtama.transcript)) store.chatUtama.transcript = [];
  if (!store.apiChats || typeof store.apiChats !== 'object') store.apiChats = {};
  // Bersihkan slot running yang tertinggal dari sesi crash/tutup sebelumnya
  for (const entry of store.chatUtama.transcript) {
    if (entry && Array.isArray(entry.slots)) {
      for (const sl of entry.slots) {
        if (sl && sl.status === 'running') {
          sl.status = 'stopped';
          sl.error = sl.error || 'Terhenti saat aplikasi ditutup.';
        }
      }
    }
  }
  // botState 'working' yang tertinggal dari crash bukan status nyata.
  for (const a of store.accounts) {
    if (a && a.botState === 'working') a.botState = 'idle';
  }
  return wpRepaired;
}

function loadStore() {
  loadSecretsFile();
  const p = storePath();
  let hadFile = false;
  try {
    if (fs.existsSync(p)) {
      hadFile = true;
      store = JSON.parse(fs.readFileSync(p, 'utf8'));
    } else {
      store = { accounts: [], settings: {}, apiChats: {} };
    }
  } catch (err) {
    console.error('[store] gagal membaca hae-store.json, pakai default:', err.message);
    store = { accounts: [], settings: {}, apiChats: {} };
  }
  const repaired = normalizeStore();
  if (repaired && hadFile) {
    try { saveStore(); } catch (_) {}
  }
}

function saveStore() {
  const p = storePath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  // Pastikan tidak pernah ada apiKey plain di file store
  const safeAccounts = store.accounts.map((a) => {
    const copy = { ...a };
    delete copy.apiKey;
    return copy;
  });
  const payload = JSON.stringify({ ...store, accounts: safeAccounts }, null, 2);
  const tmp = `${p}.tmp`;
  try {
    fs.writeFileSync(tmp, payload);
    fs.renameSync(tmp, p);
  } catch (_) {
    fs.writeFileSync(p, payload);
  }
}

const findAccount = (id) => store.accounts.find((a) => a.id === id);
const providerInfo = (account) => WEB_PROVIDERS[account && account.provider] || WEB_PROVIDERS.muse;
const providerHomeUrl = (account) => providerInfo(account).url;

function recordApiUsage(account, inTok, outTok, costUsd) {
  if (!account || account.kind !== 'api') return;
  const tk = todayKey();
  if (!account.usage || account.usage.todayDate !== tk) {
    account.usage = {
      todayDate: tk,
      todayCostUsd: 0,
      todayInTokens: 0,
      todayOutTokens: 0,
      totalCostUsd: (account.usage && account.usage.totalCostUsd) || 0,
      totalInTokens: (account.usage && account.usage.totalInTokens) || 0,
      totalOutTokens: (account.usage && account.usage.totalOutTokens) || 0,
    };
  }
  const i = Math.max(0, Math.round(inTok || 0));
  const o = Math.max(0, Math.round(outTok || 0));
  const c = Math.max(0, Number(costUsd) || 0);
  account.usage.todayInTokens += i;
  account.usage.todayOutTokens += o;
  account.usage.todayCostUsd += c;
  account.usage.totalInTokens += i;
  account.usage.totalOutTokens += o;
  account.usage.totalCostUsd += c;
}

// ---------- slot views (Akun Web saja) ----------
function layoutViews() {
  if (!win) return;
  const [w, h] = win.getContentSize();
  const bounds = {
    x: SIDEBAR_W,
    y: TOPBAR_H,
    width: Math.max(0, w - SIDEBAR_W),
    height: Math.max(0, h - TOPBAR_H),
  };
  const activeAcc = findAccount(activeId);
  const activeIsWeb = !!(activeAcc && activeAcc.kind === 'web');
  for (const [id, view] of views) {
    const shown = activeIsWeb && id === activeId && !overlayOpen && !chatUtamaOpen && !dashboardOpen;
    // v0.4.6 (aturan no-auto-sleep Hafiz 13 Des 07:59 WIB): SEMUA view slot
    // web SELALU visible — yang tidak aktif digeser ke luar layar tapi tetap
    // render (slotViewPlacement, status-logic.js). Sebelumnya view idle
    // di-setVisible(false): halaman tersembunyi berhenti di-composite dan
    // (menurut muse-switcher/ldjx7, di macOS) WebKit me-throttle timer
    // React/DOM view yang hidden/occluded — itulah kenapa Axiom "mati"
    // kalau lama tidak dibuka, padahal view-nya tidak pernah di-unload
    // (bukti live 13 Des 11:07 WIB). Catatan jujur dari tes VM: di Linux,
    // setBackgroundThrottling(false) MENUTUPI efek hidden (visibilityState
    // tetap 'visible'), jadi VM tidak bisa membuktikan efek macOS-nya secara
    // langsung — tapi pola "background view tidak boleh hidden" adalah pola
    // yang sama dipakai muse-switcher/ldjx7, dan sebagai backstop, probe 5
    // detik + ensureView sekarang auto-reload slot yang terdeteksi mati
    // (lihat probeAllBotStatus + ensureView). setBackgroundThrottling(false)
    // + rAF watchdog saja tidak cukup karena halaman sendiri yang pause saat
    // hidden/occluded.
    const place = slotViewPlacement(shown, bounds);
    view.setBounds(place.bounds);
    view.setVisible(place.visible);
  }
}

function applyVisibility() {
  layoutViews();
}

async function createView(account) {
  if (!account || account.kind !== 'web') return null;
  const partition = `persist:hae-${account.id}`;
  const ses = session.fromPartition(partition);
  if (account.proxy && account.proxy.trim()) {
    try {
      await ses.setProxy({ proxyRules: account.proxy.trim() });
    } catch (e) {
      console.error('setProxy gagal:', e.message);
    }
  } else {
    try { await ses.setProxy({ mode: 'direct' }); } catch (_) {}
  }
  // v0.4.3 realtime: intersepsi respons subscription.usage di sesi slot
  // ini — kuota yang berubah di web langsung mengalir ke dashboard.
  installQuotaUsageInterceptor(account, ses);

  const view = new WebContentsView({
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // v0.4.6 auto online (pola ldjx7 BackgroundThrottlingPolicy::Disabled):
      // matikan background throttling sejak frame pertama sebelum halaman load.
      backgroundThrottling: false,
    },
  });
  view.setBackgroundColor(themeBg());
  // Jangan throttle renderer slot latar (tetap dipanggil untuk keamanan ganda)
  try { view.webContents.setBackgroundThrottling(false); } catch (_) {}
  // v0.4.6 auto online: renderer crash HARUS ketahuan — sebelumnya tidak ada
  // listener 'render-process-gone' sama sekali, jadi view crash cuma ketahuan
  // lewat probe gagal 3x lalu di-reload (tidak bisa diandalkan di atas
  // WebContents yang crash). Listener ini hanya menandai; yang membuat ulang
  // view adalah probe (pickDeadSlotRecovery) supaya kiriman yang sedang jalan
  // tidak diganggu dan ada backoff 60 detik.
  crashedSlotIds.delete(account.id);
  view.webContents.on('render-process-gone', (_e, details) => {
    if (views.get(account.id) !== view) return;
    console.error(`[slot-crash] ${account.id} render-process-gone: ${(details && details.reason) || '?'}`);
    crashedSlotIds.add(account.id);
  });
  // v0.4.6 auto online (pola muse-switcher handleNavigationError): bila load
  // main-frame gagal (jaringan putus sesaat / proxy hiccup), jangan biarkan
  // slot terdampar di chrome-error:// — coba muat ulang otomatis setelah jeda
  // singkat (hormati backoff 60 detik & jangan ganggu kiriman aktif).
  view.webContents.on('did-fail-load', (_e, errorCode, errorDesc, validatedURL, isMainFrame) => {
    if (views.get(account.id) !== view) return;
    if (isMainFrame === false || errorCode === -3) return; // abaikan subframe & ERR_ABORTED
    slotReady.set(account.id, false);
    console.warn(`[slot-load-fail] ${account.id} (${errorCode} ${errorDesc || ''}) url=${validatedURL || ''}`);
    const now = Date.now();
    const lastRec = lastDeadReloadAt.get(account.id) || 0;
    if (now - lastRec < RECOVER_BACKOFF_MS) return;
    setTimeout(() => {
      if (views.get(account.id) !== view) return;
      if (view.webContents.isDestroyed() || view.webContents.isCrashed()) return;
      if (slotSending.has(account.id) || cuSending.has(account.id)) return;
      const curUrl = (() => { try { return view.webContents.getURL() || ''; } catch (_) { return ''; } })();
      if (slotReady.get(account.id) && !isDeadSlotUrl(curUrl)) return;
      lastDeadReloadAt.set(account.id, Date.now());
      try {
        if (isDeadSlotUrl(curUrl)) {
          const fallbackUrl = isSafeRestoreUrl(account.hibernation && account.hibernation.lastUrl, account.provider)
            ? account.hibernation.lastUrl
            : providerHomeUrl(account);
          view.webContents.loadURL(fallbackUrl);
        } else {
          view.webContents.reload();
        }
        console.log(`[slot-load-fail] ${account.id} dimuat ulang otomatis`);
      } catch (_) {}
    }, 3000);
  });
  slotReady.set(account.id, false);
  view.webContents.on('did-start-loading', () => slotReady.set(account.id, false));
  // v0.4.4 + v0.4.6: pasang keep-alive visibility/WebSocket guard, rAF watchdog,
  // dan wrapper fetch/XHR SEDINI MUNGKIN (dom-ready, bukan menunggu 8 detik!)
  // supaya SPA muse.ai tidak pernah melihat state hidden atau terlewat kuota awal.
  view.webContents.on('dom-ready', () => {
    if (views.get(account.id) === view) {
      runInPage(view, slotKeepAliveInitScript(), 3000).catch(() => {});
      runInPage(view, rafWatchdogScript(), 3000).catch(() => {});
      injectAndScanSlotQuota(account, view).catch(() => {});
    }
  });
  view.webContents.on('did-finish-load', async () => {
    if (views.get(account.id) === view) {
      slotDisconnectedSince.delete(account.id);
      slotNudgedForOutage.delete(account.id);
      runInPage(view, slotKeepAliveInitScript(), 3000).catch(() => {});
      runInPage(view, rafWatchdogScript(), 3000).catch(() => {});
      await injectAndScanSlotQuota(account, view).catch(() => {});
    }
    const r = await runInPage(view, waitComposerScript(8000), 9000).catch(() => null);
    if (views.get(account.id) === view) {
      // Scan ulang sekali setelah SPA settle bila kuota masih belum masuk.
      if (account.provider !== 'gemini' && !(account.quota && typeof account.quota.pct === 'number')) {
        await injectAndScanSlotQuota(account, view).catch(() => {});
      }
      slotReady.set(account.id, !!(r && r.ok));
      await refreshWebMeta(account, view).catch(() => {});
      // Kalau intercept + scan dokumen belum memberi angka, jalankan pipeline
      // kuota (POST server action -> dialog-klik -> hidden view terakhir).
      if (account.provider !== 'gemini' && !(account.quota && typeof account.quota.pct === 'number')) {
        maybeRefreshWebQuotaViaUsagePage(account).catch(() => {});
      }
      pushState();
    }
  });
  win.contentView.addChildView(view);
  views.set(account.id, view);
  viewCreatedAt.set(account.id, Date.now());
  probeFailCount.set(account.id, 0);
  layoutViews();
  applyVisibility();

  const pInfo = providerInfo(account);
  const saveNavUrl = (_ev, url) => {
    if (isSafeRestoreUrl(url, account.provider)) {
      account.hibernation = normalizeHibernation(account.hibernation);
      if (account.hibernation.lastUrl !== url) {
        account.hibernation.lastUrl = url;
        saveStore();
      }
    }
  };
  view.webContents.on('did-navigate', saveNavUrl);
  view.webContents.on('did-navigate-in-page', saveNavUrl);

  view.webContents.setWindowOpenHandler(({ url }) => {
    if (pInfo.hostPattern && pInfo.hostPattern.test(url)) return { action: 'allow' };
    // Izinkan popup OAuth umum agar login Claude/Gemini/Muse tidak terputus
    if (/^https:\/\/(accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com|github\.com\/login)\//i.test(url)) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  account.hibernation = normalizeHibernation(account.hibernation);
  const restoreUrl = isSafeRestoreUrl(account.hibernation.lastUrl, account.provider)
    ? account.hibernation.lastUrl
    : pInfo.url;
  account.hibernation.restoredAt = Date.now();
  account.hibernation.hibernatedAt = null;
  saveStore();
  view.webContents.loadURL(restoreUrl);
  return view;
}

function waitForLoad(webContents, timeoutMs = 75000) {
  return new Promise((resolve) => {
    if (!webContents.isLoading()) return resolve(true);
    const timer = setTimeout(() => resolve(false), timeoutMs);
    webContents.once('did-finish-load', () => { clearTimeout(timer); resolve(true); });
    webContents.once('did-fail-load', () => { clearTimeout(timer); resolve(false); });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function publicState() {
  const tk = todayKey();
  let todayApiCostUsd = 0;
  let todayApiTokens = 0;
  for (const a of store.accounts) {
    if (a.kind === 'api' && a.usage && a.usage.todayDate === tk) {
      todayApiCostUsd += a.usage.todayCostUsd || 0;
      todayApiTokens += (a.usage.todayInTokens || 0) + (a.usage.todayOutTokens || 0);
    }
  }
  const publicAccounts = store.accounts.map((a) => {
    const ny = computeNeedsYou(a, store.automations);
    return {
      ...a,
      hasApiKey: a.kind === 'api' ? hasApiKey(a.id) : false,
      loaded: a.kind === 'web' ? views.has(a.id) : true,
      ready: a.kind === 'web' ? !!slotReady.get(a.id) : true,
      sending: slotSending.has(a.id) || activeApiChats.has(a.id) || cuSending.has(a.id),
      active: a.id === activeId && !chatUtamaOpen && !dashboardOpen,
      needsYou: ny.needsYou,
      needsYouReason: ny.reason,
    };
  });
  const monitorSummary = computeMonitorSummary(publicAccounts, store.monitor);
  const handoffs = {};
  for (const [accId, h] of pendingHandoffs.entries()) handoffs[accId] = h;
  return {
    accounts: publicAccounts,
    activeId,
    chatUtamaOpen,
    dashboardOpen,
    settings: store.settings,
    version: app.getVersion(),
    profile: store.profile,
    todayApiCostUsd,
    todayApiTokens,
    monitor: {
      ...monitorSummary,
      perAccount: store.monitor.perAccount || {},
    },
    automations: store.automations,
    pendingHandoffs: handoffs,
    chatUtama: {
      recipients: store.chatUtama.recipients,
      transcript: store.chatUtama.transcript.slice(-300),
    },
  };
}

let lastStateJson = '';
function pushState() {
  if (!win || win.isDestroyed()) return;
  const state = publicState();
  const json = JSON.stringify(state);
  if (json === lastStateJson) return;
  lastStateJson = json;
  win.webContents.send('state', state);
}

function unloadView(id, markHibernated = true) {
  const view = views.get(id);
  slotReady.delete(id);
  viewCreatedAt.delete(id);
  probeFailCount.delete(id);
  lastDeadReloadAt.delete(id);
  lastSessionKeepAliveAt.delete(id);
  slotDisconnectedSince.delete(id);
  slotNudgedForOutage.delete(id);
  crashedSlotIds.delete(id);
  if (!view) return;
  const acc = findAccount(id);
  if (acc && acc.kind === 'web') {
    acc.hibernation = normalizeHibernation(acc.hibernation);
    try {
      const curUrl = view.webContents.getURL();
      if (isSafeRestoreUrl(curUrl, acc.provider)) {
        acc.hibernation.lastUrl = curUrl;
      }
    } catch (_) {}
    if (markHibernated) acc.hibernation.hibernatedAt = Date.now();
    saveStore();
  }
  views.delete(id);
  try { win.contentView.removeChildView(view); } catch (_) {}
  try { view.webContents.close(); } catch (_) {}
}

/** Buat ulang TOTAL view slot yang mati (crash) — BUKAN reload.
 * reload() di atas WebContents yang crash tidak bisa diandalkan, dan view
 * baru memasang ulang quota interceptor + rAF watchdog + listener crash.
 * markHibernated=false: ini pemulihan otomatis, BUKAN tidur — akun TIDAK
 * boleh ditandai hibernated (aturan no-auto-sleep Hafiz 13 Des 07:59 WIB).
 * Dipakai probeAllBotStatus; ensureView punya jalurnya sendiri. */
async function recreateDeadSlot(account) {
  if (!account || account.kind !== 'web') return null;
  unloadView(account.id, false);
  const view = await createView(account);
  lastDeadReloadAt.set(account.id, Date.now());
  return view;
}

/** Ensure a slot view exists and its page finished loading (Web only). */
async function ensureView(account) {
  if (!account || account.kind !== 'web') return { view: null, wasLoaded: false, loaded: false };
  let view = views.get(account.id);
  if (view && view.webContents.isCrashed()) {
    unloadView(account.id, false);
    view = null;
  }
  const wasLoaded = !!view;
  if (!view) view = await createView(account);
  // v0.4.6: view yang sudah ada BELUM tentu hidup — waitForLoad langsung
  // lolos kalau load event sudah lewat sejak lama, padahal halaman bisa
  // stall/blank (Axiom mati kalau lama tidak dibuka, bukti 13 Des 11:07 WIB).
  // Cek hidup dulu; kalau mati, reload + tunggu load ulang supaya broadcast /
  // Chat Utama mengirim ke slot yang hidup, tanpa klik manual.
  if (wasLoaded && view) {
    const viewAgeMs = Date.now() - (viewCreatedAt.get(account.id) || Date.now());
    let alive = null;
    try {
      alive = await runInPage(view, slotAliveScript(), 3000);
    } catch (_) { alive = null; }
    const aliveUrl = (alive && typeof alive.url === 'string') ? alive.url : '';
    const dead = !alive || alive.ok === false || !alive.alive ||
      shouldAutoReloadDeadSlot({
        failCount: 0,
        bodyLen: typeof alive.bodyLen === 'number' ? alive.bodyLen : -1,
        viewAgeMs,
        url: aliveUrl,
      });
    if (dead) {
      let started = false;
      const startP = new Promise((resolve) => {
        const t = setTimeout(() => resolve(), 250);
        const onStart = () => { started = true; clearTimeout(t); resolve(); };
        try {
          view.webContents.once('did-start-loading', onStart);
          view.webContents.once('did-finish-load', onStart);
        } catch (_) { clearTimeout(t); resolve(); }
      });
      slotReady.set(account.id, false);
      probeFailCount.set(account.id, 0);
      slotDisconnectedSince.delete(account.id);
      slotNudgedForOutage.delete(account.id);
      lastDeadReloadAt.set(account.id, Date.now());
      try {
        if (isDeadSlotUrl(aliveUrl)) {
          const restoreUrl = isSafeRestoreUrl(account.hibernation && account.hibernation.lastUrl, account.provider)
            ? account.hibernation.lastUrl
            : providerHomeUrl(account);
          view.webContents.loadURL(restoreUrl);
        } else {
          view.webContents.reload();
        }
      } catch (_) {}
      await startP;
      const loaded = await waitForLoad(view.webContents);
      return { view, wasLoaded, loaded: loaded || started };
    }
  }
  const loaded = await waitForLoad(view.webContents);
  return { view, wasLoaded, loaded };
}

// ---------- in-page scripts ----------
const PAGE_HELPERS = `
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const visible = (el) => !!el && el.offsetParent !== null && !el.disabled;
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const clickables = () => [...document.querySelectorAll(
    'a, button, [role="button"], [role="link"], [role="listitem"], li')].filter(visible);
  const labelOf = (el) => norm(el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.textContent);
`;

/**
 * Baca status login + kuota web secara jujur per provider:
 * - Gemini Web: status saja (Bekerja/Diam), TANPA usage.
 * - Claude Web: persen usage mingguan + reset kalau terbaca di halaman, kalau tidak null ('?').
 * - Muse Web: persen usage kalau terbaca, kalau tidak null ('?').
 */
function scrapeWebMetaScript(provider) {
  return `(() => {
    ${PAGE_HELPERS}
    const PROV = ${JSON.stringify(provider || 'muse')};
    const url = String(location.href || '');
    const composer = document.querySelector(
      'textarea[placeholder], textarea, div.ProseMirror[contenteditable="true"], rich-textarea div[contenteditable="true"], div[contenteditable="true"][role="textbox"], div[contenteditable="true"], [role="textbox"]');
    const hasComposer = visible(composer);
    const loginPath = /\\/(login|signin|sign-in|auth|oauth|ServiceLogin)/i.test(url);
    const loginBtn = !hasComposer && clickables().some(e =>
      /^(log\\s*in|sign\\s*in|masuk|continue with google|lanjutkan dengan google)$/i.test(labelOf(e)));
    const needsLogin = !hasComposer && (loginPath || loginBtn);
    const generating = clickables().some(e =>
      /^(stop|berhenti|hentikan|stop response|stop generating)/i.test(labelOf(e)) && labelOf(e).length < 40);

    if (PROV === 'gemini') {
      return {
        ok: true, hasComposer, needsLogin, generating,
        pct: null, resetText: '', statusText: generating ? 'Bekerja' : 'Diam',
      };
    }

    // Kuota sering TIDAK ada di body chat — adanya di popover Usage / menu
    // akun / dialog (makanya refresh berkali-kali tetap '?' di v0.4.0).
    // Kumpulkan teks dari wadah-wadah itu juga, bukan cuma body.
    let bodySnippet = '';
    try {
      const parts = [norm((document.body && document.body.innerText) || '')];
      for (const el of document.querySelectorAll(
        '[role="dialog"], [role="menu"], [class*="usage" i], [class*="plan" i], [aria-label*="usage" i], [aria-label*="plan" i], [title*="usage" i]')) {
        const t = norm(el.innerText || '');
        if (t && t.length > 3 && parts.indexOf(t) === -1) parts.push(t);
      }
      bodySnippet = parts.join('\\n').slice(0, 16000);
    } catch (_) {}

    return {
      ok: true,
      hasComposer,
      needsLogin,
      generating,
      bodySnippet,
      statusText: generating ? 'Bekerja' : (hasComposer ? 'Diam' : ''),
    };
  })()`;
}

async function refreshWebMeta(account, view) {
  if (!account || account.kind !== 'web' || !view) return;
  const meta = await runInPage(view, scrapeWebMetaScript(account.provider), 3500).catch(() => null);
  if (!meta || !meta.ok) {
    // Scrape halaman gagal total (timeout / slot belum siap) — catat jujur
    // supaya dashboard tidak '?' bisu.
    if (account.provider !== 'gemini') {
      if (!account.quota) account.quota = { pct: null, seenAt: null, resetText: '', statusText: '' };
      const note = 'halaman slot belum terbaca — cek login / koneksi lalu segarkan lagi';
      if (account.quota.pct == null && account.quota.quotaNote !== note) {
        account.quota.quotaNote = note;
        account.quota.seenAt = Date.now();
        saveStore();
      }
    }
    return;
  }
  let changed = false;
  if (meta.needsLogin && account.loginState !== 'pending') {
    if (account.loginState !== 'needs-login') {
      account.loginState = 'needs-login';
      changed = true;
    }
  } else if (meta.hasComposer && account.loginState === 'needs-login') {
    account.loginState = 'ready';
    changed = true;
  }
  if (!account.quota) account.quota = { pct: null, seenAt: null, resetText: '', statusText: '' };
  if (account.provider !== 'gemini') {
    // Kalau slotnya sendiri sedang DI halaman Settings/Usage tapi angka
    // tetap tidak kebaca, itu info berbeda dari "halaman chat tidak punya
    // kuota" — catat begitu supaya diagnosa tidak menyesatkan.
    let slotOnUsagePage = false;
    try {
      const curUrl = view && view.webContents ? view.webContents.getURL() : '';
      slotOnUsagePage = looksLikeUsagePage(curUrl);
    } catch (_) {}
    const setNote = (note) => {
      if (account.quota.pct == null && account.quota.quotaNote !== note) {
        account.quota.quotaNote = note;
        account.quota.seenAt = Date.now();
        changed = true;
      }
    };
    if (meta.bodySnippet) {
      const parsed = parseWebQuotaText(meta.bodySnippet, account.provider);
      if (typeof parsed.pct === 'number') {
        const beforeSig = quotaSignature(account.quota);
        applyWebQuota(account, parsed);
        if (quotaSignature(account.quota) !== beforeSig) changed = true;
      } else {
        // Jujur kenapa '?' — jangan diam saja (bug v0.4.0: refresh berkali-kali
        // tetap tidak terdeteksi tanpa penjelasan apa pun).
        setNote(slotOnUsagePage
          ? 'halaman Usage terbuka tapi angkanya belum terbaca — coba segarkan lagi'
          : meta.hasComposer
            ? 'kuota tidak terbaca di halaman ini — buka menu Usage di web sekali'
            : 'kuota belum terbaca — buka slot akun ini sekali');
      }
    } else {
      // Halaman slot sama sekali tidak terbaca (belum load / Cloudflare /
      // belum login / tidak ada koneksi) — katakan begitu, jangan '?' bisu.
      setNote('halaman slot belum terbaca — cek login / koneksi lalu segarkan lagi');
    }
  }
  if (meta.statusText && account.quota.statusText !== meta.statusText) {
    account.quota.statusText = meta.statusText;
    changed = true;
  }
  if (changed) {
    saveStore();
    // Kuota berubah = dashboard & monitor harus ikut berubah langsung
    // (pushState di-dedupe berdasarkan isi, jadi panggilan ini murah).
    pushState();
  }
}

function waitComposerScript(timeoutMs = 6000) {
  return `(async () => {
    ${PAGE_HELPERS}
    const deadline = Date.now() + ${timeoutMs};
    while (Date.now() < deadline) {
      const el = document.querySelector(
        'textarea[placeholder], textarea, div.ProseMirror[contenteditable="true"], rich-textarea div[contenteditable="true"], div[contenteditable="true"][role="textbox"], div[contenteditable="true"], [role="textbox"]');
      if (visible(el)) return { ok: true };
      await sleep(200);
    }
    return { ok: false };
  })()`;
}

/** Click "+ sesi baru" or a named session in the web sidebar. */
function sessionScript(target) {
  return `(async () => {
    ${PAGE_HELPERS}
    const TARGET = ${JSON.stringify(target)};
    const NEW_RE = /(new chat|chat baru|obrolan baru|percakapan baru|sesi baru|new conversation|mulai chat|mulai obrolan|buat chat|buat obrolan|tambah chat|\\+\\s*baru|new message|pesan baru)/i;
    const findNew = () => {
      const els = clickables();
      let el = els.find(e => NEW_RE.test(labelOf(e)) && labelOf(e).length < 60);
      if (el) return el;
      el = els.find(e => {
        const href = e.getAttribute && (e.getAttribute('href') || '');
        return /\\/(new|chat\\/new|new-chat|app)([/?#]|$)/.test(href);
      });
      if (el) return el;
      const scopes = document.querySelectorAll('nav, aside, [role="navigation"]');
      for (const root of (scopes.length ? scopes : [document.body])) {
        for (const e of root.querySelectorAll('button, a, [role="button"]')) {
          if (!visible(e)) continue;
          const t = norm(e.innerText || e.textContent);
          const lab = labelOf(e);
          if ((t === '+' || t === '＋') || (/baru|new/i.test(lab) && lab.length < 40)) return e;
        }
      }
      return null;
    };
    const findNamed = () => {
      const want = norm(TARGET.title).toLowerCase();
      return clickables().find(e => {
        const t = norm(e.innerText || e.textContent).toLowerCase();
        return t && (t === want || t.startsWith(want.slice(0, 40)));
      });
    };
    const urlBefore = location.href;
    const deadline = Date.now() + 7000;
    while (Date.now() < deadline) {
      const el = TARGET === 'new' ? findNew() : findNamed();
      if (el) {
        el.scrollIntoView({ block: 'center' });
        await sleep(120);
        el.click();
        const switchDeadline = Date.now() + 4500;
        while (Date.now() < switchDeadline) {
          await sleep(200);
          const input = document.querySelector(
            'textarea, div.ProseMirror[contenteditable="true"], rich-textarea div[contenteditable="true"], div[contenteditable="true"], [role="textbox"]');
          const inputEmpty = input && !norm(input.value || input.innerText || '');
          if (location.href !== urlBefore || (input && visible(input) && inputEmpty)) {
            await sleep(250);
            return { ok: true, step: TARGET === 'new' ? 'sesi-baru' : 'sesi-dipilih' };
          }
        }
        return { ok: true, step: TARGET === 'new' ? 'sesi-baru' : 'sesi-dipilih',
          hint: 'Sesi diklik, perpindahan tidak terkonfirmasi.' };
      }
      await sleep(300);
    }
    return { ok: false, step: 'sesi-tidak-ketemu',
      hint: TARGET === 'new'
        ? 'Tombol sesi baru tidak ditemukan di halaman ini (mungkin belum login / tampilan berubah).'
        : 'Sesi "' + (TARGET && TARGET.title) + '" tidak ditemukan di sidebar.' };
  })()`;
}

function listSessionsScript() {
  return `(() => {
    ${PAGE_HELPERS}
    const UI_WORDS = /^(beranda|home|chat|obrolan|komunitas|community|panggilan|calls?|media|meta ai|selengkapnya|diarsipkan|archived|berbintang|starred|pengaturan|settings|profil|profile|baru|new|tambah|add|cari|search|undang|invite|telepon|call|kirim|send|lampirkan|attach|suara|voice|masuk|login|daftar|sign up|bantuan|help|umpan|feed|tugas|tasks?|jadwal|scheduled|notifikasi|notifications?)$/i;
    const seen = new Set();
    const titles = [];
    const scopes = document.querySelectorAll('nav, aside, [role="navigation"], [role="complementary"]');
    const roots = scopes.length ? [...scopes] : [document.body];
    for (const root of roots) {
      const els = root.querySelectorAll('a, button, [role="button"], [role="listitem"], li');
      for (const el of els) {
        if (!visible(el)) continue;
        if (el.querySelectorAll('a, button').length > 2) continue;
        const t = norm(el.innerText || el.textContent);
        if (!t || t.length < 3 || t.length > 90) continue;
        if (UI_WORDS.test(t)) continue;
        const key = t.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        titles.push(t);
        if (titles.length >= 15) return titles;
      }
    }
    return titles;
  })()`;
}

const CHAT_EXCLUDED_SEL = [
  'nav', 'aside', 'header', 'footer', 'form',
  '[role="navigation"]', '[role="complementary"]', '[role="banner"]',
  '[role="contentinfo"]', '[role="menu"]', '[role="menubar"]',
  '[role="tablist"]', '[role="dialog"]',
  '[class*="sidebar" i]', '[id*="sidebar" i]', '[data-testid*="sidebar" i]',
  '[class*="sidenav" i]', '[class*="drawer" i]',
  '[class*="session-list" i]', '[id*="session-list" i]', '[data-testid*="session-list" i]',
  '[class*="sessionlist" i]', '[class*="sessions-list" i]',
  '[class*="session-item" i]', '[data-testid*="session-item" i]',
  '[class*="chat-list" i]', '[id*="chat-list" i]', '[data-testid*="chat-list" i]',
  '[class*="chatlist" i]',
  '[class*="conversation-list" i]', '[id*="conversation-list" i]', '[data-testid*="conversation-list" i]',
  '[class*="thread-list" i]', '[data-testid*="thread-list" i]',
  '[class*="history-list" i]', '[class*="history-sidebar" i]', '[data-testid*="history-list" i]',
  '[class*="recent-list" i]', '[class*="recent-chats" i]', '[class*="recent-sessions" i]',
  '[aria-label*="sidebar" i]', '[aria-label*="riwayat sesi" i]',
  '[aria-label*="daftar sesi" i]', '[aria-label*="session list" i]',
  '[aria-label*="chat list" i]', '[aria-label*="daftar chat" i]',
  '[aria-label*="navigation" i]',
  '[class*="composer" i]', '[id*="composer" i]', '[data-testid*="composer" i]',
  '[class*="chat-input" i]', '[id*="chat-input" i]', '[data-testid*="chat-input" i]',
  '[class*="input-area" i]', '[class*="prompt-input" i]', '[class*="message-input" i]',
  'textarea', 'input', '[contenteditable="true"]', '[role="textbox"]',
].join(', ');

function installReplyObserverScript() {
  return `(() => {
    try {
      const EXCLUDED_SEL = ${JSON.stringify(CHAT_EXCLUDED_SEL)};
      if (window.__haeObserver) window.__haeObserver.disconnect();
      window.__haeMutAt = Date.now();
      let pending = false;
      window.__haeObserver = new MutationObserver((mutations) => {
        const inChat = !mutations || mutations.some((m) => {
          const n = m.target && m.target.nodeType === 1
            ? m.target : (m.target && m.target.parentElement);
          if (!n || !n.closest) return true;
          return !n.closest(EXCLUDED_SEL);
        });
        if (!inChat || pending) return;
        pending = true;
        setTimeout(() => { window.__haeMutAt = Date.now(); pending = false; }, 120);
      });
      window.__haeObserver.observe(document.body,
        { childList: true, subtree: true, characterData: true });
      return { ok: true };
    } catch (e) { return { ok: false }; }
  })()`;
}

function replySnapshotScript(relaxed = false) {
  return `(() => {
    ${PAGE_HELPERS}
    const RELAXED = ${JSON.stringify(!!relaxed)};
    // shown(): pengganti visible() (offsetParent) yang SALAH untuk DOM
    // React modern — offsetParent null bukan cuma untuk elemen tersembunyi,
    // tapi juga position:fixed & display:contents. Akibatnya di v0.4.0
    // semua blok pesan bisa terbuang dan 90 detik tidak ada yang
    // tertangkap (kasus 12 Des 2026 20:49 WIB). shown() hanya menolak
    // sub-pohon yang benar-benar display:none / visibility:hidden, jadi
    // slot yang digeser ke luar layar tapi tetap render tetap terbaca.
    const shown = (el) => {
      if (!el || !el.getAttribute) return false;
      let n = el;
      while (n && n !== document.body && n !== document.documentElement) {
        try {
          const cs = getComputedStyle(n);
          if (cs.display === 'none' || cs.visibility === 'hidden' ||
              cs.visibility === 'collapse') return false;
        } catch (_) {}
        n = n.parentElement;
      }
      return true;
    };
    const EXCLUDED_SEL = ${JSON.stringify(CHAT_EXCLUDED_SEL)};
    const generating = clickables().some(e =>
      /^(stop|berhenti|hentikan|stop response|stop generating)/i.test(labelOf(e)) && labelOf(e).length < 40);

    const findComposer = () => {
      const cSels = [
        'textarea[placeholder]', 'textarea',
        'div.ProseMirror[contenteditable="true"]',
        'rich-textarea div[contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]',
        'div[contenteditable="true"]', '[role="textbox"]',
      ];
      for (const s of cSels) {
        const el = document.querySelector(s);
        // shown(), BUKAN visible() (offsetParent) — hotfix 12 Des 21:00 WIB
        // hanya memperbaiki filter blok, tapi findComposer ini masih pakai
        // visible(): komposer position:fixed / display:contents tidak
        // ketemu -> pickChatRoot jatuh ke BODY -> snapshot kosong total.
        if (shown(el)) return el;
      }
      return null;
    };

    const composer = findComposer();
    const mainEl = document.querySelector('main, [role="main"]');

    // isInExcluded: JANGAN biarkan satu ancestor besar membunuh semua teks.
    // Bukti 12 Des 22:18 WIB (blok 0, ekor 0, root BODY): kalau seluruh
    // chat dibungkus <form> (umum di aplikasi chat — Enter untuk kirim),
    // SEMUA blok & SEMUA simpul teks "di dalam excluded" dan snapshot
    // kosong total. Aturan baru: (a) jalan maksimal 8 level ke atas;
    // (b) 'form' TIDAK PERNAH mengecualikan lewat ancestor — komposer
    // sudah dikecualikan lewat selector composer/textarea/input sendiri,
    // dan blok berisi textarea ditolak containsExcludedContainer.
    const EXCLUDED_ANCESTOR_OK = new Set(['FORM']);
    const isInExcluded = (el) => {
      let cur = el;
      let depth = 0;
      while (cur && cur !== chatRoot && cur !== document.body && cur !== document.documentElement && depth < 8) {
        if (cur.matches && cur.matches(EXCLUDED_SEL) && !EXCLUDED_ANCESTOR_OK.has(cur.tagName)) return true;
        cur = cur.parentElement;
        depth++;
      }
      return false;
    };

    const pickChatRoot = () => {
      if (composer) {
        const cRect = composer.getBoundingClientRect();
        let cur = composer.parentElement;
        while (cur && cur !== document.body && cur !== document.documentElement) {
          if (cur.matches && cur.matches('main, [role="main"]')) return cur;
          const r = cur.getBoundingClientRect();
          const parent = cur.parentElement;
          const tallEnough = r.height >= Math.min(300, window.innerHeight * 0.45) &&
            r.width >= 240 && (cRect.top - r.top) >= 120;
          if (tallEnough && parent && parent !== document.documentElement) {
            const hasSideSibling = [...parent.children].some((sib) => {
              if (sib === cur || !shown(sib)) return false;
              const sr = sib.getBoundingClientRect();
              if (sr.width < 120 || sr.height < Math.min(260, window.innerHeight * 0.4)) return false;
              return sr.right <= r.left + 12 || sr.left >= r.right - 12;
            });
            if (hasSideSibling) return cur;
          }
          cur = parent;
        }
      }
      if (mainEl && shown(mainEl)) return mainEl;
      // Fallback baru (12 Des 22:18 WIB): kontainer terpadat teks.
      // muse.ai tidak selalu pakai <main> dan komposer bisa tidak ketemu —
      // tanpa ini root jatuh ke BODY dan, kalau chat dibungkus <form>,
      // isInExcluded membuang segalanya. Pilih div/section/article
      // terlihat dengan teks terbanyak yang BUKAN sidebar/daftar sesi.
      let best = null, bestLen = 0;
      for (const el of document.querySelectorAll('div, section, article, main')) {
        if (!shown(el)) continue;
        // Jangan pakai isInExcluded di sini: ia membaca chatRoot yang
        // sedang dicari (TDZ). Cek langsung: elemen sendiri bukan
        // sidebar/nav, dan tidak di dalam nav/aside.
        if (el.matches && el.matches(EXCLUDED_SEL)) continue;
        if (el.closest && el.closest('nav, aside, [role="navigation"], [role="complementary"]')) continue;
        if (el.querySelector('textarea, [contenteditable="true"], [role="textbox"]')) continue;
        const t = norm(el.innerText || el.textContent);
        if (t.length > bestLen && t.length >= 20) { best = el; bestLen = t.length; }
      }
      if (best) return best;
      return document.body;
    };

    const chatRoot = pickChatRoot();

    const containsExcludedContainer = (el) => !!(el && el.querySelector &&
      el.querySelector('nav, aside, [role="navigation"], [role="complementary"], textarea, [contenteditable="true"], [role="textbox"]'));

    const isInteractiveItem = (el) => {
      if (!el || !el.matches) return false;
      if (el.matches('a, button, [role="link"], [role="button"], [role="menuitem"], [role="tab"]')) {
        return true;
      }
      if (el.closest('a, button, [role="link"], [role="button"], [role="menuitem"], [role="tab"]')) {
        return true;
      }
      if (el.tagName === 'LI' || el.getAttribute('role') === 'listitem') {
        const fullLen = norm(el.innerText || el.textContent).length;
        const interactive = el.querySelector('a, button, [role="link"], [role="button"]');
        if (interactive && fullLen > 0 && fullLen < 120) {
          const iLen = norm(interactive.innerText || interactive.textContent).length;
          if (iLen >= fullLen * 0.65) return true;
        }
      }
      return false;
    };

    const isLinkListContainer = (el) => {
      if (!el || !el.querySelectorAll) return false;
      const items = [...el.querySelectorAll('a[href], button, [role="link"], [role="menuitem"]')]
        .filter(visible);
      if (items.length < 4) return false;
      const fullLen = norm(el.innerText || el.textContent).length;
      if (!fullLen) return false;
      let linkChars = 0;
      let shortCount = 0;
      for (const it of items) {
        const l = norm(it.innerText || it.textContent).length;
        linkChars += l;
        if (l >= 2 && l <= 90) shortCount++;
      }
      return shortCount >= 4 && (linkChars / fullLen) >= 0.6;
    };

    // Mode longgar (tangga darurat): isInExcluded JUGA dilewati. Bukti
    // 12 Des 22:18 WIB — kalau pembunuh snapshot adalah isInExcluded
    // sendiri (mis. chat dibungkus <form>), mode longgar lama yang tetap
    // memakai isInExcluded tidak mengubah apa-apa.
    const isAllowedBlockEl = (el) => shown(el) && (RELAXED || !isInExcluded(el)) &&
      (RELAXED || (!containsExcludedContainer(el) && !isInteractiveItem(el) && !isLinkListContainer(el)));

    const cleanBlockText = (s) => String(s || '')
      .replace(/\\r\\n?/g, '\\n')
      .split('\\n')
      .map((line) => line.replace(/[ \\t\\f\\v]+/g, ' ').trim())
      .filter(Boolean)
      .join('\\n');

    const roleOf = (el, t) => {
      if (/^(anda|you|kamu)\\s*:/i.test(t)) return 'user';
      let node = el;
      for (let i = 0; i < 5 && node && node !== chatRoot; i++, node = node.parentElement) {
        // v0.4.4-dev (muse-switcher site-adapters): atribut kanonik React
        // data-message-author-role="assistant"|"user" — paling bisa dipercaya,
        // dicek dulu sebelum heuristik class/data-testid.
        if (node.getAttribute) {
          const authorRole = (node.getAttribute('data-message-author-role') || '').toLowerCase();
          if (authorRole === 'assistant' || authorRole === 'user') return authorRole;
        }
        const tag = ((node.getAttribute && (node.getAttribute('data-role') ||
          node.getAttribute('data-testid') || '')) + ' ' +
          (typeof node.className === 'string' ? node.className : '') + ' ' +
          (node.tagName || '')).toLowerCase();
        if (/(^|[\\s_-])(user|human|me|sender|user-query)([\\s_-]|$)/.test(tag)) return 'user';
        if (/(assistant|muse|claude|model-response|bot|ai-response|response-content)/.test(tag)) return 'assistant';
      }
      return 'unknown';
    };

    const sels = [
      '[data-message-author-role]', '[data-testid*="message" i]', '[class*="message" i]',
      'model-response', 'message-content',
      'article', '.markdown', '[class*="markdown" i]', '[class*="prose" i]',
      '.font-claude-message', '[class*="font-claude" i]',
    ];
    const seenEls = new Set();
    let els = [];
    for (const sel of sels) {
      for (const el of chatRoot.querySelectorAll(sel)) {
        if (seenEls.has(el) || !isAllowedBlockEl(el)) continue;
        seenEls.add(el);
        els.push(el);
      }
    }
    els = els.filter(el => !els.some(other => other !== el && el.contains(other)));
    let blocks = [];
    for (const el of els) {
      const t = cleanBlockText(el.innerText || el.textContent);
      if (norm(t).length >= 2) blocks.push({ t, role: roleOf(el, norm(t)), area: 'chat' });
    }
    if (blocks.length < 2) {
      let extraEls = [...chatRoot.querySelectorAll('p, li, pre')].filter(isAllowedBlockEl);
      extraEls = extraEls.filter(el => !extraEls.some(other => other !== el && el.contains(other)));
      const extra = [];
      for (const el of extraEls) {
        const t = cleanBlockText(el.innerText || el.textContent);
        if (norm(t).length >= 2) extra.push({ t, role: roleOf(el, norm(t)), area: 'chat' });
      }
      if (extra.length > blocks.length) blocks = extra;
    }
    // Cadangan daun (kasus 12 Des 2026 20:49 WIB): kalau selector pesan
    // tidak mengenali struktur DOM Muse sama sekali, ambil elemen daun
    // berteks (tanpa anak berelemen-teks) apa pun kelasnya.
    if (blocks.length < 2) {
      const leafEls = [...chatRoot.querySelectorAll('div, p, li, span, section, article')]
        .filter((el) => shown(el) && (RELAXED || !isInExcluded(el)) &&
          (RELAXED || (!containsExcludedContainer(el) && !isInteractiveItem(el) && !isLinkListContainer(el))) &&
          (el.children.length === 0 ||
            [...el.children].every((c) => norm(c.innerText || c.textContent).length < 2)));
      const leaf = leafEls.filter(el => !leafEls.some(other => other !== el && el.contains(other)));
      const leafBlocks = [];
      for (const el of leaf) {
        const t = cleanBlockText(el.innerText || el.textContent);
        if (norm(t).length >= 2) leafBlocks.push({ t, role: roleOf(el, norm(t)), area: 'chat' });
      }
      if (leafBlocks.length > blocks.length) blocks = leafBlocks;
    }

    const extractCleanTail = (root) => {
      const parts = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const parent = node.parentElement;
        if (!parent || (parent !== document.body && !shown(parent))) continue;
        const tag = parent.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'SVG') continue;
        if (isInExcluded(parent)) continue;
        const txt = (node.nodeValue || '').trim();
        if (txt) parts.push(txt);
      }
      return parts.join(' ').replace(/\\s+/g, ' ').trim().slice(-24000);
    };

    const tail = extractCleanTail(chatRoot);
    // Jalan terakhir (12 Des 22:18 WIB): kalau ekor bersih kosong padahal
    // halaman punya teks, jangan kembalikan '' — jalur C pickReply jadi
    // buta total. Pakai innerText body apa adanya (diag: tailFallback).
    let tailFallback = false;
    let effTail = tail;
    if (!effTail) {
      const bodyText = norm((document.body && document.body.innerText) || '');
      if (bodyText.length >= 20) { effTail = bodyText.slice(-24000); tailFallback = true; }
    }
    const diag = {
      root: (chatRoot.tagName || '?') + '.' + String(chatRoot.className || '').split(' ')[0],
      nBlocks: blocks.length,
      tailLen: effTail.length,
      relaxed: RELAXED,
      tailFallback,
      composerFound: !!composer,
    };
    return {
      generating,
      blocks: blocks.slice(-30),
      tail: effTail,
      mutAt: window.__haeMutAt || 0,
      diag,
    };
  })()`;
}

function broadcastScript(message) {
  return `(async () => {
    const MSG = ${JSON.stringify(message)};
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const visible = (el) => !!el && el.offsetParent !== null && !el.disabled;
    const inputSelectors = [
      'textarea[placeholder]',
      'textarea',
      'div.ProseMirror[contenteditable="true"]',
      'rich-textarea div[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      '[role="textbox"]'
    ];
    let input = null;
    for (let attempt = 0; attempt < 40 && !input; attempt++) {
      for (const sel of inputSelectors) {
        const el = document.querySelector(sel);
        if (visible(el)) { input = el; break; }
      }
      if (!input) await sleep(250);
    }
    if (!input) return { ok: false, step: 'input-tidak-ketemu',
      hint: 'Kotak chat tidak ditemukan — mungkin belum login di akun ini.' };

    input.focus();
    await sleep(60);
    if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
      const proto = input.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(input, MSG);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, MSG);
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: MSG }));
    }
    await sleep(140);

    const btnSelectors = [
      'button[type="submit"]',
      'button[aria-label*="Send" i]',
      'button[aria-label*="Kirim" i]',
      'button[data-testid*="send" i]',
      'button.send-button',
    ];
    let btn = null;
    for (let attempt = 0; attempt < 20 && !btn; attempt++) {
      for (const sel of btnSelectors) {
        const el = document.querySelector(sel);
        if (visible(el)) { btn = el; break; }
      }
      if (!btn) await sleep(100);
    }
    const norm = (t) => (t || '').replace(/\\s+/g, ' ').trim();
    const snippet = norm(MSG).slice(0, 60);
    const countInMain = () => {
      const main = document.querySelector('main') || document.body;
      const text = norm(main.innerText || main.textContent);
      return snippet ? text.split(snippet).length - 1 : 0;
    };
    const before = countInMain();
    const composerText = () => norm(input.value || input.innerText || '');
    const pressEnter = () => {
      for (const type of ['keydown', 'keypress', 'keyup']) {
        input.dispatchEvent(new KeyboardEvent(type, {
          key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
        }));
      }
    };
    let step = 'enter';
    if (btn) { btn.click(); step = 'tombol-kirim'; } else pressEnter();

    for (let attempt = 0; attempt < 28; attempt++) {
      await sleep(250);
      const appeared = countInMain() > before;
      const generating = [...document.querySelectorAll('button, [role="button"]')]
        .some(e => /^(stop|berhenti|hentikan|stop response|stop generating)/i.test(
          norm(e.getAttribute('aria-label') || e.innerText || '')));
      if (appeared || (!composerText() && generating)) {
        return { ok: true, step, verified: true };
      }
      if (attempt === 10 && composerText()) {
        input.focus();
        const b2 = btnSelectors.map(sel => document.querySelector(sel)).find(visible);
        if (b2) b2.click(); else pressEnter();
      }
    }
    const stillThere = !!composerText();
    return { ok: false, step: 'tidak-terkirim', composerHasMsg: stillThere,
      hint: stillThere
        ? 'Pesan masih tertahan di kotak chat — kirim tidak terkonfirmasi.'
        : 'Kotak chat kosong tapi pesan tidak terlihat terkirim — cek slot akun ini.' };
  })()`;
}

function stopWebGenerationScript() {
  return `(() => {
    ${PAGE_HELPERS}
    const stopBtn = clickables().find(e =>
      /^(stop|berhenti|hentikan|stop response|stop generating)/i.test(labelOf(e)) && labelOf(e).length < 40);
    if (stopBtn) { stopBtn.click(); return { ok: true }; }
    return { ok: false };
  })()`;
}

function withTimeout(promise, ms, fallback) {
  return Promise.race([
    promise,
    sleep(ms).then(() => fallback),
  ]);
}

async function runInPage(view, script, timeoutMs = 20000) {
  try {
    return await withTimeout(
      view.webContents.executeJavaScript(script, true),
      timeoutMs,
      { ok: false, step: 'timeout', hint: 'Halaman tidak merespons (timeout).' });
  } catch (e) {
    return { ok: false, step: 'inject-error', hint: String(e.message || e) };
  }
}

async function sendToAccount(account, message, opts = {}) {
  const stage = (st) => { try { opts.onStage && opts.onStage(st); } catch (_) {} };
  stage('memuat');
  slotSending.add(account.id);
  const wasRendering = renderingIds.has(account.id);
  renderingIds.add(account.id);
  let wasLoaded = views.has(account.id);
  const finish = (r) => {
    slotSending.delete(account.id);
    if (!wasRendering) renderingIds.delete(account.id);
    applyVisibility();
    pushState();
    return { id: account.id, wasLoaded, ...r };
  };
  try {
    const ensured = await ensureView(account);
    wasLoaded = ensured.wasLoaded;
    const { view, loaded } = ensured;
    applyVisibility();
    pushState();
    if (!loaded) {
      return finish({ ok: false, step: 'timeout-load',
        hint: 'Halaman tidak selesai dimuat (jaringan?).' });
    }
    let composer = await runInPage(view, waitComposerScript(15000), 17000);
    if (!composer || !composer.ok) {
      try { view.webContents.reload(); } catch (_) {}
      await waitForLoad(view.webContents, 45000);
      composer = await runInPage(view, waitComposerScript(15000), 17000);
    }
    slotReady.set(account.id, !!(composer && composer.ok));
    pushState();
    if (!composer || !composer.ok) {
      account.loginState = 'needs-login';
      saveStore();
      return finish({ ok: false, step: 'input-tidak-ketemu',
        hint: 'Kotak chat tidak ditemukan — mungkin perlu login ulang di akun ini.' });
    }

    let sessionNote = null;
    if (opts.session && opts.session !== 'active') {
      stage('memilih-sesi');
      const s = await runInPage(view, sessionScript(opts.session), 15000);
      if (!s || !s.ok) return finish(s || { ok: false, step: 'sesi-gagal' });
      sessionNote = s.step;
      await runInPage(view, waitComposerScript(8000), 9000);
    }

    stage('mengirim');
    let result = await runInPage(view, broadcastScript(message), 30000);
    if (result && !result.ok && result.composerHasMsg) {
      await sleep(600);
      result = await runInPage(view, broadcastScript(message), 30000);
    }
    return finish({ ...(sessionNote ? { session: sessionNote } : {}), ...result });
  } catch (e) {
    return finish({ ok: false, step: 'error', hint: String(e.message || e) });
  }
}

// ---------- OpenAI-compatible API streaming ----------
async function testApiConnection({ baseUrl, apiKey, accountId }) {
  const cleanUrl = normalizeBaseUrl(baseUrl);
  if (!cleanUrl) {
    return { ok: false, code: 'empty-url', message: 'Base URL masih kosong.' };
  }
  let key = String(apiKey || '').trim();
  if (!key && accountId) {
    try { key = loadApiKey(accountId); } catch (_) {}
  }
  if (!key && !isLocalBaseUrl(cleanUrl)) {
    return { ok: false, code: 'empty-key', message: 'API key masih kosong. Tempel key-nya dulu.' };
  }
  const endpoint = buildApiEndpoint(cleanUrl, '/models');
  const headers = { Accept: 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  const t0 = Date.now();
  try {
    const res = await fetch(endpoint, { method: 'GET', headers, signal: controller.signal });
    const ms = Date.now() - t0;
    const bodyText = await res.text();
    if (!res.ok) {
      const classified = classifyApiError(null, res.status, bodyText);
      return { ok: false, ms, ...classified };
    }
    let models = [];
    try {
      const json = JSON.parse(bodyText);
      const arr = Array.isArray(json.data) ? json.data : (Array.isArray(json.models) ? json.models : []);
      models = arr
        .map((m) => (typeof m === 'string' ? m : (m && (m.id || m.name)) || ''))
        .filter(Boolean)
        .slice(0, 120);
    } catch (_) {}
    return {
      ok: true,
      ms,
      models,
      message: `OK · ${ms}ms · ${models.length} model ditemukan`,
    };
  } catch (err) {
    const classified = classifyApiError(err, 0, '');
    return { ok: false, ms: Date.now() - t0, ...classified };
  } finally {
    clearTimeout(timer);
  }
}

async function streamApiCompletion({ account, messages, signal, onProgress }) {
  const cleanUrl = normalizeBaseUrl(account.baseUrl);
  if (!cleanUrl) throw new Error('Base URL API belum disetel.');
  const model = (account.model || '').trim();
  if (!model) throw new Error('Nama model API belum disetel.');
  const key = loadApiKey(account.id);
  if (!key && !isLocalBaseUrl(cleanUrl)) {
    throw new Error('API key tidak ditemukan di Keychain. Edit akun ini dan simpan ulang key-nya.');
  }

  const endpoint = buildApiEndpoint(cleanUrl, '/chat/completions');
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream, application/json',
  };
  if (key) headers.Authorization = `Bearer ${key}`;

  const finalMessages = [...(messages || [])];
  const sysPrompt = buildPersonaSystemPrompt(account.persona);
  if (sysPrompt && !(finalMessages[0] && finalMessages[0].role === 'system')) {
    finalMessages.unshift({ role: 'system', content: sysPrompt });
  }
  const effort = REASONING_EFFORTS.includes(account.reasoningEffort) ? account.reasoningEffort : 'off';

  const doFetch = (includeUsageOpt, includeEffortOpt) => {
    const payload = {
      model,
      messages: finalMessages,
      stream: true,
      ...(includeUsageOpt ? { stream_options: { include_usage: true } } : {}),
      ...(includeEffortOpt && effort !== 'off' ? { reasoning_effort: effort } : {}),
    };
    return fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal,
    });
  };

  const startedAt = Date.now();
  let res = await doFetch(true, effort !== 'off');
  if (res.status === 400) {
    const errText = await res.text();
    if (/stream_options|reasoning_effort|unknown|unrecognized|extra_forbidden/i.test(errText)) {
      res = await doFetch(false, false);
    } else {
      const classified = classifyApiError(null, res.status, errText);
      throw new Error(classified.message);
    }
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const classified = classifyApiError(null, res.status, errText);
    throw new Error(classified.message);
  }

  const approxInTokens = messages.reduce((sum, m) => sum + estimateTokens(m.content) + 4, 0);
  const contentType = String(res.headers.get('content-type') || '').toLowerCase();

  // Fallback jika server tidak mendukung SSE streaming dan langsung kirim JSON
  if (contentType.includes('application/json') || !res.body) {
    const json = await res.json();
    const parsed = parseNonStreamResponse(json);
    if (parsed.error) throw new Error(parsed.error);
    const inTok = (parsed.usage && parsed.usage.inputTokens) || approxInTokens;
    const outTok = (parsed.usage && parsed.usage.outputTokens) || estimateTokens(parsed.text);
    const costUsd = calculateCost(model, inTok, outTok, cleanUrl);
    const elapsedSec = (Date.now() - startedAt) / 1000;
    if (onProgress) {
      onProgress({ text: parsed.text, inTokens: inTok, outTokens: outTok, costUsd, elapsedSec, nonStream: true });
    }
    return { text: parsed.text, inTokens: inTok, outTokens: outTok, costUsd, elapsedSec, nonStream: true };
  }

  let fullText = '';
  let serverUsage = null;
  let streamError = null;
  let lastEmitAt = 0;

  const emitNow = (force = false) => {
    if (!onProgress) return;
    const now = Date.now();
    if (!force && now - lastEmitAt < 120) return;
    lastEmitAt = now;
    const inTok = (serverUsage && serverUsage.inputTokens) || approxInTokens;
    const outTok = (serverUsage && serverUsage.outputTokens) || estimateTokens(fullText);
    const costUsd = calculateCost(model, inTok, outTok, cleanUrl);
    onProgress({
      text: fullText,
      inTokens: inTok,
      outTokens: outTok,
      costUsd,
      elapsedSec: (now - startedAt) / 1000,
      nonStream: false,
    });
  };

  const parser = createSseParser((ev) => {
    if (ev.type === 'delta' && ev.delta) {
      fullText += ev.delta;
      emitNow(false);
    } else if (ev.type === 'usage' && ev.usage) {
      serverUsage = ev.usage;
    } else if (ev.type === 'error') {
      streamError = ev.error;
    }
  });

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.feed(decoder.decode(value, { stream: true }));
    }
    const tailStr = decoder.decode();
    if (tailStr) parser.feed(tailStr);
    parser.end();
  } finally {
    try { reader.releaseLock(); } catch (_) {}
  }

  if (streamError && !fullText) {
    throw new Error(streamError);
  }

  const inTok = (serverUsage && serverUsage.inputTokens) || approxInTokens;
  const outTok = (serverUsage && serverUsage.outputTokens) || estimateTokens(fullText);
  const costUsd = calculateCost(model, inTok, outTok, cleanUrl);
  const elapsedSec = (Date.now() - startedAt) / 1000;
  emitNow(true);
  return { text: fullText, inTokens: inTok, outTokens: outTok, costUsd, elapsedSec, nonStream: false };
}

// ---------- Chat Utama reply polling (Web) ----------
function appendTranscript(entry) {
  store.chatUtama.transcript.push(entry);
  if (store.chatUtama.transcript.length > 500) {
    store.chatUtama.transcript = store.chatUtama.transcript.slice(-500);
  }
  saveStore();
  pushState();
}

async function pollReply(account, baseline, sentText, onProgress, isCancelled = () => false) {
  const view = views.get(account.id);
  if (!view) return { text: null, timedOut: false, cancelled: false, diag: null };
  const interval = POLL_SPEEDS[store.settings.pollSpeed] || 500;
  const startedAt = Date.now();
  const deadline = startedAt + REPLY_TIMEOUT_MS;
  let lastCandidate = null;
  let lastChangeAt = 0;
  let lastDiag = null;
  let emptyPolls = 0;
  let diagLogged = false;
  for (;;) {
    if (isCancelled()) return { text: lastCandidate, timedOut: false, cancelled: true, diag: lastDiag };
    const now = Date.now();
    const elapsedSec = Math.floor((now - startedAt) / 1000);
    if (!views.has(account.id)) return { text: lastCandidate, timedOut: false, cancelled: false, diag: lastDiag };
    let snap = await runInPage(view, replySnapshotScript(), 3000);
    // Tangga darurat (kasus 12 Des 2026 20:49 WIB — balasan ada di DOM tapi
    // 90 detik tidak tertangkap): kalau snapshot ketat berulang kali
    // mengembalikan 0 blok, coba mode longgar (tanpa gate visible /
    // interaktif / daftar-tautan). Satu mode gagal tidak boleh membunuh
    // semua jalur deteksi.
    if (!snap || !Array.isArray(snap.blocks) || snap.blocks.length === 0) {
      emptyPolls++;
      if (emptyPolls >= 3) {
        const rsnap = await runInPage(view, replySnapshotScript(true), 3000);
        if (rsnap && Array.isArray(rsnap.blocks) && rsnap.blocks.length > 0) {
          snap = rsnap;
          emptyPolls = 0;
        }
      }
    } else {
      emptyPolls = 0;
    }
    if (snap && snap.diag) lastDiag = snap.diag;
    if (!lastCandidate && !diagLogged && now - startedAt > 10000) {
      diagLogged = true;
      console.error('[chat-utama] 10 dtk tanpa kandidat:', JSON.stringify(lastDiag || {}));
    }
    if (isCancelled()) return { text: lastCandidate, timedOut: false, cancelled: true, diag: lastDiag };
    const candidate = (snap && Array.isArray(snap.blocks))
      ? pickReply(snap, baseline, sentText) : null;
    if (candidate && candidate !== lastCandidate) {
      lastCandidate = candidate;
      lastChangeAt = now;
    }
    const mutating = snap && snap.mutAt && (now - snap.mutAt) < 900;
    const generating = !!(snap && snap.generating) || !!mutating;
    if (onProgress) {
      onProgress(lastCandidate ? 'menulis' : 'menunggu', lastCandidate, elapsedSec);
    }
    const verdict = decideCompletion({
      candidate: lastCandidate, lastChangeAt, now, generating, deadline,
    });
    if (verdict.done) return { text: lastCandidate, timedOut: verdict.timedOut, cancelled: false, diag: lastDiag };
    await sleep(interval);
  }
}

// ---------- Chat Utama lintas provider (slot dikunci urutan mention) ----------
function emitSlotUpdate(sender, turnId, slot) {
  if (sender && !sender.isDestroyed()) {
    sender.send('chatutama:slot', { turnId, slot: { ...slot } });
  }
}

async function runChatUtamaSlot(turn, slot, historyBeforeTurn, sender) {
  const account = findAccount(slot.accountId);
  if (!account) {
    slot.status = 'error';
    slot.error = 'Akun sudah dihapus.';
    emitSlotUpdate(sender, turn.id, slot);
    saveStore();
    pushState();
    return;
  }

  // Tandai akun "sedang bekerja" selama slot Chat Utama jalan (bug v0.4.0:
  // sebelumnya hanya activeApiChats/slotSending yang dihitung, dan keduanya
  // tidak disetel di jalur Chat Utama — sidebar tetap diam saat akun bekerja).
  cuSending.add(account.id);
  pushState();

  const startedAt = Date.now();
  if (account.kind === 'api') {
    const abortController = new AbortController();
    activeCuSlots.set(slot.slotId, { kind: 'api', abortController, cancelled: false });
    slot.status = 'running';
    slot.stage = 'streaming';
    slot.model = account.model;
    slot.text = '';
    slot.error = '';
    slot.elapsed = 0;

    // @mention file HANYA untuk Akun API yang punya folder proyek
    const allNames = store.accounts.map((a) => a.name);
    const { attached, rejected } = resolveProjectFileMentions(account.projectDir, turn.text, {
      accountNames: allNames,
    });
    slot.files = attached.map((f) => f.file);
    slot.rejectedFiles = rejected;

    const built = buildApiMessages(historyBeforeTurn, turn.text, attached, account.name);
    slot.seen = built.seenText;
    emitSlotUpdate(sender, turn.id, slot);
    pushState();

    try {
      const res = await streamApiCompletion({
        account,
        messages: built.messages,
        signal: abortController.signal,
        onProgress: (p) => {
          slot.text = p.text;
          slot.inTokens = p.inTokens;
          slot.outTokens = p.outTokens;
          slot.costUsd = p.costUsd;
          slot.elapsed = Number(p.elapsedSec.toFixed(1));
          slot.nonStream = !!p.nonStream;
          emitSlotUpdate(sender, turn.id, slot);
        },
      });
      const ctl = activeCuSlots.get(slot.slotId);
      if (ctl && ctl.cancelled) {
        slot.status = 'stopped';
      } else {
        slot.status = 'done';
        slot.text = res.text || '(balasan kosong)';
        slot.inTokens = res.inTokens;
        slot.outTokens = res.outTokens;
        slot.costUsd = res.costUsd;
        slot.elapsed = Number(res.elapsedSec.toFixed(1));
        slot.nonStream = !!res.nonStream;
        recordApiUsage(account, res.inTokens, res.outTokens, res.costUsd);
        account.lastActiveAt = Date.now();
        store.monitor = recordActivity(store.monitor, 'message', {
          accountId: account.id,
          tokens: (res.inTokens || 0) + (res.outTokens || 0),
        });
      }
    } catch (err) {
      const ctl = activeCuSlots.get(slot.slotId);
      if ((ctl && ctl.cancelled) || (err && err.name === 'AbortError')) {
        slot.status = 'stopped';
        slot.elapsed = Number(((Date.now() - startedAt) / 1000).toFixed(1));
      } else {
        slot.status = 'error';
        slot.error = String(err && err.message ? err.message : err);
        slot.elapsed = Number(((Date.now() - startedAt) / 1000).toFixed(1));
      }
    } finally {
      activeCuSlots.delete(slot.slotId);
      cuSending.delete(account.id);
      emitSlotUpdate(sender, turn.id, slot);
      saveStore();
      pushState();
    }
    return;
  }

  // ---------- Akun Web slot ----------
  const ctl = { kind: 'web', cancelled: false };
  activeCuSlots.set(slot.slotId, ctl);
  slot.status = 'running';
  slot.stage = 'open'; // open -> typing -> waiting
  slot.text = '';
  slot.error = '';
  slot.elapsed = 0;

  // Prompt web = prefix + pesan saat ini SAJA (tanpa blok konteks — konteks
  // di teks pesan akan bocor sebagai isi pesan di aplikasi web, bug v0.4.0).
  const builtWeb = buildWebPrompt(historyBeforeTurn, turn.text, {
    prefix: store.settings.chatPrefix ? CHAT_PREFIX : '',
  });
  slot.seen = builtWeb.seenText;
  emitSlotUpdate(sender, turn.id, slot);

  renderingIds.add(account.id);
  let wasLoaded = views.has(account.id);
  let timerIv = null;
  try {
    timerIv = setInterval(() => {
      if (ctl.cancelled || slot.status !== 'running') return;
      slot.elapsed = Math.floor((Date.now() - startedAt) / 1000);
      emitSlotUpdate(sender, turn.id, slot);
    }, 1000);

    let baseline = null;
    const ensured = await ensureView(account);
    wasLoaded = ensured.wasLoaded;
    const { view, loaded } = ensured;
    applyVisibility();
    if (ctl.cancelled) {
      slot.status = 'stopped';
      return;
    }
    if (loaded && view) {
      await runInPage(view, waitComposerScript(15000), 17000);
      await runInPage(view, installReplyObserverScript(), 3000);
      // Baseline KOSONG atau SEPARUH itu berbahaya (bug 3, 12 Des 23:12 WIB
      // + bug 13 Des 07:49 WIB): polling dengan baseline kosong membuat
      // pickReply buta — gema lama dikira gema baru dan dump riwayat
      // keambil jadi "balasan". Varian 07:49: slot Axiom yang baru
      // dibangunkan dari tidur cold-load SPA — snapshot PERTAMA yang
      // tidak kosong itu SEPARUH riwayat (baru render sebagian), lalu
      // sisa riwayat lama mengalir masuk dan terlihat "baru" dibanding
      // baseline separuh itu. Jadi baseline harus STABIL, bukan sekadar
      // tidak kosong: dua snapshot berurutan harus identik (jumlah blok
      // + ekor + blok pertama/terakhir sama) sebelum diterima. Kalau
      // thread memang baru/kosong, baseline [] itu benar dan pickReply
      // tetap aman (menunggu gema baru yang teksnya cocok sebelum
      // mengembalikan apa pun).
      const baselineSig = baselineSignature;
      let snap = null;
      let prevSig = null;
      let baselineStable = false;
      // Cold load (view baru dibuat) butuh waktu lebih lama buat settle.
      const maxAttempts = wasLoaded ? 6 : 8;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        snap = await runInPage(view, replySnapshotScript(), 5000);
        if (snap && Array.isArray(snap.blocks) && snap.blocks.length > 0) {
          const sig = baselineSig(snap);
          // Bug live 13 Des 10:30 WIB: dua snapshot identik BELUM cukup —
          // saat cold load, render bisa JEDA sejenak (view tersembunyi /
          // React batching) lalu riwayat lama mengalir masuk lagi sesudah
          // baseline diterima. Jadi baseline baru diterima kalau DOM juga
          // sudah TENANG (tidak ada mutasi ≥1,2 detik menurut observer
          // yang dipasang sebelum loop). mutAt 0 = observer belum melihat
          // mutasi apa pun (tenang).
          const quiet = !snap.mutAt || (Date.now() - snap.mutAt >= 1200);
          if (sig === prevSig && quiet) { baselineStable = true; break; } // dua snapshot berurutan identik + tenang
          prevSig = sig;
        } else {
          prevSig = null;
        }
        if (attempt < maxAttempts - 1) await sleep(800);
      }
      if (snap && Array.isArray(snap.blocks)) baseline = snap;
      if (baseline && Array.isArray(baseline.blocks) && baseline.blocks.length === 0) {
        console.error('[chat-utama] baseline kosong — snapshot tidak menemukan blok chat:',
          JSON.stringify((baseline && baseline.diag) || {}));
      } else if (!baselineStable) {
        // Tidak sempat stabil dalam batas percobaan — pakai snapshot
        // terakhir apa adanya, tapi catat supaya jejaknya kelihatan.
        console.error('[chat-utama] baseline tidak stabil setelah', maxAttempts,
          'percobaan (cold-load:', !wasLoaded, ') — dipakai snapshot terakhir.');
      }
    }
    if (ctl.cancelled) {
      slot.status = 'stopped';
      return;
    }

    slot.stage = 'typing';
    emitSlotUpdate(sender, turn.id, slot);
    const r = await sendToAccount(account, builtWeb.prompt);
    if (ctl.cancelled) {
      slot.status = 'stopped';
      return;
    }
    if (!r.ok) {
      slot.status = 'error';
      slot.error = r.hint || r.step || 'Gagal mengirim ke halaman.';
      return;
    }

    slot.stage = 'waiting';
    emitSlotUpdate(sender, turn.id, slot);
    const { text: reply, timedOut, cancelled, diag: replyDiag } = await pollReply(
      account,
      baseline,
      builtWeb.prompt,
      (st, partial, elapsed) => {
        if (ctl.cancelled) return;
        slot.elapsed = Math.floor((Date.now() - startedAt) / 1000) || elapsed;
        if (partial) slot.text = partial;
        emitSlotUpdate(sender, turn.id, slot);
      },
      () => ctl.cancelled,
    );

    if (cancelled || ctl.cancelled) {
      slot.status = 'stopped';
    } else if (reply) {
      slot.status = 'done';
      slot.text = timedOut
        ? `${reply}\n\n_(ditampilkan apa adanya setelah 90 detik — cek slot akun ini untuk versi lengkapnya)_`
        : reply;
      account.lastActiveAt = Date.now();
      store.monitor = recordActivity(store.monitor, 'message', { accountId: account.id });
      if (view) await refreshWebMeta(account, view).catch(() => {});
      // v0.4.3 realtime: balasan web memakai kuota — segarkan angka kuota
      // (fresh: baca ulang dari server, bukan cache intercept; throttle
      // 60 dtk di dalamnya) supaya dashboard/monitor ikut berubah tanpa
      // refresh manual. Fire-and-forget: jangan tahan slot selesai.
      maybeRefreshWebQuotaViaUsagePage(account, { fresh: true }).catch(() => {});
    } else {
      slot.status = 'error';
      const diagTxt = replyDiag
        ? ` (blok: ${replyDiag.nBlocks ?? '?'}, ekor: ${replyDiag.tailLen ?? '?'} karakter, root: ${replyDiag.root || '?'})`
        : '';
      slot.error = `Pesan terkirim, tapi balasannya tidak terbaca dari halaman dalam 90 detik${diagTxt} (cek langsung di slot akun ini).`;
    }
  } catch (err) {
    if (ctl.cancelled) {
      slot.status = 'stopped';
    } else {
      slot.status = 'error';
      slot.error = String(err && err.message ? err.message : err);
    }
  } finally {
    if (timerIv) clearInterval(timerIv);
    slot.elapsed = Math.floor((Date.now() - startedAt) / 1000);
    activeCuSlots.delete(slot.slotId);
    cuSending.delete(account.id);
    renderingIds.delete(account.id);
    applyVisibility();
    emitSlotUpdate(sender, turn.id, slot);
    saveStore();
    pushState();
  }
}

// ---------- Akun API 1-on-1 chat ----------
function getApiChatList(accountId) {
  if (!Array.isArray(store.apiChats[accountId])) store.apiChats[accountId] = [];
  return store.apiChats[accountId];
}

async function runApiDirectChat(account, userText, sender, retryMsgId = null) {
  const list = getApiChatList(account.id);
  let assistantMsg;
  let historyBefore;

  if (retryMsgId) {
    const idx = list.findIndex((m) => m.id === retryMsgId);
    if (idx === -1) return { ok: false, error: 'Pesan tidak ditemukan.' };
    assistantMsg = list[idx];
    // Cari user message sebelumnya
    const prevUser = list.slice(0, idx).reverse().find((m) => m.role === 'user');
    userText = (prevUser && prevUser.text) || userText || '';
    historyBefore = list.slice(0, Math.max(0, idx - 1)).map((m) => ({
      from: m.role === 'user' ? 'me' : account.id,
      name: m.role === 'user' ? 'User' : account.name,
      text: m.text,
    }));
    assistantMsg.status = 'running';
    assistantMsg.text = '';
    assistantMsg.error = '';
    assistantMsg.model = account.model;
  } else {
    const userMsg = {
      id: crypto.randomUUID(),
      role: 'user',
      text: userText,
      ts: Date.now(),
    };
    historyBefore = list.map((m) => ({
      from: m.role === 'user' ? 'me' : account.id,
      name: m.role === 'user' ? 'User' : account.name,
      text: m.text,
    }));
    assistantMsg = {
      id: crypto.randomUUID(),
      role: 'assistant',
      text: '',
      ts: Date.now(),
      model: account.model,
      status: 'running',
      inTokens: 0,
      outTokens: 0,
      costUsd: 0,
      elapsed: 0,
      seen: '',
      files: [],
      rejectedFiles: [],
      error: '',
      nonStream: false,
    };
    list.push(userMsg, assistantMsg);
    if (list.length > 200) store.apiChats[account.id] = list.slice(-200);
  }

  // @mention file dari folder proyek akun API ini
  const { attached, rejected } = resolveProjectFileMentions(account.projectDir, userText);
  assistantMsg.files = attached.map((f) => f.file);
  assistantMsg.rejectedFiles = rejected;
  const handoff = pendingHandoffs.get(account.id);
  const built = buildApiMessages(historyBefore, userText, attached, account.name);
  if (handoff && handoff.summary) {
    built.messages.unshift({ role: 'system', content: handoff.summary });
    pendingHandoffs.delete(account.id);
  }
  assistantMsg.seen = built.seenText;

  const abortController = new AbortController();
  activeApiChats.set(account.id, { abortController, msgId: assistantMsg.id });
  saveStore();
  pushState();

  const sendProg = () => {
    if (sender && !sender.isDestroyed()) {
      sender.send('apichat:progress', {
        accountId: account.id,
        messages: getApiChatList(account.id),
      });
    }
  };
  sendProg();

  const startedAt = Date.now();
  try {
    const res = await streamApiCompletion({
      account,
      messages: built.messages,
      signal: abortController.signal,
      onProgress: (p) => {
        assistantMsg.text = p.text;
        assistantMsg.inTokens = p.inTokens;
        assistantMsg.outTokens = p.outTokens;
        assistantMsg.costUsd = p.costUsd;
        assistantMsg.elapsed = Number(p.elapsedSec.toFixed(1));
        assistantMsg.nonStream = !!p.nonStream;
        sendProg();
      },
    });
    assistantMsg.status = 'done';
    assistantMsg.text = res.text || '(balasan kosong)';
    assistantMsg.inTokens = res.inTokens;
    assistantMsg.outTokens = res.outTokens;
    assistantMsg.costUsd = res.costUsd;
    assistantMsg.elapsed = Number(res.elapsedSec.toFixed(1));
    assistantMsg.nonStream = !!res.nonStream;
    recordApiUsage(account, res.inTokens, res.outTokens, res.costUsd);
    account.lastActiveAt = Date.now();
    store.monitor = recordActivity(store.monitor, 'message', {
      accountId: account.id,
      tokens: (res.inTokens || 0) + (res.outTokens || 0),
      newSession: list.length <= 2,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      assistantMsg.status = 'stopped';
      assistantMsg.elapsed = Number(((Date.now() - startedAt) / 1000).toFixed(1));
    } else {
      assistantMsg.status = 'error';
      assistantMsg.error = String(err && err.message ? err.message : err);
      assistantMsg.elapsed = Number(((Date.now() - startedAt) / 1000).toFixed(1));
    }
  } finally {
    activeApiChats.delete(account.id);
    saveStore();
    pushState();
    sendProg();
  }
  return { ok: assistantMsg.status === 'done', message: assistantMsg };
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: themeBg(),
    title: 'HaeMuse',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 20 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // v0.4.6 auto online: renderer jendela utama ikut tidak di-throttle
      // saat app di background (dashboard realtime + pemicu refresh kuota
      // dari UI tetap jalan; probe slot sendiri jalan di main-process).
      backgroundThrottling: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('resize', layoutViews);
  // v0.4.6 auto online: saat jendela dipulihkan dari minimize / disembunyikan,
  // pastikan App Nap blocker aktif, layout slot rapi, dan beri nudge bangun
  // lunak ke slot aktif supaya WebSocket/composer langsung segar.
  const onWinVisible = () => {
    ensureAppNapBlocker();
    layoutViews();
    const cur = findAccount(activeId);
    if (cur && cur.kind === 'web' && views.has(cur.id)) {
      nudgeAwakeSlot(cur, { wakeVm: false }).catch(() => {});
    }
  };
  win.on('restore', onWinVisible);
  win.on('show', onWinVisible);
  win.on('closed', () => { win = null; });
}

// ---------- IPC ----------
ipcMain.handle('state:get', () => publicState());

ipcMain.handle('settings:set', (_e, patch = {}) => {
  const s = store.settings;
  if (patch.theme === 'light' || patch.theme === 'dark') s.theme = patch.theme;
  if (THEME_IDS.includes(patch.themeId)) s.themeId = patch.themeId;
  if (typeof patch.themeEnabled === 'boolean') s.themeEnabled = patch.themeEnabled;
  if (typeof patch.animPaused === 'boolean') s.animPaused = patch.animPaused;
  if (patch.animIntensity !== undefined) {
    const n = Number(patch.animIntensity);
    if (Number.isFinite(n)) s.animIntensity = Math.round(Math.min(2.0, Math.max(0.3, n)) * 10) / 10;
  }
  if (patch.veilOpacity !== undefined) {
    const n = Number(patch.veilOpacity);
    if (Number.isFinite(n)) s.veilOpacity = Math.round(Math.min(0.92, Math.max(0.55, n)) * 100) / 100;
  }
  if (AMBIENT_IDS.includes(patch.ambientEffect)) s.ambientEffect = patch.ambientEffect;
  if (EDGE_IDS.includes(patch.edgeEffect)) s.edgeEffect = patch.edgeEffect;
  if (patch.studioOverrides && typeof patch.studioOverrides === 'object') {
    const next = { ...(s.studioOverrides || {}) };
    for (const [tid, ov] of Object.entries(patch.studioOverrides)) {
      if (!THEME_IDS.includes(tid)) continue;
      if (ov === null) {
        delete next[tid];
      } else {
        const clean = normalizeStudioOverride(ov);
        if (clean) next[tid] = clean;
        else delete next[tid];
      }
    }
    s.studioOverrides = next;
  }
  if (patch.wallpaper === null) {
    s.wallpaper = null;
  } else if (patch.wallpaper && typeof patch.wallpaper === 'object') {
    s.wallpaper = normalizeWallpaper(patch.wallpaper);
  }
  if (Array.isArray(patch.wallpapers)) {
    s.wallpapers = patch.wallpapers.map((w) => normalizeWallpaper(w)).filter(Boolean);
  }
  if (patch.wallpaperByTheme && typeof patch.wallpaperByTheme === 'object') {
    const next = { ...(s.wallpaperByTheme || {}) };
    for (const [tid, wid] of Object.entries(patch.wallpaperByTheme)) {
      if (!THEME_IDS.includes(tid)) continue;
      if (wid === null || wid === undefined || wid === '') delete next[tid];
      else next[tid] = wid;
    }
    s.wallpaperByTheme = next;
  }
  if (patch.logoOffset && typeof patch.logoOffset === 'object') {
    // Posisi geser logo provider di bar prompt (px, -160..160 per slot).
    const next = { ...(s.logoOffset || {}) };
    for (const k of ['cu', 'api']) {
      if (patch.logoOffset[k] !== undefined) {
        const n = Number(patch.logoOffset[k]);
        if (Number.isFinite(n)) next[k] = Math.max(-160, Math.min(160, Math.round(n)));
      }
    }
    s.logoOffset = next;
  }
  if (patch.language === 'id' || patch.language === 'en') s.language = patch.language;
  if (POLL_SPEEDS[patch.pollSpeed]) s.pollSpeed = patch.pollSpeed;
  if (typeof patch.chatPrefix === 'boolean') s.chatPrefix = patch.chatPrefix;
  if (typeof patch.pixelCompanion === 'boolean') s.pixelCompanion = patch.pixelCompanion;
  if (typeof patch.followModelAccent === 'boolean') s.followModelAccent = patch.followModelAccent;
  if (MOTION_LEVELS.includes(patch.motionLevel)) s.motionLevel = patch.motionLevel;
  if (patch.autoApprove && typeof patch.autoApprove === 'object') {
    // Kategori pembayaran/hapus data/password/OTP selalu dipaksa false oleh normalizeAutoApprovePolicy
    s.autoApprove = normalizeAutoApprovePolicy({ ...s.autoApprove, ...patch.autoApprove });
  }
  Object.assign(store.settings, normalizeThemeSettings(store.settings));
  saveStore();
  if (win && !win.isDestroyed()) {
    try { win.setBackgroundColor(themeBg()); } catch (_) {}
  }
  for (const view of views.values()) {
    try { view.setBackgroundColor(themeBg()); } catch (_) {}
  }
  pushState();
  return store.settings;
});

const WALLPAPER_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const WALLPAPER_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov']);
const MAX_WALLPAPER_BYTES = 60 * 1024 * 1024; // 60MB

function wallpaperDir() {
  return path.join(app.getPath('userData'), 'wallpapers');
}

function isInsideWallpaperDir(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  try {
    const dir = path.resolve(wallpaperDir());
    const target = path.resolve(filePath);
    return target.startsWith(dir + path.sep);
  } catch (_) {
    return false;
  }
}

function sniffWallpaperFile(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    try {
      const head = Buffer.alloc(64);
      const n = fs.readSync(fd, head, 0, 64, 0);
      return detectWallpaperKindFromBuffer(head.subarray(0, n));
    } finally {
      fs.closeSync(fd);
    }
  } catch (_) {
    return null;
  }
}

function repairWallpaperItem(wp) {
  if (!wp || typeof wp !== 'object' || !wp.filePath) return { wp, changed: false };
  if (!fs.existsSync(wp.filePath)) return { wp, changed: false };
  const sniffed = sniffWallpaperFile(wp.filePath);
  if (!sniffed) return { wp, changed: false };
  const curExt = path.extname(wp.filePath).toLowerCase();
  const extMismatch = (sniffed.kind === 'video' || sniffed.format === 'gif') && curExt !== sniffed.ext;
  const metaMismatch = wp.type !== sniffed.kind || wp.format !== sniffed.format || !!wp.animated !== !!sniffed.animated;
  if (!extMismatch && !metaMismatch) return { wp, changed: false };

  let nextPath = wp.filePath;
  if (extMismatch && isInsideWallpaperDir(wp.filePath)) {
    const parsed = path.parse(wp.filePath);
    let candidate = path.join(parsed.dir, `${parsed.name}${sniffed.ext}`);
    if (candidate !== wp.filePath) {
      if (fs.existsSync(candidate)) {
        candidate = path.join(parsed.dir, `${parsed.name}-${Date.now()}${sniffed.ext}`);
      }
      try {
        fs.renameSync(wp.filePath, candidate);
        nextPath = candidate;
      } catch (_) {}
    }
  }
  const repaired = normalizeWallpaper({
    ...wp,
    type: sniffed.kind,
    format: sniffed.format,
    animated: !!sniffed.animated,
    filePath: nextPath,
    url: pathToFileURL(nextPath).href,
    kenBurns: (sniffed.kind === 'video' || sniffed.animated) ? false : wp.kenBurns,
  });
  return { wp: repaired || wp, changed: true };
}

function repairStoredWallpapers(s) {
  if (!s || typeof s !== 'object') return false;
  let changed = false;
  const repairedById = new Map();
  if (Array.isArray(s.wallpapers)) {
    s.wallpapers = s.wallpapers.map((item) => {
      const r = repairWallpaperItem(item);
      if (r.changed) changed = true;
      if (r.wp && r.wp.id) repairedById.set(r.wp.id, r.wp);
      return r.wp;
    }).filter(Boolean);
  }
  if (s.wallpaper) {
    if (s.wallpaper.id && repairedById.has(s.wallpaper.id)) {
      const synced = repairedById.get(s.wallpaper.id);
      if (synced.url !== s.wallpaper.url || synced.type !== s.wallpaper.type || synced.format !== s.wallpaper.format) {
        s.wallpaper = synced;
        changed = true;
      }
    } else {
      const r = repairWallpaperItem(s.wallpaper);
      if (r.changed) {
        s.wallpaper = r.wp;
        changed = true;
      }
    }
  }
  return changed;
}

function deleteWallpaperFileIfUnused(filePath) {
  if (!isInsideWallpaperDir(filePath)) return;
  const list = Array.isArray(store.settings.wallpapers) ? store.settings.wallpapers : [];
  const stillUsed = list.some((w) => w && w.filePath === filePath)
    || (store.settings.wallpaper && store.settings.wallpaper.filePath === filePath);
  if (stillUsed) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (_) {}
}

function importWallpaperFromPath(srcPath, opts = {}) {
  if (!srcPath || typeof srcPath !== 'string') {
    return { ok: false, error: 'Path file wallpaper tidak valid.' };
  }
  let stat;
  try { stat = fs.statSync(srcPath); } catch (_) {
    return { ok: false, error: 'Gagal membaca file wallpaper.' };
  }
  if (!stat.isFile()) {
    return { ok: false, error: 'Path bukan file biasa.' };
  }
  if (stat.size <= 0) {
    return { ok: false, error: 'File wallpaper kosong.' };
  }
  if (stat.size > MAX_WALLPAPER_BYTES) {
    return { ok: false, error: 'Ukuran file terlalu besar (maks 60 MB agar hemat RAM).' };
  }
  const ext = path.extname(srcPath).toLowerCase();
  const isImage = WALLPAPER_IMAGE_EXTS.has(ext);
  const isVideo = WALLPAPER_VIDEO_EXTS.has(ext);
  // Jenis ditentukan ISI file dulu (magic bytes) — ekstensi hanya fallback.
  // Tanpa ini, video bernama .jpeg tersimpan sebagai gambar diam.
  const sniffed = sniffWallpaperFile(srcPath);
  const kind = sniffed ? sniffed.kind : (isVideo ? 'video' : (isImage ? 'image' : null));
  if (!kind) {
    return { ok: false, error: 'Format tidak didukung. Gunakan PNG/JPG/WEBP/GIF atau MP4/WEBM/MOV.' };
  }
  const destExt = sniffed ? sniffed.ext : (ext || (kind === 'video' ? '.mp4' : '.png'));
  const format = sniffed ? sniffed.format : destExt.replace(/^\./, '').replace('jpeg', 'jpg');
  const animated = sniffed ? !!sniffed.animated : (kind === 'video' || format === 'gif');

  const dir = wallpaperDir();
  fs.mkdirSync(dir, { recursive: true });
  const id = `wp-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const dest = path.join(dir, `${id}${destExt}`);
  try {
    // Salin biner persis apa adanya (GIF tidak di-reencode -> animasi tetap utuh; video tetap utuh).
    fs.copyFileSync(srcPath, dest);
  } catch (err) {
    return { ok: false, error: `Gagal menyalin wallpaper: ${err.message}` };
  }

  const wp = normalizeWallpaper({
    id,
    type: kind,
    format,
    animated,
    url: pathToFileURL(dest).href,
    name: path.basename(srcPath),
    filePath: dest,
    addedAt: Date.now(),
    muted: true,
    paused: false,
  });
  if (!wp) {
    try { fs.unlinkSync(dest); } catch (_) {}
    return { ok: false, error: 'Gagal memproses metadata wallpaper.' };
  }

  const list = Array.isArray(store.settings.wallpapers) ? [...store.settings.wallpapers] : [];
  list.unshift(wp);
  const evicted = [];
  while (list.length > MAX_SAVED_WALLPAPERS) {
    evicted.push(list.pop());
  }
  store.settings.wallpapers = list;

  const scope = opts && opts.scope === 'theme' ? 'theme' : 'global';
  const targetThemeId = (opts && THEME_IDS.includes(opts.themeId)) ? opts.themeId : store.settings.themeId;
  if (!store.settings.wallpaperByTheme || typeof store.settings.wallpaperByTheme !== 'object') {
    store.settings.wallpaperByTheme = {};
  }
  if (scope === 'theme' && THEME_IDS.includes(targetThemeId)) {
    store.settings.wallpaperByTheme[targetThemeId] = wp.id;
  } else {
    store.settings.wallpaper = wp;
    // Hapus override tema aktif jika sebelumnya ada supaya upload global langsung tampak
    if (THEME_IDS.includes(targetThemeId) && Object.prototype.hasOwnProperty.call(store.settings.wallpaperByTheme, targetThemeId)) {
      delete store.settings.wallpaperByTheme[targetThemeId];
    }
  }

  Object.assign(store.settings, normalizeThemeSettings(store.settings));
  for (const old of evicted) {
    if (old && old.filePath) deleteWallpaperFileIfUnused(old.filePath);
  }
  saveStore();
  pushState();
  return {
    ok: true,
    wallpaper: wp,
    wallpapers: store.settings.wallpapers,
    wallpaperByTheme: store.settings.wallpaperByTheme,
  };
}

ipcMain.handle('theme:pickWallpaper', async (_e, opts = {}) => {
  const res = await dialog.showOpenDialog(win, {
    title: 'Pilih Live Wallpaper (Gambar, GIF, atau Video)',
    properties: ['openFile'],
    filters: [
      { name: 'Gambar, GIF & Video', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'mov'] },
      { name: 'Gambar & GIF', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] },
      { name: 'Video', extensions: ['mp4', 'webm', 'mov'] },
      // v0.4.4 (bug 13 Des 08:08 WIB): video unduhan sering bernama
      // .jpeg — filter "Semua file" membiarkan file salah nama tetap
      // dipilih; jenisnya ditentukan dari ISI file (magic bytes), bukan
      // ekstensi.
      { name: 'Semua file', extensions: ['*'] },
    ],
  });
  if (res.canceled || !res.filePaths || !res.filePaths[0]) return { canceled: true };
  return importWallpaperFromPath(res.filePaths[0], opts);
});

ipcMain.handle('theme:importWallpaper', (_e, payload = {}) => {
  const { filePath, scope, themeId } = payload || {};
  return importWallpaperFromPath(filePath, { scope, themeId });
});

ipcMain.handle('theme:selectWallpaper', (_e, payload = {}) => {
  const { id, scope, themeId } = payload || {};
  const list = Array.isArray(store.settings.wallpapers) ? store.settings.wallpapers : [];
  if (!store.settings.wallpaperByTheme || typeof store.settings.wallpaperByTheme !== 'object') {
    store.settings.wallpaperByTheme = {};
  }
  const tid = THEME_IDS.includes(themeId) ? themeId : store.settings.themeId;

  if (scope === 'theme' && THEME_IDS.includes(tid)) {
    if (id === 'none') {
      store.settings.wallpaperByTheme[tid] = 'none';
    } else if (!id) {
      delete store.settings.wallpaperByTheme[tid];
    } else {
      const found = list.find((w) => w && w.id === id);
      if (!found) return { ok: false, error: 'Wallpaper tidak ditemukan di daftar.' };
      store.settings.wallpaperByTheme[tid] = found.id;
    }
  } else {
    if (!id) {
      store.settings.wallpaper = null;
    } else {
      const found = list.find((w) => w && w.id === id);
      if (!found) return { ok: false, error: 'Wallpaper tidak ditemukan di daftar.' };
      store.settings.wallpaper = found;
      if (THEME_IDS.includes(tid) && Object.prototype.hasOwnProperty.call(store.settings.wallpaperByTheme, tid)) {
        delete store.settings.wallpaperByTheme[tid];
      }
    }
  }
  Object.assign(store.settings, normalizeThemeSettings(store.settings));
  saveStore();
  pushState();
  return {
    ok: true,
    wallpaper: store.settings.wallpaper,
    wallpapers: store.settings.wallpapers,
    wallpaperByTheme: store.settings.wallpaperByTheme,
  };
});

ipcMain.handle('theme:updateWallpaper', (_e, payload = {}) => {
  const { id, patch } = payload || {};
  if (!id || !patch || typeof patch !== 'object') return { ok: false, error: 'Parameter tidak valid.' };
  const list = Array.isArray(store.settings.wallpapers) ? store.settings.wallpapers : [];
  const idx = list.findIndex((w) => w && w.id === id);
  const base = idx >= 0 ? list[idx] : (store.settings.wallpaper && store.settings.wallpaper.id === id ? store.settings.wallpaper : null);
  if (!base) return { ok: false, error: 'Wallpaper tidak ditemukan.' };

  const allowed = {};
  for (const k of ['fit', 'position', 'blur', 'brightness', 'veilOpacity', 'muted', 'paused', 'kenBurns', 'name']) {
    if (Object.prototype.hasOwnProperty.call(patch, k)) allowed[k] = patch[k];
  }
  const updated = normalizeWallpaper({ ...base, ...allowed });
  if (!updated) return { ok: false, error: 'Pengaturan wallpaper tidak valid.' };

  if (idx >= 0) list[idx] = updated;
  else list.unshift(updated);
  store.settings.wallpapers = list;
  if (store.settings.wallpaper && store.settings.wallpaper.id === id) {
    store.settings.wallpaper = updated;
  }
  Object.assign(store.settings, normalizeThemeSettings(store.settings));
  saveStore();
  pushState();
  return {
    ok: true,
    wallpaper: updated,
    wallpapers: store.settings.wallpapers,
  };
});

ipcMain.handle('theme:deleteWallpaper', (_e, payload = {}) => {
  const { id } = payload || {};
  if (!id) return { ok: false, error: 'ID wallpaper wajib diisi.' };
  const list = Array.isArray(store.settings.wallpapers) ? store.settings.wallpapers : [];
  const target = list.find((w) => w && w.id === id)
    || (store.settings.wallpaper && store.settings.wallpaper.id === id ? store.settings.wallpaper : null);
  store.settings.wallpapers = list.filter((w) => w && w.id !== id);
  if (store.settings.wallpaper && store.settings.wallpaper.id === id) {
    store.settings.wallpaper = null;
  }
  if (store.settings.wallpaperByTheme && typeof store.settings.wallpaperByTheme === 'object') {
    for (const [tid, wid] of Object.entries(store.settings.wallpaperByTheme)) {
      if (wid === id) delete store.settings.wallpaperByTheme[tid];
    }
  }
  Object.assign(store.settings, normalizeThemeSettings(store.settings));
  if (target && target.filePath) {
    deleteWallpaperFileIfUnused(target.filePath);
  }
  saveStore();
  pushState();
  return {
    ok: true,
    wallpaper: store.settings.wallpaper,
    wallpapers: store.settings.wallpapers,
    wallpaperByTheme: store.settings.wallpaperByTheme,
  };
});

ipcMain.handle('theme:setThemeWallpaper', (_e, payload = {}) => {
  const { themeId, wallpaperId } = payload || {};
  if (!THEME_IDS.includes(themeId)) return { ok: false, error: 'Tema tidak dikenal.' };
  if (!store.settings.wallpaperByTheme || typeof store.settings.wallpaperByTheme !== 'object') {
    store.settings.wallpaperByTheme = {};
  }
  if (wallpaperId === null || wallpaperId === undefined || wallpaperId === '') {
    delete store.settings.wallpaperByTheme[themeId];
  } else if (wallpaperId === 'none') {
    store.settings.wallpaperByTheme[themeId] = 'none';
  } else {
    const list = Array.isArray(store.settings.wallpapers) ? store.settings.wallpapers : [];
    const found = list.find((w) => w && w.id === wallpaperId);
    if (!found) return { ok: false, error: 'Wallpaper tidak ditemukan di daftar.' };
    store.settings.wallpaperByTheme[themeId] = found.id;
  }
  Object.assign(store.settings, normalizeThemeSettings(store.settings));
  saveStore();
  pushState();
  return {
    ok: true,
    wallpaperByTheme: store.settings.wallpaperByTheme,
  };
});

ipcMain.handle('theme:clearWallpaper', (_e, opts = {}) => {
  const tid = (opts && THEME_IDS.includes(opts.themeId)) ? opts.themeId : store.settings.themeId;
  if (opts && opts.scope === 'theme' && THEME_IDS.includes(tid)) {
    if (!store.settings.wallpaperByTheme || typeof store.settings.wallpaperByTheme !== 'object') {
      store.settings.wallpaperByTheme = {};
    }
    store.settings.wallpaperByTheme[tid] = 'none';
  } else {
    store.settings.wallpaper = null;
    if (store.settings.wallpaperByTheme && THEME_IDS.includes(tid)) {
      delete store.settings.wallpaperByTheme[tid];
    }
  }
  Object.assign(store.settings, normalizeThemeSettings(store.settings));
  saveStore();
  pushState();
  return {
    ok: true,
    wallpaper: store.settings.wallpaper,
    wallpapers: store.settings.wallpapers,
    wallpaperByTheme: store.settings.wallpaperByTheme,
  };
});

const validAvatar = (v) =>
  v === '' || (typeof v === 'string' &&
    /^data:image\/(png|jpeg|webp);base64,/.test(v) && v.length < 1500000);

ipcMain.handle('profile:set', (_e, { name, avatar }) => {
  if (typeof name === 'string') store.profile.name = name.trim().slice(0, 60);
  if (typeof avatar === 'string' && validAvatar(avatar)) {
    store.profile.avatar = avatar;
  }
  saveStore();
  pushState();
  return store.profile;
});

ipcMain.handle('account:add', (_e, payload = {}) => {
  const kind = payload.kind === 'api' ? 'api' : 'web';
  const id = crypto.randomUUID();

  if (kind === 'api') {
    const baseUrl = normalizeBaseUrl(payload.baseUrl || '');
    const model = String(payload.model || '').trim();
    const apiKey = String(payload.apiKey || '').trim();
    if (!baseUrl) return { ok: false, error: 'Base URL wajib diisi.' };
    if (!model) return { ok: false, error: 'Model wajib diisi.' };
    if (!apiKey && !isLocalBaseUrl(baseUrl)) {
      return { ok: false, error: 'API key wajib diisi (kecuali server lokal seperti Ollama).' };
    }
    try {
      if (apiKey) saveApiKey(id, apiKey);
    } catch (err) {
      return { ok: false, error: err.message };
    }
    const account = enrichAccountV4({
      id,
      kind: 'api',
      provider: 'api',
      name: (payload.name || '').trim() || `API ${store.accounts.length + 1}`,
      avatar: validAvatar(payload.avatar) ? payload.avatar : '',
      baseUrl,
      model,
      projectDir: String(payload.projectDir || '').trim(),
      verified: !!payload.verified,
      cachedModels: Array.isArray(payload.cachedModels) ? payload.cachedModels.slice(0, 120) : [],
      persona: payload.persona,
      createdAt: Date.now(),
      lastOpenedAt: null,
    });
    store.accounts.push(account);
    saveStore();
    pushState();
    return { ok: true, account, ...account };
  }

  // Akun Web (muse / claude / gemini — ChatGPT SKIP)
  const provider = WEB_PROVIDERS[payload.provider] ? payload.provider : 'muse';
  const account = enrichAccountV4({
    id,
    kind: 'web',
    provider,
    name: (payload.name || '').trim() || `${WEB_PROVIDERS[provider].label} ${store.accounts.length + 1}`,
    proxy: (payload.proxy || '').trim(),
    avatar: validAvatar(payload.avatar) ? payload.avatar : '',
    persona: payload.persona,
    loginState: 'pending',
    createdAt: Date.now(),
    lastOpenedAt: null,
  });
  store.accounts.push(account);
  saveStore();
  pushState();
  return { ok: true, account, ...account };
});

ipcMain.handle('account:update', async (_e, payload = {}) => {
  const a = findAccount(payload.id);
  if (!a) return { ok: false, error: 'Akun tidak ditemukan.' };
  if (typeof payload.name === 'string' && payload.name.trim()) a.name = payload.name.trim();
  if (validAvatar(payload.avatar)) a.avatar = payload.avatar;

  if (a.kind === 'api') {
    if (typeof payload.baseUrl === 'string' && payload.baseUrl.trim()) {
      a.baseUrl = normalizeBaseUrl(payload.baseUrl);
    }
    if (typeof payload.model === 'string' && payload.model.trim()) {
      a.model = payload.model.trim();
    }
    if (typeof payload.projectDir === 'string') {
      a.projectDir = payload.projectDir.trim();
    }
    if (typeof payload.verified === 'boolean') a.verified = payload.verified;
    if (Array.isArray(payload.cachedModels)) a.cachedModels = payload.cachedModels.slice(0, 120);
    if (typeof payload.apiKey === 'string' && payload.apiKey.trim()) {
      try {
        saveApiKey(a.id, payload.apiKey.trim());
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }
  } else {
    const prevProxy = a.proxy || '';
    if (typeof payload.proxy === 'string') a.proxy = payload.proxy.trim();
    if (a.proxy !== prevProxy && views.has(a.id)) {
      const ses = session.fromPartition(`persist:hae-${a.id}`);
      try {
        if (a.proxy) await ses.setProxy({ proxyRules: a.proxy });
        else await ses.setProxy({ mode: 'direct' });
      } catch (e) {
        console.error('setProxy gagal:', e.message);
      }
    }
  }
  if (payload.persona && typeof payload.persona === 'object') {
    a.persona = normalizePersona({ ...(a.persona || {}), ...payload.persona }, a.name);
  }
  saveStore();
  pushState();
  return { ok: true, account: a, ...a };
});

ipcMain.handle('account:remove', async (_e, { id, clearSession }) => {
  const a = findAccount(id);
  unloadView(id);
  const runningApi = activeApiChats.get(id);
  if (runningApi) {
    try { runningApi.abortController.abort(); } catch (_) {}
    activeApiChats.delete(id);
  }
  if (activeId === id) activeId = null;
  store.accounts = store.accounts.filter((x) => x.id !== id);
  store.chatUtama.recipients = store.chatUtama.recipients.filter((r) => r !== id);
  store.automations = store.automations.filter((x) => x.accountId !== id);
  pendingHandoffs.delete(id);
  delete store.apiChats[id];
  deleteApiKey(id);
  saveStore();
  if (clearSession && (!a || a.kind === 'web')) {
    try {
      await session.fromPartition(`persist:hae-${id}`).clearStorageData();
    } catch (_) {}
  }
  applyVisibility();
  pushState();
  return true;
});

ipcMain.handle('account:reorder', (_e, { orderedIds }) => {
  if (!Array.isArray(orderedIds) || !orderedIds.length) return false;
  const byId = new Map(store.accounts.map((a) => [a.id, a]));
  const next = [];
  const seen = new Set();
  for (const id of orderedIds) {
    const a = byId.get(id);
    if (a && !seen.has(id)) {
      next.push(a);
      seen.add(id);
    }
  }
  for (const a of store.accounts) {
    if (!seen.has(a.id)) next.push(a);
  }
  store.accounts = next;
  saveStore();
  pushState();
  return true;
});

ipcMain.handle('account:activate', async (_e, { id }) => {
  const a = findAccount(id);
  if (!a) return false;
  activeId = id;
  chatUtamaOpen = false;
  dashboardOpen = false;
  const now = Date.now();
  a.lastOpenedAt = now;
  a.lastActiveAt = now;
  store.monitor = recordActivity(store.monitor, 'open', { accountId: id }, now);
  saveStore();
  if (a.kind === 'web' && !views.has(id)) {
    // Jika slot belum secara eksplisit ditidurkan, bangun otomatis saat diklik
    if (!(a.hibernation && a.hibernation.hibernatedAt)) {
      await createView(a);
    }
  }
  if (a.kind === 'web' && views.has(id)) {
    // v0.4.4-dev (muse-switcher): reflow saat kembali ke depan + health
    // check — view foreground yang blank >4,5 dtk di-reload otomatis.
    const view = views.get(id);
    runInPage(view, resumeReflowScript(), 3000).catch(() => {});
    const switchedAt = Date.now();
    setTimeout(async () => {
      if (activeId !== id || !views.has(id)) return;
      const v = views.get(id);
      if (!v || v.webContents.isDestroyed()) return;
      let info = null;
      try {
        info = await runInPage(v, `(() => ({ url: String(location.href || ''), len: ((document.body && document.body.innerText) || '').length }))()`, 3000);
      } catch (_) { return; }
      if (info && shouldReloadBlankView({ url: info.url, bodyLen: info.len, elapsedMs: Date.now() - switchedAt })) {
        try { v.webContents.reload(); } catch (_) {}
      }
    }, BLANK_VIEW_RELOAD_AFTER_MS + 500);
  }
  layoutViews();
  applyVisibility();
  pushState();
  return true;
});

ipcMain.handle('account:unload', (_e, { id }) => {
  unloadView(id, true);
  applyVisibility();
  pushState();
  return true;
});

ipcMain.handle('account:wake', async (_e, { id }) => {
  const a = findAccount(id);
  if (!a || a.kind !== 'web') return false;
  activeId = id;
  chatUtamaOpen = false;
  dashboardOpen = false;
  const now = Date.now();
  a.lastOpenedAt = now;
  a.lastActiveAt = now;
  store.monitor = recordActivity(store.monitor, 'open', { accountId: id }, now);
  if (!views.has(id)) await createView(a);
  layoutViews();
  applyVisibility();
  pushState();
  return true;
});

ipcMain.handle('account:reset', async (_e, { id }) => {
  const a = findAccount(id);
  if (!a) return { ok: false, error: 'Akun tidak ditemukan.' };
  if (a.kind === 'api') {
    const tk = todayKey();
    a.usage = {
      todayDate: tk,
      todayCostUsd: 0,
      todayInTokens: 0,
      todayOutTokens: 0,
      totalCostUsd: 0,
      totalInTokens: 0,
      totalOutTokens: 0,
    };
  } else {
    a.quota = { pct: null, seenAt: null, resetText: '', statusText: '' };
    const view = views.get(id);
    if (view) {
      try { view.webContents.loadURL(providerHomeUrl(a)); } catch (_) {}
    }
  }
  a.persona = normalizePersona({ ...(a.persona || {}), needsYou: false, needsYouReason: '' }, a.name);
  if (store.monitor && store.monitor.perAccount && store.monitor.perAccount[id]) {
    delete store.monitor.perAccount[id];
  }
  saveStore();
  pushState();
  return { ok: true };
});

ipcMain.handle('account:setPersona', (_e, payload = {}) => {
  const a = findAccount(payload.id);
  if (!a) return { ok: false, error: 'Akun tidak ditemukan.' };
  a.persona = normalizePersona({
    ...(a.persona || {}),
    botName: typeof payload.botName === 'string' ? payload.botName : (a.persona && a.persona.botName),
    memory: typeof payload.memory === 'string' ? payload.memory : (a.persona && a.persona.memory),
    scheduleSummary: typeof payload.scheduleSummary === 'string' ? payload.scheduleSummary : (a.persona && a.persona.scheduleSummary),
    needsYou: typeof payload.needsYou === 'boolean' ? payload.needsYou : (a.persona && a.persona.needsYou),
    needsYouReason: typeof payload.needsYouReason === 'string' ? payload.needsYouReason : (a.persona && a.persona.needsYouReason),
  }, a.name);
  saveStore();
  pushState();
  return { ok: true, persona: a.persona };
});

ipcMain.handle('account:ackNeedsYou', (_e, { id }) => {
  const a = findAccount(id);
  if (!a) return false;
  a.persona = normalizePersona({ ...(a.persona || {}), needsYou: false, needsYouReason: '' }, a.name);
  for (const auto of store.automations) {
    if (auto.accountId === id && (auto.lastStatus === 'blocked-sensitive' || auto.lastStatus === 'needs-approval')) {
      auto.lastStatus = 'acknowledged';
    }
  }
  saveStore();
  pushState();
  return true;
});

// Refresh kuota satu akun web — BANGUNKAN slotnya dulu kalau belum dibuka.
// Bug v0.4.0: refresh hanya jalan kalau views.get(id) ada; slot yang
// hibernasi / belum pernah dibuka diam-diam tidak di-refresh sama sekali
// (tombol "Segarkan Kuota" seperti tidak ngapa-ngapain). Sekarang hasilnya
// jujur: { ok, wokeUp, pct, note } — kalau slot gagal bangun / kuota tetap
// tidak terbaca, alasannya kelihatan di dashboard, bukan '?' bisu.
// ---------- Kuota Web via halaman Usage (view tersembunyi) ----------
// v0.4.3 — alur baca kuota dari halaman Usage, ditulis ulang:
//  * DULU: load sekali, tunggu 1.5 dtk, scrape sekali, gagal -> null diam-diam.
//    Live muse.ai adalah SPA: angka kuota sering baru muncul setelah render /
//    fetch API, dan '/settings/usage' belum tentu rute sungguhan (Usage adalah
//    seksi di dalam Settings → General). VM fixture statis tidak pernah
//    menangkap dua hal itu — makanya tes lolos tapi live tetap '?'.
//  * SEKARANG: tiap URL kandidat di-poll sampai ~12 dtk (angka muncul -> menang),
//    sekali klik tab "Penggunaan"/"General" kalau halaman Settings tidak
//    menampilkan angka, dan SEMUA kegagalan direkam ke account.quotaDiag
//    (URL, URL akhir setelah redirect, panjang teks, 500 karakter pertama,
//    galat) supaya run berikutnya di Mac langsung kelihatan apa yang dilihat
//    scraper — bukan lagi null bisu.
function clickUsageSectionScript() {
  return `(() => {
    ${PAGE_HELPERS}
    const USAGE_RE = /^(penggunaan|usage)$/i;
    const GENERAL_RE = /^(general|umum)$/i;
    const pick = (re) => clickables().filter(e => {
      const lab = labelOf(e);
      return lab.length > 0 && lab.length < 40 && re.test(lab);
    });
    // Utamakan tab "Penggunaan"/"Usage"; "General"/"Umum" hanya cadangan
    // (halaman General memuat seksi Usage, tapi klik Umum tidak selalu
    // menampilkannya — jangan sampai klik Umum duluan lalu berhenti).
    let els = pick(USAGE_RE);
    if (!els.length) els = pick(GENERAL_RE);
    if (!els.length) return { ok: true, clicked: false };
    els[0].click();
    return { ok: true, clicked: true };
  })()`;
}

function quotaSignature(q) {
  if (!q || typeof q !== 'object') return '';
  return JSON.stringify([
    q.pct ?? null, q.fiveHourPct ?? null, q.weeklyPct ?? null,
    q.resetText || '', q.fiveHourReset || '', q.weeklyReset || '',
    q.additionalTokensText || '', q.extraUsedPercent ?? null,
    q.topupBalance ?? null, q.topupTotal ?? null,
  ]);
}

function applyWebQuota(account, parsed) {
  if (!account || !parsed || typeof parsed.pct !== 'number') return false;
  if (!account.quota) account.quota = { pct: null, seenAt: null, resetText: '', statusText: '' };
  account.quota.pct = parsed.pct;
  account.quota.seenAt = Date.now();
  account.quota.quotaNote = '';
  if (typeof parsed.fiveHourPct === 'number') account.quota.fiveHourPct = parsed.fiveHourPct;
  if (typeof parsed.weeklyPct === 'number') account.quota.weeklyPct = parsed.weeklyPct;
  if (parsed.resetText) account.quota.resetText = parsed.resetText;
  if (parsed.fiveHourReset) account.quota.fiveHourReset = parsed.fiveHourReset;
  if (parsed.weeklyReset) account.quota.weeklyReset = parsed.weeklyReset;
  if (parsed.additionalTokensText) account.quota.additionalTokensText = parsed.additionalTokensText;
  if (typeof parsed.extraUsedPercent === 'number') account.quota.extraUsedPercent = parsed.extraUsedPercent;
  if (typeof parsed.topupBalance === 'number') account.quota.topupBalance = parsed.topupBalance;
  if (typeof parsed.topupTotal === 'number') account.quota.topupTotal = parsed.topupTotal;
  return true;
}

// Pasang wrapper fetch/XHR + __next_f + Turbopack + scan dokumen tertanam
// (muse-switcher MIT) pada slot hidup; kalau subscription.usage tertanam di
// HTML/RSC/script, langsung diterapkan tanpa perlu klik atau hidden view.
async function injectAndScanSlotQuota(account, view) {
  if (!account || account.kind !== 'web' || account.provider === 'gemini') return null;
  if (!view || !view.webContents || view.webContents.isDestroyed()) return null;
  await runInPage(view, quotaInterceptScript(), 3000).catch(() => null);
  if (views.get(account.id) !== view) return null;
  const embedded = await runInPage(view, scanEmbeddedQuotaScript(), 3000).catch(() => null);
  if (embedded && typeof embedded === 'object' && views.get(account.id) === view) {
    const parsed = parseUsageJson(embedded);
    if (parsed && typeof parsed.pct === 'number') {
      const before = quotaSignature(account.quota);
      if (applyWebQuota(account, parsed)) {
        if (quotaSignature(account.quota) !== before) { saveStore(); pushState(); }
        return parsed;
      }
    }
  }
  const intercepted = await readInterceptQuotaFromSlot(account).catch(() => null);
  if (intercepted && views.get(account.id) === view) {
    const before = quotaSignature(account.quota);
    if (applyWebQuota(account, intercepted)) {
      if (quotaSignature(account.quota) !== before) { saveStore(); pushState(); }
      return intercepted;
    }
  }
  return null;
}

function saveQuotaDiag(account, attempts, error = '') {
  if (!account) return null;
  const diag = buildQuotaDiag(attempts, error);
  account.quotaDiag = diag;
  if (error || !attempts.some((a) => typeof a.pct === 'number' && a.pct !== null)) {
    console.error(`[quota] ${account.name || account.id} (${account.provider}): ${summarizeQuotaDiag(diag)}`);
  }
  return diag;
}

// ---------- Kuota realtime: intercept subscription.usage + POST server action ----------
// 1. muse-switcher (MIT): wrapper fetch/XHR + __next_f + scan dokumen tertanam
//    + __haeRefreshBackendQuota (fetchSubscriptionAction) di dalam slot.
// 2. ldjx7/multi-agent-account-manager (Apache-2.0): POST server action
//    `fetchSubscriptionAction` langsung dari main process pakai cookie sesi
//    (bekerja walau slot sedang tidur; discovery action ID dari bundle JS).
// 3. muse2api (MIT): fallback buka dialog Usage dengan klik di slot hidup,
//    potong innerText Usage -> Language.
// 4. Hidden view /settings: HANYA fallback terakhir dengan backoff 3x kosong.
const QUOTA_USAGE_DEBOUNCE_MS = 15000;
const quotaUsageLastTrigger = new Map();
const quotaInterceptInstalled = new Set();
const museSubActionIdByOrigin = new Map();

// Fetch JSON dari URL yang baru saja terlihat di traffic slot — hanya
// same-origin (origin halaman slot), supaya tidak ada request lintas
// situs dari sesi login pengguna.
function fetchUsageJsonScript(url) {
  return `(() => {
    const U = ${JSON.stringify(String(url || ''))};
    return (async () => {
      try {
        if (!U || new URL(U).origin !== location.origin) return { ok: false, url: U, text: '' };
        const r = await fetch(U, { credentials: 'include', headers: { accept: 'application/json' } });
        const text = await r.text();
        return { ok: r.ok, url: U, text: String(text || '').slice(0, 20000) };
      } catch (e) {
        return { ok: false, url: U, text: '' };
      }
    })();
  })()`;
}

function originForAccount(account) {
  const view = views.get(account && account.id);
  try {
    const cur = view && view.webContents && !view.webContents.isDestroyed() ? view.webContents.getURL() : '';
    if (cur && /^https?:\/\//i.test(cur)) return new URL(cur).origin;
  } catch (_) {}
  try {
    return new URL(providerHomeUrl(account)).origin;
  } catch (_) {
    return 'https://muse.ai';
  }
}

// Pola ldjx7 (Apache-2.0): POST server action `fetchSubscriptionAction`
// langsung dari main process memakai cookie sesi partisi akun.
async function fetchSubscriptionActionForAccount(account, opts = {}) {
  if (!account || account.kind !== 'web' || account.provider !== 'muse') return null;
  const origin = opts.origin || originForAccount(account);
  const partition = `persist:hae-${account.id}`;
  let cookieHeader = '';
  try {
    const ses = session.fromPartition(partition);
    if (ses && ses.cookies && typeof ses.cookies.get === 'function') {
      const list = await ses.cookies.get({ url: origin });
      if (Array.isArray(list) && list.length) {
        cookieHeader = list.map((c) => `${c.name}=${c.value}`).join('; ');
      }
    }
  } catch (_) {}
  const isLoopback = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(origin);
  if (!cookieHeader && !isLoopback) return null;

  let actionId = opts.actionId || museSubActionIdByOrigin.get(origin) || '';
  if (!actionId) {
    const view = views.get(account.id);
    if (view && view.webContents && !view.webContents.isDestroyed()) {
      try {
        const fromPage = await runInPage(view, `(() => window.__haeSubActionId || window.__haeLastNextAction || '')()`, 1500);
        if (typeof fromPage === 'string' && /^[0-9a-f]{32,64}$/i.test(fromPage)) actionId = fromPage;
      } catch (_) {}
    }
  }

  try {
    const res = await fetchSubscriptionActionDirect({
      origin,
      cookieHeader,
      actionId,
      fetchFn: opts.fetchFn || globalThis.fetch,
      timeoutMs: opts.timeoutMs || 10000,
    });
    if (res && res.actionId) museSubActionIdByOrigin.set(origin, res.actionId);
    if (res && res.ok && res.parsed && typeof res.parsed.pct === 'number') {
      console.log(`[quota-action] ${account.name || account.id} (${account.provider}): ${res.parsed.pct}% via ${res.source}`);
      return res.parsed;
    }
  } catch (_) {}
  return null;
}

// Pola muse-switcher (MIT): panggil server action dari dalam slot via
// window.__haeRefreshBackendQuota() yang memakai sesi halaman langsung.
async function refreshBackendQuotaInSlot(account) {
  const view = views.get(account && account.id);
  if (!view || !view.webContents || view.webContents.isDestroyed()) return null;
  const origin = originForAccount(account);
  const cachedId = museSubActionIdByOrigin.get(origin) || '';
  try {
    const detail = await runInPage(view, `(async () => {
      try {
        if (typeof window.__haeRefreshBackendQuota === 'function') {
          return await window.__haeRefreshBackendQuota(${JSON.stringify(cachedId)});
        }
      } catch (_) {}
      return null;
    })()`, 8000);
    if (detail && typeof detail === 'object') {
      const parsed = subscriptionDetailToQuota(detail);
      if (parsed && typeof parsed.pct === 'number') return parsed;
    }
  } catch (_) {}
  return null;
}

// Pola muse2api (MIT): fallback buka dialog Usage lewat klik di slot hidup
// (tanpa navigasi URL & tanpa hidden view), lalu parse innerText yang sudah
// dipotong dari baris Usage sampai Language.
async function refreshWebQuotaViaDialogClick(account) {
  const view = views.get(account && account.id);
  if (!view || !view.webContents || view.webContents.isDestroyed()) return null;
  try {
    const curUrl = view.webContents.getURL() || '';
    if (looksLikeLoginPage(curUrl)) return null;
    const res = await runInPage(view, openUsageDialogAndScrapeScript(), 10000);
    if (res && res.ok && typeof res.text === 'string' && res.text.trim()) {
      const parsed = parseWebQuotaText(res.text, account.provider);
      if (parsed && typeof parsed.pct === 'number') {
        console.log(`[quota-dialog] ${account.name || account.id} (${account.provider}): ${parsed.pct}% dari dialog Usage`);
        return parsed;
      }
    }
  } catch (_) {}
  return null;
}

async function onUsageNetworkActivity(account, url, details = null) {
  if (!account || account.kind !== 'web' || account.provider === 'gemini') return;
  const now = Date.now();
  const last = quotaUsageLastTrigger.get(account.id) || 0;
  if (!shouldRefreshQuotaOnUsageActivity(last, now, QUOTA_USAGE_DEBOUNCE_MS)) return;
  quotaUsageLastTrigger.set(account.id, now);
  const view = views.get(account.id);
  const commit = (parsed, tag) => {
    applyWebQuota(account, parsed);
    if (!account.quota) account.quota = {};
    account.quota.lastUsageSeenAt = now;
    console.log(`[quota-live] ${account.name || account.id} (${account.provider}): ${parsed.pct}% dari ${tag}`);
    saveStore();
    pushState();
  };
  if (view) {
    // 1) Untuk endpoint REST usage (GET), ambil JSON same-origin langsung.
    if (looksLikeUsageApiUrl(url)) {
      try {
        const res = await runInPage(view, fetchUsageJsonScript(url), 8000);
        const parsed = res && res.ok && res.text ? parseUsageJson(res.text) : null;
        if (parsed && typeof parsed.pct === 'number') {
          commit(parsed, url);
          return;
        }
      } catch (_) { /* lanjut ke intercept/embedded */ }
    }
    // 2) Untuk POST server action / RSC: wrapper fetch/XHR in-page sudah
    //    menangkap body responsnya ke window.__haeQuotaDetail; beri jeda
    //    singkat agar clone().text() selesai lalu baca hasilnya.
    if (details && looksLikeRscOrServerAction(details)) {
      try {
        await sleep(150);
        const intercepted = await readInterceptQuotaFromSlot(account);
        if (intercepted && typeof intercepted.pct === 'number') {
          commit(intercepted, `${url} (intercept)`);
          return;
        }
      } catch (_) {}
    }
  }
  await maybeRefreshWebQuotaViaUsagePage(account).catch(() => {});
}

function installQuotaUsageInterceptor(account, ses) {
  if (!account || !ses || !ses.webRequest || typeof ses.webRequest.onCompleted !== 'function') return;
  if (quotaInterceptInstalled.has(account.id)) return;
  quotaInterceptInstalled.add(account.id);
  try {
    // Tangkap header `Next-Action` dari POST server action (untuk cache action ID)
    if (typeof ses.webRequest.onBeforeSendHeaders === 'function') {
      ses.webRequest.onBeforeSendHeaders({ urls: ['*://*/*'] }, (details, cb) => {
        try {
          const hdrs = details && details.requestHeaders;
          if (hdrs && typeof hdrs === 'object') {
            for (const k of Object.keys(hdrs)) {
              if (k.toLowerCase() === 'next-action') {
                const v = Array.isArray(hdrs[k]) ? hdrs[k][0] : String(hdrs[k] || '');
                if (/^[0-9a-f]{32,64}$/i.test(v)) {
                  try { museSubActionIdByOrigin.set(new URL(details.url).origin, v); } catch (_) {}
                }
              }
            }
          }
        } catch (_) {}
        try { if (typeof cb === 'function') cb({}); } catch (_) {}
      });
    }
    ses.webRequest.onCompleted({ urls: ['*://*/*'] }, (details) => {
      try {
        // Cocokkan REST usage API DAN POST server-action / RSC Next.js
        // (tetap tolak /api/chat, /completions, /messages, dan main_frame).
        if (!looksLikeUsageNetworkEvent(details)) return;
        onUsageNetworkActivity(account, details.url, details).catch(() => {});
      } catch (_) {}
    });
  } catch (e) {
    console.error('[quota-live] gagal pasang interceptor:', e && e.message ? e.message : e);
  }
}

// Timer dashboard-terbuka (60 dtk): selama dashboard dibuka, baca ulang
// kuota SEMUA akun web dari server (fresh) — tanpa klik manual apa pun.
// BUG 13 Des 07:54 WIB: versi lama hanya me-refresh akun yang kuotanya
// '?' / basi >30 menit. Kuota yang BERUBAH (mis. 86% -> 100% karena
// dipakai) tapi seenAt-nya <30 menit tidak pernah dibaca ulang —
// dashboard terasa "masih perlu refresh" walau angkanya benar saat
// tombol Segarkan ditekan. Jalur fresh hanya memakai pembacaan jaringan
// senyap (scan dokumen -> server action in-page -> POST server action);
// dialog-klik / hidden view TIDAK dipakai di refresh otomatis.
function refreshDashboardQuotas() {
  if (!dashboardOpen) return;
  for (const a of store.accounts) {
    if (a.kind !== 'web' || a.provider === 'gemini') continue;
    maybeRefreshWebQuotaViaUsagePage(a, { fresh: true }).catch(() => {});
  }
}

// ---------- App Nap blocker & Keep-alive sesi/VM + Pemulihan bangun OS (v0.4.6) ----------
// Pastikan powerSaveBlocker 'prevent-app-suspension' selalu aktif selama
// aplikasi berjalan — dipanggil saat ready, saat jendela dipulihkan, dan
// saat macOS bangun tidur / buka kunci layar (powerMonitor resume/unlock-screen).
function ensureAppNapBlocker() {
  try {
    if (!powerSaveBlocker) return false;
    const active = appNapBlockerId !== null &&
      (typeof powerSaveBlocker.isStarted !== 'function' || powerSaveBlocker.isStarted(appNapBlockerId));
    if (active) return true;
    appNapBlockerId = powerSaveBlocker.start('prevent-app-suspension');
    console.log(`[auto-online] App Nap dicegah (powerSaveBlocker id ${appNapBlockerId})`);
    return true;
  } catch (e) {
    console.error('[auto-online] powerSaveBlocker gagal:', e && e.message);
    return false;
  }
}

// Pola muse2api (MIT, engine.py renew_session_http) + ldjx7 (Apache-2.0,
// protocol_muse.rs /api/hatch/vm/wake): perpanjang sesi & bangunkan VM cloud
// untuk akun Muse yang SEDANG BANGUN (tidak pernah menyentuh akun tidur!).
async function keepAliveMuseSlot(account, { force = false } = {}) {
  if (!account || account.kind !== 'web') return null;
  const view = views.get(account.id);
  const isLoaded = !!(view && view.webContents && !view.webContents.isDestroyed());
  if (!isLoaded) return null;
  const isCrashed = !!(view.webContents.isCrashed() || crashedSlotIds.has(account.id));
  const isLoading = !!(typeof view.webContents.isLoading === 'function' && view.webContents.isLoading());
  const url = (() => { try { return view.webContents.getURL() || ''; } catch (_) { return ''; } })();
  if (!shouldRunSessionKeepAlive({
    provider: account.provider,
    isLoaded,
    isCrashed,
    isLoading,
    url,
    lastKeepAliveAtMs: lastSessionKeepAliveAt.get(account.id) || 0,
    force,
  })) {
    return null;
  }
  lastSessionKeepAliveAt.set(account.id, Date.now());
  const res = await runInPage(view, museSessionKeepAliveScript(), 12000).catch(() => null);
  if (res && typeof res === 'object') {
    if (res.authExpired) {
      console.warn(`[keepalive] ${account.name || account.id}: /api/session 401 (butuh login ulang)`);
    } else if (res.ok) {
      console.log(`[keepalive] ${account.name || account.id}: sesi segar (vm=${res.vmState || '?'}${res.wakeRequested ? ', vm/wake ok' : ''})`);
    }
  }
  return res;
}

// Sapuan berkala tiap 10 menit (pola muse2api _keepalive_loop) ke SEMUA akun
// Muse yang sedang bangun — jeda 500ms antar akun agar tidak burst bersamaan.
// Akun yang ditidurkan manual (tidak ada di `views`) TIDAK pernah disentuh.
async function runSessionKeepAliveSweep({ force = false } = {}) {
  if (!win || win.isDestroyed()) return;
  for (const a of store.accounts) {
    if (!a || a.kind !== 'web' || a.provider !== 'muse') continue;
    if (!views.has(a.id)) continue; // akun tidur manual -> lewati
    await keepAliveMuseSlot(a, { force }).catch(() => {});
    if (SESSION_KEEPALIVE_STAGGER_MS > 0) await sleep(SESSION_KEEPALIVE_STAGGER_MS);
  }
}

// Nudge lunak ke slot bangun (pola muse-switcher wakeGroupWebViewJs +
// ldjx7 wake_and_settle_group_webview): kirim event visibilitychange/focus/
// pageshow/online supaya WebSocket SPA langsung menyambung ulang tanpa reload.
async function nudgeAwakeSlot(account, { wakeVm = false } = {}) {
  if (!account || account.kind !== 'web') return null;
  const view = views.get(account.id);
  if (!view || !view.webContents || view.webContents.isDestroyed()) return null;
  if (view.webContents.isCrashed() || crashedSlotIds.has(account.id)) return null;
  const res = await runInPage(view, wakeAndSettleScript(), 3000).catch(() => null);
  if (wakeVm && account.provider === 'muse') {
    await keepAliveMuseSlot(account, { force: true }).catch(() => {});
  }
  return res;
}

// Pemulihan pasca OS bangun tidur / layar dibuka (pola muse-switcher
// NSWorkspace.didWakeNotification + screensDidWakeNotification):
// debounced 2,5 detik supaya Wi-Fi/jaringan selesai tersambung dulu, lalu
// pastikan App Nap blocker hidup, nudge semua slot bangun, wake VM Muse,
// dan jalankan probe segera. Akun yang ditidurkan manual tetap tidur.
function scheduleWakeRecovery(reason = 'resume') {
  ensureAppNapBlocker();
  if (wakeRecoveryTimer) {
    clearTimeout(wakeRecoveryTimer);
    wakeRecoveryTimer = null;
  }
  wakeRecoveryTimer = setTimeout(async () => {
    wakeRecoveryTimer = null;
    if (!win || win.isDestroyed()) return;
    console.log(`[auto-online] pemulihan pasca ${reason} untuk ${views.size} slot bangun`);
    ensureAppNapBlocker();
    layoutViews();
    for (const a of store.accounts) {
      if (!a || a.kind !== 'web' || !views.has(a.id)) continue;
      await nudgeAwakeSlot(a, { wakeVm: a.provider === 'muse' }).catch(() => {});
    }
    await probeAllBotStatus().catch(() => {});
  }, WAKE_RECOVERY_DELAY_MS);
}

// ---------- Probe status kerja 5 detik (v0.4.4-dev, muse-switcher) ----------
// Sebelumnya status "Bekerja" hanya muncul kalau HaeMuse sendiri yang
// kirim (cuSending/slotSending) — akun yang membalas dari slotnya sendiri
// / dari aplikasi Muse tampak "Diam" di sidebar. Sekarang tiap 5 detik
// semua view yang sudah load di-probe ringan (tombol Stop + kata status,
// <1 ms ala lightBotStatusProbeJs) dan hasilnya jadi botState per akun.
// Satu executeJavaScript per view sekaligus membaca window.__haeQuotaDetail
// dari wrapper in-page — kuota ikut mengalir tanpa request tambahan.
function probeSlotScript() {
  return `(async () => {
    const bot = ${botStatusProbeScript()};
    let quota = null;
    try { quota = window.__haeQuotaDetail || null; } catch (_) {}
    // v0.4.6: bukti hidup halaman — probe lama cuma membaca tombol Stop,
    // halaman stall/blank tetap menjawab 'idle' sehingga slot mati tidak
    // pernah ketahuan. Sekarang juga membaca URL (chrome-error://), status
    // WebSocket (__haeWsState), dan banner offline/reconnecting.
    let alive = { alive: true, bodyLen: -1, url: '', ws: null, disconnectedUi: false };
    try { alive = ${slotAliveScript()}; } catch (_) {}
    return {
      bot,
      quota,
      bodyLen: alive.bodyLen,
      url: alive.url,
      ws: alive.ws || null,
      disconnectedUi: !!alive.disconnectedUi,
    };
  })()`;
}

function notifyWorkingDone(account) {
  try {
    if (!Notification || !Notification.isSupported()) return;
    const n = new Notification({
      title: 'HaeMuse — balasan selesai',
      body: `${account.name || account.id} selesai membalas.`,
      silent: true,
    });
    n.show();
  } catch (_) {}
}

async function probeAllBotStatus() {
  if (!win || win.isDestroyed()) return;
  const nowStart = Date.now();
  if (probeRunning && (nowStart - probeRunningSince < 45000)) return;
  probeRunning = true;
  probeRunningSince = nowStart;
  lastProbeAt = nowStart;
  try {
    for (const a of store.accounts) {
      if (!a || a.kind !== 'web') continue;
      const view = views.get(a.id);
      if (!view || view.webContents.isDestroyed()) continue;
      // v0.4.6 auto online: pulihkan slot mati — crash -> buat ulang total,
      // halaman stall/blank/error/WS-mati -> reload. JANGAN ganggu kiriman
      // yang sedang jalan (live set slotSending/cuSending — dibersihkan di
      // finally, jadi 'wait' selalu berbatas), dan beri jeda 60 detik antar
      // pemulihan (backoff) supaya tidak reload berulang kalau jaringan down.
      // 'working' dari botState SENGAJA tidak dipakai sebagai guard untuk
      // crash: itu status turunan DOM yang sudah mati — kalau dipakai, slot
      // yang crash persis saat membalas tidak pernah pulih (deadlock).
      const sendingNow = slotSending.has(a.id) || cuSending.has(a.id);
      const workingNow = (a.botState || 'idle') === 'working';
      const recoverDeadSlot = async (reason, crashed) => {
        const action = pickDeadSlotRecovery({
          crashed,
          sending: sendingNow,
          lastRecoverAtMs: lastDeadReloadAt.get(a.id) || 0,
        });
        if (action === 'wait') return false;
        if (action === 'recreate') {
          try { await recreateDeadSlot(a); } catch (_) { return false; }
          console.log(`[probe] slot ${a.id} dibuat ulang otomatis (${reason})`);
          return true;
        }
        if (workingNow) return false;
        const curUrl = (() => { try { return view.webContents.getURL() || ''; } catch (_) { return ''; } })();
        try {
          if (isDeadSlotUrl(curUrl)) {
            const restoreUrl = isSafeRestoreUrl(a.hibernation && a.hibernation.lastUrl, a.provider)
              ? a.hibernation.lastUrl
              : providerHomeUrl(a);
            view.webContents.loadURL(restoreUrl);
          } else {
            view.webContents.reload();
          }
        } catch (_) { return false; }
        slotReady.set(a.id, false);
        probeFailCount.set(a.id, 0);
        slotDisconnectedSince.delete(a.id);
        slotNudgedForOutage.delete(a.id);
        lastDeadReloadAt.set(a.id, Date.now());
        console.log(`[probe] slot ${a.id} di-reload otomatis (${reason})`);
        return true;
      };
      // Renderer crash: jangan buang waktu probe ke halaman mati — pulihkan
      // langsung di tick ini (kecuali sedang mengirim / backoff).
      if (view.webContents.isCrashed() || crashedSlotIds.has(a.id)) {
        await recoverDeadSlot('renderer crash', true);
        continue;
      }
      let res = null;
      try {
        res = await runInPage(view, probeSlotScript(), 3000);
      } catch (_) { res = { ok: false }; }
      // v0.4.6: probe tidak bisa bicara dengan halaman (timeout/inject-error).
      // JANGAN ubah botState (status basi lebih baik daripada flip palsu),
      // tapi hitung — 3x gagal berturut-turut = slot mati -> reload otomatis.
      if (!res || typeof res !== 'object' || res.ok === false || typeof res.bot !== 'string') {
        const fails = (probeFailCount.get(a.id) || 0) + 1;
        probeFailCount.set(a.id, fails);
        if (fails >= DEAD_SLOT_PROBE_FAILS) {
          await recoverDeadSlot(`probe gagal ${fails}x berturut-turut`, false);
        }
        continue;
      }
      probeFailCount.set(a.id, 0);
      // v0.4.6: halaman kosong / chrome-error:// / about:blank padahal view
      // sudah cukup umur = slot mati -> reload otomatis.
      const viewAgeMs = Date.now() - (viewCreatedAt.get(a.id) || Date.now());
      if (typeof res.bodyLen === 'number' || typeof res.url === 'string') {
        if (shouldAutoReloadDeadSlot({
          failCount: 0,
          bodyLen: typeof res.bodyLen === 'number' ? res.bodyLen : -1,
          viewAgeMs,
          url: typeof res.url === 'string' ? res.url : '',
        })) {
          await recoverDeadSlot(`halaman mati (url=${res.url || '?'}, body=${res.bodyLen}, umur=${Math.round(viewAgeMs / 1000)} dtk)`, false);
          continue;
        }
      }
      // v0.4.6: pantau WebSocket putus & banner offline/reconnecting di latar.
      // 15 dtk pertama -> nudge lunak (focus/visibilitychange/online + wake VM
      // Muse) agar reconnect tanpa bongkar DOM; 45 dtk tetap putus -> reload.
      const wsInfo = res.ws && typeof res.ws === 'object' ? res.ws : null;
      const wsDeadNow = !!(wsInfo && wsInfo.openedCount > 0 && wsInfo.openCount === 0);
      const disconnUiNow = !!res.disconnectedUi;
      if (wsDeadNow || disconnUiNow) {
        const nowTs = Date.now();
        if (!slotDisconnectedSince.has(a.id)) slotDisconnectedSince.set(a.id, nowTs);
        const since = slotDisconnectedSince.get(a.id);
        const elapsedDown = Math.max(0, nowTs - since);
        const connAction = pickConnectionRecovery({
          wsDeadMs: wsDeadNow ? elapsedDown : 0,
          disconnectedMs: disconnUiNow ? elapsedDown : 0,
          nudged: slotNudgedForOutage.has(a.id),
          sending: sendingNow,
          working: workingNow,
          lastRecoverAtMs: lastDeadReloadAt.get(a.id) || 0,
          nowMs: nowTs,
        });
        if (connAction === 'nudge') {
          slotNudgedForOutage.add(a.id);
          console.log(`[probe] slot ${a.id} koneksi putus ${Math.round(elapsedDown / 1000)} dtk — kirim wake nudge${a.provider === 'muse' ? ' + vm/wake' : ''}`);
          nudgeAwakeSlot(a, { wakeVm: a.provider === 'muse' }).catch(() => {});
        } else if (connAction === 'reload') {
          await recoverDeadSlot(`koneksi/WebSocket putus ${Math.round(elapsedDown / 1000)} dtk`, false);
          continue;
        }
      } else {
        slotDisconnectedSince.delete(a.id);
        slotNudgedForOutage.delete(a.id);
      }
      let changed = false;
      // Probe gagal (timeout/inject-error) -> JANGAN ubah botState: flip
      // working -> idle palsu lebih buruk daripada status basi 5 detik.
      if (typeof res.bot === 'string') {
        const sending = slotSending.has(a.id) || cuSending.has(a.id);
        const next = normalizeBotState(res.bot, sending);
        const prev = a.botState || 'idle';
        if (next !== prev) {
          a.botState = next;
          a.botStateAt = Date.now();
          changed = true;
          if (shouldNotifyWorkingDone(prev, next, a.id === activeId)) notifyWorkingDone(a);
          // v0.4.4 realtime (13 Des 07:54 WIB): working -> idle = balasan
          // selesai = kuota baru saja terpakai. Segarkan angka kuota dari
          // server (fresh, throttle 60 dtk di dalamnya) supaya dashboard /
          // sidebar berubah sendiri dalam hitungan detik, tanpa klik
          // refresh. Fire-and-forget: jangan tahan probe 5 detik.
          if (prev === 'working' && next === 'idle' && a.provider !== 'gemini') {
            maybeRefreshWebQuotaViaUsagePage(a, { fresh: true }).catch(() => {});
          }
          // View yang mulai bekerja harus tetap render (lihat layoutViews).
          if (next === 'working') applyVisibility();
        }
      }
      // Kuota dari wrapper in-page — pipeline SAMA (applyWebQuota -> pushState).
      // Bandingkan signature lengkap (termasuk resetText & additionalTokensText)
      // agar update topup/reset ikut ter-push meski % utama tidak berubah.
      if (res.quota && typeof res.quota === 'object') {
        const parsed = subscriptionDetailToQuota(res.quota);
        if (typeof parsed.pct === 'number') {
          const beforeSig = quotaSignature(a.quota);
          if (applyWebQuota(a, parsed)) {
            if (quotaSignature(a.quota) !== beforeSig) changed = true;
          }
        }
      }
      if (changed) {
        saveStore();
        pushState();
      }
    }
  } finally {
    probeRunning = false;
  }
}

// Akar bug v0.4.1 (bukti 12 Des 22:15 WIB): data kuota Muse ADA di halaman
// Pengaturan → Umum → Penggunaan ("Paket gratis 86% digunakan"), tapi
// scraper cuma membaca halaman chat yang sedang dibuka slot — di sana tidak
// ada angka kuota sama sekali, jadi refresh berkali-kali tetap '?'/UNKNOWN
// meski akun sudah login dan Chat Utama jalan.
// Perbaikan v0.4.4: JALUR UTAMA adalah (1) intercept JSON subscription.usage
// + scan dokumen tertanam (muse-switcher MIT), (2) POST server action
// fetchSubscriptionAction langsung pakai cookie sesi (ldjx7 Apache-2.0),
// (3) fallback buka dialog Usage dengan klik di slot hidup (muse2api MIT).
// Fungsi di bawah ini — hidden view ke halaman Usage — HANYA fallback
// terakhir, dan DILEWATI setelah 3x halaman kosong 0 karakter (bukti
// Diagnosa 13 Des 05:30 WIB: /settings mengembalikan halaman kosong
// untuk kedua akun; Usage bukan rute, datanya dari JSON).
function scrapeQuotaTextScript() {
  return `(() => {
    const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
    const parts = [norm((document.body && document.body.innerText) || '')];
    for (const el of document.querySelectorAll(
      '[role="dialog"], [class*="usage" i], [class*="plan" i], [class*="settings" i]')) {
      const t = norm(el.innerText || '');
      if (t && t.length > 3 && parts.indexOf(t) === -1) parts.push(t);
    }
    return { ok: true, url: String(location.href || ''), text: parts.join('\\n').slice(0, 16000) };
  })()`;
}

async function refreshWebQuotaViaUsagePage(account, usageUrlsOverride) {
  const empty = { parsed: null, url: '', attempts: [], diag: null };
  if (!account || account.kind !== 'web') return empty;
  if (account.provider === 'gemini') return empty; // Gemini: status saja
  const prov = providerInfo(account);
  const urls = usageUrlsOverride || (prov && prov.usageUrls) || [];
  if (!urls.length) return empty;
  const partition = `persist:hae-${account.id}`;
  const allAttempts = [];
  let qview = null;
  try {
    qview = new WebContentsView({
      webPreferences: { partition, contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    try { qview.webContents.setBackgroundThrottling(false); } catch (_) {}
    // Tidak ditambahkan ke contentView -> tidak terlihat & tidak mengganggu
    // layout; webContents tetap bisa load + executeJavaScript.
    for (const u of urls) {
      let loadError = '';
      try {
        // loadURL() sendiri sudah menunggu halaman selesai dimuat — JANGAN
        // panggil waitForLoad() sesudahnya: did-finish-load sudah lewat saat
        // listener dipasang, jadi waitForLoad menunggu timeout penuh (30 dtk
        // per URL) sebelum polling mulai. Polling di bawah yang menutup
        // jeda load + render SPA.
        await qview.webContents.loadURL(u);
      } catch (e) {
        loadError = String((e && e.message) || e || 'gagal memuat halaman');
      }
      const finalUrl = (() => {
        try { return qview.webContents.getURL() || u; } catch (_) { return u; }
      })();
      if (loadError) {
        allAttempts.push({ url: u, finalUrl, text: '', error: loadError });
        continue; // coba URL kandidat berikutnya
      }
      // Terlempar ke halaman login -> sesi tidak ikut / perlu login ulang;
      // polling halaman login tidak ada gunanya.
      if (looksLikeLoginPage(finalUrl)) {
        allAttempts.push({ url: u, finalUrl, text: '', error: 'terlempar ke halaman login' });
        break;
      }
      let clickedUsage = false;
      const polled = await pollScrapeForQuota(
        () => runInPage(qview, scrapeQuotaTextScript(), 8000).catch(() => null),
        account.provider,
        {
          maxWaitMs: 12000,
          onEmpty: async () => {
            // Sekali saja per URL: kalau ini halaman Settings tapi seksi
            // Usage belum tampil, klik tab "Penggunaan"/"General".
            if (clickedUsage) return;
            clickedUsage = true;
            await runInPage(qview, clickUsageSectionScript(), 5000).catch(() => null);
          },
        },
      );
      for (const a of polled.attempts) {
        allAttempts.push({
          url: u, finalUrl: a.finalUrl || finalUrl, text: a.text, pct: a.pct, error: a.error,
        });
      }
      if (polled.parsed) {
        hiddenViewEmptyFails.delete(account.id); // sekali berhasil, backoff reset
        const diag = saveQuotaDiag(account, allAttempts, '');
        // Bentuk kembali HARUS { parsed, ... } seperti `empty` di atas
        // dan jalur gagal di bawah — maybeRefresh membaca `via.parsed`.
        return { parsed: polled.parsed, url: polled.url || finalUrl, attempts: allAttempts, diag };
      }
      // URL kandidat berikutnya.
    }
    // Backoff hidden-view: kalau SEMUA attempt mengembalikan teks kosong
    // (0 karakter — bukti Diagnosa 13 Des 05:30 WIB), hitung sebagai satu
    // kegagalan kosong beruntun; begitu ada teks, reset. Setelah 3x,
    // maybeRefresh melewati jalur ini (shouldSkipHiddenView).
    const allEmpty = allAttempts.length > 0 && allAttempts.every((a) => !a.error && !((a.text || '').trim()));
    if (allEmpty) hiddenViewEmptyFails.set(account.id, (hiddenViewEmptyFails.get(account.id) || 0) + 1);
    else if (allAttempts.some((a) => (a.text || '').trim())) hiddenViewEmptyFails.delete(account.id);
    const diag = saveQuotaDiag(account, allAttempts, 'angka kuota tidak muncul di halaman Usage');
    return { parsed: null, url: '', attempts: allAttempts, diag };
  } finally {
    try { if (qview) qview.webContents.destroy(); } catch (_) {}
  }
}

// Anti-duplikat + throttle untuk pemicu otomatis (slot load / buka dashboard):
// satu akun tidak di-scrape lebih dari 1x per 60 detik kecuali force.
const quotaRefreshInflight = new Map();
const quotaRefreshLastAt = new Map();
// Hitung kegagalan hidden-view beruntun yang mengembalikan halaman kosong
// (0 karakter) per akun — dipakai backoff shouldSkipHiddenView().
const hiddenViewEmptyFails = new Map();

// JALUR UTAMA kuota (v0.4.4): baca cache intercept JSON subscription.usage
// dari slot HIDUP — wrapper fetch/XHR menyimpan window.__haeQuotaDetail
// (+ localStorage) tiap respons mengandung usage. Tanpa navigasi, tanpa
// hidden view, tanpa mengganggu chat. Kembalikan parsed atau null.
async function readInterceptQuotaFromSlot(account) {
  const view = views.get(account && account.id);
  if (!view || !view.webContents || view.webContents.isDestroyed()) return null;
  let detail = null;
  try {
    detail = await runInPage(view, `(() => {
      try {
        if (window.__haeQuotaDetail && typeof window.__haeQuotaDetail === 'object') return window.__haeQuotaDetail;
        const c = localStorage.getItem('__hae_cached_quota_detail__');
        if (c) { const d = JSON.parse(c); if (d && typeof d === 'object') return d; }
      } catch (_) {}
      return null;
    })()`, 3000);
  } catch (_) { return null; }
  if (!detail || typeof detail !== 'object') return null;
  // Cache basi (>30 menit) jangan dipakai — biar jalur lain yang coba.
  if (detail.fetchedAt && (Date.now() - Number(detail.fetchedAt) > 30 * 60 * 1000)) return null;
  const parsed = subscriptionDetailToQuota(detail);
  return (parsed && typeof parsed.pct === 'number') ? parsed : null;
}

async function maybeRefreshWebQuotaViaUsagePage(account, opts = {}) {
  if (!account || account.kind !== 'web' || account.provider === 'gemini') return null;
  const force = !!opts.force;
  // fresh (13 Des 07:54 WIB — dashboard benar-benar realtime): baca ulang
  // dari SERVER, bukan cache intercept. Cache __haeQuotaDetail hanya
  // diperbarui saat slot sendiri fetch usage — kuota yang berubah karena
  // dipakai tidak masuk cache itu, jadi refresh non-force yang menerima
  // cache <30 menit selalu mengembalikan angka LAMA dan dashboard terasa
  // "masih perlu refresh". Mode fresh melewati short-circuit cache dan
  // hanya memakai pembacaan jaringan senyap (scan dokumen -> server
  // action in-page -> POST server action); dialog-klik / hidden view
  // TIDAK dipakai di refresh otomatis (mengganggu slot / berat).
  const fresh = !!opts.fresh;
  if (!force) {
    const last = quotaRefreshLastAt.get(account.id) || 0;
    if (Date.now() - last < 60 * 1000) return null;
  }
  if (quotaRefreshInflight.has(account.id)) return quotaRefreshInflight.get(account.id);
  const job = (async () => {
    quotaRefreshLastAt.set(account.id, Date.now());
    const finish = (parsed) => {
      applyWebQuota(account, parsed);
      saveStore();
      pushState();
      return parsed;
    };
    const slotView = views.get(account.id);

    // 0) JALUR UTAMA 1 (muse-switcher MIT): intercept JSON subscription.usage
    //    + scan dokumen tertanam (__next_f / __NEXT_DATA__ / inline <script>)
    //    + panggil server action in-page (__haeRefreshBackendQuota).
    //    Mode fresh melewati cache intercept (bisa basi sampai 30 menit).
    if (!force && !fresh) {
      try {
        const intercepted = await readInterceptQuotaFromSlot(account);
        if (intercepted) return finish(intercepted);
      } catch (_) {}
    }
    if (slotView && slotView.webContents && !slotView.webContents.isDestroyed()) {
      try {
        const embeddedObj = await runInPage(slotView, scanEmbeddedQuotaScript(), 3000);
        const embeddedParsed = embeddedObj && typeof embeddedObj === 'object' ? parseUsageJson(embeddedObj) : null;
        if (embeddedParsed && typeof embeddedParsed.pct === 'number') return finish(embeddedParsed);
      } catch (_) {}
      try {
        const backendParsed = await refreshBackendQuotaInSlot(account);
        if (backendParsed) return finish(backendParsed);
      } catch (_) {}
    }

    // 1) JALUR UTAMA 2 (ldjx7 Apache-2.0): POST server action
    //    fetchSubscriptionAction langsung dari main process pakai cookie sesi
    //    (bekerja walau slot sedang tidur / tanpa hidden view).
    try {
      const directParsed = await fetchSubscriptionActionForAccount(account);
      if (directParsed) return finish(directParsed);
    } catch (_) {}

    // Mode fresh berhenti di sini: jalur di bawah (dialog-klik / hidden
    // view) mengganggu slot atau berat — hanya untuk refresh manual
    // (force) atau pengisian awal. Nilai lama dipertahankan kalau semua
    // jalur senyap gagal; dashboard tetap menampilkan angka terakhir.
    if (fresh) {
      saveStore();
      pushState();
      return null;
    }

    // Jika force dan jalur jaringan tidak tersedia, tetap terima cache intercept
    // yang valid daripada membiarkan kuota jadi '?'.
    if (force) {
      try {
        const intercepted = await readInterceptQuotaFromSlot(account);
        if (intercepted) return finish(intercepted);
      } catch (_) {}
    }

    // 2) Kalau slot akun ini SENDIRI sedang dibuka di halaman
    //    Settings/Usage, scrape slot itu langsung (polling).
    try {
      const curUrl = slotView && slotView.webContents ? slotView.webContents.getURL() : '';
      if (slotView && looksLikeUsagePage(curUrl)) {
        const polled = await pollScrapeForQuota(
          () => runInPage(slotView, scrapeQuotaTextScript(), 8000).catch(() => null),
          account.provider,
          { maxWaitMs: 10000 },
        );
        if (polled.parsed) {
          saveQuotaDiag(account, polled.attempts, '');
          return finish(polled.parsed);
        }
        saveQuotaDiag(account, polled.attempts, 'slot di halaman Usage tapi angkanya tidak muncul');
      }
    } catch (_) { /* lanjut ke dialog-klik */ }

    // 3) FALLBACK (muse2api MIT): buka dialog Usage lewat klik di slot hidup
    //    (bukan navigasi URL /settings), potong innerText Usage -> Language.
    if (slotView && slotView.webContents && !slotView.webContents.isDestroyed()) {
      try {
        const viaDialog = await refreshWebQuotaViaDialogClick(account);
        if (viaDialog) return finish(viaDialog);
      } catch (_) {}
    }

    // 4) FALLBACK TERAKHIR (terbukti mati di muse.ai: halaman kosong 0 char):
    //    hidden view ke /settings dengan backoff 3x kosong berturut-turut.
    if (shouldSkipHiddenView(hiddenViewEmptyFails.get(account.id) || 0)) {
      saveQuotaDiag(account, [], 'jalur hidden-view /settings dilewati (halaman kosong 0 karakter 3x berturut-turut) — kuota dibaca dari intercept JSON / server action / dialog Usage');
      saveStore();
      pushState();
      return null;
    }
    const via = await refreshWebQuotaViaUsagePage(account);
    if (via && via.parsed) return finish(via.parsed);
    saveStore();
    pushState();
    return null;
  })();
  quotaRefreshInflight.set(account.id, job);
  try {
    return await job;
  } finally {
    quotaRefreshInflight.delete(account.id);
  }
}

async function refreshOneWebQuota(account) {
  if (!account || account.kind !== 'web') return { ok: false, reason: 'bukan akun web' };
  const hadView = views.has(account.id);
  let view = views.get(account.id) || null;
  if (!view) {
    try {
      const ensured = await ensureView(account);
      view = ensured.view;
    } catch (_) { view = null; }
  }
  if (!view) return { ok: false, reason: 'slot tidak bisa dibuka — cek koneksi / login' };
  await refreshWebMeta(account, view).catch(() => {});
  // Refresh manual HARUS baca ulang (force: true) melalui jalur lengkap:
  // scan dokumen -> __haeRefreshBackendQuota -> POST server action -> dialog-klik -> hidden view.
  if (account.provider !== 'gemini') {
    await maybeRefreshWebQuotaViaUsagePage(account, { force: true }).catch(() => null);
  }
  saveStore();
  pushState();
  const pct = account.quota && typeof account.quota.pct === 'number' ? account.quota.pct : null;
  return {
    ok: true,
    wokeUp: !hadView,
    pct,
    note: pct === null ? (account.quota && account.quota.quotaNote) || 'kuota tidak terbaca' : '',
    diag: account.quotaDiag || null,
  };
}

ipcMain.handle('quota:refreshAll', async () => {
  const results = [];
  for (const a of store.accounts) {
    if (a.kind === 'web') {
      results.push(await refreshOneWebQuota(a).catch((e) => ({ ok: false, reason: String(e && e.message || e) })));
    }
  }
  pushState();
  const okCount = results.filter((r) => r.ok).length;
  const found = results.filter((r) => r.ok && typeof r.pct === 'number').length;
  return { ok: true, refreshed: results.length, okCount, found, results };
});

ipcMain.handle('account:reload', (_e, { id }) => {
  const view = views.get(id);
  if (view) view.webContents.reload();
  return !!view;
});

ipcMain.handle('account:home', (_e, { id }) => {
  const a = findAccount(id);
  const view = views.get(id);
  if (view && a) view.webContents.loadURL(providerHomeUrl(a));
  return !!view;
});

ipcMain.handle('account:confirmLogin', async (_e, { id }) => {
  const a = findAccount(id);
  if (!a || a.kind !== 'web') return false;
  a.loginState = 'ready';
  const view = views.get(id);
  if (view) await refreshWebMeta(a, view).catch(() => {});
  saveStore();
  pushState();
  return true;
});

ipcMain.handle('account:refreshQuota', async (_e, { id }) => {
  const a = findAccount(id);
  if (!a || a.kind !== 'web') return { ok: false, reason: 'akun tidak ditemukan / bukan akun web' };
  return refreshOneWebQuota(a);
});

ipcMain.handle('overlay:set', (_e, { open }) => {
  overlayOpen = !!open;
  applyVisibility();
  return true;
});

ipcMain.handle('view:set', (_e, { mode }) => {
  chatUtamaOpen = mode === 'chat-utama';
  dashboardOpen = mode === 'dashboard';
  applyVisibility();
  pushState();
  // v0.4.3: buka dashboard = momen paling wajar untuk cek kuota.
  // v0.4.4 realtime (13 Des 07:54 WIB): baca ulang SEMUA akun web dari
  // server (fresh, throttle 60 dtk per akun di dalamnya) supaya angka
  // yang tampil langsung terbaru — bukan cuma akun '?' / basi >30 menit.
  if (dashboardOpen) {
    for (const a of store.accounts) {
      if (a.kind !== 'web' || a.provider === 'gemini') continue;
      maybeRefreshWebQuotaViaUsagePage(a, { fresh: true }).catch(() => {});
    }
  }
  return true;
});

// ---------- Akun API IPCs ----------
ipcMain.handle('api:testConnection', (_e, opts) => testApiConnection(opts || {}));

ipcMain.handle('api:pickProjectDir', async (_e, { accountId }) => {
  const prevOverlay = overlayOpen;
  overlayOpen = true;
  applyVisibility();
  try {
    const res = await dialog.showOpenDialog(win, {
      title: 'Pilih Folder Proyek Lokal (Khusus Akun API)',
      properties: ['openDirectory'],
    });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) {
      return { ok: false, canceled: true };
    }
    const dir = res.filePaths[0];
    if (accountId) {
      const a = findAccount(accountId);
      if (a && a.kind === 'api') {
        a.projectDir = dir;
        saveStore();
        pushState();
      }
    }
    return { ok: true, dir };
  } finally {
    overlayOpen = prevOverlay;
    applyVisibility();
  }
});

ipcMain.handle('api:clearProjectDir', (_e, { accountId }) => {
  const a = findAccount(accountId);
  if (!a || a.kind !== 'api') return false;
  a.projectDir = '';
  saveStore();
  pushState();
  return true;
});

ipcMain.handle('api:listProjectFiles', (_e, { accountId, query }) => {
  const a = findAccount(accountId);
  if (!a || a.kind !== 'api' || !a.projectDir) return [];
  return listProjectFiles(a.projectDir, query || '', 25);
});

ipcMain.handle('api:setModel', (_e, { accountId, model }) => {
  const a = findAccount(accountId);
  if (!a || a.kind !== 'api') return false;
  const m = String(model || '').trim();
  if (!m) return false;
  a.model = m;
  if (!a.cachedModels.includes(m)) a.cachedModels.unshift(m);
  saveStore();
  pushState();
  return true;
});

ipcMain.handle('api:setReasoningEffort', (_e, { accountId, effort }) => {
  const a = findAccount(accountId);
  if (!a || a.kind !== 'api') return false;
  if (!REASONING_EFFORTS.includes(effort)) return false;
  a.reasoningEffort = effort;
  saveStore();
  pushState();
  return true;
});

// ---------- Orca: Hot-Swap Akun Tanpa Kehilangan Konteks ----------
ipcMain.handle('hotswap:run', async (_e, { fromAccountId, toAccountId, draftText, attachedFiles } = {}) => {
  const fromAcc = findAccount(fromAccountId);
  const toAcc = findAccount(toAccountId);
  if (!toAcc) return { ok: false, error: 'Akun tujuan tidak ditemukan.' };
  const sourceMsgs = fromAcc && fromAcc.kind === 'api'
    ? getApiChatList(fromAcc.id)
    : store.chatUtama.transcript;
  const handoff = buildHandoffContext({
    fromAccount: fromAcc,
    toAccount: toAcc,
    messages: sourceMsgs,
    draftText: draftText || '',
    attachedFiles: attachedFiles || [],
  });
  pendingHandoffs.set(toAcc.id, handoff);
  activeId = toAcc.id;
  chatUtamaOpen = false;
  dashboardOpen = false;
  const now = Date.now();
  toAcc.lastOpenedAt = now;
  toAcc.lastActiveAt = now;
  store.monitor = recordActivity(store.monitor, 'open', { accountId: toAcc.id }, now);
  if (toAcc.kind === 'web' && !views.has(toAcc.id) && !(toAcc.hibernation && toAcc.hibernation.hibernatedAt)) {
    await createView(toAcc);
  }
  saveStore();
  layoutViews();
  applyVisibility();
  pushState();
  return { ok: true, handoff };
});

ipcMain.handle('hotswap:clear', (_e, { accountId }) => {
  pendingHandoffs.delete(accountId);
  pushState();
  return true;
});

// ---------- Orca: Scheduled Automations Terlihat & Aman ----------
async function executeAutomation(auto) {
  if (!auto || runningAutomations.has(auto.id)) {
    return { ok: false, status: 'busy', summary: 'Automasi sedang berjalan.' };
  }
  const account = findAccount(auto.accountId);
  if (!account) {
    return { ok: false, status: 'error', summary: 'Akun target sudah dihapus.' };
  }
  // Keamanan wajib: tolak pembayaran / hapus data / password / OTP tanpa pengecualian!
  const safety = checkAutomationSafety(auto, store.settings.autoApprove);
  const now = Date.now();
  if (!safety.ok) {
    auto.lastRunAt = now;
    auto.lastStatus = safety.status;
    auto.nextRunAt = auto.enabled ? computeNextRunAt(auto, now) : null;
    auto.runHistory.push({
      ts: now,
      status: safety.status,
      summary: safety.reason,
    });
    if (auto.runHistory.length > 20) auto.runHistory = auto.runHistory.slice(-20);
    account.persona = normalizePersona({
      ...(account.persona || {}),
      needsYou: true,
      needsYouReason: safety.reason,
    }, account.name);
    saveStore();
    pushState();
    return { ok: false, status: safety.status, summary: safety.reason };
  }

  runningAutomations.add(auto.id);
  try {
    let summary = '';
    let tokens = 0;
    let costUsd = 0;
    let ok = false;

    if (account.kind === 'api') {
      const res = await streamApiCompletion({
        account,
        messages: [{ role: 'user', content: auto.prompt }],
      });
      ok = true;
      tokens = (res.inTokens || 0) + (res.outTokens || 0);
      costUsd = res.costUsd || 0;
      recordApiUsage(account, res.inTokens, res.outTokens, costUsd);
      summary = (res.text || 'Selesai tanpa teks').slice(0, 140);
    } else {
      const r = await sendToAccount(account, auto.prompt, { session: 'active' });
      ok = !!(r && r.ok);
      summary = ok ? 'Terkirim ke slot web.' : (r && (r.hint || r.step)) || 'Gagal mengirim ke slot web.';
    }

    const doneAt = Date.now();
    auto.lastRunAt = doneAt;
    auto.lastStatus = ok ? 'ok' : 'error';
    auto.nextRunAt = auto.enabled ? computeNextRunAt(auto, doneAt) : null;
    auto.runHistory.push({
      ts: doneAt,
      status: auto.lastStatus,
      summary,
      tokens,
      costUsd,
    });
    if (auto.runHistory.length > 20) auto.runHistory = auto.runHistory.slice(-20);
    account.lastActiveAt = doneAt;
    store.monitor = recordActivity(store.monitor, 'automation', {
      accountId: account.id,
      tokens,
      newSession: true,
    }, doneAt);
    if (!ok) {
      account.persona = normalizePersona({
        ...(account.persona || {}),
        needsYou: true,
        needsYouReason: `Automasi "${auto.name}" gagal: ${summary}`,
      }, account.name);
    }
    saveStore();
    pushState();
    return { ok, status: auto.lastStatus, summary };
  } catch (err) {
    const failAt = Date.now();
    const msg = String(err && err.message ? err.message : err);
    auto.lastRunAt = failAt;
    auto.lastStatus = 'error';
    auto.nextRunAt = auto.enabled ? computeNextRunAt(auto, failAt) : null;
    auto.runHistory.push({ ts: failAt, status: 'error', summary: msg.slice(0, 140) });
    if (auto.runHistory.length > 20) auto.runHistory = auto.runHistory.slice(-20);
    account.persona = normalizePersona({
      ...(account.persona || {}),
      needsYou: true,
      needsYouReason: `Automasi "${auto.name}" gagal: ${msg.slice(0, 100)}`,
    }, account.name);
    saveStore();
    pushState();
    return { ok: false, status: 'error', summary: msg };
  } finally {
    runningAutomations.delete(auto.id);
  }
}

function checkDueAutomations() {
  const now = Date.now();
  for (const auto of store.automations) {
    if (isAutomationDue(auto, now) && !runningAutomations.has(auto.id)) {
      executeAutomation(auto).catch((e) => console.error('Automasi terjadwal error:', e));
    }
  }
}

ipcMain.handle('automations:add', (_e, payload = {}) => {
  const acc = findAccount(payload.accountId);
  if (!acc) return { ok: false, error: 'Pilih akun target dulu.' };
  if (!String(payload.prompt || '').trim()) return { ok: false, error: 'Prompt automasi wajib diisi.' };
  const safety = checkAutomationSafety({ category: payload.category, prompt: payload.prompt }, {
    uploadLink: true, driveStorage: true, sendMessage: true,
  });
  if (safety.lockedManual) {
    return { ok: false, error: safety.reason };
  }
  const item = normalizeAutomation({
    ...payload,
    id: crypto.randomUUID(),
    enabled: payload.enabled !== false,
    runHistory: [],
  });
  store.automations.push(item);
  saveStore();
  pushState();
  return { ok: true, automation: item };
});

ipcMain.handle('automations:update', (_e, payload = {}) => {
  const idx = store.automations.findIndex((x) => x.id === payload.id);
  if (idx === -1) return { ok: false, error: 'Automasi tidak ditemukan.' };
  const merged = { ...store.automations[idx], ...payload };
  const safety = checkAutomationSafety({ category: merged.category, prompt: merged.prompt }, {
    uploadLink: true, driveStorage: true, sendMessage: true,
  });
  if (safety.lockedManual) {
    return { ok: false, error: safety.reason };
  }
  store.automations[idx] = normalizeAutomation(merged);
  saveStore();
  pushState();
  return { ok: true, automation: store.automations[idx] };
});

ipcMain.handle('automations:toggle', (_e, { id, enabled }) => {
  const item = store.automations.find((x) => x.id === id);
  if (!item) return { ok: false };
  item.enabled = !!enabled;
  item.nextRunAt = item.enabled ? computeNextRunAt(item, Date.now()) : null;
  saveStore();
  pushState();
  return { ok: true, automation: item };
});

ipcMain.handle('automations:remove', (_e, { id }) => {
  store.automations = store.automations.filter((x) => x.id !== id);
  saveStore();
  pushState();
  return true;
});

ipcMain.handle('automations:runNow', async (_e, { id }) => {
  const item = store.automations.find((x) => x.id === id);
  if (!item) return { ok: false, summary: 'Automasi tidak ditemukan.' };
  return executeAutomation(item);
});

ipcMain.handle('api:chatGet', (_e, { accountId }) => getApiChatList(accountId));

ipcMain.handle('api:chatSend', (event, { accountId, message }) => {
  const a = findAccount(accountId);
  const text = String(message || '').trim();
  if (!a || a.kind !== 'api' || !text) return { ok: false, error: 'Akun API atau pesan kosong.' };
  if (activeApiChats.has(accountId)) {
    return { ok: false, error: 'Masih menunggu balasan sebelumnya — klik Stop dulu.' };
  }
  runApiDirectChat(a, text, event.sender).catch((e) => console.error('API chat gagal:', e));
  return { ok: true };
});

ipcMain.handle('api:chatStop', (_e, { accountId }) => {
  const cur = activeApiChats.get(accountId);
  if (!cur) return false;
  try { cur.abortController.abort(); } catch (_) {}
  return true;
});

ipcMain.handle('api:chatRetry', (event, { accountId, msgId }) => {
  const a = findAccount(accountId);
  if (!a || a.kind !== 'api') return { ok: false };
  if (activeApiChats.has(accountId)) return { ok: false, error: 'Sedang berjalan.' };
  runApiDirectChat(a, '', event.sender, msgId).catch((e) => console.error('API retry gagal:', e));
  return { ok: true };
});

ipcMain.handle('api:chatClear', (_e, { accountId }) => {
  store.apiChats[accountId] = [];
  saveStore();
  return true;
});

// ---------- Sesi & Broadcast ----------
ipcMain.handle('sessions:list', async (_e, { id }) => {
  const account = findAccount(id);
  if (!account) return { ok: false, titles: [], hint: 'Akun tidak ditemukan.' };
  if (account.kind === 'api') {
    return { ok: true, titles: [], hint: 'Akun API langsung kirim request baru.' };
  }
  const { view, loaded } = await ensureView(account);
  if (!loaded) {
    applyVisibility();
    pushState();
    return { ok: false, titles: [], hint: 'Halaman tidak selesai dimuat.' };
  }
  await runInPage(view, waitComposerScript(5000), 7000);
  const titles = await runInPage(view, listSessionsScript(), 10000);
  applyVisibility();
  pushState();
  if (!Array.isArray(titles)) {
    return { ok: false, titles: [], hint: 'Daftar sesi tidak terbaca (mungkin belum login).' };
  }
  return { ok: true, titles };
});

ipcMain.handle('broadcast:run', async (event, { ids, targets, message }) => {
  // Normalisasi: target boleh string id mentah ATAU objek {id, session}.
  // Sebelumnya string di-targets diam-diam dilewati (t.id undefined ->
  // findAccount gagal -> results []) tanpa error apa pun.
  const norm = (t) => (typeof t === 'string' ? { id: t, session: 'active' } : t);
  const list = Array.isArray(targets) && targets.length
    ? targets.map(norm)
    : (ids || []).map((id) => ({ id, session: 'active' }));
  const results = [];
  for (const t of list) {
    const account = findAccount(t.id);
    if (!account) continue;
    event.sender.send('broadcast:progress', { id: t.id, status: 'proses', stage: 'memuat' });

    if (account.kind === 'api') {
      event.sender.send('broadcast:progress', { id: t.id, status: 'proses', stage: 'mengirim' });
      try {
        const res = await streamApiCompletion({
          account,
          messages: [{ role: 'user', content: message }],
        });
        recordApiUsage(account, res.inTokens, res.outTokens, res.costUsd);
        account.lastActiveAt = Date.now();
        store.monitor = recordActivity(store.monitor, 'message', {
          accountId: account.id,
          tokens: (res.inTokens || 0) + (res.outTokens || 0),
        });
        saveStore();
        const r = {
          id: t.id, ok: true, step: 'api-ok',
          costUsd: res.costUsd, inTokens: res.inTokens, outTokens: res.outTokens,
          hint: `balasan diterima (${res.inTokens + res.outTokens} tok)`,
        };
        results.push(r);
        event.sender.send('broadcast:progress', { id: t.id, status: 'ok', ...r });
      } catch (err) {
        const r = { id: t.id, ok: false, step: 'api-error', hint: String(err.message || err) };
        results.push(r);
        event.sender.send('broadcast:progress', { id: t.id, status: 'gagal', ...r });
      }
      continue;
    }

    const r = await withTimeout(
      sendToAccount(account, message, {
        session: t.session || 'active',
        onStage: (stage) => event.sender.send('broadcast:progress',
          { id: t.id, status: 'proses', stage }),
      }),
      150000,
      { id: t.id, ok: false, step: 'timeout-total',
        hint: 'Timeout 150 detik — halaman tidak merespons.' });
    results.push(r);
    if (r.ok) {
      account.lastActiveAt = Date.now();
      store.monitor = recordActivity(store.monitor, 'message', { accountId: account.id });
      saveStore();
    }
    event.sender.send('broadcast:progress',
      { id: t.id, status: r.ok ? 'ok' : 'gagal', ...r });
  }
  applyVisibility();
  pushState();
  return results;
});

// ---------- Chat Utama IPC ----------
ipcMain.handle('chatutama:recipients', (_e, { ids }) => {
  store.chatUtama.recipients = (ids || []).filter((id) => findAccount(id));
  saveStore();
  pushState();
  return store.chatUtama.recipients;
});

ipcMain.handle('chatutama:send', (event, { ids, message }) => {
  // Pertahankan urutan persis ids (sesuai urutan @mention / pilihan), dedupe
  const seen = new Set();
  const targets = [];
  for (const id of (ids || [])) {
    if (!seen.has(id) && findAccount(id)) {
      seen.add(id);
      targets.push(id);
    }
  }
  const text = (message || '').trim();
  if (!targets.length || !text) return { ok: false };

  const historyBeforeTurn = store.chatUtama.transcript.slice(-120);
  const turnId = crypto.randomUUID();
  const turn = {
    id: turnId,
    from: 'me',
    name: store.profile.name || 'Aku',
    text,
    ts: Date.now(),
    to: targets.map((id) => findAccount(id).name),
    slots: targets.map((id) => {
      const acc = findAccount(id);
      return {
        slotId: crypto.randomUUID(),
        turnId,
        accountId: id,
        accountName: acc.name,
        kind: acc.kind,
        provider: acc.provider,
        model: acc.kind === 'api' ? acc.model : '',
        status: 'running',
        stage: acc.kind === 'api' ? 'streaming' : 'open',
        text: '',
        elapsed: 0,
        inTokens: 0,
        outTokens: 0,
        costUsd: 0,
        seen: '',
        files: [],
        rejectedFiles: [],
        error: '',
        nonStream: false,
      };
    }),
  };
  appendTranscript(turn);

  Promise.all(turn.slots.map((slot) =>
    runChatUtamaSlot(turn, slot, historyBeforeTurn, event.sender)
  )).catch((e) => console.error('Chat Utama gagal:', e));

  return { ok: true, turnId };
});

ipcMain.handle('chatutama:stopSlot', async (_e, { turnId, slotId }) => {
  const ctl = activeCuSlots.get(slotId);
  if (ctl) {
    ctl.cancelled = true;
    if (ctl.abortController) {
      try { ctl.abortController.abort(); } catch (_) {}
    }
  }
  const turn = store.chatUtama.transcript.find((m) => m.id === turnId);
  const slot = turn && Array.isArray(turn.slots) && turn.slots.find((s) => s.slotId === slotId);
  if (slot) {
    if (slot.kind === 'web') {
      const view = views.get(slot.accountId);
      if (view) await runInPage(view, stopWebGenerationScript(), 2000).catch(() => {});
    }
    slot.status = 'stopped';
    saveStore();
    pushState();
  }
  return true;
});

ipcMain.handle('chatutama:retrySlot', (event, { turnId, slotId }) => {
  const turnIdx = store.chatUtama.transcript.findIndex((m) => m.id === turnId);
  if (turnIdx === -1) return { ok: false };
  const turn = store.chatUtama.transcript[turnIdx];
  const slot = Array.isArray(turn.slots) && turn.slots.find((s) => s.slotId === slotId);
  if (!slot) return { ok: false };
  if (activeCuSlots.has(slotId)) return { ok: false, error: 'Slot masih berjalan.' };

  const historyBeforeTurn = store.chatUtama.transcript.slice(0, turnIdx);
  runChatUtamaSlot(turn, slot, historyBeforeTurn, event.sender).catch((e) =>
    console.error('Retry slot gagal:', e));
  return { ok: true };
});

ipcMain.handle('chatutama:clear', () => {
  for (const [slotId, ctl] of activeCuSlots.entries()) {
    ctl.cancelled = true;
    if (ctl.abortController) {
      try { ctl.abortController.abort(); } catch (_) {}
    }
    activeCuSlots.delete(slotId);
  }
  store.chatUtama.transcript = [];
  saveStore();
  pushState();
  return true;
});

// ---------- Backup Terenkripsi (Export / Import antar Mac) ----------
ipcMain.handle('backup:export', async (_e, { password, includeWebCookies }) => {
  if (!password || String(password).length < 6) {
    return { ok: false, error: 'Kata sandi backup minimal 6 karakter.' };
  }
  const prevOverlay = overlayOpen;
  overlayOpen = true;
  applyVisibility();
  try {
    const res = await dialog.showSaveDialog(win, {
      title: 'Simpan Backup Terenkripsi HaeMuse',
      defaultPath: `haemuse-backup-${todayKey()}.haemuse`,
      filters: [{ name: 'HaeMuse Encrypted Backup', extensions: ['haemuse', 'json'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };

    const exportedAccounts = [];
    let keyCount = 0;
    let cookieCount = 0;

    for (const a of store.accounts) {
      const entry = {
        id: a.id,
        kind: a.kind,
        provider: a.provider,
        name: a.name,
        proxy: a.proxy || '',
        avatar: a.avatar || '',
        createdAt: a.createdAt || Date.now(),
      };
      if (a.kind === 'api') {
        entry.baseUrl = a.baseUrl;
        entry.model = a.model;
        entry.projectDir = a.projectDir || '';
        entry.verified = !!a.verified;
        entry.cachedModels = a.cachedModels || [];
        if (hasApiKey(a.id)) {
          entry.apiKey = loadApiKey(a.id);
          keyCount++;
        }
      } else {
        entry.quota = a.quota || null;
        if (includeWebCookies) {
          try {
            const ses = session.fromPartition(`persist:hae-${a.id}`);
            const cookies = await ses.cookies.get({});
            entry.cookies = cookies;
            cookieCount += cookies.length;
          } catch (_) {
            entry.cookies = [];
          }
        }
      }
      exportedAccounts.push(entry);
    }

    const encrypted = encryptBackup({
      exportedAt: Date.now(),
      appVersion: app.getVersion(),
      profile: store.profile,
      accounts: exportedAccounts,
    }, password);

    fs.writeFileSync(res.filePath, encrypted, { mode: 0o600 });
    return {
      ok: true,
      filePath: res.filePath,
      accountCount: exportedAccounts.length,
      keyCount,
      cookieCount,
    };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    overlayOpen = prevOverlay;
    applyVisibility();
  }
});

ipcMain.handle('backup:import', async (_e, { password }) => {
  if (!password) return { ok: false, error: 'Masukkan kata sandi backup dulu.' };
  const prevOverlay = overlayOpen;
  overlayOpen = true;
  applyVisibility();
  try {
    const res = await dialog.showOpenDialog(win, {
      title: 'Pilih File Backup Terenkripsi HaeMuse',
      properties: ['openFile'],
      filters: [{ name: 'HaeMuse Encrypted Backup', extensions: ['haemuse', 'json'] }],
    });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) {
      return { ok: false, canceled: true };
    }
    const raw = fs.readFileSync(res.filePaths[0], 'utf8');
    const payload = decryptBackup(raw, password);
    const items = Array.isArray(payload.accounts) ? payload.accounts : [];

    let importedCount = 0;
    let keyRestored = 0;
    let cookieRestored = 0;

    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      // Jika ID sudah dipakai akun lokal, buat ID baru supaya aman digabung
      const newId = (!item.id || findAccount(item.id)) ? crypto.randomUUID() : item.id;
      const acc = normalizeAccount({
        ...item,
        id: newId,
        loginState: item.kind === 'web'
          ? (Array.isArray(item.cookies) && item.cookies.length ? 'ready' : 'pending')
          : undefined,
      });

      if (acc.kind === 'api' && item.apiKey) {
        saveApiKey(newId, item.apiKey);
        keyRestored++;
      }
      if (acc.kind === 'web' && Array.isArray(item.cookies) && item.cookies.length) {
        const ses = session.fromPartition(`persist:hae-${newId}`);
        for (const c of item.cookies) {
          try {
            const domain = (c.domain || '').replace(/^\./, '');
            if (!domain) continue;
            const url = `${c.secure ? 'https' : 'http'}://${domain}${c.path || '/'}`;
            await ses.cookies.set({
              url,
              name: c.name,
              value: c.value,
              domain: c.hostOnly ? undefined : c.domain,
              path: c.path || '/',
              secure: !!c.secure,
              httpOnly: !!c.httpOnly,
              sameSite: c.sameSite || 'unspecified',
              expirationDate: c.expirationDate,
            });
            cookieRestored++;
          } catch (_) {}
        }
      }
      store.accounts.push(acc);
      importedCount++;
    }

    saveStore();
    pushState();
    return { ok: true, importedCount, keyRestored, cookieRestored };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    overlayOpen = prevOverlay;
    applyVisibility();
  }
});

// ---------- lifecycle ----------
app.whenReady().then(() => {
  loadStore();
  createWindow();
  // v0.4.6 auto online (laporan Hafiz 13 Des 11:31 WIB): cegah App Nap macOS.
  // TANPA powerSaveBlocker, macOS men-suspend SELURUH aplikasi saat pindah
  // ke background — timer main-process (probe 5 detik, automasi, kuota)
  // ikut mati, jadi SEMUA slot ke-OFF sendiri walau view-nya tidak pernah
  // di-hidden/di-unload. 'prevent-app-suspension' TIDAK mencegah display
  // sleep (layar tetap boleh tidur — itu urusan pengguna), hanya menjaga
  // aplikasi tetap jalan di background. Sekali akun dibangunkan, akun HARUS
  // tetap online sampai Tidurkan manual / tutup aplikasi (aturan Hafiz
  // 13 Des 07:59 WIB).
  ensureAppNapBlocker();
  automationTimer = setInterval(checkDueAutomations, 30000);
  quotaLiveTimer = setInterval(refreshDashboardQuotas, 60000);
  // v0.4.4-dev: probe status kerja 5 dtk.
  probeTimer = setInterval(() => { probeAllBotStatus().catch(() => {}); }, BOT_STATUS_PROBE_INTERVAL_MS);
  // v0.4.6 auto online (pola muse2api MIT + ldjx7 Apache-2.0): keep-alive
  // sesi (/api/session) + VM cloud (/api/hatch/vm/wake) tiap 10 menit untuk
  // SEMUA akun Muse yang sedang bangun agar VM cloud & cookie tidak kedaluwarsa.
  sessionKeepAliveTimer = setInterval(() => {
    runSessionKeepAliveSweep().catch(() => {});
  }, SESSION_KEEPALIVE_INTERVAL_MS);
  // v0.4.6 auto online: watchdog probe 30 detik — kalau probe 5 detik tidak
  // jalan >30 detik (timer ke-suspend App Nap sebelum blocker aktif / laptop
  // tidur / event-loop stall), paksa probe SEKALI sekarang begitu timer hidup
  // lagi, supaya slot mati langsung ketahuan + auto-bangun tanpa klik manual.
  // Catatan jujur: watchdog ini TIDAK BISA membangunkan timer yang sedang
  // di-suspend (interval-nya sendiri ikut tidur) — yang mencegah suspend
  // adalah powerSaveBlocker di atas; watchdog adalah jaring pengaman kedua.
  probeWatchdogTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return;
    ensureAppNapBlocker();
    if (shouldForceProbeRun({ lastProbeAtMs: lastProbeAt })) {
      console.warn('[probe-watchdog] probe 5 detik tidak jalan >30 dtk — paksa probe sekarang');
      probeAllBotStatus().catch(() => {});
    }
  }, PROBE_WATCHDOG_INTERVAL_MS);
  // v0.4.6 auto online (pola muse-switcher NSWorkspace.didWakeNotification):
  // saat Mac/PC bangun dari tidur atau layar dibuka kuncinya, sambungkan
  // ulang semua slot yang sedang bangun + bangunkan VM cloud Muse.
  if (powerMonitor && typeof powerMonitor.on === 'function') {
    powerMonitor.on('resume', () => scheduleWakeRecovery('os-resume'));
    powerMonitor.on('unlock-screen', () => scheduleWakeRecovery('unlock-screen'));
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  if (automationTimer) {
    clearInterval(automationTimer);
    automationTimer = null;
  }
  if (quotaLiveTimer) {
    clearInterval(quotaLiveTimer);
    quotaLiveTimer = null;
  }
  if (probeTimer) {
    clearInterval(probeTimer);
    probeTimer = null;
  }
  if (probeWatchdogTimer) {
    clearInterval(probeWatchdogTimer);
    probeWatchdogTimer = null;
  }
  if (sessionKeepAliveTimer) {
    clearInterval(sessionKeepAliveTimer);
    sessionKeepAliveTimer = null;
  }
  if (wakeRecoveryTimer) {
    clearTimeout(wakeRecoveryTimer);
    wakeRecoveryTimer = null;
  }
  if (appNapBlockerId !== null) {
    try { if (powerSaveBlocker) powerSaveBlocker.stop(appNapBlockerId); } catch (_) {}
    appNapBlockerId = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
