# Viora Memories in Prints — Website

Two surfaces on one server, separated by hostname:

| App | Host | Stack | Indexed |
|---|---|---|---|
| `apps/site` | vioramemoriesinprints.com | Astro (static, zero JS by default) | yes |
| `apps/dashboard` | dashboard.vioramemoriesinprints.com | React + Vite (mock data for now) | **no** |

Shared code lives in `packages/` (`tokens` = design system CSS, `contracts` = zod schemas). The public site never imports dashboard code; lint and `pnpm check:isolation` enforce it. Full plan: [docs/blueprint](docs/blueprint).

## Develop

Requires Node ≥ 24.22 and pnpm 12.

```sh
pnpm install
pnpm dev:site          # http://localhost:4321  (gallery: /dev/gallery)
pnpm dev:dashboard     # http://localhost:5173  (gallery: /dev/gallery)
```

**Dashboard demo:** runs on fictional demo data in the browser (no backend). Sign in with a demo persona on the login page; open a second browser tab as another persona to see both sides (data is shared between tabs, sign-in is per tab). "Reset demo data" in the sidebar restores the starting state. When the backend exists, build with `VITE_API_MOCKING=false` and the app calls `/api/v1` instead.

**Public quote form:** with no `PUBLIC_ENQUIRY_ENDPOINT`, a production build opens the visitor's email app with the enquiry filled in; in dev it just simulates success.

Optional, to mirror production host routing: `caddy run --config infra/Caddyfile.dev`, then open http://site.localhost:8080 and http://dashboard.localhost:8080.

## Verify (same as CI)

```sh
pnpm run ci    # lint → typecheck → test → build → check:isolation
pnpm lhci       # Lighthouse budgets on key public pages (after a build)
pnpm test:a11y  # axe WCAG 2.2 AA scan of every public page and dashboard screen (after a build; uses installed Chrome)
```

CI also runs Lighthouse with the budgets in `lighthouserc.json`.

## Layout

```
apps/site        public marketing site
apps/dashboard   client + studio portal
packages/tokens  colours, type, spacing, motion (Tailwind v4 @theme)
packages/contracts  shared zod schemas (enquiry form, enums)
infra/           Caddyfile (production) and Caddyfile.dev
scripts/         build-output checks
docs/blueprint   Stage 1 deliverables · docs/mockups  page mockups
```

## Deploying on Vercel

Two Vercel projects from this one repo, one per app (Vercel's model is one project per app):

| Project | Root Directory | Domain |
|---|---|---|
| site | `apps/site` | `vioramemoriesinprints.com` (add `www` and set it to redirect to the apex) |
| dashboard | `apps/dashboard` | `dashboard.vioramemoriesinprints.com` |

Each app's `vercel.json` sets the build and the security headers, and replaces `infra/Caddyfile`:
- the site serves pages without `.html` (`cleanUrls`);
- the dashboard sends every route to `index.html` so deep links work, and adds `noindex`.

Keep "Include files outside the root directory" on (the default), so the shared `packages/*` are available. The Caddyfile is only for a self-hosted server.
