# AGY-RUN2 — Multi-Provider Akun Web / Akun API (v0.4.0)

Tanggal: 12 Des 2026  
Fokus: Implementasi fitur Multi-Provider Akun Web (Muse, Claude, Gemini — ChatGPT Web SKIP) & Akun API (OpenAI-compatible) sesuai desain `v4-design/opus-multiprovider.md` dan `v4-design/prototipe-multiprovider.html`.

---

## 1. File yang Diubah & Dibuat

### File Baru
- `api-logic.js` — Modul logika murni multi-provider (tanpa dependensi Electron agar dapat diuji langsung oleh Node): definisi provider Web (`muse`, `claude`, `gemini`), normalisasi & migrasi akun lama, parser streaming SSE OpenAI-compatible + fallback non-stream JSON, tabel tarif & kalkulasi biaya dolar/token, estimasi pra-kirim, kuota 3 keadaan (`known` / `stale` / `unknown` + `status-only` Gemini), parser urutan `@mention` akun, pemindai & pembaca `@mention` file proyek lokal (batas 200KB, tolak file biner/null-byte, tolak file rahasia `.env`/`.key`/`id_rsa`/dll., tolak path traversal & symlink keluar folder), pembangun konteks lintas provider (API full thread vs Web mention + 3 pesan terakhir), taksonomi error koneksi API, serta enkripsi/dekripsi backup `scrypt` + `AES-256-GCM`.
- `scripts/test-api.js` — Suite tes unit baru (34 tes) untuk seluruh logika API & multi-provider.
- `v4-design/AGY-RUN2-MULTIPROVIDER.md` — Laporan ringkasan ini.

### File Diubah
- `main.js` — Penyimpanan API key wajib lewat Electron `safeStorage` (`hae-secrets.json`, mode `0600`, tidak pernah plaintext), migrasi akun lama, dukungan slot Web terisolasi untuk `muse` / `claude` / `gemini` + pembacaan status & kuota web (`scrapeWebMetaScript`), `fetch` streaming SSE OpenAI-compatible (`streamApiCompletion`) + tes koneksi `/models`, chat 1-on-1 panel Akun API + ganti model + pilih folder proyek + `@mention` file, Chat Utama lintas provider dengan reply slots dikunci urutan `@mention` (tidak reflow), Stop & Coba lagi per slot (`AbortController` / stop web polling), reorder akun (`account:reorder`), dukungan Akun API di Broadcast, dan ekspor/impor backup terenkripsi antar perangkat (`backup:export` / `backup:import`).
- `preload.js` — Ekspos API IPC baru di `window.hae` sambil tetap kompatibel dengan signature pemanggilan lama.
- `renderer/index.html` — Markup baru untuk kartu sidebar multi-provider, modal tambah/edit akun 2 jalur (Akun Web: Muse/Claude/Gemini tanpa ChatGPT; Akun API: Base URL + preset + Keychain + Model + Folder proyek + Tes koneksi), panel chat 1-on-1 Akun API, upgrade Chat Utama (header isolasi, total biaya API hari ini, popup autocomplete `@mention` akun & `@file`, estimasi pra-kirim), popover detail kuota, dan seksi Backup & Pemulihan Terenkripsi di Pengaturan.
- `renderer/app.js` — Implementasi UI penuh untuk drag & drop urutan akun di sidebar, tag `WEB`/`API`, kuota 3 keadaan + popover detail, banner/tombol `Udah masuk` untuk login Web, panel chat Akun API (streaming, ganti model, folder proyek, context chips, `@file`, Stop/Coba lagi), Chat Utama lintas provider (slot terkunci urutan `@mention`, streaming kursor blok + biaya untuk API, checklist tahapan jujur + timer untuk Web, Stop/Coba lagi per slot, catatan `seen: ...`), Broadcast lintas provider, dan ekspor/impor backup terenkripsi.
- `renderer/styles.css` — Penambahan CSS komponen v0.4.0 di bagian akhir menggunakan CSS variables yang sudah ada (tanpa menyentuh definisi 6 tema maupun animasi yang sudah ada).

### File Tidak Disentuh (sesuai batasan)
- `package.json` — Versi tetap `"0.3.3"`.
- `reply-logic.js` & `scripts/test-reply.js` — Utuh, tetap 25/25 lolos.
- `renderer/icons.js`, tema/animasi bawaan, build ZIP, dan GitHub push tidak disentuh.

---

## 2. Fitur yang Jalan

1. **Model Data Akun & Sidebar Bebas Urut**:
   - Tiap akun memiliki `kind: 'web' | 'api'` dan `provider` (`muse` | `claude` | `gemini` untuk Web; `api` + `baseUrl` + `model` + nama bebas + `projectDir` opsional untuk API). Akun lama otomatis dimigrasi menjadi `kind: 'web', provider: 'muse'`.
   - Kartu akun seragam di sidebar: drag handle `⠿`, monogram tile (`Mu`/`Cl`/`Ge`/`⚡`) atau foto kustom, nama + tag mono `WEB`/`API`, subtitle provider/model, dan kuota/biaya hero di kanan.
   - Drag & drop langsung di sidebar tersimpan permanen lewat `account:reorder`.
2. **Akun API & Keychain (`safeStorage`)**:
   - Alur tambah akun 2 jalur (`Buka lewat browser` vs `Pakai API key`), preset Base URL (`OpenAI`, `OpenRouter`, `Ollama lokal`), tombol Tempel key, `Tes koneksi` ke `/models` dengan taksonomi error jelas (401/403, 404 `/v1`, 429, ENOTFOUND, ECONNREFUSED) + isi otomatis daftar model, dan simpan tetap bisa dilakukan meski belum dites (ditandai titik amber).
   - API key WAJIB dienkripsi via `safeStorage.encryptString` dan disimpan terpisah di `hae-secrets.json` (mode `0600`); tidak pernah disimpan di `localStorage`, tidak pernah ditulis ke `hae-store.json`, dan tidak pernah dikirim balik ke renderer. Jika `safeStorage` tidak tersedia, aplikasi menolak menyimpan key plaintext dan melaporkan error jujur.
   - Chat 1-on-1 panel Akun API: streaming OpenAI-compatible SSE (dengan fallback JSON jika server tidak mendukung SSE), pemilih model di chat bar yang langsung memperbarui model aktif untuk sidebar & Chat Utama, tampil biaya dolar + token per balasan dan total harian di sidebar & header.
3. **Akun Web (`Muse`, `Claude`, `Gemini`)**:
   - Slot terisolasi per akun (`persist:hae-<id>`). **ChatGPT Web di-SKIP** dan tidak muncul di kode/UI.
   - Status login jujur (`pending` dengan tombol `Udah masuk ✓` di topbar, `needs-login` bila halaman login terdeteksi).
   - **Gemini Web** hanya menampilkan status kerja (`Bekerja` / `Diam` / `Tidur`, tanpa usage).
   - **Claude Web** membaca persen usage mingguan + reset + status jika terlihat di DOM, kalau tidak tampil `?` (atau versi basi `2j lalu` dengan opacity 55% jika pembacaan terakhir >30 menit).
4. **Chat Utama Lintas Provider**:
   - `@mention` akun lintas provider dengan autocomplete; urutan slot balasan dikunci persis mengikuti urutan `@mention` (atau pilihan chip default) dan **tidak pernah reflow** saat salah satu selesai duluan.
   - Ringkasan giliran (`X dari Y selesai · Z masih jalan`) dan total biaya API hari ini di header.
   - **API slot**: estimasi pra-kirim di atas composer, streaming inline + kursor blok, footer `in · out · $cost · dtk · seen: seluruh thread (...)`.
   - **Web slot**: checklist tahapan jujur (`Buka halaman` → `Mengetik di kotak chat` → `Menunggu balasan (biasanya 20–60 dtk) · N dtk`), teks parsial tampil saat mulai muncul, footer `N dtk · seen: mention + K pesan terakhir`.
   - Tombol **Stop** dan **Coba lagi** independen per slot (Coba lagi API menampilkan estimasi biaya `~$0.00X` sebelum menagih ulang).
   - Kuota 3 keadaan (`diketahui` / `basi` / `?`) + popover detail saat angka kuota/biaya di sidebar diklik.
5. **Folder Proyek + `@mention` File (HANYA Akun API)**:
   - Pemilih folder lokal native Electron per Akun API (di form tambah/edit akun & di header panel Akun API).
   - Autocomplete `@namafile` dan context chips di panel Akun API maupun di Chat Utama (saat ada Akun API ber-folder proyek).
   - Proteksi keamanan: batas 200KB per file, tolak file biner (ekstensi & deteksi null-byte), tolak file rahasia (`.env`, `.env.*`, `*.key`, `*.pem`, `id_rsa`, `credentials.json`, `.npmrc`, `.netrc`, dll.), serta tolak path traversal (`../`) dan symlink keluar folder proyek.
   - Akun Web tidak memiliki pemilih folder proyek dan tidak menerima `@mention` file.
6. **Backup / Export-Import Terenkripsi**:
   - Di Pengaturan → *Backup & Pemulihan Akun*: enkripsi pakai kata sandi (`scrypt` + `AES-256-GCM`) menjadi file `.haemuse` berisi daftar akun, API key (didekripsi dari Keychain lalu dienkripsi ulang dengan sandi backup sehingga portabel antar Mac), dan opsional cookies sesi Akun Web.
   - Impor memverifikasi kata sandi + authTag GCM, menyimpan ulang API key ke Keychain lokal di Mac tujuan, dan memulihkan cookies sesi Web ke partisi `persist:hae-<id>`.

---

## 3. Hasil Tes & Verifikasi

- `node scripts/test-reply.js`: **25/25 lolos, 0 gagal** (regresi Chat Utama Web aman).
- `node scripts/test-api.js`: **34/34 lolos, 0 gagal** (provider web tanpa ChatGPT, migrasi akun, parser SSE multi-chunk/usage/error/non-stream, biaya token & Ollama lokal `$0`, kuota 3 keadaan + Gemini status-only, urutan `@mention` terkunci, `@mention` file proyek + batas 200KB + anti-biner + anti-secret + anti-traversal/symlink, konteks builder API vs Web, roundtrip & anti-tamper backup AES-256-GCM, taksonomi error API).
- `node --check api-logic.js main.js preload.js reply-logic.js renderer/app.js scripts/test-reply.js scripts/test-api.js`: **semua lolos tanpa error sintaks**.
- Validasi `vm.Script` pada seluruh 11 skrip injeksi in-page (`scrapeWebMetaScript` untuk muse/claude/gemini, `waitComposerScript`, `sessionScript`, `listSessionsScript`, `installReplyObserverScript`, `replySnapshotScript`, `broadcastScript`, `stopWebGenerationScript`): **semua lolos tanpa error sintaks/escaping**.
- Verifikasi statis: **121/121 DOM IDs** di `renderer/app.js` cocok dengan `renderer/index.html`; **34/34 IPC channels** di `preload.js` cocok dengan handler di `main.js`; **0 pemanggilan `localStorage`** di seluruh codebase; `package.json` tetap `"0.3.3"`.

---

## 4. Sisa Risiko & Kerja yang Belum Selesai

1. **Verifikasi langsung DOM live Claude Web & Gemini Web**: Lingkungan build tidak memiliki sesi login live `claude.ai` maupun `gemini.google.com`. Selector composer (`div.ProseMirror[contenteditable="true"]`, `rich-textarea div[contenteditable="true"]`), tombol kirim, pembacaan balasan (`replySnapshotScript`), serta regex scraping usage mingguan Claude Web (`scrapeWebMetaScript`) perlu diverifikasi sekali secara langsung di aplikasi Electron saat sudah login, karena struktur DOM situs pihak ketiga bisa berubah sewaktu-waktu.
2. **Pembacaan usage mingguan Claude Web saat tidak berada di halaman usage**: Di `claude.ai`, angka persen usage mingguan sering hanya tampil di halaman `/settings/usage` (bukan di halaman chat utama). Saat ini HaeMuse jujur menampilkan `?` (atau persentase terakhir + `Xj lalu` jika pernah terbuka di halaman usage) tanpa melakukan navigasi latar tersembunyi yang bisa mengganggu sesi aktif user.
3. **Tarif harga model API custom/baru**: Tabel harga per 1M token di `api-logic.js` mencakup keluarga model populer (OpenAI, Claude, Gemini, DeepSeek, dan `$0` untuk Ollama/localhost) serta fallback moderat (`$1/$3` per 1M token) untuk model tak dikenal. Harga aktual provider OpenRouter/proxy kustom tertentu dapat berbeda tipis dari estimasi bawaan sampai ada pengaturan tarif kustom per akun.
4. **Impor cookies lintas Mac / OS**: Pemulihan cookies Web lewat `ses.cookies.set` bersifat best-effort; beberapa situs (seperti Google/Gemini atau Cloudflare) mengikat sesi ke fingerprint/device token atau `SameSite`/cookie terenkripsi tertentu sehingga akun Web tertentu mungkin tetap meminta login ulang setelah pindah Mac (status akan jujur berubah menjadi `Perlu login`).
5. **Uji runtime Electron GUI di macOS**: Karena lingkungan ini adalah Linux headless tanpa display/Keychain macOS, interaksi visual Electron (drag & drop, native folder/save dialog, Keychain `safeStorage` macOS) perlu diuji cepat sekali secara manual saat dijalankan di Mac.
