# FB "boleh nih" — Telegram Drive (12 Des 2026)

- Post: Rizky Pratama, 12 Des 2026 16:12 WIB, https://facebook.com/100001629079495/posts/pfbid02PUmAEbuzajkqoPT1Gmpa2D3ps8uWYrimC8ShUGTx7CUqMVfCkpLK1VBKb7Y4naqxl/
- Isi: **Telegram Drive** — aplikasi open-source yang mengubah akun Telegram sendiri jadi cloud storage pribadi (drag & drop upload, streaming video/audio, preview PDF, thumbnail, link download, Windows/macOS/Linux/Android).
- Repo yang cocok dengan screenshot (README GPL-3.0, 159k download, v4.6.0): https://github.com/caamer20/Telegram-Drive — Tauri + Rust + React, local-first, tanpa server relay, file di Saved Messages/channel sendiri. Batas 2 GB per objek (desktop 4.6.0 bisa split file lebih besar). Butuh API ID/hash sendiri dari my.telegram.org. Semua fitur gratis; lisensi supporter $5 sekali (opsional, hapus sponsor).
- Alternatif sejenis di komentar/pencarian: Mahmud0808/TeleDrive (Apache-2.0, Kotlin Multiplatform, auto-backup + E2E opsional), sangketkit01/telegram-drive (self-hosted Docker).
- Komentar (35): campur antusias + waspada — ada yang akunnya kena ban permanen setelah upload banyak file ke channel pribadi, ada yang file hilang setelah 1-2 tahun, ada yang tanya soal bypass fee/premium & takut diblokir Telegram. Saran komentar: file pribadi di-compress + kasih password dulu.

## Verdict buat HaeMuse v0.4.1: SKIP (bukan fitur HaeMuse)

- Bukan fitur client Muse sama sekali — ini aplikasi penyimpanan file terpisah. Tidak ada overlap dengan scope v0.4.1 yang sedang dikerjakan (fix tema, kuota, ikon, logo bar prompt, status sidebar, konteks bocor).
- Tidak masuk TODO.md HaeMuse.

## Yang bisa diambil (di luar HaeMuse, buat Hafiz pribadi)

- **Nice-to-have sebagai alat terpisah**: cocok buat backup file-file HaeMuse (ZIP build, backup akun terenkripsi, PDF desain) ke "cloud" Telegram sendiri — gratis, tanpa langganan Drive. Tapi JANGAN jadi satu-satunya backup: risiko akun Telegram kena ban/limit kalau dipakai berlebihan (ada laporan ban permanen di komentar), dan file 2 GB/object.
- Kalau mau coba: pakai akun Telegram cadangan (bukan akun utama), aktifkan enkripsi client-side + password di file sensitif, dan tetap simpan salinan penting di Google Drive juga.
- Bukan prioritas sekarang — v0.4.1 dulu.
