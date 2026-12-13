'use strict';
/* Simulasi urutan DOM Chat Utama: gema user, streaming asisten, selesai. */
const assert = require('assert');
const { pickReply, decideCompletion, MAX_REPLY_CHARS, baselineSignature } = require('../reply-logic');

const SENT = '[Chat Utama HaeMuse] hai selamat siang gaiss';
const base = {
  blocks: [
    { t: 'Anda: [Chat Utama HaeMuse] tes lama', role: 'user' },
    { t: 'Halo, ini balasan lama.', role: 'assistant' },
  ],
  tail: 'Anda: [Chat Utama HaeMuse] tes lama Halo, ini balasan lama.',
  generating: false,
};
let n = 0;
const ok = (name, cond) => { assert(cond, name); console.log('ok -', name); n++; };

// 1. Baru gema user, belum ada balasan -> null (echo tidak tampil)
ok('echo saja = null', pickReply({
  blocks: [...base.blocks, { t: `Anda: ${SENT}`, role: 'user' }],
  tail: base.tail + ` Anda: ${SENT}`, generating: true,
}, base, SENT) === null);

// 2. Streaming parsial langsung tampil
const partial = pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: 'Selamat siang juga, Hafiz!', role: 'assistant' }],
  tail: '', generating: true,
}, base, SENT);
ok('parsial streaming tampil', partial === 'Selamat siang juga, Hafiz!');

// 3. Balasan tumbuh + multi-paragraf digabung
const grown = pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: 'Selamat siang juga, Hafiz!', role: 'assistant' },
    { t: 'Siap kerja hari ini.', role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT);
ok('multi-paragraf digabung', grown.includes('Selamat siang') && grown.includes('Siap kerja'));

// 4. Blok kontainer berisi gema + balasan sekaligus (biang nyangkut v0.3.1)
const container = pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT} Selamat siang! Ada yang bisa kubantu?`, role: 'unknown' }],
  tail: '', generating: false,
}, base, SENT);
ok('kontainer gema+balasan diekstrak', container === 'Selamat siang! Ada yang bisa kubantu?');

// 5. Role asisten meleset jadi unknown -> jalur posisi tetap menangkap
ok('role unknown tetap ketemu', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'unknown' },
    { t: 'Siap, gas kerja.', role: 'unknown' }],
  tail: '', generating: false,
}, base, SENT) === 'Siap, gas kerja.');

// 6. Balasan sama persis dengan balasan lama tetap terhitung (posisi)
ok('balasan identik dgn lama tetap tampil', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: 'Halo, ini balasan lama.', role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT) === 'Halo, ini balasan lama.');

// 7. Gema lama saja (halaman belum render kiriman baru) -> tidak ambil balasan lama
ok('gema lama tidak memicu balasan lama', pickReply({
  blocks: [...base.blocks], tail: base.tail, generating: false,
}, base, SENT) === null);

// 8. Jalur ekor <main> kalau blok pesan tidak ketemu sama sekali
ok('fallback ekor main', pickReply({
  blocks: [],
  tail: `obrolan lama Anda: ${SENT} Halo Hafiz, siap! Kirim pesan`,
  generating: false,
}, { blocks: [], tail: 'obrolan lama' }, SENT) === 'Halo Hafiz, siap!');

// 9. Chrome UI setelah balasan disaring
ok('chrome disaring', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: 'Siap!', role: 'assistant' },
    { t: 'Salin', role: 'unknown' }],
  tail: '', generating: false,
}, base, SENT) === 'Siap!');

// 10. Keputusan selesai: stabil pendek / generating nyangkut / batas keras
const t0 = 100000;
ok('belum stabil = lanjut', !decideCompletion(
  { candidate: 'x', lastChangeAt: t0, now: t0 + 500, generating: false, deadline: t0 + 90000 }).done);
ok('stabil 1,6dtk tanpa generating = selesai', decideCompletion(
  { candidate: 'x', lastChangeAt: t0, now: t0 + 1700, generating: false, deadline: t0 + 90000 }).done);
ok('stabil 2,4dtk walau generating nyangkut = selesai', decideCompletion(
  { candidate: 'x', lastChangeAt: t0, now: t0 + 2500, generating: true, deadline: t0 + 90000 }).done);
const cap = decideCompletion(
  { candidate: 'parsial', lastChangeAt: t0, now: t0 + 90000, generating: true, deadline: t0 + 90000 });
ok('batas keras 90dtk = selesai timeout', cap.done && cap.timedOut);
ok('tanpa kandidat sebelum deadline = lanjut', !decideCompletion(
  { candidate: null, lastChangeAt: 0, now: t0, generating: true, deadline: t0 + 90000 }).done);

// --- Tes perbaikan v0.3.3+: daftar sesi / area sidebar / batas panjang ---

const SESSION_LIST_MULTILINE = [
  'Hari ini',
  'Perbaiki bug Chat Utama',
  'Desain tema Neo Brutal',
  'Diskusi fitur v0.4.0',
  'Kemarin',
  'Broadcast sesi baru',
  'Review kode Electron',
].join('\n');

const SESSION_LIST_BLOCKS = [
  { t: 'Hari ini', role: 'unknown' },
  { t: 'Perbaiki bug Chat Utama', role: 'unknown' },
  { t: 'Desain tema Neo Brutal', role: 'unknown' },
  { t: 'Kemarin', role: 'unknown' },
  { t: 'Broadcast sesi baru', role: 'unknown' },
  { t: 'Review kode Electron', role: 'unknown' },
];

// 11a. Snapshot hanya berisi blok daftar sesi (multi-baris) -> null
ok('blok daftar sesi multi-baris ditolak (null)', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: SESSION_LIST_MULTILINE, role: 'unknown' }],
  tail: '', generating: true,
}, base, SENT) === null);

// 11b. Snapshot berisi urutan blok daftar sesi terpisah (tiap judul 1 blok) -> null
ok('urutan blok daftar sesi terpisah ditolak (null)', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    ...SESSION_LIST_BLOCKS],
  tail: '', generating: true,
}, base, SENT) === null);

// 11c. Blok berasal dari area sidebar/nav/sesi/header/komposer ditolak walau teksnya pendek
ok('blok area sidebar/nav/sesi/header/komposer ditolak', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: 'Diskusi penting kemarin', role: 'unknown', area: 'sidebar' },
    { t: 'Menu Utama', role: 'unknown', area: 'nav' },
    { t: 'Daftar percakapan', role: 'unknown', area: 'sessions' },
    { t: 'HaeMuse Header', role: 'unknown', area: 'header' },
    { t: 'Draft di kotak ketik', role: 'unknown', area: 'composer' },
    { t: 'Di luar main', role: 'unknown', inMain: false }],
  tail: '', generating: true,
}, base, SENT) === null);

// 11d. Daftar sesi terlipat satu baris & pola banyak judul pendek tanpa tanggal -> ditolak
ok('daftar sesi satu baris ditolak', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: 'Sesi baru Hari ini Perbaiki bug Chat Utama Desain tema Kemarin Broadcast sesi 7 hari terakhir Setup repo', role: 'unknown' }],
  tail: '', generating: true,
}, base, SENT) === null);

ok('deretan judul pendek tanpa tanggal ditolak', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    {
      t: [
        'Perbaiki bug Chat Utama',
        'Desain tema Neo Brutal',
        'Diskusi fitur v0.4.0',
        'Broadcast sesi baru',
        'Review kode Electron',
        'Catatan rilis v0.3.3',
      ].join('\n'),
      role: 'unknown',
    }],
  tail: '', generating: true,
}, base, SENT) === null);

// 12a. Balasan asli yang muncul SETELAH blok daftar sesi (multi-baris) tetap ketemu
const afterSessionBlock = pickReply({
  blocks: [
    { t: SESSION_LIST_MULTILINE, role: 'unknown', area: 'sidebar' },
    ...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: SESSION_LIST_MULTILINE, role: 'unknown' },
    { t: 'Halo Hafiz, ini balasan aslinya!', role: 'assistant' },
  ],
  tail: '', generating: false,
}, base, SENT);
ok('balasan asli setelah blok daftar sesi ketemu',
  afterSessionBlock === 'Halo Hafiz, ini balasan aslinya!');

// 12b. Balasan asli setelah urutan blok daftar sesi terpisah tetap ketemu (jalur posisi & baseline)
const afterSessionRun = pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    ...SESSION_LIST_BLOCKS,
    { t: 'Siap, bug Chat Utama sudah beres.', role: 'unknown' }],
  tail: '', generating: false,
}, base, SENT);
ok('balasan asli setelah urutan blok daftar sesi ketemu',
  afterSessionRun === 'Siap, bug Chat Utama sudah beres.');

const afterSessionBaseline = pickReply({
  blocks: [...base.blocks,
    ...SESSION_LIST_BLOCKS,
    { t: 'Balasan lewat jalur baseline tetap ketemu.', role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT);
ok('balasan asli setelah daftar sesi via jalur baseline ketemu',
  afterSessionBaseline === 'Balasan lewat jalur baseline tetap ketemu.');

// 12c. Balasan asli berupa daftar poin markdown & kode tidak salah ditolak
const bulletReply = [
  'Berikut langkah perbaikan:',
  '1. Batasi selector ke kontainer chat',
  '2. Kecualikan sidebar dan nav',
  '3. Deteksi daftar sesi',
  '4. Potong balasan sangat panjang',
  '5. Jalankan semua tes',
].join('\n');
ok('balasan daftar poin markdown tidak salah ditolak', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: bulletReply, role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT) === bulletReply);

// 13a. Balasan sangat panjang dipotong ke batas wajar + catatan
const hugeReply = 'Ini adalah isi balasan panjang yang sah dari asisten. '.repeat(600); // > 32.000 karakter
const capped = pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: hugeReply, role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT);
ok('balasan sangat panjang dipotong batas wajar + catatan',
  typeof capped === 'string' &&
  capped.length <= MAX_REPLY_CHARS &&
  capped.startsWith('Ini adalah isi balasan panjang') &&
  /dipotong/i.test(capped));

// 13b. Balasan panjang tapi masih di bawah batas tidak dipotong
const normalLong = 'Penjelasan detail yang masih wajar. '.repeat(100).trim();
const uncapped = pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: normalLong, role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT);
ok('balasan di bawah batas tidak dipotong',
  uncapped === normalLong && !/dipotong/i.test(uncapped));

// --- Tes perbaikan v0.4.0-hotfix: kasus 12 Des 2026 20:49 WIB ---
// "hai halo" terkirim & terbalas di aplikasi Muse, tapi 90 detik tidak
// tertangkap sama sekali di Chat Utama (semua jalur gagal total).

const SENT_LONG = '[Chat Utama HaeMuse] Konteks singkat sebelumnya:\n- Hafiz: hai\n- Muse Ceo: Halo!\n\nPesan sekarang:\nhai halo';

// 14a. Gema terpecah per baris (prompt panjang satu baris per blok) -> balasan ketemu (jalur A2)
ok('gema terpecah per baris tetap ketemu', pickReply({
  blocks: [...base.blocks,
    { t: '[Chat Utama HaeMuse] Konteks singkat sebelumnya:', role: 'unknown' },
    { t: '- Hafiz: hai', role: 'unknown' },
    { t: '- Muse Ceo: Halo!', role: 'unknown' },
    { t: 'Pesan sekarang:', role: 'unknown' },
    { t: 'hai halo', role: 'unknown' },
    { t: 'Halo Hafiz! Ada yang bisa kubantu?', role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT_LONG) === 'Halo Hafiz! Ada yang bisa kubantu?');

// 14b. Blok kosong, ekor berisi prompt panjang + balasan -> ketemu via jarum baris terakhir (jalur C)
ok('ekor prompt panjang ketemu via baris terakhir', pickReply({
  blocks: [],
  tail: 'obrolan lama [Chat Utama HaeMuse] Konteks singkat sebelumnya: - Hafiz: hai Pesan sekarang: hai halo Halo Hafiz, siap! Kirim pesan',
  generating: false,
}, { blocks: [], tail: 'obrolan lama' }, SENT_LONG) === 'Halo Hafiz, siap!');

// 14c. Balasan menduplikasi teks balasan lama & gema tak ketemu -> ketemu via blok tambahan di akhir (jalur D)
ok('balasan duplikat teks lama ketemu via blok tambahan', pickReply({
  blocks: [...base.blocks,
    { t: 'Halo, ini balasan lama.', role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT) === 'Halo, ini balasan lama.');

// 14d. Jalur D tidak boleh mengembalikan daftar sesi yang menempel di akhir
ok('jalur D menolak daftar sesi di akhir', pickReply({
  blocks: [...base.blocks, ...SESSION_LIST_BLOCKS],
  tail: '', generating: true,
}, base, SENT) === null);

// 14e. Balasan asisten yang mengutip sapaan user ("Hai halo juga!") bukan gema -> tetap tampil
ok('balasan pengutip sapaan bukan gema', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: 'Hai halo juga, Hafiz!', role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT) === 'Hai halo juga, Hafiz!');

// --- Tes perbaikan v0.4.2-hotfix (bug 2): dump riwayat/summary panjang ---
// Screenshot 12 Des 2026 22:55 WIB: slot Ceo menampilkan dump ringkasan
// kerja Muse #1 ("Muse sedang bekerja 16 tugas terjadwal ... 22.45 ...")
// sebagai "balasan", sementara Axiom menampilkan balasan asli yang pendek.
// Dump = prosa panjang berkalimat + stempel jam "22.45" (titik, bukan
// titik-dua) + penanda jadwal — jadi lolos dari filter daftar sesi.

const DUMP = [
  'Muse sedang bekerja 16 tugas terjadwal dan semuanya terpantau dari Chat Utama ini.',
  'Pantau job NEAR untuk Hae AI dalam 14 menit, lalu cek lagi setiap 15 menit kalau belum ada yang baru.',
  'Setiap 15 menit cek job baru di NEAR Market dan bid job USDC kecil kalau memang layak dikerjakan.',
  'Jaga RAM >= 1 GB setiap 30 menit dengan cron jaga-ram-1gb, target available 2 GB supaya VM tidak lemot.',
  'Pantau bounty BaseBounty setiap jam dan Execution Market setiap jam, diam saja kalau tidak ada yang baru.',
  'Pantau Frantic setiap jam untuk bounty baru, dan cek saldo TokenHarbour setiap pagi hari sebelum kerja.',
  'Verified logo probe results for HaeMuse 22.45 dan cek versi live HaeMuse di Mac sudah 0.4.2.',
  'Perbaiki bug Chat Utama slot Ceo 22.19 dan explain Muse usage page 22.19 ke Hafiz lewat WhatsApp.',
  'Inspected HaeMuse quota code and tests 22.16, lalu update CHANGELOG v0.4.2 22.10 dengan hasil lengkap.',
  'Jalankan semua tes reply 22.05 dan perbaiki regex tema prism pill 21.40 yang sempat salah match.',
  'Cek kuota Muse Ceo dari halaman Usage 21.32 dan broadcast sesi baru ke semua akun 21.20.',
  'Perbaiki strip 9 logo provider 21.05 dan cek saldo Pintu USDC Base 20.48 sebelum tidur.',
  'Update TODO bug kuota tidak terdeteksi 20.30 dan ringkasan mingguan storage VM 20.15 sudah beres.',
  'Ringkasan kerja hari ini selesai 21.58 dan semua cron pantau bounty tetap jalan normal sampai besok.',
  'Pantau job NEAR untuk Hae AI dalam 14 menit, setiap 15 menit cek lagi dan catat hasilnya di log.',
  'Jaga RAM >= 1 GB setiap 30 menit, kalau di bawah 1 GB jalankan MEMORY-JANITOR Phase 4 otomatis.',
  'Verified logo probe results for HaeMuse 22.45 dan cek versi live HaeMuse di Mac sudah 0.4.2.',
  'Perbaiki bug Chat Utama slot Ceo 22.19 dan explain Muse usage page 22.19 ke Hafiz lewat WhatsApp.',
  'Inspected HaeMuse quota code and tests 22.16, lalu update CHANGELOG v0.4.2 22.10 dengan hasil lengkap.',
  'Jalankan semua tes reply 22.05 dan perbaiki regex tema prism pill 21.40 yang sempat salah match.',
].join('\n');
const SHORT_REPLY = 'Siap, Hafiz! Sudah normal sekarang.';

// 15a. Dump + balasan asli pendek, gema tidak ketemu (jalur B) -> balasan pendek, bukan dump
ok('dump + balasan pendek via jalur B = balasan pendek', pickReply({
  blocks: [...base.blocks,
    { t: DUMP, role: 'assistant' },
    { t: SHORT_REPLY, role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT) === SHORT_REPLY);

// 15b. Dump berisi marker + jarum pesan, belum ada balasan asli -> null (dump bukan gema)
ok('dump berisi marker+jarum bukan gema (null)', pickReply({
  blocks: [...base.blocks,
    { t: `[Chat Utama HaeMuse] hai selamat siang gaiss\n${DUMP}`, role: 'unknown' }],
  tail: '', generating: true,
}, base, SENT) === null);

// 15c. Hanya dump, belum ada balasan -> null (bukan balasan palsu)
ok('dump saja tanpa balasan = null', pickReply({
  blocks: [...base.blocks, { t: DUMP, role: 'assistant' }],
  tail: '', generating: true,
}, base, SENT) === null);

// 15d. Dump SEBELUM gema, setelah gema cuma daftar sesi -> null (jalur B tidak bocor ke belakang)
ok('dump sebelum gema + daftar sesi sesudah gema = null', pickReply({
  blocks: [...base.blocks,
    { t: DUMP, role: 'assistant' },
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: 'Hari ini\nPerbaiki bug Chat Utama\nDesain tema Neo Brutal\nDiskusi fitur v0.4.0\nKemarin\nBroadcast sesi baru', role: 'unknown' }],
  tail: '', generating: true,
}, base, SENT) === null);

// 15e. Ekor <main> berisi dump + jarum di tengah, tanpa balasan -> null (jalur C)
const tailDump = 'obrolan lama ' + DUMP.split('\n').slice(0, 7).join(' ') +
  ' [Chat Utama HaeMuse] hai selamat siang gaiss ' + DUMP.split('\n').slice(7).join(' ');
ok('ekor berisi dump + jarum tanpa balasan = null', pickReply({
  blocks: [],
  tail: tailDump,
  generating: true,
}, { blocks: [], tail: 'obrolan lama' }, SENT) === null);

// 15f. Balasan asli panjang yang sah tetap tampil (tidak salah dianggap dump):
// sesudah gema terkonfirmasi, daftar tugas terjadwal + beberapa stempel jam
// adalah isi balasan yang sah — jalur A percaya posisi, bukan isi.
const legitLongReply = [
  'Berikut jadwal pantau yang sedang jalan di akun ini:',
  'Pantau job NEAR untuk Hae AI dalam 14 menit, lalu cek lagi setiap 15 menit.',
  'Jaga RAM >= 1 GB setiap 30 menit, target available 2 GB.',
  'Terakhir dicek 22.45 dan semuanya normal, tidak ada job baru.',
  'Kalau ada job baru nanti kuberi tahu langsung di sini.',
].join('\n');
ok('balasan panjang sah sesudah gema tetap tampil', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: legitLongReply, role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT) === legitLongReply);

// 15g. Blok riwayat ditempel dengan >= 2 marker Chat Utama tidak pernah jadi balasan
const pastedHistory = '[Chat Utama HaeMuse] hai\nBalasan lama pertama.\n[Chat Utama HaeMuse] lanjut\nBalasan lama kedua.';
ok('riwayat ditempel 2 marker bukan balasan', pickReply({
  blocks: [...base.blocks, { t: pastedHistory, role: 'unknown' }],
  tail: '', generating: true,
}, base, SENT) === null);

// --- Tes perbaikan v0.4.4-hotfix (bug 3): dump keambil setelah "Bersihkan riwayat" ---
// Screenshot 12 Des 2026 23:12 WIB: setelah klik "Bersihkan riwayat", slot
// Ceo menampilkan dump riwayat ("23.09 Track companion pixel stacking ...")
// sebagai balasan. Penyebab: baseline snapshot KOSONG (cold load view /
// loaded=false) membuat pickReply buta — gema role 'user' lama dikira gema
// baru dan semua blok sesudahnya (termasuk dump) diambil dengan
// trustPosition:true. Tes di bawah memakai thread panjang dengan dump di
// dekat akhir, seperti percakapan Ceo yang sebenarnya.
const SENT_CLEAR = '[Chat Utama HaeMuse] cek lagi dong';
const SHORT_CLEAR = 'Siap, sudah dicek — semuanya normal.';
function longThread() {
  const blocks = [];
  for (let i = 0; i < 13; i++) {
    blocks.push({ t: `Anda: [Chat Utama HaeMuse] pesan lama ${i}`, role: 'user' });
    blocks.push({ t: `Balasan lama ${i}.`, role: 'assistant' });
  }
  blocks.push({ t: DUMP, role: 'assistant' });
  blocks.push({ t: 'Oke siap.', role: 'assistant' });
  return blocks;
}

// 16a. Baseline null + gema baru belum render -> null (BUKAN dump).
// Sebelum fix: mengembalikan 1976 karakter (balasan lama + dump + "Oke siap.").
ok('baseline null + gema baru belum render = null (bukan dump)', pickReply({
  blocks: longThread(), tail: '', generating: true,
}, null, SENT_CLEAR) === null);

// 16b. Baseline { blocks: [] } sama -> null.
ok('baseline blok kosong + gema baru belum render = null', pickReply({
  blocks: longThread(), tail: '', generating: true,
}, { blocks: [], tail: '' }, SENT_CLEAR) === null);

// 16c. Baseline null + gema baru (teks cocok) + balasan pendek -> balasan pendek.
ok('baseline null + gema baru + balasan pendek ketemu', pickReply({
  blocks: [...longThread(),
    { t: `Anda: ${SENT_CLEAR}`, role: 'user' },
    { t: SHORT_CLEAR, role: 'assistant' }],
  tail: '', generating: false,
}, null, SENT_CLEAR) === SHORT_CLEAR);

// 16d. Baseline null + gema baru + balasan sah panjang -> tetap tampil
// (filter dump tetap jalan, tapi balasan sah bukan dump jadi lolos).
ok('baseline null + gema baru + balasan sah panjang tetap tampil', pickReply({
  blocks: [...longThread(),
    { t: `Anda: ${SENT_CLEAR}`, role: 'user' },
    { t: legitLongReply, role: 'assistant' }],
  tail: '', generating: false,
}, null, SENT_CLEAR) === legitLongReply);

// 16e. Baseline null + gema baru + balasan BERBENTUK dump -> null
// (trustPosition dimatikan kalau baseline kosong).
ok('baseline null + gema baru + balasan dump-shaped = null', pickReply({
  blocks: [...longThread(),
    { t: `Anda: ${SENT_CLEAR}`, role: 'user' },
    { t: DUMP, role: 'assistant' }],
  tail: '', generating: false,
}, null, SENT_CLEAR) === null);

// 16f. Alur yang dilaporkan: kirim -> Bersihkan riwayat -> kirim lagi.
// Baseline = thread panjang sebelum kirim ke-2; snapshot = jendela bergeser
// + gema baru + balasan baru -> balasan baru, bukan dump.
ok('kirim -> clear -> kirim lagi = balasan baru', pickReply({
  blocks: [...longThread().slice(2),
    { t: `Anda: ${SENT_CLEAR}`, role: 'user' },
    { t: SHORT_CLEAR, role: 'assistant' }],
  tail: '', generating: false,
}, { blocks: longThread(), tail: '', generating: false }, SENT_CLEAR) === SHORT_CLEAR);

// 16g. Baseline null + gema baru terpecah per kata (jalur A2) + balasan -> balasan.
ok('baseline null + gema terpecah (A2) + balasan ketemu', pickReply({
  blocks: [...longThread(),
    { t: '[Chat Utama HaeMuse]', role: 'unknown' },
    { t: 'cek', role: 'unknown' },
    { t: 'lagi dong', role: 'unknown' },
    { t: 'Siap, dicek!', role: 'assistant' }],
  tail: '', generating: false,
}, null, SENT_CLEAR) === 'Siap, dicek!');

// --- Tes perbaikan v0.4.4 (bug 13 Des 07:49 WIB): Axiom bangun dari tidur,
// cold load SPA me-render riwayat bertahap — baseline SEPARUH (cuma blok
// pertama) + polling sebelum balasan baru render mengembalikan dump
// riwayat lama sebagai "balasan" (jalur D: awalan sama persis, blok
// "tambahan" dikira baru padahal riwayat lama yang baru ter-render).
const SENT_WAKE = '[Chat Utama HaeMuse] pagi, silahkan tambah ke sumber urip 7 acak sekarang';
const OLD_WAKE = [
  { t: 'tolong refill followers JualFollowers 1000', role: 'user' },
  { t: 'CS nya slow respon banget', role: 'user' },
  { t: 'Doraemon lucu banget wkwk', role: 'assistant' },
  { t: 'oke nanti ku cek', role: 'assistant' },
  { t: 'makasih ya', role: 'user' },
];
const ECHO_WAKE = { t: SENT_WAKE, role: 'user' };
const NEW_WAKE = { t: 'Pagi! Sudah ditambah 7 acak ke Sumber Urip.', role: 'assistant' };
const tailOf = (bs) => bs.map((b) => b.t).join('\n');
const partialBaseWake = { blocks: [OLD_WAKE[0]], tail: tailOf([OLD_WAKE[0]]) };
const liveNoReplyWake = { blocks: [...OLD_WAKE, ECHO_WAKE], tail: tailOf([...OLD_WAKE, ECHO_WAKE]), generating: false };
const liveReplyWake = { blocks: [...OLD_WAKE, ECHO_WAKE, NEW_WAKE], tail: tailOf([...OLD_WAKE, ECHO_WAKE, NEW_WAKE]), generating: false };
// Baseline separuh + balasan belum render -> null (polling menunggu),
// BUKAN dump riwayat lama.
ok('wake: baseline separuh + belum ada balasan -> null, bukan dump lama',
  pickReply(liveNoReplyWake, partialBaseWake, SENT_WAKE) === null);
// Baseline separuh + balasan baru sudah render -> balasan baru saja.
ok('wake: baseline separuh + balasan baru -> balasan baru',
  pickReply(liveReplyWake, partialBaseWake, SENT_WAKE) === 'Pagi! Sudah ditambah 7 acak ke Sumber Urip.');
// Baseline stabil (riwayat lengkap) + balasan baru -> balasan baru.
const fullBaseWake = { blocks: OLD_WAKE, tail: tailOf(OLD_WAKE) };
ok('wake: baseline stabil + balasan baru -> balasan baru',
  pickReply(liveReplyWake, fullBaseWake, SENT_WAKE) === 'Pagi! Sudah ditambah 7 acak ke Sumber Urip.');
// baselineSignature: snapshot separuh vs lengkap beda; dua snapshot
// lengkap yang sama tandanya sama (kriteria stabil main.js).
ok('wake: signature beda saat riwayat masih mengalir masuk',
  baselineSignature(partialBaseWake) !== baselineSignature(fullBaseWake));
ok('wake: signature sama untuk dua snapshot lengkap identik',
  baselineSignature(fullBaseWake) === baselineSignature({ blocks: OLD_WAKE, tail: tailOf(OLD_WAKE) }));
ok('wake: signature snapshot kosong/tanpa blok = none',
  baselineSignature({ blocks: [] }) !== baselineSignature(fullBaseWake) &&
  baselineSignature(null) === 'none');

// --- Tes perbaikan v0.4.6 (bug live 13 Des 2026 10:30 WIB, v0.4.5):
// Axiom tampil dump riwayat lama LAGI ---
// Hafiz kirim "tambah 6 acak lagi sekarang" ke Axiom (10:30 WIB); pesan
// MASUK ke Axiom (balasan baru di web: "Yang ini masuk kok ke AXIOM..."),
// tapi slot HaeMuse menampilkan balasan baru + deretan sapaan lama
// ("Hai juga. Belum tidur? ... Haloo, AXIOM di sini. Ada apa?") sebagai
// "balasan". Varian bug wake-baseline/clear-history — tapi dump ini LEBIH
// PENDEK (~600 karakter, tanpa stempel jam / penanda jadwal) sehingga
// isHistoryDump (ambang 1000 karakter) BUTA terhadapnya, dan karena dump
// terpecah jadi banyak blok kecil, cek per-blok juga tidak menangkapnya.
// Akar: (1) isHistoryDump buta terhadap dump sapaan pendek; (2) jalur A
// percaya posisi (trustPosition) dan pickReply tidak pernah memeriksa
// kandidat GABUNGAN sebagai dump; (3) jalur B tanpa jangkar gema
// mengembalikan blok riwayat lama yang baru ter-render saat baseline
// tidak lengkap. Fix: detektor dump sapaan (isGreetingHistoryDump) +
// buang item/blok sapaan (dropGreetingHistoryItems) + pengaman akhir
// sanitizeJoined di semua jalur + baseline harus DOM-tenang (main.js).
const SENT_LIVE = '[Chat Utama HaeMuse] tambah 6 acak lagi sekarang';
const NEW_LIVE = 'Yang ini masuk kok ke AXIOM. Aku terima dua pesanmu jam 11:26: "hai lagi" sama "di axiom kayaknya eror deh karena ga masuk ke sini. chatnya". Kalau ada broadcast sebelumnya yang nggak nyampe, kirim ulang aja isinya, langsung aku kerjakan dari sini.';
const GREET_LIVE = [
  'Hai juga. Belum tidur? Ada yang mau dikerjakan malam ini?',
  'Hai, selamat malam juga. Gimana harimu?',
  'Bisa dong. Kamu mau dibantu apa?',
  '2.',
  '3.',
  '4.',
  'Halo, selamat pagi juga. Udah sarapan belum?',
  'Siap dong. Hari ini mau mulai dari tugas apa?',
  'Hai juga. Gas, ada tugas apa pagi ini?',
  'Haloo, AXIOM di sini. Ada apa?',
].map((t) => ({ t, role: 'assistant' }));
const OLD_LIVE = { t: 'Oke, sudah ditambah 6 acak sebelumnya.', role: 'assistant' };

// 17a. Jalur A: balasan baru + sapaan lama sesudah gema -> balasan baru saja.
ok('live 10:30: jalur A balasan baru + sapaan lama = balasan baru saja', pickReply({
  blocks: [{ t: `Anda: ${SENT_LIVE}`, role: 'user' }, { t: NEW_LIVE, role: 'assistant' }, ...GREET_LIVE],
  tail: '', generating: false,
}, { blocks: [...GREET_LIVE, OLD_LIVE], tail: '' }, SENT_LIVE) === NEW_LIVE);

// 17b. Jalur B: polling awal, gema belum render, baseline tidak lengkap,
// belum ada balasan baru -> null (BUKAN dump sapaan).
ok('live 10:30: polling awal tanpa balasan = null, bukan dump sapaan', pickReply({
  blocks: [...GREET_LIVE, OLD_LIVE],
  tail: '', generating: true,
}, { blocks: [OLD_LIVE], tail: '' }, SENT_LIVE) === null);

// 17c. Jalur B: gema belum render tapi balasan baru sudah ada -> balasan baru saja.
ok('live 10:30: jalur B balasan baru tanpa gema = balasan baru saja', pickReply({
  blocks: [...GREET_LIVE, OLD_LIVE, { t: NEW_LIVE, role: 'assistant' }],
  tail: '', generating: false,
}, { blocks: [OLD_LIVE], tail: '' }, SENT_LIVE) === NEW_LIVE);

// 17d. Satu blok kontainer berisi balasan baru + sapaan lama -> balasan baru saja.
ok('live 10:30: satu blok kontainer balasan + sapaan = balasan baru saja', pickReply({
  blocks: [
    { t: `Anda: ${SENT_LIVE}`, role: 'user' },
    { t: [NEW_LIVE, ...GREET_LIVE.map((g) => g.t)].join('\n'), role: 'assistant' },
  ],
  tail: '', generating: false,
}, { blocks: [...GREET_LIVE, OLD_LIVE], tail: '' }, SENT_LIVE) === NEW_LIVE);

// 17e. Hanya dump sapaan (tanpa balasan baru) -> null.
ok('live 10:30: hanya dump sapaan tanpa balasan = null', pickReply({
  blocks: [...GREET_LIVE, OLD_LIVE],
  tail: '', generating: true,
}, { blocks: [OLD_LIVE], tail: '' }, SENT_LIVE) === null);

// 17f. Balasan sapaan yang sah tetap tampil (tidak ikut terbuang):
// "Hai halo juga, Hafiz!" cuma 1 blok, bukan deretan riwayat.
ok('live 10:30: balasan sapaan sah 1 blok tetap tampil', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT}`, role: 'user' },
    { t: 'Hai halo juga, Hafiz!', role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT) === 'Hai halo juga, Hafiz!');

// 17g. Balasan tugas yang diawali sapaan tidak salah dianggap dump:
// "Pagi! Sudah ditambah 7 acak ke Sumber Urip." memuat kata isi tugas.
ok('live 10:30: balasan tugas berawalan sapaan tetap tampil', pickReply({
  blocks: [...base.blocks,
    { t: `Anda: ${SENT_WAKE}`, role: 'user' },
    { t: 'Pagi! Sudah ditambah 7 acak ke Sumber Urip.', role: 'assistant' }],
  tail: '', generating: false,
}, base, SENT_WAKE) === 'Pagi! Sudah ditambah 7 acak ke Sumber Urip.');

// 17h. Kasus Ceo (10:49 WIB, riwayat LEBIH PANJANG dari Axiom):
// Urutan DOM asli: riwayat lama dulu, lalu gema, lalu balasan baru.
// Ceo punya riwayat lebih banyak (balasan lama + sapaan lama) —
// fix yang sama harus berlaku, karena pickReply tidak mengenal nama akun.
const CEO_OLD = [
  { t: 'Oke, di CEO masuk normal sih Hafiz.', role: 'assistant' },
  { t: 'Pesan disinkronkan dari WhatsApp.', role: 'assistant' },
  { t: 'Hai juga. Belum tidur? Ada yang mau dikerjakan malam ini?', role: 'assistant' },
  { t: 'Hai, selamat malam juga. Gimana harimu?', role: 'assistant' },
  { t: 'Bisa dong. Kamu mau dibantu apa?', role: 'assistant' },
  { t: '2.', role: 'assistant' },
  { t: '3.', role: 'assistant' },
  { t: '4.', role: 'assistant' },
  { t: 'Halo, selamat pagi juga. Udah sarapan belum?', role: 'assistant' },
  { t: 'Siap dong. Hari ini mau mulai dari tugas apa?', role: 'assistant' },
  { t: 'Haloo, CEO di sini. Ada apa?', role: 'assistant' },
];
const CEO_NEW = 'Pagi! Sudah ditambah 6 acak ke Sumber Urip.';
ok('live 10:49: Ceo riwayat panjang = balasan baru saja', pickReply({
  blocks: [...CEO_OLD, { t: `Anda: ${SENT_LIVE}`, role: 'user' }, { t: CEO_NEW, role: 'assistant' }],
  tail: '', generating: false,
}, { blocks: [...CEO_OLD, OLD_LIVE], tail: '' }, SENT_LIVE) === CEO_NEW);
// Ceo cold load: baseline cuma separuh riwayat, sisanya mengalir masuk
// SEBELUM gema — harus tetap null / balasan baru saja, bukan dump lama.
ok('live 10:49: Ceo baseline separuh, riwayat mengalir = null', pickReply({
  blocks: [...CEO_OLD, OLD_LIVE],
  tail: '', generating: true,
}, { blocks: CEO_OLD.slice(0, 3), tail: '' }, SENT_LIVE) === null);
ok('live 10:49: Ceo baseline separuh + balasan baru = balasan baru saja', pickReply({
  blocks: [...CEO_OLD, OLD_LIVE, { t: `Anda: ${SENT_LIVE}`, role: 'user' }, { t: CEO_NEW, role: 'assistant' }],
  tail: '', generating: false,
}, { blocks: CEO_OLD.slice(0, 3), tail: '' }, SENT_LIVE) === CEO_NEW);

// --- Tes perbaikan audit v0.4.6 (13 Des 2026 ~11:10 WIB): celah yang
// lolos dari fix 10:30 + 10:49 WIB ---
// Fix 10:49 hanya menjaga jalur B dan D (skip kalau tak ada jangkar gema
// + generating). TAPI jalur A jalan DULUAN dan tidak dijaga: baseline
// SEPARUH (cold load, render jeda >1,2 dtk sehingga gate "tenang" lolos)
// membuat hitungan gema undercount — gema LAMA role-'user' dikira gema
// baru, lalu semua blok sesudahnya (riwayat lama BUKAN sapaan, mis.
// "Oke, di CEO masuk normal sih Hafiz.") dikembalikan sebagai "balasan"
// selagi generating=true. Jalur C juga tak dijaga: lastIndexOf jarum di
// tail menemukan kemunculan LAMA kalau pesan diulang. Repro sebelum fix:
// GAP1 mengembalikan "Oke, di CEO masuk normal sih Hafiz.\n\nPesan
// disinkronkan dari WhatsApp.", GAP2 mengembalikan "Oke, sudah ditambah
// 6 acak sebelumnya." — keduanya padahal gema baru belum render.
// Fix: selama generating, SEMUA jalur hanya percaya jangkar gema yang
// TEKSNYA cocok (atau jendela gema terpecah yang berjangkar jarum);
// kalau tidak ada jangkar teks, pickReply mengembalikan null dan polling
// menunggu. Kalau generating sudah false, perilaku lama tetap berlaku.
const OLD18 = [
  { t: 'Anda: [Chat Utama HaeMuse] hai halo', role: 'user' },
  { t: 'Hai juga, Hafiz! Ada yang bisa kubantu?', role: 'assistant' },
  { t: 'Anda: [Chat Utama HaeMuse] cek kuota dong', role: 'user' },
  { t: 'Oke, di CEO masuk normal sih Hafiz.', role: 'assistant' },
  { t: 'Pesan disinkronkan dari WhatsApp.', role: 'assistant' },
];
const PARTIAL18 = { blocks: OLD18.slice(0, 3), tail: '' };

// 18a. Jalur A: baseline separuh + gema LAMA + generating, gema baru belum
// render -> null (BUKAN riwayat lama).
ok('audit 11:10: jalur A gema lama + baseline separuh + generating = null', pickReply({
  blocks: [...OLD18], tail: '', generating: true,
}, PARTIAL18, SENT_LIVE) === null);

// 18b. Legit streaming tetap jalan: baseline separuh + gema BARU berteks
// cocok + balasan parsial + generating -> balasan parsial tampil.
ok('audit 11:10: streaming dgn gema baru berteks cocok tetap tampil', pickReply({
  blocks: [...OLD18,
    { t: `Anda: ${SENT_LIVE}`, role: 'user' },
    { t: 'Siap, lagi ditambah...', role: 'assistant' }],
  tail: '', generating: true,
}, PARTIAL18, SENT_LIVE) === 'Siap, lagi ditambah...');

// 18c. Jalur C: pesan DIULANG, jarum sudah ada di tail lama, gema baru
// belum render, generating -> null (BUKAN balasan lama).
ok('audit 11:10: jalur C jarum lama di tail + generating = null', pickReply({
  blocks: [],
  tail: 'Anda: [Chat Utama HaeMuse] tambah 6 acak lagi sekarang Oke, sudah ditambah 6 acak sebelumnya. Kirim pesan',
  generating: true,
}, { blocks: [], tail: 'obrolan lama' }, SENT_LIVE) === null);

// 18d. Jalur C tetap jalan kalau sudah tenang: tail berisi kemunculan lama
// DAN gema baru (teks sama, diulang) + generating=false -> balasan BARU.
ok('audit 11:10: jalur C tenang + gema baru = balasan baru', pickReply({
  blocks: [],
  tail: 'Anda: [Chat Utama HaeMuse] tambah 6 acak lagi sekarang Oke, sudah ditambah 6 acak sebelumnya. '
    + 'Anda: [Chat Utama HaeMuse] tambah 6 acak lagi sekarang Pagi! Sudah ditambah 6 acak ke Sumber Urip. Kirim pesan',
  generating: false,
}, { blocks: [], tail: 'obrolan lama' }, SENT_LIVE) === 'Pagi! Sudah ditambah 6 acak ke Sumber Urip.');

// 18e. Jalur B/D: baseline LENGKAP (jadi jalur A lewat karena hitungan
// gema sama) + blok lama mengalir masuk sesudah gema lama + generating
// -> null (jangkar role-only tidak dihitung selama generating).
ok('audit 11:10: jalur B/D jangkar lama + generating = null', pickReply({
  blocks: [...OLD18, { t: 'Balasan lama tambahan.', role: 'assistant' }],
  tail: '', generating: true,
}, { blocks: [...OLD18], tail: '' }, SENT_LIVE) === null);

// 18f. Sama seperti 18e tapi sudah tenang (generating=false) -> blok
// tambahan memang baru vs baseline, tetap tampil (17c).
ok('audit 11:10: jalur B/D tenang = blok tambahan tampil', pickReply({
  blocks: [...OLD18, { t: 'Balasan lama tambahan.', role: 'assistant' }],
  tail: '', generating: false,
}, { blocks: [...OLD18], tail: '' }, SENT_LIVE) === 'Balasan lama tambahan.');

console.log(`\nSemua ${n} tes lolos.`);
