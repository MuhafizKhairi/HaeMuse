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
 * Perbaikan v0.3.3+:
 *  - Tolak blok dari area non-chat (sidebar/nav/daftar sesi/header/komposer).
 *  - Deteksi pola daftar sesi/riwayat (baris judul pendek berurutan + label
 *    tanggal/grup waktu), baik satu blok multi-baris maupun urutan beberapa blok.
 *  - Batas panjang wajar per balasan (MAX_REPLY_CHARS = 20000) dengan catatan.
 *
 * Perbaikan v0.4.2-hotfix (bug 2, 12 Des 2026 22:55 WIB):
 *  Slot Ceo menampilkan dump riwayat/summary panjang ("Muse sedang bekerja
 *  16 tugas terjadwal ... 22.45 ... 22.19 ...") sebagai balasan, sementara
 *  Axiom menampilkan balasan asli yang pendek. Akar masalah: percakapan
 *  Ceo (Muse #1) berisi pesan summary/riwayat kerja yang panjang; dump itu
 *  bocor lewat empat celah sekaligus — (a) dikira gema karena memuat marker
 *  "[Chat Utama HaeMuse]" + sapaan user, lalu ekornya diambil sebagai
 *  balasan; (b) jalur B menganggapnya "baru" karena tidak ada di baseline
 *  (jendela 30 blok bergeser / dump baru ter-render), lalu digabung dengan
 *  balasan asli dan mendominasi hasil; (c) jalur B mengabaikan posisi —
 *  blok SEBELUM gema ikut dihitung sebagai balasan; (d) jalur C menemukan
 *  jarum pesan di tengah dump di ekor <main>. Penguatnya: dump itu konten
 *  statis, jadi langsung "stabil" 1,6–2,4 detik dan polling berhenti
 *  sebelum balasan asli sempat datang. Perbaikan: detektor dump riwayat
 *  (isHistoryDump) + gema tidak pernah berupa dump + jarum harus dekat
 *  awal blok + jalur B hanya melihat blok SETELAH gema + kandidat dump
 *  dibuang di jalur B/C/D (jalur A tetap percaya posisi setelah gema
 *  yang terkonfirmasi, supaya balasan asli yang panjang tetap tampil).
 *
 * Perbaikan v0.4.4-hotfix (bug 3, 12 Des 2026 23:12 WIB):
 *  Setelah Hafiz klik "Bersihkan riwayat", slot Ceo menampilkan lagi dump
 *  riwayat ("23.09 Track companion pixel stacking ... 22.46 Cek logo ...")
 *  sebagai balasan. "Bersihkan riwayat" sendiri cuma mengosongkan
 *  store.chatUtama.transcript + membatalkan slot yang jalan (main.js
 *  chatutama:clear) — tidak ada baseline tersimpan yang dirusaknya, karena
 *  baseline diambil fresh tiap kirim. Yang rusak: baseline snapshot KOSONG.
 *  Setelah clear, kiriman berikutnya sering jalan melawan view yang dingin
 *  (slot dibatalkan -> resleep -> cold load SPA lambat) sehingga snapshot
 *  baseline 0 blok — atau loaded=false sehingga baseline tetap null — dan
 *  polling tetap jalan dengan baseline kosong. Di situ pickReply buta:
 *  Jalur A menganggap gema role 'user' APAPUN sebagai gema baru
 *  (echoIsNew vacuously true: countEchoes(baseline kosong) = 0, plus
 *  !baseBlocks.length), lalu mengambil semua blok sesudah gema LAMA dengan
 *  trustPosition:true — filter isHistoryDump di-bypass — jadi dump lama
 *  keambil jadi "balasan". Dump itu statis, jadi decideCompletion
 *  menghentikan polling dalam 1,6-2,4 detik sebelum balasan asli render.
 *  Perbaikan: kalau baseline kosong, (a) Jalur A hanya percaya gema yang
 *  TEKSNYA cocok dengan pesan yang dikirim (isEchoTextMatch), bukan gema
 *  role-only; (b) trustPosition dimatikan — filter dump tetap jalan di
 *  semua jalur; (c) Jalur B tidak jalan sama sekali tanpa gema berteks
 *  cocok (tanpa jangkar, semua blok lama terlihat "baru" vs baseline
 *  kosong). Sampai gema baru terkonfirmasi, pickReply mengembalikan null
 *  dan polling terus menunggu — slot mulai dari kosong, bersih.
 *  Sisa corner yang diketahui: kirim ulang pesan yang IDENTIK persis
 *  dengan pesan lama + baseline kosong + gema baru belum render — gema
 *  lama yang teksnya identik tidak bisa dibedakan dari gema baru dari
 *  satu snapshot saja. Di praktiknya ditutup lapis main.js (baseline
 *  di-retry sampai tidak kosong kalau thread memang panjang, sehingga
 *  baseline tidak kosong dan gema lama tertangani jalur biasa).
 *
 * Tetap tiga jalur, berurutan:
 *  a. Posisi: blok-blok SETELAH gema pesan kita di urutan DOM = balasan.
 *  b. Multiset baseline (jalur lama) kalau gema tidak ketemu.
 *  c. Ekor teks <main>: ambil teks setelah kemunculan terakhir pesan kita.
 * Gema user tetap disaring di semua jalur.
 */

const MAX_REPLY_CHARS = 20000;
const TRUNCATE_NOTE =
  '\n\n… _(balasan dipotong karena melebihi batas panjang — cek slot akun ini untuk versi lengkapnya)_';

const norm = (x) => String(x || '').replace(/\s+/g, ' ').trim();
const rawTextOf = (b) => String(typeof b === 'string' ? b : (b && b.t) || '');
const textOf = (b) => norm(rawTextOf(b));
const roleOf = (b) => (typeof b === 'object' && b && b.role) || 'unknown';

function cleanLines(x) {
  return String(x || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Elemen UI halaman yang bukan isi balasan.
const CHROME_RE = /^(salin|copy|suka|tidak suka|like|dislike|regenerate|buat ulang|kirim|send|lampirkan|attach|suara|voice|berhenti|stop|hentikan|bagikan|share|edit|hapus|delete|laporkan|report|selengkapnya|lihat selengkapnya|show more|tampilkan lebih banyak)$/i;

// Label UI sidebar / daftar sesi yang tidak pernah menjadi isi balasan tunggal.
const SESSION_CHROME_RE = /^(?:(?:\+|＋)\s*)?(sesi baru|chat baru|obrolan baru|percakapan baru|new chat|new conversation|new session|riwayat|riwayat chat|riwayat obrolan|riwayat sesi|daftar sesi|daftar chat|sesi terbaru|chat terbaru|cari obrolan|cari sesi|cari chat|semua chat|diarsipkan|7 hari terakhir|30 hari terakhir|minggu lalu|bulan lalu|previous \d+ days|last \d+ days|past \d+ days|chat history|session history|recent chats?|recent sessions?|search chats?|all chats?|archived chats?)$/i;

// Header grup tanggal di sidebar riwayat percakapan.
const DATE_GROUP_RE = /^(hari ini|kemarin|minggu ini|bulan ini|sebelumnya|lebih lama|terbaru|today|yesterday|this week|this month|older|earlier|recent)$/i;

// Baris yang isinya hanya tanggal atau stempel waktu relatif.
const DATE_ONLY_RE = /^(\d+\s*(detik|dtk|menit|mnt|jam|hari|minggu|bulan|tahun)\s*(yang\s*)?lalu|\d+\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|wk|wks|week|weeks|mo|month|months|y|yr|yrs|year|years)\s*ago|baru saja|just now|\d+[smhdw]\s*(lalu|ago)?|\d{1,2}[\/\-.]\d{1,2}([\/\-.]\d{2,4})?|\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}|\d{1,2}\s+(jan|feb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|okt|oct|nov|des|dec)[a-z]*(\s+\d{2,4})?|(jan|feb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|okt|oct|nov|des|dec)[a-z]*\s+\d{1,2}(,?\s+\d{2,4})?|\d{1,2}:\d{2}(\s*(wib|wita|wit|am|pm))?)$/i;

// Baris judul sesi yang diakhiri stempel tanggal/waktu ("Desain UI · 12 Des").
const LINE_HAS_DATE_SUFFIX_RE = /(?:[·•|\-–—]\s*|\s+)(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:jan|feb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|okt|oct|nov|des|dec)[a-z]*(?:\s+\d{2,4})?|\d{1,2}:\d{2}(?:\s*(?:wib|wita|wit|am|pm))?|\d+\s*(?:detik|menit|jam|hari|minggu|bulan)\s*lalu|\d+\s*(?:sec|min|hr|hour|day|week|month)s?\s*ago|hari ini|kemarin|today|yesterday|baru saja|just now)$/i;

// Marker tanggal/riwayat pada teks daftar sesi yang terlipat jadi satu baris.
const INLINE_HISTORY_MARKER_RE = /\b(hari ini|kemarin|7 hari terakhir|30 hari terakhir|minggu ini|bulan ini|sebelumnya|sesi baru|chat baru|obrolan baru|riwayat chat|daftar sesi|today|yesterday|previous \d+ days|last \d+ days|past \d+ days|this week|this month|new chat|chat history|recent chats?)\b/gi;
const STRONG_HISTORY_MARKER_RE = /\b(7 hari terakhir|30 hari terakhir|sesi baru|chat baru|obrolan baru|riwayat chat|daftar sesi|previous \d+ days|last \d+ days|past \d+ days|new chat|chat history|recent chats?)\b/i;
const INLINE_DATE_TOKEN_RE = /\b(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?|\d{1,2}\s+(?:jan|feb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|okt|oct|nov|des|dec)[a-z]*(?:\s+\d{2,4})?|\d+\s*(?:detik|menit|jam|hari|minggu|bulan)\s*lalu|\d+\s*(?:sec|min|hr|hour|day|week|month)s?\s*ago)\b/gi;

// Metadata area/role yang menandakan blok berasal dari luar area percakapan.
const EXCLUDED_AREA_RE = /(sidebar|sidenav|nav|navigation|aside|header|footer|composer|input|session|sessions|sesi|history|riwayat|chat[-_\s]?list|conversation[-_\s]?list|thread[-_\s]?list|menu|drawer|rail|chrome)/i;

const BULLET_OR_NUM_RE = /^\s*(?:[-*•▪▸►]|\d+[.)]|[a-z][.)])\s+/i;
const CODE_OR_TABLE_RE = /[{};=<>]|=>|^\s*\|.*\|\s*$|^\s*(const|let|var|function|class|import|export|return|if|for|while|def|async|await)\b/;

/** Apakah blok membawa penanda berasal dari sidebar/nav/sesi/header/komposer? */
function isExcludedBlock(block) {
  if (!block || typeof block !== 'object') return false;
  if (block.inMain === false) return true;
  if (block.inSidebar || block.inNav || block.isSessionList || block.excluded) return true;
  for (const key of ['area', 'zone', 'source', 'section', 'container']) {
    const v = block[key];
    if (typeof v === 'string' && v && EXCLUDED_AREA_RE.test(v)) return true;
  }
  const role = block.role;
  if (typeof role === 'string' && role &&
      role !== 'user' && role !== 'assistant' && role !== 'unknown' &&
      EXCLUDED_AREA_RE.test(role)) {
    return true;
  }
  return false;
}

function isSentenceLine(line) {
  return /[.!?:]$/.test(line) && !/\.\.\.$/.test(line);
}

function isHeaderOrDateLine(line) {
  return SESSION_CHROME_RE.test(line) || DATE_GROUP_RE.test(line) || DATE_ONLY_RE.test(line);
}

function isShortTitleLine(line) {
  if (line.length < 2 || line.length > 85) return false;
  if (BULLET_OR_NUM_RE.test(line) || CODE_OR_TABLE_RE.test(line)) return false;
  if (isSentenceLine(line)) return false;
  if (isHeaderOrDateLine(line)) return false;
  return true;
}

/**
 * Deteksi apakah teks kandidat merupakan daftar sesi/riwayat dari sidebar
 * (banyak baris pendek mirip judul sesi / header tanggal / pola list riwayat).
 */
function isSessionList(raw) {
  const cleaned = cleanLines(raw);
  if (!cleaned) return false;
  const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return false;

  if (lines.length === 1) {
    const single = lines[0];
    if (SESSION_CHROME_RE.test(single)) return true;
    // Deteksi daftar sesi yang terlipat menjadi satu baris (tanpa newline).
    const sentenceEnds = (single.match(/[.!?](?:\s|$)/g) || []).length;
    if (sentenceEnds <= 1) {
      const markerMatches = single.match(INLINE_HISTORY_MARKER_RE) || [];
      const uniqueMarkers = new Set(markerMatches.map((m) => m.toLowerCase()));
      if (markerMatches.length >= 3 && uniqueMarkers.size >= 2) return true;
      if (uniqueMarkers.size >= 2 && STRONG_HISTORY_MARKER_RE.test(single)) return true;
      const dateTokens = single.match(INLINE_DATE_TOKEN_RE) || [];
      if (dateTokens.length >= 4 && (single.length / dateTokens.length) <= 75) return true;
    }
    return false;
  }

  let headerCount = 0;
  let strongHeaderCount = 0;
  let dateSuffixCount = 0;
  let shortTitleCount = 0;
  let bulletCount = 0;
  let codeCount = 0;
  let sentenceCount = 0;
  let totalLen = 0;
  let maxLen = 0;

  for (const line of lines) {
    totalLen += line.length;
    if (line.length > maxLen) maxLen = line.length;
    if (BULLET_OR_NUM_RE.test(line)) bulletCount++;
    if (CODE_OR_TABLE_RE.test(line)) codeCount++;
    if (isSentenceLine(line)) sentenceCount++;
    if (isHeaderOrDateLine(line)) {
      headerCount++;
      if (SESSION_CHROME_RE.test(line)) strongHeaderCount++;
    } else if (LINE_HAS_DATE_SUFFIX_RE.test(line) && line.length <= 105) {
      dateSuffixCount++;
      if (!BULLET_OR_NUM_RE.test(line) && !CODE_OR_TABLE_RE.test(line)) shortTitleCount++;
    } else if (isShortTitleLine(line)) {
      shortTitleCount++;
    }
  }

  // Jangan pernah salah menandai daftar markdown berpoin atau blok kode asli.
  if (bulletCount >= 2 || codeCount >= 2) {
    return strongHeaderCount >= 2 && headerCount >= 3 && shortTitleCount >= 2;
  }

  // 1) >= 2 header tanggal/riwayat + >= 2 judul pendek (khas sidebar).
  if (headerCount >= 2 && shortTitleCount >= 2) return true;
  // 2) >= 1 header tanggal/riwayat + minimal 3 baris total & semua sisanya judul pendek.
  if (headerCount >= 1 && lines.length >= 3 && shortTitleCount >= 2 &&
      sentenceCount === 0 && (headerCount + shortTitleCount) / lines.length >= 0.85) {
    return true;
  }
  // 3) >= 3 baris berstempel tanggal/waktu berurutan.
  if (dateSuffixCount >= 3 && (dateSuffixCount / lines.length) >= 0.5) return true;
  // 4) >= 5 baris pendek berurutan tanpa tanda baca kalimat (deretan judul sesi).
  const avgLen = totalLen / lines.length;
  if (lines.length >= 5 && (shortTitleCount / lines.length) >= 0.8 &&
      avgLen <= 55 && maxLen <= 95 && sentenceCount <= 1) {
    return true;
  }
  return false;
}

/**
 * Deteksi apakah teks merupakan dump riwayat/summary yang ditempel di
 * percakapan (bukan balasan baru) — mis. ringkasan kerja Muse #1 berisi
 * daftar tugas terjadwal + log berstempel jam ("... 22.45 ... 22.19 ...").
 * Ciri-ciri dump: sangat panjang + (banyak stempel jam "22.45"/"22:19" |
 * banyak penanda jadwal "tugas terjadwal / Setiap 15 menit / dalam 14
 * menit" | deretan baris log pendek tanpa kalimat | memuat >= 2 marker
 * "[Chat Utama HaeMuse]" dari prompt-prompt lama yang ditempel).
 * Syaratnya sengaja ketat (panjang + minimal 2 sinyal) supaya balasan
 * asli yang panjang — mis. penjelasan detail atau daftar poin — tidak
 * ikut dibuang. Ambang 1000 karakter: ekor dump setelah jarum pesan bisa
 * lebih pendek dari dump utuh, tapi teks 1000+ karakter yang sekaligus
 * memuat >= 3 stempel jam dan >= 3 penanda jadwal sudah sangat mirip log
 * riwayat, bukan balasan biasa.
 */
const CHAT_MARKER_RE = /\[Chat Utama HaeMuse\]/g;
const TIME_TOKEN_RE = /\b\d{1,2}[.:]\d{2}\b/g;
const SCHED_MARKER_RE = /\b(tugas terjadwal|setiap\s+\d+\s*(?:menit|mnt|jam|hari)|dalam\s+\d+\s*(?:menit|mnt|jam)|cron)\b/gi;

function countChatMarkers(raw) {
  return (String(raw || '').match(CHAT_MARKER_RE) || []).length;
}

function isHistoryDump(raw) {
  const cleaned = cleanLines(raw);
  if (!cleaned) return false;
  // Riwayat yang ditempel memuat prompt-prompt lama — balasan asli tidak
  // pernah menulis marker ini dua kali.
  if (countChatMarkers(cleaned) >= 2) return true;
  if (cleaned.length < 1000) return false;
  const times = (cleaned.match(TIME_TOKEN_RE) || []).length;
  const sched = (cleaned.match(SCHED_MARKER_RE) || []).length;
  const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  let logDense = false;
  if (lines.length >= 10) {
    const avgLen = lines.reduce((a, l) => a + l.length, 0) / lines.length;
    const sentenceLines = lines.filter((l) => /[.!?:]$/.test(l)).length;
    logDense = avgLen <= 80 && sentenceLines / lines.length <= 0.25;
  }
  let signals = 0;
  if (times >= 3) signals++;
  if (sched >= 3) signals++;
  if (logDense) signals++;
  return signals >= 2;
}

/**
 * Deteksi dump riwayat berupa deretan SAPAAN lama (bug live 13 Des 2026
 * 10:30 WIB, v0.4.5): slot Axiom menampilkan balasan baru + 8 sapaan lama
 * ("Hai juga. Belum tidur? ... Haloo, AXIOM di sini. Ada apa?") sebagai
 * "balasan". isHistoryDump BUTA terhadap dump ini: totalnya cuma ~600
 * karakter (di bawah ambang 1000) dan tidak ada stempel jam / penanda
 * jadwal — cuma baris-baris sapaan pendek + nomor daftar kosong ("2.").
 * Ciri dump sapaan: banyak baris (≥5) yang sebagian besar (≥60%) adalah
 * sapaan / pertanyaan basa-basi ke user, bukan isi. Balasan asli yang sah
 * hampir tidak pernah berisi ≥4 baris sapaan — sapaan balasan normal cuma
 * 1-3 baris ("Hai halo juga, Hafiz!").
 */
const GREETING_OPENER_RE = /^(hai+|halo+|hi+|hello|hey|selamat\s+(pagi|siang|sore|malam)|pagi|siang|sore|malam|bisa dong|siap dong|gas)\b/i;
const USER_QUESTION_RE = /(gimana|apa kabar|kabar|belum tidur|udah sarapan|sudah sarapan|harimu|harinya|mau dibantu|mau dikerjakan|ada (yang|apa)|tugas apa)\b/i;
// Kata isi tugas — baris yang memuat ini BUKAN sapaan (mis. "Siap, sudah
// dicek — semuanya normal." atau "Pagi! Sudah ditambah 7 acak ke Sumber
// Urip."), walau diawali kata sapaan.
const TASK_CONTENT_RE = /\b(dicek|ditambah|normal|galon|invoice|tambah|acak|sumber urip|stok|transaksi|laporan|kuota|beres|selesai|cek|Rp\s?\d|\d{1,2}[:.]\d{2})\b/i;
const BARE_FRAGMENT_RE = /^\d+[.)]\s*$/;

function isGreetingLine(line) {
  const l = String(line || '').trim();
  if (!l || l.length > 90) return false;
  if (TASK_CONTENT_RE.test(l)) return false;
  if (GREETING_OPENER_RE.test(l)) return true;
  if (/[?]\s*$/.test(l) && USER_QUESTION_RE.test(l)) return true;
  return false;
}

function isGreetingHistoryDump(raw) {
  const cleaned = cleanLines(raw);
  if (!cleaned) return false;
  const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 5) return false;
  let greet = 0;
  let frag = 0;
  for (const l of lines) {
    if (isGreetingLine(l)) greet++;
    else if (BARE_FRAGMENT_RE.test(l)) frag++;
  }
  return greet >= 4 && (greet + frag) / lines.length >= 0.6;
}

/** Buang baris sapaan + nomor daftar kosong dari teks dump sapaan. */
function stripGreetingDumpLines(raw) {
  const lines = cleanLines(raw).split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.filter((l) => !isGreetingLine(l) && !BARE_FRAGMENT_RE.test(l)).join('\n');
}

/** Apakah satu item kandidat SELURUHNYA baris sapaan / nomor kosong? */
function isAllGreetingItem(text) {
  const lines = cleanLines(text).split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return false;
  return lines.every((l) => isGreetingLine(l) || BARE_FRAGMENT_RE.test(l));
}

/**
 * Buang item-item yang seluruhnya sapaan lama dari daftar kandidat —
 * tapi HANYA kalau ada ≥3 item seperti itu (deretan sapaan = riwayat,
 * bukan balasan). Balasan sapaan yang sah ("Hai halo juga, Hafiz!")
 * cuma 1 blok, jadi tidak ikut terbuang.
 */
function dropGreetingHistoryItems(list) {
  if (!Array.isArray(list)) return list;
  const dropIdx = [];
  list.forEach((c, i) => { if (c && isAllGreetingItem(c)) dropIdx.push(i); });
  if (dropIdx.length < 3) return list;
  return list.filter((_, i) => !dropIdx.includes(i));
}

/**
 * Pengaman akhir untuk kandidat yang sudah digabung: kalau gabungannya
 * ternyata dump riwayat (panjang atau sapaan), coba selamatkan isinya
 * dengan membuang baris sapaan; kalau tidak ada sisa berarti -> null
 * (polling lanjut, jangan tampilkan dump sebagai balasan).
 */
function sanitizeJoined(joined) {
  if (!joined) return null;
  if (isSessionList(joined)) return null;
  if (isHistoryDump(joined) || isGreetingHistoryDump(joined)) {
    const stripped = stripGreetingDumpLines(joined);
    if (stripped && stripped.length >= 2 &&
        !isHistoryDump(stripped) && !isGreetingHistoryDump(stripped) &&
        !isSessionList(stripped)) return stripped;
    return null;
  }
  return joined;
}

/**
 * Buang urutan blok terpisah yang bersama-sama membentuk daftar sesi/riwayat
 * (mis. tiap <li> sidebar masuk sebagai blok sendiri), tanpa membuang balasan
 * asli yang muncul sebelum atau sesudahnya.
 */
function filterSessionRuns(blocks) {
  if (!Array.isArray(blocks) || blocks.length < 3) return blocks || [];
  const drop = new Set();
  const isRunMember = (b) => {
    if (roleOf(b) === 'assistant') return false;
    const line = cleanLines(rawTextOf(b));
    if (!line || line.includes('\n')) return false;
    if (CHROME_RE.test(line)) return false;
    return isHeaderOrDateLine(line) ||
      (LINE_HAS_DATE_SUFFIX_RE.test(line) && line.length <= 105 && !BULLET_OR_NUM_RE.test(line)) ||
      isShortTitleLine(line);
  };
  let i = 0;
  while (i < blocks.length) {
    if (!isRunMember(blocks[i])) { i++; continue; }
    let j = i;
    while (j < blocks.length && isRunMember(blocks[j])) j++;
    if (j - i >= 3) {
      const joined = blocks.slice(i, j).map((b) => cleanLines(rawTextOf(b))).join('\n');
      if (isSessionList(joined)) {
        for (let k = i; k < j; k++) drop.add(k);
      }
    }
    i = j;
  }
  return blocks.filter((_, idx) => !drop.has(idx));
}

/** Potong balasan yang melampaui batas panjang wajar dengan catatan. */
function truncateReply(text, maxChars = MAX_REPLY_CHARS) {
  if (typeof text !== 'string' || text.length <= maxChars) return text;
  const limit = Math.max(0, maxChars - TRUNCATE_NOTE.length);
  let head = text.slice(0, limit);
  const ws = head.search(/\s+\S*$/);
  if (ws > limit - 120 && ws > 0) head = head.slice(0, ws);
  return head.trimEnd() + TRUNCATE_NOTE;
}

function stripLabel(t) {
  return norm(t.replace(/^(anda|you|kamu|muse|assistant|asisten)\s*:\s*/i, ''));
}

function stripLabelPreserveLines(t) {
  return cleanLines(t.replace(/^(anda|you|kamu|muse|assistant|asisten)\s*:\s*/i, ''));
}

function sentParts(sentText) {
  const sentNorm = norm(sentText);
  const core = norm(sentNorm.replace(/^\[Chat Utama HaeMuse\]\s*/i, ''));
  return { sentNorm, core };
}

/**
 * Baris terakhir pesan user yang sebenarnya ("hai halo") — diambil dari
 * baris terakhir prompt setelah membuang prefix & label "Pesan sekarang:".
 * Dipakai sebagai jarum cadangan: prompt panjang (prefix + konteks) bisa
 * tampil terpecah per baris di DOM sehingga tidak ada satu blok pun yang
 * sama persis dengan prompt utuh (kasus 12 Des 2026 20:49 WIB: "hai halo"
 * terkirim & terbalas di aplikasi Muse, tapi 90 detik tidak tertangkap).
 */
function lastLineNeedle(sentText) {
  const lines = cleanLines(sentText).split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]
      .replace(/^\[Chat Utama HaeMuse\]\s*/i, '')
      .replace(/^Pesan sekarang:\s*/i, '')
      .trim();
    if (l.length >= 2 && !/^(konteks singkat sebelumnya|pesan sekarang):?$/i.test(l)) return l;
  }
  return '';
}

/** Apakah blok ini gema pesan user sendiri? */
function isEcho(block, sentText) {
  const { sentNorm, core } = sentParts(sentText);
  const t = textOf(block);
  if (!t) return false;
  // Dump riwayat yang ditempel bukan gema, walau memuat marker + sapaan
  // user di dalamnya (bug 2: dump Ceo dikira gema lalu ekornya diambil).
  if (isHistoryDump(rawTextOf(block))) return false;
  if (roleOf(block) === 'user') return true;
  if (/^(anda|you|kamu)\s*:/i.test(t)) return true;
  const stripped = stripLabel(t);
  if (stripped === sentNorm || stripped === core) return true;
  // Blok berlabel user yang isinya persis pesan kita (+prefix).
  if (core && stripped.includes(core) && stripped.length <= core.length + 40 &&
      /\[Chat Utama HaeMuse\]/.test(t)) return true;
  // Jarum baris terakhir: blok memuat pesan user + prefix Chat Utama
  // (prefix wajib supaya balasan asisten yang mengutip sapaan user,
  // mis. "Hai halo juga!", tidak salah dianggap gema).
  // Jarum harus dekat AWAL blok: di blok kontainer (gema + balasan),
  // prompt selalu di awal; di dump riwayat, sapaan pendek bisa muncul
  // di mana saja di tengah ribuan karakter (bug 2).
  const needle = norm(lastLineNeedle(sentText));
  if (needle && /\[Chat Utama HaeMuse\]/.test(t) &&
      norm(t).toLowerCase().includes(needle.toLowerCase())) {
    const pos = norm(t).toLowerCase().indexOf(needle.toLowerCase());
    if (pos <= 400) return true;
  }
  return false;
}

/**
 * Apakah blok ini gema yang TEKSNYA cocok dengan pesan yang dikirim?
 * Berbeda dengan isEcho(): blok role 'user' APAPUN dihitung gema di sana —
 * itu benar kalau ada baseline (jumlah gema bisa dibandingkan dengan
 * baseline), tapi TANPA baseline gema lama tidak bisa dibedakan dari gema
 * baru: gema lama mana pun akan lolos dan semua blok sesudahnya dikira
 * balasan baru (bug 3: dump riwayat keambil setelah "Bersihkan riwayat",
 * saat baseline snapshot kosong). Jadi kalau baseline kosong, hanya gema
 * yang teksnya sama persis / memuat jarum pesan dekat awal yang dipercaya.
 */
function isEchoTextMatch(block, sentText) {
  const { sentNorm, core } = sentParts(sentText);
  const t = textOf(block);
  if (!t) return false;
  if (isHistoryDump(rawTextOf(block))) return false;
  const stripped = stripLabel(t);
  if (stripped === sentNorm || stripped === core) return true;
  if (core && stripped.includes(core) && stripped.length <= core.length + 40 &&
      /\[Chat Utama HaeMuse\]/.test(t)) return true;
  const needle = norm(lastLineNeedle(sentText));
  if (needle && /\[Chat Utama HaeMuse\]/.test(t) &&
      norm(t).toLowerCase().includes(needle.toLowerCase())) {
    const pos = norm(t).toLowerCase().indexOf(needle.toLowerCase());
    if (pos <= 400) return true;
  }
  return false;
}

/**
 * Kalau blok kontainer memuat pesan kita DAN teks sesudahnya (balasan),
 * ambil bagian sesudah pesan kita. Null kalau tidak ada sisa berarti.
 */
function extractAfterEcho(t, sentText) {
  const { sentNorm, core } = sentParts(sentText);
  const normalized = norm(t);
  const needles = [sentNorm, core, norm(lastLineNeedle(sentText))].filter(Boolean);
  for (const needle of needles) {
    const idx = normalized.lastIndexOf(needle);
    if (idx === -1) continue;
    const rest = stripLabel(normalized.slice(idx + needle.length).replace(/^[\s:·-]+/, ''));
    if (rest.length >= 2 && !CHROME_RE.test(rest) &&
        !SESSION_CHROME_RE.test(rest) && !isSessionList(rest) &&
        !isHistoryDump(rest)) {
      // Dump sapaan (bug live 13 Des 10:30 WIB): selamatkan isinya dengan
      // membuang baris sapaan; kalau tidak ada sisa -> null.
      if (isGreetingHistoryDump(rest)) {
        const stripped = stripGreetingDumpLines(rest);
        return stripped && stripped.length >= 2 ? stripped : null;
      }
      return rest;
    }
  }
  return null;
}

/**
 * Gema yang terpecah jadi beberapa blok berurutan (satu baris prompt per
 * blok). Kembalikan { start, end } jendela blok yang bersama-sama memuat
 * prompt utuh / pesan user + prefix. Null kalau tidak ada.
 */
function findEchoWindow(blocks, sentText) {
  const { sentNorm, core } = sentParts(sentText);
  const needle = norm(lastLineNeedle(sentText));
  for (let w = 2; w <= 6; w++) {
    for (let i = 0; i + w <= blocks.length; i++) {
      const win = blocks.slice(i, i + w);
      if (win.some((b) => isExcludedBlock(b) || isSessionList(rawTextOf(b)) ||
          isHistoryDump(rawTextOf(b)))) continue;
      const joined = norm(win.map(rawTextOf).join(' '));
      if (!joined) continue;
      if (joined === sentNorm || joined === core) return { start: i, end: i + w - 1 };
      if (needle && joined.toLowerCase().includes(needle.toLowerCase()) &&
          joined.includes('[Chat Utama HaeMuse]')) return { start: i, end: i + w - 1 };
      if (core && joined.includes(core) && joined.length <= core.length + 80) {
        return { start: i, end: i + w - 1 };
      }
    }
  }
  return null;
}

/**
 * Bersihkan satu kandidat: buang label, chrome, daftar sesi, dan sisa gema.
 * opts.trustPosition: true kalau kandidat sudah diposisikan SETELAH gema
 * yang terkonfirmasi (jalur A/A2) — posisi itu bukti paling kuat, jadi
 * filter isi dump tidak dipakai di sana supaya balasan asli yang panjang
 * (mis. daftar tugas terjadwal yang sah) tetap tampil; yang tetap dibuang
 * di semua jalur adalah blok riwayat ditempel (>= 2 marker Chat Utama).
 * Di jalur B/C/D (tanpa bukti posisi) dump riwayat dibuang penuh.
 * Pengecualian (bug 3): kalau baseline kosong, posisi TIDAK terkonfirmasi
 * (gema lama tak terbedakan) — trustPosition harus false supaya filter
 * dump tetap jalan di jalur A/A2 juga.
 */
function cleanCandidate(raw, sentText, opts = {}) {
  if (isSessionList(raw)) return null;
  if (countChatMarkers(raw) >= 2) return null;
  if (!opts.trustPosition && isHistoryDump(raw)) return null;
  let t = stripLabelPreserveLines(raw);
  const tn = norm(t);
  if (tn.length < 2) return null;
  if (/^(anda|you|kamu)\s*:/i.test(tn)) return null;
  if (t.includes('[Chat Utama HaeMuse]')) {
    // Kontainer: jangan buang seluruhnya — ambil teks setelah gema.
    t = extractAfterEcho(t, sentText);
    if (!t) return null;
  }
  const finalNorm = norm(t);
  const { sentNorm, core } = sentParts(sentText);
  if (finalNorm === sentNorm || finalNorm === core) return null;
  if (CHROME_RE.test(finalNorm) || SESSION_CHROME_RE.test(finalNorm)) return null;
  if (isSessionList(t)) return null;
  // Dump sapaan satu blok (bug live 13 Des 10:30 WIB): buang baris
  // sapaannya, kembalikan sisanya (balasan baru) kalau masih ada.
  if (isGreetingHistoryDump(t)) {
    const stripped = stripGreetingDumpLines(t);
    if (stripped && stripped.length >= 2 && !isGreetingHistoryDump(stripped) &&
        !isSessionList(stripped)) return stripped;
    return null;
  }
  return t;
}

/** Gabung kandidat multi-paragraf, buang duplikat & yang terkandung di lain. */
function joinCandidates(list) {
  const uniq = [];
  for (const c of list) {
    if (!c) continue;
    const cn = norm(c);
    if (uniq.some((u) => { const un = norm(u); return un === cn || un.includes(cn); })) continue;
    // Kandidat baru yang memuat kandidat lama = versi lebih lengkap.
    for (let i = uniq.length - 1; i >= 0; i--) {
      if (cn.includes(norm(uniq[i]))) uniq.splice(i, 1);
    }
    uniq.push(c);
  }
  if (!uniq.length) return null;
  // Kalau satu kandidat sudah memuat semuanya, pakai itu saja.
  const longest = uniq.reduce((a, b) => (b.length > a.length ? b : a));
  const longestNorm = norm(longest);
  if (uniq.every((u) => longestNorm.includes(norm(u)))) return longest;
  return uniq.join('\n\n');
}

function countEchoes(blocks, sentText) {
  return (blocks || []).filter((b) =>
    !isExcludedBlock(b) && !isSessionList(rawTextOf(b)) && isEcho(b, sentText)).length;
}

/**
 * Tanda tangan snapshot buat baseline STABIL (bug 13 Des 07:49 WIB):
 * dua snapshot berurutan dianggap sama kalau jumlah blok + panjang ekor
 * + teks blok pertama/terakhir sama. Dipakai runChatUtamaSlot di main.js
 * sebelum polling — baseline yang diterima harus stabil, bukan sekadar
 * tidak kosong (cold load SPA me-render riwayat bertahap, snapshot
 * pertama yang tidak kosong itu separuh riwayat).
 */
function baselineSignature(snap) {
  if (!snap || !Array.isArray(snap.blocks)) return 'none';
  const bs = snap.blocks;
  const first = bs.length ? String((bs[0] && bs[0].t) || '').slice(0, 80) : '';
  const last = bs.length ? String((bs[bs.length - 1] && bs[bs.length - 1].t) || '').slice(0, 80) : '';
  return `${bs.length}|${String(snap.tail || '').length}|${first}|${last}`;
}

/**
 * Ambil balasan dari snapshot halaman.
 * snapshot: { blocks: [{t, role, area?}], tail: string, generating: bool }
 * baseline: snapshot sebelum kirim (atau array blok lama), boleh null.
 */
function pickReply(snapshot, baseline, sentText) {
  if (!snapshot || !Array.isArray(snapshot.blocks)) return null;
  const blocks = snapshot.blocks.filter((b) => !isExcludedBlock(b));
  const rawBaseBlocks = Array.isArray(baseline) ? baseline
    : (baseline && Array.isArray(baseline.blocks) ? baseline.blocks : []);
  const baseBlocks = rawBaseBlocks.filter((b) => !isExcludedBlock(b));
  const baseTail = baseline && typeof baseline.tail === 'string' ? baseline.tail : '';
  // Baseline kosong = tidak ada yang bisa dibandingkan (bug 3: snapshot
  // baseline 0 blok / null setelah "Bersihkan riwayat" + cold load view).
  // Tanpa baseline, gema lama tidak bisa dibedakan dari gema baru lewat
  // hitungan — jadi semua jalur posisi harus berjangkar pada gema yang
  // TEKSNYA cocok (echoTextIdx), dan filter dump tetap jalan di semua
  // jalur (trustPosition dimatikan). Sampai gema baru terkonfirmasi,
  // pickReply mengembalikan null dan polling terus menunggu.
  const baselineEmpty = baseBlocks.length === 0;
  let echoTextIdx = -1;
  blocks.forEach((b, i) => {
    if (!isSessionList(rawTextOf(b)) && isEchoTextMatch(b, sentText)) echoTextIdx = i;
  });
  // Apakah Muse masih menghasilkan balasan (tombol Stop ada)? Selama
  // generating, HANYA jangkar gema yang TEKSNYA cocok yang dipercaya
  // (celah 13 Des ~11:10 WIB, audit v0.4.6): baseline SEPARUH (cold load,
  // render jeda >1,2 dtk sehingga gate "tenang" lolos) membuat hitungan
  // gema undercount — gema LAMA role-'user' dikira gema baru
  // (countEchoes(snapshot) > countEchoes(baseline separuh)) lalu Jalur A
  // mengembalikan riwayat lama ("Oke, di CEO masuk normal sih Hafiz.")
  // sebagai "balasan". Jangkar role-only tidak cukup selama generating;
  // kalau gema baru belum ter-render, polling harus menunggu (null),
  // bukan menebak dari riwayat lama. Kalau generating sudah false, DOM
  // dianggap tenang dan perilaku lama tetap berlaku.
  const generating = !!snapshot.generating;

  // --- Jalur A: posisi setelah gema pesan kita ---
  let echoIdx = -1;
  blocks.forEach((b, i) => {
    if (!isSessionList(rawTextOf(b)) && isEcho(b, sentText)) echoIdx = i;
  });
  const echoIsNew = echoIdx !== -1 &&
    countEchoes(blocks, sentText) > countEchoes(baseBlocks, sentText);
  // Baseline kosong: echoIdx role-only (gema lama) tidak dipercaya —
  // pakai echoTextIdx; kalau tidak ada gema berteks cocok, jalur A lewat.
  const effEchoIdx = baselineEmpty ? echoTextIdx : echoIdx;
  // Celah 13 Des ~11:10 WIB: selama generating, gema role-only (bukan
  // teks-cocok) tidak boleh jadi jangkar — itu bisa gema LAMA yang lolos
  // hitungan karena baseline separuh. Jangkar harus gema berteks cocok.
  const echoIsTextAnchored = effEchoIdx === echoTextIdx;
  if (effEchoIdx !== -1 && (baselineEmpty || echoIsNew) &&
      (!generating || echoIsTextAnchored)) {
    const rawAfter = [];
    for (let i = effEchoIdx + 1; i < blocks.length; i++) {
      if (isEcho(blocks[i], sentText)) continue;
      rawAfter.push(blocks[i]);
    }
    const after = dropGreetingHistoryItems(filterSessionRuns(rawAfter)
      .map((b) => cleanCandidate(rawTextOf(b), sentText, { trustPosition: !baselineEmpty }))
      .filter(Boolean));
    const joined = sanitizeJoined(joinCandidates(after));
    if (joined) return truncateReply(joined);
    // Blok setelah gema belum ada — mungkin balasan masih di dalam
    // blok kontainer yang sama dengan gema.
    const inContainer = sanitizeJoined(extractAfterEcho(rawTextOf(blocks[effEchoIdx]), sentText));
    if (inContainer) return truncateReply(inContainer);
  }

  // --- Jalur A2: gema terpecah jadi beberapa blok berurutan ---
  // Prompt panjang (prefix + konteks) bisa dirender satu baris per blok
  // sehingga tidak ada satu blok pun yang sama persis dengan prompt.
  // Dijalankan juga kalau satu-satunya gema satu-blok yang ketemu adalah
  // gema LAMA (bukan kiriman baru) — kalau tidak, jalur B di bawah akan
  // ikut menggabungkan baris-baris gema sebagai "balasan".
  const echoWin = findEchoWindow(blocks, sentText);
  if (echoWin) {
    const lastWinText = textOf(blocks[echoWin.end]);
    const winIsNew = !baseBlocks.length ||
      !baseBlocks.some((b) => textOf(b) === lastWinText);
    if (winIsNew) {
      const rawAfter = [];
      for (let i = echoWin.end + 1; i < blocks.length; i++) {
        if (isEcho(blocks[i], sentText)) continue;
        rawAfter.push(blocks[i]);
      }
      const after = dropGreetingHistoryItems(filterSessionRuns(rawAfter)
        .map((b) => cleanCandidate(rawTextOf(b), sentText, { trustPosition: !baselineEmpty }))
        .filter(Boolean));
      const joined = sanitizeJoined(joinCandidates(after));
      if (joined) return truncateReply(joined);
    }
  }

  // --- Jalur B: multiset baseline (perilaku lama, sebagai cadangan) ---
  const baselineCount = new Map();
  for (const b of baseBlocks) {
    const t = textOf(b);
    if (t) baselineCount.set(t, (baselineCount.get(t) || 0) + 1);
  }
  const seenCount = new Map();
  const rawFresh = [];
  // Batas posisi: kalau gema ketemu, balasan baru hanya bisa SETELAH gema.
  // Blok di/sebelum gema yang tidak ada di baseline (mis. dump riwayat
  // yang baru ter-render karena jendela 30 blok bergeser) bukan balasan —
  // tanpa ini jalur B mengembalikan dump lama sebagai "balasan" (bug 2).
  // seenCount tetap dihitung untuk blok yang dilewati supaya multiset
  // teks balasan yang sama persis dengan teks lama tetap konsisten.
  // Baseline kosong: jangkarnya gema berteks cocok (echoTextIdx) — kalau
  // tidak ada, jalur B dilewati total: tanpa jangkar, SEMUA blok lama
  // terlihat "baru" vs baseline kosong (bug 3).
  // BUG live 13 Des 10:49 WIB (Ceo, riwayat LEBIH PANJANG dari Axiom):
  // jangkar gema wajib saat Muse MASIH MENGHASILKAN balasan. Baseline
  // SEPARUH (cold load, tidak sempat stabil dalam 6–8 percobaan — main.js
  // memakai snapshot terakhir apa adanya) + gema belum ter-render =
  // echoCutoff -1, lalu riwayat lama yang mengalir masuk (baris BUKAN
  // sapaan, mis. "Oke, di CEO masuk normal sih Hafiz.") lolos sebagai
  // "baru" di multiset — persis saat generating=true (tombol Stop ada,
  // balasan asli belum selesai). Kalau generating sudah false, DOM
  // dianggap tenang dan blok segar memang balasan baru (tes 17c: gema
  // tidak ter-render tapi balasan sudah lengkap) — jalur B tetap jalan.
  const echoCutoff = baselineEmpty ? echoTextIdx
    : (generating
      // Celah 13 Des ~11:10 WIB: selama generating, jangkar role-only
      // tidak dihitung — gema lama bisa jadi cutoff lalu blok riwayat
      // sesudahnya (yang tak ada di baseline separuh) dikira "baru".
      // Jangkar harus berteks cocok, atau jendela gema terpecah (A2)
      // yang memang berjangkar jarum pesan.
      ? (echoTextIdx !== -1 ? echoTextIdx : (echoWin ? echoWin.end : -1))
      : (echoIdx !== -1 ? echoIdx : (echoWin ? echoWin.end : -1)));
  const skipB = echoCutoff === -1 && generating;
  for (let bi = 0; bi < blocks.length && !skipB; bi++) {
    const b = blocks[bi];
    // Baris gema yang terpecah (jalur A2) bukan balasan baru.
    if (echoWin && bi >= echoWin.start && bi <= echoWin.end) {
      const t = norm(rawTextOf(b));
      if (t) seenCount.set(t, (seenCount.get(t) || 0) + 1);
      continue;
    }
    const raw = rawTextOf(b);
    const t = norm(raw);
    if (t.length < 2) continue;
    seenCount.set(t, (seenCount.get(t) || 0) + 1);
    if (echoCutoff !== -1 && bi <= echoCutoff) continue;
    if (seenCount.get(t) <= (baselineCount.get(t) || 0)) continue;
    if (isEcho(b, sentText)) {
      const rest = extractAfterEcho(raw, sentText);
      if (rest) rawFresh.push({ t: rest, role: 'unknown' });
      continue;
    }
    rawFresh.push(b);
  }
  const fresh = dropGreetingHistoryItems(filterSessionRuns(rawFresh)
    .map((b) => cleanCandidate(rawTextOf(b), sentText))
    .filter(Boolean));
  const joinedFresh = sanitizeJoined(joinCandidates(fresh));
  if (joinedFresh) return truncateReply(joinedFresh);

  // --- Jalur D: blok tambahan di akhir (posisi, bukan teks) ---
  // Kalau teks balasan sama persis dengan balasan lama, multiset (jalur B)
  // melewatkannya. Tapi blok baru selalu menempel di AKHIR urutan DOM.
  // Aman hanya kalau awalan snapshot sama persis dengan baseline
  // (urutan blok stabil), sehingga yang diambil pasti blok baru.
  // BUG 13 Des 07:49 WIB: awalan yang sama TIDAK CUKUP kalau baseline
  // SEPARUH (cold load: baseline cuma 1 blok pertama riwayat, live
  // diawali blok yang sama) — "blok tambahan" itu riwayat LAMA yang
  // baru ter-render, bukan balasan. Jadi kalau gema ketemu di snapshot,
  // jalur D hanya boleh mengambil blok SETELAH gema (prinsip yang sama
  // dengan echoCutoff di jalur B): blok sebelum gema tidak pernah jadi
  // balasan, seberapa pun "baru" kelihatannya dibanding baseline.
  if (baseBlocks.length > 0 && blocks.length > baseBlocks.length) {
    let prefixOk = true;
    for (let i = 0; i < baseBlocks.length; i++) {
      if (textOf(blocks[i]) !== textOf(baseBlocks[i])) { prefixOk = false; break; }
    }
    // BUG live 13 Des 10:49 WIB (Ceo): prefix yang cocok TIDAK CUKUP
    // kalau baseline SEPARUH — awalan 3 blok pertama riwayat selalu
    // cocok, lalu "blok tambahan" itu riwayat LAMA yang baru ter-render.
    // Tanpa jangkar gema + saat masih generating, jalur D dilewati.
    const echoCutoffD = baselineEmpty ? echoTextIdx
      : (generating
        // Sama seperti jalur B (celah 13 Des ~11:10 WIB): selama
        // generating, jangkar role-only tidak dihitung.
        ? (echoTextIdx !== -1 ? echoTextIdx : (echoWin ? echoWin.end : -1))
        : (echoIdx !== -1 ? echoIdx : (echoWin ? echoWin.end : -1)));
    const skipD = echoCutoffD === -1 && generating;
    if (prefixOk && !skipD) {
      const appendFrom = echoCutoffD !== -1
        ? Math.max(baseBlocks.length, echoCutoffD + 1)
        : baseBlocks.length;
      const appended = dropGreetingHistoryItems(filterSessionRuns(blocks.slice(appendFrom))
        .map((b) => cleanCandidate(rawTextOf(b), sentText))
        .filter(Boolean));
      const joinedAppended = sanitizeJoined(joinCandidates(appended));
      if (joinedAppended) {
        return truncateReply(joinedAppended);
      }
    }
  }

  // --- Jalur C: ekor teks <main> setelah pesan kita ---
  // Celah 13 Des ~11:10 WIB: selama generating DAN tanpa jangkar gema
  // berteks cocok, jalur C dilewati total — extractAfterEcho memakai
  // lastIndexOf jarum, dan kalau pesan yang dikirim DIULANG (jarum sudah
  // ada di riwayat lama), ia mengembalikan balasan LAMA sesudah kemunculan
  // lama itu sebagai "balasan". Kalau gema baru sudah ter-render (teks
  // cocok / jendela terpecah), kemunculan TERAKHIR jarum adalah gema baru,
  // jadi jalur C aman. Kalau generating sudah false, DOM tenang dan jalur
  // C tetap jalan seperti biasa.
  if (generating && echoTextIdx === -1 && !echoWin) return null;
  const tail = norm(snapshot.tail || '');
  if (tail && tail !== norm(baseTail)) {
    const rest = extractAfterEcho(tail, sentText);
    if (rest) {
      // Potong chrome komposer/saran yang mungkin ikut di ekor.
      const cut = rest.split(/\s+(Kirim pesan|Tulis pesan|Message Muse|Ask anything|Lampirkan|Attach)\b/i)[0];
      const c = sanitizeJoined(cleanCandidate(cut, sentText));
      if (c) return truncateReply(c);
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

module.exports = {
  pickReply,
  decideCompletion,
  baselineSignature,
  isEcho,
  isEchoTextMatch,
  extractAfterEcho,
  findEchoWindow,
  lastLineNeedle,
  isSessionList,
  isHistoryDump,
  isGreetingHistoryDump,
  stripGreetingDumpLines,
  isExcludedBlock,
  truncateReply,
  MAX_REPLY_CHARS,
  norm,
};
