# Companion Pixel HD Beranimasi — Kandidat untuk HaeMuse v0.4.3

Dicari 12 Des 2026 ~23:10 WIB. Aturan Hafiz: companion pixel per provider di atas chat bar, bisa ditarik kiri-kanan, diangkat, disusun/ditumpuk, tumpukan jatuh HANYA kalau dilempar 1 companion ke tumpukan itu. Logo provider sudah diputuskan terpisah: pakai logo resmi HD (bukan geometris). **JANGAN masukkan aset ke kode dulu — tunggu Hafiz pilih.**

## ⚠️ Peringatan lisensi (penting)

- **Obsidian Prism = GPL-3.0.** Aset/kode companion-nya TIDAK BOLEH dicomot mentah ke HaeMuse (HaeMuse bukan GPL). Boleh dipakai sebagai **referensi perilaku** (drag, stack 5, interaksi) — bukan copas aset.
- **Aman dipakai langsung (MIT):** AgyPet, dot-buddy, vscode-pets (hewan), siberia-pets (kode MIT; sprite anime/Pokémon-nya berhak cipta — JANGAN dipakai).
- **Claude via bansos sibuk (503)** saat dicoba; sprite orisinal akhirnya dibuat via DeepSeek (bansos) — lihat §4. Claude bisa dicoba lagi nanti untuk varian warna per provider.

## 1. Kandidat terbaik

### A. Obsidian Prism — REFERENSI PERILAKU (bukan sumber aset)
- Repo: https://github.com/RMvdesi/obsidian-prism — GPL-3.0, ~5.246★
- Ini sumber companion yang Hafiz lihat di TikTok. README: "Drag the companions above the composer and stack them five high; under the right conditions the purple cat dons a rainbow aurora cape… They doze off when idle."
- Fitur: `mascotBond` codex **18 interaksi**, 11 habitat props day/night, topi/syal musim dingin, salju rontok pas ngetik, tidur kalau idle, bisa dimatikan di Prism Dock → Mascot.
- File relevan: `src/runtime/mascot-bond-core.js`, `dual-mascot-rig.js`, `vendor/prism-dock/dock-mascot-stage.js`, `assets/screenshots/companions.webp`.
- **Pakai untuk:** daftar interaksi + perilaku (drag/stack/tidur), BUKAN aset gambarnya.

### B. AgyPet — PALING COCOK JADI BASIS (MIT ✅)
- Repo: https://github.com/yvs1n/agypet — MIT, 11★, Win/macOS/Linux
- Companion pixel yang nempel di atas chatbox Antigravity, bereaksi live ke coding/voice/typing/multi-session.
- 4 skin 30×27 (1.55× high-res, SVG-matched): Classic Official, Dark Remake, Light Frost, Gemini Sparkle (28×28).
- **20 reaksi live:** Typing, Thinking, Working, Terminal, Browsing, Searching, Listening, Speaking, Multitasking, Background, Alert, Question, Delegating, Done, Reading, LowUsage, QuotaExhausted, Error, Idle, Sleeping.
- Gerakan: 9 transisi (Smooth Glide, Arc Hop, Sky Swoop, Playful Skips, Sonic Dash, Portal Warp, Spring Bounce, Gentle Float, Snap), 50 FPS, drag bebas, klik 3× = dance, klik = squish + bintang naik, topi Tahun Baru, salju jatuh, headphone ikut musik.
- **Kekurangan:** skin-nya cuma logo Antigravity/Gemini, bukan per-provider (Muse/Claude/DeepSeek). Reaksi stack/lempar/jatuh belum ada — harus ditambah.
- **Rekomendasi: jadikan referensi + pola reaksi; sprite per-provider dibuat orisinal (lihat §4).**

### C. dot-buddy — KARAKTER ORISINAL SIAP PAKAI (MIT ✅)
- Repo: https://github.com/doldoldol21/dot-buddy — MIT, macOS (Swift)
- 7 karakter pixel orisinal (Pip, Dumpling, Acorn, Sprout, Cloud, Candle, Pebble), galeri karakter komunitas di `dot-buddy/characters`.
- Perilaku: jalan di tepi jendela, **manjat, gantung, jatuh, drag & throw (dilempar, mendarat di jendela)**, klik gelembung, tidur.
- **Kekurangan:** karakter hewan/benda, bukan logo provider; tidak ada animasi typing/stack.
- Cocok kalau Hafiz mau companion lucu non-logo sebagai opsi tambahan.

### D. VS Code Pets / siberia-pets — KATALOG BESAR (MIT, hati-hati sprite)
- https://github.com/tonybaloney/vscode-pets (MIT) — hewan pixel klasik (kucing, anjing, dll.), jalan/lari/tidur.
- https://github.com/siberiacancode/siberia-pets (MIT) — ratusan karakter + 13 scene, tapi sprite anime/Pokémon berhak cipta (fan project) — **jangan ambil sprite itu**, ambil polanya saja.

## 2. Matriks animasi yang dibutuhkan HaeMuse

| Animasi | Trigger | Status di kandidat | Keterangan |
|---|---|---|---|
| idle | diam >3 dtk | ✅ semua | kedip + napas, lalu tidur |
| typing | user mengetik | ✅ AgyPet | tangan bergerak cepat / salju rontok (Prism) |
| delete | user hapus teks | ❌ belum ada | geleng kepala / garuk kepala — BUAT BARU |
| working | agent bekerja | ✅ AgyPet | lempar paket / baca file / mengetik |
| done | balasan selesai | ✅ AgyPet | confetti / lompat girang |
| lift | diangkat (drag) | ⚠️ sebagian (dot-buddy drag) | kaki mengayun, tangan ke atas — BUAT BARU |
| walk | digeser kiri-kanan | ✅ semua | jalan kecil di atas bar |
| collide | nabrak companion lain | ❌ belum ada | pusing, bintang muter — BUAT BARU |
| stack | ditumpuk | ⚠️ Prism (stack 5) | gepeng di bawah beban — BUAT BARU |
| throw/fall | dilempar ke tumpukan | ⚠️ dot-buddy (throw) | tumpukan roboh HANYA kalau dilempar — BUAT BARU |
| sleep | idle lama | ✅ semua | mata merem, Zzz |
| celebrate | tugas selesai / quota reset | ✅ AgyPet (Done) | lompat + confetti |
| wake | diklik saat tidur | ✅ AgyPet | kaget `> <` lalu bangun |
| alert | butuh Hafiz (butuh kamu) | ✅ AgyPet (Alert/Question) | lompat-lompat + tanda seru |
| quota-low | kuota menipis | ✅ AgyPet (LowUsage) | mata lelah + keringat |

Tambahan yang dipikirkan sendiri: **greet** (dadah pas app dibuka), **wave** (dadah pas diklik sekali), **dance** (klik 3×), **hide** (sembunyi di balik bar kalau window disembunyikan), **rainbow cape** (Prism: kucing ungu pakai jubah aurora kalau kondisi tertentu — bisa jadi easter egg kalau semua tugas selesai).

## 3. Rekomendasi

1. **Pilihan utama: buat orisinal per-provider** — 1 maskot pixel orisinal per provider (Muse, Claude, Gemini, GPT, DeepSeek, Qwen, Ollama, Kimi, API), grid 16×16 atau 30×27, warna khas tiap provider + logo resmi HD kecil di dada/topi (Hafiz sudah minta logo resmi HD). Sprite dasar sudah ada di §4 (robot biru, 8 state × 3 frame) — tinggal recolor per provider + tambah state yang kurang.
2. **Pola reaksi + transisi: adopsi dari AgyPet (MIT)** — 20 reaksi + 9 transisi, tinggal tambah stack/throw/fall.
3. **Perilaku stack/lempar: adopsi dari Prism (referensi) + dot-buddy (MIT)** — stack 5, drag & throw, jatuh hanya saat dilempar.
4. **Jangan:** copas aset Prism (GPL), sprite anime/Pokémon (hak cipta), logo geometris (Hafiz bilang jelek).

## 4. Sprite orisinal — robot biru (dibuat via DeepSeek di bansos.gratis, 12 Des 2026)

Claude via bansos sibuk (503 queue full) saat dicoba; DeepSeek v4.1-flash berhasil (87 dtk, ~19k token). Sprite: robot bulat kecil berantena, grid 16×16, palet `.` transparan, `K` outline gelap, `W` putih, `B` biru, `Y` kuning, `R` merah. **8 state × 3 frame:** idle, typing, delete, lift, collide, stack, fall, sleep. Grid lengkap ada di `companion-sprite-robot.md` (file pendamping). Masih kurang: working, done/celebrate, wake, alert, walk, greet, dance — bisa minta Claude lagi (biasanya bagus buat animasi) atau DeepSeek ulang dengan brief yang sama.

## 5. Yang masih harus diputuskan Hafiz

- Pilih: (a) robot orisinal per-provider (recolor), (b) adopsi karakter dot-buddy (MIT), atau (c) campuran — logo provider + 1 maskot utama "Musi" (sudah ada di v0.4.0).
- Berapa companion tampil default? (Prism: beberapa; AgyPet: 1)
- Apakah companion boleh bersuara/efek partikel (bintang, confetti, salju)?

---

## 6. KEPUTUSAN LOCKED Hafiz (23:13 WIB, 12 Des 2026) — IMPLEMENTASI v0.4.3

**Diputuskan: pakai Obsidian Prism** (`RMvdesi/obsidian-prism`, GPL-3.0), juga untuk penggunaan pribadi. Pelajari repo Prism secara detail lalu **ADAPTASI ke HaeMuse** — tulis ulang sesuai arsitektur HaeMuse, ikuti desain/perilaku Prism sedekat mungkin. Keputusan ini **menggantikan** pilihan robot orisinal/dot-buddy di §3–§4 (sprite robot §4 tidak dipakai).

### Atribusi + lisensi
- Prism © RMvdesi, lisensi **GPL-3.0** (kepala file LICENSE terkonfirmasi). HaeMuse **tidak menyalin file/kode/aset Prism** — semua kode ditulis ulang; yang diadaptasi adalah **perilaku, konstanta fisika, dan daftar interaksi** (ide/desain, bukan ekspresi kode).
- Karena penggunaan pribadi Hafiz, atribusi ini dicatat di sini + komentar kepala `renderer/pixel-companion.js`. Kalau HaeMuse suatu hari didistribusikan publik, bagian companion harus ditinjau ulang soal GPL.

### Yang dipelajari dari Prism (dibaca langsung dari repo)
- Dual mascot rig; spesies clawd/cat/dragon/whale (+ kostum cowboy/shades/wizard); grid PX=3, TICK=100ms, DOZE_TICK=400ms.
- **Tata-bahasa resmi Clawd:** tanpa outline hitam, tanpa highlight mata, geometri kotak murni, shade gelap `s`, pupil vertikal 1×2 `o`.
- Habitat: lamp, lantern, candle, campfire, crystal, starjar, cactus, hourglass, coffee, books, vinyl.
- **18 interaksi codex** (3 kategori): direct — poke 4 XP/2,5 dtk, pet 6/4 dtk, feed_donut 12/8 dtk, feed_coffee 12/8 dtk, sleep_wake 5/5 dtk, tower_stack 10/12 dtk, toss_angry 3/10 dtk, chroma_cat 15/30 dtk (secret, cat only); workflow — typing_punct 3/8 dtk, send_salute 4/5 dtk, slash_theater 8/10 dtk, camp_handoff 4/6 dtk, code_copied 5/8 dtk, ripple_gaze 3/12 dtk; ecosystem — task_complete 8/15 dtk, files_changed 5/12 dtk, drag_social 6/15 dtk, mini_crabs 10/30 dtk. Bond level 1–5 ambang XP 0/30/90/200/360; storage `ag-prism:mascot-bond-v1`; event `ag-prism:mascot-bond-updated`; per-pet independen + cooldown + secret gating + flush saat hidden.
- **Fisika Prism:** ballistic launch, ground-bounce di y=0, maks 2 pantulan (restitusi 0,36) / 1 untuk mini (0,32), transisi none saat terbang, 60fps GPU translate3d+rotate, landing squash-flat lalu idle, hop squash→udara; tower stack sampai 5 tier (7 di quad mode), pull-out gravity settle, side-hop dismount; gap antar badan ≥6px; leapfrog ~26px, autoPerch hitchhike, greetTurn reversal; bump/pass-by; chromaResonance 3 tahap + 4-tap toggle; peek pose (PEEK_Y=7); doze Zzz, loaf (cat/whale tiap 9 dtk selang-seling), sleep 0fps; grumpy wake saat klik yang tidur; poke-2 cancel; window blur lepas drag; visibilitychange ground settle.

### Peta adaptasi Prism → HaeMuse (yang sudah diimplementasi)
| Prism | HaeMuse v0.4.3 |
|---|---|
| Dual mascot rig (2 spesies) | 2 dock: `#cu-pixel-companion` (Chat Utama) + `#api-pixel-companion` (API) — hanya satu view aktif; keduanya bertemu lewat overlay `#pixel-playground` saat diangkat |
| Spesies clawd/cat/dragon/whale | 9 sprite provider orisinal (tata-bahasa Prism, grid 16×10, PX=3 → 48×30px): muse spark, claude asterisk, gemini bintang 4 sisi, gpt heksagon, api robot visor, deepseek gelombang, qwen kotak+inti, ollama wajik, kimi bulan sabit; warna dari `PROVIDER_LOGOS` theme-logic.js |
| Mini crabs | Kepiting mini `#cu-mini-crab` (12×6, 36×18px, patroli 12 dtk + dash) — entitas ketiga yang bisa dilempar; membuat skenario literal Hafiz (menara + 1 pelempar) bisa jalan walau cuma 2 view |
| TICK 100ms, DOZE_TICK 400ms | Sama: tick 100ms; doze setelah 25 dtk diam → mata tertutup + "Zzz", 0fps; klik saat doze → bangun grumpy ("hmp!") |
| Stack 5 tier, pull-out settle | Tumpuk di overlay (kolom `_stacks`); cabut alas → yang di atas jatuh (gravity settle); **stabil diam** — TIDAK jatuh sendiri |
| Ballistic launch, bounce 0,36/0,32, maks 2/1 pantulan | Sama: gravitasi 2600 px/s², FLICK_MIN 800 px/s, THROW_MAX 2400, restitusi dinding 0,45, lantai 0,36 (companion, maks 2) / 0,32 (mini, maks 1); mendarat → squash (`pcLand`) |
| Tower roboh saat dilempar | **Aturan Hafiz 23:06 WIB:** tumpukan roboh HANYA kalau companion dilempar (flick) dan mengenai tumpukan; kena companion sendirian → cuma mental + goyang (`jump`), tidak jatuh |
| Codex 18 interaksi + bond Lv 1–5 | Sama (XP/cooldown/level/ambang identik); storage `haemuse:companion-bond-v1`, event `hae:companion-bond`; UI "Buku Codex Companion" di modal Pengaturan (level + progress bar + grid 18 entri) |
| Trigger workflow Prism | Di-wire ke app.js: `send_salute` (kirim pesan cu/api), `typing_punct` + `slash_theater` (ketik `.`/`!`/`?`/`/`), `camp_handoff` (pindah view cu↔api), `code_copied` (salin konteks hot-swap), `task_complete` (selesai working), `poke`/`pet` (klik/double-click), `sleep_wake`, `tower_stack`, `toss_angry`, `drag_social`, `mini_crabs` |
| Pause saat hidden, reduced-motion | `visibilitychange` → `body.pc-paused`; `prefers-reduced-motion` + motionLevel off/subtle/ultra; toggle di Pengaturan (`pixelCompanion`, default on) |
| Working = jalan lebih cepat | Patroli 30 dtk → 14 dtk saat working; bubble "lagi bekerja…"; langkah kaki 2 frame |

### Yang DITUNDA / dikunci (belum diimplementasi)
- `feed_donut`, `feed_coffee` — butuh UI memberi makan (belum ada); entri codex ditandai "Segera hadir".
- `files_changed` — butuh hook perubahan file proyek (belum ada).
- `chroma_cat` — secret Prism (cat only, 4-tap); tidak ada padanan kucing di HaeMuse → dikunci sebagai secret.
- Habitat props (lamp/lantern/dll.), kostum, leapfrog/autoPerch, loaf, peek pose, chromaResonance — tidak diadaptasi (di luar scope bar chat).
- Stack dibatasi 2 tingkat di praktik (cuma 2 dock + 1 kepiting); Prism sampai 5 tier.

### File yang berubah (v0.4.3, companion ONLY)
- `renderer/pixel-companion.js` (baru) — modul UMD `window.HAE_PIXEL_COMPANION`: sprite, patroli, drag/angkat/tumpuk/lempar, fisika, doze, bond/codex.
- `renderer/index.html` — script pixel-companion.js sebelum app.js; dock cu + api + kepiting mini; `#pixel-playground`; seksi Codex di modal Pengaturan.
- `renderer/styles.css` — blok companion (patroli, bob, jump, heart, free/stacked/held, dozing/grumpy/landed, patroli kepiting, gaya Codex), motion-level, reduced-motion.
- `renderer/app.js` — hook `setProviderForSlot`, `HAE_PIXEL_COMPANION.init()`, wiring trigger codex, `renderCompanionCodex()`, listener `hae:companion-bond` (toast naik level).
- `scripts/test-companion-vm.js` (baru) — **48/48 tes lolos** di VM Electron (sprite 9 provider + kepiting, toggle, bond/codex, patroli, doze, poke/pet, drag/angkat/tumpuk/lempar, skenario kepiting→menara roboh, statis).
- `package.json` versi **belum** di-bump ke 0.4.3 (menunggu semua bagian v0.4.3 — kuota + Ceo-reply dari agen lain — selesai; orchestrator yang bump).

### Bug yang ditemukan & diperbaiki saat tes
- `setProvider` early-return saat provider sudah sama → SVG tidak pernah render; diperbaiki (render selalu saat SVG kosong).
- Window tes `show:false` → `document.hidden=true` sehingga tick + fisika diam; tes harus `show:true`.
- `jump()`/`showHeart()` balapan timer: timer lompatan lama menghapus lompatan baru → token per dock (`_pcJumpToken`/`_pcHeartToken`).
- Cek statis urutan script: `indexOf('app.js')` kena komentar baris 316 → cek tag `<script src=...>` lengkap.
- Asersi B5/B7: alas yang terlempar bisa langsung mendarat di barnya sendiri (cuHome=true) — bukti roboh yang benar adalah kolom hilang + tidak lagi `.stacked`.
