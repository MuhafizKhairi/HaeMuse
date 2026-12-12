# Changelog HaeMuse

Semua perubahan penting per versi.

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
