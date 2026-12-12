# VM-TEST v0.4.1 — Loop Tes di VM + Perbaikan Sendiri (12 Des 2026 malam)

Cara tes (baru di v0.4.1, perintah Hafiz): aplikasi dijalankan LANGSUNG di VM
— Electron Linux di `node_modules/electron/dist/electron` + `xvfb-run`
(DISPLAY kosong). Karena jalan sebagai root, wajib `--no-sandbox`.
Jendela dikendalikan lewat CDP (`--remote-debugging-port=9222`, skrip
`/tmp/cdp.js`: shot/eval). Repo dites dari snapshot `/tmp/haemuse-test`
(supaya edit agy di repo asli tidak mengganggu), profil terpisah
`/tmp/haemuse-profile2`. Mock API OpenAI lokal `/tmp/mock-api.js`
(127.0.0.1:18699, tanpa key, tanpa kirim ke internet) + log request
`/tmp/mock-api-requests.log` buat verifikasi isi kiriman persis.

## Hasil per bug (semua DIVERIFIKASI di VM, bukan cuma unit test)

### Bug 1 — Ganti tema (fix: sesi agy 5)
- Klik kartu Sakura di Pengaturan → langsung teraplikasi (bg rgb(43,18,32)),
  tanpa blank, tanpa error banner. Tutup modal → tetap Sakura.
  `hae-store.json`: `themeId: sakura`. Restart aplikasi → tetap Sakura.
- Screenshot: `/tmp/haemuse-shot-sakura4.png`.

### Bug 3 — Ikon dashboard/monitor tabrakan tema (fix: sesi agy 5)
- UI Sakura ter-render rapi: ikon sidebar/dashboard pink kontras, teks
  terbaca terang+gelap. Tes unit kontras ikon 25 tema × 2 mode lolos.

### Bug konteks bocor (fix: sendiri)
- Akar: `buildWebPrompt` (`api-logic.js`) menempel blok "Konteks singkat
  sebelumnya: ... Pesan sekarang: ..." ke prompt; `main.js` mengirim prompt
  itu ke composer slot web — dan slot web tidak punya system prompt
  tersembunyi, jadi konteks tampil sebagai isi pesan di aplikasi Muse.
- Fix: prompt web = prefix + pesan saat ini saja (`seenText` baru:
  "mention + pesan ini saja"); konteks thread penuh hanya lewat API
  `messages` (ber-role). Tes regresi di `scripts/test-api.js`.
- Verifikasi: tes API 35/35; log mock menunjukkan kiriman API bersih
  (`messages: [{role:"user", content:"hai halo"}]`, tanpa blok konteks).

### Bug 2 — Kuota Muse tidak terdeteksi (fix: sendiri)
- Akar (3 lapis): (1) `quota:refreshQuota`/`refreshAll` hanya jalan kalau
  `views.get(id)` ada — slot hibernasi/belum dibuka diam-diam tidak
  di-refresh; (2) scraper cuma baca `document.body.innerText`, padahal %
  kuota adanya di popover Usage/menu akun, bukan body chat; (3) gagal =
  '?' bisu tanpa alasan.
- Fix: `refreshOneWebQuota` bangunkan slot dulu (`ensureView`) + scrape
  popover/dialog/usage juga + `quotaNote` jujur tersimpan & tampil di
  dashboard + toast jujur (`Kuota terbaca: N%` / alasan).
- Verifikasi VM: tambah akun web Muse (belum login) → refresh →
  `{ok:true, wokeUp:true, pct:null, note:"halaman slot belum terbaca — cek
  login / koneksi lalu segarkan lagi"}` + `quotaNote` tersimpan.
  Catatan: di VM `muse.ai` tidak bisa dimuat sama sekali
  (`ERR_NAME_NOT_RESOLVED` di log Electron — DNS/proxy VM tidak diteruskan
  ke Electron), jadi deteksi % LIVE tetap wajib dites Hafiz di Mac dengan
  slot login asli.

### Bug 4 — Logo bar prompt kecil (fix: sendiri)
- Akar: `.plogo` 22px, SVG 15px. Fix: 44px/30px; 9 logo (baru DeepSeek,
  Qwen, Ollama, Kimi — SVG geometris orisinal + deteksi nama model);
  bisa diseret horizontal di bar (posisi tersimpan `settings.logoOffset`);
  terangkat saat hover/diseret; animasi pakai keyframes lama
  (plogoPulse/plogoSpin/dll, bukan dari nol).
- Verifikasi VM: `#cu-provider-logo` terukur 44×44, SVG 30px; drag
  sintetis +60px → `translate: 60px`, tersimpan `{cu: 60}`.
  Screenshot: `/tmp/haemuse-shot-logo44.png`.

### Bug 5 — Status sidebar saat bekerja (fix: sendiri)
- Akar (2 lapis): (1) `runChatUtamaSlot` (API+Web) tidak menyetel
  `activeApiChats`/`slotSending` — cuma `activeCuSlots`, padahal `sending`
  dihitung dari dua set itu; untuk web, `sendToAccount` menyetel
  `slotSending` hanya selama kirim, sudah dihapus saat `pollReply`
  menunggu balasan; (2) `accountSubLine` cabang API langsung return
  tanpa cek `a.sending`.
- Fix: `cuSending` Set + `pushState()` di awal/akhir slot (kedua cabang)
  + sub-line API "sedang bekerja…" + titik `dot.work` berdenyut.
- Verifikasi VM (mock diperlambat 500ms/kata, tangkap di tengah stream):
  slot "0 dari 1 selesai · 1 masih jalan", sidebar
  "API · mock-test · sedang bekerja…", dot `dot work`, companion
  "lagi bekerja…", logo `plogo working`.
  Screenshot: `/tmp/haemuse-shot-sidebar-working.png`.

### Tes API Chat Utama (ide Hafiz: colok API aja)
- Akun API "Mock Tes" (mock lokal, model `mock-test`): tes koneksi OK
  (52ms, 2 model). Chat Utama "hai halo" → balasan streaming masuk,
  "in 6 · out 15 · $0.00 · 2 dtk · seen: seluruh thread (1 pesan · ~6 tok)",
  header "API hari ini $0.00 · 21 tok", sidebar "$0.00 / 21 tok".
  Estimasi pra-kirim: "Ngirim ke 1 akun · 1 lewat API (~$0.00)".
- @mention file: `projectDir=/tmp/proj-test`, kirim "@plan1 hai halo" →
  chip `@plan1` muncul, mock menerima file
  (`--- FILE: plan1.md (47 bytes) ---` + isi), seen
  "seluruh thread (1 pesan · ~46 tok + 1 file (plan1.md))".
- Tidak ada logika/kode aplikasi yang dikirim ke API mana pun — hanya
  prompt generik ("hai halo" dsb.) ke mock lokal.

## Tes unit akhir: 101/101
- `test-reply.js` 30/30, `test-api.js` 35/35, `test-quota.js` 20/20,
  `test-theme.js` 16/16. `node --check` semua file JS lolos.

## Yang masih butuh tes live di Mac Hafiz
- Deteksi % kuota slot web login asli (Muse/Claude) + reset 5-jam/mingguan.
- Chat Utama ke slot web: prompt baru (tanpa konteks) + deteksi balasan.
- Status "Bekerja" sidebar untuk akun WEB saat menunggu balasan.
- Logo 44px + drag di layar Mac (resolusi/retina) + semua 25 tema.
