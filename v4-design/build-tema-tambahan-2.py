#!/usr/bin/env python3
"""Katalog PDF rancangan 8 tema TAMBAHAN HaeMuse gaya wallpaper ASCII animasi.
Referensi: TikTok @dennnskiee (12 Des 2026) -> mod Antigravity ASCII wallpapers
erlttt0/antigravity-ascii-wallpapers (MIT). Video ini menampilkan BANYAK tema
dari repo yang sama — 8 tema di bawah diambil dari daftar 56 tema repo,
berbeda dari 5 tema ASCII pertama (Hujan Digital, Kolam Koi, Aurora, Sakura,
Gang Neon) dan dari 6 tema bawaan. DESIGN ONLY — belum di kode.
Pola mengikuti v4-design/build-tema-tiktok.py (Playwright Chromium)."""
import asyncio, pathlib, random

OUT_HTML = pathlib.Path.home() / "workspace/haemuse/v4-design/tema-tambahan-2.html"
OUT_PDF = pathlib.Path.home() / "workspace/your_files/HaeMuse-Tema-Tambahan-2.pdf"

def ascii_art(seed, chars, rows=9, cols=46):
    r = random.Random(seed)
    return "\n".join("".join(r.choice(chars) for _ in range(cols)) for _ in range(rows))

themes = [
 dict(id="ember", name="Perapian Ember", tag="EMBER HEARTH · GELAP",
  src="Inspirasi: Ember Hearth — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Api unggun di malam hari: bara oranye menyala pelan, asap naik tipis. Paling hangat dan paling 'rumah' — cocok buat sesi kerja malam yang panjang.",
  pal_d=[("#120b08","Latar"),("#24130b","Panel"),("#ff7b29","Api"),("#ffb25e","Bara"),("#fff2e6","Teks")],
  pal_l=[("#fff3e8","Latar"),("#ffffff","Panel"),("#c2410c","Api"),("#ea580c","Bara"),("#3d1e0e","Teks")],
  icon="Brutal (set Neo Brutal) — tebal hangat, seperti bara",
  glyph="Bara naik ▲◆·° + asap ~ tipis, gerak vertikal pelan",
  anim="Bara naik 8–14 px/dtk, sesekali berkedip terang. Saat agent bekerja: api membesar, bara lebih banyak.",
  adapt="Mode gelap utama; terang = api siang (oranye didalami di atas krem). Oranye dipakai hemat: aksen + tombol saja.",
  css=dict(bg="#120b08",panel="rgba(36,19,11,.88)",side="rgba(18,11,8,.92)",ink="#fff2e6",muted="#c7a48e",acc="#ff7b29",acc2="#ffb25e",border="rgba(255,123,41,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#ff7b29",btnink="#120b08",bar="#ff7b29",font="'Segoe UI',system-ui,sans-serif",deco="▲ ember ▲"),
  art=ascii_art(71, " ▲◆·°~")),
 dict(id="nebula", name="Nebula Dalam", tag="DEEP NEBULA · GELAP",
  src="Inspirasi: Deep Nebula — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Luar angkasa ungu: kabut bintang berputar pelan di kegelapan. Paling 'kosmos' — dalam, tenang, dan bikin betah menatap layar.",
  pal_d=[("#060714","Latar"),("#140b29","Panel"),("#7b4dff","Nebula"),("#a78bfa","Ungu"),("#eef1ff","Teks")],
  pal_l=[("#f1f0ff","Latar"),("#ffffff","Panel"),("#6d28d9","Nebula"),("#7c3aed","Ungu"),("#1e1b3a","Teks")],
  icon="Chrome (set Tengah Malam) — metalik dingin, nyambung sama langit malam",
  glyph="Bintang ✦·° + kabut ∿∼ berputar pelan",
  anim="Kabut berputar 1 siklus/16 dtk; bintang berkelip acak. Saat agent bekerja: nebula berdenyut lebih terang.",
  adapt="Mode gelap utama; terang = nebula pucat di langit pagi. Ungu dibatasi 2 tingkat supaya tidak jreng.",
  css=dict(bg="#060714",panel="rgba(20,11,41,.88)",side="rgba(6,7,20,.92)",ink="#eef1ff",muted="#9ea5d1",acc="#7b4dff",acc2="#a78bfa",border="rgba(123,77,255,.32)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#7b4dff",btnink="#ffffff",bar="#a78bfa",font="'Segoe UI',system-ui,sans-serif",deco="✦ nebula ✦"),
  art=ascii_art(72, " ✦·°∿∼")),
 dict(id="frozen", name="Kristal Beku", tag="FROZEN CRYSTAL · TERANG",
  src="Inspirasi: Frozen Crystal — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Es biru muda: kristal dan salju berkilau di atas putih dingin. Paling bersih dan paling 'dingin' — tema terang yang tidak silau.",
  pal_d=[("#0a1a28","Latar"),("#10283a","Panel"),("#7bc0eb","Es"),("#bfe3f7","Kilau"),("#e8f4fc","Teks")],
  pal_l=[("#eef6fc","Latar"),("#ffffff","Panel"),("#0284c7","Es"),("#0ea5e9","Kilau"),("#1b354a","Teks")],
  icon="Liquid (set Liquid Glass) — kaca dingin, nyambung sama es",
  glyph="Kristal ❄✦◇ jatuh pelan seperti salju",
  anim="Kristal jatuh 1×/2 dtk, kilau berkedip acak. Saat agent bekerja: salju turun lebih deras.",
  adapt="Mode terang utama; gelap = es malam (biru pucat di atas navy). Biru dipakai sebagai aksen, bukan banjir.",
  css=dict(bg="#eef6fc",panel="rgba(255,255,255,.88)",side="rgba(227,240,250,.95)",ink="#1b354a",muted="#4e6f87",acc="#0284c7",acc2="#0ea5e9",border="rgba(2,132,199,.30)",bw="1px",rad="16px",shadow="0 10px 26px rgba(2,132,199,.14)",btn="#0284c7",btnink="#ffffff",bar="#0284c7",font="'Segoe UI',system-ui,sans-serif",deco="❄ kristal ❄"),
  art=ascii_art(73, " ❄✦◇·°")),
 dict(id="matcha", name="Uap Matcha", tag="MATCHA STEAM · TERANG",
  src="Inspirasi: Matcha Steam — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Teh hijau hangat: uap naik pelan di atas kertas krem, daun matcha mengambang. Paling kalem dan paling 'kafe Jepang' — adem buat mata seharian.",
  pal_d=[("#141a12","Latar"),("#1e2a1c","Panel"),("#9ec288","Matcha"),("#c9e0b8","Daun"),("#eef3e6","Teks")],
  pal_l=[("#f4f1e6","Latar"),("#ffffff","Panel"),("#4d7c3a","Matcha"),("#65a30d","Daun"),("#293323","Teks")],
  icon="Line (set Klasik Bersih) — garis tipis hijau, seperti seduhan teh",
  glyph="Uap naik ~≈∿ + daun ❀· mengambang pelan",
  anim="Uap naik 1 siklus/8 dtk, daun melayang turun pelan. Saat agent bekerja: uap lebih tebal.",
  adapt="Mode terang utama; gelap = matcha malam (hijau pucat di atas hijau gelap). Hijau dipakai lembut, tidak neon.",
  css=dict(bg="#f4f1e6",panel="rgba(255,255,255,.88)",side="rgba(236,232,218,.95)",ink="#293323",muted="#5d6b53",acc="#4d7c3a",acc2="#65a30d",border="rgba(77,124,58,.30)",bw="1px",rad="16px",shadow="0 10px 26px rgba(41,51,35,.12)",btn="#4d7c3a",btnink="#ffffff",bar="#4d7c3a",font="'Segoe UI',system-ui,sans-serif",deco="~ matcha ~"),
  art=ascii_art(74, " ~≈∿·°")),
 dict(id="pagoda", name="Pagoda Bulan", tag="MOONLIT PAGODA · GELAP",
  src="Inspirasi: Moonlit Pagoda — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Pagoda di bawah bulan purnama: atap bertingkat + bulan emas di langit ungu gelap. Paling 'Jepang klasik' — megah tapi tenang.",
  pal_d=[("#0e0814","Latar"),("#1f1021","Panel"),("#ffbe55","Bulan"),("#c084fc","Langit"),("#fcf2e8","Teks")],
  pal_l=[("#fdf6ec","Latar"),("#ffffff","Panel"),("#b45309","Bulan"),("#7e22ce","Langit"),("#2a1a2e","Teks")],
  icon="Gloss (set Senja) — hangat keemasan, nyambung sama bulan",
  glyph="Atap pagoda ▲▲▲ + bulan ☾ + lentera ✦",
  anim="Bulan naik-turun halus 1 siklus/20 dtk; lentera berkedip pelan. Saat agent bekerja: lentera menyala lebih terang.",
  adapt="Mode gelap utama; terang = pagoda pagi (emas didalami di atas krem). Emas dipakai sebagai aksen, bukan banjir.",
  css=dict(bg="#0e0814",panel="rgba(31,16,33,.88)",side="rgba(14,8,20,.92)",ink="#fcf2e8",muted="#bfa1b5",acc="#ffbe55",acc2="#c084fc",border="rgba(255,190,85,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#ffbe55",btnink="#0e0814",bar="#ffbe55",font="'Segoe UI',system-ui,sans-serif",deco="☾ pagoda ☾"),
  art=ascii_art(75, " ▲☾✦·°")),
 dict(id="biolum", name="Ombak Biolum", tag="BIOLUM WAVES · GELAP",
  src="Inspirasi: Biolum Waves — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Laut bercahaya di malam hari: gelombang cyan menyala saat pecah, titik plankton berkilau. Paling 'laut dalam' — gelap tapi hidup.",
  pal_d=[("#040c18","Latar"),("#082438","Panel"),("#1cc8e8","Ombak"),("#38f6ff","Kilau"),("#e4f8ff","Teks")],
  pal_l=[("#e8f6fb","Latar"),("#ffffff","Panel"),("#0891b2","Ombak"),("#06b6d4","Kilau"),("#0a2e3d","Teks")],
  icon="Liquid (set Liquid Glass) — kaca air, nyambung sama ombak",
  glyph="Gelombang ~≈∿ + titik cahaya ✦ berkilau",
  anim="Gelombang bergulung 1 siklus/10 dtk; titik cahaya berkedip acak. Saat agent bekerja: ombak berdenyut lebih cepat.",
  adapt="Mode gelap utama; terang = laut pagi (cyan didalami di atas putih biru). Cyan dipakai sebagai aksen, bukan banjir.",
  css=dict(bg="#040c18",panel="rgba(8,36,56,.88)",side="rgba(4,12,24,.92)",ink="#e4f8ff",muted="#8ec0d6",acc="#1cc8e8",acc2="#38f6ff",border="rgba(28,200,232,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#1cc8e8",btnink="#040c18",bar="#1cc8e8",font="'Segoe UI',system-ui,sans-serif",deco="~ biolum ~"),
  art=ascii_art(76, " ~≈∿✦·°")),
 dict(id="express", name="Kereta Tengah Malam", tag="MIDNIGHT EXPRESS · GELAP",
  src="Inspirasi: Midnight Express — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Jendela kereta malam: lampu kuning hangat lewat, kota gelap melintas pelan. Paling 'perjalanan' — nostalgia, tenang, dan sinematik.",
  pal_d=[("#090b1a","Latar"),("#16132b","Panel"),("#ffc857","Lampu"),("#f59e0b","Kota"),("#f7f3eb","Teks")],
  pal_l=[("#f6f3ec","Latar"),("#ffffff","Panel"),("#b45309","Lampu"),("#d97706","Kota"),("#1c1a2e","Teks")],
  icon="Chrome (set Tengah Malam) — metalik dingin, nyambung sama rel baja",
  glyph="Rel ═─ + jendela ▓▒░ + lampu ✦ lewat horizontal",
  anim="Lampu kota melintas horizontal 1×/3 dtk. Saat agent bekerja: kereta 'melaju' — lampu lebih cepat.",
  adapt="Mode gelap utama; terang = kereta pagi (kuning didalami di atas krem). Kuning dipakai sebagai aksen hangat.",
  css=dict(bg="#090b1a",panel="rgba(22,19,43,.88)",side="rgba(9,11,26,.92)",ink="#f7f3eb",muted="#a4a3c7",acc="#ffc857",acc2="#f59e0b",border="rgba(255,200,87,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#ffc857",btnink="#090b1a",bar="#ffc857",font="'Segoe UI',system-ui,sans-serif",deco="═ kereta ═"),
  art=ascii_art(77, " ═─▓▒░✦")),
 dict(id="washi", name="Kertas Washi", tag="KYOTO WASHI · TERANG",
  src="Inspirasi: Kyoto Washi — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Kertas Jepang: serat halus + bayangan lipatan di atas krem hangat. Paling minimal dan paling 'kertas' — hampir tanpa animasi, justru itu tenangnya.",
  pal_d=[("#171915","Latar"),("#20241f","Panel"),("#9db09f","Serat"),("#c9d4c5","Lipatan"),("#f0efe8","Teks")],
  pal_l=[("#f5f2eb","Latar"),("#ffffff","Panel"),("#4d5c48","Serat"),("#6b7a66","Lipatan"),("#262924","Teks")],
  icon="Line (set Klasik Bersih) — garis tipis, seperti serat kertas",
  glyph="Serat ▓▒░ halus + bayangan lipatan, nyaris statis",
  anim="Hampir diam: serat bergeser 1 px/5 dtk, bayangan lipatan bergerak saat jendela di-resize. Paling hemat baterai.",
  adapt="Mode terang utama; gelap = washi malam (abu-hijau di atas hitam hangat). Tema paling tenang dari 8 — cocok buat yang gampang bosan sama animasi.",
  css=dict(bg="#f5f2eb",panel="rgba(255,255,255,.88)",side="rgba(238,234,224,.95)",ink="#262924",muted="#61665d",acc="#4d5c48",acc2="#6b7a66",border="rgba(77,92,72,.30)",bw="1px",rad="16px",shadow="0 10px 26px rgba(38,41,36,.12)",btn="#4d5c48",btnink="#ffffff",bar="#4d5c48",font="'Segoe UI',system-ui,sans-serif",deco="▓ washi ▓"),
  art=ascii_art(78, " ▓▒░·°")),
]

def mockup(t):
    c = t["css"]
    return f"""<div class="win" style="background:{c['bg']};color:{c['ink']};border:2px solid {c['border']}">
    <div class="ascii" style="color:{c['acc']};opacity:.28">{t['art']}</div>
    <div class="side" style="background:{c['side']}">
      <div class="logo">Hae<span class="logob" style="background:{c['acc']};color:{c['btnink']}">Muse</span></div>
      <div class="deco" style="color:{c['acc2']}">{c['deco']}</div>
      <div class="acct on" style="border:1.5px solid {c['border']}"><div class="ava" style="background:{c['acc']};color:{c['btnink']}">C</div><div><div class="aname">Muse Ceo <span class="qp" style="color:{c['acc']}">63%</span></div><div class="astat">● Bekerja</div><div class="qbar"><i style="width:63%;background:{c['bar']}"></i></div></div></div>
      <div class="acct" style="border:1.5px solid {c['border']}"><div class="ava" style="background:{c['acc2']};color:{c['btnink']}">A</div><div><div class="aname">Muse Axiom <span class="qp" style="color:{c['acc']}">41%</span></div><div class="astat">○ Diam · 12 mnt lalu</div><div class="qbar"><i style="width:41%;background:{c['bar']}"></i></div></div></div>
      <div class="acct" style="border:1.5px solid {c['border']}"><div class="ava" style="background:{c['acc']};color:{c['btnink']}">⚡</div><div><div class="aname">API Bansos <span class="qp" style="color:{c['acc']}">$0.02</span></div><div class="astat">● Bekerja · opus-5.5</div></div></div>
      <button class="add" style="border:2px dashed {c['border']};color:{c['ink']}">+ Tambah akun</button>
    </div>
    <div class="main" style="background:{c['panel']}">
      <div class="top"><div><div class="title">Chat Utama</div><div class="sub2" style="color:{c['muted']}">3 akun · {t['name']}</div></div><button class="send" style="background:{c['btn']};color:{c['btnink']}">⟡ Broadcast</button></div>
      <div class="bubble" style="background:{c['panel']};border:1.5px solid {c['border']}"><span class="men" style="background:{c['acc']};color:{c['btnink']}">@Ceo</span> tolong rangkum rencana v0.4.0 hari ini</div>
      <div class="bubble me" style="background:{c['acc']};color:{c['btnink']}">Siap — 8 tema baru gaya wallpaper ASCII sudah dirancang, tinggal kamu setujui.</div>
      <div class="composer" style="border:2px solid {c['border']}"><span>Tulis pesan… <span style="color:{c['acc']}">@</span> untuk mention akun</span><span class="send2" style="background:{c['btn']};color:{c['btnink']}">➤</span></div>
    </div></div>"""

pages = []
pages.append(f"""<div class="page cover"><span class="eyebrow">HaeMuse · v0.4.0 · Rancangan tema — belum di kode</span>
<h1>8 tema lagi,<br><span class="hl">biar nggak bosen.</span></h1>
<p class="sub">Referensi: video TikTok <b>@dennnskiee</b> — mod background Antigravity yang sama seperti video sebelumnya (<span class="mono">github.com/erlttt0/antigravity-ascii-wallpapers</span>, MIT, 110 tema), tapi video ini menampilkan <b>lebih banyak tema</b> dari repo itu. Delapan tema di bawah diambil dari daftar 56 tema repo — semuanya beda dari 5 tema ASCII pertama dan dari 6 tema bawaan. Latar ASCII animasi, panel tetap solid, teks selalu kontras.</p>
<div class="chips">{''.join(f'<span class="chip">{i+1}. {t["name"]}</span>' for i,t in enumerate(themes))}</div>
<div class="caption"><span><b>HaeMuse</b> — dibuat oleh Muhafiz Khairi</span><span>12 Des 2026 · rancangan saja, belum diimplementasikan</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Analisis referensi</span><h2>Videonya: satu repo, banyak tema.</h2>
<div class="grid2">
<div class="card"><h3>Videonya</h3><p>Video TikTok <span class="mono">@dennnskiee</span> (37 detik) — deskripsi: <i>“github.com/erlttt0/antigravity-ascii-wallpapers ni GitHub nya”</i>. Isinya: layar Antigravity yang picker temanya diganti-ganti terus — teal gelap, hijau hutan, mint terang, navy, ungu senja, magenta, coklat gelap, biru malam — masing-masing wallpaper hidup dari karakter teks.</p></div>
<div class="card"><h3>Repo yang sama, tema yang lain</h3><p>Video sebelumnya (@hneoz) menunjukkan 5 tema pertama. Video ini menunjukkan <b>lebih banyak</b> dari daftar 56 tema di <span class="mono">ascii-wallpapers.js</span>: ada api unggun, nebula, es, matcha, pagoda, laut bercahaya, kereta malam, sampai kertas washi. Semuanya satu gaya: adegan hidup dari glyph, 30 fps, bereaksi saat agent bekerja.</p></div>
<div class="card"><h3>Yang dicuri untuk HaeMuse</h3><p>1) Latar ASCII animasi di balik seluruh aplikasi. 2) Picker tema dengan pratinjau hidup + pencarian. 3) Reactivity: animasi merespons status akun. 4) Kontrol Pause/intensitas/glyph. 5) <b>Variasi suasana</b>: 8 tema ini sengaja dipilih beda-beda mood — hangat, kosmos, dingin, kalem, klasik, laut, perjalanan, minimal — supaya ganti tema terasa seperti ganti suasana, bukan ganti warna doang.</p></div>
<div class="card"><h3>Yang TIDAK dicuri</h3><p>Tema planet-planet (Mercury–Neptune) dan tema logo Antigravity — terlalu generik dan tidak ada hubungannya sama HaeMuse. Juga bukan patch file aplikasi orang lain — ini tema bawaan HaeMuse, dibangun di renderer Electron sendiri.</p></div>
</div>
<div class="grid2" style="margin-top:20px">
<div class="card"><h3>Aturan keterbacaan (wajib, sama seperti batch 1)</h3><p>Veil 80–88% di belakang semua teks. Animasi hanya di latar, tidak pernah di dalam bubble chat. Pause saat jendela tersembunyi, hormati reduced-motion. Kontras teks ≥ 4.5:1 di terang &amp; gelap.</p></div>
<div class="card"><h3>Total tema kalau semua disetujui</h3><p>6 bawaan + 5 ASCII batch 1 + 8 ASCII batch 2 = <b>19 tema</b>. Saran: jangan semua masuk v0.4.0 — pilih 3–4 terkuat dari batch ini, sisanya simpan buat update berikutnya biar ada yang ditunggu.</p></div>
</div>
<div class="caption"><span>Referensi: TikTok @dennnskiee · github.com/erlttt0/antigravity-ascii-wallpapers (MIT)</span><span>2 / 11</span></div></div>""")

for i, t in enumerate(themes):
    def sws(pal):
        return "".join(f'<span class="sw"><i style="background:{h}"></i>{n}<br><span class="mono">{h}</span></span>' for h, n in pal)
    pages.append(f"""<div class="page"><span class="eyebrow">{i+1:02d} · {t['tag']}</span>
    <div class="thead"><h2>{t['name']}</h2><p class="vibe">{t['vibe']}</p></div>
    {mockup(t)}
    <div class="specs">
      <div class="spec"><b>Palet gelap</b><div class="sws">{sws(t['pal_d'])}</div><b>Palet terang</b><div class="sws">{sws(t['pal_l'])}</div></div>
      <div class="spec"><b>Sumber</b><p class="mono">{t['src']}</p><b>Glyph</b><p>{t['glyph']}</p></div>
      <div class="spec"><b>Gaya ikon</b><p>{t['icon']}</p><b>Animasi</b><p>{t['anim']}</p><b>Adaptasi HaeMuse</b><p>{t['adapt']}</p></div>
    </div>
    <div class="caption"><span><b>{t['name']}</b> · mockup layar utama (latar ASCII statis di PDF — animasi jalan di aplikasi)</span><span>{i+3} / 11</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Penutup · status &amp; langkah berikut</span><h2>Rancangan selesai. Belum di kode.</h2>
<div class="grid2">
<div class="card"><h3>Yang dirancang</h3><p>8 tema gaya wallpaper ASCII batch 2: <b>Perapian Ember, Nebula Dalam, Kristal Beku, Uap Matcha, Pagoda Bulan, Ombak Biolum, Kereta Tengah Malam, Kertas Washi</b> — masing-masing terang &amp; gelap, token palet (palet gelap diambil dari nilai asli repo), glyph, animasi, gaya ikon, dan aturan keterbacaan.</p></div>
<div class="card"><h3>Rekomendasi masuk v0.4.0</h3><p>Terkuat &amp; paling beda dari yang sudah ada: <b>Perapian Ember</b> (satu-satunya hangat api), <b>Nebula Dalam</b> (kosmos ungu), <b>Kristal Beku</b> (terang dingin), <b>Pagoda Bulan</b> (Jepang klasik). Sisanya — Matcha, Biolum, Express, Washi — simpan buat update v0.4.x biar ada alasan update lagi.</p></div>
<div class="card"><h3>Implementasi nanti (butuh persetujuan PDF ini)</h3><p>Canvas ASCII di belakang <span class="mono">renderer</span> (1 file <span class="mono">ascii-bg.js</span>), token 8 tema, picker dengan pratinjau hidup, kontrol Pause/intensitas/glyph, reactivity ke status akun, dan veil keterbacaan. Estimasi: 1 file baru + token + picker — tanpa mengubah logika akun/chat.</p></div>
<div class="card"><h3>Pertanyaan buat Hafiz</h3><p>Tema mana yang masuk v0.4.0 (semua 8, atau 3–4 terkuat)? Ada yang mau diganti suasananya? Picker tema mau pakai pratinjau hidup atau statis?</p></div>
</div>
<p class="note" style="margin-top:22px">Kredit: referensi mod <span class="mono">erlttt0/antigravity-ascii-wallpapers</span> (MIT) — yang dipakai hanya konsep, nama adegan, dan nilai palet sebagai inspirasi; glyph, token terang/gelap, dan implementasi HaeMuse dibuat sendiri. Video: TikTok @dennnskiee, 12 Des 2026.</p>
<div class="caption"><span><b>HaeMuse</b> — 8 tema wallpaper ASCII batch 2</span><span>11 / 11 · rancangan, belum di kode</span></div></div>""")

css = """@page{size:1280px 820px;margin:0}*{box-sizing:border-box;margin:0;font-family:'Segoe UI',system-ui,sans-serif}
.page{width:1280px;height:820px;page-break-after:always;position:relative;overflow:hidden;background:#f6f1e7;background-image:radial-gradient(rgba(29,29,31,.12) 1.2px,transparent 1.3px);background-size:14px 14px;padding:36px 48px;color:#1d1d1f}
.cover{display:flex;flex-direction:column;justify-content:center}
.eyebrow{font-size:12px;font-weight:900;letter-spacing:.2em;text-transform:uppercase;background:#1d1d1f;color:#f6f1e7;display:inline-block;padding:5px 12px;transform:rotate(-1deg);align-self:flex-start}
h1{font-size:84px;font-weight:900;letter-spacing:-.03em;line-height:.95;margin:18px 0 12px}h1 .hl{background:#f4a259;padding:0 14px;border:3px solid #1d1d1f;box-shadow:6px 6px 0 #1d1d1f;display:inline-block;transform:rotate(-1deg)}
h2{font-size:42px;font-weight:900;letter-spacing:-.025em;line-height:1.02}
.sub{font-size:19px;font-weight:600;color:#5f5a52;max-width:860px;line-height:1.5}
.chips{display:flex;flex-wrap:wrap;gap:10px;margin-top:30px;max-width:1000px}
.chip{border:2.5px solid #1d1d1f;border-radius:999px;padding:8px 16px;font-weight:800;background:#fffdf7;box-shadow:3px 3px 0 #1d1d1f;font-size:15px}
.caption{position:absolute;bottom:22px;left:48px;right:48px;display:flex;justify-content:space-between;font-size:13px;font-weight:700;color:#5f5a52}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:26px}
.card{background:#fffdf7;border:3px solid #1d1d1f;border-radius:14px;box-shadow:7px 7px 0 #1d1d1f;padding:22px}
.card h3{font-size:22px;font-weight:900;margin-bottom:8px}.card p{font-size:15.5px;line-height:1.55;color:#45413a;font-weight:600}
.note{font-size:15px;font-weight:600;color:#5f5a52;line-height:1.55}
.thead{display:flex;align-items:baseline;gap:22px;margin:10px 0 14px}.vibe{font-size:16.5px;font-weight:600;color:#5f5a52;max-width:700px;line-height:1.4}
.win{display:flex;border-radius:18px;overflow:hidden;box-shadow:0 24px 48px -22px rgba(30,25,40,.5);height:368px;position:relative}
.ascii{position:absolute;inset:0;font-family:ui-monospace,Menlo,monospace;font-size:15px;line-height:1.5;white-space:pre;padding:14px 18px;pointer-events:none;overflow:hidden}
 .side{width:292px;padding:14px 18px;display:flex;flex-direction:column;gap:9px;flex:none;position:relative;z-index:1}
.logo{font-size:24px;font-weight:900}.logob{padding:2px 10px;display:inline-block}
.deco{font-size:13px;font-weight:800;letter-spacing:.06em}
.acct{display:flex;gap:11px;align-items:center;padding:9px 13px;border-radius:14px;background:rgba(127,127,160,.10)}
.acct.on{background:rgba(127,127,160,.20)}
.ava{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff;flex:none;font-size:18px}
.aname{font-weight:900;font-size:15px}.qp{float:right;font-family:ui-monospace,monospace}
.astat{font-size:12.5px;opacity:.75;font-weight:700}
.qbar{height:8px;border-radius:99px;background:rgba(127,127,160,.25);overflow:hidden;margin-top:6px}.qbar i{display:block;height:100%;background:currentColor;opacity:.85}
.add{background:transparent;padding:9px;font-weight:800;font-size:14px;cursor:pointer}
.main{flex:1;padding:20px 24px;display:flex;flex-direction:column;gap:13px;position:relative;z-index:1}
.top{display:flex;justify-content:space-between;align-items:center}.title{font-size:27px;font-weight:900}.sub2{font-size:13.5px;font-weight:700}
.mono{font-family:ui-monospace,Menlo,monospace}
.send{border:0;padding:10px 20px;font-weight:900;font-size:14px}
.bubble{padding:13px 17px;max-width:600px;font-size:15.5px;line-height:1.5;font-weight:600}
.bubble.me{margin-left:auto}.men{background:rgba(255,255,255,.28);border-radius:6px;padding:0 7px;font-weight:900}
.composer{margin-top:auto;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;font-weight:600}
.send2{border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-weight:900}
.specs{display:grid;grid-template-columns:1.35fr .85fr 1fr;gap:18px;margin-top:14px}
.spec{background:#fffdf7;border:2.5px solid #1d1d1f;border-radius:12px;box-shadow:4px 4px 0 #1d1d1f;padding:11px 15px;font-size:12.5px;line-height:1.45}
.spec b{font-size:11px;letter-spacing:.14em;text-transform:uppercase}.spec p{font-weight:600;color:#45413a;margin:3px 0 9px}
.sws{display:flex;gap:9px;margin:8px 0 10px}.sw{font-size:10.5px;font-weight:800;text-align:center;line-height:1.3}.sw i{display:block;width:44px;height:34px;border-radius:8px;border:2px solid #1d1d1f;margin-bottom:4px}
"""

OUT_HTML.write_text(f"<!doctype html><html lang='id'><head><meta charset='utf-8'><style>{css}</style></head><body>{''.join(pages)}</body></html>")
print("html", OUT_HTML, len(pages), "pages")

async def main():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 820})
        await pg.goto(OUT_HTML.as_uri())
        await pg.wait_for_timeout(400)
        await pg.pdf(path=str(OUT_PDF), width="1280px", height="820px", print_background=True, page_ranges="1-11")
        await b.close()
    print("pdf", OUT_PDF, OUT_PDF.stat().st_size, "bytes")

asyncio.run(main())
