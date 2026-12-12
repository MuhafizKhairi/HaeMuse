# AI Account Hub: Design System Foundations (Bagian 1)

**Product:** desktop app to manage multiple AI chat accounts (single-account chat, shared group chat, broadcast).
**Scope of this document:** typography, spacing, radius, shadow, six full themes (light + dark), icon grammar, motion, anti-slop rules, accessibility. Screens are Part 2.
**Base grid:** 4px. **Base OS targets:** macOS 13+, Windows 11. **Default window:** 1280 x 820, min 960 x 640.

---

## 1. Typography

### 1.1 Pairing logic

One UI face carries the whole product (legibility at 13px), one display face changes per theme (personality), one mono carries all live numbers (timers, quota, counts) so digits never jitter.

| Theme | Display face | UI face | Why |
|---|---|---|---|
| A Neo Brutal (default) | Cabinet Grotesk 800 | Satoshi 500 | chunky grotesque headline, neutral body that does not compete |
| B Liquid Glass | Gambetta 500 | Schibsted Grotesk | soft serif display adds warmth so glass does not read as generic Apple clone |
| C Pastel Lembut | Fraunces 600 (SOFT 100, WONK 0) | Figtree | soft serif + friendly geometric body = clay warmth |
| D Tengah Malam | Anybody 700 (width 110) | Manrope | variable-width techy display, calm body |
| E Senja | Newsreader 500 italic-capable | Hanken Grotesk | editorial warmth, not a gradient-generation look |
| F Klasik Bersih | Instrument Serif 400 | Instrument Sans | editorial contrast, minimal line |

Mono for all themes: **JetBrains Mono 500** (tabular figures). Fallback stack: `system-ui, -apple-system, Segoe UI, Roboto, sans-serif`.

### 1.2 Type scale

| Token | Size / line-height | Weight | Tracking | Used for |
|---|---|---|---|---|
| `type-display-xl` | 40 / 44 | 700 | -0.02em | quota summary number, empty-state title |
| `type-display-l` | 28 / 34 | 700 | -0.015em | dialog titles, settings panel title |
| `type-title` | 20 / 26 | 650 | -0.01em | section headers ("Akun", "Kuota Mingguan") |
| `type-subtitle` | 16 / 22 | 600 | -0.005em | account name, chat header title |
| `type-body` | 14 / 21 | 450 | 0 | messages, inputs, row labels |
| `type-body-s` | 13 / 19 | 450 | 0 | timestamps, secondary rows |
| `type-caption` | 11 / 15 | 500 | 0.01em | helper text, hint under fields |
| `type-micro` | 10 / 13 | 650 | 0.08em, uppercase | status pills, eyebrows |
| `type-num` | 13 / 18 | 500 | 0 | elapsed seconds, quota %, counters (tabular-nums) |

Rules: max 2 weights per view region. Chat bubble measure 62ch, prose 72ch. Never below 11px. Numbers always `font-variant-numeric: tabular-nums`. No all-caps for anything longer than 3 words.

---

## 2. Spacing, Radius, Shadow, Border

### 2.1 Spacing scale (theme-independent)

`2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48, 64` = `space-0` ... `space-11`.

Layout constants: sidebar 280px (min 248, max 320, resizable), header 56px, chat content max-width 880px, composer min-height 72px, panel padding 20px, list row height 56px (2-line) / 44px (1-line), modal padding 24px, gap between cards 16px.

### 2.2 Radius, border, shadow per theme

| Theme | Radius (r-1 / r-2 / r-3 / r-4 / pill) | Border width | Shadow style |
|---|---|---|---|
| A Neo Brutal | 4 / 8 / 12 / 16 / 999 | 2px (2.5px on primary buttons) | Hard offset: `4px 4px 0` border color; pressed `2px 2px 0`; card hover `6px 6px 0` |
| B Liquid Glass | 12 / 18 / 24 / 32 / 999 | 1px hairline + 1px inset top highlight | Layered: `0 1px 1px rgba(16,24,32,.06), 0 8px 24px -8px rgba(16,24,32,.18), inset 0 1px 0 rgba(255,255,255,.65)` |
| C Pastel Lembut | 10 / 16 / 22 / 28 / 999 | 1px + 2px inner light | Clay: `0 2px 0 rgba(0,0,0,.03), 0 10px 20px -6px rgba(120,90,140,.18), inset 0 2px 0 rgba(255,255,255,.8), inset 0 -2px 0 rgba(0,0,0,.04)` |
| D Tengah Malam | 6 / 10 / 14 / 20 / 999 | 1px | Glow: `0 0 0 1px rgba(46,230,197,.10), 0 0 18px -4px rgba(46,230,197,.32)` |
| E Senja | 8 / 14 / 20 / 26 / 999 | 1px | Warm lift: `0 2px 6px -2px rgba(232,115,74,.22), 0 12px 28px -12px rgba(124,92,191,.26)` |
| F Klasik Bersih | 3 / 6 / 10 / 14 / 999 | 1px | Flat: `0 1px 2px rgba(20,22,26,.05)` |

Elevation levels shared across themes: `e0` flat, `e1` card, `e2` popover/dropdown, `e3` modal, `e4` toast. Each theme maps its shadow recipe onto these four levels (A: 2/4/6/8px offsets; B: blur 8/16/24/32px; D: glow radius 12/18/28/36px).

---

## 3. Themes: Full Color Tokens

Every theme ships light + dark. Token contract is identical for all six, so components never hardcode color.

### A. Neo Brutal (DEFAULT)
Personality: semi-3D neo-brutalism with softened, chalky colors. Thick dark borders, hard offset shadows, dotted background texture (`radial-gradient(#1E1B16 1px, transparent 1px)` at 0.5px dot, 12px pitch, light mode only, opacity 6%), chunky press-down buttons. Warm cream paper, muted teal / violet / amber. No neon.

| Token | Light | Dark |
|---|---|---|
| bg | `#F4EFE6` | `#1A1714` |
| surface | `#FFFBF2` | `#232019` |
| surface-muted | `#EAE3D6` | `#2C2822` |
| text | `#1E1B16` | `#F4EFE6` |
| muted | `#6B6459` | `#A39B8C` |
| border | `#1E1B16` | `#574E40` |
| accent | `#3E8E7E` | `#5FB3A1` |
| accent-2 | `#8B7BC7` | `#A392E0` |
| success | `#4C8C5A` | `#5FA870` |
| warning | `#C08A2E` | `#E0AE55` |
| danger | `#C4553F` | `#E0705A` |

Shadow color: light `#1E1B16`, dark `#0B0906`. Focus ring: 3px `#1E1B16` light / `#F4EFE6` dark, offset 2px.

### B. Liquid Glass (improved)
Personality: frosted translucent panels over a soft gradient backdrop, specular edge highlight, layered depth, restrained tint. The failure mode of the previous attempt (muddy contrast, everything blurred) is fixed by three rules: (1) only `surface` and `e2`+ layers are translucent, text always sits on an opaque-enough scrim (`surface` at min 72% over `bg`), (2) one accent only, (3) hairline specular top edge + soft bottom shadow creates the edge, never a full glow.

Backdrop: light `linear-gradient(150deg, #E9EFF6 0%, #F2ECF7 48%, #EAF3F1 100%)`, dark `linear-gradient(150deg, #0B1017 0%, #12111C 50%, #0A1416 100%)`.

| Token | Light | Dark |
|---|---|---|
| bg | `#E9EFF6` | `#0B1017` |
| surface | `#FBFCFE` (72% + blur 24px) | `#141B24` (68% + blur 24px) |
| surface-muted | `#DDE6EF` | `#1C2530` |
| text | `#10161D` | `#EAF0F7` |
| muted | `#5C6A78` | `#93A3B4` |
| border | `#C9D6E2` (hairline), inner highlight `#FFFFFF` 55% | `#2E3A47`, inner highlight `#FFFFFF` 12% |
| accent | `#2E6BE6` | `#5A8DFF` |
| accent-2 | `#E2603F` | `#F07A5A` |
| success | `#1E9E63` | `#3BC77F` |
| warning | `#D98324` | `#E7A23F` |
| danger | `#D5443A` | `#F0655A` |

Glass recipe: `backdrop-filter: blur(24px) saturate(140%)`, 1px `#FFFFFF` at 55% top inset, shadow `e2`. Contrast floor: any glass panel holding body text gets a `rgba(255,255,255,.45)` light / `rgba(8,12,18,.55)` dark scrim behind text. Focus ring: 2px `#2E6BE6` + 2px white offset.

### C. Pastel Lembut
Personality: soft pastel, rounded, clay depth. Everything feels pressed from matte clay: no hard lines, inner light on top edge, inner shade on bottom edge.

| Token | Light | Dark |
|---|---|---|
| bg | `#FBF6F8` | `#211E2A` |
| surface | `#FFFFFF` | `#2A2635` |
| surface-muted | `#F1ECF6` | `#332E40` |
| text | `#3A3345` | `#F2EDF8` |
| muted | `#7A6F88` | `#A79EB5` |
| border | `#E4DCEE` | `#3E3849` |
| accent | `#A78BDB` | `#B9A0E8` |
| accent-2 | `#F2A38E` | `#F3A48F` |
| success | `#7FBF8D` | `#8FD6A4` |
| warning | `#E8B45E` | `#F0CB84` |
| danger | `#E08A89` | `#EE9A97` |

Accent is a fill, never body text: for accent-colored text use `text` or a darkened accent (`accent` at 78% lightness, min 4.5:1). Focus ring: 2px `#A78BDB` + 2px `#FFFFFF` offset.

### D. Tengah Malam
Personality: midnight dark with restrained neon. Neon is a light source, not a paint: glow only on interactive or live elements (active account, quota fill, typing), never on static cards.

| Token | Light | Dark |
|---|---|---|
| bg | `#F3F6FB` | `#070B12` |
| surface | `#FFFFFF` | `#0E141F` |
| surface-muted | `#E8EEF7` | `#151D2A` |
| text | `#0B1220` | `#E6EEF8` |
| muted | `#5A6878` | `#7F8DA0` |
| border | `#D5DEEA` | `#1E2836` |
| accent | `#0FAF98` | `#2EE6C5` |
| accent-2 | `#7A45C9` | `#B36BFF` |
| success | `#1C9E5F` | `#35D07F` |
| warning | `#B87A00` | `#FFB020` |
| danger | `#C93A48` | `#FF5C6C` |

Dark is canon; light is a "day mode" with accent desaturated. Neon glow only at `e2`+ or on active states. Focus ring: 2px `#2EE6C5` (dark) / `#0FAF98` (light), offset 2px, plus 6px soft glow.

### E. Senja
Personality: warm sunset, orange to purple used as a *directional wash* (bottom-left warm, top-right cool) on hero surfaces only, not as a full-screen generic AI gradient. Cards stay warm neutral.

Gradient (hero / quota summary only): light `linear-gradient(120deg, #FFE9D6 0%, #FFD9C4 42%, #EDE2F7 100%)`, dark `linear-gradient(120deg, #2A1815 0%, #331C1B 45%, #241A2E 100%)`.

| Token | Light | Dark |
|---|---|---|
| bg | `#FFF6EE` | `#17100F` |
| surface | `#FFFFFF` | `#241818` |
| surface-muted | `#FBEBDF` | `#2E2020` |
| text | `#2E2018` | `#FBEDE4` |
| muted | `#8A6F5E` | `#B79A8A` |
| border | `#EBD6C4` | `#3B2926` |
| accent | `#E8734A` | `#FF8A5B` |
| accent-2 | `#7C5CBF` | `#A98BE0` |
| success | `#4E9A6A` | `#6BBF8A` |
| warning | `#D99427` | `#F0B45A` |
| danger | `#C9503F` | `#E8746A` |

Focus ring: 2px `#E8734A` (light) / `#FF8A5B` (dark), offset 2px.

### F. Klasik Bersih
Personality: clean minimal line style. Generous whitespace, hairlines, no shadow drama, editorial typography does the work.

| Token | Light | Dark |
|---|---|---|
| bg | `#FAFAF8` | `#0F1113` |
| surface | `#FFFFFF` | `#16191C` |
| surface-muted | `#F2F2EE` | `#1D2125` |
| text | `#14161A` | `#ECEEF0` |
| muted | `#6A6F76` | `#9AA1A8` |
| border | `#E0E0DA` | `#2A2F34` |
| accent | `#1E5C4F` | `#5FB8A2` |
| accent-2 | `#C2703D` | `#E0985F` |
| success | `#2F7D4F` | `#63C08A` |
| warning | `#B07B18` | `#E0B25C` |
| danger | `#B33A32` | `#E0786F` |

Focus ring: 2px `#1E5C4F` (light) / `#5FB8A2` (dark), offset 2px, 1px white inner gap.

---

## 4. Icon System

Shared 24px grid, 20px live area, 2px keep-out. Same 18 icons everywhere: chat, megaphone, home, reload, moon, sun, settings, plus, search, send, trash, check, close, user, edit, lock, chart, shield.

| Theme | Grammar | Stroke / fill | Corners | Signature detail |
|---|---|---|---|---|
| A Neo Brutal | chunky, closed, slightly overweight | 2.5px stroke, round join, occasional solid fill at 100% | 2px radius on terminals | offset 1px "print" duplicate in `border` behind the glyph at 20% opacity; `send` is a solid paper plane with a 2px dark outline |
| B Liquid Glass | fine, precise, open | 1.5px stroke, round cap | 1.5px | inner specular: 1px white highlight on the upper-left arc; `lock` gets a frosted body + clear keyhole |
| C Pastel Lembut | clay-soft, rounded, plump | 2px stroke, round cap, corner 3px | 3px | slight inner shadow bottom-right, top-left light; `check` is a fat rounded tick |
| D Tengah Malam | chrome neon, geometric | 1.5px stroke, butt cap | 0.5px (sharp) | accent glow: 6px blur at 40% in `accent` behind active icons; `moon`/`sun` are thin line pairs |
| E Senja | gloss warm, semi-filled | 1.75px stroke, round cap | 2px | warm-to-cool 2-stop stroke gradient on `megaphone` and `chart` only; others flat `text` |
| F Klasik Bersih | minimal line, airy | 1.25px stroke, round cap | 1px | pure line, no fill, no glow; `send` is a single arrow line, `check` is a hairline tick |

Per-icon notes that apply across themes: `moon`/`sun` are a matched pair with identical bounding box so the toggle morph never jumps; `megaphone` tilts 12° up-right (broadcast); `chat` has one tail notch (group chat uses two stacked `chat`); `lock` is always paired with a 1px `border` capsule background in locked rows; `chart` uses 3 bars with 2/3/1 heights for recognizability at 16px.

---

## 5. Motion Spec

### 5.1 Duration + easing tokens

| Token | Value | Use |
|---|---|---|
| `dur-micro` | 90ms | button press, checkbox tick, hover tint |
| `dur-fast` | 140ms | tooltip, chip remove, dropdown item hover |
| `dur-base` | 200ms | color/theme element transitions, toggle track |
| `dur-moderate` | 280ms | bubble pop-in, list item, chip add |
| `dur-panel` | 320ms | settings drawer, sidebar collapse, popover |
| `dur-modal` | 380ms | dialog entrance, broadcast dialog |
| `dur-hero` | 520ms | sending plane, chart bars, quota fill |
| `dur-ambient` | 1200ms+ | typing dots, shimmer loop, status pulse |

Easings:
- `ease-out-expo` `cubic-bezier(.16,1,.3,1)`: entrances (panel, modal, chart).
- `ease-in-out-quint` `cubic-bezier(.83,0,.17,1)`: layout morphs, drawer close.
- `ease-spring` `cubic-bezier(.34,1.56,.64,1)`: bubble pop, toggle thumb, chip add.
- `ease-press` `cubic-bezier(.2,.8,.2,1)`: press-down and release.
- `ease-linear`: shimmer, spinner only.

### 5.2 Named interactions

| Interaction | Spec |
|---|---|
| Panel open/close (settings drawer 420px) | slide from right + fade: `translateX(24px) → 0`, 320ms `ease-out-expo`; close 200ms `ease-in-out-quint` |
| Modal entrance | backdrop opacity 0 to 1 in 200ms; card `scale(.96) → 1`, `translateY(8px) → 0`, 380ms `ease-out-expo`; exit 180ms |
| Bubble pop-in | `scale(.94) → 1`, `translateY(6px) → 0`, opacity, 260ms `ease-spring`; consecutive bubbles stagger 40ms |
| Staggered list entrance | 24ms per row, cap 8 rows staggered, each 200ms `ease-out-expo`, then remaining rows appear instantly |
| Theme crossfade | 420ms `ease-in-out-quint` on all color tokens; optional 600ms radial mask wipe from the toggle origin (disabled by default on `prefers-reduced-motion`) |
| Toggle morph (light/dark) | track 180ms, thumb 320ms `ease-spring`, icon morph `moon → sun` via rotate 180° + scale 0.8 → 1 over 420ms |
| Button press | `translateY(1px)`, shadow shrink 4px to 2px, 90ms `ease-press`; release 160ms |
| Typing dots | 3 dots, loop 1200ms, each dot `translateY(-3px)` phase offset 120ms, `ease-in-out` sine |
| Sending plane | plane travels 520ms along a 160px arc (translate + rotate -8° to -18°), fades at 80%; trailing shimmer 700ms `ease-linear` |
| Quota bar fill | width 0 to value over 700ms `ease-out-expo`, 60ms stagger per card; % number counts up in the same 700ms |
| Chart bars | `scaleY(0) → 1`, transform-origin bottom, 520ms `ease-out-expo`, 40ms stagger left to right |

### 5.3 Reduced motion

`@media (prefers-reduced-motion: reduce)`: all transforms removed, durations collapse to a 120ms opacity crossfade (never 0, so state changes stay legible). Typing dots become a 1600ms opacity pulse. Sending plane is replaced by the bubble appearing with a checkmark. Chart bars render at final height. Theme switch is an instant color swap with a 120ms fade. No parallax, no shimmer, no glow pulse.

---

## 6. Anti-AI-Slop Rules

1. **No purple-blue gradient as the brand.** Gradients are directional and limited to hero surfaces (E only), never behind body text, never on buttons.
2. **No cards-in-cards.** Max one bordered container per region; group with spacing and typography instead.
3. **No Inter-for-everything.** Each theme has its own display face (see 1.1), and the default product face is not Inter.
4. **No gray text on colored backgrounds.** Text on `accent` uses `surface`/`bg` at ≥ 4.5:1; text on tinted surfaces uses `text`, never `muted`.
5. **No emoji as icons.** 18-icon set only, drawn per theme.
6. **No glass everywhere.** In B, translucency is reserved for `e2`+ layers; list rows and inputs are opaque.
7. **No glow on static elements.** Neon (D) and gloss (E) appear only on live or interactive states.
8. **No shadow on every element.** One elevation per region; a card inside a card gets no second shadow.
9. **No centered-everything.** Left-aligned text, consistent 20px padding, one optical alignment per column.
10. **No decorative animation on content.** Every motion maps to a state change (arrive, send, fill, open); nothing loops except live indicators.
11. **No uniform radius.** Use the theme's 4-step scale deliberately: inputs `r-2`, cards `r-3`, modals `r-4`, pills 999.
12. **No stock photo avatars.** Initial-avatar with a theme-tinted fill is the default; photo upload is opt-in.

**Crafted details that make it feel designed:** the dotted paper texture in A, the specular top hairline in B, clay inner-light in C, a 1px neon underglow on active sidebar rows in D, a warm-to-cool stroke gradient on exactly two icons in E, and editorial serif numerals for quota percentages in F.

---

## 7. Accessibility

- **Contrast:** body text ≥ 4.5:1; large text (≥ 18.66px bold or 24px) ≥ 3:1; icons, borders and focus indicators ≥ 3:1 against adjacent color. `muted` is only used for secondary text, never for critical status.
- **Glass themes (B, D):** measure contrast against the worst-case backdrop, not the average; the scrim rule in §3B is mandatory.
- **Focus ring per theme:** A `3px #1E1B16 / #F4EFE6`; B `2px #2E6BE6 / #5A8DFF` + 2px white offset; C `2px #A78BDB` + 2px white; D `2px #2EE6C5 / #0FAF98` + 6px glow; E `2px #E8734A / #FF8A5B`; F `2px #1E5C4F / #5FB8A2`. Always `:focus-visible`, never `:focus`.
- **Targets:** icon buttons min 32 x 32 (dense desktop), primary buttons min 36px height, dialog actions 40px. Never below 24 x 24 (WCAG 2.2 min).
- **Never color-only:** status uses dot shape + label ("Sedang bekerja" with a pulsing ring, "Diam" with a flat dot); quota uses bar + `%` text; errors use icon + text.
- **Keyboard:** logical order sidebar → header → chat → composer; `Esc` closes any overlay (settings, broadcast, mention popup, confirm); `Cmd/Ctrl+K` search; mention popup navigable with arrows + `Enter`.
- **Text scaling:** layouts survive 200% zoom; no fixed-height text containers; sidebar collapses to 72px icon rail under 1100px width.
- **Motion:** honor `prefers-reduced-motion` (§5.3); no animation longer than 700ms blocks input.

*Part 2 (screens 1 to 10, states, micro-interactions, empty states, toasts, confirmations) follows on request.*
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
