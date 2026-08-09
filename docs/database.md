# Database Reference

Reference for `apps/server/prisma/schema.prisma` (PostgreSQL, `prisma-client-js` generator). All models use a UUID primary key (`id String @id @default(uuid())`) unless noted. Field types below are the Prisma scalar types; `?` denotes optional/nullable.

## Enums

| Enum | Values |
|---|---|
| `UserRole` | `ADMIN`, `PATRON`, `MEMBER` — `SUPER_ADMIN` was collapsed into `ADMIN` by migration `20260711120000_permission_system` (the migration rewrites existing rows, then swaps the enum type) |
| `MembershipStatus` | `ACTIVE`, `GRADUATE`, `SUSPENDED`, `DECEASED` |
| `MemberCategory` | `FRESHER`, `CONTINUING`, `ALUMNI` |
| `Gender` | `MALE`, `FEMALE` |
| `PaymentStatus` | `FULL`, `PARTIAL`, `PENDING` |

`PaymentStatus.PENDING` is defined but not written anywhere in the current service code — `payments.service.ts` only ever sets `FULL` or `PARTIAL` (default is `FULL` at the schema level, immediately overwritten by calculated logic on create).

---

## User

Login/account record — separate from `Member` (the person/student record it optionally links to).

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `email` | String | `@unique` |
| `password` | String | bcrypt hash |
| `userName` | String? | display name, synced from member's full name at registration |
| `role` | UserRole | default `MEMBER` |
| `resetToken` | String? | temporary password-reset code |
| `resetTokenExpiry` | DateTime? | reset token validity window |
| `googleId` | String? | `@unique` — Google ID-token `sub`, linked on first "Sign in with Google" (stable across Google email changes) |
| `emailVerifiedAt` | DateTime? | set when mailbox ownership is proven (emailed invite/reset token consumed, or Google attests the email); gates Google auto-link for staff accounts |
| `memberId` | String? | `@unique` FK → `Member.id` |
| `photoUrl` | String? | GCS URL |
| `createdAt` / `updatedAt` | DateTime | auto |

**Relations**:
- `member`: `User.memberId → Member.id`, **one-to-one, optional** (a `User` may or may not have a linked `Member`; `memberId` is unique so at most one `User` per `Member` via this FK direction).
- `recordedPayments`: one-to-many, `Payment[]` via relation name `"RecordedPayments"` — payments this user recorded as staff/admin (`Payment.recordedById`).
- `auditLogs`: one-to-many, `AuditLog[]` (`AuditLog.userId`).

No cascade behavior declared on `User.member` — deleting a `Member` that a `User` points to would need to be handled at the application layer (Prisma default `onDelete: NoAction`/restrict via DB default, not explicitly annotated).

---

## Member

The core person record — a student/professional association member. Can exist without a `User` account (e.g. imported via bulk upload, pending self-registration).

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `indexNumber` | String? | `@unique`; student index number |
| `referenceNumber` | String? | `@unique`; alternate ID for members without an index number (fresh students) |
| `firstName`, `lastName` | String | required |
| `otherNames` | String? | |
| `gender` | Gender? | |
| `dateOfBirth` | DateTime? | |
| `email`, `phone`, `whatsappNumber` | String? | |
| `nationality`, `region`, `hometown`, `residentialAddress` | String? | |
| `department`, `programme`, `level` | String? | |
| `yearAdmitted`, `graduationYear` | Int? | |
| `membershipStatus` | MembershipStatus | default `ACTIVE` |
| `isAlumni` | Boolean | default `false` |
| `guardianId` | String? | FK → `Guardian.id` |
| `userId` | String? | `@unique` — **declared but never written by application code**; see note below |
| `photoUrl` | String? | GCS URL |
| `memberCategory` | MemberCategory | default `FRESHER`; auto-derived server-side from `level` on create/update |
| `createdAt` / `updatedAt` | DateTime | auto |

**Relations**:
- `guardian`: `Member.guardianId → Guardian.id`, many-to-one, optional (many members can share one guardian).
- `user`: implicit back-relation to `User.member` — a `Member` may have one `User` pointing at it (one-to-one via `User.memberId`).
- `executiveTerms`: one-to-many `Executive[]`.
- `employments`: one-to-many `Employment[]`.
- `payments`: one-to-many `Payment[]`.

**Indexes**: `@@index([phone])`, `@@index([indexNumber])`, `@@index([referenceNumber])`, `@@index([lastName, firstName])` — all added for lookup/search performance (member search, identifier resolution used throughout `members`/`payments`/`executives` services).

**Notable quirk**: `Member.userId` is a real unique column in the schema, but it's a **dead/unused field** — the actual `Member`↔`User` link is stored the other way around, on `User.memberId`. A comment in `auth.service.ts` explicitly flags this: *"the FK for this relation lives on User.memberId ... Member.userId is a separate, never-written column, so it can't be used here."* Any code (or future migration) relying on `Member.userId` being populated would be wrong.

---

## Guardian

Parent/guardian contact info, shared across possibly multiple `Member`s (e.g. siblings).

| Field | Type |
|---|---|
| `id` | String (UUID), PK |
| `fullName`, `relationship`, `phone` | String |
| `whatsapp`, `email`, `occupation`, `address` | String? |
| `createdAt` / `updatedAt` | DateTime |

**Relations**: `members`: one-to-many back-reference from `Member.guardianId` — one `Guardian` can be linked from many `Member`s.

---

## Position

Executive-committee title reference data (e.g. "President", "Treasurer") — **and the carrier of permissions**: access attaches to positions, not people.

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID), PK | |
| `title` | String, `@unique` | |
| `description` | String? | |
| `permissions` | String[] | default `[]`; names from the code-defined catalog (`apps/server/src/auth/permissions.ts`), validated at the DTO layer with `@IsIn`. Empty = display-only position (e.g. course reps). Unknown names in the DB are ignored at resolution time. |
| `createdAt` / `updatedAt` | DateTime | |

**Relations**: `executives`: one-to-many `Executive[]`.

A member's effective permissions = the union of `permissions` across all their *current* `Executive` terms (`isCurrent`, `startDate <= now`, `endDate` null or future), resolved per request by `PermissionsService` — never stored on the user or baked into the JWT, so access drops automatically when a term ends.

---

## Executive

A member's term in a given position.

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `memberId` | String | FK → `Member.id`, **`onDelete: Cascade`** |
| `positionId` | String | FK → `Position.id` |
| `startDate` | DateTime | required |
| `endDate` | DateTime? | |
| `isCurrent` | Boolean | default `true` |
| `academicYearId` | String? | FK → `AcademicYear.id`; auto-set to the active academic year on create, nullable for legacy rows |
| `createdAt` / `updatedAt` | DateTime | auto |

**Relations**: many-to-one to `Member`, `Position`, and optionally `AcademicYear`. **Cascade delete**: deleting a `Member` deletes their `Executive` term rows automatically (no cascade declared on the `Position` side — deleting a `Position` with existing `Executive` rows referencing it would fail/require app-level handling).

Service-level business rule (not schema-enforced): `executives.service.ts` keeps **full term history** and allows **concurrent positions** (acting roles during a vacancy); the only creation conflict is a duplicate *current* term for the same member in the same position. The handover action `POST /executives/end-current-terms` flips every current row to `isCurrent: false, endDate: now` in one shot — academic-year activation never does this implicitly.

---

## Employment

A member's post-graduation job history entries (used for alumni tracking).

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `companyName`, `position` | String | required |
| `department`, `location` | String? | |
| `startDate`, `endDate` | DateTime? | |
| `isCurrent` | Boolean | default `true` |
| `memberId` | String | FK → `Member.id`, **`onDelete: Cascade`** |
| `createdAt` / `updatedAt` | DateTime | auto |

No controller/service currently reads or writes this model directly (no `employments` module under `apps/server/src/`) — it exists in the schema but is not yet exposed via the API.

---

## Payment

A single dues/donation/fee transaction.

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `memberId` | String | FK → `Member.id` (no explicit `onDelete`) |
| `amount` | Decimal | `@db.Decimal(10, 2)` |
| `academicYear` | String | free-form label, e.g. `"2024/2025"` — matched against `AcademicYear.name` and `BillConfiguration.year` by string equality, not a real FK |
| `paymentType` | String | free-form, e.g. `"DUES"`, `"DONATION"` — matched against `BillConfiguration.itemName` |
| `paymentMethod` | String | free-form, e.g. `"CASH"`, `"ONLINE"` |
| `paymentStatus` | PaymentStatus | default `FULL`; actually computed server-side |
| `paymentChannel` | String? | e.g. `"OFFLINE"`, or Paystack's channel |
| `purpose` | String? | |
| `receiptNumber` | String? | `@unique`; server-generated |
| `transactionReference` | String? | client/offline reference |
| `transactionId` | String? | Paystack transaction reference |
| `notes` | String? | |
| `metadata` | Json? | for Paystack-recorded split charges, holds `{ split: { gatewayFee, platformShare, subaccountShare, estimated } }` (GHS), computed at record time from Paystack's `fees_split` (or estimated from the subaccount percentage); otherwise unused |
| `recordedById` | String? | FK → `User.id` (relation `"RecordedPayments"`) |
| `paymentAccountId` | String? | FK → `PaymentAccount.id`, `onDelete: SetNull`; which subaccount the charge settled into, stamped at record time from Paystack's `subaccount` payload. Null for manual/offline payments and online rows recorded before the column existed. |
| `paymentDate` | DateTime | default `now()` |
| `createdAt` / `updatedAt` | DateTime | auto |

**Relations**: many-to-one to `Member` (required), `User` (optional, `recordedBy` — who/what recorded it; for Paystack webhook payments this falls back to the first `ADMIN` user — `payments.service.ts` `findFirst({ where: { role: 'ADMIN' } })`), and `PaymentAccount` (optional, `paymentAccount` — the settlement subaccount for split online charges).

**Notable design choice**: `academicYear` and `paymentType` are plain strings, not FKs/enums, matched case-sensitively-except-where-services-lowercase against `BillConfiguration` and `AcademicYear.name` — there is no database-level referential integrity tying a `Payment` to a valid `BillConfiguration` or `AcademicYear`; that consistency is entirely enforced in `payments.service.ts` at write time (rejecting the create if no matching `BillConfiguration` exists).

**Receipt sequence**: receipt numbers are minted from a raw Postgres sequence `payment_receipt_seq` (created via a manual migration, not modeled as a Prisma model) — see `apps/server/src/payments/payments.service.ts`.

---

## PaymentAccount

A Paystack subaccount: an external settlement destination (mobile-money wallet or GhIPSS bank account) that online payments can be split into. Created/updated only through `payment-accounts.service.ts`, which mirrors every write to Paystack's subaccount API.

Key fields: `subaccountCode` (Paystack's `ACCT_…`, `@unique` — the value used when splitting a charge), `businessName`, `settlementBank` (Paystack bank code) + `bankName` (human label resolved once at creation), `accountNumber`/`accountName` (resolve-confirmed, stored for audit), `percentageCharge` (Float, fixed at 5 server-side, never exposed in the UI), `currency` (default `GHS`), `isVerified` (mirrors Paystack's `is_verified`, reconciled on every read — Paystack has no webhook for it), `isActive`, first-class nullable copies of the remaining Paystack payload fields (`paystackId`, `bankId`, `domain`, `product`, `integrationId`, `settlementSchedule`, `managedByIntegration`, `migrated`), `metadata` (raw Paystack response), `createdById` (FK → `User.id`, `SetNull`).

**Relations**: one-to-many to `BillConfiguration` (bills collecting into this account) and `Payment` (charges recorded as split into it). `@@unique([settlementBank, accountNumber, currency])` prevents registering the same destination twice.

---

## Announcement

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `title` | String | |
| `content` | String | `@db.Text` |
| `published` | Boolean | default `true` — acts as a lightweight publish/draft flag rather than a true soft-delete |
| `createdAt` / `updatedAt` | DateTime | auto |

No relations.

---

## Event

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `title` | String | |
| `description` | String? | `@db.Text` |
| `venue` | String? | |
| `startDate` | DateTime | required |
| `endDate` | DateTime? | |
| `createdAt` / `updatedAt` | DateTime | auto |

No relations.

---

## AuditLog

Append-only activity trail written by nearly every service in the app.

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `action` | String | e.g. `CREATE`, `UPDATE`, `DELETE`, `LOGIN`, `PAYMENT_RECEIVED` |
| `entity` | String | e.g. `MEMBER`, `PAYMENT`, `USER` |
| `entityId` | String? | id of the affected row; not a real FK (entities span many tables) |
| `description` | String? | human-readable summary |
| `ipAddress`, `userAgent` | String? | captured from the request |
| `beforeState`, `afterState` | Json? | snapshots for diffing |
| `metadata` | Json? | unused by current service code |
| `userId` | String? | FK → `User.id`, **`onDelete: SetNull`** |
| `userEmail`, `userName` | String? | denormalized copies of the actor's identity, kept even if the `User` row is later deleted |
| `createdAt` | DateTime | default `now()`; **no `updatedAt`** (append-only, never mutated) |

**Cascade note**: `onDelete: SetNull` on `user` — deleting a `User` does not delete their audit history, it just nulls out the FK, while `userEmail`/`userName` (plain strings, not relations) preserve a readable record of who did what even after account deletion. This is the only explicit `onDelete` behavior declared other than `Executive`/`Employment`'s cascades from `Member`.

---

## Programme

The programme/department picklist offered at registration and in the admin member forms
(`GET /programmes`). Association-specific vocabulary, so it is configuration rather than a
hardcoded constant.

| Field | Type |
|---|---|
| `id` | String (UUID), PK |
| `name` | String, `@unique` |
| `department` | String? |
| `sortOrder` | Int, default `0` — ascending, ties broken by `name` |
| `isActive` | Boolean, default `true` |
| `createdAt` / `updatedAt` | DateTime |

`@@index([sortOrder, name])`. No relations — and that is deliberate: `Member.programme` and
`Member.department` stay plain strings, so a member imported from a spreadsheet with a programme
that is later renamed or retired keeps the value they were given rather than losing it to a
foreign key. This table drives dropdowns only.

Retiring (`isActive: false`) is the gentler alternative to deleting: the programme disappears from
the public form but stays visible to admins (`?includeInactive=true`) so it can be re-enabled.

Added by migration `20260808000000_add_programme`.

---

## SystemSetting

Generic key/value store for org configuration (association name/address/contact info used on receipts, home-page hero image URL, chapter count, founding year).

| Field | Type |
|---|---|
| `id` | String (UUID), PK |
| `key` | String, `@unique` |
| `value` | String |
| `createdAt` / `updatedAt` | DateTime |

No relations. Three families of key live here, none schema-enforced:

- **Legacy org info** — `ASSOCIATION_NAME`, `ADDRESS`, `PHONE`, `EMAIL`, `WEBSITE`,
  `HERO_IMAGE_URL`, `CHAPTER_COUNT`, `FOUNDING_YEAR`.
- **`brand.*`** — the white-label branding catalog (28 keys: identity, SEO, contact, colour,
  typography, shape). Unlike the rest, these are *not* free key/value: they are validated against
  the catalog in `settings/branding.ts` on write, and reads fall back to a packaged default per
  field. See `docs/backend.md` → settings → Branding catalog.
- **`secret.*`** — server-side credentials (e.g. a gallery collection's Google refresh token).
  Never returned by the settings controller and not writable over HTTP.

---

## AcademicYear

Tracks each `YYYY/YYYY` cycle and which one is currently active.

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `name` | String | `@unique`, format `YYYY/YYYY` (validated at the DTO layer) |
| `isActive` | Boolean | default `false` |
| `createdAt` | DateTime | default `now()`; **no `updatedAt`** |

No relations (linked to `Payment`/`BillConfiguration` only by matching the `name`/`year` string, not a real FK). Exactly one row is expected to have `isActive: true` at a time — enforced in application code (`activate()` runs `updateMany` to flip all others false inside a transaction before activating the target), not by a DB constraint.

---

## Opportunity

Public opportunities board (scholarships/internships/graduate programmes).

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `title` | String | |
| `category` | `OpportunityCategory` enum | `SCHOLARSHIP` / `INTERNSHIP` / `GRADUATE` |
| `description` | String | |
| `deadline` | DateTime? | published list orders by this, nulls last |
| `link` | String? | external application/details URL |
| `published` | Boolean | default `true` |
| `createdAt` / `updatedAt` | DateTime | auto |

---

## Spotlight

Homepage feature blocks (patron, personality of the week). **One row per type** — `type` is `@unique` and writes are upserts.

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `type` | `SpotlightType` enum | `PATRON` / `PERSONALITY`, unique |
| `name` / `title` | String | person + role line |
| `body` | String | paragraphs separated by blank lines |
| `photoUrl` | String? | GCS `spotlights/` upload |
| `published` | Boolean | default `true` |
| `createdAt` / `updatedAt` | DateTime | auto |

---

## GalleryCollection

A Pixieset-style photo collection (one per event), created through a per-collection Google
authorization. **Drive-sourced** collections list photos live from one Picker-picked folder and
carry their own `drive.readonly` credential (`drive.file` folder grants can't list children —
tested); **Photos-sourced** collections have no Google fields — their photos were imported once
into GCS as ordinary `GalleryItem` rows.

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `title` | String | |
| `slug` | String | unique; derived from the title |
| `eventDate` | DateTime? | |
| `coverImageUrl` | String? | falls back to the collection's first photo |
| `published` | Boolean | default `true` |
| `sortOrder` | Int | default `0` |
| `driveFolderId` | String? | Drive folder the photos are listed live from (Drive-sourced only) |
| `driveFolderName` | String? | folder name snapshot (shown in the admin panel) |
| `driveRefreshToken` | String? | per-collection `drive.readonly` refresh token, granted when the admin picked the folder. **Never selected into an API response or audit snapshot** (see `collectionSelect` in `gallery.service.ts`); discarded (not revoked — revocation is per app↔account grant) when the collection is deleted or re-linked. Expires every 7 days while the OAuth consent screen is in Testing. |
| `driveAccountEmail` | String? | which Google account authorized the folder (backend-only, same rule as the token) |
| `items` | GalleryItem[] | uploaded/imported photos; cascade-deleted with the collection |
| `createdAt` / `updatedAt` | DateTime | auto |

---

## GalleryItem

Stored gallery photos (images in GCS `gallery/`): manual uploads and Google Photos imports.
Drive-sourced collections list their photos live from Drive instead of storing rows here.

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `caption` | String | |
| `imageUrl` | String | |
| `thumbnailUrl` | String? | 640px AVIF rendition in GCS `gallery/thumbs/`, generated at upload/import time (sharp); null on older rows, GIFs, and when generation failed — readers fall back to `imageUrl` |
| `sortOrder` | Int | default `0`; public list orders `sortOrder` asc, then `createdAt` desc |
| `collectionId` | String? | FK → GalleryCollection; `onDelete: Cascade` |
| `createdAt` | DateTime | auto |

---

## BillConfiguration

The expected fee amount for a given `(year, itemName)` pair — what `Payment.paymentStatus` (FULL vs PARTIAL) is calculated against.

| Field | Type | Notes |
|---|---|---|
| `id` | String (UUID) | PK |
| `itemName` | String | e.g. `"Membership Dues"`, `"Building Fund"` |
| `year` | String | matches `AcademicYear.name` format, by convention not FK |
| `amount` | Decimal? | `@db.Decimal(10, 2)` |
| `isActive` | Boolean | default `false` — kept in sync with the active `AcademicYear` by `dues-config.service.ts`'s `syncDatabaseActiveStatus()` |
| `createdAt` / `updatedAt` | DateTime | auto |

**Unique constraint**: `@@unique([year, itemName])` — this is the closest thing to a composite key in the schema; the `dues-config` controller's `PATCH/DELETE /dues-config/:year/:itemName` routes address rows via this pair rather than the UUID `id`.

Several fields are present in the schema but commented out (`newMemberDues`, `continuingMemberDues`, `membershipCardFee`, `tshirtFee`, `academicYearId`) — leftover from an earlier, more rigid per-category-fee design that was replaced by the generic `itemName`/`amount` row-per-fee-item model.

---

## Cross-model business rules worth flagging

- **No cascade from `Member` to `Payment`, `User`, or `Guardian`** — only `Executive` and `Employment` cascade-delete when their `Member` is deleted. Deleting a `Member` that has payments or a linked `User` would either fail on the FK constraint or require the app to have already removed those first (not handled explicitly in `members.service.ts::remove`, which does a plain `prisma.member.delete()`).
- **String-typed "foreign keys"**: `Payment.academicYear`/`paymentType` and `BillConfiguration.year`/`itemName` are matched by string equality (sometimes case-insensitively) in service code rather than being real relations — there's no database-level guarantee a `Payment` references a `BillConfiguration` or `AcademicYear` that actually exists; that's entirely application-enforced at write time.
- **No soft-delete flags anywhere** in the schema except `Announcement.published`, which is really a publish-state toggle rather than a delete flag — every other `remove()` in the service layer is a hard `prisma.<model>.delete()`.
- **`Member.userId` is unused** (see the `Member` section) — don't rely on it; the real link is `User.memberId`.
