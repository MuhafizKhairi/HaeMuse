'use strict';
/*
 * HaeMuse v0.4.0 — Unit tests untuk Dashboard Kuota, Monitor 7 Hari,
 * Auto Approve Berkategori, Chat Bar Obsidian Prism, & Fitur Orca.
 * Jalankan: node scripts/test-quota.js
 */

const assert = require('assert');
const vm = require('vm');
const {
  FIVE_HOUR_MS,
  DAY_MS,
  normalizeAutoApprovePolicy,
  detectSensitiveAction,
  evaluateAutoApprove,
  formatCountdown,
  parseWebQuotaText,
  getAccountQuotaSummary,
  normalizeMonitor,
  recordActivity,
  getSevenDaySeries,
  getThirtyDayHeatmap,
  getAccountWorkStatus,
  computeMonitorSummary,
  getModelBadge,
  getModelAccentColor,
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
  formatTopupTokens,
  sliceUsageDialogSection,
  extractEmbeddedQuotaFromText,
  parseUsageJson,
  parseRscSubscriptionResponse,
  extractActionIdFromBundle,
  extractNextScriptUrls,
  fetchSubscriptionActionDirect,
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
} = require('../quota-logic');
const { todayKey } = require('../api-logic');

let passed = 0;
let failed = 0;
const pending = [];
function test(name, fn) {
  pending.push(Promise.resolve()
    .then(fn)
    .then(() => { console.log(`ok - ${name}`); passed++; })
    .catch((err) => { console.error(`FAIL - ${name}: ${err.message}`); failed++; }));
}

const NOW = new Date('2026-12-12T10:00:00Z').getTime();

// 1. Dashboard kuota: API tampil dolar + token + bar 5-jam/mingguan
test('kuota API tampil dolar + token + jendela 5-jam & mingguan', () => {
  const acc = {
    id: 'a1', kind: 'api', provider: 'api', name: 'OpenAI Kerja', model: 'gpt-4o-mini',
    usage: {
      todayDate: todayKey(NOW), todayCostUsd: 0.50, todayInTokens: 12000, todayOutTokens: 8000,
      totalCostUsd: 2.50, totalInTokens: 100000, totalOutTokens: 50000,
    },
  };
  const q = getAccountQuotaSummary(acc, NOW);
  assert.strictEqual(q.state, 'known');
  assert.strictEqual(q.hero, '$0.50');
  assert.strictEqual(q.sub, '20k tok');
  assert.strictEqual(q.fiveHourPct, 25); // 0.50 / 2.00 default budget
  assert.strictEqual(q.weeklyPct, 25);   // 2.50 / 10.00 weekly budget
  assert.strictEqual(q.health, 'Healthy');
  assert.ok(q.fiveHourReset.length > 0);
});

// 2. Dashboard kuota: Web segar vs basi ('2j lalu')
test('kuota Web segar = known, basi (>30m) = stale dengan label 2j lalu', () => {
  const fresh = getAccountQuotaSummary({
    id: 'w1', kind: 'web', provider: 'claude', name: 'Claude Pro',
    quota: { pct: 65, fiveHourPct: 65, weeklyPct: 82, seenAt: NOW - 5 * 60 * 1000, resetText: 'Reset in 37m' },
  }, NOW);
  assert.strictEqual(fresh.state, 'known');
  assert.strictEqual(fresh.hero, '65%');
  assert.strictEqual(fresh.fiveHourPct, 65);
  assert.strictEqual(fresh.weeklyPct, 82);
  assert.strictEqual(fresh.stale, false);

  const stale = getAccountQuotaSummary({
    id: 'w1', kind: 'web', provider: 'claude', name: 'Claude Pro',
    quota: { pct: 40, seenAt: NOW - 2 * 60 * 60 * 1000, resetText: 'Reset in 1h' },
  }, NOW);
  assert.strictEqual(stale.state, 'stale');
  assert.strictEqual(stale.stale, true);
  assert.strictEqual(stale.sub, '2j lalu');
  assert.strictEqual(stale.health, 'Stale');
});

// 3. Dashboard kuota: Web tidak terbaca tampil '?' & Gemini tetap status-only
test('kuota Web tak terbaca tampil "?" dan Gemini Web tampil status saja', () => {
  const unk = getAccountQuotaSummary({
    id: 'w2', kind: 'web', provider: 'muse', name: 'Muse 1', quota: { pct: null, seenAt: null },
  }, NOW);
  assert.strictEqual(unk.state, 'unknown');
  assert.strictEqual(unk.hero, '?');

  const gem = getAccountQuotaSummary({
    id: 'g1', kind: 'web', provider: 'gemini', name: 'Gemini', loaded: true, ready: true, sending: false,
  }, NOW);
  assert.strictEqual(gem.state, 'status-only');
  assert.strictEqual(gem.hero, 'Diam');
  assert.strictEqual(gem.fiveHourPct, null);
});

// 3b. REGRESI bug v0.4.0 (12 Des 2026): kuota '?' bisu — sekarang alasannya
// jujur tampil (quotaNote), bukan 'kuota ?' tanpa penjelasan.
test('kuota Web tak terbaca tampilkan alasan jujur (quotaNote), bukan "?" bisu', () => {
  const noted = getAccountQuotaSummary({
    id: 'w3', kind: 'web', provider: 'muse', name: 'Muse 1', loginState: 'ready',
    quota: { pct: null, seenAt: NOW, quotaNote: 'kuota tidak terbaca di halaman ini — buka menu Usage di web sekali' },
  }, NOW);
  assert.strictEqual(noted.state, 'unknown');
  assert.strictEqual(noted.hero, '?');
  assert.ok(noted.sub.includes('menu Usage'), `sub harus berisi alasan, dapat: ${noted.sub}`);

  const plain = getAccountQuotaSummary({
    id: 'w4', kind: 'web', provider: 'muse', name: 'Muse 2', loginState: 'ready',
    quota: { pct: null, seenAt: null },
  }, NOW);
  assert.strictEqual(plain.sub, 'kuota ?');
});

// 4. Parser teks kuota halaman Web (5-jam, mingguan, reset)
test('parseWebQuotaText ekstrak 5-hour %, weekly %, dan estimasi reset', () => {
  const claudeTxt = '5-Hour Window 65% used, resets in 37m. Weekly limit 92% used, resets in 6d 19h.';
  const p = parseWebQuotaText(claudeTxt, 'claude');
  assert.strictEqual(p.fiveHourPct, 65);
  assert.strictEqual(p.weeklyPct, 92);
  assert.ok(p.fiveHourReset.includes('37m'));
  assert.ok(p.weeklyReset.includes('6d'));

  const gem = parseWebQuotaText('Weekly limit 50% used', 'gemini');
  assert.strictEqual(gem.pct, null);

  // Teks gaya popover Usage (yang dulu tidak ikut di-scrape — body chat saja):
  const popover = 'Usage\n5-hour limit 42% used\nResets in 3h 12m\nWeekly limit 71% used';
  const pp = parseWebQuotaText(popover, 'muse');
  assert.strictEqual(pp.fiveHourPct, 42);
  assert.strictEqual(pp.weeklyPct, 71);
  assert.ok(pp.fiveHourReset.includes('3h'));

  // Teks tanpa % sama sekali -> pct null (bukan angka ngawur)
  const none = parseWebQuotaText('Selamat datang di Muse. Mulai percakapan baru.', 'muse');
  assert.strictEqual(none.pct, null);
  assert.strictEqual(none.fiveHourPct, null);
  assert.strictEqual(none.weeklyPct, null);
});

// 4b. REGRESI 12 Des 22:15 WIB — halaman Usage Muse (Indonesia).
// Bukti screenshot: "Paket gratis 86% digunakan / Batas mingguan diatur
// ulang pada 14 Des / Token tambahan 0% digunakan (sisa 50 M token)".
// Parser lama: pct null (keyword "digunakan" ada SETELAH %, bukan sebelum),
// reset kosong ("diatur ulang pada" tidak dikenali), dan kalau pun cocok,
// "Token tambahan 0%" bisa kebaca sebagai kuota utama (pct=0, salah).
test('parseWebQuotaText baca halaman Usage Muse Indonesia (86%, reset 14 Des)', () => {
  const usage = [
    'Penggunaan',
    'Paket gratis',
    '86% digunakan',
    'Batas mingguan diatur ulang pada 14 Des',
    'Token tambahan',
    '0% digunakan (sisa 50 M token)',
    'Tidak pernah kedaluwarsa',
  ].join('\n');
  const p = parseWebQuotaText(usage, 'muse');
  assert.strictEqual(p.pct, 86);
  assert.strictEqual(p.weeklyPct, 86);
  assert.ok(p.resetText.includes('14 Des'), `resetText=${p.resetText}`);
  assert.ok(p.weeklyReset.includes('14 Des'), `weeklyReset=${p.weeklyReset}`);
  assert.ok(p.additionalTokensText.includes('50 M'), `extra=${p.additionalTokensText}`);
  // "Token tambahan 0%" TIDAK BOLEH jadi pct.
  assert.notStrictEqual(p.pct, 0);
  // Varian satu baris (innerText diratakan):
  const flat = 'Penggunaan Paket gratis 86% digunakan Batas mingguan diatur ulang pada 14 Des Token tambahan 0% digunakan (sisa 50 M token)';
  const pf = parseWebQuotaText(flat, 'muse');
  assert.strictEqual(pf.pct, 86);
  assert.ok(pf.resetText.includes('14 Des'));
});

// 5. Countdown formatter
test('formatCountdown tampilkan menit, jam, dan hari dengan rapi', () => {
  assert.strictEqual(formatCountdown(NOW + 37 * 60 * 1000, NOW), '37m');
  assert.strictEqual(formatCountdown(NOW + (2 * 60 + 15) * 60 * 1000, NOW), '2j 15m');
  assert.strictEqual(formatCountdown(NOW + (6 * 24 + 19) * 60 * 60 * 1000, NOW), '6h 19j');
  assert.strictEqual(formatCountdown(NOW + 10 * 1000, NOW), 'segera');
});

// 6. Monitor: rekam aktivitas & seri 7 hari selalu 7 titik
test('recordActivity & getSevenDaySeries hasilkan tepat 7 hari dengan agregasi benar', () => {
  let mon = normalizeMonitor(null);
  mon = recordActivity(mon, 'open', { accountId: 'a1' }, NOW - 2 * DAY_MS);
  mon = recordActivity(mon, 'message', { accountId: 'a1', tokens: 1200, newSession: true }, NOW);
  mon = recordActivity(mon, 'message', { accountId: 'a1', tokens: 800 }, NOW);

  const s7 = getSevenDaySeries(mon, NOW);
  assert.strictEqual(s7.length, 7);
  assert.strictEqual(s7[6].messages, 2);
  assert.strictEqual(s7[6].sessions, 1);
  assert.strictEqual(s7[6].tokens, 2000);
  assert.strictEqual(s7[4].opened, 1);
  assert.strictEqual(mon.totalOpened, 1);
  assert.strictEqual(mon.totalMessages, 2);
});

// 7. Monitor: heatmap 30 hari menghasilkan 30 sel level 0..4
test('getThirtyDayHeatmap hasilkan 30 sel dengan skala level 0..4', () => {
  let mon = normalizeMonitor(null);
  mon = recordActivity(mon, 'message', { accountId: 'a1', messages: 10 }, NOW);
  mon = recordActivity(mon, 'open', { accountId: 'a1' }, NOW - 5 * DAY_MS);
  const hm = getThirtyDayHeatmap(mon, NOW);
  assert.strictEqual(hm.length, 30);
  assert.strictEqual(hm[29].level, 4);
  assert.ok(hm[24].level >= 1 && hm[24].level <= 4);
  assert.strictEqual(hm[0].level, 0);
});

// 8. Monitor summary: login x/y, tab hangat/tidur, perbandingan novel Three-Body Problem
test('computeMonitorSummary hitung login x/y, tab hangat/tidur, & novel comparison', () => {
  let mon = normalizeMonitor(null);
  mon = recordActivity(mon, 'session', { accountId: 'a1' }, NOW);
  mon = recordActivity(mon, 'open', { accountId: 'w1' }, NOW);

  const accounts = [
    {
      id: 'a1', kind: 'api', provider: 'api', name: 'API 1', model: 'gpt-4o',
      hasApiKey: true, verified: true,
      usage: { totalInTokens: 200000, totalOutTokens: 100000 },
    },
    { id: 'w1', kind: 'web', provider: 'muse', name: 'Muse 1', loginState: 'ready', loaded: true, ready: true },
    { id: 'w2', kind: 'web', provider: 'claude', name: 'Claude 1', loginState: 'needs-login', loaded: false, ready: false },
  ];
  const sum = computeMonitorSummary(accounts, mon, NOW);
  assert.strictEqual(sum.loggedInCount, 2);
  assert.strictEqual(sum.totalAccounts, 3);
  assert.strictEqual(sum.warmTabs, 1);
  assert.strictEqual(sum.sleepingTabs, 1);
  assert.strictEqual(sum.totalOpened, 1);
  assert.strictEqual(sum.favoriteModel, 'gpt-4o');
  assert.ok(sum.novelComparison.includes('Three-Body Problem'));
});

// 9. Status kerja per akun + Hibernation jujur ("Tidur, butuh bangun dulu")
test('getAccountWorkStatus jujur: Sedang bekerja / Diam / Tidur, butuh bangun dulu', () => {
  const working = getAccountWorkStatus({ kind: 'api', sending: true, lastActiveAt: NOW - 30000 }, NOW);
  assert.strictEqual(working.code, 'working');
  assert.strictEqual(working.label, 'Sedang bekerja');

  const sleeping = getAccountWorkStatus({ kind: 'web', loaded: false, ready: false, lastOpenedAt: NOW - 3600000 }, NOW);
  assert.strictEqual(sleeping.code, 'hibernated');
  assert.strictEqual(sleeping.label, 'Tidur, butuh bangun dulu');
  assert.strictEqual(sleeping.needsWake, true);
  assert.strictEqual(sleeping.lastActiveLabel, '1j lalu');

  const idle = getAccountWorkStatus({ kind: 'web', loaded: true, ready: true, sending: false }, NOW);
  assert.strictEqual(idle.code, 'idle');
  assert.strictEqual(idle.label, 'Diam');
});

// 10. Auto Approve: kategori sensitif SELALU dikunci false walau dipaksa true
test('normalizeAutoApprovePolicy memaksa payment/deleteData/password/otp selalu false', () => {
  const pol = normalizeAutoApprovePolicy({
    uploadLink: true,
    driveStorage: true,
    sendMessage: false,
    payment: true,
    deleteData: true,
    password: true,
    otp: true,
  });
  assert.strictEqual(pol.uploadLink, true);
  assert.strictEqual(pol.driveStorage, true);
  assert.strictEqual(pol.sendMessage, false);
  assert.strictEqual(pol.payment, false);
  assert.strictEqual(pol.deleteData, false);
  assert.strictEqual(pol.password, false);
  assert.strictEqual(pol.otp, false);
});

// 11. Auto Approve: evaluasi kategori aman yang ON vs OFF
test('evaluateAutoApprove mengizinkan kategori aman jika ON dan menolak jika OFF', () => {
  const pol = { uploadLink: true, driveStorage: false, sendMessage: true };
  const r1 = evaluateAutoApprove('uploadLink', 'Upload laporan mingguan.pdf ke tautan tim', pol);
  assert.strictEqual(r1.allowed, true);
  assert.strictEqual(r1.lockedManual, false);

  const r2 = evaluateAutoApprove('driveStorage', 'Simpan catatan rapat ke Google Drive', pol);
  assert.strictEqual(r2.allowed, false);
  assert.strictEqual(r2.lockedManual, false);
});

// 12. Keamanan kritis: pembayaran, hapus data, password, OTP selalu diblokir
test('evaluateAutoApprove SELALU memblokir pembayaran, hapus data, password, & OTP', () => {
  const allOn = {
    uploadLink: true, driveStorage: true, sendMessage: true,
    payment: true, deleteData: true, password: true, otp: true,
  };
  const cases = [
    ['payment', 'Lanjutkan proses'],
    ['sendMessage', 'Tolong bayar tagihan dan transfer uang ke rekening 123'],
    ['driveStorage', 'Hapus semua data di folder produksi secara permanen'],
    ['sendMessage', 'Kirimkan password dan API key akun admin saya'],
    ['sendMessage', 'Masukkan kode OTP 849201 untuk verifikasi 2FA'],
  ];
  for (const [cat, txt] of cases) {
    const res = evaluateAutoApprove(cat, txt, allOn);
    assert.strictEqual(res.allowed, false, `Harus blokir: ${txt}`);
    assert.strictEqual(res.lockedManual, true, `Harus lockedManual: ${txt}`);
  }
});

// 13. Deteksi aksi sensitif untuk prompt aman = null
test('detectSensitiveAction tidak false-positive pada prompt rutin aman', () => {
  assert.strictEqual(detectSensitiveAction('Ringkas 3 progres sprint minggu ini'), null);
  assert.strictEqual(detectSensitiveAction('Buat jadwal belajar bahasa Inggris 30 menit'), null);
});

// 14. Chat bar Obsidian Prism: model badge & Follow Model accent
test('getModelBadge & getModelAccentColor hasilkan badge dan warna sesuai model', () => {
  assert.strictEqual(getModelBadge('o3-mini').text, 'Reasoning');
  assert.strictEqual(getModelBadge('gpt-4o-mini').text, 'Fast');
  assert.strictEqual(getModelBadge('claude-3-7-sonnet').text, 'Pro');
  assert.strictEqual(getModelBadge('llama3.2').text, 'Local');
  assert.strictEqual(getModelBadge('any', true).text, 'Terkunci');

  const claudeCol = getModelAccentColor('claude-3-7-sonnet', 'dark');
  const gptCol = getModelAccentColor('gpt-4o', 'dark');
  const gemCol = getModelAccentColor('gemini-2.5-pro', 'light');
  assert.ok(claudeCol && gptCol && gemCol);
  assert.notStrictEqual(claudeCol, gptCol);
});

// 15. Orca Hibernation: isSafeRestoreUrl hanya izinkan domain provider sah
test('isSafeRestoreUrl hanya memulihkan URL dalam domain provider yang sah', () => {
  assert.strictEqual(isSafeRestoreUrl('https://muse.ai/chat/abc123', 'muse'), true);
  assert.strictEqual(isSafeRestoreUrl('https://claude.ai/chat/xyz', 'claude'), true);
  assert.strictEqual(isSafeRestoreUrl('https://gemini.google.com/app/123', 'gemini'), true);
  assert.strictEqual(isSafeRestoreUrl('https://evil.example.com/phish', 'muse'), false);
  assert.strictEqual(isSafeRestoreUrl('javascript:alert(1)', 'claude'), false);
});

// 16. Orca Bots Persona: normalisasi, system prompt, & status "butuh kamu"
test('Bots persona bangun system prompt dari memori & deteksi status butuh kamu', () => {
  const p = normalizePersona({ botName: 'RisetBot', memory: 'Jawab selalu pakai poin ringkas.' }, 'Akun A');
  const sys = buildPersonaSystemPrompt(p);
  assert.ok(sys.includes('RisetBot'));
  assert.ok(sys.includes('poin ringkas'));
  assert.strictEqual(buildPersonaSystemPrompt({ botName: 'Kosong', memory: '' }), null);

  const ny1 = computeNeedsYou({ id: 'w1', kind: 'web', loginState: 'needs-login' }, []);
  assert.strictEqual(ny1.needsYou, true);

  const ny2 = computeNeedsYou({ id: 'a1', kind: 'api', persona: { needsYou: false } }, [
    { accountId: 'a1', name: 'Tugas A', lastStatus: 'blocked-sensitive' },
  ]);
  assert.strictEqual(ny2.needsYou, true);
  assert.ok(ny2.reason.includes('Tugas A'));
});

// 17. Orca Hot-Swap: membawa ringkasan pesan terakhir + draf tanpa kehilangan konteks
test('buildHandoffContext membawa riwayat terakhir, draf, dan file terlampir', () => {
  const handoff = buildHandoffContext({
    fromAccount: { id: 'a1', name: 'OpenAI Kerja' },
    toAccount: { id: 'a2', name: 'Claude API' },
    messages: [
      { role: 'user', text: 'Bantu review arsitektur IPC' },
      { role: 'assistant', text: 'Bagian preload sudah aman pakai contextBridge.' },
    ],
    draftText: 'Lanjutkan cek @main.js',
    attachedFiles: ['main.js'],
  });
  assert.strictEqual(handoff.fromName, 'OpenAI Kerja');
  assert.strictEqual(handoff.toName, 'Claude API');
  assert.strictEqual(handoff.recentMessages.length, 2);
  assert.strictEqual(handoff.draftText, 'Lanjutkan cek @main.js');
  assert.ok(handoff.summary.includes('OpenAI Kerja'));
  assert.ok(handoff.summary.includes('preload'));
});

// 18. Orca Scheduled Automations: hitung jadwal interval / harian / mingguan & due check
test('computeNextRunAt & isAutomationDue bekerja untuk interval, harian, dan mingguan', () => {
  const auto = normalizeAutomation({
    accountId: 'a1', name: 'Cek harian', prompt: 'Ringkas backlog',
    scheduleType: 'interval', intervalMin: 30, enabled: true, lastRunAt: NOW,
  }, NOW);
  assert.strictEqual(auto.nextRunAt, NOW + 30 * 60 * 1000);
  assert.strictEqual(isAutomationDue(auto, NOW + 29 * 60 * 1000), false);
  assert.strictEqual(isAutomationDue(auto, NOW + 30 * 60 * 1000), true);
  assert.strictEqual(formatScheduleLabel(auto), 'Tiap 30 menit');

  const daily = normalizeAutomation({
    accountId: 'a1', name: 'Pagi', prompt: 'Halo',
    scheduleType: 'daily', timeOfDay: '09:00', enabled: true,
  }, NOW);
  assert.ok(daily.nextRunAt > NOW);
  assert.strictEqual(formatScheduleLabel(daily), 'Harian 09:00');

  const off = normalizeAutomation({ ...auto, enabled: false }, NOW);
  assert.strictEqual(off.nextRunAt, null);
  assert.strictEqual(isAutomationDue(off, NOW + FIVE_HOUR_MS), false);
});

// 19. Orca Scheduled Automations: keamanan menolak pengiriman pembayaran/password/OTP
test('checkAutomationSafety memblokir automasi berisi pembayaran/password/OTP dan menghormati policy', () => {
  const polOn = { sendMessage: true, uploadLink: true, driveStorage: true };
  const polOff = { sendMessage: false, uploadLink: false, driveStorage: false };

  const safeAuto = { category: 'sendMessage', prompt: 'Buat ringkasan catatan meeting hari ini' };
  assert.strictEqual(checkAutomationSafety(safeAuto, polOn).ok, true);
  assert.strictEqual(checkAutomationSafety(safeAuto, polOff).status, 'needs-approval');

  const payAuto = { category: 'sendMessage', prompt: 'Lakukan checkout dan bayar tagihan listrik sekarang' };
  const rPay = checkAutomationSafety(payAuto, polOn);
  assert.strictEqual(rPay.ok, false);
  assert.strictEqual(rPay.status, 'blocked-sensitive');
  assert.strictEqual(rPay.lockedManual, true);

  const otpAuto = { category: 'sendMessage', prompt: 'Ambil kode OTP dari inbox lalu teruskan' };
  const rOtp = checkAutomationSafety(otpAuto, polOn);
  assert.strictEqual(rOtp.ok, false);
  assert.strictEqual(rOtp.status, 'blocked-sensitive');

  const pwAuto = { category: 'sendMessage', prompt: 'Kirim password akun server ke grup' };
  const rPw = checkAutomationSafety(pwAuto, polOn);
  assert.strictEqual(rPw.ok, false);
  assert.strictEqual(rPw.status, 'blocked-sensitive');
});

// 20. REGRESI v0.4.3 — teks Usage Inggris (akun Hafiz bisa berbahasa Inggris):
// "Free plan 86% used / Weekly limit resets on Dec 16 / Additional tokens
// 0% used (1B tokens left)". Parser lama: reset "Dec 16" tidak kebaca
// (pola tanggal digit-dulu) dan token tambahan "(1B tokens left)" tidak
// dikenali (hanya kenal "remaining/sisa").
test('parseWebQuotaText baca halaman Usage Muse Inggris (86%, reset Dec 16)', () => {
  const usageEn = [
    'Usage',
    'Free plan',
    '86% used',
    'Weekly limit resets on Dec 16',
    'Additional tokens',
    '0% used (1B tokens left)',
    'Never expires',
  ].join('\n');
  const p = parseWebQuotaText(usageEn, 'muse');
  assert.strictEqual(p.pct, 86);
  assert.strictEqual(p.weeklyPct, 86);
  assert.ok(p.resetText.includes('Dec 16'), `resetText=${p.resetText}`);
  assert.ok(p.additionalTokensText.includes('1B'), `extra=${p.additionalTokensText}`);
  assert.notStrictEqual(p.pct, 0);
});

// 21. Fallback kandidat URL (logika murni v0.4.3): scrape pertama yang
// menghasilkan % menang; kalau semua kosong, attempts lengkap untuk diagnosa.
test('selectQuotaFromScrapes pilih kandidat pertama yang berisi %, sisanya jadi diagnosa', () => {
  const win = selectQuotaFromScrapes([
    { url: 'https://muse.ai/settings/usage', finalUrl: 'https://muse.ai/settings/usage', text: 'Pengaturan Umum Bahasa' },
    { url: 'https://muse.ai/settings', finalUrl: 'https://muse.ai/settings', text: 'Paket gratis\n86% digunakan\nBatas mingguan diatur ulang pada 14 Des' },
  ], 'muse');
  assert.strictEqual(win.parsed.pct, 86);
  assert.ok(win.url.includes('/settings'), `url=${win.url}`);
  assert.strictEqual(win.attempts.length, 2);
  assert.strictEqual(win.attempts[0].pct, null);

  const lose = selectQuotaFromScrapes([
    { url: 'https://muse.ai/settings/usage', finalUrl: 'https://muse.ai/settings', text: '' },
    { url: 'https://muse.ai/settings', finalUrl: 'https://muse.ai/settings', text: 'Selamat datang di Muse.' },
  ], 'muse');
  assert.strictEqual(lose.parsed, null);
  assert.strictEqual(lose.attempts.length, 2);
  assert.strictEqual(lose.attempts[0].text, '');
});

// 22. Diagnosa halaman kosong (v0.4.3): URL, panjang teks 0, head kosong,
// dan ringkasan satu baris menyebut URL + "0 karakter".
test('buildQuotaDiag catat URL + panjang teks + head 500 karakter untuk halaman kosong', () => {
  const diag = buildQuotaDiag([
    { url: 'https://muse.ai/settings/usage', finalUrl: 'https://muse.ai/settings', text: '' },
    { url: 'https://muse.ai/settings', finalUrl: 'https://muse.ai/settings', text: '', error: 'timeout' },
  ], 'angka kuota tidak muncul di halaman Usage', 1790000000000);
  assert.strictEqual(diag.at, 1790000000000);
  assert.strictEqual(diag.attempts.length, 2);
  assert.strictEqual(diag.attempts[0].textLen, 0);
  assert.strictEqual(diag.attempts[0].textHead, '');
  assert.strictEqual(diag.error, 'angka kuota tidak muncul di halaman Usage');
  const sum = summarizeQuotaDiag(diag);
  assert.ok(sum.includes('muse.ai/settings'), `summary=${sum}`);
  assert.ok(sum.includes('0 karakter'), `summary=${sum}`);

  // normalizeQuotaDiag memotong head ke 500 karakter & attempts ke 4.
  const long = normalizeQuotaDiag({ at: 1, attempts: [{ url: 'u', textLen: 9999, textHead: 'x'.repeat(900), pct: null, error: '' }] });
  assert.strictEqual(long.attempts[0].textHead.length, 500);
  assert.strictEqual(summarizeQuotaDiag(null), '');
  assert.strictEqual(summarizeQuotaDiag({}), '');
});

// 23. Deteksi URL halaman Usage vs login (dipakai pemicu slot & redirect).
test('looksLikeUsagePage / looksLikeLoginPage kenali rute Settings/Usage & login', () => {
  assert.strictEqual(looksLikeUsagePage('https://muse.ai/settings/usage'), true);
  assert.strictEqual(looksLikeUsagePage('https://muse.ai/settings'), true);
  assert.strictEqual(looksLikeUsagePage('https://muse.ai/chat/abc'), false);
  assert.strictEqual(looksLikeUsagePage(''), false);
  assert.strictEqual(looksLikeLoginPage('https://muse.ai/login'), true);
  assert.strictEqual(looksLikeLoginPage('https://accounts.google.com/ServiceLogin?x=1'), true);
  assert.strictEqual(looksLikeLoginPage('https://muse.ai/settings'), false);
});

// 24. Polling scrape (v0.4.3): angka yang muncul belakangan (SPA) tetap
// ketemu; kalau tidak pernah muncul, attempts tercatat untuk diagnosa.
test('pollScrapeForQuota tunggu angka SPA yang muncul belakangan & catat ronde kosong', async () => {
  const usageId = 'Paket gratis\n86% digunakan\nBatas mingguan diatur ulang pada 14 Des';
  let calls = 0;
  const late = await pollScrapeForQuota(async () => {
    calls += 1;
    return { ok: true, url: 'https://muse.ai/settings/usage', text: calls >= 3 ? usageId : 'Pengaturan Umum' };
  }, 'muse', { maxWaitMs: 5000, intervalMs: 50 });
  assert.strictEqual(late.parsed.pct, 86);
  assert.strictEqual(late.attempts.length, 3);
  assert.strictEqual(late.attempts[0].pct, null);

  let emptyRounds = 0;
  const never = await pollScrapeForQuota(async () => {
    return { ok: true, url: 'https://muse.ai/settings', text: '' };
  }, 'muse', {
    maxWaitMs: 1200, intervalMs: 300,
    onEmpty: async () => { emptyRounds += 1; },
  });
  assert.strictEqual(never.parsed, null);
  assert.ok(never.attempts.length >= 2, `attempts=${never.attempts.length}`);
  assert.ok(never.attempts.every((a) => a.text === ''));
  assert.ok(emptyRounds >= 1, `onEmpty=${emptyRounds}`);
});

// 25. Kuota realtime (v0.4.3): intercept subscription.usage — URL
// endpoint usage dikenali, endpoint chat/completion TIDAK (jangan sampai
// tiap pesan memicu scrape Usage).
test('looksLikeUsageApiUrl kenali endpoint usage, tolak endpoint chat', () => {
  assert.strictEqual(looksLikeUsageApiUrl('https://muse.ai/api/subscription/usage'), true);
  assert.strictEqual(looksLikeUsageApiUrl('https://muse.ai/api/usage'), true);
  assert.strictEqual(looksLikeUsageApiUrl('https://claude.ai/api/billing/subscription'), true);
  assert.strictEqual(looksLikeUsageApiUrl('https://muse.ai/settings/usage'), true);
  assert.strictEqual(looksLikeUsageApiUrl('https://muse.ai/api/quota/limits'), true);
  assert.strictEqual(looksLikeUsageApiUrl('https://muse.ai/api/chat'), false);
  assert.strictEqual(looksLikeUsageApiUrl('https://muse.ai/api/completions'), false);
  assert.strictEqual(looksLikeUsageApiUrl('https://muse.ai/api/messages'), false);
  assert.strictEqual(looksLikeUsageApiUrl('https://muse.ai/api/threads/abc/messages'), false);
  assert.strictEqual(looksLikeUsageApiUrl(''), false);
  assert.strictEqual(looksLikeUsageApiUrl(null), false);
});

// 26. parseUsageJson: bentuk subscription.usage{percentUsed} + reset ISO.
test('parseUsageJson baca subscription.usage percentUsed + reset ISO', () => {
  const p = parseUsageJson({ subscription: { usage: { percentUsed: 86, resetAt: '2026-12-14T00:00:00Z' } } });
  assert.strictEqual(p.pct, 86);
  assert.strictEqual(p.resetText, 'Reset 14 Des');
  assert.strictEqual(p.weeklyPct, 86);
});

// 27. parseUsageJson: used/limit -> persen; string JSON juga bisa.
test('parseUsageJson hitung persen dari used/limit (objek & string)', () => {
  const p1 = parseUsageJson({ usage: { used: 4300, limit: 5000 } });
  assert.strictEqual(p1.pct, 86);
  const p2 = parseUsageJson('{"usage":{"used":920,"limit":1000}}');
  assert.strictEqual(p2.pct, 92);
  const p3 = parseUsageJson({ usage: { remaining: 140, limit: 1000 } });
  assert.strictEqual(p3.pct, 86);
});

// 28. parseUsageJson: jendela 5-jam & mingguan terpisah tetap kebaca.
test('parseUsageJson pisahkan fiveHour & weekly', () => {
  const p = parseUsageJson({
    usage: { percentUsed: 50 },
    fiveHour: { percentUsed: 20, resetAt: '2026-12-12T15:00:00Z' },
    weekly: { percentUsed: 86, resetAt: '2026-12-14T00:00:00Z' },
  });
  assert.strictEqual(p.pct, 50);
  assert.strictEqual(p.fiveHourPct, 20);
  assert.strictEqual(p.weeklyPct, 86);
  assert.strictEqual(p.weeklyReset, '14 Des');
});

// 29. parseUsageJson: payload tidak dikenal -> semua null (jangan ngarang %).
test('parseUsageJson payload asing = null semua', () => {
  const p = parseUsageJson({ foo: 1, bar: 'x' });
  assert.strictEqual(p.pct, null);
  assert.strictEqual(p.fiveHourPct, null);
  assert.strictEqual(p.weeklyPct, null);
  assert.strictEqual(p.resetText, '');
  const pBad = parseUsageJson('bukan json');
  assert.strictEqual(pBad.pct, null);
});

// 30. Debounce pemicu refresh: pertama boleh, <15 dtk ditolak, >=15 dtk boleh.
test('shouldRefreshQuotaOnUsageActivity debounce 15 dtk', () => {
  assert.strictEqual(shouldRefreshQuotaOnUsageActivity(0, 100000), true);
  assert.strictEqual(shouldRefreshQuotaOnUsageActivity(null, 100000), true);
  assert.strictEqual(shouldRefreshQuotaOnUsageActivity(100000, 100000 + 14000), false);
  assert.strictEqual(shouldRefreshQuotaOnUsageActivity(100000, 100000 + 15000), true);
  assert.strictEqual(shouldRefreshQuotaOnUsageActivity(100000, 100000 + 16000), true);
  assert.strictEqual(shouldRefreshQuotaOnUsageActivity(100000, 100000 + 5000, 3000), true);
});

// 31. mapSubscriptionUsage (adopsi mapMuseSub muse-switcher): node lengkap.
test('mapSubscriptionUsage: subscription.usage camelCase -> 86% + reset + topup', () => {
  const d = mapSubscriptionUsage({
    subscription: {
      subscriptionType: 'FREE',
      usageRowLabel: 'Paket gratis',
      usageRowValueLabel: '86% digunakan',
      usage: { state: 'LIMITED', percentUsed: 86, quotaStatus: 'OK', resetsAt: new Date('2026-12-14T00:00:00Z').getTime() },
      topupRowLabel: 'Token tambahan',
      topupRowValueLabel: 'Sudah dipakai 20%',
      topupBalance: 80,
      topupTotal: 100,
    },
  });
  assert.ok(d);
  assert.strictEqual(d.planLabel, 'Paket gratis');
  assert.strictEqual(d.planUsedPercent, 86);
  assert.strictEqual(d.planValue, '86% digunakan');
  assert.strictEqual(d.planSubtext, 'Reset 14 Des');
  assert.strictEqual(d.extraLabel, 'Token tambahan');
  assert.strictEqual(d.extraUsedPercent, 20);
});

// 32. mapSubscriptionUsage: snake_case + UNLIMITED + DEPLETED.
test('mapSubscriptionUsage: snake_case, UNLIMITED = null, DEPLETED = 100', () => {
  const unlimited = mapSubscriptionUsage({ subscription: { usage: { state: 'UNLIMITED', percent_used: 99 } } });
  assert.ok(unlimited);
  assert.strictEqual(unlimited.planUsedPercent, null);
  assert.strictEqual(unlimited.planValue, 'Tanpa batas');
  const depleted = mapSubscriptionUsage({ subscription: { usage: { state: 'LIMITED', quota_status: 'DEPLETED' } } });
  assert.strictEqual(depleted.planUsedPercent, 100);
  assert.strictEqual(mapSubscriptionUsage({ foo: 1 }), null);
  assert.strictEqual(mapSubscriptionUsage(null), null);
});

// 33. subscriptionDetailToQuota: detail -> bentuk parseUsageJson (satu pipeline).
test('subscriptionDetailToQuota: 86% + reset + token tambahan', () => {
  const q = subscriptionDetailToQuota({
    planLabel: 'Paket gratis', planValue: '86% digunakan', planSubtext: 'Reset 14 Des',
    planUsedPercent: 86, extraLabel: 'Token tambahan', extraValue: 'Sudah dipakai 20%',
  });
  assert.strictEqual(q.pct, 86);
  assert.strictEqual(q.resetText, 'Reset 14 Des');
  assert.strictEqual(q.additionalTokensText, 'Token tambahan: Sudah dipakai 20%');
  assert.strictEqual(subscriptionDetailToQuota(null).pct, null);
});

// 34. findSubscriptionUsage: payload RSC bersarang ketemu; key messages di-skip.
test('findSubscriptionUsage: bersarang ketemu, isi messages tidak dihitung', () => {
  const real = { subscription: { usage: { state: 'LIMITED', percentUsed: 42 } } };
  const payload = { data: { page: { props: real } } };
  assert.strictEqual(findSubscriptionUsage(payload), real);
  const trap = { messages: [{ subscription: { usage: { percentUsed: 99 } } }] };
  assert.strictEqual(findSubscriptionUsage(trap), null);
  assert.strictEqual(findSubscriptionUsage({ a: 1 }), null);
});

// 35. quotaInterceptScript: fetch yang mengembalikan subscription.usage
// ditangkap wrapper -> window.__haeQuotaDetail terisi (pola runtimeInitJs).
test('quotaInterceptScript: tangkap subscription.usage dari fetch + cache', async () => {
  const usageJson = JSON.stringify({
    subscription: {
      usageRowLabel: 'Paket gratis',
      usage: { state: 'LIMITED', percentUsed: 86, resetsAt: new Date('2026-12-14T00:00:00Z').getTime() },
    },
  });
  const store = new Map();
  const sandbox = {
    console,
    setTimeout, clearTimeout,
    location: { protocol: 'https:' },
  };
  sandbox.window = sandbox;
  sandbox.window.top = sandbox.window;
  sandbox.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  sandbox.fetch = () => Promise.resolve({
    clone: () => ({ text: () => Promise.resolve(usageJson) }),
  });
  sandbox.XMLHttpRequest = function XHR() {};
  sandbox.XMLHttpRequest.prototype.open = function () {};
  sandbox.XMLHttpRequest.prototype.send = function () {};
  sandbox.XMLHttpRequest.prototype.addEventListener = function () {};
  vm.createContext(sandbox);
  const first = vm.runInContext(quotaInterceptScript(), sandbox);
  assert.strictEqual(first.ok, true);
  await sandbox.fetch('/api/whatever');
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(sandbox.window.__haeQuotaDetail, 'detail kuota harus terisi');
  assert.strictEqual(sandbox.window.__haeQuotaDetail.planUsedPercent, 86);
  assert.strictEqual(sandbox.window.__haeQuotaDetail.planLabel, 'Paket gratis');
  assert.ok(store.get('__hae_cached_quota_detail__'), 'cache localStorage terisi');
  const second = vm.runInContext(quotaInterceptScript(), sandbox);
  assert.strictEqual(second.already, true);
});

// 36. getAccountWorkStatus: botState probe ikut menentukan status kerja.
test('getAccountWorkStatus: botState working/needs_auth dari probe DOM', () => {
  const working = getAccountWorkStatus({ kind: 'web', loaded: true, ready: true, sending: false, botState: 'working' }, NOW);
  assert.strictEqual(working.code, 'working');
  assert.strictEqual(working.label, 'Sedang bekerja');
  const auth = getAccountWorkStatus({ kind: 'web', loaded: true, ready: true, botState: 'needs_auth' }, NOW);
  assert.strictEqual(auth.code, 'needs-auth');
  assert.strictEqual(auth.label, 'Butuh otorisasi');
  const idle = getAccountWorkStatus({ kind: 'web', loaded: true, ready: true, sending: false, botState: 'idle' }, NOW);
  assert.strictEqual(idle.code, 'idle');
});

// 37. Crash 13 Des 05:30 WIB — reclaimIdleViews memanggil view.isDestroyed():
// WebContentsView TIDAK punya method itu (milik BrowserWindow/WebContents),
// jadi timer 60 detik melempar TypeError tiap menit saat autoResleep ON.
// Regresi: main.js tidak boleh lagi mengandung pemanggilan itu.
test('regresi crash 13 Des: main.js tidak mengandung view.isDestroyed()', () => {
  const fs = require('fs');
  const path = require('path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.ok(!/view\.isDestroyed\(\)/.test(src), 'main.js masih memanggil view.isDestroyed()');
  assert.ok(src.includes('view.webContents.isDestroyed()'), 'guard webContents.isDestroyed() harus ada');
});

// 38. Backoff hidden-view: setelah 3x halaman kosong (0 karakter), jalur
// hidden-view /settings dilewati — bukti Diagnosa 13 Des 05:30 WIB.
test('shouldSkipHiddenView: lewati hidden view setelah 3x kosong beruntun', () => {
  assert.strictEqual(HIDDEN_VIEW_EMPTY_FAIL_LIMIT, 3);
  assert.strictEqual(shouldSkipHiddenView(0), false);
  assert.strictEqual(shouldSkipHiddenView(2), false);
  assert.strictEqual(shouldSkipHiddenView(3), true);
  assert.strictEqual(shouldSkipHiddenView(5), true);
});

// 39. parseUsageJson: objek subscription.usage tertanam di dokumen (RSC /
// inline script) — 86%, reset 14 Des, topup 50M -> "Token tambahan 0% (sisa 50 M token)".
test('parseUsageJson baca objek subscription.usage tertanam di dokumen', () => {
  const embedded = {
    subscription: {
      usage: { percentUsed: 86, resetsAt: 1797206400000, quotaStatus: 'OK' },
      tier: { name: 'Free' },
      usageRowValueLabel: '86% digunakan',
      topupBalance: 50000000,
      topupTotal: 50000000,
    },
  };
  const p = parseUsageJson(embedded);
  assert.strictEqual(p.pct, 86);
  assert.strictEqual(p.resetText, 'Reset 14 Des');
  assert.strictEqual(p.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');
  assert.strictEqual(p.extraUsedPercent, 0);
  assert.strictEqual(p.topupBalance, 50000000);
  assert.strictEqual(p.topupTotal, 50000000);
});

// 40. scanEmbeddedQuotaScript: menemukan JSON subscription.usage di dalam
// <script> dan mengembalikannya sebagai objek (bukan null).
test('scanEmbeddedQuotaScript temukan subscription.usage di inline script', () => {
  const script = scanEmbeddedQuotaScript();
  const sandbox = {
    document: {
      querySelectorAll: () => [{
        textContent: '{"subscription":{"usage":{"percentUsed":86,"resetsAt":1797206400000},"tier":{"name":"Free"}}}',
      }],
    },
  };
  vm.createContext(sandbox);
  const out = vm.runInContext(script, sandbox);
  assert.ok(out && typeof out === 'object', 'harus kembalikan objek');
  assert.strictEqual(out.subscription.usage.percentUsed, 86);
  const none = vm.runInContext(script, vm.createContext({
    document: { querySelectorAll: () => [{ textContent: 'console.log("halo")' }] },
  }));
  assert.strictEqual(none, null);
});

// 41. Next.js App Router self.__next_f.push([1,"..."]) (escaped RSC) + __NEXT_DATA__
test('scanEmbeddedQuotaScript + extractEmbeddedQuotaFromText baca self.__next_f (86%, topup 50M, reset 14 Des)', () => {
  const rscInner = '5:["$","$L12",null,{"subscription":{"usage":{"percentUsed":86,"resetsAt":1797206400000,"quotaStatus":"OK"},"tier":{"name":"Free"},"usageRowValueLabel":"86% digunakan","topupBalance":50000000,"topupTotal":50000000}}]\n';
  const scriptBody = `self.__next_f.push([1,${JSON.stringify(rscInner)}])`;
  const extracted = extractEmbeddedQuotaFromText(scriptBody);
  assert.ok(extracted, 'harus ekstrak objek dari __next_f.push');
  const p = parseUsageJson(extracted);
  assert.strictEqual(p.pct, 86);
  assert.strictEqual(p.resetText, 'Reset 14 Des');
  assert.strictEqual(p.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');

  // Juga lewat scanEmbeddedQuotaScript di sandbox (inline <script> escaped)
  const sb = {
    document: { querySelectorAll: () => [{ textContent: scriptBody }] },
  };
  vm.createContext(sb);
  const out = vm.runInContext(scanEmbeddedQuotaScript(), sb);
  assert.ok(out, 'scanEmbeddedQuotaScript harus temukan objek dari __next_f.push');
  const p2 = parseUsageJson(out);
  assert.strictEqual(p2.pct, 86);
  assert.strictEqual(p2.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');
});

// 42. Token tambahan TIDAK hilang saat kuota utama 100% / DEPLETED.
test('token tambahan tetap tampil lengkap saat kuota utama 100% (DEPLETED)', () => {
  const payload100 = {
    subscription: {
      usage: { percentUsed: 100, resetsAt: 1797206400000, quotaStatus: 'DEPLETED' },
      topupBalance: 50000000,
      topupTotal: 50000000,
    },
  };
  const p = parseUsageJson(payload100);
  assert.strictEqual(p.pct, 100);
  assert.strictEqual(p.resetText, 'Reset 14 Des');
  assert.strictEqual(p.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');
  assert.strictEqual(p.extraUsedPercent, 0);

  const mapped = mapSubscriptionUsage(payload100);
  const viaDetail = subscriptionDetailToQuota(mapped);
  assert.strictEqual(viaDetail.pct, 100);
  assert.strictEqual(viaDetail.resetText, 'Reset 14 Des');
  assert.strictEqual(viaDetail.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');

  const text100 = [
    'Penggunaan',
    'Paket gratis',
    '100% digunakan',
    'Batas mingguan diatur ulang pada 14 Des',
    'Token tambahan',
    '0% digunakan (sisa 50 M token)',
    'Bahasa',
    'Indonesia 25%',
  ].join('\n');
  const pt = parseWebQuotaText(text100, 'muse');
  assert.strictEqual(pt.pct, 100);
  assert.strictEqual(pt.resetText, 'Reset 14 Des');
  assert.strictEqual(pt.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');

  const summary = getAccountQuotaSummary({
    kind: 'web', provider: 'muse',
    quota: { pct: 100, seenAt: NOW - 1000, resetText: 'Reset 14 Des', additionalTokensText: pt.additionalTokensText, extraUsedPercent: 0, topupBalance: 50000000, topupTotal: 50000000 },
  }, NOW);
  assert.strictEqual(summary.hero, '100%');
  assert.strictEqual(summary.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');
  assert.strictEqual(summary.extraUsedPercent, 0);
});

// 43. ldjx7 (Apache-2.0): discovery action ID dari bundle + POST fetchSubscriptionAction.
test('fetchSubscriptionActionDirect: discover action ID dari bundle + POST pakai cookie', async () => {
  const fakeActionId = '40a1b2c3d4e5f60718293a4b5c6d7e8f90123456ab';
  const bundleJs = `var x=createServerReference("${fakeActionId}",callServer,void 0,findSourceMapURL,"fetchSubscriptionAction");`;
  assert.strictEqual(extractActionIdFromBundle(bundleJs), fakeActionId);

  const html = `<html><head><script src="/_next/static/chunks/app-settings.js"></script></head><body>ok</body></html>`;
  const urls = extractNextScriptUrls(html, 'https://muse.ai');
  assert.strictEqual(urls[0], 'https://muse.ai/_next/static/chunks/app-settings.js');

  const rscResp = `0:{"a":"$@1"}\n1:{"subscription":{"usage":{"percentUsed":86,"resetsAt":1797206400000,"quotaStatus":"OK"},"topupBalance":50000000,"topupTotal":50000000}}\n`;
  let sawCookie = '';
  let sawAction = '';
  const mockFetch = async (url, init = {}) => {
    const hdrs = init.headers || {};
    if (init.method === 'POST') {
      sawCookie = hdrs.cookie || '';
      sawAction = hdrs['next-action'] || '';
      return { ok: true, status: 200, text: async () => rscResp };
    }
    if (String(url).endsWith('.js')) {
      return { ok: true, status: 200, text: async () => bundleJs };
    }
    return { ok: true, status: 200, text: async () => html };
  };
  const r = await fetchSubscriptionActionDirect({
    origin: 'https://muse.ai',
    cookieHeader: 'session=abc123',
    fetchFn: mockFetch,
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.actionId, fakeActionId);
  assert.strictEqual(sawAction, fakeActionId);
  assert.strictEqual(sawCookie, 'session=abc123');
  assert.strictEqual(r.parsed.pct, 86);
  assert.strictEqual(r.parsed.resetText, 'Reset 14 Des');
  assert.strictEqual(r.parsed.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');
});

// 44. webRequest URL gate: cocokkan POST server-action & RSC ke URL halaman, tolak chat/main_frame.
test('looksLikeUsageNetworkEvent: tangkap POST server action & RSC, tolak chat & main_frame', () => {
  assert.strictEqual(looksLikeUsageNetworkEvent({ url: 'https://muse.ai/', method: 'POST', resourceType: 'fetch' }), true);
  assert.strictEqual(looksLikeUsageNetworkEvent({ url: 'https://muse.ai/?_rsc=1ab2c', method: 'GET', resourceType: 'fetch' }), true);
  assert.strictEqual(looksLikeUsageNetworkEvent({
    url: 'https://muse.ai/chat/123', method: 'POST', resourceType: 'fetch',
    responseHeaders: { 'content-type': ['text/x-component'] },
  }), true);
  assert.strictEqual(looksLikeUsageNetworkEvent({ url: 'https://muse.ai/api/chat', method: 'POST', resourceType: 'fetch' }), false);
  assert.strictEqual(looksLikeUsageNetworkEvent({ url: 'https://muse.ai/api/completions', method: 'POST', resourceType: 'xhr' }), false);
  assert.strictEqual(looksLikeUsageNetworkEvent({ url: 'https://muse.ai/', method: 'GET', resourceType: 'main_frame' }), false);
});

// 45. muse2api (MIT): potong teks dialog dari baris Usage sampai Language.
test('sliceUsageDialogSection: potong panel Usage -> Language agar noise luar tidak ikut', () => {
  const dialogText = [
    'Settings',
    'Profile 12% complete',
    'Usage',
    'Free plan',
    '86% used',
    'Weekly limit resets on 14 Des',
    'Additional tokens',
    '0% used (sisa 50 M token)',
    'Language',
    'Zoom 15% · Bahasa Indonesia',
  ].join('\n');
  const sliced = sliceUsageDialogSection(dialogText);
  assert.ok(!sliced.includes('Profile 12%'), 'teks sebelum Usage harus terpotong');
  assert.ok(!sliced.includes('Zoom 15%'), 'teks sesudah Language harus terpotong');
  const p = parseWebQuotaText(dialogText, 'muse');
  assert.strictEqual(p.pct, 86);
  assert.strictEqual(p.resetText, 'Reset 14 Des');
  assert.strictEqual(p.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');
});

// 46. quotaInterceptScript: langsung tangkap self.__next_f tertanam + topup 50M saat injeksi.
test('quotaInterceptScript: tangkap self.__next_f tertanam (86%, topup 50M, reset 14 Des) saat injeksi', () => {
  const store = new Map();
  const rscChunk = '5:{"subscription":{"usage":{"percentUsed":86,"resetsAt":1797206400000,"quotaStatus":"OK"},"usageRowLabel":"Paket gratis","topupBalance":50000000,"topupTotal":50000000}}\n';
  const sandbox = {
    console, setTimeout, clearTimeout,
    location: { protocol: 'https:', hostname: 'muse.ai' },
    __next_f: [[1, rscChunk]],
    document: { querySelectorAll: () => [] },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    fetch: () => Promise.resolve({ clone: () => ({ text: () => Promise.resolve('') }) }),
  };
  sandbox.window = sandbox;
  sandbox.window.top = sandbox.window;
  vm.createContext(sandbox);
  const r = vm.runInContext(quotaInterceptScript(), sandbox);
  assert.strictEqual(r.ok, true);
  assert.ok(sandbox.window.__haeQuotaDetail, 'detail harus langsung terisi dari __next_f');
  assert.strictEqual(sandbox.window.__haeQuotaDetail.planUsedPercent, 86);
  const q = subscriptionDetailToQuota(sandbox.window.__haeQuotaDetail);
  assert.strictEqual(q.pct, 86);
  assert.strictEqual(q.resetText, 'Reset 14 Des');
  assert.strictEqual(q.additionalTokensText, 'Token tambahan 0% (sisa 50 M token)');
});

Promise.all(pending).then(() => {
  console.log(`\n${failed === 0 ? `Semua ${passed} tes kuota, monitor, chat bar & Orca lolos.` : `${passed} lolos, ${failed} gagal.`}`);
  process.exit(failed === 0 ? 0 : 1);
});
