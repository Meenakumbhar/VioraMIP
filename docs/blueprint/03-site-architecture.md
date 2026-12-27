# 03 · Site Architecture

> Stage 1 blueprint · Status: **awaiting approval**
>
> Superseded in part by [09](09-roles-admin-backend-plan.md) §3 (2026-12-27): there is no scoping stage and no client acceptance before design starts.

Two surfaces on **one server**, separated by hostname:

| Host | App | Rendering | Audience | Indexed |
|---|---|---|---|---|
| `vioramemoriesinprints.com` | Public marketing site (`apps/site`) | Static HTML generated at build time | Everyone | ✅ Yes |
| `www.vioramemoriesinprints.com` | 301 redirect to the domain without `www` | — | — | — |
| `dashboard.vioramemoriesinprints.com` | Client and team app (`apps/dashboard`) | Single-page app, rendered in the browser | Signed-in clients and Viora staff | ❌ `noindex` |

The old domain in the business files (`memoriesinprints.com`, `info@memoriesinprints.com`) is out of scope for the build. Redirecting it (301) to the new domain is recommended once the site launches (see 08).

---

## 1. Public sitemap

```
/                                   Home
/services                           Services overview (7 categories)
  /services/publication-design      A. Newspaper, editorial & publication design   ← specialism
  /services/creative-design         B. Creative design services
  /services/print-marketing         C. Print, marketing & production design
  /services/digital-design          D. Digital design solutions
  /services/branding-corporate      E. Branding & corporate communications
  /services/specialist-stationery   F. Specialist & personal stationery (memorial, wedding — B2B)
  /services/white-label             G. → permanent redirect to /white-label
/white-label                        White-label design & outsourcing (top-level: core positioning)
/industries                         Industries overview (8 priority industries)
  /industries/[slug]                Phase 2: one page per industry (SEO landing pages)
/how-we-work                        Delivery workflow, remote delivery, engagement models, commercial principles
/about                              Foundation, mission, global delivery, why partner with us
/work                               Phase 2: anonymised samples / case studies (only when content exists)
/contact                            Request a quote (enquiry form) + direct email
/contact/thank-you                  Confirmation (noindex)
/legal/privacy                      Privacy policy
/legal/terms                        Website terms
/legal/cookies                      Cookie statement (no cookie banner needed: see 06)
/404                                Not found
/sitemap-index.xml, /robots.txt     Generated; public routes only
```

**Primary nav:** Services ▾ · White-label · Industries · How we work · About · [Client login] · **[Request a quote]**

**Footer nav:** the Services list · Company (About, How we work, Industries, White-label) · Contact (email, regions) · Legal

Industry slugs for phase 2: `newspaper-publishers`, `magazine-publishers`, `commercial-printers`, `book-specialist-publishers`, `agencies`, `corporate-in-house-teams`, `funeral-directors-memorial`, `brands-organisations`.

---

## 2. Page-by-page section plan

Section order only; wireframes are in **04-layouts.md**. `[navy]`, `[offwhite]` and `[white]` mark the section theme, which drives the colour rhythm.

### Home `/`
1. Header (transparent over the hero)
2. **Hero** `[navy]`: "Your global white-label design & creative production partner" · lead · Request a quote / Explore services · engagement line
3. **Audience strip** `[navy]`: "Serving —" followed by the priority industries
4. **Proposition** `[white]`: "One creative partner. A connected design ecosystem." · 3 pillar cards (Global partner · White-label · Flexible engagement)
5. **Services** `[offwhite]`: bento of the 7 categories (publication design shown wide)
6. **White-label band** `[navy]`: "Your brand in front. Our creative team behind it." · who we support · confidential, flexible, scalable
7. **How we work** `[white]`: the 5-step timeline
8. **Engagement models** `[offwhite]`: Project-based · Monthly support · Overflow & urgent · Dedicated / white-label partnership
9. **Global delivery** `[white]`: regions and the India-based hub
10. **Proof** `[offwhite]`: testimonials and samples (*hidden until content exists*)
11. **FAQ** `[white]`: 5–6 questions (pricing, confidentiality, file formats, printing not included, time zones, revisions)
12. **CTA band** `[navy]`: "More creative capacity. Less operational pressure." plus "What to expect"
13. Footer

### Services overview `/services`
Hero (H1 and lead) · a jump-link row of the 7 categories · one section per category (summary, deliverables list, "Explore →") · engagement models teaser · CTA band.

### Service detail `/services/[slug]` (one template, 6 pages)
Breadcrumb · hero (category, H1, lead, CTA) · "What we design" (the full deliverables list from the business files, grouped) · "Who it's for" (matching industries) · "How it works" (compact 5-step) · formats and handover (print-ready, digital, agreed specs) · related services · FAQ (category-specific) · CTA band.

### White-label `/white-label`
Hero `[navy]` · "How white-label works with Viora" (confidentiality, your brand, your client relationship) · who we support (5 audiences) · what we can produce under your brand · engagement options for partners (overflow, recurring, dedicated) · process and communication (time zones, tools) · FAQ (NDA, file ownership, no Viora branding) · CTA band.

### Industries `/industries`
Hero · 8 industry rows (numbered list: industry, typical needs, relevant services) · decision-makers we work with · CTA band.

### How we work `/how-we-work`
Hero · the 5-step workflow (detailed) · remote delivery (email and cloud folders, video calls, project tools, digital proofing) · engagement models · commercial principles (scope agreed first, transparent quotes, revision allowances, printing not included) · global collaboration and time zones · CTA band.

### About `/about`
Hero · business foundation · mission · proposition pillars · global delivery (regions, hub) · "Why partner with Viora" (6 points) · CTA band.

### Contact `/contact`
Two columns: the **enquiry form** (left, 7/12) and a "What happens next" sidebar (reply time, NDA available, direct email) on the right (5/12). The thank-you page explains the next steps.

---

## 3. Dashboard (client and team app)

### 3.1 Roles

| Role | Who | Sees |
|---|---|---|
| `client` | A user at a client organisation | Their own organisation's jobs, proofs, files and messages |
| `staff` | Viora designer or coordinator | All jobs assigned to them or their queue; uploads proofs and deliverables |
| `admin` | Viora management | Everything, plus clients, team, agreements and settings |

Clients' own customers (white-label end customers) **don't** get accounts, as decided.

### 3.2 Job lifecycle (the core of the dashboard)

It maps directly to the business's 5-step delivery workflow:

```
submitted → scoping → in_design → proof_ready ⇄ changes_requested → approved → (printing) → delivered → closed
                ↘ on_hold (any active stage)            ↘ cancelled (before delivered)
```

| Status | Workflow step | Who acts next |
|---|---|---|
| `submitted` | Discover | Viora staff |
| `scoping` | Scope (quote, deliverables, deadline, revision allowance agreed) | Client (accept the scope) / staff |
| `in_design` | Design | Staff |
| `proof_ready` | Review | Client |
| `changes_requested` | Review (changes, no limit) | Staff |
| `approved` | Review complete; final files uploaded | Staff |
| `printing` *(optional)* | In print; **client downloads unlock here** | Staff (mark delivered) |
| `delivered` | Handover (final files) | Client (download) |

Clients can download files only once a job is `printing`, `delivered` or `closed` (`canClientDownload` in `@viora/contracts`). Before that they can see the file list and review proofs online. Each job takes the **organisation's main service**, set by an admin. Clients don't pick a service when they submit a request; staff can change it on a job.
| `closed` / `cancelled` / `on_hold` | — | — |

### 3.3 Modules and routes

**Shared**

| Route | Module |
|---|---|
| `/login` | Sign in (mock now) |
| `/forgot-password` | Phase B (backend) |
| `/` | Overview, role-aware |
| `/jobs` | Jobs list (client: their organisation's jobs; staff: everyone's, filterable) |
| `/jobs/:jobId` | Job detail, with tabs: Overview · Proofs · Files · Messages · Activity |
| `/jobs/:jobId/proofs/:proofId` | Proof review (view, comment, approve or request changes) |
| `/notifications` | Notification centre |
| `/account` | Profile, password (later), notification preferences |

**Client**

| Route | Module |
|---|---|
| `/requests/new` | Submit a new request (brief, service, specs, deadline, files) |
| `/files` | All delivered files across jobs |
| `/organisation` | Organisation details and colleagues (read-only now) |

**Staff and admin**

| Route | Module |
|---|---|
| `/queue` | Incoming requests (`submitted` and `scoping`) to triage |
| `/board` | Kanban of active jobs by status |
| `/clients` | Client organisations list *(admin)* |
| `/clients/:clientId` | Client detail: contacts, agreement (engagement model, standard turnaround, white-label notes), jobs |
| `/team` | Team members and invites *(admin)* |
| `/settings` | Service catalogue, file limits, email templates *(admin; mostly phase B)* |

Out of scope for now (not in the business files): billing and invoices, time tracking, client end-customer access. Add them when there's a need.

---

## 4. Domain and routing setup

### 4.1 One server, routed by hostname

A **Caddy** web server sits in front of everything (automatic HTTPS; config in 05). It picks the app by the `Host` header:

```
                     ┌──────────────────────── one server ─────────────────────────┐
 vioramemoriesinprints.com ─▶ Caddy ─┬─▶ /srv/site/dist          (static files)      │
                                     └─▶ /api/public/*  → backend :4000 (later)      │
 dashboard.vioramemoriesinprints.com ─▶ Caddy ─┬─▶ /srv/dashboard/dist  (SPA, index.html fallback)
                                               └─▶ /api/*     → backend :4000 (later)│
 www.vioramemoriesinprints.com ─▶ 301 → https://vioramemoriesinprints.com{uri}       │
 any other / unknown host ─▶ 421 / closed                                           │
                     └──────────────────────────────────────────────────────────────┘
```

### 4.2 Isolation rules (the public site never exposes the dashboard)

| Requirement | How it's enforced |
|---|---|
| No dashboard code on the public site | Separate apps with **separate builds and output folders**. `apps/site` can't import from `apps/dashboard` (a workspace lint rule blocks it). Shared code lives only in `packages/tokens` and `packages/contracts` |
| No dashboard links or routes on the public site | **One exception, by decision:** a "Client login" button in the header (and footer) that is a plain link to `https://dashboard.vioramemoriesinprints.com/login`. It ships no dashboard code, data or routes. CI check: the build fails if `apps/site/dist` contains any *other* `dashboard.` URL or any dashboard route name |
| No dashboard data on the public site | The public site only ever calls `POST /api/public/v1/enquiries`. Dashboard APIs are served only on the dashboard host |
| Dashboard not indexed | `X-Robots-Tag: noindex, nofollow` header on every dashboard response, plus `<meta name="robots" content="noindex,nofollow">` in `index.html`. The dashboard isn't listed in the public sitemap or robots.txt, and isn't linked from anywhere public |
| Public sitemap | Generated from public routes only (`@astrojs/sitemap`); `thank-you` and `404` are excluded |

> **Decided: "Client login" button.** The header shows a secondary "Client login" button beside "Request a quote", and the footer repeats it. Both are plain links to the dashboard login URL, with `rel="nofollow"` so search engines don't follow them.

### 4.3 Auth, cookies and sessions (planned now, built with the backend)

- **Session cookie** is set by the dashboard API only, with the `__Host-` prefix:
  `__Host-viora_session=…; Secure; HttpOnly; SameSite=Lax; Path=/`.
  The `__Host-` prefix forbids a `Domain` attribute, so the cookie is **host-only**: the browser sends it only to `dashboard.vioramemoriesinprints.com`, never to the public domain.
- **The public site sets no auth cookies**, and analytics are cookieless, so there's no cookie banner (see 06).
- **CSRF:** the root domain and the dashboard subdomain count as the *same site*, so SameSite alone isn't enough. Requests that change data also need a CSRF token (double-submit or synchroniser), and the API checks the `Origin` header against an allow-list.
- **No cross-origin API calls:** the dashboard calls `/api` on its own host, and the public form calls `/api/public` on its own host, so no CORS is needed. That's a smaller attack surface.
- **Security headers per host:** a strict CSP (public: `script-src 'self'`; dashboard: `'self'` plus the storage host for uploads), `frame-ancestors 'none'`, HSTS (with `includeSubDomains` once both hosts are on HTTPS), `Referrer-Policy: strict-origin-when-cross-origin` and `Permissions-Policy`.
- **For now:** the dashboard uses a **mock login** with fixture users (`client` / `staff` / `admin`), handled by the mock API (see 05). No real credentials exist yet.

### 4.4 Local development hostnames

`*.localhost` resolves to your own machine in modern browsers with no hosts-file edits:
- `http://site.localhost:8080` serves the public site
- `http://dashboard.localhost:8080` serves the dashboard

A local Caddyfile mirrors production routing, so hostname bugs show up before deployment.
