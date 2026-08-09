# Backend Reference

Module-by-module reference for `apps/server/src/`. For high-level architecture, tech stack, local setup, and Cloud Run deployment see the root `README.md` — this document only covers what's visible by reading the actual controllers and services: routes, guards, request/response shapes, and cross-cutting wiring.

All routes are mounted under the global prefix `/api` (set in `main.ts`).

## Authentication and authorization

- **Strategy**: `apps/server/src/auth/jwt.strategy.ts` — Passport JWT strategy (`passport-jwt`). The token is read **only from the `access_token` HTTP-only cookie** (`ExtractJwt.fromExtractors` reads `request.cookies['access_token']`); there is no `Authorization: Bearer` header support in this strategy.
- **Login** (`POST /api/auth/login`) sets the cookie: `httpOnly: true`, `secure` = `true` in production, `sameSite` = `none` in production / `lax` in development, `maxAge` = 7 days (matching the JWT's own expiry — `apps/server/src/auth/auth.module.ts`, `JwtModule.registerAsync` → `expiresIn: '7d'`), `path: /`.
- **Payload**: `{ sub: userId, email, role, userName }` (`auth/interfaces/jwt-payload.interface.ts`). `JwtStrategy.validate()` maps this to `req.user = { id, email, role, userName }` (`auth/interfaces/auth-user.interface.ts`).
- **Guards**:
  - `JwtAuthGuard` (`auth/jwt-auth.guard.ts`) — extends Passport's `AuthGuard('jwt')`. **Registered globally via `APP_GUARD` in `app.module.ts`** (together with `RolesGuard`), so every route requires a valid JWT by default. Routes that must stay reachable anonymously opt out with the `@Public()` decorator (`auth/public.decorator.ts`, which sets the `isPublic` reflector key the guard checks). Many controllers additionally apply `@UseGuards(JwtAuthGuard, RolesGuard)` per-route; that is now redundant-but-harmless belt-and-braces on top of the global guards.
  - `OptionalJwtAuthGuard` (`auth/optional-jwt-auth.guard.ts`) — runs the JWT strategy if a cookie is present but never rejects the request; used where a route must stay reachable anonymously but should recognize a logged-in caller when there is one (e.g. `GET /members/:identifier`).
  - `RolesGuard` (`auth/roles.guard.ts`) — reads roles set via `@Roles(...)` (`auth/roles.decorator.ts`, metadata key `roles`) and checks `request.user.role` against them. No `@Roles` metadata = allow any authenticated caller. Registered globally via `APP_GUARD` after `JwtAuthGuard`. After the permission-system rework, `@Roles` marks the **role-gated surface only**: `@Roles(ADMIN)` for the admin-only-forever modules, `@Roles(ADMIN, PATRON)` for executive appointment.
  - `PermissionsGuard` (`auth/permissions.guard.ts`) — enforces `@Can(...)` metadata (`auth/can.decorator.ts`). Listing several permissions means ANY of them grants access. Registered globally via `APP_GUARD` after `RolesGuard`. It resolves the caller's effective permissions through `PermissionsService` and attaches `permissions`/`positions` to `request.user` for downstream ownership checks and audit logging.
  - `PermissionsService` (`auth/permissions.service.ts`, provided by the `@Global()` `PermissionsModule`) — per-request resolution, **never baked into the JWT** so revocation works on live sessions: `ADMIN` and `PATRON` implicitly hold the entire catalog; a `MEMBER`'s permissions are the union of `Position.permissions` across all their *current* executive terms (`isCurrent`, `startDate <= now`, `endDate` null or future), traversed via `User.memberId → Member.executiveTerms → Position`. Results are cached in-memory for 30s per user; executive/position writes call `invalidate()`. Unknown permission names stored on a Position are filtered against the code-defined catalog.
  - `ThrottlerGuard` (`@nestjs/throttler`) — registered globally in `app.module.ts` as `ThrottlerModule.forRoot([{ ttl: 60000, limit: 20 }])`, but **only enforced on routes that explicitly opt in** with `@UseGuards(ThrottlerGuard)` + `@Throttle(...)` (currently just `GET /payments/verify/:receiptNumber`, limited to 5 req/min). It is not applied globally.
- **Roles enum** (`UserRole` in `schema.prisma`): `ADMIN`, `PATRON`, `MEMBER`. `SUPER_ADMIN` was collapsed into `ADMIN` (migration `20260711120000_permission_system`); `JwtStrategy.validate()` maps a legacy `SUPER_ADMIN` claim in a pre-migration cookie to `ADMIN` so those sessions keep working until they expire.
- **Permission catalog** (`auth/permissions.ts`, code-defined; assignment is data-driven via `Position.permissions`): `members.view`, `members.manage`, `payments.record`, `payments.view`, `payments.export`, `bills.manage`, `announcements.create`, `announcements.publish`, `events.manage`, `reports.view`, `audit.view`, `executives.appoint`, `payment-accounts.view`. "Executive" is **not a stored role** — it is derived per request from current Executive terms, so access drops automatically the moment a term ends.
- **Hierarchy**: `ADMIN` can do everything. `PATRON` (staff advisor) holds the whole catalog implicitly and appoints/removes executives (a position granted `executives.appoint` — the seeded President — can too, with an anti-escalation limit; see `executives` below), but can never touch the admin-only surface. `MEMBER` gets whatever their current positions grant, plus self-service. **Admin-only forever (never grantable to a position)**: `users`, `settings`, payment-account writes (`POST/PATCH /payment-accounts` plus the Paystack `banks`/`resolve` helpers; the list/detail GETs are grantable via `payment-accounts.view`, seeded on President), academic-year create/activate, all `Position` writes (including `permissions`), member hard-delete, hero-image upload.
- **`@CurrentUser()`** (`auth/current-user.decorator.ts`) — param decorator that pulls `request.user` (optionally a single field via `@CurrentUser('id')`); returns `null` if used on a route without `JwtAuthGuard`.
- **Global guards**: `app.module.ts` registers `JwtAuthGuard` and `RolesGuard` as `APP_GUARD` providers (deny-by-default; `@Public()` opts a route out). `main.ts` registers:
  - `helmet()` middleware
  - `cookieParser()` middleware
  - `app.enableCors({ origin: CORS_ORIGIN, credentials: true, methods: 'GET,HEAD,PUT,PATCH,POST,DELETE' })`
  - Global prefix `api`
  - Global `ValidationPipe({ whitelist: true, transform: true })` — there is no global exception filter or logging interceptor.
  - `rawBody: true` on `NestFactory.create` — needed so the Paystack webhook can HMAC-verify the exact request bytes (see Payments module).
- `PrismaModule` is `@Global()` (`prisma/prisma.module.ts`), so `PrismaService` is injectable anywhere without re-importing the module.

---

## auth

`apps/server/src/auth/auth.controller.ts` + `auth.service.ts`. Handles registration, login/logout, password reset, and self password change.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/auth/register` | none (public) | Creates or claims a `Member` + `User` in one transaction. |
| POST | `/auth/login` | none (public) | Verifies credentials, sets the `access_token` cookie, returns `{ user }`. |
| POST | `/auth/google` | none (public), `@Throttle` 10/min | "Sign in with Google" (GIS ID-token flow): verifies `{ credential }` against `GOOGLE_SIGNIN_CLIENT_ID`, falling back to `GOOGLE_CLIENT_ID` (503 if neither is set). Matches by `User.googleId` (the token's `sub`), else links it via verified email — but staff accounts (non-MEMBER) only auto-link once `emailVerifiedAt` is set (invite consumed), so a typo'd staff email can't be claimed by a stranger; sets the same cookie and returns `{ status: 'ok', user }`. No account → `{ status: 'signup_required', profile }` (no auto-creation — frontend pre-fills `/register`). Distinct from the gallery's `GET /gallery/source/:kind/authorize` consent redirect. |
| POST | `/auth/logout` | `JwtAuthGuard` | Clears the cookie, audit-logs the logout. |
| GET | `/auth/me` | `JwtAuthGuard` | Returns the decoded `AuthUser` **plus `permissions` and `positions`** resolved from the DB via `PermissionsService` (this route now does a DB round-trip) — the frontend uses this to gate its UI. |
| POST | `/auth/forgot-password` | none (public) | Generates a reset token; always returns a generic success message (anti-enumeration). The link is emailed via `MailService` (Brevo); in dev, when mail is unconfigured, it's logged instead. |
| POST | `/auth/reset-password` | none (public) | Consumes a valid, non-expired `resetToken`; also sets `emailVerifiedAt` (proof of mailbox ownership — this is what activates staff invites and unlocks Google auto-link for staff). |
| PATCH | `/auth/update-password` | `JwtAuthGuard` | Changes password for the logged-in user; requires current password. |

**register** (`RegisterDto`): `identifier` (index number or `UA...` reference number), `email`, `password` (strong-password rules: 8+ chars, upper/lower/number/symbol), `phone`, `memberDetails: { firstName, lastName, otherNames?, gender, dateOfBirth, department, programme, level, yearAdmitted }`. Business logic: upserts the `Member` row by identifier and **creates** (never updates) the `User` row inside a `$transaction`. Guards against account takeover: if any `User` already has that email, returns 409 — registration can never rewrite an existing account's password, so an existing owner must log in or use "Forgot Password". Guards against identifier-squatting: if the `Member` row for that identifier is already claimed by a `User`, returns 409; if unclaimed but has a known email/phone on file, the supplied email/phone must match it before the account can attach.

**login** (`LoginDto`: `email`, `password`) → `{ user: { id, email, role, userName, memberId } }`, sets cookie.

**Public-by-design endpoints**: `register`, `login`, `forgot-password`, `reset-password` — all necessarily reachable pre-authentication.

---

## google-oauth

`google-oauth/google-oauth.service.ts` — a **stateless** Google OAuth helper (no controller, no
storage): `buildAuthUrl(state, scope?)`, `exchangeCode(code)` (rejects responses without a refresh
token), `refreshAccessToken(refreshToken)`, `fetchAccountEmail(accessToken)` (Drive `about`),
`revokeToken(token)` (best-effort). Requires `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
`GOOGLE_REDIRECT_URI` env vars (503 otherwise). The redirect URI must point at
`/api/gallery/source/callback`. Scopes are per source kind (`GALLERY_SOURCE_SCOPES`): the Drive
flow asks for `drive.readonly`, the Photos flow for `photospicker.mediaitems.readonly` — each
consent screen shows only its own scope. `drive.readonly` is required because it's the narrowest
scope that can list a picked folder's children: `drive.file` folder grants cover only the folder
object (`files.list` returns `[]`, and `permissions.create` on the folder 403s with
`appNotAuthorizedToChild` — both empirically confirmed 2026-07-14). Note `drive.readonly` is a
**restricted** scope: while the consent screen is in Testing only listed test users can consent,
and publishing to all users requires Google's restricted-scope verification (CASA).

The authorize/callback flow itself lives in the **gallery** module (`/gallery/source/*` routes,
below): authorization is per collection, not per account — there is no persistent "connected
Google account" anymore. A Drive-sourced collection stores its own refresh token
(`driveRefreshToken`, never selected into API responses or audit snapshots); the Photos flow's
token lives only in the in-memory pending map and is discarded when its one-time import
finishes. Tokens are never revoked at Google: revocation kills the whole app↔account grant,
which would break every other credential the same Google account authorized — confirmed the
hard way. **Testing-mode caveat:** while the consent screen is in Testing, refresh tokens
expire after 7 days, so Drive-backed collections go dark weekly (re-link to fix) until the
app is published + verified.

While the Google Cloud OAuth consent screen is in **Testing** status, refresh tokens expire after
7 days and only listed test users can complete the flow; publishing the app lifts both limits.

---

## members

`members/members.controller.ts` + `members.service.ts`. CRUD for `Member` records, self-service profile lookup, bulk Excel import, and photo upload to GCS.

| Method | Path | Guard/Roles | Purpose |
|---|---|---|---|
| POST | `/members` | `@Can('members.manage')` | Create a member. |
| GET | `/members` | `@Can('members.view')` | Paginated/filterable list (`page`, `limit`, `search`, `programme`, `department`, `level`, `membershipStatus`). |
| GET | `/members/:identifier` | `OptionalJwtAuthGuard` (public-reachable) | Look up by index/reference number. See redaction note below. |
| PATCH | `/members/:identifier` | `@Can('members.manage')` | Partial update (`UpdateMemberDto` = `PartialType(CreateMemberDto)`). |
| DELETE | `/members/:identifier` | `@Roles(ADMIN)` — admin-only forever | Hard delete (destructive; no cascade to payments). |
| GET | `/members/:identifier/payments` | `@Can('payments.view')` | Payment history + totals summary for one member. |
| GET | `/members/me/profile` | `JwtAuthGuard` (any role) | Returns the calling user's own linked `Member` record. |
| POST | `/members/bulk-upload` | `@Can('members.manage')` | Excel (`.xlsx`/`.xls`) import via `FileInterceptor('file')`. |
| POST | `/members/:identifier/photo` | any authenticated | Uploads a photo to GCS under `member-photos/`; plain members (no `members.manage`) may only target their own record. |

**CreateMemberDto**: `firstName`, `lastName` (2-50 chars), `otherNames?`, `email?`, `phone?`/`whatsappNumber?` (`IsPhoneNumber('GH')`), `indexNumber?`/`referenceNumber?` (5-20 chars), `department?`, `programme?`, `level?`, `memberCategory?` (enum `FRESHER|CONTINUING|ALUMNI`, otherwise auto-derived from `level` — levels containing 200-600 become `CONTINUING`, else `FRESHER`).

**`GET /members/:identifier` redaction logic** (`findOneForRequest`): the underlying `findOne()` always returns the full record. This wrapper cuts it down to `{ id, firstName, lastName, otherNames, indexNumber, referenceNumber, programme, level, hasUserAccount }` **unless** the caller is `ADMIN`/`PATRON`, a member whose current positions grant `members.view`, or the member hasn't yet claimed a user account — this keeps the endpoint usable by the public payment portal and self-registration flow while hiding DOB/phone/address/etc. from anyone looking up a member who already has an account.

**Ownership check**: `MembersService.uploadPhoto()` verifies a MEMBER caller without `members.manage` only targets their own record (resolved via `User.memberId`; admins, patrons, and `members.manage` holders can update anyone's photo).

**Bulk upload**: reads column headers dynamically (order-independent) via ExcelJS; per-row `firstName`/`lastName` required; auto-derives `memberCategory`; returns `{ message, results: { totalAttempted, successful, failed }, errors: [{ rowNumber, student, reason }] }`.

---

## payments

`payments/payments.controller.ts` + `payments.service.ts` + `paystack.service.ts`. Records dues/donation payments, generates PDF receipts with QR verification, bulk Excel import/export, and Paystack online-payment integration (initialize + webhook).

| Method | Path | Guard/Roles | Purpose |
|---|---|---|---|
| POST | `/payments` | `@Can('payments.record')` | Record a manual/offline payment (staff work — members pay online via initialize/webhook). |
| GET | `/payments` | `@Can('payments.view')` | Filtered, paginated list. |
| GET | `/payments/summary` | `@Can('payments.view')` | Revenue totals for the current academic year + optional date-range filter. |
| GET | `/payments/:identifier/receipt` | any authenticated | Streams a PDF receipt; plain members (no `payments.view`) only for their own payments. |
| GET | `/payments/verify/:receiptNumber` | **none** — `ThrottlerGuard`, 5 req/min | Public receipt verification (this is what the QR code on the PDF links to). |
| GET | `/payments/export` | `@Can('payments.export')` | Excel export, password-protected, of payments/debtors by `exportType`. |
| GET | `/payments/bulk-template` | `@Can('payments.record')` | Downloads the Excel template for bulk payment upload. |
| POST | `/payments/bulk-upload` | `@Can('payments.record')` | Bulk-creates payments from an uploaded Excel file; each row is its own transaction. |
| GET | `/payments/debtors` | `@Can('payments.view')` | Members owing on a given `academicYear`/`paymentType`. |
| GET | `/payments/history/:identifier` | any authenticated | A member's payment history — plain members (no `payments.view`) are restricted to their own record. |
| POST | `/payments/initialize` | **none** (public) | Starts a Paystack checkout session; usable by anonymous public-portal payers. |
| POST | `/payments/webhook` | **none** (public, HMAC-verified) | Paystack `charge.success` webhook; records the payment server-side. |

**Ownership checks**: both `findMemberHistoryByIdentifier` (`GET /payments/history/:identifier`) and `generateReceipt` (`GET /payments/:identifier/receipt`) restrict `MEMBER`-role callers **without `payments.view`** to their own payments (executives holding `payments.view` see anyone's; the check consults `PermissionsService`). Ownership resolves through `User.memberId` (the real FK for the User↔Member link) via a private `getCallerMemberId()` helper — not `Member.userId`, which is never written.

**CreatePaymentDto**: `memberIdentifier`, `academicYear`, `amount` (positive number), `paymentType` (free string, e.g. `"DUES"`, `"DONATION"`), `paymentMethod` (free string), `paymentChannel?`, `purpose?`, `transactionReference?`, `notes?`.

**Payment status calculation**: on create, the service looks up the `BillConfiguration` for `(paymentType, academicYear)` to find the expected amount, sums prior payments for that member/type/year, and sets `paymentStatus` to `FULL` if the running total meets/exceeds the expected amount, else `PARTIAL`. If no `BillConfiguration` exists for that type/year, the request is rejected with 400.

**Receipt numbers**: format `{prefix}MM-NNNNNN-YYYY-XXXXXX` where `NNNNNN` comes from a real Postgres sequence (`payment_receipt_seq`, via `nextval()`) to avoid collisions under concurrent inserts, and `XXXXXX` is 3 random bytes of hex — added specifically so the public verify endpoint's ID space isn't sequentially walkable. Paystack-recorded payments get an `ONL-` prefix.

**`GET /payments/verify/:receiptNumber`** — public and rate-limited by design; returns `{ valid: false }` if not found, or `{ valid: true, receiptNumber, member, amount, paymentDate, academicYear, paymentType, identifier }` if found. This is the exact URL embedded in the receipt PDF's QR code (`${FRONTEND_URL}/verify-receipt-qrcode/{receiptNumber}`).

**Receipt PDF** (`generateReceipt`): built with PDFKit, A5 page size, watermarked with the org name, owner-password-protected (`process.env.FILE_PASSWORD`) with printing allowed but copy/edit/annotate disabled, includes a QR code (via the `qrcode` package) linking to the verify endpoint, and a decorative "vector security mesh" of near-invisible strokes plus invisible masking rectangles over each field to deter copy-paste/OCR tampering.

**Paystack flow**: `POST /payments/initialize` calls `PaystackService.initialize()` (Paystack's `/transaction/initialize` REST API), embedding `memberIdentifier`, `paymentType`, `academicYear`, `purpose`, `userId` in `metadata`, and returns Paystack's `{ authorization_url, access_code, reference }`. `POST /payments/webhook` verifies `x-paystack-signature` via HMAC-SHA512 over the **raw** request body (`req.rawBody`, enabled by `rawBody: true` in `main.ts` — required because re-serializing the parsed JSON body would not reliably reproduce the exact bytes Paystack signed) using `crypto.timingSafeEqual`, then on `charge.success` creates the `Payment` row. The webhook resolves which `User` "owns" the payment in priority order: the `User` linked to the `Member`, else a `User` matching the payer's email, else falls back to the first `ADMIN` user — and throws if none of those exist.

---

## payment-accounts

`payment-accounts/payment-accounts.controller.ts` + `payment-accounts.service.ts`. Paystack subaccounts ("payment accounts") that split online payments to an external settlement destination (mobile-money wallet or GhIPSS bank account). Writes are admin-only forever (they move real money); reads are grantable via `payment-accounts.view` (seeded on President).

| Method | Path | Guard/Roles | Purpose |
|---|---|---|---|
| GET | `/payment-accounts/options` | `@Can('bills.manage')` | Slim `{id, businessName, bankName, accountNumber}` picker feed for the bill form's collection-account select; no subaccount codes exposed. |
| GET | `/payment-accounts/banks` | `ADMIN` | Ghana bank/mobile-money channel list (Paystack `/bank`, `channel=mobile_money\|bank`). |
| GET | `/payment-accounts/resolve` | `ADMIN` | Account-name resolve proxy (same shape as Paystack `GET /bank/resolve`), so the secret key never reaches the browser. |
| GET | `/payment-accounts` | `@Can('payment-accounts.view')` | All accounts; reconciles each row's `isVerified` against Paystack on read (no webhook exists for it). |
| GET | `/payment-accounts/:id` | `@Can('payment-accounts.view')` | One account, same verification sync. |
| GET | `/payment-accounts/:id/stats` | `@Can('payment-accounts.view')` | Detail-page dashboard: gross received, **net received** (what the subaccount was actually owed: per-payment splits stored in `Payment.metadata.split` at record time, estimated from the account's `percentageCharge` for older rows — `hasEstimates` flags it), gateway-fee and platform-share totals, plus settlement figures: `totalSettled` sums successful payouts from Paystack's settlement API (walks pagination, capped at 10×100 batches) and `pendingSettlement` = net received − total settled (clamped ≥ 0) — derived locally because Paystack's pending batches miss money not yet batched at all. `settlements` is `null` when Paystack is unreachable so the UI can distinguish "no payouts" from "couldn't ask". |
| GET | `/payment-accounts/:id/settlements` | `@Can('payment-accounts.view')` | One page of Paystack payout batches (`GET /settlement?subaccount=ACCT_…`), amounts mapped from pesewas to GHS; `page`/`perPage` (max 100). |
| GET | `/payment-accounts/:id/transactions` | `@Can('payment-accounts.view')` | Paginated local payments charged into the account, newest first, with member name/identifier and a per-row `split` (`gatewayFee`/`platformShare`/`subaccountShare`/`estimated`, from `Payment.metadata.split` or estimated from the account percentage). New rows match via `Payment.paymentAccountId` (stamped at record time from Paystack's `subaccount` payload); legacy pre-column rows fall back to "online payment for a bill currently pointing at this account". |
| POST | `/payment-accounts` | `ADMIN` | Resolves the account name, creates the Paystack subaccount (fixed 5% platform `percentage_charge`, GHS), persists the row; duplicate bank account → 409. |
| PATCH | `/payment-accounts/:id` | `ADMIN` | Updates `businessName`/`description`/`isActive`, and the settlement destination (`settlementBank` + `bankName` together, and/or `accountNumber`): re-resolves the account name, rejects a pair already used by another account (409, checked before Paystack is touched), then pushes `settlement_bank`/`account_number` to Paystack's subaccount update. |

---

## dashboard

`dashboard/dashboard.controller.ts` + `dashboard.service.ts`. Aggregated admin statistics. Entire controller is gated `@Can('reports.view')` at class level (revenue-heavy aggregates — admin/patron implicitly, executives via their position).

| Method | Path | Guard | Purpose |
|---|---|---|---|
| GET | `/dashboard/statistics` | `@Can('reports.view')` | Member counts, revenue totals, dues status breakdown, top donors, recent transactions, breakdowns by level/department/programme/category. |
| GET | `/dashboard/revenue-by-month` | `@Can('reports.view')` | 12-month revenue array. |
| GET | `/dashboard/member-growth` | `@Can('reports.view')` | 12-month new-member-count array. |
| GET | `/dashboard/payment-breakdown` | `@Can('reports.view')` | Dues vs. donation payment counts. |

## home

`home/home.controller.ts` + `home.service.ts`. Backs the public homepage's stats strip and hero image; hero image is stored via `SystemSetting` rows, not a dedicated table.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| GET | `/home/stats` | none (public) | `{ memberCount, chapterCount, foundingYear }` — `chapterCount`/`foundingYear` come from `SystemSetting` keys `CHAPTER_COUNT`/`FOUNDING_YEAR`, `memberCount` is a live `Member` count. |
| GET | `/home/hero-image` | none (public) | `{ url }` from `SystemSetting` key `HERO_IMAGE_URL`. |
| POST | `/home/hero-image` | `@Roles(ADMIN)` — admin-only forever | Uploads a new hero image (`FileInterceptor('image', imageUploadOptions)`) to GCS `hero-images/` and updates the setting. |
| GET | `/home/hero-images` | none (public) | `{ urls }` for the homepage hero carousel — JSON array in `SystemSetting` key `HERO_IMAGE_URLS`, with the legacy `HERO_IMAGE_URL` folded in as the first slide when set. |
| POST | `/home/hero-images` | `@Roles(ADMIN)` | Uploads and appends a carousel photo (max 8). |
| DELETE | `/home/hero-images?url=` | `@Roles(ADMIN)` | Removes a carousel photo by URL (clears the legacy key too when it matches). |

---

## audit-logs

`audit-logs/audit-logs.controller.ts` + `audit-logs.service.ts`. Read-only query interface over the `AuditLog` table; `createLog()` is called internally by nearly every other service (not exposed as its own write endpoint).

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/audit-logs` | `@Can('audit.view')` | Paginated, filterable (`action`, `entity`, free-text `search` over description/userEmail/userName) log listing, newest first. |

Controller-level guard: `@Can('audit.view')` (no seeded position carries it — patron/admin only by default, grantable later).

`AuditLogsService.createLog()` records `action`, `entity`, `entityId?`, `description?`, IP (`x-forwarded-for` first hop, else socket address), user agent, `beforeState`/`afterState` JSON snapshots, and resolves the actor's identity with a fallback chain: authenticated `user` → `fallbackMember` (used for anonymous/public-portal actions like Paystack payments) → `'SYSTEM/PUBLIC'` / `'Anonymous Web User'`. When the actor is an executive on a `@Can()`-gated route, their current position title(s) are appended to `userName` (e.g. `"Ama Owusu (Treasurer)"`) and stored structurally in `metadata.actorPositions` — recording *what they were* at the time of the action.

---

## users

`users/users.controller.ts` + `users.service.ts`. Admin management of `User` accounts (role changes, member-linking, deletion) — distinct from `members`, which manages the underlying person records.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| POST | `/users` | ADMIN | Create a **staff account** (`CreateUserDto`: `email`, `userName`, `password?`, `role?` = `PATRON` (default) or `ADMIN`). Patrons are staff advisors, not members — no `Member` record is created or linkable; member accounts only ever come from `/auth/register`. If `password` is omitted, the account starts with an unusable random password and the new staff member is emailed a **7-day set-password invite** (rides the reset-token flow; response carries `inviteSent: boolean` — `false` means mail isn't configured/failed and the admin should tell them to use "Forgot password"). Consuming the invite sets `emailVerifiedAt`, which is what unlocks Google sign-in auto-linking for staff. |
| GET | `/users` | ADMIN | Paginated list (safe projection + linked-member summary incl. current position titles). Query params (`UserQueryDto`): `page`, `limit` (max 100), `search` (email/display name/member name/index/reference), `tab` (`all\|admins\|patrons\|executives\|members\|unlinked` — executives = linked member holds a current term, unlinked = no member record), `linked` (`any\|linked\|unlinked`), `sortBy` (`createdAt\|email\|userName\|role`), `order`. Returns `{ data, meta: { total, page, limit, totalPages, counts } }` where `counts` backs the UI quick tabs (respects `search`, ignores tab/linked filters). |
| GET | `/users/:id` | ADMIN | Single user. |
| PATCH | `/users/:id` | ADMIN | Update `email`/`role`/`memberId`. **Staff/member exclusivity**: `ADMIN` and `PATRON` are staff roles — a member-linked account can't hold either, and a staff account can't gain a `memberId` (400); staff accounts are created via `POST /users`. **Lockout guard**: an admin cannot change their own role (403). |
| DELETE | `/users/:id` | ADMIN | Delete a user. **Lockout guard**: an admin cannot delete their own account (403). |

Entire controller is gated `@Roles(ADMIN)` — admin-only forever, never grantable to a position.

**Security note**: `findAll`/`findOne`/`update`/`remove` all use an explicit `SAFE_USER_SELECT` Prisma projection (`id, email, userName, role, memberId, photoUrl, createdAt, updatedAt`) — the bcrypt `password` hash is never selected into the response. A code comment notes this replaced an earlier version that returned the full row.

**UpdateUserDto**: `email?`, `role?` (`UserRole` enum), `memberId?`.

---

## positions

`positions/positions.controller.ts` + `positions.service.ts`. Reference data for executive-committee titles (e.g. "President").

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/positions` | `@Roles(ADMIN)` — admin-only forever | Create (title must be unique). |
| GET | `/positions` | none (public) | List all, alphabetical. |
| GET | `/positions/:title` | none (public) | Case-insensitive lookup by title. |
| PATCH | `/positions/:title` | `@Roles(ADMIN)` | Update (including `permissions`). |
| DELETE | `/positions/:title` | `@Roles(ADMIN)` | Delete. |

`CreatePositionDto`: `title` (2-100 chars, unique), `description?` (0-500 chars), `permissions?` (array validated with `@IsIn` against the code-defined catalog; empty = display-only position, e.g. course reps).

**Positions carry the permissions** (`Position.permissions`, seeded with sensible defaults per title in `prisma/seed.ts`); patrons assign people to positions via `executives` but only ADMIN can change what a position is allowed to do. Permission edits/deletes call `PermissionsService.invalidate()` so current holders pick up the change within a request.

---

## programmes

`programmes/programmes.controller.ts` + `programmes.service.ts`. The programme/department picklist
offered on the registration form and the admin member forms. This is association-specific
vocabulary, so it is data rather than a constant in the code.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/programmes` | `@Public()` + `OptionalJwtAuthGuard` | Active programmes, ordered by `sortOrder` then `name`. Public because `/register` populates its dropdown before anyone has an account. |
| POST | `/programmes` | ADMIN | Create one. 409 on a duplicate `name`. |
| PUT | `/programmes` | ADMIN | **Replace the whole list** — body is `{ programmes: CreateProgrammeDto[] }`. Anything absent is deleted; an empty array clears the picklist. |
| PATCH | `/programmes/:id` | ADMIN | Update one. 409 if the new name collides. |
| DELETE | `/programmes/:id` | ADMIN | Hard delete (204). |

`?includeInactive=true` on the GET returns retired programmes too, **but only for an ADMIN** — that
is why the route pairs `@Public()` with `OptionalJwtAuthGuard`. `@Public()` alone skips the JWT
strategy entirely, leaving `req.user` unset even for an admin, so every caller would look anonymous
and the flag could never be gated.

`PUT` replaces rather than patching because the admin editor is a table an admin reorders and edits
in one sitting; saving row by row would leave the list half-applied if one name collided. Names are
the identity, so a reorder-and-rename in a single save behaves predictably. Duplicates inside one
submission are rejected up front (409) rather than surfacing as a database constraint error.

`CreateProgrammeDto`: `name` (2-150, trimmed, required), `department?` (0-150), `sortOrder?`
(0-10000), `isActive?`. `UpdateProgrammeDto` is `PartialType` of it.

`Member.programme`/`department` stay plain strings — this table drives the dropdowns only, so
retiring or renaming a programme never rewrites the members who hold it.

---

## executives

`executives/executives.controller.ts` + `executives.service.ts`. Assigns `Member`s to `Position`s for a term (start/end date, current flag).

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/executives` | `@Can('executives.appoint')` | Create a term; resolves the member by index/reference number, 404s on an unknown `positionId`. Full term history and concurrent positions are supported — only a duplicate *current* term in the *same position* is rejected (409). |
| POST | `/executives/end-current-terms` | ADMIN, **PATRON** | **Handover**: ends every current term (`isCurrent=false`, `endDate=now`) in one shot; returns `{ ended }`. Deliberately a standalone human action — academic-year activation and the September cron never end terms as a side effect. Stays **staff-only** even for `executives.appoint` holders. |
| GET | `/executives?current=true&year=` | none (public) | List all, only `isCurrent: true` (public homepage), or one administration via `year=<AcademicYear.name>` (public executives archive). |
| GET | `/executives/years` | none (public) | `[{ name, isActive }]` — academic years that have at least one executive term; drives the year selector on the public executives page. Declared before `:identifier`. |
| GET | `/executives/:identifier` | none (public) | Lookup by the member's index/reference number (prefers the current term, falls back to the most recent). |
| PATCH | `/executives/:identifier` | `@Can('executives.appoint')` | Update (targets the current/most-recent term). |
| DELETE | `/executives/:identifier` | `@Can('executives.appoint')` | Remove. |

`CreateExecutiveDto`: `memberIdentifier`, `positionId` (UUID), `startDate` (ISO date), `endDate?`, `isCurrent?`. New terms are auto-linked to the active `AcademicYear` (`Executive.academicYearId`) so the public archive can group administrations; legacy rows may have `academicYearId = null`.

Appointing/removing executives is the patron's job (staff advisor) with admin as the superset, **plus any position granted `executives.appoint`** (the seed grants it to President). **Anti-escalation rule** (`ExecutivesService.assertActorMayTouchPosition`): a non-staff appointer gets 403 on creating, updating (either side of a position move), or deleting a term whose position itself grants `executives.appoint` — so a president can appoint the rest of the slate but can't mint or unseat other appointers, and can't end their own presidency. Position `permissions` edits remain admin-only (see `positions`), so an appointer can't launder power through a position edit either. All four mutations audit-log and call `PermissionsService.invalidate()` so access changes take effect on the next request.

---

## events

`events/events.controller.ts` + `events.service.ts`. Association events/meetings calendar.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/events` | `@Can('events.manage')` | Create. |
| GET | `/events` | none (public) | List all. |
| GET | `/events/upcoming` | none (public) | `startDate >= now`. |
| GET | `/events/past` | none (public) | `startDate < now`. |
| GET | `/events/stats` | `@Can('events.manage')` | `{ totalEvents, upcomingEvents, pastEvents, thisMonthEvents }`. |
| GET | `/events/:id` | none (public) | Single event (`ParseUUIDPipe` validates `id`). |
| PATCH | `/events/:id` | `@Can('events.manage')` | Update. |
| DELETE | `/events/:id` | `@Can('events.manage')` | Delete. |

`CreateEventDto`: `title` (3-100 chars), `description?` (0-500), `venue?`, `startDate` (ISO date, required), `endDate?`.

---

## announcements

`announcements/announcements.controller.ts` + `announcements.service.ts`. Simple published/draft announcement feed.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/announcements` | `@Can('announcements.create')` | Create. Without `announcements.publish` the row is **forced to `published: false`** (draft) whatever the request asked for. |
| GET | `/announcements` | `@Can('announcements.create', 'announcements.publish')` (any-of) | List **all**, including unpublished drafts. |
| GET | `/announcements/published` | none (public) | List only `published: true` — used by the homepage. |
| GET | `/announcements/:id` | any authenticated | Single announcement, regardless of published state. |
| PATCH | `/announcements/:id` | `@Can('announcements.create', 'announcements.publish')` (any-of) | Update; the `published` flag is silently stripped for callers without `announcements.publish` (content-only edit). |
| DELETE | `/announcements/:id` | `@Can('announcements.publish')` | Delete. |

`CreateAnnouncementDto`: `title`, `content`, `published?` (defaults `true` at the DB level). All three mutations now audit-log with the actor (and their position, if executive).

---

## opportunities

`opportunities/opportunities.controller.ts` + `opportunities.service.ts`. Scholarship/internship/graduate-programme board shown on the public homepage and `/opportunities` page.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/opportunities` | `@Can('opportunities.manage')` | Create. |
| GET | `/opportunities` | `@Can('opportunities.manage')` | List all, unpublished included. |
| GET | `/opportunities/published` | none (public) | Published only, nearest deadline first (nulls last). |
| GET | `/opportunities/:id` | `@Can('opportunities.manage')` | Single row. |
| PATCH | `/opportunities/:id` | `@Can('opportunities.manage')` | Update. |
| DELETE | `/opportunities/:id` | `@Can('opportunities.manage')` | Delete. |

`CreateOpportunityDto`: `title`, `category` (`SCHOLARSHIP`/`INTERNSHIP`/`GRADUATE`), `description`, `deadline?` (ISO date), `link?` (URL), `published?`.

---

## spotlights

`spotlights/spotlights.controller.ts` + `spotlights.service.ts`. The homepage patron and personality-of-the-week feature blocks — one `Spotlight` row per `SpotlightType`, written by upsert rather than accumulating rows.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| GET | `/spotlights/published` | none (public) | Published spotlights (at most one per type). |
| GET | `/spotlights` | `@Can('spotlights.manage')` | All rows, unpublished included. |
| PUT | `/spotlights/:type` | `@Can('spotlights.manage')` | Upsert by type (`PATRON`/`PERSONALITY`, validated by `ParseEnumPipe`). Body: `name`, `title`, `body` (paragraphs separated by blank lines), `published?`. |
| POST | `/spotlights/:type/photo` | `@Can('spotlights.manage')` | Photo upload to GCS `spotlights/` — 404s if the spotlight row doesn't exist yet. |

---

## gallery

`gallery/gallery.controller.ts` + `gallery.service.ts` (+ `drive/drive.service.ts`,
`gallery/photos-picker.service.ts`). Public photo gallery organized into `GalleryCollection`s.
Collections are created through a **per-collection Google authorization** (`/gallery/source/*`
routes): the admin picks a source and consents once, then

- **Drive** (live): the admin picks the *folder* holding the photos in Google's Picker widget
  (`drive.readonly` scope — see the google-oauth section for why `drive.file` can't do this);
  the panel previews the folder's images client-side before confirming. The collection stores
  the folder plus its own `driveRefreshToken`/`driveAccountEmail`; photos are listed live from
  Drive (5-minute in-memory cache in `DriveService`) and image bytes are served through
  `/gallery/drive/:fileId` — only files inside a linked folder are served (not an open proxy).
  Create/rebind verify the folder is readable before persisting. Deleting/re-linking discards
  the replaced token (never revokes it).
- **Photos** (one-time import): the callback opens a Photos Picker session
  (`photospicker.googleapis.com/v1`); the admin picks in Google's hosted UI while the frontend
  polls `source/pending/:id`; on confirm the backend downloads each picked photo (`baseUrl` at
  `=w2048-h2048` — Google transcodes HEIC to JPEG/WebP on this path — Bearer token, videos
  skipped) into GCS via `StorageService.uploadBuffer` as ordinary `GalleryItem` rows, then
  deletes the Picker session and discards the credential. Re-picking is how more photos get
  added.

Pending authorizations live in an in-memory map (30-min TTL, single-use) keyed by a random
`pendingId`; the collection's stored token fields are excluded from every API response and
audit-log snapshot (explicit `select`s — see `collectionSelect`).

| Method | Path | Guard | Purpose |
|---|---|---|---|
| GET | `/gallery` | none (public) | Homepage preview: uploaded/imported items + photos from the newest published Drive collections (≤12). |
| GET | `/gallery/collections` | none (public) | Published collections with live photo counts; cover falls back to the first photo. |
| GET | `/gallery/collections/:slug` | none (public) | One collection with all photos (stored items + live Drive listing). |
| GET | `/gallery/drive/:fileId` | none (public, throttled 2000/min) | Serves a Drive photo. `?sz=w<px>` 302-redirects to the short-lived googleusercontent thumbnail (redirect cacheable 5 min, matching the listing-cache TTL) so bytes come from Google's CDN; no `sz` (or `?download=1`) streams the original through the backend (cache 1 day). |
| GET | `/gallery/download?src=` | none (public, throttled 30/min) | Attachment proxy for stored/demo image URLs. |
| GET | `/gallery/admin/collections` | `@Can('gallery.manage')` | Every collection, drafts included. |
| GET | `/gallery/source/:kind/authorize` | `@Can('gallery.manage')` | `kind` = `drive`\|`photos`. Sets a 10-min `g_src_state` CSRF cookie (kind is encoded in the state) and 302s to Google's consent page (`access_type=offline&prompt=consent`), requesting only that kind's scope. |
| GET | `/gallery/source/callback` | none (public, state-cookie-validated) | Google redirects here; validates `state`, exchanges the code (Photos: also opens the Picker session), parks the credential in the pending map, then redirects to `FRONTEND_URL/dashboard/content?panel=gallery&pending=<id>&kind=<kind>` (or `&google=error&reason=...`). |
| GET | `/gallery/source/pending/:id` | `@Can('gallery.manage')` | Drive: `{ kind, email, accessToken }` (short-lived Picker token — the refresh token never leaves the backend). Photos: `{ kind, email, pickerUri, pollIntervalMs, mediaItemsSet }`. 404 when unknown/expired. |
| POST | `/gallery/collections` | `@Can('gallery.manage')` | Create a plain collection (no Google source): `title`, `eventDate?`, `sortOrder?`. Photos are then uploaded from the admin's device via `POST /gallery/collections/:id/photos`. |
| POST | `/gallery/collections/:id/photos` | `@Can('gallery.manage')` | Multipart batch upload (`photos` field, ≤10 files/request, `imageUploadOptions` limits) from the admin's device into a collection; files land in GCS as ordinary `GalleryItem` rows (captioned by filename, appended in order). Per-file failures are skipped; returns `{ collectionId, uploaded, skipped }`. |
| POST | `/gallery/collections/drive` | `@Can('gallery.manage')` | Create from a Drive pick: `title`, `eventDate?`, `sortOrder?`, `pendingId`, `driveFolderId`, `driveFolderName`. Verifies the folder is readable, stores the credential on the collection; photos list live from then on. |
| POST | `/gallery/collections/photos` | `@Can('gallery.manage')` | Create by importing the Photos pick: `title`, `eventDate?`, `sortOrder?`, `pendingId`. Synchronous import (per-item failures skipped); returns the collection plus `{ imported, skipped }`. |
| POST | `/gallery/collections/:id/drive` | `@Can('gallery.manage')` | Re-link an existing collection to a newly authorized Drive folder (`pendingId`, `driveFolderId`, `driveFolderName`); the replaced token is discarded. |
| PATCH | `/gallery/collections/:id` | `@Can('gallery.manage')` | Update title/date/sortOrder/published/cover (folder changes go through `:id/drive`). |
| DELETE | `/gallery/collections/:id` | `@Can('gallery.manage')` | Remove the collection (cascades to its items; photos at Google untouched; the stored token is discarded). |
| POST | `/gallery` | `@Can('gallery.manage')` | Legacy multipart upload (no admin UI). |
| PATCH | `/gallery/:id` | `@Can('gallery.manage')` | Legacy item update. |
| DELETE | `/gallery/:id` | `@Can('gallery.manage')` | Legacy item delete (GCS object left in place). |

---

## academic-years

`academic-years/academic-years.controller.ts` + `academic-years.service.ts`. Tracks the association's academic-year cycles and which one is currently active; drives dues-config validity windows.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| POST | `/academic-years` | `@Roles(ADMIN)` — admin-only forever | Create (`name` must match `YYYY/YYYY`, unique). |
| GET | `/academic-years` | ADMIN, PATRON | List all. |
| GET | `/academic-years/active` | any authenticated | Currently active year. |
| PATCH | `/academic-years/:id/activate` | `@Roles(ADMIN)` | Activates one year and deactivates all others, inside a transaction. **Activation never touches executive terms** — handover is the explicit `POST /executives/end-current-terms` action. |

Controller-level `@UseGuards(JwtAuthGuard, RolesGuard)` — **every route requires authentication**, even the "active" lookup (unlike most other reference-data GETs in this API, which tend to be public).

**Scheduled job**: `AcademicYearsService.handleAutomatedAcademicYearRollover()` is a `@Cron('0 0 1 9 *')` job (`@nestjs/schedule`) — runs at midnight on September 1st each year. It auto-creates and activates the next `YYYY/YYYY` academic year if not already present. Like manual activation, it **never ends executive terms** — real handovers lag the academic calendar (elections happen weeks into the new session), so ending terms is always a deliberate human action.

---

## dues-config

`dues-config/dues-config.controller.ts` + `dues-config.service.ts`. Configures the expected fee amount per `(academicYear, itemName)` pair (`BillConfiguration` model) — this is what `payments.service.ts` looks up to decide FULL vs PARTIAL status.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/dues-config` | `@Can('bills.manage')` | Create a fee item for the **currently active** academic year. |
| GET | `/dues-config` | **none** (public by design — the anonymous `/pay` page fetches pricing here) | List/search/filter (`search`, `year`, `isActive`). |
| GET | `/dues-config/active` | any authenticated | The currently active config row (member portal bill list). |
| GET | `/dues-config/:year` | `@Can('bills.manage')` | All configs for a given year. |
| PATCH | `/dues-config/:year/:itemName` | `@Can('bills.manage')` | Update amount/name — composite key via two path params. |
| DELETE | `/dues-config/:year/:itemName` | `@Can('bills.manage')` | Delete. |

**Note**: `GET /dues-config` stays fully public on purpose — the anonymous public payment portal reads active pricing from it pre-auth (it is load-bearing, not an oversight).

**Business rule**: `update`/`remove` call `validateIsCurrentYear()`, which throws `ForbiddenException` if the target config's `year` isn't the currently active `AcademicYear.name` — dues configs for past years are effectively locked. `findAll`/`create` also call `syncDatabaseActiveStatus()`, which flips `BillConfiguration.isActive` to match whichever year is currently active, self-healing if the active academic year changed since the row was created.

`CreateDuesConfigDto`: `itemName` (e.g. `"Membership Dues"`), `amount` (positive number). `year` is not client-supplied — it's always taken from the active `AcademicYear`.

---

## settings

`settings/settings.controller.ts` + `settings.service.ts`. Generic key/value store (`SystemSetting`) used for org info (name/address/phone/email/website — read by the receipt generator) and the home-page hero image/stats keys.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/settings` | ADMIN | All settings **except `secret.*` keys** (server-side credentials, e.g. the Google OAuth refresh token). |
| GET | `/settings/:key` | ADMIN | One setting (404 if absent — `secret.*` keys always 404). |
| PUT | `/settings` | ADMIN | Upsert by `key` (`secret.*` keys 404, they are not writable over HTTP). |

Controller-level `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(ADMIN)` — admin-only forever — no public reads, even though `HomeService`/`PaymentsService` read individual values (`getValue()`) internally via direct service injection, bypassing the controller's guard entirely (which is expected — internal service calls don't go through HTTP guards).

`UpdateSettingDto`: `key`, `value` (both trimmed strings).

### Branding catalog (`settings/branding.ts` + `branding.controller.ts`)

The white-label configuration: 28 fields under the `brand.` prefix, stored as ordinary
`SystemSetting` rows but validated against a catalog rather than being free key/value.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/branding` | `@Public()` | Resolved branding — catalog defaults overlaid with whatever is configured. Always complete. Public because the marketing site, login page and receipt verification all render before anyone authenticates. |
| GET | `/branding/fields` | ADMIN | The catalog itself (labels, types, groups, defaults, font/select options), so the admin UI renders the real fields instead of hardcoding them. |
| PUT | `/branding` | ADMIN | Bulk update, body `{ values: Record<string,string> }`. |
| POST | `/branding/upload` | ADMIN | Logo/favicon/OG image upload to GCS. |

Field groups: `identity`, `seo`, `contact`, `color`, `typography`, `shape`.

Validation is per-`type` and runs on **every** field before **anything** is written, so one bad
colour cannot leave an association half-rebranded:

- `color` — plain 6-digit hex only. These are interpolated into a CSS custom property served to
  every visitor, so anything looser could smuggle arbitrary CSS into the page.
- `font` — must be one of the families bundled at build time (`DISPLAY_FONTS` / `BODY_FONTS`).
  Fonts cannot be fetched at runtime (see `docs/design.md`), so an arbitrary family is rejected
  rather than silently falling back.
- `select` — must be one of the field's own `options`. Used by `brand.radius` and `brand.theme`.
- `url` — a site-relative path or an `http(s)` URL; `javascript:`/`data:` are rejected because the
  value ends up in an `href`/`src` on every page.
- `text` / `longtext` — length-capped (200 / 600).

An empty stored value means "unset" and falls through to the default, which is why blanking a field
restores it rather than rendering nothing.

**The defaults are the original deployment's values on purpose.** That deployment has no `brand.*`
rows at all, so neutering them would rebrand a live site. The consequence is that a *new*
association inherits that identity until someone fills in Settings → Association Info — the
documented first step of standing up a deployment (root `README.md`, "First-run configuration").

---

### Transactional email (`mail/`)

`MailService` posts to Brevo's HTTP API and is `@Global()`. Beyond `send(to, subject, html)` it
exposes **`sendBranded(to, build)`**, which resolves the branding catalog once and hands it to a
template builder in `mail/templates.ts` (`passwordResetEmail`, `accountInviteEmail`). One read
serves both the body and the sender name, and callers never reach for `SettingsService` just to put
the right association name in a subject line.

- `MAIL_FROM` only has to carry the **verified address**; the display name defaults to the
  configured brand name, so rebranding doesn't need a redeploy. A name written explicitly into
  `MAIL_FROM` still wins.
- Everything interpolated into a template goes through an HTML escaper — display names and roles
  originate with users.
- If the branding read fails, the email is logged and **still sent, unbranded**: a reset link the
  user is waiting on must not be lost to a settings query.

---

## reports

`reports/reports.controller.ts` + `reports.service.ts`. Read-only/export endpoints for members, payments, and a combined summary — overlaps in purpose with `payments.exportPaymentsToExcel` but is a separate, simpler unencrypted export path (no password protection on the workbook, unlike `payments/export`).

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/reports/members` | `@Can('reports.view')` | All members incl. `guardian` relation, JSON. |
| GET | `/reports/payments` | `@Can('reports.view')` | All payments incl. `member`/`recordedBy`, JSON. |
| GET | `/reports/summary` | `@Can('reports.view')` | Org-wide counts: members/active/alumni/payments/events/announcements. |
| GET | `/reports/members/export` | `@Can('reports.view')` | `.xlsx` download, optional `type`/`value` filter (`CATEGORY`\|`DEPARTMENT`\|`LEVEL`\|`PROGRAMME`) and `filename`. |
| GET | `/reports/export/payments` | `@Can('reports.view')` | `.xlsx` download of all payments. |

Entire module gated `@Can('reports.view')` at class level.

---

## storage (no controller)

`storage/storage.service.ts` — `StorageService.uploadFile(file, folder)` uploads a Multer in-memory buffer to Google Cloud Storage (`@google-cloud/storage`), returning a public `https://storage.googleapis.com/{bucket}/{folder}/{uuid}{ext}` URL; `uploadBuffer(buffer, contentType, originalName, folder)` is the same write for bytes that never were a Multer file (used by the gallery's Google Photos import). `uploadImageWithThumbnail(buffer, contentType, originalName, folder)` additionally generates a 640px AVIF thumbnail via `sharp` into `{folder}/thumbs/` and returns `{ imageUrl, thumbnailUrl }` — best-effort: GIFs are skipped (animation would be lost) and generation failures return `thumbnailUrl: null`; every gallery upload/import path uses it, and readers fall back to `imageUrl`. `uploadOptimizedImage(buffer, contentType, originalName, folder, width, quality?)` stores a *single* resized AVIF rendition instead of the original (same GIF/failure fallback, then the original bytes are stored) — used by the hero-image endpoints (~2000px) and spotlight portraits (~800px), which never need the full original back. Bucket name from `GCS_BUCKET_NAME`; credentials are picked up automatically from the Cloud Run service account in production, or `GOOGLE_APPLICATION_CREDENTIALS`/`gcloud auth application-default login` locally. `image-upload.options.ts` defines the shared Multer `fileFilter` (JPEG/PNG/GIF/WEBP only, 5MB max) reused by both the member-photo and hero-image upload endpoints. This module has no controller of its own — it's consumed by `members`, `home`.

## prisma (no controller)

`prisma/prisma.service.ts` — thin `PrismaClient` wrapper implementing `OnModuleInit`/`OnModuleDestroy` for connection lifecycle. Exported globally via the `@Global()` `PrismaModule`.

## app (root)

`app.controller.ts` — `GET /api` (root health/status check), backed by `app.service.ts`. No guard.

---

## Summary of unguarded (fully public) endpoints

> Also public, added with the white-label work: `GET /branding` (every page renders before
> auth) and `GET /programmes` (the registration form's dropdown). The latter recognises an
> admin via `OptionalJwtAuthGuard` so `?includeInactive=true` stays gated.

- `POST /auth/register`, `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password` — necessarily public (pre-auth flows).
- `GET /members/:identifier` — public via `OptionalJwtAuthGuard`, response redacted for non-privileged/anonymous callers.
- `GET /payments/verify/:receiptNumber` — public by design (QR-code target), rate-limited to 5/min.
- `POST /payments/initialize`, `POST /payments/webhook` — public by design (checkout + signed webhook).
- `GET /home/stats`, `GET /home/hero-image`, `GET /home/hero-images` — public homepage data.
- `GET /opportunities/published`, `GET /spotlights/published`, `GET /gallery` — public homepage/content feeds.
- `GET /positions`, `GET /positions/:title` — public reference data.
- `GET /executives`, `GET /executives/years`, `GET /executives/:identifier` — public reference data.
- `GET /events`, `GET /events/upcoming`, `GET /events/past`, `GET /events/:id` — public reference data.
- `GET /announcements/published` — public feed.
- `GET /dues-config` — public by design: the anonymous `/pay` portal fetches active pricing from it pre-auth. (`/dues-config/active` now requires authentication; `/dues-config/:year` requires `bills.manage`.)
