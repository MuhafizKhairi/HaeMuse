# AGY-RUN1 — Perbaikan Bug Ekstraksi Chat Utama v0.3.3

Tanggal: 12 Des 2026  
Fokus: Memperbaiki bug Chat Utama v0.3.3 di mana daftar sesi/riwayat dari sidebar ikut tertangkap sebagai "balasan".

---

## 1. File yang Diubah

- `main.js` — Pembatasan pengambilan snapshot DOM (`replySnapshotScript`) dan filter mutasi (`installReplyObserverScript`) agar hanya membaca kontainer percakapan.
- `reply-logic.js` — Penolakan blok area non-chat (`isExcludedBlock`), deteksi pola daftar sesi/riwayat (`isSessionList`, `filterSessionRuns`), dan batas panjang balasan (`MAX_REPLY_CHARS = 20000`, `truncateReply`).
- `scripts/test-reply.js` — Penambahan 11 tes regresi baru (total 25 tes).
- `v4-design/AGY-RUN1-CHAT-UTAMA.md` — Dokumen ringkasan ini.

Tidak ada perubahan pada `package.json`, `renderer/app.js`, tema, fitur broadcast, maupun build/ZIP/GitHub.

---

## 2. Apa yang Diperbaiki

### A. Pembatasan Snapshot DOM di `main.js`
1. **Selector pengecualian (`CHAT_EXCLUDED_SEL`)**: Mengecualikan `nav`, `aside`, `header`, `footer`, `form`, `role="navigation|complementary|banner|contentinfo|menu|menubar|tablist|dialog"`, kontainer sidebar/sidenav/drawer, daftar sesi/riwayat (`session-list`, `session-item`, `chat-list`, `conversation-list`, `thread-list`, `history-list`, `history-sidebar`, `recent-chats`, dll.), serta area komposer (`composer`, `chat-input`, `input-area`, `prompt-input`, `message-input`, `textarea`, `input`, `[contenteditable="true"]`, `[role="textbox"]`).
2. **Deteksi kontainer percakapan (`pickChatRoot`)**: Memulai penelusuran dari elemen komposer ke atas untuk mengunci kolom percakapan yang terpisah secara horizontal dari panel sidebar (menangani sidebar berbasis `<div>`/Tailwind tanpa tag `<aside>`/`<nav>`), dengan fallback aman ke `<main>` / `[role="main"]` dan `document.body` (tetap dengan penyaringan pengecualian ketat).
3. **Filter elemen interaktif & daftar tautan**:
   - Menolak elemen yang memuat kontainer terlarang (`nav`, `aside`, komposer).
   - Menolak tautan/tombol/item daftar sesi (`a`, `button`, `<li>` yang didominasi tautan, dan kontainer yang didominasi >= 4 tautan pendek).
   - Memperbaiki deteksi `roleOf` (`Muse` -> `muse` karena string `tag` sudah huruf kecil).
   - Menandai blok valid dari area percakapan dengan `area: 'chat'` dan mempertahankan baris baru (`\n`) pada teks blok agar heuristik daftar sesi di `reply-logic.js` dapat membaca struktur baris.
4. **Ekor teks bersih (`extractCleanTail`)**: Mengganti `main.innerText` mentah dengan `TreeWalker` di dalam `chatRoot` yang melewati seluruh node di area terlarang.
5. **Filter `MutationObserver` (`installReplyObserverScript`)**: Mengabaikan mutasi DOM yang hanya terjadi di area sidebar/nav/daftar sesi/komposer agar status streaming (`mutAt`) tidak terganggu pembaruan sidebar.

### B. Penyaringan & Batas Panjang di `reply-logic.js`
1. **Penolakan area non-chat (`isExcludedBlock`)**: Menolak blok dengan penanda `inMain: false`, `inSidebar`, `inNav`, `isSessionList`, `excluded`, atau `area`/`zone`/`source`/`section`/`container`/`role` yang menunjuk sidebar/nav/sesi/riwayat/header/footer/komposer sebelum masuk ketiga jalur deteksi (sehingga judul sesi baru di sidebar tidak bisa menjadi `echoIdx` palsu).
2. **Deteksi daftar sesi/riwayat (`isSessionList` & `filterSessionRuns`)**:
   - Mendeteksi daftar sesi multi-baris (label grup waktu seperti `Hari ini` / `Kemarin` / `Today` / `Yesterday` / `7 hari terakhir` / `Previous 7 Days`, stempel tanggal/waktu relatif, atau >= 5 baris judul pendek tanpa tanda baca kalimat).
   - Mendeteksi daftar sesi yang terlipat menjadi satu baris (di teks blok maupun jalur ekor `tail`).
   - Mendeteksi urutan beberapa blok terpisah (`filterSessionRuns`) yang membentuk daftar sesi tanpa membuang balasan asli yang muncul sesudahnya.
   - Tetap menjaga balasan asli berupa daftar poin markdown (`1.`, `- `) dan blok kode/tabel agar tidak salah ditolak.
3. **Batas panjang wajar (`MAX_REPLY_CHARS = 20000`, `truncateReply`)**: Memotong balasan yang melebihi 20.000 karakter secara rapi pada batas kata dan menambahkan catatan `… _(balasan dipotong karena melebihi batas panjang — cek slot akun ini untuk versi lengkapnya)_` dengan total panjang tetap `<= 20000`.
4. **Perilaku lama dipertahankan**: Echo filtering, tiga jalur deteksi (posisi setelah gema / multiset baseline / ekor `<main>`), streaming parsial langsung tampil, aturan selesai stabil 1,6–2,4 detik, dan batas keras 90 detik tetap utuh.

---

## 3. Hasil Tes & Verifikasi

- `node scripts/test-reply.js`: **25/25 lolos, 0 gagal** (14 tes lama + 11 tes baru mencakup blok daftar sesi multi-baris, urutan blok terpisah, blok area sidebar/nav/sesi/header/komposer, daftar sesi satu baris, deretan judul pendek tanpa tanggal, balasan asli setelah daftar sesi di jalur posisi & baseline, daftar poin markdown, serta pemotongan balasan > 20.000 karakter).
- `node --check main.js reply-logic.js renderer/app.js`: **lolos tanpa error sintaks**.
- Validasi `vm.Script` terhadap string skrip injeksi `installReplyObserverScript()` dan `replySnapshotScript()`: **lolos tanpa error sintaks/escaping**.

---

## 4. Sisa Risiko yang Masih Ada

1. **Belum diuji langsung terhadap DOM live `muse.ai` yang sedang login**: Lingkungan pengujian tidak memiliki sesi login live `muse.ai`, sehingga struktur DOM aktual Muse (khususnya jika ada perubahan kelas/layout terbaru, Shadow DOM, atau `iframe` internal) perlu diverifikasi sekali langsung di aplikasi Electron oleh pengguna.
2. **Layout tidak lazim / sidebar di dalam kontainer tanpa penanda**: Jika `muse.ai` merender daftar sesi di dalam kolom yang sama dengan komposer (mis. overlay/popover daftar sesi di atas area chat tanpa `role="dialog"`, tanpa kelas sidebar/list, dan bukan elemen tautan `<a href>`/`<button>`), perlindungan bergantung pada heuristik `isSessionList` dan `filterSessionRuns` di `reply-logic.js`.
3. **Edge case heuristik baris pendek**: Balasan asisten yang memang sengaja berbentuk >= 5 baris sangat pendek tanpa tanda baca, tanpa poin markdown, dan tanpa `role="assistant"` (mis. daftar 6 nama tanpa nomor/peluru) berpotensi dianggap mirip daftar judul sesi. Risiko ini rendah karena balasan AI hampir selalu memakai kalimat, peluru/nomor, atau berada di elemen ber-role `assistant`.
4. **Pemotongan pada batas 20.000 karakter**: Balasan sah yang sangat panjang (> 20.000 karakter, mis. kode panjang) akan dipotong di panel Chat Utama dengan catatan untuk melihat versi lengkap di slot akun terkait (sesuai tujuan keamanan agar daftar panjang tidak membanjiri panel).
