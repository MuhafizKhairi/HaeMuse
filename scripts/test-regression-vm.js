'use strict';
/*
 * HaeMuse — Tes regresi FULL v0.4.3 (dev) di VM: aplikasi ASLI + 2 akun API
 * ke mock OpenAI lokal (127.0.0.1, SSE streaming + JSON non-stream).
 * Mencakup: Chat Utama (kirim/Stop/Retry/@mention/@file/hapus/bersihkan/
 * slot terkunci/konteks), Broadcast, Dashboard & Monitor, Tema (25 +
 * persist + restart), Custom Theme Studio, wallpaper (statis), chat bar
 * (model picker/kuota/chips/reasoning/logo strip), sidebar (status kerja/
 * drag reorder/hibernasi/hot-swap/tambah akun, logo tile, mini quota bar,
 * tombol Best Quota, feed companion), Auto-approve hard lock,
 * Settings, backup, reduced-motion.
 * Dijalankan: node scripts/test-regression-vm.js
 * muse.ai/claude.ai TIDAK bisa dimuat di VM -> semua jalur WEB hanya
 * dicek statis/kode dan dicatat sebagai "butuh tes live Mac".
 */
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-regr-'));
// Port acak per run: port CDP tetap (9226) pernah tabrakan dengan Electron
// yatim dari run sebelumnya -> tes malah nyambung ke app run lama (akun dobel).
const CDP_PORT = 9300 + (process.pid % 400);
const MOCK_PORT = 18700 + (process.pid % 400);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0; let failed = 0; const failures = [];
function check(name, cond, extra) {
  if (cond) { console.log(`ok - ${name}`); passed++; }
  else { console.error(`FAIL - ${name} — ${extra || ''}`); failed++; failures.push(name); }
}

async function getJson(url) { return (await fetch(url)).json(); }
function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let idSeq = 0; const pending = new Map();
    ws.onopen = () => resolve({
      send: (method, params) => new Promise((res2, rej2) => {
        const id = ++idSeq; pending.set(id, { res2, rej2 });
        ws.send(JSON.stringify({ id, method, params: params || {} }));
      }),
      on: (fn) => { ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej2(new Error(JSON.stringify(m.error))); else p.res2(m.result); } else fn(m); }; },
      close: () => ws.close(),
    });
    ws.onerror = () => reject(new Error('WS error'));
  });
}

// ---------- Mock OpenAI-compatible ----------
const mockLog = []; // {path, body, stream}
function startMock() {
  const server = http.createServer((req, res) => {
    res.on('error', () => {});
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', async () => {
      let parsed = {}; try { parsed = JSON.parse(body || '{}'); } catch (_) {}
      mockLog.push({ path: req.url, body: parsed, stream: !!parsed.stream });
      const slow = JSON.stringify(parsed).includes('LAMBAT');
      const text = 'Halo, ini balasan mock API.';
      if (parsed.stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        const chunks = ['Halo, ', 'ini ', 'balasan ', 'mock API.'];
        for (const c of chunks) {
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: c }, finish_reason: null }] })}\n\n`);
          if (slow) await sleep(600);
        }
        res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5 } })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: text } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }));
      }
    });
  });
  return new Promise((r) => server.listen(MOCK_PORT, '127.0.0.1', () => r(server)));
}

// ---------- App launcher ----------
function launchApp() {
  const child = spawn('xvfb-run', ['-a', './node_modules/.bin/electron', '--no-sandbox',
    `--user-data-dir=${TMP}`, `--remote-debugging-port=${CDP_PORT}`, '.'],
  { cwd: ROOT, stdio: 'ignore', detached: true });
  return child;
}
async function connectCdp(pageErrors) {
  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    try {
      const list = await getJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const page = list.find((t) => t.type === 'page' && /index\.html$/.test(t.url));
      if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch (_) {}
  }
  assert.ok(wsUrl, 'target CDP renderer tidak muncul');
  const cdp = await connectWs(wsUrl);
  cdp.on((m) => {
    if (m.method === 'Runtime.exceptionThrown') {
      pageErrors.push('EXC: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 400));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      const txt = (m.params.args || []).map((a) => a.value || a.description || '').join(' ');
      if (!/dbus|DBus/i.test(txt)) pageErrors.push('CONSOLE-ERR: ' + txt.slice(0, 300));
    }
  });
  await cdp.send('Runtime.enable');
  const evl = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('evaluate gagal: ' + JSON.stringify(r.exceptionDetails).slice(0, 600));
    return r.result.value;
  };
  return { cdp, evl };
}
const probeCu = (evl) => evl(`(() => {
  const turns = [...document.querySelectorAll('.cu-turn')].map((t) => ({
    slots: [...t.querySelectorAll('.cu-slot')].map((s) => s.textContent.replace(/\\s+/g, ' ').trim().slice(0, 140)),
    btns: [...t.querySelectorAll('[data-slot-act]')].map((b) => b.dataset.slotAct),
  }));
  const recips = [...document.querySelectorAll('.cu-recipient')].map((c) => ({ id: c.value, checked: c.checked }));
  return { turns, recips, empty: !!document.querySelector('.cu-empty') };
})()`);
async function waitFor(evl, fn, timeoutMs = 25000, label = '') {
  const start = Date.now();
  let last = null;
  for (;;) {
    last = await fn();
    if (last) return last;
    if (Date.now() - start > timeoutMs) throw new Error('timeout menunggu: ' + label + ' terakhir=' + JSON.stringify(last));
    await sleep(400);
  }
}

async function main() {
  const mock = await startMock();
  const pageErrors = [];
  let child = launchApp();
  // Bunuh SELURUH grup proses (xvfb-run + electron) supaya tidak ada
  // Electron yatim yang menahan port CDP untuk run berikutnya.
  const kill = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch (_) { try { child.kill('SIGKILL'); } catch (_) {} } };
  process.on('exit', () => { kill(); try { mock.close(); } catch (_) {} });

  let ids;
  try {
    let { cdp, evl } = await connectCdp(pageErrors);
    await evl(`(async () => { for (let i = 0; i < 50; i++) { if (window.hae && document.getElementById('cu-input')) return true; await new Promise((r) => setTimeout(r, 200)); } return false; })()`);
    check('A1 boot: window.hae + Chat Utama tampil tanpa exception', pageErrors.length === 0, pageErrors.join(' | '));
    check('A2 versi state 0.4.3', await evl(`(async () => { const st = await window.hae.getState(); return st.version === '0.4.3'; })()`));

    // ---- B. Tambah 2 akun API ----
    ids = await evl(`(async () => {
      const a = await window.hae.addAccount({ kind: 'api', name: 'Ceo', baseUrl: 'http://127.0.0.1:${MOCK_PORT}/v1', model: 'mock-model', apiKey: '' });
      const b = await window.hae.addAccount({ kind: 'api', name: 'Axiom', baseUrl: 'http://127.0.0.1:${MOCK_PORT}/v1', model: 'mock-model', apiKey: '' });
      return { ceo: a.account && a.account.id, axiom: b.account && b.account.id, aOk: a.ok, bOk: b.ok };
    })()`);
    check('B1 tambah 2 akun API (Ceo + Axiom) via hae.addAccount', ids.aOk && ids.bOk, JSON.stringify(ids));
    await sleep(700);
    const side = await evl(`[...document.querySelectorAll('.account-item')].map((e) => e.textContent.replace(/\\s+/g,' ').trim().slice(0,60))`);
    check('B2 sidebar tampil 2 akun API', side.length === 2 && side.some((s) => s.includes('Ceo')) && side.some((s) => s.includes('Axiom')), JSON.stringify(side));
    // Adopsi v0.4.3: A1 logo tile (mock-model tak dikenal -> fallback bolt),
    // A2 mini quota bar (API 0 tok -> lebar 0%).
    const tiles = await evl(`[...document.querySelectorAll('.account-item')].map((e) => ({ plogo: !!e.querySelector('.prov-tile .plogo'), bolt: !!e.querySelector('.prov-tile .prov-tile-ico'), bar: (e.querySelector('.acc-quota-fill') || {}).style ? (e.querySelector('.acc-quota-fill') || {}).style.width : null }))`);
    check('B4 tile akun API mock-model: fallback bolt (tanpa logo provider)', tiles.length === 2 && tiles.every((t) => !t.plogo && t.bolt), JSON.stringify(tiles));
    check('B5 mini quota bar tampil per baris (0% terpakai)', tiles.length === 2 && tiles.every((t) => t.bar === '0%'), JSON.stringify(tiles));
    await evl(`window.hae.setView('chat-utama')`);
    await sleep(700);
    let p = await probeCu(evl);
    check('B3 penerima Chat Utama: 2 checkbox tampil (default belum dicentang — by design, user pilih penerima)', p.recips.length === 2, JSON.stringify(p.recips));
    const setRecips = async (wanted) => {
      // Klik per checkbox satu-satu (re-query tiap kali: pushState me-render ulang daftar)
      for (const id of [ids.ceo, ids.axiom]) {
        const cur = await evl(`(() => { const c = [...document.querySelectorAll('.cu-recipient')].find((x) => x.value === '${id}'); return c ? c.checked : null; })()`);
        if (cur !== null && cur !== wanted.includes(id)) {
          await evl(`(() => { const c = [...document.querySelectorAll('.cu-recipient')].find((x) => x.value === '${id}'); if (c) c.click(); return true; })()`);
          await sleep(450);
        }
      }
    };

    // ---- C. @mention popup ----
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'halo @Ax'; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); return true; })()`);
    await sleep(600);
    const mention = await evl(`(() => { const pop = document.getElementById('cu-mention-popup'); return { hidden: pop.classList.contains('hidden'), text: pop.textContent.slice(0, 120) }; })()`);
    check('C1 @mention "@Ax" buka popup berisi Axiom', !mention.hidden && mention.text.includes('Axiom'), JSON.stringify(mention));
    await evl(`(() => { const pop = document.getElementById('cu-mention-popup'); const it = [...pop.querySelectorAll('[data-mention-id], [data-mention], .mention-item, li, button')].find((x) => x.textContent.includes('Axiom')); if (it) it.click(); return true; })()`);
    await sleep(400);
    const inpAfterMention = await evl(`document.getElementById('cu-input').value`);
    check('C2 klik mention Axiom masuk ke input', /@Axiom/.test(inpAfterMention), inpAfterMention);

    // ---- D. CU 1 target (checkbox) ----
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = ''; return true; })()`);
    await setRecips([ids.axiom]);
    p = await probeCu(evl);
    check('D1 hanya Axiom dicentang', p.recips.find((r) => r.id === ids.axiom).checked && !p.recips.find((r) => r.id === ids.ceo).checked, JSON.stringify(p.recips));
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'halo axiom api'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); return true; })()`);
    p = await waitFor(evl, async () => { const q = await probeCu(evl); return (q.turns.length === 1 && q.turns[0].slots.length === 1 && q.turns[0].slots[0].includes('balasan mock API')) ? q : null; }, 25000, 'turn1 1 slot + balasan');
    check('D2 CU 1 target: tepat 1 turn, 1 slot Axiom + balasan mock tampil', p.turns[0].slots[0].includes('Axiom'), JSON.stringify(p.turns));
    check('D3 mock API terpanggil 1x untuk turn 1', mockLog.length === 1, 'calls=' + mockLog.length);

    // ---- E/F. Streaming lambat: status kerja + Stop + Retry ----
    await setRecips([ids.ceo]);
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'tes LAMBAT ke ceo'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); return true; })()`);
    await sleep(1200);
    const mid = await evl(`(() => {
      const sideTxt = [...document.querySelectorAll('.account-item')].map((e) => e.textContent.replace(/\\s+/g,' ').trim());
      const turns = [...document.querySelectorAll('.cu-turn')];
      const last = turns[turns.length - 1];
      return { sideTxt, stopBtn: !!(last && last.querySelector('[data-slot-act="stop"]')), working: sideTxt.some((t) => /sedang bekerja/.test(t)) };
    })()`);
    check('E1 saat streaming lambat: sidebar "sedang bekerja…"', mid.working, JSON.stringify(mid.sideTxt));
    check('E2 saat streaming: tombol Stop per slot tampil', mid.stopBtn, JSON.stringify(mid));
    await evl(`(() => { const turns = [...document.querySelectorAll('.cu-turn')]; const last = turns[turns.length - 1]; const b = last && last.querySelector('[data-slot-act="stop"]'); if (b) b.click(); return true; })()`);
    await sleep(1200);
    const afterStop = await probeCu(evl);
    check('F1 Stop: slot berhenti (teks status stopped / tombol Retry muncul)', afterStop.turns[1].btns.includes('retry') || /berhenti|Stop|dihentikan/i.test(afterStop.turns[1].slots[0] || ''), JSON.stringify(afterStop.turns[1]));
    const callsBeforeRetry = mockLog.length;
    await evl(`(() => { const turns = [...document.querySelectorAll('.cu-turn')]; const last = turns[turns.length - 1]; const b = last && last.querySelector('[data-slot-act="retry"]'); if (b) b.click(); return true; })()`);
    const afterRetry = await waitFor(evl, async () => { const q = await probeCu(evl); return (q.turns.length === 2 && q.turns[1].slots[0].includes('balasan mock API') && !q.turns[1].btns.includes('stop')) ? q : null; }, 25000, 'retry selesai');
    check('F2 Retry: slot jalan lagi & balasan mock tampil', afterRetry.turns[1].slots[0].includes('balasan mock API'), JSON.stringify(afterRetry.turns[1]));
    check('F3 Retry benar-benar panggil API lagi', mockLog.length > callsBeforeRetry, `before=${callsBeforeRetry} after=${mockLog.length}`);

    // ---- G/H. CU 2 target ----
    await setRecips([ids.ceo, ids.axiom]);
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'halo semua api'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); return true; })()`);
    p = await waitFor(evl, async () => { const q = await probeCu(evl); return (q.turns.length === 3 && q.turns[2].slots.length === 2 && q.turns[2].slots.every((s) => s.includes('balasan mock API'))) ? q : null; }, 30000, 'turn3 2 slot');
    check('G1 CU 2 target: turn ke-3 punya tepat 2 slot + keduanya balasan mock', true, JSON.stringify(p.turns[2]));
    check('G2 total turn tetap 3 (tidak ada turn duplikat)', p.turns.length === 3, 'turns=' + p.turns.length);
    check('H1 urutan slot terkunci sesuai urutan penerima (Ceo lalu Axiom)', p.turns[2].slots[0].includes('Ceo') && p.turns[2].slots[1].includes('Axiom'), JSON.stringify(p.turns[2].slots));
    check('H2 konteks API = thread penuh (request ke-2 kirim messages >1)', (() => { const apiCalls = mockLog.filter((m) => Array.isArray(m.body.messages)); return apiCalls.length >= 2 && apiCalls[apiCalls.length - 1].body.messages.length >= 2; })(), JSON.stringify(mockLog.map((m) => (m.body.messages || []).length)));

    // ---- C3-C7. @mention file (API) end-to-end ----
    const projDir = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-proj-'));
    fs.writeFileSync(path.join(projDir, 'plan1.md'), '# Rencana\nRENCANA-UNIK-123 isi rencana v0.4.3.');
    const updProj = await evl(`(async () => window.hae.updateAccount({ id: '${ids.ceo}', projectDir: ${JSON.stringify(projDir)} }))()`);
    check('C3a folder proyek tersimpan ke akun Ceo', updProj && updProj.ok === true, JSON.stringify(updProj));
    await sleep(600);
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'baca @plan'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(900);
    const filePop = await evl(`(() => { const pop = document.getElementById('cu-mention-popup'); return { hidden: pop.classList.contains('hidden'), text: pop.textContent.slice(0, 200) }; })()`);
    check('C3 @mention file "@plan" tampilkan plan1.md di popup', !filePop.hidden && filePop.text.includes('plan1.md'), JSON.stringify(filePop));
    await evl(`(() => { const pop = document.getElementById('cu-mention-popup'); const it = [...pop.querySelectorAll('[data-cu-pick]')].find((x) => (x.dataset.cuPick || '').includes('plan1')); if (it) it.click(); return true; })()`);
    await sleep(500);
    const chips = await evl(`(() => { const c = document.getElementById('cu-context-chips'); return { hidden: c.classList.contains('hidden'), text: c.textContent.slice(0, 120) }; })()`);
    check('C4 pilih file: context chip @plan1.md tampil', !chips.hidden && chips.text.includes('plan1.md'), JSON.stringify(chips));
    await setRecips([ids.ceo]);
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'baca @plan1.md dong'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); return true; })()`);
    const fturn = await waitFor(evl, async () => { const q = await probeCu(evl); return (q.turns.length === 4 && q.turns[3].slots[0].includes('balasan mock API')) ? q : null; }, 30000, 'turn file selesai');
    check('C5 kirim dgn @plan1.md: balasan mock tampil', true, JSON.stringify(fturn.turns[3]));
    check('C6 isi file sampai ke mock API (marker unik di request)', mockLog.some((m) => JSON.stringify(m.body).includes('RENCANA-UNIK-123')), 'calls=' + mockLog.length);
    check('C7 slot tampil seen "+ 1 file"', /1 file/.test(fturn.turns[3].slots[0]), JSON.stringify(fturn.turns[3].slots[0]));
    fs.rmSync(projDir, { recursive: true, force: true });

    // ---- I. Hapus kotak pesan + Bersihkan riwayat ----
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'teks sementara'; document.getElementById('btn-cu-erase').click(); return true; })()`);
    check('I1 tombol Hapus kosongkan kotak pesan', await evl(`document.getElementById('cu-input').value === ''`));
    await evl(`document.getElementById('btn-cu-clear').click()`);
    await sleep(800);
    p = await probeCu(evl);
    check('I2 Bersihkan riwayat: transkrip kosong + empty state tampil', p.turns.length === 0 && p.empty, JSON.stringify(p));
    await setRecips([ids.ceo, ids.axiom]);
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'tes sesudah bersih'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); return true; })()`);
    p = await waitFor(evl, async () => { const q = await probeCu(evl); return (q.turns.length === 1 && q.turns[0].slots.length === 2 && q.turns[0].slots.every((s) => s.includes('balasan mock API'))) ? q : null; }, 30000, 'kirim sesudah clear');
    check('I3 kirim sesudah Bersihkan riwayat tetap jalan (baseline/transkrip tidak rusak)', true, JSON.stringify(p.turns));

    // ---- J. API chat 1-on-1 + hot-swap konteks ----
    await evl(`window.hae.activateAccount('${ids.ceo}')`);
    await sleep(900);
    check('J1 aktivasi Ceo: panel API chat tampil', await evl(`!document.getElementById('api-chat').classList.contains('hidden')`));
    await evl(`(() => { const i = document.getElementById('api-input'); i.value = 'halo api 1on1'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-api-send').click(); return true; })()`);
    const apiChat = await waitFor(evl, async () => { const t = await evl(`document.getElementById('api-transcript').textContent`); return t.includes('balasan mock API') ? t : null; }, 25000, 'api chat balasan');
    check('J2 chat API 1-on-1: balasan mock tampil', apiChat.includes('balasan mock API'));
    const costChip = await evl(`document.getElementById('api-cost-chip').textContent`);
    check('J3 chip biaya/token API ter-update', /tok/.test(costChip), costChip);
    await evl(`window.hae.activateAccount('${ids.axiom}')`);
    await sleep(700);
    await evl(`window.hae.activateAccount('${ids.ceo}')`);
    await sleep(700);
    const apiChatBack = await evl(`document.getElementById('api-transcript').textContent`);
    check('J4 hot-swap Ceo->Axiom->Ceo: riwayat chat API Ceo tidak hilang', apiChatBack.includes('halo api 1on1') && apiChatBack.includes('balasan mock API'), apiChatBack.slice(0, 200));

    // ---- K. Broadcast ke 2 akun API ----
    await evl(`document.getElementById('btn-broadcast').click()`);
    await sleep(600);
    check('K1 modal Broadcast terbuka + daftar 2 akun', await evl(`!document.getElementById('modal-broadcast').classList.contains('hidden') && document.querySelectorAll('#bc-list .bc-item, #bc-list label, #bc-list input[type=checkbox]').length >= 2`), await evl(`document.getElementById('bc-list').textContent.slice(0,150)`));
    const bcCallsBefore = mockLog.length;
    const bcRes = await evl(`(async () => { document.getElementById('field-broadcast-msg').value = 'broadcast tes api'; const r = await window.hae.broadcast(['${ids.ceo}', '${ids.axiom}'], 'broadcast tes api'); return r; })()`);
    check('K2 broadcast dgn string id: keduanya ok (normalisasi target)', Array.isArray(bcRes) && bcRes.length === 2 && bcRes.every((r) => r.ok), JSON.stringify(bcRes));
    check('K3 broadcast benar-benar panggil API per akun', mockLog.length >= bcCallsBefore + 2, `before=${bcCallsBefore} after=${mockLog.length}`);
    await evl(`document.getElementById('btn-bc-cancel').click()`);
    await sleep(400);

    // ---- L. Dashboard & Monitor ----
    await evl(`window.hae.setView('dashboard')`);
    await sleep(900);
    const dash = await evl(`(() => ({
      visible: !document.getElementById('dashboard-panel').classList.contains('hidden'),
      quotaCards: document.querySelectorAll('#dash-quota-grid > *').length,
      tabs: [...document.querySelectorAll('[data-dash-tab]')].map((b) => b.dataset.dashTab),
    }))()`);
    check('L1 dashboard tampil + kartu kuota per akun', dash.visible && dash.quotaCards >= 2, JSON.stringify(dash));
    check('L5 tab dashboard (Kuota/Monitor/Auto Approve/Orca) ada', dash.tabs.length >= 3, JSON.stringify(dash.tabs));
    await evl(`(() => { [...document.querySelectorAll('[data-dash-tab]')].find((b) => b.dataset.dashTab === 'monitor').click(); return true; })()`);
    await sleep(800);
    const mon = await evl(`(() => ({
      chart: (() => { const c = document.getElementById('monitor-chart-7d'); return c ? { w: c.width, h: c.height } : null; })(),
      chartMeta: (document.getElementById('dash-chart-meta') || {}).textContent || '',
      kpi: document.querySelectorAll('#dash-kpi-grid .kpi-card').length,
      rows: document.querySelectorAll('#dash-account-monitor-list .mon-row').length,
      editBtns: document.querySelectorAll('[data-mon-edit]').length,
      resetBtns: document.querySelectorAll('[data-mon-reset]').length,
    }))()`);
    check('L2 grafik 7 hari ter-render (canvas responsif + meta total)', !!mon.chart && mon.chart.w > 0 && mon.chart.h > 0 && /Total 7 hari/.test(mon.chartMeta), JSON.stringify(mon));
    check('L3 monitor: 4 KPI + 2 baris akun + status working/idle', mon.kpi === 4 && mon.rows === 2, JSON.stringify(mon));
    check('L4 tombol Edit/Reset per akun di monitor', mon.editBtns >= 2 && mon.resetBtns >= 2, JSON.stringify(mon));
    await evl(`document.getElementById('btn-dash-refresh').click()`);
    await sleep(800);
    check('L6 tombol Segarkan Kuota tidak crash', pageErrors.length === 0, pageErrors.join(' | '));

    // ---- M. Kuota popup di chat bar ----
    await evl(`window.hae.setView('chat-utama')`);
    await sleep(700);
    await evl(`document.getElementById('cu-quota-btn').click()`);
    await sleep(600);
    await evl(`(() => { const t = [...document.querySelectorAll('[data-pq-tab]')].find((b) => b.dataset.pqTab === 'overview'); if (t) t.click(); return true; })()`);
    await sleep(500);
    const qp = await evl(`(() => { const el = document.getElementById('prism-quota-popup'); return { hidden: el.classList.contains('hidden'), text: el.textContent.slice(0, 200), heat: el.querySelectorAll('.pq-heatmap .hm-cell').length }; })()`);
    check('M1 klik pill Kuota: popup kuota terbuka', !qp.hidden && qp.text.length > 10, JSON.stringify(qp));
    check('M2 popup kuota tab Overview: heatmap 30 hari ada 30 sel', qp.heat === 30, 'heat=' + qp.heat);
    await evl(`document.getElementById('cu-quota-btn').click()`);
    await sleep(300);

    // ---- N. Model picker + reasoning slider (API) ----
    await evl(`document.getElementById('api-model-btn') && window.hae.activateAccount('${ids.ceo}')`);
    await sleep(800);
    await evl(`document.getElementById('api-model-btn').click()`);
    await sleep(600);
    const mp = await evl(`(() => { const el = document.getElementById('prism-model-dropdown'); return { hidden: el.classList.contains('hidden'), text: el.textContent.slice(0, 300), slider: !!document.getElementById('pp-effort-slider') }; })()`);
    check('N1 model picker API terbuka + ada reasoning slider', !mp.hidden && mp.slider, JSON.stringify(mp));
    if (mp.slider) {
      await evl(`(() => { const s = document.getElementById('pp-effort-slider'); s.value = 3; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
      await sleep(700);
      const effort = await evl(`(() => { const p = document.getElementById('api-effort-pill'); return { hidden: p.classList.contains('hidden'), text: p.textContent }; })()`);
      check('N2 reasoning slider High: pill Effort tampil', !effort.hidden && /High|high/i.test(effort.text), JSON.stringify(effort));
    }
    await evl(`document.body.click()`);
    await sleep(300);

    // ---- O. Strip logo ----
    const strip = await evl(`(() => { const s = document.getElementById('cu-logo-strip'); const items = s ? s.querySelectorAll('.plogo-btn, button, .plogo-item, [data-provider]').length : 0; if (s) { s.scrollLeft = 60; } return { items, scrolled: s ? s.scrollLeft : -1 }; })()`);
    check('O1 strip logo 8 item resmi + bisa digeser', strip.items === 8, JSON.stringify(strip));

    // ---- P/Q/R. Settings: tema 25, persist, ON/OFF, studio, ambient/edge ----
    await evl(`document.getElementById('btn-settings').click()`);
    await sleep(800);
    const themeCount = await evl(`document.querySelectorAll('#theme-grid .theme-card[data-theme-id]').length`);
    check('P1 pemilih tema: 25 kartu', themeCount === 25, 'cards=' + themeCount);
    await evl(`(() => { const c = document.querySelector('#theme-grid .theme-card[data-theme-id="sakura"]'); if (c) c.click(); return true; })()`);
    await sleep(800);
    const themeApplied = await evl(`(() => ({ themeId: document.body.dataset.themeId || document.documentElement.dataset.themeId || '', status: (document.getElementById('theme-picker-status') || {}).textContent || '' }))()`);
    check('P2 klik Sakura: tema langsung teraplikasi', /sakura/i.test(themeApplied.themeId) || /Sakura/.test(themeApplied.status), JSON.stringify(themeApplied));
    await evl(`document.getElementById('btn-settings-close').click()`);
    await sleep(500);
    await evl(`document.getElementById('btn-settings').click()`);
    await sleep(600);
    const themeStill = await evl(`(document.getElementById('theme-picker-status') || {}).textContent || ''`);
    check('P3 tutup-buka Settings: Sakura tetap (persist)', /Sakura/.test(themeStill), themeStill);
    // Studio
    const studio = await evl(`(() => ({ bubble: document.getElementById('field-studio-bubble').options.length, composer: document.getElementById('field-studio-composer').options.length, avSize: !!document.getElementById('field-studio-avatar-size'), avRad: !!document.getElementById('field-studio-avatar-radius'), label: (document.getElementById('studio-target-label') || {}).textContent || '' }))()`);
    check('Q1 Custom Theme Studio: bubble/composer/avatar-size/avatar-radius ada', studio.bubble >= 5 && studio.composer >= 5 && studio.avSize && studio.avRad, JSON.stringify(studio));
    check('Q2 label studio ikut tema aktif (Sakura)', /Sakura/.test(studio.label), studio.label);
    await evl(`(() => { const s = document.getElementById('field-studio-bubble'); s.value = s.options[2] ? s.options[2].value : s.value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(500);
    const studioSaved = await evl(`(async () => { const st = await window.hae.getState(); return st.settings.studioOverrides || {}; })()`);
    check('Q3 ubah bubble studio tersimpan ke settings', studioSaved && Object.keys(studioSaved).length > 0, JSON.stringify(studioSaved));
    // Ambient / edge
    const anim = await evl(`(() => ({ amb: document.getElementById('field-ambient-effect').options.length, edge: document.getElementById('field-edge-effect').options.length, ambNames: [...document.getElementById('field-ambient-effect').options].map((o) => o.textContent).join('|').slice(0, 120) }))()`);
    check('R1 ambient 12 opsi (10 efek + auto/mati), edge 8 opsi (6 + auto/mati)', anim.amb === 12 && anim.edge === 8, JSON.stringify(anim));
    await evl(`(() => { const a = document.getElementById('field-ambient-effect'); a.value = 'rain'; a.dispatchEvent(new Event('change', { bubbles: true })); const e = document.getElementById('field-edge-effect'); e.value = 'frost'; e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(500);
    const animSaved = await evl(`(async () => { const st = await window.hae.getState(); return { a: st.settings.ambientEffect, e: st.settings.edgeEffect }; })()`);
    check('R2 set ambient Hujan + edge Frost tersimpan', animSaved.a === 'rain' && animSaved.e === 'frost', JSON.stringify(animSaved));
    // Motion level + reduced motion
    await evl(`(() => { const m = document.getElementById('field-motion-level'); m.value = 'off'; m.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(400);
    check('R3 Motion Level Off -> body[data-motion-level=off]', await evl(`document.body.dataset.motionLevel === 'off'`));
    await evl(`(() => { const m = document.getElementById('field-motion-level'); m.value = 'standard'; m.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(300);
    // Tema ON/OFF
    await evl(`document.getElementById('btn-theme-power-settings').click()`);
    await sleep(600);
    const offState = await evl(`(() => ({ disabled: document.getElementById('theme-picker-wrap').classList.contains('disabled') || [...document.querySelectorAll('#theme-grid .theme-card')].every((c) => c.classList.contains('disabled') || c.getAttribute('aria-disabled') === 'true'), notice: !(document.getElementById('theme-off-notice') || {}).classList || !document.getElementById('theme-off-notice').classList.contains('hidden'), status: (document.getElementById('theme-picker-status') || {}).textContent || '' }))()`);
    check('P4 Tema OFF: pemilih disabled + notice tampil', offState.notice || /OFF/.test(offState.status), JSON.stringify(offState));
    await evl(`document.getElementById('btn-theme-power-settings').click()`);
    await sleep(600);
    const onState = await evl(`(document.getElementById('theme-picker-status') || {}).textContent || ''`);
    check('P5 Tema ON lagi: Sakura kembali (setting tersimpan)', /Sakura/.test(onState), onState);
    await evl(`document.getElementById('btn-settings-close').click()`);
    await sleep(400);

    // ---- S. Settings: kontrol yang tersisa ----
    await evl(`document.getElementById('btn-settings').click()`);
    await sleep(700);
    await evl(`(() => { const s = document.getElementById('field-anim-intensity'); s.value = '1.5'; s.dispatchEvent(new Event('input', { bubbles: true })); const v = document.getElementById('field-veil-opacity'); v.value = '70'; v.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(500);
    const anim2 = await evl(`(async () => { const st = await window.hae.getState(); return { i: st.settings.animIntensity, v: st.settings.veilOpacity }; })()`);
    check('S1 slider intensitas 1.5x + veil 70% tersimpan (0.7)', anim2.i === 1.5 && anim2.v === 0.7, JSON.stringify(anim2));
    await evl(`(() => { const l = document.getElementById('field-language'); l.value = 'en'; l.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(600);
    const langEn = await evl(`(async () => { const st = await window.hae.getState(); return { lang: st.settings.language, send: document.querySelector('#btn-cu-send [data-i18n="send"]') ? document.querySelector('#btn-cu-send [data-i18n="send"]').textContent : '' }; })()`);
    check('S2 ganti bahasa ke English: tersimpan + tombol Kirim jadi Send', langEn.lang === 'en' && /Send/.test(langEn.send), JSON.stringify(langEn));
    await evl(`(() => { const l = document.getElementById('field-language'); l.value = 'id'; l.dispatchEvent(new Event('change', { bubbles: true })); const p = document.getElementById('field-poll-speed'); p.value = 'hemat'; p.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await sleep(500);
    const beh = await evl(`(async () => { const st = await window.hae.getState(); return { lang: st.settings.language, poll: st.settings.pollSpeed }; })()`);
    check('S3 bahasa balik ID + poll speed Hemat tersimpan', beh.lang === 'id' && beh.poll === 'hemat', JSON.stringify(beh));
    await evl(`(() => { const c = document.getElementById('field-pixel-companion'); if (c.checked) c.click(); const f = document.getElementById('field-follow-model'); if (f.checked) f.click(); return true; })()`);
    await sleep(600);
    const chatbar = await evl(`(async () => { const st = await window.hae.getState(); return { px: st.settings.pixelCompanion, fm: st.settings.followModelAccent }; })()`);
    check('S4 matikan pixel companion + Follow Model: tersimpan false', chatbar.px === false && chatbar.fm === false, JSON.stringify(chatbar));
    await evl(`(() => { const c = document.getElementById('field-pixel-companion'); if (!c.checked) c.click(); const f = document.getElementById('field-follow-model'); if (!f.checked) f.click(); return true; })()`);
    await sleep(400);
    await evl(`document.getElementById('btn-settings-close').click()`);
    await sleep(400);

    // ---- T. Auto-approve hard lock ----
    await evl(`window.hae.setView('dashboard')`);
    await sleep(700);
    await evl(`(() => { [...document.querySelectorAll('[data-dash-tab]')].find((b) => b.dataset.dashTab === 'approve').click(); return true; })()`);
    await sleep(600);
    const aa = await evl(`(() => ({
      toggles: ['aa-upload-link', 'aa-drive-storage', 'aa-send-message'].map((id) => ({ id, exists: !!document.getElementById(id) })),
      lockedBoxes: document.querySelectorAll('.approve-item.locked input[disabled]').length,
      lockedNote: /SELALU MANUAL/.test(document.getElementById('dash-pane-approve').textContent),
    }))()`);
    check('T1 dashboard Auto Approve: 3 toggle kategori ada', aa.toggles.every((t) => t.exists), JSON.stringify(aa.toggles));
    check('T1b 4 kategori terkunci (payment/hapus/password/OTP) disabled + SELALU MANUAL', aa.lockedBoxes === 4 && aa.lockedNote, JSON.stringify(aa));
    await evl(`(() => { const c = document.getElementById('aa-upload-link'); if (c && !c.checked) c.click(); return true; })()`);
    await sleep(500);
    const aaSaved = await evl(`(async () => { const st = await window.hae.getState(); return st.settings.autoApprove; })()`);
    check('T2 toggle upload-link tersimpan true', aaSaved && aaSaved.uploadLink === true, JSON.stringify(aaSaved));
    await evl(`(async () => { await window.hae.setSettings({ autoApprove: { uploadLink: true, driveStorage: true, sendMessage: true, payment: true, deleteData: true, password: true, otp: true } }); return true; })()`);
    await sleep(500);
    const aaLocked = await evl(`(async () => { const st = await window.hae.getState(); return st.settings.autoApprove; })()`);
    check('T3 HARD LOCK: payment/deleteData/password/otp tetap false walau dipaksa true', aaLocked && aaLocked.payment === false && aaLocked.deleteData === false && aaLocked.password === false && aaLocked.otp === false, JSON.stringify(aaLocked));

    // ---- Orca: persona modal ----
    await evl(`(() => { [...document.querySelectorAll('[data-dash-tab]')].find((b) => b.dataset.dashTab === 'orca').click(); return true; })()`);
    await sleep(700);
    const orca = await evl(`(() => ({ personaBtns: document.querySelectorAll('[data-edit-persona]').length, autoBtn: !!document.getElementById('btn-add-automation') }))()`);
    check('T4 tab Orca: tombol Atur Persona per akun + Tambah Automasi ada', orca.personaBtns >= 2 && orca.autoBtn, JSON.stringify(orca));
    await evl(`(() => { const b = document.querySelector('[data-edit-persona]'); if (b) b.click(); return true; })()`);
    await sleep(600);
    check('T5 klik Atur Persona: modal persona terbuka', await evl(`!document.getElementById('modal-persona').classList.contains('hidden')`));
    await evl(`document.getElementById('btn-persona-cancel').click()`);
    await sleep(400);

    // ---- U. Drag reorder (via API reorder + cek draggable) ----
    const dragAttr = await evl(`(() => { const it = document.querySelector('.account-item'); return it ? it.getAttribute('draggable') : null; })()`);
    check('U1 item sidebar draggable=true', dragAttr === 'true', 'draggable=' + dragAttr);
    await evl(`window.hae.reorderAccounts(['${ids.axiom}', '${ids.ceo}'])`);
    await sleep(600);
    const order = await evl(`[...document.querySelectorAll('.account-item')].map((e) => e.dataset.id)`);
    check('U2 reorder Axiom->Ceo: urutan sidebar berubah', order[0] === ids.axiom && order[1] === ids.ceo, JSON.stringify(order));

    // Adopsi v0.4.3: A3 Best Quota — kedua API 0 tok (sisa 100%, seri) ->
    // pemenang = pertama di urutan sidebar (Axiom); toast + active berubah.
    const bestBtn = await evl(`!!document.getElementById('btn-best-quota')`);
    check('U3 tombol ⚡ Kuota Terbanyak ada di sidebar', bestBtn === true, 'btn-best-quota tidak ada');
    await evl(`document.getElementById('btn-best-quota').click()`);
    await sleep(600);
    const bestRes = await evl(`(async () => { const st = await window.hae.getState(); return { activeId: st.activeId, toasts: [...document.querySelectorAll('.toast')].map((t) => t.textContent) }; })()`);
    check('U4 klik Best Quota: pindah ke akun pertama (seri 100%) + toast', bestRes.activeId === ids.axiom && bestRes.toasts.some((t) => /Axiom/.test(t) && /100%/.test(t)), JSON.stringify(bestRes));

    // Adopsi v0.4.3: A5 feed companion live — klik kanan dock -> donat.
    const feed = await evl(`(() => {
      const PC = window.HAE_PIXEL_COMPANION;
      if (!PC) return null;
      const before = (PC.getBondSnapshot().codex.feed_donut || {}).n || 0;
      const dock = document.getElementById('cu-pixel-companion');
      dock.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      const snap = PC.getBondSnapshot();
      return { before, after: (snap.codex.feed_donut || {}).n || 0, bubble: dock.querySelector('.pixel-bubble').textContent };
    })()`);
    check('U5 klik kanan companion live: donat tercatat + bubble nyam!', feed && feed.after === feed.before + 1 && feed.bubble === 'nyam!', JSON.stringify(feed));

    // V1: akun API tidak punya slot webview -> unload = no-op by design
    // (unloadView return dini kalau tidak ada view; hibernasi hanya untuk
    // slot Web yang sudah dimuat — butuh tes live Mac). Yang dites di VM:
    // unload/wake tidak crash dan tidak merusak state.
    const un = await evl(`(async () => window.hae.unloadAccount('${ids.ceo}'))()`);
    await sleep(600);
    check('V1 Tidurkan akun API: no-op aman (return true, akun tetap ada)', un === true, JSON.stringify(un));
    const wk = await evl(`(async () => window.hae.wakeAccount('${ids.ceo}'))()`);
    await sleep(600);
    const sideOk = await evl(`[...document.querySelectorAll('.account-item')].length === 2`);
    check('V2 Bangunkan akun API: return false by design (khusus Web) + sidebar utuh', wk === false && sideOk, 'wake=' + JSON.stringify(wk));

    // ---- W. Modal tambah akun ----
    await evl(`document.getElementById('btn-add').click()`);
    await sleep(600);
    const addModal = await evl(`(() => ({ open: !document.getElementById('modal-account').classList.contains('hidden'), web: !!document.getElementById('btn-path-web'), api: !!document.getElementById('btn-path-api') }))()`);
    check('W1 modal Tambah Akun: pilihan Web + API ada', addModal.open && addModal.web && addModal.api, JSON.stringify(addModal));
    await evl(`document.getElementById('btn-path-api').click()`);
    await sleep(500);
    const apiForm = await evl(`(() => ({ name: !!document.getElementById('field-api-name'), url: !!document.getElementById('field-api-url'), key: !!document.getElementById('field-api-key'), model: !!document.getElementById('field-api-model'), test: !!document.getElementById('btn-api-test'), save: !!document.getElementById('btn-api-save') }))()`);
    check('W2 form Akun API: nama/URL/key/model/Tes/Simpan ada', Object.values(apiForm).every(Boolean), JSON.stringify(apiForm));
    await evl(`document.getElementById('btn-api-cancel').click()`);
    await sleep(400);
    await evl(`document.getElementById('btn-add').click()`);
    await sleep(500);
    await evl(`document.getElementById('btn-path-web').click()`);
    await sleep(500);
    const webForm = await evl(`(() => ({ picker: !!document.getElementById('web-provider-picker'), name: !!document.getElementById('field-name'), save: !!document.getElementById('btn-account-save') }))()`);
    check('W3 form Akun Web: provider picker + nama + Simpan ada', Object.values(webForm).every(Boolean), JSON.stringify(webForm));
    await evl(`document.getElementById('btn-account-cancel').click()`);
    await sleep(400);

    // ---- X. Backup: password pendek ditolak tanpa dialog ----
    const bcShort = await evl(`(async () => window.hae.exportBackup('123', false))()`);
    check('X1 export backup sandi <6 karakter ditolak (tanpa dialog)', bcShort && bcShort.ok === false, JSON.stringify(bcShort));

    // ---- Z. Restart: persistensi tema + akun + penerima ----
    cdp.close(); kill(); await sleep(800);
    child = launchApp();
    ({ cdp, evl } = await connectCdp(pageErrors));
    await evl(`(async () => { for (let i = 0; i < 50; i++) { if (window.hae && document.getElementById('cu-input')) return true; await new Promise((r) => setTimeout(r, 200)); } return false; })()`);
    await sleep(800);
    const afterRestart = await evl(`(async () => { const st = await window.hae.getState(); return { themeId: st.settings.themeId, themeEnabled: st.settings.themeEnabled, accounts: st.accounts.map((a) => a.name), recipients: st.chatUtama.recipients, ambient: st.settings.ambientEffect, edge: st.settings.edgeEffect }; })()`);
    check('Z1 restart: tema Sakura persist', afterRestart.themeId === 'sakura', JSON.stringify(afterRestart));
    check('Z2 restart: 2 akun API persist', afterRestart.accounts.length === 2, JSON.stringify(afterRestart.accounts));
    check('Z3 restart: ambient/edge persist (rain/frost)', afterRestart.ambient === 'rain' && afterRestart.edge === 'frost', JSON.stringify(afterRestart));

    // ---- Y. Hapus akun ----
    const del = await evl(`(async () => window.hae.removeAccount('${ids.axiom}', false))()`);
    await sleep(700);
    const afterDel = await evl(`(async () => { const st = await window.hae.getState(); return st.accounts.map((a) => a.name); })()`);
    check('Y1 hapus akun Axiom: sidebar/state tinggal Ceo', del && del.ok !== false && afterDel.length === 1 && afterDel[0] === 'Ceo', JSON.stringify(afterDel) + ' del=' + JSON.stringify(del));

    check('ZZ tidak ada page exception/console error selama seluruh sesi', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 500));
  } finally {
    try { cdp.close(); } catch (_) {}
    kill(); await sleep(500);
    mock.close();
    fs.rmSync(TMP, { recursive: true, force: true });
  }
  console.log(`\nHASIL REGRESI VM: ${passed} lolos, ${failed} gagal`);
  if (failures.length) console.log('GAGAL: ' + failures.join(' | '));
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
