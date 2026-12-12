'use strict';
/*
 * HaeMuse v0.4.0 — Logika murni multi-provider (Akun Web + Akun API).
 * Dipakai oleh main.js dan diuji langsung oleh scripts/test-api.js tanpa Electron.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ---------- Provider Web yang didukung (ChatGPT Web sengaja SKIP) ----------
const WEB_PROVIDERS = {
  muse: {
    id: 'muse',
    label: 'Muse',
    mono: 'Mu',
    url: 'https://muse.ai/',
    hostPattern: /^https:\/\/([a-z0-9-]+\.)?muse\.ai(\/|$)/i,
    desc: 'Slot login muse.ai terisolasi.',
    quotaMode: 'optional-pct', // baca persen kalau ada, kalau tidak '?'
    // Halaman Usage ada di Pengaturan (bukan di halaman chat) — kuota TIDAK
    // pernah terbaca kalau scraper cuma baca halaman chat (bug v0.4.1).
    // Menurut dokumentasi/help Muse, Usage adalah seksi di dalam
    // Settings → General, BUKAN rute mandiri yang terverifikasi — jadi
    // '/settings/usage' bisa saja tidak ada sebagai rute SPA dan hanya
    // me-render halaman Settings. Karena itu urutan kandidat + klik tab
    // "Penggunaan" di dalam halaman (lihat refreshWebQuotaViaUsagePage di
    // main.js) sama pentingnya dengan URL-nya; jangan hapus '/settings'.
    usageUrls: ['https://muse.ai/settings/usage', 'https://muse.ai/settings'],
  },
  claude: {
    id: 'claude',
    label: 'Claude',
    mono: 'Cl',
    url: 'https://claude.ai/',
    hostPattern: /^https:\/\/([a-z0-9-]+\.)?(claude\.ai|anthropic\.com)(\/|$)/i,
    desc: 'Slot login claude.ai terisolasi. Tampil usage mingguan + status bila terbaca.',
    quotaMode: 'weekly-pct',
    usageUrls: ['https://claude.ai/settings/usage', 'https://claude.ai/settings'],
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    mono: 'Ge',
    url: 'https://gemini.google.com/',
    hostPattern: /^https:\/\/([a-z0-9-]+\.)?(gemini\.google\.com|accounts\.google\.com)(\/|$)/i,
    desc: 'Slot login gemini.google.com terisolasi. Tampil status kerja saja.',
    quotaMode: 'status-only',
    usageUrls: [],
  },
};

const API_PRESETS = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', defaultModel: 'openai/gpt-4o-mini' },
  { id: 'ollama', label: 'Ollama lokal', baseUrl: 'http://localhost:11434/v1', defaultModel: 'llama3.2' },
];

const MAX_MENTION_FILE_BYTES = 200 * 1024; // 200 KB per file
const MAX_TOTAL_MENTION_FILES = 6;
const STALE_QUOTA_MS = 30 * 60 * 1000; // > 30 menit dianggap basi

// ---------- Migrasi & normalisasi akun ----------
function todayKey(now = Date.now()) {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function normalizeAccount(raw, now = Date.now()) {
  const a = raw && typeof raw === 'object' ? { ...raw } : {};
  const kind = a.kind === 'api' ? 'api' : 'web';
  a.kind = kind;
  if (typeof a.avatar !== 'string') a.avatar = '';
  if (typeof a.proxy !== 'string') a.proxy = '';
  if (typeof a.name !== 'string') a.name = '';

  if (kind === 'web') {
    a.provider = WEB_PROVIDERS[a.provider] ? a.provider : 'muse';
    if (!['ready', 'pending', 'needs-login'].includes(a.loginState)) {
      a.loginState = 'ready';
    }
    if (!a.quota || typeof a.quota !== 'object') {
      a.quota = { pct: null, seenAt: null, resetText: '', statusText: '' };
    } else {
      a.quota = {
        pct: typeof a.quota.pct === 'number' && Number.isFinite(a.quota.pct)
          ? Math.max(0, Math.min(100, Math.round(a.quota.pct)))
          : null,
        seenAt: typeof a.quota.seenAt === 'number' ? a.quota.seenAt : null,
        resetText: typeof a.quota.resetText === 'string' ? a.quota.resetText : '',
        statusText: typeof a.quota.statusText === 'string' ? a.quota.statusText : '',
      };
    }
    delete a.baseUrl;
    delete a.model;
    delete a.projectDir;
  } else {
    a.provider = 'api';
    a.baseUrl = normalizeBaseUrl(a.baseUrl || '');
    a.model = typeof a.model === 'string' ? a.model.trim() : '';
    a.projectDir = typeof a.projectDir === 'string' ? a.projectDir.trim() : '';
    a.verified = !!a.verified;
    if (!Array.isArray(a.cachedModels)) a.cachedModels = [];
    const tk = todayKey(now);
    const u = a.usage && typeof a.usage === 'object' ? a.usage : {};
    const sameDay = u.todayDate === tk;
    a.usage = {
      todayDate: tk,
      todayCostUsd: sameDay && Number.isFinite(u.todayCostUsd) ? u.todayCostUsd : 0,
      todayInTokens: sameDay && Number.isFinite(u.todayInTokens) ? u.todayInTokens : 0,
      todayOutTokens: sameDay && Number.isFinite(u.todayOutTokens) ? u.todayOutTokens : 0,
      totalCostUsd: Number.isFinite(u.totalCostUsd) ? u.totalCostUsd : 0,
      totalInTokens: Number.isFinite(u.totalInTokens) ? u.totalInTokens : 0,
      totalOutTokens: Number.isFinite(u.totalOutTokens) ? u.totalOutTokens : 0,
    };
    // Pastikan API key plain tidak pernah menempel di objek akun.
    delete a.apiKey;
  }
  return a;
}

function normalizeBaseUrl(url) {
  let u = String(url || '').trim();
  if (!u) return '';
  u = u.replace(/\/+$/, '');
  u = u.replace(/\/chat\/completions$/i, '');
  u = u.replace(/\/models$/i, '');
  return u;
}

function buildApiEndpoint(baseUrl, suffix) {
  const clean = normalizeBaseUrl(baseUrl);
  if (!clean) return '';
  const s = suffix.startsWith('/') ? suffix : `/${suffix}`;
  return clean + s;
}

// ---------- Taksonomi error koneksi API ----------
function classifyApiError(err, status = 0, bodyText = '') {
  const code = (err && (err.code || (err.cause && err.cause.code))) || '';
  const msg = String((err && err.message) || bodyText || '');

  if (status === 401 || status === 403) {
    return {
      code: 'auth',
      message: 'Key ditolak (401/403). Cek spasi atau key yang kepotong.',
    };
  }
  if (status === 404) {
    return {
      code: 'not-found',
      message: 'Endpoint tidak ditemukan (404). URL-nya mungkin kurang /v1 atau nama model salah.',
    };
  }
  if (status === 429) {
    return {
      code: 'rate-limit',
      message: 'Kena batas permintaan / saldo API habis (429). Coba lagi sebentar atau cek kuota provider.',
    };
  }
  if (status >= 500) {
    return {
      code: 'server',
      message: `Server API sedang bermasalah (HTTP ${status}).`,
    };
  }
  if (code === 'ENOTFOUND' || /ENOTFOUND|getaddrinfo/i.test(msg)) {
    return {
      code: 'dns',
      message: 'Host gak ketemu. Cek typo URL atau koneksi/VPN.',
    };
  }
  if (code === 'ECONNREFUSED' || /ECONNREFUSED/i.test(msg)) {
    return {
      code: 'refused',
      message: 'Koneksi ditolak. Pastikan server/Ollama lokal sedang jalan.',
    };
  }
  if (err && (err.name === 'AbortError' || /aborted|timeout/i.test(msg))) {
    return {
      code: 'timeout',
      message: 'Permintaan dibatalkan atau timeout.',
    };
  }
  if (status > 0) {
    let detail = '';
    try {
      const parsed = JSON.parse(bodyText);
      detail = (parsed && parsed.error && parsed.error.message) || parsed.message || '';
    } catch (_) {
      detail = String(bodyText || '').slice(0, 140);
    }
    return {
      code: `http-${status}`,
      message: `HTTP ${status}${detail ? `: ${detail}` : ''}`,
    };
  }
  return {
    code: 'network',
    message: msg || 'Gagal menghubungi server API.',
  };
}

// ---------- SSE Parser (OpenAI-compatible streaming) ----------
function extractChunkText(parsed) {
  if (!parsed || typeof parsed !== 'object') return '';
  const choice = Array.isArray(parsed.choices) ? parsed.choices[0] : null;
  if (choice) {
    if (choice.delta && typeof choice.delta.content === 'string') {
      return choice.delta.content;
    }
    if (choice.message && typeof choice.message.content === 'string') {
      return choice.message.content;
    }
    if (typeof choice.text === 'string') {
      return choice.text;
    }
  }
  // Format Responses/Anthropic fallback ringan jika proxy meneruskan
  if (typeof parsed.delta === 'string') return parsed.delta;
  if (parsed.delta && typeof parsed.delta.text === 'string') return parsed.delta.text;
  return '';
}

function extractUsage(parsed) {
  if (!parsed || typeof parsed !== 'object') return null;
  const u = parsed.usage || (parsed.x_groq && parsed.x_groq.usage);
  if (!u || typeof u !== 'object') return null;
  const inputTokens = Number(u.prompt_tokens ?? u.input_tokens ?? 0);
  const outputTokens = Number(u.completion_tokens ?? u.output_tokens ?? 0);
  if (!Number.isFinite(inputTokens) || !Number.isFinite(outputTokens)) return null;
  if (inputTokens === 0 && outputTokens === 0 && !u.total_tokens) return null;
  return {
    inputTokens: Math.max(0, Math.round(inputTokens)),
    outputTokens: Math.max(0, Math.round(outputTokens)),
  };
}

function createSseParser(onEvent) {
  let buffer = '';
  let dataLines = [];

  function flushEvent() {
    if (!dataLines.length) return;
    const raw = dataLines.join('\n').trim();
    dataLines = [];
    if (!raw) return;
    if (raw === '[DONE]') {
      onEvent({ type: 'done' });
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.error) {
        const errMsg = typeof parsed.error === 'string'
          ? parsed.error
          : (parsed.error.message || JSON.stringify(parsed.error));
        onEvent({ type: 'error', error: errMsg, raw: parsed });
        return;
      }
      const delta = extractChunkText(parsed);
      const usage = extractUsage(parsed);
      const choice = Array.isArray(parsed.choices) ? parsed.choices[0] : null;
      const finishReason = (choice && choice.finish_reason) || null;
      if (delta) onEvent({ type: 'delta', delta, finishReason });
      if (usage) onEvent({ type: 'usage', usage });
      if (finishReason && !delta) onEvent({ type: 'finish', finishReason });
    } catch (_) {
      // Abaikan komentar/baris non-JSON yang bukan frame data valid
    }
  }

  return {
    feed(chunk) {
      if (!chunk) return;
      buffer += String(chunk).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      let idx;
      while ((idx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        if (line === '') {
          flushEvent();
        } else if (line.startsWith(':')) {
          // Komentar SSE / heartbeat — abaikan
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
    },
    end() {
      if (buffer.length > 0) {
        if (buffer.startsWith('data:')) {
          dataLines.push(buffer.slice(5).trimStart());
        }
        buffer = '';
      }
      flushEvent();
    },
  };
}

function parseNonStreamResponse(jsonObj) {
  if (!jsonObj || typeof jsonObj !== 'object') return { text: '', usage: null };
  if (jsonObj.error) {
    const errMsg = typeof jsonObj.error === 'string'
      ? jsonObj.error
      : (jsonObj.error.message || 'API error');
    return { text: '', usage: null, error: errMsg };
  }
  const text = extractChunkText(jsonObj);
  const usage = extractUsage(jsonObj);
  return { text, usage, error: null };
}

// ---------- Token & Biaya (USD per 1M token) ----------
const MODEL_PRICING_TABLE = [
  // [regex, inputPer1M, outputPer1M]
  [/^(llama|qwen|mistral|phi|gemma|codellama|deepseek-r1:)/i, 0, 0], // Ollama lokal umum
  [/gpt-4o-mini/i, 0.15, 0.60],
  [/gpt-4\.1-nano/i, 0.10, 0.40],
  [/gpt-4\.1-mini/i, 0.40, 1.60],
  [/gpt-4\.1/i, 2.00, 8.00],
  [/gpt-4o/i, 2.50, 10.00],
  [/o3-mini|o4-mini/i, 1.10, 4.40],
  [/o1-mini/i, 1.10, 4.40],
  [/o1|o3/i, 10.00, 40.00],
  [/claude.*opus/i, 15.00, 75.00],
  [/claude.*sonnet/i, 3.00, 15.00],
  [/claude.*haiku/i, 0.80, 4.00],
  [/gemini.*2\.5.*pro|gemini.*pro/i, 1.25, 10.00],
  [/gemini.*flash-lite/i, 0.075, 0.30],
  [/gemini.*flash/i, 0.15, 0.60],
  [/deepseek-reasoner|deepseek-r1/i, 0.55, 2.19],
  [/deepseek/i, 0.27, 1.10],
];

function isLocalBaseUrl(baseUrl) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:|\/|$)/i.test(String(baseUrl || '').trim());
}

function getModelPricing(model, baseUrl = '') {
  if (isLocalBaseUrl(baseUrl)) return { inputPer1M: 0, outputPer1M: 0, isLocal: true };
  const m = String(model || '').trim();
  for (const [re, inp, out] of MODEL_PRICING_TABLE) {
    if (re.test(m)) return { inputPer1M: inp, outputPer1M: out, isLocal: false };
  }
  // Tarif fallback moderat untuk model komersial tak dikenal
  return { inputPer1M: 1.00, outputPer1M: 3.00, isLocal: false };
}

function estimateTokens(text) {
  const s = String(text || '');
  if (!s) return 0;
  return Math.max(1, Math.ceil(s.length / 4));
}

function calculateCost(model, inputTokens, outputTokens, baseUrl = '') {
  const p = getModelPricing(model, baseUrl);
  const inTok = Math.max(0, Number(inputTokens) || 0);
  const outTok = Math.max(0, Number(outputTokens) || 0);
  const usd = (inTok / 1_000_000) * p.inputPer1M + (outTok / 1_000_000) * p.outputPer1M;
  return Number.isFinite(usd) ? usd : 0;
}

function estimateRequestCost(model, messages, baseUrl = '', expectedOutTokens = 450) {
  let inTok = 0;
  for (const m of (messages || [])) {
    inTok += estimateTokens(m && m.content) + 4;
  }
  const usd = calculateCost(model, inTok, expectedOutTokens, baseUrl);
  return { inputTokens: inTok, expectedOutTokens, estimatedCostUsd: usd };
}

function formatTokens(n) {
  const v = Math.max(0, Math.round(Number(n) || 0));
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(v);
}

function formatCostUsd(usd) {
  const v = Math.max(0, Number(usd) || 0);
  if (v === 0) return '$0.00';
  if (v < 0.001) return `$${v.toFixed(4)}`;
  if (v < 0.1) return `$${v.toFixed(3)}`;
  return `$${v.toFixed(2)}`;
}

// ---------- Kuota 3 keadaan (known / stale / unknown) ----------
function formatRelativeAge(ts, now = Date.now()) {
  if (!ts || !Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 60) return 'baru saja';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}j lalu`;
  const days = Math.floor(hrs / 24);
  return `${days}h lalu`;
}

function getQuotaDisplay(account, now = Date.now()) {
  if (!account) return { state: 'unknown', hero: '?', sub: '' };
  if (account.kind === 'api') {
    const u = account.usage || {};
    const tk = todayKey(now);
    const sameDay = u.todayDate === tk;
    const cost = sameDay ? (u.todayCostUsd || 0) : 0;
    const toks = sameDay ? ((u.todayInTokens || 0) + (u.todayOutTokens || 0)) : 0;
    return {
      state: 'known',
      hero: formatCostUsd(cost),
      sub: `${formatTokens(toks)} tok`,
      costUsd: cost,
      tokens: toks,
    };
  }
  const prov = WEB_PROVIDERS[account.provider] || WEB_PROVIDERS.muse;
  // Gemini Web: status saja, tanpa usage.
  if (prov.quotaMode === 'status-only') {
    const st = account.loginState === 'pending' ? 'Menunggu login'
      : account.loginState === 'needs-login' ? 'Perlu login'
        : account.sending ? 'Bekerja'
          : account.loaded && account.ready ? 'Diam'
            : account.loaded ? 'Memuat'
              : 'Tidur';
    return {
      state: 'status-only',
      hero: st,
      sub: 'status saja',
    };
  }
  const q = account.quota || {};
  if (typeof q.pct === 'number' && Number.isFinite(q.pct)) {
    const ageMs = q.seenAt ? Math.max(0, now - q.seenAt) : Infinity;
    const stale = ageMs > STALE_QUOTA_MS;
    const ageLabel = q.seenAt ? formatRelativeAge(q.seenAt, now) : '';
    return {
      state: stale ? 'stale' : 'known',
      hero: `${q.pct}%`,
      pct: q.pct,
      sub: stale ? ageLabel : (q.resetText || (q.statusText || 'terbaca')),
      ageLabel,
    };
  }
  return {
    state: 'unknown',
    hero: '?',
    sub: account.loginState === 'needs-login' ? 'Perlu login'
      : account.loginState === 'pending' ? 'Menunggu login'
        : 'kuota ?',
  };
}

// ---------- @mention Akun (urutan terkunci sesuai teks) ----------
function parseAccountMentions(text, accounts) {
  const str = String(text || '');
  if (!str || !Array.isArray(accounts) || !accounts.length) return [];
  // Urutkan nama terpanjang dulu supaya "@Muse Ceo" cocok sebelum "@Muse"
  const byLen = [...accounts]
    .filter((a) => a && a.name && a.name.trim())
    .sort((a, b) => b.name.trim().length - a.name.trim().length);

  const hits = []; // { idx, end, account }
  const lower = str.toLowerCase();
  const usedRanges = [];
  const overlaps = (s, e) => usedRanges.some(([rs, re]) => s < re && e > rs);

  for (const acc of byLen) {
    const needle = '@' + acc.name.trim().toLowerCase();
    let pos = 0;
    while ((pos = lower.indexOf(needle, pos)) !== -1) {
      const end = pos + needle.length;
      const prevCh = pos > 0 ? str[pos - 1] : ' ';
      const nextCh = end < str.length ? str[end] : ' ';
      const validBefore = /[\s([{"',;:!?]/.test(prevCh);
      const validAfter = /[\s)\]}"',.;:!?]/.test(nextCh);
      if (validBefore && validAfter && !overlaps(pos, end)) {
        usedRanges.push([pos, end]);
        hits.push({ idx: pos, account: acc });
      }
      pos = end;
    }
  }
  hits.sort((a, b) => a.idx - b.idx);
  const seen = new Set();
  const ordered = [];
  for (const h of hits) {
    if (seen.has(h.account.id)) continue;
    seen.add(h.account.id);
    ordered.push(h.account);
  }
  return ordered;
}

// ---------- Folder Proyek + @mention File (HANYA Akun API) ----------
const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out',
  '.next', '.nuxt', '.cache', '.venv', 'venv', '__pycache__', 'coverage',
]);

const SECRET_NAME_PATTERNS = [
  /^\.env($|\.)/i,
  /\.pem$/i,
  /\.key$/i,
  /\.p12$/i,
  /\.pfx$/i,
  /\.jks$/i,
  /\.keystore$/i,
  /\.kdbx$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /^\.npmrc$/i,
  /^\.pypirc$/i,
  /^\.netrc$/i,
  /^\.aws$/i,
  /^credentials(\.[a-z0-9]+)?$/i,
  /secrets?\.(json|ya?ml|toml|ini|txt|env)$/i,
  /service[-_]?account.*\.json$/i,
  /hae-secrets\.json$/i,
];

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tiff', '.avif',
  '.pdf', '.zip', '.tar', '.gz', '.bz2', '.xz', '.7z', '.rar', '.dmg', '.pkg',
  '.exe', '.dll', '.so', '.dylib', '.bin', '.wasm', '.class', '.jar', '.o', '.a',
  '.mp3', '.wav', '.ogg', '.flac', '.m4a', '.mp4', '.mov', '.avi', '.mkv', '.webm',
  '.ttf', '.otf', '.woff', '.woff2', '.eot', '.sqlite', '.db', '.psd', '.sketch',
]);

function isSecretFile(relPath) {
  const normPath = String(relPath || '').replace(/\\/g, '/');
  const parts = normPath.split('/').filter(Boolean);
  for (const part of parts) {
    if (part === '.ssh' || part === '.gnupg' || part === '.aws') return true;
    for (const re of SECRET_NAME_PATTERNS) {
      if (re.test(part)) return true;
    }
  }
  return false;
}

function isBinaryBuffer(buf, filePath = '') {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext)) return true;
  if (!Buffer.isBuffer(buf) || buf.length === 0) return false;
  const len = Math.min(buf.length, 8192);
  let nonPrintable = 0;
  for (let i = 0; i < len; i++) {
    const b = buf[i];
    if (b === 0) return true; // null byte = biner
    if (b < 7 || (b > 14 && b < 32)) nonPrintable++;
  }
  return (nonPrintable / len) > 0.25;
}

function extractFileMentions(text) {
  const str = String(text || '');
  // Cocokkan @token yang berbentuk nama/path file (tidak mengandung spasi)
  const re = /(?:^|[\s([{"'])(@([A-Za-z0-9._\-\/\\]+))/g;
  const out = [];
  const seen = new Set();
  let m;
  while ((m = re.exec(str)) !== null) {
    const token = m[2].replace(/[),.;:!?]+$/, '');
    if (!token || seen.has(token)) continue;
    seen.add(token);
    out.push(token);
  }
  return out;
}

function listProjectFiles(projectDir, query = '', limit = 30) {
  if (!projectDir || typeof projectDir !== 'string') return [];
  let rootReal;
  try {
    rootReal = fs.realpathSync(projectDir);
    if (!fs.statSync(rootReal).isDirectory()) return [];
  } catch (_) {
    return [];
  }
  const q = String(query || '').trim().toLowerCase();
  const results = [];
  const MAX_SCAN = 1500;
  let scanned = 0;

  function walk(dir, relPrefix, depth) {
    if (depth > 5 || scanned >= MAX_SCAN || results.length >= limit * 4) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_) {
      return;
    }
    for (const ent of entries) {
      if (scanned >= MAX_SCAN) break;
      const name = ent.name;
      if (ent.isDirectory()) {
        if (IGNORED_DIRS.has(name) || name.startsWith('.')) continue;
        walk(path.join(dir, name), relPrefix ? `${relPrefix}/${name}` : name, depth + 1);
      } else if (ent.isFile()) {
        scanned++;
        const rel = relPrefix ? `${relPrefix}/${name}` : name;
        if (isSecretFile(rel)) continue;
        if (BINARY_EXTENSIONS.has(path.extname(name).toLowerCase())) continue;
        if (!q || rel.toLowerCase().includes(q) || name.toLowerCase().includes(q)) {
          results.push(rel);
        }
      }
    }
  }

  walk(rootReal, '', 0);
  results.sort((a, b) => {
    const aBase = path.basename(a).toLowerCase();
    const bBase = path.basename(b).toLowerCase();
    const aStarts = q && aBase.startsWith(q) ? 0 : 1;
    const bStarts = q && bBase.startsWith(q) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    return a.length - b.length || a.localeCompare(b);
  });
  return results.slice(0, limit);
}

function resolveProjectFileMentions(projectDir, text, opts = {}) {
  const maxBytes = opts.maxBytes || MAX_MENTION_FILE_BYTES;
  const maxFiles = opts.maxFiles || MAX_TOTAL_MENTION_FILES;
  const accountNames = new Set((opts.accountNames || []).map((n) => String(n || '').trim().toLowerCase()));
  const attached = [];
  const rejected = [];

  if (!projectDir || typeof projectDir !== 'string') {
    return { attached, rejected };
  }
  let rootReal;
  try {
    rootReal = fs.realpathSync(projectDir);
    if (!fs.statSync(rootReal).isDirectory()) return { attached, rejected };
  } catch (_) {
    return { attached, rejected };
  }

  const tokens = extractFileMentions(text);
  if (!tokens.length) return { attached, rejected };

  // Bangun indeks file cepat di folder proyek untuk pencocokan nama singkat (@plan1 -> plan1.md)
  const indexed = listProjectFiles(rootReal, '', 500);

  for (const token of tokens) {
    if (attached.length >= maxFiles) break;
    if (accountNames.has(token.toLowerCase())) continue;

    // 1) Tolak traversal eksplisit
    const normTok = token.replace(/\\/g, '/');
    if (normTok.startsWith('/') || normTok.split('/').includes('..')) {
      rejected.push({ token, reason: 'path di luar folder proyek ditolak' });
      continue;
    }

    // 2) Tolak rahasia sejak awal sebelum dibaca
    if (isSecretFile(normTok)) {
      rejected.push({ token, reason: 'file rahasia/sensitif ditolak' });
      continue;
    }

    // 3) Cari path kandidat: exact path dulu, lalu basename persis, lalu stem tanpa ekstensi
    let relTarget = null;
    const directAbs = path.resolve(rootReal, normTok);
    if (directAbs.startsWith(rootReal + path.sep) && fs.existsSync(directAbs)) {
      try {
        if (fs.statSync(directAbs).isFile()) relTarget = normTok;
      } catch (_) {}
    }
    if (!relTarget) {
      const low = normTok.toLowerCase();
      relTarget =
        indexed.find((f) => f.toLowerCase() === low) ||
        indexed.find((f) => path.basename(f).toLowerCase() === low) ||
        indexed.find((f) => path.basename(f, path.extname(f)).toLowerCase() === low) ||
        null;
    }
    if (!relTarget) continue; // Bukan file di proyek (mungkin @mention nama akun / teks biasa)

    if (isSecretFile(relTarget)) {
      rejected.push({ token, file: relTarget, reason: 'file rahasia/sensitif ditolak' });
      continue;
    }

    const fullPath = path.resolve(rootReal, relTarget);
    let realTarget;
    try {
      realTarget = fs.realpathSync(fullPath);
    } catch (_) {
      continue;
    }
    if (realTarget !== rootReal && !realTarget.startsWith(rootReal + path.sep)) {
      rejected.push({ token, file: relTarget, reason: 'symlink keluar folder proyek ditolak' });
      continue;
    }

    let st;
    try {
      st = fs.statSync(realTarget);
    } catch (_) {
      continue;
    }
    if (!st.isFile()) continue;
    if (st.size > maxBytes) {
      rejected.push({
        token,
        file: relTarget,
        reason: `melebihi batas ${Math.round(maxBytes / 1024)}KB (${Math.round(st.size / 1024)}KB)`,
      });
      continue;
    }

    let buf;
    try {
      buf = fs.readFileSync(realTarget);
    } catch (_) {
      rejected.push({ token, file: relTarget, reason: 'gagal membaca file' });
      continue;
    }

    if (isBinaryBuffer(buf, relTarget)) {
      rejected.push({ token, file: relTarget, reason: 'file biner ditolak' });
      continue;
    }

    if (attached.some((x) => x.file === relTarget)) continue;
    attached.push({
      token,
      file: relTarget,
      size: buf.length,
      content: buf.toString('utf8'),
    });
  }

  return { attached, rejected };
}

// ---------- Konteks builder lintas provider ----------
function buildApiMessages(transcript, currentUserText, fileContexts = [], accountName = '') {
  const messages = [];
  const hist = Array.isArray(transcript) ? transcript : [];
  let msgCount = 0;

  for (const item of hist) {
    if (!item || item.system) continue;
    if (item.from === 'me') {
      const txt = String(item.text || '').trim();
      if (txt) {
        messages.push({ role: 'user', content: txt });
        msgCount++;
      }
      // Sertakan balasan slot dalam turn tersebut (jika format turn-slots)
      if (Array.isArray(item.slots)) {
        for (const sl of item.slots) {
          if (sl && sl.status === 'done' && sl.text) {
            const label = sl.accountName || sl.name || 'Asisten';
            const isSelf = accountName && label === accountName;
            messages.push({
              role: 'assistant',
              content: isSelf ? sl.text : `[${label}]: ${sl.text}`,
            });
            msgCount++;
          }
        }
      }
    } else if (item.text) {
      const label = item.name || 'Asisten';
      const isSelf = accountName && label === accountName;
      messages.push({
        role: 'assistant',
        content: isSelf ? item.text : `[${label}]: ${item.text}`,
      });
      msgCount++;
    }
  }

  let userContent = String(currentUserText || '').trim();
  if (Array.isArray(fileContexts) && fileContexts.length > 0) {
    const blocks = fileContexts.map((f) =>
      `--- FILE: ${f.file} (${f.size} bytes) ---\n${f.content}\n--- END FILE: ${f.file} ---`);
    userContent = `${userContent}\n\n[Konteks file lokal dari folder proyek]\n${blocks.join('\n\n')}`;
  }

  // Hindari dobel user message jika currentUserText sudah identik dengan pesan terakhir di transcript
  const last = messages[messages.length - 1];
  const alreadyLast = last && last.role === 'user' && last.content === String(currentUserText || '').trim();
  if (alreadyLast) {
    messages[messages.length - 1] = { role: 'user', content: userContent };
  } else {
    messages.push({ role: 'user', content: userContent });
    msgCount++;
  }

  const approxTokens = messages.reduce((sum, m) => sum + estimateTokens(m.content) + 4, 0);
  const fileNote = fileContexts.length
    ? ` + ${fileContexts.length} file (${fileContexts.map((f) => path.basename(f.file)).join(', ')})`
    : '';
  const seenText = `seluruh thread (${msgCount} pesan · ~${formatTokens(approxTokens)} tok${fileNote})`;

  return { messages, msgCount, approxTokens, seenText };
}

// Prompt untuk slot WEB (muse.ai / claude.ai / gemini).
// PENTING (bug v0.4.0, 12 Des 2026): slot web TIDAK punya system prompt
// tersembunyi — semua teks yang diketik ke composer jadi pesan yang TERLIHAT
// di aplikasi web. Jadi konteks thread TIDAK BOLEH ditempel di sini; kalau
// ditempel, konteks bocor sebagai isi pesan ("Konteks singkat sebelumnya:
// ... Pesan sekarang: ..."). Desain yang benar: web = mention + pesan
// terakhir saja. Konteks penuh hanya untuk Akun API lewat messages array
// ber-role di buildApiMessages. recentCount selalu 0 di sini.
function buildWebPrompt(transcript, currentUserText, opts = {}) {
  const prefix = opts.prefix || '';
  const trimmedCurrent = String(currentUserText || '').trim();
  const prompt = `${prefix}${trimmedCurrent}`;
  return { prompt, recentCount: 0, seenText: 'mention + pesan ini saja' };
}

// ---------- Backup Terenkripsi (scrypt + AES-256-GCM) ----------
const BACKUP_FORMAT = 'haemuse-backup';
const BACKUP_VERSION = 1;

function encryptBackup(payloadObj, password) {
  const pass = String(password || '');
  if (pass.length < 6) {
    throw new Error('Kata sandi backup minimal 6 karakter.');
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(pass, salt, 32, { N: 16384, r: 8, p: 1 });
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plain = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    kdf: 'scrypt',
    cipher: 'aes-256-gcm',
    createdAt: Date.now(),
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: enc.toString('base64'),
  }, null, 2);
}

function decryptBackup(envelopeStr, password) {
  const pass = String(password || '');
  if (!pass) throw new Error('Masukkan kata sandi backup.');
  let env;
  try {
    env = typeof envelopeStr === 'string' ? JSON.parse(envelopeStr) : envelopeStr;
  } catch (_) {
    throw new Error('File backup tidak valid (bukan JSON).');
  }
  if (!env || env.format !== BACKUP_FORMAT || env.version !== BACKUP_VERSION) {
    throw new Error('Format file backup HaeMuse tidak dikenali.');
  }
  if (!env.salt || !env.iv || !env.tag || !env.data) {
    throw new Error('File backup rusak atau tidak lengkap.');
  }
  try {
    const salt = Buffer.from(env.salt, 'base64');
    const iv = Buffer.from(env.iv, 'base64');
    const tag = Buffer.from(env.tag, 'base64');
    const data = Buffer.from(env.data, 'base64');
    const key = crypto.scryptSync(pass, salt, 32, { N: 16384, r: 8, p: 1 });
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(data), decipher.final()]);
    return JSON.parse(dec.toString('utf8'));
  } catch (_) {
    throw new Error('Kata sandi salah atau file backup telah berubah/rusak.');
  }
}

module.exports = {
  WEB_PROVIDERS,
  API_PRESETS,
  MAX_MENTION_FILE_BYTES,
  MAX_TOTAL_MENTION_FILES,
  STALE_QUOTA_MS,
  todayKey,
  normalizeAccount,
  normalizeBaseUrl,
  buildApiEndpoint,
  classifyApiError,
  createSseParser,
  parseNonStreamResponse,
  getModelPricing,
  isLocalBaseUrl,
  estimateTokens,
  calculateCost,
  estimateRequestCost,
  formatTokens,
  formatCostUsd,
  formatRelativeAge,
  getQuotaDisplay,
  parseAccountMentions,
  isSecretFile,
  isBinaryBuffer,
  extractFileMentions,
  listProjectFiles,
  resolveProjectFileMentions,
  buildApiMessages,
  buildWebPrompt,
  encryptBackup,
  decryptBackup,
};
