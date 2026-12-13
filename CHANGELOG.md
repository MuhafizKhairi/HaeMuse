# Changelog HaeMuse

Semua perubahan penting per versi.

## v0.4.6 — 13 Des 2026 (DI-BUILD ~12:28 WIB; ZIP `~/workspace/your_files/HaeMuse-v0.4.6.zip`, 117.514.923 byte, MD5 `76877b3bd6699b40f215ab04ced6bc92`, Info.plist 0.4.6, unsigned — pakai `xattr -cr`)

**DIPUSH ke GitHub 13 Des 2026 ~12:51 WIB — commit `d36f9db5362f8aa7e4e6a868c2c82f351cf019b0`, 113 file (UTF-8 text saja; ZIP tidak di-push), remote head terverifikasi 2x via list_commits.**

**Axiom tampil dump riwayat lama LAGI (laporan Hafiz 13 Des 10:30 WIB):** kirim "tambah 6 acak lagi sekarang" ke Axiom — pesan MASUK ke Axiom (balasan baru di web "Yang ini masuk kok ke AXIOM..."), tapi slot menampilkan balasan baru + deretan sapaan lama ("Hai juga. Belum tidur? ... Haloo, AXIOM di sini. Ada apa?") sebagai "balasan". Akar: (1) `isHistoryDump` buta terhadap dump ini — cuma ~600 karakter (di bawah ambang 1000), tanpa stempel jam / penanda jadwal; (2) jalur A percaya posisi dan `pickReply` tidak pernah memeriksa kandidat GABUNGAN sebagai dump; (3) jalur B tanpa jangkar gema mengembalikan blok riwayat lama yang baru ter-render saat baseline tidak lengkap. Fix: detektor dump sapaan (`isGreetingHistoryDump` + `stripGreetingDumpLines` + `dropGreetingHistoryItems`) + pengaman akhir `sanitizeJoined` di semua jalur (A/A2/B/C/D) + baseline harus DOM-tenang ≥1,2 detik tanpa mutasi (`main.js`, `snap.mutAt`). Tes baru 17a–17g (repro exact kasus live) — `test-reply.js` 50 → **57/57**. Verifikasi: **full suite pass 4 HIJAU 13 Des 2026 ~10:46 WIB — 24/24 label OK, 0 gagal** (unit+main 224, VM lengkap + regresi 85/85; log `test-runs/pass045-4.log`). Belum di-build ZIP, belum di-push.

**Ceo kena bug yang SAMA (laporan Hafiz 13 Des 10:49 WIB: "halah ke Ceo juga bug kayak Axiom ternyata") — fix v0.4.6 di atas BERLAKU untuk Ceo juga, TERBUKTI dari kode:** `pickReply(snap, baseline, sentText)` tidak menerima ID/nama akun sama sekali — satu jalur deteksi yang sama dipakai `runChatUtamaSlot` untuk SEMUA slot web (Ceo, Axiom, dan akun web lain), jadi `isGreetingHistoryDump` + `sanitizeJoined` + baseline tenang berlaku identik. **TAPI verifikasi menemukan 1 CELAH BARU yang justru lebih mungkin kena Ceo** (riwayat Ceo LEBIH PANJANG → cold load lebih lama → baseline lebih mungkin separuh): baseline separuh + gema belum ter-render → jalur B dan jalur D mengembalikan riwayat lama BUKAN sapaan (mis. "Oke, di CEO masuk normal sih Hafiz.") sebagai "balasan". Akar: (1) jalur B tanpa jangkar gema saat `generating=true`; (2) jalur D percaya prefix baseline separuh (awalan 3 blok pertama selalu cocok). Fix (`reply-logic.js`): jalur B dan jalur D dilewati total kalau tidak ada jangkar gema DAN `snapshot.generating` masih true (balasan asli belum selesai — polling lanjut, bukan dump); kalau `generating` sudah false, DOM dianggap tenang dan blok segar memang balasan baru (tes 17c tetap lolos). Tes baru 17h (kasus Ceo: riwayat panjang 11 blok + baseline separuh + balasan baru) — `test-reply.js` 57 → **60/60**. Verifikasi: **full suite pass 5 HIJAU 13 Des 2026 ~10:57 WIB — 24/24 label OK, 0 gagal** (unit+main 227: reply 60, api 35, kuota 48, tema 21, status 21, cu-targets-main 12, quota-rt-main 15, no-autosleep 15; VM lengkap + regresi 85/85; log `test-runs/pass046-1.log`). Belum di-build ZIP, belum di-push.

**Audit lanjutan v0.4.6 (laporan Hafiz 13 Des 11:05 WIB: "bisa gif ternyata, cuman utama yang bug" — tanpa detail/screenshot): 3 CELAH BARU yang lolos dari fix 10:30 + 10:49 WIB.** Fix 10:49 hanya menjaga jalur B dan D, padahal **jalur A jalan duluan dan tidak dijaga**, dan **jalur C juga tidak dijaga**: (1) **Jalur A, gema lama + baseline separuh + generating** — baseline separuh membuat hitungan gema undercount, gema LAMA role-`user` dikira gema baru, lalu semua blok sesudahnya (riwayat lama BUKAN sapaan, mis. "Oke, di CEO masuk normal sih Hafiz.") dikembalikan sebagai "balasan" selagi generating=true (repro sebelum fix mengembalikan persis teks itu — gejala Ceo yang dilaporkan 10:49 WIB); (2) **Jalur C, jarum lama di tail** — `extractAfterEcho` memakai `lastIndexOf` jarum, kalau pesan DIULANG ia mengembalikan balasan LAMA ("Oke, sudah ditambah 6 acak sebelumnya.") selagi generating=true dan gema baru belum render; (3) **Jalur B/D, jangkar role-only selama generating** — gema lama jadi `echoCutoff`, blok riwayat sesudahnya yang tak ada di baseline separuh dikira "baru". Fix (`reply-logic.js`, satu invarian baru): **selama `generating=true`, SEMUA jalur hanya percaya jangkar gema yang TEKSNYA cocok** (`echoTextIdx`, atau jendela gema terpecah A2); kalau tidak ada jangkar teks, `pickReply` mengembalikan null dan polling menunggu. Kalau `generating=false`, perilaku lama tetap berlaku. Tes baru 18a–18f — `test-reply.js` 60 → **66/66**. Verifikasi: **full suite pass 6 HIJAU 13 Des 2026 ~11:15 WIB — 24/24 label OK, 0 gagal** (unit+main 233: reply 66, api 35, kuota 48, tema 21, status 21, cu-targets-main 12, quota-rt-main 15, no-autosleep 15; VM 346: reply 13, kuota 18, UI 19, companion 57, sidebar 59, status 12, cu-targets 16, quota-realtime 23, logo probe lolos, dashboard-realtime 16, markdown 18, model-picker 21, simple-theme 34, wake-baseline 7, wallpaper 33; regresi VM 85/85; total 664 + logo probe; log `test-runs/pass046-2.log`). **STATUS ZIP (temuan penting): ZIP v0.4.5 yang dipakai Hafiz TIDAK berisi fix v0.4.6 sama sekali — TERBUKTI dari isi asar:** `reply-logic.js` di dalam `HaeMuse-v0.4.5.zip` (35.261 byte) TIDAK mengandung `isGreetingHistoryDump`, `sanitizeJoined`, maupun guard `generating` (source saat ini 41.079 byte). ZIP dibangun 08:49 WIB, fix 10:30/10:49/11:10 WIB baru masuk source setelahnya. Jadi laporan "utama yang bug" jam 11:05 WIB hampir pasti dia mengetes ZIP lama. Belum di-build ZIP, belum di-push. Sisa corner yang diketahui: pesan DIULANG IDENTIK persis + baseline separuh + gema baru belum render (sudah didokumentasikan sejak v0.4.4-hotfix; ditutup sebagian jendela stabil 2,4 dtk `decideCompletion`).

**Axiom MASIH MATI kalau lama tidak dibuka (laporan Hafiz 13 Des 11:07 WIB, screenshot v0.4.5: slot Axiom "Tidak ada aktivitas" padahal auto-tidur sudah dihapus total di v0.4.5).** Akar: `layoutViews()` di `main.js` MASIH memanggil `setVisible(false)` untuk view idle — view tidak di-unload, tapi halaman di dalamnya berhenti di-composite dan (menurut muse-switcher/ldjx7, di macOS) WebKit me-throttle timer React/DOM view yang hidden/occluded; itulah kenapa slot "mati" kalau lama tidak dibuka. Catatan jujur dari tes VM: di Linux, `setBackgroundThrottling(false)` MENUTUPI efek hidden (visibilityState tetap 'visible'), jadi VM tidak bisa membuktikan efek macOS-nya secara langsung — pola "background view tidak boleh hidden" tetap dipakai karena itu pola yang sama dipakai muse-switcher/ldjx7. Fix v0.4.6 (`main.js` + `status-logic.js`): (1) **view TIDAK PERNAH hidden lagi** — `slotViewPlacement()` pure (baru): view aktif di area konten, view idle digeser ke luar layar (x: -10000) tapi TETAP `setVisible(true)`; tidak ada lagi `setVisible(false)` hidup di kode (hanya komentar); (2) **probe 5 detik sekarang deteksi slot mati** — `probeSlotScript()` ikut mengembalikan `bodyLen`+`url` (`slotAliveScript()` baru); 3x gagal probe berturut-turut (~15 dtk) ATAU halaman kosong (body < 20 karakter) pada view berumur > 30 dtk → **auto-reload**, kecuali saat sending/working, dengan backoff 60 dtk antar reload (`shouldAutoReloadDeadSlot()` + `DEAD_SLOT_PROBE_FAILS`/`DEAD_SLOT_MIN_VIEW_AGE_MS`, `probeFailCount`/`viewCreatedAt`/`lastDeadReloadAt`); (3) **`ensureView()` cek hidup dulu** — view lama tidak lagi dipercaya buta-buta (`waitForLoad` langsung lolos kalau load event sudah lewat sejak lama): kalau `slotAliveScript` gagal/blank → reload + tunggu load ulang, jadi broadcast/Chat Utama mengirim ke slot yang hidup tanpa klik manual. Tes baru: unit `test-status.js` 21 → **31/31** (slotAlive 2, deadSlot 6, placement 2); VM baru `scripts/test-no-sleep-vm.js` **10/10** (placement tidak pernah hidden; Axiom idle 5 dtk di luar layar tetap visible + timer full-rate + probe baca isi; dibuka lagi tanpa reload; kontrol kode lama: setVisible(false) → hidden + timer throttle ~1 Hz — gejala "mati"). Verifikasi: **full suite pass 3 (no-sleep) HIJAU 13 Des 2026 ~11:30 WIB — 0 gagal** (unit+main 243: reply 66, api 35, kuota 48, tema 21, status 31, cu-targets-main 12, quota-rt-main 15, no-autosleep-main 15; VM 356: reply 13, kuota 18, UI 19, status 12, sidebar 59, companion 57, dashboard-realtime 16, markdown 18, model-picker 21, simple-theme 34, wake-baseline 7, wallpaper 33, no-sleep 10, cu-targets 16, quota-realtime 23; regresi VM 85/85; total 684; log `test-runs/pass046-3.log` — CATATAN: log ini tercampur tulisan agent lain yang jalan bersamaan, dan runner pass 2 sempat menimpa `pass046-2.log` (log pass 6 audit Chat Utama — isinya tersimpan di laporan agent itu); build agent sebaiknya pakai nama log baru). Dua "gagal" semu saat verifikasi: (a) runner pass 2/3 memakai nama file salah `test-kuota.js`/`test-tema.js`/`test-kuota-vm.js` (nama benar `test-quota.js`/`test-theme.js`/`test-quota-vm.js`) — bukan bug app; (b) 1 fail flake model-picker VM ("Pakai" diklik sebelum seleksi model merambat) — rerun 21/21. Belum di-build ZIP, belum di-push — build v0.4.6 sedang jalan di agent lain, fix ini HARUS masuk sebelum ZIP selesai; kalau ZIP sudah selesai duluan, REBUILD.

**SEMUA akun ke-OFF sendiri kalau lama tidak dipakai, APALAGI saat app di background (laporan Hafiz 13 Des 11:31 WIB — BUG KRITIS, auto online).** Fix no-sleep sebelumnya (view idle tidak pernah hidden + probe deteksi slot mati) belum menyentuh penyebab di jalur ini. Audit menemukan 3 AKAR BARU: (1) **App Nap macOS — penyebab UTAMA background**: tidak ada `powerSaveBlocker` sama sekali — begitu aplikasi pindah ke background, macOS men-suspend timer main-process, jadi probe 5 detik ikut mati dan SEMUA slot ke-OFF walau view-nya tidak pernah di-hidden/di-unload; (2) **renderer crash tidak pernah dipulihkan**: tidak ada listener `render-process-gone`, probe hanya `reload()` di atas WebContents yang crash; (3) **jendela utama ikut di-throttle** (`backgroundThrottling` tidak dimatikan di `createWindow`). Fix (`main.js` + `status-logic.js`): `powerSaveBlocker.start('prevent-app-suspension')` saat ready (+ stop saat quit); `backgroundThrottling:false` di jendela utama; listener `render-process-gone` + probe membuat ulang TOTAL view crash (`recreateDeadSlot`, tanpa tandai hibernated) via `pickDeadSlotRecovery()` (crash→recreate, biasa→reload, sending→wait, backoff 60 dtk; 'working' stale diabaikan untuk crash supaya tidak deadlock); watchdog probe 30 detik (`shouldForceProbeRun()`) yang memaksa probe jalan lagi begitu timer hidup kembali. Tes baru: unit `test-status.js` 31 → **41/41**; mock main-process baru `scripts/test-auto-online-main.js` **14/14** (powerSaveBlocker, backgroundThrottling, idle 11 dtk 3 akun tetap bangun, crash Axiom auto-recreate tanpa klik manual, crash saat working tetap pulih); VM `test-no-sleep-vm.js` 10 → **15/15** (tambah jendela di-hide 5 dtk = background → Axiom tetap hidup). Runner `run-full-suite-046.sh` ditambah `main-auto-online` + `vm-no-sleep` (keduanya belum ada di runner). Batas jujur: App Nap macOS asli tidak bisa disimulasikan di VM Linux (yang dibuktikan: powerSaveBlocker benar-benar dipanggil + view/timer hidup saat jendela di-hide); kalau server muse.ai sendiri yang mengakhiri sesi login setelah idle lama, app tidak bisa mencegah 100% — slot tetap loaded, sidebar menampilkan "Butuh otorisasi" (`needs_auth`), Hafiz login ulang sekali di slot itu. VERIFIKASI-FULL-SUITE: **pass 4 HIJAU 13 Des 2026 ~11:48 WIB — 26/26 label OK, exit 0** (unit+main 267, VM lengkap + regresi 85/85; log `test-runs/pass046-4.log`); **pass 5 + 6 HIJAU juga (~11:56 + ~12:03 WIB, 26/26 label, exit 0, regresi 85/85)** — di tengah jalan agent lain ikut menambah di atas fix ini (`ensureAppNapBlocker()` di-resume/unlock-screen via `powerMonitor`, `keepAliveMuseSlot` sesi 10 menit, recovery `chrome-error://`; unit status 41→66, mock auto-online 14→21 — dicek ulang langsung: mock **21/21**, unit **66/66**, semua hijau bersama). Belum di-build ZIP, belum di-push — `dist/` jam 12:03 WIB masih hanya ZIP v0.4.5, jadi fix ini MASIH BISA masuk v0.4.6; pastikan build memakai source terbaru, kalau ZIP sudah terlanjur jadi duluan, REBUILD.

**AUTO-ONLINE LANJUTAN v0.4.6 (tugas pelaksana agy, 13 Des 2026 ~11:36 WIB — Hafiz masih ragu akun ke-off sendiri kalau lama tidak dipakai / app di background).** agy (Neon High, sesi baru) mengaudit celah yang MASIH tersisa setelah fix no-sleep + auto-online di atas, comot pola dari repo multi-Muse lain — `muse-switcher` (MIT), `ldjx7/multi-agent-account-manager` (Apache-2.0), `muse2api` (MIT); atribusi + lisensi di `CREDITS.md`. 5 celah diperbaiki (`main.js` + `status-logic.js` + `package.json`): (1) **Chromium occlusion/throttling + App Nap level Info.plist** — `applyAntiThrottleSwitches()` baru sebelum `app.whenReady()` (`disable-background-timer-throttling`, `disable-renderer-backgrounding`, `disable-backgrounding-occluded-windows`, `disable-features=CalculateNativeWinOcclusion,IntensiveWakeUpThrottling`); `WebContentsView` `backgroundThrottling: false` sejak pembuatan; `build.mac.extendInfo.NSAppSleepDisabled: true` + `ensureAppNapBlocker()` yang memeriksa ulang blocker di watchdog, `restore`/`show`, `powerMonitor`; (2) **Visibility guard + pelacakan WebSocket in-page** — `slotKeepAliveInitScript()` (injeksi sejak `dom-ready`): kunci `document.hidden=false` / `visibilityState='visible'`, redam `visibilitychange`/`freeze`/`pagehide` liar (loloskan sinyal bangun sengaja via `__haeAllowVisibilityEvent`), bungkus `window.WebSocket` dengan Proxy non-intrusif pantau `window.__haeWsState`; (3) **Keep-alive sesi & VM cloud muse.ai tiap 10 menit** — `museSessionKeepAliveScript()` + `shouldRunSessionKeepAlive()` + `keepAliveMuseSlot()`/`runSessionKeepAliveSweep()` (stagger 500ms), adaptasi muse2api `renew_session_http`/`_keepalive_loop` + ldjx7 `/api/hatch/vm/wake`: same-origin di slot bangun, proxy & cookie jar partisi akun, rotasi cookie `hatch_vml`/`hatch_sess`, jaga VM `metaaivm.com` tidak tidur; akun tidur manual tidak pernah disentuh; (4) **Deteksi & pemulihan WebSocket putus / banner offline / `chrome-error://` / `did-fail-load`** — `slotAliveScript()`, `isDeadSlotUrl()`, `shouldAutoReloadDeadSlot()`, `pickConnectionRecovery()`, `wakeAndSettleScript()`; `probeAllBotStatus()` tambah guard re-entrancy, error `executeJavaScript` dihitung gagal, `chrome-error://`/`about:blank` langsung terdeteksi meski `bodyLen > 20`, pemulihan bertahap **15 dtk** → wake nudge + `vm/wake` lunak, **45 dtk** → auto-reload (hormati sending/working, backoff 60 dtk); `did-fail-load` retry load gagal setelah 3 dtk, `ensureView()` tunggu `did-start-loading` sebelum `waitForLoad()`; (5) **Pemulihan pasca OS bangun tidur / buka layar** — `scheduleWakeRecovery()` di `powerMonitor` `'resume'` + `'unlock-screen'`: pastikan App Nap blocker aktif, nudge slot bangun, bangunkan VM cloud, jalankan probe segera — tanpa membangunkan akun tidur manual. **Tidurkan manual / tutup aplikasi tidak berubah** (`unloadView` hanya dari `account:remove`, `account:unload` manual, `recreateDeadSlot` crash-recovery; `node --check` semua file diubah OK). Tes baru: `scripts/test-auto-online-main.js` 14 → **21/21**; unit `test-status.js` 41 → **66/66**. Verifikasi agy: unit+main hijau, VM status 16/16 + no-sleep 15/15 + wake-baseline 7/7 + UI 19/19. VERIFIKASI SENDIRI (pass 7): **full suite pass 7 HIJAU 13 Des 2026 ~12:00 WIB — 26/26 label OK, 0 gagal** (unit+main 314: reply 66, api 35, kuota 48, tema 21, status 66, cu-targets-main 12, quota-rt-main 15, no-autosleep-main 15, auto-online-main 21; VM: reply 13, kuota 18, UI 19, companion 57, sidebar 59, status 16, cu-targets 16, quota-realtime 23, logo probe lolos, dashboard-realtime 16, markdown 18, model-picker 21, simple-theme 34, wake-baseline 7, wallpaper 33, no-sleep 15; regresi VM 85/85; log `test-runs/pass046-7.log`). Batas jujur: App Nap + throttle renderer macOS asli tidak bisa disimulasikan di VM Linux (yang dibuktikan: switches + blocker benar-benar dipasang/dipanggil, view/timer hidup saat jendela di-hide); kalau server muse.ai sendiri mengakhiri sesi login setelah idle lama, app tidak bisa mencegah 100% — keep-alive 10 menit merotasi cookie + `vm/wake` hanya menunda timeout selama sesi masih valid; kalau sudah logout server, probe tampilkan "Butuh otorisasi" dan Hafiz login ulang sekali di slot itu. Belum di-build ZIP, belum di-push.

**BUILD + VERIFIKASI AKHIR v0.4.6 (13 Des 2026 ~12:06–12:28 WIB): 3x CEK PENUH HIJAU BERTURUT-TURUT** — pass 8 (12:07–12:13 WIB), pass 9 (12:13–12:19 WIB), pass 10 (12:19–12:26 WIB), masing-masing **26/26 label OK, 0 gagal** (unit+main 299: reply 66, api 35, kuota 48, tema 21, status 66, cu-targets-main 12, quota-rt-main 15, no-autosleep-main 15, auto-online-main 21; VM 365: reply 13, kuota 18, UI 19, companion 57, sidebar 59, status 16, cu-targets 16, quota-realtime 23, logo probe lolos, dashboard-realtime 16, markdown 18, model-picker 21, simple-theme 34, wake-baseline 7, wallpaper 33, no-sleep 15; regresi VM 85/85; total 749 + logo probe per pass; log `test-runs/pass046-8.log`, `pass046-9.log`, `pass046-10.log`). Build `npm run dist:mac` exit 0, ZIP 117.514.923 byte, MD5 `76877b3bd6699b40f215ab04ced6bc92` (sama di `dist/` dan `your_files/`), `unzip -t` bersih, Info.plist `CFBundleShortVersionString`/`CFBundleVersion` 0.4.6 + `NSAppSleepDisabled` true, app.asar berisi SEMUA file wajib (16 entri incl. `status-logic.js`, `reply-logic.js`, `renderer/**`, vendor marked/purify) dan MD5 asar = source untuk semua file kode (package.json dikecualikan — normalisasi electron-builder yang menghapus field `build`/`scripts`, versi tetap 0.4.6). Fix v0.4.6 TERBUKTI ada di asar: `isGreetingHistoryDump` 7x di `reply-logic.js`, `powerSaveBlocker` 11x + `ensureAppNapBlocker` 6x di `main.js`. Belum di-push ke GitHub (sesuai perintah).

## v0.4.5 — 13 Des 2026 (rebuild dari v0.4.4, perintah Hafiz 08:19 WIB: "ubah ke 0.4.5 sekarang")

Isinya = semua fix yang dikerjakan SESUDAH ZIP v0.4.4 jadi (07:26 WIB), yang belum ada di ZIP lama:

- **Auto-tidur DIHAPUS TOTAL** (perintah LOCKED Hafiz 08:08 WIB): `maybeResleep()`, `reclaimIdleViews()`, `evictWarmPoolIfNeeded()`, timer 60 dtk, setting legacy `autoResleep`/`maxWarmViews`/`idleReclaimMins` — semua dihapus. Akun hanya tidur kalau Hafiz klik Tidur manual atau aplikasi ditutup; Broadcast/Chat Utama auto-wake dulu lalu akun TETAP bangun. Tes `test-no-autosleep-main.js` 15/15.
- **Dropdown Model ketimpa** (07:47 WIB): popup transparan karena `var(--surface)` tidak pernah didefinisikan → background `var(--bg)` solid di 28 tema. Tes model-picker VM 21/21.
- **Axiom bangun baca dump lama** (07:49 WIB): baseline HARUS STABIL (dua snapshot berurutan identik, `baselineSignature`). Tes reply 50/50, wake-baseline VM 7/7.
- **Dashboard BENAR-BENAR realtime** (07:54 WIB): mode `fresh` baru — lewati cache, baca dari server. Tes quota-realtime-main 15/15.
- **Sidebar glitch** (07:56 + 08:02 WIB, video): sub selalu 1 baris + ellipsis; **diffing sidebar** (`updateAccountRowEl`) — rebuild penuh hanya kalau struktur berubah, status/kuota update in-place; translate hover dihapus. Tes sidebar VM 59/59.
- **Live wallpaper video jadi gambar diam + improvisasi penuh** (08:08 WIB): deteksi magic bytes (`detectWallpaperKindFromBuffer` untuk MP4/MOV/WebM/GIF/PNG/JPG/WebP), `repairStoredWallpapers()` auto-repair wallpaper lama salah label/ekstensi saat load, label akurat `(Video)`/`(GIF)`/`(Gambar)`, playback video background (`loop`/`muted`/`autoplay` + Play/Pause & Mute/Unmute), GIF loop animasi penuh, kontrol per wallpaper (`fit` cover/contain, posisi 9 titik, `blur`, `brightness`, `veilOpacity`), **Ken Burns** (slow zoom/pan) untuk gambar statis, daftar wallpaper tersimpan (ganti instan + hapus), dan wallpaper per tema (`wallpaperByTheme`). Tes tema **21/21**, wallpaper VM **33/33**.
- **Mini-crab dihapus** (07:38 WIB): tinggal 4 spesies utama Prism; Codex 18 → 17 interaksi.
- **3 tema Simpel** (Orca Terang, Orca Gelap, OpenCode) — total 28 tema.
- **Fix B7 companion, AKAR SEBENARNYA (diagnosa 13 Des ~09:35 WIB, 10x run: 3 pass / 7 fail):** BUKAN pendaratan di bar (fix `|vx| < 200` sebelumnya tidak menyelesaikan — pass 3 tetap gagal). Trace per-langkah membuktikan: rect dock LEBAR (~95–124px, sprite + bubble) sementara wrap cuma 600px — dragon/whale yang patroli ~70% sudah menumpuk di titik lempar (40px kanan menara), kucing menabrak mereka di LANGKAH 0, mental balik (vx −700 → +420), menara tidak pernah kena. Fisika app BENAR (tabrak dock sendirian = mental, itu perilaku B6 yang didesain); yang salah SKENARIO TESNYA. Fix HANYA di `scripts/test-companion-vm.js` (kode app TIDAK berubah, ZIP tetap valid): B7 menyembunyikan `cu-pc-dragon` + `cu-pc-whale` selama lempar (rect 0 → dilewati loop tabrakan), tampilkan lagi sesudah 40 langkah. Verifikasi: companion VM 57/57 diulang 5x berturut-turut. Cek 3x diulang dari awal sesudah fix ini. Fix `|vx| < 200` tetap dipertahankan (lemparan kencang memang tidak boleh "ditangkap" bar di tengah jalan).
- **Fix harness wallpaper (ditemukan saat cek 3x, 13 Des ~09:05 WIB):** `test-wallpaper-vm.js` mencetak 33/33 lalu prosesnya tidak pernah keluar — runner Electron tidak punya `app.quit()`/`process.exit()` (tidak seperti tes VM lain), handshake tutup WebSocket CDP bisa setengah jalan karena child app sudah di-SIGTERM duluan, event loop tidak pernah kosong, `timeout 900` yang mematikan (exit 124) padahal semua cek lolos. Fix HANYA di script tes (bukan kode app, ZIP tidak berubah): `process.exit(failed > 0 ? 1 : 0)` eksplisit sesudah ringkasan. Verifikasi standalone: 33/33, exit 0, 20 detik. Cek 3x diulang dari awal sesudah fix ini.

Verifikasi akhir: **3x CEK PENUH HIJAU, 13 Des 2026 09:48 WIB** — Pass 1, 2, 3 (02:33 / 02:38 / 02:43 UTC) masing-masing 24/24 label OK, 0 gagal. Per pass: unit+main 217 (reply 50, api 35, kuota 48, tema 21, status 21, cu-targets-main 12, quota-realtime-main 15, no-autosleep-main 15), VM (reply 13, kuota 18, UI 19, companion 57, sidebar 59, status 12, cu-targets 16, quota-realtime 23, logo probe lolos, dashboard-realtime 16, markdown 18, model-picker 21, simple-theme 34, wake-baseline 7, wallpaper 33), regresi VM 85/85. `node --check` semua JS lolos. Dua kegagalan sempat muncul di tengah jalan dan SUDAH diperbaiki + cek diulang dari awal (aturan Hafiz): (1) B7 companion — akar sebenarnya dragon/whale patroli mencegat lemparan (fix skenario tes, kode app tidak berubah); (2) harness wallpaper tidak exit (fix `process.exit()` di script tes). Log: `test-runs/pass045-1/2/3.log`.

## v0.4.5 — REBUILD 13 Des 2026 01:49 WIB (sesudah fix B7). ZIP `~/workspace/your_files/HaeMuse-v0.4.5.zip`, 117.499.057 byte, MD5 `ee015cc1edc755693619e8c9981bd705`, Info.plist 0.4.5, `unzip -t` bersih, app.asar berisi semua file wajib, md5 asar = source (package.json dikecualikan — normalisasi electron-builder). Build pertama 01:33 WIB (MD5 `616cc70b896dd8a853cd5c77549c0444`) dibuang karena belum berisi fix B7. Belum di-push ke GitHub.

## v0.4.4 — 13 Des 2026 (di-build, ZIP di `~/workspace/your_files/HaeMuse-v0.4.4.zip`, 117.487.376 byte, MD5 `22a9c6de639216280287f365087a03d6`)

Verifikasi akhir: unit 194/194, VM 248/248, regresi VM 85/85 — **total 527/527, 0 gagal**. Info.plist 0.4.4, `unzip -t` bersih, semua file wajib ada di app.asar, md5 asar = source 15/15 (package.json dikecualikan — electron-builder menormalisasi isinya). Build pertama sempat kadaluwarsa (3 tema Simpel baru ditulis proses lain saat build jalan) — build diulang setelah source stabil + tes diulang hijau; asar final berisi 28 tema. Belum di-push ke GitHub.

**Crash main process (dialog 13 Des 05:30 WIB):** `reclaimIdleViews` memanggil
`view.isDestroyed()` — `WebContentsView` TIDAK punya method itu (milik
BrowserWindow/WebContents), jadi timer 60 detik melempar TypeError tiap menit
saat autoResleep ON (setting lama Hafiz). Fix: cek via
`view.webContents.isDestroyed()` (main.js:416) + timer dibungkus try/catch
supaya tidak pernah lagi membunuh main process. Terbukti di VM Electron:
`typeof view.isDestroyed` = undefined, baris lama lempar TypeError persis,
baris baru aman.

**Kuota — intercept JSON jadi jalur UTAMA, hidden-view /settings DIDEMOSIKAN:**
Bukti Diagnosa 13 Des 05:30 WIB: hidden view ke `https://muse.ai/settings`
mengembalikan halaman KOSONG (0 karakter) untuk KEDUA akun — Usage bukan
rute, datanya dari JSON `subscription.usage`. Perubahan: (1) `maybeRefresh`
dulu baca cache intercept dari slot hidup (`window.__haeQuotaDetail`);
(2) scan dokumen tertanam tiap slot load (`scanEmbeddedQuotaScript` — RSC /
inline script); (3) hidden view hanya fallback terakhir + backoff: setelah
3x kosong beruntun dilewati untuk sesi ini; (4) `parseUsageJson` kini baca
`topupBalance` di level subscription ("sisa 50 M token" tidak hilang).
Tes baru: kuota 42/42, VM kuota 14/14 (termasuk scan dokumen 86%).

**Companion pixel (bug 13 Des 05:35 WIB):** cuma 2 yang muncul + bentuk aneh
+ drag/angkat glitch. Fix: (1) 1 companion PER AKUN di bar Chat Utama
(`syncAccountDocks`, dipanggil tiap render di app.js) — fase patroli
tersebar supaya tidak menumpuk; (2) klik/colek TIDAK lagi merobohkan menara
(detach hanya saat benar-benar diangkat); (3) pulang tanpa teleport
(animation-delay negatif); (4) bug laten `HEART_ROWS` tidak terdefinisi
(`buildHeartSVG()` belum pernah dipanggil — sekarang dipakai sync).
Tes companion VM: 59/59 (5 baru). **SELESAI 13 Des 06:55 WIB — agy Neon High (sesi baru, perintah Hafiz "tempel ke agy aja, harusnya ga mungkin di tolak di dia"): agy TIDAK menolak.** Data pixel & palet asli Prism dari `dual-mascot-rig.js` (GPL-3.0) diganti ke `SPRITES` + `buildSpriteSVG()` di `renderer/pixel-companion.js` (clawd 16×10, cat 16×11, dragon 18×11, whale 20×10, mini-crab cowboy 16×8; pose doze pakai `eyes.shut` asli; posisi dock `bottom: 100%` supaya sprite 11 baris tidak terpotong; atribusi GPL-3.0 di `CREDITS.md`). Catatan: di `dual-mascot-rig.js` TIDAK ada spesies `dog` — 4 spesies utama Prism memang clawd/cat/dragon/whale. Verifikasi: paritas piksel 10/10 frame exact match, companion VM 59/59 (2×), regresi 85/85, `node --check` lolos.

**3 tema simpel baru (13 Des 2026 07:17 WIB — permintaan Hafiz: "tambah tema simple dong, kayak punya orca atau open code, tema standar gitu dan simple enak"):** Orca Terang (Grok Day: bg #f5f5f5, aksen #2f64d2), Orca Gelap (Orca Midnight/OLED: bg hitam pekat #000000, panel #161616, aksen #7aa2f7), OpenCode (design system resmi opencode.ai: bg hangat #201d1d, panel #302c2c, aksen resmi #007aff diterangkan ke #4da3ff di mode gelap agar kontras ≥4.5:1). Kriteria: warna sedikit (netral + 1 aksen), tanpa wallpaper ASCII / ambient / tepi, ikon tetap set `clean` (minimal, currentColor). Total tema 25 → **28**. Picker: tab baru "Simpel (3)" + tag 'Simpel'; "Semua (28)". Tes: tema 19/19 (baru: palet simpel + tanpa ascii/ambient/edge), VM tema simpel 34/34 (CSS hidup --bg/--accent/--text cocok palet di kedua mode, --muted ≥4.5:1, --text ≥7:1, filter 'simple' = 3, persist restart tetap), regresi VM diperbarui (P1: 28 kartu).

**Mini-crab dihapus (13 Des 07:38 WIB — perintah Hafiz, screenshot Chat Utama: "ini yang buatanmu ga sih? hapus ya entar masukin list"):** kepiting mini cowboy (`cu-mini-crab`, sprite `crab` dari `MINI_SPRITES.cowboy` Prism) dihapus dari Chat Utama — tinggal 4 spesies utama (clawd/cat/dragon/whale); interaksi codex `mini_crabs` ikut dihapus (18 → 17 interaksi); tes companion VM diperbarui (skenario lempar ke menara kini pakai kucing). Masuk list: diputuskan lagi nanti. Dikerjakan sesudah ZIP v0.4.4 jadi — rebuild ZIP diputuskan Hafiz.

**Auto-tidur DIHAPUS TOTAL (13 Des 2026 08:08 WIB — perintah LOCKED Hafiz: "sekali akun dibangunkan, dia tidak pernah tidur otomatis lagi"):** agy Neon High, sesi baru, prompt sederhana — agy TIDAK menolak. Dihapus: `maybeResleep()`, `reclaimIdleViews()`, `evictWarmPoolIfNeeded()`, `touchWarm()`, timer 60 dtk `idleReclaimTimer`, semua pemanggilan maybeResleep habis kirim (Broadcast, Chat Utama, refresh kuota, `sessions:list`), setting legacy `autoResleep`/`maxWarmViews`/`idleReclaimMins`/`warmPoolMigrated` (dibersihkan di `normalizeStore()`, `settings:set` mengabaikan patch-nya), checkbox + input Pengaturan + i18n-nya. Tetap: tombol Tidurkan manual (`account:unload`) + Bangunkan manual (`account:wake`) — akun hanya tidur kalau Hafiz klik Tidur atau aplikasi ditutup; Broadcast/Chat Utama ke akun tidur auto-wake dulu via `ensureView`, kirim, akun TETAP bangun. `account:update` tidak lagi menidurkan akun non-aktif saat profil/proxy diubah. Tes baru `scripts/test-no-autosleep-main.js` **15/15**; `test-status.js` **21/21** (cek regresi anti-tidur); unit+main 100%, VM 100% (ui 19, status 12, sidebar 59, wake-baseline 7, regresi 85, tanpa page exception/console error), `node --check` lolos. Dikerjakan SESUDAH ZIP v0.4.4 jadi — rebuild ZIP + push GitHub diputuskan Hafiz.

**Dropdown Model ketimpa (13 Des 07:47 WIB, screenshot dialog "Colok API Sendiri"):** daftar model menimpa field Folder proyek + tombol bawah. Akar: `.model-picker` pakai `background: var(--surface)` — variabel itu tidak pernah didefinisikan di tema manapun, jadi popup transparan. Fix: background → `var(--bg)` (solid di semua 28 tema); popup max-height + scroll, menutup rapi setelah dipilih. Tes `test-model-picker-vm.js` **21/21**. Dikerjakan sesudah ZIP v0.4.4 jadi — rebuild ZIP diputuskan Hafiz.

**Axiom tidur + bangun malah baca dump lama (13 Des 07:49 WIB, screenshot v0.4.4):** Axiom tidur kalau tidak dibuka beberapa menit; setelah dibangunkan, slot menampilkan dump riwayat lama (refill followers JualFollowers, CS, Doraemon) sebagai "balasan". Akar: baseline snapshot diambil dari snapshot PERTAMA yang tidak kosong — saat cold-load SPA itu baru SEPARUH riwayat, sisa riwayat yang mengalir masuk lalu terlihat "baru"; path D `pickReply` lolos karena guard prefix-match trivially true saat baseline adalah prefix blok live. Fix: baseline HARUS STABIL — dua snapshot berurutan identik (`baselineSignature` di `reply-logic.js`, maks 6x, 8x untuk cold load, jeda 800ms); path D hanya mengambil blok SETELAH echo. Catatan: perbaikan warm-pool (migrasi `autoResleep`) tidak lagi relevan — auto-tidur DIHAPUS TOTAL sesudahnya (lihat entri di atas). Tes: `test-reply.js` 44 → **50/50**, `test-wake-baseline-vm.js` **7/7**. Dikerjakan sesudah ZIP v0.4.4 jadi — rebuild ZIP diputuskan Hafiz.

**Dashboard BENAR-BENAR realtime (13 Des 07:54 WIB, feedback Hafiz: "dashboard masih perlu refresh, tapi sudah oke karena langsung keubah — kalau bisa realtime makin gg"):** timer dashboard 60 dtk hanya me-refresh akun '?' / basi >30 menit, dan refresh non-force menerima cache intercept `window.__haeQuotaDetail` (<30 menit) sebagai "segar" — kuota yang berubah tidak pernah dibaca ulang dari server. Fix: mode `fresh` baru di `maybeRefreshWebQuotaViaUsagePage` — lewati short-circuit cache, hanya pembacaan jaringan senyap (scan dokumen → server action in-page → POST server action), berhenti sebelum dialog-klik/hidden-view; dipakai timer dashboard 60 dtk (semua akun web), saat dashboard dibuka, saat probe 5 dtk mendeteksi working → idle, dan sesudah balasan web Chat Utama. Throttle 60 dtk/akun tetap berlaku. Tes: `test-quota-realtime-main.js` 12 → **15/15**. Dikerjakan sesudah ZIP v0.4.4 jadi — rebuild ZIP diputuskan Hafiz.

**Sidebar glitch — sub-line menabrak "Token tambahan" (13 Des 07:56 WIB, screenshot):** "Muse · sedang bekerja…" menimpa "Token tambahan 0%..." di baris Ceo; baris Bansos juga tumpang tindih. Akar: `.account-item.is-working .account-sub` melepas `white-space: nowrap` (boleh 2 baris) — sub membungkus dan menabrak `.quota-extra`; plus hover menukar `.account-quota` display:none + `.account-actions` in-flow, jadi lebar `.account-meta` berubah tiap hover/re-render. Fix: sub SELALU 1 baris + ellipsis di semua status ("Bekerja" tetap kelihatan lewat warna aksen + tebal + dot berdenyut); tombol kuota saat hover cuma `visibility: hidden` (slot 92px dipertahankan), `.account-actions` melayang absolute. Tes baru di `test-sidebar-vm.js`. Dikerjakan sesudah ZIP v0.4.4 jadi — rebuild ZIP diputuskan Hafiz.

**Sidebar glitch lanjutan — hover batas antar baris + diffing (13 Des 08:02–08:03 WIB, video Hafiz):** baris Ceo berkedip/bertumpuk TERUS saat kursor di sekitar Ceo/Axiom. Akar ganda: (1) SETIAP state push (probe 5 dtk; `seenAt` berubah tiap refresh kuota) me-rebuild SELURUH daftar akun lewat `innerHTML` — node baris dihancurkan + dibuat ulang, `:hover` hilang sesaat, layout berkedip; (2) hover tema Neo `transform: translate(-1px,-1px)` menggeser baris 1px — batas antar baris ikut bergeser di bawah kursor diam, hover pindah ke tetangga, balik lagi, osilasi. Fix: **diffing sidebar** (`updateAccountRowEl` di `renderer/app.js`): rebuild penuh HANYA kalau struktur berubah; perubahan status/kuota di-update in-place — node DOM, hover, dan kelas drag tetap hidup (probe di tengah drag tidak lagi menghapus garis sisip); hover/active baris akun tidak lagi menggeser posisi (translate dihapus). Tes baru di `test-sidebar-vm.js`: node DOM sama sesudah 10x probe, hover di tiap sisi batas stabil tanpa flip-flop, garis sisip hanya saat drag. `test-sidebar-vm.js` **59/59**. Dikerjakan sesudah ZIP v0.4.4 jadi — rebuild ZIP diputuskan Hafiz.

**Live wallpaper video jadi gambar diam + improvisasi penuh (13 Des 08:08 WIB, screenshot Pengaturan: "Aktif (Gambar): 1126903874790024115.jpeg"):** picker menentukan jenis HANYA dari ekstensi file; video unduhan (Facebook/TikTok) sering bernama `.jpeg` padahal isinya MP4, jadi tersimpan `type: 'image'` dan ditampilkan di `<img>`. Fix & improvisasi: (1) deteksi ISI file (magic bytes) lewat `detectWallpaperKindFromBuffer` (`renderer/theme-logic.js`) untuk MP4/MOV (`ftyp` + QuickTime atoms), WebM (EBML), GIF87a/89a (`animated: true`), PNG, JPEG, dan WebP (termasuk animasi `VP8X`/`ANIM`); file disalin utuh dengan ekstensi yang benar + `repairStoredWallpapers()` di `main.js` otomatis memperbaiki wallpaper lama salah ekstensi/label saat startup; (2) video MP4/WebM/MOV diputar sebagai video background (`autoplay`, `loop`, `muted` default, `playsinline`, auto-play saat `loadeddata`/`canplay`, label `(Video)`), GIF beranimasi loop otomatis (label `(GIF)`, tanpa Ken Burns), gambar statis label `(Gambar)` + efek **Ken Burns** (slow zoom/pan 26 dtk, bisa di-toggle); (3) kontrol per wallpaper: fit `cover`/`contain`, posisi 9 titik, `blur` 0–24px, `brightness` 30–160%, `veilOpacity` 0–92%, Play/Pause & Mute/Unmute video; (4) daftar wallpaper tersimpan (`settings.wallpapers`, ganti instan tanpa upload ulang + hapus file fisik) & wallpaper per tema (`settings.wallpaperByTheme`, kunci ke tema ini atau matikan khusus di tema ini). Verifikasi VM (Electron Linux + Xvfb): `node --check` semua file JS lolos, `test-theme.js` **21/21**, `scripts/test-wallpaper-vm.js` **33/33** (termasuk auto-repair, MP4 berkedok `.jpeg`/WebM/MOV bergerak, GIF bergerak di screenshot compositor, PNG Ken Burns, kontrol tampilan, pustaka + hapus, per-tema, persist setelah restart, 0 error), `test-ui-vm.js` **19/19**, `test-simple-theme-vm.js` **34/34**, `test-regression-vm.js` **84/85** (1 gagal hanya A2 versi karena `package.json` sudah di-bump ke 0.4.5). Dikerjakan sesudah ZIP v0.4.4 jadi — tidak bikin ZIP / push GitHub.

## Push GitHub — 13 Des 2026 ~05:10 WIB (Hafiz: "sambil up git aja sana update dan log nya")

Seluruh kode v0.4.3 (termasuk isi v0.4.4-dev yang sudah disatukan ke 0.4.3)
di-push ke https://github.com/MuhafizKhairi/HaeMuse (branch main) lewat
snapshot push GitHub connector — folder lokal tidak punya repo git, jadi
tidak ada `git commit`/`git push` langsung. File yang di-push: semua file
teks UTF-8 (main.js, quota-logic.js, reply-logic.js, api-logic.js,
status-logic.js, renderer/*, scripts/test-*.js, CREDITS.md, CHANGELOG.md,
TODO.md, README.md, v4-design/*.md/*.html/*.py/*.js/*.css, package.json +
package-lock.json). TIDAK ikut: file biner (build/icon.png, gambar
v4-design/miku/* dan v4-design/shots/*), node_modules/, dist/, log
test-runs/*.log, dan file sync metadata. ZIP v0.4.3 TIDAK di-push ke
GitHub — tetap di `~/workspace/your_files/HaeMuse-v0.4.3.zip` saja.
Sync base: commit v0.3.3 `cd3a7a6` (terverifikasi head remote sebelum push).

## v0.4.3 — 12–13 Des 2026 (di-build, ZIP di `~/workspace/your_files/HaeMuse-v0.4.3.zip`)

**Verifikasi akhir: full suite 431/431 lolos 3x berturut-turut (test-runs/pass1–3.log),
perbaikan hasil audit UI dites ulang hijau, regresi VM 85/85.** Semua isi yang
sebelumnya tercatat di bawah label "v0.4.4-dev" adalah bagian dari rilis 0.4.3
ini — label 0.4.4 dihapus, versi disatukan ke 0.4.3 (package.json 0.4.3).

**Fix packaging saat build (13 Des 17:15 WIB):** build pertama ketahuan
`status-logic.js` (warm pool + probe status, di-`require` main.js:89)
tidak masuk `app.asar` karena belum ada di `build.files` package.json —
aplikasi hasil build pertama akan crash saat start. Fix: tambah
`status-logic.js` ke `build.files`, build ulang, verifikasi ulang —
semua file asar kini identik md5 dengan source.

**Adopsi pola repo multi-Muse lain (perintah Hafiz LOCKED: "comot-comot aja
dari multi-Muse lain, nggak usah ribet").** Atribusi lengkap: CREDITS.md.

**Anti-tidur slot: warm pool (muse-switcher MIT + ldjx7 Apache-2.0).**
`unloadView()` tidak lagi menghancurkan view habis kirim — view disimpan
di pool (maks `maxWarmViews`, default 4, setting di Pengaturan 1–8);
evict hanya LRU saat pool penuh, tidak pernah akun aktif / sedang bekerja.
`autoResleep` default jadi `false` (yang sudah eksplisit true tetap true,
tapi artinya berubah: tidur hanya setelah idle `idleReclaimMins` menit,
default 15, dicek timer 60 dtk — bukan langsung habis kirim). View yang
sedang bekerja tetap render di luar layar (bukan `setVisible(false)`),
rAF watchdog di-inject tiap slot (anti-stall React/DOM saat hidden),
resume reflow saat akun di-klik, health check: view foreground yang
blank >4,5 dtk di-reload otomatis. Tes: unit status 24/24 (baru),
VM 12/12 (baru, scripts/test-status-vm.js).

**Status kerja realtime: probe tombol Stop 5 detik (muse-switcher MIT).**
Tiap 5 detik semua view yang sudah load di-probe ringan (tombol Stop
terlihat + kata status di elemen aria-live/status + prompt otorisasi) —
hasilnya `botState` per akun (`working`/`idle`/`needs_auth`), tampil di
sidebar (sub-line "sedang bekerja…" / "butuh otorisasi" + dot berdenyut)
dan Monitor; transisi working -> idle di akun latar memunculkan
notifikasi desktop "selesai membalas". `sending` (HaeMuse sendiri yang
kirim) tetap memaksa working; probe gagal (timeout) tidak mengubah status
— lebih baik basi 5 detik daripada flip palsu. Tes: unit 24/24, VM 12/12.

**Kuota via muse-switcher: wrapper fetch/XHR di dalam slot (MIT).**
Selain interceptor `webRequest` v0.4.3 (yang hanya bereaksi kalau URL
mirip endpoint usage), kini tiap slot juga dibungkus `fetch`/`XHR`-nya:
respons yang mengandung `subscription.usage` — termasuk payload RSC /
server action yang URL-nya tidak cocok pola endpoint — dipetakan dengan
`mapSubscriptionUsage()` (adaptasi `mapMuseSub`) ke
`window.__haeQuotaDetail` + cache localStorage, lalu dibaca probe 5-detik
dan masuk pipeline yang SAMA (`applyWebQuota` -> `pushState`). Tes unit
kuota 32 -> 38 (6 tes baru: map/find/wrapper/getAccountWorkStatus);
VM status 12/12 (wrapper tangkap 86% dari fetch halaman). Pengecualian:
wrapper mengizinkan http loopback (fixture VM) selain https.

**Ekstraksi balasan: atribut `data-message-author-role` (muse-switcher
site-adapters).** `roleOf()` di snapshot kini mengecek atribut kanonik
React itu dulu sebelum heuristik class/data-testid, dan selector
`[data-message-author-role]` ditambahkan ke daftar blok pesan. Tes VM
balasan 10 -> 13 (3 cek baru: blok ber-role assistant, pickReply
kembalikan balasan dari halaman yang pesannya hanya ditandai atribut).

**Kuota realtime dengan Dashboard & Monitor (tambahan Hafiz, 12 Des 23:22 WIB).**
Angka kuota yang di-intercept (subscription.usage) kini tampil realtime di
Dashboard & Monitor, bukan cuma sidebar/chat bar — saat kuota berubah
(dipakai, reset, topup), dashboard ikut update langsung tanpa refresh
manual. Implementasi: (1) interceptor jaringan per slot
(`installQuotaUsageInterceptor` di main.js, dipasang di `createView`):
`session.webRequest.onCompleted` menangkap respons xhr/fetch yang URL-nya
mirip endpoint usage/subscription (`looksLikeUsageApiUrl` baru di
quota-logic.js — `/api/subscription/usage`, `/api/usage`, `/billing/...`,
`/quota/...`; endpoint chat/completion/message & navigasi dokumen
sengaja TIDAK memicu); (2) pemicu itu membaca JSON usage dari halaman
yang sama (fetch same-origin, sesi login ikut, tanpa debugger/banner),
parse dengan `parseUsageJson` baru (bentuk `subscription.usage`
{percentUsed}, used/limit, jendela 5-jam & mingguan terpisah, reset ISO
-> "Reset 14 Des"), fallback ke scrape halaman Usage kalau JSON tidak
memberi angka; (3) hasilnya masuk pipeline yang SAMA (`applyWebQuota` ->
`saveStore` -> `pushState`) sehingga sidebar, chat bar, dashboard &
monitor berubah serentak — renderer memang me-render ulang dashboard di
setiap state push (`onState` -> `render()` -> `renderDashboard()`), jadi
tidak ada perubahan renderer; (4) debounce 15 dtk per akun
(`shouldRefreshQuotaOnUsageActivity`) supaya polling SPA tidak membanjiri
scrape; (5) timer 60 dtk selama dashboard terbuka (cek ulang akun '?' /
basi); (6) sehabis balasan web Chat Utama selesai, kuota disegarkan
(throttle 60 dtk) supaya pemakaian dari balasan itu langsung kelihatan.
Dites di VM: unit kuota 26 -> 32 (6 tes baru); main-process 11/11
(86% -> 92% -> reset 10% mengalir ke state tanpa refresh manual, chat/
main_frame tidak memicu, debounce terbukti); VM Electron 17/17
(webRequest asli menangkap traffic usage, fetch JSON 86 -> 92, kartu
Dashboard & baris Monitor berubah via state push, NOL panggilan refresh
manual).

**Akar SEBENARNYA bug kuota "tetap '?'" live (ditemukan saat menguji
realtime di atas — 2 bug di v0.4.3-dev yang lolos dari tes sebelumnya):**
(A) `maybeRefreshWebQuotaViaUsagePage` TIDAK PERNAH menerapkan hasil
scrape hidden-view: `refreshWebQuotaViaUsagePage` saat sukses mengembalikan
`{ ...polled.parsed, ... }` (pct di top-level) sementara pemanggil membaca
`via.parsed` (undefined) — jadi angka 86% ketemu di halaman Usage
(diagnosa membuktikannya) tapi tidak pernah masuk `account.quota`. Inilah
kenapa kuota tetap "tidak terbaca" meski semua lapis v0.4.3 di atas sudah
ada. Fix: return sukses kini `{ parsed, url, attempts, diag }` konsisten
dengan `empty`/jalur gagal. (B) `refreshOneWebQuota` (tombol "Segarkan" /
"Cek ulang") dilewati TOTAL kalau pct sudah pernah terbaca sekali — kuota
beku di angka lama walau sudah dipakai/reset/topup. Fix: refresh manual
selalu baca ulang halaman Usage (force). Tes regresi di
test-quota-realtime-main.js (refresh manual 10% -> 55%).

**Bug checkbox 1 akun (laporan Hafiz 23:10 WIB) — DIVERIFIKASI, bukan
bug di jalur kirim.** Tes repro 3 lapis lolos semua di VM: main-process
12/12 (handler `chatutama:send` bikin tepat 1 slot untuk 1 target),
renderer VM 14/14 (uncheck Ceo -> kirim -> tepat 1 slot Axiom tampil),
aplikasi asli 7/7 + API mock 3/3 + fresh-state 5/5. Yang sempat bikin
tes live kelihatan gagal (2/7) adalah kontaminasi harness, BUKAN aplikasi:
port CDP tetap (9223/9224/9225) bikin run baru nyangkut ke Electron yatim
dari run lama (akun dobel, turn menumpuk). Fix harness: port CDP acak per
run + `kill()` kini membunuh juga cucu Electron via user-data-dir unik.
Setelah itu semua tes live 15/15 lolos bersih.

**Sidebar + companion pixel: adopsi logo/kuota/feed (muse-switcher MIT,
Stacking Apache-2.0, Prism GPL-3.0).** (A1) Tile sidebar kini pakai logo
provider resmi (`TL.detectProviderLogo`, fallback bolt/monogram kalau tak
dikenal) — bukan monogram 2 huruf; foto avatar tetap prioritas. (A2) Mini
bar kuota 3px per baris akun (dari `getQuotaInfo`, sembunyi kalau kuota
tak terbaca). (A3) Tombol "⚡ Kuota Terbanyak" di sidebar: pindah ke akun
sisa kuota terbanyak (mingguan, fallback 5-jam; lewati akun perlu login;
kalau semua tak dikenal → toast minta Segarkan Kuota). (A4) Drag reorder
dengan garis sisip berbasis setengah baris (`drag-over-top/bottom`) +
drop sisip sebelum/sesudah sesuai posisi. (A5) Companion: 3 entri codex
yang terkunci `soon` dibuka — klik kanan = donat, Alt+klik = kopi
(`doFeed`, pola Prism `feedActor`), `files_changed` tercatat saat slot
Chat Utama selesai dengan file terlampir, selebrasi level-up lompat +
hati (pola Prism `celebrateDone`); catatan codex di Pengaturan diperbarui.
Tes: `scripts/test-sidebar-vm.js` baru 19/19 (logo tile, bar, Best Quota,
garis sisip/drop); `scripts/test-companion-vm.js` 48 -> 54 (6 cek feed/
files_changed/level-up); regresi VM 80 -> 85 (B4/B5/U3/U4/U5).

Tambahan hardening (target-selection): satu-satunya celah hilang yang
terbukti di jalur slot adalah `onChatUtamaSlot` di `renderer/app.js` —
update slot yang datang sebelum state turn-nya dibuang diam-diam
(`return`), jadi slot tidak pernah muncul. Fix: kalau turn/slot tidak
ketemu di state lokal, tarik state segar sekali via `getState()` lalu
render ulang (guard Set anti-banjir). Tes regresi baru di
`test-cu-targets-vm.js` (tes 5: slot-before-state) — gagal 2/2 tanpa fix,
lolos dengan fix; total VM 16/16. Jalur Web full-path lawan mock muse.ai
(HTTPS lokal + proxy CONNECT, `test-cu-targets-live-web.js`) juga lolos
4/4: 1 target -> 1 slot + balasan terbaca, 2 target -> 2 slot + 2 balasan.

Perbaikan bug 3 laporan Hafiz atas v0.4.2 (screenshot 23:12 WIB): setelah
klik "Bersihkan riwayat", slot Ceo menampilkan lagi dump riwayat ("23.09
Track companion pixel stacking ... 22.46 Cek logo ...") sebagai balasan.
Akar masalah: "Bersihkan riwayat" cuma mengosongkan transcript lokal +
membatalkan slot yang jalan — baseline diambil fresh tiap kirim, jadi bukan
baseline yang "rusak", melainkan baseline snapshot yang KOSONG (view dingin
/ cold load SPA lambat setelah clear, atau loaded=false). Dengan baseline
kosong, pickReply buta: gema role 'user' lama dikira gema baru
(echoIsNew vacuously true + !baseBlocks.length), lalu semua blok sesudah
gema lama diambil dengan trustPosition:true sehingga filter dump
isHistoryDump di-bypass — dump statis itu langsung "stabil" 1,6–2,4 detik
dan polling berhenti sebelum balasan asli render. Perbaikan: (1) kalau
baseline kosong, Jalur A/A2 hanya percaya gema yang TEKSNYA cocok dengan
pesan yang dikirim (isEchoTextMatch baru), trustPosition dimatikan sehingga
filter dump tetap jalan di semua jalur, dan Jalur B dilewati total tanpa
jangkar gema berteks cocok — sampai gema baru terkonfirmasi, pickReply
mengembalikan null dan polling terus menunggu (slot mulai dari kosong);
(2) main.js me-retry snapshot baseline sampai ada blok (maks 4x, jeda
800 mdtk) supaya cold load tidak meninggalkan baseline kosong. Tes baru
16a–16g di test-reply.js (baseline null/kosong + gema belum render = null;
baseline null + gema baru = balasan ketemu; balasan dump-shaped = null;
alur kirim -> clear -> kirim lagi = balasan baru). Sisa corner yang
diketahui: kirim ulang pesan yang IDENTIK persis + baseline kosong + gema
baru belum render — gema lama yang teksnya identik tak terbedakan dari
satu snapshot (dump-nya sendiri kini tetap tersaring; hanya balasan lama
yang pendek yang bisa lolos); di praktiknya ditutup retry baseline main.js.
Dites di VM: 44/44 tes reply lolos (37 lama + 7 baru).

Perbaikan bug 1 laporan Hafiz atas v0.4.2 (screenshot 22:55 WIB): kuota
WEB tetap "Kuota tidak terbaca di halaman ini" di sidebar meski halaman
Usage di aplikasi Muse sendiri menampilkan "Paket gratis 86% digunakan,
reset 14 Des". Dites di VM (Electron Linux + Xvfb): 157/157 lolos
(unit 116 + VM 41) + probe logo lolos.

**Akar masalah (4 lapis, semuanya diperbaiki):**
1. **Jalur hidden-view tidak pernah jalan otomatis.** `refreshWebQuotaViaUsagePage`
   (v0.4.2) cuma bisa dipicu klik manual "Segarkan" di dashboard / popover
   kuota. Alur normal Hafiz (buka app → lihat sidebar) tidak pernah
   memicunya; yang jalan otomatis cuma `refreshWebMeta` di halaman *chat* —
   di sana memang tidak ada angka kuota. Kini dipicu otomatis tiap slot
   selesai load DAN tiap buka dashboard (throttle 60 dtk/akun, anti-duplikat).
2. **Rute `/settings/usage` belum tentu ada.** Menurut dokumentasi Muse,
   Usage adalah seksi di dalam Settings → General, bukan rute mandiri —
   SPA bisa saja me-render `/settings` tanpa seksi Usage. Kini tiap URL
   kandidat di-*poll* ~12 dtk dan sekali klik tab "Penggunaan"/"Usage"
   (didahulukan atas "General"/"Umum") kalau angka belum tampil.
3. **Tunggu 1,5 dtk sekali-scrape kalah lawan SPA.** Angka Usage live baru
   muncul setelah render/fetch API; fixture VM statis tidak menangkap ini.
   Kini polling tiap 1 dtk sampai angka muncul (maks ~12 dtk/URL).
4. **Kegagalan ditelan diam-diam** (`catch (_) {}` → `null`). Kini setiap
   kegagalan direkam ke `account.quotaDiag` (URL dicoba, URL akhir setelah
   redirect, panjang teks, 500 karakter pertama, galat) + log console,
   dan ditampilkan sebagai baris "Diagnosa: …" di kartu dashboard & popover
   kuota. Bonus dari penelusuran: `await loadURL()` + `waitForLoad()`
   berurutan bisa kehilangan event `did-finish-load` dan menggantung 30 dtk
   per URL (terbukti di VM: 10 dtk) — `waitForLoad` sesudah `loadURL`
   dihapus dari jalur kuota; `quotaNote` & token tambahan yang selama ini
   hilang tiap restart kini dipertahankan di store.
5. **Slot yang sedang DI halaman Usage** kini di-scrape langsung (polling)
   tanpa hidden view.

- Parser: varian Inggris "Free plan 86% used / Weekly limit resets on
  Dec 16 / Additional tokens 0% used (1B tokens left)" kini terbaca.
- **Bar abu-abu kosong di atas kartu profil (laporan Hafiz, screenshot 23:09 WIB): BUKAN spacer/divider — tidak ada elemen apa pun antara `#account-list` dan `#profile-card` di `index.html`.** Yang kelihatan seperti bar kosong adalah baris akun ASLI yang terpotong setengah oleh tepi bawah kontainer scroll `#account-list` (`flex:1`, tinggi ikut jendela) — diukur di VM: celah list→profil cuma 10px margin transparan, yang terpotong adalah baris akun ke-4. Barisnya penting (akun beneran), jadi TIDAK dihapus; ujung bawah `.account-list` di-fade ~36px (`mask-image` gradien, panjang-tetap) supaya baris terpotong larut ke background sidebar, bukan berakhir di garis keras yang terbaca sebagai bar abu-abu. Tes regresi baru di `test-ui-vm.js` (2 cek); total suite jadi 159/159.
- Tes baru: unit kuota 21 → 26 (EN, fallback kandidat, diagnosa halaman
  kosong, deteksi URL Usage/login, polling SPA); VM kuota 5 → 13 (SPA
  render tertunda 2,5 dtk, klik tab Penggunaan, scrape slot-di-Usage,
  diagnosa halaman tanpa kuota/kosong).
- **Sisa verifikasi live wajib di Mac Hafiz** (muse.ai asli tidak bisa
  dimuat dari VM): buka app → sidebar kedua akun WEB harus tampil 86% +
  reset 14 Des tanpa klik apa pun; kalau masih '?', baris Diagnosa di
  dashboard akan menunjukkan apa yang dilihat scraper.

**Logo provider resmi HD (bukan logo geometris).**

Logo provider geometris buatan sendiri DIHAPUS TOTAL, diganti logo merek resmi HD (Hafiz, screenshot 23:04 WIB: "apaan banget kek gitu jelek", "kasih logo resminya kek yang hd jir"). Strip kini 8 logo resmi (dulu 9, "API Sendiri" dihapus karena tidak ada mereknya). Dites di VM (Electron Linux + Xvfb): 157/157 lolos (unit 116 + VM 41) + probe logo lolos. Sisa verifikasi live wajib di Mac Hafiz (logo tampil tajam di layar Retina).

- **Muse**: ikon "M" resmi dari muse.ai (Wikimedia Commons File:Muse_icon.svg, sumber muse.ai, Meta Platforms; gradien biru resmi #0082FB–#0064E0–#0040DC).
- **Claude, Gemini, GPT/OpenAI, DeepSeek, Qwen, Ollama, Kimi**: path resmi Simple Icons (simple-icons.org, CC0) + warna hex resmi tiap merek; inline SVG (vektor = tajam di 44px).
- **"API Sendiri" dihapus**: provider/model tanpa logo resmi tidak menampilkan logo sama sekali (`detectProviderLogo` -> null, pill logo disembunyikan app.js) — tidak ada lagi logo geometris palsu.
- **Logo hitam terlihat di tema gelap**: GPT/Ollama/Kimi (monokrom #000000 resmi) di-override putih #f2f2f2 lewat CSS di tema gelap, tetap hitam di tema terang (dibuktikan probe VM).
- **Logo resmi tidak diputar idle** (pedoman merek): keyframe putar-idle & kedip-kode lama dihapus; animasi tinggal pulse saat bekerja + spin saat ganti model.
- **Pixel companion "Musi" TIDAK kena** (task terpisah, sprite orisinal jalan terus): hanya warna aksen fallback-nya disamakan ke hex resmi + sprite hitam diganti abu terang di tema gelap supaya tetap kelihatan.
- Tes diperketat: asersi path merek panjang, warna hex resmi, grep penanda logo geometris lama di theme-logic.js, strip 8 item, `.on` kosong saat provider tanpa logo, override tema gelap, probe VM cek fill gelap/terang per logo.

## v0.4.2-hotfix — 12 Des 2026 (bug 2, belum di-build — TIDAK ada ZIP baru)

Slot Ceo menampilkan dump riwayat/summary panjang sebagai "balasan" di Chat
Utama (screenshot 22:55 WIB), sementara Axiom menampilkan balasan asli yang
pendek. Akar: percakapan Ceo berisi pesan summary kerja Muse #1 yang panjang
("Muse sedang bekerja 16 tugas terjadwal ... 22.45 ..."), dan dump itu bocor
lewat 4 celah — (a) dikira gema karena memuat marker `[Chat Utama HaeMuse]`
+ sapaan user, lalu ekornya diambil sebagai balasan; (b) jalur B menganggapnya
"baru" karena tidak ada di baseline (jendela 30 blok bergeser / baru ter-render);
(c) jalur B mengabaikan posisi — blok SEBELUM gema ikut dihitung balasan;
(d) jalur C menemukan jarum pesan di tengah dump di ekor `<main>`. Penguat:
dump itu konten statis, jadi langsung "stabil" 1,6–2,4 detik dan polling
berhenti sebelum balasan asli datang. Fix di `reply-logic.js`: detektor dump
riwayat `isHistoryDump` (panjang + stempel jam + penanda jadwal + marker
ganda), gema tidak pernah berupa dump, jarum harus dekat awal blok, jalur B
hanya melihat blok SETELAH gema, kandidat dump dibuang di jalur B/C/D
(jalur A tetap percaya posisi setelah gema terkonfirmasi, supaya balasan asli
yang panjang tetap tampil). Tes: `test-reply.js` 37/37 (7 tes regresi baru
15a–15g, termasuk dump-only → null). `decideCompletion` sengaja tidak diubah
(aturan stabil 2,4 detik yang menghentikan polling adalah penahan gantung 90
detik dari v0.3.1). Sisa verifikasi live wajib di Mac Hafiz (slot web asli).

## v0.4.2 — 12 Des 2026 (di-build, ZIP di `~/workspace/your_files/HaeMuse-v0.4.2.zip`)

Perbaikan semua bug laporan Hafiz atas v0.4.1 (screenshot 22:15–22:22 WIB).
Dites di VM (Electron Linux + Xvfb): 128/128 lolos (unit 104 + VM 24).
Sisa verifikasi live wajib di Mac Hafiz (slot web asli).

**Koreksi tes penuh 22:38 WIB (cross-check 2x, Hafiz: "tes semua, jangan sampai ada yang kelewat"):**
semua area dites ulang 2x — Chat Utama 101/101, kuota 21/21, tema 18/18,
broadcast/backup/monitor lolos, app.asar ZIP 0.4.2 identik dengan source
(md5 semua file sama, Info.plist 0.4.2). Ditemukan 1 bug tes: regex
`test-theme.js` match override `.prism-pill .plogo` 36px duluan, bukan base
44px — aplikasi benar, tesnya yang diperbaiki (jangkar `^` per baris).
1 kosmetik: label "Bawaan" di overlay preview kartu tema menumpuk —
dipindah ke baris nama kartu (`.theme-card-tag`). Setelah perbaikan:
**128/128 lolos 2x** (unit 104 + VM 24), `node --check` semua lolos.
Catatan: klaim "128/128" di changelog ini sempat tidak akurat sebelum
perbaikan regex tes (saat itu 127/128) — kini akurat.

- **Kuota terbaca dari halaman Usage**: scraper kini membuka halaman
  Penggunaan (`muse.ai/settings/usage`, `claude.ai/settings/usage`) lewat
  hidden view di partisi sesi yang sama (login ikut), dan parser mengenal
  bahasa Indonesia ("Paket gratis 86% digunakan", reset "diatur ulang pada
  14 Des", "sisa 50 M token"). Dulu scraper cuma baca halaman chat yang
  tidak memuat % kuota sama sekali.
- **Chat Utama terbaca lagi di live**: akar kegagalan 90 detik ternyata
  pemilihan root, bukan filter visible — `findComposer` masih pakai
  `offsetParent` (gagal untuk komposer fixed), lalu `<form>` membuang semua
  blok. Kini root dicari lewat kontainer teks terpadat, `form` tidak pernah
  jadi alasan buang, mode longgar mem-bypass pengecualian, dan ada ekor
  darurat dari body. Diverifikasi VM pada fixture kasus terburuk.
- **"TERKUNCI" jadi "Model Web"**: label itu by design (model Akun Web ikut
  login browser), bukan penyebab balasan tidak terbaca — kini tidak
  menakutkan lagi.
- **Bar prompt simetris**: pill model & pill Kuota sama-sama 48px.
- **Strip 9 logo tampil & bisa digeser**: dulu cuma 1 logo (logo akun
  aktif); kini kesembilan logo (Muse, Claude, Gemini, GPT, API, DeepSeek,
  Qwen, Ollama, Kimi) tampil di strip yang bisa diseret; drag tidak lagi
  ditimpa timer tiap detik.
- **Avatar sidebar tidak tenggelam**: dot online kini utuh di luar rim foto
  (dulu terpotong `overflow:hidden` wadah foto).

## v0.4.1 — 12 Des 2026

Perbaikan semua bug laporan Hafiz atas v0.4.0 + bug konteks bocor (21:34 WIB).
Tema & ikon dikerjakan sesi agy 5; kuota, logo, status sidebar, dan konteks
bocor diperbaiki sendiri dengan loop tes langsung di VM (Electron Linux +
Xvfb + CDP + mock API lokal). Laporan VM: `v4-design/VM-TEST-v0.4.1.md`.

- **Tema bisa diganti & persisten (Bug 1)**: klik kartu tema langsung
  menerapkan + menyimpan persisten (dulu cuma pratinjau lalu balik ke Neo
  Brutal saat modal ditutup); fallback anti-blank kalau engine/wallpaper
  error + banner error jelas; status Tema ON/OFF jelas, pemilih disabled
  saat OFF. Diverifikasi VM: Sakura teraplikasi, tutup modal & restart
  tetap Sakura.
- **Ikon dashboard & monitor kontras di semua tema (Bug 3)**: token ikon
  WCAG (`--icon-color` ≥ 7:1, aksen ≥ 4.5:1) untuk 25 tema × terang/gelap,
  22 SVG `currentColor` gantikan emoji hardcode.
- **Konteks Chat Utama tidak bocor lagi**: prompt slot web kini hanya
  prefix + pesan saat ini (dulu ditempel blok "Konteks singkat sebelumnya:
  ... Pesan sekarang: ..." yang tampil sebagai isi pesan di aplikasi Muse
  — slot web tidak punya system prompt tersembunyi). Konteks thread penuh
  tetap hanya lewat Akun API (`messages` ber-role). Tes regresi baru.
- **Kuota web terdeteksi (Bug 2)**: refresh kini membangunkan slot dulu
  (dulu slot hibernasi diam-diam tidak di-refresh); scraper ikut membaca
  popover Usage/menu/dialog, bukan cuma body chat; kalau tetap tidak
  terbaca, dashboard menampilkan alasan jujur (`quotaNote`) + toast jujur,
  bukan '?' bisu. Tes kuota 20/20. Catatan: % live tetap perlu tes di Mac
  (slot login asli; di VM muse.ai tidak termuat).
- **Logo bar prompt besar & bisa diseret (Bug 4)**: `.plogo` 22px → 44px
  (SVG 30px); 9 logo (baru DeepSeek, Qwen, Ollama, Kimi); logo bisa
  diseret horizontal di bar, posisi tersimpan persisten; terangkat saat
  hover/diseret; animasi pakai keyframes yang sudah ada.
- **Status "sedang bekerja" di sidebar (Bug 5)**: Chat Utama kini menandai
  akun bekerja selama slot jalan (API + Web) — sidebar menampilkan
  "· sedang bekerja…" + titik berdenyut, companion "lagi bekerja…", logo
  mode working. Dulu sidebar tetap diam saat akun bekerja.
- **Tes API di VM**: mock OpenAI lokal — streaming, biaya $/token,
  estimasi pra-kirim, dan @mention file (isi file sampai ke API, `seen`
  "+ 1 file") semuanya terverifikasi langsung di aplikasi.
- Total tes: 101/101 lolos (reply 30, API 35, kuota 20, tema 16).
  `node --check` semua file JS lolos.

## v0.4.0 — 12 Des 2026

Update besar: Chat Utama bebas bug, multi-provider, dashboard kuota, chat bar ala Obsidian Prism, Custom Theme Studio, 25 tema, 6 fitur Orca.

- **Chat Utama bebas bug daftar sesi**: ekstraksi balasan dibatasi ke kontainer percakapan; sidebar/nav/daftar sesi dikecualikan; batas 20.000 karakter + deteksi pola daftar sesi. Echo filtering, 3 jalur deteksi, streaming partial, batas keras 90 dtk. Tes: `scripts/test-reply.js` 25/25.
- **Multi-provider Akun Web / Akun API**: Akun API OpenAI-compatible (base URL + key + model) di sidebar bareng akun web; streaming, biaya $ + token, estimasi pra-kirim; Claude Web + Gemini Web (status saja); ChatGPT Web skip. Tag WEB/API, drag reorder sidebar. Key di Keychain (safeStorage), backup terenkripsi scrypt + AES-256-GCM. Folder proyek + @mention file (API saja, maks 200 KB, tolak `.env`/`.key`/biner/traversal). Chat Utama lintas provider: slot terkunci urutan @mention, Stop/Coba lagi per slot, checklist jujur + timer (web), `seen: ...`, kuota known/stale/`?`. Tes: `scripts/test-api.js` 34/34.
- **Dashboard kuota + monitor + Auto Approve + chat bar + Orca**: dashboard kuota (5-jam/mingguan/reset/basi), monitor + grafik 7 hari + heatmap, status bekerja/diam, Edit/Reset. Auto Approve berkategori; bayar/hapus/password/OTP selalu manual. Chat bar: model picker, quota popup + Overview, context chips, reasoning slider (API saja), pixel companion original "Musi", Follow Model + Motion Level. Orca 6: hibernation jujur, Bots persona + "butuh kamu", hot-swap, automasi terlihat. Tes: `scripts/test-quota.js` 19/19.
- **25 tema + Custom Theme Studio + animasi**: 6 tema bawaan + 19 tema ASCII (palet dari nilai asli repo `erlttt0/antigravity-ascii-wallpapers`, diadaptasi — bukan dari 0). Custom Theme Studio (bubble/composer/avatar per tema), upload live wallpaper sendiri (maks 60 MB), toggle ON/OFF tema. 10 animasi ambient di sisi + 6 tepi chat bar (Es Beku/frost, Api, Petir, Embun, Neon, Gelombang) + 5 logo provider beranimasi; budget 130 + 40 partikel, 30 fps, veil 80–88%, pause + reduced-motion. Tes: `scripts/test-theme.js` 9/9.
- Total tes: 87/87 lolos. `node --check` semua file JS lolos. 0 pemakaian `localStorage`.
- **Yang skip (keputusan Hafiz):** Muse Talk server relay, ChatGPT Web, Turbo toggle, preset anime bawaan, suara task selesai, tema Miku, 10 tema tambahan eksplorasi, 8 tema pihak ketiga.

## v0.4.0-dev — 12 Des 2026 (kode saja, BELUM build/rilis)

- **8 tema pihak ketiga DIBATALKAN 12 Des 2026** atas perintah Hafiz (sudah
  dihapus dari kode; katalog PDF-nya disimpan sebagai arsip). Gantinya:
  tema gaya wallpaper ASCII animasi ala TikTok @hneoz (rancangan PDF).
  di Pengaturan (total 14 tema). Palet dari koleksi open-source (hanya nilai
  warna + nama; lisensi di README). Ikon memakai ulang set withicons yang
  ada (pemetaan `ICON_STYLE` di `app.js`). Gruvbox dapat border 2px +
  bayangan keras khas retro. Verifikasi: `node --check` semua JS lolos,
  smoke test Chromium headless — 14 kartu tema tampil, 8 tema baru
  menerapkan token dengan benar di mode terang & gelap, tanpa page error.
  Katalog: `your_files/HaeMuse-Tema-Pihak-Ketiga.pdf`.
- **DIBUANG 12 Des 2026 (keputusan Hafiz):** 10 tema tambahan eksplorasi
  (Sakura Shoujo, Susu Stroberi, Neon Akihabara, Lo-fi Kamarku, Hologram
  Pelangi, Clay Gemoy 3D, Aurora Utara, Y2K Krom, Pixel Arcade, Kertas
  Coretan) — dinilai jelek/mirip-mirip; dan tema Miku — dinilai jelek.
  File eksplorasinya tetap ada di `v4-design/` + PDF di `your_files/`
  sebagai arsip, tidak masuk aplikasi.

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
