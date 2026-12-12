'use strict';
/* HaeMuse — renderer (UI only; slots live in the main process). */

const $ = (id) => document.getElementById(id);
let state = {
  accounts: [], activeId: null, chatUtamaOpen: false,
  settings: { theme: 'dark', themeId: 'neo', language: 'id', pollSpeed: 'cepat',
    autoResleep: true, chatPrefix: true },
  profile: { name: '', avatar: '' }, version: '',
  chatUtama: { recipients: [], transcript: [] },
};
let editingId = null;
let deletingId = null;
let profileDraftAvatar = null; // null = unchanged, '' = removed, dataURL = new
let accountDraftAvatar = null; // same convention, for account modal
const cuPartials = new Map();  // accountId -> streaming reply text
const bcSessions = new Map();  // accountId -> [titles] scraped for broadcast
const cuPending = new Map();   // accountId -> { status, elapsed }
const cuSeenIds = new Set();   // id pesan yang sudah pernah tampil (animasi masuk sekali)

const PALETTE = [
  ['#7c5cff', '#3b82f6'], ['#f59e0b', '#ef4444'], ['#10b981', '#0ea5e9'],
  ['#ec4899', '#8b5cf6'], ['#f97316', '#eab308'], ['#06b6d4', '#6366f1'],
  ['#84cc16', '#14b8a6'], ['#e11d48', '#f59e0b'],
];
function colorFor(name) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [a, b] = PALETTE[h % PALETTE.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}
const initial = (name) => ((name || '').trim()[0] || '?').toUpperCase();
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const fmtTime = (ts) => new Date(ts).toLocaleTimeString('id-ID',
  { hour: '2-digit', minute: '2-digit' });

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => { el.classList.add('toast-out'); setTimeout(() => el.remove(), 220); }, 3200);
}


/* ---------- i18n (id default, en untuk label utama) ---------- */
const I18N = {
  id: {
    addAccount: 'Tambah Akun', settings: 'Pengaturan', settingsTitle: 'Pengaturan',
    chatUtama: 'Chat Utama', chatUtamaSub: 'Satu chat buat Muse pilihanmu',
    profileSub: 'Klik untuk ubah nama & foto',
    hint: '⌘N tambah akun · ⌘B broadcast · ⌘1–9 pindah akun',
    home: 'Beranda', reload: 'Muat Ulang', sleep: 'Tidurkan',
    emptyTitle: 'Semua akun Muse kamu, satu jendela.',
    addFirst: 'Tambah Akun Pertamaku',
    cuRecipients: 'Yang bisa membaca & membalas:', send: 'Kirim',
    cancel: 'Batal', save: 'Simpan', close: 'Tutup', sendBroadcast: 'Kirim Broadcast',
    choosePhoto: 'Pilih foto akun…', removePhoto: 'Hapus foto',
    appearance: 'Tampilan', theme: 'Tema', mode: 'Mode terang / gelap',
    modeSub: 'Berlaku untuk semua tema.', language: 'Bahasa',
    behavior: 'Perilaku', pollSpeed: 'Kecepatan cek balasan Chat Utama',
    pollFast: 'Cepat (0,5 detik) — balasan tampil nyaris seketika',
    pollNormal: 'Normal (0,7 detik)', pollEco: 'Hemat (1,5 detik)',
    autoResleep: 'Tidurkan lagi slot yang dibangunkan broadcast / Chat Utama (hemat RAM)',
    chatPrefix: 'Tandai pesan Chat Utama dengan awalan [Chat Utama HaeMuse]',
    about: 'Tentang',
    aboutDesc: 'Kelola banyak akun Muse dalam satu jendela — slot terisolasi, broadcast, dan Chat Utama.',
    madeBy: 'Dibuat oleh Muhafiz Khairi.',
    noAccounts: 'Belum ada akun', pickAccount: 'Pilih akun di sebelah kiri',
    slotActive: '● Slot aktif', profileYours: 'Profil kamu',
    searchPh: 'Cari akun…',
  },
  en: {
    addAccount: 'Add Account', settings: 'Settings', settingsTitle: 'Settings',
    chatUtama: 'Main Chat', chatUtamaSub: 'One chat for your chosen Claudes',
    profileSub: 'Click to change name & photo',
    hint: '⌘N add account · ⌘B broadcast · ⌘1–9 switch account',
    home: 'Home', reload: 'Reload', sleep: 'Sleep',
    emptyTitle: 'All your Muse accounts, one window.',
    addFirst: 'Add My First Account',
    cuRecipients: 'Who can read & reply:', send: 'Send',
    cancel: 'Cancel', save: 'Save', close: 'Close', sendBroadcast: 'Send Broadcast',
    choosePhoto: 'Choose account photo…', removePhoto: 'Remove photo',
    appearance: 'Appearance', theme: 'Theme', mode: 'Light / dark mode',
    modeSub: 'Applies to every theme.', language: 'Language',
    behavior: 'Behavior', pollSpeed: 'Main Chat reply check speed',
    pollFast: 'Fast (0.5s) — replies appear almost instantly',
    pollNormal: 'Normal (0.7s)', pollEco: 'Eco (1.5s)',
    autoResleep: 'Re-sleep slots woken by broadcast / Main Chat (saves RAM)',
    chatPrefix: 'Tag Main Chat messages with the [Chat Utama HaeMuse] prefix',
    about: 'About',
    aboutDesc: 'Manage many Muse accounts in one window — isolated slots, broadcast, and Main Chat.',
    madeBy: 'Made by Muhafiz Khairi.',
    noAccounts: 'No accounts yet', pickAccount: 'Pick an account on the left',
    slotActive: '● Slot active', profileYours: 'Your profile',
    searchPh: 'Search accounts…',
  },
};
const t = (key) => (I18N[state.settings.language] || I18N.id)[key] || I18N.id[key] || key;
let lastLang = '';
function applyI18n() {
  if (lastLang === state.settings.language) return;
  lastLang = state.settings.language;
  document.documentElement.lang = state.settings.language === 'en' ? 'en' : 'id';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  $('search').placeholder = t('searchPh');
}

/* ---------- theme ---------- */
const THEMES = [
  { id: 'neo', name: 'Neo Brutal', desc: 'Semi-3D, border tebal, bayangan keras',
    sw: ['#f6f1e7', '#2a9d8f', '#e9c46a', '#1d1d1f'] },
  { id: 'glass', name: 'Liquid Glass', desc: 'Kaca buram ala Apple, tembus cahaya & lembut',
    sw: ['#dbe7f5', 'rgba(255,255,255,0.55)', '#0a84ff', '#bf5af2'] },
  { id: 'clean', name: 'Klasik Bersih', desc: 'Tampilan v0.2 yang halus & modern',
    sw: ['#161a22', '#7c5cff', '#3b82f6', '#eef0f6'] },
  { id: 'pastel', name: 'Pastel Lembut', desc: 'Warna permen, sudut membulat',
    sw: ['#fdf3f7', '#f2a7c3', '#a7c7f2', '#5b4a68'] },
  { id: 'midnight', name: 'Tengah Malam', desc: 'Biru pekat, aksen cyan',
    sw: ['#0a0f24', '#22d3ee', '#818cf8', '#e0e7ff'] },
  { id: 'sunset', name: 'Senja', desc: 'Oranye hangat & ungu plum',
    sw: ['#fdf0e4', '#e76f51', '#9b5de5', '#3d2430'] },
];
/* ---------- ikon per tema (with icons, MIT — lihat icons.js) ---------- */
const iconSvg = (name) => {
  const set = (typeof HAE_ICONS !== 'undefined' &&
    (HAE_ICONS[state.settings.themeId] || HAE_ICONS.neo)) || {};
  return set[name] || '';
};
let lastIconTheme = '';
function applyIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    const svg = iconSvg(el.dataset.icon);
    if (svg && el._iconKey !== `${state.settings.themeId}:${el.dataset.icon}`) {
      el.innerHTML = svg;
      el._iconKey = `${state.settings.themeId}:${el.dataset.icon}`;
    }
  });
  lastIconTheme = state.settings.themeId;
}
let lastThemeKey = '';
function applyTheme() {
  const light = state.settings.theme === 'light';
  const key = `${state.settings.themeId || 'neo'}:${light ? 'light' : 'dark'}`;
  if (lastThemeKey && lastThemeKey !== key) {
    document.body.classList.add('theme-anim');
    setTimeout(() => document.body.classList.remove('theme-anim'), 450);
  }
  lastThemeKey = key;
  document.body.dataset.theme = light ? 'light' : 'dark';
  document.body.dataset.themeId = state.settings.themeId || 'neo';
  if (lastIconTheme !== state.settings.themeId) applyIcons();
  for (const id of ['btn-theme', 'btn-theme-settings']) {
    const el = $(id);
    if (!el) continue;
    el.classList.toggle('is-light', light);
    el.setAttribute('aria-checked', light ? 'true' : 'false');
    el.title = light ? 'Ganti ke mode gelap' : 'Ganti ke mode terang';
  }
}
async function toggleMode() {
  const next = state.settings.theme === 'light' ? 'dark' : 'light';
  state.settings.theme = next;
  applyTheme();
  await window.hae.setSettings({ theme: next });
}
$('btn-theme').addEventListener('click', toggleMode);
$('btn-theme-settings').addEventListener('click', toggleMode);

/* ---------- settings ---------- */
function renderSettings() {
  const s = state.settings;
  $('theme-grid').innerHTML = THEMES.map((th) => `
    <button class="theme-card ${s.themeId === th.id ? 'on' : ''}" data-theme-id="${th.id}"
      title="${th.name} — ${th.desc}">
      <span class="theme-preview" style="background:${th.sw[0]}">
        <span class="tp-side" style="background:${th.sw[1]}">
          <span class="tp-dot" style="background:${th.sw[2]}"></span>
          <span class="tp-line"></span><span class="tp-line short"></span>
        </span>
        <span class="tp-main">
          <span class="tp-bubble them" style="background:${th.sw[1]}"></span>
          <span class="tp-bubble me" style="background:${th.sw[2]}"></span>
          <span class="tp-btn" style="background:${th.sw[3]}"></span>
        </span>
        ${s.themeId === th.id ? `<span class="tp-check">${iconSvg('check')}</span>` : ''}
      </span>
      <span class="theme-card-name">${th.name}</span>
      <span class="theme-card-desc">${th.desc}</span>
    </button>`).join('');
  $('field-language').value = s.language;
  $('field-poll-speed').value = s.pollSpeed;
  $('field-auto-resleep').checked = !!s.autoResleep;
  $('field-chat-prefix').checked = !!s.chatPrefix;
  $('about-version').textContent = state.version ? `v${state.version}` : '';
}
$('btn-settings').addEventListener('click', () => {
  renderSettings();
  openModal('modal-settings');
});
$('btn-settings-close').addEventListener('click', () => closeModal('modal-settings'));
$('btn-settings-x').addEventListener('click', () => closeModal('modal-settings'));
$('theme-grid').addEventListener('click', async (e) => {
  const card = e.target.closest('[data-theme-id]');
  if (!card) return;
  state.settings.themeId = card.dataset.themeId;
  applyTheme();
  renderSettings();
  await window.hae.setSettings({ themeId: card.dataset.themeId });
});
$('field-language').addEventListener('change', async (e) => {
  state.settings.language = e.target.value;
  applyI18n();
  render();
  await window.hae.setSettings({ language: e.target.value });
});
$('field-poll-speed').addEventListener('change', (e) =>
  window.hae.setSettings({ pollSpeed: e.target.value }));
$('field-auto-resleep').addEventListener('change', (e) =>
  window.hae.setSettings({ autoResleep: e.target.checked }));
$('field-chat-prefix').addEventListener('change', (e) =>
  window.hae.setSettings({ chatPrefix: e.target.checked }));

/* ---------- profile ---------- */
function avatarHtml(name, avatar, cls = 'avatar', dotOn = null) {
  const dot = dotOn === null ? '' : `<span class="dot ${dotOn ? 'on' : ''}"></span>`;
  if (avatar) return `<span class="${cls} has-photo"><img src="${avatar}" alt="" />${dot}</span>`;
  return `<span class="${cls}" style="background:${colorFor(name || 'H')}">${initial(name || 'H')}${dot}</span>`;
}
let lastProfileSig = '';
function renderProfile() {
  const { name, avatar } = state.profile;
  const sig = `${state.settings.language}|${name}|${avatar.length}:${avatar.slice(0, 64)}`;
  if (sig === lastProfileSig) return;
  lastProfileSig = sig;
  $('profile-name').textContent = name || t('profileYours');
  const slot = $('profile-avatar');
  slot.outerHTML = avatarHtml(name, avatar, 'avatar profile-avatar')
    .replace('class="avatar', 'id="profile-avatar" class="avatar');
}
$('profile-card').addEventListener('click', () => {
  profileDraftAvatar = null;
  $('field-profile-name').value = state.profile.name || '';
  updateProfilePreview();
  openModal('modal-profile').then(() => $('field-profile-name').focus());
});
function updateProfilePreview() {
  const name = $('field-profile-name').value.trim() || state.profile.name || 'H';
  const avatar = profileDraftAvatar === null ? state.profile.avatar : profileDraftAvatar;
  $('profile-preview').outerHTML = avatarHtml(name, avatar, 'avatar profile-avatar-lg')
    .replace('class="avatar', 'id="profile-preview" class="avatar');
}
$('field-profile-name').addEventListener('input', updateProfilePreview);
$('btn-profile-remove-photo').addEventListener('click', () => {
  profileDraftAvatar = '';
  updateProfilePreview();
});
$('field-profile-file').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      // Downscale to 256x256 center-crop so the store stays small.
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      profileDraftAvatar = canvas.toDataURL('image/png');
      updateProfilePreview();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = '';
});
$('btn-profile-cancel').addEventListener('click', () => closeModal('modal-profile'));
$('btn-profile-save').addEventListener('click', async () => {
  const name = $('field-profile-name').value.trim();
  const avatar = profileDraftAvatar === null ? state.profile.avatar : profileDraftAvatar;
  await window.hae.setProfile({ name, avatar });
  toast('Profil disimpan');
  await closeModal('modal-profile');
});

/* ---------- rendering ---------- */
function statusText(a) {
  if (a.active) return 'Sedang dibuka';
  if (a.sending) return 'Dibangunkan untuk kirim…';
  if (a.loaded && a.ready) return 'Aktif di latar';
  if (a.loaded) return 'Memuat halaman…';
  return 'Tidur — klik untuk buka';
}

function render() {
  applyTheme();
  applyI18n();
  renderProfile();
  const q = $('search').value.trim().toLowerCase();
  const list = $('account-list');
  const accounts = state.accounts.filter((a) => a.name.toLowerCase().includes(q));

  $('brand-sub').textContent = state.accounts.length === 0
    ? t('noAccounts')
    : `${state.accounts.length} akun · ${state.accounts.filter((a) => a.loaded).length} slot aktif`;

  // Diff: daftar hanya dibangun ulang kalau isinya benar-benar berubah,
  // jadi pencet tombol apa pun tidak bikin sidebar berkedip / animasi ulang.
  const listSig = JSON.stringify([q, state.settings.themeId,
    accounts.map((a) => [a.id, a.name, a.avatar.length, a.avatar.slice(0, 48),
      a.active, a.loaded, a.ready, a.sending, a.proxy])]);
  if (listSig !== render._listSig) {
    render._listSig = listSig;
    if (accounts.length === 0) {
      list.innerHTML = `<div class="list-empty">${
        state.accounts.length === 0
          ? 'Belum ada akun.<br/>Klik <strong>Tambah Akun</strong> untuk mulai.'
          : 'Tidak ada akun yang cocok dengan pencarian.'
      }</div>`;
    } else {
      if (!render._seenIds) render._seenIds = new Set();
      list.innerHTML = accounts.map((a) => {
        const enter = render._seenIds.has(a.id) ? '' : ' enter';
        render._seenIds.add(a.id);
        return `
      <div class="account-item${enter} ${a.active ? 'active' : ''}" data-id="${a.id}">
        ${avatarHtml(a.name, a.avatar, 'avatar', a.loaded && a.ready)}
        <div class="account-meta">
          <div class="account-name">${esc(a.name)}</div>
          <div class="account-status">${statusText(a)}${a.proxy ? ' · proxy' : ''}</div>
        </div>
        <div class="account-actions">
          <button class="icon-btn" data-act="edit" title="Edit akun">${iconSvg('edit')}</button>
          <button class="icon-btn" data-act="delete" title="Hapus akun">${iconSvg('trash')}</button>
        </div>
      </div>`;
      }).join('');
    }
  }

  const inChatUtama = state.chatUtamaOpen;
  if (render._lastView !== undefined && render._lastView !== inChatUtama) {
    const panel = inChatUtama ? $('chat-utama') : $('empty-state');
    panel.classList.remove('panel-enter');
    void panel.offsetWidth; // restart animasi
    panel.classList.add('panel-enter');
  }
  render._lastView = inChatUtama;
  $('nav-chat-utama').classList.toggle('active', inChatUtama);
  $('chat-utama').classList.toggle('hidden', !inChatUtama);

  const active = state.accounts.find((a) => a.id === state.activeId);
  $('active-name').textContent = inChatUtama
    ? t('chatUtama')
    : (active ? active.name : t('pickAccount'));
  $('active-icon').classList.toggle('hidden', !inChatUtama);
  const pill = $('active-status');
  if (!inChatUtama && active) {
    pill.textContent = t('slotActive');
    pill.classList.remove('hidden');
  } else {
    pill.classList.add('hidden');
  }
  $('empty-state').classList.toggle('hidden', !!active || inChatUtama);
  for (const id of ['btn-home', 'btn-reload', 'btn-sleep']) {
    $(id).disabled = !active || inChatUtama;
  }

  renderChatUtama();
}

/* ---------- modals (hide slot webview while open) ---------- */
async function openModal(id) {
  const el = $(id);
  await window.hae.setOverlay(true); // sembunyikan slot dulu biar modal kelihatan
  el.classList.remove('hidden', 'closing');
  el.classList.add('open');
}
async function closeModal(id) {
  const el = $(id);
  if (el.classList.contains('hidden')) return;
  el.classList.add('closing');
  el.classList.remove('open');
  await new Promise((r) => setTimeout(r, 190));
  el.classList.add('hidden');
  el.classList.remove('closing');
  await window.hae.setOverlay(false);
}
// Klik area kosong di luar panel = tutup (penting buat Pengaturan di jendela kecil).
document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) closeModal(backdrop.id);
  });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = [...document.querySelectorAll('.modal-backdrop:not(.hidden)')].pop();
  if (open) closeModal(open.id);
});

/* ---------- account actions ---------- */
async function activate(id) {
  await window.hae.activateAccount(id);
}

$('account-list').addEventListener('click', async (e) => {
  const item = e.target.closest('.account-item');
  if (!item) return;
  const id = item.dataset.id;
  const actBtn = e.target.closest('[data-act]');
  if (actBtn) {
    e.stopPropagation();
    const account = state.accounts.find((a) => a.id === id);
    if (actBtn.dataset.act === 'edit') openAccountModal(account);
    if (actBtn.dataset.act === 'delete') openDeleteModal(account);
    return;
  }
  await activate(id);
});

$('search').addEventListener('input', render);

function updateAccountPreview() {
  const account = state.accounts.find((a) => a.id === editingId);
  const name = $('field-name').value.trim() || (account && account.name) || '?';
  const avatar = accountDraftAvatar === null
    ? (account ? account.avatar : '') : accountDraftAvatar;
  $('account-preview').outerHTML = avatarHtml(name, avatar, 'avatar profile-avatar-lg')
    .replace('class="avatar', 'id="account-preview" class="avatar');
}
function openAccountModal(account) {
  editingId = account ? account.id : null;
  accountDraftAvatar = null;
  $('modal-account-title').textContent = account ? 'Edit Akun' : 'Tambah Akun';
  $('field-name').value = account ? account.name : '';
  $('field-proxy').value = account ? account.proxy : '';
  updateAccountPreview();
  openModal('modal-account').then(() => $('field-name').focus());
}
$('field-name').addEventListener('input', updateAccountPreview);
$('btn-account-remove-photo').addEventListener('click', () => {
  accountDraftAvatar = '';
  updateAccountPreview();
});
$('field-account-file').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      const scale = Math.max(size / img.width, size / img.height);
      const w = img.width * scale, h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      accountDraftAvatar = canvas.toDataURL('image/png');
      updateAccountPreview();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = '';
});
$('btn-add').addEventListener('click', () => openAccountModal(null));
$('btn-add-empty').addEventListener('click', () => openAccountModal(null));
$('btn-account-cancel').addEventListener('click', () => closeModal('modal-account'));
$('btn-account-save').addEventListener('click', saveAccount);
$('field-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveAccount(); });

async function saveAccount() {
  const name = $('field-name').value.trim();
  const proxy = $('field-proxy').value.trim();
  if (!name) { toast('Kasih nama dulu ya'); $('field-name').focus(); return; }
  const existing = state.accounts.find((a) => a.id === editingId);
  const avatar = accountDraftAvatar === null
    ? (existing ? existing.avatar : '') : accountDraftAvatar;
  if (editingId) {
    await window.hae.updateAccount(editingId, name, proxy, avatar);
    toast(`Akun “${name}” diperbarui`);
    await closeModal('modal-account');
  } else {
    const account = await window.hae.addAccount(name, proxy, avatar);
    toast(`Akun “${name}” ditambahkan — sekarang login ya`);
    await closeModal('modal-account');
    await activate(account.id);
  }
}

function openDeleteModal(account) {
  deletingId = account.id;
  $('delete-lead').textContent =
    `Akun “${account.name}” akan dihapus dari daftar. Akun Muse-nya sendiri tidak terpengaruh.`;
  $('field-clear-session').checked = true;
  openModal('modal-delete');
}
$('btn-delete-cancel').addEventListener('click', () => closeModal('modal-delete'));
$('btn-delete-confirm').addEventListener('click', async () => {
  await window.hae.removeAccount(deletingId, $('field-clear-session').checked);
  toast('Akun dihapus');
  await closeModal('modal-delete');
});

/* ---------- topbar ---------- */
$('btn-home').addEventListener('click', () => state.activeId && window.hae.homeAccount(state.activeId));
$('btn-reload').addEventListener('click', () => state.activeId && window.hae.reloadAccount(state.activeId));
$('btn-sleep').addEventListener('click', async () => {
  if (!state.activeId) return;
  await window.hae.unloadAccount(state.activeId);
  toast('Slot ditidurkan — login tetap tersimpan');
});

/* ---------- broadcast ---------- */
function bcSessionOptions(a) {
  const titles = bcSessions.get(a.id) || [];
  const opts = [
    '<option value="active">Sesi terakhir / aktif</option>',
    '<option value="new">Sesi baru</option>',
    ...titles.map((t) => `<option value="title:${esc(t)}">↳ ${esc(t)}</option>`),
  ];
  return opts.join('');
}
function renderBcList() {
  $('bc-list').innerHTML = state.accounts.map((a) => `
    <div class="bc-item" data-id="${a.id}">
      <label class="bc-check-wrap">
        <input type="checkbox" class="bc-check" value="${a.id}" checked />
        ${avatarHtml(a.name, a.avatar)}
        <span class="bc-name">${esc(a.name)}</span>
      </label>
      <select class="bc-session" data-id="${a.id}" title="Sesi tujuan di akun ini">
        ${bcSessionOptions(a)}
      </select>
      <button class="icon-btn bc-load-sessions" data-id="${a.id}"
        title="Muat daftar sesi terakhir akun ini">${iconSvg('reload')}</button>
      <span class="bc-state">${a.loaded && a.ready ? 'aktif' : a.loaded ? 'memuat' : 'tidur'}</span>
    </div>`).join('');
}
function openBroadcast() {
  if (state.accounts.length === 0) { toast('Tambah akun dulu sebelum broadcast'); return; }
  renderBcList();
  $('bc-results').classList.add('hidden');
  $('bc-results').innerHTML = '';
  openModal('modal-broadcast').then(() => $('field-broadcast-msg').focus());
  // Best effort: fetch session titles for already-loaded slots in background.
  for (const a of state.accounts) {
    if (a.loaded && !bcSessions.has(a.id)) loadBcSessions(a.id, true);
  }
}
async function loadBcSessions(id, silent = false) {
  const account = state.accounts.find((a) => a.id === id);
  const r = await window.hae.listSessions(id);
  if (r.ok && r.titles.length) {
    bcSessions.set(id, r.titles);
    const sel = document.querySelector(`.bc-session[data-id="${id}"]`);
    if (sel && account) {
      const prev = sel.value;
      sel.innerHTML = bcSessionOptions(account);
      sel.value = [...sel.options].some((o) => o.value === prev) ? prev : 'active';
    }
    if (!silent) toast(`Sesi ${account ? account.name : ''} dimuat: ${r.titles.length} sesi`);
  } else if (!silent) {
    toast(r.hint || 'Daftar sesi tidak terbaca');
  }
}
$('bc-list').addEventListener('click', (e) => {
  const btn = e.target.closest('.bc-load-sessions');
  if (btn) { btn.disabled = true; loadBcSessions(btn.dataset.id).finally(() => { btn.disabled = false; }); }
});
$('btn-broadcast').addEventListener('click', openBroadcast);
$('btn-bc-cancel').addEventListener('click', () => closeModal('modal-broadcast'));
$('btn-bc-erase').addEventListener('click', () => {
  $('field-broadcast-msg').value = '';
  $('field-broadcast-msg').focus();
});
$('btn-bc-all').addEventListener('click', () =>
  document.querySelectorAll('.bc-check').forEach((c) => { c.checked = true; }));
$('btn-bc-none').addEventListener('click', () =>
  document.querySelectorAll('.bc-check').forEach((c) => { c.checked = false; }));

window.hae.onBroadcastProgress((p) => {
  const account = state.accounts.find((a) => a.id === p.id);
  const name = account ? account.name : p.id;
  const box = $('bc-results');
  box.classList.remove('hidden');
  let row = box.querySelector(`[data-result="${p.id}"]`);
  if (!row) {
    row = document.createElement('div');
    row.dataset.result = p.id;
    box.appendChild(row);
  }
  if (p.status === 'proses') {
    row.className = 'bc-result proses';
    const stageText = { memuat: 'memuat slot…', 'memilih-sesi': 'memilih sesi…',
      mengirim: 'mengirim…' }[p.stage] || 'mengirim…';
    row.innerHTML = `<span class="bc-result-icon spin">${iconSvg('reload')}</span>${esc(name)} — ${stageText}`;
  } else if (p.status === 'ok') {
    row.className = 'bc-result ok';
    row.innerHTML = `<span class="bc-result-icon">${iconSvg('check')}</span>${esc(name)} — terkirim${p.session === 'sesi-baru' ? ' (sesi baru)' : p.session === 'sesi-dipilih' ? ' (sesi pilihan)' : ''}`;
  } else {
    row.className = 'bc-result fail';
    row.innerHTML = `<span class="bc-result-icon">${iconSvg('close')}</span>${esc(name)} — gagal${p.hint ? `: ${esc(p.hint)}` : ''}`;
  }
});

$('btn-bc-send').addEventListener('click', async () => {
  const message = $('field-broadcast-msg').value.trim();
  const targets = [...document.querySelectorAll('.bc-check:checked')].map((c) => {
    const sel = document.querySelector(`.bc-session[data-id="${c.value}"]`);
    const v = sel ? sel.value : 'active';
    const session = v === 'active' || v === 'new' ? v : { title: v.slice('title:'.length) };
    return { id: c.value, session };
  });
  if (!message) { toast('Isi pesannya dulu ya'); return; }
  if (targets.length === 0) { toast('Centang minimal satu akun'); return; }
  const btn = $('btn-bc-send');
  btn.disabled = true;
  $('btn-bc-send-label').textContent = 'Mengirim…';
  $('bc-results').innerHTML = '';
  try {
    const results = await window.hae.broadcast(targets, message);
    const ok = results.filter((r) => r.ok).length;
    toast(`Broadcast selesai: ${ok}/${results.length} terkirim`);
    // Message text intentionally stays; use Hapus to clear it.
  } finally {
    btn.disabled = false;
    $('btn-bc-send-label').textContent = t('sendBroadcast');
  }
});

/* ---------- Chat Utama ---------- */
$('nav-chat-utama').addEventListener('click', async () => {
  if (state.accounts.length === 0) { toast('Tambah akun dulu ya'); return; }
  await window.hae.setView('chat-utama');
  $('cu-input').focus();
});

function renderChatUtama() {
  if (!state.chatUtamaOpen) { renderChatUtama._sig = ''; return; }
  const recipients = new Set(state.chatUtama.recipients);
  const recipSig = JSON.stringify([state.settings.themeId,
    state.accounts.map((a) => [a.id, a.name, a.avatar.length]),
    [...recipients].sort()]);
  if (recipSig !== renderChatUtama._recipSig) {
    renderChatUtama._recipSig = recipSig;
    $('cu-recipients').innerHTML = state.accounts.map((a) => `
    <label class="cu-chip ${recipients.has(a.id) ? 'on' : ''}">
      <input type="checkbox" class="cu-recipient" value="${a.id}" ${recipients.has(a.id) ? 'checked' : ''} />
      ${avatarHtml(a.name, a.avatar)}
      ${esc(a.name)}
      ${recipients.has(a.id) ? `<span class="cu-chip-check">${iconSvg('check')}</span>` : ''}
    </label>`).join('') || '<span class="cu-none">Belum ada akun</span>';
  }
  // Transkrip hanya dibangun ulang kalau ada perubahan nyata (pesan baru /
  // parsial / status), bukan tiap render() dari pushState.
  const sig = JSON.stringify([
    state.settings.themeId, state.profile.name,
    state.accounts.map((a) => [a.id, a.avatar.length]),
    state.chatUtama.transcript.map((m) => m.id),
    [...cuPartials.entries()], [...cuPending.entries()],
  ]);
  if (sig === renderChatUtama._sig) return;
  renderChatUtama._sig = sig;

  const box = $('cu-transcript');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 160;
  if (state.chatUtama.transcript.length === 0) {
    box.innerHTML = `<div class="cu-empty">
      <div class="cu-empty-icon">${iconSvg('chat')}</div>
      <p><strong>Chat Utama</strong> — tulis sekali, Muse yang kamu centang di atas yang membaca dan membalas di sini.</p>
      <p class="cu-empty-note">Pesanmu dikirim ke sesi aktif tiap akun terpilih. Balasan diambil otomatis dari halaman Muse-nya (bisa makan waktu sampai beberapa menit).</p>
    </div>`;
  } else {
    const lastMeIdx = state.chatUtama.transcript.map((m) => m.from).lastIndexOf('me');
    const anySending = [...cuPending.values()].some((v) => v.status === 'mengirim');
    box.innerHTML = state.chatUtama.transcript.map((m, idx) => {
      const isNew = m.id && !cuSeenIds.has(m.id);
      if (m.id) cuSeenIds.add(m.id);
      const enter = isNew ? ' cu-enter' : '';
      if (m.from === 'me') {
        const sending = idx === lastMeIdx && anySending;
        return `<div class="cu-msg me${enter}${sending ? ' is-sending' : ''}">
          <div class="cu-bubble">${esc(m.text).replace(/\n/g, '<br/>')}</div>
          <div class="cu-meta">${esc(m.name)} · ${fmtTime(m.ts)}${m.to && m.to.length ? ` · ke ${esc(m.to.join(', '))}` : ''}${sending
            ? ` · <span class="send-state"><span class="send-plane-inline">${iconSvg('send')}</span> mengirim…</span>` : ''}</div>
        </div>`;
      }
      const account = state.accounts.find((a) => a.id === m.from);
      return `<div class="cu-msg them ${m.system ? 'system' : ''}${enter}">
        ${avatarHtml(m.name, account ? account.avatar : '')}
        <div class="cu-them-body">
          <div class="cu-name">${esc(m.name)} <span class="cu-time">${fmtTime(m.ts)}</span></div>
          <div class="cu-bubble">${esc(m.text).replace(/\n/g, '<br/>')}</div>
        </div>
      </div>`;
    }).join('');
  }
  const typingDots = '<span class="typing-dots"><i></i><i></i><i></i></span>';
  for (const [id, partial] of cuPartials) {
    const a = state.accounts.find((x) => x.id === id);
    if (!a || !partial) continue;
    const div = document.createElement('div');
    div.className = 'cu-msg them cu-partial';
    div.innerHTML = `${avatarHtml(a.name, a.avatar)}
      <div class="cu-them-body">
        <div class="cu-name">${esc(a.name)} <span class="cu-time">sedang mengetik…</span></div>
        <div class="cu-bubble">${esc(partial).replace(/\n/g, '<br/>')}${typingDots}</div>
      </div>`;
    box.appendChild(div);
  }
  // Bubble "sedang mengetik" per Muse yang masih ditunggu (belum ada teks parsial).
  for (const [id, pend] of cuPending) {
    const status = pend.status;
    if (cuPartials.has(id)) continue;
    const a = state.accounts.find((x) => x.id === id);
    if (!a) continue;
    const label = (status === 'mengirim' ? 'mengirim pesan…' : 'sedang mengetik…')
      + (pend.elapsed ? ` ${pend.elapsed} dtk` : '');
    const div = document.createElement('div');
    div.className = 'cu-msg them cu-typing';
    div.innerHTML = `${avatarHtml(a.name, a.avatar)}
      <div class="cu-them-body">
        <div class="cu-name">${esc(a.name)} <span class="cu-time">${label}</span></div>
        <div class="cu-bubble cu-typing-bubble">${typingDots}</div>
      </div>`;
    box.appendChild(div);
  }
  if (nearBottom || cuPartials.size || cuPending.size) box.scrollTop = box.scrollHeight;

  const statusBox = $('cu-status');
  if (cuPending.size === 0) {
    statusBox.classList.add('hidden');
    statusBox.textContent = '';
  } else {
    statusBox.classList.remove('hidden');
    statusBox.textContent = [...cuPending.entries()].map(([id, pend]) => {
      const a = state.accounts.find((x) => x.id === id);
      const secs = pend.elapsed ? ` (${pend.elapsed} dtk)` : '';
      return `${a ? a.name : id}: ${CU_STATUS_TEXT[pend.status] || pend.status}${secs}`;
    }).join(' · ');
  }
}

$('cu-recipients').addEventListener('change', async () => {
  const ids = [...document.querySelectorAll('.cu-recipient:checked')].map((c) => c.value);
  await window.hae.chatUtamaRecipients(ids);
});

const CU_STATUS_TEXT = {
  mengirim: 'mengirim…', menunggu: 'menunggu balasan…', menulis: 'sedang menulis…',
};
window.hae.onChatUtamaProgress((p) => {
  if (CU_STATUS_TEXT[p.status]) cuPending.set(p.id, { status: p.status, elapsed: p.elapsed || 0 });
  else cuPending.delete(p.id);
  if (p.partial) cuPartials.set(p.id, p.partial);
  if (['selesai', 'gagal', 'tidak-terbaca'].includes(p.status)) cuPartials.delete(p.id);
  renderChatUtama();
});

async function sendChatUtama() {
  const message = $('cu-input').value.trim();
  const ids = [...document.querySelectorAll('.cu-recipient:checked')].map((c) => c.value);
  if (!message) { toast('Tulis pesannya dulu ya'); return; }
  if (ids.length === 0) { toast('Centang minimal satu Muse yang boleh membaca'); return; }
  $('cu-input').value = '';
  const sendBtn = $('btn-cu-send');
  sendBtn.classList.remove('launch');
  void sendBtn.offsetWidth;
  sendBtn.classList.add('launch');
  setTimeout(() => sendBtn.classList.remove('launch'), 650);
  for (const id of ids) cuPending.set(id, { status: 'mengirim', elapsed: 0 });
  renderChatUtama();
  await window.hae.chatUtamaSend(ids, message);
}
$('btn-cu-send').addEventListener('click', sendChatUtama);
$('cu-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatUtama(); }
});
$('btn-cu-erase').addEventListener('click', () => {
  $('cu-input').value = '';
  $('cu-input').focus();
});
$('btn-cu-clear').addEventListener('click', async () => {
  await window.hae.chatUtamaClear();
  toast('Riwayat Chat Utama dibersihkan');
});

/* ---------- keyboard shortcuts ---------- */
document.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod) return;
  const key = e.key.toLowerCase();
  if (key === 'n') { e.preventDefault(); openAccountModal(null); }
  else if (key === 'b') { e.preventDefault(); openBroadcast(); }
  else if (/^[1-9]$/.test(key)) {
    const account = state.accounts[Number(key) - 1];
    if (account) { e.preventDefault(); activate(account.id); }
  }
});

/* ---------- init ---------- */
window.hae.onState((s) => { state = s; render(); });
window.hae.getState().then((s) => { state = s; render(); });
