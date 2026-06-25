# EinsNode Backend API Engine ⚙️

This is the NestJS core backend engine for **EinsNode**. It acts as the centralized API gateway, handles relational data persistence with Prisma and PostgreSQL, supports real-time WebSockets, generates dynamic PDF receipts with security verification QR codes, and processes Excel file streaming.

---

## 🚀 Features

- **Robust REST API:** Designed with modular NestJS Architecture (`Module`, `Controller`, `Service` pattern).
- **Relational Data Mapping:** Powered by Prisma Client connected to a PostgreSQL database.
- **Advanced Auth System:** Handles JWT-based logins, passing tokens strictly via secure, HTTP-only client-side cookies. Includes role-based checks (`SUPER_ADMIN`, `ADMIN`, `MEMBER`, `PATRON`).
- **Real-Time Notification Hub:** Emits WebSocket notifications upon updates (e.g. data refreshes on dashboard pages).
- **Office Document Parser:** Processes high-throughput member uploads and reports downloads utilizing `ExcelJS` and `SheetJS (XLSX)`.
- **Dynamic PDF Receipt Engine:** Custom drafts PDF payment receipts containing a secure verification QR code.
- **Audit Trails:** Automatic logging for critical administrator actions for auditability.

---

## 🛠️ Tech Stack & Main Dependencies

- **Platform Core:** [NestJS v11](https://nestjs.com) & Express.
- **Database Access:** [Prisma ORM v7](https://prisma.io) with custom PostgreSQL database connection pool management (`@prisma/adapter-pg` & `pg`).
- **Authorization Guarding:** `@nestjs/jwt`, `@nestjs/passport`, and `passport-jwt`.
- **Document Exporters:** `exceljs`, `xlsx` (SheetJS), and `pdfkit` (PDF Generation).
- **Socket Streamer:** `@nestjs/websockets` & `@nestjs/platform-socket.io`.
- **Validators:** `class-validator` and `class-transformer` for strict payload validation.

---

## 📂 Core API Endpoints Reference

### 🔐 Authentication (`/api/auth`)
| Route | Method | Access | Description |
|---|---|---|---|
| `/register` | `POST` | Public | Register a new system account. |
| `/login` | `POST` | Public | Sign in and receive HTTP-Only cookie `access_token`. |
| `/logout` | `POST` | Public | Terminate session and clear authentication cookie. |
| `/me` | `GET` | Authenticated | Retrieve authenticated user payload. |
| `/forgot-password` | `POST` | Public | Initiate password reset process (generates reset token). |
| `/reset-password` | `POST` | Public | Reset password with token. |
| `/update-password` | `PATCH` | Authenticated | Update currently logged in user's password. |

### 👥 Membership (`/api/members`)
| Route | Method | Access | Description |
|---|---|---|---|
| `/` | `POST` | Admin / Super Admin | Create a new member profile. |
| `/` | `GET` | Admin / Super Admin | Search and list members (with pagination/filters). |
| `/:identifier` | `GET` | Public | Retrieve a member (searches by UUID, index, or ref number). |
| `/:identifier` | `PATCH` | Public | Update member profile details. |
| `/:identifier` | `DELETE` | Public | Delete a member. |
| `/:identifier/payments` | `GET` | Public | Fetch payment history for a specific member. |
| `/:identifier/photo` | `POST` | Public | Upload/update member photo (using `photo` multipart form field). |
| `/bulk-upload` | `POST` | Admin / Super Admin | Process bulk member registration from Excel spreadsheet. |

### 💳 Payments (`/api/payments`)
| Route | Method | Access | Description |
|---|---|---|---|
| `/` | `POST` | Admin / Super Admin | Record a payment for a member. |
| `/` | `GET` | Admin / Super Admin | Fetch all recorded payments. |
| `/summary` | `GET` | Admin / Super Admin | Retrieve overall payment statistics. |
| `/:identifier/receipt` | `GET` | Admin / Member / Super Admin | Download printable PDF receipt (searches by member ID/index/ref). |
| `/verify/:receiptNumber` | `GET` | Public | Verify receipt authenticity (scanned by QR codes). |

### 📊 Dashboard & Analytics (`/api/dashboard`)
| Route | Method | Access | Description |
|---|---|---|---|
| `/statistics` | `GET` | Admin / Super Admin | Aggregate general metrics (totals, revenue, etc.). |
| `/revenue-by-month` | `GET` | Admin | Fetch monthly revenue details. |
| `/member-growth` | `GET` | Admin | Fetch registration growth trend. |
| `/payment-breakdown` | `GET` | Admin | Fetch breakdown by payment types (Dues vs Donations). |

### 📋 Reports Export (`/api/reports`)
| Route | Method | Access | Description |
|---|---|---|---|
| `/members` | `GET` | Admin / Super Admin | Retrieve comprehensive members report. |
| `/payments` | `GET` | Admin / Super Admin | Retrieve comprehensive payments report. |
| `/export/members` | `GET` | Admin / Super Admin | Download Excel file containing all members data. |
| `/export/payments` | `GET` | Admin / Super Admin | Download Excel file containing all payments data. |

---

## 📡 WebSockets Gateway (`/dashboard`)

The system establishes a WebSocket namespace on `/dashboard` (powered by Socket.io) for pushing real-time UI data updates.

### Emitted Events:
- **`admin_dashboard_updated`:** Sent to clients when system metrics change (e.g. new user register, payments received).
- **`dashboard_updated:${userId}`:** Sent to target member clients when their payments or details are modified.
- **`global_dashboard_updated`:** Broadcast globally when system settings, events, or announcements change.

---

## 💾 Database Configuration & Seed Data

Prisma is configured to use the PostgreSQL database. Run the following commands to initialize the schema:

### Commands:
```bash
# Push database changes locally
pnpm prisma db push

# Generate Prisma Client
pnpm prisma generate

# Seed the database
pnpm prisma db seed
```

### Seeding Outputs:
- **Positions Seeded:** President, Vice President, General Secretary, Financial Secretary, Women Commissioner, Organizer, Public Relations Officer, Member.
- **Active Academic Year:** `2025/2026` initialized.
- **System Settings Seeded:** Default details for `ASSOCIATION_NAME` (EINS ASSOCIATION), `ADDRESS` (Sunyani, Ghana), `PHONE`, `EMAIL`, and prefix configurations.
- **Admin User:**
  - **Email:** `admin@einsnode.com`
  - **Password:** `Admin123!`
  - **Role:** `SUPER_ADMIN`

---

## 📂 Static Uploads & Files
Uploaded member profile photos are saved to the local directory `backend/uploads`.
The static asset middleware exposes this path at:
- **URL Prefix:** `/uploads/`
- **Configuration (main.ts):** `app.useStaticAssets(join(__dirname, '..', 'uploads'), { prefix: '/uploads/' });`
