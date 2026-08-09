# EinsNode Developer Docs

Deeper reference material to complement the root `README.md` (architecture overview, tech stack,
local setup, and Cloud Run deployment) and `apps/web/README.md` (frontend quick-start). These docs
go one level deeper into the actual source: real endpoints, guards, schema, and frontend routing/auth
behavior, as implemented today.

- [`backend.md`](./backend.md) — auth model, global middleware/guards, and a module-by-module route
  reference for every backend controller (request/response shapes, roles, public endpoints, the
  admin dashboard statistics endpoints), plus the white-label branding catalog and its validation.
- [`database.md`](./database.md) — Prisma schema reference: every model, field, relation, enum, and
  index, plus notable business rules (cascades, denormalization, sequences).
- [`frontend.md`](./frontend.md) — Next.js routing map (public vs. admin vs. member), the
  client-side auth/route-gating logic, branding/theming wiring, and page-level features.
- [`design.md`](./design.md) — the two visual design systems (public editorial vs. Modern Navy
  dashboard): the token pipeline, light/dark theming, configurable palettes and type, the `g-*`
  responsive classes, and the rules for adding new UI to each. **Read this before writing any
  colour** — literal hex, `bg-white` and `text-slate-*` are bugs now.

## Known issues found while documenting

Surfaced while reading the source for the docs above — not exhaustive, but worth triaging:

- **`Member.userId` is a dead column** (unique, never written); the real link is `User.memberId`.
  Ownership checks in the payments/members services resolve through `User.memberId` — never use
  `Member.userId` for new checks. Dropping the column needs a migration.
- **`Employment` model** exists in the Prisma schema with no backing module/controller — currently
  unused by the API.
- **`SUPER_ADMIN` does not exist.** `UserRole` is `ADMIN | PATRON | MEMBER`; the role was collapsed
  into `ADMIN`. Several places in these docs and in `CLAUDE.md` claimed otherwise — corrected, but
  worth knowing if you find another reference.
- **Branding defaults are the original association's values**, deliberately (see
  `apps/server/src/settings/branding.ts`). A new deployment therefore renders that identity until
  someone completes Settings → Association Info. Documented as the first-run step in the root
  `README.md`; there is no in-app nag for it yet.
- **~92 hand-tuned `rounded-[Npx]` values on the public site ignore `brand.radius`.** The token
  drives the other ~790 usages. Converting them would shift the current design.
- **The dark-mode brand lift is a single constant.** `--brand-primary` lifts 38% toward white in
  `.dark`, which suits a deep maroon but reads pastel for an already-light primary. The proper fix
  is splitting the token so filled buttons and link text lighten differently.
- **Some vendored Plate editor components** (`toc-node`, `media-preview-dialog`,
  `suggestion-node-static`, `code-drawing-node`) had their neutral utilities remapped onto our
  tokens so they follow the theme. They will conflict on a future Plate upgrade.
- **Frontend route gating is client-side only** — there's no `apps/web/middleware.ts`; `/dashboard/*`
  access control lives entirely in `dashboard/layout.tsx`'s `useEffect` redirects. Actual protection
  of sensitive data depends on the backend re-checking the cookie/role on every API call, not on the
  frontend route guard.

Previously listed here and since fixed: the missing global auth guard (`JwtAuthGuard`/`RolesGuard`
are now `APP_GUARD`s with an `@Public()` opt-out), the receipt-download and member-photo IDORs
(ownership checks added), the unintentionally public `dues-config` GET routes (`GET /dues-config`
stays public for the anonymous `/pay` page; the rest are guarded), the July-1st rollover cron
(now `'0 0 1 9 *'`), and the 1-hour cookie / 7-day JWT lifetime mismatch (cookie now 7 days).
