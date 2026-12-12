# AGY-RUN4 — 25 Tema + Custom Theme Studio + Animasi Ambient, Tepi Chat Bar & Logo Provider (v0.4.0)

Tanggal: 12 Des 2026  
Fokus: Implementasi 25 tema (6 bawaan + 19 tema ASCII dari nilai palet asli sumbernya), Custom Theme Studio (bubble chat, frame composer, ukuran & corner radius avatar, upload live wallpaper gambar/video + veil, ON/OFF toggle tanpa preset anime), animasi latar ASCII + 10 animasi ambient di sisi + 6 animasi tepi chat bar 64px + 5 logo provider beranimasi, serta pemilih tema dengan pratinjau mini beranimasi dan mode **Coba sebelum diterapkan**.

---

## 1. File yang Diubah & Dibuat

### File Baru
- `renderer/theme-logic.js` — Modul murni (CommonJS & browser `window.HAE_THEME_LOGIC`, tanpa dependensi Electron/DOM) berisi:
  - Registri tunggal **25 tema** lengkap dengan palet gelap & terang asli, pemetaan gaya ikon `with icons`, adegan ASCII, efek ambient/tepi default, dan token default Custom Theme Studio.
  - Daftar **10 animasi ambient sisi** (budget ≤ 130 partikel), **6 animasi tepi chat bar** (budget ≤ 40 partikel), **5 logo provider** (`muse`, `claude`, `gemini`, `gpt`, `api`), bentuk bubble & frame composer.
  - Helper normalisasi & validasi (`normalizeThemeSettings`, `getEffectiveThemeId`, `getEffectiveStudioConfig`, `resolveAmbientEffect`, `resolveEdgeEffect`, `detectProviderLogo`, `normalizeWallpaper` anti-XSS).
- `renderer/theme-engine.js` — Mesin canvas tunggal **30fps** (`window.HAE_THEME_ENGINE`) yang mengadaptasi langsung logika dari `your_files/HaeMuse-Tema-Batch3-Prototipe.html`, `your_files/HaeMuse-Animasi-Ambient-Prototipe.html`, dan `v4-design/animasi-ambient/spec.md`:
  - Render 19 adegan latar ASCII + 10 efek ambient di sisi pada `#bg-canvas` (maks 130 partikel).
  - Render 6 efek tepi chat bar pada strip 64px (`#api-edge-canvas` & `#cu-edge-canvas`, maks 40 partikel), termasuk **Es Beku (Frost)** dengan kristal merambat dari sudut 0→penuh dalam 20 dtk + garis bergelombang biru-putih.
  - Pratinjau mini beranimasi pada kartu pemilih tema (otomatis berhenti saat modal Pengaturan ditutup).
  - Auto-pause saat `document.hidden`, `animPaused`, `motionLevel='off'`, atau `themeEnabled=false`; menghormati `prefers-reduced-motion` (redup 25% + frame statis + jeda video wallpaper); bereaksi lebih cepat/terang (`×1.8`) saat agent sedang bekerja.
- `scripts/test-theme.js` — Suite tes unit baru (**9 tes**) untuk 25 tema, kesesuaian palet asli, blok CSS light/dark, ON/OFF toggle, budget partikel, deteksi logo provider, sanitasi URL wallpaper, dan larangan preset anime bawaan.
- `v4-design/AGY-RUN4-TEMA.md` — Laporan ringkasan ini.

### File Diubah
- `main.js` — Mengimpor `renderer/theme-logic.js` agar warna latar `BrowserWindow`/`WebContentsView` mendukung seluruh 25 tema + ON/OFF toggle; menormalisasi & menyimpan setelan baru (`themeEnabled`, `animPaused`, `animIntensity`, `veilOpacity`, `ambientEffect`, `edgeEffect`, `studioOverrides`, `wallpaper`) di `settings:set`; menambahkan IPC `theme:pickWallpaper` (dialog pilih gambar/video maks 60MB, disalin ke `userData/wallpapers`) dan `theme:clearWallpaper`.
- `preload.js` — Mengekspos `window.hae.pickWallpaper()` dan `window.hae.clearWallpaper()`.
- `renderer/index.html` — Memperbarui CSP (`img-src`/`media-src` mendukung `file:` & `blob:` untuk live wallpaper lokal), menambahkan `#bg-layer` (`#live-wp-img`, `#live-wp-video`, `#bg-canvas`, `#bg-veil`), menambahkan strip canvas 64px (`#api-edge-canvas`, `#cu-edge-canvas`) dan logo provider beranimasi (`#api-provider-logo`, `#cu-provider-logo`) pada kedua chat bar, menambahkan tombol cepat **Tema ON/OFF** di sidebar & Pengaturan, serta menambahkan UI Pemilih 25 Tema (filter tab + pencarian + sticky bar Coba/Terapkan), panel **Custom Theme Studio**, dan panel **Kontrol Animasi**.
- `renderer/styles.css` — Menambahkan secara append-only (tanpa mengubah 6 tema bawaan & fitur Run 1/2/3): 38 blok token CSS light/dark untuk 19 tema ASCII dengan veil keterbacaan 80–88%, aturan `#bg-layer`/`#bg-veil`/live wallpaper, aturan bentuk Custom Theme Studio (`data-bubble-style`, `data-composer-style`, `--studio-avatar-size`, `--studio-avatar-radius`), strip `.chat-edge-canvas` 64px, animasi logo provider `.plogo` (pulse saat bekerja, spin 360° saat ganti model), dan gaya Pemilih Tema + Studio.
- `renderer/app.js` — Mengintegrasikan `HAE_THEME_LOGIC` & `HAE_THEME_ENGINE`, pemetaan ikon `with icons` untuk 25 tema, alur **Coba sebelum diterapkan** (batal/tutup modal otomatis mengembalikan tema tersimpan), toggle ON/OFF tema, kontrol Custom Theme Studio + upload/hapus live wallpaper, kontrol Pause/intensitas/veil/ambient/tepi, serta update animasi logo provider & reaksi saat agent bekerja.

### File Tidak Disentuh (sesuai batasan)
- `package.json` — Versi tetap `"0.3.3"`.
- `reply-logic.js` & `scripts/test-reply.js` — Utuh.
- `api-logic.js` & `scripts/test-api.js` — Utuh.
- `quota-logic.js` & `scripts/test-quota.js` — Utuh.
- `renderer/icons.js` — Utuh (6 set ikon dipetakan rapi ke seluruh 25 tema).
- Tidak membuat build ZIP dan tidak push ke GitHub.

---

## 2. Daftar Lengkap 25 Tema & Sumber Palet

### A. 6 Tema Bawaan (Utuh)
| # | ID | Nama | Sumber Palet | Ikon (`with icons`) |
|---|---|---|---|---|
| 1 | `neo` | **Neo Brutal** (default) | Bawaan HaeMuse v0.3.0 (`#f6f1e7` / `#191919`, aksen `#2a9d8f` / `#35b5a5`) | `neo` (brutal) |
| 2 | `glass` | **Liquid Glass** | Bawaan HaeMuse v0.3.1 (`#dbe7f5` / `#11141f`, aksen `#0a84ff` / `#409cff`) | `glass` (liquid) |
| 3 | `clean` | **Klasik Bersih** | Bawaan HaeMuse v0.2.0 (`#f4f5f8` / `#0f1115`, aksen `#7c5cff`) | `clean` (line) |
| 4 | `pastel` | **Pastel Lembut** | Bawaan HaeMuse v0.3.0 (`#fdf3f7` / `#241d2b`, aksen `#e57ba8` / `#f2a7c3`) | `pastel` (clay) |
| 5 | `midnight` | **Tengah Malam** | Bawaan HaeMuse v0.3.0 (`#e9edf7` / `#0a0f24`, aksen `#0891b2` / `#22d3ee`) | `midnight` (chrome) |
| 6 | `sunset` | **Senja** | Bawaan HaeMuse v0.3.0 (`#fdf0e4` / `#251419`, aksen `#e76f51` / `#f4845f`) | `sunset` (gloss) |

### B. 5 Tema ASCII Batch 1 (TikTok `@hneoz` — `v4-design/build-tema-tiktok.py`)
| # | ID | Nama | Sumber Palet (`erlttt0/antigravity-ascii-wallpapers`, MIT) | Palet Utama (Gelap / Terang) | Ikon |
|---|---|---|---|---|---|
| 7 | `digital-rain` | **Hujan Digital** | Digital Rain | `#031207` + `#00ff66` / `#eef7ee` + `#0a7a33` | `clean` |
| 8 | `koi` | **Kolam Koi** | Koi Pond | `#062a2e` + `#2dd4bf` + `#fb923c` / `#e6f7f5` + `#0d9488` | `pastel` |
| 9 | `aurora` | **Aurora** | Aurora | `#050816` + `#34d399` + `#a78bfa` / `#eef2fb` + `#059669` | `midnight` |
| 10 | `sakura` | **Sakura** | Sakura | `#2b1220` + `#f9a8d4` / `#fff5f7` + `#ec4899` | `pastel` |
| 11 | `neon-alley` | **Gang Neon** | Neon Alley | `#0b0714` + `#f472b6` + `#22d3ee` / `#f3f0ff` + `#db2777` | `midnight` |

### C. 8 Tema ASCII Batch 2 (TikTok `@dennnskiee` — `v4-design/build-tema-tambahan-2.py`)
| # | ID | Nama | Sumber Palet (`erlttt0/antigravity-ascii-wallpapers`, MIT) | Palet Utama (Gelap / Terang) | Ikon |
|---|---|---|---|---|---|
| 12 | `ember` | **Perapian Ember** | Ember Hearth | `#120b08` + `#ff7b29` + `#ffb25e` / `#fff3e8` + `#c2410c` | `neo` |
| 13 | `nebula` | **Nebula Dalam** | Deep Nebula | `#060714` + `#7b4dff` + `#a78bfa` / `#f1f0ff` + `#6d28d9` | `midnight` |
| 14 | `frozen` | **Kristal Beku** | Frozen Crystal | `#0a1a28` + `#7bc0eb` + `#bfe3f7` / `#eef6fc` + `#0284c7` | `glass` |
| 15 | `matcha` | **Uap Matcha** | Matcha Steam | `#141a12` + `#9ec288` + `#c9e0b8` / `#f4f1e6` + `#4d7c3a` | `clean` |
| 16 | `pagoda` | **Pagoda Bulan** | Moonlit Pagoda | `#0e0814` + `#ffbe55` + `#c084fc` / `#fdf6ec` + `#b45309` | `sunset` |
| 17 | `biolum` | **Ombak Biolum** | Biolum Waves | `#040c18` + `#1cc8e8` + `#38f6ff` / `#e8f6fb` + `#0891b2` | `glass` |
| 18 | `express` | **Kereta Tengah Malam** | Midnight Express | `#090b1a` + `#ffc857` + `#f59e0b` / `#f6f3ec` + `#b45309` | `midnight` |
| 19 | `washi` | **Kertas Washi** | Kyoto Washi | `#171915` + `#9db09f` / `#f5f2eb` + `#4d5c48` | `clean` |

### D. 6 Tema ASCII Batch 3 (Dikunci Hafiz — `v4-design/build-tema-tambahan-3.py` & `HaeMuse-Tema-Batch3-Prototipe.html`)
| # | ID | Nama | Sumber Palet (`erlttt0/antigravity-ascii-wallpapers`, MIT) | Palet Utama (Gelap / Terang) | Ikon |
|---|---|---|---|---|---|
| 20 | `lighthouse` | **Mercusuar Badai** | Stormy Lighthouse | `#070c18` + `#ffd86b` + `#4db8ff` / `#eef3fb` + `#b45309` | `midnight` |
| 21 | `whale` | **Paus Abyssal** | Abyssal Whale | `#040e1c` + `#5ce6ff` + `#2f7fb8` / `#e8f4fb` + `#0284c7` | `glass` |
| 22 | `islands` | **Pulau Melayang** | Floating Islands | `#0d2436` + `#7cc7e8` + `#a8e6a3` / `#d9efff` + `#4e9c5a` | `pastel` |
| 23 | `windmill` | **Kincir Senja** | Sunset Windmills | `#1c0f1d` + `#ff9e66` + `#ffad70` / `#fdf0e8` + `#c2410c` | `sunset` |
| 24 | `cabin` | **Kabin Salju** | Winter Cabin | `#09111f` + `#ffd27a` + `#7fb8e8` / `#eef3f9` + `#b45309` | `neo` |
| 25 | `corona` | **Korona Matahari** | Solar Corona | `#0a0503` + `#ffaa33` + `#ffb84d` / `#fff3e6` + `#c2410c` | `neo` |

---

## 3. Hasil Tes & Verifikasi

- `node scripts/test-reply.js`: **25/25 lolos, 0 gagal**.
- `node scripts/test-api.js`: **34/34 lolos, 0 gagal**.
- `node scripts/test-quota.js`: **19/19 lolos, 0 gagal**.
- `node scripts/test-theme.js`: **9/9 lolos, 0 gagal** (total **87/87 tes lolos**).
- `node --check` pada semua file JS (`main.js`, `preload.js`, `reply-logic.js`, `api-logic.js`, `quota-logic.js`, `renderer/icons.js`, `renderer/theme-logic.js`, `renderer/theme-engine.js`, `renderer/app.js`, `scripts/test-*.js`): **semua lolos tanpa error**.
- Verifikasi statis integritas:
  - **238/238 DOM ID** pada `renderer/app.js` & `renderer/theme-engine.js` cocok dengan `renderer/index.html` (0 missing).
  - **49/49 IPC invoke channels** pada `preload.js` memiliki handler di `main.js` (0 missing).
  - **52/52 panggilan `window.hae.*`** pada `renderer/app.js` tersedia di `preload.js` (0 missing).
  - `package.json` tetap `"version": "0.3.3"`.

---

## 4. Sisa Risiko & Kerja

1. **Verifikasi visual GUI Electron di macOS/desktop nyata**: Lingkungan ini Linux headless tanpa jendela Electron GUI aktif, sehingga tampilan visual aktual dari 19 adegan ASCII, perambatan kristal es Frost 64px di atas chat bar, kontras teks pada veil 80–88% (terutama saat dipadukan dengan video wallpaper terang/berwarna), serta kelancaran animasi 30fps perlu dicek cepat secara langsung di macOS.
2. **Pemutaran codec video wallpaper lokal**: `<video>` di Electron/Chromium mendukung MP4 (H.264), WebM (VP8/VP9), dan MOV ber-H.264; file MOV dengan codec HEVC/ProRes di luar dukungan Chromium bisa gagal tampil — bila diperlukan di iterasi berikutnya, dapat ditambahkan pesan error event `onerror` pada `<video>` agar user tahu jika codec video tidak didukung.
3. **Skala pratinjau mini saat filter "Semua (25)"**: Saat semua 25 kartu tema tampil bersamaan di modal Pengaturan, 25 mini-canvas kecil (`160×74`) diperbarui pada rAF 30fps dan otomatis dimatikan saat modal ditutup. Pada perangkat berdaya rendah, menambahkan `IntersectionObserver` untuk hanya menggambar mini-canvas yang sedang terlihat di viewport scroll dapat lebih menghemat baterai.
