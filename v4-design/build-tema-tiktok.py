#!/usr/bin/env python3
"""Katalog PDF rancangan 5 tema HaeMuse gaya wallpaper ASCII animasi.
Referensi: TikTok @hneoz (12 Des 2026) -> mod Antigravity ASCII wallpapers
erlttt0/antigravity-ascii-wallpapers (MIT, 110 tema). DESIGN ONLY — belum di kode.
Pola mengikuti v4-design/build-tema-pihak-ketiga.py (Playwright Chromium)."""
import asyncio, pathlib, random

OUT_HTML = pathlib.Path.home() / "workspace/haemuse/v4-design/tema-tiktok.html"
OUT_PDF = pathlib.Path.home() / "workspace/your_files/HaeMuse-Tema-TikTok.pdf"

def ascii_art(seed, chars, rows=9, cols=46):
    r = random.Random(seed)
    return "\n".join("".join(r.choice(chars) for _ in range(cols)) for _ in range(rows))

themes = [
 dict(id="digital-rain", name="Hujan Digital", tag="DIGITAL RAIN · GELAP",
  src="Inspirasi: Digital Rain — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Hujan katakana hijau ala Matrix jatuh pelan di balik chat. Paling 'hacker', paling tenang — geraknya vertikal, tidak pernah mengganggu teks.",
  pal_d=[("#031207","Latar"),("#0a2e12","Panel"),("#00ff66","Hujan"),("#7dffb0","Terang"),("#c8f5d2","Teks")],
  pal_l=[("#eef7ee","Latar"),("#ffffff","Panel"),("#0a7a33","Hujan"),("#0e9f4a","Aksen"),("#1d2b1f","Teks")],
  icon="Line (set Klasik Bersih) — garis tipis hijau, seperti terminal",
  glyph="Katakana ｱｲｳｴｵｶｷｸｹｺ + angka 0-9, jatuh vertikal",
  anim="Kolom jatuh 12–20 px/dtk, kepala kolom terang lalu memudar. Saat agent bekerja: hujan deras 2×. Jeda saat jendela tersembunyi.",
  adapt="Mode gelap utama; terang = hujan hijau tua di atas kertas putih. Veil 82% di belakang teks agar kontras aman.",
  css=dict(bg="#031207",panel="rgba(10,46,18,.88)",side="rgba(3,18,7,.92)",ink="#c8f5d2",muted="#7fb98d",acc="#00ff66",acc2="#7dffb0",border="rgba(0,255,102,.28)",bw="1px",rad="14px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#00ff66",btnink="#031207",bar="#00ff66",font="'JetBrains Mono',ui-monospace,monospace",deco="ｱｲｳｴｵ 010101"),
  art=ascii_art(11, "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿ0123456789")),
 dict(id="koi", name="Kolam Koi", tag="KOI POND · TERANG & GELAP",
  src="Inspirasi: Koi Pond — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Kolam tenang: riak air + ikan koi oranye-putih berenang pelan di balik panel. Paling adem dan paling 'HaeMuse' — kalem, hidup, tidak norak.",
  pal_d=[("#062a2e","Latar"),("#0b3d40","Panel"),("#2dd4bf","Air"),("#fb923c","Koi"),("#e6fffa","Teks")],
  pal_l=[("#e6f7f5","Latar"),("#ffffff","Panel"),("#0d9488","Air"),("#ea580c","Koi"),("#123f3a","Teks")],
  icon="Clay (set Pastel Lembut) — bulat lembut, seperti gelembung air",
  glyph="Riak ~≈∿ + ikan ><(((º> dalam blok ASCII",
  anim="Riak menyebar 1×/4 dtk; koi berenang melintasi latar 30–60 dtk sekali. Saat agent bekerja: riak lebih sering.",
  adapt="Satu-satunya tema baru yang sama kuat di terang & gelap. Koi hanya di latar, tidak pernah masuk bubble chat.",
  css=dict(bg="#062a2e",panel="rgba(11,61,64,.88)",side="rgba(4,32,34,.92)",ink="#e6fffa",muted="#8fd0c6",acc="#2dd4bf",acc2="#fb923c",border="rgba(45,212,191,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.45)",btn="#2dd4bf",btnink="#062a2e",bar="#2dd4bf",font="'Segoe UI',system-ui,sans-serif",deco="><(((º>  ~≈∿"),
  art=ascii_art(22, " ~≈∿·°○><()")),
 dict(id="aurora", name="Aurora", tag="AURORA · GELAP",
  src="Inspirasi: Aurora — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Langit kutub: pita cahaya hijau-ungu melengkung pelan di atas malam gelap. Paling megah, paling cocok jadi tema gelap harian.",
  pal_d=[("#050816","Latar"),("#0c1226","Panel"),("#34d399","Aurora"),("#a78bfa","Ungu"),("#e0e7ff","Teks")],
  pal_l=[("#eef2fb","Latar"),("#ffffff","Panel"),("#059669","Aurora"),("#7c3aed","Ungu"),("#1e293b","Teks")],
  icon="Chrome (set Tengah Malam) — metalik dingin, nyambung sama langit malam",
  glyph="Pita gelombang ∿∼✦ dengan gradasi hijau → ungu",
  anim="Pita bergelombang 1 siklus/12 dtk, intensitas naik saat agent bekerja. Bintang ✦ berkelip acak.",
  adapt="Mode gelap utama; terang = aurora pucat di langit pagi. Gradasi dibatasi 2 warna supaya tidak jreng.",
  css=dict(bg="#050816",panel="rgba(12,18,38,.88)",side="rgba(5,8,22,.92)",ink="#e0e7ff",muted="#93a4d8",acc="#34d399",acc2="#a78bfa",border="rgba(167,139,250,.30)",bw="1px",rad="16px",shadow="0 10px 30px rgba(0,0,0,.5)",btn="#34d399",btnink="#050816",bar="#a78bfa",font="'Segoe UI',system-ui,sans-serif",deco="✦ ∿∼ aurora ∼∿ ✦"),
  art=ascii_art(33, " ∿∼✦·°")),
 dict(id="sakura", name="Sakura", tag="SAKURA · TERANG",
  src="Inspirasi: Sakura — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Kelopak sakura pink jatuh pelan di atas kertas putih hangat. Paling lembut dan paling 'cewek' — tapi tetap dewasa, bukan pink norak.",
  pal_d=[("#2b1220","Latar"),("#3d1a2c","Panel"),("#f9a8d4","Kelopak"),("#fda4af","Pink"),("#fdf2f8","Teks")],
  pal_l=[("#fff5f7","Latar"),("#ffffff","Panel"),("#ec4899","Kelopak"),("#be185d","Aksen"),("#4a2436","Teks")],
  icon="Clay (set Pastel Lembut) — bulat lembut, cocok sama kelopak",
  glyph="Kelopak ❀✿· jatuh diagonal pelan",
  anim="Kelopak jatuh 1×/2 dtk, goyang kiri-kanan. Saat agent bekerja: kelopak berputar lebih cepat.",
  adapt="Mode terang utama; gelap = sakura malam (pink pucat di atas plum gelap). Pink dipakai hemat: aksen + kelopak saja.",
  css=dict(bg="#fff5f7",panel="rgba(255,255,255,.88)",side="rgba(255,241,245,.95)",ink="#4a2436",muted="#a06b84",acc="#ec4899",acc2="#be185d",border="rgba(236,72,153,.30)",bw="1px",rad="16px",shadow="0 10px 26px rgba(190,24,93,.12)",btn="#ec4899",btnink="#ffffff",bar="#ec4899",font="'Segoe UI',system-ui,sans-serif",deco="❀ sakura ❀"),
  art=ascii_art(44, " ❀✿·°")),
 dict(id="neon-alley", name="Gang Neon", tag="NEON ALLEY · GELAP",
  src="Inspirasi: Neon Alley — erlttt0/antigravity-ascii-wallpapers (MIT)",
  vibe="Gang Tokyo hujan: papan neon pink-cyan berkedip pelan, pantulan di aspal basah. Paling 'wibu malam', paling berani — tapi neonnya dibatasi 2 warna.",
  pal_d=[("#0b0714","Latar"),("#17102a","Panel"),("#f472b6","Neon pink"),("#22d3ee","Neon cyan"),("#f5f3ff","Teks")],
  pal_l=[("#f3f0ff","Latar"),("#ffffff","Panel"),("#db2777","Neon pink"),("#0891b2","Neon cyan"),("#2e1065","Teks")],
  icon="Chrome (set Tengah Malam) — metalik, nyambung sama neon",
  glyph="Papan neon ▓▒░ + huruf katakana ネオン, kedip halus",
  anim="Neon berkedip 1×/3 dtk (bukan strobo). Hujan rintik di latar. Saat agent bekerja: neon menyala lebih terang.",
  adapt="Mode gelap utama; terang = neon siang (pink/cyan didalami). Kedip dibatasi supaya tidak mengganggu mata.",
  css=dict(bg="#0b0714",panel="rgba(23,16,42,.88)",side="rgba(11,7,20,.92)",ink="#f5f3ff",muted="#a89fd0",acc="#f472b6",acc2="#22d3ee",border="rgba(244,114,182,.32)",bw="1px",rad="14px",shadow="0 10px 30px rgba(0,0,0,.55)",btn="#f472b6",btnink="#0b0714",bar="#22d3ee",font="'Segoe UI',system-ui,sans-serif",deco="ネオン neon ネオン"),
  art=ascii_art(55, " ▓▒░ネオン01")),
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
      <div class="bubble me" style="background:{c['acc']};color:{c['btnink']}">Siap — 5 tema baru gaya wallpaper ASCII sudah dirancang, tinggal kamu setujui.</div>
      <div class="composer" style="border:2px solid {c['border']}"><span>Tulis pesan… <span style="color:{c['acc']}">@</span> untuk mention akun</span><span class="send2" style="background:{c['btn']};color:{c['btnink']}">➤</span></div>
    </div></div>"""

pages = []
pages.append(f"""<div class="page cover"><span class="eyebrow">HaeMuse · v0.4.0 · Rancangan tema — belum di kode</span>
<h1>Tema gaya<br><span class="hl">wallpaper ASCII.</span></h1>
<p class="sub">Referensi: video TikTok <b>@hneoz</b> — mod background Antigravity: 110 tema wallpaper hidup yang digambar dari karakter teks (ASCII/Braille/Katakana), beranimasi 30 fps, bereaksi saat agent bekerja, dan tetap terbaca. Lima tema di bawah diadaptasi ke HaeMuse: latar ASCII animasi di balik seluruh aplikasi, panel tetap solid, teks selalu kontras.</p>
<div class="chips">{''.join(f'<span class="chip">{i+1}. {t["name"]}</span>' for i,t in enumerate(themes))}</div>
<div class="caption"><span><b>HaeMuse</b> — dibuat oleh Muhafiz Khairi</span><span>12 Des 2026 · rancangan saja, belum diimplementasikan</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Analisis referensi</span><h2>Apa yang bikin videonya bagus.</h2>
<div class="grid2">
<div class="card"><h3>Referensinya</h3><p>Video TikTok <span class="mono">@hneoz</span> — <i>“Mod nền cho Antigravity”</i> (mod background untuk Antigravity). Repo: <span class="mono">github.com/erlttt0/antigravity-ascii-wallpapers</span> (MIT, 123★): 110 tema wallpaper hidup untuk aplikasi desktop Antigravity, digambar seluruhnya dari karakter teks.</p></div>
<div class="card"><h3>Inti gayanya</h3><p>Bukan gambar statis — <b>adegan hidup</b>: hujan katakana, koi berenang, aurora bergelombang, kelopak jatuh, neon berkedip. Semua digambar dari glyph (ASCII, Braille, Blok, Katakana) di atas canvas, 30 fps, dan <b>bereaksi</b>: adegan makin cepat/terang saat agent bekerja, riak menyebar saat tugas selesai.</p></div>
<div class="card"><h3>Yang dicuri untuk HaeMuse</h3><p>1) Latar ASCII animasi di balik seluruh aplikasi (bukan cuma chat). 2) Picker tema dengan pratinjau hidup + pencarian + tab Gelap/Terang/Minimal. 3) Reactivity: animasi merespons status akun (bekerja/diam). 4) Kontrol: Pause, intensitas, gaya glyph, kepadatan grid, dan Off instan.</p></div>
<div class="card"><h3>Yang TIDAK dicuri</h3><p>Model slider magnetik &amp; conversation dial (khusus Antigravity). HaeMuse tetap pakai pemilih model sendiri dan Chat Utama sendiri. Juga bukan patch file aplikasi orang lain — ini tema bawaan HaeMuse, dibangun di renderer Electron sendiri.</p></div>
</div>
<div class="grid2" style="margin-top:20px">
<div class="card"><h3>Aturan keterbacaan (wajib)</h3><p>Veil (lapisan gelap/terang) 80–88% di belakang semua teks. Animasi hanya di latar, tidak pernah di dalam bubble chat. Kecepatan dibatasi, pause saat jendela tersembunyi, hormati reduced-motion. Kontras teks ≥ 4.5:1 di mode terang &amp; gelap.</p></div>
<div class="card"><h3>Performa</h3><p>Canvas 30 fps saat dipakai, 10 fps saat di latar, pause saat tersembunyi. Target ≤ ⅓ core CPU. Glyph dirender sekali per frame di canvas, bukan DOM — jadi tidak menambah beban layout.</p></div>
</div>
<div class="caption"><span>Referensi: TikTok @hneoz · github.com/erlttt0/antigravity-ascii-wallpapers (MIT)</span><span>2 / 8</span></div></div>""")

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
    <div class="caption"><span><b>{t['name']}</b> · mockup layar utama (latar ASCII statis di PDF — animasi jalan di aplikasi)</span><span>{i+3} / 8</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Penutup · status &amp; langkah berikut</span><h2>Rancangan selesai. Belum di kode.</h2>
<div class="grid2">
<div class="card"><h3>Yang dirancang</h3><p>5 tema gaya wallpaper ASCII: <b>Hujan Digital, Kolam Koi, Aurora, Sakura, Gang Neon</b> — masing-masing terang &amp; gelap, token palet, glyph, animasi, gaya ikon, dan aturan keterbacaan. Neo Brutal tetap jadi tema default; 6 tema lama tetap ada.</p></div>
<div class="card"><h3>Yang dihapus (atas perintah Hafiz)</h3><p>8 tema pihak ketiga (Catppuccino, Dracula, Nord, Tokyo Night, Rosé Pine, Gruvbox, Everforest, Solarized) sudah <b>dihapus dari kode</b>: <span class="mono">renderer/styles.css</span> (16 blok token), <span class="mono">renderer/app.js</span> (THEMES + ICON_STYLE), <span class="mono">renderer/icons.js</span> (komentar pemetaan) — diverifikasi <span class="mono">node --check</span> lolos, pemilih tema kembali 6 tema. Katalog PDF ketiganya disimpan sebagai arsip.</p></div>
<div class="card"><h3>Implementasi nanti (butuh persetujuan PDF ini)</h3><p>Canvas ASCII di belakang <span class="mono">renderer</span> (1 file <span class="mono">ascii-bg.js</span>), token 5 tema, picker dengan pratinjau hidup, kontrol Pause/intensitas/glyph, reactivity ke status akun, dan veil keterbacaan. Estimasi: 1 file baru + token + picker — tanpa mengubah logika akun/chat.</p></div>
<div class="card"><h3>Pertanyaan buat Hafiz</h3><p>Tema mana yang masuk v0.4.0 (semua 5, atau pilih 2–3 terkuat)? Kecepatan animasi default: pelan atau sedang? Picker tema mau pakai pratinjau hidup atau statis?</p></div>
</div>
<p class="note" style="margin-top:22px">Kredit: referensi mod <span class="mono">erlttt0/antigravity-ascii-wallpapers</span> (MIT) — yang dipakai hanya konsep &amp; nama adegan sebagai inspirasi; glyph, palet, dan implementasi HaeMuse dibuat sendiri. Video: TikTok @hneoz, 12 Des 2026.</p>
<div class="caption"><span><b>HaeMuse</b> — 5 tema wallpaper ASCII</span><span>8 / 8 · rancangan, belum di kode</span></div></div>""")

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
.win{display:flex;border-radius:18px;overflow:hidden;box-shadow:0 24px 48px -22px rgba(30,25,40,.5);height:398px;position:relative}
.ascii{position:absolute;inset:0;font-family:ui-monospace,Menlo,monospace;font-size:15px;line-height:1.5;white-space:pre;padding:14px 18px;pointer-events:none;overflow:hidden}
.side{width:292px;padding:18px;display:flex;flex-direction:column;gap:11px;flex:none;position:relative;z-index:1}
.logo{font-size:24px;font-weight:900}.logob{padding:2px 10px;display:inline-block}
.deco{font-size:13px;font-weight:800;letter-spacing:.06em}
.acct{display:flex;gap:11px;align-items:center;padding:11px 13px;border-radius:14px;background:rgba(127,127,160,.10)}
.acct.on{background:rgba(127,127,160,.20)}
.ava{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff;flex:none;font-size:18px}
.aname{font-weight:900;font-size:15px}.qp{float:right;font-family:ui-monospace,monospace}
.astat{font-size:12.5px;opacity:.75;font-weight:700}
.qbar{height:8px;border-radius:99px;background:rgba(127,127,160,.25);overflow:hidden;margin-top:6px}.qbar i{display:block;height:100%;background:currentColor;opacity:.85}
.add{background:transparent;padding:11px;font-weight:800;font-size:14px;cursor:pointer}
.main{flex:1;padding:20px 24px;display:flex;flex-direction:column;gap:13px;position:relative;z-index:1}
.top{display:flex;justify-content:space-between;align-items:center}.title{font-size:27px;font-weight:900}.sub2{font-size:13.5px;font-weight:700}
.mono{font-family:ui-monospace,Menlo,monospace}
.send{border:0;padding:10px 20px;font-weight:900;font-size:14px}
.bubble{padding:13px 17px;max-width:600px;font-size:15.5px;line-height:1.5;font-weight:600}
.bubble.me{margin-left:auto}.men{background:rgba(255,255,255,.28);border-radius:6px;padding:0 7px;font-weight:900}
.composer{margin-top:auto;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;font-weight:600}
.send2{border-radius:50%;width:36px;height:36px;display:flex;align-items:center;justify-content:center;font-weight:900}
.specs{display:grid;grid-template-columns:1.35fr .85fr 1fr;gap:18px;margin-top:18px}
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
        await pg.pdf(path=str(OUT_PDF), width="1280px", height="820px", print_background=True, page_ranges="1-8")
        await b.close()
    print("pdf", OUT_PDF, OUT_PDF.stat().st_size, "bytes")

asyncio.run(main())
