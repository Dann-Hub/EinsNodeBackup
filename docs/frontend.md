# Frontend Reference

Covers implementation details not already in `frontend/README.md` (which has the file-tree overview,
tech stack, and local run instructions). This file documents the routing map, auth gating, real-time
sync, and page-level behavior as implemented in the source.

## Routing map

`frontend/app/` uses the Next.js App Router. Routes fall into three groups:

### Public (no auth)
| Route | Purpose |
|---|---|
| `/` | Marketing/landing page (`app/page.tsx`). Server-rendered; fetches announcements and events from the backend at request time with `revalidate: 60` and renders them via `AnnouncementsGrid`/`EventsGrid`. Uses `GesaNav` (anchor-link nav for the landing page, distinct from the authenticated `Navbar`). |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth entry points, call the backend auth endpoints directly. |
| `/pay` | Public payment entry page. |
| `/payment/dues`, `/payment/donations` | Public payment flows (dues payment, donation payment) — not gated by `dashboard/layout.tsx`. |
| `/verify/[receiptNo]`, `/verify/receipt` | Public receipt/QR verification pages — match the backend's guard-free `GET /payments/verify/:receiptNumber`. `/verify/receipt` uses `framer-motion` (`motion`, `AnimatePresence`) for the verification result animation. |

### Authenticated — gated by `app/dashboard/layout.tsx`
All routes under `/dashboard/*` render through `dashboard/layout.tsx`, a client component. It:
1. Reads `user`/`isLoading` from `useAuth()`.
2. Redirects to `/login` if loading has finished and there's no user.
3. Splits into two role branches: `isAdmin` (`ADMIN` or `SUPER_ADMIN`) renders `AdminSidebar` + admin shell; everyone else renders the member `Sidebar` (`dashboard/views/member/components/SideBarTab`).
4. Cross-checks the current pathname against two prefix lists and bounces mismatched roles back to `/dashboard`:
   - `ADMIN_ONLY_PREFIXES`: `/dashboard/members`, `/dashboard/payment/`, `/dashboard/announcement`, `/dashboard/events`, `/dashboard/report`, `/dashboard/audit`, `/dashboard/users`, `/dashboard/settings/`
   - `MEMBER_ONLY_PATHS` (exact match): `/dashboard/profile`, `/dashboard/payments`, `/dashboard/history`, `/dashboard/settings`

   Note the deliberate `/dashboard/payment/` (singular, admin) vs `/dashboard/payments` (plural, member) split, and `/dashboard/settings/` (admin, trailing slash = nested only) vs `/dashboard/settings` (member, exact).

**This gating is entirely client-side** — there is no `frontend/middleware.ts` and no server-side route protection. The page still renders on the server/client before the redirect effect fires; anything sensitive is only actually protected because the backend re-checks the JWT cookie and role on every API call. The dashboard route tree itself (`app/dashboard/**`) has no route-group-level `page.tsx` guard beyond this shared layout.

Sub-areas under `/dashboard`:
- `views/admin/admin-tabs/*` — admin tab content (Members, Payment, Dashboard, Audit, DuesConfig, etc.), plus `payment-view/` for record-payment, verify-receipt, and payment-summary sub-pages.
- `views/member/member-tabs/*` and `views/member/components/` — member-facing tab content and the member sidebar.
- `components/AdminSidebar` — admin nav.

### Standalone authenticated settings routes
`/admin/settings` and `/member/settings` exist outside `/dashboard` (not covered by `dashboard/layout.tsx`'s gating). `app/admin/settings/page.tsx` (e.g. `SecuritySettings`) is a plain client component with its own form state and no visible role check in the page itself — it relies on the backend endpoint it calls to reject non-admins.

## Auth flow (`context/AuthContext.tsx`)

- JWT lives only in an httpOnly cookie set by the backend (matches `docs/backend.md`'s note that there's no `Authorization: Bearer` support) — the frontend never reads or stores the token itself.
- On mount, `AuthProvider` calls `GET {NEXT_PUBLIC_BACKEND_API_URL}/auth/me` with `credentials: 'include'`. A 200 populates `user`; anything else (including a network error) sets `user` to `null`. `isLoading` gates rendering until this resolves.
- Response normalization: `id: userData.id || userData.sub` — defensive mapping in case the backend ever returns the raw JWT `sub` claim instead of `id`.
- `login(userData)` accepts either a bare `User` or `{ user, access_token }` and only ever stores the `user` object client-side (the token itself is irrelevant to the frontend since it's cookie-based); it then pushes to `/dashboard`.
- `logout()` POSTs to `/auth/logout` (cookie-clearing is the backend's responsibility), clears local state regardless of request success/failure, and pushes to `/login`.
- Consumed via `useAuth()` anywhere in the tree; throws if used outside `AuthProvider`.

No direct fetch/axios wrapper exists for auth — `AuthContext` calls `fetch` directly rather than going through a shared API client.

## Real-time dashboard sync

- `app/hooks/useDashboardSocket.ts`: opens one `socket.io-client` connection per `(eventName)` (via `io(NEXT_PUBLIC_BACKEND_API_URL, { withCredentials: true })`), subscribes to `eventName`, and invokes a callback ref on each message. The callback is held in a `useRef` and deliberately excluded from the effect's dependency array so that passing a new inline callback on every render does not tear down and reopen the socket.
- `components/GlobalSocketListener.tsx`: a no-render (`return null`) component mounted inside both branches of `dashboard/layout.tsx`. It subscribes to the single event `global_dashboard_updated` and calls Next's `router.refresh()` on receipt, which re-runs Server Components on the current route without a full page reload or client state loss. It does not currently show a toast on update (there's a commented-out `toast(...)` call left in place).
- No other page currently calls `useDashboardSocket` directly outside this global listener, so all real-time UI updates today are just "refetch the current route," not fine-grained per-widget socket handling.

## API layer

There is no shared axios client under `services/` or `utils/` — `axios` is a dependency but each page/component that needs it appears to configure calls inline (base URL from `NEXT_PUBLIC_BACKEND_API_URL`, credentials included per-call) rather than through a central interceptor-equipped instance. The one exception is `frontend/services/audit.service.ts`, a small wrapper specifically for the audit-log endpoints used by `AuditTab`/`AuditLogViewer`. There is no centralized 401-handling/refresh logic in the frontend — a 401 from any endpoint surfaces as whatever that call site does with a failed request (e.g. `AuthContext` treats a failed `/auth/me` as "not logged in").

## Key shared components

- **`Navbar.tsx`** — authenticated top bar shown in both admin and member dashboard shells; renders user name/email from `useAuth()`, a dropdown with settings/logout (`lucide-react` icons), and calls `logout()` on sign-out.
- **`Header.tsx`** / **`Footer.tsx`** — generic site chrome; `Footer` is mounted globally in the root `layout.tsx`, `Header` is currently commented out in `layout.tsx` (`{/*<Header />*/}`) and not rendered.
- **`GesaNav.tsx`** — landing-page-only anchor nav (`#about`, `#events`, `#announcements`, `#leadership`); separate from the authenticated `Navbar`.
- **`AnnouncementsGrid.tsx`** / **`EventsGrid.tsx`** — render the public announcement/event lists fetched server-side in `app/page.tsx`; export their own `Announcement`/`EventItem` DTO types consumed by the page.
- **`admin/AuditLogViewer.tsx`** — admin-only audit log table/detail viewer; paired with `services/audit.service.ts` for data fetching.

## Notable page-level features

- **Bulk member Excel upload**: `dashboard/views/admin/admin-tabs/MembersTab.tsx` contains the upload UI for the backend's `.xlsx`/`.xls` bulk import (matches `docs/backend.md`'s members bulk-upload endpoint).
- **PDF receipt / QR verification**: `payment-view/VerifyReceiptPage.tsx` and the public `/verify/[receiptNo]`, `/verify/receipt` routes render receipt verification results; `/verify/receipt` uses `framer-motion` for animated state transitions (success/fail/loading).
- **Audit diffing**: `AuditTab.tsx` dynamically imports `react-json-view` and `react-diff-viewer-continued` (both with `ssr: false`, since they're browser-only libs) to render before/after JSON state and a visual diff for individual audit log entries — this is the only place either dependency is used.
- **Payment flows**: admin-side recording (`payment-view/RecordPaymentPage.tsx`), summary (`payment-view/PaymentSummaryPage.tsx`), and the public payer-facing `/payment/dues` and `/payment/donations` pages are separate flows, matching the backend's distinction between admin-recorded payments and self-serve payment links.
