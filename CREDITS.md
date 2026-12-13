# HaeMuse — Kredit & Atribusi

HaeMuse dibuat oleh Muhafiz Khairi. Beberapa fiturnya mengadopsi **pola**
dari proyek open-source lain — logikanya ditulis ulang mengikuti gaya kode
HaeMuse (bukan copas mentah file mereka), kecuali dinyatakan lain. Field
JSON / nama atribut DOM yang dipakai (mis. `subscription.usage`,
`data-message-author-role`) adalah fakta antarmuka layanan, bukan karya
cipta.

## muse-switcher — MIT

- Repo: https://github.com/lucaisgrowing/muse-switcher
- Lisensi: MIT
- Yang diadopsi (v0.4.4-dev):
  - `mapMuseSub` → `mapSubscriptionUsage()` di `quota-logic.js` (pemetaan
    objek `subscription.usage` ke detail kuota).
  - `runtimeInitJs` (bungkus `fetch`/`XHR` + `inspectNode`/`inspectText` +
    hook Turbopack + `__museRefreshBackendQuota`) → `quotaInterceptScript()`
    + `scanEmbeddedQuotaScript()` di `quota-logic.js` (wrapper in-page
    penangkap `subscription.usage`, scan `self.__next_f`/`__NEXT_DATA__`,
    `window.__haeQuotaDetail`, dan `window.__haeRefreshBackendQuota()`).
  - `lightBotStatusProbeJs` → `botStatusProbeScript()` di `status-logic.js`
    (probe tombol Stop tiap 5 detik → `botState` per akun).
  - `backgroundRafInitJs` → `rafWatchdogScript()` di `status-logic.js`.
  - `foregroundResumeReflowJs` → `resumeReflowScript()` di `status-logic.js`.
  - Warm pool `MAX_WARM_VIEWS = 8` + hibernate eksplisit →
    `maxWarmViews` (default 4) + `evictWarmPoolOrder()` + idle reclaim
    di `main.js` / `status-logic.js`.
  - `assistantMessageSelectors` (`data-message-author-role="assistant"`)
    → `roleOf()` + daftar selector snapshot di `main.js`.
  - Pola "⚡ Best Quota" (bottom-sheet switcher + live base/extra quota
    bars per akun) → tombol `#btn-best-quota` + `bestQuotaAccount()` di
    `renderer/app.js` (pindah ke akun sisa kuota terbanyak), logo
    provider resmi di tile sidebar (`accountTileHtml` +
    `TL.detectProviderLogo`), dan mini bar kuota per baris
    (`.acc-quota-bar`).
- Yang diadopsi (v0.4.6 — anti-sleep / always-online):
  - `wakeGroupWebViewJs` (`macos/Sources/MuseScripts.swift`) →
    `wakeAndSettleScript()` di `status-logic.js` + `nudgeAwakeSlot()` di
    `main.js` (nudge event `focus`/`visibilitychange`/`pageshow`/`online`
    + deteksi banner connecting/offline).
  - `NSWorkspace.didWakeNotification` & `screensDidWakeNotification`
    (`macos/Sources/AppController.swift`) → listener `powerMonitor`
    `'resume'` & `'unlock-screen'` + `scheduleWakeRecovery()` di `main.js`
    (bangunkan ulang semua slot bangun setelah OS tidur / layar dibuka).
  - `handleNavigationError` (`macos/Sources/AppController.swift`) →
    listener `did-fail-load` di `createView()` (`main.js`) dengan auto-retry
    tertunda agar slot tidak terdampar di halaman error `chrome-error://`.
  - `netHookInitJs` (`wsLastAt`, `macos/Sources/MuseScripts.swift`) →
    pembanding pelacakan kesehatan WebSocket `window.__haeWsState` di
    `slotKeepAliveInitScript()` (`status-logic.js`).

## multi-agent-account-manager — Apache-2.0

- Repo: https://github.com/ldjx7/multi-agent-account-manager
- Lisensi: Apache-2.0
- Yang diadopsi (v0.4.4-dev):
  - `map_muse_subscription_value` / `fetch_account_status` /
    `discover_muse_sub_action_id` (`protocol_muse.rs`) — pemetaan
    `subscription.usage` + discovery action ID `fetchSubscriptionAction`
    dari bundle `/_next/static/*.js` + POST server action langsung dari
    main process pakai cookie sesi → `extractActionIdFromBundle()`,
    `extractNextScriptUrls()`, `parseRscSubscriptionResponse()`,
    `fetchSubscriptionActionDirect()` di `quota-logic.js` dan
    `fetchSubscriptionActionForAccount()` di `main.js`.
  - `BACKGROUND_RAF_INIT_JS` (`session_manager.rs`) — rAF watchdog,
    dipakai sebagai pembanding `rafWatchdogScript()`.
  - `maxWarmDesktopViews` (default 10, rentang 2–24) +
    `evict_warm_pool_if_needed` — dipakai sebagai pembanding warm pool
    HaeMuse (`maxWarmViews` default 4, rentang 1–8).
  - Quota-based switching ("switch to the account with the most
    remaining quota") + quota dashboard → pembanding `bestQuotaAccount()`
    dan mini bar kuota per baris akun di sidebar.
- Yang diadopsi (v0.4.6 — anti-sleep / always-online):
  - `BackgroundThrottlingPolicy::Disabled` saat pembuatan webview
    (`src-tauri/src/session_manager.rs`) → `backgroundThrottling: false`
    langsung di `webPreferences` `WebContentsView` (`createView()` di
    `main.js`), dilengkapi flag Chromium anti-throttle (`applyAntiThrottleSwitches()`
    di `status-logic.js`).
  - `Proxy(window.WebSocket)` (`src-tauri/src/session_manager.rs`) →
    wrapper Proxy non-intrusif di `slotKeepAliveInitScript()`
    (`status-logic.js`) untuk memantau `window.__haeWsState` (`openedCount`,
    `openCount`, `lastCloseAt`) dan mendeteksi WebSocket putus di latar.
  - `wake_and_settle_group_webview` (`src-tauri/src/session_manager.rs`) →
    pembanding `wakeAndSettleScript()` + deteksi banner offline/connecting
    di `slotAliveScript()` (`status-logic.js`).
  - `POST /api/hatch/vm/wake` (`src-tauri/src/protocol_muse.rs`) →
    pembanding panggilan wake VM cloud Muse di `museSessionKeepAliveScript()`
    (`status-logic.js`).

## muse2api (MusangAPI) — MIT

- Repo: https://github.com/czg86389-hub/muse2api
- Lisensi: MIT
- Yang diadopsi (v0.4.4-dev, melanjutkan riset v0.4.2–v0.4.3):
  - `_parse_quota()` & `_QUOTA_DIALOG_JS` (`engine.py`) — fallback buka
    dialog Usage lewat klik di slot hidup (bukan navigasi `/settings/usage`),
    potong `innerText` dari baris `Usage`/`Penggunaan` sampai
    `Language`/`Bahasa`, dan pisahkan % paket utama vs token tambahan →
    `sliceUsageDialogSection()`, `openUsageDialogAndScrapeScript()`, dan
    `parseWebQuotaText()` di `quota-logic.js` +
    `refreshWebQuotaViaDialogClick()` di `main.js`.
- Yang diadopsi (v0.4.6 — anti-sleep / always-online):
  - `renew_session_http()` (`engine.py`: `GET /api/session` +
    `POST /api/hatch/vm/wake`) & `_keepalive_loop()` (`app.py`: sapuan
    berkala dengan jeda antar akun 500ms) → `museSessionKeepAliveScript()`,
    `shouldRunSessionKeepAlive()`, `SESSION_KEEPALIVE_INTERVAL_MS` (10 menit)
    di `status-logic.js` + `keepAliveMuseSlot()` & `runSessionKeepAliveSweep()`
    di `main.js` untuk merotasi cookie sesi (`hatch_vml`/`hatch_sess`) dan
    menjaga VM cloud muse.ai tetap hangat bagi akun yang sedang bangun.

## Obsidian Prism — GPL-3.0

- Repo: https://github.com/RMvdesi/obsidian-prism
- Penulis / Pemegang Hak Cipta: RMvdesi (kontributor Obsidian Prism)
- Lisensi: GNU General Public License v3.0 (GPL-3.0) — lihat berkas `LICENSE` di repo sumber (https://github.com/RMvdesi/obsidian-prism/blob/main/LICENSE)
- Yang diadopsi (v0.4.3): perilaku pixel companion + codex 17 interaksi
  (dulu 18 — interaksi `mini_crabs` ikut terhapus saat kepiting mini
  dihapus 13 Des 07:38 WIB atas perintah Hafiz; masuk list)
  (`renderer/pixel-companion.js`); gestur `feedActor` (klik kanan = donat,
  Alt+klik = kopi) → `doFeed()` + listener `contextmenu`/`pointerdown`;
  event `files-changed` → trigger `recordForSlot('cu', 'files_changed')`
  saat slot Chat Utama selesai dengan file terlampir (`renderer/app.js`);
  selebrasi `celebrateDone` (lompat + hati) → selebrasi level-up di
  `record()`.
- Yang disalin langsung (v0.4.4, dengan persetujuan eksplisit Hafiz):
  - Sumber: `dual-mascot-rig.js` (`PALETTES`, `CLAWD_PARTS`, `CAT_PARTS`,
    `DRAGON_PARTS`, dan `WHALE_PARTS`) — **berlisensi GPL-3.0**.
  - Dipakai di: `renderer/pixel-companion.js` (`SPRITES` untuk quad
    bawaan tetap `clawd`, `cat`, `dragon`, `whale`,
    lengkap dengan palet asli Prism `#d97757`, `#947fd6`, `#d7dfef`,
    `#4e6fff`, detail warna aksen/perut/sayap/tanduk/topi, frame jalan/ekor,
    dan pose mata tertutup `eyes.shut`).
  - Catatan lisensi: karena `renderer/pixel-companion.js` kini memuat data
    pixel & palet turunan langsung dari `dual-mascot-rig.js` (GPL-3.0),
    bagian tersebut tunduk pada ketentuan GPL-3.0 (termasuk kewajiban
    menyertakan teks lisensi GPL-3.0 dan membagikan kode sumber di bawah
    GPL-3.0 jika didistribusikan ke publik).

## marked — MIT

- Repo: https://github.com/markedjs/marked (v12.0.2)
- Lisensi: MIT
- Yang dipakai (v0.4.4): renderer Markdown untuk pesan bot (API + Chat
  Utama) — file `renderer/vendor/marked.umd.js` (tidak diubah), dipanggil
  lewat `renderMarkdown()` di `renderer/app.js`.

## DOMPurify — MPL-2.0 / Apache-2.0

- Repo: https://github.com/cure53/DOMPurify (v3.0.9)
- Lisensi: MPL-2.0 atau Apache-2.0
- Yang dipakai (v0.4.4): sanitasi HTML hasil Markdown (buang `<script>`,
  `javascript:` URL, atribut event) — file `renderer/vendor/purify.min.js`
  (tidak diubah), dipanggil lewat `renderMarkdown()` di `renderer/app.js`.

## withicons — MIT

- Situs: https://withicons.com
- Lisensi: MIT
- Yang diadopsi (v0.3.3): 15 ikon SVG per tema di `renderer/icons.js`.

## Musenatix — closed-source (rujukan perilaku saja)

- Produk Fnatix (Musenatix Pro v3.99.4) — tidak ada repo publik yang bisa
  dibaca; TIDAK ADA kode yang diadopsi. Yang dipakai hanya perilaku yang
  didokumentasikan publik (postingan Facebook 11 Des 2026): ringkasan sesi
  monitor akun + status per akun (Sedang bekerja / Diam + terakhir aktif)
  — keduanya sudah ada di HaeMuse sebagai Dashboard/Monitor +
  `getAccountWorkStatus()`, dan v0.4.4-dev melengkapinya dengan probe
  status kerja realtime.
