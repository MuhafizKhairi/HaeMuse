'use strict';
/*
 * HaeMuse — Tes live gestur persis laporan Hafiz 23:10 WIB:
 * dari kondisi segar (0 dicentang), centang HANYA Axiom sekali, kirim.
 * (Tes live sebelumnya mencentang keduanya dulu baru melepas Ceo.)
 * Dijalankan: node scripts/test-cu-targets-live-fresh.js
 */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-live-fresh-'));
const CDP_PORT = 9230 + Math.floor(Math.random() * 200); // acak per run: port tetap bikin tes nyangkut ke app basi dari run sebelumnya
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
      close: () => ws.close(),
    });
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res2, rej2 } = pending.get(msg.id); pending.delete(msg.id);
        if (msg.error) rej2(new Error(JSON.stringify(msg.error))); else res2(msg.result);
      }
    };
    ws.onerror = () => reject(new Error('WS error'));
  });
}

let passed = 0; let failed = 0;
function check(name, cond, extra) {
  if (cond) { console.log(`ok - ${name}`); passed++; }
  else { console.error(`FAIL - ${name} — ${extra || ''}`); failed++; }
}

async function main() {
  const child = spawn('xvfb-run', ['-a', './node_modules/.bin/electron', '--no-sandbox',
    `--user-data-dir=${TMP}`, `--remote-debugging-port=${CDP_PORT}`, '.'],
  { cwd: ROOT, stdio: 'ignore', detached: true });
  const kill = () => {
    // Bunuh SELURUH grup proses (xvfb-run + Electron). SIGKILL ke xvfb-run
    // saja tidak diteruskan ke cucu Electron; pkill lama di sini juga rusak
    // ('+' literal di dalam template literal) sehingga Electron yatim
    // menumpuk dan run berikutnya bisa nyangkut ke app basi.
    try { process.kill(-child.pid, 'SIGKILL'); } catch (_) { try { child.kill('SIGKILL'); } catch (_) {} }
  };
  process.on('exit', kill);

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
  const evl = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('evaluate gagal: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
    return r.result.value;
  };
  const probe = () => evl(`(() => {
    const recips = [...document.querySelectorAll('.cu-recipient')].map((c) => ({ id: c.value, checked: c.checked }));
    const turns = [...document.querySelectorAll('.cu-turn')].map((t) => ({
      slots: [...t.querySelectorAll('.cu-slot')].map((s) => s.textContent.replace(/\\s+/g, ' ').trim().slice(0, 100)),
    }));
    const toasts = [...document.querySelectorAll('.toast')].map((t) => t.textContent);
    return { recips, turns, toasts };
  })()`);
  const waitFor = async (fn, timeoutMs = 30000) => {
    const start = Date.now();
    for (;;) {
      const p = await probe();
      if (fn(p)) return p;
      if (Date.now() - start > timeoutMs) return p;
      await sleep(500);
    }
  };

  try {
    await evl(`(async () => { for (let i = 0; i < 50; i++) { if (window.hae && document.getElementById('cu-input')) return true; await new Promise((r) => setTimeout(r, 200)); } return false; })()`);
    const ids = await evl(`(async () => {
      const a = await window.hae.addAccount({ kind: 'web', provider: 'muse', name: 'Muse Ceo' });
      const b = await window.hae.addAccount({ kind: 'web', provider: 'muse', name: 'Axiom' });
      return { ceo: a.account.id, axiom: b.account.id };
    })()`);
    await evl(`window.hae.setView('chat-utama')`);
    await sleep(800);
    let p = await probe();
    check('awal segar: 0 dicentang', p.recips.length === 2 && p.recips.every((r) => !r.checked), JSON.stringify(p.recips));

    // Gestur laporan: centang HANYA Axiom sekali, langsung kirim.
    await evl(`(() => { const c = [...document.querySelectorAll('.cu-recipient')].find((x) => x.value === '${ids.axiom}'); c.click(); return true; })()`);
    await sleep(600);
    p = await probe();
    check('setelah 1 klik: hanya Axiom dicentang (state tersimpan)', p.recips.find((r) => r.id === ids.axiom).checked && !p.recips.find((r) => r.id === ids.ceo).checked, JSON.stringify(p.recips));
    const saved = await evl(`window.hae.getState().then((s) => s.chatUtama.recipients)`);
    check('state main: recipients = [axiom]', JSON.stringify(saved) === JSON.stringify([ids.axiom]), JSON.stringify(saved));

    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'halo axiom, cuma kamu'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); return true; })()`);
    p = await waitFor((pp) => pp.turns.length === 1 && pp.turns[0].slots.length === 1);
    check('FRESH 1 target: 1 turn tampil', p.turns.length === 1, JSON.stringify(p.turns) + ' toasts=' + JSON.stringify(p.toasts));
    check('FRESH 1 target: tepat 1 slot Axiom tampil', p.turns.length === 1 && p.turns[0].slots.length === 1 && p.turns[0].slots[0].includes('Axiom'), JSON.stringify(p.turns));
  } finally {
    cdp.close(); kill(); await sleep(500);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
