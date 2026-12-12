# Spesifikasi Animasi Ambient + Tepi + Logo

## Ambient

- **Badai Petir** — Kilat + hujan deras · 130 hujan · kilat 4–9 dtk · flash 120ms
- **Hujan** — Hujan tenang + riak · 110 hujan · 300 px/dtk
- **Salju** — Keping salju bergoyang · 90 keping · 25 px/dtk
- **Api / Bara** — Bara naik + nyala berdenyut · 70 bara · 60 px/dtk
- **Daun Gugur** — Daun jatuh berputar · 40 daun · 35 px/dtk
- **Gelembung** — Gelembung naik bergoyang · 60 gelembung · 30 px/dtk
- **Kunang-Kunang** — Kunang berkelip melayang · 45 kunang · kelip sinus
- **Aurora** — Pita cahaya bergelombang · 2 pita · 1 siklus/12 dtk
- **Kelopak Sakura** — Kelopak jatuh berputar · 45 kelopak · 22 px/dtk
- **Langit Bintang** — Bintang berkelip + meteor · 120 bintang · meteor 1×/14 dtk

## Tepi chat bar

- **Es Beku (Frost)** — Kristal es merambat dari sudut tepi bar seperti kaca membeku + garis bergelombang biru-putih di atas bar. Tumbuh 0→penuh 20 dtk, berkilau saat bekerja.
- **Api Membara** — Bara oranye naik di sepanjang tepi bar + garis pijar oranye berdenyut. Saat bekerja: bara 2× + garis lebih terang.
- **Petir Merambat** — Garis petir zig-zag merambat di atas bar + flash singkat acak tiap 4–9 dtk. Saat bekerja: 2× lebih sering.
- **Embun** — Tetes embun mengembun di tepi lalu meluncur pelan ke bawah. Saat bekerja: menetes lebih cepat.
- **Neon** — Garis neon gradien berdenyut halus di atas bar (pink→cyan). Saat bekerja: denyut lebih cepat + lebih terang.
- **Gelombang** — Garis bergelombang sinus bergerak pelan di atas bar. Saat bekerja: gelombang lebih tinggi + lebih cepat.

## Logo provider

- **Muse** — Percikan ✦ — berdenyut teal saat bekerja, berputar pelan saat idle.
- **Claude** — Asterisk ✳ — kelopak berputar halus saat bekerja, denyut saat mengetik.
- **Gemini** — Bintang 4 sisi ✦ — berkilau bergantian, berputar 360° saat ganti model.
- **GPT** — Simpul heksagonal — berputar lambat, berdenyut saat bekerja.
- **API Sendiri** — Kurung { } — berkedip seperti kursor kode saat bekerja.

## Tema chat (14)

- **Badai Petir** (THUNDERSTORM · GELAP) — ambient storm, tepi lightning, logo muse · Kilat menyambar acak tiap 4–9 dtk (flash 120ms + 2 gema); hujan 130 partikel turun 420 px/dtk. Saat agent bekerja: kilat 2× lebih sering + hujan lebih deras. Tepi: garis petir merambat di atas bar.
- **Hujan Rintik** (RAIN · GELAP) — ambient rain, tepi dew, logo gemini · Hujan 110 partikel turun 300 px/dtk + riak kecil di 'kaca'. Saat agent bekerja: hujan lebih deras. Tepi: embun mengembun & meluncur pelan.
- **Salju Tenang** (SNOW · TERANG) — ambient snow, tepi frost, logo claude · Salju 90 keping turun 25 px/dtk, bergoyang sinus. Saat agent bekerja: salju lebih rapat. Tepi: kristal es merambat dari sudut seperti kaca membeku.
- **Api Unggun** (FIRE · GELAP) — ambient fire, tepi fire, logo gpt · Bara 70 partikel naik 60 px/dtk, berkedip; nyala bawah berdenyut 1 siklus/6 dtk. Saat agent bekerja: api membesar + bara lebih banyak. Tepi: bara naik di sepanjang tepi bar.
- **Daun Gugur** (LEAVES · TERANG) — ambient leaves, tepi waves, logo api · Daun 40 helai jatuh 35 px/dtk sambil berputar. Saat agent bekerja: angin bertiup, daun lebih cepat. Tepi: garis gelombang lembut.
- **Gelembung** (BUBBLES · TERANG) — ambient bubbles, tepi waves, logo gemini · Gelembung 60 naik 30 px/dtk, bergoyang. Saat agent bekerja: gelembung lebih banyak + lebih cepat. Tepi: garis gelombang air.
- **Kunang-Kunang** (FIREFLIES · GELAP) — ambient fireflies, tepi neon, logo muse · Kunang 45 berkelip sinus, melayang pelan. Saat agent bekerja: kelip lebih cepat + lebih terang. Tepi: garis neon hijau berdenyut.
- **Aurora** (AURORA · GELAP) — ambient aurora, tepi waves, logo claude · 2 pita aurora bergelombang 1 siklus/12 dtk. Saat agent bekerja: pita lebih terang + bergerak lebih cepat. Tepi: garis gelombang aurora.
- **Sakura** (PETALS · TERANG) — ambient petals, tepi dew, logo gemini · Kelopak 45 jatuh 22 px/dtk, berputar pelan. Saat agent bekerja: kelopak lebih banyak. Tepi: embun pink meluncur.
- **Langit Bintang** (STARFIELD · GELAP) — ambient stars, tepi neon, logo gpt · Bintang 120 berkelip sinus; meteor 1×/14 dtk. Saat agent bekerja: meteor lebih sering. Tepi: garis neon biru berdenyut.
- **Es Beku** (FROST · TERANG) — ambient snow, tepi frost, logo claude · Salju 60 keping + kristal es tumbuh dari sudut tepi bar (0→penuh dalam 20 dtk, lalu diam). Saat agent bekerja: kristal berkilau. Tepi: FROST — kristal es merambat + garis bergelombang biru-putih.
- **Neon Malam** (NEON · GELAP) — ambient rain, tepi neon, logo api · Hujan neon 90 partikel + pantulan pink/cyan. Saat agent bekerja: neon lebih terang. Tepi: garis neon pink-cyan berdenyut.
- **Embun Pagi** (DEW · TERANG) — ambient leaves, tepi dew, logo muse · Daun 25 helai + tetes embun meluncur di tepi. Saat agent bekerja: embun menetes lebih cepat. Tepi: tetes embun mengembun & meluncur.
- **Magma** (MAGMA · GELAP) — ambient fire, tepi fire, logo gpt · Bara 90 naik 80 px/dtk + aliran lava berdenyut di bawah. Saat agent bekerja: lava lebih terang + bara 2×. Tepi: bara naik di tepi bar.

## Budget performa
- 1 canvas ambient (maks ~130 partikel) + 1 canvas tepi (maks ~40 partikel)
- rAF tunggal, 30fps cukup, pause saat hidden, reduced-motion: redup 25% + diam
- veil 80-88% di belakang teks, animasi tidak pernah menutupi pesan

