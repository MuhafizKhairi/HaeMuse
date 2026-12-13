'use strict';
/*
 * HaeMuse — Tes integrasi VM untuk 3 tema simpel v0.4.4 (orca-light, orca-dark, opencode):
 * 1) Blok CSS dark & light tiap tema simpel benar-benar mengubah --bg/--accent/--text
 *    di DOM hidup (bukan cuma ada di file).
 * 2) --muted tiap tema simpel kontras >= 4.5:1 terhadap --bg di kedua mode.
 * 3) Filter picker 'simple' mengembalikan tepat 3 tema; tag-nya 'Simpel'.
 * 4) Pilih tema simpel -> simpan (normalizeThemeSettings) -> "restart"
 *    (baca ulang setelan) -> tema tetap sama.
 * Dijalankan: xvfb-run -a ./node_modules/.bin/electron --no-sandbox scripts/test-simple-theme-vm.js
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { app, BrowserWindow } = require('electron');

const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
const TL_SRC = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'theme-logic.js'), 'utf8');

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head>
<body data-theme-id="neo" data-theme="dark">
  <div id="probe" style="width:100px;height:100px"></div>
<script>
  ${TL_SRC.replace('</script', '<\\/script')}
  window.__TL = window.HAE_THEME_LOGIC;
  window.__probe = function (themeId, mode) {
    document.body.setAttribute('data-theme-id', themeId);
    document.body.setAttribute('data-theme', mode);
    const cs = getComputedStyle(document.body);
    const out = {};
    for (const v of ['--bg', '--panel', '--text', '--muted', '--accent', '--accent-2', '--border']) {
      out[v] = cs.getPropertyValue(v).trim();
    }
    return out;
  };
  window.__filterSimple = function () {
    const TL = window.__TL;
    return TL.THEMES.filter((th) => th.batch === 'simple').map((th) => th.id);
  };
  window.__roundTrip = function (themeId) {
    const TL = window.__TL;
    const saved = TL.normalizeThemeSettings({ themeId, themeEnabled: true });
    const reloaded = TL.normalizeThemeSettings({ themeId: saved.themeId, themeEnabled: saved.themeEnabled });
    return TL.getEffectiveThemeId(reloaded);
  };
</script></body></html>`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(HTML);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  let passed = 0;
  const check = (name, cond, extra) => {
    assert.ok(cond, `${name} — ${extra || ''}`);
    console.log(`ok - ${name}`);
    passed++;
  };

  const win = new BrowserWindow({ width: 800, height: 600, show: false });
  await win.loadURL(base);
  await sleep(600);

  const TL = require('../renderer/theme-logic');

  // 1) + 2) CSS hidup + kontras --muted per tema simpel, kedua mode
  for (const id of ['orca-light', 'orca-dark', 'opencode']) {
    const th = TL.getThemeById(id);
    for (const mode of ['dark', 'light']) {
      const vars = await win.webContents.executeJavaScript(`window.__probe(${JSON.stringify(id)}, ${JSON.stringify(mode)})`);
      const pal = th.pal[mode];
      check(`${id}/${mode} --bg hidup = ${pal.bg}`, vars['--bg'].toLowerCase() === pal.bg.toLowerCase(), `dapat ${vars['--bg']}`);
      check(`${id}/${mode} --accent hidup = ${pal.acc}`, vars['--accent'].toLowerCase() === pal.acc.toLowerCase(), `dapat ${vars['--accent']}`);
      check(`${id}/${mode} --text hidup = ${pal.ink}`, vars['--text'].toLowerCase() === pal.ink.toLowerCase(), `dapat ${vars['--text']}`);
      const cMuted = TL.getContrastRatio(vars['--muted'], vars['--bg']);
      check(`${id}/${mode} --muted kontras >= 4.5:1 (${cMuted.toFixed(2)})`, cMuted >= 4.5);
      const cText = TL.getContrastRatio(vars['--text'], vars['--bg']);
      check(`${id}/${mode} --text kontras >= 7:1 (${cText.toFixed(2)})`, cText >= 7.0);
    }
  }

  // 3) Filter 'simple' tepat 3 tema
  const simpleIds = await win.webContents.executeJavaScript('window.__filterSimple()');
  check("filter 'simple' = 3 tema", JSON.stringify(simpleIds.sort()) === JSON.stringify(['opencode', 'orca-dark', 'orca-light']), `dapat ${simpleIds}`);

  // 4) Pilih -> simpan -> restart -> tetap
  for (const id of ['orca-light', 'orca-dark', 'opencode']) {
    const eff = await win.webContents.executeJavaScript(`window.__roundTrip(${JSON.stringify(id)})`);
    check(`persist ${id}: restart tetap ${id}`, eff === id, `dapat ${eff}`);
  }

  console.log(`\nSemua ${passed} tes tema simpel VM lolos.`);
  server.close();
  app.quit();
  process.exit(0);
}

app.whenReady().then(main).catch((err) => {
  console.error('FAIL - tes tema simpel VM:', err.message);
  process.exit(1);
});
