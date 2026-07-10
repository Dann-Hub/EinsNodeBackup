# EinsNode Developer Docs

Deeper reference material to complement the root `README.md` (architecture overview, tech stack,
local setup, and Cloud Run deployment) and `frontend/README.md` (frontend quick-start). These docs
go one level deeper into the actual source: real endpoints, guards, schema, and frontend routing/auth
behavior, as implemented today.

- [`backend.md`](./backend.md) — auth model, global middleware/guards, and a module-by-module route
  reference for all 16 backend controllers (request/response shapes, roles, public endpoints, the
  dashboard WebSocket gateway).
- [`database.md`](./database.md) — Prisma schema reference: every model, field, relation, enum, and
  index, plus notable business rules (cascades, denormalization, sequences).
- [`frontend.md`](./frontend.md) — Next.js routing map (public vs. admin vs. member), the
  client-side auth/route-gating logic, real-time dashboard sync, and page-level features.

## Known issues found while documenting

Surfaced while reading the source for the docs above — not exhaustive, but worth triaging:

- **No global auth guard.** `JwtAuthGuard` is applied per-route, not globally; the `isPublic`
  reflector key it checks for is never set anywhere (`@Public()` doesn't exist in the codebase) —
  dead code path. See `backend.md`.
- **IDOR: `GET /payments/:identifier/receipt`** has no ownership check, unlike the sibling
  `GET /payments/history/:identifier` which correctly restricts `MEMBER` callers to their own
  record — any authenticated member can download any other member's receipt PDF.
- **`POST /members/:identifier/photo`** allows role `MEMBER` with no ownership check — a member can
  overwrite another member's photo.
- **`dues-config` GET routes are unintentionally public** (`@Roles` commented out, no guard at all),
  inconsistent with `settings`, which requires SUPER_ADMIN/ADMIN even to read.
- **Cron bug**: the academic-year rollover job's comment claims "midnight Sept 1st" but the actual
  cron expression (`'1 16 1 7 *'`) runs at 16:01 on **July 1st**.
- **`Member.userId` is a dead column** (unique, never written); the real link is `User.memberId`.
- **`Employment` model** exists in the Prisma schema with no backing module/controller — currently
  unused by the API.
- **JWT cookie/token lifetime mismatch**: the `access_token` cookie is set with a 1-hour `maxAge`,
  but the signed JWT inside it is issued with a 7-day expiry.
- **Frontend route gating is client-side only** — there's no `frontend/middleware.ts`; `/dashboard/*`
  access control lives entirely in `dashboard/layout.tsx`'s `useEffect` redirects. Actual protection
  of sensitive data depends on the backend re-checking the cookie/role on every API call, not on the
  frontend route guard.
