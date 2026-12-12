'use strict';
/*
 * Logika deteksi balasan Chat Utama (dipakai main.js, diuji scripts/test-reply.js).
 *
 * Kenapa v0.3.1 bisa nyangkut >2 menit padahal balasan sudah ada:
 *  1. Blok kontainer yang isinya gema pesan user + balasan sekaligus
 *     langsung dibuang karena mengandung "[Chat Utama HaeMuse]".
 *  2. Deteksi cuma mengandalkan multiset teks persis vs baseline —
 *     kalau klasifikasi role meleset / blok berubah bentuk, kandidat
 *     tidak pernah ketemu dan tidak ada jalur cadangan.
 *  3. Timeout 180 dtk, jadi "menunggu" terasa menggantung selamanya.
 *
 * Sekarang tiga jalur, berurutan:
 *  a. Posisi: blok-blok SETELAH gema pesan kita di urutan DOM = balasan.
 *  b. Multiset baseline (jalur lama) kalau gema tidak ketemu.
 *  c. Ekor teks <main>: ambil teks setelah kemunculan terakhir pesan kita.
 * Gema user tetap disaring di semua jalur.
 */

const norm = (x) => String(x || '').replace(/\s+/g, ' ').trim();
const textOf = (b) => norm(typeof b === 'string' ? b : b && b.t);
const roleOf = (b) => (typeof b === 'object' && b && b.role) || 'unknown';

// Elemen UI halaman yang bukan isi balasan.
const CHROME_RE = /^(salin|copy|suka|tidak suka|like|dislike|regenerate|buat ulang|kirim|send|lampirkan|attach|suara|voice|berhenti|stop|hentikan|bagikan|share|edit|hapus|delete|laporkan|report|selengkapnya|lihat selengkapnya|show more|tampilkan lebih banyak)$/i;

function stripLabel(t) {
  return norm(t.replace(/^(anda|you|kamu|muse|assistant|asisten)\s*:\s*/i, ''));
}

function sentParts(sentText) {
  const sentNorm = norm(sentText);
  const core = norm(sentNorm.replace(/^\[Chat Utama HaeMuse\]\s*/i, ''));
  return { sentNorm, core };
}

/** Apakah blok ini gema pesan user sendiri? */
function isEcho(block, sentText) {
  const { sentNorm, core } = sentParts(sentText);
  const t = textOf(block);
  if (!t) return false;
  if (roleOf(block) === 'user') return true;
  if (/^(anda|you|kamu)\s*:/i.test(t)) return true;
  const stripped = stripLabel(t);
  if (stripped === sentNorm || stripped === core) return true;
  // Blok berlabel user yang isinya persis pesan kita (+prefix).
  if (core && stripped.includes(core) && stripped.length <= core.length + 40 &&
      /\[Chat Utama HaeMuse\]/.test(t)) return true;
  return false;
}

/**
 * Kalau blok kontainer memuat pesan kita DAN teks sesudahnya (balasan),
 * ambil bagian sesudah pesan kita. Null kalau tidak ada sisa berarti.
 */
function extractAfterEcho(t, sentText) {
  const { sentNorm, core } = sentParts(sentText);
  for (const needle of [sentNorm, core]) {
    if (!needle) continue;
    const idx = t.lastIndexOf(needle);
    if (idx === -1) continue;
    const rest = stripLabel(t.slice(idx + needle.length).replace(/^[\s:·-]+/, ''));
    if (rest.length >= 2 && !CHROME_RE.test(rest)) return rest;
  }
  return null;
}

/** Bersihkan satu kandidat: buang label, chrome, dan sisa gema. */
function cleanCandidate(raw, sentText) {
  let t = stripLabel(norm(raw));
  if (t.length < 2) return null;
  if (/^(anda|you|kamu)\s*:/i.test(t)) return null;
  if (t.includes('[Chat Utama HaeMuse]')) {
    // Kontainer: jangan buang seluruhnya — ambil teks setelah gema.
    t = extractAfterEcho(t, sentText);
    if (!t) return null;
  }
  const { sentNorm, core } = sentParts(sentText);
  if (t === sentNorm || t === core) return null;
  if (CHROME_RE.test(t)) return null;
  return t;
}

/** Gabung kandidat multi-paragraf, buang duplikat & yang terkandung di lain. */
function joinCandidates(list) {
  const uniq = [];
  for (const c of list) {
    if (!c) continue;
    if (uniq.some((u) => u === c || u.includes(c))) continue;
    // Kandidat baru yang memuat kandidat lama = versi lebih lengkap.
    for (let i = uniq.length - 1; i >= 0; i--) {
      if (c.includes(uniq[i])) uniq.splice(i, 1);
    }
    uniq.push(c);
  }
  if (!uniq.length) return null;
  // Kalau satu kandidat sudah memuat semuanya, pakai itu saja.
  const longest = uniq.reduce((a, b) => (b.length > a.length ? b : a));
  if (uniq.every((u) => longest.includes(u))) return longest;
  return uniq.join('\n\n');
}

function countEchoes(blocks, sentText) {
  return (blocks || []).filter((b) => isEcho(b, sentText)).length;
}

/**
 * Ambil balasan dari snapshot halaman.
 * snapshot: { blocks: [{t, role}], tail: string, generating: bool }
 * baseline: snapshot sebelum kirim (atau array blok lama), boleh null.
 */
function pickReply(snapshot, baseline, sentText) {
  if (!snapshot || !Array.isArray(snapshot.blocks)) return null;
  const blocks = snapshot.blocks;
  const baseBlocks = Array.isArray(baseline) ? baseline
    : (baseline && Array.isArray(baseline.blocks) ? baseline.blocks : []);
  const baseTail = baseline && typeof baseline.tail === 'string' ? baseline.tail : '';

  // --- Jalur A: posisi setelah gema pesan kita ---
  let echoIdx = -1;
  blocks.forEach((b, i) => { if (isEcho(b, sentText)) echoIdx = i; });
  const echoIsNew = echoIdx !== -1 &&
    countEchoes(blocks, sentText) > countEchoes(baseBlocks, sentText);
  if (echoIdx !== -1 && (echoIsNew || !baseBlocks.length)) {
    const after = [];
    for (let i = echoIdx + 1; i < blocks.length; i++) {
      if (isEcho(blocks[i], sentText)) continue;
      const c = cleanCandidate(textOf(blocks[i]), sentText);
      if (c) after.push(c);
    }
    const joined = joinCandidates(after);
    if (joined) return joined;
    // Blok setelah gema belum ada — mungkin balasan masih di dalam
    // blok kontainer yang sama dengan gema.
    const inContainer = extractAfterEcho(textOf(blocks[echoIdx]), sentText);
    if (inContainer) return inContainer;
  }

  // --- Jalur B: multiset baseline (perilaku lama, sebagai cadangan) ---
  const baselineCount = new Map();
  for (const b of baseBlocks) {
    const t = textOf(b);
    if (t) baselineCount.set(t, (baselineCount.get(t) || 0) + 1);
  }
  const seenCount = new Map();
  const fresh = [];
  for (const b of blocks) {
    const t = textOf(b);
    if (t.length < 2) continue;
    seenCount.set(t, (seenCount.get(t) || 0) + 1);
    if (seenCount.get(t) <= (baselineCount.get(t) || 0)) continue;
    if (isEcho(b, sentText)) {
      const rest = extractAfterEcho(t, sentText);
      if (rest) fresh.push(rest);
      continue;
    }
    const c = cleanCandidate(t, sentText);
    if (c) fresh.push(c);
  }
  const joinedFresh = joinCandidates(fresh);
  if (joinedFresh) return joinedFresh;

  // --- Jalur C: ekor teks <main> setelah pesan kita ---
  const tail = norm(snapshot.tail || '');
  if (tail && tail !== norm(baseTail)) {
    const rest = extractAfterEcho(tail, sentText);
    if (rest) {
      // Potong chrome komposer/saran yang mungkin ikut di ekor.
      const cut = rest.split(/\s+(Kirim pesan|Tulis pesan|Message Muse|Ask anything|Lampirkan|Attach)\b/i)[0];
      const c = cleanCandidate(cut, sentText);
      if (c) return c;
    }
  }
  return null;
}

/**
 * Keputusan selesai polling. Selesai kalau teks tidak berubah selama
 * jendela pendek, atau batas keras tercapai — tidak pernah menggantung.
 */
function decideCompletion({ candidate, lastChangeAt, now, generating, deadline }) {
  if (now >= deadline) return { done: true, timedOut: true };
  if (!candidate || !lastChangeAt) return { done: false };
  const stableMs = now - lastChangeAt;
  if (!generating && stableMs >= 1600) return { done: true, timedOut: false };
  if (stableMs >= 2400) return { done: true, timedOut: false };
  return { done: false };
}

module.exports = { pickReply, decideCompletion, isEcho, extractAfterEcho, norm };
