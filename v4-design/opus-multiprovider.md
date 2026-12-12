## A. Unified account model

**Recommendation:** one card component, free interleave, no grouping sections. Type is a *label*, not a *color*.

Row anatomy (56px tall, 2px ink border, 4px 4px 0 shadow):
`[⠿ drag handle 12px, hover only] [24×24 provider tile: 2px border, 2-letter monogram, cream on ink] [name 13px semibold / status line 11px] [right: quota hero 15px tabular]`

- Provider identity = monogram tile + full provider name on the second line (`OpenAI · gpt-4o`). No brand colors; they fight cream/teal/amber.
- Type = a 9px uppercase mono tag after the name: `WEB` or `API`. Reserve color for **state** (live, error, needs login, stale), never for taxonomy. That is the whole discipline: don't spend your two accents on categorization.
- Interleave freely. Users order by "what I'm using today", not by type. Grouping forces them to hunt.

**Avoid:** collapsible type sections, per-provider rainbow, different row heights per type, icon-only rows, sparkle/"AI" glyphs.

## B. Group chat across mixed latency and cost

**Recommendation:** per-account *reply slots*, created at send time, fixed in mention order.

1. On send, one slot per mentioned account appears immediately, ordered exactly as @mentioned in the composer. No single global typing bubble, ever.
2. Each slot is an independent state machine:
   - **Web slot:** `queued → buka halaman → ngetik → nunggu balasan (timer, "biasanya 20–60s") → selesai / perlu login / gagal / stop`. Show the micro-steps: unpredictable work must look *legible*, not fast.
   - **API slot:** streams tokens inline with a block cursor; footer ticker updates ~every 200ms.
3. **Ordering:** never reflow on completion. Pin slots; add a thread footer summary: `2 dari 3 selesai · 1 masih di halaman`.
4. **Cancel/retry per slot.** `Stop` on every running slot (non-negotiable for web automation). `Coba lagi` re-runs the same payload and shows `bakal makan ~$0.004 lagi` before recharging.
5. **Cost:** per-slot footer `in 1.2k · out 480 · $0.004`; thread total in the header; composer shows a pre-send estimate chip when API accounts are mentioned (`~$0.006 untuk 2 akun API`). Optional per-account monthly cap with an 80% amber warning.
6. **Context:** default split by type. API accounts get the full thread (cheap, big context). Web accounts get the mention plus the last few messages, trimmed, because you are pasting into someone's chat box. Every slot has a disclosure: `dilihat: 3 pesan · 980 token` and a per-account toggle `kirim seluruh thread`. Add one static line in the room header: each account is isolated, the thread is a transcript, not shared memory.

**Avoid:** one shared spinner; fake progress for web (`47%`); silent auto-retry (double charge); inconsistent markdown between web scrape and API stream (normalize one renderer); dumping scraped chain-of-thought into the thread.

## C. Add-account flow

**Entry:** full-width dashed 2px `+ Tambah akun` at the sidebar bottom.

**Sheet (480px), two big paths, not a dropdown:**
- `Buka lewat browser` / `Login terisolasi, kuota disembunyikan situsnya`
- `Pakai API key` / `OpenAI-compatible, streaming, kena biaya per token`

**Web path:** 2-column grid of 72px provider tiles (supported only; unsupported shows `segera` disabled). It opens the embedded session at the login page and creates a *pending* row: `Menunggu login… [Batal]`. Detect login by asking, not guessing: a `Udah masuk` button. Web sessions expire constantly, so `perlu login` is a first-class state with a one-click reopen.

**API path:** 40px inputs, mono font for URL/key.
1. Base URL with preset chips (`OpenAI`, `OpenRouter`, `Ollama lokal`), placeholder `https://api.openai.com/v1`.
2. API key: password field, paste button, caption `disimpan di keychain sistem`.
3. Model: combo, populated from `/v1/models` after a successful test, free text allowed.
4. `Tes koneksi` → inline status row (never a toast):
   - success: green 2px border, `OK · 312ms · 14 model`
   - 401: `Key ditolak. Cek spasi atau key yang kepotong.`
   - 404: `URL-nya mungkin kurang /v1.`
   - ENOTFOUND: `Host gak ketemu. Cek typo atau VPN.`
   - stream unsupported: `Server gak dukung streaming; balasan muncul sekaligus.`

Save stays enabled but marks unverified accounts with an amber dot. **Avoid:** one mega-form whose fields morph on provider select (layout jump), and a test button that only says "failed".

## D. Quota and status with mixed certainty

**Recommendation:** one hero number with three honest states, never a fake bar.

| State | Who | Render |
|---|---|---|
| Known | API | `$0.42` today + `128k token` in the popover |
| Stale | Web, seen before | last `%` at 60% opacity + `2j lalu` |
| Unknown | Web, never seen | `?` + `Buka halaman` action |

Rules: unknown is `?`, never `0%` and never a full ring. Stale always carries a relative timestamp. Clicking the hero opens a popover with detail (API: per-model breakdown and reset window if reported; web: `situs ini gak buka kuota ke kita`). Sorting by quota must not compare `$` with `%`: keep unknowns in a labeled tail group. **Avoid:** donut rings, mixing spend and quota in one number, red-only low quota without text, hero numbers that change unit per row.

## E. Risks, anti-patterns, naming, copy

1. **Fake parity.** Making web and API slots look identical → user trusts the web account's speed. Differ them honestly (timer vs stream).
2. **Silent spend.** Cost hidden in settings. Put it in the slot.
3. **Retry storms.** One `coba semua` can double-charge. Per-slot only.
4. **Shared-memory illusion.** Users will assume the room shares context. Say isolated, show "what it saw".
5. **Sidebar as settings dump.** Two lines, one number. Base URL, model, error text live in a popover.
6. **Uncancelable spinners.** The single worst bug class in page automation.
7. **Naming.** Avoid `OmniChat`, `AI Hub`, `Swarm`, `Orchestrator`. Name the types, not the feature: `Akun Web`, `Akun API`. Release note: `Banyak akun, satu ruang`.
8. **Visual slop.** One shadow direction, max two border weights (2px, 3px focus), two accents, zero gradients/glass/glow, pills 11px uppercase mono. No robot emoji.

Copy examples (ID, informal):
- Empty state: `Belum ada akun. Tambah satu, langsung bisa ngobrol rame-rame.`
- Add: `Mau masuk lewat mana?`
- Web quota: `Kuota disembunyiin situsnya. Terakhir kelihatan 40%, 2 jam lalu.`
- Send summary: `Ngirim ke 4 akun · 2 lewat browser (lambat), 2 lewat API (~$0.006).`
- Waiting: `Lagi ngetik di halaman… sabar ya.`
- Cost guard: `Broadcast ke 6 akun API bisa makan ~$0.12 sekali kirim. Lanjut?`
- Failure: `Gagal balas. Coba lagi?`

## F. MVP cut

**Ship first:** account card with type tag (A); free reorder (3, cheap and it proves interleave works); API add flow with test-connection error taxonomy (C); web add with pending/`perlu login` state (C); group slots with mention-order pinning, per-slot cancel, API streaming, web step checklist + elapsed timer, per-slot cost line, thread total (B); three-state quota hero, no cross-type sorting (D).

**Wait:** per-account context toggle (ship the heuristic defaults only); spend caps and budget alerts; retry-all; sort/filter by quota; cost export; provider grouping; key rotation; local model autodetect; concurrent web session throttling beyond a simple 3-at-a-time queue.

One line to hold the line on: *mixed providers is a data-model change; mixed latency is the product.* Spend your design budget on the reply slots, not on badges.
