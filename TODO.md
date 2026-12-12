# HaeMuse — daftar perbaikan berikutnya (12 Des 2026)
- [ ] Chat Utama: balasan delay vs aplikasi Muse — polling dibuat jauh lebih cepat / deteksi streaming biar muncul hampir seketika. (Hafiz: masukin list, jangan langsung update, cek fitur lain dulu)
- [ ] Broadcast "+ Sesi baru" stuck di status mengirim (tes 12 Des 2026 08:53 WIB, Muse Ceo) — perbaiki selector tombol sesi baru + timeout/error yang jelas, jangan menggantung.
- [ ] Broadcast ke sesi yang sudah ada juga stuck mengirim (12 Des 2026 08:55 WIB) — regresi dari logika pemilihan sesi v0.2.0; daftar sesi berhasil dimuat. Pastikan jalur default (sesi aktif) kembali seperti v0.1.0 yang terbukti jalan, pemilihan sesi jangan memblokir pengiriman.
- Update 12 Des 2026 09:52 WIB: broadcast ke sesi yang sudah ada TERNYATA BISA (2/2 terkirim), hanya kadang lambat saat mengirim. Optimalkan jeda tetap di kode (tunggu render/klik sesi) + indikator progres per akun.

## v0.3.0 (12 Des 2026) — semua di atas DIBERESKAN
- [x] Chat Utama: polling 0,7 dtk (bisa diatur), balasan parsial streaming tampil langsung, penerima diproses paralel.
- [x] Broadcast "+ Sesi baru": selector diperluas (label/href/tombol + sidebar), timeout keras per langkah + total 60 dtk, error jelas per akun, tidak menggantung.
- [x] Broadcast sesi ada: jeda tetap diganti tunggu DOM siap, indikator tahap per akun (memuat/memilih sesi/mengirim).
- [x] Sistem tema + Pengaturan (versi, kredit, tema, bahasa ID/EN, kecepatan polling, auto-tidur, awalan Chat Utama). Tema bawaan: Neo Brutal (default, semi-3D), Klasik Bersih, Pastel Lembut, Tengah Malam, Senja — semua terang/gelap.
- [x] Foto per akun Muse (tambah/edit akun), tampil di sidebar/broadcast/Chat Utama.
- [x] Toggle terang/gelap animasi + animasi tekan tombol di seluruh UI.
- [x] v0.3.0 Chat Utama: balasan yang tampil adalah echo pesan user sendiri ("Anda: [Chat Utama HaeMuse] ...") — polling 0,7dtk menangkap pesan terakhir sebelum balasan asisten muncul / selector salah. Saring pesan berawalan prefix Chat Utama dan tunggu balasan asisten asli; jangan tampilkan echo. Juga timeout kirim saat slot tidur + jaringan lag: bangunkan slot dulu / naikkan batas waktu.

## v0.3.1 (12 Des 2026) — DIBERESKAN
- [x] Echo bug Chat Utama: klasifikasi role blok + saring label "Anda:"/prefix + deteksi multiset baseline; timeout slot tidur/jaringan lambat dinaikkan.
- [x] Animasi panel/modal/bubble/sidebar/tema + indikator mengirim & mengetik di Chat Utama.
- [x] Pengaturan: klik luar/Esc menutup, header lengket + tombol X.
- [x] Pemilih tema grid 2 kolom pratinjau mini; tema Liquid Glass terang/gelap.
- [x] Kredit Tentang: Dibuat oleh Muhafiz Khairi.
- [ ] v0.3.1: echo hilang, animasi mengetik jalan, TAPI deteksi balasan lambat — balasan sudah muncul di aplikasi Muse, Chat Utama masih "menunggu balasan". Percepat: tampilkan streaming partial segera, kurangi syarat stabil, cek DOM lebih agresif.

## v0.3.2 (12 Des 2026) — DIBERESKAN
- [x] Deteksi balasan Chat Utama nyangkut >2 menit: tiga jalur deteksi (posisi setelah gema / multiset / ekor <main>), blok daun saja + ekstrak balasan dari kontainer, slot ditunggu tetap render offscreen (bukan setVisible(false)), MutationObserver, parsial langsung tampil, stabil 1,6–2,4 dtk = selesai, batas keras 90 dtk tampilkan parsial + catatan, status + detik berjalan. Tes: scripts/test-reply.js 14/14.

## v0.3.3 (12 Des 2026) — DIBERESKAN
- [x] Sidebar flicker tiap pencet tombol: penyebabnya render() membangun ulang daftar akun (innerHTML) di tiap pushState + animasi itemIn replay. Fix: diff signature daftar/profil/chip/transkrip Chat Utama, animasi masuk hanya item baru (.enter), pushState di-dedupe di main.
- [x] Kirim tidak jalan kalau slot belum diklik manual: slot latar di-throttle + disembunyikan + klik kirim dianggap ok tanpa verifikasi. Fix: setBackgroundThrottling(false), slot tetap render offscreen selama kirim (broadcast + Chat Utama), tunggu composer (reload sekali kalau tidak ketemu), verifikasi pesan muncul di DOM / composer kosong + generating, retry sekali hanya kalau pesan masih di composer, status slot nyata (Memuat…/Aktif di latar/Dibangunkan untuk kirim…).
- [x] Ikon per tema dari with icons (withicons.com, MIT): Neo Brutal=brutal, Liquid Glass=liquid, Pastel Lembut=clay, Tengah Malam=chrome, Senja=gloss, Klasik Bersih=line. 15 ikon (chat, broadcast, home, reload, moon, sun, settings, plus, search, send, trash, check, close, user, edit) di renderer/icons.js, ganti seketika saat tema berubah.
- [ ] v0.3.3 Chat Utama: balasan yang tertangkap adalah daftar sesi/riwayat (judul-judul sesi) bukan isi balasan — ekstraksi harus dibatasi ke kontainer percakapan, kecualikan sidebar/nav/daftar sesi, batasi panjang wajar.
