# 06 · Performance Plan

> Stage 1 blueprint · Status: **awaiting approval**

**Goal:** the public site should *feel* as premium as Superside while loading like the Airo draft. Premium comes from typography, layout and restraint (see 01 and 02), **not** from motion.

---

## 1. Animation decisions (Superside pattern → Viora)

Superside's patterns were taken from its CSS keyframes, transitions and markup (see 01 §1.7).

| # | Superside pattern | Decision | Viora version | Reason |
|---|---|---|---|---|
| 1 | Splash loader before content | ❌ **Drop** | — | Pure delay: it pushes LCP back and adds nothing for a B2B buyer |
| 2 | Hero headline and cards animating in | ❌ **Drop** | Hero is static | LCP is measured when the largest element *finishes* rendering, so fading the hero in directly worsens LCP |
| 3 | Autoplaying background and case-study videos (7) | ❌ **Drop** | Static AVIF images; optional click-to-play later | Video is the heaviest asset on the page; autoplay burns data and CPU on mobile |
| 4 | Infinite logo and text loop (`slide-up-loop`) | ⚠️ **Simplify** | Audience strip: CSS `translateX` marquee on desktop only, paused on hover and off-screen; static wrapped chips on mobile and under reduced motion | Keeps the sense of breadth, and is compositor-only (transform). No client logos (white-label) |
| 5 | Scroll reveal (`fadeInUp`) | ⚠️ **Simplify** | Below the fold only: `opacity 0→1` plus `translateY(16px→0)`, 400 ms, once per element, triggered by a <1 KB observer script. Content stays visible if JS fails | A light sense of polish with no layout cost; never applied to LCP or above-the-fold content |
| 6 | Hover arrow swap (`move-top-right`, `bottom-left-to-center`) | ✅ **Keep** | Arrow nudges 3 px on hover and focus (transform) | Cheap, communicates "this is clickable" |
| 7 | Card hover lift | ✅ **Keep** (adapted) | `translateY(-2px)`; the shadow fades in via a pseudo-element's **opacity** (not by animating `box-shadow`) | Animating `box-shadow` repaints on every frame; opacity doesn't |
| 8 | Mega-menu slide-down (`slideDownAppearing`) | ⚠️ **Simplify** | Services panel: `opacity` plus `translateY(-4px→0)`, 160 ms; no imagery in the menu | Snappy, and keeps images out of the header |
| 9 | Sticky header changing on scroll | ✅ **Keep** | CSS `position: sticky`; background swap via a scroll sentinel (no scroll listeners) | Orientation on long pages at zero cost |
| 10 | Accordion height animation (`grid-template-rows`) | ⚠️ **Simplify** | Native `<details>`, opening instantly; the chevron rotates (transform) | Animating height forces a layout recalculation on every frame and breaks the transform/opacity rule |
| 11 | Page transitions (Astro ClientRouter) | ⚠️ **Simplify** | Native cross-document View Transitions (`@view-transition { navigation: auto; }`), a 200 ms cross-fade, CSS only | Zero JS. Unsupported browsers just navigate normally |
| 12 | Process step reveal | ✅ **Keep** | Timeline connecting rule draws via `scaleX(0→1)`, 600 ms, once in view | Reinforces the 5-step story; transform only |
| 13 | Testimonial and case carousels | ⚠️ **Simplify** | CSS scroll-snap row; no autoplay, no JS | Accessible, user-controlled, no library |
| 14 | Scroll hint wiggle (`scroll-wiggle`) | ❌ **Drop** | — | A gimmick that draws attention away from content |
| 15 | Countdown, pricing badge, `pulse`, `bounce` | ❌ **Drop** | — | Not relevant (no public pricing) and they distract; infinite loops cost CPU |
| 16 | Parallax and scroll-linked effects | ❌ **Drop** | — | Jank risk, motion-sickness risk, no business value |
| 17 | Button and link colour transitions | ✅ **Keep** | 120–160 ms colour transitions on hover | Colour changes on small elements are cheap repaints; the transform/opacity rule applies to *movement and reveals* |

**Dashboard motion:** toasts, dialogs and drawers use 160–240 ms opacity and transform transitions. Board drag uses transforms. Loading uses skeletons with a static shimmer replacement under reduced motion.

---

**Update (after build review): the client asked for more visible, Superside-style motion.** Changes, still using transform and opacity only, with Lighthouse re-run and passing:
- **Row 2:** the hero now has a CSS-only entrance. The headline and the visual rise 28 px **without fading**, so the LCP element paints in the first frame. The label, lead text and buttons fade and rise in sequence (60–380 ms delays), and the accent bar draws in.
- **Row 4:** the industries marquee is built: desktop only, pausing on hover and when off-screen, static under reduced motion.
- **Row 5:** reveals are stronger (32 px, 650 ms), and the items in each block come in one after another (90 ms apart).
- **Row 12:** the timeline rule now draws in.

The duration limit for reveals is raised from 400 ms to 650 ms (`--duration-reveal`). Reduced motion still turns all of this off.

## 2. Animation budget

| Rule | Limit |
|---|---|
| Properties | **`transform` and `opacity` only** for anything that moves, appears or disappears. Colour transitions are allowed on hover and focus only |
| JS animation libraries | **None.** Re-evaluate only if a specific, approved interaction can't be done in CSS; the case must name the KB cost |
| Animation JS on public pages | ≤ **1 KB** gzip (the shared visibility observer) |
| Duration | ≤ 400 ms for reveals, ≤ 240 ms for UI, ≤ 160 ms for micro-interactions; one 600 ms exception (timeline rule) |
| Concurrency | At most 1 continuous animation on screen (the desktop marquee), and it pauses when off-screen |
| Above the fold | **No load animations** for the hero or header |
| `will-change` | Not set globally; applied only during an active transition |
| Reduced motion | `@media (prefers-reduced-motion: reduce)`: all transitions and animations become instant, the marquee becomes static, reveals show immediately, view transitions are off |
| Lazy work | The reveal observer and marquee start only after the page is idle (`requestIdleCallback` with a fallback) |

Implemented as a shared `motion.css` in `@viora/tokens`, so both apps follow it automatically:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

---

## 3. Performance targets

Measured at the **75th percentile on mobile** (a mid-range Android on 4G), which is how Google assesses Core Web Vitals.

| Metric | Required | Viora target |
|---|---|---|
| **LCP** (Largest Contentful Paint) | < 2.5 s | **≤ 1.8 s** |
| **CLS** (Cumulative Layout Shift) | < 0.1 | **≤ 0.05** |
| **INP** (Interaction to Next Paint) | < 200 ms | **≤ 100 ms** |
| TTFB (time to first byte) | — | ≤ 0.4 s (static files + compression + long-lived caching for hashed assets) |
| Lighthouse (mobile) | — | Performance ≥ 95, Accessibility 100, SEO 100, Best Practices 100 |

### 3.1 Weight budgets (public pages, first load, compressed)

| Resource | Budget | For comparison |
|---|---|---|
| HTML | ≤ 30 KB | |
| CSS (all) | ≤ 25 KB | Superside: 591 KB uncompressed |
| Fonts | ≤ 60 KB (1 Open Sans variable woff2, Latin subset) | |
| JavaScript | ≤ **15 KB** | Superside: 512 KB; Airo draft: 51 KB |
| Images above the fold | ≤ 60 KB (the hero visual is SVG) | |
| **Total first load** | ≤ **250 KB** | Superside: 663 KB; Airo draft: 62 KB |
| Requests | ≤ 20 | Superside: 131 |
| Third-party scripts | **0** at launch; at most 1 cookieless analytics script (≤ 2 KB) | Superside: GTM, Segment, HubSpot, Datadog |

**Dashboard budgets** (a logged-in app, so first load matters less):
- Initial JS ≤ 200 KB gzip, with every route code-split.
- Route change ≤ 100 ms with cached data.
- INP ≤ 200 ms.

---

## 4. How the design meets each target

### LCP ≤ 1.8 s
- **The LCP element is the hero headline text.** It's static HTML in the initial response and needs no image, script or animation before it can paint.
- The Open Sans woff2 file is **preloaded**, and `font-display: swap` means the headline paints immediately in the fallback font.
- No render-blocking JS. CSS is small enough to inline critical styles (Astro `inlineStylesheets: 'auto'`).
- The hero visual is a lightweight inline SVG. If a raster image is ever used there instead, it gets `fetchpriority="high"`, is never lazy-loaded, and is AVIF with explicit width and height.
- Static files are served from Caddy with zstd/gzip compression and immutable caching for hashed assets. Optionally, a CDN can be placed in front later.
- No splash loader, consent banner or client-side rendering in the way.

### CLS ≤ 0.05
- Every image and SVG has `width`/`height` (`astro:assets` enforces this).
- Font fallbacks use `size-adjust`, `ascent-override` and `descent-override` matched to Open Sans, so the swap doesn't reflow text.
- The header has a fixed height and the sticky behaviour doesn't change it.
- **No cookie banner:** analytics are cookieless and there are no non-essential cookies, so nothing pops in.
- The marquee and reveals use transform and opacity only. Hidden-before-reveal elements still occupy their space.
- Proof and testimonial sections are built at compile time, never injected after load.

### INP ≤ 100 ms
- ≤ 15 KB of JS on public pages, with no framework runtime and no third-party tags, so there are no long tasks to block input.
- Menus use native elements (`<details>`, `<dialog>`, the `popover` attribute) where possible.
- Enquiry form validation is synchronous and light; submission shows an immediate pending state.
- Dashboard: per-route code splitting, TanStack Query caching, long lists virtualised over 200 rows, and the proof viewer renders pages lazily.

---

## 5. Loading strategy

| Asset | Strategy |
|---|---|
| HTML | Pre-rendered at build time, served static, `Cache-Control: no-cache` (always revalidated) |
| CSS | Critical CSS inlined, the rest in one hashed file, cached immutably for a year |
| Fonts | 1 preloaded Open Sans variable woff2 (Latin subset) covering 400, 600 and 700 |
| JS (public) | Module scripts with `defer`; the reveal and marquee scripts load after idle; the form script loads only on `/contact` |
| Images | AVIF with a WebP fallback, responsive `srcset`/`sizes`, `loading="lazy"` and `decoding="async"` **below the fold only** |
| Below-the-fold sections | `content-visibility: auto` with `contain-intrinsic-size` on long pages (skips off-screen rendering) |
| Icons | Inline SVG sprite |
| Prefetch | Hover/viewport prefetch for internal links (built into Astro), limited to same-origin |
| Analytics | Cookieless, loaded after the `load` event; the Web Vitals measurement (≤ 2 KB) is reported to it |
| Dashboard | SPA shell plus code-split routes; the MSW worker exists **only** in mock builds |

---

## 6. Guardrails (so performance doesn't erode)

1. **Lighthouse CI** runs on every pull request against Home, Services, Service detail and Contact, with `budgets.json` matching §3.1. Going over budget **fails the build**.
2. **Bundle isolation check:** CI fails if the public build contains `dashboard.`, React, Radix or MSW.
3. **Real-user monitoring** after launch: Web Vitals reported through analytics; review monthly against the targets.
4. **New-dependency rule:** any new public-site dependency needs a written reason and its KB cost in the pull request.
