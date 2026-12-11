'use strict';
/* HaeMuse — renderer (UI only; slots live in the main process). */

const $ = (id) => document.getElementById(id);
let state = { accounts: [], activeId: null };
let editingId = null;   // account being edited in modal, null = adding
let deletingId = null;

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
const initial = (name) => (name.trim()[0] || '?').toUpperCase();
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('toasts').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/* ---------- rendering ---------- */
function statusText(a) {
  if (a.active) return 'Sedang dibuka';
  if (a.loaded) return 'Aktif di latar';
  return 'Tidur — klik untuk buka';
}

function render() {
  const q = $('search').value.trim().toLowerCase();
  const list = $('account-list');
  const accounts = state.accounts.filter((a) => a.name.toLowerCase().includes(q));

  $('brand-sub').textContent = state.accounts.length === 0
    ? 'Belum ada akun'
    : `${state.accounts.length} akun · ${state.accounts.filter((a) => a.loaded).length} slot aktif`;

  if (accounts.length === 0) {
    list.innerHTML = `<div class="list-empty">${
      state.accounts.length === 0
        ? 'Belum ada akun.<br/>Klik <strong>＋ Tambah Akun</strong> untuk mulai.'
        : 'Tidak ada akun yang cocok dengan pencarian.'
    }</div>`;
  } else {
    list.innerHTML = accounts.map((a) => `
      <div class="account-item ${a.active ? 'active' : ''}" data-id="${a.id}">
        <div class="avatar" style="background:${colorFor(a.name)}">${initial(a.name)}
          <span class="dot ${a.loaded ? 'on' : ''}"></span>
        </div>
        <div class="account-meta">
          <div class="account-name">${esc(a.name)}</div>
          <div class="account-status">${statusText(a)}${a.proxy ? ' · proxy' : ''}</div>
        </div>
        <div class="account-actions">
          <button class="icon-btn" data-act="edit" title="Edit akun">✎</button>
          <button class="icon-btn" data-act="delete" title="Hapus akun">🗑</button>
        </div>
      </div>`).join('');
  }

  const active = state.accounts.find((a) => a.id === state.activeId);
  $('active-name').textContent = active ? active.name : 'Pilih akun di sebelah kiri';
  const pill = $('active-status');
  if (active) {
    pill.textContent = '● Slot aktif';
    pill.classList.remove('hidden');
  } else {
    pill.classList.add('hidden');
  }
  $('empty-state').classList.toggle('hidden', !!active);
  for (const id of ['btn-home', 'btn-reload', 'btn-sleep']) $(id).disabled = !active;
}

/* ---------- modals (hide slot webview while open) ---------- */
async function openModal(id) {
  $(id).classList.remove('hidden');
  await window.hae.setOverlay(true);
}
async function closeModal(id) {
  $(id).classList.add('hidden');
  await window.hae.setOverlay(false);
}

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

function openAccountModal(account) {
  editingId = account ? account.id : null;
  $('modal-account-title').textContent = account ? 'Edit Akun' : 'Tambah Akun';
  $('field-name').value = account ? account.name : '';
  $('field-proxy').value = account ? account.proxy : '';
  openModal('modal-account').then(() => $('field-name').focus());
}
$('btn-add').addEventListener('click', () => openAccountModal(null));
$('btn-add-empty').addEventListener('click', () => openAccountModal(null));
$('btn-account-cancel').addEventListener('click', () => closeModal('modal-account'));
$('btn-account-save').addEventListener('click', saveAccount);
$('field-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveAccount(); });

async function saveAccount() {
  const name = $('field-name').value.trim();
  const proxy = $('field-proxy').value.trim();
  if (!name) { toast('Kasih nama dulu ya'); $('field-name').focus(); return; }
  if (editingId) {
    await window.hae.updateAccount(editingId, name, proxy);
    toast(`Akun “${name}” diperbarui`);
    await closeModal('modal-account');
  } else {
    const account = await window.hae.addAccount(name, proxy);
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
function openBroadcast() {
  if (state.accounts.length === 0) { toast('Tambah akun dulu sebelum broadcast'); return; }
  $('bc-list').innerHTML = state.accounts.map((a) => `
    <label class="bc-item">
      <input type="checkbox" class="bc-check" value="${a.id}" checked />
      <span class="avatar" style="background:${colorFor(a.name)}">${initial(a.name)}</span>
      <span>${esc(a.name)}</span>
      <span class="bc-state">${a.loaded ? 'aktif' : 'tidur'}</span>
    </label>`).join('');
  $('bc-results').classList.add('hidden');
  $('bc-results').innerHTML = '';
  openModal('modal-broadcast').then(() => $('field-broadcast-msg').focus());
}
$('btn-broadcast').addEventListener('click', openBroadcast);
$('btn-bc-cancel').addEventListener('click', () => closeModal('modal-broadcast'));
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
    row.textContent = `⏳ ${name} — mengirim…`;
  } else if (p.status === 'ok') {
    row.className = 'bc-result ok';
    row.textContent = `✓ ${name} — terkirim`;
  } else {
    row.className = 'bc-result fail';
    row.textContent = `✗ ${name} — gagal${p.hint ? `: ${p.hint}` : ''}`;
  }
});

$('btn-bc-send').addEventListener('click', async () => {
  const message = $('field-broadcast-msg').value.trim();
  const ids = [...document.querySelectorAll('.bc-check:checked')].map((c) => c.value);
  if (!message) { toast('Isi pesannya dulu ya'); return; }
  if (ids.length === 0) { toast('Centang minimal satu akun'); return; }
  const btn = $('btn-bc-send');
  btn.disabled = true;
  btn.textContent = 'Mengirim…';
  $('bc-results').innerHTML = '';
  try {
    const results = await window.hae.broadcast(ids, message);
    const ok = results.filter((r) => r.ok).length;
    toast(`Broadcast selesai: ${ok}/${results.length} terkirim`);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Kirim Broadcast';
  }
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
