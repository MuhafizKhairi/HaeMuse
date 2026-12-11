# HaeMuse

Aplikasi desktop macOS buat mengelola **banyak akun Muse dalam satu jendela**.
Tiap akun punya slot sendiri-sendiri (login terpisah, tidak tercampur), dan satu
pesan bisa di-**broadcast** ke banyak akun sekaligus.

Dibuat untuk Hafiz (±15 akun Muse), UI Bahasa Indonesia, tema gelap.

## Fitur

- **Slot terisolasi per akun** — tiap akun memakai session partition Electron
  sendiri (`persist:hae-<id>`), jadi cookie/localStorage muse.ai benar-benar
  terpisah. Login sekali, sesi tersimpan.
- **Lazy loading + tidurkan slot** — slot hanya dimuat saat pertama dibuka.
  Tombol ☾ Tidurkan menutup slot dari RAM (login tetap aman). Penting buat
  ±15 akun: yang tidak dipakai tidak makan memori.
- **Broadcast** — tulis satu pesan, centang akun tujuan, kirim. Akun yang
  tidur dibangunkan sebentar lalu ditidurkan lagi. Hasil per akun dilaporkan
  (terkirim/gagal + alasannya).
- **Cari akun**, status slot (aktif/tidur), avatar warna per akun.
- **Proxy per akun** (opsional) — mis. `socks5://127.0.0.1:1080`.
- **Shortcut**: ⌘N tambah akun · ⌘B broadcast · ⌘1–9 pindah akun.

## Cara pakai di Mac

1. Download zip-nya, ekstrak, pindahkan **HaeMuse.app** ke folder Applications.
2. Aplikasi ini belum ditandatangani Apple (unsigned), jadi klik kanan →
   **Open** → **Open** lagi. Sekali saja; setelah itu buka seperti biasa.
3. Klik **＋ Tambah Akun**, kasih nama (mis. “AXIOM”), lalu login muse.ai di slot itu.
4. Ulangi untuk akun lain. Broadcast lewat tombol 📣 di kanan atas.

Catatan: data akun + sesi login tersimpan di
`~/Library/Application Support/HaeMuse/`. Jangan bagikan folder itu —
isinya sesi login semua akunmu.

## Cara build dari source

Butuh Node.js 20+.

```bash
npm install
npm start          # jalanin mode dev
npm run dist:mac   # bikin zip macOS (arm64) di folder dist/
```

## Struktur

- `main.js` — proses utama: jendela, slot `WebContentsView` per akun,
  broadcast via injeksi JS, penyimpanan JSON di userData.
- `preload.js` — jembatan IPC aman (contextIsolation).
- `renderer/` — UI (HTML/CSS/JS murni, tanpa framework).

## Atribusi & catatan

Logika multi-akun (slot terisolasi + broadcast) terinspirasi pola yang
dipopulerkan proyek open source **ldjx7/multi-agent-account-manager**
(叠号/Diehao, lisensi Apache-2.0) dan aplikasi Musenatix. Kode di repo ini
ditulis sendiri dari nol (Electron), bukan salinan kode mereka.

Mengelola banyak akun + otomasi sesi web adalah wilayah abu-abu ketentuan
layanan Muse. Pakai dengan risiko sendiri; uji dulu dengan akun cadangan
sebelum akun utama.
