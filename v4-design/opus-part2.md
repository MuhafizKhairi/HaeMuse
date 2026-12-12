# Part 2: Screen Specifications

**Token shorthand:** `bg`, `surface`, `surface-muted`, `text`, `muted`, `border`, `accent`, `accent-2`, `success`, `warning`, `danger`, `shadow-hard`, `shadow-soft`, `radius-xs 6 / sm 8 / md 12 / lg 16 / xl 20 / full`. `border-w` = theme border width token (Neo Brutal 2.5px, Pastel 1.5px, Senja 1.5px, Liquid Glass 1px, Tengah Malam 1px, Klasik 1px).

---

## 1. Main window

**Frame:** 1440×900 default, min 1024×700. Grid: sidebar 280px (collapsed 72px) · 1px `border` divider · main fluid. Neo Brutal adds 8px outer `bg` margin with dotted texture visible around the `surface` shell.

**Sidebar** (12px pad, 8px gaps, top to bottom):
- **Brand row** 56px: logo mark 28px (`radius-sm`, `accent` fill, `border-w` border), wordmark 15/600 `text`, theme toggle right.
- **Theme toggle** 60×30 pill (`surface-muted`, `radius-full`): knob 24px `surface` + `shadow-soft`, sun/moon glyph 12px. Knob slides 30px in 260ms `cubic-bezier(.4,0,.2,1)`; glyph crossfades 140ms with 40ms overlap.
- **Group chat entry** 48px row (`radius-md`, `accent` at 12% tint, `border-w` transparent → `border` on hover): icon 18px, "Chat Utama" 14/600, right badge 20px pill with unread count (11/600 on `accent`).
- **Search** 36px (`radius-sm`, `surface-muted`): 16px magnifier `muted`, placeholder "Cari akun…" 13/400. Focus: border → `accent`, 2px offset ring `accent` at 30%.
- **Account list:** rows 58px (`radius-md`), avatar 32px circle + 8px gap, name 13/600 `text`, status line 11/500 `muted`, quota mini-bar bottom-right 64×4px (`radius-full`, track `surface-muted`, fill `accent` → `warning` under 25% → `danger` under 10%). Status dot 8px: `success` "Sedang bekerja" (pulsing 2s), `muted` "Diam, terakhir aktif 12 mnt lalu". Active row: `surface-muted` fill + 3px left `accent` bar, bar scales Y from 0.4 in 180ms `ease-out`.
- **Profile card** 56px (`radius-md`, `surface-muted`): avatar 28px, name 12/600, plan 10/500 `muted`.
- **Add Account** 40px primary button (`accent`, `text` inverse, `radius-sm`, `shadow-hard` in Neo Brutal): plus icon 16px, "+ Tambah Akun".
- **Settings** 40px ghost button: gear 16px, "Pengaturan".

**Main header** 56px (`surface`, bottom 1px `border`): left group of 4 ghost buttons 32px tall, 10px gap, icon 16px + label 12/600: "Beranda", "Muat ulang", "Tidur", "Siaran". Broadcast carries `accent` tint fill. Right: window drag region + status chip "3 akun aktif".

**States:** sidebar collapsed (labels fade 120ms then width animates 240ms `ease-in-out`, icons center at 72px); account hover lift `translateY(-1px)`; empty search shows 80px illustration + "Akun tidak ditemukan" 13/500 `muted`.

**Motion:** panel toggle 240ms `cubic-bezier(.4,0,.2,1)`; list stagger 24ms per row on mount; button press `translateY(2px)` + shadow collapses to 1px in 90ms `ease-out`, release 140ms spring `cubic-bezier(.34,1.56,.64,1)`.

---

## 2. Group chat "Chat Utama"

**Layout:** column. Header 56px (title "Chat Utama" 15/600 + recipient chips row) · scroll area fluid, 24px h-pad, 16px v-gap · status line 28px · composer 120px.

**Recipient chips** (header, 8px gap): 32px pill (`surface-muted`, `radius-full`, `border-w` transparent). Avatar 20px + name 11/600 + check 12px in `success` circle. Selected: `accent` 14% fill + `accent` border. Overflow: "+2" chip. Chips reorder with 180ms FLIP on toggle; check draws stroke over 160ms `ease-out`.

**Message bubbles:**
- User: right, max-width 560px, `accent` fill, `text` inverse, `radius-lg` with 4px bottom-right, 14px pad, 14/400 line-height 1.55.
- AI: left, `surface`, `border-w` border, `shadow-soft` (Liquid Glass: backdrop blur 24px + 1px specular top highlight at 40% white), `radius-lg` with 4px bottom-left. Header row: avatar 24px, name 12/600, time 10/500 `muted` (right, 8px gap). Body 14/400.
- Gaps: same sender 6px, different sender 16px, day divider 24px (`muted` 10/500 with 12px hairlines).
- **Mention highlight:** `@Nama` rendered in `accent-2` 600 weight on `accent-2` 10% pill 2px pad.
- **Error bubble:** `danger` 8% fill, `danger` 1px border, left 3px `danger` bar, icon 14px + "Gagal mengirim. Coba lagi" 13/500, trailing "Kirim ulang" text button 12/600 `danger`.

**@mention autocomplete:** popup 280px wide, `surface`, `radius-md`, `shadow-soft`, `border-w`, 6px pad, opened above composer with 8px offset. Rows 40px (`radius-sm`): avatar 24px, name 13/600, status 10/500 `muted` right. Selected row `surface-muted` + 2px left `accent`. Max 5 rows + 32px footer hint "↑↓ pilih · Enter sisipkan" 10/500.

**Typing indicator:** 3 dots 6px, `muted`, gap 4px, each bounce `translateY(0 → -4px)` 600ms `ease-in-out` infinite, 140ms stagger. Bubble shell 48×28px `surface-muted` `radius-full`.

**Sending animation:** paper plane 16px travels 24px right with `opacity .4→1→0` over 520ms `cubic-bezier(.22,1,.36,1)`; shimmer 1.2s linear sweep (60px gradient band at 8% white) across the optimistic bubble until the server echo lands, then shimmer fades 200ms.

**Composer** (`surface-muted`, `radius-md`, 12px pad, focus ring `accent` 30%): textarea auto-grow 44→120px, placeholder "Tulis pesan atau @ untuk menyebut akun…" 13/400 `muted`. Bottom row 32px: left hint "@ untuk menyebut" 10/500; right two buttons: "Bersihkan" ghost 12/600, "Kirim" 32px primary (`accent`, paper plane 14px). Send disabled at 0 chars: `opacity .45`, cursor default.

**Per-account status line** 28px: repeating chips "Nama · sedang menulis 12s" 11/500; elapsed counter ticks 1s, `accent` when <30s, `warning` >30s; chip skeleton pulses if state unknown.

**Motion:** bubble pop-in `scale(.94) → 1` + `opacity 0→1`, 220ms `cubic-bezier(.34,1.56,.64,1)`; scroll-to-bottom button 32px circle fades in 160ms when scrolled >200px up.

---

## 3. Broadcast dialog

**Shell:** modal 640px wide, max-height 80vh, `surface`, `radius-lg`, `border-w`, `shadow-hard`/`shadow-soft`, 24px pad. Backdrop `bg` at 60% + 6px blur.

**Header** 40px: megaphone 18px `accent`, "Siaran ke beberapa akun" 16/600, close 24px ghost X right.

**Message textarea** 120px (`surface-muted`, `radius-md`, 12px pad): placeholder "Tulis pesan siaran…" + 10px char counter bottom-right (`muted`, turns `warning` at 90%).

**Account rows list** (8px gap, scrollable 240px max): each row 72px (`radius-md`, `surface-muted`, `border-w` transparent → `border` hover). Left: checkbox 18px (`radius-xs`, `accent` when checked with 160ms check draw), avatar 32px, name 13/600 + session picker below. Right: reload icon 16px (spins 600ms on click).
- **Session picker** 28px tall (`surface`, `radius-sm`, 1px `border`): options "Sesi aktif" / "+ Sesi baru" / then 3 recent sessions labeled "Sesi · 2 jam lalu". Dropdown 220px, `radius-md`, `shadow-soft`, rows 32px, selected row `accent` 10% + check 12px.

**Progress stages per account:** inline replacing the picker during send. Stepper dots 6px + label 11/600. Stages: "Memuat" → "Memilih sesi" → "Mengirim" → "Terkirim" (`success` + check) / "Gagal" (`danger` + retry 12/600). Active stage dot pulses; connector line fills `accent` left→right 320ms per stage. Row height stays fixed to prevent jump.

**Footer** 48px: left "Batal" ghost, right 36px primary "Kirim siaran" + secondary icon-button "Bersihkan" (trash 14px). Send shows inline 16px spinner + label "Mengirim…" with button width locked.

**Motion:** entrance `translateY(16px) + scale(.97) → 1`, 260ms `cubic-bezier(.22,1,.36,1)`; rows stagger 30ms; exit 160ms `ease-in` reverse.

---

## 4. Quota dashboard

**Layout:** 32px pad, max content 1120px. Header block 72px: title "Kuota akun" 24/700 display, subtitle "Diperbarui 2 mnt lalu · semua akun" 12/500 `muted`, right range chips (7h / 7d / 30d) 32px segmented control.

**Summary strip** (4 stat tiles, 16px gap, grid 4×1 at ≥1200px, 2×2 at 800px): tile 96px (`surface`, `radius-md`, `border-w`, 16px pad): label 10/600 `muted` uppercase tracking .08em, value 22/700 `text`, delta chip 20px (`success` 12% fill) with arrow 10px.

**Account card** (grid, min 320px, 16px gap, 20px pad, `radius-lg`, `border-w`, `shadow-soft`):
- Top row: avatar 36px + name 14/600 + plan pill 22px ("Pro", "Gratis" on `surface-muted` 10/700 uppercase).
- **Weekly quota bar** 10px (`radius-full`): track `surface-muted`, fill gradient `accent → accent-2`, 4px tick marks every 25% in `bg` at 40%. Percentage 14/700 right of label "Mingguan".
- Meta row 20px: "Reset dalam 3h 12m" 11/500 `muted` (countdown ticks, `warning` under 1h), separator 3px dot, "12k token tambahan" 11/500.
- **Low-quota state:** card border → `warning` at 25%, `danger` at 10%; 24px warning banner inside (`warning` 10% fill, `radius-sm`, 8px pad): triangle icon 12px + "Kuota hampir habis" 11/600.

**States:** loading skeleton (shimmer 1.4s); empty (icon 48px `muted` + "Belum ada akun" + primary "Tambah akun"); error card with retry.

**Motion:** bars fill 0 → % over 700ms `cubic-bezier(.22,1,.36,1)` with 40ms card stagger; count-up numbers interpolate 700ms; card hover `translateY(-2px)` + shadow grows 160ms.

---

## 5. Account monitor

**Layout:** 32px pad. Header 64px: "Monitor akun" 24/700 + right "Segarkan" ghost 32px (icon rotates 600ms).

**Summary stats** row (4 tiles, same as quota but 88px tall): "Sesi minggu ini 128", "Login 6/7", "Warm tab 3", "Total dibuka 412". Numbers 24/700, small sparkline 40×16px `accent` 30% at tile bottom-right.

**7-day activity chart** card 220px tall (`surface`, `radius-lg`, `border-w`, 20px pad): 7 bars 32px wide, `radius-xs` top, `accent` fill, hovered bar `accent-2` + tooltip 28px (`surface`, `shadow-soft`, 11/600). Y grid 4 hairlines `border` at 40%, labels 10/500 `muted`. Bars grow 0 → h over 520ms with 60ms stagger, `cubic-bezier(.22,1,.36,1)`.

**Account rows** (list, 12px gap): 64px row (`surface`, `radius-md`, `border-w`): avatar 32px, name 13/600 + status dot 8px, sub-line "4 sesi · aktif 2 j lalu" 11/500 `muted`, right buttons "Edit" 28px ghost + "Reset" 28px ghost `danger` (confirm required). Row hover reveals buttons from `opacity 0` in 140ms.

**States:** warning row (expired token) tinted `danger` 6% with left 3px bar; offline account `muted` avatar at 60% opacity.

---

## 6. Auto-approve settings

**Layout:** settings page width 720px, 24px pad. Header 56px: "Persetujuan otomatis" 20/600 + subtitle "Akun dapat bertindak tanpa konfirmasi pada kategori ini" 12/500 `muted`.

**Toggle rows** (`surface`, `radius-md`, `border-w`, 16px pad, 8px gap): icon 16px in 28px `radius-sm` tile, title 13/600, description 11/500 `muted`, right toggle 44×24 (`radius-full`, track `surface-muted` → `accent` when ON, knob 18px `surface`, slides 20px 180ms `cubic-bezier(.34,1.56,.64,1)`).
Categories (Indonesian): "Upload & tautan", "Penyimpanan Drive", "Kirim pesan".

**Locked rows** (`surface-muted`, 1px dashed `border`, 16px pad): lock 14px `muted` in 28px tile, title 13/600, explanation 11/500 `muted` ("Selalu manual: tindakan ini tidak dapat diotomatiskan"), right pill "Manual" 20px 10/700 uppercase `muted` on `bg`. No hover, cursor default, `opacity .85`. Rows: "Pembayaran", "Hapus data", "Password", "OTP".

**States:** ON toggle produces a 240ms `accent` ring pulse at 20% scale 1 → 1.6 fade; a "Tersimpan" toast inline 12/500 `success` appears right of the title and fades after 1.6s.

---

## 7. Backup / export-import accounts

**Layout:** two columns at ≥1100px (1fr 1fr, 24px gap), stacked below. 32px pad.

**Export card** (`surface`, `radius-lg`, `border-w`, 24px pad): icon 32px `accent` in `radius-md` tile, title "Ekspor akun" 16/600, body 12/500 `muted` ("Menyimpan daftar akun, preferensi, dan sesi terpilih"), checkbox "Sertakan sesi login" 12/500 + info tooltip 12px, primary button "Ekspor" 36px. On click: button → spinner + "Menyiapkan…", then success chip "Berkas siap diunduh" with `success` check draw 200ms.

**Import dropzone:** 200px dashed 1.5px `border` (`radius-lg`), centered icon 32px `muted`, "Tarik berkas ke sini" 13/600, "atau" 11/500, "Pilih berkas" text button. Drag-over: border → `accent` solid, fill `accent` 6%, icon scales 1.08 (140ms). Accepted types `.json`, `.zip`, max 20 MB, hint 10/500.

**File list:** rows 56px (`surface-muted`, `radius-md`): file icon 16px, name 12/600, size 10/500 `muted`, status right: queued (dot `muted`), importing (spinner 14px + "Mengimpor 3/7" 11/500), done (`success` check), error (`danger` triangle + "Coba lagi" 11/600). Progress line 3px at row bottom fills 0→100% 400ms.

**States:** success summary card (`success` 8% fill, check 20px) "7 akun berhasil diimpor"; error summary (`danger` 8%) listing failed rows with reasons 11/500.

---

## 8. Settings panel

**Shell:** right-side slide-over 420px, full height, `surface`, left `border`, `shadow-soft`, 20px pad. **Sticky header** 56px with title "Pengaturan" 16/600 and sticky X 28px (top-right, stays while body scrolls). **Sticky footer** 56px: "Simpan" primary 36px + "Batal" ghost.

Closes on: outside click (backdrop `bg` 40%), Esc, X. Enter animation `translateX(24px) → 0` + fade 240ms `cubic-bezier(.22,1,.36,1)`; exit 160ms.

**Theme picker:** 2-column grid, 12px gap, card 96px tall (`radius-md`, `border-w` 1px): mini preview 56px (rounded 8px, 3 stacked bars + 2 dots using that theme's bg/surface/accent), name 11/600 below. Selected: 2px `accent` border + 20px check badge top-right (`accent` fill, `surface` check) that pops `scale(0) → 1` 200ms. Hover raises preview 1px.

**Rows:** "Mode terang/gelap" segmented 2-up 32px; "Bahasa" segmented ID/EN; sliders (track 4px `surface-muted`, thumb 16px `surface` with `accent` ring, value bubble 10/600 above while dragging); toggles as §6.

**About block:** 64px (`surface-muted`, `radius-md`): logo 24px, "Versi 2.4.1" 11/500, credit line "Dibuat oleh Studio Ruang" 10/500 `muted`.

---

## 9. Add/Edit account dialog

**Shell:** modal 480px, `surface`, `radius-lg`, `border-w`, `shadow-hard`/`shadow-soft`, 24px pad. Title "Tambah akun" / "Edit akun" 16/600, X 24px.

**Fields** (stacked, 16px gap):
- **Photo upload:** centered 96px circle dropzone, dashed 1.5px `border`. Empty: user icon 24px `muted` + "Unggah foto" 11/600. Filled: image with `object-fit cover`, hover overlay 30% black + "Ganti" 11/600 `surface`. **Crop circle** on click: 320px modal, image draggable, 200px circular mask ring 2px `surface` + `accent` guide, zoom slider 0.5×–3×, "Terapkan" primary. Crop preview updates live.
- **Name field** 40px (`surface-muted`, `radius-sm`): label 11/600 above, placeholder "Nama akun", counter 0/32.
- **Color picker for initial avatar:** swatch row, 24px circles, 8 options from theme palette + `accent`/`accent-2`/`success`/`warning`/`danger`. Selected: 2px `text` ring + 2px offset. Live preview 40px circle left of the row showing the initial letter in 600 weight on the chosen color (contrast-safe text color auto).

**Footer:** "Batal" ghost + "Simpan" primary 36px. Save disabled until name ≥1 char; on save shows 16px spinner for 400ms then closes with success check.

**Motion:** entrance as §3; avatar preview crossfades 180ms when the photo or color changes.

---

## 10. Empty states, toasts, confirmations

**Empty states** (centered, max 320px): icon 48px line-style `muted` at 70%, title 15/600 `text`, body 12/500 `muted` line-height 1.5, one primary action 32px. Variants:
- No accounts: "Belum ada akun" / "Tambahkan akun pertama untuk mulai mengobrol." / "+ Tambah akun".
- Empty chat: "Mulai percakapan" / "Tulis pesan atau sebut akun dengan @." (composer stays focused).
- No search results: "Tidak ditemukan" / "Coba kata kunci lain." (no button).
- Offline: "Tidak ada koneksi" / "Periksa jaringan lalu coba lagi." / "Coba lagi".
Illustration fades + rises 8px over 260ms on mount.

**Toasts** (bottom-right, 16px inset, column, 8px gap, max 3): 320px min, `surface`, `radius-md`, `border-w`, `shadow-soft`, 12px pad. Left 3px status bar + icon 16px + message 12/500 + close 14px. Types: `success`, `warning`, `danger`, info (`accent`). Auto-dismiss 4s, progress hairline 2px at bottom drains linearly; hover pauses. Enter `translateY(12px) + scale(.96) → 1` 220ms `cubic-bezier(.34,1.56,.64,1)`, exit 140ms `ease-in`; stack collapses 180ms.

**Confirmation dialogs** (420px modal, `radius-md`, `shadow-soft`, 20px pad): title 15/600, body 12/500 `muted`, actions right-aligned: "Batal" ghost + destructive primary (`danger` fill for delete/reset). Destructive icon 20px in `danger` 10% circle. Backdrop click cancels, Esc cancels, Enter confirms only when focus is on the primary. Entrance 200ms scale `.96 → 1`.

**Reduced motion:** all bounces, staggers, and shimmer collapse to a 120ms opacity crossfade; typing dots become a static 3-dot glyph with a 1.2s opacity pulse; chart and quota bars jump to final value.
