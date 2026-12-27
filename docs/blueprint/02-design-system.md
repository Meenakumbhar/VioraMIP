# 02 · Design System

> Stage 1 blueprint · Status: **awaiting approval** · Direction: "Editorial Precision" (see 01), updated with the final palette and typography

The public site and the dashboard share **one token set**, published as CSS custom properties from `packages/tokens` (see 05). Components use semantic tokens such as `--color-text`, never raw hex values.

---

## 1. Colour (final palette, approved 2026-12-19)

### 1.1 Brand palette

| Token | Hex | Role | Share of the page |
|---|---|---|---|
| `white` | `#FFFFFF` | Cards, clean spaces, text on dark backgrounds | ~40% |
| `navy` (Primary ink blue, lightened 2026-12-27) | `#1D4068` | Main headings, footer, dark panels. The menu bar is white | ~15% |
| `sky` | `#E3EDF9` | Page heroes | ~10% |
| `offwhite` | `#F4F6F8` | Alternating section backgrounds, content areas | ~20% |
| `charcoal` | `#222B36` | Body text, secondary headings | ~10% |
| `blue` (Accent Blue) | `#3478C8` | Buttons, links, highlights, interactive elements | ~5% |

The earlier warm "feather" accents (plum, coral, gold) and the paper tone are **retired**. The logo keeps its own colours.

**Supporting neutrals and states** are not brand colours. They are needed for usable UI and are derived from the palette:

| Token | Hex | Use |
|---|---|---|
| `muted` | `#5E6C7C` | Secondary text on white or off-white (5.4 : 1 / 5.0 : 1) |
| `muted-on-navy` | `#C6D5E6` | Secondary text on navy (7.1 : 1) |
| `rule` | `#DCE2E9` | Hairlines and card borders (decorative only) |
| `input-border` | `#6F7D8E` | Form field borders (≥3 : 1) |
| `navy-800` / `navy-700` | `#254C79` / `#33608F` | Raised surfaces and borders on navy |
| `success` / `warning` / `danger` | `#1F7A4D` / `#9A5B00` / `#B42318` | Dashboard statuses only, each with a 10% tint background |

### 1.2 Semantic tokens

| Semantic token | White section | Off-white section | Navy section |
|---|---|---|---|
| `--color-bg` | white | offwhite | navy |
| `--color-heading` | navy | navy | white |
| `--color-text` | charcoal | charcoal | white |
| `--color-text-muted` | muted | muted | muted-on-navy |
| `--color-link` | blue | navy, underlined | white, underlined |
| `--color-cta-bg` / `--color-cta-text` | blue / white | blue / white | blue / white |

### 1.3 Contrast rules (WCAG 2.2 AA, measured)

| Pair | Ratio | Rule |
|---|---|---|
| charcoal on white / offwhite | 14.3 / 13.2 | ✅ Body text |
| navy on white / offwhite | 15.6 / 14.4 | ✅ Headings |
| white on navy | 15.6 | ✅ |
| **white on blue** (buttons) | **4.50** | ✅ Passes AA exactly. Button text is always white, semibold, at least 15 px. Hover darkens to `#2B66AE` (5.8 : 1) |
| blue on white | 4.50 | ✅ Links on **white only** |
| blue on offwhite | 4.15 | ❌ For small text. On off-white, links are navy and underlined; blue is used only for graphics, rules and buttons |
| blue on navy | 3.47 | ❌ For text. On navy, blue is used only for buttons, rules and icons (≥3 : 1 is fine for graphics) |

Section labels ("folios") are navy text with a short blue bar before them, rather than blue text, so they pass contrast on every background.

---

## 2. Typography (final, approved 2026-12-19)

### 2.1 Typeface: **Open Sans** (one family, self-hosted variable woff2, free OFL licence)

| Role | Weight |
|---|---|
| Headers (display, H1, H2) | **Open Sans Bold 700** |
| Subheaders (H3, H4, card titles, labels, buttons, nav) | **Open Sans Semibold 600** |
| Body, lead and UI text | **Open Sans Regular 400** |

One variable font file covers all three weights: **one font request** instead of two, which helps the performance budget.

### 2.2 Casing

- **Headers and subheaders use Title Case** (Chicago style). Short connecting words (a, an, and, as, at, but, by, for, in, of, on, or, the, to, via) stay lowercase unless they come first, come last or follow a full stop or colon. Hyphenated words capitalise each part ("White-Label").
- Body text, buttons and navigation stay in sentence case ("Request a quote").
- Section labels (folios) stay uppercase.
- In code this is applied in the content, not with CSS `text-transform: capitalize`, because that would wrongly capitalise every word.

### 2.3 Type scale (fluid, 360 px → 1280 px viewport)

| Token | Size (min → max) | Line-height | Weight | Tracking | Use |
|---|---|---|---|---|---|
| `display` | 38 → 60 px | 1.1 | 700 | −0.02em | Home hero H1 only |
| `h1` | 34 → 50 px | 1.12 | 700 | −0.015em | Inner page H1 |
| `h2` | 28 → 38 px | 1.18 | 700 | −0.01em | Section headings |
| `h3` | 19 → 21 px | 1.3 | 600 | 0 | Card titles |
| `h4` | 16 → 17 px | 1.4 | 600 | 0 | Sub-headings, list titles |
| `lead` | 18 → 20 px | 1.55 | 400 | 0 | Hero and section intros |
| `body` | 16 px | 1.6 | 400 | 0 | Paragraphs |
| `small` | 14 px | 1.5 | 400 | 0 | Meta, captions, footer |
| `folio` | 12 px | 1.3 | 600 | 0.12em, uppercase | Section labels |
| `ui` | 14–15 px | 1.4 | 600 | 0 | Buttons, nav, inputs |

Reading width is capped at `65ch` for body copy and about `20ch` for display headings.

---

## 3. Spacing, grid and breakpoints

### 3.1 Spacing scale (4 px base)

`0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128`, as tokens `--space-0` to `--space-13`.

| Rhythm | Mobile | Desktop |
|---|---|---|
| Section padding (block) | 64 px | 112 px (`clamp(64px, 10vw, 112px)`) |
| Heading → body | 16 px | 24 px |
| Section heading → content | 32 px | 56 px |
| Card padding | 20 px | 32 px |
| Grid gutter | 16 px | 32 px |

### 3.2 Breakpoints (mobile-first, `min-width`)

| Name | Width | Grid |
|---|---|---|
| base | 0–479 | 4 columns, 16 px margin |
| `sm` | 480 | 4 columns, 24 px margin |
| `md` | 768 | 8 columns, 32 px margin |
| `lg` | 1024 | 12 columns, 40 px margin |
| `xl` | 1280 | 12 columns, content max 1200 px |
| `2xl` | 1600 | 12 columns, content max 1320 px; full-bleed backgrounds continue |

**Containers:** `--container: 1200px` (1320 px at 2xl), `--container-narrow: 760px` for text pages, and full-bleed for section backgrounds.

### 3.3 Radius, borders and elevation

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 4 px | Inputs, badges, small chips |
| `--radius-md` | 8 px | Cards, dropdowns, images |
| `--radius-lg` | 16 px | Large feature panels |
| `--radius-pill` | 999 px | Buttons, audience chips |
| `--rule` | 1 px solid `--color-rule` | Column rules, card borders |
| `--shadow-1` | `0 1px 2px rgb(14 26 43 / .06), 0 4px 12px rgb(14 26 43 / .06)` | Dropdowns, dashboard cards |
| `--shadow-2` | `0 8px 32px rgb(14 26 43 / .12)` | Modals, popovers |

Public-site cards are **flat with a hairline border** (editorial). Shadows are used mostly in the dashboard.

---

## 4. Components

Each component lists its variants and states. Every interactive component has a **visible focus ring** (`2px solid blue-600`, `2px` offset; `blue-300` on navy) and a **minimum target size of 44×44 px** on touch.

### 4.1 Shared (public and dashboard)

| Component | Variants | Notes |
|---|---|---|
| Button | `primary` (Accent Blue, white text), `secondary` (outline; white outline on navy), `ghost`, `link-arrow`; sizes `sm` / `md` / `lg` | Pill-shaped; primary is Accent Blue with white text. The arrow nudges 3 px on hover (transform only). States: hover, active, focus, disabled, loading |
| Link | inline, nav, footer | Underlined in body text (offset 3 px); colour alone never carries meaning |
| Icon | 16, 20 and 24 px, 1.5 px stroke | One SVG sprite, inline, `aria-hidden` unless meaningful |
| Badge / Chip | neutral, info, success, warning, danger, audience-chip | Text plus a tinted background, never colour alone |
| Form field | text, email, select, multiselect (checkbox group), textarea, checkbox, radio card, date | Label always visible; help text; error text linked through `aria-describedby` |
| Logo | full horizontal, mark only, on light or dark | Needs the **SVG source file** (see 08 dependencies) |

### 4.2 Public site

| Component | Description |
|---|---|
| **Site header** | Sticky, 72 px (64 px mobile). Logo, primary nav (Services ▾, White-label, Industries, How we work, About), CTA "Request a quote". Transparent over the navy hero, then white with a hairline rule after scroll. Mobile: a full-screen menu panel |
| **Services dropdown** | A 2-column list of the 7 service categories, each with a one-line description. No imagery (keeps it light) |
| **Hero** | Folio label, display H1, lead, 2 CTAs, engagement line, a short blue rule, and an illustrative "page-grid" SVG visual on the right (desktop) or below (mobile) |
| **Audience strip** | "Serving —" followed by the priority industries as chips. Static wrapping on mobile; a slow CSS marquee on desktop that pauses on hover |
| **Section header** | Folio label + H2 + optional lead + optional right-aligned link. Left-aligned by default |
| **Pillar card** | Number (01–03), H3, body, hairline top rule. Used for the proposition and "why partner" |
| **Service card** | Category icon, H3, 1–2 line summary, 3–4 example deliverables, "Explore →". A **wide** variant for the publishing specialism |
| **Feature band** | Full-bleed navy, a 2-column split (statement + checklist), accent CTA. Used for white-label |
| **Process timeline** | 5 numbered steps (Discover → Handover). Horizontal with a connecting rule on desktop, vertical on mobile |
| **Engagement card** | Model name, "best for", 3 bullets, and a ghost link "Discuss this model". No prices (quotes only, per the business files) |
| **Region list** | The global delivery regions as a ruled list plus an "India-based creative hub" label; an optional lightweight dotted-map SVG |
| **Proof block** | Testimonial (quote, name, role, organisation type) or a metric tile. Content-dependent (see 08) |
| **Work card** | Anonymised sample thumbnail, category, format, a one-line challenge. Content-dependent |
| **FAQ** | Native `<details>`/`<summary>`, with no height animation |
| **CTA band** | Navy, H2, lead, accent CTA, plus a "What to expect" checklist (from the Airo draft) |
| **Enquiry form** | Multi-section form (see 04 and 07). Client-side validation, success state, honeypot field |
| **Site footer** | ink-950 background; columns: Services, Company, Engage, Contact; legal row; © Viora Memories In Prints Pvt Ltd. **No link to the dashboard** |
| **Breadcrumbs** | Inner pages, with schema.org `BreadcrumbList` |

### 4.3 Dashboard

| Component | Description |
|---|---|
| App shell | Left sidebar (collapsible to icons, a drawer on mobile), top bar (search, notifications, user menu), content area at most 1280 px |
| Page header | Title, breadcrumb, primary action on the right |
| Data table | Sortable columns, status badges, row link, empty state, skeleton loading, cursor pagination |
| Status badge | One per job status (see 07 for the lifecycle) |
| Stat tile | Label, value, trend or helper text |
| Job timeline | Vertical activity feed: status changes, proofs, messages, files |
| File dropzone | Drag-and-drop with a list, progress per file, size and type limits |
| Proof viewer | Image or PDF page viewer: zoom, page thumbnails, pin comments (x and y as percentages), version switcher |
| Decision bar | Sticky bottom bar: "Request changes" / "Approve", showing the revision count against the allowance |
| Message thread | Per-job messages with attachments |
| Kanban board (staff) | Columns by status, drag between columns (keyboard-accessible alternative: a status menu) |
| Modal / drawer | Focus-trapped, Esc to close, returns focus |
| Toast | Polite live region, auto-dismiss after 5 s, pauses on hover |
| Empty state | Illustration-free: icon, one sentence, primary action |

---

## 5. Motion rules

The full budget is in **06-performance-plan.md**. The rules in short:

1. Animate **only `transform` and `opacity`**.
2. Durations: micro 120–160 ms, UI 200–240 ms, reveal 400 ms. Never over 500 ms.
3. Easing: `--ease-out: cubic-bezier(.2,.7,.2,1)`, plus `--ease-in-out: cubic-bezier(.4,0,.2,1)` for loops and transitions between states.
4. **Nothing above the fold animates on load.** The hero is static, so the largest content paints immediately.
5. Scroll reveals play once, move at most 16 px and fade from 0 to 1, and only apply below the fold.
6. No autoplay video, parallax, scroll-jacking, splash screen, counters, bounce or pulse.
7. `prefers-reduced-motion: reduce` removes all movement (transforms become instant). Opacity fades shorten to 0 ms and loops stop.
8. **No JavaScript animation library.** Everything is CSS, plus one tiny visibility observer script (under 1 KB).

---

## 6. Content and voice

- Write for production managers, editors and agency owners: specific, calm and deadline-aware.
- Lead with **what** and **for whom**, then **how to engage**.
- **Global** positioning: name the regions, never "US only".
- Never imply that printing or shipping is included (it's "remote design; printing by separate agreement").
- White-label language: "under your brand", "your client relationship stays yours", "confidential".
- One CTA verb sitewide: **"Request a quote"**. The secondary is "Explore services".

---

## 7. Accessibility baseline (WCAG 2.2 AA)

- Semantic landmarks, one H1 per page, logical heading order, and a skip link.
- Full keyboard support; visible focus; no keyboard traps; the dashboard drag-and-drop has a keyboard alternative.
- Form errors announced, with suggestions; nothing relies on colour alone.
- Touch targets of at least 44 px (24 px minimum per WCAG 2.2, with 44 px as the house rule).
- Reduced motion respected; content readable at 200% zoom and 320 px width.
