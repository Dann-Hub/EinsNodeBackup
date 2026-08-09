# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

EinsNode is a Membership, Dues, and Payment Management System (monorepo) for student associations,
professional organizations, and community clubs. PDF receipt
generation with QR verification, Excel-based bulk member import/export, role-based access control.

A pnpm workspace (`pnpm-workspace.yaml`) with two packages:
- `apps/server/` — NestJS 11 API (Prisma ORM 7 + PostgreSQL)
- `apps/web/` — Next.js 16 (App Router) + React 19

`python-services/` (currently just `sms.py`) is a standalone Python utility, not part of the pnpm
workspace and not wired into the app's build/deploy pipeline yet.

For deep implementation reference beyond this file, see `docs/README.md` — it links to
`docs/backend.md` (every controller route, guard, and request/response shape), `docs/database.md`
(full Prisma schema), `docs/frontend.md` (routing map, auth gating), and `docs/design.md`
(the two visual design systems and their conventions), and lists
known bugs found while documenting the source.

## Commands

Run from the repo root unless noted.

```bash
pnpm install                      # installs all workspace packages

pnpm dev:backend                  # nest start --watch (backend, port 3001 by default)
pnpm dev:frontend                 # next dev (frontend, port 3000)

pnpm build                        # builds backend then frontend
pnpm build:backend
pnpm build:frontend

pnpm lint                         # lints all workspace packages (pnpm -r lint)

pnpm test                         # runs backend Jest suite (pnpm --filter server test)
pnpm db:push                      # prisma db push
pnpm db:seed                      # prisma db seed (apps/server/prisma/seed.ts)
```

Frontend has no test script (`apps/web/package.json` only defines `dev`/`build`/`start`/`lint`) —
all automated tests live in `apps/server/`.

Backend testing (from `apps/server/`, or via `pnpm --filter server <script>` from root):
```bash
pnpm test                         # jest, all *.spec.ts under src/
pnpm test:watch
pnpm test:cov
pnpm test:e2e                     # separate config: test/jest-e2e.json
npx jest src/payments/payments.service.spec.ts   # single file
npx jest -t "some test name"                     # single test by name
```
Jest's `rootDir` is `apps/server/src`, so spec files live next to the code they test
(`<module>/<module>.service.spec.ts`, `<module>.controller.spec.ts`), not in a separate test tree.

Local Docker sanity check (not the production topology — see `docs/README.md`/root `README.md` for
the real Cloud Run deploy flow):
```bash
docker compose up --build
```

## Architecture

### Backend (`apps/server/src/`)
One NestJS module per domain, each typically with its own `.controller.ts` + `.service.ts` (+
`.spec.ts`): `auth`, `users`, `members`, `payments`, `payment-accounts`, `dues-config`,
`academic-years`, `executives`, `positions`, `programmes`, `events`, `announcements`, `opportunities`,
`spotlights`, `gallery`, `drive`, `google-oauth`, `settings`, `audit-logs`, `reports`, `dashboard`,
`storage`, `home`, plus `prisma` (the `PrismaService` wrapper, `@Global()` so it's injectable
anywhere without re-importing), `mail` (also `@Global()`; transactional email via Brevo's HTTP
API — logged no-op when `BREVO_API_KEY`/`MAIL_FROM` are unset) and `common` (shared helpers).

Key cross-cutting facts (see `docs/backend.md` for the full route-by-route reference):
- Global prefix `/api`, set in `main.ts`. Global cross-cutting pieces: `ValidationPipe({
  whitelist: true, transform: true })` in `main.ts`, plus `JwtAuthGuard` and `RolesGuard` registered
  as `APP_GUARD`s in `app.module.ts` — **every route requires a valid JWT by default**. Routes that
  must stay reachable anonymously (login/register, public homepage data, `/pay` pricing, Paystack
  init/webhook, receipt verification) opt out with `@Public()` (`auth/public.decorator.ts`). Many
  controllers also still apply `@UseGuards(JwtAuthGuard, RolesGuard)` per-route; that's redundant but
  harmless on top of the global guards.
- JWT auth reads the token **only from an httpOnly `access_token` cookie** (no `Authorization: Bearer`
  support). Roles: `ADMIN`, `PATRON`, `MEMBER` (`RolesGuard` + `@Roles(...)`) — there is **no**
  `SUPER_ADMIN`; it was collapsed into `ADMIN`. Positions additionally grant fine-grained
  permissions via `@Can(...)` (`auth/permissions.ts`).
  `OptionalJwtAuthGuard` exists for routes that must stay reachable anonymously but should recognize a
  logged-in caller when present.
- Photo uploads (`members/:identifier/photo`, `home/hero-image`) go straight to Google Cloud Storage,
  not local disk — required because Cloud Run's filesystem is ephemeral. `GCS_BUCKET_NAME` must be set
  or these endpoints 500.
- Receipt PDFs (PDFKit) embed a QR code pointing at the guard-free `GET /payments/verify/:receiptNumber`
  endpoint; receipt numbers come from a raw Postgres sequence (not a Prisma model) plus a random suffix
  specifically to resist enumeration, and that endpoint is rate-limited via `@Throttle`.
- The public photo gallery (`gallery` + `drive` modules) uses per-collection Google
  authorization — no persistent "connected account"; each flow requests only its own scope.
  Drive-sourced collections: the admin picks one folder via Google's Picker (`drive.readonly` —
  a restricted scope, but the only one that can list a picked folder's children; `drive.file`
  folder grants can't, tested) and the collection stores its own refresh token (never selected
  into API responses or audit snapshots); photos list live from Drive, and sized photo requests
  302 to Google's CDN (`lh3.googleusercontent.com`) rather than proxied. Photos-sourced
  collections: a one-time import from Google's hosted Photos Picker
  (`photospicker.mediaitems.readonly`) into GCS as ordinary `GalleryItem` rows, fetching
  Google's converted sized renditions (HEIC originals aren't browser-renderable). Credentials
  are discarded, never revoked — revocation kills the whole app↔account grant. Collections can
  also be plain device uploads (`POST /gallery/collections` + `POST /gallery/collections/:id/photos`,
  batched multipart straight to GCS) with no Google involvement at all.
- Migrations are never run on container boot (Cloud Run instances scale concurrently/to zero); run
  `prisma migrate deploy` out-of-band against the target database before deploying a schema change.

### Frontend (`apps/web/app/`, App Router)
- Route groups: public marketing/payment/verification pages at the top level (`/`,
  `/announcements`, `/events`, `/executives`, `/gallery`, `/gallery/[slug]`, `/opportunities`,
  `/blog`, `/blog/[slug]`, `/patrons-message`, `/login`, `/register`, `/pay`, `/payment/dues`,
  `/payment/donations`, `/verify/[receiptNo]`),
  and the authenticated app under `/dashboard/*`. Public pages render inside
  `components/PublicShell.tsx` (nav + footer + serif display font) and fetch server-side via
  `lib/public-api.ts`, which falls back to placeholder content from `lib/public-content.ts` when
  the backend is unreachable or a table is still empty.
- **SEO conventions**: identity comes from the branding catalog, not a constants file — call
  `getBranding()` in a `generateMetadata()` (there is no `lib/site.ts`). The root layout sets
  `metadataBase`, a `%s | <brand name>` title template, and Open Graph/Twitter defaults, so
  page-level `metadata` should use short titles (`title: 'Events'`) and declare
  `alternates: { canonical: '/route' }`. Client-component pages (`/pay`, `/payment/*`, `/login`,
  `/register`) carry metadata in a thin `layout.tsx` instead. `app/robots.ts` disallows the
  authenticated/infinite routes; `app/sitemap.ts` lists every public route plus published gallery
  collections — **add new public pages to the sitemap and give them a canonical**. The homepage
  emits Organization JSON-LD.
- **Auth/route gating is entirely client-side**, in `app/dashboard/layout.tsx` — there is no
  `middleware.ts`. It reads `useAuth()`, redirects unauthenticated users to `/login`, and further
  splits admin vs. member UI/routes using the helpers in `utils/permissions.ts`. `FULL_BLEED_PATHS`
  in that layout lets a route (currently the appearance designer) render without the chrome, checked
  after the guards so it stays gated. Actual data protection depends on the backend re-checking the cookie/role on every API
  call, not on this frontend guard.
- `context/AuthContext.tsx` is the session source of truth: pings `GET /auth/me` with
  `credentials: 'include'` on mount, exposes `user`/`isAuthenticated`/`isLoading`/`login`/`logout`.
  There's no shared axios client with interceptors — most call sites hit the backend directly with
  `NEXT_PUBLIC_BACKEND_API_URL` (baked in at build time, since `NEXT_PUBLIC_*` vars are inlined into
  the client bundle — pass it as a Docker build arg, not just a runtime env var).
- Path alias `@/*` maps to `apps/web/*` (see `tsconfig.json`).

### White-label / theming

The app is white-label: **one deployment serves one association**, and its identity is
configuration in `SystemSetting` (`brand.*` rows), not constants. Nothing user-visible should
hardcode a name, logo, colour, font or URL.

- Backend catalog: `apps/server/src/settings/branding.ts` (28 fields, validated per type on write).
  Frontend: `getBranding()` server-side, `useBranding()` in client components.
- **Colours/fonts/radius are CSS custom properties**, and both design systems resolve through
  them, so rebranding touches no component. Adding a configurable colour means adding it to the
  catalog, emitting `--x-config`, and deriving `--x` in both the `:root` and `.dark` blocks of
  `globals.css` — see `docs/design.md`, which also covers dark mode.
- **Never write a literal colour** in new UI (`bg-white`, `text-slate-*`, inline hex). Use the
  tokens; content on the navy chrome or maroon footer uses the `ink-inverse*` ramp.
- Fonts are a picker over families bundled at build time (`lib/fonts.ts`) because `next/font`
  cannot load a family chosen at runtime.
- Catalog defaults are the original association's values on purpose, so a new deployment must
  complete Settings → Association Info first (root `README.md`, "First-run configuration").

### Database
Prisma schema at `apps/server/prisma/schema.prisma`, PostgreSQL. Core models: `User`, `Member`,
`Guardian`, `Executive`/`Position`, `Payment`, `DuesConfiguration`, `Announcement`, `Event`,
`AuditLog`, `SystemSetting`, `Programme`. Full field/relation/enum reference in `docs/database.md`, including
non-obvious things like which relations cascade-delete and which don't.

### Deployment
Backend and frontend are separate Docker images/Cloud Run services, but **both build from the repo
root as build context** (the pnpm workspace needs the root lockfile plus every member's
`package.json`), not from within `apps/server/`/`apps/web/`. See the root `README.md` for the full
Cloud Run deployment walkthrough (Artifact Registry, GCS bucket IAM, env vars).

Production runs on the custom domain **gesauenr.com** (`www.` → frontend, `api.gesauenr.com` →
backend, all via Cloud Run domain mappings). Deploys are CI-from-main: pushing/merging to `main`
triggers `cloudbuild.yaml`, which rebuilds both images and deploys. The frontend must be rebuilt —
not just redeployed — to change `NEXT_PUBLIC_*` values (they're baked into the bundle as Docker
build args).

## Dependency notes

`pnpm-workspace.yaml` pins a transitive `multer` override (`^2.2.0`) because several NestJS packages
(`@nestjs/schedule`, `@nestjs/swagger`, `@nestjs/throttler`) each pull their own
`@nestjs/platform-express` peer, which otherwise bundles a vulnerable `multer` even after the direct
dependency is bumped (GHSA-72gw-mp4g-v24j, DoS via deeply nested field names). Don't remove this
override without re-checking that all transitive resolutions still get the patched version.
