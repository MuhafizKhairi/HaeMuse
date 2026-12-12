#!/usr/bin/env python3
import pathlib, html
OUT = pathlib.Path.home()/"workspace/haemuse/v4-design/tema-tambahan.html"

themes = [
 dict(name="Sakura Shoujo", tag="GIRLY · ANIME · TERANG", vibe="Manga shoujo lembut: screentone titik, pita, kelopak jatuh — romantis tapi UI tetap bersih.",
  pal=[("#fff5f7","Pearl"),("#ffb7c5","Sakura"),("#e56b8c","Rose"),("#c4b5fd","Lavender"),("#5b3a44","Tinta plum")],
  typo="Quicksand 700 judul · Nunito body · mono angka", surface="Kartu putih mutiara, border rose 2px, radius 18–24px, bayangan pink lembut, screentone hanya di header/empty state",
  icon="Ikon garis bulat berujung pita/bintang, isi pastel (gaya sticker kawaii)", mascot="Hana, roh sakura chibi original: rambut pink sebahu, jepit kelopak, kimono mini — nongol di empty state & loading",
  anim="Kelopak jatuh pelan saat ganti tema, bubble pop lembut, sparkle kecil saat balasan selesai", mode="Terang (gelap: plum malam)",
  css=dict(bg="linear-gradient(150deg,#fff5f7,#ffe9f0 55%,#f3edff)",panel="#fffafd",side="#fff0f4",ink="#5b3a44",muted="#9a7180",acc="#e56b8c",acc2="#c4b5fd",border="#f0b9c9",bw="2px",rad="20px",shadow="0 14px 30px -14px rgba(229,107,140,.55)",btn="#e56b8c",btnink="#fff",bar="#e56b8c",font="'Quicksand','Segoe UI',sans-serif",deco="✿ ✿ ✿")),
 dict(name="Susu Stroberi", tag="GIRLY · COQUETTE · TERANG", vibe="Kafe stroberi susu: krem, blush, sage — feminin elegan, bukan pink di atas pink.",
  pal=[("#fff8f0","Krem susu"),("#f6c6d3","Blush"),("#d96c7b","Stroberi"),("#a8c3a0","Sage"),("#4a3436","Cokelat tinta")],
  typo="Serif elegan (Playfair) judul kecil · Nunito body", surface="Panel krem solid, border cokelat tipis, radius pill, bayangan hangat; motif stroberi mungil di sudut saja",
  icon="Ikon line cokelat dengan aksen daun sage (gaya coquette halus)", mascot="Berry, stroberi mungil berpita krem — stiker di pojok sidebar, ekspresi ganti sesuai status",
  anim="Gerak lambat & manis: fade-lembut, tombol membal kecil (squash 120ms)", mode="Terang saja",
  css=dict(bg="linear-gradient(160deg,#fff8f0,#fdeef0)",panel="#fffdf8",side="#fdf1e7",ink="#4a3436",muted="#9c7d7f",acc="#d96c7b",acc2="#a8c3a0",border="#e8cdbd",bw="1.5px",rad="22px",shadow="0 16px 32px -18px rgba(160,90,90,.5)",btn="#d96c7b",btnink="#fff",bar="#d96c7b",font="'Nunito','Segoe UI',sans-serif",deco="🍓 ♡ ♡")),
 dict(name="Neon Akihabara", tag="ANIME · CYBERPUNK · GELAP", vibe="Gang Akihabara malam hari: base gelap tenang, SATU neon pink + cyan hemat — energi wibu terkendali.",
  pal=[("#12101e","Malam kota"),("#1d1a30","Panel"),("#ff5d8f","Neon pink"),("#39d0d8","Cyan"),("#e8e6f5","Teks")],
  typo="Space Grotesk 700 · mono buat label/angka ala papan neon", surface="Panel gelap flat, border 1px ungu, glow hanya di elemen aktif/logo, scanline sangat tipis di latar",
  icon="Ikon neon-line menyala tipis (gaya chrome-neon), aktif = glow penuh", mascot="Rin, gadis kucing cyber original: hoodie hitam, headphone neon, ekor kabel — maskot loading & error",
  anim="Flicker neon sekali saat tema masuk, glitch 80ms saat error saja, sisanya tenang", mode="Gelap saja",
  css=dict(bg="linear-gradient(160deg,#12101e,#1a1430 60%,#101826)",panel="#1d1a30",side="#17142a",ink="#e8e6f5",muted="#9d97c4",acc="#ff5d8f",acc2="#39d0d8",border="#37315e",bw="1.5px",rad="14px",shadow="0 0 26px -8px rgba(255,93,143,.65)",btn="#ff5d8f",btnink="#1a0f18",bar="#39d0d8",font="'Space Grotesk','Segoe UI',sans-serif",deco="ネオン ✦ アキバ")),
 dict(name="Lo-fi Kamarku", tag="ANIME · LO-FI · TERANG/GELAP", vibe="Kamar sore hujan, lampu meja hangat, kucing tidur — tema sesi panjang paling aman buat mata.",
  pal=[("#f3e9d7","Kertas hangat"),("#e8b04b","Lampu meja"),("#7d8c6f","Sage jendela"),("#b5654d","Terracotta"),("#3e3428","Tinta cokelat")],
  typo="Nunito/Quicksand hangat · aksen tulisan tangan hanya label kecil", surface="Kertas bertekstur halus, border cokelat 2px, radius 16px, bayangan hangat miring seperti sore",
  icon="Ikon doodle garis cokelat (hand-drawn rapi), isi warna tanah", mascot="Mochi, kucing oranye gemuk original tidur di atas monitor — bangun & meregang saat ada balasan",
  anim="Gerak paling pelan: fade 300ms, hujan titik halus di latar (bisa dimatikan)", mode="Terang + gelap (lampu malam)",
  css=dict(bg="linear-gradient(160deg,#f6ecd9,#efe0c8)",panel="#fffaf0",side="#f3e6cf",ink="#3e3428",muted="#8a7a63",acc="#b5654d",acc2="#e8b04b",border="#d8c3a0",bw="2px",rad="16px",shadow="6px 8px 0 rgba(181,101,77,.25)",btn="#b5654d",btnink="#fff8ec",bar="#7d8c6f",font="'Nunito','Segoe UI',sans-serif",deco="☂ lo-fi ♪")),
 dict(name="Hologram Pelangi", tag="HOLOGRAM · IRIDESCENT · GELAP", vibe="Stiker hologram di casing laptop: kilau pelangi DIBATASI ke border & ikon, body flat gelap biar terbaca.",
  pal=[("#14161f","Flat gelap"),("#1e212e","Panel"),("#a8c8ff","Iridescent biru"),("#ffc8e8","Iridescent pink"),("#c8ffe0","Iridescent mint")],
  typo="Space Grotesk · label huruf kapital tracking lebar", surface="Panel flat gelap, border gradien iridescent 1.5px, kilau specular hairline di tepi atas kartu",
  icon="Ikon chrome-hologram (gradien pelangi lembut, bukan jreng)", mascot="Prisma, rubah kristal original tembus cahaya — muncul sebagai watermark empty state",
  anim="Kilau menyapu border saat hover, hue bergeser sangat pelan; hormati reduced-motion", mode="Gelap (terang: mutiara)",
  css=dict(bg="linear-gradient(150deg,#14161f,#191d2b)",panel="#1e212e",side="#181b27",ink="#eceef7",muted="#9aa1b8",acc="#a8c8ff",acc2="#ffc8e8",border="#4a5170",bw="1.5px",rad="16px",shadow="0 18px 36px -18px rgba(120,140,255,.55)",btn="linear-gradient(120deg,#a8c8ff,#ffc8e8,#c8ffe0)",btnink="#1c1e2a",bar="linear-gradient(90deg,#a8c8ff,#ffc8e8)",font="'Space Grotesk','Segoe UI',sans-serif",deco="✦ hologram ✦")),
 dict(name="Clay Gemoy 3D", tag="3D · CLAY · TERANG", vibe="Mainan clay empuk: tombol membal, sudut super bulat, bayangan dalam — playful tanpa render berat.",
  pal=[("#fdf6ec","Clay krem"),("#ffb59e","Peach clay"),("#8fd0c5","Mint clay"),("#f7d774","Kuning clay"),("#4a4038","Tinta lembut")],
  typo="Baloo/Nunito ExtraBold bulat · angka mono tetap", surface="Radius 24–28px, inner shadow atas (highlight) + bayangan bawah empuk, tanpa border keras",
  icon="Ikon clay 3D puffy (gaya clay set) — satu-satunya tema ikon benar-benar 3D", mascot="Pudding, slime clay original warna peach — memantul saat broadcast terkirim",
  anim="Squash & stretch: tombol tertekan membal 180ms, bubble masuk seperti jelly", mode="Terang saja",
  css=dict(bg="linear-gradient(160deg,#fdf6ec,#fdeee2)",panel="#fffdf7",side="#fdf0e0",ink="#4a4038",muted="#a08d7c",acc="#e8876b",acc2="#8fd0c5",border="#f2ddc8",bw="0px",rad="26px",shadow="inset 0 3px 0 #fff,0 16px 28px -14px rgba(200,140,90,.55)",btn="#ffb59e",btnink="#5a3a2a",bar="#8fd0c5",font="'Baloo 2','Nunito','Segoe UI',sans-serif",deco="● clay ●")),
 dict(name="Aurora Utara", tag="AURORA · MODERN · GELAP", vibe="Langit kutub: mesh gradien hijau-ungu sangat pelan di latar, panel kaca gelap — premium & tenang.",
  pal=[("#0d1420","Langit malam"),("#16202f","Panel kaca"),("#5eead4","Aurora hijau"),("#a78bfa","Aurora ungu"),("#e6edf7","Teks")],
  typo="Inter/Space Grotesk bersih · mono angka", surface="Panel semi-transparan blur ringan (satu lapis saja), border putih 10%, radius 18px",
  icon="Ikon line tipis putih dengan aksen aurora saat aktif", mascot="Tanpa maskot — bintang kecil & garis aurora jadi identitas (mode fokus)",
  anim="Aurora bergeser 20 detik sangat pelan, panel fade; blur dibatasi demi performa", mode="Gelap saja",
  css=dict(bg="radial-gradient(600px 300px at 20% 0%,rgba(94,234,212,.28),transparent),radial-gradient(700px 340px at 85% 10%,rgba(167,139,250,.30),transparent),linear-gradient(170deg,#0d1420,#101a2a)",panel="rgba(22,32,47,.92)",side="rgba(16,24,38,.94)",ink="#e6edf7",muted="#93a5bd",acc="#5eead4",acc2="#a78bfa",border="rgba(255,255,255,.16)",bw="1px",rad="18px",shadow="0 20px 40px -20px rgba(0,0,0,.7)",btn="#5eead4",btnink="#0b1a18",bar="#5eead4",font="'Inter','Segoe UI',sans-serif",deco="✦ aurora ✦")),
 dict(name="Y2K Krom", tag="Y2K · CHROME · TERANG", vibe="Tahun 2000 optimis: krom cair & gelembung, tapi krom hanya di logo/header — panel tetap flat terbaca.",
  pal=[("#e8e6f2","Silver lavender"),("#c9c9d6","Krom"),("#8ab6ff","Biru gelembung"),("#ffb3d9","Pink gelembung"),("#2b2b3a","Tinta")],
  typo="Archivo Black display kecil · Space Grotesk body", surface="Panel flat silver muda, header gradien krom, radius gelembung 20px, highlight glossy di tombol",
  icon="Ikon chrome-metalik (set chrome) dengan pantulan biru-pink", mascot="Boba, robot gelembung krom original bermata bintang — melayang di pojok",
  anim="Gelembung naik pelan di latar header, tombol glossy menyapu saat hover", mode="Terang (gelap: krom malam)",
  css=dict(bg="linear-gradient(150deg,#eceaf6,#dde8fb 55%,#fbe7f2)",panel="#f7f7fc",side="#e9eaf4",ink="#2b2b3a",muted="#7c7c92",acc="#5b8def",acc2="#e87fb5",border="#c9c9d6",bw="1.5px",rad="20px",shadow="0 16px 30px -16px rgba(90,100,160,.5)",btn="linear-gradient(180deg,#ffffff,#c9c9d6)",btnink="#2b2b3a",bar="#8ab6ff",font="'Space Grotesk','Segoe UI',sans-serif",deco="Y2K ○ ○")),
 dict(name="Pixel Arcade", tag="PIXEL · GAME · GELAP", vibe="Mesin arcade & RPG 16-bit: pixel hanya judul/badge, teks body tetap sans terbaca, grid 8px.",
  pal=[("#17142b","Ungu arcade"),("#221e3d","Panel"),("#ffd166","Koin emas"),("#6ee7a0","HP hijau"),("#f2f0ff","Teks")],
  typo="Press Start 2P hanya judul/badge kecil · Nunito body · mono angka", surface="Sudut kotak (radius 4px), border 2px, bayangan keras offset ala sprite, pola grid titik",
  icon="Ikon pixel-art 16×16 (set pixel), status = bar HP/MP", mascot="Koin, slime pixel original bermahkota kecil — loncat saat kuota reset",
  anim="Gerak steppy 8fps untuk maskot/badge, UI tetap halus 150ms", mode="Gelap (terang: Game Boy hijau)",
  css=dict(bg="linear-gradient(170deg,#17142b,#1d1836)",panel="#221e3d",side="#1b1733",ink="#f2f0ff",muted="#a49fd0",acc="#ffd166",acc2="#6ee7a0",border="#453e7a",bw="2px",rad="6px",shadow="6px 6px 0 rgba(0,0,0,.45)",btn="#ffd166",btnink="#2a2100",bar="#6ee7a0",font="'Nunito','Segoe UI',sans-serif",deco="▶ PIXEL ♥")),
 dict(name="Kertas Coretan", tag="ART · SCRAPBOOK · TERANG", vibe="Buku sketsa & scrapbook: washi tape, stiker, coretan pensil — maksimal 1–2 coretan per layar.",
  pal=[("#faf5ea","Kertas"),("#f2c14e","Washi kuning"),("#7fb5a8","Washi mint"),("#e07a5f","Pensil merah"),("#3d405b","Tinta pensil")],
  typo="Caveat hanya label/stiker · Nunito body bersih", surface="Kertas bergaris samar, kartu ditempel washi tape miring ±2°, border pensil tidak rata",
  icon="Ikon sketsa pensil (hand-drawn) dengan arsiran tipis", mascot="Coret, burung kertas origami original — terbang melintasi layar saat ganti tema",
  anim="Kartu masuk seperti ditempel (rotate settle), garis bawah digambar saat hover", mode="Terang saja",
  css=dict(bg="repeating-linear-gradient(0deg,#faf5ea 0 30px,#f3ead8 30px 31px)",panel="#fffdf6",side="#f7efdd",ink="#3d405b",muted="#8b8aa3",acc="#e07a5f",acc2="#7fb5a8",border="#ddd2ba",bw="1.5px",rad="10px",shadow="3px 5px 0 rgba(61,64,91,.18)",btn="#f2c14e",btnink="#4a3a00",bar="#7fb5a8",font="'Nunito','Segoe UI',sans-serif",deco="✎ scrapbook ✂")),
]

def mockup(t):
    c=t["css"]
    accts=[("CEO","82%","Bekerja",82),("AXIOM","64%","Diam",64),("AUREL","23%","Kuota tipis",23)]
    rows=""
    for i,(n,q,s,p) in enumerate(accts):
        rows+=f"""<div class="acct {'on' if i==0 else ''}"><div class="ava" style="background:{c['acc'] if i!=1 else c['acc2']}">{n[0]}</div>
        <div style="flex:1"><div class="aname">{n} <span class="qp">{q}</span></div><div class="astat">{s}</div>
        <div class="qbar"><i style="width:{p}%"></i></div></div></div>"""
    return f"""<div class="win" style="background:{c['bg']};color:{c['ink']};font-family:{c['font']}">
      <div class="side" style="background:{c['side']};border-right:{c['bw']} solid {c['border']}">
        <div class="logo"><span class="logob" style="background:{c['btn']};color:{c['btnink']};border-radius:calc({c['rad']} * .45)">H</span> HaeMuse</div>
        <div class="deco" style="color:{c['acc']}">{c['deco']}</div>{rows}
        <button class="add" style="border:{c['bw']} dashed {c['border']};color:{c['muted']};border-radius:{c['rad']}">+ Tambah akun</button>
      </div>
      <div class="main">
        <div class="top"><div><div class="title">Chat Utama</div><div class="sub2" style="color:{c['muted']}">3 akun · kuota gabungan <b class="mono">63%</b></div></div>
        <button class="send" style="background:{c['btn']};color:{c['btnink']};border-radius:{c['rad']};box-shadow:{c['shadow']}">Broadcast</button></div>
        <div class="bubble me" style="background:{c['acc']};color:#fff;border-radius:{c['rad']}">Bandingin ide tema v0.4.0 dong <span class="men">@CEO</span> <span class="men">@AXIOM</span></div>
        <div class="bubble them" style="background:{c['panel']};border:{c['bw']} solid {c['border']};border-radius:{c['rad']};box-shadow:{c['shadow']}"><b>CEO</b> · Sakura buat magnet pengguna baru, Lo-fi buat sesi panjang. <span style="color:{c['muted']}">12 dtk</span></div>
        <div class="bubble them" style="background:{c['panel']};border:{c['bw']} solid {c['border']};border-radius:{c['rad']};box-shadow:{c['shadow']}"><b>AXIOM</b> · Neon jangan lima warna. Satu aksen, sisanya tenang.</div>
        <div class="composer" style="background:{c['panel']};border:{c['bw']} solid {c['border']};border-radius:{c['rad']}"><span style="color:{c['muted']}">Tulis pesan… @ buat mention</span><span class="send2" style="background:{c['btn']};color:{c['btnink']}">➤</span></div>
      </div></div>"""

pages=[]
pages.append(f"""<div class="page cover"><span class="eyebrow">HaeMuse · Eksplorasi tema</span>
<h1>10 tema<br><span class="hl">tambahan.</span></h1>
<p class="sub">Di luar 6 tema yang sudah ada (Neo Brutal, Liquid Glass, Pastel Lembut, Tengah Malam, Senja, Klasik Bersih). Ada girly, jejepangan/anime, hologram, 3D clay, sampai pixel arcade — semua warna dijaga nggak jreng, layout &amp; skala tipe tetap sama, yang beda kulit, ikon, maskot, dan rasa geraknya.</p>
<div class="chips">{''.join(f'<span class="chip">{i+1}. {t["name"]}</span>' for i,t in enumerate(themes))}</div>
<div class="caption"><span><b>HaeMuse</b> — dibuat oleh Muhafiz Khairi</span><span>Mockup persetujuan · belum diimplementasikan</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Riset internet · 12 Des 2026</span><h2>Yang lagi tren, yang kita ambil.</h2>
<div class="grid2">
<div class="card"><h3>Permukaan 2026</h3><p>Glassmorphism/liquid glass masih dominan tapi mulai dikoreksi (kontras!); holographic/iridescent, aurora mesh gradient, dan chrome/liquid metal naik daun buat audiens Gen Z. Claymorphism matang jadi gaya playful anak muda. Pelajaran: efek kilau harus dibatasi, jangan semua permukaan.</p></div>
<div class="card"><h3>Anime &amp; kawaii</h3><p>UI kit visual-novel (itch.io) laris dengan gaya sticker: outline tebal, bayangan pop, palet sakura/lavender/mint. Shoujo manga: screentone, pita, sparkle, pink sakura #ffb7c5 di atas pearl white. Neon sakura = cyberpunk + kelopak, dua dunia wibu sekaligus.</p></div>
<div class="card"><h3>Girly yang elegan</h3><p>Feminin bukan cuma pink: warna hangat desaturasi (blush, mauve, sage, krem), bentuk membulat, serif anggun, gerak lembut. Coquette = pita + vintage; stroberi susu = kafe manis. Kontras teks tetap dijaga netral krem/cokelat.</p></div>
<div class="card"><h3>Retro &amp; art</h3><p>Y2K/cyberpunk revival: krom, gelembung, neon di base gelap, mono type — disiplin aksen biar terbaca. Scrapbook/hand-drawn/lo-fi/pixel masuk daftar playful-illustrated 2026: coretan, washi tape, suasana kamar lo-fi, sprite game.</p></div>
</div>
<p class="note" style="margin-top:22px">Sumber: techyheaven.com/ui-design-trends-2026 · empire-ui.com (41 gaya CSS) · trends.daisyui.com · designerdiscussion.com (Y2K &amp; cyberpunk) · stylekit.top (shoujo manga) · itch.io Pastel Pop VN UI Kit · vp0.com (feminine app design) · skillsui.app (cozy UI).</p>
<div class="caption"><span>Riset tren</span><span>Semua maskot di dokumen ini original</span></div></div>""")

for i,t in enumerate(themes):
    sw="".join(f'<span class="sw"><i style="background:{h}"></i>{n}<br><span class="mono">{h}</span></span>' for h,n in t["pal"])
    pages.append(f"""<div class="page"><span class="eyebrow">{i+1:02d} · {t['tag']}</span>
    <div class="thead"><h2>{t['name']}</h2><p class="vibe">{t['vibe']}</p></div>
    {mockup(t)}
    <div class="specs">
      <div class="spec"><b>Palet</b><div class="sws">{sw}</div></div>
      <div class="spec"><b>Tipografi</b><p>{t['typo']}</p><b>Permukaan</b><p>{t['surface']}</p></div>
      <div class="spec"><b>Ikon</b><p>{t['icon']}</p><b>Maskot</b><p>{t['mascot']}</p></div>
      <div class="spec"><b>Animasi</b><p>{t['anim']}</p><b>Mode</b><p>{t['mode']}</p></div>
    </div>
    <div class="caption"><span><b>{t['name']}</b></span><span>{i+3} / 13</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Kritik model + urutan bangun</span><h2>Mana duluan?</h2>
<p class="note" style="max-width:980px">Kritik dari <b>claude-fable-5.2</b> (bansos; opus-5.5 &amp; astra antre/timeout saat dicoba): tiga terkuat <b>Lo-fi Kamarku</b> (paling aman sesi panjang), <b>Sakura Shoujo</b> (magnet audiens perempuan, screentone dibatasi), <b>Neon Akihabara</b> (energi wibu tertinggi asal satu aksen). Rawan norak/capek mata: Hologram, Y2K Krom, Pixel, Susu Stroberi, Kertas Coretan, Clay — semua sudah dimitigasi di lembar temanya (kilau dibatasi, pixel cuma judul, pink ditambah netral, coretan maks 2, clay tanpa render 3D berat).</p>
<div class="rank">
<div class="rrow"><b>1</b><span>Lo-fi Kamarku</span><em>fondasi token aman, netral gender</em></div>
<div class="rrow"><b>2</b><span>Sakura Shoujo</span><em>girly + anime sekaligus</em></div>
<div class="rrow"><b>3</b><span>Neon Akihabara</span><em>tema wibu gelap</em></div>
<div class="rrow"><b>4</b><span>Aurora Utara</span><em>varian gelap premium</em></div>
<div class="rrow"><b>5–10</b><span>Susu Stroberi · Clay Gemoy 3D · Hologram Pelangi · Y2K Krom · Pixel Arcade · Kertas Coretan</span><em>menyusul sesuai pilihan Hafiz</em></div>
</div>
<p class="note">Pertanyaan buat Hafiz: tema mana yang wajib masuk v0.4.0, mana yang skip? Maskot Hana/Mochi/Rin oke? Tema girly cukup dua atau tambah satu lagi (mis. Lavender Dream)?</p>
<div class="caption"><span><b>HaeMuse</b> — 10 tema tambahan</span><span>13 / 13 · menunggu persetujuan</span></div></div>""")

css="""@page{size:1280px 820px;margin:0}*{box-sizing:border-box;margin:0;font-family:'Segoe UI',system-ui,sans-serif}
.page{width:1280px;height:820px;page-break-after:always;position:relative;overflow:hidden;background:#f6f1e7;background-image:radial-gradient(rgba(29,29,31,.12) 1.2px,transparent 1.3px);background-size:14px 14px;padding:36px 48px;color:#1d1d1f}
.cover{display:flex;flex-direction:column;justify-content:center}
.eyebrow{font-size:12px;font-weight:900;letter-spacing:.2em;text-transform:uppercase;background:#1d1d1f;color:#f6f1e7;display:inline-block;padding:5px 12px;transform:rotate(-1deg);align-self:flex-start}
h1{font-size:84px;font-weight:900;letter-spacing:-.03em;line-height:.95;margin:18px 0 12px}h1 .hl{background:#f4a259;padding:0 14px;border:3px solid #1d1d1f;box-shadow:6px 6px 0 #1d1d1f;display:inline-block;transform:rotate(-1deg)}
h2{font-size:42px;font-weight:900;letter-spacing:-.025em;line-height:1.02}
.sub{font-size:19px;font-weight:600;color:#5f5a52;max-width:820px;line-height:1.5}
.chips{display:flex;flex-wrap:wrap;gap:10px;margin-top:30px;max-width:1000px}
.chip{border:2.5px solid #1d1d1f;border-radius:999px;padding:8px 16px;font-weight:800;background:#fffdf7;box-shadow:3px 3px 0 #1d1d1f;font-size:15px}
.caption{position:absolute;bottom:22px;left:48px;right:48px;display:flex;justify-content:space-between;font-size:13px;font-weight:700;color:#5f5a52}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:26px}
.card{background:#fffdf7;border:3px solid #1d1d1f;border-radius:14px;box-shadow:7px 7px 0 #1d1d1f;padding:22px}
.card h3{font-size:22px;font-weight:900;margin-bottom:8px}.card p{font-size:15.5px;line-height:1.55;color:#45413a;font-weight:600}
.note{font-size:15px;font-weight:600;color:#5f5a52;line-height:1.55}
.thead{display:flex;align-items:baseline;gap:22px;margin:10px 0 14px}.vibe{font-size:16.5px;font-weight:600;color:#5f5a52;max-width:700px;line-height:1.4}
.win{display:flex;border-radius:18px;overflow:hidden;box-shadow:0 24px 48px -22px rgba(30,25,40,.5);height:398px}
.side{width:292px;padding:18px;display:flex;flex-direction:column;gap:11px;flex:none}
.logo{font-size:24px;font-weight:900}.logob{padding:2px 10px;display:inline-block}
.deco{font-size:13px;font-weight:800;letter-spacing:.06em}
.acct{display:flex;gap:11px;align-items:center;padding:11px 13px;border-radius:14px;background:rgba(127,127,160,.10)}
.acct.on{background:rgba(127,127,160,.20)}
.ava{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff;flex:none;font-size:18px}
.aname{font-weight:900;font-size:15px}.qp{float:right;font-family:ui-monospace,monospace}
.astat{font-size:12.5px;opacity:.75;font-weight:700}
.qbar{height:8px;border-radius:99px;background:rgba(127,127,160,.25);overflow:hidden;margin-top:6px}.qbar i{display:block;height:100%;background:currentColor;opacity:.85}
.add{background:transparent;padding:11px;font-weight:800;font-size:14px;cursor:pointer}
.main{flex:1;padding:20px 24px;display:flex;flex-direction:column;gap:13px}
.top{display:flex;justify-content:space-between;align-items:center}.title{font-size:27px;font-weight:900}.sub2{font-size:13.5px;font-weight:700}
.mono{font-family:ui-monospace,Menlo,monospace}
.send{border:0;padding:10px 20px;font-weight:900;font-size:14px}
.bubble{padding:13px 17px;max-width:600px;font-size:15.5px;line-height:1.5;font-weight:600}
.bubble.me{margin-left:auto}.men{background:rgba(255,255,255,.28);border-radius:6px;padding:0 7px;font-weight:900}
.composer{margin-top:auto;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;font-weight:600}
.send2{border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-weight:900}
.specs{display:grid;grid-template-columns:1.25fr 1fr 1fr .9fr;gap:18px;margin-top:18px}
.spec{background:#fffdf7;border:2.5px solid #1d1d1f;border-radius:12px;box-shadow:4px 4px 0 #1d1d1f;padding:11px 15px;font-size:12.5px;line-height:1.45}
.spec b{font-size:11px;letter-spacing:.14em;text-transform:uppercase}.spec p{font-weight:600;color:#45413a;margin:3px 0 9px}
.sws{display:flex;gap:9px;margin-top:8px}.sw{font-size:10.5px;font-weight:800;text-align:center;line-height:1.3}.sw i{display:block;width:44px;height:34px;border-radius:8px;border:2px solid #1d1d1f;margin-bottom:4px}
.rank{margin:26px 0;display:flex;flex-direction:column;gap:12px}
.rrow{display:flex;gap:18px;align-items:center;background:#fffdf7;border:2.5px solid #1d1d1f;border-radius:12px;box-shadow:4px 4px 0 #1d1d1f;padding:15px 20px;font-size:17px}
.rrow b{font-size:24px;font-weight:900;min-width:52px}.rrow span{font-weight:900}.rrow em{color:#5f5a52;font-weight:600;font-style:normal}
"""
OUT.write_text(f"<!doctype html><html lang='id'><head><meta charset='utf-8'><style>{css}</style></head><body>{''.join(pages)}</body></html>")
print("html", OUT, len(pages), "pages")
