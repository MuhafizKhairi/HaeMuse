# Changelog HaeMuse

Semua perubahan penting per versi. Update besar berikutnya (**v4**) sedang
direncanakan — daftar bug yang diketahui ada di bawah dan di `TODO.md`.

## Bug yang diketahui (target v4)

- **Chat Utama: balasan kadang tertangkap sebagai daftar sesi/riwayat**
  (judul-judul sesi di sidebar muse.ai), bukan isi balasan. Ekstraksi harus
  dibatasi ke kontainer percakapan saja, mengecualikan sidebar/nav/daftar
  sesi, dan dibatasi panjang wajar.
- Tema Liquid Glass masih terasa kurang pas; menunggu referensi gaya baru.

## v0.3.3 — 12 Des 2026

- **Sidebar tidak berkedip lagi** saat tombol dipencet. Penyebabnya:
  daftar akun dibangun ulang total (innerHTML) di tiap perubahan state dan
  animasi masuknya keputar lagi. Sekarang daftar akun, profil, chip
  penerima, dan transkrip Chat Utama cuma dibangun ulang kalau isinya
  benar-benar berubah (diff); animasi masuk hanya untuk akun yang baru
  muncul; push state dari main di-dedupe.
- **Kirim tanpa klik akun dulu.** Sebelumnya pesan broadcast/Chat Utama
  sering tidak terkirim kalau slotnya belum diklik manual, walau statusnya
  terlihat online (slot latar di-throttle + disembunyikan, dan klik kirim
  langsung dianggap berhasil tanpa dicek). Sekarang slot tidak di-throttle
  dan tetap render di luar layar selama kirim, composer ditunggu sampai
  siap (halaman dimuat ulang sekali kalau kotak chat tidak ketemu), lalu
  pengiriman **diverifikasi**: pesan harus muncul di percakapan, atau
  composer kosong + Muse mulai generate. Kalau pesan masih tertahan di
  composer, retry sekali (aman, tidak dobel). Status slot sekarang nyata:
  "Memuat halaman…", "Aktif di latar", "Dibangunkan untuk kirim…".
- **Ikon beda per tema** dari with icons (withicons.com, lisensi MIT):
  Neo Brutal = brutal (tebal, chunky, bayangan keras), Liquid Glass =
  liquid (kaca tembus cahaya mengkilap), Pastel Lembut = clay (bulat lembut
  3D), Tengah Malam = chrome (metalik), Senja = gloss (warna aksen hangat),
  Klasik Bersih = line (garis minimalis). 15 ikon diganti semua: chat,
  terompet broadcast, beranda, muat ulang, bulan/matahari toggle,
  pengaturan, tambah, cari, pesawat kirim, hapus, centang chip, tutup,
  pengguna, edit. Ganti tema = ikon langsung ikut ganti; mode terang/gelap
  tetap terbaca. Kredit lisensi ada di README + Tentang.

## v0.3.2 — 12 Des 2026

- **Perbaikan darurat deteksi balasan Chat Utama** (v0.3.1 bisa nyangkut
  "menunggu balasan" >2 menit padahal balasan sudah ada di aplikasi Muse).
  Akar masalahnya tiga: (1) blok kontainer yang isinya gema pesan sendiri +
  balasan sekaligus langsung dibuang karena mengandung awalan Chat Utama,
  jadi balasannya ikut tertelan; (2) deteksi cuma mengandalkan perbandingan
  teks persis vs snapshot sebelum kirim, tanpa jalur cadangan; (3) slot yang
  ditunggu disembunyikan total selama Chat Utama terbuka — halaman
  tersembunyi bisa berhenti render, jadi balasan tidak muncul di DOM yang
  dibaca — ditambah timeout lama 180 detik.
- Perbaikannya: deteksi **tiga jalur** (blok setelah gema di urutan DOM,
  perbandingan baseline multiset, ekor teks halaman sebagai cadangan);
  balasan di dalam blok kontainer diekstrak, bukan dibuang; saringan gema
  tetap utuh. Slot yang ditunggu **tetap render di luar layar** (digeser,
  bukan disembunyikan) + MutationObserver buat tahu halaman masih streaming.
  Parsial streaming tampil secepatnya dan diperbarui di tempat; selesai saat
  teks stabil 1,6–2,4 detik atau tombol Stop hilang. **Batas keras 90
  detik**: parsial terakhir ditampilkan apa adanya + catatan, tidak akan
  menggantung lagi. Status menampilkan detik berjalan.
- Logika deteksi dipindah ke `reply-logic.js` dan diuji
  `scripts/test-reply.js` (14 simulasi: gema saja, streaming, kontainer,
  role meleset, balasan identik, batas keras) — semua lolos.

## v0.3.1 — 12 Des 2026

- **Perbaikan bug gema Chat Utama**: balasan tidak lagi menampilkan gema
  pesan sendiri ("Anda: [Chat Utama HaeMuse] …"). Blok pesan kini
  diklasifikasi perannya (user/asisten), blok berlabel "Anda:"/berawalan
  prefix disaring habis, dan balasan baru dideteksi dengan perbandingan
  multiset terhadap snapshot sebelum kirim. Timeout bangunkan slot
  tidur/jaringan lambat juga dinaikkan (muat halaman sampai 75 detik,
  tunggu kotak chat 15 detik).
- **Animasi di mana-mana**: transisi buka/tutup panel (Chat Utama ↔
  beranda) dan semua modal meluncur + memudar halus, bubble chat masuk
  dengan efek pop, item sidebar/broadcast muncul berjenjang, crossfade saat
  ganti tema/mode, micro-animasi hover/tekan tombol/chip/kartu, titik
  status aktif berdenyut, toast keluar beranimasi. Menghormati
  `prefers-reduced-motion`.
- **Chat Utama lebih hidup**: bubble pesan sendiri ada efek shimmer +
  pesawat kertas "mengirim…" selagi terkirim; tiap Muse yang ditunggu
  tampil bubble "sedang mengetik…" dengan tiga titik melompat (juga nempel
  di balasan streaming); tombol Kirim ada animasi pesawat kertas meluncur
  saat diklik/Enter.
- **Pengaturan lebih gampang ditutup** walau jendela kecil: klik area kosong
  di luar panel langsung keluar, Esc juga bisa, header lengket dengan
  tombol ✕ yang selalu kelihatan (tidak perlu scroll lagi).
- **Pemilih tema didesain ulang**: grid 2 kolom dengan pratinjau mini tiap
  tema (sidebar + bubble + tombol) dan tanda centang di tema aktif — tidak
  lagi menumpuk, enak milihnya.
- **Tema baru Liquid Glass** ala Apple: panel kaca buram tembus cahaya
  (backdrop blur + saturasi), highlight specular di tepi, latar gradasi
  lembut biru-ungu-oranye, sudut membulat besar. Mode terang & gelap, teks
  tetap kontras terbaca.
- Kredit di Tentang: **Dibuat oleh Muhafiz Khairi.**

## v0.3.0 — 12 Des 2026

- **Sistem tema + Pengaturan** — tombol Pengaturan di sidebar: pilihan tema
  (kartu swatch warna), mode terang/gelap, bahasa **Indonesia/English**,
  kecepatan cek balasan Chat Utama, auto-tidur slot, awalan pesan Chat
  Utama, versi + kredit. Semua tersimpan.
- **Tema bawaan**: **Neo Brutal** (default; semi-3D ala neo-brutalism:
  border tebal 2–3px, bayangan keras offset tanpa blur, tekstur titik,
  tombol chunky yang "tertekan" saat diklik — warnanya dilembutkan, aksen
  teal/violet/amber di krem hangat buat terang dan arang buat gelap, tidak
  sejreng referensinya), **Klasik Bersih** (tampilan v0.2), **Pastel
  Lembut**, **Tengah Malam**, **Senja**. Semua tema punya mode terang &
  gelap. Tema = set variabel CSS + token border/bayangan.
- **Foto per akun Muse** — upload foto saat tambah/edit akun (otomatis
  diperkecil, tersimpan lokal); tampil di sidebar, daftar broadcast, dan
  chip + balasan Chat Utama. Tanpa foto = inisial warna.
- **Toggle terang/gelap animasi** — knob matahari/bulan geser muter, ada di
  sidebar dan di Pengaturan. Animasi hover/tekan juga di semua tombol,
  kartu akun, dan chip.
- **Perbaikan bug dari v0.2.0**:
  - Chat Utama: polling dari 5 detik jadi **0,7 detik** (bisa diatur di
    Pengaturan), balasan parsial tampil streaming selagi Muse menulis,
    semua penerima diproses **paralel** — tidak antre lagi.
  - Broadcast **＋ Sesi baru** tidak menggantung lagi: selector tombolnya
    diperluas (label teks, link sesi baru, tombol + di sidebar), timeout
    keras per langkah + total 60 detik, gagal pun errornya jelas per akun.
  - Broadcast ke sesi yang sudah ada lebih cepat: jeda tetap diganti tunggu
    DOM siap, plus indikator tahap per akun (memuat → memilih sesi →
    mengirim).

## v0.2.0 — 12 Des 2026

- **Mode terang** — toggle terang/gelap di sidebar, pilihan tersimpan.
- **Profil custom** — nama + foto kamu di sidebar kiri (klik kartu profil),
  tersimpan lokal.
- **Broadcast: tombol Hapus** buat mengosongkan isi pesan (teks tetap tidak
  hilang setelah kirim, seperti sebelumnya — memang disukai).
- **Broadcast: pilih sesi tujuan per akun** — sesi aktif/terakhir (default),
  **＋ Sesi baru**, atau sesi terakhir dari daftar (tombol muat ulang memuat
  daftar sesi akun itu). Best-effort lewat DOM muse.ai; kalau sesi tidak
  ketemu, hasilnya dilaporkan per akun.
- **Chat Utama** — chat bersama di sidebar kiri. Centang Muse yang boleh
  membaca & membalas (tersimpan), tulis sekali, pesan dikirim dengan awalan
  singkat ke sesi aktif mereka dan balasannya diambil otomatis (polling DOM
  tiap 5 detik, maks ±3 menit per akun, berurutan) lalu tampil di panel ini
  dengan nama + waktu. Riwayat tersimpan lokal, status per akun. Beda dengan
  Muse Talk-nya Musenatix (server mailbox + bridge di tiap VM Muse), cara
  ini tanpa server tapi hanya jalan selama aplikasi ini terbuka.

## v0.1.0 — 11 Des 2026

Rilis pertama. Terbukti jalan di Mac (dua slot login terpisah + broadcast
terkirim 2/2).

- **Slot terisolasi per akun** — session partition Electron sendiri per akun
  (`persist:hae-<id>`), cookie/localStorage muse.ai benar-benar terpisah.
  Login sekali, sesi tersimpan di `~/Library/Application Support/HaeMuse/`.
- **Lazy loading + tidurkan slot** — slot hanya dimuat saat pertama dibuka;
  tombol Tidurkan menutup slot dari RAM (login tetap aman).
- **Broadcast** — satu pesan ke banyak akun sekaligus; akun tidur
  dibangunkan sebentar lalu ditidurkan lagi; hasil per akun dilaporkan
  (terkirim/gagal + alasannya).
- **Cari akun**, status slot (aktif/tidur), avatar inisial warna per akun.
- **Proxy per akun** (opsional).
- **Shortcut**: ⌘N tambah akun · ⌘B broadcast · ⌘1–9 pindah akun.
- UI Bahasa Indonesia, mode gelap. Build macOS arm64 (unsigned, perlu
  `xattr -cr` sekali).
