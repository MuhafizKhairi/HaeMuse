'use strict';
/*
 * HaeMuse v0.4.0 — Logika murni untuk:
 *  1) Dashboard Kuota per akun (5-jam / mingguan / basi / API dolar+token)
 *  2) Monitor Akun (ringkasan sesi, login x/y, tab hangat, grafik 7 hari, heatmap 30 hari)
 *  3) Auto Approve berkategori (pembayaran, hapus data, password, OTP SELALU manual)
 *  4) Chat Bar ala Obsidian Prism (badge model, accent Follow Model, reasoning effort, motion level)
 *  5) Fitur Orca (hibernation + session restore, Bots persona + "butuh kamu", hot-swap konteks,
 *     scheduled automations terlihat & aman)
 *
 * Tanpa dependensi Electron agar dapat diuji langsung lewat Node (scripts/test-quota.js).
 */

const {
  WEB_PROVIDERS,
  STALE_QUOTA_MS,
  todayKey,
  formatTokens,
  formatCostUsd,
  formatRelativeAge,
} = require('./api-logic');

const FIVE_HOUR_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

const REASONING_EFFORTS = ['off', 'low', 'medium', 'high'];
const MOTION_LEVELS = ['off', 'subtle', 'standard', 'ultra'];

// ---------- Auto Approve Berkategori (Keamanan Kritis) ----------
const AUTO_APPROVE_TOGGLEABLE = ['uploadLink', 'driveStorage', 'sendMessage'];
const AUTO_APPROVE_ALWAYS_MANUAL = ['payment', 'deleteData', 'password', 'otp'];

const SENSITIVE_PATTERNS = [
  {
    category: 'payment',
    label: 'Pembayaran / Transaksi',
    re: /\b(bayar|pembayaran|payment|checkout|transfer\s*(uang|dana|bank|saldo)?|kirim\s*uang|kartu\s*kredit|credit\s*card|debit\s*card|cvv|top\s*up|invoice\s*pay|qris|gopay|ovo|shopeepay|dana\s*pay|billing\s*charge|purchase|beli\s*sekarang)\b/i,
  },
  {
    category: 'deleteData',
    label: 'Hapus Data',
    re: /\b(hapus\s*(semua|data|akun|database|file|folder|permanen)|delete\s*(all|data|account|database|files?|permanently)|rm\s+-rf|drop\s+(table|database)|truncate\s+table|wipe\s+data|destroy\s+data|format\s+disk|kosongkan\s+permanen)\b/i,
  },
  {
    category: 'password',
    label: 'Password / Kredensial',
    re: /\b(password|passwd|kata\s*sandi|sandi\s*(akun|login|bank)|passphrase|pin\s*(atm|bank|akun)|secret\s*key|private\s*key|api[\s_-]?key|access[\s_-]?token|kredensial|credentials?)\b/i,
  },
  {
    category: 'otp',
    label: 'OTP / Verifikasi 2FA',
    re: /\b(otp|one[\s-]?time\s*(pass|code|pin)|kode\s*(verifikasi|otp|keamanan)|verification\s*code|2fa\s*code|mfa\s*code|authenticator\s*code|kode\s*sms)\b/i,
  },
];

function normalizeAutoApprovePolicy(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    // Kategori yang boleh di-toggle ON/OFF oleh user:
    uploadLink: !!src.uploadLink,
    driveStorage: !!src.driveStorage,
    sendMessage: !!src.sendMessage,
    // Kategori sensitif SELALU false / manual — tidak bisa pernah diaktifkan:
    payment: false,
    deleteData: false,
    password: false,
    otp: false,
  };
}

function detectSensitiveAction(text) {
  const s = String(text || '');
  if (!s.trim()) return null;
  for (const rule of SENSITIVE_PATTERNS) {
    if (rule.re.test(s)) {
      return { category: rule.category, label: rule.label };
    }
  }
  return null;
}

function evaluateAutoApprove(category, text, policy) {
  const normPolicy = normalizeAutoApprovePolicy(policy);
  const cat = String(category || 'sendMessage');

  // 1) Tolak keras kategori yang memang selalu manual
  if (AUTO_APPROVE_ALWAYS_MANUAL.includes(cat)) {
    return {
      allowed: false,
      lockedManual: true,
      category: cat,
      reason: `Kategori "${cat}" (pembayaran/hapus data/password/OTP) SELALU manual dan tidak dapat diaktifkan otomatis.`,
    };
  }

  // 2) Deteksi isi prompt/aksi terhadap pola sensitif (pembayaran, hapus data, password, OTP)
  const hit = detectSensitiveAction(text);
  if (hit) {
    return {
      allowed: false,
      lockedManual: true,
      category: hit.category,
      reason: `Diblokir otomatis: terdeteksi aksi sensitif (${hit.label}) — wajib persetujuan manual.`,
    };
  }

  // 3) Cek kebijakan kategori yang dapat di-toggle
  if (!AUTO_APPROVE_TOGGLEABLE.includes(cat)) {
    return {
      allowed: false,
      lockedManual: false,
      category: cat,
      reason: `Kategori "${cat}" tidak dikenal — butuh konfirmasi manual.`,
    };
  }

  if (normPolicy[cat] === true) {
    return {
      allowed: true,
      lockedManual: false,
      category: cat,
      reason: 'Diizinkan oleh pengaturan Auto Approve.',
    };
  }

  return {
    allowed: false,
    lockedManual: false,
    category: cat,
    reason: `Auto Approve untuk kategori "${cat}" sedang nonaktif (manual).`,
  };
}

// ---------- Countdown & Dashboard Kuota (Single Source of Truth) ----------
function formatCountdown(targetTs, now = Date.now()) {
  if (!targetTs || !Number.isFinite(targetTs)) return '';
  const diffMs = targetTs - now;
  if (diffMs <= 60 * 1000) return 'segera';
  const totalMins = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hrs = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) return hrs > 0 ? `${days}h ${hrs}j` : `${days}h`;
  if (hrs > 0) return mins > 0 ? `${hrs}j ${mins}m` : `${hrs}j`;
  return `${mins}m`;
}

function parseWebQuotaText(bodyText, provider = 'muse') {
  const prov = WEB_PROVIDERS[provider] ? provider : 'muse';
  if (prov === 'gemini') {
    return { pct: null, fiveHourPct: null, weeklyPct: null, resetText: '', fiveHourReset: '', weeklyReset: '', additionalTokensText: '' };
  }
  const rawText = String(bodyText || '');
  const text = rawText.replace(/\s+/g, ' ').trim();
  if (!text) {
    return { pct: null, fiveHourPct: null, weeklyPct: null, resetText: '', fiveHourReset: '', weeklyReset: '', additionalTokensText: '' };
  }

  let pct = null;
  let fiveHourPct = null;
  let weeklyPct = null;
  let resetText = '';
  let fiveHourReset = '';
  let weeklyReset = '';
  let additionalTokensText = '';

  // Baris "Token tambahan" BUKAN kuota utama — catat terpisah, jangan pernah
  // dijadikan pct (bug v0.4.1: "Token tambahan 0% digunakan" kebaca pct=0).
  const extraM = text.match(/token tambahan[^()]{0,60}?\(?\s*sisa\s+([\d.,]+\s*[KM]?\s*token)/i)
    || text.match(/additional (?:tokens?|credits?)[^()]{0,60}?\(?\s*(?:remaining|sisa)\s+([\d.,]+\s*[KM]?\s*token)/i)
    || text.match(/additional (?:tokens?|credits?)[^()]{0,60}?\(?\s*([\d.,]+\s*[KMGB]?\s*tokens?)\s+left/i);
  if (extraM) additionalTokensText = 'sisa ' + extraM[1].replace(/\s+/g, ' ').trim();

  // Pola Indonesia halaman Usage Muse (bukti 12 Des 22:15 WIB):
  // "Paket gratis 86% digunakan" / "Batas mingguan diatur ulang pada 14 Des".
  // Kata kunci ada SETELAH % ("digunakan"), bukan sebelumnya — regex lama
  // (keyword sebelum %) tidak pernah cocok di sini.
  const lines = rawText.split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const usedRe = /(\d{1,3})\s*%\s*(digunakan|terpakai|used|remaining|tersisa)/i;
  // Bagian "Token tambahan" BUKAN kuota utama — potong teks di kata itu,
  // jangan buang seluruh baris (teks rata satu baris mengandung keduanya).
  const beforeExtra = (l) => String(l).split(/tambahan|additional|extra|add-on/i)[0];
  // Di DOM asli, label & nilai sering di baris TERPISAH ("Paket gratis" /
  // "86% digunakan") — cek juga pasangan 2 baris berurutan.
  const windows = [];
  for (let i = 0; i < lines.length; i++) {
    windows.push(lines[i]);
    if (i + 1 < lines.length) windows.push(lines[i] + ' ' + lines[i + 1]);
  }
  // 1) Utamakan baris paket utama ("Paket gratis", "Free plan", dsb).
  for (const w of windows) {
    const l = beforeExtra(w);
    if (!/(paket|plan|gratis|free|mingguan|weekly)/i.test(l)) continue;
    const m = l.match(usedRe);
    if (m) { const v = Number(m[1]); if (v >= 0 && v <= 100) { pct = v; break; } }
  }
  // 2) Baris lain (bukan "tambahan") dengan pola "% digunakan".
  if (pct === null) {
    for (const w of windows) {
      const l = beforeExtra(w);
      const m = l.match(usedRe);
      if (m) { const v = Number(m[1]); if (v >= 0 && v <= 100) { pct = v; break; } }
    }
  }

  const m5 = text.match(/(?:5[\s-]?(?:hour|hr|h|jam)|session)[^.%]{0,40}?(\d{1,3})\s*%/i);
  if (m5) {
    const v = Number(m5[1]);
    if (v >= 0 && v <= 100) fiveHourPct = v;
  }

  const mw = text.match(/(?:weekly|mingguan|7[\s-]?day)[^.%]{0,40}?(\d{1,3})\s*%/i)
    || text.match(/(\d{1,3})\s*%\s*(?:of\s+)?(?:weekly|mingguan)/i);
  if (mw && !/tambahan|additional|extra/i.test(mw[0])) {
    const v = Number(mw[1]);
    if (v >= 0 && v <= 100) weeklyPct = v;
  }

  // Fallback lama (Inggris) — hanya kalau pola Indonesia di atas belum ketemu,
  // dan JANGAN pernah ambil angka dari baris "Token tambahan".
  if (pct === null && prov === 'claude') {
    const m1 = text.match(/(?:weekly|mingguan|usage|limit|used|terpakai|remaining|tersisa)[^.%]{0,40}?(\d{1,3})\s*%/i)
      || text.match(/(\d{1,3})\s*%\s*(?:used|remaining|terpakai|tersisa|of weekly|weekly)/i);
    if (m1 && !/tambahan|additional|extra/i.test(m1[0])) {
      const v = Number(m1[1]);
      if (v >= 0 && v <= 100) pct = v;
    }
  } else if (pct === null) {
    const m = text.match(/(?:quota|kuota|usage|token|credit|kredit|limit|terpakai|tersisa)[^.%]{0,36}?(\d{1,3})\s*%/i);
    if (m && !/tambahan|additional|extra/i.test(m[0])) {
      const v = Number(m[1]);
      if (v >= 0 && v <= 100) pct = v;
    }
  }

  if (pct === null) pct = weeklyPct ?? fiveHourPct;
  // Kuota yang terbaca di halaman Usage Muse adalah batas MINGGUAN
  // ("Batas mingguan diatur ulang pada 14 Des") — samakan weeklyPct.
  if (weeklyPct === null && pct !== null && /mingguan|weekly/i.test(text)) weeklyPct = pct;

  // Reset Indonesia: "Batas mingguan diatur ulang pada 14 Des".
  const mri = text.match(/(?:diatur ulang|direset|reset(?:s)?)\s+(?:pada|on|in|at)?\s*([0-9]{1,2}\s*[A-Za-zÀ-ÿ]{3,9}(?:\s+\d{2,4})?)/i);
  if (mri) {
    resetText = 'Reset ' + mri[1].replace(/\s+/g, ' ').trim();
    if (!weeklyReset) weeklyReset = mri[1].replace(/\s+/g, ' ').trim();
  } else {
    const mr = text.match(/(?:resets?|reset)\s+(?:in\s+|at\s+|on\s+)?([A-Za-z0-9:., ]{2,28})/i);
    if (mr) resetText = 'Reset ' + mr[1].trim();
  }
  const mr5 = text.match(/(?:5[\s-]?(?:hour|hr|h|jam)|session)[^.]{0,50}?(?:resets?|reset)\s+(?:in\s+|at\s+)?([A-Za-z0-9:., ]{2,20})/i);
  if (mr5) fiveHourReset = mr5[1].trim();
  const mrw = text.match(/(?:weekly|mingguan)[^.]{0,50}?(?:resets?|reset)\s+(?:in\s+|at\s+|on\s+)?([A-Za-z0-9:., ]{2,24})/i);
  if (mrw) weeklyReset = mrw[1].trim();

  return { pct, fiveHourPct, weeklyPct, resetText, fiveHourReset, weeklyReset, additionalTokensText };
}

function nextWindowResetTs(windowMs, now = Date.now()) {
  const bucket = Math.floor(now / windowMs) + 1;
  return bucket * windowMs;
}

function getAccountQuotaSummary(account, now = Date.now()) {
  if (!account) {
    return {
      state: 'unknown',
      health: 'Unknown',
      hero: '?',
      sub: 'kuota ?',
      usedPct: null,
      fiveHourPct: null,
      fiveHourReset: '?',
      weeklyPct: null,
      weeklyReset: '?',
      stale: false,
      staleLabel: '',
      seenAt: null,
    };
  }

  if (account.kind === 'api') {
    const u = account.usage || {};
    const tk = todayKey(now);
    const sameDay = u.todayDate === tk;
    const todayCostUsd = sameDay ? (u.todayCostUsd || 0) : 0;
    const todayTokens = sameDay ? ((u.todayInTokens || 0) + (u.todayOutTokens || 0)) : 0;
    const totalCostUsd = u.totalCostUsd || 0;
    const totalTokens = (u.totalInTokens || 0) + (u.totalOutTokens || 0);

    // Budget lunak lokal (opsional per akun) untuk bar 5-jam & mingguan
    const dailyBudgetUsd = (account.quotaBudgetUsd && account.quotaBudgetUsd > 0) ? account.quotaBudgetUsd : 2.0;
    const weeklyBudgetUsd = dailyBudgetUsd * 5;
    const fiveHourPct = todayCostUsd > 0
      ? Math.min(100, Math.round((todayCostUsd / dailyBudgetUsd) * 100))
      : Math.min(100, Math.round((todayTokens / 250_000) * 100));
    const weeklyPct = totalCostUsd > 0
      ? Math.min(100, Math.round((Math.min(totalCostUsd, weeklyBudgetUsd) / weeklyBudgetUsd) * 100))
      : Math.min(100, Math.round((Math.min(totalTokens, 1_500_000) / 1_500_000) * 100));

    const fiveHourReset = formatCountdown(nextWindowResetTs(FIVE_HOUR_MS, now), now);
    const weeklyReset = formatCountdown(nextWindowResetTs(WEEK_MS, now), now);
    const health = fiveHourPct >= 95 ? 'Critical' : fiveHourPct >= 75 ? 'Warning' : 'Healthy';

    return {
      state: 'known',
      health,
      hero: formatCostUsd(todayCostUsd),
      sub: `${formatTokens(todayTokens)} tok`,
      usedPct: fiveHourPct,
      fiveHourPct,
      fiveHourReset,
      weeklyPct,
      weeklyReset,
      todayCostUsd,
      todayTokens,
      totalCostUsd,
      totalTokens,
      stale: false,
      staleLabel: 'langsung dari API',
      seenAt: now,
    };
  }

  const prov = WEB_PROVIDERS[account.provider] || WEB_PROVIDERS.muse;
  if (prov.quotaMode === 'status-only') {
    const ws = getAccountWorkStatus(account, now);
    return {
      state: 'status-only',
      health: 'Status',
      hero: ws.shortLabel,
      sub: 'status saja',
      usedPct: null,
      fiveHourPct: null,
      fiveHourReset: '—',
      weeklyPct: null,
      weeklyReset: '—',
      stale: false,
      staleLabel: '',
      seenAt: null,
    };
  }

  const q = account.quota || {};
  const primaryPct = typeof q.pct === 'number' && Number.isFinite(q.pct) ? q.pct : null;
  if (primaryPct !== null) {
    const seenAt = typeof q.seenAt === 'number' ? q.seenAt : null;
    const ageMs = seenAt ? Math.max(0, now - seenAt) : Infinity;
    const stale = ageMs > STALE_QUOTA_MS;
    const ageLabel = seenAt ? formatRelativeAge(seenAt, now) : '';
    const fiveHourPct = typeof q.fiveHourPct === 'number' ? q.fiveHourPct : primaryPct;
    const weeklyPct = typeof q.weeklyPct === 'number' ? q.weeklyPct : primaryPct;
    const resetEst = q.resetAt ? `Reset ${formatCountdown(q.resetAt, now)}` : (q.resetText || '');
    const health = stale ? 'Stale'
      : primaryPct >= 95 ? 'Critical'
        : primaryPct >= 75 ? 'Warning'
          : 'Healthy';

    return {
      state: stale ? 'stale' : 'known',
      health,
      hero: `${primaryPct}%`,
      sub: stale ? (ageLabel || 'basi') : (resetEst || q.statusText || 'terbaca'),
      usedPct: primaryPct,
      fiveHourPct,
      fiveHourReset: q.fiveHourReset || resetEst || '?',
      weeklyPct,
      weeklyReset: q.weeklyReset || resetEst || '?',
      stale,
      staleLabel: ageLabel,
      seenAt,
    };
  }

  return {
    state: 'unknown',
    health: 'Unknown',
    hero: '?',
    sub: account.loginState === 'needs-login' ? 'Perlu login'
      : account.loginState === 'pending' ? 'Menunggu login'
        : (typeof q.quotaNote === 'string' && q.quotaNote ? q.quotaNote : 'kuota ?'),
    usedPct: null,
    fiveHourPct: null,
    fiveHourReset: '?',
    weeklyPct: null,
    weeklyReset: '?',
    stale: false,
    staleLabel: '',
    seenAt: null,
  };
}

// ---------- Monitor Akun & Aktivitas 7/30 Hari ----------
function normalizeMonitor(raw) {
  const m = raw && typeof raw === 'object' ? raw : {};
  const activityByDay = (m.activityByDay && typeof m.activityByDay === 'object')
    ? { ...m.activityByDay }
    : {};
  const perAccount = (m.perAccount && typeof m.perAccount === 'object')
    ? { ...m.perAccount }
    : {};
  return {
    activityByDay,
    perAccount,
    totalOpened: Number.isFinite(m.totalOpened) ? m.totalOpened : 0,
    totalSessions: Number.isFinite(m.totalSessions) ? m.totalSessions : 0,
    totalMessages: Number.isFinite(m.totalMessages) ? m.totalMessages : 0,
  };
}

function recordActivity(monitor, type, meta = {}, now = Date.now()) {
  const mon = normalizeMonitor(monitor);
  const dk = todayKey(now);
  const day = mon.activityByDay[dk]
    ? { ...mon.activityByDay[dk] }
    : { sessions: 0, messages: 0, tokens: 0, opened: 0 };

  const accId = meta.accountId || '';
  const accStat = accId && mon.perAccount[accId]
    ? { ...mon.perAccount[accId] }
    : { sessions: 0, messages: 0, opened: 0, tokens: 0, lastActiveAt: null };

  if (type === 'open') {
    day.opened += 1;
    mon.totalOpened += 1;
    accStat.opened += 1;
    accStat.lastActiveAt = now;
  } else if (type === 'session') {
    day.sessions += 1;
    mon.totalSessions += 1;
    accStat.sessions += 1;
    accStat.lastActiveAt = now;
  } else if (type === 'message' || type === 'automation') {
    const msgInc = Math.max(1, Number(meta.messages) || 1);
    const tokInc = Math.max(0, Math.round(Number(meta.tokens) || 0));
    day.messages += msgInc;
    day.tokens += tokInc;
    if (meta.newSession) {
      day.sessions += 1;
      mon.totalSessions += 1;
      accStat.sessions += 1;
    }
    mon.totalMessages += msgInc;
    accStat.messages += msgInc;
    accStat.tokens += tokInc;
    accStat.lastActiveAt = now;
  }

  mon.activityByDay[dk] = day;
  if (accId) mon.perAccount[accId] = accStat;

  // Pangkas bucket lebih tua dari 35 hari agar store tetap ringkas
  const keys = Object.keys(mon.activityByDay).sort();
  if (keys.length > 35) {
    for (const oldKey of keys.slice(0, keys.length - 35)) {
      delete mon.activityByDay[oldKey];
    }
  }
  return mon;
}

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function getSevenDaySeries(monitor, now = Date.now()) {
  const mon = normalizeMonitor(monitor);
  const series = [];
  for (let i = 6; i >= 0; i--) {
    const ts = now - i * DAY_MS;
    const d = new Date(ts);
    const dk = todayKey(ts);
    const b = mon.activityByDay[dk] || { sessions: 0, messages: 0, tokens: 0, opened: 0 };
    series.push({
      dateKey: dk,
      label: SHORT_DAYS_ID[d.getDay()],
      sessions: b.sessions || 0,
      messages: b.messages || 0,
      tokens: b.tokens || 0,
      opened: b.opened || 0,
      total: (b.sessions || 0) + (b.messages || 0) + (b.opened || 0),
    });
  }
  return series;
}

function getThirtyDayHeatmap(monitor, now = Date.now()) {
  const mon = normalizeMonitor(monitor);
  const raw = [];
  let maxVal = 0;
  for (let i = 29; i >= 0; i--) {
    const ts = now - i * DAY_MS;
    const dk = todayKey(ts);
    const b = mon.activityByDay[dk] || { sessions: 0, messages: 0, opened: 0 };
    const count = (b.sessions || 0) + (b.messages || 0) + (b.opened || 0);
    if (count > maxVal) maxVal = count;
    raw.push({ dateKey: dk, count });
  }
  return raw.map((cell) => {
    let level = 0;
    if (cell.count > 0 && maxVal > 0) {
      const ratio = cell.count / maxVal;
      level = ratio >= 0.75 ? 4 : ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1;
    }
    return { ...cell, level };
  });
}

function getAccountWorkStatus(account, now = Date.now()) {
  if (!account) {
    return { code: 'unknown', label: 'Tidak diketahui', shortLabel: '?', needsWake: false, lastActiveLabel: 'Belum aktif' };
  }
  const lastTs = account.lastActiveAt || account.lastOpenedAt || null;
  const lastActiveLabel = lastTs ? formatRelativeAge(lastTs, now) : 'Belum aktif';

  // v0.4.4-dev: botState dari probe DOM (muse-switcher) ikut menentukan —
  // sebelumnya hanya `sending` (HaeMuse sendiri yang kirim) yang terhitung
  // bekerja, jadi akun yang membalas dari slotnya sendiri tampak diam.
  if (account.sending || account.botState === 'working') {
    return { code: 'working', label: 'Sedang bekerja', shortLabel: 'Bekerja', needsWake: false, lastActiveLabel };
  }
  if (account.botState === 'needs_auth') {
    return { code: 'needs-auth', label: 'Butuh otorisasi', shortLabel: 'Otorisasi', needsWake: false, lastActiveLabel };
  }
  if (account.kind === 'web') {
    if (!account.loaded) {
      return {
        code: 'hibernated',
        label: 'Tidur, butuh bangun dulu',
        shortLabel: 'Tidur',
        needsWake: true,
        lastActiveLabel,
      };
    }
    if (!account.ready) {
      return { code: 'loading', label: 'Memuat halaman…', shortLabel: 'Memuat', needsWake: false, lastActiveLabel };
    }
    return { code: 'idle', label: 'Diam', shortLabel: 'Diam', needsWake: false, lastActiveLabel };
  }
  return { code: 'idle', label: 'Diam', shortLabel: 'Diam', needsWake: false, lastActiveLabel };
}

function computeMonitorSummary(accounts, monitor, now = Date.now()) {
  const list = Array.isArray(accounts) ? accounts : [];
  const mon = normalizeMonitor(monitor);
  const series7 = getSevenDaySeries(mon, now);
  const sessionsThisWeek = series7.reduce((s, d) => s + d.sessions + (d.opened > 0 && d.sessions === 0 ? 1 : 0), 0);

  let loggedInCount = 0;
  let warmTabs = 0;
  let sleepingTabs = 0;
  let totalTokens = 0;
  const modelCounts = new Map();

  for (const a of list) {
    if (a.kind === 'api') {
      if (a.hasApiKey || a.verified || (a.baseUrl && /localhost|127\.0\.0\.1/i.test(a.baseUrl))) {
        loggedInCount++;
      }
      if (a.usage) {
        totalTokens += (a.usage.totalInTokens || 0) + (a.usage.totalOutTokens || 0);
      }
      if (a.model) {
        modelCounts.set(a.model, (modelCounts.get(a.model) || 0) + 1);
      }
    } else {
      if (a.loginState === 'ready') loggedInCount++;
      if (a.loaded) warmTabs++;
      else sleepingTabs++;
    }
  }

  let favoriteModel = '-';
  let bestCount = 0;
  for (const [m, c] of modelCounts.entries()) {
    if (c > bestCount) { bestCount = c; favoriteModel = m; }
  }

  const activeDays = Object.values(mon.activityByDay).filter(
    (b) => ((b.sessions || 0) + (b.messages || 0) + (b.opened || 0)) > 0,
  ).length;

  // 1 novel Three-Body Problem ≈ 150.000 token
  const novelRatio = totalTokens / 150_000;
  const novelComparison = totalTokens <= 0
    ? 'Belum ada token API tercatat — mulai ngobrol untuk lihat perbandingan novel!'
    : novelRatio < 0.01
      ? `Kamu sudah pakai ${formatTokens(totalTokens)} token (~${Math.max(1, Math.round(totalTokens / 350))} halaman buku).`
      : `Kamu sudah pakai ~${novelRatio.toFixed(novelRatio >= 10 ? 0 : 2)}× token novel Three-Body Problem.`;

  return {
    sessionsThisWeek,
    totalSessions: mon.totalSessions,
    totalMessages: mon.totalMessages,
    totalOpened: mon.totalOpened,
    loggedInCount,
    totalAccounts: list.length,
    warmTabs,
    sleepingTabs,
    totalTokens,
    activeDays,
    favoriteModel,
    novelComparison,
    series7,
    heatmap30: getThirtyDayHeatmap(mon, now),
  };
}

// ---------- Chat Bar Obsidian Prism Helpers ----------
function getModelBadge(model, isLocked = false) {
  if (isLocked) return { text: 'Terkunci', tone: 'muted' };
  const m = String(model || '').trim();
  if (!m) return { text: 'API', tone: 'neutral' };
  if (/^(llama|qwen|mistral|phi|gemma|codellama|deepseek-r1:)/i.test(m)) {
    return { text: 'Local', tone: 'local' };
  }
  if (/(^|\/)(o1|o3|o4)|reasoner|thinking|r1/i.test(m)) {
    return { text: 'Reasoning', tone: 'reasoning' };
  }
  if (/opus|gpt-4\.1(?!-)|gpt-4o(?!-mini)|2\.5.*pro|sonnet/i.test(m)) {
    return { text: 'Pro', tone: 'pro' };
  }
  if (/mini|flash|haiku|nano|lite/i.test(m)) {
    return { text: 'Fast', tone: 'fast' };
  }
  return { text: 'API', tone: 'neutral' };
}

function getModelAccentColor(model, theme = 'dark') {
  const m = String(model || '').toLowerCase();
  const dark = theme !== 'light';
  if (!m) return null;
  if (/claude|opus|sonnet|haiku/.test(m)) {
    return dark ? '#e08b63' : '#c45d31';
  }
  if (/gpt|o1|o3|o4|openai/.test(m)) {
    return dark ? '#34d399' : '#0f8a62';
  }
  if (/gemini/.test(m)) {
    return dark ? '#60a5fa' : '#2563eb';
  }
  if (/deepseek/.test(m)) {
    return dark ? '#818cf8' : '#4f46e5';
  }
  if (/llama|qwen|mistral|phi|gemma|ollama/.test(m)) {
    return dark ? '#fbbf24' : '#b45309';
  }
  return null;
}

// ---------- Orca: Hibernation + Session Restore ----------
function normalizeHibernation(raw) {
  const h = raw && typeof raw === 'object' ? raw : {};
  return {
    hibernatedAt: typeof h.hibernatedAt === 'number' ? h.hibernatedAt : null,
    lastUrl: typeof h.lastUrl === 'string' ? h.lastUrl.trim() : '',
    restoredAt: typeof h.restoredAt === 'number' ? h.restoredAt : null,
  };
}

function isSafeRestoreUrl(url, provider = 'muse') {
  const u = String(url || '').trim();
  if (!u) return false;
  const prov = WEB_PROVIDERS[provider] || WEB_PROVIDERS.muse;
  return !!(prov.hostPattern && prov.hostPattern.test(u));
}

// ---------- Orca: Bots sebagai Persona + "Butuh kamu" ----------
function normalizePersona(raw, fallbackName = '') {
  const p = raw && typeof raw === 'object' ? raw : {};
  return {
    botName: typeof p.botName === 'string' && p.botName.trim()
      ? p.botName.trim().slice(0, 60)
      : String(fallbackName || '').trim().slice(0, 60),
    memory: typeof p.memory === 'string' ? p.memory.trim().slice(0, 1500) : '',
    scheduleSummary: typeof p.scheduleSummary === 'string' ? p.scheduleSummary.trim().slice(0, 140) : '',
    needsYou: !!p.needsYou,
    needsYouReason: typeof p.needsYouReason === 'string' ? p.needsYouReason.trim().slice(0, 180) : '',
  };
}

function buildPersonaSystemPrompt(persona) {
  const p = normalizePersona(persona);
  if (!p.memory) return null;
  const header = p.botName ? `Nama persona: ${p.botName}.\n` : '';
  return `${header}Memori & instruksi tetap akun ini:\n${p.memory}`;
}

function computeNeedsYou(account, automations = []) {
  if (!account) return { needsYou: false, reason: '' };
  const p = normalizePersona(account.persona, account.name);
  if (p.needsYou) {
    return { needsYou: true, reason: p.needsYouReason || 'Butuh perhatian kamu' };
  }
  if (account.kind === 'web' && account.loginState === 'needs-login') {
    return { needsYou: true, reason: 'Perlu login ulang' };
  }
  const accAutos = Array.isArray(automations)
    ? automations.filter((x) => x && x.accountId === account.id)
    : [];
  const blocked = accAutos.find((x) => x.lastStatus === 'blocked-sensitive' || x.lastStatus === 'needs-approval');
  if (blocked) {
    return { needsYou: true, reason: `Automasi "${blocked.name}" butuh persetujuan manual` };
  }
  return { needsYou: false, reason: '' };
}

// ---------- Orca: Hot-Swap Akun Tanpa Kehilangan Konteks ----------
function buildHandoffContext({ fromAccount, toAccount, messages = [], draftText = '', attachedFiles = [] }) {
  const recent = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && m.text && String(m.text).trim())
    .slice(-6)
    .map((m) => ({
      role: m.role === 'user' || m.from === 'me' ? 'user' : 'assistant',
      text: String(m.text).trim().slice(0, 600),
    }));

  const fromName = (fromAccount && fromAccount.name) || 'Akun sebelumnya';
  const toName = (toAccount && toAccount.name) || 'Akun tujuan';
  const files = Array.isArray(attachedFiles) ? attachedFiles.slice(0, 6) : [];
  const lines = recent.map((m) => `${m.role === 'user' ? 'User' : fromName}: ${m.text}`);
  const summary = lines.length
    ? `[Lanjutan konteks dari ${fromName} (${recent.length} pesan terakhir)]\n${lines.join('\n')}`
    : '';

  return {
    fromAccountId: fromAccount ? fromAccount.id : null,
    fromName,
    toAccountId: toAccount ? toAccount.id : null,
    toName,
    recentMessages: recent,
    draftText: String(draftText || ''),
    attachedFiles: files,
    summary,
    createdAt: Date.now(),
  };
}

// ---------- Orca: Scheduled Automations (Terlihat + Aman) ----------
function computeNextRunAt(auto, now = Date.now()) {
  if (!auto || !auto.enabled) return null;
  const type = auto.scheduleType || 'interval';
  if (type === 'interval') {
    const mins = Math.max(5, Math.min(10080, Math.round(Number(auto.intervalMin) || 60)));
    const base = auto.lastRunAt && Number.isFinite(auto.lastRunAt) ? auto.lastRunAt : now;
    let next = base + mins * 60 * 1000;
    if (next <= now) next = now + mins * 60 * 1000;
    return next;
  }

  const timeStr = String(auto.timeOfDay || '09:00');
  const m = timeStr.match(/^(\d{1,2}):(\d{2})$/);
  const hh = m ? Math.max(0, Math.min(23, Number(m[1]))) : 9;
  const mm = m ? Math.max(0, Math.min(59, Number(m[2]))) : 0;

  const cand = new Date(now);
  cand.setSeconds(0, 0);
  cand.setHours(hh, mm, 0, 0);

  if (type === 'daily') {
    if (cand.getTime() <= now) cand.setDate(cand.getDate() + 1);
    return cand.getTime();
  }

  // weekly
  const targetDay = Number.isInteger(auto.dayOfWeek) ? Math.max(0, Math.min(6, auto.dayOfWeek)) : 1;
  let diff = (targetDay - cand.getDay() + 7) % 7;
  if (diff === 0 && cand.getTime() <= now) diff = 7;
  cand.setDate(cand.getDate() + diff);
  return cand.getTime();
}

function normalizeAutomation(raw, now = Date.now()) {
  const a = raw && typeof raw === 'object' ? raw : {};
  const scheduleType = ['interval', 'daily', 'weekly'].includes(a.scheduleType)
    ? a.scheduleType
    : 'interval';
  const category = AUTO_APPROVE_TOGGLEABLE.includes(a.category)
    ? a.category
    : 'sendMessage';
  const norm = {
    id: typeof a.id === 'string' && a.id ? a.id : `auto-${now}-${Math.random().toString(36).slice(2, 7)}`,
    accountId: typeof a.accountId === 'string' ? a.accountId : '',
    name: typeof a.name === 'string' && a.name.trim() ? a.name.trim().slice(0, 80) : 'Automasi tanpa nama',
    prompt: typeof a.prompt === 'string' ? a.prompt.trim().slice(0, 2000) : '',
    scheduleType,
    intervalMin: Math.max(5, Math.min(10080, Math.round(Number(a.intervalMin) || 60))),
    timeOfDay: /^\d{1,2}:\d{2}$/.test(String(a.timeOfDay || '')) ? String(a.timeOfDay) : '09:00',
    dayOfWeek: Number.isInteger(a.dayOfWeek) ? Math.max(0, Math.min(6, a.dayOfWeek)) : 1,
    category,
    enabled: !!a.enabled,
    lastRunAt: typeof a.lastRunAt === 'number' ? a.lastRunAt : null,
    lastStatus: typeof a.lastStatus === 'string' ? a.lastStatus : '',
    nextRunAt: typeof a.nextRunAt === 'number' ? a.nextRunAt : null,
    runHistory: Array.isArray(a.runHistory) ? a.runHistory.slice(-20) : [],
  };
  if (norm.enabled && !norm.nextRunAt) {
    norm.nextRunAt = computeNextRunAt(norm, now);
  }
  if (!norm.enabled) {
    norm.nextRunAt = null;
  }
  return norm;
}

function isAutomationDue(auto, now = Date.now()) {
  if (!auto || !auto.enabled) return false;
  if (!auto.nextRunAt || !Number.isFinite(auto.nextRunAt)) return false;
  return now >= auto.nextRunAt;
}

function checkAutomationSafety(auto, policy) {
  if (!auto || !auto.prompt) {
    return { ok: false, lockedManual: false, status: 'invalid', reason: 'Prompt automasi masih kosong.' };
  }
  const verdict = evaluateAutoApprove(auto.category || 'sendMessage', auto.prompt, policy);
  if (verdict.lockedManual) {
    return {
      ok: false,
      lockedManual: true,
      status: 'blocked-sensitive',
      category: verdict.category,
      reason: verdict.reason,
    };
  }
  if (!verdict.allowed) {
    return {
      ok: false,
      lockedManual: false,
      status: 'needs-approval',
      category: verdict.category,
      reason: verdict.reason,
    };
  }
  return {
    ok: true,
    lockedManual: false,
    status: 'allowed',
    category: verdict.category,
    reason: verdict.reason,
  };
}

function formatScheduleLabel(auto) {
  if (!auto) return '';
  if (auto.scheduleType === 'daily') return `Harian ${auto.timeOfDay || '09:00'}`;
  if (auto.scheduleType === 'weekly') {
    const day = SHORT_DAYS_ID[auto.dayOfWeek || 0] || 'Sen';
    return `Mingguan ${day} ${auto.timeOfDay || '09:00'}`;
  }
  const mins = auto.intervalMin || 60;
  return mins >= 60 && mins % 60 === 0 ? `Tiap ${mins / 60} jam` : `Tiap ${mins} menit`;
}

// ---------- Diagnosa scrape kuota (v0.4.3) ----------
// Alasan v0.4.2 gagal live tapi lolos VM: kegagalan scrape halaman Usage
// ditelan diam-diam (catch kosong -> null), jadi tidak ada yang tahu URL
// mana yang dicoba, halaman apa yang benar-benar terlihat, atau apakah
// halaman sempat me-render angka kuota. Diagnosa ini disimpan per akun
// (account.quotaDiag) dan ditampilkan di dashboard, supaya run berikutnya
// di Mac langsung kelihatan apa yang dilihat scraper.
function looksLikeUsagePage(url) {
  return /\/(settings|usage)(\/|$|\?|#)/i.test(String(url || ''));
}

function looksLikeLoginPage(url) {
  return /\/(login|signin|sign-in|auth|oauth|ServiceLogin)(\/|$|\?|#)/i.test(String(url || ''));
}

function normalizeQuotaDiag(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const attempts = Array.isArray(d.attempts) ? d.attempts.slice(0, 4) : [];
  return {
    at: typeof d.at === 'number' ? d.at : null,
    attempts: attempts.map((a) => ({
      url: typeof a.url === 'string' ? a.url.slice(0, 200) : '',
      finalUrl: typeof a.finalUrl === 'string' ? a.finalUrl.slice(0, 200) : '',
      textLen: Number.isFinite(a.textLen) ? Math.max(0, Math.round(a.textLen)) : 0,
      textHead: typeof a.textHead === 'string' ? a.textHead.slice(0, 500) : '',
      pct: typeof a.pct === 'number' ? a.pct : null,
      error: typeof a.error === 'string' ? a.error.slice(0, 200) : '',
    })),
    error: typeof d.error === 'string' ? d.error.slice(0, 200) : '',
  };
}

// attempts: [{ url, finalUrl, text, error }] — text mentah dipotong di sini
// (head 500 karakter) supaya store tidak membengkak.
function buildQuotaDiag(attempts, error = '', at = Date.now()) {
  const list = (Array.isArray(attempts) ? attempts : []).slice(-4).map((a) => {
    const text = String((a && a.text) || '');
    const parsed = a && typeof a.pct === 'number' ? a.pct : null;
    return {
      url: String((a && a.url) || ''),
      finalUrl: String((a && a.finalUrl) || (a && a.url) || ''),
      textLen: text.length,
      textHead: text.replace(/\s+/g, ' ').trim().slice(0, 500),
      pct: parsed,
      error: String((a && a.error) || ''),
    };
  });
  return normalizeQuotaDiag({ at, attempts: list, error: String(error || '') });
}

// Satu baris ringkas untuk dashboard: URL yang dicoba + apa yang terlihat.
function summarizeQuotaDiag(diag) {
  const d = normalizeQuotaDiag(diag);
  if (!d.attempts.length && !d.error) return '';
  const last = d.attempts[d.attempts.length - 1] || {};
  const url = (last.finalUrl && last.finalUrl !== last.url ? last.finalUrl : last.url) || '';
  const seen = last.textLen > 0
    ? `halaman ${last.textLen} karakter: "${last.textHead.slice(0, 120)}${last.textHead.length > 120 ? '…' : ''}"`
    : 'halaman kosong (0 karakter)';
  const err = d.error || last.error || '';
  return `Diagnosa: coba ${url || 'halaman Usage'} → ${seen}${err ? ` — galat: ${err}` : ''}`;
}

// Logika fallback kandidat URL (murni, bisa dites tanpa Electron):
// scrape pertama yang menghasilkan % menang; kalau semua gagal, kembalikan
// attempts lengkap untuk diagnosa.
function selectQuotaFromScrapes(scrapes, provider = 'muse') {
  const list = Array.isArray(scrapes) ? scrapes : [];
  const attempts = [];
  for (const s of list) {
    const text = String((s && s.text) || '');
    const parsed = text ? parseWebQuotaText(text, provider) : null;
    const pct = parsed && typeof parsed.pct === 'number' ? parsed.pct : null;
    attempts.push({
      url: String((s && s.url) || ''),
      finalUrl: String((s && s.finalUrl) || (s && s.url) || ''),
      text,
      pct,
      error: String((s && s.error) || ''),
    });
    if (pct !== null) {
      return { parsed, url: attempts[attempts.length - 1].finalUrl || attempts[attempts.length - 1].url, attempts };
    }
  }
  return { parsed: null, url: '', attempts };
}

// ---------- Kuota realtime: intercept subscription.usage (v0.4.3) ----------
// Alur kuota sebelumnya cuma jalan saat slot load / dashboard dibuka /
// tombol "Segarkan" diklik — dashboard bisa basi berjam-jam padahal akun
// dipakai terus di slotnya. Jalur live: tiap respons jaringan slot yang
// URL-nya mirip endpoint usage/subscription memicu pembacaan ulang kuota
// (JSON usage dulu, fallback scrape halaman Usage), lalu pushState —
// dashboard & monitor ikut berubah tanpa refresh manual, karena renderer
// me-render ulang dashboard di setiap state push (app.js onState).
const USAGE_API_URL_RE = /\/(subscription|usage|billing|quota|limits|plan)(\/|$|\?|#)/i;
const USAGE_API_EXCLUDE_RE = /\/(chat|completions?|messages?|stream|generate|threads?\/[^/]+\/messages)/i;

function looksLikeUsageApiUrl(url) {
  const u = String(url || '');
  if (!u) return false;
  if (USAGE_API_EXCLUDE_RE.test(u)) return false;
  return USAGE_API_URL_RE.test(u);
}

const ID_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatResetId(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${ID_MONTHS_SHORT[d.getMonth()]}`;
}

function toPctNumber(v) {
  const n = typeof v === 'string' ? Number(String(v).replace('%', '').trim()) : Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

// Ambil { used, limit } dari satu objek (mendukung beberapa nama field).
function pickUsedLimit(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const used = obj.used ?? obj.usedTokens ?? obj.used_tokens ?? obj.consumed ?? obj.currentUsage ?? obj.current_usage;
  const limit = obj.limit ?? obj.limitTokens ?? obj.limit_tokens ?? obj.totalLimit ?? obj.total_limit ?? obj.quota ?? obj.allowance;
  const remaining = obj.remaining ?? obj.remainingTokens ?? obj.remaining_tokens;
  if (typeof used === 'number' && typeof limit === 'number' && limit > 0) {
    return Math.min(100, Math.round((used / limit) * 100));
  }
  if (typeof remaining === 'number' && typeof limit === 'number' && limit > 0) {
    return Math.min(100, Math.round(100 - (remaining / limit) * 100));
  }
  return null;
}

function pickPctFromObj(obj) {
  if (!obj || typeof obj !== 'object') return null;
  const direct = toPctNumber(
    obj.percentUsed ?? obj.percent_used ?? obj.usedPercent ?? obj.used_percent ??
    obj.percentageUsed ?? obj.percentage_used ?? obj.pct ?? obj.percent,
  );
  if (direct !== null) return direct;
  return pickUsedLimit(obj);
}

function pickResetText(obj) {
  if (!obj || typeof obj !== 'object') return '';
  const raw = obj.resetAt ?? obj.resetsAt ?? obj.resetDate ?? obj.reset_at ?? obj.resets_at
    ?? obj.weeklyReset ?? obj.resetText ?? obj.reset;
  if (typeof raw === 'string' && raw.trim()) {
    const asDate = formatResetId(raw);
    return 'Reset ' + (asDate || raw.trim().slice(0, 40));
  }
  if (typeof raw === 'number' && raw > 0) {
    const asDate = formatResetId(raw);
    return asDate ? 'Reset ' + asDate : '';
  }
  return '';
}

// Parse payload JSON endpoint usage/subscription — bentuknya belum tentu
// sama antar provider, jadi dukung beberapa bentuk umum. Kembalikan bentuk
// yang SAMA dengan parseWebQuotaText supaya applyWebQuota bisa dipakai
// langsung (satu pipeline, satu sumber kebenaran untuk sidebar/chat bar/
// dashboard/monitor).
function parseUsageJson(data) {
  const empty = { pct: null, fiveHourPct: null, weeklyPct: null, resetText: '', fiveHourReset: '', weeklyReset: '', additionalTokensText: '' };
  let obj = data;
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch (_) { return empty; }
  }
  if (!obj || typeof obj !== 'object') return empty;
  const sub = obj.subscription && typeof obj.subscription === 'object' ? obj.subscription : null;
  const usage = obj.usage && typeof obj.usage === 'object' ? obj.usage : null;
  const subUsage = sub && sub.usage && typeof sub.usage === 'object' ? sub.usage : null;
  // Kandidat utama: usage paling dalam dulu, lalu subscription, lalu root.
  const main = subUsage || usage || sub || obj;
  const out = { ...empty };
  out.pct = pickPctFromObj(main);
  // Jendela 5-jam & mingguan kalau payload memisahkannya.
  const five = (main && (main.fiveHour || main.five_hour || main.session || main.sessionUsage || main.session_usage))
    || (obj.fiveHour || obj.sessionUsage);
  if (five && typeof five === 'object') {
    out.fiveHourPct = pickPctFromObj(five);
    const r5 = pickResetText(five);
    if (r5) out.fiveHourReset = r5.replace(/^Reset\s+/, '');
  }
  const weekly = (main && (main.weekly || main.weeklyUsage || main.weekly_usage || main.sevenDay || main.seven_day))
    || (obj.weekly || obj.weeklyUsage);
  if (weekly && typeof weekly === 'object') {
    out.weeklyPct = pickPctFromObj(weekly);
    const rw = pickResetText(weekly);
    if (rw) out.weeklyReset = rw.replace(/^Reset\s+/, '');
  }
  if (out.pct === null) out.pct = out.weeklyPct ?? out.fiveHourPct;
  if (out.weeklyPct === null && out.pct !== null) out.weeklyPct = out.pct;
  out.resetText = pickResetText(main) || pickResetText(sub) || pickResetText(obj);
  if (!out.weeklyReset && out.resetText) out.weeklyReset = out.resetText.replace(/^Reset\s+/, '');
  const extra = main.additionalTokens || main.additional_tokens || obj.additionalTokens;
  if (extra && typeof extra === 'object') {
    const rem = extra.remaining ?? extra.remainingTokens ?? extra.left;
    if (rem !== undefined && rem !== null) out.additionalTokensText = 'sisa ' + String(rem);
  }
  return out;
}

// Debounce pemicu refresh dari aktivitas jaringan: respons usage bisa
// datang beruntun (polling SPA) — jangan scrape halaman Usage tiap detik.
// Pertama kali selalu boleh; sesudahnya minimal minIntervalMs (default 15 dtk).
function shouldRefreshQuotaOnUsageActivity(lastTriggerAt, now = Date.now(), minIntervalMs = 15000) {
  if (!lastTriggerAt) return true;
  return (now - Number(lastTriggerAt)) >= Math.max(0, Number(minIntervalMs) || 0);
}

// Polling scrape sampai angka kuota muncul (SPA butuh waktu render /
// fetch data Usage lewat API setelah did-finish-load). scrapeFn() harus
// mengembalikan { ok, url, text } atau throw. onEmpty(round) dipanggil
// tiap ronde kosong — dipakai main.js untuk sekali klik tab Penggunaan.
// Kembalikan { parsed, url, attempts } (attempts = hasil selectQuota...,
// tapi tiap ronde dicatat agar diagnosa tahu ronde mana yang kosong).
async function pollScrapeForQuota(scrapeFn, provider = 'muse', opts = {}) {
  const maxWaitMs = Math.max(1000, Math.min(30000, Number(opts.maxWaitMs) || 10000));
  const intervalMs = Math.max(250, Math.min(5000, Number(opts.intervalMs) || 1000));
  const onEmpty = typeof opts.onEmpty === 'function' ? opts.onEmpty : null;
  const deadline = Date.now() + maxWaitMs;
  const attempts = [];
  let round = 0;
  for (;;) {
    round += 1;
    let res = null;
    let error = '';
    try {
      res = await scrapeFn();
    } catch (e) {
      error = String((e && e.message) || e || 'scrape gagal');
    }
    const text = res && typeof res.text === 'string' ? res.text : '';
    const url = (res && (res.finalUrl || res.url)) || '';
    const parsed = text ? parseWebQuotaText(text, provider) : null;
    const pct = parsed && typeof parsed.pct === 'number' ? parsed.pct : null;
    attempts.push({ url, finalUrl: url, text, pct, error });
    if (pct !== null) return { parsed, url, attempts };
    if (Date.now() >= deadline) return { parsed: null, url, attempts };
    if (onEmpty) {
      try { await onEmpty(round); } catch (_) { /* klik tab opsional, jangan gagalkan polling */ }
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

// ---------- Kuota dari JSON subscription.usage (v0.4.4-dev) ----------
// Pemetaan objek `subscription.usage` dari traffic muse.ai ke detail kuota
// — adaptasi `mapMuseSub` dari muse-switcher (MIT, lucaisgrowing), ditulis
// ulang dalam gaya HaeMuse + label Indonesia. Field JSON-nya fakta
// (nama field yang dipakai aplikasi muse.ai sendiri), bukan karya cipta.
// Dipakai dua tempat: (1) di main process, untuk hasil
// `window.__haeQuotaDetail` yang dibaca probe 5-detik; (2) versi ringkas
// yang sama tertanam di quotaInterceptScript() untuk jalan di dalam slot.
function mapSubscriptionUsage(node) {
  if (!node || typeof node !== 'object') return null;
  const s = (node.subscription && typeof node.subscription === 'object' && node.subscription.usage)
    ? node.subscription : node;
  const u = s.usage;
  if (!u || typeof u !== 'object') return null;
  if (!('state' in u) && !('percentUsed' in u) && !('percent_used' in u) &&
      !('quotaStatus' in u) && !('quota_status' in u)) return null;
  const subType = s.subscriptionType || s.subscription_type || '';
  const tierName = (s.tier && typeof s.tier.name === 'string' && s.tier.name.trim()) || '';
  const planLabel = (typeof s.usageRowLabel === 'string' && s.usageRowLabel.trim()) ||
    (typeof s.usage_row_label === 'string' && s.usage_row_label.trim()) ||
    tierName || (subType === 'PAID' ? 'Paket berbayar' : subType === 'FREE' ? 'Paket gratis' : 'Paket dasar');
  const rawPct = typeof u.percentUsed === 'number' ? u.percentUsed : u.percent_used;
  const qStatus = u.quotaStatus || u.quota_status || '';
  let planUsedPercent = null;
  if (u.state !== 'UNLIMITED' && typeof rawPct === 'number' && Number.isFinite(rawPct)) {
    planUsedPercent = Math.max(0, Math.min(100, Math.round(rawPct)));
  } else if (qStatus === 'DEPLETED') {
    planUsedPercent = 100;
  }
  const rawVal = (typeof s.usageRowValueLabel === 'string' && s.usageRowValueLabel.trim()) ||
    (typeof s.usage_row_value_label === 'string' && s.usage_row_value_label.trim()) || '';
  const planValue = rawVal || (u.state === 'UNLIMITED' ? 'Tanpa batas'
    : planUsedPercent !== null ? ('Sudah dipakai ' + planUsedPercent + '%')
    : qStatus === 'DEPLETED' ? 'Sudah habis'
    : qStatus === 'LOW' ? 'Hampir habis' : 'Kuota cukup');
  const rawReset = u.resetsAt ?? u.resets_at;
  const resetsAtMs = typeof rawReset === 'number' && rawReset > 1000000000
    ? (rawReset > 100000000000 ? rawReset : rawReset * 1000) : null;
  let planSubtext = (typeof s.statusSubtitle === 'string' && s.statusSubtitle.trim()) ||
    (typeof s.usageRowFooter === 'string' && s.usageRowFooter.trim()) || null;
  if (!planSubtext && resetsAtMs) {
    const d = formatResetId(resetsAtMs);
    if (d) planSubtext = 'Reset ' + d;
  }
  const topupVal = (typeof s.topupRowValueLabel === 'string' && s.topupRowValueLabel.trim()) || '';
  const topupBal = typeof s.topupBalance === 'number' ? s.topupBalance : s.topup_balance;
  const topupTot = typeof s.topupTotal === 'number' ? s.topupTotal : s.topup_total;
  let extraLabel = null, extraValue = null, extraSubtext = null, extraUsedPercent = null;
  if (topupVal || (typeof topupTot === 'number' && topupTot > 0)) {
    extraLabel = (typeof s.topupRowLabel === 'string' && s.topupRowLabel.trim()) || 'Token tambahan';
    if (typeof topupTot === 'number' && topupTot > 0 && typeof topupBal === 'number') {
      extraUsedPercent = Math.max(0, Math.min(100, Math.round(((topupTot - topupBal) / topupTot) * 100)));
    } else if (topupVal) {
      const mp = topupVal.match(/(\d{1,3})\s*%/);
      if (mp) extraUsedPercent = Math.max(0, Math.min(100, parseInt(mp[1], 10)));
    }
    extraValue = topupVal || (extraUsedPercent !== null ? ('Sudah dipakai ' + extraUsedPercent + '%') : null);
    extraSubtext = 'Tidak kedaluwarsa';
  }
  return { planLabel, planValue, planSubtext, planUsedPercent, extraLabel, extraValue, extraSubtext, extraUsedPercent, resetsAtMs };
}

// Detail mapSubscriptionUsage -> bentuk yang sama dengan parseUsageJson,
// supaya bisa masuk pipeline yang SAMA (applyWebQuota -> pushState).
function subscriptionDetailToQuota(detail) {
  const empty = { pct: null, resetText: '', additionalTokensText: '' };
  if (!detail || typeof detail !== 'object') return empty;
  const out = { ...empty };
  if (typeof detail.planUsedPercent === 'number') out.pct = detail.planUsedPercent;
  if (typeof detail.planSubtext === 'string' && detail.planSubtext.trim()) {
    out.resetText = detail.planSubtext.trim();
  } else if (typeof detail.resetsAtMs === 'number') {
    const d = formatResetId(detail.resetsAtMs);
    if (d) out.resetText = 'Reset ' + d;
  }
  if (detail.extraValue) {
    out.additionalTokensText = detail.extraLabel
      ? (detail.extraLabel + ': ' + detail.extraValue) : String(detail.extraValue);
  }
  return out;
}

// Cari node `subscription.usage` di dalam payload JSON apa pun (RSC /
// server action / REST) — rekursif, kedalaman maks 10, lewati key isi
// percakapan/integrasi (pola inspectNode muse-switcher).
const FIND_USAGE_SKIP_KEYS = new Set([
  'messages', 'message', 'conversation', 'conversations', 'turns', 'history',
  'content', 'contents', 'prompt', 'prompts', 'choices', 'parts',
  'integrations', 'integration', 'connectors', 'connector',
  'connected_accounts', 'connectedAccounts', 'linked_accounts', 'linkedAccounts',
  'mailboxes', 'mailbox', 'gmail', 'smtp', 'imap',
  'connections', 'connection', 'apps', 'tools', 'plugins', 'mcp', 'mcp_servers', 'mcpServers',
  'channels', 'channel', 'webhooks', 'recipients', 'senders', 'emails',
]);

function findSubscriptionUsage(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 10) return null;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length && i < 30; i++) {
      const found = findSubscriptionUsage(obj[i], depth + 1);
      if (found) return found;
    }
    return null;
  }
  const hasUsage = (node) => node && typeof node === 'object' &&
    ('state' in node || 'percentUsed' in node || 'percent_used' in node ||
     'quotaStatus' in node || 'quota_status' in node);
  if (obj.subscription && typeof obj.subscription === 'object' && hasUsage(obj.subscription.usage)) return obj;
  if (hasUsage(obj.usage)) return obj;
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length && i < 40; i++) {
    const k = keys[i];
    if (FIND_USAGE_SKIP_KEYS.has(k)) continue;
    const v = obj[k];
    if (v && typeof v === 'object') {
      const found = findSubscriptionUsage(v, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

// Wrapper fetch/XHR di dalam slot (adaptasi inti `runtimeInitJs`
// muse-switcher, ditulis ulang ringkas): setiap respons di-clone, dicek
// kata kunci kuota, di-parse, lalu detailnya disimpan ke
// `window.__haeQuotaDetail` + cache localStorage — main process membacanya
// lewat probe 5-detik. Menangkap JUGA payload yang URL-nya tidak cocok
// pola endpoint usage (RSC/server action), yang dilewatkan jalur
// webRequest.onCompleted v0.4.3. Idempotent (guard __haeQuotaInterceptInstalled).
function quotaInterceptScript() {
  return `(() => {
    try {
      if (window.__haeQuotaInterceptInstalled) return { ok: true, already: true };
      // https wajib, kecuali loopback http (fixture tes VM di 127.0.0.1) —
      // wrapper hanya membaca respons + simpan lokal, tidak ada exfiltrasi.
      const isLoopback = /^(127\\.0\\.0\\.1|localhost|\\[::1\\])$/.test(location.hostname || '');
      if (location.protocol !== 'https:' && !(location.protocol === 'http:' && isLoopback)) return { ok: false, reason: 'bukan-https' };
      if (window !== window.top) return { ok: false, reason: 'bukan-top-frame' };
      window.__haeQuotaInterceptInstalled = true;
      const mapSub = (node) => {
        if (!node || typeof node !== 'object') return null;
        const s = (node.subscription && typeof node.subscription === 'object' && node.subscription.usage) ? node.subscription : node;
        const u = s.usage;
        if (!u || typeof u !== 'object') return null;
        if (!('state' in u) && !('percentUsed' in u) && !('percent_used' in u) && !('quotaStatus' in u) && !('quota_status' in u)) return null;
        const subType = s.subscriptionType || s.subscription_type || '';
        const tierName = (s.tier && typeof s.tier.name === 'string' && s.tier.name.trim()) || '';
        const planLabel = (typeof s.usageRowLabel === 'string' && s.usageRowLabel.trim()) || (typeof s.usage_row_label === 'string' && s.usage_row_label.trim()) || tierName || (subType === 'PAID' ? 'Paket berbayar' : subType === 'FREE' ? 'Paket gratis' : 'Paket dasar');
        const rawPct = typeof u.percentUsed === 'number' ? u.percentUsed : u.percent_used;
        const qStatus = u.quotaStatus || u.quota_status || '';
        let planUsedPercent = null;
        if (u.state !== 'UNLIMITED' && typeof rawPct === 'number' && Number.isFinite(rawPct)) planUsedPercent = Math.max(0, Math.min(100, Math.round(rawPct)));
        else if (qStatus === 'DEPLETED') planUsedPercent = 100;
        const rawVal = (typeof s.usageRowValueLabel === 'string' && s.usageRowValueLabel.trim()) || (typeof s.usage_row_value_label === 'string' && s.usage_row_value_label.trim()) || '';
        const planValue = rawVal || (u.state === 'UNLIMITED' ? 'Tanpa batas' : planUsedPercent !== null ? ('Sudah dipakai ' + planUsedPercent + '%') : qStatus === 'DEPLETED' ? 'Sudah habis' : qStatus === 'LOW' ? 'Hampir habis' : 'Kuota cukup');
        const rawReset = u.resetsAt != null ? u.resetsAt : u.resets_at;
        const resetsAtMs = typeof rawReset === 'number' && rawReset > 1000000000 ? (rawReset > 100000000000 ? rawReset : rawReset * 1000) : null;
        let planSubtext = (typeof s.statusSubtitle === 'string' && s.statusSubtitle.trim()) || (typeof s.usageRowFooter === 'string' && s.usageRowFooter.trim()) || null;
        if (!planSubtext && resetsAtMs) { const d = new Date(resetsAtMs); if (!Number.isNaN(d.getTime())) planSubtext = 'Reset ' + d.getDate() + ' ' + ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][d.getMonth()]; }
        const topupVal = (typeof s.topupRowValueLabel === 'string' && s.topupRowValueLabel.trim()) || '';
        const topupBal = typeof s.topupBalance === 'number' ? s.topupBalance : s.topup_balance;
        const topupTot = typeof s.topupTotal === 'number' ? s.topupTotal : s.topup_total;
        let extraLabel = null, extraValue = null, extraUsedPercent = null;
        if (topupVal || (typeof topupTot === 'number' && topupTot > 0)) {
          extraLabel = (typeof s.topupRowLabel === 'string' && s.topupRowLabel.trim()) || 'Token tambahan';
          if (typeof topupTot === 'number' && topupTot > 0 && typeof topupBal === 'number') extraUsedPercent = Math.max(0, Math.min(100, Math.round(((topupTot - topupBal) / topupTot) * 100)));
          else if (topupVal) { const mp = topupVal.match(/(\\d{1,3})\\s*%/); if (mp) extraUsedPercent = Math.max(0, Math.min(100, parseInt(mp[1], 10))); }
          extraValue = topupVal || (extraUsedPercent !== null ? ('Sudah dipakai ' + extraUsedPercent + '%') : null);
        }
        return { planLabel, planValue, planSubtext, planUsedPercent, extraLabel, extraValue, extraUsedPercent, resetsAtMs };
      };
      const SKIP = new Set(['messages','message','conversation','conversations','turns','history','content','contents','prompt','prompts','choices','parts','integrations','integration','connectors','connector','connected_accounts','connectedAccounts','linked_accounts','linkedAccounts','mailboxes','mailbox','gmail','smtp','imap','connections','connection','apps','tools','plugins','mcp','mcp_servers','mcpServers','channels','channel','webhooks','recipients','senders','emails']);
      const findUsage = (obj, depth) => {
        if (!obj || typeof obj !== 'object' || depth > 10) return null;
        if (Array.isArray(obj)) { for (let i = 0; i < obj.length && i < 30; i++) { const f = findUsage(obj[i], depth + 1); if (f) return f; } return null; }
        const hasUsage = (n) => n && typeof n === 'object' && ('state' in n || 'percentUsed' in n || 'percent_used' in n || 'quotaStatus' in n || 'quota_status' in n);
        if (obj.subscription && typeof obj.subscription === 'object' && hasUsage(obj.subscription.usage)) return obj;
        if (hasUsage(obj.usage)) return obj;
        const keys = Object.keys(obj);
        for (let i = 0; i < keys.length && i < 40; i++) {
          const k = keys[i];
          if (SKIP.has(k)) continue;
          const v = obj[k];
          if (v && typeof v === 'object') { const f = findUsage(v, depth + 1); if (f) return f; }
        }
        return null;
      };
      const saveDetail = (detail) => {
        if (!detail || !detail.planLabel) return;
        detail.fetchedAt = Date.now();
        window.__haeQuotaDetail = detail;
        try { localStorage.setItem('__hae_cached_quota_detail__', JSON.stringify(detail)); } catch (_) {}
      };
      const inspectText = (txt) => {
        if (typeof txt !== 'string' || txt.length < 2 || txt.length > 600000) return;
        if (!/percentUsed|percent_used|quotaStatus|quota_status|usageRowValueLabel|usage_row_value_label|topupBalance|topup_balance|subscription|usage/i.test(txt)) return;
        try { const node = findUsage(JSON.parse(txt), 0); if (node) { const m = mapSub(node); if (m) saveDetail(m); return; } } catch (_) {}
        const lines = txt.split('\\n');
        for (let i = 0; i < lines.length && i < 400; i++) {
          const idx = lines[i].indexOf(':');
          if (idx > 0 && idx < 16) {
            const rest = lines[i].slice(idx + 1).trim();
            if (rest.startsWith('{') || rest.startsWith('[')) {
              try { const node = findUsage(JSON.parse(rest), 0); if (node) { const m = mapSub(node); if (m) saveDetail(m); } } catch (_) {}
            }
          }
        }
      };
      try {
        const cached = localStorage.getItem('__hae_cached_quota_detail__');
        if (cached) { const d = JSON.parse(cached); if (d && d.planLabel) window.__haeQuotaDetail = d; }
      } catch (_) {}
      if (typeof window.fetch === 'function') {
        const origFetch = window.fetch.bind(window);
        window.fetch = function(input, init) {
          const p = origFetch(input, init);
          try {
            p.then((resp) => {
              try {
                if (!resp || !resp.clone) return;
                resp.clone().text().then(inspectText).catch(() => {});
              } catch (_) {}
            }).catch(() => {});
          } catch (_) {}
          return p;
        };
      }
      if (typeof window.XMLHttpRequest === 'function') {
        const origOpen = window.XMLHttpRequest.prototype.open;
        const origSend = window.XMLHttpRequest.prototype.send;
        window.XMLHttpRequest.prototype.open = function(method, url) {
          try { this.__haeUrl = String(url || ''); } catch (_) {}
          return origOpen.apply(this, arguments);
        };
        window.XMLHttpRequest.prototype.send = function() {
          try {
            this.addEventListener('load', function() {
              try { inspectText(this.responseText || ''); } catch (_) {}
            });
          } catch (_) {}
          return origSend.apply(this, arguments);
        };
      }
      return { ok: true, already: false };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  })()`;
}

module.exports = {
  FIVE_HOUR_MS,
  DAY_MS,
  WEEK_MS,
  REASONING_EFFORTS,
  MOTION_LEVELS,
  AUTO_APPROVE_TOGGLEABLE,
  AUTO_APPROVE_ALWAYS_MANUAL,
  normalizeAutoApprovePolicy,
  detectSensitiveAction,
  evaluateAutoApprove,
  formatCountdown,
  parseWebQuotaText,
  nextWindowResetTs,
  getAccountQuotaSummary,
  normalizeMonitor,
  recordActivity,
  getSevenDaySeries,
  getThirtyDayHeatmap,
  getAccountWorkStatus,
  computeMonitorSummary,
  getModelBadge,
  getModelAccentColor,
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
  formatScheduleLabel,
  looksLikeUsagePage,
  looksLikeLoginPage,
  looksLikeUsageApiUrl,
  parseUsageJson,
  mapSubscriptionUsage,
  subscriptionDetailToQuota,
  findSubscriptionUsage,
  quotaInterceptScript,
  shouldRefreshQuotaOnUsageActivity,
  normalizeQuotaDiag,
  buildQuotaDiag,
  summarizeQuotaDiag,
  selectQuotaFromScrapes,
  pollScrapeForQuota,
};
