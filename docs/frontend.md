# Frontend Reference

Covers implementation details not already in `apps/web/README.md` (which has the file-tree overview,
tech stack, and local run instructions). This file documents the routing map, auth gating,
sync, and page-level behavior as implemented in the source.

## Routing map

`apps/web/app/` uses the Next.js App Router. Routes fall into three groups:

### Public (no auth)
| Route | Purpose |
|---|---|
| `/` | Marketing/landing page (`app/page.tsx`). Server-rendered; fetches announcements and events at request time with `revalidate: 60`. Renders inside `PublicShell` (`PublicNav` + `SiteFooter`), like every public page. |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth entry points, call the backend auth endpoints directly. |
| `/pay` | Public payment entry page. |
| `/payment/dues`, `/payment/donations` | Public payment flows (dues payment, donation payment) — not gated by `dashboard/layout.tsx`. |
| `/announcements`, `/events`, `/executives`, `/gallery`, `/gallery/[slug]`, `/opportunities`, `/blog`, `/blog/[slug]`, `/patrons-message` | Public content pages, all inside `PublicShell`, all fetching via `lib/public-api.ts` with a placeholder fallback from `lib/mock-content.ts` when the backend is unreachable or a table is empty. |
| `/manifest.webmanifest` | PWA manifest, **generated** from branding by `app/manifest.ts` (replaced a static `public/site.webmanifest` that hardcoded one association's name). |
| `/verify/[receiptNo]`, `/verify/receipt` | Public receipt/QR verification pages — match the backend's guard-free `GET /payments/verify/:receiptNumber`. `/verify/receipt` uses `framer-motion` (`motion`, `AnimatePresence`) for the verification result animation. |

### Authenticated — gated by `app/dashboard/layout.tsx`
All routes under `/dashboard/*` render through `dashboard/layout.tsx`, a client component. It:
1. Reads `user`/`isLoading` from `useAuth()`.
2. Redirects to `/login` if loading has finished and there's no user.
3. Splits into two role branches via `usesAdminShell(user)`: the admin shell (`AdminSidebar` + `AdminTopbar`) or the member `Sidebar` (`dashboard/views/member/components/SideBarTab`). Executives keep their personal member pages inside the admin shell.

   > `UserRole` is `ADMIN | PATRON | MEMBER`. There is no `SUPER_ADMIN` — it was collapsed into `ADMIN`, and older references to it in these docs and in `CLAUDE.md` were wrong.

3b. **Full-bleed routes**: `FULL_BLEED_PATHS` (currently `/dashboard/settings/appearance`) render edge-to-edge with the chrome dropped. The check sits *after* the auth and permission guards, so such a route is still gated; each one owns its own way back out.
4. Cross-checks the current pathname against two prefix lists and bounces mismatched roles back to `/dashboard`:
   - `ADMIN_ONLY_PREFIXES`: `/dashboard/members`, `/dashboard/payment/`, `/dashboard/announcement`, `/dashboard/events`, `/dashboard/report`, `/dashboard/audit`, `/dashboard/users`, `/dashboard/settings/`
   - `MEMBER_ONLY_PATHS` (exact match): `/dashboard/profile`, `/dashboard/payments`, `/dashboard/history`, `/dashboard/settings`

   Note the deliberate `/dashboard/payment/` (singular, admin) vs `/dashboard/payments` (plural, member) split, and `/dashboard/settings/` (admin, trailing slash = nested only) vs `/dashboard/settings` (member, exact).

**This gating is entirely client-side** — there is no `apps/web/middleware.ts` and no server-side route protection. The page still renders on the server/client before the redirect effect fires; anything sensitive is only actually protected because the backend re-checks the JWT cookie and role on every API call. The dashboard route tree itself (`app/dashboard/**`) has no route-group-level `page.tsx` guard beyond this shared layout.

Sub-areas under `/dashboard`:
- `views/admin/admin-tabs/*` — admin tab content (Members, Payment, Dashboard, Audit, DuesConfig, etc.), plus `payment-view/` for record-payment, verify-receipt, and payment-summary sub-pages.
- `views/member/member-tabs/*` and `views/member/components/` — member-facing tab content and the member sidebar.
- `components/AdminSidebar` — admin nav.

### Standalone authenticated settings routes
`/admin/settings` and `/member/settings` exist outside `/dashboard` (not covered by `dashboard/layout.tsx`'s gating). `app/admin/settings/page.tsx` (e.g. `SecuritySettings`) is a plain client component with its own form state and no visible role check in the page itself — it relies on the backend endpoint it calls to reject non-admins.

## Branding and theming

The app is white-label: one deployment serves one association, and its identity is configuration in
the database, not constants in the code.

- **`lib/branding.ts`** — `getBranding()`, server-only, fetches `GET /api/branding` with a 60s
  revalidate and falls back to `DEFAULT_BRANDING` when the backend is unreachable (same
  degrade-to-placeholder contract as `lib/public-api.ts`). Server components call it directly.
- **`context/BrandingContext.tsx`** — `useBranding()` carries the value the root layout already
  resolved down to client components, so there is no second fetch and no flash of the wrong name.
- **`lib/branding.shared.ts`** — the `Branding` shape, the packaged defaults (which must mirror
  `apps/server/src/settings/branding.ts`), and `brandingCssVarPairs()`/`brandingCssVarStyle()`.
- **`context/ThemeContext.tsx`** + **`lib/theme.ts`** — light/dark resolution and the pre-paint
  script. See `docs/design.md` → Theming for the resolution order and why the script is inline.

Anything user-visible — page metadata, the sitemap, the manifest, receipt PDFs, transactional
emails — reads from this rather than a hardcoded string. `lib/site.ts` no longer exists.

Settings routes that drive it:

| Route | Purpose |
|---|---|
| `/dashboard/settings/association-info` | Identity, SEO and contact fields, plus logo/favicon/OG upload. A plain form — these are text and file inputs. |
| `/dashboard/settings/appearance` | Colours, fonts, radius and default theme, with a live preview. Full-bleed. See `docs/design.md`. |
| `/dashboard/settings/programmes` | The programme/department picklist. Saves the whole table at once (`PUT /programmes`). |

## Programmes picklist (`utils/programmes.ts`)

`useProgrammes()` replaced a hardcoded list of one university's degrees. It fetches
`GET /programmes`, caches at module level for the session (the member list, debtors list and
registration form all mount it), and exposes `programmes`, `departments`,
`departmentForProgramme()` and **`isConfigured`**.

`isConfigured` is false when an association has no programmes at all, and the forms then render a
free-text field instead of an empty dropdown — an association that doesn't classify members this
way must still be able to register them. Call `invalidateProgrammes()` after editing the list so
open forms pick it up without a reload.

## Auth flow (`context/AuthContext.tsx`)

- JWT lives only in an httpOnly cookie set by the backend (matches `docs/backend.md`'s note that there's no `Authorization: Bearer` support) — the frontend never reads or stores the token itself.
- On mount, `AuthProvider` calls `GET {NEXT_PUBLIC_BACKEND_API_URL}/auth/me` with `credentials: 'include'`. A 200 populates `user`; anything else (including a network error) sets `user` to `null`. `isLoading` gates rendering until this resolves.
- Response normalization: `id: userData.id || userData.sub` — defensive mapping in case the backend ever returns the raw JWT `sub` claim instead of `id`.
- `login(userData)` accepts either a bare `User` or `{ user, access_token }` and only ever stores the `user` object client-side (the token itself is irrelevant to the frontend since it's cookie-based); it then pushes to `/dashboard`.
- `logout()` POSTs to `/auth/logout` (cookie-clearing is the backend's responsibility), clears local state regardless of request success/failure, and pushes to `/login`.
- Consumed via `useAuth()` anywhere in the tree; throws if used outside `AuthProvider`.

No direct fetch/axios wrapper exists for auth — `AuthContext` calls `fetch` directly rather than going through a shared API client.

## API layer

There is no shared axios client under `services/` or `utils/` — `axios` is a dependency but each page/component that needs it appears to configure calls inline (base URL from `NEXT_PUBLIC_BACKEND_API_URL`, credentials included per-call) rather than through a central interceptor-equipped instance. The one exception is `apps/web/services/audit.service.ts`, a small wrapper specifically for the audit-log endpoints used by `AuditTab`/`AuditLogViewer`. There is no centralized 401-handling/refresh logic in the frontend — a 401 from any endpoint surfaces as whatever that call site does with a failed request (e.g. `AuthContext` treats a failed `/auth/me` as "not logged in").

## Key shared components

- **`Navbar.tsx`** — authenticated top bar shown in both admin and member dashboard shells; renders user name/email from `useAuth()`, a dropdown with settings/logout (`lucide-react` icons), and calls `logout()` on sign-out.
- **`Header.tsx`** / **`Footer.tsx`** — generic site chrome; `Footer` is mounted globally in the root `layout.tsx`, `Header` is currently commented out in `layout.tsx` (`{/*<Header />*/}`) and not rendered.
- **`PublicNav.tsx`** (was `GesaNav.tsx`) — the public site's nav, rendered by `PublicShell` on every public page; separate from the authenticated `Navbar`. Reads the association name/logo from `useBranding()`.
- **`BrandLogo.tsx`** — the association logo, `unoptimized` on purpose so it can be hosted anywhere.
- **`ThemeToggle.tsx`** — per-user light/dark switch in the dashboard topbar.
- **`AnnouncementsGrid.tsx`** / **`EventsGrid.tsx`** — render the public announcement/event lists fetched server-side in `app/page.tsx`; export their own `Announcement`/`EventItem` DTO types consumed by the page.
- **`admin/AuditLogViewer.tsx`** — admin-only audit log table/detail viewer; paired with `services/audit.service.ts` for data fetching.

## Notable page-level features

- **Bulk member Excel upload**: `dashboard/views/admin/admin-tabs/MembersTab.tsx` contains the upload UI for the backend's `.xlsx`/`.xls` bulk import (matches `docs/backend.md`'s members bulk-upload endpoint).
- **PDF receipt / QR verification**: `payment-view/VerifyReceiptPage.tsx` and the public `/verify/[receiptNo]`, `/verify/receipt` routes render receipt verification results; `/verify/receipt` uses `framer-motion` for animated state transitions (success/fail/loading).
- **Audit diffing**: `AuditTab.tsx` dynamically imports `react-json-view` and `react-diff-viewer-continued` (both with `ssr: false`, since they're browser-only libs) to render before/after JSON state and a visual diff for individual audit log entries — this is the only place either dependency is used.
- **Payment flows**: admin-side recording (`payment-view/RecordPaymentPage.tsx`), summary (`payment-view/PaymentSummaryPage.tsx`), and the public payer-facing `/payment/dues` and `/payment/donations` pages are separate flows, matching the backend's distinction between admin-recorded payments and self-serve payment links.
