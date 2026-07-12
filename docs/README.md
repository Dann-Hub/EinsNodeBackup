# EinsNode Developer Docs

Deeper reference material to complement the root `README.md` (architecture overview, tech stack,
local setup, and Cloud Run deployment) and `frontend/README.md` (frontend quick-start). These docs
go one level deeper into the actual source: real endpoints, guards, schema, and frontend routing/auth
behavior, as implemented today.

- [`backend.md`](./backend.md) — auth model, global middleware/guards, and a module-by-module route
  reference for all 16 backend controllers (request/response shapes, roles, public endpoints, the
  admin dashboard statistics endpoints).
- [`database.md`](./database.md) — Prisma schema reference: every model, field, relation, enum, and
  index, plus notable business rules (cascades, denormalization, sequences).
- [`frontend.md`](./frontend.md) — Next.js routing map (public vs. admin vs. member), the
  client-side auth/route-gating logic and page-level features.
- [`design.md`](./design.md) — the two visual design systems (public GESA editorial style vs.
  the Modern Navy dashboard): palettes, typography, responsive `g-*` layout classes, and the
  conventions for adding new UI to each.

## Known issues found while documenting

Surfaced while reading the source for the docs above — not exhaustive, but worth triaging:

- **`Member.userId` is a dead column** (unique, never written); the real link is `User.memberId`.
  Ownership checks in the payments/members services resolve through `User.memberId` — never use
  `Member.userId` for new checks. Dropping the column needs a migration.
- **`Employment` model** exists in the Prisma schema with no backing module/controller — currently
  unused by the API.
- **Frontend route gating is client-side only** — there's no `frontend/middleware.ts`; `/dashboard/*`
  access control lives entirely in `dashboard/layout.tsx`'s `useEffect` redirects. Actual protection
  of sensitive data depends on the backend re-checking the cookie/role on every API call, not on the
  frontend route guard.

Previously listed here and since fixed: the missing global auth guard (`JwtAuthGuard`/`RolesGuard`
are now `APP_GUARD`s with an `@Public()` opt-out), the receipt-download and member-photo IDORs
(ownership checks added), the unintentionally public `dues-config` GET routes (`GET /dues-config`
stays public for the anonymous `/pay` page; the rest are guarded), the July-1st rollover cron
(now `'0 0 1 9 *'`), and the 1-hour cookie / 7-day JWT lifetime mismatch (cookie now 7 days).
