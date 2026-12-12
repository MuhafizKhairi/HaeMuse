'use strict';
/* Audit UI/UX v0.4.3 — probe live app asli di VM (Electron + Xvfb + CDP).
 * Ukur: overflow horizontal, teks terpotong, kontras live (WCAG),
 * tinggi pill, target sentuh kecil, visibilitas ikon/logo, blank states.
 * Dijalankan: node scripts/test-audit-v043.js  (keluar 0 bila probe jalan;
 * temuan dicetak sebagai JSON ringkas + screenshot di /tmp/hae-audit-v043/)
 */
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'haemuse-audit-'));
const SHOTDIR = '/tmp/hae-audit-v043';
fs.mkdirSync(SHOTDIR, { recursive: true });
const CDP_PORT = 9400 + (process.pid % 300);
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
      on: (fn) => { ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(id); } else fn(m); }; },
      close: () => ws.close(),
    });
    ws.onerror = () => reject(new Error('WS error'));
  });
}
// connectWs di atas rawan bug pending-map (id closure) — pakai versi aman:
function connectWs2(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let idSeq = 0; const pending = new Map(); let handler = null;
    ws.onopen = () => resolve({
      send: (method, params) => new Promise((res2, rej2) => {
        const id = ++idSeq; pending.set(id, { res2, rej2 });
        ws.send(JSON.stringify({ id, method, params: params || {} }));
      }),
      on: (fn) => { handler = fn; },
      close: () => ws.close(),
    });
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.rej2(new Error(JSON.stringify(m.error))); else p.res2(m.result); }
      else if (handler) handler(m);
    };
    ws.onerror = () => reject(new Error('WS error'));
  });
}

const MEASURE = `(() => {
  const out = { hOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    innerW: window.innerWidth, clipped: [], smallTargets: [], contrast: [], pills: {}, emptyStates: {} };
  const save = () => {};
  const hintEl = document.getElementById('cu-prism-hint');
  if (hintEl) out.prismHint = { text: hintEl.textContent, sw: hintEl.scrollWidth, cw: hintEl.clientWidth, clipped: hintEl.scrollWidth > hintEl.clientWidth + 2 };
  out.sidebarHint = (() => { const h = document.querySelector('.hint'); if (!h) return null; const r = h.getBoundingClientRect(); const cs = getComputedStyle(h); return { text: h.textContent.trim(), lines: Math.round(r.height / parseFloat(cs.lineHeight || '15')), h: Math.round(r.height) }; })();
  function lum(r,g,b){const f=c=>{c/=255;return c<=0.03928?c/12.92:Math.pow((c+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);}
  function parseRgb(s){const m=s&&s.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const p=m[1].split(',').map(Number);return {r:p[0],g:p[1],b:p[2],a:p[3]===undefined?1:p[3]};}
  function effBg(el){let n=el;while(n&&n!==document.documentElement){const c=parseRgb(getComputedStyle(n).backgroundColor);if(c&&c.a>0.05){if(c.a>=0.95)return c;const under=effBg(n.parentElement)||{r:255,g:255,b:255};return {r:Math.round(c.r*c.a+under.r*(1-c.a)),g:Math.round(c.g*c.a+under.g*(1-c.a)),b:Math.round(c.b*c.a+under.b*(1-c.a))};}n=n.parentElement;}return {r:255,g:255,b:255};}
  function ratio(fg,bg){const l1=lum(fg.r,fg.g,fg.b),l2=lum(bg.r,bg.g,bg.b);return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);}
  const SKIP_SCROLL = ['plogo-strip','account-list','cu-transcript','api-transcript','dash-quota-grid','theme-grid','dash-mon-list','modal-body'];
  const els = [...document.querySelectorAll('body *')].filter(e => {
    const r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return true;
  });
  for (const e of els) {
    const cls = (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className || '').toString();
    const tag = e.tagName.toLowerCase();
    // teks terpotong horizontal (bukan kontainer scroll yg disengaja;
    // .prov-tile sengaja menjorok: dot online di luar rim, v0.4.2)
    if (e.children.length === 0 || tag === 'button' || tag === 'span' || tag === 'div') {
      if (!cls.includes('prov-tile') && e.scrollWidth > e.clientWidth + 2 && !SKIP_SCROLL.some(c => cls.includes(c)) && getComputedStyle(e).overflowX !== 'auto' && getComputedStyle(e).overflowX !== 'scroll') {
        out.clipped.push({ tag, cls: cls.slice(0, 60), text: (e.textContent || '').trim().slice(0, 50), sw: e.scrollWidth, cw: e.clientWidth });
      }
    }
    // target sentuh kecil (tombol/link/input terlihat)
    if ((tag === 'button' || tag === 'a' || tag === 'input' || tag === 'label') && e.offsetParent !== null) {
      const r = e.getBoundingClientRect();
      if ((r.height > 0 && r.height < 26) || (r.width > 0 && r.width < 26)) {
        out.smallTargets.push({ tag, cls: cls.slice(0, 50), id: e.id || '', text: (e.textContent || '').trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) });
      }
    }
  }
  // kontras: selector kunci yg berisi teks
  const SELS = ['.brand-name','.brand-sub','.nav-name','.nav-sub','.account-name','.account-sub','.profile-name','.profile-sub','.hint','.list-hint','#active-name','.cu-recipients-label','.cu-iso-note','.dash-sub','.dash-title-with-ico','.dash-sub-inline','.btn','.link-btn','.cost-chip','.cu-status','.modal-title','.settings-label','.theme-name','.theme-desc','.prism-badge','.status-pill','.dq-api-stats','.theme-card-desc','.settings-sub','.modal-lead','.cu-empty','.empty-lead','.prism-bar-hint'];
  for (const s of SELS) {
    const e = document.querySelector(s);
    if (!e || !e.textContent.trim()) continue;
    const cs = getComputedStyle(e);
    const fg = parseRgb(cs.color); const bg = effBg(e);
    if (!fg) continue;
    const fs = parseFloat(cs.fontSize);
    out.contrast.push({ sel: s, text: e.textContent.trim().slice(0, 30), ratio: +ratio(fg, bg).toFixed(2), fs, bold: +cs.fontWeight >= 600, min: (fs >= 18 || (fs >= 14 && +cs.fontWeight >= 700)) ? 3 : 4.5 });
  }
  const mp = document.querySelector('#cu-bottom-logo-bar .prism-model-btn'), qp = document.querySelector('#cu-bottom-logo-bar .prism-quota-btn');
  if (mp && qp) { const a = mp.getBoundingClientRect(), b = qp.getBoundingClientRect(); out.pills = { modelH: a.height, quotaH: b.height, modelW: Math.round(a.width), quotaW: Math.round(b.width) }; }
  const strip = document.querySelector('#cu-logo-strip');
  if (strip) out.logoStrip = { count: strip.querySelectorAll('[data-logo-id]').length, scrollW: strip.scrollWidth, clientW: strip.clientWidth };
  const comp = document.querySelector('#cu-pixel-companion');
  if (comp) { const r = comp.getBoundingClientRect(); out.companion = { w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 0 }; }
  out.emptyStates.cuEmpty = !!document.querySelector('.cu-empty');
  out.emptyStates.noAccounts = document.querySelectorAll('.account-item').length;
  out.sidebarW = (document.getElementById('sidebar') || {}).getBoundingClientRect ? Math.round(document.getElementById('sidebar').getBoundingClientRect().width) : null;
  return out;
})()`;

async function main() {
  const child = spawn('xvfb-run', ['-a', './node_modules/.bin/electron', '--no-sandbox',
    `--user-data-dir=${TMP}`, `--remote-debugging-port=${CDP_PORT}`, '.'],
    { cwd: ROOT, stdio: 'ignore', detached: true });
  const kill = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch (_) { try { child.kill('SIGKILL'); } catch (_) {} } };
  process.on('exit', kill);
  const findings = [];
  try {
    let wsUrl = null;
    for (let i = 0; i < 60; i++) {
      await sleep(1000);
      try {
        const list = await getJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
        const page = list.find((t) => t.type === 'page' && /index\.html$/.test(t.url));
        if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
      } catch (_) {}
    }
    if (!wsUrl) throw new Error('renderer CDP tidak muncul');
    const cdp = await connectWs2(wsUrl);
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    const evl = async (expr) => {
      const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('evaluate gagal: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
      return r.result.value;
    };
    const shot = async (name) => {
      const r = await cdp.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(SHOTDIR, name + '.png'), Buffer.from(r.data, 'base64'));
    };
    await evl(`(async () => { for (let i=0;i<50;i++){ if (window.hae && document.getElementById('cu-input')) return true; await new Promise(r=>setTimeout(r,200)); } return false; })()`);
    console.log('BOOT ok, version:', await evl(`(async()=>{const s=await window.hae.getState();return s.version;})()`));
    // 2 akun API dummy (tanpa panggil jaringan) supaya sidebar/CU/dashboard terisi
    const ids = await evl(`(async () => {
      const a = await window.hae.addAccount({ kind: 'api', name: 'Ceo', baseUrl: 'http://127.0.0.1:9/v1', model: 'mock-model', apiKey: '' });
      const b = await window.hae.addAccount({ kind: 'api', name: 'Axiom', baseUrl: 'http://127.0.0.1:9/v1', model: 'gpt-4o', apiKey: '' });
      return { a: a.ok, b: b.ok };
    })()`);
    console.log('addAccount:', JSON.stringify(ids));
    await sleep(800);

    const applyTheme = async (id, mode) => {
      await evl(`(async () => { await window.hae.setSettings({ themeId: '${id}', theme: '${mode}', themeEnabled: true }); return true; })()`);
      await sleep(500);
    };
    const runMeasure = async (label) => {
      const m = await evl(MEASURE);
      m.label = label;
      findings.push(m);
      fs.writeFileSync(path.join(SHOTDIR, 'findings.json'), JSON.stringify(findings, null, 2));
      console.log('--- ' + label + ' ---');
      console.log(JSON.stringify(m, null, 1));
      return m;
    };

    // 1) Chat Utama — tema default (neo dark)
    await evl(`window.hae.setView('chat-utama')`); await sleep(600);
    await runMeasure('CU neo-dark');
    await shot('01-cu-neo-dark');

    // 2) Spot-check tema (CU view)
    const themes = [['neo','light'],['glass','dark'],['glass','light'],['pastel','light'],['sakura','light'],['frozen','light'],['digital-rain','dark'],['nebula','dark'],['midnight','dark'],['sunset','light'],['washi','light'],['clean','light']];
    for (const [id, mode] of themes) {
      await applyTheme(id, mode);
      await runMeasure(`CU ${id}-${mode}`);
      if (['glass-light','pastel-light','sakura-light','nebula-dark'].includes(id + '-' + mode)) await shot('02-cu-' + id + '-' + mode);
    }
    await applyTheme('neo', 'dark');

    // 3) Dashboard & Monitor (neo dark + glass light)
    await evl(`document.getElementById('nav-dashboard').click()`); await sleep(700);
    await runMeasure('Dashboard neo-dark');
    await shot('03-dashboard-neo-dark');
    for (const tab of ['monitor','approve','orca']) {
      await evl(`document.querySelector('[data-dash-tab="${tab}"]').click()`); await sleep(400);
      await runMeasure('Dashboard-tab-' + tab);
    }
    await applyTheme('glass', 'light');
    await evl(`document.querySelector('[data-dash-tab="quotas"]').click()`); await sleep(400);
    await runMeasure('Dashboard glass-light');
    await shot('04-dashboard-glass-light');

    // 3b) Dashboard di tema terang lain — pill status "Login 2/2" rawan kontras
    for (const [id, mode] of [['pastel','light'],['sakura','light'],['frozen','light'],['neo','light'],['sunset','light'],['washi','light'],['clean','light'],['koi','light']]) {
      await applyTheme(id, mode);
      await runMeasure('Dashboard ' + id + '-' + mode);
    }
    await applyTheme('neo', 'dark');

    // 4) Settings modal
    await evl(`document.getElementById('btn-settings').click()`); await sleep(700);
    await runMeasure('Settings neo-dark');
    await shot('05-settings-neo-dark');
    // scroll settings ke bawah (cek overflow konten modal)
    const settingsScroll = await evl(`(() => { const m = document.querySelector('.modal-body') || document.getElementById('modal-settings'); if (!m) return null; m.scrollTop = m.scrollHeight; return { sh: m.scrollHeight, ch: m.clientHeight }; })()`);
    console.log('settings scroll:', JSON.stringify(settingsScroll));
    await evl(`document.getElementById('btn-settings-x').click()`); await sleep(400);
    const settingsClosed = await evl(`document.getElementById('modal-settings').classList.contains('hidden')`);
    console.log('settings closed:', settingsClosed);

    // 5) Model picker + quota popup (CU)
    await evl(`window.hae.setView('chat-utama')`); await sleep(500);
    await evl(`document.getElementById('cu-model-btn').click()`); await sleep(500);
    const picker = await evl(`(() => { const p = document.getElementById('prism-model-dropdown'); return { hidden: p.classList.contains('hidden'), items: p.querySelectorAll('button, [role="option"], li').length, txt: p.textContent.slice(0, 160) }; })()`);
    console.log('model picker visible:', JSON.stringify(picker));
    await runMeasure('CU model-picker-open');
    await shot('06-model-picker');
    await evl(`document.body.click()`); await sleep(300);
    await evl(`document.getElementById('cu-quota-btn').click()`); await sleep(500);
    const quota = await evl(`(() => { const p = document.getElementById('prism-quota-popup'); return { hidden: p.classList.contains('hidden'), txt: p.textContent.slice(0, 200) }; })()`);
    console.log('quota popup visible:', JSON.stringify(quota));
    await runMeasure('CU quota-popup-open');
    await shot('07-quota-popup');
    await evl(`document.body.click()`); await sleep(300);

    // 6) Jendela sempit 1100x700 (cek overflow) + lebar kecil 900
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 700, deviceScaleFactor: 1, mobile: false });
      await sleep(500); await runMeasure('CU neo-dark 1100w');
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 650, deviceScaleFactor: 1, mobile: false });
      await sleep(500); await runMeasure('CU neo-dark 900w');
      await shot('08-cu-900w');
      await cdp.send('Emulation.clearDeviceMetricsOverride');
    } catch (e) { console.log('narrow-window step skipped:', e.message); }

    fs.writeFileSync(path.join(SHOTDIR, 'findings.json'), JSON.stringify(findings, null, 2));
    console.log('AUDIT DONE — findings:', findings.length, 'shots in', SHOTDIR);
  } catch (e) {
    console.error('AUDIT ERROR:', e.message);
    process.exitCode = 1;
  } finally { kill(); }
}
main();
