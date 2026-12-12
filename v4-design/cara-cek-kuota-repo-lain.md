# Cara Cek Kuota Muse di Repo-Repo GitHub Lain — Temuan 12 Des 2026

Jawaban untuk Hafiz: **bisa, dan caranya mereka beda total dari cara HaeMuse sekarang.**
HaeMuse sekarang scrape **teks halaman** (chat + hidden view ke `/settings/usage`).
Repo-repo lain **tidak scrape halaman sama sekali** — mereka ambil data kuota dari **JSON yang dikirim server muse.ai sendiri**
(`subscription.usage`), entah dengan mencegat traffic di dalam slot, atau memanggil server action-nya langsung.

## 1. Ringkasan cara tiap repo

| Repo | Lisensi | Cara cek kuota |
|---|---|---|
| **lucaisgrowing/muse-switcher** | MIT | Injeksi JS di slot (document_start): bungkus `fetch`/`XHR`, periksa semua respons JSON cari objek `subscription.usage`; hook Turbopack, panggil server action `fetchSubscriptionAction` / `preloadHatchSettingsData`; probe `/api/client-version` + `/api/auth/check`; cache di `localStorage` |
| **ldjx7/multi-agent-account-manager** | Apache-2.0 | Sama model JSON-nya, tapi dari sisi Rust: POST langsung server action `fetchSubscriptionAction` pakai cookie sesi (action ID ditemukan dari bundle JS, ada fallback `DEFAULT_MUSE_SUB_ACTION_ID`); parse `subscription.usage` di `protocol_muse.rs` |
| **czg86389-hub/muse2api** (MusangAPI) | MIT | Buka panel/dialog kuota di halaman lalu parse `innerText`-nya (`_parse_quota`, EN + ZH); potong teks dari baris `Usage` sampai `Language`; cari `% used`, reset mingguan, token tambahan |
| **opencode-muse-multi-auth** (npm) | — | Bukan web: pakai Muse Code CLI resmi (`muse-auth limits`), baca window/weekly usage + reset dari CLI |

## 2. Data yang dipakai semua repo (sumber kebenaran)

Objek JSON `subscription.usage` di dalam respons muse.ai — field yang dipakai:

- `usage.state` — `UNLIMITED` / normal / habis
- `usage.percentUsed` / `percent_used` — **% terpakai (angka pasti, bukan teks)**
- `usage.quotaStatus` / `quota_status` — `DEPLETED` / `LOW` / normal
- `usage.resetsAt` / `resets_at` — timestamp reset mingguan (angka, bukan teks "14 Des")
- `subscription.usageRowLabel` / `usage_row_label` — label paket ("Paket gratis")
- `subscription.usageRowValueLabel` / `usage_row_value_label` — teks nilai ("86% digunakan")
- `subscription.statusSubtitle` / `usageRowFooter` — subteks reset
- `subscription.topupBalance` / `topup_balance` + `topupTotal` — token tambahan (sisa $ / token)
- `subscription.topupRowValueLabel` — teks token tambahan

Dua repo pertama (switcher + ldjx7) pakai **field yang sama persis** — ini membuktikan
`subscription.usage` adalah sumber kanonik yang dipakai aplikasi muse.ai sendiri untuk menampilkan
halaman Usage. Jadi yang tampil di screenshot Hafiz ("Paket gratis 86% digunakan") itu HANYA
render dari JSON ini.

## 3. Detail cara muse-switcher (MIT — paling lengkap, paling bisa diadopsi)

File: `macos/Sources/MuseScripts.swift` (fungsi `runtimeInitJs`, ~baris 170–1010) dan
`windows/src-tauri/src/muse_scripts.rs` (implementasi sama di Rust/Tauri).

1. **Injeksi di `document_start`, hanya di top frame muse.ai** — sebelum halaman sempat load.
2. **Bungkus `window.fetch` (+ XHR)**: setiap respons di-`clone().text()` lalu `inspectText()`.
   Kalau teks mengandung kata kunci (`percentUsed`, `quotaStatus`, `usageRowValueLabel`,
   `topupBalance`, `remaining_credits`, `subscription`, …) → `JSON.parse` → `inspectNode()`
   rekursif (kedalaman max 10, skip key `messages`, `conversations`, `integrations`, `gmail`, …).
3. **`mapMuseSub(node)`**: kalau node punya `subscription.usage` (atau `usage` langsung),
   petakan ke detail: `planLabel`, `planValue`, `planSubtext` (dari `resetsAt` → "akan reset
   tanggal X"), `planUsedPercent`, `extraLabel/Value/Subtext/UsedPercent` (dari topup).
   Simpan ke `window.__museQuotaDetail` + `localStorage.__muse_cached_quota_detail_v2__`.
4. **Hook Turbopack**: `globalThis.TURBOPACK.push` dibungkus; dari source function di chunk,
   cari `fetchSubscriptionAction` (ambil action ID hex 32–64 char + module ID) dan
   `preloadHatchSettingsData` (module ID). Lalu `__museRefreshBackendQuota()` memanggil
   server action itu langsung dan mem-parse hasilnya dengan `mapMuseSub` yang sama.
   Cache hasil 90 detik; kalau gagal, fallback ke cache localStorage.
5. **Probe auth**: `GET /api/client-version` lalu `POST /api/auth/check` (401/403 → sesi invalid,
   hapus cache kuota).
6. **Native menunggu sampai kuota settle**: `AppController.swift` ~baris 1522–1762 — tunggu
   sampai ~14 detik sampai `quotaDetail` + avatar muncul; kalau belum ada, refresh slot diam-diam
   (silent sync). **Tidak pernah navigasi ke halaman Usage.**

Kenapa ini berhasil dan cara HaeMuse gagal: data kuota **tidak ada di DOM halaman chat**,
dan **halaman Usage bukan rute** (`/settings/usage` belum tentu rute sungguhan — komentar di
`main.js` baris 2358 sudah curiga ini). Usage di muse.ai adalah modal/popover yang datanya
datang dari JSON `subscription.usage` saat halaman dimuat. Scrape teks halaman = menunggu
teks yang tidak pernah dirender di tempat yang dicari.

## 4. Detail cara ldjx7 (Apache-2.0 — paling robust, tanpa webview)

File: `src-tauri/src/protocol_muse.rs` (~baris 200–530) + `session_manager.rs`.

- `fetch_account_status(cookie)` → POST server action `fetchSubscriptionAction` langsung
  ke muse.ai pakai cookie sesi akun itu (HTTP client Rust `reqwest`, tanpa membuka webview).
- Action ID: dari cache (`MUSE_SUB_ACTION_ID`, sekali per proses) atau `DEFAULT_MUSE_SUB_ACTION_ID`;
  kalau POST gagal/parse kosong → `discover_muse_sub_action_id()` (download bundle `/_next/static/*.js`,
  max 12 file, cari needle `fetchSubscriptionAction` di source) → coba lagi dengan ID baru.
- `parse_muse_subscription_response(body)` → `map_muse_subscription_value()` — mapping field
  **sama persis** dengan muse-switcher (lihat §2).
- Kelebihan: tidak butuh slot/webview hidup, tidak butuh halaman terbuka, bisa dicek untuk
  semua akun sekaligus dari background. Kekurangan: action ID bisa berubah tiap deploy muse.ai
  (makanya ada discovery + fallback).

## 5. Detail cara muse2api / MusangAPI (MIT — cara ketiga, paling mirip HaeMuse tapi benar)

File: `engine.py`, `_parse_quota()` (~baris 1001–1075) + `_QUOTA_DIALOG_JS`.

- Buka **dialog/panel kuota di halaman yang sudah terbuka** (klik menu Usage — bukan navigasi
  ke URL), tunggu sampai teks panel muncul, lalu parse `innerText` panel itu.
- Potong teks: mulai dari baris `Usage`/`用量`/`使用量`, berhenti di baris `Language`/`语言`.
  Cari baris plan (`... plan`), reset (`Weekly limit resets on ...` / pola ZH),
  `% used` SEBELUM baris Additional/Extra tokens vs SESUDAHNYA (jadi % paket dan % tambahan
  tidak tertukar — ini persis bug yang pernah ada di HaeMuse: "Token tambahan 0%" kebaca jadi 0%).
- `found = 'weekly_used_pct' in out` — label plan saja TIDAK dianggap berhasil; cache lama dipertahankan.
- Ini membuktikan: **kalau mau scrape teks, yang di-scrape adalah teks DIALOG Usage yang dibuka
  lewat klik, bukan halaman chat dan bukan URL `/settings/usage`.**

## 6. Perbandingan dengan HaeMuse sekarang (v0.4.2)

| | HaeMuse sekarang | Repo lain |
|---|---|---|
| Sumber data | Teks DOM halaman chat + hidden view ke `muse.ai/settings/usage` | JSON `subscription.usage` dari traffic/API (switcher, ldjx7) atau teks dialog Usage yang dibuka lewat klik (muse2api) |
| % kuota | Regex teks ("86% digunakan") — rapuh, tergantung bahasa + render | Angka `percentUsed` dari JSON — pasti, tidak tergantung bahasa |
| Reset | Regex teks "14 Des" | Timestamp `resetsAt` dari JSON |
| Token tambahan | Regex, rawan tertukar dengan % paket | `topupBalance`/`topupTotal` dari JSON (dihitung: `(total-balance)/total`) |
| Kapan jalan | Saat refresh, dari halaman yang sedang tampil | Terus-menerus: setiap respons fetch di dalam slot (switcher) / panggilan API berkala (ldjx7) + cache localStorage |
| Kenapa gagal live | Halaman Usage bukan rute; teks % tidak ada di DOM chat; hidden view tidak menemukan apa-apa | — |

## 7. Rekomendasi implementasi untuk HaeMuse v0.4.3 (urut prioritas)

1. **(Utama, adopsi dari muse-switcher MIT) — Intercept JSON di dalam slot.**
   Tambahkan preload script di setiap webview muse.ai (Electron `webFrame` / `session.setPreloads`
   atau `executeJavaScript` saat `did-start-loading`): bungkus `window.fetch` + `XMLHttpRequest`,
   clone respons, cari objek `subscription.usage`, petakan dengan `mapMuseSub` (tulis ulang
   dalam gaya HaeMuse — JANGAN copas mentah file Swift-nya; logikanya ~80 baris JS),
   simpan ke `window.__haeQuotaDetail` + cache `localStorage.__hae_cached_quota_detail__`,
   kirim ke main process lewat `ipcRenderer` / `executeJavaScript` polling.
   Ini jalan otomatis setiap kali slot memuat apa pun — tidak perlu klik, tidak perlu hidden view.
2. **(Pelengkap, adopsi dari ldjx7 Apache-2.0) — Panggil `fetchSubscriptionAction` langsung.**
   Dari main process, ambil cookie sesi akun (`session.cookies.get`), POST server action
   dengan action ID yang ditemukan dari bundle JS (cache per versi; fallback ke ID default
   yang terakhir diketahui). Cocok untuk refresh latar belakang semua akun sekaligus.
   Perhatian: action ID berubah tiap deploy muse.ai → wajib ada discovery + fallback ke cara 1.
3. **(Fallback murah, adopsi dari muse2api MIT) — Buka dialog Usage lewat klik, bukan URL.**
   Kalau cara 1+2 belum ada hasil: di slot yang sedang tampil, klik menu akun → Usage,
   baca `innerText` dialog, parse dengan pemotong seksi (Usage→Language) dan pemisah
   paket vs token tambahan. Hapus jalur hidden-view `/settings/usage` (rute itu tidak ada).
4. **Hapus/retire**: hidden view navigasi ke `muse.ai/settings/usage`; regex teks halaman chat
   sebagai sumber utama (jadikan hanya fallback terakhir).
5. **Cache + jujur**: simpan hasil terakhir + umur (`2j lalu` / `?` sudah ada di HaeMuse —
   pertahankan); kalau semua jalur gagal, tampilkan diagnosa (apa yang dilihat: ada/tidaknya
   `subscription.usage` di traffic terakhir) bukan sekadar "tidak terbaca".
6. **Lisensi**: muse-switcher MIT dan muse2api MIT — adopsi dengan atribusi di `CREDITS.md`/
   `README`. ldjx7 Apache-2.0 — adopsi boleh, sertakan notice Apache. Jangan copas file utuh;
   tulis ulang mapping-nya dalam gaya kode HaeMuse (field JSON-nya fakta, bukan karya cipta).

## 8. Sumber (dibaca langsung, 12 Des 2026)

- https://github.com/lucaisgrowing/muse-switcher — MIT — `macos/Sources/MuseScripts.swift`
  (`runtimeInitJs`, `mapMuseSub`, `inspectNode`, `__museRefreshBackendQuota`),
  `macos/Sources/AppController.swift` (~1522–1762, tunggu quota settle), `src/shared/quota.ts`
- https://github.com/ldjx7/multi-agent-account-manager — Apache-2.0 —
  `src-tauri/src/protocol_muse.rs` (`map_muse_subscription_value`, `fetch_account_status`,
  `discover_muse_sub_action_id`), `src-tauri/src/storage.rs` (`QuotaDetail`)
- https://github.com/czg86389-hub/muse2api — MIT — `engine.py` (`_parse_quota`, `_QUOTA_DIALOG_JS`)
- https://www.npmjs.com/package/opencode-muse-multi-auth — via Muse Code CLI resmi
  (`muse-auth limits`) — bukan web, tidak relevan untuk slot web HaeMuse
- Repo lokal dicek di `/tmp/quota-repos/` (clone depth-1, 12 Des 2026)
