# 01 · Reference Analysis

> Stage 1 blueprint · Viora Memories in Prints · Status: **awaiting approval**

How this was researched:

- **Superside:** downloaded and read its HTML, 3 CSS files (591 KB) and 100 JS bundles (1.3 MB), statically analysed with REA. Also loaded it in Chrome to measure computed styles and network weight.
- **Airo draft:** loaded the share link in Chrome and measured its computed styles, sections and network weight.

Only **patterns** are recorded here. No copy, images, logos or brand assets are reused.

---

## 1. Primary reference: superside.com

### 1.1 How it's built

| Area | Finding |
|---|---|
| Framework | **Astro** (static HTML with "islands" of React), hosted on **Vercel**, with content from the **Sanity** CMS |
| Interactivity | 109 islands on the homepage: 51 hydrate on load, 43 when visible, 7 when idle and 8 client-only |
| Weight (first load) | 512 KB JS and 663 KB in total across 131 requests, before lazy media. The load event fired at about 1.5 s on a fast connection |
| Animation tech | **CSS only.** No GSAP, Lottie, Framer Motion or similar was found in any bundle. 15 `@keyframes` plus Tailwind transitions |
| Reduced motion | Only **1** `prefers-reduced-motion` rule in 591 KB of CSS, so motion is mostly not reduced |
| Media | 46 `<img>` (44 lazy-loaded), 13 `<picture>` and **7 `<video>`** elements |
| First paint | A **splash loader** (full-screen logo on a dark background) shows before the content |
| Consent | A cookie banner covers part of the first screen |

### 1.2 Layout and grid

- **Container:** full-bleed sections with a centred content container. The container margin is 16 px on mobile, and the layout caps at about 1650 px with a 1280 px content width.
- **Breakpoints (mobile-first):** 768 → 1024 → 1280 → 1650 px, with extra steps at 1921 and 2561 px for very large screens.
- **Spacing:** Tailwind's **4 px base unit**. Common gaps are 12, 24, 32, 40, 48, 64 and 96 px. Section padding sits at 64–96 px vertically.
- **Radius:** small, 4–10 px, on a global multiplier. Cards and media are slightly rounded and buttons are pill-shaped.
- **Grids:** 3- to 4-column card rows, a horizontal row of case-study cards in the hero, and wide two-column split layouts (text beside media).

### 1.3 Section order (homepage)

1. Sticky header: logo, mega-menu nav (Services, Solutions, Performance, Pricing, Our work, Why us, Resources), a primary pill CTA and a secondary "Sign in"
2. **Hero:** huge uppercase headline, a 3-line subhead, then a row of image and video case-study cards under the text
3. **Social proof:** "the agency behind 400+ brands" with a logo strip
4. Problem statement ("sea of sameness")
5. Value proposition with capability cards
6. Case-study showcase (tall section, coloured background)
7. "How it works" / the platform
8. Data and performance proof
9. Two dark sections pairing an expert-vs-AI argument with the proof behind it
10. Engagement options ("start with one workflow…")
11. Comparison ("Agency or platform? Both.")
12. Final CTA, then a large footer

**Section colour rhythm:** off-white `#F7F9F2` → pale blue `#C0E2FF` → sage `#E6ECD6` → pink `#FFAFED` → deep green `#0A211F` / `#2A4E45`. **Every section change is also a colour change**, which is a large part of why the long page doesn't feel monotonous.

### 1.4 Typography

| Role | Font | Notes |
|---|---|---|
| Display / H1 | **Inter Tight** | 88 px on desktop, uppercase, line-height ≈ 0.87, tight tracking (−2 to −7 px) |
| Body / UI | **Inter** | 16–18 px, line-height 1.5 |
| Accent | **Instrument Serif** | Occasional italic serif words for contrast |

The text scale is a 17-step token scale (`text-xs` 12 px up to `text-13xl` 156 px), with matched line-heights. Headlines use large size jumps, roughly ×1.25–1.33 per step at the top of the scale.

### 1.5 Colour use

- A neutral base: a grey 50–900 ramp, wired through semantic tokens (`--background`, `--foreground`, `--primary`, `--secondary` and so on). The semantic layer makes re-theming whole sections easy.
- Brand: deep green-black plus a **lime** accent, used sparingly for CTAs and highlights.
- Colour is mostly carried by **section backgrounds**, not by the UI elements themselves.

### 1.6 Component patterns

| Component | Pattern |
|---|---|
| Navigation | Sticky with a mega-menu dropdown. A dark pill sits beside an outlined pill (primary and secondary CTA) |
| Hero | Oversized type, short subhead, then a strip of proof cards (case studies) |
| Logo strip | Grey client logos, scrolling continuously (CSS keyframe loop) |
| Cards | Media-first, light radius, with a hover lift and an arrow nudging up and right |
| Testimonials and case studies | Large quote or metric with the brand name and an image; tall coloured sections |
| CTAs | Repeated 3–4 times down the page, always the same verb ("Book a demo") |
| Footer | Multi-column link directory and a large brand presence |

### 1.7 Animation and interaction (from its CSS keyframes and markup)

`fade-in`, `fadeInUp` (scroll reveals), `slide-up-loop` (infinite vertical text and logo loop), `scroll-wiggle` (scroll hint), `move-top-right` and `bottom-left-to-center` (hover arrow swap), `slideDownAppearing` (menu), `pricing-badge-reveal`, `countdownAnimation`, `pulse`, `bounce` and `spin`. There's also height animation on accordions (`grid-template-rows`), autoplaying videos, Astro page transitions (ClientRouter) and the splash loader.

### 1.8 Strengths and weaknesses for Viora

**Worth adopting**
- Bold typographic hierarchy, with the display type doing the "premium" work rather than effects
- A semantic colour-token layer
- Section colour rhythm
- Proof placed right after the hero
- One repeated CTA verb
- The Astro islands architecture (static HTML first)

**Avoid**
- The splash loader, which delays the first view
- 7 videos and ~100 islands
- A cookie banner on first view
- Motion with almost no reduced-motion support
- AI-agency messaging, which is irrelevant to Viora

---

## 2. Secondary reference: Airo draft (`g0xlwrnxzn.preview.c42.airoapp.ai`)

This is an earlier AI-generated draft of **Viora's own site**. It uses the Viora logo and the title "Memories in Prints — Outsourced Creative Production for US Publishers".

### 2.1 How it's built

| Area | Finding |
|---|---|
| Framework | Client-rendered single-page app (SPA). Fetching `/services`, `/industries`, `/about` or `/contact` as HTML returns **no headings**: content only appears after JS runs, which is an **SEO risk** |
| Weight | **51 KB JS, 62 KB total**. The homepage is only about 3,850 px tall |
| Animation | Short transitions only (0.15–0.3 s on colour, opacity and shadow), a fade-in reveal on cards, and **`prefers-reduced-motion` supported** |
| Media | 2 images in total (logo and one other). Service icons are **placeholder squares** |

### 2.2 Layout, type and colour

- **Container:** 1152 px max width; narrower 768, 576 and 448 px measures for text.
- **Sections (6):** navy hero → white "Why choose us" (3 numbered cards) → pale grey services bento (5 cards, wide and narrow) → white industries list (7 numbered rows) → navy CTA with a "What to expect" checklist → navy footer.
- **Type:** Inter only. H1 and H2 are **36 px / 700**, H3 is 18 px / 600, and body text is 18 px at **weight 300** (light).
- **Colour:** navy `#0B1D46` / `#112C69`, near-black `#0A0A0A` text, slate `#4A5A7A` / `#8A94A8` and grey tints. Single-hue and calm.
- **Radius:** 4 px nearly everywhere, with no shadows.

### 2.3 What it does better than Superside

1. **Instantly clear B2B message.** The hero says *what* (pagination, ad production, prepress, design) and *for whom*. Superside's hero is a brand claim.
2. **A "Serving:" audience strip instead of client logos.** This is the right answer for a **white-label** business, which often *can't* show client logos.
3. **Numbered, scannable value cards** (01 / 02 / 03) and a numbered industries list. They suit the editorial and production audience.
4. **A "What to expect" checklist next to the final CTA**, which reduces risk at the moment of decision.
5. **About 10× lighter**, with reduced-motion support, so it's fast by default.
6. **Restraint:** one palette and few effects, which reads as dependable.

### 2.4 Where it falls short

- **Hierarchy is weak.** A 36 px H1 is the same size as H2, so nothing feels premium or confident.
- **Body text at weight 300** is too thin for comfortable reading, especially on Windows.
- **No proof:** no work samples, testimonials, numbers or imagery, plus placeholder icons.
- **Generic look:** Inter on navy with 4 px boxes could belong to any company.
- **SPA rendering** hurts SEO and first paint for the inner pages.
- **The positioning conflicts with the business files.** It says "US publishers" and "US-serving team", but the business is **global** (North America, UK & Ireland, Europe, APAC, Middle East). It also covers only 5 services, while the files list 7 categories and 40+ services.

---

## 3. Side-by-side

| Dimension | Superside | Airo draft | Viora direction |
|---|---|---|---|
| Message clarity | Brand claim | ✅ Explicit what and who | Explicit what and who, from Airo |
| Visual confidence | ✅ Huge display type | Flat 36 px | Large **editorial serif** display |
| Proof | ✅ Logos, case studies | None | Audience strip, anonymised samples, metrics and testimonials as content arrives |
| Section rhythm | ✅ Colour-blocked | Navy, white, grey | Colour-blocked, but from a *print* palette |
| Weight | 663 KB, 512 KB JS | ✅ 62 KB | At most 250 KB first load and 15 KB JS (see 06) |
| Motion | Lots, barely reduced | ✅ Minimal, reduced | Minimal, purposeful, fully reduced |
| SEO rendering | ✅ Static HTML | Client-rendered | Static HTML (Astro) |
| Positioning | n/a | US only ❌ | **Global**, as in the business files |

---

## 4. Combined design direction: "Editorial Precision"

**Idea:** Viora's roots are in newspaper and publication production, so the site should *look like it was laid out by people who paginate for a living*. That means confident editorial type, column grids, hairline rules, folio-style section numbers and paper tones. Premium comes from **typography and layout discipline, not effects**.

| Take from Superside | Take from the Airo draft | Add for Viora |
|---|---|---|
| Oversized display headline with a tight, intentional type scale | Hero that states *what* and *for whom* in one read | **Editorial serif display** (Newsreader), the newspaper heritage made visible |
| Semantic colour tokens; colour-blocked section rhythm | Single, calm core palette (navy) | Deck navy and blue **plus a warm accent from the logo** (plum → coral → gold), used sparingly |
| Proof right after the hero | "Serving:" audience strip, so no client logos are needed | Folio numbering on sections ("01 · Proposition"), like the business deck |
| Repeated single CTA verb | Numbered value cards; "What to expect" next to the CTA | Hairline column rules and a 12-column page grid, like a newspaper page |
| Astro static and islands architecture | Lightness and reduced motion | A strict animation and performance budget (see 06) |
| Hover arrow micro-interaction and sticky header | | **No** splash, autoplay video or cookie banner (analytics without cookies) |

**Tone:** professional, calm and specific. It should be written for a production manager under deadline pressure, not for a marketing audience.

**Signature elements**

1. **The "column rule":** thin vertical and horizontal rules that divide content into newspaper-like columns.
2. **The "folio":** numbered section labels in small caps (`01 — Our proposition`).
3. **The "feather line":** a single 2 px gradient rule (plum → coral → gold, taken from the logo) used at most once per screen, for example under the hero headline.
