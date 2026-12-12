# HaeMuse v0.4.0 UI Design v2 — catatan
Tanggal: 12 Des 2026. Status: mockup persetujuan, BELUM diimplementasikan.
PDF: ~/workspace/your_files/HaeMuse-v0.4.0-UI-Design-v2.pdf (10 halaman)
Mockup: mockups-v2.html · Kritik opus: opus-critique-v2.md

## Kenapa v1 gagal (verdict Hafiz: bagusan UI asli v0.3.3)
- Grammar dashboard template: sidebar + kartu KPI + chart, tanpa opini.
- Hierarki datar, semua elemen bobot sama.
- 6 tema = 6 font display + tabel token; karakter Neo Brutal dilembutkan jadi sopan.
- Warna dekoratif, bukan semantik; tekstur titik merata jadi noise.
- Physicality hilang: tombol tertekan khas aplikasi asli tidak terasa.

## Arah v2 (Muse-led, opus = kritikus)
- Identitas asli dipertahankan & dinaikkan: krem #f6f1e7, tinta #1d1d1f, border 2.5px, bayangan keras, teal #2a9d8f + amber #f4a259.
- Satu tipografi grotesque 800/900 + mono tabular buat angka. Skala dikunci, satu angka pahlawan per layar.
- Kuota jadi hero: angka mono raksasa (63%), mini-bar bergaris miring per akun, status pill chunky bekerja/diam/kuota tipis.
- Stiker/badge miring maksimal ±3°, teks tetap tegak. Warna semantik: teal=bekerja/aman, amber=peringatan, merah=manual/berbahaya.
- Tema beda bentuk/bayangan/ikon/gerak (Neo Brutal, Liquid Glass kontras dijaga, Pastel clay, Tengah Malam chrome, Senja, Klasik), layout & skala tipe sama.
- Gerak: tekan 90ms bayangan menyusut, panel 240ms, bubble pop 180ms, crossfade tema 300ms, reduced-motion dihormati.
- Layar: cover, sistem desain, utama, group chat @mention+kuota di popup, broadcast progres jujur, kuota+monitor 7 hari, auto-approve+backup, pengaturan tema, tambah/edit akun+empty state, lembar 6 tema.

## Kritik opus yang diadopsi / dicatat buat implementasi
- Satu angka 96px per layar maks; sisanya ≤40px. Slot angka tetap + fallback 72px di jendela sempit.
- Tekstur titik dibatasi area, bukan latar penuh. Palet dikunci 5 warna.
- Press state identik di semua tombol utama; baris daftar lebih tenang.
- State kosong/error/expired wajib didesain (token habis, rate limit).
- Motion budget: 3 durasi, 2 easing. Tes screenshot 50% zoom: satu titik fokus.

## Privasi
Ke bansos.gratis hanya brief desain generik UI (tanpa logika, kode, data pribadi).
3 percobaan: 524 timeout, 503, lalu sukses 1 panggilan opus-5.5. Jauh di bawah 20 RPM.
Skill dipakai langsung oleh Muse: impeccable (critique/bolder/anti-slop) + ui-ux-pro-max search.
