# HaeMuse — 10 tema tambahan (eksplorasi 12 Des 2026)
Status: mockup persetujuan, BELUM diimplementasikan. Hafiz masih cari info animasi/tema, jangan build dulu.
PDF: ~/workspace/your_files/HaeMuse-Tema-Tambahan.pdf (13 halaman, 1,3 MB)
Mockup: tema-tambahan.html + build-tema.py · Kritik: tema-bansos-kritik.md

## 10 tema
1. Sakura Shoujo — girly+anime, screentone/pita/sparkle, maskot Hana (roh sakura chibi original), ikon sticker kawaii, terang.
2. Susu Stroberi — girly coquette kafe, krem/blush/sage, maskot Berry, ikon line cokelat, terang.
3. Neon Akihabara — anime cyberpunk terkendali, base gelap + 1 neon pink + cyan hemat, maskot Rin (gadis kucing cyber original), ikon neon-line, gelap.
4. Lo-fi Kamarku — anime lo-fi kertas hangat, maskot Mochi (kucing oranye original), ikon doodle, terang+gelap.
5. Hologram Pelangi — iridescent dibatasi border/ikon, body flat gelap, maskot Prisma (rubah kristal), ikon chrome-hologram, gelap.
6. Clay Gemoy 3D — clay puffy radius besar inner-shadow, maskot Pudding (slime clay), ikon clay 3D, terang.
7. Aurora Utara — mesh gradien hijau-ungu pelan, panel kaca gelap, tanpa maskot, ikon line tipis, gelap.
8. Y2K Krom — chrome/gelembung, krom hanya logo/header, maskot Boba (robot gelembung), ikon chrome-metalik, terang.
9. Pixel Arcade — RPG 16-bit, pixel hanya judul/badge, maskot Koin (slime pixel), ikon pixel-art, gelap.
10. Kertas Coretan — scrapbook washi tape maks 2 coretan/layar, maskot Coret (burung origami), ikon sketsa pensil, terang.
Semua maskot original, bukan karakter berhak cipta. Warna dijaga tidak jreng; layout/skala tipe sama seperti v2.

## Riset (browser.search 12 Des 2026)
- Tren 2026: glass/liquid glass dominan tapi dikoreksi kontras; holographic/iridescent, aurora, chrome naik; claymorphism playful. (techyheaven, empire-ui, daisyui trends, gezar)
- Anime/kawaii: VN UI kit sticker outline tebal palet sakura/lavender/mint (itch.io Pastel Pop); shoujo screentone+pita+sparkle pink #ffb7c5 (stylekit); neon sakura cyberpunk+kelopak.
- Girly elegan: warna hangat desaturasi, membulat, serif, gerak lembut (vp0); coquette pita vintage; cozy hand-drawn outline cokelat (skillsui).
- Retro/art: Y2K krom/gelembung + cyberpunk neon disiplin aksen (designerdiscussion); scrapbook/hand-drawn/lo-fi/pixel/kawaii di playful-illustrated (daisyui).

## Model bansos
- claude-opus-5.5: timeout 524 (brief panjang). claude-fable-5.2: 503 lalu sukses kritik ringkas. gpt-6.3-astra: 503 queue. gpt-6.2-sol: timeout 524.
- Kritik fable-5.2: terkuat Lo-fi Kamarku > Sakura Shoujo > Neon Akihabara; Aurora aman tapi kurang karakter. Rawan: Hologram/Y2K/Pixel/Susu Stroberi/Kertas/Clay — mitigasi sudah masuk lembar tema. Urutan bangun: Lo-fi, Sakura, Neon, Aurora, sisanya menyusul.
- Privasi: ke bansos hanya brief desain generik, tanpa logika/kode/data pribadi. Jauh di bawah 20 RPM.

## Pertanyaan buat Hafiz
Tema mana wajib masuk v0.4.0 / mana skip? Maskot Hana/Mochi/Rin oke? Girly cukup dua atau tambah Lavender Dream?
