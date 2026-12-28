# 05 · Tech Stack

> Stage 1 blueprint, kept for history. The mock API and demo sign-in described here were removed on 2026-12-28; see 09.

## 1. Decision summary

| Concern | Choice | Why |
|---|---|---|
| Language | **TypeScript** (strict) everywhere | One language for both apps, shared contracts and, later, the backend |
| Repo | **pnpm workspaces** monorepo | Two apps plus shared packages, with hard boundaries between them |
| Public site | **Astro** (static output) | Ships HTML and CSS with **zero JS by default**; adds JS only per "island". The same architecture as Superside, but we use far fewer islands. Best-in-class for LCP, SEO and Core Web Vitals |
| Public interactivity | Plain TypeScript `<script>` in Astro components | The nav toggle, enquiry form and reveal observer are each tiny, so no UI framework runtime ships to the public site |
| Dashboard | **React + Vite** single-page app | The dashboard is highly interactive (forms, proof viewer, board), sits behind login and needs no SEO, so a client-side app is the right fit. Vite gives fast builds and code-splitting per route |
| Dashboard routing | **TanStack Router** | Type-safe routes and search params, code-split per route, and route-level data loading |
| Server state | **TanStack Query** | Caching, retries, loading and error states. The UI depends on query hooks, never on where the data comes from, which makes swapping mock for real data a non-event |
| Forms and validation | **React Hook Form + Zod** (dashboard); Zod in a small validator (site) | The **same Zod schemas** validate forms, mocks and, later, the backend |
| Accessible primitives | **Radix UI** (dashboard only) | Dialogs, menus, tabs and popovers that are accessible out of the box, unstyled so they take our tokens |
| Styling | **Tailwind CSS v4** with our tokens as CSS variables | Works the same in Astro and Vite. Tokens defined once in `packages/tokens` drive both apps. Unused CSS is purged automatically |
| Mock API | **Mock Service Worker (MSW)** | Intercepts real `fetch()` calls at the network layer, so the app's API code is the **production code** from day one. Turning mocks off is a single environment flag |
| Public content | **Astro content collections** (Markdown/YAML in the repo) | Services, industries and FAQs are type-checked content. No CMS until there's a clear need (Sanity or similar can be added later without changing the pages) |
| Images | `astro:assets` | Generates AVIF/WebP and responsive `srcset`, and enforces width and height (no CLS) |
| Fonts | Self-hosted Open Sans variable woff2 | No third-party font requests; one preloaded file; metric-matched fallback |
| Web server | **Caddy** | Automatic HTTPS, hostname routing in about 30 lines of config, static file serving, and a reverse proxy to the future backend |
| Testing | **Vitest** (unit), **Playwright** (end-to-end and accessibility via axe), **Lighthouse CI** (performance budgets) | Catches regressions in logic, accessibility and speed in CI |
| Lint and format | ESLint (with import-boundary rules) and Prettier | Enforces "site never imports dashboard" mechanically |

**Not chosen, and why**
- **Next.js for both surfaces:** it's possible, but its JS runtime ships on every public page, and keeping the two bundles separate takes more care. Astro plus a separate Vite SPA gives physically separate builds.
- **GSAP or Framer Motion:** not needed. Every animation in the budget is achievable with CSS (see 06).
- **A CMS now:** YAGNI. The content is small and changes rarely, so the repo is the CMS until editing frequency justifies one.

**Backend later:** the contracts are framework-agnostic (REST, JSON and Zod). The natural fit is a Node/TypeScript API, for example Hono or Fastify, reusing `packages/contracts`, but the frontend doesn't depend on that choice.

---

## 2. Folder structure

```
vioramip/
├─ apps/
│  ├─ site/                         # PUBLIC — vioramemoriesinprints.com
│  │  ├─ astro.config.mjs           # output: 'static', sitemap integration, site URL
│  │  ├─ public/                    # robots.txt, favicons, og-default.png, fonts/
│  │  └─ src/
│  │     ├─ content/                # content collections (typed)
│  │     │  ├─ services/*.md        # 7 categories + deliverables
│  │     │  ├─ industries/*.md
│  │     │  └─ faqs/*.yaml
│  │     ├─ components/             # Header, Footer, Hero, ServiceCard, Timeline, …
│  │     ├─ layouts/BaseLayout.astro# <head>, SEO meta, fonts preload, header/footer
│  │     ├─ pages/                  # file-based routes (see 03 sitemap)
│  │     ├─ scripts/                # nav.ts, reveal.ts, enquiry-form.ts (tiny)
│  │     ├─ services/enquiry.ts     # ← the ONLY data call on the public site
│  │     └─ styles/global.css       # imports @viora/tokens, Tailwind
│  │
│  └─ dashboard/                    # APP — dashboard.vioramemoriesinprints.com
│     ├─ index.html                 # <meta name="robots" content="noindex,nofollow">
│     ├─ vite.config.ts
│     └─ src/
│        ├─ main.tsx                # starts MSW when VITE_API_MOCKING=true, then renders
│        ├─ routes/                 # TanStack Router file routes (see 03 §3.3)
│        ├─ features/               # by domain: jobs/, proofs/, requests/, clients/, team/, auth/
│        │  └─ jobs/
│        │     ├─ api.ts            # jobsApi.list(), .get(), .update()  (service layer)
│        │     ├─ queries.ts        # useJobs(), useJob() — TanStack Query hooks
│        │     └─ components/       # JobTable, JobStatusBadge, JobTimeline …
│        ├─ components/ui/          # Button, Field, Table, Dialog (Radix), Toast …
│        ├─ lib/
│        │  ├─ http.ts              # fetch wrapper: base URL, JSON, errors, CSRF header
│        │  └─ auth.tsx             # session context, role guard
│        └─ mocks/
│           ├─ browser.ts           # MSW worker setup
│           ├─ handlers/*.ts        # one file per resource, mirrors 07 contracts
│           ├─ db.ts                # in-memory store (seeded, resettable, persisted to sessionStorage)
│           └─ fixtures/*.ts        # users, clients, jobs, proofs (+ placeholder proof images)
│
├─ packages/
│  ├─ tokens/                       # @viora/tokens — tokens.css (+ tokens.json); used by BOTH apps
│  └─ contracts/                    # @viora/contracts — Zod schemas + inferred TS types (07)
│                                   #   used by dashboard, site (enquiry), mocks, later backend
├─ docs/blueprint/                  # these 01–08 files move here at Stage 2 start
├─ .github/workflows/ci.yml         # lint, typecheck, test, build, isolation check, Lighthouse CI
├─ pnpm-workspace.yaml
└─ package.json
```

**Dependency rules** (enforced by ESLint and CI):
- `apps/site` may depend only on `@viora/tokens` and `@viora/contracts` (the enquiry schema). Never on `apps/dashboard`, React, Radix or MSW.
- `apps/dashboard` may depend on both packages, and never on `apps/site`.
- `packages/*` never depend on `apps/*`.

---

## 3. Mock-data approach

```
 UI component ─▶ TanStack Query hook ─▶ feature api.ts ─▶ lib/http.ts ─▶ fetch('/api/v1/jobs')
                                                                          │
                          VITE_API_MOCKING=true ──▶ MSW handler ─▶ mocks/db.ts (fixtures)
                          VITE_API_MOCKING=false ─▶ Caddy ─▶ real backend :4000
```

1. **Contracts first:** every endpoint in 07 gets a Zod schema in `@viora/contracts` (request and response).
2. **Handlers mirror contracts:** MSW handlers return data validated against the *same* schemas, so mocks can't drift from the contract.
3. **Realistic behaviour:**
   - The in-memory DB supports create, update and status transitions (submit request → appears in staff queue → upload proof → client approves).
   - Optional artificial latency (200–600 ms) and an error toggle exercise loading and error states.
   - State persists in `sessionStorage`, with a "Reset demo data" item in the dev menu.
4. **Mock login:** `POST /api/v1/auth/login` is handled by MSW against fixture users (`client`, `staff` and `admin` personas at `@example.test` addresses, defined in `mocks/fixtures/users.ts`). The role determines the navigation and route guards. No real credentials anywhere.
5. **Public enquiry form:** in dev and preview, `services/enquiry.ts` resolves locally (it logs and returns `202`). In production before the backend exists, it falls back to a plain `mailto:` with the form summary so leads aren't lost. *(Confirm in 08 whether the site may go live before the backend.)*
6. **Dev-only runtime checks:** responses are parsed with Zod in development, so a mismatched real backend shows an error immediately.

---

## 4. How the backend connects later

| Step | Change | UI rewrite? |
|---|---|---|
| 1 | Backend implements the endpoints in 07, importing `@viora/contracts` for validation | — |
| 2 | Caddy: uncomment the `/api/*` and `/api/public/*` reverse-proxy blocks to `localhost:4000` | No |
| 3 | Dashboard: build with `VITE_API_MOCKING=false`; MSW isn't even included in the production bundle | No |
| 4 | Auth: replace the mock login handler with the real session endpoints; `lib/auth.tsx` already reads `GET /auth/session` | No |
| 5 | Uploads: the dropzone already uses the two-step contract (request an upload URL, then PUT the file) | No |
| 6 | Public form: `services/enquiry.ts` already POSTs to `/api/public/v1/enquiries`; drop the mailto fallback | No |

---

## 5. Caddy configuration (draft)

> Not used: both apps are on Vercel, and each `vercel.json` sets these headers. The `infra/` files were removed on 2026-12-27. This draft is only for a self-hosted server.

```caddyfile
# infra/Caddyfile — production (draft, not deployed yet)

www.vioramemoriesinprints.com {
	redir https://vioramemoriesinprints.com{uri} permanent
}

vioramemoriesinprints.com {
	encode zstd gzip
	header {
		Strict-Transport-Security "max-age=31536000"
		Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
		Referrer-Policy "strict-origin-when-cross-origin"
		X-Content-Type-Options "nosniff"
		Permissions-Policy "camera=(), microphone=(), geolocation=()"
	}
	# handle /api/public/* { reverse_proxy localhost:4000 }   # ← enable with backend
	root * /srv/site/dist
	@assets path /_astro/* /fonts/*
	header @assets Cache-Control "public, max-age=31536000, immutable"
	file_server
	handle_errors { rewrite * /404.html; file_server }
}

dashboard.vioramemoriesinprints.com {
	encode zstd gzip
	header {
		X-Robots-Tag "noindex, nofollow"
		Strict-Transport-Security "max-age=31536000"
		Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'"
		Referrer-Policy "same-origin"
		X-Content-Type-Options "nosniff"
	}
	# handle /api/* { reverse_proxy localhost:4000 }          # ← enable with backend
	root * /srv/dashboard/dist
	@assets path /assets/*
	header @assets Cache-Control "public, max-age=31536000, immutable"
	try_files {path} /index.html
	file_server
}
```
- Add `includeSubDomains; preload` to HSTS only after both hosts are confirmed on HTTPS.
- When file storage is chosen, add its host to the dashboard's `connect-src` and `img-src`.
- Astro inlines very small scripts by default, which `script-src 'self'` would block. Either turn script inlining off in the Astro build, or use Astro's CSP hash support. Whichever is chosen in Phase 0, verify it in the CI build.
