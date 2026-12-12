'use strict';
/* Tes unit logika Multi-Provider HaeMuse v0.4.0 (SSE, biaya, @mention file, kuota, backup). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  WEB_PROVIDERS,
  MAX_MENTION_FILE_BYTES,
  normalizeAccount,
  normalizeBaseUrl,
  classifyApiError,
  createSseParser,
  parseNonStreamResponse,
  estimateTokens,
  calculateCost,
  estimateRequestCost,
  formatTokens,
  formatCostUsd,
  getQuotaDisplay,
  parseAccountMentions,
  isSecretFile,
  isBinaryBuffer,
  listProjectFiles,
  resolveProjectFileMentions,
  buildApiMessages,
  buildWebPrompt,
  encryptBackup,
  decryptBackup,
} = require('../api-logic');

let passed = 0;
const ok = (name, cond) => {
  assert(cond, `GAGAL: ${name}`);
  console.log('ok -', name);
  passed++;
};

// ===== 1. Model data & provider web =====
ok('provider web hanya muse, claude, gemini (ChatGPT SKIP)',
  Object.keys(WEB_PROVIDERS).sort().join(',') === 'claude,gemini,muse' && !WEB_PROVIDERS.gpt && !WEB_PROVIDERS.chatgpt);

const legacyAcc = normalizeAccount({ id: '1', name: 'Muse Lama', proxy: '' });
ok('migrasi akun lama -> kind web, provider muse',
  legacyAcc.kind === 'web' && legacyAcc.provider === 'muse' && legacyAcc.quota.pct === null);

const apiAcc = normalizeAccount({
  id: '2', kind: 'api', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1/chat/completions/',
  model: 'gpt-4o-mini', apiKey: 'sk-should-be-stripped',
});
ok('normalisasi akun API buang apiKey plain & rapikan baseUrl',
  apiAcc.kind === 'api' && apiAcc.baseUrl === 'https://api.openai.com/v1' && !('apiKey' in apiAcc));

ok('normalizeBaseUrl hapus trailing slash & /models',
  normalizeBaseUrl('https://openrouter.ai/api/v1/models/') === 'https://openrouter.ai/api/v1');

// ===== 2. Parsing streaming SSE OpenAI-compatible =====
{
  const events = [];
  const parser = createSseParser((ev) => events.push(ev));
  // Chunk terpotong di tengah JSON + komentar SSE + CRLF
  parser.feed(': keep-alive\r\n\r\ndata: {"choices":[{"delta":{"con');
  parser.feed('tent":"Halo "}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":"dunia!"}}]}\n\n');
  parser.feed('data: {"choices":[],"usage":{"prompt_tokens":120,"completion_tokens":45}}\n\n');
  parser.feed('data: [DONE]\n\n');
  parser.end();

  const text = events.filter((e) => e.type === 'delta').map((e) => e.delta).join('');
  const usageEv = events.find((e) => e.type === 'usage');
  const doneEv = events.find((e) => e.type === 'done');
  ok('SSE chunk terpotong digabung jadi teks utuh', text === 'Halo dunia!');
  ok('SSE usage chunk terbaca akurat',
    usageEv && usageEv.usage.inputTokens === 120 && usageEv.usage.outputTokens === 45);
  ok('SSE [DONE] terdeteksi', !!doneEv);
}

{
  const events = [];
  const parser = createSseParser((ev) => events.push(ev));
  parser.feed('data: {"error":{"message":"Quota exceeded"}}\n\n');
  parser.end();
  ok('SSE error event tertangkap', events.length === 1 && events[0].type === 'error' && /Quota exceeded/.test(events[0].error));
}

{
  const nonStream = parseNonStreamResponse({
    choices: [{ message: { content: 'Balasan non-streaming' } }],
    usage: { prompt_tokens: 50, completion_tokens: 20 },
  });
  ok('fallback JSON non-streaming terbaca',
    nonStream.text === 'Balasan non-streaming' && nonStream.usage.inputTokens === 50 && nonStream.usage.outputTokens === 20);
}

// ===== 3. Biaya token & estimasi =====
ok('hitung biaya gpt-4o (1M in = $2.50, 1M out = $10.00)',
  Math.abs(calculateCost('gpt-4o', 1_000_000, 1_000_000) - 12.5) < 1e-9);

ok('hitung biaya Ollama lokal = $0',
  calculateCost('custom-model', 50000, 10000, 'http://localhost:11434/v1') === 0);

ok('estimasi biaya pra-kirim > 0 untuk model remote', (() => {
  const est = estimateRequestCost('claude-sonnet-4', [{ role: 'user', content: 'Tolong review kode ini.' }]);
  return est.inputTokens > 0 && est.estimatedCostUsd > 0;
})());

ok('formatTokens & formatCostUsd rapi',
  formatTokens(480) === '480' && formatTokens(1250) === '1.3k' && formatTokens(1_500_000) === '1.5M' &&
  formatCostUsd(0) === '$0.00' && formatCostUsd(0.0004) === '$0.0004' && formatCostUsd(0.0042) === '$0.004' && formatCostUsd(1.25) === '$1.25');

// ===== 4. Kuota 3 keadaan (known / stale / unknown) & Gemini status-only =====
{
  const now = Date.now();
  const qApi = getQuotaDisplay(normalizeAccount({
    id: 'a1', kind: 'api', name: 'API', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o',
    usage: { todayCostUsd: 0.42, todayInTokens: 100000, todayOutTokens: 28000, todayDate: normalizeAccount({ kind: 'api' }, now).usage.todayDate },
  }, now), now);
  ok('kuota API tampil dolar + token (known)', qApi.state === 'known' && qApi.hero === '$0.42' && qApi.sub === '128k tok');

  const qClaudeFresh = getQuotaDisplay(normalizeAccount({
    id: 'c1', kind: 'web', provider: 'claude', name: 'Claude Pro',
    quota: { pct: 88, seenAt: now - 5 * 60 * 1000, resetText: 'Reset Sabtu' },
  }, now), now);
  ok('kuota Claude segar = known 88%', qClaudeFresh.state === 'known' && qClaudeFresh.hero === '88%');

  const qClaudeStale = getQuotaDisplay(normalizeAccount({
    id: 'c2', kind: 'web', provider: 'claude', name: 'Claude Stale',
    quota: { pct: 21, seenAt: now - 2 * 60 * 60 * 1000 },
  }, now), now);
  ok('kuota Claude basi = stale 21% + 2j lalu', qClaudeStale.state === 'stale' && qClaudeStale.hero === '21%' && qClaudeStale.sub === '2j lalu');

  const qUnknown = getQuotaDisplay(normalizeAccount({
    id: 'm1', kind: 'web', provider: 'muse', name: 'Muse Baru',
  }, now), now);
  ok('kuota Web tidak terbaca = unknown ?', qUnknown.state === 'unknown' && qUnknown.hero === '?');

  const qGemini = getQuotaDisplay({
    ...normalizeAccount({ id: 'g1', kind: 'web', provider: 'gemini', name: 'Gemini Web' }, now),
    loaded: true, ready: true, sending: false,
  }, now);
  ok('Gemini Web tampil status saja (tanpa usage %)', qGemini.state === 'status-only' && qGemini.hero === 'Diam' && qGemini.sub === 'status saja');
}

// ===== 5. @mention urutan terkunci =====
{
  const accs = [
    { id: '1', name: 'Muse' },
    { id: '2', name: 'Muse Ceo' },
    { id: '3', name: 'Opus API' },
    { id: '4', name: 'Gemini Web' },
  ];
  const ordered = parseAccountMentions('Halo @Gemini Web lalu @Opus API dan @Muse Ceo ya', accs);
  ok('urutan @mention dikunci persis sesuai posisi teks (greedy nama terpanjang)',
    ordered.map((a) => a.id).join(',') === '4,3,2');
}

// ===== 6. Folder proyek + @mention file (keamanan ketat) =====
const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-test-'));
const projDir = path.join(tmpBase, 'project');
const outsideFile = path.join(tmpBase, 'outside.txt');
try {
  fs.mkdirSync(path.join(projDir, 'src'), { recursive: true });
  fs.mkdirSync(path.join(projDir, 'node_modules', 'pkg'), { recursive: true });
  fs.writeFileSync(path.join(projDir, 'plan1.md'), '# Rencana v0.4.0\nMulti-provider siap.');
  fs.writeFileSync(path.join(projDir, 'src', 'utils.js'), 'export const add = (a, b) => a + b;\n');
  fs.writeFileSync(path.join(projDir, 'big.txt'), 'A'.repeat(MAX_MENTION_FILE_BYTES + 1024));
  fs.writeFileSync(path.join(projDir, 'logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]));
  fs.writeFileSync(path.join(projDir, 'nullbyte.txt'), Buffer.from('abc\0def'));
  fs.writeFileSync(path.join(projDir, '.env'), 'OPENAI_API_KEY=sk-secret-123');
  fs.writeFileSync(path.join(projDir, 'server.key'), '-----BEGIN PRIVATE KEY-----');
  fs.writeFileSync(path.join(projDir, 'id_rsa'), 'PRIVATE KEY DATA');
  fs.writeFileSync(path.join(projDir, 'credentials.json'), '{"token":"secret"}');
  fs.writeFileSync(path.join(projDir, 'node_modules', 'pkg', 'index.js'), 'module.exports = 1;');
  fs.writeFileSync(outsideFile, 'RAHASIA DI LUAR FOLDER PROYEK');
  try { fs.symlinkSync(outsideFile, path.join(projDir, 'escape.txt')); } catch (_) {}

  const listed = listProjectFiles(projDir, '', 50);
  ok('listProjectFiles tampilkan file teks aman & sembunyikan rahasia/biner/node_modules',
    listed.includes('plan1.md') &&
    listed.includes('src/utils.js') &&
    !listed.includes('.env') &&
    !listed.includes('server.key') &&
    !listed.includes('logo.png') &&
    !listed.some((f) => f.includes('node_modules')));

  const resGood = resolveProjectFileMentions(projDir, 'Tolong baca @plan1 dan @src/utils.js ya');
  ok('@mention file teks valid (@plan1 stem + @src/utils.js path) terbaca',
    resGood.attached.length === 2 &&
    resGood.attached[0].file === 'plan1.md' &&
    resGood.attached[0].content.includes('Rencana v0.4.0') &&
    resGood.attached[1].file === 'src/utils.js');

  const resBig = resolveProjectFileMentions(projDir, 'Cek @big.txt');
  ok('@mention file >200KB ditolak',
    resBig.attached.length === 0 && resBig.rejected.length === 1 && /200KB/.test(resBig.rejected[0].reason));

  const resBin = resolveProjectFileMentions(projDir, 'Cek @logo.png dan @nullbyte.txt');
  ok('@mention file biner (.png dan null-byte) ditolak',
    resBin.attached.length === 0 && resBin.rejected.length === 2 &&
    resBin.rejected.every((r) => /biner/i.test(r.reason)));

  const resSec = resolveProjectFileMentions(projDir, 'Baca @.env @server.key @id_rsa @credentials.json');
  ok('@mention file rahasia (.env, .key, id_rsa, credentials.json) ditolak',
    resSec.attached.length === 0 && resSec.rejected.length === 4 &&
    resSec.rejected.every((r) => /rahasia/i.test(r.reason)));

  const resTrav = resolveProjectFileMentions(projDir, 'Baca @../outside.txt dan @escape.txt');
  ok('@mention path traversal (../) dan symlink keluar folder ditolak',
    resTrav.attached.length === 0 && resTrav.rejected.length >= 1 &&
    !JSON.stringify(resTrav.attached).includes('RAHASIA DI LUAR'));

  ok('isSecretFile & isBinaryBuffer helper akurat',
    isSecretFile('.env.production') && isSecretFile('certs/prod.pem') && !isSecretFile('README.md') &&
    isBinaryBuffer(Buffer.from([1, 2, 0, 3]), 'a.txt') && !isBinaryBuffer(Buffer.from('Halo teks UTF-8'), 'a.txt'));
} finally {
  fs.rmSync(tmpBase, { recursive: true, force: true });
}

// ===== 7. Konteks builder Chat Utama (API full thread vs Web terakhir) =====
{
  const transcript = [
    { from: 'me', name: 'Hafiz', text: 'Pesan 1', slots: [{ accountName: 'Muse', status: 'done', text: 'Balasan 1' }] },
    { from: 'me', name: 'Hafiz', text: 'Pesan 2', slots: [{ accountName: 'API', status: 'done', text: 'Balasan 2' }] },
    { from: 'me', name: 'Hafiz', text: 'Pesan 3', slots: [{ accountName: 'Muse', status: 'done', text: 'Balasan 3' }] },
  ];
  const apiCtx = buildApiMessages(transcript, 'Pesan 4 @plan1', [{ file: 'plan1.md', size: 20, content: 'Isi plan' }], 'API');
  ok('API menerima seluruh thread + konteks file + label seen',
    apiCtx.messages.length === 7 &&
    apiCtx.messages[6].content.includes('Isi plan') &&
    apiCtx.seenText.includes('seluruh thread') &&
    apiCtx.seenText.includes('plan1.md'));

  // REGRESI bug v0.4.0 (12 Des 2026): prompt web TIDAK BOLEH memuat blok
  // konteks — slot web tidak punya system prompt tersembunyi, jadi konteks
  // yang ditempel bocor sebagai isi pesan di aplikasi web. Web = mention +
  // pesan saat ini saja; konteks thread penuh hanya lewat API messages.
  const webCtx = buildWebPrompt(transcript, 'Pesan 4', { prefix: '[Chat Utama HaeMuse] ', maxRecent: 3 });
  ok('Web HANYA kirim mention + pesan saat ini (tanpa blok konteks yang bocor)',
    webCtx.recentCount === 0 &&
    webCtx.prompt === '[Chat Utama HaeMuse] Pesan 4' &&
    !webCtx.prompt.includes('Konteks singkat sebelumnya') &&
    !webCtx.prompt.includes('Pesan sekarang:') &&
    !webCtx.prompt.includes('Pesan 1') &&
    !webCtx.prompt.includes('Balasan 1') &&
    webCtx.seenText === 'mention + pesan ini saja');

  const webCtxNoPrefix = buildWebPrompt(transcript, '  hai halo  ', {});
  ok('Web tanpa prefix: prompt = pesan saat ini saja (trim)',
    webCtxNoPrefix.prompt === 'hai halo' && webCtxNoPrefix.recentCount === 0);
}

// ===== 8. Enkripsi & dekripsi backup terenkripsi =====
{
  const secretPayload = {
    accounts: [
      { id: '1', kind: 'api', name: 'OpenAI', apiKey: 'sk-super-secret-value-999', model: 'gpt-4o' },
      { id: '2', kind: 'web', provider: 'claude', name: 'Claude Pro', cookies: [{ name: 'sid', value: 'abc' }] },
    ],
  };
  let shortErr = false;
  try { encryptBackup(secretPayload, '123'); } catch (_) { shortErr = true; }
  ok('backup tolak kata sandi terlalu pendek (<6 karakter)', shortErr);

  const encStr = encryptBackup(secretPayload, 'SandiRahasia2026!');
  ok('file backup terenkripsi tidak memuat API key plain',
    !encStr.includes('sk-super-secret-value-999') && encStr.includes('aes-256-gcm'));

  const decObj = decryptBackup(encStr, 'SandiRahasia2026!');
  ok('dekripsi backup dengan sandi benar memulihkan API key & cookies',
    decObj.accounts[0].apiKey === 'sk-super-secret-value-999' && decObj.accounts[1].cookies[0].value === 'abc');

  let wrongPassErr = false;
  try { decryptBackup(encStr, 'SandiSalah123'); } catch (_) { wrongPassErr = true; }
  ok('dekripsi backup dengan sandi salah ditolak', wrongPassErr);

  let tamperErr = false;
  try {
    const parsed = JSON.parse(encStr);
    parsed.data = 'AAAA' + parsed.data.slice(4);
    decryptBackup(JSON.stringify(parsed), 'SandiRahasia2026!');
  } catch (_) { tamperErr = true; }
  ok('dekripsi backup yang dimodifikasi (tampered) ditolak oleh GCM tag', tamperErr);
}

// ===== 9. Taksonomi error koneksi API =====
ok('taksonomi error koneksi API 401/404/ENOTFOUND jelas',
  /Key ditolak/i.test(classifyApiError(null, 401).message) &&
  /\/v1/.test(classifyApiError(null, 404).message) &&
  /Host gak ketemu/i.test(classifyApiError({ code: 'ENOTFOUND', message: 'getaddrinfo ENOTFOUND' }).message) &&
  estimateTokens('hello world') > 0);

console.log(`\nSemua ${passed} tes API & multi-provider lolos.`);
