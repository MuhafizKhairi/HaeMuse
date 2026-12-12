# TikTok @orangnanya37 — Antigravity Custom Theme Mod — perlu ga? possible?

Video: https://vt.tiktok.com/ZSGMg5bNQ/ (135 detik, diunduh & ditonton frame per frame)
Repo: https://github.com/tarsisius-nanda/antigravity-custom-theme-mod (MIT, 21★, dibuat 9 Des 2026)
Fork dari furinamikuvn/antigravity-custom-theme-mod, aslinya dari giakiet22102006/antigravity-custom-theme-skill.
Cara kerja repo itu: daemon Rust + CDP injection ke Antigravity (bukan modifikasi file inti), server media lokal, hot-reload tema.

## Yang ditampilkan di video
1. **Live wallpaper anime** di balik layar utama (contoh: karakter anime ungu rambut panjang, "Gemini-chan Live", "Furina Live") — gambar/video bergerak sebagai background aplikasi.
2. **Custom Theme Studio** — panel pengaturan tema: Chat Avatars (user & AI agent, ukuran + corner radius), User Chat Bubble (4 preset: Gemini-chan Live, Furina Live, WLOP Cosmic, Midnight Obsidian), Composer Style (frame input + ornamen).
3. **Boot HUD / animasi opening** — layar "ACCESS PERMISSION / GRANT ACCESS" ala sci-fi dengan starfield saat aplikasi dibuka.
4. **ON/OFF toggle** — satu pill di sidebar buat balik ke UI default kapan saja, setting tetap tersimpan.
5. **Fitur lain di README (tidak semua kelihatan di video):** Sketch → Bloom Reveal, custom greetings di layar kosong, suara saat task selesai (mp3/wav/dll), upload media sendiri (gambar/video), frosted glass blur.

## Verdict: PERLU SEBAGIAN (nice-to-have, bukan wajib v0.4.0)

| Fitur | Verdict | Alasan |
|---|---|---|
| Custom Theme Studio (bubble + composer + avatar per tema) | ✅ Perlu, prioritas 1 | Ini yang belum ada di scope terkunci. 25 tema ASCII kita baru atur warna/latar — studio ini bikin tiap tema bisa beda bentuk bubble, frame composer, dan avatar. |
| Live wallpaper upload sendiri (gambar/video) | ✅ Perlu, prioritas 2 | Beda dari tema ASCII (latar digambar kode). User bisa pakai wallpaper sendiri. Wajib ada veil/dimming biar teks tetap kebaca. |
| ON/OFF toggle tema | ✅ Perlu, murah | Satu tombol balik ke Neo Brutal default. Murah, berguna saat tema animasi terasa berat. |
| Boot HUD / animasi opening | ⚠️ Nice-to-have | Keren, tapi cuma kelihatan 1–2 detik saat buka aplikasi. Masuk v0.4.x saja. |
| Custom greetings layar kosong | ⚠️ Nice-to-have | Murah (teks acak), tapi kecil dampaknya. |
| Suara saat task selesai | ❌ Skip dulu | Butuh file suara + permission; HaeMuse belum punya sistem suara. |
| Preset anime (Gemini-chan, Furina) | ❌ Jangan comot | Artwork berhak cipta / karakter orang lain. Kalau mau, user upload sendiri; jangan bundel preset anime ke aplikasi. |

## Possible? YA — malah lebih gampang di HaeMuse daripada di Antigravity

- Antigravity butuh daemon Rust + CDP injection karena temanya "nempel" dari luar. HaeMuse itu aplikasi kita sendiri (Electron, kode kita) — tema, bubble, composer, wallpaper tinggal diatur di CSS/JS kita, tanpa injection, tanpa daemon, tanpa risiko update merusak mod.
- Tingkat kesulitan: **mudah–sedang**. Wallpaper video = tag `<video>` + veil; bubble/composer per tema = token CSS tambahan; ON/OFF = simpan tema aktif + fallback default; Boot HUD = overlay animasi saat startup.
- Berlaku untuk **semua akun** (web + API), karena ini lapisan UI aplikasi, bukan isi slot web. Tidak ada batasan web-vs-API di sini.
- Perhatian: video wallpaper berat (RAM/baterai) — wajib ada pause saat jendela tersembunyi + pengaturan intensitas, sama seperti aturan tema ASCII. Dan jangan bundel artwork anime berhak cipta.

## Rekomendasi
Masuk v0.4.0 sebagai tambahan kecil: Custom Theme Studio (bubble/composer/avatar per tema) + upload live wallpaper + ON/OFF toggle. Boot HUD + greetings simpan buat v0.4.x. Suara task selesai skip.
