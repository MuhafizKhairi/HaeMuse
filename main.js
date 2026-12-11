'use strict';
/*
 * HaeMuse — main process.
 *
 * Logic (own implementation, inspired by the multi-account manager pattern
 * popularised by ldjx7/multi-agent-account-manager, Apache-2.0):
 *  - Each account slot is a WebContentsView with its own persistent session
 *    partition ("persist:hae-<id>"), so cookies/localStorage are fully
 *    isolated per account.
 *  - Slots are lazy: a slot's webview is only created when first opened,
 *    and can be unloaded ("tidurkan") to save RAM. The login session
 *    survives unloading because the partition is persistent.
 *  - Broadcast injects JS into each selected slot to fill the muse.ai
 *    chat box and press send.
 */
const { app, BrowserWindow, WebContentsView, ipcMain, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SIDEBAR_W = 292;
const TOPBAR_H = 60;
const HOME_URL = 'https://muse.ai/';

let win = null;
let overlayOpen = false;
let activeId = null;

/** @type {Map<string, Electron.WebContentsView>} */
const views = new Map();

// ---------- store ----------
const storePath = () => path.join(app.getPath('userData'), 'hae-store.json');
let store = { accounts: [], settings: {} };

function loadStore() {
  try {
    store = JSON.parse(fs.readFileSync(storePath(), 'utf8'));
    if (!Array.isArray(store.accounts)) store.accounts = [];
    if (!store.settings) store.settings = {};
  } catch (_) {
    store = { accounts: [], settings: {} };
  }
}
function saveStore() {
  fs.mkdirSync(path.dirname(storePath()), { recursive: true });
  fs.writeFileSync(storePath(), JSON.stringify(store, null, 2));
}
const findAccount = (id) => store.accounts.find((a) => a.id === id);

// ---------- slot views ----------
function layoutViews() {
  if (!win) return;
  const [w, h] = win.getContentSize();
  const bounds = {
    x: SIDEBAR_W,
    y: TOPBAR_H,
    width: Math.max(0, w - SIDEBAR_W),
    height: Math.max(0, h - TOPBAR_H),
  };
  for (const view of views.values()) view.setBounds(bounds);
}

function applyVisibility() {
  for (const [id, view] of views) {
    view.setVisible(id === activeId && !overlayOpen);
  }
}

async function createView(account) {
  const partition = `persist:hae-${account.id}`;
  const ses = session.fromPartition(partition);
  if (account.proxy && account.proxy.trim()) {
    try {
      await ses.setProxy({ proxyRules: account.proxy.trim() });
    } catch (e) {
      console.error('setProxy gagal:', e.message);
    }
  } else {
    try { await ses.setProxy({ mode: 'direct' }); } catch (_) {}
  }

  const view = new WebContentsView({
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  view.setBackgroundColor('#0f1115');
  win.contentView.addChildView(view);
  views.set(account.id, view);
  layoutViews();
  applyVisibility();

  // Links that try to open a new window go to the system browser,
  // except muse.ai itself which stays in the slot.
  view.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/(www\.)?muse\.ai\//.test(url)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });

  view.webContents.loadURL(HOME_URL);
  return view;
}

function waitForLoad(webContents, timeoutMs = 45000) {
  return new Promise((resolve) => {
    if (!webContents.isLoading()) return resolve(true);
    const timer = setTimeout(() => resolve(false), timeoutMs);
    webContents.once('did-finish-load', () => { clearTimeout(timer); resolve(true); });
    webContents.once('did-fail-load', () => { clearTimeout(timer); resolve(false); });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function publicState() {
  return {
    accounts: store.accounts.map((a) => ({
      ...a,
      loaded: views.has(a.id),
      active: a.id === activeId,
    })),
    activeId,
  };
}
function pushState() {
  if (win && !win.isDestroyed()) win.webContents.send('state', publicState());
}

// ---------- broadcast injection ----------
/*
 * Runs inside the muse.ai page. Resilient by design: tries several
 * selectors for the chat input and the send button, uses the native
 * value setter + input events (React-friendly), and falls back to
 * dispatching Enter. Returns a small status object; never throws.
 */
function broadcastScript(message) {
  return `(async () => {
    const MSG = ${JSON.stringify(message)};
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const visible = (el) => !!el && el.offsetParent !== null && !el.disabled;
    const inputSelectors = [
      'textarea[placeholder]',
      'textarea',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      '[role="textbox"]'
    ];
    let input = null;
    for (let attempt = 0; attempt < 20 && !input; attempt++) {
      for (const sel of inputSelectors) {
        const el = document.querySelector(sel);
        if (visible(el)) { input = el; break; }
      }
      if (!input) await sleep(500);
    }
    if (!input) return { ok: false, step: 'input-tidak-ketemu',
      hint: 'Kotak chat tidak ditemukan — mungkin belum login di akun ini.' };

    input.focus();
    await sleep(150);
    if (input.tagName === 'TEXTAREA' || input.tagName === 'INPUT') {
      const proto = input.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(input, MSG);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, MSG);
      input.dispatchEvent(new InputEvent('input', { bubbles: true, data: MSG }));
    }
    await sleep(350);

    const btnSelectors = [
      'button[type="submit"]',
      'button[aria-label*="Send" i]',
      'button[aria-label*="Kirim" i]',
      'button[data-testid*="send" i]'
    ];
    let btn = null;
    for (const sel of btnSelectors) {
      const el = document.querySelector(sel);
      if (visible(el)) { btn = el; break; }
    }
    if (btn) { btn.click(); return { ok: true, step: 'tombol-kirim' }; }

    for (const type of ['keydown', 'keypress', 'keyup']) {
      input.dispatchEvent(new KeyboardEvent(type, {
        key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
      }));
    }
    return { ok: true, step: 'enter' };
  })()`;
}

async function broadcastTo(account, message) {
  const wasLoaded = views.has(account.id);
  let view = views.get(account.id);
  if (!view) view = await createView(account);
  const loaded = await waitForLoad(view.webContents);
  if (!loaded) return { id: account.id, ok: false, step: 'timeout-load',
    hint: 'Halaman tidak selesai dimuat (jaringan?).' };
  await sleep(900); // let the SPA settle
  let result;
  try {
    result = await view.webContents.executeJavaScript(broadcastScript(message), true);
  } catch (e) {
    result = { ok: false, step: 'inject-error', hint: String(e.message || e) };
  }
  await sleep(1500); // give the send a moment to actually fire
  if (!wasLoaded && account.id !== activeId) unloadView(account.id);
  return { id: account.id, ...result };
}

function unloadView(id) {
  const view = views.get(id);
  if (!view) return;
  views.delete(id);
  try { win.contentView.removeChildView(view); } catch (_) {}
  try { view.webContents.close(); } catch (_) {}
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#0f1115',
    title: 'HaeMuse',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 20 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('resize', layoutViews);
  win.on('closed', () => { win = null; });
}

// ---------- IPC ----------
ipcMain.handle('state:get', () => publicState());

ipcMain.handle('account:add', (_e, { name, proxy }) => {
  const account = {
    id: crypto.randomUUID(),
    name: (name || '').trim() || `Akun ${store.accounts.length + 1}`,
    proxy: (proxy || '').trim(),
    createdAt: Date.now(),
    lastOpenedAt: null,
  };
  store.accounts.push(account);
  saveStore();
  pushState();
  return account;
});

ipcMain.handle('account:update', async (_e, { id, name, proxy }) => {
  const a = findAccount(id);
  if (!a) return null;
  if (typeof name === 'string' && name.trim()) a.name = name.trim();
  if (typeof proxy === 'string') a.proxy = proxy.trim();
  saveStore();
  // Proxy changes apply on next slot creation; unload so it takes effect.
  if (views.has(id) && id !== activeId) unloadView(id);
  pushState();
  return a;
});

ipcMain.handle('account:remove', async (_e, { id, clearSession }) => {
  unloadView(id);
  if (activeId === id) activeId = null;
  store.accounts = store.accounts.filter((a) => a.id !== id);
  saveStore();
  if (clearSession) {
    try {
      await session.fromPartition(`persist:hae-${id}`).clearStorageData();
    } catch (_) {}
  }
  applyVisibility();
  pushState();
  return true;
});

ipcMain.handle('account:activate', async (_e, { id }) => {
  const a = findAccount(id);
  if (!a) return false;
  activeId = id;
  a.lastOpenedAt = Date.now();
  saveStore();
  if (!views.has(id)) await createView(a);
  layoutViews();
  applyVisibility();
  pushState();
  return true;
});

ipcMain.handle('account:unload', (_e, { id }) => {
  unloadView(id);
  if (activeId === id) activeId = null;
  applyVisibility();
  pushState();
  return true;
});

ipcMain.handle('account:reload', (_e, { id }) => {
  const view = views.get(id);
  if (view) view.webContents.reload();
  return !!view;
});

ipcMain.handle('account:home', (_e, { id }) => {
  const view = views.get(id);
  if (view) view.webContents.loadURL(HOME_URL);
  return !!view;
});

ipcMain.handle('overlay:set', (_e, { open }) => {
  overlayOpen = !!open;
  applyVisibility();
  return true;
});

ipcMain.handle('broadcast:run', async (event, { ids, message }) => {
  const results = [];
  for (const id of ids) {
    const account = findAccount(id);
    if (!account) continue;
    event.sender.send('broadcast:progress', { id, status: 'proses' });
    const r = await broadcastTo(account, message);
    results.push(r);
    event.sender.send('broadcast:progress', { id, status: r.ok ? 'ok' : 'gagal', ...r });
  }
  applyVisibility();
  pushState();
  return results;
});

// ---------- lifecycle ----------
app.whenReady().then(() => {
  loadStore();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
