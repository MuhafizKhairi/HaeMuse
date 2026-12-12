# AGY-RUN3 — Dashboard Kuota, Monitor 7 Hari, Chat Bar Obsidian Prism & Fitur Orca (v0.4.0)

Tanggal: 12 Des 2026  
Fokus: Implementasi Dashboard Kuota per akun, Monitor Akun + grafik aktivitas 7 hari (native Canvas), Auto Approve berkategori dengan kunci keamanan keras, Chat Bar ala Obsidian Prism (model picker + reasoning slider + quota/overview popup + context chips + pixel companion original + Follow Model accent + Motion Level, SKIP Turbo), dan 5 fitur desktop Orca (hibernation + session restore, Bots persona + "Butuh kamu", hot-swap tanpa kehilangan konteks, scheduled automations terlihat & aman; Mobile companion BUKAN v0.4.0).

---

## 1. File yang Diubah & Dibuat

### File Baru
- `quota-logic.js` — Modul logika murni (tanpa dependensi Electron agar dapat diuji langsung lewat Node):
  - Dashboard kuota tunggal (`getAccountQuotaSummary`, `parseWebQuotaText`, `formatCountdown`): bar 5-jam & mingguan, estimasi reset, deteksi data basi (`>30 menit` → `2j lalu`), Web tak terbaca (`?`), Gemini Web tetap status-only, dan integrasi token + dolar dari `api-logic.js`.
  - Monitor akun & analitik lokal (`normalizeMonitor`, `recordActivity`, `getSevenDaySeries`, `getThirtyDayHeatmap`, `computeMonitorSummary`, `getAccountWorkStatus`): sesi minggu ini, login `x/y`, tab hangat/tidur, total dibuka, seri 7 hari, heatmap 30 hari, perbandingan novel *Three-Body Problem*, dan status kerja jujur (`Sedang bekerja` / `Diam` / `Tidur, butuh bangun dulu` + terakhir aktif).
  - Auto Approve berkategori (`normalizeAutoApprovePolicy`, `detectSensitiveAction`, `evaluateAutoApprove`): 3 kategori toggle (`uploadLink`, `driveStorage`, `sendMessage`) dan 4 kategori **SELALU MANUAL** (`payment`, `deleteData`, `password`, `otp`) yang tidak pernah bisa diaktifkan.
  - Helper Chat Bar Obsidian Prism (`getModelBadge`, `getModelAccentColor`, `REASONING_EFFORTS`, `MOTION_LEVELS`).
  - Logika Orca: validasi URL restore aman (`isSafeRestoreUrl`), Bots persona (`normalizePersona`, `buildPersonaSystemPrompt`, `computeNeedsYou`), hot-swap handoff (`buildHandoffContext`), dan scheduled automations (`normalizeAutomation`, `computeNextRunAt`, `isAutomationDue`, `checkAutomationSafety`, `formatScheduleLabel`).
- `scripts/test-quota.js` — Suite tes unit baru (**19 tes**) untuk seluruh logika kuota, monitor, Auto Approve, chat bar, dan fitur Orca + keamanan anti-pembayaran/password/OTP.
- `v4-design/AGY-RUN3-DASHBOARD-CHATBAR.md` — Ringkasan hasil pengerjaan ini.

### File Diubah
- `main.js` — Integrasi `quota-logic.js`:
  - Penyimpanan setting baru (`pixelCompanion`, `followModelAccent`, `motionLevel`, `autoApprove` dengan pemaksaan manual untuk kategori sensitif), data `monitor`, `automations`, `persona`, `hibernation`, dan `reasoningEffort` per Akun API.
  - View mode `dashboard` sejajar dengan `chat-utama` dan slot akun.
  - Hibernation + session restore nyata: `unloadView` menyimpan `lastUrl` (tervalidasi domain provider via `isSafeRestoreUrl`) & `hibernatedAt`, `createView` memulihkan `lastUrl` saat dibangunkan (`account:wake`), plus pelacakan `did-navigate`/`did-navigate-in-page`.
  - `scrapeWebMetaScript` + `refreshWebMeta` mem-parsing jendela 5-jam, mingguan, dan estimasi reset via `parseWebQuotaText`.
  - `streamApiCompletion` menyisipkan system prompt dari memori Persona Bot dan mengirim `reasoning_effort` (dengan fallback otomatis bila endpoint 400 menolak parameter tersebut).
  - Pelacakan aktivitas monitor otomatis saat buka akun, kirim chat API, Chat Utama, Broadcast, dan Automasi.
  - IPC baru: `account:wake`, `account:reset`, `account:setPersona`, `account:ackNeedsYou`, `quota:refreshAll`, `api:setReasoningEffort`, `hotswap:run`, `hotswap:clear`, `automations:add/update/toggle/remove/runNow`.
  - Scheduler latar ringan (`setInterval` 30 detik, dibersihkan pada `before-quit`) dengan penjagaan `checkAutomationSafety` wajib sebelum eksekusi.
- `preload.js` — Ekspos 15 API IPC baru di `window.hae` tanpa mengubah kompatibilitas API lama.
- `renderer/index.html` — Penambahan tombol navigasi **Dashboard & Monitor** (dengan badge jumlah akun "Butuh kamu"), layar jujur `#hibernated-view` (`Tidur, butuh bangun dulu`), panel `#dashboard-panel` 4 tab (`Kuota`, `Monitor & Aktivitas`, `Auto Approve`, `Bots & Automasi`), upgrade chat bar ala Obsidian Prism di `#api-chat` & `#chat-utama` (model picker, tombol kuota, pixel companion original "Musi", context chips, tombol Hot-Swap; tanpa Turbo toggle), popover bersama `#prism-model-dropdown` & `#prism-quota-popup`, kontrol `Pixel Companion` / `Accent Follow Model` / `Motion Level` di Pengaturan, serta modal Persona Bot, Scheduled Automation, dan Hot-Swap.
- `renderer/app.js` — Implementasi penuh UI Dashboard Kuota, Monitor Akun + grafik `<canvas>` 7 hari tanpa library baru (HiDPI-aware, ikut warna tema), Auto Approve berkategori, Bots Persona + badge "Butuh kamu" di sidebar, Scheduled Automations terlihat + riwayat jalan, Hot-Swap akun + banner handoff, Obsidian Prism Model Picker + Reasoning Effort slider (API saja) + Quota/Overview Popup (bar 5-jam/mingguan + heatmap 30 hari + kalimat lucu novel *Three-Body Problem*) + Context Chips dengan tombol `×` + Accent `Follow Model` + `Motion Level`.
- `renderer/styles.css` — Penambahan blok CSS baru di bagian paling akhir file (append-only) menggunakan CSS variables yang sudah ada, termasuk sprite CSS pixel-art original 100% ("Musi") tanpa menyentuh 6 tema bawaan maupun animasi lama.

### File Tidak Disentuh (sesuai batasan)
- `package.json` — Versi tetap `"0.3.3"`.
- `reply-logic.js` & `scripts/test-reply.js` — Utuh, tetap **25/25 lolos**.
- `api-logic.js` & `scripts/test-api.js` — Utuh, tetap **34/34 lolos**.
- `renderer/icons.js`, 6 tema bawaan, animasi lama, ZIP build, dan GitHub push tidak disentuh.

---

## 2. Fitur yang Jalan

1. **Dashboard Kuota per Akun (Single Source of Truth)**:
   - Sidebar, panel Dashboard Kuota, dan Quota Popup di chat bar membaca sumber data kuota yang sama.
   - **Akun Web** (`Muse`, `Claude`): menampilkan persen 5-jam & mingguan + estimasi reset bila terbaca dari halaman slot, status basi (`2j lalu`) bila stempel waktu `>30 menit`, dan `?` bila tidak tersedia. **Gemini Web** tetap jujur menampilkan status kerja saja.
   - **Akun API**: menampilkan dolar + token harian & kumulatif dari `api-logic.js` beserta estimasi bar 5-jam/mingguan dan hitung mundur reset.
2. **Monitor Akun & Grafik Aktivitas 7 Hari**:
   - Ringkasan 4 kartu KPI: Sesi minggu ini, Login `x/y`, Tab hangat / tidur, dan Total dibuka.
   - Grafik batang 7 hari terakhir pada `<canvas id="monitor-chart-7d">` murni tanpa library eksternal.
   - Daftar status per akun (`Sedang bekerja` / `Diam` / `Tidur, butuh bangun dulu` + terakhir aktif), tombol **Bangunkan/Tidurkan**, **Edit**, **Reset**, dan tombol selesai untuk status **Butuh kamu**.
3. **Auto Approve Berkategori**:
   - Toggle ON/OFF per kategori aman: **Upload & Link**, **Storage Drive**, dan **Kirim Pesan**.
   - **Pembayaran**, **Hapus Data**, **Password**, dan **OTP** selalu terkunci manual (`disabled` di UI, dipaksa `false` di `normalizeAutoApprovePolicy`, dan diblokir otomatis oleh `detectSensitiveAction` / `evaluateAutoApprove` / `checkAutomationSafety`).
4. **Chat Bar ala Obsidian Prism (SKIP Turbo)**:
   - **Model Picker Dropdown** bersama untuk panel Akun API & Chat Utama: daftar model + badge (`Fast`/`Pro`/`Reasoning`/`Local`), input model kustom, tombol `View Usage ↗`, dan **Reasoning Effort slider** (`Off`–`High`) khusus Akun API. Untuk Akun Web tampil terkunci (`🔒 Terkunci`) tanpa slider reasoning.
   - **Quota & Overview Popup**: tab *Quotas* (bar 5-jam + mingguan + persen + estimasi reset + badge *Healthy/Warning/Stale/Unknown* + *Refresh telemetry*) dan tab *Overview* (Sessions, Messages, Total tokens, Active days, Favorite model, heatmap 30 hari, kalimat lucu rasio novel *Three-Body Problem*).
   - **Context Chips** interaktif di atas input (khusus Akun API ber-folder proyek) dengan tombol `×` untuk melepas `@file` dari input.
   - **Pixel Companion Original ("Musi")**: 1 sprite pixel-art 8×7 original buatan CSS `box-shadow` (bukan aset Obsidian Prism) di atas chat bar dengan animasi idle/bekerja dan toggle ON/OFF di Pengaturan.
   - **Accent "Follow Model" + Motion Level**: aksen chat bar (`--chat-accent`) mengikuti keluarga model API aktif; `Motion Level` (`off`/`subtle`/`standard`/`ultra`) mengendalikan animasi global.
5. **Fitur Orca (5 desktop fitur; Mobile companion TIDAK dibuat)**:
   - **Hibernation + Session Restore**: status jujur `"Tidur, butuh bangun dulu"`, layar tidur hemat RAM dengan URL sesi terakhir, tombol **Bangunkan & Pulihkan Sesi** yang memulihkan URL aman di partisi login persisten.
   - **Bots sebagai Persona**: nama persona, memori tetap (otomatis disisipkan sebagai `system` prompt pada Akun API), ringkasan jadwal, dan badge **"Butuh kamu"** di sidebar & navigasi Dashboard saat login ulang diperlukan, automasi diblokir/gagal, atau ditandai manual.
   - **Hot-Swap Akun Tanpa Kehilangan Konteks**: tombol `⇄ Hot-Swap` di topbar & chat bar memindahkan hingga 6 pesan terakhir + draf teks ke akun tujuan (diteruskan otomatis pada kirim berikutnya untuk Akun API; banner salin cepat untuk Akun Web).
   - **Scheduled Automations Terlihat**: daftar automasi per akun di Dashboard dengan jadwal (`interval`/`daily`/`weekly`), toggle ON/OFF, tombol **Jalankan Sekarang**, **Riwayat Jalan** (waktu, status, ringkasan), dan proteksi keras anti-pembayaran/hapus data/password/OTP.

---

## 3. Hasil Tes & Verifikasi

- `node scripts/test-quota.js`: **19/19 lolos, 0 gagal**.
- `node scripts/test-reply.js`: **25/25 lolos, 0 gagal**.
- `node scripts/test-api.js`: **34/34 lolos, 0 gagal**.
- `node --check` pada semua file JS (`quota-logic.js`, `api-logic.js`, `reply-logic.js`, `main.js`, `preload.js`, `renderer/app.js`, `scripts/test-quota.js`, `scripts/test-reply.js`, `scripts/test-api.js`): **semua lolos tanpa error**.
- Verifikasi statis:
  - **206/206 DOM IDs** di `renderer/app.js` cocok dengan `renderer/index.html` (0 missing).
  - **47/47 IPC invoke channels** di `preload.js` memiliki handler di `main.js` (0 missing).
  - **50/50 panggilan `window.hae.*`** di `renderer/app.js` tersedia di `preload.js` (0 missing).
  - **0 pemanggilan `localStorage`** di seluruh kode; tidak ada secret plain text baru.
  - `scrapeWebMetaScript` (`muse`/`claude`/`gemini`) tervalidasi kompilasi `vm.Script`.
  - `package.json` tetap `"0.3.3"`.

---

## 4. Sisa Risiko & Kerja

1. **Verifikasi GUI Electron & DOM live**: Karena lingkungan ini Linux headless tanpa display, rendering visual `<canvas>` 7 hari, posisi popover chat bar di berbagai ukuran jendela, animasi pixel companion, serta pembacaan kuota 5-jam/mingguan pada DOM live `claude.ai` dan `muse.ai` perlu diuji cepat secara manual di macOS.
2. **Automasi ke Akun Web saat slot sedang tidur**: Scheduler automasi akan membangunkan slot Web sebentar lalu menidurkannya lagi bila `autoResleep` aktif; jika akun Web sedang `needs-login` atau CAPTCHA muncul di situs pihak ketiga, pengiriman akan gagal jujur dan menandai akun `"Butuh kamu"` agar user turun tangan langsung.
3. **Deteksi pola aksi sensitif berbasis heuristik teks**: `detectSensitiveAction` mencakup kata kunci ID/EN umum untuk pembayaran, hapus data, password, dan OTP. Untuk skenario sangat spesifik atau bahasa lain, pola regex di `quota-logic.js` mudah diperluas di masa depan tanpa mengubah arsitektur.
4. **Budget lunak bar kuota Akun API**: Karena API OpenAI-compatible tidak menyediakan endpoint persentase jendela 5-jam standar, bar 5-jam/mingguan Akun API saat ini memakai budget lunak lokal default (`$2/hari` & `$10/minggu` atau 250k/1.5M token untuk model lokal `$0`) sambil tetap menampilkan angka dolar & token aktual secara persis. Pengaturan budget kustom per akun di UI bisa ditambahkan di iterasi berikutnya.
