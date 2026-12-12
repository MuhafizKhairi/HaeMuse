# HaeMuse — daftar perbaikan berikutnya (12 Des 2026)

## Push GitHub — 13 Des 2026 ~05:10 WIB
Seluruh kode v0.4.3 di-push ke https://github.com/MuhafizKhairi/HaeMuse
(branch main) lewat snapshot push GitHub connector (folder lokal tidak
punya repo git — tidak ada `git commit`/`git push` langsung). Sync base
terverifikasi: head remote v0.3.3 `cd3a7a6`. Yang ikut: semua file teks
UTF-8 (±2,5 MB); yang TIDAK ikut: file biner (build/icon.png, gambar
v4-design/miku/* + shots/*), node_modules/, dist/, log test-runs/*.log,
file sync metadata. ZIP v0.4.3 tidak di-push ke GitHub.

## v0.4.3 — DIBUILD 13 Des 2026 (ZIP di `~/workspace/your_files/HaeMuse-v0.4.3.zip`; package.json 0.4.3)
Verifikasi akhir: full suite 431/431 lolos 3x berturut-turut (test-runs/pass1–3.log), perbaikan hasil audit UI dites ulang hijau, regresi VM 85/85. Semua isi yang sebelumnya tercatat di bawah label "v0.4.4-dev" adalah bagian dari rilis 0.4.3 ini — label 0.4.4 dihapus. Fix packaging saat build: `status-logic.js` sempat tidak masuk app.asar (belum ada di `build.files`) — sudah ditambah, build ulang, md5 asar = source semua.
- [x] Bar abu-abu kosong di atas kartu profil (laporan Hafiz 23:09 WIB, screenshot): BUKAN spacer/divider — tidak ada elemen antara `#account-list` dan `#profile-card`; yang terpotong setengah oleh tepi bawah kontainer scroll adalah baris akun ASLI (akun beneran, TIDAK dihapus). Fix: fade bawah ~36px di `.account-list` (`mask-image` gradien panjang-tetap) di styles.css; tes regresi 2 cek baru di test-ui-vm.js. DIVERIFIKASI VM: baris terpotong kini larut ke background, bukan garis keras; sidebar tetap utuh (daftar akun, kartu profil, Tambah Akun, Pengaturan). Total semua suite 159/159. File berubah: renderer/styles.css, scripts/test-ui-vm.js, CHANGELOG.md, TODO.md.
- [x] Bug checkbox 1 akun (laporan Hafiz 23:10 WIB): DIVERIFIKASI BUKAN bug jalur kirim — main 12/12, renderer VM 14/14, aplikasi asli live 7/7 + API mock 3/3 + fresh 5/5. Tes live sempat kelihatan gagal 2/7 karena kontaminasi harness (port CDP tetap -> run baru nyangkut ke Electron yatim run lama); fix harness: port CDP acak per run + kill() bunuh cucu Electron via user-data-dir unik. File: scripts/test-cu-targets-*.js.
- [x] Bug "Bersihkan riwayat" -> dump keambil sebagai balasan (laporan Hafiz 23:12 WIB): root cause baseline snapshot KOSONG (cold load) bikin pickReply buta; fix isEchoTextMatch + trustPosition mati saat baseline kosong + retry baseline 4x di main.js. Tes 16a–16g (test-reply.js 44/44). Repro bentuk persis Axiom (7 blok, ekor 12.579 karakter, root DIV.relative) + kontainer raksasa (jarum di posisi 1820) DIVERIFIKASI mengembalikan balasan pendek yang benar.
- [x] Kuota realtime Dashboard & Monitor (tambahan Hafiz 23:22 WIB): interceptor subscription.usage per slot (webRequest.onCompleted, hanya xhr/fetch) -> fetch JSON usage same-origin -> parseUsageJson -> pipeline sama (applyWebQuota -> pushState) -> dashboard & monitor ikut berubah tanpa refresh manual; debounce 15 dtk; timer 60 dtk saat dashboard terbuka; refresh kuota sehabis balasan web Chat Utama. Tes: unit kuota 32/32, main-process 11/11, VM Electron 17/17 (NOL refresh manual).
- [x] Adopsi pola repo multi-Muse lain (perintah Hafiz LOCKED 23:35 WIB: "comot-comot aja dari multi-Muse lain, nggak usah ribet") — CREDITS.md + README:
  - **Anti-tidur warm pool** (muse-switcher MIT + ldjx7 Apache-2.0): view disimpan di pool maks `maxWarmViews` default 4 (setting Pengaturan 1–8), evict LRU, tidak pernah akun aktif/bekerja; `autoResleep` default `false` (yang eksplisit true tetap true tapi jadi idle-reclaim 15 menit via timer 60 dtk, bukan hancur habis kirim); view bekerja tetap render offscreen; rAF watchdog + resume reflow + health check blank >4,5 dtk auto-reload. File: status-logic.js (baru), main.js, renderer/app.js + index.html (setting maxWarmViews). Tes: unit status 24/24 (baru), VM status 12/12 (baru).
  - **Probe status kerja 5 dtk** (muse-switcher `lightBotStatusProbeJs`, MIT): tombol Stop + kata status aria-live + needs_auth -> `botState` per akun; sidebar sub-line + dot + Monitor; notifikasi desktop working->idle akun latar; probe gagal tidak flip status. File: status-logic.js, main.js (probeAllBotStatus + timer), quota-logic.js (getAccountWorkStatus), renderer/app.js. Tes: unit 24/24, VM 12/12.
  - **Kuota via wrapper in-page** (muse-switcher `runtimeInitJs`/`mapMuseSub`, MIT): `quotaInterceptScript()` bungkus fetch/XHR di slot, `mapSubscriptionUsage()` + `findSubscriptionUsage()`; `window.__haeQuotaDetail` dibaca probe 5-detik -> pipeline sama. Tes unit kuota 32 -> 38, VM status 12/12. Catatan: wrapper izinkan http loopback (fixture VM) selain https.
  - **Ekstraksi balasan `data-message-author-role`** (muse-switcher site-adapters, MIT): `roleOf()` cek atribut kanonik dulu + selector baru. Tes VM balasan 10 -> 13 (3 cek baru).
  - **Musenatix: TIDAK ADA kode diadopsi** — repo publik tidak ditemukan (produk closed-source Fnatix); hanya perilaku publiknya (ringkasan sesi monitor + status per akun) yang sudah ada di HaeMuse, dicatat di CREDITS.md.
  - Total tes sesudah adopsi (run bersih berurutan 13 Des 00:xx WIB): **412/412, 0 gagal** (+ logo probe LOLOS). Unit 182: kuota 38, reply 44, api 35, tema 18, cu-targets-main 12, quota-realtime-main 11, status 24 (baru). VM Electron 230: quota-vm 13, reply-vm 13, ui-vm 20, companion-vm 54, cu-targets-vm 16, quota-realtime-vm 17, status-vm 12 (baru), regression-vm 85; logo-probe LOLOS (tanpa hitungan). node --check semua lolos. Catatan jujur: companion 48->54 & regresi 80->85 vs baseline awal BUKAN tes baru — jumlah cek yang dieksekusi bervariasi antar run (cek kondisional/timing di file itu; companion bahkan tidak memuat file yang diubah); yang ditambah adopsi ini: status 24+12 dan reply +3. Yang penting: 0 gagal di semua suite, dua run regresi berurutan sama-sama 85/85.
- [x] Akar SEBENARNYA kuota tetap '?' live (ditemukan saat uji realtime): (A) maybeRefresh tidak pernah terapkan hasil scrape hidden-view (`via.parsed` undefined karena return `{...polled.parsed}`) — fix return `{parsed,...}`; (B) refreshOneWebQuota dilewati total kalau pct sudah pernah terbaca — fix refresh manual selalu baca ulang. Tes regresi di test-quota-realtime-main.js.
- [ ] SISA VERIFIKASI LIVE (wajib di Mac Hafiz, tidak bisa di VM): % kuota di slot web login asli (Muse/Claude) + reset 5-jam/mingguan — buka app -> sidebar + dashboard kedua akun WEB harus tampil 86% + reset 14 Des tanpa klik apa pun, dan berubah saat dipakai; Chat Utama: kirim -> Bersihkan riwayat -> kirim lagi -> balasan terbaca normal di kedua slot; checkbox 1 akun -> 1 slot tampil.
- Total tes VM (12 Des 23:xx WIB, run bersih berurutan): 289/289 (unit 141: reply 44, kuota 32, api 35, tema 18, cu-targets-main 12; VM Electron 122: quota-vm 13, reply-vm 10, ui-vm 20, companion-vm 48, cu-targets-vm 14, quota-realtime-vm 17; live aplikasi asli 15: cu-targets-live 7, live-api 3, live-fresh 5; main-process realtime 11). node --check semua lolos. Catatan: companion-vm sempat 1 FAIL flaky (durasi animasi kepiting 5s vs 12s saat probe) — re-run langsung 48/48; bukan dari perubahan ini (file companion tidak disentuh).

### Pixel companion (bagian dari v0.4.3)
Tiga bagian paralel: (1) pixel companion — SELESAI (di bawah); (2) kuota + (3) perbaikan Ceo-reply — dikerjakan agen lain, jangan sentuh bagiannya.
- [x] **Pixel companion (LOCKED Hafiz 23:13 WIB): pakai Obsidian Prism** (`RMvdesi/obsidian-prism`, GPL-3.0, penggunaan pribadi) — adaptasi perilaku Prism sedekat mungkin, kode ditulis ulang (TIDAK copas aset/kode Prism). Aturan Hafiz: companion pixel kecil jalan di atas chat bar, 1 per provider (Muse, Claude, Gemini, GPT, API, DeepSeek, Qwen, Ollama, Kimi); drag kiri-kanan, angkat, susun/tumpuk; **tumpukan JATUH hanya kalau dilempar 1 companion ke tumpukan itu** (23:06 WIB), kalau tidak dilempar tumpukan diam; toggle di Pengaturan, pause saat window hidden, hormati reduced-motion, CPU ringan (animasi CSS + 1 interval 100ms).
  - Implementasi: `renderer/pixel-companion.js` (baru, UMD `window.HAE_PIXEL_COMPANION`) — 9 sprite provider orisinal dalam tata-bahasa Prism (grid 16×10, PX=3 → 48×30px, pupil vertikal 1×2, shade) + kepiting mini (12×6, entitas ketiga yang bisa dilempar, supaya skenario "menara + 1 pelempar" bisa jalan walau cuma 2 view); patroli CSS 30 dtk (14 dtk saat working); drag + angkat ke overlay `#pixel-playground`; tumpuk stabil diam; flick ≥800 px/s → projectile + gravitasi 2600 px/s², restitusi lantai 0,36 (maks 2 pantulan) / 0,32 mini (maks 1); kena tumpukan → roboh, kena yang sendirian → cuma goyang; cabut alas → atasnya jatuh; kembali ke bar (snap/mendarat/pulang 900ms); klik = colek (poke, lompat), double-click = elus (pet, hati); doze 25 dtk diam → mata tertutup + "Zzz", klik saat doze → bangun grumpy ("hmp!"); bond/codex 18 interaksi Prism (XP/cooldown/level 0/30/90/200/360, storage `haemuse:companion-bond-v1`, event `hae:companion-bond`) + UI "Buku Codex Companion" di Pengaturan (toast saat naik level); trigger di-wire di app.js (kirim pesan, ketik `.`/`!`/`?`/`/`, pindah view, salin hot-swap, selesai working).
  - DITUNDA (codex "Segera hadir"/secret): feed_donut, feed_coffee (butuh UI makan), files_changed (butuh hook file), chroma_cat (secret, tidak ada kucing di HaeMuse); habitat props, kostum, leapfrog, loaf, peek — tidak diadaptasi.
  - DIVERIFIKASI VM: `scripts/test-companion-vm.js` **48/48 lolos** (sprite, toggle, bond/codex, patroli, doze, poke/pet, drag/angkat/tumpuk/lempar, kepiting dilempar ke menara → roboh → ketiganya pulang). Bug yang diperbaiki saat tes: setProvider early-return (SVG tidak render), window tes harus show:true, balapan timer jump/heart (token per dock), cek statis urutan script kena komentar. File berubah: renderer/pixel-companion.js, renderer/index.html, renderer/styles.css, renderer/app.js, scripts/test-companion-vm.js, v4-design/companion-pixel-notes.md, TODO.md.
  - SISA: tes live di Mac Hafiz (drag/lempar pakai mouse asli, doze, codex di Pengaturan). Bump versi ke 0.4.3 + CHANGELOG sudah selesai saat build 13 Des 2026.

## v0.4.2 — DIBUILD 12 Des 2026 malam (Hafiz: "yaudah sana coba sekarang"). ZIP di `~/workspace/your_files/HaeMuse-v0.4.2.zip`. Total tes: 128/128 (unit 104: kuota 21, reply 30, api 35, tema 18; VM 24: reply 10, UI 9, kuota 5). node --check semua lolos.
- [x] Kuota via halaman Usage (22:15 WIB): akar — (1) scraper cuma baca halaman chat, padahal % ada di halaman lain (Pengaturan → Umum → Penggunaan); (2) parser tidak kenal bahasa Indonesia ("Paket gratis 86% digunakan" — % tanpa kata kunci sebelum angka; "Token tambahan 0%" bisa salah baca jadi 0%); (3) reset "diatur ulang pada 14 Des" tidak dikenal regex Inggris. Fix: `parseWebQuotaText` di quota-logic.js (cocokkan baris + jendela 2 baris, utamakan baris paket utama, potong di "tambahan", parse reset Indonesia, tangkap "sisa 50 M token"); `usageUrls` per provider di api-logic.js (muse.ai/settings/usage, claude.ai/settings/usage); hidden quota view di main.js (`refreshWebQuotaViaUsagePage`: WebContentsView terpisah, partisi sesi sama jadi login ikut, tidak ditampilkan, dihancurkan setelahnya) sebagai fallback kalau scrape halaman chat kosong; `additionalTokensText` tampil di ringkasan kuota. Tes regresi 21/21 + VM 5/5 (fixture halaman Usage lokal).
- [x] Chat Utama MASIH gagal live (22:18 WIB, "tes apakah sudah normal" gagal 91 dtk, error "(blok: 0, ekor: 0 karakter, root: BODY.)"): akar — `findComposer` MASIH pakai `visible()` (offsetParent) meski hotfix `shown()` sudah perbaiki filter blok, jadi komposer fixed/display:contents tidak ketemu → root jatuh ke BODY; lalu `isInExcluded` membuang SEMUA blok karena chat dibungkus `<form>`; mode longgar tidak mem-bypass `isInExcluded`. Fix: `findComposer` pakai `shown()`; `isInExcluded` dibatasi 8 leluhur & TIDAK PERNAH buang karena leluhur `form`; `pickChatRoot` fallback baru — kontainer teks terpadat (bukan sidebar/komposer) sebelum BODY; mode longgar bypass `isInExcluded`; ekor darurat dari `document.body.innerText` kalau ekor bersih kosong; diagnosa tambah `composerFound` + `tailFallback`. DIVERIFIKASI VM (scripts/test-reply-vm.js, fixture kasus terburuk: tanpa `<main>`, komposer fixed, chat dalam `<form>`): 10/10 — root bukan BODY, blok ≥ 3, pickReply kembalikan balasan baru (bukan judul sesi).
- [x] "Muse Ceo (Web) TERKUNCI" (22:18 WIB): BUKAN bug & BUKAN penyebab balasan tidak terbaca — by design: model Akun Web ikut login browser, tidak bisa diganti dari chat bar (keputusan multi-provider terkunci). Fix: label diganti "TERKUNCI" → "Model Web" di bar + popup model picker (tidak menakutkan), judul tombol jadi "Akun Web ikut login browser".
- [x] Bar "Muse Ceo WEB" & "Kuota" tidak simetris: akar — pill cuma min-height 44px, pill model berisi logo 44px + padding jadi 54px vs pill Kuota 44px. Fix: kedua pill tinggi tetap 48px; logo di dalam pill 36px (logo BESAR 44px tetap di strip 9 logo). DIVERIFIKASI VM: kedua pill 48px.
- [x] Strip 9 logo (22:20 WIB): akar — v0.4.1 cuma me-render SATU logo (logo akun aktif via `updateProviderLogo`); definisi 9 logo ada tapi tidak pernah ditampilkan sebagai strip; drag terasa tidak jalan karena `applyLogoOffset` (dipanggil tiap pushState/timer 1 dtk) menimpa posisi mid-drag. Fix: `buildLogoStripHTML` di theme-logic.js (9 tombol logo, aktif ditandai .on); wadah `#cu-logo-strip` + `#api-logo-strip` di index.html; CSS `.plogo-strip` (flex, scroll horizontal, scrollbar disembunyi); `renderLogoStrip` di app.js (klik buka model picker, drag geser strip, drag menekan klik); guard `_logoDragging` di `applyLogoOffset` + `initLogoDrag`. DIVERIFIKASI VM: 9 logo, aktif ditandai, strip bisa di-scroll.
- [x] Avatar sidebar "tenggelam" (22:22 WIB): akar — `.prov-tile.has-photo` & `.profile-avatar(-lg)` pakai `overflow:hidden` sementara dot online diposisikan di luar rim (right/bottom negatif) → dot terpotong/setengah hilang. Fix: hapus `overflow:hidden` di wadah foto (gambar tetap rapi lewat `border-radius:inherit` di img); dot tile ke -4px & 11px. DIVERIFIKASI VM: dot utuh 11px, menjorok keluar rim, titik tengah bisa diklik.
- [x] Hafiz tanya apakah ui-ux-pro-max & impeccable dipakai — YA, keduanya dipakai di fase desain v0.4.0 (bukan oleh agy): bukti di v4-design/design-v2-notes.md baris 32 ("Skill dipakai langsung oleh Muse: impeccable (critique/bolder/anti-slop) + ui-ux-pro-max search") → Design v2 disetujui 14:11 WIB, PDF ~/workspace/your_files/HaeMuse-v0.4.0-UI-Design-v2.pdf. Tidak ada penyebutan skill di laporan AGY-RUN (agy tidak pakai skill itu).
- SISA VERIFIKASI LIVE (wajib di Mac Hafiz, tidak bisa di VM): % kuota di slot web login asli (Muse/Claude) + reset 5-jam/mingguan; Chat Utama ke slot web + deteksi balasan; status "Bekerja" untuk akun WEB; strip 9 logo + drag di layar Mac; semua 25 tema. AKUN TES (info Hafiz 22:29–22:30 WIB): Muse pakai **echodust5@gmail.com** saja (akun agy sekarang); Claude pakai **haepalace1@gmail.com** — login email biasa, kode saja, tanpa sandi/Google (kartu vault tidak bisa dipakai). Kalau minta kode, bilang ke Hafiz — dia yang kirim kodenya. JANGAN pakai akun lain. Di VM muse.ai TIDAK bisa dimuat (DNS tidak resolve, dicek 12 Des 22:30 WIB) — tes live slot web praktisnya di Mac Hafiz.
- File berubah: main.js, quota-logic.js, api-logic.js, reply-logic.js, renderer/app.js, renderer/theme-logic.js, renderer/styles.css, renderer/index.html, scripts/test-quota.js, scripts/test-theme.js, scripts/test-reply-vm.js (baru), scripts/test-ui-vm.js (baru), TODO.md, CHANGELOG.md.

## v0.4.1 — SELESAI (12 Des 2026 malam, loop tes VM + fix sendiri)
- [x] Bug 1 tema (ganti tema gabisa/blank/revert) — sesi agy 5: klik kartu langsung terapkan+persisten, fallback anti-blank, toggle OFF jelas. DIVERIFIKASI VM: sakura langsung teraplikasi, tutup modal tetap sakura, restart tetap sakura. Tes tema 16/16.
- [x] Bug 3 ikon dashboard/monitor tabrakan tema — sesi agy 5: token ikon WCAG semua 25 tema, 22 SVG currentColor. Tes tema 16/16.
- [x] BUG KONTEKS BOCOR (laporan Hafiz 21:34 WIB): `buildWebPrompt` menempel blok konteks ke teks pesan slot web. Fix: prompt web = prefix + pesan saja; konteks thread hanya lewat API messages. Tes regresi di test-api.js. Diverifikasi unit + log mock API bersih.
- [x] Bug 2 kuota tidak terdeteksi — akar: (1) refresh cuma jalan kalau view slot sudah ada (slot hibernasi diam-diam tidak di-refresh); (2) scraper cuma baca body chat, padahal % kuota adanya di popover Usage/menu akun; (3) gagal = '?' bisu tanpa alasan. Fix: refresh bangunkan slot dulu (ensureView) + scrape popover/dialog/usage + catatan jujur (quotaNote) tampil di dashboard + toast jujur. DIVERIFIKASI VM: refresh akun web baru → wokeUp:true + note jujur tersimpan. Tes kuota 20/20. CATATAN: deteksi % live tetap wajib dites Hafiz di Mac (slot login asli); di VM muse.ai tidak bisa dimuat (ERR_NAME_NOT_RESOLVED).
- [x] Bug 4 logo bar prompt kecil — akar: .plogo 22px/15px. Fix: 44px/30px, 9 logo (tambah DeepSeek/Qwen/Ollama/Kimi), bisa diseret horizontal (posisi tersimpan settings.logoOffset), terangkat saat hover/diseret, animasi pakai keyframes lama. DIVERIFIKASI VM: 44×44 terukur, drag 60px tersimpan. Tes tema 16/16.
- [x] Bug 5 status sidebar saat bekerja — akar: (1) Chat Utama tidak menyetel activeApiChats/slotSending (hanya activeCuSlots); (2) accountSubLine cabang API langsung return tanpa cek sending. Fix: cuSending Set + pushState di awal/akhir slot (API+Web) + sub-line API "sedang bekerja…" + titik dot.work berdenyut. DIVERIFIKASI VM mid-stream: sidebar "API · mock-test · sedang bekerja…", dot work, companion "lagi bekerja…", logo working.
- [x] Tes API di VM (ide Hafiz): mock OpenAI lokal 127.0.0.1:18699 (tanpa key, tanpa kirim ke internet) — tambah Akun API, Chat Utama "hai halo": streaming ✓, biaya $0.00/21 tok ✓, estimasi pra-kirim ✓, @mention file plan1.md ✓ (isi file sampai ke mock, seen "+ 1 file").
- Total tes: 101/101 (reply 30, api 35, quota 20, tema 16). node --check semua lolos.
- Laporan VM: v4-design/VM-TEST-v0.4.1.md.

## v0.4.0 — DIBUILD 12 Des 2026 malam (Hafiz: "langsung saja"). ZIP di `~/workspace/your_files/HaeMuse-v0.4.0.zip`. Versi package.json 0.4.0. SISA: tes live di Mac Hafiz (slot web asli, login akun, Chat Utama live).

## HOTFIX Chat Utama 12 Des 2026 21:00 WIB — BELUM DI-BUILD (lapor dulu, tunggu Hafiz)
- Bug: "hai halo" terbalas di aplikasi Muse tapi Chat Utama 90 detik tidak menangkap apa-apa → "tidak terbaca dari halaman dalam 90 detik".
- Akar: (1) snapshot v0.4.0 memakai `visible()` = `offsetParent !== null` untuk SEMUA blok — predikat ini salah untuk DOM React modern (null juga untuk `position:fixed` & `display:contents`, bukan cuma elemen tersembunyi), jadi satu kegagalan DOM membunuh ketiga jalur deteksi sekaligus; (2) gema prompt panjang diasumsikan satu blok utuh, padahal bisa terpecah per baris; (3) balasan yang teksnya duplikat balasan lama dilewati multiset.
- Perbaikan: `shown()` (cek computed display/visibility, toleran offscreen/fixed/display:contents) di snapshot + fallback elemen daun + mode longgar otomatis setelah 3x snapshot kosong + diagnosa (blok/ekor/root) di log & pesan error; jalur A2 gema multi-blok, jarum baris terakhir di ekor, jalur D blok tambahan di akhir (dengan guard awalan baseline). Tes baru 5 (total test-reply 30/30, semua suite 92/92). File: main.js, reply-logic.js, scripts/test-reply.js. Verifikasi DOM live tetap wajib di Mac Hafiz.
- [x] Chat Utama bebas bug daftar sesi: ekstraksi dibatasi ke kontainer percakapan, sidebar/nav/sesi dikecualikan, batas 20.000 karakter, deteksi pola daftar sesi. Tes: scripts/test-reply.js 25/25. Laporan: v4-design/AGY-RUN1-CHAT-UTAMA.md.
- [x] Multi-provider Akun Web/API: Claude + Gemini Web, API OpenAI-compatible streaming, key di Keychain (safeStorage), biaya $+token, drag reorder, backup terenkripsi, folder proyek + @mention file (API saja). Tes: scripts/test-api.js 34/34. Laporan: v4-design/AGY-RUN2-MULTIPROVIDER.md.
- [x] Dashboard kuota + monitor 7 hari + Auto Approve berkategori + chat bar Obsidian Prism + 6 fitur Orca (hibernation, Bots persona, hot-swap, automasi terlihat). Tes: scripts/test-quota.js 19/19. Laporan: v4-design/AGY-RUN3-DASHBOARD-CHATBAR.md.
- [x] 25 tema (6 bawaan + 19 ASCII, palet dari nilai asli repo) + Custom Theme Studio + upload live wallpaper + toggle ON/OFF + animasi ambient/tepi/logo (diadaptasi dari prototipe, bukan dari 0). Tes: scripts/test-theme.js 9/9. Laporan: v4-design/AGY-RUN4-TEMA.md.
- Total tes: 87/87 lolos. node --check semua file JS lolos. 0 pemakaian localStorage. Kuota agy echodust5 sesudah 4 run: Gemini mingguan 76%, five-hour 60%.
- SISA SEBELUM GAS: tes di Mac Hafiz (slot web asli, login akun, Chat Utama live) — belum bisa dites di VM; naikkan versi ke 0.4.0 + CHANGELOG saat Hafiz bilang gas.

## Platform split (Hafiz, 12 Des 2026)
- Dipisah per platform biar nggak bingung integrasi: Mac = Electron (tetap), Windows = diputuskan nanti, Android = beda (banyak fitur dipangkas).
- Hafiz akan tambah banyak ide setelah build v0.4.0 dicek.
- [ ] Chat Utama: balasan delay vs aplikasi Muse — polling dibuat jauh lebih cepat / deteksi streaming biar muncul hampir seketika. (Hafiz: masukin list, jangan langsung update, cek fitur lain dulu)
- [ ] Broadcast "+ Sesi baru" stuck di status mengirim (tes 12 Des 2026 08:53 WIB, Muse Ceo) — perbaiki selector tombol sesi baru + timeout/error yang jelas, jangan menggantung.
- [ ] Broadcast ke sesi yang sudah ada juga stuck mengirim (12 Des 2026 08:55 WIB) — regresi dari logika pemilihan sesi v0.2.0; daftar sesi berhasil dimuat. Pastikan jalur default (sesi aktif) kembali seperti v0.1.0 yang terbukti jalan, pemilihan sesi jangan memblokir pengiriman.
- Update 12 Des 2026 09:52 WIB: broadcast ke sesi yang sudah ada TERNYATA BISA (2/2 terkirim), hanya kadang lambat saat mengirim. Optimalkan jeda tetap di kode (tunggu render/klik sesi) + indikator progres per akun.

## v0.3.0 (12 Des 2026) — semua di atas DIBERESKAN
- [x] Chat Utama: polling 0,7 dtk (bisa diatur), balasan parsial streaming tampil langsung, penerima diproses paralel.
- [x] Broadcast "+ Sesi baru": selector diperluas (label/href/tombol + sidebar), timeout keras per langkah + total 60 dtk, error jelas per akun, tidak menggantung.
- [x] Broadcast sesi ada: jeda tetap diganti tunggu DOM siap, indikator tahap per akun (memuat/memilih sesi/mengirim).
- [x] Sistem tema + Pengaturan (versi, kredit, tema, bahasa ID/EN, kecepatan polling, auto-tidur, awalan Chat Utama). Tema bawaan: Neo Brutal (default, semi-3D), Klasik Bersih, Pastel Lembut, Tengah Malam, Senja — semua terang/gelap.
- [x] Foto per akun Muse (tambah/edit akun), tampil di sidebar/broadcast/Chat Utama.
- [x] Toggle terang/gelap animasi + animasi tekan tombol di seluruh UI.
- [x] v0.3.0 Chat Utama: balasan yang tampil adalah echo pesan user sendiri ("Anda: [Chat Utama HaeMuse] ...") — polling 0,7dtk menangkap pesan terakhir sebelum balasan asisten muncul / selector salah. Saring pesan berawalan prefix Chat Utama dan tunggu balasan asisten asli; jangan tampilkan echo. Juga timeout kirim saat slot tidur + jaringan lag: bangunkan slot dulu / naikkan batas waktu.

## v0.3.1 (12 Des 2026) — DIBERESKAN
- [x] Echo bug Chat Utama: klasifikasi role blok + saring label "Anda:"/prefix + deteksi multiset baseline; timeout slot tidur/jaringan lambat dinaikkan.
- [x] Animasi panel/modal/bubble/sidebar/tema + indikator mengirim & mengetik di Chat Utama.
- [x] Pengaturan: klik luar/Esc menutup, header lengket + tombol X.
- [x] Pemilih tema grid 2 kolom pratinjau mini; tema Liquid Glass terang/gelap.
- [x] Kredit Tentang: Dibuat oleh Muhafiz Khairi.
- [ ] v0.3.1: echo hilang, animasi mengetik jalan, TAPI deteksi balasan lambat — balasan sudah muncul di aplikasi Muse, Chat Utama masih "menunggu balasan". Percepat: tampilkan streaming partial segera, kurangi syarat stabil, cek DOM lebih agresif.

## v0.3.2 (12 Des 2026) — DIBERESKAN
- [x] Deteksi balasan Chat Utama nyangkut >2 menit: tiga jalur deteksi (posisi setelah gema / multiset / ekor <main>), blok daun saja + ekstrak balasan dari kontainer, slot ditunggu tetap render offscreen (bukan setVisible(false)), MutationObserver, parsial langsung tampil, stabil 1,6–2,4 dtk = selesai, batas keras 90 dtk tampilkan parsial + catatan, status + detik berjalan. Tes: scripts/test-reply.js 14/14.

## v0.3.3 (12 Des 2026) — DIBERESKAN
- [x] Sidebar flicker tiap pencet tombol: penyebabnya render() membangun ulang daftar akun (innerHTML) di tiap pushState + animasi itemIn replay. Fix: diff signature daftar/profil/chip/transkrip Chat Utama, animasi masuk hanya item baru (.enter), pushState di-dedupe di main.
- [x] Kirim tidak jalan kalau slot belum diklik manual: slot latar di-throttle + disembunyikan + klik kirim dianggap ok tanpa verifikasi. Fix: setBackgroundThrottling(false), slot tetap render offscreen selama kirim (broadcast + Chat Utama), tunggu composer (reload sekali kalau tidak ketemu), verifikasi pesan muncul di DOM / composer kosong + generating, retry sekali hanya kalau pesan masih di composer, status slot nyata (Memuat…/Aktif di latar/Dibangunkan untuk kirim…).
- [x] Ikon per tema dari with icons (withicons.com, MIT): Neo Brutal=brutal, Liquid Glass=liquid, Pastel Lembut=clay, Tengah Malam=chrome, Senja=gloss, Klasik Bersih=line. 15 ikon (chat, broadcast, home, reload, moon, sun, settings, plus, search, send, trash, check, close, user, edit) di renderer/icons.js, ganti seketika saat tema berubah.
- [ ] v0.3.3 Chat Utama: balasan yang tertangkap adalah daftar sesi/riwayat (judul-judul sesi) bukan isi balasan — ekstraksi harus dibatasi ke kontainer percakapan, kecualikan sidebar/nav/daftar sesi, batasi panjang wajar.

## Ide v0.4.0 dari Muse Switcher (post FB Fallahi Bagaskara 12 Des 2026, fork github.com/fallahibagaskara/muse-switcher dari lucaisgrowing/muse-switcher, MIT)
- [ ] Dashboard quota per akun (free plan + additional token) — polling kuota tiap slot, tampil di sidebar/panel.
- [ ] Group chat antar akun dengan @mention — upgrade Chat Utama: mention Muse tertentu buat jawab/nyambung obrolan.
- [ ] Backup/export-import akun (cookies) buat pindah antar device — file backup terenkripsi/zip, impor di Mac lain.
- [ ] Multi-platform: Windows + Android native menyusul (installer ringan ~4MB jadi patokan; Electron kita 112MB — pertimbangkan Tauri di v4?).
- [ ] Perbaiki bug ekstraksi Chat Utama (daftar sesi tertangkap sebagai balasan).

## Ide v0.4.0 dari Musenatix Pro v3.99.4 (post FB Fnatix ID 11 Des 2026)
- [ ] Monitor akun: ringkasan sesi (sesi minggu ini, login x/y, tab hangat/warm, total dibuka), grafik aktivitas sesi 7 hari.
- [ ] Status per akun: Sedang bekerja / Diam + terakhir aktif, tombol Edit/Reset per akun.
- [ ] Mode Auto Approve berkategori (upload & link, storage Drive, kirim pesan) — pembayaran, hapus data, password, OTP selalu manual.
- [SKIP dulu, kata Hafiz 12 Des 2026] Muse Talk server relay (Telegram/Supabase/Cloudflare) — yang butuh server skip dulu.

## Ide v0.4.0 multi-provider (Hafiz, 12 Des 2026 — MENUNGGU PERSETUJUAN, jangan build dulu)
- [ ] Akun API sendiri (OpenAI-compatible: base URL+key+model) di sidebar bareng akun web; streaming, biaya/token kelihatan, key di Keychain.
- [ ] Akun web provider lain: Claude Web + Gemini Web (bisa, selector dirawat), ChatGPT Web (rewel anti-otomasi — keputusan Hafiz).
- [ ] Sidebar campuran bebas urut pakai drag, tag WEB/API, kuota 3 keadaan (diketahui/basi/?).
- [ ] Chat Utama lintas provider: slot balasan per akun dikunci urutan mention, Stop/Coba lagi per slot, API streaming+estimasi biaya, web checklist tahapan+timer, konteks API=seluruh thread, web=mention+pesan terakhir.
- [ ] Folder proyek + @mention file (HANYA Akun API): pilih folder lokal per akun API, ketik @plan1/@plan2/@plan3 buat masukin file sebagai konteks. Akun Web TIDAK bisa (batasan browser, cuma attach file manual).
- Keputusan terkunci 12 Des 2026: nama "Akun Web / Akun API"; ChatGPT Web SKIP; Gemini Web masuk lagi (status aja); Claude Web tampil semua yang bisa (persen usage + status); biaya tampil dolar + token; backup key ikut terenkripsi pakai kata sandi; model API bisa ganti-ganti, Chat Utama pakai model yang disetel di sidebar.
- Eksplorasi: your_files/HaeMuse-v0.4.0-MultiProvider.pdf + HaeMuse-v0.4.0-Prototipe.html (interaktif). Kritik desain: v4-design/opus-multiprovider.md.

## Ide v0.4.0 dari Orca.dev (Hafiz, 12 Des 2026 — MENUNGGU PERSETUJUAN, jangan build dulu)
Hanya yang berguna buat HaeMuse; sisanya dibuang. Detail: workspace/orca-dev/fitur-berguna.md.
- [ ] Usage & rate-limit tracking ala Orca: persen terpakai + estimasi waktu reset per akun (validasi bentuk dashboard kuota).
- [ ] Hibernation + session restore: slot tidur eksplisit dengan status jujur ("tidur, butuh bangun dulu"), hemat RAM — perbaikan permanen bug slot tidur v0.3.x.
- [ ] Bots ala Orca: akun sebagai persona (nama + memori + jadwal) + status "butuh kamu" di sidebar kalau akun butuh perhatian.
- [ ] Hot-swap akun: ganti akun aktif di tengah sesi tanpa kehilangan konteks (melengkapi multi-provider).
- [ ] Scheduled automations sebagai fitur terlihat: daftar automasi per akun, on/off, ada riwayat jalan (bukan cron tersembunyi).
- [ ] Mobile companion + inbox "needs you" — BUKAN v0.4.0, arah setelah desktop stabil (Android).

## Ide v0.4.0 tema Miku (Hafiz, 12 Des 2026 — DIBUANG, kata Hafiz "jelek wkwk skip aja")
- [ ] Tema Hatsune Miku: turquoise #39C5BB + putih + pink hati; Miku ngintip di tombol Pengaturan/Broadcast (hover), watermark chat 3%/5%, bubble ribbon notch + hati pink, avatar chibi.
- [ ] Transisi terang→gelap 900ms 6 beat: pose siang (art resmi iXima) morph ke pose malam neon kota, boom 18 partikel + cincin, jangkar kepala sama, reduced-motion 120ms.
- [ ] Aset HD di v4-design/miku/ + CREDITS.md (art resmi iXima © Crypton; fan art hanya pemakaian pribadi, kredit wajib, cari ulang artis sebelum rilis publik).
- Eksplorasi: your_files/HaeMuse-Tema-Miku.pdf (6 hlm) + HaeMuse-Tema-Miku-Prototipe.html (interaktif: hover ngintip + toggle gelap beneran jalan). Spec opus: v4-design/miku/opus-miku-spec.txt.
- Keputusan buat Hafiz: masuk v0.4.0 bareng tema lain atau dibangun duluan? Fan art dicari ulang artisnya atau pakai art resmi saja? Pose malam neon-kota ini atau cari yang lebih kalem?

## Tema pihak ketiga v0.4.0 (Hafiz, 12 Des 2026 — DIBATALKAN & DIHAPUS DARI KODE)
- [x] 8 tema pihak ketiga DIBATALKAN 12 Des 2026 (Catppuccino, Dracula, Nord, Tokyo Night, Rosé Pine, Gruvbox, Everforest, Solarized) — sudah dihapus dari `renderer/styles.css`/`app.js`/`icons.js`; diverifikasi `node --check` lolos, pemilih tema kembali 6 tema asli. Katalog PDF arsip: your_files/HaeMuse-Tema-Pihak-Ketiga.pdf.

## Tema gaya wallpaper ASCII batch 2 dari TikTok @dennnskiee (Hafiz, 12 Des 2026 — RANCANGAN, belum di kode)
- [ ] 8 tema baru dari repo yang SAMA (erlttt0/antigravity-ascii-wallpapers, MIT): Perapian Ember (api unggun oranye), Nebula Dalam (kosmos ungu), Kristal Beku (es biru, terang), Uap Matcha (teh hijau kalem), Pagoda Bulan (Jepang klasik, bulan emas), Ombak Biolum (laut bercahaya cyan), Kereta Tengah Malam (lampu kuning, sinematik), Kertas Washi (minimal, hampir tanpa animasi). Semua beda dari 5 tema batch 1 dan 6 tema bawaan; tema planet + logo Antigravity sengaja tidak diambil.
- [ ] Rancangan PDF: your_files/HaeMuse-Tema-Tambahan-2.pdf (11 hlm: cover, analisis referensi, 8 lembar tema + mockup, penutup). Skrip: v4-design/build-tema-tambahan-2.py. Implementasi hanya setelah Hafiz setujui PDF.
- [ ] Rekomendasi masuk v0.4.0: Perapian Ember, Nebula Dalam, Kristal Beku, Pagoda Bulan. Sisanya (Matcha, Biolum, Express, Washi) simpan buat update v0.4.x. Total kalau semua disetujui: 19 tema.
- [ ] Build + ZIP menyusul atas perintah Hafiz (JANGAN build dulu).

## Tema gaya wallpaper ASCII dari TikTok @hneoz (Hafiz, 12 Des 2026 — RANCANGAN, belum di kode)
- [ ] 5 tema: Hujan Digital (katakana hijau), Kolam Koi (riak + koi), Aurora (pita hijau-ungu), Sakura (kelopak pink), Gang Neon (neon pink-cyan). Latar ASCII animasi 30fps di balik aplikasi, panel solid, veil 80–88%, reactivity ke status akun, kontrol Pause/intensitas/glyph. Referensi: TikTok @hneoz "Mod nền cho Antigravity" → github.com/erlttt0/antigravity-ascii-wallpapers (MIT, 110 tema).
- [ ] Rancangan PDF: your_files/HaeMuse-Tema-TikTok.pdf (8 hlm: cover, analisis referensi, 5 lembar tema + mockup, penutup). Skrip: v4-design/build-tema-tiktok.py. Implementasi hanya setelah Hafiz setujui PDF.
- [ ] 8 tema batch 2 (TikTok @dennnskiee): Perapian Ember, Nebula Dalam, Kristal Beku, Uap Matcha, Pagoda Bulan, Ombak Biolum, Kereta Tengah Malam, Kertas Washi. PDF: your_files/HaeMuse-Tema-Tambahan-2.pdf (11 hlm). Rekomendasi masuk v0.4.0: Ember, Nebula, Kristal, Pagoda.
- [ ] 6 tema batch 3 — TOTAL JADI 25 (**DIKUNCI 12 Des 2026, kata Hafiz "kunci"**): Mercusuar Badai, Paus Abyssal, Pulau Melayang, Kincir Senja, Kabin Salju, Korona Matahari. Palet gelap dari nilai asli repo. Tiap tema ada spesifikasi animasi latar (gerakan, kecepatan, reaksi saat agent bekerja, pause/reduced-motion). PDF: your_files/HaeMuse-Tema-Tambahan-3.pdf (9 hlm). Prototipe HTML beranimasi (sudah dites, tanpa error): your_files/HaeMuse-Tema-Batch3-Prototipe.html — tombol ganti tema + "Agent bekerja" + Pause beneran jalan. Skrip: v4-design/build-tema-tambahan-3.py.
- [ ] Build + ZIP menyusul atas perintah Hafiz (JANGAN build dulu).
- [DIBUANG 12 Des 2026, kata Hafiz] 10 tema tambahan eksplorasi (Sakura Shoujo, Susu Stroberi, Neon Akihabara, Lo-fi Kamarku, Hologram Pelangi, Clay Gemoy 3D, Aurora Utara, Y2K Krom, Pixel Arcade, Kertas Coretan) — jelek/mirip-mirip, jangan diambil semua.
- [DIBUANG 12 Des 2026, kata Hafiz] Tema Miku — jelek, skip.

## Ide v0.4.0 chat bar ala Obsidian Prism (2 video TikTok 12 Des 2026 — RANCANGAN, belum di kode)
Kedua video menampilkan mod yang SAMA: Obsidian Prism (github.com/RMvdesi/obsidian-prism, GPL-3.0, ~5.246★) buat Antigravity. Video 1 @zekode_ "Antigravity New Style", video 2 @zodiacaryex versi Vietnam. Detail: v4-design/chatbar-tiktok-notes.md.
- [ ] Model picker di chat bar (prioritas 1): dropdown daftar model + badge + "View Usage" — Akun API bisa ganti model dari bar; Akun Web tampil terkunci (model ikut login web).
- [ ] Quota popup di chat bar (prioritas 1): klik ikon kuota → bar 5-jam/mingguan + persen + estimasi reset; sumber data sama dengan dashboard kuota v0.4.0.
- [ ] Context chips di atas input (prioritas 2): wujud visual @mention file/folder (Akun API); Akun Web cuma file attach manual.
- [ ] Reasoning-effort slider di dropdown model (prioritas 2): HANYA Akun API.
- [ ] Statistik Overview di popup kuota (prioritas 3): sesi/pesan/token, heatmap aktivitas, kalimat lucu ala "X× token novel Three-Body Problem".
- [ ] Pixel companion di atas bar chat (opsional): 1 maskot pixel kecil, toggle on/off, sprite original (jangan comot aset Obsidian Prism).
- [ ] Accent "Follow Model" + Motion Level (prioritas 3): accent ikut model terpilih; kontrol global animasi (nyambung tema ASCII).
- [SKIP] Turbo toggle — Antigravity-specific, tidak ada padanannya di HaeMuse.

## Ide v0.4.0 Custom Theme Studio ala tarsisius-nanda (video TikTok @orangnanya37 12 Des 2026 — RANCANGAN, belum di kode, MENUNGGU PERSETUJUAN)
Repo: github.com/tarsisius-nanda/antigravity-custom-theme-mod (MIT, 21★). Video 135 dtk ditonton frame per frame. Detail: v4-design/tiktok-perlu-ga-2-notes.md.
- [ ] Custom Theme Studio: tiap tema bisa beda bentuk bubble chat, frame composer, dan avatar user/agent (ukuran + corner radius) — ini yang belum ada di 25 tema ASCII (baru warna/latar).
- [ ] Upload live wallpaper sendiri (gambar/video) sebagai background aplikasi + veil/dimming biar teks kebaca.
- [ ] ON/OFF toggle tema: satu tombol balik ke Neo Brutal default, setting tetap tersimpan.
- [ ] v0.4.x saja: Boot HUD / animasi opening ala sci-fi + custom greetings layar kosong.
- [SKIP] Suara saat task selesai (butuh sistem suara, belum ada). [SKIP] Preset anime bawaan (Gemini-chan/Furina — artwork berhak cipta, user upload sendiri saja).
- Kenapa possible & gampang: HaeMuse itu aplikasi kita sendiri (Electron), tema tinggal diatur di CSS/JS — tanpa daemon Rust + CDP injection seperti di Antigravity. Berlaku untuk semua akun (web + API) karena ini lapisan UI aplikasi.

## Aturan tema & animasi (Hafiz, 12 Des 2026 — PENTING)
- JANGAN bangun tema/animasi dari 0 — hasilnya jelek. Ambil animasi + gambaran dari sumbernya (repo/video), lalu COCOKKAN ke HaeMuse. Adaptasi, bukan kreasi dari nol.
- Desain (PDF) dikunci dulu sebelum ada yang nyentuh kode. Jangan build dulu sebelum Hafiz bilang gas.
- [ ] 10 tema baru: Sakura Shoujo (girly/anime), Susu Stroberi (girly coquette), Neon Akihabara (anime cyber), Lo-fi Kamarku (anime lo-fi), Hologram Pelangi, Clay Gemoy 3D, Aurora Utara, Y2K Krom, Pixel Arcade, Kertas Coretan — tiap tema ikon + maskot original sendiri.
- Eksplorasi: your_files/HaeMuse-Tema-Tambahan.pdf (13 hlm) + v4-design/tema-tambahan-notes.md. Urutan bangun saran fable-5.2: Lo-fi, Sakura, Neon, Aurora, sisanya menyusul.
- Hafiz masih cari info animasi + tema lain; scope v0.4.0 belum dikunci.

## Ide v0.4.0 animasi ambient + tepi chat bar + logo provider (Hafiz, 12 Des 2026 — RANCANGAN, belum di kode)
- [ ] 10 animasi ambient di sisi (bukan full-screen): Badai Petir, Hujan, Salju, Api/Bara, Daun Gugur, Gelembung, Kunang-Kunang, Aurora, Kelopak Sakura, Langit Bintang. Reaksi saat agent bekerja (×1.8 lebih cepat/terang).
- [ ] 6 varian tepi chat bar (strip 64px di atas bar): Es Beku/frost (kristal merambat dari sudut + garis bergelombang, sesuai screenshot Hafiz), Api Membara, Petir Merambat, Embun, Neon, Gelombang.
- [ ] Logo provider beranimasi di chat bar: Muse/Claude/Gemini/GPT/API — berdenyut saat bekerja, berputar 360° saat ganti model, berubah sesuai model terpilih.
- [ ] 14 tema chat (kombinasi ambient + tepi + logo): Badai Petir, Hujan Rintik, Salju Tenang, Api Unggun, Daun Gugur, Gelembung, Kunang-Kunang, Aurora, Sakura, Langit Bintang, Es Beku, Neon Malam, Embun Pagi, Magma.
- [ ] Aturan: animasi tidak pernah menutupi teks · veil 80–88% · pause saat jendela tersembunyi · reduced-motion · budget maks ~130 partikel ambient + ~40 tepi, 1 canvas + 1 canvas tepi, 30fps.
- Eksplorasi: your_files/HaeMuse-Animasi-Ambient.pdf + HaeMuse-Animasi-Ambient-Prototipe.html (interaktif, animasi beneran jalan) + snippet di v4-design/animasi-ambient/ (ambient.js, edge.css, logos.css, spec.md).
- Bansos Claude gagal 5× saat tugas ini (opus 503 ×3, fable timeout 524, astra 503 — antrean penuh); spesifikasi ditulis Muse langsung dari brief yang sama, tanpa logika/kode aplikasi terkirim.
- Jawaban pertanyaan Hafiz: README Obsidian Prism tidak mendokumentasikan animasi logo provider — tidak bisa dipastikan Prism menganimasikannya. Di HaeMuse possible banget (aplikasi sendiri, CSS/SVG saja).
