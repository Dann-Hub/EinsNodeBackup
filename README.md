# EinsNode 🚀

EinsNode is a modern, comprehensive **Membership, Dues, and Payment Management System** designed primarily for student associations, professional organizations, and community clubs. It features automatic PDF receipt generation with dynamic verification QR codes, Excel-based bulk member uploads/exports, and role-based access control.

---

## 🏗️ System Architecture

EinsNode is structured as a **monorepo workspace** leveraging `pnpm` to manage the backend, frontend, and utility service scripts.

```mermaid
flowchart TD
    subgraph Frontend [Next.js Web Client]
        UI[Tailwind CSS v4 & Next.js App Router]
        Contexts[Auth Context & State]
    end

    subgraph Backend [NestJS Core API]
        Controller[NestJS Controllers]
        PrismaORM[Prisma Client]
        PDFGen[PDFKit Receipt Generator]
        ExcelEngine[ExcelJS Parser & Exporter]
    end

    subgraph Storage [Database]
        DB[(PostgreSQL Database)]
    end

    subgraph Utils [External Services]
        SMS[Python SMS Service]
    end

    UI -->|HTTP Requests / Cookies| Controller
    Controller -->|Queries & Mutations| PrismaORM
    PrismaORM -->|Reads & Writes| DB
    Controller -->|Generates Receipts| PDFGen
    Controller -->|Parses Uploads / Exports| ExcelEngine
    SMS -.->|Future Notifications| DB
```

---

## 🛠️ Technology Stack

### Frontend
- **Framework:** Next.js 16 (App Router)
- **Library:** React 19
- **Styling:** Tailwind CSS v4
- **Alerts & UI Feedback:** Sonner (Toast notifications)
- **Token Decoding:** jwt-decode

### Backend
- **Framework:** NestJS 11 (Express-based)
- **Database ORM:** Prisma ORM 7
- **Database Engine:** PostgreSQL
- **Security:** Helmet, Cookie Parser, bcrypt, Passport JWT
- **PDF Generation:** PDFKit
- **QR Code Engine:** node-qrcode
- **Excel Handling:** ExcelJS & SheetJS (XLSX)

### Python Services
- **Language:** Python 3
- **Purpose:** SMS notifications and external background utilities (`python-services/sms.py`)

---

## 📂 Project Organization

The repository is organized into distinct sub-workspaces managed by `pnpm-workspace.yaml`:

```
EinsNode/
├── apps/server/            # NestJS API application
│   ├── src/            # Application modules (Auth, Members, Payments, etc.)
│   └── prisma/         # Prisma Schema, Migrations, and Seeding logic
├── apps/web/           # Next.js 16 Web application
│   ├── app/            # App Router pages and layout files
│   ├── components/     # Reusable UI React components
│   ├── context/        # Global Auth context provider
│   └── public/         # Static assets
└── python-services/    # Python utilities (SMS notification service)
```

---

## 🌟 Core Feature Modules

1. **Dashboard & Analytics:** Statistics aggregation showing membership growth, demographic breakdowns (by level, department, programme), transaction logs, revenue targets, and top contributors.
2. **Membership Management:**
   - Single member CRUD (demographic metadata, Whatsapp numbers, hometowns, guardian details, graduation terms).
   - Bulk upload of members from Excel sheets (.xlsx / .xls).
   - Member photos upload.
3. **Payment & Dues Tracking:**
   - Custom configurations of dues (different amounts for new vs. continuing members, cards, and t-shirts) per academic year.
   - Multi-channel payments (cash, Momo, bank transfers) with status tracking (Full, Partial, Pending).
   - Calculations of paid vs. unpaid members.
4. **Dynamic PDF Receipts & QR Verification:**
   - Generating professional printable PDF receipts using PDFKit with custom watermarks, organization info, and metadata.
   - Embedded QR code linking to a public, guard-free endpoint (`/verify-receipt/:receiptNo`) for instant receipt validity verification.
5. **Executives & Positions:** Keeps track of current and former association executives, their roles (President, organizer, etc.), and active terms of office.
6. **Events & Announcements:** System-wide publication of events and public announcements, shown on member dashboards.
7. **Audit Logging:** System logs capturing actions, target entities, descriptions, and user IDs for administrative accountability.

---

## 🗃️ Database Schema Summary

The database uses PostgreSQL managed by Prisma ORM. Key tables include:
- **`User`**: Account logins containing emails, encrypted passwords, roles (`ADMIN`, `PATRON`, `MEMBER`), and connections to the member profile.
- **`Member`**: Core demographic details, indices/references, levels, WhatsApp status, and relation to their guardian/employer.
- **`Guardian`**: Contact parameters and relationship details for student members.
- **`Executive` & `Position`**: Designates leadership structure. Positions also carry the permission grants (`Position.permissions`, from the catalog in `apps/server/src/auth/permissions.ts`); a member with a current `Executive` term inherits their position's permissions until the term ends.
- **`Payment`**: Records individual money collections, types (`DUES`, `DONATION`, `T_SHIRT`, etc.), methods, and audit trails of who logged the payment.
- **`DuesConfiguration`**: Configured fees applied to specific academic years.
- **`Announcement` & `Event`**: Public informational entities.
- **`AuditLog` & `SystemSetting`**: Security logging and organization key-value metadata.

---

## ⚡ Getting Started (Local Development)

Follow these steps to run the frontend, backend, and database on your local machine.

### Prerequisites
- **Node.js** (v20+ recommended)
- **pnpm** (v8+ recommended)
- **PostgreSQL Database** running locally or in the cloud

### 1. Clone & Install Workspace Dependencies
Run the install command from the root directory of the project:
```bash
pnpm install
```

### 2. Configure Environment Variables
Create the necessary environment files in each project subfolder:

#### Backend Config (`apps/server/.env`)
```env
# PostgreSQL connection string
DATABASE_URL="postgresql://<user>:<password>@localhost:5432/<database_name>?schema=public"

# Secret key for signing JWTs
JWT_SECRET="your-super-secure-jwt-secret-key"

# Port (Defaults to 3001)
PORT=3001

# CORS Allowed Origin (Next.js Client URL)
CORS_ORIGIN=http://localhost:3000

# Google Cloud Storage bucket that member/hero photo uploads are written to.
# Locally, auth via `gcloud auth application-default login` or point
# GOOGLE_APPLICATION_CREDENTIALS at a service account key file.
GCS_BUCKET_NAME=<your-gcs-bucket-name>

# Google OAuth client (gallery: Google Drive + Google Photos photo imports).
# The redirect URI must be registered in the Google Cloud Console and point
# at the backend's /api/gallery/source/callback route (when the frontend
# proxies /api in dev, use the frontend origin so the state cookie rides
# along). Scopes requested per flow: drive.readonly (Drive folder import —
# restricted scope: test users only until the app passes Google's
# restricted-scope verification) and photospicker.mediaitems.readonly
# (enable the Google Drive API and the Google Photos Picker API on the
# project).
GOOGLE_CLIENT_ID=<oauth-client-id>
GOOGLE_CLIENT_SECRET=<oauth-client-secret>
GOOGLE_REDIRECT_URI=http://localhost:3000/api/gallery/source/callback
```

#### Frontend Config (`apps/web/.env.local`)
```env
# Backend API base URL
NEXT_PUBLIC_BACKEND_API_URL=http://localhost:3001/api

# Google Picker widget (gallery "Add via Google Drive" folder picking).
# API key restricted to the Google Picker API (+ HTTP referrers), and the
# Google Cloud project *number* of the same project as GOOGLE_CLIENT_ID.
NEXT_PUBLIC_GOOGLE_PICKER_API_KEY=<picker-api-key>
NEXT_PUBLIC_GOOGLE_APP_ID=<google-cloud-project-number>

# Optional. Some institutions publish member portraits at a predictable URL
# keyed by reference number; point this at that directory and members without
# an uploaded photo fall back to `<base>/<referenceNumber>.jpg`. Leave unset
# for no fallback portrait. The image host is allow-listed automatically.
NEXT_PUBLIC_MEMBER_PHOTO_BASE_URL=
```

### 3. Initialize the Database
Configure your tables and seed default settings (default admin account, positions, academic year):
```bash
# Move to backend folder
cd backend

# Create tables and generate Prisma Client
pnpm prisma db push

# Seed the database
pnpm prisma db seed

# Return to root
cd ..
```

> 💡 **Default Seed Accounts Created** (one per permission tier):
>
> | Email | Password | Access level |
> |---|---|---|
> | `admin@einsnode.com` | `Admin123!` | `ADMIN` — everything, including the admin-only surface (users, system settings, payment accounts, academic years, position permissions) |
> | `testpatron@example.com` | `TestPat1!` | `PATRON` — staff advisor with **no member record** (patrons aren't members; admin creates them via the Users page). Holds the whole permission catalog + appoints/removes executives, but none of the admin-only surface |
> | `testexec@example.com` | `TestExec1!` | Executive — plain `MEMBER` holding a current **Treasurer** term (`payments.record`, `payments.view`, `reports.view`); end the term and the access disappears |
> | `testmember@example.com` | `TestMem1!` | `MEMBER` — self-service only (own profile, payments, history) |

### 3b. First-run configuration (per association)

This app is white-label: one deployment serves one association, and its
identity is configuration in the database rather than constants in the code.
**Do this before showing the site to anyone**, because the packaged fallbacks
are the original deployment's values (see
`apps/server/src/settings/branding.ts` for why they are kept that way) — an
unconfigured association renders someone else's name until it is.

Sign in as an admin and work through:

| Where | What to set |
|---|---|
| Settings → Association Info | Name (short + full), institution, logo, favicon, social share image, public site URL, tagline, description, contact email/phone/address, the colour palette, and the display/body font pairing |
| Settings → Programmes | The programme/department picklist offered at registration. Leave it empty if your association doesn't classify members this way — the member forms switch to a free-text field |
| Settings → Payment Methods | Paystack accounts and how bills settle |

Everything else follows from those: the public site, the dashboard chrome,
page metadata, `sitemap.xml`, receipt PDFs, and transactional emails all read
the same catalog, so there is no second place to edit and no rebuild needed
(the one exception is `NEXT_PUBLIC_*`, which is baked in at build time).

### 4. Start Development Servers
From the root workspace directory, run:
```bash
pnpm --filter server start:dev
```
And in a separate terminal:
```bash
pnpm --filter web dev
```

- **Frontend client:** [http://localhost:3000](http://localhost:3000)
- **Backend API:** [http://localhost:3001/api](http://localhost:3001/api)

---

## 🐳 Deployment (Docker / Google Cloud Run)

The backend and frontend each have their own `Dockerfile` and deploy as **separate Cloud Run services**. Build context for both is the **repository root** (a pnpm workspace needs the root lockfile plus every member's `package.json` to install correctly), not the `apps/server/`/`apps/web/` subfolder.

### Try it locally first
```bash
docker compose up --build
```
This builds both images and wires them to a throwaway Postgres container — frontend on `:3000`, backend on `:3001`. It's for sanity-checking the images, not the production topology (Cloud Run runs each service independently, scaled separately, against a managed database).

### Build & push the images
```bash
PROJECT_ID=<your-gcp-project>
REGION=<your-region>          # e.g. us-central1

# Backend
docker build -f apps/server/Dockerfile -t "$REGION-docker.pkg.dev/$PROJECT_ID/einsnode/backend:latest" .
docker push "$REGION-docker.pkg.dev/$PROJECT_ID/einsnode/backend:latest"

# Frontend — NEXT_PUBLIC_* vars are inlined into the client bundle at build
# time, so the backend's public URL must be passed as a build arg here, not
# just set as a Cloud Run env var later.
docker build -f apps/web/Dockerfile \
  --build-arg NEXT_PUBLIC_BACKEND_API_URL="https://<your-backend-cloud-run-url>/api" \
  --build-arg NEXT_PUBLIC_GOOGLE_PICKER_API_KEY="<picker-api-key>" \
  --build-arg NEXT_PUBLIC_GOOGLE_APP_ID="<google-cloud-project-number>" \
  -t "$REGION-docker.pkg.dev/$PROJECT_ID/einsnode/frontend:latest" .
docker push "$REGION-docker.pkg.dev/$PROJECT_ID/einsnode/frontend:latest"
```
(Requires an Artifact Registry repo named `einsnode` — `gcloud artifacts repositories create einsnode --repository-format=docker --location=$REGION` — and `gcloud auth configure-docker $REGION-docker.pkg.dev`.)

### Cloud Storage bucket (member/hero photo uploads)
Photo uploads go straight to a Google Cloud Storage bucket instead of local container disk (Cloud Run's filesystem is ephemeral and not shared across instances). Create the bucket once per project and let the Cloud Run service's own identity read/write it — no key file needed on Cloud Run:
```bash
BUCKET=<your-bucket-name>

gsutil mb -l "$REGION" "gs://$BUCKET"
# Public read so uploaded photos are viewable via their storage.googleapis.com URL
gsutil iam ch allUsers:objectViewer "gs://$BUCKET"

# Let the backend's Cloud Run service account write objects
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:<backend-service-account-email>" \
  --role="roles/storage.objectAdmin"
```

### Deploy
```bash
gcloud run deploy einsnode-backend \
  --image "$REGION-docker.pkg.dev/$PROJECT_ID/einsnode/backend:latest" \
  --region "$REGION" \
  --set-env-vars DATABASE_URL="postgresql://...",JWT_SECRET="...",CORS_ORIGIN="https://<your-frontend-cloud-run-url>",GCS_BUCKET_NAME="$BUCKET"

gcloud run deploy einsnode-frontend \
  --image "$REGION-docker.pkg.dev/$PROJECT_ID/einsnode/frontend:latest" \
  --region "$REGION"
```
Both images already read Cloud Run's injected `PORT` env var, so no port configuration is needed at deploy time.

### Database migrations
Neither image runs migrations on boot (safe under Cloud Run's concurrent/scale-to-zero instances). Before deploying a revision with schema changes, run migrations out-of-band against the target database, e.g. from CI or locally:
```bash
DATABASE_URL="<production-database-url>" pnpm --filter server exec prisma migrate deploy
```

### Known caveats
- **`GCS_BUCKET_NAME` is required.** Without it, photo-upload endpoints (`POST /members/:identifier/photo`, `POST /home/hero-image`) fail with a 500 — there's no local-disk fallback.
