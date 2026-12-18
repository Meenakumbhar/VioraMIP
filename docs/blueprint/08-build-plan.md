# 08 · Build Plan (frontend)

> Stage 1 blueprint · Status: **awaiting approval**. Nothing below starts until you approve Stage 1.

**Approach:**
- Build the foundation once, prove the design on the **Home page**, then roll it out to the rest of the public site.
- After that, build the dashboard on the mock API in the order of the job lifecycle.
- Each phase ends with a demo you can click through and a short checklist.

---

## Phase 0 · Project setup (first)
- pnpm monorepo: `apps/site` (Astro), `apps/dashboard` (Vite + React), `packages/tokens`, `packages/contracts`; move the 01–08 files into `docs/blueprint/`.
- TypeScript strict, ESLint with the **import-boundary rules**, Prettier.
- `infra/Caddyfile.dev`, so `site.localhost` and `dashboard.localhost` route by hostname locally, plus the draft production Caddyfile.
- CI: lint → typecheck → unit tests → build both apps → **isolation check** (public build contains no `dashboard.`, React, Radix or MSW) → Lighthouse CI with budgets.

**Done when:** both apps build, the two hostnames serve the right app locally, and CI is green.

## Phase 1 · Design system foundation
- `@viora/tokens`: colours (semantic and section themes), type scale, spacing, radii, shadows, `motion.css` with reduced-motion handling.
- Self-hosted Open Sans (400/600/700) with a metric-matched fallback; Title Case helper for headings.
- Base components for the site (Astro) and dashboard (React): Button, Link, Icon sprite, Badge/Chip, Field set, Container, Section (with `data-theme`), Folio label, Service image block.
- A **dev-only component gallery** on each app (excluded from production builds) showing every component, state and section theme.

**Review point:** you approve the look of the type, colours and components in the gallery.

## Phase 2 · Public site core
1. BaseLayout: SEO meta, Open Graph, schema.org `Organization`, skip link, header (with the services dropdown and mobile menu) and footer.
2. **Home page**, all 12 sections (the proof section is hidden until content exists).
3. Content collections for services, industries and FAQs, filled from the business files.
4. `/services` and the **service-detail template**, then all 6 category pages generated from content.
5. `/contact` with the enquiry form, using the `@viora/contracts` schema and the mock/mailto service layer, plus the thank-you page.

**Review point:** Home on a real phone and desktop, with a Lighthouse report against the 06 targets.

## Phase 3 · Public site complete
- `/white-label`, `/how-we-work`, `/about`, `/industries`, legal pages, 404.
- Sitemap, `robots.txt`, canonical URLs, Open Graph image, breadcrumbs, schema.org `Service` and `FAQPage`.
- Reveal observer, desktop marquee, view transitions (all within the 06 budget).
- Accessibility pass (axe in Playwright, plus a manual keyboard and screen-reader check) and cross-browser check (Chrome, Safari, Firefox, Edge; iOS and Android).

**Done when:** every public route meets the 06 targets in CI, and the public site is ready to deploy on its own.

## Phase 4 · Dashboard foundation
- App shell (sidebar, top bar, mobile navigation), TanStack Router routes from 03, role guards.
- `lib/http.ts`, MSW setup, in-memory DB with fixtures (2 client organisations, 3 users per role, about 15 jobs across all statuses, sample proof images).
- Mock login, the dev role switcher and "Reset demo data".

## Phase 5 · Dashboard: client flows
D2 Overview (client) → D3 New request → D4 Jobs list → D5 Job detail (all tabs) → **D6 Proof review** (pins, comments, approve or request changes, revision limit) → D9 Files, Notifications, Account.

**Review point:** a full client journey on mock data: submit → see it scoped → review proof v1 → request changes → approve v2 → download the files.

## Phase 6 · Dashboard: staff and admin flows
D2 Overview (staff) → Queue → D7 Board (drag plus keyboard alternative) → job management in D5 (scope, assign, upload proof, deliver) → D8 Clients and agreements → Team.

**Review point:** the same journey from the Viora side, with both roles open side by side.

## Phase 7 · Hardening and handover to the backend phase
- Accessibility and performance re-check, empty, error and loading states everywhere, error boundaries.
- Contract review: every MSW handler matches `@viora/contracts`, and the open items in 07 §6 are listed for the backend.
- Deployment rehearsal on a staging server with the production Caddyfile (static files only; API proxy blocks still commented out).

---

## What to do first

1. **Approve this blueprint** (or request changes).
2. Provide the **content dependencies** below. Phases 0–1 don't need them, so work can start straight away.
3. I start Phase 0, then Phase 1, and stop for your review of the component gallery before building pages.

## Content and decision dependencies

| # | Item | Needed by | Notes |
|---|---|---|---|
| 1 | **Logo source file** (SVG, or AI/EPS/PDF), light and dark versions | Phase 1 | Only a raster logo was found (in the Airo draft). The feather gradient colours were sampled from it |
| 2 | ✅ Decided: a **"Client login" button** in the header and footer, linking to the dashboard login | — | See 03 §4.2 |
| 3 | ✅ Decided: **reply within 24 hours; NDA available**. Terms and conditions to be supplied | Phase 3 (T&Cs) | Used in the CTA "What to expect" list and FAQ |
| 4 | Public contact email on the new domain (e.g. `hello@vioramemoriesinprints.com`), and whether to show a phone number or address | Phase 2 | The files only give `info@memoriesinprints.com` |
| 5 | ✅ Decided: **frontend only for now**, so it can be shown to investors. The public site can go live with the enquiry form's email fallback, and the dashboard runs as a **demo on mock data**. The backend comes later; you'll provide the database URL then | Phase 3 / 7 | See 05 §3. The demo dashboard shows a "Demo data" label so it's never mistaken for live client data |
| 6 | Work samples (anonymised, with permission) and testimonials | Phase 3 (optional) | The proof section and `/work` stay hidden until these exist |
| 7 | Legal texts (privacy, terms) | Phase 3 | The company's own, or a lawyer-reviewed template |
| 8 | Old domain `memoriesinprints.com`: redirect it to the new domain? | Launch | Recommended 301 to preserve any search ranking |
| 9 | Analytics choice (a cookieless tool such as Plausible or Fathom) | Phase 3 | Avoids a cookie banner |
