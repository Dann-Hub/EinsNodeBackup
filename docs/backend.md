# Backend Reference

Module-by-module reference for `backend/src/`. For high-level architecture, tech stack, local setup, and Cloud Run deployment see the root `README.md` — this document only covers what's visible by reading the actual controllers and services: routes, guards, request/response shapes, and cross-cutting wiring.

All routes are mounted under the global prefix `/api` (set in `main.ts`).

## Authentication and authorization

- **Strategy**: `backend/src/auth/jwt.strategy.ts` — Passport JWT strategy (`passport-jwt`). The token is read **only from the `access_token` HTTP-only cookie** (`ExtractJwt.fromExtractors` reads `request.cookies['access_token']`); there is no `Authorization: Bearer` header support in this strategy.
- **Login** (`POST /api/auth/login`) sets the cookie: `httpOnly: true`, `secure` = `true` in production, `sameSite` = `none` in production / `lax` in development, `maxAge: 3600000` (1 hour), `path: /`. The signed JWT itself is issued with a 7-day expiry (`backend/src/auth/auth.module.ts`, `JwtModule.registerAsync` → `expiresIn: '7d'`) — so the cookie expires (1h) well before the token inside it would (7d); a client that persists the cookie past the browser session won't get one anyway since it's not `Max-Age`-persisted beyond that window.
- **Payload**: `{ sub: userId, email, role, userName }` (`auth/interfaces/jwt-payload.interface.ts`). `JwtStrategy.validate()` maps this to `req.user = { id, email, role, userName }` (`auth/interfaces/auth-user.interface.ts`).
- **Guards**:
  - `JwtAuthGuard` (`auth/jwt-auth.guard.ts`) — extends Passport's `AuthGuard('jwt')`. It checks a reflector key `isPublic` to allow bypassing the check, but **no `@Public()` decorator exists anywhere in the codebase that sets this key** — so in practice this guard always enforces JWT auth wherever it's applied. It is applied **per-controller or per-route via `@UseGuards(...)`, not globally** — routes with no `@UseGuards(JwtAuthGuard, ...)` are unauthenticated by default (see "Public endpoints" callouts per module below).
  - `OptionalJwtAuthGuard` (`auth/optional-jwt-auth.guard.ts`) — runs the JWT strategy if a cookie is present but never rejects the request; used where a route must stay reachable anonymously but should recognize a logged-in caller when there is one (e.g. `GET /members/:identifier`).
  - `RolesGuard` (`auth/roles.guard.ts`) — reads roles set via `@Roles(...)` (`auth/roles.decorator.ts`, metadata key `roles`) and checks `request.user.role` against them. No `@Roles` metadata = allow any authenticated caller. Always paired with `JwtAuthGuard` in `@UseGuards(JwtAuthGuard, RolesGuard)`.
  - `ThrottlerGuard` (`@nestjs/throttler`) — registered globally in `app.module.ts` as `ThrottlerModule.forRoot([{ ttl: 60000, limit: 20 }])`, but **only enforced on routes that explicitly opt in** with `@UseGuards(ThrottlerGuard)` + `@Throttle(...)` (currently just `GET /payments/verify/:receiptNumber`, limited to 5 req/min). It is not applied globally.
- **Roles enum** (`UserRole` in `schema.prisma`): `SUPER_ADMIN`, `ADMIN`, `PATRON`, `MEMBER`.
- **`@CurrentUser()`** (`auth/current-user.decorator.ts`) — param decorator that pulls `request.user` (optionally a single field via `@CurrentUser('id')`); returns `null` if used on a route without `JwtAuthGuard`.
- **No global guards/interceptors/pipes are registered in `app.module.ts`.** `main.ts` registers:
  - `helmet()` middleware
  - `cookieParser()` middleware
  - `app.enableCors({ origin: CORS_ORIGIN, credentials: true, methods: 'GET,HEAD,PUT,PATCH,POST,DELETE' })`
  - Global prefix `api`
  - Global `ValidationPipe({ whitelist: true, transform: true })` — this is the only global cross-cutting piece; there is no global `JwtAuthGuard`, no global exception filter, no global logging interceptor.
  - `rawBody: true` on `NestFactory.create` — needed so the Paystack webhook can HMAC-verify the exact request bytes (see Payments module).
- `PrismaModule` is `@Global()` (`prisma/prisma.module.ts`), so `PrismaService` is injectable anywhere without re-importing the module.

---

## auth

`backend/src/auth/auth.controller.ts` + `auth.service.ts`. Handles registration, login/logout, password reset, and self password change. Publishes real-time dashboard updates on register/login via `DashboardGateway.emitAdminUpdate()`.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/auth/register` | none (public) | Creates or claims a `Member` + `User` in one transaction. |
| POST | `/auth/login` | none (public) | Verifies credentials, sets the `access_token` cookie, returns `{ user }`. |
| POST | `/auth/logout` | `JwtAuthGuard` | Clears the cookie, audit-logs the logout. |
| GET | `/auth/me` | `JwtAuthGuard` | Returns the decoded `AuthUser` from the JWT (no DB round-trip). |
| POST | `/auth/forgot-password` | none (public) | Generates a reset token; always returns a generic success message (anti-enumeration). Token is currently only `console.log`'d, not emailed. |
| POST | `/auth/reset-password` | none (public) | Consumes a valid, non-expired `resetToken`. |
| PATCH | `/auth/update-password` | `JwtAuthGuard` | Changes password for the logged-in user; requires current password. |

**register** (`RegisterDto`): `identifier` (index number or `UA...` reference number), `email`, `password` (strong-password rules: 8+ chars, upper/lower/number/symbol), `phone`, `memberDetails: { firstName, lastName, otherNames?, gender, dateOfBirth, department, programme, level, yearAdmitted }`. Business logic: upserts the `Member` row by identifier and the `User` row by email inside a `$transaction`. Guards against identifier-squatting: if the `Member` row for that identifier is already claimed by a `User`, returns 409; if unclaimed but has a known email/phone on file, the supplied email/phone must match it before the account can attach.

**login** (`LoginDto`: `email`, `password`) → `{ user: { id, email, role, userName, memberId } }`, sets cookie.

**Public-by-design endpoints**: `register`, `login`, `forgot-password`, `reset-password` — all necessarily reachable pre-authentication.

---

## members

`members/members.controller.ts` + `members.service.ts`. CRUD for `Member` records, self-service profile lookup, bulk Excel import, and photo upload to GCS.

| Method | Path | Guard/Roles | Purpose |
|---|---|---|---|
| POST | `/members` | `JwtAuthGuard, RolesGuard` — SUPER_ADMIN, ADMIN | Create a member. |
| GET | `/members` | SUPER_ADMIN, ADMIN | Paginated/filterable list (`page`, `limit`, `search`, `programme`, `department`, `level`, `membershipStatus`). |
| GET | `/members/:identifier` | `OptionalJwtAuthGuard` (public-reachable) | Look up by index/reference number. See redaction note below. |
| PATCH | `/members/:identifier` | SUPER_ADMIN, ADMIN | Partial update (`UpdateMemberDto` = `PartialType(CreateMemberDto)`). |
| DELETE | `/members/:identifier` | SUPER_ADMIN, ADMIN | Hard delete. |
| GET | `/members/:identifier/payments` | SUPER_ADMIN, ADMIN | Payment history + totals summary for one member. |
| GET | `/members/me/profile` | `JwtAuthGuard` (any role) | Returns the calling user's own linked `Member` record. |
| POST | `/members/bulk-upload` | SUPER_ADMIN, ADMIN | Excel (`.xlsx`/`.xls`) import via `FileInterceptor('file')`. |
| POST | `/members/:identifier/photo` | SUPER_ADMIN, ADMIN, **MEMBER** | Uploads a photo to GCS under `member-photos/`. |

**CreateMemberDto**: `firstName`, `lastName` (2-50 chars), `otherNames?`, `email?`, `phone?`/`whatsappNumber?` (`IsPhoneNumber('GH')`), `indexNumber?`/`referenceNumber?` (5-20 chars), `department?`, `programme?`, `level?`, `memberCategory?` (enum `FRESHER|CONTINUING|ALUMNI`, otherwise auto-derived from `level` — levels containing 200-600 become `CONTINUING`, else `FRESHER`).

**`GET /members/:identifier` redaction logic** (`findOneForRequest`): the underlying `findOne()` always returns the full record. This wrapper cuts it down to `{ id, firstName, lastName, otherNames, indexNumber, referenceNumber, programme, level, hasUserAccount }` **unless** the caller is `SUPER_ADMIN`/`ADMIN`, or the member hasn't yet claimed a user account — this keeps the endpoint usable by the public payment portal and self-registration flow while hiding DOB/phone/address/etc. from anyone looking up a member who already has an account.

**Quirk**: `POST /members/:identifier/photo` allows role `MEMBER`, but the service performs no ownership check — any authenticated MEMBER can upload a photo to any member's `:identifier`, not just their own.

**Bulk upload**: reads column headers dynamically (order-independent) via ExcelJS; per-row `firstName`/`lastName` required; auto-derives `memberCategory`; returns `{ message, results: { totalAttempted, successful, failed }, errors: [{ rowNumber, student, reason }] }`.

---

## payments

`payments/payments.controller.ts` + `payments.service.ts` + `paystack.service.ts`. Records dues/donation payments, generates PDF receipts with QR verification, bulk Excel import/export, and Paystack online-payment integration (initialize + webhook).

| Method | Path | Guard/Roles | Purpose |
|---|---|---|---|
| POST | `/payments` | SUPER_ADMIN, ADMIN, MEMBER | Record a manual/offline payment. |
| GET | `/payments` | SUPER_ADMIN, ADMIN | Filtered, paginated list. |
| GET | `/payments/summary` | SUPER_ADMIN, ADMIN | Revenue totals for the current academic year + optional date-range filter. |
| GET | `/payments/:identifier/receipt` | SUPER_ADMIN, ADMIN, **MEMBER** | Streams a PDF receipt (see quirk below). |
| GET | `/payments/verify/:receiptNumber` | **none** — `ThrottlerGuard`, 5 req/min | Public receipt verification (this is what the QR code on the PDF links to). |
| GET | `/payments/export` | SUPER_ADMIN, ADMIN | Excel export, password-protected, of payments/debtors by `exportType`. |
| GET | `/payments/bulk-template` | SUPER_ADMIN, ADMIN | Downloads the Excel template for bulk payment upload. |
| POST | `/payments/bulk-upload` | SUPER_ADMIN, ADMIN | Bulk-creates payments from an uploaded Excel file; each row is its own transaction. |
| GET | `/payments/debtors` | SUPER_ADMIN, ADMIN | Members owing on a given `academicYear`/`paymentType`. |
| GET | `/payments/history/:identifier` | SUPER_ADMIN, ADMIN, MEMBER | A member's payment history — **MEMBER callers are restricted to their own record** (`member.userId !== user.id` → 403). |
| POST | `/payments/initialize` | **none** (public) | Starts a Paystack checkout session; usable by anonymous public-portal payers. |
| POST | `/payments/webhook` | **none** (public, HMAC-verified) | Paystack `charge.success` webhook; records the payment server-side. |

**Quirk — inconsistent IDOR protection**: `findMemberHistoryByIdentifier` (`GET /payments/history/:identifier`) explicitly checks that a `MEMBER` caller can only view their own history (recent fix, per repo history). `downloadReceipt`/`generateReceipt` (`GET /payments/:identifier/receipt`) has **no equivalent check** — any authenticated MEMBER can fetch the PDF receipt for any other member's identifier or any receipt number, since `generateReceipt()` looks the payment up purely by the path param with no ownership comparison against the caller.

**CreatePaymentDto**: `memberIdentifier`, `academicYear`, `amount` (positive number), `paymentType` (free string, e.g. `"DUES"`, `"DONATION"`), `paymentMethod` (free string), `paymentChannel?`, `purpose?`, `transactionReference?`, `notes?`.

**Payment status calculation**: on create, the service looks up the `BillConfiguration` for `(paymentType, academicYear)` to find the expected amount, sums prior payments for that member/type/year, and sets `paymentStatus` to `FULL` if the running total meets/exceeds the expected amount, else `PARTIAL`. If no `BillConfiguration` exists for that type/year, the request is rejected with 400.

**Receipt numbers**: format `{prefix}MM-NNNNNN-YYYY-XXXXXX` where `NNNNNN` comes from a real Postgres sequence (`payment_receipt_seq`, via `nextval()`) to avoid collisions under concurrent inserts, and `XXXXXX` is 3 random bytes of hex — added specifically so the public verify endpoint's ID space isn't sequentially walkable. Paystack-recorded payments get an `ONL-` prefix.

**`GET /payments/verify/:receiptNumber`** — public and rate-limited by design; returns `{ valid: false }` if not found, or `{ valid: true, receiptNumber, member, amount, paymentDate, academicYear, paymentType, identifier }` if found. This is the exact URL embedded in the receipt PDF's QR code (`${FRONTEND_URL}/verify-receipt-qrcode/{receiptNumber}`).

**Receipt PDF** (`generateReceipt`): built with PDFKit, A5 page size, watermarked with the org name, owner-password-protected (`process.env.FILE_PASSWORD`) with printing allowed but copy/edit/annotate disabled, includes a QR code (via the `qrcode` package) linking to the verify endpoint, and a decorative "vector security mesh" of near-invisible strokes plus invisible masking rectangles over each field to deter copy-paste/OCR tampering.

**Paystack flow**: `POST /payments/initialize` calls `PaystackService.initialize()` (Paystack's `/transaction/initialize` REST API), embedding `memberIdentifier`, `paymentType`, `academicYear`, `purpose`, `userId` in `metadata`, and returns Paystack's `{ authorization_url, access_code, reference }`. `POST /payments/webhook` verifies `x-paystack-signature` via HMAC-SHA512 over the **raw** request body (`req.rawBody`, enabled by `rawBody: true` in `main.ts` — required because re-serializing the parsed JSON body would not reliably reproduce the exact bytes Paystack signed) using `crypto.timingSafeEqual`, then on `charge.success` creates the `Payment` row. The webhook resolves which `User` "owns" the payment in priority order: the `User` linked to the `Member`, else a `User` matching the payer's email, else falls back to the first `SUPER_ADMIN` user — and throws if none of those exist.

---

## dashboard

`dashboard/dashboard.controller.ts` + `dashboard.service.ts` + `dashboard.gateway.ts`. Aggregated admin statistics, plus the Socket.io gateway used for live-updating the frontend dashboard. Entire REST controller is `SUPER_ADMIN`/`ADMIN` only.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/dashboard/statistics` | SUPER_ADMIN, ADMIN | Member counts, revenue totals, dues status breakdown, top donors, recent transactions, breakdowns by level/department/programme/category. |
| GET | `/dashboard/revenue-by-month` | ADMIN | 12-month revenue array. |
| GET | `/dashboard/member-growth` | ADMIN | 12-month new-member-count array. |
| GET | `/dashboard/payment-breakdown` | ADMIN | Dues vs. donation payment counts. |

Controller-level guard: `@UseGuards(JwtAuthGuard, RolesGuard)` on the class; `statistics` is open to both SUPER_ADMIN and ADMIN, the other three are ADMIN-only (comment in source notes this could be relaxed per-method).

### WebSocket gateway (`DashboardGateway`)

Namespace: `/dashboard` (Socket.io), CORS restricted to `CORS_ORIGIN`, credentials enabled. This gateway defines **outbound emit helpers only** — it has no `@SubscribeMessage` handlers, i.e. it doesn't listen for any client-sent events; it's injected into other modules' services/controllers purely to broadcast after a write.

| Event | Emitted by | Payload | Meaning |
|---|---|---|---|
| `dashboard_updated:{userId}` | `emitUserUpdate(userId)` | none | A specific user's own data changed (e.g. their payment/profile was updated). Called from payments, users. |
| `admin_dashboard_updated` | `emitAdminUpdate()` | none | Aggregate admin stats changed (new member/payment/user/etc.). Called from nearly every write path across auth, members, payments, users, positions, executives, events, announcements, academic-years, dues-config, home. |
| `global_dashboard_updated` | `emitGlobalUpdate()` | none | Public-facing data changed (announcements, events, positions, home hero image, academic year rollover, dues config). |

Clients are expected to connect to the `dashboard` namespace and listen for these three event names; none carry a payload beyond (for the user-scoped one) the room/event name itself encoding the user id.

---

## home

`home/home.controller.ts` + `home.service.ts`. Backs the public homepage's stats strip and hero image; hero image is stored via `SystemSetting` rows, not a dedicated table.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| GET | `/home/stats` | none (public) | `{ memberCount, chapterCount, foundingYear }` — `chapterCount`/`foundingYear` come from `SystemSetting` keys `CHAPTER_COUNT`/`FOUNDING_YEAR`, `memberCount` is a live `Member` count. |
| GET | `/home/hero-image` | none (public) | `{ url }` from `SystemSetting` key `HERO_IMAGE_URL`. |
| POST | `/home/hero-image` | `JwtAuthGuard, RolesGuard` — SUPER_ADMIN, ADMIN | Uploads a new hero image (`FileInterceptor('image', imageUploadOptions)`) to GCS `hero-images/` and updates the setting. Emits `admin_dashboard_updated` + `global_dashboard_updated`. |

---

## audit-logs

`audit-logs/audit-logs.controller.ts` + `audit-logs.service.ts`. Read-only query interface over the `AuditLog` table; `createLog()` is called internally by nearly every other service (not exposed as its own write endpoint).

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/audit-logs` | SUPER_ADMIN, ADMIN | Paginated, filterable (`action`, `entity`, free-text `search` over description/userEmail/userName) log listing, newest first. |

Controller-level guard: `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(SUPER_ADMIN, ADMIN)`.

`AuditLogsService.createLog()` records `action`, `entity`, `entityId?`, `description?`, IP (`x-forwarded-for` first hop, else socket address), user agent, `beforeState`/`afterState` JSON snapshots, and resolves the actor's identity with a fallback chain: authenticated `user` → `fallbackMember` (used for anonymous/public-portal actions like Paystack payments) → `'SYSTEM/PUBLIC'` / `'Anonymous Web User'`.

---

## users

`users/users.controller.ts` + `users.service.ts`. Admin management of `User` accounts (role changes, member-linking, deletion) — distinct from `members`, which manages the underlying person records.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/users` | SUPER_ADMIN | Paginated list of users (safe projection). |
| GET | `/users/:id` | SUPER_ADMIN | Single user. |
| PATCH | `/users/:id` | SUPER_ADMIN | Update `email`/`role`/`memberId`. |
| DELETE | `/users/:id` | SUPER_ADMIN | Delete a user. |

Entire controller is gated `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(SUPER_ADMIN)` — the most restrictive module in the API.

**Security note**: `findAll`/`findOne`/`update`/`remove` all use an explicit `SAFE_USER_SELECT` Prisma projection (`id, email, userName, role, memberId, photoUrl, createdAt, updatedAt`) — the bcrypt `password` hash is never selected into the response. A code comment notes this replaced an earlier version that returned the full row.

**UpdateUserDto**: `email?`, `role?` (`UserRole` enum), `memberId?`.

---

## positions

`positions/positions.controller.ts` + `positions.service.ts`. Reference data for executive-committee titles (e.g. "President").

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/positions` | SUPER_ADMIN, ADMIN | Create (title must be unique). |
| GET | `/positions` | none (public) | List all, alphabetical. |
| GET | `/positions/:title` | none (public) | Case-insensitive lookup by title. |
| PATCH | `/positions/:title` | SUPER_ADMIN, ADMIN | Update. |
| DELETE | `/positions/:title` | SUPER_ADMIN, ADMIN | Delete. |

`CreatePositionDto`: `title` (2-100 chars, unique), `description?` (0-500 chars).

---

## executives

`executives/executives.controller.ts` + `executives.service.ts`. Assigns `Member`s to `Position`s for a term (start/end date, current flag).

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/executives` | SUPER_ADMIN, ADMIN | Create a term; resolves the member by index/reference number, rejects if that member already has an executive record (no multi-term support currently — one active `Executive` row per member, enforced at creation only). |
| GET | `/executives?current=true` | none (public) | List all, or only `isCurrent: true` — used by the public homepage. |
| GET | `/executives/:identifier` | none (public) | Lookup by the member's index/reference number. |
| PATCH | `/executives/:identifier` | SUPER_ADMIN, ADMIN | Update. |
| DELETE | `/executives/:identifier` | SUPER_ADMIN, ADMIN | Remove. |

`CreateExecutiveDto`: `memberIdentifier`, `positionId` (UUID), `startDate` (ISO date), `endDate?`, `isCurrent?`.

---

## events

`events/events.controller.ts` + `events.service.ts`. Association events/meetings calendar.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/events` | SUPER_ADMIN, ADMIN | Create. |
| GET | `/events` | none (public) | List all. |
| GET | `/events/upcoming` | none (public) | `startDate >= now`. |
| GET | `/events/past` | none (public) | `startDate < now`. |
| GET | `/events/stats` | SUPER_ADMIN, ADMIN | `{ totalEvents, upcomingEvents, pastEvents, thisMonthEvents }`. |
| GET | `/events/:id` | none (public) | Single event (`ParseUUIDPipe` validates `id`). |
| PATCH | `/events/:id` | SUPER_ADMIN, ADMIN | Update. |
| DELETE | `/events/:id` | SUPER_ADMIN, ADMIN | Delete. |

`CreateEventDto`: `title` (3-100 chars), `description?` (0-500), `venue?`, `startDate` (ISO date, required), `endDate?`.

---

## announcements

`announcements/announcements.controller.ts` + `announcements.service.ts`. Simple published/draft announcement feed.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/announcements` | SUPER_ADMIN, ADMIN | Create. |
| GET | `/announcements` | SUPER_ADMIN, ADMIN | List **all**, including unpublished drafts. |
| GET | `/announcements/published` | none (public) | List only `published: true` — used by the homepage. |
| GET | `/announcements/:id` | SUPER_ADMIN, ADMIN, MEMBER, PATRON (i.e. any authenticated role) | Single announcement, regardless of published state. |
| PATCH | `/announcements/:id` | SUPER_ADMIN, ADMIN | Update. |
| DELETE | `/announcements/:id` | SUPER_ADMIN, ADMIN | Delete. |

`CreateAnnouncementDto`: `title`, `content`, `published?` (defaults `true` at the DB level).

---

## academic-years

`academic-years/academic-years.controller.ts` + `academic-years.service.ts`. Tracks the association's academic-year cycles and which one is currently active; drives dues-config validity windows.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| POST | `/academic-years` | SUPER_ADMIN, ADMIN | Create (`name` must match `YYYY/YYYY`, unique). |
| GET | `/academic-years` | SUPER_ADMIN, ADMIN | List all. |
| GET | `/academic-years/active` | SUPER_ADMIN, ADMIN, MEMBER, PATRON | Currently active year. |
| PATCH | `/academic-years/:id/activate` | SUPER_ADMIN, ADMIN | Activates one year and deactivates all others, inside a transaction. |

Controller-level `@UseGuards(JwtAuthGuard, RolesGuard)` — **every route requires authentication**, even the "active" lookup (unlike most other reference-data GETs in this API, which tend to be public).

**Scheduled job**: `AcademicYearsService.handleAutomatedAcademicYearRollover()` is a `@Cron('1 16 1 7 *')` job (`@nestjs/schedule`) — note the cron string is `minute hour day month *`, so this runs at **16:01 on July 1st** each year (the inline comment claims "midnight on September 1st," which does not match the actual cron expression). It auto-creates and activates the next `YYYY/YYYY` academic year if not already present, then emits `admin_dashboard_updated` + `global_dashboard_updated`.

---

## dues-config

`dues-config/dues-config.controller.ts` + `dues-config.service.ts`. Configures the expected fee amount per `(academicYear, itemName)` pair (`BillConfiguration` model) — this is what `payments.service.ts` looks up to decide FULL vs PARTIAL status.

| Method | Path | Guard | Purpose |
|---|---|---|---|
| POST | `/dues-config` | `JwtAuthGuard, RolesGuard` — SUPER_ADMIN, ADMIN | Create a fee item for the **currently active** academic year. |
| GET | `/dues-config` | **none** | List/search/filter (`search`, `year`, `isActive`). |
| GET | `/dues-config/active` | **none** | The currently active config row. |
| GET | `/dues-config/:year` | **none** | All configs for a given year. |
| PATCH | `/dues-config/:year/:itemName` | SUPER_ADMIN, ADMIN | Update amount/name — composite key via two path params. |
| DELETE | `/dues-config/:year/:itemName` | SUPER_ADMIN, ADMIN | Delete. |

**Quirk**: all three GET routes are commented out (`// @Roles(...)`) with **no `@UseGuards` on those methods and no controller-level guard** — meaning fee amounts for every academic year (`GET /dues-config`, `/dues-config/active`, `/dues-config/:year`) are fully public/unauthenticated, unlike most other admin-configuration reads in this API.

**Business rule**: `update`/`remove` call `validateIsCurrentYear()`, which throws `ForbiddenException` if the target config's `year` isn't the currently active `AcademicYear.name` — dues configs for past years are effectively locked. `findAll`/`create` also call `syncDatabaseActiveStatus()`, which flips `BillConfiguration.isActive` to match whichever year is currently active, self-healing if the active academic year changed since the row was created.

`CreateDuesConfigDto`: `itemName` (e.g. `"Membership Dues"`), `amount` (positive number). `year` is not client-supplied — it's always taken from the active `AcademicYear`.

---

## settings

`settings/settings.controller.ts` + `settings.service.ts`. Generic key/value store (`SystemSetting`) used for org info (name/address/phone/email/website — read by the receipt generator) and the home-page hero image/stats keys.

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/settings` | SUPER_ADMIN, ADMIN | All settings. |
| GET | `/settings/:key` | SUPER_ADMIN, ADMIN | One setting (404 if absent). |
| PUT | `/settings` | SUPER_ADMIN, ADMIN | Upsert by `key`. |

Controller-level `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(SUPER_ADMIN, ADMIN)` — no public reads, even though `HomeService`/`PaymentsService` read individual values (`getValue()`) internally via direct service injection, bypassing the controller's guard entirely (which is expected — internal service calls don't go through HTTP guards).

`UpdateSettingDto`: `key`, `value` (both trimmed strings).

---

## reports

`reports/reports.controller.ts` + `reports.service.ts`. Read-only/export endpoints for members, payments, and a combined summary — overlaps in purpose with `payments.exportPaymentsToExcel` but is a separate, simpler unencrypted export path (no password protection on the workbook, unlike `payments/export`).

| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/reports/members` | SUPER_ADMIN, ADMIN | All members incl. `guardian` relation, JSON. |
| GET | `/reports/payments` | SUPER_ADMIN, ADMIN | All payments incl. `member`/`recordedBy`, JSON. |
| GET | `/reports/summary` | SUPER_ADMIN, ADMIN | Org-wide counts: members/active/alumni/payments/events/announcements. |
| GET | `/reports/members/export` | SUPER_ADMIN, ADMIN | `.xlsx` download, optional `type`/`value` filter (`CATEGORY`\|`DEPARTMENT`\|`LEVEL`\|`PROGRAMME`) and `filename`. |
| GET | `/reports/export/payments` | SUPER_ADMIN, ADMIN | `.xlsx` download of all payments. |

Controller-level `@UseGuards(JwtAuthGuard, RolesGuard)` + `@Roles(SUPER_ADMIN, ADMIN)` — entire module admin-only.

---

## storage (no controller)

`storage/storage.service.ts` — `StorageService.uploadFile(file, folder)` uploads a Multer in-memory buffer to Google Cloud Storage (`@google-cloud/storage`), returning a public `https://storage.googleapis.com/{bucket}/{folder}/{uuid}{ext}` URL. Bucket name from `GCS_BUCKET_NAME`; credentials are picked up automatically from the Cloud Run service account in production, or `GOOGLE_APPLICATION_CREDENTIALS`/`gcloud auth application-default login` locally. `image-upload.options.ts` defines the shared Multer `fileFilter` (JPEG/PNG/GIF/WEBP only, 5MB max) reused by both the member-photo and hero-image upload endpoints. This module has no controller of its own — it's consumed by `members`, `home`.

## prisma (no controller)

`prisma/prisma.service.ts` — thin `PrismaClient` wrapper implementing `OnModuleInit`/`OnModuleDestroy` for connection lifecycle. Exported globally via the `@Global()` `PrismaModule`.

## app (root)

`app.controller.ts` — `GET /api` (root health/status check), backed by `app.service.ts`. No guard.

---

## Summary of unguarded (fully public) endpoints

- `POST /auth/register`, `POST /auth/login`, `POST /auth/forgot-password`, `POST /auth/reset-password` — necessarily public (pre-auth flows).
- `GET /members/:identifier` — public via `OptionalJwtAuthGuard`, response redacted for non-privileged/anonymous callers.
- `GET /payments/verify/:receiptNumber` — public by design (QR-code target), rate-limited to 5/min.
- `POST /payments/initialize`, `POST /payments/webhook` — public by design (checkout + signed webhook).
- `GET /home/stats`, `GET /home/hero-image` — public homepage data.
- `GET /positions`, `GET /positions/:title` — public reference data.
- `GET /executives`, `GET /executives/:identifier` — public reference data.
- `GET /events`, `GET /events/upcoming`, `GET /events/past`, `GET /events/:id` — public reference data.
- `GET /announcements/published` — public feed.
- `GET /dues-config`, `GET /dues-config/active`, `GET /dues-config/:year` — **appears to be an oversight** (guards commented out); exposes fee amounts per year without authentication, inconsistent with every other admin-configuration module (`settings`, `academic-years` even gate their "active" GET).
