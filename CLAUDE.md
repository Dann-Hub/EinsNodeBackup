# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

EinsNode is a Membership, Dues, and Payment Management System (monorepo) for student associations,
professional organizations, and community clubs. Real-time dashboard via WebSockets, PDF receipt
generation with QR verification, Excel-based bulk member import/export, role-based access control.

A pnpm workspace (`pnpm-workspace.yaml`) with two packages:
- `backend/` — NestJS 11 API (Prisma ORM 7 + PostgreSQL)
- `frontend/` — Next.js 16 (App Router) + React 19

`python-services/` (currently just `sms.py`) is a standalone Python utility, not part of the pnpm
workspace and not wired into the app's build/deploy pipeline yet.

For deep implementation reference beyond this file, see `docs/README.md` — it links to
`docs/backend.md` (every controller route, guard, and request/response shape), `docs/database.md`
(full Prisma schema), and `docs/frontend.md` (routing map, auth gating, real-time sync), and lists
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

pnpm test                         # runs backend Jest suite (pnpm --filter backend test)
pnpm db:push                      # prisma db push
pnpm db:seed                      # prisma db seed (backend/prisma/seed.ts)
```

Frontend has no test script (`frontend/package.json` only defines `dev`/`build`/`start`/`lint`) —
all automated tests live in `backend/`.

Backend testing (from `backend/`, or via `pnpm --filter backend <script>` from root):
```bash
pnpm test                         # jest, all *.spec.ts under src/
pnpm test:watch
pnpm test:cov
pnpm test:e2e                     # separate config: test/jest-e2e.json
npx jest src/payments/payments.service.spec.ts   # single file
npx jest -t "some test name"                     # single test by name
```
Jest's `rootDir` is `backend/src`, so spec files live next to the code they test
(`<module>/<module>.service.spec.ts`, `<module>.controller.spec.ts`), not in a separate test tree.

Local Docker sanity check (not the production topology — see `docs/README.md`/root `README.md` for
the real Cloud Run deploy flow):
```bash
docker compose up --build
```

## Architecture

### Backend (`backend/src/`)
One NestJS module per domain, each typically with its own `.controller.ts` + `.service.ts` (+
`.spec.ts`): `auth`, `users`, `members`, `payments`, `dues-config`, `academic-years`, `executives`,
`positions`, `events`, `announcements`, `settings`, `audit-logs`, `reports`, `dashboard`, `storage`,
`home`, plus `prisma` (the `PrismaService` wrapper, `@Global()` so it's injectable anywhere without
re-importing).

Key cross-cutting facts (see `docs/backend.md` for the full route-by-route reference):
- Global prefix `/api`, set in `main.ts`. Global cross-cutting pieces: `ValidationPipe({
  whitelist: true, transform: true })` in `main.ts`, plus `JwtAuthGuard` and `RolesGuard` registered
  as `APP_GUARD`s in `app.module.ts` — **every route requires a valid JWT by default**. Routes that
  must stay reachable anonymously (login/register, public homepage data, `/pay` pricing, Paystack
  init/webhook, receipt verification) opt out with `@Public()` (`auth/public.decorator.ts`). Many
  controllers also still apply `@UseGuards(JwtAuthGuard, RolesGuard)` per-route; that's redundant but
  harmless on top of the global guards.
- JWT auth reads the token **only from an httpOnly `access_token` cookie** (no `Authorization: Bearer`
  support). Roles: `SUPER_ADMIN`, `ADMIN`, `PATRON`, `MEMBER` (`RolesGuard` + `@Roles(...)`).
  `OptionalJwtAuthGuard` exists for routes that must stay reachable anonymously but should recognize a
  logged-in caller when present.
- The `dashboard` module hosts the Socket.io gateway; other modules call into it (e.g.
  `DashboardGateway.emitAdminUpdate()`) to broadcast `global_dashboard_updated` after mutations, which
  is what drives the frontend's real-time refresh.
- Photo uploads (`members/:identifier/photo`, `home/hero-image`) go straight to Google Cloud Storage,
  not local disk — required because Cloud Run's filesystem is ephemeral. `GCS_BUCKET_NAME` must be set
  or these endpoints 500.
- Receipt PDFs (PDFKit) embed a QR code pointing at the guard-free `GET /payments/verify/:receiptNumber`
  endpoint; receipt numbers come from a raw Postgres sequence (not a Prisma model) plus a random suffix
  specifically to resist enumeration, and that endpoint is rate-limited via `@Throttle`.
- Migrations are never run on container boot (Cloud Run instances scale concurrently/to zero); run
  `prisma migrate deploy` out-of-band against the target database before deploying a schema change.

### Frontend (`frontend/app/`, App Router)
- Route groups: public marketing/payment/verification pages at the top level (`/`, `/login`,
  `/register`, `/pay`, `/payment/dues`, `/payment/donations`, `/verify/[receiptNo]`), and the
  authenticated app under `/dashboard/*`.
- **Auth/route gating is entirely client-side**, in `app/dashboard/layout.tsx` — there is no
  `middleware.ts`. It reads `useAuth()`, redirects unauthenticated users to `/login`, and further
  splits admin (`ADMIN`/`SUPER_ADMIN`) vs. member UI/routes via prefix/path allow-lists inside that
  same layout. Actual data protection depends on the backend re-checking the cookie/role on every API
  call, not on this frontend guard.
- `context/AuthContext.tsx` is the session source of truth: pings `GET /auth/me` with
  `credentials: 'include'` on mount, exposes `user`/`isAuthenticated`/`isLoading`/`login`/`logout`.
  There's no shared axios client with interceptors — most call sites hit the backend directly with
  `NEXT_PUBLIC_BACKEND_API_URL` (baked in at build time, since `NEXT_PUBLIC_*` vars are inlined into
  the client bundle — pass it as a Docker build arg, not just a runtime env var).
- Real-time updates: `app/hooks/useDashboardSocket.ts` (generic socket.io subscription hook) +
  `components/GlobalSocketListener.tsx` (mounted in the dashboard layout, listens for
  `global_dashboard_updated`, calls `router.refresh()` to re-run Server Components on the current
  route without a full reload).
- Path alias `@/*` maps to `frontend/*` (see `tsconfig.json`).

### Database
Prisma schema at `backend/prisma/schema.prisma`, PostgreSQL. Core models: `User`, `Member`,
`Guardian`, `Executive`/`Position`, `Payment`, `DuesConfiguration`, `Announcement`, `Event`,
`AuditLog`, `SystemSetting`. Full field/relation/enum reference in `docs/database.md`, including
non-obvious things like which relations cascade-delete and which don't.

### Deployment
Backend and frontend are separate Docker images/Cloud Run services, but **both build from the repo
root as build context** (the pnpm workspace needs the root lockfile plus every member's
`package.json`), not from within `backend/`/`frontend/`. See the root `README.md` for the full
Cloud Run deployment walkthrough (Artifact Registry, GCS bucket IAM, env vars).

## Dependency notes

`pnpm-workspace.yaml` pins a transitive `multer` override (`^2.2.0`) because several NestJS packages
(`@nestjs/schedule`, `@nestjs/swagger`, `@nestjs/throttler`) each pull their own
`@nestjs/platform-express` peer, which otherwise bundles a vulnerable `multer` even after the direct
dependency is bumped (GHSA-72gw-mp4g-v24j, DoS via deeply nested field names). Don't remove this
override without re-checking that all transitive resolutions still get the patched version.
