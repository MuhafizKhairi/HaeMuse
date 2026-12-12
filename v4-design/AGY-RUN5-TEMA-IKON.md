# AGY-RUN5 — Perbaikan Bug 1 (Tema) & Bug 3 (Ikon Dashboard & Monitor)

Tanggal: 12 Des 2026  
Cakupan: **Hanya Bug 1 & Bug 3** dari laporan v0.4.0 (tanpa ubah `package.json`, tanpa build ZIP, tanpa push GitHub).

---

## 1. Bug 1 — Ganti Tema Tidak Berjalan / Blank / Balik ke Neo Brutal

### Akar Masalah (ditemukan di kode)
1. **Klik kartu tema tidak menyimpan & otomatis revert saat modal ditutup (`renderer/app.js`)**:
   - Event klik pada `.theme-card` sebelumnya hanya mengisi `tryThemeId` (pratinjau sementara di memori) dan **tidak pernah memanggil `window.hae.setSettings(...)`** kecuali tombol kecil `Pakai` yang diklik.
   - Saat Pengaturan ditutup (`Tutup` / `X` / klik luar / `Esc`), `closeModal('modal-settings')` mereset `tryThemeId = null` lalu memanggil `applyTheme()`, sehingga tampilan diam-diam balik ke Neo Brutal. Jika aplikasi ditutup sebelum klik `Terapkan`, setelan juga tidak tersimpan di disk.
2. **Toggle Tema OFF tidak menonaktifkan pemilih tema (`renderer/app.js`, `renderer/index.html`)**:
   - Saat `themeEnabled === false`, grid pemilih tema tetap aktif dan bisa diklik; `applyTheme()` bahkan memaksa `effEnabled = true` ketika `tryThemeId` aktif, sehingga tema tampak berubah sebentar lalu mendadak kembali ke Neo Brutal begitu Pengaturan ditutup (sesuai temuan Hafiz bahwa tema baru bekerja setelah toggle Tema ON).
3. **Penyebab layar blank pada sebagian tema (`renderer/styles.css`, `renderer/theme-engine.js`, `renderer/app.js`)**:
   - Panel utama (`#chat-utama`, `#api-chat`, `#dashboard-panel`, `#empty-state`, `#hibernated-view`) langsung dibuat `background: transparent` saat `has-bg-fx` aktif, bahkan sebelum canvas berhasil menggambar atau jika konteks Canvas 2D gagal/error.
   - `body.has-bg-fx .modal` menambahkan nested `backdrop-filter: blur(14px)` di dalam `.modal-backdrop` (`blur(6px)`) sambil merender 25 mini-canvas dan memicu `body.theme-anim * { transition: background 0.4s !important }` pada seluruh elemen — kombinasi ini memicu blank layer pada GPU compositor Electron macOS arm64.
   - `#bg-layer` memiliki `background: var(--bg)` permanen yang menutupi gradien/tekstur `body` (mis. Liquid Glass & Neo Brutal), dan `theme-engine.js` tidak segera menggambar 1 frame saat `configure()` serta belum memiliki guard `try/catch` / callback error.
   - Media live wallpaper (`<img>`/`<video>`) belum memiliki handler `onerror` jika file hilang/codec tidak didukung.
   - `clean` dark mode belum memiliki blok CSS eksplisit (hanya mengandalkan `:root`).
4. **Persistensi store (`main.js`)**:
   - `saveStore()` langsung memakai `writeFileSync` non-atomik tanpa normalisasi ulang `store.settings` saat `settings:set`.

### Perbaikan
- **Pilih tema langsung aktif & tersimpan persisten**:
  - Klik kartu tema (atau tombol `Pakai`) kini langsung memanggil `commitThemeChoice(id)` → menerapkan tema, menyimpan via `window.hae.setSettings({ themeId: id, themeEnabled: true })`, memverifikasi hasil simpan, dan memperbarui status kartu secara in-place (tanpa menghancurkan ulang 25 mini-canvas / loncat scroll).
  - Tombol `Coba` tetap tersedia khusus untuk pratinjau sementara dengan sticky bar `Batal / Terapkan Tema`.
  - `saveStore()` di `main.js` kini menulis secara atomik (`.tmp` + `renameSync` dengan fallback aman) dan menormalisasi `store.settings` sebelum simpan.
- **Anti-blank + fallback aman dengan pesan error jelas**:
  - Menambahkan `resolveSafeTheme`, `validateThemeDefinition`, `selectTheme`, `serializeThemeSettings`, `deserializeThemeSettings` di `renderer/theme-logic.js`.
  - Membungkus `drawFrame`, `configure`, dan `loop` di `renderer/theme-engine.js` dengan `try/catch` + `onError` callback, langsung menggambar 1 frame saat `configure()`, dan mengembalikan `{ ok, activeBg, error }`.
  - Panel utama di `renderer/styles.css` hanya transparan saat kelas `body.bg-fx-ready` aktif (canvas benar-benar sukses render). Nested `backdrop-filter` pada `.modal` dihapus, `body.theme-anim` dibatasi ke kontainer utama, dan blok eksplisit `body[data-theme-id="clean"][data-theme="dark"]` ditambahkan.
  - Jika tema/canvas/wallpaper gagal dimuat atau IPC simpan gagal: aplikasi **tidak blank**, menampilkan pesan error jelas di `#theme-error-banner` + toast, lalu fallback aman ke tema terakhir yang berjalan (`lastWorkingThemeId` / `neo`).
- **UX Toggle Tema ON/OFF jelas**:
  - Status ON/OFF kini tampil jelas dengan indikator titik di tombol sidebar (`#btn-theme-power`), tombol Pengaturan (`#btn-theme-power-settings`), dan pill status `#theme-picker-status` di header Pemilih Tema.
  - Saat Tema OFF, pemilih tema (`#theme-picker-wrap`) beserta panel Studio & Animasi dinonaktifkan (`is-disabled`, seluruh kontrol `disabled`), disertai banner penjelasan `#theme-off-notice` dan tombol cepat **Nyalakan Tema ON**.

---

## 2. Bug 3 — Ikon Dashboard & Monitor Tidak Cocok / Tabrakan Tema

### Akar Masalah (ditemukan di kode)
1. **Emoji warna hardcode**: Sidebar (`📊`), Auto Approve (`🔒`), Dashboard Kuota & Monitor (`⚠`, `☀`, `↻`), Orca (`🕒`, `🔒`, `✋`, `▶`, `🤖`), dan tile akun API (`⚡` kuning di atas latar terang `--text` pada mode gelap) memakai emoji sistem berwarna hardcode yang bertabrakan dengan palet tema.
2. **Aturan keterbacaan `with icons` hanya untuk 6 tema bawaan (`renderer/styles.css`)**:
   - Selector lama hanya menarget `body[data-theme-id="neo|sunset|midnight|glass"]` sehingga 19 tema ASCII (`ember`, `cabin`, `corona`, `pagoda`, `windmill`, `aurora`, `neon-alley`, `nebula`, `express`, `lighthouse`, `frozen`, `biolum`, `whale`, dll.) tidak menerima penyesuaian kontras ikon.
   - `filter: invert(0.92)` pada `neo` dark mengubah isi kuning `#FFD23F` menjadi biru gelap.
3. **Token warna ikon & semantik mode terang hilang**:
   - Belum ada token `--icon-color`, `--icon-muted`, `--icon-accent`, `--icon-on-accent`, `--icon-surface`, `--icon-ok`, `--icon-warn`, `--icon-danger`, `--on-accent-3`.
   - `--amber` (`#fbbf24`) dan `--red` (`#f87171`) dari `:root` gelap tidak dioverride di mode terang (kontras `< 2:1` pada panel putih).
   - `.kind-tag.api` dan `.cu-slot-btn` memakai `color: #1d1d1f` hardcode di atas `--accent-3` gelap pada tema ASCII mode terang.

### Perbaikan
- **Token warna ikon terhitung WCAG untuk seluruh 25 tema (terang & gelap)**:
  - Menambahkan `getThemeIconTokens(themeId, mode)` + helper kontras WCAG (`getContrastRatio`, `ensureContrastHex`, `compositeOverBg`) di `renderer/theme-logic.js` yang menjamin kontras `iconColor >= 7.0:1`, `iconAccent/iconMuted/iconOk/iconWarn/iconDanger >= 4.5:1` terhadap `bg` dan `panel`, serta `iconOnAccent >= 4.5:1` terhadap `acc` untuk **semua 50 kombinasi (25 tema × terang/gelap)**.
  - `applyTheme()` menerapkan seluruh token `--icon-*` & `--on-accent-3` ke `document.body.style` serta menggambar ulang grafik 7 hari Monitor saat tema/mode berubah.
- **Ikon UI SVG murni `currentColor` (`HAE_UI_ICONS`) tanpa merusak `with icons`**:
  - Seluruh 6 set `HAE_ICONS` (`neo`, `glass`, `clean`, `pastel`, `midnight`, `sunset` × 15 ikon) tetap utuh.
  - Menambahkan `HAE_UI_ICONS` (22 SVG `currentColor` tanpa warna hex hardcode) di `renderer/icons.js` dan mengganti seluruh emoji hardcode di sidebar, Dashboard Kuota, Monitor (termasuk badge ikon kartu KPI), Auto Approve, Orca, Topbar, Hibernated View, dan Chat Bar.
  - Mengganti selector keterbacaan `with icons` di `renderer/styles.css` menjadi `body[data-icon-style="..."]` agar mencakup seluruh 25 tema, memperbaiki mode gelap `neo` tanpa membalik warna kuning, menambahkan default semantik mode terang (`--green`, `--amber`, `--red`), dan memperbaiki `.kind-tag.api` / `.cu-slot-btn` memakai `--on-accent-3`.

---

## 3. File yang Diubah

- `renderer/theme-logic.js` — Validasi & fallback tema (`resolveSafeTheme`, `selectTheme`, `getThemePickerState`, `serializeThemeSettings`, `deserializeThemeSettings`) + kalkulasi token kontras ikon WCAG (`getThemeIconTokens`, `getContrastRatio`).
- `renderer/theme-engine.js` — Guard `try/catch` penuh, callback `onError`, render frame pertama instan pada `configure()`, dan status `{ ok, activeBg, error }`.
- `renderer/icons.js` — Menambahkan `HAE_UI_ICONS` (SVG murni `currentColor`); 6 set `HAE_ICONS` `with icons` tetap utuh.
- `renderer/index.html` — UX status/notice/error Pemilih Tema & toggle ON/OFF, serta penggantian ikon emoji hardcode dengan `[data-ui-icon]`.
- `renderer/app.js` — Alur pilih tema langsung simpan + verifikasi persistensi + fallback aman tanpa blank, disable pemilih saat Tema OFF, penerapan token ikon + `data-icon-style`, handler error wallpaper & engine, dan ikon SVG bertoken di Dashboard/Monitor/Orca/Sidebar.
- `renderer/styles.css` — Blok eksplisit `clean` dark, token `--icon-*` & semantik mode terang/gelap, aturan `body[data-icon-style="..."]` untuk 25 tema, perbaikan `bg-fx-ready` & hapus nested `backdrop-filter` pada modal, gaya disabled/notice/error Pemilih Tema, dan gaya ikon Dashboard/Monitor.
- `main.js` — `saveStore()` atomik (`.tmp` + `renameSync`), logging error `loadStore()`, normalisasi & guard `setBackgroundColor` pada `settings:set`.
- `scripts/test-theme.js` — Tambahan 6 tes unit baru (persistensi tema, fallback aman tanpa blank + simulasi error engine, toggle OFF -> pemilih disabled, blok CSS lengkap 25 tema, kontras ikon 25 tema × 2 mode, integritas SVG ikon & `with icons`).

*(Tidak menyentuh `package.json`, tidak build ZIP, tidak push GitHub, key API tetap terenkripsi di Keychain/safeStorage.)*

---

## 4. Hasil Verifikasi & Tes

- `node --check` (`main.js`, `renderer/theme-logic.js`, `renderer/theme-engine.js`, `renderer/icons.js`, `renderer/app.js`, `scripts/test-theme.js`): **semua lolos tanpa error**.
- Verifikasi statis: **248/248 DOM ID** cocok, **21/21 `HAE_UI_ICONS` ref** cocok, **0** panggilan `localStorage`, `package.json` tetap `v0.4.0`.
- Hasil suite tes unit:
  - `node scripts/test-theme.js`: **15/15 lolos, 0 gagal**
  - `node scripts/test-reply.js`: **30/30 lolos, 0 gagal**
  - `node scripts/test-api.js`: **34/34 lolos, 0 gagal**
  - `node scripts/test-quota.js`: **19/19 lolos, 0 gagal**
  - **Total: 98/98 tes lolos, 0 gagal.**
