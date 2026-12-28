# Viora Memories in Prints — Website

Two apps, each on its own hostname:

| App | Host | Stack | Indexed |
|---|---|---|---|
| `apps/site` | vioramemoriesinprints.com | Astro (static, zero JS by default) | yes |
| `apps/dashboard` | dashboard.vioramemoriesinprints.com | React + Vite (mock data for now) | **no** |

`apps/api` is the backend for the dashboard (Hono, hosted on Render). It handles **Sign in with Google**, clients, team, jobs, messages, reports and the activity log in the Neon database. Files go straight from the browser to a private Cloudflare R2 bucket. `apps/previews` turns each proof into page pictures. It runs in a container on Google Cloud Run, holds no keys, and gets links to one file at a time.

`packages/studio` holds the studio's rules: who may see and do what, how a job moves, what is logged. The API runs them on real data and the demo runs the same ones in the browser. All jobs are kept in the API's memory between changes, so after editing the database by hand, run `update studio set rev = rev + 1`.

Shared code lives in `packages/` (`tokens` = design system CSS, `contracts` = zod schemas). The public site never imports dashboard code; lint and `pnpm check:isolation` enforce it. Full plan: [docs/blueprint](docs/blueprint).

## Develop

Requires Node ≥ 24.22 and pnpm 12.

```sh
pnpm install
pnpm dev:site          # http://localhost:4321
pnpm dev:dashboard     # http://localhost:5173
pnpm dev:api           # http://localhost:8787, needed for Sign in with Google (needs .env)
pnpm --filter @viora/api migrate         # creates missing tables in Neon, never deletes
pnpm --filter @viora/api check:services  # checks the keys in .env
```

**Dashboard demo:** the sample accounts on the login page run on fictional data in the browser (no backend). Anyone who signs in with Google sees only real data. Sign in with a demo persona on the login page; open a second browser tab as another persona to see both sides (data is shared between tabs, sign-in is per tab). "Reset demo data" in the sidebar restores the starting state. Build with `VITE_API_MOCKING=false` to leave the sample accounts out.

**Public quote form:** posts to `/api/public/v1/enquiries` on the site's own address. The API emails it to `STUDIO_ENQUIRIES_EMAIL` and stores nothing. In dev, run `pnpm dev:api` too: a test inquiry sends a real email. If sending fails, the visitor is offered an email with their answers filled in.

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
apps/api         backend API
packages/tokens  colours, type, spacing, motion (Tailwind v4 @theme)
packages/contracts  shared zod schemas (enquiry form, enums)
scripts/         build-output checks
docs/blueprint   Stage 1 deliverables
```

## Deploying on Vercel

Two Vercel projects from this one repo, one per app (Vercel's model is one project per app):

| Project | Root Directory | Domain |
|---|---|---|
| site | `apps/site` | `vioramemoriesinprints.com` (add `www` and set it to redirect to the apex) |
| dashboard | `apps/dashboard` | `dashboard.vioramemoriesinprints.com` |

Each app's `vercel.json` sets the build and the security headers:
- the site serves pages without `.html` (`cleanUrls`);
- the dashboard sends every route to `index.html` so deep links work, and adds `noindex`.

Both forward API calls to Render, so the browser only ever talks to one address: the site forwards `/api/public/*`, the dashboard all of `/api/*`. If the Render address changes, update both `vercel.json` files.

Keep "Include files outside the root directory" on (the default), so the shared `packages/*` are available.

## Deploying the API on Render

Web Service, Node, region Ohio (same as the Neon database), root directory blank.

| Setting | Value |
|---|---|
| Build Command | `pnpm install --frozen-lockfile --filter @viora/api...` |
| Start Command | `pnpm --filter @viora/api start` |
| Health Check Path | `/api/v1/health` |
| Environment | `NODE_VERSION` = `24.22.3`, plus `DATABASE_URL`, `APP_URL` (the dashboard's address), `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `OWNER_EMAILS`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (the standard one, not read-only), `STUDIO_ENQUIRIES_EMAIL`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`. Without the R2 ones everything works except files. The bucket's CORS policy must allow `PUT` from the dashboard's address. `PREVIEW_URL` and `PREVIEW_SECRET` connect the picture maker; without them proofs can only be downloaded |

`OWNER_EMAILS` is a comma-separated list. Those people become owners when they first sign in with Google; everyone else is refused unless they were invited. For someone signed in with Google everything is real (Neon), and invitations are emailed through Resend. Run `migrate` before deploying an API that needs new tables.

### Picture maker (Google Cloud Run)

Cloud Run, **Create service**, continuously deploy from this repository, branch `main`.

| Setting | Value |
|---|---|
| Build type | Dockerfile, source location `/apps/previews/Dockerfile` |
| Region | `us-east5` (Columbus, Ohio) |
| Authentication | Allow public access (the secret below is what guards it) |
| Billing | Request-based |
| Scaling | Minimum 0, maximum 3 |
| Memory and CPU | 4 GiB, 2 CPU |
| Request timeout | 900 seconds |
| Requests per instance | 1 |
| Variable | `PREVIEW_SECRET`: at least 32 random characters, the same as in Render |

Then set `PREVIEW_URL` (the service's address) and `PREVIEW_SECRET` in Render. The container draws a sample while it's built, so a version that can't make pictures never goes live.
