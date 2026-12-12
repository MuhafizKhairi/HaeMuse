'use strict';
/*
 * HaeMuse — Tes live FULL-PATH Web untuk bug target Chat Utama v0.4.3.
 * Mock muse.ai asli disajikan lewat HTTPS lokal + proxy CONNECT lokal:
 * Electron dijalankan dengan --proxy-server ke proxy ini; CONNECT
 * muse.ai:443 dialihkan ke server mock 127.0.0.1:443 (sertifikat
 * self-signed, diabaikan via --ignore-certificate-errors). /etc/hosts
 * TIDAK disentuh (read-only di VM). Dengan begitu SELURUH jalur slot Web
 * (ensureView -> waitComposer -> broadcast -> pollReply -> pickReply)
 * tereksekusi beneran, bukan stub.
 * Dijalankan (sebagai root, port 443): node scripts/test-cu-targets-live-web.js
 */
const { spawn, execSync } = require('child_process');
const https = require('https');
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-live-web-'));
const CDP_PORT = 9300 + Math.floor(Math.random() * 150); // acak per run: port tetap bikin tes nyangkut ke app basi dari run sebelumnya
const PROXY_PORT = 18100 + Math.floor(Math.random() * 150);
const MOCK_DIR = '/tmp/mock-muse';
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
    ws.onclose = () => { console.log('[diag] WebSocket CDP tertutup'); for (const { rej2 } of pending.values()) rej2(new Error('WS CDP tertutup')); pending.clear(); };
    ws.onerror = () => reject(new Error('WS error'));
  });
}

let passed = 0; let failed = 0;
function check(name, cond, extra) {
  if (cond) { console.log(`ok - ${name}`); passed++; }
  else { console.error(`FAIL - ${name} — ${extra || ''}`); failed++; }
}

async function main() {
  // 1) Sertifikat self-signed untuk muse.ai.
  fs.mkdirSync(MOCK_DIR, { recursive: true });
  const keyPath = path.join(MOCK_DIR, 'key.pem');
  const certPath = path.join(MOCK_DIR, 'cert.pem');
  if (!fs.existsSync(keyPath) || !fs.existsSync(certPath)) {
    execSync(`openssl req -x509 -newkey rsa:2048 -keyout ${keyPath} -out ${certPath} -days 2 -nodes -subj "/CN=muse.ai" -addext "subjectAltName=DNS:muse.ai,DNS:www.muse.ai"`, { stdio: 'ignore' });
  }
  // 2) Server HTTPS mock (semua path -> halaman mock).
  const page = fs.readFileSync(path.join(__dirname, 'mock-muse-page.html'));
  const server = https.createServer({ key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) },
    (_req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(page); });
  await new Promise((r) => server.listen(443, '127.0.0.1', r));
  console.log('[tahap] mock muse.ai HTTPS jalan di 443');
  // 3) Proxy CONNECT lokal: muse.ai:443 -> mock 127.0.0.1:443.
  const proxy = net.createServer((sock) => {
    sock.once('data', (buf) => {
      const line = buf.toString('utf8').split('\r\n')[0] || '';
      const m = line.match(/^CONNECT\s+([^:]+):(\d+)\s+HTTP/i);
      if (!m) { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
      const host = m[1].toLowerCase();
      const target = host.endsWith('muse.ai')
        ? { host: '127.0.0.1', port: 443 }
        : { host: m[1], port: Number(m[2]) };
      const up = net.connect(target, () => {
        sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        sock.pipe(up); up.pipe(sock);
      });
      up.on('error', () => sock.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'));
      sock.on('error', () => up.destroy());
    });
  });
  await new Promise((r) => proxy.listen(PROXY_PORT, '127.0.0.1', r));
  console.log('[tahap] proxy CONNECT jalan di ' + PROXY_PORT);

  const child = spawn('xvfb-run', ['-a', './node_modules/.bin/electron', '--no-sandbox',
    '--ignore-certificate-errors', `--proxy-server=http://127.0.0.1:${PROXY_PORT}`,
    '--proxy-bypass-list=127.0.0.1,localhost',
    `--user-data-dir=${TMP}`, `--remote-debugging-port=${CDP_PORT}`, '.'],
  { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  child.stdout.on('data', (d) => process.stdout.write('[app-out] ' + d.toString()));
  child.stderr.on('data', (d) => process.stdout.write('[app-err] ' + d.toString()));
  child.on('exit', (code, signal) => console.log(`[diag] proses electron keluar: code=${code} signal=${signal}`));
  child.on('error', (e) => console.log('[diag] spawn electron error: ' + e.message));
  console.log('[tahap] electron diluncurkan (user-data ' + TMP + ')');
  const kill = () => {
    // Bunuh SELURUH grup proses (xvfb-run + Electron). SIGKILL ke xvfb-run
    // saja tidak diteruskan ke cucu Electron, jadi Electron yatim menumpuk
    // dan run berikutnya bisa nyangkut ke app basi.
    try { process.kill(-child.pid, 'SIGKILL'); } catch (_) { try { child.kill('SIGKILL'); } catch (_) {} }
  };

  process.on('exit', () => { kill(); });

  try {
    let wsUrl = null;
    for (let i = 0; i < 60; i++) {
      await sleep(1000);
      try {
        const list = await getJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
        const pg = list.find((t) => t.type === 'page' && /index\.html$/.test(t.url));
        if (pg) { wsUrl = pg.webSocketDebuggerUrl; break; }
      } catch (_) {}
    }
    assert.ok(wsUrl, 'target CDP renderer tidak muncul');
    console.log('[tahap] CDP terhubung');
    const cdp = await connectWs(wsUrl);
    const evl = async (expr) => {
      const r = await Promise.race([
        cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }),
        sleep(20000).then(() => { throw new Error('evaluate timeout 20 dtk'); }),
      ]);
      if (r.exceptionDetails) throw new Error('evaluate gagal: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
      return r.result.value;
    };
    const probe = () => evl(`(() => {
      const recips = [...document.querySelectorAll('.cu-recipient')].map((c) => ({ id: c.value, checked: c.checked }));
      const turns = [...document.querySelectorAll('.cu-turn')].map((t) => ({
        slots: [...t.querySelectorAll('.cu-slot')].map((s) => s.textContent.replace(/\\s+/g, ' ').trim().slice(0, 120)),
      }));
      return { recips, turns };
    })()`);
    const waitFor = async (fn, timeoutMs = 150000) => {
      const start = Date.now();
      let n = 0;
      for (;;) {
        n++;
        const p = await probe();
        if (n % 10 === 1) console.log(`[tahap] probe #${n} t=${Math.round((Date.now() - start) / 1000)}d childExit=${child.exitCode} turns=${p.turns.length}`);
        if (fn(p)) return p;
        if (Date.now() - start > timeoutMs) return p;
        await sleep(1000);
      }
    };

    await evl(`(async () => { for (let i = 0; i < 50; i++) { if (window.hae && document.getElementById('cu-input')) return true; await new Promise((r) => setTimeout(r, 200)); } return false; })()`);
    const ids = await evl(`(async () => {
      // Proxy akun (bukan flag CLI): createView memaksa setProxy direct
      // kalau akun tidak punya proxy — flag --proxy-server tidak dipakai slot.
      const px = 'http://127.0.0.1:${PROXY_PORT}';
      const a = await window.hae.addAccount({ kind: 'web', provider: 'muse', name: 'Muse Ceo', proxy: px });
      const b = await window.hae.addAccount({ kind: 'web', provider: 'muse', name: 'Axiom', proxy: px });
      return { ceo: a.account.id, axiom: b.account.id };
    })()`);
    await evl(`window.hae.setView('chat-utama')`);
    await sleep(800);

    // A) FULL-PATH 1 target: hanya Axiom -> slot muncul + balasan mock terbaca.
    await evl(`(() => { const c = [...document.querySelectorAll('.cu-recipient')].find((x) => x.value === '${ids.axiom}'); if (c && !c.checked) c.click(); return true; })()`);
    await sleep(600);
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'halo axiom, kerja ya'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); return true; })()`);
    let p;
    try {
      p = await waitFor((pp) => pp.turns.length === 1 && pp.turns[0].slots.length === 1 && pp.turns[0].slots[0].includes('balasan mock Muse'));
    } catch (e) {
      console.log('[diag] probe fase A gagal: ' + e.message);
      try {
        const list = await getJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
        console.log('[diag] target CDP masih ada: ' + JSON.stringify(list.map((t) => ({ type: t.type, url: t.url }))));
        const pg2 = list.find((t) => t.type === 'page' && /index\.html$/.test(t.url));
        if (pg2) {
          const cdp2 = await connectWs(pg2.webSocketDebuggerUrl);
          const r2 = await Promise.race([
            cdp2.send('Runtime.evaluate', { expression: '1+1', returnByValue: true }),
            sleep(10000).then(() => { throw new Error('eval 1+1 timeout'); }),
          ]);
          console.log('[diag] koneksi CDP baru, 1+1 = ' + JSON.stringify(r2.result && r2.result.value));
          const r3 = await Promise.race([
            cdp2.send('Runtime.evaluate', { expression: 'document.title + " | turns=" + document.querySelectorAll(".cu-turn").length + " | slots=" + document.querySelectorAll(".cu-slot").length', returnByValue: true }),
            sleep(10000).then(() => { throw new Error('eval title timeout'); }),
          ]);
          console.log('[diag] judul/DOM via koneksi baru: ' + JSON.stringify(r3.result && r3.result.value));
          cdp2.close();
        }
      } catch (e2) { console.log('[diag] diagnostik ikut gagal: ' + e2.message); }
      throw e;
    }
    check('WEB FULL-PATH 1 target: 1 slot Axiom tampil', p.turns.length === 1 && p.turns[0].slots.length === 1 && p.turns[0].slots[0].includes('Axiom'), JSON.stringify(p.turns));
    check('WEB FULL-PATH 1 target: balasan mock terbaca di slot', p.turns.length === 1 && p.turns[0].slots.length === 1 && p.turns[0].slots[0].includes('balasan mock Muse'), JSON.stringify(p.turns));

    // B) FULL-PATH 2 target: keduanya -> 2 slot + 2 balasan.
    await evl(`(() => { const c = [...document.querySelectorAll('.cu-recipient')].find((x) => x.value === '${ids.ceo}'); if (c && !c.checked) c.click(); return true; })()`);
    await sleep(600);
    await evl(`(() => { const i = document.getElementById('cu-input'); i.value = 'halo semuanya'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('btn-cu-send').click(); return true; })()`);
    p = await waitFor((pp) => pp.turns.length === 2 && pp.turns[1].slots.length === 2 && pp.turns[1].slots.every((s) => s.includes('balasan mock Muse')));
    check('WEB FULL-PATH 2 target: 2 slot tampil', p.turns.length === 2 && p.turns[1].slots.length === 2, JSON.stringify(p.turns));
    check('WEB FULL-PATH 2 target: kedua balasan mock terbaca', p.turns.length === 2 && p.turns[1].slots.length === 2 && p.turns[1].slots.every((s) => s.includes('balasan mock Muse')), JSON.stringify(p.turns));
    cdp.close();
  } finally {
    kill();
    server.close();
    proxy.close();
    await sleep(500);
    fs.rmSync(TMP, { recursive: true, force: true });
  }
  console.log(`\nHASIL: ${passed} lolos, ${failed} gagal`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
