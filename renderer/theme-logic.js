'use strict';
/*
 * HaeMuse — 25-Theme Registry, Custom Theme Studio & Animation Config (v0.4.0)
 *
 * Sumber palet 19 tema ASCII: erlttt0/antigravity-ascii-wallpapers (MIT)
 * sesuai spesifikasi di:
 *  - v4-design/build-tema-tiktok.py (Batch 1: 5 tema)
 *  - v4-design/build-tema-tambahan-2.py (Batch 2: 8 tema)
 *  - v4-design/build-tema-tambahan-3.py (Batch 3: 6 tema)
 *  - v4-design/animasi-ambient/spec.md & HaeMuse-Animasi-Ambient-Prototipe.html
 *
 * Tanpa preset anime bawaan (hak cipta) — live wallpaper hanya dari upload user.
 * Modul murni tanpa dependensi Electron/DOM agar bisa dipakai di main, renderer, dan test.
 */
(function (root, factory) {
  const exportsObj = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  }
  if (root) {
    root.HAE_THEME_LOGIC = exportsObj;
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MAX_AMBIENT_PARTICLES = 130;
  const MAX_EDGE_PARTICLES = 40;
  const TARGET_FPS = 30;
  const DEFAULT_VEIL = 0.84;
  const MAX_SAVED_WALLPAPERS = 30;

  const WALLPAPER_FITS = [
    { id: 'cover', name: 'Penuh (Cover)' },
    { id: 'contain', name: 'Utuh (Contain)' },
  ];
  const WALLPAPER_FIT_IDS = WALLPAPER_FITS.map((f) => f.id);

  const WALLPAPER_POSITIONS = [
    { id: 'center', name: 'Tengah' },
    { id: 'top', name: 'Atas' },
    { id: 'bottom', name: 'Bawah' },
    { id: 'left', name: 'Kiri' },
    { id: 'right', name: 'Kanan' },
    { id: 'top left', name: 'Kiri Atas' },
    { id: 'top right', name: 'Kanan Atas' },
    { id: 'bottom left', name: 'Kiri Bawah' },
    { id: 'bottom right', name: 'Kanan Bawah' },
  ];
  const WALLPAPER_POSITION_IDS = WALLPAPER_POSITIONS.map((p) => p.id);

  const BUBBLE_STYLES = [
    { id: 'default', name: 'Ikut Tema', desc: 'Gunakan bentuk bawaan tema aktif' },
    { id: 'rounded', name: 'Bulat Halus', desc: 'Sudut membulat modern & lembut' },
    { id: 'brutal', name: 'Neo Brutal', desc: 'Border tebal + bayangan keras semi-3D' },
    { id: 'pill', name: 'Kapsul Lembut', desc: 'Sudut sangat bulat bergaya pastel' },
    { id: 'glass', name: 'Kaca Buram', desc: 'Lapisan tembus cahaya dengan kilau tepi' },
    { id: 'terminal', name: 'Terminal Kode', desc: 'Sudut tegas + garis aksen kiri ala terminal' },
    { id: 'outlined', name: 'Garis Aksen', desc: 'Panel bersih dengan garis batas aksen tegas' },
  ];

  const COMPOSER_STYLES = [
    { id: 'default', name: 'Ikut Tema', desc: 'Gunakan frame composer bawaan tema aktif' },
    { id: 'clean', name: 'Minimal Bersih', desc: 'Frame halus tanpa ornamen berlebih' },
    { id: 'brutal', name: 'Frame 3D Tegas', desc: 'Border tebal + bayangan blok keras' },
    { id: 'glass', name: 'Kaca Mengambang', desc: 'Frosted glass blur + highlight atas' },
    { id: 'neon', name: 'Bingkai Neon', desc: 'Garis bercahaya mengikuti aksen tema' },
    { id: 'soft', name: 'Kartu Lembut', desc: 'Sudut bulat lebar & bayangan halus' },
    { id: 'terminal', name: 'Prompt Terminal', desc: 'Frame mono tegas dengan aksen kiri' },
  ];

  const AMBIENT_EFFECTS = [
    { id: 'auto', name: 'Ikut Tema', particles: 0, desc: 'Otomatis mengikuti suasana tema aktif' },
    { id: 'none', name: 'Mati', particles: 0, desc: 'Tanpa partikel ambient di sisi' },
    { id: 'storm', name: 'Badai Petir', particles: 130, desc: 'Kilat + hujan deras · 130 hujan · kilat 4–9 dtk' },
    { id: 'rain', name: 'Hujan', particles: 110, desc: 'Hujan tenang + riak · 110 hujan · 300 px/dtk' },
    { id: 'snow', name: 'Salju', particles: 90, desc: 'Keping salju bergoyang · 90 keping · 25 px/dtk' },
    { id: 'fire', name: 'Api / Bara', particles: 70, desc: 'Bara naik + nyala berdenyut · 70 bara · 60 px/dtk' },
    { id: 'leaves', name: 'Daun Gugur', particles: 40, desc: 'Daun jatuh berputar · 40 daun · 35 px/dtk' },
    { id: 'bubbles', name: 'Gelembung', particles: 60, desc: 'Gelembung naik bergoyang · 60 gelembung · 30 px/dtk' },
    { id: 'fireflies', name: 'Kunang-Kunang', particles: 45, desc: 'Kunang berkelip melayang · 45 kunang · kelip sinus' },
    { id: 'aurora', name: 'Aurora', particles: 2, desc: 'Pita cahaya bergelombang · 2 pita · 1 siklus/12 dtk' },
    { id: 'petals', name: 'Kelopak Sakura', particles: 45, desc: 'Kelopak jatuh berputar · 45 kelopak · 22 px/dtk' },
    { id: 'stars', name: 'Langit Bintang', particles: 120, desc: 'Bintang berkelip + meteor · 120 bintang · meteor 1×/14 dtk' },
  ];

  const EDGE_EFFECTS = [
    { id: 'auto', name: 'Ikut Tema', particles: 0, desc: 'Otomatis cocok dengan tema aktif' },
    { id: 'none', name: 'Mati', particles: 0, desc: 'Tanpa animasi tepi di atas chat bar' },
    { id: 'frost', name: 'Es Beku (Frost)', particles: 26, desc: 'Kristal es merambat dari sudut + garis bergelombang biru-putih' },
    { id: 'fire', name: 'Api Membara', particles: 40, desc: 'Bara oranye naik di sepanjang tepi bar + garis pijar berdenyut' },
    { id: 'lightning', name: 'Petir Merambat', particles: 24, desc: 'Garis petir zig-zag merambat di atas bar + flash singkat acak' },
    { id: 'dew', name: 'Embun', particles: 24, desc: 'Tetes embun mengembun di tepi lalu meluncur pelan ke bawah' },
    { id: 'neon', name: 'Neon', particles: 12, desc: 'Garis neon gradien berdenyut halus di atas bar' },
    { id: 'waves', name: 'Gelombang', particles: 12, desc: 'Garis bergelombang sinus bergerak pelan di atas bar' },
  ];

  // v0.4.3 — LOGO RESMI HD (12 Des 2026, 23:04 WIB): semua logo geometris
  // buatan sendiri DIHAPUS total (Hafiz: "apaan banget kek gitu jelek").
  // 8 logo di bawah ini adalah merek resmi, inline SVG (vektor = tajam di 44px):
  //  - Muse: ikon resmi "M" dari muse.ai (Wikimedia Commons, File:Muse_icon.svg,
  //    sumber muse.ai, Meta Platforms; gradien biru resmi #0082FB-#0064E0-#0040DC).
  //  - Claude, Gemini, GPT/OpenAI, DeepSeek, Qwen, Ollama, Kimi: path resmi dari
  //    Simple Icons (simple-icons.org, lisensi CC0), warna hex resmi tiap merek.
  //  - "API Sendiri" DIHAPUS: tidak ada mereknya — provider tanpa logo resmi
  //    tidak menampilkan logo sama sekali (detectProviderLogo -> null).
  //  - Logo monokrom hitam (GPT, Ollama, Kimi) di tema gelap di-override ke putih
  //    lewat CSS (styles.css, body[data-theme="dark"] .plogo[data-provider=...]).
  const PROVIDER_LOGOS = {
    muse: {
      id: 'muse',
      name: 'Muse',
      desc: 'Logo resmi Muse (Meta) — ikon “M” dari muse.ai.',
      color: '#0082FB',
      svg: '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="museLogoGrad" x1="133.245" y1="109.046" x2="24.9203" y2="-12.5565" gradientUnits="userSpaceOnUse"><stop offset="0.254808" stop-color="#0082FB"/><stop offset="0.697115" stop-color="#0064E0"/><stop offset="1" stop-color="#0040DC"/></linearGradient></defs><path d="M24.6257 16.1214C28.2365 16.1214 30.8187 18.9408 30.8187 23.3643C30.8185 27.7868 30.1055 31.7765 28.9225 40.2466C28.0743 46.1813 26.62 55.2418 26.0132 59.0088C27.1782 56.7815 29.9074 51.5757 30.3914 50.5982C36.1081 39.061 42.0657 28.7544 43.7826 26.0254C46.0594 22.382 48.062 20.9229 51.1597 20.9229C52.7685 20.923 54.6826 21.7357 55.6315 22.819C56.9178 24.2895 57.1859 26.6602 57.1411 29.244C57.0738 33.2073 56.5599 39.5264 55.8553 46.5698C55.5416 49.7057 54.9365 56.1066 54.5288 60.4004C58.1883 53.8532 64.9609 41.8109 67.6921 37.6058C70.0727 33.9402 72.466 31.5797 75.6836 31.5796C78.4595 31.5796 81.8809 33.5416 81.6772 38.7573C81.3774 46.4556 80.2673 63.2232 79.7607 70.7479C83.1662 65.7913 87.6377 58.4543 89.3148 55.6966C91.0104 52.908 92.75 50.6542 95.3898 50.5778C98.0987 50.4995 99.913 52.341 99.9959 55.1839C100.078 58.0277 98.3835 61.2256 96.1344 64.856C93.6937 68.7957 90.9621 73.0123 87.6383 76.9491C84.3148 80.8856 81.2604 83.8782 76.5991 83.8786C72.4243 83.8786 69.4869 81.1043 69.283 76.0254C69.1768 73.364 69.6804 67.6405 70.0602 63.1673C70.5 57.9875 71.0315 52.9861 71.403 49.6786C67.7337 56.3979 60.0101 70.4676 56.5348 75.9603C53.1343 81.3339 51.4774 83.2269 47.8882 83.2275C44.2977 83.2275 42.7226 80.6416 42.6717 76.7497C42.6142 72.5285 45.7852 47.1821 46.8587 38.737C45.1183 42.4616 40.839 51.6056 38.1551 57.0435C35.5587 62.3055 31.204 71.3978 28.0436 76.6357C25.7668 80.4094 23.2092 83.2273 19.4173 83.2275C15.6252 83.2275 13.4847 80.6784 13.4847 76.5788C13.4847 72.4794 14.6716 65.6492 15.9465 57.1777C16.5839 53.0781 17.3108 48.6133 18.1315 43.8761C18.7324 40.448 19.7764 34.4169 20.4183 30.7129C17.502 35.2539 12.2536 43.4278 10.6567 45.8903C8.88113 48.6291 7.28747 50.626 4.64681 50.6266C1.7329 50.6266 0.000532901 48.3522 0 45.7113C0 43.0703 1.34323 41.0344 3.52376 37.4512C6.32403 32.8465 11.3578 26.57 14.1154 23.2747C17.3656 19.3912 20.6139 16.1219 24.6257 16.1214Z" fill="url(#museLogoGrad)"/></svg>',
    },
    claude: {
      id: 'claude',
      name: 'Claude',
      desc: 'Logo resmi Claude (Anthropic) — Simple Icons, CC0.',
      color: '#D97757',
      svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/></svg>',
    },
    gemini: {
      id: 'gemini',
      name: 'Gemini',
      desc: 'Logo resmi Google Gemini — Simple Icons, CC0.',
      color: '#8E75B2',
      svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"/></svg>',
    },
    gpt: {
      id: 'gpt',
      name: 'GPT',
      desc: 'Logo resmi OpenAI — Simple Icons, CC0 (monokrom hitam).',
      color: '#000000',
      svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/></svg>',
    },
    deepseek: {
      id: 'deepseek',
      name: 'DeepSeek',
      desc: 'Logo resmi DeepSeek — Simple Icons, CC0.',
      color: '#5786FE',
      svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.748 4.651c-.254-.124-.364.113-.512.233-.051.04-.094.09-.137.137-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.155-.708-.311-.955-.65-.172-.24-.219-.509-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.094.172.187.129.323-.082.28-.18.553-.266.833-.055.179-.137.218-.328.14a5.5 5.5 0 0 1-1.737-1.179c-.857-.828-1.631-1.743-2.597-2.46a12 12 0 0 0-.689-.47c-.985-.957.13-1.743.387-1.836.27-.098.094-.433-.778-.428-.872.003-1.67.295-2.687.685a3 3 0 0 1-.465.136 9.6 9.6 0 0 0-2.883-.101c-1.885.21-3.39 1.1-4.497 2.622C.082 8.776-.231 10.854.152 13.02c.403 2.284 1.568 4.175 3.36 5.653 1.857 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.132-.284 4.994-1.86.47.234.962.328 1.78.398.629.058 1.235-.031 1.705-.129.735-.155.684-.836.418-.961-2.155-1.004-1.682-.595-2.112-.926 1.095-1.295 2.768-3.598 3.284-6.733.05-.346.115-.834.108-1.114-.004-.171.035-.238.23-.257a4.2 4.2 0 0 0 1.545-.475c1.397-.763 1.96-2.016 2.093-3.517.02-.23-.004-.467-.247-.588M11.58 18.168c-2.088-1.642-3.101-2.183-3.52-2.16-.39.024-.32.472-.234.763.09.288.207.487.371.74.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.168-1.361-.801-2.5-1.86-3.301-3.306-.775-1.393-1.225-2.888-1.299-4.482-.02-.385.094-.522.477-.592a4.7 4.7 0 0 1 1.53-.038c2.131.311 3.946 1.264 5.467 2.774.868.86 1.525 1.887 2.202 2.89.72 1.066 1.494 2.082 2.48 2.915.348.291.626.513.892.677-.802.09-2.14.109-3.055-.615zm1.001-6.44a.306.306 0 0 1 .415-.287.3.3 0 0 1 .113.074.3.3 0 0 1 .086.214c0 .17-.136.307-.308.307a.303.303 0 0 1-.306-.307m3.11 1.596c-.2.081-.4.151-.591.16a1.25 1.25 0 0 1-.798-.254c-.274-.23-.47-.358-.551-.758a1.7 1.7 0 0 1 .015-.588c.07-.327-.007-.537-.238-.727-.188-.156-.426-.199-.689-.199a.6.6 0 0 1-.254-.078.253.253 0 0 1-.114-.358 1 1 0 0 1 .192-.21c.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.392.451.462.576.685.915.176.264.336.536.446.848.066.194-.02.353-.25.45"/></svg>',
    },
    qwen: {
      id: 'qwen',
      name: 'Qwen',
      desc: 'Logo resmi Qwen (Alibaba) — Simple Icons, CC0.',
      color: '#6950EF',
      svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.919 14.545 20.817 9.17l1.47-2.544a.56.56 0 0 0 0-.566l-1.633-2.83a.57.57 0 0 0-.49-.283h-6.207L12.487.402a.57.57 0 0 0-.49-.284H8.732a.56.56 0 0 0-.49.284L5.139 5.775h-2.94a.56.56 0 0 0-.49.284L.077 8.887a.56.56 0 0 0 0 .567L3.18 14.83l-1.47 2.545a.56.56 0 0 0 0 .566l1.634 2.83a.57.57 0 0 0 .49.283h6.205l1.47 2.545a.57.57 0 0 0 .49.284h3.266a.57.57 0 0 0 .49-.284l3.104-5.375h2.94a.57.57 0 0 0 .49-.283l1.634-2.828a.55.55 0 0 0-.004-.568M8.733.686l1.634 2.828-1.634 2.828H21.8L20.164 9.17H7.425L5.63 6.06Zm1.306 19.801-6.205-.002 1.634-2.83h3.265L2.201 6.344h3.267q3.182 5.517 6.367 11.032zm10.124-5.66L18.53 12l-6.532 11.315-1.634-2.83c2.129-3.673 4.25-7.351 6.373-11.028h3.592l3.102 5.374z"/></svg>',
    },
    ollama: {
      id: 'ollama',
      name: 'Ollama / Lokal',
      desc: 'Logo resmi Ollama — Simple Icons, CC0 (monokrom hitam).',
      color: '#000000',
      svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.361 10.26a.894.894 0 0 0-.558.47l-.072.148.001.207c0 .193.004.217.059.353.076.193.152.312.291.448.24.238.51.3.872.205a.86.86 0 0 0 .517-.436.752.752 0 0 0 .08-.498c-.064-.453-.33-.782-.724-.897a1.06 1.06 0 0 0-.466 0zm-9.203.005c-.305.096-.533.32-.65.639a1.187 1.187 0 0 0-.06.52c.057.309.31.59.598.667.362.095.632.033.872-.205.14-.136.215-.255.291-.448.055-.136.059-.16.059-.353l.001-.207-.072-.148a.894.894 0 0 0-.565-.472 1.02 1.02 0 0 0-.474.007Zm4.184 2c-.131.071-.223.25-.195.383.031.143.157.288.353.407.105.063.112.072.117.136.004.038-.01.146-.029.243-.02.094-.036.194-.036.222.002.074.07.195.143.253.064.052.076.054.255.059.164.005.198.001.264-.03.169-.082.212-.234.15-.525-.052-.243-.042-.28.087-.355.137-.08.281-.219.324-.314a.365.365 0 0 0-.175-.48.394.394 0 0 0-.181-.033c-.126 0-.207.03-.355.124l-.085.053-.053-.032c-.219-.13-.259-.145-.391-.143a.396.396 0 0 0-.193.032zm.39-2.195c-.373.036-.475.05-.654.086-.291.06-.68.195-.951.328-.94.46-1.589 1.226-1.787 2.114-.04.176-.045.234-.045.53 0 .294.005.357.043.524.264 1.16 1.332 2.017 2.714 2.173.3.033 1.596.033 1.896 0 1.11-.125 2.064-.727 2.493-1.571.114-.226.169-.372.22-.602.039-.167.044-.23.044-.523 0-.297-.005-.355-.045-.531-.288-1.29-1.539-2.304-3.072-2.497a6.873 6.873 0 0 0-.855-.031zm.645.937a3.283 3.283 0 0 1 1.44.514c.223.148.537.458.671.662.166.251.26.508.303.82.02.143.01.251-.043.482-.08.345-.332.705-.672.957a3.115 3.115 0 0 1-.689.348c-.382.122-.632.144-1.525.138-.582-.006-.686-.01-.853-.042-.57-.107-1.022-.334-1.35-.68-.264-.28-.385-.535-.45-.946-.03-.192.025-.509.137-.776.136-.326.488-.73.836-.963.403-.269.934-.46 1.422-.512.187-.02.586-.02.773-.002zm-5.503-11a1.653 1.653 0 0 0-.683.298C5.617.74 5.173 1.666 4.985 2.819c-.07.436-.119 1.04-.119 1.503 0 .544.064 1.24.155 1.721.02.107.031.202.023.208a8.12 8.12 0 0 1-.187.152 5.324 5.324 0 0 0-.949 1.02 5.49 5.49 0 0 0-.94 2.339 6.625 6.625 0 0 0-.023 1.357c.091.78.325 1.438.727 2.04l.13.195-.037.064c-.269.452-.498 1.105-.605 1.732-.084.496-.095.629-.095 1.294 0 .67.009.803.088 1.266.095.555.288 1.143.503 1.534.071.128.243.393.264.407.007.003-.014.067-.046.141a7.405 7.405 0 0 0-.548 1.873c-.062.417-.071.552-.071.991 0 .56.031.832.148 1.279L3.42 24h1.478l-.05-.091c-.297-.552-.325-1.575-.068-2.597.117-.472.25-.819.498-1.296l.148-.29v-.177c0-.165-.003-.184-.057-.293a.915.915 0 0 0-.194-.25 1.74 1.74 0 0 1-.385-.543c-.424-.92-.506-2.286-.208-3.451.124-.486.329-.918.544-1.154a.787.787 0 0 0 .223-.531c0-.195-.07-.355-.224-.522a3.136 3.136 0 0 1-.817-1.729c-.14-.96.114-2.005.69-2.834.563-.814 1.353-1.336 2.237-1.475.199-.033.57-.028.776.01.226.04.367.028.512-.041.179-.085.268-.19.374-.431.093-.215.165-.333.36-.576.234-.29.46-.489.822-.729.413-.27.884-.467 1.352-.561.17-.035.25-.04.569-.04.319 0 .398.005.569.04a4.07 4.07 0 0 1 1.914.997c.117.109.398.457.488.602.034.057.095.177.132.267.105.241.195.346.374.43.14.068.286.082.503.045.343-.058.607-.053.943.016 1.144.23 2.14 1.173 2.581 2.437.385 1.108.276 2.267-.296 3.153-.097.15-.193.27-.333.419-.301.322-.301.722-.001 1.053.493.539.801 1.866.708 3.036-.062.772-.26 1.463-.533 1.854a2.096 2.096 0 0 1-.224.258.916.916 0 0 0-.194.25c-.054.109-.057.128-.057.293v.178l.148.29c.248.476.38.823.498 1.295.253 1.008.231 2.01-.059 2.581a.845.845 0 0 0-.044.098c0 .006.329.009.732.009h.73l.02-.074.036-.134c.019-.076.057-.3.088-.516.029-.217.029-1.016 0-1.258-.11-.875-.295-1.57-.597-2.226-.032-.074-.053-.138-.046-.141.008-.005.057-.074.108-.152.376-.569.607-1.284.724-2.228.031-.26.031-1.378 0-1.628-.083-.645-.182-1.082-.348-1.525a6.083 6.083 0 0 0-.329-.7l-.038-.064.131-.194c.402-.604.636-1.262.727-2.04a6.625 6.625 0 0 0-.024-1.358 5.512 5.512 0 0 0-.939-2.339 5.325 5.325 0 0 0-.95-1.02 8.097 8.097 0 0 1-.186-.152.692.692 0 0 1 .023-.208c.208-1.087.201-2.443-.017-3.503-.19-.924-.535-1.658-.98-2.082-.354-.338-.716-.482-1.15-.455-.996.059-1.8 1.205-2.116 3.01a6.805 6.805 0 0 0-.097.726c0 .036-.007.066-.015.066a.96.96 0 0 1-.149-.078A4.857 4.857 0 0 0 12 3.03c-.832 0-1.687.243-2.456.698a.958.958 0 0 1-.148.078c-.008 0-.015-.03-.015-.066a6.71 6.71 0 0 0-.097-.725C8.997 1.392 8.337.319 7.46.048a2.096 2.096 0 0 0-.585-.041Zm.293 1.402c.248.197.523.759.682 1.388.03.113.06.244.069.292.007.047.026.152.041.233.067.365.098.76.102 1.24l.002.475-.12.175-.118.178h-.278c-.324 0-.646.041-.954.124l-.238.06c-.033.007-.038-.003-.057-.144a8.438 8.438 0 0 1 .016-2.323c.124-.788.413-1.501.696-1.711.067-.05.079-.049.157.013zm9.825-.012c.17.126.358.46.498.888.28.854.36 2.028.212 3.145-.019.14-.024.151-.057.144l-.238-.06a3.693 3.693 0 0 0-.954-.124h-.278l-.119-.178-.119-.175.002-.474c.004-.669.066-1.19.214-1.772.157-.623.434-1.185.68-1.382.078-.062.09-.063.159-.012z"/></svg>',
    },
    kimi: {
      id: 'kimi',
      name: 'Kimi',
      desc: 'Logo resmi Kimi (Moonshot AI) — Simple Icons, CC0 (monokrom hitam).',
      color: '#000000',
      svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.765.351C22.998.351 24 1.353 24 2.586S22.998 4.82 21.765 4.82h-1.974c-.15 0-.26-.12-.26-.26V2.586A2.237 2.237 0 0 1 21.765.35M9.41 13.388l8.447-8.377c.16-.16.07-.471-.14-.471h-4.55s-.1.02-.14.06l-9.099 9.029c-.14.14-.35.02-.35-.21V4.81c0-.15-.1-.27-.221-.27H.22c-.12 0-.22.12-.22.27v18.57c0 .15.1.27.22.27h3.137c.12 0 .22-.12.22-.27v-3.79c0-.08.03-.16.08-.21l2.826-2.796c.07-.07.16-.08.241-.03l7.546 5.551a8.9 8.9 0 0 0 4.018 1.493c.12.01.23-.11.23-.27V19.76c0-.14-.08-.25-.19-.26a5.8 5.8 0 0 1-2.355-.942l-6.533-4.73c-.14-.09-.15-.32-.03-.441"/></svg>',
    },
  };

  // Batas geser logo di bar prompt (px) — dipakai drag & tes unit.
  const LOGO_DRAG_MAX = 160;
  function clampLogoOffset(v, max) {
    const m = (typeof max === 'number' && Number.isFinite(max) && max > 0) ? max : LOGO_DRAG_MAX;
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(-m, Math.min(m, Math.round(n)));
  }

  /*
   * 28 Tema Resmi HaeMuse v0.4.4:
   *  - 6 Bawaan: neo, glass, clean, pastel, midnight, sunset
   *  - 5 ASCII Batch 1 (TikTok @hneoz): digital-rain, koi, aurora, sakura, neon-alley
   *  - 8 ASCII Batch 2 (TikTok @dennnskiee): ember, nebula, frozen, matcha, pagoda, biolum, express, washi
   *  - 6 ASCII Batch 3 (Dikunci Hafiz): lighthouse, whale, islands, windmill, cabin, corona
   *  - 3 Simpel (permintaan Hafiz 13 Des 2026): orca-light, orca-dark, opencode
   */
  const THEMES = [
    // -------- 6 Bawaan --------
    {
      id: 'neo', name: 'Neo Brutal', batch: 'builtin', defaultMode: 'dark',
      desc: 'Semi-3D, border tebal, bayangan keras (default)',
      source: 'Bawaan HaeMuse v0.3.0',
      iconStyle: 'neo', asciiScene: null, defaultAmbient: 'none', defaultEdge: 'none',
      sw: ['#f6f1e7', '#2a9d8f', '#e0a458', '#1d1d1f'],
      bg: { light: '#f6f1e7', dark: '#191919' },
      pal: {
        dark: { bg: '#191919', panel: '#232323', acc: '#35b5a5', acc2: '#9a86c8', ink: '#f2ecdf' },
        light: { bg: '#f6f1e7', panel: '#fffdf7', acc: '#2a9d8f', acc2: '#e0a458', ink: '#1d1d1f' },
      },
      studio: { bubbleStyle: 'brutal', composerStyle: 'brutal', avatarSize: 38, avatarRadius: 22 },
    },
    {
      id: 'glass', name: 'Liquid Glass', batch: 'builtin', defaultMode: 'dark',
      desc: 'Kaca buram ala Apple, tembus cahaya & lembut',
      source: 'Bawaan HaeMuse v0.3.1',
      iconStyle: 'glass', asciiScene: null, defaultAmbient: 'none', defaultEdge: 'waves',
      sw: ['#dbe7f5', 'rgba(255,255,255,0.65)', '#0a84ff', '#bf5af2'],
      bg: { light: '#dbe7f5', dark: '#11141f' },
      pal: {
        dark: { bg: '#11141f', panel: 'rgba(38,44,66,0.46)', acc: '#409cff', acc2: '#da8fff', ink: '#f2f5ff' },
        light: { bg: '#dbe7f5', panel: 'rgba(255,255,255,0.52)', acc: '#0a84ff', acc2: '#bf5af2', ink: '#14213d' },
      },
      studio: { bubbleStyle: 'glass', composerStyle: 'glass', avatarSize: 38, avatarRadius: 36 },
    },
    {
      id: 'clean', name: 'Klasik Bersih', batch: 'builtin', defaultMode: 'dark',
      desc: 'Tampilan v0.2 yang halus & modern',
      source: 'Bawaan HaeMuse v0.2.0',
      iconStyle: 'clean', asciiScene: null, defaultAmbient: 'none', defaultEdge: 'none',
      sw: ['#161a22', '#7c5cff', '#3b82f6', '#eef0f6'],
      bg: { light: '#f4f5f8', dark: '#0f1115' },
      pal: {
        dark: { bg: '#0f1115', panel: '#161a22', acc: '#7c5cff', acc2: '#3b82f6', ink: '#eef0f6' },
        light: { bg: '#f4f5f8', panel: '#ffffff', acc: '#7c5cff', acc2: '#3b82f6', ink: '#171b26' },
      },
      studio: { bubbleStyle: 'rounded', composerStyle: 'clean', avatarSize: 38, avatarRadius: 50 },
    },
    {
      id: 'pastel', name: 'Pastel Lembut', batch: 'builtin', defaultMode: 'light',
      desc: 'Warna permen, sudut membulat',
      source: 'Bawaan HaeMuse v0.3.0',
      iconStyle: 'pastel', asciiScene: null, defaultAmbient: 'none', defaultEdge: 'dew',
      sw: ['#fdf3f7', '#e57ba8', '#7ba8e5', '#4a3550'],
      bg: { light: '#fdf3f7', dark: '#241d2b' },
      pal: {
        dark: { bg: '#241d2b', panel: '#2e2438', acc: '#f2a7c3', acc2: '#a7c7f2', ink: '#f7eaf2' },
        light: { bg: '#fdf3f7', panel: '#ffffff', acc: '#e57ba8', acc2: '#7ba8e5', ink: '#4a3550' },
      },
      studio: { bubbleStyle: 'pill', composerStyle: 'soft', avatarSize: 40, avatarRadius: 50 },
    },
    {
      id: 'midnight', name: 'Tengah Malam', batch: 'builtin', defaultMode: 'dark',
      desc: 'Biru pekat, aksen cyan',
      source: 'Bawaan HaeMuse v0.3.0',
      iconStyle: 'midnight', asciiScene: null, defaultAmbient: 'none', defaultEdge: 'neon',
      sw: ['#0a0f24', '#22d3ee', '#818cf8', '#e0e7ff'],
      bg: { light: '#e9edf7', dark: '#0a0f24' },
      pal: {
        dark: { bg: '#0a0f24', panel: '#101736', acc: '#22d3ee', acc2: '#818cf8', ink: '#e0e7ff' },
        light: { bg: '#e9edf7', panel: '#ffffff', acc: '#0891b2', acc2: '#6366f1', ink: '#16204a' },
      },
      studio: { bubbleStyle: 'rounded', composerStyle: 'neon', avatarSize: 38, avatarRadius: 28 },
    },
    {
      id: 'sunset', name: 'Senja', batch: 'builtin', defaultMode: 'light',
      desc: 'Oranye hangat & ungu plum',
      source: 'Bawaan HaeMuse v0.3.0',
      iconStyle: 'sunset', asciiScene: null, defaultAmbient: 'none', defaultEdge: 'waves',
      sw: ['#fdf0e4', '#e76f51', '#9b5de5', '#3d2430'],
      bg: { light: '#fdf0e4', dark: '#251419' },
      pal: {
        dark: { bg: '#251419', panel: '#321c24', acc: '#f4845f', acc2: '#b983ff', ink: '#fdeee2' },
        light: { bg: '#fdf0e4', panel: '#fffaf3', acc: '#e76f51', acc2: '#9b5de5', ink: '#3d2430' },
      },
      studio: { bubbleStyle: 'rounded', composerStyle: 'soft', avatarSize: 38, avatarRadius: 34 },
    },

    // -------- 5 ASCII Batch 1 (TikTok @hneoz — build-tema-tiktok.py) --------
    {
      id: 'digital-rain', name: 'Hujan Digital', batch: 'batch1', defaultMode: 'dark',
      desc: 'Katakana hijau ala Matrix jatuh pelan vertikal',
      source: 'Digital Rain — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'clean', asciiScene: 'digital-rain', defaultAmbient: 'rain', defaultEdge: 'neon',
      sw: ['#031207', '#0a2e12', '#00ff66', '#7dffb0'],
      bg: { light: '#eef7ee', dark: '#031207' },
      pal: {
        dark: { bg: '#031207', panel: '#0a2e12', acc: '#00ff66', acc2: '#7dffb0', ink: '#c8f5d2' },
        light: { bg: '#eef7ee', panel: '#ffffff', acc: '#0a7a33', acc2: '#0e9f4a', ink: '#1d2b1f' },
      },
      studio: { bubbleStyle: 'terminal', composerStyle: 'terminal', avatarSize: 36, avatarRadius: 16 },
    },
    {
      id: 'koi', name: 'Kolam Koi', batch: 'batch1', defaultMode: 'dark',
      desc: 'Riak air tenang + ikan koi oranye-putih berenang',
      source: 'Koi Pond — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'pastel', asciiScene: 'koi', defaultAmbient: 'bubbles', defaultEdge: 'waves',
      sw: ['#062a2e', '#0b3d40', '#2dd4bf', '#fb923c'],
      bg: { light: '#e6f7f5', dark: '#062a2e' },
      pal: {
        dark: { bg: '#062a2e', panel: '#0b3d40', acc: '#2dd4bf', acc2: '#fb923c', ink: '#e6fffa' },
        light: { bg: '#e6f7f5', panel: '#ffffff', acc: '#0d9488', acc2: '#ea580c', ink: '#123f3a' },
      },
      studio: { bubbleStyle: 'pill', composerStyle: 'soft', avatarSize: 38, avatarRadius: 50 },
    },
    {
      id: 'aurora', name: 'Aurora', batch: 'batch1', defaultMode: 'dark',
      desc: 'Pita cahaya kutub hijau-ungu bergelombang pelan',
      source: 'Aurora — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'midnight', asciiScene: 'aurora', defaultAmbient: 'aurora', defaultEdge: 'waves',
      sw: ['#050816', '#0c1226', '#34d399', '#a78bfa'],
      bg: { light: '#eef2fb', dark: '#050816' },
      pal: {
        dark: { bg: '#050816', panel: '#0c1226', acc: '#34d399', acc2: '#a78bfa', ink: '#e0e7ff' },
        light: { bg: '#eef2fb', panel: '#ffffff', acc: '#059669', acc2: '#7c3aed', ink: '#1e293b' },
      },
      studio: { bubbleStyle: 'glass', composerStyle: 'neon', avatarSize: 38, avatarRadius: 36 },
    },
    {
      id: 'sakura', name: 'Sakura', batch: 'batch1', defaultMode: 'light',
      desc: 'Kelopak sakura pink jatuh diagonal pelan',
      source: 'Sakura — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'pastel', asciiScene: 'sakura', defaultAmbient: 'petals', defaultEdge: 'dew',
      sw: ['#fff5f7', '#ffffff', '#ec4899', '#be185d'],
      bg: { light: '#fff5f7', dark: '#2b1220' },
      pal: {
        dark: { bg: '#2b1220', panel: '#3d1a2c', acc: '#f9a8d4', acc2: '#fda4af', ink: '#fdf2f8' },
        light: { bg: '#fff5f7', panel: '#ffffff', acc: '#ec4899', acc2: '#be185d', ink: '#4a2436' },
      },
      studio: { bubbleStyle: 'pill', composerStyle: 'soft', avatarSize: 40, avatarRadius: 50 },
    },
    {
      id: 'neon-alley', name: 'Gang Neon', batch: 'batch1', defaultMode: 'dark',
      desc: 'Gang Tokyo hujan dengan papan neon pink-cyan',
      source: 'Neon Alley — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'midnight', asciiScene: 'neon-alley', defaultAmbient: 'rain', defaultEdge: 'neon',
      sw: ['#0b0714', '#17102a', '#f472b6', '#22d3ee'],
      bg: { light: '#f3f0ff', dark: '#0b0714' },
      pal: {
        dark: { bg: '#0b0714', panel: '#17102a', acc: '#f472b6', acc2: '#22d3ee', ink: '#f5f3ff' },
        light: { bg: '#f3f0ff', panel: '#ffffff', acc: '#db2777', acc2: '#0891b2', ink: '#2e1065' },
      },
      studio: { bubbleStyle: 'outlined', composerStyle: 'neon', avatarSize: 38, avatarRadius: 20 },
    },

    // -------- 8 ASCII Batch 2 (TikTok @dennnskiee — build-tema-tambahan-2.py) --------
    {
      id: 'ember', name: 'Perapian Ember', batch: 'batch2', defaultMode: 'dark',
      desc: 'Api unggun malam: bara oranye naik + asap tipis',
      source: 'Ember Hearth — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'neo', asciiScene: 'ember', defaultAmbient: 'fire', defaultEdge: 'fire',
      sw: ['#120b08', '#24130b', '#ff7b29', '#ffb25e'],
      bg: { light: '#fff3e8', dark: '#120b08' },
      pal: {
        dark: { bg: '#120b08', panel: '#24130b', acc: '#ff7b29', acc2: '#ffb25e', ink: '#fff2e6' },
        light: { bg: '#fff3e8', panel: '#ffffff', acc: '#c2410c', acc2: '#ea580c', ink: '#3d1e0e' },
      },
      studio: { bubbleStyle: 'outlined', composerStyle: 'soft', avatarSize: 38, avatarRadius: 26 },
    },
    {
      id: 'nebula', name: 'Nebula Dalam', batch: 'batch2', defaultMode: 'dark',
      desc: 'Kosmos ungu: kabut bintang berputar pelan',
      source: 'Deep Nebula — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'midnight', asciiScene: 'nebula', defaultAmbient: 'stars', defaultEdge: 'neon',
      sw: ['#060714', '#140b29', '#7b4dff', '#a78bfa'],
      bg: { light: '#f1f0ff', dark: '#060714' },
      pal: {
        dark: { bg: '#060714', panel: '#140b29', acc: '#7b4dff', acc2: '#a78bfa', ink: '#eef1ff' },
        light: { bg: '#f1f0ff', panel: '#ffffff', acc: '#6d28d9', acc2: '#7c3aed', ink: '#1e1b3a' },
      },
      studio: { bubbleStyle: 'glass', composerStyle: 'neon', avatarSize: 38, avatarRadius: 42 },
    },
    {
      id: 'frozen', name: 'Kristal Beku', batch: 'batch2', defaultMode: 'light',
      desc: 'Es biru muda berkilau + kristal salju dingin',
      source: 'Frozen Crystal — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'glass', asciiScene: 'frozen', defaultAmbient: 'snow', defaultEdge: 'frost',
      sw: ['#eef6fc', '#ffffff', '#0284c7', '#0ea5e9'],
      bg: { light: '#eef6fc', dark: '#0a1a28' },
      pal: {
        dark: { bg: '#0a1a28', panel: '#10283a', acc: '#7bc0eb', acc2: '#bfe3f7', ink: '#e8f4fc' },
        light: { bg: '#eef6fc', panel: '#ffffff', acc: '#0284c7', acc2: '#0ea5e9', ink: '#1b354a' },
      },
      studio: { bubbleStyle: 'glass', composerStyle: 'glass', avatarSize: 38, avatarRadius: 30 },
    },
    {
      id: 'matcha', name: 'Uap Matcha', batch: 'batch2', defaultMode: 'light',
      desc: 'Teh hijau kalem, uap naik di atas krem hangat',
      source: 'Matcha Steam — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'clean', asciiScene: 'matcha', defaultAmbient: 'leaves', defaultEdge: 'dew',
      sw: ['#f4f1e6', '#ffffff', '#4d7c3a', '#65a30d'],
      bg: { light: '#f4f1e6', dark: '#141a12' },
      pal: {
        dark: { bg: '#141a12', panel: '#1e2a1c', acc: '#9ec288', acc2: '#c9e0b8', ink: '#eef3e6' },
        light: { bg: '#f4f1e6', panel: '#ffffff', acc: '#4d7c3a', acc2: '#65a30d', ink: '#293323' },
      },
      studio: { bubbleStyle: 'rounded', composerStyle: 'clean', avatarSize: 38, avatarRadius: 40 },
    },
    {
      id: 'pagoda', name: 'Pagoda Bulan', batch: 'batch2', defaultMode: 'dark',
      desc: 'Pagoda Jepang klasik di bawah bulan emas purnama',
      source: 'Moonlit Pagoda — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'sunset', asciiScene: 'pagoda', defaultAmbient: 'fireflies', defaultEdge: 'waves',
      sw: ['#0e0814', '#1f1021', '#ffbe55', '#c084fc'],
      bg: { light: '#fdf6ec', dark: '#0e0814' },
      pal: {
        dark: { bg: '#0e0814', panel: '#1f1021', acc: '#ffbe55', acc2: '#c084fc', ink: '#fcf2e8' },
        light: { bg: '#fdf6ec', panel: '#ffffff', acc: '#b45309', acc2: '#7e22ce', ink: '#2a1a2e' },
      },
      studio: { bubbleStyle: 'outlined', composerStyle: 'soft', avatarSize: 38, avatarRadius: 28 },
    },
    {
      id: 'biolum', name: 'Ombak Biolum', batch: 'batch2', defaultMode: 'dark',
      desc: 'Laut malam bercahaya cyan + plankton berkilau',
      source: 'Biolum Waves — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'glass', asciiScene: 'biolum', defaultAmbient: 'bubbles', defaultEdge: 'waves',
      sw: ['#040c18', '#082438', '#1cc8e8', '#38f6ff'],
      bg: { light: '#e8f6fb', dark: '#040c18' },
      pal: {
        dark: { bg: '#040c18', panel: '#082438', acc: '#1cc8e8', acc2: '#38f6ff', ink: '#e4f8ff' },
        light: { bg: '#e8f6fb', panel: '#ffffff', acc: '#0891b2', acc2: '#06b6d4', ink: '#0a2e3d' },
      },
      studio: { bubbleStyle: 'glass', composerStyle: 'glass', avatarSize: 38, avatarRadius: 46 },
    },
    {
      id: 'express', name: 'Kereta Tengah Malam', batch: 'batch2', defaultMode: 'dark',
      desc: 'Jendela kereta malam, lampu kuning kota melintas',
      source: 'Midnight Express — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'midnight', asciiScene: 'express', defaultAmbient: 'stars', defaultEdge: 'neon',
      sw: ['#090b1a', '#16132b', '#ffc857', '#f59e0b'],
      bg: { light: '#f6f3ec', dark: '#090b1a' },
      pal: {
        dark: { bg: '#090b1a', panel: '#16132b', acc: '#ffc857', acc2: '#f59e0b', ink: '#f7f3eb' },
        light: { bg: '#f6f3ec', panel: '#ffffff', acc: '#b45309', acc2: '#d97706', ink: '#1c1a2e' },
      },
      studio: { bubbleStyle: 'outlined', composerStyle: 'terminal', avatarSize: 36, avatarRadius: 18 },
    },
    {
      id: 'washi', name: 'Kertas Washi', batch: 'batch2', defaultMode: 'light',
      desc: 'Serat kertas Jepang minimal, nyaris statis & hemat baterai',
      source: 'Kyoto Washi — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'clean', asciiScene: 'washi', defaultAmbient: 'none', defaultEdge: 'none',
      sw: ['#f5f2eb', '#ffffff', '#4d5c48', '#6b7a66'],
      bg: { light: '#f5f2eb', dark: '#171915' },
      pal: {
        dark: { bg: '#171915', panel: '#20241f', acc: '#9db09f', acc2: '#c9d4c5', ink: '#f0efe8' },
        light: { bg: '#f5f2eb', panel: '#ffffff', acc: '#4d5c48', acc2: '#6b7a66', ink: '#262924' },
      },
      studio: { bubbleStyle: 'rounded', composerStyle: 'clean', avatarSize: 36, avatarRadius: 24 },
    },

    // -------- 6 ASCII Batch 3 (Dikunci Hafiz — build-tema-tambahan-3.py) --------
    {
      id: 'lighthouse', name: 'Mercusuar Badai', batch: 'batch3', defaultMode: 'dark',
      desc: 'Sorot lampu mercusuar berputar menembus hujan badai',
      source: 'Stormy Lighthouse — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'midnight', asciiScene: 'beam', defaultAmbient: 'storm', defaultEdge: 'lightning',
      sw: ['#070c18', '#0d1629', '#ffd86b', '#4db8ff'],
      bg: { light: '#eef3fb', dark: '#070c18' },
      pal: {
        dark: { bg: '#070c18', panel: '#0d1629', acc: '#ffd86b', acc2: '#4db8ff', ink: '#f2f6ff' },
        light: { bg: '#eef3fb', panel: '#ffffff', acc: '#b45309', acc2: '#0369a1', ink: '#0f1e33' },
      },
      studio: { bubbleStyle: 'outlined', composerStyle: 'neon', avatarSize: 38, avatarRadius: 22 },
    },
    {
      id: 'whale', name: 'Paus Abyssal', batch: 'batch3', defaultMode: 'dark',
      desc: 'Paus raksasa meluncur pelan di laut dalam + gelembung',
      source: 'Abyssal Whale — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'glass', asciiScene: 'whale', defaultAmbient: 'bubbles', defaultEdge: 'waves',
      sw: ['#040e1c', '#081a30', '#5ce6ff', '#2f7fb8'],
      bg: { light: '#e8f4fb', dark: '#040e1c' },
      pal: {
        dark: { bg: '#040e1c', panel: '#081a30', acc: '#5ce6ff', acc2: '#2f7fb8', ink: '#e8f8ff' },
        light: { bg: '#e8f4fb', panel: '#ffffff', acc: '#0284c7', acc2: '#0369a1', ink: '#0a2436' },
      },
      studio: { bubbleStyle: 'glass', composerStyle: 'glass', avatarSize: 40, avatarRadius: 44 },
    },
    {
      id: 'islands', name: 'Pulau Melayang', batch: 'batch3', defaultMode: 'light',
      desc: 'Pulau hijau melayang di langit biru + awan putih',
      source: 'Floating Islands — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'pastel', asciiScene: 'islands', defaultAmbient: 'leaves', defaultEdge: 'waves',
      sw: ['#d9efff', '#ffffff', '#4e9c5a', '#0284c7'],
      bg: { light: '#d9efff', dark: '#0d2436' },
      pal: {
        dark: { bg: '#0d2436', panel: '#14324a', acc: '#7cc7e8', acc2: '#a8e6a3', ink: '#eaf6ff' },
        light: { bg: '#d9efff', panel: '#ffffff', acc: '#4e9c5a', acc2: '#0284c7', ink: '#1b3447' },
      },
      studio: { bubbleStyle: 'pill', composerStyle: 'soft', avatarSize: 40, avatarRadius: 50 },
    },
    {
      id: 'windmill', name: 'Kincir Senja', batch: 'batch3', defaultMode: 'dark',
      desc: 'Kincir angin berputar di langit senja ungu-oranye',
      source: 'Sunset Windmills — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'sunset', asciiScene: 'windmill', defaultAmbient: 'leaves', defaultEdge: 'waves',
      sw: ['#1c0f1d', '#261426', '#ff9e66', '#ffad70'],
      bg: { light: '#fdf0e8', dark: '#1c0f1d' },
      pal: {
        dark: { bg: '#1c0f1d', panel: '#261426', acc: '#ff9e66', acc2: '#ffad70', ink: '#fff2ea' },
        light: { bg: '#fdf0e8', panel: '#ffffff', acc: '#c2410c', acc2: '#ea580c', ink: '#3a1a24' },
      },
      studio: { bubbleStyle: 'rounded', composerStyle: 'soft', avatarSize: 38, avatarRadius: 34 },
    },
    {
      id: 'cabin', name: 'Kabin Salju', batch: 'batch3', defaultMode: 'dark',
      desc: 'Kabin kayu hangat di hutan pinus bersalju',
      source: 'Winter Cabin — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'neo', asciiScene: 'cabin', defaultAmbient: 'snow', defaultEdge: 'frost',
      sw: ['#09111f', '#101b2e', '#ffd27a', '#7fb8e8'],
      bg: { light: '#eef3f9', dark: '#09111f' },
      pal: {
        dark: { bg: '#09111f', panel: '#101b2e', acc: '#ffd27a', acc2: '#7fb8e8', ink: '#f2f7ff' },
        light: { bg: '#eef3f9', panel: '#ffffff', acc: '#b45309', acc2: '#0369a1', ink: '#16283d' },
      },
      studio: { bubbleStyle: 'brutal', composerStyle: 'brutal', avatarSize: 38, avatarRadius: 22 },
    },
    {
      id: 'corona', name: 'Korona Matahari', batch: 'batch3', defaultMode: 'dark',
      desc: 'Lidah api matahari membara + percikan naik berenergi',
      source: 'Solar Corona — erlttt0/antigravity-ascii-wallpapers (MIT)',
      iconStyle: 'neo', asciiScene: 'corona', defaultAmbient: 'fire', defaultEdge: 'fire',
      sw: ['#0a0503', '#140a06', '#ffaa33', '#ffb84d'],
      bg: { light: '#fff3e6', dark: '#0a0503' },
      pal: {
        dark: { bg: '#0a0503', panel: '#140a06', acc: '#ffaa33', acc2: '#ffb84d', ink: '#fff5e6' },
        light: { bg: '#fff3e6', panel: '#ffffff', acc: '#c2410c', acc2: '#ea580c', ink: '#3d1e08' },
      },
      studio: { bubbleStyle: 'outlined', composerStyle: 'neon', avatarSize: 38, avatarRadius: 24 },
    },

    // -------- 3 Simpel (13 Des 2026 — permintaan Hafiz: tema standar ala Orca / OpenCode) --------
    {
      id: 'orca-light', name: 'Orca Terang', batch: 'simple', defaultMode: 'light',
      desc: 'Standar ala Orca — terang, bersih, tanpa hiasan',
      source: 'Diadaptasi dari palet standar Orca (Grok Day/Night)',
      iconStyle: 'clean', asciiScene: null, defaultAmbient: 'none', defaultEdge: 'none',
      sw: ['#f5f5f5', '#eeeeee', '#2f64d2', '#262626'],
      bg: { light: '#f5f5f5', dark: '#0e0e0e' },
      pal: {
        dark: { bg: '#0e0e0e', panel: '#161616', acc: '#7aa2f7', acc2: '#e0af68', ink: '#e1e1e1' },
        light: { bg: '#f5f5f5', panel: '#eeeeee', acc: '#2f64d2', acc2: '#7aa2f7', ink: '#262626' },
      },
      studio: { bubbleStyle: 'rounded', composerStyle: 'clean', avatarSize: 38, avatarRadius: 50 },
    },
    {
      id: 'orca-dark', name: 'Orca Gelap', batch: 'simple', defaultMode: 'dark',
      desc: 'Standar ala Orca — hitam pekat, tenang, minim distraksi',
      source: 'Diadaptasi dari Orca Midnight / Orca OLED',
      iconStyle: 'clean', asciiScene: null, defaultAmbient: 'none', defaultEdge: 'none',
      sw: ['#000000', '#161616', '#7aa2f7', '#e1e1e1'],
      bg: { light: '#f5f5f5', dark: '#000000' },
      pal: {
        dark: { bg: '#000000', panel: '#161616', acc: '#7aa2f7', acc2: '#6b7f9e', ink: '#e1e1e1' },
        light: { bg: '#f5f5f5', panel: '#ffffff', acc: '#2f64d2', acc2: '#5b8def', ink: '#262626' },
      },
      studio: { bubbleStyle: 'rounded', composerStyle: 'clean', avatarSize: 38, avatarRadius: 50 },
    },
    {
      id: 'opencode', name: 'OpenCode', batch: 'simple', defaultMode: 'dark',
      desc: 'Standar ala OpenCode — terminal, mono, hangat',
      source: 'Diadaptasi dari design system resmi OpenCode (opencode.ai) — aksen resmi #007aff diterangkan ke #4da3ff di mode gelap agar kontras ≥4.5:1',
      iconStyle: 'clean', asciiScene: null, defaultAmbient: 'none', defaultEdge: 'none',
      sw: ['#201d1d', '#302c2c', '#007aff', '#fdfcfc'],
      bg: { light: '#fdfcfc', dark: '#201d1d' },
      pal: {
        dark: { bg: '#201d1d', panel: '#302c2c', acc: '#4da3ff', acc2: '#ff9f0a', ink: '#fdfcfc' },
        light: { bg: '#fdfcfc', panel: '#f1eeee', acc: '#0056b3', acc2: '#b45309', ink: '#201d1d' },
      },
      studio: { bubbleStyle: 'terminal', composerStyle: 'terminal', avatarSize: 36, avatarRadius: 16 },
    },
  ];

  const THEME_MAP = Object.create(null);
  const THEME_IDS = [];
  const THEME_BG = Object.create(null);
  for (const th of THEMES) {
    THEME_MAP[th.id] = th;
    THEME_IDS.push(th.id);
    THEME_BG[th.id] = th.bg;
  }

  const AMBIENT_IDS = AMBIENT_EFFECTS.map((a) => a.id);
  const EDGE_IDS = EDGE_EFFECTS.map((e) => e.id);
  const BUBBLE_IDS = BUBBLE_STYLES.map((b) => b.id);
  const COMPOSER_IDS = COMPOSER_STYLES.map((c) => c.id);

  function isValidThemeId(id) {
    return typeof id === 'string' && !!THEME_MAP[id];
  }

  function getThemeById(id) {
    return THEME_MAP[id] || THEME_MAP.neo;
  }

  function validateThemeDefinition(th) {
    if (!th || typeof th !== 'object') return { ok: false, error: 'Definisi tema tidak ditemukan.' };
    if (!th.id || !th.name) return { ok: false, error: 'ID atau nama tema tidak lengkap.' };
    for (const mode of ['dark', 'light']) {
      const p = th.pal && th.pal[mode];
      if (!p || !p.bg || !p.panel || !p.acc || !p.acc2 || !p.ink) {

  return { ok: false, error: `Palet mode ${mode} untuk tema "${th.name || th.id}" tidak lengkap.` };
      }
    }
    return { ok: true, error: '' };
  }

  function resolveSafeTheme(requestedId, lastWorkingId, opts) {
    const options = opts || {};
    const fallbackId = isValidThemeId(lastWorkingId) ? lastWorkingId : 'neo';
    if (options.engineError) {
      const fb = getThemeById(fallbackId);
      return {
        ok: false,
        themeId: fb.id,
        theme: fb,
        fallbackUsed: true,
        error: `Tema gagal dirender (${options.engineError}). Kembali aman ke ${fb.name}.`,
      };
    }
    if (!isValidThemeId(requestedId)) {
      const fb = getThemeById(fallbackId);
      return {
        ok: false,
        themeId: fb.id,
        theme: fb,
        fallbackUsed: true,
        error: `Tema "${String(requestedId || '')}" tidak ditemukan. Kembali aman ke ${fb.name}.`,
      };
    }
    const th = THEME_MAP[requestedId];
    const check = validateThemeDefinition(th);
    if (!check.ok) {
      const fb = getThemeById(fallbackId);
      return {
        ok: false,
        themeId: fb.id,
        theme: fb,
        fallbackUsed: true,
        error: `${check.error} Kembali aman ke ${fb.name}.`,
      };
    }
    return { ok: true, themeId: th.id, theme: th, fallbackUsed: false, error: '' };
  }

  function getThemePickerState(settings) {
    const s = normalizeThemeSettings(settings);
    const enabled = s.themeEnabled !== false;
    const savedTheme = getThemeById(s.themeId);
    const effId = enabled ? savedTheme.id : 'neo';
    const effTheme = getThemeById(effId);
    return {
      enabled,
      pickerDisabled: !enabled,
      effectiveThemeId: effId,
      effectiveThemeName: effTheme.name,
      savedThemeId: savedTheme.id,
      savedThemeName: savedTheme.name,
      statusLabel: enabled ? `Tema: ON · ${savedTheme.name}` : 'Tema: OFF (Neo Brutal)',
      sidebarLabel: enabled ? 'Tema ON' : 'Tema OFF',
      notice: enabled
        ? ''
        : `Tema kustom sedang OFF — HaeMuse memakai Neo Brutal bawaan. Setelan terakhirmu (${savedTheme.name}) tetap tersimpan; nyalakan Tema ON untuk mengganti tema.`,
    };
  }

  function selectTheme(settings, targetId) {
    const current = normalizeThemeSettings(settings);
    if (current.themeEnabled === false) {
      return {
        ok: false,
        blocked: true,
        settings: current,
        error: 'Tema sedang OFF — nyalakan toggle Tema ON terlebih dahulu untuk memilih tema.',
      };
    }
    const resolved = resolveSafeTheme(targetId, current.themeId);
    if (!resolved.ok) {
      return {
        ok: false,
        blocked: false,
        settings: current,
        fallbackThemeId: resolved.themeId,
        error: resolved.error,
      };
    }
    const next = normalizeThemeSettings({
      ...current,
      themeId: resolved.themeId,
      themeEnabled: true,
    });
    return { ok: true, blocked: false, settings: next, theme: resolved.theme, error: '' };
  }

  function serializeThemeSettings(settings) {
    return JSON.stringify(normalizeThemeSettings(settings));
  }

  function deserializeThemeSettings(jsonText) {
    try {
      const parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
      return normalizeThemeSettings(parsed);
    } catch (_) {
      return normalizeThemeSettings({});
    }
  }

  function getEffectiveThemeId(settings) {
    const s = settings || {};
    if (s.themeEnabled === false) return 'neo';
    return THEME_MAP[s.themeId] ? s.themeId : 'neo';
  }

  function getThemeBgColor(settings) {
    const s = settings || {};
    const effId = getEffectiveThemeId(s);
    const mode = s.theme === 'light' ? 'light' : 'dark';
    return (THEME_BG[effId] || THEME_BG.neo)[mode] || '#191919';
  }

  function getIconStyleForTheme(themeId) {
    const th = getThemeById(themeId);
    return th.iconStyle || 'neo';
  }

  /* ---------- Color & WCAG Contrast Helpers (untuk token ikon semua 28 tema) ---------- */
  function parseColorToRgb(colorStr) {
    const s = String(colorStr || '').trim();
    if (!s) return null;
    if (s[0] === '#') {
      const hex = s.slice(1);
      if (hex.length === 3) {
        return {
          r: parseInt(hex[0] + hex[0], 16),
          g: parseInt(hex[1] + hex[1], 16),
          b: parseInt(hex[2] + hex[2], 16),
          a: 1,
        };
      }
      if (hex.length === 6) {
        return {
          r: parseInt(hex.slice(0, 2), 16),
          g: parseInt(hex.slice(2, 4), 16),
          b: parseInt(hex.slice(4, 6), 16),
          a: 1,
        };
      }
      return null;
    }
    const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (m) {
      return {
        r: Math.min(255, Math.max(0, Math.round(Number(m[1])))),
        g: Math.min(255, Math.max(0, Math.round(Number(m[2])))),
        b: Math.min(255, Math.max(0, Math.round(Number(m[3])))),
        a: m[4] !== undefined ? Math.min(1, Math.max(0, Number(m[4]))) : 1,
      };
    }
    return null;
  }

  function rgbToHex(rgb) {
    const toHex = (n) => Math.min(255, Math.max(0, Math.round(n))).toString(16).padStart(2, '0');
    return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
  }

  function compositeOverBg(fgColor, bgColor) {
    const fg = typeof fgColor === 'string' ? parseColorToRgb(fgColor) : fgColor;
    const bg = typeof bgColor === 'string' ? parseColorToRgb(bgColor) : bgColor;
    if (!fg) return bg || { r: 25, g: 25, b: 25, a: 1 };
    if (!bg || fg.a >= 1) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
    const a = fg.a;
    return {
      r: Math.round(fg.r * a + bg.r * (1 - a)),
      g: Math.round(fg.g * a + bg.g * (1 - a)),
      b: Math.round(fg.b * a + bg.b * (1 - a)),
      a: 1,
    };
  }

  function getRelativeLuminance(color) {
    const rgb = typeof color === 'string' ? parseColorToRgb(color) : color;
    if (!rgb) return 0;
    const lin = (c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
  }

  function getContrastRatio(c1, c2) {
    const l1 = getRelativeLuminance(c1);
    const l2 = getRelativeLuminance(c2);
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }

  function mixRgb(a, b, t) {
    return {
      r: Math.round(a.r + (b.r - a.r) * t),
      g: Math.round(a.g + (b.g - a.g) * t),
      b: Math.round(a.b + (b.b - a.b) * t),
      a: 1,
    };
  }

  function ensureContrastHex(fgHex, bgList, minRatio) {
    const fg = parseColorToRgb(fgHex) || { r: 128, g: 128, b: 128, a: 1 };
    const bgs = (Array.isArray(bgList) ? bgList : [bgList])
      .map((b) => (typeof b === 'string' ? parseColorToRgb(b) : b))
      .filter(Boolean);
    if (!bgs.length) return rgbToHex(fg);

    const minC = (rgb) => Math.min(...bgs.map((b) => getContrastRatio(rgb, b)));
    if (minC(fg) >= minRatio) return rgbToHex(fg);

    const avgLum = bgs.reduce((s, b) => s + getRelativeLuminance(b), 0) / bgs.length;
    const target = avgLum > 0.35 ? { r: 12, g: 14, b: 18, a: 1 } : { r: 248, g: 250, b: 252, a: 1 };

    let best = fg;
    for (let step = 1; step <= 24; step++) {
      const cand = mixRgb(fg, target, step / 24);
      best = cand;
      if (minC(cand) >= minRatio) return rgbToHex(cand);
    }
    return rgbToHex(best);
  }

  function pickReadableOnColor(bgHex) {
    const cDark = getContrastRatio('#090b0f', bgHex);
    const cLight = getContrastRatio('#ffffff', bgHex);
    return cDark >= cLight ? '#090b0f' : '#ffffff';
  }

  function getThemeIconTokens(themeId, mode) {
    const th = getThemeById(themeId);
    const m = mode === 'light' ? 'light' : 'dark';
    const pal = (th.pal && th.pal[m]) || THEME_MAP.neo.pal[m];
    const bgRgb = parseColorToRgb(pal.bg) || (m === 'light' ? { r: 245, g: 245, b: 245, a: 1 } : { r: 20, g: 20, b: 20, a: 1 });
    const panelRgb = compositeOverBg(pal.panel, bgRgb);
    const surfaces = [bgRgb, panelRgb];

    const iconColor = ensureContrastHex(pal.ink, surfaces, 7.0);
    const mutedBase = mixRgb(parseColorToRgb(pal.ink) || bgRgb, bgRgb, 0.32);
    const iconMuted = ensureContrastHex(rgbToHex(mutedBase), surfaces, 4.5);
    const iconAccent = ensureContrastHex(pal.acc, surfaces, 4.5);
    const iconOnAccent = pickReadableOnColor(pal.acc);
    const onAccent3 = pickReadableOnColor(pal.acc2 || pal.acc);

    const okSeed = m === 'light' ? '#047857' : '#34d399';
    const warnSeed = m === 'light' ? '#b45309' : '#fbbf24';
    const dangerSeed = m === 'light' ? '#b91c1c' : '#f87171';
    const iconOk = ensureContrastHex(okSeed, surfaces, 4.5);
    const iconWarn = ensureContrastHex(warnSeed, surfaces, 4.5);
    const iconDanger = ensureContrastHex(dangerSeed, surfaces, 4.5);

    const accRgb = parseColorToRgb(iconAccent) || { r: 124, g: 92, b: 255, a: 1 };
    const iconSurface = `rgba(${accRgb.r}, ${accRgb.g}, ${accRgb.b}, ${m === 'light' ? '0.13' : '0.18'})`;

    return {
      iconColor,
      iconMuted,
      iconAccent,
      iconOnAccent,
      iconSurface,
      iconOk,
      iconWarn,
      iconDanger,
      onAccent3,
      bgHex: rgbToHex(bgRgb),
      panelHex: rgbToHex(panelRgb),
    };
  }

  function clampNumber(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function normalizeStudioOverride(ov) {
    if (!ov || typeof ov !== 'object') return null;
    const out = {};
    if (BUBBLE_IDS.includes(ov.bubbleStyle)) out.bubbleStyle = ov.bubbleStyle;
    if (COMPOSER_IDS.includes(ov.composerStyle)) out.composerStyle = ov.composerStyle;
    if (ov.avatarSize !== undefined && ov.avatarSize !== null) {
      out.avatarSize = Math.round(clampNumber(ov.avatarSize, 28, 52, 38));
    }
    if (ov.avatarRadius !== undefined && ov.avatarRadius !== null) {
      out.avatarRadius = Math.round(clampNumber(ov.avatarRadius, 0, 50, 28));
    }
    return Object.keys(out).length ? out : null;
  }

  function inferWallpaperFormatFromStr(str) {
    if (typeof str !== 'string' || !str) return '';
    const s = str.trim().toLowerCase();
    if (/^data:video\/mp4/.test(s) || /\.mp4(?:$|[?#])/.test(s)) return 'mp4';
    if (/^data:video\/webm/.test(s) || /\.webm(?:$|[?#])/.test(s)) return 'webm';
    if (/^data:video\/quicktime/.test(s) || /\.mov(?:$|[?#])/.test(s)) return 'mov';
    if (/^data:image\/gif/.test(s) || /\.gif(?:$|[?#])/.test(s)) return 'gif';
    if (/^data:image\/png/.test(s) || /\.png(?:$|[?#])/.test(s)) return 'png';
    if (/^data:image\/webp/.test(s) || /\.webp(?:$|[?#])/.test(s)) return 'webp';
    if (/^data:image\/jpe?g/.test(s) || /\.jpe?g(?:$|[?#])/.test(s)) return 'jpg';
    return '';
  }

  function isVideoFormat(fmt) {
    return fmt === 'mp4' || fmt === 'webm' || fmt === 'mov';
  }

  function makeFallbackWallpaperId(url, filePath) {
    const src = `${filePath || ''}|${url || ''}`;
    let h = 2166136261;
    for (let i = 0; i < src.length; i++) {
      h ^= src.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `wp-${(h >>> 0).toString(36)}`;
  }

  function getWallpaperKindLabel(wp) {
    if (!wp || typeof wp !== 'object') return 'Gambar';
    if (wp.type === 'video') return 'Video';
    if (wp.format === 'gif' || wp.animated === true) return 'GIF';
    return 'Gambar';
  }

  function normalizeWallpaper(wp) {
    if (!wp || typeof wp !== 'object') return null;
    const url = typeof wp.url === 'string' ? wp.url.trim() : '';
    if (!url) return null;
    // Hanya terima file://, data:image/, atau data:video/ yang valid — tolak javascript:/http:
    if (!/^(file:\/\/|data:(image|video)\/)/i.test(url)) return null;
    const filePath = typeof wp.filePath === 'string' ? wp.filePath : '';
    const urlFmt = inferWallpaperFormatFromStr(url) || inferWallpaperFormatFromStr(filePath);
    let type = wp.type === 'video' ? 'video' : (wp.type === 'image' ? 'image' : '');
    // Jika URL hasil simpanan/data-URI jelas video, jangan pernah turun jadi gambar diam.
    if (/^data:video\//i.test(url) || isVideoFormat(urlFmt)) {
      type = 'video';
    } else if (!type && /^data:image\//i.test(url)) {
      type = 'image';
    }
    if (!type) return null;

    const rawFmt = typeof wp.format === 'string' ? wp.format.trim().toLowerCase() : '';
    const knownFormats = new Set(['mp4', 'webm', 'mov', 'gif', 'png', 'jpg', 'webp']);
    const format = knownFormats.has(rawFmt)
      ? rawFmt
      : (urlFmt || inferWallpaperFormatFromStr(wp.name) || (type === 'video' ? 'mp4' : ''));
    const animated = type === 'video'
      ? true
      : (typeof wp.animated === 'boolean' ? wp.animated : format === 'gif');

    const fit = WALLPAPER_FIT_IDS.includes(wp.fit) ? wp.fit : 'cover';
    const position = WALLPAPER_POSITION_IDS.includes(wp.position) ? wp.position : 'center';
    const blur = Math.round(clampNumber(wp.blur, 0, 24, 0));
    const brightness = Math.round(clampNumber(wp.brightness, 0.3, 1.6, 1.0) * 100) / 100;
    let veilOpacity = null;
    if (wp.veilOpacity !== undefined && wp.veilOpacity !== null && wp.veilOpacity !== '') {
      const n = Number(wp.veilOpacity);
      if (Number.isFinite(n)) {
        veilOpacity = Math.round(clampNumber(n, 0, 0.92, DEFAULT_VEIL) * 100) / 100;
      }
    }
    const muted = typeof wp.muted === 'boolean' ? wp.muted : true;
    const paused = type === 'video' ? !!wp.paused : false;
    // Ken Burns hanya untuk gambar statis (non-video & non-GIF); default aktif agar gambar terasa hidup.
    const kenBurns = (type === 'image' && !animated)
      ? (typeof wp.kenBurns === 'boolean' ? wp.kenBurns : true)
      : false;

    const rawId = typeof wp.id === 'string' ? wp.id.trim().slice(0, 64) : '';
    const id = rawId || makeFallbackWallpaperId(url, filePath);
    const addedAt = (typeof wp.addedAt === 'number' && Number.isFinite(wp.addedAt) && wp.addedAt > 0)
      ? Math.round(wp.addedAt)
      : 0;

    return {
      id,
      type,
      format,
      animated,
      url,
      name: typeof wp.name === 'string' && wp.name.trim() ? wp.name.trim().slice(0, 120) : 'Live Wallpaper',
      filePath,
      addedAt,
      fit,
      position,
      blur,
      brightness,
      veilOpacity,
      muted,
      paused,
      kenBurns,
    };
  }

  function normalizeThemeSettings(raw) {
    const s = (raw && typeof raw === 'object') ? { ...raw } : {};
    s.theme = s.theme === 'light' ? 'light' : 'dark';
    s.themeId = THEME_MAP[s.themeId] ? s.themeId : 'neo';
    s.themeEnabled = typeof s.themeEnabled === 'boolean' ? s.themeEnabled : true;
    s.animPaused = typeof s.animPaused === 'boolean' ? s.animPaused : false;
    s.animIntensity = Math.round(clampNumber(s.animIntensity, 0.3, 2.0, 1.0) * 10) / 10;
    s.veilOpacity = Math.round(clampNumber(s.veilOpacity, 0.55, 0.92, DEFAULT_VEIL) * 100) / 100;
    s.ambientEffect = AMBIENT_IDS.includes(s.ambientEffect) ? s.ambientEffect : 'auto';
    s.edgeEffect = EDGE_IDS.includes(s.edgeEffect) ? s.edgeEffect : 'auto';
    const rawOverrides = (s.studioOverrides && typeof s.studioOverrides === 'object') ? s.studioOverrides : {};
    const cleanOverrides = {};
    for (const [k, v] of Object.entries(rawOverrides)) {
      if (!THEME_MAP[k]) continue;
      const norm = normalizeStudioOverride(v);
      if (norm) cleanOverrides[k] = norm;
    }
    s.studioOverrides = cleanOverrides;

    const normActive = normalizeWallpaper(s.wallpaper);
    const rawList = Array.isArray(s.wallpapers) ? s.wallpapers : [];
    const seenIds = new Set();
    const list = [];
    for (const item of rawList) {
      const n = normalizeWallpaper(item);
      if (!n || seenIds.has(n.id)) continue;
      seenIds.add(n.id);
      list.push(n);
      if (list.length >= MAX_SAVED_WALLPAPERS) break;
    }
    if (normActive) {
      const idx = list.findIndex((w) => w.id === normActive.id || (w.url && w.url === normActive.url));
      if (idx === -1) {
        list.unshift(normActive);
        if (list.length > MAX_SAVED_WALLPAPERS) list.length = MAX_SAVED_WALLPAPERS;
        s.wallpaper = normActive;
      } else {
        // Sinkronkan objek global dengan entri daftar yang tersimpan.
        s.wallpaper = list[idx];
      }
    } else {
      s.wallpaper = null;
    }
    s.wallpapers = list;

    const validWpIds = new Set(list.map((w) => w.id));
    const rawByTheme = (s.wallpaperByTheme && typeof s.wallpaperByTheme === 'object') ? s.wallpaperByTheme : {};
    const cleanByTheme = {};
    for (const [tid, wid] of Object.entries(rawByTheme)) {
      if (!THEME_MAP[tid]) continue;
      if (wid === 'none') {
        cleanByTheme[tid] = 'none';
      } else if (typeof wid === 'string' && validWpIds.has(wid)) {
        cleanByTheme[tid] = wid;
      }
    }
    s.wallpaperByTheme = cleanByTheme;
    return s;
  }

  function resolveActiveWallpaper(settings, overrideThemeId) {
    const s = settings || {};
    if (s.themeEnabled === false) return null;
    const tid = (overrideThemeId && THEME_MAP[overrideThemeId])
      ? overrideThemeId
      : getEffectiveThemeId(s);
    const list = Array.isArray(s.wallpapers) ? s.wallpapers : [];
    const byTheme = (s.wallpaperByTheme && typeof s.wallpaperByTheme === 'object') ? s.wallpaperByTheme : {};
    if (Object.prototype.hasOwnProperty.call(byTheme, tid)) {
      const target = byTheme[tid];
      if (target === 'none') return null;
      const found = list.find((w) => w && w.id === target);
      if (found) return found;
    }
    if (s.wallpaper && s.wallpaper.url) {
      const synced = list.find((w) => w && (w.id === s.wallpaper.id || w.url === s.wallpaper.url));
      return synced || s.wallpaper;
    }
    return null;
  }

  function getEffectiveStudioConfig(settings, overrideThemeId) {
    const s = settings || {};
    if (s.themeEnabled === false) {
      return { ...THEME_MAP.neo.studio };
    }
    const id = overrideThemeId && THEME_MAP[overrideThemeId] ? overrideThemeId : getEffectiveThemeId(s);
    const base = getThemeById(id).studio || THEME_MAP.neo.studio;
    const ov = (s.studioOverrides && s.studioOverrides[id]) || {};
    return {
      bubbleStyle: ov.bubbleStyle && ov.bubbleStyle !== 'default' ? ov.bubbleStyle : base.bubbleStyle,
      composerStyle: ov.composerStyle && ov.composerStyle !== 'default' ? ov.composerStyle : base.composerStyle,
      avatarSize: typeof ov.avatarSize === 'number' ? clampNumber(ov.avatarSize, 28, 52, base.avatarSize) : base.avatarSize,
      avatarRadius: typeof ov.avatarRadius === 'number' ? clampNumber(ov.avatarRadius, 0, 50, base.avatarRadius) : base.avatarRadius,
    };
  }

  function resolveAmbientEffect(settings, overrideThemeId) {
    const s = settings || {};
    if (s.themeEnabled === false) return 'none';
    if (s.ambientEffect && s.ambientEffect !== 'auto') {
      return AMBIENT_IDS.includes(s.ambientEffect) ? s.ambientEffect : 'none';
    }
    const th = getThemeById(overrideThemeId || getEffectiveThemeId(s));
    return th.defaultAmbient || 'none';
  }

  function resolveEdgeEffect(settings, overrideThemeId) {
    const s = settings || {};
    if (s.themeEnabled === false) return 'none';
    if (s.edgeEffect && s.edgeEffect !== 'auto') {
      return EDGE_IDS.includes(s.edgeEffect) ? s.edgeEffect : 'none';
    }
    const th = getThemeById(overrideThemeId || getEffectiveThemeId(s));
    return th.defaultEdge || 'none';
  }

  // v0.4.3: provider/model TANPA logo resmi -> null (logo pill disembunyikan
  // app.js, strip tanpa .on). Dulu fallback ke logo geometris 'api' — dihapus.
  function detectProviderLogo(accountOrModel) {
    if (!accountOrModel) return PROVIDER_LOGOS.muse;
    if (typeof accountOrModel === 'string') {
      const m = accountOrModel.toLowerCase();
      if (/claude|opus|sonnet|haiku|anthropic/.test(m)) return PROVIDER_LOGOS.claude;
      if (/gemini|palm|google/.test(m)) return PROVIDER_LOGOS.gemini;
      if (/gpt|o1|o3|o4|openai|chatgpt/.test(m)) return PROVIDER_LOGOS.gpt;
      if (/deepseek/.test(m)) return PROVIDER_LOGOS.deepseek;
      if (/qwen|tongyi/.test(m)) return PROVIDER_LOGOS.qwen;
      if (/ollama|llama|mistral/.test(m)) return PROVIDER_LOGOS.ollama;
      if (/kimi|moonshot/.test(m)) return PROVIDER_LOGOS.kimi;
      if (/muse/.test(m)) return PROVIDER_LOGOS.muse;
      return null;
    }
    const acc = accountOrModel;
    if (acc.kind === 'web') {
      if (acc.provider === 'claude') return PROVIDER_LOGOS.claude;
      if (acc.provider === 'gemini') return PROVIDER_LOGOS.gemini;
      return PROVIDER_LOGOS.muse;
    }
    return detectProviderLogo(acc.model || acc.baseUrl || '');
  }

  // Strip 8 logo provider resmi untuk bar prompt (v0.4.3 — dulu 9, logo
  // 'API Sendiri' dihapus karena tidak ada mereknya). Logo aktif ditandai
  // .on; kalau provider aktif tanpa logo resmi, tidak ada yang ditandai.
  // Semua SVG di sini logo merek resmi (lihat PROVIDER_LOGOS). HTML murni
  // dari konstanta internal.
  function buildLogoStripHTML(activeId) {
    const active = (activeId && PROVIDER_LOGOS[activeId]) ? activeId : null;
    return Object.values(PROVIDER_LOGOS).map((l) =>
      `<button type="button" class="plogo plogo-strip-item${l.id === active ? ' on' : ''}" data-logo-id="${l.id}" data-provider="${l.id}" style="color:${l.color}" title="${l.name} — ${l.desc}" aria-label="Logo ${l.name}">${l.svg}</button>`
    ).join('');
  }

  // Deteksi jenis wallpaper dari ISI file (magic bytes), bukan ekstensi.
  // BUG 13 Des 08:08 WIB: Hafiz upload video tapi tersimpan sebagai
  // "(Gambar): 1126903874790024115.jpeg" — video unduhan (Facebook/TikTok)
  // sering bernama .jpeg padahal isinya MP4, dan picker lama hanya percaya
  // ekstensi. Sekarang isi file yang menentukan: MP4/MOV (box 'ftyp' atau
  // atom QuickTime wide/moov/mdat/free) & WebM/Matroska (header EBML) = video
  // walau bernama .jpeg; JPEG/PNG/GIF/WebP = gambar walau bernama .mp4.
  // Kembalikan { kind: 'video'|'image', ext, format, animated } atau null.
  function detectWallpaperKindFromBuffer(buf) {
    if (!buf || buf.length < 12) return null;
    const ascii = (i, n) => {
      let s = '';
      for (let k = 0; k < n; k++) s += String.fromCharCode(buf[i + k] || 0);
      return s;
    };
    // Video: MP4/MOV — box 'ftyp' di offset 4 (brand 'qt  ' = MOV).
    if (ascii(4, 4) === 'ftyp') {
      const brand = ascii(8, 4);
      const isMov = brand === 'qt  ';
      return { kind: 'video', ext: isMov ? '.mov' : '.mp4', format: isMov ? 'mov' : 'mp4', animated: true };
    }
    // Video: QuickTime MOV lama tanpa box ftyp di awal (atom wide/moov/mdat/free/skip/pnot).
    const qtAtom = ascii(4, 4);
    if (qtAtom === 'wide' || qtAtom === 'moov' || qtAtom === 'mdat' || qtAtom === 'free' || qtAtom === 'skip' || qtAtom === 'pnot') {
      const atomSize = ((buf[0] << 24) >>> 0) + (buf[1] << 16) + (buf[2] << 8) + buf[3];
      if (atomSize >= 8) {
        return { kind: 'video', ext: '.mov', format: 'mov', animated: true };
      }
    }
    // Video: WebM/Matroska — header EBML 1A 45 DF A3.
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
      return { kind: 'video', ext: '.webm', format: 'webm', animated: true };
    }
    // Gambar: PNG, JPEG, GIF (animasi), WebP (RIFF....WEBP, cek flag animasi VP8X/ANIM).
    if (buf[0] === 0x89 && ascii(1, 3) === 'PNG') {
      return { kind: 'image', ext: '.png', format: 'png', animated: false };
    }
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return { kind: 'image', ext: '.jpg', format: 'jpg', animated: false };
    }
    if (ascii(0, 4) === 'GIF8' && (ascii(4, 2) === '7a' || ascii(4, 2) === '9a')) {
      return { kind: 'image', ext: '.gif', format: 'gif', animated: true };
    }
    if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
      let animated = false;
      if (buf.length >= 21 && ascii(12, 4) === 'VP8X' && (buf[20] & 0x02)) {
        animated = true;
      } else if (buf.length >= 30) {
        const hay = ascii(12, Math.min(buf.length - 12, 52));
        if (hay.includes('ANIM')) animated = true;
      }
      return { kind: 'image', ext: '.webp', format: 'webp', animated };
    }
    return null;
  }

  return {
    MAX_AMBIENT_PARTICLES,
    MAX_EDGE_PARTICLES,
    TARGET_FPS,
    DEFAULT_VEIL,
    MAX_SAVED_WALLPAPERS,
    WALLPAPER_FITS,
    WALLPAPER_FIT_IDS,
    WALLPAPER_POSITIONS,
    WALLPAPER_POSITION_IDS,
    THEMES,
    THEME_IDS,
    THEME_BG,
    BUBBLE_STYLES,
    COMPOSER_STYLES,
    AMBIENT_EFFECTS,
    EDGE_EFFECTS,
    AMBIENT_IDS,
    EDGE_IDS,
    BUBBLE_IDS,
    COMPOSER_IDS,
    PROVIDER_LOGOS,
    LOGO_IDS: Object.keys(PROVIDER_LOGOS),
    LOGO_DRAG_MAX,
    clampLogoOffset,
    isValidThemeId,
    validateThemeDefinition,
    resolveSafeTheme,
    getThemePickerState,
    selectTheme,
    serializeThemeSettings,
    deserializeThemeSettings,
    getThemeById,
    getEffectiveThemeId,
    getThemeBgColor,
    getIconStyleForTheme,
    parseColorToRgb,
    rgbToHex,
    compositeOverBg,
    getRelativeLuminance,
    getContrastRatio,
    ensureContrastHex,
    getThemeIconTokens,
    normalizeStudioOverride,
    normalizeWallpaper,
    detectWallpaperKindFromBuffer,
    getWallpaperKindLabel,
    resolveActiveWallpaper,
    normalizeThemeSettings,
    getEffectiveStudioConfig,
    resolveAmbientEffect,
    resolveEdgeEffect,
    detectProviderLogo,
    buildLogoStripHTML,
  };
}));
