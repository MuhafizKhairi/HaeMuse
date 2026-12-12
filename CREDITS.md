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
  - `runtimeInitJs` (bungkus `fetch`/`XHR` + `inspectNode`/`inspectText`)
    → `quotaInterceptScript()` di `quota-logic.js` (wrapper in-page
    penangkap kuota, `window.__haeQuotaDetail`).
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

## multi-agent-account-manager — Apache-2.0

- Repo: https://github.com/ldjx7/multi-agent-account-manager
- Lisensi: Apache-2.0
- Yang diadopsi (v0.4.4-dev):
  - `map_muse_subscription_value` / `fetch_account_status`
    (`protocol_muse.rs`) — pemetaan `subscription.usage` yang sama,
    dipakai sebagai pembanding `mapSubscriptionUsage()`.
  - `BACKGROUND_RAF_INIT_JS` (`session_manager.rs`) — rAF watchdog,
    dipakai sebagai pembanding `rafWatchdogScript()`.
  - `maxWarmDesktopViews` (default 10, rentang 2–24) +
    `evict_warm_pool_if_needed` — dipakai sebagai pembanding warm pool
    HaeMuse (`maxWarmViews` default 4, rentang 1–8).
  - Quota-based switching ("switch to the account with the most
    remaining quota") + quota dashboard → pembanding `bestQuotaAccount()`
    dan mini bar kuota per baris akun di sidebar.

## muse2api (MusangAPI) — MIT

- Repo: https://github.com/czg86389-hub/muse2api
- Lisensi: MIT
- Yang dipakai sebagai rujukan (riset v0.4.2–v0.4.3, bukan v0.4.4-dev):
  - `_parse_quota()` (`engine.py`) — parse teks dialog Usage yang dibuka
    lewat klik (bukan navigasi URL), pemisah % paket vs token tambahan.
    Membenarkan penghapusan jalur hidden-view `/settings/usage` sebagai
    sumber utama dan pemotongan seksi teks di `parseWebQuotaText()`.

## Obsidian Prism — GPL-3.0

- Repo: https://github.com/RMvdesi/obsidian-prism
- Lisensi: GPL-3.0 (pemakaian pribadi)
- Yang diadopsi (v0.4.3): perilaku pixel companion + codex 18 interaksi
  (`renderer/pixel-companion.js`) — sprite dan kode ditulis ulang dari nol,
  TIDAK memakai aset/kode Prism.
- Yang diadopsi (v0.4.3, lanjutan): gestur `feedActor` (klik kanan = donat,
  Alt+klik = kopi) → `doFeed()` + listener `contextmenu`/`pointerdown` di
  `pixel-companion.js`; event `files-changed` → trigger
  `recordForSlot('cu', 'files_changed')` saat slot Chat Utama selesai
  dengan file terlampir (`renderer/app.js`); selebrasi `celebrateDone`
  (lompat + hati) → selebrasi level-up di `record()`. Ketiga entri codex
  yang tadinya terkunci `soon` (`feed_donut`, `feed_coffee`,
  `files_changed`) kini terbuka.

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
