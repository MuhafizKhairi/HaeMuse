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

function formatTopupTokens(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return '';
  const fmt = (val, unit) => {
    const r = Math.round(val * 10) / 10;
    return `${r} ${unit} token`;
  };
  if (n >= 1_000_000_000) return fmt(n / 1_000_000_000, 'B');
  if (n >= 1_000_000) return fmt(n / 1_000_000, 'M');
  if (n >= 1_000) return fmt(n / 1_000, 'K');
  return `${Math.round(n)} token`;
}

// Potong teks dialog/panel Usage dari baris Usage/Penggunaan sampai
// Language/Bahasa (adopsi _parse_quota muse2api, MIT) agar teks luar dialog
// tidak ikut ter-parse sebagai %.
function sliceUsageDialogSection(rawText) {
  const src = String(rawText || '');
  const lines = src.split(/\r?\n/);
  let start = -1;
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].replace(/\s+/g, ' ').trim();
    if (start === -1 && /^(usage|penggunaan|用量|使用量)$/i.test(t)) {
      start = i;
      continue;
    }
    if (start !== -1 && i > start && /^(language|bahasa|语言|語言|appearance|tampilan|account|akun|sign\s*out|keluar)$/i.test(t)) {
      end = i;
      break;
    }
  }
  if (start === -1) return src;
  return lines.slice(start, end).join('\n');
}

function parseWebQuotaText(bodyText, provider = 'muse') {
  const prov = WEB_PROVIDERS[provider] ? provider : 'muse';
  const empty = {
    pct: null, fiveHourPct: null, weeklyPct: null,
    resetText: '', fiveHourReset: '', weeklyReset: '',
    additionalTokensText: '', extraUsedPercent: null,
  };
  if (prov === 'gemini') return empty;
  const rawText = sliceUsageDialogSection(String(bodyText || ''));
  const text = rawText.replace(/\s+/g, ' ').trim();
  if (!text) return empty;

  let pct = null;
  let fiveHourPct = null;
  let weeklyPct = null;
  let resetText = '';
  let fiveHourReset = '';
  let weeklyReset = '';
  let additionalTokensText = '';
  let extraUsedPercent = null;

  // Pisahkan bagian utama vs bagian "Token tambahan" / "Additional tokens"
  // (adopsi pemisah paket vs tambahan muse2api, MIT): % utama dan % tambahan
  // TIDAK BOLEH tertukar, dan token tambahan tetap terbaca walau % utama 100%.
  const extraSplitIdx = text.search(/token tambahan|additional\s+(?:tokens?|credits?)|extra\s+(?:tokens?|credits?)|额外/i);
  const extraSlice = extraSplitIdx >= 0 ? text.slice(extraSplitIdx) : '';
  if (extraSlice) {
    const extraPctM = extraSlice.match(/(\d{1,3})\s*%/);
    if (extraPctM) {
      const ev = Number(extraPctM[1]);
      if (ev >= 0 && ev <= 100) extraUsedPercent = ev;
    }
    const extraRemM = extraSlice.match(/\(\s*sisa\s+([\d.,]+\s*[KMB]?\s*token[s]?)\s*\)/i)
      || extraSlice.match(/sisa\s+([\d.,]+\s*[KMB]?\s*token[s]?)/i)
      || extraSlice.match(/\(\s*(?:remaining|sisa)\s+([\d.,]+\s*[KMB]?\s*token[s]?)\s*\)/i)
      || extraSlice.match(/\(\s*([\d.,]+\s*[KMBG]?\s*token[s]?)\s+left\s*\)/i)
      || extraSlice.match(/([\d.,]+\s*[KMBG]?\s*token[s]?)\s+left/i);
    const remStr = extraRemM ? extraRemM[1].replace(/\s+/g, ' ').trim() : '';
    if (extraUsedPercent !== null && remStr) {
      additionalTokensText = `Token tambahan ${extraUsedPercent}% (sisa ${remStr})`;
    } else if (remStr) {
      additionalTokensText = `Token tambahan (sisa ${remStr})`;
    } else if (extraUsedPercent !== null) {
      additionalTokensText = `Token tambahan ${extraUsedPercent}%`;
    }
  }

  // Pola Indonesia halaman Usage Muse (bukti 12 Des 22:15 WIB):
  // "Paket gratis 86% digunakan" / "Batas mingguan diatur ulang pada 14 Des".
  // Kata kunci ada SETELAH % ("digunakan"), bukan sebelumnya — regex lama
  // (keyword sebelum %) tidak pernah cocok di sini.
  const mainRaw = (() => {
    const idx = rawText.search(/token tambahan|additional\s+(?:tokens?|credits?)|extra\s+(?:tokens?|credits?)|额外/i);
    return idx >= 0 ? rawText.slice(0, idx) : rawText;
  })();
  const mainText = mainRaw.replace(/\s+/g, ' ').trim();
  const lines = mainRaw.split(/\r?\n+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const usedRe = /(\d{1,3})\s*%\s*(digunakan|terpakai|used|remaining|tersisa|已用)/i;
  // Bagian "Token tambahan" BUKAN kuota utama — potong teks di kata itu,
  // jangan buang seluruh baris (teks rata satu baris mengandung keduanya).
  const beforeExtra = (l) => String(l).split(/tambahan|additional|extra|add-on|额外/i)[0];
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
    if (!/(paket|plan|gratis|free|mingguan|weekly|免费|付费)/i.test(l)) continue;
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

  const m5 = mainText.match(/(?:5[\s-]?(?:hour|hr|h|jam)|session)[^.%]{0,40}?(\d{1,3})\s*%/i);
  if (m5) {
    const v = Number(m5[1]);
    if (v >= 0 && v <= 100) fiveHourPct = v;
  }

  const mw = mainText.match(/(?:weekly|mingguan|7[\s-]?day)[^.%]{0,40}?(\d{1,3})\s*%/i)
    || mainText.match(/(\d{1,3})\s*%\s*(?:of\s+)?(?:weekly|mingguan)/i);
  if (mw && !/tambahan|additional|extra/i.test(mw[0])) {
    const v = Number(mw[1]);
    if (v >= 0 && v <= 100) weeklyPct = v;
  }

  // Fallback lama (Inggris) — hanya kalau pola Indonesia di atas belum ketemu,
  // dan JANGAN pernah ambil angka dari baris "Token tambahan".
  if (pct === null && prov === 'claude') {
    const m1 = mainText.match(/(?:weekly|mingguan|usage|limit|used|terpakai|remaining|tersisa)[^.%]{0,40}?(\d{1,3})\s*%/i)
      || mainText.match(/(\d{1,3})\s*%\s*(?:used|remaining|terpakai|tersisa|of weekly|weekly)/i);
    if (m1 && !/tambahan|additional|extra/i.test(m1[0])) {
      const v = Number(m1[1]);
      if (v >= 0 && v <= 100) pct = v;
    }
  } else if (pct === null) {
    const m = mainText.match(/(?:quota|kuota|usage|token|credit|kredit|limit|terpakai|tersisa)[^.%]{0,36}?(\d{1,3})\s*%/i);
    if (m && !/tambahan|additional|extra/i.test(m[0])) {
      const v = Number(m[1]);
      if (v >= 0 && v <= 100) pct = v;
    }
  }

  if (pct === null) pct = weeklyPct ?? fiveHourPct;
  // Kuota yang terbaca di halaman Usage Muse adalah batas MINGGUAN
  // ("Batas mingguan diatur ulang pada 14 Des") — samakan weeklyPct.
  if (weeklyPct === null && pct !== null && /mingguan|weekly|每周/i.test(mainText)) weeklyPct = pct;

  // Reset Indonesia/Inggris: "Batas mingguan diatur ulang pada 14 Des" / "Weekly limit resets on Dec 16".
  const mri = mainText.match(/(?:diatur ulang|direset|reset(?:s)?)\s+(?:pada|on|in|at)?\s*([0-9]{1,2}\s*[A-Za-zÀ-ÿ]{3,9}(?:\s+\d{2,4})?|[A-Za-zÀ-ÿ]{3,9}\s+[0-9]{1,2}(?:,?\s+\d{2,4})?)/i);
  if (mri) {
    resetText = 'Reset ' + mri[1].replace(/\s+/g, ' ').trim();
    if (!weeklyReset) weeklyReset = mri[1].replace(/\s+/g, ' ').trim();
  } else {
    const mr = mainText.match(/(?:resets?|reset)\s+(?:in\s+|at\s+|on\s+)?([A-Za-z0-9:., ]{2,28})/i);
    if (mr) resetText = 'Reset ' + mr[1].trim();
  }
  const mr5 = mainText.match(/(?:5[\s-]?(?:hour|hr|h|jam)|session)[^.]{0,50}?(?:resets?|reset)\s+(?:in\s+|at\s+)?([A-Za-z0-9:., ]{2,20})/i);
  if (mr5) fiveHourReset = mr5[1].trim();
  const mrw = mainText.match(/(?:weekly|mingguan)[^.]{0,50}?(?:resets?|reset)\s+(?:in\s+|at\s+|on\s+)?([A-Za-z0-9:., ]{2,24})/i);
  if (mrw) weeklyReset = mrw[1].trim();

  return {
    pct, fiveHourPct, weeklyPct,
    resetText, fiveHourReset, weeklyReset,
    additionalTokensText, extraUsedPercent,
  };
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

    const resetShort = resetEst.replace(/^Reset\s+/i, '');
    return {
      state: stale ? 'stale' : 'known',
      health,
      hero: `${primaryPct}%`,
      sub: stale ? (ageLabel || 'basi') : (resetEst || q.statusText || 'terbaca'),
      usedPct: primaryPct,
      fiveHourPct,
      fiveHourReset: q.fiveHourReset || resetShort || '?',
      weeklyPct,
      weeklyReset: q.weeklyReset || resetShort || '?',
      additionalTokensText: typeof q.additionalTokensText === 'string' ? q.additionalTokensText : '',
      extraUsedPercent: typeof q.extraUsedPercent === 'number' ? q.extraUsedPercent : null,
      topupBalance: typeof q.topupBalance === 'number' ? q.topupBalance : null,
      topupTotal: typeof q.topupTotal === 'number' ? q.topupTotal : null,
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
    additionalTokensText: typeof q.additionalTokensText === 'string' ? q.additionalTokensText : '',
    extraUsedPercent: typeof q.extraUsedPercent === 'number' ? q.extraUsedPercent : null,
    topupBalance: typeof q.topupBalance === 'number' ? q.topupBalance : null,
    topupTotal: typeof q.topupTotal === 'number' ? q.topupTotal : null,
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
const USAGE_API_EXCLUDE_RE = /\/(api\/chat|completions?|messages?|stream|generate|threads?\/[^/]+\/messages)(\/|$|\?|#)/i;

function looksLikeUsageApiUrl(url) {
  const u = String(url || '');
  if (!u) return false;
  if (USAGE_API_EXCLUDE_RE.test(u)) return false;
  return USAGE_API_URL_RE.test(u);
}

// Next.js App Router (muse.ai): server action `fetchSubscriptionAction` dikirim
// sebagai POST ke URL halaman itu sendiri (mis. https://muse.ai/ atau /settings)
// dengan header `Next-Action` dan/atau respons `text/x-component`, sementara
// RSC flight memakai query `?_rsc=`. Gate lama hanya mencocokkan path
// `/usage|/subscription` sehingga POST server action tidak pernah tertangkap.
function looksLikeRscOrServerAction(details) {
  if (!details || typeof details !== 'object') return false;
  const url = String(details.url || '');
  if (!url || USAGE_API_EXCLUDE_RE.test(url)) return false;
  if (/[?&]_rsc=/.test(url)) return true;
  const hasHeader = (hdrs, name, valRe) => {
    if (!hdrs || typeof hdrs !== 'object') return false;
    for (const k of Object.keys(hdrs)) {
      if (k.toLowerCase() !== name) continue;
      const v = Array.isArray(hdrs[k]) ? hdrs[k].join(', ') : String(hdrs[k] || '');
      if (!valRe || valRe.test(v)) return true;
    }
    return false;
  };
  if (hasHeader(details.requestHeaders, 'next-action')) return true;
  if (hasHeader(details.responseHeaders, 'content-type', /text\/x-component/i)) return true;
  if (hasHeader(details.responseHeaders, 'x-action-revalidated')) return true;
  if (String(details.method || '').toUpperCase() === 'POST') {
    try {
      const u = new URL(url);
      const p = u.pathname || '/';
      if (p === '/' || /^\/(settings|account|billing|c\/[^/]+|chat\/[^/]+)\/?$/i.test(p)) {
        return true;
      }
    } catch (_) {}
  }
  return false;
}

function looksLikeUsageNetworkEvent(details) {
  if (!details || typeof details !== 'object') return false;
  if (details.resourceType && details.resourceType !== 'xhr' && details.resourceType !== 'fetch') return false;
  const url = String(details.url || '');
  if (!url || USAGE_API_EXCLUDE_RE.test(url)) return false;
  return looksLikeUsageApiUrl(url) || looksLikeRscOrServerAction(details);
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
  const qs = String(obj.quotaStatus || obj.quota_status || '').toUpperCase();
  if (qs === 'DEPLETED') return 100;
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
    const ms = raw > 100000000000 ? raw : raw * 1000;
    const asDate = formatResetId(ms);
    return asDate ? 'Reset ' + asDate : '';
  }
  return '';
}

function formatTopupSummary({ label, valueLabel, balance, total, usedPercent }) {
  const lab = (typeof label === 'string' && label.trim()) || 'Token tambahan';
  let pct = typeof usedPercent === 'number' && Number.isFinite(usedPercent)
    ? Math.max(0, Math.min(100, Math.round(usedPercent))) : null;
  if (pct === null && typeof total === 'number' && total > 0 && typeof balance === 'number') {
    pct = Math.max(0, Math.min(100, Math.round(((total - balance) / total) * 100)));
  }
  const val = typeof valueLabel === 'string' ? valueLabel.trim() : '';
  if (pct === null && val) {
    const mp = val.match(/(\d{1,3})\s*%/);
    if (mp) pct = Math.max(0, Math.min(100, parseInt(mp[1], 10)));
  }
  const balFmt = typeof balance === 'number' && Number.isFinite(balance) && balance >= 0
    ? formatTopupTokens(balance) : '';
  let text = '';
  if (val) {
    if (balFmt && balance >= 1000 && !/sisa|left|remaining|token/i.test(val)) {
      text = `${lab} ${val} (sisa ${balFmt})`;
    } else if (/^\d{1,3}\s*%/.test(val)) {
      text = `${lab} ${val}`;
    } else if (val.toLowerCase().startsWith(lab.toLowerCase())) {
      text = val;
    } else {
      text = `${lab}: ${val}`;
    }
  } else if (balFmt) {
    text = pct !== null ? `${lab} ${pct}% (sisa ${balFmt})` : `${lab} (sisa ${balFmt})`;
  } else if (pct !== null) {
    text = `${lab} ${pct}%`;
  }
  return { text, extraUsedPercent: pct };
}

// Ekstrak objek yang mengandung `subscription.usage` dari teks bebas
// (JSON mentah, RSC flight `1:{...}`, `self.__next_f.push([1,"..."])`,
// maupun inline <script> JS yang mencampur kode + JSON).
function extractBalancedJsonAt(str, openIdx) {
  if (openIdx < 0 || str[openIdx] !== '{') return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  const maxEnd = Math.min(str.length, openIdx + 250000);
  for (let i = openIdx; i < maxEnd; i++) {
    const ch = str[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return str.slice(openIdx, i + 1);
    }
  }
  return null;
}

function extractEmbeddedQuotaFromText(txt, depth = 0) {
  if (typeof txt !== 'string' || !txt || txt.length > 800000 || depth > 2) return null;
  const MARK = /percentUsed|percent_used|quotaStatus|quota_status|usageRowValueLabel|usage_row_value_label|topupBalance|topup_balance/i;
  if (!MARK.test(txt)) return null;

  // 1) JSON utuh
  try {
    const o = JSON.parse(txt);
    if (o && typeof o === 'object') {
      const f = findSubscriptionUsage(o);
      if (f) return f;
    }
  } catch (_) {}

  // 2) Baris RSC flight (`1:{...}` / `a:["$",...]`)
  const lines = txt.split(/\r?\n/);
  for (let i = 0; i < lines.length && i < 600; i++) {
    const line = lines[i];
    if (!MARK.test(line)) continue;
    const idx = line.indexOf(':');
    if (idx > 0 && idx < 20) {
      const rest = line.slice(idx + 1).trim();
      if (rest.startsWith('{') || rest.startsWith('[')) {
        try {
          const o = JSON.parse(rest);
          const f = findSubscriptionUsage(o);
          if (f) return f;
        } catch (_) {}
      }
    }
  }

  // 3) Next.js App Router: self.__next_f.push([1, "...escaped JSON..."])
  if (depth === 0 && /\\"/.test(txt)) {
    const pushRe = /__next_f\.push\(\s*\[\s*\d+\s*,\s*"((?:[^"\\]|\\.)*)"\s*\]\s*\)/g;
    let pm;
    while ((pm = pushRe.exec(txt)) !== null) {
      if (!MARK.test(pm[1])) continue;
      try {
        const decoded = JSON.parse('"' + pm[1] + '"');
        const found = extractEmbeddedQuotaFromText(decoded, depth + 1);
        if (found) return found;
      } catch (_) {}
    }
    // Fallback umum: unescape string ter-escape (mis. inline JS string)
    try {
      const unescaped = txt.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      if (unescaped !== txt) {
        const found = extractEmbeddedQuotaFromText(unescaped, depth + 1);
        if (found) return found;
      }
    } catch (_) {}
  }

  // 4) Balanced brace extraction di sekitar marker `percentUsed`/`quotaStatus`
  const markerRe = /"(?:percentUsed|percent_used|quotaStatus|quota_status)"\s*:/g;
  let mm;
  let best = null;
  while ((mm = markerRe.exec(txt)) !== null) {
    const opens = [];
    let scanDepth = 0;
    let inStr = false;
    for (let i = mm.index - 1; i >= Math.max(0, mm.index - 40000); i--) {
      const ch = txt[i];
      if (ch === '"' && txt[i - 1] !== '\\') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === '}') scanDepth++;
      else if (ch === '{') {
        if (scanDepth === 0) {
          opens.push(i);
          if (opens.length >= 4) break;
        } else {
          scanDepth--;
        }
      }
    }
    // Coba dari kurung terluar dulu supaya field sibling (`topupBalance`,
    // `usageRowValueLabel`, `subscription`) ikut terbawa utuh.
    for (let k = opens.length - 1; k >= 0; k--) {
      const slice = extractBalancedJsonAt(txt, opens[k]);
      if (!slice) continue;
      try {
        const parsed = JSON.parse(slice);
        const found = findSubscriptionUsage(parsed);
        if (found) {
          const s = (found.subscription && typeof found.subscription === 'object') ? found.subscription : found;
          if (s.topupBalance != null || s.topup_balance != null || s.topupTotal != null || found.subscription) {
            return found;
          }
          if (!best) best = found;
        }
      } catch (_) {}
    }
    if (best) return best;
  }

  return best;
}

// Parse payload JSON endpoint usage/subscription — bentuknya belum tentu
// sama antar provider, jadi dukung beberapa bentuk umum. Kembalikan bentuk
// yang SAMA dengan parseWebQuotaText supaya applyWebQuota bisa dipakai
// langsung (satu pipeline, satu sumber kebenaran untuk sidebar/chat bar/
// dashboard/monitor).
function parseUsageJson(data) {
  const empty = {
    pct: null, fiveHourPct: null, weeklyPct: null,
    resetText: '', fiveHourReset: '', weeklyReset: '',
    additionalTokensText: '', extraUsedPercent: null,
    topupBalance: null, topupTotal: null,
  };
  let obj = data;
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch (_) {
      obj = extractEmbeddedQuotaFromText(obj);
    }
  }
  if (!obj || typeof obj !== 'object') return empty;
  // Jika objek bersarang (mis. hasil RSC / Next.js props), gali node
  // subscription.usage-nya dulu.
  const nested = (!obj.subscription && !obj.usage && !obj.fiveHour && !obj.weekly && pickPctFromObj(obj) === null)
    ? findSubscriptionUsage(obj) : null;
  if (nested && typeof nested === 'object') obj = nested;

  const sub = obj.subscription && typeof obj.subscription === 'object' ? obj.subscription : null;
  const usage = obj.usage && typeof obj.usage === 'object' ? obj.usage : null;
  const subUsage = sub && sub.usage && typeof sub.usage === 'object' ? sub.usage : null;
  // Kandidat utama: usage paling dalam dulu, lalu subscription, lalu root.
  const main = subUsage || usage || sub || obj;
  const out = { ...empty };
  out.pct = pickPctFromObj(main);
  // Jendela 5-jam & mingguan kalau payload memisahkannya.
  const five = (main && (main.fiveHour || main.five_hour || main.session || main.sessionUsage || main.session_usage))
    || (sub && (sub.fiveHour || sub.five_hour || sub.sessionUsage))
    || (obj.fiveHour || obj.sessionUsage);
  if (five && typeof five === 'object') {
    out.fiveHourPct = pickPctFromObj(five);
    const r5 = pickResetText(five);
    if (r5) out.fiveHourReset = r5.replace(/^Reset\s+/, '');
  }
  const weekly = (main && (main.weekly || main.weeklyUsage || main.weekly_usage || main.sevenDay || main.seven_day))
    || (sub && (sub.weekly || sub.weeklyUsage))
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

  const extra = main.additionalTokens || main.additional_tokens || (sub && (sub.additionalTokens || sub.additional_tokens)) || obj.additionalTokens;
  if (extra && typeof extra === 'object') {
    const rem = extra.remaining ?? extra.remainingTokens ?? extra.left ?? extra.balance;
    const tot = extra.total ?? extra.limit ?? extra.totalTokens;
    if (typeof rem === 'number') {
      out.topupBalance = rem;
      if (typeof tot === 'number') out.topupTotal = tot;
      const fmt = formatTopupSummary({ label: extra.label || 'Token tambahan', balance: rem, total: tot });
      out.additionalTokensText = fmt.text;
      out.extraUsedPercent = fmt.extraUsedPercent;
    } else if (rem !== undefined && rem !== null) {
      out.additionalTokensText = 'Token tambahan (sisa ' + String(rem) + ')';
    }
  }
  // Token tambahan juga bisa duduk di level subscription (bukan bersarang
  // di additionalTokens) — bentuk payload muse.ai asli; format menjadi
  // "Token tambahan 0% (sisa 50 M token)" dan selalu pertahankan walau pct=100.
  if (!out.additionalTokensText) {
    const src = sub || main || obj;
    const tb = (sub && (sub.topupBalance ?? sub.topup_balance))
      ?? (main && (main.topupBalance ?? main.topup_balance))
      ?? (obj && (obj.topupBalance ?? obj.topup_balance));
    const tt = (sub && (sub.topupTotal ?? sub.topup_total))
      ?? (main && (main.topupTotal ?? main.topup_total))
      ?? (obj && (obj.topupTotal ?? obj.topup_total));
    const tv = (src && (src.topupRowValueLabel ?? src.topup_row_value_label))
      ?? (obj && (obj.topupRowValueLabel ?? obj.topup_row_value_label)) ?? '';
    const tl = (src && (src.topupRowLabel ?? src.topup_row_label))
      ?? (obj && (obj.topupRowLabel ?? obj.topup_row_label)) ?? 'Token tambahan';
    if (typeof tb === 'number') out.topupBalance = tb;
    if (typeof tt === 'number') out.topupTotal = tt;
    if (typeof tb === 'number' || (typeof tt === 'number' && tt > 0) || (typeof tv === 'string' && tv.trim())) {
      const fmt = formatTopupSummary({ label: tl, valueLabel: tv, balance: tb, total: tt });
      out.additionalTokensText = fmt.text;
      out.extraUsedPercent = fmt.extraUsedPercent;
    }
  }
  return out;
}

// Parse respons RSC / JSON dari POST server action `fetchSubscriptionAction`
// (adopsi parse_muse_subscription_response ldjx7, Apache-2.0).
function parseRscSubscriptionResponse(bodyText) {
  if (typeof bodyText !== 'string' || !bodyText.trim()) return null;
  const node = extractEmbeddedQuotaFromText(bodyText);
  if (node) {
    const parsed = parseUsageJson(node);
    if (parsed && typeof parsed.pct === 'number') return parsed;
    const mapped = mapSubscriptionUsage(node);
    if (mapped) {
      const q = subscriptionDetailToQuota(mapped);
      if (q && typeof q.pct === 'number') return q;
    }
  }
  const direct = parseUsageJson(bodyText);
  if (direct && typeof direct.pct === 'number') return direct;
  return null;
}

// ---------- Discovery & Direct POST fetchSubscriptionAction (ldjx7, Apache-2.0) ----------
// Dari main process (tanpa perlu webview / hidden view): temukan action ID
// `fetchSubscriptionAction` di bundle JS `/_next/static/*.js` (maks 12 file)
// dan POST langsung ke origin dengan cookie sesi akun.
function extractActionIdFromBundle(jsText) {
  if (typeof jsText !== 'string' || !jsText) return '';
  const needle = 'fetchSubscriptionAction';
  let pos = 0;
  while ((pos = jsText.indexOf(needle, pos)) !== -1) {
    const winStart = Math.max(0, pos - 320);
    const winEnd = Math.min(jsText.length, pos + needle.length + 320);
    const slice = jsText.slice(winStart, winEnd);
    const re = /["']([0-9a-f]{32,64})["']/gi;
    let m;
    let bestId = '';
    let bestDist = Infinity;
    const relNeedle = pos - winStart;
    while ((m = re.exec(slice)) !== null) {
      const dist = Math.abs(m.index - relNeedle);
      if (dist < bestDist) { bestDist = dist; bestId = m[1]; }
    }
    if (bestId) return bestId;
    pos += needle.length;
  }
  return '';
}

function extractNextScriptUrls(htmlText, origin = 'https://muse.ai', maxCount = 12) {
  if (typeof htmlText !== 'string' || !htmlText) return [];
  const base = String(origin || 'https://muse.ai').replace(/\/+$/, '');
  const re = /(?:src|href)=["']([^"']*\/_next\/static\/[^"'\s<>]+\.js(?:\?[^"'\s<>]*)?)["']/gi;
  const seen = new Set();
  const urls = [];
  let m;
  while ((m = re.exec(htmlText)) !== null) {
    let raw = m[1];
    if (raw.startsWith('//')) raw = 'https:' + raw;
    else if (raw.startsWith('/')) raw = base + raw;
    if (!seen.has(raw)) { seen.add(raw); urls.push(raw); }
  }
  // Utamakan chunk app/layout/settings/page (lebih sering memuat server action)
  urls.sort((a, b) => {
    const score = (u) => (/settings|subscription|usage|layout|page|app/i.test(u) ? 0 : 1);
    return score(a) - score(b);
  });
  return urls.slice(0, Math.max(1, maxCount));
}

async function fetchSubscriptionActionDirect({
  origin = 'https://muse.ai',
  cookieHeader = '',
  actionId = '',
  fetchFn = globalThis.fetch,
  timeoutMs = 10000,
} = {}) {
  const base = String(origin || 'https://muse.ai').replace(/\/+$/, '');
  if (typeof fetchFn !== 'function') {
    return { ok: false, parsed: null, actionId: actionId || '', source: 'none', error: 'fetch tidak tersedia' };
  }
  const withTimeout = async (url, init = {}) => {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ac ? setTimeout(() => { try { ac.abort(); } catch (_) {} }, timeoutMs) : null;
    try {
      return await fetchFn(url, ac ? { ...init, signal: ac.signal } : init);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
  const postAction = async (id) => {
    if (!id) return { ok: false, parsed: null, status: 0 };
    const headers = {
      accept: 'text/x-component',
      'content-type': 'text/plain;charset=UTF-8',
      'next-action': id,
      'next-router-state-tree': '%5B%22%22%2C%7B%22children%22%3A%5B%22__PAGE__%22%2C%7B%7D%5D%7D%2Cnull%2Cnull%2Ctrue%5D',
      origin: base,
      referer: `${base}/`,
    };
    if (cookieHeader) headers.cookie = cookieHeader;
    const resp = await withTimeout(`${base}/`, { method: 'POST', headers, body: '[]' });
    const text = await resp.text();
    const parsed = parseRscSubscriptionResponse(text);
    return { ok: !!(parsed && typeof parsed.pct === 'number'), parsed, status: resp.status || 0, rawLen: text.length };
  };

  // 1) Coba action ID yang sudah diketahui/di-cache dulu.
  if (actionId) {
    try {
      const r1 = await postAction(actionId);
      if (r1.ok) {
        return { ok: true, parsed: r1.parsed, actionId, source: 'server-action', error: '' };
      }
    } catch (_) {}
  }

  // 2) Discovery: ambil HTML halaman utama dengan cookie sesi ->
  //    (bonus) cek dulu kalau subscription.usage sudah tertanam di HTML SSR,
  //    kalau belum, scan maks 12 bundle /_next/static/*.js untuk cari action ID.
  let html = '';
  try {
    const hdrs = { accept: 'text/html,application/xhtml+xml' };
    if (cookieHeader) hdrs.cookie = cookieHeader;
    const pageResp = await withTimeout(`${base}/`, { method: 'GET', headers: hdrs });
    if (pageResp && pageResp.ok) html = await pageResp.text();
  } catch (e) {
    return { ok: false, parsed: null, actionId: actionId || '', source: 'none', error: String((e && e.message) || e) };
  }

  if (html) {
    const fromHtml = parseRscSubscriptionResponse(html);
    if (fromHtml && typeof fromHtml.pct === 'number') {
      return { ok: true, parsed: fromHtml, actionId: actionId || '', source: 'ssr-html', error: '' };
    }
    const bundleUrls = extractNextScriptUrls(html, base, 12);
    let discoveredId = '';
    for (const bu of bundleUrls) {
      try {
        const hdrs = {};
        if (cookieHeader) hdrs.cookie = cookieHeader;
        const br = await withTimeout(bu, { method: 'GET', headers: hdrs });
        if (!br || !br.ok) continue;
        const js = await br.text();
        const found = extractActionIdFromBundle(js);
        if (found) { discoveredId = found; break; }
      } catch (_) {}
    }
    if (discoveredId && discoveredId !== actionId) {
      try {
        const r2 = await postAction(discoveredId);
        if (r2.ok) {
          return { ok: true, parsed: r2.parsed, actionId: discoveredId, source: 'server-action-discovered', error: '' };
        }
        return { ok: false, parsed: null, actionId: discoveredId, source: 'server-action-empty', error: `POST server action status ${r2.status} tanpa subscription.usage` };
      } catch (e) {
        return { ok: false, parsed: null, actionId: discoveredId, source: 'server-action-error', error: String((e && e.message) || e) };
      }
    }
  }

  return { ok: false, parsed: null, actionId: actionId || '', source: 'none', error: 'action ID fetchSubscriptionAction tidak ditemukan' };
}

// ---------- Fallback muse2api (MIT): buka dialog Usage dengan klik ----------
// Di slot web yang sudah terbuka (TANPA navigasi ke /settings), klik menu akun
// / Settings -> Usage, tunggu teks dialog Usage muncul, ambil innerText panel
// (utuh per baris agar parseWebQuotaText bisa memotong Usage -> Language),
// lalu tutup kembali dialog agar chat tidak terganggu.
function openUsageDialogAndScrapeScript() {
  return `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const shown = (el) => {
      if (!el || el.disabled) return false;
      try {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      } catch (_) { return false; }
    };
    const norm = (s) => String(s || '').replace(/\\s+/g, ' ').trim();
    const labelOf = (el) => norm(el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.textContent);
    const clickables = (root = document) => [...root.querySelectorAll('button, a, [role="button"], [role="menuitem"], [role="tab"], [role="option"]')].filter(shown);

    const readDialog = () => {
      const dialogs = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"], dialog[open]')].filter(shown);
      for (const d of dialogs) {
        const t = String(d.innerText || '');
        const hasQuotaValue = /\\d{1,3}\\s*%\\s*(digunakan|terpakai|used|remaining|tersisa|已用)/i.test(t)
          || (/(paket\\s+(?:gratis|berbayar|dasar)|free\\s+plan|paid\\s+plan|weekly\\s+limit|batas\\s+mingguan|token\\s+tambahan|additional\\s+tokens?)/i.test(t) && /\\d{1,3}\\s*%/.test(t));
        if (hasQuotaValue) return { dialog: d, text: t };
      }
      return null;
    };

    const existing = readDialog();
    if (existing) {
      return { ok: true, openedByScript: false, url: String(location.href || ''), text: existing.text.slice(0, 16000) };
    }

    let openedByScript = false;
    const clickMatch = (re, root = document) => {
      const els = clickables(root).filter((e) => {
        const l = labelOf(e);
        return l.length > 0 && l.length < 60 && re.test(l);
      });
      if (!els.length) return false;
      els[0].click();
      return true;
    };

    // Langkah 1: klik tombol Usage/Settings langsung, atau menu akun/profil dulu.
    const USAGE_RE = /^(usage|penggunaan|用量|使用量)$/i;
    const SETTINGS_RE = /^(settings|pengaturan|setelan|设置|設定|preferences)$/i;
    const ACCOUNT_RE = /(account|akun|profile|profil|settings|pengaturan|menu|user|free plan|paket gratis)/i;

    if (clickMatch(USAGE_RE) || clickMatch(SETTINGS_RE)) {
      openedByScript = true;
      await sleep(450);
    } else {
      const triggers = [
        ...document.querySelectorAll('[data-testid*="profile" i], [data-testid*="account" i], [data-testid*="user" i], [data-testid*="settings" i], [aria-label*="account" i], [aria-label*="profile" i], [aria-label*="settings" i], [aria-label*="pengaturan" i]'),
        ...clickables().filter((e) => {
          const l = labelOf(e);
          return l.length > 0 && l.length < 48 && ACCOUNT_RE.test(l);
        }),
      ].filter(shown);
      if (triggers.length) {
        triggers[0].click();
        openedByScript = true;
        await sleep(350);
        const menu = document.querySelector('[role="menu"], [role="listbox"]') || document;
        if (clickMatch(USAGE_RE, menu) || clickMatch(SETTINGS_RE, menu)) {
          await sleep(450);
        }
      }
    }

    // Langkah 2: jika dialog Settings terbuka tapi tab Usage belum aktif, klik tab Usage.
    let hit = readDialog();
    if (!hit) {
      const dlg = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"], dialog[open]')].filter(shown)[0];
      if (dlg) {
        clickMatch(USAGE_RE, dlg) || clickMatch(/^(general|umum)$/i, dlg);
        for (let i = 0; i < 8; i++) {
          await sleep(300);
          hit = readDialog();
          if (hit) break;
        }
      }
    }

    const outText = hit ? hit.text.slice(0, 16000) : '';

    // Langkah 3: tutup kembali dialog yang kita buka agar chat tidak terganggu.
    if (openedByScript) {
      try {
        const dlg = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"], dialog[open]')].filter(shown)[0];
        if (dlg) {
          const closeBtn = clickables(dlg).find((e) => /^(close|tutup|×|x|✕)$/i.test(labelOf(e)) || /close|tutup/i.test(e.getAttribute('aria-label') || ''));
          if (closeBtn) closeBtn.click();
          else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        } else {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        }
      } catch (_) {}
    }

    return { ok: !!outText, openedByScript, url: String(location.href || ''), text: outText };
  })()`;
}

// ---------- Scan JSON subscription.usage yang tertanam di dokumen ----------
// muse.ai mengirim subscription.usage tidak hanya lewat fetch/XHR (yang
// ditangkap wrapper quotaInterceptScript), tapi juga tertanam di payload
// awal dokumen (Next.js App Router `self.__next_f`, `window.__NEXT_DATA__`,
// RSC flight, atau inline <script>). scanEmbeddedQuotaScript() dijalankan
// pada dom-ready & did-finish-load dan mengembalikan objek subscription.usage
// agar main process bisa parseUsageJson(). Mengembalikan null kalau tidak ada.
function scanEmbeddedQuotaScript() {
  return `(() => {
    try {
      const MARK = /percentUsed|percent_used|quotaStatus|quota_status|usageRowValueLabel|usage_row_value_label|topupBalance|topup_balance/i;
      const SKIP = new Set(['messages','message','conversation','conversations','turns','history','content','contents','prompt','prompts','choices','parts','integrations','integration','connectors','connector','connected_accounts','connectedAccounts','linked_accounts','linkedAccounts','mailboxes','mailbox','gmail','smtp','imap','connections','connection','apps','tools','plugins','mcp','mcp_servers','mcpServers','channels','channel','webhooks','recipients','senders','emails']);
      const findUsage = (obj, depth) => {
        if (!obj || typeof obj !== 'object' || depth > 10) return null;
        if (Array.isArray(obj)) { for (let i = 0; i < obj.length && i < 30; i++) { const f = findUsage(obj[i], depth + 1); if (f) return f; } return null; }
        const hasU = (n) => n && typeof n === 'object' && ('state' in n || 'percentUsed' in n || 'percent_used' in n || 'quotaStatus' in n || 'quota_status' in n);
        if (obj.subscription && typeof obj.subscription === 'object' && hasU(obj.subscription.usage)) return obj;
        if (hasU(obj.usage)) return obj;
        const keys = Object.keys(obj);
        for (let i = 0; i < keys.length && i < 40; i++) {
          const k = keys[i];
          if (SKIP.has(k)) continue;
          const v = obj[k];
          if (v && typeof v === 'object') { const f = findUsage(v, depth + 1); if (f) return f; }
        }
        return null;
      };
      const extractAt = (str, openIdx) => {
        if (openIdx < 0 || str[openIdx] !== '{') return null;
        let depth = 0, inStr = false, esc = false;
        const maxEnd = Math.min(str.length, openIdx + 200000);
        for (let i = openIdx; i < maxEnd; i++) {
          const ch = str[i];
          if (inStr) { if (esc) { esc = false; continue; } if (ch === '\\\\') { esc = true; continue; } if (ch === '"') inStr = false; continue; }
          if (ch === '"') { inStr = true; continue; }
          if (ch === '{') depth++;
          else if (ch === '}') { depth--; if (depth === 0) return str.slice(openIdx, i + 1); }
        }
        return null;
      };
      const tryParse = (txt, depth) => {
        if (typeof txt !== 'string' || !txt || txt.length > 800000 || depth > 2) return null;
        if (!MARK.test(txt)) return null;
        try { const o = JSON.parse(txt); const f = findUsage(o, 0); if (f) return f; } catch (_) {}
        const lines = txt.split(/\\r?\\n/);
        for (let i = 0; i < lines.length && i < 500; i++) {
          const l = lines[i];
          if (!MARK.test(l)) continue;
          const idx = l.indexOf(':');
          if (idx > 0 && idx < 20) {
            const rest = l.slice(idx + 1).trim();
            if (rest.startsWith('{') || rest.startsWith('[')) {
              try { const o = JSON.parse(rest); const f = findUsage(o, 0); if (f) return f; } catch (_) {}
            }
          }
        }
        if (depth === 0 && /\\\\"/.test(txt)) {
          const re = /__next_f\\.push\\(\\s*\\[\\s*\\d+\\s*,\\s*"((?:[^"\\\\]|\\\\.)*)"\\s*\\]\\s*\\)/g;
          let m;
          while ((m = re.exec(txt)) !== null) {
            if (!MARK.test(m[1])) continue;
            try { const dec = JSON.parse('"' + m[1] + '"'); const f = tryParse(dec, depth + 1); if (f) return f; } catch (_) {}
          }
          try { const unesc = txt.replace(/\\\\"/g, '"').replace(/\\\\\\\\/g, '\\\\'); if (unesc !== txt) { const f = tryParse(unesc, depth + 1); if (f) return f; } } catch (_) {}
        }
        const mre = /"(?:percentUsed|percent_used|quotaStatus|quota_status)"\\s*:/g;
        let mm, best = null;
        while ((mm = mre.exec(txt)) !== null) {
          const opens = [];
          let sd = 0, inS = false;
          for (let i = mm.index - 1; i >= Math.max(0, mm.index - 40000); i--) {
            const ch = txt[i];
            if (ch === '"' && txt[i - 1] !== '\\\\') { inS = !inS; continue; }
            if (inS) continue;
            if (ch === '}') sd++;
            else if (ch === '{') { if (sd === 0) { opens.push(i); if (opens.length >= 4) break; } else sd--; }
          }
          for (let k = opens.length - 1; k >= 0; k--) {
            const sl = extractAt(txt, opens[k]);
            if (!sl) continue;
            try {
              const o = JSON.parse(sl);
              const f = findUsage(o, 0);
              if (f) {
                const s = (f.subscription && typeof f.subscription === 'object') ? f.subscription : f;
                if (s.topupBalance != null || s.topup_balance != null || s.topupTotal != null || f.subscription) return f;
                if (!best) best = f;
              }
            } catch (_) {}
          }
          if (best) return best;
        }
        return best;
      };
      // 1) Cek objek Next.js di memori (window.__NEXT_DATA__ & self.__next_f)
      try {
        if (typeof window !== 'undefined' && window.__NEXT_DATA__) {
          const f = findUsage(window.__NEXT_DATA__, 0);
          if (f) return f;
        }
      } catch (_) {}
      try {
        const nf = (typeof self !== 'undefined' && Array.isArray(self.__next_f))
          ? self.__next_f : ((typeof window !== 'undefined' && Array.isArray(window.__next_f)) ? window.__next_f : null);
        if (nf) {
          for (let i = nf.length - 1; i >= 0; i--) {
            const item = nf[i];
            const chunk = Array.isArray(item) ? item[1] : item;
            if (typeof chunk === 'string' && MARK.test(chunk)) {
              const f = tryParse(chunk, 0);
              if (f) return f;
            }
          }
        }
      } catch (_) {}
      // 2) Scan semua inline <script> di dokumen
      const scripts = document.querySelectorAll('script');
      for (let i = 0; i < scripts.length; i++) {
        const t = scripts[i].textContent || '';
        if (!t || !MARK.test(t)) continue;
        const o = tryParse(t, 0);
        if (o) return o;
      }
      return null;
    } catch (_) { return null; }
  })()`;
}

// ---------- Backoff hidden-view /settings ----------
// Bukti Diagnosa 13 Des 05:30 WIB: hidden view ke https://muse.ai/settings
// mengembalikan halaman KOSONG (0 karakter) untuk KEDUA akun — bukan cuma
// parser gagal, halamannya sendiri kosong (Usage bukan rute, datanya dari
// JSON subscription.usage). Mengulang hidden view tiap 60 detik tidak ada
// gunanya dan membebani slot. Setelah 3x berturut-turut kosong, hidden
// view DILEWATI untuk sesi ini; kuota hanya dibaca dari intercept JSON
// (wrapper + scan dokumen + POST server action + dialog-klik). Kegagalan
// direset begitu satu kali hidden view berhasil mengembalikan teks.
const HIDDEN_VIEW_EMPTY_FAIL_LIMIT = 3;
function shouldSkipHiddenView(emptyFailCount) {
  return Number(emptyFailCount || 0) >= HIDDEN_VIEW_EMPTY_FAIL_LIMIT;
}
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
  const rawReset = u.resetsAt ?? u.resets_at ?? u.resetAt ?? u.reset_at;
  let resetsAtMs = null;
  if (typeof rawReset === 'number' && rawReset > 1000000000) {
    resetsAtMs = rawReset > 100000000000 ? rawReset : rawReset * 1000;
  } else if (typeof rawReset === 'string' && rawReset.trim()) {
    const dt = new Date(rawReset);
    if (!Number.isNaN(dt.getTime())) resetsAtMs = dt.getTime();
  }
  let planSubtext = (typeof s.statusSubtitle === 'string' && s.statusSubtitle.trim()) ||
    (typeof s.usageRowFooter === 'string' && s.usageRowFooter.trim()) || null;
  if (!planSubtext && resetsAtMs) {
    const d = formatResetId(resetsAtMs);
    if (d) planSubtext = 'Reset ' + d;
  }
  const topupVal = (typeof s.topupRowValueLabel === 'string' && s.topupRowValueLabel.trim()) ||
    (typeof s.topup_row_value_label === 'string' && s.topup_row_value_label.trim()) || '';
  const topupBal = typeof s.topupBalance === 'number' ? s.topupBalance : s.topup_balance;
  const topupTot = typeof s.topupTotal === 'number' ? s.topupTotal : s.topup_total;
  let extraLabel = null, extraValue = null, extraSubtext = null, extraUsedPercent = null;
  let extraBalance = typeof topupBal === 'number' ? topupBal : null;
  let extraTotal = typeof topupTot === 'number' ? topupTot : null;
  if (topupVal || (typeof topupTot === 'number' && topupTot > 0) || typeof topupBal === 'number') {
    extraLabel = (typeof s.topupRowLabel === 'string' && s.topupRowLabel.trim()) ||
      (typeof s.topup_row_label === 'string' && s.topup_row_label.trim()) || 'Token tambahan';
    if (typeof topupTot === 'number' && topupTot > 0 && typeof topupBal === 'number') {
      extraUsedPercent = Math.max(0, Math.min(100, Math.round(((topupTot - topupBal) / topupTot) * 100)));
    } else if (topupVal) {
      const mp = topupVal.match(/(\d{1,3})\s*%/);
      if (mp) extraUsedPercent = Math.max(0, Math.min(100, parseInt(mp[1], 10)));
    }
    const balFmt = typeof topupBal === 'number' && topupBal >= 0 ? formatTopupTokens(topupBal) : '';
    if (topupVal) {
      extraValue = (balFmt && topupBal >= 1000 && !/sisa|left|remaining|token/i.test(topupVal))
        ? `${topupVal} (sisa ${balFmt})` : topupVal;
    } else if (balFmt && extraUsedPercent !== null) {
      extraValue = `${extraUsedPercent}% (sisa ${balFmt})`;
    } else if (balFmt) {
      extraValue = `(sisa ${balFmt})`;
    } else if (extraUsedPercent !== null) {
      extraValue = 'Sudah dipakai ' + extraUsedPercent + '%';
    }
    extraSubtext = 'Tidak kedaluwarsa';
  }
  return {
    planLabel, planValue, planSubtext, planUsedPercent,
    extraLabel, extraValue, extraSubtext, extraUsedPercent,
    extraBalance, extraTotal, resetsAtMs,
  };
}

// Detail mapSubscriptionUsage -> bentuk yang sama dengan parseUsageJson,
// supaya bisa masuk pipeline yang SAMA (applyWebQuota -> pushState).
function subscriptionDetailToQuota(detail) {
  const empty = {
    pct: null, fiveHourPct: null, weeklyPct: null,
    resetText: '', fiveHourReset: '', weeklyReset: '',
    additionalTokensText: '', extraUsedPercent: null,
    topupBalance: null, topupTotal: null,
  };
  if (!detail || typeof detail !== 'object') return empty;
  const out = { ...empty };
  if (typeof detail.planUsedPercent === 'number') {
    out.pct = detail.planUsedPercent;
    out.weeklyPct = detail.planUsedPercent;
  }
  if (typeof detail.fiveHourPct === 'number') out.fiveHourPct = detail.fiveHourPct;
  if (typeof detail.weeklyPct === 'number') out.weeklyPct = detail.weeklyPct;
  if (typeof detail.planSubtext === 'string' && detail.planSubtext.trim()) {
    out.resetText = detail.planSubtext.trim();
  } else if (typeof detail.resetsAtMs === 'number') {
    const d = formatResetId(detail.resetsAtMs);
    if (d) out.resetText = 'Reset ' + d;
  }
  if (out.resetText && !out.weeklyReset) out.weeklyReset = out.resetText.replace(/^Reset\s+/i, '');
  if (typeof detail.extraUsedPercent === 'number') out.extraUsedPercent = detail.extraUsedPercent;
  if (typeof detail.extraBalance === 'number') out.topupBalance = detail.extraBalance;
  if (typeof detail.extraTotal === 'number') out.topupTotal = detail.extraTotal;
  if (detail.extraValue) {
    const ev = String(detail.extraValue).trim();
    if (detail.extraLabel) {
      out.additionalTokensText = (/^(\d{1,3}\s*%|\()/.test(ev))
        ? `${detail.extraLabel} ${ev}`
        : `${detail.extraLabel}: ${ev}`;
    } else {
      out.additionalTokensText = ev;
    }
  } else if (typeof detail.extraBalance === 'number') {
    const fmt = formatTopupSummary({
      label: detail.extraLabel || 'Token tambahan',
      balance: detail.extraBalance,
      total: detail.extraTotal,
      usedPercent: detail.extraUsedPercent,
    });
    out.additionalTokensText = fmt.text;
    if (out.extraUsedPercent === null) out.extraUsedPercent = fmt.extraUsedPercent;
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

// Wrapper fetch/XHR + __next_f + Turbopack di dalam slot (adaptasi inti
// `runtimeInitJs` muse-switcher, MIT): setiap respons di-clone, dicek kata
// kunci kuota, di-parse, lalu detailnya (termasuk topupBalance/topupTotal)
// disimpan ke `window.__haeQuotaDetail` + cache localStorage. Juga langsung
// memindai payload tertanam (`self.__next_f`, `window.__NEXT_DATA__`, inline
// `<script>`) saat injeksi, mengaitkan `self.__next_f.push`, dan memaparkan
// `window.__haeRefreshBackendQuota()` untuk memanggil server action
// `fetchSubscriptionAction` langsung dari halaman. Idempotent.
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
      const fmtTopup = (n) => {
        if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return '';
        const f = (v, u) => (Math.round(v * 10) / 10) + ' ' + u + ' token';
        if (n >= 1000000000) return f(n / 1000000000, 'B');
        if (n >= 1000000) return f(n / 1000000, 'M');
        if (n >= 1000) return f(n / 1000, 'K');
        return Math.round(n) + ' token';
      };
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
        const rawReset = u.resetsAt != null ? u.resetsAt : (u.resets_at != null ? u.resets_at : (u.resetAt != null ? u.resetAt : u.reset_at));
        let resetsAtMs = null;
        if (typeof rawReset === 'number' && rawReset > 1000000000) resetsAtMs = rawReset > 100000000000 ? rawReset : rawReset * 1000;
        else if (typeof rawReset === 'string' && rawReset.trim()) { const dt = new Date(rawReset); if (!Number.isNaN(dt.getTime())) resetsAtMs = dt.getTime(); }
        let planSubtext = (typeof s.statusSubtitle === 'string' && s.statusSubtitle.trim()) || (typeof s.usageRowFooter === 'string' && s.usageRowFooter.trim()) || null;
        if (!planSubtext && resetsAtMs) { const d = new Date(resetsAtMs); if (!Number.isNaN(d.getTime())) planSubtext = 'Reset ' + d.getDate() + ' ' + ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][d.getMonth()]; }
        const topupVal = (typeof s.topupRowValueLabel === 'string' && s.topupRowValueLabel.trim()) || (typeof s.topup_row_value_label === 'string' && s.topup_row_value_label.trim()) || '';
        const topupBal = typeof s.topupBalance === 'number' ? s.topupBalance : s.topup_balance;
        const topupTot = typeof s.topupTotal === 'number' ? s.topupTotal : s.topup_total;
        let extraLabel = null, extraValue = null, extraUsedPercent = null;
        const extraBalance = typeof topupBal === 'number' ? topupBal : null;
        const extraTotal = typeof topupTot === 'number' ? topupTot : null;
        if (topupVal || (typeof topupTot === 'number' && topupTot > 0) || typeof topupBal === 'number') {
          extraLabel = (typeof s.topupRowLabel === 'string' && s.topupRowLabel.trim()) || (typeof s.topup_row_label === 'string' && s.topup_row_label.trim()) || 'Token tambahan';
          if (typeof topupTot === 'number' && topupTot > 0 && typeof topupBal === 'number') extraUsedPercent = Math.max(0, Math.min(100, Math.round(((topupTot - topupBal) / topupTot) * 100)));
          else if (topupVal) { const mp = topupVal.match(/(\\d{1,3})\\s*%/); if (mp) extraUsedPercent = Math.max(0, Math.min(100, parseInt(mp[1], 10))); }
          const balFmt = typeof topupBal === 'number' && topupBal >= 0 ? fmtTopup(topupBal) : '';
          if (topupVal) extraValue = (balFmt && topupBal >= 1000 && !/sisa|left|remaining|token/i.test(topupVal)) ? (topupVal + ' (sisa ' + balFmt + ')') : topupVal;
          else if (balFmt && extraUsedPercent !== null) extraValue = extraUsedPercent + '% (sisa ' + balFmt + ')';
          else if (balFmt) extraValue = '(sisa ' + balFmt + ')';
          else if (extraUsedPercent !== null) extraValue = 'Sudah dipakai ' + extraUsedPercent + '%';
        }
        return { planLabel, planValue, planSubtext, planUsedPercent, extraLabel, extraValue, extraUsedPercent, extraBalance, extraTotal, resetsAtMs };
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
      const MARK = /percentUsed|percent_used|quotaStatus|quota_status|usageRowValueLabel|usage_row_value_label|topupBalance|topup_balance|subscription|usage/i;
      const extractAt = (str, openIdx) => {
        if (openIdx < 0 || str[openIdx] !== '{') return null;
        let depth = 0, inStr = false, esc = false;
        const maxEnd = Math.min(str.length, openIdx + 200000);
        for (let i = openIdx; i < maxEnd; i++) {
          const ch = str[i];
          if (inStr) { if (esc) { esc = false; continue; } if (ch === '\\\\') { esc = true; continue; } if (ch === '"') inStr = false; continue; }
          if (ch === '"') { inStr = true; continue; }
          if (ch === '{') depth++;
          else if (ch === '}') { depth--; if (depth === 0) return str.slice(openIdx, i + 1); }
        }
        return null;
      };
      const inspectText = (txt, depth) => {
        const d = depth || 0;
        if (typeof txt !== 'string' || txt.length < 2 || txt.length > 800000 || d > 2) return false;
        if (!MARK.test(txt)) return false;
        try { const node = findUsage(JSON.parse(txt), 0); if (node) { const m = mapSub(node); if (m) { saveDetail(m); return true; } } } catch (_) {}
        const lines = txt.split(/\\r?\\n/);
        for (let i = 0; i < lines.length && i < 500; i++) {
          const idx = lines[i].indexOf(':');
          if (idx > 0 && idx < 20) {
            const rest = lines[i].slice(idx + 1).trim();
            if (rest.startsWith('{') || rest.startsWith('[')) {
              try { const node = findUsage(JSON.parse(rest), 0); if (node) { const m = mapSub(node); if (m) { saveDetail(m); return true; } } } catch (_) {}
            }
          }
        }
        if (d === 0 && /\\\\"/.test(txt)) {
          const re = /__next_f\\.push\\(\\s*\\[\\s*\\d+\\s*,\\s*"((?:[^"\\\\]|\\\\.)*)"\\s*\\]\\s*\\)/g;
          let pm;
          while ((pm = re.exec(txt)) !== null) {
            if (!MARK.test(pm[1])) continue;
            try { const dec = JSON.parse('"' + pm[1] + '"'); if (inspectText(dec, d + 1)) return true; } catch (_) {}
          }
          try { const unesc = txt.replace(/\\\\"/g, '"').replace(/\\\\\\\\/g, '\\\\'); if (unesc !== txt && inspectText(unesc, d + 1)) return true; } catch (_) {}
        }
        const mre = /"(?:percentUsed|percent_used|quotaStatus|quota_status)"\\s*:/g;
        let mm;
        while ((mm = mre.exec(txt)) !== null) {
          const opens = [];
          let sd = 0, inS = false;
          for (let i = mm.index - 1; i >= Math.max(0, mm.index - 40000); i--) {
            const ch = txt[i];
            if (ch === '"' && txt[i - 1] !== '\\\\') { inS = !inS; continue; }
            if (inS) continue;
            if (ch === '}') sd++;
            else if (ch === '{') { if (sd === 0) { opens.push(i); if (opens.length >= 4) break; } else sd--; }
          }
          for (let k = opens.length - 1; k >= 0; k--) {
            const sl = extractAt(txt, opens[k]);
            if (!sl) continue;
            try { const node = findUsage(JSON.parse(sl), 0); if (node) { const m = mapSub(node); if (m) { saveDetail(m); return true; } } } catch (_) {}
          }
        }
        return false;
      };
      // Tangkap action ID fetchSubscriptionAction dari chunk Turbopack / header Next-Action
      const inspectActionSrc = (src) => {
        if (typeof src !== 'string' || src.indexOf('fetchSubscriptionAction') === -1) return;
        const pos = src.indexOf('fetchSubscriptionAction');
        const slice = src.slice(Math.max(0, pos - 320), Math.min(src.length, pos + 320));
        const m = slice.match(/["']([0-9a-f]{32,64})["']/i);
        if (m) window.__haeSubActionId = m[1];
      };
      try {
        const tp = globalThis.TURBOPACK;
        if (Array.isArray(tp)) {
          for (let i = 0; i < tp.length; i++) { try { inspectActionSrc(String(tp[i])); } catch (_) {} }
          const origTpPush = tp.push.bind(tp);
          tp.push = function() {
            try { for (let i = 0; i < arguments.length; i++) inspectActionSrc(String(arguments[i])); } catch (_) {}
            return origTpPush.apply(this, arguments);
          };
        }
      } catch (_) {}
      // Muat cache localStorage dulu (kalau ada)
      try {
        const cached = localStorage.getItem('__hae_cached_quota_detail__');
        if (cached) { const d = JSON.parse(cached); if (d && d.planLabel) window.__haeQuotaDetail = d; }
      } catch (_) {}
      // Pindai payload tertanam saat ini juga (__NEXT_DATA__, __next_f, inline <script>)
      const scanEmbeddedNow = () => {
        try {
          if (window.__NEXT_DATA__) {
            const node = findUsage(window.__NEXT_DATA__, 0);
            if (node) { const m = mapSub(node); if (m) saveDetail(m); }
          }
        } catch (_) {}
        try {
          const nf = Array.isArray(window.__next_f) ? window.__next_f : null;
          if (nf) {
            for (let i = 0; i < nf.length; i++) {
              const item = nf[i];
              const chunk = Array.isArray(item) ? item[1] : item;
              if (typeof chunk === 'string') inspectText(chunk, 0);
            }
            if (!nf.__haeHooked) {
              nf.__haeHooked = true;
              const origPush = nf.push.bind(nf);
              nf.push = function() {
                try {
                  for (let i = 0; i < arguments.length; i++) {
                    const item = arguments[i];
                    const chunk = Array.isArray(item) ? item[1] : item;
                    if (typeof chunk === 'string') inspectText(chunk, 0);
                  }
                } catch (_) {}
                return origPush.apply(this, arguments);
              };
            }
          }
        } catch (_) {}
        try {
          if (typeof document !== 'undefined' && document.querySelectorAll) {
            const scripts = document.querySelectorAll('script');
            for (let i = 0; i < scripts.length; i++) {
              const t = scripts[i].textContent || '';
              if (t && MARK.test(t)) inspectText(t, 0);
            }
          }
        } catch (_) {}
      };
      scanEmbeddedNow();
      // Bungkus window.fetch (termasuk capture respons server action POST)
      let rawOrigFetch = null;
      if (typeof window.fetch === 'function') {
        rawOrigFetch = window.fetch.bind(window);
        window.fetch = function(input, init) {
          try {
            const h = init && init.headers;
            if (h && typeof h === 'object') {
              const na = typeof h.get === 'function' ? h.get('next-action') : (h['next-action'] || h['Next-Action']);
              if (typeof na === 'string' && /^[0-9a-f]{32,64}$/i.test(na)) window.__haeLastNextAction = na;
            }
          } catch (_) {}
          const p = rawOrigFetch(input, init);
          try {
            p.then((resp) => {
              try {
                if (!resp || !resp.clone) return;
                resp.clone().text().then((txt) => inspectText(txt, 0)).catch(() => {});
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
              try { inspectText(this.responseText || '', 0); } catch (_) {}
            });
          } catch (_) {}
          return origSend.apply(this, arguments);
        };
      }
      // Panggil server action fetchSubscriptionAction langsung di halaman
      // (pola __museRefreshBackendQuota muse-switcher).
      window.__haeRefreshBackendQuota = async function(explicitActionId) {
        const aid = explicitActionId || window.__haeSubActionId || '';
        if (!aid || !rawOrigFetch) return window.__haeQuotaDetail || null;
        try {
          const resp = await rawOrigFetch('/', {
            method: 'POST',
            credentials: 'include',
            headers: {
              accept: 'text/x-component',
              'content-type': 'text/plain;charset=UTF-8',
              'next-action': aid,
            },
            body: '[]',
          });
          const txt = await resp.text();
          inspectText(txt, 0);
        } catch (_) {}
        return window.__haeQuotaDetail || null;
      };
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
  formatTopupTokens,
  sliceUsageDialogSection,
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
  looksLikeRscOrServerAction,
  looksLikeUsageNetworkEvent,
  extractEmbeddedQuotaFromText,
  parseUsageJson,
  parseRscSubscriptionResponse,
  extractActionIdFromBundle,
  extractNextScriptUrls,
  fetchSubscriptionActionDirect,
  openUsageDialogAndScrapeScript,
  mapSubscriptionUsage,
  subscriptionDetailToQuota,
  findSubscriptionUsage,
  quotaInterceptScript,
  scanEmbeddedQuotaScript,
  shouldSkipHiddenView,
  HIDDEN_VIEW_EMPTY_FAIL_LIMIT,
  shouldRefreshQuotaOnUsageActivity,
  normalizeQuotaDiag,
  buildQuotaDiag,
  summarizeQuotaDiag,
  selectQuotaFromScrapes,
  pollScrapeForQuota,
};
