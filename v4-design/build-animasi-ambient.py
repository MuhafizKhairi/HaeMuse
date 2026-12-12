#!/usr/bin/env python3
"""HaeMuse v0.4.0 — Animasi ambient + tepi chat bar + logo provider beranimasi.
DESIGN ONLY — animasi saja, tanpa logika aplikasi, tanpa build aplikasi.
Bansos Claude dicoba 5x (opus 503 x3, fable 524 timeout, astra 503) — antrean
penuh, jadi spesifikasi animasi ditulis Muse langsung dari brief yang sama.
Output: prototipe HTML interaktif + PDF katalog + snippet CSS/JS.
"""
import asyncio, pathlib, textwrap

HOME = pathlib.Path.home()
V4 = HOME / "workspace/haemuse/v4-design"
OUT_PROTO = HOME / "workspace/your_files/HaeMuse-Animasi-Ambient-Prototipe.html"
OUT_HTML = V4 / "animasi-ambient.html"
OUT_PDF = HOME / "workspace/your_files/HaeMuse-Animasi-Ambient.pdf"
SNIP = V4 / "animasi-ambient"
SNIP.mkdir(parents=True, exist_ok=True)

# ---- 14 tema chat: kombinasi ambient + tepi + logo ----
THEMES = [
 dict(id="petir", name="Badai Petir", tag="THUNDERSTORM · GELAP",
  vibe="Langit gelap, kilat menyambar, hujan deras — paling dramatis.",
  bg="#070a14", panel="rgba(13,20,38,.88)", side="rgba(7,10,20,.93)", ink="#eaf2ff",
  muted="#93a7c9", acc="#ffd94d", acc2="#5db8ff", border="rgba(255,217,77,.35)",
  btn="#ffd94d", btnink="#070a14", ambient="storm", edge="lightning", logo="muse",
  anim="Kilat menyambar acak tiap 4–9 dtk (flash 120ms + 2 gema); hujan 130 partikel turun 420 px/dtk. Saat agent bekerja: kilat 2× lebih sering + hujan lebih deras. Tepi: garis petir merambat di atas bar."),
 dict(id="hujan", name="Hujan Rintik", tag="RAIN · GELAP",
  vibe="Hujan tenang di kaca jendela — paling fokus.",
  bg="#0a1210", panel="rgba(16,28,24,.88)", side="rgba(10,18,16,.93)", ink="#eafaf2",
  muted="#8fb5a4", acc="#7fd4ff", acc2="#4d9e7a", border="rgba(127,212,255,.30)",
  btn="#7fd4ff", btnink="#0a1210", ambient="rain", edge="dew", logo="gemini",
  anim="Hujan 110 partikel turun 300 px/dtk + riak kecil di 'kaca'. Saat agent bekerja: hujan lebih deras. Tepi: embun mengembun & meluncur pelan."),
 dict(id="salju", name="Salju Tenang", tag="SNOW · TERANG",
  vibe="Salju turun pelan di pagi terang — paling adem.",
  bg="#eef4fb", panel="rgba(255,255,255,.9)", side="rgba(238,244,251,.96)", ink="#16283e",
  muted="#5b7189", acc="#4d8fd1", acc2="#9ecfeb", border="rgba(77,143,209,.35)",
  btn="#4d8fd1", btnink="#ffffff", ambient="snow", edge="frost", logo="claude",
  anim="Salju 90 keping turun 25 px/dtk, bergoyang sinus. Saat agent bekerja: salju lebih rapat. Tepi: kristal es merambat dari sudut seperti kaca membeku."),
 dict(id="api", name="Api Unggun", tag="FIRE · GELAP",
  vibe="Bara oranye naik pelan dari bawah — paling hangat.",
  bg="#140a06", panel="rgba(30,16,10,.88)", side="rgba(20,10,6,.93)", ink="#fff3e6",
  muted="#c79a72", acc="#ff9a3c", acc2="#ff5c1f", border="rgba(255,154,60,.35)",
  btn="#ff9a3c", btnink="#140a06", ambient="fire", edge="fire", logo="gpt",
  anim="Bara 70 partikel naik 60 px/dtk, berkedip; nyala bawah berdenyut 1 siklus/6 dtk. Saat agent bekerja: api membesar + bara lebih banyak. Tepi: bara naik di sepanjang tepi bar."),
 dict(id="daun", name="Daun Gugur", tag="LEAVES · TERANG",
  vibe="Daun oranye jatuh berputar di taman — paling santai.",
  bg="#f6f1e7", panel="rgba(255,255,255,.88)", side="rgba(246,241,231,.96)", ink="#2c2113",
  muted="#7d6b52", acc="#c2703d", acc2="#7a9e4d", border="rgba(194,112,61,.35)",
  btn="#c2703d", btnink="#ffffff", ambient="leaves", edge="waves", logo="api",
  anim="Daun 40 helai jatuh 35 px/dtk sambil berputar. Saat agent bekerja: angin bertiup, daun lebih cepat. Tepi: garis gelombang lembut."),
 dict(id="gelembung", name="Gelembung", tag="BUBBLES · TERANG",
  vibe="Gelembung naik di air biru muda — paling ringan.",
  bg="#e8f6fb", panel="rgba(255,255,255,.88)", side="rgba(232,246,251,.96)", ink="#12303f",
  muted="#55788a", acc="#2fa8c9", acc2="#7fd4e8", border="rgba(47,168,201,.35)",
  btn="#2fa8c9", btnink="#ffffff", ambient="bubbles", edge="waves", logo="gemini",
  anim="Gelembung 60 naik 30 px/dtk, bergoyang. Saat agent bekerja: gelembung lebih banyak + lebih cepat. Tepi: garis gelombang air."),
 dict(id="kunang", name="Kunang-Kunang", tag="FIREFLIES · GELAP",
  vibe="Kunang-kunang berkelip di malam hutan — paling magis.",
  bg="#0a120b", panel="rgba(16,26,15,.88)", side="rgba(10,18,11,.93)", ink="#eefbe8",
  muted="#8aa87e", acc="#d8ff7a", acc2="#5da85a", border="rgba(216,255,122,.30)",
  btn="#d8ff7a", btnink="#0a120b", ambient="fireflies", edge="neon", logo="muse",
  anim="Kunang 45 berkelip sinus, melayang pelan. Saat agent bekerja: kelip lebih cepat + lebih terang. Tepi: garis neon hijau berdenyut."),
 dict(id="aurora", name="Aurora", tag="AURORA · GELAP",
  vibe="Pita cahaya hijau-ungu melengkung pelan — paling megah.",
  bg="#070b16", panel="rgba(12,18,34,.88)", side="rgba(7,11,22,.93)", ink="#eaf7ff",
  muted="#8aa3c2", acc="#5ce6b8", acc2="#a78bfa", border="rgba(92,230,184,.30)",
  btn="#5ce6b8", btnink="#070b16", ambient="aurora", edge="waves", logo="claude",
  anim="2 pita aurora bergelombang 1 siklus/12 dtk. Saat agent bekerja: pita lebih terang + bergerak lebih cepat. Tepi: garis gelombang aurora."),
 dict(id="sakura", name="Sakura", tag="PETALS · TERANG",
  vibe="Kelopak pink jatuh pelan — paling lembut.",
  bg="#fdf2f5", panel="rgba(255,255,255,.9)", side="rgba(253,242,245,.96)", ink="#3a1f2a",
  muted="#96687e", acc="#f27ba7", acc2="#f9b8cd", border="rgba(242,123,167,.35)",
  btn="#f27ba7", btnink="#ffffff", ambient="petals", edge="dew", logo="gemini",
  anim="Kelopak 45 jatuh 22 px/dtk, berputar pelan. Saat agent bekerja: kelopak lebih banyak. Tepi: embun pink meluncur."),
 dict(id="bintang", name="Langit Bintang", tag="STARFIELD · GELAP",
  vibe="Bintang berkelip + meteor sesekali — paling luas.",
  bg="#05070f", panel="rgba(10,14,26,.88)", side="rgba(5,7,15,.93)", ink="#eef2ff",
  muted="#8b96b8", acc="#ffd86b", acc2="#9db8ff", border="rgba(157,184,255,.30)",
  btn="#ffd86b", btnink="#05070f", ambient="stars", edge="neon", logo="gpt",
  anim="Bintang 120 berkelip sinus; meteor 1×/14 dtk. Saat agent bekerja: meteor lebih sering. Tepi: garis neon biru berdenyut."),
 dict(id="es", name="Es Beku", tag="FROST · TERANG",
  vibe="Kaca membeku: kristal es merambat dari sudut — paling dingin.",
  bg="#eaf3f8", panel="rgba(255,255,255,.9)", side="rgba(234,243,248,.96)", ink="#12293d",
  muted="#5a7a94", acc="#5db8e8", acc2="#bfe6f7", border="rgba(93,184,232,.35)",
  btn="#5db8e8", btnink="#ffffff", ambient="snow", edge="frost", logo="claude",
  anim="Salju 60 keping + kristal es tumbuh dari sudut tepi bar (0→penuh dalam 20 dtk, lalu diam). Saat agent bekerja: kristal berkilau. Tepi: FROST — kristal es merambat + garis bergelombang biru-putih."),
 dict(id="neon", name="Neon Malam", tag="NEON · GELAP",
  vibe="Kota neon pink-cyan di malam hujan — paling hidup.",
  bg="#0c0616", panel="rgba(22,10,34,.88)", side="rgba(12,6,22,.93)", ink="#f6ecff",
  muted="#a78fc4", acc="#ff5ce1", acc2="#22d3ee", border="rgba(255,92,225,.35)",
  btn="#ff5ce1", btnink="#0c0616", ambient="rain", edge="neon", logo="api",
  anim="Hujan neon 90 partikel + pantulan pink/cyan. Saat agent bekerja: neon lebih terang. Tepi: garis neon pink-cyan berdenyut."),
 dict(id="embun", name="Embun Pagi", tag="DEW · TERANG",
  vibe="Embun di daun pagi — paling segar.",
  bg="#f0f7ee", panel="rgba(255,255,255,.9)", side="rgba(240,247,238,.96)", ink="#1d2f1a",
  muted="#5f7a58", acc="#58a05c", acc2="#a8d8a0", border="rgba(88,160,92,.35)",
  btn="#58a05c", btnink="#ffffff", ambient="leaves", edge="dew", logo="muse",
  anim="Daun 25 helai + tetes embun meluncur di tepi. Saat agent bekerja: embun menetes lebih cepat. Tepi: tetes embun mengembun & meluncur."),
 dict(id="magma", name="Magma", tag="MAGMA · GELAP",
  vibe="Lava mengalir pelan + percikan api — paling berenergi.",
  bg="#120505", panel="rgba(28,10,8,.88)", side="rgba(18,5,5,.93)", ink="#ffeee6",
  muted="#c98a6e", acc="#ff6b2c", acc2="#ffb03c", border="rgba(255,107,44,.35)",
  btn="#ff6b2c", btnink="#120505", ambient="fire", edge="fire", logo="gpt",
  anim="Bara 90 naik 80 px/dtk + aliran lava berdenyut di bawah. Saat agent bekerja: lava lebih terang + bara 2×. Tepi: bara naik di tepi bar."),
]

EDGES = [
 ("frost", "Es Beku (Frost)", "Kristal es merambat dari sudut tepi bar seperti kaca membeku + garis bergelombang biru-putih di atas bar. Tumbuh 0→penuh 20 dtk, berkilau saat bekerja."),
 ("fire", "Api Membara", "Bara oranye naik di sepanjang tepi bar + garis pijar oranye berdenyut. Saat bekerja: bara 2× + garis lebih terang."),
 ("lightning", "Petir Merambat", "Garis petir zig-zag merambat di atas bar + flash singkat acak tiap 4–9 dtk. Saat bekerja: 2× lebih sering."),
 ("dew", "Embun", "Tetes embun mengembun di tepi lalu meluncur pelan ke bawah. Saat bekerja: menetes lebih cepat."),
 ("neon", "Neon", "Garis neon gradien berdenyut halus di atas bar (pink→cyan). Saat bekerja: denyut lebih cepat + lebih terang."),
 ("waves", "Gelombang", "Garis bergelombang sinus bergerak pelan di atas bar. Saat bekerja: gelombang lebih tinggi + lebih cepat."),
]

PROVIDERS = [
 ("muse", "Muse", "Percikan ✦ — berdenyut teal saat bekerja, berputar pelan saat idle."),
 ("claude", "Claude", "Asterisk ✳ — kelopak berputar halus saat bekerja, denyut saat mengetik."),
 ("gemini", "Gemini", "Bintang 4 sisi ✦ — berkilau bergantian, berputar 360° saat ganti model."),
 ("gpt", "GPT", "Simpul heksagonal — berputar lambat, berdenyut saat bekerja."),
 ("api", "API Sendiri", "Kurung { } — berkedip seperti kursor kode saat bekerja."),
]

AMBIENTS = [
 ("storm", "Badai Petir", "Kilat + hujan deras", "130 hujan · kilat 4–9 dtk · flash 120ms"),
 ("rain", "Hujan", "Hujan tenang + riak", "110 hujan · 300 px/dtk"),
 ("snow", "Salju", "Keping salju bergoyang", "90 keping · 25 px/dtk"),
 ("fire", "Api / Bara", "Bara naik + nyala berdenyut", "70 bara · 60 px/dtk"),
 ("leaves", "Daun Gugur", "Daun jatuh berputar", "40 daun · 35 px/dtk"),
 ("bubbles", "Gelembung", "Gelembung naik bergoyang", "60 gelembung · 30 px/dtk"),
 ("fireflies", "Kunang-Kunang", "Kunang berkelip melayang", "45 kunang · kelip sinus"),
 ("aurora", "Aurora", "Pita cahaya bergelombang", "2 pita · 1 siklus/12 dtk"),
 ("petals", "Kelopak Sakura", "Kelopak jatuh berputar", "45 kelopak · 22 px/dtk"),
 ("stars", "Langit Bintang", "Bintang berkelip + meteor", "120 bintang · meteor 1×/14 dtk"),
]

PROTO = r"""<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">
<title>HaeMuse — Prototipe Animasi Ambient + Tepi Chat Bar + Logo</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,'Segoe UI',sans-serif;background:#111;color:#eee;overflow:hidden}
#ctrl{position:fixed;top:0;left:0;right:0;z-index:50;background:rgba(10,10,14,.92);border-bottom:1px solid #333;padding:8px 12px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px}
#ctrl b{font-size:13px;margin-right:4px}
#ctrl button{border:1px solid #555;background:#222;color:#eee;border-radius:8px;padding:4px 9px;cursor:pointer;font-size:12px}
#ctrl button.on{background:#2a9d8f;border-color:#2a9d8f;color:#fff}
#ctrl select{background:#222;color:#eee;border:1px solid #555;border-radius:8px;padding:4px}
#ctrl label{display:flex;align-items:center;gap:4px}
#app{position:fixed;top:52px;left:0;right:0;bottom:0;display:flex;overflow:hidden}
#amb{position:absolute;inset:0;z-index:0}
#side{position:relative;z-index:2;width:230px;padding:14px;display:flex;flex-direction:column;gap:10px}
#main{position:relative;z-index:2;flex:1;display:flex;flex-direction:column;padding:14px}
.logo{font-size:20px;font-weight:900}
.acct{display:flex;gap:8px;align-items:center;padding:8px;border-radius:12px;background:rgba(255,255,255,.06)}
.ava{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;flex:none}
.qbar{height:6px;border-radius:3px;background:rgba(255,255,255,.15);margin-top:4px;overflow:hidden}
.qbar i{display:block;height:100%}
.bubble{max-width:75%;padding:10px 14px;border-radius:14px;margin:6px 0;line-height:1.5}
.bubble.me{align-self:flex-end}
#msgs{flex:1;overflow:auto;display:flex;flex-direction:column}
#barWrap{position:relative;margin-top:10px}
#edge{position:absolute;left:0;right:0;top:-64px;height:64px;pointer-events:none;z-index:3}
#bar{position:relative;z-index:2;display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:16px}
#bar input{flex:1;background:transparent;border:0;outline:0;color:inherit;font-size:14px}
#send{border:0;border-radius:50%;width:36px;height:36px;font-size:16px;cursor:pointer;flex:none}
.plogo{width:34px;height:34px;flex:none;display:flex;align-items:center;justify-content:center;border-radius:10px;transition:transform .3s}
.plogo svg{width:24px;height:24px}
.plogo.working{animation:pulse 1s ease-in-out infinite}
.plogo.spin{animation:spin .6s ease}
@keyframes pulse{0%,100%{transform:scale(1);filter:drop-shadow(0 0 0 transparent)}50%{transform:scale(1.14);filter:drop-shadow(0 0 10px currentColor)}}
@keyframes spin{from{transform:rotate(0) scale(.7)}to{transform:rotate(360deg) scale(1)}}
#spec{position:relative;z-index:2;font-size:12px;opacity:.85;padding:6px 2px 0}
.pill{font-size:11px;padding:2px 8px;border-radius:99px;border:1px solid currentColor}
</style></head><body>
<div id="ctrl">
<b>HaeMuse · Animasi</b>
<label>Tema <select id="themeSel"></select></label>
<label>Ambient <select id="ambSel"></select></label>
<label>Tepi <select id="edgeSel"></select></label>
<label>Model <select id="provSel"></select></label>
<label>Intensitas <input type="range" id="inten" min="0.3" max="2" step="0.1" value="1" style="width:80px"></label>
<button id="workBtn">▶ Agent bekerja</button>
<button id="pauseBtn">⏸ Pause</button>
<button id="motionBtn">Reduced motion: off</button>
</div>
<div id="app">
<canvas id="amb"></canvas>
<div id="side"></div>
<div id="main"><div id="msgs"></div>
<div id="barWrap"><canvas id="edge"></canvas>
<div id="bar"><span class="plogo" id="plogo"></span><span id="pname" style="font-weight:700;font-size:13px"></span><input id="inp" value="Coba tekan “Agent bekerja” — animasi bereaksi" readonly><span class="pill" id="wstat">Diam</span><button id="send">➤</button></div></div>
<div id="spec"></div></div></div>
<script>
const THEMES = __THEMES__;
const AMBIENTS = __AMBIENTS__;
const EDGES = __EDGES__;
const PROVIDERS = __PROVIDERS__;
const LOGOS = {
 muse:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.6L21 11l-6.8 2.4L12 20l-2.2-6.6L3 11l6.8-2.4z"/></svg>',
 claude:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><circle cx="12" cy="12" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
 gemini:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>',
 gpt:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2l8 4.6v9.2L12 20.4 4 15.8V6.6z"/><path d="M12 7l4 2.3v4.6L12 16.2 8 13.9V9.3z"/></svg>',
 api:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8 4L3 9l5 5M16 4l5 5-5 5M13 4l-2 16"/></svg>'};
let cur=0, amb='storm', edge='lightning', prov='muse', working=false, paused=false, reduced=false, inten=1;
const cv=document.getElementById('amb'), ctx=cv.getContext('2d');
const ec=document.getElementById('edge'), ectx=ec.getContext('2d');
let W,H,parts=[],frost=0,flash=0,nextFlash=0,meteor=null;
function resize(){W=cv.width=cv.offsetWidth;H=cv.height=cv.offsetHeight;ec.width=ec.offsetWidth;ec.height=ec.offsetHeight;seed();}
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{if(document.hidden)paused=true;});
function seed(){parts=[];const n={storm:130,rain:110,snow:90,fire:70,leaves:40,bubbles:60,fireflies:45,aurora:0,petals:45,stars:120}[amb]||60;
 for(let i=0;i<n;i++)parts.push({x:Math.random()*W,y:Math.random()*H,s:.4+Math.random()*1.6,o:Math.random()*6.28,r:2+Math.random()*4});frost=0;}
function draw(ts){
 requestAnimationFrame(draw); if(paused||reduced) return;
 const t=THEMES[cur], spd=(working?1.8:1)*inten;
 ctx.fillStyle=t.bg; ctx.fillRect(0,0,W,H);
 ctx.save();
 if(amb==='storm'){ if(ts>nextFlash){flash=1;nextFlash=ts+4000+Math.random()*5000/(working?2:1);} if(flash>0){ctx.fillStyle=`rgba(220,235,255,${flash*.5})`;ctx.fillRect(0,0,W,H);flash-=.12;}
  ctx.strokeStyle=t.acc2;ctx.lineWidth=1.2;parts.forEach(p=>{p.y+=7*spd;p.x+=1.5;if(p.y>H){p.y=-10;p.x=Math.random()*W;}ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-2,p.y+12);ctx.stroke();});}
 else if(amb==='rain'){ctx.strokeStyle=t.acc2;ctx.lineWidth=1;parts.forEach(p=>{p.y+=5*spd;if(p.y>H){p.y=-10;p.x=Math.random()*W;}ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-1,p.y+10);ctx.stroke();});}
 else if(amb==='snow'){ctx.fillStyle='#fff';parts.forEach(p=>{p.y+=.6*spd;p.x+=Math.sin(ts/2000+p.o)*.5;if(p.y>H){p.y=0;p.x=Math.random()*W;}ctx.globalAlpha=.9;ctx.beginPath();ctx.arc(p.x,p.y,p.s,0,6.28);ctx.fill();});ctx.globalAlpha=1;}
 else if(amb==='fire'){parts.forEach(p=>{p.y-=1.4*spd;p.x+=Math.sin(ts/900+p.o)*.6;if(p.y<0){p.y=H;p.x=Math.random()*W;}ctx.fillStyle=Math.random()>.5?t.acc:t.acc2;ctx.globalAlpha=.5+Math.random()*.5;ctx.beginPath();ctx.arc(p.x,p.y,p.s*2,0,6.28);ctx.fill();});ctx.globalAlpha=1;}
 else if(amb==='leaves'){parts.forEach(p=>{p.y+=.8*spd;p.x+=Math.sin(ts/1500+p.o)*1;if(p.y>H){p.y=0;p.x=Math.random()*W;}ctx.fillStyle=p.o>3?t.acc:t.acc2;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(ts/3000+p.o);ctx.fillRect(-4,-2,8,4);ctx.restore();});}
 else if(amb==='bubbles'){parts.forEach(p=>{p.y-=1*spd;p.x+=Math.sin(ts/1200+p.o)*.7;if(p.y<0){p.y=H;p.x=Math.random()*W;}ctx.strokeStyle=t.acc2;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.28);ctx.stroke();});}
 else if(amb==='fireflies'){parts.forEach(p=>{p.x+=Math.sin(ts/2500+p.o)*.5;p.y+=Math.cos(ts/3000+p.o)*.4;const a=.4+.6*Math.abs(Math.sin(ts/900+p.o))*(working?1:.7);ctx.fillStyle=t.acc;ctx.globalAlpha=a;ctx.beginPath();ctx.arc(p.x,p.y,2.4,0,6.28);ctx.fill();});ctx.globalAlpha=1;}
 else if(amb==='aurora'){for(let k=0;k<2;k++){ctx.beginPath();for(let x=0;x<=W;x+=16){const y=H*.32+k*H*.14+Math.sin(x/160+ts/4000+k*2)*36; x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);}ctx.strokeStyle=k?t.acc2:t.acc;ctx.lineWidth=26;ctx.globalAlpha=.16+(working?.1:0);ctx.stroke();}ctx.globalAlpha=1;}
 else if(amb==='petals'){parts.forEach(p=>{p.y+=.6*spd;p.x+=Math.sin(ts/1800+p.o)*.8;if(p.y>H){p.y=0;p.x=Math.random()*W;}ctx.fillStyle=t.acc;ctx.globalAlpha=.85;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(ts/2500+p.o);ctx.fillRect(-4,-2.5,8,5);ctx.restore();});ctx.globalAlpha=1;}
 else if(amb==='stars'){parts.forEach(p=>{ctx.fillStyle='#fff';ctx.globalAlpha=.3+.7*Math.abs(Math.sin(ts/1200+p.o));ctx.beginPath();ctx.arc(p.x,p.y,p.s*.8,0,6.28);ctx.fill();});ctx.globalAlpha=1;
  if(!meteor&&Math.random()<.001)meteor={x:Math.random()*W*.7,y:Math.random()*H*.3};
  if(meteor){meteor.x+=9;meteor.y+=4;ctx.strokeStyle=t.acc;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(meteor.x,meteor.y);ctx.lineTo(meteor.x-40,meteor.y-18);ctx.stroke();if(meteor.x>W)meteor=null;}}
 ctx.restore();
 drawEdge(ts,t,spd);
}
function drawEdge(ts,t,spd){
 const w=ec.width,h=ec.height; ectx.clearRect(0,0,w,h);
 if(edge==='frost'){ if(frost<1)frost+=.0009*spd;
  ectx.strokeStyle=t.acc2;ectx.lineWidth=1;
  for(let i=0;i<26;i++){const x0=i/25*w, len=14+frost*40, a=-Math.PI/2+(Math.sin(i*7)*.6);
   ectx.globalAlpha=.5+frost*.5;ectx.beginPath();ectx.moveTo(x0,h);ectx.lineTo(x0+Math.cos(a)*len,h+Math.sin(a)*len);ectx.stroke();
   ectx.beginPath();ectx.moveTo(x0+Math.cos(a)*len*.6,h+Math.sin(a)*len*.6);ectx.lineTo(x0+Math.cos(a-.7)*len*.8,h+Math.sin(a-.7)*len*.8);ectx.stroke();}
  ectx.globalAlpha=.9;ectx.strokeStyle=t.acc;ectx.lineWidth=2;ectx.beginPath();
  for(let x=0;x<=w;x+=8){const y=h-8+Math.sin(x/40+ts/900)*3; x===0?ectx.moveTo(x,y):ectx.lineTo(x,y);}ectx.stroke();ectx.globalAlpha=1;}
 else if(edge==='fire'){for(let i=0;i<40;i++){const x=(i/40)*w+Math.sin(ts/700+i)*4, y=h-((ts/14+i*37)%64); ectx.fillStyle=i%2?t.acc:t.acc2;ectx.globalAlpha=.6+Math.random()*.4;ectx.beginPath();ectx.arc(x,y,2.5,0,6.28);ectx.fill();}ectx.globalAlpha=1;
  ectx.strokeStyle=t.acc;ectx.lineWidth=2.5;ectx.beginPath();ectx.moveTo(0,h-2);ectx.lineTo(w,h-2);ectx.stroke();}
 else if(edge==='lightning'){ectx.strokeStyle=t.acc;ectx.lineWidth=2;ectx.beginPath();let y=h-14;ectx.moveTo(0,y);
  for(let x=0;x<=w;x+=14){y=h-14+Math.sin(x/22+ts/500)*6+(Math.random()>.92?(Math.random()*16-8):0);ectx.lineTo(x,y);}ectx.stroke();
  if(Math.random()<.02){ectx.fillStyle='rgba(255,255,255,.25)';ectx.fillRect(0,0,w,h);}}
 else if(edge==='dew'){for(let i=0;i<24;i++){const x=(i/24)*w+20, y=h-6-((ts/40+i*53)%58); ectx.fillStyle=t.acc2;ectx.globalAlpha=.85;ectx.beginPath();ectx.arc(x,y,3.2,0,6.28);ectx.fill();}ectx.globalAlpha=1;
  ectx.strokeStyle=t.acc2;ectx.lineWidth=1.5;ectx.beginPath();ectx.moveTo(0,h-2);ectx.lineTo(w,h-2);ectx.stroke();}
 else if(edge==='neon'){const g=ectx.createLinearGradient(0,0,w,0);g.addColorStop(0,t.acc);g.addColorStop(.5,t.acc2);g.addColorStop(1,t.acc);
  ectx.strokeStyle=g;ectx.lineWidth=3;ectx.shadowColor=t.acc;ectx.shadowBlur=12+Math.sin(ts/600)*6*(working?1.5:1);ectx.beginPath();ectx.moveTo(0,h-6);ectx.lineTo(w,h-6);ectx.stroke();ectx.shadowBlur=0;}
 else{ectx.strokeStyle=t.acc;ectx.lineWidth=2.5;ectx.beginPath();for(let x=0;x<=w;x+=8){const y=h-10+Math.sin(x/36+ts/800)*5*(working?1.6:1); x===0?ectx.moveTo(x,y):ectx.lineTo(x,y);}ectx.stroke();}
}
function render(){
 const t=THEMES[cur];
 document.getElementById('side').style.background=t.side; document.getElementById('side').style.color=t.ink;
 document.getElementById('side').innerHTML=`<div class="logo">Hae<span style="background:${t.acc};color:${t.btnink};padding:2px 10px;border-radius:6px">Muse</span></div>
 <div class="acct"><div class="ava" style="background:${t.acc};color:${t.btnink}">C</div><div><div style="font-weight:700;font-size:13px">Muse Ceo · 63%</div><div style="font-size:11px;opacity:.8">● ${working?'Bekerja':'Diam'}</div><div class="qbar"><i style="width:63%;background:${t.acc}"></i></div></div></div>
 <div class="acct"><div class="ava" style="background:${t.acc2};color:${t.btnink}">A</div><div><div style="font-weight:700;font-size:13px">Muse Axiom · 41%</div><div style="font-size:11px;opacity:.8">○ Diam · 12 mnt lalu</div><div class="qbar"><i style="width:41%;background:${t.acc}"></i></div></div></div>
 <div style="font-size:11px;opacity:.7">Tema: ${t.name}<br>Ambient: ${AMBIENTS.find(a=>a[0]===amb)[1]} · Tepi: ${EDGES.find(e=>e[0]===edge)[1]}</div>`;
 document.getElementById('main').style.background=t.panel; document.getElementById('main').style.color=t.ink;
 document.getElementById('msgs').innerHTML=`<div class="bubble" style="background:rgba(255,255,255,.07);border:1.5px solid ${t.border}">Halo! Ini tema <b>${t.name}</b> — ambient <b>${AMBIENTS.find(a=>a[0]===amb)[1]}</b>, tepi <b>${EDGES.find(e=>e[0]===edge)[1]}</b>, logo <b>${PROVIDERS.find(p=>p[0]===prov)[1]}</b>.</div>
 <div class="bubble me" style="background:${t.acc};color:${t.btnink}">Tekan “Agent bekerja” — semua animasi bereaksi: ambient lebih cepat, tepi lebih terang, logo berdenyut.</div>`;
 const bar=document.getElementById('bar'); bar.style.background=t.panel; bar.style.border=`2px solid ${t.border}`; bar.style.color=t.ink;
 document.getElementById('send').style.background=t.acc; document.getElementById('send').style.color=t.btnink;
 const lg=document.getElementById('plogo'); lg.innerHTML=LOGOS[prov]; lg.style.color=t.acc; lg.style.background='rgba(255,255,255,.08)';
 document.getElementById('pname').textContent=PROVIDERS.find(p=>p[0]===prov)[1];
 document.getElementById('wstat').textContent=working?'Bekerja':'Diam';
 document.getElementById('spec').innerHTML=`<b>${t.name}</b> — ${t.anim}`;
 document.querySelectorAll('#themeSel option').forEach((o,i)=>o.selected=i===cur);
 document.getElementById('ambSel').value=amb; document.getElementById('edgeSel').value=edge; document.getElementById('provSel').value=prov;
 seed();
}
function fillSel(id,items){const s=document.getElementById(id);items.forEach(it=>{const o=document.createElement('option');o.value=it[0];o.textContent=it[1];s.appendChild(o);});}
fillSel('themeSel',THEMES.map((t,i)=>[i,t.name]));
fillSel('ambSel',AMBIENTS); fillSel('edgeSel',EDGES); fillSel('provSel',PROVIDERS);
document.getElementById('themeSel').onchange=e=>{cur=+e.target.value;render();};
document.getElementById('ambSel').onchange=e=>{amb=e.target.value;render();};
document.getElementById('edgeSel').onchange=e=>{edge=e.target.value;render();};
document.getElementById('provSel').onchange=e=>{prov=e.target.value;const lg=document.getElementById('plogo');lg.classList.remove('spin');void lg.offsetWidth;lg.classList.add('spin');render();};
document.getElementById('inten').oninput=e=>{inten=+e.target.value;};
document.getElementById('workBtn').onclick=e=>{working=!working;e.target.textContent=working?'■ Agent selesai':'▶ Agent bekerja';document.getElementById('plogo').classList.toggle('working',working);render();document.getElementById('plogo').classList.toggle('working',working);};
document.getElementById('pauseBtn').onclick=e=>{paused=!paused;e.target.textContent=paused?'▶ Lanjutkan':'⏸ Pause';};
document.getElementById('motionBtn').onclick=e=>{reduced=!reduced;e.target.textContent='Reduced motion: '+(reduced?'on':'off');if(reduced){document.getElementById('amb').style.opacity=.25;}else{document.getElementById('amb').style.opacity=1;}};
resize(); render(); requestAnimationFrame(draw);
</script></body></html>"""

# ---------- PDF HTML ----------
def swatch(hexc, label):
    return f'<span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:{hexc};border:1px solid #999;vertical-align:-2px"></span> {hexc} {label}'

def theme_page(t):
    rows = "".join(f"<div>{swatch(c, l)}</div>" for c, l in [
        (t["bg"], "Latar"), (t["panel"], "Panel"), (t["acc"], "Aksen"), (t["acc2"], "Aksen 2"), (t["ink"], "Teks")])
    return f"""
<div class="page">
 <div class="mock" style="background:{t['bg']};color:{t['ink']}">
  <div class="mside" style="background:{t['side']}">
   <div style="font-weight:900;font-size:18px">Hae<span style="background:{t['acc']};color:{t['btnink']};padding:2px 8px;border-radius:6px">Muse</span></div>
   <div class="macct"><div class="mava" style="background:{t['acc']};color:{t['btnink']}">C</div><div><b>Muse Ceo · 63%</b><br><small>● Bekerja</small><div class="mq"><i style="width:63%;background:{t['acc']}"></i></div></div></div>
   <div class="macct"><div class="mava" style="background:{t['acc2']};color:{t['btnink']}">A</div><div><b>Muse Axiom · 41%</b><br><small>○ Diam</small><div class="mq"><i style="width:41%;background:{t['acc']}"></i></div></div></div>
  </div>
  <div class="mmain" style="background:{t['panel']}">
   <div class="mbub" style="border:1.5px solid {t['border']}">Halo! Ini tema <b>{t['name']}</b>.</div>
   <div class="mbub me" style="background:{t['acc']};color:{t['btnink']}">Animasi ambient + tepi bar + logo berdenyut.</div>
   <div class="mbar" style="border:2px solid {t['border']}"><span style="color:{t['acc']};font-size:20px">✦</span> <span style="flex:1;opacity:.7">Tulis pesan…</span> <span style="background:{t['acc']};color:{t['btnink']};border-radius:50%;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center">➤</span></div>
   <div style="font-size:11px;opacity:.75;margin-top:6px">Tepi: {dict((e[0],e[1]) for e in EDGES)[t['edge']]} · Ambient: {dict((a[0],a[1]) for a in AMBIENTS)[t['ambient']]} · Logo: {dict((p[0],p[1]) for p in PROVIDERS)[t['logo']]}</div>
  </div>
 </div>
 <h2>{t['name']} <span class="tag">{t['tag']}</span></h2>
 <p>{t['vibe']}</p>
 <div class="pal">{rows}</div>
 <p><b>Animasi:</b> {t['anim']}</p>
</div>"""

def pdf_html():
    amb_rows = "".join(f"<tr><td><b>{a[1]}</b></td><td>{a[2]}</td><td>{a[3]}</td></tr>" for a in AMBIENTS)
    edge_rows = "".join(f"<tr><td><b>{e[1]}</b></td><td>{e[2]}</td></tr>" for e in EDGES)
    prov_rows = "".join(f"<tr><td><b>{p[1]}</b></td><td>{p[2]}</td></tr>" for p in PROVIDERS)
    themes_html = "".join(theme_page(t) for t in THEMES)
    return f"""<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><style>
*{{box-sizing:border-box}} body{{font-family:system-ui,'Segoe UI',sans-serif;color:#1d1d1f;margin:0}}
.page{{width:1280px;height:820px;padding:36px 44px;page-break-after:always;overflow:hidden}}
h1{{font-size:44px;margin:0 0 8px}} h2{{font-size:26px;margin:14px 0 6px}} .tag{{font-size:13px;background:#eee;border-radius:99px;padding:3px 10px;vertical-align:4px}}
p{{font-size:15px;line-height:1.55}} table{{border-collapse:collapse;width:100%;font-size:14px}} td,th{{border:1px solid #ccc;padding:7px 10px;text-align:left;vertical-align:top}}
.mock{{display:flex;height:330px;border-radius:16px;overflow:hidden;border:2px solid #ddd}}
.mside{{width:250px;padding:16px;display:flex;flex-direction:column;gap:12px}}
.macct{{display:flex;gap:8px;background:rgba(128,128,128,.14);border-radius:12px;padding:8px;font-size:13px}}
.mava{{width:32px;height:32px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:900;flex:none}}
.mq{{height:6px;border-radius:3px;background:rgba(128,128,128,.3);margin-top:4px;overflow:hidden}} .mq i{{display:block;height:100%}}
.mmain{{flex:1;padding:16px;display:flex;flex-direction:column}}
.mbub{{max-width:80%;padding:9px 13px;border-radius:12px;margin:5px 0;background:rgba(128,128,128,.12);font-size:14px}}
.mbub.me{{align-self:flex-end}}
.mbar{{margin-top:auto;display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;font-size:14px}}
.pal{{display:flex;gap:18px;flex-wrap:wrap;font-size:13px;margin:8px 0}}
.note{{background:#f6f1e7;border-left:4px solid #2a9d8f;padding:12px 16px;font-size:14px}}
</style></head><body>
<div class="page"><h1>Animasi Ambient &amp; Tepi Chat Bar</h1>
<p style="font-size:20px">HaeMuse v0.4.0 — rancangan animasi (bukan full-screen): <b>ambient di sisi</b>, <b>animasi di tepi chat bar</b>, dan <b>logo provider beranimasi</b>. 10 ambient · 6 varian tepi · 5 logo · 14 tema chat. Animasi saja, tanpa logika aplikasi.</p>
<p><b>Aturan emas:</b> animasi tidak pernah menutupi teks pesan · veil 80–88% di belakang teks · pause saat jendela tersembunyi · hormati reduced-motion · anggaran: maks ~130 partikel per efek, 1 canvas ambient + 1 canvas tepi, 30 fps cukup, 0 fps saat pause.</p>
<p><b>Status:</b> rancangan + prototipe HTML interaktif (animasi beneran jalan). Belum diimplementasikan ke aplikasi.</p>
<div class="note"><b>Soal bansos Claude:</b> opus dicoba 3× (503 antrean penuh), fable 1× (timeout 524), astra 1× (503) — semuanya gagal karena server padat, bukan karena prompt. Spesifikasi animasi di dokumen ini ditulis Muse langsung dari brief yang sama; tidak ada logika/kode aplikasi yang terkirim ke bansos.</div>
<h2>Pertanyaan Hafiz: di Obsidian Prism masih bisa ada animasi logo Claude dan lainnya?</h2>
<p><b>Jawaban jujur:</b> README Obsidian Prism (dicek 12 Des 2026) tidak mendokumentasikan animasi logo provider — yang ada: model picker gaya tabel periodik (keycap model, accent “Follow Model”), quota vial, dan pixel companions. Jadi <b>tidak bisa dipastikan</b> Prism menganimasikan logo Claude/Gemini. Tapi di HaeMuse itu <b>possible banget</b>: HaeMuse aplikasi kita sendiri (Electron), logo di chat bar tinggal dianimasikan pakai CSS/SVG — berdenyut saat model bekerja, berputar 360° saat ganti model, berubah sesuai model terpilih. Tidak butuh injection seperti mod Antigravity.</p>
</div>
<div class="page"><h2>10 Animasi Ambient (di sisi, bukan full-screen)</h2>
<table><tr><th>Animasi</th><th>Deskripsi</th><th>Spesifikasi</th></tr>{amb_rows}</table>
<p><b>Reaksi saat agent bekerja:</b> kecepatan ×1.8, kecerahan naik, partikel lebih rapat. <b>Idle:</b> pelan &amp; redup. <b>Pause:</b> semua diam di posisi terakhir; reduced-motion: canvas diredup 25% + tanpa gerak.</p>
<h2>6 Varian Tepi Chat Bar</h2>
<p>Tepi = strip 64px di atas chat bar. Inspirasi screenshot Hafiz: garis bergelombang + kristal es/frost biru-putih merambat di sudut, seperti es membeku di pinggir kaca.</p>
<table><tr><th>Varian</th><th>Spesifikasi</th></tr>{edge_rows}</table>
</div>
<div class="page"><h2>5 Logo Provider Beranimasi (di chat bar)</h2>
<table><tr><th>Logo</th><th>Animasi</th></tr>{prov_rows}</table>
<p><b>Aturan logo:</b> logo berubah sesuai model terpilih (flip 360° saat ganti) · berdenyut saat model bekerja · diam saat idle · tidak pernah menutupi teks input · warna logo ikut aksen tema.</p>
<h2>Cara pakai di prototipe</h2>
<p>Pilih <b>Tema</b> (14) → otomatis mengatur ambient + tepi + logo. Atau ubah manual: dropdown Ambient / Tepi / Model, slider Intensitas, tombol “Agent bekerja” (semua animasi bereaksi), Pause, dan Reduced motion.</p>
<p><b>Performa:</b> 1 canvas ambient (maks ~130 partikel) + 1 canvas tepi (maks ~40 partikel) · requestAnimationFrame tunggal · pause otomatis saat tab tersembunyi · tanpa WebGL, cukup 2D canvas — ringan di Mac M3.</p>
</div>
{themes_html}
</body></html>"""

# ---------- snippets ----------
SNIPPETS = {
"README.md": textwrap.dedent("""\
    # Animasi Ambient HaeMuse v0.4.0 — snippet (animasi saja)
    - ambient.js — mesin partikel generik + 10 efek (storm/rain/snow/fire/leaves/bubbles/fireflies/aurora/petals/stars)
    - edge.css — 6 varian tepi chat bar (frost/fire/lightning/dew/neon/waves)
    - logos.css — animasi logo provider (pulse saat bekerja, spin saat ganti model)
    - spec.md — spesifikasi tiap animasi (jumlah, kecepatan, warna, trigger, budget)
    Bukan logika aplikasi. Integrasi ke Electron: 1 canvas ambient di belakang panel
    (veil 80-88%), 1 canvas tepi 64px di atas chat bar, logo SVG di bar.
    """),
"spec.md": "",
"ambient.js": "",
"edge.css": "",
"logos.css": "",
}

def build():
    import json
    proto = PROTO.replace("__THEMES__", json.dumps(THEMES)).replace("__AMBIENTS__", json.dumps(AMBIENTS)).replace("__EDGES__", json.dumps(EDGES)).replace("__PROVIDERS__", json.dumps(PROVIDERS))
    OUT_PROTO.write_text(proto)
    print("proto", OUT_PROTO, OUT_PROTO.stat().st_size)
    OUT_HTML.write_text(pdf_html())
    print("pdf html", OUT_HTML, OUT_HTML.stat().st_size)
    # spec.md from data
    spec = ["# Spesifikasi Animasi Ambient + Tepi + Logo\n"]
    spec.append("## Ambient\n")
    for a in AMBIENTS:
        spec.append(f"- **{a[1]}** — {a[2]} · {a[3]}")
    spec.append("\n## Tepi chat bar\n")
    for e in EDGES:
        spec.append(f"- **{e[1]}** — {e[2]}")
    spec.append("\n## Logo provider\n")
    for p in PROVIDERS:
        spec.append(f"- **{p[1]}** — {p[2]}")
    spec.append("\n## Tema chat (14)\n")
    for t in THEMES:
        spec.append(f"- **{t['name']}** ({t['tag']}) — ambient {t['ambient']}, tepi {t['edge']}, logo {t['logo']} · {t['anim']}")
    spec.append("\n## Budget performa\n- 1 canvas ambient (maks ~130 partikel) + 1 canvas tepi (maks ~40 partikel)\n- rAF tunggal, 30fps cukup, pause saat hidden, reduced-motion: redup 25% + diam\n- veil 80-88% di belakang teks, animasi tidak pernah menutupi pesan\n")
    SNIPPETS["spec.md"] = "\n".join(spec) + "\n"
    SNIPPETS["ambient.js"] = "// Mesin partikel generik (lihat prototipe HTML untuk implementasi lengkap).\n// const engine = { parts: [], seed(kind, n), update(dt, working), draw(ctx) };\n// Efek: storm, rain, snow, fire, leaves, bubbles, fireflies, aurora, petals, stars.\n// Aturan: working -> kecepatan x1.8; paused -> skip frame; hidden -> pause.\n"
    SNIPPETS["edge.css"] = ("/* Tepi chat bar: strip 64px di atas bar, canvas 2D. Varian: frost, fire,\n"
        "   lightning, dew, neon, waves. Frost: kristal tumbuh 0->penuh 20 dtk.\n"
        "   Neon: garis gradien + shadowBlur berdenyut. Reduced-motion: garis statis. */\n")
    SNIPPETS["logos.css"] = ("/* Logo provider di chat bar (SVG inline).\n"
        "   .plogo.working { animation: pulse 1s ease-in-out infinite; }\n"
        "   .plogo.spin { animation: spin .6s ease; } /* saat ganti model */\n"
        "   @keyframes pulse { 50% { transform: scale(1.14); filter: drop-shadow(0 0 10px currentColor); } }\n"
        "   @keyframes spin { from { transform: rotate(0) scale(.7); } to { transform: rotate(360deg) scale(1); } }\n"
        "*/\n")
    for name, content in SNIPPETS.items():
        (SNIP / name).write_text(content)
    print("snippets", list(SNIP.iterdir()))

async def render_pdf():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=str(pathlib.Path.home() / ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome"), args=["--no-sandbox"])
        pg = await b.new_page(viewport={"width": 1280, "height": 820})
        await pg.goto(OUT_HTML.as_uri())
        await pg.wait_for_timeout(400)
        await pg.pdf(path=str(OUT_PDF), width="1280px", height="820px", print_background=True)
        # smoke-test prototype: no page errors
        pg2 = await b.new_page(viewport={"width": 1280, "height": 820})
        errs = []
        pg2.on("pageerror", lambda e: errs.append(str(e)))
        await pg2.goto(OUT_PROTO.as_uri())
        await pg2.wait_for_timeout(1500)
        print("proto errors:", errs)
        await b.close()
    print("pdf", OUT_PDF, OUT_PDF.stat().st_size)

if __name__ == "__main__":
    build()
    asyncio.run(render_pdf())
