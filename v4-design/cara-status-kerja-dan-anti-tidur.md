# Cara Deteksi Muse Lagi Kerja + Anti-Tidur Slot — Riset Repo Multi-Muse

Tanggal: 12 Des 2026 (untuk HaeMuse v0.4.3). Sumber dibaca langsung dari kode repo (bukan copas buta).

## 1. Cara ketahuan Muse lagi kerja (working/typing)

### muse-switcher — lucaisgrowing/muse-switcher (MIT)
Model status per akun: `botState: "idle" | "working" | "needs_auth"` (`src/shared/types.ts:82`).
Ditampilkan di sidebar sebagai badge "工作中" + dot berdenyut + typing-dots, dan notifikasi desktop saat `working → idle` padahal akun di background (`macos/Sources/AppController.swift:1861-1889`).

**Deteksi = 3 sinyal digabung** (probe ringan `lightBotStatusProbeJs`, `MuseScripts.swift:1009`, <1 ms, dijalankan tiap **5 detik ke SEMUA warm view yang ready**, `probeBackgroundBotStatus` + `probeTimer` 5 detik):

1. **Tombol Stop di DOM** (sinyal utama):
   - Selector: `button[aria-label*="Stop" i], button[aria-label*="停止"], button[data-testid*="stop" i]` — harus terlihat (`display/visibility`), tidak disabled, tidak di dalam `nav/aside/header`, tidak menumpuk tombol Send.
   - Fallback: tombol apa pun yang teks persisnya `Stop / Stop generating / 停止 / 停止生成`.
   - Di adapter (`src/shared/site-adapters.ts`): `stopButtonSelectors` per provider + `assistantMessageSelectors: [data-message-author-role="assistant"]`.
2. **Jaringan**: wrapper `fetch`/`XHR` di slot — `netGenerating` = request chat API sedang berjalan.
3. **Kata status sementara di teks halaman** (`transientStatusWords` di adapter Muse): `正在生成 / 生成中 / 努力思考中 / 工作中 / 正在回复 / 正在检索 / 正在搜索 / Thinking / Working / Searching / Researching / Replying / Retrieving / Loading` — plus regex `busyRe` yang menghitung kemunculan kata sibuk di `document.body.innerText` vs baseline.
4. **Spinner**: SVG `rect` kecil (6–20 px, bujur sangkar) di composer bar = indikator loading.
5. **`needs_auth`**: `window.__museHasPendingApproval()` / `__museFindAuthPrompt()`.

**Job-level** (saat Chat Utama kirim): state machine `queued → sending → streaming`; dianggap masih kerja kalau ada mutasi DOM <1200–2500 ms terakhir (`recentDomMut`) atau teks terakhir belum stabil (`stableMs` 1,4–9 detik tergantung panjang teks).

### multi-agent-account-manager — ldjx7/multi-agent-account-manager (Apache-2.0)
Sama: status pesan `queued / sending / streaming` → badge "回复中 / 输入中…" (`src/main.ts:8845, 9752, 11411`). Tidak ada probe DOM se-detail muse-switcher; mengandalkan status job internal.

### muse2api — czg86389-hub/muse2api (MIT)
Pool worker punya `status: 'busy'` (`web/js/pool.js:323`) — tapi itu status job internal, bukan deteksi DOM.

### Kenapa HaeMuse sekarang tidak muncul apa-apa
- `cuSending`/`slotSending` di `main.js` (baris 112–113, 1248–1253, 1581–1655) **hanya diset saat HaeMuse sendiri yang kirim** lewat Chat Utama, dan dihapus saat polling selesai. Tidak ada deteksi pasif: kalau Muse bekerja dari slot lain / user mengetik langsung di slot / polling kelewat, sidebar diam saja.
- `scrapeWebMetaScript` di `main.js` (~baris 580) **sudah menghitung `generating`** lewat tombol Stop — tapi hanya dipanggil saat refresh manual, bukan dipolling berkala.

### Rekomendasi implementasi (v0.4.3)
1. Adopsi probe ringan muse-switcher (MIT): injeksi `lightBotStatusProbeJs` ke tiap slot web, jalankan tiap **5 detik ke semua view yang sudah load** (bukan cuma akun aktif), hasilnya jadi `botState` per akun di state → sidebar + dashboard.
2. Sinyal: tombol Stop (selector di atas) + kata status sementara + `__museIsWorking()` bila ada + status job internal yang sudah ada.
3. Notifikasi saat `working → idle` di akun background ("Muse Ceo selesai membalas").
4. Jangan hapus `cuSending` — jadikan itu satu sinyal tambahan, bukan satu-satunya.

## 2. Slot Muse lain gampang tidur / nonaktif

### Penyebab di HaeMuse sekarang (dibaca dari `~/workspace/haemuse/main.js`)
1. **`unloadView()` MENGHANCURKAN view** (baris ~500): `removeChildView` + `webContents.close()`. Akun yang di-unload harus load ulang penuh + rehidrasi login saat dipakai lagi.
2. **`maybeResleep()` (baris 534) dipanggil habis tiap kirim background** (baris 1256, 1789): kalau view belum ada sebelum kirim (`!wasLoaded`) dan akun bukan akun aktif, view langsung di-unload. Dan `store.settings.autoResleep` **default `true`** (baris 219).
3. **`layoutViews()` (baris ~315)**: view non-aktif di-`setVisible(false)` — kecuali yang ada di `renderingIds` (tetap render di luar layar, `x: -10000`).
4. Jadi pool efektif HaeMuse = **1 view** (akun aktif saja). Akun lain praktis selalu tidur. Ini persis keluhan Hafiz: "ditinggal bentar langsung nonaktif, harus dibangunkan dulu".
5. Catatan: `setBackgroundThrottling(false)` **SUDAH** dipanggil di slot view (baris 371) dan quota view (baris 2555) — jadi tidur ini BUKAN karena throttle timer Electron, melainkan karena view-nya memang dihancurkan/disembunyikan oleh HaeMuse sendiri.

### Cara repo lain menangani ini
**muse-switcher (MIT) — warm pool, bukan destroy:**
- Pool **maks 8 view** (`MAX_WARM_VIEWS = 8`), batas per-proxy `sameProxyWarmLimit` (setting, default 2). View background **tetap hidup di pool**, tidak pernah di-destroy saat idle.
- Hibernate eksplisit HANYA kalau: `pauseBackgroundConnections` ON + sudah idle 1,5–2,5 detik + **BUKAN** sedang working (`accountBotStates != "working"`) + bukan member group chat yang sibuk + bukan relay aktif + bukan sedang sync (`scheduleBackgroundHibernate`, `AppController.swift:1168-1190`). Hibernate-nya pun cuma memanggil `__museSetBgSuspended(true)` di halaman (pause koneksi background), renderer tetap hidup.
- **Trik anti-throttle WebKit**: view background yang sedang kerja / baru paint **tetap `isHidden = false` di belakang UI** — komentar kode: *"so macOS WebKit does not throttle JS timers / React DOM / getBoundingClientRect()!"*. Baru disembunyikan kalau sudah painted + idle, dan langsung muncul lagi saat di-switch.
- **rAF watchdog** (`MuseScripts.swift:49`): `requestAnimationFrame` di-override — balapan dengan timer 64 ms, jadi view yang occluded/hidden tidak pernah stall. Saat `document.visibilityState === 'hidden'`, rAF diganti `setTimeout(..., 32)`.
- Saat kembali ke foreground: `foregroundResumeReflowJs` — paksa reflow + dispatch `visibilitychange`/`focus`/`resize`.
- **Health check**: foreground view yang `about:blank`/kosong setelah 4,5 detik di-reload otomatis (`verifyForegroundHealth`).

**multi-agent-account-manager (Apache-2.0) — sama, versi Tauri:**
- `maxWarmDesktopViews` setting 2–24, default **10**; `BACKGROUND_RAF_INIT_JS` (`session_manager.rs:302`) = rAF watchdog yang sama (fallback `setTimeout 32 ms` saat hidden); hover prewarm (view mulai dipanaskan saat kursor hover akun, sebelum diklik).

**muse2grid (wispeldev/muse2grid, dari README):** keep-alive acak 25–30 menit + rotasi cooldown — pendekatan polling, bukan warm pool. Kurang relevan: sesi muse.ai berbasis cookie di partisi `persist:` — selama view hidup, login tetap hidup, tidak butuh ping.

### Rekomendasi implementasi (v0.4.3)
1. **Warm pool (prioritas 1)**: jangan `unloadView()` habis kirim. Simpan view di pool (maks 4–8, jadikan setting `maxWarmViews`, default 4). Evict hanya secara LRU saat pool penuh, atau saat user hibernate manual.
2. **`autoResleep` default jadi `false`**, atau hanya resleep setelah idle lama (mis. 15 menit) — dan **tidak pernah** saat `botState == "working"` atau ada job Chat Utama berjalan.
3. **View background yang sedang kerja tetap `setVisible(true)` di luar layar** (`x: -10000`, pola `renderingIds` yang sudah ada) — jangan `setVisible(false)` saat akun sedang bekerja.
4. **rAF watchdog**: injeksi override `requestAnimationFrame` (fallback `setTimeout` 32–64 ms) ke tiap slot, seperti muse-switcher/ldjx — murah dan mencegah React/DOM stall di view tersembunyi.
5. **Resume reflow**: saat switch ke akun, dispatch `visibilitychange`/`focus`/`resize` + paksa reflow (`document.documentElement.offsetHeight`) — cegah composer/komposer stuck collapse.
6. **Health check**: view foreground yang blank/kosong setelah beberapa detik → reload otomatis.
7. **Hover prewarm** (opsional): mulai load view saat kursor hover nama akun di sidebar.

## Lisensi
- muse-switcher: MIT — boleh adopsi dengan atribusi.
- multi-agent-account-manager: Apache-2.0 — boleh adopsi dengan atribusi.
- muse2api: MIT.
- Semua rekomendasi di atas berupa penulisan ulang mengikuti pola mereka, bukan copas mentah.
