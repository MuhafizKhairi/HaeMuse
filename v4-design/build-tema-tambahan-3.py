#!/usr/bin/env python3
"""Katalog PDF rancangan 6 tema TAMBAHAN (batch 3) HaeMuse gaya wallpaper ASCII.
Total jadi 25 tema. Referensi: erlttt0/antigravity-ascii-wallpapers (MIT),
palet gelap diambil dari nilai asli repo (ascii-wallpapers.js).
DESIGN ONLY — belum di kode, tanpa build. Sertakan spesifikasi animasi latar
per tema + prototipe HTML beranimasi terpisah."""
import asyncio, pathlib, random

OUT_HTML = pathlib.Path.home() / "workspace/haemuse/v4-design/tema-tambahan-3.html"
OUT_PDF = pathlib.Path.home() / "workspace/your_files/HaeMuse-Tema-Tambahan-3.pdf"
OUT_PROTO = pathlib.Path.home() / "workspace/your_files/HaeMuse-Tema-Batch3-Prototipe.html"

def ascii_art(seed, chars, rows=9, cols=46):
    r = random.Random(seed)
    return "\n".join("".join(r.choice(chars) for _ in range(cols)) for _ in range(rows))

themes = [
 dict(id="lighthouse", name="Mercusuar Badai", tag="STORMY LIGHTHOUSE · GELAP",
  src="Inspirasi: Stormy Lighthouse — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Mercusuar di tengah badai: sorot lampu kuning berputar pelan menembus hujan dan ombak. Paling 'penjaga' — tenang, kokoh, dan dramatis.",
  pal_d=[("#070c18","Latar"),("#0d1629","Panel"),("#ffd86b","Sorot"),("#4db8ff","Hujan"),("#f2f6ff","Teks")],
  pal_l=[("#eef3fb","Latar"),("#ffffff","Panel"),("#b45309","Sorot"),("#0369a1","Hujan"),("#0f1e33","Teks")],
  icon="Chrome (set Tengah Malam) — metalik dingin, nyambung sama menara baja",
  glyph="Menara ▲ + sorot ╱╲ berputar + hujan │· turun",
  anim="Sorot berputar 1 putaran/12 dtk; hujan turun 40 px/dtk; ombak naik-turun halus. Saat agent bekerja: sorot lebih terang + hujan lebih deras. Pause: sorot diam di tengah.",
  adapt="Mode gelap utama; terang = mercusuar siang (sorot kuning didalami di atas langit pucat). Kuning dipakai sebagai aksen sorot saja.",
  css=dict(bg="#070c18",panel="rgba(13,22,41,.88)",side="rgba(7,12,24,.92)",ink="#f2f6ff",muted="#94a8c7",acc="#ffd86b",acc2="#4db8ff",border="rgba(255,216,107,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#ffd86b",btnink="#070c18",bar="#ffd86b",font="'Segoe UI',system-ui,sans-serif",deco="▲ mercusuar ▲"),
  art=ascii_art(81, " ▲╱╲│·°")),
 dict(id="whale", name="Paus Abyssal", tag="ABYSSAL WHALE · GELAP",
  src="Inspirasi: Abyssal Whale — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Paus raksasa meluncur pelan di laut dalam: gelembung naik, cahaya cyan dari permukaan. Paling 'dalam' — besar, lambat, dan menenangkan.",
  pal_d=[("#040e1c","Latar"),("#081a30","Panel"),("#5ce6ff","Cahaya"),("#2f7fb8","Laut"),("#e8f8ff","Teks")],
  pal_l=[("#e8f4fb","Latar"),("#ffffff","Panel"),("#0284c7","Cahaya"),("#0369a1","Laut"),("#0a2436","Teks")],
  icon="Liquid (set Liquid Glass) — kaca air, nyambung sama laut",
  glyph="Paus 🐋~∿ meluncur + gelembung ○ naik pelan",
  anim="Paus melintas 1×/24 dtk (kiri→kanan, ekor bergoyang); gelembung naik 6 px/dtk. Saat agent bekerja: paus berenang lebih cepat + gelembung lebih banyak. Pause: paus berhenti di tengah layar.",
  adapt="Mode gelap utama; terang = paus di laut dangkal (cyan didalami di atas putih biru). Cyan dipakai sebagai aksen cahaya.",
  css=dict(bg="#040e1c",panel="rgba(8,26,48,.88)",side="rgba(4,14,28,.92)",ink="#e8f8ff",muted="#88b6d1",acc="#5ce6ff",acc2="#2f7fb8",border="rgba(92,230,255,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#5ce6ff",btnink="#040e1c",bar="#5ce6ff",font="'Segoe UI',system-ui,sans-serif",deco="~ paus ~"),
  art=ascii_art(82, " ~∿○·°")),
 dict(id="islands", name="Pulau Melayang", tag="FLOATING ISLANDS · TERANG",
  src="Inspirasi: Floating Islands — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Pulau-pulau kecil melayang di langit biru: awan putih lewat pelan, air terjun jatuh dari tepi pulau. Paling 'melayang' — ringan, cerah, dan penuh imajinasi.",
  pal_d=[("#0d2436","Latar"),("#14324a","Panel"),("#7cc7e8","Langit"),("#a8e6a3","Hijau"),("#eaf6ff","Teks")],
  pal_l=[("#d9efff","Latar"),("#ffffff","Panel"),("#0284c7","Langit"),("#4e9c5a","Hijau"),("#1b3447","Teks")],
  icon="Clay (set Pastel Lembut) — membulat lembut, nyambung sama awan",
  glyph="Pulau ▲ + awan ☁ lewat + air terjun │ jatuh",
  anim="Pulau naik-turun 1 siklus/14 dtk; awan melintas 1×/8 dtk; air terjun jatuh pelan. Saat agent bekerja: pulau naik sedikit + awan lebih cepat. Pause: semua diam di posisi tengah.",
  adapt="Mode terang utama (satu-satunya tema terang di batch ini); gelap = pulau malam (biru pucat di atas navy). Hijau dipakai sebagai aksen daun.",
  css=dict(bg="#d9efff",panel="rgba(255,255,255,.88)",side="rgba(217,239,255,.95)",ink="#1b3447",muted="#4d6f87",acc="#4e9c5a",acc2="#0284c7",border="rgba(78,156,90,.30)",bw="1px",rad="16px",shadow="0 10px 26px rgba(27,52,71,.14)",btn="#4e9c5a",btnink="#ffffff",bar="#4e9c5a",font="'Segoe UI',system-ui,sans-serif",deco="☁ pulau ☁"),
  art=ascii_art(83, " ▲☁│·°")),
 dict(id="windmill", name="Kincir Senja", tag="SUNSET WINDMILLS · GELAP",
  src="Inspirasi: Sunset Windmills — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Kincir angin di senja ungu-oranye: baling-baling berputar pelan, langit berubah warna. Paling 'senja' — hangat, nostalgia, dan sinematik.",
  pal_d=[("#1c0f1d","Latar"),("#261426","Panel"),("#ff9e66","Senja"),("#ffad70","Kincir"),("#fff2ea","Teks")],
  pal_l=[("#fdf0e8","Latar"),("#ffffff","Panel"),("#c2410c","Senja"),("#ea580c","Kincir"),("#3a1a24","Teks")],
  icon="Gloss (set Senja) — hangat keemasan, nyambung sama senja",
  glyph="Kincir ✳ berputar + bukit ▲▲ + burung ∿ lewat",
  anim="Baling-baling berputar 1 putaran/10 dtk; burung melintas 1×/15 dtk. Saat agent bekerja: kincir berputar lebih cepat. Pause: baling berhenti di posisi X.",
  adapt="Mode gelap utama; terang = kincir pagi (oranye didalami di atas krem). Oranye dipakai sebagai aksen senja.",
  css=dict(bg="#1c0f1d",panel="rgba(38,20,38,.88)",side="rgba(28,15,29,.92)",ink="#fff2ea",muted="#cca2ad",acc="#ff9e66",acc2="#ffad70",border="rgba(255,158,102,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#ff9e66",btnink="#1c0f1d",bar="#ff9e66",font="'Segoe UI',system-ui,sans-serif",deco="✳ kincir ✳"),
  art=ascii_art(84, " ✳▲∿·°")),
 dict(id="cabin", name="Kabin Salju", tag="WINTER CABIN · GELAP",
  src="Inspirasi: Winter Cabin — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Kabin kayu di tengah salju: jendela kuning hangat menyala, salju turun pelan di hutan pinus. Paling 'rumah di musim dingin' — hangat di tengah dingin.",
  pal_d=[("#09111f","Latar"),("#101b2e","Panel"),("#ffd27a","Jendela"),("#7fb8e8","Salju"),("#f2f7ff","Teks")],
  pal_l=[("#eef3f9","Latar"),("#ffffff","Panel"),("#b45309","Jendela"),("#0369a1","Salju"),("#16283d","Teks")],
  icon="Brutal (set Neo Brutal) — tebal hangat, seperti kayu kabin",
  glyph="Kabin ⌂ + asap ~ naik + salju ❄ turun",
  anim="Salju turun 12 px/dtk; asap naik pelan 1 siklus/9 dtk; jendela berkedip hangat sesekali. Saat agent bekerja: salju lebih deras + jendela lebih terang. Pause: salju berhenti di udara.",
  adapt="Mode gelap utama; terang = kabin siang (kuning didalami di atas putih biru). Kuning dipakai sebagai aksen jendela.",
  css=dict(bg="#09111f",panel="rgba(16,27,46,.88)",side="rgba(9,17,31,.92)",ink="#f2f7ff",muted="#9ab0cf",acc="#ffd27a",acc2="#7fb8e8",border="rgba(255,210,122,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#ffd27a",btnink="#09111f",bar="#ffd27a",font="'Segoe UI',system-ui,sans-serif",deco="⌂ kabin ⌂"),
  art=ascii_art(85, " ⌂~❄·°")),
 dict(id="corona", name="Korona Matahari", tag="SOLAR CORONA · GELAP",
  src="Inspirasi: Solar Corona — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Matahari membara: lidah api oranye menjilat pelan di kegelapan, percikan melayang naik. Paling 'panas' — kuat, berani, dan penuh energi.",
  pal_d=[("#0a0503","Latar"),("#140a06","Panel"),("#ffaa33","Api"),("#ffb84d","Korona"),("#fff5e6","Teks")],
  pal_l=[("#fff3e6","Latar"),("#ffffff","Panel"),("#c2410c","Api"),("#ea580c","Korona"),("#3d1e08","Teks")],
  icon="Brutal (set Neo Brutal) — tebal membara, nyambung sama api",
  glyph="Api ▲ berkobar + percikan ✦ naik + cincin ◎ berdenyut",
  anim="Api berkobar 1 siklus/6 dtk; percikan naik 20 px/dtk; korona berdenyut pelan. Saat agent bekerja: api membesar + percikan lebih banyak. Pause: api membeku di satu frame.",
  adapt="Mode gelap utama; terang = matahari siang (oranye didalami di atas krem). Oranye dipakai sebagai aksen api, jangan banjir.",
  css=dict(bg="#0a0503",panel="rgba(20,10,6,.88)",side="rgba(10,5,3,.92)",ink="#fff5e6",muted="#c7a082",acc="#ffaa33",acc2="#ffb84d",border="rgba(255,170,51,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#ffaa33",btnink="#0a0503",bar="#ffaa33",font="'Segoe UI',system-ui,sans-serif",deco="◎ korona ◎"),
  art=ascii_art(86, " ▲✦◎·°")),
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
      <div class="bubble me" style="background:{c['acc']};color:{c['btnink']}">Siap — 6 tema batch 3 sudah dirancang, total jadi 25 tema.</div>
      <div class="composer" style="border:2px solid {c['border']}"><span>Tulis pesan… <span style="color:{c['acc']}">@</span> untuk mention akun</span><span class="send2" style="background:{c['btn']};color:{c['btnink']}">➤</span></div>
    </div></div>"""

pages = []
pages.append(f"""<div class="page cover"><span class="eyebrow">HaeMuse · v0.4.0 · Rancangan tema batch 3 — belum di kode</span>
<h1>6 tema lagi,<br><span class="hl">total jadi 25.</span></h1>
<p class="sub">Referensi: repo yang sama, <span class="mono">github.com/erlttt0/antigravity-ascii-wallpapers</span> (MIT) — palet gelap diambil dari nilai asli <span class="mono">ascii-wallpapers.js</span>. Enam tema baru ini beda dari 6 bawaan, 5 ASCII batch 1, dan 8 ASCII batch 2. Latar ASCII animasi dengan spesifikasi gerak per tema — tiap tema ada <b>gerakan, kecepatan, reaksi saat agent bekerja, dan aturan pause/reduced-motion</b>. Prototipe HTML beranimasi terlampir terpisah.</p>
<div class="chips">{''.join(f'<span class="chip">{i+1}. {t["name"]}</span>' for i,t in enumerate(themes))}</div>
<div class="caption"><span><b>HaeMuse</b> — dibuat oleh Muhafiz Khairi</span><span>12 Des 2026 · rancangan saja, belum diimplementasikan</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Daftar lengkap 25 tema</span><h2>Dari 6 jadi 25 — tanpa yang jelek.</h2>
<div class="grid2">
<div class="card"><h3>6 bawaan (sudah ada)</h3><p>Neo Brutal (default), Liquid Glass, Klasik Bersih, Pastel Lembut, Tengah Malam, Senja.</p></div>
<div class="card"><h3>5 ASCII batch 1 (TikTok @hneoz)</h3><p>Hujan Digital, Kolam Koi, Aurora, Sakura, Gang Neon.</p></div>
<div class="card"><h3>8 ASCII batch 2 (TikTok @dennnskiee)</h3><p>Perapian Ember, Nebula Dalam, Kristal Beku, Uap Matcha, Pagoda Bulan, Ombak Biolum, Kereta Tengah Malam, Kertas Washi.</p></div>
<div class="card"><h3>6 ASCII batch 3 (baru, PDF ini)</h3><p><b>Mercusuar Badai, Paus Abyssal, Pulau Melayang, Kincir Senja, Kabin Salju, Korona Matahari.</b></p></div>
<div class="card"><h3>Kenapa bukan 110?</h3><p>Repo punya 110 tema, tapi banyak yang mirip-mirip (varian planet Mercury–Neptune, tema logo, pola generik). 25 ini dipilih yang paling beda suasananya satu sama lain — ganti tema terasa seperti ganti suasana, bukan ganti warna doang.</p></div>
<div class="card"><h3>Aturan animasi (wajib, semua tema)</h3><p>Animasi hanya di latar (canvas ASCII di belakang panel), tidak pernah di dalam bubble chat. Veil 80–88% di belakang teks. Pause saat jendela tersembunyi, hormati <span class="mono">prefers-reduced-motion</span>, ada tombol Pause + slider intensitas di Pengaturan. Kontras teks ≥ 4.5:1.</p></div>
</div>
<div class="caption"><span>25 tema HaeMuse v0.4.0 — rancangan</span><span>2 / 9</span></div></div>""")

for i, t in enumerate(themes):
    def sws(pal):
        return "".join(f'<span class="sw"><i style="background:{h}"></i>{n}<br><span class="mono">{h}</span></span>' for h, n in pal)
    pages.append(f"""<div class="page"><span class="eyebrow">{i+1:02d} · {t['tag']}</span>
    <div class="thead"><h2>{t['name']}</h2><p class="vibe">{t['vibe']}</p></div>
    {mockup(t)}
    <div class="specs">
      <div class="spec"><b>Palet gelap</b><div class="sws">{sws(t['pal_d'])}</div><b>Palet terang</b><div class="sws">{sws(t['pal_l'])}</div></div>
      <div class="spec"><b>Sumber</b><p class="mono">{t['src']}</p><b>Glyph</b><p>{t['glyph']}</p></div>
      <div class="spec"><b>Gaya ikon</b><p>{t['icon']}</p><b>Animasi latar</b><p>{t['anim']}</p><b>Adaptasi HaeMuse</b><p>{t['adapt']}</p></div>
    </div>
    <div class="caption"><span><b>{t['name']}</b> · mockup layar utama (latar ASCII statis di PDF — animasi jalan di prototipe HTML)</span><span>{i+3} / 9</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Penutup · status &amp; langkah berikut</span><h2>Rancangan selesai. Belum di kode.</h2>
<div class="grid2">
<div class="card"><h3>Yang dirancang</h3><p>6 tema gaya wallpaper ASCII batch 3: <b>Mercusuar Badai, Paus Abyssal, Pulau Melayang, Kincir Senja, Kabin Salju, Korona Matahari</b> — masing-masing terang &amp; gelap, token palet (gelap dari nilai asli repo), glyph, gaya ikon, dan <b>spesifikasi animasi latar lengkap</b> (gerakan, kecepatan, reaksi saat agent bekerja, pause/reduced-motion).</p></div>
<div class="card"><h3>Prototipe HTML beranimasi</h3><p><span class="mono">HaeMuse-Tema-Batch3-Prototipe.html</span> — 6 tema dengan animasi latar beneran jalan (canvas): sorot mercusuar berputar, paus melintas, pulau naik-turun, kincir berputar, salju turun, api berkobar. Ada tombol Pause dan simulasi "agent bekerja" buat lihat reaksinya.</p></div>
<div class="card"><h3>Implementasi nanti (butuh persetujuan PDF ini)</h3><p>Canvas ASCII di belakang <span class="mono">renderer</span> (1 file <span class="mono">ascii-bg.js</span>), token 6 tema, picker dengan pratinjau hidup, kontrol Pause/intensitas/glyph, reactivity ke status akun, dan veil keterbacaan. Tanpa mengubah logika akun/chat.</p></div>
<div class="card"><h3>Pertanyaan buat Hafiz</h3><p>Keenam tema ini masuk semua ke v0.4.0, atau ada yang dicoret? Total 25 sudah cukup, atau nanti nambah lagi di v0.4.x?</p></div>
</div>
<p class="note" style="margin-top:22px">Kredit: referensi mod <span class="mono">erlttt0/antigravity-ascii-wallpapers</span> (MIT) — yang dipakai hanya konsep, nama adegan, dan nilai palet sebagai inspirasi; glyph, token terang/gelap, dan implementasi HaeMuse dibuat sendiri.</p>
<div class="caption"><span><b>HaeMuse</b> — 6 tema wallpaper ASCII batch 3 · total 25 tema</span><span>9 / 9 · rancangan, belum di kode</span></div></div>""")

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

# ---- Prototipe HTML beranimasi ----
proto = """<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HaeMuse — Prototipe Tema Batch 3 (beranimasi)</title>
<style>
*{box-sizing:border-box;margin:0;font-family:'Segoe UI',system-ui,sans-serif}
body{background:#111;padding:18px;color:#fff}
h1{font-size:22px;margin-bottom:4px}p.sub{color:#aaa;font-size:14px;margin-bottom:14px}
.bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;align-items:center}
.bar button{padding:9px 14px;border-radius:999px;border:2px solid #444;background:#222;color:#fff;font-weight:800;cursor:pointer}
.bar button.on{background:#f4a259;color:#111;border-color:#f4a259}
.bar .ctl{margin-left:auto;display:flex;gap:8px}
.win{position:relative;border-radius:18px;overflow:hidden;height:520px;display:flex;box-shadow:0 20px 50px rgba(0,0,0,.6)}
canvas.bg{position:absolute;inset:0;width:100%;height:100%}
.side{width:270px;padding:16px;display:flex;flex-direction:column;gap:10px;position:relative;z-index:1}
.logo{font-size:24px;font-weight:900}.logob{padding:2px 10px}
.acct{display:flex;gap:10px;align-items:center;padding:10px;border-radius:12px;background:rgba(127,127,160,.14)}
.ava{width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:900;flex:none}
.aname{font-weight:900;font-size:14px}.astat{font-size:12px;opacity:.75}
.qbar{height:7px;border-radius:99px;background:rgba(127,127,160,.3);overflow:hidden;margin-top:5px}.qbar i{display:block;height:100%}
.main{flex:1;padding:20px;display:flex;flex-direction:column;gap:12px;position:relative;z-index:1}
.title{font-size:26px;font-weight:900}
.bubble{padding:12px 16px;max-width:560px;font-weight:600;border-radius:14px}
.bubble.me{margin-left:auto}
.composer{margin-top:auto;padding:13px 16px;display:flex;justify-content:space-between;border-radius:14px}
.spec{margin-top:14px;background:#1c1c1e;border-radius:12px;padding:14px 16px;font-size:14px;line-height:1.6;color:#ddd}
.spec b{color:#f4a259}
</style></head><body>
<h1>HaeMuse — Prototipe Tema Batch 3 (animasi latar beneran jalan)</h1>
<p class="sub">Rancangan saja, belum di kode aplikasi. Klik tema untuk ganti · tombol "Agent bekerja" buat lihat reaksi animasi · Pause buat berhenti.</p>
<div class="bar" id="tabs"></div>
<div class="bar"><div class="ctl"><button id="workBtn">▶ Agent bekerja</button><button id="pauseBtn">⏸ Pause</button></div></div>
<div class="win" id="win"><canvas class="bg" id="cv"></canvas>
  <div class="side" id="side"></div>
  <div class="main" id="main"></div>
</div>
<div class="spec" id="spec"></div>
<script>
const T=[
{id:'lighthouse',name:'Mercusuar Badai',bg:'#070c18',panel:'rgba(13,22,41,.88)',side:'rgba(7,12,24,.92)',ink:'#f2f6ff',muted:'#94a8c7',acc:'#ffd86b',acc2:'#4db8ff',border:'rgba(255,216,107,.30)',btn:'#ffd86b',btnink:'#070c18',anim:'Sorot berputar 1 putaran/12 dtk; hujan turun 40 px/dtk. Saat agent bekerja: sorot lebih terang + hujan lebih deras.',kind:'beam'},
{id:'whale',name:'Paus Abyssal',bg:'#040e1c',panel:'rgba(8,26,48,.88)',side:'rgba(4,14,28,.92)',ink:'#e8f8ff',muted:'#88b6d1',acc:'#5ce6ff',acc2:'#2f7fb8',border:'rgba(92,230,255,.30)',btn:'#5ce6ff',btnink:'#040e1c',anim:'Paus melintas 1×/24 dtk; gelembung naik 6 px/dtk. Saat agent bekerja: paus lebih cepat + gelembung lebih banyak.',kind:'whale'},
{id:'islands',name:'Pulau Melayang',bg:'#d9efff',panel:'rgba(255,255,255,.88)',side:'rgba(217,239,255,.95)',ink:'#1b3447',muted:'#4d6f87',acc:'#4e9c5a',acc2:'#0284c7',border:'rgba(78,156,90,.30)',btn:'#4e9c5a',btnink:'#fff',anim:'Pulau naik-turun 1 siklus/14 dtk; awan melintas 1×/8 dtk. Saat agent bekerja: pulau naik sedikit + awan lebih cepat.',kind:'islands'},
{id:'windmill',name:'Kincir Senja',bg:'#1c0f1d',panel:'rgba(38,20,38,.88)',side:'rgba(28,15,29,.92)',ink:'#fff2ea',muted:'#cca2ad',acc:'#ff9e66',acc2:'#ffad70',border:'rgba(255,158,102,.30)',btn:'#ff9e66',btnink:'#1c0f1d',anim:'Baling-baling berputar 1 putaran/10 dtk; burung melintas 1×/15 dtk. Saat agent bekerja: kincir lebih cepat.',kind:'windmill'},
{id:'cabin',name:'Kabin Salju',bg:'#09111f',panel:'rgba(16,27,46,.88)',side:'rgba(9,17,31,.92)',ink:'#f2f7ff',muted:'#9ab0cf',acc:'#ffd27a',acc2:'#7fb8e8',border:'rgba(255,210,122,.30)',btn:'#ffd27a',btnink:'#09111f',anim:'Salju turun 12 px/dtk; asap naik 1 siklus/9 dtk. Saat agent bekerja: salju lebih deras + jendela lebih terang.',kind:'snow'},
{id:'corona',name:'Korona Matahari',bg:'#0a0503',panel:'rgba(20,10,6,.88)',side:'rgba(10,5,3,.92)',ink:'#fff5e6',muted:'#c7a082',acc:'#ffaa33',acc2:'#ffb84d',border:'rgba(255,170,51,.30)',btn:'#ffaa33',btnink:'#0a0503',anim:'Api berkobar 1 siklus/6 dtk; percikan naik 20 px/dtk. Saat agent bekerja: api membesar + percikan lebih banyak.',kind:'fire'}];
let cur=0, working=false, paused=false;
const cv=document.getElementById('cv'), ctx=cv.getContext('2d');
let W,H,parts=[];
function resize(){W=cv.width=cv.offsetWidth;H=cv.height=cv.offsetHeight;}
window.addEventListener('resize',resize);
function seed(){parts=[];const t=T[cur];
 for(let i=0;i<90;i++)parts.push({x:Math.random()*W,y:Math.random()*H,s:.5+Math.random()*1.5,o:Math.random()*6.28});}
function draw(ts){
 requestAnimationFrame(draw); if(paused) return;
 const t=T[cur], spd=working?2:1;
 ctx.fillStyle=t.bg; ctx.fillRect(0,0,W,H);
 ctx.save(); ctx.globalAlpha=.5;
 if(t.kind==='beam'){const cx=W*.72,cy=H*.34,a=ts/12000*6.28*spd;
  ctx.strokeStyle=t.acc;ctx.lineWidth=working?10:5;ctx.globalAlpha=.35;
  ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+Math.cos(a)*W,cy+Math.sin(a)*H);ctx.stroke();
  ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx-Math.cos(a)*W,cy-Math.sin(a)*H);ctx.stroke();
  ctx.fillStyle=t.acc;ctx.font='bold 90px monospace';ctx.globalAlpha=.8;ctx.fillText('▲',cx-32,cy+120);}
 else if(t.kind==='whale'){const x=((ts/24000*spd)%1.4-.2)*W,y=H*.45+Math.sin(ts/3000)*14;
  ctx.fillStyle=t.acc;ctx.font='bold 110px monospace';ctx.globalAlpha=.85;ctx.fillText('~∿',x,y);
  ctx.fillStyle=t.acc2;ctx.font='20px monospace';parts.forEach(p=>{p.y-=0.4*spd;if(p.y<0)p.y=H;ctx.fillText('○',p.x,p.y);});}
 else if(t.kind==='islands'){parts.forEach((p,i)=>{const y=H*.3+Math.sin(ts/14000+p.o)*12;
  ctx.fillStyle=i%3?t.acc:t.acc2;ctx.font='bold 46px monospace';ctx.globalAlpha=.8;ctx.fillText(i%3?'▲':'☁',p.x,y+ (i%3?40:0));});}
 else if(t.kind==='windmill'){const cx=W*.7,cy=H*.55,a=ts/10000*6.28*spd;
  ctx.strokeStyle=t.acc;ctx.lineWidth=6;ctx.globalAlpha=.9;
  for(let k=0;k<4;k++){ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+Math.cos(a+k*1.57)*70,cy+Math.sin(a+k*1.57)*70);ctx.stroke();}
  ctx.fillStyle=t.acc2;ctx.font='bold 60px monospace';ctx.fillText('▲▲',W*.12,H*.8);}
 else if(t.kind==='snow'){ctx.fillStyle=t.acc2;ctx.font='18px monospace';
  parts.forEach(p=>{p.y+=0.7*spd;p.x+=Math.sin(ts/2000+p.o)*.4;if(p.y>H){p.y=0;p.x=Math.random()*W;}ctx.fillText('❄',p.x,p.y);});
  ctx.fillStyle=t.acc;ctx.font='bold 70px monospace';ctx.globalAlpha=.9;ctx.fillText('⌂',W*.68,H*.62);}
 else if(t.kind==='fire'){const f=1+Math.sin(ts/6000)*.15*(working?1.6:1);
  ctx.fillStyle=t.acc;ctx.font='bold '+(120*f)+'px monospace';ctx.globalAlpha=.85;ctx.fillText('▲',W*.62,H*.7);
  ctx.fillStyle=t.acc2;ctx.font='18px monospace';parts.forEach(p=>{p.y-=1.2*spd;if(p.y<0)p.y=H;ctx.fillText('✦',p.x,p.y);});}
 ctx.restore();
}
function render(){
 const t=T[cur];
 document.getElementById('win').style.background=t.bg;
 document.getElementById('side').style.background=t.side; document.getElementById('side').style.color=t.ink;
 document.getElementById('side').innerHTML=`<div class="logo">Hae<span style="background:${t.acc};color:${t.btnink};padding:2px 10px">Muse</span></div>
 <div class="acct"><div class="ava" style="background:${t.acc};color:${t.btnink}">C</div><div><div class="aname">Muse Ceo · 63%</div><div class="astat">● ${working?'Bekerja':'Diam'}</div><div class="qbar"><i style="width:63%;background:${t.acc}"></i></div></div></div>
 <div class="acct"><div class="ava" style="background:${t.acc2};color:${t.btnink}">A</div><div><div class="aname">Muse Axiom · 41%</div><div class="astat">○ Diam · 12 mnt lalu</div><div class="qbar"><i style="width:41%;background:${t.acc}"></i></div></div></div>`;
 document.getElementById('main').style.background=t.panel; document.getElementById('main').style.color=t.ink;
 document.getElementById('main').innerHTML=`<div class="title">Chat Utama</div>
 <div class="bubble" style="background:${t.panel};border:1.5px solid ${t.border}">Halo, ini tema <b>${t.name}</b> — latarnya beranimasi.</div>
 <div class="bubble me" style="background:${t.acc};color:${t.btnink}">Coba tekan "Agent bekerja" — animasinya bereaksi.</div>
 <div class="composer" style="border:2px solid ${t.border}"><span>Tulis pesan… @ untuk mention akun</span><span>➤</span></div>`;
 document.getElementById('spec').innerHTML=`<b>${t.name}</b> — ${t.anim} <br>Aturan: animasi hanya di latar · veil 80–88% · pause saat jendela tersembunyi · hormati reduced-motion.`;
 document.querySelectorAll('#tabs button').forEach((b,i)=>b.classList.toggle('on',i===cur));
 seed();
}
const tabs=document.getElementById('tabs');
T.forEach((t,i)=>{const b=document.createElement('button');b.textContent=t.name;b.onclick=()=>{cur=i;render();};tabs.appendChild(b);});
document.getElementById('workBtn').onclick=e=>{working=!working;e.target.textContent=working?'■ Agent selesai':'▶ Agent bekerja';render();};
document.getElementById('pauseBtn').onclick=e=>{paused=!paused;e.target.textContent=paused?'▶ Lanjutkan':'⏸ Pause';};
resize(); render(); requestAnimationFrame(draw);
</script></body></html>"""
OUT_PROTO.write_text(proto)
print("proto", OUT_PROTO, OUT_PROTO.stat().st_size, "bytes")

async def main():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome", args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 820})
        await pg.goto(OUT_HTML.as_uri())
        await pg.wait_for_timeout(400)
        await pg.pdf(path=str(OUT_PDF), width="1280px", height="820px", print_background=True, page_ranges="1-9")
        await b.close()
    print("pdf", OUT_PDF, OUT_PDF.stat().st_size, "bytes")

asyncio.run(main())
