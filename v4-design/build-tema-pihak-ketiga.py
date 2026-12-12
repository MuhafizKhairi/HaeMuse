#!/usr/bin/env python3
"""Katalog PDF 8 tema pihak ketiga HaeMuse v0.4.0-dev.
Pola mengikuti v4-design/build-tema.py: HTML 1280x820 per halaman,
lalu print ke PDF via Playwright Chromium (venv cloakbrowser)."""
import asyncio, pathlib, sys
sys.path.insert(0, "/home/hatch/workspace/venvs/cloakbrowser/lib/python3.12/site-packages")

OUT_HTML = pathlib.Path.home() / "workspace/haemuse/v4-design/tema-pihak-ketiga.html"
OUT_PDF = pathlib.Path.home() / "workspace/your_files/HaeMuse-Tema-Pihak-Ketiga.pdf"

themes = [
 dict(id="catppuccin", name="Catppuccino", tag="CATPPUCCIN · MOCHA/LATTE",
  src="github.com/catppuccin/catppuccin", lic="MIT",
  vibe="Palet pastel paling populer di dunia dev: ungu mauve + biru lembut di atas abu gelap hangat. Terasa modern tanpa norak — cocok jadi tema gelap harian.",
  pal_d=[("#1e1e2e","Latar"),("#313244","Panel"),("#cba6f7","Mauve"),("#89b4fa","Biru"),("#f9e2af","Kuning")],
  pal_l=[("#eff1f5","Latar"),("#ffffff","Panel"),("#8839ef","Mauve"),("#1e66f5","Biru"),("#df8e1d","Kuning")],
  icon="Clay (set Pastel Lembut) — bulat lembut 3D, nyambung sama kelembutan Catppuccin",
  adapt="Dipakai apa adanya: Mocha untuk gelap, Latte untuk terang. Aksen mauve jadi aksen utama, biru aksen kedua.",
  css=dict(bg="linear-gradient(160deg,#1e1e2e,#181825)",panel="#313244",side="#181825",ink="#cdd6f4",muted="#a6adc8",acc="#cba6f7",acc2="#89b4fa",border="rgba(205,214,244,.25)",bw="1px",rad="14px",shadow="0 8px 24px rgba(0,0,0,.35)",btn="#cba6f7",btnink="#1e1e2e",bar="#cba6f7",font="'Segoe UI',system-ui,sans-serif",deco="● catppuccin ●")),
 dict(id="dracula", name="Dracula", tag="DRACULA · GELAP KLASIK",
  src="github.com/dracula/dracula", lic="Tanpa teks lisensi di repo (hanya copyright notice) — palet sebagai inspirasi warna + kredit",
  vibe="Tema gelap legendaris sejak 2013: ungu #bd93f9 + pink #ff79c6 + hijau neon di atas abu #282a36. Berani tapi tetap terbaca karena kontrasnya dijaga.",
  pal_d=[("#282a36","Latar"),("#44475a","Panel"),("#bd93f9","Ungu"),("#ff79c6","Pink"),("#50fa7b","Hijau")],
  pal_l=[("#f2f1f8","Latar"),("#ffffff","Panel"),("#7a3fd1","Ungu"),("#db2777","Pink"),("#15803d","Hijau")],
  icon="Chrome (set Tengah Malam) — metalik dingin, cocok sama ungu gelap Dracula",
  adapt="Varian terang diadaptasi HaeMuse (Dracula aslinya gelap saja): ungu & cyan didalami biar kontras teks aman.",
  css=dict(bg="linear-gradient(160deg,#282a36,#21222c)",panel="#343746",side="#21222c",ink="#f8f8f2",muted="#a0a6c9",acc="#bd93f9",acc2="#8be9fd",border="rgba(248,248,242,.25)",bw="1px",rad="14px",shadow="0 8px 24px rgba(0,0,0,.4)",btn="#bd93f9",btnink="#282a36",bar="#bd93f9",font="'Segoe UI',system-ui,sans-serif",deco="🦇 dracula 🦇")),
 dict(id="nord", name="Nord", tag="NORD · KUTUB DINGIN",
  src="github.com/nordtheme/nord", lic="MIT",
  vibe="Arktik yang tenang: abu-biru polar night + frost #88c0d0 + aurora kuning #ebcb8b. Paling adem buat sesi panjang, tidak ada warna yang teriak.",
  pal_d=[("#2e3440","Latar"),("#3b4252","Panel"),("#88c0d0","Frost"),("#81a1c1","Biru"),("#ebcb8b","Kuning")],
  pal_l=[("#eceff4","Latar"),("#ffffff","Panel"),("#5e81ac","Biru"),("#2e7d8a","Frost"),("#a07d2e","Kuning")],
  icon="Line (set Klasik Bersih) — garis tipis minimalis, sesuai karakter Nord yang dingin & bersih",
  adapt="Varian terang diadaptasi HaeMuse (Nord aslinya gelap saja): biru frost didalami jadi #5e81ac biar terbaca di latar terang.",
  css=dict(bg="linear-gradient(160deg,#2e3440,#242933)",panel="#3b4252",side="#242933",ink="#eceff4",muted="#aeb9cf",acc="#88c0d0",acc2="#81a1c1",border="rgba(216,222,233,.25)",bw="1px",rad="14px",shadow="0 8px 24px rgba(0,0,0,.35)",btn="#88c0d0",btnink="#2e3440",bar="#88c0d0",font="'Segoe UI',system-ui,sans-serif",deco="❄ nord ❄")),
 dict(id="tokyo", name="Tokyo Night", tag="TOKYO NIGHT · MALAM TOKYO",
  src="github.com/tokyonight/tokyo-night", lic="Tanpa file lisensi di repo — palet sebagai inspirasi warna + kredit",
  vibe="Neon Tokyo yang kalem: biru #7aa2f7 + ungu #bb9af7 di atas malam #1a1b26. Favorit para programmer; gelapnya pekat tapi tidak hitam total.",
  pal_d=[("#1a1b26","Latar"),("#292e42","Panel"),("#7aa2f7","Biru"),("#bb9af7","Ungu"),("#e0af68","Kuning")],
  pal_l=[("#e1e2e7","Latar"),("#ffffff","Panel"),("#2e7de9","Biru"),("#9854f1","Ungu"),("#8c6c3e","Kuning")],
  icon="Chrome (set Tengah Malam) — metalik, nyambung sama nuansa neon malam Tokyo",
  adapt="Dipakai apa adanya: Night untuk gelap, Day untuk terang. Warna komentar #565f89 dicairkan ke #9aa3c7 demi keterbacaan teks redup.",
  css=dict(bg="linear-gradient(160deg,#1a1b26,#16161e)",panel="#222335",side="#16161e",ink="#c0caf5",muted="#9aa3c7",acc="#7aa2f7",acc2="#bb9af7",border="rgba(192,202,245,.25)",bw="1px",rad="14px",shadow="0 8px 24px rgba(0,0,0,.4)",btn="#7aa2f7",btnink="#1a1b26",bar="#7aa2f7",font="'Segoe UI',system-ui,sans-serif",deco="東京 tokyo night")),
 dict(id="rosepine", name="Rosé Pine", tag="ROSÉ PINE · MAIN/DAWN",
  src="github.com/rose-pine/rose-pine", lic="Tanpa file lisensi di repo — palet sebagai inspirasi warna + kredit",
  vibe="Mawar & pinus yang kalem: iris #c4a7e7 + foam #9ccfd8 + emas #f6c177. Hangat, feminin tapi dewasa — bukan pink norak.",
  pal_d=[("#191724","Latar"),("#1f1d2e","Panel"),("#c4a7e7","Iris"),("#9ccfd8","Foam"),("#f6c177","Emas")],
  pal_l=[("#faf4ed","Latar"),("#fffaf3","Panel"),("#907aa9","Iris"),("#56949f","Foam"),("#ea9d34","Emas")],
  icon="Clay (set Pastel Lembut) — bulat lembut, cocok sama kelembutan Rosé Pine",
  adapt="Dipakai apa adanya: Main untuk gelap, Dawn untuk terang. Love #eb6f92 dipakai sebagai warna gagal/status, bukan aksen utama.",
  css=dict(bg="linear-gradient(160deg,#191724,#14121f)",panel="#1f1d2e",side="#14121f",ink="#e0def4",muted="#908caa",acc="#c4a7e7",acc2="#9ccfd8",border="rgba(224,222,244,.22)",bw="1px",rad="14px",shadow="0 8px 24px rgba(0,0,0,.4)",btn="#c4a7e7",btnink="#191724",bar="#c4a7e7",font="'Segoe UI',system-ui,sans-serif",deco="🌹 rosé pine 🌹")),
 dict(id="gruvbox", name="Gruvbox", tag="GRUVBOX · RETRO HANGAT",
  src="github.com/morhetz/gruvbox", lic="Tanpa file lisensi di repo — palet sebagai inspirasi warna + kredit",
  vibe="Retro 70-an yang hangat: kuning madu #fabd2f + oranye bata #fe8019 di atas cokelat #282828. Satu-satunya tema baru dengan border 2px + bayangan keras ala Neo Brutal.",
  pal_d=[("#282828","Latar"),("#3c3836","Panel"),("#fabd2f","Kuning"),("#fe8019","Oranye"),("#b8bb26","Hijau")],
  pal_l=[("#fbf1c7","Latar"),("#f9f5d7","Panel"),("#b57614","Kuning"),("#af3a03","Oranye"),("#79740e","Hijau")],
  icon="Brutal (set Neo Brutal) — tebal & chunky, satu-satunya tema baru yang dapat bayangan keras",
  adapt="Dipakai apa adanya: Dark untuk gelap, Light untuk terang. Border 2px + radius 10px + bayangan keras 4px khas retro.",
  css=dict(bg="linear-gradient(160deg,#282828,#1d2021)",panel="#3c3836",side="#1d2021",ink="#ebdbb2",muted="#a89984",acc="#fabd2f",acc2="#83a598",border="rgba(235,219,178,.28)",bw="2px",rad="10px",shadow="4px 4px 0 rgba(0,0,0,.55)",btn="#fabd2f",btnink="#282828",bar="#fabd2f",font="'Segoe UI',system-ui,sans-serif",deco="■ gruvbox ■")),
 dict(id="everforest", name="Everforest", tag="EVERFOREST · HUTAN TENANG",
  src="github.com/sainnhe/everforest", lic="MIT",
  vibe="Hutan lumut yang menenangkan: hijau #a7c080 + aqua #83c092 di atas hijau-abu #2d353b. Paling ramah mata di antara tema gelap baru.",
  pal_d=[("#2d353b","Latar"),("#343f44","Panel"),("#a7c080","Hijau"),("#83c092","Aqua"),("#dbbc7f","Kuning")],
  pal_l=[("#fdf6e3","Latar"),("#f4f0d9","Panel"),("#3d6b4a","Hijau"),("#4a7d84","Aqua"),("#a07d2e","Kuning")],
  icon="Line (set Klasik Bersih) — garis tipis, sesuai karakter Everforest yang tenang & alami",
  adapt="Dipakai apa adanya: Dark untuk gelap, Light untuk terang. Hijau terang didalami jadi #3d6b4a di mode terang demi kontras.",
  css=dict(bg="linear-gradient(160deg,#2d353b,#232a2e)",panel="#343f44",side="#232a2e",ink="#d3c6aa",muted="#93a08a",acc="#a7c080",acc2="#83c092",border="rgba(211,198,170,.25)",bw="1px",rad="14px",shadow="0 8px 24px rgba(0,0,0,.35)",btn="#a7c080",btnink="#2d353b",bar="#a7c080",font="'Segoe UI',system-ui,sans-serif",deco="🌲 everforest 🌲")),
 dict(id="solarized", name="Solarized", tag="SOLARIZED · KLASIK",
  src="github.com/altercation/solarized", lic="MIT",
  vibe="Legenda sejak 2011: cyan #2aa198 + biru #268bd2 di atas biru laut pekat #002b36. Dirancang ilmiah soal kontras — teks #839496 di latar gelap tetap nyaman dibaca lama.",
  pal_d=[("#002b36","Latar"),("#073642","Panel"),("#2aa198","Cyan"),("#268bd2","Biru"),("#b58900","Kuning")],
  pal_l=[("#fdf6e3","Latar"),("#eee8d5","Panel"),("#2aa198","Cyan"),("#268bd2","Biru"),("#b58900","Kuning")],
  icon="Gloss (set Senja) — mengkilap hangat, nyambung sama aksen cyan/biru Solarized",
  adapt="Dipakai apa adanya: Dark untuk gelap, Light untuk terang (keduanya resmi dari Ethan Schoonover). Teks mode terang #657b83 sesuai spesifikasi asli.",
  css=dict(bg="linear-gradient(160deg,#002b36,#00222c)",panel="#073642",side="#00222c",ink="#839496",muted="#657b83",acc="#2aa198",acc2="#268bd2",border="rgba(131,148,150,.35)",bw="1px",rad="14px",shadow="0 8px 24px rgba(0,0,0,.4)",btn="#2aa198",btnink="#002b36",bar="#2aa198",font="'Segoe UI',system-ui,sans-serif",deco="☀ solarized ☀")),
]

def mockup(t):
    c = t["css"]
    accts = [("CEO","82%","Bekerja",82),("AXIOM","64%","Diam",64),("AUREL","23%","Kuota tipis",23)]
    rows = ""
    for i,(n,q,s,p) in enumerate(accts):
        rows += f"""<div class="acct {'on' if i==0 else ''}"><div class="ava" style="background:{c['acc'] if i!=1 else c['acc2']}">{n[0]}</div>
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
        <div class="bubble me" style="background:{c['acc']};color:{c['btnink']};border-radius:{c['rad']}">Bandingin ide tema v0.4.0 dong <span class="men">@CEO</span> <span class="men">@AXIOM</span></div>
        <div class="bubble them" style="background:{c['panel']};border:{c['bw']} solid {c['border']};border-radius:{c['rad']};box-shadow:{c['shadow']}"><b>CEO</b> · Catppuccin buat harian, Gruvbox buat yang suka retro. <span style="color:{c['muted']}">12 dtk</span></div>
        <div class="bubble them" style="background:{c['panel']};border:{c['bw']} solid {c['border']};border-radius:{c['rad']};box-shadow:{c['shadow']}"><b>AXIOM</b> · Solarized kontrasnya paling teruji, Nord paling adem.</div>
        <div class="composer" style="background:{c['panel']};border:{c['bw']} solid {c['border']};border-radius:{c['rad']}"><span style="color:{c['muted']}">Tulis pesan… @ buat mention</span><span class="send2" style="background:{c['btn']};color:{c['btnink']}">➤</span></div>
      </div></div>"""

pages = []
pages.append(f"""<div class="page cover"><span class="eyebrow">HaeMuse · v0.4.0-dev · Tema pihak ketiga</span>
<h1>8 tema<br><span class="hl">pihak ketiga.</span></h1>
<p class="sub">Palet dari koleksi tema open-source paling populer di GitHub — Catppuccin, Dracula, Nord, Tokyo Night, Rosé Pine, Gruvbox, Everforest, Solarized. Sudah diimplementasikan di kode (token + pemilih tema), belum di-build. Semua terang &amp; gelap, warna dijaga nggak jreng.</p>
<div class="chips">{''.join(f'<span class="chip">{i+1}. {t["name"]}</span>' for i,t in enumerate(themes))}</div>
<div class="caption"><span><b>HaeMuse</b> — dibuat oleh Muhafiz Khairi</span><span>12 Des 2026 · sudah di kode, belum build</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Riset &amp; aturan main</span><h2>Dari mana, dan apa yang dipakai.</h2>
<div class="grid2">
<div class="card"><h3>Sumber</h3><p>Delapan koleksi tema dengan bintang terbanyak di GitHub, semuanya dirancang khusus sebagai skema warna (bukan aset gambar): Catppuccin, Dracula, Nord, Tokyo Night, Rosé Pine, Gruvbox, Everforest, Solarized. Lisensi dicek satu per satu via GitHub API 12 Des 2026 — empat MIT, empat tanpa file lisensi (lihat tiap lembar).</p></div>
<div class="card"><h3>Yang diambil</h3><p>Hanya <b>nilai warna hex + nama tema</b> — bukan kode, bukan gambar, bukan font mereka. Nilai warna dipakai sebagai token CSS HaeMuse (bg, panel, teks, aksen), lalu disesuaikan ke struktur tema HaeMuse yang sudah ada (radius, border, bayangan, status ok/fail/wait).</p></div>
<div class="card"><h3>Yang diadaptasi</h3><p>Palet yang aslinya gelap saja (Dracula, Nord) dibuatkan varian terang HaeMuse dengan aksen didalami demi kontras. Warna komentar yang terlalu redup dicairkan (mis. Tokyo Night #565f89 → #9aa3c7) supaya teks redup tetap terbaca.</p></div>
<div class="card"><h3>Ikon</h3><p>Tidak ada ikon baru yang diunduh. Delapan tema memakai ulang 6 set ikon withicons (MIT) yang sudah ada: clay, chrome, line, brutal, gloss — dipetakan di <span class="mono">app.js → ICON_STYLE</span>. Jadi ukuran aplikasi tidak membengkak.</p></div>
</div>
<p class="note" style="margin-top:22px">Status: <b>sudah di kode</b> — <span class="mono">renderer/styles.css</span> (16 blok token terang/gelap), <span class="mono">renderer/app.js</span> (THEMES + ICON_STYLE), <span class="mono">renderer/icons.js</span> (komentar pemetaan), README + CHANGELOG + TODO. <b>Belum di-build</b> atas perintah Hafiz; build + ZIP menyusul.</p>
<div class="caption"><span>Riset &amp; lisensi</span><span>Kredit lengkap ada di README HaeMuse</span></div></div>""")

for i, t in enumerate(themes):
    def sws(pal):
        return "".join(f'<span class="sw"><i style="background:{h}"></i>{n}<br><span class="mono">{h}</span></span>' for h, n in pal)
    pages.append(f"""<div class="page"><span class="eyebrow">{i+1:02d} · {t['tag']}</span>
    <div class="thead"><h2>{t['name']}</h2><p class="vibe">{t['vibe']}</p></div>
    {mockup(t)}
    <div class="specs">
      <div class="spec"><b>Palet gelap</b><div class="sws">{sws(t['pal_d'])}</div><b>Palet terang</b><div class="sws">{sws(t['pal_l'])}</div></div>
      <div class="spec"><b>Sumber</b><p class="mono">{t['src']}</p><b>Lisensi</b><p>{t['lic']}</p></div>
      <div class="spec"><b>Gaya ikon</b><p>{t['icon']}</p><b>Adaptasi HaeMuse</b><p>{t['adapt']}</p></div>
    </div>
    <div class="caption"><span><b>{t['name']}</b> · mockup mode gelap</span><span>{i+3} / 11</span></div></div>""")

pages.append("""<div class="page"><span class="eyebrow">Penutup · status &amp; langkah berikut</span><h2>Sudah di kode. Belum di-build.</h2>
<div class="grid2">
<div class="card"><h3>File yang diubah</h3><p><span class="mono">renderer/styles.css</span> — 16 blok token (8 tema × terang/gelap) + komentar sumber/lisensi.<br><span class="mono">renderer/app.js</span> — 8 entri THEMES + pemetaan ICON_STYLE.<br><span class="mono">renderer/icons.js</span> — komentar pemetaan gaya ikon.<br>README, CHANGELOG, TODO — kredit + status.</p></div>
<div class="card"><h3>Verifikasi (tanpa build)</h3><p><span class="mono">node --check</span> semua JS lolos. Smoke test Chromium headless: pemilih tema menampilkan 14 kartu; 8 tema baru menerapkan token dengan benar di mode terang &amp; gelap; tanpa page error.</p></div>
<div class="card"><h3>Langkah berikut</h3><p>Atas perintah Hafiz: build + ZIP v0.4.0-dev, lalu tes di Mac (ekstrak, <span class="mono">xattr -cr</span>, buka, ganti-ganti tema di Pengaturan, cek mode terang &amp; gelap tiap tema baru).</p></div>
<div class="card"><h3>Yang dibuang (bukan bagian ini)</h3><p>10 tema tambahan eksplorasi + tema Miku dibuang 12 Des 2026 atas keputusan Hafiz — tidak ada di dokumen ini dan tidak masuk aplikasi.</p></div>
</div>
<p class="note" style="margin-top:22px">Kredit: Catppuccin (MIT) · Nord (MIT) · Everforest (MIT) · Solarized (MIT) · Dracula / Tokyo Night / Rosé Pine / Gruvbox (tanpa file lisensi di repo — palet sebagai inspirasi warna + kredit). Ikon: with icons, MIT.</p>
<div class="caption"><span><b>HaeMuse</b> — 8 tema pihak ketiga</span><span>11 / 11 · sudah di kode, belum build</span></div></div>""")

css = """@page{size:1280px 820px;margin:0}*{box-sizing:border-box;margin:0;font-family:'Segoe UI',system-ui,sans-serif}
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
        await pg.pdf(path=str(OUT_PDF), width="1280px", height="820px", print_background=True, page_ranges="1-11")
        await b.close()
    print("pdf", OUT_PDF, OUT_PDF.stat().st_size, "bytes")

asyncio.run(main())
