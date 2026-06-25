# EinsNode 🚀

EinsNode is a modern, comprehensive **Membership, Dues, and Payment Management System** designed primarily for student associations, professional organizations, and community clubs. It features real-time metric dashboard updates via WebSockets, automatic PDF receipt generation with dynamic verification QR codes, Excel-based bulk member uploads/exports, and role-based access control.

---

## 🏗️ System Architecture

EinsNode is structured as a **monorepo workspace** leveraging `pnpm` to manage the backend, frontend, and utility service scripts.

```mermaid
flowchart TD
    subgraph Frontend [Next.js Web Client]
        UI[Tailwind CSS v4 & Next.js App Router]
        SocketListener[Global Socket Listener]
        Contexts[Auth Context & State]
    end

    subgraph Backend [NestJS Core API]
        Controller[NestJS Controllers]
        WSGateway[Dashboard WebSockets Gateway]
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
    SocketListener -->|WebSocket Subscriptions| WSGateway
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
- **Real-Time Integration:** Socket.io-client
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
- **Real-Time Gateway:** Socket.io (NestJS WebSockets)

### Python Services
- **Language:** Python 3
- **Purpose:** SMS notifications and external background utilities (`python-services/sms.py`)

---

## 📂 Project Organization

The repository is organized into distinct sub-workspaces managed by `pnpm-workspace.yaml`:

```
EinsNode/
├── backend/            # NestJS API application
│   ├── src/            # Application modules (Auth, Members, Payments, etc.)
│   ├── prisma/         # Prisma Schema, Migrations, and Seeding logic
│   └── uploads/        # Directory for uploaded files (e.g. member photos)
├── frontend/           # Next.js 16 Web application
│   ├── app/            # App Router pages and layout files
│   ├── components/     # Reusable UI React components
│   ├── context/        # Global Auth context provider
│   └── public/         # Static assets
└── python-services/    # Python utilities (SMS notification service)
```

---

## 🌟 Core Feature Modules

1. **Dashboard & Analytics:** Real-time statistics aggregation showing membership growth, demographic breakdowns (by level, department, programme), transaction logs, revenue targets, and top contributors.
2. **Membership Management:**
   - Single member CRUD (demographic metadata, Whatsapp numbers, hometowns, guardian details, graduation terms).
   - Bulk upload of members from Excel sheets (.xlsx / .xls).
   - Member photos upload.
3. **Payment & Dues Tracking:**
   - Custom configurations of dues (different amounts for new vs. continuing members, cards, and t-shirts) per academic year.
   - Multi-channel payments (cash, Momo, bank transfers) with status tracking (Full, Partial, Pending).
   - Real-time calculations of paid vs. unpaid members.
4. **Dynamic PDF Receipts & QR Verification:**
   - Generating professional printable PDF receipts using PDFKit with custom watermarks, organization info, and metadata.
   - Embedded QR code linking to a public, guard-free endpoint (`/verify-receipt/:receiptNo`) for instant receipt validity verification.
5. **Executives & Positions:** Keeps track of current and former association executives, their roles (President, organizer, etc.), and active terms of office.
6. **Events & Announcements:** System-wide broadcast of events and public announcements, feeding instantly into the real-time member dashboards.
7. **Audit Logging:** System logs capturing actions, target entities, descriptions, and user IDs for administrative accountability.

---

## 🗃️ Database Schema Summary

The database uses PostgreSQL managed by Prisma ORM. Key tables include:
- **`User`**: Account logins containing emails, encrypted passwords, roles (`SUPER_ADMIN`, `ADMIN`, `MEMBER`, `PATRON`), and connections to the member profile.
- **`Member`**: Core demographic details, indices/references, levels, WhatsApp status, and relation to their guardian/employer.
- **`Guardian`**: Contact parameters and relationship details for student members.
- **`Executive` & `Position`**: Designates leadership structure.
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

#### Backend Config (`backend/.env`)
```env
# PostgreSQL connection string
DATABASE_URL="postgresql://<user>:<password>@localhost:5432/<database_name>?schema=public"

# Secret key for signing JWTs
JWT_SECRET="your-super-secure-jwt-secret-key"

# Port (Defaults to 3001)
PORT=3001

# CORS Allowed Origin (Next.js Client URL)
CORS_ORIGIN=http://localhost:3000
```

#### Frontend Config (`frontend/.env.local`)
```env
# Backend API base URL
NEXT_PUBLIC_BACKEND_API_URL=http://localhost:3001/api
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

> 💡 **Default Seed Account Created:**
> - **Email:** `admin@einsnode.com`
> - **Password:** `Admin123!`
> - **Role:** `SUPER_ADMIN`

### 4. Start Development Servers
From the root workspace directory, run:
```bash
pnpm --filter backend start:dev
```
And in a separate terminal:
```bash
pnpm --filter frontend dev
```

- **Frontend client:** [http://localhost:3000](http://localhost:3000)
- **Backend API:** [http://localhost:3001/api](http://localhost:3001/api)
