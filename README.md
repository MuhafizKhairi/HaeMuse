# HaeMuse

Aplikasi desktop macOS buat mengelola **banyak akun Muse dalam satu jendela**.
Tiap akun punya slot sendiri-sendiri (login terisolasi, tidak tercampur),
satu pesan bisa di-**broadcast** ke banyak akun sekaligus, dan ada
**Chat Utama** — satu chat bersama di mana beberapa Muse pilihanmu membaca
dan membalas di panel yang sama.

Versi saat ini: **v0.3.3** · UI Bahasa Indonesia/English · sistem tema ·
Dibuat oleh **Muhafiz Khairi**

## Fitur

- **Slot terisolasi per akun** — tiap akun memakai session partition Electron
  sendiri (`persist:hae-<id>`), jadi cookie/localStorage muse.ai benar-benar
  terpisah. Login sekali, sesi tersimpan.
- **Lazy loading + tidurkan slot** — slot hanya dimuat saat pertama dibuka.
  Tombol Tidurkan menutup slot dari RAM (login tetap aman). Penting buat
  belasan akun: yang tidak dipakai tidak makan memori. Auto-tidur bisa diatur.
- **Broadcast** — tulis satu pesan, centang akun tujuan, kirim. Per akun bisa
  dipilih sesi tujuannya: sesi aktif/terakhir (default), **＋ Sesi baru**, atau
  sesi terakhir dari daftar. Akun yang tidur dibangunkan otomatis, pengiriman
  **diverifikasi** benar-benar masuk (retry sekali kalau tertahan), dan hasil
  per akun dilaporkan (terkirim/gagal + alasannya + tahapnya).
- **Chat Utama** — chat bersama di sidebar kiri. Centang Muse yang boleh
  membaca, tulis sekali, pesan dikirim ke sesi aktif mereka dan balasannya
  diambil otomatis (polling DOM cepat, balasan parsial tampil streaming,
  penerima diproses paralel) lalu tampil di panel ini lengkap dengan
  indikator "mengirim…" dan "sedang mengetik…". Riwayat tersimpan lokal.
  Beda dengan Muse Talk-nya Musenatix (server mailbox + bridge di tiap VM),
  cara ini tanpa server tapi hanya jalan selama aplikasi ini terbuka.
- **Sistem tema + Pengaturan** — 14 tema, semua mode terang & gelap,
  **ikon beda per tema**:
  - **Neo Brutal** (default) — semi-3D ala neo-brutalism: border tebal,
    bayangan keras offset, tekstur titik, tombol chunky yang "tertekan"
    saat diklik, aksen lembut tidak jreng. Ikon gaya brutal.
  - **Liquid Glass** — kaca buram tembus cahaya ala Apple (backdrop blur +
    saturasi, highlight specular, latar gradasi lembut). Ikon gaya liquid.
  - **Pastel Lembut** — ikon gaya clay.
  - **Tengah Malam** — ikon gaya chrome.
  - **Senja** — ikon gaya gloss warna hangat.
  - **Klasik Bersih** — tampilan bersih, ikon garis minimalis.
    Katalog lengkap: `your_files/HaeMuse-Tema-Pihak-Ketiga.pdf`.
- **Pengaturan** — pilihan tema (grid pratinjau mini), mode terang/gelap,
  bahasa Indonesia/English, kecepatan cek balasan Chat Utama, auto-tidur
  slot, awalan pesan Chat Utama, versi + kredit. Klik area kosong / Esc
  untuk menutup.
- **Foto per akun Muse** — upload foto saat tambah/edit akun; tampil di
  sidebar, daftar broadcast, dan chip/balasan Chat Utama. Tanpa foto =
  inisial warna.
- **Profil custom** — nama + foto kamu di sidebar kiri.
- **Animasi di mana-mana** — transisi panel/modal, bubble chat masuk, item
  berjenjang, crossfade ganti tema, toggle terang/gelap animasi
  matahari/bulan, micro-animasi tombol. Menghormati `prefers-reduced-motion`.
- **Cari akun**, status slot nyata (Memuat…/Aktif di latar/Dibangunkan untuk
  kirim…/Tidur), **proxy per akun** (opsional, mis. `socks5://127.0.0.1:1080`).
- **Shortcut**: ⌘N tambah akun · ⌘B broadcast · ⌘1–9 pindah akun.

## Cara pakai di Mac

1. Download zip-nya, ekstrak, pindahkan **HaeMuse.app** ke folder
   Applications (atau tetap di Downloads juga bisa).
2. Aplikasi ini belum ditandatangani Apple (unsigned), jadi macOS akan
   memblokirnya ("rusak dan tidak dapat dibuka"). Jalankan sekali di Terminal:

   ```bash
   xattr -cr /Applications/HaeMuse.app
   ```

   (sesuaikan path-nya kalau aplikasi ada di Downloads:
   `xattr -cr ~/Downloads/HaeMuse.app`). Setelah itu buka seperti biasa.
3. Klik **＋ Tambah Akun**, kasih nama (mis. "AXIOM"), upload foto kalau mau,
   lalu login muse.ai di slot itu.
4. Ulangi untuk akun lain. Broadcast lewat tombol Broadcast di kanan atas,
   atau ngobrol bareng lewat Chat Utama di sidebar kiri.

**Update:** ekstrak zip versi baru, timpa HaeMuse.app lama (data akun +
login di `~/Library/Application Support/HaeMuse/` tetap aman, tidak hilang),
lalu jalankan `xattr -cr` sekali lagi ke aplikasinya.

Catatan: jangan bagikan folder `~/Library/Application Support/HaeMuse/` —
isinya sesi login semua akunmu.

## Cara build dari source

Butuh Node.js 20+.

```bash
npm install
npm start          # jalanin mode dev
npm run dist:mac   # bikin zip macOS (arm64) di folder dist/
node scripts/test-reply.js   # tes logika deteksi balasan Chat Utama
```

## Struktur

- `main.js` — proses utama: jendela, slot `WebContentsView` per akun,
  broadcast + Chat Utama via injeksi JS, penyimpanan JSON di userData.
- `preload.js` — jembatan IPC aman (contextIsolation).
- `reply-logic.js` — logika murni deteksi balasan Chat Utama (tiga jalur,
  saringan gema), diuji `scripts/test-reply.js`.
- `renderer/` — UI (HTML/CSS/JS murni, tanpa framework): `index.html`,
  `styles.css` (sistem tema), `app.js`, `icons.js` (ikon per tema).
- `scripts/make-icon.py` — regenerasi `build/icon.png`.
- `TODO.md` — daftar perbaikan + bug yang diketahui.
- `CHANGELOG.md` — riwayat semua versi.

## Bug yang diketahui (buat v4)

- **Chat Utama: balasan kadang tertangkap sebagai daftar sesi/riwayat**
  (judul-judul sesi di sidebar muse.ai), bukan isi balasan. Ekstraksi harus
  dibatasi ke kontainer percakapan saja, mengecualikan sidebar/nav/daftar
  sesi, dan dibatasi panjang wajar. Perbaikan direncanakan di update besar
  berikutnya (v4).
- Tema Liquid Glass masih terasa kurang pas; menunggu referensi gaya baru.

## Atribusi & catatan

Ikon per tema berasal dari **with icons** (https://withicons.com), paket npm
`@withicons/core` dan `@withicons/core-plus`, lisensi **MIT**
(Copyright (c) 2026 with icons contributors). Gaya yang dipakai: brutal
(Neo Brutal), liquid (Liquid Glass), clay (Pastel Lembut), chrome (Tengah
Malam), gloss (Senja), line (Klasik Bersih).
set ikon ini (pemetaan di `renderer/app.js` `ICON_STYLE`).

HaeMuse (aksen didalami demi kontras). Warna dijaga tidak jreng.

Logika multi-akun (slot terisolasi + broadcast) terinspirasi pola yang
dipopulerkan proyek open source **ldjx7/multi-agent-account-manager**
(叠号/Diehao, lisensi Apache-2.0) dan aplikasi Musenatix. Kode di repo ini
ditulis sendiri dari nol (Electron), bukan salinan kode mereka.

Atribusi lengkap semua pola yang diadopsi (muse-switcher, ldjx7,
muse2api, Obsidian Prism, withicons): lihat [CREDITS.md](CREDITS.md).

Mengelola banyak akun + otomasi sesi web adalah wilayah abu-abu ketentuan
layanan Muse. Pakai dengan risiko sendiri; uji dulu dengan akun cadangan
sebelum akun utama.

## Lisensi

MIT — lihat [LICENSE](LICENSE).

Dibuat oleh **Muhafiz Khairi**.
