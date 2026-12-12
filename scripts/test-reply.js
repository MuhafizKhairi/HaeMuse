'use strict';
/* Simulasi urutan DOM Chat Utama: gema user, streaming asisten, selesai. */
const assert = require('assert');
const { pickReply, decideCompletion } = require('../reply-logic');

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

console.log(`\nSemua ${n} tes lolos.`);
