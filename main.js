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
 *    chat box and press send. Optionally it first clicks "+ Sesi baru" or a
 *    named recent session in the muse.ai sidebar (best-effort DOM work).
 *  - Chat Utama: one shared panel. Sending broadcasts to the chosen slots,
 *    then polls each slot's DOM for the newest assistant reply and appends
 *    it back into the panel. Unlike Musenatix's Muse Talk (shared mailbox
 *    server + bridge inside every Muse VM), this needs no server — but it
 *    only works while this app is running and the slot page is loaded.
 */
const { app, BrowserWindow, WebContentsView, ipcMain, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pickReply, decideCompletion } = require('./reply-logic');

const SIDEBAR_W = 292;
const TOPBAR_H = 60;
const HOME_URL = 'https://muse.ai/';
const CHAT_PREFIX = '[Chat Utama HaeMuse] ';
const REPLY_TIMEOUT_MS = 90000; // batas keras: tampilkan parsial, jangan menggantung
const POLL_SPEEDS = { cepat: 500, normal: 700, hemat: 1500 };
const THEME_IDS = ['neo', 'glass', 'clean', 'pastel', 'midnight', 'sunset'];
const THEME_BG = {
  neo: { light: '#f6f1e7', dark: '#191919' },
  clean: { light: '#f4f5f8', dark: '#0f1115' },
  pastel: { light: '#fdf3f7', dark: '#241d2b' },
  midnight: { light: '#e9edf7', dark: '#0a0f24' },
  sunset: { light: '#fdf0e4', dark: '#251419' },
  glass: { light: '#dbe7f5', dark: '#11141f' },
};
const themeBg = () =>
  (THEME_BG[store.settings.themeId] || THEME_BG.neo)[store.settings.theme] || '#191919';

let win = null;
let overlayOpen = false;
let chatUtamaOpen = false;
let activeId = null;

/** @type {Map<string, Electron.WebContentsView>} */
const views = new Map();
/*
 * Slot yang sedang ditunggu balasannya (Chat Utama). Slot ini TIDAK boleh
 * di-setVisible(false): halaman tersembunyi bisa berhenti render sehingga
 * balasan tidak pernah muncul di DOM yang dibaca polling. Sebagai gantinya
 * slot digeser ke luar layar tapi tetap "visible" agar terus render.
 */
const renderingIds = new Set();
/* Kesiapan slot: ready = halaman selesai muat + composer ketemu;
   sending = sedang dibangunkan/dikirim (broadcast / Chat Utama). */
const slotReady = new Map();
const slotSending = new Set();

// ---------- store ----------
const storePath = () => path.join(app.getPath('userData'), 'hae-store.json');
let store = { accounts: [], settings: {} };

function normalizeStore() {
  if (!Array.isArray(store.accounts)) store.accounts = [];
  for (const a of store.accounts) {
    if (typeof a.avatar !== 'string') a.avatar = '';
    if (typeof a.proxy !== 'string') a.proxy = '';
  }
  if (!store.settings || typeof store.settings !== 'object') store.settings = {};
  const s = store.settings;
  if (s.theme !== 'light') s.theme = 'dark'; // mode terang/gelap (legacy key)
  if (!THEME_IDS.includes(s.themeId)) s.themeId = 'neo';
  if (s.language !== 'en') s.language = 'id';
  if (!POLL_SPEEDS[s.pollSpeed]) s.pollSpeed = 'cepat';
  if (typeof s.autoResleep !== 'boolean') s.autoResleep = true;
  if (typeof s.chatPrefix !== 'boolean') s.chatPrefix = true;
  if (!store.profile || typeof store.profile !== 'object') store.profile = {};
  if (typeof store.profile.name !== 'string') store.profile.name = '';
  if (typeof store.profile.avatar !== 'string') store.profile.avatar = '';
  if (!store.chatUtama || typeof store.chatUtama !== 'object') store.chatUtama = {};
  if (!Array.isArray(store.chatUtama.recipients)) store.chatUtama.recipients = [];
  if (!Array.isArray(store.chatUtama.transcript)) store.chatUtama.transcript = [];
}
function loadStore() {
  try {
    store = JSON.parse(fs.readFileSync(storePath(), 'utf8'));
  } catch (_) {
    store = { accounts: [], settings: {} };
  }
  normalizeStore();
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
  for (const [id, view] of views) {
    const shown = id === activeId && !overlayOpen && !chatUtamaOpen;
    if (shown) {
      view.setBounds(bounds);
      view.setVisible(true);
    } else if (renderingIds.has(id)) {
      // Tetap render di luar layar (lihat catatan renderingIds).
      view.setBounds({ ...bounds, x: -10000 });
      view.setVisible(true);
    } else {
      view.setBounds(bounds);
      view.setVisible(false);
    }
  }
}

function applyVisibility() {
  layoutViews();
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
  view.setBackgroundColor(themeBg());
  // Jangan throttle renderer slot latar: halaman yang di-throttle bisa
  // berhenti render sehingga kirim dari broadcast/Chat Utama tidak jalan
  // sampai slot diklik manual (bug v0.3.2).
  try { view.webContents.setBackgroundThrottling(false); } catch (_) {}
  slotReady.set(account.id, false);
  view.webContents.on('did-start-loading', () => slotReady.set(account.id, false));
  view.webContents.on('did-finish-load', async () => {
    const r = await runInPage(view, waitComposerScript(8000), 9000)
      .catch(() => null);
    if (views.get(account.id) === view) {
      slotReady.set(account.id, !!(r && r.ok));
      pushState();
    }
  });
  win.contentView.addChildView(view);
  views.set(account.id, view);
  layoutViews();
  applyVisibility();

  view.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\/(www\.)?muse\.ai\//.test(url)) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });

  view.webContents.loadURL(HOME_URL);
  return view;
}

function waitForLoad(webContents, timeoutMs = 75000) {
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
      ready: !!slotReady.get(a.id),
      sending: slotSending.has(a.id),
      active: a.id === activeId && !chatUtamaOpen,
    })),
    activeId,
    chatUtamaOpen,
    settings: store.settings,
    version: app.getVersion(),
    profile: store.profile,
    chatUtama: {
      recipients: store.chatUtama.recipients,
      transcript: store.chatUtama.transcript.slice(-300),
    },
  };
}
let lastStateJson = '';
function pushState() {
  if (!win || win.isDestroyed()) return;
  const state = publicState();
  const json = JSON.stringify(state);
  if (json === lastStateJson) return; // hindari render ulang tanpa perubahan
  lastStateJson = json;
  win.webContents.send('state', state);
}

function unloadView(id) {
  const view = views.get(id);
  slotReady.delete(id);
  if (!view) return;
  views.delete(id);
  try { win.contentView.removeChildView(view); } catch (_) {}
  try { view.webContents.close(); } catch (_) {}
}

/** Ensure a slot view exists and its page finished loading. */
async function ensureView(account) {
  let view = views.get(account.id);
  if (view && view.webContents.isCrashed()) {
    unloadView(account.id);
    view = null;
  }
  const wasLoaded = !!view;
  if (!view) view = await createView(account);
  const loaded = await waitForLoad(view.webContents);
  return { view, wasLoaded, loaded };
}

function maybeResleep(account, wasLoaded) {
  if (!wasLoaded && account.id !== activeId) unloadView(account.id);
}

// ---------- in-page scripts ----------
/*
 * Shared helpers injected into the muse.ai page. Everything is defensive:
 * several selector/text fallbacks, never throws, returns status objects.
 * We cannot test against a live login from the build machine, so failures
 * are reported per account instead of failing silently.
 */
const PAGE_HELPERS = `
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const visible = (el) => !!el && el.offsetParent !== null && !el.disabled;
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const clickables = () => [...document.querySelectorAll(
    'a, button, [role="button"], [role="link"], [role="listitem"], li')].filter(visible);
  const labelOf = (el) => norm(el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.textContent);
`;

/**
 * Wait until the chat composer exists (SPA ready) instead of sleeping a
 * fixed long time. Returns quickly when the page is already settled.
 */
function waitComposerScript(timeoutMs = 6000) {
  return `(async () => {
    ${PAGE_HELPERS}
    const deadline = Date.now() + ${timeoutMs};
    while (Date.now() < deadline) {
      const el = document.querySelector(
        'textarea, div[contenteditable="true"], [role="textbox"]');
      if (visible(el)) return { ok: true };
      await sleep(200);
    }
    return { ok: false };
  })()`;
}

/** Click "+ sesi baru" or a named session in the muse.ai sidebar. */
function sessionScript(target) {
  // target: 'new' | { title: string }
  return `(async () => {
    ${PAGE_HELPERS}
    const TARGET = ${JSON.stringify(target)};
    const NEW_RE = /(new chat|chat baru|obrolan baru|percakapan baru|sesi baru|new conversation|mulai chat|mulai obrolan|buat chat|buat obrolan|tambah chat|\\+\\s*baru|new message|pesan baru)/i;
    const findNew = () => {
      const els = clickables();
      // 1) Label teks/aria yang jelas.
      let el = els.find(e => NEW_RE.test(labelOf(e)) && labelOf(e).length < 60);
      if (el) return el;
      // 2) Link yang href-nya menunjuk sesi baru.
      el = els.find(e => {
        const href = e.getAttribute && (e.getAttribute('href') || '');
        return /\/(new|chat\/new|new-chat)([/?#]|$)/.test(href);
      });
      if (el) return el;
      // 3) Tombol ikon "+" di area sidebar/nav (tanpa teks panjang).
      const scopes = document.querySelectorAll('nav, aside, [role="navigation"]');
      for (const root of (scopes.length ? scopes : [document.body])) {
        for (const e of root.querySelectorAll('button, a, [role="button"]')) {
          if (!visible(e)) continue;
          const t = norm(e.innerText || e.textContent);
          const lab = labelOf(e);
          if ((t === '+' || t === '＋') || (/baru|new/i.test(lab) && lab.length < 40)) return e;
        }
      }
      return null;
    };
    const findNamed = () => {
      const want = norm(TARGET.title).toLowerCase();
      return clickables().find(e => {
        const t = norm(e.innerText || e.textContent).toLowerCase();
        return t && (t === want || t.startsWith(want.slice(0, 40)));
      });
    };
    const urlBefore = location.href;
    const deadline = Date.now() + 7000;
    while (Date.now() < deadline) {
      const el = TARGET === 'new' ? findNew() : findNamed();
      if (el) {
        el.scrollIntoView({ block: 'center' });
        await sleep(120);
        el.click();
        // Tunggu SPA benar-benar pindah sesi: URL berubah atau composer
        // kosong & siap, dicek berkala (bukan tidur tetap lama).
        const switchDeadline = Date.now() + 4500;
        while (Date.now() < switchDeadline) {
          await sleep(200);
          const input = document.querySelector(
            'textarea, div[contenteditable="true"], [role="textbox"]');
          const inputEmpty = input && !norm(input.value || input.innerText || '');
          if (location.href !== urlBefore || (input && visible(input) && inputEmpty)) {
            await sleep(250);
            return { ok: true, step: TARGET === 'new' ? 'sesi-baru' : 'sesi-dipilih' };
          }
        }
        // Klik sudah dilakukan; anggap berhasil best-effort daripada hang.
        return { ok: true, step: TARGET === 'new' ? 'sesi-baru' : 'sesi-dipilih',
          hint: 'Sesi diklik, perpindahan tidak terkonfirmasi.' };
      }
      await sleep(300);
    }
    return { ok: false, step: 'sesi-tidak-ketemu',
      hint: TARGET === 'new'
        ? 'Tombol sesi baru tidak ditemukan di halaman Muse ini (mungkin belum login / tampilan berubah).'
        : 'Sesi "' + (TARGET && TARGET.title) + '" tidak ditemukan di sidebar Muse.' };
  })()`;
}

/** Scrape recent session titles from the muse.ai sidebar. */
function listSessionsScript() {
  return `(() => {
    ${PAGE_HELPERS}
    const UI_WORDS = /^(beranda|home|chat|obrolan|komunitas|community|panggilan|calls?|media|meta ai|selengkapnya|diarsipkan|archived|berbintang|starred|pengaturan|settings|profil|profile|baru|new|tambah|add|cari|search|undang|invite|telepon|call|kirim|send|lampirkan|attach|suara|voice|masuk|login|daftar|sign up|bantuan|help|umpan|feed|tugas|tasks?|jadwal|scheduled|notifikasi|notifications?)$/i;
    const seen = new Set();
    const titles = [];
    const scopes = document.querySelectorAll('nav, aside, [role="navigation"], [role="complementary"]');
    const roots = scopes.length ? [...scopes] : [document.body];
    for (const root of roots) {
      const els = root.querySelectorAll('a, button, [role="button"], [role="listitem"], li');
      for (const el of els) {
        if (!visible(el)) continue;
        // Only leaf-ish entries: skip containers holding many other entries.
        if (el.querySelectorAll('a, button').length > 2) continue;
        const t = norm(el.innerText || el.textContent);
        if (!t || t.length < 3 || t.length > 90) continue;
        if (UI_WORDS.test(t)) continue;
        const key = t.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        titles.push(t);
        if (titles.length >= 15) return titles;
      }
    }
    return titles;
  })()`;
}

/*
 * Pasang MutationObserver di halaman slot: mencatat waktu perubahan DOM
 * terakhir (window.__haeMutAt) supaya polling tahu halaman masih hidup /
 * balasan masih streaming, tanpa menebak-nebak.
 */
function installReplyObserverScript() {
  return `(() => {
    try {
      if (window.__haeObserver) window.__haeObserver.disconnect();
      window.__haeMutAt = Date.now();
      let pending = false;
      window.__haeObserver = new MutationObserver(() => {
        if (pending) return;
        pending = true;
        setTimeout(() => { window.__haeMutAt = Date.now(); pending = false; }, 120);
      });
      window.__haeObserver.observe(document.body,
        { childList: true, subtree: true, characterData: true });
      return { ok: true };
    } catch (e) { return { ok: false }; }
  })()`;
}

/*
 * Snapshot of the conversation: last text blocks (leaf elements only, so a
 * container holding echo+reply doesn't swallow the reply), the tail of
 * <main> text as fallback, whether Muse looks like it is still generating,
 * and the last DOM mutation time. Diffed against the pre-send snapshot by
 * pickReply() in reply-logic.js.
 */
function replySnapshotScript() {
  return `(() => {
    ${PAGE_HELPERS}
    const generating = clickables().some(e =>
      /^(stop|berhenti|hentikan)/i.test(labelOf(e)) && labelOf(e).length < 40);
    const main = document.querySelector('main') || document.body;
    const roleOf = (el, t) => {
      // Label eksplisit di teks blok (UI muse.ai: "Anda: ..." / "You: ...").
      if (/^(anda|you|kamu)\\s*:/i.test(t)) return 'user';
      let node = el;
      for (let i = 0; i < 5 && node; i++, node = node.parentElement) {
        const tag = ((node.getAttribute && (node.getAttribute('data-role') ||
          node.getAttribute('data-testid') || '')) + ' ' +
          (typeof node.className === 'string' ? node.className : '')).toLowerCase();
        if (/(^|[\\s_-])(user|human|me|sender)([\\s_-]|$)/.test(tag)) return 'user';
        if (/(assistant|Muse|bot|ai-response|response)/.test(tag)) return 'assistant';
      }
      return 'unknown';
    };
    // Kumpulkan dari SEMUA selector (dulu berhenti di selector pertama yang
    // menghasilkan blok — kalau itu kontainer, balasan ikut tertelan).
    const sels = ['[data-testid*="message" i]', '[class*="message" i]',
      'article', '.markdown', '[class*="markdown" i]', '[class*="prose" i]'];
    const seenEls = new Set();
    let els = [];
    for (const sel of sels) {
      for (const el of main.querySelectorAll(sel)) {
        if (seenEls.has(el) || !visible(el)) continue;
        seenEls.add(el);
        els.push(el);
      }
    }
    // Hanya elemen daun: buang kontainer yang memuat elemen terpilih lain.
    els = els.filter(el => !els.some(other => other !== el && el.contains(other)));
    let blocks = [];
    for (const el of els) {
      const t = norm(el.innerText || el.textContent);
      if (t.length >= 2) blocks.push({ t, role: roleOf(el, t) });
    }
    if (blocks.length < 2) {
      // Fallback: paragraphs / list items in main, in DOM order.
      const extra = [];
      for (const el of main.querySelectorAll('p, li, pre')) {
        if (!visible(el)) continue;
        const t = norm(el.innerText || el.textContent);
        if (t.length >= 2) extra.push({ t, role: roleOf(el, t) });
      }
      if (extra.length > blocks.length) blocks = extra;
    }
    const tail = norm(main.innerText || main.textContent).slice(-8000);
    return {
      generating,
      blocks: blocks.slice(-30),
      tail,
      mutAt: window.__haeMutAt || 0,
    };
  })()`;
}

/** Fill the chat box and send (proven in v0.1.0, kept as-is). */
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
    for (let attempt = 0; attempt < 40 && !input; attempt++) {
      for (const sel of inputSelectors) {
        const el = document.querySelector(sel);
        if (visible(el)) { input = el; break; }
      }
      if (!input) await sleep(250);
    }
    if (!input) return { ok: false, step: 'input-tidak-ketemu',
      hint: 'Kotak chat tidak ditemukan — mungkin belum login di akun ini.' };

    input.focus();
    await sleep(60);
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
    await sleep(120);

    const btnSelectors = [
      'button[type="submit"]',
      'button[aria-label*="Send" i]',
      'button[aria-label*="Kirim" i]',
      'button[data-testid*="send" i]'
    ];
    let btn = null;
    for (let attempt = 0; attempt < 20 && !btn; attempt++) {
      for (const sel of btnSelectors) {
        const el = document.querySelector(sel);
        if (visible(el)) { btn = el; break; }
      }
      if (!btn) await sleep(100);
    }
    // Hitung kemunculan pesan sebelum kirim, buat verifikasi sesudahnya.
    const norm = (t) => (t || '').replace(/\s+/g, ' ').trim();
    const snippet = norm(MSG).slice(0, 60);
    const countInMain = () => {
      const main = document.querySelector('main') || document.body;
      const text = norm(main.innerText || main.textContent);
      return snippet ? text.split(snippet).length - 1 : 0;
    };
    const before = countInMain();
    const composerText = () => norm(input.value || input.innerText || '');
    const pressEnter = () => {
      for (const type of ['keydown', 'keypress', 'keyup']) {
        input.dispatchEvent(new KeyboardEvent(type, {
          key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
        }));
      }
    };
    let step = 'enter';
    if (btn) { btn.click(); step = 'tombol-kirim'; } else pressEnter();

    // Verifikasi pesan benar-benar terkirim: muncul di percakapan, atau
    // composer kosong + Muse mulai generate (tombol Stop muncul).
    // Dulu klik tombol langsung dianggap ok — padahal di slot latar yang
    // belum bangun kirimnya sering tidak terjadi sama sekali.
    for (let attempt = 0; attempt < 28; attempt++) {
      await sleep(250);
      const appeared = countInMain() > before;
      const generating = [...document.querySelectorAll('button, [role="button"]')]
        .some(e => /^(stop|berhenti|hentikan)/i.test(
          norm(e.getAttribute('aria-label') || e.innerText || '')));
      if (appeared || (!composerText() && generating)) {
        return { ok: true, step, verified: true };
      }
      // Percobaan kedua di tengah jalan kalau composer masih berisi pesan.
      if (attempt === 10 && composerText()) {
        input.focus();
        const b2 = btnSelectors.map(sel => document.querySelector(sel)).find(visible);
        if (b2) b2.click(); else pressEnter();
      }
    }
    const stillThere = !!composerText();
    return { ok: false, step: 'tidak-terkirim', composerHasMsg: stillThere,
      hint: stillThere
        ? 'Pesan masih tertahan di kotak chat Muse — kirim tidak terkonfirmasi.'
        : 'Kotak chat kosong tapi pesan tidak terlihat terkirim — cek slot akun ini.' };
  })()`;
}

function withTimeout(promise, ms, fallback) {
  return Promise.race([
    promise,
    sleep(ms).then(() => fallback),
  ]);
}

async function runInPage(view, script, timeoutMs = 20000) {
  try {
    return await withTimeout(
      view.webContents.executeJavaScript(script, true),
      timeoutMs,
      { ok: false, step: 'timeout', hint: 'Halaman Muse tidak merespons (timeout).' });
  } catch (e) {
    return { ok: false, step: 'inject-error', hint: String(e.message || e) };
  }
}

/**
 * Send a message to one slot. Never hangs: every step has a hard timeout
 * and failures come back as { ok:false, hint }.
 * opts.session: 'active' (default) | 'new' | { title }
 * opts.keepAwake: don't re-sleep a woken slot (Chat Utama polling needs it).
 * opts.onStage(stage): 'memuat' | 'memilih-sesi' | 'mengirim'
 */
async function sendToAccount(account, message, opts = {}) {
  const stage = (st) => { try { opts.onStage && opts.onStage(st); } catch (_) {} };
  stage('memuat');
  slotSending.add(account.id);
  // Slot dibangunkan + tetap render di luar layar selama kirim, supaya
  // tidak perlu diklik manual dulu (bug v0.3.2: status online tapi pesan
  // tidak terkirim karena halaman latar belum benar-benar bangun).
  const wasRendering = renderingIds.has(account.id);
  renderingIds.add(account.id);
  let wasLoaded = views.has(account.id);
  const finish = (r) => {
    slotSending.delete(account.id);
    if (!wasRendering) renderingIds.delete(account.id);
    applyVisibility();
    if (!opts.keepAwake && store.settings.autoResleep) maybeResleep(account, wasLoaded);
    pushState();
    return { id: account.id, wasLoaded, ...r };
  };
  try {
    const ensured = await ensureView(account);
    wasLoaded = ensured.wasLoaded;
    const { view, loaded } = ensured;
    applyVisibility();
    pushState();
    if (!loaded) {
      return finish({ ok: false, step: 'timeout-load',
        hint: 'Halaman tidak selesai dimuat (jaringan?).' });
    }
    // Tunggu composer siap; kalau tidak ketemu, muat ulang halaman sekali
    // (slot lama bisa nyangkut di halaman basi) lalu tunggu lagi.
    let composer = await runInPage(view, waitComposerScript(15000), 17000);
    if (!composer || !composer.ok) {
      try { view.webContents.reload(); } catch (_) {}
      await waitForLoad(view.webContents, 45000);
      composer = await runInPage(view, waitComposerScript(15000), 17000);
    }
    slotReady.set(account.id, !!(composer && composer.ok));
    pushState();
    if (!composer || !composer.ok) {
      return finish({ ok: false, step: 'input-tidak-ketemu',
        hint: 'Kotak chat tidak ditemukan — mungkin belum login di akun ini.' });
    }

    let sessionNote = null;
    if (opts.session && opts.session !== 'active') {
      stage('memilih-sesi');
      const s = await runInPage(view, sessionScript(opts.session), 15000);
      if (!s || !s.ok) return finish(s || { ok: false, step: 'sesi-gagal' });
      sessionNote = s.step;
      await runInPage(view, waitComposerScript(8000), 9000);
    }

    stage('mengirim');
    let result = await runInPage(view, broadcastScript(message), 30000);
    if (result && !result.ok && result.composerHasMsg) {
      // Retry sekali — hanya kalau pesan masih di composer (aman, tidak
      // akan dobel kirim). Bangunkan halaman dulu dengan reload ringan
      // TIDAK dilakukan karena akan menghapus isi composer.
      await sleep(600);
      result = await runInPage(view, broadcastScript(message), 30000);
    }
    return finish({ ...(sessionNote ? { session: sessionNote } : {}), ...result });
  } catch (e) {
    return finish({ ok: false, step: 'error', hint: String(e.message || e) });
  }
}

// ---------- Chat Utama reply polling ----------
function appendTranscript(entry) {
  store.chatUtama.transcript.push(entry);
  if (store.chatUtama.transcript.length > 500) {
    store.chatUtama.transcript = store.chatUtama.transcript.slice(-500);
  }
  saveStore();
  pushState();
}

/*
 * Tunggu balasan satu akun. Parsial streaming langsung diteruskan ke panel
 * begitu teks asisten baru muncul; selesai saat teks stabil sebentar,
 * tombol Stop hilang, atau batas keras 90 dtk (parsial terakhir ditampilkan
 * apa adanya) — tidak pernah menggantung. onProgress(status, partial,
 * elapsedSec) dipanggil tiap putaran biar status + detik berjalan terlihat.
 * Return { text, timedOut } — text null kalau tidak terbaca sama sekali.
 */
async function pollReply(account, baseline, sentText, onProgress) {
  const view = views.get(account.id);
  if (!view) return { text: null, timedOut: false };
  const interval = POLL_SPEEDS[store.settings.pollSpeed] || 500;
  const startedAt = Date.now();
  const deadline = startedAt + REPLY_TIMEOUT_MS;
  let lastCandidate = null;
  let lastChangeAt = 0;
  for (;;) {
    const now = Date.now();
    const elapsedSec = Math.floor((now - startedAt) / 1000);
    if (!views.has(account.id)) return { text: lastCandidate, timedOut: false };
    const snap = await runInPage(view, replySnapshotScript(), 3000);
    const candidate = (snap && Array.isArray(snap.blocks))
      ? pickReply(snap, baseline, sentText) : null;
    if (candidate && candidate !== lastCandidate) {
      lastCandidate = candidate;
      lastChangeAt = now;
    }
    // Halaman masih bermutasi (streaming) = teks belum final, walau
    // kandidat yang terbaca kebetulan belum berubah putaran ini.
    const mutating = snap && snap.mutAt && (now - snap.mutAt) < 900;
    const generating = !!(snap && snap.generating) || !!mutating;
    if (onProgress) {
      onProgress(lastCandidate ? 'menulis' : 'menunggu',
        lastCandidate, elapsedSec);
    }
    const verdict = decideCompletion({
      candidate: lastCandidate, lastChangeAt, now, generating, deadline,
    });
    if (verdict.done) return { text: lastCandidate, timedOut: verdict.timedOut };
    await sleep(interval);
  }
}

async function chatUtamaSend(ids, message, sender) {
  const progress = (id, status, extra = {}) => {
    if (sender && !sender.isDestroyed()) {
      sender.send('chatutama:progress', { id, status, ...extra });
    }
  };
  const sentText = (store.settings.chatPrefix ? CHAT_PREFIX : '') + message;
  // Semua penerima diproses paralel — balasan siapa pun yang selesai
  // duluan langsung tampil, tidak antre di belakang akun lain.
  await Promise.all(ids.map(async (id) => {
    const account = findAccount(id);
    if (!account) return;
    progress(id, 'mengirim', { elapsed: 0 });
    // Slot harus tetap render selama ditunggu (digeser keluar layar,
    // bukan disembunyikan) supaya balasan benar-benar muncul di DOM.
    renderingIds.add(id);
    let wasLoaded = views.has(id);
    try {
      let baseline = null;
      const ensured = await ensureView(account);
      wasLoaded = ensured.wasLoaded;
      const { view, loaded } = ensured;
      applyVisibility();
      if (loaded) {
        await runInPage(view, waitComposerScript(15000), 17000);
        await runInPage(view, installReplyObserverScript(), 3000);
        let snap = await runInPage(view, replySnapshotScript(), 5000);
        if (!snap || !Array.isArray(snap.blocks)) {
          await sleep(800);
          snap = await runInPage(view, replySnapshotScript(), 5000);
        }
        if (snap && Array.isArray(snap.blocks)) baseline = snap;
      }
      const r = await sendToAccount(account, sentText, { keepAwake: true });
      if (!r.ok) {
        progress(id, 'gagal', { hint: r.hint || r.step });
        appendTranscript({
          id: crypto.randomUUID(), from: id, name: account.name,
          text: `⚠️ Gagal terkirim${r.hint ? `: ${r.hint}` : ''}`,
          ts: Date.now(), system: true,
        });
        return;
      }
      progress(id, 'menunggu', { elapsed: 0 });
      const { text: reply, timedOut } = await pollReply(
        account, baseline, sentText,
        (status, partial, elapsed) => progress(id, status, { partial, elapsed }));
      if (reply) {
        appendTranscript({
          id: crypto.randomUUID(), from: id, name: account.name,
          text: timedOut
            ? `${reply}\n\n_(ditampilkan apa adanya setelah 90 detik — cek slot akun ini untuk versi lengkapnya)_`
            : reply,
          ts: Date.now(),
        });
        progress(id, 'selesai');
      } else {
        appendTranscript({
          id: crypto.randomUUID(), from: id, name: account.name,
          text: '⚠️ Pesan terkirim, tapi balasannya tidak terbaca dari halaman dalam 90 detik (cek langsung di slot akun ini).',
          ts: Date.now(), system: true,
        });
        progress(id, 'tidak-terbaca');
      }
    } finally {
      renderingIds.delete(id);
      applyVisibility();
      if (store.settings.autoResleep) maybeResleep(account, wasLoaded);
    }
  }));
  applyVisibility();
  pushState();
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: themeBg(),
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

ipcMain.handle('settings:set', (_e, patch = {}) => {
  const s = store.settings;
  if (patch.theme === 'light' || patch.theme === 'dark') s.theme = patch.theme;
  if (THEME_IDS.includes(patch.themeId)) s.themeId = patch.themeId;
  if (patch.language === 'id' || patch.language === 'en') s.language = patch.language;
  if (POLL_SPEEDS[patch.pollSpeed]) s.pollSpeed = patch.pollSpeed;
  if (typeof patch.autoResleep === 'boolean') s.autoResleep = patch.autoResleep;
  if (typeof patch.chatPrefix === 'boolean') s.chatPrefix = patch.chatPrefix;
  saveStore();
  if (win) win.setBackgroundColor(themeBg());
  for (const view of views.values()) {
    try { view.setBackgroundColor(themeBg()); } catch (_) {}
  }
  pushState();
  return store.settings;
});

const validAvatar = (v) =>
  v === '' || (typeof v === 'string' &&
    /^data:image\/(png|jpeg|webp);base64,/.test(v) && v.length < 1500000);

ipcMain.handle('profile:set', (_e, { name, avatar }) => {
  if (typeof name === 'string') store.profile.name = name.trim().slice(0, 60);
  if (typeof avatar === 'string') {
    // Only small inline images; renderer downscales before sending.
    if (avatar === '' || (/^data:image\/(png|jpeg|webp);base64,/.test(avatar) && avatar.length < 1500000)) {
      store.profile.avatar = avatar;
    }
  }
  saveStore();
  pushState();
  return store.profile;
});

ipcMain.handle('account:add', (_e, { name, proxy, avatar }) => {
  const account = {
    id: crypto.randomUUID(),
    name: (name || '').trim() || `Akun ${store.accounts.length + 1}`,
    proxy: (proxy || '').trim(),
    avatar: validAvatar(avatar) ? avatar : '',
    createdAt: Date.now(),
    lastOpenedAt: null,
  };
  store.accounts.push(account);
  saveStore();
  pushState();
  return account;
});

ipcMain.handle('account:update', async (_e, { id, name, proxy, avatar }) => {
  const a = findAccount(id);
  if (!a) return null;
  if (typeof name === 'string' && name.trim()) a.name = name.trim();
  if (typeof proxy === 'string') a.proxy = proxy.trim();
  if (validAvatar(avatar)) a.avatar = avatar;
  saveStore();
  if (views.has(id) && id !== activeId) unloadView(id);
  pushState();
  return a;
});

ipcMain.handle('account:remove', async (_e, { id, clearSession }) => {
  unloadView(id);
  if (activeId === id) activeId = null;
  store.accounts = store.accounts.filter((a) => a.id !== id);
  store.chatUtama.recipients = store.chatUtama.recipients.filter((r) => r !== id);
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
  chatUtamaOpen = false;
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

ipcMain.handle('view:set', (_e, { mode }) => {
  chatUtamaOpen = mode === 'chat-utama';
  applyVisibility();
  pushState();
  return true;
});

/** List recent session titles for one account (wakes the slot briefly). */
ipcMain.handle('sessions:list', async (_e, { id }) => {
  const account = findAccount(id);
  if (!account) return { ok: false, titles: [], hint: 'Akun tidak ditemukan.' };
  const { view, wasLoaded, loaded } = await ensureView(account);
  if (!loaded) {
    maybeResleep(account, wasLoaded);
    return { ok: false, titles: [], hint: 'Halaman tidak selesai dimuat.' };
  }
  await runInPage(view, waitComposerScript(5000), 7000);
  const titles = await runInPage(view, listSessionsScript(), 10000);
  maybeResleep(account, wasLoaded);
  applyVisibility();
  pushState();
  if (!Array.isArray(titles)) {
    return { ok: false, titles: [], hint: 'Daftar sesi tidak terbaca (mungkin belum login).' };
  }
  return { ok: true, titles };
});

/*
 * Broadcast. Accepts targets: [{ id, session: 'active'|'new'|{title} }]
 * (legacy ids: [id] still works).
 */
ipcMain.handle('broadcast:run', async (event, { ids, targets, message }) => {
  const list = Array.isArray(targets) && targets.length
    ? targets
    : (ids || []).map((id) => ({ id, session: 'active' }));
  const results = [];
  for (const t of list) {
    const account = findAccount(t.id);
    if (!account) continue;
    event.sender.send('broadcast:progress', { id: t.id, status: 'proses', stage: 'memuat' });
    const r = await withTimeout(
      sendToAccount(account, message, {
        session: t.session || 'active',
        onStage: (stage) => event.sender.send('broadcast:progress',
          { id: t.id, status: 'proses', stage }),
      }),
      150000,
      { id: t.id, ok: false, step: 'timeout-total',
        hint: 'Timeout 150 detik — halaman Muse tidak merespons.' });
    results.push(r);
    event.sender.send('broadcast:progress',
      { id: t.id, status: r.ok ? 'ok' : 'gagal', ...r });
  }
  applyVisibility();
  pushState();
  return results;
});

// ---------- Chat Utama IPC ----------
ipcMain.handle('chatutama:recipients', (_e, { ids }) => {
  store.chatUtama.recipients = (ids || []).filter((id) => findAccount(id));
  saveStore();
  pushState();
  return store.chatUtama.recipients;
});

ipcMain.handle('chatutama:send', (event, { ids, message }) => {
  const targets = (ids || []).filter((id) => findAccount(id));
  const text = (message || '').trim();
  if (!targets.length || !text) return { ok: false };
  appendTranscript({
    id: crypto.randomUUID(), from: 'me',
    name: store.profile.name || 'Aku', text, ts: Date.now(),
    to: targets.map((id) => findAccount(id).name),
  });
  // Fire and forget: replies stream back via state pushes + progress events.
  chatUtamaSend(targets, text, event.sender).catch((e) =>
    console.error('Chat Utama gagal:', e));
  return { ok: true };
});

ipcMain.handle('chatutama:clear', () => {
  store.chatUtama.transcript = [];
  saveStore();
  pushState();
  return true;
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
