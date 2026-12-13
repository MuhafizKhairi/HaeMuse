'use strict';
/* HaeMuse — renderer (UI only; slots & API clients live in the main process). */

const $ = (id) => document.getElementById(id);

const WEB_PROV_META = {
  muse: { label: 'Muse', mono: 'Mu', quotaMode: 'optional-pct' },
  claude: { label: 'Claude', mono: 'Cl', quotaMode: 'weekly-pct' },
  gemini: { label: 'Gemini', mono: 'Ge', quotaMode: 'status-only' },
};

let state = {
  accounts: [], activeId: null, chatUtamaOpen: false, dashboardOpen: false,
  settings: {
    theme: 'dark', themeId: 'neo', themeEnabled: true,
    animPaused: false, animIntensity: 1.0, veilOpacity: 0.84,
    ambientEffect: 'auto', edgeEffect: 'auto',
    studioOverrides: {}, wallpaper: null, wallpapers: [], wallpaperByTheme: {},
    language: 'id', pollSpeed: 'cepat',
    chatPrefix: true,
    pixelCompanion: true, followModelAccent: true, motionLevel: 'standard',
    autoApprove: {
      uploadLink: false, driveStorage: false, sendMessage: false,
      payment: false, deleteData: false, password: false, otp: false,
    },
  },
  profile: { name: '', avatar: '' }, version: '',
  todayApiCostUsd: 0, todayApiTokens: 0,
  monitor: {
    sessionsThisWeek: 0, totalSessions: 0, totalMessages: 0, totalOpened: 0,
    loggedInCount: 0, totalAccounts: 0, warmTabs: 0, sleepingTabs: 0,
    totalTokens: 0, activeDays: 0, favoriteModel: '-', novelComparison: '',
    series7: [], heatmap30: [], perAccount: {},
  },
  automations: [],
  pendingHandoffs: {},
  chatUtama: { recipients: [], transcript: [] },
};

let editingId = null;
let deletingId = null;
let activeDashTab = 'quotas';
let editingPersonaId = null;
let prismQuotaTab = 'quotas';
let prismActiveAccountId = null;
let selectedWebProvider = 'muse';
let apiFormVerified = false;
let apiFormModels = [];
let apiActiveModels = []; // model hasil /models akun API yang sedang dibuka (chat 1-on-1)
const modelDropdowns = []; // { input, popup, arrow, open, getModels, openPicker, closePicker, renderList }
let profileDraftAvatar = null;
let accountDraftAvatar = null;
const bcSessions = new Map();
const cuSeenIds = new Set();
const apiChatsCache = new Map(); // accountId -> messages[]
let activeApiLoadedFor = null;
let dragAccountId = null;
let mentionFetchSeq = 0;
let apiFileFetchSeq = 0;

const PALETTE = [
  ['#7c5cff', '#3b82f6'], ['#f59e0b', '#ef4444'], ['#10b981', '#0ea5e9'],
  ['#ec4899', '#8b5cf6'], ['#f97316', '#eab308'], ['#06b6d4', '#6366f1'],
  ['#84cc16', '#14b8a6'], ['#e11d48', '#f59e0b'],
];
function colorFor(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [a, b] = PALETTE[h % PALETTE.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}
const initial = (name) => ((name || '').trim()[0] || '?').toUpperCase();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

// Render Markdown (v0.4.4, 13 Des 06:11 WIB) — ADOPSI marked v12 (MIT) +
// DOMPurify v3 (MPL-2.0/Apache-2.0) dari renderer/vendor/ (bukan parser
// dari nol). Dipakai untuk balasan BOT (API + Web via Chat Utama); pesan
// user tetap esc+br supaya ketikan sendiri tidak berubah makna; pesan
// yang masih streaming tetap esc+br (Markdown parsial bisa rusak).
// Sanitasi: DOMPurify membuang <script>, javascript: URL, dan atribut
// event (onerror dsb.); link dibuka di tab baru + rel=noopener.
let _mdLinkHookDone = false;
function renderMarkdown(md) {
  const raw = String(md || '');
  if (typeof window !== 'undefined' && window.marked && window.DOMPurify) {
    try {
      if (!_mdLinkHookDone) {
        _mdLinkHookDone = true;
        window.DOMPurify.addHook('afterSanitizeAttributes', (node) => {
          if (node.tagName === 'A') {
            node.setAttribute('target', '_blank');
            node.setAttribute('rel', 'noopener noreferrer');
          }
        });
      }
      return window.DOMPurify.sanitize(window.marked.parse(raw, { breaks: true, gfm: true }));
    } catch (_) { /* jatuh ke fallback */ }
  }
  return esc(raw).replace(/\n/g, '<br/>');
}
const fmtTime = (ts) => new Date(ts).toLocaleTimeString('id-ID',
  { hour: '2-digit', minute: '2-digit' });

function fmtTokens(n) {
  const v = Math.max(0, Math.round(Number(n) || 0));
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(v);
}
function fmtCostUsd(usd) {
  const v = Math.max(0, Number(usd) || 0);
  if (v === 0) return '$0.00';
  if (v < 0.001) return `$${v.toFixed(4)}`;
  if (v < 0.1) return `$${v.toFixed(3)}`;
  return `$${v.toFixed(2)}`;
}
function fmtRelAge(ts) {
  if (!ts) return '';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'baru saja';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}j lalu`;
  return `${Math.floor(h / 24)}h lalu`;
}
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function isLocalUrl(u) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:|\/|$)/i.test(String(u || '').trim());
}
function estModelRate(model, baseUrl) {
  if (isLocalUrl(baseUrl)) return [0, 0];
  const m = String(model || '');
  if (/^(llama|qwen|mistral|phi|gemma|codellama)/i.test(m)) return [0, 0];
  if (/gpt-4o-mini/i.test(m)) return [0.15, 0.60];
  if (/gpt-4\.1-mini/i.test(m)) return [0.40, 1.60];
  if (/gpt-4o/i.test(m)) return [2.50, 10.00];
  if (/claude.*opus/i.test(m)) return [15.00, 75.00];
  if (/claude.*sonnet/i.test(m)) return [3.00, 15.00];
  if (/claude.*haiku/i.test(m)) return [0.80, 4.00];
  if (/gemini.*pro/i.test(m)) return [1.25, 10.00];
  if (/gemini.*flash/i.test(m)) return [0.15, 0.60];
  if (/deepseek/i.test(m)) return [0.27, 1.10];
  return [1.00, 3.00];
}
function estCostForPrompt(acc, promptText, extraInChars = 0) {
  if (!acc || acc.kind !== 'api') return 0;
  const [rIn, rOut] = estModelRate(acc.model, acc.baseUrl);
  const inTok = Math.max(10, Math.ceil((String(promptText || '').length + extraInChars) / 4));
  const outTok = 450;
  return (inTok / 1_000_000) * rIn + (outTok / 1_000_000) * rOut;
}

function fmtCountdown(targetTs) {
  if (!targetTs || !Number.isFinite(targetTs)) return '';
  const diffMs = targetTs - Date.now();
  if (diffMs <= 60 * 1000) return 'segera';
  const totalMins = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hrs = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return hrs > 0 ? `${days}h ${hrs}j` : `${days}h`;
  if (hrs > 0) return mins > 0 ? `${hrs}j ${mins}m` : `${hrs}j`;
  return `${mins}m`;
}
function nextWindowResetStr(windowMs) {
  const now = Date.now();
  const nextTs = (Math.floor(now / windowMs) + 1) * windowMs;
  return fmtCountdown(nextTs);
}
function getWorkStatus(a) {
  if (!a) return { code: 'unknown', label: '?', shortLabel: '?', needsWake: false, lastActive: 'Belum aktif' };
  const lastTs = a.lastActiveAt || a.lastOpenedAt || null;
  const lastActive = lastTs ? fmtRelAge(lastTs) : 'Belum aktif';
  if (a.sending || a.botState === 'working') return { code: 'working', label: 'Sedang bekerja', shortLabel: 'Bekerja', needsWake: false, lastActive };
  if (a.botState === 'needs_auth') return { code: 'needs_auth', label: 'Butuh otorisasi', shortLabel: 'Otorisasi', needsWake: false, lastActive };
  if (a.kind === 'web') {
    if (!a.loaded) {
      return { code: 'hibernated', label: 'Tidur, butuh bangun dulu', shortLabel: 'Tidur', needsWake: true, lastActive };
    }
    if (!a.ready) return { code: 'loading', label: 'Memuat halaman…', shortLabel: 'Memuat', needsWake: false, lastActive };
    return { code: 'idle', label: 'Diam', shortLabel: 'Diam', needsWake: false, lastActive };
  }
  return { code: 'idle', label: 'Diam', shortLabel: 'Diam', needsWake: false, lastActive };
}
function getModelBadgeInfo(model, locked = false) {
  if (locked) return { text: 'Terkunci', tone: 'muted' };
  const m = String(model || '').trim();
  if (!m) return { text: 'API', tone: 'neutral' };
  if (/^(llama|qwen|mistral|phi|gemma|codellama|deepseek-r1:)/i.test(m)) return { text: 'Local', tone: 'local' };
  if (/(^|\/)(o1|o3|o4)|reasoner|thinking|r1/i.test(m)) return { text: 'Reasoning', tone: 'reasoning' };
  if (/opus|gpt-4\.1(?!-)|gpt-4o(?!-mini)|2\.5.*pro|sonnet/i.test(m)) return { text: 'Pro', tone: 'pro' };
  if (/mini|flash|haiku|nano|lite/i.test(m)) return { text: 'Fast', tone: 'fast' };
  return { text: 'API', tone: 'neutral' };
}
function getModelAccentHex(model, theme = 'dark') {
  const m = String(model || '').toLowerCase();
  const dark = theme !== 'light';
  if (!m) return '';
  if (/claude|opus|sonnet|haiku/.test(m)) return dark ? '#e08b63' : '#c45d31';
  if (/gpt|o1|o3|o4|openai/.test(m)) return dark ? '#34d399' : '#0f8a62';
  if (/gemini/.test(m)) return dark ? '#60a5fa' : '#2563eb';
  if (/deepseek/.test(m)) return dark ? '#818cf8' : '#4f46e5';
  if (/llama|qwen|mistral|phi|gemma|ollama/.test(m)) return dark ? '#fbbf24' : '#b45309';
  return '';
}
function fmtScheduleLabel(auto) {
  if (!auto) return '';
  if (auto.scheduleType === 'daily') return `Harian ${auto.timeOfDay || '09:00'}`;
  if (auto.scheduleType === 'weekly') {
    const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    return `Mingguan ${days[auto.dayOfWeek || 0] || 'Sen'} ${auto.timeOfDay || '09:00'}`;
  }
  const mins = auto.intervalMin || 60;
  return mins >= 60 && mins % 60 === 0 ? `Tiap ${mins / 60} jam` : `Tiap ${mins} menit`;
}
function getQuotaInfo(a) {
  if (a.kind === 'api') {
    const u = a.usage || {};
    const same = u.todayDate === todayKey();
    const cost = same ? (u.todayCostUsd || 0) : 0;
    const toks = same ? ((u.todayInTokens || 0) + (u.todayOutTokens || 0)) : 0;
    const totalCost = u.totalCostUsd || 0;
    const totalToks = (u.totalInTokens || 0) + (u.totalOutTokens || 0);
    const budget = (a.quotaBudgetUsd && a.quotaBudgetUsd > 0) ? a.quotaBudgetUsd : 2.0;
    const fiveHourPct = cost > 0 ? Math.min(100, Math.round((cost / budget) * 100))
      : Math.min(100, Math.round((toks / 250_000) * 100));
    const weeklyPct = totalCost > 0 ? Math.min(100, Math.round((Math.min(totalCost, budget * 5) / (budget * 5)) * 100))
      : Math.min(100, Math.round((Math.min(totalToks, 1_500_000) / 1_500_000) * 100));
    const health = fiveHourPct >= 95 ? 'Critical' : fiveHourPct >= 75 ? 'Warning' : 'Healthy';
    return {
      state: 'known', health,
      hero: fmtCostUsd(cost), sub: `${fmtTokens(toks)} tok`,
      cost, toks, totalCost, totalToks,
      fiveHourPct, fiveHourReset: nextWindowResetStr(5 * 60 * 60 * 1000),
      weeklyPct, weeklyReset: nextWindowResetStr(7 * 24 * 60 * 60 * 1000),
      age: 'langsung dari API',
    };
  }
  const p = WEB_PROV_META[a.provider] || WEB_PROV_META.muse;
  if (p.quotaMode === 'status-only') {
    const ws = getWorkStatus(a);
    const st = a.loginState === 'pending' ? 'Login…'
      : a.loginState === 'needs-login' ? 'Perlu login' : ws.shortLabel;
    return {
      state: 'status-only', health: 'Status', hero: st, sub: 'status saja',
      fiveHourPct: null, fiveHourReset: '—', weeklyPct: null, weeklyReset: '—',
    };
  }
  const q = a.quota || {};
  if (typeof q.pct === 'number') {
    const ageMs = q.seenAt ? (Date.now() - q.seenAt) : Infinity;
    const stale = ageMs > 30 * 60 * 1000;
    const age = q.seenAt ? fmtRelAge(q.seenAt) : '';
    const fiveHourPct = typeof q.fiveHourPct === 'number' ? q.fiveHourPct : q.pct;
    const weeklyPct = typeof q.weeklyPct === 'number' ? q.weeklyPct : q.pct;
    const resetEst = q.resetAt ? `Reset ${fmtCountdown(q.resetAt)}` : (q.resetText || '');
    const resetShort = resetEst.replace(/^Reset\s+/i, '');
    const fiveHourReset = (q.fiveHourReset || resetShort || '?').replace(/^Reset\s+/i, '');
    const weeklyReset = (q.weeklyReset || resetShort || '?').replace(/^Reset\s+/i, '');
    const health = stale ? 'Stale' : q.pct >= 95 ? 'Critical' : q.pct >= 75 ? 'Warning' : 'Healthy';
    return {
      state: stale ? 'stale' : 'known', health,
      hero: `${q.pct}%`,
      sub: stale ? (age || 'basi') : (resetEst || q.statusText || 'terbaca'),
      fiveHourPct, fiveHourReset,
      weeklyPct, weeklyReset,
      age,
      additionalTokensText: q.additionalTokensText || '',
      // v0.4.4 (Monitor ala referensi 13 Des 06:18 WIB): bar Tambahan +
      // "Sisa ... token" + "dicek HH:MM" butuh angka topup + waktu cek.
      extraUsedPercent: typeof q.extraUsedPercent === 'number' ? q.extraUsedPercent : null,
      topupBalance: typeof q.topupBalance === 'number' ? q.topupBalance : null,
      topupTotal: typeof q.topupTotal === 'number' ? q.topupTotal : null,
      seenAt: typeof q.seenAt === 'number' ? q.seenAt : null,
    };
  }
  return {
    state: 'unknown', health: 'Unknown',
    hero: '?',
    // v0.4.4: sub sidebar HARUS pendek. quotaNote adalah kalimat diagnosa
    // panjang ("halaman slot belum terbaca — cek login ...") — kalau jadi
    // sub, tombol .account-quota (flex 0 0 auto, tanpa batas) melebar
    // sampai 309px dan menjepit .account-meta + nama akun jadi 0px
    // (bug 13 Des 06:14 WIB: sidebar cuma tulis "WEB"). Note panjang
    // tetap tampil di baris Diagnosa dashboard/popover, bukan di sini.
    sub: a.loginState === 'needs-login' ? 'Perlu login'
      : a.loginState === 'pending' ? 'Login…'
        : 'tidak terbaca',
    fiveHourPct: null, fiveHourReset: '?', weeklyPct: null, weeklyReset: '?',
    additionalTokensText: q.additionalTokensText || '',
    extraUsedPercent: typeof q.extraUsedPercent === 'number' ? q.extraUsedPercent : null,
    topupBalance: typeof q.topupBalance === 'number' ? q.topupBalance : null,
    topupTotal: typeof q.topupTotal === 'number' ? q.topupTotal : null,
    seenAt: typeof q.seenAt === 'number' ? q.seenAt : null,
  };
}

// v0.4.3: satu baris diagnosa scrape kuota terakhir — URL yang dicoba +
// apa yang benar-benar terlihat di halaman, supaya '?' tidak bisu lagi.
function quotaDiagLine(diag) {
  const d = diag && typeof diag === 'object' ? diag : null;
  if (!d || !Array.isArray(d.attempts) || !d.attempts.length) return '';
  const last = d.attempts[d.attempts.length - 1] || {};
  const url = (last.finalUrl && last.finalUrl !== last.url ? last.finalUrl : last.url) || '';
  const when = d.at ? new Date(d.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
  const seen = last.textLen > 0
    ? `halaman ${last.textLen} karakter: "${String(last.textHead || '').slice(0, 120)}${String(last.textHead || '').length > 120 ? '…' : ''}"`
    : 'halaman kosong (0 karakter)';
  const err = d.error || last.error || '';
  return `<div class="dq-diag mono">Diagnosa${when ? ` ${esc(when)}` : ''}: coba ${esc(url || 'halaman Usage')} → ${esc(seen)}${err ? ` — ${esc(err)}` : ''}</div>`;
}

function parseAccountMentions(text, accounts) {
  const str = String(text || '');
  if (!str || !accounts.length) return [];
  const byLen = [...accounts].sort((a, b) => b.name.trim().length - a.name.trim().length);
  const lower = str.toLowerCase();
  const hits = [];
  const used = [];
  const overlaps = (s, e) => used.some(([rs, re]) => s < re && e > rs);
  for (const acc of byLen) {
    const needle = '@' + acc.name.trim().toLowerCase();
    let pos = 0;
    while ((pos = lower.indexOf(needle, pos)) !== -1) {
      const end = pos + needle.length;
      const prev = pos > 0 ? str[pos - 1] : ' ';
      const next = end < str.length ? str[end] : ' ';
      if (/[\s([{"',;:!?]/.test(prev) && /[\s)\]}"',.;:!?]/.test(next) && !overlaps(pos, end)) {
        used.push([pos, end]);
        hits.push({ idx: pos, account: acc });
      }
      pos = end;
    }
  }
  hits.sort((a, b) => a.idx - b.idx);
  const seen = new Set();
  const res = [];
  for (const h of hits) {
    if (!seen.has(h.account.id)) {
      seen.add(h.account.id);
      res.push(h.account);
    }
  }
  return res;
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => { el.classList.add('toast-out'); setTimeout(() => el.remove(), 220); }, 3200);
}

/* ---------- i18n ---------- */
const I18N = {
  id: {
    addAccount: 'Tambah Akun', settings: 'Pengaturan', settingsTitle: 'Pengaturan',
    chatUtama: 'Chat Utama', chatUtamaSub: 'Satu ruang buat semua akunmu',
    profileSub: 'Klik untuk ubah nama & foto',
    hint: '⌘N akun baru · ⌘B broadcast · ⌘1–9 pindah akun',
    home: 'Beranda', reload: 'Muat Ulang', sleep: 'Tidurkan',
    emptyTitle: 'Semua akun Web & API kamu, satu jendela.',
    addFirst: 'Tambah Akun Pertamaku',
    cuRecipients: 'Target default (atau pakai @mention):', send: 'Kirim',
    cancel: 'Batal', save: 'Simpan', close: 'Tutup', sendBroadcast: 'Kirim Broadcast',
    choosePhoto: 'Pilih foto akun…', removePhoto: 'Hapus foto',
    appearance: 'Tampilan', theme: 'Tema (25 — klik tema untuk langsung dipakai, atau Coba untuk pratinjau)', mode: 'Mode terang / gelap',
    modeSub: 'Berlaku untuk semua tema.', language: 'Bahasa',
    behavior: 'Perilaku', pollSpeed: 'Kecepatan cek balasan Chat Utama',
    pollFast: 'Cepat (0,5 detik) — balasan tampil nyaris seketika',
    pollNormal: 'Normal (0,7 detik)', pollEco: 'Hemat (1,5 detik)',
    chatPrefix: 'Tandai pesan Chat Utama dengan awalan [Chat Utama HaeMuse]',
    about: 'Tentang',
    aboutDesc: 'Kelola banyak akun Web & API dalam satu jendela — slot terisolasi, broadcast, dan Chat Utama.',
    madeBy: 'Dibuat oleh Muhafiz Khairi.',
    noAccounts: 'Belum ada akun', pickAccount: 'Pilih akun di sebelah kiri',
    slotActive: '● Slot aktif', profileYours: 'Profil kamu',
    searchPh: 'Cari akun…',
  },
  en: {
    addAccount: 'Add Account', settings: 'Settings', settingsTitle: 'Settings',
    chatUtama: 'Main Chat', chatUtamaSub: 'One room for all your accounts',
    profileSub: 'Click to change name & photo',
    hint: '⌘N new account · ⌘B broadcast · ⌘1–9 switch account',
    home: 'Home', reload: 'Reload', sleep: 'Sleep',
    emptyTitle: 'All your Web & API accounts, one window.',
    addFirst: 'Add My First Account',
    cuRecipients: 'Default targets (or @mention):', send: 'Send',
    cancel: 'Cancel', save: 'Save', close: 'Close', sendBroadcast: 'Send Broadcast',
    choosePhoto: 'Choose account photo…', removePhoto: 'Remove photo',
    appearance: 'Appearance', theme: 'Themes (25 — click a theme to apply & save, or Try to preview)', mode: 'Light / dark mode',
    modeSub: 'Applies to every theme.', language: 'Language',
    behavior: 'Behavior', pollSpeed: 'Main Chat reply check speed',
    pollFast: 'Fast (0.5s) — replies appear almost instantly',
    pollNormal: 'Normal (0.7s)', pollEco: 'Eco (1.5s)',
    chatPrefix: 'Tag Main Chat messages with the [Chat Utama HaeMuse] prefix',
    about: 'About',
    aboutDesc: 'Manage Web & API accounts in one window — isolated slots, broadcast, and Main Chat.',
    madeBy: 'Made by Muhafiz Khairi.',
    noAccounts: 'No accounts yet', pickAccount: 'Pick an account on the left',
    slotActive: '● Slot active', profileYours: 'Your profile',
    searchPh: 'Search accounts…',
  },
};
const t = (key) => (I18N[state.settings.language] || I18N.id)[key] || I18N.id[key] || key;
let lastLang = '';
function applyI18n() {
  if (lastLang === state.settings.language) return;
  lastLang = state.settings.language;
  document.documentElement.lang = state.settings.language === 'en' ? 'en' : 'id';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  $('search').placeholder = t('searchPh');
}

/* ---------- theme, studio, wallpaper, animations & icons (v0.4.4: 28 tema) ---------- */
const TL = window.HAE_THEME_LOGIC;
const THEMES = TL ? TL.THEMES : [];
let tryThemeId = null;
let lastWorkingThemeId = 'neo';
let themeErrorMsg = '';
let themeFilter = 'all';
let themeSearch = '';
let lastWallpaperUrl = '';
let lastThemeGridRenderSig = '';
const lastLogoSig = { api: '', cu: '' };

function getDisplayThemeId() {
  const s = state.settings || {};
  if (tryThemeId && TL && TL.isValidThemeId(tryThemeId) && s.themeEnabled !== false) return tryThemeId;
  return TL ? TL.getEffectiveThemeId(s) : (s.themeId || 'neo');
}

const iconSvg = (name) => {
  const effId = getDisplayThemeId();
  const setId = TL ? TL.getIconStyleForTheme(effId) : effId;
  const set = (typeof HAE_ICONS !== 'undefined' &&
    (HAE_ICONS[setId] || HAE_ICONS.neo)) || {};
  return set[name] || '';
};

const uiIconSvg = (name, extraCls = '') => {
  const raw = (typeof HAE_UI_ICONS !== 'undefined' && HAE_UI_ICONS[name]) || '';
  if (!raw) return '';
  return extraCls ? `<span class="ui-ico ${extraCls}">${raw}</span>` : `<span class="ui-ico">${raw}</span>`;
};

let lastIconStyle = '';
function applyIcons(root = document) {
  const effId = getDisplayThemeId();
  const styleId = TL ? TL.getIconStyleForTheme(effId) : effId;
  root.querySelectorAll('[data-icon]').forEach((el) => {
    const svg = iconSvg(el.dataset.icon);
    if (svg && el._iconKey !== `${styleId}:${el.dataset.icon}`) {
      el.innerHTML = svg;
      el._iconKey = `${styleId}:${el.dataset.icon}`;
    }
  });
  lastIconStyle = styleId;
}

function applyUiIcons(root = document) {
  if (typeof HAE_UI_ICONS === 'undefined') return;
  root.querySelectorAll('[data-ui-icon]').forEach((el) => {
    const key = el.dataset.uiIcon;
    const svg = HAE_UI_ICONS[key] || '';
    if (svg && el._uiIconKey !== key) {
      el.innerHTML = svg;
      el._uiIconKey = key;
    }
  });
}

function showThemeError(msg) {
  themeErrorMsg = String(msg || '').trim();
  const bar = $('theme-error-banner');
  const txt = $('theme-error-text');
  if (txt) txt.textContent = themeErrorMsg;
  if (bar) bar.classList.toggle('hidden', !themeErrorMsg);
}

function clearThemeError() {
  showThemeError('');
}

let wpErrorWired = false;
let lastWpLibSig = '';
const pendingWpPatches = {};
const wpPatchTimers = {};

function wireWallpaperErrorHandlers() {
  if (wpErrorWired) return;
  wpErrorWired = true;
  const onMediaFail = (kind) => {
    const img = $('live-wp-img');
    const vid = $('live-wp-video');
    if (img) {
      img.classList.add('hidden');
      img.classList.remove('wp-ken-burns');
    }
    if (vid) {
      try { vid.pause(); } catch (_) {}
      vid.classList.add('hidden');
    }
    document.body.classList.remove('has-live-wp');
    const msg = `Live wallpaper (${kind}) gagal dimuat — file hilang atau format/codec tidak didukung. Kembali aman ke latar tema.`;
    showThemeError(msg);
    toast(msg);
  };
  const tryAutoPlayVideo = () => {
    const vid = $('live-wp-video');
    if (!vid || vid.classList.contains('hidden') || !vid.getAttribute('src')) return;
    const s = state.settings || {};
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (s.themeEnabled === false || s.animPaused || s.motionLevel === 'off' || document.hidden || reduced) return;
    if (vid.dataset.userPaused === 'true') return;
    try {
      const p = vid.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  };
  const img = $('live-wp-img');
  const vid = $('live-wp-video');
  if (img) img.addEventListener('error', () => { if (img.getAttribute('src')) onMediaFail('gambar'); });
  if (vid) {
    vid.addEventListener('error', () => { if (vid.getAttribute('src')) onMediaFail('video'); });
    vid.addEventListener('loadeddata', tryAutoPlayVideo);
    vid.addEventListener('canplay', tryAutoPlayVideo);
  }
}

function getEffectiveWallpaper(overrideThemeId) {
  const s = state.settings || {};
  if (TL && TL.resolveActiveWallpaper) {
    return TL.resolveActiveWallpaper({ ...s, themeEnabled: true }, overrideThemeId || getDisplayThemeId());
  }
  return s.wallpaper && s.wallpaper.url ? s.wallpaper : null;
}

function syncLiveWallpaper(effEnabled, wp, settingsObj) {
  wireWallpaperErrorHandlers();
  const s = settingsObj || state.settings || {};
  const img = $('live-wp-img');
  const vid = $('live-wp-video');
  const activeWp = effEnabled && wp && wp.url ? wp : null;
  document.body.classList.toggle('has-live-wp', !!activeWp);
  const animBlocked = !!s.animPaused || s.motionLevel === 'off';
  document.body.classList.toggle('wp-anim-paused', animBlocked);

  const globalVeil = typeof s.veilOpacity === 'number' ? s.veilOpacity : 0.84;
  const effVeil = (activeWp && typeof activeWp.veilOpacity === 'number') ? activeWp.veilOpacity : globalVeil;
  document.body.style.setProperty('--wp-veil-opacity', String(effVeil));

  if (!activeWp) {
    document.body.style.removeProperty('--wp-fit');
    document.body.style.removeProperty('--wp-pos');
    document.body.style.removeProperty('--wp-filter');
    document.body.style.removeProperty('--wp-scale');
    if (img) {
      img.classList.add('hidden');
      img.classList.remove('wp-ken-burns');
      img.removeAttribute('src');
    }
    if (vid) {
      try { vid.pause(); } catch (_) {}
      vid.classList.add('hidden');
      vid.dataset.userPaused = 'false';
      vid.removeAttribute('src');
      try { vid.load(); } catch (_) {}
    }
    lastWallpaperUrl = '';
    return;
  }

  const fit = activeWp.fit === 'contain' ? 'contain' : 'cover';
  const pos = activeWp.position || 'center';
  const blur = typeof activeWp.blur === 'number' && Number.isFinite(activeWp.blur) ? Math.max(0, Math.min(24, activeWp.blur)) : 0;
  const bright = typeof activeWp.brightness === 'number' && Number.isFinite(activeWp.brightness) ? Math.max(0.3, Math.min(1.6, activeWp.brightness)) : 1.0;
  const filters = [];
  if (blur > 0) filters.push(`blur(${blur}px)`);
  if (Math.abs(bright - 1) > 0.005) filters.push(`brightness(${bright})`);
  const filterStr = filters.length ? filters.join(' ') : 'none';
  const blurScale = (blur > 0 && fit === 'cover') ? (1 + blur * 0.004) : 1;

  document.body.style.setProperty('--wp-fit', fit);
  document.body.style.setProperty('--wp-pos', pos);
  document.body.style.setProperty('--wp-filter', filterStr);
  document.body.style.setProperty('--wp-scale', String(blurScale));

  const wpKey = `${activeWp.type}|${activeWp.url}`;
  if (activeWp.type === 'video') {
    if (img) {
      img.classList.add('hidden');
      img.classList.remove('wp-ken-burns');
      img.removeAttribute('src');
    }
    if (vid) {
      vid.loop = true;
      vid.playsInline = true;
      vid.autoplay = true;
      const shouldMute = activeWp.muted !== false;
      vid.muted = shouldMute;
      vid.defaultMuted = shouldMute;
      vid.dataset.userPaused = activeWp.paused ? 'true' : 'false';
      if (lastWallpaperUrl !== wpKey || vid.getAttribute('src') !== activeWp.url) {
        vid.src = activeWp.url;
        lastWallpaperUrl = wpKey;
        try { vid.load(); } catch (_) {}
      }
      vid.classList.remove('hidden');
      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const shouldPause = !!activeWp.paused || animBlocked || document.hidden || reduced;
      if (shouldPause) {
        try { vid.pause(); } catch (_) {}
      } else {
        try { const p = vid.play(); if (p && typeof p.catch === 'function') p.catch(() => {}); } catch (_) {}
      }
    }
  } else {
    if (vid) {
      try { vid.pause(); } catch (_) {}
      vid.classList.add('hidden');
      vid.dataset.userPaused = 'false';
      vid.removeAttribute('src');
    }
    if (img) {
      if (lastWallpaperUrl !== wpKey || img.getAttribute('src') !== activeWp.url) {
        img.src = activeWp.url;
        lastWallpaperUrl = wpKey;
      }
      img.classList.remove('hidden');
      const isAnimatedImg = !!(activeWp.animated || activeWp.format === 'gif');
      const useKenBurns = !isAnimatedImg && activeWp.kenBurns !== false && !animBlocked;
      img.classList.toggle('wp-ken-burns', useKenBurns);
    }
  }
}

function syncThemePowerUi() {
  const s = state.settings || {};
  const pickerState = TL ? TL.getThemePickerState(s) : {
    enabled: s.themeEnabled !== false,
    pickerDisabled: s.themeEnabled === false,
    statusLabel: s.themeEnabled !== false ? 'Tema: ON' : 'Tema: OFF (Neo Brutal)',
    sidebarLabel: s.themeEnabled !== false ? 'Tema ON' : 'Tema OFF',
    notice: s.themeEnabled === false ? 'Tema sedang OFF — nyalakan Tema ON untuk memilih tema.' : '',
  };
  const powerOn = pickerState.enabled;

  const sidePower = $('btn-theme-power');
  if (sidePower) {
    sidePower.classList.toggle('is-on', powerOn);
    sidePower.classList.toggle('is-off', !powerOn);
    sidePower.setAttribute('aria-pressed', powerOn ? 'true' : 'false');
    sidePower.title = powerOn
      ? `Tema aktif (${pickerState.savedThemeName || 'Neo Brutal'}) — klik untuk matikan (kembali ke Neo Brutal)`
      : 'Tema kustom sedang OFF (Neo Brutal bawaan) — klik untuk nyalakan kembali';
  }
  const sidePowerLbl = $('btn-theme-power-label');
  if (sidePowerLbl) sidePowerLbl.textContent = pickerState.sidebarLabel;

  const setPower = $('btn-theme-power-settings');
  if (setPower) {
    setPower.classList.toggle('is-on', powerOn);
    setPower.classList.toggle('is-off', !powerOn);
    setPower.setAttribute('aria-pressed', powerOn ? 'true' : 'false');
  }
  const setPowerLbl = $('btn-theme-power-settings-label');
  if (setPowerLbl) setPowerLbl.textContent = powerOn ? 'Tema: ON' : 'Tema: OFF (Neo Brutal)';

  const statusPill = $('theme-picker-status');
  if (statusPill) {
    statusPill.textContent = pickerState.statusLabel;
    statusPill.classList.toggle('is-on', powerOn);
    statusPill.classList.toggle('is-off', !powerOn);
  }

  const offNotice = $('theme-off-notice');
  const offNoticeText = $('theme-off-notice-text');
  if (offNoticeText) offNoticeText.textContent = pickerState.notice;
  if (offNotice) offNotice.classList.toggle('hidden', powerOn);

  const wrap = $('theme-picker-wrap');
  if (wrap) {
    wrap.classList.toggle('is-disabled', pickerState.pickerDisabled);
    wrap.setAttribute('aria-disabled', pickerState.pickerDisabled ? 'true' : 'false');
    wrap.querySelectorAll('button, input').forEach((el) => {
      el.disabled = pickerState.pickerDisabled;
    });
  }
  for (const boxId of ['studio-controls-box', 'anim-controls-box']) {
    const box = $(boxId);
    if (!box) continue;
    box.classList.toggle('is-disabled', pickerState.pickerDisabled);
    box.querySelectorAll('button, input, select').forEach((el) => {
      el.disabled = pickerState.pickerDisabled;
    });
  }
}

function applyIconThemeTokens(effId, mode) {
  if (!TL || !TL.getThemeIconTokens) return;
  const tk = TL.getThemeIconTokens(effId, mode);
  const st = document.body.style;
  st.setProperty('--icon-color', tk.iconColor);
  st.setProperty('--icon-muted', tk.iconMuted);
  st.setProperty('--icon-accent', tk.iconAccent);
  st.setProperty('--icon-on-accent', tk.iconOnAccent);
  st.setProperty('--icon-surface', tk.iconSurface);
  st.setProperty('--icon-ok', tk.iconOk);
  st.setProperty('--icon-warn', tk.iconWarn);
  st.setProperty('--icon-danger', tk.iconDanger);
  st.setProperty('--on-accent-3', tk.onAccent3);
}

let lastThemeKey = '';
function applyTheme() {
  const s = state.settings || {};
  const light = s.theme === 'light';
  const mode = light ? 'light' : 'dark';
  const powerOn = s.themeEnabled !== false;
  if (!powerOn && tryThemeId) tryThemeId = null;
  const effEnabled = powerOn;

  const requestedId = effEnabled
    ? (tryThemeId || s.themeId || 'neo')
    : 'neo';

  let effId = 'neo';
  let th = TL ? TL.getThemeById('neo') : { id: 'neo', name: 'Neo Brutal', asciiScene: null };

  try {
    if (TL && TL.resolveSafeTheme) {
      const resolved = TL.resolveSafeTheme(requestedId, lastWorkingThemeId);
      effId = resolved.themeId;
      th = resolved.theme;
      if (!resolved.ok) {
        tryThemeId = null;
        if (effEnabled && s.themeId === requestedId) {
          s.themeId = effId;
        }
        showThemeError(resolved.error);
        toast(resolved.error);
      }
    } else {
      effId = requestedId;
    }

    const isAscii = !!(th && th.asciiScene);
    const studio = TL ? TL.getEffectiveStudioConfig({ ...s, themeEnabled: effEnabled }, effId) : null;
    const ambient = TL ? TL.resolveAmbientEffect({ ...s, themeEnabled: effEnabled }, effId) : 'none';
    const edge = TL ? TL.resolveEdgeEffect({ ...s, themeEnabled: effEnabled }, effId) : 'none';
    const veil = typeof s.veilOpacity === 'number' ? s.veilOpacity : 0.84;

    const key = `${effId}:${mode}:${effEnabled ? 'on' : 'off'}`;
    if (lastThemeKey && lastThemeKey !== key) {
      document.body.classList.add('theme-anim');
      setTimeout(() => document.body.classList.remove('theme-anim'), 320);
    }
    lastThemeKey = key;

    const curIconStyle = TL ? TL.getIconStyleForTheme(effId) : 'neo';
    document.body.dataset.theme = mode;
    document.body.dataset.themeId = effId;
    document.body.dataset.iconStyle = curIconStyle;
    document.body.dataset.asciiTheme = isAscii ? 'true' : 'false';
    document.body.style.setProperty('--veil-opacity', String(veil));

    applyIconThemeTokens(effId, mode);

    if (studio) {
      document.body.dataset.studioActive = effEnabled ? 'true' : 'false';
      document.body.dataset.bubbleStyle = effEnabled ? studio.bubbleStyle : 'brutal';
      document.body.dataset.composerStyle = effEnabled ? studio.composerStyle : 'brutal';
      document.body.style.setProperty('--studio-avatar-size', `${studio.avatarSize}px`);
      document.body.style.setProperty('--studio-avatar-radius', `${studio.avatarRadius}%`);
    }

    const hasBgFx = effEnabled && (isAscii || ambient !== 'none');
    document.body.classList.toggle('has-bg-fx', hasBgFx);
    const activeWp = effEnabled
      ? (TL && TL.resolveActiveWallpaper ? TL.resolveActiveWallpaper({ ...s, themeEnabled: effEnabled }, effId) : s.wallpaper)
      : null;
    syncLiveWallpaper(effEnabled, activeWp, s);

    if (lastIconStyle !== curIconStyle) applyIcons();
    applyUiIcons();

    for (const id of ['btn-theme', 'btn-theme-settings']) {
      const el = $(id);
      if (!el) continue;
      el.classList.toggle('is-light', light);
      el.setAttribute('aria-checked', light ? 'true' : 'false');
      el.title = light ? 'Ganti ke mode gelap' : 'Ganti ke mode terang';
    }

    syncThemePowerUi();

    let bgFxReady = false;
    if (window.HAE_THEME_ENGINE) {
      const engRes = window.HAE_THEME_ENGINE.configure({
        themeId: effId,
        mode,
        themeEnabled: effEnabled,
        asciiScene: effEnabled ? (th.asciiScene || null) : null,
        ambient,
        edge,
        paused: !!s.animPaused,
        motionLevel: s.motionLevel || 'standard',
        intensity: typeof s.animIntensity === 'number' ? s.animIntensity : 1.0,
        veilOpacity: veil,
        hasWallpaper: !!(effEnabled && activeWp && activeWp.url),
        wallpaperPaused: !!(activeWp && activeWp.paused),
      });
      if (engRes && engRes.ok) {
        bgFxReady = !!engRes.activeBg;
      } else if (engRes && !engRes.ok) {
        bgFxReady = false;
        const msg = `Animasi tema "${th.name}" gagal dimuat (${engRes.error || 'canvas error'}). Latar solid tema tetap dipakai agar tidak blank.`;
        showThemeError(msg);
        toast(msg);
      }
    }
    document.body.classList.toggle('bg-fx-ready', hasBgFx && bgFxReady);

    if (effEnabled) lastWorkingThemeId = effId;

    if (state.dashboardOpen && activeDashTab === 'monitor') {
      drawSevenDayChart((state.monitor && state.monitor.series7) || []);
    }
    return { ok: true, themeId: effId };
  } catch (err) {
    // Fallback aman terakhir: pastikan UI tidak pernah blank
    const fb = TL ? TL.getThemeById(lastWorkingThemeId || 'neo') : { id: 'neo', name: 'Neo Brutal' };
    document.body.dataset.theme = mode;
    document.body.dataset.themeId = fb.id;
    document.body.dataset.iconStyle = TL ? TL.getIconStyleForTheme(fb.id) : 'neo';
    document.body.dataset.asciiTheme = 'false';
    document.body.classList.remove('has-bg-fx', 'bg-fx-ready', 'has-live-wp');
    try { applyIconThemeTokens(fb.id, mode); } catch (_) {}
    try { applyIcons(); applyUiIcons(); } catch (_) {}
    try { syncThemePowerUi(); } catch (_) {}
    const msg = `Tema gagal dimuat (${err && err.message ? err.message : err}). Kembali aman ke ${fb.name}.`;
    showThemeError(msg);
    toast(msg);
    return { ok: false, themeId: fb.id, error: msg };
  }
}

function updateProviderLogo(slotKey, elId, accountOrModel, isWorking, forceSpin = false) {
  const el = $(elId);
  if (!el || !TL) return;
  const logo = TL.detectProviderLogo(accountOrModel);
  const modelKey = typeof accountOrModel === 'string'
    ? accountOrModel
    : (accountOrModel ? `${accountOrModel.id}:${accountOrModel.provider || ''}:${accountOrModel.model || ''}` : 'none');
  const changed = lastLogoSig[slotKey] && lastLogoSig[slotKey] !== modelKey;
  lastLogoSig[slotKey] = modelKey;

  // v0.4.3: provider tanpa logo resmi (detectProviderLogo -> null) tidak
  // menampilkan logo sama sekali — pill logo disembunyikan, bukan diganti
  // logo geometris palsu. v0.4.4: companion pixel TIDAK ikut provider/model
  // lagi (quad spesies tetap) — jadi tidak ada fallback sprite di sini.
  if (!logo) {
    if (el.dataset.provider !== '') {
      el.dataset.provider = '';
      el.innerHTML = '';
    }
    el.style.display = 'none';
    el.title = '';
    el.classList.remove('working', 'spin');
    applyLogoOffset(slotKey, elId);
    return;
  }
  el.style.display = '';
  if (el.dataset.provider !== logo.id) {
    el.dataset.provider = logo.id;
    el.innerHTML = logo.svg;
  }
  el.style.color = logo.color;
  el.title = `${logo.name} — ${logo.desc} — seret untuk memindah.`;
  el.classList.toggle('working', !!isWorking);
  applyLogoOffset(slotKey, elId);

  if (forceSpin || changed) {
    el.classList.remove('spin');
    void el.offsetWidth;
    el.classList.add('spin');
  }
}

/* ---------- Logo provider bisa diseret di bar prompt (v0.4.1) ----------
   Hafiz: logo di bar prompt kecil banget, maunya gede & interaktif kayak
   logo di TikTok. Logo kini 44px (CSS .plogo) + bisa diseret horizontal di
   dalam bar; posisi tersimpan persisten di settings.logoOffset {cu, api}.
   Animasi tetap pakai keyframes lama (plogoPulse/plogoSpin/dll). */
function applyLogoOffset(slotKey, elId) {
  const el = $(elId);
  if (!el) return;
  // Jangan timpa posisi saat logo sedang diseret — kalau tidak, tiap
  // pushState/update bar (mis. timer Chat Utama tiap detik) mengembalikan
  // logo ke posisi tersimpan dan drag terasa "tidak bisa digeser" (Mac).
  if (el._logoDragging) return;
  const raw = (state.settings.logoOffset && state.settings.logoOffset[slotKey]) || 0;
  const off = (window.HAE_THEME_LOGIC && HAE_THEME_LOGIC.clampLogoOffset)
    ? HAE_THEME_LOGIC.clampLogoOffset(raw)
    : Math.max(-160, Math.min(160, Number(raw) || 0));
  el.style.translate = `${off}px 0`;
}
function initLogoDrag(slotKey, elId) {
  const el = $(elId);
  if (!el || el._logoDragInit) return;
  el._logoDragInit = true;
  if (!/seret/i.test(el.title || '')) el.title = `${el.title || 'Logo provider'} — seret untuk memindah.`;
  let startX = 0, startOff = 0, dragging = false, moved = false;
  el.addEventListener('pointerdown', (e) => {
    startX = e.clientX;
    startOff = (state.settings.logoOffset && state.settings.logoOffset[slotKey]) || 0;
    dragging = true;
    moved = false;
    el._logoDragging = true;
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 4) { moved = true; el.classList.add('dragging'); }
    if (moved) {
      const next = (window.HAE_THEME_LOGIC && HAE_THEME_LOGIC.clampLogoOffset)
        ? HAE_THEME_LOGIC.clampLogoOffset(startOff + dx)
        : Math.max(-160, Math.min(160, Math.round(startOff + dx)));
      el.style.translate = `${next}px 0`;
      el._logoDragOffset = next;
    }
  });
  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    el._logoDragging = false;
    el.classList.remove('dragging');
    if (moved && typeof el._logoDragOffset === 'number') {
      const patch = { logoOffset: { ...(state.settings.logoOffset || {}), [slotKey]: el._logoDragOffset } };
      state.settings.logoOffset = patch.logoOffset;
      window.hae.setSettings(patch).catch(() => {});
    }
  };
  el.addEventListener('pointerup', endDrag);
  el.addEventListener('pointercancel', endDrag);
  // Habis diseret, klik lepasnya jangan sampai malah buka model picker.
  el.addEventListener('click', (e) => {
    if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; }
  }, true);
}

/* ---------- Strip 8 logo provider resmi di bar prompt (v0.4.3) ----------
   v0.4.1 hanya menampilkan SATU logo (akun aktif) — Hafiz lihat cuma
   1 logo. Strip ini menampilkan kedelapan logo resmi (Muse, Claude,
   Gemini, GPT, DeepSeek, Qwen, Ollama, Kimi); strip digeser horizontal
   (drag) untuk melihat logo yang tersembunyi; klik logo membuka model
   picker slot itu (sama seperti tombol model). */
function renderLogoStrip(slotKey, stripId) {
  const strip = $(stripId);
  if (!strip || !TL || !TL.buildLogoStripHTML || !TL.detectProviderLogo) return;
  const acc = slotKey === 'cu'
    ? (state.accounts.find((a) => a.kind === 'api') || state.accounts.find((a) => a.kind === 'web'))
    : (state.accounts.find((a) => a.id === state.activeId) || state.accounts.find((a) => a.kind === 'api'));
  const detected = TL.detectProviderLogo(acc || null);
  const activeLogo = detected ? detected.id : null;
  if (strip.dataset.activeLogo !== (activeLogo || '') || !strip.children.length) {
    strip.innerHTML = TL.buildLogoStripHTML(activeLogo);
    strip.dataset.activeLogo = activeLogo || '';
  }
  if (strip._stripInit) return;
  strip._stripInit = true;
  let sx = 0, sLeft = 0, dragging = false, moved = false;
  strip.addEventListener('pointerdown', (e) => {
    sx = e.clientX; sLeft = strip.scrollLeft;
    dragging = true; moved = false;
    try { strip.setPointerCapture(e.pointerId); } catch (_) {}
  });
  strip.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - sx;
    if (Math.abs(dx) > 5) moved = true;
    if (moved) strip.scrollLeft = sLeft - dx;
  });
  const endStripDrag = () => { dragging = false; };
  strip.addEventListener('pointerup', endStripDrag);
  strip.addEventListener('pointercancel', endStripDrag);
  strip.addEventListener('click', (e) => {
    const item = e.target && e.target.closest ? e.target.closest('[data-logo-id]') : null;
    if (!item) return;
    if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; return; }
    item.classList.remove('spin'); void item.offsetWidth; item.classList.add('spin');
    openPrismModelDropdown(item, slotKey);
  }, true);
}

/* ---------- Bottom logo bar: SATU entry point (v0.4.2) ----------
   Seluruh isi logo di bar bawah (logo akun aktif di pill model + strip
   8 logo resmi) di-render dari sini saja — JANGAN panggil updateProviderLogo /
   renderLogoStrip langsung dari tempat lain untuk bar bawah. Rework
   desain dari TikTok Hafiz nanti cukup mengubah fungsi ini + isi
   #cu-bottom-logo-bar / #api-bottom-logo-bar di index.html. Teks pill
   Kuota sengaja TIDAK di sini: isinya beda per slot (API: $/token,
   Chat Utama: Kuota (n) / biaya hari ini) dan tetap diurus fungsi
   update bar masing-masing. */
const BOTTOM_LOGO_BAR = {
  cu: { bar: 'cu-bottom-logo-bar', logo: 'cu-provider-logo', strip: 'cu-logo-strip' },
  api: { bar: 'api-bottom-logo-bar', logo: 'api-provider-logo', strip: 'api-logo-strip' },
};
function renderBottomLogoBar(slotKey, account, isWorking) {
  const ids = BOTTOM_LOGO_BAR[slotKey];
  if (!ids || !$(ids.bar)) return;
  updateProviderLogo(slotKey, ids.logo, account || null, !!isWorking);
  renderLogoStrip(slotKey, ids.strip);
}

async function toggleThemePower(forceValue) {
  const next = typeof forceValue === 'boolean' ? forceValue : (state.settings.themeEnabled === false);
  tryThemeId = null;
  clearThemeError();
  state.settings.themeEnabled = next;
  applyTheme();
  if (!$('modal-settings').classList.contains('hidden')) renderSettings();
  try {
    await window.hae.setSettings({ themeEnabled: next });
    toast(next ? 'Tema kustom diaktifkan kembali ✓' : 'Tema dimatikan — kembali ke Neo Brutal (setelan tersimpan)');
  } catch (err) {
    const msg = `Gagal menyimpan status tema: ${(err && err.message) || err}`;
    showThemeError(msg);
    toast(msg);
  }
}
$('btn-theme-power').addEventListener('click', () => toggleThemePower());
$('btn-theme-power-settings').addEventListener('click', () => toggleThemePower());
$('btn-theme-enable-from-notice').addEventListener('click', () => toggleThemePower(true));
$('btn-theme-error-dismiss').addEventListener('click', clearThemeError);

async function toggleMode() {
  const next = state.settings.theme === 'light' ? 'dark' : 'light';
  state.settings.theme = next;
  applyTheme();
  if (!$('modal-settings').classList.contains('hidden')) renderThemeGrid(true);
  await window.hae.setSettings({ theme: next });
}
$('btn-theme').addEventListener('click', toggleMode);
$('btn-theme-settings').addEventListener('click', toggleMode);

/* ---------- settings, theme picker (28), studio & backup ---------- */
let studioSelectsFilled = false;
function ensureStudioSelects() {
  if (studioSelectsFilled || !TL) return;
  studioSelectsFilled = true;
  $('field-studio-bubble').innerHTML = TL.BUBBLE_STYLES.map((b) =>
    `<option value="${b.id}">${esc(b.name)} — ${esc(b.desc)}</option>`).join('');
  $('field-studio-composer').innerHTML = TL.COMPOSER_STYLES.map((c) =>
    `<option value="${c.id}">${esc(c.name)} — ${esc(c.desc)}</option>`).join('');
  $('field-ambient-effect').innerHTML = TL.AMBIENT_EFFECTS.map((a) =>
    `<option value="${a.id}">${esc(a.name)} — ${esc(a.desc)}</option>`).join('');
  $('field-edge-effect').innerHTML = TL.EDGE_EFFECTS.map((e) =>
    `<option value="${e.id}">${esc(e.name)} — ${esc(e.desc)}</option>`).join('');
}

function updateThemeGridSelectionInPlace() {
  const s = state.settings || {};
  const disabled = s.themeEnabled === false;
  const grid = $('theme-grid');
  if (!grid) return;
  grid.querySelectorAll('.theme-card[data-theme-id]').forEach((card) => {
    const id = card.dataset.themeId;
    const isSaved = !disabled && s.themeId === id;
    const isTrying = !disabled && tryThemeId === id;
    card.classList.toggle('on', isSaved);
    card.classList.toggle('trying', isTrying);
    const tryBtn = card.querySelector('[data-theme-try]');
    if (tryBtn) {
      tryBtn.textContent = isTrying ? 'Dicoba' : 'Coba';
      tryBtn.disabled = disabled;
    }
    const applyBtn = card.querySelector('[data-theme-apply]');
    if (applyBtn) {
      applyBtn.textContent = isSaved ? 'Aktif' : 'Pakai';
      applyBtn.disabled = disabled;
    }
    const prev = card.querySelector('.theme-preview');
    if (prev) {
      let chk = prev.querySelector('.tp-check');
      if (isSaved && !chk) {
        chk = document.createElement('span');
        chk.className = 'tp-check';
        chk.innerHTML = iconSvg('check');
        prev.appendChild(chk);
      } else if (!isSaved && chk) {
        chk.remove();
      } else if (isSaved && chk) {
        chk.innerHTML = iconSvg('check');
      }
    }
  });
}

function renderThemeGrid(forceRebuild = false) {
  const s = state.settings || {};
  const disabled = s.themeEnabled === false;
  const q = themeSearch.trim().toLowerCase();
  const mode = s.theme === 'light' ? 'light' : 'dark';
  const filtered = THEMES.filter((th) => {
    if (themeFilter === 'builtin' && th.batch !== 'builtin') return false;
    if (themeFilter === 'ascii' && (th.batch === 'builtin' || th.batch === 'simple')) return false;
    if (themeFilter === 'simple' && th.batch !== 'simple') return false;
    if (themeFilter === 'dark' && th.defaultMode !== 'dark') return false;
    if (themeFilter === 'light' && th.defaultMode !== 'light') return false;
    if (q && !`${th.name} ${th.desc} ${th.source} ${th.id}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const tryBar = $('theme-try-bar');
  if (tryThemeId && !disabled) {
    const tObj = TL.getThemeById(tryThemeId);
    $('theme-try-label').textContent = `Sedang pratinjau: ${tObj.name} (klik Terapkan untuk menyimpan)`;
    tryBar.classList.remove('hidden');
  } else {
    tryBar.classList.add('hidden');
  }

  syncThemePowerUi();

  const structuralSig = `${mode}|${disabled ? 'off' : 'on'}|${filtered.map((th) => th.id).join(',')}`;
  if (!forceRebuild && structuralSig === lastThemeGridRenderSig && $('theme-grid').children.length) {
    updateThemeGridSelectionInPlace();
    return;
  }
  lastThemeGridRenderSig = structuralSig;

  $('theme-grid').innerHTML = filtered.length
    ? filtered.map((th) => {
      const isSaved = !disabled && s.themeId === th.id;
      const isTrying = !disabled && tryThemeId === th.id;
      const pal = (th.pal && th.pal[mode]) || { bg: th.sw[0], panel: th.sw[1], acc: th.sw[2], acc2: th.sw[3] };
      const tag = th.batch === 'builtin' ? 'Bawaan' : (th.batch === 'simple' ? 'Simpel' : (th.batch === 'batch1' ? 'ASCII · B1' : (th.batch === 'batch2' ? 'ASCII · B2' : 'ASCII · B3')));
      return `
        <div class="theme-card ${isSaved ? 'on' : ''} ${isTrying ? 'trying' : ''}" data-theme-id="${th.id}" title="${esc(th.name)} — ${esc(th.desc)}">
          <span class="theme-preview" style="background:${pal.bg}">
            <canvas class="theme-preview-canvas" width="160" height="74" data-preview-theme="${th.id}"></canvas>
            <span class="tp-side" style="background:${pal.panel}">
              <span class="tp-dot" style="background:${pal.acc}"></span>
              <span class="tp-line"></span><span class="tp-line short"></span>
            </span>
            <span class="tp-main">
              <span class="tp-bubble them" style="background:${pal.panel}"></span>
              <span class="tp-bubble me" style="background:${pal.acc}"></span>
              <span class="tp-btn" style="background:${pal.acc2}"></span>
            </span>
            ${isSaved ? `<span class="tp-check">${iconSvg('check')}</span>` : ''}
          </span>
          <div class="theme-card-foot">
            <span class="theme-card-name">${esc(th.name)}</span>
            <span class="theme-card-tag">${tag}</span>
            <span class="theme-card-actions">
              <button type="button" class="theme-mini-btn" data-theme-try="${th.id}" ${disabled ? 'disabled' : ''}>${isTrying ? 'Dicoba' : 'Coba'}</button>
              <button type="button" class="theme-mini-btn apply" data-theme-apply="${th.id}" ${disabled ? 'disabled' : ''}>${isSaved ? 'Aktif' : 'Pakai'}</button>
            </span>
          </div>
          <span class="theme-card-desc">${esc(th.desc)}</span>
        </div>`;
    }).join('')
    : '<div class="list-empty">Tidak ada tema yang cocok dengan pencarian.</div>';

  // Daftarkan mini-canvas pratinjau agar beranimasi di dalam pemilih tema (hanya saat Tema ON)
  if (window.HAE_THEME_ENGINE && !$('modal-settings').classList.contains('hidden')) {
    if (disabled) {
      window.HAE_THEME_ENGINE.clearPreviews();
    } else {
      const previews = [...$('theme-grid').querySelectorAll('canvas[data-preview-theme]')].map((canvas) => {
        const th = TL.getThemeById(canvas.dataset.previewTheme);
        return { canvas, themeId: th.id, asciiScene: th.asciiScene, mode };
      });
      window.HAE_THEME_ENGINE.registerPreviews(previews);
    }
  }
}

function renderStudioControls() {
  ensureStudioSelects();
  const s = state.settings || {};
  const targetId = getDisplayThemeId();
  const th = TL.getThemeById(targetId);
  const ov = (s.studioOverrides && s.studioOverrides[targetId]) || {};
  const eff = TL.getEffectiveStudioConfig({ ...s, themeEnabled: true }, targetId);

  $('studio-target-label').textContent = `Kustomisasi bentuk untuk: ${th.name}`;
  $('field-studio-bubble').value = ov.bubbleStyle || 'default';
  $('field-studio-composer').value = ov.composerStyle || 'default';
  $('field-studio-avatar-size').value = String(eff.avatarSize);
  $('val-studio-avatar-size').textContent = `${eff.avatarSize}px`;
  $('field-studio-avatar-radius').value = String(eff.avatarRadius);
  $('val-studio-avatar-radius').textContent = `${eff.avatarRadius}%`;

  renderWallpaperControls(targetId, th);

  const pauseBtn = $('btn-anim-pause');
  if (pauseBtn) {
    pauseBtn.innerHTML = s.animPaused
      ? `${uiIconSvg('play')}<span>Lanjutkan Animasi</span>`
      : `${uiIconSvg('pause')}<span>Pause Animasi</span>`;
  }
  $('field-ambient-effect').value = s.ambientEffect || 'auto';
  $('field-edge-effect').value = s.edgeEffect || 'auto';
  const inten = typeof s.animIntensity === 'number' ? s.animIntensity : 1.0;
  $('field-anim-intensity').value = String(inten);
  $('val-anim-intensity').textContent = `${inten.toFixed(1)}×`;
  const veilPct = Math.round((typeof s.veilOpacity === 'number' ? s.veilOpacity : 0.84) * 100);
  $('field-veil-opacity').value = String(veilPct);
  $('val-veil-opacity').textContent = `${veilPct}%`;
  syncThemePowerUi();
}

function renderSettings() {
  const s = state.settings;
  renderThemeGrid();
  renderStudioControls();
  $('field-language').value = s.language;
  $('field-poll-speed').value = s.pollSpeed;
  $('field-chat-prefix').checked = !!s.chatPrefix;
  $('field-pixel-companion').checked = s.pixelCompanion !== false;
  $('field-follow-model').checked = s.followModelAccent !== false;
  $('field-motion-level').value = s.motionLevel || 'standard';
  $('about-version').textContent = state.version ? `v${state.version}` : '';
  renderCompanionCodex();
}

/* ---------- Buku Codex Companion (v0.4.3, adaptasi Prism) ---------- */
// Codex typing (ala Prism): tanda baca -> typing_punct, "/" di awal kata -> slash_theater.
function companionTypingHook(slotKey, val) {
  const PC = window.HAE_PIXEL_COMPANION;
  if (!PC || typeof val !== 'string' || !val) return;
  if (/(^|\s)\/$/.test(val)) PC.recordForSlot(slotKey, 'slash_theater');
  else if (/[.?!]$/.test(val)) PC.recordForSlot(slotKey, 'typing_punct');
}

function renderCompanionCodex() {
  const PC = window.HAE_PIXEL_COMPANION;
  const bondEl = $('codex-bond'), gridEl = $('codex-grid');
  if (!PC || !bondEl || !gridEl) return;
  const snap = PC.getBondSnapshot();
  // v0.4.4: Codex menampilkan spesies dengan XP terbanyak (quad tetap).
  const activeId = (PC.SPECIES || ['clawd', 'cat', 'dragon', 'whale'])
    .reduce((best, id) => ((snap.pets[id] || { xp: 0 }).xp > (snap.pets[best] || { xp: 0 }).xp ? id : best), 'clawd');
  const pet = snap.pets[activeId] || { xp: 0, lv: 1, title: 'Kenalan', progress: 0, nextMinXp: 30 };
  const name = (PC.SPECIES_NAMES && PC.SPECIES_NAMES[activeId]) || activeId;
  bondEl.innerHTML = `<span class="codex-lv">Lv ${pet.lv} · ${esc(pet.title)}</span><span>${esc(name)} · ${pet.xp} XP</span>`
    + `<span class="codex-bar"><i style="width:${Math.round((pet.progress || 0) * 100)}%"></i></span>`
    + `<span>${pet.nextMinXp ? `${pet.nextMinXp - pet.xp} XP lagi ke Lv ${pet.lv + 1}` : 'Level maks!'}</span>`;
  gridEl.innerHTML = PC.CODEX_CATALOG.map((e) => {
    const meta = PC.CODEX_META[e.id] || { name: e.id, hint: '' };
    const rec = snap.codex[e.id];
    const done = !!rec && rec.n > 0;
    const locked = !!e.soon;
    const secret = !!e.secret && !done;
    const mark = done ? '✓' : (secret ? '?' : '·');
    const label = secret ? '???' : esc(meta.name);
    const hint = locked ? 'Segera hadir' : secret ? 'Rahasia' : esc(meta.hint);
    return `<div class="codex-item${done ? ' done' : ' locked'}"><span class="codex-mark">${mark}</span><span>${label}<span class="codex-hint">${hint}${done ? ` · ${rec.n}x` : ''}</span></span><span class="codex-xp">+${e.xp} XP</span></div>`;
  }).join('');
}

function cancelThemeTry() {
  if (!tryThemeId) return;
  tryThemeId = null;
  applyTheme();
  if (!$('modal-settings').classList.contains('hidden')) {
    renderThemeGrid();
    renderStudioControls();
  }
}

async function commitThemeChoice(id) {
  if (TL && TL.selectTheme) {
    const res = TL.selectTheme(state.settings, id);
    if (!res.ok) {
      showThemeError(res.error);
      toast(res.error);
      return false;
    }
  }
  const prevId = state.settings.themeId || lastWorkingThemeId || 'neo';
  tryThemeId = null;
  clearThemeError();
  state.settings.themeId = id;
  state.settings.themeEnabled = true;

  const applied = applyTheme();
  if (!applied || !applied.ok) {
    state.settings.themeId = prevId;
    applyTheme();
    renderThemeGrid();
    renderStudioControls();
    return false;
  }

  renderThemeGrid();
  renderStudioControls();

  try {
    const saved = await window.hae.setSettings({ themeId: id, themeEnabled: true });
    if (saved && saved.themeId && saved.themeId !== id) {
      throw new Error(`Setelan tersimpan sebagai "${saved.themeId}", bukan "${id}".`);
    }
    toast(`Tema diterapkan & disimpan: ${TL.getThemeById(id).name} ✓`);
    return true;
  } catch (err) {
    state.settings.themeId = prevId;
    applyTheme();
    renderThemeGrid();
    renderStudioControls();
    const msg = `Gagal menyimpan tema "${TL.getThemeById(id).name}" (${(err && err.message) || err}). Kembali ke ${TL.getThemeById(prevId).name}.`;
    showThemeError(msg);
    toast(msg);
    return false;
  }
}

$('btn-settings').addEventListener('click', () => {
  tryThemeId = null;
  lastThemeGridRenderSig = '';
  renderSettings();
  $('backup-status').classList.add('hidden');
  openModal('modal-settings').then(() => renderThemeGrid(true));
});
$('btn-settings-close').addEventListener('click', () => closeModal('modal-settings'));
$('btn-settings-x').addEventListener('click', () => closeModal('modal-settings'));

$('theme-filter-tabs').addEventListener('click', (e) => {
  if (state.settings.themeEnabled === false) return;
  const btn = e.target.closest('[data-theme-filter]');
  if (!btn) return;
  themeFilter = btn.dataset.themeFilter;
  $('theme-filter-tabs').querySelectorAll('.theme-tab').forEach((b) =>
    b.classList.toggle('on', b.dataset.themeFilter === themeFilter));
  renderThemeGrid(true);
});
$('theme-search').addEventListener('input', (e) => {
  if (state.settings.themeEnabled === false) return;
  themeSearch = e.target.value || '';
  renderThemeGrid(true);
});
$('btn-theme-apply-try').addEventListener('click', () => {
  if (tryThemeId) commitThemeChoice(tryThemeId);
});
$('btn-theme-cancel-try').addEventListener('click', cancelThemeTry);

$('theme-grid').addEventListener('click', async (e) => {
  if (state.settings.themeEnabled === false) {
    toast('Tema kustom sedang OFF — nyalakan Tema ON dulu untuk memilih tema.');
    const notice = $('theme-off-notice');
    if (notice) {
      notice.classList.remove('pulse-hint');
      void notice.offsetWidth;
      notice.classList.add('pulse-hint');
    }
    return;
  }
  const tryBtn = e.target.closest('[data-theme-try]');
  if (tryBtn) {
    const id = tryBtn.dataset.themeTry;
    if (!id) return;
    if (id === state.settings.themeId) {
      cancelThemeTry();
      return;
    }
    tryThemeId = id;
    clearThemeError();
    applyTheme();
    renderThemeGrid();
    renderStudioControls();
    return;
  }
  const applyBtn = e.target.closest('[data-theme-apply]');
  const card = e.target.closest('[data-theme-id]');
  const id = (applyBtn && applyBtn.dataset.themeApply) || (card && card.dataset.themeId);
  if (!id) return;
  await commitThemeChoice(id);
});

async function saveStudioPatch(partial) {
  const tid = getDisplayThemeId();
  const cur = (state.settings.studioOverrides && state.settings.studioOverrides[tid]) || {};
  const next = { ...cur, ...partial };
  state.settings.studioOverrides = { ...(state.settings.studioOverrides || {}), [tid]: next };
  applyTheme();
  await window.hae.setSettings({ studioOverrides: { [tid]: next } });
}
$('field-studio-bubble').addEventListener('change', (e) => saveStudioPatch({ bubbleStyle: e.target.value }));
$('field-studio-composer').addEventListener('change', (e) => saveStudioPatch({ composerStyle: e.target.value }));
$('field-studio-avatar-size').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  $('val-studio-avatar-size').textContent = `${v}px`;
  saveStudioPatch({ avatarSize: v });
});
$('field-studio-avatar-radius').addEventListener('input', (e) => {
  const v = Number(e.target.value);
  $('val-studio-avatar-radius').textContent = `${v}%`;
  saveStudioPatch({ avatarRadius: v });
});
$('btn-studio-reset').addEventListener('click', async () => {
  const tid = getDisplayThemeId();
  const nextAll = { ...(state.settings.studioOverrides || {}) };
  delete nextAll[tid];
  state.settings.studioOverrides = nextAll;
  applyTheme();
  renderStudioControls();
  await window.hae.setSettings({ studioOverrides: { [tid]: null } });
  toast('Bentuk studio dikembalikan ke default tema ✓');
});

function applyLocalWallpaperPatch(id, patch) {
  const s = state.settings || {};
  const list = Array.isArray(s.wallpapers) ? s.wallpapers : [];
  let updated = null;
  for (let i = 0; i < list.length; i++) {
    if (list[i] && list[i].id === id) {
      list[i] = TL && TL.normalizeWallpaper ? TL.normalizeWallpaper({ ...list[i], ...patch }) : { ...list[i], ...patch };
      updated = list[i];
      break;
    }
  }
  if (s.wallpaper && s.wallpaper.id === id) {
    s.wallpaper = updated || (TL && TL.normalizeWallpaper ? TL.normalizeWallpaper({ ...s.wallpaper, ...patch }) : { ...s.wallpaper, ...patch });
    updated = s.wallpaper;
  }
  return updated;
}

function saveWallpaperPatch(id, patch, immediate = false) {
  if (!id || !patch || typeof patch !== 'object') return;
  applyLocalWallpaperPatch(id, patch);
  applyTheme();
  pendingWpPatches[id] = { ...(pendingWpPatches[id] || {}), ...patch };
  const commit = async () => {
    delete wpPatchTimers[id];
    const merged = pendingWpPatches[id];
    delete pendingWpPatches[id];
    if (!merged || !Object.keys(merged).length) return;
    try {
      if (window.hae && typeof window.hae.updateWallpaper === 'function') {
        const r = await window.hae.updateWallpaper(id, merged);
        if (r && r.ok && Array.isArray(r.wallpapers)) {
          state.settings.wallpapers = r.wallpapers;
          if (state.settings.wallpaper && state.settings.wallpaper.id === id && r.wallpaper) {
            state.settings.wallpaper = r.wallpaper;
          }
        }
      } else if (window.hae && typeof window.hae.setSettings === 'function') {
        await window.hae.setSettings({ wallpaper: state.settings.wallpaper, wallpapers: state.settings.wallpapers });
      }
    } catch (_) {}
  };
  if (wpPatchTimers[id]) { clearTimeout(wpPatchTimers[id]); delete wpPatchTimers[id]; }
  if (immediate) commit();
  else wpPatchTimers[id] = setTimeout(commit, 120);
}

function renderWallpaperControls(targetId, th) {
  const s = state.settings || {};
  const themeName = th ? th.name : targetId;
  const byTheme = (s.wallpaperByTheme && typeof s.wallpaperByTheme === 'object') ? s.wallpaperByTheme : {};
  const list = Array.isArray(s.wallpapers) ? s.wallpapers : [];
  const hasThemeOverride = Object.prototype.hasOwnProperty.call(byTheme, targetId);
  const themeOverrideVal = hasThemeOverride ? byTheme[targetId] : null;
  const activeWp = TL && TL.resolveActiveWallpaper
    ? TL.resolveActiveWallpaper({ ...s, themeEnabled: true }, targetId)
    : (s.wallpaper && s.wallpaper.url ? s.wallpaper : null);

  const nameEl = $('wp-current-name');
  const clearBtn = $('btn-wp-clear');
  const overrideBar = $('wp-theme-override-bar');
  const overrideText = $('wp-theme-override-text');
  const controlsBox = $('wp-controls-box');

  if (activeWp && activeWp.url) {
    const kindLabel = TL && TL.getWallpaperKindLabel ? TL.getWallpaperKindLabel(activeWp) : (activeWp.type === 'video' ? 'Video' : 'Gambar');
    const scopeSuffix = hasThemeOverride ? ` · Khusus ${themeName}` : '';
    if (nameEl) nameEl.textContent = `Aktif (${kindLabel}): ${activeWp.name}${scopeSuffix}`;
    if (clearBtn) clearBtn.classList.remove('hidden');
  } else if (themeOverrideVal === 'none') {
    if (nameEl) nameEl.textContent = `Dimatikan khusus untuk tema ${themeName}.`;
    if (clearBtn) clearBtn.classList.add('hidden');
  } else {
    if (nameEl) nameEl.textContent = 'Belum ada wallpaper — upload gambar/GIF/video milikmu sendiri (PNG/JPG/WEBP/GIF/MP4/WEBM/MOV, maks 60MB).';
    if (clearBtn) clearBtn.classList.add('hidden');
  }

  if (overrideBar && overrideText) {
    if (themeOverrideVal === 'none') {
      overrideBar.classList.remove('hidden');
      overrideText.textContent = `Wallpaper dimatikan khusus untuk tema ${themeName}.`;
    } else if (hasThemeOverride && activeWp) {
      overrideBar.classList.remove('hidden');
      overrideText.textContent = `Tema ${themeName} memakai wallpaper khusus: ${activeWp.name}`;
    } else {
      overrideBar.classList.add('hidden');
    }
  }

  if (controlsBox) {
    if (activeWp && activeWp.url) {
      controlsBox.classList.remove('hidden');
      const isVid = activeWp.type === 'video';
      const isAnimImg = !isVid && !!(activeWp.animated || activeWp.format === 'gif');

      const vidCtrl = $('wp-video-controls');
      if (vidCtrl) vidCtrl.classList.toggle('hidden', !isVid);
      if (isVid) {
        const playBtn = $('btn-wp-play-pause');
        if (playBtn) playBtn.textContent = activeWp.paused ? 'Putar Video' : 'Pause Video';
        const muteBtn = $('btn-wp-mute');
        if (muteBtn) muteBtn.textContent = activeWp.muted !== false ? 'Bisu (Mute)' : 'Suara Aktif';
      }

      const imgCtrl = $('wp-image-controls');
      if (imgCtrl) imgCtrl.classList.toggle('hidden', isVid || isAnimImg);
      const kbEl = $('field-wp-kenburns');
      if (kbEl) kbEl.checked = activeWp.kenBurns !== false;

      const scopeBadge = $('wp-scope-badge');
      if (scopeBadge) scopeBadge.textContent = hasThemeOverride ? `Khusus ${themeName}` : 'Global';
      const pinBtn = $('btn-wp-pin-theme');
      if (pinBtn) pinBtn.textContent = hasThemeOverride ? 'Ikut Global' : `Kunci ke ${themeName}`;

      const fitEl = $('field-wp-fit');
      if (fitEl) fitEl.value = activeWp.fit === 'contain' ? 'contain' : 'cover';
      const posEl = $('field-wp-position');
      if (posEl) posEl.value = activeWp.position || 'center';

      const blurVal = typeof activeWp.blur === 'number' ? activeWp.blur : 0;
      const blurEl = $('field-wp-blur');
      if (blurEl && document.activeElement !== blurEl) blurEl.value = String(blurVal);
      const blurOut = $('val-wp-blur');
      if (blurOut) blurOut.textContent = `${blurVal}px`;

      const brightPct = Math.round((typeof activeWp.brightness === 'number' ? activeWp.brightness : 1) * 100);
      const brightEl = $('field-wp-brightness');
      if (brightEl && document.activeElement !== brightEl) brightEl.value = String(brightPct);
      const brightOut = $('val-wp-brightness');
      if (brightOut) brightOut.textContent = `${brightPct}%`;

      const globalVeil = typeof s.veilOpacity === 'number' ? s.veilOpacity : 0.84;
      const effVeil = typeof activeWp.veilOpacity === 'number' ? activeWp.veilOpacity : globalVeil;
      const veilPct = Math.round(effVeil * 100);
      const veilEl = $('field-wp-veil');
      if (veilEl && document.activeElement !== veilEl) veilEl.value = String(veilPct);
      const veilOut = $('val-wp-veil');
      if (veilOut) veilOut.textContent = `${veilPct}%`;
    } else {
      controlsBox.classList.add('hidden');
    }
  }

  const libBox = $('wp-library-box');
  const libList = $('wp-library-list');
  const libCount = $('wp-library-count');
  if (libBox && libList) {
    if (libCount) libCount.textContent = String(list.length);
    if (!list.length) {
      libBox.classList.add('hidden');
      if (lastWpLibSig !== '') {
        libList.innerHTML = '';
        lastWpLibSig = '';
      }
      return;
    }
    libBox.classList.remove('hidden');
    const globalId = s.wallpaper && s.wallpaper.id ? s.wallpaper.id : '';
    const activeIdNow = activeWp && activeWp.id ? activeWp.id : '';
    const sig = `${targetId}|${globalId}|${activeIdNow}|${themeOverrideVal || ''}|` + list.map((w) => `${w.id}:${w.type}:${w.format}:${w.name}:${w.url}`).join(';');
    if (sig === lastWpLibSig) return;
    lastWpLibSig = sig;
    libList.innerHTML = list.map((w) => {
      const kind = TL && TL.getWallpaperKindLabel ? TL.getWallpaperKindLabel(w) : (w.type === 'video' ? 'Video' : 'Gambar');
      const badgeText = kind === 'Video' ? 'VIDEO' : (kind === 'GIF' ? 'GIF' : 'IMG');
      const isCur = w.id === activeIdNow;
      const isGlobal = w.id === globalId;
      const isThemePinned = themeOverrideVal === w.id;
      const tags = [];
      if (isCur) tags.push('Aktif');
      if (isThemePinned) tags.push(`Tema ${themeName}`);
      else if (isGlobal) tags.push('Global');
      const subText = [kind, ...tags].join(' · ');
      const thumbHtml = w.type === 'video'
        ? `<video src="${esc(w.url)}" muted playsinline preload="metadata"></video>`
        : `<img src="${esc(w.url)}" alt="" />`;
      return `
        <div class="wp-lib-item${isCur ? ' is-active' : ''}" data-wp-id="${esc(w.id)}">
          <div class="wp-lib-thumb">${thumbHtml}<span class="wp-lib-kind">${badgeText}</span></div>
          <div class="wp-lib-meta">
            <div class="wp-lib-name" title="${esc(w.name)}">${esc(w.name)}</div>
            <div class="wp-lib-sub">${esc(subText)}</div>
          </div>
          <div class="wp-lib-actions">
            <button type="button" class="btn btn-xs ${isGlobal && !hasThemeOverride ? 'btn-primary' : 'btn-ghost'}" data-wp-act="use" data-wp-id="${esc(w.id)}">Pakai</button>
            <button type="button" class="btn btn-xs ${isThemePinned ? 'btn-primary' : 'btn-ghost'}" data-wp-act="theme" data-wp-id="${esc(w.id)}" title="Pasang khusus untuk tema ${esc(themeName)}">Tema Ini</button>
            <button type="button" class="btn btn-xs btn-ghost" data-wp-act="delete" data-wp-id="${esc(w.id)}" title="Hapus wallpaper ini dari daftar">Hapus</button>
          </div>
        </div>
      `;
    }).join('');
  }
}

$('btn-wp-pick').addEventListener('click', async () => {
  const tid = getDisplayThemeId();
  const r = await window.hae.pickWallpaper({ scope: 'global', themeId: tid });
  if (!r || r.canceled) return;
  if (!r.ok) { toast(r.error || 'Gagal memuat wallpaper.'); return; }
  state.settings.wallpaper = r.wallpaper;
  if (Array.isArray(r.wallpapers)) state.settings.wallpapers = r.wallpapers;
  if (r.wallpaperByTheme) state.settings.wallpaperByTheme = r.wallpaperByTheme;
  applyTheme();
  renderStudioControls();
  const kind = TL && TL.getWallpaperKindLabel ? TL.getWallpaperKindLabel(r.wallpaper) : 'Wallpaper';
  toast(`Live wallpaper (${kind}) dipasang: ${r.wallpaper.name} ✓`);
});

if ($('btn-wp-pick-theme')) {
  $('btn-wp-pick-theme').addEventListener('click', async () => {
    const tid = getDisplayThemeId();
    const th = TL ? TL.getThemeById(tid) : { name: tid };
    const r = await window.hae.pickWallpaper({ scope: 'theme', themeId: tid });
    if (!r || r.canceled) return;
    if (!r.ok) { toast(r.error || 'Gagal memuat wallpaper.'); return; }
    if (Array.isArray(r.wallpapers)) state.settings.wallpapers = r.wallpapers;
    if (r.wallpaperByTheme) state.settings.wallpaperByTheme = r.wallpaperByTheme;
    applyTheme();
    renderStudioControls();
    toast(`Wallpaper khusus tema ${th.name} dipasang: ${r.wallpaper.name} ✓`);
  });
}

$('btn-wp-clear').addEventListener('click', async () => {
  const tid = getDisplayThemeId();
  const r = await window.hae.clearWallpaper({ themeId: tid });
  state.settings.wallpaper = (r && 'wallpaper' in r) ? r.wallpaper : null;
  if (r && Array.isArray(r.wallpapers)) state.settings.wallpapers = r.wallpapers;
  if (r && r.wallpaperByTheme) state.settings.wallpaperByTheme = r.wallpaperByTheme;
  else if (state.settings.wallpaperByTheme) delete state.settings.wallpaperByTheme[tid];
  applyTheme();
  renderStudioControls();
  toast('Live wallpaper dimatikan');
});

if ($('btn-wp-restore-theme')) {
  $('btn-wp-restore-theme').addEventListener('click', async () => {
    const tid = getDisplayThemeId();
    if (state.settings.wallpaperByTheme) delete state.settings.wallpaperByTheme[tid];
    applyTheme();
    renderStudioControls();
    if (window.hae.setThemeWallpaper) {
      await window.hae.setThemeWallpaper(tid, null);
    }
    toast('Tema kembali mengikuti wallpaper global ✓');
  });
}

if ($('btn-wp-play-pause')) {
  $('btn-wp-play-pause').addEventListener('click', () => {
    const wp = getEffectiveWallpaper();
    if (!wp || wp.type !== 'video') return;
    const nextPaused = !wp.paused;
    saveWallpaperPatch(wp.id, { paused: nextPaused }, true);
    renderStudioControls();
  });
}

if ($('btn-wp-mute')) {
  $('btn-wp-mute').addEventListener('click', () => {
    const wp = getEffectiveWallpaper();
    if (!wp || wp.type !== 'video') return;
    const nextMuted = !(wp.muted !== false);
    saveWallpaperPatch(wp.id, { muted: nextMuted }, true);
    renderStudioControls();
  });
}

if ($('field-wp-kenburns')) {
  $('field-wp-kenburns').addEventListener('change', (e) => {
    const wp = getEffectiveWallpaper();
    if (!wp || wp.type !== 'image' || wp.animated || wp.format === 'gif') return;
    saveWallpaperPatch(wp.id, { kenBurns: !!e.target.checked }, true);
    renderStudioControls();
  });
}

if ($('btn-wp-pin-theme')) {
  $('btn-wp-pin-theme').addEventListener('click', async () => {
    const tid = getDisplayThemeId();
    const th = TL ? TL.getThemeById(tid) : { name: tid };
    const byTheme = state.settings.wallpaperByTheme || {};
    const wp = getEffectiveWallpaper(tid);
    if (Object.prototype.hasOwnProperty.call(byTheme, tid)) {
      delete byTheme[tid];
      state.settings.wallpaperByTheme = byTheme;
      applyTheme();
      renderStudioControls();
      if (window.hae.setThemeWallpaper) await window.hae.setThemeWallpaper(tid, null);
      toast(`Tema ${th.name} kembali ikut wallpaper global`);
    } else if (wp && wp.id) {
      byTheme[tid] = wp.id;
      state.settings.wallpaperByTheme = byTheme;
      applyTheme();
      renderStudioControls();
      if (window.hae.setThemeWallpaper) await window.hae.setThemeWallpaper(tid, wp.id);
      toast(`Wallpaper dikunci khusus untuk tema ${th.name} ✓`);
    }
  });
}

if ($('btn-wp-off-theme')) {
  $('btn-wp-off-theme').addEventListener('click', async () => {
    const tid = getDisplayThemeId();
    const th = TL ? TL.getThemeById(tid) : { name: tid };
    if (!state.settings.wallpaperByTheme) state.settings.wallpaperByTheme = {};
    state.settings.wallpaperByTheme[tid] = 'none';
    applyTheme();
    renderStudioControls();
    if (window.hae.setThemeWallpaper) await window.hae.setThemeWallpaper(tid, 'none');
    toast(`Wallpaper dimatikan khusus untuk tema ${th.name}`);
  });
}

if ($('field-wp-fit')) {
  $('field-wp-fit').addEventListener('change', (e) => {
    const wp = getEffectiveWallpaper();
    if (!wp) return;
    saveWallpaperPatch(wp.id, { fit: e.target.value }, true);
  });
}

if ($('field-wp-position')) {
  $('field-wp-position').addEventListener('change', (e) => {
    const wp = getEffectiveWallpaper();
    if (!wp) return;
    saveWallpaperPatch(wp.id, { position: e.target.value }, true);
  });
}

if ($('field-wp-blur')) {
  $('field-wp-blur').addEventListener('input', (e) => {
    const wp = getEffectiveWallpaper();
    if (!wp) return;
    const v = Math.max(0, Math.min(24, Number(e.target.value) || 0));
    if ($('val-wp-blur')) $('val-wp-blur').textContent = `${v}px`;
    saveWallpaperPatch(wp.id, { blur: v }, false);
  });
}

if ($('field-wp-brightness')) {
  $('field-wp-brightness').addEventListener('input', (e) => {
    const wp = getEffectiveWallpaper();
    if (!wp) return;
    const pct = Math.max(30, Math.min(160, Number(e.target.value) || 100));
    if ($('val-wp-brightness')) $('val-wp-brightness').textContent = `${pct}%`;
    saveWallpaperPatch(wp.id, { brightness: Math.round(pct) / 100 }, false);
  });
}

if ($('field-wp-veil')) {
  $('field-wp-veil').addEventListener('input', (e) => {
    const wp = getEffectiveWallpaper();
    if (!wp) return;
    const pct = Math.max(0, Math.min(92, Number(e.target.value) || 0));
    if ($('val-wp-veil')) $('val-wp-veil').textContent = `${pct}%`;
    saveWallpaperPatch(wp.id, { veilOpacity: Math.round(pct) / 100 }, false);
  });
}

if ($('wp-library-list')) {
  $('wp-library-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-wp-act]');
    if (!btn) return;
    const act = btn.dataset.wpAct;
    const id = btn.dataset.wpId;
    const tid = getDisplayThemeId();
    const th = TL ? TL.getThemeById(tid) : { name: tid };
    if (!id) return;
    if (act === 'use') {
      const r = window.hae.selectWallpaper
        ? await window.hae.selectWallpaper({ id, scope: 'global', themeId: tid })
        : null;
      if (r && r.ok) {
        state.settings.wallpaper = r.wallpaper;
        state.settings.wallpapers = r.wallpapers;
        state.settings.wallpaperByTheme = r.wallpaperByTheme;
        applyTheme();
        renderStudioControls();
        toast(`Wallpaper diganti: ${r.wallpaper ? r.wallpaper.name : ''} ✓`);
      }
    } else if (act === 'theme') {
      const r = window.hae.selectWallpaper
        ? await window.hae.selectWallpaper({ id, scope: 'theme', themeId: tid })
        : null;
      if (r && r.ok) {
        state.settings.wallpapers = r.wallpapers;
        state.settings.wallpaperByTheme = r.wallpaperByTheme;
        applyTheme();
        renderStudioControls();
        toast(`Wallpaper dipasang khusus untuk tema ${th.name} ✓`);
      }
    } else if (act === 'delete') {
      const r = window.hae.deleteWallpaper
        ? await window.hae.deleteWallpaper(id)
        : null;
      if (r && r.ok) {
        state.settings.wallpaper = r.wallpaper;
        state.settings.wallpapers = r.wallpapers;
        state.settings.wallpaperByTheme = r.wallpaperByTheme;
        applyTheme();
        renderStudioControls();
        toast('Wallpaper dihapus dari daftar');
      }
    }
  });
}

$('btn-anim-pause').addEventListener('click', async () => {
  const next = !state.settings.animPaused;
  state.settings.animPaused = next;
  applyTheme();
  renderStudioControls();
  await window.hae.setSettings({ animPaused: next });
});
$('field-ambient-effect').addEventListener('change', async (e) => {
  state.settings.ambientEffect = e.target.value;
  applyTheme();
  await window.hae.setSettings({ ambientEffect: e.target.value });
});
$('field-edge-effect').addEventListener('change', async (e) => {
  state.settings.edgeEffect = e.target.value;
  applyTheme();
  await window.hae.setSettings({ edgeEffect: e.target.value });
});
$('field-anim-intensity').addEventListener('input', async (e) => {
  const v = Number(e.target.value);
  $('val-anim-intensity').textContent = `${v.toFixed(1)}×`;
  state.settings.animIntensity = v;
  applyTheme();
  await window.hae.setSettings({ animIntensity: v });
});
$('field-veil-opacity').addEventListener('input', async (e) => {
  const pct = Number(e.target.value);
  const dec = Math.round(pct) / 100;
  $('val-veil-opacity').textContent = `${pct}%`;
  state.settings.veilOpacity = dec;
  applyTheme();
  await window.hae.setSettings({ veilOpacity: dec });
});

$('field-language').addEventListener('change', async (e) => {
  state.settings.language = e.target.value;
  applyI18n();
  render();
  await window.hae.setSettings({ language: e.target.value });
});
$('field-poll-speed').addEventListener('change', (e) =>
  window.hae.setSettings({ pollSpeed: e.target.value }));
$('field-chat-prefix').addEventListener('change', (e) =>
  window.hae.setSettings({ chatPrefix: e.target.checked }));
$('field-pixel-companion').addEventListener('change', (e) =>
  window.hae.setSettings({ pixelCompanion: e.target.checked }));
$('field-follow-model').addEventListener('change', (e) =>
  window.hae.setSettings({ followModelAccent: e.target.checked }));
$('field-motion-level').addEventListener('change', (e) => {
  state.settings.motionLevel = e.target.value;
  applyTheme();
  window.hae.setSettings({ motionLevel: e.target.value });
});

function setBackupStatus(kind, text) {
  const box = $('backup-status');
  box.className = `api-test-status ${kind}`;
  box.textContent = text;
}
$('btn-backup-export').addEventListener('click', async () => {
  const pass = $('field-backup-pass').value;
  const includeCookies = $('field-backup-cookies').checked;
  if (pass.length < 6) {
    setBackupStatus('err', 'Kata sandi backup minimal 6 karakter.');
    $('field-backup-pass').focus();
    return;
  }
  setBackupStatus('wait', 'Mengenkripsi backup…');
  const r = await window.hae.exportBackup(pass, includeCookies);
  if (r.canceled) { $('backup-status').classList.add('hidden'); return; }
  if (r.ok) {
    $('field-backup-pass').value = '';
    setBackupStatus('ok',
      `Backup tersimpan: ${r.accountCount} akun · ${r.keyCount} API key terenkripsi${r.cookieCount ? ` · ${r.cookieCount} cookies` : ''}.`);
    toast('Backup terenkripsi berhasil disimpan ✓');
  } else {
    setBackupStatus('err', r.error || 'Gagal mengekspor backup.');
  }
});
$('btn-backup-import').addEventListener('click', async () => {
  const pass = $('field-backup-pass').value;
  if (!pass) {
    setBackupStatus('err', 'Masukkan kata sandi backup yang dulu dipakai saat ekspor.');
    $('field-backup-pass').focus();
    return;
  }
  setBackupStatus('wait', 'Mendekripsi & memulihkan akun…');
  const r = await window.hae.importBackup(pass);
  if (r.canceled) { $('backup-status').classList.add('hidden'); return; }
  if (r.ok) {
    $('field-backup-pass').value = '';
    setBackupStatus('ok',
      `Berhasil impor ${r.importedCount} akun · ${r.keyRestored} API key disimpan ke Keychain${r.cookieRestored ? ` · ${r.cookieRestored} cookies dipulihkan` : ''}.`);
    toast(`${r.importedCount} akun berhasil diimpor ✓`);
  } else {
    setBackupStatus('err', r.error || 'Gagal mengimpor backup.');
  }
});

/* ---------- profile ---------- */
function avatarHtml(name, avatar, cls = 'avatar', dotOn = null) {
  const dot = dotOn === null ? '' : `<span class="dot ${dotOn ? 'on' : ''}"></span>`;
  if (avatar) return `<span class="${cls} has-photo"><img src="${avatar}" alt="" />${dot}</span>`;
  return `<span class="${cls}" style="background:${colorFor(name || 'H')}">${initial(name || 'H')}${dot}</span>`;
}
// Kelas dot status tile akun (dipakai accountTileHtml saat build + saat
// diffing update baris tanpa rebuild — harus selalu sama).
function accountDotCls(a) {
  if (a.sending || a.botState === 'working') return 'work';
  if (a.kind === 'api') return a.verified ? 'on' : 'warn';
  if (a.loginState === 'needs-login') return 'err';
  if (a.loginState === 'pending') return 'warn';
  if (a.loaded && a.ready) return 'on';
  return '';
}

function accountTileHtml(a) {
  const dotCls = accountDotCls(a);
  const dot = `<span class="dot ${dotCls}"></span>`;
  if (a.avatar) {
    return `<span class="prov-tile has-photo"><img src="${a.avatar}" alt="" />${dot}</span>`;
  }
  // A1 (adopsi muse-switcher/Stacking: logo provider resmi di tile, bukan
  // monogram). Logo tak dikenal -> fallback lama (bolt/monogram).
  const logo = (typeof TL !== 'undefined' && TL && typeof TL.detectProviderLogo === 'function') ? TL.detectProviderLogo(a) : null;
  if (logo) {
    return `<span class="prov-tile has-logo"><span class="plogo tile-logo" data-provider="${logo.id}" style="color:${logo.color}">${logo.svg}</span>${dot}</span>`;
  }
  const mono = a.kind === 'api' ? uiIconSvg('bolt', 'prov-tile-ico') : ((WEB_PROV_META[a.provider] || WEB_PROV_META.muse).mono);
  return `<span class="prov-tile">${mono}${dot}</span>`;
}
let lastProfileSig = '';
function renderProfile() {
  const { name, avatar } = state.profile;
  const sig = `${state.settings.language}|${name}|${avatar.length}:${avatar.slice(0, 64)}`;
  if (sig === lastProfileSig) return;
  lastProfileSig = sig;
  $('profile-name').textContent = name || t('profileYours');
  const slot = $('profile-avatar');
  slot.outerHTML = avatarHtml(name, avatar, 'avatar profile-avatar')
    .replace('class="avatar', 'id="profile-avatar" class="avatar');
}
$('profile-card').addEventListener('click', () => {
  profileDraftAvatar = null;
  $('field-profile-name').value = state.profile.name || '';
  updateProfilePreview();
  openModal('modal-profile').then(() => $('field-profile-name').focus());
});
function updateProfilePreview() {
  const name = $('field-profile-name').value.trim() || state.profile.name || 'H';
  const avatar = profileDraftAvatar === null ? state.profile.avatar : profileDraftAvatar;
  $('profile-preview').outerHTML = avatarHtml(name, avatar, 'avatar profile-avatar-lg')
    .replace('class="avatar', 'id="profile-preview" class="avatar');
}
$('field-profile-name').addEventListener('input', updateProfilePreview);
$('btn-profile-remove-photo').addEventListener('click', () => {
  profileDraftAvatar = '';
  updateProfilePreview();
});
function readAvatarFile(file, cb) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      cb(canvas.toDataURL('image/png'));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}
$('field-profile-file').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  readAvatarFile(file, (dataUrl) => { profileDraftAvatar = dataUrl; updateProfilePreview(); });
  e.target.value = '';
});
$('btn-profile-cancel').addEventListener('click', () => closeModal('modal-profile'));
$('btn-profile-save').addEventListener('click', async () => {
  const name = $('field-profile-name').value.trim();
  const avatar = profileDraftAvatar === null ? state.profile.avatar : profileDraftAvatar;
  await window.hae.setProfile({ name, avatar });
  toast('Profil disimpan');
  await closeModal('modal-profile');
});

/* ---------- rendering sidebar & main ---------- */
function accountSubLine(a) {
  if (a.kind === 'api') {
    const pName = a.persona && a.persona.botName && a.persona.botName !== a.name ? ` · ${a.persona.botName}` : '';
    // v0.4.1: akun API juga harus kelihatan "sedang bekerja" di sidebar —
    // sebelumnya cabang API langsung return tanpa cek a.sending.
    if (a.sending) return `API · ${a.model || 'model belum diisi'} · sedang bekerja…${pName}`;
    return `API · ${a.model || 'model belum diisi'}${pName}`;
  }
  const label = (WEB_PROV_META[a.provider] || WEB_PROV_META.muse).label;
  if (a.loginState === 'pending') return `${label} · menunggu login`;
  if (a.loginState === 'needs-login') return `${label} · perlu login ulang`;
  // v0.4.4-dev: botState dari probe DOM 5-detik (muse-switcher) — akun yang
  // membalas dari slotnya sendiri kini kelihatan bekerja, bukan cuma yang
  // dikirim HaeMuse (a.sending).
  if (a.sending || a.botState === 'working') return `${label} · sedang bekerja…`;
  if (a.botState === 'needs_auth') return `${label} · butuh otorisasi`;
  if (!a.loaded) return `${label} · tidur, butuh bangun dulu`;
  if (a.active) return `${label} · web · dibuka`;
  if (a.ready) return `${label} · web · diam`;
  return `${label} · memuat…`;
}

function applyMotionAndAccent() {
  const s = state.settings || {};
  document.body.dataset.motionLevel = s.motionLevel || 'standard';
  const showCompanion = s.pixelCompanion !== false;
  // v0.4.4: semua dock companion (quad CU + quad API + kepiting) ikut toggle.
  document.querySelectorAll('.pixel-companion-dock').forEach((el) => {
    el.classList.toggle('hidden', !showCompanion);
  });
  // Accent "Follow Model" — hanya ubah aksen halus chat bar (--chat-accent), jangan ubah tema utama
  let activeModel = '';
  const active = state.accounts.find((a) => a.id === state.activeId);
  if (state.chatUtamaOpen) {
    const { targets } = resolveCuTargets($('cu-input') ? $('cu-input').value : '');
    const apiTarget = targets.find((a) => a.kind === 'api') || state.accounts.find((a) => a.kind === 'api');
    activeModel = apiTarget ? apiTarget.model : '';
  } else if (active && active.kind === 'api') {
    activeModel = active.model || '';
  }
  const hex = s.followModelAccent !== false ? getModelAccentHex(activeModel, s.theme) : '';
  if (hex) {
    document.body.style.setProperty('--chat-accent', hex);
  } else {
    document.body.style.removeProperty('--chat-accent');
  }
  if (window.HAE_THEME_ENGINE) {
    const anyWorking = state.accounts.some((a) => a.sending);
    window.HAE_THEME_ENGINE.setWorking(anyWorking);
    window.HAE_THEME_ENGINE.resizeAll();
  }
}

// Ubah textContent hanya kalau benar-benar berubah — menyentuh DOM =
// layout ulang; saat probe 5 detik mendorong state baru, sebagian besar
// baris tidak berubah dan harus dibiarkan tenang.
function setTextIfChanged(el, txt) {
  if (el && el.textContent !== txt) el.textContent = txt;
}

// v0.4.4 diffing sidebar (bug Hafiz 13 Des 08:03 WIB, video): sebelumnya
// SETIAP state push yang mengubah listSig (botState, quota, seenAt —
// seenAt berubah di tiap refresh kuota!) me-rebuild SELURUH daftar akun
// lewat innerHTML: semua node baris dihancurkan + dibuat ulang, :hover
// hilang sesaat, animasi/posisi berkedip, dan di mata Hafiz teks + bar
// kuota "saling menimpa terus-menerus". Sekarang: rebuild penuh HANYA
// kalau struktur berubah (tambah/hapus/urutan/pencarian/tema); perubahan
// status/kuota di-update in-place per baris — node DOM, hover, dan kelas
// drag (dragging/drag-over-*) tetap hidup. Kelas drag sengaja TIDAK
// disentuh di sini supaya insert-line tidak hilang saat probe jalan.
function updateAccountRowEl(row, a) {
  const qi = getQuotaInfo(a);
  row.classList.toggle('active', !!a.active);
  row.classList.toggle('is-working', !!(a.sending || a.botState === 'working'));
  row.classList.toggle('needs-you', !!a.needsYou);
  const nameEl = row.querySelector('.account-name');
  setTextIfChanged(nameEl, a.name);
  if (nameEl && nameEl.title !== a.name) nameEl.title = a.name;
  // Badge "Butuh kamu" — tambah/hapus hanya saat status berubah.
  const nameRow = row.querySelector('.account-name-row');
  let badge = row.querySelector('.needs-you-badge');
  if (a.needsYou) {
    const reason = a.needsYouReason || 'Butuh perhatian kamu';
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'needs-you-badge';
      if (nameRow) nameRow.appendChild(badge);
    }
    setTextIfChanged(badge, 'Butuh kamu');
    if (badge.title !== reason) badge.title = reason;
  } else if (badge) {
    badge.remove();
  }
  // Sub-line (selalu 1 baris + ellipsis, lihat styles.css).
  setTextIfChanged(row.querySelector('.account-sub'), accountSubLine(a));
  // Dot status di tile.
  const dot = row.querySelector('.prov-tile .dot');
  if (dot) {
    const cls = `dot ${accountDotCls(a)}`;
    if (dot.className !== cls) dot.className = cls;
  }
  const meta = row.querySelector('.account-meta');
  // Mini bar kuota (A2) — tambah/hapus/ubah lebar hanya saat perlu.
  const usedPct = (typeof qi.weeklyPct === 'number') ? qi.weeklyPct : qi.fiveHourPct;
  let bar = row.querySelector('.acc-quota-bar');
  if (typeof usedPct === 'number') {
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'acc-quota-bar';
      const fill0 = document.createElement('div');
      bar.appendChild(fill0);
      if (meta) meta.insertBefore(bar, row.querySelector('.quota-extra'));
    }
    const barTitle = `Kuota terpakai ~${usedPct}%`;
    if (bar.title !== barTitle) bar.title = barTitle;
    const fill = bar.querySelector('.acc-quota-fill');
    if (fill) {
      const fillCls = `acc-quota-fill${usedPct >= 90 ? ' crit' : usedPct >= 75 ? ' warn' : ''}`;
      if (fill.className !== fillCls) fill.className = fillCls;
      const w = `${usedPct}%`;
      if (fill.style.width !== w) fill.style.width = w;
    }
  } else if (bar) {
    bar.remove();
  }
  // Teks token tambahan — tambah/hapus hanya saat berubah.
  let extra = row.querySelector('.quota-extra');
  if (qi.additionalTokensText) {
    if (!extra) {
      extra = document.createElement('div');
      extra.className = 'quota-extra';
      if (meta) meta.appendChild(extra);
    }
    setTextIfChanged(extra, qi.additionalTokensText);
    if (extra.title !== qi.additionalTokensText) extra.title = qi.additionalTokensText;
  } else if (extra) {
    extra.remove();
  }
  // Tombol kuota kanan (hero + sub).
  const hero = row.querySelector('.quota-hero');
  if (hero) {
    setTextIfChanged(hero, qi.hero);
    const heroCls = `quota-hero${qi.state === 'stale' ? ' stale' : (qi.state === 'status-only' ? ' status-only' : '')}`;
    if (hero.className !== heroCls) hero.className = heroCls;
  }
  setTextIfChanged(row.querySelector('.quota-sub'), qi.sub);
}

function render() {
  applyTheme();
  applyI18n();
  renderProfile();
  applyMotionAndAccent();
  if ($('modal-settings') && !$('modal-settings').classList.contains('hidden')) {
    const tid = getDisplayThemeId();
    renderWallpaperControls(tid, TL ? TL.getThemeById(tid) : { id: tid, name: tid });
  }
  // v0.4.4: companion quad tetap (4 spesies) — tidak per akun/model,
  // jadi tidak ada sync dock di sini (dock statis di index.html).

  const q = $('search').value.trim().toLowerCase();
  const list = $('account-list');
  const accounts = state.accounts.filter((a) =>
    a.name.toLowerCase().includes(q) ||
    (a.model && a.model.toLowerCase().includes(q)) ||
    (a.provider && a.provider.toLowerCase().includes(q)));

  const provCount = new Set(state.accounts.map((a) => a.kind === 'api' ? 'api' : a.provider)).size;
  $('brand-sub').textContent = state.accounts.length === 0
    ? t('noAccounts')
    : `${state.accounts.length} akun · ${provCount} provider`;
  $('list-hint').classList.toggle('hidden', state.accounts.length < 2 || !!q);

  const needsCount = state.accounts.filter((a) => a.needsYou).length;
  const needsBadge = $('nav-needs-badge');
  needsBadge.textContent = String(needsCount);
  needsBadge.classList.toggle('hidden', needsCount === 0);
  const enabledAutos = (state.automations || []).filter((x) => x.enabled).length;
  $('nav-dashboard-sub').textContent = needsCount > 0
    ? `${needsCount} akun butuh kamu · ${enabledAutos} automasi`
    : `Kuota · Aktivitas · ${enabledAutos} automasi`;

  const listSig = JSON.stringify([q, state.settings.themeId,
    accounts.map((a) => [
      a.id, a.kind, a.provider, a.name, a.model || '', a.verified,
      a.avatar.length, a.avatar.slice(0, 32),
      a.active, a.loaded, a.ready, a.sending, a.botState, a.loginState,
      a.needsYou, a.needsYouReason || '',
      a.persona && a.persona.botName,
      a.quota && a.quota.pct, a.quota && a.quota.seenAt, a.quota && a.quota.statusText,
      a.quota && a.quota.resetText, a.quota && a.quota.additionalTokensText,
      a.quota && a.quota.fiveHourPct, a.quota && a.quota.weeklyPct,
      a.quota && a.quota.extraUsedPercent, a.quota && a.quota.quotaNote,
      a.usage && a.usage.todayCostUsd, a.usage && a.usage.todayInTokens, a.usage && a.usage.todayOutTokens,
    ])]);

  // v0.4.4 diffing (bug 13 Des 08:03 WIB): listSig (semua field dinamis,
  // termasuk seenAt yang berubah tiap refresh kuota) TIDAK BOLEH lagi
  // memicu rebuild innerHTML — itu sumber layout thrash tiap probe 5
  // detik. Rebuild penuh hanya kalau STRUKTUR berubah (daftar id/urutan,
  // nama/model/avatar, pencarian, tema); sisanya diff in-place.
  const listStructSig = JSON.stringify([q, state.settings.themeId,
    accounts.map((a) => [a.id, a.kind, a.provider, a.name, a.model || '',
      a.avatar.length, a.avatar.slice(0, 32)])]);

  if (listStructSig !== render._listStructSig) {
    render._listStructSig = listStructSig;
    render._listSig = listSig;
    if (accounts.length === 0) {
      list.innerHTML = `<div class="list-empty">${
        state.accounts.length === 0
          ? 'Belum ada akun.<br/>Tambah Akun Web atau Akun API, langsung bisa ngobrol rame-rame.'
          : 'Tidak ada akun yang cocok dengan pencarian.'
      }</div>`;
    } else {
      if (!render._seenIds) render._seenIds = new Set();
      const canDrag = !q && accounts.length > 1;
      list.innerHTML = accounts.map((a) => {
        const enter = render._seenIds.has(a.id) ? '' : ' enter';
        render._seenIds.add(a.id);
        const qi = getQuotaInfo(a);
        const tagCls = a.kind === 'api' ? 'api' : 'web';
        const tagText = a.kind === 'api' ? 'API' : 'WEB';
        const heroCls = qi.state === 'stale' ? ' stale' : (qi.state === 'status-only' ? ' status-only' : '');
        // A2 (adopsi muse-switcher live quota bars + Stacking quota
        // dashboard): bar tipis pemakaian kuota di bawah sub-line; sembunyi
        // kalau kuota tak terbaca.
        const usedPct = (typeof qi.weeklyPct === 'number') ? qi.weeklyPct : qi.fiveHourPct;
        const quotaBarHtml = (typeof usedPct === 'number')
          ? `<div class="acc-quota-bar" title="Kuota terpakai ~${usedPct}%"><div class="acc-quota-fill${usedPct >= 90 ? ' crit' : usedPct >= 75 ? ' warn' : ''}" style="width:${usedPct}%"></div></div>`
          : '';
        const quotaExtraHtml = qi.additionalTokensText
          ? `<div class="quota-extra" title="${esc(qi.additionalTokensText)}">${esc(qi.additionalTokensText)}</div>`
          : '';
        const needsHtml = a.needsYou
          ? `<span class="needs-you-badge" title="${esc(a.needsYouReason || 'Butuh perhatian kamu')}">Butuh kamu</span>`
          : '';
        return `
      <div class="account-item${enter} ${a.active ? 'active' : ''} ${(a.sending || a.botState === 'working') ? 'is-working' : ''} ${a.needsYou ? 'needs-you' : ''}" data-id="${a.id}" draggable="${canDrag ? 'true' : 'false'}">
        <span class="drag-grip" title="Tarik untuk ubah urutan">⠿</span>
        ${accountTileHtml(a)}
        <div class="account-meta">
          <div class="account-name-row">
            <span class="account-name" title="${esc(a.name)}">${esc(a.name)}</span>
            <span class="kind-tag ${tagCls}">${tagText}</span>
            ${needsHtml}
          </div>
          <div class="account-sub">${esc(accountSubLine(a))}</div>
          ${quotaBarHtml}
          ${quotaExtraHtml}
        </div>
        <button type="button" class="account-quota" data-act="quota" title="Klik untuk detail kuota / biaya">
          <div class="quota-hero${heroCls}">${esc(qi.hero)}</div>
          <div class="quota-sub">${esc(qi.sub)}</div>
        </button>
        <div class="account-actions">
          <button class="icon-btn" data-act="edit" title="Edit akun">${iconSvg('edit')}</button>
          <button class="icon-btn" data-act="delete" title="Hapus akun">${iconSvg('trash')}</button>
        </div>
      </div>`;
      }).join('');
    }
  } else {
    // Struktur sama: update in-place, node DOM + hover + drag tetap hidup.
    render._listSig = listSig;
    for (const a of accounts) {
      const row = list.querySelector(`.account-item[data-id="${CSS.escape(a.id)}"]`);
      if (row) updateAccountRowEl(row, a);
    }
  }

  const inDashboard = !!state.dashboardOpen;
  const inChatUtama = !!state.chatUtamaOpen && !inDashboard;
  // Codex (Prism): pindah Chat Utama <-> API = camp_handoff.
  if (typeof render._prevChatUtama === 'boolean' && render._prevChatUtama !== inChatUtama
    && window.HAE_PIXEL_COMPANION) {
    window.HAE_PIXEL_COMPANION.recordForSlot('cu', 'camp_handoff');
  }
  render._prevChatUtama = inChatUtama;
  const active = state.accounts.find((a) => a.id === state.activeId);
  const inApiChat = !inDashboard && !inChatUtama && !!active && active.kind === 'api';
  const inWebSlot = !inDashboard && !inChatUtama && !!active && active.kind === 'web';
  const inWebHibernated = inWebSlot && !active.loaded;

  const viewMode = inDashboard ? 'dash' : inChatUtama ? 'cu' : inApiChat ? 'api' : inWebHibernated ? 'hib' : inWebSlot ? 'web' : 'empty';
  if (render._lastViewMode !== undefined && render._lastViewMode !== viewMode) {
    const panel = inDashboard ? $('dashboard-panel')
      : inChatUtama ? $('chat-utama')
        : inApiChat ? $('api-chat')
          : inWebHibernated ? $('hibernated-view')
            : $('empty-state');
    if (panel) {
      panel.classList.remove('panel-enter');
      void panel.offsetWidth;
      panel.classList.add('panel-enter');
    }
  }
  render._lastViewMode = viewMode;

  $('nav-chat-utama').classList.toggle('active', inChatUtama);
  $('nav-dashboard').classList.toggle('active', inDashboard);
  $('dashboard-panel').classList.toggle('hidden', !inDashboard);
  $('chat-utama').classList.toggle('hidden', !inChatUtama);
  $('api-chat').classList.toggle('hidden', !inApiChat);
  $('hibernated-view').classList.toggle('hidden', !inWebHibernated);
  $('empty-state').classList.toggle('hidden', !!active || inChatUtama || inDashboard);

  $('active-name').textContent = inDashboard
    ? 'Dashboard & Monitor'
    : inChatUtama
      ? t('chatUtama')
      : (active ? active.name : t('pickAccount'));
  $('active-icon').classList.toggle('hidden', !inChatUtama);

  const kindTag = $('active-kind-tag');
  if (!inDashboard && !inChatUtama && active) {
    kindTag.textContent = active.kind === 'api' ? 'API' : 'WEB';
    kindTag.className = `kind-tag ${active.kind === 'api' ? 'api' : 'web'}`;
  } else {
    kindTag.className = 'kind-tag hidden';
  }

  const pill = $('active-status');
  if (inWebHibernated) {
    pill.textContent = '☾ Tidur, butuh bangun dulu';
    pill.classList.remove('hidden');
  } else if (inWebSlot) {
    pill.textContent = active.loginState === 'pending'
      ? 'Menunggu login…'
      : active.loginState === 'needs-login'
        ? 'Perlu login ulang'
        : t('slotActive');
    pill.classList.remove('hidden');
  } else if (inApiChat) {
    pill.textContent = active.model || 'API';
    pill.classList.remove('hidden');
  } else if (inDashboard) {
    const mon = state.monitor || {};
    pill.textContent = `Login ${mon.loggedInCount || 0}/${mon.totalAccounts || state.accounts.length}`;
    pill.classList.remove('hidden');
  } else {
    pill.classList.add('hidden');
  }

  if (inWebHibernated) {
    $('hibernate-title').textContent = `${active.name} sedang tidur`;
    const hibAt = active.hibernation && active.hibernation.hibernatedAt;
    $('hibernate-desc').textContent = hibAt
      ? `Ditidurkan ${fmtRelAge(hibAt)} untuk menghemat RAM. Sesi login tetap tersimpan — klik Bangunkan untuk memulihkan sesi.`
      : 'Slot belum dibangunkan agar RAM tetap hemat. Sesi login tetap tersimpan di partisi terisolasi.';
    const lastUrl = active.hibernation && active.hibernation.lastUrl;
    $('hibernate-url').textContent = lastUrl ? `Sesi terakhir: ${lastUrl}` : '';
    $('hibernate-url').classList.toggle('hidden', !lastUrl);
  }

  const showConfirmLogin = inWebSlot && active.loaded && (active.loginState === 'pending' || active.loginState === 'needs-login');
  $('btn-confirm-login').classList.toggle('hidden', !showConfirmLogin);
  $('btn-hotswap').classList.toggle('hidden', inDashboard || inChatUtama || !active || state.accounts.length < 2);
  $('btn-wake-top').classList.toggle('hidden', !inWebHibernated);

  for (const id of ['btn-home', 'btn-reload', 'btn-sleep']) {
    const show = inWebSlot && active.loaded;
    $(id).classList.toggle('hidden', !show);
    $(id).disabled = !show;
  }

  // Banner hot-swap handoff untuk Web slot aktif
  const webHandoff = inWebSlot && state.pendingHandoffs && state.pendingHandoffs[active.id];
  $('web-handoff-bar').classList.toggle('hidden', !webHandoff);
  if (webHandoff) {
    $('web-handoff-text').textContent = `⇄ Konteks dari ${webHandoff.fromName} siap ditempel (${(webHandoff.recentMessages || []).length} pesan terakhir${webHandoff.draftText ? ' + draf' : ''}).`;
  }

  if (inDashboard) renderDashboard();
  if (inApiChat) renderApiChatPanel(active);
  renderChatUtama();
}

/* ---------- Drag & drop urutan akun di sidebar ---------- */
$('account-list').addEventListener('dragstart', (e) => {
  const item = e.target.closest('.account-item');
  if (!item || item.getAttribute('draggable') !== 'true') return;
  dragAccountId = item.dataset.id;
  item.classList.add('dragging');
  try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragAccountId); } catch (_) {}
});
$('account-list').addEventListener('dragend', () => {
  dragAccountId = null;
  document.querySelectorAll('.account-item.dragging, .account-item.drag-over, .account-item.drag-over-top, .account-item.drag-over-bottom')
    .forEach((el) => el.classList.remove('dragging', 'drag-over', 'drag-over-top', 'drag-over-bottom'));
});
$('account-list').addEventListener('dragover', (e) => {
  if (!dragAccountId) return;
  const item = e.target.closest('.account-item');
  if (!item || item.dataset.id === dragAccountId) return;
  e.preventDefault();
  // A4: garis sisip berbasis setengah baris — atas/bawah target jelas.
  const r = item.getBoundingClientRect();
  const after = e.clientY > r.top + r.height / 2;
  document.querySelectorAll('.account-item.drag-over, .account-item.drag-over-top, .account-item.drag-over-bottom')
    .forEach((el) => el.classList.remove('drag-over', 'drag-over-top', 'drag-over-bottom'));
  item.classList.add(after ? 'drag-over-bottom' : 'drag-over-top');
  item._pcDropAfter = after;
});
$('account-list').addEventListener('dragleave', (e) => {
  const item = e.target.closest('.account-item');
  if (item) item.classList.remove('drag-over', 'drag-over-top', 'drag-over-bottom');
});
$('account-list').addEventListener('drop', async (e) => {
  const item = e.target.closest('.account-item');
  if (!item || !dragAccountId) return;
  e.preventDefault();
  item.classList.remove('drag-over', 'drag-over-top', 'drag-over-bottom');
  const targetId = item.dataset.id;
  if (targetId === dragAccountId) return;
  const ids = state.accounts.map((a) => a.id);
  const fromIdx = ids.indexOf(dragAccountId);
  if (fromIdx === -1) return;
  const [moved] = ids.splice(fromIdx, 1);
  // Sisip SEBELUM target kalau drop di setengah atas, SESUDAH kalau bawah
  // (indeks dihitung setelah item digeser keluar — tanpa koreksi manual).
  let toIdx = ids.indexOf(targetId);
  if (toIdx === -1) return;
  if (item._pcDropAfter) toIdx += 1;
  ids.splice(toIdx, 0, moved);
  await window.hae.reorderAccounts(ids);
  toast('Urutan akun disimpan ✓');
});

/* ---------- Quota Popover ---------- */
function closeQuotaPopover() {
  const pop = $('quota-popover');
  if (!pop.classList.contains('hidden')) {
    pop.classList.add('hidden');
    window.hae.setOverlay(false);
  }
}
async function openQuotaPopover(account, anchorEl) {
  const pop = $('quota-popover');
  const qi = getQuotaInfo(account);
  let html = `<div class="qp-head"><span class="qp-title">${esc(account.name)}</span>
    <span class="kind-tag ${account.kind === 'api' ? 'api' : 'web'}">${account.kind === 'api' ? 'API' : 'WEB'}</span></div>`;

  if (account.kind === 'api') {
    const u = account.usage || {};
    const same = u.todayDate === todayKey();
    const tIn = same ? (u.todayInTokens || 0) : 0;
    const tOut = same ? (u.todayOutTokens || 0) : 0;
    const tCost = same ? (u.todayCostUsd || 0) : 0;
    html += `
      <div class="qp-row"><span class="qp-label">Hari ini</span><span class="qp-val mono">${fmtCostUsd(tCost)} (${fmtTokens(tIn + tOut)} tok)</span></div>
      <div class="qp-row"><span class="qp-label">Input / Output</span><span class="qp-val mono">${fmtTokens(tIn)} / ${fmtTokens(tOut)}</span></div>
      <div class="qp-row"><span class="qp-label">Total kumulatif</span><span class="qp-val mono">${fmtCostUsd(u.totalCostUsd || 0)}</span></div>
      <div class="qp-row"><span class="qp-label">Model</span><span class="qp-val mono">${esc(account.model || '-')}</span></div>
      <div class="qp-row"><span class="qp-label">Endpoint</span><span class="qp-val mono">${esc(account.baseUrl || '-')}</span></div>
      <div class="qp-row"><span class="qp-label">Status tes</span><span class="qp-val">${account.verified ? 'Terverifikasi ✓' : 'Belum dites'}</span></div>
      <div class="qp-actions">
        <button class="btn btn-ghost btn-xs" id="qp-open">Buka chat</button>
        <button class="btn btn-primary btn-xs" id="qp-edit">Edit Akun</button>
      </div>`;
  } else {
    const p = WEB_PROV_META[account.provider] || WEB_PROV_META.muse;
    if (p.quotaMode === 'status-only') {
      html += `<p class="qp-note">Gemini Web hanya menampilkan status kerja (${esc(qi.hero)}). Kuota tidak disediakan oleh situsnya.</p>`;
    } else if (qi.state === 'known') {
      html += `<div class="qp-row"><span class="qp-label">Kuota terbaca</span><span class="qp-val mono">${esc(qi.hero)}</span></div>
        <div class="qp-row"><span class="qp-label">Jendela 5-jam</span><span class="qp-val mono">${typeof qi.fiveHourPct === 'number' ? qi.fiveHourPct + '%' : esc(qi.hero)} · Reset ${esc(qi.fiveHourReset || '?')}</span></div>
        <div class="qp-row"><span class="qp-label">Mingguan</span><span class="qp-val mono">${typeof qi.weeklyPct === 'number' ? qi.weeklyPct + '%' : esc(qi.hero)} · Reset ${esc(qi.weeklyReset || '?')}</span></div>
        <div class="qp-row"><span class="qp-label">Info</span><span class="qp-val">${esc(qi.sub)}</span></div>`;
      if (qi.additionalTokensText) {
        html += `<div class="qp-row qp-extra-row"><span class="qp-label">Token tambahan</span><span class="qp-val mono">${esc(qi.additionalTokensText)}</span></div>`;
      }
    } else if (qi.state === 'stale') {
      html += `<p class="qp-note">Kuota disembunyikan situsnya. Terakhir kelihatan <strong>${esc(qi.hero)}</strong>, ${esc(qi.age)}.</p>`;
      if (qi.additionalTokensText) {
        html += `<div class="qp-row qp-extra-row"><span class="qp-label">Token tambahan</span><span class="qp-val mono">${esc(qi.additionalTokensText)}</span></div>`;
      }
    } else {
      html += `<p class="qp-note">Situs ini gak buka kuota ke kita — tampil <strong>?</strong>. Buka halaman akun untuk cek langsung.</p>${quotaDiagLine(account.quotaDiag)}`;
    }
    html += `<div class="qp-actions">
      <button class="btn btn-primary btn-xs" id="qp-open">Buka halaman</button>
      ${account.loaded ? '<button class="btn btn-ghost btn-xs" id="qp-refresh">Cek ulang</button>' : ''}
    </div>`;
  }

  pop.innerHTML = html;
  const rect = anchorEl.getBoundingClientRect();
  pop.style.left = `${Math.min(window.innerWidth - 300, Math.max(12, rect.right + 8))}px`;
  pop.style.top = `${Math.min(window.innerHeight - 260, Math.max(12, rect.top - 10))}px`;
  await window.hae.setOverlay(true);
  pop.classList.remove('hidden');

  const openBtn = $('qp-open');
  if (openBtn) openBtn.onclick = async () => { closeQuotaPopover(); await activate(account.id); };
  const editBtn = $('qp-edit');
  if (editBtn) editBtn.onclick = () => { closeQuotaPopover(); openAccountModal(account); };
  const refBtn = $('qp-refresh');
  if (refBtn) refBtn.onclick = async () => {
    const r = await window.hae.refreshWebQuota(account.id);
    toast(r && r.ok && typeof r.pct === 'number' ? `Kuota terbaca: ${r.pct}% ✓` : (r && r.note) || 'Status/kuota dicek ulang');
    closeQuotaPopover();
  };
}
document.addEventListener('mousedown', (e) => {
  const pop = $('quota-popover');
  if (!pop.classList.contains('hidden') && !pop.contains(e.target) && !e.target.closest('.account-quota')) {
    closeQuotaPopover();
  }
});

/* ---------- modals ---------- */
async function openModal(id) {
  closeQuotaPopover();
  const el = $(id);
  await window.hae.setOverlay(true);
  el.classList.remove('hidden', 'closing');
  el.classList.add('open');
}
async function closeModal(id) {
  const el = $(id);
  if (el.classList.contains('hidden')) return;
  if (id === 'modal-settings') {
    if (window.HAE_THEME_ENGINE) window.HAE_THEME_ENGINE.clearPreviews();
    if (tryThemeId) {
      tryThemeId = null;
      applyTheme();
    }
  }
  el.classList.add('closing');
  el.classList.remove('open');
  await new Promise((r) => setTimeout(r, 190));
  el.classList.add('hidden');
  el.classList.remove('closing');
  await window.hae.setOverlay(false);
}
document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) closeModal(backdrop.id);
  });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('prism-model-dropdown').classList.contains('hidden')) { closePrismPopovers(); return; }
  if (!$('prism-quota-popup').classList.contains('hidden')) { closePrismPopovers(); return; }
  if (!$('quota-popover').classList.contains('hidden')) { closeQuotaPopover(); return; }
  const open = [...document.querySelectorAll('.modal-backdrop:not(.hidden)')].pop();
  if (open) closeModal(open.id);
});

/* ---------- account actions & Add/Edit Flow ---------- */
async function activate(id) {
  await window.hae.activateAccount(id);
}

$('account-list').addEventListener('click', async (e) => {
  const item = e.target.closest('.account-item');
  if (!item) return;
  const id = item.dataset.id;
  const actBtn = e.target.closest('[data-act]');
  if (actBtn) {
    e.stopPropagation();
    const account = state.accounts.find((a) => a.id === id);
    if (!account) return;
    if (actBtn.dataset.act === 'edit') openAccountModal(account);
    if (actBtn.dataset.act === 'delete') openDeleteModal(account);
    if (actBtn.dataset.act === 'quota') openQuotaPopover(account, actBtn);
    return;
  }
  await activate(id);
});

$('search').addEventListener('input', render);

function showAccountStep(step) {
  $('acc-step-choose').classList.toggle('hidden', step !== 'choose');
  $('acc-step-web').classList.toggle('hidden', step !== 'web');
  $('acc-step-api').classList.toggle('hidden', step !== 'api');
  if (step === 'choose') {
    $('modal-account-title').textContent = 'Mau masuk lewat mana?';
    $('modal-account-lead').textContent = 'Akun Web = slot login browser terisolasi. Akun API = colok key OpenAI-compatible sendiri, streaming, biaya per token kelihatan.';
  } else if (step === 'web') {
    $('modal-account-title').textContent = editingId ? 'Edit Akun Web' : 'Tambah Akun Web';
    $('modal-account-lead').textContent = editingId
      ? 'Ubah nama, foto, atau proxy untuk slot web terisolasi ini.'
      : 'Setelah disimpan, slot terbuka di halaman login provider. Login sendiri lalu klik “Udah masuk”.';
  } else if (step === 'api') {
    $('modal-account-title').textContent = editingId ? 'Edit Akun API' : 'Colok API Sendiri';
    $('modal-account-lead').textContent = 'Key disimpan terenkripsi di Keychain sistem (safeStorage), tidak pernah di localStorage atau file plain.';
  }
}

function selectWebProvider(prov) {
  selectedWebProvider = WEB_PROV_META[prov] ? prov : 'muse';
  document.querySelectorAll('[data-web-prov]').forEach((btn) => {
    btn.classList.toggle('on', btn.dataset.webProv === selectedWebProvider);
  });
  if (!editingId) {
    const cur = $('field-name').value.trim();
    if (!cur || /^(Muse|Claude|Gemini) Baru$/i.test(cur)) {
      $('field-name').value = `${WEB_PROV_META[selectedWebProvider].label} Baru`;
    }
  }
  updateAccountPreview();
}
document.querySelectorAll('[data-web-prov]').forEach((btn) => {
  btn.addEventListener('click', () => selectWebProvider(btn.dataset.webProv));
});

// v0.4.4: isi kartu provider di dialog Tambah Akun dengan logo resmi HD
// (bukan monogram hitam "Mu/Cl/Ge" — laporan Hafiz 13 Des 05:50 WIB).
function renderProviderPickerLogos() {
  if (typeof TL === 'undefined' || !TL || !TL.PROVIDER_LOGOS) return;
  document.querySelectorAll('[data-logo-provider]').forEach((el) => {
    const logo = TL.PROVIDER_LOGOS[el.dataset.logoProvider];
    if (logo) {
      el.style.color = logo.color;
      el.innerHTML = logo.svg;
      el.title = logo.name;
    }
  });
}
renderProviderPickerLogos();

// v0.4.4: foto default akun baru = logo resmi provider (bukan huruf
// monogram polos). Dipakai preview dialog saat akun belum punya foto.
function defaultLogoAvatarHtml(accountOrModel, cls = 'avatar') {
  let logo = null;
  try {
    if (typeof TL !== 'undefined' && TL && typeof TL.detectProviderLogo === 'function') {
      logo = TL.detectProviderLogo(accountOrModel);
    }
  } catch (_) { logo = null; }
  if (logo) return `<span class="${cls} has-logo" style="color:${logo.color}" title="${logo.name}">${logo.svg}</span>`;
  return avatarHtml(typeof accountOrModel === 'string' ? accountOrModel : '?', '', cls);
}

function updateAccountPreview() {
  const account = state.accounts.find((a) => a.id === editingId);
  const name = $('field-name').value.trim() || (account && account.name) || '?';
  const avatar = accountDraftAvatar === null ? (account ? account.avatar : '') : accountDraftAvatar;
  // Tanpa foto sendiri: preview pakai logo resmi provider (bukan "?").
  $('account-preview').outerHTML = (avatar
    ? avatarHtml(name, avatar, 'avatar profile-avatar-lg')
    : defaultLogoAvatarHtml({ kind: 'web', provider: selectedWebProvider }, 'avatar profile-avatar-lg'))
    .replace('class="avatar', 'id="account-preview" class="avatar');

  const apiName = $('field-api-name').value.trim() || (account && account.name) || 'A';
  $('api-account-preview').outerHTML = (avatar
    ? avatarHtml(apiName, avatar, 'avatar profile-avatar-lg')
    : defaultLogoAvatarHtml($('field-api-model').value.trim() || 'gpt-4o-mini', 'avatar profile-avatar-lg'))
    .replace('class="avatar', 'id="api-account-preview" class="avatar');
}

// Dropdown model custom (v0.4.4, 13 Des 06:00 WIB) — PENGGANTI <datalist>.
// Penyebab bug "panah dropdown Model tidak bisa dipencet": Chromium
// memfilter opsi datalist berdasarkan teks yang sudah terisi di input. Form
// dibuka dengan nilai "gpt-4o-mini", sedangkan 10 model hasil Tes koneksi
// (mis. bansos: claude-opus-5.5, deepseek-…, qwen4-max) tidak ada yang
// mengandung teks itu → panah diklik, daftar kosong, kelihatan seperti
// panah mati. Dropdown custom selalu menampilkan SEMUA model saat panah
// diklik; mengetik baru memfilter.
// Popup sengaja position:absolute di dalam wrapper field (BUKAN fixed):
// .modal-backdrop memakai backdrop-filter, yang menjadikan backdrop
// containing block untuk position:fixed — popup fixed bergeser ~40px dari
// posisi hitungan dan keluar viewport. Absolute ikut scroll modal dan
// tidak pernah salah tempat; arah buka (bawah/atas) dipilih dari ruang
// kosong di dalam modal.
function initModelDropdown({ inputId, popupId, arrowId, getModels, onPick }) {
  const input = $(inputId), popup = $(popupId), arrow = $(arrowId);
  if (!input || !popup || !arrow) return null;
  const dd = { input, popup, arrow, open: false, getModels };
  function placePicker() {
    const r = input.getBoundingClientRect();
    const modal = input.closest('.modal');
    const mRect = modal ? modal.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const spaceBelow = mRect.bottom - r.bottom - 8;
    const spaceAbove = r.top - mRect.top - 8;
    const up = spaceBelow < 120 && spaceAbove > spaceBelow;
    popup.classList.toggle('open-up', up);
    popup.style.maxHeight = Math.max(80, Math.min(220, up ? spaceAbove : spaceBelow)) + 'px';
  }
  function renderList(filter) {
    const models = dd.getModels();
    const q = (filter || '').trim().toLowerCase();
    const shown = q ? models.filter((m) => m.toLowerCase().includes(q)) : models;
    if (!models.length) {
      popup.innerHTML = '<div class="model-pick-empty">Belum ada daftar model — Tes koneksi dulu, baru pilih di sini.</div>';
    } else if (!shown.length) {
      popup.innerHTML = '<div class="model-pick-empty">Tidak ada model yang cocok. Hapus ketikan untuk melihat semua model.</div>';
    } else {
      popup.innerHTML = shown.map((m) => `<button type="button" class="model-pick-item" data-model="${esc(m)}" role="option">${esc(m)}</button>`).join('');
    }
    popup.querySelectorAll('.model-pick-item').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      input.value = b.dataset.model;
      closePicker();
      if (onPick) onPick(b.dataset.model);
      input.focus();
    }));
  }
  function openPicker(filter) {
    renderList(typeof filter === 'string' ? filter : '');
    placePicker();
    popup.classList.remove('hidden');
    dd.open = true;
    arrow.setAttribute('aria-expanded', 'true');
  }
  function closePicker() {
    popup.classList.add('hidden');
    dd.open = false;
    arrow.setAttribute('aria-expanded', 'false');
  }
  function togglePicker() { dd.open ? closePicker() : openPicker(); }
  dd.openPicker = openPicker; dd.closePicker = closePicker; dd.renderList = renderList;
  arrow.addEventListener('click', (e) => { e.stopPropagation(); togglePicker(); });
  input.addEventListener('focus', () => { if (dd.getModels().length && !dd.open) openPicker(); });
  input.addEventListener('input', () => { if (dd.open) renderList(input.value); else if (dd.getModels().length) openPicker(input.value); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePicker(); });
  document.addEventListener('click', (e) => {
    if (dd.open && !popup.contains(e.target) && e.target !== input && e.target !== arrow) closePicker();
  });
  // Modal bisa di-scroll (overflow-y:auto) setelah popup dibuka — geser
  // popup mengikuti input supaya tidak melayang di tempat yang salah.
  document.addEventListener('scroll', () => { if (dd.open) placePicker(); }, true);
  window.addEventListener('resize', () => { if (dd.open) placePicker(); });
  modelDropdowns.push(dd);
  return dd;
}
initModelDropdown({ inputId: 'field-api-model', popupId: 'api-form-model-picker', arrowId: 'btn-api-model-arrow', getModels: () => apiFormModels });
initModelDropdown({ inputId: 'api-model-picker', popupId: 'api-active-model-picker', arrowId: 'btn-api-model-head-arrow', getModels: () => apiActiveModels });

function populateApiFormDatalist(models) {
  apiFormModels = Array.isArray(models) ? models : [];
  const dd = modelDropdowns.find((d) => d.input && d.input.id === 'field-api-model');
  if (dd && dd.open) dd.renderList($('field-api-model').value);
}

function openAccountModal(account) {
  editingId = account ? account.id : null;
  accountDraftAvatar = null;
  apiFormVerified = !!(account && account.verified);
  $('api-test-status').classList.add('hidden');

  if (!account) {
    $('web-provider-picker').classList.remove('hidden');
    $('btn-web-back').classList.remove('hidden');
    $('btn-api-back').classList.remove('hidden');
    $('field-name').value = 'Muse Baru';
    $('field-proxy').value = '';
    selectedWebProvider = 'muse';
    selectWebProvider('muse');
    $('field-api-name').value = '';
    $('field-api-url').value = 'https://api.openai.com/v1';
    $('field-api-key').value = '';
    $('field-api-key').placeholder = 'sk-…';
    $('field-api-model').value = 'gpt-4o-mini';
    $('field-api-dir').value = '';
    populateApiFormDatalist([]);
    updateAccountPreview();
    showAccountStep('choose');
    openModal('modal-account');
    return;
  }

  $('btn-web-back').classList.add('hidden');
  $('btn-api-back').classList.add('hidden');
  if (account.kind === 'api') {
    $('field-api-name').value = account.name || '';
    $('field-api-url').value = account.baseUrl || '';
    $('field-api-key').value = '';
    $('field-api-key').placeholder = account.hasApiKey
      ? '(tersimpan di Keychain — kosongkan jika tidak diubah)'
      : 'sk-…';
    $('field-api-model').value = account.model || '';
    $('field-api-dir').value = account.projectDir || '';
    populateApiFormDatalist(account.cachedModels || []);
    updateAccountPreview();
    showAccountStep('api');
    openModal('modal-account').then(() => $('field-api-name').focus());
  } else {
    $('web-provider-picker').classList.add('hidden');
    selectedWebProvider = account.provider || 'muse';
    $('field-name').value = account.name || '';
    $('field-proxy').value = account.proxy || '';
    updateAccountPreview();
    showAccountStep('web');
    openModal('modal-account').then(() => $('field-name').focus());
  }
}

$('btn-path-web').addEventListener('click', () => {
  showAccountStep('web');
  $('field-name').focus();
});
$('btn-path-api').addEventListener('click', () => {
  showAccountStep('api');
  $('field-api-name').focus();
});
$('btn-web-back').addEventListener('click', () => showAccountStep('choose'));
$('btn-api-back').addEventListener('click', () => showAccountStep('choose'));
$('btn-choose-cancel').addEventListener('click', () => closeModal('modal-account'));
$('btn-account-cancel').addEventListener('click', () => closeModal('modal-account'));
$('btn-api-cancel').addEventListener('click', () => closeModal('modal-account'));

$('field-name').addEventListener('input', updateAccountPreview);
$('field-api-name').addEventListener('input', updateAccountPreview);
$('btn-account-remove-photo').addEventListener('click', () => { accountDraftAvatar = ''; updateAccountPreview(); });
$('btn-api-remove-photo').addEventListener('click', () => { accountDraftAvatar = ''; updateAccountPreview(); });
$('field-account-file').addEventListener('change', (e) => {
  readAvatarFile(e.target.files && e.target.files[0], (d) => { accountDraftAvatar = d; updateAccountPreview(); });
  e.target.value = '';
});
$('field-api-file').addEventListener('change', (e) => {
  readAvatarFile(e.target.files && e.target.files[0], (d) => { accountDraftAvatar = d; updateAccountPreview(); });
  e.target.value = '';
});

// Preset Base URL chips
document.querySelectorAll('.preset-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    $('field-api-url').value = chip.dataset.presetUrl;
    if (!$('field-api-model').value.trim() || /^(gpt-4o-mini|openai\/gpt-4o-mini|llama3\.2)$/.test($('field-api-model').value.trim())) {
      $('field-api-model').value = chip.dataset.presetModel || '';
    }
    apiFormVerified = false;
    $('api-test-status').classList.add('hidden');
  });
});

$('btn-api-paste-key').addEventListener('click', async () => {
  try {
    const txt = await navigator.clipboard.readText();
    if (txt) { $('field-api-key').value = txt.trim(); toast('Key ditempel'); }
  } catch (_) {
    $('field-api-key').focus();
    toast('Tekan ⌘V / Ctrl+V untuk menempel key');
  }
});

$('btn-form-pick-dir').addEventListener('click', async () => {
  const r = await window.hae.pickProjectDir(null);
  if (r && r.ok && r.dir) $('field-api-dir').value = r.dir;
});
$('btn-form-clear-dir').addEventListener('click', () => { $('field-api-dir').value = ''; });

$('btn-api-test').addEventListener('click', async () => {
  const box = $('api-test-status');
  const baseUrl = $('field-api-url').value.trim();
  const apiKey = $('field-api-key').value.trim();
  box.className = 'api-test-status wait';
  box.textContent = 'Mengetes koneksi ke /models…';
  const r = await window.hae.testApiConnection({ baseUrl, apiKey, accountId: editingId });
  if (r.ok) {
    apiFormVerified = true;
    box.className = 'api-test-status ok';
    box.textContent = r.message;
    if (Array.isArray(r.models) && r.models.length) {
      populateApiFormDatalist(r.models);
      if (!$('field-api-model').value.trim()) $('field-api-model').value = r.models[0];
    }
  } else {
    apiFormVerified = false;
    box.className = 'api-test-status err';
    box.textContent = r.message || 'Tes koneksi gagal.';
  }
});

$('btn-add').addEventListener('click', () => openAccountModal(null));
$('btn-add-empty').addEventListener('click', () => openAccountModal(null));
// A3 (adopsi muse-switcher "⚡ Best Quota" + Stacking quota-based
// switching): pindah ke akun dengan sisa kuota terbanyak.
function bestQuotaAccount() {
  let best = null; let bestRem = -1;
  for (const a of state.accounts) {
    if (a.loginState === 'needs-login') continue;
    const qi = getQuotaInfo(a);
    const pct = (typeof qi.weeklyPct === 'number') ? qi.weeklyPct : qi.fiveHourPct;
    if (typeof pct !== 'number') continue;
    const rem = 100 - pct;
    if (rem > bestRem) { bestRem = rem; best = a; }
  }
  return best ? { account: best, remaining: bestRem } : null;
}
$('btn-best-quota').addEventListener('click', () => {
  const res = bestQuotaAccount();
  if (!res) {
    toast('Kuota semua akun belum terbaca — buka Dashboard lalu Segarkan Kuota');
    return;
  }
  activate(res.account.id);
  toast(`Pindah ke ${res.account.name} — sisa kuota ~${res.remaining}%`);
});
$('btn-account-save').addEventListener('click', saveWebAccount);
$('field-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveWebAccount(); });
$('btn-api-save').addEventListener('click', saveApiAccount);

async function saveWebAccount() {
  const name = $('field-name').value.trim();
  const proxy = $('field-proxy').value.trim();
  if (!name) { toast('Kasih nama dulu ya'); $('field-name').focus(); return; }
  const existing = state.accounts.find((a) => a.id === editingId);
  const avatar = accountDraftAvatar === null ? (existing ? existing.avatar : '') : accountDraftAvatar;
  if (editingId) {
    await window.hae.updateAccount({ id: editingId, name, proxy, avatar });
    toast(`Akun “${name}” diperbarui`);
    await closeModal('modal-account');
  } else {
    const res = await window.hae.addAccount({
      kind: 'web', provider: selectedWebProvider, name, proxy, avatar,
    });
    if (!res || !res.ok) { toast((res && res.error) || 'Gagal menambah akun'); return; }
    toast(`Slot “${name}” dibuat — silakan login, lalu klik “Udah masuk”`);
    await closeModal('modal-account');
    await activate(res.id);
  }
}

async function saveApiAccount() {
  const name = $('field-api-name').value.trim();
  const baseUrl = $('field-api-url').value.trim();
  const apiKey = $('field-api-key').value.trim();
  const model = $('field-api-model').value.trim();
  const projectDir = $('field-api-dir').value.trim();

  if (!name) { toast('Kasih nama akun dulu ya'); $('field-api-name').focus(); return; }
  if (!baseUrl) { toast('Base URL wajib diisi'); $('field-api-url').focus(); return; }
  if (!model) { toast('Nama model wajib diisi'); $('field-api-model').focus(); return; }

  const existing = state.accounts.find((a) => a.id === editingId);
  const avatar = accountDraftAvatar === null ? (existing ? existing.avatar : '') : accountDraftAvatar;
  const cachedModels = apiFormModels.length ? apiFormModels : (existing ? existing.cachedModels : []);

  if (editingId) {
    const res = await window.hae.updateAccount({
      id: editingId, name, avatar, baseUrl, apiKey, model, projectDir,
      verified: apiFormVerified, cachedModels,
    });
    if (!res || !res.ok) { toast((res && res.error) || 'Gagal menyimpan'); return; }
    toast(`Akun API “${name}” diperbarui`);
    await closeModal('modal-account');
  } else {
    if (!apiKey && !isLocalUrl(baseUrl)) {
      toast('Tempel API key dulu (kecuali server lokal seperti Ollama)');
      $('field-api-key').focus();
      return;
    }
    const res = await window.hae.addAccount({
      kind: 'api', name, avatar, baseUrl, apiKey, model, projectDir,
      verified: apiFormVerified, cachedModels,
    });
    if (!res || !res.ok) {
      const box = $('api-test-status');
      box.className = 'api-test-status err';
      box.textContent = (res && res.error) || 'Gagal menyimpan akun API.';
      return;
    }
    toast(`Akun API “${name}” tersimpan di Keychain ✓`);
    await closeModal('modal-account');
    await activate(res.id);
  }
}

function openDeleteModal(account) {
  deletingId = account.id;
  $('delete-lead').textContent = account.kind === 'api'
    ? `Akun API “${account.name}” akan dihapus beserta API key-nya dari Keychain.`
    : `Akun Web “${account.name}” akan dihapus dari daftar. Akun di situs provider-nya tidak terpengaruh.`;
  $('delete-session-row').classList.toggle('hidden', account.kind === 'api');
  $('field-clear-session').checked = true;
  openModal('modal-delete');
}
$('btn-delete-cancel').addEventListener('click', () => closeModal('modal-delete'));
$('btn-delete-confirm').addEventListener('click', async () => {
  await window.hae.removeAccount(deletingId, $('field-clear-session').checked);
  toast('Akun dihapus');
  await closeModal('modal-delete');
});

/* ---------- topbar ---------- */
$('btn-home').addEventListener('click', () => state.activeId && window.hae.homeAccount(state.activeId));
$('btn-reload').addEventListener('click', () => state.activeId && window.hae.reloadAccount(state.activeId));
$('btn-sleep').addEventListener('click', async () => {
  if (!state.activeId) return;
  await window.hae.unloadAccount(state.activeId);
  toast('Slot ditidurkan (hemat RAM) — klik Bangunkan untuk pulihkan sesi');
});
$('btn-wake-top').addEventListener('click', async () => {
  if (!state.activeId) return;
  await window.hae.wakeAccount(state.activeId);
  toast('Slot dibangunkan — memulihkan sesi terakhir…');
});
$('btn-wake-slot').addEventListener('click', async () => {
  if (!state.activeId) return;
  await window.hae.wakeAccount(state.activeId);
  toast('Slot dibangunkan — memulihkan sesi terakhir…');
});
$('btn-hotswap').addEventListener('click', () => openHotSwapModal());
$('btn-hibernate-hotswap').addEventListener('click', () => openHotSwapModal());
$('btn-web-handoff-copy').addEventListener('click', async () => {
  const h = state.activeId && state.pendingHandoffs && state.pendingHandoffs[state.activeId];
  if (!h) return;
  const full = [h.summary, h.draftText ? `\nDraf: ${h.draftText}` : ''].filter(Boolean).join('\n');
  try {
    await navigator.clipboard.writeText(full);
    toast('Konteks hot-swap disalin ke clipboard — tempel di chat web ✓');
    if (window.HAE_PIXEL_COMPANION) window.HAE_PIXEL_COMPANION.recordForSlot('cu', 'code_copied');
  } catch (_) {
    toast('Gagal mengakses clipboard');
  }
});
$('btn-web-handoff-close').addEventListener('click', async () => {
  if (state.activeId) await window.hae.clearHandoff(state.activeId);
});
$('btn-api-handoff-clear').addEventListener('click', async () => {
  if (state.activeId) await window.hae.clearHandoff(state.activeId);
});
$('btn-confirm-login').addEventListener('click', async () => {
  if (!state.activeId) return;
  await window.hae.confirmWebLogin(state.activeId);
  toast('Login dikonfirmasi ✓');
});

/* ---------- Panel Akun API (1-on-1 chat + @mention file) ---------- */
function renderApiChatPanel(account) {
  if (activeApiLoadedFor !== account.id) {
    activeApiLoadedFor = account.id;
    $('api-model-picker').value = account.model || '';
    window.hae.apiChatGet(account.id).then((msgs) => {
      apiChatsCache.set(account.id, Array.isArray(msgs) ? msgs : []);
      renderApiTranscript(account);
    });
  } else if (document.activeElement !== $('api-model-picker')) {
    // Jangan timpa pilihan model yang baru dipilih tapi belum di-Pakai:
    // render ulang (mis. push probe 5 dtk / aktivasi ulang) tidak boleh
    // mengembalikan input ke model tersimpan kalau input sedang memegang
    // model valid lain dari cachedModels. Tanpa ini, pilih model ->
    // render -> klik Pakai diam-diam menerapkan model LAMA.
    const cur = $('api-model-picker').value;
    if (cur === account.model || !apiActiveModels.includes(cur)) {
      $('api-model-picker').value = account.model || '';
    }
  }

  const models = account.cachedModels || [];
  const modelsSig = models.join('|');
  if (renderApiChatPanel._mSig !== modelsSig) {
    renderApiChatPanel._mSig = modelsSig;
    apiActiveModels = models;
    const dd = modelDropdowns.find((d) => d.input && d.input.id === 'api-model-picker');
    if (dd && dd.open) dd.renderList($('api-model-picker').value);
  }

  const folderText = account.projectDir
    ? `Folder: ${account.projectDir.split(/[\\/]/).filter(Boolean).slice(-2).join('/')}`
    : 'Folder proyek: belum dipilih';
  $('api-folder-label').textContent = folderText;
  $('api-folder-label').title = account.projectDir || 'Pilih folder lokal untuk @mention file (khusus Akun API)';
  $('btn-api-clear-folder').classList.toggle('hidden', !account.projectDir);

  const qi = getQuotaInfo(account);
  $('api-cost-chip').textContent = `Hari ini ${qi.hero} · ${qi.sub}`;

  // Banner hot-swap handoff untuk Akun API
  const handoff = state.pendingHandoffs && state.pendingHandoffs[account.id];
  $('api-handoff-bar').classList.toggle('hidden', !handoff);
  if (handoff) {
    $('api-handoff-text').textContent = `⇄ Konteks dari ${handoff.fromName} (${(handoff.recentMessages || []).length} pesan) siap diteruskan pada kirim berikutnya.`;
    if (handoff.draftText && !$('api-input').value.trim()) {
      $('api-input').value = handoff.draftText;
    }
  }

  // Update Obsidian Prism Chat Bar (Akun API)
  const badge = getModelBadgeInfo(account.model, false);
  $('api-model-btn-name').textContent = account.model || 'Pilih model';
  $('api-model-btn-badge').textContent = badge.text;
  $('api-model-btn-badge').className = `prism-badge tone-${badge.tone}`;
  const eff = account.reasoningEffort || 'off';
  $('api-effort-pill').textContent = eff !== 'off' ? `Effort: ${eff}` : '';
  $('api-effort-pill').classList.toggle('hidden', eff === 'off');
  $('api-quota-btn-text').textContent = `${qi.hero} · ${qi.fiveHourPct}%`;
  const pName = account.persona && account.persona.botName && account.persona.memory ? account.persona.botName : '';
  $('api-prism-persona').innerHTML = pName ? `${uiIconSvg('bot')}<span>${esc(pName)}</span>` : '';
  $('api-prism-persona').classList.toggle('hidden', !pName);
  // v0.4.4: class .working + bubble untuk KEEMPAT spesies di slot API.
  document.querySelectorAll('.api-composer-wrap .pixel-companion-dock').forEach((el) => el.classList.toggle('working', !!account.sending));
  if (window.HAE_PIXEL_COMPANION) window.HAE_PIXEL_COMPANION.noteWorking('api', !!account.sending);
  document.querySelectorAll('.api-composer-wrap .pixel-bubble').forEach((el) => { el.textContent = account.sending ? 'lagi ngetik…' : 'siap bantu!'; });
  renderBottomLogoBar('api', account, !!account.sending);
  if (window.HAE_THEME_ENGINE) window.HAE_THEME_ENGINE.resizeAll();

  renderApiTranscript(account);
  updateApiComposerMeta(account);
}

function renderApiTranscript(account) {
  const msgs = apiChatsCache.get(account.id) || [];
  const box = $('api-transcript');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 160;
  if (msgs.length === 0) {
    box.innerHTML = `<div class="cu-empty">
      <div class="cu-empty-icon">${iconSvg('chat')}</div>
      <p><strong>${esc(account.name)}</strong> <span class="kind-tag api">API</span> — model <code>${esc(account.model)}</code></p>
      <p class="cu-empty-note">${account.projectDir
        ? `Folder proyek aktif: <code>${esc(account.projectDir)}</code>. Ketik <strong>@namafile</strong> untuk menyertakan file teks (maks 200KB; file biner & .env/key ditolak otomatis).`
        : 'Pilih <strong>Folder Proyek</strong> di atas jika ingin menggunakan <strong>@namafile</strong> sebagai konteks.'}</p>
    </div>`;
    return;
  }
  box.innerHTML = msgs.map((m) => {
    if (m.role === 'user') {
      return `<div class="cu-msg me">
        <div class="cu-bubble">${esc(m.text).replace(/\n/g, '<br/>')}</div>
        <div class="cu-meta">${esc(state.profile.name || 'Aku')} · ${fmtTime(m.ts)}</div>
      </div>`;
    }
    const running = m.status === 'running';
    const bodyHtml = running
      ? `${esc(m.text || '').replace(/\n/g, '<br/>')}<span class="api-cursor"></span>`
      : m.status === 'error'
        ? `<span class="slot-err-text">${uiIconSvg('warn', 'ico-danger')} ${esc(m.error || 'Gagal membalas')}</span>`
        : m.status === 'stopped'
          ? `${m.text ? renderMarkdown(m.text) : ''}<span class="slot-stopped-text">Dihentikan oleh kamu.</span>`
          : renderMarkdown(m.text || '');

    const rejHtml = Array.isArray(m.rejectedFiles) && m.rejectedFiles.length
      ? `<div class="slot-rejected-note">${uiIconSvg('warn', 'ico-warn')} File ditolak: ${m.rejectedFiles.map((r) => `${esc(r.file || r.token)} (${esc(r.reason)})`).join(', ')}</div>`
      : '';

    const retryEst = fmtCostUsd(estCostForPrompt(account, m.text || 'retry', 1200));
    const footParts = [
      `in ${fmtTokens(m.inTokens || 0)} · out ${fmtTokens(m.outTokens || 0)} · ${fmtCostUsd(m.costUsd || 0)}`,
      m.elapsed ? `${m.elapsed} dtk` : '',
      m.nonStream ? 'tanpa streaming' : '',
      m.seen ? `seen: ${m.seen}` : '',
    ].filter(Boolean).join(' · ');

    const btnHtml = running
      ? `<button class="cu-slot-btn stop" data-api-act="stop">Stop</button>`
      : `<button class="cu-slot-btn" data-api-act="retry" data-msg-id="${m.id}">Coba lagi (~${retryEst})</button>`;

    return `<div class="cu-msg them cu-slot">
      ${accountTileHtml(account)}
      <div class="cu-them-body">
        <div class="cu-name">${esc(account.name)} <span class="kind-tag api">API</span> <span class="cu-slot-model">${esc(m.model || account.model)}</span></div>
        <div class="cu-bubble">${bodyHtml}${rejHtml}</div>
        <div class="cu-slot-foot"><span>${esc(footParts)}</span>${btnHtml}</div>
      </div>
    </div>`;
  }).join('');
  if (nearBottom) box.scrollTop = box.scrollHeight;
}

$('api-transcript').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-api-act]');
  if (!btn || !state.activeId) return;
  if (btn.dataset.apiAct === 'stop') {
    await window.hae.apiChatStop(state.activeId);
  } else if (btn.dataset.apiAct === 'retry') {
    await window.hae.apiChatRetry(state.activeId, btn.dataset.msgId);
  }
});

$('btn-api-model-apply').addEventListener('click', applyActiveApiModel);
$('api-model-picker').addEventListener('keydown', (e) => { if (e.key === 'Enter') applyActiveApiModel(); });
async function applyActiveApiModel() {
  const active = state.accounts.find((a) => a.id === state.activeId && a.kind === 'api');
  if (!active) return;
  const m = $('api-model-picker').value.trim();
  if (!m) return;
  await window.hae.setApiModel(active.id, m);
  updateProviderLogo('api', 'api-provider-logo', { ...active, model: m }, !!active.sending, true);
  toast(`Model diganti ke ${m} (dipakai juga di Chat Utama)`);
}

$('btn-api-pick-folder').addEventListener('click', async () => {
  if (!state.activeId) return;
  const r = await window.hae.pickProjectDir(state.activeId);
  if (r && r.ok) toast('Folder proyek dipilih — ketik @namafile di chat');
});
$('btn-api-clear-folder').addEventListener('click', async () => {
  if (!state.activeId) return;
  await window.hae.clearProjectDir(state.activeId);
  toast('Folder proyek dilepas');
});
$('btn-api-clear').addEventListener('click', async () => {
  if (!state.activeId) return;
  await window.hae.apiChatClear(state.activeId);
  apiChatsCache.set(state.activeId, []);
  const a = state.accounts.find((x) => x.id === state.activeId);
  if (a) renderApiTranscript(a);
  toast('Riwayat chat API dibersihkan');
});

function updateApiComposerMeta(account) {
  if (!account || account.kind !== 'api') return;
  const val = $('api-input').value;
  // Context chips untuk @file yang ditulis (bisa dihapus per chip)
  const fileMatches = [...new Set([...val.matchAll(/(?:^|\s)@([A-Za-z0-9._\-\/]+)/g)].map((m) => m[1]))];
  const chipsEl = $('api-context-chips');
  if (account.projectDir && fileMatches.length) {
    chipsEl.innerHTML = fileMatches.map((f) =>
      `<span class="ctx-chip">${uiIconSvg('file', 'ico-muted')} @${esc(f)} <button type="button" class="ctx-chip-x" data-rm-api-file="${esc(f)}" title="Hapus konteks file">×</button></span>`).join('');
    chipsEl.classList.remove('hidden');
  } else {
    chipsEl.classList.add('hidden');
  }
  const estEl = $('api-estimate');
  if (val.trim()) {
    const est = estCostForPrompt(account, val, fileMatches.length * 4000);
    estEl.textContent = `Estimasi kirim: ~${fmtCostUsd(est)} · model ${account.model}${account.projectDir && fileMatches.length ? ` · +${fileMatches.length} @file` : ''}`;
  } else {
    estEl.textContent = '';
  }
}
$('api-context-chips').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-rm-api-file]');
  if (!btn) return;
  const tok = btn.dataset.rmApiFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  $('api-input').value = $('api-input').value.replace(new RegExp(`(^|\\s)@${tok}(?=\\s|$)`, 'g'), '$1').replace(/\s{2,}/g, ' ').trimStart();
  $('api-input').dispatchEvent(new Event('input'));
});

$('api-input').addEventListener('input', async () => {
  const active = state.accounts.find((a) => a.id === state.activeId && a.kind === 'api');
  if (!active) return;
  updateApiComposerMeta(active);
  companionTypingHook('api', $('api-input').value);
  const popup = $('api-file-popup');
  if (!active.projectDir) { popup.classList.add('hidden'); return; }
  const m = $('api-input').value.match(/@([A-Za-z0-9._\-\/]*)$/);
  if (!m) { popup.classList.add('hidden'); return; }
  const seq = ++apiFileFetchSeq;
  const files = await window.hae.listProjectFiles(active.id, m[1]);
  if (seq !== apiFileFetchSeq) return;
  if (!files.length) {
    popup.innerHTML = '<div class="mention-note">Tidak ada file teks yang cocok di folder proyek.</div>';
  } else {
    popup.innerHTML = '<div class="mention-sec">File folder proyek (maks 200KB)</div>' +
      files.map((f) => `<button type="button" class="mention-opt" data-pick-file="${esc(f)}">${uiIconSvg('file', 'ico-muted')} ${esc(f)}</button>`).join('');
  }
  popup.classList.remove('hidden');
});
$('api-file-popup').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pick-file]');
  if (!btn) return;
  const f = btn.dataset.pickFile;
  $('api-input').value = $('api-input').value.replace(/@([A-Za-z0-9._\-\/]*)$/, `@${f} `);
  $('api-file-popup').classList.add('hidden');
  $('api-input').focus();
  $('api-input').dispatchEvent(new Event('input'));
});
async function sendApiDirect() {
  const active = state.accounts.find((a) => a.id === state.activeId && a.kind === 'api');
  if (!active) return;
  const msg = $('api-input').value.trim();
  if (!msg) return;
  $('api-input').value = '';
  $('api-file-popup').classList.add('hidden');
  updateApiComposerMeta(active);
  const r = await window.hae.apiChatSend(active.id, msg);
  if (r && !r.ok && r.error) toast(r.error);
  if ((!r || r.ok) && window.HAE_PIXEL_COMPANION) window.HAE_PIXEL_COMPANION.recordForSlot('api', 'send_salute');
}
$('btn-api-send').addEventListener('click', sendApiDirect);
$('api-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendApiDirect(); }
});
$('btn-api-erase').addEventListener('click', () => {
  $('api-input').value = '';
  $('api-file-popup').classList.add('hidden');
  $('api-input').focus();
});
window.hae.onApiChatProgress((p) => {
  if (!p || !p.accountId) return;
  apiChatsCache.set(p.accountId, Array.isArray(p.messages) ? p.messages : []);
  if (!state.chatUtamaOpen && state.activeId === p.accountId) {
    const acc = state.accounts.find((a) => a.id === p.accountId);
    if (acc) renderApiTranscript(acc);
  }
});

/* ---------- broadcast ---------- */
function bcSessionOptions(a) {
  if (a.kind === 'api') return '<option value="api">Request API langsung</option>';
  const titles = bcSessions.get(a.id) || [];
  return [
    '<option value="active">Sesi terakhir / aktif</option>',
    '<option value="new">Sesi baru</option>',
    ...titles.map((title) => `<option value="title:${esc(title)}">↳ ${esc(title)}</option>`),
  ].join('');
}
function renderBcList() {
  $('bc-list').innerHTML = state.accounts.map((a) => `
    <div class="bc-item" data-id="${a.id}">
      <label class="bc-check-wrap">
        <input type="checkbox" class="bc-check" value="${a.id}" checked />
        ${avatarHtml(a.name, a.avatar)}
        <span class="bc-name">${esc(a.name)}</span>
        <span class="kind-tag ${a.kind === 'api' ? 'api' : 'web'}">${a.kind === 'api' ? 'API' : 'WEB'}</span>
      </label>
      <select class="bc-session" data-id="${a.id}" ${a.kind === 'api' ? 'disabled' : ''}>
        ${bcSessionOptions(a)}
      </select>
      ${a.kind === 'web'
        ? `<button class="icon-btn bc-load-sessions" data-id="${a.id}" title="Muat daftar sesi terakhir">${iconSvg('reload')}</button>`
        : ''}
      <span class="bc-state">${a.kind === 'api' ? esc(a.model) : (a.loaded && a.ready ? 'aktif' : a.loaded ? 'memuat' : 'tidur')}</span>
    </div>`).join('');
}
function openBroadcast() {
  if (state.accounts.length === 0) { toast('Tambah akun dulu sebelum broadcast'); return; }
  renderBcList();
  $('bc-results').classList.add('hidden');
  $('bc-results').innerHTML = '';
  openModal('modal-broadcast').then(() => $('field-broadcast-msg').focus());
  for (const a of state.accounts) {
    if (a.kind === 'web' && a.loaded && !bcSessions.has(a.id)) loadBcSessions(a.id, true);
  }
}
async function loadBcSessions(id, silent = false) {
  const account = state.accounts.find((a) => a.id === id);
  const r = await window.hae.listSessions(id);
  if (r.ok && r.titles.length) {
    bcSessions.set(id, r.titles);
    const sel = document.querySelector(`.bc-session[data-id="${id}"]`);
    if (sel && account) {
      const prev = sel.value;
      sel.innerHTML = bcSessionOptions(account);
      sel.value = [...sel.options].some((o) => o.value === prev) ? prev : 'active';
    }
    if (!silent) toast(`Sesi ${account ? account.name : ''} dimuat: ${r.titles.length} sesi`);
  } else if (!silent) {
    toast(r.hint || 'Daftar sesi tidak terbaca');
  }
}
$('bc-list').addEventListener('click', (e) => {
  const btn = e.target.closest('.bc-load-sessions');
  if (btn) { btn.disabled = true; loadBcSessions(btn.dataset.id).finally(() => { btn.disabled = false; }); }
});
$('btn-broadcast').addEventListener('click', openBroadcast);
$('btn-bc-cancel').addEventListener('click', () => closeModal('modal-broadcast'));
$('btn-bc-erase').addEventListener('click', () => {
  $('field-broadcast-msg').value = '';
  $('field-broadcast-msg').focus();
});
$('btn-bc-all').addEventListener('click', () =>
  document.querySelectorAll('.bc-check').forEach((c) => { c.checked = true; }));
$('btn-bc-none').addEventListener('click', () =>
  document.querySelectorAll('.bc-check').forEach((c) => { c.checked = false; }));

window.hae.onBroadcastProgress((p) => {
  const account = state.accounts.find((a) => a.id === p.id);
  const name = account ? account.name : p.id;
  const box = $('bc-results');
  box.classList.remove('hidden');
  let row = box.querySelector(`[data-result="${p.id}"]`);
  if (!row) {
    row = document.createElement('div');
    row.dataset.result = p.id;
    box.appendChild(row);
  }
  if (p.status === 'proses') {
    row.className = 'bc-result proses';
    const stageText = { memuat: 'memuat slot…', 'memilih-sesi': 'memilih sesi…',
      mengirim: 'mengirim…' }[p.stage] || 'mengirim…';
    row.innerHTML = `<span class="bc-result-icon spin">${iconSvg('reload')}</span>${esc(name)} — ${stageText}`;
  } else if (p.status === 'ok') {
    row.className = 'bc-result ok';
    const extra = p.step === 'api-ok'
      ? ` (${fmtCostUsd(p.costUsd || 0)} · ${fmtTokens((p.inTokens || 0) + (p.outTokens || 0))} tok)`
      : (p.session === 'sesi-baru' ? ' (sesi baru)' : p.session === 'sesi-dipilih' ? ' (sesi pilihan)' : '');
    row.innerHTML = `<span class="bc-result-icon">${iconSvg('check')}</span>${esc(name)} — terkirim${extra}`;
  } else {
    row.className = 'bc-result fail';
    row.innerHTML = `<span class="bc-result-icon">${iconSvg('close')}</span>${esc(name)} — gagal${p.hint ? `: ${esc(p.hint)}` : ''}`;
  }
});

$('btn-bc-send').addEventListener('click', async () => {
  const message = $('field-broadcast-msg').value.trim();
  const targets = [...document.querySelectorAll('.bc-check:checked')].map((c) => {
    const sel = document.querySelector(`.bc-session[data-id="${c.value}"]`);
    const v = sel ? sel.value : 'active';
    const session = v === 'active' || v === 'new' || v === 'api' ? v : { title: v.slice('title:'.length) };
    return { id: c.value, session };
  });
  if (!message) { toast('Isi pesannya dulu ya'); return; }
  if (targets.length === 0) { toast('Centang minimal satu akun'); return; }
  const btn = $('btn-bc-send');
  btn.disabled = true;
  $('btn-bc-send-label').textContent = 'Mengirim…';
  $('bc-results').innerHTML = '';
  try {
    const results = await window.hae.broadcast(targets, message);
    const ok = results.filter((r) => r.ok).length;
    toast(`Broadcast selesai: ${ok}/${results.length} terkirim`);
  } finally {
    btn.disabled = false;
    $('btn-bc-send-label').textContent = t('sendBroadcast');
  }
});

/* ---------- Chat Utama lintas provider ---------- */
$('nav-chat-utama').addEventListener('click', async () => {
  if (state.accounts.length === 0) { toast('Tambah akun dulu ya'); return; }
  await window.hae.setView('chat-utama');
  $('cu-input').focus();
});

function resolveCuTargets(text) {
  const mentioned = parseAccountMentions(text, state.accounts);
  if (mentioned.length) return { targets: mentioned, viaMention: true };
  const checked = [...document.querySelectorAll('.cu-recipient:checked')]
    .map((c) => state.accounts.find((a) => a.id === c.value))
    .filter(Boolean);
  return { targets: checked, viaMention: false };
}

function updateCuEstimate() {
  const text = $('cu-input').value;
  const estEl = $('cu-estimate');
  const { targets, viaMention } = resolveCuTargets(text);

  // Context chips untuk @file di Chat Utama (HANYA jika ada Akun API ber-folder proyek)
  const apiWithDir = targets.find((a) => a.kind === 'api' && a.projectDir)
    || state.accounts.find((a) => a.kind === 'api' && a.projectDir);
  const accLowerSet = new Set(state.accounts.map((a) => a.name.trim().toLowerCase()));
  const fileMatches = [...new Set([...text.matchAll(/(?:^|\s)@([A-Za-z0-9._\-\/]+)/g)].map((m) => m[1]))]
    .filter((tok) => !accLowerSet.has(tok.toLowerCase()));
  const cuChips = $('cu-context-chips');
  if (apiWithDir && fileMatches.length) {
    cuChips.innerHTML = fileMatches.map((f) =>
      `<span class="ctx-chip">${uiIconSvg('file', 'ico-muted')} @${esc(f)} <button type="button" class="ctx-chip-x" data-rm-cu-file="${esc(f)}" title="Hapus konteks file">×</button></span>`).join('');
    cuChips.classList.remove('hidden');
  } else {
    cuChips.classList.add('hidden');
  }

  updateCuPrismBar(targets);

  if (!text.trim()) { estEl.textContent = ''; return; }
  if (!targets.length) {
    estEl.textContent = 'Pilih akun di atas atau ketik @nama untuk menentukan tujuan.';
    return;
  }
  const apis = targets.filter((a) => a.kind === 'api');
  const webs = targets.filter((a) => a.kind !== 'api');
  const histChars = state.chatUtama.transcript.reduce((sum, m) => sum + String(m.text || '').length, 0);
  const estTotal = apis.reduce((sum, a) => sum + estCostForPrompt(a, text, Math.min(histChars, 12000)), 0);
  const parts = [`Ngirim ke ${targets.length} akun${viaMention ? ' (urutan @mention)' : ''}`];
  if (webs.length) parts.push(`${webs.length} lewat browser (lambat)`);
  if (apis.length) parts.push(`${apis.length} lewat API (~${fmtCostUsd(estTotal)})`);
  estEl.textContent = parts.join(' · ');
}

function updateCuPrismBar(targetsArg) {
  const targets = Array.isArray(targetsArg) ? targetsArg : resolveCuTargets($('cu-input').value).targets;
  const apiAcc = targets.find((a) => a.kind === 'api') || state.accounts.find((a) => a.kind === 'api');
  const webAcc = targets.find((a) => a.kind === 'web') || state.accounts.find((a) => a.kind === 'web');
  if (apiAcc) {
    const badge = getModelBadgeInfo(apiAcc.model, false);
    $('cu-model-btn-name').textContent = `${apiAcc.name}: ${apiAcc.model || 'API'}`;
    $('cu-model-btn-badge').textContent = badge.text;
    $('cu-model-btn-badge').className = `prism-badge tone-${badge.tone}`;
    const eff = apiAcc.reasoningEffort || 'off';
    $('cu-effort-pill').textContent = eff !== 'off' ? `Effort: ${eff}` : '';
    $('cu-effort-pill').classList.toggle('hidden', eff === 'off');
    $('cu-prism-hint').textContent = 'Model API dapat diganti dari bar bawah';
  } else if (webAcc) {
    $('cu-model-btn-name').innerHTML = `${uiIconSvg('lock', 'ico-muted')}<span>${esc(webAcc.name)} (Web)</span>`;
    $('cu-model-btn-badge').textContent = 'Model Web';
    $('cu-model-btn-badge').className = 'prism-badge tone-muted';
    $('cu-effort-pill').classList.add('hidden');
    $('cu-prism-hint').textContent = 'Model Akun Web ikut login browser';
  } else {
    $('cu-model-btn-name').textContent = 'Belum ada akun';
    $('cu-model-btn-badge').textContent = '—';
    $('cu-model-btn-badge').className = 'prism-badge tone-muted';
    $('cu-effort-pill').classList.add('hidden');
    $('cu-prism-hint').textContent = '';
  }
  const anyWorking = state.accounts.some((a) => a.sending);
  // v0.4.4: class .working + bubble untuk KEEMPAT spesies di Chat Utama.
  document.querySelectorAll('.cu-composer-wrap .pixel-companion-dock').forEach((el) => el.classList.toggle('working', anyWorking));
  if (window.HAE_PIXEL_COMPANION) window.HAE_PIXEL_COMPANION.noteWorking('cu', anyWorking);
  document.querySelectorAll('.cu-composer-wrap .pixel-bubble').forEach((el) => { el.textContent = anyWorking ? 'lagi bekerja…' : 'siap!'; });
  renderBottomLogoBar('cu', apiAcc || webAcc || null, anyWorking);
  if (window.HAE_THEME_ENGINE) {
    window.HAE_THEME_ENGINE.setWorking(anyWorking);
    window.HAE_THEME_ENGINE.resizeAll();
  }
  $('cu-quota-btn-text').textContent = state.todayApiCostUsd > 0
    ? `${fmtCostUsd(state.todayApiCostUsd)} · ${fmtTokens(state.todayApiTokens || 0)}`
    : `Kuota (${state.accounts.length})`;
}

$('cu-context-chips').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-rm-cu-file]');
  if (!btn) return;
  const tok = btn.dataset.rmCuFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  $('cu-input').value = $('cu-input').value.replace(new RegExp(`(^|\\s)@${tok}(?=\\s|$)`, 'g'), '$1').replace(/\s{2,}/g, ' ').trimStart();
  updateCuEstimate();
});

function renderWebChecklist(slot) {
  const stages = [
    { key: 'open', label: 'Buka halaman' },
    { key: 'typing', label: 'Mengetik di kotak chat' },
    { key: 'waiting', label: 'Menunggu balasan (biasanya 20–60 dtk)' },
  ];
  const curIdx = stages.findIndex((s) => s.key === slot.stage);
  const activeIdx = curIdx === -1 ? 0 : curIdx;
  const rows = stages.map((st, idx) => {
    const cls = idx < activeIdx ? 'done' : (idx === activeIdx ? 'active' : '');
    const mark = idx < activeIdx ? '✓' : (idx === activeIdx ? '◐' : '○');
    const timer = idx === activeIdx && idx === 2 ? ` · ${slot.elapsed || 0} dtk` : '';
    return `<div class="web-step ${cls}">${mark} ${st.label}${timer}</div>`;
  }).join('');
  const partialHtml = slot.text
    ? `<div class="web-partial">${esc(slot.text).replace(/\n/g, '<br/>')}<span class="typing-dots"><i></i><i></i><i></i></span></div>`
    : '';
  return `<div class="web-steps">${rows}</div>${partialHtml}`;
}

function renderSlotHtml(turn, slot) {
  const acc = state.accounts.find((a) => a.id === slot.accountId) || {
    id: slot.accountId, name: slot.accountName, kind: slot.kind, provider: slot.provider, avatar: '',
  };
  const isApi = slot.kind === 'api';
  const running = slot.status === 'running';

  let bodyHtml = '';
  if (running) {
    if (isApi) {
      bodyHtml = `${esc(slot.text || '').replace(/\n/g, '<br/>')}<span class="api-cursor"></span>`;
    } else {
      bodyHtml = renderWebChecklist(slot);
    }
  } else if (slot.status === 'error') {
    bodyHtml = `<span class="slot-err-text">${uiIconSvg('warn', 'ico-danger')} ${esc(slot.error || 'Gagal membalas.')}</span>`;
  } else if (slot.status === 'stopped') {
    bodyHtml = `${slot.text ? renderMarkdown(slot.text) : ''}<span class="slot-stopped-text">Dihentikan oleh kamu.</span>`;
  } else {
    bodyHtml = renderMarkdown(slot.text || '');
  }

  const rejHtml = Array.isArray(slot.rejectedFiles) && slot.rejectedFiles.length
    ? `<div class="slot-rejected-note">${uiIconSvg('warn', 'ico-warn')} File ditolak: ${slot.rejectedFiles.map((r) => `${esc(r.file || r.token)} (${esc(r.reason)})`).join(', ')}</div>`
    : '';

  const footItems = [];
  if (isApi) {
    footItems.push(`in ${fmtTokens(slot.inTokens || 0)} · out ${fmtTokens(slot.outTokens || 0)} · ${fmtCostUsd(slot.costUsd || 0)}`);
    if (slot.elapsed) footItems.push(`${slot.elapsed} dtk`);
    if (slot.nonStream) footItems.push('tanpa streaming');
  } else {
    footItems.push(`${slot.elapsed || 0} dtk`);
  }
  if (slot.seen) footItems.push(`seen: ${slot.seen}`);

  let actionBtn = '';
  if (running) {
    actionBtn = `<button type="button" class="cu-slot-btn stop" data-slot-act="stop" data-turn-id="${turn.id}" data-slot-id="${slot.slotId}">Stop</button>`;
  } else {
    const retryLabel = isApi
      ? `Coba lagi (~${fmtCostUsd(estCostForPrompt(acc, turn.text, 1200))})`
      : 'Coba lagi';
    actionBtn = `<button type="button" class="cu-slot-btn" data-slot-act="retry" data-turn-id="${turn.id}" data-slot-id="${slot.slotId}">${esc(retryLabel)}</button>`;
  }

  return `<div class="cu-msg them cu-slot" data-slot-node="${slot.slotId}">
    ${accountTileHtml(acc)}
    <div class="cu-them-body">
      <div class="cu-name">
        ${esc(slot.accountName || acc.name)}
        <span class="kind-tag ${isApi ? 'api' : 'web'}">${isApi ? 'API' : 'WEB'}</span>
        ${isApi && slot.model ? `<span class="cu-slot-model">${esc(slot.model)}</span>` : ''}
      </div>
      <div class="cu-bubble">${bodyHtml}${rejHtml}</div>
      <div class="cu-slot-foot"><span>${esc(footItems.join(' · '))}</span>${actionBtn}</div>
    </div>
  </div>`;
}

function renderChatUtama(force = false) {
  if (!state.chatUtamaOpen) { renderChatUtama._sig = ''; return; }
  $('cu-today-total').textContent = `API hari ini ${fmtCostUsd(state.todayApiCostUsd || 0)} · ${fmtTokens(state.todayApiTokens || 0)} tok`;
  updateCuPrismBar();

  const recipients = new Set(state.chatUtama.recipients);
  const recipSig = JSON.stringify([state.settings.themeId,
    state.accounts.map((a) => [a.id, a.name, a.kind, a.avatar.length]),
    [...recipients].sort()]);
  if (recipSig !== renderChatUtama._recipSig) {
    renderChatUtama._recipSig = recipSig;
    $('cu-recipients').innerHTML = state.accounts.map((a) => `
    <label class="cu-chip ${recipients.has(a.id) ? 'on' : ''}">
      <input type="checkbox" class="cu-recipient" value="${a.id}" ${recipients.has(a.id) ? 'checked' : ''} />
      ${avatarHtml(a.name, a.avatar)}
      ${esc(a.name)}
      <span class="kind-tag ${a.kind === 'api' ? 'api' : 'web'}">${a.kind === 'api' ? 'API' : 'WEB'}</span>
      ${recipients.has(a.id) ? `<span class="cu-chip-check">${iconSvg('check')}</span>` : ''}
    </label>`).join('') || '<span class="cu-none">Belum ada akun</span>';
  }

  const sig = force ? String(Math.random()) : JSON.stringify([
    state.settings.themeId, state.profile.name,
    state.accounts.map((a) => [a.id, a.avatar.length, a.model || '']),
    state.chatUtama.transcript.map((m) => [
      m.id,
      Array.isArray(m.slots) ? m.slots.map((s) => [s.slotId, s.status, s.stage, (s.text || '').length, s.elapsed, s.costUsd, s.error]) : null,
    ]),
  ]);
  if (sig === renderChatUtama._sig) return;
  renderChatUtama._sig = sig;

  const box = $('cu-transcript');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 180;
  if (state.chatUtama.transcript.length === 0) {
    box.innerHTML = `<div class="cu-empty">
      <div class="cu-empty-icon">${iconSvg('chat')}</div>
      <p><strong>Chat Utama lintas provider</strong> — ketik <code>@nama</code> untuk mention Akun Web & Akun API sekaligus.</p>
      <p class="cu-empty-note">Slot balasan dikunci sesuai urutan mention dan tidak berpindah posisi. API streaming dengan biaya per token; Web menampilkan tahapan jujur + timer.</p>
    </div>`;
    return;
  }

  box.innerHTML = state.chatUtama.transcript.map((m) => {
    const isNew = m.id && !cuSeenIds.has(m.id);
    if (m.id) cuSeenIds.add(m.id);
    const enter = isNew ? ' cu-enter' : '';

    if (m.from === 'me') {
      const userBubble = `<div class="cu-msg me${enter}">
        <div class="cu-bubble">${esc(m.text).replace(/\n/g, '<br/>')}</div>
        <div class="cu-meta">${esc(m.name)} · ${fmtTime(m.ts)}${m.to && m.to.length ? ` · ke ${esc(m.to.join(', '))}` : ''}</div>
      </div>`;
      if (!Array.isArray(m.slots) || !m.slots.length) return userBubble;

      const slotsHtml = m.slots.map((s) => renderSlotHtml(m, s)).join('');
      const doneCount = m.slots.filter((s) => s.status !== 'running').length;
      const runCount = m.slots.length - doneCount;
      const summaryText = runCount > 0
        ? `${doneCount} dari ${m.slots.length} selesai · ${runCount} masih jalan`
        : `${m.slots.length} dari ${m.slots.length} selesai`;
      return `<div class="cu-turn" data-turn-id="${m.id}">
        ${userBubble}
        <div class="cu-slots">${slotsHtml}</div>
        <div class="cu-turn-summary">${summaryText}</div>
      </div>`;
    }

    // Kompatibilitas transkrip lama (v0.3.x)
    const account = state.accounts.find((a) => a.id === m.from);
    return `<div class="cu-msg them ${m.system ? 'system' : ''}${enter}">
      ${avatarHtml(m.name, account ? account.avatar : '')}
      <div class="cu-them-body">
        <div class="cu-name">${esc(m.name)} <span class="cu-time">${fmtTime(m.ts)}</span></div>
        <div class="cu-bubble">${renderMarkdown(m.text)}</div>
      </div>
    </div>`;
  }).join('');

  if (nearBottom) box.scrollTop = box.scrollHeight;
}

$('cu-transcript').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-slot-act]');
  if (!btn) return;
  const { slotAct, turnId, slotId } = btn.dataset;
  if (slotAct === 'stop') {
    await window.hae.chatUtamaStopSlot(turnId, slotId);
  } else if (slotAct === 'retry') {
    await window.hae.chatUtamaRetrySlot(turnId, slotId);
  }
});

// v0.4.3: update slot yang datang SEBELUM state turn-nya TIDAK BOLEH hilang
// diam-diam. Dulu kedua `return` di bawah membuang update begitu saja —
// kalau turn/slot belum ada di state lokal renderer (state push telat /
// ter-dedupe / renderer baru ganti state), slot itu tidak pernah muncul di
// Chat Utama, persis gejala laporan 12 Des 23:10 WIB (slot akun yang cuma
// dicentang sendirian tidak tampil). Sekarang: tarik state segar sekali
// (turn + slot sudah ada di main) lalu render ulang. Guard Set mencegah
// banjir getState kalau banyak update datang beruntun untuk slot yang sama.
const cuSlotRecovery = new Set(); // "turnId:slotId" yang sedang dipulihkan
window.hae.onChatUtamaSlot(({ turnId, slot }) => {
  const turn = state.chatUtama.transcript.find((m) => m.id === turnId);
  const idx = turn && Array.isArray(turn.slots)
    ? turn.slots.findIndex((s) => s.slotId === slot.slotId)
    : -1;
  if (!turn || idx === -1) {
    const key = `${turnId}:${slot && slot.slotId}`;
    if (!cuSlotRecovery.has(key)) {
      cuSlotRecovery.add(key);
      window.hae.getState().then((s) => {
        cuSlotRecovery.delete(key);
        if (s) { state = s; render(); }
      }).catch(() => { cuSlotRecovery.delete(key); });
    }
    return;
  }
  const prevStatus = turn.slots[idx] && turn.slots[idx].status;
  turn.slots[idx] = slot;

  // A5 (Prism files-changed): slot selesai dengan file terlampir -> catat
  // ke bond companion (sebelumnya entri codex ini terkunci 'segera').
  // Hanya sekali saat transisi ke done, bukan tiap update done berulang.
  if (prevStatus !== 'done' && slot.status === 'done' && Array.isArray(slot.files) && slot.files.length
    && window.HAE_PIXEL_COMPANION) {
    window.HAE_PIXEL_COMPANION.recordForSlot('cu', 'files_changed');
  }

  // Update targeted node DOM bila ada supaya streaming halus tanpa kedip
  const existing = document.querySelector(`[data-slot-node="${slot.slotId}"]`);
  if (existing && state.chatUtamaOpen) {
    const box = $('cu-transcript');
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 180;
    const temp = document.createElement('div');
    temp.innerHTML = renderSlotHtml(turn, slot);
    existing.replaceWith(temp.firstElementChild);
    const turnNode = document.querySelector(`[data-turn-id="${turnId}"] .cu-turn-summary`);
    if (turnNode) {
      const doneCount = turn.slots.filter((s) => s.status !== 'running').length;
      const runCount = turn.slots.length - doneCount;
      turnNode.textContent = runCount > 0
        ? `${doneCount} dari ${turn.slots.length} selesai · ${runCount} masih jalan`
        : `${turn.slots.length} dari ${turn.slots.length} selesai`;
    }
    if (nearBottom) box.scrollTop = box.scrollHeight;
  } else {
    renderChatUtama(true);
  }
});

$('cu-recipients').addEventListener('change', async () => {
  const ids = [...document.querySelectorAll('.cu-recipient:checked')].map((c) => c.value);
  await window.hae.chatUtamaRecipients(ids);
  updateCuEstimate();
});

// Autocomplete @mention akun + @file (khusus Akun API ber-folder proyek)
$('cu-input').addEventListener('input', async () => {
  updateCuEstimate();
  const val = $('cu-input').value;
  companionTypingHook('cu', val);
  const popup = $('cu-mention-popup');
  const m = val.match(/@([\w .\-/]*)$/);
  if (!m) { popup.classList.add('hidden'); return; }
  const q = m[1].toLowerCase().trim();
  const accHits = state.accounts.filter((a) => a.name.toLowerCase().includes(q));

  // Cek apakah ada Akun API dengan folder proyek di target (atau di daftar)
  const { targets } = resolveCuTargets(val);
  const apiWithDir = targets.find((a) => a.kind === 'api' && a.projectDir)
    || state.accounts.find((a) => a.kind === 'api' && a.projectDir);

  let fileHits = [];
  if (apiWithDir && !q.includes(' ')) {
    const seq = ++mentionFetchSeq;
    fileHits = await window.hae.listProjectFiles(apiWithDir.id, q);
    if (seq !== mentionFetchSeq) return;
  }

  let html = '';
  if (accHits.length) {
    html += '<div class="mention-sec">Akun</div>' + accHits.map((a) => {
      const qi = getQuotaInfo(a);
      return `<button type="button" class="mention-opt" data-cu-pick="@${esc(a.name)}">
        <span class="kind-tag ${a.kind === 'api' ? 'api' : 'web'}">${a.kind === 'api' ? 'API' : 'WEB'}</span>
        <span>${esc(a.name)}</span>
        <span class="mention-opt-right">${esc(qi.hero)}</span>
      </button>`;
    }).join('');
  }
  if (fileHits.length) {
    html += `<div class="mention-sec">File proyek (${esc(apiWithDir.name)} · khusus API)</div>` +
      fileHits.slice(0, 10).map((f) => `<button type="button" class="mention-opt" data-cu-pick="@${esc(f)}">${uiIconSvg('file', 'ico-muted')} ${esc(f)}</button>`).join('');
  }
  if (!html) {
    html = '<div class="mention-note">Tidak ada akun atau file yang cocok.</div>';
  }
  if (!apiWithDir) {
    html += '<div class="mention-note">Akun Web tidak mendukung @mention file (lampirkan manual di halaman webnya).</div>';
  }
  popup.innerHTML = html;
  popup.classList.remove('hidden');
});

$('cu-mention-popup').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-cu-pick]');
  if (!btn) return;
  const pick = btn.dataset.cuPick;
  $('cu-input').value = $('cu-input').value.replace(/@([\w .\-/]*)$/, `${pick} `);
  $('cu-mention-popup').classList.add('hidden');
  $('cu-input').focus();
  updateCuEstimate();
});

async function sendChatUtama() {
  const message = $('cu-input').value.trim();
  if (!message) { toast('Tulis pesannya dulu ya'); return; }
  const { targets } = resolveCuTargets(message);
  if (targets.length === 0) {
    toast('Centang minimal satu akun atau ketik @nama akun di pesan');
    return;
  }
  $('cu-input').value = '';
  $('cu-mention-popup').classList.add('hidden');
  $('cu-estimate').textContent = '';

  const sendBtn = $('btn-cu-send');
  sendBtn.classList.remove('launch');
  void sendBtn.offsetWidth;
  sendBtn.classList.add('launch');
  setTimeout(() => sendBtn.classList.remove('launch'), 650);

  await window.hae.chatUtamaSend(targets.map((a) => a.id), message);
  if (window.HAE_PIXEL_COMPANION) window.HAE_PIXEL_COMPANION.recordForSlot('cu', 'send_salute');
}
$('btn-cu-send').addEventListener('click', sendChatUtama);
$('cu-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatUtama(); }
});
$('btn-cu-erase').addEventListener('click', () => {
  $('cu-input').value = '';
  $('cu-mention-popup').classList.add('hidden');
  $('cu-estimate').textContent = '';
  $('cu-input').focus();
});
$('btn-cu-clear').addEventListener('click', async () => {
  await window.hae.chatUtamaClear();
  toast('Riwayat Chat Utama dibersihkan');
});

/* ---------- keyboard shortcuts ---------- */
document.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod) return;
  const key = e.key.toLowerCase();
  if (key === 'n') { e.preventDefault(); openAccountModal(null); }
  else if (key === 'b') { e.preventDefault(); openBroadcast(); }
  else if (/^[1-9]$/.test(key)) {
    const account = state.accounts[Number(key) - 1];
    if (account) { e.preventDefault(); activate(account.id); }
  }
});

/* ---------- Dashboard Kuota, Monitor 7 Hari, Auto Approve & Orca ---------- */
$('nav-dashboard').addEventListener('click', () => window.hae.setView('dashboard'));

document.querySelectorAll('[data-dash-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeDashTab = btn.dataset.dashTab;
    renderDashboard();
  });
});

$('btn-dash-refresh').addEventListener('click', async () => {
  const r = await window.hae.refreshAllQuotas();
  if (r && typeof r.found === 'number') {
    toast(r.found > 0
      ? `Kuota ${r.found}/${r.refreshed} akun web terbaca ✓${r.found < r.refreshed ? ' — sisanya cek menu Usage di web sekali' : ''}`
      : 'Kuota belum terbaca di halaman web — buka slot akun sekali lalu segarkan lagi');
  } else {
    toast('Data kuota & monitor disegarkan');
  }
});

function renderDashboard() {
  document.querySelectorAll('[data-dash-tab]').forEach((b) =>
    b.classList.toggle('on', b.dataset.dashTab === activeDashTab));
  for (const tab of ['quotas', 'monitor', 'approve', 'orca']) {
    $(`dash-pane-${tab}`).classList.toggle('hidden', activeDashTab !== tab);
  }
  if (activeDashTab === 'quotas') renderDashQuotas();
  else if (activeDashTab === 'monitor') renderDashMonitor();
  else if (activeDashTab === 'approve') renderDashApprove();
  else if (activeDashTab === 'orca') renderDashOrca();
}

function renderDashQuotas() {
  const grid = $('dash-quota-grid');
  if (!state.accounts.length) {
    grid.innerHTML = '<div class="dash-empty">Belum ada akun. Tambah Akun Web atau Akun API untuk melihat kuota di sini.</div>';
    return;
  }
  grid.innerHTML = state.accounts.map((a) => {
    const qi = getQuotaInfo(a);
    const ws = getWorkStatus(a);
    const bar5 = typeof qi.fiveHourPct === 'number' ? qi.fiveHourPct : 0;
    const barW = typeof qi.weeklyPct === 'number' ? qi.weeklyPct : 0;
    const healthCls = String(qi.health || 'unknown').toLowerCase();
    const isApi = a.kind === 'api';
    const isStatusOnly = qi.state === 'status-only';

    let bodyHtml = '';
    if (isStatusOnly) {
      bodyHtml = `<p class="dq-note">Gemini Web hanya menampilkan status kerja (<strong>${esc(ws.label)}</strong>). Kuota tidak disediakan situsnya.</p>`;
    } else if (qi.state === 'unknown') {
      bodyHtml = `<div class="dq-unknown">
        <span class="dq-big mono">?</span>
        <span class="dq-note">Kuota belum terbaca dari halaman slot. Buka halaman akun atau cek ulang saat sudah login.</span>
      </div>
      ${quotaDiagLine(a.quotaDiag)}`;
    } else {
      const extraBar = typeof qi.extraUsedPercent === 'number' ? qi.extraUsedPercent : 0;
      const extraRowHtml = qi.additionalTokensText
        ? `<div class="dq-bar-row dq-extra-row">
            <div class="dq-bar-head">
              <span>Token tambahan</span>
              <span class="mono">${esc(qi.additionalTokensText)}</span>
            </div>
            <div class="dq-track"><div class="dq-fill ${extraBar >= 90 ? 'crit' : extraBar >= 75 ? 'warn' : ''}" style="width:${extraBar}%"></div></div>
          </div>`
        : '';
      bodyHtml = `
        <div class="dq-bars">
          <div class="dq-bar-row">
            <div class="dq-bar-head">
              <span>${isApi ? 'Jendela 5-jam (est.)' : 'Jendela 5-jam'}</span>
              <span class="mono"><strong>${bar5}%</strong> · Reset ${esc(qi.fiveHourReset || '?')}</span>
            </div>
            <div class="dq-track"><div class="dq-fill ${bar5 >= 90 ? 'crit' : bar5 >= 75 ? 'warn' : ''}" style="width:${bar5}%"></div></div>
          </div>
          <div class="dq-bar-row">
            <div class="dq-bar-head">
              <span>${isApi ? 'Mingguan (est.)' : 'Mingguan'}</span>
              <span class="mono"><strong>${barW}%</strong> · Reset ${esc(qi.weeklyReset || '?')}</span>
            </div>
            <div class="dq-track"><div class="dq-fill ${barW >= 90 ? 'crit' : barW >= 75 ? 'warn' : ''}" style="width:${barW}%"></div></div>
          </div>
          ${extraRowHtml}
        </div>
        ${isApi
          ? `<div class="dq-api-stats mono">Hari ini: ${fmtCostUsd(qi.cost || 0)} (${fmtTokens(qi.toks || 0)} tok)<br>Total: ${fmtCostUsd(qi.totalCost || 0)} (${fmtTokens(qi.totalToks || 0)} tok)</div>`
          : `<div class="dq-api-stats">${qi.state === 'stale' ? `${uiIconSvg('warn', 'ico-warn')} Data basi · terakhir ${esc(qi.age)}` : `Terbaca ${esc(qi.age || 'baru saja')}`}</div>`}`;
    }

    return `<div class="dq-card">
      <div class="dq-head">
        ${accountTileHtml(a)}
        <div class="dq-title-wrap">
          <div class="dq-name">${esc(a.name)} <span class="kind-tag ${isApi ? 'api' : 'web'}">${isApi ? 'API' : 'WEB'}</span></div>
          <div class="dq-sub">${esc(isApi ? (a.model || '-') : (WEB_PROV_META[a.provider] ? WEB_PROV_META[a.provider].label : a.provider))} · ${esc(ws.label)}</div>
        </div>
        <span class="health-pill ${healthCls}">${esc(qi.health)}</span>
      </div>
      ${bodyHtml}
      <div class="dq-actions">
        <button type="button" class="btn btn-ghost btn-xs" data-dq-open="${a.id}">Buka</button>
        ${!isApi && !a.loaded ? `<button type="button" class="btn btn-primary btn-xs btn-with-icon" data-dq-wake="${a.id}">${uiIconSvg('sun')}<span>Bangunkan</span></button>` : ''}
        ${!isApi && a.loaded ? `<button type="button" class="btn btn-ghost btn-xs btn-with-icon" data-dq-refresh="${a.id}">${uiIconSvg('refresh')}<span>Cek ulang</span></button>` : ''}
      </div>
    </div>`;
  }).join('');
}

$('dash-quota-grid').addEventListener('click', async (e) => {
  const openBtn = e.target.closest('[data-dq-open]');
  if (openBtn) { await activate(openBtn.dataset.dqOpen); return; }
  const wakeBtn = e.target.closest('[data-dq-wake]');
  if (wakeBtn) { await window.hae.wakeAccount(wakeBtn.dataset.dqWake); toast('Slot dibangunkan ✓'); return; }
  const refBtn = e.target.closest('[data-dq-refresh]');
  if (refBtn) {
    const r = await window.hae.refreshWebQuota(refBtn.dataset.dqRefresh);
    toast(r && r.ok && typeof r.pct === 'number' ? `Kuota terbaca: ${r.pct}% ✓` : (r && r.note) || 'Kuota dicek ulang');
  }
});

// Monitor token ala referensi (v0.4.4, 13 Des 06:18 WIB) — tiru halaman
// Monitor Muse Switcher: ringkasan + rata-rata, tombol "Cek token semua",
// per akun: nama + foto, sisa token, tanggal reset, dicek jam, bar Gratis
// + bar Tambahan terpisah, tombol Cek per akun. Data dari subscription.usage
// (percentUsed + topupBalance + resetsAt) via getQuotaInfo.
function fmtCheckedAt(ts) {
  if (!ts) return 'belum dicek';
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function monitorResetLabel(qi) {
  const w = String(qi.weeklyReset || '').replace(/^Reset\s+/i, '').trim();
  if (w && w !== '?' && w !== '—') return `Batas mingguan diatur ulang pada ${w}`;
  const f = String(qi.fiveHourReset || '').replace(/^Reset\s+/i, '').trim();
  if (f && f !== '?' && f !== '—') return `Reset 5-jam ${f}`;
  return 'reset ?';
}
function monitorSisaText(a, qi) {
  if (a.kind === 'api') return `Pemakaian hari ini ${fmtTokens(qi.toks || 0)} tok · ${fmtCostUsd(qi.cost || 0)}`;
  if (typeof qi.topupBalance === 'number') return `Sisa ${fmtTokens(qi.topupBalance)} token tambahan`;
  if (typeof qi.weeklyPct === 'number') return `Sisa ${100 - qi.weeklyPct}% paket gratis`;
  return 'Sisa ?';
}

function renderDashMonitor() {
  const mon = state.monitor || {};
  $('dash-kpi-grid').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-head-row">
        <div class="kpi-label">Sesi Minggu Ini</div>
        <span class="kpi-icon-badge">${uiIconSvg('activity')}</span>
      </div>
      <div class="kpi-val mono">${mon.sessionsThisWeek || 0}</div>
      <div class="kpi-sub">Total sesi: ${mon.totalSessions || 0}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-head-row">
        <div class="kpi-label">Login Siap</div>
        <span class="kpi-icon-badge">${uiIconSvg('userCheck')}</span>
      </div>
      <div class="kpi-val mono">${mon.loggedInCount || 0}/${mon.totalAccounts || state.accounts.length}</div>
      <div class="kpi-sub">${mon.totalAccounts ? 'Akun terautentikasi' : 'Belum ada akun'}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-head-row">
        <div class="kpi-label">Tab Hangat / Tidur</div>
        <span class="kpi-icon-badge">${uiIconSvg('layers')}</span>
      </div>
      <div class="kpi-val mono">${mon.warmTabs || 0} / ${mon.sleepingTabs || 0}</div>
      <div class="kpi-sub">Slot tidur hemat RAM</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-head-row">
        <div class="kpi-label">Total Dibuka</div>
        <span class="kpi-icon-badge">${uiIconSvg('bolt')}</span>
      </div>
      <div class="kpi-val mono">${mon.totalOpened || 0}</div>
      <div class="kpi-sub">${mon.totalMessages || 0} pesan tercatat</div>
    </div>`;

  drawSevenDayChart(mon.series7 || []);

  const listEl = $('dash-account-monitor-list');
  if (!state.accounts.length) {
    listEl.innerHTML = '<div class="dash-empty">Belum ada akun untuk dimonitor.</div>';
    return;
  }
  // Ringkasan token ala referensi: total akun + rata-rata gratis/tambahan.
  const infos = state.accounts.map((a) => ({ a, qi: getQuotaInfo(a) }));
  const knownWeb = infos.filter(({ a, qi }) => a.kind === 'web'
    && (qi.state === 'known' || qi.state === 'stale') && typeof qi.weeklyPct === 'number');
  const avgFree = knownWeb.length
    ? Math.round(knownWeb.reduce((s, { qi }) => s + qi.weeklyPct, 0) / knownWeb.length) : null;
  const withTop = knownWeb.filter(({ qi }) => typeof qi.extraUsedPercent === 'number');
  const avgTop = withTop.length
    ? Math.round(withTop.reduce((s, { qi }) => s + qi.extraUsedPercent, 0) / withTop.length) : null;
  const summaryText = knownWeb.length
    ? `${state.accounts.length} akun terdaftar, Rata-rata gratis terpakai ${avgFree}% dari ${knownWeb.length} akun${avgTop !== null ? ` • tambahan ${avgTop}%` : ''}`
    : `${state.accounts.length} akun terdaftar — kuota web belum terbaca, tekan "Cek token semua"`;
  listEl.innerHTML = `
    <div class="mon-token-summary">
      <div class="mon-token-summary-text">${esc(summaryText)}</div>
      <button type="button" class="btn btn-primary btn-xs btn-with-icon" data-mon-check-all>${uiIconSvg('refresh')}<span>Cek token semua</span></button>
    </div>
    ${infos.map(({ a, qi }) => {
    const ws = getWorkStatus(a);
    const statCls = ws.code === 'working' ? 'st-work' : ws.code === 'hibernated' ? 'st-sleep' : 'st-idle';
    const isApi = a.kind === 'api';
    const isStatusOnly = qi.state === 'status-only';
    const freePct = typeof qi.weeklyPct === 'number' ? qi.weeklyPct
      : (typeof qi.fiveHourPct === 'number' ? qi.fiveHourPct : null);
    const topPct = typeof qi.extraUsedPercent === 'number' ? qi.extraUsedPercent : null;
    const barCls = (p) => (p >= 90 ? 'crit' : p >= 75 ? 'warn' : '');
    let barsHtml = '';
    if (isStatusOnly) {
      barsHtml = '<div class="mon-token-note">Hanya status kerja — situsnya tidak menyediakan kuota.</div>';
    } else if (qi.state === 'unknown') {
      barsHtml = `<div class="mon-token-note">Kuota belum terbaca — tekan Cek untuk membaca dari slot.</div>${quotaDiagLine(a.quotaDiag)}`;
    } else {
      barsHtml = `<div class="mon-token-bars">
          <div class="mon-bar-row"><span class="mon-bar-label">Gratis</span><div class="dq-track"><div class="dq-fill ${freePct === null ? '' : barCls(freePct)}" style="width:${freePct === null ? 0 : freePct}%"></div></div><span class="mono mon-bar-val">${freePct === null ? '?' : freePct + '%'}</span></div>
          <div class="mon-bar-row"><span class="mon-bar-label">Tambahan</span><div class="dq-track"><div class="dq-fill ${topPct === null ? '' : barCls(topPct)}" style="width:${topPct === null ? 0 : topPct}%"></div></div><span class="mono mon-bar-val">${topPct === null ? '—' : topPct + '%'}</span></div>
          ${qi.additionalTokensText ? `<div class="mon-token-extra">${esc(qi.additionalTokensText)}</div>` : ''}
        </div>`;
    }
    return `<div class="mon-row">
      ${accountTileHtml(a)}
      <div class="mon-meta">
        <div class="mon-name">
          ${esc(a.name)}
          <span class="kind-tag ${isApi ? 'api' : 'web'}">${isApi ? 'API' : 'WEB'}</span>
          <span class="mon-status ${statCls}">${esc(ws.shortLabel)}</span>
          ${a.needsYou ? `<span class="needs-you-badge" title="${esc(a.needsYouReason || '')}">Butuh kamu</span>` : ''}
        </div>
        <div class="mon-sub">Terakhir aktif: <strong>${esc(ws.lastActive)}</strong> · Kuota: <span class="mono">${esc(qi.hero)}</span> (${esc(qi.sub)})</div>
        ${isStatusOnly ? '' : `<div class="mon-token-line">${esc(monitorSisaText(a, qi))} • ${esc(monitorResetLabel(qi))} • dicek ${esc(fmtCheckedAt(qi.seenAt))}</div>`}
        ${barsHtml}
      </div>
      <div class="mon-actions">
        ${!isApi ? `<button type="button" class="btn btn-primary btn-xs btn-with-icon" data-mon-check="${a.id}">${uiIconSvg('refresh')}<span>Cek</span></button>` : ''}
        ${a.needsYou ? `<button type="button" class="btn btn-accent btn-xs btn-with-icon" data-mon-ack="${a.id}">${uiIconSvg('check')}<span>Selesai</span></button>` : ''}
        ${a.kind === 'web'
          ? (a.loaded
            ? `<button type="button" class="btn btn-ghost btn-xs btn-with-icon" data-mon-sleep="${a.id}">${uiIconSvg('moon')}<span>Tidurkan</span></button>`
            : `<button type="button" class="btn btn-primary btn-xs btn-with-icon" data-mon-wake="${a.id}">${uiIconSvg('sun')}<span>Bangunkan</span></button>`)
          : ''}
        <button type="button" class="btn btn-ghost btn-xs" data-mon-edit="${a.id}">Edit</button>
        <button type="button" class="btn btn-ghost btn-xs btn-with-icon" data-mon-reset="${a.id}">${uiIconSvg('refresh')}<span>Reset</span></button>
      </div>
    </div>`;
    }).join('')}`;
}

$('dash-account-monitor-list').addEventListener('click', async (e) => {
  const checkAll = e.target.closest('[data-mon-check-all]');
  if (checkAll) {
    checkAll.disabled = true;
    const r = await window.hae.refreshAllQuotas();
    checkAll.disabled = false;
    toast(r && r.ok ? 'Semua kuota dicek ulang ✓' : (r && r.note) || 'Pengecekan semua kuota selesai');
    return;
  }
  const chk = e.target.closest('[data-mon-check]');
  if (chk) {
    const r = await window.hae.refreshWebQuota(chk.dataset.monCheck);
    toast(r && r.ok && typeof r.pct === 'number' ? `Kuota terbaca: ${r.pct}% ✓` : (r && r.note) || 'Kuota dicek ulang');
    return;
  }
  const ack = e.target.closest('[data-mon-ack]');
  if (ack) { await window.hae.ackNeedsYou(ack.dataset.monAck); toast('Status "Butuh kamu" diselesaikan ✓'); return; }
  const wake = e.target.closest('[data-mon-wake]');
  if (wake) { await window.hae.wakeAccount(wake.dataset.monWake); toast('Slot dibangunkan ✓'); return; }
  const slp = e.target.closest('[data-mon-sleep]');
  if (slp) { await window.hae.unloadAccount(slp.dataset.monSleep); toast('Slot ditidurkan (hemat RAM)'); return; }
  const ed = e.target.closest('[data-mon-edit]');
  if (ed) {
    const acc = state.accounts.find((a) => a.id === ed.dataset.monEdit);
    if (acc) openAccountModal(acc);
    return;
  }
  const rst = e.target.closest('[data-mon-reset]');
  if (rst) {
    const r = await window.hae.resetAccount(rst.dataset.monReset);
    if (r && r.ok) toast('Statistik & cache kuota akun direset ✓');
  }
});

function drawSevenDayChart(series) {
  const canvas = $('monitor-chart-7d');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(320, canvas.parentElement ? canvas.parentElement.clientWidth - 8 : 660);
  const cssH = 185;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cs = getComputedStyle(document.body);
  const accent = cs.getPropertyValue('--accent').trim() || '#7c5cff';
  const accent2 = cs.getPropertyValue('--accent-2').trim() || '#3b82f6';
  const textCol = cs.getPropertyValue('--text').trim() || '#eef0f6';
  const mutedCol = cs.getPropertyValue('--muted').trim() || '#9aa3b2';
  const borderCol = cs.getPropertyValue('--border').trim() || 'rgba(255,255,255,0.12)';

  ctx.clearRect(0, 0, cssW, cssH);
  const data = series.length === 7 ? series : Array.from({ length: 7 }, (_, i) => ({
    label: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][i], total: 0, messages: 0, sessions: 0,
  }));
  const maxVal = Math.max(4, ...data.map((d) => d.total || 0));
  const padL = 34, padR = 16, padT = 22, padB = 30;
  const plotW = cssW - padL - padR;
  const plotH = cssH - padT - padB;

  // Gridlines horizontal
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1;
  ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = mutedCol;
  ctx.textAlign = 'right';
  for (let i = 0; i <= 3; i++) {
    const y = padT + plotH - (plotH * i) / 3;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(cssW - padR, y);
    ctx.stroke();
    ctx.fillText(String(Math.round((maxVal * i) / 3)), padL - 6, y + 4);
  }

  const slotW = plotW / data.length;
  const barW = Math.min(44, Math.max(18, slotW * 0.52));

  data.forEach((d, idx) => {
    const val = d.total || 0;
    const h = val > 0 ? Math.max(6, (val / maxVal) * plotH) : 3;
    const x = padL + idx * slotW + (slotW - barW) / 2;
    const y = padT + plotH - h;

    const grad = ctx.createLinearGradient(x, y, x, padT + plotH);
    grad.addColorStop(0, accent);
    grad.addColorStop(1, accent2);
    ctx.fillStyle = val > 0 ? grad : borderCol;

    const r = Math.min(6, barW / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + barW - r, y);
    ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
    ctx.lineTo(x + barW, padT + plotH);
    ctx.lineTo(x, padT + plotH);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();

    // Nilai di atas bar
    if (val > 0) {
      ctx.fillStyle = textCol;
      ctx.textAlign = 'center';
      ctx.font = 'bold 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(String(val), x + barW / 2, y - 5);
    }

    // Label hari
    ctx.fillStyle = idx === data.length - 1 ? textCol : mutedCol;
    ctx.textAlign = 'center';
    ctx.font = idx === data.length - 1 ? 'bold 11px sans-serif' : '11px sans-serif';
    ctx.fillText(d.label || '', x + barW / 2, cssH - 10);
  });

  const sumWeek = data.reduce((s, d) => s + (d.total || 0), 0);
  $('dash-chart-meta').textContent = `Total 7 hari: ${sumWeek} aktivitas`;
}

function renderDashApprove() {
  const aa = (state.settings && state.settings.autoApprove) || {};
  $('aa-upload-link').checked = !!aa.uploadLink;
  $('aa-drive-storage').checked = !!aa.driveStorage;
  $('aa-send-message').checked = !!aa.sendMessage;
}
for (const [id, key] of [
  ['aa-upload-link', 'uploadLink'],
  ['aa-drive-storage', 'driveStorage'],
  ['aa-send-message', 'sendMessage'],
]) {
  $(id).addEventListener('change', async (e) => {
    const cur = (state.settings && state.settings.autoApprove) || {};
    await window.hae.setSettings({ autoApprove: { ...cur, [key]: e.target.checked } });
    toast(`Auto Approve diperbarui ✓`);
  });
}

function renderDashOrca() {
  const pList = $('dash-persona-list');
  if (!state.accounts.length) {
    pList.innerHTML = '<div class="dash-empty">Belum ada akun. Tambah akun dulu untuk mengatur persona Bot.</div>';
  } else {
    pList.innerHTML = state.accounts.map((a) => {
      const p = a.persona || {};
      const botName = p.botName || a.name;
      return `<div class="persona-card">
        <div class="persona-head">
          ${accountTileHtml(a)}
          <div class="persona-meta">
            <div class="persona-name">${esc(botName)} <span class="kind-tag ${a.kind === 'api' ? 'api' : 'web'}">${a.kind === 'api' ? 'API' : 'WEB'}</span>
              ${a.needsYou ? `<span class="needs-you-badge">Butuh kamu</span>` : ''}
            </div>
            <div class="persona-sub">${p.scheduleSummary ? `${uiIconSvg('clock', 'ico-muted')} ${esc(p.scheduleSummary)}` : 'Belum ada ringkasan jadwal'}</div>
          </div>
          <button type="button" class="btn btn-ghost btn-xs" data-edit-persona="${a.id}">Atur Persona</button>
        </div>
        <div class="persona-mem">${p.memory ? esc(p.memory) : '<span class="muted">Belum ada memori persona.</span>'}</div>
        ${a.needsYou ? `<div class="persona-alert"><span>${uiIconSvg('warn', 'ico-danger')} ${esc(a.needsYouReason || 'Butuh perhatian kamu')}</span> <button type="button" class="link-btn" data-ack-persona="${a.id}">Tandai selesai</button></div>` : ''}
      </div>`;
    }).join('');
  }

  const aList = $('dash-automation-list');
  const autos = state.automations || [];
  if (!autos.length) {
    aList.innerHTML = '<div class="dash-empty">Belum ada scheduled automation. Klik “+ Tambah Automasi” untuk membuat tugas terjadwal yang terlihat &amp; aman.</div>';
    return;
  }
  aList.innerHTML = autos.map((auto) => {
    const acc = state.accounts.find((a) => a.id === auto.accountId);
    const accName = acc ? acc.name : '(akun terhapus)';
    const nextTxt = auto.enabled && auto.nextRunAt ? `Berikutnya: ${fmtCountdown(auto.nextRunAt)}` : 'Nonaktif';
    const hist = (auto.runHistory || []).slice(-3).reverse();
    const histHtml = hist.length
      ? `<div class="auto-history">${hist.map((h) => `
          <div class="auto-hist-row">
            <span class="auto-hist-st ${esc(h.status)}">${h.status === 'ok' ? `${uiIconSvg('check', 'ico-ok')} Sukses` : h.status === 'blocked-sensitive' ? `${uiIconSvg('lock', 'ico-danger')} Diblokir sensitif` : h.status === 'needs-approval' ? `${uiIconSvg('hand', 'ico-warn')} Butuh manual` : `${uiIconSvg('x', 'ico-danger')} Gagal`}</span>
            <span class="auto-hist-msg">${esc(h.summary || '')}</span>
            <span class="auto-hist-ts mono">${fmtTime(h.ts)}</span>
          </div>`).join('')}</div>`
      : '<div class="auto-hist-empty">Belum pernah dijalankan.</div>';
    return `<div class="auto-card ${auto.enabled ? '' : 'off'}">
      <div class="auto-head">
        <label class="auto-toggle-wrap">
          <input type="checkbox" data-auto-toggle="${auto.id}" ${auto.enabled ? 'checked' : ''} />
          <strong>${esc(auto.name)}</strong>
        </label>
        <span class="kind-tag ${acc && acc.kind === 'api' ? 'api' : 'web'}">${esc(accName)}</span>
        <span class="auto-sched mono">${esc(fmtScheduleLabel(auto))} · ${esc(nextTxt)}</span>
        <div class="auto-btns">
          <button type="button" class="btn btn-primary btn-xs btn-with-icon" data-auto-run="${auto.id}">${uiIconSvg('play')}<span>Jalankan</span></button>
          <button type="button" class="btn btn-ghost btn-xs" data-auto-del="${auto.id}">Hapus</button>
        </div>
      </div>
      <div class="auto-prompt">${esc(auto.prompt)}</div>
      ${histHtml}
    </div>`;
  }).join('');
}

$('dash-persona-list').addEventListener('click', async (e) => {
  const ed = e.target.closest('[data-edit-persona]');
  if (ed) {
    const acc = state.accounts.find((a) => a.id === ed.dataset.editPersona);
    if (!acc) return;
    editingPersonaId = acc.id;
    const p = acc.persona || {};
    $('modal-persona-title').textContent = `Persona Bot — ${acc.name}`;
    $('field-persona-name').value = p.botName || acc.name;
    $('field-persona-memory').value = p.memory || '';
    $('field-persona-schedule').value = p.scheduleSummary || '';
    $('field-persona-needs').checked = !!p.needsYou;
    $('field-persona-reason').value = p.needsYouReason || '';
    openModal('modal-persona');
    return;
  }
  const ack = e.target.closest('[data-ack-persona]');
  if (ack) {
    await window.hae.ackNeedsYou(ack.dataset.ackPersona);
    toast('Status "Butuh kamu" diselesaikan ✓');
  }
});
$('btn-persona-cancel').addEventListener('click', () => closeModal('modal-persona'));
$('btn-persona-save').addEventListener('click', async () => {
  if (!editingPersonaId) return;
  await window.hae.setPersona({
    id: editingPersonaId,
    botName: $('field-persona-name').value.trim(),
    memory: $('field-persona-memory').value.trim(),
    scheduleSummary: $('field-persona-schedule').value.trim(),
    needsYou: $('field-persona-needs').checked,
    needsYouReason: $('field-persona-reason').value.trim(),
  });
  toast('Persona Bot disimpan ✓');
  await closeModal('modal-persona');
});

function updateAutoScheduleFields() {
  const tp = $('field-auto-type').value;
  $('wrap-auto-interval').classList.toggle('hidden', tp !== 'interval');
  $('wrap-auto-time').classList.toggle('hidden', tp === 'interval');
  $('wrap-auto-day').classList.toggle('hidden', tp !== 'weekly');
}
$('field-auto-type').addEventListener('change', updateAutoScheduleFields);
$('btn-add-automation').addEventListener('click', () => {
  if (!state.accounts.length) { toast('Tambah akun dulu sebelum membuat automasi'); return; }
  $('field-auto-account').innerHTML = state.accounts.map((a) =>
    `<option value="${a.id}">${esc(a.name)} (${a.kind === 'api' ? 'API' : 'WEB'})</option>`).join('');
  $('field-auto-name').value = '';
  $('field-auto-prompt').value = '';
  $('field-auto-type').value = 'interval';
  $('field-auto-interval').value = '60';
  $('field-auto-time').value = '09:00';
  $('field-auto-category').value = 'sendMessage';
  updateAutoScheduleFields();
  openModal('modal-automation');
});
$('btn-auto-cancel').addEventListener('click', () => closeModal('modal-automation'));
$('btn-auto-save').addEventListener('click', async () => {
  const r = await window.hae.addAutomation({
    accountId: $('field-auto-account').value,
    name: $('field-auto-name').value.trim() || 'Automasi terjadwal',
    prompt: $('field-auto-prompt').value.trim(),
    scheduleType: $('field-auto-type').value,
    intervalMin: Number($('field-auto-interval').value) || 60,
    timeOfDay: $('field-auto-time').value || '09:00',
    dayOfWeek: Number($('field-auto-day').value) || 1,
    category: $('field-auto-category').value,
    enabled: true,
  });
  if (!r || !r.ok) { toast((r && r.error) || 'Gagal menyimpan automasi'); return; }
  toast('Automasi terjadwal ditambahkan ✓');
  await closeModal('modal-automation');
});
$('dash-automation-list').addEventListener('change', async (e) => {
  const chk = e.target.closest('[data-auto-toggle]');
  if (!chk) return;
  await window.hae.toggleAutomation(chk.dataset.autoToggle, chk.checked);
  toast(chk.checked ? 'Automasi diaktifkan' : 'Automasi dimatikan');
});
$('dash-automation-list').addEventListener('click', async (e) => {
  const runBtn = e.target.closest('[data-auto-run]');
  if (runBtn) {
    runBtn.disabled = true;
    try {
      const r = await window.hae.runAutomationNow(runBtn.dataset.autoRun);
      toast(r && r.ok ? 'Automasi selesai ✓' : `Automasi: ${(r && r.summary) || 'gagal'}`);
    } finally {
      runBtn.disabled = false;
    }
    return;
  }
  const delBtn = e.target.closest('[data-auto-del]');
  if (delBtn) {
    await window.hae.removeAutomation(delBtn.dataset.autoDel);
    toast('Automasi dihapus');
  }
});

/* ---------- Orca: Hot-Swap Akun Modal ---------- */
function openHotSwapModal() {
  if (state.accounts.length < 2) { toast('Butuh minimal 2 akun untuk Hot-Swap'); return; }
  const curId = state.activeId;
  const others = state.accounts.filter((a) => a.id !== curId);
  $('field-hotswap-target').innerHTML = others.map((a) =>
    `<option value="${a.id}">${esc(a.name)} (${a.kind === 'api' ? `API · ${a.model}` : `WEB · ${a.provider}`})</option>`).join('');
  const curAcc = state.accounts.find((a) => a.id === curId);
  const draft = curAcc && curAcc.kind === 'api' ? $('api-input').value.trim() : '';
  const msgCount = curAcc && curAcc.kind === 'api' ? (apiChatsCache.get(curAcc.id) || []).length : state.chatUtama.transcript.length;
  $('hotswap-preview').innerHTML = `
    <div><strong>Sumber:</strong> ${esc(curAcc ? curAcc.name : 'Chat Utama')}</div>
    <div><strong>Konteks dibawa:</strong> hingga 6 pesan terakhir (dari ${msgCount} pesan)${draft ? ` + draf "${esc(draft.slice(0, 60))}"` : ''}</div>`;
  openModal('modal-hotswap');
}
$('btn-hotswap-cancel').addEventListener('click', () => closeModal('modal-hotswap'));
$('btn-hotswap-go').addEventListener('click', async () => {
  const toId = $('field-hotswap-target').value;
  if (!toId) return;
  const curAcc = state.accounts.find((a) => a.id === state.activeId);
  const draftText = curAcc && curAcc.kind === 'api' ? $('api-input').value : '';
  const attachedFiles = [...draftText.matchAll(/(?:^|\s)@([A-Za-z0-9._\-\/]+)/g)].map((m) => m[1]);
  const r = await window.hae.hotSwapAccount({
    fromAccountId: state.activeId,
    toAccountId: toId,
    draftText,
    attachedFiles,
  });
  if (r && r.ok) {
    if (curAcc && curAcc.kind === 'api') $('api-input').value = '';
    toast(`Hot-Swap ke ${r.handoff.toName} berhasil — konteks terbawa ✓`);
  }
  await closeModal('modal-hotswap');
});
$('api-hotswap-bar-btn').addEventListener('click', () => openHotSwapModal());

/* ---------- Obsidian Prism Chat Bar: Model Picker + Quota/Overview Popup ---------- */
function closePrismPopovers() {
  const mPop = $('prism-model-dropdown');
  const qPop = $('prism-quota-popup');
  const wasOpen = !mPop.classList.contains('hidden') || !qPop.classList.contains('hidden');
  mPop.classList.add('hidden');
  qPop.classList.add('hidden');
  if (wasOpen) window.hae.setOverlay(false);
}

function positionPrismPopover(popEl, anchorEl, widthPx) {
  const rect = anchorEl.getBoundingClientRect();
  const left = Math.min(window.innerWidth - widthPx - 12, Math.max(12, rect.left));
  const bottom = Math.max(12, window.innerHeight - rect.top + 8);
  popEl.style.left = `${left}px`;
  popEl.style.bottom = `${bottom}px`;
  popEl.style.top = 'auto';
}

const EFFORT_STEPS = ['off', 'low', 'medium', 'high'];
const EFFORT_LABELS = { off: 'Off (default)', low: 'Low', medium: 'Medium', high: 'High' };

async function openPrismModelDropdown(anchorEl, context) {
  closeQuotaPopover();
  const pop = $('prism-model-dropdown');
  if (!pop.classList.contains('hidden')) { closePrismPopovers(); return; }
  $('prism-quota-popup').classList.add('hidden');

  let account = null;
  if (context === 'api') {
    account = state.accounts.find((a) => a.id === state.activeId && a.kind === 'api');
  } else {
    const { targets } = resolveCuTargets($('cu-input').value);
    account = targets.find((a) => a.kind === 'api')
      || state.accounts.find((a) => a.kind === 'api')
      || targets[0]
      || state.accounts[0]
      || null;
  }
  prismActiveAccountId = account ? account.id : null;

  let html = '';
  if (!account) {
    html = '<div class="pp-sec">Belum ada akun</div><div class="pp-note">Tambah Akun API atau Akun Web dulu.</div>';
  } else if (account.kind !== 'api') {
    const p = WEB_PROV_META[account.provider] || WEB_PROV_META.muse;
    html = `
      <div class="pp-head"><span class="pp-head-title">${uiIconSvg('lock', 'ico-muted')}<span>${esc(account.name)}</span></span><span class="prism-badge tone-muted">Model Web</span></div>
      <div class="pp-note">Model untuk Akun Web (${esc(p.label)}) mengikuti login situs browser dan tidak bisa diganti dari chat bar.</div>
      <div class="pp-foot">
        <button type="button" class="btn btn-ghost btn-xs btn-block" data-pp-usage="1">View Usage &amp; Quotas ↗</button>
      </div>`;
  } else {
    const baseList = [account.model, ...(account.cachedModels || []), 'gpt-4o-mini', 'gpt-4o', 'o3-mini', 'claude-3-7-sonnet', 'gemini-2.5-pro', 'deepseek-reasoner']
      .filter((v, i, arr) => v && arr.indexOf(v) === i)
      .slice(0, 10);
    const curEff = account.reasoningEffort || 'off';
    const effIdx = Math.max(0, EFFORT_STEPS.indexOf(curEff));

    html = `
      <div class="pp-head"><span>Model · ${esc(account.name)}</span><span class="kind-tag api">API</span></div>
      <div class="pp-list">
        ${baseList.map((m) => {
          const b = getModelBadgeInfo(m, false);
          const active = m === account.model;
          return `<button type="button" class="pp-model-opt ${active ? 'on' : ''}" data-pp-model="${esc(m)}">
            <span class="pp-check">${active ? '✓' : ''}</span>
            <span class="mono pp-m-name">${esc(m)}</span>
            <span class="prism-badge tone-${b.tone}">${b.text}</span>
          </button>`;
        }).join('')}
      </div>
      <div class="pp-custom-row">
        <input id="pp-custom-model" class="mono" type="text" placeholder="Ketik nama model lain…" />
        <button type="button" id="pp-custom-apply" class="btn btn-primary btn-xs">Set</button>
      </div>
      <div class="pp-effort-box">
        <div class="pp-effort-head">
          <span>Reasoning Effort</span>
          <strong id="pp-effort-val">${EFFORT_LABELS[curEff]}</strong>
        </div>
        <input id="pp-effort-slider" type="range" min="0" max="3" step="1" value="${effIdx}" />
        <div class="pp-effort-ticks"><span>Off</span><span>Low</span><span>Med</span><span>High</span></div>
      </div>
      <div class="pp-foot">
        <button type="button" class="btn btn-ghost btn-xs btn-block" data-pp-usage="1">View Usage &amp; Quotas ↗</button>
      </div>`;
  }

  pop.innerHTML = html;
  positionPrismPopover(pop, anchorEl, 310);
  await window.hae.setOverlay(true);
  pop.classList.remove('hidden');

  const slider = $('pp-effort-slider');
  if (slider && account) {
    slider.addEventListener('input', async () => {
      const eff = EFFORT_STEPS[Number(slider.value)] || 'off';
      $('pp-effort-val').textContent = EFFORT_LABELS[eff];
      await window.hae.setReasoningEffort(account.id, eff);
    });
  }
  const applyCustom = async () => {
    const inp = $('pp-custom-model');
    const val = inp && inp.value.trim();
    if (!val || !account) return;
    await window.hae.setApiModel(account.id, val);
    updateProviderLogo(state.chatUtamaOpen ? 'cu' : 'api', state.chatUtamaOpen ? 'cu-provider-logo' : 'api-provider-logo', { ...account, model: val }, !!account.sending, true);
    toast(`Model diganti ke ${val}`);
    closePrismPopovers();
  };
  const customBtn = $('pp-custom-apply');
  if (customBtn) customBtn.onclick = applyCustom;
  const customInp = $('pp-custom-model');
  if (customInp) customInp.onkeydown = (e) => { if (e.key === 'Enter') applyCustom(); };
}

$('prism-model-dropdown').addEventListener('click', async (e) => {
  const opt = e.target.closest('[data-pp-model]');
  if (opt && prismActiveAccountId) {
    const newModel = opt.dataset.ppModel;
    const targetAcc = state.accounts.find((a) => a.id === prismActiveAccountId);
    await window.hae.setApiModel(prismActiveAccountId, newModel);
    updateProviderLogo(state.chatUtamaOpen ? 'cu' : 'api', state.chatUtamaOpen ? 'cu-provider-logo' : 'api-provider-logo', targetAcc ? { ...targetAcc, model: newModel } : newModel, !!(targetAcc && targetAcc.sending), true);
    toast(`Model diganti ke ${newModel}`);
    closePrismPopovers();
    return;
  }
  const usageBtn = e.target.closest('[data-pp-usage]');
  if (usageBtn) {
    const anchor = state.chatUtamaOpen ? $('cu-quota-btn') : $('api-quota-btn');
    closePrismPopovers();
    openPrismQuotaPopup(anchor);
  }
});

async function openPrismQuotaPopup(anchorEl) {
  closeQuotaPopover();
  const pop = $('prism-quota-popup');
  if (!pop.classList.contains('hidden')) { closePrismPopovers(); return; }
  $('prism-model-dropdown').classList.add('hidden');

  renderPrismQuotaPopupBody();
  positionPrismPopover(pop, anchorEl, 360);
  await window.hae.setOverlay(true);
  pop.classList.remove('hidden');
}

function renderPrismQuotaPopupBody() {
  const pop = $('prism-quota-popup');
  const mon = state.monitor || {};
  const accs = state.accounts || [];

  const tabsHtml = `
    <div class="pq-tabs">
      <button type="button" class="pq-tab ${prismQuotaTab === 'quotas' ? 'on' : ''}" data-pq-tab="quotas">Quotas</button>
      <button type="button" class="pq-tab ${prismQuotaTab === 'overview' ? 'on' : ''}" data-pq-tab="overview">Overview</button>
      <button type="button" class="pq-close" data-pq-close="1" title="Tutup">×</button>
    </div>`;

  let bodyHtml = '';
  if (prismQuotaTab === 'quotas') {
    const rows = accs.length
      ? accs.map((a) => {
        const qi = getQuotaInfo(a);
        const healthCls = String(qi.health || 'unknown').toLowerCase();
        if (qi.state === 'status-only') {
          return `<div class="pq-pool">
            <div class="pq-pool-head"><strong>${esc(a.name)}</strong><span class="health-pill status">${esc(qi.hero)}</span></div>
            <div class="pq-pool-sub">Gemini Web — status saja (tanpa angka kuota)</div>
          </div>`;
        }
        if (qi.state === 'unknown') {
          return `<div class="pq-pool">
            <div class="pq-pool-head"><strong>${esc(a.name)}</strong><span class="health-pill unknown">?</span></div>
            <div class="pq-pool-sub">Kuota belum terbaca dari halaman slot.</div>
          </div>`;
        }
        const p5 = qi.fiveHourPct || 0;
        const pw = qi.weeklyPct || 0;
        const pExtra = typeof qi.extraUsedPercent === 'number' ? qi.extraUsedPercent : 0;
        const extraHtml = qi.additionalTokensText
          ? `<div class="pq-bar-row pq-extra-row">
              <span>Token tambahan</span><span class="mono">${esc(qi.additionalTokensText)}</span>
            </div>
            <div class="dq-track"><div class="dq-fill ${pExtra >= 90 ? 'crit' : pExtra >= 75 ? 'warn' : ''}" style="width:${pExtra}%"></div></div>`
          : '';
        return `<div class="pq-pool">
          <div class="pq-pool-head">
            <strong>${esc(a.name)}</strong>
            <span class="health-pill ${healthCls}">${esc(qi.health)}</span>
          </div>
          <div class="pq-bar-row">
            <span>5-Hour Window</span><span class="mono">${p5}% · Reset ${esc(qi.fiveHourReset || '?')}</span>
          </div>
          <div class="dq-track"><div class="dq-fill ${p5 >= 90 ? 'crit' : p5 >= 75 ? 'warn' : ''}" style="width:${p5}%"></div></div>
          <div class="pq-bar-row">
            <span>Weekly</span><span class="mono">${pw}% · Reset ${esc(qi.weeklyReset || '?')}</span>
          </div>
          <div class="dq-track"><div class="dq-fill ${pw >= 90 ? 'crit' : pw >= 75 ? 'warn' : ''}" style="width:${pw}%"></div></div>
          ${extraHtml}
          <div class="pq-pool-sub mono">${a.kind === 'api'
            ? `Hari ini ${fmtCostUsd(qi.cost || 0)} · ${fmtTokens(qi.toks || 0)} tok`
            : (qi.state === 'stale' ? `Data basi · ${esc(qi.age)}` : `Terbaca ${esc(qi.age || 'baru saja')}`)}</div>
        </div>`;
      }).join('')
      : '<div class="pp-note">Belum ada akun terdaftar.</div>';

    bodyHtml = `
      <div class="pq-list">${rows}</div>
      <div class="pq-foot">
        <button type="button" class="btn btn-ghost btn-xs btn-with-icon" data-pq-refresh="1">${uiIconSvg('refresh')}<span>Refresh telemetry</span></button>
        <button type="button" class="btn btn-primary btn-xs" data-pq-dash="1">Buka Dashboard</button>
      </div>`;
  } else {
    const heat = (mon.heatmap30 && mon.heatmap30.length)
      ? mon.heatmap30
      : Array.from({ length: 30 }, () => ({ dateKey: '', count: 0, level: 0 }));
    const webSummaryRows = accs
      .filter((a) => a.kind === 'web')
      .map((a) => {
        const qi = getQuotaInfo(a);
        if (qi.state !== 'known' && qi.state !== 'stale') return '';
        const parts = [`${qi.hero}`, `Reset ${qi.weeklyReset || '?'}`];
        if (qi.additionalTokensText) parts.push(qi.additionalTokensText);
        return `<div class="pq-ov-web-row"><span>${esc(a.name)}</span><span class="mono">${esc(parts.join(' · '))}</span></div>`;
      })
      .filter(Boolean)
      .join('');
    bodyHtml = `
      <div class="pq-ov-grid">
        <div class="pq-ov-stat"><span>Sessions</span><strong class="mono">${mon.totalSessions || 0}</strong></div>
        <div class="pq-ov-stat"><span>Messages</span><strong class="mono">${mon.totalMessages || 0}</strong></div>
        <div class="pq-ov-stat"><span>Total Tokens</span><strong class="mono">${fmtTokens(mon.totalTokens || 0)}</strong></div>
        <div class="pq-ov-stat"><span>Active Days</span><strong class="mono">${mon.activeDays || 0}</strong></div>
      </div>
      ${webSummaryRows ? `<div class="pq-ov-web">${webSummaryRows}</div>` : ''}
      <div class="pq-fav">Model favorit: <strong class="mono">${esc(mon.favoriteModel || '-')}</strong></div>
      <div class="pq-heat-label">Aktivitas 30 Hari</div>
      <div class="pq-heatmap">
        ${heat.map((c) => `<span class="hm-cell lv-${c.level || 0}" title="${esc(c.dateKey || '')}: ${c.count || 0} aktivitas"></span>`).join('')}
      </div>
      <div class="pq-fun">${esc(mon.novelComparison || 'Mulai ngobrol untuk lihat statistik tokenmu!')}</div>`;
  }

  pop.innerHTML = tabsHtml + bodyHtml;
}

$('prism-quota-popup').addEventListener('click', async (e) => {
  const tabBtn = e.target.closest('[data-pq-tab]');
  if (tabBtn) {
    prismQuotaTab = tabBtn.dataset.pqTab;
    renderPrismQuotaPopupBody();
    return;
  }
  if (e.target.closest('[data-pq-close]')) { closePrismPopovers(); return; }
  if (e.target.closest('[data-pq-refresh]')) {
    await window.hae.refreshAllQuotas();
    renderPrismQuotaPopupBody();
    toast('Telemetri kuota disegarkan ✓');
    return;
  }
  if (e.target.closest('[data-pq-dash]')) {
    closePrismPopovers();
    activeDashTab = 'quotas';
    await window.hae.setView('dashboard');
  }
});

$('api-model-btn').addEventListener('click', () => openPrismModelDropdown($('api-model-btn'), 'api'));
$('cu-model-btn').addEventListener('click', () => openPrismModelDropdown($('cu-model-btn'), 'cu'));
$('api-quota-btn').addEventListener('click', () => openPrismQuotaPopup($('api-quota-btn')));
$('cu-quota-btn').addEventListener('click', () => openPrismQuotaPopup($('cu-quota-btn')));

document.addEventListener('mousedown', (e) => {
  const mPop = $('prism-model-dropdown');
  const qPop = $('prism-quota-popup');
  if (!mPop.classList.contains('hidden') && !mPop.contains(e.target) && !e.target.closest('.prism-model-btn')) {
    closePrismPopovers();
  }
  if (!qPop.classList.contains('hidden') && !qPop.contains(e.target) && !e.target.closest('.prism-quota-btn')) {
    closePrismPopovers();
  }
});

/* ---------- init ---------- */
applyUiIcons();
if (window.HAE_PIXEL_COMPANION) window.HAE_PIXEL_COMPANION.init();
// Codex bond: naik level -> toast; Pengaturan terbuka -> refresh codex.
window.addEventListener('hae:companion-bond', (e) => {
  const d = (e && e.detail) || {};
  if (d.leveledUp && window.HAE_PIXEL_COMPANION) {
    const name = (window.HAE_PIXEL_COMPANION.SPECIES_NAMES || {})[d.speciesId || d.providerId] || (d.speciesId || d.providerId);
    const lv = (window.HAE_PIXEL_COMPANION.BOND_LEVELS || []).find((l) => l.lv === d.leveledUp);
    toast(`Companion ${name} naik ke Level ${d.leveledUp}${lv ? ` (${lv.title})` : ''}!`);
  }
  if ($('modal-settings') && !$('modal-settings').classList.contains('hidden')) renderCompanionCodex();
});
initLogoDrag('cu', 'cu-provider-logo');
initLogoDrag('api', 'api-provider-logo');
applyLogoOffset('cu', 'cu-provider-logo');
applyLogoOffset('api', 'api-provider-logo');
renderBottomLogoBar('cu', null, false);
renderBottomLogoBar('api', null, false);
if (window.HAE_THEME_ENGINE) {
  window.HAE_THEME_ENGINE.init({
    bgCanvas: $('bg-canvas'),
    edgeCanvases: [$('api-edge-canvas'), $('cu-edge-canvas')],
    onError: ({ themeId, error }) => {
      document.body.classList.remove('bg-fx-ready', 'has-bg-fx');
      const fb = TL ? TL.getThemeById(lastWorkingThemeId || 'neo') : { id: 'neo', name: 'Neo Brutal' };
      const msg = `Animasi tema "${themeId || ''}" bermasalah (${error}). Menggunakan tampilan aman tanpa blank.`;
      showThemeError(msg);
      toast(msg);
      if (themeId && themeId !== fb.id) {
        tryThemeId = null;
      }
    },
  });
}
window.hae.onState((s) => {
  state = s;
  for (const [wid, patch] of Object.entries(pendingWpPatches)) {
    if (patch && Object.keys(patch).length) applyLocalWallpaperPatch(wid, patch);
  }
  render();
});
window.hae.getState().then((s) => { state = s; render(); });

// v0.4.4: Dashboard realtime — label relatif ("Terakhir aktif: 6m lalu",
// "Terbaca 2m lalu") dihitung saat render; tanpa tick, label itu beku
// sampai ada state push baru (jawaban pertanyaan Hafiz 13 Des 05:50 WIB:
// "ini real time kah?"). Angka KPI/kuota/status sendiri sudah live via
// pushState (probe 5 detik + intercept subscription.usage + timer kuota
// 60 detik di main); tick 30 detik ini khusus membuat label relatif
// berdetak sendiri saat dashboard terbuka.
setInterval(() => { if (state.dashboardOpen) renderDashboard(); }, 30000);
