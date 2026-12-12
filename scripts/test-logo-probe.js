'use strict';
/* Probe logo strip v0.4.3 (pertanyaan Hafiz): 8 logo RESMI tampil? 44px? bisa drag? bentrok tema? logo hitam kelihatan di tema gelap? */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { app, BrowserWindow, WebContentsView } = require('electron');
const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
const TL_SRC = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'theme-logic.js'), 'utf8');
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head>
<body data-theme-id="neo" style="background:#f6f1e7">
  <div class="prism-bar" style="width:700px">
    <button type="button" class="prism-pill prism-model-btn"><span class="plogo" data-provider="muse"></span><span class="mono">Muse Ceo (Web)</span><span class="prism-badge tone-muted">Model Web</span></button>
    <div class="plogo-strip" id="strip"></div>
    <button type="button" class="prism-pill prism-quota-btn"><span class="mono">Kuota</span></button>
  </div>
<script>
  ${TL_SRC.replace('</script', '<\\/script')}
  window.__TL = window.HAE_THEME_LOGIC;
  document.getElementById('strip').innerHTML = window.__TL.buildLogoStripHTML('deepseek');
</script></body></html>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(HTML); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const win = new BrowserWindow({ width: 900, height: 700, show: false });
    const view = new WebContentsView({ webPreferences: { partition: 'test-logo-probe', contextIsolation: true, nodeIntegration: false, sandbox: true } });
    win.contentView.addChildView(view);
    view.setBounds({ x: 0, y: 0, width: 900, height: 700 });
    await view.webContents.loadURL(base);
    await new Promise((resolve) => { if (!view.webContents.isLoading()) return resolve(); view.webContents.once('did-finish-load', resolve); setTimeout(resolve, 10000); });
    await sleep(600);
    const r = await view.webContents.executeJavaScript(`(() => {
      const items = [...document.querySelectorAll('#strip .plogo-strip-item')];
      const logos = [...document.querySelectorAll('#strip .plogo')];
      const sizes = logos.map(el => { const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { id: el.dataset.logoId || el.dataset.provider, w: Math.round(b.width), h: Math.round(b.height), hasSvg: !!el.querySelector('svg'), color: cs.color, bg: cs.backgroundColor, visible: b.width > 0 && getComputedStyle(el).visibility !== 'hidden' }; });
      const strip = document.getElementById('strip');
      const before = strip.scrollLeft;
      strip.scrollLeft = 60;
      const after = strip.scrollLeft;
      const pillLogo = document.querySelector('.prism-model-btn .plogo').getBoundingClientRect();
      // v0.4.3: logo hitam resmi (GPT/Ollama/Kimi) harus jadi putih di tema gelap.
      document.body.dataset.theme = 'dark';
      const darkFills = {};
      for (const id of ['gpt', 'ollama', 'kimi', 'claude']) {
        const svg = document.querySelector('#strip [data-logo-id="' + id + '"] svg');
        darkFills[id] = svg ? getComputedStyle(svg).fill : null;
      }
      document.body.dataset.theme = 'light';
      const lightFills = {};
      for (const id of ['gpt', 'ollama', 'kimi']) {
        const svg = document.querySelector('#strip [data-logo-id="' + id + '"] svg');
        lightFills[id] = svg ? getComputedStyle(svg).fill : null;
      }
      return { count: items.length, ids: logos.map(l => l.dataset.logoId || l.dataset.provider), sizes, scrollBefore: before, scrollAfter: after, stripScrollable: strip.scrollWidth > strip.clientWidth, pillLogo: { w: Math.round(pillLogo.width), h: Math.round(pillLogo.height) }, activeOn: document.querySelector('#strip .plogo.on')?.dataset.logoId || null, darkFills, lightFills };
    })()`);
    console.log(JSON.stringify(r, null, 2));
    assert.strictEqual(r.count, 8, 'harus 8 logo resmi');
    assert.ok(!r.ids.includes('api'), 'strip tidak boleh memuat logo "api"');
    assert.deepStrictEqual([...r.ids].sort(), ['claude', 'deepseek', 'gemini', 'gpt', 'kimi', 'muse', 'ollama', 'qwen'], 'strip harus memuat tepat 8 logo resmi');
    for (const s of r.sizes) {
      assert.strictEqual(s.w, 44, `logo ${s.id} lebar harus 44px, dapat ${s.w}`);
      assert.strictEqual(s.h, 44, `logo ${s.id} tinggi harus 44px`);
      assert.ok(s.hasSvg, `logo ${s.id} harus punya SVG`);
      assert.ok(s.visible, `logo ${s.id} harus terlihat`);
    }
    assert.ok(r.stripScrollable, 'strip harus bisa di-scroll (overflow)');
    assert.ok(r.scrollAfter > r.scrollBefore, 'drag/scroll strip harus menggeser');
    assert.strictEqual(r.pillLogo.w, 36, 'logo di pill 36px (sengaja, biar pill 48px simetris)');
    // v0.4.3: logo hitam resmi harus putih (#f2f2f2) di tema gelap, hitam di terang.
    for (const id of ['gpt', 'ollama', 'kimi']) {
      assert.strictEqual(r.darkFills[id], 'rgb(242, 242, 242)', `logo ${id} harus putih di tema gelap, dapat ${r.darkFills[id]}`);
      assert.strictEqual(r.lightFills[id], 'rgb(0, 0, 0)', `logo ${id} harus hitam di tema terang, dapat ${r.lightFills[id]}`);
    }
    assert.notStrictEqual(r.darkFills.claude, 'rgb(242, 242, 242)', 'logo Claude berwarna tidak boleh ikut jadi putih di tema gelap');
    console.log('LOGO PROBE: SEMUA LOLOS');
  } finally { server.close(); }
  app.quit();
}
app.whenReady().then(main).catch((e) => { console.error(e); process.exit(1); });
