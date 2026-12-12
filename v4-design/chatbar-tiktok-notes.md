# Fitur Chat Bar dari 2 Video TikTok — Obsidian Prism (Antigravity)

Tanggal: 12 Des 2026. Status: RANCANGAN, belum di kode, menunggu persetujuan Hafiz.

## Sumber

- Video 1: @zekode_ — "Antigravity New Style #antigravity #ai #agent #ui"
  https://www.tiktok.com/@zekode_/video/7714226683582139668
- Video 2: @zodiacaryex — "Giao diện cho Antigravity — Obsidian-prism on Github
  (việt hoá + custom)" — versi Vietnam dari mod yang sama
  https://www.tiktok.com/@zodiacaryex/video/7714788726668365063

Kedua video menampilkan mod yang SAMA: **Obsidian Prism**
(github.com/RMvdesi/obsidian-prism, GPL-3.0, ~5.246★, v1.0.9-beta.2).
Suite UI optik buat Google Antigravity: 4 tema (Obsidian Dark, Warm Charcoal,
Daylight Crystal, Warm Alabaster), context vial 512K, reasoning-effort slider,
pixel companions, wallpaper hidup. Video 2 hanya beda bahasa (Vietnam) +
sedikit custom. Catatan: GPL-3.0 + atribusi wajib (NOTICE) — kalau meniru
konsepnya, tulis sendiri kodenya dan jangan copy aset/kode mereka; ide UI
umum (model picker, quota bar) bukan milik siapa-siapa.

## Yang terlihat di chat bar (frame video)

1. **Model picker di chat bar** — tombol nama model di kiri bawah bar chat,
   diklik membuka dropdown: daftar model (Gemini 4 Hydrogen/Carbon/Neon,
   Claude Opus 5.5, Sonnet 5.5) + badge (High/New/Paid Pro) + centang model
   aktif + "Reasoning effort" slider (Low–High) + "View Usage" + "Main Agent".
2. **Quota popup (klik View Usage / ikon kuota)** — tab Overview / Models /
   Quotas. Overview: Sessions 44, Messages 18.363, Total tokens 2.8B, Active
   days 26, Cache Hit Rate 95.8%, Favorite model, heatmap aktivitas (kotak
   GitHub-style), kalimat lucu "You've used ~13,998× the tokens in The
   Three-Body Problem". Quotas: "Model Quota Pools Remaining", per model
   5-Hour Window 65% · 37m + Weekly 98% · 6d 19h, badge Healthy, tombol
   "Refresh telemetry".
3. **Context chips di atas input** — chip kecil ("This Computer", "themes",
   "Local Checkout") = konteks yang sedang dilampirkan ke pesan.
4. **Turbo toggle** — di kanan bar chat, mode cepat (Antigravity: routing
   model cepat).
5. **Pixel companions** — maskot pixel kecil (kucing/robot) duduk DI ATAS bar
   chat, idle animation.
6. **Tema + motion settings** — Color Palette (Obsidian/Alabaster), Daylight/
   Dark Surface Preset, Accent Tone "Follow Model", Corner Radius, Ambient
   Glow Intensity, Dark Horizon, Performance Mode, Motion Level (Off–Ultra).

## Penilaian buat HaeMuse (chat bar Chat Utama + chat per akun)

| # | Fitur | Verdict | Alasan |
|---|-------|---------|--------|
| 1 | Model picker di chat bar | ✅ BAGUS, prioritas 1 | Di HaeMuse ini = ganti model Akun API langsung dari bar chat (sudah diputuskan: model bisa ganti-ganti, Chat Utama pakai model yang disetel di sidebar). Dropdown yang sama juga tempat "View Usage". Akun Web: picker tampil tapi terkunci/nunjukin model akun web (tidak bisa ganti dari bar, karena model ikut login web). |
| 2 | Reasoning-effort slider | ✅ BAGUS, prioritas 2 | Hanya Akun API (parameter reasoning dikirim ke API). Akun Web: sembunyikan. Slider kecil di dalam dropdown model picker, bukan tombol sendiri. |
| 3 | Quota popup di chat bar | ✅ BAGUS, prioritas 1 | Ini bentuk kecil dari dashboard kuota v0.4.0: klik ikon kuota di bar chat → popup bar 5-jam/mingguan + persen + estimasi reset. API: token + $ persis. Claude Web: persen dari Settings>Usage. Gemini Web: status aja. Muse Web: persen kalau bisa dibaca. |
| 4 | Statistik Overview (heatmap + fun line) | ✅ BAGUS, prioritas 3 | Murah (data lokal: jumlah sesi/pesan/token per akun), heatmap aktivitas 7/30 hari, kalimat lucu ala "kamu sudah pakai X× token novel Three-Body Problem". Taruh di popup kuota, tab Overview. |
| 5 | Context chips di atas input | ✅ BAGUS, prioritas 2 | Ini wujud visual dari @mention file/folder yang sudah diputuskan (khusus Akun API): tiap @plan1 yang dipilih jadi chip di atas input, bisa dihapus per chip. Akun Web: chip cuma file yang di-attach manual. |
| 6 | Pixel companions di atas bar chat | ⚠️ LUCU, opsional | Cocok sama selera Hafiz (animasi, maskot), murah (CSS/sprite kecil). Tapi risiko: kerasa gimmick kalau kebanyakan. Bikin toggle on/off, default ON 1 maskot kecil, jangan 4-5 sekaligus kayak video. |
| 7 | Turbo toggle | ❌ SKIP | Antigravity-specific (routing model cepat). Di HaeMuse tidak ada padanannya; "mode cepat" membingungkan. Jangan ditiru. |
| 8 | Accent "Follow Model" + Motion Level | ✅ BAGUS, prioritas 3 | Accent ikut model yang dipilih (API) — kecil tapi berasa. Motion Level (Off/Subtle/Standard/Ultra) = kontrol global animasi, nyambung sama tema ASCII yang butuh pause/intensitas. |

## Rekomendasi urutan

1. **Dulu:** model picker + quota popup di chat bar (no. 1 + 3) — satu dropdown,
   satu popup; ini yang paling terasa "kayak di video".
2. **Lalu:** context chips (no. 5) + reasoning slider (no. 2) — sepaket sama
   folder proyek @mention.
3. **Terakhir:** statistik Overview + pixel companion (no. 4 + 6) + Accent
   Follow Model / Motion Level (no. 8).
4. **Jangan:** Turbo (no. 7).

## Catatan implementasi (nanti)

- Dropdown model picker: 1 komponen dipakai di Chat Utama + chat per akun.
- Quota popup: baca dari sumber yang sama dengan dashboard kuota v0.4.0
  (jangan bikin 2 jalur baca kuota).
- Semua fitur di atas jalan penuh HANYA di Akun API; Akun Web tampil
  versi read-only/terkunci dengan penjelasan singkat ("model ikut akun web").
- Pixel companion: sprite original (jangan comot sprite Obsidian Prism,
  GPL + aset mereka), toggle di Pengaturan.
